// SPDX-License-Identifier: Apache-2.0
// Sews the patch of a flight. A patch is a list of stitches, some thousands of them, each a piece of thread from here to there in
// one colour: rows that fill an area, thick columns for letters and edges, threads that follow a ring or the arm of a galaxy. Only
// then it is painted, thread by thread, each with its dark side, its body and the light on it. So the same patch is sharp at every
// size, and nothing in it has to be drawn by hand twice. No three.js and no page in here: it runs in a worker, and in node.
//   stitches(number, { at, crew })      the list: nine numbers for each stitch, in the order in which they are sewn
//   paint(g, list, size)                a generator: paints them on a square of `size` points, and stops now and then for others
//   relief(g, list, size)               the same as numbers for the light on the wall: which way the threads run, and how they bulge
//   ground(g, colour, size)             what lies behind it, up to the corners of the square
import { write } from './letters.js'
import { dice, placeOf } from './places.js'
const { sin, cos, PI, hypot, max, min, abs, floor, round, ceil, sqrt, atan2, pow } = Math, TAU = PI * 2
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k) }
const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)], blend = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)], reel = (...l) => l.map(hex)
// another dye: the same colours turned around the wheel
const redye = ([r, g, b], a) => { if (!a) return [r, g, b]; const c = cos(a), s = sin(a), l = (r * 0.3 + g * 0.59 + b * 0.11), u = b - l, v = r - l, U = u * c - v * s * 0.9, W = u * s * 1.1 + v * c, R = l + W, B = l + U; return [clamp(R, 0, 255), clamp((l - 0.3 * R - 0.11 * B) / 0.59, 0, 255), clamp(B, 0, 255)] }
const hash = (x, y, s) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
const noise = (x, y, s) => { const i = floor(x), j = floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return mix(mix(hash(i, j, s), hash(i + 1, j, s), u), mix(hash(i, j + 1, s), hash(i + 1, j + 1, s), u), v) }
const heap = (x, y, s, k = 4) => { let a = 0.5, r = 0; for (let i = 0; i < k; i++) { r += noise(x, y, s + i * 13) * a; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; a *= 0.5 } return r / (1 - 0.5 ** k) }
const GAP = 0.0128 // from one thread to the next; the patch has the radius 1, y goes up

