// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/soccer-crowd.test.mjs : the people in the stands live. Nobody does one thing for ever; a goal wakes the one
// side and silences the other, and many jump up when a shot was close.
import test from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const { Crowd } = await page('soccer/crowd.js'), T = await page('vendor/three/build/three.webgpu.js'), CLIPS = ['sit', 'idle', 'wave', 'cheer', 'dance', 'talk', 'complain', 'highfive']
const empty = () => ({ n: 0, begin() {}, add() {}, end() {} }), box = v => ({ value: v })
const stand = () => {
  const fans = Array.from({ length: 400 }, (_, i) => ({ a: i / 400 * Math.PI * 2, h: 0.6, w: i % 2 ? 13 : -13, side: i % 2 ? 1 : -1, team: i % 2, on: true, grow: 1, kept: false, row: 1, kind: 0, seat: 0, x: 0, y: 0, size: 0.8, seed: 0.5, clip: 'idle', mood: 1, phase: 0, speed: 1, hop: 0, left: (i * 0.37) % 5, data: [] }))
  const c = Object.assign(Object.create(Crowd.prototype), { fans, stage: { cup: null, wave: { age: 99, far: box(0), from: box(0) } }, t: 0, time: box(0), fly: box(0), high: box(1), party: box(0), away: 0, joy: [0, 0], sad: [0, 0], ball: box(new T.Vector3()), proj: new T.Matrix4(), frustum: new T.Frustum(), sphere: new T.Sphere(new T.Vector3(), 1), ridge: box(new T.Vector2()), ola: null, lots: [[empty(), empty(), empty()]], sticks: empty(), scarves: empty(), flags: empty(), rows: [Object.fromEntries(CLIPS.map(k => [k, { from: 0, frames: 30, long: 1 }]))] })
  const camera = new T.PerspectiveCamera(), balls = { at: [new T.Vector3()] }, go = (s, heat = 0.4) => { for (let t = 0; t < s; t += 1 / 30) c.update(1 / 30, { game: { pull: 1 } }, balls, 0, camera, heat) }; return { c, fans, go }
}
const share = (l, f) => l.filter(f).length / l.length

test('nobody does the same thing for ever', () => {
  const { fans, go } = stand(), seen = fans.map(f => new Set([f.clip + f.phase])); for (let k = 0; k < 40; k++) { go(0.5); fans.forEach((f, i) => { seen[i].add(f.clip + f.phase); assert.ok(f.left > -0.1, `somebody has done "${f.clip}" for ${(-f.left).toFixed(1)} s too long`) }) }
  assert.ok(seen.every(s => s.size > 2), 'in twenty seconds everybody has done three things'); assert.ok(new Set(fans.map(f => f.clip)).size >= 4)
})
test('a goal: the one side jumps, the other one is quiet; a shot that was close: many jump up', () => {
  const { c, fans, go } = stand(), [mine, theirs] = [0, 1].map(t => fans.filter(f => f.team === t)), glad = f => ['cheer', 'dance', 'highfive'].includes(f.clip); go(6); c.calm(); c.goal(0); go(0.5); assert.ok(share(mine, glad) > 0.95, `${share(mine, glad)} of the winners jump half a second after the goal`); assert.ok(share(theirs, f => ['complain', 'sit'].includes(f.clip)) > 0.95, 'nobody cheers for the others')
  go(30); c.calm(); const was = fans.map(f => f.phase); c.surge(0.6); go(1 / 30); const up = share(fans, (f, i) => f.clip === 'cheer' && f.hop === 0.08); assert.ok(up > 0.45 && up < 0.75, `${up} jump up`); assert.ok(was.some((p, i) => p !== fans[i].phase))
})
