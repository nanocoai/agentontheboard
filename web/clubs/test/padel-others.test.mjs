// SPDX-License-Identifier: Apache-2.0
// Who plays on the court while I stand at its edge (padel/others.js): the club's match first, then friends, then those who get warm for the
// next match. I am never put there without having gone there, and the points on the wall are only those that everybody may know.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const { Others } = await page('padel/others.js')
const four = { home: { team: 'one', name: 'One', colour: '#ff8800', players: [{ id: 'ben', role: 'left' }, { id: 'ada', role: 'right' }] }, away: { team: 'two', name: 'Two', colour: '#2266ff', players: [{ id: 'cleo', role: 'right' }, { id: 'bot:pixel', role: 'left' }] } }
const person = id => ({ id, first: id, me: id === 'ada' })
function room({ live = null, next = null, courts = [], tank = {}, phase = 'home', now = 0 } = {}) {
  const s = { on: false, watching: null, story: { phase }, club: { me: 'ada', teams: [], tank, world: { live, next }, courts: courts.map(c => ({ waiting: false, score: [0, 0], ...c, seats: c.seats.map(id => id && person(id)), people: c.seats.filter(Boolean).map(person) })), person, clock: m => now - m.at, shown: m => ({ score: { points: m.points } }) } }; return new Others(s)
}
const live = { id: 'now', at: 0, points: [2, 1], timeline: [{ t: 0 }, { t: 200 }], ...four }, next = { id: 'soon', at: 100, ...four }, open = { id: 'open', seats: ['dora', null, null, null], score: [3, 1] }

test('the match of the club goes first, then friends who play, then those who come before a match', () => {
  const at = o => { const w = room(o).find(); return w && [w.kind, w.id, w.four] }
  assert.deepEqual(at({ live, next, courts: [open], now: 20 }), ['match', 'now', ['ada', 'ben', 'cleo', 'bot:pixel']]); assert.deepEqual(at({ live, next, courts: [open], now: 201 - 0 }), ['court', 'open', ['dora', null, null, null]], 'when it is over the friends have the court again')
  assert.deepEqual(at({ next }), ['soon', 'soon', ['ada', 'ben', 'cleo', 'bot:pixel']]); assert.equal(at({ next: { ...next, at: 1000 } }), null, 'not an hour before'); assert.equal(at({ next, now: 130 }), null, 'a match that did not begin holds nobody'); assert.equal(at({}), null)
})
test('the fullest court is the one to be seen; a bet that waits is none; and whoever stands at the edge is not on it', () => {
  const both = { id: 'open-2', seats: ['dora', 'ben', null, 'cleo'] }; assert.equal(room({ courts: [open, both] }).find().id, 'open-2'); assert.equal(room({ courts: [{ ...open, waiting: true }] }).find(), null); assert.deepEqual(room({ courts: [{ id: 'open', seats: ['ada', null, 'ben', null] }] }).find().four, [null, null, 'ben', null]); assert.equal(room({ courts: [{ id: 'open', seats: ['ada', null, null, null] }] }).find(), null)
})
test('when the whale sets off nobody plays', () => { assert.equal(room({ live, now: 5, tank: { next: { left: 9000 } } }).find(), null); assert.equal(room({ courts: [open], phase: 'journey' }).find(), null) })
test('the lamps on the wall: the points of now, and the last ten seconds before a match', () => {
  const o = room({ live, now: 5 }); assert.equal(o.points, null); Object.assign(o, { on: true, what: o.find() }); assert.deepEqual(o.points, { 1: 2, [-1]: 1 }); assert.equal(o.left, null); const w = room({ next, now: 93.5 }); Object.assign(w, { on: true, what: w.find() }); assert.equal(w.points, null); assert.equal(w.left, 6.5); const c = room({ courts: [open] }); Object.assign(c, { on: true, what: c.find() }); assert.deepEqual(c.points, { 1: 3, [-1]: 1 })
})
