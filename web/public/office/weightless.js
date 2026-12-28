// No weight. Every robot, chair, cup and book is a round body that goes on the way it goes until it meets something: a wall, a
// shelf, another one, or you. You fly with the rockets on your back, take hold of anything and throw it, and it throws you back.
import * as T from 'three/webgpu'
import { Fn, cameraPosition, cos as cos_, dot, mix, normalize, normalWorld, positionGeometry, positionLocal, positionWorld, pow, sin as sin_, varying, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { GAP, PITCH } from './apart.js'
import { hex } from './kit.js'
import { clamp, wrap } from './me.js'
import { CEIL, EDGE, FH, KINDS, MID, SLIDE, VOID, WALK, bridgeAngle, gateAngle } from './plan.js'
import { inTower } from './things.js'
const { sin, cos, atan2, hypot, abs, max, min, exp, PI, sqrt, sign, floor } = Math, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const smooth_ = k => { const t = max(0, min(1, k)); return t * t * (3 - 2 * t) }, mod = (a, n) => a - floor(a / n) * n, dice = (i, k) => { const x = sin(i * 127.1 + k * 311.7) * 43758.5453; return x - floor(x) }
// what a floor is made of, seen from the side: [from the middle: near, far; from the boards: low, high]
const SLAB = [VOID, EDGE + 0.3, -0.95, 0], LID = [VOID, EDGE + 0.24, CEIL, CEIL + 0.68], GLASS = [EDGE - 0.12, EDGE + 0.24, -0.5, CEIL + 0.3], FENCE = [VOID + 0.02, VOID + 0.1, 0, 0.78], OPEN = new Set(['meet', 'server', 'studio', 'lab'])
const DOES = [['airplane', 0.9, 'joy'], ['cheer', 0.8, 'excited'], ['idle', 0.6, 'wonder'], ['wave', 0.8, 'happy'], ['type', 1, 'focus'], ['dance', 0.8, 'joy'], ['hold', 0.7, 'surprised'], ['sit', 0.6, 'content'], ['idle', 0.4, 'asleep'], ['complain', 0.8, 'surprised'], ['airplane', 1.1, 'excited']]
const BELT = [['sheet', 18], ['book', 10], ['plane', 8], ['cup', 8], ['drop', 7], ['chair', 8], ['pillow', 8], ['donut', 6], ['plant', 8], ['lamp', 8], ['laptop', 6], ['ball', 4], ['stool', 4], ['armchair', 5], ['bag', 5], ['table', 3]], CLOTH = ['#c9553f', '#3f7f8a', '#d9a441', '#6d8f5a', '#8a5a9c', '#d98ba0', '#e9e0cf'].map(hex)
const MASS = { plant: 0.3, lamp: 0.12, laptop: 0.1, cup: 0.05, book: 0.08, sheet: 0.01, drop: 0.05, donut: 0.03, plane: 0.01, ball: 0.12, pot: 0.35 }
export class Weightless {
  constructor(s) {
    Object.assign(this, { s, on: false, t: 0, held: null, extra: [], sets: [null, null, null], big: [], small: [], aim: null, n: V(), deep: 0 }); this.c = V(); this.v = V(); this.q = new T.Quaternion(); this.q2 = new T.Quaternion(); this.a = V(); this.b = V(); this.M = new T.Matrix4(); this.burn = 0; this.jets(); this.ring()
  }
  // ---- walls. Pushes the ball at p (as wide as R, in the frame of the standing tower) out of everything hard on floor f.
  // Then this.n says which way the hardest push went and this.deep how far.
  push(p, x, y, z, d) { p.x += x * d; p.y += y * d; p.z += z * d; if (d > this.deep) { this.deep = d; this.n.set(x, y, z) } }
  solid(p, R, f) {
    this.deep = 0; const { me } = this.s.game, F = this.s.tower.floors, base = f * FH, roof = f === F; if (p.y - base > FH + R + 0.7 || p.y - base < -1 - R) return false
    const ring = (b, k = 1) => {
      const r = hypot(p.x, p.z) || 1e-4, h = p.y - base, dr = r < b[0] ? r - b[0] : r > b[1] ? r - b[1] : 0, dh = h < b[2] ? h - b[2] : h > b[3] ? h - b[3] : 0, l = hypot(dr, dh), W = R * k; if (l >= W) return; const ux = p.x / r, uz = p.z / r
      if (l > 1e-5) this.push(p, ux * dr / l, dh / l, uz * dr / l, W - l); else { const e = [r - b[0], b[1] - r, h - b[2], b[3] - h], i = e.indexOf(min(...e)); this.push(p, i === 0 ? -ux : i === 1 ? ux : 0, i === 2 ? -1 : i === 3 ? 1 : 0, i === 0 ? -uz : i === 1 ? uz : 0, e[i] + W) }
    }
    ring(SLAB); if (!roof) { ring(LID); ring(GLASS); ring(FENCE, 0.8) }
    let r = hypot(p.x, p.z), h = p.y - base, a = atan2(-p.z, -p.x)
    if (r < VOID && !roof && h > -0.7 && h < FH) {
      // the glass of the lift, the channel of the slide, the bridge
      if (r > 0.75) { if (r < 1.14 + R) { const d = 1.14 + R - r; this.push(p, p.x / r, 0, p.z / r, d) } } else { const most = max(0.03, 0.94 - R); if (r > most) this.push(p, -p.x / r, 0, -p.z / r, r - most) }
      const g = mod(a - gateAngle(f), TAU); if (g < SLIDE.turn && r > 1.5) { const y = p.y - (base + g / SLIDE.turn * FH + SLIDE.lift), dr = r - SLIDE.r, l = hypot(dr, y * 0.9), W = R + SLIDE.bore; if (l < W && l > 1e-3) this.push(p, p.x / r * dr / l, y / l, p.z / r * dr / l, W - l) }
      const b = bridgeAngle(f), c = cos(b), n = sin(b), u = -(p.x * c + p.z * n), v = p.x * n - p.z * c; if (u > 0.9) { const du = u < 1.1 ? u - 1.1 : 0, dv = abs(v) > 0.52 ? v - sign(v) * 0.52 : 0, dy = h > 0 ? h : h < -0.22 ? h + 0.22 : 0, l = hypot(du, dv, dy); if (l < R) { if (l > 1e-4) { const x = -(du / l), t = dv / l; this.push(p, x * c + t * n, dy / l, x * n - t * c, R - l) } else this.push(p, 0, h > -0.11 ? 1 : -1, 0, R + 0.11) } }
    } else if (r > WALK - R && r < EDGE + 0.3 + R && h > -0.1 && h < CEIL + 0.1) {
      const q = me.room(f, a), half = q.data[8]; if (!roof) for (const s of [-1, 1]) {
        const w = q.A + s * half, e = wrap(a - w), u = r * cos(e), v = r * sin(e), du = u < WALK ? WALK - u : 0, l = hypot(du, v), W = R + 0.07; if (u > 0 && l < W && l > 1e-4) { const c = cos(w), n = sin(w), x = du / l, t = v / l; this.push(p, c * x + n * t, 0, n * x - c * t, W - l); r = hypot(p.x, p.z); a = atan2(-p.z, -p.x) }
      }
      if (OPEN.has(q.kind)) { const d = r - WALK - 0.06; if (abs(d) < R + 0.04 && (abs(wrap(a - q.A)) * r > 0.6 || h > 2.6)) { const k = d < 0 ? -1 : 1; this.push(p, p.x / r * k, 0, p.z / r * k, R + 0.04 - abs(d)) } }
      const c = cos(q.A), n = sin(q.A), { info } = this.s.tower.kinds[q.kind]; if (info.ground) { const y = info.ground(p.x * n - p.z * c, p.x * c + p.z * n + MID), d = y + R - (p.y - base); if (y && d > 0 && d < 0.7) this.push(p, 0, 1, 0, d) } for (const [bx, bz, hx, hz, t = 0, high = 1] of info.hard) {
        const X = p.x * n - p.z * c - bx, Z = p.x * c + p.z * n + MID - bz; if (X * X + Z * Z > (hx + hz + R) ** 2) continue; const ct = cos(t), st = sin(t), u = X * ct - Z * st, v = X * st + Z * ct, y = p.y - base, du = abs(u) > hx ? u - sign(u) * hx : 0, dv = abs(v) > hz ? v - sign(v) * hz : 0, dy = y > high ? y - high : 0, l = hypot(du, dv, dy); if (l >= R) continue
        let nu = 0, nv = 0, ny = 0, d; if (l > 1e-4) { nu = du / l; nv = dv / l; ny = dy / l; d = R - l } else { const e = [hx - abs(u), hz - abs(v), high - y], i = e.indexOf(min(...e)); d = e[i] + R; if (i === 0) nu = sign(u) || 1; else if (i === 1) nv = sign(v) || 1; else ny = 1 }
        const x = nu * ct + nv * st, z = -nu * st + nv * ct; this.push(p, z * c + x * n, ny, -x * c + z * n, d)
      }
    }
    return this.deep > 0
  }
  // may the eye be here?
  free(x, y, z) { const p = this.b.set(x, y, z); return !this.solid(p, 0.16, this.s.tower.home) }
  // ---- bodies
  body(o) { return { v: V(), w: V(), c: V(), q: new T.Quaternion(), r: 0.3, m: 0.3, s: 0, wait: 0, ...o } }
  // soft: it stands where it stands and begins to rise; otherwise it has been in the air for a while
  robot(p, soft) {
    const pet = p.pet, tall = (pet ? 0.3 : 0.7) * (p.size ?? 1), b = p.fly = this.body({ p, floor: p.floor, tall, r: pet ? 0.3 : 0.5, m: pet ? 0.4 : 1, s: p.id * 0.618 % 1 }), i = p.id, d = DOES[i % DOES.length]
    b.was = { at: p.at.clone(), lean: p.lean ?? null, clip: p.clip, speed: p.speed, mood: p.mood, turn: p.turn }; if (p.lean) b.q.copy(p.lean); else b.q.setFromAxisAngle(this.a.set(0, 1, 0), p.turn); b.c.copy(p.at).add(this.a.set(0, tall, 0).applyQuaternion(b.q))
    this.begins(b, i, soft, 1.35, 0.5); if (!pet) { p.mood = d[2]; p.clip = d[0]; p.speed = d[1] * (0.85 + dice(i, 9) * 0.3) } else p.clip = 'jump'; if (p.robot) { p.robot.play(p.clip, { speed: p.speed }); p.robot.feel(p.mood) } return b
  }
  thing(q, soft, i) { const { size } = this.s.things, z = size[q.what], b = q.fly = this.body({ thing: q, floor: q.place.floor, off: z.y, r: z.r, m: MASS[q.what] ?? 0.4, s: q.seed, q: q.spin }); b.c.copy(q.at).add(this.a.set(0, z.y, 0).applyQuaternion(b.q)); this.begins(b, i, soft, 1.7, 1.1); return b }
  begins(b, i, soft, high, wild) {
    b.w.set(dice(i, 1) - 0.5, dice(i, 2) - 0.5, dice(i, 3) - 0.5).multiplyScalar(soft ? wild * 1.1 : wild); if (soft) { b.v.set((dice(i, 4) - 0.5) * 0.2, 0.22 + 0.4 * dice(i, 5), (dice(i, 6) - 0.5) * 0.2); b.wait = dice(i, 7) * 0.9; return }
    b.v.set((dice(i, 4) - 0.5) * 0.3, (dice(i, 5) - 0.5) * 0.24, (dice(i, 6) - 0.5) * 0.3); b.c.y += 0.2 + high * dice(i, 7); const a = this.a.set(dice(i, 8) - 0.5, (dice(i, 10) - 0.5) * 0.6, dice(i, 11) - 0.5).normalize(); b.q.premultiply(this.q2.setFromAxisAngle(a, dice(i, 12) ** 1.4 * 2.7)); for (let k = 0; k < 3; k++) this.solid(b.c, b.r, b.floor)
  }
  // papers, balls of coffee, doughnuts and cups that nobody has to look after, around the open middle of three floors
  loose(f) {
    if (f < 0 || f >= this.s.tower.floors) return null; const n = phone ? 0.5 : 1, l = [], hues = ['#fbf6ea', '#ffe08a', '#ffc2c8', '#c9e8ff', '#d7f2cf'].map(hex), sorts = [['sheet', 14], ['drop', 9], ['donut', 6], ['cup', 4], ['plane', 4], ['ball', 2]]
    for (const [what, many] of sorts) for (let k = 0; k < many * n; k++) { const i = f * 91 + l.length * 7.3 + 5, r = 1.9 + 6.4 * sqrt(dice(i, 1)), a = dice(i, 2) * TAU, z = this.s.things.size[what], b = this.body({ what, floor: f, off: z.y, r: z.r, m: MASS[what], s: dice(i, 3), big: what === 'drop' ? 0.45 + 1.1 * dice(i, 4) ** 2 : 1, record: new Float32Array(16), hue: what === 'sheet' ? hues[floor(dice(i, 5) ** 2 * 5)] : what === 'ball' ? hex('#e8763a') : [0.86, 0.84, 0.8] }); b.r *= b.big; b.c.set(-cos(a) * r, f * FH, -sin(a) * r); this.begins(b, i, false, 2.7, 0.9); l.push(b) }
    // and far around the glass, like the ring of a planet, what the take-off took along
    for (const [what, many] of BELT) for (let k = 0; k < many * (phone ? 0.5 : 1); k++) {
      const i = f * 57 + l.length * 5.9 + 3, z = this.s.things.size[what], a = dice(i, 2) * TAU, r = 18.2 + 8 * dice(i, 1) ** 1.25, b = this.body({ what, floor: f, off: z.y, r: z.r, m: MASS[what] ?? 0.4, s: dice(i, 3), out: true, big: what === 'drop' ? 0.7 + 1.9 * dice(i, 4) ** 2 : 1, record: new Float32Array(16), hue: what === 'sheet' ? hues[floor(dice(i, 5) ** 2 * 5)] : what === 'cup' || what === 'plane' ? [0.86, 0.84, 0.8] : CLOTH[floor(dice(i, 5) * 7)] })
      b.r *= b.big; b.c.set(-cos(a) * r, f * FH + 1.6 + (dice(i, 6) + dice(i, 7) - 1) * 3.7, -sin(a) * r); b.q.setFromAxisAngle(this.a.set(dice(i, 8) - 0.5, dice(i, 9) - 0.5, dice(i, 10) - 0.5).normalize(), dice(i, 11) * 6); b.w.set(dice(i, 12) - 0.5, dice(i, 13) - 0.5, dice(i, 14) - 0.5).multiplyScalar(0.9); b.v.set(sin(a) * 0.5, 0, -cos(a) * 0.5); l.push(b)
    }
    l.floor = f; return l
  }
  // papers, a cup, a doughnut that rise from where you are when the engines stop
  rising(c, a) { const f = this.s.tower.home, l = this.sets[mod(f, 3)] ??= Object.assign([], { floor: f }), n = l.length; ['sheet', 'sheet', 'cup', 'sheet', 'donut', 'sheet', 'drop', 'sheet', 'sheet', 'plane', 'sheet', 'drop', 'sheet'].forEach((what, k) => { const z = this.s.things.size[what], i = k * 5.3 + 2, u = 1.9 * (dice(i, 1) - 0.62), v = (dice(i, 2) - 0.5) * 3.4, r = hypot(c.x, c.z) + u, w = a + v / r, b = this.body({ what, floor: f, off: z.y, r: z.r, m: MASS[what], s: dice(i, 3), big: 1, record: new Float32Array(16), hue: what === 'sheet' ? (k % 4 === 1 ? hex('#ffe08a') : hex('#fbf6ea')) : [0.86, 0.84, 0.8] }); b.c.set(-cos(w) * r, f * FH + 0.35 + 0.9 * dice(i, 4), -sin(w) * r); this.begins(b, i, true, 0, 1.6); b.v.multiplyScalar(1.3); b.wait *= 0.4; l.push(b) }); return n }
  // ---- it begins, it ends
  begin(soft = false) { if (this.on) return; const { people, lift, tower } = this.s, { home } = tower; this.on = true; this.soft = soft ? home : -1; this.t = 0; people.staff?.still(true); people.flying = true; lift.away = true; this.sets = [null, null, null]; for (const p of people.all) if (!p.you && !p.remote && p.floor === home) this.back_(this.robot(p, soft)) }
  end() { this.chase = null; 
    if (!this.on) return; this.on = false; this.drop(); const { people, lift, things } = this.s; people.flying = false; lift.away = false; this.extra.length = 0; this.burn = 0; this.power.value = 0; this.aim = null
    for (const p of people.all) if (p.fly) { const { was } = p.fly; p.at.copy(was.at); p.lean = was.lean; Object.assign(p, { clip: was.clip, speed: was.speed, mood: was.mood, turn: was.turn, fly: null }); if (!p.lean) delete p.lean } for (const r of people.pool) if (r.who) people.free(r); people.t = 0; people.staff?.still(false)
    for (const l of things.rooms.values()) for (const q of l) if (q.fly) { q.size = 1; q.at.copy(q.home); q.spin.copy(q.rest); q.fly = null } things.changed = true; setTimeout(() => { if (!this.on) things.changed = false }, 200)
  }
  turn(b, dt) { const { w, q } = b, l = w.length(); if (l > 1e-4) q.premultiply(this.q2.setFromAxisAngle(this.a.copy(w).divideScalar(l), l * dt)) }
  move(b, dt) {
    if (b.out) {
      // in the ring around the tower: slowly on its way, and always back to it
      const { c, v, w } = b, r = hypot(c.x, c.z) || 1, h = c.y - b.floor * FH - 1.6, x = c.x / r, z = c.z / r, k = 1 - exp(-dt * 0.12), far = r > 30 ? r - 30 : r < 18 ? r - 18 : 0, off = abs(h) > 4.6 ? h - sign(h) * 4.6 : 0; v.x += (-z * 0.42 - v.x) * k - x * far * 0.6 * dt; v.z += (x * 0.42 - v.z) * k - z * far * 0.6 * dt; v.y += -v.y * k - off * 0.6 * dt + sin(this.t * 0.23 + b.s * 40) * 0.02 * dt; w.multiplyScalar(exp(-dt * 0.05)); c.addScaledVector(v, dt); this.turn(b, dt)
      if (r < EDGE + 1.2 + b.r && this.solid(c, b.r, b.floor)) { const { n } = this, i = v.dot(n); if (i < 0) { v.addScaledVector(n, -i * 1.6); if (i < -1.6) this.s.noise?.bump(-i, c, null) } } if (w.lengthSq() > 30) w.setLength(5.4); return
    }
    if (b.wait > 0) { b.wait -= dt; return } const { c, v, w } = b, t = this.t, o = b.s * 40, base = b.floor * FH, h = c.y - base; v.x += sin(t * 0.31 + o) * 0.03 * dt; v.y += sin(t * 0.23 + o * 1.7) * 0.03 * dt; v.z += sin(t * 0.27 + o * 2.3) * 0.03 * dt; if (h > CEIL + 1.6) v.y -= 0.5 * dt; else if (h < -1.9) v.y += 0.5 * dt
    const k = exp(-dt * (0.1 + 0.05 * v.length())); v.multiplyScalar(k); w.multiplyScalar(exp(-dt * 0.12)); c.addScaledVector(v, dt); this.turn(b, dt)
    if (this.solid(c, b.r, b.floor)) { const { n } = this, i = v.dot(n); if (i < 0) { v.addScaledVector(n, -i * 1.55); w.add(this.a.crossVectors(n, v).multiplyScalar(min(1.2, 0.35 / b.r))); if (i < -1.6) this.s.noise?.bump(-i, c, b.p) } }
    if (w.lengthSq() > 30) w.setLength(5.4)
  }
  // two of them meet
  meet(a, b) { const d = this.b.copy(a.c).sub(b.c), R = a.r + b.r, l2 = d.lengthSq(); if (!(l2 < R * R) || l2 < 1e-8) return 0; const l = sqrt(l2), M = a.m + b.m; d.divideScalar(l); a.c.addScaledVector(d, (R - l) * b.m / M); b.c.addScaledVector(d, -(R - l) * a.m / M); const v = this.a.copy(a.v).sub(b.v).dot(d); if (v >= 0) return 0; const j = -1.5 * v / (1 / a.m + 1 / b.m); a.v.addScaledVector(d, j / a.m); b.v.addScaledVector(d, -j / b.m); b.w?.add(this.a.set(d.z, d.y * 0.3, -d.x).multiplyScalar(min(2, -v * 0.5))); return -v }
  update(dt) {
    this.t += dt; this.extra.length = 0; this.mark(dt); if (!this.on) return; const { s } = this, { tower, things, people, game } = s, { home } = tower, { me } = game, { big, small } = this; big.length = small.length = 0; things.changed = true
    for (const p of people.all) { if (p.you) continue; if (p.remote) { if (p.fly) { p.fly = null; delete p.lean } continue } const here = p.floor === home; if (!here && !tower.looks[p.floor]) continue; const fresh = !p.fly, b = p.fly ?? this.robot(p, false); if (here) { if (b !== this.held) this.move(b, dt); big.push(b) } else if (abs(p.floor - home) < 4) { this.turn(b, dt); this.back_(b) } else if (fresh) this.back_(b) }
    let i = 1; for (const p of tower.byFloor[home]) if (p.room) for (const q of things.of(p)) { const b = q.fly ?? this.thing(q, home === this.soft, ++i * 1.7 + p.id); if (b !== this.held) this.move(b, dt); (b.r > 0.28 ? big : small).push(b) }
    if (home !== this.soft) this.soft = -1
    for (const p of tower.near) if (p.floor !== home && p.room) for (const q of things.of(p)) if (!q.fly) this.back_(this.thing(q, false, ++i * 1.7 + p.id))
    for (const f of [home - 1, home, home + 1]) { const k = mod(f, 3); if (this.sets[k]?.floor !== f) this.sets[k] = this.loose(f) } for (const l of this.sets) if (l) for (const b of l) { if (l.floor === home) { if (b !== this.held) this.move(b, dt); (b.r > 0.28 ? big : small).push(b) } else { if (b.out) { const k = dt * 0.018, x = b.c.x, z = b.c.z; b.c.x = x - z * k; b.c.z = z + x * k } this.turn(b, dt) } }
    for (let a = 0; a < big.length; a++) for (let b = a + 1; b < big.length; b++) if (abs(big[a].c.y - big[b].c.y) < 1.1) this.meet(big[a], big[b]); if (this.me) this.touch(dt, big, small)
    for (const b of big) this.back_(b); for (const b of small) this.back_(b); for (const l of this.sets) if (l) for (const b of l) this.show(b); this.hoops(dt)
  }
  // from the body back to what is drawn
  back_(b) { if (b.p) { const { p } = b; p.lean ??= new T.Quaternion(); if (p.lean === b.was.lean) p.lean = p.lean.clone(); p.lean.copy(b.q); p.at.copy(b.c).sub(this.a.set(0, b.tall, 0).applyQuaternion(b.q)) } else if (b.thing) b.thing.at.copy(b.c).sub(this.a.set(0, b.off * (b.scale ?? 1), 0).applyQuaternion(b.q)) }
  show(b) { const { tower, camera } = this.s, o = this.b.copy(b.c), d = tower.driftNow(b.floor, o).distanceTo(camera.position); if (d > (b.r < 0.12 ? 26 : b.out ? 60 : 45)) return; const r = b.record, a = this.a.set(0, b.off * b.big * (b.scale ?? 1), 0).applyQuaternion(b.q), wide = hypot(b.c.x, b.c.z), al = atan2(-b.c.z, -b.c.x), room = wide > WALK ? this.s.game.me.room(b.floor, al) : null, wob = (b.what === 'drop' ? 1 + 0.05 * sin(this.t * 3 + b.s * 50) : 1) * (b.scale ?? 1); r.set([b.c.x - a.x, b.c.y - a.y, b.c.z - a.z, b.big * wob, b.q.x, b.q.y, b.q.z, b.q.w, ...b.hue, 1, room?.A ?? 0, room ? room.data[8] : PI, b.floor * FH, room ? room.data[11] : tower.hall]); this.extra.push({ what: b.what, level: d < 5 ? 0 : d < 12 ? 1 : 2, record: r }) }
  // ---- you
  // from standing to flying
  rise(v = 0.35) { const { me } = this.s.game; me.mode = 'float'; me.jump = me.rise = 0; me.busy = 0; const m = this.me = { c: V(me.pos.x, me.pos.y + 0.66, me.pos.z), v: V(0, v, 0), q: new T.Quaternion().setFromAxisAngle(this.a.set(0, 1, 0), me.turn), w: V(), r: 0.46, m: 1, turn: me.turn }; this.quick = 0; return m }
  fly(dt, go, boost) {
    const { s, me: b } = this, { me } = s.game, { c, v } = b, t = this.t; this.follow(dt, go); const l = go.length(); if (l > 1) go.divideScalar(l); const on = min(1, l), was = this.burn; this.burn += (on * (boost ? 1 : 0.72) - this.burn) * (1 - exp(-dt * 10)); v.addScaledVector(go, (boost ? 17 : 10.5) * dt); v.multiplyScalar(exp(-dt * (on > 0.05 ? 1.35 : 0.5))); c.addScaledVector(v, dt)
    // the holes in the floors help one through, and the beam carries whoever flies along it
    { const r = hypot(c.x, c.z) || 1e-4, h = mod(c.y - s.tower.home * FH, PITCH), up = v.y > 0 ? 1 : -1, next = up > 0 ? (h < CEIL ? CEIL - h : PITCH - h) : h > CEIL ? h - CEIL : h, k = clamp(abs(go.y) * 1.4 - 0.2, 0, 1); if (k && r > 3.5 && r < 8 && next < 4 && v.y * up > 0.6) { const a = min(13, (r - 3.5) * 9) * k * dt; v.x -= c.x / r * a; v.z -= c.z / r * a } this.riding = (this.riding ?? 0) + ((r < 1.7 && k > 0.6 ? 1 : 0) - (this.riding ?? 0)) * (1 - exp(-dt * 3)); if (r < 1.7 && k > 0.6) { v.y += Math.sign(go.y) * 15 * this.riding * dt; const q = exp(-dt * 7); v.x = v.x * q - c.x * 5 * dt * 4; v.z = v.z * q - c.z * 5 * dt * 4 } }
    // the way back to the string of floors, for whoever flew too far out
    { const r = hypot(c.x, c.z), far = r - 34, { home } = s.tower, F = s.tower.floors, h = c.y - home * FH; if (far > 0) { v.x -= c.x / r * far * 1.6 * dt; v.z -= c.z / r * far * 1.6 * dt } if (home === F && h > 9) v.y -= (h - 9) * 1.5 * dt; if (home === 0 && h < -8) v.y += (-8 - h) * 1.5 * dt }
    for (let k = 0; k < 2; k++) if (this.solid(c, b.r, s.tower.home)) { const { n } = this, i = v.dot(n); if (i < 0) { v.addScaledVector(n, -i * 1.3); if (i < -2) { s.noise?.bump(-i, c); me.robot.hop(-0.6 * min(1.4, -i / 5)); if (i < -6) me.feel('surprised', 1.4) } } }
    // the body: it points its head where it flies, the faster the more
    const speed = v.length(), flat = hypot(go.x, go.z); if (flat > 0.12) b.turn += wrap(atan2(go.x, go.z) - b.turn) * (1 - exp(-dt * 6)); const k = 0.52 * clamp(speed / 6.5, 0, 1) * (0.35 + 0.65 * on), U = this.a.set(0, 1 - k, 0).addScaledVector(v, k / max(speed, 1e-3)), f = this.b.set(sin(b.turn), 0, cos(b.turn)); U.addScaledVector(f, 0.12 * k).normalize(); U.x += 0.05 * sin(t * 0.9); U.z += 0.05 * sin(t * 0.7 + 2); U.normalize()
    const X = this.X ??= V(), Z = this.Z ??= V(); X.crossVectors(U, f); if (X.lengthSq() < 0.02) X.set(cos(b.turn), 0, -sin(b.turn)); X.normalize(); Z.crossVectors(X, U); this.q.setFromRotationMatrix(this.M.makeBasis(X, U, Z)); b.q.slerp(this.q, 1 - exp(-dt * 7))
    const r = me.robot; me.pos.copy(c).sub(this.a.set(0, 0.66, 0).applyQuaternion(b.q)); r.at.copy(me.pos); r.group.quaternion.copy(b.q); if (b.spin > 0) { b.spin = max(0, b.spin - dt * (3 + b.spin * 1.6)); r.group.quaternion.multiply(this.q2.setFromAxisAngle(this.a.set(0, 1, 0), b.spin)) } me.turn = b.turn; me.speed = speed; r.tiltTo = 0; if (me.busy > 0) me.busy -= dt; else r.play(speed > 3.2 ? 'airplane' : 'idle', { speed: speed > 3.2 ? 1.2 : 0.7, fade: 0.35 })
    const rr = hypot(c.x, c.z), h = c.y - s.tower.home * FH; me.floor = s.tower.home; me.inRoom = rr > WALK + 0.1 && h > 0 && h < CEIL && me.floor < s.tower.floors ? me.room(me.floor, atan2(-c.z, -c.x)) : null; this.power.value = this.burn * (0.9 + 0.1 * sin(t * 61)); if (was < 0.1 && this.burn >= 0.1) s.noise?.puff?.()
    // past the middle of the gap the next floor is the one that stands still
    const mid = 1.6, half = PITCH / 2; let to = me.floor; if (h - mid > half && to < s.tower.floors) to++; else if (h - mid < -half && to > 0) to--; if (to !== me.floor) { this.goTo(to); s.noise?.pass?.(to) }
  }
  // the world goes up or down so that floor f stands where it was built; everything of the world itself goes with it
  goTo(f) { this.chase = null; const { s } = this, dy = s.apart.rehome(f), { view, game } = s, { me } = game; for (const p of [me.pos, view.at, view.to, view.seenAt, view.seenTo, this.me?.c, me.robot.at]) if (p) p.y += dy; if (this.held && this.held.floor !== f) this.take_(f, dy); me.floor = f; for (const r of s.people.pool) if (r.who) s.people.free(r); s.people.t = 0; s.apart.up.forEach((_, i, a) => { a[i] += dy }) }
  move_(f) { const { s } = this; s.tower.home = f; s.tower.only.value.set(f, f); for (const r of s.people.pool) if (r.who) s.people.free(r); s.people.t = 0 }
  // what one holds comes along to the next floor: a loose thing belongs to it from then on, robots and chairs go home later
  take_(f, dy) { const b = this.held; b.c.y += dy; const list = this.sets[mod(b.floor, 3)], i = list?.indexOf(b) ?? -1; b.floor = f; if (i >= 0) { list.splice(i, 1); (this.sets[mod(f, 3)] ??= Object.assign([], { floor: f })).push(b) } if (b.p) { b.p.floor = f; b.was.floor ??= b.floor } }
  // what one could take: what the mouse or the finger points at, else the nearest thing in front of you
  look(eye, dir, ahead) {
    const { me, s } = this; if (!me) return null; let best = null, most = 0.1, front = null, near = 3.1, there = null; const out = hypot(me.c.x, me.c.z) > EDGE + 0.6, reach = out ? 28 : 16; let least = dir ? out ? 0.12 : 0.07 : out ? 0.5 : 0.44; const ray = dir ?? ahead; { const f = s.tower.home, k = this.knob ??= { button: true, c: V(), r: 0.24, m: 1e9 }; k.c.copy(s.launch.post(f).at); k.c.y += 0.8; this.big.push(k) }
    for (const l of [this.big, this.small]) for (const b of l) { const d = b.c.distanceTo(me.c); if (d > reach || d > 3.6 + b.r && (b.button || b.r < (out ? 0.03 : 0.09))) continue; const o = this.a.copy(b.c).sub(eye); if (d > 2.1 + b.r) { const t = o.dot(ray); if (t > 1) { const off = max(0, o.addScaledVector(ray, -t).length() - b.r * 0.7) / t + d * 0.0012 + (dir || b.r > 0.15 ? 0 : 0.13) - (!dir && b === this.aim ? 0.07 : 0); if (off < least) { least = off; there = b } } if (d > 3.6 + b.r) continue; o.copy(b.c).sub(eye) } const t = dir ? o.dot(dir) : 0; if (t > 0.5) { const off = max(0, o.addScaledVector(dir, -t).length() - b.r * 0.85) / t; if (off < most) { most = off; best = b } } const c = this.a.copy(b.c).sub(me.c).dot(ahead) / max(d, 1e-3), far = (d - b.r * 0.5) * (1 + 2.4 * (1 - c)) + (b.r < 0.12 ? 1.5 : b.r < 0.25 ? 0.6 : 0); if (c > 0.45 && far < near) { near = far; front = b } }
    this.big.pop(); if (there && (best || front && (front.r > 0.2 || !there.p) || !out && !this.sees(me.c, there))) there = null; return this.aim = best ?? there ?? front
  }
  // is the way to it free?
  sees(a, b) { const d = a.distanceTo(b.c), n = Math.ceil(d / 0.45); for (let i = 2; i < n - 1; i++) { const k = i / n, x = a.x + (b.c.x - a.x) * k, z = a.z + (b.c.z - a.z) * k; if (hypot(x, z) > VOID - 0.3 && !this.free(x, a.y + (b.c.y - a.y) * k, z)) return false } return true } // the beam, the slide and the bridge in the open middle hide nothing: one flies around them
  // what is too far away for the hands: you fly there first
  take(b) { if (b.c.distanceTo(this.me.c) < 3.6 + b.r) return this.grab(b); this.chase = b; this.chased = 0; this.s.noise?.puff?.(); this.s.game.me.feel('excited', 1.5); return true }
  follow(dt, go) {
    const b = this.chase, { me } = this; if (!b) return; this.chased += dt; const o = this.o2 ??= V(); o.copy(b.c).sub(me.c); const d = o.length(); { const { x, z } = me.c, l2 = o.x * o.x + o.z * o.z, t = l2 > 1 ? -(x * o.x + z * o.z) / l2 : 0; if (t > 0.03 && t < 0.97) { const px = x + o.x * t, pz = z + o.z * t, r = hypot(px, pz); if (r < 1.95) { const l = sqrt(l2), ux = r > 0.15 ? px / r : -o.z / l, uz = r > 0.15 ? pz / r : o.x / l, e = max(t, 0.12); o.set(ux * 2.25 - x, o.y * e, uz * 2.25 - z).setLength(d) } } } // (around the beam)
    if (go.length() > 0.35 || this.chased > 3.5 || this.held || b.gone) { this.chase = null; return }
    if (d < 1.5 + b.r) { this.chase = null; this.grab(b); return } o.divideScalar(d); const fast = min(11, 3.5 + d * 2.4), k = 1 - exp(-dt * 6); me.v.multiplyScalar(1 - k).addScaledVector(o, fast * k).addScaledVector(b.v, k); go.copy(o).multiplyScalar(0.3)
  }
  grab(b) { if (!b) return false; this.held = b; b.wait = 0; const { s } = this; s.noise?.grab?.(b); s.game.me.robot.play('hold', { fade: 0.15 }); s.game.me.busy = 1e9; if (b.p) { b.p.mood = 'surprised'; b.p.robot?.feel('surprised', 2); b.p.robot?.hop(0.5) } return true }
  drop() { const b = this.held; this.held = null; if (b) this.s.game.me.busy = 0; return b }
  // and it pushes you back
  toss(dir) { const b = this.drop(); if (!b) return; const { s, me } = this, fast = 12 / (1 + b.m * 0.55); b.v.copy(me.v).addScaledVector(dir, fast); b.w.set(dice(this.t, 1) - 0.5, dice(this.t, 2) - 0.5, dice(this.t, 3) - 0.5).multiplyScalar(9); me.v.addScaledVector(dir, -min(4.5, fast * b.m * 0.6)); s.game.thrown = (s.game.thrown ?? 0) + 1; s.noise?.toss?.(b); s.game.me.robot.play('throw', { loop: false, then: 'idle', again: true, speed: 1.3 }); s.game.me.busy = 0.5; s.game.me.feel('joy', 1.6); if (b.p) { b.p.mood = 'joy'; b.p.robot?.feel('joy', 3); b.p.robot?.play('cheer', { again: true }) } }
  // you against everything near you, and what you hold in front of you
  touch(dt, big, small) {
    const { me, s } = this; let hit = 0, who = null; for (const l of [big, small]) for (const b of l) { if (b === this.held) continue; const f = this.meet(me, b); if (f > hit) { hit = f; who = b } } if (hit > 0.9) { s.noise?.bump(hit, me.c, who.p); if (who.p) { who.p.robot?.feel('surprised', 1.6); who.p.robot?.hop(0.7) } if (who.m > 0.3) s.game.me.robot.hop(0.4) }
    const b = this.held; if (b) { const { yaw, pitch } = s.game, d = this.a.set(-sin(yaw) * cos(pitch), -sin(pitch) * 0.8, -cos(yaw) * cos(pitch)), r0 = b.r0 ??= b.r, k = 1 - exp(-dt * 9), tall = innerHeight > innerWidth, side = (0.66 + r0 * 0.8) * (tall ? 0.92 : 1), to = this.b.copy(me.c).addScaledVector(d, 0.3 + r0 * 0.5); b.scale = (b.scale ?? 1) + (max(1, min(2.4, 0.17 / r0)) - (b.scale ?? 1)) * k; b.r = r0 * b.scale; if (b.thing) b.thing.size = b.scale; to.x += cos(yaw) * side; to.z -= sin(yaw) * side; to.y += (tall ? 0.74 : 0.42) + 0.35 * r0 + 0.03 * sin(this.t * 2.3); me.turn += wrap(yaw + PI - me.turn) * (1 - exp(-dt * 5)); b.v.copy(me.v); b.c.lerp(to, 1 - exp(-dt * 16)); b.w.multiplyScalar(exp(-dt * 4)); this.turn(b, dt); this.solid(b.c, b.r, b.floor) }
  }
  // ---- rings of light on a way that winds around all floors. Through one after the other they play the tune, and each one pushes
  hoops(dt) {
    const { s } = this, { tower, apart, game, camera } = s, { home, floors } = tower; if (apart.k < 0.6) return; const l = this.rings ??= new Map(), on = game.mode === 'me' && this.me && game.me.mode === 'float', o = this.o ??= V(), big = smooth_((apart.k - 0.6) / 0.4)
    for (let f = max(0, home - 5); f <= min(floors, home + 5); f++) for (let i = 0; i < 3; i++) {
      const id = f * 3 + i; let h = l.get(id); if (!h) { const a = id * 0.9 + 0.6, r = 21.5, c = V(-cos(a) * r, f * FH + 1.6 + (i - 1) * PITCH / 3, -sin(a) * r), n = V(sin(a) * r * 0.9, PITCH / 3, -cos(a) * r * 0.9).normalize(), col = new T.Color().setHSL((tower.plan.floors[f]?.hue ?? 0.12) + 0.04 * i, 0.9, 0.56); l.set(id, h = { c, n, q: new T.Quaternion().setFromUnitVectors(V(0, 1, 0), n), hue: [col.r, col.g, col.b], hit: 0, was: 0, record: new Float32Array(16) }) }
      h.hit = max(0, h.hit - dt * 0.8); const p = tower.driftNow(f, this.b.copy(h.c)), d = p.distanceTo(camera.position); if (on && abs(f - home) < 2) {
        o.copy(this.me.c).sub(p); const side = o.dot(h.n), off = sqrt(max(0, o.lengthSq() - side * side)), { v } = this.me, to = v.dot(h.n); if (h.was && side * h.was < 0 && off < 1.35 && abs(side) < 1.2) { h.hit = 1.6; this.through = (this.through ?? 0) + 1; v.setLength(min(21, max(v.length(), 9) + 5)); this.me.spin = TAU * (this.through % 3 ? 1 : 2); s.noise?.ring(id, 8); game.me.feel('joy', 2); game.me.robot.hop(0.5) } h.was = side
        // it draws whoever flies to it a little to its middle
        if (side * to < 0 && abs(side) < 6 && off < 3.2 && abs(to) > 3) v.addScaledVector(o.addScaledVector(h.n, -side), -dt * 3.4)
      }
      if (d > 75) continue; const glow = 0.8 + 0.25 * sin(this.t * 2.2 - id * 0.9) + h.hit * 1.8, w = min(1, h.hit), size = max(0.001, big * (1 + 0.16 * h.hit * h.hit)); h.record.set([h.c.x, h.c.y, h.c.z, size, h.q.x, h.q.y, h.q.z, h.q.w, h.hue[0] * glow * (1 - w) + 2.6 * w, h.hue[1] * glow * (1 - w) + 1.7 * w, h.hue[2] * glow * (1 - w) + 0.7 * w, 1, 0, PI, f * FH, tower.hall]); this.extra.push({ what: 'hoop', level: d < 12 ? 0 : d < 30 ? 1 : 2, record: h.record })
    }
  }
  // ---- a thin ring around what one could take: always turned to the eye
  ring() {
    const U = 40, pos = [], idx = []; for (let i = 0; i <= U; i++) for (const e of [0, 1]) pos.push(i / U * TAU, e, 0); for (let i = 0; i < U; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
    const m = new T.NodeMaterial(), at = this.ringAt = uniform(new T.Vector4()), X = this.ringX = uniform(new T.Vector3()), Y = this.ringY = uniform(new T.Vector3()), a = positionGeometry.x, l = cameraPosition.sub(at.xyz).length(), r = at.w.add(positionGeometry.y.sub(0.5).mul(l.mul(0.0052).add(0.004))); this.ringOn = uniform(0); Object.assign(m, { transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    m.positionNode = at.xyz.add(X.mul(cos_(a)).mul(r)).add(Y.mul(sin_(a)).mul(r)); const e = varying(positionGeometry.y), A = varying(a); m.fragmentNode = Fn(() => { const soft = e.sub(0.5).abs().mul(2).oneMinus().smoothstep(0, 0.6), four = sin_(A.mul(4).add(0.8)).mul(3).add(1.6).clamp(0.12, 1); return vec4(vec3(1, 0.96, 0.86).mul(soft.mul(four).mul(this.ringOn).mul(0.85)), 0) })(); const mesh = this.halo = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 12; mesh.name = 'ring'; this.s.scene.add(mesh)
  }
  mark(dt) { const { held, ringAt: r, s } = this, aim = held ?? this.aim, kept = this.kept = held ? (this.kept ?? 0) + dt : 0, want = aim && kept < 0.45 && s.game.mode === 'me' && (s.game.me.mode === 'float' || s.game.me.mode === 'walk') ? 1 : 0, on = this.ringOn; on.value += (want - on.value) * (1 - exp(-dt * 14)); this.halo.visible = on.value > 0.01; if (!want) return; const e = s.camera.matrixWorld.elements, k = aim === this.wasAim ? 1 - exp(-dt * 22) : 1; this.wasAim = aim; r.value.x += (aim.c.x - r.value.x) * k; r.value.y += (aim.c.y - r.value.y) * k; r.value.z += (aim.c.z - r.value.z) * k; r.value.w = (aim.r + 0.05) * (1.12 + 0.05 * sin(this.t * 5)) + 0.12 * (1 - on.value); this.ringX.value.set(e[0], e[1], e[2]); this.ringY.value.set(e[4], e[5], e[6]) }
  // ---- the two flames on the back
  jets() {
    const { pack } = this.s.game.me, U = 12, H = 6, pos = [], idx = [], box = new T.Box3(); pack.updateMatrixWorld(true); pack.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox) } }); const x = box.max.x * 0.5, y = box.min.y + 0.03, z = (box.min.z + box.max.z) / 2
    for (const q of [-1, 1]) for (const [w, h] of [[0.055, 0.42], [0.1, 0.62]]) { const from = pos.length / 3; for (let j = 0; j <= H; j++) for (let i = 0; i <= U; i++) { const a = i / U * TAU, k = j / H, r = w * (0.75 + 0.5 * sin(k * 2.4)) * sqrt(1 - k * 0.98); pos.push(q * x + cos(a) * r, y - k * h, z + sin(a) * r) } for (let j = 0; j < H; j++) for (let i = 0; i < U; i++) { const a = from + j * (U + 1) + i, b = a + U + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new T.NodeMaterial(), P = this.power = uniform(0), down = varying(positionLocal.y.sub(y).negate().div(0.62)); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); m.positionNode = vec3(positionLocal.x, mix(positionLocal.y.min(y).max(y), positionLocal.y, P.mul(0.9).add(0.1)), positionLocal.z)
    m.fragmentNode = Fn(() => { const nv = dot(normalize(normalWorld), normalize(cameraPosition.sub(positionWorld))).abs(), k = down.clamp(0, 1), c = mix(vec3(0.24, 0.62, 2.6), vec3(1.7, 0.42, 0.1), k.mul(1.35).min(1)).mul(pow(nv, 1.4)).mul(pow(k.oneMinus(), 1.2)).mul(P).mul(1.7); return vec4(squash(c.mul(this.s.light.exposure)), 0) })(); const mesh = this.flame = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.name = 'jets'; pack.add(mesh)
  }
}
export { GAP, KINDS, inTower }
