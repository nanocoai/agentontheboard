// SPDX-License-Identifier: Apache-2.0
// The house (public/house/), as numbers: who sits where, where one can walk, and a lift that brings everybody to their floor. No browser.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { Cabin } from '../public/house/cabin.js'
import { HALLS, hallOf } from '../public/house/halls.js'
import { BODY, CELL, DESKS, LIFT, MIRROR_AT, PER, SIDES, X0, X1, WAYS, Z0, Z1, hallFloor, hardOf, homeOf, landOf, nearest, partsOf, planOf, route, seatAt, spaces, spotsFor, spotsOf, standable } from '../public/house/plan.js'
import { STYLES } from '../public/house/styles.js'
import { BUTTON } from '../public/house/moves.js'
// (ways.js takes its vectors from three.js, which a page finds by its import map)
const web = new URL('../public/', import.meta.url); registerHooks({ resolve: (name, at, next) => next(name === 'three/webgpu' ? new URL('vendor/three/build/three.webgpu.js', web).href : name, at) })
const { LINE, OUT, Ways } = await import('../public/house/ways.js'), { Crew } = await import('../public/house/staff.js'), { Me } = await import('../public/house/me.js')

const TEAMS = [...SIDES, ...Object.keys(STYLES)], KINDS = [...TEAMS, ...Object.keys(HALLS).map(h => 'hall-' + h), 'roof'], day = n => new Date(Date.UTC(2026, 0, 1) + n * 86_400_000).toISOString()
const office = (n, { wings = 3, agents = 0.6 } = {}) => {
  const people = [], w = Array.from({ length: wings }, (_, i) => ({ id: `w${i}`, name: `Team ${String.fromCharCode(65 + i)}` })); let day_ = 0
  for (let i = 0; people.length < n; i++) { people.push({ id: `h${i}`, kind: 'human', name: `Human ${i}`, ...(wings && { wing: w[i * 7 % wings].id }), joined_at: day(day_++) }); if (people.length < n && (i * 0.618) % 1 < agents) people.push({ id: `a${i}`, kind: 'agent', owner: `h${i}`, name: `Agent ${i}`, joined_at: day(day_++) }) }
  return { office: { id: 'o', name: 'Test Office', layout: { wings: w } }, people }
}
const check = feed => {
  const p = planOf(feed), used = new Set(); assert.ok(p.floors.length >= 1); for (const [f, q] of p.floors.entries()) { assert.equal(q.f, f); assert.ok(SIDES[q.side], `floor ${f} has something at its side`); assert.equal(q.seats.length, PER) }
  for (const q of feed.people) { const s = p.seats.get(q.id); assert.ok(s, `${q.id} has a desk`); const key = `${s.f} ${s.i}`; assert.ok(!used.has(key), 'nobody shares a desk'); used.add(key); assert.equal(p.floors[s.f].seats[s.i], q.id); assert.equal(homeOf(p, q.id), s.f) } return p
}

