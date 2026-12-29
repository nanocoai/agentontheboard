// SPDX-License-Identifier: Apache-2.0
// Home: the side line in front of the own team's stand. My robot stands near the eye; who has the club open is around me on the grass
// and does what people do before a match; who is not here sits in the stand and dreams, the first row first, with a small warm light over
// the head. A club may have hundreds of people: the most active ones have a body here, the others are not shown.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { rules } from '../play/soccer.js'
import { GUEST } from './dress.js'
import { Friend } from './friend.js'
import { facing } from './look.js'
import { Rondo } from './rondo.js'
import { spot } from './walk.js'
const { abs, cos, exp, floor, hypot, max, min, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), R = 17, A = V(), B = V(), C = V(), U = V(), Q = new T.Quaternion()
export const A0 = 0.86
const AISLES = [0.663, 1.047], ENDS = [0.3, 1.27]
// Eye and goal of the look: [metres along the ring from the middle of the stand, height, across]; me: where I stand; up: over which place
// of the ring it is upright; frame: how much the free part of the window shows at least, to the side and up, in tangents; whistle, trophy:
// where they hang when every seat is taken and after a Cup Night, and how large. In a broad window people stand side by side, in an upright one behind each other. It
// is the window that counts: nobody changes places because a card came
export const HOW = { wide: { eye: [0.2, 1.05, 3.1], to: [0.5, 1.7, 11.4], me: [1.4, 7.1], frame: [0.86, 0.577], up: 0.3, whistle: [0.35, 3.75, 9.4, 0.8], trophy: [0.1, 4.0, 10.4, 0.62] }, tall: { eye: [0, 2.35, -0.1], to: [0.1, 0.72, 11.4], me: [0.52, 5.85], frame: [0.305, 0.36], up: 0.2, whistle: [0.05, 3.9, 9.8, 0.78], trophy: [-0.1, 4.1, 10.8, 0.6] } }
// so many bodies at the most, and so many of them on the grass; APART: nobody stands nearer to somebody than this
export const MOST = phone ? 16 : 24, HERE = phone ? 7 : 13, APART = 0.95
// ---- the pitch while nobody plays: the same words as a live game, so that everything that shows a game shows this too
export class Quiet {
  constructor() { this.game = rules.fresh(1); this.game.phase = 'home'; this.game.score = [0, 0]; for (const l of ['balls', 'caps']) for (const o of this.game[l]) o.on = 0; this.game.pup.on = 0; this.spots = Array.from({ length: 17 }, () => ({ x: 0, y: -16.8, z: 0 })); Object.assign(this, { quiet: true, alone: true, state: 'home', left: 0, seats: [], people: [], moods: [], events: [], hands: [{}] }) }
  get seat() { return -1 } at(i) { return this.spots[i] ?? this.spots[0] } update() {} say() {} close() {}
}
export class Home {
  constructor(stage) {
    this.stage = stage; this.live = new Quiet(); this.friends = new Map(); this.balls = Array(5).fill(null); this.time = 0; this.group = new T.Group(); this.group.name = 'home'; this.point = V(); this.idle = 99; this.glad = 0; this.rondo = new Rondo(this); this.view = (dt, out) => this.pose(out); this.seats = []
    // the seats of three rows, each row from its middle outwards (the tram stops before the last ones, tram.js); the second one looks between two heads of the first. a: the angle, k: the row
    for (let k = 0; k < 3; k++) for (let i = 0; i < 40; i++) { const a = A0 + ((i % 2 ? 1 : -1) * floor((i + 1) / 2) * 1.24 + (k % 2) * 0.62) / 16.1; if (a < ENDS[0] || a > ENDS[1] || AISLES.some(x => abs(x - a) * 16.1 < 0.8)) continue; this.seats.push({ a, k }) }
  }
  get S() { return this.stage.teams.mine ? -1 : 1 }
  get me() { return this.friends.get(this.stage.club?.me) ?? this.friends.get(GUEST.id) }
  build(scene) { scene.add(this.group); this.sync(true); return this }
  // ---- who is there. first: the page opens, everybody is where they belong already
  sync(first = false) {
    const { club } = this.stage, own = club?.players ?? [], all = club?.guest && !own.some(p => p.me) ? [GUEST, ...own] : own, here = all.filter(p => p.me || club.here.has(p.id)), away = all.filter(p => !here.includes(p)).sort((a, b) => club.moved(b.id).week.counted - club.moved(a.id).week.counted || (a.id < b.id ? -1 : 1)); here.sort((a, b) => b.me - a.me)
    const near = here.slice(0, HERE), shown = [...near, ...away.slice(0, MOST - near.length)], want = new Set(shown.map(p => p.id)); for (const [id, f] of this.friends) if (!want.has(id)) { f.gone(); this.friends.delete(id) }
    for (const p of shown) { let f = this.friends.get(p.id); const on = near.includes(p); if (!f) { f = new Friend(this, p); this.friends.set(p.id, f); f.settle(on && first || p.me) } f.person = p; f.dress(); if (on !== f.here) on ? f.come() : f.leave() }
    this.kept(); this.places()
  }
  // the next free seat, for somebody who sits down: it is theirs until they stand on the grass. There are more of them than bodies
  seat(f) { if (!f.seat) { const taken = new Set([...this.friends.values()].map(o => o.seat)); f.seat = this.seats.find(s => !taken.has(s)); this.kept() } return f.seat }
  rise(f) { if (f.seat) { f.seat = null; this.kept() } }
  // no fan sits where somebody of the club does
  kept() { this.stage.crowd?.keep([...this.friends.values()].map(f => f.seat).filter(Boolean), this.S) }
  // ---- where everybody stands on the grass: near, all to be seen, nobody in front of anybody. Who has a good place keeps it
  places() {
    const { stage, S, how } = this, pose = this.still(this.posed ??= { at: V(), q: new T.Quaternion(), lens: 60 }), back = Q.copy(pose.q).invert(), [side] = how.frame, me = this.me, chosen = []; this.shape = `${stage.look.shape.toFixed(2)} ${S}`
    // where in the picture somebody would be: how far to the side (a tangent), how far away
    const seen = (a, w) => { spot(a, 0.8, w, A).sub(pose.at).applyQuaternion(back); const far = A.length(), x = A.x / max(0.1, -A.z); return { x, far, on: A.z < -0.5 && abs(x) < side - 0.5 / far, at: [a, w] } }
    if (me) { const was = me.spot; me.spot = [A0 + how.me[0] / R, S * how.me[1]]; chosen.push({ f: me, ...seen(...me.spot) }); if (!was || abs(was[0] - me.spot[0]) * R + abs(was[1] - me.spot[1]) > 0.4) me.moved() }
    const near = chosen[0]?.far ?? 4, all = []; for (let i = -10; i <= 11; i++) for (let j = 0; j < 9; j++) { const v = seen(A0 + (i * 0.55 + (j % 2) * 0.27) / R, S * (6 + j * 0.51)); if (v.on && v.far > near + 0.35 + abs(v.x) * 1.6 && v.far < near + 8.6) all.push(v) } // (what stands at the side looks larger: I am the nearest)
    for (const f of this.friends.values()) {
      if (f === me || !f.here) continue; let best = null, most = -1e9; const open = l => l.filter(q => chosen.every(o => hypot((q.at[0] - o.at[0]) * R, q.at[1] - o.at[1]) > APART)); let left = open(all); if (!left.length) left = open(this.meadow ??= Array.from({ length: 270 }, (_, i) => ({ at: [A0 + (floor(i / 9) - 14.5) / R, S * (6 + (i % 9) * 0.51)], x: 0, far: near + 9 }))) // the picture is full: then beside it
      for (const q of left) { let k = -abs(q.far - near - f.likes) * 0.16 - abs(q.x) * 0.17; for (const o of chosen) { const d = hypot((q.at[0] - o.at[0]) * R, q.at[1] - o.at[1]), wide = 0.36 * (1 / q.far + 1 / o.far) * (o.f === me ? 1.75 : 1.4), x = abs(q.x - o.x); if (d < 1.5) k -= 9; if (x < wide) k -= (o.f === me ? 7 : 3) * (1 - x / wide) } if (f.spot && hypot((q.at[0] - f.spot[0]) * R, q.at[1] - f.spot[1]) < 0.5) k += 0.7; if (k > most) { most = k; best = q } }
      if (best) { chosen.push({ ...best, f }); const was = f.spot; f.spot = best.at; if (!was || hypot((was[0] - f.spot[0]) * R, was[1] - f.spot[1]) > 0.4) f.moved() }
    }
  }
  // ---- the picture of home, between a broad window and an upright one
  get how() { const k = clamp((1.3 - this.stage.look.shape) / 0.75), a = HOW.wide, b = HOW.tall, m = (x, y) => x + (y - x) * k, all = n => a[n].map((v, i) => m(v, b[n][i])); return { eye: all('eye'), to: all('to'), me: all('me'), frame: all('frame'), whistle: all('whistle'), trophy: all('trophy'), up: m(a.up, b.up) } }
  still(out, low = 0) { const { S, how } = this; spot(A0 + how.eye[0] / R, how.eye[1], S * how.eye[2], A); spot(A0 + how.to[0] / R, how.to[1] - 1.3 * low, S * how.to[2], B); const u = A0 + how.up / R; U.set(-sin(u), cos(u), 0); return facing(out, A, B, U, this.stage.look.fit(...how.frame)) }
  // the eye breathes a little, and leans to where the pointer is
  pose(out) { const { look, time } = this.stage; this.still(out, look.low); if (look.calm.matches) return; const { x, y } = this.lean ??= { x: 0, y: 0 }; A.set(1, 0, 0).applyQuaternion(out.q); B.set(0, 1, 0).applyQuaternion(out.q); out.at.addScaledVector(A, x * 0.16 + sin(time * 0.23) * 0.05).addScaledVector(B, y * 0.07 + sin(time * 0.31 + 1) * 0.03) }
  // ---- what goes on
  update(dt, pointer) {
    const { stage } = this, { look, live } = stage, quiet = live.quiet, cam = stage.camera; this.time += dt
    this.glad = max(0, this.glad - dt); if (pointer?.moved) { this.idle = 0; this.point.copy(cam.position).addScaledVector(pointer.dir, 3) } else this.idle += dt
    if (pointer) { const l = this.lean ??= { x: 0, y: 0 }, k = 1 - exp(-dt * 2.2), on = this.idle < 6 ? 1 : 0; l.x += (pointer.x * on - l.x) * k; l.y += (pointer.y * on - l.y) * k }
    if (`${look.shape.toFixed(2)} ${this.S}` !== this.shape && !look.flying) this.places()
    this.rondo.update(dt, quiet); for (const f of this.friends.values()) f.update(dt, quiet); this.live.game.tick++
    // nobody is seen from inside: whoever stands right before the eye is not there for that moment
    if (quiet && stage.place && !look.flying) for (const f of this.friends.values()) if (f.id !== stage.place.who && f.body.c.distanceToSquared(look.at) < 1.3) f.body.show(false)
    // the balls they play with
    if (quiet) this.balls.forEach((b, i) => { const g = this.live.game.balls[i]; g.on = b ? 1 : 0; if (b) { const q = this.live.spots[8 + i]; q.x = b.at.x; q.y = b.at.y; q.z = b.at.z } })
  }
  // somebody plays now: the balls of home are put away
  quietly() { for (const f of this.friends.values()) f.stop(); this.rondo.stop(); this.balls.fill(null) }
  back() { this.idle = 0; this.glad = 2.4 }
  // the eye was somewhere else on the ring and is here again: my own robot forgets the ball, is glad, and looks at it before it looks at anything else
  again() { const { me, rondo } = this; if (rondo.has(me)) rondo.drop(); this.back(); if (me) { me.body.feel('joy', 1.2); me.body.dip.v -= 1.1 } }
  // the eye arrives: my robot looks up at it, is glad and waves; this is me. A moment later the others
  greet() { let i = 0; this.rondo.wait = 4.5; for (const f of this.friends.values()) if (f.here) { const late = f.me ? 0.05 : 1.5 + 0.35 * i++; f.later = { t: late, go: () => { f.wave(null, f.me ? 2.4 : 1.8); if (f.me) { f.body.feel('joy', 1.1); f.body.dip.v -= 1.6 } } } } }
  // a clap or a hello goes from one body to the other
  clap({ person, target }) { const from = this.person(person), to = this.person(target); from?.wave(to?.id, 1.8); if (to) to.later = { t: 0.5, go: () => to.cheer(1.8) } }
  happened(e) { if (/hello|clap|cheer/.test(e.kind)) this.clap({ person: e.actor, target: e.targets?.[0] }) }
  // the middle of the seats one looks at
  get middle() { return spot(A0, 1.6, this.S * 13.4, C) }
  // a ball for somebody. null: all of them are in use
  ball(f) { const i = this.balls.findIndex(b => !b); if (i < 0) return null; const b = this.balls[i] = { i, by: f, at: V(), v: V() }; return b }
  give(b) { if (b && this.balls[b.i] === b) this.balls[b.i] = null }
  // the lamps over those who dream, and what the grass has to know: where the bodies are
  lights(l) { for (const f of this.friends.values()) f.light(l) }
  *bodies() { for (const f of this.friends.values()) if (f.body.frame.visible) yield f.body }
  person(id) { return this.friends.get(id) ?? null }
}
