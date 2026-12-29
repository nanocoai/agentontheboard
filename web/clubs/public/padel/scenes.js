// SPDX-License-Identifier: Apache-2.0
// What the four of the club's match do when no ball is in play. They come in: robots of the club stand at the net, light runs up one after
// the other, and there stand Ben, Cleo … Whoever wins a point claps hands. When the ends change they pass each other behind the post of
// the net. At the end the two winners show their own moves, and then they hold up the cup in the first sun. Every scene is told by its
// seconds alone (u), so one can come into the middle of it. The cameras for it are in tv.js.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { celebrate } from '../club/moves.js'
import { DECK } from './build.js'
import { reach } from './cast.js'
import { clamp, mix, smooth } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { PI, atan2, hypot, sin } = Math, bell = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t))
const ROW = [1, 0, 2, 3], LIGHT = [0.98, 0.21] // who stands where in the row, from the left; the first one gets the light after so many seconds, the next ones follow
const HELLO = ['wave', 'cheer', 'dance', 'cheer'], OWN = ['cheer', 'robot', 'heart', 'cheer', 'bow'] // for whoever has no move from the shop
const PASS = [0.6, 0.3, 3.7], LANE = [6.36, 5.72] // changing ends: when the first two meet, how much later the others, how fast they run; the way of each side past the post
const CLAP = 0.2, APART = 0.88, NEAR = 0.15, HIGH = 1.0, OPEN = 0.42 // seconds from meeting each other to the clap; so far from each other they stay (their heads are large, their arms short); the hands meet so far on our side of the line between them, and so high; how far they turn to us with it
export const FIRST = 0.95 // so long one sees the whole club before the row
const LOOK = { row: V(0, 1.1, 1.4), ends: V(5.6, 1, 0), glory: V(0, 1.1, 2.3) } // where everybody on the steps looks

export class Scenes {
  constructor(s, watch) { Object.assign(this, { s, watch, name: '', u: 0, moves: [], met: 0, p: V(), q: V() }); this.did = [] }
  // name: 'row' 'ends' 'glory' 'cup', or '' for a rally. u: how many seconds of it are over. won: 1 when our side has won the match
  set(name, u, won) { if (name !== this.name) { this.stop(); this.name = name; this.won = won; this.did = []; const { cast } = this.s; cast.stage = name && name !== 'cup' ? (b, p, dt) => this[name](b, p, dt) : null; cast.watch = LOOK[name] ?? null; this['to_' + name]?.(u) } this.s.cast.hands = name ? null : this.clapping ??= (b, p) => this.after(b, p); this.u = u } // (every clip begins with stop(): so this is said each time)
  stop() {
    const { s, name, watch } = this, { cast } = s; for (const b of cast.players) b.props?.off(); this.moves = []; this.met = 0; cast.stage = cast.hands = cast.watch = null; if (name === 'cup') { s.story.leavePodium(); if (this.morning) { this.morning = false; s.story.mask = 1; s.veil(1, 'dawn'); s.story.reset() } }
    if (name === 'row' && ![0, 1, 2, 3].every(i => this.did[i])) watch.flip = null; if (name === 'glory' || name === 'cup') for (const b of cast.players) { cast.arm(b.i, true); b.group.rotation.z = 0 } if (name) for (const b of cast.players) { b.stroke = null; b.wound = 0; b.yaw = undefined; b.shows = ''; b.moodFor = 0; b.play('padel_ready', { fade: 0 }) } this.name = ''
  }
  // once a frame, before the bodies are drawn
  update(real, dt) {
    const { s, name, u } = this, m = s.match; if (name === 'cup') { s.story.u = u - dt; s.story.honour(real, dt); return }
    // a point is over: do the two who have won it stand together?
    const [a, b] = m.players.filter(p => p.team === m.won); for (const p of m.players) p.turn = undefined; if (name || m.state !== 'point' || !a || hypot(a.x - b.x, a.z - b.z) > 1.2 && !this.met) { if (m.state !== 'point') this.met = 0; return }
    const was = this.met; this.met += dt; if (this.met < CLAP + 0.3) { const way = atan2(b.x - a.x, b.z - a.z), { position: eye } = s.view.camera, side = sin(atan2(eye.x - a.x, eye.z - a.z) - way) > 0 ? OPEN : -OPEN; a.turn = way + side; b.turn = way + PI - side } else a.turn = b.turn = 0 // (then they look at us)
    if (was < CLAP && this.met >= CLAP) { const q = this.between(a, b); this.clapped(q.x, q.y, q.z) }
  }
  // where their hands meet: between the two, on the side from which we look, or a head would hide it
  between(a, b) { const { position: eye } = this.s.view.camera, x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, d = hypot(eye.x - x, eye.z - z) || 1; return this.q.set(x + (eye.x - x) / d * NEAR, HIGH, z + (eye.z - z) / d * NEAR) }
  clapped(x, y, z) { const { s } = this; s.sparks.flash(this.q.set(x, y, z), 0.42, [1.2, 1, 0.7], 0.16); s.sparks.burst(this.q, V(0, 1, 0), phone ? 3 : 7, 2.2, [1, 0.8, 0.45], 0.012); s.song.say('clap') }
  // after a body has moved: the free hand of whoever has won goes up to that of the partner
  after(b, p) {
    const { met } = this, m = this.s.match; if (!met || p.team !== m.won) return; const o = m.players[p.i ^ 1], far = hypot(o.x - p.x, o.z - p.z); if (far < APART && far > 0.01) { const k = (APART - far) / 2 / far * smooth(0, 0.16, met); b.group.position.x -= (o.x - p.x) * k; b.group.position.z -= (o.z - p.z) * k; this.soles(b) } if (met > CLAP + 0.4) return; this.hand(b, p, o, bell(met, 0, CLAP * 0.8, CLAP + 0.1, CLAP + 0.38), 1 - smooth(CLAP - 0.09, CLAP, met))
  }
  // the free hand of b reaches for the middle between two people. k: how far, away: how much it still holds back
  hand(b, p, o, k, away) { if (k < 0.01) return; const d = hypot(o.x - p.x, o.z - p.z) || 1, q = this.between(p, o); q.set(q.x - (o.x - p.x) / d * 0.24 * away, q.y - 0.1 * away, q.z - (o.z - p.z) / d * 0.24 * away); reach(b.bone.armS, b.bone.armE, b.bone.hand, this.q, this.p.set(0, -1, 0), k, 1.25) }

