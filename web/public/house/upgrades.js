// SPDX-License-Identifier: Apache-2.0
// What the office bought together, in the house: on the roof the espresso bar, the snacks and the lounge; on every floor the wall of
// plants and the board with the names of those who gave; and where the room is right for it an aquarium, a corner to play in, a
// skyline, a mirror ball. What is still being paid for stands at its place as pale light that fills up from the ground, as high as the
// coins reach, and a small sign says how many there are. How it grows is the same as in the Tower (office/upgrades.js). This file is
// fetched when the office has bought something, or is saving for it.
//   upgrades.hard(place)   what of it stands in one's way there: [x0, z0, x1, z1] (desk.js puts it into the net of ways)
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { pill } from '../office/labels.js'
import { Board, Upgrades as World } from '../office/upgrades.js'
import { num } from '../screens/words.js'
import { Closer } from './closer.js'
import { calm } from './game.js'
import { LOOK } from './names.js'
import { RISE, SIDES } from './plan.js'
import { DECK } from './ways.js'
const { PI, cos, max, min, sin, tan } = Math, clamp = (x, a, b) => max(a, min(b, x)), V = new T.Vector3(), BALL = new T.Sphere()
// where each of them stands: the middle of its back. `floor`: on every floor. Else on the floors whose right side is of this kind (plan.js: SIDES), so that
// no floor is like the next one; a house without such a floor has it in the canteen (`spare`): there is always one
const at = (x, z, y = 0, turn = 0, side = 0.4) => ({ x, y, z, turn, side }), // (side: from how far beside it one looks at it from near)
  DISCO = 'upgrade-disco', NAMES = 'upgrade-donor-wall'
