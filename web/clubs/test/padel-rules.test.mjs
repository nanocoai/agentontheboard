// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/padel-rules.test.mjs : what people bring from real life changes a game a little and never unfairly, the
// robots have three levels, and the end names the one who hit the most winners.
import test from 'node:test'
import assert from 'node:assert/strict'
import { EDGE, FIT, Match, rules } from '../public/play/padel.js'
const all = v => ({ stamina: v, speed: v, power: v, form: v }), text = g => JSON.stringify(rules.save(g))
const dice = seed => () => { let t = seed += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296 }
// somebody who runs to the ball and swings, not always in time
const hand = (g, i, rnd, miss) => { const p = g.players[i], m = p.plan, h = {}; if (g.state === 'serve') h.hit = g.server === i && g.tick % 40 < 3; if (g.state === 'play' && p.mine && m.ball >= 0) { const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz), left = (m.t - g.u) / 240, key = m.ball * 1000 + g.balls[m.ball].hits; if (d > 0.15) { h.x = dx / d; h.z = dz / d } if (p.key !== key) { p.key = key; p.when = 0.19 + (rnd() - 0.5) * miss } h.hit = left < p.when && left > p.when - 0.06 } return rules.clean(h) }
const play = (setup, people, { ticks = 60 * 60 * 14, seed = 5, miss = 0.5 } = {}) => { const g = rules.fresh(seed, setup), rnd = dice(seed), h = [null, null, null, null]; for (let t = 0; t < ticks && !rules.result(g); t++) { for (const i of people) h[i] = hand(g, i, rnd, miss); rules.step(g, h); g.events.length = 0 } return g }

test('equal stats change nothing: two against two', () => { for (const v of [1, 40, 99]) assert.equal(text(play({ able: [all(v), all(v), all(v), all(v)] }, [0, 1, 2, 3], { ticks: 5000 })), text(play({}, [0, 1, 2, 3], { ticks: 5000 })), `everybody ${v}`) })
test('nobody ever gets more than four percent', () => {
  for (const able of [[all(99), all(1), all(1), all(1)], [all(1), null, all(99), null], [all(99), null, null, null], [all(-5), all(1e9), {}, null]]) { const g = play({ able }, [0, 1, 2, 3].filter(i => able[i]), { ticks: 900 }); for (const p of g.players) for (const k of Object.values(FIT)) assert.ok(Math.abs(p[k] - 1) <= EDGE + 1e-12, `${k} ${p[k]}`) }
  const g = play({ able: [all(99), null, all(1), null] }, [0, 2], { ticks: 900 }); for (const k of Object.values(FIT)) { assert.ok(g.players[0][k] > 1.03 && g.players[2][k] < 0.97); assert.equal(g.players[1][k], 1); assert.equal(g.players[3][k], 1) }
})
test('one person alone is never worse than without stats', () => { const g = play({ able: [all(5), null, null, null] }, [0], { ticks: 900 }); for (const k of Object.values(FIT)) assert.equal(g.players[0][k], 1); assert.ok(play({ able: [all(90), null, null, null] }, [0], { ticks: 900 }).players[0].kr > 1.03) })
test('who comes later is compared too, and saving keeps it', () => { const g = rules.fresh(3, { able: [all(80), null, null, null] }), h = [rules.clean({}), null, null, null]; for (let i = 0; i < 200; i++) rules.step(g, h); const alone = g.players[0].kr; g.able[2] = all(80); h[2] = rules.clean({}); for (let i = 0; i < 10; i++) rules.step(g, h); assert.ok(alone > 1); assert.equal(g.players[0].kr, 1); const o = rules.fresh(9); rules.load(o, JSON.parse(text(g))); assert.equal(text(o), text(g)) })
test('the better the robots, the longer they keep a ball in play', () => {
  // counted in hits, not in matches won: ten matches say nothing about a level, two hundred rallies do (about 3, 7 and 13 hits)
  const long = level => { let hits = 0, points = 0; for (let s = 1; s <= 12; s++) { const g = rules.fresh(s * 7919, { level }); for (let t = 0; t < 60 * 60 * 12 && !rules.result(g); t++) { rules.step(g, [null, null, null, null]); for (const e of g.events) if (e.type === 'point') { hits += e.hits; points++ } g.events.length = 0 } } return hits / points }
  const [a, b, c] = ['easy', 'normal', 'hard'].map(long); assert.ok(a * 1.4 < b && b * 1.4 < c, `hits in a rally: ${a.toFixed(1)} ${b.toFixed(1)} ${c.toFixed(1)}`)
})
test('the end names whoever hit the most winners', () => { for (let s = 1; s <= 12; s++) { const g = rules.fresh(s * 31), stars = [0, 0, 0, 0], h = [null, null, null, null]; let r = null; for (let t = 0; t < 60 * 60 * 12 && !r; t++) { rules.step(g, h); for (const e of g.events) if (e.type === 'point' && ['twice', 'back', 'gone', 'sea'].includes(e.why) && e.by >= 0) stars[e.by]++; g.events.length = 0; r = rules.result(g) } assert.ok(r.best >= 0 && r.best < 4); assert.equal(stars[r.best], Math.max(...stars), `${stars} → ${r.best}`) } })
test('a new match after the cup', () => { const g = play({}, [0]); assert.ok(rules.result(g)); const h = [rules.clean({ again: true }), null, null, null]; for (let i = 0; i < 40 && rules.result(g); i++) { h[0] = rules.clean({ again: i % 2 === 0 }); rules.step(g, h) } assert.equal(rules.result(g), null); assert.deepEqual(g.score, [0, 0]); assert.equal(g.phase, 'sea'); assert.ok(g.players.every(p => p.stars === 0 && p.tired < 0.1)) })
test('every page can play a single point of its own: nothing of the whale, no great moments', () => { const g = new Match(11); g.wildHit = 1e9; g.first = 0; g.served = 5; for (let i = 0; i < 3000 && g.state !== 'point'; i++) { rules.step(g, [null, null, null, null]); g.wildHit = 1e9 } assert.equal(g.state, 'point'); assert.equal(g.came, 0) })
