// SPDX-License-Identifier: Apache-2.0
// The way down to the whale's heart and up again (padel/within.js): what the eye does not see from there is not drawn, and whoever comes
// up finds the place as it was. The club stands far out for a day after a journey, and once the evening's sea lay over the Moon then.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const { Within } = await page('padel/within.js')
const mesh = visible => ({ visible }), stage = aloft => ({ aloft, seaMesh: mesh(!aloft), heart: { near: mesh(false) }, whale: { mesh: mesh(true) }, house: { meshes: { hull: mesh(true) } }, story: {}, song: {}, veil() {} })
for (const [where, aloft] of [['by the sea', false], ['far out', true]]) test(`down to the heart and up again, ${where}`, () => {
  const s = stage(aloft), w = Object.assign(new Within(s), { group: mesh(false) }), seen = () => [s.seaMesh, s.whale.mesh, s.house.meshes.hull, w.group, s.heart.near].map(o => o.visible), before = seen()
  w.through(true, { x: 0, z: 3 }); assert.deepEqual(seen(), [false, false, false, true, true]); w.through(false, { x: 0, z: 3 }); assert.deepEqual(seen(), before)
})
