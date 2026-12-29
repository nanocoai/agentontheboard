// SPDX-License-Identifier: Apache-2.0
// One ball for all of them. Who stands on the grass keeps it up together: it goes from one to the other, somebody plays with it for a
// moment and passes on; now and then it drops, everybody laughs, and the nearest one fetches it. Who is alone keeps it up alone, low,
// with the feet: it never hangs in front of a face.
import * as T from 'three/webgpu'
import { R } from '../play/soccer.js'
import { spot } from './walk.js'
const { PI, abs, atan2, cos, exp, floor, hypot, max, min, random, sin, sqrt } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), wrap = a => atan2(sin(a), cos(a)), pick = l => l[floor(random() * l.length)], G = 13, MOST = 5, A = V()
export class Rondo {
  constructor(home) { Object.assign(this, { home, ball: null, from: null, to: null, last: null, wait: 1e9, t: 0, long: 1, state: 'rest', touches: 0, p0: [0, 0.17, 0], p1: [0, 0.17, 0], v: 0 }) }
  // those who play along: here, on their feet, with nothing else to do
  get men() { const l = []; for (const f of this.home.friends.values()) if (this.fit(f) && l.length < MOST) l.push(f); return l }
  // my own robot plays along too, as long as nobody moves the pointer
  fit(f) { return f.here && f.state === 'stand' && !f.play && !f.doing && !f.move && f.body.frame.visible && !(f.me && this.home.idle < 4) }
  has(f) { return this.ball && (this.from === f || this.to === f) }
  // where the ball meets somebody who stands at (a, w) and looks to (along, across): 'foot' beside the body, 'head' over it
  point(f, how, side, a = f.walk.a, w = f.walk.w, face = f.walk.face) {
    const b = f.body, deep = b.player ? 0.4 : max(0.46, -b.L.back + 0.16), wide = b.player ? 0.2 : 0.27, [x, y, z] = how === 'head' ? [0, (b.player ? 1.5 : b.L.high * b.S0) + 0.13, 0.06] : [side * wide, 0.38, deep], [cy, sy] = face
    return [a + (x * sy + z * cy) / R, y, w - x * cy + z * sy]
  }
  // the way round a body: so far to the side of the foot, that the ball never crosses a face
  round(f, side, k) { const [cy, sy] = f.walk.face; return [side * k * sy / R, -side * k * cy] }
  // the ball leaves here and comes down there, over the heads
  fly(p1, top) { const p0 = this.p0 = [...this.at]; this.p1 = p1; top = max(p0[1], p1[1]) + top; const up = sqrt(2 * (top - p0[1]) / G), down = sqrt(2 * (top - p1[1]) / G); this.long = up + down; this.v = G * up; this.t = 0 }
  // somebody has it now: he keeps it for a touch or two, or somebody else gets it
  play(f) {
    const men = this.men.filter(o => o !== f), alone = !men.length, keep = alone || this.touches > 0; this.from = f; this.was = this.how ?? 'foot'; this.wasSide = this.side ?? 1; let to = f; if (!keep) { men.sort((a, b) => (a.had ?? 0) - (b.had ?? 0)); to = random() < 0.65 ? men[0] : pick(men); this.touches = random() < 0.42 ? 1 + floor(random() * 3) : 0 } else if (!alone) this.touches--; to.had = this.home.time
    const high = to === f ? alone && this.beat % 9 > 5 : random() < 0.24; this.beat = (this.beat ?? 0) + 1; this.how = high ? 'head' : 'foot'; this.side = to === f ? -(this.side ?? 1) : random() < 0.5 ? 1 : -1; let a = to.walk.a, w = to.walk.w
    if (to !== f) { const s = to.spot ?? [a, w]; a = s[0] + (random() - 0.5) * 0.5 / R; w = s[1] + (random() - 0.5) * 0.4; to.walk.to(a, w, 2.2, 0.05); to.between(this.at, a, w) }
    const p1 = this.point(to, this.how, this.side, a, w), far = hypot(wrap(p1[0] - this.at[0]) * R, p1[2] - this.at[2]); this.fly(p1, to === f ? this.how === 'head' ? 0.34 : this.at[1] > 1 ? 0.12 : 0.25 : clamp(0.55 + far * 0.24 + random() * 0.35, 0.6, 2.1)); this.to = to; const low = to === f && this.how === 'foot' && this.was === 'foot'; this.b0 = this.round(f, this.wasSide, low ? 0 : 0.62); this.b1 = this.round(to, this.side, low ? 0 : 0.5); this.state = 'air'; this.miss = !alone && random() < 0.045
    const { stage } = this.home; stage.balls.hit(this.ball.i, f.body.u, to === f ? 6 : 9); stage.sound?.tap?.(f.loud() * (to === f ? 0.45 : 0.8))
  }
  // it lies in the grass: the nearest one goes there and lifts it with the foot
  lift(f) { this.from = f; this.to = f; this.state = 'lift'; this.t = 0; const s = f.spot ?? [f.walk.a, f.walk.w]; f.walk.to(...s, 2.2) }
  start() { const men = this.men; if (!men.length) return false; const f = men.find(m => m.me) ?? men[0]; this.ball = this.home.ball(this); if (!this.ball) return false; this.touches = 1; this.beat = 0; this.at = this.point(f, 'foot', 1); this.at[1] = 0.17; this.lift(f); return true }
  stop() { if (this.ball) { this.home.give(this.ball); this.ball = null } this.from = this.to = null; this.state = 'rest'; this.wait = 2 }
  update(dt, quiet) {
    if (!quiet || !dt) { if (this.ball && !quiet) this.stop(); return } if (!this.ball) { this.wait -= dt; if (this.wait <= 0 && !this.start()) this.wait = 1; return }
    this.t += dt; const { to, p0, p1 } = this
    if (this.state === 'lift') { if (!this.fit(to)) { this.state = 'lies'; this.t = 0 } else { const p = this.point(to, 'foot', 1), k = clamp((this.t - 0.25) / 0.3); this.at = [this.at[0] + wrap(p[0] - this.at[0]) * (1 - exp(-dt * 9)), 0.17 + 0.21 * k * k, this.at[2] + (p[2] - this.at[2]) * (1 - exp(-dt * 9))]; if (this.t > 0.56) { this.how = 'foot'; this.side = 1; this.play(to) } } }
    else if (this.state === 'air') {
      const u = min(1, this.t / this.long), t = min(this.t, this.long), q = 4 * u * (1 - u), { b0, b1 } = this; this.at = [p0[0] + wrap(p1[0] - p0[0]) * u + q * ((1 - u) * b0[0] + u * b1[0]), p0[1] + this.v * t - G * t * t / 2, p0[2] + (p1[2] - p0[2]) * u + q * ((1 - u) * b0[1] + u * b1[1])]
      if (u >= 1) if (this.miss || !this.fit(to) && !(to.me && to.here && to.state === 'stand')) { this.drop() } else { const p = this.point(to, this.how, this.side); this.at = [p[0], p[1], p[2]]; this.play(to) }
    } else if (this.state === 'drop') {
      this.vh -= G * dt; this.at[1] += this.vh * dt; this.at[0] += this.va * dt / R; this.at[2] += this.vw * dt; if (this.at[1] < 0.17) { this.at[1] = 0.17; if (abs(this.vh) > 1) this.home.stage.sound?.tap?.(0.25); this.vh = abs(this.vh) > 1 ? -this.vh * 0.6 : 0; this.va *= 0.8; this.vw *= 0.8 } this.at[2] = clamp(this.at[2], -10.6, 10.6); if (this.t > 1.5) { this.state = 'lies'; this.t = 0 }
    } else if (this.state === 'lies') { // who is near fetches it
      let f = this.fetch; if (!f || !this.fit(f)) { let least = 1e9; f = null; for (const m of this.men) { const d = hypot(wrap(m.walk.a - this.at[0]) * R, m.walk.w - this.at[2]); if (d < least) { least = d; f = m } } this.fetch = f; if (!f) { if (this.t > 9) this.stop(); return } f.walk.to(this.at[0], this.at[2], 3.2, 0.55) } if (!f.walk.goal) { this.fetch = null; this.from = null; f.spot && f.walk.see(f.spot[0], f.spot[1]); this.lift(f) }
    }
    if (this.ball) spot(this.at[0], this.at[1], this.at[2], this.ball.at)
  }
  // nobody got it: it bounces away, and that is funny
  drop() { this.state = 'drop'; this.t = 0; const u = this.long || 1; this.vh = -1.5; this.va = wrap(this.p1[0] - this.p0[0]) * R / u * 0.6; this.vw = (this.p1[2] - this.p0[2]) / u * 0.6; for (const f of this.men) f.body.feel(f === this.to ? 'oops' : 'joy', 1.3); this.from = this.to = null; this.touches = 0 }
  // what the body of somebody has to do for the ball at this moment: 0 to 1, and how
  part(f) {
    if (!this.ball) return null; const hit = this.state === 'air' && this.to === f ? this.long - this.t : 9, gone = this.state === 'air' && this.from === f ? this.t : 9, lift = this.state === 'lift' && this.to === f ? this.t : -1
    if (lift >= 0) return { k: clamp((lift - 0.1) / 0.3), how: 'foot', side: 1, up: 0 }; if (hit < 0.24 && !this.miss) return { k: 1 - hit / 0.24, how: this.how, side: this.side, up: 0 }; if (gone < 0.2) return { k: 1 - gone / 0.2, how: this.was ?? 'foot', side: this.wasSide ?? 1, up: sin(gone / 0.2 * PI) }; return null
  }
}
