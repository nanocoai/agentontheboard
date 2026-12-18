// What the feed carries for worlds (spec/docs/model.md, Worlds; spec/docs/activity.md, In the feed): office.world,
// office.rules.sport, and the activity section with each player's numbers for the HUD.
import type { Office } from '../office.ts';
import type { OfficeConfig } from '../config.ts';
import type { Viewer } from '../types.ts';
import { activityOn } from './activity.ts';

/** office.world: the theme, how full the world is, and its teams, bots and match calendar. */
export function worldDoc(o: Office): Record<string, unknown> {
  const w = o.cfg.world, players = o.players();
  return {
    theme: w.theme,
    ...(w.max_players != null ? { max_players: w.max_players } : {}),
    players,
    full: w.max_players != null && players >= w.max_players,
    activity: activityOn(o),
    ...(w.teams ? { teams: { mode: w.teams.mode, list: w.teams.list.map((t) => ({ id: t.id, name: t.name, colour: t.colour })) } } : {}),
    ...(w.bots ? { bots: { fill_to: w.bots.fill_to, level: w.bots.level } } : {}),
    ...(w.calendar ? { calendar: w.calendar.map((c) => ({ day: c.day, time: c.time })) } : {}),
    ...(w.theme === 'school' && w.teacher ? { teacher: w.teacher } : {}),
  };
}

/** office.rules.sport: the sport rules' values, in worlds that count activity. */
export function sportDoc(cfg: OfficeConfig): Record<string, unknown> | undefined {
  const s = cfg.rules.preset === 'sport' ? cfg.rules.sport : undefined;
  if (!s) return undefined;
  return {
    per_minute: s.per_minute, daily_cap_minutes: s.daily_cap_minutes,
    percent: { health_connect: s.percent.health_connect, photo: s.percent.photo, peer: s.percent.peer },
    active_day_minutes: s.active_day_minutes, weekly: { days: s.weekly.days, xp: s.weekly.xp },
    monthly: { xp: s.monthly.xp, min_gain_minutes: s.monthly.min_gain_minutes }, pay_days: s.pay_days,
  };
}

/** The activity section: each person's numbers, keyed by person id (only in worlds that count activity). The viewer's
 *  own entry also says which proofs wait for their Approve, and where their own stand (proofs.ts, forFeed). */
export function activityDoc(o: Office, now: number, v: Viewer): Record<string, unknown> {
  const doc: Record<string, unknown> = Object.fromEntries(o.activity.summaries(now));
  const own = v.person ? o.activity.summaries(now).get(v.person) : undefined;
  const proofs = own ? o.activity.proofs.forFeed(v, now) : null;
  if (proofs) doc[v.person!] = { ...own, proofs };
  return doc;
}
