// SPDX-License-Identifier: Apache-2.0
// Where the eye stands when somebody's card is open (padel/place.js): before the very person, wherever they are now. Once it looked at the
// empty seat of somebody who was on the court, and through a steel rail at those who sit on the steps.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const { Place } = await page('padel/place.js')
const member = (id, state, x, y, z) => ({ id, state, at: { x, y, z } }), ana = member('ana', 'here', -0.9, 0, 11.5), bo = member('bo', 'dream', 6.1, 0.41, 1.65), cy = member('cy', 'dream', 6.1, 0.41, 2.45), di = member('di', 'off', 6.1, 0.41, 5.9), list = [ana, bo, cy, di]
const s = { home: { list, member: id => list.find(m => m.id === id) }, others: { at: id => id === 'di' ? { x: 2.5, y: 0, z: 6 } : null }, cast: { fans: [{ x: 6.1, z: 4.6 }, { x: 6.1, z: 0.9, gone: true }] } }, facing = id => Place.prototype.facing.call({ s }, id)
const far = ([x, , z], p) => Math.hypot(x - p.x, z - p.z)

test('who plays is seen where they play, from the door at the net, outside the glass', () => {
  const { kind, wide: [at, to, fov] } = facing('di'); assert.equal(kind, 'court'); assert.deepEqual([to[0], to[2]], [2.5, 6]); assert.ok(Math.abs(at[0]) > 5.2 && Math.abs(at[2]) < 1.2, 'in the door'); assert.ok(fov > 12 && fov < 30, `a long lens: ${fov}`)
})
test('who sits on the steps is seen from the side where nobody sits close', () => {
  const b = facing('bo'), c = facing('cy'); assert.match(b.kind, /^steps/); assert.ok(b.wide[0][2] < bo.at.z, 'cy sits on the other side of bo'); assert.ok(c.wide[0][2] > cy.at.z, 'bo sits on the other side of cy'); for (const [o, p] of [[b, bo.at], [c, cy.at]]) { assert.ok(Math.abs(o.wide[0][0]) < 5, 'from the court'); assert.ok(far(o.wide[1], p) < 0.6) }
})
test('who stands at the court is seen from the front of the picture', () => { const { kind, wide: [at, to] } = facing('ana'); assert.equal(kind, 'deck'); assert.ok(at[2] > ana.at.z + 2); assert.ok(far(to, ana.at) < 1e-9) })
test('nobody of that name', () => assert.equal(facing('eli'), null))
