// SPDX-License-Identifier: Apache-2.0
// Where the rocket of the house goes: to the places of the Tower (office/places.js; the number of a flight is its place, for
// everybody and in both looks). They are made quietly beside the game when the tank is more than half full (office/journey.js).
// They were made for a tower that stands in the middle of the world. Here the rocket takes its place for the last seconds of the
// film, and the eye goes the same way around it, as much closer as a rocket is smaller; the house is put away as long as one looks.
// (Where that way is made for something as large as a tower, the rocket has one of its own.)
//   rise(t)          the last seconds of the climb: the stars become lines
//   arrive()         one is there. False: the place is not ready (or it is the first flight: the earth is in sky.js)
//   path(t, at)      where the eye is t seconds later, when the middle of the rocket is at `at`; yaw: where it looks from in the end
//   key              where the light on the rocket comes from
//   leave()          home again
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { uniform } from '../engine/uniform.js'
import { Journey } from '../office/journey.js'
import { placeOf } from '../office/places.js'
import { SUN } from '../office/plan.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { atan2, asin, sin, cos, max, min } = Math, mix = (a, b, k) => a + (b - a) * k, ease = (t, a, b) => { const k = max(0, min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k) }
const HOWFAR = { orbit: 0.9, moon: 0.75, mars: 0.88 } // how much of the rush of stars it takes to get there
const MIDDLE = V(0, 2, 0), SMALL = { nebula: 0.13, galaxy: 0.105 } // the middle of a tower with one floor (office/heavens.js: frame), and how much smaller a rocket is
// a way of its own. a: around the rocket, 0 is right in front of what one came for; b: from above; r: how near; lens; side: so far beside the rocket one looks. Each from the first moment to the last; tall: on a screen that is higher than wide
const OWN = {
  comet: { a: [1.05, 0.46], b: [0.34, 0.04], r: [9, 12], lens: [62, 52], side: [0, 2.1], tall: { a: 0.12, b: 0.3 } },
  hole: { a: [1.05, 0.36], b: [0.24, 0.02], r: [9, 12.5], lens: [58, 46], side: [0, 2.3], tall: { a: 0.1, b: 0.22 } }
}
const BRIGHT = 0.4, LEAST = V(0.3, 0.31, 0.36) // the light of a place in the measure of the house (the Tower shows its sky darker than the house its rooms), and what there is of it at least: no side of the rocket is black
export const DEEP = 14000 // so far away is the sky of a place
export class Voyage extends Journey {
  constructor(s) {
    super({ picture: s.picture, scene: s.scene, camera: s.camera, link: s.link, house: s.house, get launch() { return s.launch }, get together() { return s.together }, light: { exposure: uniform(0.62), sun: uniform(V(6, 5.6, 5)) }, tower: { floors: 1, home: 0, apart: uniform(1) }, city: { mist: uniform(0), dome: {}, tops: heaps() } })
    this.fall = this.yaw = 0; this.on = false; this.sun = V()
  }
  // The ice and the dust of a place ask what light falls on them there; the rocket and its crew are asked by the house
  takeOver() { const { house, tower } = this.s; tower.around = house.outside }
  homeFor(number) { return placeOf(number).kind === 'moon' } // there the earth comes up, with its own picture
  tidy() { super.tidy(); if (this.home && !this.on && !this.homeFor(this.number)) { this.home.dispose(); this.home = null } }
  prepare(number = this.number) { if (number > 1) return super.prepare(number); this.number = number; this.tidy(); return Promise.resolve() }
  // (whoever opens the page while the rocket is up there may want to see it too)
  watch(dt) { super.watch(dt); if (this.wait === 1 && this.old > 5 && this.s.together?.state?.phase === 'join') this.prepare() }
  rise(dt, t) { if (this.ready) this.rush?.update(dt, 'rise', t, HOWFAR[this.there.spec.kind] ?? 1) }
  arrive() {
    if (!this.ready) return false; const { there } = this; this.on = true; this.t = 0; this.still(); this.show(there); there.update(0, 0, this); this.lights(there); this.old = max(this.old, 9)
    this.yaw = this.path(9.6, MIDDLE).a; this.light(); return true
  }
  // The sun of most places stands low in the west. Where one looks towards it, the light on the rocket comes half from the side of the eye, as in every film: else one would see no face
  light() {
    const { yaw } = this, eye = V(sin(yaw), 0, cos(yaw)), right = V(cos(yaw), 0, -sin(yaw)), sun = V(...SUN).setY(0.42).normalize(); this.key = sun.dot(eye) > 0.3 ? sun : eye.multiplyScalar(0.62).addScaledVector(right, sun.dot(right) < 0 ? -0.7 : 0.7).add(V(0, 0.42, 0)).normalize()
  }
  path(t, middle) {
    const { there } = this, { kind } = there.spec, wide = innerWidth / innerHeight, tall = wide < 1, own = OWN[kind]
    if (own) {
      const k = ease(t, 0, 9.2), of = (q, last = q[1]) => mix(q[0], last, k), f = there.face, a = atan2(-f.x, -f.z) + of(own.a, tall ? own.tall.a : own.a[1]), side = tall ? 0 : of(own.side), lens = of(own.lens) * (tall ? 1.25 : 1)
      return { to: V(cos(a) * side, 0, -sin(a) * side).add(middle), a, b: of(own.b, tall ? own.tall.b : own.b[1]), r: of(own.r) * (tall ? 1.5 : 1), lens, roll: 0.1 * (1 - k), deep: DEEP }
    }
    const { at, to, fov, roll = 0 } = this.shot(t), k = (SMALL[kind] ?? 0.2) * (tall ? 1.2 : 1); for (const p of [at, to]) p.sub(MIDDLE).multiplyScalar(k); const far = at.length(), more = far > 14 ? (far / 14) ** -0.35 : max(1, 9.5 / far); at.multiplyScalar(more); to.multiplyScalar(more * (tall ? 1 : 0.8)) // (from very far away one would see no rocket, and from too near nothing else)
    const way = at.clone().sub(to), r = way.length(); return { to: to.add(middle), a: atan2(way.x, way.z), b: asin(way.y / r), r, lens: fov, roll, deep: DEEP }
  }
  // no star runs any more
  still() { const { rush } = this; if (rush) { rush.mesh.visible = false; rush.k.value = 0 } this.flash.value = 0 }
  leave() { this.still(); if (!this.on) return; this.on = false; this.show(null) }
  update(dt, camera) { this.camera = camera; this.watch(dt); if (!this.on) return; this.t += dt; this.there.update(dt, this.t, this); this.lights(this.there) }
  lights(place) { const { sides } = this.s.house; this.s.light.sun.value.copy(place.sun); this.sun.copy(place.sun).multiplyScalar(BRIGHT); this.known?.sides.forEach((v, k) => sides.array[k].copy(v).multiplyScalar(place.fill).add(place.base).multiplyScalar(BRIGHT).add(LEAST)) }
}
// soft heaps, the same on every side, so that they can be laid side by side: the northern lights are made of them
function heaps(N = phone ? 64 : 128) {
  const d = new Uint8Array(N * N * 4), h = (x, y, n) => { const q = Math.sin((x % n) * 127.1 + (y % n) * 311.7 + n * 74.7) * 43758.5453; return q - Math.floor(q) }, soft = t => t * t * (3 - 2 * t)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0, a = 0.5, all = 0; for (const n of [4, 8, 16, 32]) { const u = x / N * n, w = y / N * n, i = Math.floor(u), j = Math.floor(w), p = soft(u - i), q = soft(w - j); v += ((h(i, j, n) * (1 - p) + h(i + 1, j, n) * p) * (1 - q) + (h(i, j + 1, n) * (1 - p) + h(i + 1, j + 1, n) * p) * q) * a; all += a; a *= 0.55 } d.set([128, 128, min(255, v / all * 255), 255], (y * N + x) * 4) }
  const t = new T.DataTexture(d, N, N); Object.assign(t, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, needsUpdate: true }); return t
}
