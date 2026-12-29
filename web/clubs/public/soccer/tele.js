// SPDX-License-Identifier: Apache-2.0
// The camera of a game for people who like less motion: as on television. It stands over the home stand, always looks the same way and sees the
// grass from line to line. While the game stays in the middle of the picture it does not move at all; then it slides along the ring, softly.
// An upright window is too narrow for that: there it goes behind the own robot, further away than usual. It never swings round and nothing
// shakes it. Where the ring asks for more than that (the own robot flies over to the other side, or runs back for long), the picture is dark
// for a moment, and the camera is there.
import * as T from 'three/webgpu'
import { R } from '../play/soccer.js'
import { lands } from './eye.js'
import { facing } from './look.js'
const { PI, abs, atan2, cos, exp, hypot, max, min, sin, tan } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), wrap = a => atan2(sin(a), cos(a)), A = V(), B = V(), C = V(), F = V(), U = V(), M = V()
// where it stands and where it looks: metres along the ring, across, over the grass; and how much it sees to the side and up (tangents). Over the
// stand it is under the glass of the roof and under the floodlights: also when it looks up, none of them is before it
export const OVER = { eye: [0, 16.4, 7.6], to: [0, 3.2, 0.8], see: [0.8, 0.45] }, BEHIND = { eye: [-12.5, 0, 5.4], to: [1.4, 0, 0.5], see: [0.41, 0.5] }, ALONG = [0.8, 0.95] // (upright it goes along across the grass too, so much of the way)
export const spot = (out, a, w, h) => out.set(sin(a) * (R - h), -cos(a) * (R - h), w), over = (out, a) => out.set(-sin(a), cos(a), 0)
const FAR = 17, DARK = 0.16, NOD = 0.62 // NOD: so fast it may look up, radians a second
export class Tele {
  // eye: what everybody else asks (eye.js). hop: makes the picture dark for a moment
  constructor(eye, look, hop) { Object.assign(this, { eye, look, hop, a: 0, w: 0, v: [0, 0], edge: 0, gone: false, nod: 0, nods: 0, run: 0, here: 0, back: 0, dark: 0, turn: false, shape: null, pose: { at: V(), q: new T.Quaternion(), lens: 60 } }) }
  // men: the own robot, or both of them at one screen
  update(dt, live, men, ball, input) {
    const { eye, look } = this, { game } = live, tall = look.aspect < 0.85, p = men[0] ? game.players[men[0].i] : null; if (this.shape !== tall) { this.shape = tall; eye.fresh = true }
    // where the game is: with the own robot, a little ahead of it, a little towards the ball. Who flies over the middle is soon at the other side
    M.set(0, 0, 0); for (const m of men) M.addScaledVector(m.c, 1 / men.length); if (!men.length) M.copy(ball); const r = hypot(M.x, M.y), l = p && !men[1] && !p.g && game.pull > 0.5 ? lands(p) : null
    if (l && (r < 5 || this.gone || abs(wrap(l[1] - this.a)) * R < 12)) this.here = l[1]; else if (eye.fresh || r > 5) this.here = atan2(M.x, -M.y)
    const { here } = this, deep = p || !men.length ? M.z : 0, broad = tall ? 5 : 13.8 - 0.68 * deep /* so many metres to each side one sees there */, d = wrap(atan2(ball.x, -ball.y) - here) * R, near = 1 - clamp((abs(d) - 13) / 9), speed = p ? p.vx * cos(here) + p.vy * sin(here) : 0; this.run += (speed - this.run) * (1 - exp(-dt * 1.6)); const lead = tall ? 2.6 : broad * 0.34, want = here + clamp(clamp(this.run, -9, 9) * 0.35 + clamp(d, -13, 13) * near * (tall ? 0.2 : 0.4), -lead, lead) / R, off = wrap(want - this.a) * R
    // running back to the camera of an upright window for long: it goes to the other side
    this.back = tall && p?.g && speed * eye.s < -2.6 ? this.back + dt : max(0, this.back - dt * 3); if (!tall) { eye.latch = null; this.back = 0 }
    if (eye.fresh) this.there(want, deep); else if (this.dark) { if ((this.dark -= dt) <= 0) { if (this.turn) eye.about(); this.there(want, deep); eye.fresh = true } } else if (abs(off) > FAR || this.back > 2) { this.turn = abs(off) <= FAR; this.dark = DARK; this.hop() }
    else { this.a += this.slide(0, off, tall ? 1.2 : broad * 0.36, this.run, tall ? 1.5 : 1.05 + 0.05 * max(0, deep), tall ? 12 : 9, tall ? 0 : this.edge, dt) / R; this.w += this.slide(1, deep - this.w, 0.8, p ? p.vz : 0, 2.2, 9, tall ? this.edge : 0, dt) }
    // the picture
    const apart = men[1] ? clamp((men[0].c.distanceTo(men[1].c) - 6) / 16) * 0.6 : 0, { eye: E, to, see } = tall ? BEHIND : OVER, s = tall ? eye.s : 1, more = 1 + apart, a = this.a + s * E[0] * more / R, lens = look.fit(see[0] * (tall ? 1 : more), see[1]), half = lens * PI / 360
    over(U, a); spot(A, a, E[1] + (tall ? this.w * ALONG[0] : 0), E[2] * (tall ? more : 1)); spot(B, this.a + s * to[0] / R, to[1] + (tall ? this.w * ALONG[1] : 0), to[2]).sub(A); const y = B.dot(U), z = F.copy(B).addScaledVector(U, -y).length(), low = atan2(y, z); F.divideScalar(z)
    // who flies is seen too: it looks up as much as that takes, and back again
    let up = low; if (p && !men[1]) { C.set(p.vx, p.vy, 0).multiplyScalar(eye.fresh ? 0 : 0.18).add(M).sub(A); const at = atan2(C.dot(U), max(0.5, C.dot(F))); up = clamp(low, at - half * 0.78, at + half * 0.8) }
    if (eye.fresh) { this.nod = up - low; this.nods = 0 } else { this.nods += (clamp((up - low - this.nod) * 4.5, -NOD, NOD) - this.nods) * (1 - exp(-dt * 9)); this.nod += this.nods * dt }
    facing(this.pose, A, B.copy(A).addScaledVector(F, cos(low + this.nod)).addScaledVector(U, sin(low + this.nod)), U, lens); this.tell(input, dt)
    // where in the picture the own robot is now: at its edge it is followed at once, and over it there is only the other side
    if (p) { C.copy(men[0].c).sub(A); const far = max(1, C.dot(eye.ahead)) * tan(half), x = C.dot(eye.right) / (far * look.aspect); this.edge = (x - clamp(x, -0.74, 0.74)) * far * look.aspect * (tall ? s : 1); this.gone = !p.g && C.dot(eye.up) > far * 0.96 } else { this.edge = 0; this.gone = false }
  }
  there(a, w) { Object.assign(this, { a, w, v: [0, 0], edge: 0, gone: false, run: 0, back: 0, dark: 0, turn: false }) }
  // after somebody, softly: so far he may go before it follows; then it takes his speed, and never more than `most`. edge: so far he is out of it
  slide(k, off, free, speed, hard, most, edge, dt) { const { v } = this, out = off - clamp(off, -free, free), to = out * hard + (out * speed > 0 ? clamp(abs(out) / 1.5) * speed * 0.75 : 0); v[k] += (clamp(to, -most, most) + clamp(edge * 5, -9, 9) - v[k]) * (1 - exp(-dt * (edge ? 8 : k ? 5 : 3))); return v[k] * dt }
  // everybody asks the eye where it is and which way it looks; a stick or a mouse may still turn its head
  tell(input, dt) {
    const { eye, pose } = this; eye.glance(input, dt); eye.at.copy(pose.at); eye.q.copy(pose.q); eye.lens = pose.lens; eye.wide = 0; eye.yaw = eye.free[0]; eye.pitch = eye.free[1]; eye.shake = eye.burst = 0; eye.push.set(0, 0, 0); eye.pushV.set(0, 0, 0)
    eye.ahead.set(0, 0, -1).applyQuaternion(eye.q); eye.up.set(0, 1, 0).applyQuaternion(eye.q); eye.right.set(1, 0, 0).applyQuaternion(eye.q); eye.fresh = false
  }
}
