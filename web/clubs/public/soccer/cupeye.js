// SPDX-License-Identifier: Apache-2.0
// The way of the eye through a Cup Night. It stands at home when the ring stops and sees everything leave the ground; it leaves the
// ground too, looks up into the ring full of floating robots, goes once round the cup with my own robot before it, falls back with it
// into the grass, and stands at home again. All of it follows from the clock.
import * as T from 'three/webgpu'
import { ALONG, UP, angle, at, mix, soft } from './cupspace.js'
import { facing } from './look.js'
const { PI, cos, max, min, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), A = V(), B = V(), pose = () => ({ at: V(), q: new T.Quaternion(), lens: 60 })
export class CupEye {
  constructor(stage) { this.stage = stage; this.a = pose(); this.b = pose(); this.shake = 0 }
  get S() { return this.stage.home.S }
  // how much of an upright window it is
  get thin() { return clamp((1.25 - this.stage.look.shape) / 0.7) }
  // up from home; the look goes over the rows to the grass that hangs overhead, and comes back to the middle
  rise(t, out) { const { how } = this.stage.home, { S, stage } = this, k = soft(3.4, 11, t), l = soft(3.8, 8.6, t), m = soft(7.6, 10.6, t); at(mix(how.eye[0], 0, k), mix(how.eye[1] - 17, -2.4, k), mix(how.eye[2], -7.4, k), S, A); at(mix(how.to[0], 0, l), mix(mix(how.to[1] - 17, 3.4, l), 0, m), mix(mix(how.to[2], 4.2, l), 0, m), S, B); return facing(out, A, B, UP, stage.look.fit(mix(0.5, 0.62, sin(PI * k)), mix(0.58, 0.72, sin(PI * k)))) }
  // once round the cup. In an upright window further away: my robot is below the cup there, not beside it
  round(t, out) { const { S, thin, stage } = this, q = angle(t), near = soft(16.8, 19.6, t), r = mix(mix(7.1, 6.0, near), mix(8.8, 7.6, near), thin); at(r * sin(q), mix(-1.7, 0.6, soft(10.5, 17, t)) - 0.7 * near, -r * cos(q), S, A); at(0, mix(0.02, -0.25, near) - 0.75 * thin, 0, S, B); return facing(out, A, B, UP, stage.look.fit(mix(0.42, 0.4, near), mix(0.47, 0.44, near))) }
  // down again together with my robot, which stays before the eye
  fall(t, out) { const { stage, S } = this, m = stage.cup.flyers.me, k = soft(23.4, 26.6, t); if (!m) return stage.home.pose(out); A.copy(m.c).addScaledVector(UP, mix(0.7, 0.35, k)).addScaledVector(ALONG, mix(-0.9, -1.2, k)); A.z -= S * mix(3.4, 4.0, k); B.copy(m.c).addScaledVector(UP, 0.2).addScaledVector(ALONG, -0.5); return facing(out, A, B, UP, stage.look.fit(mix(0.42, 0.5, sin(PI * k)), mix(0.47, 0.62, sin(PI * k)))) }
  mix(p, q, k, out) { out.at.lerpVectors(p.at, q.at, k); out.q.slerpQuaternions(p.q, q.q, k); out.lens = mix(p.lens, q.lens, k); return out }
  pose(t, dt, out) {
    // with less motion: two pictures that stand still, home and the cup
    if (this.stage.cup.calm) return t > 10 && t < 23 ? this.round(15.4, out) : (this.stage.home.pose(out), out)
    const { a, b, stage } = this, home = o => (stage.home.pose(o), o), two = (p, q, t0, t1) => { const k = soft(t0, t1, t); return k <= 0 ? p(out) : k >= 1 ? q(out) : this.mix(p(a), q(b), k, out) }, rise = o => this.rise(t, o), round = o => this.round(t, o), fall = o => this.fall(t, o)
    if (t < 6) two(home, rise, 3.2, 5.6); else if (t < 14) two(rise, round, 10, 12.4); else if (t < 25.4) two(round, fall, 23.1, 24.5); else two(fall, home, 26.6, 29.2)
    // the jolt when it stops, the thud when one lands
    if (this.shake > 0.002 && !stage.look.calm.matches) { const s = stage.time * 47, w = this.shake; this.shake *= Math.exp(-dt * 5.5); A.set(1, 0, 0).applyQuaternion(out.q); B.set(0, 1, 0).applyQuaternion(out.q); out.at.addScaledVector(A, sin(s) * w * 0.09).addScaledVector(B, cos(s * 1.31) * w * 0.12) } return out
  }
}
