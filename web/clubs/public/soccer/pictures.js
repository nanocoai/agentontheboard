// SPDX-License-Identifier: Apache-2.0
// The cameras of the club's match, and which of them is on the air at a second: high over the home stand while the ball is in play, close to
// whoever scored, behind the net for the goal once more, with the wave of the crowd at half time, before the winners at the end. Worked out once, so
// a second looks the same for everybody and at any speed. A place is told as in story.js: [s, w] on the grass and h over it.
import * as T from 'three/webgpu'
import { R } from '../play/soccer.js'
import { facing } from './look.js'
import { BACK, LONG, TURN, clamp, ease, lerp } from './story.js'
import { ALONG, BEHIND, OVER } from './tele.js'
const { abs, cos, exp, floor, max, min, sign, sin, sqrt } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), E = V(), F = V(), G = V(), U = V(), TICK = 0.1, MID = LONG / 2
const place = (out, s, w, h) => { const a = s / R; return out.set(sin(a) * (R - h), -cos(a) * (R - h), w) }, upAt = (out, s) => out.set(-sin(s / R), cos(s / R), 0)
export class Pictures {
  constructor(plan, look) { this.plan = plan; this.look = look; const h = plan.events.find(e => e.type === 'half'); this.half = h && { t: h.t + TURN, s: this.around(h.t) }; this.path(); this.lists = [this.lively(), this.quiet()] }
  // with less motion there are fewer pictures. They stand still, and the great one goes along the ring as little and as slowly as it can
  get calm() { return !!this.look.calm?.matches } get list() { return this.lists[+this.calm] }
  lively() {
    const { from, events, end, story } = this.plan, list = [], cut = (t, kind, more = {}) => list.push({ t, kind, ...more }); let n = 0; cut(from, 'come', { T: 1 }); cut(from + 3.1, 'come', { T: 0 }); cut(from + 6.4, 'row'); cut(-3.1, 'main'); for (const e of events) {
      if (e.type === 'goal') { cut(e.t + 1.05, 'scorer', { e }); cut(e.t + BACK, 'again', { e, ...SLOW(e), how: AGAIN[(n + story.L.length) % AGAIN.length], wipe: e.T }); cut(this.on(e), 'main', { wipe: e.T }); n++ }
      if (e.type === 'half') { cut(e.t + TURN, 'wave'); cut(e.t + 6.3, 'main') }
    } cut(end + 1.5, 'won'); return list.sort((a, b) => a.t - b.t)
  }
  // hold: the picture is that of this second as long as it lasts. wipe: between two of them it is dark for a moment
  quiet() {
    const { from, events, end } = this.plan, list = [], cut = (t, kind, more = {}) => list.push({ t, kind, wipe: 0, ...more }); cut(from, 'row', { hold: from + 5 }); cut(-3.1, 'over'); for (const e of events) {
      if (e.type === 'goal') { cut(e.t + BACK, 'again', { e, ...SLOW(e), how: 'net', hold: e.t - 0.45 }); cut(this.on(e), 'over') } if (e.type === 'half') cut(e.t + TURN, 'over')
    } cut(end + 1.5, 'won', { hold: end + 1.5 + Math.PI / 0.22 }); return list.sort((a, b) => a.t - b.t)
  }
  // a goal has been seen twice, and the match goes on
  on(e) { return (this.plan.story.L.find(m => m.t > e.t + 1)?.t ?? e.t + 6) - 0.3 }
  // Where the ball is, seen calmly: the mean of what it did a moment ago and what it will do. Nothing is mixed over a cut
  path() {
    const { plan } = this, { from, to, story } = plan, n = this.n = floor((to - from) / TICK) + 2, raw = [[], []], gone = this.gone = new Uint8Array(n), P = this.track = [0, 1].map(() => new Float32Array(n)), part = new Uint16Array(n), breaks = [...story.cuts.map(c => c.t), ...plan.phases.filter(p => p.kind === 'play').map(p => p.t - 1.8)].sort((a, b) => a - b); let last = [MID, 0], q = 0; const b = { s: 0, w: 0, h: 0 }
    for (let k = 0; k < n; k++) { const t = from + k * TICK; while (breaks[q] <= t) q++; part[k] = q; plan.ball(t, b); if (b.on && b.how !== 'drop') last = [b.s, b.w]; else if (b.how === 'drop' || t < 0) last = [MID, 0]; if (!b.on) gone[k] = 1; raw[0].push(last[0]); raw[1].push(last[1]) }
    for (let k = 0; k < n; k++) { let sum = 0, s = 0, w = 0; for (let j = max(0, k - 11); j < min(n, k + 18); j++) { if (part[j] !== part[k]) continue; const g = exp(-(((j - k - 3) / 7.5) ** 2)); sum += g; s += raw[0][j] * g; w += raw[1][j] * g } P[0][k] = s / sum; P[1][k] = w / sum }
  }
  // The same for a camera that stays where it is as long as the ball is well in its picture. How far the ball may be from where it looks: near
  // the home stand the picture is narrow; upright it sees far ahead and little behind; a goal and a kick-off are to be near the middle. As
  // long as there is no ball (gone) it may be anywhere. Worked out only when somebody asks for it
  rests() {
    const { n, gone, track: [S, W], plan: { from, events }, lists: [, list] } = this, part = this.part = new Uint16Array(n), dear = new Uint8Array(n), mark = (a, b) => { for (let k = max(0, floor((a - from) / TICK)); k < min(n, (b - from) / TICK); k++) dear[k] = 1 }
    for (let k = 0, q = 0; k < n; k++) { while (list[q + 1]?.t <= from + k * TICK) q++; part[k] = q } for (const e of events) if (e.type === 'goal') mark(e.t - 0.6, e.t + BACK); for (const e of this.plan.phases) if (e.kind === 'play') mark(e.t - 1.8, e.t + 0.5)
    const far = (fn, least) => W.map((w, k) => gone[k] ? LONG : dear[k] ? min(least, fn(w)) : fn(w)), side = far(w => clamp(11 - w * 0.68, 4.3, 11), 5), across = far(() => 1.9, 1.5); return { wide: [still(S, part, side, side), W], tall: [still(S, part, far(() => 10, 6), far(() => 3, 2)), still(W, part, across, across)] }
  }
  rest(t) { const lazy = this.lazy ??= this.rests(), { from } = this.plan, { part } = this, x = clamp((t - from) / TICK, 0, this.n - 1.001), k = floor(x), cut = part[k + 1] !== part[k] ? this.lists[1][part[k + 1]].t : null; return (this.tall ? lazy.tall : lazy.wide).map(l => cut === null ? lerp(l[k], l[k + 1], x - k) : t < cut ? l[k] : l[k + 1]) }
  ball(t) { const { from } = this.plan, x = clamp((t - from) / TICK, 0, this.n - 1.001), k = floor(x), u = x - k; return this.track.map(l => abs(l[k + 1] - l[k]) > 3 ? l[k] : lerp(l[k], l[k + 1], u)) }
  // what is on the air at the second t of the match: { shot, show: the second that one sees, again: it is shown once more, rate }
  at(t) { const { list } = this; let k = list.length - 1; while (k > 0 && list[k].t > t) k--; const shot = list[k], again = shot.kind === 'again'; return { shot, next: list[k + 1] ?? null, show: again ? shot.a + (t - shot.t) * shot.rate : t, again, rate: again ? shot.rate : 1 } }
  // from far away the ball is drawn a little larger
  big(seen) { return seen.shot.kind === 'main' || seen.shot.kind === 'over' ? 1.35 : 1 }
  // ---- the cameras. Each answers [from where, to where, how much one sees: across and up, as tangents], places as [s, w, h]
  // Two places to look at: both are in the picture, one as far from its middle as the other
  pose(t, seen, out) { const { hold } = seen.shot; if (hold !== undefined) { t = hold; seen = { ...seen, show: hold } } const [eye, to, x, y] = this[seen.shot.kind](t, seen.shot, seen); place(E, ...eye); if (Array.isArray(to[0])) { place(F, ...to[0]).sub(E).normalize(); F.add(place(G, ...to[1]).sub(E).normalize()).add(E) } else place(F, ...to); return facing(out, E, F, upAt(U, eye[0]), this.look.fit(x, y)) }
  get tall() { return this.look.aspect < 0.85 }
  // the great one: over the home stand, goes round the ring with the ball. On an upright picture it looks along the ring instead: there the pitch climbs up through the whole picture
  main(t) {
    const [s, w] = this.ball(t), goal = ease(1 - min(s, LONG - s) / 13); if (this.tall) return [[s - 13.5, w * 0.4, 5.6], [s + 0.8, w * 0.85, 0.4], 0.36 - 0.04 * goal, 0.5]
    const c = lerp(s, MID, 0.08); return [[c, 15.6, 7.2], [lerp(s, c, 0.2), w * 0.75 - 2.2, 0.8], 0.66 - 0.12 * goal, 0.37 - 0.06 * goal]
  }
  // the same for less motion (tele.js): it sees the grass from line to line and always looks the same way
  over(t) { const [s, w] = this.rest(t), at = ({ eye: [a, b, h], to: [c, d, g], see }, k) => [[s + a, b + w * ALONG[0] * k, h], [s + c, d + w * ALONG[1] * k, g], ...see]; return this.tall ? at(BEHIND, 1) : at(OVER, 0) }
  // a team comes in: low on the grass, and they fly over the boards and over the eye
  come(t, { t: t0, T }) { const S = T ? -1 : 1, u = (t - t0) / 3.1; return [[MID - 2.6 + 0.9 * u, S * lerp(3.4, 2.2, ease(u)), lerp(0.75, 1.15, u)], [MID + 0.25, S * lerp(13.2, 10.5, ease(u)), lerp(2.7, 1.7, ease(u))], 0.72, 0.46] }
  // both teams in one line, before the home stand
  row(t, { t: t0, hold }) { if (hold !== undefined) return this.beside(); const u = ease((t - t0) / 5); return [[MID + lerp(-2.6, 1.4, u), lerp(9.9, 9, u), lerp(2.5, 1.6, u)], [MID + lerp(-0.6, 0.2, u), 0.4, 1.0], this.tall ? 0.44 : 0.8, 0.4] }
  // the one that stands is beside them, because the home team comes out of the gate and over the boards right before the row. It sees both ends of
  // it, however many they are; on an upright picture it looks along the row
  beside() {
    const { story } = this.plan, [r, l] = [1, 0].map(T => [...story.line(T, story.n[T] - 1), 1]), eye = this.tall ? [r[0] + 3.4, max(6, r[0] - MID + 0.5), 2] : [r[0] - 0.4, 8.8, 2.2], c = place(F, ...r).sub(place(E, ...eye)).normalize().dot(place(G, ...l).sub(E).normalize()); return [eye, [r, l], sqrt((1 - c) / (1 + c)) + 0.09, this.tall ? 0.3 : 0.38]
  }
  man(i, t) { return this.plan.body(i, t, this.one ??= {}) }
  scorer(t, { e, t: t0 }) { const m = this.man(e.who, min(t, e.t + BACK - 0.02)), S = e.T ? -1 : 1, u = ease((t - t0) / 2), d = e.dir; return [[m.s + d * lerp(5.6, 4.1, u), m.w - S * lerp(3, 2.5, u), lerp(1.6, 1.1, u)], [m.s - d * 0.3, m.w + S * 0.25, 1.05], 0.52, 0.37] }
  // once more, slowly: behind the net, low beside the post, or over the shoulder of whoever shoots
  again(t, { e, how, a }, { show }) {
    const b = this.plan.ball(min(show, e.t + 0.1), this.b ??= {}), { dir, at: [s, w] } = e, side = sign(w) || 1, u = ease((show - a) / 1.5); if (how === 'net') return [[s + dir * lerp(4.6, 3.7, u), w * 0.4 + side * 1.3, 1.15], [lerp(s, b.s, 0.4), lerp(w, b.w, 0.6), lerp(0.9, b.h, 0.6)], 0.62, 0.42]
    if (how === 'post') return [[s - dir * lerp(3.4, 2.4, u), side * 6.4, 0.8], [lerp(s, b.s, 0.86), lerp(w, b.w, 0.86), lerp(0.8, b.h, 0.6)], 0.62, 0.42]
    const m = this.man(e.who, min(show, e.t - 0.3)); return [[m.s - dir * lerp(5.4, 4.6, u), m.w + side * 1.2, 2.1], [[m.s, m.w, 0.75], [s, w * 0.4, 1.6]], 0.6, 0.46]
  }
  // half time: a wave of arms runs once round the ring, and the camera flies with it. front: how far the wave has come, null: there is none
  around(t) { const b = this.plan.ball(t, {}); return b.on ? b.s : MID }
  front(t) { const { half } = this; return half && t > half.t && t < half.t + 9 ? half.s + 5 + (t - half.t) * 10 : null }
  wave(t, { t: t0 }) { const u = ease((t - t0) / 4.8), f = this.front(max(t, t0 + 0.01)); if (this.tall) return [[f - 6.5, 7, lerp(2.2, 3.4, u)], [f + 0.6, 13.6, 2.7], 0.4, 0.6]; return [[f - lerp(5.2, 7.4, u), lerp(8.4, 5.6, u), lerp(1.7, 3.6, u)], [f + 0.6, 13.8, lerp(2.4, 2.7, u)], 0.74, 0.42] }
  // the winners in their row, the best one in the middle
  won(t) { const { at: [s, w], F } = this.plan.story.won, age = t - this.plan.end - 1.5, k = ease(age / 5), sway = sin(age * 0.22) * 2.2; return [[s + sway, w + F * lerp(8.2, this.tall ? 4.6 : 5.6, k), lerp(2.6, 1.25, k)], [s + sway * 0.25, w - F * 0.3, lerp(0.8, 1.08, k)], this.tall ? 0.36 : 0.72, 0.36] }
}
const AGAIN = ['net', 'back', 'post'], SLOW = e => ({ a: e.t - 1.15, rate: 0.68 })
// The shortest way that never stays behind the ball by more than `back` or is before it by more than `on`: a string drawn tight in a crooked tube. It stands where it can, and
// where it has to go it goes slowly, because it has begun early. Worked out on every fourth tick; nothing is mixed over a cut
function still(l, part, back, on) {
  const n = l.length, out = new Float32Array(n), mean = new Float32Array(n); for (let a = 0, b; a < n; a = b) {
    b = a + 1; while (b < n && part[b] === part[a]) b++; const m = floor((b - 1 - a) / 4) + 1, x = Float64Array.from({ length: m }, (_, i) => l[a + i * 4]), y = x.slice(); for (let r = 0; r < 700; r++) for (let i = 0; i < m; i++) { const w = m < 2 ? y[i] : i === 0 ? y[1] : i === m - 1 ? y[m - 2] : (y[i - 1] + y[i + 1]) / 2; y[i] = clamp(y[i] + (w - y[i]) * 1.7, x[i] - back[a + i * 4], x[i] + on[a + i * 4]) }
    for (let k = a; k < b; k++) { const q = min((k - a) / 4, m - 1), i = min(floor(q), max(0, m - 2)); mean[k] = m < 2 ? y[0] : lerp(y[i], y[i + 1], q - i) } for (let k = a; k < b; k++) { let sum = 0, v = 0; for (let j = max(a, k - 14); j <= min(b - 1, k + 14); j++) { const g = exp(-(((j - k) / 7) ** 2)); sum += g; v += mean[j] * g } out[k] = v / sum }
  } return out
}
