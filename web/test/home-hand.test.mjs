// SPDX-License-Identifier: Apache-2.0
// Furnishing (web/public/home/hand.js, play.js): in whatever order somebody does things and however quickly, the office has exactly what stands in the room, what was put away is gone, and
// undo brings back what was there. The room is a real one with real things of the shop; only the graphics card and the sound are missing.
//   node --test web/test/home-hand.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { HOUSE } from '../demo/house.js'
const web = new URL('../public/', import.meta.url), build = f => new URL(`vendor/three/build/${f}.js`, web).href, pen = () => new Proxy(() => {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : pen(), apply: () => pen(), set: () => true })
registerHooks({ resolve: (name, at, next) => next({ three: build('three.webgpu'), 'three/webgpu': build('three.webgpu'), 'three/tsl': build('three.tsl') }[name] ?? (name.startsWith('three/addons/') ? new URL(`vendor/three/examples/jsm/${name.slice(13)}`, web).href : name), at) })
Object.assign(globalThis, { location: { search: '?tier=desk', href: 'http://localhost/' }, self: globalThis, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {} }), document: { createElement: () => ({ getContext: pen }), body: { dataset: {} }, documentElement: { classList: { contains: () => false } } }, fetch: async u => new Response(readFileSync(u)), createImageBitmap: async () => ({ width: 8, height: 8 }), Worker: class { postMessage() {} terminate() {} } })
const renderer = new Proxy({ backend: { isWebGPUBackend: true }, coordinateSystem: 2001, xr: {}, library: {}, _pipelines: { caches: new Map() }, hasInitialized: () => true, getClearColor: c => c, getSize: v => v.set(1280, 800), getDrawingBufferSize: v => v.set(1280, 800) }, { get: (o, k) => o[k] ?? (() => null), set: (o, k, v) => { o[k] = v; return true } })
const T = await import('three/webgpu'), { Room } = await import('../public/home/room.js'), { Hand } = await import('../public/home/hand.js'), IDS = ['cone', 'duck', 'printer', 'rug', 'todo', 'sofa-keys', 'mug-tub', 'rack'], DESK = ['box-desk', 16, 11, 0], same = l => l.map(q => q.join()).sort()

// my room with a desk, and the office that writes down what it hears of it
async function mine() {
  const office = { size: 'monolith', wall: 'own', floor: 'own', readme: '', things: [DESK] }, link = { me: 'me', feed: { shop: HOUSE.shop, homes: { me: office } }, act: async (_, { home }) => { Object.assign(office, structuredClone(home)); return { ok: true } } }, room = new Room({ picture: { renderer }, link }, office.size), hand = new Hand({ room, link, mine: true, readme: '', ui: null, back: () => assert.fail('the office says no') })
  room.sounds = { play() {}, end() {} }; await room.load(['box-desk', ...IDS]); room.setHour('day'); await room.set(office); hand.start(); const me = room.join({ group: new T.Group(), play() {}, hop() {}, feel() {}, update() {} }, { id: 'me', me: true }).at(3, 6), pass = async s => { for (let t = 0; t < s; t += 1 / 60) { hand.update(1 / 60); room.play.update(1 / 60); me.update(1 / 60, [0, 0], false); await null } }
  // everything has come to rest: what one sees, what the office has, nothing is half on its way, and my robot stands in nothing
  const rest = async why => { await pass(2.8) /* (it lands, and then everything around it jumps) */; const seen = room.many.all.filter(p => !p.ghost); assert.deepEqual(seen.filter(p => p.gone).map(p => p.id), [], `${why}: it should be gone`); assert.deepEqual(same(office.things), same(seen.map(p => [p.id, ...p.q])), `${why}: the office has something else`); for (const p of seen) { assert.ok(Math.abs(p.squash - 1) < 1e-6 && Math.hypot(p.at[0] - p.q[0] / 4, p.at[2] - p.q[1] / 4) < 1e-6, `${why}: ${p.id} is not at rest`) } const at = [me.pos.x, me.pos.z], out = room.ways.settle(...at, me.jump); if (room.ways.nearest(...at).some((v, i) => Math.abs(v - at[i]) > 1e-6)) assert.ok(Math.hypot(out[0] - at[0], out[1] - at[1]) < 0.06, `${why}: my robot stands in something`); return seen.map(p => p.id).sort() }
  return { me, room, hand, office, pass, rest, of: id => room.many.all.find(p => p.id === id) }
}

