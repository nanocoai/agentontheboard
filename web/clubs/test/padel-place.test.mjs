// SPDX-License-Identifier: Apache-2.0
// Where the eye stands when somebody's card is open (padel/place.js): before the very person, wherever they are now. Once it looked at the
// empty seat of somebody who was on the court, and through a steel rail at those who sit on the steps; and once somebody else stood right before them.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const { Place } = await page('padel/place.js'), { front, hidden } = await page('padel/front.js'), { Home } = await page('padel/home.js'), { CROWD } = await page('padel/build.js')
const member = (id, state, x, y, z) => ({ id, state, at: { x, y, z } }), ana = member('ana', 'here', -0.9, 0, 11.5), bo = member('bo', 'dream', 6.1, 0.41, 1.65), cy = member('cy', 'dream', 6.1, 0.41, 2.45), di = member('di', 'off', 6.1, 0.41, 5.9), list = [ana, bo, cy, di]
const s = { home: { list, member: id => list.find(m => m.id === id) }, others: { at: id => id === 'di' ? { x: 2.5, y: 0, z: 6 } : null }, cast: { fans: [{ seat: { x: 6.1, y: 0.41, z: 4.6 } }, { seat: { x: 6.1, y: 0.41, z: 0.9 }, gone: true }] } }, facing = id => Place.prototype.facing.call({ s }, id)
const far = ([x, , z], p) => Math.hypot(x - p.x, z - p.z)

test('who plays is seen where they play, from the door at the net, outside the glass', () => {
  const { kind, wide: [at, to, fov] } = facing('di'); assert.equal(kind, 'court'); assert.deepEqual([to[0], to[2]], [2.5, 6]); assert.ok(Math.abs(at[0]) > 5.2 && Math.abs(at[2]) < 1.2, 'in the door'); assert.ok(fov > 12 && fov < 30, `a long lens: ${fov}`)
})
test('who sits on the steps is seen from the side where nobody sits close', () => {
  const b = facing('bo'), c = facing('cy'); assert.match(b.kind, /^steps/); assert.ok(b.wide[0][2] < bo.at.z, 'cy sits on the other side of bo'); assert.ok(c.wide[0][2] > cy.at.z, 'bo sits on the other side of cy'); for (const [o, p] of [[b, bo.at], [c, cy.at]]) { assert.ok(Math.abs(o.wide[0][0]) < 5, 'from the court'); assert.ok(far(o.wide[1], p) < 0.6) }
})
test('who stands at the court is seen from the front of the picture', () => { const { kind, wide: [at, to] } = facing('ana'); assert.match(kind, /^deck/); assert.ok(at[2] > ana.at.z + 2); assert.ok(far(to, ana.at) < 1e-9) })
test('nobody of that name', () => assert.equal(facing('eli'), null))
// everybody who fits is here: eight friends and I at the court, the others asleep on the steps, and the small robots of the club on the free seats
const full = (narrow, here) => {
  const l = Array.from({ length: 16 }, (_, i) => ({ id: `p${i}`, person: { id: `p${i}`, me: !i }, at: {}, state: i < here ? 'here' : 'dream', spot: null, seat: null })), home = new Home({ club: { me: 'p0', players: [] }, others: { on: false }, place: { where: 'home', narrow } }); home.list = l; home.tall = narrow
  for (const m of l) { home.placed(m, m.person, m.state); const q = m.state === 'here' ? m.spot : m.seat; m.at = { x: q.x, y: q.y ?? 0, z: q.z } } return l
}
test('nobody stands before the one we look at, also when the club is full', () => {
  for (const narrow of [false, true]) for (const here of [9, 1, 0]) { const l = full(narrow, here), robots = CROWD.map(([x, y, z]) => ({ x, y, z })).filter(q => !l.some(m => Math.hypot(m.seat.x - q.x, m.seat.z - q.z) < 0.72)); for (const m of l) { const others = [...robots, ...l.filter(o => o !== m).map(o => o.at)], { at } = front(m.at, m.state === 'dream', others), h = hidden(at, m.at, others); assert.ok(h < (m.at.y > 0.6 ? 0.32 /* over the heads of the first row */ : 0.05), `${m.id} (${m.state}, ${here} at the court) is hidden by ${h.toFixed(2)}`); if (m.state === 'dream') assert.ok(Math.abs(at[0]) < 5, 'from the court') } }
})
test('the eye stays where it is as long as one sees them; when somebody comes to stand there it goes round', () => {
  const p = { x: 1, y: 0, z: 10.3 }, a = front(p, false, []); assert.equal(a.way, 0); assert.equal(hidden(a.at, p, []), 0); const mid = { x: (p.x + a.at[0]) / 2, y: 0, z: (p.z + a.at[2]) / 2 }; assert.ok(hidden(a.at, p, [mid]) > 0.9)
  const beside = { x: mid.x + 0.95, y: 0, z: mid.z + 0.6 }; assert.equal(front(p, false, [beside], 0).way, 0); const b = front(p, false, [mid], 0); assert.notEqual(b.way, 0); assert.ok(hidden(b.at, p, [mid]) < 0.1); assert.equal(front(p, false, [], b.way).way, b.way, 'and it does not go back for nothing')
})
test('whoever walks by, or goes to their place, makes no eye jump', () => {
  const eli = { ...member('eli', 'here', 1, 0, 10.3) }, fay = { ...member('fay', 'way', 0.2, 0, 11.9), then: 'here', spot: { x: 2.6, z: 10.9 } }, home = { list: [eli, fay], member: id => home.list.find(m => m.id === id) }, me = { s: { ...s, home, cast: { fans: [] } } }, look = () => Place.prototype.facing.call(me, 'eli').kind
  assert.equal(look(), 'deck0'); eli.state = 'way'; for (let i = 0; i < 20; i++) { eli.at.z -= 0.2; assert.equal(look(), 'deck0') } fay.state = 'here'; fay.at = { x: eli.at.x - 0.6, y: 0, z: eli.at.z + 1.4 }; assert.equal(look(), 'deck0'); eli.state = 'here'; assert.notEqual(look(), 'deck0')
})
