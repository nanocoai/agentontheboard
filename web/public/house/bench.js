// SPDX-License-Identifier: Apache-2.0
// A small bench: things made of boxes, bars and turned shapes, with a colour in every corner. What the building site needs (crane.js,
// pile.js) is made on it, so nothing has to be fetched.
//   const g = new Shape().box(0, 1, 0, 2, 0.2, 1, '#c89a62', [0.6]).bar([0, 0, 0], [1, 2, 0], 0.1, '#f4b11c').done()
//   mesh = new T.Mesh(g, painted(light))
import * as T from 'three/webgpu'
import { attribute, varying } from 'three/tsl'
const { sin, cos, PI, hypot } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), UP = V(0, 1, 0), lin = h => { const c = new T.Color(h); return [c.r, c.g, c.b] }
/** The one paint for all of it: the light of the house on it, as on everything that moves. */
export const painted = light => { const dye = varying(attribute('dye', 'vec4')), how = varying(attribute('how', 'vec2')); return light.mover(new T.NodeMaterial(), ({ N }) => ({ albedo: dye.rgb, normal: N, rough: how.x, metal: how.y, glow: dye.rgb.mul(dye.a).mul(3.2) })) }
// how: [rough, metal, how much it shines by itself]
export class Shape {
  constructor() { this.p = []; this.n = []; this.c = []; this.h = []; this.i = []; this.m = new T.Matrix4() }
  corner(p, n, c, how) { const a = V(...p).applyMatrix4(this.m), b = V(...n).transformDirection(this.m); this.p.push(a.x, a.y, a.z); this.n.push(b.x, b.y, b.z); this.c.push(...c, how[2] ?? 0); this.h.push(how[0] ?? 0.5, how[1] ?? 0); return this.p.length / 3 - 1 }
  face(ps, n, c, how) { const l = ps.map(p => this.corner(p, n, c, how)); for (let k = 2; k < l.length; k++) this.i.push(l[0], l[k - 1], l[k]) }
  /** A box: its middle and its size. */
  box(x, y, z, w, h, d, colour, how = []) {
    const c = lin(colour), [a, b, e] = [w / 2, h / 2, d / 2], q = (n, u, v) => { const o = n.map((k, i) => k * [a, b, e][i]), s = (i, j) => o.map((k, t) => k + u[t] * [a, b, e][t] * i + v[t] * [a, b, e][t] * j).map((k, t) => k + [x, y, z][t]); this.face([s(-1, -1), s(1, -1), s(1, 1), s(-1, 1)], n, c, how) }
    q([0, 0, 1], [1, 0, 0], [0, 1, 0]); q([0, 0, -1], [-1, 0, 0], [0, 1, 0]); q([1, 0, 0], [0, 0, -1], [0, 1, 0]); q([-1, 0, 0], [0, 0, 1], [0, 1, 0]); q([0, 1, 0], [1, 0, 0], [0, 0, -1]); q([0, -1, 0], [1, 0, 0], [0, 0, 1]); return this
  }
  /** A square bar from a to b. */
  bar(a, b, thick, colour, how) { const A = V(...a), B = V(...b), l = A.distanceTo(B), was = this.m.clone(); this.m.multiply(new T.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new T.Quaternion().setFromUnitVectors(UP, B.sub(A).normalize()), V(1, 1, 1))); this.box(0, 0, 0, thick, l, thick, colour, how); this.m.copy(was); return this }
  /** A turned thing: points [radius, height] from below, round the middle axis. */
  turned(line, colour, how = [], sides = 20) {
    const c = lin(colour); for (let j = 1; j < line.length; j++) { const [r0, y0] = line[j - 1], [r1, y1] = line[j], l = hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = -(r1 - r0) / l, base = this.p.length / 3; for (const [r, y] of [[r0, y0], [r1, y1]]) for (let i = 0; i <= sides; i++) { const t = i / sides * PI * 2; this.corner([sin(t) * r, y, cos(t) * r], [sin(t) * nr, ny, cos(t) * nr], c, how) } for (let i = 0; i < sides; i++) { const p = base + i, q = p + sides + 1; this.i.push(p, p + 1, q + 1, p, q + 1, q) } } return this
  }
  at(x, y, z, turn, make) { const was = this.m.clone(); this.m.multiply(new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(...turn)), V(1, 1, 1))); make(this); this.m.copy(was); return this }
  done() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('dye', new T.Float32BufferAttribute(this.c, 4)); g.setAttribute('how', new T.Float32BufferAttribute(this.h, 2)); g.setIndex(this.i); return g }
}
