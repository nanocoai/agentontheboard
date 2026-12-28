// SPDX-License-Identifier: Apache-2.0
// The tower made from the people of an office: every ring is closed, everybody has a seat of their own, nobody moves when
// somebody joins.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DESKS, planOf } from '../public/office/plan-feed.js'
const day = n => new Date(Date.UTC(2026, 0, 1) + n * 86_400_000).toISOString()
const office = (n, { wings = 3, agents = 0.6 } = {}) => {
  const people = [], w = Array.from({ length: wings }, (_, i) => ({ id: `w${i}`, name: `Team ${String.fromCharCode(65 + i)}` })); let day_ = 0
  for (let i = 0; people.length < n; i++) { people.push({ id: `h${i}`, kind: 'human', name: `Human ${i}`, ...(wings && { wing: w[i * 7 % wings].id }), joined_at: day(day_++) }); if (people.length < n && (i * 0.618) % 1 < agents) people.push({ id: `a${i}`, kind: 'agent', owner: `h${i}`, name: `Agent ${i}`, joined_at: day(day_++) }) }
  return { office: { id: 'o', name: 'Test Office', layout: { wings: w } }, people }
}
const check = feed => {
  const p = planOf(feed); for (const [y, f] of p.floors.entries()) { const ring = Array(12).fill(0); for (const r of f.rooms) for (let i = 0; i < r.size; i++) ring[(r.from + i) % 12]++; assert.deepEqual(ring, Array(12).fill(1), `floor ${y} is one closed ring`) }
  const used = new Set(); for (const q of feed.people) { const s = p.seats.get(q.id); assert.ok(s, `${q.id} has a seat`); const key = `${s.f} ${s.r} ${s.i}`; assert.ok(!used.has(key), 'nobody shares a seat'); used.add(key); assert.equal(p.floors[s.f].rooms[s.r].kind, 'desks'); assert.ok(s.i < DESKS) } return p
}
test('from nobody to very many', () => { for (const n of [0, 1, 2, 5, 7, 8, 13, 29, 60, 200, 1500]) for (const wings of [0, 1, 3, 9]) check(office(n, { wings })) })
test('a small office is small, a big one is high', () => { assert.equal(planOf(office(1, { wings: 0 })).floors.length, 3); assert.ok(planOf(office(1500)).floors.length > 40) })
test('small teams share a floor', () => { const p = planOf(office(18, { wings: 6 })); assert.ok(p.floors.length <= 5, `${p.floors.length} floors`); assert.match(p.floors[2].name, /Team A, Team B & Team C/) })
test('who joins later moves nobody while the tower stays as high', () => {
  for (const n of [3, 10, 40, 120]) { const a = office(n), p = planOf(a), more = { ...a, people: [...a.people, { id: 'new', kind: 'human', name: 'New', wing: 'w1', joined_at: day(9999) }, { id: 'newbot', kind: 'agent', owner: 'h0', name: 'New bot', joined_at: day(9999.5) }] }, q = planOf(more); if (p.sign !== q.sign) continue; for (const [id, s] of p.seats) assert.deepEqual(q.seats.get(id), s, id) }
})
test('agents sit beside their person', () => { const a = office(12, { wings: 1 }), p = planOf(a); let near = 0, all = 0; for (const q of a.people) if (q.owner) { const s = p.seats.get(q.id), o = p.seats.get(q.owner); all++; if (s.f === o.f && s.r === o.r) near++ } assert.ok(near / all > 0.7, `${near} of ${all}`) })
test('the same people in another order give the same tower', () => { const a = office(30), b = { ...a, people: [...a.people].reverse() }; assert.equal(planOf(a).sign, planOf(b).sign); assert.deepEqual([...planOf(a).seats].sort(), [...planOf(b).seats].sort()) })
test('people without a team and an owner who is not here', () => { const a = office(4); a.people.push({ id: 'x', kind: 'agent', owner: 'nobody', name: 'X' }, { id: 'y', kind: 'human', name: 'Y', wing: 'unknown' }); const p = check(a); assert.ok(p.floors.some(f => f.name.includes('Everybody else'))) })
