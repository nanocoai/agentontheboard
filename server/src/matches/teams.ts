// Teams and line-ups (spec/docs/matches.md): who is in which team, who plays a match, in which role, and where they
// stand at kickoff. Pure: the same people, stats and settings give the same teams.
import { BOT_TEAM, type Level, type MatchSettings, type TeamInfo } from './settings.ts';
import type { CoreStats } from './stats.ts';
import { botBase, botsOf, botStats, type Bot, type BotGroup } from './bots.ts';
import type { LineupPlayer, MatchSide } from './store.ts';

export interface Member { id: string; stats: CoreStats }
export interface TeamPlan extends TeamInfo { people: string[]; bots: Bot[]; bots_only?: boolean; group: BotGroup }
/** The two teams, and each person's team (to keep for the next split). */
export interface Plan { teams: [TeamPlan, TeamPlan]; vs_bots: boolean; of: Record<string, string> }

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** Players a side for a team of n people. */
export const sizeFor = (s: MatchSettings, n: number): number => (s.fill ? s.team_size : Math.max(3, Math.min(11, n)));

/** A team's strength as its line-up would have it: its people, and bots (each `bot` strong) in the free places. */
function strength(s: MatchSettings, overalls: number[], bot: number): number {
  const n = overalls.length, size = sizeFor(s, n);
  const sum = overalls.reduce((a, b) => a + b, 0);
  if (n <= size) return sum + (size - n) * bot;
  return (size * sum) / n;
}

/** Even teams: sizes at most one apart, strengths as close as can be, and few people moved from the last split
 *  (a move costs 3 points of strength). Every split is tried for up to 16 people; past that, a greedy split and swaps. */
export function balance(s: MatchSettings, people: Member[], prev: Record<string, string>): [string[], string[]] {
  const ps = [...people].sort((a, b) => cmp(a.id, b.id)), n = ps.length;
  const ids = [s.teams[0].id, s.teams[1].id], bot = botBase(s.bot_level, ps.map((p) => p.stats.overall), false);
  const cost = (inA: boolean[]): number => {
    const a: number[] = [], b: number[] = [];
    let moved = 0;
    ps.forEach((p, i) => {
      (inA[i] ? a : b).push(p.stats.overall);
      const was = prev[p.id];
      if (was && ids.includes(was) && was !== ids[inA[i] ? 0 : 1]) moved++;
    });
    return Math.abs(strength(s, a, bot) - strength(s, b, bot)) + 3 * moved;
  };
  const lo = Math.floor(n / 2), hi = Math.ceil(n / 2);
  let best: boolean[] = ps.map((_, i) => i % 2 === 0), bestCost = Infinity;
  if (n <= 16) {
    for (let mask = 0; mask < 1 << n; mask++) {
      let c = 0;
      for (let x = mask; x; x &= x - 1) c++;
      if (c !== lo && c !== hi) continue;
      const inA = ps.map((_, i) => ((mask >> i) & 1) === 1);
      const k = cost(inA);
      if (k < bestCost - 1e-9) { bestCost = k; best = inA; }
    }
  } else {
    // the strongest first, each to the weaker team with room; then swaps while they help (a few rounds)
    const order = ps.map((p, i) => i).sort((x, y) => ps[y].stats.overall - ps[x].stats.overall || cmp(ps[x].id, ps[y].id));
    const inA = ps.map(() => false);
    let sa = 0, sb = 0, na = 0, nb = 0;
    for (const i of order) {
      const toA = na < hi && (nb >= hi || sa < sb || (sa === sb && prev[ps[i].id] !== ids[1]));
      if (toA) { inA[i] = true; sa += ps[i].stats.overall; na++; } else { sb += ps[i].stats.overall; nb++; }
    }
    best = inA; bestCost = cost(inA);
    for (let round = 0; round < 20 && n <= 200; round++) {
      let swap: [number, number] | null = null, swapCost = bestCost;
      for (let i = 0; i < n; i++) {
        if (!best[i]) continue;
        for (let j = 0; j < n; j++) {
          if (best[j]) continue;
          best[i] = false; best[j] = true;
          const k = cost(best);
          best[i] = true; best[j] = false;
          if (k < swapCost - 1e-9) { swapCost = k; swap = [i, j]; }
        }
      }
      if (!swap) break;
      best[swap[0]] = false; best[swap[1]] = true; bestCost = swapCost;
    }
  }
  return [ps.filter((_, i) => best[i]).map((p) => p.id), ps.filter((_, i) => !best[i]).map((p) => p.id)];
}

