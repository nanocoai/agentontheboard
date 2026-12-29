// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/soccer.test.mjs : the soccer rules by themselves. What the minutes give is small and never unfair, the
// robots' levels mean something, and the best of a round is somebody of the team that won.
import test from 'node:test'
import assert from 'node:assert/strict'
import { R, rules } from '../public/play/soccer.js'
import { Evening } from '../tools/server-line.mjs'
import { page } from './things-room.mjs'
const same = v => ({ stamina: v, speed: v, power: v, form: v }), text = g => JSON.stringify(rules.save(g)), hand = more => rules.clean({ x: 0, y: 1, ...more })
const run = (g, hands, n) => { const seen = []; for (let t = 0; t < n; t++) { rules.step(g, hands(g, t)); seen.push(...g.events); g.events.length = 0 } return seen }
const people = (...seats) => { const l = Array(8).fill(null); for (const i of seats) l[i] = hand(); return l }

test('people with the same minutes play exactly the same game as people without any', () => {
  for (const v of [1, 33.3, 50, 99]) { const a = rules.fresh(4), b = rules.fresh(4, { able: Array(8).fill(same(v)) }), h = (g, t) => people(0, 4, 5).map((q, i) => q && hand({ x: Math.sin(t / 40 + i), kick: t % 50 < 20 })); run(a, h, 2400); run(b, h, 2400); assert.equal(text(a), text(b), `all at ${v}`) }
})
test('more minutes give at most four in a hundred, and the one with the least is as fast as always', () => {
  const far = able => { const g = rules.fresh(4, { able }), most = Array(8).fill(0); g.balls[0].on = 0; run(g, () => people(1, 5), 180); for (let t = 0; t < 90; t++) { rules.step(g, people(1, 5)); for (const i of [1, 5]) { const p = g.players[i]; most[i] = Math.max(most[i], Math.hypot(p.vx, p.vy, p.vz)) } } return most }
  const plain = far(null), able = Array(8).fill(null); able[1] = same(99); able[5] = same(1); const with1 = far(able); assert.equal(with1[5], plain[5]); assert.ok(with1[1] > plain[1] * 1.03 && with1[1] <= plain[1] * 1.0401, `${with1[1]} against ${plain[1]}`)
})
test('a robot in the place of somebody who has left has no more than any robot', () => { const a = rules.fresh(8), b = rules.fresh(8, { able: Array(8).fill(null).map((_, i) => i ? same(9 + i * 11) : null) }), none = () => Array(8).fill(null); run(a, none, 1800); run(b, none, 1800); assert.equal(text(a), text(b)) })
test('hard robots win more often than easy ones, and they are only hard against people', () => {
  let won = 0; const n = 14; for (let r = 0; r < n; r++) { const g = rules.fresh(1 + r * 977, { level: ['easy', 'hard'] }); let e = null; for (let t = 0; t < 30000 && !e; t++) { rules.step(g, Array(8).fill(null)); g.events.length = 0; e = rules.result(g) } won += e?.side === 1 } assert.ok(won > n * 0.7, `${won} of ${n}`)
  const a = rules.fresh(3), b = rules.fresh(3, { level: 'hard' }), both = () => people(0, 4); run(a, both, 1500); run(b, both, 1500); assert.equal(text(a), text(b), 'people on both sides: the level means nothing')
})
test('nobody scores right after a kick-off: the first seconds belong to both teams', () => {
  for (const somebody of [false, true]) {
    let kicks = 0, soon = 0, all = 0; for (let r = 0; r < 24; r++) { const g = rules.fresh(11 + r * 977), hands = Array(8).fill(null); if (somebody) hands[0] = rules.clean({}); let from = 0; for (let t = 0; t < 15000 && g.phase !== 'end'; t++) { rules.step(g, hands); for (const e of g.events) if (e.type === 'start') { from = g.tick; kicks++ } else if (e.type === 'goal') { all++; soon += g.tick - from < 6 * 60 } g.events.length = 0 } }
    assert.ok(all > 40, `${all} goals`); assert.ok(soon <= kicks * 0.05, `${soon} goals in the first six seconds after ${kicks} kick-offs`) // (once it was every fifth)
  }
})
test('the best of the round is of the team that won, and somebody who did something', () => { for (let r = 0; r < 6; r++) { const g = rules.fresh(50 + r); let e = null; for (let t = 0; t < 30000 && !e; t++) { rules.step(g, Array(8).fill(null)); g.events.length = 0; e = rules.result(g) } assert.ok(e); assert.ok(e.best >= 0 && e.best >> 2 === e.side, JSON.stringify(e)); assert.ok(g.players[e.best].good > 0) } })
test('a goal counts ten for who shot it and six for who gave the ball', () => { const g = rules.fresh(2); run(g, () => people(0), 200); for (const p of g.players) { p.b = -1; p.good = 0 } const b = g.balls[0]; Object.assign(b, { on: 1, by: -1, x: -0.4, y: R - 1, z: 0.5, vx: 25, vy: 0, vz: 0, g: 0, last: 0, was: 2, net: 0, to: -1, age: 2 }); const seen = run(g, () => people(0), 4); assert.ok(seen.some(e => e.type === 'goal' && e.who === 0)); assert.equal(g.players[0].good, 10); assert.equal(g.players[2].good, 6); assert.deepEqual(g.score, [1, 0]) })
test('seats are given to both teams in turn, the goalkeepers last', () => { assert.deepEqual([...rules.order].sort(), [0, 1, 2, 3, 4, 5, 6, 7]); rules.order.forEach((s, i) => { assert.equal(rules.sides[s], i % 2); if (i < 6) assert.notEqual(s & 3, 3) }) })
test('score and clock on the screen go on in a live game', async () => {
  const { Signs } = await page('soccer/signs.js'), e = new Evening(rules, { people: 2 }).run(5), said = new Map(), signs = Object.assign(Object.create(Signs.prototype), { stage: { live: e.pages[0].live, film: { on: false }, cast: { on: true } }, clock: 'clock', points: ['us', 'them'], set: (what, k, v) => said.set(`${what} ${k}`, v) })
  const clock = () => { assert.equal(signs.on, true, 'a live game is a game'); signs.score(); return said.get('clock text') }, first = clock(); assert.match(first, /^[0-3]:\d\d$/); e.run(4); assert.notEqual(clock(), first); assert.deepEqual(['us', 'them'].map(k => said.get(`${k} text`)), e.pages[0].live.game.score.map(String))
})
