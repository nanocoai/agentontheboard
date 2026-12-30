// SPDX-License-Identifier: Apache-2.0
// Pieces that more than one hall is made of: slats, glazed tiles, bulbs on a string, palms, letters bent from a tube.
import { TAU, clamp, curve, hex, mix, mix3, smooth, unit, wave } from '../kit.js'
import { NOTICE } from '../../../public/house/halls.js'
import { X0 } from '../../../public/house/measures.js'
import { glow } from '../things.js'
export { TAU, clamp, curve, hex, mix, mix3, smooth, unit, wave }
export { ring } from '../../../public/house/hall/things.js'
const { sin, cos, PI, abs, max, min, ceil, round, hypot, floor } = Math
/** A wall of upright laths before something dark; looks to +z. */
export function slats(k, x0, x1, y0, y1, { wide = 0.085, gap = 0.028, deep = 0.03, colour = '#c89a6c', back = '#4a3526', vary = 0.14, step = 0.5, rough = 0.6 } = {}) {
  k.wall(x0, x1, y0, y1, 0.004, k.P('plain', back, { rough: 0.9 }), 0.8); const n = round((x1 - x0) / (wide + gap)), w = (x1 - x0) / n, base = hex(colour), rows = max(1, ceil((y1 - y0) / step))
  for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * w, tone = 1 + k.R(-vary, vary), warm = k.R(-0.04, 0.04), c = k.P('oak', [base[0] * tone * (1 + warm), base[1] * tone, base[2] * tone * (1 - warm)], { rough: rough + k.R(-0.05, 0.05), coat: 0.12 }), h = wide * (w / (wide + gap)) / 2, line = [[-h, 0.004], [-h, deep], [h, deep], [h, 0.004]]; k.sheet((u, v) => { const [a, z] = line[round(v * 3)]; return [x + a, mix(y0, y1, u), z] }, rows, 3, c, { back: true }) }
}
/** Small glazed tiles, each one a little tilted, so that their glaze glitters. Looks to +z. tone(x, y): its colour. */
export function tiles(k, x0, x1, y0, y1, tone, { size = 0.16, joint = 0.008, tilt = 0.028, z = 0.012, grout = '#d8d4c8', rough = 0.16, coat = 0.9 } = {}) {
  k.wall(x0, x1, y0, y1, z - 0.008, k.P('plain', grout, { rough: 0.9 }), 0.9); const nx = round((x1 - x0) / size), ny = round((y1 - y0) / size), w = (x1 - x0) / nx, h = (y1 - y0) / ny
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = x0 + (i + 0.5) * w, y = y0 + (j + 0.5) * h, a = k.R(-tilt, tilt), b = k.R(-tilt, tilt), c = k.P('plain', tone(x, y), { rough: rough + k.R(-0.05, 0.07), coat }); k.sheet((u, v) => { const p = (u - 0.5) * (w - joint), q = (v - 0.5) * (h - joint); return [x + p, y + q, z + p * a + q * b] }, 1, 1, c) }
}
/** The same lying down, from above. */
export function paving(k, x0, x1, z0, z1, tone, { size = 0.3, joint = 0.01, y = 0.02, grout = '#cfcabd', rough = 0.3, coat = 0.6, cells = 1 } = {}) {
  k.flat(x0, x1, z0, z1, y - 0.006, 1, k.P('plain', grout, { rough: 0.9 }), 0.8); const nx = round((x1 - x0) / size), nz = round((z1 - z0) / size), w = (x1 - x0) / nx, d = (z1 - z0) / nz
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = x0 + (i + 0.5) * w, z = z0 + (j + 0.5) * d; k.sheet((u, v) => [x + (v - 0.5) * (w - joint), y, z + (u - 0.5) * (d - joint)], cells, cells, k.P('plain', tone(x, z, i, j), { rough: rough + k.R(-0.04, 0.06), coat })) }
}
/** Boards of a deck, seen from above; under their gaps it is dark. */
export function decking(k, x0, x1, z0, z1, y, colour, { wide = 0.17, gap = 0.008, long = [2.4, 4.4], step = 0.3, rough = 0.6, vary = 0.1 } = {}) {
  k.flat(x0, x1, z0, z1, y - 0.014, 1, k.P('plain', '#4a3424', { rough: 0.95 }), 1); const n = max(1, round((z1 - z0) / wide)), w = (z1 - z0) / n, base = hex(colour)
  for (let i = 0; i < n; i++) { let x = x0 - k.R(0, long[1]); while (x < x1) { const l = k.R(...long), a = max(x0, x), b = min(x1, x + l) - 0.004; x += l; if (b - a < 0.02) continue; const tone = 1 + k.R(-vary, vary), warm = k.R(-0.03, 0.03), z = z1 - i * w - gap / 2; k.sheet((u, v) => [mix(a, b, u), y, z - v * (w - gap)], max(1, ceil((b - a) / step)), 1, k.P('oak', [base[0] * tone * (1 + warm), base[1] * tone, base[2] * tone * (1 - warm)], { rough: rough + k.R(-0.05, 0.05), coat: 0.12, tile: 0.9 })) } }
}
/** A straight bar from a to b with soft edges, for what is long: few corners along it. w: how wide, h: how high. */
export function beam(k, a, b, w, h, paint, { soft = 0.012, step = 0.7 } = {}) {
  const d = b.map((v, i) => v - a[i]), l = hypot(...d), A = d.map(v => v / l), S = unit(abs(A[1]) > 0.95 ? [1, 0, 0] : [-A[2], 0, A[0]]), U = [S[1] * A[2] - S[2] * A[1], S[2] * A[0] - S[0] * A[2], S[0] * A[1] - S[1] * A[0]], r = min(soft, w / 2.1, h / 2.1), x = w / 2, y = h / 2, line = [[x, -y + r], [x, y - r], [x - r, y], [-x + r, y], [-x, y - r], [-x, -y + r], [-x + r, -y], [x - r, -y]]
  const n = max(1, ceil(l / step)), at = (u, v, s = 1) => { const [p, q] = line[round(v * 8) % 8]; return a.map((c, i) => c + d[i] * u + (S[i] * p + U[i] * q) * s) }; k.sheet((u, v) => at(u, v), n, 8, paint, { wrapV: true }); for (const e of [0, 1]) k.sheet((u, v) => at(e, v, u), 1, 8, paint, { wrapV: true, back: !!e })
}
/** The frame and the sheet that hang beside the door of a hall. What is on it: public/house/hall/notices.js */
export function notice(k, frame, sheet) { const { y, z, w, h, d } = NOTICE; k.at({ p: [X0, y, z], ry: PI / 2 }, () => { k.at({ p: [0, 0, 0.013] }, () => k.board(w + 0.08, h + 0.08, 0.026, frame, { soft: 0.007, hide: '-z' })); k.at({ p: [0, 0, d - 0.006] }, () => k.board(w, h, 0.012, sheet, { soft: 0.002, hide: '-z' })) }) }
/** What only the near shapes have: from far away nobody misses it, and there it would weigh as much as a wall. */
export const near = (k, make) => k.near ? k.near(make) : make()
/** Bulbs on a string from a to b that hangs through. Every `each`-th of them is a lamp for the light. */
export function bulbs(k, p, lamps, a, b, { n = 12, sag = 0.5, colour = '#ffcf8f', strong = 0.62, r = 0.042, each = 4, power = 0.5, light = [1, 0.72, 0.42] } = {}) {
  const at = t => a.map((v, i) => mix(v, b[i], t) - (i === 1 ? sag * 4 * t * (1 - t) : 0)); k.tube(Array.from({ length: 17 }, (_, i) => at(i / 16)), 0.009, p.black, { sides: 4 })
  for (let i = 0; i < n; i++) { const q = at((i + 0.5) / n); k.at({ p: q }, () => { near(k, () => k.tube([[0, 0, 0], [0, -0.058, 0]], u => 0.012 + 0.007 * u, p.black, { sides: 5 })); k.at({ p: [0, -0.095, 0] }, () => k.ball([r, r * 1.2, r], glow(k, colour, strong), { sides: 8, rows: 6 })) }); if (i % each === (each >> 1)) lamps.push({ at: [q[0], q[1] - 0.1, q[2]], colour: light, power, size: 0.12 }) }
}
/** A palm in its place: a ringed trunk and long fronds. */
export function palm(k, g, x, y, z, h, { n = 11, long = 1.5, lean = [0.12, 0.05], hue = [0.13, 0.3, 0.06], trunk = '#8d6a49', r = 0.075 } = {}) {
  const line = Array.from({ length: 9 }, (_, i) => { const u = i / 8; return [x + lean[0] * h * u * u, y + h * u, z + lean[1] * h * u * u] }), top = line.at(-1)
  k.tube(line, (u) => r * mix(1.25, 0.8, u) * (1 + 0.09 * abs(sin(u * h * 14))), k.P('bark', k.vary(trunk, 0.08), { rough: 0.95, tile: 0.35 }), { sides: 11, smoothBy: 4 })
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + g.R(-0.25, 0.25), up = i % 3 === 0 ? 0.95 : i % 3 === 1 ? 0.5 : 0.15, L = long * g.R(0.85, 1.12), D = [cos(a), sin(a)], rib = Array.from({ length: 8 }, (_, j) => { const u = j / 7, out = L * u * (1 - 0.16 * u * up); return [top[0] + D[0] * out, top[1] + L * (up * u - (0.55 + 0.55 * up) * u * u), top[2] + D[1] * out] })
    g.from(rib[0], 0); g.stem(rib, u => 0.014 * (1.15 - u), [0.17, 0.26, 0.07], { sides: 4 }); const line = curve(rib, 4), m = 17
    for (let j = 1; j <= m; j++) for (const s of [-1, 1]) { const u = 0.1 + 0.9 * j / m, i0 = min(line.length - 2, floor(u * (line.length - 1))), o = line[i0], q = line[i0 + 1], d = unit([0, 1, 2].map(c => q[c] - o[c])), side = unit([-d[2], 0, d[0]]), len = L * 0.33 * sin(PI * min(1, 0.16 + u * 0.8)) * g.R(0.9, 1.1), one = () => { g.from(o, 0); g.leaf(o.map((c, a) => c + side[a] * s * 0.006 /* (two leaves that begin at one point would be taken for one) */), unit([d[0] * 0.75 + side[0] * s, d[1] * 0.75 + 0.05, d[2] * 0.75 + side[2] * s]), [0, 1, 0], len, len * (j % 2 ? 0.105 : 0.07), { hue: mix3(hue, [hue[0] * 1.7, hue[1] * 1.35, hue[2] * 1.3], g.rnd() * 0.7), a: 4, b: 2, droop: 0.55, fold: 0.5 }) }; j % 2 ? one() : near(g, one) /* (from far away every second one does) */ }
  }
}
// ---- letters of one line, as they are bent from glass tube or written with chalk: strokes in a field 1 high; width follows
const F = {
  A: [0.7, [[0, 0], [0.35, 1], [0.7, 0]], [[0.13, 0.36], [0.57, 0.36]]], B: [0.6, [[0, 0], [0, 1], [0.32, 1], [0.52, 0.88], [0.5, 0.62], [0.3, 0.53], [0, 0.53]], [[0.3, 0.53], [0.55, 0.42], [0.58, 0.14], [0.34, 0], [0, 0]]], C: [0.66, [[0.64, 0.82], [0.44, 0.99], [0.16, 0.9], [0.01, 0.5], [0.16, 0.1], [0.44, 0.01], [0.64, 0.18]]],
  D: [0.66, [[0, 0], [0, 1], [0.3, 1], [0.6, 0.78], [0.66, 0.5], [0.6, 0.22], [0.3, 0], [0, 0]]], E: [0.52, [[0.52, 1], [0, 1], [0, 1], [0, 0], [0, 0], [0.52, 0]], [[0, 0.52], [0.42, 0.52]]], F: [0.5, [[0.5, 1], [0, 1], [0, 1], [0, 0]], [[0, 0.5], [0.4, 0.5]]], G: [0.7, [[0.64, 0.84], [0.42, 1], [0.15, 0.9], [0.01, 0.5], [0.16, 0.1], [0.42, 0], [0.66, 0.14], [0.68, 0.46], [0.68, 0.46], [0.42, 0.46]]],
  H: [0.62, [[0, 0], [0, 1]], [[0.62, 0], [0.62, 1]], [[0, 0.52], [0.62, 0.52]]], I: [0.02, [[0.01, 0], [0.01, 1]]], K: [0.6, [[0, 0], [0, 1]], [[0.56, 1], [0, 0.42]], [[0.2, 0.62], [0.6, 0]]], L: [0.5, [[0, 1], [0, 0], [0, 0], [0.5, 0]]], M: [0.82, [[0, 0], [0.06, 1], [0.06, 1], [0.41, 0.3], [0.41, 0.3], [0.76, 1], [0.76, 1], [0.82, 0]]], N: [0.66, [[0, 0], [0, 1], [0, 1], [0.66, 0], [0.66, 0], [0.66, 1]]],
  O: [0.74, [[0.37, 1], [0.1, 0.86], [0, 0.5], [0.1, 0.14], [0.37, 0], [0.64, 0.14], [0.74, 0.5], [0.64, 0.86], [0.37, 1]]], P: [0.56, [[0, 0], [0, 1], [0.32, 1], [0.55, 0.86], [0.55, 0.6], [0.32, 0.46], [0, 0.46]]], R: [0.6, [[0, 0], [0, 1], [0.32, 1], [0.55, 0.86], [0.55, 0.62], [0.32, 0.5], [0, 0.5]], [[0.28, 0.5], [0.6, 0]]], S: [0.58, [[0.54, 0.84], [0.32, 1], [0.08, 0.88], [0.08, 0.64], [0.3, 0.52], [0.54, 0.38], [0.54, 0.12], [0.28, 0], [0.02, 0.16]]],
  T: [0.62, [[0, 1], [0.62, 1]], [[0.31, 1], [0.31, 0]]], U: [0.64, [[0, 1], [0, 0.3], [0.1, 0.07], [0.32, 0], [0.54, 0.07], [0.64, 0.3], [0.64, 1]]], V: [0.68, [[0, 1], [0.34, 0], [0.34, 0], [0.68, 1]]], W: [0.96, [[0, 1], [0.24, 0], [0.24, 0], [0.48, 0.72], [0.48, 0.72], [0.72, 0], [0.72, 0], [0.96, 1]]], X: [0.62, [[0, 0], [0.62, 1]], [[0, 1], [0.62, 0]]], Y: [0.64, [[0, 1], [0.32, 0.5], [0.32, 0.5], [0.64, 1]], [[0.32, 0.5], [0.32, 0]]], Z: [0.58, [[0, 1], [0.58, 1], [0.58, 1], [0, 0], [0, 0], [0.58, 0]]], '9': [0.56, [[0.54, 0.7], [0.28, 0.44], [0.04, 0.62], [0.06, 0.9], [0.3, 1], [0.54, 0.86], [0.54, 0.6], [0.44, 0.2], [0.2, 0]]], '!': [0.02, [[0.01, 1], [0.01, 0.32]], [[0.01, 0.04], [0.01, 0]]], ' ': [0.36]
}
export const wideOf = (text, size, gap = 0.2) => [...text].reduce((s, c) => s + ((F[c] ?? F[' '])[0] + gap) * size, -gap * size)
/** Neon: a glowing tube for every stroke, its middle here, looks to +z. */
export function neon(k, text, size, colour, { strong = 0.62, r = 0.017, gap = 0.22, z = 0.05, wire = null, sides = 7 } = {}) {
  const c = glow(k, colour, strong); let x = -wideOf(text, size, gap) / 2; for (const ch of text) { const [w, ...lines] = F[ch] ?? F[' ']; for (const l of lines) { k.tube(l.map(([a, b]) => [x + a * size, (b - 0.5) * size, z]), r, c, { sides, smoothBy: 5 }); if (wire) for (const [a, b] of [l[0], l.at(-1)]) k.rod([x + a * size, (b - 0.5) * size, z], [x + a * size, (b - 0.5) * size, 0], r * 0.55, wire, 5) } x += (w + gap) * size }
}
export { F as LETTERS, hypot }
