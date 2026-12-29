// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/soccer-calm.test.mjs : what somebody sees who has asked for less motion. The camera stands, or goes along
// softly; it never swings round, and the own robot is in the picture, on a wide screen and on an upright one, wherever it runs and flies.
import test from 'node:test'
import assert from 'node:assert/strict'
import { simulateSoccer } from '../../../server/src/matches/soccer.ts'
import { Plan } from '../public/soccer/plan.js'
import { page } from './things-room.mjs'
const T = await page('vendor/three/build/three.webgpu.js'), { Eye } = await page('soccer/eye.js'), { Pictures } = await page('soccer/pictures.js'), { rules } = await page('play/soccer.js'), { PI, abs, atan2, cos, floor, max, min, sin } = Math
const SHAPES = [['a wide screen', 1.78], ['a phone on its side', 2.16], ['an old screen', 1.33], ['an upright phone', 0.462], ['an upright tablet', 0.75]], fit = aspect => (x, y) => min(86, 2 * atan2(max(x / aspect, y), 1) * 180 / PI), looks = aspect => ({ aspect, shape: aspect, calm: { matches: true }, fit: fit(aspect) }), high = (l, k) => l.sort((a, b) => a - b)[floor((l.length - 1) * k)]

test('in play it follows softly and never loses the own robot', () => {
  for (const [name, aspect] of SHAPES) {
    let out = 0, all = 0, dark = 0, hops = 0; const turns = [], cam = new T.PerspectiveCamera(60, aspect, 0.1, 400), P = new T.Vector3(), B = new T.Vector3(), was = new T.Quaternion()
    for (const seed of [1, 2, 3, 4]) {
      // somebody who runs where he likes, flies now and then and has no eye for the ball
      let n = seed * 48271, left = 0, way = [0, 0], fly = 0; const dice = () => (n = n * 16807 % 2147483647) / 2147483647, eye = new Eye(looks(aspect), () => { hops++; dark = 24 }), g = rules.fresh(seed * 7919, { level: 'normal' }), hands = Array(8).fill(null), man = { i: 0, a: 0, c: new T.Vector3() }
      for (let i = 0; i < 30 * 60; i++) {
        if (--left < 0) { const a = dice() * PI * 2, k = dice() < 0.15 ? 0 : 1; left = 20 + floor(dice() * 150); way = [cos(a) * k, sin(a) * k]; fly = dice() < 0.12 ? 60 : 0 } hands[0] = rules.clean({ x: way[0], y: way[1], jump: fly-- > 0 }); rules.step(g, hands); g.events.length = 0; const [p] = g.players, b = g.balls.find(b => b.on) ?? g.balls[0]; if (g.phase === 'ready' && g.n === 1) eye.fresh = true
        eye.update(1 / 60, { game: g, at: j => g.players[j] }, Object.assign(man, { c: man.c.set(p.x, p.y, p.z) }), [B.set(b.x, b.y, b.z)], 0, { look: [0, 0] }, aspect); cam.position.copy(eye.at); cam.quaternion.copy(eye.q); cam.fov = eye.lens; cam.updateProjectionMatrix(); cam.updateMatrixWorld()
        if (i && !dark) turns.push(was.angleTo(cam.quaternion) * 180 / PI * 60); was.copy(cam.quaternion); if (dark) { dark--; continue } P.copy(man.c).project(cam); all++; if (max(abs(P.x), abs(P.y)) > 0.99 || P.z > 1) out++
      }
    }
    const turn = high(turns, 0.99); assert.ok(out / all < 0.025, `${name}: the own robot is out of the picture ${(out / all * 100).toFixed(1)} of 100 times`); assert.ok(turn < 70, `${name}: it turns with ${turn.toFixed(0)} degrees a second`); assert.ok(hops / (all / 3600) < 10, `${name}: ${hops} dark moments in ${(all / 3600).toFixed(1)} minutes`)
  }
})
test('the club\'s match: cameras that stand or slide, and every goal once more', () => {
  const at = [['gk', 0.04, 0.5], ['def', 0.19, 0.33], ['def', 0.19, 0.67], ['mid', 0.31, 0.5], ['fwd', 0.43, 0.5]], team = k => ({ players: at.map(([role, x, y], i) => ({ id: k + i, role, spot: [x, y], stats: { speed: 50 + i * 5, power: 60 - i * 4, stamina: 50, form: 50 } })) }), home = team('h'), away = team('a')
  for (const seed of [977, 1954, 2931]) for (const [name, aspect] of SHAPES) {
    const r = simulateSoccer({ home: home.players, away: away.players, seed }), p = new Plan({ id: 'm' + seed, seed, home, away, ...r }), c = new Pictures(p, looks(aspect)), o = { at: new T.Vector3(), q: new T.Quaternion(), lens: 60 }, was = { shot: null, q: new T.Quaternion() }; let most = 0
    assert.equal(c.list.filter(s => s.kind === 'again').length, r.timeline.filter(e => e.kind === 'goal').length); assert.ok(c.list.length < c.lists[0].length, 'fewer pictures than for everybody else')
    for (let t = p.from; t < p.to; t += 0.05) { const s = c.at(t); assert.ok(s.show <= t + 1e-9); c.pose(t, s, o); if (was.shot === s.shot) most = max(most, was.q.angleTo(o.q) * 180 / PI * 20); was.shot = s.shot; was.q.copy(o.q) } assert.ok(most < 24, `${name}, match ${seed}: a camera turns with ${most.toFixed(0)} degrees a second`)
  }
})
