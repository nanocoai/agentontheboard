// SPDX-License-Identifier: Apache-2.0
// Towers of cloud. They stand on the sea of clouds, near and far, and pass by while the whale flies: they give the sky its
// depth. Four shapes are painted once, each a heap of balls with smaller domes on them. A tower is one flat picture that knows
// its slopes, how hollow and how thin it is at every place, so the moon behind it can light its edges.
import * as T from 'three/webgpu'
import { Fn, Loop, abs, attribute, cameraPosition, dot, exp, float, floor, fract, length, max, mix, normalize, positionGeometry, pow, smoothstep, sqrt, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { dice2, domes } from './clouds.js'
import { heap, named, paint } from './heaven.js'
import { moved, unmoved } from './lean.js'
const CELLS = 4, BALLS = 34, SIZE = phone ? 256 : 512, FAR = -460, NEAR = 170, { random, sin, max: big, min: small } = Math, ease = (a, b, x) => { const t = small(1, big(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
// how high the heap stands at q; x from -1 to 1, y from 0 up to 1.9
const heaped = named('padelTower', 'float', { q: 'vec2', seed: 'float' }, ([q, seed]) => {
  const z = float(0).toVar(), lean = dice2(vec2(seed, 3.3)).x.sub(0.5).mul(0.7).toVar()
  Loop(BALLS, ({ i }) => { const u = float(i).add(0.5).div(BALLS).toVar(), d = dice2(vec2(float(i).add(seed.mul(37.1)), seed.mul(11.3).add(3))).toVar(), e = dice2(vec2(seed.mul(5.7).add(9), float(i).mul(1.7).add(seed))).toVar(), head = floor(float(i).mod(3)).sub(1).toVar(), tall = mix(float(1), dice2(vec2(seed.add(head), 8.1)).x.mul(0.5).add(0.32), step(0.5, abs(head))).toVar(), wide = pow(u.oneMinus(), 0.8).mul(0.34).add(0.05), c = vec2(d.x.sub(0.5).mul(2).mul(wide).add(lean.mul(u).mul(u)).add(head.mul(0.44).mul(u.mul(0.25).add(0.75))), u.mul(1.16).mul(tall).add(d.y.mul(0.14))), r = mix(float(0.32), float(0.2), u).mul(e.x.mul(0.6).add(0.7)), p = q.sub(c).toVar(); z.assign(max(z, sqrt(max(r.mul(r).sub(dot(p, p)), 0)).add(r.mul(e.y).mul(0.25).mul(smoothstep(0, 0.3, r.mul(r).sub(dot(p, p)).div(r.mul(r))))))) })
  return z
})
export class Towers {
  constructor(light, heaven, clouds) { Object.assign(this, { light, heaven, clouds }); this.n = phone ? 9 : 20; this.list = []; this.t = 0 }
  build(renderer) {
    const inCell = q => ({ cell: floor(q.x.mul(CELLS)), p: vec2(fract(q.x.mul(CELLS)).mul(2.12).sub(1.06), q.y.mul(1.9)) })
    const rough = paint(renderer, SIZE * CELLS, SIZE, q => { const { cell, p } = inCell(q), at = p.mul(0.5).add(vec2(cell.mul(0.37), cell.mul(0.61))), w = vec2(heap(at, 5, 4), heap(at.add(vec2(0.31, 0.73)), 5, 4)).sub(0.5), s = p.add(w.mul(0.2)).toVar(), z = heaped(s, cell.add(1)).toVar(), k = smoothstep(0, 0.14, z); return vec4(z.add(sqrt(domes(at.add(w.mul(0.08)), 9)).mul(0.1).add(domes(at.add(w.yx.mul(0.05)), 23).mul(0.045)).add(heap(at.add(w.mul(0.1)), 31, 4).mul(0.05)).sub(0.07).mul(k)), heap(at.add(w.mul(0.12)), 9, 5, 0.6), 0, 1) })
    const body = this.body = paint(renderer, SIZE * CELLS, SIZE, q => {
      const { p } = inCell(q), e = 1.5 / SIZE, at = (x, y, l) => texture(rough, q.add(vec2(x / CELLS, y))).level(l).r, slope = l => vec2(at(e * (1 + l), 0, l).sub(at(-e * (1 + l), 0, l)).div(2.12 * 2 * e * (1 + l)), at(0, e * (1 + l), l).sub(at(0, -e * (1 + l), l)).div(1.9 * 2 * e * (1 + l))), g = slope(1).mul(0.3).add(slope(3).mul(0.75)), n = normalize(vec3(g.x.negate(), g.y.negate(), 0.95)), h = at(0, 0, 0)
      const hollow = h.sub(at(0, 0, 3.5)).mul(0.9).add(h.sub(at(0, 0, 5.5)).mul(0.9)).add(0.5).clamp(0, 1), edge = smoothstep(0.0, 0.27, h.add(texture(rough, q).level(0).g.sub(0.52).mul(0.42).mul(smoothstep(0, 0.08, h)))).mul(smoothstep(1.02, 0.84, abs(p.x))).mul(smoothstep(1.88, 1.6, p.y)).mul(smoothstep(0.02, 0.75, p.y.add(texture(rough, q).level(0).g.sub(0.5).mul(0.5)))); return vec4(n.x.mul(0.5).add(0.5), n.y.mul(0.5).add(0.5), hollow, edge)
    })
    const g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(2, 1); q.translate(0, 0.5, 0); g.index = q.index; g.setAttribute('position', q.attributes.position); g.instanceCount = this.n; const live = k => { const a = new T.InstancedBufferAttribute(new Float32Array(this.n * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a }; this.at = live('at'); this.how = live('how')
    for (let i = 0; i < this.n; i++) { const u = (i * 0.61803 + 0.2) % 1, v = (i * 0.7549 + 0.4) % 1; this.list.push({ x: (i % 2 ? 1 : -1) * (62 + 215 * u), z: FAR + (i + 0.5) / this.n * (NEAR - FAR), w: 52 + 74 * v * v + u * 26, cell: i * 3 % CELLS, flip: i * 0.41 % 1 < 0.5 ? -1 : 1 }) }
    const m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, forceSinglePass: true, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    const A = attribute('at', 'vec4'), W = attribute('how', 'vec4'), P0 = positionGeometry, eye = moved(cameraPosition), E = normalize(vec3(eye.x.sub(A.x), 0.0001, eye.z.sub(A.z))), side = vec3(E.z, 0, E.x.negate()), S = vec3(A.x, A.y, A.z).add(side.mul(P0.x.mul(A.w).mul(0.5))).add(vec3(0, 1, 0).mul(P0.y.mul(A.w))); m.positionNode = unmoved(S)
    const spot = varying(S), R = varying(side), F = varying(E), how = varying(W), uv = varying(vec2(P0.x.mul(W.y).mul(0.47).add(0.5).add(W.x).div(CELLS), P0.y.mul(0.985)))
    m.fragmentNode = Fn(() => {
      const { heaven, clouds } = this, d = spot.sub(moved(cameraPosition)).toVar(), far = length(d), D = d.div(far).toVar(), M = heaven.moonAt, a = texture(body, uv).toVar(), soft = texture(body, uv).level(phone ? 3.5 : 4.5).a, nx = a.r.mul(2).sub(1).mul(how.y), ny = a.g.mul(2).sub(1), nz = sqrt(max(nx.mul(nx).add(ny.mul(ny)).oneMinus(), 0.02)), N = normalize(R.mul(nx).add(vec3(0, 1, 0).mul(ny)).add(F.mul(nz))).toVar()
      const m1 = dot(D, M).clamp().toVar(), thin = soft.mul(a.a).oneMinus(), silver = pow(m1, 7).mul(1.9).add(pow(m1, 60).mul(3)).add(0.2), lit = smoothstep(-0.55, 0.95, dot(N, M)).mul(a.b.mul(0.5).add(0.5)), up = heaven.over(normalize(vec3(D.x, 0.6, D.z)), float(1.4)).mul(0.5).add(heaven.over(vec3(0, 1, 0), float(2)).mul(0.4)).add(clouds.shade)
      const c = clouds.moon.mul(lit.mul(0.8).add(thin.mul(thin).mul(silver))).add(up.mul(N.y.mul(0.42).add(0.74)).mul(a.b.mul(0.75).add(0.12))), hazy = exp(far.div(-560)); return vec4(squash(mix(heaven.mist(D), c, hazy).mul(this.light.exposure)).mul(a.a.mul(how.z)), a.a.mul(how.z))
    })()
    const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -1.2; mesh.name = 'towers of cloud'; mesh.visible = false; return mesh
  }
  // far ones first; at both ends of the way they come and go softly
  update(dt, speed, eye) {
    if (!this.mesh.visible) return; const long = NEAR - FAR; this.t += dt; for (const o of this.list) { o.z += dt * speed; if (o.z > NEAR) o.z -= long; if (o.z < FAR) o.z += long; o.d = (o.x - eye.x) ** 2 + (o.z - eye.z) ** 2 } this.list.sort((a, b) => b.d - a.d)
    const y = this.clouds.level.value - 9; this.list.forEach((o, i) => { this.at.array.set([o.x, y - o.w * 0.05, o.z, o.w], i * 4); this.how.array.set([o.cell, o.flip, ease(FAR, FAR + 70, o.z) * ease(NEAR, NEAR - 60, o.z) * ease(24, 60, Math.sqrt(o.d)), 0], i * 4) }); this.at.needsUpdate = this.how.needsUpdate = true
  }
}
