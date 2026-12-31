// SPDX-License-Identifier: Apache-2.0
// The small cars of the office, as plain numbers: which ones there are, where they stand, and how one drives. On every floor one stands before the lift, on
// the race track there are four. One presses where one wants to go, and the car turns there, as fast as it can: the same for keys, a stick, a thumb and a
// tap. It never goes through anything: it slides along a desk, jumps back from a stack of tyres, flies off a ramp. (No three.js in here and no page: the
// tests and the race read it too. What a car looks like and who sits in it: cars.js)
import { TRACK, onRoad } from './halls.js'
import { X0, X1, Z0, Z1, parksOf } from './plan.js'
const { PI, abs, atan2, cos, exp, floor, hypot, max, min, sign, sin } = Math, clamp = (x, a, b) => max(a, min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const wrap = a => a - floor(a / (PI * 2) + 0.5) * PI * 2
/** A car is two circles, one behind the other: so far from its middle, and so big. */
export const AXLE = 0.27, WIDE = 0.41, LONG = 1.4
// name: as in "Drive …".   top, pull: how fast it is and how fast it gets there.   grip: how little it slides.   bounce: how much of a bump comes back.   weight: against the others
export const KINDS = [
  { id: 'hotfix', name: 'the Hotfix', line: 'Straight to production.', top: 1.04, pull: 1.1, grip: 7.6, bounce: 0.3, weight: 1 },
  { id: 'mvp', name: 'the MVP', line: 'It drives. That was the plan.', top: 0.98, pull: 1.35, grip: 8.6, bounce: 0.55, weight: 0.7 },
  { id: 'legacy', name: 'the Legacy', line: 'Nobody knows how it works. Do not touch it.', top: 1.02, pull: 0.72, grip: 10, bounce: 0.15, weight: 1.7 },
  { id: 'duck', name: 'the Rubber Duck', line: 'It listens.', top: 1, pull: 1, grip: 8, bounce: 0.75, weight: 0.85 }
]
const SPEED = { floor: 4.6, run: 7, track: 7.4, boost: 10.6, grass: 0.6 }, FALL = 12.5, CLIMBS = 0.3 /* a step that is higher is a wall */
/** All cars of the house, always in the same order: { n, kind, f, x, z, turn, pit }. ways: the kind of each floor, from below (`way` of the plan). */
export function carsOf(ways) {
  const out = []; ways.forEach((way, f) => { const l = parksOf(way); l.forEach((q, i) => out.push({ n: out.length, kind: KINDS[l.length > 1 ? i : f % KINDS.length], f, x: q.x, z: q.z, turn: q.turn, pit: l.length > 1 ? i : null })) }); return out
}
/** Is x, z on the grass of the race track? */
export const grass = (x, z) => { const [a, b, c, d] = TRACK.tiles; return !(x > a && x < c && z > b && z < d) && onRoad(x, z).far > TRACK.wide + 0.12 }
/** What a car has to know of a floor. hard: what one cannot go through (plan.js), way: the kind of the floor. */
export const landFor = (way, hard, ground = () => 0) => ({ hard, ground, track: way === 'hall-track', slow: way === 'hall-track' ? grass : null })
export class Wheels {
  constructor(kind, land, { x = 0, z = 0, turn = 0 } = {}) { this.kind = kind; this.land = land; this.put(x, z, turn) }
  put(x, z, turn = this.turn, y = this.land.ground(x, z)) { Object.assign(this, { x, z, y, turn, u: 0, w: 0, up: 0, yaw: 0, steer: 0, side: 0, slip: 0, speed: 0, along: 0, air: 0, rose: 0, boost: 0, oil: 0, spin: 0, way: 0, hit: 0, hitAt: null, fell: 0, tyre: false, onGrass: false, stuck: 0 }); return this }
  // what is in the way at x, z for a circle of this size whose wheels are at height y → where it is then
  push(x, z, y, r = WIDE) {
    const { hard, ground } = this.land; for (let k = 0; k < 3; k++) {
      let hit = false; x = clamp(x, X0 + r, X1 - 0.1 - r); z = clamp(z, Z0 + r, Z1 - 0.3 - r)
      for (const b of hard) {
        const [x0, z0, x1, z1, tall, soft] = b; if (tall <= y + 0.06 || x <= x0 - r || x >= x1 + r || z <= z0 - r || z >= z1 + r || b.ramp && ground(clamp(x, x0 + 0.01, x1 - 0.01), clamp(z, z0 + 0.01, z1 - 0.01)) < y + CLIMBS) continue
        const dx = x - clamp(x, x0, x1), dz = z - clamp(z, z0, z1), d = hypot(dx, dz); if (d >= r) continue; hit = true; if (soft) this.tyre = true
        if (d > 1e-4) { x += dx / d * (r - d); z += dz / d * (r - d); continue } const a = [x - x0, x1 - x, z - z0, z1 - z], i = a.indexOf(min(...a)); if (i === 0) x = x0 - r; else if (i === 1) x = x1 + r; else if (i === 2) z = z0 - r; else z = z1 + r
      } if (!hit) break
    } return [x, z]
  }
  /**
   * One moment. go: [x, z], where one presses, 0 to 1 long. run: as fast as it can. posts: [{ x, z, r, u, w, weight }], round things that stand or drive there: people, other cars.
   * more: how much faster than its own speed it may be (the race). What happened: hit (how hard it bumped, 0: not at all), hitAt, tyre (it was a soft one), fell (how hard it landed).
   */
  step(dt, go = [0, 0], { run = false, posts = [], more = 1 } = {}) {
    const { kind: k, land } = this; this.hit = this.fell = 0; this.hitAt = null; this.tyre = false; const flies = this.air > 0.06, l = this.oil > 0 || this.spin ? 0 : min(1, hypot(...go)), sn = sin(this.turn), cs = cos(this.turn); let f = this.u * sn + this.w * cs, s = this.u * cs - this.w * sn
    // ---- where it turns: to where one presses, the slower the tighter; whoever wants to go back rolls backwards and turns round meanwhile
    let d = l > 0.06 ? wrap(atan2(go[0], go[1]) - this.turn) : 0; if (abs(d) > 2.5) { this.way ||= sign(d) || 1; d = this.way * abs(d) } else if (abs(d) < 2.2) this.way = 0
    const most = (flies ? 1.4 : 5.4 - 2.3 * smooth(1.5, 7.5, abs(f))) * (land.track ? 1.06 : 1), want = clamp(d * 7.5, -most, most); this.yaw += (want - this.yaw) * (1 - exp(-dt * 15)); let turn = this.turn + this.yaw * dt
    if (this.spin) { const v = sign(this.spin) * max(3.4, abs(this.spin) * 3.2) * dt; if (abs(v) >= abs(this.spin)) { turn += this.spin; this.spin = 0 } else { turn += v; this.spin -= v } } this.oil = max(0, this.oil - dt)
    // ---- how fast
    this.onGrass = !flies && !!land.slow?.(this.x, this.z); const boost = this.boost > 0; this.boost = max(0, this.boost - dt); const top = boost ? SPEED.boost : (land.track ? SPEED.track : run ? SPEED.run : SPEED.floor) * k.top * more * (this.onGrass ? SPEED.grass : 1), aim = top * l * (abs(d) < 1.8 ? clamp(1 - (abs(d) - 0.5) / 1.45, 0.1, 1) : -0.42 * smooth(1.8, 2.3, abs(d)) /* backwards: in a corner there is no room to turn round */)
    if (!flies) { if (boost && l > 0.06) f = min(top, max(f, 0) + 26 * dt); else if (l > 0.06) f += clamp(aim - f, -dt * (abs(d) > 1.7 ? 15 : f > top ? 5 : 7.5), dt * 8.5 * k.pull); else f -= sign(f) * min(abs(f), dt * (this.oil > 0 || this.spin ? 1.6 : 4.2)) }
    // ---- the wheels hold it, more or less: what slides sideways goes slowly over into the new direction
    if (!flies) { const hold = exp(-dt * k.grip * (this.oil > 0 || this.spin ? 0.12 : boost ? 0.62 : this.onGrass ? 0.55 : 1)), was = abs(s); s *= hold; f += (was - abs(s)) * 0.42 * (f < 0 ? -1 : 1) }
    this.side = s; this.slip = flies ? 0 : max(smooth(1.15, 2.7, abs(s)), this.spin || this.oil > 0 ? smooth(0.5, 2, hypot(f, s)) : 0); this.u = f * sn + s * cs; this.w = f * cs - s * sn
    // ---- there, and out of everything that is hard
    const x0 = this.x, z0 = this.z, a = sin(turn), b = cos(turn), y = this.y; let x = x0 + this.u * dt, z = z0 + this.w * dt, F = [x + a * AXLE, z + b * AXLE], B = [x - a * AXLE, z - b * AXLE], bump = null
    for (const p of posts) for (const Q of [F, B]) { const dx = Q[0] - p.x, dz = Q[1] - p.z, o = hypot(dx, dz), r = WIDE + p.r; if (o >= r || (p.y ?? y) > y + 0.6 || y > (p.y ?? y) + 0.6) continue; const nx = o > 1e-3 ? dx / o : -a, nz = o > 1e-3 ? dz / o : -b, k = (r - o) * (p.weight === undefined ? 1 : p.weight / (p.weight + this.kind.weight)); Q[0] += nx * k; Q[1] += nz * k; bump = { p, nx, nz } }
    F = this.push(...F, y); B = this.push(...B, y); const g = [land.ground(...F), land.ground(...B)], steep = (g[0] - y > CLIMBS && !flies) || (g[1] - y > CLIMBS && !flies) || max(g[0], g[1]) > y + CLIMBS + 0.12
    let nx = 0, nz = 0, off = 0; if (steep) { nx = -(x - x0); nz = -(z - z0); off = hypot(nx, nz); x = x0; z = z0 } else { const mx = (F[0] + B[0]) / 2, mz = (F[1] + B[1]) / 2; nx = mx - x; nz = mz - z; off = hypot(nx, nz); if (hypot(F[0] - B[0], F[1] - B[1]) > 0.1) turn += clamp(wrap(atan2(F[0] - B[0], F[1] - B[1]) - turn), -dt * 9, dt * 9); x = mx; z = mz }
    if (off > 1e-4) {
      nx /= off; nz /= off; const { p } = bump ?? {}, v = this.u * nx + this.w * nz - (p?.u ? p.u * nx + p.w * nz : 0), back = this.tyre ? 0.85 : p ? 0.5 : k.bounce
      if (v < 0) { const j = -v * (1 + back) * (p?.weight ? p.weight / (p.weight + k.weight) * 1.2 : 1); this.u += nx * j; this.w += nz * j; if (-v > 0.8) { this.hit = -v; this.hitAt = [x - nx * WIDE, z - nz * WIDE]; if (p) { this.hitBy = p; p.hit?.(this, nx, nz, -v) } else this.hitBy = null } }
    }
    this.x = x; this.z = z; this.turn = wrap(turn)
    // ---- up and down: along the ground, off its edge, and down again
    const low = (land.ground(x + a * AXLE, z + b * AXLE) + land.ground(x - a * AXLE, z - b * AXLE)) / 2
    if (this.up > 0.3 && this.air > 0 || low < y - 0.05) { this.up -= FALL * dt; this.y = y + this.up * dt; this.air += dt; if (this.y <= low) { this.fell = -this.up; this.y = low; this.up = 0; this.air = 0 } } else { this.up = clamp((low - y) / max(dt, 1e-3), -4, 3.4) * 1.25; this.y = low; this.air = 0 }
    this.along = this.u * sin(this.turn) + this.w * cos(this.turn); this.speed = hypot(this.u, this.w); this.rose = this.air > 0 ? clamp(this.up * 0.09, -0.3, 0.34) : atan2(land.ground(x + a * AXLE, z + b * AXLE) - land.ground(x - a * AXLE, z - b * AXLE), AXLE * 2); this.steer += (clamp(l > 0.06 ? d * 0.8 : 0, -0.55, 0.55) - this.steer) * (1 - exp(-dt * 12)); this.stuck = l > 0.5 && this.speed < 0.35 ? this.stuck + dt : 0; return this
  }
  /** Up a little, and down again: the horn does that. */
  hop(v = 2.3) { if (this.air > 0) return false; this.up = v; this.air = 0.001; this.y += 0.001; return true }
  /** Round and round: somebody left something slippery there. */
  slide(turns = 1.5, way = this.yaw < 0 ? -1 : 1) { if (this.spin) return false; this.spin = way * turns * PI * 2; this.oil = 0.4; return true }
}
/** Drives by itself along points [x, z] and stops at the last one: where to press → [x, z]. */
export class Pilot {
  constructor(points, { slow = true, near = 0.3 } = {}) { Object.assign(this, { l: points.map(p => [...p]), slow, near, over: false, best: 1e9, waits: 0 }) }
  go(dt, { x, z, along = 0 }) {
    const { l } = this; while (l.length > 1 && hypot(l[0][0] - x, l[0][1] - z) < 0.55 + min(0.5, abs(along) * 0.1)) l.shift(); const [a, b] = l[0], d = hypot(a - x, b - z), last = l.length === 1; let rest = d; for (let i = 1; i < l.length; i++) rest += hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])
    if (last && d < this.near) { this.over = true; return [0, 0] } if (rest < this.best - 0.05) { this.best = rest; this.waits = 0 } else if ((this.waits += dt) > 2.2) { this.over = this.gaveUp = true; return [0, 0] } const k = this.slow ? clamp(rest / 1.6, 0.24, 1) : 1; return [(a - x) / max(d, 1e-3) * k, (b - z) / max(d, 1e-3) * k]
  }
}
