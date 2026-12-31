// SPDX-License-Identifier: Apache-2.0
// Build time only. What belongs to the rooms of one's own, and is no furniture and not in the shop. Metres, stands on [0, 0, 0], looks to +z.
//   crate     a room from outside: a small container, closed, in the colour of whoever it belongs to. Its doors are parts of their own ('left', 'right'). The pictures of the rooms show it (cards-page.js)
//   kit-box   the open box that big furniture comes in (public/home/kits.js). 'box' is the cardboard, 'bit0' to 'bit7' are what is left in it (the duck goes last), 'hammer' goes into a hand,
//             and 'screw' is the one that is always left over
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
  },
  'kit-box'(k) {
    const { at, ball, board, paints: p, part, print, tube, turned } = k, W = 0.84, H = 0.42, D = 0.6, T = 0.012, tape = k.paint('#d8b777', { rough: 0.32, coat: 0.5 }), fold = k.P('plain', k.cloudy('#b98d5c', 0.06, 3), { rough: 0.95 }), hexed = { sides: 6 }
    // a screw that nobody could lose: its head is up, its middle here
    const screw = (r, long) => { const rows = []; for (let i = 0; i <= 9; i++) for (const [q, o] of [[0, 1], [0.5, 0.72]]) rows.push([r * o * (i > 7 ? (10 - i) / 3 : 1), long / 2 - 0.02 - (i + q) / 10 * (long - 0.02)]); turned([[0, long / 2 + r * 0.9], [r * 1.5, long / 2 + r * 0.8], [r * 1.9, long / 2 + r * 0.25], [r * 1.9, long / 2 - 0.012], [r, long / 2 - 0.018], ...rows, [0, -long / 2 - 0.02]].reverse(), p.brass, { sides: 14, per: 1 }); for (const ry of [0, PI / 2]) at({ p: [0, long / 2 + r * 0.86, 0], ry }, () => board(r * 2.1, r * 0.5, r * 0.42, p.ink, { soft: 0.001 })) }
    part('box', [0, 0, 0], () => {
      at({ p: [0, 0.006, 0] }, () => board(W, T, D, p.card, { soft: 0.003 })); for (const s of [-1, 1]) { at({ p: [0, H / 2, s * (D - T) / 2] }, () => board(W, H, T, p.card, { soft: 0.003 })); at({ p: [s * (W - T) / 2, H / 2, 0] }, () => board(T, H, D - T * 2, p.card, { soft: 0.003 })) }
      // the flaps hang open, each as it fell
      for (const [x, z, ry, w, l, a] of [[0, D / 2, 0, W - 0.03, 0.27, 2.2], [0, -D / 2, PI, W - 0.03, 0.27, 1.05], [W / 2, 0, PI / 2, D - 0.05, 0.24, 1.75], [-W / 2, 0, -PI / 2, D - 0.05, 0.24, 1.98]]) at({ p: [x, H - 0.003, z], ry }, () => at({ rx: a }, () => { at({ p: [0, l / 2, 0] }, () => board(w, l, 0.007, fold, { soft: 0.003 })); at({ p: [0, l - 0.035, 0.0045] }, () => board(0.075, 0.07, 0.002, tape, { soft: 0.0008 })) }))
      // packed by somebody in a hurry
      at({ p: [0.05, 0.19, D / 2 + 0.0012], rz: PI + 0.03 }, () => print('sideup', 0.5, 0.25, p.card)); at({ p: [W / 2 + 0.0012, 0.19, 0], ry: PI / 2, rz: PI }, () => print('sideup', 0.42, 0.21, p.card)); at({ p: [0, 0.25, 0] }, () => board(W - 0.05, 0.1, D - 0.05, p.paper, { soft: 0.03 }))
    })
    const bit = (n, x, z, y, how, make) => part(`bit${n}`, [x, y, z], () => at({ p: [x, y, z], ...how }, make))
    bit(0, 0.12, 0.13, 0.31, { ry: 0.45 }, () => { const y = p.yellow; ball([0.085, 0.07, 0.105], y, { sides: 18, rows: 12 }); at({ p: [0, 0.095, 0.045] }, () => { ball([0.056, 0.056, 0.056], y, { sides: 16, rows: 11 }); at({ p: [0, -0.008, 0.058] }, () => ball([0.032, 0.012, 0.026], p.orange, { sides: 10, rows: 7 })); for (const s of [-1, 1]) at({ p: [s * 0.03, 0.018, 0.044] }, () => ball(0.0095, p.ink, { sides: 8, rows: 6 })) }); at({ p: [0, 0.035, -0.095], rx: -0.7 }, () => ball([0.04, 0.016, 0.045], y, { sides: 10, rows: 7 })) })
    bit(1, -0.2, 0.1, 0.42, { rz: 0.24, rx: -0.12 }, () => tube([[0, -0.22, 0], [0, 0.26, 0], [0.012, 0.292, 0], [0.045, 0.3, 0], [0.2, 0.3, 0]], 0.021, p.black, { ...hexed, smoothBy: 2 }))
    bit(2, -0.31, -0.12, 0.5, { rz: 0.2, rx: -0.16 }, () => board(0.1, 0.86, 0.026, p.oak, { soft: 0.004 }))
    bit(3, 0.29, -0.13, 0.46, { rz: -0.26, rx: -0.12 }, () => board(0.085, 0.74, 0.024, p.red, { soft: 0.005 }))
    bit(4, 0.02, -0.08, 0.42, { rx: -0.2, ry: 0.3 }, () => { at({ rx: PI / 2 }, () => turned([[0.05, -0.02], [0.15, -0.02], [0.155, -0.014], [0.155, 0.014], [0.15, 0.02], [0.05, 0.02], [0.05, -0.02]], p.teal, { sides: 30, per: 1 })); for (let i = 0; i < 10; i++) at({ rz: i / 10 * PI * 2 }, () => at({ p: [0, 0.165, 0] }, () => board(0.044, 0.04, 0.036, p.teal, { soft: 0.007 }))) })
    bit(5, 0.32, 0.02, 0.4, { rz: -0.34, rx: 0.05 }, () => screw(0.024, 0.3))
    bit(6, -0.12, -0.2, 0.52, { rz: -0.06, rx: -0.14 }, () => tube([[0, -0.36, 0], [0, 0.4, 0]], 0.021, p.steel, { sides: 12 }))
    bit(7, 0.15, -0.2, 0.5, { rz: 0.1, rx: -0.2 }, () => board(0.2, 0.5, 0.02, p.sky, { soft: 0.006 }))
    // (its own place is where the hand holds it, its head hits what is before +z)
    part('hammer', [-0.03, 0.27, 0.02], () => at({ p: [-0.03, 0.27, 0.02] }, () => { turned([[0, -0.05], [0.023, -0.05], [0.027, -0.03], [0.021, 0.08], [0.017, 0.2], [0.018, 0.34], [0, 0.34]], p.red, { sides: 14, per: 2 }); at({ p: [0, 0.32, 0.01], rx: PI / 2 }, () => turned([[0, -0.075], [0.034, -0.075], [0.04, -0.066], [0.04, -0.03], [0.03, -0.018], [0.03, 0.03], [0.047, 0.044], [0.047, 0.088], [0.041, 0.096], [0, 0.096]], p.steel, { sides: 22, per: 2 })) }))
    // (it lies beside the box, and is seen when everything else is done)
    part('screw', [0.1, 0.05, 0.62], () => at({ p: [0.1, 0.05, 0.62], rz: PI / 2 - 0.12, ry: 0.5 }, () => screw(0.024, 0.3)))
  }
}
