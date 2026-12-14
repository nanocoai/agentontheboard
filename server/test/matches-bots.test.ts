// How good a match's bots are (spec/docs/matches.md, "Teams and bots"): as good as the people who play in it. New and
// active people have the same odds against them, alone or ten in a club, and people above a level's own number keep
// what they earned. The odds come from many made-up clubs with fixed seeds, so they are the same in every run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hash32 } from '../src/matches/rng.ts';
import { matchSettings, type Level, type MatchSettings } from '../src/matches/settings.ts';
import { botsOf, botStats, LEVEL_BASE } from '../src/matches/bots.ts';
import { planTeams, sidesOf } from '../src/matches/teams.ts';
import { simulateSoccer } from '../src/matches/soccer.ts';
import { simulatePadel } from '../src/matches/padel.ts';
import type { MatchSide } from '../src/matches/store.ts';
import type { OfficeConfig } from '../src/config.ts';

type Sport = 'soccer' | 'padel';
const LEVELS: Level[] = ['easy', 'normal', 'hard'];
const st = (o: number) => ({ stamina: o, speed: o, power: o, form: o, overall: o });
const rules = (sport: Sport, level: Level): MatchSettings =>
  matchSettings({ office: {}, world: { theme: sport, bots: { fill_to: sport === 'soccer' ? 5 : 2, level } } } as unknown as OfficeConfig)!;

/** The two sides of a match in a club whose people have these `overall`s: the world's match or, at a level, the
 *  first one's practice. played: how many matches each one played lately. */
function sides(world: string, s: MatchSettings, overalls: number[], practice?: Level, played: number[] = []): { home: MatchSide; away: MatchSide } {
  const id = (i: number): string => 'p' + String(i).padStart(2, '0'), of = new Map(overalls.map((o, i) => [id(i), st(o)]));
  const plan = planTeams(s, world, [...of].map(([p, stats]) => ({ id: p, stats })), {}, {});
  return sidesOf(s, world, plan, (p) => of.get(p)!, new Map(played.map((n, i) => [id(i), n])), practice && { by: id(0), level: practice })!;
}
const people = (x: MatchSide) => x.players.filter((p) => !p.bot);
const bots = (x: MatchSide) => x.players.filter((p) => p.bot);
const mean = (x: number[]): number => x.reduce((a, b) => a + b, 0) / x.length;
const overall = (p: { stats: { overall: number } }): number => p.stats.overall;

/** Out of 100 matches of such clubs (n in all, five in each made-up club): won and lost by the side with the people
 *  (two sides of people: the home side), and those with 0 or 1 goal. */
function odds(sport: Sport, level: Level, clubs: number[][], practice: boolean, n = 600): { win: number; lose: number; dull: number } {
  const s = rules(sport, practice ? 'normal' : level);
  let win = 0, lose = 0, dull = 0;
  for (let w = 0; w < n / 5; w++) {
    const { home, away } = sides(`club-${w}`, s, clubs[w % clubs.length], practice ? level : undefined);
    for (let i = 0; i < 5; i++) {
      const x = { home: home.players, away: away.players, seed: (5 * w + i) * 7919, format: s.padel } as never;
      const [a, b] = (sport === 'soccer' ? simulateSoccer(x) : simulatePadel(x)).score;
      if (a > b) win++; else if (a < b) lose++;
      if (a + b < 2) dull++;
    }
  }
  return { win: (100 * win) / n, lose: (100 * lose) / n, dull: (100 * dull) / n };
}
const club = (n: number, o: number): number[] => Array.from({ length: n }, () => o);

test('the bots play at the people\'s level: new and active people have the same odds, in a club of any size', () => {
  const check = (what: string, level: Level, x: { win: number; lose: number; dull: number }): void => {
    const said = `${what}, ${level}: ${x.win.toFixed(1)} % won, ${x.lose.toFixed(1)} % lost, ${x.dull.toFixed(1)} % with 0 or 1 goal`;
    if (level === 'easy') assert.ok(x.win >= 45, said);
    if (level === 'normal') assert.ok(Math.abs(x.win - x.lose) <= 10, said);
    if (level === 'hard') assert.ok(x.win >= 15 && x.win <= 30, said);
    assert.ok(x.dull <= 20, said);
  };
  for (const level of LEVELS) {
    for (const o of [15, 30, 50]) {
      check(`people at ${o}, the club's match`, level, odds('soccer', level, [1, 2, 4, 5].map((n) => club(n, o)), false));
      check(`people at ${o}, practice`, level, odds('soccer', level, [1, 2, 4, 8, 10].map((n) => club(n, o)), true));
    }
    for (const n of [1, 5]) check(`a club of ${n}`, level, odds('soccer', level, [15, 30].map((o) => club(n, o)), false));
  }
  // two teams of people with bots in the free places (one team has a bot more, or both have a bot in goal): even, and no
  // duller, also where the level's own number is far above the people's (hard: 68)
  for (const n of [7, 8]) check(`the two teams of a club of ${n}`, 'normal', odds('soccer', 'hard', [15, 30].map((o) => club(n, o)), false));
});

