// SPDX-License-Identifier: Apache-2.0
// Whoever looks into the rooms of others opens one after the other. What a room asked the graphics card for goes back when one leaves (web/public/home/room.js,
// free): else a phone is full after thirty doors. No graphics card here: three.js writes down whatever is made, and whatever is given back.
//   node --test web/test/home-free.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { HOMES } from '../demo/homes.js'
import { HOUSE } from '../demo/house.js'
const web = new URL('../public/', import.meta.url), build = f => new URL(`vendor/three/build/${f}.js`, web).href, back = new Set(); let made = null
Object.assign(globalThis, { made_: o => { made?.push(o) }, back_: o => { back.add(o) } })
registerHooks({
  resolve: (name, at, next) => next({ three: build('three.webgpu'), 'three/webgpu': build('three.webgpu'), 'three/tsl': build('three.tsl') }[name] ?? (name.startsWith('three/addons/') ? new URL(`vendor/three/examples/jsm/${name.slice(13)}`, web).href : name), at),
  load: (url, how, next) => { const file = next(url, how); if (url !== build('three.core')) return file; const source = String(file.source).replace('class EventDispatcher {', '$& constructor() { globalThis.made_(this) }').replace('\tdispatchEvent( event ) {', "$& if (event.type === 'dispose') globalThis.back_(this);"); assert.ok(/made_[^]*back_/.test(source), 'three.js looks different now'); return { ...file, source } }
})
// (a page without anything: a pen that draws nothing, a worker that never answers, a renderer that says yes)
const pen = () => new Proxy(() => {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : pen(), apply: () => pen(), set: () => true }), told = []
Object.assign(globalThis, { location: { search: '?tier=desk', href: 'http://localhost/' }, self: globalThis, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {} }), document: { createElement: () => ({ getContext: pen }), body: { dataset: {} }, documentElement: { classList: { contains: () => false } } }, fetch: async u => new Response(readFileSync(u)), createImageBitmap: async () => ({ width: 8, height: 8 }), Worker: class { postMessage(m) { told.push(m) } terminate() {} } })
const renderer = new Proxy({ backend: { isWebGPUBackend: true }, coordinateSystem: 2001, xr: {}, library: {}, _pipelines: { caches: new Map() }, hasInitialized: () => true, getClearColor: c => c, getSize: v => v.set(1280, 800), getDrawingBufferSize: v => v.set(1280, 800) }, { get: (o, k) => o[k] ?? (() => null), set: (o, k, v) => { o[k] = v; return true } })
const T = await import('three/webgpu'), { Room } = await import('../public/home/room.js'), { Kits } = await import('../public/home/kits.js'), { Outfits } = await import('../public/office/outfits.js'), { CAST: [ONE] } = await import('../public/office/crowd.js')

test('whatever a room asked the graphics card for, it gives back when one leaves', async () => {
  const stage = { picture: { renderer }, link: { feed: { shop: HOUSE.shop } } }, visit = async who => { const home = HOMES[who], room = new Room(stage, home.size); await room.load(home.things.map(t => t[0])); room.setHour('evening'); await room.set(home); room.pictures(); room.ball(); room.ball(); for (let i = 0; i < 6; i++) room.bring('cone', [i, i, 0]); room.free() }
  // (the first ones bring what stays for the whole page: the wood and the plaster, the things, the clouds)
  for (const who of ['ben', 'eve']) await visit(who); made = []; for (const who of ['cleo', 'ada', 'eve']) await visit(who); const all = made; made = null
  const is = { paints: o => o.isMaterial, shapes: o => o.isBufferGeometry, pictures: o => o.isTexture && (o.image || o.renderTarget), targets: o => o.isRenderTarget }
  for (const [what, of] of Object.entries(is)) { const l = all.filter(of), left = l.filter(o => !back.has(o) && !back.has(o.renderTarget)); assert.ok(l.length > 12, `${l.length} ${what}: does it still look at them?`); assert.deepEqual(left.map(o => `${o.type} ${o.name}`), [], `${left.length} of ${l.length} ${what} stay`) }
})

