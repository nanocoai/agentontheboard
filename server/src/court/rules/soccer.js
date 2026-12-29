// SPDX-License-Identifier: Apache-2.0
// The soccer club: the rules of a match on the inside of a turning ring. Pure numbers: the same match in every page, on the
// server and in Node. Nothing in here knows about pictures.
//   Places are x, y, z in metres. The axis of the ring is the z axis, the grass lies 17 m away from it. a: the angle round the
//   ring (0 at the bottom: the goal of team 0; half a turn on, at the top: the goal of team 1), h: height over the grass,
//   w: across = z. Place = ((R - h) sin a, -(R - h) cos a, w). Up is towards the axis; everything falls away from it, the
//   harder the farther out: x'' = K2 x. That has an exact answer, so a pass can be aimed exactly.
//   A robot has its own up (ux, uy): on the grass the up of the place, in the air it turns slowly to where it will land.
//   Its hands and its face are told in that frame: x across, y along = (uy, -ux).
// All times are counted in ticks of 1/60 s. Every number is cut to 0.0001 at the end of a tick, so that saving loses nothing.
const { sqrt, abs, min, max, round, sign, imul, PI } = Math, TAU = 2 * PI
export const R = 17, W = 11, G0 = 13, DT = 1 / 60, BALL = 0.17, HIP = 0.86, WIDE = 3.6, HIGH = 2.6, LONG = 180, MOST = 3, TOP = 7.6, RISE = 13.4 // RISE: no faster upwards with the jet
const K2 = G0 / R, K = sqrt(K2), PLAYERS = 8, BALLS = 5, CAPS = 3, ticks = s => round(s * 60)
export const POWERS = ['giant', 'comet', 'magnet', 'ice'], ICE = 13 // so far from the goal the grass freezes
const LASTS = { swing: 18, slide: 34, dash: 16, dive: 46, tumble: 66, thud: 22 }, STRIKE = 4 // the foot meets the ball so many ticks after the swing began
export const WILD = { gravity: { warn: 130, long: ticks(9) }, rain: { warn: 90, long: ticks(12) }, puppy: { warn: 40, long: ticks(13) }, giant: { long: ticks(7) }, comet: { long: ticks(8) }, magnet: { long: ticks(6) }, ice: { long: ticks(8) } }

// ---- sums that give the same digits in every browser: only + - x / and roots
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, hyp = (x, y, z = 0) => sqrt(x * x + y * y + z * z), wrap = a => a - round(a / TAU) * TAU, cut = v => round(v * 1e4) / 1e4 + 0
const exp = x => { const q = x / 16; let s = 1, t = 1; for (let i = 1; i < 9; i++) { t *= q / i; s += t } s *= s; s *= s; s *= s; return s * s }
let SN = 0, CS = 1; const turn = a => { a -= round(a / TAU) * TAU; const h = a / 2, q = h * h, s = h * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110))))), c = 1 - q / 2 * (1 - q / 12 * (1 - q / 30 * (1 - q / 56 * (1 - q / 90 * (1 - q / 132))))); SN = 2 * s * c; CS = c * c - s * s }
const angle = (y, x) => { if (!x && !y) return 0; const m = abs(x), n = abs(y), flip = n > m; let q = flip ? m / n : n / m; q /= 1 + sqrt(1 + q * q); q /= 1 + sqrt(1 + q * q); const z = q * q; let a = 4 * q * (1 - z * (1 / 3 - z * (1 / 5 - z * (1 / 7 - z * (1 / 9 - z / 11))))); if (flip) a = PI / 2 - a; if (x < 0) a = PI - a; return y < 0 ? -a : a }
const e1 = exp(K * DT), CH1 = (e1 + 1 / e1) / 2, SH1 = (e1 - 1 / e1) / 2 / K, SK1 = (e1 - 1 / e1) / 2 * K
const LOOK = 26, CH = [], SH = []; for (let i = 0; i < LOOK; i++) { const e = exp(K * i / 10); CH.push((e + 1 / e) / 2); SH.push((e - 1 / e) / 2 / K) }
// luck: a number 0..1 that depends only on the match, the tick and what it is for. So one surprise does not change all others.
const luck = (g, k) => { let t = g.seed ^ imul(g.tick, 0x9E3779B1) ^ imul(k + 1, 0x85EBCA6B); t = imul(t ^ t >>> 15, 0x2C1B3C6D); t = imul(t ^ t >>> 12, 0x297A2D39); return ((t ^ t >>> 15) >>> 0) / 4294967296 }
export const ang = p => angle(p.x, -p.y), high = p => R - hyp(p.x, p.y)
export const place = (a, h, w, o = {}) => { turn(a); o.x = (R - h) * SN; o.y = -(R - h) * CS; o.z = w; return o }

// ---- the goals: an arch in the plane x = 0, one at the bottom, one at the top, open to both sides, a net in the plane
export const ARCH = []; for (let i = 0; i <= 24; i++) { turn(PI * i / 24); ARCH.push([WIDE * (CS < 0 ? -1 : 1) * sqrt(abs(CS)), i % 24 ? HIGH * sqrt(max(0, SN)) : 0]) }
export const inside = (w, h, less = 0) => { const p = w / (WIDE - less), q = h / (HIGH - less); return h > -0.5 && p * p * p * p + q * q * q * q < 1 }
let AW = 0, AH = 0; const frame = (w, h) => { let best = 1e9; for (let i = 0; i < 24; i++) { const [a, b] = ARCH[i], [c, d] = ARCH[i + 1], u = c - a, v = d - b, t = clamp(((w - a) * u + (h - b) * v) / (u * u + v * v)), x = a + u * t, y = b + v * t, q = (w - x) * (w - x) + (h - y) * (h - y); if (q < best) { best = q; AW = x; AH = y } } return sqrt(best) }

// ---- a new match
const player = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ux: 0, uy: 1, fx: 0, fy: 1, big: 1, leg: 0, hx: 0, hy: 0, ta: 0, tw: 0, th: 0, mood: 0.5, g: 1, act: 'run', at: 0, b: -1, load: 0, want: 0, aim: -1, fuel: 60, rest: 0, lock: 0, safe: 0, air: 0, jet: 0, had: 0, spin: 1, pow: '', hk: 0, hd: 0, hj: 0, hp: 0, early: 0, m: 'stay', tt: 0, pt: -1, hold: 0, good: 0, man: 0 }) // good: what they did for their team in this round. man: a person plays here
const ball = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grip: 0, on: 0, g: 0, by: -1, to: -1, last: -1, was: -1, age: 0, fire: 0, net: 0, out: 0, how: '' })
const FINE = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'ux', 'uy', 'fx', 'fy', 'big', 'leg', 'hx', 'hy', 'ta', 'tw', 'th', 'mood'], ALL = Object.keys(player()), BFINE = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'grip'], BALL_ALL = Object.keys(ball())
const GAME = ['seed', 'tick', 'phase', 'n', 'clock', 'round', 'mid', 'won', 'golden', 'wild', 'wn', 'who', 'next', 'before', 'since', 'pull', 'ate']
// able: what each player can, from their minutes ({ stamina, speed, power, form } 1 to 99, or null: a robot). A few percent, never more
// level: how good the robots are who play against people: 'easy', 'normal' or 'hard'. Or one for each team
function fresh(seed = 1, { able = null, level = 'normal' } = {}) {
  const g = { able: able ?? Array(PLAYERS).fill(null), level, seed: seed | 0, tick: 0, phase: 'ready', n: 0, clock: LONG * 60, score: [0, 0], wins: [0, 0], round: 1, mid: 1, won: -1, golden: 0, wild: '', wn: 0, who: -1, next: ticks(17), before: '', since: 900, pull: 1, ate: -1, events: [], players: Array.from({ length: PLAYERS }, player), balls: Array.from({ length: BALLS }, ball), pup: { x: 0, y: -R + 0.3, z: W + 2, vx: 0, vy: 0, vz: 0, on: 0, act: 'away', at: 0, b: -1, way: 1, side: 1 }, caps: Array.from({ length: CAPS }, (_, i) => ({ x: 0, y: 0, z: 0, on: 0, wait: ticks(9 + i * 8), kind: POWERS[i] })) }
  g.all = [...g.players, ...g.balls, g.pup, ...g.caps]; line(g); for (const c of g.caps) c.kind = POWERS[(luck(g, 900 + c.wait) * 4) | 0]; float(g); return g
}
// where somebody stands at the start of a round. mid: at which of the two middle lines the ball comes down
export const home = (g, i) => { const T = i >> 2, n = i & 3, dir = (T ? 1 : -1) * g.mid; return n === 3 ? [T ? PI - g.mid * 1.7 / R : g.mid * 1.7 / R, 0] : [g.mid * PI / 2 + dir * [4.4, 8.6, 8.6][n] / R, [0, -5.2, 5.2][n]] }
function line(g) { g.players.forEach((p, i) => { const T = i >> 2, [a, w] = home(g, i); Object.assign(p, player(), { pow: '' }); place(a, HIP, w, p); p.ux = -SN; p.uy = CS; p.fy = (T ? -1 : 1) * g.mid * ((i & 3) === 3 ? 1 : 1); p.fx = 0; p.ta = a; p.tw = w; p.mood = 0.35 + 0.4 * luck(g, i) }); for (const b of g.balls) Object.assign(b, ball()); g.balls[0].z = 0 }
const float = g => { g.caps.forEach((c, i) => { turn(g.tick / 60 * 0.2 + i * 2.1); c.x = 1.5 * CS; c.y = 1.5 * SN; turn(g.tick / 60 * 0.3 + i); c.z = (i - 1) * 5.4 + 1.1 * SN }) }

// ---- what the minutes give. Speed: running. Power: how hard a shot is. Stamina: the breath of the jet. Form: how close the ball stays.
// Each at most 4 in a hundred, told from the one among the people here who has the least of it. So equal people are exactly equal, and
// nobody is ever worse than the robots. Who plays alone with robots is told from the middle, 50.
const EDGE = Array.from({ length: PLAYERS }, () => ({ run: 1, shot: 1, air: 1, ball: 1 })), GIVES = [['run', 'speed'], ['shot', 'power'], ['air', 'stamina'], ['ball', 'form']], stat = (g, i, k) => { const v = g.able[i]?.[k]; return typeof v === 'number' && v === v ? clamp(v, 1, 99) : 50 }
function edges(g) { let n = 0; for (const p of g.players) n += p.man; for (const [to, from] of GIVES) { let least = n > 1 ? 99 : 50; g.players.forEach((p, i) => { if (p.man) least = min(least, stat(g, i, from)) }); for (let i = 0; i < PLAYERS; i++) EDGE[i][to] = g.players[i].man ? 1 + 0.04 * (stat(g, i, from) - least) / 98 : 1 } }

