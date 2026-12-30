// SPDX-License-Identifier: Apache-2.0
// Finds what would flicker. Two surfaces that look the same way and lie in the same plane fight for every point of the screen: when the eye
// moves they show as torn black and white blocks. This reads the shapes as the page gets them (public/assets), takes the triangles that lie
// nearer than APART to each other, cuts one with the other, and says where two that do not look the same cover the same place. No browser.
//   node web/tools/house/planes.mjs [rooms] [things] [tea,garage,hall-pool,top …]      all of it, or only some of it
//   import { among, rooms, things } from './planes.mjs'      (test/planes.test.mjs)
// What nobody can see does not count: a face that looks away from every place where the eye can be, or one with something else before it.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { HALLS } from '../../public/house/halls.js'
import { MARK } from '../../public/house/moves.js'
import { SIDES } from '../../public/house/plan.js'
import { STYLES } from '../../public/house/styles.js'
import { TOPS, unpack } from '../../public/house/unpack.js'
import { MeshoptDecoder } from '../../public/vendor/three/examples/jsm/libs/meshopt_decoder.module.js'
const { abs, max, min, floor, sqrt, hypot, sin, cos } = Math, ASSETS = new URL('../../public/assets/', import.meta.url), raw = name => { const b = readFileSync(new URL(name, ASSETS)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }
let APART = 0.0005 /* metres. What is farther apart stays apart: eye.js keeps the depth of the picture finer than a fifth of this */, LEAST = 0.001 /* so much of it, in square metres */, MUCH = 0.001 /* and so much of it in one plane */
const SAME = 0.9996 /* the cosine of 1.6 degrees */, CELL = 0.1, ROOM = 0.25, STEP = 0.006
// where the eye can be, seen from any point of a room (house/eye.js), with what a wide lens adds at the edges of the picture
const EYES = [-0.6, -0.2, 0.2, 0.55, 0.9, 1.25, 1.5].flatMap(a => [0.08, 0.3, 0.6, 0.95, 1.3].map(b => [sin(a) * cos(b), sin(b), cos(a) * cos(b)])), ROUND = Array.from({ length: 12 }, (_, i) => i * Math.PI / 6).flatMap(a => [0.08, 0.4, 0.8, 1.25].map(b => [sin(a) * cos(b), sin(b), cos(a) * cos(b)]))

/** All triangles of one part. lists: { name: { pos, idx, look(i) → [day, evening, colour] of a corner, mark(i), both: is it seen from both sides, own: is it a picture } } */
function soup(name, lists, eyes, cell = CELL) {
  let most = 0; for (const l of Object.values(lists)) most += l.idx.length / 3 * (l.both ? 2 : 1); const S = { name, eyes, cell, n: 0, p: new Float32Array(most * 9), q: new Float32Array(most * 3), size: new Float32Array(most), of: new Uint16Array(most), mark: new Uint8Array(most), at: new Uint32Array(most), piece: new Uint32Array(most), lists: Object.values(lists), names: Object.keys(lists) }, box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; let first = 0
  S.lists.forEach((l, k) => {
    const { pos, idx, both } = l, piece = pieces(l), n = idx.length
    for (let t = 0; t < n; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const w = hypot(x, y, z); if (w < 1e-5 /* a twentieth of a square centimetre */) continue; x /= w; y /= w; z /= w
      for (let s = 0; s < (both ? 2 : 1); s++) { const i = S.n++, [B, C] = s ? [c, b] : [b, c]; for (let k = 0; k < 3; k++) { S.p[i * 9 + k] = pos[a + k]; S.p[i * 9 + 3 + k] = pos[B + k]; S.p[i * 9 + 6 + k] = pos[C + k]; box[k] = min(box[k], pos[a + k], pos[b + k], pos[c + k]); box[k + 3] = max(box[k + 3], pos[a + k], pos[b + k], pos[c + k]) } S.q[i * 3] = s ? -x : x; S.q[i * 3 + 1] = s ? -y : y; S.q[i * 3 + 2] = s ? -z : z; S.size[i] = max(hypot(ux, uy, uz), hypot(vx, vy, vz), hypot(ux - vx, uy - vy, uz - vz)); S.of[i] = k; S.mark[i] = l.mark?.(idx[t]) ?? 0; S.at[i] = t; S.piece[i] = first + piece[idx[t]] }
    } first += pos.length / 3
  }); S.box = box; return S
}
// which corners hang together: the smallest number of a corner of the same piece
function pieces({ pos, idx }) {
  const n = pos.length / 3, up = new Uint32Array(n), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }, size = 1 << Math.ceil(Math.log2(n * 2 + 2)), table = new Int32Array(size).fill(-1), join = (a, b) => { a = top(a); b = top(b); if (a < b) up[b] = a; else up[a] = b }
  for (let i = 0; i < n; i++) { up[i] = i; const x = Math.round(pos[i * 3] * 5e3), y = Math.round(pos[i * 3 + 1] * 5e3), z = Math.round(pos[i * 3 + 2] * 5e3); let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1); for (;;) { const j = table[h]; if (j < 0) { table[h] = i; break } if (abs(pos[j * 3] - pos[i * 3]) + abs(pos[j * 3 + 1] - pos[i * 3 + 1]) + abs(pos[j * 3 + 2] - pos[i * 3 + 2]) < 3e-4) { up[i] = top(j); break } h = (h + 1) & (size - 1) } }
  for (let t = 0; t < idx.length; t += 3) { join(idx[t], idx[t + 1]); join(idx[t], idx[t + 2]) } for (let i = 0; i < n; i++) up[i] = top(i); return up
}
// the triangles by where they are: for each of the six ways a face can look (the axis that it looks along most), squares of CELL metres
const GRID = 1 << 13, way = (q, i) => { const x = q[i * 3], y = q[i * 3 + 1], z = q[i * 3 + 2], a = abs(x), b = abs(y), c = abs(z); return b >= a && b >= c ? y > 0 ? 2 : 3 : a >= c ? x > 0 ? 0 : 1 : z > 0 ? 4 : 5 }
function flat(S) {
  if (S.flat) return S.flat; const { cell: CELL } = S, out = Array.from({ length: 6 }, () => new Map()), sees = [0, 1, 2, 3, 4, 5].map(g => S.eyes.some(e => (g & 1 ? -1 : 1) * e[g >> 1] > -0.35)); for (let i = 0; i < S.n; i++) {
    const g = way(S.q, i); if (!sees[g] || !S.eyes.some(e => S.q[i * 3] * e[0] + S.q[i * 3 + 1] * e[1] + S.q[i * 3 + 2] * e[2] > 0.04)) continue; const u = (g >> 1) === 0 ? 1 : 0, v = (g >> 1) === 2 ? 1 : 2, p = i * 9, U = [S.p[p + u], S.p[p + 3 + u], S.p[p + 6 + u]], V = [S.p[p + v], S.p[p + 3 + v], S.p[p + 6 + v]], a = floor(min(...U) / CELL), b = floor(max(...U) / CELL), c = floor(min(...V) / CELL), d = floor(max(...V) / CELL), big = (b - a) * (d - c) > 12, turn = (U[1] - U[0]) * (V[2] - V[0]) - (V[1] - V[0]) * (U[2] - U[0]) > 0 ? 1 : -1
    for (let x = a; x <= b; x++) for (let y = c; y <= d; y++) { if (big && apart(U, V, turn, x * CELL, y * CELL, CELL)) continue; const k = (x + GRID / 2) * GRID + y + GRID / 2, l = out[g].get(k); if (l) l.push(i); else out[g].set(k, [i]) }
  } return S.flat = out
}
// is a square on the outer side of one edge of a triangle?
const apart = (U, V, turn, x, y, CELL) => { for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, a = (V[i] - V[j]) * turn, b = (U[j] - U[i]) * turn, far = a * ((a > 0 ? x + CELL : x) - U[i]) + b * ((b > 0 ? y + CELL : y) - V[i]); if (far < 0) return true } return false }
// what two triangles have in common, on the plane of the first one, as far as the second is not farther away than APART: [square metres, middle, how far away]
function common(A, i, B, j, g) {
  const u = (g >> 1) === 0 ? 1 : 0, v = (g >> 1) === 2 ? 1 : 2, w = 3 - u - v, P = A.p, Q = B.p, a = i * 9, b = j * 9, n = [A.q[i * 3], A.q[i * 3 + 1], A.q[i * 3 + 2]], m = [B.q[j * 3], B.q[j * 3 + 1], B.q[j * 3 + 2]]; let l = [0, 3, 6].map(k => [P[a + k + u], P[a + k + v]]); const T = [0, 3, 6].map(k => [Q[b + k + u], Q[b + k + v]]), turn = (T[1][0] - T[0][0]) * (T[2][1] - T[0][1]) - (T[1][1] - T[0][1]) * (T[2][0] - T[0][0]) > 0 ? 1 : -1
  const cut = f => { const o = []; for (let k = 0; k < l.length; k++) { const p = l[k], q = l[(k + 1) % l.length], x = f(p), y = f(q); if (x >= 0) o.push(p); if ((x >= 0) !== (y >= 0)) { const t = x / (x - y); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]) } } l = o }
  for (let k = 0; k < 3 && l.length; k++) { const p = T[k], q = T[(k + 1) % 3]; cut(r => ((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) * turn) } if (l.length < 3) return null
  const high = ([x, y]) => P[a + w] - (n[u] * (x - P[a + u]) + n[v] * (y - P[a + v])) / n[w], far = r => { const o = []; o[u] = r[0]; o[v] = r[1]; o[w] = high(r); return (o[0] - Q[b]) * m[0] + (o[1] - Q[b + 1]) * m[1] + (o[2] - Q[b + 2]) * m[2] }
  cut(r => APART - far(r)); if (l.length > 2) cut(r => APART + far(r)); if (l.length < 3) return null; let s = 0, x = 0, y = 0; for (let k = 1; k + 1 < l.length; k++) { const t = abs((l[k][0] - l[0][0]) * (l[k + 1][1] - l[0][1]) - (l[k][1] - l[0][1]) * (l[k + 1][0] - l[0][0])) / 2; s += t; x += t * (l[0][0] + l[k][0] + l[k + 1][0]) / 3; y += t * (l[0][1] + l[k][1] + l[k + 1][1]) / 3 } if (s < 1e-7) return null
  const c = [x / s, y / s], o = []; o[u] = c[0]; o[v] = c[1]; o[w] = high(c); return [s / abs(n[w]), o, far(c)]
}
// how a triangle looks: what its three corners have in common, and what it is made of
const look = (S, i) => { const l = S.lists[S.of[i]], t = S.at[i], of = [0, 1, 2].map(k => l.look(l.idx[t + k])); return { all: of[0].all.map((_, k) => (of[0].all[k] + of[1].all[k] + of[2].all[k]) / 3), kind: of[0].kind, ink: of[0].ink, own: l.own } }
const differ = (a, b) => a.own || b.own || a.kind !== b.kind ? 1 : a.all.reduce((most, x, k) => max(most, abs(x - b.all[k]) / max(x, b.all[k], 0.03)), 0)
// two parts (or one with itself): every two pieces that share a place
function pairs(A, B, out) {
  const F = flat(A), G = flat(B), self = A === B, { cell: CELL } = A; for (let g = 0; g < 6; g++) for (const [k, l] of F[g]) {
    const r = G[g].get(k); if (!r) continue; const u = (g >> 1) === 0 ? 1 : 0, v = (g >> 1) === 2 ? 1 : 2, cx = floor(k / GRID) - GRID / 2, cy = k % GRID - GRID / 2
    for (let s = 0; s < l.length; s++) { const i = l[s], a = i * 9, x = A.q[i * 3], y = A.q[i * 3 + 1], z = A.q[i * 3 + 2]; for (let t = self ? s + 1 : 0; t < r.length; t++) {
      const j = r[t]; if (x * B.q[j * 3] + y * B.q[j * 3 + 1] + z * B.q[j * 3 + 2] < SAME) continue; const b = j * 9; if (abs((B.p[b] - A.p[a]) * x + (B.p[b + 1] - A.p[a + 1]) * y + (B.p[b + 2] - A.p[a + 2]) * z) > APART + 0.03 * (B.size[j] + A.size[i])) continue
      // (once for each two of them: in the square where what they share begins)
      if (floor(max(min(A.p[a + u], A.p[a + 3 + u], A.p[a + 6 + u]), min(B.p[b + u], B.p[b + 3 + u], B.p[b + 6 + u])) / CELL) !== cx || floor(max(min(A.p[a + v], A.p[a + 3 + v], A.p[a + 6 + v]), min(B.p[b + v], B.p[b + 3 + v], B.p[b + 6 + v])) / CELL) !== cy) continue
      if (A.lists[A.of[i]].both && B.lists[B.of[j]].both) continue; const c = common(A, i, B, j, g); if (!c) continue; const p = look(A, i), q = look(B, j), d = differ(p, q); if (d < 0.12) continue
      const key = `${A.piece[i]} ${B.piece[j]}`, e = out.get(key) ?? { A, B, area: 0, at: [0, 0, 0], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], apart: 0, n: [x, y, z], inks: [p.ink, q.ink], marks: [A.mark[i], B.mark[j]], names: [A.names[A.of[i]], B.names[B.of[j]]], differ: 0, spots: [] }; if (!e.area) out.set(key, e); e.area += c[0]; e.apart += c[0] * c[2]; e.differ = max(e.differ, d); for (let k = 0; k < 3; k++) { e.at[k] += c[1][k] * c[0]; e.lo[k] = min(e.lo[k], c[1][k]); e.hi[k] = max(e.hi[k], c[1][k]) } e.spots.push(c)
    } }
  }
}
const NONE = new Set()
// ---- does anybody see it? A line from the place to where the eye can be: free, if nothing that shows its face to the eye is in the way
function room(S) {
  if (S.room) return S.room; const o = S.room = new Map(); for (let i = 0; i < S.n; i++) { const p = i * 9, lo = [0, 1, 2].map(k => floor(min(S.p[p + k], S.p[p + 3 + k], S.p[p + 6 + k]) / ROOM)), hi = [0, 1, 2].map(k => floor(max(S.p[p + k], S.p[p + 3 + k], S.p[p + 6 + k]) / ROOM)); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = ((x + 512) * 1024 + y + 512) * 1024 + z + 512, l = o.get(k); if (l) l.push(i); else o.set(k, [i]) } } return o
}
function hits(S, i, p, d) { const a = i * 9, P = S.p, n = i * 3, s = S.q[n] * d[0] + S.q[n + 1] * d[1] + S.q[n + 2] * d[2]; if (s < 0.02) return false; const t = ((P[a] - p[0]) * S.q[n] + (P[a + 1] - p[1]) * S.q[n + 1] + (P[a + 2] - p[2]) * S.q[n + 2]) / s; if (t < 0) return false; const x = p[0] + d[0] * t, y = p[1] + d[1] * t, z = p[2] + d[2] * t; for (let k = 0; k < 3; k++) { const u = a + k * 3, v = a + (k + 1) % 3 * 3, ex = P[v] - P[u], ey = P[v + 1] - P[u + 1], ez = P[v + 2] - P[u + 2], wx = x - P[u], wy = y - P[u + 1], wz = z - P[u + 2]; if ((ey * wz - ez * wy) * S.q[n] + (ez * wx - ex * wz) * S.q[n + 1] + (ex * wy - ey * wx) * S.q[n + 2] < 0) return false } return true }
function free(set, p, d, gone) {
  const lo = set[0].box.map((_, k) => k < 3 ? min(...set.map(S => S.box[k])) : max(...set.map(S => S.box[k]))), c = p.map(v => floor(v / ROOM)), s = d.map(v => v > 0 ? 1 : -1), next = d.map((v, k) => abs(v) < 1e-9 ? Infinity : ((c[k] + (v > 0 ? 1 : 0)) * ROOM - p[k]) / v), add = d.map(v => abs(v) < 1e-9 ? Infinity : ROOM / abs(v))
  for (let n = 0; n < 400; n++) { for (let k = 0; k < 3; k++) if (s[k] > 0 ? c[k] * ROOM > lo[k + 3] : (c[k] + 1) * ROOM < lo[k]) return true; const key = ((c[0] + 512) * 1024 + c[1] + 512) * 1024 + c[2] + 512; for (const S of set) for (const i of room(S).get(key) ?? []) if (!S.lists[S.of[i]].thin && !gone.has(S.mark[i]) && hits(S, i, p, d)) return false; const k = next[0] < next[1] ? next[0] < next[2] ? 0 : 2 : next[1] < next[2] ? 1 : 2; c[k] += s[k]; next[k] += add[k] } return true
}
function seen(e, set) { const { gone = NONE } = set; if (e.marks.some(m => gone.has(m))) return 0; const l = e.spots.toSorted((a, b) => b[0] - a[0]).slice(0, 7); let n = 0; for (const [, p] of l) { const q = p.map((v, k) => v + e.n[k] * STEP); if (e.A.eyes.some(d => d[0] * e.n[0] + d[1] * e.n[1] + d[2] * e.n[2] > 0.04 && free(set, q, d, gone))) n++ } return n / l.length }
// all pairs of the parts of these sets, each pair once. What lies in one plane counts together: a hundred small tiles are as bad as one large board
function search(sets, tell) {
  const done = new Map(), found = [], sum = l => l.reduce((a, e) => a + e.area, 0); for (const set of sets) set.forEach((A, i) => { for (const B of set.slice(i)) { const key = `${A.name} ${B.name}`; if (!done.has(key)) done.set(key, { A, B, sets: [] }); done.get(key).sets.push(set) } })
  for (const { A, B, sets } of done.values()) {
    const out = new Map(), planes = new Map(); pairs(A, B, out); for (const e of out.values()) if (e.area >= LEAST) { const g = way(e.n, 0), k = `${g} ${e.names} ${Math.round(e.at[g >> 1] / e.area * 50)}`; if (planes.has(k)) planes.get(k).push(e); else planes.set(k, [e]) }
    for (const l of planes.values()) { if (sum(l) < MUCH) continue; const left = l.filter(e => { let k = 0; for (const set of sets) if ((k = max(k, seen(e, set))) > 0) break; return e.area * k >= LEAST }), all = sum(left); if (left.length && all >= MUCH) for (const e of left) found.push({ where: tell, parts: A === B ? A.name : `${A.name} + ${B.name}`, lists: e.names, at: e.at.map(v => +(v / e.area).toFixed(3)), size: e.hi.map((v, a) => +(v - e.lo[a]).toFixed(2)), area: +(e.area * 1e4).toFixed(0), all: +(all * 1e4).toFixed(0), apart: +(e.apart / e.area * 1000).toFixed(1), looks: 'right left up down front back'.split(' ')[way(e.n, 0)], inks: e.inks, differ: +e.differ.toFixed(2) }) }
  } return found.sort((a, b) => b.all - a.all || b.area - a.area)
}

