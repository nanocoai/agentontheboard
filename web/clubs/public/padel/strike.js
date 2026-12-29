// SPDX-License-Identifier: Apache-2.0
// The stroke, made visible: a sweep of light behind every fast racket, and thin lightning when a smash is perfect.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraProjectionMatrix, cameraViewMatrix, cross, exp, float, fract, max, mix, normalize, pow, sin, smoothstep, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { min, random, hypot, floor } = Math, R = (a, b) => a + (b - a) * random()
const add = { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }

// ---- the sweep: the last places of the racket, joined by a soft curve. Only speed makes it light up.
const KEEP = 9, CUT = phone ? 2 : 4, ROWS = (KEEP - 1) * CUT + 1, LIFE = 0.13
export class Sweep {
  constructor(light, sea) { Object.assign(this, { light, sea }); this.p = V(); this.q = V() }
  build(players) {
    this.all = players.map(b => ({ b, list: [], last: null })); const n = this.all.length * ROWS, g = new T.BufferGeometry(), idx = []; this.at = new T.BufferAttribute(new Float32Array(n * 6), 3).setUsage(T.DynamicDrawUsage); this.how = new T.BufferAttribute(new Float32Array(n * 8), 4).setUsage(T.DynamicDrawUsage); this.dye = new T.BufferAttribute(new Float32Array(n * 6), 3).setUsage(T.DynamicDrawUsage); g.setAttribute('position', this.at); g.setAttribute('how', this.how); g.setAttribute('dye', this.dye)
    this.all.forEach((_, k) => { for (let i = 0; i < ROWS - 1; i++) { const a = (k * ROWS + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } }); g.setIndex(idx)
    const m = new T.NodeMaterial(); Object.assign(m, add); const H = varying(attribute('how', 'vec4')), C = varying(attribute('dye', 'vec3')) // across (0 hand, 1 tip), age 0 to 1, strength, metres
    m.fragmentNode = Fn(() => {
      const x = H.x.clamp(), u = H.y.clamp(), hair = texture(this.sea.pattern, vec2(x.mul(0.33), H.w.mul(0.05).add(0.2))).b.mul(1.5).add(0.15), edge = smoothstep(1, 0.93, x).mul(smoothstep(0, 0.35, x)), rim = exp(abs(x.sub(0.9).mul(13)).pow(2).negate()), body = pow(x, 1.6).mul(hair).mul(0.5), a = pow(u.oneMinus(), 1.7).mul(smoothstep(0, 0.06, u))
      return vec4(squash(mix(C, vec3(1), rim.mul(0.45)).mul(body.add(rim.mul(0.9))).mul(edge).mul(a).mul(H.z).mul(this.light.exposure)), 0)
    })(); const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.name = 'sweep'; return mesh
  }
  update(dt, hues) {
    const { at, how, dye, p, q } = this
    this.all.forEach((o, k) => {
      const L = o.list, r = o.b.racket, hue = hues[k < 2 ? 0 : 1]; r.localToWorld(p.set(0, 0.1, 0)); r.localToWorld(q.set(0, 0.42, 0))
      if (dt > 0) { for (const e of L) e.age += dt / LIFE; const v = o.last ? o.last.distanceTo(q) / dt : 0, far = v > 60; o.last = (o.last ?? V()).copy(q); if (far) L.length = 0; L.unshift({ a: p.clone(), b: q.clone(), age: 0, s: smoothstepOf(6.5, 17, v), long: (L[0]?.long ?? 0) + v * dt }); while (L.length > KEEP) L.pop() }
      const n = L.length; for (let i = 0; i < ROWS; i++) {
        const f = i / CUT, j = min(floor(f), n - 1), u = f - floor(f), e = [L[Math.max(0, j - 1)], L[j], L[min(n - 1, j + 1)], L[min(n - 1, j + 2)]], c = k * ROWS + i; if (!e[1]) { how.array.fill(0, c * 8, c * 8 + 8); continue }
        const u2 = u * u, u3 = u2 * u, w = [-0.5 * u3 + u2 - 0.5 * u, 1.5 * u3 - 2.5 * u2 + 1, -1.5 * u3 + 2 * u2 + 0.5 * u, 0.5 * u3 - 0.5 * u2], mixed = get => get(e[0]) * w[0] + get(e[1]) * w[1] + get(e[2]) * w[2] + get(e[3]) * w[3], line = get => get(e[1]) + (get(e[2]) - get(e[1])) * u, age = line(x => x.age), s = line(x => x.s) * (j >= n - 1 ? 0 : 1), long = line(x => x.long)
        at.array.set([mixed(x => x.a.x), mixed(x => x.a.y), mixed(x => x.a.z), mixed(x => x.b.x), mixed(x => x.b.y), mixed(x => x.b.z)], c * 6); how.array.set([0, age, s, long, 1, age, s, long], c * 8); dye.array.set([...hue, ...hue], c * 6)
      }
    }); at.needsUpdate = how.needsUpdate = dye.needsUpdate = true
  }
}
const smoothstepOf = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x) }

