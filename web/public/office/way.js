// SPDX-License-Identifier: Apache-2.0
// How somebody gets from one place in the tower to another: around the tables of a room, out through its front, along the walk
// around the open middle, and between floors in a turn through the open middle, on the two free spirals beside the slide.
//   ways.go(from, to) → a Trip            from, to: { floor, x, z, place }   (place: the room it is in, or null for the walk)
//   ways.around(place, x, z, n) → free places to stand near a point of a room, with the way in already known
import * as T from 'three/webgpu'
import { EDGE, FH, MID, SLIDE, WALK, bridgeAngle, postAt } from './plan.js'
import { inTower } from './where.js'
const { sin, cos, atan2, hypot, abs, max, min, PI, floor, round, exp, ceil } = Math, TAU = PI * 2, wrap = a => a - floor(a / TAU + 0.5) * TAU, smooth = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t
const CELL = 0.22, WIDE = 0.27, RING = 5.86, DOOR = new Set(['meet', 'server', 'studio', 'lab'])
// One kind of room as a net of small squares: which are free, and from each the next one on the way out.
class Net {
  constructor(half, hard, door) {
    const W = EDGE * sin(half) + 0.3, x0 = this.x0 = -W, z0 = this.z0 = MID - EDGE - 0.1, nx = this.nx = ceil(2 * W / CELL), nz = this.nz = ceil((MID - WALK * cos(half) + 0.9 - z0) / CELL), n = nx * nz, free = this.free = new Uint8Array(n), next = this.next = new Int32Array(n).fill(-1), long = this.long = new Float32Array(n).fill(1e9); this.half = half; this.hard = hard; this.door = door; let line = []
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + 0.5) * CELL, z = z0 + (j + 0.5) * CELL, k = j * nx + i; if (!this.open(x, z)) continue; free[k] = 1; const r = hypot(x, MID - z); if (r < WALK - 0.1) { long[k] = 0; next[k] = k; line.push(k) } }
    // from the front of the room inwards, the nearest first
    const step = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]]; while (line.length) { const more = []; for (const k of line) { const i = k % nx, j = floor(k / nx); for (const [a, b, l] of step) { const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= nx || J >= nz) continue; const q = J * nx + I; if (!free[q] || l > 1 && !(free[j * nx + I] && free[J * nx + i])) continue; const d = long[k] + l; if (d < long[q] - 1e-4) { long[q] = d; next[q] = k; more.push(q) } } } line = more }
  }
  // may somebody stand here?
  open(x, z, wide = WIDE) {
    const w = MID - z, r = hypot(x, w), a = atan2(x, w); if (r < WALK - 0.5 || r > EDGE - 0.3 - wide || abs(a) > this.half - (0.1 + wide) / r) return false; if (this.door && r < WALK + 0.45 && abs(a) * r > 0.3) return false
    for (const [bx, bz, hx, hz, t = 0, high = 1] of this.hard) { if (high < 0.2) continue; const ct = cos(t), st = sin(t), dx = x - bx, dz = z - bz; if (abs(dx * ct - dz * st) < hx + wide && abs(dx * st + dz * ct) < hz + wide) return false } return true
  }
  at(k) { return [this.x0 + (k % this.nx + 0.5) * CELL, this.z0 + (floor(k / this.nx) + 0.5) * CELL] }
  // the nearest square from which one gets out
  near(x, z, far = 1.7) { const I = floor((x - this.x0) / CELL), J = floor((z - this.z0) / CELL), R = ceil(far / CELL); let best = -1, d = far * far; for (let j = max(0, J - R); j <= min(this.nz - 1, J + R); j++) for (let i = max(0, I - R); i <= min(this.nx - 1, I + R); i++) { const k = j * this.nx + i; if (this.next[k] < 0) continue; const [a, b] = this.at(k), q = (a - x) ** 2 + (b - z) ** 2; if (q < d) { d = q; best = k } } return best }
  clear(a, b) { const l = hypot(b[0] - a[0], b[1] - a[1]), n = ceil(l / 0.12); for (let i = 1; i < n; i++) if (!this.open(mix(a[0], b[0], i / n), mix(a[1], b[1], i / n), WIDE - 0.05)) return false; return true }
  // from a point of the room to its front, as few straight pieces as possible
  out(x, z) {
    let k = this.near(x, z); if (k < 0) return [[x, z]]; const l = [[x, z]]; for (let i = 0; i < 4000; i++) { l.push(this.at(k)); if (this.next[k] === k) break; k = this.next[k] }
    const o = [l[0]]; let i = l.length > 1 ? 1 : 0; if (i) o.push(l[1]); while (i < l.length - 1) { let j = l.length - 1; while (j > i + 1 && !this.clear(l[i], l[j])) j--; o.push(l[j]); i = j } return o
  }
}
export class Ways {
  constructor(tower) { this.tower = tower; this.nets = new Map() }
  net(place) { let n = this.nets.get(place.kind); if (!n) this.nets.set(place.kind, n = new Net(place.data[8], this.tower.kinds[place.kind].info?.hard ?? [], DOOR.has(place.kind))); return n }
  // a point of the world in the frame of a room
  local(place, x, z) { const c = cos(place.A), s = sin(place.A); return [x * s - z * c, x * c + z * s + MID] }
  ground(place, x, z) { return this.tower.kinds[place.kind].info?.ground?.(x, z) ?? 0 }
  // n free places around a point (x, z in the room), at least `off` from it and from each other, the nearest first
  around(place, x, z, n, { off = 0.95, from = 0.8, taken = [], prefer = null } = {}) {
    const net = this.net(place), all = []; for (let k = 0; k < net.next.length; k++) if (net.next[k] >= 0) { const [a, b] = net.at(k), d = hypot(a - x, b - z); if (d >= from && d < 6 && hypot(a, MID - b) > WALK + 0.35) all.push([d + (prefer ? 0.5 * hypot(a - prefer[0], b - prefer[1]) : 0), a, b]) } all.sort((p, q) => p[0] - q[0])
    const got = []; for (const [, a, b] of all) { if (got.length >= n) break; if ([...got, ...taken].every(q => hypot(q[0] - a, q[1] - b) >= off)) got.push([a, b]) } return got
  }
  // ---- the whole way
  go(from, to, { hurry = 1 } = {}) {
    const P = [], add = (x, y, z, place, how = 'walk') => P.push({ x, y, z, place, how }), inside = (place, l) => { for (const [x, z] of l) { const v = inTower(place.A, place.floor, x, this.ground(place, x, z), z); add(v.x, v.y, v.z, hypot(x, MID - z) > WALK ? place : null) } }
    const ringTo = (f, a, b) => { const d = wrap(b - a), n = ceil(abs(d) / 0.2); for (let i = 1; i <= n; i++) { const q = a + d * i / n; add(-cos(q) * RING, f * FH, -sin(q) * RING, null) } }, angle = q => atan2(-q.z, -q.x)
    if (from.place && from.place === to.place) { const p = from.place, net = this.net(p), a = this.local(p, from.x, from.z), b = this.local(p, to.x, to.z); inside(p, net.clear(a, b) ? [a, b] : this.across(net, a, b)); return new Trip(P, hurry) }
    add(from.x, from.floor * FH + (from.y ?? 0), from.z, from.place); if (from.place) { P.length = 0; inside(from.place, this.net(from.place).out(...this.local(from.place, from.x, from.z))) }
    const end = to.place ? this.net(to.place).out(...this.local(to.place, to.x, to.z)).reverse() : [], a0 = angle(P.at(-1)), door = to.place ? inTower(to.place.A, to.floor, end[0][0], 0, end[0][1]) : { x: to.x, z: to.z }, a1 = angle(door)
    if (from.floor !== to.floor) {
      // through the open middle: take-off and landing where a free spiral passes. In very high towers only the ends are slow
      const lane = (f, side) => bridgeAngle(0) + side * PI / 2 + f * SLIDE.turn, up = to.floor > from.floor ? 1 : -1, s0 = from.floor + 0.32, s1 = to.floor + (up > 0 ? 0.42 : 0.32), side = [1, -1].sort((p, q) => abs(wrap(lane(s0, p) - a0)) + abs(wrap(lane(s1, p) - a1)) - abs(wrap(lane(s0, q) - a0)) - abs(wrap(lane(s1, q) - a1)))[0]; let b0 = lane(s0, side), b1 = lane(s1, side)
      // (not over the post with the red button)
      for (const [f, set] of [[from.floor, v => { b0 += v }], [to.floor, v => { b1 += v }]]) { const d = wrap((f === from.floor ? b0 : b1) - postAt(f)); if (abs(d) < 0.12) set(d < 0 ? -0.12 : 0.12) }
      ringTo(from.floor, a0, b0); add(-cos(b0) * 5.2, from.floor * FH, -sin(b0) * 5.2, null); add(-cos(b0) * 4.5, from.floor * FH + 1.25, -sin(b0) * 4.5, null, 'fly'); const n = abs(s1 - s0), m = ceil(n * 9); for (let i = 0; i <= m; i++) { const s = mix(s0, s1, i / m), a = lane(s, side), e = min(1, min(i, m - i) / 3), r = mix(3.95, 3.1, smooth(e)); add(-cos(a) * r, s * FH, -sin(a) * r, null, 'fly') } add(-cos(b1) * 4.5, to.floor * FH + 1.25, -sin(b1) * 4.5, null, 'fly'); add(-cos(b1) * 5.25, to.floor * FH, -sin(b1) * 5.25, null, 'fly'); ringTo(to.floor, b1, a1)
    } else ringTo(from.floor, a0, a1)
    if (to.place) inside(to.place, end); else add(to.x, to.floor * FH, to.z, null); return new Trip(P, hurry)
  }
  // from one place of a room to another around the tables, without going out: along both ways out, as soon as they see each other
  across(net, a, b) { const p = net.out(...a), q = net.out(...b); for (let i = 0; i < p.length; i++) for (let j = 0; j < q.length; j++) if (net.clear(p[i], q[j])) return [...p.slice(0, i + 1), ...q.slice(0, j + 1).reverse()]; return [...p, ...q.reverse()] }
}
// One way, walked: step(dt) moves on, then at, turn, how ('walk' | 'fly') and place say where one is. If the goal is where one already stands (two pets
// that meet, and one of them is there), only one point is left: it stands there twice then, so whoever asks for the way finds one, without a length.
export class Trip {
  constructor(points, hurry) {
    const P = this.P = points.filter((p, i) => !i || hypot(p.x - points[i - 1].x, p.y - points[i - 1].y, p.z - points[i - 1].z) > 0.02), L = this.L = [0]; this.over = P.length < 2; while (P.length < 2) P.push({ x: 0, y: 0, z: 0, place: null, how: 'walk', ...P[0] }); let walk = 0, fly = 0; for (let i = 1; i < P.length; i++) { const l = hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y, P[i].z - P[i - 1].z); L.push(L[i - 1] + l); if (P[i].how === 'fly') fly += l; else walk += l }
    this.long = L.at(-1); this.s = 0; this.i = 1; this.at = new T.Vector3(P[0].x, P[0].y, P[0].z); this.ahead = new T.Vector3(); this.turn = null; this.v = 0; this.how = 'walk'; this.place = P[0].place
    // a long way is run, a long flight goes fast
    this.pace = min(4.2, max(1.7, walk / 7)) * hurry; this.wing = max(6.5, fly / 3.2) * hurry
  }
  point(s, out) { const { P, L } = this; let i = this.i; while (i < L.length - 1 && L[i] < s) i++; while (i > 1 && L[i - 1] > s) i--; const k = L[i] > L[i - 1] ? min(1, max(0, (s - L[i - 1]) / (L[i] - L[i - 1]))) : 1, a = P[i - 1], b = P[i]; out.set(mix(a.x, b.x, k), mix(a.y, b.y, k), mix(a.z, b.z, k)); return i }
  step(dt) {
    if (this.over) return; const fly = this.P[this.i].how === 'fly', rest = this.long - this.s, want = fly ? this.wing : min(this.pace, 0.7 + rest * 2.2); this.v += (want - this.v) * (1 - exp(-dt * (fly ? 3.5 : 7))); this.s = min(this.long, this.s + this.v * dt); this.i = this.point(this.s, this.at); const p = this.P[this.i]; this.how = p.how; this.place = p.place ?? null
    this.point(min(this.long, this.s + (fly ? 1.4 : 0.45)), this.ahead); const x = this.ahead.x - this.at.x, z = this.ahead.z - this.at.z; if (hypot(x, z) > 0.03) { const a = atan2(x, z); this.turn = this.turn === null ? a : this.turn + wrap(a - this.turn) * (1 - exp(-dt * (fly ? 8 : 9))) } this.climb = fly ? atan2(this.ahead.y - this.at.y, max(0.1, hypot(x, z))) : 0; if (this.s >= this.long - 1e-3) this.over = true
  }
}
export { RING, round }
