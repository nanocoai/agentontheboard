// SPDX-License-Identifier: Apache-2.0
// A helper beside the page: it turns somebody's 3D model into one of ours (model.js) while the page goes on. own.js starts it, and stops it
// when it takes too long: then the file is to blame, and the page has noticed nothing.
import { MeshoptDecoder } from '../vendor/three/examples/jsm/libs/meshopt_decoder.module.js'
import { MeshoptSimplifier } from '../vendor/three/examples/jsm/libs/meshopt_simplifier.module.js'
import { Wrong } from './glb.js'
import { convert, packed } from './model.js'
const canvas = (w, h) => new OffscreenCanvas(w, h), picture = async (bytes, type, [w, h]) => { const image = await createImageBitmap(new Blob([bytes], { type }), { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', premultiplyAlpha: 'none' }); return { image, width: w, height: h } }
onmessage = async ({ data: { raw, keep, ...how } }) => {
  try {
    const { sheet, ...base } = await convert(raw, { ...how, canvas, picture, decoder: MeshoptDecoder, simplifier: MeshoptSimplifier }); let file = null
    // what is kept for everybody: small, and nothing in it but what one sees
    if (keep) { let print = null; if (sheet) { let b = await sheet.convertToBlob({ type: 'image/webp', quality: 0.88 }); if (b.type !== 'image/webp') b = await sheet.convertToBlob({ type: 'image/jpeg', quality: 0.9 }); print = { type: b.type, bytes: new Uint8Array(await b.arrayBuffer()) } } file = packed(base, print) }
    base.picture = sheet ? await createImageBitmap(sheet) : null; const all = new Set([base.picture, file?.buffer]); for (const v of [...Object.values(base), ...Object.values(base.face ?? {})]) if (ArrayBuffer.isView(v)) all.add(v.buffer); postMessage({ base, file }, [...all].filter(Boolean))
  } catch (e) { postMessage({ wrong: e?.message ?? String(e), plain: e instanceof Wrong }) }
}
Promise.all([MeshoptDecoder.ready, MeshoptSimplifier.ready]).then(() => postMessage({ ready: true }), e => postMessage({ wrong: e.message }))
