// SPDX-License-Identifier: Apache-2.0
// The gift of the journey: coins that come down like slow snow. Mine come to my hands one after the other, and each one that I catch is a
// note of a small tune; the friends catch theirs; the others sink onto the deck and go out. Where a coin is at a second follows from that
// second alone, so the film can be turned to any place.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { clamp, mix, smooth } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { PI, abs, min, sin, cos } = Math, SIZE = 0.15, G = [1, 0.7, 0.26]
const TUNE = [74, 78, 81, 86, 85, 81, 78, 81, 83, 78, 74, 79, 78, 81, 86], FIRST = 0.75, GAP = 0.185 // fifteen coins, fifteen notes
const die = i => { const v = sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v) }
export class Rain {
  constructor(s) { Object.assign(this, { s, on: false, t: 0, list: [] }) }
  // mine: how many are for me (0: I was not with them, then I only look on)
  start(mine = 15) {
    const { s } = this, { home, coins } = s, { me } = home, l = this.list = []; this.on = true; this.t = 0; coins.clear(); const give = (m, n, first, gap, own) => { for (let i = 0; i < n; i++) l.push({ m, own, i, side: i % 2 ? -1 : 1, at: first + i * gap, dx: (die(l.length + 3) - 0.5) * 2.6, dz: (die(l.length + 71) - 0.4) * 1.5, spin: 2 + die(l.length + 9) * 4, tip: die(l.length + 5) * 0.7 - 0.35, done: false }) }
    if (me && mine) give(me, min(mine, TUNE.length), FIRST, GAP, true); let k = 0; for (const m of home.list) if (m !== me && m.state === 'here' && k++ < 6) give(m, phone ? 3 : 6, 0.95 + die(k) * 0.5, 0.43, false)
    const left = coins.most - l.length; for (let i = 0; i < left; i++) { const a = die(i + 400) * 2 * PI, r = Math.sqrt(die(i + 900)); l.push({ x: cos(a) * r * 8.6, z: 3 + sin(a) * r * 12.5, y: 2.2 + die(i + 33) * 11, v: 0.95 + die(i + 77) * 0.7, spin: 1.4 + die(i + 9) * 3.4, tip: die(i + 5) * 1.2 - 0.6, i, free: true, done: false }) }
  }
  stop() { if (!this.on) return; this.on = false; this.s.coins.clear() }
  // which coin comes to this hand next, and how near it is: 0 far away, 1 it is there
  next(m, side) { let best = null; for (const o of this.list) if (o.m === m && o.side === side && !o.done && (!best || o.at < best.at)) best = o; if (!best || !this.on) return null; const left = best.at - this.t; return left > 0.7 ? null : { p: best.p, k: smooth(0.7, 0.16, left) } }
  hand(o, out = V()) { const { m } = o, c = cos(m.turn), q = sin(m.turn), x = o.side * 0.76, z = 0.24, u = o.i * 1.7; out.set(m.at.x + x * c + z * q, m.at.y + m.up + (m.float ?? 0) + 1.44 + sin(u) * 0.13, m.at.z + z * c - x * q); return out }
  update(dt, silent = false) {
    if (!this.on) return; const { s } = this, { coins, song, sparks } = s, was = this.t, t = this.t += dt
    this.list.forEach((o, i) => {
      if (o.free) { const y = o.y - o.v * t, low = o.x * o.x < 25 && abs(o.z) < 10 ? 0.02 : -0.03, k = clamp((y - low) / 0.3); if (k <= 0) { if (!o.done) { o.done = true; coins.hide(i); if (!silent && was > 0) sparks.flash(V(o.x, low + 0.1, o.z), 0.4, G, 0.3) } return } coins.put(i, o.x + sin(t * 0.8 + i) * 0.16, y, o.z + cos(t * 0.7 + i * 2) * 0.16, SIZE * smooth(0, 0.5, t + 0.2) * (0.4 + 0.6 * k), i + t * o.spin, o.tip, i, 0.05); return }
      const left = o.at - t, E = this.hand(o, o.e ??= V()); o.p ??= V(); if (left <= 0) { if (o.done) return; o.done = true; coins.hide(i); o.m.b.hop(0.16); if (!silent) { sparks.flash(E, o.own ? 0.55 : 0.4, G, 0.28); sparks.burst(E, V(0, 0.7, 0), phone ? 3 : o.own ? 8 : 4, 1.5, G, 0.01); if (o.own) song.caught(TUNE[o.i], o.i === TUNE.length - 1) } return }
      const k = smooth(0.62, 0, left), turn = (1 - k) * 2.2; o.p.set(E.x + (o.dx * cos(turn) - o.dz * sin(turn)) * (1 - k), E.y + left * 1.75 + sin(k * PI) * 0.12, E.z + (o.dz * cos(turn) + o.dx * sin(turn)) * (1 - k)); coins.put(i, o.p.x, o.p.y, o.p.z, SIZE * smooth(0, 0.5, t + 0.2) * mix(1.12, 0.8, k * k), i + t * o.spin, o.tip, i, 0.06 + k * 0.2)
    })
  }
}
export { TUNE, FIRST, GAP }
