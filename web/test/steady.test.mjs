// SPDX-License-Identifier: Apache-2.0
// How the page finds out what a slow device can do (public/engine/steady.js): with made-up devices, no browser.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Steady } from '../public/engine/steady.js'

// a device draws for `long` seconds; slow(share) says how long one picture takes there. The screen shows 60 a second.
function play(slow, long) { const s = new Steady(); let share = 1, t = 0, busy = null; while (t < long) { const dt = Math.max(1 / 60, slow(share)); t += dt; share = s.next(dt, share); if (s.busy && busy === null) busy = t } return { share, busy } }

test('a fast device keeps all its points', () => assert.deepEqual(play(() => 0.008, 60), { share: 1, busy: null }))
test('a weak graphics card gets fewer points, and that is all', () => { const { share, busy } = play(share => 0.024 * share * share, 60); assert.ok(share < 0.95 && share >= 0.55, `${share}`); assert.equal(busy, null) })
test('a weak processor keeps its points, and the page knows that it is the work', () => { const { share, busy } = play(() => 0.045, 60); assert.equal(share, 1); assert.ok(busy < 14, `after ${busy} s`) })
test('a very slow one does not wait for minutes', () => { const { busy } = play(() => 0.2, 60); assert.ok(busy < 24, `after ${busy} s`) })
test('a phone that saves power shows 30 pictures a second, sharp', () => { const { share } = play(() => 1 / 30, 90); assert.equal(share, 1) })
