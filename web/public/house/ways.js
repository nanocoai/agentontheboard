// SPDX-License-Identifier: Apache-2.0
// How somebody gets from one place of the house to another: around the tables of a floor, and with the lift from one to the next.
//   ways.go(from, to) → a way: step(dt) goes on; at, turn, floor, place, over say where one is, how: 'walk' | 'wait' (for the lift) | 'lift'
//   ways.around(place, x, z, n) → free places to stand near a point
// from, to: { floor, x, z }. What belongs to a place of the building has z + MID, as in office/ (there a room has its middle at MID).
import * as T from 'three/webgpu'
import { MID } from '../office/plan.js'
import { Trip } from '../office/way.js'
import { LIFT, RISE, route, spaces, standable } from './plan.js'
const { atan2, exp, hypot, max, min, PI, sin } = Math, wrap = a => a - Math.floor(a / (PI * 2) + 0.5) * PI * 2, smooth = t => t * t * (3 - 2 * t)
export const OUT = LIFT.out, DECK = 0.04 // the boards of the roof lie a little higher
// where they stand in the cabin, and where they wait for it: in front of the door, the next ones beside them
const INSIDE = [[0.42, 0.46], [-0.42, -0.46], [0.42, -0.5], [-0.42, 0.48]], LINE = [[0, 0], [0.75, -0.95], [0.95, 0.35], [1.75, -0.6], [1.9, 0.6], [2.6, -0.3]]
export class Ways {
  constructor(building) { this.building = building; this.cabin = building.cabin; this.line = [] }
  kind(f) { return this.building.byFloor[f][0].kind }
  // the net of a floor, with what people have put beside their desks (desk.js)
  map(place) { return this.building.stage?.desk?.map(place) ?? place.kind }
  local(place, x, z) { return [x, z + MID] }
  ground(place) { return place.kind === 'roof' ? DECK : 0 }
  around(place, x, z, n, { off = 0.95, from = 0.8, taken = [], prefer = null, far = 6 } = {}) {
    const all = [], got = []; for (const [a, b] of spaces(this.map(place))) { const d = hypot(a - x, b + MID - z); if (d >= from && d < far) all.push([d + (prefer ? 0.5 * hypot(a - prefer[0], b + MID - prefer[1]) : 0), a, b + MID]) } all.sort((p, q) => p[0] - q[0])
    for (const [, a, b] of all) { if (got.length >= n) break; if ([...got, ...taken].every(q => hypot(q[0] - a, q[1] - b) >= off)) got.push([a, b]) } return got
  }
  // the points of a walk on floor f
  walk(f, a, b, hurry) { const place = this.building.byFloor[f][0], y = f * RISE + this.ground(place), P = ([x, z]) => ({ x, y, z, place, how: 'walk' }); return new Trip([a, ...route(this.map(place), ...a, ...b)].map(P), hurry) }
  go(from, to, { hurry = 1, first = false } = {}) { return new Way(this, from, to, hurry, first) }
}
// Walk, wait, ride, walk. Made of the short walks of office/way.js and a ticket for the cabin.
class Way {
  constructor(ways, from, to, hurry, first) {
    Object.assign(this, { ways, from, to, hurry, first, floor: from.floor, at: new T.Vector3(from.x, from.y ?? from.floor * RISE, from.z), turn: null, how: 'walk', over: false, climb: 0, waited: 0, v: 0 }); const a = [from.x, from.z], b = [to.x, to.z]
    if (from.floor === to.floor) { this.trip = ways.walk(from.floor, a, b, hurry); this.leg = 'last' } else { this.leg = 'there'; this.spot = this.queue(); this.trip = from.inside ? null : ways.walk(from.floor, a, this.spot, hurry); if (from.inside) { this.ticket = ways.cabin.ask(from.floor, to.floor, { first }); this.leg = 'wait' } }
    this.pace = this.trip?.pace ?? 1.7; this.place = ways.building.byFloor[from.floor][0]
  }
  // the first free place in the line before the door of a floor
  queue() { const { line } = this.ways, f = this.from.floor, kind = this.ways.kind(f), taken = new Set(line.filter(w => w !== this && w.floor === f).map(w => w.nth)); this.nth = LINE.findIndex(([x, z], i) => !taken.has(i) && standable(kind, OUT[0] + x, OUT[1] + z)); if (this.nth < 0) this.nth = 0; if (!line.includes(this)) line.push(this); return [OUT[0] + LINE[this.nth][0], OUT[1] + LINE[this.nth][1]] }
  /** Somebody goes another way now: the place in the line and the ticket are free. */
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
    if (leg === 'last') { this.how = 'walk'; if (this.copy(dt)) this.over = true; return }
    if (leg === 'there') { this.how = 'walk'; if (!this.copy(dt)) { // (the cabin is called while one is still on the way)
        if (!this.ticket && this.trip.long - this.trip.s < 3.4) this.ticket = cabin.ask(this.from.floor, this.to.floor, { first: this.first }); return } this.ticket ??= cabin.ask(this.from.floor, this.to.floor, { first: this.first }); this.leg = 'wait'; return }
    const t = this.ticket, [px, pz] = INSIDE[max(0, t.place)], X = LIFT.x + px, Z = LIFT.z + pz
    if (leg === 'wait') { this.how = 'wait'; this.v = 0; this.waited += dt; this.look(-PI / 2, dt); if (t.state !== 'in') return; const { line } = ways, i = line.indexOf(this); if (i >= 0) line.splice(i, 1); this.leg = 'in' }
    if (this.leg === 'in') { this.how = 'walk'; this.floor = this.from.floor; if (this.steps(dt, X, Z, this.from.inside ? 0.05 : 0.85)) { cabin.inside(t); this.leg = 'ride' } return }
    if (this.leg === 'ride') { this.how = 'lift'; this.v = 0; this.look(0.35 + sin(t.place * 2) * 0.12, dt); this.floor = cabin.y; this.at.y = cabin.y * RISE + 0.02; if (t.state === 'out' || t.state === 'done') { this.leg = 'out'; this.floor = this.to.floor; this.at.y = this.floor * RISE; this.place = ways.building.byFloor[this.floor][0] } return }
    if (this.leg === 'out') { this.how = 'walk'; if (this.steps(dt, OUT[0], OUT[1], 0.7)) { cabin.gone(t); this.ticket = null; this.leg = 'last'; this.trip = ways.walk(this.to.floor, OUT, [this.to.x, this.to.z], this.hurry); this.trip.turn = this.turn; this.pace = this.trip.pace } }
  }
}
export { LINE, wrap }
