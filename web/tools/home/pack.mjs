// SPDX-License-Identifier: Apache-2.0
// Build time only. The furniture of a room of one's own (things.js) -> public/assets/home/<id>.bin, one file for each thing: a room
// loads only what stands in it.
//   node web/tools/home/pack.mjs [id …]                                      (nothing named: all of them)
//   MODULES=<folder with node_modules: meshoptimizer, three, three-mesh-bvh>   (else the workshop of the demos beside this one)
// A file is: the length of its head (4 bytes), the head (JSON), then the pieces the head names as [from, length, stride, count] (corners and
// other rows of numbers, packed by meshoptimizer) or [from, length, count] (the order of the triangles).
//   corners   24 bytes: place (3 x 16 bit), how much open air it sees, its part; direction; colour (square roots) and roughness; kind,
//             metal, varnish, softness; place in its picture (2 x 16 bit)
//   groups    what is drawn at once: [part, clear, fine triangles, coarse triangles]
//   cells     the thing as boxes of 10 cm, for the light of the room (public/home/trace.js)
//   ground    how dark the floor is close to it, a picture with a point every 2.5 cm
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { K, workshop } from './kit.js'
import { THINGS as FURNITURE } from './things.js'
import { OUTSIDE } from './outside.js'
import { pack565 } from '../../public/home/trace.js'
const here = fileURLToPath(new URL('.', import.meta.url)), root = join(here, '../../..'), shop = process.env.MODULES ?? join(root, '../webgpu-demos/tools'), out = join(here, '../../public/assets/home')
const from = async name => { const at = join(shop, 'node_modules', name), p = JSON.parse(readFileSync(join(at, 'package.json'))), e = p.exports?.['.']; return import(pathToFileURL(join(at, e?.import?.default ?? e?.import ?? e?.default ?? p.module ?? p.main)).href) }
const { MeshoptEncoder, MeshoptSimplifier } = await from('meshoptimizer'), THREE = await from('three'), { MeshBVH } = await from('three-mesh-bvh'); await MeshoptEncoder.ready; await MeshoptSimplifier.ready
const THINGS = { ...FURNITURE, ...OUTSIDE }; const { abs, ceil, floor, hypot, max, min, round, sqrt } = Math, clamp = (x, a = 0, b = 1) => max(a, min(b, x)), CELL = 0.1, POINT = 0.025, HEM = 0.2
const whole = n => Array.from({ length: n }, (_, i) => { const y = 1 - (i + 0.5) / n * 2, a = i * 2.399963, r = sqrt(1 - y * y); return [r * Math.cos(a), y, r * Math.sin(a)] })
// one file, many pieces
const file = () => { const chunks = []; let at = 0; const keep = b => { chunks.push(Buffer.from(b)); at += b.byteLength; const pad = (4 - at % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); at += pad } }; return { rows(u, stride) { const e = MeshoptEncoder.encodeVertexBufferLevel(u, u.length / stride, stride, 3, 1), r = [at, e.length, stride, u.length / stride]; keep(e); return r }, order(l) { const u = Uint32Array.from(l), e = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(u.buffer), u.length, 4), r = [at, e.length, u.length]; keep(e); return r }, end: head => { const j = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - j.length % 4) % 4, 32), n = Buffer.alloc(4); n.writeUInt32LE(j.length + pad.length); return Buffer.concat([n, j, pad, ...chunks]) } } }
// how much of the open air a corner sees: rays as long as the thing is big. It stands on a floor, so what is low and looks down is dark
function openAir(S, tree, reach, stands) {
  const n = S.pos.length / 3, dirs = whole(56), ray = new THREE.Ray(), off = 0.004, places = new Map(), seen = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const p = S.pos.slice(i * 3, i * 3 + 3), e = S.nrm.slice(i * 3, i * 3 + 3), key = [...p.map(v => round(v * 2000)), ...e.map(v => round(v * 6))].join(); let v = places.get(key)
    if (v === undefined) { let all = 0, air = 0; for (const d of dirs) { const c = d[0] * e[0] + d[1] * e[1] + d[2] * e[2]; if (c < 0.05) continue; all += c; ray.origin.set(p[0] + e[0] * off, p[1] + e[1] * off, p[2] + e[2] * off); ray.direction.set(...d); const h = tree.raycastFirst(ray, THREE.DoubleSide, 0, reach); let l = h ? h.distance : reach; if (stands && d[1] < -1e-3) l = min(l, max(0, p[1] + off) / -d[1] + 0.3 * reach); air += c * min(1, l / reach) ** 0.7 } places.set(key, v = all ? air / all : 1) } seen[i] = v
  }
  return seen
}
// the floor beside it: dark where something is close over it
function ground(S, tree, lo, hi) {
  const x0 = floor((lo[0] - HEM) / POINT) * POINT, z0 = floor((lo[2] - HEM) / POINT) * POINT, nx = ceil((hi[0] + HEM - x0) / POINT / 4) * 4, nz = ceil((hi[2] + HEM - z0) / POINT), u = new Uint8Array(nx * nz), ray = new THREE.Ray(), dirs = whole(96).filter(d => d[1] > 0.04), all = dirs.reduce((s, d) => s + d[1], 0); let any = 0
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let air = 0; for (const d of dirs) { ray.origin.set(x0 + (i + 0.5) * POINT, 0.002, z0 + (j + 0.5) * POINT); ray.direction.set(...d); const h = tree.raycastFirst(ray, THREE.DoubleSide, 0, HEM); air += d[1] * (h ? (h.distance / HEM) ** 0.8 : 1) } const v = round(clamp(1 - air / all) * 255); u[j * nx + i] = v; any = max(any, v) }
  return any > 12 ? { from: [x0, z0].map(v => +v.toFixed(3)), n: [nx, nz], u } : null
}
// the thing as boxes: how much surface is in each, and its colour. What is closed all around is full
function cells(S, idx, lo, hi) {
  const a = lo.map((v, i) => i === 1 ? 0 : floor(v / CELL + 0.02) * CELL), n = hi.map((v, i) => max(1, ceil((v - a[i]) / CELL - 0.02))), at = (x, y, z) => (z * n[1] + y) * n[0] + x, area = new Float32Array(n[0] * n[1] * n[2]), rgb = new Float32Array(area.length * 3)
  for (let t = 0; t < idx.length; t += 3) {
    const [A, B, C] = [0, 1, 2].map(k => S.pos.slice(idx[t + k] * 3, idx[t + k] * 3 + 3)), ab = B.map((v, i) => v - A[i]), ac = C.map((v, i) => v - A[i]), cr = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]], twice = hypot(...cr); if (twice < 1e-9) continue
    const m = max(1, ceil(max(hypot(...ab), hypot(...ac), hypot(...B.map((v, i) => v - C[i]))) / 0.03)), share = twice / 2 / (m * m), c = [0, 1, 2].map(k => (S.col[idx[t] * 4 + k] + S.col[idx[t + 1] * 4 + k] + S.col[idx[t + 2] * 4 + k]) / 3), e = cr.map(v => v / twice * 0.008)
    for (let i = 0; i < m; i++) for (let j = 0; j < m - i; j++) for (const [du, dv] of j < m - i - 1 ? [[1 / 3, 1 / 3], [2 / 3, 2 / 3]] : [[1 / 3, 1 / 3]]) { const u = (i + du) / m, v = (j + dv) / m, q = [0, 1, 2].map(k => floor((A[k] + ab[k] * u + ac[k] * v - e[k] - a[k]) / CELL)); if (q.some((w, k) => w < 0 || w >= n[k])) continue; const p = at(...q); area[p] += share; for (let k = 0; k < 3; k++) rgb[p * 3 + k] += c[k] * share }
  }
  const data = new Uint16Array(area.length), outside = new Uint8Array(area.length), list = []; for (let p = 0; p < area.length; p++) if (area[p] > 0.0085) data[p] = pack565(...[0, 1, 2].map(k => rgb[p * 3 + k] / area[p]))
  const go = (x, y, z) => { if (x < 0 || y < 0 || z < 0 || x >= n[0] || y >= n[1] || z >= n[2]) return; const p = at(x, y, z); if (outside[p] || data[p]) return; outside[p] = 1; list.push([x, y, z]) }
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) if (!x || !z || x === n[0] - 1 || z === n[2] - 1 || y === n[1] - 1) go(x, y, z); while (list.length) { const [x, y, z] = list.pop(); go(x + 1, y, z); go(x - 1, y, z); go(x, y + 1, z); go(x, y - 1, z); go(x, y, z + 1); go(x, y, z - 1) }
  const some = data.find(v => v) ?? 0; if (some) for (let p = 0; p < data.length; p++) if (!data[p] && !outside[p]) data[p] = some
  return some ? { n, from: a.map(v => +v.toFixed(3)), data, full: data.reduce((s, v) => s + (v ? 1 : 0), 0) } : null
}
function packed(id, { on }) {
  const k = workshop(); THINGS[id](k); const { S, tags, info } = k.end(), N = S.pos.length / 3, lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < N * 3; i++) { lo[i % 3] = min(lo[i % 3], S.pos[i]); hi[i % 3] = max(hi[i % 3], S.pos[i]) }
  for (let i = 0; i < N; i++) { const l = hypot(S.nrm[i * 3], S.nrm[i * 3 + 1], S.nrm[i * 3 + 2]) || 1; for (let a = 0; a < 3; a++) S.nrm[i * 3 + a] /= l }
  const kind = i => round(S.surf[i * 4] * 15), group = new Map(); for (let t = 0; t < S.idx.length; t += 3) { const g = tags[S.idx[t]]; if (!group.has(g)) group.set(g, []); group.get(g).push(S.idx[t], S.idx[t + 1], S.idx[t + 2]) }
  const solid = [...group].filter(([g]) => !(g >> 8)).flatMap(([, l]) => l), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(S.pos), 3)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(solid), 1)); const tree = new MeshBVH(g), size = hi.map((v, i) => v - lo[i]), big = max(...size), stands = !on || on === 'flat', air = openAir(S, tree, clamp(big * 0.4, 0.06, 0.55), stands)
  // corners that are the same after rounding are one. Pictures (prints) have their places as they are, everything else in the range that this thing uses
  const span = max(...size), step = span / 65535, own = i => kind(i) === K.print, uv = [9e9, -9e9]; for (let i = 0; i < N; i++) if (!own(i)) for (let a = 0; a < 2; a++) { uv[0] = min(uv[0], S.uv[i * 2 + a]); uv[1] = max(uv[1], S.uv[i * 2 + a]) } if (uv[0] > uv[1]) uv[0] = uv[1] = 0; const wide = max(1e-6, uv[1] - uv[0])
  const rows = new Uint8Array(N * 24), W = new DataView(rows.buffer), byte = v => round(clamp(v) * 255), keys = new Map(), to = new Uint32Array(N), kept = []
  for (let i = 0; i < N; i++) {
    const o = i * 24; for (let a = 0; a < 3; a++) { W.setUint16(o + a * 2, round((S.pos[i * 3 + a] - lo[a]) / step), true); W.setInt8(o + 8 + a, round(S.nrm[i * 3 + a] * 63) * 2); W.setUint8(o + 12 + a, byte(sqrt(max(0, S.col[i * 4 + a])))) } W.setUint8(o + 6, byte(round(air[i] * 63) / 63)); W.setUint8(o + 7, tags[i] & 255); W.setUint8(o + 15, byte(S.col[i * 4 + 3])); W.setUint8(o + 16, kind(i)); for (let a = 1; a < 4; a++) W.setUint8(o + 16 + a, byte(S.surf[i * 4 + a])); for (let a = 0; a < 2; a++) W.setUint16(o + 20 + a * 2, round(clamp(own(i) ? S.uv[i * 2 + a] : (S.uv[i * 2 + a] - uv[0]) / wide) * 65535), true)
    const key = Buffer.from(rows.buffer, o, 24).toString('latin1') + (tags[i] >> 8); if (!keys.has(key)) { keys.set(key, kept.length); kept.push(i) } to[i] = keys.get(key)
  }
  const pos = new Float32Array(kept.length * 3), more = new Float32Array(kept.length * 7); kept.forEach((i, j) => { for (let a = 0; a < 3; a++) { pos[j * 3 + a] = S.pos[i * 3 + a]; more[j * 7 + a] = S.nrm[i * 3 + a]; more[j * 7 + 3 + a] = sqrt(max(0, S.col[i * 4 + a])) } more[j * 7 + 6] = kind(i) })
  const lists = [...group].sort(([a], [b]) => a - b).map(([g, l]) => { const fine = []; for (let t = 0; t < l.length; t += 3) { const [a, b, c] = [to[l[t]], to[l[t + 1]], to[l[t + 2]]]; if (a !== b && b !== c && a !== c) fine.push(a, b, c) } const F = Uint32Array.from(fine), few = F.length > 900 ? MeshoptSimplifier.simplifyWithAttributes(F, pos, 3, more, 7, [0.02, 0.02, 0.02, 0.03, 0.03, 0.03, 1], null, floor(F.length * 0.3 / 3) * 3, clamp(big * 0.0016, 0.0008, 0.004), ['ErrorAbsolute'])[0] : F; return [g, F, few.length < F.length * 0.92 ? few : F] })
  const strip = l => { const c = l.slice(), [m] = MeshoptEncoder.reorderMesh(c, true, true), back = new Uint32Array(kept.length); m.forEach((v, i) => { if (v !== 0xffffffff) back[v] = i }); return c.map(v => back[v]) }, ready = lists.map(([g, F, C]) => { const f = strip(F); return [g, f, C === F ? f : strip(C)] }), place = new Uint32Array(kept.length).fill(0xffffffff); let used = 0; for (const l of [1, 2]) for (const r of ready) for (const v of r[l]) if (place[v] === 0xffffffff) place[v] = used++
  const u = new Uint8Array(used * 24); kept.forEach((i, j) => { if (place[j] !== 0xffffffff) u.set(rows.subarray(i * 24, i * 24 + 24), place[j] * 24) })
  const f = file(), corners = f.rows(u, 24), groups = ready.map(([g, F, C]) => { const a = f.order(F.map(v => place[v])); return [g & 255, g >> 8, a, C === F ? a : f.order(C.map(v => place[v]))] }), boxes = on === 'flat' ? null : cells(S, solid.filter((_, i) => kind(solid[i - i % 3]) !== K.glow), lo, hi), dark = stands && on !== 'flat' ? ground(S, tree, lo, hi) : null
  const pad = b => { const l = new Uint8Array(ceil(b.byteLength / 4) * 4); l.set(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); return l }, four = l => l.map(v => +v.toFixed(4))
  const head = { id, lo: four(lo), hi: four(hi), step, uv: [uv[0], wide], corners, groups, parts: info.parts, ...(info.lamps.length && { lamps: info.lamps }), ...(info.seats.length && { seats: info.seats }), ...(info.tops.length && { tops: info.tops }), ...(Object.keys(info.paths).length && { paths: info.paths }), ...(boxes && { cells: { n: boxes.n, from: boxes.from, data: f.rows(pad(boxes.data), 4) } }), ...(dark && { ground: { from: dark.from, n: dark.n, data: f.rows(dark.u, 4) } }) }, bin = f.end(head)
  mkdirSync(out, { recursive: true }); writeFileSync(join(out, id + '.bin'), bin); const sum = l => ready.reduce((s, r) => s + r[l].length / 3, 0); return [used, sum(1), sum(2), groups.length, boxes?.full ?? 0, bin.length]
}
const list = [...JSON.parse(readFileSync(join(here, 'things.json'))).things, ...Object.keys(OUTSIDE).map(id => ({ id }))], want = process.argv.slice(2), rows = []; for (const id of want.length ? want : Object.keys(THINGS)) { const t = performance.now(), e = list.find(i => i.id === id); if (!e || !THINGS[id]) { console.log(id, 'is not in things.json'); continue } rows.push([id, ...packed(id, e)]); console.log(id.padEnd(15), rows.at(-1).slice(1).map(v => String(v).padStart(7)).join(' '), `${round(performance.now() - t)} ms`) }
console.log(`corners, fine, coarse triangles, groups, cells, bytes. All: ${(rows.reduce((s, r) => s + r[6], 0) / 1e6).toFixed(2)} MB, ${rows.length} things`); void abs; void existsSync
