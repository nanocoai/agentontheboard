// SPDX-License-Identifier: Apache-2.0
// Padel on the back of a whale, in plain numbers: the ball, the glass, the rules, four players on four seats, what the whale
// does to them, and the kind help nobody should notice. The same file decides on the server and runs ahead in every page
// (web/clubs/DESIGN.md): no pictures in here, no clock, no chance but its own. Metres. x across the court, z along it:
// side 0 plays at z > 0, side 1 at z < 0; y is up, the floor is 0. Time runs in small steps, four in a tick of 1/60 s.
export const W = 5, L = 10, NET = 0.88, POST = 0.92, SERVICE = 6.95, GLASS = 3, BACK = 4, SIDE = 3, BALL = 0.055, H = 1 / 240, TO = 5
const { PI, abs, hypot, max, min, sin, cos, sqrt, sign, floor, round } = Math
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) }
export const netAt = x => NET + (POST - NET) * (x / W) ** 2, sideAt = z => abs(z) > 8 ? BACK : SIDE, glassAt = z => abs(z) > 8 ? GLASS : abs(z) > 6 ? 2 : 0 // how high the wall and its glass stand
const S = s => round(s / H) // seconds in small steps
// ---- strokes: how long the move is before the racket meets the ball and in all (small steps), and where the racket is then:
// to the player's left, up, forward (metres). Measured from the real moves of the robot; cast.js looks whether it still fits.
export const REACH = { forehand: { lead: S(0.345), long: S(0.767), at: [-0.5, 0.945, 0] }, backhand: { lead: S(0.27), long: S(0.767), at: [0.478, 0.842, 0.575] }, volley: { lead: S(0.19), long: S(0.5), at: [-0.47, 0.83, 0.087] }, smash: { lead: S(0.43), long: S(0.967), at: [-0.28, 1.414, 0.174] } }
const SMASH = ['smash'], GROUND = ['forehand', 'backhand'], NEAR = ['volley', 'backhand'], ORDER = [0, 2, 1, 3], SEA = 9.81, SKY = 3.1, LOW = 2.7
// ---- what the whale does in the middle of a rally: how long it lasts. WARN: from the call until it begins.
export const WARN = S(1.1), OUT = S(4.4), WILD = { jelly: S(13), two: S(9e3), roll: S(10.5), breath: S(8) }, JELLY = 1.02, LEAN = 0.17
export const HOT = 18 // after so many hits the ball burns by itself, soon so hot that it takes both: no rally is endless
export const FILM = { rise: 16 * 60, dive: 14 * 60 } // the great moments, in ticks
// ---- what the minutes of four weeks change: how fast one runs, how fast the ball leaves the racket, how wide a good hit is, how long
// the breath lasts. At most 4 percent, and nothing at all between people who have the same.
export const EDGE = 0.04, FIT = { speed: 'kr', power: 'kp', form: 'kf', stamina: 'ks' }
const RUN = 5.9, BREATH = 24 // metres a second of a person; seconds of running at full speed until one is out of breath
// the robots on the side where nobody plays: how fast, how sure (more: more mistakes), how clean their hits are, how often they play to where it is easy
export const LEVELS = { easy: { run: 4.75, wild: 1.9, q: [0.2, 0.62], kind: 0.86 }, normal: { run: 5.3, wild: 1, q: [0.35, 0.85], kind: 0.62 }, hard: { run: 5.75, wild: 0.42, q: [0.55, 0.98], kind: 0.34 } }
const HOME = [[2.3, 6.6], [-2.3, 6.2], [-2.3, -6.6], [2.3, -6.2]]

const newBall = id => ({ id, x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, g: SEA, t0: 0, by: 1, who: -1, bounces: 0, glass: 0, hits: 0, kind: '', up: 0.76, keep: 0.87, live: false, dead: false, over: false, netted: false, gone: false, wet: false, serve: false, box: 1, power: 0, fire: 0, burnt: 0 })
const newPlan = () => ({ ball: -1, kind: '', x: 0, z: 0, t: 0, need: 0, late: 0, d: 0, cost: 0, cx: 0, cy: 0, cz: 0 })
const newPlayer = i => { const [x, z] = HOME[i], team = i < 2 ? 1 : -1; return { i, team, half: sign(x), x, y: 0, z, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, run: 5.3, sx: x, sz: z, person: false, held: 0, stroke: null, armed: 0, armedAt: 0, aim: 0, lob: false, fire: 0, mine: false, plan: newPlan(), idle: 0, whiff: false, ex: 0, ez: 0, drawn: -1, missed: -1, mood: 0, taught: 0, charge: 0, pearl: 0, kept: false, out: 0, ox: 0, oz: 0, dx: 0, dz: 0, wall: 0, last: 0, ready: false, skip: 0, kr: 1, kp: 1, kf: 1, ks: 1, tired: 0, stars: 0 } }
class Path { constructor() { const f = () => new Float64Array(320), b = () => new Int8Array(320); Object.assign(this, { n: 0, from: 0, x: f(), y: f(), z: f(), vy: f(), k: b(), by: b(), start: newBall(0), wildAt: -1, wildEnd: -1 }) } }
// what is saved of everything
const GAME = ['tick', 'u', 'made', 'still', 'slow', 'slowK', 's', 'phase', 'phaseAt', 'state', 'stateAt', 'stateTick', 'g', 'lift', 'air', 'served', 'first', 'server', 'box', 'won', 'why', 'over', 'risen', 'rally', 'longest', 'wild', 'wildAt', 'wildEnd', 'wildDir', 'wildHit', 'came', 'flown', 'pressed']
const THE_BALL = Object.keys(newBall(0)), THE_PLAN = Object.keys(newPlan()), THE_PLAYER = Object.keys(newPlayer(0)).filter(k => !['i', 'team', 'half', 'stroke', 'plan'].includes(k))
const THE_STROKE = ['kind', 'ball', 'begin', 'at', 'long', 'cx', 'cy', 'cz', 'x0', 'y0', 'z0', 'vx0', 'vy0', 'vz0', 'x', 'y', 'z', 'q', 'early', 'aim', 'lob', 'person', 'miss', 'fire', 'air', 'done']
const pick = (o, keys) => keys.map(k => o[k]), fill = (o, keys, a) => { for (let i = 0; i < keys.length; i++) o[keys[i]] = a[i]; return o }, same = (a, b, keys) => { for (const k of keys) if (a[k] !== b[k]) return false; return true }

