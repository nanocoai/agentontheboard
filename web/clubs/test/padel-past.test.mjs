// SPDX-License-Identifier: Apache-2.0
// The eye flies past the people of the club, never through them (padel/past.js). Once it went right through my own robot on the way from one
// friend to the next, and two pictures were nothing but its cap.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const { past } = await page('padel/past.js'), { front } = await page('padel/front.js'), { Home } = await page('padel/home.js'), { CROWD } = await page('padel/build.js'), { hypot, min } = Math
const club = (narrow, here) => {
  const l = Array.from({ length: 16 }, (_, i) => ({ id: `p${i}`, person: { id: `p${i}`, me: !i }, at: {}, state: i < here ? 'here' : 'dream', spot: null, seat: null })), home = new Home({ club: { me: 'p0', players: [] }, others: { on: false }, place: { where: 'home', narrow } }); home.list = l; home.tall = narrow
  for (const m of l) { home.placed(m, m.person, m.state); const q = m.state === 'here' ? m.spot : m.seat; m.at = { x: q.x, y: q.y ?? 0, z: q.z } } return l
}
const nearest = (a, o, b, bodies) => { let n = 9; for (let i = 0; i <= 60; i++) { const k = i / 60, p = a.map((v, j) => v * (1 - k) ** 2 + 2 * o[j] * k * (1 - k) + b[j] * k * k); for (const q of bodies) if (p[1] < q.y + 1.85) n = min(n, hypot(p[0] - q.x, p[2] - q.z)) } return n }

test('from everybody to everybody else, and from home: never through a body', () => {
  for (const narrow of [false, true]) for (const here of [9, 5, 1]) {
    const l = club(narrow, here), robots = CROWD.map(([x, y, z]) => ({ x, y, z })).filter(q => !l.some(m => hypot(m.seat.x - q.x, m.seat.z - q.z) < 0.72)), bodies = [...robots, ...l.map(m => m.at)]
    const eyes = [narrow ? [-0.8, 2.75, 16.3] : [-2.8, 2, 15.4], ...l.map(m => front(m.at, m.state === 'dream', bodies.filter(q => q !== m.at)).at)]
    for (const a of eyes) for (const b of eyes) if (a !== b) { const o = past(a, b, bodies) ?? a.map((v, i) => (v + b[i]) / 2), d = nearest(a, o, b, bodies); assert.ok(d > 0.8, `${narrow ? 'phone' : 'wide'}, ${here} here, from ${a.map(v => v.toFixed(1))} to ${b.map(v => v.toFixed(1))}: ${d.toFixed(2)} m from somebody`); assert.ok(o[1] / 2 + (a[1] + b[1]) / 4 < 5, 'and not up to the lamps') }
  }
})
test('a free way is straight, and over the heads it needs no bow', () => {
  assert.equal(past([0, 1.4, 14], [6, 1.4, 14], []), null); assert.equal(past([0, 1.4, 14], [6, 1.4, 14], [{ x: 3, y: 0, z: 11 }]), null); assert.equal(past([0, 2.8, 14], [6, 2.8, 14], [{ x: 3, y: 0, z: 14 }]), null); assert.ok(past([0, 1.4, 14], [6, 1.4, 14], [{ x: 3, y: 0, z: 14.1 }]))
})
