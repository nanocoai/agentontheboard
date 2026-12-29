// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/soccer-morning.test.mjs : the morning before the match. It ends by itself as the seats fill, and the small
// gardeners go round everybody, stop where one sees them, and have driven off when it is over.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { page, stage } from './things-room.mjs'
const { Garden } = await page('soccer/garden.js'), { Mowers } = await page('soccer/mowers.js'), { Home } = await page('soccer/home.js'), { EACH } = await page('soccer/water.js'), room = await stage(), { T } = room, R = 17, A0 = 0.86
const nothing = new Proxy(() => nothing, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : nothing, apply: () => nothing }), wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

test('the sun climbs with the seats: early at the first ones, day when a third of them is taken', () => {
  const s = { scene: { add() {} }, club: { tank: { on: true, share: 0 } }, cup: { on: false, counts: false, dress: 0 }, act: null }, g = new Garden(s), at = share => { s.club.tank.share = share; return g.want }
  assert.equal(at(0), 1); assert.ok(at(0.04) > 0.99); let was = 1; for (let k = 0.05; k < 0.34; k += 0.01) { const w = at(k); assert.ok(w <= was, `later at ${k.toFixed(2)}`); was = w } for (const k of [0.334, 0.5, 1]) assert.equal(at(k), 0)
  at(0); s.act = {}; assert.equal(g.want, 0, 'a game or a match'); s.act = null; s.cup.on = true; assert.equal(g.want, 0, 'Cup Night'); s.cup.on = false; s.cup.dress = 1; assert.equal(g.want, 0, 'the day after it, in the night dress'); s.cup.dress = 0; s.club.tank.on = false; assert.equal(g.want, 0, 'a club without seats to fill')
})

for (const [name, people, aspect, mine, stops = true] of [['home side, wide', 9, 1.78, 0], ['away side, wide', 9, 1.78, 1], ['upright', 4, 0.46, 0], ['away side, upright', 4, 0.46, 1], ['upright, and full of people', 9, 0.46, 0, false], ['a full pitch', 26, 1.78, 0], ['alone', 1, 1.78, 1]]) test(`the gardeners: ${name}`, () => {
  const players = Array.from({ length: people }, (_, i) => ({ id: 'p' + i, name: 'P' + i, cast: 'bot-mint', worn: {}, me: !i })), club = { me: 'p0', players, here: new Set(players.map(p => p.id)), moved: () => ({ week: { counted: 30 } }), thing: () => null }, team = { hex: '#ff8a3d', deep: '#b34d10' }
  const s = { kit: room.kit, camera: room.camera, club, teams: { mine, all: [team, team], of: () => mine }, look: { shape: aspect, aspect, flying: false, calm: { matches: false }, at: new T.Vector3(), fit: (x, y) => Math.atan(Math.max(y, x / aspect)) * 360 / Math.PI }, dress: { wear() {}, moves: null }, crowd: { keep() {} }, sparks: nothing, bits: nothing, sound: nothing, trace: { near: () => 0.5, pan: () => 0 }, place: { who: null, taps: { more: [] } }, time: 0, act: null }
  const home = s.home = new Home(s); s.live = home.live; home.build(new T.Group()); const heads = Array.from({ length: EACH * 2 }, (_, i) => ({ a: A0 + (i % EACH + 0.5) / EACH * Math.PI * 2, w: i < EACH ? 8.9 : -8.9, s: i < EACH ? 1 : -1 })); s.garden = { want: 1, much: 1, water: { heads } }
  const g = new Mowers(s); g.build(); assert.equal(s.place.taps.more.length, 3); const { S } = home, on = () => [...home.friends.values()].filter(f => f.here && f.body.frame.visible).map(f => [-S * wrap(f.walk.a - A0) * R, S * f.walk.w, f.id]); let near = 9, who = '', seen = 0, rounds = 0, was = ''
  for (let t = 0, n = 0; t < 75; t += 1 / 24) { if (n++ % 8 === 0) home.update(1 / 3, null); g.update(1 / 24); if (g.state !== was) { if (g.state === 'stand') { rounds++; const [m] = g.men; if (Math.abs(m.x) < g.side(m.y) - 0.3) seen++ } was = g.state } if (!g.here) continue; for (const [x, y, id] of on()) for (const m of g.men) { const d = Math.hypot(m.x - x, m.y - y); if (d < near) { near = d; who = `${id} at ${x.toFixed(1)} ${y.toFixed(1)}, ${t.toFixed(1)} s, ${g.state}` } } }
  if (stops) assert.ok(rounds >= 1, 'they stopped'); assert.equal(seen, rounds, 'always where one sees them'); assert.ok(near > 0.55, `${near.toFixed(2)} m from ${who}`)
  for (let t = 0; t < 60 && (!g.here || Math.abs(g.men[0].x) > 2); t += 1 / 30) g.update(1 / 30); assert.ok(g.here); s.garden.want = 0; let left = 0; while (g.here && left < 20) { g.update(1 / 30); left += 1 / 30 } assert.ok(left < 9, `gone after ${left.toFixed(1)} s`); for (let t = 0; t < 30; t += 1 / 30) { g.update(1 / 30); assert.ok(!g.here, 'and they do not come back by day') }
})

test('a sound that the ring makes for the first time while the page runs takes no name that the engine has', () => {
  const read = f => readFileSync(new URL(f, import.meta.url), 'utf8'), has = new Set([...read('../../public/engine/sound.js').matchAll(/this\.(\w+)|^ {2}(\w+)\(/gm)].map(m => m[1] ?? m[2])), late = [...read('../public/soccer/song.js').matchAll(/this\.(\w+) \?\?=/g)].map(m => m[1]); assert.ok(late.length > 3); assert.deepEqual(late.filter(n => has.has(n)), [])
})
