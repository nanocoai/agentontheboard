// SPDX-License-Identifier: Apache-2.0
// Finds what a robot could walk through. The page knows what is hard on a floor from boxes that somebody wrote down (plan.js, styles.js, halls.js); what
// stands there really is in the packed shapes. This reads the shapes as the page gets them (public/assets/house), looks at everything between the ankle and
// the top of a robot's head, and says where the two do not agree. No browser.
//   node web/tools/house/solid.mjs [tea,garage,hall-pool,roof …]      all floors, or only some of them
//   ghosts: real things that a robot could stand in      air: places that are closed although nothing stands there
//   import { floors } from './solid.mjs'      (test/solid.test.mjs)
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { HALLS } from '../../public/house/halls.js'
import { LIFT, SIDES, X0, X1, Z0, Z1, hardOf, landOf } from '../../public/house/plan.js'
import { STYLES } from '../../public/house/styles.js'
import { unpack } from '../../public/house/unpack.js'
const { abs, ceil, floor, hypot, max, min, round } = Math, ASSETS = new URL('../../public/assets/house/', import.meta.url), raw = name => { const b = readFileSync(new URL(name, ASSETS)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }
export const CELL = 0.05, LOW = 0.16, HIGH = 1.3 // metres over the ground: below it a robot steps over it, above it goes over its head
const BODY = 0.34 /* so far from a box the middle of a robot stays (house/me.js: WIDE) */, CORE = 0.2 /* what of a robot is hard: its arms and its big head may touch something */
const NX = ceil((X1 - X0) / CELL), NZ = ceil((Z1 - Z0) / CELL), near = [], reach = ceil(0.5 / CELL); for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) near.push([hypot(i, j) * CELL, i, j])
/** Every kind of floor with the parts of which it is made: [its name in plan.js, its parts]. */
export const KINDS = [...SIDES.map((s, i) => [s, ['base', 'desks', 'calm', `side${i}`]]), ...Object.keys(STYLES).map(s => [s, ['base', 'desks', s]]), ...Object.keys(HALLS).filter(h => HALLS[h].made).map(h => [`hall-${h}`, ['base', `hall-${h}`]]), ['roof', ['top']]]
const parts = new Map(), part = async name => { if (!parts.has(name)) parts.set(name, existsSync(new URL(`${name}-near.bin`, ASSETS)) ? (await unpack(raw(`${name}-near.bin`), true))[name] : null); return parts.get(name) }
const hex = (a, i) => '#' + [0, 1, 2].map(k => a[i + k].toString(16).padStart(2, '0')).join('')
/** What stands on a floor, seen from above: for each square of CELL metres how high the lowest and the highest thing in it is (between LOW and HIGH), and its colour. */
export async function heights(kind, names, { leaves = false } = {}) {
  const ground = landOf(kind).ground ?? (() => 0), top = new Float32Array(NX * NZ), low = new Float32Array(NX * NZ).fill(9), ink = new Array(NX * NZ), of = new Array(NX * NZ)
  for (const name of names) for (const [list, l] of Object.entries(await part(name) ?? {})) {
    if (list === 'leaf' && !leaves) continue; const { pos, idx, all, wide } = l; for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3; if (min(pos[a + 1], pos[b + 1], pos[c + 1]) > HIGH + 3.4 || max(pos[a + 1], pos[b + 1], pos[c + 1]) < LOW) continue
      const n = max(1, ceil(max(hypot(pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]), hypot(pos[a] - pos[c], pos[a + 1] - pos[c + 1], pos[a + 2] - pos[c + 2]), hypot(pos[c] - pos[b], pos[c + 1] - pos[b + 1], pos[c + 2] - pos[b + 2])) / (CELL * 0.7)))
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v, x = pos[a] * w + pos[b] * u + pos[c] * v, z = pos[a + 2] * w + pos[b + 2] * u + pos[c + 2] * v; if (x <= X0 || x >= X1 || z <= Z0 || z >= Z1) continue; const y = pos[a + 1] * w + pos[b + 1] * u + pos[c + 1] * v - ground(x, z); if (y < LOW || y > HIGH) continue; const k = floor((z - Z0) / CELL) * NX + floor((x - X0) / CELL); if (y > top[k]) { top[k] = y; ink[k] = hex(all, idx[t] * wide); of[k] = `${name}.${list}` } if (y < low[k]) low[k] = y }
    }
  } return { top, low, ink, of }
}
const at = k => [X0 + (k % NX + 0.5) * CELL, Z0 + (floor(k / NX) + 0.5) * CELL], away = ([x0, z0, x1, z1], x, z) => hypot(max(x0 - x, 0, x - x1), max(z0 - z, 0, z - z1))
/** Where the middle of a robot can be, as house/me.js lets it, and one gets there from the lift. */
export function open(kind) {
  const free = new Uint8Array(NX * NZ).fill(1); for (const h of hardOf(kind)) for (let j = max(0, floor((h[1] - BODY - Z0) / CELL)); j < min(NZ, ceil((h[3] + BODY - Z0) / CELL)); j++) for (let i = max(0, floor((h[0] - BODY - X0) / CELL)); i < min(NX, ceil((h[2] + BODY - X0) / CELL)); i++) if (away(h, X0 + (i + 0.5) * CELL, Z0 + (j + 0.5) * CELL) < BODY) free[j * NX + i] = 0
  for (let k = 0; k < free.length; k++) { const [x, z] = at(k); if (x < X0 + BODY || x > X1 - 0.12 - BODY || z < Z0 + BODY || z > Z1 - 0.3 - BODY) free[k] = 0 }
  const seen = new Uint8Array(NX * NZ), first = floor((LIFT.out[1] - Z0) / CELL) * NX + floor((LIFT.out[0] - X0) / CELL), line = [first]; seen[first] = 1; while (line.length) { const k = line.pop(), i = k % NX; for (const m of [i ? k - 1 : -1, i < NX - 1 ? k + 1 : -1, k - NX, k + NX]) if (m >= 0 && m < seen.length && free[m] && !seen[m]) { seen[m] = 1; line.push(m) } } return seen
}
// squares that touch each other, as one place
function blobs(is, more) {
  const done = new Uint8Array(NX * NZ), out = []; for (let s = 0; s < done.length; s++) { if (!is[s] || done[s]) continue; const line = [s], all = []; done[s] = 1; while (line.length) { const k = line.pop(), i = k % NX, j = floor(k / NX); all.push(k); for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const x = i + a, z = j + b, m = z * NX + x; if (x >= 0 && z >= 0 && x < NX && z < NZ && is[m] && !done[m]) { done[m] = 1; line.push(m) } } }
    const P = all.map(at), xs = P.map(p => p[0]), zs = P.map(p => p[1]); out.push({ box: [min(...xs), min(...zs), max(...xs), max(...zs)].map((v, i) => round((v + (i < 2 ? -CELL / 2 : CELL / 2)) * 100) / 100), area: round(all.length * CELL * CELL * 1e4), ...more(all) }) } return out.sort((a, b) => b.area - a.area)
}
/** For each kind of floor: { kind, ghosts, air }, each a list of { box: [x0, z0, x1, z1], area [cm²], … }, the largest first. */
export async function floors({ only = null, core = CORE, leaves = false } = {}) {
  const out = []; for (const [kind, names] of KINDS) {
    if (only && !only.includes(kind)) continue; const { top, low, ink, of } = await heights(kind, names, { leaves }), free = open(kind), ghost = new Uint8Array(NX * NZ), air = new Uint8Array(NX * NZ), round_ = near.filter(([d]) => d < core), wide = near.filter(([d]) => d < 0.3), boxes = hardOf(kind)
    for (let k = 0; k < ghost.length; k++) { const i = k % NX, j = floor(k / NX), hits = (l, f) => l.some(([, a, b]) => { const x = i + a, z = j + b; return x >= 0 && z >= 0 && x < NX && z < NZ && f(z * NX + x) }); if (top[k]) ghost[k] = hits(round_, m => free[m]) ? 1 : 0; else { const [x, z] = at(k); if (boxes.some(b => away(b, x, z) === 0) && !hits(wide, m => top[m])) air[k] = 1 } }
    const tell = all => { const t = all.filter(k => top[k]), inks = new Map(); for (const k of t) inks.set(ink[k], (inks.get(ink[k]) ?? 0) + 1); return { from: +min(...t.map(k => low[k])).toFixed(2), to: +max(...t.map(k => top[k])).toFixed(2), ink: [...inks].sort((a, b) => b[1] - a[1])[0]?.[0], of: [...new Set(t.map(k => of[k]))].join(' ') } }
    out.push({ kind, ghosts: blobs(ghost, tell), air: blobs(air, () => ({})) })
  } return out
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), names = args.filter(a => !a.startsWith('--')).flatMap(a => a.split(',')), t = performance.now(), all = await floors({ only: names.length ? names : null, leaves: args.includes('--leaves') }); let n = 0
  for (const { kind, ghosts, air } of all) { console.log(`\n${kind}`); for (const g of ghosts) if (g.area >= 25) { n++; console.log(`  ghost ${String(g.area).padStart(6)} cm²  ${g.box.join(' ').padEnd(28)} from ${g.from} to ${g.to} m  ${g.ink}  ${g.of}`) } for (const a of air) if (a.area >= 2500) console.log(`  air   ${String(a.area).padStart(6)} cm²  ${a.box.join(' ')}`) } console.log(`\n${n} things one could walk through, ${((performance.now() - t) / 1000).toFixed(1)} s`)
}
