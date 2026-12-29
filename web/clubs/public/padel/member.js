// SPDX-License-Identifier: Apache-2.0
// One person of the club as a body: their own robot, with what they wear. While its person is away it sits on the steps and dreams.
// When they come it wakes, jumps down, runs to the court and waves; there it finds something to do (acts.js).
import * as T from 'three/webgpu'
import { mirrored } from '../engine/built.js'
import { ACTS, bend } from './acts.js'
import { armed } from './cast.js'
import { celebrate } from '../club/moves.js'
import { clamp, smooth } from '../play/padel.js'
export const SIZE = 0.96
const { PI, abs, atan2, cos, exp, hypot, max, min, random, sign, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), near = (a, b, k, dt) => a + (b - a) * (1 - exp(-dt * k)), turnBy = (a, b) => atan2(sin(b - a), cos(b - a))
const AISLE = 5.56, CORNER = 10.95 // from the steps to the court: along the glass outside, then round its corner

export class Member {
  constructor(home, person, i) {
    const { s } = home, cast = s.kit.models[person.cast] ? person.cast : 'bot-mint', b = this.b = s.kit.make(cast)
    Object.assign(this, { home, s, id: person.id, cast, i, at: V(), head: V(), turn: 0, v: 0, legs: [], state: 'off', t: 0, tired: 0, side: 0, seed: i * 0.618 % 1, up: 0, sway: 0, round: 0, rounded: 0, rise: null, shown: '', spot: null, act: null, wants: 'off' }); b.group.scale.setScalar(SIZE); b.group.visible = false; mirrored(b.group); s.scene.add(b.group)
  }
  get person() { return this.home.person(this.id) }
  // what they wear; more: tried on in the shop, only this page sees it
  wear(more = null) { const p = this.person, worn = { ...p.worn, ...more ?? this.trial }, racket = this.state === 'here' || this.state === 'way' && this.then === 'here', key = JSON.stringify(worn) + racket + p.colour; if (key === this.shown) return; this.shown = key; this.s.things.dress(this.b, armed(worn, racket)) }

  // ---- another state: 'here' at the court | 'watch' awake on the steps | 'dream' | 'off' not to be seen. now: at once, with nobody looking
  want(state, now = false) {
    if (state === this.wants && !now) { if (state === 'here' && this.stood !== this.spot && this.state === 'here') this.leave('here'); return } const was = this.wants, { b } = this; this.wants = state
    if (now) { this.end(); this.legs = []; this.v = 0; b.group.visible = state !== 'off'; this.put(state); this.be(state); this.wear(); return }
    if (state === 'off') { this.end(); this.home.flash(this); this.legs = []; b.group.visible = false; return this.be('off') }
    if (was === 'off') { b.group.visible = true; this.put(state); this.be(state); this.wear(); this.home.flash(this); b.hop(1); if (state === 'here') this.start('cheer'); return }
    if (this.state === 'dream') return this.be('wake'); if (state === 'dream' && this.at.y > 0.2) return this.be('sink'); if (state === 'watch' && this.at.y > 0.2) return; this.leave(state)
  }
  put(state) { const p = state === 'here' ? this.spot : this.seat; if (!p) return; this.at.set(p.x, p.y ?? 0, p.z); this.turn = p.turn; this.b.group.position.copy(this.at); this.b.group.rotation.y = p.turn; this.b.was.copy(this.at) }
  be(state) { this.state = state; this.t = 0; this['to_' + state]?.() }
  // off to somewhere else
  leave(then) { this.then = then; this.end(); const to = then === 'here' ? this.spot : this.seat; if (!to) return; this.legs = this.path(to); this.went = hypot(to.x - this.at.x, to.z - this.at.z); this.be('way'); this.wear() }
  path(to) {
    const { at } = this, l = [], add = (x, z, more) => l.push({ x, z, y: 0, ...more }), out = p => abs(p.x) > 5.2 && p.z < 10.3; let from = at
    if (at.y > 0.2) { const x = sign(at.x) * AISLE; add(x, at.z, { high: 0.35 }); from = { x, z: at.z } }
    if (out(from) !== out(to) || sign(from.x) !== sign(to.x) && out(to)) { const o = out(from) ? from : to; add(sign(o.x) * AISLE, CORNER) } if ((to.y ?? 0) > 0.2) { add(sign(to.x) * AISLE, to.z); add(to.x, to.z, { y: to.y, high: 0.42 }) } else add(to.x, to.z); return l
  }

