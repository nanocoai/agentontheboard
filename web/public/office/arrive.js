// SPDX-License-Identifier: Apache-2.0
// How one comes in: from outside, where the waiting picture was taken (first.webp, tools/first-pic.sh), up over the roof garden,
// through the glass of the dome and down the open middle to one's own robot, who has seen it coming and waves.
// Once a day; whoever wants less movement, or comes back after a moment, stands in front of the robot at once.
import * as T from 'three/webgpu'
import { ask } from '../engine/load.js'
import { clamp, mix, smooth, wrap } from './me.js'
import { FH, bridgeAngle } from './plan.js'
const { sin, cos, atan2, hypot, abs, max, min, tan, atan, PI } = Math, P = new T.Vector3(), L = new T.Vector3(), CAME = 'tower.came', LATE = 0.6 // so late in the evening it is outside: the tower glows
// The waiting picture: from which side, how far from the middle, how high over the roof; where it looks: to the side and up or
// down (radians); its lens; the shape of the picture. The top of every tower looks the same from there, however many floors it has.
export const FIRST = { wide: { a: 0.16, r: 54, y: 2.6, side: -0.21, up: -0.03, fov: 40, shape: 16 / 9 }, tall: { a: 0.16, r: 66, y: 5, side: 0, up: 0.035, fov: 50, shape: 390 / 844 } }
const BETWEEN = 10 / 11 // narrower than this: the tall one (the same number stands in the page)
// the camera of that picture, for a window of any shape: the picture covers the window, so what does not fit is cut off
export function first(H, aspect = innerWidth / innerHeight) {
  const f = aspect > BETWEEN ? FIRST.wide : FIRST.tall, d = f.a + PI + f.side; return { ...f, fov: 2 * atan(tan(f.fov * PI / 360) * min(1, f.shape / aspect)) * 180 / PI, at: P.set(cos(f.a) * f.r, H + f.y, sin(f.a) * f.r), to: L.set(P.x + cos(d) * cos(f.up) * f.r, P.y + sin(f.up) * f.r, P.z + sin(d) * cos(f.up) * f.r) }
}
// a line through [time, value] that never swings over
function line(keys) {
  const n = keys.length, h = [], d = [], m = Array(n).fill(0); for (let i = 0; i < n - 1; i++) { h[i] = keys[i + 1][0] - keys[i][0]; d[i] = (keys[i + 1][1] - keys[i][1]) / h[i] } for (let i = 1; i < n - 1; i++) if (d[i - 1] * d[i] > 0) { const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i]) }
  return t => { let i = 0; while (i < n - 2 && t > keys[i + 1][0]) i++; const s = clamp((t - keys[i][0]) / h[i], 0, 1), u = 1 - s; return keys[i][1] * (1 + 2 * s) * u * u + keys[i + 1][1] * s * s * (3 - 2 * s) + h[i] * (m[i] * s * u * u - m[i + 1] * s * s * u) }
}
export class Arrive {
  // may one come in this way now?
  static now(s) { if (ask.has('still') || s.launch?.state === 'space' || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return false; try { const day = new Date().toDateString(), was = localStorage.getItem(CAME); if (was === day) return false; localStorage.setItem(CAME, day) } catch {} return true }
  constructor(game) {
    const { view, tower, me } = this.game = game, H = this.H = tower.floors * FH, f = this.first = first(H); f.at = f.at.clone(); f.to = f.to.clone(); this.end = { at: view.at.clone(), to: view.to.clone(), fov: view.fov }; this.t = 0; this.pace = 1; game.evening(LATE)
    // the eye looks across the middle of the tower: first at it from far away, then over it, then out to the side where the robot stands
    const E = this.end, out = atan2(E.to.z - E.at.z, E.to.x - E.at.x), from = f.a + PI, turn = wrap(out - from), Y = me.floor * FH, many = tower.floors - me.floor, a = 1.45 + 0.6 * abs(turn) / PI, b = a + clamp(0.42 + many * 0.075, 0.5, 1.7), end = b + 0.62, over = 0.72 * a; this.long = end
    this.way = line([[0, from], [0.2, from], [a, from + turn], [end, from + turn]]); this.far = line([[0, -f.r], [0.14, -f.r + 0.4], [over, -9.5], [a, 1.9], [b, 2.05], [end, 3]]); this.high = line([[0, H + f.y], [0.14, H + f.y + 0.05], [over, H + 9.5], [a, H + 2.4], [b, Y + 2.7], [end, E.at.y]])
    this.tilt = line([[0, f.up], [0.14, f.up], [over, -0.62], [a, -1.08], [mix(a, b, 0.55), -0.95], [b, -0.32], [end, -0.05]]); this.side = line([[0, f.side], [0.2, f.side], [over, 0], [end, 0]]); this.lens = line([[0, f.fov], [0.2, f.fov], [a, 62], [mix(a, b, 0.5), 74], [end, E.fov]]); this.last = [b - 0.12, end]; this.over = over; this.bows = this.weave(Y, H, from + turn)
  }
  // the bridges to the lift cross the open middle, one on each floor: the eye goes round them
  weave(Y, H, a) { const l = [[Y + 1.4, 0]]; for (let f = Math.floor(Y / FH) + 1; f * FH < H - 0.5; f++) { const o = wrap(a - bridgeAngle(f)), free = 0.78; l.push([f * FH - 0.1, abs(o) < free ? (o < 0 ? -1 : 1) * (free - abs(o)) : 0]) } l.push([max(H + 0.6, Y + 1.8) /* on the roof there is no bridge above one */, 0]); return line(l.filter((q, i) => !i || q[0] > l[i - 1][0] + 0.2)) }
  get done() { return this.t >= this.long }
  // whoever presses something is there in a moment
  hurry() { this.pace = 5 }
  step(dt) {
    const { view, me, s } = this.game, r = me.robot; this.t = min(this.long, this.t + dt * this.pace); const { t } = this, way = this.way(t), far = this.far(t), y = this.high(t), tilt = this.tilt(t), look = way + this.side(t), a = way + (far > 0 ? this.bows(y) * smooth(clamp(far / 1.6, 0, 1)) : 0), k = smooth(clamp((t - this.last[0]) / (this.last[1] - this.last[0]), 0, 1)), l = 6
    view.seenAt.set(cos(a) * far, y, sin(a) * far); view.seenTo.set(cos(look) * cos(tilt), sin(tilt), sin(look) * cos(tilt)).multiplyScalar(l).add(view.seenAt); view.seenAt.lerp(this.end.at, k); view.seenTo.lerp(this.end.to, k); view.seenFov = this.lens(t); view.roll = 0.16 * sin(PI * clamp((t - 0.2) / (this.last[0] - 0.2), 0, 1)) * clamp(wrap(this.way(t + 0.1) - this.way(t - 0.1)) * 3, -1, 1); view.put()
    s.tower.quick = t > 0.4 && t < this.last[0] /* the eye falls through all floors: no floor mirrors, few new shadows */; this.game.evening(LATE * (1 - smooth(clamp((t - 0.25) / (this.over - 0.15), 0, 1)))); if (!this.seen) { this.seen = true; r.feel('wonder', 9); me.busy = 9 } r.lookAt(view.seenAt); const pic = s.picture; pic.focus.value = max(2, hypot(view.seenAt.x - me.pos.x, view.seenAt.y - me.pos.y - 1, view.seenAt.z - me.pos.z)); pic.blur.value = 0.045 * k; if (!this.blew && t > 0.5) { this.blew = true; s.noise?.fly() }
  }
}
