// SPDX-License-Identifier: Apache-2.0
// Finds what the eye would find, only faster: where a thing cuts through a body, where it floats beside it, and which two things want the
// same place. Nothing is drawn: the page's own classes dress the bodies in node.
//   node web/clubs/tools/things-cuts.mjs [ids or bodies]      a list, the worst first
//   under(things, robot, id) → { deep, share, at }            how deep (metres) a part of its OUTSIDE lies under the skin, and how much of it
//   loose(things, robot, id) → { n, at }                      parts that touch neither the body nor another part
//   cells(things, robot, id) → Set                            the little cubes its outside goes through: two things share few of them
import { fileURLToPath } from 'node:url'
import { BODIES, page, stage } from '../test/things-room.mjs'
const { atan2, floor, hypot, max, min } = Math, STEP = 0.016, AWAY = 0.35
const { skin, top } = await page('club/things-fit.js')
// the corners of a thing in its finest shape, on the standing body: place, direction, bone
export function corners(things, robot, id) {
  const p = things.piece(robot, id); if (!p) return []; const out = []; for (const part of p.parts) { const seen = new Set(part.order[0]); for (const i of seen) out.push({ p: [part.pos[i * 3], part.pos[i * 3 + 1], part.pos[i * 3 + 2]], n: [part.nrm[i * 3], part.nrm[i * 3 + 1], part.nrm[i * 3 + 2]], bone: part.joints?.[i * 4] ?? 0 }) } return out
}
// how far a place is under the skin of the head and trunk, straight to the nearest skin (about); below 0: outside
export function depth(body, [x, y, z]) {
  if (y > top(body) || y < body.low) return -1; const a = atan2(x, z), r = hypot(x, z), e = 0.01, d = skin(body, y, a) - r, slope = (skin(body, min(top(body), y + e), a) - skin(body, max(body.low, y - e), a)) / (2 * e); return d / hypot(1, slope)
}
const trunk = (things, robot) => { const b = things.body(robot), names = Object.entries(b.number); return new Set([...names.filter(([n]) => n === 'body' || n === 'root').map(([, i]) => i), 14]) } // (14: the bone of the hats)
export function under(things, robot, id) {
  if (things.book[id].slot === 'shirt') return { deep: -1, share: 0, at: null } // (cut out of the skin itself)
  const body = things.body(robot), on = trunk(things, robot); let deep = -1, at = null, bad = 0, all = 0
  for (const { p, n, bone } of corners(things, robot, id)) { if (!on.has(bone)) continue; const r = hypot(p[0], p[2]) || 1; if ((n[0] * p[0] + n[2] * p[2]) / r < AWAY) continue; all++; const d = depth(body, p); if (d > 0.002) bad++; if (d > deep) { deep = d; at = p } } return { deep, share: all ? bad / all : 0, at }
}
// loose parts: corners that no triangle joins. Each has to come near the body, or near another part that does (near: in the next cube)
const SIDE = 0.022, cube = (x, y, z) => (floor(x / SIDE) + 256) * 262144 + (floor(y / SIDE) + 256) * 512 + floor(z / SIDE) + 256, AROUND = Array.from({ length: 27 }, (_, i) => (i % 3 - 1) * 262144 + ((i / 3 | 0) % 3 - 1) * 512 + (i / 9 | 0) - 1), near = (set, c) => AROUND.some(d => set.has(c + d))
// every cube a triangle goes through (about: points on it, closer together than a cube is wide)
const over = (put, a, b, c) => { const n = 1 + floor(max(hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])) / SIDE); for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; put(cube(a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, a[2] * w + b[2] * u + c[2] * v)) } }
export function loose(things, robot, id) {
  const body = things.body(robot), p = things.piece(robot, id); if (!p) return { n: 0, at: null }; const parts = [], all = new Set(body.cubes ??= new Set(Array.from({ length: body.pos.length / 3 }, (_, i) => cube(body.pos[i * 3], body.pos[i * 3 + 1], body.pos[i * 3 + 2]))))
  for (const part of p.parts) {
    const at3 = i => [part.pos[i * 3], part.pos[i * 3 + 1], part.pos[i * 3 + 2]], key = new Map(), up = [], find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }, own = i => { const k = at3(i).map(v => Math.round(v * 2000)).join(); let j = key.get(k); if (j === undefined) { key.set(k, j = up.length); up.push(j) } return j }, L = part.order[0], by = new Map()
    for (let t = 0; t < L.length; t += 3) { const [a, b, c] = [own(L[t]), own(L[t + 1]), own(L[t + 2])]; up[find(b)] = find(a); up[find(c)] = find(a) } for (let t = 0; t < L.length; t += 3) { const k = find(own(L[t])); if (!by.has(k)) by.set(k, { corners: [], cubes: new Set() }); const g = by.get(k), q = [at3(L[t]), at3(L[t + 1]), at3(L[t + 2])]; g.corners.push(...q); over(c => g.cubes.add(c), ...q) } parts.push(...by.values())
  }
  const big = max(...parts.map(l => l.corners.length)), limb = LIMB.has(things.book[id].slot); let left = parts; for (let again = true; again && left.length;) { again = false; const stay = []; for (const l of left) if (limb && l.corners.length > 0.6 * big || l.corners.some(q => skinNear(body, q)) || [...l.cubes].some(c => near(all, c))) { again = true; for (const c of l.cubes) all.add(c) } else stay.push(l); left = stay } return { n: left.length, at: left[0]?.corners[0] ?? null }
}
const LIMB = new Set(['feet', 'hands', 'racket']), skinNear = (body, q) => q[1] >= body.low && q[1] <= top(body) && depth(body, q) > -0.02
export function cells(things, robot, id) { const s = new Set(); for (const { p } of corners(things, robot, id)) s.add(p.map(v => floor(v / STEP) + 512).reduce((a, v) => a * 1024 + v, 0)); return s }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ask = process.argv.slice(2), s = await stage(), { things, kit } = s, ids = Object.keys(things.book).filter(i => things.book[i].at && things.book[i].slot && (!ask.some(a => things.book[a]) || ask.includes(i))), who = BODIES.filter(b => !ask.some(a => BODIES.includes(a)) || ask.includes(b)), mm = v => (v * 1000).toFixed(1).padStart(6), rows = [], clash = []
  for (const b of who) { const r = kit.make(b), C = new Map(); for (const id of ids) { const u = under(things, r, id), g = loose(things, r, id); rows.push([u.deep + (g.n ? 1 : 0), b, id, u, g]); C.set(id, cells(things, r, id)) } for (const [i, a] of ids.entries()) for (const c of ids.slice(i + 1)) { if (things.book[a].slot === things.book[c].slot || things.book[a].slot === 'shirt' || things.book[c].slot === 'shirt') continue; const [A, B] = [C.get(a), C.get(c)].sort((x, y) => x.size - y.size); let n = 0; for (const k of A) if (B.has(k)) n++; if (n > 12) clash.push([n / A.size, b, a, c, n]) } }
  console.log('deepest under the skin, mm | share of its outside | parts that float'); for (const [, b, id, u, g] of rows.sort((x, y) => y[0] - x[0]).slice(0, 40)) console.log(b.padEnd(11), id.padEnd(16), mm(u.deep), `${(u.share * 100).toFixed(1).padStart(6)} %`, String(g.n).padStart(6), (g.at ?? u.at ?? []).map(v => v.toFixed(3)).join(' '))
  console.log('\ntwo things in one place: share of the smaller one'); for (const [f, b, a, c, n] of clash.sort((x, y) => y[0] - x[0]).slice(0, 40)) console.log(b.padEnd(11), `${a} + ${c}`.padEnd(34), `${(f * 100).toFixed(1).padStart(5)} %`, n)
}
