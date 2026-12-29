// SPDX-License-Identifier: Apache-2.0
// The beams of the floodlights: light that hangs in the misty air of the stadium. For every pixel it is worked out how near the eye's
// way passes to the middle of a beam, so there is no edge, no card and no step in it. Where the sun is, they are out.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, dot, exp, float, length, mix, normalize, positionGeometry, positionWorld, smoothstep, sqrt, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { noise } from './ball.js'
import { FLOODS, RING } from './build.js'
import { added } from './side.js'
const LONG = 17, THIN = 0.34, WIDE = 3.1
export class Beams {
  constructor(stage) { this.stage = stage; this.time = uniform(0); this.strong = uniform(0.62) }
  build(renderer) {
    const { light, station } = this.stage, tube = new T.CylinderGeometry(1, 1, 1, phone ? 10 : 18, 1), g = new T.InstancedBufferGeometry(); g.setAttribute('position', tube.attributes.position); g.setIndex(tube.index); const n = FLOODS.length, from = new Float32Array(n * 4), way = new Float32Array(n * 3); FLOODS.forEach((f, i) => { const d = f.to.map((x, k) => x - f.from[k]), l = Math.hypot(...d); from.set([...f.from, f.a], i * 4); way.set(d.map(x => x / l), i * 3) }); g.setAttribute('foot', new T.InstancedBufferAttribute(from, 4)); g.setAttribute('way', new T.InstancedBufferAttribute(way, 3)); g.instanceCount = n
    const m = added(new T.NodeMaterial()), F = attribute('foot', 'vec4'), A = attribute('way', 'vec3'), p = positionGeometry, t = p.y.add(0.5), X = normalize(A.cross(vec3(0.31, 0.2, 0.93))), Z = X.cross(A), r = mix(THIN, WIDE, t).mul(1.5); m.positionNode = F.xyz.add(A.mul(t.mul(LONG))).add(X.mul(p.x).add(Z.mul(p.z)).mul(r))
    // the eye itself is in a beam: then this one fades, or one would look through milk
    const w0 = cameraPosition.sub(F.xyz), t0 = dot(A, w0).clamp(0, LONG), out = smoothstep(1.4, 2.6, length(w0.sub(A.mul(t0))).div(mix(THIN, WIDE, t0.div(LONG)).add(0.2)))
    const f = varying(F), a = varying(A), on = varying(mix(1, station.lampDay, smoothstep(station.dusk[0], station.dusk[1], dot(vec2(F.w.sin(), F.w.cos().negate()), station.gold))).mul(out))
    m.fragmentNode = Fn(() => {
      const v = normalize(positionWorld.sub(cameraPosition)), w = cameraPosition.sub(f.xyz), b = dot(v, a), d = dot(v, w), e = dot(a, w), q = float(1).sub(b.mul(b)).max(0.004), t = e.sub(b.mul(d)).div(q), s = b.mul(e).sub(d).div(q).max(0), u = t.div(LONG).clamp(0, 1), W = w.add(v.mul(s)), off = length(W.sub(a.mul(u.mul(LONG)))), r = mix(THIN, WIDE, u), k = off.div(r)
      // where grass or steps are in the way, the light ends softly
      const Q = W.add(f.xyz), low = float(RING).sub(length(Q.xy)).sub(abs(Q.z).sub(11.2).max(0).mul(0.72)), free = smoothstep(-1.6, 0.8, low)
      const dust = texture(noise(renderer), vec2(u.mul(0.9).add(f.w), s.mul(0.021).add(this.time.mul(0.006)))).x.mul(texture(noise(renderer), vec2(s.mul(0.013).sub(this.time.mul(0.004)), u.mul(0.6).add(f.w))).z).mul(2.6).add(0.35), body = exp(k.mul(k).mul(-2.3)).sub(0.03).max(0), c = vec3(0.62, 0.8, 1).mul(body).mul(dust).mul(float(1.6).div(r.add(1.2))).mul(u.oneMinus().pow(1.7)).mul(smoothstep(0, 0.02, u)).div(sqrt(q.add(0.12))).mul(free).mul(on).mul(this.strong)
      return vec4(squash(c.mul(light.exposure)), 0)
    })()
    const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 8; o.name = 'beams'; return o
  }
  update(dt, k = 1) { this.time.value += dt; this.strong.value = 0.62 * k }
}
// A power that floats in the middle shines down on the grass: who stands in its light is right under it. The light runs upwards.
export class Shafts {
  constructor(stage) { this.stage = stage; this.time = uniform(0); this.big = [0, 0, 0] }
  build(renderer) {
    const { light } = this.stage, tube = new T.CylinderGeometry(1, 1, 1, phone ? 10 : 16, 1), g = new T.InstancedBufferGeometry(), put = k => { const a = new T.InstancedBufferAttribute(new Float32Array(12), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a }; g.setAttribute('position', tube.attributes.position); g.setIndex(tube.index); this.from = put('foot'); this.dye = put('dye'); g.instanceCount = 3
    const m = added(new T.NodeMaterial()), F = attribute('foot', 'vec4'), C = attribute('dye', 'vec4'), L0 = C.w.max(0.1), A = normalize(vec3(F.xy, 1e-4)), p = positionGeometry, t = p.y.add(0.5), X = normalize(A.cross(vec3(0.31, 0.2, 0.93))), Z = X.cross(A), wide = u => mix(float(0.34), float(0.95), u); m.positionNode = F.xyz.add(A.mul(t.mul(L0))).add(X.mul(p.x).add(Z.mul(p.z)).mul(wide(t).mul(1.7)).mul(step(0.004, F.w)))
    const w0 = cameraPosition.sub(F.xyz), t0 = dot(A, w0).clamp(0, L0), out = smoothstep(1.2, 2.8, length(w0.sub(A.mul(t0))).div(wide(t0.div(L0)))), f = varying(F), a = varying(A), hue = varying(C.xyz.mul(out).mul(F.w)), L = varying(L0)
    m.fragmentNode = Fn(() => {
      const v = normalize(positionWorld.sub(cameraPosition)), w = cameraPosition.sub(f.xyz), b = dot(v, a), d = dot(v, w), e = dot(a, w), q = float(1).sub(b.mul(b)).max(0.004), t = e.sub(b.mul(d)).div(q), s = b.mul(e).sub(d).div(q).max(0), u = t.div(L).clamp(0, 1), W = w.add(v.mul(s)), k = length(W.sub(a.mul(u.mul(L)))).div(wide(u)), low = float(RING).sub(length(W.add(f.xyz).xy)), free = smoothstep(-1.2, 0.5, low)
      const run = texture(noise(renderer), vec2(k.mul(0.1).add(f.z), u.mul(1.5).add(this.time.mul(0.22)))).x, fine = texture(noise(renderer), vec2(k.mul(0.22).sub(f.z), u.mul(4).add(this.time.mul(0.5)))).y, body = exp(k.mul(k).mul(-2.6)).sub(0.012).max(0).mul(run.mul(1.1).add(fine.mul(0.9)).add(0.12)), core = exp(k.mul(k).mul(-26)).mul(0.55), c = hue.mul(body.add(core)).mul(mix(float(1.25), float(0.5), smoothstep(0, 0.45, u)).add(smoothstep(0.75, 1, u).mul(0.35))).div(sqrt(q.add(0.12))).mul(free).mul(0.62)
      return vec4(squash(c.mul(light.exposure)), 0)
    })()
    const o = this.mesh = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 8; o.name = 'shafts'; return o
  }
  // capsule i at p, how much of it is there, its colour
  set(i, p, big, hue) { const r = Math.hypot(p.x, p.y) || 1; this.from.array.set([p.x, p.y, p.z, big], i * 4); this.dye.array.set([...hue, RING - r], i * 4); this.big[i] = big }
  update(dt) { this.time.value += dt; this.from.needsUpdate = this.dye.needsUpdate = true; this.mesh.visible = this.big.some(b => b > 0.004) }
}
