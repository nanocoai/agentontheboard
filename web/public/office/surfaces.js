// The surfaces of the tower, painted once into two stacks of pictures: pattern (its mean is about 1, with roughness beside it)
// and relief (how steep, how high). Wood, plaster and cloth come from photographs, stone and tiles are worked out here.
import * as T from 'three/webgpu'
import { Fn, If, abs, cos, dot, float, floor, fract, length, max, min, mix, mod, pow, screenUV, select, sin, smoothstep, sqrt, step, texture, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone, skin } from '../engine/load.js'
// in the order of KIND in kit.js, from 1 on: how deep the relief is
export const DEPTH = [0.5, 0.75, 0.1, 0.16, 0.5, 1.9, 2.3, 0.85, 0.55, 0.8, 1.0, 0.5], LAYERS = DEPTH.length
const h1 = p => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)), h2 = p => fract(sin(vec2(dot(p, vec2(269.5, 183.3)), dot(p, vec2(113.5, 271.9)))).mul(43758.5453))
const noise = (p, n) => { const i = floor(p), f = fract(p), u = f.mul(f).mul(f.mul(-2).add(3)), h = (x, y) => h1(mod(i.add(vec2(x, y)), n)); return mix(mix(h(0, 0), h(1, 0), u.x), mix(h(0, 1), h(1, 1), u.x), u.y) }
const heap = (p, n, o) => { let s = float(0), a = 0.5, q = p.mul(n), m = n; for (let i = 0; i < o; i++) { s = s.add(noise(q.add(i * 0.37), float(m)).mul(a)); q = q.mul(2); m *= 2; a *= 0.5 } return s }
// the nearest and second nearest of points strewn over n x n cells: [distance, second distance, number of the cell]
const cells = (p, n, wild = 0.8) => { const q = p.mul(n), i = floor(q), f = fract(q); let a = float(9), b = float(9), id = vec2(0); for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const c = mod(i.add(vec2(x, y)), n), o = h2(c).sub(0.5).mul(wild).add(0.5), d = length(vec2(x, y).add(o).sub(f)); b = min(max(a, d), b); id = select(d.lessThan(a), c, id); a = min(a, d) } return [a, b, id] }
export async function surfaces(renderer) {
  const size = phone ? 512 : 1024, load = (n, o) => skin(n, { repeat: true, ...o }), [oak, plaster, oakB, plasterB, linenB, woolB, soilB, grassB] = await Promise.all([load('oak', { srgb: true }), load('plaster', { srgb: true }), ...['oak', 'plaster', 'linen', 'boucle', 'soil', 'grass'].map(n => load(n + '-bump'))])
  const photo = (map, bump, at, strong = 0.6) => { const m = map ? texture(map, at).rgb.div(texture(map, vec2(0.5)).level(12).rgb.max(0.01)) : null, b = texture(bump, at); return { c: m ?? vec3(b.b.div(texture(bump, vec2(0.5)).level(12).b.max(0.05)).mul(strong).add(1 - strong).max(0.05)), rough: b.b, slope: b.rg.mul(2).sub(1), high: b.b } }
  // for worked out ones: height(p) gives the relief, colour(p) the paint
  const made = (high, paint) => at => { const e = 1 / size, s = vec2(high(at.sub(vec2(e, 0))).sub(high(at.add(vec2(e, 0)))), high(at.sub(vec2(0, e))).sub(high(at.add(vec2(0, e))))), o = paint(at); return { slope: s, high: high(at), ...o } }
  const veins = p => { const w = heap(p, 3, 6), v = heap(p.add(0.31), 5, 5), a = abs(sin(p.x.mul(2).add(p.y.mul(1)).mul(Math.PI).add(w.mul(9)))), b = abs(sin(p.x.mul(-1).add(p.y.mul(3)).mul(Math.PI).add(v.mul(11)))); return pow(a.oneMinus(), 7).mul(1).add(pow(b.oneMinus(), 14).mul(0.55)) }
  const tile = p => { const q = p.mul(vec2(6, 6)), i = floor(q), f = fract(q), e = min(min(f.x, f.x.oneMinus()), min(f.y, f.y.oneMinus())); return [i, f, e] }
  const paints = [
    at => photo(oak, oakB, at),
    at => { const s = floor(at.x.mul(4)), u = fract(at.x.mul(4)), joint = fract(s.mul(0.618).add(0.21)), y = fract(at.y.add(joint)), p = photo(oak, oakB, vec2(u.mul(0.24).add(s.mul(0.31)), at.y.add(s.mul(0.37)))), e = min(min(u, u.oneMinus()).mul(0.25), min(y, y.oneMinus()).mul(0.7)), gap = smoothstep(0.0018, 0.0045, e).oneMinus(), round = smoothstep(0.002, 0.011, e).oneMinus(), shade = h1(vec2(s, 3)).mul(0.3).add(0.85); return { c: p.c.mul(shade).mul(gap.mul(-0.85).add(1)), rough: p.rough.mul(0.8).add(gap.mul(0.4)), slope: p.slope.add(vec2(select(u.greaterThan(0.5), 1, -1).mul(select(min(u, u.oneMinus()).mul(0.25).lessThan(0.011), 1, 0)).mul(round).mul(0.6), 0)), high: p.high.sub(gap) } },
    made(p => float(0), p => { const v = veins(p), cloud = heap(p.add(0.7), 4, 5); return { c: mix(vec3(0.55, 0.62, 0.6).mul(cloud.mul(1.2).add(0.35)), vec3(3.2, 3.1, 2.7), v.clamp().mul(0.8)), rough: float(0.4) } }),
    made(p => float(0), p => { const [a, b, i] = cells(p, 30, 0.9), [c, d, j] = cells(p.add(0.013), 84, 0.9), k = h1(i.add(7)), m = h1(j.add(3)), big = smoothstep(0.02, 0.05, b.sub(a).sub(0.14)).mul(step(0.35, k)), small = smoothstep(0.02, 0.06, d.sub(c).sub(0.12)).mul(step(0.45, m)), hue = t => mix(mix(vec3(1.22, 1.2, 1.16), vec3(0.66, 0.65, 0.66), step(0.62, t)), vec3(1.1, 0.86, 0.72), step(0.9, t)); return { c: mix(mix(vec3(1.0, 0.98, 0.95), hue(fract(m.mul(7.3))), small.mul(0.8)), hue(fract(k.mul(9.1))), big), rough: float(0.45) } }),
    at => photo(plaster, plasterB, at), at => photo(null, linenB, at, 1.1), at => photo(null, woolB, at, 1.5),
    made(p => { const [a, b] = cells(p.add(heap(p, 6, 3).mul(0.02)), 34, 0.95); return smoothstep(0, 0.3, b.sub(a)).mul(5).add(heap(p, 60, 2).mul(1.5)) }, p => { const [a, b] = cells(p.add(heap(p, 6, 3).mul(0.02)), 34, 0.95); return { c: vec3(heap(p, 4, 4).mul(0.6).add(0.7)).mul(smoothstep(0, 0.2, b.sub(a)).mul(0.3).add(0.72)), rough: smoothstep(0, 0.3, b.sub(a)).oneMinus().mul(0.4).add(0.45) } }),
    // the front of a rack: twelve flat machines one over the other, with small lights in groups. The brightness of the paint says how much it shines.
    made(p => { const y = fract(p.y.mul(24)); return smoothstep(0, 0.1, y).mul(smoothstep(0.9, 1, y).oneMinus()).mul(9) }, p => { const row = floor(p.y.mul(24)), kind = h1(vec2(row, 5)), n = mix(float(28), float(44), step(0.5, kind)), x = p.x.mul(n), i = vec2(floor(x), row), f = vec2(fract(x), fract(p.y.mul(24))), group = step(0.35, h1(vec2(floor(i.x.div(6)), row.add(40)))), on = step(0.42, h1(i)).mul(group), d = max(abs(f.x.sub(0.5)).mul(1.5), abs(f.y.sub(0.5)).mul(2.4)), dot1 = smoothstep(0.36, 0.5, d).oneMinus(), vent = step(0.5, fract(p.x.mul(90))).mul(step(group, 0.5)).mul(0.12); return { c: vec3(on.mul(dot1).mul(h1(i.add(9)).mul(2.4).add(1.0)).add(vent.mul(0.25)).add(0.02)), rough: h1(i.add(17)) } }),
    made(p => { const [i, f, e] = tile(p), t = h2(i.add(3)).sub(0.5); return smoothstep(0.015, 0.07, e).mul(4).add(f.x.sub(0.5).mul(t.x).add(f.y.sub(0.5).mul(t.y)).mul(9)).add(noise(p.mul(24), float(24)).mul(1.2)) }, p => { const [i, , e] = tile(p); return { c: mix(vec3(0.62, 0.6, 0.55), vec3(h1(i.add(11)).mul(0.62).add(0.7)).mul(heap(p, 12, 3).mul(0.3).add(0.86)), smoothstep(0.012, 0.03, e)), rough: smoothstep(0.012, 0.03, e).oneMinus().mul(0.6).add(0.4) } }),
    at => { const b = photo(null, grassB, at.mul(1)), n = heap(at, 5, 4); return { c: vec3(n.mul(1.1).add(0.45)).mul(mix(vec3(0.8, 0.85, 0.7), vec3(1.2, 1.12, 1), b.high)), rough: float(0.9), slope: b.slope, high: b.high } },
    made(p => heap(p, 90, 3).mul(6), p => ({ c: vec3(heap(p.add(0.4), 60, 3).mul(0.5).add(0.75)), rough: float(0.9) }))
  ]
  const make = () => { const r = new T.RenderTarget(size, size, { depth: LAYERS, type: T.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), t = r.texture; t.isArrayTexture = true; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = phone ? 4 : 12; return r }
  const A = make(), B = make(), was = renderer.getRenderTarget()
  // one shader paints all of them, first the pattern, then the relief: many small shaders cost a first visit more time than one long one
  const kind = uniform(0), what = uniform(0), m = new T.NodeMaterial(), quad = new T.QuadMesh(m)
  m.fragmentNode = Fn(() => {
    const at = vec2(screenUV.x, screenUV.y).toVar(), c = vec3(0).toVar(), rough = float(0).toVar(), slope = vec2(0).toVar(), high = float(0).toVar()
    paints.forEach((f, i) => { If(kind.sub(i).abs().lessThan(0.5), () => { const o = f(at); c.assign(o.c); rough.assign(o.rough); slope.assign(o.slope); high.assign(o.high) }) })
    return mix(vec4(c.div(4).clamp().sqrt(), rough.clamp()), vec4(slope.mul(0.5).add(0.5).clamp(), high.clamp(), 1), what)
  })()
  paints.forEach((_, i) => { for (const [target, w] of [[A, 0], [B, 1]]) { kind.value = i; what.value = w; renderer.setRenderTarget(target, i); quad.render(renderer) } }); m.dispose()
  renderer.setRenderTarget(was); for (const t of [oak, plaster, oakB, plasterB, linenB, woolB, soilB, grassB]) t.dispose()
  return { pattern: A.texture, relief: B.texture }
}
export { cos, sqrt }
