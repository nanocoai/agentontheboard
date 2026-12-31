// SPDX-License-Identifier: Apache-2.0
// Whoever has put a thing into their room can change it without knowing a word of the bar: a press on it offers "Move it", and whoever holds it for a moment has it in
// the hand (web/public/home: main.js under, point, tap; ui.js touch, change, tools). No browser here: the room says what is under the pointer.
//   node --test web/test/home-move.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { after, before, test } from 'node:test'
import { all, paper, press, says } from './dom.mjs'
const web = new URL('../public/', import.meta.url), build = f => new URL(`vendor/three/build/${f}.js`, web).href
registerHooks({ resolve: (name, at, next) => next({ three: build('three.webgpu'), 'three/webgpu': build('three.webgpu'), 'three/tsl': build('three.tsl') }[name] ?? (name.startsWith('three/addons/') ? new URL(`vendor/three/examples/jsm/${name.slice(13)}`, web).href : name), at) })
Object.assign(globalThis, { location: { search: '?tier=desk', href: 'http://localhost/' }, self: globalThis, innerWidth: 1000, innerHeight: 1000, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {} }), document: { createElement: () => ({ getContext: () => null }), body: { dataset: {} } }, fetch: async u => new Response(readFileSync(u)), Worker: class { postMessage() {} terminate() {} } })
const { Homes } = await import('../public/home/main.js'), { Ui } = await import('../public/home/ui.js')
let free; before(() => { free = paper('house') }); after(() => free())

// my room (or that of somebody else) with a desk five metres away and a robot this far from the eye; what happens is written down
function room({ mine = true, robot = 6, things = true } = {}) {
  const said = [], desk = { id: 'desk', on: 'floor', at: [0, 0, 0], thing: { lo: [0, 0, 0], hi: [1, 1, 1], head: { seats: [] } } }, bo = { id: 'bo', robot: { group: { position: { x: 0, y: 0, z: 10 - robot } } } }, me = { id: 'me', me: true, pos: { x: 3, z: 3, toArray: () => [3, 0, 3] }, go: () => said.push('walk'), do() {}, mode: 'stand' }
  const homes = Object.create(Homes.prototype, { mine: { value: mine }, link: { value: {} }, screens: { value: { show: (...a) => said.push(`${a[0]} ${a[1].id}`) } } }); Object.assign(homes, { canvas: { style: {} }, use: p => said.push(`use ${p.id}`), beside: () => [0, 0] })
  homes.hand = { on: false, held: null, chosen: null, hover() {}, choose(p) { this.chosen = p; said.push(`choose ${p?.id}`) }, turn: () => said.push('turn'), sound: n => said.push(`sound ${n}`), take(p) { this.held = { p }; said.push(`take ${p.id}`) }, move: () => said.push('move'), put() { this.held = null; said.push('put') }, away: () => said.push('away') }
  homes.ui = { touch: p => said.push(`offer ${p?.id ?? 'nothing'}`), change(p) { said.push(`change ${p.id}`); homes.hand.on = true; homes.hand.choose(p) }, spot() {} }
  // (the eye is at z = 10 and looks along the floor)
  homes.room = { me, walkers: [bo], place: { wide: 20, deep: 20 }, many: { pick: () => things ? { piece: desk, far: 5, point: [0, 0.5, 5] } : null, all: [desk] }, view: { free: {}, ray: () => [[0, 0.5, 10], [0, 0, -1]], ground: () => [1, 0, 1], turn: () => said.push('look'), nearer() {} } }
  const finger = { x: 0, y: 0, x0: 0, y0: 0, far: 0, button: 0, touch: false, down: true, fresh: true, since: performance.now() }, frame = (o = {}, look = [0, 0], ...others) => { Object.assign(finger, o); homes.point(0.016, { pointers: [finger, ...others], look, scroll: 0, squeeze: 0 }); finger.fresh = false }
  return { homes, said, desk, finger, frame, waits: ms => { finger.since -= ms }, news: () => said.splice(0) }
}

