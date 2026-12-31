// SPDX-License-Identifier: Apache-2.0
// One room of one's own as it stands there: its place, its light, what is in it. (main.js opens and closes it, me.js walks in it, play.js makes its things move)
import * as T from 'three/webgpu'
import { MOVES, STILL, gone, mirror, reflect } from '../engine/light.js'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { Picture } from '../engine/picture.js'
import { Robots } from '../engine/robots.js'
import { skins } from '../house/skins.js'
import { Hem, Many } from './many.js'
import { RoomLight } from './light.js'
import { FLOORS, WALLS, around, paints, plate, surfaces } from './paint.js'
import { PLACES, geometry, shell } from './places.js'
import { stand, under } from './plan.js'
import { printed } from './printed.js'
import { at_hand, fetchAll } from './things.js'
import { View } from './view.js'
import { Walker } from './me.js'
import { Play } from './play.js'
import { Sounds } from './noise.js'
import { Ways } from './ways.js'
import { Dust } from './dust.js'
const { max, min, PI, sin, cos, sqrt } = Math, lin = c => new T.Color(c), v3 = a => new T.Vector3(...a)
// The robots here are those of the office in another light: the same shapes and moves, only the two paints are new
function borrow(kit, from) { if (!from?.models) return kit; for (const k of ['books', 'moves', 'bones', 'props']) kit[k] = from[k]; kit.plain = kit.skin(); kit.face = kit.plate(); kit.models = Object.fromEntries(Object.entries(from.models).map(([id, m]) => [id, { ...m, material: kit.plain }])); return kit }
// The programs of the graphics card stay when a room is given back (2 MB of text for the whole page, however many rooms one sees): so the next door opens as fast as the last one
const keep = ({ _pipelines: all }) => { for (const p of all?.caches.values() ?? []) if (!p.kept) { p.kept = true; for (const q of [p, p.vertexProgram, p.fragmentProgram]) if (q) q.usedTimes++ } }
export class Room {
  constructor(stage, size, { dye = '#4f8f8a', words = {} } = {}) {
    this.stage = stage; this.id = size; const p = this.place = PLACES[size]; this.scene = new T.Scene(); this.time = uniform(0); this.dye = uniform(lin(dye)); this.words = words; this.hour = null
    this.light = new RoomLight(p); this.light.farRange.value.set(120, 320); /* (one looks at a small room from far away: that is no haze) */ if (p.windows.length) this.light.make.windows = p.windows; this.scene.add(this.light.still, this.light.still.target, this.light.near, this.light.near.target); this.view = new View(p); this.camera = this.view.camera
    this.walkers = []; this.me = null; this.frozen = 0; this.dark = false; this.held = false; this.shop = new Map((stage.link?.feed?.shop?.homes?.things ?? []).map(t => [t.id, t])); this.ways = new Ways(p.wide, p.deep); this.play = new Play(this); this.sounds = new Sounds(stage, this.view); this.sounds.place = size
  }
  // ---- furniture. A piece has q: [x, z, turn], what the office keeps of it (quarter metres, eighths of a turn)
  on(id) { return this.shop.get(id)?.on ?? null }
  half(id) { const t = at_hand(id), b = this.shop.get(id)?.big ?? [4, 4]; return t ? max(t.hi[0] - t.lo[0], t.hi[2] - t.lo[2]) / 2 : max(...b) / 8 }
  bring(id, [x, z, turn]) { const p = this.many.add(id, [x / 4, 0, z / 4], turn * PI / 4); if (!p) return null; p.on = this.on(id); p.q = [x, z, turn]; if (this.dark && p.thing.head.lamps?.length) p.power = 0; return p }
  under(p) { return under(p, this.many.all) }
  leave(p) { for (const w of this.walkers) if (w.use?.piece === p) w.off() }
  // a place on a thing, or on a part of it that moves, as a place in the room: [x, y, z, how much further it is turned]
  onto(p, at, part) { let [x, y, z] = at, more = 0; const w = part && p.parts[part]; if (w) { const v = v3([x - w.at[0], y - w.at[1], z - w.at[2]]).applyEuler(new T.Euler(w.r[0], w.r[1], w.r[2], 'YXZ')).multiplyScalar(w.s); x = v.x + w.at[0] + w.m[0]; y = v.y + w.at[1] + w.m[1]; z = v.z + w.at[2] + w.m[2]; more = w.r[1] } const c = cos(p.turn), s = sin(p.turn); return [p.at[0] + x * c + z * s, p.at[1] + y, p.at[2] + z * c - x * s, more] }
  within(x, z) { return [min(this.place.wide - 0.27, max(0.27, x)), min(this.place.deep - 0.27, max(0.27, z))] }
  // whoever stands in something that was just put there goes a step aside. (Whoever only touches it, or stands on top of it, stays)
  aside() {
    const w = this.me; if (w?.mode !== 'walk') return; const { x, z } = w.pos, out = this.ways.settle(x, z, w.jump); if (Math.hypot(out[0] - x, out[1] - z) < 0.05) return; const to = this.ways.nearest(x, z)
    w.robot.hop(1); this.sound('hop', w); w.back = { t: 0, from: [x, w.jump, z], to, flat: false }; w.jump = w.rise = 0; w.mode = 'back'; w.feel('surprised', 1.2)
  }
  // the boxes of a thing for the light. Of one that is half finished only what is there: a drawing is in nobody's light
  cells(p) { const { cells: c } = p.thing; if (!p.kit) return c.data; const top = (p.kit.cut - c.from[1]) / 0.1, [w, h] = c.n; return c.data.map((v, i) => Math.floor(i / w) % h < top ? v : 0) }
  relight() { this.many.dirty = true; this.settle({ few: this.held ? 2 : 1 }) }
  sound(name, who) { this.sounds.play(name, who ? [who.pos.x, who.robot.group.position.y + 0.2, who.pos.z] : null) }
  say(who, text, long) { if (!this.hush) this.homes?.ui?.say(who, text, long) }
  dust(p, much = 0.4) { if (p.on === 'wall' || this.calm) return; const { lo, hi } = p.thing; this.puffs?.ring(p.at, [(hi[0] - lo[0]) / 2, (hi[2] - lo[2]) / 2], much) }
  // all lamps are out: for a moment one sees hardly anything
  night(k) { this.gloom = k ? 0.3 : 0 }
  drop(robot) { const { looks } = this.stage; this.scene.remove(robot.group); if (looks?.free) looks.free(robot); else { const l = this.kit.all, i = l.indexOf(robot); if (i >= 0) l.splice(i, 1) } }
  join(robot, how) { const w = new Walker(this, robot, how); this.walkers.push(w); if (how?.me) this.me = w; return w }
  part(w) { const i = this.walkers.indexOf(w); if (i >= 0) this.walkers.splice(i, 1); w.gone = true; w.free(); if (this.me === w) this.me = null }
  // everything that takes time. things: the ids that stand in it
  async load(things, cast = []) {
    const { stage, light, place, scene } = this, { renderer } = stage.picture; this.kit = borrow(new Robots(light), stage.kit); this.skin = stage.house?.skin ?? (stage.skins ??= skins()); /* (the Tower has none: one set for all rooms) */ this.prints = printed(this.words)
    await Promise.all([fetchAll(things), this.kit.load(...cast), this.skin.fill(renderer)])
    this.hem = new Hem(place.wide, place.deep); this.floorKind = uniform(0); this.wallKind = uniform(0); this.sky = { top: uniform(lin('#cfdbe3')), low: uniform(lin('#efe7da')), ground: uniform(lin('#cfc6b8')), above: uniform(v3([1, 1, 1])), side: uniform(v3([1, 1, 1])), shade: uniform(lin('#a9b6dc')), night: uniform(0) }
    const which = Object.keys(PLACES).indexOf(this.id), paper = this.paper = paints({ light, skin: this.skin, prints: this.prints.map, dye: this.dye, time: this.time }), flat = surfaces({ light, skin: this.skin, dye: this.dye, place: which, contact: { map: this.hem.map, size: uniform(this.hem.size) }, floorKind: this.floorKind, wallKind: this.wallKind }), out = around({ light, sky: this.sky, time: this.time, size: place, kind: place.outside }); this.paints = [paper, flat, out].flatMap(l => Object.values(l))
    // the shell
    const s = shell(this.id), add = (g, m, name, cast) => { if (!g) return null; const o = new T.Mesh(g, m); o.name = name; o.frustumCulled = false; o.castShadow = cast; if (cast) o.layers.enable(STILL); scene.add(o); return o }; this.parts = { frame: add(s.frame, paper.solid, 'frame', true), floor: add(s.floor, flat.floor, 'floor', false), backOwn: add(s.backOwn, flat.walls, 'back', true), back: add(s.back, flat.walls, 'back flat', true), leftOwn: add(s.leftOwn, flat.walls, 'left', true), left: add(s.left, flat.walls, 'left flat', true) }
    const dome = new T.Mesh(new T.SphereGeometry(150, 48, 32), out.dome); dome.name = 'sky'; dome.frustumCulled = false; dome.renderOrder = -1; dome.position.set(place.wide / 2, 0, place.deep / 2); scene.add(dome)
    if (place.outside !== 'clouds') { const g = new T.Mesh(new T.CircleGeometry(90, 64).rotateX(-PI / 2), out.ground); g.position.set(place.wide / 2, place.outside === 'yard' ? -0.245 : -0.69, place.deep / 2); g.name = 'ground'; scene.add(g) }
    this.many = new Many(scene, paper, light); this.plate = plate(); scene.add(this.plate); this.puffs = new Dust(scene, light); this.hidden = [this.plate, this.puffs.mesh]
  }
  // day or evening
  setHour(hour) {
    if (hour === this.hour) return; this.hour = hour; const { light, place, sky } = this, h = place[hour]; light.middle = [place.wide / 2, 1, place.deep / 2]; light.sunFrom(h.sun.to, h.sun.colour); light.still.shadow.needsUpdate = true; light.exposure.value = h.exposure; light.level.value = h.level; light.lamps.value = hour === 'evening' ? 1 : 0.85
    sky.top.value.set(h.top); sky.low.value.set(h.low); sky.ground.value.set(h.ground); sky.shade.value.set(h.shade ?? h.ground); sky.above.value.set(...h.sky.above); sky.side.value.set(...h.sky.side); sky.night.value = hour === 'evening' ? 1 : 0; light.above.value.set(...h.sky.above); light.side.value.set(...h.sky.side); light.below.value.set(...h.sky.below)
    if (place.windows.length) { const [, a, b, c, d] = place.windows[0], q = place.wide; void q; light.windowsAt([['x', 0, (a + b) / 2, (c + d) / 2, (b - a) / 2, (d - c) / 2, 1]]); light.haze.value = 0.05; light.hazeTint.value.set(1, 0.92, 0.8) } else light.haze.value = 0; this.look = true
  }
  // what stands here: neither what somebody only tries, nor what is on its way out
  get things() { return this.many.all.filter(p => !p.ghost && !p.gone) }
  // the whole room, as the office has it: { wall, floor, things: [[id, x, z, turn]] }
  async set({ wall = 'own', floor = 'own', things = [] }) { await fetchAll(things.map(t => t[0])); this.many.clear(); for (const [id, ...q] of things) this.bring(id, q); this.dress(wall, floor); this.settle(); this.play.settle() }
  dress(wall, floor) {
    this.wall = wall; this.floor = floor; this.floorKind.value = max(0, FLOORS.indexOf(floor)); this.wallKind.value = max(0, WALLS.indexOf(wall)); const own = wall === 'own', { backOwn, back, leftOwn, left } = this.parts; if (backOwn) { backOwn.visible = own; back.visible = !own; leftOwn.visible = own; left.visible = !own } this.light.still.shadow.needsUpdate = true; this.look = true
  }
  // after something was moved: what stands on what, what is dark, and the light. few: only a quick look, while somebody still holds a thing
  settle({ few = 1, times = 2 } = {}) {
    const { many, light } = this; stand(many.all, this.place); many.dirty = true; const here = [...many.all, ...many.beside].filter(p => !p.air && !p.over); /* (what somebody wears for a moment, or what is not found, stands nowhere) */ this.hem.paint(here.filter(p => !p.held && p.kit?.has !== 0)); this.ways.build(here); const what = { few, times, things: here.filter(p => p.thing.cells).map(p => ({ n: p.thing.cells.n, from: p.thing.cells.from, data: this.cells(p), at: p.at, turn: Math.round(p.turn / (PI / 4)) })), lamps: this.lamps() }
    if (this.look) { this.look = false; const h = this.place[this.hour]; what.hour = { sky: h.sky, sun: h.sun, tints: this.tints() } } light.send(what); this.stale = 0.9
  }
  lamps() { const evening = this.hour === 'evening', k = evening ? 1 : 0.42, l = this.place.lamps(evening); for (const p of this.many.all) for (const q of p.thing.head.lamps ?? []) { if (p.power < 0.02) continue; const c = cos(p.turn), s = sin(p.turn), turn = v => [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s], a = turn(q.at); l.push({ at: a.map((v, i) => v + p.at[i]), rgb: q.rgb.map(v => v * k * p.power), size: q.size, own: q.own, ...(q.to && { to: turn(q.to), wide: q.wide }) }) } return l }
  // the colours that floor and walls throw back into the room
  tints() {
    const c = h => lin(h).toArray(), d = this.dye.value.toArray(), F = { own: [c('#8a6a49'), c('#8b8276'), c('#c39a6c')][Object.keys(PLACES).indexOf(this.id)], oak: c('#bd9468'), concrete: c('#85807a'), checker: c('#a39e96'), carpet: c('#5b7169'), terrazzo: c('#d6cdbf'), grass: c('#4d7538') }, W = { own: [d.map(v => v * 0.9), c('#a0968a'), [0, 0, 0]][Object.keys(PLACES).indexOf(this.id)], paint: d.map(v => v * 0.35 + 0.36), plaster: c('#cdc0a9'), ply: c('#d9b98a'), dark: c('#3a2a20'), blueprint: c('#1f4f86'), moss: c('#446a35') }; return { floor: F[this.floor ?? 'own'] ?? F.own, back: W[this.wall ?? 'own'] ?? W.own, left: this.id === 'monolith' && this.wall === 'own' ? c('#e2d3bb') : W[this.wall ?? 'own'] ?? W.own }
  }
  // a picture of the room for everything that shines. Made when nobody holds anything, and without the robots: they would leave their colour on the floor
  ball() { const { renderer } = this.stage.picture, was = this.light.ball, off = [...this.hidden ?? [], ...this.walkers.map(w => w.robot.group)]; for (const o of off) o.visible = false; const b = mirror(renderer, this.scene, this.light, phone ? 64 : 128); for (const o of off) o.visible = true; reflect(this.light, b); gone(was) }
  // want: the quality that the person chose for the office (engine/picture.js)
  pictures(want) { const p = this.picture = new Picture(null, this.stage.picture.renderer); p.build(this.scene, this.camera, { far: !phone, deep: false }); p.blur.value = phone ? 0 : 0.35; p.glow.value = 0.42; if (want) p.quality(want); return p }
  update(dt) { this.time.value += dt; this.play.update(dt); this.light.run(dt); if (this.stale > 0 && !this.light.busy && this.light.turn >= 1 && !this.held) { this.stale -= dt; if (this.stale <= 0) this.ball() } }
  draw() { const { light, camera, picture, view } = this; if (this.last !== undefined) { const dt = this.time.value - this.last; this.puffs?.update(dt, camera); this.rail?.draw(dt) } this.last = this.time.value; this.many.draw(camera, phone); light.near.shadow.needsUpdate = true; if (picture) { picture.focus.value = view.is.far; picture.render() } }
  // Everything goes back. three.js keeps a note of each thing that it ever drew, and with it the whole room, until the paint of that thing is given back: so every paint is
  free() {
    const { rail, many, scene, kit, light, hem, prints, picture } = this, paints = new Set([...this.paints ?? [], kit?.plain, kit?.face]); keep(this.stage.picture.renderer); rail?.free(); this.rail = undefined; many?.free()
    scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); paints.add(o.material) } }); for (const m of paints) m?.dispose(); light.free(); for (const t of [hem?.map, prints?.map, kit?.white]) t?.dispose(); picture?.free()
  }
}
export { MOVES, geometry, min }
