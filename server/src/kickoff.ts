// One casual 4v4 game in a soccer world. The first player runs the game; the server owns only the roster and
// forwards numbers. Nothing here enters a feed, a socket's saved record, a challenge, the calendar or the ledger.
// On a cold wake clients join again. A new room id makes every packet from the previous game obsolete.
import { randomBytes } from 'node:crypto';
import type { Sock } from './live.ts';
import type { Office } from './office.ts';
import type { Viewer } from './types.ts';

interface Peer { sock: Sock; viewer: Viewer; expiresAt: number | null }

/** A private playtest can admit anonymous friends without creating accounts or an Office. */
interface Venue {
  now(): number;
  available(): boolean;
  eligible(person: string): boolean;
  restorePlaces?: boolean;
}
interface Seat { person: string; slot: number; heard: number }
type Refusal = 'full' | 'duplicate' | 'unavailable' | 'resync' | 'forbidden';
const MAX_NUMBER = 2 ** 31 - 1;
const STALE_MS = 8000;

/** Skip an obsolete snapshot or input on a slow link. A broken receiver must never end the sender's live socket.
 *  (walk.ts too.) */
export function send({ sock }: { readonly sock: Sock }, text: string, replaceable = false): void {
  try {
    if (sock.state !== 'open' || (replaceable && (sock.bufferedAmount ?? 0) > 32 * 1024)) return;
    sock.send(text);
  } catch {
    try { sock.close(1011, 'Server error.'); } catch { /* gone; the next packet also checks each socket */ }
  }
}

export class Kickoff {
  private readonly venue: Venue;
  private readonly places?: string[];
  /** Map order makes the longest continuously joined player host. The positions themselves never move. */
  private readonly seats = new Map<Peer, Seat>();
  /** Sequences follow a connection even across a leave and rejoin or a change of host. */
  private readonly seq = new WeakMap<Peer, number>();
  private readonly resyncAt = new WeakMap<Peer, number>();
  private room = '';
  private rev = 0;

  constructor(office: Office | Venue) {
    this.venue = 'eligible' in office ? office : {
      now: () => office.now(),
      available: () => office.cfg.world.theme === 'soccer' && office.cfg.office.features?.matches !== false,
      // Same eligibility as WorldMatches.people(), without scanning the whole club on every frame.
      eligible: (p) => {
        const person = office.ids.people.get(p);
        return person?.kind === 'human' && person.shown !== false && office.ids.isPlayer(p);
      },
    };
    if (this.venue.restorePlaces) this.places = Array<string>(8).fill('');
  }

  private player(c: Peer): string | null {
    const p = c.viewer.person;
    return c.viewer.member && p && this.venue.eligible(p) ? p : null;
  }

  private error(c: Peer, code: Refusal): void {
    // Several old frames may already be on the way when a roster changes. One retry request is enough.
    if (code === 'resync') {
      const now = this.venue.now();
      if (now < (this.resyncAt.get(c) ?? -Infinity)) return;
      this.resyncAt.set(c, now + 1000);
    }
    send(c, JSON.stringify({ t: 'kickoff', op: 'error', code }));
  }

  private slots(): string[] {
    const slots = Array<string>(8).fill('');
    for (const { person, slot } of this.seats.values()) slots[slot] = person;
    return slots;
  }

  private roster(only?: Peer): void {
    const host = this.seats.values().next().value;
    if (!host) return;
    const text = JSON.stringify({ t: 'kickoff', op: 'roster', room: this.room, rev: this.rev, host: host.slot, slots: this.slots() });
    if (only) send(only, text);
    else for (const c of this.seats.keys()) send(c, text);
  }

