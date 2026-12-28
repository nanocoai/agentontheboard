// SPDX-License-Identifier: Apache-2.0
// Light one can see: a cone from a lamp, rays around something precious, a bright round on the floor. One mesh, light and nothing else.
//   beams.put({ at, to, wide, colour, loud, room }, camera)      a cone from `at` to `to`, `wide` metres at its end
//   beams.rays({ at, size, colour, loud, room, turn }, camera)   rays that turn slowly, always towards the eye
//   beams.pool({ at, size, colour, loud, room }, camera)         a bright round that lies on the floor
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cos, cross, dot, float, max, mix, normalize, positionGeometry, positionWorld, pow, select, sin, smoothstep, step, varying, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { squash } from '../engine/light.js'
import { phone } from '../engine/load.js'
import { Herd, Stock } from './herd.js'
import { MIRROR } from './tower.js'
const TAU = Math.PI * 2, DOWN = new T.Vector3(0, -1, 0), D = new T.Vector3(), Q = new T.Quaternion(), SPIN = new T.Quaternion(), Z = new T.Vector3(0, 0, 1), C = new T.Color(), lin = new Map()
const colours = c => typeof c === 'string' ? lin.get(c) ?? (lin.set(c, C.set(c).toArray()), lin.get(c)) : c
// corners: position = (u along or outwards, v around or across, number), normal.w = what it is
const grid = (kind, a, b, most = 1, n0 = 0) => { const pos = [], nrm = [], idx = []; for (let n = 0; n < most; n++) { const o = pos.length / 3; for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) { pos.push(i / a, j / b, n + n0); nrm.push(0, 127, 0, kind); if (i < a && j < b) { const p = o + i * (b + 1) + j, q = p + b + 1; idx.push(p, q, p + 1, p + 1, q, q + 1) } } } return { a: { position: new T.BufferAttribute(new Float32Array(pos), 3), normal: new T.BufferAttribute(new Int8Array(nrm), 4, true) }, index: new T.BufferAttribute(new Uint32Array(idx), 1) } }
export class Beams {
  constructor(stage) {
    this.stage = stage; const { tower, picture: { renderer } } = stage, stock = new Stock(); stock.add('cone', grid(0, 8, phone ? 20 : 36)).add('rays', grid(1, 4, 2, 14)).add('pool', grid(2, 5, phone ? 18 : 32)).seal()
    this.herd = new Herd(renderer, stock, this.paint(), 40, 'beams of light').set(m => { m.renderOrder = 9; m.layers.enable(MIRROR) }); tower.group.add(this.herd.group); this.parts = Object.fromEntries(['cone', 'rays', 'pool'].map(n => [n, this.herd.part(n)])); this.records = []; this.used = 0; this.herd.begin()
  }
  paint() {
    const { tower, light } = this.stage, m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    const time = this.time = uniform(0), p = positionGeometry, kind = attribute('normal', 'vec4').w.mul(127), q = attribute('at1', 'vec4'), own = attribute('at2', 'vec4'), A = p.y.mul(TAU), r = mix(float(0.12), float(1), p.x).mul(own.w)
    const cone = vec3(cos(A).mul(r), p.x.negate(), sin(A).mul(r)), a = p.z.mul(TAU / 14).add(time.mul(select(p.z.mod(2).lessThan(0.5), float(0.16), float(-0.11)))), long = select(p.z.mod(3).lessThan(0.5), float(1), float(0.72)), side = p.y.sub(0.5).mul(0.34).mul(p.x), rays = vec3(cos(a).mul(p.x).sub(sin(a).mul(side)), sin(a).mul(p.x).add(cos(a).mul(side)), 0).mul(long), pool = vec3(cos(A).mul(p.x), 0.012, sin(A).mul(p.x))
    const W = tower.set(select(kind.lessThan(0.5), cone, select(kind.lessThan(1.5), rays, pool)), vec3(0, 1, 0)); m.positionNode = W.P
    // which way the wall of the cone looks, by the way it is turned
    const n = vec3(cos(A), 0, sin(A)), N = varying(n.add(cross(q.xyz, cross(q.xyz, n).add(n.mul(q.w))).mul(2))), F = varying(vec3(p.x, p.y, kind)), rgb = varying(own.xyz)
    m.fragmentNode = Fn(() => {
      const u = F.x, v = F.y, V = normalize(cameraPosition.sub(positionWorld)), P = positionWorld, on = k => step(k - 0.5, F.z).mul(step(F.z, k + 0.5)), dust = sin(P.y.mul(7).add(P.x.mul(5)).sub(time.mul(0.5))).mul(sin(P.z.mul(6).add(P.y.mul(3)).add(time.mul(0.37)))).mul(0.16).add(0.92)
      const cone = pow(abs(dot(normalize(N), V)).max(1e-3), 1.7).mul(smoothstep(0, 0.03, u)).mul(pow(u.oneMinus().max(0), 0.8)).mul(dust), rays = pow(u.oneMinus().max(0), 1.6).mul(smoothstep(0, 0.08, u)).mul(pow(abs(v.sub(0.5)).mul(2).oneMinus().max(0), 1.3)).mul(0.9), pool = pow(u.mul(u).oneMinus().max(0), 1.8).mul(0.75)
      const e = rgb.mul(cone.mul(on(0)).add(rays.mul(on(1))).add(pool.mul(on(2)))), c = squash(e.mul(light.exposure).mul(1.9).max(0)), top = max(c.r, max(c.g, c.b)); return vec4(c, top.mul(0.55))
    })(); return m
  }
  record(at, size, q, colour, loud, wide, room) { const R = this.records[this.used++] ??= new Float32Array(16), c = colours(colour); R[0] = at.x; R[1] = at.y; R[2] = at.z; R[3] = size; R[4] = q.x; R[5] = q.y; R[6] = q.z; R[7] = q.w; R[8] = c[0] * loud; R[9] = c[1] * loud; R[10] = c[2] * loud; R[11] = wide; R[12] = room[0]; R[13] = room[1]; R[14] = room[2]; R[15] = room[3]; return R }
  put({ at, to, wide = 0.6, colour = [1, 0.85, 0.6], loud = 1, room }) { if (loud < 0.004) return; const l = D.copy(to).sub(at).length() || 1; Q.setFromUnitVectors(DOWN, D.divideScalar(l)); this.parts.cone.add(this.record(at, l, Q, colour, loud, wide / l, room), this.used) }
  rays({ at, size = 1, colour = [1, 0.85, 0.5], loud = 1, room, turn = 0 }, camera = this.stage.camera) { if (loud < 0.004) return; Q.copy(camera.quaternion).multiply(SPIN.setFromAxisAngle(Z, turn)); this.parts.rays.add(this.record(at, size, Q, colour, loud, 1, room), this.used) }
  pool({ at, size = 1, colour = [1, 0.85, 0.6], loud = 1, room }) { if (loud < 0.004) return; this.parts.pool.add(this.record(at, size, Q.identity(), colour, loud, 1, room), this.used) }
  draw(dt = 0.016) { this.time.value = (this.time.value + dt) % 3600; this.herd.end(true); this.herd.begin(); this.used = 0 }
}
