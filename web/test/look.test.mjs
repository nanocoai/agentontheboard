// SPDX-License-Identifier: Apache-2.0
// One looks at another floor at once, and one's own robot comes after (public/house/game.js). Whoever looks back before it is there wants to see it here, and not hear that
// it has just arrived up there. The robot, the ways and the lift are the real ones, the picture around them is not. No browser.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { Cabin } from '../public/house/cabin.js'
import { SIDES } from '../public/house/plan.js'
const web = new URL('../public/', import.meta.url), THREE = { three: 'build/three.webgpu.js', 'three/webgpu': 'build/three.webgpu.js', 'three/tsl': 'build/three.tsl.js' }; registerHooks({ resolve: (name, at, next) => next(THREE[name] ?? (name.startsWith('three/addons/') ? name.replace('three/addons', 'examples/jsm') : 0) ? new URL(`vendor/three/${THREE[name] ?? name.replace('three/addons', 'examples/jsm')}`, web).href : name, at) })
globalThis.document = { documentElement: { classList: { contains: () => false } }, getElementById: () => null }; globalThis.location = new URL('http://office.test/house/'); globalThis.innerWidth = 1440; globalThis.innerHeight = 900; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} })
const T = await import('three/webgpu'), { Ways } = await import('../public/house/ways.js'), { Me } = await import('../public/house/me.js'), { Game } = await import('../public/house/game.js'), STEP = 1 / 30
const deaf = o => new Proxy(o, { get: (o, k) => k in o ? o[k] : () => {} })
/** A house with so many floors, my robot on one of them, and I look at it. */
function visit(floors, from) {
  const kinds = [...Array.from({ length: floors }, (_, f) => SIDES[f % SIDES.length]), 'roof'], cabin = new Cabin(0), house = { cabin, floors, byFloor: kinds.map(kind => [{ kind }]), raised: () => 0 }, ways = new Ways(house), s = { house, scene: new T.Scene(), people: { staff: { ways }, all: [] }, kit: { make: () => deaf({ at: new T.Vector3(), group: new T.Group() }) } }
  const me = new Me(s, 'tin', from), eye = { floor: from, mode: 'floor', go(mode, { floor }) { this.mode = mode; this.floor = floor } }, game = Object.assign(Object.create(Game.prototype), { s, me, eye, house, floors, mode: 'me', yaw: 0, shown: {}, mark: { done() {} } }); me.at(from, 2, 2)
  const run = (long, until) => { for (let t = 0; t < long && !until?.(); t += STEP) { cabin.step(STEP); game.walks(STEP) } }
  return { game, me, eye, run, rest: () => run(60, () => !game.later && me.mode === 'walk'), here: () => `my robot ${me.mode} on ${me.floor}, I look at ${eye.floor}`, left: () => cabin.tickets.length + ways.line.length }
}
test('up, and soon down again: my robot is where I look, at whatever moment of its way I look back', () => {
  const leg = l => ({ me }) => me.trip?.leg === l, WHEN = { 'at once': () => true, 'on the way to the lift': leg('there'), 'before the lift': leg('wait'), 'on the way in': leg('in'), 'in the lift': leg('ride'), 'half way up': v => leg('ride')(v) && v.me.trip.floor > 0.6, 'on the way out': leg('out'), 'up there': v => v.me.floor === 2 && leg('last')(v), 'long after': () => false }
  for (const [when, then] of Object.entries(WHEN)) { const v = visit(4, 0); let seen = false; v.game.go(2); v.run(40, () => seen = then(v)); assert.equal(seen, when !== 'long after', when); v.game.go(0); v.rest(); assert.equal(v.here(), 'my robot walk on 0, I look at 0', when); assert.equal(v.left(), 0, `${when}: nobody waits for the lift any more`) }
})
test('as long as it has not left the floor it just stays there', () => {
  const v = visit(4, 0); v.game.go(1); v.run(1.6); assert.equal(v.me.mode, 'trip'); const at = v.me.pos.clone(); v.game.go(0); v.run(3); assert.equal(v.me.mode, 'walk'); assert.ok(v.me.pos.distanceTo(at) < 0.4, 'no walk to the lift and back')
})
test('somebody presses up and down like a child, and in the end their robot is there', () => {
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let k = 0; k < 60; k++) { const v = visit(5, k % 6); for (let i = 0; i < 12; i++) { v.game.next(rnd() < 0.5 ? 1 : -1); v.run(rnd() ** 3 * 9) } v.rest(); assert.equal(v.here(), `my robot walk on ${v.eye.floor}, I look at ${v.eye.floor}`, `child ${k}`); assert.equal(v.left(), 0, `child ${k}`) }
})