// ---- who has which ball
const say = (g, type, who, more) => { g.events.push({ type, who, ...more }) }
const well = (g, i, n) => { if (i >= 0 && g.phase === 'play') g.players[i].good += n } // points nobody sees: they say who was the best of the round
function take(g, b, i) { if (b.by >= 0) g.players[b.by].b = -1; const p = g.players[i]; b.by = i; b.to = -1; b.fire = 0; b.g = 0; b.grip = 0; b.age = 0; b.how = ''; p.b = g.balls.indexOf(b); p.had = 0; if (b.last !== i) { b.was = b.last; b.last = i } if (p.act !== 'swing') p.mood = 0.3 + 0.45 * luck(g, 40 + i) }
function lose(g, b, lock = 14) { if (b.by >= 0) { const p = g.players[b.by]; p.b = -1; p.lock = max(p.lock, lock); if (p.act === 'hold') p.act = 'run' } b.by = -1; b.age = 0; b.grip = 0 }
function tumble(g, i, vx, vy, vz, long = 0) { const p = g.players[i]; if (p.safe > 0 || p.act === 'tumble') return false; if (p.b >= 0) lose(g, g.balls[p.b], 40); p.act = 'tumble'; p.at = -long; p.vx += vx; p.vy += vy; p.vz += vz; p.load = p.want = 0; p.g = 0; p.jet = 0; say(g, 'tumble', i, { x: p.x, y: p.y, z: p.z }); return true }
const frozen = (g, T, p) => g.wild === 'ice' && g.who >> 2 !== T && g.wn >= 0 && abs(p.x) < ICE && (g.who >> 2 ? -p.y : p.y) > 6
const heavy = g => g.pull > 0.5

// The ball gets the speed with which it is at (x, y, z) after T seconds.
function send(g, b, x, y, z, T) { if (heavy(g)) { const e = exp(K * T), c = (e + 1 / e) / 2, q = K / ((e - 1 / e) / 2); b.vx = (x - b.x * c) * q; b.vy = (y - b.y * c) * q } else { b.vx = (x - b.x) / T; b.vy = (y - b.y) / T } b.vz = (z - b.z) / T }

// ---- which friend a pass goes to: the one in the direction of the stick, better free than near
export function mate(g, i, dx, dy) {
  const T = i >> 2, p = g.players[i], a = ang(p); let best = -1, most = 0.15
  for (let j = T * 4; j < T * 4 + 4; j++) { if (j === i) continue; const q = g.players[j]; if (q.act === 'tumble') continue; const da = wrap(ang(q) - a) * R, dw = q.z - p.z, d = hyp(da, dw) + 0.01, on = (da * dy + dw * dx) / d; if (on < 0.35 && d < 40) continue; let near = 9; for (let k = 0; k < PLAYERS; k++) if (k >> 2 !== T) { const f = g.players[k]; near = min(near, hyp(f.x - q.x, f.y - q.y, f.z - q.z)) } const s = on * 1.5 - d * 0.017 + min(near, 5) * 0.07 - ((j & 3) === 3 ? 0.5 : 0) - (p.x * q.x < 0 && abs(p.x) < 5 && (T ? p.y : -p.y) > 8 ? 1.5 : 0); if (s > most) { most = s; best = j } }
  return best
}
// The foot (or the head) meets the ball. aim < 0: a pass; 0..1: a shot, loaded so far.
function strike(g, p, i, b) {
  const T = i >> 2, a = ang(p), tx = p.uy, ty = -p.ux, comet = g.wild === 'comet' && g.who === i && g.wn >= 0, l = hyp(p.hx, p.hy), dx = l > 0.25 ? p.hx / l : p.fx, dy = l > 0.25 ? p.hy / l : p.fy, up = p.g ? 0 : (b.x - p.x) * p.ux + (b.y - p.y) * p.uy
  let kind = p.aim < 0 ? 'pass' : 'shot'; lose(g, b, 13); b.g = 0; b.to = -1; b.fire = 0
  if (!p.g) kind = up > 0.35 ? (b.x - p.x) * (tx * p.fy) + (b.y - p.y) * (ty * p.fy) + (b.z - p.z) * p.fx < 0.05 ? 'overhead' : 'header' : p.aim < 0 ? 'pass' : 'volley'
  if ((i & 3) === 3 && p.had > 0 && p.early === 9) kind = p.aim < 0 ? 'throw' : 'punt'
  const goal = T ? -1 : 1, d = wrap((T ? 0 : PI) - a), way = d < 0 ? -1 : 1, D = hyp(p.x, p.y - goal * (R - 1), p.z), helps = p.aim >= 0 && kind !== 'punt' && (dy * way > 0.2 || abs(d) > 2.2 || !p.g && D < 24) && D < 36
  if (p.aim < 0) { // to a friend: along the grass when he is near and the way is free, else through the air
    let j = p.pt >= 0 ? p.pt : mate(g, i, dx, dy); if (j >= 0) {
      const q = g.players[j], qa = ang(q), da = wrap(qa - a) * R, dw = q.z - p.z, long = hyp(da, dw), own = (T ? p.y : -p.y) > 8 && p.x * q.x < 0 && abs(p.x) < 9, low = p.g && q.g && heavy(g) && long < 15 && !own && !between(g, p, q, T), va = q.vx * q.uy - q.vy * q.ux
      if (low) { const v = sqrt(60 + 4.4 * long), t = long / (v - 1.4), ea = da + va * t * 0.8, ew = dw + q.vz * t * 0.8, e = hyp(ea, ew) + 1e-6, s = min(v, 13.8); b.vx = tx * s * ea / e; b.vy = ty * s * ea / e; b.vz = s * ew / e; b.g = high(b) < 0.3 ? 1 : 0 }
      else { const c = hyp(q.x - p.x, q.y - p.y, dw), t = own ? max(1.45, 0.5 + c / 23) : 0.5 + c / 23; if (q.g && heavy(g)) { place(qa + va * t * 0.85 / R, 0.75, clamp(q.z + q.vz * t * 0.85, 1 - W, W - 1), AIM) } else { const w = heavy(g) ? 1 : 0, e = exp(K * t), ch = w ? (e + 1 / e) / 2 : 1, sh = w ? (e - 1 / e) / 2 / K : t; AIM.x = q.x * ch + q.vx * sh; AIM.y = q.y * ch + q.vy * sh; AIM.z = clamp(q.z + q.vz * t, 1 - W, W - 1); const r = hyp(AIM.x, AIM.y); if (r > R - 0.8) { AIM.x *= (R - 0.8) / r; AIM.y *= (R - 0.8) / r } } send(g, b, AIM.x, AIM.y, AIM.z, t) }
      b.to = j
    } else { b.vx = p.vx * 0.4 + tx * dy * 11 + p.ux * 2.4; b.vy = p.vy * 0.4 + ty * dy * 11 + p.uy * 2.4; b.vz = p.vz * 0.4 + dx * 11 }
  } else if (helps) { // at the goal: into the corner the stick points to, or the one the keeper is far from
    const kp = g.players[(1 - T) * 4 + 3], v = comet ? 36 : (15.5 + 12.5 * p.aim) * (p.big > 1.5 ? 1.2 : 1) * EDGE[i].shot, side = abs(p.hx) > 0.35 && l > 0.25 ? sign(p.hx) : kp.z > 0.15 ? -1 : kp.z < -0.15 ? 1 : luck(g, 7) < 0.5 ? 1 : -1, off = (0.14 + D * 0.05) * (comet ? 0.3 : 1) * (kind === 'shot' ? 1 : 1.3), w = side * (2.6 - luck(g, 11) * 1.3) + (luck(g, 12) + luck(g, 13) - 1) * off * 2, h = 0.35 + luck(g, 14) * 1.25 + (luck(g, 15) + luck(g, 16) - 1) * off
    send(g, b, 0, goal * (R - max(0.25, h)), clamp(w, 0.6 - W, W - 0.6), D / v)
  } else { const v = comet ? 34 : (13 + 13 * p.aim) * EDGE[i].shot, lift = kind === 'punt' ? 0.75 : 0.2 + 0.22 * p.aim, q = v / sqrt(1 + lift * lift); b.vx = (tx * dy + p.ux * lift) * q; b.vy = (ty * dy + p.uy * lift) * q; b.vz = dx * q }
  if (kind === 'punt') { const t = 1.9; place(a + way * 2.5, 0.6, clamp(p.hx * 6 + (luck(g, 17) - 0.5) * 5, -8, 8), AIM); send(g, b, AIM.x, AIM.y, AIM.z, t) }
  if (comet) { b.fire = 1; stop(g) }
  if (helps) well(g, i, 1); b.how = comet ? 'comet' : kind; b.age = 0; p.pt = -1; p.early = 0; say(g, 'kick', i, { kind, comet, power: p.aim < 0 ? 0.2 : p.aim, at: helps ? 1 : 0, x: b.x, y: b.y, z: b.z, v: hyp(b.vx, b.vy, b.vz) })
}
const AIM = { x: 0, y: 0, z: 0 }
// Is a rival in the way of a pass along the grass?
function between(g, p, q, T) { const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, l = dx * dx + dy * dy + dz * dz + 1e-6; for (let k = (1 - T) * 4; k < (1 - T) * 4 + 4; k++) { const f = g.players[k], t = ((f.x - p.x) * dx + (f.y - p.y) * dy + (f.z - p.z) * dz) / l; if (t > 0.08 && t < 0.95 && hyp(f.x - p.x - dx * t, f.y - p.y - dy * t, f.z - p.z - dz * t) < 1.7) return true } return false }

