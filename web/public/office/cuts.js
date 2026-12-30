// SPDX-License-Identifier: Apache-2.0
// The usual cuts of the tailor (tailor.js), for all costumes: metals and cloths, outlines, the line of a neck, pockets, peaks, tails, nails.
import { add, cloth, metal, mix, rubber } from './tailor.js'
const { PI, sin, cos, abs, min, max, pow } = Math
export { PI, abs, cos, max, min, pow, sin }
export const TAU = PI * 2, unitTo = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; return d.map(v => v / l) } // from a to b
export const BRASS = metal('#d9a441'), STEEL = metal('#c3c9d1'), GOLD = metal('#f0b93a', { rough: 0.22 }), BLACK = rubber('#1d2026'), WHITE = cloth('#f3efe6')
// the outline of a shield, a heart, a star, round a middle
export const shield = (w, h) => Array.from({ length: 28 }, (_, i) => { const a = i / 28 * TAU, s = sin(a), c = cos(a); return [s * w * (c < 0 ? 1 - (c * c) * 0.55 : 1) * (1 + 0.06 * cos(a * 2)), c * h * (c < 0 ? 1.18 : 0.82 + 0.1 * abs(s))] })
export const star = (r, n = 5, k = 0.5) => Array.from({ length: n * 2 }, (_, i) => { const a = i / n * PI, q = i % 2 ? r * k : r; return [sin(a) * q, cos(a) * q] })

// ---- the usual cuts
// the line of a neck: free below the face, higher at the sides (above the arms, but below the ears) and behind
export function neckline(t, { front = 0.022, side = 0.89, back = 0.95, room = 0.035 } = {}) {
  side = min(side, 0.895); back = min(back, 0.965); const { plate, n } = t.body, y0 = plate.y0 - front, w = plate.w + room; let a1 = 0.2; while (a1 < 1.45 && t.body.at0(a1, y0) < w) a1 += 0.01
  const soft = (a, b, v) => { const k = max(0, min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k) }
  return az => { const a = abs(((az + PI) % TAU + TAU) % TAU - PI); return a < PI / 2 ? mix(y0, side, soft(a1 * 0.94, max(a1 + 0.2, 1.5), a)) : mix(side, back, soft(PI / 2, PI * 0.8, a)) }
}
// a patch pocket with a flap
export function pocket(t, L, az, y, w, h, m, flap = m, knob = null) { t.strap(L, [[az, y + h / 2], [az, y - h / 2]], { w, h: 0.009, m, steps: 4 }); if (flap) t.strap(L, [[az, y + h / 2 + 0.008], [az, y + h / 2 - 0.034]], { w: w * 1.08, h: 0.016, m: flap, steps: 3 }); if (knob) t.button(L, az, y + h / 2 - 0.016, knob, { r: 0.011, off: 0.016 }) }
// points along the middle of a layer, from the front over the head to the back: a is the angle (0 the face, PI / 2 the top, PI the back)
export const spine = (t, L, a, x = 0) => L.put(add(t.body.c, [x, sin(a), cos(a)]), 0)
// a row of plates or spikes over the head and down the back. size(k) from 0 to 1
export function crest(t, L, from, to, n, m, { w = 0.13, h = 0.14, size = () => 1, thick = 0.04, lean = 0 } = {}) {
  for (let i = 0; i < n; i++) { const k = n > 1 ? i / (n - 1) : 0.5, a = mix(from, to, k), p = spine(t, L, a), q = spine(t, L, a + 0.03), d = [0, q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d), z = d.map(v => v / l), y = [0, -z[2], z[1]], out = y[1] * (p[1] - t.body.c[1]) + y[2] * p[2] < 0 ? y.map(v => -v) : y, s = size(k); t.at({ p: add(p, out, -0.012), x: z, y: out, z: [1, 0, 0] }, () => t.at({ p: [0, 0, -thick * s / 2] }, () => t.plate([[-w * 0.5, 0], [-w * 0.42, h * 0.32], [-w * 0.18 + lean * 0.6, h * 0.76], [lean, h], [w * 0.2 + lean * 0.7, h * 0.72], [w * 0.4, h * 0.32], [w * 0.5, 0], [0, -0.02]].map(([x, y]) => [x * s, y * s]), thick * s, m, { soft: thick * 0.4 * s }))) }
}
// a place on a layer above the face: so far over its upper edge, so far to the side
export const brow = (t, L, dy, x = 0, off = 0) => L.put(t.body.front(x, t.body.plate.y1 + dy), off)
// the peak of a cap, out over the brow
export const peak = (t, h, m, inner = m, { long = 0.14, half = 0.17, dip = 0.03 } = {}) => t.band(k => h.rim((k - 0.5) * half * 2 + 1), [[-0.012, 0.004], [long * 0.5, 0.006], [long, -dip]], { m, inner, steps: 40, thick: 0.012, scale: k => Math.pow(max(0.02, sin(k * PI)), 0.6) })
// a tail that hangs on the back and lies in a curve above the floor
export const tail = (t, L, line, r, m, o = {}) => t.tube(k => { const z = -Math.hypot(...t.body.round(PI, t.body.m(0.45))); const p = line(k); return [p[0], p[1], z + p[2]] }, r, m, { seg: 14, steps: 22, up: [0, 1, 0], ...o })
// small teeth or nails
export const cone = (t, r, h, m, bend = 0) => t.tube(k => [0, h * k, bend * k * k], k => r * (1 - k * 0.94), m, { seg: 7, steps: 4, up: [0, 0, 1] })
