// SPDX-License-Identifier: Apache-2.0
// Build time only. A room of one's own from outside: a small container, closed, in the colour of whoever it belongs to. Its doors are parts of their own ('left', 'right').
// It is no furniture and is not in the shop: the pictures of the rooms show it (cards-page.js). Metres, stands on [0, 0, 0], its doors look to +z.
import { K, mix } from './kit.js'
const { PI, round } = Math
export const OUTSIDE = {
  crate(k) {
    const { at, board, tube, paints: p, part } = k, W = 2.5, H = 2.5, L = 3.7, post = 0.15, dye = k.P('plain', '#ffffff', { rough: 0.4, coat: 0.35, kind: K.dye }), in_ = k.P('plain', '#efe6d6', { rough: 0.7 }), steel = p.dull, rubber = p.rubber
    // steel that goes to and fro. at u along, v up; both sides are painted
    const folds = (long, high, put, deep = 0.05) => { const n = round(long / 0.27), w = long / n, line = [0]; for (let i = 0; i < n; i++) line.push(...[0.18, 0.34, 0.68, 0.84, 1].map(q => (i + q) * w)); const depth = i => [0, 0, 1, 1, 0][i % 5]; for (let i = 0; i < line.length - 1; i++) for (const [side, paint] of [[1, dye], [-1, in_]]) k.sheet((u, v) => { const t = side > 0 ? u : 1 - u; return put(mix(line[i], line[i + 1], t), v * high, -deep * mix(depth(i), depth(i + 1), t) - (side > 0 ? 0 : 0.012)) }, 1, 1, paint) }
    folds(L, H, (u, v, d) => [W / 2 + d, v, L / 2 - u]); folds(L, H, (u, v, d) => [-W / 2 - d, v, u - L / 2]); folds(W, H, (u, v, d) => [W / 2 - u, v, -L / 2 - d]); folds(L, W, (u, v, d) => [v - W / 2, H + d, L / 2 - u].map((q, i) => i === 0 ? -q : q), 0.03)
    // frame: posts, rails, and in every corner the block that a crane takes hold of
    for (const x of [-1, 1]) for (const z of [-1, 1]) { at({ p: [x * W / 2, H / 2, z * L / 2] }, () => board(post, H, post, dye, { soft: 0.018 })); for (const y of [0.05, H + 0.02]) at({ p: [x * W / 2, y, z * L / 2] }, () => { board(0.19, 0.14, 0.19, dye, { soft: 0.02 }); for (const [q, ry] of [[[0, 0, z * 0.096], 0], [[x * 0.096, 0, 0], PI / 2]]) at({ p: q, ry }, () => board(0.09, 0.055, 0.006, rubber, { soft: 0.002 })) }) }
    for (const x of [-1, 1]) for (const [y, h] of [[0.07, 0.15], [H + 0.02, 0.1]]) at({ p: [x * (W / 2 + 0.012), y, 0] }, () => board(0.155, h, L, dye, { soft: 0.015 })); for (const z of [-1, 1]) for (const [y, h] of [[0.07, 0.15], [H + 0.02, 0.12]]) at({ p: [0, y, z * L / 2] }, () => board(W, h, 0.11, dye, { soft: 0.015 })); at({ p: [0, 0.1, 0] }, () => board(W - 0.05, 0.08, L - 0.05, p.ply, { soft: 0.004 }))
    // doors
    for (const s of [-1, 1]) part(s < 0 ? 'left' : 'right', [s * (W / 2 - 0.05), 0, L / 2 + 0.05], () => {
      const w = W / 2 - 0.06, x = s * (W / 2 - 0.05 - w / 2), h = H - 0.2; at({ p: [x, H / 2 + 0.05, L / 2 + 0.05] }, () => { board(w, h, 0.05, dye, { soft: 0.012 }); for (let i = 0; i < 4; i++) at({ p: [0, (i - 1.5) * 0.53, 0.031] }, () => board(w - 0.2, 0.33, 0.026, dye, { soft: 0.013 })); for (const [a, b, c, d] of [[-w / 2 + 0.012, 0, 0.035, h], [w / 2 - 0.012, 0, 0.035, h], [0, h / 2 - 0.012, w, 0.035], [0, -h / 2 + 0.012, w, 0.035]]) at({ p: [a, b, 0] }, () => board(c, d, 0.066, rubber, { soft: 0.01 })) })
      for (const q of [0.3, 0.74]) { const X = s * (W / 2 - 0.05 - w * q), Z = L / 2 + 0.135; tube([[X, 0.12, Z], [X, H - 0.02, Z]], 0.018, steel, { sides: 10 }); for (const y of [0.24, 0.95, 1.65, H - 0.2]) at({ p: [X, y, Z - 0.02] }, () => board(0.085, 0.055, 0.05, steel, { soft: 0.01 })); at({ p: [X, 1.18, Z + 0.022], rz: s * 0.05 }, () => tube([[0, 0, 0], [-s * 0.1, 0, 0.014], [-s * 0.27, 0, 0.014]], 0.012, steel, { sides: 8, smoothBy: 3 })) }
      for (const y of [0.4, 1.02, 1.64, 2.2]) at({ p: [s * (W / 2 - 0.03), y, L / 2 + 0.07] }, () => tube([[0, -0.055, 0], [0, 0.055, 0]], 0.026, steel, { sides: 10 }))
    })
    // two stickers, and a lamp for whoever lives in there
    at({ p: [W / 2 + 0.008, 1.55, -0.62], ry: PI / 2 }, () => k.print('sideup', 1.16, 0.58, p.paper)); at({ p: [0, H - 0.12, L / 2 - 0.5] }, () => { k.ball([0.075, 0.06, 0.075], k.glow('#ffd9a0', 9), { sides: 14, rows: 10 }) }); k.lamp([0, H - 0.4, L / 2 - 0.32], '#ffc981', 3.2, { size: 0.3, own: 0.3 })
  }
}