// ---- one robot, one tick
const FAST = { c: 0.9689, s: 0.2474 }, SLOW = { c: 0.9888, s: 0.1494 } // 15 and 9 radians a second
function face(p, x, y, q) { const c = p.fx * x + p.fy * y, s = p.fy * x - p.fx * y; if (c >= q.c) { p.fx = x; p.fy = y } else { const k = s >= 0 ? q.s : -q.s, fy = p.fy * q.c - p.fx * k, fx = p.fx * q.c + p.fy * k, l = hyp(fx, fy); p.fx = fx / l; p.fy = fy / l } }
function move(g, p, i, h) {
  const T = i >> 2, keeper = (i & 3) === 3, wait = g.phase === 'ready'; let hx = wait ? 0 : h.x, hy = wait ? 0 : h.y, l = hyp(hx, hy); if (l > 1) { hx /= l; hy /= l; l = 1 } if (l < 0.12) hx = hy = l = 0
  const kick = h.kick && !p.hk, left = !h.kick && p.hk, dash = h.dash && !p.hd, jump = h.jump && !p.hj, use = h.power && !p.hp; p.hk = h.kick ? 1 : 0; p.hd = h.dash ? 1 : 0; p.hj = h.jump ? 1 : 0; p.hp = h.power ? 1 : 0; p.hx = hx; p.hy = hy
  if (p.rest > 0) p.rest--; if (p.lock > 0) p.lock--; if (p.safe > 0) p.safe--; if (p.want > 0) p.want--; if (p.early > 0 && p.early < 9) p.early--; p.at++; p.had++
  if (LASTS[p.act] && p.at >= LASTS[p.act]) { if (p.act === 'tumble') p.safe = 45; p.act = 'run'; p.at = 0 }
  const down = p.act === 'tumble' || p.act === 'slide' || p.act === 'dive' || p.act === 'thud'; if (wait) { p.load = p.want = 0; return stand(p, i) }
  // the kick: tap for a pass, hold for a shot; pressed a little too early it still counts
  if (!down) { if (kick) p.load = 1; else if (h.kick && p.load) p.load = min(p.load + 1, 60); if (left && p.load) { p.aim = p.load < 11 ? -1 : clamp((p.load - 10) / 32); p.want = 17; p.load = 0 } } else p.load = p.want = 0
  if (p.want > 0 && p.act !== 'swing') { let b = p.b >= 0 ? g.balls[p.b] : null; if (!b && p.lock <= 0) for (const q of g.balls) if (q.on && q.by < 0 && !q.net && reach(p, q) < (p.g ? 0.95 : 1.35) * p.big) { b = q; break } if (b) { const held = p.act === 'hold'; if (b.by !== i) take(g, b, i); p.act = 'swing'; p.at = 0; p.want = 0; p.early = held ? 9 : 0; say(g, 'swing', i, { aim: p.aim, air: p.g ? 0 : 1 }) } }
  if (p.act === 'swing' && p.at === STRIKE && p.b >= 0) strike(g, p, i, g.balls[p.b])
  if (use && p.pow) { if (g.wild === '' && g.phase === 'play') { begin(g, p.pow, i); p.pow = '' } else say(g, 'busy', i) }
  // size: a giant grows in half a second
  const giant = g.wild === 'giant' && g.who === i; if (p.big !== (giant ? 3 : 1)) p.big = giant ? min(3, p.big + 0.07) : max(1, p.big - 0.09)
  const hip = HIP * p.big, r = hyp(p.x, p.y) || 1e-6, lx = -p.x / r, ly = -p.y / r
  // dash: with the ball a burst, without it a slide; the keeper dives; in the air a push of the jet
  if (dash && !down && p.rest <= 0 && p.act !== 'hold') {
    const dx = l > 0.2 ? hx / l : p.fx, dy = l > 0.2 ? hy / l : p.fy, v = p.act === 'joy' ? 9 : 12.2; let ok = true
    if (keeper && p.b < 0 && p.g && abs(p.x) < 7 && p.y * (T ? 1 : -1) > 9) { const v = 9.4 * (l > 0.2 ? max(0.35, l) : 1); p.act = 'dive'; p.vx = p.uy * dy * v; p.vy = -p.ux * dy * v; p.vz = dx * v; if (h.jump) { p.vx += p.ux * 4; p.vy += p.uy * 4; p.g = 0 } }
    else if (p.g) { p.act = p.b >= 0 || g.phase !== 'play' ? 'dash' : 'slide'; p.vx = p.uy * dy * v; p.vy = -p.ux * dy * v; p.vz = dx * v; if (p.act === 'dash') p.safe = max(p.safe, 13) }
    else if (p.fuel >= 14) { p.fuel -= 14; const vu = p.vx * p.ux + p.vy * p.uy; p.vx = p.uy * dy * 11.5 + p.ux * vu; p.vy = -p.ux * dy * 11.5 + p.uy * vu; p.vz = dx * 11.5; p.act = 'dash' } else ok = false
    if (ok) { p.at = 0; p.rest = 66; p.fx = dx; p.fy = dy; say(g, p.act === 'dash' ? 'dash' : p.act, i, { x: p.x, y: p.y, z: p.z }) }
  }
  if (jump) p.early = p.early === 9 ? 9 : 8
  p.jet = 0
  if (p.g) { // ---- on the grass
    p.ux = lx; p.uy = ly; const tx = ly, ty = -lx, ice = frozen(g, T, p); let va = p.vx * tx + p.vy * ty, vw = p.vz
    const net = abs(p.x) < 0.45 && inside(p.z, 0.5), top = (p.b >= 0 ? 6.9 : TOP) * (keeper ? 0.9 : 1) * (p.load > 10 ? 0.75 : 1) * (p.act === 'hold' ? 0.5 : 1) * (giant ? 1.12 : 1) * (net ? 0.42 : 1) * EDGE[i].run, slip = p.act === 'slide' ? 11 : p.act === 'tumble' ? 12 : p.act === 'thud' ? 26 : p.act === 'dive' ? 13 : p.act === 'dash' ? 4 : 0
    if (slip) { const s = hyp(va, vw), k = s > 1e-4 ? max(0, s - (ice ? 2 : slip) * DT) / s : 0; va *= k; vw *= k } else { const da = hy * top - va, dw = hx * top - vw, d = hyp(da, dw), most = (ice ? 5 : l ? 34 : 30) * DT, k = d > most ? most / d : 1; va += da * k; vw += dw * k }
    if (l && !down && p.act !== 'swing') face(p, hx / l, hy / l, p.b >= 0 || p.load ? SLOW : FAST)
    const s = hyp(va, vw), th = va * DT / r, q = th * th, c = 1 - q / 2, n = th * (1 - q / 6), x = p.x * c - p.y * n, y = p.x * n + p.y * c, f = (R - hip) / hyp(x, y); p.x = x * f; p.y = y * f; p.z += vw * DT
    { const m = hyp(p.x, p.y); p.ux = -p.x / m; p.uy = -p.y / m } p.vx = p.uy * va; p.vy = -p.ux * va; p.vz = vw
    if (s > 0.25 && !down) { p.leg += s * DT / (0.9 + 0.33 * s) / p.big; if (p.leg >= 1) p.leg -= 1 } // one turn of the legs: two steps
    if (p.fuel < 60 && g.tick % 2) p.fuel++
    if (p.early > 0 && p.early < 9 && !down) { const v = heavy(g) ? 6.3 : 4; p.vx += p.ux * v; p.vy += p.uy * v; p.g = 0; p.air = 0; p.early = 0; p.spin = p.fy >= 0 ? 1 : -1; say(g, 'jump', i, { x: p.x, y: p.y, z: p.z }) }
    else if (!heavy(g)) { p.g = 0; p.air = 9; p.vx += p.ux * 0.6; p.vy += p.uy * 0.6 }
  } else fly(g, p, i, h, hx, hy, l, down, r, lx, ly, hip)
  // glass on both sides, posts, and the edge of the arch
  const edge = W - 0.42 * p.big; if (abs(p.z) > edge) { const v = abs(p.vz); p.z = sign(p.z) * edge; p.vz *= -0.35; if (v > 4.5) say(g, 'glass', i, { x: p.x, y: p.y, z: sign(p.z) * W, v }); if (!heavy(g) && l) p.vz -= sign(p.z) * 4 }
  if (abs(p.x) < 0.5 && r > R - 4 && abs(p.z) < 4.4) { const d = frame(p.z, clamp(R - r, 0, 1.4)), m = hyp(p.x, d), k = 0.46; if (m < k && m > 1e-3) { const ow = p.z - AW; p.x += p.x / m * (k - m); p.z += (d > 1e-3 ? ow / d : 0) * d / m * (k - m) } }
}
function stand(p, i) { p.vx = p.vy = p.vz = 0; p.g = 1; if (p.fuel < 60) p.fuel++ }
function fly(g, p, i, h, hx, hy, l, down, r, lx, ly, hip) {
  p.air++; const w = g.pull, tx = p.uy, ty = -p.ux
  if (heavy(g)) {
    if (l && !down) { const va = p.vx * tx + p.vy * ty, da = hy * 8.6 - va, dw = hx * 8.6 - p.vz, d = hyp(da, dw), k = min(1, 15 * DT / (d + 1e-6)); p.vx += tx * da * k; p.vy += ty * da * k; p.vz += dw * k }
    if (h.jump && p.air > 8 && p.fuel > 0 && !down) { if (EDGE[i].air === 1 || luck(g, 500 + i) >= EDGE[i].air - 1) p.fuel--; const vu = p.vx * p.ux + p.vy * p.uy; if (vu < RISE) { p.vx += p.ux * 35 * DT; p.vy += p.uy * 35 * DT } p.jet = 1 }
  } else if (!down) { // nothing weighs anything: swimming. By itself the robot rises or sinks to the height of the ball near it
    const b = near(g, p), va = p.vx * tx + p.vy * ty, da = l ? hy * 6 - va : -va * 0.25, dw = l ? hx * 6 - p.vz : -p.vz * 0.25, d = hyp(da, dw), k = min(1, 11 * DT / (d + 1e-6)); p.vx += tx * da * k; p.vy += ty * da * k; p.vz += dw * k
    const vu = p.vx * p.ux + p.vy * p.uy, up = h.jump ? 6.5 : b ? clamp(((b.x - p.x) * p.ux + (b.y - p.y) * p.uy - 0.2) * 2.2, -4.5, 4.5) : clamp((1.8 - (R - r)) * 0.8, -2, 1), e = clamp(up - vu, -9 * DT, 9 * DT); p.vx += p.ux * e; p.vy += p.uy * e; p.jet = h.jump ? 1 : 0
  }
  if (l && !down && p.act !== 'swing') face(p, hx / l, hy / l, SLOW)
  if (w >= 1) { const x = p.x * CH1 + p.vx * SH1, y = p.y * CH1 + p.vy * SH1; p.vx = p.x * SK1 + p.vx * CH1; p.vy = p.y * SK1 + p.vy * CH1; p.x = x; p.y = y } else { p.vx += p.x * K2 * w * DT; p.vy += p.y * K2 * w * DT; p.x += p.vx * DT; p.y += p.vy * DT } p.z += p.vz * DT
  // the feet turn to where the robot falls, slowly near the axis
  const m = hyp(p.x, p.y); if (m > 0.3) { const nx = -p.x / m, ny = -p.y / m, c = p.ux * nx + p.uy * ny; let s = p.ux * ny - p.uy * nx; const q = m / R, most = (heavy(g) ? 1.7 + 8.5 * q * q : 1.2 + 1.6 * q) * DT; if (c > 0 && abs(s) < most) { p.ux = nx; p.uy = ny } else { if (c < -0.97 && abs(s) < 0.2) s = p.spin; const e = s >= 0 ? most : -most, ux = p.ux - p.uy * e, uy = p.uy + p.ux * e, z = hyp(ux, uy); p.ux = ux / z; p.uy = uy / z } }
  if (m > R - hip) { const nx = -p.x / m, ny = -p.y / m, v = -(p.vx * nx + p.vy * ny), f = (R - hip) / m; p.x *= f; p.y *= f
    if (heavy(g)) { if (v > 0) { p.vx += nx * v; p.vy += ny * v } p.g = 1; p.ux = nx; p.uy = ny; p.air = 0; if (p.act === 'dash') p.act = 'run'; if (v > 3) say(g, 'land', i, { v, x: p.x, y: p.y, z: p.z }); if (v > 15.4 && p.act !== 'tumble') { p.act = 'thud'; p.at = 0 } }
    else if (v > 0) { p.vx += nx * v * 1.35; p.vy += ny * v * 1.35; if (l || h.jump) { p.vx += nx * 3; p.vy += ny * 3 } } }
}
const near = (g, p) => { let best = null, d = 10; for (const b of g.balls) if (b.on && !b.net) { const q = hyp(b.x - p.x, b.y - p.y, b.z - p.z); if (q < d) { d = q; best = b } } return best }
// How far a ball is from the body (a line from the feet to the head).
const reach = (p, b) => { const dx = b.x - p.x, dy = b.y - p.y, dz = b.z - p.z; if (p.act === 'dive') { const ax = p.uy * p.fy, ay = -p.ux * p.fy, t = clamp(dx * ax + dy * ay + dz * p.fx, -0.6, 1.05); return hyp(dx - ax * t, dy - ay * t, dz - p.fx * t) } const t = clamp(dx * p.ux + dy * p.uy, -0.62 * p.big, 0.68 * p.big); return hyp(dx - p.ux * t, dy - p.uy * t, dz) }

