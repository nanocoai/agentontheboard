// SPDX-License-Identifier: Apache-2.0
// What floats round the club far out: lanterns that rise, pieces of ice and stone that turn and catch the light, dust that glows. All of
// it drifts past while the whale swims, comes in again far ahead, and stays outside of the arches. One draw call for each kind; under the
// glass and in a still lake they are seen once more.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, cross, dot, exp, float, floor, fract, length, max, min, mix, normalGeometry, normalize, positionGeometry, pow, reflect, screenSize, sin, smoothstep, step, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { moved, unmoved } from './lean.js'
export const SPEED = 11 // metres in a second
const LONG = 460, WIDE = 230, MANY = { lantern: phone ? 340 : 1100, shard: phone ? 130 : 420, mote: phone ? 240 : 800 }, ADD = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }
const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647
export class Drift {
  constructor(light, far) { Object.assign(this, { light, far, time: uniform(0), way: uniform(0), size: uniform(1), one: uniform(new T.Vector3()), two: uniform(new T.Vector3()), gloss: uniform(0), lake: uniform(-46), on: uniform(1), kind: null, speed: SPEED }) }
  build() {
    this.sets = { lantern: this.lanterns(), shard: this.shards(), mote: this.motes() }; this.group = new T.Group(); this.under = new T.Group(); this.group.visible = this.under.visible = false
    for (const [k, { g, m }] of Object.entries(this.sets)) for (const to of [this.group, this.under]) { const mesh = new T.Mesh(g, m); Object.assign(mesh, { frustumCulled: false, name: `drift ${k}`, visible: false }); mesh.renderOrder = to === this.under ? -2.8 : 0.5; mesh.of = k; to.add(mesh) } return this
  }
  // Where each one is: `at` holds its place in the long box, `how` its size, its phase, its share of the second colour, its speed
  seeds(n, seed, near) {
    const r = rnd(seed), at = new Float32Array(n * 4), how = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const close = i % 5 === 0 ? 1 : 0, wide = close ? 60 : WIDE; let x, y; do { x = (r() * 2 - 1) * wide; y = -52 + r() * (close ? 86 : 150) } while (abs2(x, y) < near); at.set([x, y, r() * LONG, r() * 6.283], i * 4); how.set([0.45 + r() ** 2.2 * 1.15, r(), r(), 0.6 + r() * 0.8], i * 4) } return { at: new T.InstancedBufferAttribute(at, 4), how: new T.InstancedBufferAttribute(how, 4) }
  }
  // the middle of one, in the world, and how much it is there (0 at both ends of the way)
  middle(rise) {
    const A = attribute('at', 'vec4'), H = attribute('how', 'vec4'), t = this.time, z = fract(A.z.add(this.way.mul(H.w.mul(0.3).add(0.85))).div(LONG)), y = rise ? fract(A.y.add(52).add(t.mul(H.w).mul(rise)).div(150)).mul(150).sub(52) : A.y.add(sin(t.mul(0.21).add(A.w)).mul(1.4)), sway = vec2(sin(t.mul(0.31).mul(H.w).add(A.w)), cos(t.mul(0.27).mul(H.w).add(A.w.mul(1.7)))).mul(1.3), Q = vec3(A.x.add(sway.x), y, z.mul(LONG).sub(LONG * 0.74).add(sway.y))
    // never inside the arches or on the deck: whatever would come there passes at the side
    const push = max(float(1).sub(length(vec3(Q.x.div(13), Q.y.sub(1).div(12), Q.z.sub(3).div(27)))), 0), P = Q.add(vec3(step(0, A.x).mul(2).sub(1).mul(push).mul(17), 0, 0)); return { A, H, P, there: smoothstep(0, 0.09, z).mul(smoothstep(1, 0.93, z)).mul(rise ? smoothstep(-52, -40, y).mul(smoothstep(98, 80, y)) : 1).mul(this.on) }
  }
  // Lanterns of paper, warm inside, with ribs. Seen from every side they look the same, so each is one flat picture that turns to the
  // eye; those over a lake are drawn once more, upside down.
  lanterns() {
    const n = MANY.lantern, g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); const twice = new Float32Array(n * 2); for (let i = 0; i < n * 2; i++) twice[i] = i % 2; const s = this.seeds(n, 77, 1), both = (a, k) => { const b = new Float32Array(n * 2 * k); for (let i = 0; i < n; i++) for (const j of [0, 1]) b.set(a.array.subarray(i * k, i * k + k), (i * 2 + j) * k); return new T.InstancedBufferAttribute(b, k) }; g.setAttribute('at', both(s.at, 4)); g.setAttribute('how', both(s.how, 4)); g.setAttribute('twin', new T.InstancedBufferAttribute(twice, 1)); g.instanceCount = n * 2
    const m = new T.NodeMaterial(); Object.assign(m, ADD, { side: T.DoubleSide, forceSinglePass: true }); const { H, P, there, A } = this.middle(0.5), twin = attribute('twin', 'float'), lake = this.lake, low = step(-900, lake), S = vec3(P.x, mix(P.y, lake.mul(2).sub(P.y), twin), P.z), up = mix(float(1), float(-1), twin); const eye = moved(cameraPosition), size = H.x.mul(this.size), to = normalize(vec3(eye.x.sub(S.x), 0.0001, eye.z.sub(S.z))), side = vec3(to.z, 0, to.x.negate()), lean = sin(this.time.mul(0.6).add(A.w)).mul(0.1), corner = positionGeometry, far = length(eye.sub(S)), big = size.max(far.mul(0.0022)), halo = 2.6
    const on = there.mul(mix(float(1), low.mul(smoothstep(lake, lake.add(3), P.y)).mul(smoothstep(lake, lake.add(1), eye.y)), twin)), X = side.mul(corner.x).add(vec3(0, corner.y.mul(up), 0)).add(side.mul(corner.y.mul(lean))); m.positionNode = unmoved(S.add(X.mul(big.mul(halo)))); const p = varying(corner.xy.mul(halo)), hue = varying(mix(this.one, this.two, step(0.62, H.z)).mul(H.y.mul(0.35).add(0.8)).mul(sin(this.time.mul(H.w.mul(3)).add(A.w.mul(9))).mul(0.05).add(0.95))), k = varying(on), soft = varying(size.div(big)), ghost = varying(twin), dist = varying(far)
    m.fragmentNode = Fn(() => {
      const y = p.y, w = float(0.66).add(cos(y.mul(1.15)).mul(0.14)).sub(smoothstep(-0.4, -0.95, y).mul(0.2)), body = smoothstep(0.06, -0.06, abs(p.x).sub(w)).mul(smoothstep(0.06, -0.06, abs(y).sub(0.95))), r = length(vec2(p.x, p.y.add(0.35).mul(0.85))), fire = exp(r.mul(r).mul(-1.9)), ribs = smoothstep(0.1, 0.02, abs(fract(y.mul(3.2).add(0.5)).sub(0.5))).mul(0.16), edge = smoothstep(0.1, 0, abs(abs(y).sub(0.9))).mul(0.5), round = float(1).sub(pow(abs(p.x).div(w).clamp(0, 1), 3).mul(0.45)), glow = exp(dot(p, p).mul(-0.95)).sub(0.0018).max(0).mul(0.15)
      const c = hue.mul(fire.mul(1.35).add(0.24)).mul(round).mul(ribs.add(edge).oneMinus()).add(vec3(1, 0.85, 0.5).mul(exp(r.mul(r).mul(-14))).mul(1.1)), a = body.mul(k).mul(soft.mul(soft)), haze = exp(dist.div(-420)), water = mix(float(1), smoothstep(-1, 1.2, sin(y.mul(9).add(this.time.mul(2.1)))).mul(0.3).add(0.34), ghost); return vec4(squash(c.mul(this.light.exposure).mul(haze).mul(water)).mul(a).add(squash(hue.mul(glow).mul(haze).mul(water)).mul(k)), a.mul(mix(float(1), float(0.55), ghost)))
    })(); return { g, m }
  }
  // ice, or stone: facets that flash when they turn
  shards() {
    const n = MANY.shard, g = new T.InstancedBufferGeometry(), body = new T.IcosahedronGeometry(1, 1), p = body.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = [x, y, z].map(v => Math.round(v * 1e3) / 1e3), k = 0.66 + 0.62 * Math.abs(Math.sin(q[0] * 7.1 + q[1] * 11.3 + q[2] * 5.7)); p.setXYZ(i, x * k * 0.8, y * k * 1.12, z * k * 0.92) } body.computeVertexNormals(); g.setAttribute('position', p); g.setAttribute('normal', body.attributes.normal); const s = this.seeds(n, 31, 1.15); g.setAttribute('at', s.at); g.setAttribute('how', s.how); g.instanceCount = n
    const m = new T.NodeMaterial(), { A, H, P, there } = this.middle(0), axis = normalize(vec3(sin(A.w.mul(3)), cos(A.w.mul(2)), sin(A.w.mul(5).add(1)))), turn = this.time.mul(H.w.mul(0.42)).add(A.w.mul(7)), spin = v => v.mul(cos(turn)).add(cross(axis, v).mul(sin(turn))).add(axis.mul(dot(axis, v)).mul(cos(turn).oneMinus())), big = pow(H.x, 2.4).mul(this.size).mul(2.4).mul(there); m.positionNode = unmoved(P.add(spin(positionGeometry).mul(big)))
    const N0 = varying(spin(normalGeometry)), at = varying(P.add(spin(positionGeometry).mul(big))), hue = varying(mix(this.one, this.two, H.z)), inside = varying(length(positionGeometry)); m.fragmentNode = Fn(() => {
      const N = normalize(N0), V = normalize(moved(cameraPosition).sub(at)), L = this.far.sunAt, R = reflect(V.negate(), N), lit = dot(N, L).mul(0.5).add(0.5), rim = pow(float(1).sub(abs(dot(N, V))), 3), sky = this.far.heaven.over(normalize(vec3(R.x, abs(R.y).add(0.02), R.z)), float(0.35)), flash = pow(dot(R, L).max(0), 26).mul(3.2).add(pow(dot(R, normalize(vec3(-0.2, 0.7, 0.68))).max(0), 40).mul(1.4)), stone = hue.mul(this.far.sunHue).mul(lit.mul(lit).mul(0.62).add(0.03)), ice = hue.mul(sky.mul(1.2).add(lit.mul(0.16))).add(hue.mul(rim.mul(0.5))).add(flash.mul(hue)).add(hue.mul(inside.oneMinus().max(0)).mul(0.3)), far = length(moved(cameraPosition).sub(at)); return vec4(squash(mix(mix(stone, ice, this.gloss), this.far.low.mul(1.4), smoothstep(90, 420, far).mul(0.7)).mul(this.light.exposure)), far.add(1))
    })(); return { g, m }
  }
  // dust: points of light, never smaller than two points of the screen
  motes() {
    const n = MANY.mote, g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); const s = this.seeds(n, 53, 0); for (let i = 0; i < n; i++) { const a = s.at.array, k = i * 4; a[k] *= i % 2 ? 0.2 : 0.6; a[k + 1] = i % 2 ? -2 + (a[k + 1] + 52) * 0.13 : a[k + 1] * 0.6 } g.setAttribute('at', s.at); g.setAttribute('how', s.how); g.instanceCount = n
    const m = new T.NodeMaterial(); Object.assign(m, ADD); const A = attribute('at', 'vec4'), H = attribute('how', 'vec4'), t = this.time, z = fract(A.z.add(this.way.mul(H.w.mul(0.12).add(0.1))).div(LONG)), P = vec3(A.x.add(sin(t.mul(0.4).mul(H.w).add(A.w)).mul(0.9)), A.y.add(sin(t.mul(0.33).add(A.w.mul(3))).mul(0.6)), z.mul(LONG * 0.42).sub(LONG * 0.3)), c = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(unmoved(P), 1))), w = c.w, least = float(3.4).div(screenSize.y), size = H.x.mul(this.size).mul(cameraProjectionMatrix.element(1).element(1)).div(w.max(0.05)), big = max(size, least), corner = positionGeometry
    m.vertexNode = vec4(c.xy.add(vec2(corner.x.mul(screenSize.y.div(screenSize.x)), corner.y).mul(big).mul(w)), c.z, w); const p = varying(corner.xy), k = varying(min(size.div(least), 1).mul(smoothstep(0, 0.1, z)).mul(smoothstep(1, 0.9, z)).mul(smoothstep(0.4, 1.6, w)).mul(sin(t.mul(H.w.mul(1.7)).add(A.w.mul(5))).mul(0.4).add(0.6)).mul(this.on)), hue = varying(mix(this.one, this.two, step(0.5, H.z))); m.fragmentNode = Fn(() => vec4(hue.mul(exp(dot(p, p).mul(-4.5)).sub(0.011).max(0)).mul(k).mul(0.62), 0))(); return { g, m }
  }
  // what this place has, or nothing (null)
  set(place) {
    const o = place?.drift ?? null; this.kind = o?.kind ?? null; this.group.visible = this.under.visible = !!o; for (const to of [this.group, this.under]) for (const mesh of to.children) mesh.visible = mesh.of === this.kind; if (!o) return; this.size.value = o.size; this.one.value.set(...o.hues[0]); this.two.value.set(...o.hues[1]); this.gloss.value = o.gloss ?? 0; this.lake.value = place.ground === 'still' ? place.still.level : -999
    const n = MANY[o.kind] * Math.min(1, o.many) | 0; this.sets[o.kind].g.instanceCount = o.kind === 'lantern' ? n * (place.ground === 'still' ? 2 : 1) * (place.ground === 'still' ? 1 : 2) : n
  }
  // For a picture that is to be remembered: the drift begins there where, in the next seconds, no stone comes between the eye and the club.
  // sights: a few of the places the eye will stand at, with the second
  clear(sights) {
    if (this.kind !== 'shard') return; const { at, how } = this.sets.shard.g.attributes, n = this.sets.shard.g.instanceCount, a = at.array, h = how.array, t0 = this.time.value, from = this.way.value, size = this.size.value * 2.4; let best = from, least = 1e9
    for (let k = 0; k < 40 && least > 0; k++) { const way = from + k * 7.3; let bad = 0; for (const { p, t } of sights) for (let i = 0; i < n * 4; i += 4) { const x = a[i], f = h[i + 3], z = frac((a[i + 2] + (way + t * SPEED) * (f * 0.3 + 0.85)) / LONG) * LONG - LONG * 0.74 + Math.cos((t0 + t) * 0.27 * f + a[i + 3] * 1.7) * 1.3; if (z > p.z - 2 || z < -30) continue; const X = x + Math.sin((t0 + t) * 0.31 * f + a[i + 3]) * 1.3, y = a[i + 1] + Math.sin((t0 + t) * 0.21 + a[i + 3]) * 1.4, push = Math.max(1 - Math.hypot(X / 13, (y - 1) / 12, (z - 3) / 27), 0) * 17 * (x < 0 ? -1 : 1), dx = X + push - p.x, dy = y - p.y, dz = z - p.z, ex = -p.x, ey = 3 - p.y, ez = 2 - p.z, e = Math.hypot(ex, ey, ez), far = (dx * ex + dy * ey + dz * ez) / e, r = h[i] ** 2.4 * size; if (far < 1 || far > e + 8) continue; const off = Math.sqrt(Math.max(dx * dx + dy * dy + dz * dz - far * far, 0)), room = 17 * far / e; if (off < room + r) bad += (r / far) ** 2 } if (bad < least) { least = bad; best = way } }
    this.way.value = best
  }
  update(dt) { if (!this.group.visible) return; this.time.value += dt; this.way.value += dt * this.speed }
}
const frac = x => x - Math.floor(x), abs2 = (x, y) => Math.hypot(x / 15, (y - 1) / 12)
