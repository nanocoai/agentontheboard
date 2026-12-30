// SPDX-License-Identifier: Apache-2.0
// Dust: small soft clouds that jump up where something heavy is put down, lit by the room they are in.
//   const dust = new Dust(scene, light)      dust.ring([x, y, z], [half wide, half deep], how much)      dust.update(dt, camera)
import * as T from 'three/webgpu'
import { Fn, attribute, positionWorld, sin, smoothstep, length, varying, vec3, vec4 } from 'three/tsl'
import { squash } from '../engine/light.js'
import { uniform } from '../engine/uniform.js'
const { cos, exp, max, min, PI, random } = Math, MANY = 72
export class Dust {
  constructor(scene, light) {
    this.all = []; this.x = uniform(new T.Vector3(1, 0, 0)); this.y = uniform(new T.Vector3(0, 1, 0)); const g = this.g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); this.at = new T.InstancedBufferAttribute(new Float32Array(MANY * 4), 4); this.more = new T.InstancedBufferAttribute(new Float32Array(MANY * 2), 2); g.setAttribute('at', this.at); g.setAttribute('more', this.more); g.instanceCount = 0
    const at = attribute('at', 'vec4'), c = attribute('position', 'vec3'), q = varying(c.xy), m2 = varying(attribute('more', 'vec2')), mid = varying(at.xyz), m = Object.assign(new T.NodeMaterial(), { name: 'home dust', transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    m.positionNode = at.xyz.add(this.x.mul(c.x).add(this.y.mul(c.y)).mul(at.w)); m.fragmentNode = Fn(() => { const r = length(q), wave = sin(q.x.mul(4).add(m2.y.mul(40))).mul(sin(q.y.mul(5).add(m2.y.mul(23)))).mul(0.16), a = smoothstep(0.1, 1, r.add(wave)).oneMinus().mul(m2.x).mul(smoothstep(0, 0.12, positionWorld.y).mul(0.6).add(0.4)), lit = light.air(mid, vec3(0, 1, 0)).mul(vec3(0.92, 0.86, 0.78)); return vec4(squash(lit.mul(light.exposure)).mul(a), a) })()
    const mesh = this.mesh = new T.Mesh(g, m); Object.assign(mesh, { name: 'dust', frustumCulled: false, renderOrder: 5, visible: false }); scene.add(mesh)
  }
  puff(x, y, z, vx, vy, vz, size, long, thick = 0.5) { if (this.all.length >= MANY) this.all.shift(); this.all.push({ p: [x, y, z], v: [vx, vy, vz], size, long, t: 0, thick, seed: random() }) }
  // around the foot of something
  ring([x, y, z], [w, d], much = 1) { const n = Math.round(min(22, 7 + much * 12)); for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + random() * 0.5, c = cos(a), s = Math.sin(a), k = min(w / max(1e-3, Math.abs(c)), d / max(1e-3, Math.abs(s))), v = 0.7 + random() * 0.8 * much; this.puff(x + c * k * 0.95, y + 0.06, z + s * k * 0.95, c * v, 0.18 + random() * 0.3, s * v, 0.1 + 0.12 * random() * much, 0.7 + random() * 0.6, 0.34) } }
  update(dt, camera) {
    const { all, mesh } = this; if (!all.length) { mesh.visible = false; return } const e = camera.matrixWorld.elements; this.x.value.set(e[0], e[1], e[2]); this.y.value.set(e[4], e[5], e[6]); let n = 0; this.all = all.filter(q => (q.t += dt) < q.long)
    for (const q of this.all) { const k = exp(-dt * 3.2); for (let i = 0; i < 3; i++) { q.p[i] += q.v[i] * dt; q.v[i] *= i === 1 ? exp(-dt * 1.2) : k } const u = q.t / q.long; this.at.setXYZW(n, ...q.p, q.size * (1 + 2.4 * (1 - (1 - u) ** 2))); this.more.setXY(n, q.thick * min(1, u * 9) * (1 - u) ** 1.5, q.seed); n++ } this.g.instanceCount = n; mesh.visible = n > 0; this.at.needsUpdate = this.more.needsUpdate = true
  }
}
