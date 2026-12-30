// How fast an office ships (spec/docs/velocity.md): the points of the last seven days for each person who earned some, so
// that a team of three and a team of three hundred can stand in one table. The seven days before tell whether it goes up.
// Worked out from the ledger and the config alone: no viewer, no network, so a host can ask for it too.
import { deleteMarks, isDeletedLine } from './activity/deleted.ts';
import type { Office } from './office.ts';
import { DAY, MINUTE, iso } from './time.ts';

const WEEK = 7 * DAY;
/** A floor of the house has so many desks (web/public/house/plan.js, DESKS): a larger team has several floors. */
const DESKS = 16;
/** The points of one person's day count up to here (forty merged pull requests): a number stays one that a person can do. */
const MOST_A_DAY = 200;

/** people: who earned something in the last seven days. velocity and before: points for each of them, and for each who
 *  earned something in the seven days before that, to one decimal. */
export interface Pace { people: number; velocity: number; before: number }
export interface Velocity extends Pace {
  /** The house's floors: the teams' and the ones that the office has built. */
  floors: number;
  /** Each team (a wing by its id; '' for the people who have none), in the order of its floors. */
  teams: Array<Pace & { id: string }>;
  /** The points of each person who earned some: in the last seven days, and in the seven before. */
  each: Record<string, [now: number, before: number]>;
}

const kept = new WeakMap<Office, { key: string; v: Velocity }>();

export function velocityOf(o: Office, now = o.now()): Velocity {
  // asked for each viewer at each change, and it reads two weeks of the ledger: worked out once for all of them
  const built = o.flight.built().length, key = `${o.store.ledgerSeq()}:${o.cfg.hash}:${built}:${Math.floor(now / MINUTE)}`, had = kept.get(o);
  if (had?.key === key) return had.v;
  const marks = deleteMarks(o.store), tz = o.cfg.office.timezone, since = iso(now - WEEK), each = new Map<string, [number, number]>(), days = new Map<string, number>();
  for (const r of o.store.all("SELECT seq, person, at, rule, xp FROM ledger WHERE at > ? AND at <= ? AND xp > 0 AND rule <> 'opening'", iso(now - 2 * WEEK), iso(now))) {
    const p = String(r.person), at = String(r.at);
    if (!o.ids.people.has(p) || isDeletedLine({ rule: String(r.rule), at, seq: Number(r.seq) }, marks.get(p), tz)) continue;
    const e = each.get(p) ?? [0, 0], k = at > since ? 0 : 1, day = `${k} ${at.slice(0, 10)} ${p}`, had = days.get(day) ?? 0, xp = Math.min(Number(r.xp), MOST_A_DAY - had);
    e[k] += xp;
    days.set(day, had + xp);
    each.set(p, e);
  }
  const pace = (who: Iterable<[number, number]>): Pace => {
    const sum = [0, 0], busy = [0, 0], per = (k: 0 | 1): number => (busy[k] ? Math.round((sum[k] / busy[k]) * 10) / 10 : 0);
    for (const e of who) for (const k of [0, 1] as const) if (e[k]) { sum[k] += e[k]; busy[k]++; }
    return { people: busy[0], velocity: per(0), before: per(1) };
  };
  // the teams as the house puts them on its floors (plan.js, planOf): a wing that has people, an agent with its owner
  const wings = (o.cfg.office.layout.wings ?? []).map((w) => w.id), wingOf = new Map(o.cfg.people.map((p) => [p.id, p.wing ?? '']));
  const teams = new Map<string, string[]>([...wings, ''].map((id) => [id, []]));
  for (const p of o.cfg.people) teams.get([p.wing, wingOf.get(p.owner ?? '')].find((w) => w && teams.has(w)) ?? '')!.push(p.id);
  const full = [...teams].filter(([, l]) => l.length);
  const v: Velocity = {
    ...pace(each.values()), floors: Math.max(1, full.reduce((n, [, l]) => n + Math.ceil(l.length / DESKS), 0)) + built,
    teams: full.map(([id, l]) => ({ id, ...pace(l.flatMap((p) => (each.has(p) ? [each.get(p)!] : []))) })), each: Object.fromEntries(each),
  };
  kept.set(o, { key, v });
  return v;
}
