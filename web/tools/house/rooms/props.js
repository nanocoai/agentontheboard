// SPDX-License-Identifier: Apache-2.0
// Things that only some of the rooms have: labels, stones, a duck, lanterns of paper, bamboo, ropes, crates. They stand on [0, 0, 0] and look to +z, unless
// the place is said. The benches are those of kit.js; what is printed is made on q, which stands where k stands (both).
import { TAU, clamp, curve, hex, mix, mix3, smooth, unit, wave } from '../kit.js'
import { uvOf } from '../print.js'
import { skin } from '../seats.js'
import { bar, glow, poster, spray, trail } from '../things.js'
const { abs, cos, floor, hypot, max, min, PI, sin, sqrt, atan2 } = Math
export { TAU, bar, clamp, curve, glow, hex, mix, mix3, poster, skin, smooth, spray, trail, unit, wave }
/** Moves several benches to the same place. */
export const both = (benches, o, make) => benches.reduceRight((m, b) => () => b.at(o, m), make)()
/** A printed label on a board, its middle here. */
export function label(k, q, name, w, h, paint, { edge = 0.03, thick = 0.03, glows = 0 } = {}) { k.board(w + edge * 2, h + edge * 2, thick, paint, { soft: 0.008 }); q.at({ p: [0, 0, thick / 2 + 0.002] }, () => poster(q, name, w, h, glows ? { kind: 'glow', rough: glows, a: 3, b: 2 } : { rough: 0.7, a: 3, b: 2 })) }
export const WATER = 101 // the mark of what is never still (MARKS.water of build.js)
/** A part of a printed label, from u0 to u1. */
export const snip = (q, name, u0, u1, w, h) => q.sheet((u, v) => [(u - 0.5) * w, (v - 0.5) * h, 0], 1, 1, { ...q.P('plain', '#efe6d5', { rough: 0.7 }), tile: 1 }, { uv: (e, u, v) => uvOf(name, mix(u0, u1, u), v) })
/** A label on a small post in the ground, leaning back a little. */
export function signpost(k, q, name, paint, { w = 0.95, h = 0.3, tall = 0.62 } = {}) { k.at({ p: [0, tall / 2, -0.03] }, () => k.board(0.06, tall, 0.04, paint, { soft: 0.008 })); both([k, q], { p: [0, tall + 0.02, 0], rx: -0.16 }, () => label(k, q, name, w, h, paint)) }
/** A stone: r how big it is in its three directions. */
export const stone = (k, x, y, z, r, paint, seed = 0, { a = 11, b = 18, rough = 0.16 } = {}) => skin(k, (u, v) => { const s = v * TAU, c = u * PI, d = [sin(c) * cos(s), cos(c), sin(c) * sin(s)], m = 1 + rough * wave(d[0] * 1.6 + seed * 3.1, d[1] * 1.8 + d[2] * 1.5, seed) + rough * 0.45 * wave(d[0] * 4.1 + d[2] * 2.2, d[1] * 4.3 + seed, 7); return [x + d[0] * r[0] * m, y + max(-0.25, d[1]) * r[1] * m, z + d[2] * r[2] * m] }, a, b, paint, [x, y, z], { wrapV: true })
/** Grey stone with moss on top. */
export const mossy = (k, grey = '#7d7b74', moss = '#6f7d45', much = 0.35) => { const a = hex(grey), b = hex(moss); return k.P('plaster', (p, n) => { const w = 1 + 0.16 * wave(p[0] * 5.1, p[1] * 6.3 + p[2] * 4.7, 3); return mix3(a.map(v => v * w), b, smooth(1 - much, 1.15 - much, n[1] + 0.35 * wave(p[0] * 2.7, p[2] * 2.9 + p[1], 5))) }, { rough: 0.92, tile: 0.9 }) }
/** The rubber duck, s metres long. Tell it everything. */
export function duck(k, s = 0.3) {
  const y = k.P('plain', '#f2c230', { rough: 0.28, coat: 0.6 }), o = k.P('plain', '#e0702c', { rough: 0.35, coat: 0.5 }), b = k.P('plain', '#1d1d20', { rough: 0.2, coat: 1 })
  k.at({ s }, () => { k.ball([0.36, 0.26, 0.5], y, { sides: 24, rows: 14, shape: q => 1 + 0.1 * max(0, -q[2]) * max(0, q[1] + 0.2) }); k.at({ p: [0, 0.22, -0.46], rx: -0.75 }, () => k.ball([0.14, 0.05, 0.16], y, { sides: 12, rows: 8 })); k.at({ p: [0, 0.4, 0.22] }, () => { k.ball(0.235, y, { sides: 20, rows: 14 }); k.at({ p: [0, -0.03, 0.24] }, () => k.ball([0.12, 0.035, 0.1], o, { sides: 12, rows: 8 })); for (const e of [-1, 1]) k.at({ p: [e * 0.12, 0.07, 0.185] }, () => k.ball(0.03, b, { sides: 8, rows: 6 })) }); for (const e of [-1, 1]) k.at({ p: [e * 0.33, 0.04, -0.05], ry: e * 0.2 }, () => k.ball([0.06, 0.13, 0.27], y, { sides: 12, rows: 8 })) })
}
/** A lantern of paper that hangs from the ceiling (top: how high that is). */
export function paper(k, p, lamps, x, y, z, r, { top = 5.2, colour = '#ffe2b4', strong = 0.13, power = 1.3, flat = 0.86 } = {}) {
  const c = hex(colour), ribs = max(5, Math.round(r * 26)); k.at({ p: [x, y, z] }, () => { k.ball([r, r * flat, r], k.P('glow', (q, n, u, v) => { const l = 0.8 + 0.2 * sin(u * ribs * PI) ** 2, d = 0.72 + 0.28 * sin(u * PI); return c.map(a => a * l * d) }, { rough: strong }), { sides: 26, rows: 20 }); for (const e of [-1, 1]) k.at({ p: [0, e * r * flat * 0.985, 0] }, () => k.turned([[0, -0.012], [r * 0.2, -0.012], [r * 0.2, 0.012], [0, 0.012]], p.black, { sides: 16, per: 1 })); k.rod([0, r * flat, 0], [0, top - y, 0], 0.006, p.black, 5) }); lamps.push({ at: [x, y - r * flat - 0.12, z], colour: [1, 0.77, 0.5], power, size: 0.24 })
}
/** A bush that somebody has cut round. */
export function bush(g, x, y, z, r, n, { size = [0.05, 0.09], hues = [[0.06, 0.16, 0.035], [0.16, 0.29, 0.07]], flat = 0.8, wide = 0.55, some = null, share = 0 } = {}) { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, c = 1 - 1.75 * t, s = sqrt(max(0, 1 - c * c)), a = i * 2.399963, d = [cos(a) * s, c, sin(a) * s], q = [x + d[0] * r, y + d[1] * r * flat, z + d[2] * r]; g.from(q, 0); g.leaf(q, unit([d[0] + g.R(-0.7, 0.7), d[1] * 0.4 + g.R(-0.4, 0.5), d[2] + g.R(-0.7, 0.7)]), d, g.R(...size), g.R(...size) * wide, { a: 2, b: 2, fold: 0.25, droop: 0.2, hue: some && g.rnd() < share ? some.map(v => v * g.R(0.8, 1.15)) : mix3(...hues, g.rnd()) }) } }
/** Flowers that hang down in a bunch: wisteria, seen from some metres away. */
export function bunch(g, x, y, z, long, r, n, hues = [[0.3, 0.16, 0.5], [0.56, 0.4, 0.74]]) { g.from([x, y, z], 0); g.stem([[x, y, z], [x, y - long * 0.6, z], [x, y - long, z]], 0.006, [0.14, 0.16, 0.06], { sides: 4, thin: 0 }); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, a = i * 2.399963, w = r * (1 - t) ** 0.7 * g.R(0.7, 1.05), q = [x + cos(a) * w, y - t * long, z + sin(a) * w]; g.from([x, y, z], 0); g.leaf(q, unit([cos(a), -0.7, sin(a)]), [cos(a) * 0.3, 1, sin(a) * 0.3], 0.09 * (1.2 - 0.5 * t), 0.065 * (1.2 - 0.5 * t), { a: 2, b: 2, fold: 0.3, droop: 0.3, hue: mix3(...hues, clamp(t * 0.7 + g.R(0, 0.35))) }) } }
/** A stalk of bamboo with leaves at its upper half. */
export function bamboo(k, g, x, y, z, h, { r = 0.034, lean = [0, 0], leaves = 46, colour = '#7f9a48' } = {}) {
  const n = max(4, Math.round(h / 0.42)), at = t => [x + lean[0] * t * t, y + h * t, z + lean[1] * t * t], line = []; for (let i = 0; i <= n; i++) { const t = i / n; line.push(at(max(0, t - 0.012)), at(t), at(min(1, t + 0.012))) }
  k.tube(line, (u) => { const i = Math.round(u * (line.length - 1)); return r * (1 - 0.45 * u) * (i % 3 === 1 ? 1.22 : 1) }, k.P('plain', k.vary(colour, 0.12), { rough: 0.36, coat: 0.35 }), { sides: 9 })
  for (let i = 0; i < leaves; i++) { const t = mix(0.38, 1, g.rnd()), c = at(t), a = g.rnd() * TAU, d = [cos(a), g.R(-0.5, 0.35), sin(a)], o = g.R(0.05, 0.42); g.from(c, 0); g.leaf([c[0] + d[0] * o, c[1] + d[1] * o * 0.4, c[2] + d[2] * o], unit(d), [0, 1, 0], g.R(0.2, 0.36), 0.036, { a: 3, b: 1, fold: 0.3, droop: 0.7, hue: mix3([0.1, 0.24, 0.05], [0.24, 0.38, 0.09], g.rnd()) }) }
}
/** A palm: its trunk, and leaves like large feathers. */
export function palm(g, x, y, z, h, { n = 13, long = 1.7, lean = 0.2, wide = 0.42 } = {}) {
  const top = [x + lean, y + h, z]; g.from([x, y, z], 0); g.stem(curve([[x, y, z], [x + lean * 0.2, y + h * 0.4, z + 0.03], [x + lean * 0.7, y + h * 0.8, z], top], 6), u => 0.085 * (1.15 - 0.45 * u) * (1 + 0.06 * sin(u * 70)), [0.24, 0.17, 0.1], { sides: 8, thin: 0 })
  for (let i = 0; i < n; i++) { const a = i * 2.399963, up = mix(1.1, 0.05, i / n), l = long * g.R(0.8, 1.05); g.from(top, 0); g.leaf(top, unit([cos(a), up, sin(a)]), unit([-cos(a) * up, 1, -sin(a) * up]), l, wide * l * 0.55, { a: 12, b: 4, cut: 0.75, fold: 0.5, droop: 0.85 - up * 0.2, hue: mix3([0.06, 0.18, 0.035], [0.15, 0.31, 0.06], g.rnd()) }) }
}
/** A ring that floats, white with four stripes of a colour. */
export const lifering = (k, r = 0.36, thick = 0.075, colour = '#c2432e') => { const a = hex(colour), b = hex('#f3efe4'); k.tube(Array.from({ length: 49 }, (_, i) => { const t = i / 48 * TAU; return [cos(t) * r, sin(t) * r, 0] }), thick, k.P('plain', q => { const t = (atan2(q[1], q[0]) / TAU + 1) * 4 % 1; return t > 0.32 && t < 0.68 ? a : b }, { rough: 0.45, coat: 0.3 }), { sides: 14 }) }
/** A rope from point to point; a coil of it on the floor. */
export const rope = (k, points, r = 0.018, colour = '#c4a878') => k.tube(points, r, k.P('linen', colour, { rough: 0.95, tile: 0.09 }), { sides: 7, smoothBy: 5 })
export const coil = (k, r = 0.3, rows = 4, thick = 0.026) => { const c = k.P('linen', '#c4a878', { rough: 0.95, tile: 0.09 }); k.tube(Array.from({ length: rows * 26 + 1 }, (_, i) => { const a = i / 26 * TAU; return [cos(a) * r, thick + i / 26 * thick * 1.8, sin(a) * r] }), thick, c, { sides: 7 }) }
/** A box of boards. */
export function crate(k, w, h, d, colour = '#b8935f') { const c = () => k.P('oak', k.vary(colour, 0.12), { rough: 0.8 }), n = max(2, Math.round(h / 0.17)); k.at({ p: [0, h / 2, 0] }, () => k.board(w - 0.03, h - 0.01, d - 0.03, k.P('oak', '#5a4430', { rough: 0.9 }), { soft: 0.004 })); for (let i = 0; i < n; i++) { const y = (i + 0.5) * h / n; for (const s of [-1, 1]) { k.at({ p: [0, y, s * (d / 2 - 0.008)] }, () => k.board(w - 0.004, h / n - 0.016, 0.018, c(), { soft: 0.004 })); k.at({ p: [s * (w / 2 - 0.008), y, 0] }, () => k.board(0.018, h / n - 0.016, d - 0.02, c(), { soft: 0.004 })) } } for (const x of [-1, 1]) for (const z of [-1, 1]) k.at({ p: [x * (w / 2 - 0.05), h / 2, z * (d / 2 + 0.008)] }, () => k.board(0.075, h, 0.02, c(), { soft: 0.004 })); k.at({ p: [0, h + 0.002, 0] }, () => k.board(w, 0.022, d, c(), { soft: 0.005 })) }
/** A barrel with two hoops. */
export function barrel(k, r = 0.3, h = 0.8, colour = '#8d6340') { const S = 18; k.turned([[0, 0], [r * 0.82, 0], [r * 0.84, 0.01], [r, h * 0.5], [r * 0.84, h - 0.01], [r * 0.8, h], [r * 0.78, h - 0.03], [0, h - 0.03]], k.P('oak', q => { const i = floor((atan2(q[2], q[0]) / TAU + 1) * S) % S, w = 0.85 + 0.3 * ((i * 7) % 5) / 5; return hex(colour).map(v => v * w) }, { rough: 0.6, coat: 0.15 }), { sides: 36, per: 3 }); for (const y of [0.18, 0.82]) k.turned([[r * (0.91 + 0.02), h * y - 0.025], [r * 0.945, h * y - 0.02], [r * 0.945, h * y + 0.02], [r * 0.93, h * y + 0.025]], k.P('plain', '#3a3a3a', { rough: 0.5, metal: 0.6 }), { sides: 36, per: 1 }) }
/** Long flat things of cloth: a flag, a sail, an awning. place(u, v) as in kit.js. */
export const cloth = (g, place, a, b, colour, o = {}) => { g.from(place(0, 0), 0); g.sheet(place, a, b, typeof colour === 'function' ? colour : hex(colour), { thin: 0.5, tile: 1, velvet: 0.2, rough: 0.9, ...o }) }
void bar; void hypot; void min
