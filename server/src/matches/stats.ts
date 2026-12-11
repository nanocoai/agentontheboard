// Player stats (spec/docs/matches.md, contract 4): stamina, speed, power and form, from the 28 office days before the
// day they are for, and the streak. Pure: the same days give the same stats.

/** One office day of a person's counted activity: minutes as the sport rules count them, and the sessions' kinds. */
export interface Session { kind: string; minutes: number }
export interface DayActivity { date: string; minutes: number; sessions?: Session[] }
export interface CoreStats { stamina: number; speed: number; power: number; form: number; overall: number }
export interface PlayerStats extends CoreStats { streak: number; minutes: number; active_days: number; as_of: string }

/** The numbers the stats use (the sport rules may set the active day and the week's target). */
export interface StatsRules { day_cap: number; active_minutes: number; week_days: number }
export const STATS_RULES: StatsRules = { day_cap: 120, active_minutes: 20, week_days: 4 };
export const WINDOW_DAYS = 28;
export const STREAK_WEEKS = 26;

// session kinds by how quick they are (lower case; a kind matches an entry it starts with, as running_treadmill)
const QUICK = ['running', 'run', 'jogging', 'sprint', 'soccer', 'football', 'futsal', 'padel', 'tennis', 'squash', 'badminton', 'table_tennis', 'pickleball', 'basketball', 'volleyball', 'handball', 'hockey', 'rugby', 'frisbee', 'hiit', 'interval', 'boxing', 'martial_arts', 'kickboxing', 'jump_rope', 'skipping'];
const SLOW = ['walking', 'walk', 'yoga', 'pilates', 'stretching', 'golf', 'tai_chi', 'meditation'];
const STRENGTH = ['strength', 'weight', 'calisthenics', 'crossfit', 'gym', 'resistance'];
const starts = (kind: string, list: string[]): boolean => list.some((k) => kind.startsWith(k));
export type Pace = 'quick' | 'steady' | 'slow' | 'strength';
export function paceOf(kind: string): Pace {
  const k = String(kind || '').toLowerCase().replace(/[\s-]+/g, '_');
  if (starts(k, STRENGTH)) return 'strength';
  if (starts(k, QUICK)) return 'quick';
  if (starts(k, SLOW)) return 'slow';
  return 'steady';
}
const PACE_WEIGHT: Record<Pace, number> = { quick: 1, steady: 0.6, strength: 0.4, slow: 0.25 };
const LOOSE_WEIGHT = 0.5;

// ---- dates as office-day strings (YYYY-MM-DD) ----
const dayMs = (d: string): number => Date.parse(d + 'T00:00:00Z');
export function addDays(d: string, n: number): string { return new Date(dayMs(d) + n * 86_400_000).toISOString().slice(0, 10); }
/** 0 = Monday … 6 = Sunday. */
const weekdayMon = (d: string): number => (new Date(dayMs(d)).getUTCDay() + 6) % 7;

const curve = (x: number, k: number): number => 1 - Math.exp(-Math.max(0, x) / k);
const stat = (v: number): number => Math.max(1, Math.min(99, Math.round(15 + 84 * v)));

/** A day's minutes as the stats count them: the day's counted minutes, at most the day cap. */
function dayParts(a: DayActivity | undefined, cap: number): { total: number; quick: number; strength: number } {
  if (!a) return { total: 0, quick: 0, strength: 0 };
  const total = Math.max(0, Math.min(cap, Number(a.minutes) || 0));
  if (!total) return { total: 0, quick: 0, strength: 0 };
  let inSessions = 0, quick = 0, strength = 0;
  for (const s of a.sessions || []) {
    const m = Math.max(0, Number(s.minutes) || 0);
    if (!m) continue;
    const take = Math.min(m, total - inSessions);
    if (take <= 0) break;
    inSessions += take;
    const pace = paceOf(s.kind);
    quick += take * PACE_WEIGHT[pace];
    if (pace === 'strength') strength += take;
  }
  quick += (total - inSessions) * LOOSE_WEIGHT;
  return { total, quick, strength };
}

/** Stats for the office day `asOf`, from the days before it (days at or after asOf are left out). */
export function computeStats(days: DayActivity[], asOf: string, rules: StatsRules = STATS_RULES): PlayerStats {
  const byDate = new Map<string, DayActivity>();
  for (const d of days) {
    if (!d || typeof d.date !== 'string' || d.date >= asOf) continue;
    const have = byDate.get(d.date);
    // two records for one day (two sources): their minutes add up, as the sport rules count them
    byDate.set(d.date, have ? { date: d.date, minutes: (have.minutes || 0) + (d.minutes || 0), sessions: [...(have.sessions || []), ...(d.sessions || [])] } : d);
  }
  let total = 0, quick = 0, week = 0, activeDays = 0;
  const best: number[] = [];
  for (let i = 1; i <= WINDOW_DAYS; i++) {
    const date = addDays(asOf, -i);
    const p = dayParts(byDate.get(date), rules.day_cap);
    total += p.total; quick += p.quick;
    if (i <= 7) week += p.total;
    if (p.total >= rules.active_minutes) activeDays++;
    best.push(Math.min(rules.day_cap, p.total + 0.5 * p.strength));
  }
  best.sort((a, b) => b - a);
  const best4 = (best[0] + best[1] + best[2] + best[3]) / 4;
  const streak = streakWeeks(byDate, asOf, rules);
  const stamina = stat(curve(total, 600));
  const speed = stat(curve(quick, 420));
  const power = stat(curve(best4, 50));
  const form = stat(0.7 * curve(week, 180) + 0.3 * Math.min(streak, 4) / 4);
  return { stamina, speed, power, form, overall: Math.round((stamina + speed + power + form) / 4), streak, minutes: Math.round(total), active_days: activeDays, as_of: asOf };
}

/** Weeks in a row (Monday to Sunday) with at least week_days active days, up to the day before asOf. The week that is
 *  still running counts once it has them, and does not break the streak before it ends. */
function streakWeeks(byDate: Map<string, DayActivity>, asOf: string, rules: StatsRules): number {
  const last = addDays(asOf, -1);
  const monday = addDays(last, -weekdayMon(last));
  const active = (d: string): boolean => (Math.min(rules.day_cap, Number(byDate.get(d)?.minutes) || 0)) >= rules.active_minutes;
  let streak = 0;
  for (let w = 0; w < STREAK_WEEKS; w++) {
    const start = addDays(monday, -7 * w);
    let n = 0;
    for (let i = 0; i < 7; i++) { const d = addDays(start, i); if (d <= last && active(d)) n++; }
    if (n >= rules.week_days) { streak++; continue; }
    if (w === 0 && addDays(start, 6) > last) continue;   // this week is still running
    break;
  }
  return streak;
}

/** The first day the stats for asOf read (the streak looks further back than the 28 days). */
export function statsFrom(asOf: string): string { return addDays(asOf, -7 * (STREAK_WEEKS + 1)); }

/** The core of a stats object (what a line-up carries). */
export const core = (s: CoreStats): CoreStats => ({ stamina: s.stamina, speed: s.speed, power: s.power, form: s.form, overall: s.overall });