// ---- robots among each other
function bump(g) {
  const P = g.players
  for (let i = 0; i < PLAYERS; i++) for (let j = i + 1; j < PLAYERS; j++) {
    const p = P[i], q = P[j], dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, k = 0.42 * (p.big + q.big), s = dx * dx + dy * dy + dz * dz; if (s > 6 && p.big + q.big < 2.2) continue
    const d = sqrt(s) || 1e-4, foes = i >> 2 !== j >> 2
    if (foes) { trip(g, p, i, q, j, d); trip(g, q, j, p, i, d) }
    if (d < k) { const nx = dx / d, ny = dy / d, nz = dz / d, o = (k - d) / 2, v = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny + (q.vz - p.vz) * nz; if (p.big > 1.6 && foes) { if (tumble(g, j, nx * 7 + q.ux * 5, ny * 7 + q.uy * 5, nz * 7)) continue } if (q.big > 1.6 && foes) { if (tumble(g, i, -nx * 7 + p.ux * 5, -ny * 7 + p.uy * 5, -nz * 7)) continue } p.x -= nx * o; p.y -= ny * o; p.z -= nz * o; q.x += nx * o; q.y += ny * o; q.z += nz * o; if (v < 0) { const m = v * 0.6; p.vx += nx * m; p.vy += ny * m; p.vz += nz * m; q.vx -= nx * m; q.vy -= ny * m; q.vz -= nz * m } }
  }
}
// p slides into q: with the ball q goes down and the ball is free, without it he only stumbles aside
function trip(g, p, i, q, j, d) { if (p.act !== 'slide' || p.at > 28 || d > 1.15 * q.big + 0.1 || q.act === 'tumble' || q.safe > 0 || q.act === 'hold' || q.early === 9 || q.big > 1.6) return; const has = q.b >= 0; if (!has) return; if (!q.g && R - hyp(q.x, q.y) - HIP > 0.7) return; const b = g.balls[q.b]; if (g.wild === 'magnet' && g.who === j) return; tumble(g, j, p.vx * 0.35 + q.ux * 3.2, p.vy * 0.35 + q.uy * 3.2, p.vz * 0.35); b.vx = p.vx * 0.75 + q.ux * 2.6; b.vy = p.vy * 0.75 + q.uy * 2.6; b.vz = p.vz * 0.75; b.g = 0; b.last = i; say(g, 'tackle', i, { whom: j, x: q.x, y: q.y, z: q.z }) }