/** Fixed teams: each person where an admin put them; somebody new joins the smaller team (then the weaker one). */
export function fixed(s: MatchSettings, people: Member[], assigned: Record<string, string>): [string[], string[]] {
  const ps = [...people].sort((a, b) => cmp(a.id, b.id)), bot = botBase(s.bot_level, ps.map((p) => p.stats.overall), false);
  const out: [Member[], Member[]] = [[], []];
  const rest: Member[] = [];
  for (const p of ps) {
    const t = s.teams.findIndex((x) => x.id === assigned[p.id]);
    if (t >= 0) out[t].push(p); else rest.push(p);
  }
  for (const p of rest) {
    const sa = strength(s, out[0].map((x) => x.stats.overall), bot), sb = strength(s, out[1].map((x) => x.stats.overall), bot);
    const t = out[0].length !== out[1].length ? (out[0].length < out[1].length ? 0 : 1) : sa <= sb ? 0 : 1;
    out[t].push(p);
  }
  return [out[0].map((p) => p.id), out[1].map((p) => p.id)];
}

/** A team whose bots fit these people (the `overall` of each person in the match: bots.ts, botBase). */
const fit = (world: string, t: TeamPlan, people: number[]): TeamPlan =>
  ({ ...t, bots: t.bots.map((b) => ({ ...b, stats: botStats(world, b.id, botBase(b.level, people, !!t.bots_only)) })) });

/** The world's two teams for its next match. prev: each person's team at the last split (balance); assigned: the
 *  admin's teams (split). */
export function planTeams(s: MatchSettings, world: string, people: Member[], prev: Record<string, string>, assigned: Record<string, string>): Plan {
  const vs_bots = s.mode === 'balance' && people.length > 0 && people.length < s.vs_bots_below;
  const split: [string[], string[]] = vs_bots ? [people.map((p) => p.id).sort(cmp), []] : s.mode === 'split' ? fixed(s, people, assigned) : balance(s, people, prev);
  const groups: [BotGroup, BotGroup] = ['a', 'b'];
  const sizes = split.map((list) => sizeFor(s, list.length));
  const teams = s.teams.map((t, i) => {
    const n = split[i].length;
    // a team of bots only plays as many as the other side
    const size = n ? sizes[i] : sizes[1 - i];
    const plan: TeamPlan = { ...t, people: split[i], bots: botsOf(world, groups[i], Math.max(0, size - n), s.bot_level), group: groups[i] };
    if (!n) { plan.bots_only = true; if (vs_bots) plan.name = 'Bots'; }
    return fit(world, plan, people.map((p) => p.stats.overall));
  }) as [TeamPlan, TeamPlan];
  const of: Record<string, string> = {};
  teams.forEach((t) => { for (const p of t.people) of[p] = t.id; });
  return { teams, vs_bots, of };
}

/** Practice's opponents: a team of bots at the level asked for. */
export function botTeam(world: string, size: number, level: Level): TeamPlan {
  return { id: BOT_TEAM, name: 'Bots', colour: '#8a8f98', people: [], bots: botsOf(world, 'bots', size, level), bots_only: true, group: 'bots' };
}

// ---- line-ups ----
/** Soccer formations by players a side: defenders, midfielders, forwards (and a keeper). */
const FORMATION: Record<number, [number, number, number]> = { 3: [1, 0, 1], 4: [1, 1, 1], 5: [2, 1, 1], 6: [2, 2, 1], 7: [2, 3, 1], 8: [3, 3, 1], 9: [3, 3, 2], 10: [4, 3, 2], 11: [4, 4, 2] };
const LINE_X: Record<string, number> = { gk: 0.04, def: 0.19, mid: 0.31, fwd: 0.43 };
const r3 = (x: number): number => Math.round(x * 1000) / 1000;
interface Slot { id: string; bot?: Bot; stats: CoreStats }

