// SPDX-License-Identifier: Apache-2.0
// Build time only. Everything the two clubs sell -> web/clubs/public/assets/things. The shapes: the glTF models of packs/default, and those
// that one sees from near are made anew by numbers (things-made.mjs), in the colours of the models.
//   node web/clubs/tools/things-pack.mjs           writes things.bin and things.json, and says how big everything is
//   node web/clubs/tools/things-pack.mjs cap coin  only these again, all others stay as they are
//   HANDS=4                                        so many at the same time
//   MODULES=<folder with node_modules: meshoptimizer, three, three-mesh-bvh>   (else the workshop of the demos beside this one)
// things.bin   one corner is 12 bytes before packing: place (3 x 16 bit, steps of 0.2 mm), number of its paint, how much open air it
//              sees; direction, number of its moving part. Three levels of triangles share the corners.
// things.json  what is where, the paints, how big it is, on which part of a body it belongs; and `from`: a sign of its sources, so that a
//              test can say when a shape is older than they are.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { packed, root, sign } from './things-list.mjs'
import { MADE } from './things-made.mjs'
import { faces } from '../public/club/things-body.js'
const here = fileURLToPath(new URL('.', import.meta.url)), shop = process.env.MODULES ?? join(root, '../webgpu-demos/tools'), out = join(here, '../public/assets/things')
// (their modern entry: the old one of three.js is empty)
const from = async name => { const at = join(shop, 'node_modules', name), p = JSON.parse(readFileSync(join(at, 'package.json'))), e = p.exports?.['.']; return import(pathToFileURL(join(at, e?.import?.default ?? e?.import ?? e?.default ?? p.module ?? p.main)).href) }
const { MeshoptEncoder, MeshoptSimplifier } = await from('meshoptimizer'), THREE = await from('three'), { MeshBVH } = await from('three-mesh-bvh'); await MeshoptEncoder.ready; await MeshoptSimplifier.ready
const { max, min, hypot, round, sqrt, floor } = Math, clamp = (x, a, b) => max(a, min(b, x))
// ---- one file, many pieces
// (the same shape in other colours lies there only once)
const file = () => { const chunks = [], seen = new Map(); let at = 0; return { keep(b) { const key = createHash('sha1').update(b).digest('hex'), from = at; if (seen.has(key)) return seen.get(key); seen.set(key, at); chunks.push(Buffer.from(b.buffer, b.byteOffset, b.byteLength)); at += b.byteLength; const pad = (4 - at % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); at += pad } return from }, end: () => Buffer.concat(chunks) } }
const corners = (u, stride) => ({ bytes: MeshoptEncoder.encodeVertexBufferLevel(u, u.length / stride, stride, 3, 1).slice(), more: [stride, u.length / stride] }), triangles = a => { const u = Uint32Array.from(a); return { bytes: MeshoptEncoder.encodeIndexBuffer(new Uint8Array(u.buffer), u.length, 4).slice(), more: [u.length] } }
// ---- glTF
const KINDS = { 5120: [Int8Array, 'getInt8'], 5121: [Uint8Array, 'getUint8'], 5122: [Int16Array, 'getInt16'], 5123: [Uint16Array, 'getUint16'], 5125: [Uint32Array, 'getUint32'], 5126: [Float32Array, 'getFloat32'] }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }
function open(path) {
  const b = readFileSync(path), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(20 + n + 8), d = new DataView(bin.buffer, bin.byteOffset)
  const read = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], [Kind, get] = KINDS[a.componentType], k = WIDE[a.type], w = Kind.BYTES_PER_ELEMENT, s = v.byteStride || k * w, o = (v.byteOffset || 0) + (a.byteOffset || 0), r = new Kind(a.count * k); for (let i = 0; i < a.count; i++) for (let c = 0; c < k; c++) r[i * k + c] = d[get](o + i * s + c * w, true); if (a.normalized) { const f = { 5121: 255, 5123: 65535, 5120: 127, 5122: 32767 }[a.componentType]; return Float32Array.from(r, x => x / f) } return r }
  return { j, read }
}
// ---- how much of the open air a corner sees: rays as long as the thing is big. on: it stands on a shelf, so what is low and looks down is dark.
function openAir(M, idx, reach, on) {
  const n = M.pos.length / 3, places = new Map(), point = new Int32Array(n), P = [], N = []
  for (let i = 0; i < n; i++) { const p = M.pos.slice(i * 3, i * 3 + 3), d = M.nrm.slice(i * 3, i * 3 + 3), key = p.map(v => round(v * 5000)).join(), at = places.get(key) ?? places.set(key, []).get(key); let k = at.find(k => { const s = N[k], l = hypot(...s); return (s[0] * d[0] + s[1] * d[1] + s[2] * d[2]) / l > 0.93 }); if (k === undefined) { at.push(k = P.length); P.push(p); N.push([0, 0, 0]) } point[i] = k; for (let q = 0; q < 3; q++) N[k][q] += d[q] }
  for (const d of N) { const l = hypot(...d) || 1; for (let q = 0; q < 3; q++) d[q] /= l } for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) M.nrm[i * 3 + q] = N[point[i]][q]
  const near = P.map(() => new Set()); for (let t = 0; t < idx.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const x = point[idx[t + a]], y = point[idx[t + b]]; if (x !== y) { near[x].add(y); near[y].add(x) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M.pos), 3)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(idx), 1)); const tree = new MeshBVH(g), ray = new THREE.Ray(), dirs = Array.from({ length: 64 }, (_, i) => { const z = 1 - (i + 0.5) / 32, a = i * 2.39996, r = sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a)] }), seen = new Float32Array(P.length), covered = new Uint8Array(P.length), off = reach * 0.008
  const look = (p, e) => { let all = 0, air = 0, close = 0; for (const d of dirs) { const c = d[0] * e[0] + d[1] * e[1] + d[2] * e[2]; if (c < 0.05) continue; all += c; ray.origin.set(p[0] + e[0] * off, p[1] + e[1] * off, p[2] + e[2] * off); ray.direction.set(...d); const h = tree.raycastFirst(ray, THREE.DoubleSide, 0, reach); let l = h ? h.distance : reach; if (on && d[1] < -1e-3) l = min(l, (p[1] + off) / -d[1] + 0.35 * reach); air += c * min(1, l / reach) ** 0.7; if (h && h.distance < reach * 0.07) close += c } return [air / all, close / all] }
  P.forEach((p, i) => { const [a, c] = look(p, N[i]); seen[i] = a; covered[i] = c > 0.6 ? 1 : 0 })
  // a corner that sticks in another part says nothing about its triangles: ask a little further in
  const found = new Map(); for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const v = idx[t + k], i = point[v]; if (!covered[i]) continue; const [a, b] = [idx[t + (k + 1) % 3], idx[t + (k + 2) % 3]]; for (const w of [0.04, 0.1, 0.22, 0.45, 0.8]) { const at = [0, 1, 2].map(q => M.pos[v * 3 + q] * (1 - w) + (M.pos[v * 3 + q] + M.pos[a * 3 + q] + M.pos[b * 3 + q]) / 3 * w), e = [0, 1, 2].map(q => M.nrm[v * 3 + q] * (1 - w) + (M.nrm[v * 3 + q] + M.nrm[a * 3 + q] + M.nrm[b * 3 + q]) / 3 * w), l = hypot(...e) || 1, [air, c] = look(at, e.map(x => x / l)); if (c > 0.6) continue; const o = found.get(i) ?? found.set(i, [0, 0]).get(i); o[0] += air; o[1]++; break } }
  for (const [i, [sum, n]] of found) { seen[i] = sum / n; covered[i] = 0 }
  for (let turn = 0; turn < 12; turn++) { const next = []; covered.forEach((c, i) => { if (!c) return; const o = [...near[i]].filter(k => !covered[k]); if (o.length) next.push([i, o.reduce((a, k) => a + seen[k], 0) / o.length]) }); if (!next.length) break; for (const [i, v] of next) { seen[i] = v; covered[i] = 0 } }
  return Float32Array.from(point, k => near[k].size ? seen[k] * 0.6 + 0.4 * [...near[k]].reduce((a, q) => a + seen[q], 0) / near[k].size : seen[k])
}
// ---- paints. What a thing is made of says its name in the model; things-paint.js draws the kinds
const STUFF = [[/^knit|^cuff$|fringe/, 'knit'], [/pompom|^ball$/, 'fuzz'], [/^terry/, 'terry'], [/felt|velvet/, 'felt'], [/lining|^ribbon|^band$|^stripe$/, 'satin'], [/^cap$|visor|cloth|under|^pack$|pocket|strap|^bag$|^shirt$|^inside$|^trim$|^number$|^cape$|^flag$|^white$|laces/, 'cloth'], [/cushion|^leather|patches|^upper$/, 'leather'], [/grips?$|^wrap$/, 'tape'], [/feather/, 'feather'], [/latex|opening/, 'foam'], [/ruby|sapphire|emerald|^gem$/, 'gem']]
const ONLY = {
  'top-hat': { lining: 'satin', band: 'satin' }, medal: { stripe: 'satin' }, wristbands: { stripe: 'terry' }, headband: { stripe: 'terry' }, shades: { lens: 'lens' }, 'sport-shades': { lens: 'lens' }, 'keeper-gloves': { strap: 'plain', cuff: 'cloth', glove: 'cloth' }, 'match-ball': { leather: 'plain', patches: 'plain' },
  'club-cup': { ribbon: 'satin', ribbon2: 'satin' }, 'rk-carbon': { face: 'carbon' }, 'rk-golden': { face: 'goldweave', rim: 'plain' }, 'rk-tour': { face: 'carbon' }, 'padel-bag': { thermal: 'plain' }, 'tour-bag': { volt: 'plain', reflect: 'plain' }, 'boots-gold': { upper: 'plain' }
}
// what the clubs want better than the model says: { paint: { rgb, rough, metal, coat } }
const BETTER = {
  'rk-golden': { rim: { rgb: '#ffc94a', rough: 0.16, metal: 1, coat: 0 }, face: { rgb: '#f2b632', rough: 0.3, metal: 1, coat: 0.6 }, wrap: { rgb: '#1b1c20' }, art: { rgb: '#fff2c4', rough: 0.2, metal: 1 }, art2: { rgb: '#c2251c', rough: 0.2, coat: 0.8 } },
  'rk-carbon': { face: { rgb: '#33363d', rough: 0.36, metal: 0, coat: 1 }, rim: { rgb: '#17181b', rough: 0.2, coat: 1 }, art: { rough: 0.2, metal: 1 }, art2: { rgb: '#8a93a3', rough: 0.25, metal: 1 } },
  'rk-tour': { face: { rgb: '#c9d3de', rough: 0.3, metal: 0.2, coat: 1 }, rim: { rough: 0.2, coat: 1, metal: 0.35 } },
  crown: { gold: { rough: 0.17 } }, wings: { feather: { rgb: '#fffaf0' } }, 'boots-gold': { upper: { rough: 0.2 } }, 'golden-ball': { gold: { rough: 0.13 } }
}
// a tone beside a colour (roots of linear light): a dark one gets lighter, a light one darker
const beside = c => { const l = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1; return c.map(v => +(l < 0.3 ? v * 1.1 + 0.055 : v * 0.88).toFixed(4)) }
const hex = h => [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
const LACQUER = /tank|orange|shell|accent|frame|badge|piping|machine|trim|patch|rim|art|volt|stand|plinth|sole|logo|crest|zip|leather|patches|strap/
function paint(id, m) {
  const p = m.pbrMetallicRoughness ?? {}, b = BETTER[id]?.[m.name] ?? {}, c = b.rgb ? hex(b.rgb) : (p.baseColorFactor ?? [1, 1, 1, 1]).slice(0, 3), metal = b.metal ?? p.metallicFactor ?? 1, rough = b.rough ?? p.roughnessFactor ?? 1, e = m.emissiveFactor, power = e ? m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1 : 0, lit = e ? max(...e) * power : 0, kind = (ONLY[id] ?? ONLY[id.split('-')[0]])?.[m.name] ?? STUFF.find(([r]) => r.test(m.name))?.[1] ?? 'plain', soft = /cloth|knit|terry|felt|satin|fuzz|foam|tape|feather/.test(kind)
  const rgb = lit > 0.2 && e ? e.map(v => v / max(...e) * max(...c)) : c
  return { name: m.name, rgb: rgb.map(v => +sqrt(v).toFixed(4)), rough: +rough.toFixed(3), metal: +metal.toFixed(2), coat: b.coat ?? (kind === 'gem' ? 1 : metal > 0.5 || soft || rough > 0.6 ? 0 : LACQUER.test(m.name) && rough < 0.45 ? 0.8 : 0.25), glow: lit > 0.2 ? +lit.toFixed(2) : 0, kind: lit > 0.2 ? 'glow' : kind }
}
// ---- one model: all its corners in one frame; `part` counts its nodes from 0 (only the flag on its pole has two)
function model(id, path) {
  const made = MADE[id]?.() ?? null, M = { pos: [], nrm: [], mat: [], part: [] }, idx = [], paints = [], parts = []; if (path) paints.push(...open(path).j.materials.map(m => paint(id, m)))
  // what is made by numbers: { parts: [[name of a paint, shape] …], keep: (name, middle of a triangle) → does it stay as it is in the model?, paints: { name: … } }
  const add = () => { for (const [name, p] of Object.entries(made?.paints ?? {})) { const was = paints.find(q => q.name === (p.like ?? name)), q = { name, rough: 0.6, metal: 0, coat: 0, glow: 0, kind: 'plain', ...was, ...p, ...(p.rgb && { rgb: hex(p.rgb).map(v => +sqrt(v).toFixed(4)) }) }; if (p.like) { q.name = name; if (!p.rgb) q.rgb = beside(was.rgb) } delete q.like; if (was && !p.like) Object.assign(was, q); else paints.push(q) } const put = (list, idx, few) => { for (const [name, shape, own = 0] of list) { const m = paints.findIndex(p => p.name === name); if (m < 0) throw Error(`${id}: no paint ${name}`); const t = few ? shape : thin(shape), base = M.pos.length / 3; for (const v of t.pos) M.pos.push(v); for (const v of t.nrm) M.nrm.push(v); for (let i = 0; i < t.pos.length / 3; i++) { M.mat.push(m); M.part.push(own) } for (const v of t.idx) idx.push(base + v) } }; put(made?.parts ?? [], idx); made?.simple?.forEach((list, l) => { const own = M.simple ??= []; own[l] = list && []; if (list) put(list.parts ?? list, own[l], true) }) }
  if (!path || made && !made.keep) { add(); return { M, idx, paints, parts: made.own ?? [], made } } const { j, read } = open(path)
  const walk = (i, up) => { const n = j.nodes[i], t = n.translation ?? [0, 0, 0], k = n.scale ?? [1, 1, 1]; if (n.rotation) throw Error(`${id}: a turned node`); const here = up.map((v, a) => v + t[a]); if (n.mesh != null) { const own = parts.push({ name: n.name, at: here.map(v => +v.toFixed(4)) }) - 1; for (const p of j.meshes[n.mesh].primitives) { const P = read(p.attributes.POSITION), N = read(p.attributes.NORMAL), I = p.indices != null ? read(p.indices) : Uint32Array.from({ length: P.length / 3 }, (_, i) => i), base = M.pos.length / 3, { name } = paints[p.material]; for (let i = 0; i < P.length / 3; i++) { for (let q = 0; q < 3; q++) { M.pos.push(P[i * 3 + q] * k[q] + here[q]); M.nrm.push(N[i * 3 + q]) } M.mat.push(p.material); M.part.push(own) } if (name === 'holes') for (let i = base; i < M.pos.length / 3; i++) M.pos[i * 3 + 2] += Math.sign(M.pos[i * 3 + 2]) * 6e-4; for (const v of I) idx.push(base + v) } } for (const c of n.children ?? []) walk(c, here) }
  for (const s of j.scenes[j.scene ?? 0].nodes) walk(s, [0, 0, 0]); if (made) { const stays = []; for (let t = 0; t < idx.length; t += 3) if (made.keep(paints[M.mat[idx[t]]].name, [0, 1, 2].map(a => (M.pos[idx[t] * 3 + a] + M.pos[idx[t + 1] * 3 + a] + M.pos[idx[t + 2] * 3 + a]) / 3), max(...[0, 1, 2].map(a => { const l = [0, 1, 2].map(k => M.pos[idx[t + k] * 3 + a]); return max(...l) - min(...l) })))) stays.push(idx[t], idx[t + 1], idx[t + 2]); idx.length = 0; for (const i of stays) idx.push(i); add(); clean(M, idx) } return { M, idx, paints, parts, made }
}
// a shape out of the workshop has a corner every two millimetres: only as many as one sees are kept
function thin({ pos, nrm, idx, fine = 0.00022 }) {
  if (idx.length < 900) return { pos, nrm, idx }; const [r] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(idx), Float32Array.from(pos), 3, Float32Array.from(nrm), 3, [0.003, 0.003, 0.003], null, 0, fine, ['ErrorAbsolute']), M = { pos, nrm, mat: [], part: [] }, out = Array.from(r); clean(M, out); return { pos: M.pos, nrm: M.nrm, idx: out }
}
// corners that no triangle has any more go
function clean(M, idx) { const n = M.pos.length / 3, to = new Int32Array(n).fill(-1); let k = 0; for (const i of [idx, ...(M.simple ?? []).filter(Boolean)].flat()) if (to[i] < 0) to[i] = k++; const o = { pos: new Array(k * 3), nrm: new Array(k * 3), mat: new Array(k), part: new Array(k) }; for (let i = 0; i < n; i++) { const t = to[i]; if (t < 0) continue; for (let a = 0; a < 3; a++) { o.pos[t * 3 + a] = M.pos[i * 3 + a]; o.nrm[t * 3 + a] = M.nrm[i * 3 + a] } o.mat[t] = M.mat[i]; o.part[t] = M.part[i] } Object.assign(M, o); for (const l of [idx, ...(M.simple ?? []).filter(Boolean)]) for (let i = 0; i < l.length; i++) l[i] = to[l[i]] }
// (what is drawn on a racket is a centimetre wide, and one looks at it all the time: far away it may be off by a third of that only)
const STEP = 2e-4, OFF = [0.0009, 0.0026, 0.011], SHARE = [0.55, 0.2, 0.055], RACKET = [480, 0.0035]
function pressed(id, item, { M, idx, paints, parts, made }) {
  const racket = item.slot === 'racket', n0 = M.pos.length / 3, lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < n0 * 3; i++) { lo[i % 3] = min(lo[i % 3], M.pos[i]); hi[i % 3] = max(hi[i % 3], M.pos[i]) } const big = max(...hi.map((v, a) => v - lo[a])), air = openAir(M, idx, clamp(big * 0.45, 0.07, 0.5), item.kind === 'collectible'), many = made?.many ? l => made.many[l] * 3 : l => racket && l > 1 ? RACKET[0] * 3 : floor(n1 * SHARE[l] / 3) * 3
  // corners that are the same after rounding are one
  if (M.simple) { const near = new Set(idx); for (let i = 0; i < n0; i++) if (!near.has(i)) air[i] = max(air[i], 0.8) } // (a stand-in for far away lies inside the fine shape: it is not dark there)
  const key = new Map(), to = new Uint32Array(n0), C = []; for (let i = 0; i < n0; i++) { const q = [0, 1, 2].map(a => round((M.pos[i * 3 + a] - lo[a]) / STEP)), l = hypot(M.nrm[i * 3], M.nrm[i * 3 + 1], M.nrm[i * 3 + 2]) || 1, d = [0, 1, 2].map(a => round(M.nrm[i * 3 + a] / l * 63) * 2), k = [...q, ...d, M.mat[i], M.part[i]].join(); let c = key.get(k); if (c === undefined) { key.set(k, c = C.length); C.push({ q, d, mat: M.mat[i], part: M.part[i], air: air[i], n: 1 }) } else { C[c].air += air[i]; C[c].n++ } to[i] = c }
  const pos = new Float32Array(C.length * 3), at = new Float32Array(C.length * 5); C.forEach((c, i) => { for (let a = 0; a < 3; a++) { pos[i * 3 + a] = c.q[a] * STEP; at[i * 5 + a] = c.d[a] / 126 } at[i * 5 + 3] = c.air / c.n; at[i * 5 + 4] = c.mat })
  const real = idx => { const out = []; for (let t = 0; t < idx.length; t += 3) { const a = to[idx[t]], b = to[idx[t + 1]], c = to[idx[t + 2]]; if (a !== b && b !== c && a !== c) out.push(a, b, c) } return out }, whole = real(idx), n1 = whole.length
  // how coarse: what one does not see from arm's length, across the court, from the bench on the other side. Each level is made from the one before, so its corners are there already
  // (far away, edges may get round; but where two paints meet, their border stays: a corner there moves only along it, else gold runs into red.
  // Not in the models of the shirts: half of their corners lie on borders, and by itself on a shelf a shirt is tiny when this level begins)
  const met = new Map(), here = c => c.q.join(); for (const c of C) { const own = `${c.mat} ${c.part}`, was = met.get(here(c)); met.set(here(c), was === undefined || was === own ? own : null) } const border = Uint8Array.from(C, c => met.get(here(c)) === null ? 2 : 0)
  const weigh = level => [0.35, 0.35, 0.35, 0.2, 0].map(v => v * [0.006, 0.016, 0.07][level]), few = (list, level) => MeshoptSimplifier.simplifyWithAttributes(list, pos, 3, at, 5, weigh(level), null, min(list.length, many(level)), made && !level ? made.off ?? 0.0006 : OFF[level], ['ErrorAbsolute', ...(level ? ['Prune'] : [])])[0]
  // far away the corners may move, so that few triangles still fill the whole outline: that shape has corners of its own
  const far = list => {
    const off = racket ? RACKET[1] : OFF[2], lock = item.slot === 'shirt' ? null : border, goal = min(list.length, many(2)), how = ['ErrorAbsolute', 'Prune', 'Permissive']
    const P = pos.slice(), A = at.slice(), I = list.slice(), [n] = MeshoptSimplifier.simplifyWithUpdate(I, P, 3, A, 5, weigh(2), lock, goal, off, how), own = new Map(); return I.slice(0, n).map(i => { if (!own.has(i)) { const l = hypot(A[i * 5], A[i * 5 + 1], A[i * 5 + 2]) || 1; own.set(i, C.length); C.push({ q: [0, 1, 2].map(a => max(0, round(P[i * 3 + a] / STEP))), d: [0, 1, 2].map(a => round(A[i * 5 + a] / l * 63) * 2), mat: C[i].mat, part: C[i].part, air: clamp(A[i * 5 + 3], 0, 1), n: 1 }) } return own.get(i) })
  }
  const S = [Uint32Array.from(whole)]; for (let l = 0; l < 3; l++) { const own = M.simple?.[l] ? real(M.simple[l]) : [], but = made?.simple?.[l]?.but, rest = but ? S[l].filter((_, i) => { const c = C[S[l][i - i % 3]]; return !but.includes(paints[c.mat].name) && !but.includes(c.part) }) : S[l]; S.push(Uint32Array.from(own.length && !but ? own : [...(l > 1 ? far(rest) : few(rest, l)), ...own])) } S.shift()
  // a corner that looks away from its own triangles (they got very few there) looks where they look
  const look = faces(Float32Array.from(C.flatMap(c => c.q.map(v => v * STEP))), S); C.forEach((c, i) => { const f = [look[i * 3], look[i * 3 + 1], look[i * 3 + 2]]; if (f[0] * c.d[0] + f[1] * c.d[1] + f[2] * c.d[2] < -0.25 * 126) c.d = f.map(v => round(v * 63) * 2) })
  // triangles in the order in which they pack well, corners in the order in which the finest level wants them
  const strip = l => { const c = l.slice(), [m] = MeshoptEncoder.reorderMesh(c, true, true), back = new Uint32Array(C.length); m.forEach((v, i) => { if (v !== 0xffffffff) back[v] = i }); return c.map(v => back[v]) }, sorted = S.map(strip), map = new Uint32Array(C.length).fill(0xffffffff); let used = 0; const upTo = []; for (const l of sorted.slice().reverse()) { for (const v of l) if (map[v] === 0xffffffff) map[v] = used++; upTo.unshift(used) }
  const B = new Uint8Array(used * 12), W = new DataView(B.buffer); C.forEach((c, i) => { const o = map[i]; if (o === 0xffffffff) return; for (let a = 0; a < 3; a++) { W.setUint16(o * 12 + a * 2, c.q[a], true); W.setInt8(o * 12 + 8 + a, c.d[a]) } W.setUint8(o * 12 + 6, c.mat); W.setUint8(o * 12 + 7, clamp(round(c.air / c.n * 63) * 4, 0, 252)); W.setInt8(o * 12 + 11, c.part) })
  const e = { lo: lo.map(v => +v.toFixed(5)), step: STEP, box: [lo, hi].map(b => b.map(v => +v.toFixed(4))), at: corners(B, 12), few: upTo, order: sorted.map(l => triangles(l.map(v => map[v]))), paints: paints.map(p => [...p.rgb, p.rough, p.metal, p.coat, p.glow, p.kind, p.name]), ...(parts.length > 1 && { parts }) }
  for (const k of ['slot', 'colour', 'shirt', 'rarity', 'keeper', 'band', 'fx', 'pet', 'move', 'attach']) if (item[k] !== undefined) e[k] = item[k]
  e.said = [idx.length / 3, used, ...S.map(l => l.length / 3), e.at.bytes.length + e.order.reduce((s, o) => s + o.bytes.length, 0)]; return e
}
// ---- several at the same time, each on its own; then all of them into one file, in the order of the catalogue
if (!isMainThread) { const items = Object.fromEntries(packed().map(i => [i.id, i])); parentPort.on('message', id => { const e = pressed(id, items[id], model(id, items[id].glb)); parentPort.postMessage({ id, e }) }); parentPort.postMessage({}) }
else {
  mkdirSync(out, { recursive: true }); const ask = process.argv.slice(2), items = packed(), names = items.map(i => i.id), wrong = ask.filter(a => !names.includes(a)); if (wrong.length) throw Error(`nobody sells ${wrong.join(', ')}`)
  let old = { things: {} }, bytes = null; if (ask.length) { old = JSON.parse(readFileSync(join(out, 'things.json'))); bytes = readFileSync(join(out, 'things.bin')) }
  const todo = items.filter(i => (i.glb || MADE[i.id]) && (!ask.length || ask.includes(i.id) || !old.things[i.id])).map(i => i.id), fresh = {}, hands = min(todo.length, +(process.env.HANDS ?? 4)), queue = todo.slice(); await Promise.all(Array.from({ length: hands }, () => new Promise((done, fail) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData }); w.on('error', fail); w.on('message', ({ id, e }) => { if (id) fresh[id] = e; const next = queue.shift(); if (next) w.postMessage(next); else w.terminate().then(done) }) })))
  const f = file(), book = { made: 'web/clubs/tools/things-pack.mjs', things: {} }, rows = []
  for (const item of items) {
    const { id, slot, colour, rarity, fx, pet, move } = item; if (!item.glb && !MADE[id]) { book.things[id] = Object.fromEntries(Object.entries({ slot, colour, rarity, fx, pet, move }).filter(([, v]) => v !== undefined)); continue }
    if (fresh[id]) { const e = fresh[id], put = p => [f.keep(p.bytes), p.bytes.length, ...p.more]; e.at = put(e.at); e.order = e.order.map(put); rows.push([id, ...e.said]); delete e.said; book.things[id] = { from: sign(item), ...e } } else { const e = book.things[id] = old.things[id], again = r => { r[0] = f.keep(bytes.subarray(r[0], r[0] + r[1])) }; again(e.at); e.order.forEach(again) }
  }
  const bin = f.end(), json = JSON.stringify(book); writeFileSync(join(out, 'things.bin'), bin); writeFileSync(join(out, 'things.json'), json + '\n')
  console.log('thing'.padEnd(18), 'made of | corners   near middle    far | bytes'); for (const [id, ...v] of rows) console.log(id.padEnd(18), v.map(x => String(x).padStart(6)).join(' ')); console.log('all'.padEnd(18), [1, 2, 3, 4, 5, 6].map(k => String(rows.reduce((a, r) => a + r[k], 0)).padStart(6)).join(' ')); console.log(`things.bin ${(bin.length / 1e3).toFixed(0)} KB, things.json ${(json.length / 1e3).toFixed(0)} KB, ${Object.values(book.things).filter(e => e.at).length} shapes, ${Object.keys(book.things).length} things`)
}