  // ---- once a frame
  update(dt) {
    const { b, at } = this; if (this.state === 'off') return; this.t += dt; this[this.state]?.(dt)
    if (this.rise) { const o = this.rise; o.t += dt; const u = o.t / o.long; this.up = u < 1 ? 4 * o.high * u * (1 - u) : 0; if (u >= 1) { this.rise = null; b.hop(-0.5) } }
    const f = this.airy = near(this.airy ?? 0, this.home.airy(this), 1.4, dt), t = b.time, i = this.i; this.float = f * (0.42 + this.seed * 0.42 + sin(t * 0.8 + i * 2) * 0.12); b.group.position.set(at.x, at.y + this.up + this.float, at.z); b.group.rotation.set(sin(t * 0.61 + i) * 0.2 * f, this.turn + this.sway, sin(t * 0.47 + i * 1.7) * 0.22 * f, 'YXZ'); b.update(dt); if (this.move && !this.move.update(dt)) this.move = null; b.group.updateMatrixWorld(true); if (this.tired > 0.01) bend(this, this.tired * (0.2 + sin(b.time * 1.9 + b.seed) * 0.02), this.tired * this.side)
    this.act?.hands?.(this, this.at_, dt); b.point('feeler', this.head); this.head.y -= 0.35
  }
  // A victory move (club/moves.js) on top of whatever it does. On the steps it stays on its place
  celebrate(id) { if (this.state === 'off') return false; if (this.act) this.end(); this.move?.end(); this.move = celebrate(this.b, id, { room: this.state === 'here' ? 3 : 0 }); return true }
  // a small jump where it stands
  leap(high) { if (!this.rise) this.rise = { t: 0, high, long: 2 * Math.sqrt(2 * high / 9.8) } }

  // ---- asleep: the head sinks, the breath is deep, a small light goes up and down with it
  to_dream() { const { b } = this; b.play('sit', { fade: this.shown ? 0.4 : 0, speed: 0.4 }); b.feel('asleep'); b.lookAt(null); b.lookable = 0; b.breath = 3.4; this.tired = 1; this.wear() }
  dream(dt) { this.tired = near(this.tired, 1, 1.6, dt) }
  // eyes open, up with the arms, and off
  to_wake() { const { b } = this; b.breath = 1; b.feel('surprised'); b.lookable = 1; b.hop(0.5); this.home.woke(this) }
  wake(dt) { const { b, t } = this; this.tired = near(this.tired, 0, 7, dt); b.lookAt(this.home.eye); if (t > 0.5 && b.now === 'surprised') { b.feel('excited'); if (this.wants === 'here') b.play('cheer', { fade: 0.15 }); b.hop(0.8) } if (t > (this.wants === 'here' ? 1.15 : 0.6)) { this.tired = 0; if (this.wants === 'watch') this.be('watch'); else if (this.wants === 'dream') this.be('sink'); else this.leave(this.wants) } }
  // it sits down again and is tired
  to_sink() { const { b } = this; this.end(); b.play('sit', { fade: 0.35 }); b.feel('content'); b.lookAt(null); this.wear() }
  sink(dt) { const { b, t } = this; this.turn = this.turn + turnBy(this.turn, this.seat.turn) * (1 - exp(-dt * 6)); this.tired = near(this.tired, smooth(0.8, 2.4, t), 3, dt); b.lookable = 1 - this.tired; if (t > 2.6) this.be('dream') }

  // ---- on the way
  to_way() { const { b } = this; b.feel('happy'); b.lookable = 1; b.breath = 1; this.tired = 0; b.lookAt(null) }
  way(dt) {
    const { at, b } = this, leg = this.legs[0]; if (!leg) { this.v = 0; const p = this.then === 'here' ? this.spot : this.seat; this.be(this.then === 'dream' ? 'sink' : this.then); if (p) this.home.landed(this); return }
    const dx = leg.x - at.x, dz = leg.z - at.z, far = hypot(dx, dz)
    if (leg.high !== undefined) { // a jump to another height
      if (!leg.from) { leg.from = at.clone(); leg.t = 0; leg.long = 0.36 + leg.high * 0.5; leg.way = atan2(dx, dz); b.hop(-0.8); b.play('airplane', { fade: 0.12 }) } leg.t += dt; const u = clamp((leg.t - 0.1) / leg.long); this.turn += turnBy(this.turn, leg.way) * (1 - exp(-dt * 12)); at.lerpVectors(leg.from, { x: leg.x, y: leg.y, z: leg.z }, u); at.y += 4 * leg.high * u * (1 - u); if (u >= 1) { this.legs.shift(); b.hop(-1.1); this.home.step(this, 1.6); this.v = 1 } return
    }
    const next = this.legs[1], stop = !next || next.high !== undefined, want = min(3.7, stop ? 0.7 + far * 2.2 : 9); this.v += clamp(want - this.v, -11 * dt, 7 * dt); const go = this.v * dt
    if (far <= go + 0.02 || !stop && far < 0.5) { if (stop) { at.x = leg.x; at.z = leg.z } this.legs.shift(); return } at.x += dx / far * go; at.z += dz / far * go; at.y = 0; this.turn += turnBy(this.turn, atan2(dx, dz)) * (1 - exp(-dt * 10))
    const runs = this.v > 1.9; b.play(runs ? 'run' : 'walk', { fade: 0.16, speed: this.v / (runs ? 3.1 : 1.25) }); this.steps = (this.steps ?? 0) + go; if (this.steps > (runs ? 0.95 : 0.62)) { this.steps = 0; this.home.step(this, runs ? 1 : 0.5) }
  }

