// SPDX-License-Identifier: Apache-2.0
// Fewer triangles over the same corners, piece by piece: a cup and a wall do not have the same measure.
//   const own = pieces(pos, idx)                  corners in the same place are one, and what hangs together is one piece
//   thin(list, own, { far, show, … })  → list     far: so many metres a corner may move
// Every corner that is left was there before, with its own paint and its own light; and none goes whose direction, paint or
// light one would miss.
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
// MODULES=<folder with node_modules: meshoptimizer>, else the workshop of the demos beside this checkout
const shop = process.env.MODULES ?? fileURLToPath(new URL('../../../../webgpu-demos/tools', import.meta.url)), from = name => import(pathToFileURL(join(shop, 'node_modules/meshoptimizer', name)).href)
export const { MeshoptSimplifier: simplifier } = await from('meshopt_simplifier.js'), { MeshoptEncoder: encoder } = await from('meshopt_encoder.js'); await simplifier.ready; await encoder.ready
const { hypot, max, min, round, PI } = Math, clamp = (x, a, b) => max(a, min(b, x))
// how far the direction of a corner, and its paint and light, may be from what was there: [this, by the width of the piece measured in moves; never less, never more]. SLIP: so many moves its picture may slip
const TURN = [2, 0.04, 0.6], SHADE = [0.3, 0.003, 0.2], SLIP = 2
export function pieces(pos, idx) {
  const n = pos.length / 3, first = new Map(), same = Uint32Array.from({ length: n }, (_, i) => i), P = Float32Array.from(pos), up = Uint32Array.from({ length: n }, (_, i) => i), of = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }, join = (a, b) => { a = of(a); b = of(b); if (a !== b) up[max(a, b)] = min(a, b) }
  for (let i = 0; i < n; i++) { const k = `${round(pos[i * 3] * 5e4)},${round(pos[i * 3 + 1] * 5e4)},${round(pos[i * 3 + 2] * 5e4)}`, f = first.get(k); if (f === undefined) first.set(k, i); else { join(i, f); same[i] = f; for (let a = 0; a < 3; a++) P[i * 3 + a] = P[f * 3 + a] } }
  for (let i = 0; i < idx.length; i += 3) { join(idx[i], idx[i + 1]); join(idx[i], idx[i + 2]) } const box = new Map(); for (const i of idx) { const r = of(i); let b = box.get(r); if (!b) box.set(r, b = [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]); for (let a = 0; a < 3; a++) { b[a] = min(b[a], P[i * 3 + a]); b[a + 3] = max(b[a + 3], P[i * 3 + a]) } }
  return { pos: P, of, box, same }
}
const cross = (P, l, i) => { const [a, b, c] = [l[i] * 3, l[i + 1] * 3, l[i + 2] * 3], u = [0, 1, 2].map(k => P[b + k] - P[a + k]), v = [0, 1, 2].map(k => P[c + k] - P[a + k]); return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] }
const skin = (list, P) => { let all = 0; for (let i = 0; i < list.length; i += 3) all += hypot(...cross(P, list, i)) / 2; return all }
// is it closed all round? A leaf and a cloth are not
const shut = (list, P) => { const s = [0, 0, 0]; let all = 0; for (let i = 0; i < list.length; i += 3) { const N = cross(P, list, i); all += hypot(...N); N.forEach((x, k) => { s[k] += x }) } return hypot(...s) < all * 0.05 }
// Edges that only one triangle has: there the piece ends. same: which corners are in one place
const ends = (list, same) => { const m = new Map(), o = [], W = 2 ** 26; for (let i = 0; i < list.length; i++) { const a = same[list[i]], b = same[list[i - i % 3 + (i + 1) % 3]]; if (a !== b) m.set(a * W + b, (m.get(a * W + b) ?? 0) + 1) } for (const [k, n] of m) { const a = Math.floor(k / W), b = k % W; if ((m.get(b * W + a) ?? 0) < n) o.push([a, b]) } return o }
// Triangles that look away from where their corners look: one sees through them. least: so large (twice its area) that it matters
const turned = (list, P, look, least) => { const o = []; for (let i = 0; i < list.length; i += 3) { const N = cross(P, list, i), l = hypot(...N), D = [0, 1, 2].map(k => look(list[i])[k] + look(list[i + 1])[k] + look(list[i + 2])[k]); if (l > least && N[0] * D[0] + N[1] * D[1] + N[2] * D[2] < -0.1 * l * hypot(...D)) o.push(i) } return o }
/** far: metres. show(i): what corner i shows besides its place: [the direction, [paint, roughness, light …], [its place in a picture]].
 *  lock(i): this corner stays (another list ends there too). keep(i): the piece with this corner stays as it is. least(i): when the piece with this corner is thinner than this it goes away. rough: how much more one may notice. thread: what is thinner than this may go away while it is thinned. */
