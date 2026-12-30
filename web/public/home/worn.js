// SPDX-License-Identifier: Apache-2.0
// What people wear comes along into a room: hats, packs, capes, wings and whole outfits, put on as in the office (office/wear.js), in the light of the room.
// The shapes are the ones that the office holds in its memory anyway. Loaded when somebody who is here wears something.
//   const rail = await wardrobe(room)      rail.draw(dt)      rail.free()      walker.tall: how much a hat adds to somebody
import * as T from 'three/webgpu'
import { attribute, cameraPosition, cross, float, normalize, positionWorld, varying, vec3 } from 'three/tsl'
import { MOVES } from '../engine/light.js'
import { CAST } from '../office/crowd.js'
import { Herd } from '../office/herd.js'
import { fits } from '../office/fit.js'
import { Items } from '../office/items.js'
import { Outfits } from '../office/outfits.js'
import { Wear } from '../office/wear.js'
const none = { add() {}, begin() {}, end() {}, draw() {}, update() {} }, WORN = new Set(['hat', 'back'])
// what the things of the office ask their building for: where they stand and how the light falls
class Tent {
  constructor(light, skin) { Object.assign(this, { light, skin, bent: { value: 0 }, apart: { value: 0 }, floors: 1, byFloor: [] }) }
  set(p, n) { const a = attribute('at0', 'vec4'), q = attribute('at1', 'vec4'), spin = v => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2)); return { P: a.xyz.add(spin(p.mul(a.w))), N: spin(n) } }
  common(m, _, way, own) {
    const { light } = this; m.positionNode = own.P; m.shadowSide = T.DoubleSide; const one = vec3(0.5)
    return { Q: positionWorld, N: varying(own.N), turn: 0, lamp: vec3(1), tone: one, hallTone: one, open: float(1), shown: float(1), E: () => varying(light.air(own.P, normalize(own.N))), w: { A: float(0), half: float(Math.PI), y: positionWorld.y, inRoom: float(1), out: float(0) }, V: () => normalize(cameraPosition.sub(positionWorld)) }
  }
  sees(Q, R, rough) { return this.light.seen(Q, R, rough) } sunSeen() { const { light } = this; return float(light.stillShade).mul(float(light.nearShade)) }
  shade({ N, held, see, base, V, ...o }) { return this.light.shade({ ...o, normal: N, metal: o.metal ?? float(0) }) } finish(c) { return this.light.finish(c) } bendNow(a, r, y) { return [0, y, 0] }
}
class Rail extends Items {
  constructor(stage, real) { super(stage); Object.assign(this, { real, book: real.book, levels: real.levels, sheen: real.sheen, strong: real.strong, auras: none, cards: none, ghosts: none }); this.tables() }
  animals() { return none } layer(kind) { return this.real.layer(kind) } within() { return this.w_ ??= [0, Math.PI, 0, 0] } fine() { return this.levels[0] } spot() {}
  build() {
    const { picture: { renderer }, scene } = this.stage, { real } = this, a = this.solid = new Herd(renderer, real.stock, this.paint(), 72, 'worn').set(m => { m.castShadow = true; m.layers.enable(MOVES) }), b = this.glass = new Herd(renderer, real.clearStock, this.pane(), 24, 'worn, glass').set(m => { m.renderOrder = 4 }); scene.add(a.group, b.group)
    for (const [name, e] of Object.entries(this.book)) if (e.at && (WORN.has(e.slot) || /^(eyelet|straps-)/.test(name))) this.lists[name] = this.levels.map((_, l) => [a.part(`${name} ${l}`), e.clear ? b.part(`${name} ${l}`) : null]); for (const h of [a, b]) if (!h.whole && !h.meshes.length) h.make(h.most); this.begin(); return this
  }
  add(id, o, camera) { if (this.lists[this.find(id)]) super.add(id, o, camera) }
  // (the corners belong to the office, they stay)
  // (the paint first: then nobody looks at the shapes any more, and only the lists of places go)
  free() { for (const h of [this.solid, this.glass]) { h.group.removeFromParent(); h.material.dispose(); for (const { geometry: g } of h.meshes) { for (const k of Object.keys(h.stock.a)) g.deleteAttribute(k); g.setIndex(null); g.dispose() } } }
}
// the tailor of the office sews for the robots in the room too. There is no crowd here. (Somebody may leave while the first suit is still being made: what comes after that goes back, too)
class Tailor extends Outfits { hang() { return { meshes: [] } } async warm(m) { try { await super.warm(m) } finally { if (this.over) this.free() } } hears(d) { if (!this.over) super.hears(d) } free() { this.over = true; this.worker.terminate(); for (const m of this.made.values()) m.g?.dispose(); this.real.dispose() } }
export async function wardrobe(room) {
  const { stage, light, scene, camera, kit, walkers } = room, { items: real, picture: { renderer } } = stage; if (!real) return null; if (real.bring && !real.here) await real.bring(); if (!real.stock?.at?.size) return null
  const mini = { link: stage.link, light, scene, camera, kit, picture: room.picture ? { renderer, lit: room.picture.lit } : stage.picture, tower: new Tent(light, room.skin ?? stage.tower.skin), people: { all: [], crowd: { skin: () => null } }, game: { me: { mode: 'walk' } } }, rail = mini.items = new Rail(mini, real).build(), wear = new Wear(mini), eye = new T.Vector3(); let tailor = null, over = false
  // both materials are made while the room is already there: then nothing stands still when somebody comes in with a hat
  for (const h of [rail.solid, rail.glass]) for (const m of h.meshes.slice(0, 1)) { const was = renderer.getRenderTarget(); m.visible = true; m.geometry.instanceCount = 1; renderer.setRenderTarget(mini.picture.lit.renderTarget ?? null); let made; try { made = renderer.compileAsync(m, camera, scene) } finally { renderer.setRenderTarget(was); m.visible = false; m.geometry.instanceCount = 0 } await made.catch(() => {}) }
  return {
    draw(dt) {
      if (over) return; eye.copy(camera.position); let sewn = false; for (const w of walkers) {
        const on = w.wears; if (!on) { w.tall = 0; continue } const { robot, use } = w, p = w.body ??= { at: new T.Vector3(), size: 1, phase: Math.random(), floor: 0 }; p.robot = robot; p.cast = CAST.indexOf(robot.id); p.at.copy(robot.group.position); p.turn = w.turn; p.sits = !!use && w.mode === 'use' && use.how.clip === 'sit'; p.spot = use?.how.flat ? { lie: true } : null; p.trip = p.spot ? true : null; p.hatUp = 0; p.clothes = null; if (p.cast < 0 || !fits(robot.id)) continue
        if (on.outfit) { sewn = true; if (tailor) p.clothes = tailor.wears(p, on.outfit, { bare: !!on.hat, far: 0 }); else if (tailor === null) tailor = new Tailor(mini) } if (on.hat || on.back) wear.dress(p, w.cone ? { ...on, hat: null } : on, dt, camera, 3); w.tall = Math.max(p.hatUp, p.clothes && !on.hat ? p.clothes.top - (kit.models[robot.id]?.tall ?? 1.56) : 0, 0)
      } wear.time += dt; if (tailor && sewn || tailor?.on.size) tailor.end(); rail.draw(dt, camera)
    },
    free() { over = true; rail.free(); tailor?.free() }
  }
}
