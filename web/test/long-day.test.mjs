// SPDX-License-Identifier: Apache-2.0
// Long days in the house, as numbers: everybody of the made-up office, on the floors of the teams and in the halls that they built, for hours. All the time something happens
// to somebody, best of all in the middle of a ride: another goal, a visit, the bell of the canteen, a new floor. Nobody gets lost, nobody stands still on their way, the lift
// never stays full, and what goes wrong for one person stops nobody else. No browser, and the same day every time.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { Office } from '../demo/office.js'
import { Cabin } from '../public/house/cabin.js'
import { HALLS, hallOf } from '../public/house/halls.js'
import { REST, each, parts } from '../public/house/parts.js'
import { LIFT, PER, RISE, SIT, X0, X1, Z0, Z1, planOf, seatAt, spotsFor } from '../public/house/plan.js'
// (three.js is what a page finds by its import map)
const web = new URL('../public/', import.meta.url); registerHooks({ resolve: (name, at, next) => next(name === 'three/webgpu' ? new URL('vendor/three/build/three.webgpu.js', web).href : name, at) })
const T = await import('three/webgpu'), { MID, storeys } = await import('../public/office/plan.js'), { Crew } = await import('../public/house/staff.js')
const { PI, abs, floor, max, min } = Math, HOURS = 8, STILL = 17 /* seconds: so long one waits for the lift */, STEP = 1.22 /* the longest step of the clock here: whoever is new stands for two of them before the wait counts */; globalThis.document ??= { hidden: false }; storeys(RISE)
const deep = s => ({ ...s, z: s.z + MID }), spot = s => deep({ ...s, y: (s.y ?? 0) + (s.sit ? s.sit - SIT : 0), sit: !!s.sit }), desks = Array.from({ length: PER }, (_, i) => deep({ ...seatAt(i), what: 'desk', move: 'type', clip: 'type', desk: i }))
/** The house without its picture (public/house/building.js), its people, and a clock that one can turn. */
class Day {
  constructor({ halls = ['pool', 'cinema', 'canteen'], seed = 5 } = {}) {
    let s = seed; this.rnd = () => (s = s * 16807 % 2147483647) / 2147483647; this.t = 0; this.said = []; this.asked = new Map(); this.most = { still: 0, trip: 0, away: 0 }; const feed = this.feed = new Office({ calm: true, house: true }).feed(); feed.flight.built = halls.map((hall, i) => ({ n: i + 1, hall })); feed.presence ??= {}
    const plan = this.plan = planOf(feed), kinds = {}, place = (q, f) => { const kind = q?.way ?? 'roof', hall = q?.kind === 'hall', data = new Float32Array(16); data[8] = PI; data[2] = f * RISE; kinds[kind] ??= { info: { spots: [...q && !hall ? desks : [], ...spotsFor(kind).map(spot)] } }; return { id: f, kind, hall, floor: f, A: PI / 2, data, room: { kind } } }; this.place = place
    const byFloor = [...plan.floors, null].map((q, f) => [place(q, f)]), tower = this.tower = { kinds, byFloor, places: byFloor.flat(), cabin: new Cabin(0), floors: plan.floors.length, hall: 0, looks: [], seen: [], desk() {} }; this.look()
    const { said } = this, all = [], me = this.me = { floor: 1, pos: new T.Vector3(2, RISE, 2), mode: 'walk', chair: null, trip: null }, robot = () => ({ at: new T.Vector3(), group: { quaternion: new T.Quaternion() }, play(clip) { assert.equal(typeof clip, 'string') }, feel(mood) { assert.equal(typeof mood, 'string') } }); let n = 0
    this.link = { me: 'you', feed, now: Date.UTC(2026, 0, 5, 9) }; const people = this.people = { all, flying: false, hidden: false, add: o => { const p = { id: n++, at: new T.Vector3(), turn: 0, clip: 'idle', speed: 1, mood: 'happy', A: 0, half: PI, floor: 0, worn: {}, robot: n % 5 ? null : robot(), ...o }; all.push(p); return p }, drop: p => { all.splice(all.indexOf(p), 1); p.gone = true }, recast() {} }
    this.stage = { link: this.link, tower, house: tower, plan, looks: null, office: { dress() {}, waits: { mine: [] } }, game: { mode: 'me', me }, launch: { film: null } }; people.stage = this.stage; const { error } = console; console.error = (...l) => said.push(l.map(q => q?.stack ?? q).join(' ')); this.over = () => { console.error = error }; this.staff = new Crew(people, ['a', 'b', 'c', 'd', 'e', 'f'])
  }
  look(all = true) { const { tower: t } = this; t.seen = t.byFloor.map((_, f) => f).filter(f => all || this.rnd() < 0.4); t.looks = []; for (const f of t.seen) t.looks[f] = 1 }
  any(l = [...this.staff.by.values()]) { return l[floor(this.rnd() * l.length)] }
  // ---- one step of the time, and what has to be true after it
  step(dt) {
    const { staff, me, tower: { cabin, floors }, most } = this; this.t += dt; this.link.now += dt * 1000; const was = new Map([...staff.trips].map(p => [p, [p.at.x, p.at.y, p.at.z]])); staff.update(dt); if (me.trip) { me.trip.step(dt); if (me.trip.over) me.trip = null }
    const no = (p, what) => assert.fail(`${p.soul.id} (${p.goal?.key}, ${p.trip?.leg ?? 'there'}) after ${this.t.toFixed(1)} s: ${what}, at ${p.at.toArray().map(v => v.toFixed(2))}`)
    for (const p of staff.by.values()) {
      const { x, y, z } = p.at, up = p.lift ?? p.floor; if (!(x > LIFT.x - 1.2 && x < X1 + 0.3 && z > Z0 - 0.3 && z < Z1 + 0.3 && y > -0.9 && y < floors * RISE + 2.5)) no(p, 'outside of the house'); if (abs(y - up * RISE - 1.2) > 2.6) no(p, `not on their floor (${up})`)
      if (p.remote) continue; const [a, b, c] = was.get(p) ?? []; if (p.trip !== p.last) { p.last = p.trip; p.still = p.long = 0 } if (!p.trip) { if (!p.goal) no(p, 'has nothing to do'); const { at } = staff.spot(p.goal); if (at.distanceTo(p.at) > 0.02) no(p, 'does not go where they want to be'); if (p.floor !== p.goal.place.floor) no(p, 'on another floor than they think'); continue }
      if (!staff.trips.has(p)) no(p, 'on the way, but nobody moves them'); if (dt < 5) { p.still = p.late > 0 || abs(x - a) + abs(y - b) + abs(z - c) > 1e-4 ? 0 : p.still + dt; p.long += dt } /* (not in the one step after a pause, and not while somebody new lets the others go in first) */ most.still = max(most.still, p.still); most.trip = max(most.trip, p.long); if (p.still > STILL + 2 * STEP) no(p, `stands still on the way for ${p.still.toFixed(1)} s`)
    }
    const ways = [...staff.trips].map(p => p.trip); if (me.trip) ways.push(me.trip); for (const t of cabin.tickets) assert.ok(ways.some(w => w.ticket === t), `after ${this.t.toFixed(1)} s: a place in the lift (${t.state}) that belongs to nobody`); for (const w of staff.ways.line) assert.ok(ways.includes(w), 'somebody in the line who is not there'); assert.ok(cabin.tickets.filter(t => t.place >= 0).length <= 4); assert.deepEqual(this.said, [])
  }
  run(long, dt = () => 0.05) { for (const end = this.t + long; this.t < end;) this.step(dt()) }
  // ---- what happens in an office
  state(p = this.any(), state = ['working', 'working', 'around', 'around', 'around', 'away', 'offline'][floor(this.rnd() * 7)]) { this.feed.presence[p.soul.id] = { state }; this.staff.sync() }
  /** Somebody goes to somebody: to the floor to which they go already, or to any other. */
  visit(p, near = this.rnd() < 0.5) { const { staff, plan } = this, l = near && p.goal?.place ? plan.floors[p.goal.place.floor]?.seats.filter(id => id && id !== p.soul.id) ?? [] : []; if (p.visit && !p.visit.fixed) p.visit = null; staff.visit(p, l.length ? this.any(l) : this.any([...plan.seats.keys()]), { long: this.rnd() * 12 }) }
  way(p = this.any([...this.staff.trips])) { if (p && !p.remote) this.visit(p) }
  errand() { const { staff, me } = this, p = this.any(); if (me.trip) return; if (this.rnd() < 0.5) { me.floor = floor(this.rnd() * (this.tower.floors + 1)); me.pos.set(-4 + this.rnd() * 8, me.floor * RISE, 7.8) } if (staff.over(p, () => {})) this.asked.set(p, this.t + this.rnd() * 25) }
  wait() { const l = Array.from({ length: floor(this.rnd() * 5) }, () => this.any().soul.id); this.stage.office.waits.mine = l.map((from, i) => ({ id: `w${this.t}-${i}`, from })); this.staff.line(this.stage.office.waits.mine) }
  bell() { const f = this.plan.floors.findIndex(q => q.hall === 'canteen'); if (f >= 0) this.staff.lunch(f, 20 + this.rnd() * 80) }
  // whoever has the house open steers themselves, from where they are; later they stop
  steer(p = this.any()) { const { x, y, z } = p.at; for (let i = 0; i < 3; i++) this.staff.steer({ person: p.soul.id, p: [min(X1 - 1, x + i * 0.2), y, max(Z0 + 1, z), 0], do: p.lift === undefined ? 'walk' : 'ride', f: p.floor }); this.asked.set(p, this.t + this.rnd() * 20) }
  ride() { const { me, staff } = this; if (me.trip) return; const f = floor(this.rnd() * (this.tower.floors + 1)); if (f === me.floor) return; me.trip = staff.ways.go({ floor: me.floor, x: -3, z: 7.8 }, { floor: f, x: -3, z: 7.8 }, { first: true }); me.floor = f; me.pos.set(-3, f * RISE, 7.8) }
  // somebody goes for good, comes, or has another team: only as long as the house has the same floors (else the page opens again, main.js)
  staffing() {
    const { feed, plan, staff } = this, r = this.rnd(), old = feed.people, p = this.any(old.filter(p => p.id !== 'you')); feed.people = r < 0.35 ? old.filter(q => q !== p) : r < 0.7 ? [...old, { ...p, id: `new-${floor(this.t * 100)}`, name: 'New Here', kind: 'human', owner: null }] : old.map(q => q === p ? { ...p, wing: this.any(old).wing } : q)
    const now = planOf(feed); if (now.sign !== plan.sign) { feed.people = old; return } now.floors.forEach((f, i) => { plan.floors[i].seats = f.seats }); staff.reseat(now.seats)
  }
  /** Another floor is there, as grow.js puts it on: the garden and everybody in it go up, and whoever is on the way there is there at once. */
  grow(hall) {
    const { feed, plan, tower, staff, people, me } = this, old = tower.floors; feed.flight.built.push({ n: old, hall }); const now = planOf(feed), q = now.floors[old]; assert.equal(q.hall, hall); plan.floors.push(q); const [roof] = tower.byFloor[old], n = tower.floors = old + 1; roof.floor = n; roof.data[2] = n * RISE
    const place = { ...this.place(q, old), id: tower.places.length }; tower.byFloor.splice(old, 0, [place]); tower.places.push(place); this.look(); for (const p of people.all) if (p.trip || p.remote) { if (!p.remote && (p.floor === old || p.goal?.place?.floor === old + 1)) staff.put(p) } else if (p.floor === old) { p.floor++; p.at.y += RISE } if (me.floor === old) { me.floor++; me.pos.y += RISE }
  }
  // the page was in a tab that nobody saw: the clock of the office went on, the house did not
  pause(minutes, step) { this.link.now += minutes * 60_000; if (step) this.step(minutes * 60) }
  chance() {
    for (const [p, t] of this.asked) if (this.t > t) { this.asked.delete(p); if (p.gone) continue; if (p.remote) this.staff.steer({ person: p.soul.id, on: false }); else this.staff.back(p) }
    const r = this.rnd(); if (r < 0.3) this.way(); else if (r < 0.52) this.state(); else if (r < 0.68) this.visit(this.any()); else if (r < 0.76) this.errand(); else if (r < 0.82) this.wait(); else if (r < 0.88) this.steer(); else if (r < 0.92) this.ride(); else if (r < 0.95) this.staffing(); else if (r < 0.965) this.look(this.rnd() < 0.7); else if (r < 0.985) this.bell(); else this.pause(this.rnd() * 40, this.rnd() < 0.2)
  }
}
test(`${HOURS} hours in the house, and all the time something happens to somebody: nobody gets lost or stuck, and nothing breaks`, () => {
  const day = new Day(), kinds = [() => 0.05, () => 0.5, () => 0.25, () => 1 / 120 + day.rnd() * 0.04, () => 0.02 + day.rnd() * (STEP - 0.02)]; try {
    assert.ok(day.tower.floors >= 7); assert.ok(day.staff.by.size > 60); let next = 0, dt = kinds[1], left = 0; while (day.t < HOURS * 3600) { if (left-- <= 0) { dt = day.any(kinds); left = 200 + day.rnd() * 800 } if (day.t > next) { day.chance(); next = day.t + day.rnd() * 6 } if (day.t > HOURS * 1800 && day.plan.floors.length === 8) { day.way(); day.grow('arcade') } day.step(dt()) }
  } finally { day.over() }
})
test('whoever is in the lift and wants to go somewhere else now rides there: no error, no jump, and nobody waits for them', () => {
  for (const leg of ['wait', 'in', 'ride', 'out']) for (const near of [true, false]) {
    const day = new Day({ halls: ['pool'] }), { staff, tower } = day; try {
      day.run(1); const p = staff.by.get([...day.plan.seats.keys()].find(id => id !== 'you' && day.plan.seats.get(id).f === 0)), on = f => day.plan.floors[f].seats.filter(Boolean); p.state = 'working'; p.visit = null; staff.aim(p, true); staff.visit(p, on(3)[0], { long: null }); for (let k = 0; k < 2000 && p.trip?.leg !== leg; k++) day.step(1 / 30); assert.equal(p.trip.leg, leg)
      p.visit = null; const f = near ? 3 : 1; staff.visit(p, on(f)[1], { long: null }); let from = p.at.clone(); for (let k = 0; k < 3000 && p.trip; k++) { day.step(1 / 30); assert.ok(from.distanceTo(p.at) < 0.75, `${leg}: a jump of ${from.distanceTo(p.at).toFixed(2)} m`); from = p.at.clone() }
      assert.equal(p.trip, null, `${leg}: arrives`); assert.equal(p.floor, f); assert.equal(p.goal.visit, on(f)[1]); assert.equal(tower.cabin.tickets.filter(t => t.place >= 0 && ![...staff.trips].some(q => q.trip.ticket === t)).length, 0)
    } finally { day.over() }
  }
})
test('a ping finds whoever walks about with their own keys: where they stand, on whatever floor, and not at the desk that they left', async () => {
  const { Office: House } = await import('../public/house/office.js'), day = new Day(), { staff, stage, plan, me } = day, yaw = 0.3
  try {
    day.step(0.05); const p = [...staff.by.values()].find(q => q.floor === 0 && !q.trip), desk = staff.desk(p.soul.id), office = Object.assign(Object.create(House.prototype), { stage, link: day.link, waits: null }); stage.house.n = day.tower.floors; stage.people = Object.assign(day.people, { staff }); stage.game.yaw = yaw
    // (they went away from their desk by themselves: once on their own floor, once on the floor of a hall. Their goal from before still says "at my desk")
    for (const f of [desk.place.floor, plan.floors.findIndex(q => q.kind === 'hall')]) {
      const [x, z] = staff.ways.around(day.tower.byFloor[f][0], 3.2, 2.6 + MID, 1)[0]; for (let i = 0; i < 60; i++) { staff.steer({ person: p.soul.id, p: [x, f * RISE, z - MID, 0], do: 'stand', f }); day.step(0.05) } assert.ok(p.remote && p.floor === f && Math.hypot(p.at.x - x, p.at.z + MID - z) < 0.2)
      Object.assign(me, { floor: f }); me.pos.set(LIFT.x, f * RISE, 7); for (const t of [office.target({ person: p.soul.id }), office.beside(p)]) { assert.equal(t.floor, f); const far = Math.hypot(t.x - p.at.x, t.z - p.at.z); assert.ok(far > 0.6 && far < 2.3, `${far.toFixed(2)} m from them`) }
    }
  } finally { day.over() }
})
test('what goes wrong for one person stops nobody else: they sit at their desk again and go on from there', () => {
  const day = new Day({ halls: ['pool'] }), { staff, said } = day; try {
    day.run(1); const [a, b, c] = [...staff.by.values()], ids = [...day.plan.seats.keys()].filter(id => id !== 'you'); for (const [p, i] of [[a, 40], [b, 41], [c, 42]]) staff.visit(p, ids[i], { long: null }); assert.ok(a.trip && b.trip && c.trip); a.trip.step = () => { throw new Error('a mistake') }; const { goal } = staff; staff.goal = function (p, now) { if (p === c && this.bad) throw new Error('another one'); return goal.call(this, p, now) }
    staff.update(0.05); assert.equal(said.length, 1); assert.match(said[0], /a mistake/); said.length = 0; const d = staff.desk(a.soul.id); assert.equal(a.trip, null); assert.ok(a.at.distanceTo(staff.spot({ place: d.place, i: d.i }).at) < 0.01, 'at their desk'); assert.ok(!staff.trips.has(a)); assert.equal(b.goal.visit, ids[41]); day.run(120); assert.equal(b.trip, null, 'the others went on')
    c.visit = null; staff.bad = true; staff.sync(); assert.match(said.join(), /another one/); said.length = 0; staff.bad = false; assert.equal(c.trip, null); staff.visit(a, ids[43], { long: null }); assert.ok(a.trip); day.run(120); assert.equal(a.goal.visit, ids[43]); assert.equal(a.trip, null, 'and they go wherever they want to go')
  } finally { day.over() }
})
test('a part of the picture that breaks rests for half a second, longer each time, and after one good picture all is forgotten', () => {
  const { error } = console, said = []; console.error = (...l) => said.push(l); try {
    let bad = true, ran = 0; const l = parts({ first() { if (bad) throw new Error('no') }, second() { ran++ } }), [p] = l; each(l); assert.equal(p.rest, REST); assert.equal(ran, 1, 'the next part does not notice'); const again = () => { const { rest } = p; for (let i = 0; i <= rest; i++) each(l) }; again(); assert.equal(p.rest, 2 * REST); again(); assert.equal(p.rest, 4 * REST)
    bad = false; again(); assert.equal(p.rest, 0); each(l); bad = true; each(l); assert.equal(p.rest, REST, 'as if it had never been'); for (let i = 0; i < 20; i++) { p.rest = 0; each(l) } assert.ok(p.rest <= REST * 128); assert.equal(said.length, 6, 'the console is not full of it')
  } finally { console.error = error }
})
