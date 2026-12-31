// The flight (spec/docs/flight.md): every point that anybody of the office earns is a litre in the team's one tank. When
// it is full, any person launches; everybody's app counts down to the same moment, and who has the office open flies
// along and gets a gift in coins. Then the next tank fills.
//
// The tank is no counter: it is worked out from the ledger, where the scores come from too. In it are the points of the
// lines that came into the ledger after the last take-off, by the ledger's own order (seq), whatever their time says: an
// event that is scored late counts for the tank that fills now. A take-off burns the goal, the oldest litres first, and
// what is above it stays for the next flight. So no point is lost and none counts twice: the litres of all flights and
// of the tank together are always the points earned since the first tank began.
//
// Three values of the store keep it (kv, no table): the tank that fills, with the flight somebody pressed (TANK), the
// flights that are over (FLOWN), and what an office has built (BUILT). A pressed flight is kept with who is aboard, so a
// server that stops before the lift-off finishes it when it is back. settle() does what is due by now. The office's timers
// call it, and so does every read of the feed, before it takes its cursor.
//
// In an office nobody flies: there it is a build. The bar fills with everybody's points, whoever presses picks one of
// three floors (halls.ts), and when the countdown is over the office has that floor for good. A class and the clubs have
// words of their own too (WORDS), and a club's goal is the points of two weeks (wanted()).
import type { Office } from './office.ts';
import type { StoredEvent, Viewer } from './types.ts';
import { deleteMarks, isDeletedLine, type DeleteMark } from './activity/deleted.ts';
import { FLIGHT_LIMITS } from './config.ts';
import { clean, featureOn } from './feed.ts';
import { choicesFor, hallName } from './halls.ts';
import { DAY, iso, ms } from './time.ts';
import { log, errMsg } from './log.ts';
import { nameIn } from './one-line.ts';
import type { Theme } from './world.ts';

const TANK = 'flight', FLOWN = 'flight:flown', BUILT = 'flight:built';
interface Tank {
  /** the flight it is for; the first is 1 */
  number: number;
  /** the goal before the rules' limits, from the points of the 14 days before it began to fill (wanted()) */
  want: number;
  since: string;
  /** the ledger's last line when it began to fill: the points of the lines after it are in this tank */
  from: number;
  /** what the flight before left over, by person, and the part of it that is nobody's (lines()) */
  carry: Record<string, number>;
  rest: number;
  next: Pressed | null;
}
/** A flight that waits for its lift-off: who is aboard so far, and the litres it burns (the goal when it was pressed). In an
 *  office the floor it builds: what the one who pressed picked. */
interface Pressed { id: string; number: number; at: string; by: string; crew: string[]; fuel: number; hall?: string }
/** A flight that is over. */
interface Flown { id: string; number: number; at: string; by: string; crew: string[]; crew_count: number; fuel: number }
/** A floor that an office has built, kept for good: with which build, when, and who pressed. */
interface Built { n: number; hall: string; at: string; by?: string }

/** The ledger's lines that are fuel: points earned. Not what an office carried over from an earlier system. */
export const FUEL = "xp > 0 AND rule <> 'opening'";
/** The points of this many days make the goal, and a new office's first tank. */
const GOAL_DAYS = 14, FIRST_DAYS = 7;
/** Flights kept; people of a crew kept by name with each; people named in the feed, in `by` and in a flight's crew. */
const KEPT = 50, KEPT_CREW = 200, NAMED = 200, NAMED_CREW = 50;

/** A world's words for its flight: what it is called, what somebody hears who presses too early, what follows the name
 *  beside the gift, and what everybody hears at the lift-off (no `by`: who pressed has left; `crew`: how many flew; `what`:
 *  the floor that an office built). In a class the teacher rings. In a padel club somebody rings the bell and the whale
 *  carries everybody away, in a soccer club somebody whistles and everybody floats over the pitch. */
