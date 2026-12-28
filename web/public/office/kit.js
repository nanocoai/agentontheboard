// kit.js: the workshop of the tower. The same way of working as engine/craft.js (numbers in, numbers out, no browser), with
// what a tower needs on top: four levels of detail made by the very same code (few: how many of the steps are left, least:
// how small a thing may be), cloth that takes the colour of the room it stands in (dye), and pieces that follow a circle.
// Everything of a room is made in the frame of the room: its middle is [0, 0, 0] on the floor, +z looks to the open middle of
// the tower, -z to the glass and the evening, x goes along the walk. The axis of the tower stands at z = MID.
import { TAU, add, clamp, cross, curve, dot, hex, mix, mix3, smooth, unit, wave } from '../engine/craft.js'
import { CEIL, EDGE, MID, SEG, WALK } from './plan.js'
export { TAU, add, clamp, cross, curve, dot, hex, mix, mix3, smooth, unit, wave }
const { sin, cos, PI, sqrt, abs, min, max, pow, hypot, floor, ceil, round, atan2 } = Math
export const KIND = { plain: 0, oak: 1, planks: 2, marble: 3, terrazzo: 4, plaster: 5, linen: 6, wool: 7, leather: 8, leds: 9, tiles: 10, moss: 11, felt: 12, glow: 15 }
const TILE = { oak: 0.9, planks: 1, marble: 1.7, terrazzo: 0.7, plaster: 1.4, linen: 0.3, wool: 0.42, leather: 0.3, leds: 1, tiles: 0.6, moss: 0.5, felt: 0.35 }
export const LEVELS = [{ few: 1, least: 0 }, { few: 0.46, least: 0.085 }, { few: 0.2, least: 0.34 }, { few: 0.1, least: 1.15 }, { few: 0.7, least: 0.03 }] // the last one: what stands near, on a phone
// dry: nothing is made, one only learns where things would stand (the very same dice, so the very same places)
export function bench({ level = 0, seed = 1, cut = 0.24, few = LEVELS[level].few, least = LEVELS[level].least, dry = false } = {}) {
  let s = seed * 7919 + 20261227 | 0
  const rnd = () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }, R = (a, b) => a + (b - a) * rnd(), pick = a => a[floor(rnd() * a.length)]
  const S = { pos: [], nrm: [], col: [], uv: [], surf: [], idx: [] }, { pos, nrm, col, uv: UV, surf, idx } = S, thin = (x, low) => few === 1 || x <= low ? x : max(low, round(x * few))
  let M = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], big = 1
  const put = p => [M[0] * p[0] + M[3] * p[1] + M[6] * p[2] + M[9], M[1] * p[0] + M[4] * p[1] + M[7] * p[2] + M[10], M[2] * p[0] + M[5] * p[1] + M[8] * p[2] + M[11]]
  const at = ({ p = [0, 0, 0], ry = 0, rx = 0, rz = 0, s = 1 }, make) => {
    const was = M, wasBig = big, [a, b, c, d, e, f] = [cos(ry), sin(ry), cos(rx), sin(rx), cos(rz), sin(rz)], L = [a * e + b * d * f, c * f, -b * e + a * d * f, -a * f + b * d * e, c * e, b * f + a * d * e, b * c, -d, a * c], o = put(p), Q = []
    for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) Q[k * 3 + i] = (M[i] * L[k * 3] + M[3 + i] * L[k * 3 + 1] + M[6 + i] * L[k * 3 + 2]) * s
    M = [...Q, ...o]; big *= s; try { return make?.() ?? o } finally { M = was; big = wasBig }
  }
  // P('oak', '#c98d4b', { rough, metal, coat, soft, tile, dye }). dye 1: takes the first colour of the room, 2: the second (then the paint is only how light it is)
  const P = (kind, rgb = '#ffffff', o = {}) => ({ kind: KIND[kind] ?? 0, rgb: typeof rgb === 'function' ? rgb : hex(rgb), rough: 0.55, metal: 0, coat: 0, soft: 0, dye: 0, tile: TILE[kind] ?? 1, ...o })
  const vary = (c, k = 0.1) => { const v = 1 + R(-k, k); return hex(c).map(x => min(0.95, x * v * (1 + R(-k, k) * 0.25))) }
  const corner = (p, N, c, q, a, b) => { const x = N[0], y = N[1], z = N[2], X = M[0] * x + M[3] * y + M[6] * z, Y = M[1] * x + M[4] * y + M[7] * z, Z = M[2] * x + M[5] * y + M[8] * z, l = hypot(X, Y, Z) || 1; pos.push(M[0] * p[0] + M[3] * p[1] + M[6] * p[2] + M[9], M[1] * p[0] + M[4] * p[1] + M[7] * p[2] + M[10], M[2] * p[0] + M[5] * p[1] + M[8] * p[2] + M[11]); nrm.push(X / l, Y / l, Z / l); col.push(c[0], c[1], c[2], q.rough); UV.push(a / q.tile, b / q.tile); surf.push((q.kind + q.dye * 16) / 63, q.metal, q.coat, q.soft) }
  // place(u, v) for a grid of a x b steps. Its face looks along du x dv. The grain runs along u.
  const sheet = (place, a, b, paint, { wrapU = false, wrapV = false, uv = null, back = false, keep = false } = {}) => {
    const off = uv ? null : [rnd() * 3, rnd() * 3]; if (dry) return; a = thin(a, wrapU ? 3 : 1); b = thin(b, wrapV ? 3 : 1)
    const base = pos.length / 3, w = b + 1, G = new Float64Array((a + 1) * w * 3); for (let i = 0, o = 0; i <= a; i++) for (let j = 0; j <= b; j++, o += 3) { const p = place(i / a, j / b); G[o] = p[0]; G[o + 1] = p[1]; G[o + 2] = p[2] }
    const D = (i, j, k, l) => { const x = (i * w + j) * 3, y = (k * w + l) * 3; return hypot(G[x] - G[y], G[x + 1] - G[y + 1], G[x + 2] - G[y + 2]) }
    const U = [0], V = [0]; if (!uv || least) { for (let i = 1; i <= a; i++) { let l = 0; for (let j = 0; j <= b; j++) l += D(i, j, i - 1, j); U.push(U[i - 1] + l / w * big) } for (let j = 1; j <= b; j++) { let l = 0; for (let i = 0; i <= a; i++) l = max(l, D(i, j, i, j - 1)); V.push(V[j - 1] + l * big) } if (least && !keep && sqrt(U[a] * V[b]) < least) return }
    const d = (i, j, k, l) => { i = wrapU ? (i + a) % a : clamp(i, 0, a); k = wrapU ? (k + a) % a : clamp(k, 0, a); j = wrapV ? (j + b) % b : clamp(j, 0, b); l = wrapV ? (l + b) % b : clamp(l, 0, b); const x = (i * w + j) * 3, y = (k * w + l) * 3; return [G[x] - G[y], G[x + 1] - G[y + 1], G[x + 2] - G[y + 2]] }, fn = typeof paint.rgb === 'function'
    for (let i = 0, o = 0; i <= a; i++) for (let j = 0; j <= b; j++, o += 3) {
      const du = d(i + 1, j, i - 1, j); let dv = d(i, j + 1, i, j - 1); if (hypot(dv[0], dv[1], dv[2]) < 1e-7) { const k = i < a / 2 ? 1 : -1; dv = d(i + k, j + 1, i + k, j - 1) }
      let N = unit(cross(du, dv)); if (back) N = [-N[0], -N[1], -N[2]]; const p = [G[o], G[o + 1], G[o + 2]], t = uv ? uv(p, i / a, j / b) : [V[j] + off[0], U[i] + off[1]]; corner(p, N, fn ? paint.rgb(p, N, i / a, j / b) : paint.rgb, paint, t[0], t[1])
    }
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const p = base + i * w + j, q = p + w; if (back) idx.push(p, p + 1, q, p + 1, q + 1, q); else idx.push(p, q, p + 1, p + 1, q, q + 1) }
  }
  // a board with round edges, its middle here. The grain runs along its longest side.
  const board = (w, h, d, paint, { soft = 0.01, hide = '', keep = false } = {}) => {
    const off0 = rnd() * 3, off1 = rnd() * 3; if (dry) return; if (least && !keep && sqrt(2 * (w * h + h * d + w * d)) * big < least * 1.5) return
    const half = [w / 2, h / 2, d / 2], b = few < 1 ? 0 : min(soft, ...half.map(v => v * 0.98)), cuts = half.map(a => { const k = clamp(ceil((a - b) * 2 * big / cut * few), 1, 60), l = b ? [-a] : []; for (let i = 0; i <= k; i++) l.push(-a + b + (a - b) * 2 * i / k); if (b) l.push(a); return l }), long = w >= h && w >= d ? 0 : h >= d ? 1 : 2, fn = typeof paint.rgb === 'function'
    for (let k = 0; k < 3; k++) for (const q of [1, -1]) {
      if (hide && hide.includes((q > 0 ? '+' : '-') + 'xyz'[k])) continue
      const u = (k + 1) % 3, v = (k + 2) % 3, A = cuts[u], B = cuts[v], base = pos.length / 3
      for (const y of B) for (const x of A) { const p = [0, 0, 0]; p[k] = q * half[k]; p[u] = x; p[v] = y; let N, c = p; if (b) { const I = p.map((t, i) => clamp(t, -half[i] + b, half[i] - b)), D = p.map((t, i) => t - I[i]), l = hypot(...D) || 1; N = D.map(t => t / l); c = I.map((t, i) => t + N[i] * b) } else { N = [0, 0, 0]; N[k] = q } const g = k === long ? p[u] : p[long], e = k === long ? p[v] : p[[0, 1, 2].find(i => i !== long && i !== k)]; corner(c, N, fn ? paint.rgb(c, N, 0, 0) : paint.rgb, paint, ...(paint.turn ? [g * big + off0, e * big + off1] : [e * big + k * 0.37 + off0, g * big + off1])) }
      for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < A.length - 1; i++) { const a = base + j * A.length + i, c = a + A.length; if (q > 0) idx.push(a, a + 1, c, a + 1, c + 1, c); else idx.push(a, c, a + 1, a + 1, c, c + 1) }
    }
  }
  const turned = (line, paint, { sides = 24, per = 4, flute = null, back = false, keep = false } = {}) => { const C = curve(line, per); sheet((u, v) => { const [r, y] = C[round(u * (C.length - 1))], a = v * TAU, q = r * (flute ? flute(a, y) : 1); return [cos(a) * q, y, sin(a) * q] }, C.length - 1, sides, paint, { wrapV: true, back, keep }) }
  const frames = pts => { const k = pts.length - 1, F = pts.map((_, i) => { const A = unit(add(pts[min(k, i + 1)], pts[max(0, i - 1)], -1)), X = unit(cross(abs(A[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0], A)); return [X, A, cross(X, A)] }); for (let i = 1; i <= k; i++) { const X = unit(add(F[i - 1][0], F[i][1], -dot(F[i - 1][0], F[i][1]))); F[i] = [X, F[i][1], cross(X, F[i][1])] } return F }
  const tube = (pts, r, paint, { sides = 8, smoothBy = 0, keep = false } = {}) => { if (smoothBy) pts = curve(pts, smoothBy); const F = frames(pts), k = pts.length - 1; sheet((u, v) => { const i = round(u * k), a = v * TAU, q = typeof r === 'number' ? r : r(u, a), [X, , Z] = F[i]; return add(add(pts[i], X, cos(a) * q), Z, sin(a) * q) }, k, sides, paint, { wrapV: true, keep }) }
  const ball = (r, paint, { sides = 18, rows = 12, shape = null, keep = false } = {}) => { const q = Array.isArray(r) ? r : [r, r, r]; sheet((u, v) => { const t = (1 - u) * PI, a = v * TAU, p = [sin(t) * cos(a), cos(t), sin(t) * sin(a)], k = shape ? shape(p) : 1; return [p[0] * q[0] * k, p[1] * q[1] * k, p[2] * q[2] * k] }, rows, sides, paint, { wrapV: true, keep }) }
  const cushion = (w, h, d, paint, { round: e = 4, cuts: k = 10, seam = null, dent = 0 } = {}) => { const f = q => (u, v) => { const x = u * 2 - 1, z = v * 2 - 1, X = x * (1 - 0.07 * z * z), Z = z * (1 - 0.07 * x * x), y = pow(max(0, (1 - pow(abs(x), e)) * (1 - pow(abs(z), e))), 0.42); return [X * w / 2, q * y * h / 2 * (1 + 0.05 * wave(x * 2 + w * 9, z * 2)) - (q > 0 ? dent * (1 - x * x) * (1 - z * z) * h : 0), Z * d / 2] }; sheet(f(1), k, k, paint, { back: true }); sheet(f(-1), k, k, paint); if (seam) { const l = []; for (let i = 0; i <= 32; i++) { const a = i / 32 * TAU, m = max(abs(cos(a)), abs(sin(a))), x = cos(a) / m, z = sin(a) / m; l.push([x * (1 - 0.07 * z * z) * w / 2, 0, z * (1 - 0.07 * x * x) * d / 2]) } tube(l, 0.006, seam, { sides: 5 }) } }
  // ---- plates with any outline: outline(w, d, r) gives round corners, circle(r) a round one
  const outline = (w, d, r, straight = 4, bend = 5) => { const o = [], c = [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 1], [-w / 2 + r, -d / 2 + r, 2], [w / 2 - r, -d / 2 + r, 3]]; c.forEach(([x, z, q], i) => { for (let j = 0; j <= bend; j++) { const t = (q + j / bend) * PI / 2; o.push([x + cos(t) * r, z + sin(t) * r, cos(t), sin(t)]) } const [x2, z2, q2] = c[(i + 1) % 4], a = o.at(-1), b = [x2 + cos(q2 * PI / 2) * r, z2 + sin(q2 * PI / 2) * r]; for (let j = 1; j < straight; j++) o.push([mix(a[0], b[0], j / straight), mix(a[1], b[1], j / straight), a[2], a[3]]) }); return o }
  const circle = (r, m = 32, r2 = r) => Array.from({ length: m }, (_, i) => { const t = i / m * TAU, l = hypot(cos(t) * r2, sin(t) * r); return [cos(t) * r, sin(t) * r2, cos(t) * r2 / l, sin(t) * r / l] })
  // its top at height 0, going down by `thick`
  const plate = (o, thick, p, { soft = 0.02, rings = 3, rows = 1, under = true, top = true, flute = null, dent = null } = {}) => {
    const q = 3, line = []; if (under) for (let i = 0; i < rings; i++) line.push([i / rings, 0, -thick]); for (let i = 0; i <= q; i++) { const a = i / q * PI / 2; line.push([1, sin(a), -thick + soft - cos(a) * soft]) } for (let i = 1; i < rows; i++) line.push([1, 1, mix(-thick + soft, -soft, i / rows)]); for (let i = 0; i <= q; i++) { const a = i / q * PI / 2; line.push([1, cos(a), -soft + sin(a) * soft]) } if (top) for (let i = rings - 1; i >= 0; i--) line.push([i / rings, 0, 0])
    sheet((u, v) => { const [t, e, y] = line[round(u * (line.length - 1))], j = round(v * o.length) % o.length, [x, z, a, b] = o[j], f = flute && t === 1 && y < -soft * 0.5 && y > -thick + soft * 0.5 ? flute(j / o.length) : 0, X = (x - a * soft) * t + a * (e * soft + f), Z = (z - b * soft) * t + b * (e * soft + f); return [X, y + (dent && y === 0 ? dent(X, Z) : 0), Z] }, line.length - 1, o.length, p, { wrapV: true, uv: q => abs(q[1]) < 1e-6 || q[1] < -thick + 1e-6 ? [q[2] * big, q[0] * big] : [q[1] * big + q[2] * 0.5 * big, (q[0] + q[2]) * big] })
  }
  const rod = (a, b, r, p, sides = 8) => tube([a, b], r, p, { sides })
  const cells = (l, c) => max(1, ceil(abs(l) / c - 1e-6))
  const flat = (x0, x1, z0, z1, y, face, p, c = 0.2, o = {}) => face > 0 ? sheet((u, v) => [mix(x0, x1, v), y, mix(z0, z1, u)], cells(z1 - z0, c), cells(x1 - x0, c), p, o) : sheet((u, v) => [mix(x0, x1, u), y, mix(z0, z1, v)], cells(x1 - x0, c), cells(z1 - z0, c), p, o)
  const wall = (x0, x1, y0, y1, z, p, c = 0.2, o = {}) => sheet((u, v) => [mix(x0, x1, u), mix(y0, y1, v), z], cells(x1 - x0, c), cells(y1 - y0, c), p, o) // looks to +z
  // ---- pieces on circles around the axis of the tower
  const ring = (r, a, y = 0) => [r * sin(a), y, MID - r * cos(a)]
  const sector = (r0, r1, a0, a1, y, p, { c = 0.2, down = false, uv = null } = {}) => sheet((u, v) => ring(mix(r0, r1, v), mix(a0, a1, u), y), cells((a1 - a0) * r1, c), cells(r1 - r0, c), p, { back: down, uv })
  const drum = (r, a0, a1, y0, y1, p, { c = 0.2, out = false } = {}) => sheet((u, v) => ring(r, mix(a0, a1, u), mix(y0, y1, v)), cells((a1 - a0) * r, c), cells(y1 - y0, c), p, { back: out })
  // a beam on a circle: section r0..r1 by y0..y1 with soft edges, closed at both ends
  const beam = (r0, r1, y0, y1, a0, a1, p, { soft = 0.01, c = 0.24, ends = true, open = '' } = {}) => {
    const q = 2, e = min(soft, (r1 - r0) * 0.49, (y1 - y0) * 0.49), prof = []; for (const [r, y, w] of [[r0 + e, y0 + e, 2], [r0 + e, y1 - e, 1], [r1 - e, y1 - e, 0], [r1 - e, y0 + e, 3]]) for (let i = 0; i <= q; i++) { const t = (w + 1 - i / q) * PI / 2; prof.push([r + cos(t) * e, y + sin(t) * e]) } prof.push(prof[0])
    // the straight parts between the corners get a corner of their own so that they stay flat
    sheet((u, v) => { const [r, y] = prof[round(v * (prof.length - 1))]; return ring(r, mix(a0, a1, u), y) }, cells((a1 - a0) * r1, c), prof.length - 1, few < 1 ? { ...p } : p, { wrapV: false })
    if (ends) for (const [a, back] of [[a0, false], [a1, true]]) sheet((u, v) => ring(mix(r0 + e * 0.3, r1 - e * 0.3, u), a, mix(y0 + e * 0.3, y1 - e * 0.3, v)), 1, 1, p, { back: !back })
  }
  // the frame on a side wall of a room that is `half` wide (angle): q -1 left, 1 right; r: how far out; +z looks into the room
  const T = 0.07, bySide = (q, half, r, y, make) => { const n = q > 0 ? [-cos(half), -sin(half)] : [cos(half), -sin(half)], p = ring(r, q * half); return at({ p: [p[0] + n[0] * T, y, p[2] + n[1] * T], ry: atan2(n[0], n[1]) }, make) }
  // books: a cheap one (what a shelf shows of it) and rows of them
  const spines = ['#7d2f28', '#2b4d63', '#b5792c', '#3e6349', '#5b3d6b', '#a5563f', '#22384d', '#6b4630', '#2f6b66', '#cbb084', '#8a2f45', '#d0c3a5', '#44403c'], gold = P('plain', '#c79a55', { rough: 0.28, metal: 1 }), paperEdge = P('plain', '#e6d9bd', { rough: 0.9 })
  const tome = (t, h, d, colour, lines) => { const c = P('linen', vary(colour, 0.16), { rough: 0.6, soft: 0.15, coat: 0.12, tile: 0.2 }), prof = [[0, -d], [0, -0.003], [t * 0.5, 0.006], [t, -0.003], [t, -d]]; sheet((u, v) => { const [x, z] = prof[round(v * 4)]; return [x, u * h, z] }, 1, 4, c, { back: true }); sheet((u, v) => [mix(0.002, t - 0.002, v), h - 0.004, mix(-d, 0, u)], 1, 1, paperEdge); if (lines && !least) for (const y of lines) sheet((u, v) => [t * v, (y + u * 0.018) * h, 0.0035 + 0.004 * sin(v * PI)], 1, 2, gold, { back: true }) }
  const tomes = (x0, x1, high, deep, colours = spines) => { if (few < 0.5) { for (let x = x0; x < x1; x += 0.34) { const h = high * R(0.72, 0.92), w = min(0.34, x1 - x), d = deep * 0.9, base = vary(pick(colours), 0.1); wallBlock(x, x + w, h, d, P('plain', base, { rough: 0.7 })) } return } let x = x0; while (true) { const t = R(0.024, 0.056), h = high * R(0.68, 0.97), d = deep * R(0.8, 1); if (x + t > x1) break; const lean = rnd() < 0.05 ? 0.16 : 0; at({ p: [x + lean * h * 0.9, 0, 0], rz: lean }, () => tome(t, h, d, pick(colours), rnd() < 0.6 ? pick([[0.12, 0.8], [0.2, 0.74], [0.86]]) : null)); x += t + 0.0015 + lean * h; if (rnd() < 0.04) x += R(0.05, 0.16) } }
  const wallBlock = (x0, x1, h, d, p) => { sheet((u, v) => [mix(x0, x1, u), v * h, 0], 1, 1, p, { keep: few > 0.15 }); sheet((u, v) => [mix(x0, x1, v), h, mix(-d, 0, u)], 1, 1, p) }
  return { level: level === 4 ? 1 : level, few, least, S, rnd, R, pick, n: x => x, P, vary, at, put, sheet, board, turned, tube, ball, cushion, outline, circle, plate, rod, cells, flat, wall, ring, sector, drum, beam, bySide, tomes, tome, spines, curve, T, get big() { return big } }
}
// Plants with fewer leaves: every step-th leaf, larger, and each of them only a few triangles.
export function thinner(S, step, grow) {
  const o = { pos: [], nrm: [], col: [], uv: [], grow: [], more: [], idx: [], two: true }, { idx } = S; let i = 0, k = 0
  while (i < idx.length) {
    const p = idx[i], w = idx[i + 2] - p; let top = 0, j = i; for (; j < idx.length; j += 3) { const a = idx[j], b = idx[j + 1], c = idx[j + 2]; if (j > i && min(a, b, c) > top) break; top = max(top, a, b, c) }
    const rows = (top - p + 1) / w - 1, leaf = S.more[p * 4] >= 0.3; i = j; k++; if (leaf ? k % step : rows * (w - 1) < 12 || k % 2) { continue }
    const base = o.pos.length / 3, us = leaf ? [0, round(rows * 0.45), rows] : rows > 3 ? [0, round(rows / 2), rows] : [0, rows], vs = leaf ? [0, w - 1] : w > 4 ? [0, round((w - 1) / 3), round((w - 1) * 2 / 3), w - 1] : [0, w - 1], f = [S.grow[p * 4], S.grow[p * 4 + 1], S.grow[p * 4 + 2]], g = leaf ? grow : 1
    for (const u of us) for (const v of vs) { const q = p + u * w + v; for (let a = 0; a < 3; a++) { o.pos.push(f[a] + (S.pos[q * 3 + a] - f[a]) * g); o.nrm.push(S.nrm[q * 3 + a]) } for (let a = 0; a < 4; a++) { o.col.push(S.col[q * 4 + a]); o.grow.push(S.grow[q * 4 + a]); o.more.push(S.more[q * 4 + a]) } o.uv.push(S.uv[q * 2], S.uv[q * 2 + 1]) }
    const W = vs.length; for (let a = 0; a < us.length - 1; a++) for (let b = 0; b < W - 1; b++) { const q = base + a * W + b, r = q + W; o.idx.push(q, q + 1, r, q + 1, r + 1, r) }
  }
  return o
}
export { CEIL, EDGE, MID, SEG, WALK }
