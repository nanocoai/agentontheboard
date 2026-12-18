// A match that is on, in words, for a page without a match view (the board page of a club: board/match-card.ts). The
// feed sends a live match without a score (spec/docs/matches.md, Playing it): its score so far is that of the moments
// whose time has come by the server's clock, never earlier. These are the app's words for it, at the same times
// (client/app/worlds/live_score.gd; test/live-score.test.ts reads the app's own test and holds the two together).
import type { MatchRow } from './store.ts';
import type { SoccerMoment } from './soccer.ts';
import type { PadelMoment } from './padel.ts';

/** A match `t` seconds after its start. `score`: "1 – 0"; in padel each set's games, "6 – 4, 2 – 1" (over: the result).
 *  `clock`: the minute, "Half time", or in padel the points of the game being played, "30–15"; "" when there is none.
 *  `over`: its last moment has come. `next`: the seconds to the next moment that may change it; 0 once it is over. */
export interface LiveScore { score: string; clock: string; over: boolean; next: number }

type Pair = [number, number];
/** A score in words, as the app writes it. */
export const pair = (p: Pair): string => `${p[0]} – ${p[1]}`;
/** A done match's result: the goals; in padel the games of its one set, or the sets won when it has more. */
export const result = (m: MatchRow): string => pair((m.sport === 'padel' && m.sets?.length === 1 ? m.sets[0] : m.score) ?? [0, 0]);

export function liveScore(m: MatchRow, t: number): LiveScore {
  return m.sport === 'padel' ? padelAt(m.timeline as PadelMoment[], t, (m.format as { golden_point?: boolean }).golden_point !== false) : soccerAt(m.timeline as SoccerMoment[], t);
}

/** The last moment whose time has come; -1 before the first. */
const lastOf = (moments: Array<{ t: number }>, t: number): number => moments.findLastIndex((x) => x.t <= t);

function soccerAt(moments: SoccerMoment[], t: number): LiveScore {
  const i = lastOf(moments, t), now = moments[i], after = moments[i + 1];
  const score = moments.slice(0, i + 1).findLast((x) => x.score)?.score ?? [0, 0], over = now?.kind === 'end';
  // the minute runs on between two moments
  const minute = now && after ? Math.floor(now.minute + (after.minute - now.minute) * (t - now.t) / Math.max(0.01, after.t - now.t)) : now?.minute;
  return { score: pair(score), clock: !now || over ? '' : now.kind === 'half_time' ? 'Half time' : `${minute}'`, over, next: over || !after ? 0 : after.t - t };
}

/** When a point's rally is over, in seconds from its moment's start: the score counts then (padel.ts pointSeconds: a
 *  short wait for the serve, the shots, and some time to cheer). */
function rallyEnd(x: PadelMoment): number {
  const shots = Math.max(1, x.shots || 1), each = x.highlight ? 0.8 : 0.5, lead = x.highlight ? 0.75 : 0.5, need = lead * 2 + each * shots;
  return (lead + each * shots) * Math.min(1, x.d / need);
}

/** A game's points as a player reads them: "30–15", "40–AD"; "Game" once its last point is played. */
function pointsText([a, b]: Pair, tiebreak: boolean, golden: boolean): string {
  if (tiebreak) return `${a}–${b}`;
  const wins = (me: number, them: number): boolean => me >= 4 && (me - them >= 2 || golden);
  if (wins(a, b) || wins(b, a)) return 'Game';
  if (a >= 3 && b >= 3) return a === b ? '40–40' : a > b ? 'AD–40' : '40–AD';
  const called = (n: number): string => ['0', '15', '30', '40'][Math.min(n, 3)];
  return `${called(a)}–${called(b)}`;
}

function padelAt(moments: PadelMoment[], t: number, golden: boolean): LiveScore {
  const i = lastOf(moments, t), now = moments[i], more = moments.slice(i + 1).some((x) => x.kind === 'point');
  // the games of each set: a set's own moment keeps them, and the next set starts at 0
  const sets: Pair[] = [];
  let games: Pair = [0, 0];
  for (const x of moments.slice(0, i + 1)) {
    if (x.kind === 'set') { sets.push(x.score.games); games = [0, 0]; } else if (x.kind !== 'end') games = x.score.games;
  }
  if (now?.kind === 'end') return { score: sets.length > 1 ? pair(now.score.sets) : sets.map(pair).join(', '), clock: '', over: true, next: 0 };
  if (more || now?.kind !== 'set') sets.push(games);
  // a point's score counts once its rally is over; until then, the one before it
  const rally = now?.kind === 'point' ? now.t + rallyEnd(now) : 0, played = rally > t, before = moments[i - 1];
  const points: Pair = !played ? now?.score.points ?? [0, 0] : !before || before.kind === 'set' ? [0, 0] : before.score.points;
  const clock = !now ? '' : now.kind === 'game' || now.kind === 'set' ? (more ? '0–0' : '') : pointsText(points, !!now.tiebreak, golden);
  return { score: sets.map(pair).join(', '), clock, over: false, next: (played ? rally : moments[i + 1]?.t ?? t) - t };
}

/** What a page says of a match from `from` seconds after its start on: the score and the clock, "1 – 0 · 23'", each from
 *  its time on, to the end (the last one: the result alone). So the page follows the match without asking the server. */
export function liveSteps(m: MatchRow, from: number): Array<[at: number, says: string]> {
  const end = (m.timeline as Array<{ t: number }>).at(-1)?.t ?? 0, times = new Set<number>([from]), out: Array<[number, string]> = [];
  for (const x of m.timeline as PadelMoment[]) { times.add(x.t); if (x.kind === 'point') times.add(x.t + rallyEnd(x)); }
  if (m.sport === 'soccer') for (let t = Math.ceil(from); t < end; t++) times.add(t);   // the minute, between the moments
  for (const t of [...times].filter((x) => x >= from).sort((a, b) => a - b)) {
    const s = liveScore(m, t), says = s.clock ? `${s.score} · ${s.clock}` : s.score;
    if (says !== out.at(-1)?.[1] || s.over) out.push([t, says]);
    if (s.over) break;
  }
  return out;
}

/** When a moment's line of the commentary shows, in seconds from the match's start: with the ball where it goes (a shot
 *  as the next moment comes, a padel point as its rally is over), every other line at its moment's time. */
export function lineAt(m: MatchRow, moment: number): number {
  const [x, after] = m.timeline.slice(moment, moment + 2) as Array<SoccerMoment | PadelMoment | undefined>;
  return !x ? Infinity : x.kind === 'shot' && after ? after.t : x.kind === 'point' ? x.t + rallyEnd(x) : x.t;
}
