// Walking together (spec/docs/transport.md): people who have the office open see each other walk through it. The hub
// passes on where somebody is and what they do, at once, between the sockets that said on: whoever wants to see the
// others is seen as well. Only what is listed here goes through: numbers within limits, words of a list, people of the
// office. No text, and nothing of it is in the feed, in the store or in a log.
//
// All of it is in memory, as in the soccer room (kickoff.ts). But who said on is in the socket's record too, with the
// last place that person came to rest at (RESTS): after a hibernation, which begins when nobody has moved for a while,
// a newcomer still finds everybody.
import type { Office } from './office.ts';
import type { Sock } from './live.ts';
import type { Viewer } from './types.ts';
import { featureOn } from './feed.ts';
import { send } from './kickoff.ts';

/** Where somebody is (f: the floor; p: metres, and the turn in radians) and what they do; `n` says which thing, `to` with
 *  whom, `v` how something is thrown. In a room of somebody's own (homes.ts) f is -1, and `to` says whose room it is. */
export interface Step { f: number; p: number[]; do: string; n?: number; to?: string; v?: number[] }
/** What the hub keeps for a socket that said on: its last step and when it came (0: before a hibernation; -1: none yet);
 *  when a step of somebody who only moved on last went to the people on their floor (`near`) and on the others (`far`). */
export interface Walker { step: Step | null; at: number; near: number; far: number }
export interface Peer { readonly sock: Sock; readonly viewer: Viewer; walker: Walker | null }

/** What somebody may do. On the way: TRAVELS; at rest: RESTS. */
const DOES: ReadonlySet<string> = new Set(['stand', 'walk', 'run', 'sit', 'wave', 'dance', 'laugh', 'ride', 'slide', 'float', 'throw', 'catch', 'smack', 'poke', 'point', 'sleep']);
const TRAVELS: ReadonlySet<string> = new Set(['walk', 'run', 'ride', 'slide', 'float']);
const RESTS: ReadonlySet<string> = new Set(['stand', 'sit', 'sleep']);
/** The limits of a step's numbers: floors, metres to the sides and up (an office may have 400 floors), `n`, and `v`. */
const LIMITS = { floor: [-2, 400], side: [-200, 200], up: [-50, 2000], n: [0, 9999], throw: [-100, 100] } as const;
/** Up to so many sockets everybody gets every step. In a bigger crowd, about so many messages a second at most carry the
 *  steps of people who only move on: to people in the same place (a floor, or somebody's room), and to those in the others (there also at most one a
 *  second from each). A step goes to everybody else, so a crowd costs the square of its size. */
const CROWD = 24, NEAR_PER_SECOND = 10_000, FAR_PER_SECOND = 5000, FAR_MS = 1000;

/** Whether somebody with this last step is where `s` is. */
const together = (last: Step | null, s: Step): boolean => last?.f === s.f && (s.f >= 0 || last.to === s.to);

type Doc = Record<string, unknown>;
const within = (v: unknown, [least, most]: readonly [number, number]): v is number => typeof v === 'number' && v >= least && v <= most;
/** To a millimetre: a client's long fractions are not worth their bytes. */
const mm = (n: number): number => Math.round(n * 1000) / 1000;

/** A step made anew from the fields it may have, or what is wrong with it. Fields that no step has are left out. */
export function readStep(m: Doc, inOffice: (person: string) => boolean): Step | string {
  const { f, p, n, to, v } = m, L = LIMITS;
  if (!Number.isInteger(f) || !within(f, L.floor)) return `f is a floor: a whole number from ${L.floor[0]} to ${L.floor[1]}.`;
  if (!Array.isArray(p) || p.length !== 4 || !within(p[0], L.side) || !within(p[1], L.up) || !within(p[2], L.side) || !Number.isFinite(p[3])) return `p is [x, y, z, turn]: x and z in metres from ${L.side[0]} to ${L.side[1]}, y from ${L.up[0]} to ${L.up[1]}, and a number for the turn.`;
  if (typeof m.do !== 'string' || !DOES.has(m.do)) return `do is one of ${[...DOES].join(', ')}.`;
  if (n !== undefined && (!Number.isInteger(n) || !within(n, L.n))) return `n is a whole number from ${L.n[0]} to ${L.n[1]}.`;
  if (to !== undefined && (typeof to !== 'string' || !inOffice(to))) return 'to is a person of this office.';
  if (v !== undefined && (!Array.isArray(v) || v.length !== 3 || !v.every((x) => within(x, L.throw)))) return `v is three numbers from ${L.throw[0]} to ${L.throw[1]}.`;
  return {
    f: f as number, p: [mm(p[0]), mm(p[1]), mm(p[2]), mm(p[3] % (2 * Math.PI))], do: m.do,
    ...(n !== undefined ? { n: n as number } : {}), ...(to !== undefined ? { to } : {}), ...(v !== undefined ? { v: v.map(mm) } : {}),
  };
}

