// SPDX-License-Identifier: Apache-2.0
// The sea of clouds the whale swims on when it has left the water. How high every puff stands and how much of the moon reaches
// it is worked out once, into a picture that repeats. Each frame the eye's ray walks down through the upper layer; between two
// steps the cloud is thought even, so nothing is random and nothing flickers. It is drawn small, into the picture of the
// deep: the glass floor shows it, the background shows it, and the whale's belly sinks into it.
import * as T from 'three/webgpu'
import { Fn, Loop, abs, cameraPosition, clamp, dot, exp, float, floor, fract, log2, max, min, mix, normalize, positionWorld, pow, screenUV, sin, smoothstep, sqrt, step, texture, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash, unsquash } from '../engine/light.js'
import { heap, named, paint } from './heaven.js'
import { moved, turned } from './lean.js'
const TILE = 430, THICK = 27, STEPS = phone ? 12 : 26
export const dice2 = p => fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))).mul(43758.5453))
// domes that stand side by side, n in a row: 1 on top, 0 where they meet
export const domes = named('padelDomes', 'float', { q: 'vec2', n: 'float' }, ([q, n]) => { const p = q.mul(n), i = floor(p).toVar(), f = fract(p).toVar(), near = float(9).toVar(); Loop(9, ({ i: j }) => { const o = vec2(float(j.mod(3)), float(j.div(3))).sub(1).toVar(), at = i.add(o).mod(n).toVar(), c = o.add(dice2(at).mul(0.8).add(0.1)).sub(f).toVar(), size = dice2(at.add(7.7)).x.mul(0.5).add(0.75); near.assign(min(near, dot(c, c).mul(size))) }); return float(1).sub(near.mul(2.3)).clamp(0, 1) })
export class Clouds {
  constructor(light, heaven) { Object.assign(this, { light, heaven }); this.level = uniform(-60); this.move = uniform(new T.Vector2()); this.moon = uniform(new T.Vector3(0.6, 0.74, 1.02)); this.shade = uniform(new T.Vector3(0.03, 0.055, 0.115)); this.glow = uniform(0); this.row = uniform(0.001) }
  build(renderer, sea) {
    const flat = new T.Vector2(this.heaven.moonAt.value.x, this.heaven.moonAt.value.z).normalize(), rise = 0.36
    const high = paint(renderer, 1024, 1024, q => {
      const w = vec2(heap(q, 4, 3), heap(q.add(vec2(0.31, 0.73)), 4, 3)).sub(0.5), p = q.add(w.mul(0.09)), big = smoothstep(0.34, 0.66, heap(p, 3, 4, 0.52)).toVar(), swell = big.mul(0.7).add(0.3), a = domes(p, 9), b = domes(p.add(w.yx.mul(0.05)), 23), c = domes(q.add(w.mul(0.03)), 57), d = heap(q, 90, 3)
      return vec4(big.mul(0.3).add(sqrt(a).mul(0.4).add(sqrt(b).mul(0.2)).add(c.mul(0.07)).add(d.mul(0.05)).mul(swell)), 0, 0, 1)
    })
    this.body = paint(renderer, 1024, 1024, q => {
      const h = texture(high, q).level(0).r, dark = float(0).toVar(); Loop(26, ({ i }) => { const k = float(i).add(1).toVar(), s = k.mul(1.2).add(k.mul(k).mul(0.16)).toVar(), ray = h.add(s.mul(rise / THICK)), over = texture(high, q.add(vec2(flat.x, flat.y).mul(s.div(TILE)))).level(k.mul(0.14).min(4)).r.sub(ray); dark.assign(max(dark, smoothstep(-0.02, 0.14, over).mul(k.div(40).oneMinus()))) })
      const hollow = h.sub(texture(high, q).level(4.5).r).mul(1.9).add(h.sub(texture(high, q).level(6.5).r).mul(1.1)).add(0.5).clamp(0, 1), slope = h.sub(texture(high, q.add(vec2(flat.x, flat.y).mul(2.2 / TILE))).level(1).r).mul(4.2).add(0.42).clamp(0, 1); return vec4(h, dark.oneMinus().mul(slope.mul(0.75).add(0.25)), hollow, 1)
    })
    const { heaven, light } = this, dome = new T.SphereGeometry(900, 40, 20), follow = m => { m.frustumCulled = false; m.onBeforeRender = (_, __, c) => { m.position.copy(c.position); m.updateMatrixWorld() }; return m }
    const m = new T.NodeMaterial(); Object.assign(m, { side: T.BackSide, depthWrite: false, depthTest: false })
    m.fragmentNode = Fn(() => {
      const D = turned(normalize(positionWorld.sub(cameraPosition))).toVar(), eye = moved(cameraPosition).toVar(), down = D.y.negate().max(0.0045).toVar(), over = eye.y.sub(this.level).max(0.2), t0 = over.div(down).toVar(), dt = float(THICK / STEPS).div(down).toVar(), M = heaven.moonAt, sideways = D.xz.length()
      const T1 = float(1).toVar(), sum = vec3(0).toVar(), way = float(0).toVar(), m1 = dot(D, M).clamp(), silver = pow(m1, 5).mul(0.75).add(pow(m1, 50).mul(0.5)).add(0.2).toVar(), up = heaven.over(vec3(0, 1, 0), float(2)).mul(0.42).add(heaven.over(normalize(vec3(D.x, 0.5, D.z)), float(1)).mul(0.42)).add(this.shade).toVar()
      Loop(STEPS, ({ i }) => {
        const k = float(i).add(0.5), t = t0.add(dt.mul(k)).toVar(), y = float(1).sub(k.div(STEPS)), at = eye.xz.add(D.xz.mul(t)).add(this.move).toVar(), lod = max(log2(t.mul(0.0011 * 1024 / TILE)), max(log2(dt.mul(sideways).mul(0.3 * 1024 / TILE)), log2(t.mul(this.row).div(down).mul(2 * 1024 / TILE)))).clamp(0, 8).toVar(), blur = smoothstep(2.6, 6.2, lod).mul(0.16).toVar()
        const a = texture(this.body, at.div(TILE)).level(lod).toVar(), b = texture(this.body, at.div(TILE * 3.137).add(vec2(0.37, 0.61))).level(lod.sub(1.65).max(0)).toVar(), h = a.r.mul(0.5).add(b.r.mul(0.62)).sub(0.08), full = smoothstep(blur.add(0.03).negate(), blur.add(0.11), h.sub(y)), lost = exp(full.mul(dt).mul(-0.2)), lum = a.g.mul(b.g.mul(0.65).add(0.35)), hole = a.b.mul(0.6).add(b.b.mul(0.4))
        const c = this.moon.mul(lum).mul(silver).mul(y.mul(0.5).add(0.6)).add(up.mul(hole.mul(hole).mul(0.8).add(0.06)).mul(y.mul(0.9).add(0.15))), got = lost.oneMinus().mul(T1); sum.addAssign(c.mul(got)); way.addAssign(t.mul(got)); T1.mulAssign(lost)
      })
      sum.addAssign(up.mul(0.1).mul(T1)); way.addAssign(t0.add(dt.mul(STEPS)).mul(T1)); const far = exp(way.div(-520)), c = mix(heaven.mist(D), sum, far.mul(smoothstep(0, 0.02, D.y.negate())))
      return vec4(squash(c), 9)
    })()
    const mesh = this.mesh = follow(new T.Mesh(dome, m)); mesh.renderOrder = -3; mesh.name = 'clouds'; mesh.visible = false
    // the background of the whole picture
    const w = new T.NodeMaterial(); Object.assign(w, { side: T.BackSide, depthWrite: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    w.fragmentNode = Fn(() => { const D = turned(normalize(positionWorld.sub(cameraPosition))), on = smoothstep(0.0016, -0.0016, D.y); return vec4(squash(unsquash(sea.under.sample(screenUV).level(0).rgb).mul(light.exposure)).mul(on), on) })()
    const back = this.back = follow(new T.Mesh(dome, w)); back.renderOrder = -1.5; back.name = 'cloud background'; back.visible = false; return this
  }
  show(on) { this.mesh.visible = this.back.visible = on }
  update(dt, speed) { this.move.value.y += dt * speed; this.move.value.x += dt * 0.8 }
}
