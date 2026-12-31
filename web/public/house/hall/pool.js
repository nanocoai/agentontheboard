// SPDX-License-Identifier: Apache-2.0
// The Pool: its water, its words, what floats in it and who. (The room: tools/house/halls/pool.js. Its measures: ../halls.js.)
import { POOL } from '../halls.js'
import { X1, Z0 } from '../measures.js'
import { mesh, painted, shape, signs, tube, word } from './kit.js'
import { notice } from './notices.js'
import { Water } from './water.js'
import { apart } from './swim.js'
import { duck, mattress, ring } from './things.js'
const { sin, cos, PI, atan2, exp, hypot, max, min } = Math, D = POOL.deck, clamp = (x, a, b) => max(a, min(b, x)), wrap = a => a - Math.floor(a / (PI * 2) + 0.5) * PI * 2
const CORAL = '#d8452b', TEAL = '#12696b', INK = '#2b2622', board = (c, W, H) => { c.fillStyle = TEAL; c.fillRect(0, 0, W, H * 0.2) }
const SIGNS = [
  notice('pool'),
  { at: [9.1, 4.3, Z0 + 0.06], w: 8.4, h: 1.3, dense: 120, glow: 2.6, draw: (c, W, H) => tube(c, 'CONNECTION POOL', W, H, '#ff5b3c') },
  { at: [9.1, 3.42, Z0 + 0.06], w: 3.2, h: 0.5, dense: 160, glow: 1.5, draw: (c, W, H) => tube(c, 'max. 10 connections', W, H, '#4fe0d6', { weight: 400, space: 0.04 }) },
  // the rules, where one comes up
  { at: [-4.1 - 0.0062, D + 1.12, 0.55 + 0.0305], turn: -0.2, w: 0.88, h: 0.94, dense: 420, draw: (c, W, H) => { board(c, W, H); word(c, 'POOL RULES', W, H * 0.2, { colour: '#fff', weight: 700, share: 0.62, space: 0.06 }); ['No running. Tests are fine.', 'Close your connection', 'when you leave.', 'No pushing on Fridays.', 'Leaks? Tell ops.'].forEach((t, i) => word(c, t, W, 0, { x: W * 0.07, y: H * [0.34, 0.49, 0.58, 0.73, 0.88][i], px: H * 0.082, align: 'left', colour: INK, weight: i === 2 ? 500 : 600 })) } },
  // the cabins
  ...['localhost', '0.0.0.0', '::1'].map((t, i) => ({ at: [[-3.62, -2.2, -0.78][i], D + 1.0, Z0 + 0.52 + 0.5 + 0.0445], w: 0.48, h: 0.13, dense: 420, draw: (c, W, H) => word(c, t, W, H, { share: 0.72, colour: INK, weight: 600 }) })),
  { at: [7.72, D + 1.36, Z0 + 0.0785], w: 2.6, h: 0.26, dense: 260, draw: (c, W, H) => word(c, 'RING BUFFER', W, H, { share: 0.74, colour: TEAL, weight: 700, space: 0.12 }) },
  { at: [13.0, D + 1.42, Z0 + 0.0665], w: 0.62, h: 0.3, dense: 420, draw: (c, W, H) => { word(c, 'MEMORY LEAK', W, 0, { y: H * 0.34, px: H * 0.3, colour: CORAL, weight: 700 }); word(c, 'known issue since v0.3', W, 0, { y: H * 0.7, px: H * 0.2, colour: INK, weight: 500 }) } },
  // the bar, and the steps of somebody who came straight out of the water
  { at: [POOL.bar.x + cos(0.8) * 0.8625, D + 0.55, POOL.bar.z + sin(0.8) * 0.8625], turn: PI / 2 - 0.8, w: 0.88, h: 0.38, dense: 420, draw: (c, W, H) => { word(c, 'CACHE BAR', W, 0, { y: H * 0.36, px: H * 0.42, colour: TEAL, weight: 800, space: 0.05 }); word(c, 'cold drinks, warm cache', W, 0, { y: H * 0.77, px: H * 0.19, colour: INK, weight: 500 }) } },
  { at: [5.35, D + 0.006, 0.05], lean: -PI / 2, w: 3.0, h: 3.2, dense: 70, draw: steps },
  // on the stone at the edge of the water
  { at: [-1.1, D + 0.0245, 1.86], lean: -PI / 2, w: 1.5, h: 0.17, dense: 300, draw: (c, W, H) => word(c, 'DEEP COPY 1.0', W, H, { share: 0.86, colour: TEAL, weight: 700, space: 0.06 }) },
  { at: [12.3, D + 0.0245, 1.86], lean: -PI / 2, w: 1.9, h: 0.17, dense: 300, draw: (c, W, H) => word(c, 'SHALLOW COPY 0.4', W, H, { share: 0.86, colour: TEAL, weight: 700, space: 0.06 }) },
  { at: [-1.86, POOL.board.y + 0.028, POOL.board.z], lean: -PI / 2, w: 0.62, h: 0.26, dense: 320, draw: (c, W, H) => word(c, 'JMP', W, H, { share: 0.95, colour: TEAL, weight: 800, space: 0.08 }) }
]
// wet feet from the ladder to the bar: two and two, drops beside them, and they get fainter as they dry
function steps(c, W, H) {
  const from = [W * 0.1, H * 0.97], to = [W * 0.86, H * 0.05], n = 11, bend = t => [from[0] + (to[0] - from[0]) * t + sin(t * PI) * W * 0.09, from[1] + (to[1] - from[1]) * t], R = (i, k) => (sin(i * 12.9898 + k * 78.233) * 43758.5453 % 1 + 1) % 1
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, [x, y] = bend(t), [x2, y2] = bend(t + 0.02), a = atan2(y2 - y, x2 - x), s = i % 2 ? 1 : -1, px = x - sin(a) * s * H * 0.028, py = y + cos(a) * s * H * 0.028; c.globalAlpha = 0.5 * (1 - 0.55 * t); c.fillStyle = '#3c2413'; c.save(); c.translate(px, py); c.rotate(a); c.beginPath(); c.ellipse(0, 0, H * 0.034, H * 0.021, 0, 0, 7); c.fill(); c.restore(); for (let k = 0; k < 3; k++) { c.globalAlpha = 0.4 * (1 - 0.6 * t); c.beginPath(); c.arc(x + (R(i, k) - 0.5) * H * 0.14, y + (R(i, k + 9) - 0.5) * H * 0.09, H * (0.0035 + 0.005 * R(i, k + 5)), 0, 7); c.fill() } } c.globalAlpha = 1
}
const wet = (x, z) => x > POOL.x0 && x < POOL.x1 && z > POOL.z0 && z < POOL.z1, SWIM = 6 // so many of the office swim at a time, and you
export class Hall {
  constructor(s, q, group) {
    const { light } = s; Object.assign(this, { s, q, t: 0, drip: 0 }); const w = this.water = new Water(light, { ...POOL, y: POOL.water, wall: { x0: POOL.steps.x + POOL.steps.n * POOL.steps.deep, x1: X1, y0: D, y1: 2.3, z: Z0 + 0.0065 } }), skin = painted(light); this.words = signs(light, SIGNS, { wide: 1024 })
    const put = (g, at, o = {}) => { const m = mesh(g, skin); m.castShadow = true; m.layers.enable(2); group.add(m); return { m, at, x: at[0], z: at[1], turn: 0, wide: 0.6, pace: 1, phase: at[0] * 1.7 + at[1], big: 0.45, off: [0, 0], v: [0, 0], ...o } }
    const dyes = [['#e4573a', '#f6f0e4'], ['#e8b04a', '#f6f0e4'], ['#1c8587', '#f6f0e4']], round = dyes.map(([a, b]) => shape(k => ring(k, 0.33, 0.13, a, b), { seed: 3 }))
    this.floats = [put(shape(k => duck(k), { seed: 5 }), [1.7, 5.2], { turn: -0.65, wide: 1.1, pace: 0.5, big: 1.1, calm: 0.45 }), put(shape(k => mattress(k, '#e4573a', '#f6f0e4'), { seed: 2 }), [5.4, 7.6], { turn: 1.2, wide: 0.8, pace: 0.6, big: 0.8 }), ...[[4.2, 4.2], [11.6, 7.2], [-1.6, 8.0], [12.6, 3.7]].map((at, i) => put(round[i % 3], at, { turn: i * 1.3 }))]
    // whoever is in the water sits in a ring: robots do not swim, they would rust
    const worn = dyes.map(([a, b]) => shape(k => ring(k, 0.47, 0.15, a, b, { sides: 11, n: 30 }), { seed: 3 })); this.worn = Array.from({ length: SWIM + 1 }, (_, i) => { const o = put(worn[i % 3], [0, 0]); o.m.visible = false; return { ...o, grown: 0 } }); this.inside = new Map()
    this.drop = mesh(shape(k => k.ball([0.018, 0.026, 0.018], k.P('plain', '#9fe3e4', { rough: 0.05, coat: 1 }), { sides: 8, rows: 6 })), skin); group.add(this.drop, w.tiles, w.skin, w.panes, this.words)
    const { slide: L, board: b } = POOL, in_ = () => new Float(this)
    this.acts = [
      { id: 'slide', say: 'Take the slide', at: [3.6, POOL.tower.y + 0.3, -5.2], up: 0.8, far: 1.5, wide: 1.1, also: L.slice(0, 9).map(p => [p[0], p[1] + 0.2, p[2]]), to: { x: 9.7, z: 6.9, turn: 0.4, play: in_ }, again: me => (me.how.splash?.(me), true) },
      { id: 'up', say: 'Take the slide', at: [-0.1, D, -5.2], far: 1.3, wide: 0.6, to: { x: 9.7, z: 6.9, turn: 0.4, play: in_ } },
      { id: 'jump', say: 'Jump in', at: [b.x0 - 0.2, D + 0.2, b.z], far: 1.4, wide: 0.7, also: [[b.x1 - 0.5, b.y, b.z], [b.x0 + 1.3, b.y, b.z]], to: { x: b.x0 - 0.55, z: b.z, turn: PI / 2 }, run: me => me.play(new Jump(this, me)) }
    ]
  }
  // somebody falls into the water at x, z. much: 1 for one who comes down the slide
  splash(x, z, much = 1) {
    const { s, group } = this, at = { x, y: group.position.y + POOL.water, z, floor: group.position.y + POOL.water - 0.1 }; this.wave = { x, z, t: 0, much }; if (!group.visible) return; const colours = ['#ffffff', '#c9f6ff', '#8fe6f2']
    s.bits?.burst({ at, kind: 'spark', n: 46 * much, fast: 2.6, up: 4.6 * Math.sqrt(much), wide: 0.8, long: 1.0, colours, size: 0.05, fall: 9.8, drag: 0.5 }); s.bits?.burst({ at, kind: 'spark', n: 26 * much, fast: 1.1, up: 6.2 * Math.sqrt(much), wide: 0.5, long: 1.3, colours, size: 0.065, fall: 9.8, drag: 0.4 }); this.sound('splash', much)
  }
  // small sounds of water. (noise.js has what they are made of)
  sound(what, much = 1) {
    const { noise: n, game, eye } = this.s; if (!n?.on || !n.now) return; const near = game.mode === 'me' && eye.floor === this.q.f ? 1 : 0.15, t = n.now
    if (what === 'splash') { const b = n.bus(0.16 * near * much, 0.1, 0.4); n.hiss(b, t, 0.5, 0.7, 700, 0.5, 'bandpass', 2.4); n.hiss(b, t + 0.09, 0.9, 0.3, 2600, 0.6, 'bandpass', 0.6); n.tone(b, 'sine', 130, t, 0.24, 0.8, { slide: 0.5 }); for (let i = 0; i < 5; i++) n.tone(b, 'sine', 500 + 700 * Math.random(), t + 0.25 + i * 0.09 * (1 + Math.random()), 0.05, 0.09, { slide: 1.7 }) }
    else { const b = n.bus(0.03 * near * much, what === 'drip' ? 0.5 : -0.1, 0.6), hz = what === 'drip' ? 880 : 420 + 200 * Math.random(); n.tone(b, 'sine', hz, t, 0.07, 0.8, { slide: 1.9 }) }
  }
  // who is in the water just now: you, and those of the office
  swimmers() {
    const { s, q } = this, y0 = q.f * s.house.rise, l = [], { me } = s.game; if (me.floor === q.f && ['play', 'trip'].includes(me.mode) && wet(me.pos.x, me.pos.z)) { const y = me.robot.at.y - s.house.y(q.f); if (y < POOL.water - 0.02) l.push({ id: 0, x: me.pos.x, z: me.pos.z, turn: me.turn, you: true, fast: hypot(...(me.how?.v ?? [0, 0])) }) }
    for (const p of s.people.all) if (!p.you && p.floor === q.f && p.lift === undefined && wet(p.at.x, p.at.z) && p.at.y - y0 < POOL.water - 0.02 && l.length <= SWIM) l.push({ id: p.id, x: p.at.x, z: p.at.z, turn: p.turn, p, fast: p.trip ? 0.6 : 0 }); return l
  }
  update(dt) {
    const { water: w, s, worn, inside } = this, calm = document.documentElement.classList.contains('calm') ? 0.25 : 1; this.t += dt * calm; w.step(dt * calm); w.base.value = this.group.position.y; w.day.value = min(1, s.light.sun.value.x / 5.1); const t = this.t, moved = []
    // ---- rings around those who swim. Whoever comes into the water new splashes
    const l = this.swimmers(), now = new Set(l.map(q => q.id)); for (const id of inside.keys()) if (!now.has(id)) { inside.get(id).busy = false; inside.delete(id) }
    for (const q of l) { let o = inside.get(q.id); if (!o) { o = worn.find(o => !o.busy); if (!o) continue; o.busy = true; o.grown = 0; o.lag = 0; inside.set(q.id, o); if (this.ready) this.splash(q.x, q.z, q.you ? 1 : 0.7) } o.grown = min(1, o.grown + dt * 3); o.who = q; q.y = w.at(q.x, q.z); o.m.position.set(q.x, q.y - 0.02, q.z); o.m.rotation.set(sin(t * 1.1 + q.id) * 0.04, q.turn + q.id, cos(t * 0.9 + q.id) * 0.04); o.m.scale.setScalar(0.2 + 0.8 * o.grown ** 0.5); if (q.p && !q.p.trip) q.p.at.y = this.q.f * s.house.rise + POOL.float + q.y - POOL.water; moved.push([q.x, q.z, (0.22 + q.fast * 0.5) * max(0.2, calm)]) } this.ready = true
    for (const o of worn) o.m.visible = !!o.busy
    // ---- what floats by itself gives way to them, and comes back slowly
    for (const o of this.floats) {
      const { m, at, phase, pace, wide, off, v } = o; for (const q of l) { const dx = o.x - q.x, dz = o.z - q.z, d = hypot(dx, dz) || 1, room = o.big * 0.8 + 0.62; if (d < room) { const k = (room - d) * dt * 26; v[0] += dx / d * k; v[1] += dz / d * k } }
      for (const i of [0, 1]) { v[i] = (v[i] - off[i] * dt * 0.12) * exp(-dt * 0.9); off[i] += v[i] * dt }
      const r = 0.4 + o.big * 0.5, x = o.x = clamp(at[0] + off[0] + sin(t * 0.09 * pace + phase) * wide, POOL.x0 + r, POOL.x1 - r), z = o.z = clamp(at[1] + off[1] + sin(t * 0.071 * pace + phase * 2.3) * wide * 0.7, POOL.z0 + r, POOL.z1 - r), y = w.at(x, z)
      m.position.set(x, y + sin(t * 1.1 + phase) * 0.012, z); m.rotation.set(sin(t * 0.9 + phase) * 0.035 + v[1] * 0.1, o.turn + sin(t * 0.05 * pace + phase) * (o.calm ?? 0.9), cos(t * 0.8 + phase) * 0.035 - v[0] * 0.1); moved.push([x, z, o.big * 0.35 * max(0.2, calm)])
    }
    if (this.wave) { const q = this.wave; q.t += dt; if (q.t > 2.6) this.wave = null; else moved.unshift([q.x, q.z, q.much * 2.2 * exp(-q.t * 1.5)]) } moved.sort((a, b) => b[2] - a[2]); for (let i = 0; i < 8; i++) { const q = moved[i]; w.touch(i, q?.[0] ?? 0, q?.[1] ?? 0, q?.[2] ?? 0) }
    // ---- the pipe that has always dripped: a drop grows, falls into the bucket, and there is the next one
    const d = this.drip = (this.drip + dt * calm / 2.9) % 1, was = this.dripped, fall = max(0, d - 0.8) * 2.9, y = D + 0.9 - 4.9 * fall * fall; this.dripped = y > D + 0.21; this.drop.visible = this.dripped; this.drop.scale.setScalar(min(1, d / 0.7)); this.drop.position.set(13.55, y, Z0 + 0.36); if (was && !this.dripped) this.sound('drip')
  }
}
// ---- you, in a ring on the water: any key that walks paddles, the key to jump splashes, and who pushes against the rim for a moment climbs out
class Float {
  constructor(hall) { Object.assign(this, { hall, v: [0, 0], up: 0, vy: 0, rim: 0 }) }
  step(dt, me, go) {
    const { hall, v } = this, { water: w } = hall, l = hypot(...go), drag = exp(-dt * 1.1); for (const i of [0, 1]) v[i] = (v[i] + go[i] * 2.9 * dt) * drag; let [x, z] = apart(hall.swimmers().flatMap(q => q.p ?? []), me.pos.x + v[0] * dt, me.pos.z + v[1] * dt, dt, 1.15); const r = 0.62
    if (x < POOL.x0 + r) { x = POOL.x0 + r; v[0] *= -0.4 } if (x > POOL.x1 - r) { x = POOL.x1 - r; v[0] *= -0.4 } if (z < POOL.z0 + r) { z = POOL.z0 + r; v[1] *= -0.4 } if (z > POOL.z1 - r) { z = POOL.z1 - r; v[1] *= -0.4 }
    const out = l > 0.5 && (z < POOL.z0 + r + 0.05 && go[1] < -0.5 * l ? [x, POOL.z0 - 0.75] : x < POOL.x0 + r + 0.05 && go[0] < -0.5 * l ? [POOL.x0 - 0.8, z] : null); this.rim = out ? this.rim + dt : 0; if (this.rim > 0.4) { me.play(new Climb(me, out)); return }
    // up and down with the water, and after a jump
    const fell = this.up > 0; this.vy += (-this.up * 34 - this.vy * 3.4) * dt; this.up += this.vy * dt; if (this.high && fell && this.up <= 0) { this.high = false; hall.splash(x, z, 0.8) }
    me.pos.set(x, me.floor * hall.s.house.rise, z); me.speed = hypot(...v); if (l > 0.1) me.turn += wrap(atan2(go[0], go[1]) - me.turn) * (1 - exp(-dt * 2.6)); else me.turn += dt * 0.07; me.robot.tiltTo = clamp(-v[0] * 0.05, -0.1, 0.1); if (me.busy > 0) me.busy -= dt; else me.robot.play('sit', { speed: 0.8, fade: 0.25 }); me.show(me.pos.y + POOL.float + w.at(x, z) - POOL.water + this.up)
  }
  press(me) { if (this.up > 0.1) return; this.vy = 3.4; this.high = true; me.feel('joy', 2) }
  splash(me) { this.press(me) }
}
// out of the water over its rim
class Climb {
  constructor(me, to) { this.t = 0; this.from = me.robot.at.clone(); this.to = to; this.y = me.floor * me.house.rise; me.robot.hop(0.6) }
  step(dt, me) { const { from: a, to: b } = this, k = this.t = min(1, this.t + dt / 0.55), q = k * k * (3 - 2 * k), y0 = me.house.y(me.floor), y = a.y + (y0 + D - a.y) * min(1, q * 1.4) + sin(k * PI) * 0.35; me.pos.set(a.x + (b[0] - a.x) * q, this.y, a.z + (b[1] - a.z) * q); me.turn += wrap(atan2(b[0] - a.x, b[1] - a.z) - me.turn) * (1 - exp(-dt * 9)); me.robot.play('idle'); me.show(y - me.house.raised(me.floor)); if (k >= 1) { me.at(me.floor, b[0], b[1], me.turn); me.robot.hop(-0.7); me.stage.noise?.land(me) } }
}
// along the springboard, two hops at its end, once over and in
class Jump {
  constructor(hall, me) { Object.assign(this, { hall, t: 0, leg: 0, x: me.pos.x }); me.turn = PI / 2; me.robot.lookAt(null) }
  step(dt, me) {
    const { hall } = this, b = POOL.board, r = me.robot, { rise } = hall.s.house, end = b.x1 - 0.22, floor_ = me.floor * rise; this.t += dt; let x = this.x, y = b.y + 0.03, spin = 0; me.turn += wrap(PI / 2 - me.turn) * (1 - exp(-dt * 12))
    if (this.leg === 0) { x = this.x = min(end, this.x + dt * 2.3); y = D + (b.y + 0.03 - D) * clamp((x - b.x0 + 0.6) / 0.5, 0, 1); r.play('walk', { speed: 1.5 }); if (x >= end) { this.leg = 1; this.t = 0 } }
    else if (this.leg === 1) { const k = this.t / 0.52; y += Math.abs(sin(k * PI)) * 0.42; r.play('cheer', { speed: 1.2 }); if (floor(k) !== this.hops) { this.hops = floor(k); hall.sound('bounce', 2); r.hop(-0.5) } if (k >= 2) { this.leg = 2; this.t = 0 } }
    if (this.leg === 2) { const g = 12.5, t = this.t; x = end + 2.5 * t; y = b.y + 0.03 + 5.3 * t - g / 2 * t * t; spin = min(1, t / 0.86) * PI * 2; r.play('airplane'); if (y < POOL.float - 0.1 && t > 0.3) { r.group.rotation.order = 'XYZ'; me.pos.set(x, floor_, b.z); me.play(new Float(hall)); me.how.v = [1.6, 0]; me.how.up = -0.6; me.feel('joy', 3); me.how.step(0, me, [0, 0]); return } }
    me.pos.set(x, floor_, b.z); me.show(floor_ + y); if (spin) { const h = 0.75, a = spin; r.group.rotation.order = 'YXZ'; r.group.rotation.x = a; r.at.y += h * (1 - cos(a)); r.at.x += -h * sin(a) * sin(me.turn); r.at.z += -h * sin(a) * cos(me.turn) } else r.group.rotation.order = 'XYZ'
  }
}
const floor = Math.floor
