// The games that people of a club play together in real time (spec/docs/transport.md, Playing together): which rooms there
// are, who may sit in them, the bets, and what the feed says about them. A game itself is a Room (court/room.ts).
//
// All of it is in memory. A server that stops in the middle of a game, or a hosted world that is moved, loses the game and
// never a coin: a bet moves coins only at the end of its game, in one transaction, and until then its challenge stays
// accepted. The one timer runs only while somebody plays, so a hosted world still sleeps at all other times.
import { settleChallenge } from './challenges.ts';
import { HZ, version } from './court/rules/line.js';
import { rules as padel } from './court/rules/padel.js';
import { rules as soccer } from './court/rules/soccer.js';
import { Room, type Able, type Line, type Result, type Rules } from './court/room.ts';
import { featureOn } from './feed.ts';
import { send } from './kickoff.ts';
import type { Sock } from './live.ts';
import { log, errMsg } from './log.ts';
import type { Office } from './office.ts';
import { iso, localDate } from './time.ts';
import type { Viewer } from './types.ts';

interface Peer { readonly sock: Sock; readonly viewer: Viewer; readonly expiresAt: number | null }
type Doc = Record<string, unknown>;
type Refusal = 'full' | 'old' | 'busy' | 'forbidden' | 'unavailable' | 'nobody' | 'gone' | 'lost';
/** A game in the feed (live.courts). seats: who sits there, null for a robot. waiting: the other one is not here yet. */
export interface CourtDoc { id: string; seats: Array<string | null>; score: [number, number]; waiting?: true }

/** A room, and who is in it by which socket. */
interface Court {
  room: Room;
  here: Map<string, Peer>;
  /** the challenge that is played here; done: it has its result, and what they play now is for fun */
  bet: string | null;
  began: boolean;
  done: boolean;
  /** a bet that waits: who is here, but in a window that nobody looks at; and whether both were here once */
  away: Set<string>;
  both: boolean;
  /** when it is given up (ms), while nobody plays */
  until: number;
}

/** Where the time comes from: tests have their own. When the server was busy for a moment, messages wait for it: they are
 *  read before the games go on, so hands that came in time count in time. */
export interface Clock { now(): number; every(ms: number, work: () => void): () => void }
const soon: (work: () => void) => void = typeof setImmediate === 'function' ? setImmediate : (work) => { work(); };
const CLOCK: Clock = {
  now: () => performance.now(),
  every: (ms, work) => {
    let on = true;
    const t = setInterval(() => soon(() => { if (on) work(); }), ms);
    return () => { on = false; clearInterval(t); };
  },
};

const RULES: Record<string, Rules> = { padel, soccer };
/** Open rooms at most, and their names: open, open-2, … */
const ROOMS = 12, OPEN = /^open(?:-([2-9]|1[0-2]))?$/;
const openName = (n: number): string => (n === 1 ? 'open' : `open-${n}`);
/** How often the games are looked at while somebody plays (ms). A game has 60 steps a second. */
const BEAT_MS = 16;
/** An open room without people is kept for a minute: somebody whose line broke finds their game again. */
const EMPTY_MS = 60_000;
/** How long somebody waits for the other one of a bet, and how long a bet that both have left waits for them. */
const WAIT_MS = 3 * 60_000, LEFT_MS = 2 * 60_000;
/** After so many steps of a bet both must have shown their hands. A page that draws does it ten times a second. */
const SHOW = 10 * HZ;
/** Somebody who does nothing for so long loses the seat to a robot. */
const IDLE_MS = 5 * 60_000;
/** The feed has a new score at most this often. */
const TELL_MS = 4000;
/** More bytes than this still on their way to somebody: no more words for now. */
const FULL = 16 * 1024;
/** "Come again" is said to one socket at most this often. */
const LOST_MS = 1000;

