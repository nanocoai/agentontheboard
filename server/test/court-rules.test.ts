// The server plays a live game by the page's own rules: its copies (src/court/rules) are the page's files, letter for letter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import type { Rules } from '../src/court/room.ts';
import { version } from '../src/court/rules/line.js';
import { rules as padel } from '../src/court/rules/padel.js';
import { rules as soccer } from '../src/court/rules/soccer.js';

const here = new URL('../src/court/rules/', import.meta.url), page = new URL('../../web/clubs/public/play/', import.meta.url);

test('the rules on the server are the rules of the page', () => {
  const files = readdirSync(here).filter((f) => f.endsWith('.js'));
  assert.deepEqual(files, ['line.js', 'padel.js', 'soccer.js']);
  for (const f of files) {
    assert.ok(existsSync(new URL(f.replace('.js', '.d.ts'), here)), `${f} has no types`);
    assert.ok(readFileSync(new URL(f, here), 'utf8') === readFileSync(new URL(f, page), 'utf8'), `${f} is another one than web/clubs/public/play/${f}: run node web/clubs/tools/server-rules.mjs`);
  }
});

test('they need nothing else, so they run anywhere', () => {
  for (const f of ['line.js', 'padel.js', 'soccer.js']) assert.doesNotMatch(readFileSync(new URL(f, here), 'utf8'), /^\s*import\b|\bimport\(|\brequire\(|\bDate\b|\bperformance\b|Math\.random|\bdocument\b|\bwindow\b/m, f);
  for (const r of [padel, soccer]) assert.match(version(r), new RegExp(`^${r.VERSION}\\.\\d+$`));
});

test('many games in one process: each goes just as it does alone', async () => {
  // The soccer rules write a step's distances and plans down in tables that all games share. A server plays the games of
  // its rooms in turn, and one process of a host those of many clubs: nothing of one game may show in another
  const STEPS = 1500, SEEDS = [3, 71, 505];
  const chance = (a: number, b: number, c: number): number => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32; };
  for (const name of ['padel', 'soccer']) {
    const load = async (copy: string): Promise<Rules> => ((await import(`../src/court/rules/${name}.js${copy}`)) as { rules: Rules }).rules;
    /** Hands that a game's seed decides: some seats are people's, who run, hit and jump about. */
    const hands = (r: Rules, seed: number, t: number) => r.sides.map((_, i) => (chance(seed, i, 1) < 0.4 ? r.clean({
      x: chance(seed, i, t >> 4) * 2 - 1, y: chance(seed, i + 9, t >> 4) * 2 - 1, hit: chance(seed, i, t >> 3) > 0.8, kick: chance(seed, i, t >> 3) > 0.8, jump: chance(seed, i, t >> 5) > 0.9, dash: chance(seed, i, t >> 6) > 0.9, power: chance(seed, i, t >> 6) > 0.8,
    }) : null));
    const begin = (r: Rules, seed: number) => r.fresh(seed, { level: ['easy', 'normal', 'hard'][seed % 3], able: r.sides.map((_, i) => (i % 3 ? null : { stamina: 40, speed: 20 + (seed % 60), power: 70, form: 90 })) });
    const step = (r: Rules, g: ReturnType<Rules['fresh']>, seed: number, t: number): string => { r.step(g, hands(r, seed, t)); g.events.length = 0; return t % 40 ? '' : JSON.stringify(r.save(g)); };
    const alone = await Promise.all(SEEDS.map(async (seed) => { const own = await load(`?alone=${seed}`), g = begin(own, seed); return Array.from({ length: STEPS }, (_, i) => step(own, g, seed, i + 1)); }));
    const all = await load(''), games = SEEDS.map((seed) => begin(all, seed));
    for (let t = 1; t <= STEPS; t++) for (const [i, g] of games.entries()) assert.equal(step(all, g, SEEDS[i], t), alone[i][t - 1], `${name}, seed ${SEEDS[i]}: another game at step ${t}`);
  }
});