interface Words { name: string; early: string; gift: string; told: (n: number, by: string | undefined, crew: number, what: string) => string }
const WORDS: Record<Theme, Words> = {
  office: { name: 'Build', early: 'Not enough points to build yet', gift: ': team bonus',
    told: (n, by, _crew, what) => `${by ? `${by} started build` : 'Build'} ${n}: ${what}. It passed.` },
  school: { name: 'Globe Day', early: 'The star jar is not full yet', gift: '', told: (n) => `Globe Day ${n}: the whole class floats` },
  padel: { name: 'Journey', early: "The whale's heart is not full yet", gift: '',
    told: (n, by, crew) => `${by ? `${by} rang the bell for Journey ${n}` : `Journey ${n} began`}${crew > 1 ? `, with ${crew} aboard` : ''}` },
  soccer: { name: 'Cup Night', early: 'The stands are not full yet', gift: '',
    told: (n, by, crew) => `${by ? `${by} whistled for Cup Night ${n}` : `Cup Night ${n} began`}${crew > 1 ? `, with ${crew} on the pitch` : ''}` },
};

type Doc = Record<string, unknown>;
/** What the feed says of the tank and of the flights so far, before it is made for one viewer. */
interface Shown { key: string; fuel: number; litres: Map<string, number>; by: Record<string, number>; others: number; flown: Array<{ doc: Doc; crew: string[] }> }

export class Flight {
  private readonly o: Office;
  /** The tank as the store has it. Never read into here while a transaction is open: that may still be undone. */
  private kept: Tank | null = null;
  private cache: Shown | null = null;
  /** The litres the office's people last heard of (moved()). */
  private told = '';

  constructor(office: Office) { this.o = office; }

  on(): boolean { return featureOn(this.o, 'flight'); }
  /** Whether the feed has the section: not before the first tank is made. */
  shows(): boolean { return this.on() && !!this.tank(); }
  /** When the pressed flight takes off (ms), or null. */
  nextDue(): number | null { const f = this.on() ? this.tank()?.next : null; return f ? ms(f.at) : null; }

  private tank(): Tank | null {
    const S = this.o.store;
    if (S.inTransaction) return S.kv<Tank | null>(TANK, null);
    return (this.kept ??= S.kv<Tank | null>(TANK, null));
  }
  private keep(t: Tank): void { this.o.store.setKv(TANK, t); this.kept = null; }
  /** The goal within the rules' limits of now. */
  private goal(want: number): number { const R = this.o.cfg.rules.flight; return Math.min(R.max, Math.max(R.min, want)); }
  /** What a tank that begins now shall need, to the nearest 10. In an office and in a class it is half of the points of
   *  the 14 days before: about what they earn in a week. In a club it is all of them. A club's journey takes the evening
   *  of everybody who is there, and it is something to look forward to: about once in two weeks. In an office each of the
   *  `floors` it has built makes the next one a bit more work (rules.flight.steeper, in percent), up to twice as much. */
  private wanted(now: number, floors = 0): number {
    const n = Number(this.o.store.get(`SELECT SUM(xp) AS n FROM ledger WHERE at > ? AND at <= ? AND ${FUEL}`, iso(now - GOAL_DAYS * DAY), iso(now))?.n || 0);
    return Math.round((n * Math.min(2, 1 + (floors * this.o.cfg.rules.flight.steeper) / 100)) / (this.club ? 10 : 20)) * 10;
  }
  /** Only people fly: agents watch the office. */
  private flies(person: string): boolean { return this.o.ids.people.get(person)?.kind === 'human'; }
  /** A class's flight is its Globe Day: the teacher rings, and the whole class is in it, whoever is there at that moment.
   *  Nobody may miss it because they were at the table or asleep: a child's page shows it when they come. */
  private get school(): boolean { return this.o.cfg.world.theme === 'school'; }
  private get club(): boolean { const { theme } = this.o.cfg.world; return theme === 'padel' || theme === 'soccer'; }
  /** An office builds: every flight of it is a floor. */
  private get builds(): boolean { return this.o.cfg.world.theme === 'office'; }
  private get words(): Words { return WORDS[this.o.cfg.world.theme]; }
  private name(n: number): string { return `${this.words.name} ${n}`; }

