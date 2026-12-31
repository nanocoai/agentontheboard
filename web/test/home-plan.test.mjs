// SPDX-License-Identifier: Apache-2.0
// The rules of a room of one's own (web/public/home/plan.js, ways.js): how high a thing stands, where a picture hangs, what a fork brings along,
// what goes and what stays when one takes it all back, that a robot finds its way around the furniture, and that the containers in the garden stand.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { ABOUT, CALLERS, DAYS } from '../demo/at-home.js'
import { FOLK } from '../demo/folk.js'
import { HOMES, NEW } from '../demo/homes.js'
import { HOUSE } from '../demo/house.js'
import { LONG, NEW as FRESH, ROW, around, change, corner, fork, inside, stack, stand, toWall, under } from '../public/home/plan.js'
import { Ways } from '../public/home/ways.js'
const ROOMS = HOUSE.shop.homes, SMALL = { wide: 8, deep: 6, walls: true }, box = (w, h, d) => ({ lo: [-w / 2, 0, -d / 2], hi: [w / 2, h, d / 2] })
// a thing as the room holds it: where, turned how, and its flat tops [x0, z0, x1, z1, height]
const put = (id, x, z, turn = 0, more = {}) => ({ id, at: [x, 0, z], turn, q: [x * 4, z * 4, 0], thing: { head: { tops: more.tops }, cells: more.cells }, on: more.on })
// a solid block for the map of the ways
const block = (w, h, d) => { const n = [w, h, d].map(v => Math.round(v * 10)); return { n, from: [-w / 2, 0, -d / 2], data: new Uint8Array(n[0] * n[1] * n[2]).fill(255) } }

