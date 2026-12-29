// SPDX-License-Identifier: Apache-2.0
// Real coins, as many as one likes, in one draw: a thick rim, and the small face that every coin of the clubs has. Whoever needs them
// says every frame where each one is (put); a coin with size 0 is not there.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cos, fwidth, length, max, min, mix, normalize, positionGeometry, positionWorld, sin, smoothstep, step, varying, vec2, vec3 } from 'three/tsl'
import { net, soft } from '../engine/few.js'
import { phone } from '../engine/load.js'
import { mirrored } from '../engine/built.js'
import { gilt } from './gilt.js'
import { listed } from './shape.js'
// half of the coin from the middle outward: [how far, how high]. Its axis is z, its size 1
const HALF = [[0, 0.075], [0.72, 0.075], [0.77, 0.1], [0.8, 0.13], [0.93, 0.13], [0.985, 0.112], [1, 0.075]]
function shape() {
  const line = [...HALF, ...HALF.map(([r, z]) => [r, -z]).reverse()], n = phone ? 28 : 44, pos = [], nrm = [], N = line.length
  for (let j = 0; j < N; j++) { const a = line[Math.max(0, j - 1)], b = line[Math.min(N - 1, j + 1)]; let nr = a[1] - b[1], nz = b[0] - a[0]; if (j < N / 2 ? nz < 0 : nz > 0) nz = 0; const l = Math.hypot(nr, nz) || 1; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2; pos.push(Math.cos(t) * line[j][0], Math.sin(t) * line[j][0], line[j][1]); nrm.push(Math.cos(t) * nr / l, Math.sin(t) * nr / l, nz / l) } }
  // a phone leaves out the two soft bends of the rim; and in the glass floor a coin is a plate with a rim
  const all = line.map((_, j) => j); return { pos, nrm, lists: phone ? [net(0, n, [0, 1, 3, 4, 6, 7, 9, 10, 12, 13]), net(0, n, [0, 4, 6, 7, 9, 13], 2)] : [net(0, n, all)] }
}
// how far a point of the coin is from the lines of the face, below 0 in them: two eyes and a smile
const pill = (p, x, y0, y1, r) => length(vec2(p.x.sub(x), p.y.sub(p.y.clamp(y0, y1)))).sub(r)
const face = p => { const q = p.sub(vec2(0, -0.054)), end = length(vec2(abs(p.x).sub(0.345), p.y.add(0.19))), arc = mix(end, abs(length(q).sub(0.38)), step(p.y, -0.19)); return min(min(pill(p, -0.25, 0.07, 0.27, 0.085), pill(p, 0.25, 0.07, 0.27, 0.085)), arc.sub(0.08)) }

export class Coins {
  constructor(s, most = phone ? 60 : 150) { Object.assign(this, { s, most }) }
  build(name = 'coins') {
    const { most, s } = this, { light } = s, o = shape(), g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(o.pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(o.nrm, 3)); listed(g, o.lists); [this.at, this.turn] = ['at', 'turn'].map(k => { const a = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a }); g.instanceCount = 0
    // turn: round its own height, tipped over, round its axis; and how much it shines by itself
    const m = new T.NodeMaterial(), A = attribute('at', 'vec4'), W = attribute('turn', 'vec4'), spin = v => { const c1 = cos(W.z), s1 = sin(W.z), a = vec3(v.x.mul(c1).sub(v.y.mul(s1)), v.x.mul(s1).add(v.y.mul(c1)), v.z), c2 = cos(W.y), s2 = sin(W.y), b = vec3(a.x, a.y.mul(c2).sub(a.z.mul(s2)), a.y.mul(s2).add(a.z.mul(c2))), c3 = cos(W.x), s3 = sin(W.x); return vec3(b.x.mul(c3).add(b.z.mul(s3)), b.y, b.z.mul(c3).sub(b.x.mul(s3))) }
    m.positionNode = A.xyz.add(spin(positionGeometry).mul(A.w)); const L = varying(positionGeometry), N0 = varying(spin(attribute('normal', 'vec3'))), X = varying(spin(vec3(1, 0, 0))), Y = varying(spin(vec3(0, 1, 0))), own = varying(W.w)
    m.fragmentNode = Fn(() => {
      const P = positionWorld, side = L.z.sign(), p = vec2(L.x.mul(side), L.y).toVar(), px = max(fwidth(L.x), fwidth(L.y)).toVar(), flat = smoothstep(0.76, 0.7, length(p)), keep = smoothstep(0.2, 0.06, px), d = face(p).toVar(), e = 0.012, slope = vec2(smoothstep(-0.05, 0.03, face(p.add(vec2(e, 0)))).sub(smoothstep(-0.05, 0.03, face(p.sub(vec2(e, 0))))), smoothstep(-0.05, 0.03, face(p.add(vec2(0, e)))).sub(smoothstep(-0.05, 0.03, face(p.sub(vec2(0, e)))))).mul(flat).mul(keep).mul(1.5), inside = smoothstep(px, px.negate(), d).mul(flat)
      const N = normalize(normalize(N0).sub(X.mul(slope.x).mul(side)).sub(Y.mul(slope.y))), { gold } = gilt(s, P, N, { rough: 0.16, open: false, dull: 0.62 }), rim = smoothstep(0.86, 0.8, length(p)).mul(smoothstep(0.66, 0.78, length(p))); return light.finish(gold.mul(mix(vec3(1), vec3(0.5, 0.3, 0.16), inside)).mul(rim.mul(-0.35).add(1)).add(vec3(1, 0.56, 0.14).mul(own)), { P })
    })()
    const mesh = this.mesh = new T.Mesh(g, m); mesh.onBeforeRender = soft; mesh.frustumCulled = false; mesh.name = name; mirrored(mesh); return mesh
  }
  put(i, x, y, z, size, round = 0, tip = 0, axis = 0, shine = 0) { this.at.setXYZW(i, x, y, z, size); this.turn.setXYZW(i, round, tip, axis, shine); this.fresh = true }
  hide(i) { if (this.at.getW(i)) { this.at.setW(i, 0); this.fresh = true } }
  clear() { this.at.array.fill(0); this.fresh = true }
  // (the places behind the last coin that is there cost nothing)
  update() { if (!this.fresh) return; this.fresh = false; this.at.needsUpdate = this.turn.needsUpdate = true; let n = this.most; while (n && !this.at.getW(n - 1)) n--; this.mesh.geometry.instanceCount = n }
}
