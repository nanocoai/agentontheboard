// The fine surface of petals and leaves, painted once: how steep it is along and across, veins, small unevenness.
// Six kinds, one shader: `kind` says which one is painted.
import * as T from 'three/webgpu'
import { Fn, If, abs, clamp, cos, dot, float, floor, fract, mix, pow, screenUV, sin, smoothstep, vec3, vec4 } from 'three/tsl'
import { uniform } from './uniform.js'
import { phone } from './load.js'
const number = (...names) => names.map(name => ({ name, type: 'float' }))
const hash = p => fract(sin(dot(p, vec3(127.1, 311.7, 74.7))).mul(43758.5453))
const noise = Fn(([p]) => { const i = floor(p).toVar(), f = fract(p).toVar(), u = f.mul(f).mul(f.mul(-2).add(3)).toVar(), h = (x, y, z) => hash(i.add(vec3(x, y, z))); return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), u.x), mix(h(0, 1, 0), h(1, 1, 0), u.x), u.y), mix(mix(h(0, 0, 1), h(1, 0, 1), u.x), mix(h(0, 1, 1), h(1, 1, 1), u.x), u.y), u.z) }).setLayout({ name: 'weaveNoise', type: 'float', inputs: [{ name: 'p', type: 'vec3' }] })
const heap = (p, n) => { let s = float(0), a = 0.5, q = p; for (let i = 0; i < n; i++) { s = s.add(noise(q).mul(a)); q = q.mul(2.03).add(vec3(17.1, 9.2, 3.3)); a *= 0.5 } return s }
const n = (u, v, a, b, z) => noise(vec3(u.mul(a), v.mul(b), z)), ridge = x => abs(x.mul(2).sub(1)).oneMinus(), pow2 = x => x.mul(x)
const kinds = [
  (u, v) => { const w = v.add(n(u, v, 5, 7, 3).sub(0.5).mul(0.035)); return pow2(ridge(n(u, w, 2.2, 44, 1))).mul(0.62).add(pow2(ridge(n(u, w, 5, 96, 5))).mul(0.3)).add(n(u, v, 26, 26, 9).mul(0.34)).add(n(u, v, 60, 60, 4).mul(0.12)) }, // poppy: crumpled silk
  (u, v) => cos(v.mul(6.2831853 * 3)).mul(0.5).add(0.5).mul(0.7).add(pow2(ridge(n(u, v, 4, 34, 2))).mul(0.25)).add(n(u, v, 90, 40, 6).mul(0.16)), // daisy: grooves, long cells
  (u, v) => cos(v.mul(6.2831853 * 11)).mul(0.5).add(0.5).mul(0.5).add(cos(v.mul(6.2831853 * 33)).mul(0.13)).add(n(u, v, 170, 22, 8).mul(0.3)).add(pow2(smoothstep(0, 0.12, abs(v.sub(0.5))).oneMinus()).mul(-0.7)), // grass: ribs
  (u, v) => { const m = abs(v.sub(0.5)), k = u.mul(11).sub(m.mul(9)), rib = pow(ridge(fract(k)), 7), mid = smoothstep(0, 0.05, m).oneMinus(), cells = pow2(ridge(n(u, v, 42, 42, 7))); return rib.mul(-0.55).sub(mid.mul(0.9)).add(cells.mul(-0.25)).add(n(u, v, 120, 120, 2).mul(0.12)).add(1) }, // leaf: ribs and cells
  (u, v) => heap(vec3(u.mul(30), v.mul(30), 3), 4).mul(1.5) // moss, pollen: grain
]
const high = Fn(([kind, u, v]) => { const o = float(0).toVar(); kinds.forEach((f, i) => If(kind.equal(i + 1), () => { o.assign(f(u, v)) })); return o }).setLayout({ name: 'weaveHigh', type: 'float', inputs: number('kind', 'u', 'v') })
export function weave(renderer) {
  const size = phone ? 512 : 1024, lines = kinds.length + 1, target = new T.RenderTarget(size, size, { depth: lines, type: T.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })
  const t = target.texture; t.isArrayTexture = true; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = phone ? 4 : 12
  const kind = uniform(0), m = new T.NodeMaterial(), quad = new T.QuadMesh(m), e = 1 / size, was = renderer.getRenderTarget()
  m.fragmentNode = Fn(() => { const u = screenUV.x, v = screenUV.y, h = (x, y) => high(kind, x, y); return vec4(h(u.add(e), v).sub(h(u.sub(e), v)).div(2 * e).div(128).add(0.5), h(u, v.add(e)).sub(h(u, v.sub(e))).div(2 * e).div(256).add(0.5), clamp(h(u, v), 0, 1), heap(vec3(u.mul(7), v.mul(7), kind.add(20)), 3)) })()
  for (let i = 0; i < lines; i++) { kind.value = i; renderer.setRenderTarget(target, i); quad.render(renderer) }
  renderer.setRenderTarget(was); m.dispose(); return t
}