export class Match {
  constructor(seed = 1, able = null, level = 'normal') {
    this.able = able ?? [null, null, null, null]; this.level = LEVELS[level] ? level : 'normal'
    Object.assign(this, { tick: 0, u: 0, made: 4, still: 0, slow: 0, slowK: 1, s: seed | 0, phase: 'sea', phaseAt: 0, state: 'wait', stateAt: 0, stateTick: 0, g: SEA, lift: 0, air: 0, served: 0, first: -1, server: 0, box: 1, won: 0, why: '', over: false, risen: false, rally: 0, longest: 0, wild: '', wildAt: 0, wildEnd: 0, wildDir: 1, wildHit: 9, came: 0, flown: false, pressed: false, bag: [], score: [0, 0], events: [], persons: 0, jx: 0, jy: -3, haste: 0.18 }) // haste: how much robots like to take a ball early
    this.players = [0, 1, 2, 3].map(newPlayer); this.pairs = [[0, 1], [2, 3]].map(l => l.map(i => this.players[i])); this.balls = [newBall(0), newBall(1)]; this.paths = [new Path(), new Path()]; this.sketch = [0, 1, 2, 3].map(newPlan); this.trial = newBall(0); this.places = Array.from({ length: 7 }, () => ({ x: 0, y: 0, z: 0 }))
  }
  get time() { return this.u * H }
  rnd() { let t = this.s = this.s + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  R(a, b) { return a + (b - a) * this.rnd() }
  tell(type, who, more, sure = false) { const e = { type, who, ...more }; if (sure) e.sure = true; this.events.push(e) }
  mate(p) { return this.players[p.i ^ 1] }
  // a robot beside a person is always the same good partner
  robot(p) { return LEVELS[this.people(p.team) ? 'normal' : this.level] }
  people(team) { let n = 0; for (const p of this.players) if (p.person && p.team === team) n++; return n }
  to(state) { this.state = state; this.stateAt = this.u; this.stateTick = this.tick }

  // ==== THE WHALE
  // how much of what it does is there at the step u: 0 to 1
  much(u) { const t = u - this.wildAt - WARN; return t <= 0 ? 0 : smooth(0, 240, t) * smooth(0, 216, this.wildEnd - u) }
  // It rolls: how far the court leans. By the sea first to one side, then to the other; in the sky once all the way round.
  tilt(u) { if (this.wild !== 'roll') return 0; const k = (u - this.wildAt - WARN) / (WILD.roll - WARN); if (k <= 0 || k >= 1) return 0; if (this.air) return this.wildDir * 2 * PI * smooth(0, 1, k); const a = sin(k * 2 * PI); return this.wildDir * LEAN * a * (1.5 - 0.5 * a * a) * smooth(0, 216, this.wildEnd - u) }
  pull(u) { const a = this.tilt(u); return a ? sin(a) * (this.air ? 1.15 * smooth(0, 216, this.wildEnd - u) : SEA) : 0 }
  // The great jellyfish: it comes up through the glass at the net and wanders along it.
  jelly(u) { const k = this.much(u), t = (u - this.wildAt - WARN) * H; this.jx = this.wildDir * 2.5 * sin(t * 0.72); this.jy = mix(-2.6, 1.82 + 0.2 * sin(t * 1.9), k) + this.lift * 0.5 * k; return k }
  // The next thing it does; all of them come before one comes again.
  call() {
    const may = this.air ? ['roll', 'jelly', 'two'] : ['jelly', 'two', 'breath', 'roll']; let i = this.bag.findIndex(k => may.includes(k)); if (i < 0) { const l = may.slice(); while (l.length) this.bag.push(l.splice(floor(this.rnd() * l.length), 1)[0]); i = this.bag.length - may.length }
    this.wild = this.bag.splice(i, 1)[0]; this.wildAt = this.u; this.wildEnd = this.u + WILD[this.wild]; this.wildDir = this.rnd() < 0.5 ? -1 : 1; this.came++; this.tell('wild', -1, { kind: this.wild, dir: this.wildDir }, true)
  }
  calm() { if (this.wild) this.wildEnd = min(this.wildEnd, this.u + 216) }
  quiet() { this.wild = ''; if (!this.air && this.lift) { this.g = SEA; this.lift = 0; this.tell('float', -1, { on: false }) } }
  // Does it go on into the next point? Two balls never; the others while there is something left of them.
  stays() { return (this.wild === 'jelly' || this.wild === 'breath' || this.wild === 'roll') && this.wildEnd - this.u > 480 && this.u > this.wildAt + WARN }

  // ==== THE BALL
  // One small step. say: the real one, which is heard; the others only look ahead. Returns why the ball is dead, or ''.
  fly(b, u, say) {
    const z0 = b.z, side = this.wild === 'roll' ? this.pull(u) : 0; b.vy -= b.g * H; b.vx += side * H; b.x += b.vx * H; b.y += b.vy * H; b.z += b.vz * H
    if (b.gone) { if (b.y < -0.25 && !b.wet) { b.wet = true; if (say) this.note('sea', b, hypot(b.vx, b.vy, b.vz)) } return '' }
    // the jellyfish at the net: it plays the ball too, softly, to one side or the other. Nobody loses a point by it.
    if (this.wild === 'jelly' && abs(b.z) < 1.2 && this.jelly(u) > 0.6) { const dx = b.x - this.jx, dy = (b.y - this.jy) * 1.2, dz = b.z, d = dx * dx + dy * dy + dz * dz; if (d < JELLY * JELLY && dx * b.vx + dy * b.vy + dz * b.vz < 0) { const v = hypot(b.vx, b.vy, b.vz), l = sqrt(d) || 1, out = b.vz - 2 * (dx * b.vx + dy * b.vy + dz * b.vz) / l * dz / l, s = out > 0 ? 1 : -1, T = b.g > 6 ? 1.25 : 2.05, f = abs(dx) / JELLY, tx = clamp(b.x + dx / JELLY * 2.4, -3.6, 3.6), tz = s * (3.3 + 2.8 * f); if (say) { this.note('jelly', b, v); this.share2 = true } b.vx = (tx - b.x) / T; b.vz = (tz - b.z) / T; b.vy = 0.5 * b.g * T + (BALL - b.y) / T; Object.assign(b, { by: -s, bounces: 0, glass: 0, over: false, netted: false, serve: false, fire: 0, up: 0.76, keep: 0.87, power: 0.2, kind: 'jelly' }) } }
    // the net
    if (z0 * b.z <= 0 && z0 !== b.z && !b.netted) { const n = netAt(b.x); if (b.y - BALL * 0.5 < n) { const s = hypot(b.vx, b.vz); if (b.y > n - 0.035 && s > 5) { b.vy = 1.5; b.vz *= 0.3; b.vx *= 0.4; if (say) this.note('cord', b, s) } else { b.z = z0; b.vz *= -0.1; b.vx *= 0.25; b.vy *= 0.2; b.netted = true; if (say) this.note('net', b, s); if (!b.over || !b.bounces) return 'net' } } } // (a good ball that comes back from the glass into the net is no mistake: it falls down there, and is won)
    // the floor
    if (b.y < BALL && b.vy < 0) {
      const s = -b.vy, here = b.z > 0 ? 1 : -1; b.y = BALL; b.vy = s > 0.7 ? s * b.up : 0; b.vx *= b.keep; b.vz *= b.keep; if (say && s > 0.5) this.note('floor', b, s)
      if (!b.over && here === b.by) return b.netted ? '' : 'own'
      if (here !== b.by) { b.bounces++; if (b.serve && b.bounces === 1 && !inBox(b)) { b.serve = false; return 'fault' } b.serve = false; if (b.bounces === 2) return 'twice' } else if (b.bounces) return 'back'
    }
    if (!b.over && b.z * b.by < 0) b.over = true
    // the walls: glass, a strip of mesh over it
    if (abs(b.z) > L - BALL) { const s = sign(b.z); if (b.y > BACK) { b.gone = true; return b.bounces ? 'gone' : 'far' } if (b.vz * s > 0) { const mesh = b.y > GLASS, v = abs(b.vz); b.z = s * (L - BALL); b.vz *= mesh ? -0.38 : -clamp(0.8 - v * 0.013, 0.5, 0.74); b.vx *= 0.92; b.vy = b.vy * 0.93 + (mesh ? 0 : min(v, 12) * 0.05); b.glass++; if (say) this.note(mesh ? 'mesh' : 'glass', b, v); if (s !== b.by && !b.bounces) return 'out'; if (b.fire < 2) b.fire = 0 } }
    if (abs(b.x) > W - BALL) { const s = sign(b.x), top = sideAt(b.z); if (b.y > top) { b.gone = true; return b.bounces ? 'gone' : 'far' } if (b.vx * s > 0) { const mesh = b.y > glassAt(b.z), v = abs(b.vx); b.x = s * (W - BALL); b.vx *= mesh ? -0.45 : -0.76; b.vz *= 0.93; b.vy *= 0.95; b.glass++; if (say) this.note(mesh ? 'mesh' : 'glass', b, v); if (sign(b.z) !== b.by && !b.bounces) return 'out'; if (b.fire < 2) b.fire = 0 } }
    return ''
  }
  note(type, b, v) { this.tell(type, b.id, { x: b.x, y: b.y, z: b.z, v, first: b.bounces === 0 }) }
  // The way a ball will go from now on, with every bounce. Every fourth step is kept.
  look(b) { const q = this.paths[b.id]; fill(q.start, THE_BALL, pick(b, THE_BALL)); q.from = this.u; this.trace(q) }
  trace(q) { const b = this.trial, s = q.start; for (const k of THE_BALL) b[k] = s[k]; let n = 0, u = q.from; for (let i = 0; i < 1200; i++) { const why = this.fly(b, ++u, false); if (i % 4 === 3) { q.x[n] = b.x; q.y[n] = b.y; q.z[n] = b.z; q.vy[n] = b.vy; q.k[n] = b.bounces; q.by[n] = b.by; n++ } if (why || b.gone) break } q.n = n; q.wildAt = this.wildAt; q.wildEnd = this.wildEnd }

  // ==== WHO GOES FOR IT
  // The best place and moment for p to meet the ball: written into the plan m. False: there is none.
  meet(p, b, m) {
    const q = this.paths[b.id], now = this.u, team = p.team, high = 2.7 + this.lift * 2.6, s = team > 0 ? -1 : 1; let best = 1e9; m.ball = -1
    if (p.out || !b.live || b.dead || p.missed === b.id * 1e4 + b.hits) return false
    for (let i = max(0, (now - q.from >> 2) - 1); i < q.n; i++) {
      const y = q.y[i], z = q.z[i], k = q.k[i], t = q.from + 4 * i + 4, dt = (t - now) * H; if (dt < 0 || q.by[i] === team || z * team < 0.25 || k > 1 || y < 0.16 || y > high) continue
      if (!k && (b.hits === 1 || abs(z) > 6.2 && y < 1.7)) continue // the serve has to bounce; deep balls are left to bounce
      const x = q.x[i], kinds = y > 1.62 ? SMASH : k || abs(z) > 3.8 ? GROUND : NEAR; for (const kind of kinds) {
        const at = REACH[kind].at, sx = x - at[0] * s, sz = z - at[2] * s, X = clamp(sx, -W + 0.3, W - 0.3), Z = team * clamp(sz * team, 0.55, L - 0.32), off = hypot(sx - X, sz - Z), d = hypot(X - p.x, Z - p.z), need = max(0, d - 0.25) / p.run + 0.06, late = max(0, need - dt), jump = max(0, y - at[1] - 0.15)
        const cost = late * 9 + off * 1.1 + abs(y - at[1]) * (kind === 'smash' ? 0.35 : 0.55) + jump * 0.12 + dt * this.haste + (kind === 'backhand' ? 0.16 : 0) - (kind === 'smash' ? 0.5 : 0) + (k ? 0 : 0.1) + (q.vy[i] > 1 ? 0.12 : 0) + d * 0.04
        if (cost < best) { best = cost; m.ball = b.id; m.kind = kind; m.x = X; m.z = Z; m.t = t; m.need = need; m.late = late; m.d = d; m.cost = cost; m.cx = x; m.cy = y; m.cz = z }
      }
    }
    return m.ball >= 0
  }
  // Two in a team share the balls. A person takes what a person can reach, robots take the rest; of two people the one who
  // is nearer, or who runs for it.
  share(team, again = false) {
    const [a, b] = this.pairs[team > 0 ? 0 : 1], [A, B, A2, B2] = this.sketch, one = this.balls[0], two = this.balls[1], both = one.live && !one.dead && two.live && !two.dead, ball = one.live && !one.dead ? one : two
    const busy = p => p.stroke && !p.stroke.done
    if (again && (busy(a) || busy(b))) return
    if (both) { const a1 = this.meet(a, one, A) ? A.cost : 60, a2 = this.meet(a, two, A2) ? A2.cost : 60, b1 = this.meet(b, one, B) ? B.cost : 60, b2 = this.meet(b, two, B2) ? B2.cost : 60; if (a1 + b2 <= a2 + b1) { this.take(a, a1 < 60, A, again); this.take(b, b2 < 60, B2, again) } else { this.take(a, a2 < 60, A2, again); this.take(b, b1 < 60, B, again) } return }
    const okA = this.meet(a, ball, A), okB = this.meet(b, ball, B); if (!okA && !okB) { this.take(a, false, A, again); this.take(b, false, B, again); return }
    let first; if (!okB || !okA) first = okA
    else if (a.person !== b.person) { const h = a.person ? a : b, M = a.person ? A : B, O = a.person ? B : A, can = M.late < 0.12 && (M.d < 4.2 || h.half * M.cx > -1.4) || h.armed > 0 && M.late < 0.3; first = (can || O.late > 0.3 && M.late < O.late) === a.person }
    else { const eager = (p, M) => { const l = hypot(p.wx, p.wz); return M.cost - (p.mine && p.plan.ball === M.ball ? 0.45 : 0) - (p.armed > 0 ? 1.5 : 0) - (p.person && l > 0.2 && M.d > 0.3 ? (p.wx * (M.x - p.x) + p.wz * (M.z - p.z)) / (l * M.d) * 0.9 : 0) }; first = eager(a, A) <= eager(b, B) }
    this.take(a, okA, A, again, first); this.take(b, okB, B, again, !first)
  }
  take(p, ok, m, again, mine = true) {
    const was = p.mine; p.mine = ok && mine; if (!again || p.person || p.mine && !was) { if (ok) for (const k of THE_PLAN) p.plan[k] = m[k]; else p.plan.ball = -1 }
    if (!p.mine || p.person) return; const b = this.balls[p.plan.ball], id = b.id * 1e4 + b.hits; if (p.drawn === id) return; p.drawn = id
    // now and then a robot misjudges a ball: more in long rallies, less when its team is behind, hardly ever beside a person
    const lead = this.score[p.team > 0 ? 0 : 1] - this.score[p.team > 0 ? 1 : 0], hard = b.kind === 'smash' ? 0.3 : b.kind === 'volley' ? 0.08 : 0.03, weak = !this.people(p.team), { wild } = this.robot(p)
    p.whiff = this.rnd() < (hard * (0.5 + b.power) + min(b.hits, 16) * 0.006 + lead * 0.025 + (weak ? 0.03 : -0.02)) * wild + p.plan.late * 0.8; p.ex = this.R(-1.1, 1.1); p.ez = this.R(-0.7, 0.7)
  }

  // ==== STROKES
  strike(p, m, how) {
    const r = REACH[m.kind]; p.stroke = { kind: m.kind, ball: m.ball, begin: this.u, at: m.t, long: r.long - r.lead, cx: m.cx, cy: m.cy, cz: m.cz, x0: p.x, y0: p.y, z0: p.z, vx0: p.vx, vy0: p.vy, vz0: p.vz, x: m.x, y: max(0, m.cy - r.at[1]), z: m.z, q: 0.6, early: 0, aim: 0, lob: false, person: false, miss: false, fire: 0, air: p.y > 0.25, done: false, ...how }
    p.armed = 0; p.fire = 0; p.last = this.u; this.tell('swing', p.i, { kind: m.kind, fire: p.stroke.fire })
  }
  // A person pressed: for three quarters of a second the best moment is looked for. Early or late decides the side, the place
  // in the court the depth, good timing the speed.
  press(p, lob, fire = 0) { const st = p.stroke; if (p.out) return; if (st && !st.done) { if (fire && st.person && st.kind !== 'serve') { st.fire = fire; st.q = max(st.q, 0.8) } return } p.fire = p.armed > 0 ? max(p.fire, fire) : fire; p.armed = 180; p.armedAt = this.u; p.aim = p.wx; p.lob = lob; this.tryArmed(p) }
  tryArmed(p) {
    const now = this.u, team = p.team, s = team > 0 ? -1 : 1, fire = p.fire > 0, far = fire ? 0.8 : 0.46, best = this.sketch[0], up = p.y > 0.25; let cost = 1e9
    for (const b of this.balls) {
      if (!b.live || b.dead) continue; const q = this.paths[b.id]; for (let i = max(0, (now - q.from >> 2) + 2); i < q.n; i++) {
        const t = q.from + 4 * i + 4, dt = (t - now) * H; if (dt < 0.05) continue; if (dt > far) break
        const x = q.x[i], y = q.y[i], z = q.z[i], k = q.k[i]; if (q.by[i] === team || z * team < 0.12 || k > 1 || y < 0.1 || y > (fire ? 3.5 : 2.85) + this.lift * 2.8 || !k && b.hits === 1) continue
        const feet = up ? max(0, p.y + p.vy * dt - this.g * dt * dt / 2) : 0; for (const kind of y > 1.5 || up && y - feet > 0.75 || fire && y > 1.15 ? SMASH : !k && abs(z) < 4.5 ? NEAR : GROUND) {
          const r = REACH[kind], X = x - r.at[0] * s, Z = z - r.at[2] * s, d = hypot(X - p.x - p.vx * dt * 0.5, Z - p.z - p.vz * dt * 0.5); if (d > 0.95 + dt * (fire ? 4.6 : 3.4)) continue
          const c = d * 0.75 + abs(dt - (fire ? 0.34 : 0.17)) * 0.9 + abs(y - feet - r.at[1] - (kind === 'smash' ? 0.4 : 0)) * 0.45 + (kind === 'backhand' ? 0.12 : 0) - (kind === 'smash' ? fire ? 1.2 : 0.35 : 0) + (t - now < r.lead * 0.45 ? 0.25 : 0)
          if (c < cost) { cost = c; best.ball = b.id; best.kind = kind; best.t = t; best.x = clamp(X, -W + 0.28, W - 0.28); best.z = team * clamp(Z * team, 0.5, L - 0.3); best.cx = x; best.cy = y; best.cz = z; best.d = d }
        }
      }
    }
    if (cost > 1e8) return; const early = (best.t - p.armedAt) * H - (fire ? 0.34 : 0.19), good = 1 - clamp((abs(early) - 0.05 * p.kf) / (0.42 * p.kf)), q = clamp(good * (1 - smooth(0.7, 1.9, best.d) * 0.35) + (up ? 0.12 : 0)); this.strike(p, best, { q: fire ? max(q, 0.8) : q, early, aim: p.aim, lob: p.lob, person: true, fire: p.fire })
  }
  // The racket is where the ball is.
  meets(p, s) {
    const b = this.balls[s.ball]; if (!b.live || b.dead || this.state !== 'play') return; if (s.miss) { p.missed = b.id * 1e4 + b.hits; p.mine = false; this.planned = false; return this.tell('whiff', p.i, {}) } if (b.by === p.team || hypot(b.x - s.cx, b.y - s.cy, b.z - s.cz) > 0.8) return
    // a burning ball: only a perfect answer sends it back, everybody else goes with it
    if (b.fire) { if (s.person ? s.q > 0.84 + b.burnt * 0.05 : this.rnd() < 0.14) { s.fire = b.fire; b.burnt++; this.tell('counter', p.i, { x: b.x, y: b.y, z: b.z }) } else return this.throwOut(p, b) }
    b.t0 = this.u; this.hit(p, s, b)
  }
  hit(p, s, b) {
    // what the whale does begins and ends with a stroke, never in the middle of a flight
    if (this.wild && this.u > this.wildEnd) { this.wild = ''; this.wildHit = this.rally + 5 } this.rally++; const w = this.wild === 'breath' && this.u > this.wildAt + WARN; if (!this.air && w !== this.g < 5) { this.g = w ? LOW : SEA; this.lift = w ? 1 : 0; this.tell('float', -1, { on: w }); if (w) for (const o of this.players) if (!o.out) { o.vy = max(o.vy, 3.4); o.y = max(o.y, 0.02) } }
    if (!this.wild && this.rally >= this.wildHit && !this.balls[1].live) this.call()
    const dir = -p.team, serve = s.kind === 'serve', q = s.q, rivals = this.pairs[p.team > 0 ? 1 : 0], hot = !serve && !s.fire && this.rally >= HOT, fire = hot ? this.rally > HOT + 3 ? 2 : 1 : s.fire, smash = s.kind === 'smash', lob = !smash && !fire && s.lob, g = b.g = this.g, [o1, o2] = rivals
    Object.assign(b, { by: p.team, who: p.i, bounces: 0, glass: 0, over: false, netted: false, serve, live: true, up: 0.76, keep: 0.87, fire }); b.hits++; const pace = (0.86 + (this.score[0] + this.score[1]) * 0.025 + min(this.rally, 14) * 0.012 + clamp(this.rally - 14, 0, 40) * 0.017) * (1 - this.lift * 0.42); let tx, depth, speed, kick = false
    if (serve) { tx = this.box * dir * mix(1.4, 3.7, s.person ? clamp(0.5 - s.aim * 0.5 * this.box * p.team) : this.rnd()); depth = mix(4.6, 6.1, q); speed = 11.5 + 2 * q }
    else {
      if (s.person) { // the side: the stick decides; without it early goes across, late along the line, and a clean hit finds the free place
        const side = (REACH[s.kind].at[0] < 0 ? -1 : 1) * p.team * -1; tx = abs(s.aim) > 0.25 ? s.aim * 3.9 : q > 0.7 ? this.gap(o1, o2, 0) : clamp(b.x * 0.35 + clamp(s.early / 0.3, -1, 1) * 3.4 * side, -3.9, 3.9)
      } else tx = this.choose(p, o1, o2)
      if (fire && !o1.out && !o2.out) { const o = abs(o1.x - tx) + abs(o1.z) * 0.2 < abs(o2.x - tx) + abs(o2.z) * 0.2 ? o1 : o2; tx = mix(tx, o.x, 0.75); depth = clamp(abs(o.z) + 2, 5.5, 8.6) } else depth = 0
      kick = smash && !fire && q > 0.72 && abs(b.z) < 5.2; depth ||= kick ? 3.4 : smash ? mix(5.6, 7, this.rnd()) : lob ? mix(8, 8.8, q) : s.kind === 'volley' ? mix(5.4, 8.2, this.rnd()) : mix(6.4, 8.7, this.rnd() * 0.5 + q * 0.5)
      speed = fire ? 27 + b.burnt * 2 : smash ? mix(17, 27, q) : s.kind === 'volley' ? mix(10, 15.5, q) : mix(10, 16.2, q)
    } speed *= p.kp
    const tz = dir * depth, dx = tx - b.x, dz = tz - b.z; let T = lob ? 1.95 * sqrt(SEA / g) * 0.96 : hypot(dx, dz) / (speed * pace); const room = smash || fire ? 0.1 : serve ? 0.16 : 0.2
    for (let i = 0; i < 60; i++) { b.vx = dx / T; b.vz = dz / T; b.vy = 0.5 * g * T + (BALL - b.y) / T; const t = -b.z / b.vz; if (t <= 0 || b.y + b.vy * t - 0.5 * g * t * t - netAt(b.x + b.vx * t) >= room) break; T *= 1.035 }
    b.vx -= this.pull(this.u + S(T / 2)) * T * (serve ? 0.5 : 0.3) // everybody feels a little how the court leans; a serve finds its box
    b.power = fire ? 1 : smash ? mix(0.6, 1, q) : lob ? 0.15 : mix(0.2, 0.62, q); b.kind = smash ? 'smash' : lob ? 'lob' : s.kind; if (smash && q > 0.6) { b.up = 0.88; b.keep = 0.8 } if (kick) { b.up = 1.06; b.keep = 0.72 } if (fire) { b.up = 0.7; b.keep = 0.75 }
    // mistakes: into the net, or a little too long. Robots: a few, fewer beside a person. People: only a badly timed ball, and
    // only when the rally is long already.
    if (!serve && !fire) { const a = p.team > 0 ? 0 : 1, lead = this.score[a] - this.score[1 - a], weak = !this.people(p.team), bad = s.person ? smooth(0.5, 0.05, q) * smooth(3, 22, this.rally) * 0.6 : ((weak ? 0.035 : 0.012) + min(this.rally, 26) * (weak ? 0.007 : 0.004) + lead * 0.02 + (smash ? 0.03 : 0)) * this.robot(p).wild; if (this.rnd() < bad) { if (this.rnd() < 0.5) { const t = max(0.05, -b.z / b.vz); b.vy = (netAt(0) * 0.55 - b.y + 0.5 * g * t * t) / t } else { b.vz *= 1.34; b.vy *= 1.12 } } }
    // time holds its breath: a few ticks for every hit, slow motion for the great ones
    const big = smash && b.power > 0.72, perfect = s.person && q > 0.86; this.still = fire ? 6 : s.person ? 2 + round(b.power * 2.4) + (perfect ? 1 : 0) : big ? 3 : 1; if (fire) { this.slow = 38; this.slowK = 1 } else if (big) { this.slow = 18; this.slowK = 2 }
    if (s.person) p.taught++; p.stars += perfect ? 0.05 : 0.01; p.last = this.u; this.longest = max(this.longest, this.rally); this.look(b); this.planned = false
    this.tell('hit', p.i, { ball: b.id, kind: b.kind, stroke: s.kind, power: b.power, q, perfect, fire, hot, hits: b.hits, rally: this.rally, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, px: p.x, py: p.y, pz: p.z })
    // the pearl: good hits fill it. A robot beside a person gives it away at once.
    if (!serve && !fire && !p.pearl) { const due = !s.person && !this.flown && this.served > 2 && this.rally > 3 && this.persons && !this.people(p.team); p.charge += s.person ? perfect ? 1 : q > 0.6 ? 0.6 : 0.3 : due ? 2.4 : 0.4; if (p.charge >= 5) { p.charge = 0; p.pearl = 1; p.kept = false; this.tell('pearl', p.i, { level: 1 }, true) } }
    if (hot) b.burnt = max(b.burnt, 1); else if (fire) { p.pearl = 0; p.charge = 0 } else b.burnt = 0
  }
  // the free place on the other side
  gap(a, b, luck) { let best = 0, far = -1; for (let i = 0; i < 4; i++) { const x = -3.5 + i * 7 / 3, d = min(a.out ? 9 : abs(a.x + a.vx * 0.35 - x), b.out ? 9 : abs(b.x + b.vx * 0.35 - x)) + (luck ? this.R(0, luck) : 0); if (d > far) { far = d; best = x } } return best }
  // Where robots aim: often near a person, so that there is much to do; else where it is free.
  choose(p, a, b) { const r = this.rnd(), h = a.person && b.person ? r < 0.31 ? a : b : a.person ? a : b; if (h.person && !h.out && r < this.robot(p).kind) return clamp(h.x + this.R(-2.6, 2.6), -4, 4); return clamp(this.gap(a, b, 1.6) + this.R(-0.6, 0.6), -4.1, 4.1) }

  // ---- the burning ball takes somebody with it: through the glass, into the sea; the whale spits them out again
  throwOut(p, b, more = true) {
    const l = hypot(b.vx, b.vz) || 1, dx = b.vx / l, dz = b.vz / l, level = b.fire; Object.assign(p, { out: this.u, ox: p.x, oz: p.z, dx, dz, stroke: null, armed: 0, mine: false, vx: 0, vz: 0, vy: 0, wall: 0, sx: HOME[p.i][0], sz: HOME[p.i][1] }); p.plan.ball = -1; if (p.person) this.flown = true; this.tell('thrown', p.i, { by: b.who, x: b.x, y: b.y, z: b.z, dx, dz, level })
    const m = this.mate(p); if (level > 1 && more && !m.out) this.throwOut(m, b, false); if (!more) return
    // nobody is left: the ball goes with them. Else it jumps up from there, and whoever is left can still save the point.
    this.still = 7; this.slow = max(this.slow, 26); this.slowK = 1; if (m.out) { b.gone = true; b.vy = max(b.vy, 3); return this.dead(b, 'sea') }
    b.fire = 0; b.vx = clamp(-b.x * 0.25, -1, 1); b.vz = clamp(p.team * 4.5 - b.z, -2, 2) * 0.35; b.vy = b.g > 6 ? 7.4 : 4.2; b.y = max(b.y, 0.4); b.up = 0.76; b.keep = 0.87; b.bounces = 0; b.over = true; b.netted = false; b.kind = 'lob'; b.power = 0.2; this.look(b); this.planned = false
  }
  outside(p, dt) { // where one comes down again can be steered
    if (this.u - p.out < OUT) { if (this.u - p.out > OUT * 0.5) { p.sx = clamp(p.sx + p.wx * dt * 3.4, -4.4, 4.4); p.sz = p.team * clamp((p.sz + p.wz * dt * 3.4) * p.team, 1, 9.2) } return }
    p.out = 0; p.x = p.sx; p.z = p.sz; p.y = 0; p.vx = p.vz = p.vy = 0; this.planned = false; this.tell('back', p.i, { x: p.x, z: p.z })
  }

  // ==== RUNNING
  drive(p, dx, dz, dt, speed = p.run) {
    const l = hypot(dx, dz), k = 1 - Math.exp(-dt * (p.y > 0.05 ? 3.2 : l > 0.05 ? 11 : 14)); if (l > 1) { dx /= l; dz /= l } p.vx += (dx * speed - p.vx) * k; p.vz += (dz * speed - p.vz) * k; p.x += p.vx * dt; p.z += p.vz * dt; if (this.wild === 'roll') p.x += this.pull(this.u) * (this.air ? 0.8 : 0.44) * dt; this.fence(p, dx, dz)
  }
  fence(p, dx, dz) {
    const x = clamp(p.x, -W + 0.28, W - 0.28), z = p.team * clamp(p.z * p.team, 0.5, L - 0.3); p.wall = 0
    // in the sky one can run up the glass
    if (this.lift > 0.5 && p.y > 0.03 && p.y < 2.4 && (x !== p.x && dx * x > 0.5 * abs(x) || z !== p.z && dz * p.team > 0.5 && abs(z) > 5)) { p.vy = max(p.vy, 2.7); p.wall = x !== p.x ? 1 : 2 } if (x !== p.x) p.vx *= 0.2; if (z !== p.z) p.vz *= 0.2; p.x = x; p.z = z
  }
  goTo(p, x, z, dt, hurry = 1) { const dx = x - p.x, dz = z - p.z, d = hypot(dx, dz), v = min(p.run * hurry, sqrt(32 * d), d * 9); if (d < 0.02) return this.drive(p, 0, 0, dt); this.drive(p, dx / d * v / p.run, dz / d * v / p.run, dt) }
  // A person runs: exactly where they want, but the last half metre is found for them, and nobody overruns the ball.
  steer(p, dt) {
    const wx = p.wx, wz = p.wz, l = hypot(wx, wz), kind = 0.55, now = this.u, idle = (now - p.idle) * H; let vx = wx, vz = wz
    if (p.mine && p.plan.ball >= 0 && this.state === 'play') { const m = p.plan, dx = m.x - p.x, dz = m.z - p.z, d = hypot(dx, dz), left = (m.t - now) * H, ux = d > 1e-3 ? dx / d : 0, uz = d > 1e-3 ? dz / d : 0, along = l ? (wx * ux + wz * uz) / l : 0
      if (l < 0.12) { const k = smooth(0, 0.35, idle) * kind * smooth(0.06, 0.5, d); vx = ux * k * 1.5; vz = uz * k * 1.5 }
      else { p.idle = now; const help = kind * smooth(-0.3, 0.6, along) * smooth(3.4, 0.6, d); vx = mix(wx, ux * l, help); vz = mix(wz, uz * l, help); if (left < 1.1) { const stop = mix(1, along > 0 ? smooth(0, 0.55, d) : mix(0.4, 1, smooth(0, 1.1, d)), 0.85); vx *= stop; vz *= stop } }
    } else if (l < 0.12) { this.place(p); const dx = this.hx - p.x, dz = this.hz - p.z, d = hypot(dx, dz), k = smooth(0.3, 2.4, d) * 0.55 * smooth(0.5, 1.2, idle); if (d > 0.01) { vx = dx / d * k; vz = dz / d * k } } else p.idle = now
    this.drive(p, vx, vz, dt)
  }
  // where a player waits: together with the partner, nearer the net after a deep ball of its own. Into hx, hz.
  place(p) { const b = this.balls[0].live && !this.balls[0].dead ? this.balls[0] : this.balls[1], m = this.mate(p), deep = b.by === p.team && b.kind !== 'lob' ? 5 : 6.7; this.hx = m.out ? clamp(b.x, -4, 4) * 0.5 : m.mine && b.by !== p.team && abs(m.x) < 1.5 ? p.half * 2.9 : p.half * 2.35 + clamp(b.x, -4, 4) * 0.2; this.hz = p.team * deep }
  think(p, dt) {
    if (this.state === 'serve') return this.goTo(p, p.sx, p.sz, dt, 0.8)
    const m = p.plan; if (this.state === 'play' && p.mine && m.ball >= 0) {
      const b = this.balls[m.ball]; if (this.u - b.t0 < 38) return this.drive(p, 0, 0, dt); this.goTo(p, m.x + (p.whiff ? p.ex : 0), m.z + (p.whiff ? p.ez : 0), dt)
      if (!p.stroke && this.u >= m.t - REACH[m.kind].lead) { if (m.late > 0.35 && hypot(p.x - m.x, p.z - m.z) > 1.5) { p.mine = false; return } const [a, c] = this.pairs[p.team > 0 ? 1 : 0], near = abs(a.z) < 4.6 || abs(c.z) < 4.6; this.strike(p, m, { q: this.R(...this.robot(p).q), miss: p.whiff && !b.fire, lob: m.kind !== 'smash' && m.kind !== 'volley' && this.rnd() < (near ? 0.3 : 0.1), fire: b.fire ? 0 : p.pearl }) } return
    }
    this.place(p); this.goTo(p, this.hx, this.hz, dt, 0.72)
  }
  // up and down
  hover(p, dt) { if (p.y <= 0 && p.vy <= 0) return; p.vy -= this.g * dt; p.y += p.vy * dt; if (p.y <= 0) { const v = -p.vy; p.y = 0; p.vy = 0; if (v > 0.6) this.tell('land', p.i, { x: p.x, z: p.z, v }) } }
  move(p, n) {
    const dt = n * H, s = p.stroke; if (p.out) return this.outside(p, dt); if (p.armed > 0) { p.armed = max(0, p.armed - n); if (p.armed && this.state === 'play' && (!s || s.done)) { this.tryArmed(p); if (p.stroke !== s) return } else if (!p.armed) p.fire = 0 }
    if (s) {
      const T = s.at - s.begin, t = this.u + n - s.begin
      if (!s.done && t < T) { // on the way to the ball: the body arrives exactly when the racket does
        const k = t / T, k2 = k * k, k3 = k2 * k, h = T * H, a = 2 * k3 - 3 * k2 + 1, b = (k3 - 2 * k2 + k) * h, c = 3 * k2 - 2 * k3, x = a * s.x0 + b * s.vx0 + c * s.x, z = a * s.z0 + b * s.vz0 + c * s.z; p.vx = (x - p.x) / dt * 0.6; p.vz = (z - p.z) / dt * 0.6; p.x = x; p.z = z; p.y = s.y0 > 0.01 ? max(0, a * s.y0 + b * s.vy0 + c * s.y) : s.y * sin(k * PI / 2) ** 1.5; p.vy = 0; return
      }
      this.hover(p, dt); if (t > T + 28) p.person ? this.steer(p, dt) : this.think(p, dt); else this.drive(p, 0, 0, dt); if (p.stroke === s && t > T + s.long * 0.6) p.stroke = null; return
    }
    this.hover(p, dt); if (!p.person || this.state === 'serve') this.think(p, dt); else if (this.state === 'play') this.steer(p, dt); else this.drive(p, p.wx * 0.5, p.wz * 0.5, dt)
  }

  // ==== THE HANDS
  // What is held now, and what was pressed since the last tick. Somebody new takes the robot over where it stands.
  listen(p, h) {
    const on = !!h && !h.rest; if (on !== p.person) { p.person = on; p.taught = 0; p.armed = 0; p.whiff = false; p.skip = 0; this.refit = true; p.idle = this.u; p.held = on ? bits(h) : 0 } if (!on) { p.wx = p.wz = 0; return 0 }
    const l = hypot(h.x, h.z), k = l > 1 ? 1 / l : 1; p.wx = h.x * k; p.wz = h.z * k; const now = bits(h), fresh = now & ~p.held; p.held = now; p.skip = now & 1 ? p.skip + 1 : 0; return fresh
  }
  act(p, fresh) {
    const { state, phase } = this, st = p.stroke; if (st && !st.done && st.person) { if (abs(p.wx) > 0.3) st.aim = p.wx; if (p.held & 2) st.lob = true }
    if (!fresh) return
    if (fresh & 16) { if (this.persons <= 1) return this.renew(); if (phase === 'cup') p.ready = true }
    if (fresh & 3) { if (state === 'serve' && this.server === p.i && this.u - this.stateAt > 84) this.pressed = true; else if (state === 'play') this.press(p, !!(fresh & 2) && !(fresh & 1) || !!(p.held & 2)); p.ready = true }
    if (fresh & 4 && !p.out && p.y < 0.05 && !(st && !st.done)) { p.vy = this.lift > 0.5 ? 4.3 : 4.5; p.y = 0.02; this.tell('leap', p.i, { x: p.x, z: p.z }) }
    if (fresh & 8 && p.pearl) { if (state === 'play' && (p.mine && p.plan.ball >= 0 || p.stroke && !p.stroke.done && p.stroke.person)) this.press(p, false, p.pearl); else this.give(p) }
  }
  // The pearl flies to the partner, and grows on the way.
  give(p) { const m = this.mate(p); if (m.out || p.out) return; m.pearl = min(2, max(m.pearl, p.pearl) + 1); m.kept = true; m.charge = 0; p.pearl = 0; p.charge = 0; this.tell('gift', p.i, { to: m.i, level: m.pearl }, true) }

  // Who plays has changed: what everybody can is compared again. Several people: with the middle of them. One alone: with the middle of
  // all, and only what makes one better counts.
  fit() {
    const { players, able } = this, on = players.filter(p => p.person && able[p.i]); this.refit = false; for (const [of, k] of Object.entries(FIT)) { let sum = 0; for (const p of on) sum += clamp(able[p.i][of] ?? 50, 1, 99); const alone = on.length < 2, middle = alone ? 50 : sum / on.length; for (const p of players) { const e = on.includes(p) ? clamp((clamp(able[p.i][of] ?? 50, 1, 99) - middle) / 49, alone ? 0 : -1, 1) : 0; p[k] = 1 + EDGE * e } }
  }
  // whoever runs a lot is a little slower for a while
  breathe(p, dt) { const v = hypot(p.vx, p.vz) / RUN; p.tired = clamp(p.tired + (v > 0.35 ? v * v * dt / (BREATH * p.ks) : -dt / 9)); p.run = (p.person ? RUN : this.robot(p).run) * p.kr * (1 - 0.07 * smooth(0.35, 1, p.tired)) }

  // ==== THE EVENING
  go(phase) { this.phase = phase; this.phaseAt = this.tick; for (const p of this.players) { p.ready = false; p.skip = 0 } this.tell('phase', -1, { name: phase }, true) }
  set(air) { this.air = air; this.g = air ? SKY : SEA; this.lift = air }
  renew() { const { players } = this; Object.assign(this, { score: [0, 0], served: 0, first: -1, won: 0, why: '', over: false, risen: false, longest: 0, wild: '', came: 0, flown: false, bag: [], rally: 0 }); for (const p of players) Object.assign(p, { charge: 0, pearl: 0, mood: 0, out: 0, tired: 0, stars: 0 }); this.set(0); this.go('sea'); this.begin() }
  // a new point: who serves, from where
  begin() {
    if (this.first < 0) { this.first = 0; for (let i = 3; i >= 0; i--) if (this.players[ORDER[i]].person) this.first = i } const p = this.players[ORDER[(this.served + this.first) % 4]], box = this.box = this.served >> 2 & 1 ? -1 : 1, right = p.team * box; this.server = p.i; this.served++; this.to('serve'); this.pressed = false; this.rally = 0; const on = this.stays(); if (!on) this.wild = ''
    if (!this.air && !(on && this.wild === 'breath')) { if (this.lift) this.tell('float', -1, { on: false }); this.g = SEA; this.lift = 0 } const [b, b2] = this.balls; Object.assign(b, newBall(0), { by: p.team, who: p.i, box: -right, g: this.g }); b2.live = false; b2.dead = false; this.paths[0].n = this.paths[1].n = 0
    this.wildHit = this.served < 2 ? 7 : 3 + floor(this.rnd() * 2); p.sx = right * 1.55; p.sz = p.team * 7.35; const m = this.mate(p); m.sx = -right * 2.4; m.sz = p.team * 3.2
    for (const q of this.pairs[p.team > 0 ? 1 : 0]) { q.sx = q.half * 2.35; q.sz = q.team * (q.half === -right ? 7.9 : 5.6) } for (const q of this.players) { q.stroke = null; q.armed = 0; q.mine = false; q.plan.ball = -1; q.ready = false } this.tell('begin', p.i, { served: this.served })
  }
  // A ball is dead. With two balls the rally goes on with the other one.
  dead(b, why) {
    const good = why === 'twice' || why === 'back' || why === 'gone' || why === 'sea', team = good ? b.by : -b.by, side = team > 0 ? 0 : 1, other = this.balls[1 - b.id]; b.dead = true; b.fire = 0; this.score[side]++; if (good && b.who >= 0) this.players[b.who].stars++; this.over = this.score[side] >= TO; const more = other.live && !other.dead && !this.over; if (other.live && !more) other.dead = true
    this.tell('point', side, { why, hits: this.rally, by: b.who, ball: b.id, kind: b.kind, over: this.over, match: !this.over && this.score[side] === TO - 1, more, x: b.x, z: b.z }, true); this.won = side; this.why = why; if (this.over) { this.slow = 46; this.slowK = 1 } for (const p of this.players) { p.mood = p.team === team ? 1 : -1; if (!more) p.armed = 0 } if (more) { this.planned = false; for (const p of this.players) if (!p.stroke) { p.mine = false; p.plan.ball = -1 } return } this.to('point'); if (this.over || !this.stays() || this.phase === 'sea' && !this.risen && max(this.score[0], this.score[1]) >= 3) this.calm()
  }
  // The second ball: the whale throws it in, to the side that has nothing to do.
  second() { const a = this.balls[0], b = this.balls[1], to = a.by, T = this.air ? 2.6 : 1.7, x = this.R(-2.8, 2.8), z = to * this.R(4, 6.2); Object.assign(b, newBall(1), { live: true, by: -to, g: this.g, t0: this.u, x: this.wildDir * 1.5, y: 7.5, z: to * 0.6, hits: 2, kind: 'lob', over: true }); b.vx = (x - b.x) / T; b.vz = (z - b.z) / T; b.vy = 0.5 * b.g * T + (BALL - b.y) / T; this.look(b); this.planned = false; this.tell('second', 1, { x: b.x, y: b.y, z: b.z }) }
  evening() {
    const { tick, phase, state } = this, t = tick - this.phaseAt; let all = this.persons > 0; for (const p of this.players) if (p.person && p.skip < 60) all = false // a film is over earlier when everybody holds the button
    if (phase === 'rise' && (t >= FILM.rise || all && t > 90)) { this.set(1); this.go('sky'); this.begin() }
    else if (phase === 'dive') { if (t === 313) this.set(0); if (t >= FILM.dive || all && t > 90) { this.set(0); this.go('cup') } }
    else if (phase === 'cup') { // one person alone says when it goes on (act); several go on when all of them have said so, or after a while: nobody may take the cup away from the others
      const alone = this.persons === 1; let yes = this.persons > 0 && !alone; for (const p of this.players) { if (t < 300) p.ready = false; if (p.person && !p.ready) yes = false }
      if (yes || t > 60 * (alone ? 300 : 20)) this.renew()
    }
    else if (state === 'point' && phase !== 'rise') { const since = tick - this.stateTick; let ask = this.persons === 1 && since > 60; if (ask) for (const p of this.players) if (p.person && !p.ready) ask = false; if (since < 60) for (const p of this.players) p.ready = false; if (this.over ? since > 21 : since > (this.rally >= 7 ? 200 : 144) || ask) { if (this.over) { this.quiet(); this.go('dive') } else if (phase === 'sea' && !this.risen && max(this.score[0], this.score[1]) >= 3) { this.risen = true; this.quiet(); this.go('rise') } else this.begin() } }
  }

  // ==== ONE TICK
  step(hands) {
    this.tick++; this.persons = 0; const { players, balls } = this, fresh = this.fresh4 ??= [0, 0, 0, 0]; for (let i = 0; i < 4; i++) { fresh[i] = this.listen(players[i], hands[i]); if (players[i].person) this.persons++ } if (this.refit) this.fit()
    if (this.state === 'wait') { this.begin(); this.tell('phase', -1, { name: this.phase }, true) } for (let i = 0; i < 4; i++) if (players[i].person) this.act(players[i], fresh[i])
    this.evening(); if (this.still > 0) { this.still--; this.made = 0; return }
    let n = this.slow > 8 ? this.slowK : this.slow > 4 ? max(2, this.slowK) : this.slow > 0 ? 3 : 4; if (this.slow > 0) this.slow--; const play = this.state === 'play'
    // the first balls wait a little for somebody who has never played, if nobody else has to wait with them
    if (play && this.persons === 1) for (const p of players) if (p.person && p.taught < 3 && p.mine && p.plan.ball >= 0 && !p.stroke && !p.armed) { const left = p.plan.t - this.u; if (left > 14 && left < 92) n = 1 }
    if (play) { if (!this.planned) { this.planned = true; this.share(1); this.share(-1) } else if (this.tick % 6 === 0) for (const t of [1, -1]) if (this.people(t)) this.share(t, true) }
    if (this.state === 'point' || this.state === 'serve') { if (this.wild === 'jelly' || this.wild === 'breath') { if (this.wildEnd - this.u > 216) this.wildEnd += n } } // it waits until everybody is ready again
    if (this.wild === 'two' && play && !balls[1].live && !balls[1].dead && this.u > this.wildAt + WARN) this.second()
    for (const p of players) { this.breathe(p, n * H); this.move(p, n) } this.apart(); this.gifts()
    if (this.state === 'serve') this.serving(n)
    this.made = 0; for (let i = 0; i < n && !this.still; i++) { // a hit ends the tick: the picture shows the ball on the racket
      this.u++; this.made++
      for (const p of players) { const s = p.stroke; if (s && !s.done && this.u >= s.at) { s.done = true; if (s.kind === 'serve') { this.to('play'); const b = balls[0]; b.x = s.cx; b.y = s.cy; b.z = s.cz; b.t0 = this.u; this.hit(p, s, b) } else this.meets(p, s) } }
      for (const b of balls) if (b.live && !(this.state === 'serve' && b.id === 0)) {
        const why = this.fly(b, this.u, true); if (why && !b.dead && this.state === 'play') this.dead(b, why); if (b.y < -9) b.live = false
        if (b.fire && !b.dead && b.over) for (const p of players) if (p.team !== b.by && !p.out && !(p.stroke && !p.stroke.done) && hypot(b.x - p.x, b.z - p.z) < 0.6 && b.y > p.y - 0.1 && b.y < p.y + 1.75) { this.throwOut(p, b); break }
      }
      if (this.share2) { this.share2 = false; this.planned = false }
    }
  }
  // the ball bounces at the server's side until it is time. Nobody waits for a sleeping person longer than a few seconds.
  serving(n) {
    const p = this.players[this.server], b = this.balls[0], s = p.team, S1 = p.stroke, u = this.u + n; if (S1) { const k = clamp((u - S1.begin) / (S1.at - S1.begin)); b.x = S1.cx; b.z = S1.cz; b.y = k < 0.5 ? mix(1.25, 0.06, k / 0.5) : mix(0.06, S1.cy, sin((k - 0.5) * PI)); return }
    const t = (u - this.stateAt) * H, w = t * 1.55, k = w % 1; b.x = p.x + s * 0.46; b.z = p.z - s * 0.42; b.y = BALL + 3.12 * k * (1 - k) + p.y; if (floor(w) !== floor(w - n * H * 1.55) && t > 0.1) this.tell('dribble', p.i, { x: b.x, z: b.z })
    if (p.person) p.sx = clamp(p.sx + p.wx * n * H * 3, this.box > 0 === s > 0 ? 0.6 : -4.2, this.box > 0 === s > 0 ? 4.2 : -0.6); let all = !p.out && p.y < 0.05; for (const o of this.players) if (o.out) all = false
    if (all && hypot(p.x - p.sx, p.z - p.sz) < 0.3 && (p.person ? this.pressed || t > (this.persons === 1 ? 40 : 9) : t > 1.35)) { const r = REACH.forehand, by = p.person && this.pressed; p.stroke = { kind: 'serve', ball: 0, begin: this.u, at: this.u + 149, long: r.long - r.lead, cx: p.x - s * r.at[0], cy: 0.86, cz: p.z - s * r.at[2], x0: p.x, y0: 0, z0: p.z, vx0: 0, vy0: 0, vz0: 0, x: p.x, y: 0, z: p.z, q: by ? 0.9 : this.R(0.3, 0.8), early: 0, aim: p.wx, lob: false, person: by, miss: false, fire: 0, air: false, done: false }; this.tell('swing', p.i, { kind: 'serve', fire: 0 }) }
  }
  // two of a team do not stand in each other
  apart() { for (const [a, b] of this.pairs) { if (a.out || b.out || a.stroke && !a.stroke.done || b.stroke && !b.stroke.done || abs(a.y - b.y) > 1) continue; const dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz); if (d < 0.8 && d > 1e-6) { const k = (0.8 - d) * 0.08 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; this.keep(a); this.keep(b) } } }
  keep(p) { p.x = clamp(p.x, -W + 0.28, W - 0.28); p.z = p.team * clamp(p.z * p.team, 0.5, L - 0.3) }
  gifts() { if (this.tick % 40) return; for (const p of this.players) if (!p.person && p.pearl && !p.kept) { const m = this.mate(p); if (m.person && !m.pearl) { p.pearl = 0; m.pearl = 1; m.charge = 0; this.tell('gift', p.i, { to: m.i, level: 1 }, true) } } }