export class Courts {
  private readonly o: Office;
  private readonly clock: Clock;
  private readonly courts = new Map<string, Court>();
  /** Where each socket plays. */
  private readonly at = new Map<Peer, { court: Court; person: string }>();
  /** The seats of people whose line broke: theirs again while they are free. */
  private readonly were = new Map<string, { court: Court; seats: number[]; until: number }>();
  private readonly lostAt = new WeakMap<Peer, number>();
  private stop: (() => void) | null = null;
  private last = 0;
  private told = '[]';
  private toldAt = -Infinity;

  constructor(office: Office, clock: Clock = CLOCK) { this.o = office; this.clock = clock; }

  /** The game of this club, or null: not a club, or it has no matches. */
  private get rules(): Rules | null { return featureOn(this.o, 'matches') ? RULES[this.o.cfg.world.theme] ?? null : null; }
  /** Who plays: the people that the club's matches have too (WorldMatches.people). */
  private player({ viewer: { member, person } }: Peer): string | null {
    const p = member && person ? this.o.ids.people.get(person) : undefined;
    return p?.kind === 'human' && p.shown !== false && this.o.ids.isPlayer(person!) ? person : null;
  }
  private able(person: string): Able {
    const { stamina, speed, power, form } = this.o.worldMatches.statsOf(person, localDate(this.o.now(), this.o.cfg.office.timezone));
    return { stamina, speed, power, form };
  }

  private no(c: Peer, code: Refusal, message: string): void { send(c, JSON.stringify({ t: 'play', op: 'no', code, message })); }

  /** A message { t: 'play', op, … } (court/rules/line.js). True for what a page sends all the time: it changes nothing but
   *  the memory. */
  message(c: Peer, m: Doc, now: number): true | undefined {
    const at = this.at.get(c);
    if (m.op === 'h' || m.op === 'mood') {
      const p = at?.court.room.people.get(at.person);
      if (p?.line) { if (m.op === 'h') at!.court.room.hear(p, m, !!at!.court.bet && !at!.court.done); else at!.court.room.mood(p, m.k); }
      // the server forgot this game (it started again, or it slept): the page asks for its seat again
      else if (!at && now - (this.lostAt.get(c) ?? -Infinity) >= LOST_MS) { this.lostAt.set(c, now); this.no(c, 'lost', 'This game is gone. Ask for a seat again.'); }
      return true;
    }
    if (m.op === 'join') this.join(c, m, now);
    else if (m.op === 'leave') this.leave(c, now);
    else if (at && !at.court.bet && (m.op === 'seat' || m.op === 'more' || m.op === 'less')) {
      const { room } = at.court, p = room.people.get(at.person)!;
      if (m.op === 'seat') room.sit(p, m.seat); else if (m.op === 'more') room.more(p); else room.less(p);
    }
    this.tell(now);
  }

  private join(c: Peer, m: Doc, now: number): void {
    const { rules } = this, person = this.player(c);
    if (!rules) return this.no(c, 'unavailable', 'There is no game to play here.');
    if (!person) return this.no(c, 'forbidden', 'Only the people of this club play here.');
    if (m.v !== version(rules)) return this.no(c, 'old', 'This page is from before an update. Load it again.');
    const asked = typeof m.room === 'string' ? m.room : '', bet = /^bet:([\w-]{1,64})$/.exec(asked)?.[1];
    if (!bet && !OPEN.test(asked)) return this.no(c, 'forbidden', 'There is no such room.');
    // Somebody plays in one place at a time, and the device that asks last has it. Who asks again for the room they are in
    // stays there: their page missed something, or it only says that it still waits.
    const here = this.at.get(c)?.court, stays = here && (bet ? here.bet === bet : !here.bet && (asked === 'open' || asked === here.room.id));
    for (const [x, { person: p }] of this.at) if (p === person && (x !== c || !stays)) { this.leave(x, now); if (x !== c) this.no(x, 'busy', 'You play on another device now.'); }
    if (bet) this.bet(c, person, bet, asked, m.away === true, rules, now);
    else if (stays) here.room.come(here.room.people.get(person)!, this.line(c), asked);
    else this.open(c, person, asked, m.count === 2 ? 2 : 1, m.side === 0 || m.side === 1 ? m.side : null, rules, now);
    this.run();
  }