  /** What is in the tank, oldest first: what the last flight left over, then the ledger's lines since. Litres of nobody
   *  (person null) come from activity that its person deleted afterwards (activity/deleted.ts): they stay in the tank,
   *  without a name. */
  private lines(t: Tank): Array<{ person: string | null; n: number }> {
    const marks = deleteMarks(this.o.store), tz = this.o.cfg.office.timezone;
    const out: Array<{ person: string | null; n: number }> = [{ person: null, n: t.rest }];
    for (const [person, n] of Object.entries(t.carry)) out.push({ person: (marks.get(person)?.seq ?? -1) >= t.from ? null : person, n });
    for (const r of this.o.store.all(`SELECT seq, person, at, rule, xp FROM ledger WHERE seq > ? AND ${FUEL} ORDER BY seq`, t.from)) out.push(line(r, marks, tz));
    return out;
  }

  /** The floors an office has built, oldest first. The world table (velocity.ts) counts them too. */
  built(): Built[] { return this.builds ? this.o.store.kv<Built[]>(BUILT, []) : []; }
  /** An office that flew before it could build has built already: each of its flights counts as a floor, the first of the
   *  three it could have picked, on the day it flew and by whoever pressed (its event is still there). So nobody loses
   *  anything, and everybody reads the same whenever this is worked out. */
  private earlier(t: Tank): Built[] {
    const S = this.o.store, out: Built[] = [], flown = S.kv<Flown[]>(FLOWN, []);
    for (let n = 1; n < t.number; n++) {
      const e = S.event(`office:launched:${n}`), f = flown.find((x) => x.number === n);
      out.push(clean({ n, hall: choicesFor(n, out.map((b) => b.hall))[0], at: e?.at ?? f?.at ?? t.since, by: e?.actor ?? f?.by }));
    }
    return out;
  }

  /** What is due by `now`: the office's first tank, or the lift-off of the flight somebody pressed. It never throws: an
   *  error here is logged, and the feed goes on without it. */
  settle(now = this.o.now()): void {
    try {
      const t = this.on() ? this.tank() : undefined;
      if (t && this.builds && !this.o.store.kv<Built[] | null>(BUILT, null)) this.o.store.setKv(BUILT, this.earlier(t));
      if (t === undefined || (t && !(t.next && now >= ms(t.next.at)))) return;
      const launched = this.o.store.tx(() => (t?.next ? this.takeOff(t, t.next) : this.begin(now)));
      this.o.changed(t ? ['flight', 'scores'] : ['office', 'flight'], launched ? [launched] : []);
    } catch (e) { log.error('the flight failed', { error: errMsg(e) }); }
  }

  /** The office's first tank. A team that has worked together all week does not begin at nothing: its newest points of
   *  the last 7 days are in it, at most one full tank. */
  private begin(now: number): null {
    const S = this.o.store, marks = deleteMarks(S), tz = this.o.cfg.office.timezone, want = this.wanted(now);
    const carry = new Map<string, number>();
    let left = this.goal(want), rest = 0, since = iso(now);
    for (const r of S.all(`SELECT seq, person, at, rule, xp FROM ledger WHERE at > ? AND at <= ? AND ${FUEL} ORDER BY at DESC, seq DESC`, iso(now - FIRST_DAYS * DAY), iso(now))) {
      if (!left) break;
      const l = line(r, marks, tz), n = Math.min(left, l.n);
      left -= n;
      since = String(r.at);
      if (l.person === null) rest += n; else carry.set(l.person, (carry.get(l.person) || 0) + n);
    }
    this.keep({ number: 1, want, since, from: S.ledgerSeq(), carry: Object.fromEntries(carry), rest, next: null });
    return null;
  }

