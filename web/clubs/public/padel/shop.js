// SPDX-License-Identifier: Apache-2.0
// The shop, as one sees it. My robot wears what I look at, so it is there as a whole, from the hat to the shoes: under my name and the
// tank, over the bar, beside the panel. A move needs more room. How much, the move itself says, and the eye goes back for as long as it
// takes. The friends beside me stand a little aside (home.js).
import * as T from 'three/webgpu'
import { clamp } from '../play/padel.js'
import { BACK } from './acts.js'
const { PI, abs, atan, cos, exp, floor, hypot, log, max, min, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const AGAIN = 6 // so many seconds my robot looks to the front before it shows its back again
const FAR = 4.2 // nearer than this nothing of a body comes to the eye: there a robot has its true shape
const EYE = { wide: [-0.42, 0.15], tall: [0.06, 0.2] } // from where one looks at me: to the side, and from above (radians)
// How wide a body is, from below: [height, to its left, to its right, ahead and back]. The arms hang, and the racket in its left hand reaches far out; what is over the
// hands says the robot itself (width). In a move the arms go out and up, and in a jump head over heels all turns about the belly
const HANDS = [[0, 0.3, 0.3, 0.3], [0.25, 1.1, 0.78, 0.7], [1.1, 1.1, 0.78, 0.6]], MOVES = [[0, 0.5], [0.3, 1.1], [1.1, 1.1], [1.75, 0.85], [2.02, 0.6]].map(([y, r]) => [y, r, r, r]), OVER = [[-0.45, 0.85], [0.3, 1.25], [1.1, 1.25], [1.9, 0.85]].map(([y, r]) => [y, r, r, r])

// The parts of the window that belong to the page while the shop is open: in a wide one my name and the tank at the top, the bar with its
// round dial at the bottom (panels/home.css). They grow with the unit of the page (--u in panels/look.css). A phone keeps only my name
export function room(r, W, H) {
  const u = max(16, min(0.0085 * W + 4, 0.015 * H + 4, 28)), upright = H > W * 1.05 && W < 900, low = H < 520, bar = !upright && !low && r.w > 35.5 * u + 30, e = 0.6 * u, L = r.x + e, R = r.x + r.w - e
  return { top: r.y + (bar ? 0.1 * H : e), low: bar ? H - 11 * u : r.y + r.h - e, sides: y => upright ? [L, R] : low ? [y < 5.5 * u ? r.x + 13 * u : L, R] : [y < 6.7 * u ? r.x + 14.8 * u : L, y < 6.7 * u ? r.x + r.w - 21.2 * u : y < 10 * u ? r.x + r.w - 16.5 * u : R] }
}
// The largest picture of these points that is free of all that. l: each { x: to the right, y: up, z: towards the eye }, in metres, seen from
// the place it is about; far: how far away the eye is; [cx, cy]: where the middle of the picture lies in the window.
// → { f: points for a metre one metre away, a, b: how far the eye goes to the right and up }. The feet stand on the lower edge
export function fit(l, far, [cx, cy], { top, low, sides }) {
  const at = f => { let b = Infinity, lo = -Infinity, hi = Infinity; for (const p of l) b = min(b, p.y + (low - cy) * (far - p.z) / f); for (const p of l) { const k = (far - p.z) / f, y = cy - (p.y - b) / k; if (y < top - 0.01) return null; const [L, R] = sides(y); lo = max(lo, p.x - (R - cx) * k); hi = min(hi, p.x - (L - cx) * k) } return lo > hi ? null : { f, a: clamp(0, lo, hi), b } }
  let from = 40, to = 6000, best = at(from) ?? { f: from, a: 0, b: 0 }; for (let i = 0; i < 22; i++) { const f = (from + to) / 2, o = at(f); if (o) { best = o; from = f } else to = f } return best
}
// Where a move goes: the move itself is asked, every tenth of a second. x to the robot's left, y up, z ahead
export function trail(move) { const { t } = move, l = []; for (let s = 0; s <= move.long + 0.05; s += 0.1) { move.t = min(s, move.long); const { at: [x, y, z], pitch } = move.now(); l.push({ x, y, z, over: abs(pitch) > 0.3 }) } move.t = t; return l }

export class Shop {
  constructor(s) { Object.assign(this, { s, open: false, now: null, back: false, wait: 0, speed: [0, 0, 0, 0], about: undefined, body: null }); s.stands = { ...s.stands, shop: () => this.stand() } }
  // what I look at (place.try)
  show(id) { if (id === this.thing) return; this.thing = id; this.back = !!id && this.s.home.club?.thing(id)?.slot === 'back'; this.wait = 0.2 }
  // From the front one sees less than a fifth of a bag or a cape. So my robot shows its back as soon as the eye is there, and again after a while
  turn(real) {
    const { home: { me }, place } = this.s, on = this.open && this.back && !place.flight && me?.state === 'here' && !me.move; if (!on) { if (me?.doing === 'back') me.end(); return }
    if (me.doing !== 'back' && (this.wait -= real) <= 0) { this.wait = AGAIN; me.start('back') }
  }
  // over the hands: the robot's own corners and those of its hat, its wings, its bag, as they were made
  width(me) {
    const d = this.s.things.dressed.get(me.b), key = `${me.id}|${me.cast}|${d?.key}`; if (key === this.wide?.key) return this.wide; const k = me.b.group.scale.x, top = [], l = [...HANDS]; let high = 0
    for (const g of [me.b.model.g, d?.mesh?.geometry]) { const p = g?.attributes.position; for (let i = 0; i < (p?.count ?? 0); i += 2) { const y = p.getY(i) * k; if (y > high) high = y; if (y > 1.1) { const j = floor((y - 1.1) / 0.15); top[j] = max(top[j] ?? 0, hypot(p.getX(i), p.getZ(i)) * k) } } }
    top.forEach((r, j) => { for (const y of [1.1 + j * 0.15, min(high, 1.25 + j * 0.15)]) l.push([y * 1.04, r, r, r]) }); return this.wide = { key, l } // (it breathes: a little higher)
  }
  // the outline of all that has to be seen, round my place, in the directions of the eye
  points(yaw, down) {
    const { me } = this.s.home, move = me?.move ?? null, wide = me && !move ? this.width(me).l : HANDS, turn = me?.spot?.turn ?? 0, hops = this.back && !move, turns = hops ? [turn, turn + BACK.behind] : [turn], key = `${me?.id}|${yaw}|${turns}`; if (this.body && this.about === (move ?? wide) && this.key === key) return this.body; this.about = move ?? wide; this.key = key
    const l = []; for (const a of turns) for (const { x, y, z, over } of move ? trail(move) : [{ x: 0, y: 0, z: 0 }]) for (const [up, left, right, ahead] of move ? over ? OVER : MOVES : wide) for (let i = 0; i < 8; i++) { const w = i * PI / 4, high = hops && up > 1.1 /* in the hop, and wings beat then */, k = high ? 1.25 : 1, X = x + cos(w) * (i % 6 < 2 || i === 7 ? left : right) * k, Z = z + sin(w) * ahead * k; l.push([X * cos(a) + Z * sin(a), y + up + (high ? BACK.hop : 0), Z * cos(a) - X * sin(a)]) }
    // to the right, up and towards the eye
    const cy = cos(yaw), sy = sin(yaw), cd = cos(down), sd = sin(down); return this.body = l.map(([x, y, z]) => { const near = x * sy + z * cy; return { x: x * cy - z * sy, y: y * cd - near * sd, z: near * cd + y * sd } })
  }
  // where the eye should be: how far, how strong the lens is, how far to the right and up
  aim() { const { place } = this.s, W = innerWidth, H = innerHeight, r = place.free ?? { x: 0, y: 0, w: W, h: H }, [yaw, down] = EYE[place.narrow ? 'tall' : 'wide'], l = this.points(yaw, down), far = FAR + l.reduce((d, p) => max(d, p.z), 0), o = fit(l, far, [r.x + r.w / 2, r.y + r.h / 2], room(r, W, H)); return [log(far), log(o.f), o.a, o.b] }
  // once a frame. The shop opens and closes in many ways (a game or the journey begins): those beside me step aside, and come back.
  // While it is open the eye goes there like something with weight. With less motion it is there at once
  update(real) {
    const open = this.s.place.where === 'shop'; if (open !== this.open) { this.open = open; this.s.home.fresh = true; if (!open) this.now = null; else this.speed.fill(0) } this.turn(real); if (!open) return
    const to = this.aim(); if (!this.now || this.s.place.still) { this.now = to; this.speed.fill(0); return } const w = 6.4, e = exp(-w * real); this.now = this.now.map((x, i) => { const d = x - to[i], v = this.speed[i], k = (v + w * d) * real; this.speed[i] = (v - w * k) * e; return to[i] + (d + k) * e })
  }
  // the standpoint (place.js)
  stand() {
    const { s } = this, [yaw, down] = EYE[s.place.narrow ? 'tall' : 'wide'], [lf, ff, a, b] = this.now ??= this.aim(), far = exp(lf), me = s.home.me?.spot ?? { x: 0, z: 11.6 }, back = V(sin(yaw) * cos(down), sin(down), cos(yaw) * cos(down)), right = V(cos(yaw), 0, -sin(yaw)), up = V().crossVectors(back, right)
    const to = V(me.x, 0, me.z).addScaledVector(right, a).addScaledVector(up, b), at = to.clone().addScaledVector(back, far); return { eye: { at, to, fov: min(86, 2 * atan(innerHeight / 2 / exp(ff)) * 180 / PI), lens: far } }
  }
}
