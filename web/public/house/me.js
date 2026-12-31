// SPDX-License-Identifier: Apache-2.0
// You, in the house: one of the office robots. It walks around the tables, sits down wherever there is a seat, and takes the lift.
// Other parts of the office know it as they know the one in the Tower (office/me.js), so it has the same names for the same things.
//   mode: 'walk' | 'sit' | 'path' (a few steps to a chair and the hop down from it) | 'trip' (on its own way, also with the lift) | 'play' (something of a hall moves it: how)
//   car: it sits in one of the small cars (cars.js). Then the same keys, taps and trips drive that
import * as T from 'three/webgpu'
import { Aside } from './aside.js'
import { BODY, MIRROR_AT, RISE, X0, X1, Z0, Z1, hardOf, landOf, leap, nearest, onto, route, standable } from './plan.js'
import { OUT } from './ways.js'
const { sin, atan2, hypot, max, min, PI, floor, round, exp } = Math, TAU = PI * 2, wrap = a => a - floor(a / TAU + 0.5) * TAU, clamp = (x, a, b) => max(a, min(b, x)), smooth = t => t * t * (3 - 2 * t)
const WIDE = 0.34, FALL = 15.7, STEP = 0.06 // (so much lower than its top one's feet may be, and one is on it)
const lists = {}, hard = kind => lists[kind] ??= hardOf(kind)
export class Me {
  constructor(stage, id, f) {
    const house = stage.house; Object.assign(this, { stage, house, tower: house, floors: house.floors, pos: new T.Vector3(), v: [0, 0], turn: 0, mode: 'walk', jump: 0, rise: 0, speed: 0, real: 0, steps: 0, busy: 0, act: null, press: 0, flies: false, load: null, trip: null, up: 0, asked: 0, soft: false, car: null, climbs: null })
    const r = this.robot = stage.kit.make(id); stage.scene.add(r.group); r.group.traverse(o => o.layers.enable(6))
    // what others hide when somebody wears something on their back: here nobody flies, so there is nothing
    this.pack = new T.Group(); this.back = { group: new T.Group(), update() {} }; this.at(f, ...OUT, PI / 2); this.feel('happy')
  }
  feel(m, long) { this.robot.feel(m, long) }
  room(f) { return this.house.byFloor[clamp(f, 0, this.floors)][0] }
  kind(f) { return this.room(f).kind }
  /** Stand on floor f at x, z. */
  at(f, x, z, turn = 0) { this.leaves(); Object.assign(this, { floor: clamp(f, 0, this.floors), turn, v: [0, 0], speed: 0, real: 0, mode: 'walk', jump: 0, rise: 0, rides: false }); this.trip?.drop?.(); this.trip = null; this.pos.set(x, this.floor * RISE, z); this.on = this.inRoom = this.room(this.floor); this.up = this.ground(x, z); this.robot.place(x, z, turn, this.high(this.floor) + this.up); return this }
  /** It is not in the car any more, whatever comes now. */
  leaves() { this.climbs = null; if (this.car) this.stage.cars.left(this) }
  // how high the boards of a floor are in the picture (the floors over an open one hang higher); f may lie between two floors
  high(f, y = f * RISE) { return y + this.house.raised(f) }
  // ---- where one may stand
  /** Pushes a point that is `wide` wide out of everything that is hard on floor f. */
  settle(f, x, z, wide = WIDE, feet = 0) {
    for (let k = 0; k < 3; k++) {
      let hit = false; x = clamp(x, X0 + wide, X1 - 0.12 - wide); z = clamp(z, Z0 + wide, Z1 - 0.3 - wide)
      for (const [x0, z0, x1, z1, tall] of hard(this.map(f))) {
        if (tall <= feet + STEP || x <= x0 - wide || x >= x1 + wide || z <= z0 - wide || z >= z1 + wide) continue; const dx = x - clamp(x, x0, x1), dz = z - clamp(z, z0, z1), d = hypot(dx, dz); if (d >= wide) continue; hit = true
        if (d > 1e-4) { x += dx / d * (wide - d); z += dz / d * (wide - d); continue } const a = [x - x0, x1 - x, z - z0, z1 - z], i = a.indexOf(min(...a)); if (i === 0) x = x0 - wide; else if (i === 1) x = x1 + wide; else if (i === 2) z = z0 - wide; else z = z1 + wide
      } if (!hit) break
    } return [x, z]
  }
  free(f, x, z, wide = BODY) { return this.settle(f, x, z, wide) }
  /** So far it is from x, z to whatever is hard there, or to the wall. feet: so high they are, and what is lower is not in the way. */
  gap(f, x, z, feet = 0) { let d = min(x - X0, X1 - x, z - Z0, Z1 - 0.2 - z); for (const [x0, z0, x1, z1, tall] of hard(this.map(f))) if (!(tall <= feet + STEP)) d = min(d, hypot(x - clamp(x, x0, x1), z - clamp(z, z0, z1))); return d }
  /** Where one goes when somebody points at x, z: there, or beside what stands there. A pot leaves no room before the wall, and behind a counter there is no way in: then it is the next place where one really fits. null: there is none (out on the water). */
  fits(f, x, z) { const kind = this.map(f), [a, b] = this.settle(f, x, z); if (standable(kind, a, b)) return [a, b]; const q = nearest(kind, a, b); return q && hypot(q[0] - a, q[1] - b) < 0.3 && this.gap(f, a, b) > BODY - 0.02 ? [a, b] : q }
  /** The name of the net of ways of floor f, with what people have put beside their desks (desk.js). */
  map(f = this.floor) { return this.stage.desk?.map(this.room(f)) ?? this.kind(f) }
  // the boards of the roof, the steps of a hall, the round step before the mirror; and what one has jumped on: a low table, a bench (their boxes in plan.js say how high they are)
  ground(x, z, feet = 0) {
    const kind = this.kind(this.floor); let y = max(landOf(kind).ground?.(x, z) ?? 0, kind !== 'roof' && !kind.startsWith('hall-') && hypot(x - MIRROR_AT.x, z - MIRROR_AT.z) < MIRROR_AT.r ? 0.08 : 0)
    this.soft = false; if (!(feet > 0.2)) return y; let on = false; const top = wide => { for (const [x0, z0, x1, z1, tall, soft] of hard(this.map())) if (tall > y && tall <= feet + STEP && x > x0 - wide && x < x1 + wide && z > z0 - wide && z < z1 + wide && min(x1 - x0, z1 - z0) > 0.2 /* (nobody stands on a net) */) { y = tall; this.soft = !!soft; on = true } }
    // (between two things that leave no room for one's feet nobody falls down: one stands on both)
    top(0.08); if (!on) { const [a, b] = this.settle(this.floor, x, z, BODY); if (this.gap(this.floor, a, b) < BODY - 0.05) top(BODY) } return y
  }
  // ---- walking. go: which way, x and z of the world, 0 to 1 long
  walk(dt, go, run) {
    if (this.car) { this.stage.cars.drive(this, dt, go, run); return }
    const { pos, robot: r } = this, l = hypot(...go), fast = run ? 5.2 : 2.7, k = 1 - exp(-dt * (l > 0.05 ? 9 : 12)); this.v[0] += (go[0] * fast - this.v[0]) * k; this.v[1] += (go[1] * fast - this.v[1]) * k; const s = this.speed = hypot(...this.v)
    if (s > 0.02) {
      let x = pos.x + this.v[0] * dt, z = pos.z + this.v[1] * dt, tight = false
      for (const p of this.stage.people.all) { if (p.floor !== this.floor || p.you || p.lift !== undefined || p.spot?.lie) continue; const dx = x - p.at.x, dz = z - p.at.z, d = hypot(dx, dz), room = p.sits ? 0.58 : 0.8 * (1 - 0.44 * this.press); if (d < room && d > 1e-3) { tight ||= !p.sits; x = p.at.x + dx / d * room; z = p.at.z + dz / d * room } }
      const feet = this.up + this.jump; if (this.stage.cars && feet < 0.6) [x, z] = this.stage.cars.keep(this, x, z); let [a, b] = this.settle(this.floor, x, z, WIDE, feet)
      // (nothing pulls one with one jerk: down from a table one gets beside it. But whoever only runs and jumps against something does not get into it)
      const down = this.jump > 0 && this.settle(this.floor, pos.x, pos.z, WIDE, feet), off = hypot(a - pos.x, b - pos.z), most = down && hypot(down[0] - pos.x, down[1] - pos.z) > 0.02 ? dt * 4 : s * dt + 0.1; if (off > most) { a = pos.x + (a - pos.x) * most / off; b = pos.z + (b - pos.z) * most / off }
      // (and where two things leave no room between them one does not get in)
      const room = this.gap(this.floor, a, b, feet); if (room < BODY - 0.05 && room <= this.gap(this.floor, pos.x, pos.z, feet)) { a = pos.x; b = pos.z }
      const real = this.real = hypot(a - pos.x, b - pos.z) / max(dt, 1e-4); this.press = clamp(this.press + (tight && real < s * 0.4 ? dt * 2.4 : -dt * 1.6), 0, 1) // (between two colleagues one squeezes through)
      pos.x = a; pos.z = b; if (l > 0.05) this.turn += wrap(atan2(this.v[0], this.v[1]) - this.turn) * (1 - exp(-dt * 11)); this.steps += min(s, real) * dt; if (this.steps > 0.74) { this.steps = 0; this.stage.noise?.step(this) }
    } else this.real = 0
    // in the air, on the ground, or on something low; and over an edge of that one falls
    this.asked = max(0, this.asked - dt); const feet = this.up + this.jump, g = this.ground(pos.x, pos.z, feet); if (this.jump > 0 || this.rise || this.up - g > 0.14) {
      this.rise -= FALL * dt; const y = feet + this.rise * dt; this.up = g; this.jump = max(0, y - g); if (!this.jump) {
        // down again. From something soft up once more, and higher with each jump that comes at the right moment
        const v = -this.rise, more = this.asked > 0; this.rise = this.asked = 0; r.hop(-0.7); if (this.soft && (more || v > 2)) { this.rise = more ? min(7.4, max(4.8, v * 1.14)) : v * 0.6; this.jump = 0.001; r.hop(0.7); if (more) this.feel('joy', 2); this.stage.noise?.boing?.(this, v) } else if (more) this.hop(); else this.stage.noise?.land(this)
      }
    } else this.up += (g - this.up) * (1 - exp(-dt * 13))
    if (this.busy > 0) this.busy -= dt; else this.act = null
    if (!(this.busy > 0)) { if (s > 0.35 && this.real > 0.15) r.play(this.load ? 'smackwalk' : 'walk', { speed: clamp(s / 1.75, 0.6, 2.4) }); else r.play(this.load ? 'pongready' : 'idle') }
    r.tiltTo = clamp(wrap(atan2(this.v[0], this.v[1]) - this.turn) * -0.12, -0.12, 0.12) * (s > 0.5 ? 1 : 0); this.show(pos.y + this.jump + this.up)
  }
  show(y) { const { robot: r, pos } = this; r.at.set(pos.x, y + this.house.raised(this.trip && this.rides ? this.trip.floor : this.floor), pos.z); r.group.rotation.set(0, this.turn, 0) }
  hop() { if (this.car) { this.stage.cars.horn(); return } if (this.mode === 'play') { this.how.press?.(this); return } if (this.jump) this.asked = 0.18; if (this.jump || this.mode !== 'walk') return; this.rise = 4.2; this.jump = 0.001; this.robot.hop(0.6); this.stage.noise?.hop(this) }
  // ---- on a chair. how: what it does there. One goes to its free side first, and hops on it from there; from: { x, z }: it came with a leap of its own and sits already, and there it gets out again
  // side: [x, z], from where one gets on it (a car stands anywhere)
  sit(at, turn, how = 'type', from = null, side = null) {
    this.leaves(); const { pos } = this, map = this.map(), q = { x: at.x, z: at.z, turn }, door = from ? [from.x, from.z] : side ?? onto(map, q) ?? [pos.x, pos.z]
    if (!from && this.up < 0.25 /* (from a table one hops straight over) */ && hypot(door[0] - pos.x, door[1] - pos.z) > 0.3 && hypot(at.x - pos.x, at.z - pos.z) > 0.3) { this.chair = null; this.mode = 'path'; this.path = { way: route(map, pos.x, pos.z, ...door), then: () => { const { climbs } = this; this.sit(at, turn, how, null, side); this.climbs = climbs } }; return }
    this.mode = 'sit'; this.chair = { at: at.clone(), turn, how, out: from && door, from: pos.clone().setY(pos.y + this.up), t: from ? 1 : 0, long: 0.3 + 0.2 * hypot(at.x - pos.x, at.z - pos.z), high: leap(q, [pos.x, pos.z]) }; this.v = [0, 0]; this.speed = this.real = 0; this.jump = this.rise = 0; this.robot.hop(0.5); this.feel(how === 'type' ? 'happy' : 'content', 3); this.stage.noise?.hop(this) }
  work(dt) {
    const c = this.chair, { robot: r, pos } = this, was = c.t; c.t = min(1, c.t + dt / c.long); const k = smooth(c.t); this.turn += wrap(c.turn - this.turn) * (1 - exp(-dt * 9)); pos.set(c.from.x + (c.at.x - c.from.x) * k, this.floor * RISE, c.from.z + (c.at.z - c.from.z) * k); r.tiltTo = 0; this.show(c.from.y + (c.at.y - c.from.y) * k + sin(c.t * PI) * c.high)
    if (was < 1 && c.t >= 1) { r.hop(-0.7); this.stage.noise?.land(this); if (this.climbs) { this.stage.cars.enter(this, this.climbs); return } } if (this.busy > 0) this.busy -= dt; else { this.act = null; r.play(c.t < 0.7 ? 'idle' : c.how, { speed: c.how === 'type' ? 1 : 0.8, fade: 0.2 }) }
  }
  /** Up again, and down on the free side of the chair. go: the direction in which one wants to walk on. */
  stand(go = null) {
    const c = this.chair, { x, z } = c.at, q = { x, z, turn: c.turn }, to = c.out ?? onto(this.map(), q, go && hypot(...go) > 0.3 ? [x + go[0] * 2, z + go[1] * 2] : null) ?? [c.from.x, c.from.z]; this.path = { from: [this.pos.x, c.at.y, this.pos.z], to, t: 0, long: 0.3 + 0.2 * hypot(to[0] - x, to[1] - z), high: leap(q, to) }; this.mode = 'path'; this.up = 0; this.robot.hop(0.6); this.stage.noise?.hop(this)
  }
  follow(dt) {
    const p = this.path, { pos, robot: r } = this, face = (x, z) => { if (hypot(x, z) > 0.05) this.turn += wrap(atan2(x, z) - this.turn) * (1 - exp(-dt * 11)) }
    // a few steps to the free side of a chair
    if (p.way) { let left = dt * 2.6; while (left > 0 && p.way.length) { const [x, z] = p.way[0], d = hypot(x - pos.x, z - pos.z); face(x - pos.x, z - pos.z); if (d > left) { pos.x += (x - pos.x) * left / d; pos.z += (z - pos.z) * left / d; left = 0 } else { pos.x = x; pos.z = z; left -= d; p.way.shift() } } r.play('walk', { speed: 1.4 }); this.up = this.ground(pos.x, pos.z); this.show(pos.y + this.up); if (!p.way.length) { this.mode = 'walk'; p.then() } return }
    p.t = min(1, p.t + dt / p.long); const k = smooth(p.t), [x0, y0, z0] = p.from, x = x0 + (p.to[0] - x0) * k, z = z0 + (p.to[1] - z0) * k, y = this.floor * RISE; face(p.to[0] - x0, p.to[1] - z0); this.up = this.ground(p.to[0], p.to[1]); pos.set(x, y, z); r.play('idle', { fade: 0.12 }); this.show(y0 + (y + this.up - y0) * k + sin(p.t * PI) * p.high); if (p.t >= 1) { this.mode = 'walk'; this.v = [0, 0]; this.chair = null; r.hop(-0.7); this.stage.noise?.land(this) }
  }
  // ---- something of a hall has it: a ring on the water, a machine. how.step(dt, me, go) moves it, how.press(me): the key to jump, how.over(me): it is let go
  play(how) { this.leaves(); this.trip?.drop?.(); Object.assign(this, { trip: null, mode: 'play', how, v: [0, 0], speed: 0, real: 0, jump: 0, rise: 0, rides: false }); this.robot.tiltTo = 0 }
  // ---- on its own way (ways.js): around the tables, with the lift from floor to floor. True: it is there
  go(way, to) { if (!way.car) this.leaves(); this.climbs = null; this.trip?.drop?.(); Object.assign(this, { trip: way, to, mode: 'trip', jump: 0, rise: 0, up: 0, rides: false, chair: null }) }
  /** From where a way begins: from here, or down from what one sits or stands on. */
  get here() { const { floor, pos, up, chair, mode, turn, car } = this; if (car) { const { cars } = this.stage, at = cars.seat(car); return { floor, x: at.x, z: at.z, y: at.y, seat: { x: at.x, z: at.z, turn, out: cars.side(car) } } } const sits = mode === 'sit', high = sits ? chair.at.y : floor * RISE + up; return { floor, x: pos.x, z: pos.z, ...((sits || up > 0.2) && { y: high, seat: { x: pos.x, z: pos.z, turn } }) } }
  journey(dt) {
    if (this.car) return this.hauls(dt); const t = this.trip, { pos, robot: r } = this, was = this.floor, a = this.beware(t, dt); t.step(dt * a.slow); pos.copy(t.at); pos.x += a.x; pos.z += a.z; if (t.turn !== null) this.turn = t.turn; this.rides = ['in', 'ride', 'out', 'glide', 'head'].includes(t.leg); this.floor = clamp(round(t.floor), 0, this.floors); this.on = this.inRoom = this.room(this.floor); this.speed = this.real = t.v; r.tiltTo = 0; if (was !== this.floor) this.up = this.ground(pos.x, pos.z)
    const walks = t.how === 'walk' && t.v > 0.1; if (this.busy > 0) this.busy -= dt; else this.act = null; if (walks) { this.busy = 0; r.play(t.v > 3.4 ? 'run' : 'walk', { speed: clamp(t.v / (t.v > 3.4 ? 3.4 : 1.75), 0.6, 2.2), fade: 0.14 }); this.steps += t.v * dt; if (this.steps > 0.74) { this.steps = 0; this.stage.noise?.step(this) } } else if (t.how === 'glide') r.play('sit', { speed: 0.8, fade: 0.2 }); else if (!(this.busy > 0)) r.play('idle')
    this.show(pos.y); if (!t.over) return false; const { to } = this; this.trip = null; this.rides = false; this.mode = 'walk'; this.v = [0, 0]; this.floor = to.floor; pos.y = to.floor * RISE; if (to.play) { this.on = this.inRoom = this.room(to.floor); this.play(to.play); return true } const [x, z] = this.settle(to.floor, pos.x, pos.z); pos.x = x; pos.z = z; this.on = this.inRoom = this.room(to.floor); this.up = this.ground(x, z); this.face = to.turn ?? this.turn; return true
  }
  // the same in a car: it drives there by itself
  hauls(dt) {
    const t = this.trip, { pos, car, stage: { cars } } = this; t.step(dt); this.rides = ['in', 'ride', 'out'].includes(t.leg); this.floor = clamp(round(t.floor), 0, this.floors); this.on = this.inRoom = this.room(this.floor); pos.copy(t.at); this.v = this.rides ? [0, 0] : [car.w.u, car.w.w]; if (this.busy > 0) this.busy -= dt; else this.act = null; cars.sits(this, car, dt, t.pilot && !this.rides ? [sin(car.w.turn), Math.cos(car.w.turn)] : [0, 0])
    if (!t.over) return false; this.trip = null; this.rides = false; this.mode = 'walk'; this.face = this.turn; return true
  }
  // on its own way it goes round the others, too
  beware(t, dt) { const a = this.dodge ??= new Aside(), w = t.trip, { staff, mine } = this.stage.people, map = this.map(); return !staff?.crowd_ || !['there', 'last'].includes(t.leg) || !w || t.turn === null ? a.rest(dt) : a.step(dt, w.at, t.turn, w.long - w.s, staff.crowd_(this.floor, mine), (x, z) => standable(map, x, z)) }
  /** Stops where it is. In the lift it cannot: it gets out first. */
  halt() { if (this.mode !== 'trip' || this.rides || this.trip.how === 'hop') return false; this.trip?.drop?.(); this.trip = null; this.mode = 'walk'; if (this.car) return true; this.v = [0, 0]; const [x, z] = this.settle(this.floor, this.pos.x, this.pos.z); this.pos.set(x, this.floor * RISE, z); this.up = this.ground(x, z); return true }
}
export { clamp, wrap }
