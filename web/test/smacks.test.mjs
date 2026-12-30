// SPDX-License-Identifier: Apache-2.0
// The tap for somebody who is late (public/office/smacks.js): which thing it is, and when a visitor may do it by themselves. No browser.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { seen, star } from '../public/office/boom.js'
import { SHOULDER } from '../public/office/grip.js'
import { SOUNDS } from '../public/office/smack-sounds.js'
import { DOES, FREE, LATE, Smacks, carried, impatient } from '../public/office/smacks.js'

const at = (x, z) => ({ x, y: 0, z, distanceTo(o) { return Math.hypot(this.x - o.x, this.z - o.z) }, clone() { return at(this.x, this.z) } })
// a hand that holds things, and a robot that writes down what it does
const robot = () => { const did = [], held = []; return { did, held, group: { rotation: { y: 0 } }, play: n => did.push(n), hop: n => did.push(`hop ${n}`), feel: n => did.push(n), bone: { hand: { add: m => { held.push(m); m.removeFromParent = () => held.splice(held.indexOf(m), 1) } } } } }
function office({ late = true, smack = true } = {}) {
  const said = [], heard = [], props = Object.fromEntries(Object.keys(DOES).map(k => [k, {}])), me = { pos: at(0, 0), turn: 1, mode: 'sit', busy: 0, robot: robot() }, ben = { soul: { id: 'ben' }, worn: { smack: 'smack-pan' }, at: at(1, 0.5), robot: robot(), clip: 'talk' }, mine = { you: true, robot: me.robot, at: me.pos }
  const stage = { kit: { props, thing: n => ({ name: n, visible: true, quaternion: { fromArray(q) { this.is = q } }, scale: { x: 1, setScalar(v) { this.x = v } } }) }, people: { mine, staff: { queue: [{ p: ben, waits: [{ cost: { late } }] }] } }, game: { me, mode: 'me' }, launch: { film: false, state: 'ground' }, link: { has: f => f === 'smack' && smack },
    office: { busy: false, worn: () => ({ smack: 'smack-anvil' }) }, names: { say: (p, t) => said.push([p.soul?.id ?? 'me', t]), jokes(...l) { this.say(...l) }, top: () => at(0, 0) }, noise: { smack: w => heard.push(w) }, bits: { burst() {}, trail() {} } }
  const smacks = new Smacks(stage), run = s => { for (let i = 0; i < s * 20; i++) smacks.update(0.05) }; return { stage, smacks, run, said, heard, me, ben, mine }
}

