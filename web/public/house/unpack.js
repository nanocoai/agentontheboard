// SPDX-License-Identifier: Apache-2.0
// Turns a packed part of the house into plain lists of numbers for the graphics card. It takes some hundredths of a second, on a phone
// some tenths; so for whatever comes while the house is open a helper beside the page does it (unpack-worker.js), and the page itself only
// where there are no helpers. (No three.js here, and all imports by their path: a helper does not know the page's import map.)
import { MeshoptDecoder } from '../vendor/three/examples/jsm/libs/meshopt_decoder.module.js'
import { readCorners } from '../office/light-pack.js'
import { grow } from './leaves.js'
import { MARK, POTS } from './moves.js'
const { abs, min } = Math
export const KINDS = 3, TOPS = [1.4, 1.85, 2] // of light: the sky, the sun after its first bounce, the lamps; and the brightest that each of them can be in a file
/** A file of tools/house/pack.mjs: { head: what lies where, all: the numbers }. */
export const open = raw => { const n = new DataView(raw).getUint32(0, true); return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), all: new Uint8Array(raw, 4 + n) } }
const reader = all => {
  const corners = ([at, long, stride, count], Kind) => { const out = new Uint8Array(count * stride); MeshoptDecoder.decodeVertexBuffer(out, count, stride, all.subarray(at, at + long)); return new Kind(out.buffer) }
  return { all, corners, order: ([at, long, count]) => { const out = new Uint8Array(count * 4); MeshoptDecoder.decodeIndexBuffer(out, count, 4, all.subarray(at, at + long)); const wide = new Uint32Array(out.buffer); let top = 0; for (const i of wide) if (i > top) top = i; return top < 65535 ? Uint16Array.from(wide) : wide } }
}
/** Gives { part: { paint: { n, idx, tiny (fewer triangles over the same corners), pos, nrm, all (tint, surf and light, `wide` bytes a corner), uv, foot, sides } } }. */
export async function unpack(raw, rich) { await MeshoptDecoder.ready; const { head, all } = open(raw), file = reader(all), out = {}; for (const [part, lists] of Object.entries(head.parts)) { out[part] = {}; for (const [paint, e] of Object.entries(lists)) out[part][paint] = shape(file, e, rich) } return out }
// one list: { place, normal (and the mark of tools/house/build.js), paint, surface or leaf, light, its place in a picture, where a leaf hangs }
function shape(file, e, rich) {
  const { corners, order, all: src } = file, n = e.n, of = (k, wide, Kind) => corners([...e[k], wide, n], Kind), own = e.sides * KINDS * 4, wide = 8 + own, at = q => { const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = (e.lo[k] + q[i * 4 + k]) * e.step; return o }
  let o = { n, pos: at(of('pos', 8, Uint16Array)), idx: order([...e.idx, e.count]) }; if (!e.nrm) return o; if (e.tiny) o.tiny = order([...e.tiny, e.less])
  o.nrm = of('nrm', 4, Int8Array); const all = o.all = new Uint8Array(n * wide), dye = of('dye', 8, Uint8Array); for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) all[i * wide + k] = dye[i * 8 + k]; readCorners(src, e.light[0], n, e.sides, KINDS, {}, all, 8, wide)
  if (e.uv) { const q = of('uv', 4, Int16Array); o.uv = new Float32Array(n * 2); for (let i = 0; i < n * 2; i++) o.uv[i] = q[i] / 32767 * e.wide[i & 1] }
  if (e.grow) { const q = of('grow', 8, Uint16Array); o.foot = new Float32Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o.foot[i * 4 + k] = (e.lo[k] + q[i * 4 + k]) * e.step }
  if (e.leaves) { const { nrm, pos } = o; for (let i = 0; i < n; i++) nrm[i * 4 + 3] ||= onDesk(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) }
  if (e.leaves) {
    const stems = o.tiny ?? o.idx; o = join(o, foliage(file, e, src, own, rich), wide)
    // from very far away every second leaf, and those a little larger
    if (!rich) { const { idx } = o, most = idx.length; o = join(o, foliage(file, e, src, own, rich, 2), wide); const leaves = o.idx.subarray(most); o.tiny = new Uint32Array(stems.length + leaves.length); o.tiny.set(stems); o.tiny.set(leaves, stems.length); o.idx = idx }
  }
  return Object.assign(o, { wide, sides: e.sides })
}
// the leaves: told by few numbers each (leaves.js)
const STILL = { thin: Math.round(0.72 * 255), tile: Math.round(4 / 15 * 255), velvet: Math.round(0.18 * 255) }
// the plants on the desks go away with the other small things there
const onDesk = (x, y, z) => { if (y < 0.8 || y > 1.4) return 0; for (const p of POTS) if (abs(x - p.x) < 0.4 && abs(z - p.z) < 0.4) return MARK.small + p.i; return 0 }
function foliage({ corners }, e, src, own, rich, every = 1) {
  const all = e.leaves, n = Math.ceil(all / every), big = every > 1 ? 1.34 : 1, pick = (a, wide) => { if (every === 1) return a; const o = new a.constructor(n * wide); for (let i = 0; i < n; i++) for (let k = 0; k < wide; k++) o[i * wide + k] = a[i * every * wide + k]; return o }, of = (k, wide, Kind) => pick(corners([...e[k], wide, all], Kind), wide / Kind.BYTES_PER_ELEMENT), at = of('at', 8, Uint16Array), pos = new Float32Array(n * 3), size = new Uint8Array(n * 2), light = new Uint8Array(all * own); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = (e.lo[k] + at[i * 4 + k]) * e.step; size[i * 2] = min(255, (at[i * 4 + 3] & 255) * big); size[i * 2 + 1] = min(255, (at[i * 4 + 3] >> 8) * big) }
  readCorners(src, e.lit[0], all, e.sides, KINDS, {}, light, 0, own); return grow({ n, own, pos, size, turn: of('turn', 4, Int8Array), dye: of('look', 4, Uint8Array), light: pick(light, own), still: STILL }, rich, onDesk)
}
const join = (a, b, wide) => { const n = a.n + b.n, two = (k, w, Kind) => { if (!a[k] && !b[k]) return undefined; const o = new Kind(n * w); if (a[k]) o.set(a[k], 0); if (b[k]) o.set(b[k], a.n * w); return o }, idx = new Uint32Array(a.idx.length + b.idx.length); idx.set(a.idx); for (let i = 0; i < b.idx.length; i++) idx[a.idx.length + i] = b.idx[i] + a.n; return { n, idx, pos: two('pos', 3, Float32Array), nrm: two('nrm', 4, Int8Array), all: two('all', wide, Uint8Array), uv: two('uv', 2, Float32Array), foot: two('foot', 4, Float32Array) } }
