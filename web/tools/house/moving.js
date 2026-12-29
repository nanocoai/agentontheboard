// SPDX-License-Identifier: Apache-2.0
// What moves in the house, each thing alone with its foot at 0: the rocket, the red cap of its button, the cabin of the lift. Numbers only,
// like build.js. Two things of their light are traced: how open a corner is, and what the lamp in the cabin gives. The rest comes out of
// the air wherever they are (`moving` in public/house/paint.js).
import { CABIN, SHIP } from '../../public/house/moves.js'
import { SUN } from '../../public/house/plan.js'
import { MARKS } from './build.js'
import { TAU, bench, mix } from './kit.js'
import { glow, paints } from './things.js'
const { sin, cos, PI, pow, abs } = Math
const light = (lamps, open) => ({ calm: 2, open, start: 0.006, grid: { from: [0, 9, 0], step: [1, 1, 1], n: [1, 1, 1] }, parts: [{ name: 'sky', sky: 'return vec3f(1.0);', cap: 3 }, { name: 'sun', sun: SUN, colour: [1, 1, 1], disc: 0.03, cap: 3 }, { name: 'lamps', lamps: lamps.length ? lamps : [{ at: [0, 60, 0], colour: [1, 1, 1], power: 0.001, size: 0.1 }], cap: 3.4 }] })
// ---- a friendly rocket, six metres and a half: white enamel, a coral nose, three fins, a round window, a glass where the work of the team rises
export function ship({ fine = 1 } = {}) {
  const t = bench({ fine, seed: 41, cut: 0.08 }), p = paints(t), white = t.P('plain', '#f1ebe0', { rough: 0.22, coat: 0.9 }), red = t.P('plain', '#c75a3c', { rough: 0.24, coat: 0.9 }), dark = t.P('plain', '#3b3f46', { rough: 0.35, metal: 0.8 })
  t.turned([[0.5, 0.42], [0.62, 0.5], [0.7, 0.62], [0.7, 0.62], [0.9, 1.0], [1.06, 1.7], [1.1, 2.5], [1.04, 3.4], [0.93, 4.1], [0.93, 4.1]], white, { sides: 60, per: 4 }); t.turned([[0.945, 4.08], [0.955, 4.12], [0.945, 4.18], [0.93, 4.2]], p.brass, { sides: 60, per: 2 }); t.turned([[0.93, 4.2], [0.78, 4.85], [0.52, 5.5], [0.22, 6.0], [0.06, 6.18], [0, 6.2]], red, { sides: 60, per: 4 }); t.turned([[0.012, 6.16], [0.02, 6.2], [0.016, 6.62], [0.05, 6.66], [0.05, 6.72], [0, 6.77]], p.brass, { sides: 14, per: 1 })
  t.turned([[0.24, 0.14], [0.46, 0.1], [0.36, 0.3], [0.32, 0.45], [0.5, 0.5]], dark, { sides: 40, per: 3 })
  for (const y of [1.32, 1.42]) t.turned([[1.0 * (y / 1.42) ** 0.35 * 0.985, y], [1.0 * (y / 1.42) ** 0.35 * 1.0, y + 0.02], [1.0 * (y / 1.42) ** 0.35 * 0.988, y + 0.04]], red, { sides: 60, per: 1 })
  for (let i = 0; i < 3; i++) t.at({ ry: i / 3 * TAU + 0.5 }, () => t.sheet((u, v) => { const a = v * TAU, h = mix(0, 1, u), top = 2.1 - 1.1 * pow(h, 1.4), low = 0.62 - 0.62 * pow(h, 1.2), X = mix(0.86, 1.78, h), c = (top + low) / 2, l = (top - low) / 2; return [X, c + cos(a) * l, sin(a) * 0.055 * (1 - 0.55 * h) * (abs(cos(a)) < 0.98 ? 1 : 0.6)] }, 14, 28, red, { wrapV: true, back: true }))
  // the window towards the front, and under it the glass with the fuel
  const at = (y, r) => ({ p: [sin(0.28) * r, y, cos(0.28) * r], ry: 0.28 }); t.at(at(3.2, 1.03), () => t.at({ rx: PI / 2 - 0.1 }, () => { t.turned([[0.36, -0.05], [0.42, 0.0], [0.43, 0.05], [0.38, 0.08], [0.33, 0.06]], p.brass, { sides: 44, per: 2 }); t.turned([[0.34, 0.03], [0.2, 0.055], [0, 0.06]], t.P('plain', '#3f5f74', { rough: 0.06, coat: 1 }), { sides: 40, per: 2 }) }))
  t.at(at(SHIP.glass, 1.075), () => { t.board(0.24, 1.16, 0.07, p.brass, { soft: 0.03 }); t.at({ p: [0, 0, 0.03] }, () => { t.board(0.16, 1.06, 0.03, t.P('plain', '#e9efe9', { rough: 0.08, coat: 1 }), { soft: 0.014 }); t.at({ p: [0, 0, 0.012] }, () => t.mark(MARKS.fuel, () => t.board(0.15, SHIP.half * 2, 0.02, glow(t, '#ff9a5c', 0.5), { soft: 0.01 }))) }) })
  return { floor: 0, lamps: [], sets: { ship: t.S }, light: light([], 1.5) }
}
// ---- the cap of the button: one can see from far away that it wants to be pressed
export function cap({ fine = 1 } = {}) {
  const t = bench({ fine, seed: 43, cut: 0.05 }), red = t.P('plain', '#c8361f', { rough: 0.2, coat: 1 }); t.turned([[0.13, -0.06], [0.13, 0.0], [0.155, 0.012], [0.16, 0.03], [0.15, 0.055], [0.11, 0.08], [0.05, 0.092], [0, 0.094]], red, { sides: 40, per: 3 }); return { floor: 0, lamps: [], sets: { cap: t.S }, light: light([], 0.3) }
}
// ---- the cabin: a floor of walnut in a frame of steel, a rail of brass, a warm lamp under its roof, a gate that folds
export function cabin({ fine = 1 } = {}) {
  const k = bench({ fine, seed: 47, cut: 0.2 }), p = paints(k), lamps = [{ at: [0, 2.16, 0], colour: [1, 0.76, 0.47], power: 1.7, size: 0.16 }], X = 0.9, Z = 0.95, top = CABIN.tall
  k.at({ p: [0, -0.045, 0] }, () => k.board(X * 2, 0.07, Z * 2, p.black, { soft: 0.008 })); for (let i = 0; i < 9; i++) k.at({ p: [0, -0.004, (i - 4) * 0.196] }, () => k.board(X * 2 - 0.1, 0.012, 0.192, k.P('oak', k.vary('#7a4c30', 0.16), { rough: 0.42, coat: 0.5 }), { soft: 0.003 }))
  for (const s of [-1, 1]) { k.at({ p: [s * (X - 0.03), -0.002, 0] }, () => k.board(0.03, 0.02, Z * 2 - 0.02, p.brass, { soft: 0.005 })); k.at({ p: [0, -0.002, s * (Z - 0.03)] }, () => k.board(X * 2 - 0.02, 0.02, 0.03, p.brass, { soft: 0.005 })) }
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.at({ p: [x * (X - 0.03), top / 2, z * (Z - 0.03)] }, () => k.board(0.05, top, 0.05, p.black, { soft: 0.006 }))
  // the roof: a pale ceiling with a round lamp in it, a line of brass outside, the wheel that holds it all
  k.at({ p: [0, top + 0.045, 0] }, () => k.board(X * 2 + 0.02, 0.07, Z * 2 + 0.02, p.black, { soft: 0.012 })); k.at({ p: [0, top, 0] }, () => k.board(X * 2 - 0.09, 0.016, Z * 2 - 0.09, k.P('plain', '#efe6d6', { rough: 0.7 }), { soft: 0.004 }))
  for (const s of [-1, 1]) { k.at({ p: [s * (X + 0.012), top + 0.045, 0] }, () => k.board(0.012, 0.022, Z * 2 + 0.03, p.brass, { soft: 0.004 })); k.at({ p: [0, top + 0.045, s * (Z + 0.012)] }, () => k.board(X * 2 + 0.03, 0.022, 0.012, p.brass, { soft: 0.004 })) }
  k.at({ p: [0, top - 0.012, 0], rx: PI }, () => { k.turned([[0.2, 0.0], [0.235, 0.004], [0.24, 0.02], [0.225, 0.028], [0.2, 0.02]], p.brass, { sides: 36, per: 1 }); k.turned([[0.205, 0.012], [0.12, 0.03], [0, 0.036]], glow(k, '#ffdba6', 0.75), { sides: 28, per: 2 }) })
  for (const s of [-1, 1]) k.at({ p: [0, top + 0.1, s * 0.28] }, () => k.board(X * 1.5, 0.05, 0.05, p.black, { soft: 0.006 })); k.at({ p: [0, top + 0.18, 0], rx: PI / 2 }, () => k.turned([[0, -0.05], [0.15, -0.05], [0.15, -0.03], [0.125, -0.02], [0.125, 0.02], [0.15, 0.03], [0.15, 0.05], [0, 0.05]], p.steel, { sides: 30, per: 1 }))
  // low plates and the rail on the three sides without the gate
  for (const s of [-1, 1]) k.at({ p: [0, 0.075, s * (Z - 0.03)] }, () => k.board(X * 2 - 0.1, 0.13, 0.014, p.black, { soft: 0.004 })); k.at({ p: [-X + 0.03, 0.075, 0] }, () => k.board(0.014, 0.13, Z * 2 - 0.1, p.black, { soft: 0.004 }))
  const r = 0.96, a = X - 0.075, b = Z - 0.075; k.tube([[a, r, b], [-a + 0.05, r, b], [-a + 0.015, r, b - 0.015], [-a, r, b - 0.05], [-a, r, -b + 0.05], [-a + 0.015, r, -b + 0.015], [-a + 0.05, r, -b], [a, r, -b]], 0.017, p.brass, { sides: 9 }); for (const [x, z] of [[a - 0.12, b], [-0.1, b], [a - 0.12, -b], [-0.1, -b], [-a, 0.3], [-a, -0.3]]) k.rod([x, r, z], [x + (abs(z) < 0.5 ? -0.05 : 0), r - 0.02, z + (abs(z) < 0.5 ? 0 : z > 0 ? 0.05 : -0.05)], 0.008, p.brass, 6)
  // the plate with the buttons, beside the gate
  k.at({ p: [X - 0.07, 1.25, -Z + 0.16], ry: -PI / 2 }, () => { k.board(0.12, 0.36, 0.014, p.brass, { soft: 0.005 }); for (let i = 0; i < 4; i++) k.at({ p: [0, 0.12 - i * 0.08, 0.009] }, () => k.board(0.034, 0.034, 0.01, i === 1 ? glow(k, '#ffd9a4', 0.7) : p.cream, { soft: 0.004 })) })
  // the gate: slim bars that cross each other
  k.mark(MARKS.gate, () => { const g = CABIN.gate, x = X - 0.005, y0 = 0.05, y1 = 2.05, n = 8, m = 4; for (let i = 0; i <= n; i++) { const z = mix(-g, g, i / n); k.rod([x, y0, z], [x, y1, z], i === n ? 0.014 : 0.0065, p.brass, i === n ? 8 : 5) } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (const s of [0, 1]) k.rod([x + 0.006 - s * 0.012, mix(y0, y1, (j + s) / m), mix(-g, g, i / n)], [x + 0.006 - s * 0.012, mix(y0, y1, (j + 1 - s) / m), mix(-g, g, (i + 1) / n)], 0.0055, p.brass, 4) })
  return { floor: 0, lamps, sets: { cabin: k.S }, light: light(lamps, 1.2) }
}