  /** The lift-off: the goal burns, everybody aboard gets the gift, the flight is kept, and the next tank begins with what
   *  was left over. Nothing in it depends on how late it is done, but the people of the office then. */
  private takeOff(t: Tank, f: Pressed): StoredEvent | null {
    const S = this.o.store, carry = new Map<string, number>();
    let burn = f.fuel, rest = 0;
    for (const l of this.lines(t)) {
      const n = l.n - Math.min(burn, l.n);
      burn -= l.n - n;
      if (n && l.person === null) rest += n; else if (n) carry.set(l.person!, (carry.get(l.person!) || 0) + n);
    }
    const crew = f.crew.filter((p) => this.flies(p)), coins = this.o.cfg.rules.flight.gift;
    for (const p of crew) {
      if (coins && this.o.ids.isPlayer(p)) S.appendLedger({ id: `gift:flight:${f.number}:${p}`, person: p, at: f.at, rule: 'flight_gift', kind: 'gift', xp: 0, coins, text: this.name(f.number) + this.words.gift, group_key: null });
    }
    const built = this.built(), had = built.map((b) => b.hall), hall = this.builds ? f.hall ?? choicesFor(f.number, had)[0] : '', what = hall && hallName(hall, had);
    this.keep({ number: f.number + 1, want: this.wanted(ms(f.at), hall ? built.length + 1 : 0), since: f.at, from: S.ledgerSeq(), carry: Object.fromEntries(carry), rest, next: null });
    if (hall) S.setKv(BUILT, [...built, { n: f.number, hall, at: f.at, by: f.by }]);
    S.setKv(FLOWN, [{ id: f.id, number: f.number, at: f.at, by: f.by, crew: crew.slice(0, KEPT_CREW), crew_count: crew.length, fuel: f.fuel }, ...S.kv<Flown[]>(FLOWN, [])].slice(0, KEPT));
    const by = this.flies(f.by) ? f.by : undefined;
    return this.o.gameEvent({
      id: `launched:${f.number}`, kind: 'launched', at: f.at, actor: by, subject: { kind: 'other', ref: f.id, title: this.name(f.number) + (what && `: ${what}`) },
      text: this.words.told(f.number, by && nameIn(this.o.ids.firstName(by)), crew.length, what),
    });
  }

  /** Somebody presses the button (after settle(), in the action's transaction). Refused with words while the tank is not
   *  full. A second press finds the flight that waits, and its presser comes along: nothing new then. But a take-off that
   *  is further away than a countdown can be was set by a clock that was ahead then, and is right again: that flight would
   *  hang for hours, so this press counts as a new one. It has an id of its own, for the apps that count to the first.
   *  `hall`: the floor an office shall build, one of the three. An app that does not know them names none, and gets the
   *  first. Whoever presses second gets the floor of the first. */
  launch(person: string, now: number, hall?: string): { refused?: string; code?: 'invalid'; pressed?: true } {
    const t = this.tank(), second = Math.ceil(now / 1000) * 1000;
    if (!t) throw new Error('the office has no tank yet');
    if (t.next && ms(t.next.at) <= second + FLIGHT_LIMITS.countdown_seconds[1] * 1000) { this.aboard(person, now); return {}; }
    const goal = this.goal(t.want), { fuel } = this.shown(t);
    if (fuel < goal) return { refused: `${this.words.early}: ${fuel} of ${goal}.` };
    const had = this.built().map((b) => b.hall), choices = this.builds ? choicesFor(t.number, had) : [];
    if (hall !== undefined && !choices.includes(hall)) return { code: 'invalid', refused: choices.length ? `Pick one of these: ${choices.map((h) => hallName(h, had)).join(', ')}.` : 'There is no floor to pick here.' };
    // at a whole second, as every time in the feed, and never sooner than the countdown says
    const at = iso(second + this.o.cfg.rules.flight.countdown_seconds * 1000), id = `flight-${t.number}${t.next ? `-${ms(at) / 1000}` : ''}`;
    const crew = [...new Set([person, ...(this.school ? this.o.ids.people : this.o.watchers).keys()])].filter((p) => this.flies(p));
    this.keep({ ...t, next: { id, number: t.number, at, by: person, crew, fuel: goal, ...(choices.length ? { hall: hall ?? choices[0] } : {}) } });
    return { pressed: true };
  }

  /** Somebody opened the office (the live hub, at a watch): until the lift-off they still come along. */
  aboard(person: string, now = this.o.now()): void {
    const t = this.on() ? this.tank() : null, f = t?.next;
    if (!t || !f || now >= ms(f.at) || f.crew.includes(person) || !this.flies(person)) return;
    this.keep({ ...t, next: { ...f, crew: [...f.crew, person] } });
  }

