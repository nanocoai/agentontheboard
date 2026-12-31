// SPDX-License-Identifier: Apache-2.0
// What stands in the house is hard, and nobody walks through anybody. The shapes are those that the page gets (public/assets/house). No browser.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { APART, Aside } from '../public/house/aside.js'
import { Cabin } from '../public/house/cabin.js'
import { hallOf } from '../public/house/halls.js'
import { Loose } from '../public/house/loose.js'
import { DESKS, X0, X1, Z0, Z1, hardOf, leap, nearest, onto, seatAt, spaces, spotsFor, standable } from '../public/house/plan.js'
import { CELL, KINDS, floors, heights } from '../tools/house/solid.mjs'
const web = new URL('../public/', import.meta.url); registerHooks({ resolve: (name, at, next) => next(name === 'three/webgpu' ? new URL('vendor/three/build/three.webgpu.js', web).href : name, at) })
const { Ways } = await import('../public/house/ways.js'), { Me } = await import('../public/house/me.js'), { hypot, sin, cos, ceil, floor, max, min, abs, PI } = Math

test('whatever stands on a floor is hard: nobody can stand in it', async () => {
  // the steps of the pool are there to walk on; and where the slide begins, one sits down on it
  const mine = g => g.to <= 0.23 || g.box[0] === 4.4 && g.of === 'hall-pool.solid'
  for (const { kind, ghosts } of await floors()) for (const g of ghosts) assert.ok(g.area < 100 || mine(g), `${kind}: something stands at ${g.box.join(' ')}, up to ${g.to} m high, and a robot can stand in it. Write it down in plan.js, styles.js or halls.js`)
})
const seatsOf = kind => [...(kind === 'roof' || hallOf(kind) ? [] : DESKS.map(d => ({ what: 'desk', ...seatAt(d.i), sit: 0.5 }))), ...spotsFor(kind).filter(q => q.sit && !hallOf(kind)?.tail?.(q.x, q.z))]
test('one gets on every seat from its free side: from the front, else over an arm, and never over its back', async () => {
  const NX = ceil((X1 - X0) / CELL); let n = 0; for (const [kind, names] of KINDS) {
    const { top } = await heights(kind, names), high = (x, z) => { let h = 0, n = 0; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const t = hypot(a, b) * CELL > 0.17 ? 0 : top[(floor((z - Z0) / CELL) + b) * NX + floor((x - X0) / CELL) + a] ?? 0; if (t) { n++; h = max(h, t) } } return n > 6 ? h : 0 }
    for (const q of seatsOf(kind)) {
      n++; const at = onto(kind, q), what = `${kind}: ${q.what} at ${q.x.toFixed(1)} ${q.z.toFixed(1)}`, d = hypot(at[0] - q.x, at[1] - q.z), front = ((at[0] - q.x) * sin(q.turn) + (at[1] - q.z) * cos(q.turn)) / d; assert.ok(standable(kind, ...at), `${what}: one stands before it`); assert.ok(d < 1.65, `${what}: ${d.toFixed(2)} m is a long jump`); assert.ok(leap(q, at) > 0.2)
      if (front > -0.3) continue; let wall = 0; for (let k = 0.3; k < d; k += 0.04) wall = max(wall, high(q.x + (at[0] - q.x) * k / d, q.z + (at[1] - q.z) * k / d)); assert.ok(wall < 0.62 || kind === 'meet' && abs(q.x - 12.55) < 0.1 /* the chair in the middle of the long table: there is no other way */, `${what}: over its back, ${wall.toFixed(2)} m`)
    }
  } assert.ok(n > 300)
})
test('whoever sits hops down to the free side, walks, and hops on the next seat', () => {
  const b = { cabin: new Cabin(0), byFloor: [[{ kind: 'court' }], [{ kind: 'tea' }], [{ kind: 'roof' }]] }, ways = new Ways(b), seat = i => { const q = seatAt(i); return { floor: 0, x: q.x, z: q.z, y: 0, seat: { x: q.x, z: q.z, turn: q.turn } } }, way = ways.go(seat(0), seat(9)), legs = [], hows = new Set(); let last = way.at.clone(), most = 0
  for (let t = 0; t < 20 && !way.over; t += 1 / 60) { way.step(1 / 60); if (legs.at(-1) !== way.leg) legs.push(way.leg); hows.add(way.how); most = max(most, way.at.distanceTo(last)); last.copy(way.at); if (way.how === 'walk') assert.ok(standable('court', way.at.x, way.at.z), 'on foot only where one can stand') }
  assert.ok(way.over); assert.deepEqual(legs, ['off', 'last', 'on']); assert.ok(hows.has('hop')); assert.ok(hypot(way.at.x - seatAt(9).x, way.at.z - seatAt(9).z) < 0.01); assert.ok(most < 0.12, `no jerk: ${most.toFixed(2)} m in one picture`)
  // somebody else is quicker, or they think of something else in the middle of the hop: they go on from there
  const two = ways.go(seat(0), seat(9)); for (let t = 0; t < 20 && two.leg !== 'on'; t += 1 / 60) two.step(1 / 60); assert.ok(two.change({ ...seat(5) })); for (let t = 0; t < 20 && !two.over; t += 1 / 60) two.step(1 / 60); assert.ok(hypot(two.at.x - seatAt(5).x, two.at.z - seatAt(5).z) < 0.01)
})
test('two who come towards each other pass, each to the right; and whoever stands there is walked round', () => {
  const walk = (who, others, may, secs = 9) => { let least = 9, side = 0; for (let t = 0; t < secs; t += 1 / 60) { const at = who.map(w => ({ x: w.x + w.a.x, z: w.z + w.a.z })); for (const [i, w] of who.entries()) { const rest = w.long - w.gone, l = [...at.filter((_, k) => k !== i), ...others]; w.a.step(1 / 60, w, w.turn, rest, l, may); if (rest > 0) { const s = min(rest, 1.7 * w.a.slow / 60); w.gone += s; w.x += sin(w.turn) * s; w.z += cos(w.turn) * s } } for (let i = 0; i < at.length; i++) for (const o of [...at.slice(i + 1), ...others]) least = min(least, hypot(at[i].x - o.x, at[i].z - o.z)); side = max(side, ...who.map(w => abs(w.a.s))) } return { least, side, there: who.every(w => w.long - w.gone < 0.01) } }, one = (x, z, turn, long) => ({ x, z, turn, long, gone: 0, a: new Aside() }), all = () => true
  const pass = walk([one(0, 0, PI / 2, 8), one(8, 0.05, -PI / 2, 8)], [], all); assert.ok(pass.there); assert.ok(pass.least > 0.5, `they pass: ${pass.least.toFixed(2)} m`)
  const round = walk([one(0, 0, PI / 2, 8)], [{ x: 4, z: 0.1 }], all); assert.ok(round.there); assert.ok(round.least > 0.55, `round somebody who stands there: ${round.least.toFixed(2)} m`)
  const at = one(0, 0, PI / 2, 8); walk([at], [], all); assert.ok(hypot(at.a.x, at.a.z) < 1e-3, 'nobody there: straight on')
  // where there is no room they wait a moment, and then squeeze through: nobody stands there for ever
  const thin = walk([one(0, 0, PI / 2, 8), one(8, 0, -PI / 2, 8)], [], (x, z) => abs(z) < 0.1, 20); assert.ok(thin.there, 'nobody is stuck'); assert.ok(APART > 0.6)
})
test('a ball that somebody walks into rolls away, off the walls, and comes to rest where it can lie', () => {
  const wall = (x, z, r) => [max(r, min(6 - r, x)), max(r, min(4 - r, z))], b = new Loose([[1, 2], [2.2, 2]], 0.16, { wall }), [a, c] = b.all; assert.equal(b.step(1 / 60, []), false, 'nothing moves by itself')
  let hit = 0, turned = 0; for (let t = 0; t < 1; t += 1 / 60) { b.step(1 / 60, [{ x: 0.6 + t * 0.4, z: 2, v: 2.7 }]); hit = max(hit, b.hit); turned = max(turned, abs(a.q[2])) } assert.ok(hit > 2, 'one hears it'); assert.ok(a.x > 1.4 || c.x > 2.4, 'it is on its way'); assert.ok(turned > 0.9, 'and it turns')
  let t = 0; while (b.step(1 / 60, []) && t < 60) t += 1 / 60; assert.ok(t < 20, 'at rest'); for (const q of b.all) { assert.ok(q.x >= 0.159 && q.x <= 5.841 && q.z >= 0.159 && q.z <= 3.841, 'in the room'); assert.ok(abs(q.y - 0.16) < 1e-6) } assert.ok(hypot(a.x - c.x, a.z - c.z) > 0.3, 'not in each other')
})

