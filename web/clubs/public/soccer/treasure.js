// SPDX-License-Identifier: Apache-2.0
// The golden things of a Cup Night: the whistle that hangs over home as soon as every seat is taken, the cup that comes out of the
// middle of the ring and hangs over home for a day after it, and the coins of the gift that fly to everybody who was there.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { MOVES } from '../engine/light.js'
import { ALONG, BACK, COINS, COUNT, GOLD, LAND, UP, at, mix, soft } from './cupspace.js'
import { coin, cup, star, whistle } from './gold.js'
const { cos, exp, max, min, random, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), A = V(), B = V(), C = V(), Q = new T.Quaternion(), E = new T.Euler(), M = new T.Matrix4(), TIP = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), UP), MINE = phone ? 9 : 14, WAY = 1.05
export class Treasure {
  constructor(stage, group) { Object.assign(this, { stage, group, coins: [], puff: 0, wait: null, hung: 0, caught: new Set(), spin: 0 }) }
  solid(g, name) { const m = new T.Mesh(g, this.stage.kit.plain); m.name = name; m.visible = false; m.castShadow = true; m.layers.enable(MOVES); this.group.add(m); return m }
  build() { this.hues = this.stage.teams.all.map(t => t.hex); this.whistle = this.solid(whistle(this.hues), 'whistle'); this.stage.place?.taps.more.push(this.call, this.look) }
  // the cup and the coins, made when they are needed for the first time
  make() { if (this.cup) return; this.cup = this.solid(cup(this.hues), 'cup'); this.star = this.solid(star(), 'star'); const g = coin(); for (let i = 0; i < MINE + (phone ? 5 : 12); i++) this.coins.push(this.solid(g, 'coin')) }
  get meshes() { return [this.cup, this.star, this.coins[0]].filter(Boolean) }
  hide() { for (const o of [...this.coins, this.cup, this.star]) if (o) o.visible = false; this.caught.clear() }
  glitter(p, wide, much, dt) { if (!dt || random() > dt * much) return; A.set(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(wide).add(p); this.stage.sparks.flash(A, 0.1 + random() * 0.28, [1.7, 1.25, 0.6], 0.5) }
  // ---- the cup at a place, turned so far, so large; the star over it turns the other way
  put(p, spin, size, time) { const { cup: o, star: q } = this; o.visible = q.visible = size > 0.003; o.position.copy(p); o.quaternion.setFromAxisAngle(UP, spin).multiply(TIP); o.scale.setScalar(max(0.001, size)); q.position.copy(p).addScaledVector(UP, (1.72 + 0.06 * sin(time * 2)) * size); q.quaternion.setFromAxisAngle(ALONG, 0.42).multiply(Q.setFromAxisAngle(UP, -spin * 1.4)).multiply(TIP); q.scale.setScalar(max(0.001, size * 1.05)) }
  home(out) { const { how, S } = this.stage.home, [x, h, w] = how.trophy; return at(x, h - 17 + 0.07 * sin(this.stage.time * 0.8), w, S, out) }
  // small and wild out of the light, then it stands and turns; when the ring turns again it comes down to the people it belongs to
  rises(t, dt) {
    const s = t - GOLD; if (s <= 0) { this.cup.visible = this.star.visible = false; return } const u = s / 0.9 - 1, grow = s < 0.9 ? 1 + 2.7 * u ** 3 + 1.7 * u ** 2 : 1, k = soft(BACK + 0.5, LAND + 1.7, t); this.spin = s * 0.42 + 9 * (1 - exp(-1.5 * s)); at(0, -0.1 + 0.08 * sin(t * 1.3), 0, this.stage.home.S, C); if (k > 0) C.lerp(this.home(B), k)
    this.put(C, this.spin, grow * mix(1, this.stage.home.how.trophy[3], k), t); this.glitter(C, 2.6, phone ? 5 : 16, dt)
  }
  // for a day after the night it hangs over home. dress: 0 to 1
  rests(dress, dt) { const to = dress > 0 && !this.stage.act && !(this.wait > 0.02) ? 1 : 0; this.hung = clamp(this.hung + (to ? dt / 1.2 : -dt * 3)); if (!this.cup) { if (to && this.stage.ready) this.make(); return } this.spin += dt * 0.3; if (this.hung <= 0) { this.cup.visible = this.star.visible = false; return } this.put(this.home(C), this.spin, soft(0, 1, this.hung) * this.stage.home.how.trophy[3], this.stage.time); this.glitter(C, 1.9, phone ? 0.8 : 2, dt) }
  // ---- the whistle: it hangs over the people at home, turns slowly, blows, and flies up into the middle of the ring
  hangs(t, ready, dt) {
    const { whistle: o, stage: s } = this, { home, time } = s, [x, h, w, size] = home.how.whistle, count = t !== null && t < 0; this.wait = clamp((this.wait ?? (ready ? 1 : 0)) + (ready ? dt / 4 : -dt * 2)); this.puff = max(0, this.puff - dt * 2.6); const k = count ? 1 : t === null ? soft(0, 1, this.wait) : 0; o.visible = k > 0.001 && !s.act; if (!o.visible) return
    const go = count ? soft(-COUNT + 0.9, -COUNT + 5, t) : 0, shake = count ? this.puff : 0, { S } = home; at(mix(x, 0, go), mix(mix(-2, h - 17, k), 0, go) + 0.09 * sin(time * 0.9), mix(w, 0, go), S, o.position); o.quaternion.setFromRotationMatrix(M.makeBasis(A.copy(ALONG).multiplyScalar(S), UP, B.set(0, 0, 1).multiplyScalar(S))).multiply(Q.setFromEuler(E.set(0.1 * sin(time * 0.7), 0.42 * sin(time * 0.37) + go * 9, 0.12 * sin(time * 0.53) + shake * 0.12 * sin(time * 70)))); o.scale.setScalar(size * (1 + 0.16 * (shake + (count ? 0 : this.puff))) * (1 - 0.94 * soft(0.8, 1, go))); this.glitter(o.position, 1.5, count ? 22 : 2.4, dt)
  }
  call = { kind: 'heart', id: 'whistle', says: 'The whistle', size: 0.85, tall: 1, at: () => this.whistle?.visible && this.stage.cup.T === null ? this.whistle.position : null, act: () => { this.puff = 1; this.stage.sound.whistle?.(1) } }
  look = { kind: 'heart', id: 'cup', says: 'The cup', size: 1, tall: 1.2, at: () => this.cup?.visible && this.stage.cup.T === null ? this.cup.position : null, act: () => { this.spin += 1.4; this.stage.sound.sparkle?.([587, 740, 880, 1175], { loud: 0.05, n: 4 }) } }
  // ---- the gift: coins come out of the cup and fly to whoever is there; mine are caught one by one
  time(i) { return i < MINE ? COINS + 0.2 + i * (3.5 / MINE) : COINS + ((i - MINE) * 0.61) % 3.6 }
  // the coin that arrives next at my hands
  next(t) { for (let i = 0; i < MINE; i++) { const u = (t - this.time(i)) / WAY; if (u < 1) return u > 0.1 ? this.coins[i].position : null } return null }
  gift(t, flyers) {
    const { me, list } = flyers, rest = list.filter(f => !f.me); this.coins.forEach((o, i) => {
      const f = i < MINE ? me?.f : rest[(i - MINE) % max(1, rest.length)], u = (t - this.time(i)) / WAY; o.visible = !!f && u > 0 && u < 1; if (!f || u <= 0) return; if (u >= 1) { if (!this.caught.has(i)) { this.caught.add(i); if (u < 1.6) this.catch(i, f) } return }
      const k = u * u * (3 - 2 * u), a = i * 2.4; B.copy(f.body.c).addScaledVector(f.body.u, -0.2).addScaledVector(f.body.f, 0.58); A.copy(UP).multiplyScalar(0.8 + 1.7 * k).addScaledVector(ALONG, sin(a) * 1.5); A.z += cos(a) * 1.5; C.copy(UP).multiplyScalar(0.8).lerp(B, k).addScaledVector(A, 4 * k * (1 - k) * 0.55); o.position.copy(C); o.scale.setScalar(min(1, u * 5) * (1 - 0.45 * soft(0.85, 1, u))); o.quaternion.setFromEuler(E.set(t * 3 + i, t * 5 + i * 2, 0))
    })
  }
  catch(i, f) { const { stage: s } = this, p = this.coins[i].position; s.sparks.flash(p, 0.7, [1.8, 1.3, 0.5], 0.3); s.sparks.burst(p, f.body.f, phone ? 3 : 8, 2, [1.7, 1.2, 0.4], 0.013); if (i >= MINE) return; f.body.dip.v -= 0.9; s.cup.hymn.coin(i === MINE - 1); if (i === MINE - 1) s.cup.give() }
  // light that flies to all sides, when the cup is there
  spray(p, n, speed) { const { sparks } = this.stage, v = V(); for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, a = i * 2.399963, r = Math.sqrt(1 - y * y), k = speed * (0.35 + random() * 0.8); v.set(cos(a) * r, sin(a) * r, y).multiplyScalar(k); sparks.one(p, v, 0.02 + random() * 0.03, [1.7, 1.1, 0.4], 1.6 + random() * 1.8, 0, 1.3, 0) } sparks.flash(p, 5, [2.4, 1.7, 0.8], 0.5) }
}
