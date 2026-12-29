// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/soccer-taps.test.mjs : everything in the world can be meant with a mouse, with keys and with a stick, and one
// always sees what is meant: a ring of light under people, their name over them, and an arrow when the keys or the stick have gone there.
import test from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const { Taps } = await page('soccer/taps.js'), { Trace } = await page('soccer/trace.js'), { shineOf } = await page('soccer/dress.js'), T = await page('vendor/three/build/three.webgpu.js'), { cos, sin } = Math
const spot = (a, w) => new T.Vector3(16.14 * sin(a), -16.14 * cos(a), w), none = () => ({ pointers: [], hits: new Set(), pad: null })
// three people beside each other, mine in the middle, and the whistle on the right
const ring = () => {
  const camera = new T.PerspectiveCamera(60, 1.78, 0.1, 100); camera.up.set(0, 0, -1); camera.lookAt(0, -17, 0); camera.updateMatrixWorld(); const told = [], met = [], s = { camera, time: 0, home: { friends: new Map() }, hands: { canvas: { style: { cursor: '' } } }, sound: {}, club: { me: 'me' }, signs: { at: null, point(p, o) { this.at = p; Object.assign(this, { text: '', arrow: false }, o) } } }
  for (const [id, a, colour] of [['left', -0.25, '#ff0000'], ['me', 0, '#00ff00'], ['right', 0.2, '#0000ff']]) { const c = spot(a, 0); s.home.friends.set(id, { id, me: id === 'me', person: { id, colour, first: id === 'left' ? 'Lea' : 'Ron' }, meet() { met.push(id) }, body: { frame: { visible: true }, c, over: c.clone().multiplyScalar(0.94), a, big: 1, f: new T.Vector3(0, 0, 1) } }) }
  const taps = new Taps(s); s.place = { taps, where: 'home', tell: (n, o) => told.push([n, o.kind, o.id]) }; taps.more.push({ kind: 'whistle', id: null, says: 'The whistle', size: 1, at: () => spot(0.42, 0) })
  const go = (sec, more = {}) => { for (let t = 0; t < sec; t += 1 / 60) { s.time += 1 / 60; taps.update(1 / 60, { ...none(), ...(t === 0 && more) }) } }, key = k => go(0.1, { hits: new Set([k]) }); return { s, taps, go, key, told, met, body: id => s.home.friends.get(id).body }
}

