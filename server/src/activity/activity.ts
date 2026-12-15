// Real activity in a sport world (spec/docs/activity.md): one record per person, day and source; the sport rules'
// points in the ledger (sport_day, sport_week, sport_month); each player's numbers for the feed's activity section;
// and what happens when the world's day and month turn. The apps send the health_connect records (api.ts), the proofs
// on the board write the photo and peer ones (proofs.ts). The matches read days() and summary().
//
// Points never go down: a day's ledger lines top up to what the day earns now (one history line per day), a day
// with fewer minutes than before keeps what it paid. Only the last pay_days days (today included) and days since the
// person joined pay, and the apps change only the days of that pay window. For the monthly award a day counts the
// most it counted while in the pay window (sending it again lower does not lower it; an admin's Reject does); when
// the pay window leaves a month, each player's total for it is saved, and the award compares saved totals. So the
// past cannot be sent again, lower, to win. "Delete all my activity" takes the totals too, so a player who used it on
// or after the first day of the month before has no fair month to compare with, and cannot win that month's award:
// the world keeps the day of their last delete (activity_deletes). The ledger keeps what the deleted activity paid;
// the delete's time and the ledger's place then say which of its lines nobody sees any more (deleted.ts).
import type { Office } from '../office.ts';
import type { Section } from '../store.ts';
import { iso, localDate } from '../time.ts';
import {
  addDays, countedMinutes, countedWords, dayName, dayXp, defaultSport, isActive, lastOfMonth, mondayOf, monthName, monthOf,
  prevMonthFirst, rawMinutes, type ActivitySource, type DayMinutes, type SportRules,
} from './sport.ts';
import { Proofs } from './proofs.ts';
import { deleteMarks, isDeletedLine } from './deleted.ts';

/** The most days one upload holds, and how far back GET /v0/activity reads by default. Only the pay window's days
 *  are saved. */
export const UPLOAD_DAYS = 35;

