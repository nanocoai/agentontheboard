// SPDX-License-Identifier: Apache-2.0
// The shop of the club is a small tram of glass (waggon.js, goods.js). It runs round the whole ring on the walk behind the boards, rings
// its bell, and stops beside home. While a ball is in play, and while somebody looks from the stand, it waits on the other side. What
// happens in front of it, when somebody looks at the things, is told in shop.js.
import * as T from 'three/webgpu'
import { MOVES } from '../engine/light.js'
import { uniform } from '../engine/uniform.js'
import { goods } from './goods.js'
import { painted, panes, rails, ROOF } from './waggon.js'
const { PI, abs, atan2, cos, exp, max, min, random, sign, sin, sqrt } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), wrap = a => atan2(sin(a), cos(a)), A = V(), ONE = V(1, 1, 1), UP = V(0, 1), AXIS = V(0, 0, 1), Q = new T.Quaternion(), HALF = new T.Quaternion().setFromAxisAngle(UP, PI)
// R: the ring, W: the middle of the walk, FLOOR: how high it lies; ROUND: metres of its way for each turn of the angle
const R = 17, W = 11.62, FLOOR = 0.2, ROUND = R - 1.4
// The gate where one looks into it; its stop beside home, a little nearer, so that one sees it from there; where it waits while somebody plays
export const GATE = PI / 2; const STOP = GATE - 0.205, FAR = -GATE
export class Tram {
  constructor(stage) { Object.assign(this, { stage, a: FAR, v: 0, to: FAR, left: null, open: false, rest: 6, t: 0, rung: 0, lamp: 0, lit: uniform(0), mid: V(), group: new T.Group() }); this.group.name = 'tram'; this.group.matrixAutoUpdate = false; stage.place.taps.more.push(this.tap) }
  get S() { return this.stage.home.S }
  get team() { const { teams } = this.stage; return teams.all[teams.mine] }
  build() {
    const { stage, group, team } = this, { all, hung } = goods(stage), made = (g, name, shadow = true) => { const m = new T.Mesh(g, stage.kit.plain); m.name = name; m.castShadow = shadow; m.layers.enable(MOVES); return m }, [body, sign] = painted(team); this.hue = team.hex
    this.body = made(body, 'body of the tram'); this.sign = made(sign, 'sign of the tram'); this.sign.position.y = ROOF + 0.31; this.rails = made(rails(R - 0.158), 'rails', false); this.hung = hung.map((o, i) => ({ o, x: 0, v: 0, k: 1 + i * 0.13 })); group.add(this.body, this.sign, panes(this.lit), ...all); stage.scene.add(this.rails); this.put(); return group
  }
  // the club has given its teams other colours
  paint() { const { team } = this; if (this.hue === team.hex) return; this.hue = team.hex; const [body, sign] = painted(team); for (const [m, g] of [[this.body, body], [this.sign, sign]]) { m.geometry.dispose(); m.geometry = g } }
  // the eye goes to a place of the ring. The shop: it comes at once
  at(name) { this.open = name === 'shop'; if (!this.open) return; this.to = GATE; this.left = null; if (abs(wrap(GATE - this.a)) > 0.75) { this.a = GATE + 0.75; this.v = 0 } }
  // what one can tap on (taps.js)
  tap = { kind: 'shop', id: 'tram', says: 'Shop', size: 1.25, tall: 0.6, at: () => !this.stage.act && this.lamp > 0.4 ? this.middle : null, act: () => this.ring() }
  get middle() { const { a } = this, r = R - 1.55; return this.mid.set(sin(a) * r, -cos(a) * r, this.S * W) }
  // how loud it is from where one is
  get near() { return clamp(1.15 - this.stage.camera.position.distanceTo(this.middle) / 26) }
  ring() { if (this.rung > 0) return; this.rung = 0.9; this.stage.sound.ding(this.near) }
  // by itself: it stands at its stop for a while, rings, and goes once round
  wander(dt) { if (this.left !== null) return; this.to = STOP; if (this.v || this.a !== STOP || (this.rest -= dt) > 0) return; this.rest = 24 + random() * 14; this.left = -2 * PI * this.S; this.ring() }
  update(dt) {
    // (from high in the stand its white roof would lie in the picture)
    const { stage, S } = this, away = !!stage.act || !!stage.cup.on || stage.place.where === 'stands'; this.t += dt; this.rung = max(0, this.rung - dt); if (away) { if (this.to !== FAR) { this.to = FAR; this.left = null } } else if (!this.open) this.wander(dt)
    // slowly off, a steady run, a soft stop: faster when somebody waits for it. left: a way that is longer than the shortest one
    const way = this.left ?? wrap(this.to - this.a), far = abs(way) * ROUND, [fast, push] = away ? [9, 4] : this.open ? [13, 14] : [4.6, 1.5], want = far < 0.012 ? 0 : sign(way) * min(fast, sqrt(1.6 * push * far)), dv = clamp(want - this.v, -push * 1.3 * dt, push * dt); this.v += dv; const go = this.v * dt / ROUND; this.a = wrap(this.a + go); if (this.left !== null) { this.left -= go; if (abs(this.left) < 1e-3) this.left = null } if (far < 0.02 && abs(this.v) < 0.08) { this.v = 0; this.a = this.to }
    // what hangs in it swings when it starts and stops, and trembles a little on the way
    const h = min(dt, 0.033), pull = dt > 0 ? -dv / dt * 0.5 * S : 0; this.hung.forEach((s, i) => { s.v += (pull * s.k - s.x * 24 - s.v * 1.7) * h; s.x += s.v * h; s.o.rotation.z = clamp(s.x, -0.5, 0.5) + 0.012 * sin(this.t * 1.3 + i * 2) * (abs(this.v) > 0.2 ? 1 : 0.25) })
    this.lamp += ((away ? 0.35 : 1) - this.lamp) * (1 - exp(-dt * 2)); this.lit.value = this.lamp; this.sign.rotation.y = this.t * 0.7; this.put(); stage.sound.rails(min(1.4, abs(this.v) / 4.6) * this.near, dt)
  }
  put() { const { group, a, S } = this, r = R - FLOOR; Q.setFromAxisAngle(AXIS, a); if (S < 0) Q.multiply(HALF); group.matrix.compose(A.set(sin(a) * r, -cos(a) * r, S * W), Q, ONE); group.matrixWorldNeedsUpdate = true; this.rails.position.z = S * W }
}