  private line(c: Peer): Line { return { send: (text) => send(c, text), full: () => (c.sock.bufferedAmount ?? 0) > FULL }; }
  private make(id: string, bet: string | null, rules: Rules): Court {
    // How good the robots are on a side without people; beside a person a robot is always a "normal" partner. In a bet
    // they are the weakest there are: nobody may win more often by going away.
    const level = bet ? 'easy' : this.o.worldMatches.settings()?.bot_level ?? 'normal';
    const court: Court = { room: new Room(id, rules, { seed: Math.floor(Math.random() * 2 ** 31), level }), here: new Map(), bet, began: !bet, done: false, away: new Set(), both: false, until: Infinity };
    this.courts.set(id, court);
    return court;
  }
  private enter(c: Peer, person: string, court: Court): void {
    court.here.set(person, c);
    this.at.set(c, { court, person });
  }

  /** The club's open rooms: the seats that somebody just had, the room they name ("open-2"), or the one with the most
   *  people that still has a place for them; else a new one. */
  private open(c: Peer, person: string, asked: string, count: number, side: number | null, rules: Rules, now: number): void {
    this.tidy(now);
    const was = this.were.get(person), rooms = Array.from({ length: ROOMS }, (_, i) => openName(i + 1));
    this.were.delete(person);
    let court: Court | undefined, seats: number[] = [];
    if (was && (asked === 'open' || asked === was.court.room.id) && this.courts.get(was.court.room.id) === was.court && was.court.room.isFree(was.seats)) { court = was.court; seats = was.seats.slice(0, count); }
    else {
      const open = rooms.flatMap((id) => this.courts.get(id) ?? []).sort((a, b) => b.here.size - a.here.size), named = asked === 'open' ? undefined : this.courts.get(asked);
      court = [...(named ? [named] : []), ...open].find((x) => (seats = x.room.free(count, side)).length);
      if (!court) {
        const id = rooms.find((x) => !this.courts.has(x));
        if (!id) return this.no(c, 'full', 'Every place is taken. Try again in a moment.');
        court = this.make(id, null, rules);
        seats = court.room.free(count, side);
      }
    }
    this.enter(c, person, court);
    court.until = Infinity;
    court.room.come(court.room.keep(person, seats, this.able(person)), this.line(c), asked);
  }