test('everybody taps with the thing they carry; what this page has no shape for is the keyboard, which everybody has', () => {
  const props = { [FREE]: 1, 'smack-pan': 1 }
  assert.equal(carried({ smack: 'smack-pan' }, props), 'smack-pan'); assert.equal(carried({ hat: 'cap' }, props), FREE); assert.equal(carried(undefined, props), FREE); assert.equal(carried({ smack: 'somebody-elses' }, props), FREE)
  // the shop of the office sells these, the first one is free, and each does something of its own
  const shop = [...readFileSync(new URL('../../server/catalog/default.yaml', import.meta.url), 'utf8').matchAll(/\{ id: (smack-\w+),.*?price: (\d+)/g)].map(m => [m[1], +m[2]])
  assert.deepEqual(shop.map(s => s[0]).sort(), Object.keys(DOES).sort()); assert.equal(shop.find(s => s[0] === FREE)[1], 0); const all = Object.values(DOES), differ = f => assert.equal(new Set(all.map(f)).size, all.length); differ(d => JSON.stringify(d.bits)); differ(d => d.word); differ(d => d.says.join()); assert.deepEqual(Object.keys(SOUNDS).sort(), Object.keys(DOES).sort(), 'and sounds like itself')
  for (const d of all) { assert.ok(d.word.length <= 15 && d.word === d.word.toUpperCase(), d.word); assert.equal(d.tint.length, 2); assert.equal(d.says.length, 3) }
})

test('my own tap: the thing is in my hand while the arm swings, then it lands, once', () => {
  const o = office({ late: false }); o.smacks.tap(o.mine, o.ben); assert.deepEqual(o.me.robot.did, ['smack']); assert.equal(o.me.robot.held[0].name, 'smack-anvil'); assert.deepEqual(o.heard, [])
  o.run(0.55); const big = o.me.robot.held[0].scale; assert.ok(big.x > 1.8, `it has grown when it lands: ${big.x}`); o.run(0.15); assert.deepEqual(o.heard, ['smack-anvil']); assert.ok(o.ben.robot.did.includes('surprised')); assert.equal(o.me.turn, 1 - SHOULDER, 'the arm is beside the body: I turn, so it comes down on them')
  o.run(0.8); assert.deepEqual(o.said, [['ben', 'oof!']]); o.run(1.2); assert.ok(o.ben.robot.did.includes('joy'), 'and it is funny'); assert.deepEqual([o.me.robot.held.length, o.heard.length, big.x, o.smacks.swings.length], [0, 1, 1, 0]); assert.equal(o.me.turn, 1, 'and look at them again'); o.smacks.tap(o.mine, o.ben); assert.equal(o.smacks.pool.length, 1, 'the same thing again, not a new one')
})

test('who waits too long says a word first, then taps me; the same one not again for five minutes', () => {
  const o = office(); o.run(2); assert.deepEqual([o.said, o.heard], [[], []], 'one may sit down in peace'); o.run(0.7); assert.deepEqual(o.said, [['ben', LATE[0]]]); assert.deepEqual(o.heard, [])
  o.run(1.2); const { rotation } = o.ben.robot.group; o.run(0.5); assert.equal(rotation.y, -SHOULDER, 'a visitor turns too'); o.run(1.3); assert.equal(rotation.y, 0); assert.deepEqual(o.heard, ['smack-pan']); assert.ok(o.me.robot.did.includes('surprised')); o.run(279); assert.equal(o.heard.length, 1); o.run(40); assert.equal(o.heard.length, 2)
})

test('nobody taps me who is in time, on the way, or far; nor while I read, in a film, in space, or where the office has it off', () => {
  const quiet = (change, o = office(change instanceof Function ? {} : change)) => { if (change instanceof Function) change(o); o.run(20); assert.deepEqual([o.said, o.heard], [[], []], String(change)) }
  quiet({ late: false }); quiet({ smack: false }); quiet(o => { o.ben.trip = {} }); quiet(o => { o.ben.at = at(4, 0) }); quiet(o => { o.ben.remote = {} }); quiet(o => { o.stage.office.busy = true }); quiet(o => { o.stage.launch.film = [] }); quiet(o => { o.stage.launch.state = 'space' }); quiet(o => { o.me.mode = 'slide' }); quiet(o => { o.stage.people.staff.queue = [] })
  quiet(o => { o.me.busy = 9; o.me.act = 'wave' }); const bored = office(); bored.me.busy = 4.6; bored.run(20); assert.equal(bored.heard.length, 1, 'my robot dances by itself: that does not count')
  // I open the question while the word still hangs in the air: no tap
  const o = office(); o.run(2.7); assert.equal(o.said.length, 1); o.stage.office.busy = true; o.run(5); assert.deepEqual(o.heard, [])
})

test('of two who are late the first one goes first, and there is a pause between them', () => {
  const o = office(), cleo = { ...o.ben, soul: { id: 'cleo' }, worn: {}, at: at(-1, 0.4), robot: robot() }; o.stage.people.staff.queue.push({ p: cleo, waits: [{ cost: { late: true } }] })
  o.run(30); assert.deepEqual(o.heard, ['smack-pan']); o.run(30); assert.deepEqual(o.heard, ['smack-pan', FREE]); assert.equal(impatient(o.stage.people.staff.queue, o.me.pos, o.smacks.t, o.smacks.last), null)
})

test('an anvil presses them as flat as a coin, and then they are as they were', () => {
  const o = office({ late: false }), scale = { x: 1, y: 1, z: 1 }, step = () => { Object.assign(scale, { x: 1, y: 1, z: 1 }); o.smacks.update(0.05); return scale.y }; o.ben.robot.mesh = { scale }; o.smacks.strike(o.mine, o.ben)
  step(); step(); assert.ok(step() < 0.4 && scale.x > 1.4, `flat: ${scale.y}`); let t = 0.15; while (step() < 1 && t < 5) t += 0.05; assert.ok(t > 1 && t < 1.5, `for ${t} s`); assert.equal(o.smacks.pressed.length, 0)
})

test('the star of the word stays in its box, and stands where the hit was', () => {
  const l = star(420, 250); assert.equal(l.length, 34); assert.deepEqual(l, star(420, 250)); assert.ok(l.every(([x, y]) => x >= 0 && x <= 420 && y >= 0 && y <= 250))
  const one = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], eye = { matrixWorldInverse: { elements: one }, projectionMatrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0] } }
  assert.deepEqual(seen({ x: 0, y: 0, z: -5 }, eye), { x: 0.5, y: 0.5, front: true }); assert.ok(seen({ x: 1, y: 1, z: -5 }, eye).x > 0.5 && seen({ x: 1, y: 1, z: -5 }, eye).y < 0.5); assert.equal(seen({ x: 0, y: 0, z: 5 }, eye).front, false)
})
