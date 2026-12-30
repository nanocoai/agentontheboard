// SPDX-License-Identifier: Apache-2.0
// The plain parts that most rooms have: a floor of planks, a floor of one piece, a back wall. (What every floor of the house has anyway, the slab, the wall with
// the window, the lift and the edge, is made by build.js.) f, k: benches of kit.js.
import { H, X0, X1, Z0, Z1 } from '../../public/house/plan.js'
import { hex, mix } from './kit.js'
const { ceil, max, min, round } = Math
// Two planks side by side have corners at the same places, else each would be lit by its own few corners, and one would see stripes (pack.mjs keeps every second of them)
export const GRID = 0.25
/** Planks from left to right, each with its own colour. */
export function planks(f, colour, { wide = 0.22, long = [2.6, 5], vary = 0.12, rough = 0.5, coat = 0.3, x0 = X0, x1 = X1, z0 = Z0, z1 = Z1 } = {}) {
  const base = hex(colour), n = round((z1 - z0) / wide), w = (z1 - z0) / n; for (let i = 0; i < n; i++) { let x = x0 - f.R(0, long[1]); while (x < x1) { const l = f.R(...long), a = max(x0, x), b = Math.min(x1, x + l); x += l; if (b - a < 0.02) continue; const tone = 1 + f.R(-vary, vary), warm = f.R(-0.03, 0.03), z = z1 - i * w, line = [a]; for (let q = ceil((a + 0.04) / GRID) * GRID; q < b - 0.04; q += GRID) line.push(q); line.push(b); f.sheet((u, v) => [line[round(u * (line.length - 1))], 0, z - v * w], line.length - 1, 1, f.P('oak', [base[0] * tone * (1 + warm), base[1] * tone, base[2] * tone * (1 - warm)], { rough: rough + f.R(-0.04, 0.04), coat, tile: 0.9 })) } }
}
/** A floor of one piece: concrete, cloth, stone. */
export const poured = (f, paint, { step = 0.17, x0 = X0, x1 = X1, z0 = Z0, z1 = Z1, y = 0 } = {}) => f.sheet((u, v) => [mix(x0, x1, v), y, mix(z0, z1, u)], ceil((z1 - z0) / step), ceil((x1 - x0) / step), paint)
/** Upright boards on the back wall, with a dark line between them. */
export const siding = (k, colour, { x0 = X0, x1 = X1, y0 = 0, y1 = H, wide = 0.3, gap = 0.014, vary = 0.03, step = 0.28, z = 0.02 } = {}) => { const n = round((x1 - x0) / wide), w = (x1 - x0) / n; k.at({ p: [0, 0, Z0 + z] }, () => { for (let i = 0; i < n; i++) k.sheet((u, v) => [mix(x0 + i * w + gap / 2, x0 + (i + 1) * w - gap / 2, u), mix(y0, y1, v), 0], 1, max(1, ceil((y1 - y0) / step)), k.P('plain', k.vary(colour, vary), { rough: 0.96 })) }) }
// What hangs on every back wall, with its frame: the sign of the team, the board of the week, the menu [x0, x1, y0, y1]
const HUNG = [[-4.77, 1.27, 2.78, 4.32], [3.64, 7.06, 1.77, 3.93], [-6.95, -6.29, 2.04, 2.86]]
/** What one still sees of a bar from a to b that lies at the height c, or stands at x = c: [[from, to], …]. (Whatever a wall is made of ends at those frames: else it crosses what is written there.) */
export const free = (a, b, c, lying) => HUNG.reduce((l, [x0, x1, y0, y1]) => { const [s, e, lo, hi] = lying ? [x0, x1, y0, y1] : [y0, y1, x0, x1]; return c < lo || c > hi ? l : l.flatMap(([p, q]) => [[p, min(q, s)], [max(p, e), q]]).filter(([p, q]) => q - p > 0.03) }, [[a, b]])
/** The parts of a bent bar that hang in nobody's way: lists of points. */
export const freeLine = (points, x = 0) => points.reduce((l, q) => { if (HUNG.some(([x0, x1, y0, y1]) => q[0] + x > x0 && q[0] + x < x1 && q[1] > y0 && q[1] < y1)) l.push([]); else l.at(-1).push(q); return l }, [[]]).filter(l => l.length > 2)
/** The back wall, from y0 to y1. */
export const backwall = (k, paint, { x0 = X0, x1 = X1, y0 = 0, y1 = H, step = 0.16 } = {}) => k.at({ p: [0, 0, Z0] }, () => k.wall(x0, x1, y0, y1, 0, paint, step))
