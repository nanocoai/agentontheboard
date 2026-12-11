// The match engines (spec/docs/matches.md): the same seed gives the same timeline, every timeline is valid and its
// score is the result, a stronger side wins more often but not always, and a match plays in its time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rng, hash32 } from '../src/matches/rng.ts';
import { simulateSoccer, type SoccerPlayer, type SoccerRole } from '../src/matches/soccer.ts';
import { simulatePadel, type PadelPlayer } from '../src/matches/padel.ts';
import { checkSoccer, checkPadel } from '../src/matches/referee.ts';
import { botsOf, BOT_NAMES, BOT_CASTS } from '../src/matches/bots.ts';
import { DEFAULT_PADEL, type PadelFormat } from '../src/matches/settings.ts';
import type { CoreStats } from '../src/matches/stats.ts';
import { specErrors } from './helpers.ts';

const st = (o: number): CoreStats => ({ stamina: o, speed: o, power: o, form: o, overall: o });
const ROLES: Record<number, SoccerRole[]> = {
  5: ['gk', 'def', 'def', 'mid', 'fwd'],
  7: ['gk', 'def', 'def', 'mid', 'mid', 'mid', 'fwd'],
  11: ['gk', 'def', 'def', 'def', 'def', 'mid', 'mid', 'mid', 'mid', 'fwd', 'fwd'],
};
const side = (pre: string, n: number, o: number): SoccerPlayer[] => ROLES[n].map((role, i) => ({ id: `${pre}${i}`, role, stats: st(o) }));
const pair = (pre: string, o: number): PadelPlayer[] => [{ id: pre + 'r', role: 'right', stats: st(o) }, { id: pre + 'l', role: 'left', stats: st(o) }];
const ids = (x: Array<{ id: string }>): string[] => x.map((p) => p.id);

test('rng: fixed numbers for a fixed seed, on every machine', () => {
  // pinned: a change here changes every match ever played (and needs a new engine version)
  const r = new Rng(12345);
  assert.deepEqual([r.next(), r.next(), r.next()].map((x) => Math.round(x * 1e9)), [892586229, 900777566, 426083155]);
  assert.equal(hash32('world:wk_20300112T1000Z'), 500675068);
  assert.equal(Math.round(new Rng(1).next() * 1e9), 110255133);
  assert.notEqual(hash32('a'), hash32('b'));
  const w = new Rng(7);
  const picks = Array.from({ length: 2000 }, () => w.weighted(['a', 'b', 'c'], (x) => (x === 'a' ? 0 : x === 'b' ? 1 : 3)));
  assert.equal(picks.filter((x) => x === 'a').length, 0, 'a weight of 0 is never picked');
  const c = picks.filter((x) => x === 'c').length / picks.length;
  assert.ok(c > 0.7 && c < 0.8, `c is picked 3 times in 4: ${c}`);
});

