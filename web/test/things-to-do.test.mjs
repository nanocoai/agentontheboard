// SPDX-License-Identifier: Apache-2.0
// What one can do on the floors of the teams and on the roof (public/house/hall/*.js): one gets there, a colleague in their break has a place beside it, and whatever
// one plays comes to an end. The rooms are the real ones, the stage around them is not. No browser.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
const web = new URL('../public/', import.meta.url), THREE = { three: 'build/three.webgpu.js', 'three/webgpu': 'build/three.webgpu.js', 'three/tsl': 'build/three.tsl.js' }; registerHooks({ resolve: (name, at, next) => next(THREE[name] ?? (name.startsWith('three/addons/') ? name.replace('three/addons', 'examples/jsm') : 0) ? new URL(`vendor/three/${THREE[name] ?? name.replace('three/addons', 'examples/jsm')}`, web).href : name, at) })
const pen = new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? t => ({ width: 9 * String(t).length }) : () => ({ addColorStop() {} }), set: (o, k, v) => { o[k] = v; return true } }), classes = new Set()
globalThis.document = { documentElement: { classList: { contains: c => classes.has(c) } }, createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen }), fonts: { ready: Promise.resolve() } }; globalThis.location = new URL('http://office.test/house/'); globalThis.innerWidth = 1440; globalThis.innerHeight = 900; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} })
const T = await import('three/webgpu'), { uniform, vec3 } = await import('three/tsl'), { LIFT, RISE, landOf, route, spotsFor, standable } = await import('../public/house/plan.js'), { Me } = await import('../public/house/me.js'), { readFileSync } = await import('node:fs')
const files = Object.fromEntries([...readFileSync(new URL('house/hall/all.js', web), 'utf8').matchAll(/'?([a-z-]+)'?: \(\) => import\('\.\/([a-z]+\.js)'\)/g)].map(m => [m[1], m[2]])), LOOKS = Object.keys(files).filter(k => !k.startsWith('hall-'))
const deaf = o => new Proxy(o, { get: (o, k) => k in o ? o[k] : () => {} }), robot = () => deaf({ at: new T.Vector3(), group: new T.Group(), clips: [], tiltTo: 0, gone: 0, place(x, z, turn, y) { this.at.set(x, y, z) }, play(clip) { this.clip = clip }, point(name, out = new T.Vector3()) { return out } })
/** A floor with this look, you on it, and a colleague at every place where one stands. */
async function floor(way) {
  const said = [], heard = [], sparks = [], mine = { you: true, tip: null }, scene = new T.Scene(), light = { mover: m => m, exposure: uniform(1), lamps: vec3(1), air: () => vec3(1), sun: { value: new T.Vector3(5.1, 5, 4) } }, room = { id: 0, kind: way, floor: 0 }
  const house = { n: 1, floors: 1, rise: RISE, byFloor: [[room], [room]], raised: () => 0, y: f => f * RISE, lamps() {}, power(f, k) { this.current = k }, current: 1 }, eye = { floor: 0, mode: 'floor', inTo: 0.6, go(mode, { shot } = {}) { Object.assign(this, { mode, shot }) } }
  const s = { scene, light, house, eye, kit: { make: robot }, bits: { burst: o => sparks.push(o) }, names: { jokes: (p, text) => said.push([p, text]) }, noise: deaf({ on: true, now: 1, bus: () => ({}), hiss: (...a) => heard.push(a), tone: (...a) => heard.push(a) }), smacks: { kick: 0 }, desk: null }
  const others = spotsFor(way).filter(q => !q.sit && q.desk === undefined).map((q, i) => ({ soul: { id: `p${i}`, name: 'Ada' }, state: 'around', at: new T.Vector3(q.x, q.y ?? 0, q.z), turn: q.turn ?? 0, floor: 0, robot: robot(), goal: {}, spot: q }))
  s.people = { mine, all: [mine, ...others], does: (p, clip) => p.robot.play(clip), staff: { settle: p => { p.settled = true }, by: new Map() } }; s.game = { mode: 'me', yaw: 0, visit: (to, then) => { me.at(0, to.x, to.z, to.turn); then?.() } }; const me = s.game.me = new Me(s, 'tin', 0); mine.robot = me.robot; mine.at = me.pos; mine.floor = 0
  const { Hall } = await import(new URL(`house/hall/${files[way]}`, web)), q = { f: 0, kind: way === 'roof' ? 'roof' : 'team', way }, group = new T.Group(), hall = new Hall(s, q, group), camera = new T.PerspectiveCamera(); camera.position.set(6, 9, 14)
  const run = (secs, go = [0, 0]) => { for (let t = 0; t < secs; t += 1 / 30) { s.noise.now += 1 / 30; if (me.mode === 'play') me.how.step(1 / 30, me, go); hall.update(1 / 30, camera); assert.ok(Number.isFinite(me.pos.x + me.pos.y + me.pos.z + me.turn) && me.robot.at.toArray().every(Number.isFinite), `${way}: where are you?`) } }
  return { s, me, hall, others, said, heard, sparks, run, start: a => { const { to } = a; if (to) me.at(0, to.x, to.z, to.turn ?? 0); if (to?.play) me.play(to.play(me)); else a.run ? a.run(me, a.at) : a.does(mine) } }
}
test('every look of a floor and the garden have something to do', () => { assert.deepEqual(LOOKS.sort(), ['atelier', 'canteen', 'court', 'garage', 'greenhouse', 'harbour', 'lab', 'library', 'machines', 'meet', 'roof', 'tea']) })
for (const way of LOOKS) test(`${way}: one gets to everything, it does something, and it comes to an end`, async () => {
  const { hall, others } = await floor(way), { acts } = hall; assert.ok(acts.length > 1, 'more than one thing'); assert.equal(new Set(acts.map(a => a.id)).size, acts.length, 'each has a name of its own')
  for (const a of acts) {
    const what = `${way}, ${a.id}`; assert.ok(typeof a.say === 'string' && a.say.length > 3 && a.say.length <= 28, `${what}: short words on the button: ${a.say}`); assert.ok(a.at.every(Number.isFinite), what)
    if (a.to) { const { x, z } = a.to, way_ = route(way, ...LIFT.out, x, z); assert.ok(standable(way, x, z), `${what}: one can stand at ${x} ${z}`); assert.deepEqual(way_.at(-1), [x, z], `${what}: and one gets there`); if (a.far) assert.ok(Math.hypot(a.at[0] - x, a.at[2] - z) < a.far, `${what}: and there it is offered`) }
    for (const [x, z, far] of !a.they ? [] : a.they[0].length ? a.they : [a.they]) assert.ok(others.some(p => Math.hypot(p.at.x - x, p.at.z - z) < far), `${what}: nobody ever stands at ${x} ${z} in their break (plan.js, styles.js: spots)`)
  }
  // you do each of them, one after the other; then colleagues do those that they can do
  for (const a of acts) {
    const f = await floor(way), b = f.hall.acts.find(o => o.id === a.id); f.start(b); f.run(1.5); assert.ok(f.said.length + f.heard.length + f.sparks.length > 0 || f.me.mode === 'play', `${way}, ${a.id}: nothing happens`); f.run(12)
    for (let i = 0; i < 3 && f.me.mode === 'play'; i++) { f.me.how.press?.(f.me); f.run(4) } for (const go of [[-1, 0], [0, 1], [1, 0], [0, -1]]) if (f.me.mode === 'play') f.run(6, go) /* with the keys */; assert.equal(f.me.mode, 'walk', `${way}, ${a.id}: it lets one go`); assert.ok(standable(way, f.me.pos.x, f.me.pos.z) || !!landOf(way).tail?.(f.me.pos.x, f.me.pos.z), `${way}, ${a.id}: and one stands somewhere (${f.me.pos.x.toFixed(2)} ${f.me.pos.z.toFixed(2)})`); f.run(16)
    assert.equal(f.s.house.current, 1, `${way}, ${a.id}: there is light again`); assert.ok(f.hall.flying.length < 3, `${way}, ${a.id}: ${f.hall.flying.length} things still fly`); assert.ok(['floor', 'shot'].includes(f.s.eye.mode)); assert.equal(f.s.eye.mode, 'floor', `${way}, ${a.id}: the camera comes back`)
    for (const [, text] of f.said) assert.ok(text.length <= 44, `${way}, ${a.id}: too long to read in passing: ${text}`)
  }
  for (const a of acts) if (a.they) { const f = await floor(way), b = f.hall.acts.find(o => o.id === a.id), [x, z, far] = b.they[0].length ? b.they[0] : b.they, p = f.others.find(p => Math.hypot(p.at.x - x, p.at.z - z) < far); b.does(p); f.run(2); assert.ok(f.said.length + f.heard.length + f.sparks.length > 0, `${way}, ${a.id}: a colleague does it, and nothing happens`); assert.equal(f.me.mode, 'walk', 'and it does not take you along'); assert.equal(f.s.eye.mode, 'floor', 'nor your camera'); f.run(20) }
})
test('nobody swims through anybody, and one jumps in where nobody is yet', async () => {
  const { apart } = await import('../public/house/hall/swim.js'), at = (x, z) => ({ at: { x, z } }); for (const [way, id, near] of [['tea', 'dive', 0.8], ['harbour', 'swim', 1.15]]) {
    const f = await floor(way), { me } = f; f.run(0.1); const wet = f.hall.wades.filter(p => !p.you), far = p => Math.hypot(p.at.x - me.pos.x, p.at.z - me.pos.z), next = () => Math.min(...wet.map(far)); assert.ok(wet.length > 1, `${way}: nobody else is in the water`)
    f.start(f.hall.acts.find(a => a.id === id)); let first = null; for (let i = 0; i < 60 && first === null; i++) { f.run(1 / 30); if (me.how?.v) first = next() } assert.ok(first > near - 0.05, `${way}: one lands ${first?.toFixed(2)} from somebody`)
    for (const p of wet) for (let i = 0; i < 150; i++) { const d = far(p); f.run(1 / 30, d < 0.01 ? [0, 0] : [(p.at.x - me.pos.x) / d, (p.at.z - me.pos.z) / d]); if (me.mode !== 'play') break; assert.ok(next() > near * 0.85, `${way}: ${next().toFixed(2)} from somebody`) }
  }
  // between two one stays in the middle, and does not shake; whoever swims into you pushes you gently
  let q = [0.2, 0]; const two = [at(-0.5, 0), at(0.5, 0)]; for (let i = 0; i < 60; i++) q = apart(two, ...q, 1 / 60, 0.8); assert.ok(Math.hypot(...q) < 1e-6 && Math.hypot(...apart(two, ...q, 1 / 60, 0.8)) < 1e-6, `${q}`)
  q = apart([at(0, 0)], 0, 0, 1 / 60, 0.8); assert.ok(Math.hypot(...q) > 0.01 && Math.hypot(...q) < 0.05, 'one push of at most a few centimetres'); assert.deepEqual(apart([{ you: true, at: { x: 0, z: 0 } }, at(2, 0)], 0.1, 0, 1 / 60, 0.8), [0.1, 0])
})
test('whoever wants it calm gets no jolts and no flashes', async () => { classes.add('calm'); try { for (const way of LOOKS) { const f = await floor(way); for (const a of f.hall.acts) { f.start(a); f.run(3); assert.equal(f.s.smacks.kick, 0, `${way}, ${a.id}: the picture shakes`); if (f.me.mode === 'play') f.me.at(0, ...LIFT.out, 0) } } } finally { classes.delete('calm') } })
test('whoever has gone on to another floor, or to the whole house, before their robot is there stays where they are: nothing takes their view back', async () => {
  for (const way of LOOKS) for (const [mode, eye] of [['me', { floor: 1, mode: 'floor' }], ['tower', { floor: 0, mode: 'house' }]]) for (const { id } of (await floor(way)).hall.acts) { const f = await floor(way); Object.assign(f.s.eye, eye); f.s.game.mode = mode; f.start(f.hall.acts.find(a => a.id === id)); f.run(3); assert.deepEqual({ floor: f.s.eye.floor, mode: f.s.eye.mode }, eye, `${way}, ${id}`) }
  const { seen } = await import('../public/house/hall/kit.js'); assert.deepEqual([['me', 2], ['me', 3], ['tower', 2]].map(([mode, floor]) => seen({ q: { f: 2 }, s: { game: { mode }, eye: { floor } } })), [true, false, false])
})
test('the line breaks when one looks at a floor for the first time: its things come a moment later all the same', async t => {
  const { s } = await floor('garage'), { Halls } = await import('../public/house/hall/all.js'), lost = new Set(['./garage.js']), camera = new T.PerspectiveCamera(); registerHooks({ resolve: (name, at, next) => { if (lost.delete(name)) throw Error('the line broke'); return next(name, at) } })
  Object.assign(s, { plan: { floors: [{ f: 0, kind: 'team', way: 'garage' }] }, launch: { film: null } }); Object.assign(s.house, { n: 1, seen: [0], prepare: async () => {} }); const halls = new Halls(s), look = async (n, ms = 10) => { for (let i = 0; i < n; i++) { halls.update(1 / 60, camera); await new Promise(r => setTimeout(r, ms)) } }
  await look(3); assert.equal(lost.size, 0, 'it was asked for'); assert.equal(halls.on(0), undefined); await look(130); assert.ok(halls.on(0)?.acts.length > 1, 'one can drive now'); assert.equal(s.scene.children.filter(g => g.name === 'garage').length, 1, 'and it is there once')
})