  /** A bet: only its two people, each with a robot beside them. It begins when both are here and look. A page in a window
   *  that nobody looks at (away) draws nothing and sends no hands: a weak robot would play there for that person's coins. */
  private bet(c: Peer, person: string, id: string, asked: string, away: boolean, rules: Rules, now: number): void {
    let court = this.courts.get(asked);
    if (!court?.began) {
      const row = this.o.store.get('SELECT from_p, to_p, state FROM challenges WHERE id = ?', id), two = row ? [String(row.from_p), String(row.to_p)] : [];
      if (!two.includes(person)) return this.no(c, 'forbidden', row ? 'You do not play this match.' : 'There is no such match.');
      if (row!.state !== 'accepted') {
        // (it can end while somebody waits here: too late, or its result was told in another way)
        const why = row!.state === 'open' ? 'The challenge is not accepted yet.' : 'This match is over.';
        for (const x of new Set([c, ...(court?.here.values() ?? [])])) this.no(x, 'forbidden', why);
        if (court) this.finish(court);
        return;
      }
      if (!court) {
        court = this.make(asked, id, rules);
        for (const [side, p] of two.entries()) court.room.keep(p, court.room.free(1, side), this.able(p));
        const made = court;
        made.room.onover = (r) => this.settle(made, r);
        made.until = now + WAIT_MS;
      }
    }
    const { room } = court, p = room.people.get(person);
    if (!p) return this.no(c, 'forbidden', 'You do not play this match.');
    this.enter(c, person, court);
    if (this.off(court)) return;
    if (!court.began) {
      if (away) court.away.add(person); else court.away.delete(person);
      // (whoever came first has waited already: with the other one there it is the whole time again, once)
      if (court.here.size === 2 && !court.both) { court.both = true; court.until = now + WAIT_MS; }
      if (court.here.size < 2 || court.away.size) return now >= court.until ? this.nobody(court) : this.wait(court);
    }
    court.until = Infinity;
    if (court.began) return room.come(p, this.line(c), asked);
    court.began = true;
    this.o.playing.add(id);
    for (const [who, x] of court.here) room.come(room.people.get(who)!, this.line(x), asked);
  }
  /** Everybody in a bet that waits hears until when, whether the other one is here too, and whether that one does not look:
   *  then their page calls them, and it begins when they are back. */
  private wait(court: Court): void {
    for (const [who, x] of court.here) {
      const other = [...court.here.keys()].find((p) => p !== who);
      send(x, JSON.stringify({ t: 'play', op: 'wait', until: iso(court.until), ...(other && { here: other, ...(court.away.has(other) && { away: true }) }) }));
    }
  }
  private nobody(court: Court): void {
    const why = court.both ? 'You two missed each other.' : 'The other one did not come.';
    for (const x of court.here.values()) this.no(x, 'nobody', `${why} Your challenge stays: try again when you are both here.`);
    this.finish(court);
  }

  /** Was one of the two of a bet taken out of the club? Then there is nobody to win from or to pay: the match is off, no
   *  coin moves, its challenge is over, and whoever is still here hears it. */
  private off(court: Court): boolean {
    const { bet, room } = court, member = (p: string): boolean => this.o.ids.people.has(p);
    if (!bet || court.done || [...room.people.keys()].every(member)) return false;
    this.o.store.tx(() => {
      this.o.store.run("UPDATE challenges SET state = 'expired' WHERE id = ? AND state = 'accepted'", bet);
      this.o.changed(['matches']);
    });
    for (const [p, x] of court.here) if (member(p)) this.no(x, 'gone', 'The other one is not in this club any more. This match is off, and no coins moved.');
    this.finish(court);
    this.run();
    return true;
  }

  /** The first game of a bet ended: its result and its coins, once. What they play after it is for fun. */
  private settle(court: Court, { side, score }: Result): Map<string, number> | null {
    if (court.done || (side !== 0 && side !== 1) || this.off(court)) return null;
    const { room } = court, [a, b] = [...room.people.values()], first = room.rules.sides[a.seats[0]] === side, winner = first ? a.person : b.person, loser = first ? b.person : a.person;
    const pot = this.o.store.tx(() => {
      const c = this.o.store.get('SELECT * FROM challenges WHERE id = ?', court.bet!);
      if (!c || String(c.state) !== 'accepted') return null;
      const done = settleChallenge(this.o, c, winner, { score: `${score[side]}–${score[1 - side]}`, ghost: false, live: true }, this.o.now());
      this.o.changed(done.sections, done.events);
      return done.pot;
    });
    court.done = true;
    this.o.playing.delete(court.bet!);
    return pot === null ? null : new Map([[winner, pot], [loser, -pot]]);
  }

  /** Somebody left, or their socket ended. In an open room their seats are free (theirs again if they come back soon); in
   *  a bet a robot plays for them. */
  leave(c: Peer, now = this.o.now()): void {
    const at = this.at.get(c);
    if (!at) return;
    const { court, person } = at, { room } = court, p = room.people.get(person);
    this.at.delete(c);
    court.here.delete(person);
    court.away.delete(person);
    if (this.off(court)) return this.tell(now);
    if (court.bet) { if (p?.line) room.away(p); }
    else if (p) { this.were.set(person, { court, seats: p.seats, until: now + EMPTY_MS }); room.go(person); }
    if (!court.here.size) {
      court.until = now + (court.bet ? LEFT_MS : EMPTY_MS);
      if (court.bet && (!court.began || court.done)) this.finish(court);
    } else if (!court.began) this.wait(court);
    this.run();
    this.tell(now);
  }
  private finish(court: Court): void {
    for (const x of court.here.values()) this.at.delete(x);
    court.here.clear();
    for (const p of court.room.people.values()) p.line = null;
    this.courts.delete(court.room.id);
    if (court.bet) this.o.playing.delete(court.bet);
  }