export interface Session { kind: string; minutes: number; distance_m?: number; avg_hr?: number }
export interface DayInput { date: string; active_minutes: number; sessions?: Session[] }
export interface DayRecord { date: string; source: ActivitySource; active_minutes: number; sessions: Session[]; updated_at: string }
/** A person's day with its sources added up (the matches' player stats). */
export interface Day { date: string; minutes: number; counted: number; sources: DayMinutes; sessions: Array<Session & { source: ActivitySource }> }
/** One player's numbers for the HUD (the feed's activity[person]). */
export interface Summary {
  today: { date: string; minutes: number; counted: number; active: boolean; xp: number };
  week: { start: string; minutes: number; counted: number; active_days: number; goal_days: number; bonus: boolean };
  streak: { days: number; weeks: number };
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS activity_days (
  person TEXT NOT NULL, date TEXT NOT NULL, source TEXT NOT NULL, minutes INTEGER NOT NULL, sessions TEXT, updated_at TEXT NOT NULL,
  PRIMARY KEY (person, date, source)
);
CREATE INDEX IF NOT EXISTS activity_days_date ON activity_days(date);
CREATE TABLE IF NOT EXISTS activity_best (
  person TEXT NOT NULL, date TEXT NOT NULL, counted INTEGER NOT NULL, PRIMARY KEY (person, date)
);
CREATE TABLE IF NOT EXISTS activity_months (
  person TEXT NOT NULL, month TEXT NOT NULL, minutes INTEGER NOT NULL, active_days INTEGER NOT NULL, saved_at TEXT NOT NULL,
  PRIMARY KEY (person, month)
);
CREATE TABLE IF NOT EXISTS activity_deletes (
  person TEXT PRIMARY KEY, date TEXT NOT NULL, at TEXT, seq INTEGER
);
`;

/** The world counts real activity: its rules are the sport preset. */
export const activityOn = (o: Office): boolean => o.cfg.rules.preset === 'sport' && !!o.cfg.rules.sport;
/** Ledger groups: a day's top-ups, a week's bonus, a month's award (a range of keys starts with the date). */
const dayGroup = (date: string, person: string): string => `sport_day:${date}:${person}`;
const weekKey = (monday: string, person: string): string => `sport_week:${monday}:${person}`;
const monthKey = (month: string, person: string): string => `sport_month:${month}:${person}`;

export class Activity {
  readonly proofs: Proofs;
  /** Grows with each "Delete all my activity": numbers read from the records and kept for a while (the matches'
   *  player stats) are read again. */
  deletes = 0;
  private o: Office;
  private cache: { key: string; map: Map<string, Summary> } | null = null;
  constructor(o: Office) {
    this.o = o;
    o.store.exec(SCHEMA);
    // a store made before a delete kept its time and the ledger's place (deleted.ts)
    o.store.addColumns('activity_deletes', [['at', 'TEXT'], ['seq', 'INTEGER']]);
    this.proofs = new Proofs(o, this);
  }

  on(): boolean { return activityOn(this.o); }
  /** The sport values in force (the preset's when the world has none: the League's numbers). */
  get rules(): SportRules { return this.o.cfg.rules.sport ?? defaultSport(); }
  private tz(): string { return this.o.cfg.office.timezone || 'UTC'; }
  /** The world's date now. */
  today(now = this.o.now()): string { return localDate(now, this.tz()); }
  /** The first day of the pay window: today and the pay_days - 1 days before. */
  payFrom(today: string): string { return addDays(today, -(this.rules.pay_days - 1)); }
  /** The day a person joined, in world time (days before it never pay). */
  joinDate(person: string, now = this.o.now()): string { return localDate(this.o.engine.joinedAt(person, now), this.tz()); }
  /** The first day that can still pay this person: the pay window's first, or the day they joined when that is later,
   *  with the sentence that says why no day before it counts ("" for the window's). */
  paysFrom(person: string, now = this.o.now()): { date: string; why: string } {
    const today = this.today(now), from = this.payFrom(today), join = this.joinDate(person, now);
    if (join <= from) return { date: from, why: '' };
    return { date: join, why: join === today ? 'You joined today: activity counts from today on.' : `You joined on ${dayName(join)}: activity counts from that day on.` };
  }
  /** People (humans): what plays, uploads and shows on the HUD. */
  humans(): string[] { return this.o.cfg.people.filter((p) => p.kind === 'human').map((p) => p.id); }

  // ---- records ----
  /** Saves days of the pay window for one person and source (each replaces that day's record) and pays what they
   *  earn now. Older days can no longer change. */
  save(person: string, source: ActivitySource, days: DayInput[], now = this.o.now()): { saved: string[]; skipped: Array<{ date: string; why: string }> } {
    const today = this.today(now), from = this.payFrom(today);
    const saved: string[] = [], skipped: Array<{ date: string; why: string }> = [];
    let paid = false;
    this.o.store.tx(() => {
      for (const d of days) {
        if (d.date > today) { skipped.push({ date: d.date, why: 'After today.' }); continue; }
        if (d.date < from) { skipped.push({ date: d.date, why: `Before the pay window: only today and the ${this.rules.pay_days - 1} days before can change.` }); continue; }
        this.put(person, d.date, source, d.active_minutes, d.sessions || [], now);
        saved.push(d.date);
      }
      for (const date of saved) paid = this.score(person, date, now) || paid;
    });
    if (saved.length) this.o.changed(paid ? ['activity', 'scores'] : ['activity']);
    return { saved, skipped };
  }
  /** One record: a source's minutes and sessions of a person's day (replaces the one before). */
  put(person: string, date: string, source: ActivitySource, minutes: number, sessions: Session[], now = this.o.now()): void {
    this.o.store.run(`INSERT INTO activity_days (person, date, source, minutes, sessions, updated_at) VALUES (?,?,?,?,?,?)
      ON CONFLICT(person, date, source) DO UPDATE SET minutes = excluded.minutes, sessions = excluded.sessions, updated_at = excluded.updated_at`,
    person, date, source, Math.max(0, Math.trunc(minutes)), JSON.stringify(sessions), iso(now));
  }
  /** Removes one record (a day's proofs that count no more). */
  drop(person: string, date: string, source: ActivitySource): void { this.o.store.run('DELETE FROM activity_days WHERE person = ? AND date = ? AND source = ?', person, date, source); }
  /** A person's records from `from` to `to` (all sources), oldest first: what the world keeps about them. */
  records(person: string, from: string, to: string): DayRecord[] {
    return this.o.store.all('SELECT * FROM activity_days WHERE person = ? AND date >= ? AND date <= ? ORDER BY date, source', person, from, to).map((r) => ({
      date: String(r.date), source: r.source as ActivitySource, active_minutes: Number(r.minutes), sessions: parse<Session[]>(r.sessions, []), updated_at: String(r.updated_at),
    }));
  }
  /** A person's days from `from` to `to`, oldest first, with the sources added up (days without a record are left out). */
  days(person: string, from: string, to: string): Day[] {
    const out = new Map<string, Day>();
    for (const r of this.records(person, from, to)) {
      const d = out.get(r.date) || { date: r.date, minutes: 0, counted: 0, sources: {}, sessions: [] };
      d.sources[r.source] = r.active_minutes;
      d.sessions.push(...r.sessions.map((s) => ({ ...s, source: r.source })));
      out.set(r.date, d);
    }
    const rules = this.rules;
    return [...out.values()].map((d) => ({ ...d, minutes: rawMinutes(d.sources), counted: countedMinutes(d.sources, rules) }));
  }
  /** One day's minutes by source. */
  minutesOf(person: string, date: string): DayMinutes {
    const out: DayMinutes = {};
    for (const r of this.o.store.all('SELECT source, minutes FROM activity_days WHERE person = ? AND date = ?', person, date)) out[r.source as ActivitySource] = Number(r.minutes);
    return out;
  }
  /** Deletes every record of a person ("Delete all my activity"), with their saved month totals; their proofs lose the
   *  activity in proofs.ts. Keeps only when this delete was: its day for the monthly award (awardMonth), its time and
   *  the ledger's place then for the lines nobody sees any more (deleted.ts). */
  deleteAll(person: string, now = this.o.now()): number {
    this.o.store.run('DELETE FROM activity_months WHERE person = ?', person);
    this.o.store.run('DELETE FROM activity_best WHERE person = ?', person);
    // the day (the monthly award), the time and the ledger's place: the lines paid until now are the deleted ones
    this.o.store.run('INSERT INTO activity_deletes (person, date, at, seq) VALUES (?, ?, ?, ?) ON CONFLICT(person) DO UPDATE SET date = excluded.date, at = excluded.at, seq = excluded.seq',
      person, this.today(now), iso(now), this.o.store.ledgerSeq());
    const n = Number(this.o.store.run('DELETE FROM activity_days WHERE person = ?', person).changes);
    // counted once the delete is kept: activity/api.ts runs this inside its delete, which may still fail
    this.o.store.afterCommit(() => { this.deletes++; });
    // the lines the deleted activity paid leave everyone's view of the person's score (deleted.ts)
    this.o.changed(['activity', 'scores']);
    return n;
  }

  // ---- points ----
  /** What a day has paid so far (its top-ups). */
  paid(person: string, date: string): number { return Number(this.o.store.get('SELECT SUM(xp) AS xp FROM ledger WHERE group_key = ?', dayGroup(date, person))?.xp || 0); }
  /** Pays a person's day what it earns now, and the week's bonus when the day reaches it. True when it paid. */
  score(person: string, date: string, now = this.o.now()): boolean {
    const r = this.rules, today = this.today(now);
    if (!this.on() || !this.o.ids.isPlayer(person)) return false;
    const join = this.joinDate(person, now);
    if (date > today || date < this.payFrom(today) || date < join) return false;
    const minutes = this.minutesOf(person, date), counted = countedMinutes(minutes, r);
    this.o.store.run('INSERT INTO activity_best (person, date, counted) VALUES (?,?,?) ON CONFLICT(person, date) DO UPDATE SET counted = MAX(counted, excluded.counted)', person, date, counted);
    const group = dayGroup(date, person), xp = dayXp(counted, r), before = this.paid(person, date);
    let paid = false;
    if (xp > before) {
      paid = this.o.store.appendLedger({ id: `${group}:${this.o.store.countGroup(group) + 1}`, person, at: iso(now), rule: 'sport_day', kind: 'earn', xp: xp - before, coins: 0,
        text: `Active ${countedWords(minutes, r)}, ${dayName(date)}`, group_key: group, meta: { date, counted } });
    }
    // the weekly bonus: the day the week (Monday to Sunday) reaches weekly.days active days, once
    const monday = mondayOf(date), wk = weekKey(monday, person);
    if (r.weekly.xp > 0 && isActive(counted, r) && !this.o.store.hasLedger(wk)) {
      let n = 0;
      for (let i = 0; i < 7; i++) {
        const d = addDays(monday, i);
        if (d > today) break;
        if (d >= join && isActive(countedMinutes(this.minutesOf(person, d), r), r)) n++;
      }
      if (n >= r.weekly.days) {
        paid = this.o.store.appendLedger({ id: wk, person, at: iso(now), rule: 'sport_week', kind: 'earn', xp: r.weekly.xp, coins: 0,
          text: `Weekly goal: ${r.weekly.days} active days`, group_key: wk, meta: { week: monday } }) || paid;
      }
    }
    return paid;
  }

  /** After an admin's Reject: the day's most counted minutes (for the monthly award) are what it counts now. */
  lowerBest(person: string, date: string): void {
    this.o.store.run('UPDATE activity_best SET counted = MIN(counted, ?) WHERE person = ? AND date = ?', countedMinutes(this.minutesOf(person, date), this.rules), person, date);
  }

  // ---- the day's and the month's turn (Office.tick, about every 30 seconds) ----
  tick(now = this.o.now()): Section[] {
    // the proof post tries of more than a day ago go, also while the world counts no activity
    this.proofs.forgetTries(now);
    if (!this.on()) return [];
    const S = this.o.store, today = this.today(now), out = new Set<Section>();
    if (S.kv('activity:today', '') !== today) { S.setKv('activity:today', today); out.add('activity'); }
    // once the pay window has left last month, its totals are saved (and the month before's, if the world has not
    // yet), then last month's award compares the saved totals
    const lastFirst = prevMonthFirst(today), last = monthOf(lastFirst), before = monthOf(prevMonthFirst(lastFirst));
    if (this.payFrom(today) > lastOfMonth(lastFirst)) {
      if (S.kv('activity:closed', '') < before) S.tx(() => { this.closeMonth(before, now); S.setKv('activity:closed', before); });
      if (S.kv('activity:closed', '') < last) S.tx(() => { this.closeMonth(last, now); S.setKv('activity:closed', last); });
      if (S.kv('activity:awarded', '') < last) S.tx(() => { if (this.awardMonth(last, now)) out.add('scores'); S.setKv('activity:awarded', last); });
    }
    // the world keeps this month and the one before; the month before that only until last month's award; the saved
    // totals of the last two months
    const keepFrom = S.kv('activity:awarded', '') >= last ? lastFirst : prevMonthFirst(lastFirst);
    if (Number(S.run('DELETE FROM activity_days WHERE date < ?', keepFrom).changes)) out.add('activity');
    S.run('DELETE FROM activity_best WHERE date < ?', keepFrom);
    S.run('DELETE FROM activity_months WHERE month < ?', before);
    // activity_deletes stays: the ledger lines up to a delete stay hidden as long as the ledger keeps them (deleted.ts)
    this.proofs.prune(keepFrom);
    return [...out];
  }
  /** Saves each player's total for `month` (YYYY-MM), once: the most each day counted in the pay window, added up,
   *  and the active days among them. */
  closeMonth(month: string, now = this.o.now()): void {
    const r = this.rules, first = `${month}-01`, at = iso(now);
    const totals = new Map<string, { minutes: number; active: number }>();
    for (const row of this.o.store.all('SELECT person, counted FROM activity_best WHERE date >= ? AND date <= ?', first, lastOfMonth(first))) {
      const t = totals.get(String(row.person)) || { minutes: 0, active: 0 }, c = Number(row.counted);
      t.minutes += c;
      if (isActive(c, r)) t.active++;
      totals.set(String(row.person), t);
    }
    for (const [p, t] of totals) if (t.minutes || t.active) this.o.store.run('INSERT OR IGNORE INTO activity_months (person, month, minutes, active_days, saved_at) VALUES (?,?,?,?,?)', p, month, t.minutes, t.active, at);
  }
  /** A player's saved total for `month`, or zeros. */
  monthTotal(person: string, month: string): { minutes: number; active: number } {
    const row = this.o.store.get('SELECT minutes, active_days FROM activity_months WHERE person = ? AND month = ?', person, month);
    return { minutes: Number(row?.minutes || 0), active: Number(row?.active_days || 0) };
  }
  /** The monthly award for `month` (YYYY-MM): the players whose counted minutes grew most against their own month
   *  before (by at least monthly.min_gain_minutes, with an active day in the month before), from the saved totals.
   *  A player whose last "Delete all my activity" is on or after the first day of the month before is left out: the
   *  delete took totals, so there is no fair month to compare with. True when it paid. */
  awardMonth(month: string, now = this.o.now()): boolean {
    const r = this.rules;
    if (r.monthly.xp <= 0) return false;
    const prevFirst = prevMonthFirst(`${month}-01`), prev = monthOf(prevFirst);
    const deleted = new Set(this.o.store.all('SELECT person FROM activity_deletes WHERE date >= ?', prevFirst).map((x) => String(x.person)));
    const gains: Array<{ person: string; gain: number }> = [];
    for (const p of this.humans()) {
      if (!this.o.ids.isPlayer(p) || deleted.has(p)) continue;
      const cur = this.monthTotal(p, month), before = this.monthTotal(p, prev);
      const gain = cur.minutes - before.minutes;
      if (before.active && gain >= Math.max(1, r.monthly.min_gain_minutes)) gains.push({ person: p, gain });
    }
    if (!gains.length) return false;
    const best = Math.max(...gains.map((g) => g.gain));
    let paid = false;
    for (const g of gains.filter((x) => x.gain === best)) {
      paid = this.o.store.appendLedger({ id: monthKey(month, g.person), person: g.person, at: iso(now), rule: 'sport_month', kind: 'earn', xp: r.monthly.xp, coins: 0,
        text: `Most improved in ${monthName(month)}: +${g.gain} min`, group_key: null, meta: { month, gain: g.gain } }) || paid;
    }
    return paid;
  }

  // ---- the HUD's numbers ----
  /** Every person's numbers (the feed's activity section), cached until something changes or the day turns. */
  summaries(now = this.o.now()): Map<string, Summary> {
    const S = this.o.store, today = this.today(now), r = this.rules;
    const key = `${S.version()}|${S.ledgerSeq()}|${today}|${this.o.cfg.hash}`;
    if (this.cache?.key === key) return this.cache.map;
    const from = prevMonthFirst(prevMonthFirst(today));
    const byPerson = new Map<string, Map<string, DayMinutes>>();
    for (const row of S.all('SELECT person, date, source, minutes FROM activity_days WHERE date >= ? AND date <= ?', from, today)) {
      const m = byPerson.get(String(row.person)) || new Map<string, DayMinutes>();
      const d = m.get(String(row.date)) || {};
      d[row.source as ActivitySource] = Number(row.minutes);
      m.set(String(row.date), d);
      byPerson.set(String(row.person), m);
    }
    // what today and this week paid, without the lines of activity deleted since (deleted.ts)
    const deleted = deleteMarks(S), tz = this.tz();
    const sums = (lo: string, hi: string): Map<string, number> => {
      const out = new Map<string, number>();
      for (const x of S.all('SELECT person, rule, at, seq, xp FROM ledger WHERE group_key >= ? AND group_key < ?', lo, hi)) {
        const p = String(x.person);
        if (!isDeletedLine({ rule: String(x.rule), at: String(x.at), seq: Number(x.seq) }, deleted.get(p), tz)) out.set(p, (out.get(p) || 0) + Number(x.xp));
      }
      return out;
    };
    const xpToday = sums(`sport_day:${today}:`, `sport_day:${today};`);
    const monday = mondayOf(today), bonus = sums(`sport_week:${monday}:`, `sport_week:${monday};`);
    const map = new Map<string, Summary>();
    for (const p of this.humans()) map.set(p, summaryOf(byPerson.get(p) || new Map(), today, r, xpToday.get(p) || 0, bonus.has(p), from));
    this.cache = { key, map };
    return map;
  }
  summary(person: string, now = this.o.now()): Summary {
    return this.summaries(now).get(person) ?? summaryOf(new Map(), this.today(now), this.rules, 0, false, this.today(now));
  }
}

/** One person's numbers from their days (date → minutes by source). `from`: the oldest day kept (streaks stop there). */
function summaryOf(days: Map<string, DayMinutes>, today: string, r: SportRules, xp: number, bonus: boolean, from: string): Summary {
  const counted = (d: string): number => countedMinutes(days.get(d) || {}, r);
  const active = (d: string): boolean => isActive(counted(d), r);
  const t = days.get(today) || {};
  const monday = mondayOf(today);
  let minutes = 0, sum = 0, activeDays = 0;
  for (let d = monday; d <= today; d = addDays(d, 1)) { minutes += rawMinutes(days.get(d) || {}); sum += counted(d); if (active(d)) activeDays++; }
  // active days in a row up to today: a day that is not over yet never breaks it
  let streak = 0;
  for (let d = active(today) ? today : addDays(today, -1); d >= from && active(d); d = addDays(d, -1)) streak++;
  // weeks in a row that reached the weekly goal: this week counts once it has
  const reached = (mon: string): boolean => { let n = 0; for (let i = 0; i < 7; i++) { const d = addDays(mon, i); if (d <= today && active(d)) n++; } return n >= r.weekly.days; };
  let weeks = 0;
  for (let mon = reached(monday) ? monday : addDays(monday, -7); addDays(mon, 6) >= from && reached(mon); mon = addDays(mon, -7)) weeks++;
  return {
    today: { date: today, minutes: rawMinutes(t), counted: counted(today), active: active(today), xp },
    week: { start: monday, minutes, counted: sum, active_days: activeDays, goal_days: r.weekly.days, bonus },
    streak: { days: streak, weeks },
  };
}

function parse<T>(s: unknown, d: T): T { if (typeof s !== 'string' || !s) return d; try { return JSON.parse(s) as T; } catch { return d; } }
