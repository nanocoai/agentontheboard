// The sport rules (spec/docs/activity.md, The sport rules): what a counted active minute pays, the daily cap, what
// each source's minute counts for, the active day, the weekly bonus and the monthly award. The values come from
// rules/sport.yaml under office.yaml's rules and the admin page's edits; an admin may change them only within
// SPORT_LIMITS. Pure functions here; the scorer (scorer.ts) writes the ledger.
import { defaults } from '../defaults.ts';

export const SOURCES = ['health_connect', 'photo', 'peer'] as const;
export type ActivitySource = (typeof SOURCES)[number];

/** The kinds a session or a proof may have; any other word is kept as other. */
export const KINDS = ['soccer', 'padel', 'tennis', 'squash', 'badminton', 'basketball', 'volleyball', 'running', 'walking', 'hiking', 'cycling',
  'swimming', 'rowing', 'strength', 'yoga', 'pilates', 'dancing', 'martial_arts', 'climbing', 'skiing', 'other'] as const;
/** One of KINDS. */
export const isKind = (k: unknown): k is string => typeof k === 'string' && (KINDS as readonly string[]).includes(k);
export const kindOf = (k: string): string => (isKind(k) ? k : 'other');
/** KINDS with `first` in front when it is one: a club's own sport leads its proof form, as in the apps. */
export const kindsFrom = (first: string): string[] => [...new Set([first, ...KINDS])].filter(isKind);
/** A kind in words: "martial arts", and "activity" for other. */
export const kindWords = (k: string): string => (k === 'other' ? 'activity' : k.replace(/_/g, ' '));
/** A kind's name in the proof form's list, as the apps have it (activity_kinds.gd, NAMES): "Martial arts", "Other". */
export const kindName = (k: string): string => (k.charAt(0).toUpperCase() + k.slice(1)).replace(/_/g, ' ');
/** The example in the proof form's note, for a kind, as the apps have it (activity_kinds.gd, note_example): not every
 *  sport is played in sets. `other`: any other kind's. */