  /** What nobody needs any more goes. */
  private tidy(now: number): void {
    for (const court of [...this.courts.values()]) if (now >= court.until) { if (court.here.size) this.nobody(court); else this.finish(court); }
    for (const [person, w] of this.were) if (now >= w.until) this.were.delete(person);
  }
  /** With the hub's sweep: people who may not play any more, who did nothing for long, and rooms without people. */
  sweep(now: number): void {
    if (!this.rules) for (const court of [...this.courts.values()]) { for (const x of court.here.values()) this.no(x, 'unavailable', 'There is no game to play here.'); this.finish(court); }
    for (const court of [...this.courts.values()]) this.off(court);
    for (const [c, { court, person }] of [...this.at]) {
      const p = court.room.people.get(person), idle = !!p?.line && court.room.idle(p) >= IDLE_MS;
      if (c.sock.state === 'open' && this.player(c) === person && !idle) continue;
      this.leave(c, now);
      if (idle) this.no(c, 'nobody', 'You were away for a while, so a robot has your place. Come back any time.');
    }
    this.tidy(now);
    this.run();
    this.tell(now);
  }

  /** The timer runs while somebody plays. */
  private run(): void {
    const on = [...this.courts.values()].some((x) => x.room.playing);
    if (on && !this.stop) { this.last = this.clock.now(); this.stop = this.clock.every(BEAT_MS, () => this.beat()); }
    if (!on && this.stop) { this.stop(); this.stop = null; }
  }
  private beat(): void {
    const t = this.clock.now(), ms = t - this.last;
    this.last = t;
    for (const court of [...this.courts.values()]) {
      if (!court.room.playing) continue;
      // It began, and one of the two has not shown any hands: nobody is at that page, whatever it said. Then it never was.
      if (court.bet && !court.done && court.room.tick > SHOW && [...court.room.people.values()].some((p) => !p.shown)) { this.nobody(court); this.run(); continue; }
      try { court.room.run(ms); } catch (e) {
        // a game that breaks ends for its people, and for nobody else; a bet is as before it
        log.error('a game broke', { game: court.room.rules.name, error: errMsg(e) });
        for (const x of court.here.values()) this.no(x, 'unavailable', 'This game broke. Start another one.');
        this.finish(court);
        this.run();
      }
    }
    try { this.tell(this.o.now()); } catch (e) { log.error('the feed did not hear who plays', { error: errMsg(e) }); }
  }

  /** The feed hears who plays: at once while no game is on, else it is looked at every few seconds. */
  private tell(now: number): void {
    if (this.stop && now - this.toldAt < TELL_MS && now >= this.toldAt) return;
    const doc = [...this.courts.values()].filter((x) => x.here.size).map(({ room, began, here }): CourtDoc => {
      const seats = began ? room.seats : room.seats.map((_, i) => [...room.people.values()].find((p) => here.has(p.person) && p.seats.includes(i))?.person ?? null);
      return { id: room.id, seats, score: room.score ?? [0, 0], ...(began ? {} : { waiting: true }) };
    }), text = JSON.stringify(doc);
    this.toldAt = now;
    if (text === this.told) return;
    this.o.courts = doc;
    this.o.changed(['live']);
    this.told = text;
  }

  /** The hub closes: no timer and no game is left. */
  end(): void {
    for (const court of [...this.courts.values()]) this.finish(court);
    this.stop?.();
    this.stop = null;
    this.o.courts = [];
  }
}
