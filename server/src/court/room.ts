// One live game and the people in it (spec/docs/transport.md, Playing together). It decides everything: a page sends only
// its hands. No socket in here, no office and no clock: whoever runs it (court.ts) says who comes and who goes, passes on
// what they send, and calls run() often. The rules are the page's own, and so are the words on the line (rules/: copies);
// the page's side of the same game is web/clubs/public/play/live.js.
import { HZ, SILENT, WHOLE, WORD, hands as handsOf, thin, type Packed } from './rules/line.js';

/** What somebody wants to do: sticks from -1 to 1, buttons true or false. */
export type Hand = Record<string, number | boolean>;
/** What somebody's body can, from 1 to 99. */
export interface Able { stamina: number; speed: number; power: number; form: number }
/** side: who won, 0 or 1 (-1: nobody). best: a seat, or -1. */
export interface Result { side: number; score: number[]; best: number }
export interface Game { events: Array<{ type: string; who: number; sure?: boolean }>; score?: unknown }
/** The rules of a game (web/clubs/DESIGN.md). */
export interface Rules {
  readonly name: string; readonly VERSION: string; readonly seats: number; readonly sides: readonly number[]; readonly order?: readonly number[];
  fresh(seed: number, setup?: { able?: Array<Able | null> | null; level?: string }): Game;
  step(game: Game, hands: Array<Hand | null>): void;
  save(game: Game): unknown;
  load(game: Game, saved: unknown): void;
  result(game: Game): Result | null;
  clean(hand: unknown): Hand;
  bodies(game: Game): Array<{ x: number; y: number; z: number }>;
}
/** The way to somebody. full: words that were sent are still waiting for the network. */
export interface Line { send(text: string): void; full(): boolean }

/** Somebody in the room. Without a line they are away: their seats are theirs, and a robot plays there. */
export interface Player {
  readonly person: string;
  seats: number[];
  able: Able;
  line: Line | null;
  /** the room as they asked for it ("open"): so their page knows that this is the answer */
  asked: string;
  /** what they hold now, and what waits for its step */
  hands: Array<Hand | null>;
  buttons: string;
  due: Array<{ at: number; hands: Array<Hand | null>; buttons: string }>;
  /** steps since they were heard; the step when their hands last changed; the one from which on they may show a mood again */
  quiet: number;
  touched: number;
  felt: number;
  /** how many steps too early their hands came, at least, since the last word */
  early: number | null;
  /** the last word they have, the last one sent to them, and whether some were left out after it */
  got: number;
  sent: number;
  missed: boolean;
  /** they have just come: the next word to them is the whole room */
  fresh: boolean;
  /** something came from their hands in this room, even if they only stood still */
  shown: boolean;
}

/** Hands for a step so far away are not of this game (4 s). */
const FAR = 240;
/** So many steps of words may be under way to somebody (2 s): more would only pile up on a slow line. */
const BEHIND = 120;
/** At most so much time at once after a pause of the computer (ms): what is longer is lost, for everybody. (A second is 60
 *  steps, and those take a few milliseconds.) */
const LATE_MS = 1000;
/** Steps between two moods of one person, and how many moods there are. */
const MOOD = 40, MOODS = 8;

export class Room {
  readonly id: string;
  readonly rules: Rules;
  readonly level: string;
  readonly people = new Map<string, Player>();
  tick = 0;
  /** the end of the game, while it lasts: then the rules begin another one by themselves */
  result: Result | null = null;
  /** A game ended (told once): the answer says what each person won or lost by it. */
  onover: (result: Result) => ReadonlyMap<string, number> | null = () => null;
  private game: Game;
  /** what the body on each seat can (null: a robot's) */
  private able: Array<Able | null>;
  private hands: Array<Hand | null>;
  private readonly tongue: ReturnType<typeof handsOf>;
  /** the hands that changed in the steps since the last word: [which of its steps, seat, hand] */
  private changes: Array<[number, number, Packed]> = [];
  /** what surely happened lately, for somebody who missed words */
  private sure: Array<Record<string, unknown> & { at: number }> = [];
  private coins: ReadonlyMap<string, number> | null = null;
  private left = 0;
  /** somebody came or went: the next word is a whole one, with everybody's names */
  private moved = false;
  /** a game ended in the steps since the last word */
  private ended = false;

  constructor(id: string, rules: Rules, { seed = 1, level = 'normal' }: { seed?: number; level?: string } = {}) {
    this.id = id;
    this.rules = rules;
    this.level = level;
    this.tongue = handsOf(rules);
    this.hands = Array<Hand | null>(rules.seats).fill(null);
    this.able = Array<Able | null>(rules.seats).fill(null);
    this.game = rules.fresh(seed, { able: this.able, level });
  }