// ---- the needle
class Cloth {
  constructor(seed) { this.list = []; this.rnd = dice(seed) }
  // arch: how much a stitch bulges (0 flat, 1 a thick column). Below 0 it is no thread but a shadow, so dark
  put(x0, y0, x1, y1, w, c, arch = 0.3) { this.list.push(x0, y0, x1, y1, w, c[0], c[1], c[2], arch) }
  // a colour out of a few threads: k from the first to the last, mixed from stitch to stitch as one does it by hand
  of(reel, k, loose = 0.7) { const n = reel.length - 1, x = clamp(k) * n + (this.rnd() - 0.5) * loose; return reel[clamp(round(x), 0, n)] }
  // straight rows over an area: inside(x, y) is below 0 where it is sewn. turn: which way the threads run
  fill(inside, hue, { turn = 0.3, gap = GAP, long = 0.085, box = 1, x = 0, y = 0, arch = 0.3, shade = 0.4, wide = 1.12 } = {}) {
    const { rnd } = this, c = cos(turn), s = sin(turn), n = ceil(box / gap), e = 0.009, rows = []
    for (let j = -n; j <= n; j++) { const d = j * gap, X = x - s * d, Y = y + c * d; let from = null, last = inside(X - c * box, Y - s * box), t = -box; const spans = []; if (last < 0) from = t; while (t < box) { const q = t + e, v = inside(X + c * q, Y + s * q); if (v < 0 !== last < 0) { const m = t + e * last / (last - v); if (v < 0) from = m; else if (from !== null) { spans.push([from, m]); from = null } } last = v; t = q } if (from !== null) spans.push([from, box]); for (const [a, b] of spans) if (b - a > 0.006) rows.push([X, Y, a, b, j]) }
    if (shade) for (const [X, Y, a, b] of rows) this.put(X + c * a + 0.008, Y + s * a - 0.012, X + c * b + 0.008, Y + s * b - 0.012, gap * 1.7, [0, 0, 0], -shade)
    for (const [X, Y, a, b, j] of rows) { let p = a, q = a + long * ((j * 0.381966 % 1 + 1) % 1); if (q - p < 0.022) q += long; for (;;) { if (b - q < 0.022) q = b; const o = (rnd() - 0.5) * gap * 0.22, h = (p + q) / 2; this.put(X + c * p - s * o, Y + s * p + c * o, X + c * q - s * o, Y + s * q + c * o, gap * wide, hue(X + c * h, Y + s * h), arch); if (q >= b) break; p = q; q += long * (0.86 + rnd() * 0.28) } }
  }
  // rows that follow curves: f(u, v) gives the place; the rows lie at v (n of them), a thread runs along u from 0 to 1
  rows(f, n, hue, { long = 0.075, gap = GAP, arch = 0.3, wide = 1.15 } = {}) {
    const { rnd } = this; for (let j = 0; j < n; j++) { const v = n < 2 ? 0.5 : j / (n - 1), pts = Array.from({ length: 65 }, (_, i) => f(i / 64, v)), len = [0]; for (let i = 1; i < 65; i++) len.push(len[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const all = len[64]; if (!(all > 0.012)) continue
      const at = d => { let i = 1; while (i < 64 && len[i] < d) i++; const k = clamp((d - len[i - 1]) / (len[i] - len[i - 1] || 1)); return [mix(pts[i - 1][0], pts[i][0], k), mix(pts[i - 1][1], pts[i][1], k), (i - 1 + k) / 64] }; let p = 0, q = long * ((j * 0.381966 % 1) * 0.9 + 0.1), A = at(0); if (q < 0.02) q += long; for (;;) { if (all - q < 0.02) q = all; const B = at(q), c = hue((A[2] + B[2]) / 2, v, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2); if (c) this.put(A[0], A[1], B[0], B[1], gap * wide, c, arch); if (q >= all) break; p = q; A = B; q += long * (0.86 + rnd() * 0.28) } }
  }
  // threads side by side across a line: letters, edges, flames. wide(t), hue(t, x, y) with t from 0 to 1 along it
  satin(line, wide, hue, { gap = GAP * 0.95, lean = 0, arch = 1, more = 0, shade = 0.38 } = {}) {
    const w = typeof wide === 'function' ? wide : () => wide, h = typeof hue === 'function' ? hue : () => hue, len = [0]; for (let i = 1; i < line.length; i++) len.push(len[i - 1] + hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); const all = len.at(-1); if (!all) return; const n = max(1, round((all + more * 2) / gap)), out = []
    for (let j = 0; j <= n; j++) { const d = -more + (all + more * 2) * j / n, e = clamp(d, 0, all); let i = 1; while (i < line.length - 1 && len[i] < e) i++; const a = line[max(0, i - 1)], b = line[i], l = len[i] - len[i - 1] || 1, k = (d - len[i - 1]) / l, A = line[max(0, i - 2)], B = line[min(line.length - 1, i + 1)], s = clamp(k), sx = mix(b[0] - A[0], B[0] - a[0], s), sy = mix(b[1] - A[1], B[1] - a[1], s), m = hypot(sx, sy) || 1, x = mix(a[0], b[0], k), y = mix(a[1], b[1], k), t = clamp(d / all), q = w(t) / 2 * (1 + (this.rnd() - 0.5) * 0.05), tx = sx / m, ty = sy / m, nx = -ty + tx * lean, ny = tx + ty * lean; if (q > 0.002) out.push([x + nx * q, y + ny * q, x - nx * q, y - ny * q, h(t, x, y)]) }
    if (shade) for (const [a, b, c, d] of out) this.put(a + 0.007, b - 0.011, c + 0.007, d - 0.011, gap * 1.9, [0, 0, 0], -shade); for (const [a, b, c, d, u] of out) this.put(a, b, c, d, gap * 1.2, u, arch)
  }
  // words along a circle: mid is the angle of their middle, over: read from outside (the upper arc) or from inside (the lower one)
  words(text, r, mid, h, wide, hue, over = true, o = {}) {
    const { runs } = write(text, { h, gap: 0.3, space: 0.52, ...o }), to = ([x, y]) => { const a = over ? mid - x / (r + h / 2) : mid + x / (r - h / 2), q = over ? r + y : r - y; return [cos(a) * q, sin(a) * q] }
    for (const run of runs) { const fine = []; for (let i = 0; i < run.length; i++) { fine.push(run[i]); const n = run[i + 1]; if (n) { const m = ceil(hypot(n[0] - run[i][0], n[1] - run[i][1]) / 0.04); for (let k = 1; k < m; k++) fine.push([mix(run[i][0], n[0], k / m), mix(run[i][1], n[1], k / m)]) } } const line = fine.map(to); if (h > 0.09) this.satin(line, wide, hue, { more: wide * 0.36, gap: GAP * 0.86, shade: 0.45 }); else this.along(line, wide, hue) }
  }
  // one thread along a line
  along(line, w, c) { for (const [s, q] of [[-1, 1], [0, 0]]) for (let i = 1; i < line.length; i++) { const [a, b] = line[i - 1], [x, y] = line[i]; if (s) this.put(a + 0.005, b - 0.008, x + 0.005, y - 0.008, w * 1.3, [0, 0, 0], -0.4 * q); else this.put(a, b, x, y, w, c, 0.5) } }
  // a star: a knot, or four thin points
  star(x, y, r, c) { if (r < 0.016) return this.put(x - r * 0.18, y - r * 0.1, x + r * 0.18, y + r * 0.1, r * 1.7, c, 0.5); for (const a of [0, PI / 2]) { const X = cos(a), Y = sin(a); this.satin([[x - X * r, y - Y * r], [x - X * r * 0.3, y - Y * r * 0.3], [x, y], [x + X * r * 0.3, y + Y * r * 0.3], [x + X * r, y + Y * r]], t => r * 0.46 * pow(1 - abs(t * 2 - 1), 1.5) + 0.004, c, { shade: 0, gap: GAP * 0.8 }) } }
}
// ---- shapes as distances: below 0 is inside
const disc = (x, y, r) => (a, b) => hypot(a - x, b - y) - r, both = (f, g) => (a, b) => max(f(a, b), g(a, b))
const arc = (x, y, r, a, b, n = 40, ry = r) => Array.from({ length: n + 1 }, (_, i) => { const t = mix(a, b, i / n); return [x + cos(t) * r, y + sin(t) * ry] }), bow = (p, q, r, n = 30) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t; return [p[0] * a + q[0] * b + r[0] * c, p[1] * a + q[1] * b + r[1] * c] })
const SUN = [-0.62, 0.55, 0.56] // where the light in the pictures comes from
const IN = 0.7, inner = disc(0, 0, IN + 0.012)
// a ball: rows that bend around it, as the lines on a globe do. hue(x, y, light, lat, lon) in the frame of the ball
function ball(cloth, x, y, r, hue, { tip = 0, bend = 0.32, only = null } = {}) {
  const c = cos(tip), s = sin(tip), n = round(2 * r / GAP); cloth.put(x, y, x + 0.001, y, r * 2.06, [0, 0, 0], -0.4)
  cloth.rows((u, v) => { const d = (v * 2 - 1) * 0.995, w = sqrt(max(0, 1 - d * d)), a = (u * 2 - 1) * w, b = d - bend * (1 - (u * 2 - 1) ** 2) * w * w; return [x + r * (a * c - b * s), y + r * (a * s + b * c)] }, n, (u, v, X, Y) => { const a = (X - x) / r, b = (Y - y) / r, z = sqrt(max(0, 1 - a * a - b * b)), day = a * SUN[0] + b * SUN[1] + z * SUN[2]; if (only && !only(X, Y)) return null; return hue(X, Y, day, v * 2 - 1, u * 2 - 1, z) })
}
// the tower on its way: floors with warm windows, a dome, a flame. k: how large, a: where it flies to
function tower(cloth, x, y, a, k, flame = reel('#fff6cf', '#ffd45e', '#ff9a34', '#f0562a')) {
  const c = cos(a), s = sin(a), to = (u, v) => [x + (u * s + v * c) * k, y + (-u * c + v * s) * k], cream = hex('#fbf1dd'), shade = hex('#cfc3b4'), warm = hex('#ffbf52'), dark = hex('#2a3152')
  const red = hex('#e2452f'), deep = hex('#9c2a22'); for (const [u, l, w] of [[-0.05, 0.2, 0.05], [0.05, 0.2, 0.05], [0, 0.4, 0.07]]) cloth.satin(Array.from({ length: 9 }, (_, i) => to(u * (1 - i / 10), -0.215 - l * i / 8)), t => k * (w * pow(1 - t, 0.55) * (0.7 + 1.3 * t * (1 - t)) + 0.004), t => cloth.of(flame, t * 1.05, 0.7), { shade: 0 })
  for (const q of [-1, 1]) cloth.satin([to(q * 0.07, 0.06), to(q * 0.098, -0.04), to(q * 0.135, -0.13), to(q * 0.165, -0.215)], t => k * mix(0.012, 0.085, t), q < 0 ? red : deep, { arch: 1, lean: q * -0.5 })
  for (const u of [-0.05, 0.05]) cloth.satin([to(u, -0.165), to(u, -0.215)], t => k * mix(0.034, 0.066, t), hex('#7f8898'), { arch: 0.9, shade: 0 }); cloth.satin([to(-0.085, -0.15), to(0.085, -0.15)], k * 0.036, hex('#4a5266'), { arch: 0.9 })
  for (let i = 0; i < 5; i++) { const v = -0.115 + i * 0.07, w = [0.092, 0.1, 0.1, 0.095, 0.086][i]; cloth.satin([to(-w * 0.95, v + 0.034), to(w * 0.95, v + 0.034)], k * 0.042, t => cloth.rnd() < 0.62 ? warm : dark, { arch: 0.5, shade: i ? 0 : 0.35 }); cloth.satin([to(-w, v), to(w, v)], k * 0.032, t => t < 0.7 ? cream : shade, { arch: 1, shade: 0 }) }
  cloth.satin([to(0, 0.222), to(0, 0.27), to(0, 0.33), to(0, 0.4)], t => k * (0.168 * pow(1 - t, 0.62) + 0.006), t => t < 0.14 ? cream : red, { arch: 1, shade: 0 }); cloth.satin([to(0, 0.39), to(0, 0.46)], k * 0.014, cream, { shade: 0 })
}
// the way it came: a ribbon of thread that gets thinner to its beginning
const trail = (cloth, line, wide, colours) => cloth.satin(line, t => wide * pow(t, 0.8) + 0.006, t => cloth.of(colours, t, 0.5), { lean: 0.5, arch: 0.9 })
const sky = (cloth, colours, k = (x, y) => 0.5 - y * 0.7 + (heap(x * 2.4 + 5, y * 2.4, 3) - 0.5) * 0.9, turn = 0.34) => cloth.fill(inner, (x, y) => cloth.of(colours, k(x, y), 0.95), { turn, box: 0.74, shade: 0 })
const stars = (cloth, n, free, hues = reel('#fff7e4', '#ffffff', '#cfe0ff', '#ffe2b0'), large = 3) => { let k = 0; for (let i = 0; i < n * 9 && k < n; i++) { const a = cloth.rnd() * TAU, r = sqrt(cloth.rnd()) * 0.66, x = cos(a) * r, y = sin(a) * r, big = k < large; if (free(x, y) < (big ? 0.07 : 0.025)) continue; cloth.star(x, y, big ? 0.04 + cloth.rnd() * 0.02 : 0.0065 + cloth.rnd() * 0.007, hues[floor(cloth.rnd() * hues.length)]); k++ } }

