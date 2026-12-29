// SPDX-License-Identifier: Apache-2.0
// Sculpts the whale under the padel club from formulas and writes it as one smooth skin: node web/clubs/tools/padel-whale.mjs
//   assets/padel-whale.bin         for computers      16 bytes: how many corners, how many numbers in the list of triangles, in a second list, 0.
//   assets/padel-whale-small.bin   for phones         Then 8 bytes a corner (its place in a box of 16 x 16 x 16, how much it is a fin), 4 bytes
//                                                     (direction, how much it is a knob on the head), and the triangles (public/padel/deep.js)
// A phone draws a few of the same corners (padel-few.mjs), and of them few in the water's mirror: that is the second list.
// Shapes melt into each other (smooth union), then a net of points is pulled onto the surface.
import { writeFileSync } from 'node:fs'
import { named } from '../public/engine/few.js'
import { fewer, pieces, sorted, told } from './padel-few.mjs'
const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const spline = pts => x => { let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++; const [x1, y1] = pts[i], [x2, y2] = pts[i + 1], [x0, y0] = pts[i - 1] ?? [x1 - (x2 - x1), y1], [x3, y3] = pts[i + 2] ?? [x2 + (x2 - x1), y2], t = clamp((x - x1) / (x2 - x1)), m1 = (y2 - y0) / (x2 - x0) * (x2 - x1), m2 = (y3 - y1) / (x3 - x1) * (x2 - x1), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * y1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * y2 + (t3 - t2) * m2 }
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * h * k / 6 }
// along z: nose +5.4, end of the tail -5.3
const width = spline([[-5.4, 0.1], [-4.6, 0.17], [-3.4, 0.4], [-2, 0.86], [-0.4, 1.33], [1.2, 1.58], [2.6, 1.56], [3.8, 1.28], [4.7, 0.86], [5.2, 0.48], [5.45, 0.02]])
const up = spline([[-5.4, 0.12], [-4.6, 0.22], [-3.4, 0.46], [-2, 0.84], [-0.4, 1.14], [1.2, 1.2], [2.6, 1.0], [3.8, 0.7], [4.7, 0.42], [5.2, 0.24], [5.45, 0.02]])
const down = spline([[-5.4, 0.12], [-4.6, 0.24], [-3.4, 0.52], [-2, 1.0], [-0.4, 1.42], [1.2, 1.66], [2.6, 1.62], [3.8, 1.28], [4.7, 0.82], [5.2, 0.42], [5.45, 0.02]])
const line = spline([[-5.4, 0.34], [-3.4, 0.16], [-0.4, 0.0], [2.6, 0.0], [4.2, 0.1], [5.45, 0.16]])
const body = (x, y, z) => { const c = clamp(z, -5.38, 5.43), a = width(c), v = y - line(c), b = v > 0 ? up(c) : down(c), p = 2.15, n = (Math.abs(x / a) ** p + Math.abs(v / b) ** p) ** (1 / p), over = z - c, size = Math.min(a, mix(down(c), up(c), ss(-0.45, 0.45, v))) * 0.94; return (n - 1) * size + Math.abs(over) }
// a blade: a curved line, how deep and how thick it is along the way, which way it faces
const blade = (pts, chord, thick, face, N = 40) => { const at = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, u = 1 - t; return [0, 1, 2].map(k => u * u * pts[0][k] + 2 * u * t * pts[1][k] + t * t * pts[2][k]) }); return (x, y, z) => { let best = 1e9, bi = 0; for (let i = 0; i <= N; i++) { const p = at[i], d = (x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2; if (d < best) { best = d; bi = i } } let i = Math.min(N - 1, Math.max(0, bi - ((bi && ((x - at[bi][0]) * (at[bi][0] - at[bi - 1][0]) + (y - at[bi][1]) * (at[bi][1] - at[bi - 1][1]) + (z - at[bi][2]) * (at[bi][2] - at[bi - 1][2])) < 0) ? 1 : 0))); const a = at[i], b = at[i + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, f0 = ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l2, f = clamp(f0), t = (i + f) / N, q = [x - a[0] - d[0] * f, y - a[1] - d[1] * f, z - a[2] - d[2] * f], l = Math.sqrt(l2), T = d.map(v => v / l), F = face(t), k = F[0] * T[0] + F[1] * T[1] + F[2] * T[2], n0 = F.map((v, j) => v - T[j] * k), nl = Math.hypot(...n0), n = n0.map(v => v / nl), c = [T[1] * n[2] - T[2] * n[1], T[2] * n[0] - T[0] * n[2], T[0] * n[1] - T[1] * n[0]], h = q[0] * n[0] + q[1] * n[1] + q[2] * n[2], w = q[0] * c[0] + q[1] * c[1] + q[2] * c[2], e = q[0] * T[0] + q[1] * T[1] + q[2] * T[2], W = chord(t, w), H = thick(t); const m = Math.hypot(w / W, h / H, e / 0.14); return [(m - 1) * Math.min(H, W) * 0.9, t] } }
const bumps = [...Array(11).keys()].map(i => 0.12 + i * 0.075)
const flip = blade([[1.15, -0.62, 1.75], [2.7, -1.15, 1.35], [4.15, -1.3, -0.35]], (t, w) => { const c = mix(0.62, 0.17, t ** 1.5) * (1 - ss(0.9, 1.03, t) * 0.5); return w > 0 ? c : c * (1 + bumps.reduce((s, b) => s + 0.13 * Math.exp(-(((t - b) / 0.02) ** 2)), 0)) }, t => mix(0.2, 0.06, t), () => [0.1, 1, 0.12])
// the tail: front edge, back edge with its notch and small irregular teeth, a wing's cross-section, tips that turn up
const WIDE = 2.74, lead = spline([[-0.3, -4.62], [0, -4.62], [0.45, -4.9], [1.1, -5.2], [1.9, -5.72], [2.45, -6.3], [2.74, -6.86], [3, -7.2]]), trail = spline([[-0.15, -5.9], [0, -5.7], [0.15, -5.9], [0.5, -6.22], [1.1, -6.3], [1.75, -6.4], [2.35, -6.7], [2.74, -6.94], [3, -7.3]])
const fluke = (x, y, z) => {
  const c = Math.min(x, WIDE), a = c / WIDE, z1 = lead(c), z2 = trail(c) + (0.02 * Math.sin(c * 15.7) + 0.013 * Math.sin(c * 37 + 1)) * ss(0.1, 0.4, c) * (1 - a * 0.6), v = Math.abs(y - (0.33 + 0.05 * a + 0.2 * a * a * a)), u = (z1 - z) / (z1 - z2), T = mix(0.15, 0.03, a ** 0.75), over = Math.max(z - z1, z2 - z, 0) * 0.82, out = Math.hypot(over, x - c)
  const k = clamp(u), h = 0.016 + T * Math.sqrt(Math.max(0, 4 * k * (1 - k))) ** 1.1 * (1.12 - 0.45 * k); return [out > 0 ? Math.hypot(out, Math.max(0, v - 0.016)) - (v > 0.016 ? 0 : 0.016 - v) * 0 - 0.012 : v - h, a]
}
const dorsal = blade([[0, 0.85, -1.6], [0, 1.3, -1.9], [0, 1.5, -2.35]], (t, w) => mix(0.5, 0.12, t), t => mix(0.15, 0.05, t), () => [1, 0, 0])
const knobs = []; for (const s of [1, -1]) { for (let i = 0; i < 6; i++) knobs.push([s * (0.5 + 0.1 * Math.sin(i * 2.1)), 0, 4.75 - i * 0.42]); for (let i = 0; i < 5; i++) knobs.push([s * 0.98, 0, 4.1 - i * 0.44]) } for (let i = 0; i < 7; i++) knobs.push([0, 0, 5.0 - i * 0.4]); for (const k of knobs) k[1] = line(k[2]) + up(k[2]) * Math.sqrt(Math.max(0, 1 - Math.abs(k[0] / width(k[2])) ** 2.15))
const jaws = []; for (const s of [1, -1]) for (let i = 0; i < 8; i++) jaws.push([s, 4.9 - i * 0.33])
export const mouth = z => mix(0.02, -0.42, ss(5.3, 2.9, z)) + 0.2 * ss(2.9, 2.35, z)
const mouthAt = (x, y, z) => ss(2.15, 2.5, z) * Math.exp(-(((y - mouth(z)) / 0.05) ** 2))
const eye = [1.5, 0.02, 2.05]
function whole(x0, y, z) {
  const x = Math.abs(x0); let d = body(x, y, z), fin = 0
  if (z > 1.9) d += 0.065 * mouthAt(x, y, z)
  for (const [a, b, c] of knobs) { const e = (x0 - a) ** 2 + (y - b) ** 2 + (z - c) ** 2; if (e < 0.06) d -= 0.045 * Math.exp(-e / 0.0062) }
  { const e = (x - eye[0]) ** 2 + (y - eye[1]) ** 2 + (z - eye[2]) ** 2; if (e < 0.4) d -= 0.1 * Math.exp(-e / 0.05) }
  if (x > 0.5 && z < 3.2 && z > -1.6) { const [f, t] = flip(x, y, z); fin = ss(0.25, -0.05, f) * ss(0.02, 0.35, t); d = smin(d, f, 0.75) }
  if (z < -3.4) { const [f, t] = fluke(x, y, z); fin = Math.max(fin, ss(0.25, -0.05, f) * ss(0.05, 0.4, t)); d = smin(d, f, 0.5) }
  if (z < -0.6 && z > -3.2 && y > 0.3) { const [f] = dorsal(x, y, z); d = smin(d, f, 0.55) }
  return [d, fin]
}
// ---- surface nets
function net(cell) {
  const line2 = (a, b, size) => { const out = [a]; while (out.at(-1) < b) out.push(out.at(-1) + size((out.at(-1)))); return out }, q = cell / 0.062, X = line2(0, 4.6, x => q * (x < 2.95 ? 0.044 : 0.066)), xs = [...X.slice(1).map(v => -v).reverse(), ...X], ys = line2(-2.0, 1.95, y => q * (y > 0.02 && y < 0.72 ? 0.032 : 0.06)), zs = line2(-7.3, 5.8, z => q * (z < -4.4 ? 0.036 : 0.062)), G = [xs, ys, zs], n = G.map(l => l.length), [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz), at = (i, j, k) => (k * ny + j) * nx + i
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[at(i, j, k)] = whole(xs[i], ys[j], zs[k])[0]
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = []
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let s = [0, 0, 0], c = 0; const v = [0, 1, 2, 3, 4, 5, 6, 7].map(b => F[at(i + (b & 1), j + (b >> 1 & 1), k + (b >> 2 & 1))]); let mask = 0; v.forEach((q, b) => { if (q < 0) mask |= 1 << b }); if (!mask || mask === 255) continue
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); s[0] += mix(a & 1, b & 1, t); s[1] += mix(a >> 1 & 1, b >> 1 & 1, t); s[2] += mix(a >> 2 & 1, b >> 2 & 1, t); c++ }
    id[at(i, j, k)] = pos.length; pos.push([mix(xs[i], xs[i + 1], s[0] / c), mix(ys[j], ys[j + 1], s[1] / c), mix(zs[k], zs[k + 1], s[2] / c)])
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d) }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const a = F[at(i, j, k)] < 0, X = F[at(i + 1, j, k)] < 0, Y = F[at(i, j + 1, k)] < 0, Z = F[at(i, j, k + 1)] < 0; if (a !== X) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !a); if (a !== Y) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !a); if (a !== Z) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !a) }
  // onto the surface, a few times; then the way out is the slope of the shape
  const e = 0.012, grad = p => [0, 1, 2].map(k => { const a = p.slice(), b = p.slice(); a[k] += e; b[k] -= e; return whole(...a)[0] - whole(...b)[0] })
  const nor = [], fin = []; for (const p of pos) { for (let r = 0; r < 4; r++) { const g = grad(p), l2 = g[0] ** 2 + g[1] ** 2 + g[2] ** 2 || 1, d = whole(...p)[0], s = clamp(d * 2 * e / l2, -cell * 0.4, cell * 0.4); for (let k = 0; k < 3; k++) p[k] -= g[k] * s * 0.8 } const g = grad(p), l = Math.hypot(...g) || 1; nor.push(g.map(v => v / l)); fin.push(whole(...p)[1]) }
  return { pos, nor, fin, idx }
}
const write = (name, P, Q, lists) => writeFileSync(new URL(`../public/assets/${name}.bin`, import.meta.url), Buffer.concat([Uint32Array.of(P.length / 4, lists[0].length, lists[1]?.length ?? 0, 0), P, Q, ...lists].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength))))
const { pos, nor, fin, idx } = net(0.062), n = pos.length, P = new Uint16Array(n * 4), Q = new Int8Array(n * 4), all = Uint32Array.from(idx)
pos.forEach((p, i) => { P.set([(p[0] + 8) / 16 * 65535, (p[1] + 8) / 16 * 65535, (p[2] + 8) / 16 * 65535, fin[i] * 65535].map(Math.round), i * 4); Q.set([...nor[i].map(v => Math.round(v * 127)), Math.round(clamp(knobs.reduce((s, k) => s + Math.exp(-((pos[i][0] - k[0]) ** 2 + (pos[i][1] - k[1]) ** 2 + (pos[i][2] - k[2]) ** 2) / 0.011), 0)) * 127)], i * 4) }); write('padel-whale', P, Q, [all])
{
  // (its box is nine times as large in the club: a corner may move by two centimetres, and by eight in the mirror)
  const own = pieces(pos.flat(), all), show = i => [nor[i], [P[i * 4 + 3] / 65535, Q[i * 4 + 3] / 127], []], eye = fewer(all, own, () => 0.0022, show), soft = fewer(eye, own, () => 0.009, show, 2), left = named(n, [eye, soft]), to = new Uint32Array(n); left.forEach((v, i) => { to[v] = i })
  const pick = a => { const b = new a.constructor(left.length * 4); left.forEach((v, i) => b.set(a.subarray(v * 4, v * 4 + 4), i * 4)); return b }; write('padel-whale-small', pick(P), pick(Q), [eye, soft].map(l => sorted(l).map(v => to[v]))); told('whale', all, eye, soft)
}
