// The live socket (spec/v0/live.schema.json) at /v0/live: the client says hello with its token, the server answers
// welcome and the feed (full or what changed since the client's cursor), then pushes every change as a `feed`
// message built for that viewer. Watch and clap messages are relayed to everyone; a match message goes only to the
// other player of that match. All within limits per socket and per person (RELAY_LIMITS): extra messages are
// dropped, and a socket that keeps flooding is closed (4429). A
// socket ends when its sign-in expires (at that moment) or its person leaves the office (the client then reconnects
// with a fresh token).
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, WebSocket, type RawData } from 'ws';
import type { Office, ChangeNote } from './office.ts';
import { Auth, AuthError } from './auth.ts';
import { delta, snapshot, type FeedCtx } from './feed.ts';
import type { Viewer } from './types.ts';
import { iso, ms } from './time.ts';
import { randomBytes } from 'node:crypto';
import { log, errMsg } from './log.ts';
import { TokenBucket } from './limits.ts';

/** Relay limits: token buckets (a burst, then so many a second) per socket and per person. A live match sends about
 * 20 match messages a second from each player (the reference game sends every third frame at 60 frames a second). */
export const RELAY_LIMITS = {
  match: { socket: { burst: 60, perSecond: 30 }, person: { burst: 90, perSecond: 45 } },
  watch: { socket: { burst: 10, perSecond: 0.5 }, person: { burst: 20, perSecond: 1 } },
  /** opening and closing the shop (others see the person walk to the shop booth) */
  shop: { socket: { burst: 10, perSecond: 0.5 }, person: { burst: 20, perSecond: 1 } },
  /** match messages bigger than this are dropped (the reference game keeps a snapshot under 4 KB) */
  matchBytes: 8 * 1024,
  /** after a match is reported, its players may still send this long (the last snapshots reach the other screen) */
  matchGraceMs: 20_000,
  /** dropped messages a socket may pile up before it is closed with 4429 */
  drops: { burst: 50, perSecond: 2 },
  /** a sender hears about dropped messages at most this often */
  warnEveryMs: 5000,
};
type Relay = 'match' | 'watch' | 'shop';
const sizeOf = (raw: RawData): number => (Array.isArray(raw) ? raw.reduce((n, b) => n + b.length, 0) : raw instanceof ArrayBuffer ? raw.byteLength : raw.length);
interface Buckets { match: TokenBucket; watch: TokenBucket; shop: TokenBucket }

interface Client {
  ws: WebSocket; viewer: Viewer; cursor: string; watching: boolean; shopping: boolean; base: string; timer: NodeJS.Timeout | null; expiresAt: number | null; expiry: NodeJS.Timeout | null; limits: Buckets; drops: TokenBucket; warnedAt: number;
  /** this socket's id in relayed match messages (a player keeps to one socket of the other player) */
  conn: string;
  /** matches this socket was told it may not send to (told once each) */
  denied: Set<string>;
}
/** setTimeout's longest wait: a sign-in that lasts longer is ended by the sweep */
const MAX_TIMER_MS = 2 ** 31 - 1;

export class LiveHub {
  private o: Office;
  private auth: Auth;
  private wss: WebSocketServer;
  private clients = new Set<Client>();
  private off: () => void;
  private ping: NodeJS.Timeout;
  /** per-person relay budgets, shared by all of a person's sockets (forgotten once full again) */
  private people = new Map<string, Buckets>();
  /** claps: one per person per claps.min_interval_seconds, whichever socket they come from */
  private lastClap = new Map<string, number>();
  /** how long a new socket may take to send its hello: then it is closed with 4408 (tests shorten it) */
  helloMs = 10_000;

  constructor(office: Office, auth: Auth) {
    this.o = office;
    this.auth = auth;
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
    this.off = office.onChange((c) => this.onChange(c));
    this.ping = setInterval(() => this.sweep(), 30_000);
  }

  /** Ends the sockets that may not read the office any more and pings the others (every 30 seconds). */
  sweep(now = Date.now()): void {
    for (const c of this.clients) if (!this.ended(c, now) && c.ws.readyState === WebSocket.OPEN) c.ws.ping();
    const t = this.o.now();
    for (const [p, b] of this.people) if (b.match.full(t) && b.watch.full(t)) this.people.delete(p);
    for (const [p, at] of this.lastClap) if (t - at >= this.o.cfg.shop.claps.min_interval_seconds * 1000) this.lastClap.delete(p);
  }

