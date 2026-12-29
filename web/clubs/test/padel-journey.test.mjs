// SPDX-License-Identifier: Apache-2.0
// The journeys of the padel club: the places far out are the same on every screen and have the names the panels say; the club stays there for
// a day; and the film has no hole in it, in a wide window and in an upright one. No picture is drawn.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const { DAY, norm, placeOf, whereNow } = await page('padel/places.js'), { goal } = await page('panels/words.js'), { SHOTS, WAYS, tricks } = await page('padel/shots.js'), { track } = await page('padel/story.js'), T = await import('three/webgpu')

test('each place has the name that the panels say, and everybody gets the same one', () => {
  for (let n = 1; n < 60; n++) { assert.equal(placeOf(n).name, goal('padel', n).name); assert.deepEqual(placeOf(n), placeOf(n)) } assert.equal(new Set(Array.from({ length: 60 }, (_, i) => JSON.stringify({ ...placeOf(i + 1), name: '', n: 0, seed: 0 }))).size, 60, 'no place twice')
})
test('whatever stands in the sky stands over the horizon, and an upright window has it further in the middle', () => {
  const east = v => Math.atan2(v[0], -v[2]) * 180 / Math.PI
  for (let n = 1; n < 40; n++) { const a = placeOf(n), b = placeOf(n, -15); for (const k of ['sun', 'globe', 'dusk', 'comet']) { if (!a[k]) { assert.equal(b[k] ?? null, null); continue } const p = norm(a[k].at), q = norm(b[k].at); assert.ok(p[1] >= 0, `${k} of ${n} is up`); assert.ok(Math.abs(p[1] - q[1]) < 1e-9); assert.ok(Math.abs(((east(p) - east(q)) % 360 + 360) % 360 - 15) < 1e-6) } if (a.globe) assert.ok(Math.abs(east(b.globe.at)) < 18, `the body of ${n} is in the narrow window`) }
})
test('the club stays at its place for a day', () => {
  const now = Date.parse('2030-05-05T12:00:00Z'), tank = ago => ({ flown: [{ number: 7, at: new Date(now - ago).toISOString() }] }); assert.equal(whereNow({ flown: [] }, now), 0); assert.equal(whereNow({}, now), 0); assert.equal(whereNow(tank(5000), now), 7); assert.equal(whereNow(tank(DAY - 1), now), 7); assert.equal(whereNow(tank(DAY + 1), now), 0)
})
test('the film: every second has a place for the eye, wide and upright', () => {
  const V = (x, y, z) => new T.Vector3(x, y, z), home = { at: V(-2.8, 2, 15.4), to: V(0.9, 1, 4), fov: 44, lens: 9 }, q = Object.assign({ ...tricks, track }, { s: { home: { me: { at: V(-0.95, 0, 11.55) } }, place: { stay: () => ({ at: home.at.clone(), to: home.to.clone(), fov: home.fov, lens: 9 }) } }, from: home, last: home })
  assert.deepEqual(Object.values(WAYS).flat().filter(name => !SHOTS[name]), []); assert.equal(+WAYS.out.reduce((s, n) => s + SHOTS[n].long, 0).toFixed(6), 26); assert.ok(WAYS.on.reduce((s, n) => s + SHOTS[n].long, 0) < 22)
  for (const tall of [false, true]) for (const [name, c] of Object.entries(SHOTS)) { const way = c.way(q, tall); for (let t = 0; t <= c.long + 1e-9; t += 0.1) { const o = way(t); assert.ok([...o.at.toArray(), ...o.to.toArray(), o.fov].every(Number.isFinite), `${name} at ${t.toFixed(1)}`); assert.ok(o.fov > 20 && o.fov < 115 && o.at.distanceTo(o.to) > 1, `${name} at ${t.toFixed(1)}`) } }
  const end = SHOTS.back.way(q, false)(SHOTS.back.long); assert.ok(end.at.distanceTo(home.at) < 1e-6 && end.to.distanceTo(home.to) < 1e-6, 'it ends where one stands at home')
})