test('whatever stands in front gets the press: who sits at a desk is behind it', () => {
  let r = room({ robot: 6 }); assert.equal(r.homes.under(0, 0).hit?.piece, r.desk); assert.equal(r.homes.under(0, 0).who, null); r = room({ robot: 4 }); assert.equal(r.homes.under(0, 0).who?.id, 'bo'); assert.equal(r.homes.under(0, 0).hit, null)
  r = room({ robot: 6, things: false }); assert.equal(r.homes.under(0, 0).who?.id, 'bo', 'nothing in the way: the robot'); assert.equal(room({ robot: -3, things: false }).homes.under(0, 0).who, null, 'who is behind the eye is not under the pointer')
})
test('a press on a thing of mine uses it, and offers to move it; in the room of somebody else it only uses it', () => {
  let r = room(); r.homes.tap(0, 0); assert.deepEqual(r.news(), ['offer desk', 'use desk']); r = room({ mine: false }); r.homes.tap(0, 0); assert.deepEqual(r.news(), ['offer nothing', 'use desk'])
  r = room({ things: false, robot: -99 }); r.homes.tap(0, 0); assert.deepEqual(r.news(), ['offer nothing', 'walk'], 'whoever walks on does not want to move it')
})
test('whoever holds it for a moment has it in the hand; a trembling finger still holds it', () => {
  for (const touch of [false, true]) {
    const r = room(); r.frame({ touch }); assert.deepEqual(r.news(), []); r.waits(300); r.frame({ x: touch ? 0.012 : 0.004, far: 0.2 }); assert.deepEqual(r.news(), [], 'not at once'); r.waits(300); r.frame(); assert.deepEqual(r.news(), ['change desk', 'choose desk'])
    r.frame({ x: 0.1, y: 0.1 }); assert.deepEqual(r.news(), ['take desk', 'move']); r.frame({ down: false, ended: true }); assert.deepEqual(r.news(), ['move', 'put'])
  }
  // let go without a pull: it is chosen, and it does not turn
  const r = room(); r.frame(); r.waits(600); r.frame(); r.news(); r.frame({ down: false, ended: true }); assert.deepEqual(r.news(), ['sound snap'])
})
test('who pulls at once turns the room, and nobody holds the things of others', () => {
  let r = room(); r.frame(); r.frame({ x: 0.05 }, [0.05, 0]); r.waits(900); r.frame({}, [0.01, 0]); assert.deepEqual(r.news(), ['look', 'look']); r = room({ mine: false }); r.frame(); r.waits(900); r.frame(); assert.deepEqual(r.news(), [])
  r = room({ robot: 4 }); r.frame(); r.waits(900); r.frame(); assert.deepEqual(r.news(), [], 'a robot in front is not furniture'); r = room(); r.frame({ button: 2 }); r.waits(900); r.frame(); assert.deepEqual(r.news(), [])
})

test('the shelf comes up under what one holds, and the room steps aside only when they let go', () => {
  const r = room(), low = v => { r.homes.ui.low = v; r.homes.fit(); return r.homes.room.view.free.bottom }, was = low(74); r.frame(); r.waits(600); r.frame(); assert.equal(low(300), was); r.frame({ x: 0.1 }); assert.equal(low(300), was, 'it is in the hand'); r.frame({ down: false, ended: true }); assert.ok(low(300) > was + 0.1)
  // held, and then ended with Esc: the next time that somebody furnishes, the room steps aside at once
  const q = room(); low(74); q.frame(); q.waits(600); q.frame(); q.homes.hand.on = false; q.frame({ down: false, ended: true, far: 1 }); assert.equal(q.homes.grip, null)
})
test('a second finger means the room, not the thing', () => {
  const two = { x: 0.3, y: 0.3, down: true, touch: true, far: 0 }; let r = room(); r.frame({ touch: true }); r.waits(600); r.frame({}, [0, 0], two); r.waits(600); r.frame({}, [0, 0], two); assert.deepEqual(r.news(), []); r = room(); r.frame({ touch: true }); r.waits(600); r.frame(); r.news(); r.frame({}, [0, 0], two); r.frame({ down: false, ended: true }); assert.deepEqual(r.news(), [], 'it is not turned and not put down')
})

