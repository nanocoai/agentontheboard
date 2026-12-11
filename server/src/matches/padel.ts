// The padel engine (spec/docs/matches.md): two pairs with their stats and a seed → a timeline of points, games and
// sets, each point with who served, who won it, how it ended (winner, error, smash, volley), who hit the last ball and
// the rally's length; and the score. Padel scoring: 0, 15, 30, 40, a golden point at 40-40 (or advantages), sets to
// `games` with two clear and a tie-break to 7 at `tiebreak_at` all, the best of `sets`. Deterministic.
import { Rng } from './rng.ts';
import type { CoreStats } from './stats.ts';
import type { PadelFormat } from './settings.ts';
import type { Side } from './soccer.ts';

export const PADEL_ENGINE = 1;
export type PadelRole = 'right' | 'left';
export interface PadelPlayer { id: string; role: PadelRole; stats: CoreStats }
export type How = 'winner' | 'smash' | 'volley' | 'error';
export interface PadelScore { sets: [number, number]; games: [number, number]; points: [number, number] }
export interface PadelMoment {
  t: number; d: number; kind: 'start' | 'point' | 'game' | 'set' | 'end';
  set?: number; game?: number; serve?: string; side?: Side; how?: How; by?: string; shots?: number;
  tiebreak?: boolean; golden?: boolean; highlight?: boolean; score: PadelScore;
}
export interface PadelOutcome { timeline: PadelMoment[]; score: [number, number]; sets: Array<[number, number]>; duration: number }

const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
const r1 = (x: number): number => Math.round(x * 10) / 10;
/** How long a point plays on screen (spec/docs/matches.md). */
export const pointSeconds = (shots: number, highlight: boolean): number => r1(highlight ? Math.min(12, 1.5 + 0.8 * shots) : 1 + 0.5 * shots);
export const START_SECONDS = 3, GAME_SECONDS = 1.5, SET_SECONDS = 4;
/** Who serves game g (from 0) of the match: home right, away right, home left, away left, … */
export function serverOf(home: PadelPlayer[], away: PadelPlayer[], g: number): PadelPlayer {
  const i = g % 4;
  return [home[0], away[0], home[1], away[1]][i];
}
/** Order a pair as [right, left]. */
export const ordered = (pair: PadelPlayer[]): PadelPlayer[] => [pair.find((p) => p.role === 'right') || pair[0], pair.find((p) => p.role === 'left') || pair[1]];

