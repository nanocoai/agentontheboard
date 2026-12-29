// SPDX-License-Identifier: Apache-2.0
// The camera: low behind one robot. Its "up" is the up of the grass that robot stands on, so the pitch climbs in front of it
// like a wave and hangs overhead. Who flies over the middle takes the camera along: it rolls slowly, once, and is done at the landing.
import * as T from 'three/webgpu'
import { HIP, R, W } from '../play/soccer.js'
import { Tele } from './tele.js'
const { PI, abs, atan, atan2, cos, cosh, exp, hypot, max, min, sign, sin, sinh, sqrt, tan } = Math, K = sqrt(13 / 17), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), wrap = a => atan2(sin(a), cos(a)), RAD = PI / 180
const M = new T.Matrix4(), Q = new T.Quaternion(), Q1 = new T.Quaternion(), A = V(), B = V(), C = V(), D = V(), X = V(1), Y = V(0, 1)
// free flight from here: after how many seconds and at which angle does it touch the grass? null: not soon
export function lands(p, off = HIP) { for (let t = 0.06; t < 3.6; t += 0.06) { const c = cosh(K * t), s = sinh(K * t) / K, x = p.x * c + p.vx * s, y = p.y * c + p.vy * s; if (hypot(x, y) > R - off) return [t, atan2(x, -y)] } return null }
// so far behind the robot, so high over its middle, so much upwards it looks, so wide: on a broad picture and on an upright one
const HOW = [{ back: 4.1, over: 0.95, base: 0.135, lens: 73 }, { back: 5.2, over: 1.1, base: 0.22, lens: 90 }]
export class Eye {
  // look: is less motion asked for? Then tele.js holds the camera. hop: makes the picture dark for a moment
  constructor(look = null, hop = () => {}) { this.calm = look?.calm; this.tele = look && new Tele(this, look, hop); Object.assign(this, { how: HOW, q: new T.Quaternion(), s: 1, focus: V(), at: V(), up: V(0, 1), ahead: V(1), right: V(0, 0, 1), lens: 66, rate: 0, yaw: 0, pitch: 0.12, lean: [0, 0], free: [0, 0], idle: 9, shake: 0, time: 0, push: V(), pushV: V(), back: 0, behind: 0, latch: null, fresh: true, zoom: 1, tilt: 0, roll: 0, burst: 0, dodge: 0, beside: 0 }) }
  // the stick of the thumb in the directions of the screen -> the hands of the rules in the robot's own directions
  wish(sx, sy, p, second = 0) {
    if (second) { const x = this.right.x * sx + this.ahead.x * sy, y = this.right.y * sx + this.ahead.y * sy; return [this.right.z * sx + this.ahead.z * sy, x * p.uy - y * p.ux] }
    const l = hypot(sx, sy); if (this.latch) { const c = l > 0.25 ? (sx * this.latch[0] + sy * this.latch[1]) / l : -1; if (c < 0.55) this.latch = null }
    const f = this.latch ? -1 : 1, x = (this.right.x * sx + this.ahead.x * sy) * f, y = (this.right.y * sx + this.ahead.y * sy) * f, z = (this.right.z * sx + this.ahead.z * sy) * f; let hx = z, hy = x * p.uy - y * p.ux; const h = hypot(hx, hy); if (h > 1e-3) { const k = min(1, l) / h * min(1, h / max(0.35, l) * 1.3); hx *= k; hy *= k } this.stick = [sx, sy]; return [hx, hy]
  }
  hit(k, dir) { if (this.calm?.matches) return; this.shake = min(1, max(this.shake, k)); if (dir) this.pushV.addScaledVector(dir, k * 3) }
  // looks the shorter way to the goal this robot attacks
  home(man, T0) { const g = T0 ? 0 : PI; this.s = wrap(g - man.a) >= 0 ? 1 : -1; this.fresh = true; this.back = this.behind = 0; this.latch = null; this.lean = [0, 0] }
  // the other way round the ring. A stick that is still held means what it meant before
  about() { this.s = -this.s; if (this.back > 0.4 || this.tele?.back > 0.4) if (this.stick && hypot(...this.stick) > 0.25) { const l = hypot(...this.stick); this.latch = this.latch ? null : [this.stick[0] / l, this.stick[1] / l] } this.back = this.behind = 0 }
  // a stick or a mouse turns the head; let go, it comes back
  glance(input, dt) { if (abs(input.look[0]) + abs(input.look[1]) > 1e-4) { this.free[0] = clamp(this.free[0] + input.look[0], -2.6, 2.6); this.free[1] = clamp(this.free[1] + input.look[1], -0.7, 0.8); this.idle = 0 } else { this.idle += dt; if (this.idle > 0.5) { const k = exp(-dt * 4); this.free[0] *= k; this.free[1] *= k } } }
  // round somebody who celebrates, low over the grass, always from where nobody stands in the way. With less motion it stays where it began
  party(dt, m, aspect) {
    this.time += dt; const H = this.hero, first = !H.age, still = !!this.calm?.matches, r = (aspect < 0.8 ? 5.8 : 4.6) * (still ? 1.2 : 1) * (1 + (m.big - 1) * 0.6) * (H.far ?? 1); H.age += dt || 1e-6; if (first) H.f = m.f.clone(); else H.f.lerp(m.f, 1 - exp(-dt * 0.8)); H.f.addScaledVector(m.u, -H.f.dot(m.u)); if (H.f.lengthSq() < 0.05) H.f.copy(m.f); H.f.normalize(); const x = D.crossVectors(m.u, H.f)
    let best = 0, low = 1e9; for (let k = -8; k <= 8; k++) { const a = k * 0.27; let c = abs(a - (H.turn ?? 0)) * 0.3 + (first ? 0 : abs(a - H.a) * 0.6); A.copy(m.c).addScaledVector(H.f, cos(a) * r).addScaledVector(x, sin(a) * r); C.copy(m.c).sub(A); for (const o of H.men) { if (o === m) continue; B.copy(o.c).sub(A); const t = clamp(B.dot(C) / (r * r)), d = B.addScaledVector(C, -t).length(); if (t < 0.86) c += max(0, 1.7 * o.big - d) * 2.4 } if (abs(A.z) > W - 0.7) c += 2; if (A.x * m.c.x < 0) c += 1.6; if (c < low) { low = c; best = a } }
    H.a = first ? best : still ? H.a : H.a + clamp(best - H.a, -dt * 0.8, dt * 0.8); const a = H.a + (still ? 0 : 0.16 * sin(H.age * 0.5)), k = first ? 1 : still ? 0 : 1 - exp(-dt * 4.5); A.copy(m.c).addScaledVector(H.f, cos(a) * r).addScaledVector(x, sin(a) * r).addScaledVector(m.u, -0.2 + 0.2 * sin(H.age * 0.45)); A.z = clamp(A.z, 0.6 - W, W - 0.6); { const l = hypot(A.x, A.y), most = R - 0.5; if (l > most) { A.x *= most / l; A.y *= most / l } } this.at.lerp(A, k); this.focus.lerp(B.copy(m.mid ?? m.c).addScaledVector(m.u, 0.42 * m.big), first ? 1 : 1 - exp(-dt * (still ? 0.8 : aspect < 0.8 ? 9 : 5.5))); this.up.lerp(m.u, k).normalize() // (a narrow picture has no room to lag behind)
    this.ahead.copy(this.focus).sub(this.at).normalize(); this.right.crossVectors(this.ahead, this.up).normalize(); B.crossVectors(this.right, this.ahead); M.makeBasis(this.right, B, C.copy(this.ahead).negate()); this.q.setFromRotationMatrix(M); this.yaw = this.pitch = 0; this.lens = first ? 50 : this.lens + (50 - this.lens) * k; this.shake *= exp(-dt * 6)
  }
  // both: two people at one screen. The eye stands behind the middle between them, and further away the more they are apart
  update(dt, live, man, balls, last, input, aspect, both = null) {
    if (this.hero) return this.party(dt, this.hero.man, aspect); const still = !!this.calm?.matches; if (still !== this.still) { this.still = still; this.fresh = true } if (still) return this.tele.update(dt, live, both ?? (man ? [man] : []), balls[last], input)
    const { game } = live, p = man ? game.players[man.i] : null, ball = balls[last], big = p ? p.big : 1, upright = aspect < 0.8; this.time += dt; let mid = man ? man.c : ball
    { let far = 0; if (both?.[1]) { const [a, b] = both.map(m => m.c), r = (hypot(a.x, a.y) + hypot(b.x, b.y)) / 2; far = a.distanceTo(b); mid = this.middle ??= V(); mid.copy(a).add(b).multiplyScalar(0.5); const l = hypot(mid.x, mid.y); if (l > 3) { mid.x *= r / l; mid.y *= r / l } } const z = both?.[1] ? 1.12 + clamp((far - 2) / 12) * 0.95 : 1; this.zoom += (z - this.zoom) * (this.fresh ? 1 : 1 - exp(-dt * 3)); this.far = far }
    // The robot is suddenly somewhere else: nobody looked at this page for a while, or the line was broken. That is a cut and no flight, and one looks to the ball
    if (p && !both?.[1] && this.whom === man && !this.fresh && this.focus.distanceToSquared(mid) > 42) { const d = wrap(atan2(ball.x, -ball.y) - atan2(mid.x, -mid.y)); if (abs(d) * R > 2) this.s = sign(d); this.fresh = true; this.back = this.behind = 0; this.latch = null; this.lean = [0, 0] } this.whom = man
    let a = atan2(mid.x, -mid.y), left = 0; const fly = p ? !p.g : false
    if (p && fly && game.pull > 0.5) { const l = lands(p); if (l) { left = l[0]; a = l[1] } }
    if (!p) { const r = hypot(mid.x, mid.y); if (r < 6) a = this.tv ?? 0; else this.tv = a }
    // which way along the ring: where it goes on running; or, when it only stands there, where the ball is
    const t = A.set(cos(a), sin(a), 0), on = t.dot(this.ahead); if (fly) { if (abs(on) > 0.25) this.s = sign(on); this.back = this.behind = 0 } else if (p && !this.fresh) {
      const v = p.vx * t.x + p.vy * t.y, d = wrap(atan2(ball.x, -ball.y) - a) * R * this.s, mine = p.b >= 0; this.back = v * this.s < -2.6 ? this.back + dt : max(0, this.back - dt * 3); this.behind = d < -6 && abs(d) < 34 && hypot(p.hx, p.hy) < 0.2 && !mine ? this.behind + dt : 0
      if (this.back > (mine ? 0.7 : 0.45) || this.behind > 0.9) { this.about(); this.turning = 0.7 }
    }
    const s = this.s, u = B.set(-sin(a), cos(a), 0), f = C.copy(t).multiplyScalar(s); M.makeBasis(X.crossVectors(f, u), u, Y.copy(f).negate()); Q.setFromRotationMatrix(M)
    const angle = this.q.angleTo(Q); this.turning = max(0, (this.turning ?? 0) - dt)
    if (this.fresh || dt === 0 && this.fresh) this.q.copy(Q); else { const want = fly ? min(2.5, angle / max(0.2, left * 0.82)) : min(this.turning > 0 ? 5.2 : 6, angle * 9); this.rate = want < this.rate ? want : min(want, this.rate + dt * (fly ? 7 : 34)); this.q.rotateTowards(Q, this.rate * dt) }
    this.ahead.set(0, 0, -1).applyQuaternion(this.q); this.up.set(0, 1, 0).applyQuaternion(this.q); this.right.set(1, 0, 0).applyQuaternion(this.q)
    // where it stands
    const how = this.how[upright ? 1 : 0], size = 1 + (big - 1) * 0.6, lift = max(0, this.lean[1]), high = max(0, R - hypot(mid.x, mid.y) - HIP), back = (p ? how.back + min(2.2, high * 0.25) + lift * 3 : 12) * size * this.zoom, over = (p ? how.over + this.dodge * 0.9 - lift * 2.3 : 4.2) * size * this.zoom, goal = A.copy(mid).addScaledVector(this.up, 0.3 * big)
    if (this.fresh || this.focus.distanceToSquared(goal) > 30) this.focus.copy(goal); else this.focus.lerp(goal, 1 - exp(-dt * (fly ? 13 : 17)))
    const at = this.at.copy(this.focus).addScaledVector(this.ahead, -back).addScaledVector(this.up, over); { const z = clamp(at.z * 0.9, 0.6 - W, W - 0.6), d = abs(at.z * 0.9 - z); at.z = z; if (d > 0.3) at.addScaledVector(this.up, (d - 0.3) * 0.9) } { const r = hypot(at.x, at.y), most = R - 0.75; if (r > most) { at.x *= most / r; at.y *= most / r } }
    // somebody stands right before the eye: it goes a little to the other side
    { let go = 0; if (p) for (let j = 0; j < 8; j++) { if (j === man.i) continue; const q = live.at(j); A.set(q.x, q.y, q.z).sub(at); const z = A.dot(this.ahead), x = A.dot(this.right); if (z > -0.5 && z < back - 0.6 && abs(x) < 2.1 && abs(A.dot(this.up)) < 2.4) go -= (x >= 0 ? 1 : -1) * (2.1 - abs(x)) * clamp((back - 0.6 - z) / 0.9) } this.beside += (clamp(go, -1.6, 1.6) - this.beside) * (this.fresh ? 1 : 1 - exp(-dt * 2.6)); at.addScaledVector(this.right, this.beside); at.z = clamp(at.z, 0.6 - W, W - 0.6) }
    // somebody stands between the eye and its robot: it looks over his head
    { let on = 0; if (p) for (let j = 0; j < 8; j++) { if (j === man.i) continue; const q = live.at(j); A.set(q.x, q.y, q.z).sub(at); const z = A.dot(this.ahead), x = abs(A.dot(this.right)), y = abs(A.dot(this.up)); if (z > 0 && z < back - 0.7 && y < 2.4) on = max(on, clamp((1.25 - x) * 2)) } this.dodge += (on - this.dodge) * (this.fresh ? 1 : 1 - exp(-dt * 5)) }
    // it leans to the ball, but never so far that the own robot leaves the picture: an upright one is narrow
    const v = this.lens * RAD / 2, h = atan(tan(v) * aspect), to = A.copy(ball).sub(at), x = to.dot(this.right), y = to.dot(this.up), z = to.dot(this.ahead), yb = atan2(x, z), pb = atan2(y, hypot(x, z)), base = p ? how.base - this.dodge * 0.2 : -0.1, sees = abs(yb) < 1.9, own = p ? atan2(B.copy(mid).sub(at).dot(this.right), max(1, B.dot(this.ahead))) : 0
    const wy = clamp(!sees ? 0 : clamp(yb - clamp(yb, -h * 0.55, h * 0.55), -0.44, 0.44), own - h * 0.58, own + h * 0.58), wp = !sees ? 0 : clamp(pb - clamp(pb, base - v * 0.7, base + v * 0.7), -0.14, game.phase === 'ready' ? 0.16 : 0.3), e = this.fresh ? 1 : 1 - exp(-dt * 3.6); this.lean[0] += (wy - this.lean[0]) * e; this.lean[1] += (wp - this.lean[1]) * e
    this.glance(input, dt)
    this.yaw = this.lean[0] + this.free[0] - atan(this.beside / max(2, back)) * 0.7; this.pitch = base + this.lean[1] + this.free[1] + this.tilt - clamp((this.zoom - 1.1) * 0.22, 0, 0.24)
    const speed = p ? hypot(p.vx, p.vy, p.vz) : 0, lens = (p ? how.lens : 66) + min(7, max(0, speed - 6) * 0.9) + lift * (upright ? 10 : 30) + (p?.act === 'dash' ? 5 : 0) + this.burst * 15 + (1 - game.pull) * 7; this.burst *= exp(-dt * 2.4); this.lens += (lens - this.lens) * (this.fresh ? 1 : 1 - exp(-dt * 5));
    // the own robot stays in the picture down to its shoes, also under a high ball: it looks a little less upwards and a little wider instead
    if (p) { A.copy(mid).addScaledVector(this.up, -HIP * big).sub(at); const low = atan2(A.dot(this.up), max(0.4, A.dot(this.ahead))), more = max(0, this.pitch - this.free[1] - low - this.lens * RAD / 2 * 0.95); this.held = this.fresh ? more : (this.held ?? 0) + (more - (this.held ?? 0)) * (1 - exp(-dt * 9)); this.pitch -= this.held; this.wide = min(9, this.held * 26) } else this.held = this.wide = 0
    this.shake *= exp(-dt * 6.5); this.pushV.addScaledVector(this.push, -190 * dt).multiplyScalar(exp(-dt * 17)); this.push.addScaledVector(this.pushV, dt); this.fresh = false
  }
  // which way it looks: the turn of the ring, and on top of it the head that leans to the ball
  turned(out, sx = 0, sy = 0) { return out.copy(this.q).multiply(Q1.setFromAxisAngle(X.set(0, 1, 0), -this.yaw + sx)).multiply(Q1.setFromAxisAngle(X.set(1, 0, 0), this.pitch + sy)).multiply(Q1.setFromAxisAngle(X.set(0, 0, 1), this.roll + sx * 0.6)) }
  // the picture as look.js wants it, with what shakes it
  pose(out) { const n = this.time * 31, k = this.shake * this.shake * 0.035 + this.shake * 0.004, sx = (sin(n) + sin(n * 1.7 + 1)) * k, sy = (sin(n * 1.3 + 2) + sin(n * 2.1)) * k; out.at.copy(this.at).add(this.push); this.turned(out.q, sx, sy); out.lens = this.lens + (this.wide ?? 0); return out }
}
