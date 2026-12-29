// SPDX-License-Identifier: Apache-2.0
// Less motion in the padel club: the switch in the panels promises "The camera stands still, and nothing shakes". Once no world listened to
// it, and even with the wish of the device the opening flew, hits shook the eye and the television ran after the ball.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const { Place } = await page('padel/place.js'), { eyes } = await page('padel/eye.js'), { Tv } = await page('padel/tv.js'), { saga } = await page('padel/saga.js'), { Story } = await page('padel/story.js'), T = await import('three/webgpu')
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), view = aspect => ({ camera: { aspect, position: V(0, 5, 16) }, at: V(), to: V(), fov: 40, roll: 0, go() {}, cut() {} })

test('the wish of the panels is the wish of the world', () => {
  const root = globalThis.document.documentElement; let on = false; globalThis.document.documentElement = { classList: { contains: name => name === 'calm' && on } }; const { get } = Object.getOwnPropertyDescriptor(Place.prototype, 'still')
  assert.equal(get.call({}), false); on = true; assert.equal(get.call({}), true); globalThis.document.documentElement = root
})
// me on the run, a hard hit, a great point: where is the eye?
function played(still, aspect) {
  const s = Object.assign({ on: true, place: { still }, view: view(aspect), cam: { x: 0, z: 0, lean: 5, kick: V(0.2, 0.1, -0.3), shake: 0.1, push: 0.5, far: 1, pushAt: V(3, 2, 6), pushTo: V() }, match: { you: { x: 0, z: 5, vx: 0 }, ball: { x: 0, z: 0, id: 0 }, players: [] }, story: { eye: () => false }, wild: { eye: () => null, tip: 0.2 }, orbs: [{ mesh: { position: V(1, 1, 1) } }], great: 1, time0: 0, two: false }, eyes), seen = []
  for (let i = 0; i < 240; i++) { s.time0 = i / 60; Object.assign(s.match.you, { x: Math.sin(i / 60) * 4.4, z: 5 + Math.cos(i / 60) * 4, vx: 5 }); s.cam.shake = 0.1; s.eye(1 / 60, {}); seen.push({ at: s.view.at.clone(), to: s.view.to.clone(), fov: s.view.fov, roll: s.view.roll }) } return seen
}
test('in a wide window the eye does not move at all while a ball is in play, and sees every corner', () => {
  const l = played(true, 1.78), [a] = l; for (const o of l) { assert.ok(o.at.distanceTo(a.at) < 1e-9 && o.to.distanceTo(a.to) < 1e-9); assert.equal(o.fov, a.fov); assert.equal(o.roll, 0) }
  const c = new T.PerspectiveCamera(a.fov, 1.78, 0.1, 100); c.position.copy(a.at); c.lookAt(a.to); c.updateMatrixWorld(); for (const x of [-4.6, 4.6]) for (const [y, z] of [[0.3, 9.6], [1.5, 9.6], [0, -9.6]]) { const p = V(x, y, z).project(c); assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1, `${x} ${y} ${z}`) }
  const wild = played(false, 1.78); assert.ok(wild.some(o => o.at.distanceTo(wild[0].at) > 1), 'without the wish it lives')
})
test('on an upright phone it comes along, or one would not see oneself: softly, level, and nothing shakes', () => {
  const l = played(true, 0.46).slice(60); for (let i = 1; i < l.length; i++) { assert.ok(l[i].at.distanceTo(l[i - 1].at) < 0.05); assert.equal(l[i].roll, 0) }
})
// one shot of every camera, while the ball flies to and fro
test('on television every camera stands still for its whole shot', () => {
  for (const aspect of [1.78, 0.46]) for (const cam of ['main', 'corner', 'low', 'net', 'top', 'wide', 'row', 'post', 'glory', 'pair']) {
    const players = [[-2, 6, 1], [2, 4, 1], [-1, -6, -1], [3, -4, -1]].map(([x, z, team]) => ({ x, y: 0, z, team })), s = { place: { still: true }, match: { ball: { x: 0, z: 0 }, players }, time0: 0, behind() {}, outside() {}, lens() {}, picture: { blur: {} } }, watch = { t: 0 }, tv = new Tv(s, watch), v = view(aspect); tv.plan = () => [{ t: 0, cam, who: 0, side: 1 }]; tv.from({ at: V(9, 9, 9), to: V(), fov: 40 }); tv.cut('', null, 0, false); let first = null
    for (let i = 0; i < 90; i++) { watch.t = s.time0 = i / 30; Object.assign(s.match.ball, { x: Math.sin(i / 5) * 4, z: Math.cos(i / 7) * 9 }); players[0].x += 0.02; tv.look(1 / 30, v); first ??= { at: v.at.clone(), to: v.to.clone(), fov: v.fov }; assert.ok(v.at.distanceTo(first.at) < 1e-9 && v.to.distanceTo(first.to) < 1e-9 && v.fov === first.fov, `${cam} ${aspect}`) }
    if (['main', 'corner', 'low', 'net', 'post'].includes(cam)) { const c = new T.PerspectiveCamera(v.fov, aspect, 0.1, 200); c.position.copy(v.at); c.lookAt(v.to); c.updateMatrixWorld(); for (const x of [-4.6, 4.6]) { const p = V(x, 0.8, 9.2).project(c); assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1, `${cam} ${aspect} sees the corner`) } }
  }
})
test('to the stars and back without a flight: a veil, somewhere else, and the page asks the game to go on', () => {
  const veils = [], done = [], s = { place: { still: true }, match: { persons: 1, won: 1 }, veil: k => veils.push(k), song: new Proxy({}, { get: () => () => {} }), cast: { cheer() {}, gasp() {} }, view: view(1.78), party() {}, say() {}, hint() {}, behind() {}, behindMe: () => assert.fail('no flight is made') }
  for (const phase of ['rise', 'dive']) {
    const q = Object.assign(Object.create(Story.prototype), { s, t: 0, told: {}, base: 0, wave() {}, toSky: () => done.push('sky'), toSea: () => done.push('sea') }); veils.length = 0; q.phase = phase; q['to_' + phase](); assert.equal(q.soft, true); let asked = 0
    for (let i = 0; i < 60 * 8; i++) { q.t = i / 60; q[phase](1 / 60, 1 / 60, { pointers: [] }); assert.equal(q.shot(1 / 60, {}), null, 'the eye stays'); if (q.goOn) asked ||= q.t } assert.ok(asked > 4 && asked < 7, `it asks after ${asked} s`); assert.ok(Math.max(...veils) > 0.999 && veils.at(-1) === 0); q.go = Story.prototype.go; q.s = { ...s, wild: null }; q.to_home = () => {}; q.go('home'); assert.equal(q.goOn, false)
  } assert.deepEqual(done, ['sky', 'sea']); assert.equal(typeof saga.falls, 'function')
})