export function simulatePadel(input: { home: PadelPlayer[]; away: PadelPlayer[]; seed: number; format: PadelFormat }): PadelOutcome {
  const rng = new Rng(input.seed), F = input.format;
  const home = ordered(input.home), away = ordered(input.away);
  const sideOf = (p: PadelPlayer): Side => (home.includes(p) ? 'home' : 'away');
  const pair = (s: Side): PadelPlayer[] => (s === 'home' ? home : away);
  const idx = (s: Side): 0 | 1 => (s === 'home' ? 0 : 1);
  const rating = (p: PadelPlayer): number => 0.3 * p.stats.speed + 0.25 * p.stats.power + 0.2 * p.stats.stamina + 0.25 * p.stats.form;
  const mean = (s: Side, f: (p: PadelPlayer) => number): number => (f(pair(s)[0]) + f(pair(s)[1])) / 2;
  const edge = (mean('home', rating) - mean('away', rating)) * 0.0022;
  const need = Math.floor(F.sets / 2) + 1;

  const timeline: PadelMoment[] = [];
  const sets: [number, number] = [0, 0], games: [number, number] = [0, 0], points: [number, number] = [0, 0];
  const done: Array<[number, number]> = [];
  const snap = (): PadelScore => ({ sets: [sets[0], sets[1]], games: [games[0], games[1]], points: [points[0], points[1]] });
  let t = 0, gameNo = 0, setNo = 1, gameInSet = 1;
  const push = (m: Omit<PadelMoment, 't'>): void => { timeline.push({ t: r1(t), ...m }); t = r1(t + m.d); };
  push({ d: START_SECONDS, kind: 'start', score: snap() });

  /** Would the side win the game with the next point? */
  const winsGame = (s: Side, tb: boolean): boolean => {
    const me = points[idx(s)] + 1, them = points[1 - idx(s)];
    if (tb) return me >= 7 && me - them >= 2;
    if (F.golden_point && me === 4 && them === 3) return true;
    return me >= 4 && me - them >= 2;
  };
  /** Would the side win the set with the game? */
  const winsSet = (s: Side, tb: boolean): boolean => {
    if (tb) return true;
    const me = games[idx(s)] + 1, them = games[1 - idx(s)];
    return me >= F.games && me - them >= 2;
  };

  while (sets[0] < need && sets[1] < need) {
    const tb = games[0] === F.tiebreak_at && games[1] === F.tiebreak_at;
    const first = serverOf(home, away, gameNo);
    let n = 0;
    for (;;) {
      // the tie-break: the serve changes after the first point, then every two points
      const server = tb ? serverOf(home, away, gameNo + Math.floor((n + 1) / 2)) : first;
      const sv = sideOf(server), rc: Side = sv === 'home' ? 'away' : 'home';
      const golden = !tb && F.golden_point && points[0] === 3 && points[1] === 3;
      // a key point: the receivers can break, or either side can take the set (or the match) with it
      const highlightKey = winsGame(rc, tb) || golden || winsGame(sv, tb) && winsSet(sv, tb);
      const pHome = clamp(0.5 + (sv === 'home' ? 0.06 : -0.06) + edge, 0.15, 0.85);
      const won: Side = rng.chance(pHome) ? 'home' : 'away';
      const lost: Side = won === 'home' ? 'away' : 'home';
      let how: How, by: PadelPlayer, shots: number;
      if (lost === sv && rng.chance(0.025)) { how = 'error'; by = server; shots = 1; }   // a double fault
      else {
        const W = (f: (p: PadelPlayer) => number): number => mean(won, f), L = (f: (p: PadelPlayer) => number): number => mean(lost, f);
        const kinds: Array<[How, number]> = [
          ['error', 0.4 * (1.25 - L((p) => p.stats.form) / 200)],
          ['smash', 0.17 * (0.5 + W((p) => p.stats.power) / 100)],
          ['volley', 0.2 * (0.5 + W((p) => p.stats.speed) / 100)],
          ['winner', 0.23 * (0.5 + W((p) => p.stats.form) / 100)],
        ];
        how = rng.weighted(kinds, (k) => k[1])[0];
        if (how === 'error') by = rng.weighted(pair(lost), (p) => 110 - p.stats.form);
        else if (how === 'smash') by = rng.weighted(pair(won), (p) => p.stats.power * (p.role === 'left' ? 1.3 : 1));
        else if (how === 'volley') by = rng.weighted(pair(won), (p) => p.stats.speed);
        else by = rng.weighted(pair(won), (p) => p.stats.form);
        const stamina = (mean('home', (p) => p.stats.stamina) + mean('away', (p) => p.stats.stamina)) / 2;
        const base = how === 'error' ? 4.2 : how === 'smash' ? 6 : how === 'volley' ? 5.2 : 4.8;
        shots = Math.round(clamp(rng.bell(base + (stamina - 50) / 30, 1.6), 2, 18));
      }
      const highlight = highlightKey || shots >= 10;
      points[idx(won)]++;
      n++;
      const gameOver = tb ? points[idx(won)] >= 7 && points[idx(won)] - points[idx(lost)] >= 2
        : (F.golden_point && points[idx(won)] === 4 && points[idx(lost)] === 3) || (points[idx(won)] >= 4 && points[idx(won)] - points[idx(lost)] >= 2);
      push({
        d: pointSeconds(shots, highlight), kind: 'point', set: setNo, game: gameInSet, serve: server.id, side: won, how, by: by.id, shots,
        ...(tb ? { tiebreak: true } : {}), ...(golden ? { golden: true } : {}), ...(highlight ? { highlight: true } : {}), score: snap(),
      });
      if (!gameOver) continue;
      points[0] = 0; points[1] = 0;
      games[idx(won)]++;
      push({ d: GAME_SECONDS, kind: 'game', set: setNo, game: gameInSet, side: won, score: snap() });
      gameNo++; gameInSet++;
      const setOver = tb || (games[idx(won)] >= F.games && games[idx(won)] - games[idx(lost)] >= 2);
      if (setOver) {
        sets[idx(won)]++;
        done.push([games[0], games[1]]);
        push({ d: SET_SECONDS, kind: 'set', set: setNo, side: won, score: snap() });
        if (sets[idx(won)] >= need) push({ d: 0, kind: 'end', side: won, score: snap() });
        else { games[0] = 0; games[1] = 0; setNo++; gameInSet = 1; }
      }
      break;
    }
  }
  return { timeline, score: [sets[0], sets[1]], sets: done, duration: r1(t) };
}
