// SPDX-License-Identifier: Apache-2.0
// Somebody who is not in a game walks, runs, jumps and stands on the ring by himself. Places are told as [angle, height, across]:
// the way along the ring is a times 17 metres.
import * as T from 'three/webgpu'
import { HIP, R } from '../play/soccer.js'
import { still } from './body.js'
const { atan2, cos, exp, hypot, max, min, sin, sqrt } = Math, wrap = a => atan2(sin(a), cos(a)), G = 13
export const spot = (a, h, w, out) => out.set(sin(a) * (R - h), -cos(a) * (R - h), w)
export class Walk {
  constructor(body, a = 0, h = 0, w = 0) { this.body = body; this.p = still(); this.a = a; this.h = h; this.w = w; this.va = this.vw = this.vh = 0; this.c = new T.Vector3(); this.goal = null; this.face = [0, 1]; this.floor = h; this.tall = HIP; this.fast = 3.2; this.leg = Math.random() }
  // go there. fast: metres a second
  to(a, w, fast = 3.2, near = 0.12) { this.goal = { a, w, near }; this.fast = fast; return this }
  halt() { this.goal = null; return this }
  put(a, h, w) { Object.assign(this, { a, h, w, floor: h, va: 0, vw: 0, vh: 0, goal: null, leap: null }); return this }
  // over to there in one jump, as high as `top` over the higher one of both floors
  jump(a, h, w, top = 1.1) { const up = max(this.h, h) + top, v = sqrt(2 * G * (up - this.h)), t = v / G + sqrt(2 * (up - h) / G); this.leap = { t: 0, long: t, a0: this.a, w0: this.w, h0: this.h, a, w, h, v }; this.goal = null; return t }
  // looks there: along the ring and across
  turn(x, y) { const l = hypot(x, y); if (l > 1e-3) this.face = [x / l, y / l]; return this }
  see(a, w) { return this.turn(wrap(a - this.a) * R, w - this.w) }
  get speed() { return hypot(this.va, this.vw) }
  // how far to the goal
  get left() { const g = this.goal; return g ? hypot(wrap(g.a - this.a) * R, g.w - this.w) : 0 }
  // nobody weighs anything: somebody else knows where one is (flyers.js). air: { c: where, u: up, f: looks there }
  drift(dt) { const { p, c, air: { c: to, u, f } } = this, k = dt > 0 ? 1 / max(dt, 0.004) : 0; p.g = 0; p.at++; p.vx = (to.x - c.x) * k; p.vy = (to.y - c.y) * k; p.vz = (to.z - c.z) * k; c.copy(to); p.ux = u.x; p.uy = u.y; p.fx = f.z; p.fy = f.x * u.y - f.y * u.x; p.lift = 0; return this }
  step(dt) {
    const { p } = this, g = this.goal, l = this.leap; p.jet = 0; if (this.air) return this.drift(dt); p.g = 1
    if (l) {
      l.t += dt; const u = min(1, l.t / l.long), x = wrap(l.a - l.a0) * R / l.long, y = (l.w - l.w0) / l.long; this.a = l.a0 + wrap(l.a - l.a0) * u; this.w = l.w0 + (l.w - l.w0) * u; this.h = max(min(l.h0, l.h) - 0.01, l.h0 + l.v * l.t - G * l.t * l.t / 2); this.va = x; this.vw = y; this.vh = l.v - G * l.t; p.g = 0; if (hypot(x, y) > 0.4) this.turn(x, y)
      if (u >= 1) { this.h = this.floor = l.h; this.vh = 0; this.leap = null; this.landed = true; this.va *= 0.5; this.vw *= 0.5 }
    } else {
      let x = 0, y = 0; if (g) { const da = wrap(g.a - this.a) * R, dw = g.w - this.w, d = hypot(da, dw); if (d < g.near) { this.goal = null; this.came = true } else { const v = min(this.fast, sqrt(2 * 5.5 * max(0, d - g.near * 0.5)) + 0.15); x = da / d * v; y = dw / d * v } }
      const k = 1 - exp(-dt * (g ? 7 : 11)); this.va += (x - this.va) * k; this.vw += (y - this.vw) * k; if (!g && this.speed < 0.25) this.va = this.vw = 0; this.a += this.va * dt / R; this.w += this.vw * dt; if (this.speed > 0.6 && !this.back) this.turn(this.va, this.vw)
    }
    const { a, va, vw, vh } = this, s = sin(a), c = cos(a), v = this.speed; p.ux = -s; p.uy = c; p.fx = this.face[1]; p.fy = this.face[0]; /* the rules tell it the other way round: across, along */ p.vx = c * va - s * vh; p.vy = s * va + c * vh; p.vz = vw; p.at++; this.leg = (this.leg + v * dt / ((0.9 + 0.33 * v) * p.big)) % 1; p.leg = this.leg; p.lift = this.leap ? 0 : this.floor; spot(a, this.h + this.tall * p.big, this.w, this.c); return this
  }
}