  /** Whether the tank holds something else than the office's people last heard: asked whenever the scores changed, which a
   *  purchase or a gift does too (Office.changed). */
  moved(): boolean {
    this.cache = null;
    const t = this.on() ? this.tank() : null;
    if (!t) return false;
    const s = this.shown(t), now = `${t.number}:${s.fuel}:${s.others}`;
    if (now === this.told) return false;
    if (!this.o.store.inTransaction) this.told = now;
    return true;
  }

  /** What everybody sees, worked out once for each change of the ledger, the tank or the office's people. */
  private shown(t: Tank): Shown {
    const S = this.o.store, { people } = this.o.ids, key = `${t.number}:${S.ledgerSeq()}:${this.o.cfg.hash}`;
    if (this.cache?.key === key && !S.inTransaction) return this.cache;
    const litres = new Map<string, number>(), here = (p: string): boolean => people.has(p);
    let fuel = 0, others = 0;
    for (const l of this.lines(t)) {
      fuel += l.n;
      if (l.person !== null && here(l.person)) litres.set(l.person, (litres.get(l.person) || 0) + l.n); else others += l.n;
    }
    const most = [...litres].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1));
    for (const [, n] of most.splice(NAMED)) others += n;
    const flown = S.kv<Flown[]>(FLOWN, []).map((f) => ({
      doc: clean({ id: f.id, number: f.number, at: f.at, by: here(f.by) ? f.by : undefined, crew_count: f.crew_count, fuel: f.fuel }), crew: f.crew.filter(here),
    }));
    const out = { key, fuel, litres, by: Object.fromEntries(most), others, flown };
    if (!S.inTransaction) this.cache = out;
    return out;
  }

  /** The feed's section, for one viewer: where a list is cut, they are still in it. */
  doc(v: Viewer, now: number): Doc | null {
    const t = this.tank(), me = v.person;
    if (!t) return null;
    const s = this.shown(t), goal = this.goal(t.want), f = t.next;
    const mine = me && !Object.hasOwn(s.by, me) ? s.litres.get(me) || 0 : 0;
    // a child of a class hears what they gave themselves, and the rest in one number: nobody is measured against another
    const child = this.o.cfg.world.theme === 'school' && !(v.member && this.o.tasks.teaches(me, v.admin)), gave = (me && s.litres.get(me)) || 0;
    const crewOf = (all: string[]): string[] => (all.length > NAMED_CREW && me && all.includes(me) ? [me, ...all.filter((p) => p !== me)] : all).slice(0, NAMED_CREW);
    const built = this.built(), here = (p?: string): string | undefined => (p && this.o.ids.people.has(p) ? p : undefined);
    return clean({
      number: t.number, goal, fuel: s.fuel, ready: s.fuel >= goal, since: t.since,
      by: child ? (gave ? { [me!]: gave } : {}) : mine ? { ...s.by, [me!]: mine } : s.by, others: (child ? s.fuel - gave : s.others - mine) || undefined,
      next: f ? clean({ id: f.id, number: f.number, at: f.at, left_ms: Math.max(0, ms(f.at) - now), by: here(f.by), hall: f.hall }) : null,
      flown: s.flown.map((x) => ({ ...x.doc, crew: crewOf(x.crew) })),
      ...(this.builds ? { choices: choicesFor(t.number, built.map((b) => b.hall)), built: built.map((b) => clean({ n: b.n, hall: b.hall, at: b.at, by: here(b.by) })) } : {}),
    });
  }
}

/** A ledger line as litres: its person's, or nobody's when it came from activity they deleted afterwards. */
function line(r: Record<string, unknown>, marks: Map<string, DeleteMark>, tz: string): { person: string | null; n: number } {
  const person = String(r.person);
  return { person: isDeletedLine({ rule: String(r.rule), at: String(r.at), seq: Number(r.seq) }, marks.get(person), tz) ? null : person, n: Number(r.xp) };
}