test('from nobody to very many: everybody has a desk of their own', () => { for (const n of [0, 1, 2, 5, 16, 17, 60, 200, 1500]) for (const wings of [0, 1, 3, 9]) check(office(n, { wings })) })
test('a small office is one floor, and every team has its own', () => {
  assert.equal(planOf(office(1, { wings: 0 })).floors.length, 1); const p = planOf(office(24, { wings: 3 })); assert.deepEqual(p.floors.map(f => f.name), ['Team A', 'Team B', 'Team C'])
  assert.equal(planOf(office(1, { wings: 0 })).floors[0].name, 'Test Office'); const big = planOf(office(60, { wings: 1 })); assert.ok(big.floors.length >= 4); assert.equal(big.floors[1].name, 'Team A 2')
})
test('who joins later moves nobody of their floor', () => {
  for (const n of [3, 10, 40, 120]) {
    const a = office(n), p = planOf(a), q = planOf({ ...a, people: [...a.people, { id: 'new', kind: 'human', name: 'New', wing: 'w1', joined_at: day(9999) }, { id: 'newbot', kind: 'agent', owner: 'h0', name: 'New bot', joined_at: day(9999) }] })
    for (const o of a.people) { const s = p.seats.get(o.id), t = q.seats.get(o.id); assert.equal(t.i, s.i, `${o.id} keeps the desk`); assert.equal(q.floors[t.f].key, p.floors[s.f].key, `${o.id} keeps the floor`) }
  }
})
test('the same people in another order give the same house', () => { const a = office(30), b = { ...a, people: [...a.people].reverse() }; assert.equal(planOf(a).sign, planOf(b).sign); assert.deepEqual([...planOf(a).seats].sort(), [...planOf(b).seats].sort()) })
test('what the office built stands over the floors of the teams, the newest on top, and nobody has a seat there', () => {
  const a = office(24), before = planOf(a), p = planOf({ ...a, flight: { built: [{ n: 1, hall: 'pool' }, { n: 2, hall: 'cellar' }, { n: 3, hall: 'a hall of next year' }, { n: 4, hall: 'pool' }] } }), n = before.floors.length
  assert.deepEqual(p.floors.slice(0, n).map(q => q.key), before.floors.map(q => q.key)); assert.deepEqual([...p.seats], [...before.seats]); assert.deepEqual(p.floors.slice(n).map(q => [q.f, q.kind, q.hall, q.n, q.way, q.seats.length]), [[n, 'hall', 'pool', 1, 'hall-pool', 0], [n + 1, 'hall', 'plain', 3, 'hall-plain', 0], [n + 2, 'hall', 'pool', 4, 'hall-pool', 0]])
  assert.equal(p.floors[n].name, HALLS.pool.name); assert.notEqual(p.sign, before.sign); assert.equal(new Set(p.floors.map(q => q.key)).size, p.floors.length); assert.deepEqual(partsOf(p.floors[n]), ['base', 'hall-pool']); assert.ok(partsOf(p.floors[0]).includes('desks')); assert.deepEqual(hallFloor({ n: 4, hall: 'pool' }, n + 2, p.floors), p.floors[n + 2])
  assert.deepEqual(p.floors.slice(n).map(q => q.name), [HALLS.pool.name, HALLS.plain.name, `${HALLS.pool.name} v2`], 'a second pool has a name of its own, the same as on its card')
})
// so many teams with three people each, the first one is the oldest; said: what the office wants for some of them
const teams = (names, said = {}) => ({ office: { id: 'o', name: 'Test Office', layout: { wings: names.map((name, i) => ({ id: `w${i}`, name, ...(said[name] && { style: said[name] }) })) } }, people: names.flatMap((n, i) => Array.from({ length: 3 }, (_, k) => ({ id: `p${i}-${k}`, kind: 'human', name: `Person ${i} ${k}`, wing: `w${i}`, joined_at: day(i * 10 + k) }))) }), looks = feed => Object.fromEntries(planOf(feed).floors.map(q => [q.name, q.way]))
test('the look of a floor: what the office says, else what the name of the team says, else one that its neighbours do not have', () => {
  const five = ['Mobile', 'Product', 'Design', 'Support', 'Growth'], own = { Mobile: 'garage', Product: 'tea', Design: 'atelier', Support: 'harbour', Growth: 'greenhouse' }; assert.deepEqual(looks(teams(five)), own)
  assert.deepEqual(looks(teams(['Platform', 'QA', 'Design systems'])), { Platform: 'machines', QA: 'lab', 'Design systems': 'atelier' })
  assert.deepEqual(looks(teams(five, { Product: 'garage', Growth: 'a look of next year' })), { ...own, Mobile: looks(teams(five, { Product: 'garage' })).Mobile, Product: 'garage' })
  const many = Array.from({ length: 30 }, (_, i) => `Team ${i}`), all = looks(teams(many)), l = Object.values(all); l.forEach((w, i) => assert.ok(WAYS.includes(w) && w !== l[i + 1] && w !== l[i + 2], `${i}: ${w}`)); assert.ok(new Set(l).size >= Math.min(WAYS.length, 9))
  // a new team changes nobody's room
  assert.deepEqual({ ...looks(teams([...many, 'Design'])), Design: 0 }, { ...all, Design: 0 }); for (const w of WAYS) assert.ok(!STYLES[w] || STYLES[w].made)
})
test('agents sit near their person', () => { let near = 0, all = 0; for (const n of [6, 10, 14]) { const a = office(n, { wings: 1 }), p = planOf(a); for (const q of a.people) if (q.owner) { const s = DESKS[p.seats.get(q.id).i], o = DESKS[p.seats.get(q.owner).i]; assert.equal(homeOf(p, q.id), homeOf(p, q.owner)); all++; if (Math.hypot(s.x - o.x, s.z - o.z) < 5) near++ } } assert.ok(near / all > 0.7, `${near} of ${all}`) })
test('people without a team and an owner who is not here', () => { const a = office(4); a.people.push({ id: 'x', kind: 'agent', owner: 'nobody', name: 'X' }, { id: 'y', kind: 'human', name: 'Y', wing: 'unknown' }); const p = check(a); assert.ok(p.floors.some(f => f.name === 'Everybody else')) })

