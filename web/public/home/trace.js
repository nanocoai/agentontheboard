// SPDX-License-Identifier: Apache-2.0
// The light of a room. In a room of one's own everybody puts things where they like, so no light can be worked out before: this does it
// while one furnishes, beside the page (light-worker.js), in a tenth of a second. The room is a box of small cells (vox: the colour of
// what stands there, 0 is air). From every point of the floor and of the two walls, and from a grid of points in the air, rays go out
// and bring back what they see: the sky, a wall, the side of a sofa in the sun. That goes round a few times, so light comes round corners
// and takes colour along. Lamps are asked directly, one ray each. The same directions everywhere, and no luck: nothing flickers.
// Pure numbers: test/home-light.test.mjs runs it in node.
const { abs, ceil, cos, floor, hypot, max, min, PI, round, sin, sqrt } = Math
export const CELL = 0.1
// a colour as the cells keep it (5, 6 and 5 bits, square roots; never 0, that is air), and back
export const pack565 = (r, g, b) => (round(sqrt(min(1, max(0, r))) * 31) << 11 | round(sqrt(min(1, max(0, g))) * 63) << 5 | round(sqrt(min(1, max(0, b))) * 31)) || 1
const RED = Float32Array.from({ length: 32 }, (_, i) => (i / 31) ** 2), GREEN = Float32Array.from({ length: 64 }, (_, i) => (i / 63) ** 2)
// many looks into half a ball, more of them where they count more (towards the normal), spread evenly
const half = n => Array.from({ length: n }, (_, i) => { const u = (i + 0.5) / n, a = i * 2.399963229728653, r = sqrt(u); return [r * cos(a), sqrt(1 - u), r * sin(a)] })
const whole = n => Array.from({ length: n }, (_, i) => { const y = 1 - (i + 0.5) / n * 2, a = i * 2.399963229728653, r = sqrt(1 - y * y); return [r * cos(a), y, r * sin(a)] })
const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
const SKY = 0, THING = 1, FLOOR = 2, BACK = 3, LEFT = 4