test('keys go from one to the next, and one sees to whom', () => {
  const { s, taps, go, key, told, met, body } = ring(); go(0.2); assert.equal(s.signs.at, null); assert.equal(taps.lit, null)
  key('ArrowRight'); assert.equal(taps.on.id, 'me', 'my own robot first'); assert.equal(s.signs.at, body('me').over); assert.equal(s.signs.text, 'You'); assert.equal(s.signs.arrow, true); assert.equal(taps.lit, body('me')); go(1); assert.ok(taps.glow > 0.99); assert.ok(taps.dye.equals(shineOf({ id: 'me', colour: '#00ff00' })))
  key('ArrowRight'); assert.equal(taps.on.id, 'right'); assert.equal(s.signs.at, body('right').over); assert.ok(taps.dye.z > taps.dye.y, 'in the colour of that person'); key('Enter'); assert.deepEqual(told, [['use', 'person', 'right']]); assert.deepEqual(met, ['right'])
  key('ArrowRight'); assert.equal(taps.on.kind, 'whistle'); go(1); assert.ok(s.signs.at.distanceTo(spot(0.42, 0)) < 1e-6, 'the arrow is over a thing too'); assert.equal(s.signs.text, 'The whistle'); assert.equal(taps.lit, null, 'and no ring under anybody'); key('ArrowRight'); assert.equal(taps.on.id, 'left', 'round to the first'); key('ArrowLeft'); assert.equal(taps.on.kind, 'whistle')
  go(15); assert.equal(taps.on, null, 'after a while nothing is meant any more'); assert.equal(s.signs.at, null); key('KeyD'); assert.ok(s.signs.at); taps.quiet(); assert.equal(s.signs.at, null); assert.equal(taps.glow, 0)
})
test('a stick does the same, one step for each push', () => { const { taps, go } = ring(), pad = x => ({ pad: { axes: [x, 0], fresh: () => false } }), hold = (x, n) => { for (let i = 0; i < n; i++) taps.update(1 / 60, { ...none(), ...pad(x) }) }; go(0.1); hold(0.9, 40); assert.equal(taps.on.id, 'me'); hold(0, 4); hold(0.9, 40); assert.equal(taps.on.id, 'right'); hold(0, 4); hold(-0.9, 4); assert.equal(taps.on.id, 'me') })
test('the mouse: a ring under whoever is under it and the name over them, no arrow', () => {
  const { s, taps, told, body } = ring(), v = body('left').c.clone().project(s.camera), over = (x, y, more) => { for (let i = 0; i < 60; i++) taps.update(1 / 60, { ...none(), pointers: [{ id: 1, x, y, ...more }] }) }; over(v.x, v.y); assert.equal(taps.lit, body('left')); assert.equal(s.hands.canvas.style.cursor, 'pointer'); assert.equal(s.signs.at, body('left').over); assert.equal(s.signs.text, 'Lea'); assert.equal(s.signs.arrow, false)
  taps.update(1 / 60, { ...none(), pointers: [{ id: 1, x: v.x, y: v.y, fresh: true, button: 0 }] }); assert.deepEqual(told, [['use', 'person', 'left']]); over(0, 0.95); assert.equal(taps.lit, null); assert.equal(s.signs.at, null, 'the grass and the seats need no name')
})
test('whatever was used last has the word: a mouse that lies still does not hold the ring, and one that moves takes it back', () => {
  const { s, taps, body } = ring(), v = body('left').c.clone().project(s.camera), step = (more = {}, x = v.x) => taps.update(1 / 60, { ...none(), pointers: [{ id: 1, x, y: v.y }], ...more }); for (let i = 0; i < 40; i++) step(); step({ hits: new Set(['ArrowRight']) }); assert.ok(taps.pointer.moved, 'my robot looks there'); assert.ok(taps.dir.clone().multiplyScalar(taps.on.at().distanceTo(s.camera.position)).add(s.camera.position).distanceTo(body('me').c) < 1e-6)
  for (let i = 0; i < 40; i++) step(); assert.equal(taps.lit, body('me')); assert.equal(s.signs.at, body('me').over); step({}, v.x + 0.004); assert.equal(taps.on, null); assert.equal(s.signs.at, body('left').over); for (let i = 0; i < 40; i++) step({}, v.x + 0.004); assert.equal(taps.lit, body('left'))
})
test('the ring lies on the grass where they stand, and goes when nobody is meant', () => {
  const { s, taps, go, key, body } = ring(), box = v => ({ value: v }), empty = () => {}; Object.assign(s, { light: { clearBlobs: empty, blob: empty }, pitch: { clear: empty, body: empty, orb: empty, mark: box(new T.Vector4()), way: box(new T.Vector2()), dye: box(new T.Vector3()), fall: box(new T.Vector4()) }, cast: { on: false, men: [], last: 0 }, balls: { list: [], at: [new T.Vector3()] }, film: { on: false }, wild: { caps: [] }, live: { quiet: true, seat: -1, game: { balls: [{}], caps: [], pup: {}, phase: 'ready', pull: 1 } } }); s.home.bodies = () => []
  const t = Object.assign(Object.create(Trace.prototype), { stage: s, all: [] }), { mark, dye } = s.pitch; t.shade(); assert.equal(mark.value.w, 0); key('ArrowRight'); key('ArrowRight'); go(1); t.shade(); assert.ok(mark.value.w > 0.9); assert.ok(Math.abs(mark.value.x - 0.2 * 17) < 0.01 && Math.abs(mark.value.y) < 0.01, `${mark.value.x} metres round`); assert.ok(dye.value.equals(taps.dye)); body('right').c.z = 13; t.shade(); assert.equal(mark.value.w, 0, 'nobody in a stand has grass under them'); body('right').c.z = 0; taps.quiet(); t.shade(); assert.equal(mark.value.w, 0)
})
