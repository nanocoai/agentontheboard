// SPDX-License-Identifier: Apache-2.0
// The whale rolls. In all numbers of the club the club stands still, so the far world turns round it instead: sky, sea, clouds
// and coast ask here where a direction or a place of the club lies in the world, and the other way round. A positive angle
// means: the right side goes down.
import { vec3 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
const c = uniform(1), s = uniform(0), y = uniform(0)
export const lean = {
  angle: 0,
  pivot: 0, set(a, pivot) { this.angle = a; this.pivot = pivot; this.c = c.value = Math.cos(a); this.s = s.value = Math.sin(a); y.value = pivot }, c: 1, s: 0,
  // in script: a direction or a place of the club, in the world; a place of the world, in the club. They change the vector.
  turn(v) { const { x, y } = v; v.x = x * this.c + y * this.s; v.y = y * this.c - x * this.s; return v },
  move(v) { v.y -= y.value; this.turn(v); v.y += y.value; return v },
  back(v) { const x = v.x, h = v.y - y.value; v.x = x * this.c - h * this.s; v.y = x * this.s + h * this.c + y.value; return v },
  unturn(v) { const { x, y } = v; v.x = x * this.c - y * this.s; v.y = x * this.s + y * this.c; return v }
}
// the same in a shader
export const turned = D => vec3(D.x.mul(c).add(D.y.mul(s)), D.y.mul(c).sub(D.x.mul(s)), D.z), unturned = D => vec3(D.x.mul(c).sub(D.y.mul(s)), D.x.mul(s).add(D.y.mul(c)), D.z)
export const moved = P => { const h = P.y.sub(y); return vec3(P.x.mul(c).add(h.mul(s)), h.mul(c).sub(P.x.mul(s)).add(y), P.z) }, unmoved = P => { const h = P.y.sub(y); return vec3(P.x.mul(c).sub(h.mul(s)), P.x.mul(s).add(h.mul(c)).add(y), P.z) }
