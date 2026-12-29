// SPDX-License-Identifier: Apache-2.0
// The light of a Cup Night: from every seat that somebody's minutes have taken a light leaves, all of them stream into the middle of
// the ring, and what they become there is the cup; and the rays that stand behind it.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraProjectionMatrix, cameraViewMatrix, cos, exp, length, max, positionGeometry, pow, sin, smoothstep, step, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { FREE, GATHER } from './cupspace.js'
import { added } from './side.js'
import { lucky } from './swarm.js'
export function gather(stage, clock) {
  const { stands, light } = stage, all = stands.fans.filter(f => f.on === true), n = Math.min(all.length, phone ? 300 : 1300), r = lucky(3), g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(2, 2), room = Math.max(1, n) * 4, A = new Float32Array(room), D = new Float32Array(room), p = new T.Vector3(), hue = new Map(); g.index = q.index; g.setAttribute('position', q.attributes.position)
  for (let i = 0; i < n; i++) { const f = all[Math.floor(i / n * all.length)]; if (!hue.has(f.of)) hue.set(f.of, stands.hue(f.of)); stands.head(f, p); A.set([p.x * 0.92, p.y * 0.92, p.z, r()], i * 4); D.set([...hue.get(f.of), 0.035 + r() * 0.05], i * 4) } g.setAttribute('seat', new T.InstancedBufferAttribute(A, 4)); g.setAttribute('dye', new T.InstancedBufferAttribute(D, 4)); g.instanceCount = room / 4
  const S = attribute('seat', 'vec4'), C = attribute('dye', 'vec4'), from = S.w.mul(1.25).add(GATHER - FREE), t = clock.t.sub(from), long = 1.95, k = t => pow(t.div(long).clamp(), 2.1), place = t => { const e = k(t), a = e.mul(2.6).mul(step(0, S.z).mul(2).sub(1)), rest = e.oneMinus(), x = S.x.mul(cos(a)).sub(S.y.mul(sin(a))), y = S.x.mul(sin(a)).add(S.y.mul(cos(a))); return vec3(x.mul(rest), y.mul(rest), S.z.mul(rest)) }
  const p1 = cameraViewMatrix.mul(vec4(place(t), 1)), p0 = cameraViewMatrix.mul(vec4(place(t.sub(0.07)), 1)), way = p1.xy.sub(p0.xy), l = length(way).max(1e-4), along = way.div(l), across = vec2(along.y, along.x.negate()), on = smoothstep(-0.3, 0.1, t).mul(step(t, long)), wide = max(C.w.mul(p1.z.negate().sub(0.6).div(7).clamp(0.05, 1)), p1.z.negate().mul(0.0018)).mul(on), o = positionGeometry, m = added(new T.NodeMaterial()); m.vertexNode = cameraProjectionMatrix.mul(vec4(p1.xy.add(p0.xy).mul(0.5).add(across.mul(o.x).mul(wide)).add(along.mul(o.y).mul(l.mul(0.5).add(wide))), p1.z, 1))
  const at = varying(o.xy), c = varying(C.xyz), stretch = varying(l.mul(0.5).add(wide).div(wide.max(1e-4))); m.fragmentNode = Fn(() => { const y = abs(at.y).mul(stretch).sub(stretch.sub(1)).max(0), d = at.x.mul(at.x).add(y.mul(y)); return vec4(squash(c.mul(exp(d.mul(-4.2)).sub(0.015).max(0)).add(c.mul(0.5).add(0.6).mul(exp(d.mul(-26)))).mul(1.5).mul(light.exposure)), 0) })()
  const mesh = new T.Mesh(g, m); mesh.name = 'minutes'; mesh.frustumCulled = false; mesh.renderOrder = 11; mesh.visible = false; mesh.matrixAutoUpdate = false; return { mesh }
}
// rays that stand behind the cup and turn slowly. big: 0 to 1; hot: a flash
export class Halo {
  constructor(stage) {
    this.big = uniform(0); this.hot = uniform(0); this.time = uniform(0); this.hue = uniform(new T.Vector3(1.4, 0.85, 0.3)); const m = added(new T.NodeMaterial()), p = positionGeometry, c = cameraViewMatrix.mul(vec4(0, 0, 0, 1)); m.vertexNode = cameraProjectionMatrix.mul(vec4(c.xy.add(p.xy.mul(9.5)), c.z.sub(2.4), 1)); const at = varying(p.xy)
    m.fragmentNode = Fn(() => {
      const r = length(at), a = at.y.atan(at.x), t = this.time, ray = (n, s, k) => pow(abs(cos(a.mul(n).add(t.mul(s)).add(k))), 10), rays = ray(4, 0.21, 0).mul(0.55).add(ray(6.5, -0.17, 1.3).mul(0.4)).add(ray(2.5, 0.09, 2.1).mul(0.5)), fall = exp(r.mul(-4.2)).mul(smoothstep(1, 0.55, r)), core = exp(r.mul(r).mul(-34)), wave = exp(pow(r.sub(this.hot.oneMinus().mul(1.05)).mul(16), 2).negate()).mul(this.hot).mul(smoothstep(1, 0.8, r))
      return vec4(squash(this.hue.mul(rays.mul(fall).mul(1.15).add(core.mul(0.5)).add(fall.mul(0.25))).mul(this.big).add(vec3(1.7, 1.35, 0.8).mul(wave.mul(0.8).add(core.mul(this.hot).mul(7)))).mul(stage.light.exposure)), 0)
    })(); const mesh = this.mesh = new T.Mesh(new T.PlaneGeometry(2, 2), m); mesh.name = 'glory'; mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false
  }
}
