// SPDX-License-Identifier: Apache-2.0
// A room to look at things in: every body in everything it can wear, in every pose, as a grid. For the builder, never for a club.
//   things.html?worn=cap,cape|crown&pose=idle,run&from=player-bot,bot-mint&views=0,1.57   columns: bodies, outfits (|) and poses (smash:0.3 = at that moment), rows: sides
//   things.html?make=cap,rk-golden                things by themselves
//   things.html?move=move-backflip&film=0.2,0.5   a victory move on the ground: over and over, or its moments side by side (follow=0: each where it is then)
//   things.html?pic=cap&ground=black              one thing as the shop's small picture shows it (things-pics.mjs takes it)
//   things.html?crowd=8,30                        so many players who run and members who sit, dressed; `await room.cost()` says what that costs
//   globalThis.look({ worn: …, pose: … })         the same without opening the page again
import * as T from 'three/webgpu'
import { Fn, float, mix, normalWorld, positionWorld, smoothstep, vec3, vec4 } from 'three/tsl'
import { celebrate } from './club/moves.js'
import { Things } from './club/things.js'
import { STILL, mirror, reflect, squash } from './engine/light.js'
import { Robots } from './engine/robots.js'
import { open } from './engine/stage.js'
export const BODIES = ['player-bot', 'bot-mint', 'bot-blue', 'bot-gold', 'bot-violet', 'bot-coral', 'bot-sky'], TALL = 1.4
const ask = Object.fromEntries(new URLSearchParams(location.search)), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), few = (v, or) => (v ?? or).split(',').filter(Boolean)
const demo = {
  light: { reach: 9, deep: 40, blobs: true }, hands: { stick: false, drag: false }, picture: { far: false }, stays: true,
  async load(s) { s.kit = new Robots(s.light); s.things = new Things(s); await Promise.all([s.kit.load(...BODIES), s.things.load()]) },
  async build(s) {
    const { light, scene, picture } = s; globalThis.T = T; globalThis.room = s
    // an evening hall: a warm lamp high on one side, a cool sky, a floor that gives a little light back
    light.exposure.value = 1; light.level.value = 0.12; light.above.value.set(0.36, 0.38, 0.46); light.side.value.set(0.16, 0.12, 0.08); light.below.value.set(0.17, 0.13, 0.1); light.far.value.set(0.05, 0.06, 0.09); light.farRange.value.set(60, 400)
    const room = new T.NodeMaterial(); room.side = T.BackSide; room.fragmentNode = Fn(() => { const d = positionWorld.normalize(), sky = mix(vec3(0.05, 0.045, 0.05), vec3(0.09, 0.12, 0.2), smoothstep(-0.2, 0.9, d.y)), lamp = (x, y, z, w, h) => smoothstep(w, w * 0.8, d.dot(vec3(x, y, z).normalize()).acos()).mul(h), all = sky.add(vec3(1, 0.82, 0.6).mul(lamp(0.8, 1.1, 0.6, 0.32, 5))).add(vec3(0.7, 0.85, 1).mul(lamp(-1, 0.7, 0.5, 0.28, 2.6))).add(vec3(1, 0.9, 0.8).mul(lamp(0.1, 0.5, -1, 0.22, 2.2))); return vec4(squash(all), 1e3) })(); const dome = this.dome = new T.Mesh(new T.SphereGeometry(80, 48, 24), room); dome.layers.enable(STILL); scene.add(dome)
    const ground = new T.NodeMaterial(); ground.fragmentNode = Fn(() => { const N = normalWorld, c = light.shade({ albedo: vec3(0.16, 0.15, 0.15), normal: N, light: light.air(positionWorld, N).mul(light.blobShade(positionWorld, N)), sun: light.sunOnMover(), rough: float(0.55) }); return light.finish(c) })(); const floor = this.floor = new T.Mesh(new T.CircleGeometry(60, 64).rotateX(-Math.PI / 2), ground); floor.layers.enable(STILL); scene.add(floor)
    light.sunFrom([0.55, 0.8, 0.5], [1.5, 1.25, 0.95], 1, [0, 1, 0]); light.still.shadow.needsUpdate = true
    s.kit.screen.value = 0.12; picture.glow.value = 0.35; picture.edge.value = 0.15; picture.blur.value = 0
    await picture.renderer.compileAsync(scene, s.camera); reflect(light, mirror(picture.renderer, scene, Object.assign(light, { centre: V(0, 1.2, 0) })))
    globalThis.look = o => { Object.keys(ask).forEach(k => { if (k !== 'keep') delete ask[k] }); Object.assign(ask, o); show(s) }; globalThis.look.pictures = () => Object.keys(s.things.book).filter(id => framed(s, id)); globalThis.look.light = id => s.things.book[id].slot === 'aura'; show(s)
  },
  pass(dt, input, s) { s.each?.(dt); s.things.update(ask.pic ? 0 : dt); s.light.clearBlobs(); for (const r of s.crew ?? []) if (r.group.visible) s.light.blob(r.at.x, 0.12, r.at.z, 0.3) }
}
// what an outfit is: ids in any order → slot by slot
export const outfit = (things, ids) => Object.fromEntries(ids.map(id => [things.about(id)?.slot ?? id, id]))
const TEAMS = { none: undefined, sun: { colour: '#ff7a1a' }, ice: { colour: '#35c8ff' }, moon: { colour: '#4a6cff' }, red: { colour: '#d8262f' } }
function show(s) {
  for (const r of s.crew ?? []) { s.things.undress(r); r.group.removeFromParent() } for (const o of s.shown ?? []) o.removeFromParent(); s.crew = []; s.shown = []; const { things } = s; things.level = ask.level === undefined ? undefined : +ask.level
  demo.dome.visible = !ask.pic; s.picture.edge.value = ask.pic ? 0 : 0.15; s.picture.glow.value = ask.pic ? 0 : 0.35; s.light.exposure.value = ask.pic ? 1.35 : 1; if (ask.pic) return picture(s)
  if (ask.make) return shelf(s); if (ask.pets) return zoo(s); if (ask.crowd) return crowd(s)
  const ids = few(ask.from, BODIES.join()), views = few(ask.views, '0,0.8,1.57,3.14').map(Number), outfits = (ask.worn ?? '').split('|').map(o => few(o, '')), film = ask.film ? few(ask.film, '').map(Number) : null, poses = few(ask.pose, 'idle').map(p => p.split(':')), wide = +(ask.wide ?? 1.75), tall = +(ask.tall ?? 2.25), cols = ids.flatMap(id => outfits.flatMap(o => (film ?? poses).map(q => film ? [id, o, ['idle'], q] : [id, o, q]))), W = cols.length * wide, H = views.length * tall
  views.forEach((turn, row) => cols.forEach(([id, worn, [pose, moment], shot], i) => {
    const person = { id: `p${i}`, colour: ['#e4573d', '#7ae0c0', '#6d8bff', '#f2b84b', '#a86bff', '#ff8e7a', '#6ad0ff'][i % 7] }, team = TEAMS[few(ask.team, '')[i % 2] ?? ''], suit = id === 'player-bot' && ask.suit !== '0' ? things.suit(person, team) : null, r = s.kit.make(id, { dress: suit?.dress }); s.scene.add(r.group); r.group.scale.setScalar(id === 'player-bot' && !ask.real ? TALL : 1); r.place((i + 0.5) * wide - W / 2, 0, turn, (views.length - 1 - row) * tall)
    if (pose === 'bind') r.update = () => {}; else r.play(pose, { fade: 0, from: +(moment ?? ask.at ?? 0) }); r.lookAt(null); r.lookable = 0; r.feel(ask.face ?? 'happy'); things.dress(r, outfit(things, worn), { suit, team }); s.crew.push(r)
    if (ask.move) { const m = r.move = celebrate(r, ask.move); for (let k = 0; k < (shot ?? 0) * 60; k++) { r.update(1 / 60); m.update(1 / 60) } if (film && ask.follow !== '0') { m.home.x += (i + 0.5) * wide - W / 2 - r.at.x; m.home.z -= r.at.z } }
  }))
  frame(s, W, H); demo.floor.visible = !!ask.move && views.length === 1; s.each = dt => { const d = +(ask.speed ?? (film ? 0 : 1)) * dt; for (const r of s.crew) { r.update(d); if (r.move && !r.move.update(d) && !film) r.move = celebrate(r, ask.move) } }
}
// a full court and its bench, everybody in full dress and each in something else, seen as in a match
function crowd(s) {
  const { things } = s, [players, members] = few(ask.crowd).map(Number), slots = {}, put = []; for (const [id, e] of Object.entries(things.book)) if (!e.pet) (slots[e.slot] ??= []).push(id)
  for (let i = 0; i < players + members; i++) {
    const runs = i < players, k = i - players, id = runs ? 'player-bot' : BODIES[1 + i % 6], team = runs ? TEAMS[i % 2 ? 'sun' : 'ice'] : undefined, suit = runs ? things.suit({ id: `p${i}`, colour: '#7ae0c0' }, team) : null, r = s.kit.make(id, { dress: suit?.dress }), worn = {}; for (const slot of ['hat', 'back', 'shirt', 'feet', 'hands', 'neck', 'racket', 'aura']) worn[slot] = slots[slot][(i * 7 + slot.length) % slots[slot].length]
    s.scene.add(r.group); if (runs) r.group.scale.setScalar(TALL); r.place(...(runs ? [(i % 4 - 1.5) * 3.4, i < 4 ? 1.6 : -2, i, 0] : [(k % 15 - 7) * 1.15, -5.4 - Math.floor(k / 15) * 1.3, 0, Math.floor(k / 15) * 0.5])); r.play(runs ? 'jog' : 'sit', { fade: 0, from: i * 0.13 }); r.lookAt(null); r.feel('happy'); s.crew.push(r); put.push([r, worn, { suit, team }]); things.dress(...put.at(-1))
  }
  s.view.own = c => { c.position.set(0, 5.4, 11.5); c.up.set(0, 1, 0); c.lookAt(0, 0.6, -1.6); c.fov = 42; c.far = 1000; c.updateProjectionMatrix() }; demo.floor.visible = true; s.each = dt => { for (const r of s.crew) r.update(dt) }
  // milliseconds of a picture, bare and dressed, when pictures follow each other without a pause: all of it, and the script alone. (A picture
  // by itself tells nothing: then the graphics card runs slowly.) This computer does other things too, so both are asked in turn, and the
  // three quickest rounds count
  s.cost = async (rounds = 10, n = 40) => {
    const { renderer } = s.picture, done = () => renderer.backend.device.queue.onSubmittedWorkDone(), all = { bare: [], dressed: [] }, low = (l, i) => +(l.map(x => x[i]).sort((a, b) => a - b).slice(0, 3).reduce((a, b) => a + b, 0) / 3).toFixed(2), draws = () => { let k = 0; for (const [r] of put) r.group.traverse(o => { if (o.isMesh && o.visible) k++ }); return k }, meshes = {}; renderer.setAnimationLoop(null); await done()
    for (let round = 0; round < rounds; round++) for (const kind of round % 2 ? ['bare', 'dressed'] : ['dressed', 'bare']) {
      for (const [r, ...how] of put) if (kind === 'dressed') things.dress(r, ...how); else things.undress(r); meshes[kind] = draws(); for (let i = 0; i < 6; i++) s.frame(1 / 60); await done(); const t = performance.now(); let script = 0
      for (let i = 0; i < n; i++) { const a = performance.now(); s.frame(1 / 60); script += performance.now() - a; if (i % 5 === 4) await done() } await done(); all[kind].push([(performance.now() - t) / n, script / n])
    }
    return Object.fromEntries(Object.entries(all).map(([k, l]) => [k, { picture: low(l, 0), script: low(l, 1), meshes: meshes[k] }]))
  }
}
// the animals: pets=corgi,dragon&pose=sit|run, each row from another side
const TRICK = new Set(['jump', 'spin', 'shake', 'roll', 'beg', 'hide', 'flutter'])
function zoo(s) {
  const ids = few(ask.pets === 'all' ? Object.keys(s.things.book).filter(id => s.things.book[id].pet).join() : ask.pets, ''), views = few(ask.views, '0.6,1.57,3.6').map(Number), poses = few(ask.pose, 'sit'), cols = ids.flatMap(id => poses.map(p => [id, p])), wide = +(ask.wide ?? 0.8), tall = +(ask.tall ?? 0.72), list = []
  views.forEach((turn, row) => cols.forEach(([id, pose], i) => { const a = s.things.pet(id); a.place((i - (cols.length - 1) / 2) * wide, 0, turn, (views.length - 1 - row) * tall); s.scene.add(a.group); s.shown.push(a.group); a.play(pose === 'run' || pose === 'walk' ? 'stand' : pose); a.pace = { run: 1.9, walk: 0.5 }[pose]; list.push([a, pose]) })); frame(s, cols.length * wide, views.length * tall)
  s.each = dt => { for (const [a, pose] of list) { if (a.pace) a.was.x -= a.pace * dt; if (TRICK.has(pose) && a.doing !== pose) a.play(pose) } }
}
// things by themselves, each as large as its cell
function shelf(s) {
  const ids = ask.make === 'all' ? Object.keys(s.things.book).filter(id => s.things.book[id].at) : few(ask.make, ''), n = +(ask.cols ?? Math.ceil(Math.sqrt(ids.length * 1.7))), rows = Math.ceil(ids.length / n); ids.forEach((id, i) => { const o = s.things.make(id), k = 1 / Math.max(o.size.x, o.size.y, o.size.z * 0.8), g = new T.Group(); o.scale.setScalar(k); o.position.copy(o.middle).multiplyScalar(-k); g.add(o); g.position.set((i % n - (n - 1) / 2) * 1.25, (rows - 0.5 - Math.floor(i / n)) * 1.25, 0); g.rotation.set(+(ask.tip ?? 0.2), +(ask.turn ?? 0.5), 0); s.scene.add(g); s.shown.push(g) })
  frame(s, n * 1.25, rows * 1.25); s.each = dt => { if (ask.spin) for (const g of s.shown) g.rotation.y += dt * +ask.spin }
}
// ---- the small pictures: how each is held in front of the lamp. [turn, tip towards us, roll]; for a move: [turn, tip, 0, at which moment]
const HELD = { hat: [0.55, 0.2, 0], headphones: [0.5, 0.1, 0], shades: [0.42, 0.18, 0], 'sport-shades': [0.42, 0.18, 0], headband: [0.35, 0.3, 0], back: [Math.PI - 0.5, 0.14, 0], cape: [Math.PI - 0.42, 0.06, 0], 'flag-cape': [Math.PI - 0.42, 0.06, 0], wings: [Math.PI - 0.22, 0.05, 0], 'flag-pole': [1.95, 0.05, -0.62], racket: [0.45, 0.02, -0.5], shirt: [0.3, 0.08, 0], feet: [0.72, 0.42, 0], hands: [0.25, 0.1, 0], wristbands: [0.4, 0.42, 0], neck: [0.4, 0.3, 0], shelf: [0.42, 0.14, 0], pet: [0.62, 0.16, 0], aura: [0.5, 0.2, 0, 3], lightning: [0.5, 0.2, 0, 7], 'move-airplane': [-1.9, 0.14, 0, 1.35], 'move-backflip': [0.95, 0.05, 0, 0.62], 'move-knee-slide': [0.75, 0.12, 0, 1.3] }
const held = (s, id) => HELD[id] ?? HELD[s.things.book[id]?.slot], framed = (s, id) => { const e = s.things.book[id]; return !!(held(s, id) && (e.at || e.slot === 'celebration' || e.slot === 'aura')) }
// one and the same figure in every picture, so that nothing moves between two of them
function stand(s) { const r = s.kit.make('player-bot', { dress: { '#2f6fd6': '#d5dae2', '#f4f4f2': '#c2c9d4', '#56e3ff': '#c9cfd8', '#22262f': '#9aa3b2', '#30343c': '#7d8696', '#f0c14b': '#c2c9d4' } }); r.lookAt(null); r.lookable = 0; r.feel('content'); r.seed = 0.4; r.time = 1; r.blink = 9; for (let k = 0; k < 60; k++) r.update(1 / 60); return r }
function picture(s) {
  const id = ask.pic, e = s.things.book[id], [turn, tip, roll, at] = held(s, id), white = ask.ground === 'white', g = new T.Group(), hold = new T.Group(), P = []; s.picture.renderer.setClearColor(white ? 0xffffff : 0x000000, 1); hold.add(g); hold.rotation.set(tip, turn, roll); s.scene.add(hold); s.shown.push(hold)
  s.things.time = 0 // (then no light runs over gold)
  if (e.slot === 'aura') { // light needs somebody to stand in it: a figure of porcelain
    const r = s.figure ??= stand(s); g.add(r.group); s.crew.push(r); s.things.time = +(ask.at ?? at); s.things.dress(r, { aura: id }); { const d = s.things.dressed.get(r); d.mesh?.removeFromParent(); s.things.update(0); if (ask.light === '0') d.air.removeFromParent() } for (const y of [-0.02, 1.36]) for (let a = 0; a < 8; a++) P.push(V(Math.cos(a / 4 * Math.PI) * (y > 0.5 ? 0.3 : 0.56), y, Math.sin(a / 4 * Math.PI) * (y > 0.5 ? 0.3 : 0.56))); if (id === 'galaxy') P.push(V(-0.66, 0.7, 0), V(0.66, 0.7, 0))
  } else if (at !== undefined) { const suit = s.things.suit({ id: 'p7', colour: '#ffb03a' }, { colour: '#2f6fd6' }), r = s.kit.make('player-bot', { dress: suit.dress }); g.add(r.group); s.crew.push(r); r.lookAt(null); r.lookable = 0; s.things.dress(r, {}, { suit, team: { colour: '#2f6fd6' } }); const m = celebrate(r, id); r.blink = 9; for (let k = 0; k < at * 60; k++) { r.update(1 / 60); m.update(1 / 60) } r.blink = 9; r.group.updateMatrixWorld(true); r.mesh.skeleton.update(); const n = r.mesh.geometry.attributes.position.count; for (let i = 0; i < n; i += 5) P.push(r.mesh.localToWorld(r.mesh.getVertexPosition(i, V()))) } else { const o = s.things.make(id), q = o.mesh.geometry.attributes.position; g.add(o); hold.updateMatrixWorld(true); for (let i = 0; i < q.count; i++) P.push(V().fromBufferAttribute(q, i).applyMatrix4(o.matrixWorld)) }
  const box = new T.Box3().setFromPoints(P), size = box.getSize(V()), mid = box.getCenter(V()), k = 1 / Math.max(size.x, size.y); hold.scale.setScalar(k); hold.position.copy(mid).multiplyScalar(-k); s.light.level.value = 0.12; s.each = () => {}
  s.view.own = c => { c.position.set(0, 0, 3.86 + size.z * k / 2); c.up.set(0, 1, 0); c.lookAt(0, 0, 0); c.fov = 16; c.far = 1000; c.updateProjectionMatrix() }; demo.floor.visible = false; s.things.level = 0
}
function frame(s, W, H) { const fov = 16, zoom = +(ask.zoom ?? 1), [mx, my] = few(ask.mid, '0,0').map(Number), far = Math.max(H, W / (innerWidth / innerHeight)) * 0.52 / Math.tan(fov / 2 * Math.PI / 180) / zoom; s.view.own = c => { const y = H / 2 + my; c.position.set(mx, y + far * +(ask.high ?? (ask.move ? 0.1 : 0.02)), far); c.up.set(0, 1, 0); c.lookAt(mx, y - 0.1 / zoom, 0); c.fov = fov; c.far = 1000; c.updateProjectionMatrix() }; demo.floor.visible = false }
open(demo)