// ---- one ball, one tick
function roll(g, b, k) {
  b.age++; if (b.out > 0 && --b.out === 0) { b.on = 0; b.net = 0; say(g, 'gone', k, { x: b.x, y: b.y, z: b.z }); return }
  if (b.by >= 0) return carried(g, b, k)
  const x0 = b.x, y0 = b.y, z0 = b.z, w = g.pull
  if (b.net) { // caught: the net gives, holds and swings back
    b.vx += (-95 * b.x - 7.5 * b.vx) * DT; b.vy += b.y * K2 * w * DT - b.vy * 4 * DT; b.vz -= b.vz * 5 * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT; const r = hyp(b.x, b.y); if (r > R - BALL) { b.x *= (R - BALL) / r; b.y *= (R - BALL) / r; b.vy *= -0.3 } return }
  if (g.wild === 'magnet' && g.wn >= 0) { const p = g.players[g.who], dx = p.x - b.x, dy = p.y - b.y, dz = p.z - b.z, d = hyp(dx, dy, dz); if (d < 16 && d > 0.3) { const v = 15 / d, q = 7 * DT; b.vx += (dx * v - b.vx) * q; b.vy += (dy * v - b.vy) * q; b.vz += (dz * v - b.vz) * q; if (d > 1.2) b.g = 0 } }
  if (b.g && w > 0.5) {
    const r = hyp(b.x, b.y), tx = -b.y / r, ty = b.x / r; let va = b.vx * tx + b.vy * ty, vw = b.vz; const s = hyp(va, vw), slow = (g.wild === 'ice' && abs(b.x) < ICE ? 0.4 : 2.2) * DT, q = s > slow ? (s - slow) / s : 0; va *= q; vw *= q
    const th = va * DT / r, n = th * th, c = 1 - n / 2, e = th * (1 - n / 6), x = b.x * c - b.y * e, y = b.x * e + b.y * c, f = (R - BALL) / hyp(x, y); b.x = x * f; b.y = y * f; b.z += vw * DT; const m = hyp(b.x, b.y); b.vx = -b.y / m * va; b.vy = b.x / m * va; b.vz = vw
  } else {
    b.g = 0; if (w >= 1) { const x = b.x * CH1 + b.vx * SH1, y = b.y * CH1 + b.vy * SH1; b.vx = b.x * SK1 + b.vx * CH1; b.vy = b.y * SK1 + b.vy * CH1; b.x = x; b.y = y } else { b.vx += b.x * K2 * w * DT; b.vy += b.y * K2 * w * DT; b.x += b.vx * DT; b.y += b.vy * DT; if (w === 0) { b.vx *= 0.9985; b.vy *= 0.9985; b.vz *= 0.9985 } } b.z += b.vz * DT
    const r = hyp(b.x, b.y); if (r > R - BALL) { const nx = b.x / r, ny = b.y / r, v = b.vx * nx + b.vy * ny, f = (R - BALL) / r; b.x *= f; b.y *= f; if (v > 0) { if (v > 1.5 || w < 0.5) { const e = w < 0.5 ? 0.9 : 0.6, s = b.fire ? 1 : 0.88; b.vx = (b.vx - nx * v) * s - nx * v * e; b.vy = (b.vy - ny * v) * s - ny * v * e; b.vz *= s; say(g, 'bounce', PLAYERS + k, { v, on: 'grass', x: b.x, y: b.y, z: b.z }) } else { b.vx -= nx * v; b.vy -= ny * v; b.g = 1 } } }
  }
  if (abs(b.z) > W - BALL) { const v = abs(b.vz); b.z = sign(b.z) * (W - BALL); b.vz = -sign(b.z) * v * 0.78; if (v > 1) say(g, 'bounce', PLAYERS + k, { v, on: 'glass', x: b.x, y: b.y, z: sign(b.z) * W }) }
  // the arch: posts and bar throw it back, between them it is a goal
  if (abs(b.x) < 0.75 || x0 * b.x < 0) { const cross = x0 * b.x < 0, t = cross ? x0 / (x0 - b.x) : 1, y = y0 + (b.y - y0) * t, z = z0 + (b.z - z0) * t, x = cross ? 0 : b.x, h = R - hyp(x, y); if (h < HIGH + 0.4 && abs(z) < WIDE + 0.4) { const d = frame(z, h), m = hyp(x, d), k0 = BALL + 0.075
    if (m < k0) { const s = y < 0 ? 1 : -1; let nw = z - AW, nh = h - AH, nx = cross ? -sign(b.vx) * 0.35 * k0 : x; const l = hyp(nw, nh, nx) || 1; nw /= l; nh /= l; nx /= l; const v = b.vx * nx + b.vy * nh * s + b.vz * nw; if (v < 0) { b.vx -= 1.72 * v * nx; b.vy -= 1.72 * v * nh * s; b.vz -= 1.72 * v * nw; b.x = x + nx * (k0 - m + 0.01); b.y = y + nh * s * (k0 - m + 0.01); b.z = z + nw * (k0 - m + 0.01); b.g = 0; say(g, 'bounce', PLAYERS + k, { v: -v, on: 'post', x: b.x, y: b.y, z: b.z }) } }
    else if (cross && inside(z, h, 0.02)) goal(g, b, k, y < 0 ? 0 : 1) } }
}
// The ball at the foot: every second step pushes it ahead. In the air it flies before the knees, in the keeper's hands before the chest.
function carried(g, b, k) {
  const i = b.by, p = g.players[i], x0 = b.x, s = hyp(p.vx, p.vy, p.vz), tx = p.uy, ty = -p.ux, held = p.act === 'hold', out = held ? 0.44 : p.g ? 0.56 + min(1.3, s / TOP) * 0.52 * 4 * p.leg * (1 - p.leg) * (2 - EDGE[i].ball) : 0.6, up = held ? 0.22 : p.g ? BALL - HIP : p.act === 'swing' && b.grip < 0 ? 0.5 : -0.42, big = p.big, ax = p.x + (tx * p.fy * out + p.ux * up) * big, ay = p.y + (ty * p.fy * out + p.uy * up) * big, az = clamp(p.z + p.fx * out * big, BALL - W, W - BALL)
  let dx = ax - b.x, dy = ay - b.y, dz = az - b.z; const d = hyp(dx, dy, dz), most = max(0.12, s * DT + 0.16) + d * 0.1, q = d > most ? most / d : 1; b.x += dx * q; b.y += dy * q; b.z += dz * q; b.vx = p.vx; b.vy = p.vy; b.vz = p.vz
  const r = hyp(b.x, b.y); if (r > R - BALL || p.g && !held && big === 1) { const f = (R - BALL) / r; b.x *= f; b.y *= f } if (b.grip < 1) b.grip = min(1, b.grip + 0.05)
  if (!held && x0 * b.x < 0 && inside(b.z, high(b), 0.02)) { const G = b.y < 0 ? 0 : 1; if (i >> 2 !== G) { lose(g, b, 40); b.vx = sign(b.x || 1) * 5; b.how = 'walk'; goal(g, b, k, G) } }
}
// ---- robots and balls
function touch(g) {
  for (let k = 0; k < BALLS; k++) {
    const b = g.balls[k]; if (!b.on || b.net) continue
    if (b.by >= 0) { // somebody has it: a rival who gets between takes it away
      const o = g.players[b.by], safe = o.act === 'hold' || o.safe > 0 || g.wild === 'magnet' && g.who === b.by || o.big > 1.6; if (!safe) for (let j = (1 - (b.by >> 2)) * 4, e = j + 4; j < e; j++) { const p = g.players[j]; if (p.lock > 0 || p.b >= 0 || p.act === 'tumble' || p.act === 'thud') continue; const d = reach(p, b), hands = (j & 3) === 3 && p.y * (j > 3 ? 1 : -1) > 9 && abs(p.x) < 6.5; if (d < (hands ? 0.85 : 0.6) * p.big && (hands || d < reach(o, b) + 0.14)) { b.grip -= p.act === 'slide' ? 1 : p.big > 1.6 ? 1 : (hands ? 0.22 : 0.105) * (2 - EDGE[b.by].ball); if (b.grip < 0) { const was = b.by; lose(g, b, 26); take(g, b, j); well(g, j, 2); if (hands) { p.act = 'hold'; p.at = 0; p.load = p.want = 0 } say(g, 'steal', j, { whom: was }); break } } }
      continue }
    const v = hyp(b.vx, b.vy, b.vz); let who = -1, least = 9
    for (let j = 0; j < PLAYERS; j++) { const p = g.players[j], own = b.last === j; if (p.b >= 0 || p.act === 'tumble' || p.lock > 0 && own || own && b.age < 14) continue; const kp = (j & 3) === 3 && p.y * (j > 3 ? 1 : -1) > 9 && abs(p.x) < 6.5, far = (0.36 + (b.to === j ? 0.5 : 0.24) + (kp ? 0.16 : 0)) * p.big, d = reach(p, b); if (d < far && d < least) { least = d; who = j } }
    if (who < 0) continue
    const p = g.players[who], T = who >> 2, kp = (who & 3) === 3 && p.y * (T ? 1 : -1) > 9 && abs(p.x) < 6.5, rx = b.vx - p.vx, ry = b.vy - p.vy, rz = b.vz - p.vz, rel = hyp(rx, ry, rz), foe = b.last >= 0 && b.last >> 2 !== T
    if (b.fire && foe) { tumble(g, who, b.vx * 0.42, b.vy * 0.42, b.vz * 0.42, 20); b.vx *= 0.98; b.vy *= 0.98; b.vz *= 0.98; b.age = 0; continue }
    if (kp) { const c = clamp((1.25 - rel / 24 - (p.act === 'dive' ? 0.18 : 0)) * (p.man ? 1 : LV[T].sure), 0.06, 0.97), shot = foe && rel > 8; if (luck(g, 60 + k) < c) { take(g, b, who); p.act = 'hold'; p.at = 0; p.load = p.want = 0; if (shot) well(g, who, 5); say(g, shot ? 'save' : 'catch', who, { v: rel, clean: 1, x: b.x, y: b.y, z: b.z }) } else { off(p, b, 0.42); b.vz += (luck(g, 70 + k) - 0.5) * 5 + sign(b.z - p.z) * 2.5; const u = 2 + 3 * luck(g, 71 + k); b.vx += p.ux * u; b.vy += p.uy * u; if (b.last !== who) { b.was = b.last; b.last = who } b.age = 6; b.to = -1; p.lock = 10; if (shot) well(g, who, 4); say(g, 'save', who, { v: rel, clean: 0, x: b.x, y: b.y, z: b.z }) } continue }
    if (rel < (b.to === who ? 30 : p.act === 'slide' ? 9 : 14.5) && p.act !== 'thud') { const c = p.act === 'slide', from = b.last; if (from >= 0 && from !== who) if (from >> 2 !== T) well(g, who, 1); else if (b.to === who) well(g, from, 1); take(g, b, who); if (c) { p.act = 'run'; p.at = 0 } say(g, 'touch', who, { v: rel, x: b.x, y: b.y, z: b.z }) }
    else { off(p, b, 0.34); b.vx += p.ux * 1.6; b.vy += p.uy * 1.6; if (b.last !== who) { b.was = b.last; b.last = who } b.age = 4; b.to = -1; if (foe) well(g, who, 2); say(g, 'block', who, { v: rel, x: b.x, y: b.y, z: b.z }); if (rel > 21) tumble(g, who, rx * 0.12, ry * 0.12, rz * 0.12) }
  }
}
// the ball springs off a body
function off(p, b, e) { const t = clamp((b.x - p.x) * p.ux + (b.y - p.y) * p.uy, -0.62 * p.big, 0.68 * p.big); let nx = b.x - p.x - p.ux * t, ny = b.y - p.y - p.uy * t, nz = b.z - p.z; const l = hyp(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const v = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny + (b.vz - p.vz) * nz; if (v < 0) { b.vx -= (1 + e) * v * nx; b.vy -= (1 + e) * v * ny; b.vz -= (1 + e) * v * nz } b.vx *= 0.6; b.vy *= 0.6; b.vz *= 0.6; b.g = 0; const q = 0.56 * p.big - l; if (q > 0) { b.x += nx * q; b.y += ny * q; b.z += nz * q } }

// ---- goals, rounds
function goal(g, b, k, G) { // G: into whose goal
  if (g.phase !== 'play') { b.net = 1; return } const T = 1 - G, own = b.last >= 0 && b.last >> 2 === G, who = own && b.was >= 0 && b.was >> 2 === T && b.age < 90 ? b.was : b.last
  b.net = 1; b.g = 0; b.vx = clamp(b.vx, -24, 24); g.score[T]++; const how = who >= 0 && who >> 2 !== T ? 'own' : b.how || 'walk'; if (who >= 0 && who >> 2 === T) { g.players[who].good += 10; if (b.was >= 0 && b.was !== who && b.was >> 2 === T) g.players[b.was].good += 6 } say(g, 'goal', T, { by: who, how, k, x: b.x, y: b.y, z: b.z, last: g.score[T] >= MOST || g.golden ? 1 : 0, sure: true })
  if (b.fire) { const p = g.players[G * 4 + 3]; if (p.act === 'tumble') { p.vx = b.vx * 0.5 } } g.ate = who
  if (g.score[T] >= MOST || g.golden) { b.out = 100; return finish(g, T) }
  if (g.wild === 'rain') b.out = 46; else { b.out = 125; g.phase = 'goal'; g.n = 0; g.won = T; g.mid = -g.mid }
}
function finish(g, T) { g.phase = 'end'; g.n = 0; g.won = T; if (T >= 0) g.wins[T]++; if (g.wild) stop(g); say(g, 'end', T, { score: [...g.score], sure: true }) }
const shoot = g => { const b = g.balls[0]; Object.assign(b, ball()); b.on = 1; place(g.mid * PI / 2, R - 1.3, 0, b); const v = heavy(g) ? 7.6 : 9; b.vx = SN * v; b.vy = -CS * v; b.vz = (luck(g, 3) - 0.5) * 1.2; say(g, 'cannon', 0, { mid: g.mid }) }
function flow(g) {
  const n = ++g.n
  if (g.phase === 'ready') { if (n === 1) say(g, 'ready', 0, { round: g.round }); if (n === 60 || n === 120) say(g, 'count', n / 60); if (n === 98) shoot(g); if (n >= 180) { g.phase = 'play'; g.n = 0; say(g, 'start', 0) } }
  else if (g.phase === 'goal') { if (n === 150) say(g, 'aim', 0, { mid: g.mid }); if (n === 205) shoot(g); if (n >= 250) { g.phase = 'play'; g.n = 0; g.won = -1; say(g, 'start', 0) } }
  else if (g.phase === 'end') { if (n >= 640) { g.round++; g.score[0] = g.score[1] = 0; g.clock = LONG * 60; g.golden = 0; g.phase = 'ready'; g.n = 0; g.won = -1; g.wild = ''; g.next = ticks(14 + 6 * luck(g, 5)); g.pull = 1; line(g) } }
  else { if (g.clock > 0 && !g.golden) { g.clock--; if (g.clock > 0 && g.clock <= 600 && g.clock % 60 === 0) say(g, 'last', g.clock / 60); if (g.clock === 0) { if (g.score[0] !== g.score[1]) finish(g, g.score[0] > g.score[1] ? 0 : 1); else { g.golden = 1; if (g.wild) stop(g); begin(g, 'rain', -1); say(g, 'golden', 0, { sure: true }) } } } if (!g.balls.some(b => b.on) && g.wild !== 'rain') { g.phase = 'goal'; g.n = 140; g.mid = -g.mid } }
}

// ---- the crazy things: one at a time
function begin(g, kind, who) { g.wild = kind; g.wn = -(WILD[kind].warn ?? 0); g.who = who; g.before = who < 0 ? kind : g.before; if (kind === 'gravity') g.since = 0; say(g, who < 0 ? 'warn' : 'power', who < 0 ? 9 : who, { kind, sure: true }); if (kind === 'puppy') { const p = g.pup, b = g.balls[0], a = b.on && b.x < 0 ? -PI / 2 : PI / 2; p.side = luck(g, 21) < 0.5 ? 1 : -1; place(a, 0.3, p.side * (W - 0.2), p); p.on = 1; p.act = 'come'; p.at = 0; p.b = -1; p.vx = p.vy = p.vz = 0; p.way = 1 } }
function stop(g) { const k = g.wild; g.wild = ''; g.wn = 0; g.next = max(g.next, ticks(5 + 3 * luck(g, 22))); say(g, 'over', 9, { kind: k }); if (k === 'rain') { for (let i = 1; i < BALLS; i++) { const b = g.balls[i]; if (!b.on || b.net) continue; lose(g, b); b.on = 0; b.out = 0; say(g, 'gone', i, { x: b.x, y: b.y, z: b.z }) } } if (k === 'puppy') { const p = g.pup; if (p.b >= 0) drop(g, p); p.act = 'leave'; p.at = 0 } g.who = -1 }
function crazy(g) {
  g.since++; const n = ++g.wn, k = g.wild
  if (!k) { g.wn = 0; if (g.phase === 'play' && !g.golden && g.clock > 600 && --g.next <= 0) { const can = ['gravity', 'rain', 'puppy'].filter(x => x !== g.before && !(x === 'gravity' && g.since < 3300)); g.next = ticks(14 + 5 * luck(g, 23)); begin(g, can[(luck(g, 24) * can.length) | 0] ?? 'puppy', -1) } return }
  const long = WILD[k].long; if (n === 0 && WILD[k].warn) say(g, 'now', 9, { kind: k, sure: true })
  if (k === 'gravity') { const to = n >= 0 && n < long ? 0 : 1; if (g.pull !== to) g.pull = clamp(g.pull + (to ? 0.05 : -0.05)); if (n === 20) for (let i = 0; i < PLAYERS + BALLS; i++) { const o = i < PLAYERS ? g.players[i] : g.balls[i - PLAYERS]; if (i >= PLAYERS && (!o.on || o.by >= 0)) continue; const r = hyp(o.x, o.y) || 1, v = 1.4 + 2 * luck(g, 200 + i); o.vx -= o.x / r * v; o.vy -= o.y / r * v; o.vz += (luck(g, 230 + i) - 0.5) * 2; o.g = 0 } if (n >= long + 24) { g.pull = 1; stop(g) } }
  else if (k === 'rain') { for (let i = 1; i < BALLS; i++) if (n === (i - 1) * 26) { const b = g.balls[i]; Object.assign(b, ball()); b.on = 1; const s = luck(g, 80 + i) < 0.5 ? 1 : -1; b.x = (luck(g, 90 + i) - 0.5) * 5; b.y = (luck(g, 95 + i) - 0.5) * 5; b.z = s * (W - 0.3); b.fire = 0; b.how = 'meteor'; place((i & 1 ? 1 : -1) * PI / 2 + (luck(g, 100 + i) - 0.5) * 1.5, BALL, (luck(g, 105 + i) - 0.5) * 13, AIM); send(g, b, AIM.x, AIM.y, AIM.z, 1.15); say(g, 'meteor', i, {}) } if (n > 120 && !g.balls.some(b => b.on && !b.net) && !g.golden) return stop(g); if (n >= long) { if (g.golden) { g.wn = 0 - 1; for (let i = 1; i < BALLS; i++) if (g.balls[i].on && g.balls[i].by < 0) g.balls[i].on = 0; if (!g.balls[0].on) shoot(g) } else stop(g) } }
  else if (k === 'puppy') { if (n >= long && g.pup.act !== 'leave') stop(g) }
  else if (n >= long) stop(g)
}
// ---- the puppy: runs in, takes the ball in its mouth and flees round the ring. Whoever reaches it gets the ball back. Nobody stops
// it at a goal: then that is a goal.
function drop(g, p) { const b = g.balls[p.b]; p.b = -1; if (!b) return; const r = hyp(p.x, p.y); b.by = -1; b.on = 1; b.g = 0; b.vx = p.vx * 0.5 - p.x / r * 5; b.vy = p.vy * 0.5 - p.y / r * 5; b.vz = p.vz * 0.4; b.age = 0; b.last = -1; b.was = -1; b.how = '' }
function dog(g) {
  const p = g.pup; if (!p.on) return; p.at++; const a = ang(p), r = hyp(p.x, p.y) || 1, tx = -p.y / r, ty = p.x / r; let ga = 0, gw = 0, top = 9.4, grip = 34; const b = g.balls[0]
  if (p.act === 'come') { if (!b.on || b.net) { if (g.phase !== 'play') { p.act = 'leave'; p.at = 0 } } else { const t = min(0.5, hyp(b.x - p.x, b.y - p.y, b.z - p.z) / 12); ga = wrap(ang(b) - a) * R + (b.vx * tx + b.vy * ty) * t; gw = b.z + b.vz * t - p.z; const o = b.by >= 0 ? g.players[b.by] : null; if (g.wn >= 0 && !(o && (o.act === 'hold' || o.big > 1.6 || !o.g)) && high(b) < 1.1 && hyp(b.x - p.x, b.y - p.y, b.z - p.z) < 0.72) { if (o) { lose(g, b, 30) } b.on = 1; p.b = 0; b.by = -1; b.to = -1; b.last = -1; b.was = -1; b.g = 0; p.act = 'flee'; p.at = 0; let s = 0; for (const q of g.players) { const d = wrap(ang(q) - a) * R; if (abs(d) < 16) s += sign(d) * (17 - abs(d)) } p.way = s > 0 ? -1 : 1; say(g, 'snatch', 10, { x: p.x, y: p.y, z: p.z, sure: true }) } } }
  else if (p.act === 'flee') { // away from whoever comes: weaves, turns back when the way is full
    top = 7.7; ga = p.way * 8; let push = 0, block = 0; for (let i = 0; i < PLAYERS; i++) { const q = g.players[i], d = wrap(ang(q) - a) * R, w = q.z - p.z, near = hyp(d, w); if (near > 9 || !q.g) continue; if (d * p.way > -1) { push -= sign(w || 1) * (9 - near) * 0.5; if (abs(w) < 3 && d * p.way < 5) block++ } if (near < 0.95 && q.act !== 'tumble' && p.at > 20) { drop(g, p); p.act = 'sit'; p.at = 0; well(g, i, 3); say(g, 'caught', i, { x: p.x, y: p.y, z: p.z, sure: true }); return } }
    if (block > 1 && p.at > 60 && p.at % 30 === 0) p.way = -p.way; const c = R - 0.3, close = abs(p.x) < 6 && p.x * p.vx < 0; gw = clamp(push - p.z * 0.3 + (close ? -p.z * 1.5 : 0), -8, 8); if (abs(p.z) > W - 1.2) gw -= sign(p.z) * 6 }
  else if (p.act === 'sit') { grip = 30; if (p.at > 70) { p.act = 'leave'; p.at = 0 } }
  else if (p.act === 'leave') { gw = p.side * (W + 3) - p.z; ga = sign(p.vx * tx + p.vy * ty) * 2; top = 8; if (abs(p.z) > W + 1 || p.at > 400) { p.on = 0; p.act = 'away'; if (g.wild === 'puppy') stop(g); return } }
  const l = hyp(ga, gw), k = p.act === 'sit' ? 0 : l > 1 ? top / l : top; let va = p.vx * tx + p.vy * ty, vw = p.vz; const da = ga * k - va, dw = gw * k - vw, d = hyp(da, dw), m = min(1, grip * DT / (d + 1e-6)); va += da * m; vw += dw * m
  const x0 = p.x, th = va * DT / r; turn(th); const x = p.x * CS - p.y * SN, y = p.x * SN + p.y * CS, f = (R - 0.3) / hyp(x, y); p.x = x * f; p.y = y * f; p.z += vw * DT; if (p.act !== 'leave') p.z = clamp(p.z, 0.4 - W, W - 0.4); { const q = hyp(p.x, p.y); p.vx = -p.y / q * va; p.vy = p.x / q * va; p.vz = vw }
  if (p.b >= 0) { const q = hyp(va, vw) || 1, o = 0.5; b.x = p.x + -p.y / r * va / q * o - p.x / r * 0.12; b.y = p.y + p.x / r * va / q * o - p.y / r * 0.12; b.z = p.z + vw / q * o; b.vx = p.vx; b.vy = p.vy; b.vz = p.vz; b.age = 0; if (x0 * p.x < 0 && inside(p.z, 0.5)) { const G = p.y < 0 ? 0 : 1; p.b = -1; b.how = 'puppy'; b.last = -1; b.vx = p.vx; p.act = 'sit'; p.at = 0; goal(g, b, 0, G) } }
}
function capsules(g) { float(g); for (let k = 0; k < CAPS; k++) { const c = g.caps[k]; if (!c.on) { if (g.phase === 'play' && --c.wait <= 0) { c.on = 1; { const can = POWERS.filter(x => !g.caps.some(o => o !== c && o.kind === x)); c.kind = can[(luck(g, 30 + k) * can.length) | 0] } say(g, 'capsule', 20 + k, { kind: c.kind }) } continue } for (let i = 0; i < PLAYERS; i++) { const p = g.players[i]; if (!p.pow && p.act !== 'tumble' && hyp(p.x - c.x, p.y - c.y, p.z - c.z) < 1.3) { p.pow = c.kind; c.on = 0; c.wait = ticks(32 + 14 * luck(g, 35 + k)); say(g, 'got', i, { kind: c.kind, sure: true }); break } } } }

// ==== the robots' own heads. They use the same hands as people. ==================================================================
const HANDS = Array.from({ length: PLAYERS }, () => ({ x: 0, y: 0, kick: false, dash: false, jump: false, power: false })), A = Array(PLAYERS).fill(0), PATH = Array.from({ length: BALLS }, () => ({ x: Array(LOOK).fill(0), y: Array(LOOK).fill(0), z: Array(LOOK).fill(0), h: Array(LOOK).fill(0) })), ETA = Array.from({ length: BALLS }, () => Array(PLAYERS).fill(9)), MEET = Array.from({ length: BALLS }, () => Array(PLAYERS).fill(0)), human = Array(PLAYERS).fill(false)
let looked = false
// Where every ball will be in the next 2.5 seconds, and who can be there first. lift: how long a jump with the jet takes to rise
const lift = d => d < 0.1 ? 0 : d < 0.7 ? d / 5.4 : 0.13 + (sqrt(21.2 + 44 * (d - 0.7)) - 4.6) / 22
function look(g) {
  if (looked) return; looked = true; g.players.forEach((p, i) => { A[i] = ang(p) }); const w = heavy(g)
  for (let k = 0; k < BALLS; k++) {
    const b = g.balls[k]; if (!b.on || b.net) { ETA[k].fill(99); continue } const q = PATH[k]; let x0 = b.x, y0 = b.y, vx = b.vx, vy = b.vy, vz = b.vz, z = b.z, from = 0, low = b.g || b.by >= 0 || g.pup.b === k, a = 0, va = 0; if (low) { const r = hyp(x0, y0) || 1; a = ang(b); va = (vx * -y0 + vy * x0) / r }
    for (let n = 0; n < LOOK; n++) {
      const m = n - from, t = m / 10
      if (!low) { const x = w ? x0 * CH[m] + vx * SH[m] : x0 + vx * t, y = w ? y0 * CH[m] + vy * SH[m] : y0 + vy * t, r = hyp(x, y); q.x[n] = x; q.y[n] = y; q.z[n] = side(z + vz * t); q.h[n] = R - r; if (r <= R - BALL || !m) continue
        const ex = w ? x0 * K2 * SH[m] + vx * CH[m] : vx, ey = w ? y0 * K2 * SH[m] + vy * CH[m] : vy, nx = x / r, ny = y / r, v = ex * nx + ey * ny; x0 = nx * (R - BALL); y0 = ny * (R - BALL); z += vz * t; vx = (ex - nx * v) * 0.88 - nx * v * 0.6; vy = (ey - ny * v) * 0.88 - ny * v * 0.6; vz *= 0.88; from = n; q.x[n] = x0; q.y[n] = y0; q.h[n] = BALL; if (v < 2.6) { low = 1; a = angle(x0, -y0); va = ex * -ny + ey * nx } continue }
      const s = b.by >= 0 ? t : t * (1 - 0.1 * t); turn(a + va * s / R); q.x[n] = (R - BALL) * SN; q.y[n] = -(R - BALL) * CS; q.z[n] = side(z + vz * s); q.h[n] = BALL }
    for (let i = 0; i < PLAYERS; i++) { const p = g.players[i], late = p.act === 'tumble' ? max(0.2, (66 - p.at) / 60) : p.b >= 0 && b.by !== i ? 1 : 0, r = R - 0.9; let n = 0
      for (; n < LOOK; n++) { const t = n / 10 - late, h = q.h[n]; if (t < 0) continue
        if (p.g || !w) { const dx = q.x[n] - p.x, dy = q.y[n] - p.y, up = max(0, dx * p.ux + dy * p.uy), d = hyp(dx - (h > 1.5 ? p.ux * up : 0), dy - (h > 1.5 ? p.uy * up : 0), q.z[n] - p.z); if (!w ? d / 5.5 <= t + 0.1 : d * 1.03 / 7.3 <= t + 0.1 && (h < 1.6 || p.fuel > 24 && lift(h - 1.5) <= t)) break }
        else { let x = p.x * CH[n] + p.vx * SH[n], y = p.y * CH[n] + p.vy * SH[n]; const m = hyp(x, y); if (m > r) { x *= r / m; y *= r / m } if (hyp(q.x[n] - x, q.y[n] - y, q.z[n] - p.z - p.vz * t) < 0.6 + 6 * t * t) break } }
      MEET[k][i] = min(n, LOOK - 1); ETA[k][i] = n < LOOK ? n / 10 : 2.6 + hyp(b.x - p.x, b.y - p.y, b.z - p.z) / 30 }
  }
}
const side = z => { const e = W - BALL; return z > e ? max(-e, 2 * e - z) : z < -e ? min(e, -2 * e - z) : z } // the glass throws it back
const first = (g, k, T) => { let best = -1, t = 99; for (let i = T * 4; i < T * 4 + 3; i++) { const p = g.players[i], e = ETA[k][i] + (human[i] ? 0.25 : p.m === 'ball' && p.hold === k ? -0.2 : 0); if (e < t) { t = e; best = i } } return best }
const hold = (h, x, y) => { h.x = x; h.y = y }
// run (or steer in the air) to an angle and a place across. rush: do not slow down
function go(g, p, h, a, w, rush = false, round = true) {
  if (!p.g) { place(a, HIP, w, AIM); const dx = AIM.x - p.x, dy = AIM.y - p.y, y = dx * p.uy - dy * p.ux, x = w - p.z, l = hyp(x, y) || 1, q = min(1, l / 2) / l; return hold(h, x * q, y * q) }
  let y = wrap(a - ang(p)) * R, x = w - p.z
  // round the arch, not through it: the net is slow, the posts are hard
  if (round && p.x * (p.x + p.uy * y) < 0 && abs(p.x) < 7 && abs(p.z + x * clamp(abs(p.x) / (abs(y) + 0.01))) < WIDE + 0.7) { const s = abs(p.z) > 1 ? sign(p.z) : w > 0 ? 1 : -1; x = s * (WIDE + 1.2) - p.z; y = sign(y) * max(1, abs(p.x) - 0.6) }
  const l = hyp(x, y); if (l < 0.25) return hold(h, 0, 0); const q = (rush ? 1 : min(1, l / 1.6)) / l; hold(h, x * q, y * q)
}
const foeNear = (g, p, T) => { let d = 99; for (let k = (1 - T) * 4; k < (1 - T) * 4 + 4; k++) { const f = g.players[k]; if (f.act === 'tumble') continue; d = min(d, hyp(f.x - p.x, f.y - p.y, f.z - p.z)) } return d }

function plan(g, p, i) {
  const T = i >> 2, n = i & 3; look(g); p.pt = -1; if (p.act === 'tumble') return; if (n === 3) return
  if (g.phase !== 'play') { const [a, w] = home(g, i); if (g.phase === 'goal' && g.n > 110 || g.phase === 'ready') { p.m = 'go'; p.ta = a; p.tw = w } else if (T === g.won && g.ate >= 0 && g.ate !== i && g.ate >> 2 === T) { const s = g.players[g.ate]; turn(i * 2.1); p.m = 'go'; p.ta = ang(s) + CS * 1.5 / R; p.tw = clamp(s.z + SN * 1.5, -10, 10) } else { p.m = 'go'; p.ta = A[i] + (luck(g, i) - 0.5) * 0.3; p.tw = clamp(p.z + (luck(g, i + 9) - 0.5) * 6, -9, 9) } return }
  if (g.pup.b >= 0) { const q = g.pup, d = hyp(q.x - p.x, q.y - p.y, q.z - p.z), va = (q.vx * -q.y + q.vy * q.x) / R, t = min(1.4, d / 9), ahead = (n === 1 ? 9 : 0); p.m = 'hunt'; p.ta = ang(q) + va * t / R + g.pup.way * ahead / R * (d > 7 ? 1 : 0); p.tw = clamp(q.z + q.vz * t, -10, 10); return }
  if (p.b >= 0) return carry(g, p, i)
  let k = 0; if (g.wild === 'rain') { let t = 99; for (let j = 0; j < BALLS; j++) { const b = g.balls[j]; if (!b.on || b.net || b.by >= 0 && b.by >> 2 === T) continue; const e = ETA[j][i] + (first(g, j, T) === i ? 0 : 1.2); if (e < t) { t = e; k = j } } }
  const b = g.balls[k]; if (!b.on || b.net) { const [a, w] = home(g, i); p.m = 'go'; p.ta = a; p.tw = w; return }
  const ours = b.by >= 0 ? b.by >> 2 === T : b.to >= 0 && b.to >> 2 === T, me = b.by < 0 && b.to >= 0 && ours ? b.to === i : !ours && first(g, k, T) === i || b.by < 0 && first(g, k, T) === i, ab = ang(b), own = T ? PI : 0, their = T ? 0 : PI
  if (me && !(b.by >= 0 && (ours || g.players[b.by].act === 'hold'))) { const m = MEET[k][i], q = PATH[k]; p.m = 'ball'; p.hold = k; p.ta = angle(q.x[m], -q.y[m]); p.tw = q.z[m]; p.th = q.h[m]; p.tt = m * 6; return }
  // a capsule in the middle: worth a flight when nothing else is to do
  if (!p.pow && p.fuel >= 58 && p.g && heavy(g) && luck(g, 300 + i) < 0.05) for (let c = 0; c < CAPS; c++) if (g.caps[c].on && !g.players.some((q, j) => j !== i && q.m === 'cap' && q.hold === c)) { p.m = 'cap'; p.hold = c; p.tt = 200; return }
  if (p.m === 'cap' && p.tt > 0 && g.caps[p.hold]?.on) return
  let rank = 0; for (let j = T * 4; j < i; j++) if (j !== b.by && j !== b.to && first(g, k, T) !== j) rank++
  turn(g.tick / 60 * 0.7 + i * 1.7); const sway = SN * 1.3; p.m = 'go'
  if (ours) { const s = sign(wrap(ab - their)) || 1, far = abs(wrap(ab - their)) * R; if (rank === 0) { p.ta = their - s * (far < 30 && !opening(g, far) ? 7.5 : 15) / R; p.tw = clamp(-b.z * 0.4 + sway + (T ? 1.6 : -1.6), -8, 8) } else { p.ta = ab + s * 6.5 / R; p.tw = clamp(b.z + (b.z > 0 ? -6 : 6) + sway, -9, 9) } }
  else { const s = sign(wrap(ab - own)) || 1, far = abs(wrap(ab - own)) * R; if (rank === 0) { p.ta = own + s * clamp(far * 0.5, 3.5, 13) / R; p.tw = clamp(b.z * 0.55 + sway, -8, 8) } else { p.ta = own - s * 8 / R; p.tw = sway * 1.5; let d = 15; for (let j = (1 - T) * 4; j < (1 - T) * 4 + 3; j++) { const q = g.players[j], e = wrap(A[j] - own) * -s * R; if (e > 0 && e < d) { d = e; p.ta = own - s * max(2.5, e - 1.6) / R; p.tw = q.z * 0.8 } } } }
}
// The first seconds after a kick-off belong to both teams: whoever has won the ball in the middle goes back with it and plays it back, and
// nobody shoots. Whoever has stolen it in the other half goes on
const OPEN = ticks(5), opening = (g, far) => g.n < OPEN && far > 22 && g.wild !== 'rain'
function carry(g, p, i) {
  const T = i >> 2, their = T ? 0 : PI, d = wrap(their - A[i]), way = d < 0 ? -1 : 1, far = abs(d) * R, early = opening(g, far), G = T ? -1 : 1, D = hyp(p.x, p.y - G * (R - 1), p.z), kp = g.players[(1 - T) * 4 + 3], tight = foeNear(g, p, T), open = kp.x * p.x < 0 || abs(kp.x) > 4 || kp.act === 'tumble', mid = !p.g && high(p) > 6
  if (p.m === 'shoot' && p.load) return; const k = p.had / 60
  // a shot
  let q = 1.08 - D / 19 + (open ? 0.45 * clamp((25 - D) / 9) : 0) + (mid ? 0.16 : 0) + (tight < 1.7 ? 0.1 : 0) + min(0.25, k * 0.05) + (g.wild === 'comet' && g.who === i ? 0.8 : 0) + (g.golden ? 0.2 : 0); if (D > 33) q -= 1
  if (!early && p.had > 18 + LV[T].wait * 0.6 && q > p.mood + 0.2 + LV[T].mood) { p.m = 'shoot'; p.hold = 14 + ((luck(g, 320 + i) * 24) | 0); p.tw = kp.z > 0 ? -1 : 1; if (luck(g, 325 + i) < 0.25) p.tw *= -1; return }
  // a pass
  let best = -1, most = early ? 0.5 : tight < 2.6 ? 0.62 : 1.02 - min(0.35, k * 0.08)
  for (let j = T * 4; j < T * 4 + 4; j++) { if (j === i) continue; const f = g.players[j]; if (f.act === 'tumble') continue; const e = wrap(their - A[j]), fd = abs(e) * R, free = min(foeNear(g, f, T), 6) / 6, other = e * d < 0 && fd < 13 && far < 26 ? 0.55 : 0, s = (early ? min(fd - far, 12) : far - fd) / 34 + free * 0.62 + other + (human[j] ? 0.22 : 0) + luck(g, 330 + i * 4 + j) * 0.3 - ((j & 3) === 3 ? 0.9 : 0) - (hyp(f.x - p.x, f.y - p.y, f.z - p.z) < 4 ? 0.5 : 0); if (s > most) { most = s; best = j } }
  if (best >= 0 && p.had > (tight < 2 ? 14 : 34) + LV[T].wait * (tight < 2 ? 0.4 : 1)) { p.m = 'pass'; p.pt = best; p.hold = 4; return }
  // over the sky: the shortest way behind their goal
  if (!early && p.g && p.fuel >= 58 && heavy(g) && far > 27 && luck(g, 340 + i) < (tight < 4 ? 0.09 : 0.035)) { p.m = 'sky'; p.tt = 170; return }
  if (p.m === 'sky' && !p.g) return
  p.m = 'carry'; if (early) { p.ta = g.mid * (PI / 2 + (T ? 7 : -7) / R); p.tw = clamp(p.z + (p.z < 0 ? -4 : 4), -8, 8); p.th = 0; return } let w = p.z * 0.85, block = 0; for (let j = (1 - T) * 4; j < (1 - T) * 4 + 4; j++) { const f = g.players[j], a = wrap(A[j] - A[i]) * R * way, dw = f.z - p.z; if (a > -0.5 && a < 6.5 && abs(dw) < 2.6 && f.g) { w += (dw > 0 ? -1 : 1) * (7 - a) * 0.5; block = max(block, 7 - a) } } p.ta = A[i] + way * min(5, far) / R; p.tw = clamp(far < 11 ? w * 0.7 : w, -9.5, 9.5); p.th = block
}
function keep(g, p, i, h) {
  const T = i >> 2, Y = T ? 1 : -1; look(g)
  if (p.b >= 0) { const t = 34 + ((luck({ seed: g.seed, tick: g.tick - p.had }, 350 + i) * 60) | 0); if (p.had < t) { const s = sign(p.x) || 1; return go(g, p, h, angle(s * 2.4, -Y * R), 0) } if (p.had === t || p.pt < 0) { let best = -1, most = 0.3; for (let j = T * 4; j < T * 4 + 3; j++) { const f = g.players[j]; if (f.act === 'tumble') continue; const s = min(foeNear(g, f, T), 7) / 7 + luck(g, 360 + j) * 0.5 + (human[j] ? 0.35 : 0) - abs(wrap(A[j] - A[i])) * 0.08 - (f.x * p.x < 0 ? f.y * Y < 0 ? 1 : abs(p.x) < 5 ? 3 : 0.4 : 0) - (between(g, p, f, T) ? 0.5 : 0); if (s > most) { most = s; best = j } } p.pt = best } h.kick = p.pt >= 0 ? !p.hk : p.load < 20; if (p.pt >= 0) { const q = g.players[p.pt]; hold(h, clamp((q.z - p.z) / 10, -1, 1), sign(wrap(A[p.pt] - A[i]))) } return }
  // the ball that will be here first
  let b = null, k = 0, worst = 1e9; for (let j = 0; j < BALLS; j++) { const q = g.balls[j]; if (!q.on || q.net) continue; const v = q.by < 0 ? max(0, -(q.vx * q.x + q.vy * (q.y - Y * (R - 1)))) / (hyp(q.x, q.y - Y * R) + 1) : 0, d = hyp(q.x, q.y - Y * (R - 1), q.z) - v * 0.9; if (d < worst) { worst = d; b = q; k = j } }
  if (!b || g.phase !== 'play') return go(g, p, h, angle((sign(p.x) || 1) * 1.7, -Y * R), 0)
  const dist = hyp(b.x, b.y - Y * (R - 0.8), b.z), side = abs(b.x) < 0.35 ? sign(p.x) || 1 : sign(b.x)
  // a shot at the goal: which point of its way can I reach best?
  if (b.by < 0 && p.g && b.age >= 8 + LV[T].late + ((luck({ seed: g.seed, tick: g.tick - b.age }, 370 + i) * 11) | 0)) {
    const q = PATH[k]; let danger = false, best = 9, tx = 0, tz = 0, th = 0, when = 0, x0 = q.x[0]
    for (let n = 1; n < 48 && !danger; n++) { const m = (n / 3) | 0, f = n / 3 - m, y = q.y[m] + (q.y[m + 1] - q.y[m]) * f; let x = q.x[m] + (q.x[m + 1] - q.x[m]) * f; if (y * Y < 6) { x0 = x; continue } const z = q.z[m] + (q.z[m + 1] - q.z[m]) * f, hh = q.h[m] + (q.h[m + 1] - q.h[m]) * f, t = n / 30; if (x0 * x <= 0) { if (abs(z) > WIDE + 0.5 || hh > HIGH + 0.6) break; danger = true; x *= 0.3 } x0 = x
      if (abs(x) < 4.5 && hh < 2.9) { const d = hyp(x - p.x, z - p.z, max(0, hh - 1.5) * 1.6) - 6.6 * t; if (d < best) { best = d; tx = x; tz = z; th = hh; when = t } } }
    if (danger && best < 9) { const y = (tx - p.x) * (p.uy < 0 ? -1 : 1), x = tz - p.z, d = hyp(x, y); if (d < 0.12) hold(h, 0, 0); else { const c = min(1, d * 2.5) / d; hold(h, x * c, y * c) }
      if (d > 0.7 && when < 0.5 && (d - 0.6 > max(0, when - 0.06) * 6.2 || when < 0.2) && p.rest <= 0) { const c = clamp((d - 0.7) / max(0.08, when) / 9.4 + 0.1, 0.3, 1) / d; hold(h, x * c, y * c); h.dash = true; h.jump = th > 1.5 } else if (when < 0.3 && th > 1.75 && d < 0.9) h.jump = !p.hj; return }
  }
  // a loose ball near by: get it
  if (b.by < 0 && b.g && dist < 6.5 && ETA[k][i] < 0.9 && ETA[k][i] < min(...ETA[k].slice((1 - T) * 4, (1 - T) * 4 + 3)) - 0.05) { const m = MEET[k][i], q = PATH[k]; return go(g, p, h, angle(q.x[m], -q.y[m]), q.z[m], true) }
  if (b.by >= 0 && b.by >> 2 !== T && dist < 5.5 && b.x * p.x > 0 && high(b) < 1.3) { const q = g.players[b.by], t = min(0.3, hyp(b.x - p.x, b.y - p.y, b.z - p.z) / 9); return go(g, p, h, ang(b) + (q.vx * q.uy - q.vy * q.ux) * t / R, b.z + q.vz * t, true, false) }
  const out = dist < 7 ? 1.5 + dist * 0.12 : 1.4 + min(1.6, dist * 0.06); go(g, p, h, angle(side * out, -Y * R), clamp(b.z * out / (dist + out) * 1.5, -2.7, 2.7), dist < 16, false)
}
// How good the robots of a team are. Only those who play against people are easier or harder; the friends of a person are as always.
// slow: how fast they run, eye: how often they look about, late: how much later a keeper sees the shot, sure: how surely he holds it
const LEVELS = { easy: { slow: 0.8, eye: 14, late: 11, sure: 0.68, dare: 0.3, wait: 28, mood: 0.16 }, normal: { slow: 1, eye: 7, late: 0, sure: 1, dare: 1, wait: 0, mood: 0 }, hard: { slow: 1, eye: 4, late: -5, sure: 1.12, dare: 2.2, wait: -14, mood: -0.09 } }, LV = [LEVELS.normal, LEVELS.normal]
function levels(g) { const n = [0, 0]; g.players.forEach((p, i) => { n[i >> 2] += p.man }); for (const T of [0, 1]) LV[T] = LEVELS[Array.isArray(g.level) ? g.level[T] : n[T] || !n[1 - T] ? 'normal' : g.level] ?? LEVELS.normal }
function mind(g, p, i) {
  const h = HANDS[i]; h.x = h.y = 0; h.kick = h.dash = h.jump = h.power = false; if (g.phase === 'ready') return h
  const T = i >> 2, n = i & 3; if (n === 3) { keep(g, p, i, h); if (!p.g && h.jump === false && heavy(g)) brake(p, h); return h }
  if (p.tt > 0) p.tt--; const lv = LV[T]; if ((g.tick + i * 3) % lv.eye === 0) plan(g, p, i)
  const has = p.b >= 0, m = p.m
  if (m === 'go' || m === 'hunt') { go(g, p, h, p.ta, p.tw, m === 'hunt'); if (m === 'hunt' && g.pup.b >= 0 && p.rest <= 0 && hyp(g.pup.x - p.x, g.pup.y - p.y, g.pup.z - p.z) < 3.6 && luck(g, 400 + i) < 0.08) h.dash = true }
  else if (m === 'ball') { const b = g.balls[p.hold]; if (b && b.on) { const d = hyp(b.x - p.x, b.y - p.y, b.z - p.z), foe = b.by >= 0 && b.by >> 2 !== T; go(g, p, h, p.ta, p.tw, true)
    if (d < 2.4 && b.by < 0 && high(b) < 1.4) go(g, p, h, ang(b), b.z, true, false)
    if (foe && d < 2.9 && p.rest <= 0 && p.g && luck(g, 410 + i) < 0.035 * lv.dare) { const q = g.players[b.by], l = d / 12; go(g, p, h, ang(b) + (q.vx * q.uy - q.vy * q.ux) * l / R, b.z + q.vz * l, true); h.dash = true }
    if (p.th > 1.5 && b.by < 0 && heavy(g)) { if (p.g) { if (p.tt / 60 <= lift(p.th - 1.5) + 0.03 && p.fuel > 20 && !p.hj) h.jump = true } else meet(p, h) }
    // a ball that comes near their goal is shot at once
    if (g.n >= OPEN && b.by < 0 && d < 5 && b.last !== i && hyp(p.x, p.y - (T ? -1 : 1) * (R - 1), p.z) < 15 && p.mood < 0.62) { h.kick = d > 1.05 || !p.load; if (p.load && d <= 1.15) h.kick = false } } }
  else if (m === 'cap') { const c = g.caps[p.hold], a = ang(c); if (!c.on || p.tt <= 0) p.m = 'go'; else { const w = c.z; if (p.g) { go(g, p, h, A[i] = ang(p), w); if (abs(p.z - w) < 1.6 && !p.hj) h.jump = true } else { const dx = c.x - p.x, dy = c.y - p.y; hold(h, clamp((w - p.z - p.vz * 0.3) * 0.8, -1, 1), clamp((dx * p.uy - dy * p.ux) * 0.5, -1, 1)); h.jump = p.vx * p.ux + p.vy * p.uy < RISE - 0.4 && dx * p.ux + dy * p.uy > 2 } } }
  else if (has && m === 'shoot') { const d = wrap((T ? 0 : PI) - ang(p)), way = p.g ? sign(d) || 1 : sign(d) || 1; hold(h, p.tw * 0.75, way * 0.66); h.kick = p.load < p.hold }
  else if (has && m === 'pass') { const q = g.players[max(0, p.pt)], y = wrap(ang(q) - ang(p)) * R, x = q.z - p.z, l = hyp(x, y) || 1; hold(h, x / l, y / l); h.kick = p.load < p.hold }
  else if (has && m === 'sky') { hold(h, clamp(-p.z * 0.12, -0.5, 0.5), 0); if (p.g) { if (p.air === 0 && p.tt < 150) p.m = 'carry'; h.jump = !p.hj; h.y = 0.4 * sign(wrap((T ? 0 : PI) - ang(p))) } else { h.jump = p.air < 9 || high(p) > 1 && p.vx * p.ux + p.vy * p.uy < RISE - 0.4 && (p.x * p.ux + p.y * p.uy) < -3 } }
  else if (has) { go(g, p, h, p.ta, p.tw, true, true); if (p.th > 3.6 && p.rest <= 0 && luck(g, 420 + i) < 0.05) h.dash = true }
  if (!p.g && !h.jump && m !== 'cap' && heavy(g)) brake(p, h)
  // the power
  if (p.pow && g.wild === '' && g.phase === 'play' && !p.hp) { const k = p.pow, b = g.balls[0], G = T ? -1 : 1, d = b.on ? hyp(b.x - p.x, b.y - p.y, b.z - p.z) : 99, near = b.on && hyp(b.x, b.y - G * R, b.z) < 19; if (k === 'giant' ? d < 9 : k === 'comet' ? has && g.n >= OPEN && hyp(p.x, p.y - G * R, p.z) < 27 : k === 'magnet' ? d < 13 && !has && b.by >= 0 && b.by >> 2 !== T : near && b.by >= 0 && b.by >> 2 === T) h.power = luck(g, 430 + i) < 0.06 * lv.dare }
  if (lv.slow < 1) { h.x *= lv.slow; h.y *= lv.slow }
  return h
}
// In the air: where will I be when the ball comes to the place (ta, th, tw), and what is missing?
function meet(p, h) { const t = max(0.08, p.tt / 60), e = exp(K * t), c = (e + 1 / e) / 2, s = (e - 1 / e) / 2 / K; place(p.ta, p.th - 0.25, p.tw, AIM); const x = AIM.x - p.x * c - p.vx * s, y = AIM.y - p.y * c - p.vy * s, w = AIM.z - p.z - p.vz * t, k = 0.3 / t; hold(h, clamp(w * k, -1, 1), clamp((x * p.uy - y * p.ux) * k, -1, 1)); h.jump = x * p.ux + y * p.uy > (p.air < 9 ? -0.6 : 0.2) }
// falling fast and near the grass: the jet
const brake = (p, h) => { const v = -(p.vx * p.ux + p.vy * p.uy), z = high(p) - HIP; if (v > 9 && z < v * v / 44 + 0.4 && p.fuel > 0) h.jump = true }

// ---- the tick
function step(g, hands) {
  g.tick++; looked = false; flow(g); crazy(g); const P = g.players; for (let i = 0; i < PLAYERS; i++) P[i].man = (human[i] = !!hands[i]) ? 1 : 0; edges(g); levels(g)
  for (let i = 0; i < PLAYERS; i++) move(g, P[i], i, hands[i] ?? mind(g, P[i], i))
  bump(g); for (let k = 0; k < BALLS; k++) { const b = g.balls[k]; if (b.on && g.pup.b !== k) roll(g, b, k) } touch(g); dog(g); capsules(g)
  for (const p of P) for (const k of FINE) p[k] = cut(p[k]); for (const b of g.balls) for (const k of BFINE) b[k] = cut(b[k]); for (const o of [g.pup, ...g.caps]) { o.x = cut(o.x); o.y = cut(o.y); o.z = cut(o.z) } { const o = g.pup; o.vx = cut(o.vx); o.vy = cut(o.vy); o.vz = cut(o.vz) } g.pull = cut(g.pull)
}
const PUP = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'on', 'act', 'at', 'b', 'way', 'side'], CAP = ['on', 'wait', 'kind'], pick = (o, keys) => keys.map(k => o[k]), put = (o, keys, l) => keys.forEach((k, i) => { o[k] = l[i] })
const save = g => ({ g: pick(g, GAME), s: [...g.score, ...g.wins], p: g.players.map(p => pick(p, ALL)), b: g.balls.map(b => b.on ? pick(b, BALL_ALL) : 0), d: g.pup.on ? pick(g.pup, PUP) : 0, c: g.caps.map(c => pick(c, CAP)) })
function load(g, s) { put(g, GAME, s.g);[g.score[0], g.score[1], g.wins[0], g.wins[1]] = s.s; g.players.forEach((p, i) => put(p, ALL, s.p[i])); g.balls.forEach((b, i) => { if (s.b[i]) put(b, BALL_ALL, s.b[i]); else Object.assign(b, ball()) }); if (s.d) put(g.pup, PUP, s.d); else { g.pup.on = 0; g.pup.act = 'away'; g.pup.b = -1 } g.caps.forEach((c, i) => put(c, CAP, s.c[i])); float(g); for (const o of g.caps) { o.x = cut(o.x); o.y = cut(o.y); o.z = cut(o.z) } g.events.length = 0 }
const num = v => typeof v === 'number' && v === v ? round(clamp(v, -1, 1) * 100) / 100 + 0 : 0
const clean = h => ({ x: num(h?.x), y: num(h?.y), kick: h?.kick === true, dash: h?.dash === true, jump: h?.jump === true, power: h?.power === true })
// VERSION: a new one whenever a number in here changes: only pages with the same rules as the server play together
export const VERSION = 'soccer-3'
// the end of a round: null while they play. side -1: nobody won. best: who did the most for the team that won; a person before a robot
const result = g => g.phase === 'end' ? { side: g.won, score: [...g.score], best: best(g) } : null
const best = g => { let who = -1, most = 0; g.players.forEach((p, i) => { const k = p.good * (p.man ? 1.7 : 1); if (i >> 2 === g.won && k > most) { most = k; who = i } }); return who }
export const rules = { name: 'soccer', VERSION, seats: PLAYERS, sides: [0, 0, 0, 0, 1, 1, 1, 1], order: [0, 4, 1, 5, 2, 6, 3, 7], fresh, step, save, load, result, bodies: g => g.all, clean }
