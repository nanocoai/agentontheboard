// SPDX-License-Identifier: Apache-2.0
// The harbour: one jumps into the sea, fishes for what somebody lost in it, and switches the light of the lighthouse on. (The room: tools/house/rooms/harbour.js)
import * as T from 'three/webgpu'
import { positionGeometry, positionWorld, smoothstep, varying, vec3 } from 'three/tsl'
import { hex } from '../../engine/craft.js'
import { SEA } from '../styles.js'
import { Gaze, duckly, laid, mesh, over, shape } from './kit.js'
import { Arc, Beam, clamp, land } from './play.js'
import { Shore, Wade } from './swim.js'
const { PI, atan2, exp, floor, hypot, max, min, random, round, sin, cos } = Math, wrap = a => a - floor(a / (PI * 2) + 0.5) * PI * 2, E = SEA.edge, LAMP = [13.2, 4.3, -4.55], POST = [10.8, 0, -5.3]
// where one is that wants to be at x, z of the sea: not on the rocks, not in a buoy, not in the boat. One can swim round the boat, but not under its landing stages
const keep = (x, z, was) => {
  for (let i = 0; i < 2; i++) {
    for (const [a, b, r] of [[13.2, -4.55, 2.05], [14.35, 7.4, 0.62], [11.75, 8.3, 0.62], [14.45, -1.2, 0.62]]) { const d = hypot(x - a, z - b) || 1; if (d < r) { x = a + (x - a) * r / d; z = b + (z - b) * r / d } }
    const u = (x - 12.62) / 1.62, v = (z - 2.65) / 3.4, m = (Math.abs(u) ** 2.6 + Math.abs(v) ** 2.6) ** (1 / 2.6); if (m < 1) { x = 12.62 + (x - 12.62) / max(m, 0.05); z = 2.65 + (z - 2.65) / max(m, 0.05) } if (x < 12.2 && z > -0.1 && z < 5.4) z = was.z < 2.65 ? -0.1 : 5.4
    x = clamp(x, E + 0.6, 14.32); z = clamp(z, -6.3, 9.0)
  } return [x, z]
}
const out = (x, z, [gx]) => gx < -0.4 && x < E + 0.8 ? [10.45, 0, z < 2 ? clamp(z, -4.7, 0.2) : clamp(z, 6.9, 8.1)] : null
const CATCH = { ticket: ['A ticket from 2019.', 'Still open.', 'It says: urgent.'], boot: ['A boot. Time to reboot.'], bug: ['A bug! Throw it back.', 'It works as designed.'], duck: ['A rubber duck. It listens.'], disk: ['The backup! From 1998.'], can: ['A can of worms. Not today.'], fish: ['A real fish. Unexpected.'], none: ['null', 'undefined'] }
export class Hall extends Shore {
  constructor(s, q, group) {
    super(s, q, group, SEA.y, { rings: 4 }); this.anglers = []; this.gaze = new Gaze(this); const { skin } = this, put = (g, x, y, z, turn = 0) => { const m = mesh(g, skin); m.position.set(x, y, z); m.rotation.y = turn; m.castShadow = true; m.layers.enable(2); group.add(m); return m }
    // what one can catch
    this.thing('ticket', k => { k.board(0.4, 0.014, 0.26, k.P('plain', '#f3ead2', { rough: 0.9 }), { soft: 0.003 }); k.at({ p: [-0.15, 0.002, 0] }, () => k.board(0.07, 0.016, 0.262, k.P('plain', '#c2432e', { rough: 0.8 }), { soft: 0.002 })); for (const [z, w] of [[-0.06, 0.2], [0, 0.22], [0.06, 0.13]]) k.at({ p: [-0.09 + w / 2, 0.003, z] }, () => k.board(w, 0.016, 0.022, k.P('plain', '#5b5b66', { rough: 0.8 }), { soft: 0.002 })) }, 4)
    this.thing('boot', k => { const c = k.P('linen', '#6b4a34', { rough: 0.8, coat: 0.2 }), d = k.P('plain', '#2b2422', { rough: 0.7 }); k.at({ p: [0, 0.04, 0.05] }, () => k.board(0.15, 0.05, 0.36, d, { soft: 0.02 })); k.at({ p: [0, 0.12, 0.12] }, () => k.ball([0.08, 0.075, 0.14], c, { sides: 14, rows: 9 })); k.at({ p: [0, 0.07, -0.06] }, () => k.turned([[0.075, 0], [0.078, 0.14], [0.085, 0.28], [0.092, 0.29], [0.075, 0.285], [0.06, 0.2]], c, { sides: 18, per: 2 })) }, 4)
    this.thing('bug', k => { const r = k.P('plain', e => (Math.sin(e[0] * 34 + 1) * Math.sin(e[2] * 30) > 0.45 || Math.abs(e[0]) < 0.007) && e[1] > 0.02 ? hex('#1c1716') : hex('#d2362a'), { rough: 0.22, coat: 0.9 }), b = k.P('plain', '#1c1716', { rough: 0.4 }); k.at({ p: [0, 0.05, 0] }, () => k.ball([0.13, 0.1, 0.16], r, { sides: 20, rows: 14 })); k.at({ p: [0, 0.055, 0.15] }, () => k.ball(0.065, b, { sides: 12, rows: 9 })); for (const e of [-1, 1]) { for (const z of [-0.07, 0, 0.07]) k.tube([[e * 0.09, 0.04, z], [e * 0.17, 0.07, z * 1.3], [e * 0.21, 0, z * 1.6]], 0.01, b, { sides: 5, smoothBy: 3 }); k.tube([[e * 0.02, 0.1, 0.18], [e * 0.05, 0.17, 0.23]], 0.006, b, { sides: 4 }); k.at({ p: [e * 0.032, 0.085, 0.198] }, () => k.ball(0.017, k.P('plain', '#ffffff', { rough: 0.2 }), { sides: 7, rows: 5 })) } }, 4)
    this.thing('duck', k => duckly(k), 4)
    this.thing('disk', k => { k.board(0.27, 0.022, 0.28, k.P('plain', '#26364e', { rough: 0.4, coat: 0.3 }), { soft: 0.006 }); k.at({ p: [0.02, 0.003, -0.095] }, () => k.board(0.15, 0.024, 0.088, k.P('plain', '#b8bdc2', { rough: 0.3, metal: 0.8 }), { soft: 0.003 })); k.at({ p: [0, 0.003, 0.05] }, () => k.board(0.2, 0.024, 0.15, k.P('plain', '#f1ead9', { rough: 0.8 }), { soft: 0.003 })) }, 4)
    this.thing('can', k => { const t = k.P('plain', '#b8bdc2', { rough: 0.25, metal: 0.85 }), l = k.P('plain', '#e3ae3d', { rough: 0.5 }); k.turned([[0, 0], [0.095, 0], [0.1, 0.01], [0.1, 0.05]], t, { sides: 24, per: 1 }); k.turned([[0.099, 0.05], [0.099, 0.2]], l, { sides: 24, per: 1 }); k.turned([[0.1, 0.2], [0.1, 0.245], [0.095, 0.25], [0.088, 0.24], [0, 0.24]], t, { sides: 24, per: 1 }) }, 4)
    this.thing('fish', k => { const c = k.P('plain', e => hex(e[1] < -0.02 ? '#f3dcc0' : '#ef7a34'), { rough: 0.25, coat: 0.9 }); k.ball([0.055, 0.095, 0.19], c, { sides: 14, rows: 14 }); k.at({ p: [0, 0, -0.22] }, () => k.ball([0.012, 0.1, 0.075], c, { sides: 10, rows: 8 })); for (const e of [-1, 1]) k.at({ p: [e * 0.045, 0.025, 0.11] }, () => k.ball(0.02, k.P('plain', '#14110f', { rough: 0.1 }), { sides: 7, rows: 5 })) }, 4)
    // two rods with a line and a float: one for you, one for whoever of the office fishes too
    const rod = shape(k => { k.tube([[0, 0, -0.28], [0, 0.02, 0.05]], 0.024, k.P('plain', '#2b2f36', { rough: 0.6 }), { sides: 9 }); k.tube([[0, 0.02, 0.05], [0, 0.2, 0.7], [0, 0.42, 1.25], [0, 0.6, 1.62]], u => 0.016 * (1 - 0.65 * u), k.P('oak', '#a8703c', { rough: 0.4, coat: 0.6 }), { sides: 7, smoothBy: 4 }); k.at({ p: [0, -0.05, 0.0], rz: PI / 2 }, () => k.turned([[0, -0.03], [0.05, -0.03], [0.05, 0.03], [0, 0.03]], k.P('plain', '#c9a24a', { rough: 0.3, metal: 0.8 }), { sides: 18, per: 1 })) }), bob = shape(k => { k.ball([0.055, 0.055, 0.055], k.P('plain', e => hex(e[1] > 0 ? '#e2432c' : '#f7f3e8'), { rough: 0.25, coat: 0.8 }), { sides: 14, rows: 12 }); k.tube([[0, 0.05, 0], [0, 0.13, 0]], 0.008, k.P('plain', '#e2432c'), { sides: 6 }) })
    this.rods = [0, 1].map(() => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(30), 3)); const m = over(); m.fragmentNode = laid(s.light, vec3(0.92).mul(s.light.air(positionWorld, vec3(0, 1, 0))), 0.62); const line = new T.Line(g, m); Object.assign(line, { frustumCulled: false, visible: false, renderOrder: 3 }); group.add(line); const o = { rod: put(rod, 0, 0, 0), bob: put(bob, 0, 0, 0), line, tip: new T.Vector3() }; o.rod.rotation.order = 'YXZ'; o.rod.visible = o.bob.visible = false; return o })
    // the switch of the light: a post at the edge of the pier
    put(shape(k => { k.turned([[0, 0], [0.13, 0], [0.13, 0.03], [0.05, 0.06], [0.045, 0.78], [0.13, 0.82], [0.13, 0.95], [0.1, 0.98], [0, 0.98]], k.P('plain', '#e3ae3d', { rough: 0.35, coat: 0.6 }), { sides: 22, per: 1 }) }), ...POST); this.knob = put(shape(k => k.turned([[0, 0], [0.075, 0], [0.078, 0.035], [0.06, 0.06], [0, 0.065]], k.P('plain', '#c2332a', { rough: 0.2, coat: 1 }), { sides: 20, per: 2 })), POST[0], 0.98, POST[2]); this.beam = new Beam(this, [[...LAMP, 1], [...LAMP, -1]], { long: 9, off: 0.3, wide: [0.2, 1.15], colour: [1, 0.83, 0.5] }); this.bright = 0;
    // where the light falls on the boards it goes over them
    const n = over({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), w = varying(positionGeometry.xz); n.fragmentNode = laid(s.light, vec3(0), 0, vec3(1, 0.83, 0.5).mul(smoothstep(0, 1, w.length().oneMinus()).pow(1.3)).mul(this.beam.much).mul(0.5)); const f = this.falls = mesh(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), n, 3); f.scale.set(1.9, 1, 3.6); f.visible = false; group.add(f); this.way = 0.6; this.shone = new Set(); const self = this
    this.acts = [
      { id: 'swim', say: 'Jump into the sea', at: [11.15, 0.2, -1.6], far: 1.3, wide: 0.7, also: [[12.6, 0.1, -1.6], [12.4, 0.1, 6.4]], to: { x: 10.55, z: -1.6, turn: PI / 2 }, run: me => { const [x, z] = this.free([[12.35, -1.7], [12.2, -2.6], [13.9, -1.9]]); me.play(new Arc(me, [x, SEA.deep, z], { high: 1.15, spin: 1, then: () => { this.splash(x, z); me.play(new Wade(this, { y: SEA.deep, keep, out, fast: 1.9, grip: 2.2 })); me.how.v = [0.9, 0]; me.how.step(0, me, [0, 0]); this.say(this.s.people.mine, this.next('swim', ['Ship happens.', 'Man overboard. As planned.', 'The help desk has rings.'])) } })) } },
      { id: 'fish', say: 'Go fishing', at: [11.1, 0.3, 7.5], far: 1.3, wide: 0.6, also: [[12.7, 0.1, 7.9]], to: { x: 10.6, z: 7.45, turn: PI / 2 }, again: me => { if (!(me.how instanceof Fishing)) return false; me.how.press(me); return true }, does: p => { if (p.you) { const { me } = this.s.game; me.play(new Fishing(this, me)) } else if (this.anglers.filter(a => !a.p.you).length < 1) this.cast(p, 1) }, they: [[10.6, -1.2, 0.5], [10.55, 7.4, 0.5]] },
      { id: 'light', get say() { return self.on ? 'Switch the lighthouse off' : 'Switch the lighthouse on' }, at: [POST[0], 0.95, POST[2]], far: 1.35, wide: 0.6, also: [[13.2, 2.4, -4.55], LAMP], to: { x: 10.25, z: -5.3, turn: PI / 2 }, does: p => this.lit(p), they: [10.6, -3.5, 0.5] }
    ]
  }
  // ---- the light
  lit(p) {
    this.does(p, 'poke', 0.7, { mood: 'happy', loop: false }); this.after(0.3, () => {
      this.on = !this.on; this.press = 1; if (p.you && this.on) this.gaze.to([12.7, 2.75, -4.3], { a: 0.42, b: 0.1, r: 8.4, lens: 34, wide: 1.2, long: 4.6 }); this.sound(0.1, 0.1, (n, b, t) => { n.hiss(b, t, 0.03, 0.9, 2400, 1); n.tone(b, 'square', 190, t, 0.05, 0.3) }); if (!this.on) return
      this.sound(0.22, 0.3, (n, b, t) => { for (const [w, l] of [[0.35, 1.5], [2.15, 0.9]]) for (const [hz, a] of [[82, 0.5], [123, 0.32], [164, 0.16]]) n.tone(b, 'sawtooth', hz, t + w, l, a * 0.6, { attack: 0.12, slide: 0.96 }) }, 0.9)
      this.gasp(...LAMP, { words: ['Ship it!', 'Land in sight!', 'Is that the docs?', 'The build is green!'].sort(() => random() - 0.5), mood: 'wonder', some: 2 })
    })
  }
  // ---- fishing. An angler: who, from where, and how far they are with it
  cast(p, i) { const o = this.rods[i], { me } = this.s.game, x = p.at.x, z = p.at.z, turn = p.you ? me.turn : p.turn, a = { p, o, x, z, leg: 'cast', t: 0, to: [0, 0], turn }; this.aim(a); this.anglers.push(a); return a }
  aim(a) { a.leg = 'cast'; a.t = 0; a.flown = a.in = false; a.to = [12.45 + random() * 0.7, clamp(a.z + (random() - 0.5) * 1.1, a.z < 2 ? -2.2 : 6.6, a.z < 2 ? -0.6 : 8.0)]; a.long = 1.8 + random() * 2.8; this.body(a.p)?.feel('happy', 1.5); this.sound(0.07, 0.2, (n, b, t) => { n.hiss(b, t + 0.32, 0.3, 0.6, 1500, 0.8, 'bandpass', 2.2); for (let i = 0; i < 9; i++) n.hiss(b, t + 0.45 + i * 0.035, 0.012, 0.5, 3200, 2) }) }
  /** Out with it. Only while something bites there is something on the line. */
  pull(a) {
    const bites = a.leg === 'bite', [x, z] = a.to, what = bites ? this.next('catch', ['ticket', 'duck', 'boot', 'bug', 'none', 'disk', 'can', 'fish']) : 'none'; a.leg = 'pull'; a.t = 0; this.stir(x, z, bites ? 0.9 : 0.4); this.body(a.p)?.feel(bites ? 'joy' : 'thinking', 2.4)
    this.sound(0.07, 0.2, (n, b, t) => { for (let i = 0; i < 12; i++) n.hiss(b, t + i * 0.03, 0.012, 0.5, 2700, 2); if (bites && what !== 'none') for (const [i, hz] of [523, 659, 784].entries()) n.tone(b, 'triangle', hz, t + 0.5 + i * 0.09, 0.16, 0.5) })
    if (what !== 'none') { this.burst(x, this.sea, z, { kind: 'spark', n: 16, fast: 0.9, up: 2.7, wide: 0.6, long: 0.6, colours: ['#ffffff', '#c9f6ff'], size: 0.04, fall: 9.8 }); this.fly(what, [x, this.sea, z], [a.x - 0.72 - random() * 0.3, 0.03, a.z + (random() < 0.5 ? 0.75 : -0.75)], { high: 1.25, long: 0.95, spin: 11, size: 1.25, stays: 5, then: () => this.sound(0.06, 0, (n, b, t) => { n.tone(b, 'sine', 150, t, 0.09, 0.8, { slide: 0.6 }); n.hiss(b, t, 0.05, 0.4, 1200, 0.8) }) }) }
    this.after(bites ? 0.9 : 0.4, () => { if (!this.anglers.includes(a)) return; this.say(a.p, bites ? this.next(`say ${what}`, CATCH[what]) : 'Too early.', { long: 3 }); if (bites) { if (a.p.you) { const { me } = this.s.game; me.robot.play(what === 'none' ? 'complain' : 'cheer', { loop: false, then: 'hold' }); me.busy = 1.5 } else this.s.people.does(a.p, 'cheer', 1) } })
  }
  leave(a) { this.anglers = this.anglers.filter(b => b !== a); for (const m of [a.o.rod, a.o.bob, a.o.line]) m.visible = false }
  fish(a, dt) {
    const { p, o, to } = a, { me } = this.s.game, h = this.group.position.y; a.t += dt; const { t, leg } = a; if (p.you ? me.mode !== 'play' || me.how.a !== a : p.trip || p.remote || round(p.floor) !== this.q.f) { this.leave(a); return }
    let lean = 0, bend = 0; if (leg === 'cast') lean = t < 0.35 ? -1.5 * t / 0.35 : -1.5 + 1.75 * min(1, (t - 0.35) / 0.16) - 0.25 * min(1, max(0, t - 0.6) / 0.4); else if (leg === 'bite') bend = 0.2 + 0.05 * sin(t * 40); else if (leg === 'pull') lean = -0.95 * min(1, t / 0.2) * (1 - min(1, max(0, t - 0.5) / 0.5))
    const turn = p.you ? me.turn : p.turn, y = p.you ? me.robot.at.y - h : 0, X = p.at.x + sin(turn) * 0.42, Z = p.at.z + cos(turn) * 0.42; o.rod.visible = true; o.rod.position.set(X, y + 0.55, Z); o.rod.rotation.set(lean + bend - 0.3, turn, 0); o.rod.updateMatrix(); o.tip.set(0, 0.6, 1.62).applyMatrix4(o.rod.matrix)
    // the float: on the line, in the air, on the water, under it
    const at = o.bob.position; if (leg === 'cast') { const k = clamp((t - 0.45) / 0.55, 0, 1); if (k <= 0) at.set(o.tip.x, o.tip.y - 0.35, o.tip.z); else { a.from ??= o.tip.clone(); at.set(a.from.x + (to[0] - a.from.x) * k, a.from.y + (this.sea - a.from.y) * k + 0.8 * 4 * k * (1 - k) * 0.5, a.from.z + (to[1] - a.from.z) * k) } if (k >= 1) { a.from = null; a.leg = 'wait'; a.t = 0; this.stir(...to, 0.5) } }
    else if (leg === 'wait') { const nib = !this.calm && sin(t * 2.3 + a.x) > 0.93 ? 0.03 : 0; at.set(to[0], this.sea + 0.012 * sin(t * 2.4) - nib, to[1]); if (nib && !a.nib) this.rings.ring(...to, 0.25); a.nib = nib; if (t > a.long) { a.leg = 'bite'; a.t = 0; this.rings.ring(...to, 0.8); if (p.you) { this.say(p, '!', { tone: 'late', long: 1.1 }); me.feel('surprised', 1) } this.sound(0.13, 0.3, (n, b, q) => { n.tone(b, 'sine', 300, q, 0.12, 0.9, { slide: 0.4 }); n.tone(b, 'sine', 880, q + 0.05, 0.1, 0.3) }) } }
    else if (leg === 'bite') { at.set(to[0] + 0.05 * sin(t * 19), this.sea - 0.13 + 0.03 * sin(t * 23), to[1]); if ((a.ring = (a.ring ?? 0) + dt) > 0.22) { a.ring = 0; this.rings.ring(...to, 0.5) } if (!p.you && t > 0.7) this.pull(a); else if (t > 1.5) { a.leg = 'wait'; a.t = 0; a.long = 1.6 + random() * 2.4; this.say(p, this.next('gone', ['Gone.', 'It got away.', 'Timeout.'])) } }
    else if (leg === 'pull') { const k = min(1, t / 0.7), e = k * k * (3 - 2 * k); at.set(to[0] + (o.tip.x - to[0]) * e, this.sea + (o.tip.y - 0.35 - this.sea) * e + 0.5 * sin(k * PI), to[1] + (o.tip.z - to[1]) * e); if (t > 2.5) { if (p.you) { a.leg = 'ready'; a.t = 0 } else { this.leave(a); this.s.people.staff.settle(p); return } } }
    else at.set(o.tip.x, o.tip.y - 0.35 + 0.01 * sin(t * 3), o.tip.z); o.bob.visible = true
    // the line hangs, or it is tight
    const q = o.line.geometry.attributes.position, sag = leg === 'wait' ? 0.34 : leg === 'bite' ? 0.04 : 0.1, b = at; for (let i = 0; i < 10; i++) { const k = i / 9; q.setXYZ(i, o.tip.x + (b.x - o.tip.x) * k, max(this.sea + 0.01, o.tip.y + (b.y + 0.06 - o.tip.y) * k - sag * 4 * k * (1 - k)), o.tip.z + (b.z - o.tip.z) * k) } q.needsUpdate = true; o.line.visible = true
    if (!p.you && leg !== 'pull') this.s.people.does(p, leg === 'cast' && t < 0.9 ? 'throw' : 'hold', 1)
  }
  update(dt, camera) {
    super.update(dt); for (const a of [...this.anglers]) this.fish(a, dt); this.waded(this.here.filter(p => p.at.x > E + 0.3 && (p.at.z < 0.4 || p.at.z > 4.9 || p.at.x > 13.9) && (p.you ? this.s.game.me.how instanceof Wade : p.at.y - this.q.f * this.s.house.rise < -0.2)), dt)
    this.press = max(0, (this.press ?? 0) - dt * 3); this.knob.position.y = 0.98 - 0.035 * sin(min(1, this.press) * PI)
    this.bright += ((this.on ? 1 : 0) - this.bright) * (1 - exp(-dt * 3)); const { beam, s } = this; this.gaze.step(dt); if (this.bright < 0.01) { beam.shine(0); this.falls.visible = false; return } if (!this.calm) this.way += dt * 0.75; const day = min(1, s.light.sun.value.x / 5.1); beam.shine(this.bright * (0.75 - 0.3 * day), [sin(this.way), 0, cos(this.way)], camera)
    { const r = 6.6 + 1.4 * sin(this.way * 0.5), x = LAMP[0] + sin(this.way) * r, z = LAMP[2] + cos(this.way) * r, f = this.falls; f.position.set(x, 0.02, z); f.rotation.y = this.way; f.visible = x < E - 0.6 && x > -9 && z > -6.2 && z < 9.6 }
    // whoever it shines on looks up for a moment
    for (const p of this.here) { if (p.trip) continue; const a = atan2(p.at.x - LAMP[0], p.at.z - LAMP[2]), hit = Math.abs(sin(a - this.way)) < 0.05; if (!hit) this.shone.delete(p); else if (!this.shone.has(p)) { this.shone.add(p); if (random() < 0.5) this.body(p)?.feel('wonder', 0.9) } }
  }
}
// ---- you, with the rod: the key pulls it out and throws it again, and as soon as one walks one has put it down
class Fishing {
  constructor(hall, me) { this.hall = hall; this.a = hall.cast(hall.s.people.mine, 0); this.wait = 0.4; me.turn = PI / 2 }
  get say() { const { leg } = this.a; return leg === 'bite' ? 'Pull!' : leg === 'ready' || leg === 'pull' ? 'Throw it again' : 'Wait for a bite' }
  press() { const { a, hall } = this; if (a.leg === 'ready') hall.aim(a); else if (a.leg === 'wait' || a.leg === 'bite') hall.pull(a) }
  step(dt, me, go) {
    this.wait -= dt; if (this.wait < 0 && hypot(...go) > 0.5) { this.hall.leave(this.a); land(me, me.pos.x, me.pos.z); return } const { a } = this; me.turn += wrap(atan2(a.to[0] - me.pos.x, a.to[1] - me.pos.z) - me.turn) * (1 - exp(-dt * 6)); me.speed = me.real = 0
    if (me.busy > 0) me.busy -= dt; else if (a.leg === 'cast' && a.t < 0.9) me.robot.play('throw', { speed: 1.2, loop: false, fade: 0.1 }); else me.robot.play('hold', { fade: 0.2 }); me.show(me.pos.y)
  }
}