// ---- my own robot
const nothing = () => new Proxy(() => {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : nothing(), apply: () => undefined, set: () => true })
const mine = kind => Object.assign(Object.create(Me.prototype), { stage: { people: { all: [] } }, house: { raised: () => 0 }, floor: 0, robot: nothing(), v: [0, 0], turn: 0, mode: 'walk', jump: 0, rise: 0, steps: 0, busy: 0, press: 0, up: 0, asked: 0, pos: { x: 0, y: 0, z: 0 }, map: () => kind, kind: () => kind })
/** So deep is a robot at x, z in what is higher than its feet, or in a wall. */
const deep = (kind, x, z, feet = 0) => hardOf(kind).reduce((d, [x0, z0, x1, z1, tall]) => tall <= feet + 0.06 ? d : max(d, 0.27 - hypot(x - max(x0, min(x1, x)), z - max(z0, min(z1, z)))), 0.27 - min(x - X0, X1 - x, z - Z0, Z1 - 0.2 - z))
test('whoever points at a pot before the wall, or behind a counter, gets to the next place where a robot fits: not into the wall, and not through the counter', () => {
  for (const [kind] of KINDS) { const me = mine(kind); for (let x = X0; x <= X1; x += 0.23) for (let z = Z0; z <= Z1; z += 0.23) { const to = me.fits(0, x, z); if (!to || hypot(to[0] - x, to[1] - z) > 1.3) continue; assert.ok(deep(kind, ...to) < 0.13, `${kind}: whoever points at ${x.toFixed(2)} ${z.toFixed(2)} stands in something at ${to}`); const q = nearest(kind, ...to); assert.ok(standable(kind, ...to) || hypot(q[0] - to[0], q[1] - to[1]) < 0.3, `${kind}: no way leads to ${to}`) } }
})
test('whoever runs and jumps against a wall or a cupboard does not get into it, and nothing pulls them back', () => {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (const [kind] of KINDS) {
    const me = mine(kind), l = spaces(kind); for (let n = 0; n < 40; n++) {
      const [x, z] = l[floor(rnd() * l.length)]; Object.assign(me.pos, { x, z }); Object.assign(me, { v: [0, 0], jump: 0, rise: 0, asked: 0, up: me.ground(x, z) })
      for (let k = 0; k < 4; k++) { const a = floor(rnd() * 16) * PI / 8, go = [cos(a), sin(a)]; me.hop(); for (let t = 0; t < 0.9; t += 1 / 60) { const was = { ...me.pos }; me.walk(1 / 60, go, true); const { pos } = me, at = `${kind}: ${pos.x.toFixed(2)} ${pos.z.toFixed(2)}`; assert.ok(min(pos.x - X0, X1 - pos.x, pos.z - Z0, Z1 - pos.z) > 0.2, `${at} is in the wall`); assert.ok(hypot(pos.x - was.x, pos.z - was.z) < 0.25, `${at}: with one jerk from ${was.x.toFixed(2)} ${was.z.toFixed(2)}`); if (!(me.jump > 0)) assert.ok(deep(kind, pos.x, pos.z, me.up) < 0.07, `${at} is in something`) } }
    }
  }
})
