// SPDX-License-Identifier: Apache-2.0
// A pair of wings, feather by feather: long ones that hang from the arm and fan out from the hand, two rows of short ones that cover where
// they begin, a soft front edge, and a gold plate with a heart that holds both. The tips go from cream to gold. Made by numbers, build time
// only, in the size of the model of packs/default. +y up, +z to the front: the wings lie behind the back.
import { TAU, all, curve, loft, mix, net, smooth, tube } from './things-model.mjs'
const { PI, cos, floor, hypot, max, min, sin } = Math
// the arm and the hand, from the root to where the last feather begins
const ARM = [[0.045, -0.085, -0.118], [0.1, 0.065, -0.13], [0.185, 0.255, -0.146], [0.3, 0.405, -0.16], [0.43, 0.472, -0.17], [0.55, 0.462, -0.176]], arm = t => curve(ARM, t)
// one feather: from a place, in a direction in the plane of the wing (0: outside, -PI/2: down), long, wide, how far it bends back towards the
// end, and which way it leans. Its rows are bent like its tip, so the border of a colour is a soft arch too
// cut: from far away it is only these rows, straight across, with a blunt end
function feather([x, y, z], way, long, wide, { bend = 0.03, roll = 0.2, rows = 9, cols = 4, cut = null, tips, under = false }) {
  const c = cos(way), s = sin(way), at = (u, v) => { const w = v * 2 - 1, e = min(u, cut ? 0.97 : 1), k = min(1, (cut ? 0.78 : 0.52) + 2.2 * u) * (u > 0.62 ? max(0, 1 - ((e - 0.62) / 0.38) ** 2.6) ** 0.5 : 1), half = wide / 2 * (0.86 + 0.14 * sin(u * PI)) * k, l = long * (u - (cut ? 0 : 0.075) * w * w * smooth(0.1, 0.8, u)), a = w * half + 0.02 * long * u * u, h = 0.22 * half * (1 - w * w) + 0.0016 * max(0, 1 - Math.abs(w) * 2.2) - bend * u * u; return [x + c * l - s * a, y + s * l + c * a, z - h + roll * a] }
  if (cut) { const n = cut.length - 1, grid = lift => (u, v) => { const f = u * n, i = min(n - 1, floor(f)), p = at(mix(cut[i], cut[i + 1], f - i), v); p[2] += lift; return p }, keep = (from, to) => u => { const i = floor(u * n), m = (cut[i] + cut[i + 1]) / 2; return m >= from && m < to }; return tips.flatMap(([name, from, to]) => [[name, loft(n, 1, grid(0), { out: [0, 0, -1], keep: keep(from, to) })], ...(under ? [[name, loft(n, 1, grid(0.0012), { out: [0, 0, 1], keep: keep(from, to) })]] : [])]) }
  const side = (back, name, from, to) => { const r = back ? rows : min(rows, 6), n = back ? cols : max(1, cols - 2); return [name, loft(r, n, back ? at : (u, v) => { const p = at(u, v); p[2] += 0.0012; return p }, { out: back ? [0, 0, -1] : [0, 0, 1], keep: u => u >= from && u < to })] }
  return tips.flatMap(([name, from, to]) => under ? [side(true, name, from, to), side(false, name, from, to)] : [side(true, name, from, to)])
}
const LONG = [['feather', 0, 0.67], ['cream', 0.67, 0.78], ['gold', 0.78, 1.01]], SHORT = [['feather', 0, 0.78], ['cream', 0.78, 1.01]], ALL = [['feather', 0, 1.01]], N = 17
// how the long feathers lie, t from the root to the hand: which way, how long
const fan = t => ({ way: mix(-1.52, -0.4, t ** 1.7), long: mix(0.19, 0.35, smooth(0, 0.5, t)) + 0.03 * sin(smooth(0.5, 1, t) * PI * 0.8) })
// all feathers of the right wing, for each of the three layers [rows, columns], or { cut }
function plumes(layers) {
  const [a, b, c] = layers.map(l => Array.isArray(l) ? { rows: l[0], cols: l[1] } : l), list = []; for (let i = 0; i < N; i++) { const t = i / (N - 1), p = arm(0.05 + 0.95 * t), { way, long } = fan(t); list.push(...feather([p[0], p[1], p[2] + 0.02 - 0.0022 * i], way, long, 0.09 - 0.013 * smooth(0.5, 1, t), { bend: 0.05, roll: 0.26, tips: LONG, ...a, under: true })) }
  for (let i = 0; i < 14; i++) { const t = (i + 0.35) / 14, p = arm(0.03 + 0.95 * t); list.push(...feather([p[0], p[1], p[2] - 0.009 - 0.0016 * i], mix(-1.44, -0.47, t ** 1.6), mix(0.14, 0.215, smooth(0, 0.6, t)), 0.086, { bend: 0.026, roll: 0.24, tips: SHORT, ...b })) }
  for (let i = 0; i < 12; i++) { const t = (i + 0.2) / 12, p = arm(0.02 + 0.94 * t); list.push(...feather([p[0], p[1], p[2] - 0.019 - 0.0012 * i], mix(-1.38, -0.55, t ** 1.5), mix(0.09, 0.125, smooth(0, 0.6, t)), 0.082, { bend: 0.014, roll: 0.22, tips: ALL, ...c })) } return list
}
const mirrored = m => ({ pos: m.pos.map((v, i) => i % 3 ? v : -v), nrm: m.nrm.map((v, i) => i % 3 ? v : -v), idx: m.idx.map((_, i) => m.idx[i - i % 3 + [0, 2, 1][i % 3]]) }), group = l => { const m = new Map(); for (const [n, s] of l) m.set(n, [...(m.get(n) ?? []), s]); return [...m].map(([n, s]) => [n, all(s)]) }, pair = l => [...l, ...l.map(([n, s]) => [n, mirrored(s)])]
export function wings() {
  // the front edge: a soft round line over where all of them begin, and a thin gold one along it
  const edge = (rows, cols) => tube(u => { const [x, y, z] = arm(u); return [x, y + 0.004, z - 0.004] }, u => { const k = mix(0.0235, 0.0095, u) * min(1, 0.35 + 6 * u); return [k * 1.05, k] }, rows, cols, { up: [0, 0, 1] }), line = (rows, cols = 5) => tube(u => { const [x, y, z] = arm(0.02 + 0.97 * u), e = arm(min(1, 0.03 + 0.97 * u)), d = [e[0] - x, e[1] - y], l = hypot(...d) || 1, k = mix(0.021, 0.009, u); return [x - d[1] / l * k, y + 0.004 + d[0] / l * k, z - 0.006] }, 0.0042, rows, cols, { up: [0, 0, 1] })
  // from far away: the same feathers, a few straight pieces each, so that they still lie like the slats of a blind
  const far = () => [...plumes([{ cut: [0, 0.76, 1], tips: [['feather', 0, 0.75], ['gold', 0.75, 1]] }, { cut: [0, 0.76, 1] }, { cut: [0, 1] }]), ['feather', edge(8, 3)], ['clasp', line(7, 3)]]
  // the plate between them, with a heart on it
  const heart = (x, y) => { const X = Math.abs(x) / 0.0235, Y = (y + 0.0035) / 0.0235; return (hypot(max(0, X - 0.02) * 0.94, Y - 0.62 * X ** 0.62) - 0.86) * 0.0235 }, plate = (x, y, z) => { const q = hypot(x / 0.112, (y + 0.06) / 0.07) - 1, d = q * 0.07, dome = z + 0.052 - 0.02 * max(0, 1 - (q + 1) ** 2), top = heart(x, y + 0.06), rim = 0.0055 * Math.exp(-(((d + 0.01) / 0.0055) ** 2)), h = -dome + 0.0 - rim - 0.0085 * smooth(0.0035, -0.0035, top); return max(d, h - 0.02, z + 0.012) }
  const rest = (a, b) => [['feather', edge(a, b)], ['clasp', line(a)]]
  return { many: [6600, 1900, 330], simple: [null, [...pair(group([...plumes([[5, 2], [4, 2], [2, 2]]), ...rest(9, 5)])), ['clasp', loft(3, 16, (u, v) => [0.111 * u * sin(v * TAU), -0.06 + 0.069 * u * cos(v * TAU), -0.075 + 0.024 * u ** 3], { out: [0, 0, -1] })]], [...pair(group(far())), ['clasp', all([-1, 1].map(s => loft(1, 9, (u, v) => [0.111 * u * sin(v * TAU), -0.06 + 0.069 * u * cos(v * TAU), s < 0 ? -0.075 + 0.024 * u : -0.05 + 0.002 * u], { out: [0, 0, s] })))]]], paints: { feather: { rgb: '#fbf8f1', rough: 0.55, kind: 'feather' }, cream: { rgb: '#f8e3ae', rough: 0.5, kind: 'feather' }, gold: { rgb: '#f0b93e', rough: 0.34, metal: 0.65 } }, parts: [...pair(group([...plumes([[9, 4], [7, 4], [6, 4]]), ...rest(18, 8)])), ['clasp', net(plate, [-0.13, -0.145, -0.13], [0.13, 0.025, 0.0], 0.0042)]] }
}