  // one of the four stands here. Then come the arms, then the floor
  put(b, p, x, y, z, turn, dt, look) { const g = b.group; b.yaw = turn; g.position.set(x, y, z); g.rotation.set(0, turn, 0, 'YXZ'); b.lookAt(look); b.update(dt); Object.assign(p, { x, y: y > 0.01 ? y : 0, z, vx: 0, vz: 0 }); this.soles(b) }
  soles(b) { b.group.updateMatrixWorld(true); for (const q of b.soles) q.at.copy(q.local).applyMatrix4(q.bone.matrixWorld) }
  once(k, f) { if (!this.did[k]) { this.did[k] = 1; f() } }

  // ==== they come in
  to_row(u) { const { s, watch } = this, { cast } = s, early = u < LIGHT[0]; watch.flip = null; watch.dress(0, !early); for (const b of cast.players) { if (early) cast.suit(b.i, null, s.sides[b.i < 2 ? 1 : -1]); else this.did[b.i] = 1; b.play('idle', { fade: 0, from: b.i * 0.27 }); b.feel(b.shows = 'content'); b.moodFor = 9; b.stroke = null } }
  row(b, p, dt) {
    const { s, u } = this, k = ROW.indexOf(b.i), at = LIGHT[0] + k * LIGHT[1], eye = s.view.camera.position; if (u > at) this.once(b.i, () => { const { person, team } = this.watch.who(b.i); s.cast.suit(b.i, person, team, true) }); if (u > at + 0.34) this.once(4 + b.i, () => { b.play(HELLO[k], { fade: 0.16 }); b.feel(b.shows = ['excited', 'joy', 'happy', 'proud'][k]) })
    const x = (k - 1.5) * 1.24 + (k < 2 ? -0.1 : 0.1); this.put(b, p, x, 0, 1.45, clamp((eye.x - x) * 0.16, -0.3, 0.3), dt, eye)
  }