test('padel: the same rule, and no draws', () => {
  for (const o of [15, 30]) for (const practice of [false, true]) {
    const won = (level: Level): number => odds('padel', level, [club(1, o)], practice, 500).win;
    const [easy, normal, hard] = LEVELS.map(won), said = `people at ${o}${practice ? ', practice' : ''}: ${[easy, normal, hard].join(', ')} % won`;
    assert.ok(easy >= 52 && Math.abs(normal - 50) <= 6 && hard >= 30 && hard <= 42, said);
  }
});

test('the teams are split with the bots that then play', () => {
  // clubs of 7 and 9 people between 15 and 50: one team has a free place more. The bot in it counts as it plays, not as
  // the level's own number (hard: 68), so the weaker people do not all go to its team
  const s = rules('soccer', 'hard'), gaps: number[] = [];
  for (let w = 0; w < 60; w++) {
    const { home, away } = sides(`club-${w}`, s, Array.from({ length: w % 2 ? 7 : 9 }, (_, i) => 15 + (hash32(`${w}:${i}`) % 36)));
    assert.equal(home.players.length + away.players.length, 10);
    gaps.push(Math.abs(5 * mean(home.players.map(overall)) - 5 * mean(away.players.map(overall))));
  }
  assert.ok(mean(gaps) <= 6 && Math.max(...gaps) <= 20, `the sums of the two line-ups are ${mean(gaps).toFixed(1)} apart, at most ${Math.max(...gaps)}`);
});

test('people above the level\'s own number keep what they earned: the bots stay at it', () => {
  for (const level of LEVELS) for (const practice of [undefined, level]) {
    const { home, away } = sides('fc', rules('soccer', level), club(4, LEVEL_BASE[level] + 12), practice);
    const own = [...botsOf('fc', 'a', 1, level), ...botsOf('fc', practice ? 'bots' : 'b', 5, level)];
    assert.deepEqual([...bots(home), ...bots(away)].map((b) => [b.id, b.stats]).sort(), own.map((b) => [b.id, b.stats]).sort());
  }
  const x = odds('soccer', 'normal', [club(4, 70)], false, 500);
  assert.ok(x.win >= 65, `four people at 70 against normal bots: ${x.win} % won`);
});

test('the people who play count: not those on the bench, and in a practice only the player\'s own team', () => {
  // fixed teams: seven at home, of whom the two at 90 played most lately and sit on the bench, against two or five
  const s: MatchSettings = { ...rules('soccer', 'normal'), mode: 'split' };
  const match = (away: number[], practice?: Level): { home: MatchSide; away: MatchSide } => {
    const all = [90, 90, ...club(5, 20), ...away].map((o, i) => ({ id: 'q' + i, stats: st(o) }));
    const plan = planTeams(s, 'fc', all, {}, Object.fromEntries(all.map((x, i) => [x.id, i < 7 ? 'home' : 'away'])));
    return sidesOf(s, 'fc', plan, (id) => all.find((x) => x.id === id)!.stats, new Map([['q0', 3], ['q1', 3]]), practice && { by: 'q2', level: practice })!;
  };
  const at = (x: MatchSide, base: number): void => assert.deepEqual(bots(x).map((b) => b.stats), bots(x).map((b) => botStats('fc', b.id, base)));
  const m = match([34, 34]);
  assert.deepEqual([m.home.bench, people(m.away).length, bots(m.away).length], [['q0', 'q1'], 2, 3]);
  at(m.away, 24);   // the mean of five at 20 and two at 34
  const p = match(club(5, 60), 'hard');
  assert.deepEqual([people(p.home).length, p.home.bench, p.away.team, p.away.bots_only, bots(p.away).length], [5, ['q0', 'q1'], 'bots', true, 5]);
  at(p.away, 30);   // hard: 10 above the five at 20 who play
});

test('a club keeps its bots: the same names and characters, with stats that follow the people', () => {
  const of = (o: number) => { const { home, away } = sides('fc', rules('soccer', 'normal'), club(3, o)); return [...bots(home), ...bots(away)].sort((a, b) => (a.id < b.id ? -1 : 1)); };
  const before = of(15), later = of(40);
  assert.deepEqual(before.map((b) => [b.id, b.name, b.cast]), later.map((b) => [b.id, b.name, b.cast]));
  assert.ok(before.every((b, i) => overall(b) < overall(later[i])));
  for (const b of before) for (const v of Object.values(b.stats)) assert.ok(Math.abs(v - 15) <= 4, 'among new people no bot is twice as good as another');
});
