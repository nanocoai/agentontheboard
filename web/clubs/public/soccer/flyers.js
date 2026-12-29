// SPDX-License-Identifier: Apache-2.0
// The people of the club on a Cup Night: the grass lets go of them, they rise and wonder, fly up to the cup and dance round it in the
// air, my own robot catches the coins of the gift, and when the ring turns again they all fall softly back to where they stood.
import * as T from 'three/webgpu'
import { HIP } from '../play/soccer.js'
import { ALONG, BACK, COINS, FREE, GOLD, UP, angle, at, mix, soft } from './cupspace.js'
import { spot } from './walk.js'
const { PI, abs, cos, exp, max, min, sin, sqrt } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), A = V(), B = V(), C = V(), FALL = 5.2, DANCES = ['cheer', 'dance', 'highfive', 'wave', 'airplane', 'cheer']
export class Flyers {
  constructor(stage, cup) { this.stage = stage; this.cup = cup; this.list = [] }
  get me() { const f = this.stage.home.me, o = f?.fly; return o ? { c: o.c, o, f } : null }
  // who stands on the grass when the ring stops
  begin() {
    const { home } = this.stage; this.list = [...home.friends.values()].filter(f => f.here && f.spot); let i = 0; const n = max(1, this.list.filter(f => !f.me).length)
    for (const f of this.list) { f.stop(); f.drop(); f.walk.halt(); const c = V().copy(f.walk.c); f.fly = { me: !!f.me, i: f.me ? -1 : i++, n, seed: f.seed, home: spot(f.spot[0], HIP, f.spot[1], V()), from: c, c: V().copy(c), u: V().copy(UP), f: V(0, 0, -home.S), late: f.me ? 0.1 : 0.15 + 0.5 * ((f.seed * 7.3) % 1), flip: 0 }; f.walk.air = f.fly; f.do('float') }
  }
  end() { for (const f of this.list) { if (f.state === 'float') { f.walk.air = null; f.walk.put(f.spot[0], 0, f.spot[1]); f.do('stand'); f.next = 2 + f.seed * 0.4 } f.fly = null; f.drop() } this.list = [] }
  // where somebody is who dances round the cup. The one before the eye goes over or under it, so that nobody hides the cup or me
  ring(o, t, out) {
    const { S } = this.stage.home, thin = this.cup.eye.thin, q = angle(t); if (o.me) { const near = soft(16.8, 19.6, t), p = q + mix(mix(0.6, 0.52, near), 0.1, thin), r = mix(3.1, 3.0, near); return at(r * sin(p), mix(-0.55, -2.55, thin) + 0.12 * sin(t * 1.1), -r * cos(p), S, out) }
    const p = (o.i + 0.5) / o.n * PI * 2 + t * 0.13 + o.seed * 0.2, r = 3.5 + 0.7 * sin(o.seed * 5), front = soft(0.1, 0.9, cos(p - q)), way = o.i % 2 ? 1 : -1; return at(r * sin(p), way * (0.5 + 0.8 * abs(sin(o.seed * 3))) + 0.2 * sin(t * 0.9 + o.seed) + way * 3.5 * front, -r * cos(p), S, out)
  }
  // up: slowly off the grass, then away to the cup; back: down, faster and faster, and a little jump at the end
  where(o, t, out) {
    const s = max(0, t - FREE - o.late), high = 2.5 * (1 - exp(-0.13 * s * s)); out.copy(o.from).addScaledVector(UP, high).addScaledVector(ALONG, 0.16 * sin(s * 0.8 + o.seed) * clamp(s)); const t0 = o.me ? 6 : 5.2 + o.late * 2, k = soft(t0, t0 + 5, t); if (k > 0) { this.ring(o, t, B); out.lerp(B, k); out.addScaledVector(ALONG, sin(k * PI) * (o.me ? 1.2 : (o.i % 2 ? 2.4 : -2.4))) }
    return out
  }
  down(o, t, out) { const s = t - BACK - o.late * 0.6; if (s <= 0) return this.where(o, t, out); o.at ??= this.where(o, t, V()); const D = max(2, abs(C.copy(o.home).sub(o.at).dot(UP))), T1 = sqrt(2 * D / FALL), k = min(1, (s / T1) ** 2), hop = s > T1 ? max(0, 1.5 * (s - T1) - 2.9 * (s - T1) ** 2) : 0; o.landed = s > T1; out.lerpVectors(o.at, o.home, k); const side = min(1, s / T1); out.addScaledVector(ALONG, sin(side * PI) * -0.9); return out.addScaledVector(UP, hop) }
  // twelve seconds: everybody at home looks up at the whistle and jumps to the drum, higher and higher; at last they only stare
  count(f, dt) {
    const { p, walk } = f, { t, whistle } = this.cup; if (!this.cup.counts) { f.next = 2 + f.seed * 0.4; return f.do('stand') }
    const left = -t, u = left + 0.09 * sin(f.seed * 9), beat = Math.ceil(u * (left > 6 ? 1 : 2)), end = left < 1.1; f.face(f.me ? 0 : 0.35 * sin(f.seed * 3)); f.gaze(end || sin(t * 0.7 + f.seed * 4) > (f.me ? 0.55 : 0) ? A.copy(whistle.position) : f.eye(), dt, 6); p.slow = 7
    if (beat !== f.beat) { f.beat = beat; if (!end && !walk.leap && !walk.goal) { walk.jump(walk.a, 0, walk.w, left > 6 ? 0.1 + 0.02 * (12 - left) : 0.16); f.doing = null } } p.clip = end ? 'idle' : (f.seed * 5 + beat * 0.25) % 3 < 1.6 ? 'cheer' : 'highfive'; p.rate = 1.2; p.mien = end ? 'wonder' : left < 4 ? 'excited' : 'joy'; if (end) p.wide = 1.3
  }
  // ---- one friend, one frame (friend.js calls it in the state 'float')
  step(f, dt) {
    const o = f.fly, { p, body } = f, t = this.cup.t, eye = f.eye(A), was = o.landed; if (!o) return f.do('stand'); this[t >= BACK ? 'down' : 'where'](o, t, o.c); const { me } = o, up = t < GOLD ? soft(5.6, 7.4, t) * (1 - soft(9.4, 11, t)) : 0; p.big = 1; p.loose = false; p.soon = 5; p.slow = 5; p.rate = 1; p.hands = null; p.foot = null
    // where they look: at the eye, at the cup, at each other
    const cup = B.set(0, 0, 0), to = !me && t > GOLD - 0.6 && sin(t * 0.5 + o.seed * 4) > 0.2 ? cup : eye; f.gaze(t > GOLD - 2.6 && t < GOLD + 1.6 || to === cup ? cup : eye, dt, 5); C.copy(to).sub(o.c); if (up > 0.01) C.lerp(B.set(0, 0, 0).sub(o.c), up); C.addScaledVector(UP, -C.dot(UP)); if (C.lengthSq() > 0.05) o.f.lerp(C.normalize(), 1 - exp(-dt * 4)).normalize()
    if (t < FREE + o.late) { p.clip = 'idle'; p.mien = 'surprised'; p.wide = 1.4; p.low = -0.06; return }
    if (t >= BACK) return this.falling(f, o, t, dt, was)
    const s = t - FREE - o.late, tip = 0.25 * sin(t * 0.7 + o.seed * 3), roll = 0.22 * sin(t * 0.53 + o.seed * 5); p.turn = [tip * (me && t > GOLD ? 0.4 : 1), 0, roll]
    if (t < 5.4) { p.clip = s < 1.7 ? 'airplane' : 'wave'; p.mien = s < 1.4 ? 'surprised' : s < 2.8 ? 'wonder' : 'joy'; if (me ? s > 2.4 : s > 1.8 + o.seed * 0.1) this.over(f, o, s - (me ? 2.4 : 1.8 + o.seed * 0.1), 1.9, me ? -1 : 1) } // a first somersault
    else if (up > 0.02) { p.clip = 'airplane'; p.mien = 'excited'; p.turn = [mix(tip, 1.05, up), 0, roll] } // head first, up to the middle
    else { const k = Math.floor((t + o.seed * 2) / 2.3); p.clip = me ? (t < GOLD + 3.4 ? 'cheer' : t < GOLD + 6 ? 'wave' : 'dance') : DANCES[(k + o.i) % DANCES.length]; p.mien = 'joy'; p.rate = 1.1; const n = me ? t - 14.6 : (t + o.seed * 5) % 6.5; if (n > 0 && n < 2) this.over(f, o, n, 2, me ? 1 : k % 2 ? 1 : -1) }
    if (me && t > COINS - 0.2) this.catching(f, o, t)
  }
  // once over, in so many seconds
  over(f, o, n, long, way) { const { p } = f, k = clamp(n / long); if (k < 1) { p.turn = [way * PI * 2 * k * k * (3 - 2 * k), p.turn[1], p.turn[2]]; p.soon = 60; o.flip = 1 } else if (o.flip) { p.turn = null; o.flip = 0 } }
  // both hands go to the coin that arrives next
  catching(f, o, t) { const c = this.cup.gold.next(t); f.p.clip = 'cheer'; f.p.mien = 'joy'; if (!c) return; f.body.into(c, A); const k = clamp(1.5 - A.distanceTo(B.set(0, 0.62, 0.6)) / 1.5), x = clamp(A.x, -0.24, 0.24) * k, y = clamp(A.y - 0.05, 0.5, 0.82); f.p.hands = [[x + 0.17, y, 0.56, k, 0.25], [x - 0.17, y, 0.56, k, 0.25]] }
  // the ring turns again: oh; then laughing all the way down
  falling(f, o, t, dt, was) {
    const { p, body } = f, s = t - BACK - o.late * 0.6; if (!o.landed) { p.clip = s < 0.7 ? 'fall' : 'airplane'; p.mien = s < 0.9 ? 'surprised' : 'joy'; p.wide = s < 0.9 ? 1.4 : 1; p.turn = [0.35 * sin(t * 3 + o.seed), 0, 0.3 * sin(t * 2.3 + o.seed * 2)]; o.down = 0; return }
    if (!was) { body.dip.v -= 3.4; f.land(); if (o.me) { this.cup.eye.shake = 0.5; this.stage.hands.rumble?.(0.5, 90) } } o.down += dt; const g = o.down; p.turn = null; p.soon = 9; if (g < 0.5) { p.clip = 'idle'; p.low = -0.16 * (1 - g / 0.5); p.mien = 'surprised'; p.wide = 1.5 } else { p.clip = o.i % 3 === 1 ? 'dance' : 'cheer'; p.mien = 'joy' }
  }
}
