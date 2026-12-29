// The live socket (spec/v0/live.schema.json) at /v0/live: the client says hello with its token, the server answers
// welcome and the feed (full or what changed since the client's cursor), then pushes every change as a `feed`
// message built for that viewer. Watch and clap messages are relayed to everyone; a match message goes only to the
// other player of that match. Kickoff is a separate, in-memory soccer room (kickoff.ts), people see each other walk
// through the office (walk.ts), and the people of a club play games that the server decides (court.ts). All within limits
// per socket and per person (RELAY_LIMITS): extra messages are dropped, and a socket that keeps flooding is closed (4429). A socket ends when its sign-in expires (at that moment) or its person leaves the office (the client then reconnects
// with a fresh token), and when its sign-in ends: at once on a sign-out of the office in a browser (endFamily), else at
// the next sweep (every 30 seconds).
//
// The hub sees each socket through a small interface (Sock), so the same rules serve any transport: `ws` on Node
// (live-ws.ts, through upgrade()) and a host's sockets that outlive the process's memory (a Cloudflare Durable Object's
// hibernatable WebSockets). What a socket must keep across such a sleep is its record (Sock.keep), written at every
// change: who it is, its cursor, watching and shopping, whether it walks and where it rests, its sign-in's expiry and
// family, its conn and the matches it was told it may not send to; rebuild() makes the clients again from the sockets and their records. Not kept, on purpose:
// the relay buckets and the last clap's time (a bucket idle for 10 seconds is nearly full again). A hub made with
// `timers: false` holds no timer of its own but the 200 ms coalescing of deltas, and a game's while people play: it checks the hello time and the
// sign-in's expiry at each message, and its caller runs sweep() from its own scheduler, by nextDue() at the latest.
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import type { Office, ChangeNote } from './office.ts';
import { Auth, AuthError } from './auth.ts';
import { delta, snapshot, type FeedCtx } from './feed.ts';
import type { Viewer } from './types.ts';
import { iso, ms } from './time.ts';
import { randomBytes } from 'node:crypto';
import { log, errMsg } from './log.ts';
import { TokenBucket } from './limits.ts';
import { WsLive } from './live-ws.ts';
import { Kickoff } from './kickoff.ts';
import { Walk, type Peer as WalkPeer, type Step } from './walk.ts';
import { Courts, type Clock } from './court.ts';

/** Relay limits: token buckets (a burst, then so many a second) per socket and per person. A live match sends about
 * 20 match messages a second from each player (the reference game sends every third frame at 60 frames a second). */
export const RELAY_LIMITS = {
  match: { socket: { burst: 60, perSecond: 30 }, person: { burst: 90, perSecond: 45 } },
  kickoff: { socket: { burst: 60, perSecond: 30 }, person: { burst: 60, perSecond: 30 } },
  /** Roster recovery every few seconds, independently of the 20 Hz game data. */
  kickoffJoin: { socket: { burst: 6, perSecond: 2 }, person: { burst: 10, perSecond: 3 } },
  watch: { socket: { burst: 10, perSecond: 0.5 }, person: { burst: 20, perSecond: 1 } },
  /** opening and closing the shop (others see the person walk to the shop booth) */
  shop: { socket: { burst: 10, perSecond: 0.5 }, person: { burst: 20, perSecond: 1 } },
  /** somebody's steps through the office: at most 8 a second, and only when something changed */
  walk: { socket: { burst: 16, perSecond: 8 }, person: { burst: 24, perSecond: 12 } },
  /** to see the others walk, and be seen (saying off again is always heard) */
  walkOn: { socket: { burst: 10, perSecond: 0.5 }, person: { burst: 20, perSecond: 1 } },
  /** hands in a live game: about 10 messages a second, and up to 30 while a stick moves */
  play: { socket: { burst: 90, perSecond: 45 }, person: { burst: 90, perSecond: 45 } },
  /** to sit down, on another seat, or a second person at the same screen (getting up is always heard) */
  playJoin: { socket: { burst: 8, perSecond: 1 }, person: { burst: 12, perSecond: 1.5 } },
  /** play messages bigger than this are dropped */
  playBytes: 2048,
  /** walk messages bigger than this are dropped (a step has at most ten numbers, a word and an id) */
  walkBytes: 512,
  /** match messages bigger than this are dropped (the reference game keeps a snapshot under 4 KB) */
  matchBytes: 8 * 1024,
  /** after a match is reported, its players may still send this long (the last snapshots reach the other screen) */
  matchGraceMs: 20_000,
  /** dropped messages a socket may pile up before it is closed with 4429 */
  drops: { burst: 50, perSecond: 2 },
  /** a sender hears about dropped messages at most this often */
  warnEveryMs: 5000,
};
type Relay = 'match' | 'watch' | 'shop' | 'walk' | 'walkOn' | 'kickoff' | 'kickoffJoin' | 'play' | 'playJoin';
type Buckets = Record<Relay, TokenBucket>;