test('soccer: the same line-ups and seed give the same timeline; another seed another one', () => {
  const home = side('h', 5, 55), away = side('a', 5, 50);
  const a = simulateSoccer({ home, away, seed: 42 }), b = simulateSoccer({ home, away, seed: 42 }), c = simulateSoccer({ home, away, seed: 43 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.timeline, c.timeline);
  // pinned for seed 42 (spec sample): a change here is a new engine version
  assert.deepEqual(a.score, [2, 0]);
  assert.equal(a.timeline.length, 129);
  assert.equal(a.duration, 203);
  assert.deepEqual(a.timeline[0], { t: 0, minute: 0, kind: 'kickoff', side: 'away', by: 'a4', to: 'a3', at: [0.5, 0.5], end: [0.614, 0.409] });
});

test('soccer: every timeline over many seeds is valid, its score is the result, and it plays in 3 to 4 minutes', () => {
  for (const n of [5, 7, 11]) {
    for (let seed = 1; seed <= 300; seed++) {
      const home = side('h', n, 30 + (seed % 50)), away = side('a', n, 30 + ((seed * 7) % 50));
      const o = simulateSoccer({ home, away, seed: hash32('valid:' + seed) });
      const v = checkSoccer(o.timeline, ids(home), ids(away));
      assert.deepEqual(v.errors, [], `${n} a side, seed ${seed}`);
      assert.deepEqual(v.score, o.score);
      assert.ok(o.duration >= 180 && o.duration <= 240, `${o.duration} s`);
      const goals = o.timeline.filter((m) => m.kind === 'goal');
      assert.equal(goals.filter((m) => m.side === 'home').length, o.score[0]);
      assert.deepEqual(o.timeline.at(-1)!.score, o.score);
      if (seed <= 20) for (const m of o.timeline) assert.deepEqual(specErrors('feed', m, 'soccerMoment'), []);
    }
  }
});

test('soccer: the stronger side wins more often, but not always; even sides draw sometimes', () => {
  const N = 600;
  const rate = (gap: number) => {
    let w = 0, d = 0, l = 0, goals = 0;
    for (let s = 1; s <= N; s++) {
      const o = simulateSoccer({ home: side('h', 5, 50 + gap / 2), away: side('a', 5, 50 - gap / 2), seed: hash32('fair:' + gap + ':' + s) });
      if (o.score[0] > o.score[1]) w++; else if (o.score[0] === o.score[1]) d++; else l++;
      goals += o.score[0] + o.score[1];
    }
    return { w: w / N, d: d / N, l: l / N, goals: goals / N };
  };
  const even = rate(0), ten = rate(10), big = rate(30);
  assert.ok(Math.abs(even.w - even.l) < 0.08, `even sides win about as often: ${JSON.stringify(even)}`);
  assert.ok(even.d > 0.12 && even.d < 0.35, `draws happen: ${even.d}`);
  assert.ok(even.goals > 2.5 && even.goals < 4.5, `about 3 to 4 goals a match: ${even.goals}`);
  assert.ok(ten.w > 0.52 && ten.w < 0.72 && ten.l > 0.1, `a small edge wins more, not always: ${JSON.stringify(ten)}`);
  assert.ok(big.w > 0.85 && big.l > 0 && big.l < 0.06, `a big edge wins most, still not all: ${JSON.stringify(big)}`);
});

test('padel: the same pairs and seed give the same timeline; scoring by the rules', () => {
  const a = simulatePadel({ home: pair('h', 55), away: pair('a', 50), seed: 42, format: DEFAULT_PADEL });
  assert.deepEqual(a, simulatePadel({ home: pair('h', 55), away: pair('a', 50), seed: 42, format: DEFAULT_PADEL }));
  // pinned for seed 42 (spec sample)
  assert.deepEqual(a.score, [1, 0]);
  assert.deepEqual(a.sets, [[7, 6]]);
  assert.equal(a.duration, 303.4);
  const first = a.timeline[1];
  assert.equal(first.kind, 'point');
  assert.equal(first.serve, 'hr', 'home\'s right player serves first');
  const tb = a.timeline.filter((m) => m.tiebreak);
  assert.ok(tb.length >= 7, 'the set went to a tie-break at 6-6');
  assert.ok(a.timeline.some((m) => m.golden), 'a golden point at 40-40');
});

test('padel: every timeline is valid in each format, the score is the sets won, and one set plays in about 4 minutes', () => {
  const formats: PadelFormat[] = [DEFAULT_PADEL, { sets: 3, games: 6, tiebreak_at: 6, golden_point: true }, { sets: 3, games: 4, tiebreak_at: 4, golden_point: false }];
  let total = 0, n = 0;
  for (const f of formats) {
    for (let seed = 1; seed <= 200; seed++) {
      const home = pair('h', 30 + (seed % 50)), away = pair('a', 30 + ((seed * 3) % 50));
      const o = simulatePadel({ home, away, seed: hash32('padel:' + seed), format: f });
      const v = checkPadel(o.timeline, home, away, f);
      assert.deepEqual(v.errors, [], `${JSON.stringify(f)} seed ${seed}`);
      assert.deepEqual(v.score, o.score);
      assert.deepEqual(v.sets, o.sets);
      assert.equal(Math.max(...o.score), Math.floor(f.sets / 2) + 1);
      for (const [x, y] of o.sets) assert.ok((Math.max(x, y) >= f.games && Math.abs(x - y) >= 2) || (Math.max(x, y) === f.tiebreak_at + 1 && Math.min(x, y) === f.tiebreak_at), `a set's games: ${x}-${y}`);
      if (f === DEFAULT_PADEL) { total += o.duration; n++; }
      if (seed <= 10) for (const m of o.timeline) assert.deepEqual(specErrors('feed', m, 'padelMoment'), []);
    }
  }
  const mean = total / n;
  assert.ok(mean > 180 && mean < 300, `one set: about 4 minutes on average (${mean} s)`);
});

test('padel: the stronger pair wins more often, but not always; how points end follows the stats', () => {
  const N = 500;
  let w10 = 0, w30 = 0;
  for (let s = 1; s <= N; s++) {
    if (simulatePadel({ home: pair('h', 55), away: pair('a', 45), seed: hash32('pf:' + s), format: DEFAULT_PADEL }).score[0]) w10++;
    if (simulatePadel({ home: pair('h', 65), away: pair('a', 35), seed: hash32('pf:' + s), format: DEFAULT_PADEL }).score[0]) w30++;
  }
  assert.ok(w10 / N > 0.55 && w10 / N < 0.75, `+10: ${w10 / N}`);
  assert.ok(w30 / N > 0.8 && w30 / N < 0.99, `+30: ${w30 / N}`);
  // power makes smashes: a strong smasher ends more points with one
  const smash = (power: number) => {
    let n = 0, all = 0;
    for (let s = 1; s <= 100; s++) {
      const home: PadelPlayer[] = pair('h', 50).map((p) => ({ ...p, stats: { ...p.stats, power } }));
      for (const m of simulatePadel({ home, away: pair('a', 50), seed: s, format: DEFAULT_PADEL }).timeline) if (m.kind === 'point' && m.side === 'home') { all++; if (m.how === 'smash') n++; }
    }
    return n / all;
  };
  assert.ok(smash(90) > smash(20) + 0.03, 'more power, more smashes');
});

test('bots: made-up names, the default cast, levels, the same bots for the same world', () => {
  assert.equal(new Set(BOT_NAMES).size, BOT_NAMES.length);
  const a = botsOf('fc', 'a', 6, 'normal'), b = botsOf('fc', 'b', 6, 'normal'), again = botsOf('fc', 'a', 6, 'normal');
  assert.deepEqual(a, again);
  assert.equal(new Set([...a, ...b].map((x) => x.id)).size, 12, 'the two teams\' bots differ');
  for (const x of a) {
    assert.match(x.id, /^bot:[a-z]+$/);
    assert.ok((BOT_CASTS as readonly string[]).includes(x.cast));
    assert.ok(Math.abs(x.stats.overall - 50) <= 8);
  }
  const hard = botsOf('fc', 'bots', 5, 'hard'), easy = botsOf('fc', 'bots', 5, 'easy');
  assert.ok(hard.every((x) => x.stats.overall >= 60) && easy.every((x) => x.stats.overall <= 40));
  assert.notDeepEqual(botsOf('other', 'a', 3, 'normal').map((x) => x.name), a.slice(0, 3).map((x) => x.name), 'another world, other names');
});

test('the spec\'s sample feeds of a soccer and a padel world are the engines\' own (node tools/matches-samples.ts)', async () => {
  const { samples, pretty } = await import('../tools/matches-samples.ts');
  const { sportPreset } = await import('../src/activity/sport.ts');
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const sportLevels = new Set((sportPreset().levels as { name: string }[]).map((l) => l.name));
  for (const [name, doc] of Object.entries(samples())) {
    const file = join(import.meta.dirname, '..', '..', 'spec', 'v0', 'examples', name);
    assert.equal(readFileSync(file, 'utf8'), pretty(doc) + '\n', `${name} is out of date: run node tools/matches-samples.ts`);
    assert.deepEqual(specErrors('feed', doc), []);
    // a sport world, as its server sends it (the theme picks the sport preset): no Ask why, the sport levels
    assert.ok(!(doc.viewer.can as string[]).includes('ask_why'), `${name}: a sport world's viewer cannot ask why`);
    for (const [p, s] of Object.entries(doc.scores as Record<string, { level: { name: string } }>)) {
      assert.ok(sportLevels.has(s.level.name), `${name}: ${p}'s level is a sport level (${s.level.name})`);
    }
  }
});