  // ==== they change ends: out through one door at the net, round the post and in through the other, and a clap of hands on the way
  to_ends() { for (const b of this.s.cast.players) { b.play('padel_jog', { fade: 0, speed: PASS[2] / 3.1, from: b.i * 0.3 }); b.feel(b.shows = b.i % 2 ? 'happy' : 'excited'); b.moodFor = 9; b.stroke = null } this.s.cast.cheer(0.45, 1.6) }
  ends(b, p, dt) {
    const { u } = this, near = p.team > 0, d = near ? -1 : 1, late = (b.i % 2) * PASS[1], at = PASS[0] + late, lane = LANE[near ? 0 : 1], way = t => { const z = d * (t - at) * PASS[2], x = mix(lane, 3.6, smooth(0.22, 1.2, Math.abs(z))); return [x, x > 5.1 ? DECK : 0, z] }, [x, y, z] = way(u), [x1, , z1] = way(u + 0.03), o = this.s.cast.players[b.i ^ 2], turn = atan2(x1 - x, z1 - z)
    this.put(b, p, x, y, z, turn, dt, o.look0 ??= V()); (b.look0 ??= V()).set(x, 1.3, z); const off = u - at; if (Math.abs(off) < 0.24) { this.q.set((LANE[0] + LANE[1]) / 2, 1.34, z * 0.35); reach(b.bone.armS, b.bone.armE, b.bone.hand, this.q, this.p.set(0, -1, 0), bell(off, -0.24, -0.05, 0.04, 0.22), 1.3); this.soles(b) } if (off > 0 && near) this.once(b.i, () => this.clapped((LANE[0] + LANE[1]) / 2, 1.34, 0))
  }

  // ==== the winners: each shows the own move, the other two clap for them
  to_glory(u) {
    const { s, watch, won } = this, { cast, song } = s; song.glory?.(); cast.cheer(1, 4.5, true); s.story.wave(2.4); s.story.pulse = 1
    for (const b of cast.players) { const win = b.i < 2 === won > 0, { person } = watch.who(b.i), own = person?.worn?.celebration; b.stroke = null; b.play('idle', { fade: 0, from: b.i * 0.31 }); b.feel(b.shows = win ? 'joy' : 'happy'); b.moodFor = 9; if (win) { cast.arm(b.i, false); b.group.position.set(this.spot(b.i), 0, 2.3); b.group.rotation.set(0, 0, 0); b.own = own ?? OWN[(watch.clips.seed >>> b.i) % OWN.length] } } this.next = [0.12, 0.3, 0.12, 0.3]
  }
  spot(i) { const right = i % 2 === 0 === i < 2, win = i < 2 === this.won > 0; return (right ? 1 : -1) * (win ? 0.78 : 3.1) }
  glory(b, p, dt) {
    const { u, s } = this, win = b.i < 2 === this.won > 0, x = this.spot(b.i), eye = s.view.camera.position
    if (win) {
      this.put(b, p, x, 0, 2.3, -x * 0.12, dt, eye); let m = this.moves[b.i]; if (u > this.next[b.i]) { this.next[b.i] = 1e9; m = this.moves[b.i] = celebrate(b, this.did[b.i] ? 'cheer' : b.own, { room: 2.2 }); this.did[b.i] = 1 }
      if (m && !m.update(dt)) { this.moves[b.i] = null; this.next[b.i] = u + 0.15 } this.soles(b)
    } else { this.put(b, p, x, 0, 1.0, -x * 0.3, dt, s.cast.players[this.won > 0 ? 0 : 2].look0 ??= V(0, 1.2, 2.3)); this.applaud(b, u) }
    for (const [k, at] of [[9, 0.05], [10, 1.2], [11, 2.4]]) if (u > at) this.once(k, () => this.paper())
  }
  paper() { const { s } = this, { paper } = s.sides[this.won > 0 ? 1 : -1]; for (const a of [-1, 1]) s.paper.throw(a * 2.6, 0.3, 2.6, phone ? 14 : 46, [-a * 1.5, 8.6, 0.7], paper) }
  // both hands meet in front of the body, again and again
  applaud(b, u) { const w = Math.abs(sin(u * 8.2 + b.i)) ** 0.7 * 0.15 + 0.1, S = b.group, at = (x, y, z) => S.localToWorld(V(x, y, z).multiplyScalar(1 / S.scale.x)); for (const [arm, s] of [[[b.bone.armS, b.bone.armE, b.bone.hand], 1], [[b.bone.cardS, b.bone.cardE, b.bone.cards], -1]]) reach(...arm, at(s * w, 0.69, 0.33), at(s, -0.7, -0.1).sub(S.position), 1, 1.12); this.soles(b) }

  // ==== the cup. In the sea the first sun comes for it; far out the lamps of the club have to do
  to_cup(u) { const { s } = this, { story } = s; this.morning = !s.away; if (this.morning) story.toSea(); story.told = {}; story.ceremony(this.won > 0, { says: '', sun: this.morning }); story.u = u }
}