function soccerRoles(players: Slot[]): Array<Slot & { role: string; spot: [number, number] }> {
  const n = Math.max(3, Math.min(11, players.length));
  const [d, m, f] = FORMATION[n];
  const left = [...players];
  const take = (p: Slot): Slot => { left.splice(left.indexOf(p), 1); return p; };
  // people take the forward and middle places first: a bot keeps goal when the team has one
  const pick = (score: (s: CoreStats) => number): Slot => {
    const people = left.filter((p) => !p.bot), pool = people.length ? people : left;
    return [...pool].sort((a, b) => score(b.stats) - score(a.stats) || cmp(a.id, b.id))[0];
  };
  const bots = left.filter((p) => p.bot);
  const gk = take(bots.length ? bots[0] : [...left].sort((a, b) => a.stats.speed - b.stats.speed || cmp(a.id, b.id))[0]);
  const fwd: Slot[] = [], mid: Slot[] = [], def: Slot[] = [];
  for (let i = 0; i < f && left.length; i++) fwd.push(take(pick((s) => s.power + s.speed)));
  for (let i = 0; i < m && left.length; i++) mid.push(take(pick((s) => s.stamina + s.form)));
  for (let i = 0; i < d && left.length; i++) def.push(take(pick((s) => s.stamina + s.speed)));
  def.push(...left);   // more players than the formation's places (none with 3 to 11)
  const line = (list: Slot[], role: string) => list.map((p, i) => ({ ...p, role, spot: [LINE_X[role], r3((i + 1) / (list.length + 1))] as [number, number] }));
  return [...line([gk], 'gk'), ...line(def, 'def'), ...line(mid, 'mid'), ...line(fwd, 'fwd')];
}

/** Padel: the stronger smasher on the left (the backhand side). [right, left]. */
function padelRoles(players: Slot[]): Array<Slot & { role: string }> {
  const [a, b] = [...players].sort((x, y) => y.stats.power - x.stats.power || y.stats.overall - x.stats.overall || cmp(x.id, y.id));
  return [{ ...b, role: 'right' }, { ...a, role: 'left' }];
}

type StatsOf = (person: string) => CoreStats;
/** Who of a team plays, and who sits on the bench: the people who played the fewest matches lately first (then the
 *  better overall). must: a person who plays in any case (practice). */
function pickPeople(s: MatchSettings, team: TeamPlan, statsOf: StatsOf, played: Map<string, number>, must?: string): { people: string[]; bench: string[] } {
  const order = [...team.people].sort((a, b) => (a === must ? -1 : b === must ? 1 : 0)
    || (played.get(a) || 0) - (played.get(b) || 0) || statsOf(b).overall - statsOf(a).overall || cmp(a, b));
  const size = sizeFor(s, order.length);
  return { people: order.slice(0, size), bench: order.slice(size) };
}

/** A team's side in a match: its people who play, bots in the free places, roles and kickoff spots. */
export function lineupOf(s: MatchSettings, team: TeamPlan, statsOf: StatsOf, played: Map<string, number>, must?: string): MatchSide {
  const size = team.people.length ? sizeFor(s, team.people.length) : team.bots.length;
  const { people, bench } = pickPeople(s, team, statsOf, played, must);
  const slots: Slot[] = [...people.map((id) => ({ id, stats: statsOf(id) })), ...team.bots.slice(0, Math.max(0, size - people.length)).map((b) => ({ id: b.id, bot: b, stats: b.stats }))];
  const roled = s.sport === 'padel' ? padelRoles(slots) : soccerRoles(slots);
  const players: LineupPlayer[] = roled.map((p) => {
    const spot = 'spot' in p ? (p as { spot: [number, number] }).spot : undefined;
    return p.bot ? { id: p.id, bot: true, name: p.bot.name, cast: p.bot.cast, level: p.bot.level, role: p.role, ...(spot ? { spot } : {}), stats: p.stats }
      : { id: p.id, role: p.role, ...(spot ? { spot } : {}), stats: p.stats };
  });
  return { team: team.id, name: team.name, colour: team.colour, players, bench, ...(team.bots_only ? { bots_only: true } : {}) };
}

/** The two sides of a match: the world's two teams or, for a practice, the team of the player who asks (with them in
 *  it, on its own side) against a team of bots. The bots of both sides fit the people who play in it: not those on the
 *  bench, and in a practice not the other team. Null when nobody plays. */
export function sidesOf(s: MatchSettings, world: string, plan: Plan, statsOf: StatsOf, played: Map<string, number>, practice?: { by: string; level: Level }): { home: MatchSide; away: MatchSide } | null {
  const by = practice?.by;
  let teams = plan.teams;
  if (practice) {
    const mine = teams.find((t) => t.people.includes(practice.by));
    if (!mine) return null;
    const bots = botTeam(world, sizeFor(s, mine.people.length), practice.level);
    teams = mine === teams[0] ? [mine, bots] : [bots, mine];
  } else if (!teams[0].people.length && !teams[1].people.length) return null;
  const people = teams.flatMap((t) => pickPeople(s, t, statsOf, played, by).people).map((p) => statsOf(p).overall);
  const [home, away] = teams.map((t) => lineupOf(s, fit(world, t, people), statsOf, played, by));
  return { home, away };
}
