// SPDX-License-Identifier: Apache-2.0
// Somebody plays with others, looks into another tab for a while, and comes back (padel/seen.js). The game went on without them. Once all of it
// was told in one picture: forty strokes, points and words at once.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
import { Evening } from '../tools/server-line.mjs'
import { Live } from '../public/play/live.js'
const { Seen } = await page('padel/seen.js'), { frame } = await page('padel/frame.js'), rules = (await import('../public/play/padel.js')).rules
// Two people play; the first page looks at the game through `Seen`, as the world does. told: what each of its pictures tells
function evening({ late = true } = {}) {
  const e = new Evening(rules, { people: 2, seed: 3 }), [a] = e.pages, told = []; let seen = null, inside = false
  a.live.update = dt => { if (inside) return Live.prototype.update.call(a.live, dt); seen ??= new Seen(a.live); if (!late) seen.late = () => {}; inside = true; const l = seen.update(dt); inside = false; told.push({ at: e.now, types: l.map(o => o.type), gap: !!seen.gap }); seen.gap = false }
  return { e, a, told, get seen() { return seen } }
}
for (const away of [2, 30]) test(`${away} seconds in another tab: nothing of it is told when one comes back, and then all of the game again`, () => {
  const { e, a, told } = evening(); e.run(8); const before = told.reduce((n, o) => n + o.types.length, 0); assert.ok(before > 10, 'one hears the game'); assert.ok(told.every(o => !o.gap), 'and misses nothing')
  a.sleeps = e.now + away * 1000; e.run(away); const from = told.length; e.run(6); const back = told.slice(from), first = back.filter(o => o.at < back[0].at + 600); assert.equal(a.live.state, 'on'); assert.ok(first.some(o => o.gap), 'the world hears that it missed something')
  const most = Math.max(...first.map(o => o.types.length)); assert.ok(most <= 3, `${most} things in one picture`); assert.ok(back.filter(o => o.at > back[0].at + 600).reduce((n, o) => n + o.types.length, 0) > 4, 'the game is told again'); assert.ok(back.filter(o => o.at > back[0].at + 600).every(o => !o.gap))
})
test('(without it there were the last strokes in the first picture, and all points of the minute in another one)', () => { const { e, a, told } = evening({ late: false }); e.run(8); a.sleeps = e.now + 60000; e.run(60); const from = told.length; e.run(1); assert.ok(told.slice(from).filter(o => o.types.length > 6).length >= 2) })
test('alone nothing goes on meanwhile, so nothing was missed', () => {
  let now = 0; const live = new Live(rules, { seed: 5, time: () => now }), seen = new Seen(live); let n = 0; for (let i = 0; i < 600; i++) { now += 1000 / 60; n += seen.update(1 / 60).length } assert.ok(n > 5); now += 60000; const u = live.game.u; seen.update(1 / 60); assert.ok(!seen.gap); assert.ok(live.game.u - u < 5)
})
test('the world goes on from where the game is now', () => {
  const cut = [], s = Object.assign({ match: { rally: 7, gap: true }, lag: { left: 1, k: 0.3 }, heat: 1, wantHeat: 1, great: 0.5, orbs: [{ comet: { cut: () => cut.push(1) } }, { comet: { cut: () => cut.push(2) } }], cast: { players: [{ party: 'dance', mien: 'joy', moodFor: 2 }] } }, frame); s.missed()
  assert.deepEqual(cut, [1, 2]); assert.equal(s.match.gap, false); assert.equal(s.lag.left, 0); assert.equal(s.great, 0); assert.equal(s.wantHeat, 0.5); assert.deepEqual(s.cast.players[0], { party: null, mien: null, moodFor: 0 })
})
