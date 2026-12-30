// SPDX-License-Identifier: Apache-2.0
// Dust: soft round clouds that always look at the eye, lighter above. They roll away from whatever has just come down, and near the
// ground they rise from (`floor`) they get thin, so that no straight line is seen where one goes into it.
import * as T from 'three/webgpu'
import { Fn, attribute, length, mix, mx_fractal_noise_float, positionGeometry, smoothstep, varying, vec3, vec4 } from 'three/tsl'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { uniform } from '../engine/uniform.js'
const { sin, cos, PI, max, min, exp } = Math, MOST = phone ? 60 : 130
let seed = 11; export const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
export class Dust {
  constructor(stage) {
    this.stage = stage; this.puffs = []; this.X = uniform(new T.Vector3(1, 0, 0)); this.Y = uniform(new T.Vector3(0, 1, 0)); this.tone = uniform(new T.Vector3(1, 1, 1))
    const g = this.shape = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); this.data = new Float32Array(MOST * 8); const b = this.buffer = new T.InstancedInterleavedBuffer(this.data, 8, 1); b.setUsage(T.DynamicDrawUsage); g.setAttribute('c0', new T.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('c1', new T.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 0
    const c0 = attribute('c0', 'vec4'), c1 = attribute('c1', 'vec4'), p = positionGeometry, m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); const at = varying(p.xy), more = varying(c1.xyz), high = varying(c0.y.add(this.X.y.mul(p.x).add(this.Y.y.mul(p.y)).mul(c0.w)).sub(c1.w)); m.positionNode = c0.xyz.add(this.X.mul(p.x).add(this.Y.mul(p.y)).mul(c0.w))
    m.fragmentNode = Fn(() => { const r = length(at), n = mx_fractal_noise_float(vec3(at.mul(1.7), more.y), 4, 2.1, 0.55), d = smoothstep(0.18, 1, r.add(n.mul(0.62)).add(smoothstep(0.7, 1, r).mul(0.6))).oneMinus(), up = at.y.mul(0.5).add(0.5).add(n.mul(0.35)), c = mix(vec3(0.66, 0.62, 0.6), vec3(1.14, 1.08, 1.0), smoothstep(0.05, 0.85, up)).mul(this.tone), a = d.mul(more.x).mul(smoothstep(0, 1, high)); return vec4(squash(c).mul(a), a) })()
    const o = this.mesh = new T.Mesh(g, m); Object.assign(o, { frustumCulled: false, renderOrder: 9, visible: false, name: 'dust' }); stage.scene.add(o)
  }
  /** One more puff: where, how fast, how big at first and at the end, how long, how thick, and the ground below it. */
  add(o) { if (this.puffs.length >= MOST) this.puffs.shift(); this.puffs.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, from: 0.5, to: 2, long: 2.4, thick: 0.6, drag: 1.6, floor: -1e4, t: 0, seed: rnd() * 90, ...o }) }
  /** All round a floor whose middle, size and height are given, away from it: strong 0 to 1. sides: only where this says yes. */
  ring({ x, z, w, d, y }, strong = 1, n = 46, sides = () => true) {
    n = Math.round(n * (phone ? 0.5 : 1)); for (let i = 0; i < n; i++) { const u = (i + rnd() * 0.8) / n * 2 * (w + d), [px, pz, ox, oz] = u < w ? [u - w / 2, d / 2, 0, 1] : u < w + d ? [w / 2, d / 2 - (u - w), 1, 0] : u < 2 * w + d ? [w / 2 - (u - w - d), -d / 2, 0, -1] : [-w / 2, u - 2 * w - d - d / 2, -1, 0]; if (!sides(ox, oz, px, pz)) continue; const v = (3 + rnd() * 4.6) * strong, s = (rnd() - 0.5) * 2.4; this.add({ x: x + px, y: y + rnd() * 0.3, z: z + pz, vx: ox * v + oz * s, vy: 0.5 + rnd() * 1.2 * strong, vz: oz * v + ox * s, from: 0.35 + rnd() * 0.35, to: (1.2 + rnd() * 1.5) * (0.5 + strong * 0.6), long: 1.3 + rnd() * 1.6, thick: 0.62 * min(1, strong + 0.15), drag: 2.1 }) }
  }
  /** What the dust looks like in this light. */
  hour(evening) { if (evening) this.tone.value.set(0.44, 0.42, 0.52); else this.tone.value.set(1, 0.98, 0.95) }
  clean() { this.puffs.length = 0; this.shape.instanceCount = 0; this.mesh.visible = false }
  update(dt, camera) {
    if (!this.puffs.length) { if (this.mesh.visible) this.clean(); return } const { puffs, data } = this, e = camera.matrixWorld.elements, c = camera.position; this.X.value.set(e[0], e[1], e[2]).normalize(); this.Y.value.set(e[4], e[5], e[6]).normalize(); let n = 0
    for (const p of puffs) { p.t += dt; const d = exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt } this.puffs = puffs.filter(p => p.t < p.long); this.puffs.sort((a, b) => (b.x - c.x) ** 2 + (b.y - c.y) ** 2 + (b.z - c.z) ** 2 - (a.x - c.x) ** 2 - (a.y - c.y) ** 2 - (a.z - c.z) ** 2)
    for (const p of this.puffs) { const k = p.t / p.long, size = p.from + (p.to - p.from) * (1 - (1 - k) ** 2.2), a = min(1, p.t / 0.08) * (1 - k) ** 1.3; data.set([p.x, p.y, p.z, size, p.thick * a, p.seed + p.t * 0.12, 0, p.floor], n++ * 8) } this.shape.instanceCount = n; this.mesh.visible = n > 0; if (n) { this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, n * 8); this.buffer.needsUpdate = true } void sin; void cos; void PI; void max
  }
}