// ---- the eight pictures. Each gives a place that must stay free of stars; d: dice of this flight, dye: turns its colours
const SCENES = {
  orbit(cloth, d, dye) {
    const own = l => l.map(c => redye(c, dye)), X = 0.06, Y = -0.98, R = 1.0, limb = disc(X, Y, R), sea = own(reel('#0a2a6b', '#1550a8', '#2f86d8', '#6fbdf0')), land = own(reel('#1f6b3a', '#4c9a45', '#a8b45a', '#d8b77a')), white = reel('#ffffff', '#e7f0fa', '#c7d8ee'), sx = -0.42, sy = 0.09
    sky(cloth, reel('#050a20', '#0a1536', '#122659', '#1d3f86'))
    // the northern lights: curtains of threads that stand on the edge of the world, green below, violet and dark above
    for (const [o, base, tall, l] of [[7, 0.05, 0.4, reel('#c8ffd0', '#5ff09a', '#22b877', '#1c7f86', '#4a3f9a', '#2a1f5a')], [23, 0.045, 0.24, reel('#f0fff0', '#9dffb4', '#3fdc86', '#1e9a74', '#2a5a80')]]) cloth.rows((u, v) => { const a = mix(0.585, 0.29, v) * PI, h = tall * (0.3 + 0.85 * noise(v * 9 + o, 1, 5)) * smooth(0, 0.16, v) * smooth(1, 0.86, v), r = R + base + 0.03 * sin(v * 11 + o) + u * h; return [X + cos(a) * r, Y + sin(a) * r] }, 74, (u, v, x, y) => inner(x, y) > -0.01 || noise(v * 31, o, 9) < 0.2 + u * 0.35 ? null : cloth.of(l, u * 1.05 + (noise(v * 23, 3, o) - 0.5) * 0.3, 0.7), { long: 0.055, arch: 0.45 })
    // the sun, and its rays over half the sky
    for (let i = 0; i < 13; i++) { const a = -0.1 + i / 12 * (PI + 0.05), l = i % 2 ? 0.2 : 0.34; cloth.satin([[sx + cos(a) * 0.12, sy + sin(a) * 0.12], [sx + cos(a) * (0.12 + l * 0.5), sy + sin(a) * (0.12 + l * 0.5)], [sx + cos(a) * (0.12 + l), sy + sin(a) * (0.12 + l)]], t => 0.034 * (1 - t) + 0.004, t => cloth.of(reel('#ffe07a', '#ffb43c', '#f2762c'), t), { shade: 0, arch: 0.8 }) }
    ball(cloth, sx, sy, 0.115, (x, y, day, v) => cloth.of(reel('#fff8dc', '#ffeaa0', '#ffd054'), 0.35 - v * 0.6), { bend: 0 })
    cloth.rows((u, v) => { const a = mix(0.93 * PI, 0.07 * PI, u), r = R + v * 0.052; return [X + cos(a) * r, Y + sin(a) * r] }, 5, (u, v, x, y) => inner(x, y) > 0 ? null : [hex('#e9f8ff'), hex('#b4e2fb'), hex('#6fb6ea'), hex('#3673c0'), hex('#1f4a94')][round(v * 4)])
    cloth.fill(both(limb, inner), (x, y) => { const h = heap(x * 3.1 + 2 + d.a, (y + 1) * 5.2, 21, 5), w = heap(x * 4.2 + 9, (y + 1) * 11 + x * 2, 31 + d.k, 5), day = smooth(0.75, -0.45, x + (y + 0.2) * 0.5), far = clamp((R - hypot(x - X, y - Y)) * 4); if (w > 0.6) return cloth.of(white, 1 - day + 0.1, 0.8); if (h > 0.55) return cloth.of(land, (h - 0.55) * 5 + day * 0.25, 0.7); return cloth.of(sea, day * 0.75 + (1 - far) * 0.35) }, { turn: 0.06, box: 0.75, shade: 0.5 })
    // where it is night: the lights of towns
    for (let i = 0; i < 34; i++) { const x = 0.2 + cloth.rnd() * 0.45, y = -0.62 + cloth.rnd() * 0.55; if (limb(x, y) > -0.05 || inner(x, y) > -0.03 || heap(x * 9, y * 9, 77) < 0.47) continue; cloth.star(x, y, 0.007, hex('#ffd27a')) }
    trail(cloth, bow([-0.62, -0.16], [0.06, 0.1], [0.27, 0.34]), 0.045, reel('#2b5fb0', '#8ec4f5', '#ffffff')); tower(cloth, 0.31, 0.41, 0.95, 0.7); return (x, y) => min(limb(x, y) - 0.2, hypot(x - 0.31, y - 0.41) - 0.27, hypot(x - sx, y - sy) - 0.4)
  },
  moon(cloth, d, dye) {
    const X = -0.1, Y = -0.13, R = 0.5, grey = reel('#1b1d2a', '#4a4c5c', '#7f808a', '#adaba9', '#d3d0c8', '#f1ede2').map(c => redye(c, dye * 0.4)), ex = 0.4, ey = 0.36; sky(cloth, reel('#04050d', '#0a0d1e', '#141a34', '#232c50'))
    const pits = [[-0.3, 0.12, 0.09], [0.06, -0.02, 0.12], [-0.14, -0.33, 0.1], [-0.42, -0.18, 0.055], [0.2, -0.34, 0.075], [-0.1, 0.2, 0.05], [0.18, 0.16, 0.045], [-0.26, -0.06, 0.04], [0.02, -0.5, 0.05], [0.27, -0.12, 0.04]].map(([x, y, r]) => [x + d.in(-0.02, 0.02), y + d.in(-0.02, 0.02), r])
    ball(cloth, X, Y, R, (x, y, day) => { let v = 0.16 + day * 0.72 + (heap(x * 7, y * 7, 11) - 0.5) * 0.3 - smooth(0.52, 0.66, heap(x * 2.6 + 4, y * 2.6 + 1, 17)) * 0.2; for (const [a, b, r] of pits) { const l = hypot(x - a, y - b) / r; if (l < 1.25) { const s = ((x - a) * SUN[0] + (y - b) * SUN[1]) / r; v += l < 0.86 ? -s * 0.34 - 0.06 : s * 0.4 * (1.25 - l) * 2.4 } } return cloth.of(grey, v, 0.55) }, { bend: 0.2 })
    for (const [a, b, r] of pits) if (r > 0.045) { cloth.satin(arc(a, b, r * 0.96, 0.05 * PI, -0.72 * PI, 22), t => 0.024 * sin(t * PI) + 0.004, grey[5], { shade: 0, arch: 0.8 }); cloth.satin(arc(a, b, r * 0.88, 0.38 * PI, 1.12 * PI, 22), t => 0.03 * sin(t * PI) + 0.004, grey[1], { shade: 0, arch: 0.5 }) }
    ball(cloth, ex, ey, 0.135, (x, y, day) => { const h = heap(x * 11 + 3, y * 11, 41), w = heap(x * 12, y * 21 + x * 6, 51), k = 1 - smooth(-0.1, 0.55, day); if (day < -0.12) return hex('#0c1a3c'); if (w > 0.57) return cloth.of(reel('#ffffff', '#dfeaf6', '#8fa8cc'), k); if (h > 0.52) return cloth.of(reel('#7cc06a', '#3f8a4a', '#1f4a3a'), k); return cloth.of(reel('#5fb2f2', '#2a74cc', '#143a80'), k) }, { bend: 0.1 })
    trail(cloth, bow([-0.66, 0.1], [-0.4, 0.62], [0.02, 0.5]), 0.042, reel('#5c4a2a', '#d99a35', '#ffe08a')); tower(cloth, 0.09, 0.48, -0.22, 0.66); return (x, y) => min(hypot(x - X, y - Y) - R, hypot(x - ex, y - ey) - 0.15, hypot(x - 0.05, y - 0.48) - 0.24)
  },
  mars(cloth, d, dye) {
    const X = 0.07, Y = -0.2, R = 0.53, red = reel('#3b0f10', '#7a2415', '#b0401f', '#d9652f', '#ee9350', '#f8c58a').map(c => redye(c, dye)), rift = x => -0.17 + 0.05 * sin(x * 7 + 1) + 0.03 * sin(x * 19) + x * 0.13; sky(cloth, reel('#12060f', '#24101f', '#40182a', '#6b2a30').map(c => redye(c, dye)))
    ball(cloth, X, Y, R, (x, y, day) => { const a = (x - X) / R, b = (y - Y) / R; let v = 0.12 + day * 0.78 + (heap(x * 4 + d.a, y * 9 + x * 2, 23, 5) - 0.5) * 0.75; const cut = abs(y - rift(x)) / (0.026 + 0.018 * noise(x * 14, 2, 8)); if (cut < 1.4 && abs(a) < 0.78) v -= (1.4 - cut) * 0.5; if (b > 0.83 + (heap(x * 9, 1, 5) - 0.5) * 0.12) return hex('#fdf4ea'); return cloth.of(red, v, 0.7) }, { bend: 0.26 })
    for (const [x, y, r] of [[-0.2, 0.02, 0.05], [-0.31, -0.09, 0.034], [-0.14, 0.13, 0.034], [0.33, -0.36, 0.06]]) { cloth.satin(arc(x, y, r, 0.1 * PI, -0.8 * PI, 18), t => 0.02 * sin(t * PI) + 0.004, red[5], { shade: 0, arch: 0.8 }); cloth.satin(arc(x, y, r * 0.86, 0.3 * PI, 1.1 * PI, 18), t => 0.022 * sin(t * PI) + 0.004, red[1], { shade: 0, arch: 0.5 }) }
    // a storm of dust that winds itself up
    for (let k = 0; k < 3; k++) { const a0 = d.a + k * 2.1, line = Array.from({ length: 40 }, (_, i) => { const t = i / 39, a = a0 + t * 3.6, r = 0.02 + t * 0.15; return [0.27 + cos(a) * r, -0.02 + sin(a) * r * 0.7] }); cloth.satin(line, t => 0.034 * sin(t * PI) + 0.004, t => cloth.of(reel('#fbdcb0', '#f2b877', '#dd8a4e'), t), { shade: 0.2, arch: 0.8 }) }
    ball(cloth, -0.44, 0.33, 0.045, (x, y, day) => cloth.of(reel('#5a4038', '#a88672', '#e2c7ac'), day), { bend: 0 }); ball(cloth, -0.27, 0.53, 0.026, (x, y, day) => cloth.of(reel('#5a4038', '#a88672', '#e2c7ac'), day), { bend: 0 })
    trail(cloth, bow([-0.64, -0.1], [-0.36, 0.34], [0.2, 0.43]), 0.045, reel('#5a1a24', '#e86a35', '#ffd98a')); tower(cloth, 0.3, 0.46, 0.2, 0.66); return (x, y) => min(hypot(x - X, y - Y) - R, hypot(x - 0.26, y - 0.45) - 0.25, hypot(x + 0.4, y - 0.4) - 0.16)
  },
  saturn(cloth, d, dye) {
    const own = l => l.map(c => redye(c, dye)), X = -0.03, Y = -0.1, R = 0.285, tip = -0.3 * d.way, c = cos(tip), s = sin(tip), flat = 0.27, body = own(reel('#4a2c1c', '#8f6236', '#c8975a', '#e8c98f', '#f8e8bf')), at = (r, a) => { const u = cos(a) * r, v = sin(a) * r * flat; return [X + u * c - v * s, Y + u * s + v * c] }
    const parts = [[0.4, 0.47, reel('#6a4d33', '#8d6b47')], [0.485, 0.575, reel('#d9b47a', '#f5dfb0', '#fff4d6')], [0.592, 0.655, reel('#a98457', '#cfa974')]].map(([a, b, l]) => [a, b, own(l)])
    sky(cloth, own(reel('#0b0718', '#170f30', '#2a1c50', '#46307a'))); const half = back => { for (const [a, b, l] of parts) { const n = max(2, round((b - a) / (GAP * 0.62))); cloth.rows((u, v) => at(mix(a, b, v), back ? mix(-0.02 * PI, 1.02 * PI, u) : mix(1.0, 2.0, u) * PI), n, (u, v, x, y) => { const q = hypot(x - X, y - Y), far = back && x > X - 0.02 && q < R * 1.5 && (x - X) * SUN[0] < 0; return far ? hex('#120a18') : cloth.of(l, noise(v * 9 + a * 50, 1, 3) * 1.15, 0.5) }, { gap: GAP * 0.92, arch: 0.4 }) } }; half(true)
    ball(cloth, X, Y, R, (x, y, day, v) => { const q = -(x - X) * s + (y - Y) * c, band = noise(q * 34 + d.a, 0.5, 4) * 0.45 + noise(q * 80, 1.5, 6) * 0.2, sh = abs(q + 0.052 - 0.02 * (x - X) / R) < 0.017; return sh ? body[0] : cloth.of(body, 0.08 + day * 0.72 + (band - 0.3) * 0.75, 0.5) }, { tip, bend: 0.24 }); half(false)
    ball(cloth, 0.42, -0.43, 0.036, (x, y, day) => cloth.of(reel('#5b5870', '#a9a6b8', '#ece8ee'), day), { bend: 0 }); ball(cloth, -0.5, 0.3, 0.024, (x, y, day) => cloth.of(reel('#5b5870', '#a9a6b8', '#ece8ee'), day), { bend: 0 })
    for (let i = 0; i < 16; i++) { const [x, y] = at(0.62 + cloth.rnd() * 0.1, PI * (1.04 + cloth.rnd() * 0.9)); if (inner(x, y) < -0.03) cloth.star(x, y, 0.008 + cloth.rnd() * 0.006, hex('#f4f7ff')) }
    trail(cloth, bow([-0.6, 0.02], [-0.2, 0.62], [0.2, 0.45]), 0.045, reel('#43305e', '#e39a4e', '#ffe6a8')); tower(cloth, 0.3, 0.4, -0.35, 0.66); return (x, y) => { const u = (x - X) * c + (y - Y) * s, v = (-(x - X) * s + (y - Y) * c) / flat; return min(hypot(x - X, y - Y) - R, hypot(u, v) - 0.68, hypot(x - 0.28, y - 0.41) - 0.24) }
  },
  comet(cloth, d, dye) {
    const own = l => l.map(c => redye(c, dye)), X = 0.2, Y = -0.2; sky(cloth, own(reel('#030b1c', '#071a38', '#0c2f58', '#134c78')), (x, y) => 0.42 + (x - y) * 0.3 + (heap(x * 2.4 + 5, y * 2.4, 3) - 0.5) * 0.8, -0.8)
    // two tails: the straight blue one, and the wide one of dust that bends away
    const fan = (a0, a1, long, curl, l, n, wide) => { for (let i = 0; i < n; i++) { const k = i / (n - 1), a = mix(a0, a1, k), L = long * (0.62 + 0.38 * noise(k * 13, 2, 7)) * (0.55 + 0.45 * sin(k * PI)), c = cos(a), s = sin(a), line = Array.from({ length: 15 }, (_, j) => { const t = j / 14; return [X + c * (0.07 + L * t) - s * curl * t * t, Y + s * (0.07 + L * t) + c * curl * t * t] }).filter(([x, y]) => inner(x, y) < -0.012); if (line.length > 3) cloth.satin(line, t => wide * (0.45 + 0.75 * sin(min(1, t * 1.3) * PI * 0.72)) * (1 - t * 0.55), (t, x, y) => cloth.of(l, t * 0.95 + (noise(k * 19, t * 4, 5) - 0.5) * 0.7, 0.6), { shade: 0, lean: 1.5, arch: 0.55 }) } }
    fan(1.72, 2.3, 1.12, 0.26, own(reel('#fff6dc', '#ffe0a0', '#f0b566', '#a8703c', '#4a3a40')), 7, 0.085); fan(2.36, 2.72, 1.25, 0, own(reel('#f2feff', '#a8f0ff', '#46c3ee', '#1f7fc0', '#12457c')), 8, 0.07)
    cloth.rows((u, v) => { const a = u * TAU, r = 0.1 + v * 0.1; return [X + cos(a) * r, Y + sin(a) * r] }, 9, (u, v) => cloth.of(own(reel('#ffffff', '#d8fbff', '#8ee6fa', '#3aa3d4')), v, 0.8), { arch: 0.4 })
    const stone = reel('#141a28', '#39435a', '#76839c', '#c2ccd8', '#ffffff'), lump = (x, y) => min(hypot((x - X + 0.035) * 0.95, y - Y - 0.012) - 0.088, hypot(x - X - 0.06, (y - Y + 0.03) * 1.05) - 0.072) + (heap(x * 13, y * 13, 6) - 0.5) * 0.03; cloth.fill(lump, (x, y) => { const e = 0.012, gx = lump(x + e, y) - lump(x - e, y), gy = lump(x, y + e) - lump(x, y - e), m = hypot(gx, gy) || 1; return cloth.of(stone, 0.42 + clamp((gx * SUN[0] + gy * SUN[1]) / m, -1, 1) * 0.34 * smooth(-0.1, 0, lump(x, y)) + (heap(x * 22, y * 22, 9) - 0.5) * 0.7) }, { turn: 0.5, box: 0.24, x: X, y: Y, shade: 0.5 })
    for (let i = 0; i < 26; i++) { const a = 2.36 + (cloth.rnd() - 0.5) * 1.5, r = 0.16 + cloth.rnd() * 0.6, x = X + cos(a) * r, y = Y + sin(a) * r; if (inner(x, y) < -0.03) cloth.star(x, y, 0.006 + cloth.rnd() * 0.008, hex('#ffffff')) }
    trail(cloth, bow([-0.5, -0.42], [-0.1, -0.62], [0.24, -0.5]), 0.04, reel('#173a5c', '#f08a3c', '#ffe08a')); tower(cloth, 0.34, -0.45, 0.4, 0.58); return (x, y) => min(hypot(x - X, y - Y) - 0.22, hypot(x - 0.3, y + 0.46) - 0.22, abs(atan2(y - Y, x - X) - 2.36) < 0.5 ? -1 : 1)
  },
  nebula(cloth, d, dye) {
    const own = l => l.map(c => redye(c, dye)), l = own(reel('#0c0726', '#26104a', '#5a1a72', '#a52a86', '#e2538f', '#ff8f9a', '#ffd0a8')), cold = own(reel('#0c0726', '#152a5e', '#1d5a94', '#3aa0c8', '#9be6ea')), o = d.a
    // the threads flow with the cloud
    const field = (x, y) => { const wx = heap(x * 1.8 + o, y * 1.8, 5) - 0.5, wy = heap(x * 1.8, y * 1.8 + o, 15) - 0.5; return [heap(x * 2.1 + wx * 2.4 + o, y * 2.1 + wy * 2.4, 25, 5), heap(x * 1.5 - wy * 2 + 3, y * 1.5 + wx * 2, 35, 4)] }
    const hue = (x, y) => { const [a, b] = field(x, y), v = smooth(0.26, 0.74, a) * (1.16 - hypot(x, y) * 0.5), dark = smooth(0.5, 0.62, heap(x * 3.4 + 9 + o, y * 3.4 + a * 2, 45, 5)) * 0.55; return cloth.of(b + (cloth.rnd() - 0.5) * 0.07 > 0.555 ? cold : l, v * 1.12 - dark, 0.6) }, part = (x, y) => floor(heap(x * 2.2 + 2 + o, y * 2.2 + 8, 65, 3) * 8.5) % 3
    for (const [i, turn] of [[0, 0.95], [1, 0.2], [2, -0.6]]) cloth.fill(both(inner, (x, y) => part(x, y) === i ? -0.02 : 0.02), hue, { turn, box: 0.74, shade: i ? 0.25 : 0, long: 0.06 })
    const suns = [[-0.27, 0.2, 0.17], [0.16, -0.25, 0.22], [-0.34, -0.33, 0.11], [0.05, 0.12, 0.09]]; for (const [x, y, r] of suns) { cloth.rows((u, v) => { const a = u * TAU, q = r * (0.12 + v * 0.42); return [x + cos(a) * q, y + sin(a) * q] }, max(4, round(r * 32)), (u, v) => cloth.of(reel('#ffffff', '#fff3d2', '#ffd9b0', '#ffa8a0'), v * 1.1, 0.8), { arch: 0.4 }); cloth.star(x, y, r, hex('#ffffff')); for (const a of [PI / 4, PI * 0.75]) cloth.satin([[x - cos(a) * r * 0.55, y - sin(a) * r * 0.55], [x, y], [x + cos(a) * r * 0.55, y + sin(a) * r * 0.55]], t => 0.03 * (1 - abs(t * 2 - 1)) + 0.004, hex('#fff6de'), { shade: 0 }) }
    trail(cloth, bow([-0.62, -0.06], [-0.1, 0.4], [0.22, 0.34]), 0.04, reel('#4a1a62', '#ff9ab8', '#fff0d0')); tower(cloth, 0.3, 0.38, 0.5, 0.64); return (x, y) => min(hypot(x - 0.3, y - 0.38) - 0.25, ...suns.map(([a, b, r]) => hypot(x - a, y - b) - r))
  },
  hole(cloth, d, dye) {
    const own = l => l.map(c => redye(c, dye)), X = 0.02, Y = -0.06, r0 = 0.2, tip = 0.16 * d.way, c = cos(tip), s = sin(tip), fire = own(reel('#3a0d08', '#8a240c', '#e05a16', '#ff9a2e', '#ffd26a', '#fff6d8')), to = (u, v) => [X + u * c - v * s, Y + u * s + v * c]
    sky(cloth, reel('#030207', '#080512', '#120a22', '#201236').map(k => redye(k, dye)), (x, y) => (heap(x * 2.4 + 5, y * 2.4, 3) - 0.35) * 1.6)
    // stars drawn out into arcs around it
    for (let i = 0; i < 46; i++) { const r = 0.42 + pow(cloth.rnd(), 0.8) * 0.27, a = cloth.rnd() * TAU, l = 0.13 * pow(0.45 / r, 2) + 0.012; if (abs(sin(a - tip)) < 0.26) continue; const k = cloth.of(reel('#7f9be8', '#dfe8ff', '#ffffff', '#ffd9a8'), cloth.rnd(), 1); for (const [x0, y0, x1, y1] of arc(X, Y, r, a, a + l / r, 6).reduce((o, p, j, all) => j ? [...o, [...all[j - 1], ...p]] : o, [])) if (inner(x1, y1) < -0.02) cloth.put(x0, y0, x1, y1, 0.01, k, 0.8) }
    const glow = (u, k) => clamp(1.05 - k * 0.95 + (0.5 - u) * 0.75 * d.way), heat = (u, v, k) => cloth.of(fire, glow(u, k) + (noise(u * 22, v * 7, 9) - 0.5) * 0.35, 0.6)
    // the disc behind it, bent up over it and under it by its weight
    cloth.rows((u, v) => { const a = mix(1.06, -0.06, u) * PI, r = mix(0.252, 0.4, v); return to(cos(a) * r * 1.05, sin(a) * r) }, 13, (u, v) => heat(u, v, v * 1.05)); cloth.rows((u, v) => { const a = mix(1.0, 2.0, u) * PI, r = mix(0.238, 0.29, v); return to(cos(a) * r * 1.02, sin(a) * r) }, 5, (u, v) => heat(u, v, v * 0.8 + 0.25))
    cloth.fill((x, y) => hypot(x - X, y - Y) - r0 - 0.012, () => hex(cloth.rnd() < 0.5 ? '#050308' : '#0a0710'), { turn: 0.7, box: 0.24, x: X, y: Y, shade: 0 }); cloth.satin(arc(X, Y, r0 + 0.022, 0, TAU, 90), 0.02, (t, x, y) => cloth.of(own(reel('#ffb860', '#ffe7b0', '#fffdf2')), 0.6 - (x - X) * 1.6 * d.way), { shade: 0, arch: 0.8 })
    // and the disc in front
    cloth.rows((u, v) => { const x = (u * 2 - 1) * mix(0.66, 0.3, abs(v * 2 - 1.24)), w = 1 - (x / 0.72) ** 2; return to(x, (v - 0.5) * 0.12 * w - 0.052 * w + 0.018) }, 13, (u, v, x, y) => inner(x, y) > -0.006 ? null : heat(0.5 + (u - 0.5) * 0.9, v, abs(v * 2 - 0.9) * 0.55 + abs(u * 2 - 1) ** 2 * 0.65 - 0.12), { arch: 0.5, long: 0.1 })
    trail(cloth, bow([-0.6, 0.2], [-0.42, 0.55], [-0.05, 0.52]), 0.036, reel('#2a1a4a', '#7f8fe8', '#ffffff')); tower(cloth, 0.06, 0.51, -0.12, 0.54); return (x, y) => min(hypot(x - X, y - Y) - 0.44, hypot(x - 0.03, y - 0.5) - 0.2, abs((y - Y) * c - (x - X) * s) - 0.12)
  },
  galaxy(cloth, d, dye) {
    const own = l => l.map(c => redye(c, dye)), X = -0.04, Y = -0.08, tip = 0.42 * d.way, flat = 0.56, c = cos(tip), s = sin(tip), arm = own(reel('#0c1236', '#1d2f78', '#3f5fc4', '#86a6f5', '#dfe9ff')), core = reel('#fff9e2', '#ffe3a0', '#f5b45e', '#a8683f'), to = (r, a) => { const u = cos(a) * r, v = sin(a) * r * flat; return [X + u * c - v * s, Y + u * s + v * c] }
    sky(cloth, reel('#03040f', '#070a1f', '#0d1333', '#161f4c'), (x, y) => (heap(x * 2.4 + 5, y * 2.4, 3) - 0.35) * 1.4); const coil = 2.55 * d.way, dense = (r, a) => { const q = a - coil * Math.log(r / 0.1); return pow(0.5 + 0.5 * cos(q * 2), 1.7) }
    // threads that run along the arms
    for (let k = 0; k < 150; k++) { const a0 = k / 150 * TAU; cloth.rows((u) => { const r = 0.085 * pow(7.0, u), a = a0 + coil * Math.log(r / 0.085); return to(r, a) }, 1, (u, v, x, y) => { if (inner(x, y) > -0.01) return null; const r = 0.085 * pow(7.0, u), a = a0 + coil * Math.log(r / 0.085), w = dense(r, a) * (1.12 - r * 1.1) + (heap(x * 9, y * 9, 13) - 0.5) * 0.55; if (w < 0.14 + cloth.rnd() * 0.12) return null; if (w > 0.5 && noise(x * 17, y * 17, 19) > 0.76) return hex('#ff8fb0'); return r < 0.17 ? cloth.of(core, r * 5, 0.8) : cloth.of(arm, w * 1.05, 0.6) }, { long: 0.06, arch: 0.45, wide: 1.3 }) }
    cloth.rows((u, v) => to(0.012 + v * 0.105, u * TAU), 10, (u, v) => cloth.of(core, v * 0.8, 0.7), { arch: 0.6 }); for (let i = 0; i < 70; i++) { const r = 0.13 + cloth.rnd() * 0.45, a = cloth.rnd() * TAU, [x, y] = to(r, a); if (dense(r, a) > 0.55 && inner(x, y) < -0.03) cloth.star(x, y, 0.006 + cloth.rnd() * 0.006, cloth.of(reel('#ffffff', '#cfe0ff', '#ffd0e0'), cloth.rnd(), 1)) }
    trail(cloth, bow([-0.05, -0.05], [0.06, 0.4], [0.3, 0.42]), 0.034, reel('#f5b45e', '#ffe3a0', '#ffffff')); tower(cloth, 0.34, 0.43, 0.35, 0.58); return (x, y) => { const u = (x - X) * c + (y - Y) * s, v = (-(x - X) * s + (y - Y) * c) / flat; return min(hypot(u, v) - 0.6, hypot(x - 0.34, y - 0.43) - 0.24) }
  }
}
// band, words, border, cord, ribbon, its number
const DRESS = { orbit: ['#17377a', '#fbf0d8', '#efe3ca', '#e0a83e', '#d2432c', '#fff4e2'], moon: ['#33384f', '#f1ede2', '#c6cad6', '#8d93a8', '#c2601c', '#fff2dc'], mars: ['#6f2216', '#ffe6c4', '#eda84e', '#f6d9a4', '#26305c', '#ffe9cc'], saturn: ['#3c2a5c', '#ffeac0', '#e6bd72', '#c98f45', '#b8482c', '#fff1d8'], comet: ['#0c4760', '#e6fbff', '#a4e6f2', '#4fb4d0', '#e06a28', '#fff4e2'], nebula: ['#471a5c', '#ffe3ef', '#f58ab8', '#ffc29a', '#3450c0', '#fff0f6'], hole: ['#1c1424', '#ffd9a0', '#f28f35', '#ffcf86', '#efe0c6', '#2a1420'], galaxy: ['#1c2768', '#eaf0ff', '#c4cffb', '#f0c878', '#a87a26', '#fff8e6'] }
// From the ninth flight on the places are others of their kind: the angles by which their colours are turned, chosen by eye, and
// clothes that go with what comes out: for red, gold, green, teal, blue, violet, and for grey
const DYES = { orbit: [-0.75, 0.85, -1.5, 2.2, 1.5], moon: [2.6, -1.2, 1.1, 4, -2.2], mars: [2.9, -1.7, 1.5, -2.5, 0.6], saturn: [2.5, -1.4, 1.4, 3.4, -2.3], comet: [2.6, 1.5, -1.3, 3.5, 0.8], nebula: [1.1, 2.4, -1.1, 3.6, -2], hole: [2.8, -1.6, 3.6, 1.6, -2.4], galaxy: [1.4, -1.3, 2.5, 3.6, 0.7] }
const MAIN = { orbit: '#2f86d8', moon: '#808080', mars: '#d9652f', saturn: '#c8975a', comet: '#46c3ee', nebula: '#c23a90', hole: '#e06a16', galaxy: '#3f5fc4' }
const SETS = [
  [[8, DRESS.mars], [14, ['#2b2f52', '#ffe6d0', '#e8835a', '#ffc48a', '#8f2a1c', '#ffeeda']]], [[42, DRESS.saturn], [48, ['#4a3214', '#fff0cc', '#f0c25a', '#ffdf90', '#1f5f6b', '#fff4da']]],
  [[110, ['#12452f', '#f2f6d8', '#d8c47a', '#8fc489', '#a8452c', '#fff4dc']], [118, ['#1f3a24', '#fbf3d4', '#9ccf8a', '#e8c86a', '#5a3a7c', '#f6ecff']]], [[178, DRESS.comet], [184, ['#0e3f4a', '#fff2d8', '#f0b060', '#7fd6cc', '#8a3320', '#ffeedd']]],
  [[218, DRESS.orbit], [226, DRESS.galaxy]], [[292, DRESS.nebula], [284, ['#2e1f5c', '#f4e8ff', '#b79af0', '#f0a8cc', '#a83a5c', '#fff0f4']], [318, ['#5a1638', '#ffe6ee', '#f08aa0', '#ffc9a0', '#2f3f86', '#eef2ff']]]].flat()
