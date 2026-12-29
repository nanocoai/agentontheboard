// SPDX-License-Identifier: Apache-2.0
// node --test web/test/frame.test.mjs : signs stay whole at the edge of the picture, and nobody is only a round back in its corner.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cornered, inside, leaves } from '../public/office/frame.js'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`)

test('a sign moves only as far as it has to, and never past the middle', () => {
  assert.equal(inside(0.2, 0.3, 1), 0); assert.equal(inside(-0.6, 0.3, 1), 0)
  near(0.9 + inside(0.9, 0.3, 1) + 0.3, 0.98); near(-0.9 + inside(-0.9, 0.3, 1) - 0.3, -0.98)
  // wider than the picture: it stands in the middle
  near(0.5 + inside(0.5, 1.4, 1), 0); near(-0.1 + inside(-0.1, 1.4, 1), 0)
})
test('a sign does not jump while its robot walks through the picture', () => {
  let was = -1.2 + inside(-1.2, 0.35, 1); for (let x = -1.2; x <= 1.2; x += 0.01) { const now = x + inside(x, 0.35, 1); assert.ok(Math.abs(now - was) < 0.011, `at ${x.toFixed(2)}`); was = now }
})
test('it goes when its robot has left the picture', () => {
  assert.equal(leaves(0.99, 1), 1); assert.equal(leaves(-1, 1), 1); assert.equal(leaves(1.13, 1), 0); assert.equal(leaves(-1.5, 1), 0); const half = leaves(1.06, 1); assert.ok(half > 0.3 && half < 0.7)
})

// an eye 2 m high that looks along -z and 15 degrees down, 60 degrees high, 16 to 9
const eye = (down = 15, wide = 16 / 9) => { const a = down * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), t = Math.tan(Math.PI / 6); return { position: { x: 0, y: 2, z: 0 }, matrixWorld: { elements: [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 2, 0, 1] }, projectionMatrix: { elements: [1 / t / wide, 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, -1, -1, 0, 0, 0, 0] } } }
test('only a back in the corner, near the eye, is too much', () => {
  const at = (x, z, again, e = eye()) => cornered(e, x, 0.8, z, again)
  assert.equal(at(0, -1.3), true, 'half below the picture'); assert.equal(at(1.7, -1.4), true, 'in the corner')
  assert.equal(at(0, -3), false, 'in front of the eye'); assert.equal(at(0.5, -2.2), false, 'near, and whole'); assert.equal(at(3.4, -2), false, 'at the side, but not near')
  assert.equal(at(0, 1.2), false, 'behind the eye')
})
test('nobody comes and goes in turns at the limit', () => {
  const e = eye(); let changes = 0, gone = false; for (let i = 0; i < 400; i++) { const now = cornered(e, 0, 0.8, -1.44 + 0.02 * Math.sin(i), gone); if (now !== gone) changes++; gone = now } assert.equal(changes, 1)
})
