// The words of a match that is on (src/matches/live.ts), for a page: the score so far and the clock at the server's
// time. The app has the same for its match card (client/app/worlds/live_score.gd), and its own test says what it reads
// at which second: those matches and those lines are read from there, so the two cannot say different things.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { liveScore, liveSteps, lineAt, result } from '../src/matches/live.ts';
import { simulateSoccer, type SoccerRole } from '../src/matches/soccer.ts';
import { simulatePadel, type PadelRole } from '../src/matches/padel.ts';
import type { MatchRow } from '../src/matches/store.ts';

const gd = readFileSync(new URL('../../client/tests/test_match_card.gd', import.meta.url), 'utf8');
/** A list of the app's test, as GDScript writes it: `_score(sets, games, points)` is a score, and the last comma stays. */
const list = (text: string): any => JSON.parse(text.replace(/_score\((\[[^\]]*\]), (\[[^\]]*\]), (\[[^\]]*\])\)/g, '{"sets":$1,"games":$2,"points":$3}').replace(/,\s*\]$/, ']'));
const body = (name: string): string => { const at = gd.indexOf(`func ${name}(`); assert.ok(at > 0, name); return gd.slice(at, gd.indexOf('\n\n\n', at)); };
const match = (sport: 'soccer' | 'padel', timeline: unknown[], over: Partial<MatchRow> = {}): MatchRow => ({ sport, timeline, format: {}, score: null, sets: null, ...over }) as MatchRow;
/** The match of `func` in the app's test, and what its card says then: [seconds, [score, clock, over, next], when]. */
function theApps(sport: 'soccer' | 'padel', func: string, says: string): { m: MatchRow; rows: Array<[number, [string, string, boolean, number], string]> } {
  const made = body(func), said = body(says), part = (text: string, from: string, to: string): string => text.slice(text.indexOf(from), text.indexOf(to) + to.trimEnd().length);
  return { m: match(sport, list(part(made, '[\n', '\n\t]'))), rows: list(part(said, '[[', ']]')) };
}

test('the score so far and the clock are the app\'s, at each second that its own test looks at', () => {
  for (const [sport, func, says] of [['soccer', '_soccer', '_soccer_score'], ['padel', '_padel', '_padel_score']] as const) {
    const { m, rows } = theApps(sport, func, says);
    assert.ok(m.timeline.length >= 7 && rows.length >= 9, `${sport}: the app's match and its lines`);
    for (const [t, want, when] of rows) {
      const s = liveScore(m, t);
      assert.deepEqual([s.score, s.clock, s.over, Math.round(s.next * 100) / 100], want, `${sport}, ${when}`);
    }
  }
});

const STATS = { stamina: 40, speed: 40, power: 40, form: 40, overall: 40 }, ROLES: SoccerRole[] = ['gk', 'def', 'def', 'mid', 'fwd'];
const five = (team: string) => ROLES.map((role, i) => ({ id: `${team}${i}`, role, stats: STATS }));
const pairOf = (team: string) => (['right', 'left'] as PadelRole[]).map((role) => ({ id: team + role, role, stats: STATS }));

test('a soccer match from its start to its end: no goal before its moment, each minute in its turn, and the last words are the result', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const out = simulateSoccer({ home: five('a'), away: five('b'), seed }), m = match('soccer', out.timeline, { score: out.score });
    const goals = out.timeline.filter((x) => x.kind === 'goal'), steps = liveSteps(m, 0);
    assert.equal(steps[0][1], "0 – 0 · 0'");
    assert.deepEqual(steps.at(-1), [out.timeline.at(-1)!.t, result(m)]);
    assert.equal(result(m), `${goals.filter((x) => x.side === 'home').length} – ${goals.filter((x) => x.side === 'away').length}`);
    let was: [number, string] = [-1, ''], minute = 0;
    for (const [at, says] of steps) {
      assert.ok(at > was[0] && says !== was[1], `seed ${seed}: ${at} s, ${says}`);
      const so = goals.filter((x) => x.t <= at).at(-1)?.score ?? [0, 0];
      assert.ok(says.startsWith(`${so[0]} – ${so[1]}`), `seed ${seed}: at ${at} s the page says ${says}, the goals are ${so}`);
      const now = /· (\d+)'$/.exec(says);
      if (now) { assert.ok(+now[1] >= minute, 'the clock runs on'); minute = +now[1]; }
      was = [at, says];
    }
    // a page that is opened later starts with what is true then, and goes on the same
    const late = liveSteps(m, 100);
    assert.deepEqual(late.slice(1), steps.filter(([at]) => at > 100));
    assert.equal(late[0][0], 100);
    assert.equal(steps.filter(([, says]) => says.endsWith('Half time')).length, 1);
  }
});

test('a padel match: a point counts once its rally is over, a game at its moment, and the last words are the result', () => {
  for (const [seed, sets, golden_point] of [[1, 1, true], [2, 1, false], [3, 3, true], [4, 3, false], [5, 3, true]] as const) {
    const format = { sets, games: 6, tiebreak_at: 6, golden_point }, out = simulatePadel({ home: pairOf('a'), away: pairOf('b'), seed, format });
    const m = match('padel', out.timeline, { format, score: out.score, sets: out.sets }), steps = liveSteps(m, 0);
    assert.equal(steps[0][1], '0 – 0 · 0–0');
    assert.deepEqual(steps.at(-1), [out.timeline.at(-1)!.t, result(m)]);
    for (const x of out.timeline.filter((x) => x.kind === 'point')) {
      const before = liveScore(m, x.t), after = liveScore(m, x.t + x.d - 0.01);
      assert.ok(before.next > 0 && before.next < x.d, 'the rally, then the cheer');
      assert.notEqual(before.clock, after.clock, `seed ${seed}: the point at ${x.t} s`);
      assert.equal(liveScore(m, x.t + before.next - 0.01).clock, before.clock, 'not before its rally is over');
    }
    for (const x of out.timeline.filter((x) => x.kind === 'game')) assert.ok(liveScore(m, x.t).score.endsWith(`${x.score.games[0]} – ${x.score.games[1]}`));
  }
});

test('a line of the commentary shows when its moment can be seen: a shot\'s where the ball goes, a padel point\'s after its rally', () => {
  const soccer = match('soccer', simulateSoccer({ home: five('a'), away: five('b'), seed: 7 }).timeline), T = soccer.timeline as Array<{ t: number; kind: string }>;
  for (const [i, x] of T.entries()) assert.equal(lineAt(soccer, i), x.kind === 'shot' ? T[i + 1].t : x.t, x.kind);
  const padel = match('padel', list(`[${JSON.stringify({ t: 0, d: 3, kind: 'start' })}, ${JSON.stringify({ t: 3, d: 4, kind: 'point', shots: 6 })}]`));
  assert.deepEqual([lineAt(padel, 0), lineAt(padel, 1), lineAt(padel, 9)], [0, 6.5, Infinity]);
});
