// SPDX-License-Identifier: Apache-2.0
// The floors that a team builds together (public/house/halls.js): one gets everywhere, also down the slide and out of the water again.
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { Cabin } from '../public/house/cabin.js'
import { ARCADE, CANTEEN, CINEMA, HALLS, LONG, POOL, hallOf, holeAt, pace, result, slideLine } from '../public/house/halls.js'
import { LIFT, RISE, route, standable } from '../public/house/plan.js'
// (ways.js takes its vectors from three.js, which a page finds by its import map)
const web = new URL('../public/', import.meta.url); registerHooks({ resolve: (name, at, next) => next(name === 'three/webgpu' ? new URL('vendor/three/build/three.webgpu.js', web).href : name, at) })
const { Ways } = await import('../public/house/ways.js'), { Trip } = await import('../public/office/way.js'), { Crew } = await import('../public/house/staff.js')
const ALL = Object.entries(HALLS), made = ALL.filter(([, h]) => h.made), far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
test('every hall has a name, a dry line and something to do', () => { for (const [id, h] of ALL) { assert.match(id, /^[a-z]+$/); assert.ok(h.name && h.line.length <= 60, id); assert.ok(h.spots.length > 3, id); if (h.pic) { assert.ok(h.made); const size = statSync(new URL(`assets/house/hall-${id}.webp`, web)).size; assert.ok(size > 9000 && size < 40_000, `${id}: the picture on its card`) } assert.equal(hallOf(`hall-${id}`), h) } assert.equal(hallOf('hall-nonsense'), HALLS.plain); assert.equal(hallOf('library'), null); assert.equal(hallOf('roof'), null) })
test('a way looks at each square of a floor about once', () => {
  let seed = 7, most = 0; const any = wide => ((seed = seed * 48271 % 2147483647) / 2147483647 - 0.5) * wide
  for (const kind of ['court', ...made.map(([id]) => `hall-${id}`)]) for (let n = 0; n < 60;) { const p = [any(40), any(30), any(40), any(30)]; if (!standable(kind, p[0], p[1]) || !standable(kind, p[2], p[3])) continue; n++; route.looked = 0; route(kind, ...p); most = Math.max(most, route.looked); assert.ok(route.looked < 6208, `${kind}: ${route.looked} squares for one way`) } assert.ok(most > 500)
})
test('the ground of a hall goes up in steps that one can climb', () => {
  for (const [id, h] of made) if (h.ground) for (const q of h.spots) {
    const end = h.tail?.(q.x, q.z)?.at ?? [q.x, q.z]; let [x, z] = LIFT.out, was = h.ground(x, z); assert.equal(was, 0, `${id}: the lift stops at the floor`)
    for (const [u, v] of route(`hall-${id}`, x, z, ...end)) { const n = Math.ceil(Math.hypot(u - x, v - z) / 0.04); for (let k = 1; k <= n; k++) { const y = h.ground(x + (u - x) * k / n, z + (v - z) * k / n); assert.ok(Math.abs(y - was) < 0.16, `${id}: a wall on the way to ${q.what} ${q.x} ${q.z}`); was = y } [x, z] = [u, v] }
  }
})
test('one gets into every place to which nobody walks, and out of it again', () => {
  for (const [id, h] of made) if (h.tail) for (const q of h.spots) {
    const way = h.tail(q.x, q.z), out = h.head(q.x, q.z); if (!way) { assert.ok(standable(`hall-${id}`, q.x, q.z) || q.sit || q.what, id); assert.equal(out, null); continue }
    for (const l of [way.line, out.line]) for (let i = 0; i < l.length; i++) { assert.ok(l[i].every(Number.isFinite) && l[i][3] > 0.2 && l[i][3] < 6, `${id}: how fast`); if (i) assert.ok(far(l[i].slice(0, 3), l[i - 1].slice(0, 3)) < 14) }
    assert.ok(Math.hypot(way.line[0][0] - way.at[0], way.line[0][2] - way.at[1]) < 0.4, `${id}: it goes on where the walk ends`); assert.ok(Math.hypot(way.line.at(-1)[0] - q.x, way.line.at(-1)[2] - q.z) < 0.5); assert.ok(standable(`hall-${id}`, ...way.at) && standable(`hall-${id}`, ...out.at), id)
  }
})
test('whoever swims goes around the end of the slide, not through it', () => {
  const { tail, head, spots } = HALLS.pool, rings = spots.filter(q => q.what === 'float').map(q => [q.x, q.z]), bar = [], [p, q] = [[8.35, 2], [8.95, 4.9]]; for (let i = 0; i <= 20; i++) bar.push([p[0] + (q[0] - p[0]) * i / 20, p[1] + (q[1] - p[1]) * i / 20])
  const near = (l, x, z) => Math.min(...l.map(([a, b]) => Math.hypot(a - x, b - z))), wet = l => l.filter(([, y, z]) => y < POOL.water && z > 2.5), places = [...rings]; for (let x = -2.9; x < 14.2; x += 0.6) for (let z = 2.3; z < 9.3; z += 0.5) places.push([x, z])
  let bent = 0; for (const [x, z] of places) for (const l of [wet(tail(x, z).line).slice(3), wet(head(x, z).line)]) {
    const [a, b] = [l[0], l.at(-1)], least = Math.min(0.9, near(bar, a[0], a[2]), near(bar, b[0], b[2])); if (l.length > 2) bent++
    for (let i = 1; i < l.length; i++) for (let k = 0; k <= 20; k++) assert.ok(near(bar, l[i - 1][0] + (l[i][0] - l[i - 1][0]) * k / 20, l[i - 1][2] + (l[i][2] - l[i - 1][2]) * k / 20) > least - 0.02, `through the slide, ${x.toFixed(1)} ${z.toFixed(1)}`)
  }
  assert.ok(bent > 50); assert.ok(head(11.7, 5.6).line.length > 6, 'the ring at the right has the slide between itself and the ladder'); assert.equal(head(0.4, 4.4).line.length, 5, 'and who sits beside the ladder has it not')
})
test('somebody goes from the lift down the slide, and later back to their floor', () => {
  const kinds = ['library', 'hall-pool'], cabin = new Cabin(0), building = { cabin, byFloor: [...kinds, 'roof'].map(kind => [{ kind }]) }, ways = new Ways(building), run = w => { let t = 0, high = 0; const how = new Set(); while (!w.over && t < 90) { w.step(1 / 30); cabin.step(1 / 30); t += 1 / 30; how.add(w.how); high = Math.max(high, w.at.y); assert.ok(Number.isFinite(w.at.x + w.at.y + w.at.z)) } assert.ok(w.over, 'it arrives'); return { t, how, high } }
  const goal = HALLS.pool.spots.find(q => q.what === 'float'), there = ways.go({ floor: 0, x: 0, z: 1 }, { floor: 1, x: goal.x, z: goal.z }), a = run(there); assert.ok(a.how.has('glide') && a.how.has('lift')); assert.ok(a.high > RISE + POOL.tower.y - 0.3); assert.ok(far([there.at.x, there.at.y, there.at.z], [goal.x, RISE + POOL.float, goal.z]) < 0.5)
  const back = ways.go({ floor: 1, x: there.at.x, z: there.at.z }, { floor: 0, x: 0, z: 1 }), b = run(back); assert.ok(b.how.has('glide')); assert.ok(far([back.at.x, back.at.y, back.at.z], [0, 0, 1]) < 0.3); assert.equal(cabin.riders?.length ?? 0, 0)
})
test('the slide goes down all the way and gets faster', () => { const l = slideLine(); assert.ok(l.length > 30); for (let i = 1; i < l.length; i++) { assert.ok(l[i][1] <= l[i - 1][1] + 1e-6, `point ${i}`); assert.ok(l[i][3] >= l[i - 1][3] - 1e-6) } })
test('in the cinema everybody sits on the step of their row, and nobody on somebody else', () => {
  const l = HALLS.cinema.spots.filter(q => q.what === 'film'), { rows, block, stage } = CINEMA; assert.equal(l.length, 32); assert.equal(new Set(l.map(q => `${q.x.toFixed(2)} ${q.z.toFixed(2)}`)).size, 32)
  for (const q of l) { const r = rows.findIndex(z => Math.abs(z - q.z) < 0.5); assert.ok(r >= 0); assert.ok(Math.abs(HALLS.cinema.ground(q.x, q.z) - r * block.rise) < 1e-6, `row ${r}`); assert.ok(q.x > block.x0 && q.x < block.x1 && q.z > stage.z1); assert.ok(Math.abs(Math.abs(q.turn) - Math.PI) < 1e-6, 'they look at the screen') }
})
test('nine holes: from the left to the right, and each row nearer and lower than the one behind it, like nine keys', () => {
  const l = Array.from({ length: 9 }, (_, i) => holeAt(i)), { x, z, w, d } = ARCADE.whack; l.forEach(([a, b, c], i) => { assert.ok(Math.abs(a - x) < w / 2 - 0.2 && Math.abs(c - z) < d / 2 - 0.1, `hole ${i} is on the table`); if (i % 3) assert.ok(a > l[i - 1][0] + 0.5); if (i > 2) { assert.ok(c > l[i - 3][2] + 0.4); assert.ok(b < l[i - 3][1]) } })
})
test('the bugs get faster and more, but one can always hit them; and each miss makes new ones', () => {
  let was = pace(0); for (let i = 1; i <= 20; i++) { const p = pace(i / 20); assert.ok(p.stay < was.stay && p.next < was.next && p.most >= was.most); assert.ok(p.stay > 0.5 && p.next > 0.3 && p.most <= 4); was = p } assert.equal(LONG, 10)
  assert.deepEqual(result({ score: 12, missed: 1, broken: 2 }, 9), { score: 12, fresh: 5, first: true, best: 12 }); assert.deepEqual(result({ score: 9, missed: 0, broken: 0 }, 9), { score: 9, fresh: 0, first: false, best: 9 })
})
test('a way to where one already stands is no way: nobody moves, and nothing breaks', () => {
  const p = { x: 3, y: 6.5, z: -2, place: null, how: 'walk' }, out = { set(...at) { this.at = at; return this } }
  for (const [l, at] of [[[p], [3, 6.5, -2]], [[p, { ...p, x: 3.01 }], [3, 6.5, -2]], [[], [0, 0, 0]]]) { const t = new Trip(l, 1); assert.ok(t.over); assert.equal(t.long, 0); for (const s of [0, 0.3]) { t.point(s, out); assert.deepEqual(out.at, at) } t.step(1 / 30); assert.deepEqual(t.at.toArray(), at); assert.equal(t.turn, null) }
})
test('at the long table one sits at both sides of the belt, which comes out of the fire and ends in the box', () => {
  const { table: t, belt: b, oven: o, end: e, seats } = CANTEEN, l = HALLS.canteen.spots.filter(q => q.what === 'lunch' && Math.abs(q.z - t.z) < 2); assert.equal(l.length, 16); assert.equal(new Set(l.map(q => `${q.x.toFixed(2)} ${q.z.toFixed(2)}`)).size, 16)
  for (const q of l) { assert.ok(q.x > t.x0 + 0.5 && q.x < t.x1 - 0.5); assert.equal(q.y ?? q.sit, seats.y); assert.ok(Math.sign(Math.cos(q.turn)) === Math.sign(t.z - q.z), 'they look at their plate'); assert.ok(l.every(w => w === q || Math.hypot(w.x - q.x, w.z - q.z) > 1.2), 'room for the arms') }
  assert.ok(b.x0 < o.x + o.mouth && b.x0 > o.x, 'out of the fire'); assert.ok(b.x1 > e.x - e.w / 2 && b.x1 < e.x + e.w / 2, 'into the box'); assert.ok(b.y > t.y && b.y < t.y + 0.15)
})
test('the bell: whoever is on a break comes, each to a seat of their own, and goes again when the time is over', () => {
  const kinds = ['library', 'hall-canteen', 'roof'], byFloor = kinds.map((kind, f) => [{ id: f, kind, floor: f, A: 0, data: [] }]), crew = Object.assign(Object.create(Crew.prototype), { t: 10, by: new Map(), taken: new Map(), trips: new Set(), plan: { seats: new Map(), floors: [] }, link: { now: 0 }, people: {}, tower: { byFloor, floors: 2 } }), place = byFloor[1][0], went = []
  crew.spots = p => HALLS[p.kind.slice(5)]?.spots ?? []; crew.desk = () => ({ place: byFloor[0][0], i: 0 }); crew.put = crew.send = p => went.push(p); crew.seen = () => true
  const add = (id, state, more) => crew.by.set(id, { soul: { id }, state, goal: { key: 'x' }, ...more }); for (let i = 0; i < 24; i++) add(`p${i}`, 'around'); add('busy', 'working'); add('guest', 'around', { visit: { key: 'v' } }); add('far', 'around', { remote: {} })
  crew.lunch(1, 60); const came = went.filter(p => p.goal.meal === 1), all = HALLS.canteen.spots.filter(q => q.what === 'lunch').length; assert.equal(came.length, all, 'as many as there are seats'); assert.equal(new Set(came.map(p => p.goal.i)).size, all); assert.ok(came.every(p => HALLS.canteen.spots[p.goal.i].what === 'lunch' && p.goal.place === place))
  for (const id of ['busy', 'guest', 'far']) assert.ok(!went.includes(crew.by.get(id)), id); const { goal } = came[0]; crew.t = 40; crew.aim(came[0]); assert.equal(came[0].goal, goal, 'one stays in the seat that one has'); crew.t = 71; crew.aim(came[0]); assert.notEqual(came[0].goal.meal, 1, 'back to what one did')
})
