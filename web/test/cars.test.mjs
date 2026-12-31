// SPDX-License-Identifier: Apache-2.0
// The small cars (public/house/wheels.js), without a picture: they stand where nobody needs the place, they never go through anything, one always gets out of
// a corner again, and one that drives by itself arrives. On every kind of floor.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HALLS, TRACK, onRoad, roadAt } from '../public/house/halls.js'
import { Cabin } from '../public/house/cabin.js'
import { X0, X1, Z0, Z1, hardOf, landOf, nearest, onto, parksOf, route, spaces, standable, wider } from '../public/house/plan.js'
import { AXLE, KINDS, Pilot, WIDE, Wheels, carsOf, landFor } from '../public/house/wheels.js'
const { PI, abs, atan2, cos, hypot, max, min, sin } = Math, TEAMS = ['court', 'meet', 'library', 'canteen', 'tea', 'atelier', 'harbour', 'garage', 'greenhouse', 'machines', 'lab'], FLOORS = [...TEAMS, ...Object.keys(HALLS).map(k => `hall-${k}`)], DT = 1 / 60
const dice = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647
const land = way => landFor(way, hardOf(way), landOf(way).ground)
/** How deep a car is inside something that is higher than its wheels: 0 when it is right. */
function deep(w) {
  let most = 0; for (const s of [1, -1]) { const x = w.x + sin(w.turn) * AXLE * s, z = w.z + cos(w.turn) * AXLE * s; most = max(most, X0 + WIDE - x, x - X1 + WIDE, Z0 + WIDE - z, z - Z1 + WIDE); for (const b of w.land.hard) { const [x0, z0, x1, z1, tall] = b; if (b.ramp || tall <= w.y + 0.1) continue; const d = hypot(x - max(x0, min(x1, x)), z - max(z0, min(z1, z))); most = max(most, WIDE - d) } } return most
}
test('each floor has its car, before the lift, and the race track has four; none on the roof', () => {
  const l = carsOf(['tea', 'atelier', 'harbour', 'garage', 'hall-pool', 'hall-track', 'roof']); assert.deepEqual(l.map(c => c.f), [0, 1, 2, 3, 4, 5, 5, 5, 5]); assert.deepEqual(l.map(c => c.n), l.map((_, i) => i)); assert.equal(new Set(l.slice(5).map(c => c.kind.id)).size, 4); assert.equal(new Set(l.slice(0, 4).map(c => c.kind.id)).size, 4, 'neighbours have different ones')
  for (const k of KINDS) { assert.match(k.name, /^the /); assert.ok(k.line.length > 8 && k.line.length < 60) }
})
for (const way of FLOORS) test(`${way}: where the cars stand is free, and everybody still gets everywhere`, () => {
  const ways = parksOf(way); assert.ok(ways.length >= 1); for (const q of ways) { const w = new Wheels(KINDS[0], land(way), q); assert.ok(deep(w) < 0.02, `a car stands in something at ${q.x} ${q.z}: ${deep(w).toFixed(3)}`); assert.equal(standable(way, q.x, q.z), false, 'nobody walks through it'); assert.ok(nearest(way, q.x, q.z), 'one can stand beside it') }
  // from the lift to any place: also round the car
  const free = spaces(way), roll = dice(5); for (let i = 0; i < 60; i++) { const [x, z] = free[Math.floor(roll() * free.length)], l = route(way, -9.05, 7.55, x, z), end = l.at(-1); assert.ok(end && hypot(end[0] - x, end[1] - z) < 0.4, `no way to ${x} ${z}`) }
})
test('nobody can drive a car into anything, and it never stays in a corner', () => {
  for (const [n, way] of FLOORS.entries()) {
    const roll = dice(11 + n), free = spaces(wider(way, 0.46)); for (let run = 0; run < 6; run++) {
      const [x, z] = free[Math.floor(roll() * free.length)], w = new Wheels(KINDS[run % 4], land(way), { x, z, turn: roll() * PI * 2 }); let go = [0, 0], left = 0, worst = 0
      for (let i = 0; i < 60 * 14; i++) { if (i >= left) { const a = roll() * PI * 2; go = roll() < 0.12 ? [0, 0] : [sin(a), cos(a)]; left = i + 10 + roll() * 50 } if (roll() < 0.004) w.hop(2); w.step(DT, go, { run: roll() < 0.7 }); assert.ok(Number.isFinite(w.x + w.z + w.y + w.turn), way); worst = max(worst, deep(w)) }
      assert.ok(worst < 0.09, `${way}: ${worst.toFixed(3)} m inside something`)
      // from wherever it is now: in one of the eight directions it always gets away, whichever one holds
      let away = 0; const { x: x1, z: z1, turn } = w; for (let k = 0; k < 8 && away < 0.9; k++) { w.put(x1, z1, turn); for (let i = 0; i < 60 * 3; i++) w.step(DT, [sin(k * PI / 4), cos(k * PI / 4)]); away = max(away, hypot(w.x - x1, w.z - z1)) } assert.ok(away >= 0.9, `${way}: stuck at ${x1.toFixed(2)} ${z1.toFixed(2)}`)
    }
  }
})
test('a car that drives by itself arrives', () => {
  let all = 0, lost = []; for (const [n, way] of FLOORS.entries()) { const map = wider(way, 0.46), free = spaces(map), roll = dice(31 + n); for (let i = 0; i < 12; i++) { const [a, b] = [0, 1].map(() => free[Math.floor(roll() * free.length)]), w = new Wheels(KINDS[i % 4], land(way), { x: a[0], z: a[1], turn: roll() * 6 }), p = new Pilot(route(map, ...a, ...b)); let t = 0; while (!p.over && t < 30) { w.step(DT, p.go(DT, w), {}); t += DT } all++; if (hypot(w.x - b[0], w.z - b[1]) > 0.6) lost.push(`${way} ${a.map(v => v.toFixed(1))} to ${b.map(v => v.toFixed(1))}`) } } assert.ok(lost.length <= all * 0.02, `${lost.length} of ${all} did not arrive: ${lost.slice(0, 4).join('; ')}`)
})
test('it turns where one presses, goes faster when one runs, and comes to rest', () => {
  const w = new Wheels(KINDS[0], landFor('x', [], () => 0), { x: 0, z: 0, turn: 0 }), drive = (n, go, o) => { for (let i = 0; i < n; i++) w.step(DT, go, o) }; drive(60, [1, 0], {}); assert.ok(abs(w.turn - PI / 2) < 0.06, 'to the right'); const slow = w.speed; w.put(-8, 0, PI / 2); drive(60, [1, 0], { run: true }); assert.ok(w.speed > slow * 1.3); drive(150, [0, 0]); assert.ok(w.speed < 0.05)
  w.put(0, 0, 0); w.hop(2.3); let high = 0; for (let i = 0; i < 60; i++) { w.step(DT); high = max(high, w.y) } assert.ok(high > 0.12 && high < 0.5 && w.y === 0, 'a small hop')
})
test('people and other cars are in the way: nobody is driven over', () => {
  for (const kind of KINDS) { const w = new Wheels(kind, landFor('x', [], () => 0), { x: -5, z: 0, turn: PI / 2 }), p = { x: 0, z: 0.05, r: 0.27, n: 0, hit() { this.n++ } }; let near = 9; for (let i = 0; i < 160; i++) { w.step(DT, [1, 0], { run: true, posts: [p] }); for (const s of [1, -1]) near = min(near, hypot(w.x + sin(w.turn) * AXLE * s - p.x, w.z + cos(w.turn) * AXLE * s - p.z)) } assert.ok(p.n >= 1, 'it notices'); assert.ok(near > WIDE + p.r - 0.12, `${kind.id}: ${near.toFixed(2)} m from somebody`) }
})
test('the lift carries a car alone, and people again after it', () => {
  const c = new Cabin(4); const run = (n = 1, dt = 1 / 30) => { for (let i = 0; i < n * 30; i++) c.step(dt) }, man = c.ask(0, 2), car = c.ask(0, 3, { first: true, all: true }), other = c.ask(0, 2); const seen = new Set(); for (let i = 0; i < 30 * 90; i++) { c.step(1 / 30); const inside = c.tickets.filter(t => t.place >= 0); if (inside.includes(car)) assert.equal(inside.length, 1, 'nobody stands where a car is'); for (const t of [man, car, other]) { if (t.state === 'in' && !t.went) { t.went = true; c.inside(t) } if (t.state === 'out' && !t.left) { t.left = true; c.gone(t); seen.add(t) } } if (seen.size === 3) break } assert.equal(seen.size, 3, 'all three arrive'); run()
})
test('the road of the race track is closed, wide enough and free', () => {
  const { long, wide } = TRACK, l = land('hall-track'); let was = roadAt(-0.1); for (let s = 0; s < long; s += 0.1) { const q = roadAt(s); assert.ok(hypot(q.x - was.x, q.z - was.z) < 0.13, `a gap after ${s.toFixed(1)} m`); was = q; const on = onRoad(q.x, q.z); assert.ok(on.far < 0.01); for (const off of [-0.5, 0, 0.5]) { const x = q.x - cos(q.turn) * off, z = q.z + sin(q.turn) * off, w = new Wheels(KINDS[0], l, { x, z, turn: q.turn }); assert.ok(deep(w) < 0.02, `something stands on the road at ${x.toFixed(1)} ${z.toFixed(1)}`) } } assert.ok(wide > WIDE * 2)
})
void onto; void atan2
