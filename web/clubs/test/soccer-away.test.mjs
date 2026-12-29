// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/soccer-away.test.mjs : a page that nobody looks at for a while, and then somebody does again. What the club
// moved meanwhile flows into the stands as one stream; and of a game that the others have played on, nothing is told that is long over.
// And a club that keeps no count of its minutes has good stands all the same.
import test from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const { Stands } = await page('soccer/stands.js'), { Game } = await page('soccer/game.js'), { Film } = await page('soccer/film.js'), { News } = await page('soccer/news.js'), { Eye } = await page('soccer/eye.js'), T = await page('vendor/three/build/three.webgpu.js'), { rules } = await page('play/soccer.js'), none = () => {}
const look = on => { document.hidden = !on }

// 300 seats for 100 minutes: three for each
const ring = () => {
  const by = { ada: 10, ben: 10 }, people = { ada: { id: 'ada', team: 'a' }, ben: { id: 'ben', team: 'b' } }, heard = { rise: 0, flock: 0 }, club = { me: 'ada', person: id => people[id] ?? null, get tank() { const l = Object.entries(by); return { on: true, goal: 100, fuel: l.reduce((s, e) => s + e[1], 0), number: 1, by: l } } }
  const fans = Array.from({ length: 300 }, (_, i) => ({ a: (i % 50) / 50 * 6.28, h: 1, w: i % 2 ? 13 : -13, row: i % 6, side: i % 2 ? 1 : -1, team0: i % 2 ? 0 : 1, team: i % 2 ? 0 : 1, size: 1 })), spot = { set: none, distanceTo: () => 5 }
  const s = { club, warming: false, teams: { of: id => people[id]?.team === 'b' ? 1 : 0 }, crowd: { fans, my: { value: spot }, surge: none, moodOf: () => 0 }, look: { calm: { matches: false } }, place: { mode: 'home' }, home: { person: () => null, middle: { x: 0, y: -15, z: 13 } }, signs: { rise: () => heard.rise++ }, sound: { leave: none, flock: () => heard.flock++, seat: none }, sparks: { flash: none, burst: none, one: none } }
  const st = new Stands(s).build(); st.open = true; st.sync(); const sat = () => fans.filter(f => f.on === true).length, go = sec => { for (let t = 0; t < sec; t += 1 / 30) st.update(1 / 30, { one: none }) }, moved = (id, n) => { by[id] += n; st.spark({ person: id, minutes: n }); st.sync() }; return { s, st, sat, go, moved, heard }
}

test('minutes that come while nobody looks flow in as one stream', () => {
  look(true); const { st, sat, go, moved, heard } = ring(); assert.equal(sat(), 60); moved('ben', 5); assert.equal(heard.rise, 1); go(4); assert.equal(sat(), 75, 'a spark that somebody sees')
  look(false); for (let i = 0; i < 12; i++) moved(i % 2 ? 'ada' : 'ben', 5); assert.deepEqual([heard.rise, st.queue.length, st.lights.length, sat()], [1, 0, 0, 75], 'nothing piles up'); look(true); st.seen(); assert.deepEqual([heard.rise, heard.flock], [1, 1]); assert.ok(st.lights.length > 20 && st.lights.length <= 130, `${st.lights.length} lights`); go(7); assert.equal(sat(), 255); assert.equal(st.lights.length, 0); assert.ok(Math.abs(st.share - 0.85) < 1e-9)
  st.seen(); assert.equal(heard.flock, 1, 'only once'); moved('ada', 5); assert.equal(heard.rise, 2); go(4); assert.equal(sat(), 270)
})
test('during a game, and with less motion, they sit there already', () => { for (const [mode, calm] of [['play', false], ['watch', false], ['home', true]]) { look(true); const { s, st, sat, moved, heard } = ring(); s.place.mode = mode; s.look.calm.matches = calm; look(false); moved('ben', 20); look(true); st.seen(); assert.equal(sat(), 120); assert.deepEqual([heard.flock, st.lights.length], [0, 0]) } })

test('a game that went on without me tells nothing old, and the boards are right', () => {
  const told = [], boards = [], flags = { on: 0 }, stage = { film: new Film(), signs: { clear: none, said: none, hint: none }, eye: { hero: {}, fresh: false, at: { x: 0 }, update: none }, goals: { flash: { value: { set: none } } }, axis: {}, cast: { men: [], balls: [], calm: () => flags.on++, mood: none }, sound: { mode: 'float' }, side: { score: s => boards.push([...s]) }, look: { aspect: 1.6 }, hands: {}, balls: { at: [] } }; document.body ??= {}; document.body.classList = { add: none, remove: none, toggle: none }
  const game = rules.fresh(3); game.score = [2, 1]; const live = { alone: false, game, seat: 0, seats: [0], events: [], moods: [] }, g = Object.assign(Object.create(Game.prototype), { stage, live, show: null, glad: { stop: none, update: none }, asked: 0, boards: 0, soon: 1, cutIn: 0.1, fire: 4, replay: none, happen: e => told.push(e.type) }), frame = (...events) => { live.events = events.map(type => ({ type })); g.after(1 / 60, { by: 'keys' }, 1) }
  stage.film.kick(1, 0); frame('kick'); assert.deepEqual(told.splice(0), ['kick']); g.seen(); assert.deepEqual([g.soon, g.cutIn, g.fire, stage.eye.hero, stage.eye.fresh, stage.film.kicks.length, stage.film.on], [0, 0, 0, null, true, 0, false]); frame('goal', 'goal', 'warn', 'end', 'goal'); for (let i = 0; i < 80; i++) frame(); assert.deepEqual(told, []); assert.deepEqual(boards.at(-1), [2, 1]); assert.equal(stage.sound.mode, ''); frame('goal'); assert.deepEqual(told, ['goal'], 'and from then on everything again')
  live.alone = true; stage.eye.hero = 'x'; g.seen(); assert.equal(stage.eye.hero, 'x', 'alone nobody played on')
})

