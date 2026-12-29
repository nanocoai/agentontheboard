// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/rules.test.mjs : is a game the same everywhere? The same start and the same hands must give the
// same game, saving in the middle must not change it, strange hands must not break it, one step must be quick.
import test from 'node:test'
import assert from 'node:assert/strict'
const LONG = +(process.env.TICKS ?? 5400), text = (rules, g) => JSON.stringify(rules.save(g))
const dice = seed => () => { let t = seed += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const hold = (rules, rnd, old) => { if (old && rnd() < 0.94) return old; const h = {}, probe = rules.clean({}); for (const k in probe) h[k] = typeof probe[k] === 'boolean' ? rnd() < 0.3 : rnd() * 2 - 1; return rules.clean(h) }
const play = (rules, n, { people = rules.seats, cut = -1, seed = 7, setup } = {}) => {
  let g = rules.fresh(seed, setup); const rnd = dice(3), hands = Array(rules.seats).fill(null), kinds = []
  for (let t = 0; t < n; t++) { for (let i = 0; i < people; i++) hands[i] = hold(rules, rnd, hands[i]); rules.step(g, hands); for (const e of g.events) kinds.push(e.type); g.events.length = 0; if (t === cut) { const s = JSON.parse(text(rules, g)); g = rules.fresh(99, setup); rules.load(g, s) } }
  return { g, kinds }
}
for (const sport of ['padel', 'soccer']) {
  const { rules, VERSION } = await import(`../public/play/${sport}.js`), able = Array.from({ length: rules.seats }, (_, i) => i % 3 ? { stamina: 20 + i * 9, speed: 90 - i * 7, power: 10 + i * 11, form: 50 } : null)
  test(`${sport}: the same start and the same hands give the same game, also after saving in the middle`, () => {
    assert.equal(rules.VERSION, VERSION); assert.ok(VERSION.startsWith(sport + '-'))
    for (const people of [0, 1, rules.seats]) for (const setup of [undefined, { able, level: 'hard' }]) { const a = play(rules, LONG, { people, setup }), b = play(rules, LONG, { people, setup, cut: LONG >> 1 }); assert.equal(text(rules, a.g), text(rules, b.g), `${people} people`); assert.equal(a.kinds.join(), b.kinds.join()); assert.ok(rules.bodies(a.g).every(p => [p.x, p.y, p.z].every(Number.isFinite))) }
  })
  test(`${sport}: robots play it to an end, and the end says who won`, () => { const g = rules.fresh(5), h = Array(rules.seats).fill(null); let r = null, t = 0; for (; t < 60 * 60 * 12 && !r; t++) { rules.step(g, h); g.events.length = 0; r = rules.result(g) } assert.ok(r, 'no end in twelve minutes'); assert.ok([-1, 0, 1].includes(r.side)); assert.equal(r.score.length, 2); if (r.side >= 0) assert.ok(r.score[r.side] >= r.score[1 - r.side]) })
  test(`${sport}: whatever comes over the line, only numbers from -1 to 1 and yes or no are left of it`, () => { for (const junk of [null, undefined, 5, 'x', [], { x: NaN, y: Infinity, a: 'yes', hit: 'yes' }, { x: 1e9, y: -1e9 }, JSON.parse('{"__proto__":{"x":1}}')]) for (const [k, v] of Object.entries(rules.clean(junk))) assert.ok(typeof v === 'boolean' || Number.isFinite(v) && Math.abs(v) <= 1, `${k} = ${v}`) })
  test(`${sport}: small and quick enough to be sent and played again`, () => { const g = rules.fresh(1), h = Array(rules.seats).fill(null); for (let i = 0; i < 1500; i++) { rules.step(g, h); g.events.length = 0 } assert.ok(text(rules, g).length < 7000, `${text(rules, g).length} letters`);
    // the best of 30 pieces says what the rules cost, and not how busy this computer is
    let one = Infinity; for (let k = 0; k < 30; k++) { const t = performance.now(); for (let i = 0; i < 100; i++) { rules.step(g, h); g.events.length = 0 } one = Math.min(one, (performance.now() - t) / 100) } assert.ok(one < 0.4, `${one.toFixed(3)} ms for a step`) })
}
