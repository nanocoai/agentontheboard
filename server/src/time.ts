// Time helpers: ISO strings, office-local days and weeks, and the work-hours clock that wait penalties run on.
// Everything takes explicit instants (ms) so the rules engine stays deterministic (no hidden Date.now()).

export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

export const iso = (ms: number): string => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
export const ms = (s: string | number | null | undefined): number => {
  if (s == null) return NaN;
  if (typeof s === 'number') return s;
  return Date.parse(s);
};

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

interface LocalParts { y: number; mo: number; d: number; h: number; mi: number; s: number; wd: Weekday }
const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', weekday: 'short',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    fmtCache.set(tz, f);
  }
  return f;
}
export function localParts(t: number, tz: string): LocalParts {
  const p: Record<string, string> = {};
  for (const x of fmt(tz).formatToParts(t)) p[x.type] = x.value;
  return {
    y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second,
    wd: p.weekday.toLowerCase().slice(0, 3) as Weekday,
  };
}
/** Offset of tz from UTC at instant t, in ms (local = utc + offset). */
export function tzOffset(t: number, tz: string): number {
  const p = localParts(t, tz);
  const asUtc = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
  return asUtc - Math.floor(t / 1000) * 1000;
}
/**
 * The office's clock for clients, which carry no time zone database (spec/v0/feed.schema.json, office): the UTC
 * offset now, in minutes, and the next change within 45 days (summer time), to the minute. Kept per zone and hour.
 */
export function officeClock(t: number, tz: string): { utc_offset_minutes: number; utc_offset_change?: { at: string; utc_offset_minutes: number } } {
  const key = `${tz}|${Math.floor(t / HOUR)}`;
  const hit = clockCache.get(key);
  if (hit && (!hit.change || hit.change.atMs > t)) return hit.doc;
  const now = tzOffset(t, tz);
  let change: { atMs: number; offset: number } | null = null;
  for (let a = t, b = t + 6 * HOUR; b <= t + 45 * DAY; a = b, b += 6 * HOUR) {
    if (tzOffset(b, tz) === now) continue;
    while (b - a > MINUTE) {   // the offset is `now` at a and another at b
      const mid = a + Math.floor((b - a) / 2);
      if (tzOffset(mid, tz) === now) a = mid; else b = mid;
    }
    const at = Math.floor(b / MINUTE) * MINUTE;   // changes happen on whole minutes
    change = { atMs: at, offset: tzOffset(at, tz) };
    break;
  }
  const doc = { utc_offset_minutes: Math.round(now / MINUTE),
    ...(change ? { utc_offset_change: { at: iso(change.atMs), utc_offset_minutes: Math.round(change.offset / MINUTE) } } : {}) };
  if (clockCache.size > 64) clockCache.clear();
  clockCache.set(key, { doc, change });
  return doc;
}
const clockCache = new Map<string, { doc: ReturnType<typeof officeClock>; change: { atMs: number; offset: number } | null }>();

