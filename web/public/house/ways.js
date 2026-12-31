// SPDX-License-Identifier: Apache-2.0
// How somebody gets from one place of the house to another: around the tables of a floor, and with the lift from one to the next.
//   ways.go(from, to) → a way: step(dt) goes on; at, turn, floor, place, over say where one is, how: 'walk' | 'wait' (for the lift) | 'lift'
//   ways.around(place, x, z, n) → free places to stand near a point
//   A seat ({ seat: { x, z, turn } } in from or to) is no place to walk to: one gets on it with a small hop from the free side, and down from it the same way (plan.js, onto; or
//   its `out`: [x, z], that side, for the seat of a car).
//   how is 'hop' then. In `to` its height y goes with it; without y the way ends before the seat.
//   A hall may have places to which nobody walks: in the water, for example. Its `tail` says where the walk ends and how it goes on from there (down
//   the slide), its `head` how one gets out of there again (halls.js). how is 'glide' then.
// from, to: { floor, x, z }. What belongs to a place of the building has z + MID, as in office/ (there a room has its middle at MID).
import * as T from 'three/webgpu'
import { MID } from '../office/plan.js'
import { Trip } from '../office/way.js'
import { LIFT, RISE, landOf, leap, onto, route, spaces, standable } from './plan.js'
const { atan2, ceil, exp, hypot, max, min, PI, sin } = Math, wrap = a => a - Math.floor(a / (PI * 2) + 0.5) * PI * 2, smooth = t => t * t * (3 - 2 * t)
export const OUT = LIFT.out, DECK = 0.04 // the boards of the roof lie a little higher
// where they stand in the cabin, and where they wait for it: in front of the door, the next ones beside them
const INSIDE = [[0.42, 0.46], [-0.42, -0.46], [0.42, -0.5], [-0.42, 0.48]], LINE = [[0, 0], [0.75, -0.95], [0.95, 0.35], [1.75, -0.6], [1.9, 0.6], [2.6, -0.3]]
export class Ways {
  constructor(building) { this.building = building; this.cabin = building.cabin; this.line = [] }
  kind(f) { return this.building.byFloor[f][0].kind }
  // the net of a floor, with what people have put beside their desks (desk.js)
  map(place) { return this.building.stage?.desk?.map(place) ?? place.kind }
  local(place, x, z) { return [x, z + MID] }
  ground(place, x, z) { return landOf(place.kind).ground?.(x, z) ?? 0 }
  around(place, x, z, n, { off = 0.95, from = 0.8, taken = [], prefer = null, far = 6 } = {}) {
    const all = [], got = []; for (const [a, b] of spaces(this.map(place))) { const d = hypot(a - x, b + MID - z); if (d >= from && d < far) all.push([d + (prefer ? 0.5 * hypot(a - prefer[0], b + MID - prefer[1]) : 0), a, b + MID]) } all.sort((p, q) => p[0] - q[0])
    for (const [, a, b] of all) { if (got.length >= n) break; if ([...got, ...taken].every(q => hypot(q[0] - a, q[1] - b) >= off)) got.push([a, b]) } return got
  }
  // the points of a walk on floor f
  walk(f, a, b, hurry) {
    const place = this.building.byFloor[f][0], P = ([x, z]) => ({ x, y: f * RISE + this.ground(place, x, z), z, place, how: 'walk' }); let l = [a, ...route(this.map(place), ...a, ...b)]
    // where the ground goes up and down: a point at every small step
    if (landOf(place.kind).ground) l = l.flatMap((q, i) => { if (!i) return [q]; const p = l[i - 1], n = max(1, ceil(hypot(q[0] - p[0], q[1] - p[1]) / 0.1)); return Array.from({ length: n }, (_, k) => [p[0] + (q[0] - p[0]) * (k + 1) / n, p[1] + (q[1] - p[1]) * (k + 1) / n]) }); return new Trip(l.map(P), hurry)
  }
  tail(to) { return landOf(this.kind(to.floor)).tail?.(to.x, to.z) ?? null }
  head(from) { return landOf(this.kind(from.floor)).head?.(from.x, from.z) ?? null }
  go(from, to, { hurry = 1, first = false } = {}) { return new Way(this, from, to, hurry, first) }
}
// A way along a line with a speed at each of its points: [x, y, z, metres in a second]. y as seen from floor f
class Glide {
  constructor(P, f) { const L = this.L = [0]; this.P = P; this.f = f; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + hypot(...[0, 1, 2].map(k => P[i][k] - P[i - 1][k]))); this.s = 0; this.i = 1; this.at = new T.Vector3(); this.turn = null; this.v = 0; this.over = false; this.put() }
  put() { const { P, L, f } = this; while (this.i < P.length - 1 && L[this.i] < this.s) this.i++; const a = P[this.i - 1], b = P[this.i], k = min(1, (this.s - L[this.i - 1]) / max(1e-6, L[this.i] - L[this.i - 1])), m = j => a[j] + (b[j] - a[j]) * k; this.at.set(m(0), f * RISE + m(1), m(2)); return m(3) }
  step(dt) { const v = this.v = this.put(); this.s = min(this.L.at(-1), this.s + v * dt); this.put(); const a = this.P[this.i - 1], b = this.P[this.i], x = b[0] - a[0], z = b[2] - a[2]; if (hypot(x, z) > 0.01) { const t = atan2(x, z); this.turn = this.turn === null ? t : this.turn + wrap(t - this.turn) * (1 - exp(-dt * min(9, 1 + v * 2.5))) } this.over = this.s >= this.L.at(-1) - 1e-3 }
}
/** A small jump: on a seat, or down from it. high: so much over the straight line; turn: where one looks afterwards. */
export class Hop {
  constructor(a, b, high, turn) { Object.assign(this, { a, b, high, to: turn, t: 0, long: 0.3 + 0.2 * hypot(b[0] - a[0], b[2] - a[2]), at: new T.Vector3(...a), turn: null, v: 0, pace: 1.7, over: false }) }
  step(dt) { const { a, b } = this, t = this.t = min(1, this.t + dt / this.long), k = smooth(t), m = j => a[j] + (b[j] - a[j]) * k; this.at.set(m(0), m(1) + sin(t * PI) * this.high, m(2)); this.turn = this.turn === null ? this.to : this.turn + wrap(this.to - this.turn) * (1 - exp(-dt * 11)); this.over = t >= 1 }
}
// Walk, wait, ride, walk. Made of the short walks of office/way.js and a ticket for the cabin.
class Way {
  constructor(ways, from, to, hurry, first) {
    Object.assign(this, { ways, from, to, hurry, first, floor: from.floor, at: new T.Vector3(from.x, from.y ?? from.floor * RISE, from.z), turn: null, how: 'walk', over: false, climb: 0, waited: 0, v: 0, trip: null, place: ways.building.byFloor[from.floor][0] })
    this.start()
  }
  // (whoever is in the water gets out of it first)
  start() {
    const { ways, from } = this, head = !from.inside && ways.head(from), q = !from.inside && !head && from.seat; this.again = false; if (head) { this.leg = 'head'; this.moves = head.how ?? 'glide'; this.trip = new Glide(head.line, from.floor); this.from = { ...from, x: head.at[0], z: head.at[1] }; this.pace = 1.7 }
    // (and whoever sits stands up first, to the free side of the chair)
    else if (q) { const place = ways.building.byFloor[from.floor][0], d = q.out ?? onto(ways.map(place), q); this.leg = 'off'; this.pace = 1.7; this.trip = new Hop([from.x, from.y ?? from.floor * RISE, from.z], [d[0], from.floor * RISE + ways.ground(place, ...d), d[1]], leap(q, d), atan2(d[0] - from.x, d[1] - from.z)); this.from = { ...from, x: d[0], z: d[1], y: undefined, seat: null } } else this.begin()
  }
  begin() {
    const { ways, from, to, hurry, first } = this, a = [from.x, from.z]; if (from.floor === to.floor) this.last(a)
    else { this.leg = 'there'; this.spot = this.queue(); this.trip = from.inside ? null : ways.walk(from.floor, a, this.spot, hurry); if (from.inside) { this.ticket = ways.cabin.ask(from.floor, to.floor, { first }); this.leg = 'wait' } } this.pace = this.trip?.pace ?? 1.7
  }
  // the last walk: to the goal, to where the way down to it begins, or before the seat
  last(a) { const { ways, to, hurry } = this, t = this.tail = ways.tail(to); this.leg = 'last'; this.trip = ways.walk(to.floor, a, t ? t.at : to.seat ? to.seat.out ?? onto(ways.map(ways.building.byFloor[to.floor][0]), to.seat) : [to.x, to.z], hurry) }
  // the first free place in the line before the door of a floor
  queue() { const { line } = this.ways, f = this.from.floor, kind = this.ways.kind(f), taken = new Set(line.filter(w => w !== this && w.floor === f).map(w => w.nth)); this.nth = LINE.findIndex(([x, z], i) => !taken.has(i) && standable(kind, OUT[0] + x, OUT[1] + z)); if (this.nth < 0) this.nth = 0; if (!line.includes(this)) line.push(this); return [OUT[0] + LINE[this.nth][0], OUT[1] + LINE[this.nth][1]] }
  /** Somebody wants to go somewhere else now. true: this way leads there. Whoever is in the lift, or stands before it and still needs it, keeps the ticket and rides to the
   *  other floor; whoever is on the slide or in the door goes on from its end. false: one can turn round where one is, so another way begins there, and this one is dropped. */
  change(to, hurry = 1) {
    const { leg, ticket } = this; if (leg === 'on') this.old = this.to; if (['there', 'last'].includes(leg) || leg === 'wait' && !this.from.inside && to.floor === this.from.floor) return false
    this.to = to; this.hurry = hurry; if (leg === 'glide' || leg === 'on') this.again = true; else if (ticket && leg !== 'out') ticket.to = to.floor; return true
  }
  /** Nobody goes this way any more: the place in the line and the ticket are free. */
  drop() { const { line, cabin } = this.ways, i = line.indexOf(this); if (i >= 0) line.splice(i, 1); if (this.ticket) cabin.gone(this.ticket); this.ticket = null }
  copy(dt) { const t = this.trip; t.step(dt); this.at.copy(t.at); if (t.turn !== null) this.turn = t.turn; this.v = t.v; return t.over }
  look(a, dt) { this.turn = this.turn === null ? a : this.turn + wrap(a - this.turn) * (1 - exp(-dt * 7)) }
  // a few steps in a straight line, from where one is
  steps(dt, x, z, long) { const s = this.s ??= { t: 0, from: this.at.clone() }; s.t = min(1, s.t + dt / long); const k = smooth(s.t); this.at.x = s.from.x + (x - s.from.x) * k; this.at.z = s.from.z + (z - s.from.z) * k; if (hypot(x - s.from.x, z - s.from.z) > 0.05 && s.t < 0.85) this.look(atan2(x - s.from.x, z - s.from.z), dt); this.v = s.t < 1 ? 1.4 : 0; if (s.t < 1) return false; this.s = null; return true }
  step(dt) {
    if (this.over) return; const { ways } = this, { cabin } = ways
    // a place in the lift that is lost, whatever the reason: whoever is not in yet asks again, whoever is in gets out where they wanted to go
    if (this.ticket?.state === 'done' && ['there', 'wait', 'in'].includes(this.leg)) { this.s = null; this.ticket = this.leg === 'there' ? null : cabin.ask(this.from.floor, this.to.floor, { first: this.first }); if (this.leg === 'in') this.leg = 'wait' }
    const { leg } = this
    if (leg === 'last') { this.how = 'walk'; if (this.copy(dt)) { if (this.tail) { const { turn } = this; this.trip = new Glide(this.tail.line, this.to.floor); this.trip.turn = turn; this.moves = this.tail.how ?? 'glide'; this.tail = null; this.leg = 'glide' } else if (this.to.seat && this.to.y !== undefined) { const { at, to, turn } = this; this.trip = new Hop(at.toArray(), [to.x, to.y, to.z], leap(to.seat, [at.x, at.z]), to.seat.turn); this.trip.turn = turn; this.leg = 'on' } else this.over = true } return }
    if (leg === 'on') { this.how = 'hop'; if (this.copy(dt)) { if (this.again) { const { at, old } = this; this.from = { floor: this.floor, x: at.x, y: at.y, z: at.z, seat: old.seat }; this.start() } else this.over = true } return }
    if (leg === 'off') { this.how = 'hop'; if (this.copy(dt)) { const { turn } = this; this.begin(); if (this.trip) this.trip.turn = turn } return }
    if (leg === 'glide') { this.how = this.moves; if (this.copy(dt)) { if (this.again) { this.from = { floor: this.floor, x: this.at.x, z: this.at.z }; this.start() } else this.over = true } return }
    if (leg === 'head') { this.how = this.moves; if (this.copy(dt)) this.begin(); return }
    if (leg === 'there') { this.how = 'walk'; if (!this.copy(dt)) { // (the cabin is called while one is still on the way)
        if (!this.ticket && this.trip.long - this.trip.s < 3.4) this.ticket = cabin.ask(this.from.floor, this.to.floor, { first: this.first }); return } this.ticket ??= cabin.ask(this.from.floor, this.to.floor, { first: this.first }); this.leg = 'wait'; return }
    const t = this.ticket, [px, pz] = INSIDE[max(0, t.place)], X = LIFT.x + px, Z = LIFT.z + pz
    if (leg === 'wait') { this.how = 'wait'; this.v = 0; this.waited += dt; this.look(-PI / 2, dt); if (t.state !== 'in') return; const { line } = ways, i = line.indexOf(this); if (i >= 0) line.splice(i, 1); this.leg = 'in' }
    if (this.leg === 'in') { this.how = 'walk'; this.floor = this.from.floor; if (this.steps(dt, X, Z, this.from.inside ? 0.05 : 0.85)) { cabin.inside(t); this.leg = 'ride' } return }
    if (this.leg === 'ride') { this.how = 'lift'; this.v = 0; this.look(0.35 + sin(t.place * 2) * 0.12, dt); this.floor = cabin.y; this.at.y = cabin.y * RISE + 0.02; if (t.state === 'out' || t.state === 'done') { this.leg = 'out'; this.floor = t.state === 'out' ? cabin.at : this.to.floor /* (they may have had another idea just now) */; this.at.y = this.floor * RISE; this.place = ways.building.byFloor[this.floor][0] } return }
    if (this.leg === 'out') { this.how = 'walk'; if (this.steps(dt, OUT[0], OUT[1], 0.7)) { cabin.gone(t); this.ticket = null; if (this.to.floor !== this.floor) { this.from = { floor: this.floor, x: OUT[0], z: OUT[1] }; this.begin(); return } this.last(OUT); this.trip.turn = this.turn; this.pace = this.trip.pace } }
  }
}
export { LINE, wrap }