test('small things stand on what is below them, also when it is turned', () => {
  const desk = put('desk', 4, 3, Math.PI / 2, { tops: [[-1, -0.3, 1, 0.3, 0.75]] }), cup = put('cup', 4, 3.8, 0, { on: 'small' }), far = put('cup', 4.8, 3, 0, { on: 'small' }), plate = put('plate', 4, 3.8, 0, { on: 'small', tops: [[-1, -1, 1, 1, 2]] })
  stand([desk, cup, far, plate]); assert.deepEqual([cup.at[1], far.at[1], plate.at[1], desk.at[1]], [0.75, 0, 0.75, 0]) // (and nothing small stands on something small: no towers)
  assert.equal(under(put('cup', 4, 4.2), [desk]), 0)
})
test('a picture hangs on the nearest wall, and a thing stays in the room', () => {
  assert.deepEqual(toWall(20, 3, SMALL, 0.5), [20, 0, 0]); assert.deepEqual(toWall(3, 12, SMALL, 0.5), [0, 12, 2]); assert.deepEqual(toWall(99, 1, SMALL, 0.5), [30, 0, 0]); assert.deepEqual(toWall(3, 12, { ...SMALL, walls: false }, 0.5), [3, 0, 0])
  const sofa = box(3, 1, 1); assert.deepEqual(around(sofa, 0).map(v => +v.toFixed(3)), [1.5, 1.5, 0.5, 0.5]); assert.deepEqual(around(sofa, 2).map(v => +v.toFixed(3)), [0.5, 0.5, 1.5, 1.5])
  assert.deepEqual(inside(0, 0, SMALL, around(sofa, 0)), [6, 2]); assert.deepEqual(inside(99, 99, SMALL, around(sofa, 0)), [26, 22]); assert.deepEqual(inside(99, 99, SMALL, around(sofa, 2)), [30, 18]); assert.deepEqual(inside(99, 99, SMALL), [32, 24])
  // (what is larger than the room stands against the wall)
  for (const x of [-9, 3.4, 40]) for (const v of inside(x, x, SMALL, around(box(20, 1, 20), 1))) assert.ok(Number.isInteger(v) && v >= 0 && v <= 32); assert.deepEqual([0, 99].map(v => inside(v, v, SMALL, around(box(7, 1, 7), 0))), [[14, 14], [18, 14]])
})
test('a fork brings what I own, closer together in a smaller room, and lists the rest', () => {
  const theirs = { wall: 'moss', floor: 'grass', things: [['cone', 80, 48, 3], ['cactus', 40, 24, 0], ['duck-xl', 8, 8, 0], ['duck-xl', 9, 9, 1], ['fossil', 60, 6, 0]] }, things = [{ id: 'cone', price: 35 }, { id: 'duck-xl', price: 380 }, { id: 'fossil', price: 700, locked: true }, { id: 'cactus', price: 10 }]
  const f = fork(theirs, { from: { wide: 20, deep: 12 }, to: { ...SMALL, things: 24 }, owns: id => ['cone', 'cactus'].includes(id), things })
  assert.deepEqual(f.things, [['cone', 31, 23, 3], ['cactus', 16, 12, 0]]); assert.deepEqual([f.missing.map(t => t.id), f.cost, f.locked, f.wall], [['duck-xl', 'fossil'], 380, 1, 'moss'])
  assert.equal(fork({ ...theirs, things: Array(40).fill(['cone', 1, 1, 0]) }, { from: SMALL, to: { ...SMALL, things: 24 }, owns: () => true, things }).things.length, 24)
})
test('the box of a thing that is still being put together stands beside it, in the room, and in nothing else', () => {
  const pool = (x, z, turn = 0) => ({ id: 'pool', at: [x, 0, z], turn: turn * Math.PI / 4, q: [x * 4, z * 4, turn], thing: { ...box(2.4, 0.6, 2), head: {} } }), clear = ([a, c], l) => l.every(o => { const [w, e, n, s] = around(o.thing, o.q[2]); return Math.max(o.at[0] - w - a, a - o.at[0] - e, o.at[2] - n - c, c - o.at[2] - s) >= 0.4 })
  for (const p of [pool(4, 3), pool(1.25, 1), pool(6.75, 5), pool(6.75, 1, 2), pool(1.5, 4.75, 1)]) { const at = corner(p, [p], SMALL); assert.ok(at[0] >= 0.5 && at[0] <= 7.5 && at[1] >= 0.5 && at[1] <= 5.5, `in the room: ${at}`); assert.ok(clear(at, [p]), `beside it: ${at}`) }
  // another thing stands where it would be: it takes the next corner. What hangs on a wall, lies flat or stands on a table is not in its way
  const p = pool(4, 3), first = corner(p, [p], SMALL), other = { ...pool(first[0], first[1]), id: 'desk', thing: { ...box(1, 1, 1), head: {} } }, next = corner(p, [p, other], SMALL); assert.notDeepEqual(next, first); assert.ok(clear(next, [p, other])); for (const more of [{ on: 'wall' }, { on: 'flat' }, { at: [other.at[0], 0.75, other.at[2]] }]) assert.deepEqual(corner(p, [p, { ...other, ...more }], SMALL), first)
  // no room at all: it is in the room all the same
  const full = Array.from({ length: 40 }, (_, i) => ({ ...pool(0.5 + i % 8, 0.5 + Math.floor(i / 8)), thing: { ...box(1, 1, 1), head: {} } })), at = corner(p, [p, ...full], SMALL); assert.ok(at[0] >= 0.5 && at[0] <= 7.5 && at[1] >= 0.5 && at[1] <= 5.5)
})
test('when a room changes, what is there already moves, and only the rest comes and goes', () => {
  const p = (id, ...q) => ({ id, q }), a = p('cone', 4, 4, 0), b = p('cone', 20, 20, 0), c = p('rug', 8, 8, 0), d = p('gong', 2, 2, 0), { stay, fresh, gone } = change([a, b, c, d], [['cone', 19, 20, 0], ['cone', 4, 4, 0], ['rug', 8, 8, 2], ['mug', 1, 1, 0]])
  const to = new Map(stay); assert.deepEqual([to.get(a), to.get(b), to.get(c)], [['cone', 4, 4, 0], ['cone', 19, 20, 0], ['rug', 8, 8, 2]]); assert.deepEqual([fresh, gone], [[['mug', 1, 1, 0]], [d]]); assert.equal(stay.length, 3)
})
test('a robot walks around the furniture, and is never inside of it', () => {
  const wall = put('wall', 4, 2.4, 0, { cells: block(1, 1.2, 4.8) }), w = new Ways(8, 6).build([wall]), way = w.way([1, 1], [7, 1]); assert.ok(way.length > 2, 'around the end of it'); for (const [x, z] of way) assert.ok(w.free(x, z)); assert.ok(way.some(([, z]) => z > 4.9))
  assert.deepEqual(new Ways(8, 6).build([]).way([1, 1], [7, 5]).length, 2); assert.equal(new Ways(8, 6).build([put('rug', 4, 3, 0, { on: 'flat', cells: block(2, 0.3, 2) })]).free(4, 3), true)
  const [x, z] = w.nearest(4, 2); assert.ok(w.free(x, z) && Math.abs(x - 4) > 0.7); const full = new Ways(8, 6).build([put('all', 4, 3, 0, { cells: block(1, 1.2, 6) })]); assert.equal(full.way([1, 3], [7, 3]), null)
  // too low or too high to stop anybody
  assert.equal(new Ways(8, 6).build([put('flat', 4, 3, 0, { cells: block(2, 0.1, 2) })]).free(4, 3), true)
  // with a jump one comes on what is low, never into what is high
  const two = new Ways(8, 6).build([put('low', 2, 3, 0, { cells: block(1, 0.5, 1) }), put('high', 6, 3, 0, { cells: block(1, 1.9, 1) })]), away = (x, z, feet) => { const [a, b] = two.settle(x, z, feet); return Math.hypot(a - x, b - z) }
  assert.ok(away(1.6, 3, 0) > 0.1, 'on foot: not into it'); assert.equal(away(1.6, 3, 0.55), 0); assert.ok(Math.abs(two.ground(2, 3, 0.55) - 0.5) < 0.06); assert.equal(two.ground(2, 3, 0), 0); assert.equal(two.ground(4, 3, 0.55), 0); assert.ok(away(5.6, 3, 0.55) > 0.1, 'not into the high one, however one jumps'); assert.equal(two.ground(6, 3, 0.55), 0)
  const kit = kit => { const w = new Ways(8, 6).build([{ ...put('table', 2, 3, 0, { cells: block(1, 0.5, 1) }), kit }]); return [w.ground(2, 3, 0.55) > 0.4, w.settle(1.6, 3, 0.55)[0] === 1.6] }; assert.deepEqual([kit({ has: 1, needs: 4 }), kit({ has: 4, needs: 4, over: true }), kit(null)], [[false, false], [true, true], [true, true]], 'half of a table carries nobody')
})
test('who stands between two things walks out on their own side, not through a wall to the place that is nearest', () => {
  const w = new Ways(8, 6).build([put('wall', 4, 3, 0, { cells: block(0.1, 1.2, 3) }), put('shelf', 3.15, 3, 0, { cells: block(1, 1.2, 3) })]); assert.ok(!w.free(3.8, 3) && w.nearest(3.8, 3)[0] > 4.2, 'the nearest free place is behind the wall')
  const [x, z] = w.begin(3.8, 3); assert.ok(w.free(x, z) && x < 4 && Math.abs(z - 3) > 1.6, `${x} ${z}`); const way = w.way([3.8, 3], [1, 3]); assert.deepEqual(way.slice(0, 2), [[3.8, 3], [x, z]]); assert.ok(way.every(([x]) => x < 4)); assert.deepEqual(w.begin(1, 1), [1, 1]); assert.ok(w.free(...w.begin(3.15, 3)), 'down from the top of it')
})
test('every thing of the shop has its model, and a new room is the same everywhere', () => {
  const there = new Set(readdirSync(new URL('../public/assets/home/', import.meta.url)).filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4))); for (const t of ROOMS.things) assert.ok(there.has(t.id), `${t.id} has no model`)
  const shelf = JSON.parse(readFileSync(new URL('../public/assets/home/shelf.json', import.meta.url), 'utf8')); for (const t of ROOMS.things) assert.ok(JSON.stringify(shelf).includes(`"${t.id}"`), `${t.id} has no picture`)
  assert.deepEqual([FRESH.readme, FRESH.things], [NEW.readme, NEW.things]); for (const [id] of NEW.things) assert.ok(ROOMS.things.find(t => t.id === id).free, id)
  for (const t of ROOMS.things) { assert.ok(t.free ? !t.price : t.price >= 5 && t.price <= 900, `${t.id}: ${t.price}`); assert.ok(t.name.length <= 24 && t.about.length <= 90, `${t.id}: too many words`) }
})
test('the made-up people use what really stands in their rooms', () => {
  assert.deepEqual(Object.keys(DAYS).sort(), Object.keys(HOMES).sort()); for (const [who, { hello, does }] of Object.entries(DAYS)) { assert.ok(hello.length <= 70, who); for (const [id, long] of does) { assert.ok(HOMES[who].things.some(l => l[0] === id), `${who} has no ${id}`); assert.ok(long >= 4) } }
  const folk = new Set(FOLK.map(p => p.id)); for (const [id] of CALLERS) assert.ok(folk.has(id), id); for (const id of Object.keys(ABOUT)) assert.ok(ROOMS.things.some(t => t.id === id), `nothing is called ${id}`)
})
test('the containers in the garden stand one on the other, or in a row that leaves the path free, and none in another one', () => {
  // which places of a container (a grid over its middle layer) lie in another one
  const inOne = ([X, , Z, t], [x, , z, u]) => { for (let i = -10; i <= 10; i++) for (let j = -5; j <= 5; j++) { const a = i / 10 * LONG / 2, b = j / 5 * 1.25, px = X + a * Math.cos(t) + b * Math.sin(t) - x, pz = Z + b * Math.cos(t) - a * Math.sin(t) - z; if (Math.abs(px * Math.cos(u) - pz * Math.sin(u)) < LONG / 2 && Math.abs(px * Math.sin(u) + pz * Math.cos(u)) < 1.25) return true } return false }
  assert.deepEqual(stack(0), []); for (let n = 1; n <= 12; n++) {
    const all = stack(n); assert.equal(all.length, n); assert.equal(all[0][1], Math.max(...all.map(c => c[1])), 'the first one is on top'); assert.equal(all.filter(c => c[1] === all[0][1]).length, 1)
    for (const c of all) { assert.ok(!all.some(o => o !== c && o[1] === c[1] && inOne(c, o)), `${n}: two in one place`); const [x, y, z] = c; if (y) assert.ok(all.some(([a, b, d]) => b === y - 1 && Math.abs(a - x) < LONG / 2 && Math.abs(d - z) < 1), `${n}: nothing holds it`) }
  }
  for (const c of ROW) { assert.equal(c[1], 0); assert.ok(Math.abs(c[0]) - LONG / 2 > 2.3, 'the path is free'); assert.ok(!ROW.some(o => o !== c && inOne(c, o)), 'two in one place in the row') }
})