// the screens of the room: what stands beside a thing
function screens() {
  const said = [], el = document.createElement('div'); el.hidden = true; const ui = Object.create(Ui.prototype); Object.defineProperties(ui, { hand: { value: { chosen: null, held: null, choose(p) { this.chosen = p }, turn: () => said.push('turn'), away: p => said.push(`away ${p.id}`) } } })
  Object.assign(ui, { tool: el, touched: null, furnishing: false, homes: { kits: { near: null, use: p => said.push(`use ${p.id}`) }, room: { play: { jump: () => said.push('jump') } } }, furnish(on) { this.furnishing = on; said.push(on ? 'furnish' : 'done') }, /* (drawn anew each time: this page cannot change what is there) */ tools() { el.replaceChildren(); Ui.prototype.tools.call(this) } }); return { ui, el, said, button: name => all(el, 'button').find(b => says(b) === name) }
}
test('"Move it" stands at the thing for some seconds, and brings one to it: drag it, turn it, put it away', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const { ui, el, said, button } = screens(), sofa = { id: 'sofa', on: 'floor' }; ui.touch(sofa); assert.equal(el.hidden, false); assert.equal(says(el), 'Move it'); t.mock.timers.tick(5900); assert.equal(el.hidden, false); t.mock.timers.tick(200); assert.equal(el.hidden, true, 'it does not stay for ever')
  ui.touch(sofa); press(button('Move it')); assert.deepEqual(said.splice(0), ['furnish', 'jump']); assert.equal(ui.hand.chosen, sofa); ui.tools(); assert.equal(says(el), 'Drag it, or Turn Put away'); press(button('Turn')); press(button('Put away')); assert.deepEqual(said.splice(0), ['turn', 'away sofa'])
  ui.dragged = true; ui.tools(); assert.equal(says(el), 'Turn Put away', 'who has done it once knows it'); ui.hand.chosen = { id: 'poster', on: 'wall' }; ui.tools(); assert.equal(says(el), 'Put away', 'what hangs on a wall is not turned'); ui.hand.held = {}; ui.tools(); assert.equal(el.hidden, true)
})
test('a thing that is still being put together says how far it is, and offers the next part to whoever has one', () => {
  const { ui, el, said, button } = screens(), { kits } = ui.homes, pool = { id: 'pool', on: 'floor', kit: { has: 2, needs: 8, waits: 0 } }, now = () => { ui.tools(); return says(el) }; ui.homes.mine = true; assert.equal(now(), ''); assert.equal(el.hidden, true)
  kits.near = pool; assert.equal(now(), '2 of 8 parts Finish something to get the next one.'); assert.equal(el.hidden, false); pool.kit.has = 0; assert.match(now(), /to get the first one\.$/); Object.assign(pool.kit, { has: 2, waits: 3 }); assert.equal(now(), '2 of 8 parts Put in part 3'); press(button('Put in part 3')); assert.deepEqual(said.splice(0), ['use pool'])
  // whoever has touched it can move it, too; it is a sign there, not the word
  ui.touch(pool); assert.equal(now(), '2 of 8 parts Put in part 3'); press(all(el, 'button').at(-1)); assert.deepEqual(said.splice(0), ['furnish', 'jump']); ui.furnishing = false; ui.touch(null)
  // in the room of somebody else there is nothing to do; and one that stands is a thing like all others
  ui.homes.mine = false; assert.equal(now(), '2 of 8 parts'); pool.kit.over = true; assert.equal(now(), ''); assert.equal(el.hidden, true)
})
test('nothing is offered for a thing that is gone', () => { const { ui, el } = screens(), p = { id: 'cone', on: 'floor' }; ui.touch(p); p.gone = true; ui.tools(); assert.equal(el.hidden, true); ui.touch(null) })
test('while the doors shut nobody furnishes any more', () => { const { ui, said } = screens(); delete ui.furnish; ui.leaving = true; ui.homes.mine = true; ui.change({ id: 'sofa', on: 'floor' }); assert.deepEqual([ui.furnishing, ui.hand.chosen, said], [false, null, []]) })
test('"Move it" stands at the foot of the thing itself, also when that stands on a table', () => {
  const { ui, el } = screens(), at = []; Object.assign(ui, { words: [], low: 74, soon() {}, project: q => { at.push(q); return [500, 400, 0] } }); Object.assign(el, { offsetWidth: 100, offsetHeight: 40 }); ui.homes.room.under = () => 0.8
  for (const more of [{ small: true, on: 'small' }, { on: 'floor' }]) { ui.touch({ id: 'mug', at: [2, 0.95, 3], thing: { lo: [0, 0.01, 0], hi: [1, 1, 1] }, ...more }); ui.frame() } assert.deepEqual(at, [[2, 0.81, 3], [2, 0.01, 3]], 'and it does not jump when the thing does'); assert.match(el.style.transform, /^translate\(500px, 416px\) translate\(-50%, 0\)$/); ui.touch(null)
})
test('a robot that something stops goes no further after a moment: it does not run against it for a quarter of a minute', async () => {
  const { Walker } = await import('../public/home/me.js'), { Ways } = await import('../public/home/ways.js'), wall = { at: [4, 0, 3], turn: 0, thing: { cells: { n: [2, 12, 60], from: [-0.1, 0, -3], data: new Uint8Array(2 * 12 * 60).fill(255) } } }, ways = new Ways(8, 6).build([wall]), set = () => {}
  const me = new Walker({ scene: { add() {} }, ways, within: (x, z) => [x, z] }, { group: { position: { set }, rotation: { set } }, play() {}, hop() {}, feel() {}, update() {} }), go = (a, b) => { let t = 0, there = false; me.at(...a); me.go(...b, { then: () => { there = true } }); for (; !there && t < 16; t += 1 / 60) me.update(1 / 60); return t }
  assert.ok(go([1, 1], [3, 1]) < 1.6); assert.ok(Math.hypot(me.pos.x - 3, me.pos.z - 1) < 0.1, 'nothing in the way: there it is'); ways.way = (a, b) => [a, b]; const t = go([1, 3], [7, 3]); assert.ok(t > 1 && t < 2.6, `${t} s`); assert.ok(me.pos.x > 3 && me.pos.x < 4 && me.mode === 'walk', 'before the wall')
})
test('whoever comes out of their room and stands still is seen by the others where they stand: the office hears it again', async () => {
  const { Together } = await import('../public/house/together.js'), heard = [], link = { me: 'me', walking: true, state: 'live', step: m => heard.push(m), on() {} }, me = { mode: 'walk', floor: 2, pos: { x: 1, y: 13, z: 3 }, up: 0, jump: 0, turn: 0.5, busy: 0, speed: 0, real: 0 }, stage = { link, game: { me }, launch: {}, house: { rise: 6.5 }, hands: {}, picture: { size() {} } }, t = stage.together = new Together(stage, link)
  const stand = () => { for (let i = 0; i < 20; i++) t.say(0.1) }, homes = Object.assign(Object.create(Homes.prototype), { stage, on: true, was: {}, offs: [], hand: {}, close() {} }), removed = []; Object.assign(globalThis, { removeEventListener() {} }); document.body.classList = { remove: c => removed.push(c) }
  stand(); assert.equal(heard.length, 1, 'once is enough for whoever stands still'); assert.equal(heard[0].f, 2); heard.push({ f: -1 }) /* (their own room says this) */; homes.leave(); assert.deepEqual(removed, ['in-room']); stand(); assert.equal(heard.length, 3); assert.deepEqual(heard[2], heard[0])
})