  /** Whether anybody is here to play: without people the game stands still. */
  get playing(): boolean { for (const p of this.people.values()) if (p.line) return true; return false; }
  get score(): [number, number] | null {
    const s = this.game.score;
    return Array.isArray(s) && s.length === 2 && s.every((n) => Number.isFinite(n)) ? [s[0], s[1]] : null;
  }
  /** Who sits where: a person who is here, or null (a robot plays). */
  get seats(): Array<string | null> {
    const out = Array<string | null>(this.rules.seats).fill(null);
    for (const p of this.people.values()) if (p.line) for (const s of p.seats) out[s] = p.person;
    return out;
  }
  /** The seats in the order in which people take them. */
  private get order(): readonly number[] { return this.rules.order ?? [...this.rules.sides.keys()]; }
  private taken(seat: number): boolean { for (const p of this.people.values()) if (p.seats.includes(seat)) return true; return false; }
  isFree(seats: number[]): boolean { return !seats.some((s) => this.taken(s)); }
  /** How long somebody's hands have not moved (ms). */
  idle(p: Player): number { return (this.tick - p.touched) * 1000 / HZ; }
  /** Free seats for the people of one screen: all on one side, the one they ask for or else the one with fewer people. */
  free(count = 1, side: number | null = null): number[] {
    const on = [0, 1].map((s) => this.order.filter((i) => this.rules.sides[i] === s && !this.taken(i)));
    const [best] = [0, 1].filter((s) => on[s].length >= count).sort((a, b) => Number(b === side) - Number(a === side) || on[b].length - on[a].length);
    return best === undefined ? [] : on[best].slice(0, count);
  }

  /** Somebody's seats: nobody else sits there. They are away until they come. */
  keep(person: string, seats: number[], able: Able): Player {
    const p: Player = { person, seats, able, line: null, asked: '', hands: [], buttons: '', due: [], quiet: 0, touched: 0, felt: 0, early: null, got: 0, sent: 0, missed: false, fresh: false, shown: false };
    this.people.set(person, p);
    return p;
  }
  /** Somebody is here (again). They get the whole room with the next word; at once when nobody else plays. */
  come(p: Player, line: Line, asked: string): void {
    const first = !this.playing;
    Object.assign(p, { line, asked, hands: [], buttons: '', due: [], quiet: 0, touched: this.tick, felt: 0, early: null, fresh: true });
    this.moved = true;
    if (first) { this.hands.fill(null); this.word(); }
  }
  /** Somebody goes, and their seats are free. */
  go(person: string): void { if (this.people.delete(person)) this.moved = true; }
  /** Somebody's line broke: a robot plays until they are back. */
  away(p: Player): void { p.line = null; this.moved = true; }

  /** Another seat, when it is free and they play alone at their screen. */
  sit(p: Player, seat: unknown): void {
    if (!whole(seat) || seat < 0 || seat >= this.rules.seats || p.seats.length !== 1 || this.taken(seat)) return;
    p.seats = [seat];
    this.moved = true;
  }
  /** One more person at the same screen, on the same side. */
  more(p: Player): void {
    const side = this.rules.sides[p.seats[0]], seat = this.order.find((i) => this.rules.sides[i] === side && !this.taken(i));
    if (p.seats.length !== 1 || seat === undefined) return;
    p.seats = [...p.seats, seat];
    this.moved = true;
  }
  less(p: Player): void {
    if (p.seats.length < 2) return;
    p.seats = p.seats.slice(0, 1);
    this.moved = true;
  }

  /** What somebody's page sends all the time: { k, r, l } (line.js). What cannot be is left out. counts: this game is
   *  played for something, so nobody begins it anew (the button `again`), whoever is away at the moment. */
  hear(p: Player, m: Record<string, unknown>, counts = false): void {
    p.quiet = 0;
    p.shown = true;
    const { k, r, l } = m, { tick } = this;
    if (whole(r) && r > p.got && r <= p.sent) p.got = r;
    if (!whole(k) || Math.abs(k - tick) > FAR) return;
    p.early = Math.min(p.early ?? FAR, k - tick);
    if (!Array.isArray(l)) return;
    for (const e of l.slice(0, 30)) {
      if (!Array.isArray(e) || !whole(e[0]) || Math.abs(e[0] - tick) > FAR || p.due.length >= FAR) continue;
      const hands = p.seats.map((_, i) => this.tongue.unpack(e[i + 1]));
      if (counts) for (const h of hands) if (h && 'again' in h) h.again = false;
      p.due.push({ at: e[0], hands, buttons: this.tongue.buttons(hands) });
      p.touched = tick;
    }
  }
  /** A mood over somebody's head: everybody sees it. */
  mood(p: Player, k: unknown): void {
    p.quiet = 0;
    if (!whole(k) || k < 0 || k >= MOODS || this.tick < p.felt) return;
    p.felt = this.tick + MOOD;
    this.tell({ op: 'mood', seat: p.seats[0], k });
  }

