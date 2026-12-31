// SPDX-License-Identifier: Apache-2.0
// What a drop leaves behind, as plain numbers: for each shape a field that is 0.5 at its edge, more inside, less outside. So the edge is sharp from every distance,
// a stain can grow (it begins in the middle of each drop), and what is thick mirrors the lamps (blood.js). Eight shapes in one picture, four beside each other:
// three big splashes, two small ones, one that came from the side (it flew up in the picture), the sole of a shoe (its tip is up), and a hand.
const { sin, cos, PI, hypot, max, min, round, sqrt } = Math, TAU = PI * 2
export const COLS = 4, ROWS = 2, BIG = [0, 1, 2], SMALL = [3, 4], SLANT = 5, SOLE = 6, HAND = 7
const luck = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
// drops: [x, y, how big], in halves of the cell; or a stroke from one to another one: [x, y, how big, x, y, how big]
function splash(R, rays, core, reach) {
  const l = [[0, 0, core]]; for (let i = 0; i < 6; i++) { const a = R() * TAU, d = core * (0.5 + R() * 0.45); l.push([cos(a) * d, sin(a) * d, core * (0.4 + R() * 0.32)]) }
  // each ray becomes thinner, and often there is a fat drop at its end, or one that has left it
  for (let i = 0; i < rays; i++) {
    const a = (i + R() * 0.85) / rays * TAU, bow = (R() - 0.5) * 0.3, from = core * 0.6, to = core * 1.22 + (reach - core * 1.22) * R() ** 1.25, w = 0.05 + R() * 0.075, n = 3, at = t => { const d = from + (to - from) * t, b = a + bow * t * t; return [cos(b) * d, sin(b) * d, w * (1 - t) ** 1.5 + 0.013] }
    for (let k = 0; k < n; k++) l.push([...at(k / n), ...at((k + 1) / n)]); const end = R(), d = to + (end < 0.45 ? 0.05 + R() * 0.06 : 0), b = a + bow; if (end < 0.85 && d < 0.92) l.push([cos(b) * d, sin(b) * d, 0.02 + R() * 0.036])
  }
  for (let i = 0; i < 22; i++) { const a = R() * TAU, d = core * 1.25 + R() * (0.92 - core * 1.25); l.push([cos(a) * d, sin(a) * d, 0.009 + R() ** 2 * 0.03]) } return l
}
const small = (R, n) => { const l = [[0, 0, 0.5]]; for (let i = 0; i < 4; i++) { const a = R() * TAU; l.push([cos(a) * 0.3, sin(a) * 0.3, 0.24]) } for (let i = 0; i < n; i++) { const a = (i + R() * 0.7) / n * TAU, far = 0.62 + R() * 0.2; l.push([cos(a) * 0.55, sin(a) * 0.55, 0.075], [cos(a) * far, sin(a) * far, 0.03 + R() * 0.035]) } return l }
const slant = () => { const l = [], at = t => [0.03 * sin(t * 5), -0.88 + 1.2 * t, 0.012 + 0.25 * t ** 2.2]; for (let k = 0; k < 8; k++) l.push([...at(k / 8), ...at((k + 1) / 8)]); for (const [x, y, r] of [[-0.06, 0.62, 0.055], [0.1, 0.72, 0.034], [0.02, 0.86, 0.022], [-0.17, 0.5, 0.03], [0.2, 0.52, 0.026]]) l.push([x, y, r]); return l }
const hand = () => { const l = [[0, -0.3, 0.33], [0.05, -0.12, 0.27], [-0.08, -0.16, 0.25]]; for (const [a, long, w] of [[-0.42, 0.72, 0.1], [-0.12, 0.86, 0.105], [0.2, 0.8, 0.1], [1.05, 0.55, 0.1]]) l.push([sin(a) * 0.2, -0.22 + cos(a) * 0.2, w * 0.9, sin(a) * (0.2 + long), -0.22 + cos(a) * (0.2 + long), w]); return l }
// a board with round corners: how far a point is from its edge (less than 0: inside)
const plate = (x, y, cx, cy, w, h, r) => { const a = Math.abs(x - cx) - w + r, b = Math.abs(y - cy) - h + r; return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - r }
const drops = l => (x, y) => {
  let m = 0, ray = 0; for (const [a, b, r, c, d, s] of l) { let k = 0, X = x - a, Y = y - b; if (c !== undefined) { const u = c - a, v = d - b; k = max(0, min(1, (X * u + Y * v) / (u * u + v * v))); X -= u * k; Y -= v * k } const w = c === undefined ? r : r + (s - r) * k, q = w * w / (X * X + Y * Y + 1e-7); if (c === undefined) m += q * q; else ray = max(ray, q * q) /* (the parts of a ray meet: only the nearest counts) */ } m += ray; return m / (1 + m)
}
const sole = (x, y) => { const tip = plate(x, y, 0, 0.26, 0.42 - 0.07 * max(0, -y), 0.56, 0.4), heel = plate(x, y, 0, -0.66, 0.31, 0.2, 0.18), tread = Math.abs(((y + 1.03) * 5.2) % 1 - 0.5) < 0.11 && y > -0.2 && y < 0.7 ? 0.05 : 0; return max(0, min(1, 0.5 - (min(tip, heel) + tread) * 4.5)) }
/** The shapes: f(x, y) → 0 to 1, x and y from -1 to 1, up is up. */
export const SHAPES = (() => { const R = luck(20261231); return [splash(R, 15, 0.36, 0.92), splash(R, 11, 0.32, 0.9), splash(R, 18, 0.3, 0.94), small(R, 9), small(R, 7), slant()].map(drops).concat([sole, drops(hand())]) })()
/** One picture with all of them, n points for each side of a cell: red the field, green and blue how it rises to the right and up (0.5: not at all). */
export function picture(n) {
  const W = n * COLS, H = n * ROWS, out = new Uint8Array(W * H * 4), F = new Float32Array(n * n)
  SHAPES.forEach((f, i) => {
    const x0 = (i % COLS) * n, y0 = Math.floor(i / COLS) * n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = (x + 0.5) / n * 2 - 1, b = (y + 0.5) / n * 2 - 1, edge = max(Math.abs(a), Math.abs(b)); F[y * n + x] = f(a, b) * (edge > 0.94 ? max(0, (0.99 - edge) / 0.05) : 1) }
    const at = (x, y) => F[max(0, min(n - 1, y)) * n + max(0, min(n - 1, x))]
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const p = ((y0 + y) * W + x0 + x) * 4, rise = d => round(127.5 + 127 * d / sqrt(1 + d * d)), k = n / 26; out[p] = round(at(x, y) * 255); out[p + 1] = rise((at(x + 1, y) - at(x - 1, y)) * k); out[p + 2] = rise((at(x, y + 1) - at(x, y - 1)) * k); out[p + 3] = 255 }
  }); return { data: out, w: W, h: H }
}
/** The chalk drawing on the boards: the outline of a bug, on a canvas of w x h points. It lies on its back. */
export function outline(c, w, h) {
  const R = luck(77), line = pts => { for (let k = 0; k < 3; k++) { c.beginPath(); pts.forEach(([x, y], i) => { const a = (0.5 + x + (R() - 0.5) * 0.012) * w, b = (0.5 + y + (R() - 0.5) * 0.012) * h; if (i) c.lineTo(a, b); else c.moveTo(a, b) }); c.globalAlpha = 0.62; c.lineWidth = w * (0.013 + R() * 0.008); c.stroke() } }, ring = (x, y, a, b, from = 0, to = TAU) => Array.from({ length: 25 }, (_, i) => { const t = from + (to - from) * i / 24; return [x + cos(t) * a, y + sin(t) * b] })
  c.strokeStyle = '#ffffff'; c.lineCap = c.lineJoin = 'round'; line(ring(0, 0.09, 0.19, 0.27)); line(ring(0, -0.24, 0.115, 0.09)); line([[-0.05, -0.32], [-0.09, -0.4], [-0.16, -0.43]]); line([[0.05, -0.32], [0.1, -0.41], [0.17, -0.42]])
  for (const e of [-1, 1]) for (const [y, up] of [[-0.06, -0.12], [0.08, 0.02], [0.22, 0.12]]) line([[e * 0.18, y], [e * 0.3, y + up * 0.5], [e * 0.36, y + up], [e * 0.43, y + up + 0.03]])
  for (const e of [-1, 1]) { line([[e * 0.045 - 0.022, -0.265], [e * 0.045 + 0.022, -0.22]]); line([[e * 0.045 + 0.022, -0.265], [e * 0.045 - 0.022, -0.22]]) } c.globalAlpha = 1
}