export function thin(list, { pos, of, box, same }, { far, show, lock = null, keep = null, least = () => 0, rough = 1, thread = far * (rough > 1.9 ? 0.5 : 0.2) }) {
  const all = new Map(), out = []; for (let i = 0; i < list.length; i += 3) { const r = of(list[i]); let l = all.get(r); if (!l) all.set(r, l = []); l.push(list[i], list[i + 1], list[i + 2]) }
  for (const [r, l] of all) {
    if (keep?.(l[0])) { out.push(...l); continue }
    const b = box.get(r), side = [b[3] - b[0], b[4] - b[1], b[5] - b[2]].sort((p, q) => q - p), corners = [...new Set(l)], n = corners.length, held = Uint8Array.from(corners, v => lock?.(v) ? 1 : 0), slim = least(l[0]); if (!held.includes(1) && (side[1] < slim || side[0] < slim * 2.5)) continue
    const to = new Map(corners.map((v, i) => [v, i])), idx = Uint32Array.from(l, v => to.get(v)), P = new Float32Array(n * 3); corners.forEach((v, i) => { for (let a = 0; a < 3; a++) P[i * 3 + a] = pos[v * 3 + a] })
    const wide = side[1] / far * 0.8, shown = corners.map(show), slip = [0, 0]; for (let i = 0; i < l.length; i++) { const p = idx[i], q = idx[i - i % 3 + (i + 1) % 3]; slip[0] += hypot(...[0, 1, 2].map(a => P[p * 3 + a] - P[q * 3 + a])); slip[1] += hypot(...shown[p][2].map((v, a) => v - shown[q][2][a])) }
    const may = [...[TURN, SHADE].map(([k, least, most]) => clamp(k / wide, least, most) * rough), slip[1] ? SLIP * far * slip[1] / slip[0] * rough : 1]
    const at = new Float32Array(shown.flatMap(s => s.flatMap((l, j) => l.map(q => q / may[j])))), A = at.length / n, body = skin(idx, P), closed = shut(idx, P), fine = body / hypot(...side) / (closed ? PI : 1) < thread
    // what one can see at all keeps its body: when a rope, a bolt or a leaf has lost too much of its skin, it is done again with smaller moves
    // and it must not get holes: where it ends and did not end before, or where a triangle turned over, the corners round there are held and it is done again
    const one = Uint32Array.from(corners, v => same[v]), rim = new Set(ends(idx, one).flat()), look = i => shown[i][0], big = (far > 0.01 ? 450 : 80) * far * far /* from far away only a large one is to be seen */, long = ([a, b]) => hypot(...[0, 1, 2].map(k => P[a * 3 + k] - P[b * 3 + k])) > far * 8, good = !turned(idx, P, look, big).length, torn = l => [...ends(l, one).filter(([a, b]) => !(rim.has(a) && rim.has(b))).map(e => e.map(q => one.indexOf(q))).filter(long), ...good ? turned(l, P, look, big).map(i => [l[i], l[i + 1], l[i + 2]]) : []]
    const hold = c => { const mid = [0, 1, 2].map(a => c.reduce((s, i) => s + P[i * 3 + a], 0) / c.length), r = max(...c.map(i => hypot(...mid.map((m, a) => P[i * 3 + a] - m)))) * 1.06; for (let i = 0; i < n; i++) if (hypot(P[i * 3] - mid[0], P[i * 3 + 1] - mid[1], P[i * 3 + 2] - mid[2]) <= r) held[i] = 1 }
    let now; for (let k = 1, again = 0; ;) { now = simplifier.simplifyWithAttributes(idx, P, 3, at, A, new Array(A).fill(far * k / side[0]), held, 0, far * k, ['ErrorAbsolute', 'Permissive', 'Prune'])[0]; const holes = !fine && again < 8 ? torn(now) : []; if (holes.length) { again++; holes.forEach(hold); continue } if (fine || k < 0.02 || skin(now, P) > body * (closed ? 0.7 : 0.5)) break; k *= 0.6 }
    for (const i of now) out.push(corners[i])
  } return Uint32Array.from(out)
}
