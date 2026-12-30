// In space the tower comes apart. Every floor is a small world of its own then: they hang on a beam of light like beads on a
// string, and those that are not near you turn and swing a little. The floor you are at stays where it was built (tower.home),
// so walls, light and shade need to know nothing about it; all others move away from it.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, atan, cameraPosition, cos, dot, exp, float, floor, fract, length, max, mix, normalize, positionGeometry, positionWorld, pow, sin, smoothstep, step, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { hex } from './kit.js'
import { clamp, smooth } from './me.js'
import { CEIL, EDGE, FH, VOID } from './plan.js'
export const GAP = 7, PITCH = FH + GAP
const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, clear = m => Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
export class Apart {
  constructor(tower, city) {
    Object.assign(this, { tower, city, k: 0, want: 0, pace: 0.4, middle: tower.home, eye: tower.home, t: 0 }); const F = this.F = tower.floors; this.joints = new Float32Array(F + 1); this.up = new Float32Array(F + 1); this.power = uniform(0); this.time = uniform(0); this.hero = uniform(new T.Vector3(0, -999, 0)); this.q = new T.Quaternion(); this.a = new T.Quaternion(); this.v = new T.Vector3()
    this.group = new T.Group(); this.group.name = 'apart'; this.group.visible = false; tower.group.add(this.group); this.deck(); this.beam()
  }
  // how far floor f is away from the floor one stands on, upwards
  shift(f) { return this.up[f] }
  // ---- every frame. eye: at which floor one looks, with fractions between two floors
  update(dt, eye = this.eye) {
    const { tower, F } = this; if (this.k === this.want && !this.k) { if (tower.apart.value) { tower.apart.value = 0; this.group.visible = false; tower.only.value.set(0, F) } return } this.t += dt; this.time.value += dt
    this.k = this.k < this.want ? Math.min(this.want, this.k + dt * this.pace) : Math.max(this.want, this.k - dt * this.pace); this.eye = eye; const { k, joints, up } = this, wide = Math.max(5, F * 0.5), home = tower.home, d = tower.rackData, { t } = this
    // the joints open from the middle outwards, one after the other
    for (let i = 0; i < F; i++) joints[i] = smooth(clamp(k * 1.9 - 0.9 * Math.min(1, abs_(i + 0.5 - this.middle) / wide), 0, 1)); up[home] = 0; for (let f = home + 1; f <= F; f++) up[f] = up[f - 1] + joints[f - 1] * GAP; for (let f = home - 1; f >= 0; f--) up[f] = up[f + 1] - joints[f] * GAP
    const all = smooth(k); for (let f = 0; f <= F; f++) {
      const a = abs_(f - eye), w = f === home ? 0 : smooth(clamp((a - 0.75) / 3.2, 0, 1)) * all, far = Math.min(11, 1.25 * a) * w, o = f * 8, tip = w * (0.08 + 0.16 * (f * 0.618 % 1)), p = f * 2.4 + t * 0.1, yaw = w * 0.6 * S(t * 0.06 + f * 1.3)
      this.q.setFromAxisAngle(this.v.set(C(p), 0, S(p)), tip).multiply(this.a.setFromAxisAngle(this.v.set(0, 1, 0), yaw)); d[o] = this.q.x; d[o + 1] = this.q.y; d[o + 2] = this.q.z; d[o + 3] = this.q.w; d[o + 4] = S(f * 0.42 + t * 0.05) * far; d[o + 5] = up[f] + S(t * 0.33 + f * 1.7) * 0.4 * w; d[o + 6] = C(f * 0.31 + 1 + t * 0.04) * far; d[o + 7] = f ? joints[f - 1] : 0
    }
    tower.rack.needsUpdate = true; tower.apart.value = 1; tower.only.value.set(home, home); this.group.visible = true; this.power.value = all
  }
  // the world moves so that floor f is the one that stands still. Says how much higher everything else in it has to go
  rehome(f) { const { tower } = this, dy = -this.up[f]; tower.home = f; tower.only.value.set(f, f); return dy }
  // ---- what one sees between two floors: a deck above the ceiling, a hull under the boards, small engines that hold it
  deck() {
    const { tower, F } = this, { light } = tower, N = phone ? 72 : 132, ring = [[VOID - 0.02, -0.06, 0], [VOID + 0.02, -0.66, 0], [VOID + 0.5, -0.86, 0], [7.4, -1.04, 0], [11.4, -1.04, 0], [14.2, -0.86, 0], [EDGE + 0.12, -0.6, 0], [EDGE + 0.3, -0.34, 0], [EDGE + 0.3, -0.06, 0], [EDGE + 0.02, -0.04, 0]], top = [[EDGE + 0.02, CEIL + 0.02, 0], [EDGE + 0.24, CEIL + 0.05, 0], [EDGE + 0.24, CEIL + 0.42, 0], [EDGE + 0.1, CEIL + 0.5, 0], [11, CEIL + 0.5, 0], [VOID + 0.12, CEIL + 0.5, 0], [VOID, CEIL + 0.42, 0], [VOID, CEIL + 0.02, 0]], pos = [], nrm = [], idx = []
    for (const [list, open] of [[ring, false], [top, false]]) for (let s = 0; s + 1 < list.length; s++) { const [r0, y0] = list[s], [r1, y1] = list[s + 1], l = Math.hypot(r1 - r0, y1 - y0), nr = (y1 - y0) / l, ny = -(r1 - r0) / l, from = pos.length / 3; for (let i = 0; i <= N; i++) { const a = i / N * TAU, c = C(a), q = S(a); pos.push(c * r0, y0, q * r0, c * r1, y1, q * r1); nrm.push(c * nr, ny, q * nr, c * nr, ny, q * nr); if (i < N) { const b = from + i * 2; idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3) } } void open }
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setIndex(idx); const own = new Float32Array((F + 1) * 4); for (let f = 0; f <= F; f++) { const c = new T.Color().setHSL(tower.plan.floors[f]?.hue ?? 0.12, 0.85, 0.55); own.set([f, c.r, c.g, c.b], f * 4) } g.setAttribute('own', new T.InstancedBufferAttribute(own, 4)); g.instanceCount = F + 1
    const m = new T.NodeMaterial(), e = attribute('own', 'vec4'), p = positionGeometry, rest = vec3(p.x, mix(p.y.max(-0.6), p.y, smoothstep(0, 0.4, tower.gap(e.x))).add(e.x.mul(FH)), p.z), P = tower.drift(rest, e.x), Q = varying(p), N0 = varying(attribute('normal', 'vec3')), eye = varying(tower.back(cameraPosition.sub(P), e.x)), hue = varying(e); m.side = T.DoubleSide; m.positionNode = P
    m.fragmentNode = Fn(() => {
      const V = normalize(eye), N = normalize(N0), r = length(Q.xz), a = atan(Q.z, Q.x).div(TAU).add(0.5), under = step(Q.y, 0), px = max(length(eye).mul(0.0011), 0.004), line = (d, w) => smoothstep(w.add(px), w, abs(d)).mul(w.div(w.add(px.mul(0.5)))), W = float(0.014)
      // plates: rings, and joints between them that do not meet
      const band = step(6.4, r).add(step(9, r)).add(step(11.7, r)).add(step(14.1, r)), n = band.mul(8).add(24), cell = a.mul(n).add(band.mul(0.37)), joint = abs(fract(cell).sub(0.5)).sub(0.5).mul(r.mul(TAU).div(n)), seams = max(line(joint, W), max(max(line(r.sub(6.4), W), line(r.sub(9), W)), max(line(r.sub(11.7), W), line(r.sub(14.1), W)))), id = fract(sin(floor(cell).mul(12.99).add(band.mul(78.2)).add(hue.x.mul(3.7))).mul(4375.5))
      const paint = mix(vec3(0.34, 0.31, 0.3), vec3(0.075, 0.072, 0.09), under).mul(id.mul(0.35).add(0.8)).mul(seams.mul(0.75).oneMinus()), sun = light.sun.mul(dot(N, light.to).max(0)), sky = tower.around(N).mul(1.1), rim = pow(dot(N, V).abs().oneMinus(), 4).mul(0.35)
      // light that belongs to the floor: a line around the open middle, one around the edge, and short ones like the hours of a clock
      const warm = mix(vec3(1.6, 1.1, 0.62), hue.yzw.mul(1.6), 0.45), run = pow(sin(a.mul(TAU).mul(2).sub(this.time.mul(1.7)).add(hue.x)).mul(0.5).add(0.5), 6), rings = line(r.sub(VOID + 0.34), float(0.035)).add(line(r.sub(EDGE - 0.32), float(0.05)).mul(run.mul(1.6).add(0.55))), hour = abs(fract(a.mul(12)).sub(0.5)).sub(0.5).mul(r.mul(TAU).div(12)), marks = line(hour, float(0.04)).mul(smoothstep(13.0, 13.02, r)).mul(smoothstep(14.58, 14.6, r).oneMinus()), lamps = rings.add(marks.mul(0.9)).mul(step(0.5, abs(N.y)))
      // twelve small engines under the hull
      const h2 = fract(a.mul(12).add(0.5)).sub(0.5).mul(TAU / 12).mul(r), d2 = h2.mul(h2).add(r.sub(9.6).mul(r.sub(9.6))), flame = exp(d2.mul(-7)).mul(1.4).add(exp(d2.mul(-0.9)).mul(0.22)).mul(under).mul(sin(this.time.mul(23).add(hue.x.mul(7)).add(floor(a.mul(12).add(0.5)).mul(2.1))).mul(0.08).add(1))
      const c = paint.mul(sun.add(sky).add(this.power.mul(vec3(0.02, 0.024, 0.034)))).add(sky.mul(rim)).add(warm.mul(lamps).mul(this.power).mul(3.4)).add(vec3(0.42, 0.72, 2.4).mul(flame).mul(this.power).mul(1.5)); return tower.finish(c, positionWorld)
    })(); const mesh = this.hull = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'decks'; this.group.add(mesh)
  }
  // ---- the beam, from the middle of each floor to the middle of the next, and out at both ends
  beam() {
    const { tower, F } = this, U = phone ? 14 : 22, pos = [], idx = []; for (let j = 0; j < 2; j++) for (let i = 0; i <= U; i++) pos.push(i / U, j, 0); for (let i = 0; i < U; i++) idx.push(i, i + 1, i + U + 1, i + U + 1, i + 1, i + U + 2)
    const g = new T.InstancedBufferGeometry(), own = []; for (let f = -1; f <= F; f++) for (const s of [0, 1]) own.push(f, s); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.setAttribute('own', new T.InstancedBufferAttribute(new Float32Array(own), 2)); g.instanceCount = own.length / 2
    const m = clear(new T.NodeMaterial()), e = attribute('own', 'vec2'), p = positionGeometry, end = f => tower.drift(vec3(0, f.mul(FH).add(1.6), 0), f), low = max(e.x, 0), high = e.x.add(1).min(F), A = end(low).sub(vec3(0, step(e.x, -0.5).mul(150), 0)), B = end(high).add(vec3(0, step(F - 0.5, e.x).mul(260), 0)), a = p.x.mul(TAU), r = mix(float(0.1), float(0.52), e.y).mul(this.power), n = vec3(cos(a), 0, sin(a)); m.positionNode = mix(A, B, p.y).add(n.mul(r)); const N0 = varying(n), k = varying(vec4(e.x.add(p.y), e.y, step(e.x, -0.5).mul(p.y.oneMinus()).add(step(F - 0.5, e.x).mul(p.y)), 0))
    m.fragmentNode = Fn(() => { const V = normalize(cameraPosition.sub(positionWorld)), W = normalize(vec3(V.x, 0.0001, V.z)), full = dot(normalize(N0), W).abs(), x = fract(k.x.mul(1).sub(this.time.mul(0.55))).sub(0.5), y = fract(k.x.mul(0.5).add(this.time.mul(0.31))).sub(0.5), pulse = exp(x.mul(x).mul(-300)).mul(2.6).add(exp(y.mul(y).mul(-500)).mul(1.4)), out = pow(k.z.oneMinus().max(0), 2), wide = pow(full, 2.4).mul(0.32).mul(pulse.mul(0.55).add(1)), core = pow(full, 1.3).mul(pulse.add(1.9)), c = mix(vec3(1.25, 1.35, 1.7).mul(core), vec3(0.42, 0.66, 1.5).mul(wide), k.y).mul(out).mul(this.power); const l = length(cameraPosition.sub(positionWorld)), soft = smoothstep(0.4, 9, l).mul(0.72).add(0.28).mul(smoothstep(0.6, 5, length(positionWorld.sub(this.hero))).mul(0.9).add(0.1)); return vec4(squash(c.mul(soft).mul(tower.light.exposure)), 0) })()
    const mesh = this.ray = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.name = 'beam'; this.group.add(mesh); void vec2; void hex
  }
}
const abs_ = Math.abs
