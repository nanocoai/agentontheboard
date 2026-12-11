// The League numbers (spec/docs/league.md): one world's totals for the hosting service, which ranks its worlds by the
// average points per active player. Counted with the default sport values whatever the world's admin changed, so
// every world counts the same way; only days since a person joined; only totals (no names, no person's numbers).
import type { Office } from '../office.ts';
import type { ActivitySource, DayMinutes } from './sport.ts';
import { addDays, countedMinutes, defaultSport, firstOfMonth, isActive, lastOfMonth, mondayOf, monthOf, prevMonthFirst } from './sport.ts';
import { activityOn } from './activity.ts';
import { iso } from '../time.ts';

export const LEAGUE_SPEC = 'agent-office-league/0.1';

interface Period { start: string; end: string; month?: string; players: number; active_players: number; points: number; average_points: number; active_minutes: number; active_days: number }

export function leagueDoc(o: Office, now = o.now()): Record<string, unknown> {
  const A = o.activity, on = activityOn(o), today = A.today(now), r = defaultSport();
  const people = o.cfg.people.filter((p) => p.kind === 'human').map((p) => p.id);
  const monday = mondayOf(today), lastMonday = addDays(monday, -7), first = firstOfMonth(today), lastFirst = prevMonthFirst(today);
  // each person's kept days (since they joined, up to today), by date
  const days = new Map<string, Map<string, DayMinutes>>();
  if (on) {
    const join = new Map(people.map((p) => [p, A.joinDate(p, now)]));
    for (const row of o.store.all('SELECT person, date, source, minutes FROM activity_days WHERE date >= ? AND date <= ?', lastFirst, today)) {
      const p = String(row.person), date = String(row.date);
      if (!join.has(p) || date < join.get(p)!) continue;
      const m = days.get(p) || new Map<string, DayMinutes>();
      const d = m.get(date) || {};
      d[row.source as ActivitySource] = Number(row.minutes);
      m.set(date, d);
      days.set(p, m);
    }
  }
  const counted = (p: string, d: string): number => { const x = days.get(p)?.get(d); return x && d <= today ? countedMinutes(x, r) : 0; };
  /** The day a person's week (from Monday `mon`) reached the weekly goal (its weekly.days-th active day), or null. */
  const reachedOn = (p: string, mon: string): string | null => {
    let n = 0;
    for (let i = 0; i < 7; i++) { const d = addDays(mon, i); if (d > today) break; if (isActive(counted(p, d), r) && ++n === r.weekly.days) return d; }
    return null;
  };
  const period = (start: string, end: string, month?: string): Period => {
    let active = 0, points = 0, minutes = 0, activeDays = 0;
    for (const p of people) {
      let mine = 0;
      for (let d = start; d <= end && d <= today; d = addDays(d, 1)) {
        const c = counted(p, d);
        minutes += c; points += c * r.per_minute;
        if (isActive(c, r)) { mine++; activeDays++; }
      }
      if (mine) active++;
      // a week's bonus counts in the period that holds the day the week reached its goal
      for (let mon = mondayOf(start); mon <= end && mon <= today; mon = addDays(mon, 7)) {
        const d = reachedOn(p, mon);
        if (d && d >= start && d <= end) points += r.weekly.xp;
      }
    }
    return { start, end, ...(month ? { month } : {}), players: people.length, active_players: active, points, average_points: active ? Math.round((points / active) * 10) / 10 : 0, active_minutes: minutes, active_days: activeDays };
  };
  return {
    spec: LEAGUE_SPEC,
    generated_at: iso(now),
    world: { id: o.cfg.office.id, name: o.cfg.office.name, theme: o.cfg.world.theme, timezone: o.cfg.office.timezone || 'UTC', players: people.length, ...(o.cfg.world.max_players != null ? { max_players: o.cfg.world.max_players } : {}) },
    activity: on,
    week: period(monday, addDays(monday, 6)),
    last_week: period(lastMonday, addDays(lastMonday, 6)),
    season: period(first, lastOfMonth(first), monthOf(first)),
    last_season: period(lastFirst, lastOfMonth(lastFirst), monthOf(lastFirst)),
  };
}
