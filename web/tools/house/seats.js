// SPDX-License-Identifier: Apache-2.0
// What one sits on. These stand nearest to the eye of whoever walks through a room, so they are made the way an upholsterer
// makes them: a frame, a shell with sewn channels, cushions with a crown that somebody has sat on, a cord sewn along every
// edge, legs of wood. few (kit.js) says how fine: the seams go last.
import { TAU, clamp, curve, mix, smooth, unit, wave } from './kit.js'
const { sin, cos, PI, abs, max, min, pow, hypot, round, exp, sign } = Math
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
// how many steps at each level of detail, exactly
const steps = (k, ...n) => n[min(k.level, n.length - 1)] / k.few
// a sheet that looks away from the point `from` (or from what from(p) says)
export function skin(k, place, a, b, paint, from = [0, 0, 0], o = {}) {
  let s = 0; for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) { const u = 0.08 + i * 0.18, v = 0.05 + j * 0.13, p = place(u, v), q = place(u + 0.07, v), r = place(u, v + 0.07), n = cross(q.map((x, t) => x - p[t]), r.map((x, t) => x - p[t])), l = hypot(...n) || 1, c = typeof from === 'function' ? from(p) : from; s += n.reduce((t, x, m) => t + x / l * (p[m] - c[m]), 0) }
  k.sheet(place, a, b, paint, { ...o, back: s < 0 })
}
// a round corner that is nearly a square one: e 2 is a circle, 4 almost a box
export const box = (a, e = 3.2) => { const c = cos(a), s = sin(a), q = 2 / e; return [sign(c) * pow(abs(c), q), sign(s) * pow(abs(s), q)] }
// a line of points in even steps: at(t) gives [point, direction], long: its length
export function path(points, fine = 12) {
  const l = curve(points, fine), d = [0]; for (let i = 1; i < l.length; i++) d.push(d[i - 1] + hypot(...l[i].map((x, a) => x - l[i - 1][a]))); const long = d.at(-1)
  return { long, at: t => { const s = clamp(t, 0, 1) * long; let i = 1; while (i < d.length - 1 && d[i] < s) i++; const f = (s - d[i - 1]) / (d[i] - d[i - 1] || 1); return [l[i].map((x, a) => mix(l[i - 1][a], x, f)), unit(l[min(l.length - 1, i + 1)].map((x, a) => x - l[max(0, i - 2)][a]))] } }
}
// a cushion with any outline (kit.js: outline, circle): sides that bulge, a crown, a dent where somebody sat, small folds along the cord
export function pad(k, line, { h = 0.12, crown = 0.035, bulge = 0.012, dent = 0, seat = [0, 0], cloth, cord = null, under = true, folds = 0.003, buttons = 0 }) {
  const n = line.length, wide = line.reduce((a, q) => max(a, abs(q[0])), 0), deep = line.reduce((a, q) => max(a, abs(q[1])), 0), M = min(n, [n, round(n * 0.6), round(n * 0.4), 10][k.level]), at = v => line[round(v * n) % n]
  const top = (x, z, f, v) => { const g = f > 0.999 ? 0 : 1; return h + crown * pow(max(0, 1 - pow(f, 5)), 0.55) - dent * exp(-pow((x - seat[0]) / (wide * 0.62), 2) - pow((z - seat[1]) / (deep * 0.62), 2)) * smooth(1, 0.72, f) + folds * wave(v * 61 + x * 3, f * 5 + z * 3, wide * 17) * smooth(0.5, 0.95, f) * g - (buttons ? 0.55 * crown * exp(-pow(hypot(x, z) / 0.035, 2)) : 0) }
  const lid = (u, v) => { const [x, z] = at(v), f = 1 - pow(u, 1.7); return [x * f, top(x * f, z * f, f, v), z * f] }
  skin(k, lid, steps(k, 9, 5, 3, 2), steps(k, M, M, M, M), cloth, [0, h - 1, 0], { wrapV: true })
  skin(k, (u, v) => { const [x, z, a, b] = at(v), e = bulge * sin(u * PI); return [x + a * e, u * h, z + b * e] }, steps(k, 4, 2, 1, 1), steps(k, M, M, M, M), cloth, p => [0, p[1], 0], { wrapV: true })
  if (under) skin(k, (u, v) => { const [x, z] = at(v); return [x * u, 0, z * u] }, 1, steps(k, M, M, M, M), cloth, [0, 1, 0], { wrapV: true })
  if (cord) for (const y of [h, 0.004]) if (y > 0.01 || k.few === 1) k.tube(Array.from({ length: M + 1 }, (_, i) => { const [x, z, a, b] = at(i / M); return [x + a * 0.002, y, z + b * 0.002] }), 0.0082, cord, { sides: k.few === 1 ? 6 : 4 })
}
// channels sewn next to each other: 0 in the seam, 1 on top
const channel = s => pow(abs(sin(s * PI)), 0.62)
export const SEATS = {
  // a deep chair: one shell that runs from arm to arm, sewn into channels inside, a roll along its top, a thick cushion
  armchair: (k, p) => {
    const { tube, at } = k, cloth = p.tweed, cord = p.cord, U = path([[-0.485, 0.42], [-0.484, 0.2], [-0.476, -0.04], [-0.42, -0.27], [-0.25, -0.415], [0, -0.455], [0.25, -0.415], [0.42, -0.27], [0.476, -0.04], [0.484, 0.2], [0.485, 0.42]].map(q => [q[0], 0, q[1]])), CH = 21, per = [5, 3, 1, 1][k.level]
    // where one looks along the shell: closed and round at both ends, then every channel with the same steps
    const ends = k.level < 2 ? [[0, 0], [0.0002, 0.62], [0.004, 0.86], [0.016, 0.97], [0.034, 1]] : [[0, 0], [0.002, 0.9], [0.03, 1]], E = 0.034 / U.long, marks = [...ends.map(([d, q]) => [d / U.long, q]), ...Array.from({ length: CH * per - 1 }, (_, i) => [mix(E, 1 - E, (i + 1) / (CH * per)), 1]), ...ends.map(([d, q]) => [1 - d / U.long, q]).reverse()], N = marks.length - 1
    const shell = (t, q, a, more = 0) => {
      const [[x, , z], d] = U.at(t), n = [d[2], -d[0]], [X, Y] = box(a, 3.3), up = smooth(0.04, -0.4, z), y0 = 0.2, y1 = mix(0.635, 0.985, up), th = mix(0.082, 0.07, up) * (1 + 0.32 * smooth(0.2, 0.95, Y)) + more, y = (y0 + y1) / 2 + Y * q * ((y1 - y0) / 2 + more)
      const inner = smooth(-0.35, -0.8, X) * smooth(0.4, 0.47, y) * smooth(1, 0.8, Y) * q, c = per > 1 ? channel((t - E) / (1 - 2 * E) * CH) : 0.7, e = X * th * q - inner * 0.017 * c + 0.24 * up * (y - 0.42), s = n[0] * x + n[1] * z > 0 ? 1 : -1
      return [x + n[0] * s * e, y, z + n[1] * s * e]
    }
    skin(k, (u, v) => { const [t, q] = marks[clamp(round(u * N), 0, N)]; return shell(t, q, v * TAU) }, steps(k, N, N, N, N), steps(k, 24, 13, 8, 6), cloth, p => { const t = clamp(p[2] > 0.1 ? (p[0] < 0 ? 0.1 : 0.9) : 0.5 + Math.atan2(p[0], -p[2] + 0.12) / PI * 0.5, 0.02, 0.98), [c] = U.at(t); return [c[0], 0.5, c[2]] }, { wrapV: true, keep: true })
    if (k.level < 2) { for (const t of [0.012 / U.long, 1 - 0.012 / U.long]) tube(Array.from({ length: 37 }, (_, i) => shell(t, 0.955, i / 36 * TAU, 0.002)), 0.008, cord, { sides: 6 }); tube(Array.from({ length: 61 }, (_, i) => shell(mix(0.006, 0.994, i / 60), 1, 0.93, 0.001)), 0.0075, cord, { sides: 6 }) }
    // under the cushion, the cushion itself, four legs of walnut in shoes of brass
    at({ p: [0, 0.345, 0.0] }, () => k.plate(k.outline(0.83, 0.82, 0.05, 3, 3), 0.145, cloth, { soft: 0.022, rows: 1, rings: 1 })); if (k.level < 2) tube([[-0.4, 0.207, 0.41], [0, 0.207, 0.413], [0.4, 0.207, 0.41]], 0.0075, cord, { sides: 6 })
    at({ p: [0, 0.35, 0.052] }, () => pad(k, k.outline(0.79, 0.79, 0.075, 7, 4), { h: 0.105, crown: 0.05, dent: 0.03, seat: [0, 0.02], bulge: 0.012, cloth, cord, under: false, folds: 0.004 }))
    for (const q of [-1, 1]) for (const [x, z, X, Z] of [[0.38, 0.3, 0.425, 0.37], [0.3, -0.33, 0.345, -0.43]]) { tube([[q * x, 0.215, z], [q * mix(x, X, 0.82), 0.039, mix(z, Z, 0.82)]], u => mix(0.027, 0.0165, u), p.walnut, { sides: 10 }); tube([[q * mix(x, X, 0.81), 0.041, mix(z, Z, 0.81)], [q * X, 0, Z]], u => mix(0.0172, 0.0135, u), p.brass, { sides: 10 }) }
  },
  // a round seat on a bronze star with small wheels and a ring for the feet; its back is bent walnut outside and cloth inside
  chair: (k, p) => {
    const { tube, rod, turned, at, ball } = k, cloth = p.tweed, cord = p.cord, L = k.level, ring = (r, m, y, z = 0) => Array.from({ length: m + 1 }, (_, i) => { const a = i / m * TAU; return [cos(a) * r, y, z + sin(a) * r] })
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3; tube([[0, 0.12, 0], [cos(a) * 0.14, 0.105, sin(a) * 0.14], [cos(a) * 0.28, 0.07, sin(a) * 0.28]], u => 0.02 - 0.007 * u, p.bronze, { sides: 7, smoothBy: 3 }); at({ p: [cos(a) * 0.28, 0.034, sin(a) * 0.28], ry: -a + 0.7 }, () => { ball([0.034, 0.034, 0.018], p.black, { sides: 10, rows: 6 }); if (L < 1) at({ p: [0, 0.03, 0] }, () => ball([0.02, 0.016, 0.022], p.bronze, { sides: 8, rows: 5 })) }) }
    tube(ring(0.2, 26, 0.235, 0.03), 0.01, p.bronze, { sides: 7 }); for (const q of [0.5, 2.6, 4.7]) rod([0, 0.235, 0], [cos(q) * 0.2, 0.235, 0.03 + sin(q) * 0.2], 0.007, p.bronze, 6); turned([[0.034, 0.09], [0.034, 0.23], [0.024, 0.24], [0.022, 0.42], [0.05, 0.435], [0.09, 0.44]], p.steel, { sides: 14, per: 1 })
    // a bowl of bent walnut, in it the cushion
    turned([[0.05, 0.437], [0.16, 0.443], [0.25, 0.458], [0.296, 0.482], [0.302, 0.496], [0.294, 0.499]], p.walnut, { sides: 34, per: 2 }); at({ p: [0, 0.484, 0.005] }, () => pad(k, k.circle(0.286, 40), { h: 0.052, crown: 0.043, dent: 0.021, seat: [0, 0.03], bulge: 0.009, cloth, cord, under: false, folds: 0.002 }))
    for (const q of [-1, 1]) tube([[q * 0.1, 0.446, -0.16], [q * 0.135, 0.47, -0.315], [q * 0.145, 0.58, -0.352], [q * 0.145, 0.72, -0.362]], 0.0105, p.bronze, { sides: 7, smoothBy: 3 })
    const A = 1.02, H = 0.158, on = (f, v, out) => { const [X, Y] = box(v * TAU, 3.1), x = X * f, y = Y * f, a = x * A, r = 0.35 + 0.05 * (y + 1) * 0.5 + out; return [sin(a) * r, 0.765 + y * H + 0.012 * cos(a * 1.6), 0.012 - cos(a) * r] }, axis = q => [0, q[1], 0.012], far = q => { const l = hypot(q[0], q[2] - 0.012) || 1; return [q[0] / l * 2, q[1], 0.012 + (q[2] - 0.012) / l * 2] }
    const thick = (f, v) => { const [X] = box(v * TAU, 3.1), x = X * f; return -0.036 * pow(max(0, 1 - pow(f, 6)), 0.5) * (L < 2 ? 1 - 0.55 * (exp(-pow((x - 0.36) / 0.045, 2)) + exp(-pow((x + 0.36) / 0.045, 2))) : 1) }
    skin(k, (u, v) => { const f = 1 - pow(u, 1.5); return on(f, v, thick(f, v)) }, steps(k, 9, 5, 3, 2), steps(k, 44, 26, 14, 8), cloth, far, { wrapV: true, keep: true })
    skin(k, (u, v) => on(1.03 * (1 - u), v, 0.016), steps(k, 5, 3, 2, 1), steps(k, 40, 24, 12, 8), p.walnut, axis, { wrapV: true, keep: true, uv: q => [q[1] / p.walnut.tile, Math.atan2(q[0], -q[2]) * 0.36 / p.walnut.tile] }); if (L < 2) { skin(k, (u, v) => on(1.03, v, mix(0.016, 0.002, u)), 1, steps(k, 40, 24), p.walnut, q => [0, 0.765, -0.35], { wrapV: true }); tube(Array.from({ length: 45 }, (_, i) => on(1.0, i / 44, -0.001)), 0.0075, cord, { sides: 6 }) }
  },
  stool: (k, p) => {
    k.turned([[0, 0], [0.2, 0], [0.205, 0.012], [0.05, 0.03], [0.022, 0.06], [0.02, 0.5], [0.05, 0.54], [0.16, 0.553]], p.brass, { sides: 28, per: 2 }); k.tube(Array.from({ length: 25 }, (_, i) => [cos(i / 24 * TAU) * 0.15, 0.2, sin(i / 24 * TAU) * 0.15]), 0.009, p.brass, { sides: 7 }); if (k.level < 2) for (const a of [0.4, 2.5, 4.6]) k.rod([0, 0.2, 0], [cos(a) * 0.15, 0.2, sin(a) * 0.15], 0.006, p.brass, 5)
    k.turned([[0.12, 0.55], [0.182, 0.556], [0.19, 0.57], [0.182, 0.578]], p.walnut, { sides: 28, per: 1 }); k.at({ p: [0, 0.574, 0] }, () => pad(k, k.circle(0.18, 34), { h: 0.045, crown: 0.032, bulge: 0.008, dent: 0.012, cloth: p.tweed, cord: p.cord, under: false, folds: 0.0015, buttons: 1 }))
  },
  pillow: (k, p) => { // stands on its edge or lies; four corners that stick out, folds that run to them
    const f = q => (u, v) => { const x = u * 2 - 1, z = v * 2 - 1, X = x * (1 - 0.1 * (1 - x * x * 0) * (1 - z * z) * 0 - 0.085 * (1 - z * z)), Z = z * (1 - 0.085 * (1 - x * x)), y = pow(max(0, (1 - pow(abs(x), 3)) * (1 - pow(abs(z), 3))), 0.5), c = abs(x * z), fold = 0.006 * sin(Math.atan2(abs(z), abs(x)) * 22 + 1) * smooth(0.25, 0.8, c) * y; return [X * 0.24, 0.09 + q * (y * 0.09 + fold) - (q > 0 ? 0.012 * exp(-(x * x + z * z) * 5) : 0), Z * 0.24] }
    for (const q of [1, -1]) skin(k, f(q), steps(k, 16, 9, 5, 3), steps(k, 16, 9, 5, 3), p.cloth, [0, 0.09, 0], {}); if (k.level < 2) { const l = []; for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU, m = max(abs(cos(a)), abs(sin(a))), x = cos(a) / m, z = sin(a) / m; l.push([x * (1 - 0.085 * (1 - z * z)) * 0.241, 0.09, z * (1 - 0.085 * (1 - x * x)) * 0.241]) } k.tube(l, 0.006, p.cord, { sides: 6 }) }
  },
  bag: (k, p) => { // a bag of beans: six pieces of cloth, a dent on top, folds where it is pressed to the floor
    const line = path([[0, 0.012, 0], [0.33, 0.012, 0], [0.45, 0.075, 0], [0.475, 0.2, 0], [0.43, 0.36, 0], [0.31, 0.5, 0], [0.18, 0.585, 0], [0.07, 0.61, 0], [0, 0.6, 0]]), on = (u, v, more = 0) => { const [[r, y]] = line.at(u), a = v * TAU, s = pow(abs(sin(a * 3)), 0.5), low = smooth(0.42, 0.05, y) * smooth(0.0, 0.05, y), q = r * (0.955 + 0.05 * s) + more + (0.012 * wave(a * 4, y * 13, 2) + 0.007 * sin(a * 24 + 3 * sin(a * 5))) * low * smooth(0.05, 0.3, r); return [cos(a) * q, y + (0.02 * s - 0.018) * smooth(0.3, 0.5, y) + 0.004 * wave(a * 3, y * 9), sin(a) * q * 0.97] }
    skin(k, on, steps(k, 20, 11, 7, 5), steps(k, 60, 30, 18, 10), p.tweed, [0, 0.25, 0], { wrapV: true, keep: true }); if (k.level < 2) for (let i = 0; i < 6; i++) k.tube(Array.from({ length: 22 }, (_, j) => on(mix(0.3, 0.985, j / 21), i / 6, 0.001)), 0.0065, p.cord, { sides: 5 })
  }
}
// a bench or a sofa in a row of cushions, each `w` wide, d deep, standing at x = 0 along z = 0; its back at -z
export function row(k, p, n, w, d, { h = 0.1, cloth = p.tweed, cord = p.cord, crown = 0.035 } = {}) { for (let i = 0; i < n; i++) k.at({ p: [(i - (n - 1) / 2) * w, 0, 0] }, () => pad(k, k.outline(w - 0.012, d, 0.045, 5, 3), { h, crown, dent: 0.012 + 0.01 * ((i * 7) % 3), seat: [0.05 * ((i * 5) % 3 - 1), 0.02], cloth, cord, under: false })) }
// a round sofa: rout how far out its seat goes, rin its back; around it n cushions, its back sewn into channels
export function round_(k, p, { rin = 0.98, rout = 1.62, y = 0.42, top = 0.86, n = 9, cloth = p.tweed, cord = p.cord } = {}) {
  const L = k.level, per = [12, 6, 3, 3][L], N = n * per, seam = v => { const f = (v * n) % 1, d = min(f, 1 - f); return exp(-pow(d / 0.035, 2)) }, sew = v => v + 0.32 / n / TAU * sin(v * n * TAU) * -1.9, y0 = y - 0.17
  // the seat: bulging front, crown, a seam between two cushions
  const line = path([[rin - 0.02, y - 0.005, 0], [rin + 0.14, y + 0.022, 0], [(rin + rout) / 2, y + 0.034, 0], [rout - 0.12, y + 0.02, 0], [rout - 0.012, y - 0.022, 0], [rout + 0.012, y - 0.09, 0], [rout - 0.004, y0, 0]]); skin(k, (u, v) => { const w = sew(v), a = w * TAU, [[r, h]] = line.at(u), s = seam(w); return [sin(a) * (r - 0.02 * s * smooth(rout - 0.2, rout, r)), h - 0.026 * s * smooth(1, 0.7, u), cos(a) * (r - 0.02 * s * smooth(rout - 0.2, rout, r))] }, steps(k, 12, 7, 4, 3), steps(k, N, N, N, N), cloth, p => { const l = hypot(p[0], p[2]) || 1, r = (rin + rout) / 2; return [p[0] / l * r, y - 0.3, p[2] / l * r] }, { wrapV: true, keep: true })
  if (L < 2) { for (const [r, h] of [[rout + 0.002, y - 0.055], [rout - 0.002, y0 + 0.004]]) k.tube(Array.from({ length: 97 }, (_, i) => [sin(i / 96 * TAU) * r, h, cos(i / 96 * TAU) * r]), 0.0082, cord, { sides: 6 }) }
  // the back: channels, a roll on top
  const C = 46, pc = [5, 3, 1, 1][L], b = path([[rin + 0.005, y - 0.05, 0], [rin + 0.0, y + 0.08, 0], [rin - 0.035, y + 0.3, 0], [rin - 0.035, top - 0.05, 0], [rin - 0.075, top, 0], [rin - 0.13, top - 0.03, 0], [rin - 0.14, top - 0.09, 0]]); skin(k, (u, v) => { const a = v * TAU, [[r, h]] = b.at(u), c = pc > 1 ? channel(v * C) : 0.7, q = r + 0.018 * c * smooth(top + 0.01, top - 0.08, h) * smooth(0.98, 0.5, u); return [sin(a) * q, h, cos(a) * q] }, steps(k, 12, 7, 4, 3), steps(k, C * pc, C * pc, 24, 16), cloth, p => { const l = hypot(p[0], p[2]) || 1; return [p[0] / l * (rin - 0.09), min(p[1], top - 0.08), p[2] / l * (rin - 0.09)] }, { wrapV: true, keep: true })
}
