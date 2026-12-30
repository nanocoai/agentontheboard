// SPDX-License-Identifier: Apache-2.0
// The pets of the house (public/office/pets.js, public/house/pets.js) without a picture: where they go, on floors with desks and in the halls.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { Cabin } from '../public/house/cabin.js'
import { hallOf } from '../public/house/halls.js'
import { RISE, X0, X1, Z0, Z1 } from '../public/house/plan.js'
// (what a page finds by its import map, and by being a page)
const web = new URL('../public/vendor/three/', import.meta.url), MAP = { 'three/webgpu': 'build/three.webgpu.js', 'three/tsl': 'build/three.tsl.js' }
registerHooks({ resolve: (name, at, next) => next(MAP[name] ? new URL(MAP[name], web).href : name.startsWith('three/addons/') ? new URL(`examples/jsm/${name.slice(13)}`, web).href : name, at) }); globalThis.location ??= new URL('http://office.test/house/?tier=desk')
const { Vector3 } = await import('three/webgpu'), { Ways } = await import('../public/house/ways.js'), { Flock } = await import('../public/house/pets.js')
const BOOK = JSON.parse(readFileSync(new URL('../public/assets/items/pets.json', import.meta.url))).pets, NAMES = Object.keys(BOOK), place = (kind, floor) => ({ id: `${kind} ${floor}`, kind, floor, data: [] })
// a house of these floors, with somebody in every seat of its halls and a pet for each of them
function house(...kinds) {
  const building = { cabin: new Cabin(0), byFloor: [...kinds, 'roof'].map((k, f) => [place(k, f)]), get n() { return this.byFloor.length - 1 }, get floors() { return this.n }, bent: { value: 0 }, apart: { value: 0 } }, people = { all: [], staff: { ways: new Ways(building) } }, stage = { house: building, tower: building, people, desk: null, game: { me: {} } }
  const flock = Object.assign(new Flock({ stage, within: () => [0, 0, 0, 0] }), { book: BOOK, far: 1e9, hidden: () => false, draw(b, dt) { b.row = 0; if (b.trick) b.trick.t += dt } /* (a trick takes its time in the picture) */ }), camera = { position: new Vector3() }; let k = 0
  const fill = f => { const [p] = building.byFloor[f], hall = hallOf(p.kind); for (const q of hall.spots.filter(q => q.sit)) people.all.push({ id: ++k, floor: f, place: p, at: new Vector3(q.x, f * RISE + (hall.ground?.(q.x, q.z) ?? 0), q.z), turn: q.turn ?? 0, sits: true, name: NAMES[k % 5] }) }
  const live = minutes => { for (let i = 0; i < minutes * 600; i++) for (const p of people.all) { let b = flock.of.get(p); if (!b) flock.of.set(p, b = flock.make(p.name, `${p.id}`)); flock.puts = 0; flock.live(p, b, 0.1, camera); const { x, y, z } = b.at; assert.ok(x > X0 && x < X1 && z > Z0 && z < Z1 && y > p.floor * RISE - 0.1 && y < (p.floor + 1) * RISE, `${b.name} ${p.id} in ${p.place.kind}: ${x} ${y} ${z}`); assert.equal(b.floor, p.floor) } }
  return { building, flock, fill, live }
}
test('pets sleep, play and meet on the floors of a house with halls, also after one more was built', () => {
  const h = house('library', 'studio', 'hall-cinema', 'hall-pool'), { ways } = h.flock, { go } = ways; let still = 0; ways.go = (a, b) => { const w = go(a, b); if (!w.long) still++; return w }
  // (two of them meet, and one already stands where it should go: that once stopped the picture)
  h.fill(2); h.fill(3); const { size } = h.flock.of; for (let i = 0; i < 30 && !still; i++) h.live(1); assert.ok(still, 'one of them stood there already')
  h.building.byFloor.splice(4, 0, [place('hall-arcade', 4)]); h.building.byFloor[5][0].floor = 5; h.fill(4); h.live(1); assert.ok(h.flock.of.size > size)
})