export const NOTE_EXAMPLES: Record<string, string> = { soccer: 'Five-a-side with Sam', padel: 'Two sets with Sam', tennis: 'Two sets with Sam', other: 'Together with Sam' };
/** Minutes as the apps write them: "34 min", "3 h", "3 h 10 min". */
export const minutesWords = (n: number): string => (n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}`);
/** A kind as sent: a short lower-case word. */
export const KIND_WORD = /^[a-z][a-z0-9_]{0,31}$/;

export interface SportRules {
  per_minute: number;
  daily_cap_minutes: number;
  percent: Record<ActivitySource, number>;
  active_day_minutes: number;
  weekly: { days: number; xp: number };
  monthly: { xp: number; min_gain_minutes: number };
  pay_days: number;
}

/** What an admin may set each value to (min, max). percent.health_connect is fixed: the phone's data counts in full. */
export const SPORT_LIMITS: Record<string, [number, number]> = {
  per_minute: [1, 5],
  daily_cap_minutes: [30, 240],
  'percent.health_connect': [100, 100],
  'percent.photo': [0, 100],
  'percent.peer': [0, 100],
  active_day_minutes: [10, 60],
  'weekly.days': [1, 7],
  'weekly.xp': [0, 500],
  'monthly.xp': [0, 1000],
  'monthly.min_gain_minutes': [0, 1000],
  pay_days: [1, 14],
};

/** rules/sport.yaml: the preset's rules (over rules/default.yaml). */
export function sportPreset(): Record<string, unknown> { return defaults().sport(); }
/** The default sport values: the League counts with these, whatever a world changed. */
export function defaultSport(): SportRules { return sportPreset().sport as SportRules; }

const get = (o: unknown, path: string): unknown => path.split('.').reduce<unknown>((x, k) => (x && typeof x === 'object' ? (x as Record<string, unknown>)[k] : undefined), o);

/** Why a value is outside its limits, or null. `path` is under rules.sport (per_minute, weekly.days, ...). */
export function sportValueProblem(path: string, value: unknown): string | null {
  // own keys only: "constructor" or "__proto__" are not values
  const lim = Object.hasOwn(SPORT_LIMITS, path) ? SPORT_LIMITS[path] : undefined;
  if (!lim) return `rules.sport.${path} is not a value an admin can set`;
  if (typeof value !== 'number' || !Number.isInteger(value)) return `rules.sport.${path} is a whole number`;
  if (value < lim[0] || value > lim[1]) return lim[0] === lim[1] ? `rules.sport.${path} is always ${lim[0]}` : `rules.sport.${path} is from ${lim[0]} to ${lim[1]}`;
  return null;
}
/** Why a world's sport values cannot be used (each value inside its limits), or null. */
export function sportProblem(s: unknown): string | null {
  if (!s || typeof s !== 'object') return 'rules.sport is missing';
  for (const path of Object.keys(SPORT_LIMITS)) { const why = sportValueProblem(path, get(s, path)); if (why) return why; }
  return null;
}

/** One person's day: the minutes each source recorded. */
export type DayMinutes = Partial<Record<ActivitySource, number>>;
/** All of a day's recorded minutes (before the percents and the cap). */
export const rawMinutes = (d: DayMinutes): number => SOURCES.reduce((n, s) => n + Math.max(0, d[s] || 0), 0);
/** What a day counts: the sources' minutes at their percents, added up and rounded down, at most the daily cap. */
export function countedMinutes(d: DayMinutes, r: SportRules): number {
  let sum = 0;
  for (const s of SOURCES) sum += Math.max(0, d[s] || 0) * (r.percent[s] ?? 0);
  return Math.max(0, Math.min(r.daily_cap_minutes, Math.floor(sum / 100)));
}
/** A day's counted minutes in words, for its ledger line: "45 min", or "31 min (45 min at 70 %)" when a source's
 *  minutes do not count in full. A proof says the minutes it claims and the points say what counts of them: the two
 *  numbers meet here. Sources with the same percent are added up. */
export function countedWords(d: DayMinutes, r: SportRules): string {
  const counted = countedMinutes(d, r), at = new Map<number, number>();
  for (const s of SOURCES) if ((d[s] || 0) > 0) at.set(r.percent[s] ?? 0, (at.get(r.percent[s] ?? 0) || 0) + d[s]!);
  if ([...at.keys()].every((p) => p === 100)) return `${counted} min`;
  const sum = Math.floor([...at].reduce((n, [p, min]) => n + p * min, 0) / 100);
  return `${counted} min (${[...at].map(([p, min]) => (p === 100 ? `${min} min` : `${min} min at ${p} %`)).join(' + ')}${sum > counted ? `, at most ${r.daily_cap_minutes} a day` : ''})`;
}
export const dayXp = (counted: number, r: SportRules): number => counted * r.per_minute;
export const isActive = (counted: number, r: SportRules): boolean => counted >= r.active_day_minutes;

// ---- calendar days (YYYY-MM-DD strings; plain dates, no zone) ----
const parse = (d: string): number => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const fmt = (t: number): string => new Date(t).toISOString().slice(0, 10);
export const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** A real calendar date (2030-02-30 is not). */
export const isDate = (s: unknown): s is string => typeof s === 'string' && DATE.test(s) && fmt(parse(s)) === s;
export const addDays = (d: string, n: number): string => fmt(parse(d) + n * 86_400_000);
export const daysBetween = (a: string, b: string): number => Math.round((parse(b) - parse(a)) / 86_400_000);
/** The Monday of a date's week (weeks run Monday to Sunday). */
export const mondayOf = (d: string): string => addDays(d, -((new Date(parse(d)).getUTCDay() + 6) % 7));
export const monthOf = (d: string): string => d.slice(0, 7);
export const firstOfMonth = (d: string): string => d.slice(0, 8) + '01';
export const prevMonthFirst = (d: string): string => firstOfMonth(addDays(firstOfMonth(d), -1));
export const lastOfMonth = (d: string): string => addDays(firstOfMonth(addDays(firstOfMonth(d), 32)), -1);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** "Tue 8 Jan" */
export const dayName = (d: string): string => `${WEEKDAYS[new Date(parse(d)).getUTCDay()]} ${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}`;
/** "January" */
export const monthName = (m: string): string => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1, 1)).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' });
