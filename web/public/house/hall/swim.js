// SPDX-License-Identifier: Apache-2.0
// Water that somebody can be in: a floor that has some (Shore), and you in it (Wade): one wades or swims, every step stirs it, the key to jump splashes, and who
// pushes against the shore for a moment climbs out.
import { Arc, Rings, Room, land } from './play.js'
import { mesh, shape } from './kit.js'
import { ring } from './things.js'
const { PI, atan2, exp, floor, hypot, max, min, random, sin, cos } = Math, wrap = a => a - floor(a / (PI * 2) + 0.5) * PI * 2, WET = ['#ffffff', '#c9f6ff', '#8fe6f2']
/** Nobody swims through anybody: where one is that wants to be at x, z. others: who is in the water. near: so close two of them come. One is pushed gently, and between two one stays in the middle. */
export function apart(others, x, z, dt, near) {
  let a = 0, b = 0; for (const p of others) { if (p.you) continue; const u = x - p.at.x, v = z - p.at.z, d = hypot(u, v); if (d < near) { a += (d > 1e-3 ? u / d : 1) * (near - d); b += (d > 1e-3 ? v / d : 0) * (near - d) } }
  const l = hypot(a, b), k = l && min(0.5, dt * 2.7 / l) /* (faster than one swims) */; return [x + a * k, z + b * k]
}
export class Shore extends Room {
  /** sea: the height of the water. rings: so many life rings, for whoever is in it (where it is deep) */
  constructor(s, q, group, sea, { rings = 0 } = {}) {
    super(s, q, group); this.sea = sea; this.rings = new Rings(this, sea + 0.004); this.wet = new Map(); this.wades = []; this.apart = rings ? 1.15 : 0.8
    if (rings) { const dyes = [['#c2432e', '#f3efe4'], ['#e8b04a', '#f6f0e4'], ['#2c6f86', '#f6f0e4']].map(([a, b]) => shape(k => ring(k, 0.47, 0.13, a, b, { sides: 11, n: 30 }), { seed: 3 })); this.worn = Array.from({ length: rings }, (_, i) => { const m = mesh(dyes[i % 3], this.skin); m.visible = false; m.castShadow = true; m.layers.enable(2); group.add(m); return m }) }
  }
  /** Where one jumps in: the first of these places, [[x, z], …], at which nobody is yet. */
  free(l) { const others = this.here.filter(p => !p.you); return l.find(([x, z]) => others.every(p => hypot(p.at.x - x, p.at.z - z) >= this.apart)) ?? l[0] }
  /** One more ring on the water, and a small sound. */
  stir(x, z, much) { this.rings.ring(x, z, much); if (much > 0.4) this.sound(0.05 * much, 0.3, (n, b, t) => { n.hiss(b, t, 0.16, 0.5, 900 + 400 * random(), 0.6, 'bandpass', 1.6); n.tone(b, 'sine', 380 + 160 * random(), t + 0.05, 0.06, 0.4, { slide: 1.7 }) }) }
  /** much: 1 for somebody who jumps in */
  splash(x, z, much = 1) {
    for (const w of [0, 0.13, 0.3]) this.after(w, () => this.rings.ring(x, z, much * (1.3 + w))); this.scared?.(x, z); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; this.burst(x + cos(a) * 0.42, this.sea, z + sin(a) * 0.42, { kind: 'spark', colours: WET, fall: 9.8, drag: 0.5, n: 9 * much, fast: 1.7, up: 4.4 * much ** 0.5, wide: 1, long: 0.95, size: 0.055 }) }
    this.sound(0.15 * much, 0.3, (n, b, t) => { n.hiss(b, t, 0.45, 0.7, 760, 0.5, 'bandpass', 2.4); n.hiss(b, t + 0.09, 0.8, 0.3, 2600, 0.6, 'bandpass', 0.6); n.tone(b, 'sine', 140, t, 0.22, 0.8, { slide: 0.5 }); for (let i = 0; i < 5; i++) n.tone(b, 'sine', 500 + 700 * random(), t + 0.22 + i * 0.09 * (1 + random()), 0.05, 0.09, { slide: 1.7 }) })
  }
  /** Water runs off you when you come out of it. */
  drips(me) { for (let i = 0; i < 9; i++) this.after(0.1 + i * 0.2, () => { if (me.mode === 'walk' && me.floor === this.q.f) this.burst(me.pos.x, 0.35 + random() * 0.4, me.pos.z, { kind: 'spark', n: 2, fast: 0.35, up: 0.1, wide: 0.7, long: 0.4, colours: WET, size: 0.032, fall: 9.8 }) }) }
  /** wet: who is in the water just now. Whoever of the others comes in splashes a little, and stirs it where they go. */
  waded(wet, dt) {
    this.wades = wet; for (const p of [...this.wet.keys()]) if (!wet.includes(p)) this.wet.delete(p)
    for (const p of wet) { let q = this.wet.get(p); if (!q) { this.wet.set(p, q = { x: p.at.x, z: p.at.z, t: 0, grown: 0 }); if (this.wasHere && !p.you) this.splash(p.at.x, p.at.z, 0.4) } q.grown = min(1, q.grown + dt * 3); if (p.you) continue; q.t += dt; if (hypot(p.at.x - q.x, p.at.z - q.z) > 0.42 || q.t > 2.6) { Object.assign(q, { x: p.at.x, z: p.at.z, t: random() }); this.stir(q.x, q.z, 0.4) } } this.wasHere = true
    this.worn?.forEach((m, i) => { const p = wet[i]; m.visible = !!p; if (!p) return; const t = this.t * 1.1 + i * 2; m.position.set(p.at.x, this.sea + 0.03 + 0.014 * sin(t * 1.5), p.at.z); m.rotation.set(sin(t) * 0.05, p.at.x * 0.6 + i, cos(t * 0.8) * 0.05); m.scale.setScalar(0.3 + 0.7 * this.wet.get(p).grown ** 0.5) }); this.rings.step(dt)
  }
}
export class Wade {
  /** hall: a Shore. keep(x, z, was): where one is that wants to be at x, z (was: where one stood). out(x, z, go): [x, y, z] where one climbs out in that direction, or null.
   *  y: how deep one's feet are. fast, grip: so fast, and how soon one goes where one wants to (in deep water: slowly). */
  constructor(hall, { y = -0.02, keep, out, fast = 1.55, grip = 6 }) { Object.assign(this, { hall, y, keep, out, fast, grip, say: 'Splash', v: [0, 0], up: 0, vy: 0, rim: 0, gone: 0, t: 0 }) }
  step(dt, me, go) {
    const { hall, v } = this, l = hypot(...go), k = 1 - exp(-dt * this.grip), deep = this.y < -0.3; this.t += dt; for (const i of [0, 1]) v[i] += (go[i] * this.fast - v[i]) * k
    const [x, z] = apart(hall.wades, me.pos.x + v[0] * dt, me.pos.z + v[1] * dt, dt, hall.apart), [a, b] = this.keep(x, z, me.pos), held = hypot(a - x, b - z) > dt * 0.4; this.rim = l > 0.5 && held ? this.rim + dt : 0
    if (this.rim > 0.28) { const to = this.out(a, b, go); if (to) { hall.stir(a, b, 0.8); me.play(new Arc(me, to, { high: 0.5, then: () => { land(me, to[0], to[2]); hall.drips(me) } })); return } }
    const real = hypot(a - me.pos.x, b - me.pos.z) / max(dt, 1e-4); me.pos.set(a, me.floor * me.house.rise, b); me.speed = me.real = real; if (l > 0.05) me.turn += wrap(atan2(go[0], go[1]) - me.turn) * (1 - exp(-dt * (deep ? 4 : 8))); this.gone += real * dt; if (this.gone > 0.44) { this.gone = 0; hall.stir(a, b, 0.5) }
    if (this.up > 0) { this.vy -= 13 * dt; this.up += this.vy * dt; if (this.up <= 0) { this.up = 0; hall.splash(a, b, 0.6) } }
    if (me.busy > 0) me.busy -= dt; else me.robot.play(real > 0.3 ? 'walk' : 'idle', { speed: 0.55 + real * 0.35 }); me.robot.tiltTo = deep ? max(-0.12, min(0.12, -v[0] * 0.06)) : 0; me.show(me.pos.y + this.y + this.up + (deep ? 0.03 * sin(this.t * 2.1) : 0))
  }
  press(me) { if (this.up > 0) return; this.vy = 3.7; this.up = 0.001; me.robot.hop(0.6); me.feel('joy', 2) }
}
