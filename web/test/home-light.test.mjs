// SPDX-License-Identifier: Apache-2.0
// The light of a room of one's own (public/home/trace.js): what a room of simple shapes has to show.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Tracer, airOf, mapOf, pack565, toHalf } from '../public/home/trace.js'
const WHITE = [1, 1, 1], room = o => new Tracer({ wide: 4, deep: 4, high: 3, ...o }), grey = { floor: [0.5, 0.5, 0.5], back: [0.5, 0.5, 0.5], left: [0.5, 0.5, 0.5] }, sky = { above: WHITE, side: WHITE, below: WHITE, open: [1, 1, 1] }
const box = (x, y, z, w, h, d, rgb = [0.8, 0.1, 0.1]) => { const n = [w, h, d].map(v => Math.round(v * 10)); return { n, from: [-w / 2, 0, -d / 2], data: new Uint16Array(n[0] * n[1] * n[2]).fill(pack565(...rgb)), at: [x, y, z] } }
const floorAt = (t, x, z) => { const i = (Math.floor(z * 10) * t.w + Math.floor(x * 10)) * 3; return [...t.E.subarray(i, i + 3)] }

test('a ray meets the thing in its way, from any side', () => {
  const t = room().fill([box(2, 0, 2, 1, 1, 1)]); assert.equal(t.ray(0.5, 5, 20, 1, 0, 0), 1); assert.ok(Math.abs(t.hit.x - 15) < 0.02); assert.equal(t.hit.axis, 0); assert.equal(t.hit.sign, -1)
  assert.equal(t.ray(20, 29, 20, 0, -1, 0), 1); assert.ok(Math.abs(t.hit.y - 10) < 0.02); assert.equal(t.ray(5, 25, 5, 0, -1, 0), 2, 'the floor'); assert.equal(t.ray(20, 25, 20, 0, 0, -1), 3, 'the back wall'); assert.equal(t.ray(20, 25, 20, -1, 0, 0), 4, 'the left wall'); assert.equal(t.ray(20, 25, 20, 1, 0, 0), 0, 'out to the right')
})
test('under an even sky an empty floor without walls is as bright as the sky', () => { const t = room({ walls: false }).hour({ sky, tints: grey }).fill([]).go(2); for (const v of floorAt(t, 2, 2)) assert.ok(Math.abs(v - 1) < 0.02, String(v)) })
test('it is darker under a table than out in the room', () => {
  const t = room().hour({ sky, tints: grey }).fill([box(2, 0.7, 2, 1.6, 0.1, 1)]).go(3), under = floorAt(t, 2, 2)[1], out = floorAt(t, 3.6, 3.6)[1]; assert.ok(under < out * 0.75, `${under} ${out}`); assert.ok(under > 0.02, 'light comes round the corner')
})
test('a red box in the sun makes the floor beside it redder', () => {
  const t = room({ walls: false }).hour({ sky: { ...sky, above: [0.1, 0.1, 0.1], side: [0.1, 0.1, 0.1], below: [0, 0, 0] }, sun: { to: [1, 1, 0], colour: [3, 3, 3] }, tints: grey }).fill([box(1, 0, 2, 1, 1, 2)]).go(3), [r, g] = floorAt(t, 1.75, 2); assert.ok(r > g * 1.15, `${r} ${g}`)
})
test('a lamp lights what is near it, and a thing throws a shade', () => {
  const dark = { above: [0, 0, 0], side: [0, 0, 0], below: [0, 0, 0] }, t = room({ walls: false }).hour({ sky: dark, tints: { floor: [0, 0, 0] } }).fill([box(2, 0, 2, 0.4, 1.5, 0.4, [0, 0, 0])]).light([{ at: [1, 1, 2], rgb: [1, 0.8, 0.5] }]).go(1), near = floorAt(t, 1, 1.5), far = floorAt(t, 1, 3.8), behind = floorAt(t, 2.8, 2)
  assert.ok(near[0] > far[0] * 2 && near[0] > near[2]); assert.ok(behind[0] < 0.01, String(behind)); assert.ok(floorAt(t, 2.6, 0.6)[0] > 0.05)
})
test('the same room gives the same light, to the last bit', () => { const make = () => room().hour({ sky, sun: { to: [0.4, 1, 0.8], colour: [2, 2, 2] }, tints: grey }).fill([{ ...box(2, 0, 2, 1, 0.8, 0.6), turn: 3 }]).go(2); assert.deepEqual(make().E, make().E) })
test('what the graphics card gets', () => { assert.equal(toHalf(1), 0x3c00); assert.equal(toHalf(0.5), 0x3800); assert.equal(toHalf(0), 0); const t = room().hour({ sky, tints: grey }).fill([]).go(1); assert.equal(mapOf(t).length, t.w * t.h * 4); assert.equal(airOf(t).length, t.m[0] * t.m[1] * 6 * t.m[2] * 4) })