test('a room in which things are still being put together: each has its box, a finished one loses it, and all of it is given back, too', async () => {
  const stage = { picture: { renderer }, link: { feed: { shop: HOUSE.shop } } }, visit = async then => {
    const home = HOMES.ada, state = { kits: { tree: [3, 7], mainframe: [0, 12], board: [2, 4], fireplace: [4, 7] } }, room = new Room(stage, home.size), homes = { room, mine: false, person: 'ada', homeOf: () => state }, kits = room.kits = new Kits(homes)
    await room.load([...home.things.map(t => t[0]), 'kit-box']); kits.ready(); room.setHour('day'); await room.set(home); room.pictures(); then?.({ room, kits, state }); room.free()
  }
  await visit(({ room, kits, state }) => {
    const { all, beside } = room.many, of = id => all.filter(p => p.id === id), run = s => { for (let i = 0; i < s * 20; i++) room.play.update(0.05) }; assert.deepEqual(beside.map(b => b.of.id).sort(), ['board', 'fireplace', 'mainframe', 'tree'], 'one box for each kind, also where there are two of it')
    for (const p of all) assert.equal(!!p.kit, p.id in state.kits, p.id); const [tree] = of('tree'), { lo, hi } = tree.thing; assert.ok(Math.abs(tree.kit.cut - (lo[1] + (hi[1] - lo[1]) * 3 / 7)) < 1e-6, 'so high it stands'); for (const p of of('mainframe')) assert.ok(p.kit.cut < p.thing.lo[1], 'nothing of it yet')
    state.kits = { ...state.kits, tree: [4, 7] }; delete state.kits.fireplace; kits.look(); run(3); assert.ok(Math.abs(tree.kit.cut - (lo[1] + (hi[1] - lo[1]) * 4 / 7)) < 1e-6, 'one part higher'); assert.equal(of('fireplace')[0].kit, null, 'it stands'); assert.ok(!beside.some(b => !b.over && b.of.id === 'fireplace'))
  })
  made = []; for (let i = 0; i < 2; i++) await visit(); const all = made; made = null
  for (const [what, of] of [['paints', o => o.isMaterial], ['shapes', o => o.isBufferGeometry], ['pictures', o => o.isTexture && (o.image || o.renderTarget)]]) { const l = all.filter(of), left = l.filter(o => !back.has(o) && !back.has(o.renderTarget)); assert.ok(l.length > 12, `${l.length} ${what}`); assert.deepEqual(left.map(o => `${o.type} ${o.name}`), [], `${left.length} of ${l.length} ${what} stay`) }
})

test('a suit that everybody goes on asking for while it is sewn is not sewn again', () => {
  const paint = () => new T.Material(), n = 3, body = { g: new T.BufferGeometry(), bones: [], tall: 1 }; for (const [k, size] of [['position', 3], ['normal', 4], ['skinIndex', 4], ['skinWeight', 4], ['tint', 4], ['surf', 4]]) body.g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * size), size)); body.g.setIndex([0, 1, 2])
  const tailor = new Outfits({ kit: { skin: paint, models: { [ONE]: body } }, people: { crowd: { skin: paint } } }), who = { cast: 0 }, sewn = () => told.filter(m => m.job).map(m => [m.what, m.id]), frame = () => { const m = tailor.wears(who, 'dino'); tailor.end(); return m }; told.length = 0; tailor.hears({ can: { dino: {} } }); tailor.ready = true
  for (let i = 0; i < 5; i++) assert.equal(frame(), null); assert.deepEqual(sewn(), [['dino', ONE]]); const l = size => new Float32Array(n * size); tailor.hears({ job: 1, suit: { pos: l(3), nrm: l(4), jnt: l(4), wgt: l(4), tint: l(4), surf: l(4), uv: l(2), pat: l(4), idx: new Uint32Array([0, 1, 2]), top: 1 }, crowd: [] })
  for (let i = 0; i < 5; i++) assert.equal(frame()?.what, 'dino'); assert.deepEqual(sewn(), [['dino', ONE]])
})
