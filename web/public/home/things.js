// SPDX-License-Identifier: Apache-2.0
// The furniture as the page gets it: one packed file for each thing (tools/home/pack.mjs says what is in there), fetched when a room needs it.
//   const t = await thing('duck-xl')      t.head: its size, parts, lamps, seats; t.groups: shapes, ready for many copies; t.cells: boxes for the light
import * as T from 'three/webgpu'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { once } from '../engine/load.js'
import { K } from './kinds.js'
const known = new Map(), here = new Map()
// one corner as the graphics card gets it: place (3 numbers), place in its picture (2), and 12 bytes: direction and open air, colour and roughness, kind, metal, varnish, softness
function unpack(raw) {
  const all = new Uint8Array(raw), n = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + n))), body = all.subarray(4 + n)
  const rows = ([at, long, stride, count]) => { const o = new Uint8Array(count * stride); MeshoptDecoder.decodeVertexBuffer(o, count, stride, body.subarray(at, at + long)); return o }
  const order = ([at, long, count]) => { const o = new Uint8Array(count * 4); MeshoptDecoder.decodeIndexBuffer(o, count, 4, body.subarray(at, at + long)); const wide = new Uint32Array(o.buffer); let top = 0; for (const i of wide) if (i > top) top = i; return top < 65535 ? Uint16Array.from(wide) : wide }
  const u = rows(head.corners), V = new DataView(u.buffer), N = u.length / 24, pos = new Float32Array(N * 3), uv = new Float32Array(N * 2), more = new Uint8Array(N * 12), { lo, step, uv: [from, wide] } = head
  for (let i = 0; i < N; i++) {
    const o = i * 24, kind = u[o + 16], own = kind === K.print; for (let a = 0; a < 3; a++) { pos[i * 3 + a] = lo[a] + V.getUint16(o + a * 2, true) * step; more[i * 12 + a] = V.getInt8(o + 8 + a) + 127; more[i * 12 + 4 + a] = u[o + 12 + a]; more[i * 12 + 9 + a] = u[o + 17 + a] }
    more[i * 12 + 3] = u[o + 6]; more[i * 12 + 7] = u[o + 15]; more[i * 12 + 8] = kind * 17; for (let a = 0; a < 2; a++) { const q = V.getUint16(o + 20 + a * 2, true) / 65535; uv[i * 2 + a] = own ? q : from + q * wide }
  }
  const place = new T.BufferAttribute(pos, 3), at = new T.BufferAttribute(uv, 2), rest = new T.InterleavedBuffer(more, 12), attributes = { position: place, uv: at, normal: new T.InterleavedBufferAttribute(rest, 4, 0, true), tint: new T.InterleavedBufferAttribute(rest, 4, 4, true), surf: new T.InterleavedBufferAttribute(rest, 4, 8, true) }
  // all triangles, and behind them the fewer ones for whoever is far away. fine, few: [from, how many]
  const groups = head.groups.map(([part, clear, fine, few]) => { const a = order(fine), n = a.length, b = few[0] === fine[0] ? null : order(few), all = b ? new (a.BYTES_PER_ELEMENT > b.BYTES_PER_ELEMENT ? a : b).constructor(n + b.length) : a; if (b) { all.set(a); all.set(b, n) } return { part, clear: !!clear, order: new T.BufferAttribute(all, 1), fine: [0, n], few: b ? [n, b.length] : [0, n] } })
  const cells = head.cells && { n: head.cells.n, from: head.cells.from, data: new Uint16Array(rows(head.cells.data).buffer) }, ground = head.ground && { ...head.ground, data: rows(head.ground.data) }
  return { id: head.id, head, attributes, groups, cells, ground, lo, hi: head.hi, parts: [{ name: '', at: [0, 0, 0] }, ...head.parts] }
}
export const thing = id => { if (!known.has(id)) known.set(id, Promise.all([once(`home/${id}.bin`), MeshoptDecoder.ready]).then(([raw]) => { const t = unpack(raw); here.set(id, t); return t }).catch(e => { known.delete(id); throw e })); return known.get(id) }
// is it here already? (or null)
export const at_hand = id => here.get(id) ?? null
export const fetchAll = ids => Promise.all([...new Set(ids)].map(async id => { try { await thing(id) } catch (e) { console.warn('home:', id, e.message) } }))