const TANK = at(8.9, 7.9, 0, 0, 0.1) /* else the rail at the edge of the floor is before it */, PLACES = {
  'upgrade-espresso-bar': { roof: at(-7.6, -1.25, DECK) },
  'upgrade-snack-bar': { roof: at(-4.6, -1.25, DECK) },
  'upgrade-lounge': { roof: at(2.9, -1.25, DECK) },
  'upgrade-living-wall': { floor: at(-1.75, -6.93) },
  [NAMES]: { floor: at(0.1, -6.96) },
  'upgrade-aquarium': { library: TANK, meet: TANK, spare: TANK },
  'upgrade-skyline': { canteen: at(12.55, -6.96, 3.3), meet: at(12.55, -6.96, 3.3) },
  'upgrade-arcade-corner': { court: at(11.9, -6.95), spare: at(9.72, -6.95) },
  [DISCO]: { court: at(12.6, 6.85, 3.85), spare: at(12.5, 7, 3.85) }
}
// something that this page does not know: a present
const SPARE = [at(3.15, -6.75, 0, 0.3), at(9.5, -1.35, 0, -0.5), at(-9.5, 1.75, 0, 0.9)]
const FAR = phone ? 45 : 75, PALE = phone ? 26 : 40 // from how far away (metres, for eyes with the lens of the Tower) one sees what is there, and what is still being paid for
export class Upgrades extends World {
  constructor(s) {
    super(s); Object.assign(this, { rooms: new Map(), told: true, ready_: false }); const { office, house } = s; s.closer ??= new Closer(s)
    // near it, or with a tap on it: its page in the shop, where one can give (and where one sees who gave)
    office.add((see, me) => { if (me.mode === 'walk') for (const t of this.floor(house.byFloor[me.floor][0])) if (t.o.is === 'ghost' && t.box) { const [x0, z0, x1, z1] = t.box; see('upgrade', t.o.id, (t.edge ??= new T.Vector3()).set(clamp(me.pos.x, x0, x1), me.pos.y, clamp(me.pos.z, z0, z1)), 1.4, `Give coins: ${t.o.say}`, { up: 1.2 }) } })
    ;(office.points ??= []).push(see => { const f = s.eye.floor, raise = house.raised(f); for (const t of this.floor(house.byFloor[f][0])) see('upgrade', t.o.id, t.c, 0, t.o.is === 'ghost' ? `Give coins: ${t.o.say}` : t.o.say, { raise, wide: clamp(t.r * 0.6, 0.3, 0.8), up: 0 }) })
    office.on('use', n => { if (n.kind === 'upgrade') this.look(n.id) }); office.on('grew', () => this.lay()); this.warm()
  }
  names() { return new Board(this.stage, 6) }
  // the picture with the names is made ready before one sees it
  async warm() { const { house } = this.stage, { herd } = this.board; if (!herd.whole && !herd.meshes.length) { herd.make(herd.most); herd.spare = [...herd.meshes] } await house.prepare(herd.meshes); if (house.polish) await house.prepare(herd.meshes, house.polish.sharp, house.polish.eye); this.ready_ = true }
  // ---- where they stand
  spot(o, { like: kind, hall }) { if (hall) return null; const l = PLACES[o.name], has = k => this.stage.house.places.some(p => p.like === k); if (!l) return kind === 'roof' ? null : SPARE[o.spare]; return l[kind] ?? (kind === 'roof' ? null : l.floor ?? (l.spare && kind === 'canteen' && !SIDES.some(k => l[k] && has(k)) ? l.spare : null)) }
  lay() {
    let n = 0; this.rooms.clear(); for (const o of this.all.values()) { o.is = this.now(o); if (!PLACES[o.name]) o.spare = n++ % SPARE.length } const { desk } = this.stage; if (desk) { desk.rooms.clear(); desk.version++ } // (it is in the way of what stands beside the desks, and of whoever walks by)
  }
  /** What stands on a floor, worked out once. */
  floor(p) {
    const got = this.rooms.get(p.id); if (got) return got; const { items } = this, l = []; for (const o of this.all.values()) {
      const s = o.is === 'none' ? null : this.spot(o, p); if (!s) continue; const { lo, hi, h, r } = items.size(o.name), P = new T.Vector3(s.x, p.floor * RISE + s.y, s.z), q = items.fixed(o.name, { at: P, turn: s.turn, place: p }); if (!q) continue
      const cs = cos(s.turn), sn = sin(s.turn), on = (x, z) => [s.x + cs * x + sn * z, s.z - sn * x + cs * z], [cx, cz] = on((lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2), ends = [[lo[0], lo[2]], [hi[0], lo[2]], [hi[0], hi[2]], [lo[0], hi[2]]].map(e => on(...e)), xs = ends.map(e => e[0]), zs = ends.map(e => e[1])
      l.push({ o, q, r, at: P, turn: s.turn, side: s.side, place: p, high: h, low: s.y < 0.3, c: new T.Vector3(cx, P.y + (lo[1] + hi[1]) / 2, cz), top: P.y + hi[1], box: s.y < 1 ? [min(...xs), min(...zs), max(...xs), max(...zs)] : null })
    } this.rooms.set(p.id, l); return l
  }
  hard(p) { return this.floor(p).filter(t => t.box).map(t => t.box) }
  // ---- somebody gave: the coins jump out of it on the floor one looks at. When nothing is missing any more there are stars, a few
  near(o) { const { eye, house } = this.stage; return house.away || eye.mode === 'house' || eye.mode === 'film' ? null : this.floor(house.byFloor[eye.floor][0]).find(t => t.o === o)?.at ?? null }
  ready(o) {
    if (o.name === DISCO) this.party(20); const at = this.near(o), { bits, noise } = this.stage; if (!at) return; const z = this.items.size(o.name)
    for (const [kind, n] of [['star', 14], ['paper', 24]]) bits?.burst({ at: V.set(at.x, at.y + min(2, z.h * 0.8), at.z + z.d / 2), kind, n, fast: 2, up: 2.4 }); noise?.fanfare?.(at)
  }
  // ---- the eye goes near it, as long as the list is open
  look(id) { const { eye, house, closer } = this.stage, t = this.floor(house.byFloor[eye.floor][0]).find(t => t.o.id === id); if (t) closer.look('market', { ...this.items.size(t.o.name), c: t.c, turn: t.turn, side: t.side }) }
  // the garden is away for a moment, while a floor comes under it (grow.js): what stands there goes along. ride: null, and it is at its place again
  carry(t, ride) {
    const { R, S } = t.q, was = t.rode ??= [R?.slice(0, 8), S?.slice(0, 8)], turn = (this.turn_ ??= new T.Quaternion()), q = this.q_ ??= new T.Quaternion(); if (ride) turn.setFromRotationMatrix(ride)
    for (const [a, b] of [[R, was[0]], [S, was[1]]]) if (a) { a.set(b); if (ride) { V.set(b[0], b[1], b[2]).applyMatrix4(ride); q.set(b[4], b[5], b[6], b[7]).premultiply(turn); a.set([V.x, V.y, V.z, b[3], q.x, q.y, q.z, q.w]) } } if (!ride) t.rode = null
  }
  // ---- in every picture
  update(dt, camera) {
    const { link, house, items, eye } = this.stage, c = camera.position; if (this.changed && link?.feed?.shop) { this.changed = false; this.set(link.feed.shop.upgrades) } this.grow(dt); this.dance(dt)
    if (items.here) for (const p of house.near) {
      const up = house.raised(p.floor), said = [], ride = p.floor === house.n ? this.stage.grow?.ride ?? null : null; for (const t of this.floor(p)) {
        const { o, q } = t, pale = o.is === 'ghost'; if (ride || t.rode) this.carry(t, ride); V.copy(t.c); if (ride) V.applyMatrix4(ride); V.y += up; const d = V.distanceTo(c); if (d > (pale ? PALE : FAR) || eye.before(t.c, 0.4)) continue; BALL.center.copy(V); BALL.radius = t.r * 1.15; if (house.frustum && !house.frustum.intersectsSphere(BALL)) continue
        if (o.name === DISCO) { q.R[5] = sin(this.turned * 0.2); q.R[7] = cos(this.turned * 0.2) } q.R[11] = o.code; items.put(q, items.fine(d, 1.9), t.low && d < 34 && o.part > 0.1, camera); if (pale) said.push(t); else if (o.name === NAMES && this.ready_ && d < 28) this.board.show(t, q.R)
      } this.signs(dt, p, said, up, camera)
    } this.board.draw()
  }
  // how many coins there are: a small sign over it. In the picture of a whole floor only over the two that are nearest to being there
  signs(dt, p, l, up, camera) {
    const { names, eye, game } = this.stage, here = game.mode === 'me' && eye.mode === 'floor' && eye.k > 0.7 && eye.floor === p.floor, half = tan(camera.fov * PI / 360), e = this.stage.camera.matrixWorld.elements, k = this.stage.camera.position, look = LOOK[names.hour]; if (l.length > 1) l.sort((a, b) => b.o.part - a.o.part)
    l.forEach((t, i) => {
      t.much = clamp((t.much ?? 0) + (here && (i < 2 || eye.in > 0.4) ? dt : -dt) * 4, 0, 1); if (t.much <= 0) return; const { o, c } = t, y = t.top + up, one = 2 * half * max(0.5, -((c.x - k.x) * e[8] + (y - k.y) * e[9] + (c.z - k.z) * e[10])) / innerHeight, n = `${num(o.have)} of ${num(o.goal)}`, most = max(6, 24 - n.length), text = `${o.say.length > most ? o.say.slice(0, most - 1).trimEnd() + '…' : o.say}: ${n}`
      names.labels.put({ key: `fund ${names.hour} ${text}`, draw: pill({ text, size: 32, dot: '#e0a02c', ink: look.ink, paper: look.paper, line: look.line }), x: c.x, y, z: c.z, high: (phone ? 22 : 24) * one, up: 18 * one, alpha: t.much, front: 1.6 + 26 * one })
    })
  }
  // the mirror ball turns; when the office has just got it, a little faster
  dance(dt) { const fun = this.fun > 0 ? 1 : 0; this.fun = max(0, this.fun - dt); this.pace += ((calm() ? 0 : fun ? 0.8 : 0.25) - this.pace) * min(1, dt * 1.6); this.turned += dt * this.pace }
}
