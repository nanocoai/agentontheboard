// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/soccer-names.test.mjs : who is called what on the ring. A guest reads "You" and never "Somebody"; the boards
// round the pitch name the two sides of the match that is on, also when one of them are the bots of a practice; and names over heads that
// stand close together never lie over each other.
import test from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const { Game } = await page('soccer/game.js'), { Match } = await page('soccer/match.js'), { Teams } = await page('soccer/teams.js'), { Side } = await page('soccer/side.js'), { News } = await page('soccer/news.js'), { apart, NAMES } = await page('soccer/signs.js')

test('a guest is "You", who sits next to a guest is "Player 2", members have their names', () => {
  const people = { ada: 'Ada', ben: 'Ben' }, club = { guest: false, person: id => id ? { first: people[id] ?? 'Somebody' } : null }
  const game = (me, seats, guest, others = []) => { club.guest = guest; const n = id => club.person(id)?.first ?? ''; return Object.assign(Object.create(Game.prototype), { stage: { club }, room: 'open', result: null, live: { seat: seats[0], seats, state: 'on', game: { score: [1, 2], phase: 'play', round: 1 }, people: [...seats.map((seat, i) => ({ seat, id: me, name: i ? `${n(me)} 2` : n(me), me: true })), ...others.map(([id, seat]) => ({ seat, id, name: n(id), me: false }))] } }) }
  const says = g => g.told.seats.filter(s => !s.robot).map(s => s.name), at = (g, i) => g.name(i)
  assert.deepEqual(says(game('x1', [0], true, [['ben', 4]])), ['You', 'Ben']); assert.deepEqual(says(game('x1', [4, 5], true)), ['You', 'Player 2']); assert.deepEqual(says(game('ada', [0], false, [['x2', 4]])), ['Ada', 'Somebody']); assert.deepEqual(says(game('ada', [0, 1], false)), ['Ada', 'Ada 2'])
  assert.equal(at(game('x1', [0], true), 0), 'You'); assert.equal(at(game('x1', [0, 1], true), 1), 'Player 2'); assert.equal(at(game('ada', [0, 1], false), 1), 'Ada 2'); assert.equal(at(game('ada', [0], false), 0), 'You'); assert.equal(at(game('ada', [0], false), 6), NAMES[6]); assert.equal(game(null, [0], true).told.seats[0].name, 'You')
})

test('the boards say who plays, and after the match the two teams of the club again', () => {
  document.body ??= {}; document.body.classList ??= { add() {}, remove() {}, toggle() {} }; document.documentElement ??= { style: { setProperty() {} } }
  const words = [], pen = new Proxy({}, { get: (_, k) => k === 'fillText' ? t => words.push(t) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true }), club = { name: 'Orbit United', teams: [{ id: 'a', name: 'Suns', colour: '#ff8a3d' }, { id: 'b', name: 'Moons', colour: '#3d6bff' }] }, teams = new Teams(club), signs = { colours() { this.names = [0, 1].map(i => teams.name(i)) }, clear() {}, hint() {} }
  const stage = { club, teams, signs, cast: { field() {}, calm() {}, men: [] }, dress: {}, axis: {}, goals: { swap: {} }, sound: {}, crowd: {}, look: {} }, side = stage.side = Object.assign(Object.create(Side.prototype), { stage, canvas: { getContext: () => pen }, softer: { getContext: () => pen }, led: {}, spill: {} }), said = () => { const l = words.splice(0); return ['SUNS', 'MOONS', 'BOTS'].filter(n => l.includes(n)) }
  side.score(); assert.deepEqual(said(), ['SUNS', 'MOONS'])
  for (const [home, away, want] of [['Suns', 'Bots', ['SUNS', 'BOTS']], ['Bots', 'Moons', ['MOONS', 'BOTS']], ['Suns', 'Moons', ['SUNS', 'MOONS']]]) {
    const m = Object.assign(Object.create(Match.prototype), { stage, m: { home: { name: home }, away: { name: away } }, plan: { men: [], story: { n: [5, 5] } }, live: { people: [] }, moves: new Map(), index: () => -1, fresh() {} })
    m.open(); assert.deepEqual(said(), want, `${home} v ${away}`); assert.deepEqual(signs.names, [home, away]); m.close(); assert.deepEqual(signs.names, ['Suns', 'Moons']); side.score(); assert.deepEqual(said(), ['SUNS', 'MOONS'], 'after it')
  }
  // the last result, while nobody plays
  const told = last => { stage.club = { ...club, tank: { goal: 300, fuel: 20 }, fixture: { last }, here: new Set(), now: Date.now() }; side.tell(new News(stage).lines()); return said() }
  assert.deepEqual(told({ home: { id: 'a', name: 'Suns' }, away: { id: 'bots', name: 'Bots' }, score: [2, 1] }), ['SUNS', 'BOTS']); assert.deepEqual(new News(stage).lines()[3], { score: [2, 1], names: ['Suns', 'Bots'] })
  assert.deepEqual(told({ home: { id: 'b', name: 'Moons' }, away: { id: 'a', name: 'Suns' }, score: [2, 1] }), ['SUNS', 'MOONS']); assert.deepEqual(new News(stage).lines()[3], { score: [1, 2], names: ['Suns', 'Moons'] }); assert.deepEqual(told(null), ['SUNS', 'MOONS'])
})

test('names over heads never lie over each other, and whoever is nearest keeps his place', () => {
  let n = 7; const dice = () => (n = n * 16807 % 2147483647) / 2147483647, over = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && a.top > b.top - b.h && a.top - a.h < b.top
  for (let k = 0; k < 400; k++) {
    const l = Array.from({ length: 1 + Math.floor(dice() * 11) }, (_, i) => ({ i, x: 300 + dice() * 240, y: 120 + dice() * 60, w: 34 + dice() * 90, h: 18 + dice() * 6, far: 3 + dice() * 20 })); assert.equal(apart(l), l); const near = l.reduce((a, b) => a.far < b.far ? a : b)
    for (const a of l) { assert.ok(a.top <= a.y, 'nobody goes down into a face'); assert.ok(a.y - a.top < 27 * l.length + 70, `${(a.y - a.top).toFixed(0)} up`); for (const b of l) if (a !== b) assert.ok(!over(a, b), `${k}: ${a.i} and ${b.i}`) } assert.equal(near.top, near.y)
  }
  const free = [{ x: 0, y: 50, w: 40, h: 20, far: 3 }, { x: 60, y: 50, w: 40, h: 20, far: 4 }]; apart(free); assert.ok(free.every(o => o.top === o.y), 'who is free stays')
})
