// SPDX-License-Identifier: Apache-2.0
// The biggest splash of the evening: a crown of thick sheets of water, thrown up along the whole body. Every sheet is a net whose
// rows left the sea one after the other; how fast each row flies is all there is to it, so the sheet stretches, tears into lace
// and fingers and falls back as a veil. The script only says when it began. Dark inside, bright where the low sun shines through.
import * as T from 'three/webgpu'
import { Discard, Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cross, dot, exp, float, length, max, mix, normalize, positionGeometry, pow, reflect, sin, smoothstep, sqrt, texture, varying, varyingProperty, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { WATERLINE } from './build.js'
import { MIRROR } from './twice.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
// from the tip of the head along the side one sees (metres), how long, how fast up and out, when; negative: the other side. The far ones first.
const SHEETS = [
  { from: -68, long: 32, up: 29, out: 7.5, late: 0.1 }, { from: -92, long: 32, up: 26, out: 7, late: 0.18 }, { from: -43, long: 30, up: 32, out: 8, late: 0.04 }, { from: -19, long: 18, up: 24, out: 10, late: 0.02 },
  { from: 74, long: 27, up: 25, out: 7.5, late: 0.2 }, { from: 54, long: 29, up: 28.5, out: 9, late: 0.12 }, { from: 37, long: 25, up: 19, out: 11.5, late: 0.09 }, { from: 17, long: 30, up: 25, out: 11, late: 0.05 }, { from: -11, long: 38, up: 29, out: 13, late: 0 }]
const LAST = 4.9, PULL = 13, POUR = 0.95 // seconds until all is down; weight; seconds during which the sea is thrown

export class Crash {
  constructor(light, sea, heaven) { Object.assign(this, { light, sea, heaven }); this.t = 99; this.clock = uniform(99); this.level = uniform(0) }
  // the line where the body meets the sea, walked in even steps: place and the way outwards
  line() {
    const pts = WATERLINE.map(([x, z]) => [x, z]), n = pts.length, far = [0]; for (let i = 0; i < n; i++) { const [a, b] = pts[i], [p, q] = pts[(i + 1) % n]; far.push(far[i] + Math.hypot(p - a, q - b)) } const all = this.all = far[n], at = l => { l = ((l % all) + all) % all; let i = 0; while (i < n - 1 && far[i + 1] < l) i++; const k = (l - far[i]) / (far[i + 1] - far[i]), [a, b] = pts[i], [p, q] = pts[(i + 1) % n]; return [a + (p - a) * k, b + (q - b) * k] }
    const N = 512, h = T.DataUtils.toHalfFloat, out = new Uint16Array(N * 4); for (let i = 0; i < N; i++) { const l = (i + 0.5) / N * all, p = at(l), a = at(l - 4), b = at(l + 4), d = Math.hypot(b[0] - a[0], b[1] - a[1]); let x = -(b[1] - a[1]) / d, z = (b[0] - a[0]) / d; if (x * p[0] + z * (p[1] + 1) * 0.1 < 0) { x = -x; z = -z } out.set([p[0], p[1], x, z].map(h), i * 4) }
    this.at = at; const t = new T.DataTexture(out, N, 1, T.RGBAFormat, T.HalfFloatType); Object.assign(t, { wrapS: T.RepeatWrapping, minFilter: T.LinearFilter, magFilter: T.LinearFilter, needsUpdate: true }); return t
  }
  build() {
    const { light, sea, heaven } = this, U = phone ? 40 : 104, W = phone ? 22 : 50, line = this.line(), pos = [], idx = [], g = new T.InstancedBufferGeometry(), n = SHEETS.length, where = new Float32Array(n * 4), how = new Float32Array(n * 4)
    for (let j = 0; j <= W; j++) for (let i = 0; i <= U; i++) pos.push(i / U, j / W, 0); for (let j = 0; j < W; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + U + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) }
    SHEETS.forEach((o, i) => { where.set([o.from, o.long, o.up, o.out], i * 4); how.set([o.late, i * 0.377 % 1, 0, 0], i * 4) }); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('sheetAt', new T.InstancedBufferAttribute(where, 4)); g.setAttribute('sheetHow', new T.InstancedBufferAttribute(how, 4)); g.setIndex(idx); g.instanceCount = n
    const m = new T.NodeMaterial(), A = attribute('sheetAt', 'vec4'), B = attribute('sheetHow', 'vec4'), Pv = varyingProperty('vec3', 'vCrashP'), Nv = varyingProperty('vec3', 'vCrashN'), Sv = varyingProperty('vec3', 'vCrashS'), Qv = varyingProperty('vec4', 'vCrashQ'), seed = varying(B.y), soft = (x, y, l) => texture(sea.splat, vec2(x, y)).level(l).a
    // where a point of a sheet is now. u: along the body, v: 0 what left last, 1 the first water
    const way = (u, v) => {
      const l = A.x.add(u.mul(A.y)), on = texture(line, vec2(l.div(this.all), 0.5)).level(0), e = sin(u.clamp(0.002, 0.998).mul(Math.PI)), tall = soft(l.mul(0.017).add(B.y), B.y.mul(3.1), 3).sub(0.5).mul(1.15).add(1).mul(soft(l.mul(0.047).add(B.y.mul(2)), B.y, 3).sub(0.5).mul(v).mul(0.9).add(1)).mul(texture(sea.splat, vec2(l.mul(0.034).add(B.y), B.y.mul(7))).level(2).g.mul(v.mul(v).mul(v)).mul(0.4).add(0.95)), a = this.clock.sub(B.x).sub(v.oneMinus().mul(POUR)).sub(e.oneMinus().mul(0.22)), b = a.max(0)
      const up = A.z.mul(pow(e, 0.4)).mul(tall).mul(pow(v.max(1e-3), 0.72).mul(0.86).add(0.14)), y = up.mul(b).sub(b.mul(b).mul(PULL / 2)), wave = soft(l.mul(0.045).add(B.y.mul(5)), v.mul(0.55).add(B.y), 3).sub(0.5).mul(b.min(1.6)).mul(3.2), r = A.w.mul(v.mul(v).mul(0.62).add(0.38)).mul(exp(b.mul(-0.4)).oneMinus().div(0.4)).add(wave).add(0.2)
      return { p: vec3(on.x.add(on.z.mul(r)), y.add(this.level).sub(0.4), on.y.add(on.w.mul(r))), a, l, on }
    }
    m.vertexNode = Fn(() => { const u = positionGeometry.x, v = positionGeometry.y, o = way(u, v), p = o.p.toVar(), s = way(u.add(0.012), v).p.sub(p), t = way(u, v.add(0.02)).p.sub(p); Pv.assign(p); Sv.assign(normalize(s.add(vec3(1e-4, 0, 0)))); Nv.assign(normalize(cross(s, t).add(vec3(0, 1e-4, 0)))); Qv.assign(vec4(o.l, v, o.a, u)); return cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(p, 1))) })()
    const look = copy => Fn(() => {
      const l = Qv.x, v = Qv.y, a = Qv.z, u = Qv.w, q = vec2(l.div(15).add(seed), v.mul(1.55).add(seed.mul(3))).toVar(), K = texture(sea.splat, q).toVar(), F = texture(sea.splat, q.mul(vec2(3.1, 2.3)).add(0.37)).toVar(), old = a.div(3.7).clamp().toVar()
      // full at first, then holes, then a net, then drops: it tears where it was thin from the beginning
      const thick = K.a.sub(0.5).mul(3.1).add(F.a.sub(0.5).mul(1.1)).add(1.12).sub(v.mul(0.62)).sub(old.mul(2.35)).toVar(), solid = smoothstep(0.0, 0.34, thick).toVar(), web = smoothstep(0.62, 0.93, K.g.mul(0.66).add(F.g.mul(0.36)).add(thick.mul(0.36)).add(0.2).sub(old.mul(0.4))).toVar(), drops = smoothstep(old.mul(0.3).add(0.26), old.mul(0.3).add(0.42), max(K.r, F.b.mul(0.9))).mul(smoothstep(-1.5, -0.2, thick)).toVar()
      const sides = smoothstep(0.0, 0.1, u.add(F.a.sub(0.5).mul(0.16))).mul(smoothstep(0.0, 0.1, u.oneMinus().add(F.a.sub(0.5).mul(0.16)))), top = smoothstep(0.0, 0.16, v.oneMinus().add(K.a.sub(0.5).mul(0.5)).add(F.g.mul(0.06)))
      const cover = max(solid.mul(mix(float(0.62), float(0.97), smoothstep(0.1, 1.0, thick))), max(web.mul(0.86), drops.mul(0.9))).mul(sides).mul(top).mul(smoothstep(0, 0.1, a)).mul(smoothstep(-0.4, 0.5, Pv.y.sub(this.level))).mul(smoothstep(1, 0.82, old)).toVar(); Discard(cover.lessThan(copy ? 0.42 : 0.012))
      const Vw = normalize(cameraPosition.sub(Pv)), N0 = normalize(Nv).toVar(); N0.assign(N0.mul(dot(N0, Vw).greaterThan(0).select(1, -1)))
      const d = 0.007, h = K.a.add(K.g.mul(0.3)), h1 = texture(sea.splat, q.add(vec2(d, 0))).toVar(), h2 = texture(sea.splat, q.add(vec2(0, d))).toVar(), bump = vec2(h1.a.add(h1.g.mul(0.3)).sub(h), h2.a.add(h2.g.mul(0.3)).sub(h)).mul(5.5), S = normalize(Sv), up = normalize(cross(S, N0)), N = normalize(N0.sub(S.mul(bump.x)).sub(up.mul(up.y.sign()).mul(bump.y))).toVar()
      const L = light.emberTo, nv = abs(dot(N, Vw)).min(1), f = pow(nv.oneMinus(), 5).mul(0.7).add(0.045), R = reflect(Vw.negate(), N), sky = heaven.at(normalize(vec3(R.x, abs(R.y).add(0.02), R.z)), float(0.2)), through = pow(dot(Vw.negate(), L).clamp(), 8).mul(0.94).add(0.06), side = dot(N, L).mul(0.5).add(0.5)
      // thick water is dark blue and violet, thin water lets the sun in, torn edges are white and catch it
      const deep = vec3(0.018, 0.024, 0.085).add(light.above.mul(vec3(0.05, 0.075, 0.2)).mul(N.y.mul(0.5).add(0.6))), lit = light.ember.mul(vec3(1, 0.5, 0.42)).mul(through).mul(exp(thick.max(0).mul(-3.4))).mul(0.6), torn = max(web.mul(solid.mul(0.96).oneMinus()), drops.mul(solid.mul(0.9).oneMinus())).toVar(), rim = smoothstep(0.02, 0.3, cover).mul(smoothstep(0.92, 0.45, cover)).toVar(), white = light.above.mul(0.5).mul(N.y.mul(0.25).add(0.75)).add(light.ember.mul(through.mul(1.5).add(side.mul(side).mul(0.35))))
      const foam = smoothstep(0.74, 1.06, K.g.mul(0.5).add(F.g.mul(0.3)).add(F.r.mul(0.35)).add(smoothstep(3.4, 0, Pv.y.sub(this.level)).mul(0.55))).mul(0.42)
      const c = deep.add(lit).add(sky.mul(f)).toVar(); c.assign(mix(c, white, max(torn.mul(0.85), foam))); c.addAssign(light.ember.mul(rim).mul(through.mul(1.35).add(0.05)))
      return copy ? vec4(squash(c.mul(light.exposure)), length(cameraPosition.sub(Pv)).add(1)) : vec4(squash(c.mul(light.exposure)).mul(cover), cover)
    })()
    const twin = new T.NodeMaterial(); twin.vertexNode = m.vertexNode; twin.fragmentNode = look(true); twin.side = T.DoubleSide; m.fragmentNode = look(false)
    Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 7.4; mesh.name = 'crown of water'; mesh.visible = false; const copy = new T.Mesh(g, twin); copy.frustumCulled = false; copy.layers.set(MIRROR); copy.name = 'crown in the mirror'; mesh.add(copy); return mesh
  }
  // where the first water of the sheets leaves: for drops that fly on by themselves
  edge(out = {}) { const o = SHEETS[Math.floor(Math.random() * SHEETS.length)], u = 0.08 + Math.random() * 0.84, l = o.from + u * o.long, [x, z] = this.at(l), a = this.at(l - 4), b = this.at(l + 4), d = Math.hypot(b[0] - a[0], b[1] - a[1]); let nx = -(b[1] - a[1]) / d, nz = (b[0] - a[0]) / d; if (nx * x + nz * (z + 1) * 0.1 < 0) { nx = -nx; nz = -nz } return Object.assign(out, { x, z, nx, nz, up: o.up * Math.sin(u * Math.PI) ** 0.4, out: o.out }) }
  // how high the ring wave stands at a place of the sea (as in water.js)
  high(x, z) { const b = this.sea.boom.value, r = Math.hypot(x, z + 1), e = Math.max(0.02, Math.hypot(x / 14, (z + 1) / 43)), d = r * (1 - 1 / e), o = d - b.x, hill = (at, w) => Math.exp(-(((o - at) / w) ** 2)); return b.y / (Math.max(0, d) * 0.022 + 1) * (hill(0, 3.4) - 0.72 * hill(-6.4, 4.2) + 0.45 * hill(-13, 3.8)) }
  start() { this.t = 0; this.mesh.visible = true }
  stop() { this.t = 99; this.mesh.visible = false; this.sea.boom.value.set(0, 0, 0, 0); this.light.spray.value.x = 0; if (this.whale) this.whale.pour.value.x = 0 }
  update(dt) {
    if (this.t > 12) return; this.t += dt; this.clock.value = this.t; this.mesh.visible = this.t < LAST; const t = this.t, ease = (a, b) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }
    // mist in the air, and white water that runs off the whale: thick at once, then the wind takes it and the whale comes out
    this.light.spray.value.set(0.5 * ease(0.2, 0.7) * (1 - ease(1.2, 3.4)), this.level.value, 0); if (this.whale) this.whale.pour.value.set(ease(0, 0.12) - 0.8 * ease(0.8, 2.8) - 0.2 * ease(2.8, 4.8), t)
    // the ring that runs out over the sea: how far, how high, how much foam lies behind it
    this.sea.boom.value.set(1 + t * 15.5, 1.7 * Math.min(1, t * 2.5) * Math.exp(-t * 0.2), Math.min(1, t * 2) * Math.exp(-Math.max(0, t - 2.5) * 0.4), 0); if (this.t > 12) this.stop()
  }
}