// how far it is from a point to the nearest thing
const room = (kind, x, z) => Math.min(...hardOf(kind).map(([a, b, c, d]) => Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - d))))
test('nobody stands in a thing, and one comes from the lift to everything that one can do', () => {
  for (const kind of KINDS) {
    const l = spaces(kind); assert.ok(l.length > 1500, `${kind} has room to walk`); for (const [x, z] of l) { assert.ok(x > X0 && x < X1 && z > Z0 && z < Z1); assert.ok(room(kind, x, z) >= BODY - 1e-9, `${kind} ${x} ${z}`) }
    // (into the water nobody walks: there the walk ends where the slide begins, or the hop over the stones)
    for (const q of spotsFor(kind)) { const [x, z] = landOf(kind).tail?.(q.x, q.z)?.at ?? [q.x, q.z]; assert.ok(nearest(kind, x, z, 1.6), `${kind}: a place beside ${q.what ?? q.name ?? ''} ${q.x} ${q.z}`); const way = route(kind, ...LIFT.out, x, z); assert.deepEqual(way.at(-1), [x, z])
      // whoever goes into the water stays as deep in it as they came, and leaves it from there
      for (const end of [landOf(kind).tail?.(q.x, q.z)?.line.at(-1), landOf(kind).head?.(q.x, q.z)?.line[0]]) if (end) assert.ok(Math.abs(end[1] - (q.y ?? 0)) < 0.05, `${kind}, ${q.what} ${q.x} ${q.z}: the way ends at ${end[1]}, and one is at ${q.y ?? 0}`) }
  }
})
test('a way leads around the tables', () => {
  for (const kind of KINDS) for (let i = 0, l = spaces(kind); i < l.length; i += 97) {
    const a = l[i], b = l[(i * 31 + 1300) % l.length]; let [x, z] = a; assert.ok(standable(kind, ...a))
    for (const [u, v] of route(kind, ...a, ...b)) { const n = Math.max(1, Math.ceil(Math.hypot(u - x, v - z) / 0.05)); for (let k = 0; k <= n; k++) assert.ok(room(kind, x + (u - x) * k / n, z + (v - z) * k / n) >= BODY - CELL / 2, `${kind}: from ${a} to ${b}`); [x, z] = [u, v] } assert.deepEqual([x, z], b)
  }
})
test('every chair, the red button and the mirror can be reached', () => {
  for (const kind of TEAMS) { for (const { i } of DESKS) { const s = seatAt(i), way = route(kind, ...LIFT.out, s.x, s.z); assert.deepEqual(way.at(-1), [s.x, s.z]); assert.ok(way.length > 1 && Math.hypot(way.at(-2)[0] - s.x, way.at(-2)[1] - s.z) < 1.2, `${kind}: beside chair ${i}`) } assert.ok(nearest(kind, MIRROR_AT.x, MIRROR_AT.z, 2)) }
  assert.ok(nearest('roof', BUTTON.stand.x, BUTTON.stand.z, 0.5))
})
test('there is always something to do on a floor', () => { const p = planOf(office(60)); for (let f = 0; f <= p.floors.length; f++) assert.ok(spotsOf(p, f).length > 6) })