  // ==== SAVED AND LOADED
  save() { return { g: pick(this, GAME), score: [...this.score], bag: [...this.bag], planned: !!this.planned, b: this.balls.map(b => pick(b, THE_BALL)), q: this.paths.map(q => q.n ? [q.from, ...pick(q.start, THE_BALL)] : 0), p: this.players.map(p => pick(p, THE_PLAYER)), m: this.players.map(p => pick(p.plan, THE_PLAN)), k: this.players.map(p => p.stroke ? pick(p.stroke, THE_STROKE) : 0) } }
  load(o) {
    fill(this, GAME, o.g); this.score = [...o.score]; this.bag = [...o.bag]; this.planned = o.planned; o.b.forEach((a, i) => fill(this.balls[i], THE_BALL, a)); this.persons = 0
    o.p.forEach((a, i) => { const p = fill(this.players[i], THE_PLAYER, a), k = o.k[i]; fill(p.plan, THE_PLAN, o.m[i]); p.stroke = k ? fill(p.stroke ?? {}, THE_STROKE, k) : null; if (p.person) this.persons++ })
    o.q.forEach((a, i) => { const q = this.paths[i]; if (!a) { q.n = 0; return } const s = fill({}, THE_BALL, a.slice(1)); if (q.n && q.from === a[0] && q.wildAt === this.wildAt && q.wildEnd === this.wildEnd && same(s, q.start, THE_BALL)) return; q.from = a[0]; q.start = s; this.trace(q) })
  }
  // everything that is seen moving: four players, two balls, the jellyfish
  bodies() { const { places: l } = this; for (let i = 0; i < 4; i++) { const p = this.players[i]; l[i].x = p.x; l[i].y = p.y; l[i].z = p.z } for (let i = 0; i < 2; i++) { const b = this.balls[i]; l[4 + i].x = b.x; l[4 + i].y = b.y; l[4 + i].z = b.z } if (this.wild === 'jelly') this.jelly(this.u); else this.jy = -3; l[6].x = this.jx; l[6].y = this.jy; return l }
}
const inBox = b => abs(b.z) < SERVICE + 0.1 && b.x * b.box > -0.08, bits = h => (h.hit ? 1 : 0) | (h.lob ? 2 : 0) | (h.jump ? 4 : 0) | (h.power ? 8 : 0) | (h.again ? 16 : 0)
const part = v => typeof v === 'number' && v === v ? max(-1, min(1, v)) + 0 : 0
// VERSION: a new one whenever a number in here changes: only pages with the same rules as the server play together
export const VERSION = 'padel-3'
export const rules = {
  name: 'padel', VERSION, seats: 4, sides: [0, 0, 1, 1], order: ORDER,
  // able: what each player can, from their minutes ({ stamina, speed, power, form } 1 to 99, or null: a robot). A few percent, never more.
  // It may change while a game runs (game.able[seat] = …): it counts from the moment that seat has a person
  fresh: (seed, { able = null, level = 'normal' } = {}) => new Match(seed, able, level),
  // the end: null while they play. best: whoever hit the most winners
  result: game => { if (!game.over) return null; const side = game.score[0] >= TO ? 0 : 1; let best = side * 2; for (const p of game.players) { const b = game.players[best]; if (p.stars > b.stars + 1e-9 || p.stars === b.stars && p.person && !b.person) best = p.i } return { side, score: [...game.score], best } },
  step: (game, hands) => game.step(hands), save: game => game.save(), load: (game, saved) => game.load(saved), bodies: game => game.bodies(),
  // x, z: where to; hit, lob: a swing; jump; power: burn, or give the pearl away; rest: the robot plays for me; again: a new match, after the cup
  clean: h => { const o = h && typeof h === 'object' ? h : {}; return { x: part(o.x), z: part(o.z), hit: o.hit === true, lob: o.lob === true, jump: o.jump === true, power: o.power === true, rest: o.rest === true, again: o.again === true } }
}