function buckets(forWhom: 'socket' | 'person', now: number): Buckets {
  const make = (kind: Relay) => new TokenBucket(RELAY_LIMITS[kind][forWhom], now);
  return { match: make('match'), watch: make('watch'), shop: make('shop'), walk: make('walk'), walkOn: make('walkOn'), kickoff: make('kickoff'), kickoffJoin: make('kickoffJoin'), play: make('play'), playJoin: make('playJoin') };
}

/** The apps' ping, exactly as they send it (office_link.gd, every 25 seconds), and the answer, exactly as the hub sends
 * it: a host can answer the one with the other without waking the office (a Durable Object's auto-response). */
export const PING = '{"t":"ping"}';
export const PONG = '{"t":"pong"}';
/** The answer to a message that is not a JSON object. */
const NOT_JSON = { t: 'error', code: 'invalid', message: 'Not JSON.' };
/** What a client sends (spec/v0/live.schema.json): only these names of a message's type reach the operator's log. */
const MESSAGE_TYPES = new Set(['hello', 'ping', 'pong', 'watch', 'shop', 'clap', 'match', 'kickoff', 'walk', 'play']);
/** A message as a transport hands it to the hub. */
type Data = string | ArrayBuffer | ArrayBufferView | ArrayBufferView[];
/** The hub's own timers (as a log line names them): the sweep, a socket's hello time, its sign-in's expiry, its feed. */
type HubTimer = 'sweep' | 'hello_timer' | 'expiry' | 'feed';

/** How often the sockets are swept: ended sign-ins closed, the others pinged, idle budgets forgotten. */
export const SWEEP_MS = 30_000;

/** One live socket, as its transport hands it to the hub (the same object for a socket each time). */
export interface Sock {
  /** sends one text message (the hub sends only while the socket is open) */
  send(text: string): void;
  close(code?: number, reason?: string): void;
  readonly state: 'connecting' | 'open' | 'closing' | 'closed';
  /** Bytes still waiting for the network, where the transport exposes this. */
  readonly bufferedAmount?: number;
  /** the last record kept with this socket, or null: it survives what the socket survives (a hibernation) */
  readonly record: string | null;
  keep(record: string): void;
  /** a ping of the transport itself, which keeps the connection alive through proxies (where there is one) */
  ping?(): void;
  /** where the host answers the apps' pings by itself (PING): when it last answered one of this socket (ms), or null */
  heard?(): number | null;
}
/** What a socket keeps (as JSON): before its hello, when the hello must have come; after it, the client. `walking` and
 *  `step` are there only while it walks. */
type LiveRecord =
  | { v: 1; base: string; hello_by: number }
  | { v: 1; base: string; viewer: Viewer; cursor: string; watching: boolean; shopping: boolean; expires_at: number | null; family: string | null; conn: string; denied: string[]; walking?: true; step?: Step | null };
type Kept = Extract<LiveRecord, { viewer: Viewer }>;
/** A record's size at most: a Durable Object keeps at most 16,384 bytes with a socket (its attachment), and a record
 * leaves 64 of them for the attachment's own framing. A bigger one is refused, and its socket closed (1011). */