test('a thing that somebody takes back at once is back on the shelf: at whatever moment of its landing', async () => {
  const { hand, room, pass, rest } = await mine(); for (let late = 0; late < 1.5; late += 0.05) {
    hand.add('cone'); await pass(late); assert.ok(hand.undo()); assert.deepEqual(await rest(`undo after ${late.toFixed(2)} s`), ['box-desk']); const p = hand.add('duck'); await pass(late); hand.away(p); assert.deepEqual(await rest(`put away after ${late.toFixed(2)} s`), ['box-desk'])
    // bought: it comes down with its whole weight
    const q = hand.add('printer', { ghost: true }); hand.bought(q); room.play.land(q, { heavy: 1, done: () => room.play.wave(q) }); await pass(late); hand.away(q); assert.deepEqual(await rest(`bought, and put away after ${late.toFixed(2)} s`), ['box-desk'])
  }
})
test('undo right after "Put away" brings it back, and once more puts it away again', async () => {
  const { hand, of, pass, rest } = await mine(); for (const late of [0, 0.05, 0.1, 0.19, 0.25, 0.6]) { hand.away(of('box-desk')); await pass(late); assert.ok(hand.undo()); assert.deepEqual(await rest(`undo ${late} s after it`), ['box-desk']); assert.ok(hand.redo()); assert.deepEqual(await rest('redo'), []); assert.ok(hand.undo()); assert.deepEqual(await rest('undo'), ['box-desk']) }
})
test('a thing that is taken while it still glides to its place stays where one puts it down', async () => {
  const { hand, of, pass, rest } = await mine(), p = of('box-desk'); for (const late of [0, 0.05, 0.15, 0.3]) { hand.choose(p); hand.nudge(late < 0.1 ? 12 : -12, 0); await pass(late); hand.take(p, [p.at[0], 0, p.at[2]]); hand.move(3 + late * 10, 6); await pass(0.02); hand.put(); const { q } = p; await rest(`taken after ${late} s`); assert.deepEqual([p.at[0], p.at[2]], [q[0] / 4, q[1] / 4]) }
})
test('my robot steps aside from whatever comes down on it: also twice in a row, also when undo or the arrows bring it', async () => {
  const { hand, me, office, pass, rest, room } = await mine(), on = () => ({ at: [me.pos.x, 0, me.pos.z] }); for (const late of [0, 0.1, 0.2, 0.4, 0.5]) {
    me.at(5, 5); hand.add('rack', on()); await pass(late); hand.add('mug-tub', { at: [...me.back?.to ?? [me.pos.x, me.pos.z]].flatMap((v, i) => i ? [0, v] : [v]) }); await rest(`two in a row, ${late} s apart`); hand.undo(); hand.undo(); await rest('both away')
    me.at(5, 5); const p = hand.add('rack', { at: [5, 0, 2.5] }); await rest('beside it'); hand.choose(p); for (let i = 0; i < 9; i++) { hand.nudge(0, 1); await pass(late) } await rest('pushed onto it'); hand.away(p); await rest('away'); me.at(p.at[0], p.at[2]); hand.undo(); await rest('undo brings it back'); assert.equal(office.things.length, 2); hand.away(room.many.all.find(p => p.id === 'rack')); await rest('empty')
  }
  // whoever stands on the table stays there when something else comes, and beside it nobody hops for nothing
  const desk = room.many.all.find(p => p.id === 'box-desk'), top = desk.thing.hi[1]; me.at(desk.at[0], desk.at[2]); me.jump = top; hand.add('cone', { at: [9, 0, 7] }); await rest('on the table'); assert.ok(Math.hypot(me.pos.x - desk.at[0], me.pos.z - desk.at[2]) < 0.01 && me.jump > 0.3, `${me.jump}`)
})
test('somebody does anything in any order: in the end the office has what stands there', async () => {
  const { hand, room, pass, rest } = await mine(); let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, any = l => l[Math.floor(rnd() * l.length)], here = () => any(room.many.all.filter(p => !p.gone && !p.ghost)), ACTS = {
    add: () => room.many.all.length < 24 && hand.add(any(IDS), rnd() < 0.5 ? { at: [rnd() * 14, 0, rnd() * 9] } : {}), try: () => hand.add(any(IDS), { ghost: true }), buy: () => { const p = room.many.all.find(p => p.ghost && !p.gone); if (p) { hand.remember(); hand.bought(p); room.play.land(p, { done: () => room.play.wave(p) }) } }, undo: () => hand.undo(), redo: () => hand.redo(), away: () => { const p = here(); if (p) hand.away(p) }, turn: () => { hand.choose(here() ?? null); hand.turn(any([1, -1])) }, nudge: () => { hand.choose(here() ?? null); hand.nudge(any([1, -1, 0]), any([1, -1, 0])) },
    drag: async () => { const p = here(); if (!p) return; hand.take(p, [p.at[0], 0, p.at[2]]); await pass(rnd() * 0.2); hand.move(rnd() * 18 - 2, rnd() * 13 - 2); await pass(rnd() * 0.3); if (rnd() < 0.2) hand.turn(1); if (rnd() < 0.2) hand.cancel(); else hand.put() }, dress: () => hand.dress(any(['own', 'paint', 'ply']), null), tap: () => { const p = here(); if (p) room.play.squash(p) } }
  for (let round = 0; round < 120; round++) { const did = []; for (let i = 0; i < 12; i++) { const k = any(Object.keys(ACTS)); did.push(k); await ACTS[k](); await pass(rnd() ** 2 * 0.5) } hand.stop(); await rest(`round ${round}: ${did.join(' ')}`); hand.start() }
})
test('whoever runs and jumps against something tall does not get into it', async () => {
  const { me, room } = await mine(), x = 6, z = 4; await room.set({ size: 'monolith', wall: 'own', floor: 'own', things: [['rack', x * 4, z * 4, 0]] }); const { ways } = room; let runs = 0, deepest = 0
  for (let a = 0; a < 16; a++) for (const late of [0, 0.15, 0.3]) {
    const go = [Math.cos(a * Math.PI / 8), Math.sin(a * Math.PI / 8)], from = [x - go[0] * 1.5, z - go[1] * 1.5]; if (!ways.free(...from)) continue; runs++; me.at(...from); me.v = [0, 0]; let up = false
    for (let t = 0; t < 1.2; t += 1 / 60) { if (!up && t >= late) { up = true; me.hop() } me.walk(1 / 60, go, true); const [i, j] = ways.at(me.pos.x, me.pos.z); for (let q = Math.max(0, j - 3); q <= Math.min(ways.nz - 1, j + 3); q++) for (let p = Math.max(0, i - 3); p <= Math.min(ways.nx - 1, i + 3); p++) if (ways.hard[q * ways.nx + p] && ways.tall[q * ways.nx + p] > me.jump + 0.06) deepest = Math.max(deepest, 0.27 - Math.hypot(me.pos.x - (p + 0.5) * 0.1, me.pos.z - (q + 0.5) * 0.1)) }
  } assert.ok(runs > 20, `${runs}`); assert.ok(deepest < 0.12, `${deepest.toFixed(2)} m of my robot are in it`)
})