const house = n => { const kinds = Array.from({ length: n }, (_, f) => SIDES[f % SIDES.length]); return { cabin: new Cabin(0), byFloor: [...kinds, 'roof'].map(kind => [{ kind }]) } }
test('whoever comes stands beside the others, never inside them', () => {
  const ways = new Ways(house(4)); for (const f of [0, 1, 2, 3, 4]) { const place = ways.building.byFloor[f][0], got = []; for (let i = 0; i < 12; i++) { const [at] = ways.around(place, ...OUT, 1, { off: 1.3, taken: got, far: 8 }); assert.ok(at, `${place.kind}: a place for number ${i + 1}`); got.push(at) }
    got.forEach((a, i) => got.slice(i + 1).forEach(b => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) >= 1.3 - 1e-9))) }
})
test('the lift brings everybody to their floor, four at a time, through an open door', () => {
  const b = house(5), ways = new Ways(b), all = Array.from({ length: 14 }, (_, i) => ({ from: i % 6, to: (i * 2 + 1) % 6, after: i * 0.7 })).filter(p => p.from !== p.to); let t = 0
  while (t < 240 && !all.every(p => p.way?.over)) {
    t += 1 / 30; b.cabin.step(1 / 30); for (const p of all) { if (!p.way && t > p.after) p.way = ways.go({ floor: p.from, x: 0.5, z: 0.6 }, { floor: p.to, x: 0.5, z: 0.6 }); if (!p.way || p.way.over) continue; const was = p.way.leg; p.way.step(1 / 30); if (p.way.leg === 'in' || p.way.leg === 'out' || was === 'in') assert.equal(b.cabin.door, 1, 'nobody walks through a door that is shut') }
    assert.ok(b.cabin.tickets.filter(q => q.place >= 0).length <= 4, 'four have room')
  }
  for (const p of all) { assert.ok(p.way.over, `from ${p.from} to ${p.to}`); assert.equal(p.way.floor, p.to); assert.deepEqual([p.way.at.x, p.way.at.z].map(v => +v.toFixed(3)), [0.5, 0.6]) } assert.equal(b.cabin.tickets.length, 0); assert.equal(ways.line.length, 0)
})
// Somebody walks to the lift, and in this moment they open the page themselves and steer their robot from there
test('who begins to steer in the middle of a ride gives the place in the lift back', () => {
  const b = house(3), ways = new Ways(b), way = ways.go({ floor: 0, x: 0.5, z: 0.6 }, { floor: 2, x: 0.5, z: 0.6 }); for (let t = 0; t < 30 && way.leg !== 'in'; t += 1 / 30) { b.cabin.step(1 / 30); way.step(1 / 30) } assert.equal(way.leg, 'in')
  const p = { soul: { id: 'ben' }, at: way.at.clone(), trip: way }, staff = Object.assign(Object.create(Crew.prototype), { by: new Map([['ben', p]]), trips: new Set([p]), taken: new Map() }); staff.steer({ person: 'ben', p: [p.at.x, p.at.y, p.at.z, 0], do: 'walk', f: 0 })
  assert.equal(p.trip, null); assert.equal(staff.trips.size, 0); assert.equal(b.cabin.tickets.length, 0); const next = b.cabin.ask(2, 0); for (let t = 0; t < 12; t += 1 / 30) b.cabin.step(1 / 30); assert.equal(next.state, 'in', 'the next one gets it')
})
test('nobody can keep the lift for good', () => {
  const b = house(3), lost = b.cabin.ask(0, 2), next = b.cabin.ask(2, 0); let t = 0; for (; t < 40 && next.state !== 'in'; t += 1 / 30) b.cabin.step(1 / 30); assert.equal(lost.state, 'done'); assert.ok(t > 10 && t < 25, `after ${t.toFixed(1)} seconds it went on`)
  // whoever was only too slow asks again, and arrives
  const ways = new Ways(b), slow = ways.go({ floor: 1, x: 0.5, z: 0.6 }, { floor: 0, x: 0.5, z: 0.6 }); b.cabin.gone(next); const go = s => { for (let q = 0; q < s && !slow.over; q += 1 / 30) { b.cabin.step(1 / 30); if (slow.leg !== 'in' || slow.late) slow.step(1 / 30) } }; go(30); assert.equal(slow.leg, 'in'); slow.late = true; go(60); assert.ok(slow.over); assert.equal(slow.floor, 0); assert.equal(b.cabin.tickets.length, 0)
})
// One's own robot stands still while a film is on, and the lift goes on with the others: afterwards it arrives, wherever it stood
test('whoever stands still in the middle of the way for a long time arrives all the same', () => {
  for (const first of [true, false]) for (const leg of ['there', 'wait', 'in', 'ride', 'out']) {
    const b = house(5), ways = new Ways(b), way = ways.go({ floor: 1, x: 0.5, z: 0.6 }, { floor: 3, x: 0.5, z: 0.6 }, { first }), what = `${first ? 'my own robot' : 'a colleague'}, still while '${leg}'`; let t = 0, others = []
    while (t < 60 && !(way.leg === leg && (leg !== 'there' || way.ticket))) { t += 1 / 30; b.cabin.step(1 / 30); way.step(1 / 30) } assert.equal(way.leg, leg, what)
    // 40 seconds of a film: others want to ride
    for (let k = 0; k < 1200; k++) { if (k % 240 === 0) others.push(ways.go({ floor: k / 240 % 5, x: 0.5, z: 0.6 }, { floor: 5 - k / 240 % 5, x: 0.5, z: 0.6 })); b.cabin.step(1 / 30); for (const o of others) if (!o.over) o.step(1 / 30) }
    for (t = 0; t < 90 && !(way.over && others.every(o => o.over)); t += 1 / 30) { b.cabin.step(1 / 30); for (const o of [way, ...others]) if (!o.over) o.step(1 / 30) }
    assert.ok(way.over, `${what}: arrives`); assert.equal(way.floor, 3, what); assert.deepEqual([way.at.x, way.at.z].map(v => +v.toFixed(3)), [0.5, 0.6], what); assert.ok(others.every(o => o.over), `${what}: the others arrive too`); assert.equal(b.cabin.tickets.length, 0, what); assert.equal(ways.line.length, 0, what)
  }
})
// With less motion the shop puts one's robot there at once, also out of the lift
test('whoever is put somewhere else in the middle of a ride does not ride any more', () => {
  const b = house(3), ways = new Ways(b), trip = ways.go({ floor: 0, x: 0.5, z: 0.6 }, { floor: 2, x: 0.5, z: 0.6 }, { first: true }), nothing = new Proxy(() => {}, { get: (_, k) => k === 'at' ? { set() {} } : nothing, apply: () => 0 }), me = Object.assign(Object.create(Me.prototype), { floors: 3, floor: 0, mode: 'walk', pos: { set() {} }, robot: nothing, room: () => null, ground: () => 0, high: () => 0 }); me.go(trip, { floor: 2 }); for (let t = 0; t < 30 && trip.leg !== 'ride'; t += 1 / 30) { b.cabin.step(1 / 30); trip.step(1 / 30) } me.rides = true
  me.at(1, 0.5, 0.6); assert.equal(me.rides, false); assert.equal(me.trip, null); assert.equal(me.mode, 'walk'); assert.equal(b.cabin.tickets.length, 0)
})
test('they wait side by side, and who goes another way leaves the line', () => {
  const b = house(3), ways = new Ways(b), l = Array.from({ length: LINE.length }, () => ways.go({ floor: 1, x: 0.5, z: 0.6 }, { floor: 0, x: 0.5, z: 0.6 })), spots = l.map(w => w.spot.join()); assert.equal(new Set(spots).size, spots.length); l[2].drop(); assert.equal(ways.go({ floor: 1, x: 0.5, z: 0.6 }, { floor: 2, x: 0.5, z: 0.6 }).spot.join(), spots[2])
})
