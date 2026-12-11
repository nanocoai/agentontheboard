// Where the stats read a person's real activity (contract 2 in docs/worlds.md, owned by the world server's stream:
// spec/docs/activity.md, "For the server's other modules"): activityOf(office, person, from, to) gives the counted
// minutes and the sessions of each office day in [from, to]. It reads, in this order: a reader set for the office
// (tests), made-up activity for a demo office (demo.seeder: its people are made up and never send any), else the
// server's activity records (office.activity.days).
import type { Office } from '../office.ts';
import { hash32, Rng } from './rng.ts';
import { addDays, type DayActivity } from './stats.ts';

export type ActivityReader = (person: string, from: string, to: string) => DayActivity[];
const readers = new WeakMap<Office, ActivityReader>();

export function setActivityReader(o: Office, r: ActivityReader | null): void { if (r) readers.set(o, r); else readers.delete(o); }

export function activityOf(o: Office, person: string, from: string, to: string): DayActivity[] {
  const r = readers.get(o);
  if (r) return r(person, from, to);
  if (o.cfg.demo?.seeder) return demoActivity(o.cfg.office.id, person, from, to);
  // a day's `counted` is what the sport rules count (after the photo and peer percents)
  return o.activity.days(person, from, to).map((d) => ({
    date: d.date, minutes: d.counted,
    sessions: d.sessions.map((s) => ({ kind: s.kind, minutes: s.minutes })),
  }));
}

const DEMO_KINDS = ['running', 'soccer', 'padel', 'cycling', 'walking', 'strength_training', 'swimming', 'yoga'];
/** Made-up but steady activity for a demo office: each person has their own habits (same days, same sports). */
export function demoActivity(world: string, person: string, from: string, to: string): DayActivity[] {
  const h = new Rng(hash32(`demo-habits:${world}:${person}`));
  const keen = h.range(0.25, 0.85), length = h.range(25, 75), fav = [h.pick(DEMO_KINDS), h.pick(DEMO_KINDS)];
  const out: DayActivity[] = [];
  for (let d = from, i = 0; d <= to && i < 400; d = addDays(d, 1), i++) {
    const r = new Rng(hash32(`demo-day:${world}:${person}:${d}`));
    if (!r.chance(keen)) continue;
    const minutes = Math.round(Math.max(10, r.bell(length, length * 0.35)));
    out.push({ date: d, minutes, sessions: [{ kind: r.chance(0.75) ? fav[0] : fav[1], minutes }] });
  }
  return out;
}
