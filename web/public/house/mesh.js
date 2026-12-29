// SPDX-License-Identifier: Apache-2.0
// The shapes of the house as tools/house/pack.mjs packed them, made ready for the graphics card. The house has parts (base: what is
// the same on every floor; side0 to side3: the right end of a floor; top: the garden on the roof; ground), and each part has a list for
// each paint: floor, solid, print, leaf (and base has `roof`: only the sun sees it). Every part is known in two ways: `few`, for the whole
// house from far away, one small file that opens the page; and `near`, one file for each part, which comes when somebody goes there. A
// list of `few` has a second order of far fewer triangles over the same corners (`tiny`), for tall houses and small screens.
import * as T from 'three/webgpu'
import { geometry, json, once } from '../engine/load.js'
import { readAir } from '../office/light-pack.js'
import { KINDS, unpack } from './unpack.js'
let book = null
export const guide = () => book ??= json('house/house.json').catch(e => { book = null; throw e })
// lists of numbers become shapes
const dress = o => {
  if (!o.nrm) return geometry({ position: [o.pos, 3] }, o.idx); const g = geometry({ position: [o.pos, 3], normal: [o.nrm, 4, true] }, o.idx), b = new T.InterleavedBuffer(o.all, o.wide), put = (name, from) => g.setAttribute(name, new T.InterleavedBufferAttribute(b, 4, from, true)); put('tint', 0); put('surf', 4); for (let s = 0; s < o.sides; s++) for (let k = 0; k < KINDS; k++) put(`bake${s}${k}`, 8 + (s * KINDS + k) * 4)
  if (o.tiny) g.tiny = new T.BufferAttribute(o.tiny, 1); if (o.uv) g.setAttribute('uv', new T.BufferAttribute(o.uv, 2)); if (o.foot) g.setAttribute('grow', new T.BufferAttribute(o.foot, 4)); return g
}
// beside: a helper unpacks it while the page goes on. Where there are no helpers, or one does not start, the page does it
const beside = (raw, parts, rich) => new Promise((yes, no) => { const w = new Worker(new URL('./unpack-worker.js', import.meta.url), { type: 'module' }), end = (f, v) => { w.terminate(); f(v) }; w.onmessage = ({ data }) => data.wrong ? end(no, Error(data.wrong)) : end(yes, data.made); w.onerror = e => { e.preventDefault?.(); end(no, Error('the helper did not start')) }; w.postMessage({ raw, parts, rich }, [raw]) })
const all = async (path, parts, rich, helped = false) => { let made; if (helped) try { made = await beside(await once(path), parts, rich) } catch {} made ??= await unpack(await once(path), parts, rich); return Object.fromEntries(Object.entries(made).map(([part, lists]) => [part, Object.fromEntries(Object.entries(lists).map(([paint, o]) => [paint, dress(o)]))])) }
/** The whole house from far away: { base: { floor, solid, print, leaf, roof }, side0, …, top, ground }. */
export const few = async () => all('house/few.bin', (await guide()).few, false)
/** One part from close by: { floor, solid, print, leaf }. */
export const near = async part => { const g = await guide(), path = `house/near-${part}.bin`, out = await all(path, { [part]: g.near[part] }, true, true); return out[part] }
/** The light in the air: three pictures of a room, on the left half that of a floor, on the right half that of the roof. */
export async function air() {
  const { air: a, tops } = await guide(), src = new Uint8Array(await once('house/air.bin')), [w, h, d] = a.n; return { n: a.n, zones: [a.floor, a.roof], pictures: a.at.map((from, k) => { const [points] = readAir(src, from, w * 2, h * 6, d, w, h, {}), t = new T.Data3DTexture(points, w * 2, h * 6, d); Object.assign(t, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1, needsUpdate: true }); return { picture: t, top: tops[k] } }) }
}
const ROUND = new T.Sphere(new T.Vector3(2, 2, 2), 40) // (nobody has to measure them: the house itself knows which floors are in the picture)
/** The same shape drawn many times: `spot` holds for each time [height, number of the floor, …]. */
export function times(g, most, order = g.index) { const o = new T.InstancedBufferGeometry(); for (const [k, v] of Object.entries(g.attributes)) o.setAttribute(k, v); o.setIndex(order); const s = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4); s.setUsage(T.DynamicDrawUsage); o.setAttribute('spot', s); o.instanceCount = 0; o.boundingSphere = ROUND; return o }
