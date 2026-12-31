// SPDX-License-Identifier: Apache-2.0
// The tea house: seven koi and a duck in the pond, the red bridge to jump from, and the stone in the sand that nobody dares to move. (The room: tools/house/rooms/tea.js)
import * as T from 'three/webgpu'
import { attribute, cos, positionGeometry, sin, smoothstep, vec3 } from 'three/tsl'
import { hex, smooth } from '../../engine/craft.js'
import { POND } from '../styles.js'
import { duckly, mesh, painted, shape } from './kit.js'
import { Arc, clamp, land } from './play.js'
import { Shore, Wade } from './swim.js'
const { PI, abs, atan2, exp, floor, hypot, max, min, random } = Math, wrap = a => a - floor(a / (PI * 2) + 0.5) * PI * 2, BRIDGE = POND.bridge.z, HALF = 1.03, SAND = 0.075, STONE = [12.75, 0.7, 6.95]
// where a robot is that wants to be at x, z of the pond: not in its stones, and not under the bridge
const keep = (x, z, was) => { const a = atan2(z - POND.z, x - POND.x), r = hypot(x - POND.x, z - POND.z), most = POND.shore(a) - 0.62; if (r > most) { x = POND.x + Math.cos(a) * most; z = POND.z + Math.sin(a) * most } return [x, was.z < BRIDGE ? min(z, BRIDGE - HALF) : max(z, BRIDGE + HALF)] }
// and where one climbs out: on the bridge, at the left, at the front
const out = (x, z, [gx, gz]) => { const back = z < BRIDGE; if (back === gz > 0 && abs(gz) > abs(gx)) return [clamp(x, 10.6, 14.2), POND.y + 0.75, BRIDGE]; return gx < -0.4 ? [POND.banks.left, 0, clamp(z, -4.2, 3.4)] : !back && gz > 0.4 ? [clamp(x, 10.4, 13.8), 0, POND.banks.front] : null }
export class Hall extends Shore {
  constructor(s, q, group) {
    super(s, q, group, POND.y); this.bait = []; this.koi = new Koi(this); this.thing('crumb', k => k.ball(0.034, k.P('plain', '#c98f4e', { rough: 0.9 }), { sides: 7, rows: 5 }), 32); this.lying = this.thing('lying', k => k.ball([0.034, 0.016, 0.034], k.P('plain', '#c98f4e', { rough: 0.9 }), { sides: 7, rows: 5 }), 32); this.lying.userData.own = true
    const d = this.duck = { m: mesh(shape(k => duckly(k), { seed: 5 }), this.skin), x: 13.0, z: -0.75, v: [0, 0], turn: 0.9 }; d.m.scale.setScalar(2.1); d.m.castShadow = true; d.m.layers.enable(2)
    // what they eat stands on the shore, in a bucket
    const pail = mesh(shape(k => { const tin = k.P('plain', '#8fa3a8', { rough: 0.35, metal: 0.7 }); k.turned([[0.1, 0], [0.15, 0.24], [0.158, 0.25], [0.15, 0.245], [0.11, 0.03]], tin, { sides: 20, per: 1 }); k.at({ p: [0, 0.2, 0] }, () => k.ball([0.135, 0.035, 0.135], k.P('plain', '#c98f4e', { rough: 0.95 }), { sides: 14, rows: 6 })) }), this.skin); pail.position.set(9.98, 0.33, -2.55); pail.rotation.set(0.05, 0, -0.08); pail.castShadow = true; pail.layers.enable(2); group.add(d.m, pail)
    const jump = me => this.dive(me)
    this.acts = [
      { id: 'dive', say: 'Jump into the pond', at: [12.36, 1.05, BRIDGE], far: 1.7, up: 0.4, wide: 1.0, also: [[12.1, 0.3, -1.3], [12.8, 0.3, -2.8]], to: { x: 12.36, z: 1.2, turn: PI }, run: jump },
      { id: 'hop', say: 'Jump into the pond', at: [9.95, 0.4, -0.7], far: 1.15, wide: 0.5, to: { x: POND.banks.left, z: -0.7, turn: PI / 2 }, run: jump },
      { id: 'feed', say: 'Feed the koi', at: [9.98, 0.5, -2.55], far: 1.5, wide: 0.6, to: { x: POND.banks.left, z: -2.5, turn: 1.35 }, does: p => this.feed(p), they: [POND.banks.left, -2.4, 1.3] },
      { id: 'stone', say: 'Push the old stone', at: [10.7, 0.6, 7.1], far: 1.5, wide: 1.1, also: [STONE], to: { x: 9.75, z: 7.1, turn: PI / 2 }, run: me => me.play(new Push(this, me)) }
    ]
  }
  scared(x, z) { this.koi.scare(x, z) }
  dive(me) {
    const on = abs(me.pos.z - BRIDGE) < 0.7, front = on && Math.cos(me.turn) > 0.3 /* over the rail to which one looks */, x = clamp(me.pos.x, 11.2, 13.5), z = clamp(me.pos.z, -3.9, -0.4), [X, Z] = this.free(on ? [0, 0.95, -0.95, 1.9, -1.9].map(d => [x + d, front ? BRIDGE + HALF + 0.1 : BRIDGE - 2.0]).filter(([x]) => x >= 11.2 && x <= 13.5) : [0, 0.95, -0.95, 1.9, -1.9].map(d => [11.25, z + d]).filter(([, z]) => z >= -3.9 && z <= -0.4)), to = [X, -0.02, Z]
    me.feel('joy', 3); me.play(new Arc(me, to, { high: on ? 1.25 : 0.9, spin: on && !front ? 1 : 0, then: () => { this.splash(to[0], to[2]); me.play(new Wade(this, { keep, out })); me.how.v = [0, front ? 0.4 : -0.8]; me.how.step(0, me, [0, 0]); if (on) this.say(this.s.people.mine, this.next('dive', ['Deployed.', 'Push to pond.', 'Deep dive.', 'It is one foot deep.'])) } }))
  }
  // ---- crumbs. They fly, float for a while, and are eaten
  feed(p) {
    const turn = p.you ? this.s.game.me.turn : p.turn, x = p.at.x, z = p.at.z, X = 11.3 + random() * 0.7, Z = clamp(z + (random() - 0.5) * 1.2, -3.6, -0.6); this.does(p, 'throw', 1.5, { mood: 'happy', speed: 1.15, loop: false })
    for (let i = 0; i < 8; i++) { let [a, b] = [X + (random() - 0.5) * 1.1, Z + (random() - 0.5) * 1.1]; if (!POND.in(a, b, 0.5)) [a, b] = [X, Z]; this.fly('crumb', [x + Math.sin(turn) * 0.4, 1.0, z + Math.cos(turn) * 0.4], [a, POND.y, b], { high: 0.7 + random() * 0.3, long: 0.65 + random() * 0.2, wait: 0.42 + i * 0.03, then: () => { this.bait.push({ x: a, z: b, t: 0 }); this.rings.ring(a, b, 0.22) } }) }
    this.sound(0.05, 0.2, (n, b, t) => { for (let i = 0; i < 6; i++) n.tone(b, 'sine', 700 + 500 * random(), t + 1.05 + i * 0.05, 0.03, 0.3, { slide: 1.5 }) })
  }
  update(dt) {
    super.update(dt); const wet = this.here.filter(p => POND.in(p.at.x, p.at.z, 0.35) && abs(p.at.z - BRIDGE) > 0.72); this.waded(wet, dt)
    this.koi.step(dt); this.bait = this.bait.filter(b => !b.gone && (b.t += dt) < 14); const o = this.lying; o.count = min(32, this.bait.length); this.bait.forEach((b, i) => { if (i < 32) o.setMatrixAt(i, M.makeTranslation(b.x, POND.y + 0.01, b.z)) }); o.instanceMatrix.needsUpdate = true
    // the duck gives way to them, and drifts back
    { const d = this.duck; for (const p of wet) { const dx = d.x - p.at.x, dz = d.z - p.at.z, l = hypot(dx, dz) || 1; if (l < 0.75) { d.v[0] += dx / l * (0.75 - l) * dt * 30; d.v[1] += dz / l * (0.75 - l) * dt * 30; if (!(this.quack > this.t)) { this.quack = this.t + 1.6; this.sound(0.09, 0.4, (n, b, t) => { for (const w of [0, 0.16]) n.tone(b, 'sawtooth', 620, t + w, 0.11, 0.3, { slide: 0.72 }) }) } } }
      d.v[0] += (13.0 - d.x) * dt * 0.05; d.v[1] += (-0.75 - d.z) * dt * 0.05; const k = exp(-dt * 0.9); d.v[0] *= k; d.v[1] *= k; [d.x, d.z] = keep(d.x + d.v[0] * dt, d.z + d.v[1] * dt, d); d.turn += (d.v[0] - d.v[1]) * dt * 0.8 + dt * 0.03; const t = this.t; d.m.position.set(d.x, POND.y - 0.05 + 0.012 * Math.sin(t * 1.3), d.z); d.m.rotation.set(Math.sin(t * 1.1) * 0.04 + d.v[1] * 0.12, d.turn, Math.cos(t * 0.9) * 0.04 - d.v[0] * 0.12) }
    // the house shakes
    if (this.quake > 0) { this.quake -= dt; const { smacks, house } = this.s, k = min(1, this.quake * 2); if (this.near && !this.calm) smacks.kick = max(smacks.kick, 0.75 * k); house.lamps(this.q.f, this.quake > 0 ? (Math.sin(this.t * 47) * Math.sin(this.t * 29) > 0.1 * k ? 1 : 0.35) : 1); if (random() < dt * 9 * k) this.rings.ring(POND.x + (random() - 0.5) * 2.4, POND.z + (random() - 0.5) * 5, 0.5); if (random() < dt * 14 * k) this.burst(-6 + random() * 18, 4.7, -5 + random() * 11, { kind: 'spark', n: 5, fast: 0.25, up: 0.05, wide: 1, long: 1.7, colours: ['#d8c7a4', '#b9a682'], size: 0.035, fall: 3.2 }) }
  }
}
const M = new T.Matrix4()
// ---- into the sand, to the stone, and with both hands against it. It does not move. Everything else does
class Push {
  constructor(hall, me) { Object.assign(this, { hall, leg: 'in', t: 0, way: new Arc(me, [10.75, SAND, 7.1], { high: 0.4, then: () => { this.leg = 'to'; this.t = 0; me.robot.hop(-0.6) } }) }) }
  step(dt, me) {
    const { hall } = this; if (this.leg === 'in' || this.leg === 'out') { this.way.step(dt, me); return } this.t += dt; const y = me.floor * me.house.rise, go = (x, turn) => { const d = x - me.pos.x, v = dt * 1.5; me.pos.set(abs(d) < v ? x : me.pos.x + Math.sign(d) * v, y, 7.05); me.turn += wrap(turn - me.turn) * (1 - exp(-dt * 10)); me.robot.play('walk', { speed: 0.9 }); me.show(y + SAND); return abs(d) < v }
    if (this.leg === 'to') { if (go(11.62, PI / 2)) { this.leg = 'push'; this.t = 0; me.feel('wonder', 1.2) } return }
    if (this.leg === 'push') {
      me.turn += wrap(PI / 2 - me.turn) * (1 - exp(-dt * 10)); me.robot.play(this.t < 2.3 ? 'hold' : 'idle', { speed: 1.2, fade: 0.2 }); const lean = this.t < 2.3 ? min(0.22, this.t * 0.4) + 0.02 * Math.sin(this.t * 31) * min(1, this.t) : 0; me.show(y + SAND); me.robot.group.rotation.order = 'YXZ'; me.robot.group.rotation.x = lean
      if (this.t > 0.8 && !this.done) { this.done = true; hall.shake(me) } if (this.t > 3.1) { me.robot.group.rotation.order = 'XYZ'; this.leg = 'back' } return
    }
    if (go(10.75, -PI / 2)) { this.leg = 'out'; this.way = new Arc(me, [9.7, 0, 7.1], { high: 0.4, then: () => land(me, 9.7, 7.1) }) }
  }
}
Hall.prototype.shake = function (me) {
  this.quake = 1.7; this.koi.scare(POND.x, POND.z, 9); this.gasp(...STONE, { words: ['Was that us?', 'Do not touch it!', 'It was stable for six years.', 'Who is on call?'].sort(() => random() - 0.5), long: 3 })
  this.sound(0.3, 0.2, (n, b, t) => { n.hiss(b, t, 1.7, 0.9, 70, 0.7, 'lowpass', 1.5); n.tone(b, 'sine', 42, t, 1.6, 0.9, { slide: 0.8 }); for (let i = 0; i < 12; i++) n.tone(b, 'triangle', 1900 + 1300 * random(), t + 0.1 + random() * 1.3, 0.05, 0.05) }, 0.7)
  this.after(1.8, () => { me.feel('surprised', 2); this.say(this.s.people.mine, this.next('stone', ['Nothing happened. Probably.', 'The whole house stands on it.', 'Legacy 1, me 0.', 'I will write a comment instead.']), { long: 3.2 }) })
}
// ---- the koi. They swim about, come when there is something to eat, and are gone when somebody jumps in. Drawn at once: the card bends each of them
class Koi {
  constructor(hall) {
    this.hall = hall; this.l = [[11.6, -2.6], [12.9, -3.2], [12.2, -1.4], [13.4, -0.9], [11.4, -0.2], [12.6, 2.6], [13.2, 1.4]].map(([x, z], i) => ({ x, z, turn: i * 2.1, v: 0.25, beat: i, size: [1.1, 0.95, 1.2, 0.85, 1, 1.05, 0.9][i], y: 0, tip: 0, fear: 0, phase: i * 1.7 }))
    const c = ['#e8662a', '#f3ead8', '#e59a35'].map(hex), fish = (a, b, seed) => shape(k => { const skin = k.P('plain', e => { const t = smooth(-0.1, 0.2, Math.sin(e[2] * 17 + seed) + 0.7 * Math.sin(e[0] * 31 + e[2] * 9 + seed * 2)); return a.map((v, i) => v + (b[i] - v) * t) }, { rough: 0.2, coat: 1 }); k.ball([0.066, 0.03, 0.21], skin, { sides: 12, rows: 14, shape: e => 1 - 0.3 * max(0, -e[2]) }); k.at({ p: [0, 0.004, -0.245] }, () => k.ball([0.075, 0.007, 0.085], skin, { sides: 10, rows: 8 })); for (const s of [-1, 1]) k.at({ p: [s * 0.075, 0, 0.06], ry: s * 0.7 }, () => k.ball([0.065, 0.006, 0.032], skin, { sides: 8, rows: 5 })); for (const s of [-1, 1]) k.at({ p: [s * 0.033, 0.017, 0.15] }, () => k.ball(0.0085, k.P('plain', '#17120f', { rough: 0.2 }), { sides: 6, rows: 4 })) })
    this.sets = [[fish(c[0], c[1], 1), [0, 2, 3, 5]], [fish(c[1], c[0], 4), [1, 4, 6]]].map(([g, who]) => {
      const at = new T.InstancedBufferAttribute(new Float32Array(who.length * 4), 4), more = new T.InstancedBufferAttribute(new Float32Array(who.length * 3), 3), G = new T.InstancedBufferGeometry(); for (const [k, v] of Object.entries(g.attributes)) G.setAttribute(k, v); G.setIndex(g.index); G.setAttribute('at', at); G.setAttribute('more', more); G.instanceCount = who.length
      const m = painted(hall.s.light), a = attribute('at', 'vec4'), b = attribute('more', 'vec3'), p = positionGeometry.mul(b.z), tail = smoothstep(-0.3, 0.08, p.z).oneMinus(), x = p.x.add(sin(a.w.add(p.z.mul(9))).mul(tail.mul(0.06).add(0.007))), y = p.y.mul(cos(b.y)).add(p.z.mul(sin(b.y))), z = p.z.mul(cos(b.y)).sub(p.y.mul(sin(b.y))), C = cos(a.z), S = sin(a.z); m.positionNode = vec3(x.mul(C).add(z.mul(S)).add(a.x), y.add(b.x), z.mul(C).sub(x.mul(S)).add(a.y)); const o = mesh(G, m); o.frustumCulled = false; hall.group.add(o); return { at, more, who }
    })
  }
  scare(x, z, far = 2.6) { for (const f of this.l) { const d = hypot(f.x - x, f.z - z); if (d < far) { f.fear = 1.6; f.from = [x, z] } } }
  step(dt) {
    const { hall } = this, { bait, wades } = hall, calm = hall.calm ? 0.4 : 1
    for (const f of this.l) {
      let want = null, fast = 0.28; f.phase += dt; f.fear = max(0, f.fear - dt); for (const p of wades) { const d = hypot(f.x - p.at.x, f.z - p.at.z); if (d < 1.15 && !bait.length) { f.fear = max(f.fear, 0.5); f.from = [p.at.x, p.at.z] } }
      if (f.fear > 0) { want = atan2(f.x - f.from[0], f.z - f.from[1]); fast = 1.5 } else if (bait.length) { let best = null, low = 9; for (const b of bait) { const d = hypot(b.x - f.x, b.z - f.z) + (b.who && b.who !== f ? 0.5 : 0); if (d < low) { low = d; best = b } } best.who = f; want = atan2(best.x - f.x, best.z - f.z); fast = 0.5 + min(0.9, low * 0.6); const nose = [f.x + Math.sin(f.turn) * 0.19 * f.size, f.z + Math.cos(f.turn) * 0.19 * f.size]; if (hypot(best.x - nose[0], best.z - nose[1]) < 0.13) { best.gone = true; hall.rings.ring(best.x, best.z, 0.3); hall.sound(0.045, 0.3, (n, b, t) => n.tone(b, 'sine', 300 + 200 * random(), t, 0.07, 0.7, { slide: 2 })); if (random() < 0.16) f.jump = 0.001 } } else want = f.turn + Math.sin(f.phase * 0.45) * 0.5
      // away from the stones
      const a = atan2(f.z - POND.z, f.x - POND.x), r = hypot(f.x - POND.x, f.z - POND.z), edge = POND.shore(a) - 0.5; if (r > edge - 0.25) { const home = atan2(POND.x - f.x, POND.z - f.z); want = want === null || r > edge ? home : want + wrap(home - want) * min(1, (r - edge + 0.25) * 4) } if (r > edge + 0.05) { f.x = POND.x + (f.x - POND.x) * (edge + 0.05) / r; f.z = POND.z + (f.z - POND.z) * (edge + 0.05) / r }
      f.turn += clamp(wrap(want - f.turn), -1, 1) * (1 - exp(-dt * (f.fear > 0 ? 7 : bait.length ? 4.5 : 1.3))); f.v += (fast * calm - f.v) * (1 - exp(-dt * 3)); f.x += Math.sin(f.turn) * f.v * dt; f.z += Math.cos(f.turn) * f.v * dt; f.beat += dt * (3 + f.v * 13)
      // now and then one of them jumps
      if (!f.jump && !hall.calm && random() < dt * 0.006) f.jump = 0.001; if (f.jump) { const was = f.jump; f.jump = min(1, f.jump + dt / 0.75); f.y = 1.9 * f.jump * (1 - f.jump); f.tip = 1.1 * (1 - 2 * f.jump); if (was < 0.05 && !f.up) { f.up = true; hall.rings.ring(f.x, f.z, 0.5) } if (f.jump >= 1) { f.jump = f.y = f.tip = 0; f.up = false; hall.stir(f.x, f.z, 0.6); hall.burst(f.x, POND.y, f.z, { kind: 'spark', n: 9, fast: 1, up: 1.7, wide: 0.6, long: 0.5, colours: ['#ffffff', '#c9f6ff'], size: 0.034, fall: 9.8 }) } }
    }
    for (const { at, more, who } of this.sets) { who.forEach((k, i) => { const f = this.l[k]; at.setXYZW(i, f.x, f.z, f.turn, f.beat); more.setXYZ(i, POND.y - 0.008 + f.y, f.tip, f.size) }); at.needsUpdate = more.needsUpdate = true }
  }
}
