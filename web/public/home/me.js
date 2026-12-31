// SPDX-License-Identifier: Apache-2.0
// A robot in a room of one's own: me, and whoever visits. It walks around the furniture, sits, lies, slides, bounces, takes a bath.
//   mode: 'walk' | 'way' (goes somewhere by itself) | 'climb' (the step onto something) | 'use' (on it) | 'back' (the step down)
import * as T from 'three/webgpu'
const { atan2, exp, floor, hypot, max, min, PI, sin } = Math, TAU = PI * 2, wrap = a => a - floor(a / TAU + 0.5) * TAU, clamp = (x, a, b) => max(a, min(b, x)), smooth = t => t * t * (3 - 2 * t), FALL = 15.7
// how a robot is on a thing: its move, how it feels, how high its feet are over the point of the seat, what others see it do
export const HOW = {
  work: { clip: 'stype', y: 0, mood: 'focus', do: 'sit', n: 2 }, sit: { clip: 'sit', y: -0.42, mood: 'content', do: 'sit' }, swing: { clip: 'sit', y: -0.42, mood: 'joy', do: 'sit' }, floor: { clip: 'sit', y: -0.4, mood: 'thinking', do: 'sit' }, warm: { clip: 'idle', y: 0, mood: 'content', do: 'stand' }, sip: { clip: 'sip', y: 0, mood: 'love', do: 'stand' }, touch: { clip: 'poke', y: 0, mood: 'wonder', do: 'stand', once: true },
  lie: { clip: 'idle', y: 0, mood: 'asleep', do: 'sleep', flat: true }, bath: { clip: 'sit', y: -0.35, mood: 'love', do: 'sit' }, bounce: { clip: 'cheer', y: 0, mood: 'joy', do: 'stand' }, slide: { clip: 'sit', y: -0.34, mood: 'joy', do: 'slide' }
}
export class Walker {
  constructor(room, robot, { id = null, me = false } = {}) { Object.assign(this, { room, robot, id, me, pos: new T.Vector3(), v: [0, 0], turn: 0, mode: 'walk', jump: 0, rise: 0, speed: 0, busy: 0, steps: 0, use: null, fast: 1 }); room.scene.add(robot.group) }
  at(x, z, turn = 0) { this.pos.set(x, 0, z); this.turn = turn; this.v = [0, 0]; this.jump = this.rise = 0; this.mode = 'walk'; this.use = null; this.show(0); this.robot.was?.copy?.(this.robot.group.position); return this }
  show(y, lean = 0) { const { robot: r, pos } = this; (r.at ?? r.group.position).set(pos.x, y, pos.z); r.group.rotation.set(lean, this.turn, 0, 'YXZ') }
  feel(m, long) { this.robot.feel(m, long) }
  do(clip, long, mood) { this.busy = long; this.robot.play(clip, { again: true }); if (mood) this.feel(mood, long + 0.6) }
  // jump: how high its feet are over the floor, in the air or on a thing; rise: how fast they go up
  hop(force = 4.2) { if (this.rise || this.mode !== 'walk') return; this.rise = force; this.jump += 0.001; this.robot.hop(0.6); this.room.sound?.('hop', this) }
  // ---- walking. go: which way, x and z of the room, 0 to 1 long
  walk(dt, go, run) {
    const { pos, robot: r } = this, l = hypot(...go), fast = (run ? 4.4 : 2.5) * this.fast, k = 1 - exp(-dt * (l > 0.05 ? 9 : 12)); this.v[0] += (go[0] * fast - this.v[0]) * k; this.v[1] += (go[1] * fast - this.v[1]) * k; const s = this.speed = hypot(...this.v); let real = 0
    // (down from a table: beside it, not with one jerk. But whoever only runs and jumps against something does not get into it)
    if (s > 0.02) { const { ways } = this.room, x = pos.x + this.v[0] * dt, z = pos.z + this.v[1] * dt, to = ways.settle(x, z, this.jump), was = this.jump > 0 ? ways.settle(pos.x, pos.z, this.jump) : null, off = hypot(to[0] - pos.x, to[1] - pos.z), slip = was && hypot(was[0] - pos.x, was[1] - pos.z) > 0.05 && off > dt * 4 ? dt * 4 / off : 1, [a, b] = this.room.within(pos.x + (to[0] - pos.x) * slip, pos.z + (to[1] - pos.z) * slip); real = hypot(a - pos.x, b - pos.z) / max(dt, 1e-4); pos.x = a; pos.z = b; if (l > 0.05) this.turn += wrap(atan2(this.v[0], this.v[1]) - this.turn) * (1 - exp(-dt * 11)); this.steps += min(s, real) * dt; if (this.steps > 0.74) { this.steps = 0; this.room.sound?.('step', this) } } this.real = real
    this.fall(dt); if (this.busy > 0) this.busy -= dt; else if (s > 0.35 && real > 0.15) r.play(s > 3.4 ? 'run' : 'walk', { speed: clamp(s / (s > 3.4 ? 3.4 : 1.75), 0.6, 2.4) }); else r.play('idle'); this.show(this.jump)
  }
  // up, and down again: to the floor, or on what is under it. Over the edge of that it falls
  fall(dt) { if (!(this.jump > 0 || this.rise)) return; const g = this.jump > 0.15 ? this.room.ways.ground(this.pos.x, this.pos.z, this.jump) : 0; if (!this.rise && this.jump < g + 0.03) { this.jump = g; return } this.rise -= FALL * dt; this.jump = max(g, this.jump + this.rise * dt); if (this.jump === g && this.rise < 0) { this.rise = 0; this.robot.hop(-0.7); this.room.sound?.('land', this) } }
  // ---- goes there by itself. then: what it does when it is there
  go(x, z, { then = null, run = false, turn = null } = {}) { if (this.use) this.off(); const way = this.room.ways.way([this.pos.x, this.pos.z], [x, z]); if (!way) { then?.(); return false } this.way = { l: way, i: 1, then, run, turn, t: 0 }; this.mode = 'way'; return true }
  halt() { if (this.mode === 'way') { this.mode = 'walk'; this.way = null } }
  follow(dt) {
    const w = this.way, { pos } = this; w.t += dt; const to = w.l[w.i]; if (!to || w.t > 14) return this.there(); const dx = to[0] - pos.x, dz = to[1] - pos.z, d = hypot(dx, dz), last = w.i === w.l.length - 1; if (d < (last ? 0.06 : 0.16)) { w.i++; w.least = 1e9; if (last) return this.there(); return this.follow(0) } const slow = last ? clamp(d / 0.4, 0.25, 1) : 1
    // (something stands in the way: who comes no nearer for a moment is there)
    if (d < (w.least ?? 1e9) - 0.02) { w.least = d; w.idle = 0 } else if ((w.idle += dt) > 0.6) return this.there(); this.walk(dt, [dx / d * slow, dz / d * slow], w.run)
  }
  there() { const w = this.way; this.way = null; this.mode = 'walk'; if (typeof w?.turn === 'number') this.face = w.turn; w?.then?.() }
  // ---- uses a thing. seat: one of its seats
  take(piece, seat, i = 0) {
    const how = HOW[seat.how] ?? HOW.touch, on = this.room.onto(piece, seat.at), from = seat.from ? this.room.onto(piece, seat.from) : on
    this.go(from[0], from[2], { run: hypot(from[0] - this.pos.x, from[2] - this.pos.z) > 3.5, then: () => { if (piece.gone) return; this.climb = { t: 0, from: this.pos.clone(), turn: this.turn }; this.use = { piece, seat, how, i, t: 0, kind: seat.how }; this.mode = 'climb'; if (seat.from) { this.robot.hop(0.5); this.room.sound?.('hop', this) } } })
  }
  // is there already, from the first picture on
  sit(piece, seat, i = 0) { this.at(piece.at[0], piece.at[2], piece.turn + seat.turn); this.use = { piece, seat, how: HOW[seat.how] ?? HOW.touch, i, t: 0, kind: seat.how }; this.mode = 'use'; this.feel(this.use.how.mood); this.room.play?.used(this.use, this) }
  spot() { const { piece, seat, how } = this.use, p = this.room.onto(piece, seat.at, seat.part); return { x: p[0], y: p[1] + how.y, z: p[2], turn: piece.turn + seat.turn + (p[3] ?? 0) } }
  step(dt) {
    const c = this.climb, { how, seat } = this.use, to = this.spot(), was = c.t; c.t = min(1, c.t + dt / (seat.from ? 0.55 : 0.3)); const k = smooth(c.t); this.turn = c.turn + wrap(to.turn - c.turn) * k; this.pos.set(c.from.x + (to.x - c.from.x) * k, 0, c.from.z + (to.z - c.from.z) * k); this.show(to.y * k + (seat.from ? sin(c.t * PI) * 0.34 : 0), how.flat ? -PI / 2 * k : 0); if (c.t > 0.55) this.robot.play(how.clip, { speed: 0.9, fade: 0.2 }); else this.robot.play(seat.from ? 'idle' : 'walk')
    if (was < 1 && c.t >= 1) { this.mode = 'use'; this.robot.hop(-0.6); this.feel(how.mood); this.room.play?.used(this.use, this) }
  }
  stay(dt) { const u = this.use, { how } = u, to = this.spot(); u.t += dt; this.turn = to.turn + (u.spin ?? 0); this.pos.x = to.x; this.pos.z = to.z; if (this.busy > 0) this.busy -= dt; else this.robot.play(how.clip, { speed: 0.9 }); this.show(to.y + (u.lift ?? 0), (how.flat ? -PI / 2 : 0) + (u.lean ?? 0)); if (how.once && u.t > 1) this.off() }
  // up again: beside the thing, where there is room
  off() {
    const u = this.use; if (!u) return; this.use = null; this.room.play?.left(u, this); this.climb = null; const p = u.seat.from ? this.room.onto(u.piece, u.seat.from) : [this.pos.x, 0, this.pos.z], to = this.room.ways.nearest(p[0], p[2]); this.back = { t: 0, from: [this.pos.x, this.robot.group.position.y, this.pos.z], to, flat: u.how.flat }; this.mode = u.seat.from || u.how.flat ? 'back' : 'walk'; this.v = [0, 0]; this.feel('happy')
  }
  down(dt) { const b = this.back; b.t = min(1, b.t + dt / 0.45); const k = smooth(b.t); this.pos.set(b.from[0] + (b.to[0] - b.from[0]) * k, 0, b.from[2] + (b.to[1] - b.from[2]) * k); this.robot.play('idle'); this.show(b.from[1] * (1 - k) + sin(b.t * PI) * 0.26, b.flat ? -PI / 2 * (1 - k) : 0); if (b.t >= 1) { this.mode = 'walk'; this.robot.hop(-0.5); this.room.sound?.('land', this); this.room.aside?.() /* (something may have been put down here meanwhile) */ } }
  update(dt, go = [0, 0], run = false) {
    const { mode } = this, l = hypot(...go); if (l > 0.1 && mode === 'way') this.halt(); if (l > 0.4 && mode === 'use' && this.use.t > 0.3) this.off()
    if (this.mode === 'climb') this.step(dt); else if (this.mode === 'use' && this.use) this.stay(dt); else if (this.mode === 'back') this.down(dt); else if (this.mode === 'way') this.follow(dt); else { if (this.face !== undefined && l < 0.1) { this.turn += wrap(this.face - this.turn) * (1 - exp(-dt * 9)); if (Math.abs(wrap(this.face - this.turn)) < 0.02) this.face = undefined } else if (l >= 0.1) this.face = undefined; this.walk(dt, go, run) }
    this.robot.update(dt)
  }
  // ---- somebody else goes where the office says, 8 times a second
  hear(m) { const [x, y, z, turn] = m.p; this.goal = { x, y, z, turn, do: m.do, n: m.n ?? 0 }; this.last = performance.now(); if (hypot(x - this.pos.x, z - this.pos.z) > 4) { this.pos.set(x, 0, z); this.high = y; this.turn = turn } }
  steer(dt) {
    const g = this.goal; if (!g) return; const k = 1 - exp(-dt * 9), dx = g.x - this.pos.x, dz = g.z - this.pos.z, r = this.robot, s = hypot(dx, dz) * 9; this.pos.x += dx * k; this.pos.z += dz * k; this.high = (this.high ?? 0) + (g.y - (this.high ?? 0)) * k; this.turn += wrap(g.turn - this.turn) * k
    if (this.busy > 0) this.busy -= dt; else if (g.do === 'sleep') { r.play('idle'); if (r.now !== 'asleep') r.feel('asleep') } else if (g.do === 'sit' || g.do === 'slide') r.play(g.n % 1000 === 2 ? 'stype' : 'sit'); else if (g.do === 'wave' || g.do === 'dance') r.play(g.do); else if (s > 0.35) r.play(s > 3.4 ? 'run' : 'walk', { speed: clamp(s / 1.75, 0.6, 2.2) }); else r.play('idle'); this.show(this.high, g.do === 'sleep' ? -PI / 2 : 0); r.update(dt)
  }
  free() { this.room.drop(this.robot) }
}
export { clamp, wrap }
