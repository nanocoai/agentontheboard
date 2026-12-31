// SPDX-License-Identifier: Apache-2.0
// The two scenes in a room of one's own (public/home/scenes.js): a key or a click ends them at once, whatever they wait for, and nothing goes on in a room that somebody has
// left. No browser.
import assert from 'node:assert/strict'
import { test } from 'node:test'
const ears = new Map(), rest = () => new Promise(done => setTimeout(done, 1)), classes = new Set(), key = { type: 'keydown', key: 'Escape', preventDefault() {}, stopPropagation() {} }
globalThis.addEventListener = (k, f) => ears.set(k, f); globalThis.removeEventListener = (k, f) => { if (ears.get(k) === f) ears.delete(k) }; globalThis.location ??= new URL('http://office.test/house/'); globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} })
globalThis.document ??= { documentElement: { classList: { contains: () => false } }, body: { classList: { add: c => classes.add(c), remove: c => classes.delete(c) } } }
const { scene } = await import('../public/home/scenes.js')
/** A room with a scene of three steps: a moment, something that takes long (somebody carries a box), another moment. */
function evening() {
  const homes = { room: { me: {} }, homeOf: () => null }, did = [], over = scene(homes, async s => { did.push('dark'); await s.wait(1); did.push('light'); await s.until(2.2, () => {}); did.push('the box is down'); await s.wait(1); did.push('it runs') }); return { homes, did, over }
}
test('without a key each step waits for the one before', async () => {
  const { homes, did, over } = evening(), steps = []; for (let k = 0; k < 9; k++) { homes.scene?.(0.5); await rest(); steps.push(did.length) } await over; assert.deepEqual(steps, [1, 2, 2, 2, 2, 2, 3, 3, 4]); assert.equal(ears.size, 0); assert.ok(!classes.has('in-scene'))
})
test('a key ends it at once, also while somebody still carries the box', async () => {
  const { homes, did, over } = evening(); homes.scene(1.1); await rest(); assert.deepEqual(did, ['dark', 'light']); ears.get('keydown')(key); await rest(); assert.deepEqual(did, ['dark', 'light', 'the box is down', 'it runs']); await over; assert.equal(homes.scene, null)
})
test('whoever is out of the room before the scene is at its end: nothing goes on in there, and nobody complains', async t => {
  const bad = t.mock.method(console, 'error', () => {}), { homes, did, over } = evening(); homes.scene(1.1); await rest(); ears.get('keydown')(key); homes.room = null; await over; assert.deepEqual(did, ['dark', 'light']); assert.equal(bad.mock.callCount(), 0); assert.equal(ears.size, 0, 'the keys belong to the house again')
})
