// SPDX-License-Identifier: Apache-2.0
// Things of the halls that move or that somebody holds, made in the workshop (engine/craft.js). The page makes them when it needs them, and the
// tools use the same ones for those that stand still. They lie on [0, 0, 0]; what swims has the line of the water at height 0.
import { TAU, clamp, hex, smooth } from '../../engine/craft.js'
const { sin, cos, PI, abs, min } = Math
/** A swimming ring lying flat; r: to the middle of its tube, thick: of the tube; stripes of the second colour. */
export function ring(k, r, thick, a, b, { sides = 14, n = 36, stripes = 4 } = {}) {
  const A = hex(a), B = hex(b); k.sheet((u, v) => { const t = u * TAU, c = v * TAU, q = r + cos(c) * thick; return [cos(t) * q, sin(c) * thick, sin(t) * q] }, n, sides, k.P('plain', (q, N, u) => (u * stripes + 0.21) % 1 < 0.42 ? B : A, { rough: 0.3, coat: 0.6 }), { wrapU: true, wrapV: true, back: true })
}
/** The duck that one tells what is wrong. It looks to +x and is as big as a sofa. */
export function duck(k) {
  const yellow = k.P('plain', q => { const v = 1 - 0.1 * smooth(0.1, -0.3, q[1]); return hex('#f7c52b').map(c => c * v) }, { rough: 0.3, coat: 0.55 }), orange = k.P('plain', '#ee7a22', { rough: 0.32, coat: 0.5 }), black = k.P('plain', '#16181b', { rough: 0.12, coat: 1 })
  // the body: a boat with a tail that goes up
  k.at({ p: [0, 0.16, 0] }, () => k.ball([0.92, 0.48, 0.66], yellow, { sides: 34, rows: 24, shape: ([x, y, z]) => 1 + 0.42 * smooth(0.45, 1, -x) * smooth(-0.3, 0.7, y) * (1 - abs(z)) + 0.05 * smooth(0.2, 1, x) }))
  k.at({ p: [-0.98, 0.52, 0], rz: 0.75 }, () => k.ball([0.3, 0.13, 0.24], yellow, { sides: 18, rows: 12 }))
  for (const s of [-1, 1]) k.at({ p: [-0.12, 0.28, s * 0.58], ry: s * 0.1, rx: s * -0.16, rz: -0.12 }, () => k.ball([0.48, 0.24, 0.12], yellow, { sides: 22, rows: 14, shape: ([x, y]) => 1 + 0.16 * smooth(0.3, 1, -x) * smooth(-0.4, 0.5, y) }))
  k.at({ p: [0.42, 0.62, 0] }, () => k.turned([[0.34, -0.2], [0.29, 0], [0.3, 0.14]], yellow, { sides: 26, per: 3 }))
  k.at({ p: [0.48, 0.98, 0] }, () => {
    k.ball([0.42, 0.4, 0.4], yellow, { sides: 30, rows: 22 }); for (const [y, z, w] of [[0.02, 0, 0.055], [-0.07, 0, 0.045]]) k.at({ p: [0.44, -0.06 + y, z], rz: y > 0 ? 0.12 : -0.14 }, () => k.ball([0.23, w, 0.19], orange, { sides: 22, rows: 12, shape: ([x]) => 1 - 0.12 * smooth(0.2, 1, x) }))
    // dark glasses that go round the head: one sees them from the side too. It is off duty
    for (const s of [-1, 1]) {
      const at = (u, v, r = 0.44) => { const a = s * (0.07 + u * 1.12), top = 0.185 - 0.02 * u, low = top - 0.27 * sin(PI * clamp(0.1 + u * 0.8, 0, 1)) ** 0.5, y = low + (top - low) * v, q = r * (1 - 0.16 * (1 - v)); return [cos(a) * q, y, sin(a) * q] }
      k.sheet((u, v) => at(s > 0 ? 1 - u : u, v), 14, 6, k.P('plain', q => [0.02 + 0.05 * smooth(0.1, -0.1, q[1]), 0.022 + 0.06 * smooth(0.1, -0.1, q[1]), 0.03 + 0.09 * smooth(0.1, -0.1, q[1])], { rough: 0.06, coat: 1 })); k.tube([...Array.from({ length: 13 }, (_, i) => at(i / 12, 1)), ...Array.from({ length: 13 }, (_, i) => at(1 - i / 12, 0))], 0.017, black, { sides: 6, closed: true }); k.tube([at(1, 0.9), [0.0, 0.15, s * 0.425], [-0.14, 0.11, s * 0.4]], 0.019, black, { sides: 6, smoothBy: 3 })
    } k.tube([[0.435, 0.15, -0.05], [0.45, 0.165, 0], [0.435, 0.15, 0.05]], 0.022, black, { sides: 6, smoothBy: 3 })
  })
}
/** An air bed: tubes side by side, a pillow at one end. Long along z. */
export function mattress(k, a, b, { w = 0.86, l = 1.95, n = 6 } = {}) {
  const A = k.P('plain', a, { rough: 0.32, coat: 0.5 }), B = k.P('plain', b, { rough: 0.32, coat: 0.5 }), r = w / n / 2; for (let i = 0; i < n; i++) k.at({ p: [(i + 0.5) * w / n - w / 2, 0.045, 0.1] }, () => k.tube(Array.from({ length: 9 }, (_, j) => [0, 0, (j / 8 - 0.5) * (l - 0.34)]), u => r * 1.06 * min(1, sin(clamp(u, 0.02, 0.98) * PI) ** 0.28), i % 2 ? B : A, { sides: 10 })); k.tube(Array.from({ length: 9 }, (_, j) => [(j / 8 - 0.5) * w, 0.085, -l / 2 + 0.17]), u => 0.125 * min(1, sin(clamp(u, 0.02, 0.98) * PI) ** 0.3), B, { sides: 12 })
}
