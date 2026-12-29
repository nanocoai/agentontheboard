// SPDX-License-Identifier: Apache-2.0
// How the whale lies under the club and moves. The club stands still in these numbers: the middle of the whale's back is
// fixed to it, the tail and the head move, and the sea goes up and down round them.
import * as T from 'three/webgpu'
import { AXIS, SHIFT, WHALE } from './build.js'
const { min, max, sin, cos, exp } = Math, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }, near = (a, b, k, dt) => a + (b - a) * (1 - exp(-dt * k))
const HEAD = 5.45 * WHALE, TAIL = -6.9 * WHALE, FROM = TAIL - 3, LONG = HEAD + 3 - FROM, N = 240
export class Ride {
  constructor(whale) { this.whale = whale; whale.size = WHALE; this.at = new Float32Array((N + 1) * 3); this.time = 0; this.tail = 1.16; this.wantTail = 1.16; this.speedTail = 1.2; this.nose = 0.04; this.sway = 0.05; this.swim = 0; this.flap = 0; this.slapAt = 0; this.way = this.way.bind(this) }
  // the middle of the body, metre by metre: from under the club to the tail, and to the head
  bend() {
    const { at, time: t } = this, mid = Math.round((0 - FROM) / LONG * N), step = LONG / N, put = (i, x, y, z) => { at[i * 3] = x; at[i * 3 + 1] = y; at[i * 3 + 2] = z }; let x = 0, y = AXIS, z = SHIFT; put(mid, x, y, z)
    for (let i = mid - 1; i >= 0; i--) { const d = FROM + (i + 0.5) * step, u = smooth(-13, -58, d), wave = this.swim * sin(t * 1.5 + d * 0.075) * smooth(-10, -52, d), pitch = this.tail * u + wave * 0.55, yaw = (sin(t * 0.31) * this.sway + sin(t * 0.83 + 1) * this.sway * 0.3) * u; y += sin(pitch) * step; z -= cos(pitch) * cos(yaw) * step; x += sin(yaw) * cos(pitch) * step; put(i, x, y, z) }
    x = 0; y = AXIS; z = SHIFT; for (let i = mid + 1; i <= N; i++) { const d = FROM + (i - 0.5) * step, u = smooth(21, 50, d), pitch = this.nose * u - this.swim * sin(t * 1.5 + 0.6) * 0.1 * u, yaw = sin(t * 0.27 + 0.6) * this.sway * 0.5 * u; y += sin(pitch) * step; z += cos(pitch) * cos(yaw) * step; x += sin(yaw) * step; put(i, x, y, z) }
  }
  way(d, out) { const { at } = this, u = clamp((d - FROM) / LONG, 0, 0.99999) * N, i = Math.floor(u), f = u - i; return out.set(at[i * 3] + (at[i * 3 + 3] - at[i * 3]) * f, at[i * 3 + 1] + (at[i * 3 + 4] - at[i * 3 + 1]) * f, at[i * 3 + 2] + (at[i * 3 + 5] - at[i * 3 + 2]) * f) }
  update(dt) {
    this.time += dt; this.tail = near(this.tail, this.wantTail + sin(this.time * 0.42) * 0.045, this.speedTail, dt); this.bend(); this.whale.swim(dt, this.way, HEAD, { tail: 0, flap: this.flap })
  }
  // where a point of the resting body is now
  point(x, y, z, out = new T.Vector3()) { return this.whale.out(x, y, z, out) }
}
