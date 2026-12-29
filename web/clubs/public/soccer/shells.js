// SPDX-License-Identifier: Apache-2.0
// Fireworks where nobody weighs anything: a light flies up from the grass, opens into a ball without a flaw, and that ball stands still
// in the air until it has burnt out. Where every spark is follows from the clock alone, like everything of the night (swarm.js).
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraProjectionMatrix, cameraViewMatrix, exp, float, length, max, mix, positionGeometry, select, sin, smoothstep, step, varying, vec2, vec4 } from 'three/tsl'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { at } from './cupspace.js'
import { added } from './side.js'
import { lucky } from './swarm.js'
const { PI, cos, hypot, sin: si, sqrt } = Math, EACH = phone ? 64 : 170, UP = 0.85, WHITE = [1.5, 1.25, 0.9]
// when and where: [second, along, up, across, how large, kind]. ball: one colour with a heart of the other; sign: a ball with a ring, which is the club's own world
export function programme(from, to, seed) {
  const r = lucky(seed), out = []; let t = from, i = 0; while (t < to) { const end = t > to - 1.7, w = (i % 2 ? 1 : -1) * (6.5 + r() * 12), a = r() * PI * 2, q = 1.2 + r() * 5.6; out.push({ t, x: cos(a) * q, u: si(a) * q, w, big: 2.3 + r() * 2.4, kind: ['ball', 'sign', 'ball', 'two', 'ball', 'willow'][i % 6], T: i % 2 }); t += end ? 0.13 : phone ? 0.5 : 0.36; i++ } return out
}
export class Shells {
  constructor(stage, clock, list, side) {
    this.list = list; const { teams, light } = stage, n = list.length * EACH, g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(2, 2), A = new Float32Array(n * 4), W = new Float32Array(n * 4), D = new Float32Array(n * 4), r = lucky(5), c = new T.Vector3(), foot = new T.Vector3(); let k = 0
    for (const s of list) {
      at(s.x, s.u, s.w, side, c); s.at = c.clone(); s.hue = teams.all[s.T].light; const other = teams.all[1 - s.T].light, tilt = r() * PI, tip = 0.5 + r() * 0.7, h = hypot(c.x, c.y) || 1; foot.set(c.x / h * 17, c.y / h * 17, c.z).sub(c)
      for (let i = 0; i < EACH; i++, k++) {
        const ring = s.kind === 'sign' && i % 5 < 2, heart = s.kind === 'two' && i % 3 === 0 || s.kind === 'sign' && !ring, y = 1 - 2 * (i + 0.5) / EACH, a = i * 2.399963, f = sqrt(1 - y * y); let v = [cos(a) * f, y, si(a) * f]; if (ring) { const b = i / EACH * PI * 2 * 7; v = [cos(b), si(b) * si(tip), si(b) * cos(tip)]; v = [v[0] * cos(tilt) - v[2] * si(tilt), v[1], v[0] * si(tilt) + v[2] * cos(tilt)] }
        const far = s.big * (ring ? 1.35 : heart ? 0.62 : 1) * (0.94 + r() * 0.12), rocket = i < 3, hue = rocket ? WHITE : heart ? other : ring ? WHITE : s.hue; A.set([c.x, c.y, c.z, s.t], k * 4); W.set(rocket ? [foot.x, foot.y, foot.z, -1 - i] : [v[0] * far, v[1] * far, v[2] * far, r() + (s.kind === 'willow' ? 2 : 0)], k * 4); D.set([...hue, rocket ? 0.05 : 0.034 + r() * 0.022], k * 4)
      }
    }
    g.index = q.index; g.setAttribute('position', q.attributes.position); for (const [name, a] of [['shell', A], ['way', W], ['dye', D]]) g.setAttribute(name, new T.InstancedBufferAttribute(a, 4)); g.instanceCount = n
    const S = attribute('shell', 'vec4'), V = attribute('way', 'vec4'), C = attribute('dye', 'vec4'), age = clock.t.sub(S.w), m = added(new T.NodeMaterial()), rocket = step(V.w, 0), willow = step(1.5, V.w), life = mix(float(2.3), float(3.4), willow), open = t => exp(t.max(0).mul(mix(float(-2.7), float(-1.7), willow))).oneMinus(), rise = t => { const u = t.add(UP).div(UP).clamp(); return float(1).sub(u.mul(float(2).sub(u))) }
    const place = t => S.xyz.add(V.xyz.mul(select(V.w.lessThan(0), rise(t.add(V.w.add(1).mul(0.03))), open(t)))), p1 = cameraViewMatrix.mul(vec4(place(age), 1)), p0 = cameraViewMatrix.mul(vec4(place(age.sub(mix(mix(float(0.07), float(0.3), willow), float(0.12), rocket))), 1)), way = p1.xy.sub(p0.xy), l = length(way).max(1e-4), along = way.div(l), across = vec2(along.y, along.x.negate())
    const on = select(V.w.lessThan(0), step(UP * -1, age).mul(step(age, 0.05)), step(0, age).mul(step(age, life))), wide = max(C.w, p1.z.negate().mul(0.0016)).mul(on), p = positionGeometry, mid = p1.xyz.add(p0.xyz).mul(0.5); m.vertexNode = cameraProjectionMatrix.mul(vec4(mid.add(vec4(across.mul(p.x).mul(wide).add(along.mul(p.y).mul(l.mul(0.5).add(wide))), 0, 0).xyz), 1))
    const u = varying(age.div(life).clamp()), xy = varying(p.xy), hue = varying(C.xyz), long = varying(l.mul(0.5).add(wide).div(wide.max(1e-4))), twinkle = varying(sin(age.mul(V.w.fract().mul(20).add(26)).add(V.w.mul(91))).mul(0.5).add(0.5)), fly = varying(rocket)
    m.fragmentNode = Fn(() => { const y = abs(xy.y).mul(long).sub(long.sub(1)).max(0), d = xy.x.mul(xy.x).add(y.mul(y)), body = exp(d.mul(-4.5)).sub(0.011).max(0), core = exp(d.mul(-30)), late = smoothstep(0.45, 0.8, u), a = mix(float(1), twinkle.mul(1.6), late).mul(smoothstep(1, 0.72, u)).mul(mix(xy.y.mul(0.5).add(0.5), float(1), 0.35)), hot = exp(u.mul(-7)); return vec4(squash(mix(hue, hue.mul(0.4).add(1.1), hot.mul(0.8)).mul(body.mul(1.5).add(core.mul(1.6))).mul(mix(a, float(1.2), fly)).mul(hot.mul(1.6).add(1)).mul(light.exposure)), 0) })()
    const mesh = this.mesh = new T.Mesh(g, m); mesh.name = 'fireworks'; mesh.frustumCulled = false; mesh.renderOrder = 11; mesh.visible = false; mesh.matrixAutoUpdate = false
  }
  // which of them open between two moments
  *opened(t0, t1) { for (const s of this.list) if (s.t > t0 && s.t <= t1) yield s }
  free() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
