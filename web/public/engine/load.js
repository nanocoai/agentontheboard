// Files, unpacking, and how far along we are.
import * as T from 'three/webgpu'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
const base = new URL('../assets/', import.meta.url), kept = new Map()
export const ask = new URLSearchParams(location.search)
// phone: fewer triangles, smaller light pictures, no blur of the distance. ?tier=phone or ?tier=desk to try the other one (a link may say ?quality=low).
const tier = ask.get('tier') ?? { low: 'phone', high: 'desk' }[ask.get('quality')]
export const phone = tier ? tier === 'phone' : matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/.test(navigator.userAgent)
// Draw with WebGL 2, not with WebGPU: by ?gl, and in Firefox. Its WebGPU is young and nobody has seen these worlds in it, while everything was looked at
// there with WebGL 2. ?gpu tries the other one
export const webgl = ask.has('gl') || !ask.has('gpu') && /\bFirefox\//.test(navigator.userAgent)
let files = 0, done = 0
export const arrived = () => files ? done / files : 0
// (a line that breaks for a moment is no reason to give up: twice more, then the next one who asks may try again)
const get = (path, n = 0) => fetch(new URL(path, base)).then(r => { if (!r.ok) throw Object.assign(Error(`${path} did not arrive (${r.status}).`), { sure: r.status < 500 && r.status !== 429 }); return r.arrayBuffer() }).catch(e => { if (e.sure || n > 1) throw e; return new Promise(r => setTimeout(r, 700 * (n + 1))).then(() => get(path, n + 1)) })
export const bytes = path => { if (!kept.has(path)) { files++; kept.set(path, get(path).then(b => { done++; return b }, e => { files--; kept.delete(path); throw e })) } return kept.get(path) }
// the same for what is needed only one time: nobody keeps it afterwards
export const once = path => bytes(path).finally(() => kept.delete(path))
// A script of the page that comes only when somebody needs it: again(() => import('./it.js')). Whoever asks for it asks once, so a line that breaks at that moment must not leave
// it out until the page is opened again: it is asked for after a second, after two, four … and then every half a minute, for some minutes
export const again = async (get, n = 14, wait = 1000) => { for (; ; wait = Math.min(30_000, wait * 2)) try { return await get() } catch (e) { if (!--n) throw e; await new Promise(r => setTimeout(r, wait)) } }
// something else that takes time and that the bar of the waiting picture should know
export const counted = job => { files++; return job.then(v => { done++; return v }) }
export const json = async path => JSON.parse(new TextDecoder().decode(await bytes(path)))
export async function picture(path, { srgb = false, repeat = false, sharp = phone ? 4 : 12, mips = true } = {}) {
  const image = await createImageBitmap(new Blob([await bytes(path)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  kept.delete(path)
  const t = new T.Texture(image)
  Object.assign(t, { flipY: false, colorSpace: srgb ? T.SRGBColorSpace : T.NoColorSpace, generateMipmaps: mips, minFilter: mips ? T.LinearMipmapLinearFilter : T.LinearFilter, magFilter: T.LinearFilter, anisotropy: sharp, needsUpdate: true })
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
// A surface (wood, cloth, grass: assets/skin). A phone paints it 512 steps wide, so it gets a picture of that size (web/tools/skin-phone.mjs
// makes them). Bark and soil are not larger for anybody.
export const skin = (name, how) => picture(phone && !/^(?:bark|soil)/.test(name) ? `skin/phone/${name}.webp` : `skin/${name}.webp`, how)
// A packed file: [from, length, stride, count] for corners, [from, length, count] for the order of the triangles.
export function lists(all) {
  const corners = ([at, long, stride, count], Kind) => { const out = new Uint8Array(count * stride); MeshoptDecoder.decodeVertexBuffer(out, count, stride, all.subarray(at, at + long)); return new Kind(out.buffer) }
  const order = ([at, long, count]) => { const out = new Uint8Array(count * 4); MeshoptDecoder.decodeIndexBuffer(out, count, 4, all.subarray(at, at + long)); const wide = new Uint32Array(out.buffer); let top = 0; for (const i of wide) if (i > top) top = i; return top < 65535 ? Uint16Array.from(wide) : wide }
  // places are stored as steps of 1/65536 of the box
  const places = (e, r) => { const q = corners(r, Uint16Array), n = q.length / 4, out = new Float32Array(n * 3), k = e.span / 65535; for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) out[i * 3 + a] = e.lo[a] + q[i * 4 + a] * k; return out }
  return { corners, order, places }
}
export async function pack(path) { const [raw] = await Promise.all([bytes(path), MeshoptDecoder.ready]); return { ...lists(new Uint8Array(raw)), raw } }
export const geometry = (parts, order) => { const g = new T.BufferGeometry(); for (const [name, [data, size, normal]] of Object.entries(parts)) if (data) g.setAttribute(name, new T.BufferAttribute(data, size, normal ?? false)); if (order) g.setIndex(new T.BufferAttribute(order, 1)); return g }
