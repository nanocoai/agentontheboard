// SPDX-License-Identifier: Apache-2.0
// Who is at the club tonight: four players with rackets, and the crowd on the steps. The match (rules.js) says where everybody
// is and when a racket meets the ball; here bodies follow: feet that keep pace with the ground, a wind-up before each
// stroke, eyes on the ball, joy and sorrow.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { mirrored } from '../engine/built.js'
import { REACH, clamp, mix, smooth } from '../play/padel.js'
import { CROWD } from './build.js'
import { Crowd } from './crowd.js'
import { Bands } from './bands.js'
import { paler, shod } from './colours.js'
export const TALL = 1.4 // the players are 1.2 high in their file
// what somebody wears, with their racket in the hand or without it: everybody has one, also who never bought one
export const armed = (worn, on = true) => ({ ...worn, racket: on ? worn?.racket ?? 'rk-basic' : null })
const { PI, abs, hypot, sin, cos, atan2, exp, max, min } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), near = (a, b, k, dt) => a + (b - a) * (1 - exp(-dt * k)), turnBy = (a, b) => atan2(sin(b - a), cos(b - a))
const MEET = { forehand: 0.345, backhand: 0.27, volley: 0.19, smash: 0.43, serve: 0.345 } // seconds into the move
const BOTS = ['bot-mint', 'bot-gold', 'bot-violet', 'bot-coral', 'bot-sky', 'bot-blue']
export const NAMES = [...BOTS, 'player-bot']