  // ---- at the court
  here(dt) {
    const p = this.spot; if (!p) return; if (this.move && !this.move.leaving) { this.since = this.t; if (this.person.me && this.s.place.where === 'shop') this.turnTo(p.turn, 9, dt) /* it may have shown its back just now */; return } this.at_ = this.t - (this.since ?? 0); if (this.act && !this.act.run(this, this.at_, dt)) this.end(); if (!this.act) this.start(this.home.next(this))
    const { met } = this, o = met ? this.home.eye : this.act === ACTS.talk ? this.mate?.at : this.act === ACTS.greet ? this.toward : null, most = met ? PI : this.person.me ? this.s.place.where === 'shop' ? 0.2 : 0.75 : 1.2 /* the head does the rest: nobody shows the picture their back */, to = p.turn + (o ? clamp(turnBy(p.turn, atan2(o.x - this.at.x, o.z - this.at.z)), -most, most) : 0); this.turn += this.round - this.rounded; this.rounded = this.round; this.turnTo(to + this.round, 4, dt)
  }
  turnTo(to, k, dt) { this.turn += clamp(turnBy(this.turn, to) * (1 - exp(-dt * k)), -9 * dt, 9 * dt) }
  to_here() { this.since = 0; this.stood = this.spot; this.b.lookable = 1; this.b.breath = 1; this.tired = 0; this.wear() }
  start(name) { this.end(); this.act = ACTS[name] ?? ACTS.look; this.doing = name; this.since = this.t; this.at_ = 0; this.act.begin(this) }
  end() { const { act } = this; this.move?.end(); this.act = null; this.doing = ''; act?.end?.(this); this.home.show(this, false) }
  talks(o) { return o.mate === this && o.doing === 'talk' }
  // the eye stands before them and nobody else: they turn to it
  get met() { const { place } = this.s; return place?.where === 'person' && place.who === this.id }

  // ---- awake on the steps while others play
  to_watch() { const { b } = this; b.play('sit', { fade: 0.3 }); b.feel('happy'); b.lookable = 1; b.breath = 1; this.tired = 0; this.until = 0; this.wear() }
  watch(dt) { const { b, met, seat, at } = this, { eye, focus } = this.home, to = seat.turn + (met ? clamp(turnBy(seat.turn, atan2(eye.x - at.x, eye.z - at.z)), -0.8, 0.8) : 0); this.turn += turnBy(this.turn, to) * (1 - exp(-dt * 6)); b.lookAt(met ? eye : focus); if (this.until && this.t > this.until) { this.until = 0; b.play('sit', { fade: 0.3 }) } }
  // something was good (or not)
  joy(long, face = 'joy') { if (this.state === 'watch') { this.until = this.t + long; this.b.play(random() < 0.6 ? 'cheer' : 'wave', { fade: 0.16, from: random() }); this.b.feel(face, long); this.leap(0.1 + random() * 0.14); this.b.hop(0.7) } else if (this.state === 'here') this.start('cheer'); else if (this.state === 'dream') this.b.hop(0.35) }

  // ---- small things for the scenes
  show(on) { this.home.show(this, on) }
  tick(k) { this.home.tick(this, k) }
  swish() { this.home.swish(this) }
  babble() { this.home.babble(this) }
  // how high over the feet the middle of the face is: every body has it somewhere else
  get eyes() { const g = this.b.face.geometry; if (!g.boundingBox) g.computeBoundingBox(); return 0.33 + (g.boundingBox.min.y + g.boundingBox.max.y) / 2 * SIZE }
  get tall() { return 1.56 * SIZE * (this.state === 'dream' || this.state === 'watch' || this.state === 'sink' ? 0.86 : 1) }
}
export { PI, V, max, near, turnBy }