  /** Checked on each packet and disconnect, also on the existing live sweep. There is no game timer. A normal
   *  office ping does not keep a place in the game. Check receivers' membership and token expiry before sending. */
  sweep(now: number, leaving?: Peer): boolean {
    if (leaving && !this.seats.has(leaving)) return false;
    const size = this.seats.size, wall = Date.now();
    if (!this.venue.available()) this.seats.clear();
    for (const [c, s] of this.seats) {
      if (c === leaving || now - s.heard >= STALE_MS || c.sock.state !== 'open' ||
          (c.expiresAt !== null && c.expiresAt <= wall) || this.player(c) !== s.person) this.seats.delete(c);
    }
    if (this.seats.size === size) return false;
    if (!this.seats.size) { this.room = ''; this.rev = 0; this.places?.fill(''); }
    else { this.rev++; this.roster(); }
    return true;
  }

  /** Only accepted game data returns true. It needs no database work or change to a host's alarm. */
  message(c: Peer, m: Record<string, unknown>, bytes: number, now: number): true | undefined {
    const changed = this.sweep(now);
    if (c.sock.state !== 'open') return;
    if (!this.venue.available()) { this.error(c, 'unavailable'); return; }
    const { op } = m;
    const person = this.player(c);
    if (!person) { this.error(c, 'forbidden'); return; }
    const seat = this.seats.get(c);
    if (op === 'join') {
      const team = m.team === undefined ? -1 : m.team;
      if (bytes > 512 || (team !== -1 && team !== 0 && team !== 1) || Object.keys(m).length !== (m.team === undefined ? 2 : 3)) {
        this.error(c, 'forbidden'); return;
      }
      if (seat) {
        seat.heard = now;
        if (!changed) this.roster(c);
        return;
      }
      const slots = this.slots();
      if (slots.includes(person)) { this.error(c, 'duplicate'); return; }
      if (this.seats.size === 8) { this.error(c, 'full'); return; }
      const blue = slots.slice(0, 4).filter(Boolean).length;
      const preferBlue = team === 0 || (team === -1 && blue <= this.seats.size - blue);
      const coral = slots.indexOf('', 4);
      let slot = preferBlue || coral < 0 ? slots.indexOf('') : coral;
      // A returning phone can reclaim its old robot if that place is still free. It cannot displace a
      // new player or regain the captaincy. Only remember the last holder of each of the eight places.
      if (this.places) {
        const last = this.places.indexOf(person);
        if (last >= 0) {
          if (!slots[last] && (team === -1 || team === Math.floor(last / 4))) slot = last;
          this.places[last] = '';
        }
        this.places[slot] = person;
      }
      if (!this.room) this.room = randomBytes(12).toString('hex');
      this.seats.set(c, { person, slot, heard: now });
      this.rev++;
      this.roster();
      return;
    }

    if (op !== 'frame' && op !== 'input') { this.error(c, 'forbidden'); return; }
    const host = this.seats.keys().next().value;
    if (!seat || !host || m.room !== this.room || m.rev !== this.rev) { this.error(c, 'resync'); return; }
    const frame = op === 'frame', maxBytes = frame ? 6144 : 512;
    const { seq, state } = m;
    // Only t, op, room, rev, seq and state. A client cannot supply a slot, sender or any other fields.
    if (frame !== (c === host) || bytes > maxBytes || Object.keys(m).length !== 6 ||
        typeof seq !== 'number' || !Number.isInteger(seq) || seq < 1 || seq > MAX_NUMBER ||
        !Array.isArray(state) || !state.length || state.length > (frame ? 450 : 8) ||
        !state.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= MAX_NUMBER)) {
      this.error(c, 'forbidden'); return;
    }
    if (seq <= (this.seq.get(c) ?? 0)) { this.error(c, 'resync'); return; }
    const text = JSON.stringify({ t: 'kickoff', op, room: this.room, rev: this.rev, seq, slot: seat.slot, state });
    // Re-encoding a number can make it longer. The server's envelope, entirely ASCII, must fit too.
    if (text.length > maxBytes) { this.error(c, 'forbidden'); return; }
    this.seq.set(c, seq);
    seat.heard = now;
    if (frame) { for (const peer of this.seats.keys()) if (peer !== host) send(peer, text, true); }
    else send(host, text, true);
    return true;
  }
}