// An arm of two bones that reaches for a place in the world. out: where the elbow points; much: 0 to 1, how much of it; long: how far
// the arm may stretch, as in a drawing.
const A = V(), B = V(), C = V(), D = V(), E = V(), qa = new T.Quaternion(), qb = new T.Quaternion()
const swing = (bone, from, to, much) => { qa.setFromUnitVectors(from.normalize(), to.normalize()); bone.parent.getWorldQuaternion(qb); const q = qb.clone().invert().multiply(qa).multiply(qb).multiply(bone.quaternion); bone.quaternion.slerp(q, much); bone.updateWorldMatrix(false, true) }
export function reach(shoulder, elbow, hand, to, out, much = 1, long = 1) {
  for (const j of [elbow, hand]) { j.rest0 ??= j.position.clone(); j.position.copy(j.rest0) } shoulder.updateWorldMatrix(true, true); const at = o => V().setFromMatrixPosition(o.matrixWorld); A.copy(at(shoulder)); let a = A.distanceTo(at(elbow)), b = at(elbow).distanceTo(at(hand)); D.copy(to).sub(A); const want = D.length(), k = clamp(want / (a + b) * 1.002, 1, long); if (k > 1.001) { for (const j of [elbow, hand]) j.position.multiplyScalar(k); shoulder.updateWorldMatrix(false, true); a *= k; b *= k }
  const far = clamp(want, abs(a - b) + 1e-3, (a + b) * 0.9995); D.normalize(); const u = (a * a - b * b + far * far) / (2 * far), h = Math.sqrt(max(0, a * a - u * u)); E.copy(out).addScaledVector(D, -out.dot(D)).normalize(); B.copy(A).addScaledVector(D, u).addScaledVector(E, h); C.copy(A).addScaledVector(D, far)
  swing(shoulder, at(elbow).sub(A), B.clone().sub(A), much); const e = at(elbow); swing(elbow, at(hand).sub(e), C.clone().sub(e), much)
}
// The player was made for grass: on glass its shoes have no studs. They go up into the sole.
const flat = ({ g }) => { const p = g.attributes.position, c = g.attributes.tint, is = (v, w) => Math.abs(v - w / 255) < 0.004; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.005 && is(c.getX(i), 217) && is(c.getY(i), 217) && is(c.getZ(i), 212)) p.setY(i, 0.004) }
// who sits on the steps and stands on the deck, and last the judge on the high chair
export function guests() {
  const seats = CROWD.filter((_, i) => !phone || i % 2 === 0 || i > 31), all = seats.map(([x, y, z, turn, sits], i) => ({ id: BOTS[(i * 5 + (i / 6 | 0)) % BOTS.length], size: sits ? 0.94 : 0.9 + (i * 0.618 % 1) * 0.08, x, y, z, turn, sits })); all.push({ id: 'bot-gold', size: 0.94, x: -6.05, y: 1.38, z: 0, turn: PI / 2, sits: true, judge: true }); return all
}
export class Cast {
  constructor(kit) { this.kit = kit; this.head = V(); this.ballAt = V(); this.wave = 0; this.joy = 0 }
  async build(scene, renderer) {
    const { kit } = this, plain = kit.models['player-bot']; flat(plain); this.players = [0, 1, 2, 3].map(i => { const b = kit.make('player-bot', { dress: {} }); b.plain = plain; b.racket = b.bone.cards; b.group.scale.setScalar(TALL); scene.add(b.group); return Object.assign(b, { i, pace: 0, lean: 0, look: V(), change: null }) }); this.bands = await new Bands(kit.light).build(renderer, this.players); for (const b of this.players) mirrored(b.group)
    this.crowd = await new Crowd(kit, kit.light).build(guests()); this.fans = this.crowd.list.filter(g => !g.judge); this.judge = this.crowd.list.at(-1); for (const g of this.crowd.list) { g.seat = { x: g.x, y: g.y, z: g.z, turn: g.turn }; this.calm(g, 0.01) } scene.add(this.crowd.group)
    this.soles(); return this
  }
  // Somebody else stands in this body from now on: a person of the club in their own suit with what they wear, or (null) a robot that
  // fills the place. grace: light runs up the body, and when it has passed there is somebody else.
  suit(i, person, team, grace = false) {
    const b = this.players[i], { things } = this.kit, make = () => { const suit = person ? things.suit(person, team) : paler(team, i), was = b.mesh.geometry.attributes.tint; was.array.set(shod(this.kit.dressed(b.plain, suit.dress).attributes.tint.array, b.plain.g.attributes.position, team.colour)); was.needsUpdate = true; b.wears = [person?.worn, { suit, team: person ? team : null }]; this.arm(i, true); this.bands.colour(i, team, !person?.worn?.hat, person?.me) }
    b.change?.make(); b.change = null; if (grace) b.change = { t: 0, make, hue: team.lit }; else make()
  }
  // with the racket in the hand, or without it
  arm(i, racket) { const b = this.players[i]; if (b.wears) this.kit.things.dress(b, armed(b.wears[0], racket), b.wears[1]) }
  // the light that runs up
  changing(b, dt) {
    const c = b.change; if (!c) return; const was = c.t, p = b.group.position; c.t += dt; const { sparks, court } = this.stagehand, y = clamp(c.t / 0.55) * 2.1; if (!was) { court.pulse(p.x, p.z, 1.1, c.hue); this.stagehand.song.wisp?.(b.i ?? 0) }
    for (let k = 0; k < (phone ? 1 : 3); k++) { const a = Math.random() * 6.283; sparks.burst(V(p.x + cos(a) * 0.5, p.y + y, p.z + sin(a) * 0.5), V(-sin(a), 0.5, cos(a)), 2, 1.6, c.hue, 0.012) } if (was < 0.3 && c.t >= 0.3) { sparks.flash(V(p.x, p.y + 0.9, p.z), 1.7, c.hue, 0.3); c.make(); b.hop(0.8) } if (c.t > 0.6) b.change = null
  }
  // Where each sole is on its leg: straight under the knee when the robot stands as it was made.
  soles() { for (const b of this.players) { const { bones, boneInverses } = b.mesh.skeleton; b.soles = ['kneeL', 'kneeR'].map(k => { const i = bones.indexOf(b.bone[k]), M = boneInverses[i], at = V().setFromMatrixPosition(M.clone().invert()); return { bone: b.bone[k], local: V(at.x, 0, at.z + 0.035).applyMatrix4(M), at: V() } }); b.lift = 0 } }
  // sitting, standing, a word with the neighbour
  calm(g, fade = 0.35) { const c = this.crowd, i = g.i; c.play(g, g.sits ? 'sit' : i % 3 ? 'idle' : 'talk', { fade }); c.feel(g, ['happy', 'content', 'excited', 'wonder', 'happy'][i % 5]); g.until = 0; g.glad = 0 }
  // Do the places in rules.js still fit the moves? How far each racket is away from where the rules think it is (metres).
  measure() {
    const far = {}, b = this.players[0], was = b.group.position.clone(), turn = b.group.rotation.y, lookable = b.lookable; b.lookable = 0; b.aim = null; b.place(0, 0, 0)
    for (const kind of ['forehand', 'backhand', 'volley', 'smash']) { b.play(kind, { fade: 0, from: MEET[kind] / b.moves[kind].long, speed: 0, again: true }); for (let i = 0; i < 40; i++) b.update(1 / 60); b.group.updateMatrixWorld(true); const p = b.racket.localToWorld(V(0, 0.27, 0)); far[kind] = hypot(p.x - REACH[kind].at[0], p.y - REACH[kind].at[1], p.z - REACH[kind].at[2]) }
    b.lookable = lookable; b.play('padel_ready', { fade: 0 }); b.group.position.copy(was); b.group.rotation.y = turn; return far
  }
  // ---- faces: what just happened stays for a while, then the eyes are on the game again
  face(i, name, long) { const b = this.players[i]; if (b.shows !== name) b.feel(b.shows = name); b.moodFor = long }
  faces(b, p, m, dt) { if (b.moodFor > 0) { b.moodFor -= dt; b.shows = ''; return } const want = b.mien ?? (p.armed > 0 || p.stroke && !p.stroke.done || m.state === 'serve' ? 'focus' : p.y > 0.5 ? 'wonder' : m.wild && m.wildFor > 0 ? 'excited' : 'happy'); if (b.shows !== want) b.feel(b.shows = want) }
  // a point is over: who won it, and was it a good one
  enjoy(m, side, long, more) { const pick = l => l[Math.floor(Math.random() * l.length)]; m.players.forEach((p, i) => { if (p.out >= 0) return; const b = this.players[i], won = p.team === side; if (more) return this.face(i, won ? 'joy' : 'oops', 1.2); b.party = won ? pick(long ? ['dance', 'cheer', 'dance'] : ['cheer', 'wave', 'cheer', 'dance']) : long ? pick(['idle', 'wave']) : pick(['complain', 'idle']); b.mien = won ? pick(['joy', 'excited', 'proud', 'love']) : pick(long ? ['wonder', 'wink'] : ['oops', 'shy', 'thinking']); b.moodFor = 0 }) }
  // ---- one player
  body(b, p, m, dt) {
    if (this.stage) return this.stage(b, p, dt)
    if (p.out >= 0 && this.fly) return this.fly(b, p, dt); if (b.flies) { b.flies = null; b.group.visible = true; b.stroke = null; b.play('padel_ready', { fade: 0.15 }) }
    const s = p.stroke, still = p.turn ?? (p.team > 0 ? PI : 0), v = hypot(p.vx, p.vz), clip = b.clips.at(-1); let turn = still
    if (s) {
      const kind = s.kind === 'serve' ? 'forehand' : s.kind, t1 = MEET[s.kind], T1 = s.at - s.begin, t = m.time - s.begin
      if (b.stroke !== s) { b.stroke = s; b.wound = 0; b.play(kind, { fade: min(0.12, T1 * 0.5), loop: false, speed: 0, again: true, then: 'padel_ready' }); b.swing = b.clips.at(-1) }
      // the wind-up comes quickly and waits, then the racket goes through; behind the ball it runs out freely
      const c = b.swing, u = clamp(t / T1), back = t1 * 0.4, go = u < 0.55 ? back * sin(u / 0.55 * PI / 2) : mix(back, t1, ((u - 0.55) / 0.45) ** 1.25); c.t = t < T1 ? go : min(c.m.long, t1 + (t - T1) * (s.kind === 'smash' ? 0.8 : 0.95)); b.after = c.t
    } else if (p.armed > 0 || b.wound) {
      const kind = 'forehand', t1 = MEET.forehand; if (!b.wound) { b.wound = m.time; b.play(kind, { fade: 0.09, loop: false, speed: 0, again: true, then: 'padel_ready' }); b.swing = b.clips.at(-1) } const c = b.swing, t = m.time - b.wound
      if (p.armed > 0) c.t = t1 * 0.42 * (1 - exp(-t * 16)); else { c.t += dt; if (c.t > c.m.long * 0.8) { b.wound = 0; b.play('padel_ready', { fade: 0.2 }) } }
    } else {
      b.stroke = null; let to = 'padel_ready', speed = 1
      if (m.state === 'point' && m.since > 0.35 && b.party && v < 0.7) to = b.party
      else if (p.y > 0.02) to = 'padel_ready'
      else if (v > 0.5) { // sideways and back: the hips turn, the eyes stay on the ball
        const way = atan2(p.vx, p.vz), off = turnBy(still, way), behind = abs(off) > 1.95; turn = still + (behind ? turnBy(still, way + PI) * 0.6 : off * 0.82) * smooth(0.4, 1.8, v); to = v > 3.6 && !behind ? 'padel_sprint' : 'padel_jog'; speed = (to === 'padel_sprint' ? v / 5.4 : v / 3.1) * (behind ? -1 : 1) }
      if (v < 0.5 && clip === b.swing && clip.t < clip.m.long * 0.78) clip.t += dt * 0.95; else if (b.doing !== to) b.play(to, { fade: to === 'padel_ready' ? 0.2 : 0.12, speed }); else if (b.doing === to) b.clips.at(-1).speed = speed
    }
    b.group.position.set(p.x, p.y, p.z); b.yaw = (b.yaw ?? still); b.yaw += turnBy(b.yaw, turn) * (1 - exp(-dt * (s ? 20 : 11))); b.group.rotation.y = b.yaw
    // the body leans into its run and into a stop
    const ax = clamp((p.vx - (b.vx ?? 0)) / max(dt, 1e-3) * 0.006, -0.2, 0.2), az = clamp((p.vz - (b.vz ?? 0)) / max(dt, 1e-3) * 0.006, -0.2, 0.2); if (dt > 0) { b.vx = p.vx; b.vz = p.vz } b.lx = near(b.lx ?? 0, ax + p.vx * 0.012, 8, dt); b.lz = near(b.lz ?? 0, az + p.vz * 0.012, 8, dt); const c = cos(b.yaw), q = sin(b.yaw), lx = b.lx - (this.slope ?? 0); b.group.rotation.x = b.lz * c + lx * q; b.group.rotation.z = -(lx * c - b.lz * q); b.group.rotation.order = 'YXZ'
    // somebody who comes out of the sea shakes off the water
    if (b.wet > 0) { b.wet -= dt; b.group.rotation.y += sin(b.wet * 46) * 0.32 * min(1, b.wet * 2) }
    b.look.copy(this.balls?.[p.ball] ?? this.ballAt); b.lookAt(b.look); this.faces(b, p, m, dt); b.update(dt)
    // whoever stands, stands on the glass: the lower sole touches it
    b.group.updateMatrixWorld(true); let low = 9; for (const q of b.soles) { q.at.copy(q.local).applyMatrix4(q.bone.matrixWorld); low = min(low, q.at.y) } const on = p.y < 0.02 && v < 1.2; b.lift = near(b.lift, on ? low - p.y : 0, on ? 16 : 8, dt); if (abs(b.lift) > 1e-4) { b.group.position.y -= b.lift; b.group.updateMatrixWorld(true); for (const q of b.soles) q.at.y -= b.lift }
    this.hands?.(b, p) // two who clap (scenes.js)
  }
  // the four players. drawn: where the ball is seen
  play(dt, m, drawn) { this.ballAt.copy(drawn); m.players.forEach((p, i) => { this.body(this.players[i], p, m, dt); this.changing(this.players[i], dt) }); this.bands.update(dt) }
  // nobody plays: they are not there
  show(on) { for (const b of this.players) { b.group.visible = on; b.flies = null; b.stroke = null; b.wound = 0; b.party = b.mien = null; b.yaw = undefined; b.moodFor = 0; b.shows = ''; if (on) b.play('padel_ready', { fade: 0 }) } }
  // everybody on the steps. at: where they look
  crowds(dt, at) {
    this.joy = max(0, this.joy - dt * 0.35); const c = this.crowd, k = 1 - exp(-dt * 5); c.eyes.value.lerp(this.watch ?? at, k); c.float.value = this.float ?? 0; c.slope.value = this.slope ?? 0; c.stir.value = near(c.stir.value, this.joy, 3, dt); c.update(dt)
    for (const g of this.fans) { if (g.until && c.now > g.until) this.calm(g); else if (g.moodUntil && c.now > g.moodUntil) { g.moodUntil = 0; c.feel(g, ['happy', 'content', 'excited'][g.i % 3]) } if (g.until && g.glad > 0.5 && c.now > g.next) this.leap(g) }
  }
  // the crowd answers: how strongly (0 to 1), and how long. After a long rally the jump runs along the steps like a wave.
  cheer(strong, long = 1.6, wave = false) {
    this.stagehand?.home?.cheer(strong, long); const c = this.crowd; this.joy = min(1, this.joy + strong); for (const g of this.fans) if (Math.random() < strong) { const up = strong > 0.55, r = Math.random; c.play(g, up ? (g.seed < 0.3 && c.can(g, 'dance') ? 'dance' : 'cheer') : g.seed < 0.5 ? 'wave' : 'cheer', { fade: 0.14 + r() * 0.16, speed: 0.9 + r() * 0.25, from: r() }); c.feel(g, ['joy', 'excited', 'love', 'sing'][Math.floor(r() * 4)]); g.until = c.now + long * (0.7 + r() * 0.6); g.glad = up ? strong : 0; g.moodUntil = 0; if (wave) { c.jump(g, 0.15 + (g.z + 12) * 0.045, 0.52, 0.42); g.next = c.now + 2.2 } else if (up) this.leap(g, r() * 0.25) }
  }
  leap(g, wait = 0) { const r = Math.random(), long = 0.36 + r * 0.14; this.crowd.jump(g, 0.13 + wait, long, 0.11 + r * 0.2); g.next = this.crowd.now + 0.13 + wait + long + 0.05 + Math.random() * 0.5 }
  gasp() { const c = this.crowd; for (const g of this.fans) if (Math.random() < 0.6) { c.feel(g, Math.random() < 0.5 ? 'surprised' : 'wonder'); g.moodUntil = c.now + 0.8 + Math.random() * 0.5 } }
}