const GREYS = [DRESS.moon, ['#3a3436', '#f6ece0', '#c9b8a4', '#a89078', '#8a2f3a', '#fff0e4'], ['#26363c', '#eaf4f4', '#9fc0c4', '#d8b878', '#3c4a7c', '#f0f4ff'], ['#2f3a2c', '#f4f2de', '#b4c09c', '#d0a860', '#7a4a22', '#fff0d8'], ['#3a2c44', '#f6eaf4', '#c4a8cc', '#e0b080', '#275a62', '#eafaf6']]
const wheel = ([r, g, b]) => { const h = atan2(1.732 * (g - b), 2 * r - g - b) * 180 / PI; return (h + 360) % 360 }
const dress = (kind, again, dye) => { if (!again) return DRESS[kind]; if (kind === 'moon') return GREYS[again % GREYS.length]; const h = wheel(redye(hex(MAIN[kind]), dye)), far = a => abs((a - h + 540) % 360 - 180); const l = [...SETS].sort((a, b) => far(a[0]) - far(b[0])); return l[again % 2][1] }
const MONTH = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
// info: at (when it was flown: a date, or what Date understands), crew (how many were aboard, or the list of them)
export function facts({ at, crew } = {}) { const t = at === undefined || at === null || at === '' ? NaN : new Date(at), many = Array.isArray(crew) ? crew.length : Number(crew) || 0; return { day: isNaN(t) ? '' : `${t.getDate()} ${MONTH[t.getMonth()]} ${t.getFullYear()}`, many } }
export function stitches(number, info = {}) {
  const { kind, name, round: again, seed } = placeOf(number), { day, many } = info.day === undefined ? facts(info) : info, cloth = new Cloth(seed), rnd = dice(seed + 5), dye = again ? DYES[kind][(again - 1) % 5] + rnd.in(-0.18, 0.18) : 0, d = Object.assign(rnd, { a: again ? rnd() * 40 : 0, k: again, way: again && rnd() < 0.5 ? -1 : 1 }), [band, ink, edge, cord, sash, digit] = dress(kind, again, dye).map(hex), dark = blend(band, [0, 0, 0], 0.45), bright = blend(band, [255, 255, 255], 0.14)
  const free = SCENES[kind](cloth, d, dye); if (again) mirrorScene(cloth, d.way); stars(cloth, kind === 'nebula' ? 18 : 34, d.way < 0 ? (x, y) => free(-x, y) : free)
  // the band around the picture, its threads run round
  cloth.rows((u, v) => { const a = u * TAU + v * 0.9, r = mix(0.722, 0.93, v); return [cos(a) * r, sin(a) * r] }, round((0.93 - 0.722) / GAP) + 1, () => cloth.of([dark, band, band, bright], 0.5, 1.7), { long: 0.09 })
  const title = name.toUpperCase(), h = min(0.128, 2.02 / write(title, { h: 1, gap: 0.3, space: 0.52 }).wide); cloth.words(title, 0.826 - h / 2, PI / 2, h, h * 0.175, ink)
  const small = (text, mid) => cloth.words(text, 0.862, mid, 0.072, 0.0158, ink, false, { gap: 0.36, space: 0.55 }); if (day) small(day, PI * 1.5 - 0.86 - 0.1); else for (const a of [-1.15, -0.98, -0.81]) cloth.star(cos(PI * 1.5 + a) * 0.826, sin(PI * 1.5 + a) * 0.826, 0.026, ink); if (many) small(`${many} ABOARD`, PI * 1.5 + 0.86 + 0.06); else for (const a of [1.15, 0.98, 0.81]) cloth.star(cos(PI * 1.5 + a) * 0.826, sin(PI * 1.5 + a) * 0.826, 0.026, ink)
  // a cord between them
  { const n = round(TAU * 0.715 / 0.0135), light = blend(cord, [255, 255, 255], 0.25), deep = blend(cord, [0, 0, 0], 0.25); for (let i = 0; i < n; i++) { const a = i / n * TAU, b = a + 0.042; cloth.put(cos(a) * 0.698, sin(a) * 0.698, cos(b) * 0.733, sin(b) * 0.733, 0.0165, i % 5 < 2 ? light : i % 5 === 4 ? deep : cord, 1) } }
  ribbon(cloth, String(number), sash, digit)
  // the edge: thread wound around it again and again
  { const n = round(TAU * 0.965 / 0.0142), l = [blend(edge, [0, 0, 0], 0.1), edge, edge, blend(edge, [255, 255, 255], 0.22)]; for (let i = 0; i < n; i++) { const a = i / n * TAU; cloth.put(cos(a) * 0.915 + 0.004, sin(a) * 0.915 - 0.007, cos(a + 0.02) * 0.94, sin(a + 0.02) * 0.94, 0.02, [0, 0, 0], -0.3) } for (let i = 0; i < n; i++) { const a = i / n * TAU, r0 = 0.924 + cloth.rnd() * 0.006, r1 = 0.99 + cloth.rnd() * 0.007, b = a + 0.03; cloth.put(cos(a) * r0, sin(a) * r0, cos(b) * r1, sin(b) * r1, 0.0182, cloth.of(l, 0.5, 2.2), 1.2) } }
  return Object.assign(cloth.list, { edge: `rgb(${edge.map(round)})` })
}
// from the second round on some pictures look the other way
function mirrorScene(cloth, way) { if (way > 0) return; const l = cloth.list; for (let i = 0; i < l.length; i += 9) { l[i] = -l[i]; l[i + 2] = -l[i + 2] } }
function ribbon(cloth, text, sash, digit) {
  const h = 0.196, w = write(text, { h, gap: 0.3 }).wide / 2, W = max(0.25, w + 0.1), Y = -0.757, H = 0.147, lift = x => 0.12 * x * x, deep = blend(sash, [0, 0, 0], 0.42), light = blend(sash, [255, 255, 255], 0.16), rim = blend(digit, sash, 0.12)
  // its two ends, folded back under it
  for (const q of [-1, 1]) cloth.fill((x, y) => { const u = (x * q - W + 0.05) / 0.2, v = (y - Y - 0.055 - lift(x)) / (H * 0.86); return max(-u, u - 1 + 0.3 * (1 - abs(v)), abs(v) - 1) * 0.12 }, () => cloth.of([deep, blend(deep, sash, 0.3)], 0.4, 1), { turn: q * 0.12, box: 0.24, x: q * (W + 0.05), y: Y + 0.05, shade: 0.4 })
  const flat = (x, y) => max(abs(x) - W, abs(y - Y - lift(x)) - H); cloth.fill(flat, () => cloth.of([blend(sash, deep, 0.3), sash, sash, light], 0.5, 1.7), { turn: PI / 2 - 0.0001, box: max(W, H) + 0.03, y: Y, long: 0.1, shade: 0.5 })
  for (const q of [-1, 1]) cloth.satin(Array.from({ length: 21 }, (_, i) => { const x = (i / 10 - 1) * W; return [x, Y + lift(x) + q * (H - 0.012)] }), 0.024, rim, { arch: 0.9, shade: 0.2 }); for (const q of [-1, 1]) cloth.satin([[q * (W - 0.006), Y + lift(W) - H + 0.004], [q * (W - 0.006), Y + lift(W) + H - 0.004]], 0.024, rim, { arch: 0.9, shade: 0.2 })
  for (const run of write(text, { h, gap: 0.3 }).runs) cloth.satin(run.map(([x, y]) => [x, y + Y - h / 2 + lift(x)]), 0.048, digit, { more: 0.02, arch: 1, shade: 0.5 })
}

