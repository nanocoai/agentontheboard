// SPDX-License-Identifier: Apache-2.0
// Whoever wins a point claps hands with the partner (padel/scenes.js): once, between the two, when their hands meet, and where one can see it.
// Once a comment in the middle of a line swallowed it, and nobody noticed: nothing breaks when a clap is missing.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const T = await import('three/webgpu'), { Scenes } = await page('padel/scenes.js')
function court({ gap = 1, state = 'point', won = 1 }) {
  const said = [], at = [], players = [0, 1, 2, 3].map(i => ({ i, seat: i, team: i < 2 ? 0 : 1, x: i & 1 ? gap / 2 : -gap / 2, z: i < 2 ? 5 : -5 })), match = { players, state, won }
  const s = { match, view: { camera: { position: { x: 0, y: 5, z: 15.9 } } }, cast: { players: [] }, song: { say: k => said.push(k) }, sparks: { flash: p => at.push([p.x, p.y, p.z]), burst() {} } }, scenes = new Scenes(s, {})
  return { scenes, match, players, said, at, run(seconds) { for (let t = 0; t < seconds; t += 1 / 60) scenes.update(t, 1 / 60) } }
}

test('two who stand together after their point clap once, with a spark between them, and then look at us', () => {
  const c = court({}); c.run(0.15); assert.deepEqual(c.said, [], 'their hands are still on the way'); assert.ok(c.players[2].turn !== undefined && c.players[3].turn !== undefined, 'they turn to each other'); c.run(0.1); assert.deepEqual(c.said, ['clap']); const [[x, y, z]] = c.at; assert.ok(x === 0 && y > 0.8 && y < 1.3 && z > -4.95 && z < -4.6, 'between them, on the side of the eye')
  c.run(1); assert.deepEqual(c.said, ['clap'], 'only once'); assert.equal(c.players[2].turn, 0); assert.equal(c.players[0].turn, undefined, 'the others do what they did'); c.match.state = 'rally'; c.run(0.1); c.match.state = 'point'; c.run(0.4); assert.deepEqual(c.said, ['clap', 'clap'], 'and again after the next point')
})
test('their heads do not touch: they stay a little apart, and the hands of both go to the same place', () => {
  const { Vector3 } = T, c = court({ gap: 0.6 }), bodies = c.players.map((p, i) => ({ i, group: { position: new Vector3(p.x, 0, p.z), updateMatrixWorld() {} }, soles: [], bone: {} })); const goals = []; c.match.won = -1; for (const [i, p] of c.players.entries()) p.team = i < 2 ? 1 : -1; c.scenes.hand = (b, p, o) => goals.push(c.scenes.between(p, o).toArray()); c.run(0.18); for (const i of [2, 3]) c.scenes.after(bodies[i], c.players[i]); assert.ok(Math.abs(bodies[2].group.position.distanceTo(bodies[3].group.position) - 0.88) < 1e-6); assert.equal(goals.length, 2); assert.deepEqual(goals[0], goals[1]); c.scenes.after(bodies[0], c.players[0]); assert.equal(bodies[0].group.position.x, c.players[0].x, 'the others stay where they are')
})
test('their hands go up in every rally: also in the second one, which begins with stop()', () => {
  const { scenes, scenes: { s: { cast } } } = court({}); s_(scenes); assert.equal(typeof cast.hands, 'function'); scenes.stop(); assert.equal(cast.hands, null, 'nobody looks any more'); s_(scenes); assert.equal(typeof cast.hands, 'function')
})
const s_ = scenes => scenes.set('', 0, 1)
test('who stands far from the partner does not clap, and nobody does in the middle of a rally', () => {
  const far = court({ gap: 3 }); far.run(1); assert.deepEqual(far.said, []); const rally = court({ state: 'rally' }); rally.run(1); assert.deepEqual(rally.said, [])
})
