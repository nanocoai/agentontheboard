// SPDX-License-Identifier: Apache-2.0
// What is around the rocket when it flies: the sky from the soft colour behind the house up to the dark with its stars, the earth
// below, and puffs: the smoke under the fire and the clouds one goes through. Nothing of it is there while the office works.
import * as T from 'three/webgpu'
import { Fn, attribute, cameraPosition, dot, exp, float, length, mix, mx_fractal_noise_float, normalize, positionGeometry, positionWorld, pow, smoothstep, varying, vec3, vec4 } from 'three/tsl'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { uniform } from '../engine/uniform.js'
import { SUN } from './plan.js'
const { sin, cos, sqrt, PI, max, min } = Math, PUFFS = phone ? 40 : 90
// what is far away is drawn before everything that stands in the picture, one after the other: the sky, the stars, the air round the earth, the earth
const first = { transparent: false, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }
const clear = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }
let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
export class Sky {
  constructor(stage) {
    this.stage = stage; this.k = uniform(0); this.low = uniform(new T.Color()); this.time = uniform(0); this.haze = uniform(1); this.late = uniform(0); this.sunny = uniform(new T.Vector3(...SUN).normalize()); const g = this.group = new T.Group(); g.name = 'sky'; g.visible = false; stage.scene.add(g); this.dome(); this.stars(); this.earth(); this.puffs = []; this.puff()
  }
  // k: 0 the plain colour behind the house, 0.35 a clear blue (late: the last light of the day), 0.6 violet, 1 the dark. haze: the plain colour stays at the horizon, where the ground ends
  dome() {
    const m = new T.NodeMaterial(); Object.assign(m, { ...first, side: T.BackSide, blendDst: T.ZeroFactor }); const { k } = this
    m.fragmentNode = Fn(() => { const d = normalize(positionWorld.sub(cameraPosition)), h = d.y.mul(0.5).add(0.5), blue = mix(mix(vec3(0.95, 1.25, 1.5), vec3(0.2, 0.52, 1.15), smoothstep(0.4, 0.78, h)), mix(vec3(1.1, 0.5, 0.26), vec3(0.07, 0.1, 0.3), smoothstep(0.4, 0.74, h)), this.late), dusk = mix(vec3(1.5, 0.62, 0.42), vec3(0.2, 0.12, 0.46), smoothstep(0.38, 0.72, h)), dark = mix(vec3(0.03, 0.045, 0.13), vec3(0.003, 0.004, 0.016), smoothstep(0.35, 0.75, h)), up = mix(float(1), smoothstep(0.49, 0.68, h), this.haze); const c = mix(mix(mix(vec3(this.low), squash(blue), smoothstep(0, 0.35, k).mul(up)), squash(dusk), smoothstep(0.35, 0.62, k)), squash(dark), smoothstep(0.62, 1, k)); return vec4(c, 1) })()
    const o = this.ball = new T.Mesh(new T.SphereGeometry(60, 32, 20), m); Object.assign(o, { frustumCulled: false, renderOrder: -20 }); this.group.add(o)
  }
  // every star is a small round light of a few points of the screen: so none of them flickers
  stars() {
    const n = phone ? 260 : 620, g = new T.InstancedBufferGeometry(), a = new Float32Array(n * 4); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); for (let i = 0; i < n; i++) { const y = rnd() * 2 - 1, r = sqrt(1 - y * y), w = rnd() * PI * 2; a.set([cos(w) * r, y, sin(w) * r, rnd()], i * 4) } g.setAttribute('star', new T.InstancedBufferAttribute(a, 4)); g.instanceCount = n
    const X = this.X = uniform(new T.Vector3(1, 0, 0)), Y = this.Y = uniform(new T.Vector3(0, 1, 0)), s = attribute('star', 'vec4'), p = positionGeometry, big = this.big = uniform(0.1), m = new T.NodeMaterial(); Object.assign(m, { ...first, blendDst: T.OneFactor }); const kind = varying(s.w), at = varying(p.xy)
    m.positionNode = cameraPosition.add(s.xyz.mul(50)).add(X.mul(p.x).add(Y.mul(p.y)).mul(big).mul(pow(s.w, 6).mul(2.4).add(0.8))); m.fragmentNode = Fn(() => { const r = length(at), v = exp(r.mul(r).mul(-5)), tone = mix(vec3(0.75, 0.85, 1.2), vec3(1.2, 1, 0.75), smoothstep(0.3, 0.8, kind.mul(7.3).fract())); return vec4(tone.mul(v).mul(smoothstep(0.55, 0.95, this.k)).mul(pow(kind, 2).mul(0.9).add(0.25)), 0) })()
    const o = new T.Mesh(g, m); Object.assign(o, { frustumCulled: false, renderOrder: -19 }); this.group.add(o)
  }
  // a small friendly earth: sea, land, clouds that go slowly round, and the thin blue air at its edge
  earth() {
    const m = new T.NodeMaterial(), Q = varying(normalize(positionGeometry)), N = varying(normalize(positionGeometry)), t = this.time, sun = this.sunny; Object.assign(m, { ...first, blendDst: T.ZeroFactor }); m.fragmentNode = Fn(() => {
      const V = normalize(cameraPosition.sub(positionWorld)), nv = dot(N, V).clamp(), far = mx_fractal_noise_float(Q.mul(1.4).add(31), 3), land = smoothstep(0.02, 0.09, mx_fractal_noise_float(Q.mul(2.3).add(vec3(4.2, 1.1, 0.3)), 4, 2.1, 0.5)), dry = smoothstep(-0.1, 0.4, mx_fractal_noise_float(Q.mul(5).add(9), 3)), spin = t.mul(0.004), c = spin.cos(), s = spin.sin(), q0 = vec3(Q.x.mul(c).sub(Q.z.mul(s)), Q.y.mul(1.6), Q.x.mul(s).add(Q.z.mul(c))), q = q0.add(vec3(far, dry, far.negate()).mul(0.16)), cloud = smoothstep(0.02, 0.5, mx_fractal_noise_float(q.mul(3.4), 7, 2.1, 0.58)).mul(0.94), day = dot(N, sun), light = smoothstep(-0.12, 0.7, day), towns = pow(mx_fractal_noise_float(Q.mul(46), 3).mul(0.5).add(0.5).clamp(), 5).mul(land).mul(smoothstep(0.05, 0.35, dry.add(0.25))).mul(cloud.oneMinus()).mul(smoothstep(0.06, -0.16, day))
      const sea = mix(vec3(0.03, 0.16, 0.42), vec3(0.06, 0.32, 0.55), nv.oneMinus()), ground = mix(vec3(0.13, 0.3, 0.1), vec3(0.42, 0.34, 0.17), dry), all = mix(mix(sea, ground, land), vec3(0.95, 0.96, 1), cloud).mul(light.mul(1.5).add(0.012)).add(vec3(3.4, 1.9, 0.7).mul(towns)), rim = pow(nv.oneMinus(), 3.4); return vec4(squash(all.add(vec3(0.16, 0.42, 1.05).mul(rim).mul(light.mul(0.95).add(0.03)))), 1) })()
    const air = new T.NodeMaterial(); Object.assign(air, { ...first, blendDst: T.OneMinusSrcAlphaFactor, side: T.BackSide }); air.fragmentNode = Fn(() => { const V = normalize(cameraPosition.sub(positionWorld)), nv = dot(normalize(positionGeometry), V).abs(), l = smoothstep(-0.3, 0.6, dot(normalize(positionGeometry), sun)), a = pow(nv.mul(3.1).clamp(), 2.6).mul(l).mul(0.9); return vec4(squash(vec3(0.2, 0.55, 1.5)).mul(a), a) })()
    const o = this.globe = new T.Group(), shape = new T.SphereGeometry(1, 96, 64); o.add(new T.Mesh(shape, m)); const a = new T.Mesh(shape, air); a.scale.setScalar(1.045); a.renderOrder = -17; o.add(a); o.children[0].renderOrder = -16; o.children.forEach(q => { q.frustumCulled = false }); o.visible = false; this.group.add(o)
  }
  // ---- puffs: soft round clouds that always look at the eye, lighter above, and warm from below while a fire burns. Near the floor
  // they rise from (`floor`) they get thin, so that no straight line is seen where one goes into it
  puff() {
    const g = this.shape = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); this.data = new Float32Array(PUFFS * 8); const b = this.buffer = new T.InstancedInterleavedBuffer(this.data, 8, 1); b.setUsage(T.DynamicDrawUsage); g.setAttribute('c0', new T.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('c1', new T.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 0
    const c0 = attribute('c0', 'vec4'), c1 = attribute('c1', 'vec4'), p = positionGeometry, m = new T.NodeMaterial(); Object.assign(m, clear); const at = varying(p.xy), more = varying(c1.xyz), high = varying(c0.y.add(this.X.y.mul(p.x).add(this.Y.y.mul(p.y)).mul(c0.w)).sub(c1.w)), warm = this.warm = uniform(0), tone = this.tone = uniform(new T.Vector3(1, 1, 1)); m.positionNode = c0.xyz.add(this.X.mul(p.x).add(this.Y.mul(p.y)).mul(c0.w))
    m.fragmentNode = Fn(() => { const r = length(at), n = mx_fractal_noise_float(vec3(at.mul(1.7), more.y), 4, 2.1, 0.55), d = smoothstep(1, 0.18, r.add(n.mul(0.62)).add(smoothstep(0.7, 1, r).mul(0.6))), up = at.y.mul(0.5).add(0.5).add(n.mul(0.35)), c = mix(vec3(0.6, 0.6, 0.7), vec3(1.15, 1.12, 1.08), smoothstep(0.05, 0.85, up)).mul(tone).add(vec3(2.2, 0.75, 0.16).mul(warm).mul(more.z).mul(smoothstep(0.75, 0.05, up))), a = d.mul(more.x).mul(smoothstep(0, 1, high)); return vec4(squash(c).mul(a), a) })()
    const o = new T.Mesh(g, m); Object.assign(o, { frustumCulled: false, renderOrder: 9, visible: false, name: 'puffs' }); this.stage.scene.add(o); this.clouds = o
    // the fire shines on the boards below it
    const q = new T.NodeMaterial(); Object.assign(q, clear); this.shine = uniform(0); const f = varying(positionGeometry.xy); q.fragmentNode = Fn(() => { const r = length(f), a = pow(smoothstep(1, 0, r), 1.7).mul(this.shine).mul(0.78); return vec4(squash(vec3(3.2, 1.15, 0.22)).mul(a), a) })(); const d = this.disc = new T.Mesh(new T.PlaneGeometry(2, 2), q); Object.assign(d, { frustumCulled: false, renderOrder: 7, visible: false, name: 'the shine of the fire' }); d.rotation.x = -PI / 2; d.scale.setScalar(5.2); this.stage.scene.add(d)
  }
  /** One more puff: where, how fast, how big at first and at the end, how long, how thick, how much of the fire it has, and the floor below it. */
  add(o) { if (this.puffs.length >= PUFFS) this.puffs.shift(); this.puffs.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, from: 0.5, to: 2, long: 3, thick: 0.6, fire: 0, drag: 1.2, floor: -1e4, t: 0, seed: rnd() * 90, ...o }) }
  shines(x, y, z, k) { const { disc } = this; disc.visible = k > 0.01; this.shine.value = k; disc.position.set(x, y, z) }
  clean() { this.shines(0, 0, 0, 0); this.puffs.length = 0; this.shape.instanceCount = 0; this.clouds.visible = false }
  /** The earth: how big it is and where its middle stands, seen from the eye. */
  world(x, y, z, r) { const c = this.stage.view.seenAt, o = this.globe; o.visible = r > 0; if (r > 0) { o.position.set(c.x + x, c.y + y, c.z + z); o.scale.setScalar(r) } }
  // after the eye has its place
  update(dt, camera) {
    const { group, puffs, data } = this, e = camera.matrixWorld.elements; this.time.value += dt; this.X.value.set(e[0], e[1], e[2]).normalize(); this.Y.value.set(e[4], e[5], e[6]).normalize(); if (group.visible) { this.ball.position.copy(camera.position); this.big.value = 50 * Math.tan(camera.fov * PI / 360) * 2 / innerHeight * 2.3; const bg = this.stage.scene.background; if (bg?.isColor) this.low.value.copy(bg) }
    let n = 0; const c = camera.position; for (const p of puffs) { p.t += dt; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt } this.puffs = puffs.filter(p => p.t < p.long); this.puffs.sort((a, b) => (b.x - c.x) ** 2 + (b.y - c.y) ** 2 + (b.z - c.z) ** 2 - (a.x - c.x) ** 2 - (a.y - c.y) ** 2 - (a.z - c.z) ** 2)
    for (const p of this.puffs) { const k = p.t / p.long, size = p.from + (p.to - p.from) * (1 - (1 - k) ** 2.2), a = min(1, p.t / 0.25) * (1 - k) ** 1.2; data.set([p.x, p.y, p.z, size, p.thick * a, p.seed + p.t * 0.12, p.fire * max(0, 1 - p.t * 1.1), p.floor], n++ * 8) } this.shape.instanceCount = n; this.clouds.visible = n > 0; if (n) { this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, n * 8); this.buffer.needsUpdate = true }
  }
}
export { rnd }
