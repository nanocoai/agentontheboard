// The sky: painted once into a picture when the page opens (clouds, sun, depth), then only looked at. It cannot shimmer.
import * as T from 'three/webgpu'
import { Fn, clamp, dot, exp, float, floor, fract, max, mix, normalize, positionGeometry, positionWorld, cameraPosition, pow, screenUV, sin, smoothstep, texture, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from './uniform.js'
import { phone } from './load.js'
import { squash } from './light.js'
const hash = p => fract(sin(dot(p, vec3(127.1, 311.7, 74.7))).mul(43758.5453)), noise = Fn(([p]) => { const i = floor(p), f = fract(p), u = f.mul(f).mul(f.mul(-2).add(3)), h = (x, y, z) => hash(i.add(vec3(x, y, z))); return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), u.x), mix(h(0, 1, 0), h(1, 1, 0), u.x), u.y), mix(mix(h(0, 0, 1), h(1, 0, 1), u.x), mix(h(0, 1, 1), h(1, 1, 1), u.x), u.y), u.z) })
const heap = (p, n = 6) => { let s = float(0), a = 0.5, q = p; for (let i = 0; i < n; i++) { s = s.add(noise(q).mul(a)); q = q.mul(2.03).add(vec3(17.1, 9.2, 3.3)); a *= 0.5 } return s }
export const skies = {
  morning: { high: [0.13, 0.36, 0.86], low: [0.55, 0.78, 1.0], ground: [0.27, 0.47, 0.15], lit: [1.5, 1.42, 1.32], dark: [0.68, 0.76, 0.92], cover: 0.47, glow: [1.6, 1.25, 0.8], wood: [0.2, 0.4, 0.16] },
  golden: { high: [0.32, 0.36, 0.78], low: [1.5, 0.82, 0.55], ground: [0.34, 0.28, 0.24], lit: [2.0, 1.12, 0.8], dark: [0.62, 0.42, 0.62], cover: 0.47, glow: [3.2, 1.5, 0.6] },
  day: { high: [0.14, 0.38, 0.88], low: [0.58, 0.8, 1.02], ground: [0.27, 0.47, 0.15], lit: [1.5, 1.45, 1.38], dark: [0.72, 0.8, 0.94], cover: 0.47, glow: [1.4, 1.15, 0.8], wood: [0.2, 0.4, 0.16] },
  night: { high: [0.012, 0.02, 0.075], low: [0.09, 0.11, 0.3], ground: [0.02, 0.03, 0.09], lit: [0.34, 0.4, 0.78], dark: [0.035, 0.045, 0.14], cover: 0.56, glow: [0.35, 0.42, 0.8] }
}
export function paintSky(renderer, name, towards) {
  const k = skies[name], v = a => vec3(...a), target = new T.RenderTarget(phone ? 1536 : 2560, phone ? 768 : 1280, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })
  target.texture.wrapS = T.RepeatWrapping
  const material = new T.NodeMaterial(), L = new T.Vector3(...towards).normalize()
  material.fragmentNode = Fn(() => {
    const a = screenUV.x.mul(Math.PI * 2), b = screenUV.y.oneMinus().sub(0.5).mul(Math.PI), D = vec3(b.cos().mul(a.cos()), b.sin(), b.cos().mul(a.sin())).toVar(), up = D.y.max(0)
    const base = mix(v(k.low), v(k.high), pow(up, 0.55)).toVar(), s = max(dot(D, vec3(L.x, L.y, L.z)), 0)
    base.addAssign(v(k.glow).mul(pow(s, 6).mul(0.18).add(pow(s, 48).mul(0.55))))
    // Two layers of cloud on wide flat domes; each asks once more a step towards the sun, so its far side is dark.
    const layer = (high, size, cover, soft, share) => { const p = D.div(up.add(0.13)).mul(high), q = vec3(p.x, 0, p.z).mul(size), warp = heap(q.mul(0.7), 3), n = heap(q.add(vec3(warp.mul(1.6), float(high * 7), warp)), 6), on = smoothstep(cover, cover + soft, n), n2 = heap(q.add(vec3(warp.mul(1.6), float(high * 7), warp)).add(vec3(L.x, 0.35, L.z).mul(0.22)), 5), light = clamp(n.sub(n2).mul(4.2).add(0.55), 0, 1), thick = smoothstep(cover, cover + 0.34, n), body = mix(v(k.lit), v(k.dark), thick.mul(0.62).add(light.oneMinus().mul(0.55)).clamp()).add(v(k.glow).mul(pow(s, 10).mul(thick.oneMinus()).mul(0.55))); base.assign(mix(base, body, on.mul(smoothstep(0.015, 0.2, D.y)).mul(share))) }
    layer(1.7, 0.95, k.cover + 0.05, 0.3, 0.55); layer(1, 1.15, k.cover, 0.16, 0.95)
    const ring = a.mul(1), hill = (seed, rows, high, rough) => { const p = vec3(ring.cos().mul(rows), ring.sin().mul(rows), seed); return heap(p, 3).sub(0.42).mul(high).add(heap(p.mul(7), 3).sub(0.45).mul(rough)) }, air = mix(v(k.low), v(k.high), 0.12)
    const crowns = (seed, rows, size) => { const p = vec3(ring.cos().mul(rows), ring.sin().mul(rows), seed); return smoothstep(0.35, 0.75, heap(p, 2)).mul(heap(p.mul(5.5), 3)).mul(size) }
    for (const [seed, rows, high, rough, lift, trees, far, dye] of [[3.1, 1.6, 0.17, 0.006, 0.035, 0, 0.78, k.ground], [8.7, 2.4, 0.11, 0.008, 0.022, 0.016, 0.52, k.ground], [15.3, 3.6, 0.06, 0.008, 0.008, 0.034, 0.26, k.wood ?? k.ground]]) {
      const top = hill(seed, rows, high, rough).add(lift).add(trees ? crowns(seed + 2, rows * 3.2, trees) : 0), on = smoothstep(-0.0016, 0.0016, top.sub(D.y)), deep = clamp(top.sub(D.y).mul(14), 0, 1), dots = heap(vec3(ring.cos().mul(rows * 26), ring.sin().mul(rows * 26), D.y.mul(rows * 34)), 3)
      const land = v(dye).mul(mix(float(1.12), float(0.7), deep)).mul(dots.mul(0.7).add(0.62)).mul(mix(vec3(1), v(k.glow), 0.18)); base.assign(mix(base, mix(land, air, far), on))
    }
    base.assign(mix(base, v(k.ground).mul(mix(float(0.75), float(1), exp(D.y.mul(5)))), smoothstep(-0.03, 0, D.y).oneMinus()))
    return vec4(squash(base), 1)
  })()
  const quad = new T.QuadMesh(material), was = renderer.getRenderTarget()
  renderer.setRenderTarget(target); quad.render(renderer); renderer.setRenderTarget(was); material.dispose()
  return target.texture
}
// A ball around everything. a and b: two hours, mixed by light.b.
export function dome(light, a, b = null, { turn = 0 } = {}) {
  const material = new T.NodeMaterial(); Object.assign(material, { side: T.BackSide, depthWrite: false })
  material.fragmentNode = Fn(() => {
    const D = normalize(positionWorld.sub(cameraPosition)), at = vec2(D.z.atan(D.x).div(Math.PI * 2).add(turn), float(0.5).sub(D.y.asin().div(Math.PI))), read = t => texture(t, at).level(0).rgb
    const s = b ? mix(read(a), read(b), light.b.div(light.a.add(light.b).max(1e-3))) : read(a)
    const c = s.div(max(s.r, max(s.g, s.b)).min(0.985).oneMinus())
    return light.finish(c.mul(light.fill), { P: cameraPosition.add(D.mul(20)) }).mul(vec4(1, 1, 1, 0)).add(vec4(0, 0, 0, 80))
  })()
  const mesh = new T.Mesh(new T.SphereGeometry(150, 32, 20), material); mesh.name = 'sky'; mesh.renderOrder = 1; mesh.frustumCulled = false
  mesh.onBeforeRender = (_, __, camera) => { mesh.position.copy(camera.position); mesh.updateMatrixWorld() }
  return mesh
}
export { noise, heap, positionGeometry, uniform }