// ---- painting
const LX = -0.55, LY = 0.835, inks = new Map(), ink = (r, g, b) => { const k = clamp(r, 0, 255) >> 1 << 14 | clamp(g, 0, 255) >> 1 << 7 | clamp(b, 0, 255) >> 1; let s = inks.get(k); if (!s) { if (inks.size > 30000) inks.clear(); inks.set(k, s = `rgb(${k >> 14 << 1},${(k >> 7 & 127) << 1},${(k & 127) << 1})`) } return s }
export function* paint(g, l, size, rest = 400) {
  const R = size / 2 * 0.985, M = size / 2, twist = R > 330; g.lineCap = 'round'; let last = 0
  const line = (a, b, c, d) => { g.beginPath(); g.moveTo(M + a * R, M - b * R); g.lineTo(M + c * R, M - d * R); g.stroke() }
  for (let i = 0; i < l.length; i += 9) {
    const x0 = l[i], y0 = l[i + 1], x1 = l[i + 2], y1 = l[i + 3], w = l[i + 4], arch = l[i + 8]; if (arch < 0) { g.strokeStyle = `rgba(0,0,0,${-arch})`; g.lineWidth = w * R; line(x0, y0, x1, y1); continue }
    const dx = x1 - x0, dy = y1 - y0, m = hypot(dx, dy) || 1e-6, tx = dx / m, ty = dy / m, along = tx * LX + ty * LY, sheen = 1 - along * along; let nx = -ty, ny = tx; if (nx * LX + ny * LY < 0) { nx = -nx; ny = -ny }
    // no two threads are quite the same
    const own = 0.95 + 0.1 * hash(i, 7, 1), r = l[i + 5] * own, gr = l[i + 6] * own, b = l[i + 7] * own, k = 0.78 + 0.27 * sheen, o = arch > 0.65 ? 0 : w * 0.2; g.strokeStyle = ink(r * 0.4, gr * 0.38, b * 0.42); g.lineWidth = w * R * 1.28; line(x0 - nx * o, y0 - ny * o, x1 - nx * o, y1 - ny * o)
    if (arch > 0.65) {
      // a thick column: dark where it goes into the cloth, light on its back
      g.strokeStyle = ink(r * k * 0.72, gr * k * 0.71, b * k * 0.74); g.lineWidth = w * R * 0.95; line(x0, y0, x1, y1); g.strokeStyle = ink(r * k, gr * k, b * k); line(mix(x0, x1, 0.16), mix(y0, y1, 0.16), mix(x0, x1, 0.82), mix(y0, y1, 0.82))
      const a = 0.38 + 0.13 * along, c = a + 0.25, s = 0.2 + 0.36 * sheen, e = w * 0.12; g.strokeStyle = ink(mix(r * k * 1.1, 255, s), mix(gr * k * 1.1, 253, s), mix(b * k * 1.1, 246, s)); g.lineWidth = w * R * 0.5; line(mix(x0, x1, a) + nx * e, mix(y0, y1, a) + ny * e, mix(x0, x1, c) + nx * e, mix(y0, y1, c) + ny * e)
    } else {
      g.strokeStyle = ink(r * k, gr * k, b * k); g.lineWidth = w * R * 0.93; line(x0, y0, x1, y1); const s = 0.1 + 0.2 * sheen, e = w * 0.17; g.strokeStyle = ink(mix(r * k * 1.08, 255, s), mix(gr * k * 1.08, 253, s), mix(b * k * 1.08, 246, s)); g.lineWidth = w * R * 0.36
      if (twist) g.setLineDash([w * R * 1.1, w * R * 0.75]); line(mix(x0, x1, 0.1) + nx * e, mix(y0, y1, 0.1) + ny * e, mix(x0, x1, 0.9) + nx * e, mix(y0, y1, 0.9) + ny * e); if (twist) g.setLineDash([])
    }
    if (++last >= rest) { last = 0; yield i / l.length }
  }
}
// red and green: twice the angle of the thread; blue: how it rises (over a half) or falls along its way to the right
export function* relief(g, l, size, rest = 700) {
  const R = size / 2 * 0.985, M = size / 2; g.lineCap = 'butt'; let last = 0; const line = (a, b, c, d) => { g.beginPath(); g.moveTo(M + a * R, M - b * R); g.lineTo(M + c * R, M - d * R); g.stroke() }
  for (let i = 0; i < l.length; i += 9) { if (l[i + 8] < 0) continue; let x0 = l[i], y0 = l[i + 1], x1 = l[i + 2], y1 = l[i + 3]; if (x1 < x0 || x1 === x0 && y1 < y0) [x0, y0, x1, y1] = [x1, y1, x0, y0]; const a = 2 * atan2(y1 - y0, x1 - x0), arch = min(1, l[i + 8]), r = 127.5 + 126 * cos(a), q = 127.5 + 126 * sin(a), n = arch > 0.65 ? 5 : 1; g.lineWidth = l[i + 4] * R * 1.15; for (let k = 0; k < n; k++) { const b = 127.5 + (n < 2 ? 0 : 118 * arch * (1 - (k + 0.5) / n * 2)); g.strokeStyle = `rgb(${round(r)},${round(q)},${round(b)})`; line(mix(x0, x1, k / n), mix(y0, y1, k / n), mix(x0, x1, (k + 1) / n + (k < n - 1 ? 0.03 : 0)), mix(y0, y1, (k + 1) / n + (k < n - 1 ? 0.03 : 0))) } if (++last >= rest) { last = 0; yield i / l.length } }
}
export const ground = (g, colour, size) => { g.globalCompositeOperation = 'destination-over'; g.fillStyle = colour; g.fillRect(0, 0, size, size); g.globalCompositeOperation = 'source-over' }
// ---- as a worker: { id, number, info, size, lit } comes in, pictures go out; lit: how large the relief shall be (then it is for the wall)
if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) globalThis.onmessage = ({ data: { id, number, info, size, lit } }) => {
  const l = stitches(number, info), on = (how, n, colour) => { const c = new OffscreenCanvas(n, n), g = c.getContext('2d'); for (const _ of how(g, l, n, 1e9)); if (lit) ground(g, colour, n); return c.transferToImageBitmap() }, made = [on(paint, size, l.edge), ...(lit ? [on(relief, lit, 'rgb(127,127,127)')] : [])]; postMessage({ id, made }, made)
}