export const RECORD_MAX_BYTES = 16_384 - 64;
/** The record kept with a socket: JSON in ASCII (other characters escaped), so its length is its size in bytes. */
const recordText = (r: LiveRecord): string => JSON.stringify(r).replace(/[\u0080-\uffff]/g, (ch) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
/** A match id worth keeping in a record (a challenge's id is m_ and at most 40 more): others are told again after a
 * hibernation. */
const MATCH_ID = /^[\w-]{1,64}$/;

interface Client extends WalkPeer {
  cursor: string; watching: boolean; shopping: boolean; base: string; timer: NodeJS.Timeout | null; expiresAt: number | null; expiry: NodeJS.Timeout | null; limits: Buckets; drops: TokenBucket; warnedAt: number;
  /** this socket's id in relayed match messages (a player listens to one socket of the other player at a time) */
  conn: string;
  /** when its last message came (ms): its hello's time at first; 0 after a hibernation, until its next one */
  heardAt: number;
  /** matches this socket was told it may not send to (told once each) */
  denied: Set<string>;
  /** the sign-in family of its token (auth github, checked by the sweep: an ended sign-in ends the socket; oidc: the
   * provider's sid with the client, which a page's sign-out ends) */
  family: string | null;
}
/** A socket before its hello: it must come by helloBy (a hello that is being checked is not cut off). */
interface Waiting { base: string; helloBy: number; checking: boolean; timer: NodeJS.Timeout | null }
/** setTimeout's longest wait: a sign-in that lasts longer is ended by the sweep */
const MAX_TIMER_MS = 2 ** 31 - 1;

export interface LiveOptions {
  /** false: no timers of the hub's own but the 200 ms coalescing and a game's (the caller sweeps, by nextDue() at the
   *  latest) */
  timers?: boolean;
  /** the time of the games (tests have their own) */
  clock?: Clock;
}

export class LiveHub {
  private o: Office;
  private auth: Auth;
  private ws: WsLive | null = null;
  private clients = new Map<Sock, Client>();
  private kickoff: Kickoff | null = null;
  private walk: Walk;
  private courts: Courts;
  private waiting = new Map<Sock, Waiting>();
  private off: () => void;
  private timers: boolean;
  private ping: NodeJS.Timeout | null;
  /** per-person relay budgets, shared by all of a person's sockets (forgotten once full again) */
  private people = new Map<string, Buckets>();
  /** claps: one per person per claps.min_interval_seconds, whichever socket they come from */
  private lastClap = new Map<string, number>();
  /** how long a new socket may take to send its hello: then it is closed with 4408 (tests shorten it) */
  helloMs = 10_000;
  /** at a stop, how long the sockets have to answer the server's close: then they are cut off (tests shorten it) */
  closeMs = 1000;

  constructor(office: Office, auth: Auth, opts: LiveOptions = {}) {
    this.o = office;
    this.auth = auth;
    this.walk = new Walk(office, (c) => this.save(c as Client));
    this.courts = new Courts(office, opts.clock);
    this.timers = opts.timers !== false;
    this.off = office.onChange((c) => this.onChange(c));
    office.here.open = () => this.heard();
    this.ping = this.timers ? setInterval(() => this.guard('sweep', null, () => this.sweep()), SWEEP_MS) : null;
  }

  /** Ends the sockets that may not read the office any more (also those whose sign-in ended, and those that sent no
   * hello in time) and pings the others (every 30 seconds). An error with one socket closes only that one (guard()). */
  sweep(now = Date.now()): void {
    for (const [sock, w] of this.waiting) this.guard('sweep', sock, () => { this.late(sock, w, now); });
    for (const c of this.clients.values()) this.guard('sweep', c.sock, () => { if (!this.ended(c, now) && !this.signedOut(c) && c.sock.state === 'open') c.sock.ping?.(); });
    const t = this.o.now();
    this.kickoff?.sweep(t);
    this.guard('sweep', null, () => this.courts.sweep(t));
    for (const [p, b] of this.people) if (Object.values(b).every((bucket) => bucket.full(t))) this.people.delete(p);
    for (const [p, at] of this.lastClap) if (t - at >= this.o.cfg.shop.claps.min_interval_seconds * 1000) this.lastClap.delete(p);
  }

  /** When sweep() must run next, for a caller that runs it (a hub without timers): every 30 seconds while a socket is
   * open, and at the earliest hello time or sign-in expiry. Null without sockets. */
  nextDue(now = Date.now()): number | null {
    if (!this.clients.size && !this.waiting.size) return null;
    let due = now + SWEEP_MS;
    for (const w of this.waiting.values()) if (!w.checking) due = Math.min(due, w.helloBy);
    for (const c of this.clients.values()) if (c.expiresAt != null) due = Math.min(due, c.expiresAt);
    return Math.max(now, due);
  }

  close(): void {
    this.off();
    if (this.ping) clearInterval(this.ping);
    // who is here now was last seen now (a deleted world's store takes nothing any more)
    try { this.o.here.moved(); } catch (e) { log.debug('who was here is not kept', { error: errMsg(e) }); }
    // the sockets close after this returns (and after the office may be closed): forget them now, without notices
    const all = [...this.waiting.keys(), ...this.clients.keys()];
    for (const w of this.waiting.values()) if (w.timer) { clearTimeout(w.timer); w.timer = null; }
    for (const c of this.clients.values()) {
      if (c.timer) { clearTimeout(c.timer); c.timer = null; }
      if (c.expiry) { clearTimeout(c.expiry); c.expiry = null; }
    }
    this.waiting.clear();
    this.clients.clear();
    this.kickoff = null;
    this.courts.end();
    // every socket, also those before their hello, gets a close; the transport cuts off those that do not answer it
    for (const sock of all) { try { sock.close(1001, 'server stopping'); } catch { /* gone */ } }
    this.ws?.close(this.closeMs);
  }
  get size(): number { return this.clients.size; }

  /** When each person with a socket was last heard on one of them (here.ts): the last message that came, or the last
   *  ping that the host answered by itself. */
  private heard(): Map<string, number> {
    const out = new Map<string, number>();
    for (const c of this.clients.values()) {
      const p = c.viewer.person;
      if (p) out.set(p, Math.max(out.get(p) || 0, c.heardAt, c.sock.heard?.() ?? 0));
    }
    return out;
  }

  /** A WebSocket upgrade on Node's HTTP server (the `ws` transport, live-ws.ts). */
  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer, base: string): void {
    (this.ws ??= new WsLive(this)).upgrade(req, socket, head, base);
  }

  // ---- the transport's side: a socket opened, sent a message, closed; the sockets again after a hibernation ----

  /** A new socket: its hello must come within helloMs. `base`: the office's URL as the socket's request named it. */
  opened(sock: Sock, base: string): void {
    this.wait(sock, base, Date.now() + this.helloMs);
  }

  /** A message from a socket (a text frame; anything else is read as UTF-8 text too). An error while it is handled
   * stays in the hub (failed()). A hello gives its check's promise: it resolves (never rejects) once the client is kept
   * or refused, so a host without timers can plan its next wake by nextDue() after it (the sign-in's expiry).
   * True only for game data handled entirely in memory, which cannot bring the next wake forward. */
  received(sock: Sock, data: Data): Promise<void> | true | undefined {
    let m: Record<string, unknown> | null = null;
    try {
      const w = this.waiting.get(sock);
      // no hello in time (a hub without timers finds out here)
      if (w && this.late(sock, w, Date.now())) return;
      const bytes = typeof data === 'string' ? null : Array.isArray(data) ? Buffer.concat(data.map(asBuffer)) : asBuffer(data);
      try { m = JSON.parse(bytes ? bytes.toString() : data as string); } catch { this.send(sock, NOT_JSON); return; }
      // JSON that is not an object (null, a list, a number, a text, true or false) is not a message either
      if (!m || typeof m !== 'object' || Array.isArray(m)) { this.send(sock, NOT_JSON); return; }
      const c = this.clients.get(sock);
      if (c) return this.message(c, m, bytes ? bytes.length : Buffer.byteLength(data as string));
      // a socket the hub let go (it is closing)
      if (!w) return;
      // one hello per socket: while its token is checked, other messages are dropped
      if (w.checking) return;
      if (m.t !== 'hello' || typeof m.token !== 'string') { this.send(sock, { t: 'error', code: 'unauthorized', message: 'Send hello first.' }); return; }
      w.checking = true;
      return this.hello(sock, w, m).catch((e) => {
        try {
          this.unwait(sock, w);
          // a hello that failed after its client was kept
          const kept = this.clients.get(sock);
          if (kept) this.drop(kept);
          const status = e instanceof AuthError ? e.status : 500;
          this.send(sock, { t: 'error', code: e instanceof AuthError && e.code ? e.code : status === 403 ? 'forbidden' : status === 401 ? 'unauthorized' : 'server_error', message: e instanceof AuthError ? e.message : 'Server error.' });
          try { sock.close(status === 403 ? 4403 : 4401, e instanceof AuthError && e.code ? e.message.slice(0, 120) : undefined); } catch { /* gone */ }
        } catch (x) { this.failed(sock, x, 'hello', 'hello', null); }
      });
    } catch (e) { this.failed(sock, e, 'message', m?.t, data); }
  }

  /** The socket closed. An error while it is handled stays in the hub (failed()). */
  closed(sock: Sock): void {
    try { this.forget(sock); } catch (e) { this.failed(sock, e, 'close', undefined, null); }
  }

  /** Forgets a socket: before its hello or after it. */
  private forget(sock: Sock): void {
    const w = this.waiting.get(sock);
    if (w) this.unwait(sock, w);
    const c = this.clients.get(sock);
    if (c) this.drop(c);
  }

  /** An error while the hub handled one socket's message, its close or a timer's work for it. It must never leave the
   * hub: on Node an error out of a socket's event or a timer stops the whole server, and every other client with it.
   * One line for the operator (the error, and a message by its type and size: never its text, which may hold a
   * token), and only this socket is closed (1011) and forgotten. */
  private failed(sock: Sock, e: unknown, at: 'message' | 'hello' | 'close' | HubTimer, type: unknown, data: Data | null): void {
    log.error('live socket failed', { at, ...(at === 'message' || at === 'hello' ? { type: typeof type === 'string' && MESSAGE_TYPES.has(type) ? type : 'other' } : {}),
      ...(data == null ? {} : { bytes: typeof data === 'string' ? Buffer.byteLength(data) : Array.isArray(data) ? data.reduce((n, d) => n + d.byteLength, 0) : data.byteLength }), error: errMsg(e) });
    try { sock.close(1011, 'Server error.'); } catch { /* gone */ }
    try { this.forget(sock); } catch { /* what could not be undone stays: the socket is closed */ }
  }
  /** A timer's work (for one socket, or for all of them): an error in it stays in the hub, as in failed(), and the
   * timer goes on. Without a socket, the line only. */
  private guard(at: HubTimer, sock: Sock | null, work: () => void): void {
    try { work(); } catch (e) {
      if (sock) this.failed(sock, e, at, undefined, null);
      else log.error('live socket failed', { at, error: errMsg(e) });
    }
  }

  /** After a hibernation: the clients again, from the open sockets and their records. The office's watchers and
   * shoppers are counted again without a notice (everyone heard them before); the relay budgets start full. A socket
   * without a record the hub can read is closed (1012): its app connects again. Returns how many clients came back. */
  rebuild(socks: Iterable<Sock>): number {
    const now = this.o.now();
    let n = 0;
    for (const sock of socks) {
      if (sock.state !== 'open' || this.clients.has(sock) || this.waiting.has(sock)) continue;
      const r = readRecord(sock.record);
      if (!r) { try { sock.close(1012, 'Connect again.'); } catch { /* gone */ } continue; }
      if (!('viewer' in r)) { this.wait(sock, r.base, r.hello_by); continue; }
      const c = this.client(sock, r, now);
      c.heardAt = 0;
      this.clients.set(sock, c);
      this.expireAt(c);
      const p = c.viewer.person;
      if (p && r.watching) { c.watching = true; count(this.o.watchers, p, 1); }
      if (p && r.shopping) { c.shopping = true; count(this.o.shoppers, p, 1); }
      if (r.walking === true) this.walk.back(c, r.step);
      n++;
    }
    return n;
  }

  private send(sock: Sock, msg: unknown): void { if (sock.state === 'open') sock.send(JSON.stringify(msg)); }
  private ctx(c: Client): FeedCtx { return { office: this.o, viewer: c.viewer, base: c.base, now: this.o.now() }; }

  private wait(sock: Sock, base: string, helloBy: number): void {
    const w: Waiting = { base, helloBy, checking: false, timer: null };
    if (!this.keep(sock, { v: 1, base, hello_by: helloBy })) return;
    this.waiting.set(sock, w);
    // no hello in time: 4408, not 4401, because the sign-in may be fine (an app busy with its first start answers
    // late) and 4401 makes clients renew their token. A hello that is still being checked is not cut off.
    if (this.timers) w.timer = setTimeout(() => { w.timer = null; this.guard('hello_timer', sock, () => { this.late(sock, w, Math.max(Date.now(), w.helloBy)); }); }, Math.max(0, helloBy - Date.now()));
  }
  private unwait(sock: Sock, w: Waiting): void {
    if (w.timer) { clearTimeout(w.timer); w.timer = null; }
    if (this.waiting.get(sock) === w) this.waiting.delete(sock);
  }
  /** Closes a socket that sent no hello in time (4408). True when it did. */
  private late(sock: Sock, w: Waiting, now: number): boolean {
    if (w.checking || now < w.helloBy) return false;
    this.unwait(sock, w);
    try { sock.close(4408, 'No hello in time.'); } catch { /* gone */ }
    return true;
  }

  private client(sock: Sock, k: Kept, now: number): Client {
    const L = RELAY_LIMITS;
    return { sock, viewer: k.viewer, cursor: k.cursor, watching: false, shopping: false, base: k.base, timer: null, expiresAt: k.expires_at, expiry: null,
      limits: buckets('socket', now), drops: new TokenBucket(L.drops, now), warnedAt: -Infinity,
      conn: k.conn, heardAt: now, denied: new Set(k.denied), family: k.family, walker: null };
  }

  private async hello(sock: Sock, w: Waiting, m: Record<string, unknown>): Promise<void> {
    // none mode with impersonate (tests): the token names the person
    const s = await this.auth.session('Bearer ' + String(m.token), this.o.cfg.auth.type === 'none' && this.o.cfg.auth.impersonate ? String(m.token) : null);
    const mine = this.waiting.get(sock) === w;
    this.unwait(sock, w);
    // the socket closed while the token was checked (or the hub stopped): keep nothing for it
    if (!mine || sock.state !== 'open') return;
    const viewer = s.viewer;
    // a flight whose time came takes off before the cursor is taken: the client then hears of it once
    this.o.flight.settle();
    const c = this.client(sock, { v: 1, base: w.base, viewer, cursor: this.o.cursor(), watching: false, shopping: false, expires_at: s.expiresAt, family: s.family || null, conn: randomBytes(6).toString('hex'), denied: [] }, this.o.now());
    this.clients.set(sock, c);
    if (!this.save(c)) return;
    this.send(sock, { t: 'welcome', person: viewer.person || 'guest', cursor: c.cursor });
    const since = typeof m.cursor === 'string' ? m.cursor : null;
    const d = since ? delta(this.ctx(c), since) : null;
    if (since && d === null) { /* nothing changed since the client's cursor */ }
    else this.send(sock, d && !('full' in d) ? d : { t: 'feed', cursor: c.cursor, full: snapshot(this.ctx(c)) });
    this.expireAt(c);
    if (m.watching !== false && viewer.person) this.setWatching(c, true);
    if (viewer.person) this.o.cameHere();
  }

  /** The socket ends the moment its sign-in does (the sweep would be up to 30 seconds late); without timers, at its next
   * message or sweep. */
  private expireAt(c: Client): void {
    const left = c.expiresAt == null ? null : c.expiresAt - Date.now();
    if (this.timers && left != null && left < MAX_TIMER_MS) c.expiry = setTimeout(() => { c.expiry = null; this.guard('expiry', c.sock, () => { this.ended(c, Math.max(Date.now(), c.expiresAt!)); }); }, Math.max(0, left));
  }

  /** Keeps a record with its socket. False when it is too big: then the socket is closed (1011) and not kept. */
  private keep(sock: Sock, r: LiveRecord): boolean {
    const text = recordText(r);
    if (text.length <= RECORD_MAX_BYTES) { sock.keep(text); return true; }
    log.warn('live socket closed: its record is too big to keep', { bytes: text.length, max: RECORD_MAX_BYTES });
    try { sock.close(1011, 'Too big to keep.'); } catch { /* gone */ }
    return false;
  }
  /** Keeps a client's record with its socket (after each change to it). The told-once match ids are only a courtesy: the
   * oldest go first when the record would be too big. False when the client was let go instead. */
  private save(c: Client): boolean {
    if (this.clients.get(c.sock) !== c) return false;
    const denied = [...c.denied].filter((id) => MATCH_ID.test(id));
    const viewer = { person: c.viewer.person, member: c.viewer.member, admin: c.viewer.admin };
    const record = (): LiveRecord => ({ v: 1, base: c.base, viewer, cursor: c.cursor, watching: c.watching, shopping: c.shopping, expires_at: c.expiresAt, family: c.family, conn: c.conn, denied, ...(c.walker ? { walking: true, step: c.walker.step } : {}) });
    while (denied.length && recordText(record()).length > RECORD_MAX_BYTES) denied.shift();
    if (this.keep(c.sock, record())) return true;
    this.drop(c);
    return false;
  }

  /** Closes a socket whose sign-in expired or whose person left the office. True when it did. */
  private ended(c: Client, now = Date.now()): boolean {
    const expired = c.expiresAt != null && now >= c.expiresAt;
    const gone = !!c.viewer.person && !this.o.ids.people.has(c.viewer.person);
    if (!expired && !gone) return false;
    log.debug('live socket ended', { why: expired ? 'the sign-in expired' : 'not in the office' });
    this.send(c.sock, { t: 'error', code: expired ? 'unauthorized' : 'forbidden', message: expired ? 'Your sign-in has expired. Sign in again.' : 'You are not a member of this office.' });
    try { c.sock.close(expired ? 4401 : 4403); } catch { /* already gone */ }
    this.drop(c);
    return true;
  }
  /** Closes a person's sockets at once (an admin ended their sign-ins). 4401: their apps renew the sign-in, which
   * fails, so they sign in again. Returns how many closed. */
  endPerson(person: string): number {
    return this.endWhere((c) => c.viewer.person === person, 'Your sign-in was ended by an admin. Sign in again.');
  }
  /** Closes the sockets of one sign-in at once (the office in a browser signed out). Returns how many closed. */
  endFamily(family: string): number {
    return family ? this.endWhere((c) => c.family === family, 'You signed out.') : 0;
  }
  private endWhere(which: (c: Client) => boolean, message: string): number {
    let n = 0;
    for (const c of [...this.clients.values()]) {
      if (!which(c)) continue;
      this.send(c.sock, { t: 'error', code: 'unauthorized', message });
      try { c.sock.close(4401); } catch { /* already gone */ }
      this.drop(c);
      n++;
    }
    return n;
  }
  /** Closes a socket whose sign-in has ended (signed out, ended by an admin or by the office). True when it did. */
  private signedOut(c: Client): boolean {
    if (!c.family || this.o.cfg.auth.type !== 'github') return false;
    const f = this.o.issuer.family(c.family);
    if (f && !f.revoked) return false;
    log.debug('live socket ended', { why: 'the sign-in ended' });
    return this.endWhere((x) => x === c, 'Your sign-in has ended. Sign in again.') > 0;
  }
  /** Forgets a client (idempotent). */
  private drop(c: Client): void {
    if (this.clients.get(c.sock) !== c) return;
    // its person was last seen when it was last heard (here.ts); what cannot be kept stops nothing
    if (c.viewer.person) try { this.o.here.moved(); } catch (e) { log.warn('who was here is not kept', { error: errMsg(e) }); }
    this.clients.delete(c.sock);
    this.kickoff?.sweep(this.o.now(), c);
    this.courts.leave(c);
    if (c.timer) { clearTimeout(c.timer); c.timer = null; }
    if (c.expiry) { clearTimeout(c.expiry); c.expiry = null; }
    this.walk.leave(c);
    // both counts go, whatever a notice does: one that fails must not leave the person listed as a watcher or shopper
    try { if (c.watching) this.setWatching(c, false); }
    finally { if (c.shopping) this.setShopping(c, false); }
  }

  private message(c: Client, m: Record<string, unknown>, size: number): true | undefined {
    if (this.ended(c)) return;
    const now = c.heardAt = this.o.now();
    switch (m.t) {
      case 'ping': if (c.sock.state === 'open') c.sock.send(PONG); return;
      case 'pong': return;
      case 'watch': {
        if (!c.viewer.person) return;
        if (!this.allow(c, 'watch', now)) { this.dropped(c, now); return; }
        this.setWatching(c, m.watching !== false);
        return;
      }
      case 'shop': {
        if (!c.viewer.person) return;
        if (!this.allow(c, 'shop', now)) { this.dropped(c, now); return; }
        this.setShopping(c, m.on !== false, typeof m.item === 'string' && /^[\w:.-]{1,80}$/.test(m.item) ? m.item : undefined);
        return;
      }
      case 'clap': {
        if (!c.viewer.person || !c.viewer.member) return;
        const p = c.viewer.person;
        if (now - (this.lastClap.get(p) ?? -Infinity) < this.o.cfg.shop.claps.min_interval_seconds * 1000) { this.dropped(c, now); return; }
        this.lastClap.set(p, now);
        this.o.claps++;
        this.broadcast({ t: 'clap', person: p, ...(typeof m.target === 'string' ? { target: m.target.slice(0, 200) } : {}), at: iso(now) });
        this.o.changed(['live']);
        return;
      }
      case 'walk': {
        // off is always heard, also from a socket that has used its budget up: only the first one does anything
        if (m.on === false && !c.walker) return;
        if (m.on !== false && (size > RELAY_LIMITS.walkBytes || !this.allow(c, m.on === undefined ? 'walk' : 'walkOn', now))) { this.dropped(c, now); return; }
        return this.walk.message(c, m, now);
      }
      case 'kickoff': {
        // A player can always leave, even after using the entire frame budget. Only the first leave does work.
        if (m.op === 'leave' && size <= 512 && Object.keys(m).length === 2) { this.kickoff?.sweep(now, c); return; }
        if (!this.allow(c, m.op === 'join' ? 'kickoffJoin' : 'kickoff', now)) { this.dropped(c, now); return; }
        return (this.kickoff ??= new Kickoff(this.o)).message(c, m, size, now);
      }
      case 'play': {
        // whoever gets up is always heard
        if (m.op !== 'leave' && (size > RELAY_LIMITS.playBytes || !this.allow(c, m.op === 'h' || m.op === 'mood' ? 'play' : 'playJoin', now))) { this.dropped(c, now); return; }
        return this.courts.message(c, m, now);
      }
      case 'match': {
        if (!c.viewer.person || typeof m.match !== 'string') return;
        // limits first: they also bound the lookups below
        if (size > RELAY_LIMITS.matchBytes || !this.allow(c, 'match', now)) { this.dropped(c, now); return; }
        const me = c.viewer.person, row = this.o.store.get('SELECT from_p, to_p, state FROM challenges WHERE id = ?', m.match);
        const player = !!row && (row.from_p === me || row.to_p === me);
        let open = player && row!.state === 'accepted';
        if (player && row!.state === 'played') {
          // the last snapshots of a reported match still go through for a short while
          const res = this.o.store.get('SELECT at FROM match_results WHERE challenge = ?', m.match);
          open = !!res && this.o.now() - ms(String(res.at)) <= RELAY_LIMITS.matchGraceMs;
        }
        if (!open) {
          // said once per match and socket: a client stops waiting in its lobby at once (the reference game's "denied")
          if (!c.denied.has(m.match) && c.denied.size < 100) {
            c.denied.add(m.match);
            this.send(c.sock, { t: 'error', code: 'forbidden', match: m.match, message: !row ? 'There is no such match.' : !player ? 'You do not play this match.' : row.state === 'open' ? 'The challenge is not accepted yet.' : 'This match is over.' });
            this.save(c);
          }
          return;
        }
        const other = String(row!.from_p === me ? row!.to_p : row!.from_p);
        const out = JSON.stringify({ t: 'match', match: m.match, person: me, conn: c.conn, ...(Number.isInteger(m.seq) ? { seq: m.seq } : {}), ...(m.state && typeof m.state === 'object' ? { state: m.state } : {}) });
        for (const x of this.clients.values()) if (x.viewer.person === other && x.sock.state === 'open') x.sock.send(out);
        return;
      }
      default: this.send(c.sock, { t: 'error', code: 'invalid', message: 'Unknown message.' });
    }
  }

  /** Spends a relay token from the socket and from its person. False when either is out. */
  private allow(c: Client, kind: Relay, now: number): boolean {
    if (!c.limits[kind].take(now)) return false;
    const p = c.viewer.person;
    if (!p) return true;
    let b = this.people.get(p);
    if (!b) { b = buckets('person', now); this.people.set(p, b); }
    return b[kind].take(now);
  }
  /** A message over the limits was dropped: tell the sender now and then; close a socket that keeps flooding. */
  private dropped(c: Client, now: number): void {
    if (!c.drops.take(now)) {
      this.send(c.sock, { t: 'error', code: 'rate_limited', message: 'Too many messages. Connect again later.' });
      try { c.sock.close(4429, 'rate limited'); } catch { /* already gone */ }
      this.drop(c);
      return;
    }
    if (now - c.warnedAt >= RELAY_LIMITS.warnEveryMs) {
      c.warnedAt = now;
      this.send(c.sock, { t: 'error', code: 'rate_limited', message: 'Too many messages: some were not sent on.' });
    }
  }

  private setWatching(c: Client, on: boolean): void {
    if (c.watching === on || !c.viewer.person) return;
    c.watching = on;
    const p = c.viewer.person, n = count(this.o.watchers, p, on ? 1 : -1);
    if ((on && n === 1) || (!on && n <= 0)) { this.broadcast({ t: 'watch', person: p, watching: on }); this.o.changed(['live']); }
    if (on) this.o.flight.aboard(p);
    this.save(c);
  }

  /** A person has the shop open on one of their sockets or more: everyone hears the first open, the last close and
   * each item they try on while it is open. */
  private setShopping(c: Client, on: boolean, item?: string): void {
    const p = c.viewer.person;
    if (!p) return;
    const at = iso(this.o.now());
    if (c.shopping !== on) {
      c.shopping = on;
      const n = count(this.o.shoppers, p, on ? 1 : -1);
      const told = (on && n === 1) || (!on && n <= 0);
      if (told) {
        this.broadcast({ t: 'shop', person: p, on, ...(on && item ? { item } : {}), at });
        this.o.changed(['live']);
      }
      this.save(c);
      if (told) return;
    }
    if (on && item) this.broadcast({ t: 'shop', person: p, on, item, at });
  }

  private broadcast(msg: unknown, except?: Client): void {
    const s = JSON.stringify(msg);
    for (const c of this.clients.values()) if (c !== except && c.sock.state === 'open') c.sock.send(s);
  }

  /** Each client gets what changed since its own cursor (coalesced for 200 ms). */
  private onChange(_note: ChangeNote): void {
    for (const c of this.clients.values()) {
      if (c.timer) continue;
      c.timer = setTimeout(() => {
        c.timer = null;
        this.guard('feed', c.sock, () => {
          if (this.ended(c)) return;
          try {
            const d = delta(this.ctx(c), c.cursor);
            if (d) { this.send(c.sock, d); c.cursor = String(d.cursor); this.save(c); }
          } catch (e) { log.warn('live delta failed', { error: errMsg(e) }); }
        });
      }, 200);
    }
  }
}