test('the robot is suddenly far away: the eye is behind it at once, and does not swing through the grass', () => {
  for (const [name, aspect] of [['wide', 1.78], ['upright', 0.46]]) for (const [from, to, ball] of [[1.5, 3.05, 2.2], [1.5, 0.1, 0.9], [3, 5.8, 5.2]]) {
    const eye = new Eye({ aspect, shape: aspect, calm: { matches: false }, fit: () => 60 }), g = rules.fresh(5), man = { i: 0, c: new T.Vector3() }, B = new T.Vector3(), P = new T.Vector3(), cam = new T.PerspectiveCamera(60, aspect, 0.1, 400), [p] = g.players, put = (a, b) => { Object.assign(p, { x: Math.sin(a) * 16.14, y: -Math.cos(a) * 16.14, z: 1, ux: -Math.sin(a), uy: Math.cos(a), vx: 0, vy: 0, vz: 0, hx: 0, hy: 0, g: 1, b: -1 }); man.a = a; man.c.set(p.x, p.y, p.z); B.set(Math.sin(b) * 16.8, -Math.cos(b) * 16.8, 0) }, frame = n => { for (let i = 0; i < n; i++) eye.update(1 / 60, { game: g, at: j => g.players[j] }, man, [B], 0, { look: [0, 0] }, aspect); eye.pose({ at: cam.position, q: cam.quaternion }); cam.fov = eye.lens; cam.updateProjectionMatrix(); cam.updateMatrixWorld() }
    g.phase = 'play'; for (const q of g.players) q.z = 40; put(from, from + 0.3); frame(120); put(to, ball); frame(1); P.copy(man.c).project(cam); assert.ok(Math.abs(P.x) < 0.7 && Math.abs(P.y) < 0.95 && P.z < 1, `${name}: the robot stands at ${P.x.toFixed(2)}, ${P.y.toFixed(2)}`); assert.ok(eye.up.dot(new T.Vector3(p.ux, p.uy, 0)) > 0.98, `${name}: up is up`); const was = cam.quaternion.clone(), side = eye.s; frame(40); assert.ok(was.angleTo(cam.quaternion) < 0.2, `${name}: it goes on turning by ${was.angleTo(cam.quaternion).toFixed(2)}`); assert.equal(eye.s, side, `${name}: it looks to the ball from the beginning`)
  }
})

test('a club that keeps no count of its minutes: good stands on both sides, and no word of a Cup Night', () => {
  look(true); const { s, sat } = ring(), off = { on: false, fuel: 0, goal: 1, share: 0, ready: false, number: 1, mine: 0, by: [], next: null, flown: [], phase: 'filling' }, club = { me: 'ada', name: 'Orbit United', person: () => null, tank: off, here: new Set(['ada', 'ben']), fixture: {}, now: Date.now() }; for (const f of s.crowd.fans) f.on = false; s.club = club
  const st = new Stands(s).build(); st.begin(false); assert.ok(sat() > 160 && sat() < 215, `${sat()} of 300`); for (const T of [0, 1]) assert.ok(s.crowd.fans.filter(f => f.on && f.team === T && f.side === (T ? -1 : 1)).length > 70); assert.ok(Math.abs(st.share - sat() / 300) < 1e-9, 'and one hears them'); st.spark({ person: 'ada', minutes: 5 }); st.sync(); st.seen(); assert.equal(st.queue.length + st.lights.length, 0)
  const news = new News({ club, teams: { all: [{ id: 'a' }, { id: 'b' }], key: 'x' }, axis: {}, side: { tell() {} }, live: { quiet: true } }), words = [...news.lines(), ...news.title()].filter(t => typeof t === 'string').join(' | '); assert.doesNotMatch(words, /cup|minute|stand|NaN|undefined/i); assert.match(words, /ORBIT UNITED/); assert.match(words, /2 of us are here/); news.update(1); assert.equal(news.stage.axis.share, 1); club.tank = { ...off, on: true, goal: 300, fuel: 20, share: 20 / 300 }; assert.match(news.lines().join(), /280 MINUTES TO CUP NIGHT/)
})
