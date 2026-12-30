// SPDX-License-Identifier: Apache-2.0
// A character of a pack, made ready for the robots of the office (engine/robots.js): the same bones and moves as the six, with a shape, a
// picture and a face of its own. web/tools/cast.mjs packs it into one file.
//   const model = await adopt(bytes)       then kit.models[model.id] = model and kit.make(model.id), office/crowd.js: join(model.id)
import * as T from 'three/webgpu'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { geometry, lists, phone } from '../engine/load.js'
import { open } from './cast-file.js'
import { PART, bright, code, linear, shellIn } from './parts.js'
const { max, min, round } = Math, REST = 0.3432 // where the hips of the six are: the moves were made for them
const canvas = (w, h) => globalThis.OffscreenCanvas ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h })
// Two sizes of the picture: the one the graphics card gets, and a small one to read colours from
async function seen(bytes, [w, h]) {
  const blob = new Blob([bytes], { type: 'image/webp' }), k = phone ? 0.5 : 1, image = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(k < 1 && { resizeWidth: w * k, resizeHeight: h * k, resizeQuality: 'high' }) })
  const map = Object.assign(new T.Texture(image), { flipY: false, colorSpace: T.SRGBColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: phone ? 2 : 8, needsUpdate: true })
  const a = round(w / 4), b = round(h / 4), c = canvas(a, b), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(image, 0, 0, a, b); const px = x.getImageData(0, 0, a, b).data
  return { map, at: (u, v) => { const o = (min(b - 1, max(0, round(v * b - 0.5))) * a + min(a - 1, max(0, round(u * a - 0.5)))) * 4; return [px[o], px[o + 1], px[o + 2]] } }
}
export async function adopt(raw) {
  const { text: e, lists: bytes } = open(raw); await MeshoptDecoder.ready; const file = lists(bytes), picture = e.skin && await seen(bytes.slice(e.skin[0], e.skin[0] + e.skin[1]), e.size)
  const pos = file.places(e, e.pos), nrm = file.corners(e.nrm, Int8Array), tint = file.corners(e.paint, Uint8Array), uv = file.corners(e.uv, Uint16Array), n = e.count, away = new Uint8Array(n), shell = linear(e.shell ?? e.colour), lum = max(0.01, bright(shell)), lin = v => (v / 255) ** 2.2
  // from far away nobody sees the picture: there each corner has the colour that the picture has around it, and knows whether that is the shell
  if (picture) for (let i = 0; i < n; i++) if (nrm[i * 4 + 3] === code(PART.picture)) { const c = picture.at(uv[i * 2] / 65535, uv[i * 2 + 1] / 65535), l = c.map(lin); tint.set(c, i * 4); away[i] = shellIn(l, shell) > 0.5 ? code(PART.shell, bright(l) / lum) : 0 }
  const g = geometry({ position: [pos, 3], normal: [nrm, 4, true], skinIndex: [file.corners(e.jnt, Uint8Array), 4], skinWeight: [file.corners(e.wgt, Uint8Array), 4, true], tint: [tint, 4, true], surf: [file.corners(e.surf, Uint8Array), 4, true], uv: [uv, 2, true] }, file.order(phone ? e.few : e.idx)); g.boundingSphere = new T.Sphere(new T.Vector3(0, e.tall * 0.55, 0), e.tall * 0.95)
  const f = e.face && geometry({ position: [file.places(e.face, e.face.pos), 3], normal: [file.corners(e.face.nrm, Int8Array), 4, true], uv: [file.corners(e.face.uv, Uint16Array), 2, true] }, file.order(e.face.idx)), lo = min(...shell), way = shell.map(v => v - lo), l = Math.hypot(...way) || 1
  return { ...e, g, f, set: 'office', root: [0, e.top, 0], picture: picture?.map ?? null, hue: new T.Vector4(...way.map(v => v / l), lum), low: e.bones.find(b => b.name === 'pelvis').at[1] - REST, away, crowd: [e.few, e.mid, e.far].map(o => file.order(o)), pack: true }
}
