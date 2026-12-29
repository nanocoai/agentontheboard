// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/soccer-home.test.mjs : home at the ring. However many people a club has and whoever comes and goes: nobody
// stands or sleeps in anybody else, who stands on the grass has no seat, and my own robot is always there.
import test from 'node:test'
import assert from 'node:assert/strict'
import { page, stage } from './things-room.mjs'
const { Home, HERE, MOST } = await page('soccer/home.js'), { spot } = await page('soccer/walk.js'), { wide } = await page('soccer/look.js'), room = await stage(), { T } = room
const nothing = new Proxy(() => nothing, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : nothing, apply: () => nothing }), CASTS = ['mint', 'coral', 'sky', 'gold', 'violet', 'blue']
const dice = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647
// a club with so many people, the first of them is me; aspect: the window
const club = (n, here, aspect = 1.78) => {
  const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, cast: 'bot-' + CASTS[i % 6], worn: {}, me: !i })), c = { me: 'p0', players, here: new Set(here.map(i => 'p' + i)), moved: id => ({ week: { counted: (+id.slice(1) * 37) % 90 } }), thing: () => null }
  const s = { kit: room.kit, camera: room.camera, club: c, teams: { mine: 0, all: [{}, {}], of: () => 0 }, look: { shape: aspect, aspect, flying: false, calm: { matches: false }, at: new T.Vector3(0, 0, 0), fit: (x, y) => Math.atan(Math.max(y, x / aspect)) * 360 / Math.PI }, dress: { wear() {}, moves: null }, crowd: { keep(l) { this.kept = l } }, sparks: nothing, bits: nothing, sound: nothing, place: { who: null }, time: 0, act: null }
  const home = s.home = new Home(s); s.live = home.live; home.build(new T.Group()); return { s, c, home, go: sec => { for (let t = 0; t < sec; t += 1 / 30) home.update(1 / 30, null) } }
}
const check = ({ home, c, s }, what) => {
  const all = [...home.friends.values()], at = f => spot(f.walk.a, f.walk.h, f.walk.w, new T.Vector3()); assert.ok(home.me, `${what}: I am there`); assert.ok(all.length <= MOST && all.length === Math.min(MOST, c.players.length - Math.max(0, c.here.size + (c.here.has('p0') ? 0 : 1) - HERE)), `${what}: ${all.length} bodies`)
  for (const [i, f] of all.entries()) for (const o of all.slice(0, i)) { const d = at(f).distanceTo(at(o)); assert.ok(d > 0.9, `${what}: ${f.id} (${f.state}) and ${o.id} (${o.state}) are ${d.toFixed(2)} m from each other`) }
  for (const f of all) { if (f.state === 'stand') assert.equal(f.seat, null, `${what}: ${f.id} stands on the grass and keeps a seat`); if (f.state === 'dream') assert.ok(f.seat, `${what}: ${f.id} sleeps without a seat`) } const seats = all.map(f => f.seat).filter(Boolean); assert.equal(new Set(seats).size, seats.length); assert.equal(s.crowd.kept.length, seats.length, `${what}: the crowd leaves the same seats free`)
}

for (const n of [3, 12, 13, 60]) test(`${n} people: everybody has a place of their own, whoever is here`, () => { for (const [name, here] of [['nobody else', []], ['every second one', [...Array(n).keys()].filter(i => i % 2)], ['all of them', [...Array(n).keys()]]]) for (const aspect of [1.78, 0.46]) { const h = club(n, here, aspect); check(h, `${n} people, ${name} here`); h.go(0.5); check(h, `${n} people, ${name} here, half a second later`) } })
test('people come and go, a game begins and ends: at rest nobody is in the place of anybody', () => {
  for (const [n, seed] of [[13, 5], [30, 11]]) { const h = club(n, [1, 2, 3]), r = dice(seed * 977); for (let k = 0; k < 26; k++) { const id = 'p' + (1 + Math.floor(r() * (n - 1))); h.c.here.has(id) ? h.c.here.delete(id) : h.c.here.add(id); h.home.sync(); h.go(0.4 + r() * 2.2); if (k % 9 === 8) { h.go(12); check(h, `${n} people, change ${k}`) } }
    const { live } = h.s; h.s.live = { ...live, quiet: false }; h.s.cast = { ball: new T.Vector3() }; h.go(12); const l = [...h.home.friends.values()]; assert.ok(l.every(f => f.seat), 'a game: everybody sits in the stand'); assert.equal(new Set(l.map(f => f.seat)).size, l.length); h.s.live = live; h.go(14); check(h, `${n} people, after a game`) }
})