  /** So many milliseconds went by. */
  run(ms: number): void {
    this.left = Math.min(this.left + ms, LATE_MS);
    while (this.left >= 1000 / HZ) { this.left -= 1000 / HZ; this.step(); }
  }

  private step(): void {
    const { rules } = this, at = ++this.tick, wants = Array<Hand | null>(rules.seats).fill(null);
    for (const p of this.people.values()) {
      if (!p.line) continue;
      // Hands that came late are taken one step after the other as soon as a button is in it: a button that was pressed
      // and let go in one late message was pressed all the same.
      while (p.due.length && p.due[0].at <= at) {
        const d = p.due.shift()!, turned = d.buttons !== p.buttons;
        p.hands = d.hands;
        p.buttons = d.buttons;
        if (turned) break;
      }
      if (++p.quiet <= SILENT) p.seats.forEach((s, i) => { wants[s] = p.hands[i] ?? null; });
    }
    wants.forEach((h, seat) => {
      const was = this.hands[seat];
      if (h === was) return;
      this.hands[seat] = h;
      const packed = this.tongue.pack(h);
      if (String(packed) !== String(this.tongue.pack(was))) this.changes.push([(at - 1) % WORD, seat, packed]);
    });
    rules.step(this.game, this.hands);
    for (const e of this.game.events) if (e.sure) this.sure.push({ ...e, at });
    this.game.events.length = 0;
    if (this.sure.length > 40) this.sure.splice(0, this.sure.length - 40);
    const result = rules.result(this.game);
    if (result && !this.result) { this.coins = this.onover(result); this.ended = true; }
    this.result = result;
    if (at % WORD === 0) this.word();
  }

  /** The whole game as text. This room goes on from exactly these digits, and so does every page that reads them. When
   *  people came or went (`moved`), the bodies can other things from here on. */
  private whole(): string {
    const { rules } = this, game = JSON.stringify(rules.save(this.game), thin);
    if (this.moved) {
      this.able = Array<Able | null>(rules.seats).fill(null);
      for (const p of this.people.values()) for (const s of p.seats) this.able[s] = p.able;
      this.game = rules.fresh(1, { able: this.able, level: this.level });
    }
    rules.load(this.game, JSON.parse(game));
    return `,"game":${game},"hands":${JSON.stringify(this.hands.map((h) => this.tongue.pack(h)))}`;
  }

  /** What happened since the last word, to everybody. */
  private word(): void {
    const { tick, changes, moved } = this, all = moved || tick % WHOLE === 0, game = all ? this.whole() : '', able = all ? `,"able":${JSON.stringify(this.able)}` : '';
    const now = `{"t":"play","op":"now","tick":${tick}${changes.length ? `,"h":${JSON.stringify(changes)}` : ''}${game}`;
    this.changes = [];
    this.moved = false;
    for (const p of this.people.values()) {
      const { line } = p;
      if (!line) continue;
      if (p.fresh) {
        Object.assign(p, { fresh: false, got: tick, sent: tick, missed: false });
        line.send(`{"t":"play","op":"hello","room":${JSON.stringify(p.asked)},"id":${JSON.stringify(this.id)},"seats":${JSON.stringify(p.seats)},"level":"${this.level}","tick":${tick}${game}${able}}`);
        if (this.result && !this.ended) this.over(p);
        continue;
      }
      // A slow line, or a page that sleeps: words are left out, and it goes on with a whole one once it has all the others.
      if (line.full() || p.sent - p.got > BEHIND) p.missed = true;
      if (p.missed && (!all || line.full() || p.sent > p.got)) continue;
      let text = now;
      if (moved || p.missed) text += able;
      if (p.missed) { const log = this.sure.filter((e) => e.at > p.sent); if (log.length) text += `,"log":${JSON.stringify(log, thin)}`; }
      if (p.early !== null) text += `,"e":${p.early}`;
      Object.assign(p, { missed: false, early: null, sent: tick });
      line.send(text + '}');
    }
    if (moved) this.tell({ op: 'people', list: [...this.people.values()].filter((p) => p.line).map((p) => ({ person: p.person, seats: p.seats })) });
    if (this.ended) { this.ended = false; for (const p of this.people.values()) this.over(p); }
  }
  private over(p: Player): void {
    p.line?.send(JSON.stringify({ t: 'play', op: 'over', result: this.result, coins: this.coins?.get(p.person) ?? 0 }));
  }
  private tell(m: Record<string, unknown>): void {
    const text = JSON.stringify({ t: 'play', ...m });
    for (const p of this.people.values()) p.line?.send(text);
  }
}

const whole = (n: unknown): n is number => Number.isInteger(n);
