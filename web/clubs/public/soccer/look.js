// SPDX-License-Identifier: Apache-2.0
// The eye of the page. Every place and every show says where it would like to look from; this flies there from wherever the eye is, in
// about a second, and never through the floor: a straight way inside a ring always leads over the grass.
import * as T from 'three/webgpu'
import { calm } from '../screens/dom.js'
const { abs, atan, exp, hypot, max, min, tan, PI } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), RAD = PI / 180, WHOLE = { x: 0, y: 0, w: 1, h: 1 }, A = V(), B = V(), C = V(), M = new T.Matrix4(), P4 = new T.Vector4()
const pose = () => ({ at: V(0, -10, 5), q: new T.Quaternion(), lens: 60 })
// from here to there, with this up
export const facing = (out, at, to, up, lens) => { out.at.copy(at); out.q.setFromRotationMatrix(M.lookAt(at, to, up)); out.lens = lens; return out }
// a lens that shows as much across as it does on a broad picture, as soon as the picture is narrower than `least`
export const wide = (lens, aspect, least = 1.3, much = 1) => aspect >= least ? lens : lens + (2 * atan(tan(lens * RAD / 2) * least / aspect) / RAD - lens) * much
export class Look {
  constructor(stage) { this.stage = stage; this.now = pose(); this.from = pose(); this.want = pose(); this.speed = V(); this.t = 1; this.long = 1; this.source = null; this.part = { ...WHOLE }; this.goal = { ...WHOLE }; this.at = this.now.at; this.up = V(0, 1) }
  // Less motion: the device asks for it, or somebody chose it in the panels ("The camera stands still, and nothing shakes"). Both put `calm` on
  // the page, and it may change at any moment
  calm = { get matches() { return calm() } }
  // source: (dt, out) => fills out.at, out.q, out.lens. long: seconds of the flight; with less motion it is there at once
  to(source, long = 1) { const { now, from } = this; from.at.copy(now.at); from.q.copy(now.q); from.lens = now.lens; this.source = source; this.long = this.calm.matches ? 0 : long; this.t = this.long ? 0 : 1; this.v0 = this.speed.clone().clampLength(0, 12); if (!this.long) this.cuts = true }
  cut(source = this.source) { this.source = source; this.t = 1; this.cuts = true }
  get flying() { return this.t < 1 }
  // The part of the window that no panel covers: the middle of the picture goes there. A gap over an open sheet is no picture; then
  // everything stays where it is
  room(r) { const W = innerWidth, H = innerHeight, o = r ?? { x: 0, y: 0, w: W, h: H }; if (o.w < W * 0.24 || o.h < H * 0.15) return; Object.assign(this.goal, { x: o.x / W, y: o.y / H, w: min(1, o.w / W), h: min(1, o.h / H) }); if (this.calm.matches || !this.source) Object.assign(this.part, this.goal) }
  // 0 to 1: only a low strip is left over an open sheet, on a very short phone. The lens can show no more there, so the eye takes a step back
  get low() { return clamp((0.3 - this.part.h) / 0.12) }
  // how much one sees across for what one sees from the top of the window to its bottom; the lens is that of the whole window
  get aspect() { return this.part.w * innerWidth / max(1, innerHeight) }
  // the shape of the window itself
  get shape() { return innerWidth / max(1, innerHeight) }
  // the lens that shows so much (tangents to both sides of the middle) in the free part
  fit(x, y) { return min(86, 2 * atan(max(x / this.aspect, y / this.part.h)) / RAD) }
  update(dt) {
    const { now, from, want, part, stage } = this; if (!this.source) return; for (const k in part) { const d = this.goal[k] - part[k]; part[k] = abs(d) < 5e-4 ? this.goal[k] : part[k] + d * (1 - exp(-dt * 7)) } this.source(dt, want); const was = B.copy(now.at)
    if (this.t < 1) { this.t = min(1, this.t + dt / this.long); const t = this.t, k = t * t * t * (t * (t * 6 - 15) + 10), s = this.t * this.long; A.copy(from.at).addScaledVector(this.v0, (1 - exp(-s * 5)) / 5); now.at.lerpVectors(A, want.at, k); now.q.slerpQuaternions(from.q, want.q, k); now.lens = from.lens + (want.lens - from.lens) * k } else { now.at.copy(want.at); now.q.copy(want.q); now.lens = want.lens }
    if (dt > 0 && !this.cuts) this.speed.copy(now.at).sub(was).divideScalar(dt); else if (this.cuts) this.speed.set(0, 0, 0); this.cuts = false; this.up.set(0, 1, 0).applyQuaternion(now.q)
    // the middle of the picture goes to the middle of what is free
    const free = stage.view.free ??= [0, 0], { goal } = this; free[0] = clamp(0.5 - (goal.x + goal.w / 2), -0.34, 0.34); free[1] = clamp(0.5 - (goal.y + goal.h / 2), -0.43, 0.43); stage.view.over(dt)
  }
  put(cam) { const { now } = this; cam.position.copy(now.at); cam.quaternion.copy(now.q); if (abs(cam.fov - now.lens) > 1e-3) { cam.fov = now.lens; cam.updateProjectionMatrix() } }
}
// where on the picture something is: x and y from -1 to 1, on: can one see it, far: how many metres away
export function find(cam, p, out) {
  A.copy(p).applyMatrix4(cam.matrixWorldInverse); const front = A.z < -0.1; P4.set(A.x, A.y, front ? A.z : -0.1, 1).applyMatrix4(cam.projectionMatrix); let x = P4.x / P4.w, y = P4.y / P4.w; if (!front) { const l = hypot(A.x, A.y) || 1; x = A.x / l * 3; y = A.y / l * 3 }
  out.x = x; out.y = y; out.on = front && abs(x) < 0.97 && abs(y) < 0.95; out.far = A.length(); return out
}
// the ray through a point of the picture
export const ray = (cam, x, y, dir = C) => dir.set(x, y, 0.5).unproject(cam).sub(cam.position).normalize()