  close(): void {
    this.off();
    clearInterval(this.ping);
    // the sockets close after this returns (and after the office may be closed): forget them now, without notices
    const all = [...this.clients];
    this.clients.clear();
    for (const c of all) {
      if (c.timer) { clearTimeout(c.timer); c.timer = null; }
      if (c.expiry) { clearTimeout(c.expiry); c.expiry = null; }
      try { c.ws.close(1001, 'server stopping'); } catch { /* gone */ }
    }
    this.wss.close();
  }
  get size(): number { return this.clients.size; }

  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer, base: string): void {
    this.wss.handleUpgrade(req, socket, head, (ws) => this.accept(ws, base));
  }

  private send(ws: WebSocket, msg: unknown): void { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); }
  private ctx(c: Client): FeedCtx { return { office: this.o, viewer: c.viewer, base: c.base, now: this.o.now() }; }

  private accept(ws: WebSocket, base: string): void {
    let client: Client | null = null;
    let checking = false;
    // no hello in time: 4408, not 4401, because the sign-in may be fine (an app busy with its first start answers
    // late) and 4401 makes clients renew their token. A hello that is still being checked is not cut off.
    const helloTimer = setTimeout(() => { if (!client && !checking) ws.close(4408, 'No hello in time.'); }, this.helloMs);
    ws.on('message', (raw) => {
      let m: Record<string, unknown>;
      try { m = JSON.parse(String(raw)); } catch { this.send(ws, { t: 'error', code: 'invalid', message: 'Not JSON.' }); return; }
      if (!client) {
        // one hello per socket: while its token is checked, other messages are dropped
        if (checking) return;
        if (m.t !== 'hello' || typeof m.token !== 'string') { this.send(ws, { t: 'error', code: 'unauthorized', message: 'Send hello first.' }); return; }
        checking = true;
        void this.hello(ws, m, base).then((c) => {
          clearTimeout(helloTimer);
          client = c;
        }).catch((e) => {
          clearTimeout(helloTimer);
          const status = e instanceof AuthError ? e.status : 500;
          this.send(ws, { t: 'error', code: status === 403 ? 'forbidden' : status === 401 ? 'unauthorized' : 'server_error', message: e instanceof AuthError ? e.message : 'Server error.' });
          ws.close(status === 403 ? 4403 : 4401);
        });
        return;
      }
      this.message(client, m, sizeOf(raw));
    });
    ws.on('close', () => {
      clearTimeout(helloTimer);
      if (client) this.drop(client);
    });
    ws.on('error', (e) => log.debug('socket error', { error: errMsg(e) }));
  }

  private async hello(ws: WebSocket, m: Record<string, unknown>, base: string): Promise<Client | null> {
    // none mode with impersonate (tests): the token names the person
    const s = await this.auth.session('Bearer ' + String(m.token), this.o.cfg.auth.type === 'none' && this.o.cfg.auth.impersonate ? String(m.token) : null);
    // the socket closed while the token was checked: keep nothing for it
    if (ws.readyState !== WebSocket.OPEN) return null;
    const viewer = s.viewer;
    const now = this.o.now(), L = RELAY_LIMITS;
    const c: Client = { ws, viewer, cursor: this.o.cursor(), watching: false, shopping: false, base, timer: null, expiresAt: s.expiresAt, expiry: null,
      limits: { match: new TokenBucket(L.match.socket, now), watch: new TokenBucket(L.watch.socket, now), shop: new TokenBucket(L.shop.socket, now) }, drops: new TokenBucket(L.drops, now), warnedAt: -Infinity,
      conn: randomBytes(6).toString('hex'), denied: new Set() };
    this.send(ws, { t: 'welcome', person: viewer.person || 'guest', cursor: c.cursor });
    const since = typeof m.cursor === 'string' ? m.cursor : null;
    const d = since ? delta(this.ctx(c), since) : null;
    if (since && d === null) { /* nothing changed since the client's cursor */ }
    else this.send(ws, d && !('full' in d) ? d : { t: 'feed', cursor: c.cursor, full: snapshot(this.ctx(c)) });
    this.clients.add(c);
    // the socket ends the moment its sign-in does (the sweep would be up to 30 seconds late)
    const left = c.expiresAt == null ? null : c.expiresAt - Date.now();
    if (left != null && left < MAX_TIMER_MS) c.expiry = setTimeout(() => { c.expiry = null; this.ended(c, Math.max(Date.now(), c.expiresAt!)); }, Math.max(0, left));
    if (m.watching !== false && viewer.person) this.setWatching(c, true);
    return c;
  }

  /** Closes a socket whose sign-in expired or whose person left the office. True when it did. */
  private ended(c: Client, now = Date.now()): boolean {
    const expired = c.expiresAt != null && now >= c.expiresAt;
    const gone = !!c.viewer.person && !this.o.ids.people.has(c.viewer.person);
    if (!expired && !gone) return false;
    log.debug('live socket ended', { why: expired ? 'the sign-in expired' : 'not in the office' });
    this.send(c.ws, { t: 'error', code: expired ? 'unauthorized' : 'forbidden', message: expired ? 'Your sign-in has expired. Sign in again.' : 'You are not a member of this office.' });
    try { c.ws.close(expired ? 4401 : 4403); } catch { /* already gone */ }
    this.drop(c);
    return true;
  }
  /** Forgets a client (idempotent). */
  private drop(c: Client): void {
    if (!this.clients.delete(c)) return;
    if (c.timer) { clearTimeout(c.timer); c.timer = null; }
    if (c.expiry) { clearTimeout(c.expiry); c.expiry = null; }
    if (c.watching) this.setWatching(c, false);
    if (c.shopping) this.setShopping(c, false);
  }

  private message(c: Client, m: Record<string, unknown>, size: number): void {
    if (this.ended(c)) return;
    const now = this.o.now();
    switch (m.t) {
      case 'ping': this.send(c.ws, { t: 'pong' }); return;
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
            this.send(c.ws, { t: 'error', code: 'forbidden', match: m.match, message: !row ? 'There is no such match.' : !player ? 'You do not play this match.' : row.state === 'open' ? 'The challenge is not accepted yet.' : 'This match is over.' });
          }
          return;
        }
        const other = String(row!.from_p === me ? row!.to_p : row!.from_p);
        const out = JSON.stringify({ t: 'match', match: m.match, person: me, conn: c.conn, ...(Number.isInteger(m.seq) ? { seq: m.seq } : {}), ...(m.state && typeof m.state === 'object' ? { state: m.state } : {}) });
        for (const x of this.clients) if (x.viewer.person === other && x.ws.readyState === WebSocket.OPEN) x.ws.send(out);
        return;
      }
      default: this.send(c.ws, { t: 'error', code: 'invalid', message: 'Unknown message.' });
    }
  }

  /** Spends a relay token from the socket and from its person. False when either is out. */
  private allow(c: Client, kind: Relay, now: number): boolean {
    const p = c.viewer.person!;
    let b = this.people.get(p);
    if (!b) { b = { match: new TokenBucket(RELAY_LIMITS.match.person, now), watch: new TokenBucket(RELAY_LIMITS.watch.person, now), shop: new TokenBucket(RELAY_LIMITS.shop.person, now) }; this.people.set(p, b); }
    return c.limits[kind].take(now) && b[kind].take(now);
  }
  /** A message over the limits was dropped: tell the sender now and then; close a socket that keeps flooding. */
  private dropped(c: Client, now: number): void {
    if (!c.drops.take(now)) {
      this.send(c.ws, { t: 'error', code: 'rate_limited', message: 'Too many messages. Connect again later.' });
      try { c.ws.close(4429, 'rate limited'); } catch { /* already gone */ }
      this.drop(c);
      return;
    }
    if (now - c.warnedAt >= RELAY_LIMITS.warnEveryMs) {
      c.warnedAt = now;
      this.send(c.ws, { t: 'error', code: 'rate_limited', message: 'Too many messages: some were not sent on.' });
    }
  }

  private setWatching(c: Client, on: boolean): void {
    if (c.watching === on || !c.viewer.person) return;
    c.watching = on;
    const p = c.viewer.person, n = (this.o.watchers.get(p) || 0) + (on ? 1 : -1);
    if (n > 0) this.o.watchers.set(p, n); else this.o.watchers.delete(p);
    if ((on && n === 1) || (!on && n <= 0)) { this.broadcast({ t: 'watch', person: p, watching: on }); this.o.changed(['live']); }
  }

  /** A person has the shop open on one of their sockets or more: everyone hears the first open, the last close and
   * each item they try on while it is open. */
  private setShopping(c: Client, on: boolean, item?: string): void {
    const p = c.viewer.person;
    if (!p) return;
    const at = iso(this.o.now());
    if (c.shopping !== on) {
      c.shopping = on;
      const n = (this.o.shoppers.get(p) || 0) + (on ? 1 : -1);
      if (n > 0) this.o.shoppers.set(p, n); else this.o.shoppers.delete(p);
      if ((on && n === 1) || (!on && n <= 0)) {
        this.broadcast({ t: 'shop', person: p, on, ...(on && item ? { item } : {}), at });
        this.o.changed(['live']);
        return;
      }
    }
    if (on && item) this.broadcast({ t: 'shop', person: p, on, item, at });
  }

  private broadcast(msg: unknown, except?: Client): void {
    const s = JSON.stringify(msg);
    for (const c of this.clients) if (c !== except && c.ws.readyState === WebSocket.OPEN) c.ws.send(s);
  }

  /** Each client gets what changed since its own cursor (coalesced for 200 ms). */
  private onChange(_note: ChangeNote): void {
    for (const c of this.clients) {
      if (c.timer) continue;
      c.timer = setTimeout(() => {
        c.timer = null;
        if (this.ended(c)) return;
        try {
          const d = delta(this.ctx(c), c.cursor);
          if (d) { this.send(c.ws, d); c.cursor = String(d.cursor); }
        } catch (e) { log.warn('live delta failed', { error: errMsg(e) }); }
      }, 200);
    }
  }
}
