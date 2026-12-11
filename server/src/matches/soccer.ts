// The soccer engine (spec/docs/matches.md): two line-ups with their stats and a seed → a timeline of key moments
// (kickoff, pass, dribble, tackle, shot, save, goal, half time, the end) on a 0 to 1 pitch, and the score. Each moment
// has its watch time; two halves of 45 match minutes play in about 3.5 minutes. Deterministic: the same line-ups and
// seed give the same timeline. The stronger side wins more often, not always.
import { Rng } from './rng.ts';
import type { CoreStats } from './stats.ts';

export const SOCCER_ENGINE = 1;
export type SoccerRole = 'gk' | 'def' | 'mid' | 'fwd';
export interface SoccerPlayer { id: string; role: SoccerRole; stats: CoreStats }
export type Side = 'home' | 'away';
export type Pt = [number, number];
export interface SoccerMoment {
  t: number; minute: number;
  kind: 'kickoff' | 'pass' | 'dribble' | 'tackle' | 'shot' | 'save' | 'goal' | 'half_time' | 'end';
  side?: Side; by?: string; to?: string; from?: string; past?: string; assist?: string;
  at?: Pt; end?: Pt; result?: 'goal' | 'save' | 'wide'; score?: [number, number];
}
export interface SoccerOutcome { timeline: SoccerMoment[]; score: [number, number]; duration: number }

/** Watch seconds a half plays for, and the break between the halves. */
export const HALF_SECONDS = 96, BREAK_SECONDS = 8;
/** The goal mouth across the pitch. */
export const GOAL_LOW = 0.44, GOAL_HIGH = 0.56;

const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
const r3 = (x: number): number => Math.round(x * 1000) / 1000;
const r1 = (x: number): number => Math.round(x * 10) / 10;
const ZONE: Record<SoccerRole, number> = { gk: 0.05, def: 0.3, mid: 0.52, fwd: 0.74 };
// who a pass goes to, by where the ball is (own third, middle, last third) and the receiver's role
const PASS_TO: Record<SoccerRole, [number, number, number]> = { gk: [0.15, 0, 0], def: [1, 0.55, 0.25], mid: [1.2, 1.2, 0.9], fwd: [0.35, 1, 1.3] };

interface P extends SoccerPlayer { side: Side }