export class Walk {
  private readonly o: Office;
  /** Keeps a socket's record (live.ts): who said on or off, who came to rest. */
  private readonly keep: (c: Peer) => void;
  /** The sockets that said on. */
  private readonly peers = new Set<Peer>();

  constructor(office: Office, keep: (c: Peer) => void) { this.o = office; this.keep = keep; }

  /** Only people walk, members whom the office draws: not a guest, an agent, or somebody it hides. */
  private may({ member, person }: Viewer): boolean {
    const p = member && person ? this.o.ids.people.get(person) : undefined;
    return p?.kind === 'human' && p.shown !== false;
  }

  /** On, off or a step. True for a step that was passed on: it changes nothing but the memory. */
  message(c: Peer, m: Doc, now: number): true | undefined {
    if (m.on === false) { this.leave(c); this.keep(c); return; }
    const refuse = (code: string, message: string): undefined => { send(c, JSON.stringify({ t: 'error', code, message })); };
    if (!featureOn(this.o, 'walk')) return refuse('forbidden', 'This office turned that off.');
    if (!this.may(c.viewer)) return refuse('forbidden', 'Only people of this office walk in it.');
    if (m.on === true) { this.join(c); this.keep(c); return; }
    if (m.on !== undefined) return refuse('invalid', 'on is true or false.');
    if (!c.walker) return refuse('invalid', 'Say on first.');
    const s = readStep(m, (p) => this.o.ids.people.has(p));
    if (typeof s === 'string') return refuse('invalid', s);
    this.pass(c, c.walker, s, now);
    if (RESTS.has(s.do)) this.keep(c);
    return true;
  }

  /** After a hibernation: a socket whose record says that it is on, with the step in it. The others have heard it. */
  back(c: Peer, kept: unknown): void {
    if (!this.may(c.viewer)) return;
    const step = kept && typeof kept === 'object' ? readStep(kept as Doc, (p) => this.o.ids.people.has(p)) : null;
    this.enter(c, typeof step === 'string' ? null : step);
  }
  private enter(c: Peer, step: Step | null): void {
    c.walker = { step, at: step ? 0 : -1, near: -Infinity, far: -Infinity };
    this.peers.add(c);
  }

  /** The others hear that somebody is here; and they get one message for each person who is there, with the last step the
   *  hub has of them. */
  private join(c: Peer): void {
    const me = c.viewer.person!;
    if (!c.walker) {
      if (!this.last(me)) this.tell(message(me, null));
      this.enter(c, null);
    }
    const there = new Map<string, Walker>();
    for (const x of this.peers) if (x !== c && x.walker!.at >= (there.get(x.viewer.person!)?.at ?? -1)) there.set(x.viewer.person!, x.walker!);
    for (const [person, { step }] of there) send(c, message(person, step));
  }

  /** Off, or the socket ended. The others hear it when it was the person's last one; else they see the person where the
   *  other one has them. */
  leave(c: Peer): void {
    if (!this.peers.delete(c)) return;
    c.walker = null;
    const person = c.viewer.person!, other = this.last(person);
    if (!other) this.tell(JSON.stringify({ t: 'walk', person, on: false }));
    else if (other.walker!.step) this.tell(message(person, other.walker!.step), other);
  }

  private pass(c: Peer, w: Walker, s: Step, now: number): void {
    const was = w.step, moves = !!was && TRAVELS.has(s.do) && s.do === was.do && s.f === was.f && s.n === was.n && s.to === was.to && !s.v;
    const all = this.peers.size;
    let near = true, far = true;
    if (moves && all > CROWD) {
      let here = 0;
      for (const x of this.peers) if (together(x.walker!.step, s)) here++;
      near = now - w.near >= (all * here * 1000) / NEAR_PER_SECOND;
      far = now - w.far >= Math.max(FAR_MS, (all * (all - here) * 1000) / FAR_PER_SECOND);
    }
    w.step = s;
    w.at = now;
    if (near) w.near = now;
    if (far) w.far = now;
    if (!near && !far) return;
    const text = message(c.viewer.person!, s);
    for (const x of this.peers) if (x !== c && (together(x.walker!.step, s) ? near : far)) send(x, text, moves);
  }

  /** The socket on which a person moved last. */
  private last(person: string): Peer | null {
    let last: Peer | null = null;
    for (const x of this.peers) if (x.viewer.person === person && (!last || x.walker!.at > last.walker!.at)) last = x;
    return last;
  }
  private tell(text: string, except?: Peer): void { for (const x of this.peers) if (x !== except) send(x, text); }
}

/** What the others get: somebody's step, or only that they are there. */
const message = (person: string, s: Step | null): string => JSON.stringify(s ? { t: 'walk', person, ...s } : { t: 'walk', person, on: true });