export class Tracer {
  // wide, deep, high: metres. walls: the back and the left one are there. step: metres between two points in the air
  constructor({ wide, deep, high, walls = true, windows = [], cell = CELL, step = 0.4, texel = 0.1, rays = 64, air = 96 }) {
    Object.assign(this, { wide, deep, high, walls, cell })
    this.n = [round(wide / cell), ceil(high / cell - 1e-6), round(deep / cell)]; const cells = this.n[0] * this.n[1] * this.n[2]
    this.vox = new Uint16Array(cells); this.dist = new Uint8Array(cells).fill(24); this.sunny = new Uint8Array(cells)
    // one picture for the light of all that is flat: the floor, below it the back wall, beside it the left wall
    const a = this.a = [round(wide / texel), round(deep / texel), ceil(high / texel - 1e-6)]; this.texel = texel
    this.w = a[0] + a[1]; this.h = max(a[1] + a[2], a[2]); const T = this.w * this.h; this.E = new Float32Array(T * 3); this.B = new Float32Array(T * 3); this.tint = new Float32Array(T * 3).fill(0.6); this.sunE = new Float32Array(T)
    this.regions = [{ x: 0, y: 0, w: a[0], h: a[1], side: FLOOR }, ...(walls ? [{ x: 0, y: a[1], w: a[0], h: a[2], side: BACK }, { x: a[0], y: 0, w: a[1], h: a[2], side: LEFT }] : [])]
    this.m = [wide, high, deep].map(l => max(2, round(l / step))); this.step = [wide, high, deep].map((l, i) => l / this.m[i]); const p = this.m[0] * this.m[1] * this.m[2]; this.A = new Float32Array(p * 18); this.A2 = new Float32Array(p * 18)
    const up = half(rays); this.looks = { [FLOOR]: up, [BACK]: up.map(([x, y, z]) => [x, z, y]), [LEFT]: up.map(([x, y, z]) => [y, x, z]) }; this.round = whole(air)
    this.share = SIDES.map(s => 1 / this.round.reduce((t, d) => t + max(0, d[0] * s[0] + d[1] * s[1] + d[2] * s[2]), 0))
    this.windows = windows // holes in the walls: [side: 'back' or 'left', from, to (metres along the wall), from, to (height)]
    this.lamps = []; this.sun = null; this.hit = { x: 0, y: 0, z: 0, axis: 0, sign: 1, at: 0, open: 1 }; this.C = new Float32Array(3)
    this.sky = { above: [1, 1, 1], side: [0.8, 0.8, 0.8], below: [0.4, 0.4, 0.4], glow: [0, 0, 0], open: [1, 1, 1] }
  }
  // sky: { above, side, below, glow (towards the sun, on top of it), open: [front, right, top], how much of it comes in there }
  // sun: { to: [x, y, z], colour: [r, g, b] } or null.   tints: the colours of { floor, back, left }
  hour({ sky, sun = null, tints }) {
    Object.assign(this.sky, sky); const l = sun && hypot(...sun.to); this.sun = sun && { to: sun.to.map(v => v / l), colour: sun.colour }; this.sunny.fill(0); this.skies = new Map()
    for (const r of this.regions) { const c = tints[r.side === FLOOR ? 'floor' : r.side === BACK ? 'back' : 'left'] ?? tints.back ?? tints.floor; this.each(r, i => this.tint.set(c, i * 3)) } this.shone = false; return this
  }
  // the sky in one direction
  sees([dx, dy, dz]) { const { above, side, below, glow } = this.sky, up = dy > 0 ? dy ** 0.6 : 0, down = dy < 0 ? min(1, -dy * 3) : 0, s = this.sun?.to, g = s ? max(0, dx * s[0] + dy * s[1] + dz * s[2]) ** 6 : 0; return [0, 1, 2].map(i => side[i] * (1 - up) * (1 - down) + above[i] * up + below[i] * down + glow[i] * g) }
  each({ x, y, w, h }, f) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) f((y + j) * this.w + x + i, i, j) }
  // ---- what stands in the room. list: [{ n: [x, y, z], from: [x, y, z] metres, data: Uint16Array, at: [x, y, z], turn: eighths, cell }]
  fill(list) {
    const { n, vox, cell } = this; vox.fill(0)
    for (const { n: m, from, data, at, turn = 0, cell: own = cell } of list) {
      const c = cos(turn * PI / 4), s = sin(turn * PI / 4), lo = [1e9, 1e9], hi = [-1e9, -1e9]
      for (const x of [from[0], from[0] + m[0] * own]) for (const z of [from[2], from[2] + m[2] * own]) { const X = x * c + z * s, Z = z * c - x * s; lo[0] = min(lo[0], X); hi[0] = max(hi[0], X); lo[1] = min(lo[1], Z); hi[1] = max(hi[1], Z) }
      const x0 = max(0, floor((at[0] + lo[0]) / cell)), x1 = min(n[0], ceil((at[0] + hi[0]) / cell)), z0 = max(0, floor((at[2] + lo[1]) / cell)), z1 = min(n[2], ceil((at[2] + hi[1]) / cell)), y0 = max(0, round((at[1] + from[1]) / cell)), y1 = min(n[1], y0 + ceil(m[1] * own / cell - 1e-6))
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
        const X = (x + 0.5) * cell - at[0], Z = (z + 0.5) * cell - at[2], i = floor((X * c - Z * s - from[0]) / own), k = floor((X * s + Z * c - from[2]) / own); if (i < 0 || k < 0 || i >= m[0] || k >= m[2]) continue
        for (let y = y0; y < y1; y++) { const j = floor((y - y0 + 0.5) * cell / own), v = j < m[1] ? data[(k * m[1] + j) * m[0] + i] : 0; if (v) vox[(z * n[1] + y) * n[0] + x] = v }
      }
    }
    this.sunny.fill(0); this.shone = false; this.far(); return this
  }
  // how many cells of air there are around each one: a ray may jump that far
  far() {
    const { dist, vox } = this, [X, Y, Z] = this.n, row = X, sheet = X * Y, most = 24; for (let i = 0; i < dist.length; i++) dist[i] = vox[i] ? 0 : most
    const near = [-1, -row, -sheet, -1 - row, 1 - row, -1 - sheet, 1 - sheet, -row - sheet, row - sheet, -1 - row - sheet, 1 - row - sheet, -1 + row - sheet, 1 + row - sheet]
    // twice through all of them, there and back. At the edges the cells beside do not exist: there it goes the careful way
    const go = (z, y, x, way) => { const i = z * sheet + y * row + x; let d = dist[i]; if (!d) return; if (x > 0 && y > 0 && z > 0 && x < X - 1 && y < Y - 1 && z < Z - 1) for (let k = 0; k < 13; k++) { const q = dist[i + near[k] * way] + 1; if (q < d) d = q } else for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const p = x + a, q = y + b, r = z + c; if (p < 0 || q < 0 || r < 0 || p >= X || q >= Y || r >= Z) continue; const v = dist[r * sheet + q * row + p] + 1; if (v < d) d = v } dist[i] = d }
    for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) go(z, y, x, 1); for (let z = Z - 1; z >= 0; z--) for (let y = Y - 1; y >= 0; y--) for (let x = X - 1; x >= 0; x--) go(z, y, x, -1)
  }
  // ---- one ray, everything in cells. Says what it met; where, is in this.hit. most: no further than that
  ray(x, y, z, dx, dy, dz, most = 1e9) {
    const { n, dist, hit, walls } = this, X = n[0], Y = n[1], Z = n[2], ax = dx > 0 ? 1 / dx : dx < 0 ? -1 / dx : 1e9, ay = dy > 0 ? 1 / dy : dy < 0 ? -1 / dy : 1e9, az = dz > 0 ? 1 / dz : dz < 0 ? -1 / dz : 1e9
    const ex = (dx > 0 ? X - x : x) * ax, ey = (dy > 0 ? Y - y : y) * ay, ez = (dz > 0 ? Z - z : z) * az, end = min(ex, ey, ez, most); let t = 0, axis = 1
    for (let k = 0; k < 600; k++) {
      const px = x + dx * t, py = y + dy * t, pz = z + dz * t, i = min(X - 1, max(0, px | 0)), j = min(Y - 1, max(0, py | 0)), l = min(Z - 1, max(0, pz | 0)), at = (l * Y + j) * X + i, d = dist[at]
      if (!d) { hit.x = px; hit.y = py; hit.z = pz; hit.at = at; hit.axis = axis; hit.sign = (axis === 0 ? dx : axis === 1 ? dy : dz) > 0 ? -1 : 1; return THING }
      const tx = (dx > 0 ? i + d - px : px - i + d - 1) * ax, ty = (dy > 0 ? j + d - py : py - j + d - 1) * ay, tz = (dz > 0 ? l + d - pz : pz - l + d - 1) * az
      if (tx < ty && tx < tz) { t += tx; axis = 0 } else if (ty < tz) { t += ty; axis = 1 } else { t += tz; axis = 2 } t += 1e-3; if (t >= end) break
    }
    hit.x = x + dx * end; hit.y = y + dy * end; hit.z = z + dz * end; const { open } = this.sky; hit.open = 1
    if (end === ex) { if (dx < 0 && walls) return this.through('left', hit.z, hit.y) ? SKY : LEFT; hit.open = open[1] } else if (end === ey) { if (dy < 0) return FLOOR; hit.open = open[2] } else if (end === ez) { if (dz < 0 && walls) return this.through('back', hit.x, hit.y) ? SKY : BACK; hit.open = open[0] } return SKY
  }
  through(side, u, v) { const { windows: w, cell } = this; for (let i = 0; i < w.length; i++) { const q = w[i]; if (q[0] === side && u * cell > q[1] && u * cell < q[2] && v * cell > q[3] && v * cell < q[4]) return true } return false }
  texelAt(side) { const { hit, a, texel, cell, w } = this, k = cell / texel, c = (v, n) => min(n - 1, max(0, v * k | 0)); return side === FLOOR ? c(hit.z, a[1]) * w + c(hit.x, a[0]) : side === BACK ? (a[1] + c(hit.y, a[2])) * w + c(hit.x, a[0]) : c(hit.y, a[2]) * w + a[0] + c(hit.z, a[1]) }
  airAt(x, y, z) { const { m, step } = this, c = (v, i) => min(m[i] - 1, max(0, v / step[i] | 0)); return (c(z, 2) * m[1] + c(y, 1)) * m[0] + c(x, 0) }
  sunAt(x, y, z) { const s = this.sun.to; return this.ray(x, y, z, s[0], s[1], s[2]) === SKY && this.hit.open > 0.02 ? 1 : 0 }
  // the colour that comes back along a ray, on top of C
  look(x, y, z, d, sky, C, k) {
    const met = this.ray(x, y, z, d[0], d[1], d[2]), { hit } = this
    if (met === SKY) { const o = hit.open * k; C[0] += sky[0] * o; C[1] += sky[1] * o; C[2] += sky[2] * o; return }
    if (met !== THING) { const i = this.texelAt(met) * 3, { B } = this; C[0] += B[i] * k; C[1] += B[i + 1] * k; C[2] += B[i + 2] * k; return }
    const { at, axis, sign } = hit, v = this.vox[at], { cell, step, A, sun } = this, px = hit.x + (axis === 0 ? sign * 0.05 : 0), py = hit.y + (axis === 1 ? sign * 0.05 : 0), pz = hit.z + (axis === 2 ? sign * 0.05 : 0)
    // the light that falls on that side of the thing: what the air before it knows, and the sun
    const i = this.airAt(px * cell + (axis === 0 ? sign * step[0] * 0.4 : 0), py * cell + (axis === 1 ? sign * step[1] * 0.4 : 0), pz * cell + (axis === 2 ? sign * step[2] * 0.4 : 0)) * 18 + (axis * 2 + (sign < 0 ? 1 : 0)) * 3; let r = A[i], g = A[i + 1], b = A[i + 2]
    if (sun) { const n = sun.to[axis] * sign; if (n > 0) { let s = this.sunny[at]; if (!s) s = this.sunny[at] = this.sunAt(px, py, pz) ? 1 : 2; if (s === 1) { r += sun.colour[0] * n; g += sun.colour[1] * n; b += sun.colour[2] * n } } }
    C[0] += RED[v >> 11] * r * k; C[1] += GREEN[v >> 5 & 63] * g * k; C[2] += RED[v & 31] * b * k
  }
  // the lamps, each asked directly: { at: [x, y, z] metres, rgb, size: how big it is, to, wide: it shines only that way, own: as far around it nothing is in its way }
  shine(px, py, pz, N, C) {
    const { cell } = this
    for (const l of this.lamps) {
      const dx = l.at[0] - px, dy = l.at[1] - py, dz = l.at[2] - pz, d2 = dx * dx + dy * dy + dz * dz, d = sqrt(d2) || 1e-6, n = (dx * N[0] + dy * N[1] + dz * N[2]) / d; if (n <= 0) continue; let k = n / (d2 + l.size * l.size); if (k * l.top < 0.0015) continue
      if (l.to) { const c = -(dx * l.to[0] + dy * l.to[1] + dz * l.to[2]) / d, e = (c - l.wide) / (1 - l.wide); if (e <= 0) continue; k *= min(1, e * 2.5) }
      const free = d - l.own; if (free > 0.05 && this.ray(px / cell, py / cell, pz / cell, dx / d, dy / d, dz / d, free / cell) === THING) continue
      C[0] += l.rgb[0] * k; C[1] += l.rgb[1] * k; C[2] += l.rgb[2] * k
    }
  }
  light(lamps) { this.lamps = lamps.map(l => ({ size: 0.12, own: 0.35, ...l, top: max(...l.rgb) })); return this }
  skyOf(set) { this.skies ??= new Map(); if (!this.skies.has(set)) this.skies.set(set, set.map(d => this.sees(d))); return this.skies.get(set) }
  // ---- one time round: the flat parts, then the air. few: only each so-manieth ray (while somebody still pushes a sofa about)
  flat(few = 1) {
    const { E, cell, texel, C, sun } = this, N = { [FLOOR]: [0, 1, 0], [BACK]: [0, 0, 1], [LEFT]: [1, 0, 0] }, k = texel / cell
    for (const r of this.regions) {
      const { side } = r, set = this.looks[side], sky = this.skyOf(set), n = N[side], share = 1 / ceil(set.length / few), place = (u, v) => { const x = (u + 0.5) * k, y = (v + 0.5) * k; return side === FLOOR ? [x, 0.02, y] : side === BACK ? [x, y, 0.02] : [0.02, y, x] }
      this.each(r, (i, u, v) => { const [X, Y, Z] = place(u, v); C[0] = C[1] = C[2] = 0; for (let q = 0; q < set.length; q += few) this.look(X, Y, Z, set[q], sky[q], C, share); this.shine(X * cell, Y * cell, Z * cell, n, C); E[i * 3] = C[0]; E[i * 3 + 1] = C[1]; E[i * 3 + 2] = C[2] })
      if (sun && !this.shone) { const l = max(0, sun.to[0] * n[0] + sun.to[1] * n[1] + sun.to[2] * n[2]); this.each(r, (i, u, v) => { this.sunE[i] = l > 0 ? l * this.sunAt(...place(u, v)) : 0 }) }
    }
    this.shone = true; this.smooth(); const { B, tint, sunE } = this, c = sun?.colour ?? [0, 0, 0]; for (let i = 0; i < sunE.length; i++) for (let q = 0; q < 3; q++) B[i * 3 + q] = tint[i * 3 + q] * (E[i * 3 + q] + (sun ? c[q] * sunE[i] : 0))
  }
  // the edges of the cells are no edges of light
  smooth() { const { E, w } = this; for (const { x, y, w: n, h: m } of this.regions) for (const [d, long, rows, up] of [[3, n, m, w * 3], [w * 3, m, n, 3]]) for (let j = 0; j < rows; j++) for (let q = 0; q < 3; q++) { let i = (y * w + x) * 3 + j * up + q, was = E[i]; for (let u = 0; u < long; u++, i += d) { const now = E[i], next = u < long - 1 ? E[i + d] : now; E[i] = was * 0.25 + now * 0.5 + next * 0.25; was = now } } }
  open(few = 1) {
    const { m, step, cell, round: set, share, A2, dist, n } = this, sky = this.skyOf(set), C = this.C, count = m[0] * m[1] * m[2], blind = this.blind ??= new Uint8Array(count), L = [m[0], m[0] * m[1]]
    for (let z = 0, i = 0; z < m[2]; z++) for (let y = 0; y < m[1]; y++) for (let x = 0; x < m[0]; x++, i++) {
      const px = (x + 0.5) * step[0], py = (y + 0.5) * step[1], pz = (z + 0.5) * step[2], X = px / cell, Y = py / cell, Z = pz / cell, o = i * 18; A2.fill(0, o, o + 18)
      // (a point inside a thing sees nothing: it asks its neighbours afterwards)
      if (blind[i] = dist[((Z | 0) * n[1] + min(n[1] - 1, Y | 0)) * n[0] + (X | 0)] ? 0 : 1) continue
      // (with fewer rays each one counts more)
      for (let q = 0; q < set.length; q += few) { const d = set[q]; C[0] = C[1] = C[2] = 0; this.look(X, Y, Z, d, sky[q], C, 1); for (let a = 0; a < 3; a++) { const c = d[a], s = a * 2 + (c < 0 ? 1 : 0), w = abs(c) * share[s] * few, p = o + s * 3; A2[p] += C[0] * w; A2[p + 1] += C[1] * w; A2[p + 2] += C[2] * w } }
      if (this.lamps.length) for (let s = 0; s < 6; s++) { C[0] = C[1] = C[2] = 0; this.shine(px, py, pz, SIDES[s], C); const p = o + s * 3; A2[p] += C[0]; A2[p + 1] += C[1]; A2[p + 2] += C[2] }
    }
    for (let turn = 0; turn < 3; turn++) {
      const seen = []; for (let z = 0, i = 0; z < m[2]; z++) for (let y = 0; y < m[1]; y++) for (let x = 0; x < m[0]; x++, i++) {
        if (!blind[i]) continue; const l = [x > 0 && i - 1, x < m[0] - 1 && i + 1, y > 0 && i - L[0], y < m[1] - 1 && i + L[0], z > 0 && i - L[1], z < m[2] - 1 && i + L[1]].filter(q => q !== false && !blind[q]); if (!l.length) continue
        for (let q = 0; q < 18; q++) A2[i * 18 + q] = l.reduce((s, p) => s + A2[p * 18 + q], 0) / l.length; seen.push(i)
      } for (const i of seen) blind[i] = 0
    }
    this.A2 = this.A; this.A = A2
  }
  go(times = 1, few = 1) { for (let i = 0; i < times; i++) { this.flat(few); this.open(few) } return this }
}
// ---- numbers for the graphics card: half floats (1 sign, 5 exponent, 10 bits), of square roots, as engine/light.js reads them
const F = new Float32Array(1), I = new Uint32Array(F.buffer)
export const toHalf = v => { F[0] = v; const x = I[0], e = (x >> 23 & 255) - 112; return e <= 0 ? 0 : e > 30 ? 0x7bff : e << 10 | x >> 13 & 0x3ff }
const ONE = 0x3c00
export function mapOf(t) { const out = new Uint16Array(t.w * t.h * 4); for (let i = 0; i < t.w * t.h; i++) { for (let q = 0; q < 3; q++) out[i * 4 + q] = toHalf(sqrt(max(0, t.E[i * 3 + q]))); out[i * 4 + 3] = ONE } return out }
// the grid as engine/light.js wants it: x, then y (six times, one for each direction), then z
export function airOf(t) { const [X, Y, Z] = t.m, out = new Uint16Array(X * Y * 6 * Z * 4), { A } = t; for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) for (let d = 0; d < 6; d++) { const a = ((z * Y + y) * X + x) * 18 + d * 3, b = ((z * Y * 6 + y + d * Y) * X + x) * 4; for (let q = 0; q < 3; q++) out[b + q] = toHalf(sqrt(max(0, A[a + q]))); out[b + 3] = ONE } return out }
