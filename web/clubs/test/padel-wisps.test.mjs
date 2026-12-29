// SPDX-License-Identifier: Apache-2.0
// The lights that fly into the heart of the whale (padel/wisps.js): each is a minute that somebody moved, and never one that a new tank has
// only taken over from the old one. No picture is drawn.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const { Wisps } = await page('padel/wisps.js')

// a club with these minutes of the week, and a page that remembers what it knew
function room(week, by, store = {}) {
  const club = { players: Object.keys(by).map(id => ({ id })), moved: id => ({ week: { start: club.week, counted: club.by[id] } }), week, by: { ...by }, tank: { on: true, number: 1, fuel: 0, by: [] } }
  const s = { club, on: false, place: { mode: 'home', memory: { get: () => store, set: o => Object.assign(store, structuredClone(o)) } }, heart: { at: { value: { x: 0, z: 0 } }, beat() {} }, court: { answer() {} } }, w = new Wisps(s)
  // what waits to fly: minutes for each person, and how many lights that are
  const flies = () => { const l = new Map(); for (const o of w.wait.splice(0)) { const q = l.get(o.person) ?? { minutes: 0, lights: 0, said: 0 }; q.minutes += o.minutes; q.lights++; q.said += o.sign; l.set(o.person, q) } w.late = 0; return Object.fromEntries([...l].map(([id, q]) => [id, { minutes: Math.round(q.minutes), said: q.said, some: q.lights > 0 }])) }; return { club, s, w, store, flies }
}
const is = n => ({ minutes: n, said: n, some: true })

test('two people moved while the page was closed: two groups of lights, with their minutes', () => {
  const { club, w, flies } = room('2030-05-06', { ada: 10, ben: 0, cleo: 40 }); w.shower(); assert.deepEqual(flies(), {}, 'the first visit remembers, and shows nothing'); club.by.ada += 20; club.by.ben += 35; w.shower(); assert.deepEqual(flies(), { ben: is(35), ada: is(20) }); w.shower(); assert.deepEqual(flies(), {}, 'and only once')
})
test('the whale flew: the new tank has what was carried over, and no light comes for that', () => {
  const { club, w, flies } = room('2030-05-06', { ada: 228, ben: 394 }); w.shower(); club.tank = { on: true, number: 2, fuel: 622, by: [['ben', 394], ['ada', 228]] }; w.shower(); assert.deepEqual(flies(), {})
  // what came in during the film does fly in when it is over, and only that
  w.s.place.mode = 'film'; club.by.ben += 25; w.moved('ben', 25); assert.deepEqual(flies(), {}); w.s.place.mode = 'home'; w.shower(); assert.deepEqual(flies(), { ben: is(25) })
})
test('a new week counts from its start; without a memory only what the page kept itself; a club without a tank has no lights', () => {
  const a = room('2030-05-06', { ada: 200, ben: 90 }); a.w.shower(); a.club.week = '2030-05-13'; a.club.by = { ada: 15, ben: 0 }; a.w.shower(); assert.deepEqual(a.flies(), { ada: is(15) }); a.club.tank.on = false; a.club.by.ada = 60; a.w.shower(); assert.deepEqual(a.flies(), {})
  const b = room('2030-05-06', { ada: 30 }); b.s.place.memory.get = () => ({}); b.s.place.mode = 'film'; b.w.moved('ada', 12); b.w.moved('ada', 8); b.s.place.mode = 'home'; b.w.shower(); assert.deepEqual(b.flies(), { ada: is(20) })
  // what an older page left in the memory is no reason for a shower
  const c = room('2030-05-06', { ada: 30 }, { heart: { number: 1, by: [] } }); c.w.shower(); assert.deepEqual(c.flies(), {})
})
test('somebody moves while one looks: the lights start at once, and the page knows it', () => {
  const { club, w, flies } = room('2030-05-06', { ada: 0 }); globalThis.document.hidden = false; w.shower(); club.by.ada = 45; w.moved('ada', 45); assert.deepEqual(flies(), { ada: is(45) }); w.shower(); assert.deepEqual(flies(), {})
})
