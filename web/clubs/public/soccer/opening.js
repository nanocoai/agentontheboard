// SPDX-License-Identifier: Apache-2.0
// The way in: from outside, where the station turns in front of the giant, through the open side into the light, over the middle, where for
// a moment everybody hangs overhead, and down to the side line, where one's own robot waits. A key, a tap, a stick makes it short, and
// who has been here before starts inside the ring.
import * as T from 'three/webgpu'
const { atan2, cos, exp, max, min, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), ease = x => { const t = min(1, max(0, x)); return t * t * (3 - 2 * t) }
// [seconds, distance from the axis, angle from the own robot, across, width of the lens]
const WAY = [[0, 23, 2.2, 57, 44], [0.95, 17, 2.35, 41, 46], [1.7, 6.4, 2.7, 17.5, 62], [2.35, 5.2, 3.1, 7, 72], [3.05, 2.6, 3.6, 1.5, 74], [4.2, 8.9, 6.12, -1, 70]], LONG = 4.7, M = new T.Matrix4(), B = V(), C = V(), Q1 = new T.Quaternion(), UP = V()
export class Opening {
  // home: the pose the flight ends in, as a source for look.js; mid: whom it flies to; side: 1 or -1, so that it comes in from the side one looks away from in the end
  constructor(stage, home, mid, { side = 1, again = false } = {}) { this.stage = stage; this.home = home; this.mid = mid; this.side = -side; this.t = again ? 1.78 : 0; this.rate = again ? 1.12 : 1; this.on = this.fresh = true; this.at = V(); this.q = new T.Quaternion(); this.up = V(0, 1); this.end = { at: V(), q: new T.Quaternion(), lens: 60 } }
  short() { if (this.on && this.t > 0.15) this.rate = 3.4 }
  // the place on the way at a time: a soft curve through the points
  point(t, a0, out) {
    const n = WAY.length - 1; let i = 0; while (i < n - 1 && t > WAY[i + 1][0]) i++; const p = k => { const q = WAY[min(n, max(0, k))]; return [q[1] * sin(a0 + q[2]), -q[1] * cos(a0 + q[2]), q[3] * this.side, q[4]] }, T0 = WAY[i][0], T1 = WAY[i + 1][0], h = T1 - T0, u = min(1, max(0, (t - T0) / h)), slope = k => { if (k === n) return [0, 0, 0, 0]; const a = max(0, k - 1), b = min(n, k + 1), x = p(a), y = p(b), d = WAY[b][0] - WAY[a][0]; return y.map((v, j) => (v - x[j]) / d) }, P0 = p(i), P1 = p(i + 1), m0 = slope(i), m1 = slope(i + 1), u2 = u * u, u3 = u2 * u
    const r = P0.map((v, j) => (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * h * m0[j] + (3 * u2 - 2 * u3) * P1[j] + (u3 - u2) * h * m1[j]); out.set(r[0], r[1], r[2]); return r[3]
  }
  pose(dt, out) {
    const { end } = this; this.home(dt, end); if (this.on) this.t += dt * this.rate; const { t } = this; if (t >= LONG) this.on = false; if (!this.on) { out.at.copy(end.at); out.q.copy(end.q); out.lens = end.lens; return out }
    const mid = this.mid(), a0 = atan2(mid.x, -mid.y); UP.set(0, 1, 0).applyQuaternion(end.q); let lens = this.point(t, a0, this.at)
    // it looks at the middle of the wheel first, then at the robot; which way is up turns with it
    const k = ease((t - 1.15) / 1.5), k2 = ease((t - 0.9) / 2.2); B.set(0, 0, -4 * this.side).lerp(C.copy(mid).addScaledVector(UP, 0.4), k); this.up.set(0.12, 1, 0).normalize().lerp(UP, k2); if (this.up.lengthSq() < 0.05) this.up.set(1, 0, 0).applyQuaternion(end.q); this.up.normalize(); Q1.setFromRotationMatrix(M.lookAt(this.at, B, this.up))
    const e = ease((t - 2.9) / (LONG - 2.9)); this.at.lerp(end.at, e); Q1.slerp(end.q, e); if (this.fresh) this.q.copy(Q1); else this.q.slerp(Q1, 1 - exp(-dt * this.rate * 15) * (1 - e)); this.fresh = false; lens += (end.lens - lens) * e; out.at.copy(this.at); out.q.copy(this.q); out.lens = lens; return out
  }
  get left() { return max(0, LONG - this.t) / this.rate }
}
