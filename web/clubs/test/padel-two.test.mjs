// SPDX-License-Identifier: Apache-2.0
// Two people at one screen in the padel club. Once nobody could tell them apart (the second robot wore the things of the first one), after
// the cup everybody waited twenty seconds for the second one, who had no way to say "again", and with a panel open their last key ran on.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const { wishes } = await page('padel/wish.js'), { Play } = await page('padel/play.js')
const input = o => ({ by: 'keys', move: [0, 0], act: false, press: false, hits: new Set(), codes: new Set(), pointers: [], pad: null, second: null, ...o }), hand = o => ({ move: [0, 0], act: false, press: false, hits: new Set(), codes: new Set(), pad: null, ...o })
const stage = phase => Object.assign({ two: true, held: {}, held2: {}, idle: 0, idle2: 0, time0: 0, view: { camera: null }, story: { phase, mute: 0, goOn: false }, match: { turn: 1 }, live: { alone: true, people: [], seats: [0, 1], hands: [] }, song: {} }, wishes), you = { x: 0, z: 5 }

test('while a ball is in play each of the two has hands of their own', () => {
  const s = stage('match'); s.wish(input({ move: [1, 0], second: hand({ move: [0, -1], act: true }) }), you, 1 / 60); const [a, b] = s.live.hands
  assert.deepEqual([a.x, a.z, a.hit], [1, 0, false]); assert.deepEqual([b.x, b.z, b.hit], [0, -1, true])
})
test('a film, and what comes after the cup: one of them says it for the two', () => {
  for (const phase of ['rise', 'dive']) {
    let s = stage(phase); s.wish(input({ act: true, second: hand() }), you, 1 / 60); assert.ok(s.live.hands.every(h => h.hit)); s = stage(phase); s.wish(input({ second: hand({ act: true }) }), you, 1 / 60); assert.ok(s.live.hands.every(h => h.hit))
    s = stage(phase); s.story.goOn = true; s.wish(input({ second: hand() }), you, 1 / 60); assert.ok(s.live.hands.every(h => h.hit), 'less motion goes on by itself'); s = stage(phase); s.wish(input({ second: hand() }), you, 1 / 60); assert.ok(s.live.hands.every(h => !h.hit))
  }
  const s = stage('dive'); s.again = true; s.wish(input({ second: hand() }), you, 1 / 60); assert.ok(s.live.hands.every(h => h.again))
})
test('with a panel open nobody runs on', () => {
  const s = stage('match'); s.wish(input({ second: hand({ move: [1, 0] }) }), you, 1 / 60); assert.equal(s.live.hands[1].x, 1); s.wish(input({}), you, 1 / 60); assert.equal(s.live.hands[1].x, 0)
})
test('the second one wears the shirt of the team, not the things of the first one', () => {
  const done = [], ada = { id: 'ana', worn: { hat: 'cap' }, me: true }, s = { club: { person: id => id === 'ana' ? ada : null }, sides: { 1: { hex: '#f80' }, [-1]: { hex: '#08f' } }, cast: { suit: (slot, person, team, grace) => done.push([slot, person?.id ?? null, grace]) }, match: { seat: [0, 1, 2, 3], players: [0, 1, 2, 3] }, live: { people: [{ seat: 0, id: 'ana', me: true }] } }, play = Object.assign(Object.create(Play.prototype), { s, worn: [] })
  play.dress(true); assert.deepEqual(done, [[0, 'ana', false], [1, null, false], [2, null, false], [3, null, false]]); done.length = 0
  s.live.people = [{ seat: 0, id: 'ana', me: true }, { seat: 1, id: 'ana', me: true }]; play.dress(false); assert.deepEqual(done, [[1, null, true]], 'light runs up the body of the robot whose place it is now'); done.length = 0
  s.live.people = [{ seat: 0, id: 'ana', me: true }]; play.dress(false); assert.deepEqual(done, [[1, null, true]])
})