/** The instant of a local wall time in tz (DST gaps resolve forward, overlaps to the first occurrence). */
export function localToUtc(y: number, mo: number, d: number, h: number, mi: number, tz: string): number {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let t = guess - tzOffset(guess, tz);
  t = guess - tzOffset(t, tz);
  return t;
}
/** Office-local calendar date, YYYY-MM-DD. */
export function localDate(t: number, tz: string): string {
  const p = localParts(t, tz);
  return `${p.y}-${String(p.mo).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}
function addDays(y: number, mo: number, d: number, n: number): [number, number, number] {
  const x = new Date(Date.UTC(y, mo - 1, d + n));
  return [x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()];
}
const hm = (s: string): [number, number] => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (!m) throw new Error(`bad time of day: ${s}`);
  return [+m[1], +m[2]];
};

export interface WorkHours { days: Weekday[]; start: string; end: string }

/** One office day's work interval [start, end) as instants, or null on a day off. */
function workInterval(y: number, mo: number, d: number, wh: WorkHours, tz: string): [number, number] | null {
  const wd = WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
  if (!wh.days.includes(wd)) return null;
  const [sh, sm] = hm(wh.start), [eh, em] = hm(wh.end);
  const s = localToUtc(y, mo, d, sh, sm, tz);
  let e: number;
  if (eh * 60 + em <= sh * 60 + sm || eh >= 24) { const [y2, m2, d2] = addDays(y, mo, d, 1); e = localToUtc(y2, m2, d2, eh >= 24 ? eh - 24 : eh, em, tz); }
  else e = localToUtc(y, mo, d, eh, em, tz);
  return e > s ? [s, e] : null;
}

/** Work time (ms) between a and b. */
export function workMsBetween(a: number, b: number, wh: WorkHours, tz: string): number {
  if (!(b > a)) return 0;
  const p = localParts(a, tz);
  let [y, mo, d] = addDays(p.y, p.mo, p.d, -1);
  let total = 0;
  for (let i = 0; i < 4000; i++) {
    const iv = workInterval(y, mo, d, wh, tz);
    if (iv) {
      if (iv[0] >= b) break;
      const s = Math.max(iv[0], a), e = Math.min(iv[1], b);
      if (e > s) total += e - s;
    } else if (localToUtc(y, mo, d, 0, 0, tz) >= b) break;
    [y, mo, d] = addDays(y, mo, d, 1);
  }
  return total;
}

/** The instant when `target` ms of work time have passed since a (Infinity if never within ~10 years). */
export function workCrossing(a: number, target: number, wh: WorkHours, tz: string): number {
  if (target <= 0) return a;
  const p = localParts(a, tz);
  let [y, mo, d] = addDays(p.y, p.mo, p.d, -1);
  let acc = 0;
  for (let i = 0; i < 4000; i++) {
    const iv = workInterval(y, mo, d, wh, tz);
    if (iv && iv[1] > a) {
      const s = Math.max(iv[0], a), len = iv[1] - s;
      if (acc + len >= target) return s + (target - acc);
      acc += len;
    }
    [y, mo, d] = addDays(y, mo, d, 1);
  }
  return Infinity;
}

export interface WaitClock { kind: 'work_hours' | 'wall'; hours: WorkHours; tz: string }
export const clockMs = (c: WaitClock, a: number, b: number): number => (c.kind === 'wall' ? Math.max(0, b - a) : workMsBetween(a, b, c.hours, c.tz));
export const clockCrossing = (c: WaitClock, a: number, target: number): number => (c.kind === 'wall' ? a + target : workCrossing(a, target, c.hours, c.tz));

/** Instants of every weekly boundary (local `day` at `at`) in (a, b]. */
export function weeklyBoundaries(a: number, b: number, day: Weekday, at: string, tz: string): number[] {
  const out: number[] = [];
  if (!(b > a)) return out;
  const [h, mi] = hm(at);
  const p = localParts(a, tz);
  let [y, mo, d] = addDays(p.y, p.mo, p.d, -1);
  for (let i = 0; i < 5000; i++) {
    const wd = WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
    if (wd === day) {
      const t = localToUtc(y, mo, d, h, mi, tz);
      if (t > b) break;
      if (t > a) out.push(t);
    }
    [y, mo, d] = addDays(y, mo, d, 1);
  }
  return out;
}
/** Key of the week a time falls in: the local date of the week's boundary day at or before t. */
export function weekKey(t: number, day: Weekday, tz: string): string {
  const p = localParts(t, tz);
  const back = (WEEKDAYS.indexOf(p.wd) - WEEKDAYS.indexOf(day) + 7) % 7;
  const [y, mo, d] = addDays(p.y, p.mo, p.d, -back);
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
export const isWeekday = (s: string): s is Weekday => (WEEKDAYS as readonly string[]).includes(s);
