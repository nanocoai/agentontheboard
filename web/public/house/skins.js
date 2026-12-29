// SPDX-License-Identifier: Apache-2.0
// What wood, plaster, linen and wool look like from close by: two stacks of pictures, pattern (its mean is 1) with roughness beside it,
// and relief. The page opens without them: from far away nobody sees them. So the stacks are there at once, empty, and `fill` paints
// them when the first floor from close by arrives.
import * as T from 'three/webgpu'
import { Fn, mix, screenUV, texture, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone, skin } from '../engine/load.js'
// the kinds of engine/craft.js that the house uses: [number there, colour picture, relief, how deep]
export const KINDS = [[1, 'oak', 'oak', 0.55], [4, 'plaster', 'plaster', 0.5], [5, null, 'linen', 0.9], [6, null, 'boucle', 0.8]]
export function skins() {
  const size = phone ? 512 : 1024, make = () => { const r = new T.RenderTarget(size, size, { depth: KINDS.length, type: T.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), t = r.texture; t.isArrayTexture = true; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = phone ? 4 : 12; return r }, A = make(), B = make(); let done = null
  const fill = renderer => done ??= (async () => {
    const all = await Promise.all(KINDS.map(async ([, m, b]) => [m && await skin(m, { srgb: true, repeat: true }), await skin(b + '-bump', { repeat: true })])), was = renderer.getRenderTarget()
    const at = vec2(screenUV.x, screenUV.y), M = texture(all[0][0], at), B0 = texture(all[0][1], at), M1 = texture(all[0][0], vec2(0.5)).level(12), B1 = texture(all[0][1], vec2(0.5)).level(12), what = uniform(0), has = uniform(0), mat = new T.NodeMaterial(), quad = new T.QuadMesh(mat)
    mat.fragmentNode = Fn(() => { const m = M.rgb.div(M1.rgb.max(0.01)), b = vec3(B0.b.div(B1.b.max(0.05)).mul(0.6).add(0.4)), c = mix(b, m, has); return mix(vec4(c.div(4).clamp().sqrt(), B0.b), vec4(B0.rgb, 1), what) })()
    all.forEach(([m, b], i) => { for (const [target, w] of [[A, 0], [B, 1]]) { what.value = w; has.value = m ? 1 : 0; M.value = M1.value = m ?? all[0][0]; B0.value = B1.value = b; renderer.setRenderTarget(target, i); quad.render(renderer) } }); mat.dispose(); renderer.setRenderTarget(was); for (const [m, b] of all) { m?.dispose(); b.dispose() }
  })().catch(e => { done = null; throw e })
  return { pattern: A.texture, relief: B.texture, fill }
}