export function simulateSoccer(input: { home: SoccerPlayer[]; away: SoccerPlayer[]; seed: number }): SoccerOutcome {
  const rng = new Rng(input.seed);
  const sides: Record<Side, P[]> = { home: input.home.map((p) => ({ ...p, side: 'home' })), away: input.away.map((p) => ({ ...p, side: 'away' })) };
  const other = (s: Side): Side => (s === 'home' ? 'away' : 'home');
  const keeper = (s: Side): P => sides[s].find((p) => p.role === 'gk') || sides[s][0];
  const outfield = (s: Side): P[] => { const o = sides[s].filter((p) => p.role !== 'gk'); return o.length ? o : sides[s]; };
  const timeline: SoccerMoment[] = [];
  const score: [number, number] = [0, 0];
  let t = 0, half = 1, halfStart = 0;
  const minute = (): number => (half - 1) * 45 + Math.min(45, Math.floor((45 * (t - halfStart)) / HALF_SECONDS));
  // tired late in the match: a player with low stamina loses up to 14 % of their play by the 90th minute
  const fit = (p: P): number => 1 - (1 - p.stats.stamina / 100) * 0.14 * (minute() / 90);
  const att = (p: P): number => (0.45 * p.stats.power + 0.35 * p.stats.speed + 0.2 * p.stats.form) * fit(p);
  const def = (p: P): number => (0.4 * p.stats.speed + 0.35 * p.stats.stamina + 0.25 * p.stats.form) * fit(p);
  const pas = (p: P): number => (0.4 * p.stats.form + 0.3 * p.stats.stamina + 0.3 * p.stats.speed) * fit(p);
  const gkr = (p: P): number => (0.4 * p.stats.form + 0.3 * p.stats.power + 0.3 * p.stats.stamina) * fit(p);
  const meanDef = (s: Side): number => outfield(s).reduce((n, p) => n + def(p), 0) / outfield(s).length;
  /** The opponent who wins the ball at u (in the attacking side's frame): a good defender whose zone is near it. */
  const near = (opp: Side, at: number): P => rng.weighted(outfield(opp), (p) => def(p) / (0.03 + (1 - at - ZONE[p.role]) ** 2));
  // the home side attacks toward x = 1 in the first half; u is the progress toward the goal a side attacks
  const toPitch = (s: Side, u: number, v: number): Pt => [r3(clamp((s === 'home') === (half === 1) ? u : 1 - u, 0, 1)), r3(clamp(v, 0, 1))];
  const push = (m: Omit<SoccerMoment, 't' | 'minute'>, dur: number): void => { timeline.push({ t: r1(t), minute: minute(), ...m }); t = r1(t + dur); };

  // the ball: who has it and where (in the attacking frame of its side)
  let side: Side = rng.chance(0.5) ? 'home' : 'away';
  const firstKick = side;
  let carrier: P = keeper(side), u = 0.5, v = 0.5;
  let lastPass: P | null = null;

  const kickoff = (s: Side): void => {
    const kickers = outfield(s), kicker = kickers.find((p) => p.role === 'fwd') || kickers[0];
    const mates = sides[s].filter((p) => p !== kicker && p.role !== 'gk');
    const to = mates.length ? rng.weighted(mates, (p) => (p.role === 'mid' ? 2 : 1)) : keeper(s);
    const u2 = rng.range(0.36, 0.46), v2 = clamp(0.5 + rng.range(-0.22, 0.22), 0.1, 0.9);
    side = s; u = 0.5; v = 0.5;
    push({ kind: 'kickoff', side: s, by: kicker.id, to: to.id, at: [0.5, 0.5], end: toPitch(s, u2, v2) }, 1.6);
    carrier = to; u = u2; v = v2; lastPass = kicker;
  };
  /** The other side wins the ball from `from` where it is. */
  const lose = (from: P, won: P, nu: number, nv: number): void => {
    side = won.side; u = clamp(1 - nu, 0.04, 0.96); v = nv;
    push({ kind: 'tackle', side: won.side, by: won.id, from: from.id, at: toPitch(won.side, u, v) }, 1.1);
    carrier = won; lastPass = null;
  };
  const keeperBall = (s: Side, nu: number): void => { side = s; carrier = keeper(s); u = nu; v = clamp(0.5 + rng.range(-0.12, 0.12), 0.3, 0.7); lastPass = null; };

  const pass = (): void => {
    const c = carrier, s = side, opp = other(s);
    const third = u < 0.35 ? 0 : u < 0.66 ? 1 : 2;
    const mates = sides[s].filter((p) => p !== c && (p.role !== 'gk' || u < 0.3));
    const to = mates.length ? rng.weighted(mates, (p) => PASS_TO[p.role][third] * rng.range(0.6, 1.4)) : keeper(s);
    const back = rng.chance(0.12);
    const adv = back ? -rng.range(0.04, 0.14) : rng.range(0.05, 0.24);
    const u2 = clamp(0.55 * (u + adv) + 0.45 * (ZONE[to.role] + 0.25 * (u - 0.5)), 0.05, 0.93);
    const v2 = clamp(v + rng.range(-0.34, 0.34), 0.06, 0.94);
    const dist = Math.sqrt((u2 - u) ** 2 + (0.6 * (v2 - v)) ** 2);
    const ok = clamp(0.86 + (pas(c) - meanDef(opp)) / 100 * 0.3 - Math.max(0, dist - 0.15) * 0.5, 0.6, 0.96);
    if (rng.chance(ok)) {
      push({ kind: 'pass', side: s, by: c.id, to: to.id, at: toPitch(s, u, v), end: toPitch(s, u2, v2) }, 0.9 + 4.5 * dist);
      carrier = to; u = u2; v = v2; lastPass = c;
      return;
    }
    // cut out on its way: the pass has no receiver, and a defender wins the ball there
    const f = rng.range(0.35, 0.75), iu = u + (u2 - u) * f, iv = v + (v2 - v) * f;
    const won = near(opp, iu);
    push({ kind: 'pass', side: s, by: c.id, at: toPitch(s, u, v), end: toPitch(s, iu, iv) }, 0.7 + 4.5 * dist * f);
    lose(c, won, iu, iv);
  };

  const dribble = (): void => {
    const c = carrier, s = side, opp = other(s);
    const d = near(opp, u);
    const ok = clamp(0.62 + ((0.5 * att(c) + 0.5 * c.stats.speed * fit(c)) - def(d)) / 100 * 0.4, 0.35, 0.85);
    if (rng.chance(ok)) {
      const u2 = clamp(u + rng.range(0.06, 0.16), 0.05, 0.93), v2 = clamp(v + rng.range(-0.14, 0.14), 0.06, 0.94);
      push({ kind: 'dribble', side: s, by: c.id, past: d.id, at: toPitch(s, u, v), end: toPitch(s, u2, v2) }, 1.3 + 7 * (u2 - u));
      u = u2; v = v2;
      return;
    }
    lose(c, d, clamp(u + rng.range(0.01, 0.04), 0.05, 0.95), v);
  };

  const shoot = (): void => {
    const c = carrier, s = side, opp = other(s), gk = keeper(opp);
    const dist = 1 - u, q = 0.55 * att(c) + 0.45 * c.stats.form * fit(c);
    const onTarget = clamp(0.7 + (q - 50) / 100 * 0.25 - (dist - 0.18) * 0.9, 0.3, 0.9);
    const goal = clamp(0.52 + (q - gkr(gk)) / 100 * 0.4 - (dist - 0.18) * 0.8, 0.15, 0.8);
    const result: 'goal' | 'save' | 'wide' = !rng.chance(onTarget) ? 'wide' : rng.chance(goal) ? 'goal' : 'save';
    const vy = result === 'wide' ? (rng.chance(0.5) ? rng.range(0.32, 0.425) : rng.range(0.575, 0.68)) : rng.range(GOAL_LOW + 0.012, GOAL_HIGH - 0.012);
    const line = toPitch(s, 1, vy);
    push({ kind: 'shot', side: s, by: c.id, at: toPitch(s, u, v), end: line, result }, 0.9);
    if (result === 'goal') {
      score[s === 'home' ? 0 : 1]++;
      const assist = lastPass && lastPass !== c && lastPass.side === s ? lastPass.id : undefined;
      push({ kind: 'goal', side: s, by: c.id, ...(assist ? { assist } : {}), at: line, score: [score[0], score[1]] }, 6);
      if (!timeUp()) kickoff(opp); else { side = opp; carrier = keeper(opp); }
      return;
    }
    if (result === 'save') {
      const at = toPitch(s, 0.985, vy);
      push({ kind: 'save', side: opp, by: gk.id, at }, 2);
      keeperBall(opp, 0.03);
      return;
    }
    t = r1(t + 1.5);   // the ball goes out; the keeper takes the goal kick
    keeperBall(opp, 0.06);
  };

  const timeUp = (): boolean => t >= halfStart + HALF_SECONDS;
  const playHalf = (kicker: Side): void => {
    kickoff(kicker);
    while (!timeUp()) {
      const c = carrier;
      if (c.role === 'gk') { pass(); continue; }
      const pShot = u < 0.58 ? 0 : u < 0.68 ? 0.14 : u < 0.78 ? 0.42 : 0.68;
      if (rng.chance(pShot + (c.role === 'fwd' && pShot ? 0.1 : 0))) { shoot(); continue; }
      const pDribble = clamp(0.18 + (c.stats.speed - 50) / 100 * 0.3 + (c.role === 'fwd' ? 0.08 : 0), 0.08, 0.42);
      if (rng.chance(pDribble)) dribble(); else pass();
    }
  };

  playHalf(firstKick);
  t = Math.max(t, r1(halfStart + HALF_SECONDS));
  timeline.push({ t: r1(t), minute: 45, kind: 'half_time', score: [score[0], score[1]] });
  t = r1(t + BREAK_SECONDS);
  half = 2; halfStart = t;
  playHalf(other(firstKick));
  t = Math.max(t, r1(halfStart + HALF_SECONDS));
  timeline.push({ t: r1(t), minute: 90, kind: 'end', score: [score[0], score[1]] });
  return { timeline, score: [score[0], score[1]], duration: r1(t) };
}
