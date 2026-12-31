// SPDX-License-Identifier: Apache-2.0
// The camera of the house. Three ways to look, one long move between them:
//   house   far away with a very long lens: every floor and everybody on it. Many floors: the picture slides up and down like a page
//   floor   one floor from the front right, the floors above it raised like a lid. `in` (0 to 1): how near to one's own robot. `more`: nearer still, to
//           read what is written on a small sign (from 0 to `reach`; a phone begins farther away, so it can come nearer by more)
//   shot    from wherever somebody says: { to, a, b, r, lens, wide, clear }, for the mirror. A window with less room for it (narrow, or half under
//           a panel) has a wider lens, not another place. What is nearer than `clear` metres before the middle does not stand in the way
//   film    the same, new in every picture (`reel`): the flight
// It never goes so low or so far round that one looks out of the open sides.
import * as T from 'three/webgpu'
import { ask } from '../engine/load.js'
import { RISE, X0, X1, Z0, Z1 } from './plan.js'
const { sin, cos, tan, PI, exp, log, abs, max, min, atan, atan2, asin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a, b) => min(b, max(a, x)), mix = (a, b, k) => a + (b - a) * k, smooth = t => t * t * (3 - 2 * t)
export const LID = 14, FLOORS_SEEN = 12 /* so many floors and the garden on top of them are in one picture; a higher house slides */
// What lies over the picture of the whole house, in points of the page: the round buttons below it, the chips in the upper corners (left and right: how
// far they reach into the picture), and the name of the office beside it (`.nameplate`). The house stands where it is free of them.
const BARE = ask.has('bare'), CHIPS = { left: 320, right: 235, high: 84 }, PLATE = w => max(w * 0.044, 22) + min(w * 0.27, 460) + 10
// how one looks at one floor: from there to there, with a lens of so many degrees; and how at one's own robot
const FROM = V(9.87, 20.493, 23.94), TO = V(3.387, 1.025, 0.376), LENS = 26.47, SIGN = 6 /* metres to a sign that one reads */, D = FROM.clone().sub(TO), FAR = D.length() * 1.075, LOWER = 0.75 /* the round buttons stand before the front edge: the room goes up a little */, TURN = atan2(D.x, D.z), TILT = asin(D.y / D.length()), NEAR = { a: 0.36, b: 0.45, r: 7.6, lens: 34 }
const HOUSE = { a: 0.27, b: 0.24, lens: 9, wide: 35, left: 16.8, right: 15 /* metres from the middle to its edges, as one sees it */ }, half = lens => tan(lens * PI / 360), span = q => 2 * q.r * half(q.lens)
// from one view to another: the size of things in the picture goes evenly from the one to the other, whatever the lens does
export const between = (f, g, k) => { const w = exp(mix(log(span(f)), log(span(g)), k)), lens = exp(mix(log(f.lens), log(g.lens), k)); return { to: f.to.clone().lerp(g.to, k), a: mix(f.a, g.a, k), b: mix(f.b, g.b, k), lens, r: w / 2 / half(lens) } }
const house_ = eye => eye.house.n
export class Eye {
  constructor(s, house) { Object.assign(this, { s, house, mode: 'house', floor: 0, level: 0, levelTo: 0, a: HOUSE.a, b: HOUSE.b, zoom: 1, zoomTo: 1, turn: 0, tilt: 0, in: 0, inTo: 0, more: 0, moreTo: 0, wide: 0, wideTo: 0 /* from farther away than for a walk, and from higher up: somebody drives (cars.js) */, now: null, k: 1, up: 0, mid: 0, fast: { up: 0, mid: 0 }, lo: 0, hi: 0, span: [0, 0], ends: [0, 0], fine: 60, busy: false, shot: null, part: { w: 1, h: 1 }, partTo: { w: 1, h: 1 }, cardTo: [0, 0], cardVia: [0, 0], card: [0, 0] /* how far a card reaches into the picture of the whole house, from the left and from below (points); and how much of that is more than name and buttons take */, pan: [0, 0], panTo: [0, 0] }); this.at = V(); this.eyes = Object.create(s.camera, { position: { value: V() } }) }
  get aspect() { return innerWidth * this.part.w / max(1, innerHeight * this.part.h) }
  /** Is the window too narrow for a whole room? Then one is nearer and moves the picture with a finger. */
  get narrow() { return this.aspect < 1.05 }
  /** An open panel covers a part of the window: this is what is free (points of the page). */
  fit(box) { this.partTo = { w: clamp(box.w / innerWidth, 0.3, 1), h: clamp(box.h / innerHeight, 0.3, 1) } }
  /** How near one stands when one comes to a floor: on a narrow window the whole room would be too small. */
  get start() { return this.tall * 0.62 }
  /** 1 on a phone held upright: one looks more from above, so that the floor fills the picture. */
  get tall() { return clamp((1.05 - this.aspect) / 0.6, 0, 1) }
  /** How much larger things may still become when one is as near as a walk needs it (a logarithm: a pinch follows the fingers). */
  get reach() { return log(max(1, NEAR.r * max(1, 1.25 / this.aspect) / this.part.h / SIGN)) }
  /** Is the house higher than the picture? Then it slides. */
  get slides() { return this.house.n * RISE + 9.5 > this.most + 0.5 }
  get most() { return FLOORS_SEEN * RISE + 9.5 }
  /** The part of the window that no panel covers, and how much of it the bars take when one looks at the whole house; with a card on it a little more. */
  get free() { const q = this.bars; q.left += this.card[0]; q.foot += this.card[1]; return q }
  get bars() {
    const w = innerWidth * this.part.w, h = innerHeight * this.part.h, phone = innerWidth < 700 || innerHeight < 520, tv = document.body.classList.contains('tv') /* (there the name of the office hangs above, in the middle) */; if (BARE) return { w, h, left: 0, top: 0, foot: 0 }
    const top = tv ? 100 : phone && innerHeight > innerWidth ? 152 : 0, foot = tv ? max(h * 0.09, 70) : phone ? top ? 164 : 66 : max(h * 0.12, innerWidth < 1000 ? 140 : 84), k = min(1, h / 2 / (top + foot)) /* (a panel leaves little of a phone) */; return { w, h, left: phone || tv ? 0 : PLATE(innerWidth) * smooth(clamp(this.part.w * 8 - 7, 0, 1)), top: top * k, foot: foot * k }
  }
  // everything one needs for a picture, as numbers, so that one can go from any to any other
  view(mode = this.mode) {
    const { house, aspect } = this
    if (mode === 'house') {
      const { w, h: high, left, top, foot } = this.free, whole = min(house.n * RISE + 9.5, this.most) * cos(this.b) + 17 * sin(this.b), size = top => min((high - top - foot) / whole, min(w / HOUSE.wide, (w - left - 44) / (HOUSE.left + HOUSE.right))) // points for each metre
      // (a window that is not much wider than high: the house goes to the right, away from the name, and down, away from the chips)
      const gone = (this.s.view.aside?.[0] ?? 0) * w /* (while it opens the office's name has moved it already) */, past = p => max(0, left + HOUSE.left * p - w / 2 + gone), over = p => max(CHIPS.left - w / 2 - past(p) + 10 * p, w / 2 + past(p) + HOUSE.right * p - w + CHIPS.right), p0 = size(top), head = BARE || top ? top : CHIPS.high * clamp(over(p0) / 60, 0, 1), p = size(head), aside = past(p) / p, one = p * this.zoom, h = (high / one - 17 * sin(this.b)) / cos(this.b) / 2
      const y0 = -2.5 - foot / high * h * 2, y1 = house.n * RISE + 7 + head / high * h * 2, y = h * 2 >= y1 - y0 ? (y0 + y1) / 2 : clamp(this.level * RISE + 2.4, y0 + h, y1 - h); this.span = [y - h, y + h]; this.ends = [y0, y1]; return { to: V(2.2 - aside * cos(this.a), y, 1 + aside * sin(this.a)), a: this.a, b: this.b, r: high / one / 2 / half(HOUSE.lens) / this.part.h, lens: HOUSE.lens }
    }
    if (mode === 'film') return this.reel ?? { to: V(2, house.n * RISE + 2, 1), a: 0.4, b: 0.2, r: 20, lens: 30 }
    if (mode === 'shot' && this.shot) { const q = this.shot; return { to: q.to.clone(), a: q.a, b: q.b, r: q.r, lens: atan(half(q.lens ?? 30) * max(1, (q.wide ?? 1) / aspect) / this.part.h) * 360 / PI } }
    const y = this.floor * RISE, roof = this.floor >= house.n, [px, pz] = this.pan, F = { to: roof ? V(clamp(1.9 + px, X0, X1), y + 1.9, clamp(0.9 + pz, Z0, Z1)) : V(clamp(TO.x + px, X0, X1), TO.y + y, clamp(TO.z + LOWER + pz, Z0, Z1)), a: TURN + this.turn, b: clamp(TILT + this.tall * 0.22 + this.tilt, 0.4, 1.2), r: FAR * (roof ? 1.2 : 1) * max(1, 16 / 9 / aspect * 0.86) / this.part.h, lens: LENS }; if (this.in < 1e-3) return F
    const p = this.who?.() ?? V(2, y, 4), one = exp(-this.more), c = 1 - one, to = V(clamp(p.x + px, X0 + 2.2 - 2 * c, X1 - 1.8 + 2 * c), clamp(p.y, y, y + 1) + 0.95 /* (one's robot may still be in the lift: the eye is here already) */, clamp(p.z - 0.2 - this.tall * 1.7 * one + pz, Z0 + 2.2 - 8 * c /* (a sign high on the wall: one looks at it as through the wall) */, Z1 - 1.2 - this.tall * 1.9 * one)), N = { to, a: NEAR.a + this.turn, b: clamp(NEAR.b + this.tall * 0.3 * one + this.wide * 0.22 * one + this.tilt, 0.16, 1.2), r: NEAR.r * (1 + this.wide * (1 - 0.45 * this.tall)) * max(1, 1.25 / aspect) / this.part.h * one, lens: NEAR.lens }, v = between(F, N, smooth(this.in))
    // not through the wall with the windows
    const l = v.r * cos(v.b), least = asin(clamp((X0 + 0.6 - v.to.x) / l, -1, 1)); v.a = max(v.a, least); return v
  }
  // a shot: what is nearer than this does not stand in the way. (But the boards at the lower edge of the picture stay)
  /** Is this place before that edge? Then whatever stands there is not in the picture at all, or one would see a piece of it. */
  before({ x, y, z }, room = 0.6) { if (!(this.cut > 1)) return false; const { position: p, matrixWorld: { elements: e } } = this.s.camera; return (p.x - x) * e[8] + (p.y - y) * e[9] + (p.z - z) * e[10] < this.cut + room }
  clears({ to, b, r, lens }) { if (this.mode !== 'shot' || this.k < 0.6 || !this.shot?.clear) return 0; const d = atan(half(lens) * this.part.h); return min(r - this.shot.clear, (r * sin(b) + to.y - this.floor * RISE) * cos(d) / sin(b + d) - 0.08) }
  /** Another way to look; the move takes a moment. */
  go(mode, { floor = this.floor, now = false, long = null, shot = null, near = this.start } = {}) {
    const old = this.floor, was = this.mode; if (was === mode && mode === 'house' && !now) { this.levelTo = clamp(floor, 0, this.house.n); return } this.from = this.now ?? this.view(was); this.more = this.moreTo = 0; if (shot) this.shot = shot
    if (mode === 'floor') { this.floor = clamp(floor, 0, this.house.n); this.level = this.levelTo = this.floor; this.pan0(); if (was === 'house') { this.turn = this.tilt = 0; this.pan = [0, 0]; this.in = this.inTo = near } } else if (mode === 'house') { this.level = this.levelTo = clamp(floor, 0, this.house.n); this.zoom = this.zoomTo = 1; this.a = HOUSE.a; this.b = HOUSE.b } else if (shot?.floor !== undefined) this.floor = shot.floor; else if (mode === 'film') { this.floor = house_(this); this.level = this.levelTo = this.floor }
    this.mode = mode; if (now) { this.k = 1; this.now = null } else { this.k = 0; this.long = long ?? (was === mode ? 0.8 : 1.3) }
    // the lid: from floor to floor what lies between the two comes down, or goes up
    const f = this.floor; if (mode !== 'house' && f !== old) { if (this.up < 0.01) { this.lo = this.hi = f; this.mid = 0 } else if (f > old) { if (this.lo === this.hi) this.mid = this.up; this.lo = min(this.lo, old); this.hi = f } else { if (this.lo === this.hi) this.mid = 0; this.hi = max(this.hi, old); this.lo = f } } if (now) { this.lo = this.hi = f; this.fast.mid = this.fast.up = 0; this.mid = this.up = mode === 'house' || mode === 'film' ? 0 : LID }
  }
  // ---- what the hand does with it
  /** Turn by the way the pointer went (parts of the window). */
  swing(dx, dy) {
    if (this.mode === 'house') { this.a = clamp(this.a - dx * 0.9, 0.02, 1.2); if (!this.slides) this.b = clamp(this.b - dy * 0.5, 0.08, 0.6); return } if (this.mode !== 'floor') return
    const k = this.in; this.turn = clamp(this.turn - dx * mix(0.55, 1.1, k), mix(-0.27, -0.66, k), mix(0.52, 1.0, k)); this.tilt = clamp(this.tilt - dy * mix(0.35, 0.6, k), mix(-0.25, -0.29, k), mix(0.42, 0.6, k))
  }
  /** Move the picture of a floor with a finger (parts of the window), and back to one's own robot. */
  push(dx, dy) { const a = this.now?.a ?? TURN, b = this.now?.b ?? TILT, x = dx / 2 * innerWidth / this.fine, z = dy / 2 * innerHeight / this.fine / max(0.35, sin(b)); this.panTo = [clamp(this.panTo[0] + cos(a) * x + sin(a) * z, -13, 13), clamp(this.panTo[1] - sin(a) * x + cos(a) * z, -9, 9)] }
  pan0() { this.panTo = [0, 0] }
  /** Slide the picture of a high house by so many metres. */
  slide(m) { const [a, b] = this.span, [y0, y1] = this.ends, h = (b - a) / 2, lo = (y0 + h - 2.4) / RISE, hi = (y1 - h - 2.4) / RISE; this.levelTo = clamp(this.levelTo + m / RISE, min(lo, hi), max(lo, hi)) }
  /** Nearer or farther by so many steps. Gives back 'out' when one goes on from a floor to the whole house. */
  closer(n) { if (this.mode === 'house') { this.zoomTo = clamp(this.zoomTo * exp(n * 0.16), 1, 2.4); return null } if (this.mode !== 'floor') return null; if (n < 0 && this.inTo <= 0.001) return 'out'; if (n > 0 ? this.inTo > 0.999 : this.moreTo) this.moreTo = clamp(this.moreTo + n * 0.16, 0, this.reach); else this.inTo = clamp(this.inTo + n * 0.16, 0, 1); return null }
  // ----
  update(dt) {
    const { s, house } = this, follow = (x, to, how) => abs(to - x) < 1e-4 ? to : x + (to - x) * (1 - exp(-dt * how)) /* (a thousandth is a whole point at the edge of the picture: one would see the last step) */; this.level = follow(this.level, this.levelTo, 9); this.zoom = follow(this.zoom, this.zoomTo, 9); this.in = follow(this.in, this.inTo, 7); this.more = follow(this.more, this.moreTo, 9); this.wide = follow(this.wide, this.wideTo, 4); const { left, foot } = this.bars; this.cardVia = [left, foot].map((x, k) => follow(this.cardVia[k], max(0, this.cardTo[k] - x), 5)); this.card = this.cardVia.map((x, k) => follow(this.card[k], x, 5)) /* (two steps: it starts softly, too) */; for (const k of [0, 1]) this.pan[k] = follow(this.pan[k], this.panTo[k], this.panTo[0] || this.panTo[1] ? 16 : 3.5); this.part = { w: follow(this.part.w, this.partTo.w, 6), h: follow(this.part.h, this.partTo.h, 6) }; if (this.mode === 'floor') { const k = this.in; this.turn = follow(this.turn, clamp(this.turn, mix(-0.27, -0.66, k), mix(0.52, 1.0, k)), 8); this.tilt = follow(this.tilt, clamp(this.tilt, mix(-0.25, -0.29, k), mix(0.42, 0.6, k)), 8) }
    let v = this.view(); if (this.k < 1) { this.k = min(1, this.k + dt / this.long); const e = this.k * this.k * this.k * (this.k * (6 * this.k - 15) + 10); v = between(this.from, v, e) } this.now = v
    // the floors above are heavy: they start softly and come to rest softly
    const up = this.mode === 'house' || this.mode === 'film' ? 0 : LID, near = (key, to) => { const { fast } = this, d = this[key] - to, v = (fast[key] + 9 * d) * dt, e = exp(-9 * dt); if (abs(d) < 0.01 && abs(fast[key]) < 0.2) { fast[key] = 0; return this[key] = to } fast[key] = (fast[key] - 9 * v) * e; return this[key] = to + (d + v) * e }; near('up', up); if (this.lo !== this.hi) { const to = this.floor === this.hi ? 0 : this.up; if (near('mid', to) === to) this.lo = this.hi = this.floor } if (this.up) house.lid(this); else { this.lo = this.hi = this.floor; house.lid() }
    const { view, camera } = s, { a, b, r, to, lens } = v; view.to.copy(to); view.at.set(to.x + sin(a) * cos(b) * r, to.y + sin(b) * r, to.z + cos(a) * cos(b) * r); view.fov = lens; view.seenAt.copy(view.at); view.seenTo.copy(view.to); view.seenFov = lens; const n = max(0.1, r * 0.03 /* the depth of the picture is told in steps, and they are the finer the farther away it begins: so two things a third of a millimetre apart do not flicker */, r - 95, this.cut = follow(this.cut ?? 0, this.clears(v), 9)), f = v.deep ?? r + 400; view.roll = v.roll ?? 0; if (abs(n - camera.near) > n * 0.02 || abs(f - camera.far) > 1 || abs(camera.fov - lens) > 1e-3) { camera.near = n; camera.far = f; camera.fov = lens; camera.updateProjectionMatrix() } view.over(dt); view.put()
    // points of the screen for each metre, where one looks
    this.fine = innerHeight / (2 * r * half(lens)); this.at.copy(to)
    // the same picture as if one stood in it with the lens of the Tower: whoever measures how far away something is gets the right answer from here
    this.eyes.position.copy(to).addScaledVector(V().copy(camera.position).sub(to).normalize(), r * half(lens) / 0.52); this.busy = this.k < 1 || this.up !== up || this.lo !== this.hi
  }
}
