// SPDX-License-Identifier: Apache-2.0
// Fewer triangles over the same corners, for the padel club on phones (padel-thin.mjs, padel-whale.mjs).
//   const own = pieces(pos, idx)                          corners in the same place are one, and what hangs together is one piece
//   fewer(list, own, far, show, rough) → Uint32Array      far(i): so many metres corner i may move. show(i): what it shows besides its place:
//                                                         [the direction, [paint, light, …], [its place in the picture of the wood]]
//   packed(list) → bytes                                  as the page's pack() reads them (engine/load.js: order([at, long, count]))
// Every corner that is left was there before, with its own paint and its own light; and none goes whose direction, paint or light one would
// miss. Each piece is thinned by itself: a cable of six millimetres and a deck of forty metres do not have the same measure.
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const shop = process.env.MODULES ?? fileURLToPath(new URL('../../../../webgpu-demos/tools', import.meta.url)), from = name => import(pathToFileURL(join(shop, 'node_modules/meshoptimizer', name)).href)
const { MeshoptSimplifier: simplifier } = await from('meshopt_simplifier.js'), { MeshoptEncoder: encoder } = await from('meshopt_encoder.js'); await simplifier.ready; await encoder.ready
const { hypot, max, min, round } = Math, clamp = (x, a, b) => max(a, min(b, x))
/** So much of a point on the screen a corner may move: what its place may lose is reckoned in this. */
export const POINT = 0.8
// How far the direction of a corner, and its paint and light, may be from what was there: [this, by the width of the piece in points; never
// less, never more]. On a plank that is wide on the screen one sees a little of it, on a bolt not even much. SLIP: so many points its picture
// (the wood, the leaf) may slip. Chosen by eye: with four times as much single planks are darker and the arches have streaks
const TURN = [2, 0.04, 0.6], SHADE = [0.3, 0.003, 0.2], SLIP = 2
export function pieces(pos, idx) {
  const n = pos.length / 3, first = new Map(), P = Float32Array.from(pos), up = Uint32Array.from({ length: n }, (_, i) => i), of = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }, join = (a, b) => { a = of(a); b = of(b); if (a !== b) up[max(a, b)] = min(a, b) }
  for (let i = 0; i < n; i++) { const k = `${round(pos[i * 3] * 5e4)},${round(pos[i * 3 + 1] * 5e4)},${round(pos[i * 3 + 2] * 5e4)}`, f = first.get(k); if (f === undefined) first.set(k, i); else { join(i, f); for (let a = 0; a < 3; a++) P[i * 3 + a] = P[f * 3 + a] } }
  for (let i = 0; i < idx.length; i += 3) { join(idx[i], idx[i + 1]); join(idx[i], idx[i + 2]) } const box = new Map(); for (const i of idx) { const r = of(i); let b = box.get(r); if (!b) box.set(r, b = [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]); for (let a = 0; a < 3; a++) { b[a] = min(b[a], P[i * 3 + a]); b[a + 3] = max(b[a + 3], P[i * 3 + a]) } }
  return { pos: P, of, box }
}
const skin = (list, P) => { let all = 0; for (let i = 0; i < list.length; i += 3) { const [a, b, c] = [list[i] * 3, list[i + 1] * 3, list[i + 2] * 3], u = [0, 1, 2].map(k => P[b + k] - P[a + k]), v = [0, 1, 2].map(k => P[c + k] - P[a + k]); all += hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2 } return all }
// is it closed all round? A leaf and a cloth are not
const shut = (list, P) => { const s = [0, 0, 0]; let all = 0; for (let i = 0; i < list.length; i += 3) { const [a, b, c] = [list[i] * 3, list[i + 1] * 3, list[i + 2] * 3], u = [0, 1, 2].map(k => P[b + k] - P[a + k]), v = [0, 1, 2].map(k => P[c + k] - P[a + k]), N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; all += hypot(...N); N.forEach((x, k) => { s[k] += x }) } return hypot(...s) < all * 0.05 }
export function fewer(list, { pos, of, box }, far, show, rough = 1) {
  const all = new Map(), out = []; for (let i = 0; i < list.length; i += 3) { const r = of(list[i]); let l = all.get(r); if (!l) all.set(r, l = []); l.push(list[i], list[i + 1], list[i + 2]) }
  for (const [r, l] of all) {
    const corners = [...new Set(l)], n = corners.length, to = new Map(corners.map((v, i) => [v, i])), idx = Uint32Array.from(l, v => to.get(v)), P = new Float32Array(n * 3); corners.forEach((v, i) => { for (let a = 0; a < 3; a++) P[i * 3 + a] = pos[v * 3 + a] }); const move = corners.map(far), lo = min(...move), hi = max(...move)
    // How many points wide is the piece on the screen? What counts is its second longest side: a rail is long, and yet it is thin.
    // slip: metres in its shape, and metres in its picture
    const b = box.get(r), side = [b[3] - b[0], b[4] - b[1], b[5] - b[2]].sort((p, q) => q - p), wide = side[1] / lo * POINT, shown = corners.map(show), slip = [0, 0]; for (let i = 0; i < l.length; i++) { const p = idx[i], q = idx[i - i % 3 + (i + 1) % 3]; slip[0] += hypot(...[0, 1, 2].map(a => P[p * 3 + a] - P[q * 3 + a])); slip[1] += hypot(...shown[p][2].map((v, a) => v - shown[q][2][a])) }
    const may = [...[TURN, SHADE].map(([k, least, most]) => clamp(k / wide, least, most) * rough), slip[1] ? SLIP * lo * slip[1] / slip[0] * rough : 1]
    // (a difference of 1 in any of these numbers shall be as bad as a corner that moved as far as it may. The simplifier takes them times the
    // longest side of the piece)
    const at = new Float32Array(shown.flatMap(s => s.flatMap((l, j) => l.map(q => q / may[j])))), A = at.length / n, lock = new Uint8Array(n), body = skin(idx, P), closed = shut(idx, P), thin = body / hypot(...side) / (closed ? Math.PI : 1) < lo * (rough > 1.9 ? 0.5 : 0.2)
    // In steps: first all corners by the least that any may move, then those that may move further. And what one can see at all keeps its
    // body: when a rope, a bolt or a leaf has lost too much of its skin, it is done again with smaller moves.
    let now; for (let k = 1; ; k *= 0.6) { now = idx; for (let e = lo; ; e *= 1.6) { for (let i = 0; i < n; i++) lock[i] = move[i] < e * 0.999 ? 1 : 0; now = simplifier.simplifyWithAttributes(now, P, 3, at, A, new Array(A).fill(e * k / side[0]), lock, 0, e * k, ['ErrorAbsolute', 'Permissive', 'Prune'])[0].slice(); if (e * 1.6 > hi) break } if (thin || k < 0.02 || skin(now, P) > body * (closed ? 0.7 : 0.5)) break }
    for (const i of now) out.push(corners[i])
  } return Uint32Array.from(out)
}
/** Each triangle begins with its lowest corner, and they lie in the order of those: neighbours in the list are neighbours in the shape. */
export function sorted(list) { const t = []; for (let i = 0; i < list.length; i += 3) { const [a, b, c] = [list[i], list[i + 1], list[i + 2]]; t.push(a < b && a < c ? [a, b, c] : b < c ? [b, c, a] : [c, a, b]) } return Uint32Array.from(t.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]).flat()) }
export const packed = list => { const u = sorted(list); return encoder.encodeIndexBuffer(new Uint8Array(u.buffer), u.length, 4).slice() }
/** For the log: how many triangles each of these lists has. */
export const told = (name, ...lists) => console.log(name.padEnd(12) + lists.map(l => String(l.length / 3).padStart(7)).join(''))
