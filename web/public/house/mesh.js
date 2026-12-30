// SPDX-License-Identifier: Apache-2.0
// The shapes of the house as tools/house/pack.mjs packed them, made ready for the graphics card. The house has parts (base: what every
// floor has; desks: what every team has; calm and side0 to side3: the first four rooms; a style or a hall: all of another room; top: the
// garden on the roof; ground), and each part has a list for each paint: floor, solid, print, leaf (and base has `roof`: only the sun sees
// it). Every part is known in two ways: `few`, for the whole house from far away: one file with what every house has opens the page, with one
// more for each kind of room that is in this house; and `near`, one file for each part, which comes when somebody goes there. A list of
// `few` has a second order of far fewer triangles over the same corners (`tiny`), for tall houses and small screens.
import * as T from 'three/webgpu'
import { geometry, once } from '../engine/load.js'
import { readAir } from '../office/light-pack.js'
import { KINDS, TOPS, open, unpack } from './unpack.js'
// lists of numbers become shapes
const dress = o => {
  if (!o.nrm) return geometry({ position: [o.pos, 3] }, o.idx); const g = geometry({ position: [o.pos, 3], normal: [o.nrm, 4, true] }, o.idx), b = new T.InterleavedBuffer(o.all, o.wide), put = (name, from) => g.setAttribute(name, new T.InterleavedBufferAttribute(b, 4, from, true)); put('tint', 0); put('surf', 4); for (let s = 0; s < o.sides; s++) for (let k = 0; k < KINDS; k++) put(`bake${s}${k}`, 8 + (s * KINDS + k) * 4)
  if (o.tiny) g.tiny = new T.BufferAttribute(o.tiny, 1); if (o.uv) g.setAttribute('uv', new T.BufferAttribute(o.uv, 2)); if (o.foot) g.setAttribute('grow', new T.BufferAttribute(o.foot, 4)); return g
}
// beside: a helper unpacks it while the page goes on. Where there are no helpers, or one does not start, the page does it
const beside = (raw, rich) => new Promise((yes, no) => { const w = new Worker(new URL('./unpack-worker.js', import.meta.url), { type: 'module' }), end = (f, v) => { w.terminate(); f(v) }; w.onmessage = ({ data }) => data.wrong ? end(no, Error(data.wrong)) : end(yes, data.made); w.onerror = e => { e.preventDefault?.(); end(no, Error('the helper did not start')) }; w.postMessage({ raw, rich }, [raw]) })
const all_ = async (raw, helped = false, rich = false, again = null) => { let made; if (helped) try { made = await beside(raw, rich) } catch { raw = await again?.() ?? raw } made ??= await unpack(raw, rich); return Object.fromEntries(Object.entries(made).map(([part, lists]) => [part, Object.fromEntries(Object.entries(lists).map(([paint, o]) => [paint, dress(o)]))])) }, all = async (path, rich, helped = false) => all_(await once(path), helped, rich, () => once(path))
/** What every house has, from far away: { base: { floor, solid, print, leaf, roof }, desks, top, ground, and what moves }. */
export const few = () => all('house/few.bin', false)
/** Another part from far away: { lists: { floor, solid, … } }, and of a room also gain (how bright it is, against the first four), sun (does it come in), air. helped: while the page goes on. */
export const room = async (part, helped = false) => { const path = `house/${part}-few.bin`, raw = await once(path), { head, all: src } = open(raw), a = head.air && zone(src, head.air); return { ...head, lists: (await all_(raw, helped, false, () => once(path)))[part], air: a } }
/** One part from close by: { floor, solid, print, leaf }. */
export const near = async part => (await all(`house/${part}-near.bin`, true, true))[part]
// The light in the air of a room was kept at every second point in x and z: three pictures of [w * 2 - 1, h * 6, d * 2]
function zone(src, { n: [w, h, d], at }) {
  const W = w * 2 - 1, D = d * 2; return at.map(from => { const [p] = readAir(src, from, w, h * 6, d, w, h, {}), o = new Uint8Array(W * h * 6 * D * 4); for (let z = 0; z < D; z++) for (let y = 0; y < h * 6; y++) for (let x = 0; x < W; x++) { const x0 = x >> 1, x1 = Math.min(w - 1, x0 + (x & 1)), z0 = z >> 1, z1 = Math.min(d - 1, z0 + (z & 1)); for (let c = 0; c < 4; c++) o[((z * h * 6 + y) * W + x) * 4 + c] = (p[((z0 * h * 6 + y) * w + x0) * 4 + c] + p[((z0 * h * 6 + y) * w + x1) * 4 + c] + p[((z1 * h * 6 + y) * w + x0) * 4 + c] + p[((z1 * h * 6 + y) * w + x1) * 4 + c]) / 4 } return o })
}
/** The light in the air: three pictures, side by side in x that of a floor, that of the roof, and those of the other rooms (`more` places are free). put(k, room.air): fills place k. */
export async function air(more = 0) {
  const { head: { n, zones, at }, all: src } = open(await once('house/air.bin')), [w, h, d] = n, W = w * (2 + more), H6 = h * 6, pictures = at.map((from, k) => { const [points] = readAir(src, from, w * 2, H6, d, w, h, {}), o = new Uint8Array(W * H6 * d * 4); for (let i = 0; i < H6 * d; i++) o.set(points.subarray(i * w * 2 * 4, (i + 1) * w * 2 * 4), i * W * 4); const t = new T.Data3DTexture(o, W, H6, d); Object.assign(t, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1, needsUpdate: true }); return { picture: t, top: TOPS[k] } })
  return { n, wide: 2 + more, zones, pictures, put(k, a) { a.forEach((o, j) => { const t = pictures[j].picture; for (let i = 0; i < H6 * d; i++) t.image.data.set(o.subarray(i * w * 4, (i + 1) * w * 4), (i * W + k * w) * 4); t.needsUpdate = true }) } }
}
const ROUND = new T.Sphere(new T.Vector3(2, 2, 2), 40) // (nobody has to measure them: the house itself knows which floors are in the picture)
/** The same shape drawn many times: `spot` holds for each time [height, number of the floor, …]. */
export function times(g, most, order = g.index) { const o = new T.InstancedBufferGeometry(); for (const [k, v] of Object.entries(g.attributes)) o.setAttribute(k, v); o.setIndex(order); const s = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4); s.setUsage(T.DynamicDrawUsage); o.setAttribute('spot', s); o.instanceCount = 0; o.boundingSphere = ROUND; return o }