// ---- lightning: a few crooked lines that run from the racket to posts, lamps and floor, and go out
const LINES = phone ? 9 : 22, POINTS = 17
export class Bolts {
  constructor(light) { this.light = light; this.age = uniform(9); this.hue = uniform(V(0.6, 0.8, 1.3)); this.power = uniform(0) }
  build() {
    const n = LINES * POINTS, g = new T.BufferGeometry(), idx = [], mk = (k, w) => { const a = new T.BufferAttribute(new Float32Array(n * 2 * w), w).setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a }; this.at = mk('position', 3); this.way = mk('way', 3); this.how = mk('how', 4); for (let k = 0; k < LINES; k++) for (let i = 0; i < POINTS - 1; i++) { const a = (k * POINTS + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } g.setIndex(idx)
    const m = new T.NodeMaterial(), H = attribute('how', 'vec4'), W = attribute('way', 'vec3'), P = attribute('position', 'vec3'), h = varying(H); Object.assign(m, add) // side -1 or 1, along 0 to 1 from the racket, width, seed
    m.vertexNode = Fn(() => { const c = cameraViewMatrix.mul(vec4(P, 1)), t = cameraViewMatrix.mul(vec4(W, 0)).xyz, s = normalize(cross(t, c.xyz).add(vec3(1e-5, 0, 0))), w = max(H.z, c.z.negate().mul(0.0042)); return cameraProjectionMatrix.mul(c.add(vec4(s.mul(H.x).mul(w), 0))) })()
    m.fragmentNode = Fn(() => {
      const x = h.x, a = this.age, run = smoothstep(h.y, h.y.add(0.12), a.div(0.07)), tail = exp(a.sub(h.y.mul(0.03)).max(0).mul(-7.5)), beat = sin(h.w.mul(40).add(a.mul(31))).mul(0.18).add(0.82), core = exp(x.mul(x).mul(-90)), glow = exp(x.mul(x).mul(-9)).sub(0.0001).mul(0.3), end = smoothstep(1, 0.86, h.y).mul(0.7).add(0.3)
      return vec4(squash(mix(this.hue, vec3(1, 1, 1.05), core.mul(0.8)).mul(core.mul(1.9).add(glow)).mul(run).mul(tail).mul(beat).mul(end).mul(this.power).mul(this.light.exposure)), 0)
    })(); const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 12; mesh.name = 'bolts'; mesh.visible = false; return mesh
  }
  // from: where; to: a list of ends
  strike(from, to, hue, power = 1) {
    const { at, way, how } = this; let line = 0; at.array.fill(0); how.array.fill(0); this.hue.value.set(...hue); this.power.value = power; this.age.value = 0; this.mesh.visible = true
    const draw = (a, b, wide, s0, s1, wild) => {
      if (line >= LINES) return null; const pts = [a.clone(), b.clone()], far = a.distanceTo(b); let off = far * wild; while (pts.length < POINTS) { for (let i = pts.length - 1; i > 0; i--) { const m = pts[i].clone().lerp(pts[i - 1], R(0.4, 0.6)).add(V(R(-1, 1), R(-1, 1), R(-1, 1)).multiplyScalar(off)); m.y = Math.max(m.y, 0.03); pts.splice(i, 0, m) } off *= 0.52 }
      const k = line++ * POINTS, seed = random(); for (let i = 0; i < POINTS; i++) { const p = pts[i], d = pts[min(POINTS - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]), u = s0 + (s1 - s0) * i / (POINTS - 1), w = wide * (1 - i / (POINTS - 1) * 0.55), c = (k + i) * 2; at.array.set([p.x, p.y, p.z, p.x, p.y, p.z], c * 3); way.array.set([d.x, d.y, d.z, d.x, d.y, d.z], c * 3); how.array.set([-1, u, w, seed, 1, u, w, seed], c * 4) } return pts
    }
    for (const b of to) { const pts = draw(from, b, 0.075, 0, 1, 0.15); if (!pts) break; for (let j = 0; j < (phone ? 0 : 2); j++) { const i = floor(R(3, 11)), p = pts[i], d = b.clone().sub(from).multiplyScalar(R(0.16, 0.34)).add(V(R(-1, 1), R(-0.8, 0.6), R(-1, 1)).multiplyScalar(0.6)); draw(p, p.clone().add(d), 0.04, i / 16, min(1, i / 16 + 0.45), 0.2) } }
    at.needsUpdate = way.needsUpdate = how.needsUpdate = true
  }
  update(dt) { if (!this.mesh.visible) return; this.age.value += dt; if (this.age.value > 0.8) this.mesh.visible = false }
}
