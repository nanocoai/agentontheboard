// SPDX-License-Identifier: Apache-2.0
// The workshop of the house: the page's engine/craft.js, and a few more tools for furniture (plates of any outline, walls, rows
// of books). mark(n, make): the corners made in there get the number n; the page treats them in a way of their own (MARKS in build.js).
import { TAU, clamp, craft, curve, hex, mix, mix3, smooth, unit, wave } from '../../public/engine/craft.js'
/** near(make): what is made in there is seen only from close by, pack.mjs leaves it out of the first picture. */
export const nearOf = S => make => { const from = S.pos.length / 3, r = make(); (S.nears ??= []).push([from, S.pos.length / 3]); return r }
export { TAU, clamp, curve, hex, mix, mix3, smooth, unit, wave }
const { sin, cos, PI, abs, max, ceil, round, hypot } = Math
export function bench(o) {
  const k = craft(o), { sheet, tube, P, at, vary, R, rnd, pick } = k
  const outline = (w, d, r, straight = 4, bend = 5) => { const o = [], c = [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 1], [-w / 2 + r, -d / 2 + r, 2], [w / 2 - r, -d / 2 + r, 3]]; c.forEach(([x, z, q], i) => { for (let j = 0; j <= bend; j++) { const t = (q + j / bend) * PI / 2; o.push([x + cos(t) * r, z + sin(t) * r, cos(t), sin(t)]) } const [x2, z2, q2] = c[(i + 1) % 4], a = o.at(-1), b = [x2 + cos(q2 * PI / 2) * r, z2 + sin(q2 * PI / 2) * r]; for (let j = 1; j < straight; j++) o.push([mix(a[0], b[0], j / straight), mix(a[1], b[1], j / straight), a[2], a[3]]) }); return o }
  const circle = (r, m = 32, r2 = r) => Array.from({ length: m }, (_, i) => { const t = i / m * TAU, l = hypot(cos(t) * r2, sin(t) * r); return [cos(t) * r, sin(t) * r2, cos(t) * r2 / l, sin(t) * r / l] })
  // its top at height 0, going down by `thick`
  const plate = (o, thick, p, { soft = 0.02, rings = 3, rows = 1, under = true, top = true, flute = null, dent = null } = {}) => {
    const q = 3, line = []; if (under) for (let i = 0; i < rings; i++) line.push([i / rings, 0, -thick]); for (let i = 0; i <= q; i++) { const a = i / q * PI / 2; line.push([1, sin(a), -thick + soft - cos(a) * soft]) } for (let i = 1; i < rows; i++) line.push([1, 1, mix(-thick + soft, -soft, i / rows)]); for (let i = 0; i <= q; i++) { const a = i / q * PI / 2; line.push([1, cos(a), -soft + sin(a) * soft]) } if (top) for (let i = rings - 1; i >= 0; i--) line.push([i / rings, 0, 0])
    sheet((u, v) => { const [t, e, y] = line[round(u * (line.length - 1))], j = round(v * o.length) % o.length, [x, z, a, b] = o[j], f = flute && t === 1 && y < -soft * 0.5 && y > -thick + soft * 0.5 ? flute(j / o.length) : 0, X = (x - a * soft) * t + a * (e * soft + f), Z = (z - b * soft) * t + b * (e * soft + f); return [X, y + (dent && y === 0 ? dent(X, Z) : 0), Z] }, line.length - 1, o.length, p, { wrapV: true, uv: q => abs(q[1]) < 1e-6 || q[1] < -thick + 1e-6 ? [q[2] * k.big, q[0] * k.big] : [q[1] * k.big + q[2] * 0.5 * k.big, (q[0] + q[2]) * k.big] })
  }
  const rod = (a, b, r, p, sides = 8) => tube([a, b], r, p, { sides }), cells = (l, c) => max(1, ceil(abs(l) / c - 1e-6))
  const flat = (x0, x1, z0, z1, y, face, p, c = 0.2, o = {}) => face > 0 ? sheet((u, v) => [mix(x0, x1, v), y, mix(z0, z1, u)], cells(z1 - z0, c), cells(x1 - x0, c), p, o) : sheet((u, v) => [mix(x0, x1, u), y, mix(z0, z1, v)], cells(x1 - x0, c), cells(z1 - z0, c), p, o)
  const wall = (x0, x1, y0, y1, z, p, c = 0.2, o = {}) => sheet((u, v) => [mix(x0, x1, u), mix(y0, y1, v), z], cells(x1 - x0, c), cells(y1 - y0, c), p, o) // looks to +z
  // books as a shelf shows them, and rows of them from x0 to x1, backs to -z, spines at z = 0
  const spines = ['#7d3a2e', '#2f4f60', '#b3803c', '#4d6b52', '#5d4664', '#a8604a', '#2b3f50', '#6f4d36', '#3d6d67', '#cbb48c', '#87414f', '#d3c8ae', '#4a4541', '#8c9a80', '#c9b8a0'], gold = P('plain', '#c79a55', { rough: 0.28, metal: 1 }), edge = P('plain', '#e6d9bd', { rough: 0.9 })
  const tome = (t, h, d, colour, lines) => { const c = P('linen', vary(colour, 0.14), { rough: 0.62, soft: 0.15, coat: 0.1, tile: 0.2 }), prof = [[0, -d], [0, -0.003], [t * 0.5, 0.006], [t, -0.003], [t, -d]]; sheet((u, v) => { const [x, z] = prof[round(v * 4)]; return [x, u * h, z] }, 2, 4, c, { back: true }); sheet((u, v) => [mix(0.002, t - 0.002, v), h - 0.004, mix(-d, 0, u)], 1, 1, edge); if (lines) for (const y of lines) sheet((u, v) => [t * v, (y + u * 0.018) * h, 0.0035 + 0.004 * sin(v * PI)], 1, 2, gold, { back: true }) }
  const tomes = (x0, x1, high, deep, colours = spines) => { let x = x0; while (true) { const t = R(0.022, 0.05), h = high * R(0.68, 0.97), d = deep * R(0.8, 1); if (x + t > x1) break; const lean = rnd() < 0.06 ? 0.15 : 0; at({ p: [x + lean * h * 0.9, 0, 0], rz: lean }, () => tome(t, h, d, pick(colours), rnd() < 0.5 ? pick([[0.12, 0.8], [0.2, 0.74], [0.86]]) : null)); x += t + 0.0015 + lean * h; if (rnd() < 0.04) x += R(0.04, 0.12) } }
  const marks = []; k.S.marks = marks; const mark = (n, make) => { const from = k.S.pos.length / 3, i = marks.push([from, from, n]) - 1 /* what is marked inside of it comes later, and wins */, r = make(); marks[i][1] = k.S.pos.length / 3; return r }
  return Object.assign(k, { level: 0, few: 1, least: 0, outline, circle, plate, rod, cells, flat, wall, tome, tomes, spines, mark, near: nearOf(k.S) })
}
