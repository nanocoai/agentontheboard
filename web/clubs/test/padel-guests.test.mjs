// SPDX-License-Identifier: Apache-2.0
// The guests on the steps (padel/crowd.js). When somebody of the club sleeps on a seat, the guest that sits there is away: it is drawn
// nowhere. Once it was put deep down instead, and whoever flew under the whale saw four robots hang in the air.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { page, stage } from './things-room.mjs'
const { Crowd } = await page('padel/crowd.js'), { guests } = await page('padel/cast.js'), { Home } = await page('padel/home.js'), { podium } = await page('padel/podium.js'), { DECK } = await page('padel/build.js')
const { kit, light } = await stage(), crowd = await new Crowd(kit, light).build(guests()); for (const g of crowd.list) g.seat = { x: g.x, y: g.y, z: g.z, turn: g.turn }
const cast = { crowd, fans: crowd.list.filter(g => !g.judge), calm() {} }, home = new Home({ club: { players: [] }, cast, others: { on: false }, on: false })
// what the picture gets to know of a guest: its place and its size; without a size there is nothing of it
const told = g => { const o = g.i * 24, [x, y, z, size] = crowd.state.slice(o, o + 4); return { x, y, z, size } }, drawn = () => crowd.list.map(told).filter(q => q.size > 0)
const sleep = n => { home.list = []; for (let i = 0; i < n; i++) { const m = { id: `p${i}`, person: { id: `p${i}` } }; home.list.push(m); home.placed(m, m.person, 'dream') } home.guests() }
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.6 && Math.abs(a.y - b.y) < 0.2

test('with 0, 3 and 12 sleepers no body of the crowd is drawn lower than the deck', () => {
  for (const n of [0, 3, 12, 3, 0]) { sleep(n); const all = drawn(); for (const q of all) assert.ok(q.y >= DECK - 1e-6, `${n} sleepers: a guest at height ${q.y}`); for (const m of home.list) assert.ok(!all.some(q => near(q, m.seat)), `${n} sleepers: a guest sits where ${m.id} sleeps`); if (n) assert.ok(all.length < crowd.list.length); else assert.equal(all.length, crowd.list.length, 'everybody is back') }
})
test('who comes back sits where it sat before, as large as before', () => {
  const before = crowd.list.map(told); sleep(12); sleep(0); assert.deepEqual(crowd.list.map(told), before)
})
test('the cup: all come down to the table, nobody is put below the deck, and the seats of the sleepers stay free after it', () => {
  sleep(12); const away = crowd.list.filter(g => g.gone), was = drawn().length; assert.ok(away.length > 3); podium.gather.call({ s: { cast } }, true); for (const q of drawn()) assert.ok(q.y >= DECK - 1e-6); assert.ok(drawn().length > 12)
  podium.gather.call({ s: { cast } }, false); assert.equal(drawn().length, was); for (const g of away) assert.equal(told(g).size, 0); sleep(0); assert.equal(drawn().length, crowd.list.length)
})
