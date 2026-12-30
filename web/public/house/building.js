// SPDX-License-Identifier: Apache-2.0
// The house as those parts of the office know a building that do not care how it looks: the crowd, the robots near by, what they
// wear, the things on the desks (office/*.js; they were made for the Tower). They ask it where a place is, what light falls there,
// and which floors are in the picture. A place of the house is a whole floor; its frame is the floor itself, with z + MID.
import * as T from 'three/webgpu'
import { attribute, cameraPosition, cross, float, normalize, positionGeometry, positionWorld, step, varying, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { MID } from '../office/plan.js'
import { Cabin } from './cabin.js'
import { hallOf } from './halls.js'
import { House } from './house.js'
import { STYLES } from './styles.js'
import { PER, RISE, SIT, seatAt, spotsFor } from './plan.js'
const { PI, max } = Math, HALF = PI / 2, deep = s => ({ ...s, z: s.z + MID })
// a place where one sits is as high as its seat, less what a robot has under itself anyway
const spot = s => deep({ ...s, y: (s.y ?? 0) + (s.sit ? s.sit - SIT : 0), high: s.sit ?? 0, sit: !!s.sit })
const desks = () => Array.from({ length: PER }, (_, i) => deep({ ...seatAt(i), what: 'desk', move: 'type', clip: 'type', desk: i }))
export class Building extends House {
  constructor(stage, plan) {
    super(stage, plan); this.cabin = new Cabin(0); this.floors = this.n; this.rise = RISE; this.hall = 0; this.quick = false; this.hidden = false
    this.bent = { value: 0 }; this.apart = { value: 0 }; this.aside = uniform(0); this.live = uniform(-1) // the floor whose robots throw a shadow that moves with them
    this.kinds = {}; this.byFloor = [...plan.floors, null].map((p, f) => [this.place(p, f)]); this.places = this.byFloor.flat(); this.looks = []; this.near = []
  }
  /** Another floor is there (house.js: grow). The garden keeps its place, one floor higher, and so does everybody who is on their way to it. */
  async grow(q) {
    const at = this.n; if (!await super.grow(q)) return false
    const [roof] = this.byFloor[at], n = this.floors = this.n; roof.floor = n; roof.data[2] = n * RISE; const place = { ...this.place(q, at), id: this.places.length }; this.byFloor.splice(at, 0, [place]); this.places.push(place); return true
  }
  // floor f as a place; p: what plan.js says of it, null: the roof. hall: nobody has a desk there
  place(p, f) {
    const kind = p?.way ?? 'roof', hall = p?.kind === 'hall', data = new Float32Array(16); data[8] = PI; data[2] = f * RISE; this.kinds[kind] ??= { info: { spots: [...p && !hall ? desks() : [], ...spotsFor(kind).map(spot)], hard: [], props: [], ground: p ? hallOf(kind)?.ground ?? null : () => 0.04 } }
    return { id: f, kind, hall, like: STYLES[kind]?.like ?? kind, floor: f, A: HALF, data, room: { kind, name: p?.name ?? 'Roof Garden', size: 12, from: 0, people: 0 } }
  }
  /** The corner to dress up is on every floor of a team: the nearest one from floor f down. */
  corner(f) { return f < this.n && !this.byFloor[f][0].hall }
  dressing(f) { f = Math.min(f, this.n - 1); while (f > 0 && !this.corner(f)) f--; return f }
  /** After the floors in the picture are known. eyes: the camera that others measure their distance from (see eye.js). */
  tidy() { this.looks.length = 0; for (const f of this.seen) this.looks[f] = 1; this.frustum = this.eyes.f; this.near = this.seen.map(f => this.byFloor[f][0]); this.apart.value = this.up > 0.004 ? 1 : 0 }
  get home() { return max(0, Number.isFinite(this.lo) ? this.lo : 0) }
  // how far something of floor f has gone up with the lid (f may lie between two floors: somebody in the lift)
  driftNow(f, v) { v.y += this.raised(f); return v }
  // ---- parts of a shader. p, n: a corner and its normal in the frame of the thing; at0 to at3: where the thing is (herd.js)
  set(p, n) {
    const a = attribute('at0', 'vec4'), q = attribute('at1', 'vec4'), i1 = attribute('at2', 'vec4'), o = attribute('at3', 'vec4'), spin = v => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2)), rest = a.xyz.add(spin(p.mul(a.w))), floor = o.z.div(RISE), P = rest.add(vec3(0, this.lifted(floor), 0))
    // the shadow picture shows one floor: whatever stands on another one is out of it
    const other = step(0.6, floor.sub(this.live).abs()); return { rest, N: spin(n), P, still: P.sub(vec3(0, other.mul(9000), 0)), i0: vec4(0, 0, o.z, o.x), i1, i2: vec4(o.y, 0, 1, o.w), i3: vec4(1), floor }
  }
  common(m, normal, way = 'thing', own = null) {
    const W = own ?? this.set(positionGeometry, normal), { light } = this; m.positionNode = W.P; m.castShadowPositionNode = W.still; m.shadowSide = T.DoubleSide; const N = varying(W.N), dye = varying(W.i1)
    return { Q: positionWorld, N, dye, turn: 0, lamp: vec3(1), tone: vec3(0.5), hallTone: vec3(0.5), open: float(1), shown: float(1), room: vec4(0), E: () => varying(light.air(W.P, normalize(W.N))), w: { A: float(HALF), half: float(PI), y: positionWorld.y, inRoom: float(1), out: float(0) }, V: () => normalize(cameraPosition.sub(positionWorld)) }
  }
  sees(Q, R, rough) { return this.light.seen(Q, R, rough) }
  sunSeen() { const { light } = this; return float(light.stillShade).mul(float(light.nearShade)) }
  shade({ N, coatSeen, held, see, base, V, ...o }) { return this.light.shade({ ...o, normal: N, ...(coatSeen && { coatSeen }), metal: o.metal ?? float(0) }) }
  finish(c) { return this.light.finish(c) }
  bend() { return null }
  bendNow(al, r, y) { return [0, y, 0] }
}
