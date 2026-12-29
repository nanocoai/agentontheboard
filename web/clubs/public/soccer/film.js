// SPDX-License-Identifier: Apache-2.0
// The goal once more, slowly: the last seconds are kept as they were drawn, and shown from beside the foot and from beside the goal.
import * as T from 'three/webgpu'
import { facing } from './look.js'
const { atan, cos, exp, max, min, PI, sign, sin, tan } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ease = x => { const t = clamp(x); return t * t * (3 - 2 * t) }
const PLAY = ['vx', 'vy', 'vz', 'ux', 'uy', 'fx', 'fy', 'hx', 'hy', 'big', 'leg', 'g', 'at', 'b', 'load', 'aim', 'jet', 'early'], ROUND = ['vx', 'vy', 'vz', 'on', 'by', 'last', 'age', 'fire', 'net', 'how'], KEEP = 330, PLACES = [[3.1, 1.15, 4.7], [2.2, 1.6, 5.3], [4.6, 1.5, 3.6], [5.2, 2.3, 1.6], [1.5, 2.1, 5.9]], A = V(), B = V(), X = V()
const cell = () => ({ t: -1, at: Array.from({ length: 13 }, () => V()), players: Array.from({ length: 8 }, () => ({ act: 'run' })), balls: Array.from({ length: 5 }, () => ({})), pull: 1, wild: '', wn: 0, who: -1 })
export class Film {
  constructor() { this.list = Array.from({ length: KEEP }, cell); this.n = 0; this.t = 0; this.on = false; this.kicks = []; this.shown = V(); this.ghost = { game: { ...cell(), phase: 'play', tick: 0 }, left: 1 / 60, at: i => this.seat[i] }; this.seat = Array.from({ length: 13 }, () => V()); this.eye = { at: V(), to: V(), up: V(0, 1), fov: 40 }; this.fresh = true }
  // one frame of the real match
  keep(dt, live, cast, balls) {
    this.t += dt; if (!dt || this.t - (this.kept ?? -1) < 0.0135) return; this.kept = this.t; const c = this.list[this.n++ % KEEP], { game } = live; c.t = this.t; c.pull = game.pull; c.wild = game.wild; c.wn = game.wn; c.who = game.who; cast.men.forEach((m, i) => c.at[i].copy(m.c)); balls.at.forEach((b, i) => c.at[8 + i].copy(b)); game.players.forEach((p, i) => { const q = c.players[i]; q.act = p.act; for (const k of PLAY) q[k] = p[k] }); game.balls.forEach((b, i) => { for (const k of ROUND) c.balls[i][k] = b[k] })
  }
  kick(who, ball) { this.kicks.push({ t: this.t, who, ball }); if (this.kicks.length > 12) this.kicks.shift() }
  find(t) { let best = null; for (let i = max(0, this.n - KEEP); i < this.n; i++) { const c = this.list[i % KEEP]; if (c.t <= t) best = i; else break } return best }
  // a goal: which pieces are worth seeing again. e: the event, long: how many seconds there are. still: one picture that does not move
  start(e, long, still = false) {
    const goal = this.goalAt ?? this.t, k = [...this.kicks].reverse().find(k => k.t < goal && (e.by < 0 || k.who === e.by) && k.ball === e.k), first = this.list[max(0, this.n - KEEP) % KEEP].t, shots = [], G = e.y < 0 ? 0 : 1, way = sign(this.speed ?? 1) || 1
    if (k && goal - k.t < 4 && k.t - 0.32 > first) { const f = goal - k.t, kick = { from: k.t - 0.32, to: min(k.t + 0.2, goal - 0.12), cam: 'foot', who: k.who, ball: e.k }, net = { from: max(k.t + 0.2, goal - 0.34), to: goal + 0.24, cam: 'net', G, way, ball: e.k }; if (f < 0.34) shots.push({ from: k.t - 0.42, to: goal + 0.22, cam: 'net', G, way, ball: e.k }); else shots.push(kick, net) } else shots.push({ from: goal - 0.7, to: goal + 0.24, cam: 'net', G, way, ball: e.k })
    if (still) shots.splice(0, 9, { from: max(first + 0.05, goal - 1.2), to: goal + 0.3, cam: 'net', G, way, ball: e.k }); this.still = still; const all = shots.reduce((s, x) => s + x.to - x.from, 0); this.rate = clamp(all / long, 0.22, 0.6); this.shots = shots; this.shot = shots[0]; this.part = 0; this.i = 0; this.now = shots[0].from; this.on = true; this.fresh = true; this.age = 0; this.told = 0
  }
  stop() { this.on = false }
  // what was kept belongs to another time
  clear() { for (const c of this.list) c.t = -1; this.n = this.t = 0; this.kept = undefined; this.kicks.length = 0 }
  // the next picture of the film; returns what the bodies should show, or null when it is over
  play(dt) {
    if (!this.on) return null; let s = this.shots[this.i]; this.now += dt * this.rate; this.age += dt; if (this.now > s.to) { if (++this.i >= this.shots.length) { this.on = false; return null } s = this.shots[this.i]; this.now = max(this.now, s.from); this.fresh = true }
    const i = this.find(this.now); if (i === null || i + 1 >= this.n) { this.on = false; return null } const a = this.list[i % KEEP], b = this.list[(i + 1) % KEEP], u = clamp((this.now - a.t) / max(1e-4, b.t - a.t)), g = this.ghost.game; for (let j = 0; j < 13; j++) if (a.at[j].distanceToSquared(b.at[j]) < 9) this.seat[j].lerpVectors(a.at[j], b.at[j], u); else this.seat[j].copy(a.at[j]); g.players = a.players; g.balls = a.balls; g.pull = a.pull; g.wild = a.wild; g.wn = a.wn; g.who = a.who; this.ghost.left = u / 60; this.shot = s; this.part = clamp((this.now - s.from) / (s.to - s.from)); return this.ghost
  }
  look(dt, cast) {
    const s = this.shot, e = this.eye, b = this.seat[8 + s.ball], first = this.fresh; this.fresh = false
    if (s.cam === 'foot') { const m = cast.men[s.who], u = X.set(-m.c.x, -m.c.y, 0).normalize(); if (first) { this.side = m.x.z * m.c.z > 0 ? -1 : 1; this.f0 = m.f.clone(); this.x0 = m.x.clone(); this.c0 = m.c.clone() } const k = this.part, a = 0.5 - k * 0.55, r = 3.1 - 0.5 * k; A.copy(this.c0).lerp(m.c, 0.75).addScaledVector(this.x0, this.side * cos(a) * r).addScaledVector(this.f0, sin(a) * r + 0.7).addScaledVector(u, -0.42); A.z = clamp(A.z, -10.3, 10.3); B.copy(m.c).lerp(b, 0.4); e.up.copy(u); e.at.copy(A); if (first) e.to.copy(B); else e.to.lerp(B, 1 - exp(-dt * 9)); e.fov = 46 }
    else {
      const y = s.G ? 1 : -1; if (first) this.spot = this.free(s, y); const [x, h, z] = this.spot; e.up.set(0, -y, 0); e.at.set(-s.way * (this.still ? x + 1 : x - 0.5 * this.part), y * (17 - h), z)
      // the one that stands looks between the goal and the way of the ball, the other one goes with the ball
      if (this.still) { if (first) { const i = this.find(s.from + (s.to - s.from) * 0.55); e.to.set(0, y * (17 - 1.05), 0); B.copy(i === null ? b : this.list[i % KEEP].at[8 + s.ball]).sub(e.to).clampLength(0, 9); e.to.addScaledVector(B, 0.34) } e.fov = 58; return }
      B.set(0, y * (17 - 0.95), clamp(b.z, -3, 3) * 0.6).lerp(b, 0.62); if (first) e.to.copy(B); else e.to.lerp(B, 1 - exp(-dt * 14)); e.fov = 54 - 9 * ease(this.part)
    }
  }
  // beside the goal, where the ball comes from: of these places the one where nobody stands in the way
  free(s, y) {
    const seen = [0.25, 0.6, 0.9].map(k => this.list[(this.find(s.from + (s.to - s.from) * k) ?? 0) % KEEP]); let best = PLACES[0], most = -1
    for (const [x, h, z] of PLACES) for (const k of [1, -1]) { let least = 1.5; A.set(-s.way * x, y * (17 - h), z * k); for (const c of seen) { B.copy(c.at[8 + s.ball]).sub(A); const l = B.length(); B.divideScalar(l || 1); for (let i = 0; i < 8; i++) { X.copy(c.at[i]).sub(A); const d = X.dot(B), r = X.addScaledVector(B, -clamp(d, 0, max(0, l - 0.7))).length(); least = min(least, r / c.players[i].big) } } if (least > most + 0.08) { most = least; best = [x, h, z * k] } } return best
  }
  // an upright phone sees little to the sides: the close-up gets wider, so that no head is cut
  pose(out, aspect) { const { at, to, up } = this.eye, wide = max(1, 0.72 / aspect); return facing(out, at, to, up, wide > 1 ? 2 * atan(tan(this.eye.fov * PI / 360) * wide) * 180 / PI : this.eye.fov) }
}