/** A person's count of open sockets in one of the office's maps (watchers, shoppers); 0 leaves the map. */
function count(m: Map<string, number>, person: string, by: number): number {
  const n = (m.get(person) || 0) + by;
  if (n > 0) m.set(person, n); else m.delete(person);
  return n;
}

const asBuffer = (d: ArrayBuffer | ArrayBufferView): Buffer => (d instanceof ArrayBuffer ? Buffer.from(d) : Buffer.from(d.buffer, d.byteOffset, d.byteLength));

/** A socket's record, or null when it is missing or not one this version of the hub wrote. */
function readRecord(text: string | null): LiveRecord | null {
  if (text == null) return null;
  let r: Record<string, unknown>;
  try { r = JSON.parse(text); } catch { return null; }
  if (!r || typeof r !== 'object' || r.v !== 1 || typeof r.base !== 'string') return null;
  if (!('viewer' in r)) return Number.isFinite(r.hello_by) ? r as LiveRecord : null;
  const v = r.viewer as Record<string, unknown> | null;
  const ok = !!v && typeof v === 'object' && (v.person === null || typeof v.person === 'string') && typeof v.admin === 'boolean' && typeof v.member === 'boolean'
    && typeof r.cursor === 'string' && typeof r.watching === 'boolean' && typeof r.shopping === 'boolean' && (r.expires_at === null || Number.isFinite(r.expires_at))
    && (r.family === null || typeof r.family === 'string') && typeof r.conn === 'string' && Array.isArray(r.denied) && r.denied.every((id) => typeof id === 'string');
  return ok ? r as LiveRecord : null;
}
