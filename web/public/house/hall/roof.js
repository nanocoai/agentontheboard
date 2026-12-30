// SPDX-License-Identifier: Apache-2.0
// The garden on the roof: a ball and a goal on the lawn, a cloud on a string that rains when one pulls it, tomatoes to eat, and grass to lie in. (The roof: tools/house/top.js)
import * as T from 'three/webgpu'
import { cos as cos_, exp as exp_, length, positionGeometry, sin as sin_, smoothstep, varying, vec3 } from 'three/tsl'
import { uniform } from '../../engine/uniform.js'
import { GOAL, LAWN } from '../plan.js'
import { Loose, feetOn } from '../loose.js'
import { Gaze, laid, mesh, over, shape } from './kit.js'
import { Arc, Rings, Room, land } from './play.js'
const { PI, abs, atan2, exp, floor, hypot, max, min, random, sin, cos } = Math, wrap = a => a - floor(a / (PI * 2) + 0.5) * PI * 2, BALL = [-1.0, -2.45], R = 0.17, CLOUD = [8.3, 4.15, -4.85], PAPER = ['#d4553a', '#e0ac3c', '#3f6f8f', '#8fbf6a', '#fdf6e8'], BED = [-5.6, -3.0]
export class Hall extends Room {
  constructor(s, q, group) {
    super(s, q, group); this.gaze = new Gaze(this); this.pours = -9; this.drip = 0; this.rings = new Rings(this, 0.012, 26)
    // the goal, and the ball
    const { x, z, w, h, d } = GOAL, y = 0.15, put = o => { o.castShadow = true; o.layers.enable(2); group.add(o); return o }
    put(mesh(shape(k => {
      const c = k.P('plain', '#fbf8f0', { rough: 0.35, coat: 0.5 }), n = k.P('plain', '#f1eee4', { rough: 0.9 }), Z = z + d, a = x - w / 2, b = x + w / 2, t = y + h, back = z + 0.14, line = 0.0075; k.tube([[a, y, Z], [a, t - 0.03, Z], [a + 0.03, t, Z], [b - 0.03, t, Z], [b, t - 0.03, Z], [b, y, Z]], 0.042, c, { sides: 10 }); for (const e of [a, b]) k.tube([[e, y + 0.02, Z], [e, y + 0.02, z], [e, t - 0.2, back], [e, t, Z]], 0.018, c, { sides: 7 }); for (const q of [[z, y + 0.02], [back, t - 0.2]]) k.tube([[a, q[1], q[0]], [b, q[1], q[0]]], 0.018, c, { sides: 7 })
      const N = 14; for (let i = 1; i < N; i++) { const e = a + (b - a) * i / N; k.tube([[e, t, Z], [e, t - 0.2, back], [e, y + 0.02, z]], line, n, { sides: 4 }) } for (let i = 1; i < 6; i++) { const u = i / 6, q = z + 0.14 * u, r = y + 0.02 + (h - 0.22) * u; k.tube([[a, r + 0.12 * u, Z], [a, r, q], [b, r, q], [b, r + 0.12 * u, Z]], line, n, { sides: 4 }) } for (let i = 1; i < 4; i++) for (const e of [a, b]) k.tube([[e, y, z + d * i / 4], [e, t - 0.2 + 0.2 * i / 4, back + (d - 0.14) * i / 4]], line, n, { sides: 4 })
    }), this.skin))
    this.loose = new Loose([BALL], R, { wall: (x, z, r) => this.fence(x, z, r), floor: (x, z) => x > LAWN[0] && x < LAWN[2] && z > LAWN[1] && z < LAWN[3] ? 0.165 : 0.045, drag: 0.95, bounce: 0.55 }); this.ball = this.loose.all[0]
    const ball = k => { k.ball(R, k.P('plain', '#fbf8f0', { rough: 0.35, coat: 0.6 }), { sides: 26, rows: 18 }); const p = k.P('plain', '#23262d', { rough: 0.4, coat: 0.6 }), g = (1 + 5 ** 0.5) / 2; for (const e of [-1, 1]) for (const f of [-g, g]) for (const [a, b, c] of [[0, e, f], [e, f, 0], [f, 0, e]]) { const l = hypot(a, b, c), v = [a / l, b / l, c / l]; k.tube([v.map(q => q * (R - 0.01)), v.map(q => q * (R + 0.0025)), v.map(q => q * (R + 0.003))], u => u > 0.9 ? 0.004 : 0.052, p, { sides: 5 }) } }
    this.real = put(mesh(shape(ball), this.skin)); this.thing('ball', ball, 1); this.thing('tomato', k => k.ball(0.055, k.P('plain', '#c8391f', { rough: 0.2, coat: 0.8 }), { sides: 12, rows: 9 }), 4); this.thing('drop', k => k.ball([0.017, 0.12, 0.017], k.P('plain', '#6fb1dd', { rough: 0.1, coat: 1 }), { sides: 5, rows: 5 }), 120).castShadow = false; this.bow(); this.set()
    const me = () => s.game.me, { ball: b } = this
    this.acts = [
      { id: 'kick', say: 'Kick the ball', get at() { return [b.x, 0.35, b.z] }, far: 1.45, up: 0.7, wide: 0.4, run: () => { if (me().mode === 'walk' && hypot(me().pos.x - b.x, me().pos.z - b.z) < 1.5) this.kick(s.people.mine); else s.game.visit({ floor: this.q.f, x: b.x, z: b.z + 0.62, turn: PI }, () => this.kick(s.people.mine)) }, does: p => this.kick(p), get they() { return [b.x, b.z, 1.7] } },
      { id: 'rain', say: 'Pull the cloud', at: [8.15, 0.8, -3.3], far: 1.5, wide: 0.7, also: [[8.3, 4.3, -4.8], [9.35, 0.5, -3.15]], to: { x: 7.62, z: -3.0, turn: 2.08 }, does: p => this.rain(p), they: [9.3, -2.35, 0.6] },
      { id: 'eat', say: 'Eat a tomato', at: [6.95, 0.9, -5.7], far: 1.35, wide: 0.8, to: { x: 7.05, z: -5.15, turn: PI }, does: p => this.eat(p), they: [6.9, -5.1, 0.5] },
      { id: 'lie', say: 'Lie down in the grass', at: [BED[0], 0.2, BED[1]], far: 1.5, up: 0.5, wide: 0.9, run: () => { const go = me => me.play(new Arc(me, [BED[0], 0.15, BED[1]], { high: 0.35, then: () => me.play(new Lie(this, me)) })), m = me(); if (m.mode === 'walk' && m.floor === this.q.f && hypot(m.pos.x - BED[0], m.pos.z - BED[1]) < 1.8) go(m); else s.game.visit({ floor: this.q.f, x: BED[0] + 0.6, z: BED[1] + 0.8, turn: 0.4 }, () => go(me())) } }
    ]
  }
  // ---- the ball. It stays on the roof
  fence(x, z, r) { return this.s.game.me.settle(this.q.f, x, z, r) }
  set() { const { ball: b, real } = this; real.position.set(b.x, b.y, b.z); real.quaternion.set(...b.q) }
  kick(p) {
    // where it goes: from whoever kicks through the ball. You need not hit the goal to the centimetre; the others do not always hit it
    const { ball: b } = this, { x, z } = p.at; if (this.away || (p.kicks ?? -9) > this.t || hypot(b.x - x, b.z - z) > 1.9) return; p.kicks = this.t + 0.8; const line = GOAL.z + GOAL.d, far = max(0.3, b.z - line), to = X => atan2(X - b.x, -far), me = p.you, k = this.keeper(p); let a = me ? atan2(b.x - x, b.z - z) : to(GOAL.x + (random() - 0.5) * 2.9), X = cos(a) < -0.15 ? b.x - far * sin(a) / cos(a) : 99
    if (me && abs(X - GOAL.x) > 1.0 && abs(X - GOAL.x) < 1.0 + far * 0.7) { X = GOAL.x + (X > GOAL.x ? 0.86 : -0.86); a = to(X) } const goes = abs(X - GOAL.x) < 1.02 && far < 7, saves = goes && k && (abs(X - GOAL.x) < 0.42 || random() < 0.34)
    if (p.you) this.s.game.me.turn = a; else p.turn = a; this.last = p; this.does(p, 'kick', 1.0, { mood: 'focus', loop: false, speed: 1.25 })
    this.after(0.26, () => { if (hypot(b.x - p.at.x, b.z - p.at.z) > 2) return; const v = 6.6 + random() + far * 0.35, soon = far / v; Object.assign(b, { u: sin(a) * v, w: cos(a) * v, up: 1.3 + random() * 1.2, still: false }); if (goes && k) { if (saves) this.after(soon * 0.82, () => this.saved(k)); else this.after(soon * 0.4, () => this.does(k, 'dive', 1.9, { mood: 'oops', loop: false })) } this.burst(b.x, 0.2, b.z, { kind: 'spark', n: 14, fast: 1.2, up: 1.6, wide: 1, long: 0.6, colours: ['#7f9a52', '#a9c46c', '#5d7a38'], size: 0.05, fall: 8 }); this.sound(0.2, -0.2, (n, q, t) => { n.tone(q, 'sine', 150, t, 0.16, 1, { slide: 0.45 }); n.hiss(q, t, 0.06, 0.8, 900, 0.8) }) })
  }
  roll(dt) {
    const { loose, ball: b } = this; if (this.away) return; if (loose.step(dt, feetOn(this.s, this.q.f))) this.set(); if (loose.hit > 1.4) this.sound(min(0.14, loose.hit * 0.02), -0.2, (n, q, t) => { n.tone(q, 'sine', 190, t, 0.1, 0.8, { slide: 0.5 }); n.hiss(q, t, 0.05, 0.5, 1200, 0.8) })
    if (b.z < GOAL.z + GOAL.d - 0.12 && b.z > GOAL.z - 0.4 && abs(b.x - GOAL.x) < GOAL.w / 2 && b.y < 0.15 + GOAL.h) this.scored()
  }
  /** Who stands in the goal, if it is not p. */
  keeper(p) { return this.here.find(o => o !== p && !o.trip && !o.sits && hypot(o.at.x - GOAL.x, o.at.z - GOAL.z - 0.62) < 0.5) }
  saved(k) {
    if (this.away) return; const { ball: b } = this, h = [k.at.x, 0.85, k.at.z + 0.42]; this.away = true; Object.assign(b, { u: 0, w: 0, up: 0, still: true }); this.does(k, 'catch', 1.5, { mood: 'proud', loop: false }); this.real.position.set(...h); this.sound(0.18, -0.2, (n, q, t) => { n.tone(q, 'sine', 130, t, 0.14, 1, { slide: 0.6 }); n.hiss(q, t, 0.08, 0.6, 700, 0.7) })
    this.after(0.3, () => this.say(k, this.next('save', ['Blocked. Needs two approvals.', 'Changes requested.', 'Rejected. Rebase and try again.', 'Not on a Friday.']), { long: 2.8 })); if (this.last) this.after(0.4, () => this.body(this.last)?.feel('oops', 2)); this.after(1.5, () => this.again(h))
  }
  // somebody throws it back to the middle
  again(from) { const { ball: b } = this; this.real.visible = false; this.fly('ball', from, [BALL[0], 0.165 + R, BALL[1]], { high: 1.3, long: 0.9, spin: 7, then: () => { Object.assign(b, { x: BALL[0], z: BALL[1], y: 0.165 + R, up: 1.2, still: false }); this.real.visible = true; this.away = false; this.set() } }) }
  scored() {
    const { ball: b } = this, p = this.last; this.away = true; this.goals = (this.goals ?? 0) + 1; Object.assign(b, { u: 0, w: 0, up: 0, still: true }); this.set(); const Z = GOAL.z + GOAL.d
    for (const e of [-1, 1]) this.after(0.1, () => this.burst(GOAL.x + e * 1.35, 0.2, Z, { kind: 'paper', n: 34, fast: 2.2, up: 5.4, wide: 0.7, long: 2.4, colours: PAPER, size: 0.1, fall: 4.2, drag: 1.4 }))
    this.sound(0.26, -0.3, (n, q, t) => { n.hiss(q, t, 1.9, 0.5, 1100, 0.4, 'bandpass', 1.3); n.hiss(q, t + 0.1, 1.6, 0.35, 2300, 0.5, 'bandpass', 0.8); for (const [i, hz] of [392, 523, 659, 784].entries()) n.tone(q, 'triangle', hz, t + 0.05 + i * 0.09, 0.22, 0.5) }, 0.6)
    const near = this.here.filter(o => hypot(o.at.x - b.x, o.at.z - b.z) < 12); near.filter(o => o === p || !o.sits && !o.trip && (!o.you || o === p)).slice(0, 5).forEach((o, i) => this.after(0.12 + i * 0.1, () => this.does(o, i % 2 ? 'cheer' : 'dance', 2.2, { mood: 'joy' }))); near.filter(o => o !== p && !o.you && !o.trip).slice(0, 2).forEach((o, i) => this.after(0.5 + i * 0.4, () => this.say(o, this.next('crowd', ['GOAL!', 'Ship it!', 'Offside? No.', 'Again! Again!']), { long: 2 })))
    if (p) this.after(0.35, () => this.say(p, this.next('goal', ['GOAL! Update the OKRs.', 'One : null', 'That was not in the sprint.', 'Goal of the quarter: done.', 'Works on my roof.']), { long: 3 })); if (this.near && !this.calm) this.s.smacks.kick = max(this.s.smacks.kick, 0.25)
    this.after(2.3, () => this.again([b.x, b.y, b.z]))
  }
  // ---- the cloud
  rain(p) {
    if (this.pours > this.t) return; this.pours = this.t + 6.6; this.does(p, 'smack', 0.9, { mood: 'happy', loop: false, speed: 0.85 }); this.sound(0.16, 0.4, (n, b, t) => { n.tone(b, 'triangle', 240, t + 0.1, 0.16, 0.5, { slide: 1.5 }); n.hiss(b, t + 0.35, 1.7, 0.8, 120, 0.6, 'lowpass', 0.5); n.tone(b, 'sine', 52, t + 0.35, 1.2, 0.7, { slide: 0.7 }); n.hiss(b, t + 0.6, 5.4, 0.34, 3100, 0.5, 'bandpass', 0.9); n.hiss(b, t + 0.6, 5.4, 0.2, 900, 0.5, 'bandpass', 1.1) }, 0.7)
    this.after(1.5, () => this.say(p, this.next('rain', ['It rains in eu-west-1.', 'Somebody left a bucket open.', 'Our cloud is leaking.', 'Autoscaling!', 'Cloud costs: one umbrella.']), { long: 3 })); this.after(2.2, () => { for (const o of this.here) if (this.under(o.at) && !o.trip) { this.does(o, 'complain', 2.4, { mood: 'oops' }); if (o !== p) this.say(o, 'My sockets!', { long: 2.2 }) } }); this.after(6.2, () => { this.arch = 0.001 })
  }
  under(at) { return abs(at.x - CLOUD[0]) < 1.9 && abs(at.z - CLOUD[2]) < 1.05 }
  pour(dt) {
    this.rings.step(dt); const left = this.pours - this.t; if (left > 0.9 && left < 6.0) { this.drip += dt * 170; while (this.drip > 1) { this.drip--; const x = CLOUD[0] + (random() + random() - 1) * 1.75, z = CLOUD[2] + (random() - 0.5) * 1.9, who = random() < 0.4 ? this.here.find(o => hypot(o.at.x - x, o.at.z - z) < 0.34) : null, y = who ? 1.4 : z < -5.6 ? 0.42 : 0.05; this.fly('drop', [x, CLOUD[1] + 0.1, z], [x, y, z], { high: 0, spin: 0, long: 0.34 + (4 - y) * 0.03, then: () => { if (who || z < -5.6 || random() < 0.3) this.burst(x, y + 0.02, z, { kind: 'spark', n: 2, fast: 0.6, up: 0.9, wide: 1, long: 0.3, colours: ['#d4ecfa', '#ffffff'], size: 0.028, fall: 8 }); if (y < 0.1 && random() < 0.55) this.rings.ring(x, z, 0.22) } }) } }
    if (this.arch) { this.arch += dt; const k = min(1, this.arch / 1.4) * min(1, max(0, 6.5 - this.arch) / 1.6); this.glow.value = k; this.arc_.visible = k > 0; if (this.arch > 6.5) { this.arch = 0; this.arc_.visible = false } }
  }
  // what comes after the rain
  bow() {
    const A = 2.55, B = 3.25, m = over({ side: T.DoubleSide }), p = varying(positionGeometry.xy), r = length(p), u = r.sub(A).div(B - A), band = (c, w) => exp_(u.sub(c).div(w).pow(2).negate()); this.glow = uniform(0)
    m.fragmentNode = laid(this.s.light, vec3(band(0.8, 0.26), band(0.52, 0.2).add(band(0.75, 0.12).mul(0.5)), band(0.24, 0.2)).mul(0.95), sin_(u.clamp().mul(PI)).pow(0.8).mul(smoothstep(0, 1.3, p.y)).mul(this.glow).mul(0.6)); const o = this.arc_ = mesh(new T.RingGeometry(A, B, 56, 1, 0.02, PI - 0.04), m, 4); o.position.set(CLOUD[0] + 0.2, 0.3, CLOUD[2] - 0.9); o.visible = false; this.group.add(o); void cos_
  }
  // ---- a tomato
  eat(p) {
    if (this.ate > this.t) return; this.ate = this.t + 1.7; const a = p.you ? this.s.game.me.turn : p.turn, to = [p.at.x + sin(a) * 0.36, 1.0, p.at.z + cos(a) * 0.36], from = [5.98 + floor(random() * 5) * 0.49, 0.75 + random() * 0.5, -5.88]; this.does(p, 'sip', 1.8, { mood: 'happy', loop: false })
    this.fly('tomato', from, to, { high: 0.3, long: 0.55, spin: 5, then: () => { this.burst(...to, { kind: 'spark', n: 15, fast: 1.1, up: 0.8, wide: 1, long: 0.5, colours: ['#d8452a', '#f07a4a', '#f7d67a'], size: 0.045, fall: 8 }); this.sound(0.13, 0.4, (n, b, t) => { for (const w of [0, 0.17, 0.33]) { n.hiss(b, t + w, 0.07, 0.8, 1500 - w * 1500, 0.8, 'bandpass', 0.7); n.tone(b, 'sine', 240 - w * 200, t + w, 0.06, 0.4, { slide: 0.6 }) } }); this.body(p)?.feel('joy', 2.4) } }); this.after(1.1, () => this.say(p, this.next('eat', ['Tastes like version 1.0.', 'Grown in production.', 'Fresh. No preservatives, no tests.', 'It is a fruit. Do not start.']), { long: 2.8 }))
  }
  update(dt) { super.update(dt); this.roll(dt); this.pour(dt); this.gaze.step(dt, this.s.game.me.how instanceof Lie) }
}
/** You, on your back, with your eyes in the sky. */
class Lie {
  constructor(hall, me) { Object.assign(this, { hall, t: 0, k: 0, up: false, say: 'Get up' }); me.robot.hop(-0.4); me.feel('content', 3); hall.gaze.to([BED[0] + 0.1, 0.5, BED[1] - 0.55], { a: 0.32, b: 0.98, r: 4.3, lens: 32, wide: 1.4, long: 1e6 }) }
  press() { this.up = true }
  step(dt, me, go) {
    const { hall } = this, r = me.robot; this.t += dt; if (hypot(...go) > 0.4 && this.t > 0.8) this.up = true; this.k = this.up ? max(0, this.k - dt * 2.6) : min(1, this.k + dt * 2.2); const k = this.k * this.k * (3 - 2 * this.k); me.turn += wrap(0.42 - me.turn) * (1 - exp(-dt * 7)); me.speed = me.real = 0; r.play('idle', { fade: 0.3 }); me.show(me.floor * me.house.rise + 0.15 + 0.36 * k); r.group.rotation.order = 'YXZ'; r.group.rotation.x = -PI / 2 * 0.96 * k; const { mine } = hall.s.people; (mine.tip ??= new T.Vector3()).copy(r.point('feeler')).y += 0.1
    if (!this.up && this.t > (this.talks ?? 2)) { this.talks = this.t + 5.2; hall.say(hall.s.people.mine, hall.next('sky', ['That one is a duck.', 'That one is a merge conflict.', 'That one is just a cloud.', 'That one looks like a null pointer.', 'Is this what "idle" means?']), { tone: 'calm', long: 3.4 }); me.feel(random() < 0.5 ? 'wonder' : 'content', 4) }
    if (this.up && this.k <= 0) { mine.tip = null; r.group.rotation.order = 'XYZ'; hall.gaze.back(); land(me, me.pos.x, me.pos.z) }
  }
}