// ---- the house: every kind of floor as the page puts it together (plan.js: partsOf), the garden on the roof, the ground
const hex = (...c) => '#' + c.map(v => max(0, min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
const lists = (o, rich, tiny) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'roof').map(([k, l]) => { const { all, wide, nrm } = l, light = (i, a, c) => (all[i * wide + 8 + a * 4 + c] / 255) ** 2 * TOPS[a]; return [k, { pos: l.pos, idx: tiny && l.tiny || l.idx, both: k === 'leaf', own: k === 'print', mark: i => nrm[i * 4 + 3], look: i => { const c = [0, 1, 2].map(k => (all[i * wide + k] / 255) ** 2); return { all: [...c.map((v, k) => v * (light(i, 0, k) + light(i, 1, k) * 0.5)), ...c.map((v, k) => v * light(i, 2, k))], kind: `${nrm[i * 4 + 3]} ${rich && k !== 'floor' ? Math.round(all[i * wide + 4] / 17) : 0}`, ink: hex(all[i * wide], all[i * wide + 1], all[i * wide + 2]) } } }] }))
// what the page does not draw in a room (paint.js: gone)
const hidden = set => { const l = STYLES[set.find(n => STYLES[n])]?.look; return new Set([...(l?.rug === null ? [MARK.rugA, MARK.rugB, MARK.fringe] : []), ...(l?.tiles === false ? [MARK.tiles] : [])]) }
export const SETS = () => [...SIDES.map((_, i) => ['base', 'desks', 'calm', `side${i}`]), ...Object.keys(STYLES).map(s => ['base', 'desks', s]), ...Object.keys(HALLS).map(h => ['base', `hall-${h}`]), ['top']]
/** Every part as it is seen from close by (near), from far away (few), and in a tall house (tiny: fewer triangles over the same corners). Gives a list of { where, parts, at [m], size [m], area [cm²], apart [mm], … }, the largest first. */
export async function rooms({ only = null, lods = ['near', 'few', 'tiny'], apart = 0.0005, least = 0.001, much = least } = {}) {
  [APART, LEAST, MUCH] = [apart, least, much]; const out = []; for (const lod of lods) {
    const rich = lod === 'near', parts = new Map(), core = rich ? {} : await unpack(raw('house/few.bin'), false), of = async name => { if (!parts.has(name)) { const file = `house/${name}-${rich ? lod : 'few'}.bin`, o = core[name] ?? (existsSync(new URL(file, ASSETS)) ? (await unpack(raw(file), rich))[name] : null); parts.set(name, o && soup(name, lists(o, rich, lod === 'tiny'), EYES, name === 'ground' ? 2 : CELL)) } return parts.get(name) }
    const sets = []; for (const set of [...SETS(), ...(rich ? [] : [['ground'], ['cabin'], ['cap']])]) { if (only && !set.some(n => only.includes(n))) continue; const l = []; for (const n of set) { const S = await of(n); if (S) l.push(S) } l.gone = hidden(set); if (l.length) sets.push(l) } out.push(...search(sets, lod))
  } return out
}
/** The same for shapes that somebody makes: { name: { pos, idx, look(i) → { all: [...], kind, ink } } } (test/planes.test.mjs). */
export const among = (lists, name = 'these') => { [APART, LEAST, MUCH] = [0.0005, 0.001, 0.001]; return search([[soup(name, lists, EYES)]], name) }
// ---- the furniture of the rooms of one's own (home/things.js): each thing by itself, from all sides
/** The same for the furniture of the rooms of one's own (home/things.js). */
export async function things({ only = null, apart = 0.0005, least = 0.001, much = least } = {}) {
  [APART, LEAST, MUCH] = [apart, least, much]; await MeshoptDecoder.ready; const out = []; for (const file of readdirSync(new URL('home/', ASSETS)).filter(f => f.endsWith('.bin') && (!only || only.includes(f.slice(0, -4))))) {
    const all = new Uint8Array(raw('home/' + file)), n = new DataView(all.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + n))), body = all.subarray(4 + n), [at, long, stride, count] = head.corners, u = new Uint8Array(count * stride); MeshoptDecoder.decodeVertexBuffer(u, count, stride, body.subarray(at, at + long)); const V = new DataView(u.buffer), pos = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) for (let a = 0; a < 3; a++) pos[i * 3 + a] = head.lo[a] + V.getUint16(i * 24 + a * 2, true) * head.step
    const own = Object.fromEntries(head.groups.map(([part, clear, [from, size, many]], k) => { const o = new Uint8Array(many * 4); MeshoptDecoder.decodeIndexBuffer(o, many, 4, body.subarray(from, from + size)); const l = { pos, idx: new Uint32Array(o.buffer), thin: !!clear, look: i => { const c = [0, 1, 2].map(a => (u[i * 24 + 12 + a] / 255) ** 2), open = u[i * 24 + 6] / 255; return { all: c.map(v => v * (0.3 + 0.7 * open)), kind: String(u[i * 24 + 16]), ink: hex(u[i * 24 + 12], u[i * 24 + 13], u[i * 24 + 14]) } } }; return [`${part}.${k}${clear ? ' clear' : ''}`, l] }))
    out.push(...search([[soup(file.slice(0, -4), own, ROUND)]], 'home'))
  } return out
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t = performance.now(), all_ = process.argv.slice(2), far = +(all_.find(a => a.startsWith('--apart='))?.slice(8) ?? APART), args = all_.filter(a => !a.startsWith('--')), what = args.filter(a => a === 'rooms' || a === 'things'), names = args.filter(a => !what.includes(a)).flatMap(a => a.split(',')), only = names.length ? names : null, all = [...(!what.length || what.includes('rooms') ? await rooms({ only, apart: far }) : []), ...(!what.length || what.includes('things') ? await things({ only, apart: far }) : [])]
  for (const e of all) console.log(`${e.where.padEnd(4)} ${e.parts.padEnd(18)} ${String(e.area).padStart(6)} cm²  at ${e.at.join(' ').padEnd(22)} ${e.size.join(' x ').padEnd(20)} looks ${e.looks.padEnd(5)} ${String(e.apart).padStart(5)} mm  ${e.lists.join(' on ')}  ${e.inks.join(' ')}  ${e.differ}`); console.log(`${all.length} places, ${((performance.now() - t) / 1000).toFixed(1)} s`)
}
