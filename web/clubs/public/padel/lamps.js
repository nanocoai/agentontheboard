// SPDX-License-Identifier: Apache-2.0
// Lamps that are more than a bright patch: glass floats in nets of rope with a small flame inside, the haze round every lamp,
// fire in the bowls, and the lights of a coast far away.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, dot, exp, float, fract, fwidth, length, max, min, mix, modelWorldMatrix, normalize, positionGeometry, positionWorld, pow, screenSize, sin, smoothstep, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { lean, unmoved } from './lean.js'
const TAU = Math.PI * 2
export const add = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }
export const quads = (n, parts) => { const g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); for (const [k, a] of Object.entries(parts)) g.setAttribute(k, new T.InstancedBufferAttribute(a, 4)); g.instanceCount = n; return g }

// list: [x, y or 'sea', z, radius, kind]
export class Floats {
  constructor(light, sea, heaven, list) { Object.assign(this, { light, sea, heaven, list, p: new T.Vector3() }); this.power = uniform(1); this.time = uniform(0) }
  build() {
    const n = this.list.length, at = new Float32Array(n * 4), hue = new Float32Array(n * 4), kinds = [[1.0, 0.5, 0.17], [1.0, 0.62, 0.28], [0.5, 0.86, 0.62]]; this.at = new T.InstancedBufferAttribute(at, 4).setUsage(T.DynamicDrawUsage)
    this.list.forEach(([x, y, z, r, k], i) => { at.set([x, y === 'sea' ? 0 : y, z, r], i * 4); hue.set([...kinds[k % 3], (i * 0.618) % 1], i * 4) })
    const s = new T.SphereGeometry(1, phone ? 18 : 28, phone ? 12 : 18), g = new T.InstancedBufferGeometry(); g.index = s.index; g.setAttribute('position', s.attributes.position); g.setAttribute('at', this.at); g.setAttribute('hue', new T.InstancedBufferAttribute(hue, 4)); g.instanceCount = n
    const m = new T.NodeMaterial(), A = attribute('at', 'vec4'), H = varying(attribute('hue', 'vec4')), N0 = varying(positionGeometry), C = varying(A), { light, heaven } = this; m.positionNode = A.xyz.add(positionGeometry.mul(A.w))
    m.fragmentNode = Fn(() => {
      const P = positionWorld, N = normalize(N0), V = normalize(cameraPosition.sub(P)), nv = dot(N, V).clamp(0.01, 1), far = length(P.sub(cameraPosition)), seed = H.w.mul(6.28), flick = sin(this.time.mul(7).add(seed.mul(5))).mul(0.05).add(sin(this.time.mul(3.1).add(seed)).mul(0.07)).add(1)
      // the flame stands a little under the middle: how near the eye's ray passes it
      const o = P.sub(C.xyz).div(C.w).sub(vec3(0, -0.18, 0)), near = length(o.sub(V.mul(dot(o, V))).mul(vec3(1, 0.62, 1))), core = exp(near.mul(near).mul(-26)), warm = exp(near.mul(-2.6)), thick = nv.oneMinus()
      const own = H.xyz.mul(H.xyz), inner = mix(vec3(1, 0.72, 0.42), H.xyz, 0.25).mul(core.mul(5.5)).add(H.xyz.mul(warm).mul(1.05)).mul(mix(vec3(1), own, thick.mul(0.9))).add(own.mul(pow(thick, 2.2)).mul(0.5)).mul(flick).mul(this.power)
      // a net of rope round it: two families of lines that cross
      const a = N.x.atan(N.z).div(TAU).mul(9), h = N.y.asin().div(Math.PI).mul(9), w = max(fwidth(a), fwidth(h)).max(1e-3).min(0.5), knot = v => { const d = abs(fract(v).sub(0.5)), k = max(float(0.06), w.mul(0.5)); return smoothstep(k.add(w.mul(0.5)), k.sub(w.mul(0.5)).max(0), d).mul(float(0.06).div(k)) }, net = max(knot(a.add(h)), knot(a.sub(h))).mul(smoothstep(0.96, 0.8, abs(N.y))).add(smoothstep(0.93, 0.96, abs(N.y))).clamp(), air = light.air(P, N)
      const R = N.mul(nv.mul(2)).sub(V), f = pow(nv.oneMinus(), 5).mul(0.95).add(0.05), shine = heaven.at(normalize(vec3(R.x, abs(R.y), R.z)), float(0.04)).mul(f), glass = inner.add(shine).add(vec3(1).mul(pow(dot(N, normalize(V.add(vec3(0.3, 0.9, 0.2)))).clamp(), 180)).mul(0.25)), rope = vec3(0.42, 0.33, 0.22).mul(air.mul(0.9)).add(H.xyz.mul(vec3(0.5, 0.32, 0.18)).mul(warm).mul(0.35).mul(this.power))
      return vec4(squash(mix(glass, rope, net).mul(light.exposure)), far.add(1))
    })()
    const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'glass floats'; return mesh
  }
  update(dt) { this.time.value += dt; const a = this.at.array, t = this.time.value; this.list.forEach(([x, y, z, r], i) => { if (y === 'sea') { const s = this.sea.at(x, z); const p = lean.back(this.p.set(x + Math.sin(t * 0.3 + i) * 0.2, this.sea.level.value + s.y + r * 0.35, 0)); a[i * 4] = p.x; a[i * 4 + 1] = p.y; a[i * 4 + 2] = z + Math.cos(t * 0.23 + i * 2) * 0.2 } else { a[i * 4] = x + Math.sin(t * 0.9 + z) * 0.02 + lean.s * 0.42; a[i * 4 + 2] = z + Math.sin(t * 0.7 + x) * 0.02 } }); this.at.needsUpdate = true }
}

// Haze: moist sea air shines round every lamp. list: { at, size, hue, strong, part }
export class Haze {
  constructor(light, list) { Object.assign(this, { light, list }); this.power = uniform(new T.Vector4(1, 1, 1, 1)) }
  build() {
    const n = this.list.length, at = new Float32Array(n * 4), hue = new Float32Array(n * 4); this.list.forEach((o, i) => { at.set([...o.at, o.size], i * 4); hue.set([...o.hue.map(x => x * o.strong), o.part ?? 0], i * 4) }); const g = quads(n, { at, hue }), m = new T.NodeMaterial(); Object.assign(m, add)
    const A = attribute('at', 'vec4'), H = attribute('hue', 'vec4'), P = varying(positionGeometry.xy), gain = mix(mix(this.power.x, this.power.y, step(0.5, H.w)), mix(this.power.z, this.power.w, step(2.5, H.w)), step(1.5, H.w)), C = varying(H.xyz.mul(gain)), W = modelWorldMatrix.mul(vec4(A.xyz, 1)).xyz, toEye = normalize(cameraPosition.sub(W)); this.at = g.attributes.at
    m.vertexNode = Fn(() => { const v = cameraViewMatrix.mul(vec4(W.add(toEye.mul(0.12)), 1)); return cameraProjectionMatrix.mul(vec4(v.xy.add(positionGeometry.xy.mul(A.w)), v.zw)) })()
    m.fragmentNode = Fn(() => { const r = length(P), k = r.oneMinus().max(0), g = k.mul(k).mul(k).mul(float(0.0085).div(r.mul(r).add(0.0042))).add(k.mul(k).mul(k).mul(k).mul(0.05)).min(1.7); return vec4(C.mul(g).mul(this.light.exposure), 0) })()
    const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.name = 'haze'; return mesh
  }
}

// Flames: sheets that turn to the eye; noise climbs through them, hot below and torn above.
export class Fire {
  constructor(light, sea, list) { Object.assign(this, { light, sea, list }); this.power = uniform(1); this.time = uniform(0) }
  build() {
    const per = 3, n = this.list.length * per, at = new Float32Array(n * 4), how = new Float32Array(n * 4); this.list.forEach(([x, z, big], i) => { for (let k = 0; k < per; k++) { const j = i * per + k, a = k / per * TAU + i; at.set([x + Math.cos(a) * 0.12 * big * (k ? 1 : 0), 0.36 * big, z + Math.sin(a) * 0.12 * big * (k ? 1 : 0), big * (k ? 0.72 : 1)], j * 4); how.set([j * 0.37, k ? 0.8 : 1, 0, 0], j * 4) } })
    const g = quads(n, { at, how }), m = new T.NodeMaterial(); Object.assign(m, add); const A = attribute('at', 'vec4'), W = varying(attribute('how', 'vec4')), Q = varying(positionGeometry.xy), t = this.time, side = normalize(vec3(cameraPosition.z.sub(A.z), 0, A.x.sub(cameraPosition.x)))
    m.positionNode = A.xyz.add(side.mul(positionGeometry.x.mul(0.5).mul(A.w))).add(vec3(0, 1, 0).mul(positionGeometry.y.mul(0.5).add(0.5).mul(1.35).mul(A.w))); const far = varying(length(A.xyz.sub(cameraPosition)))
    m.fragmentNode = Fn(() => {
      const v = Q.y.mul(0.5).add(0.5), pat = (x, y, s) => texture(this.sea.pattern, vec2(x, y).div(s)), n1 = pat(Q.x.mul(0.5).add(W.x), v.mul(0.8).add(t.mul(0.95)).add(W.x), 2.3).b, n2 = pat(Q.x.add(W.x.mul(3)), v.mul(1.1).add(t.mul(1.5)), 1.55).a, bend = n1.sub(0.5).mul(v.mul(1.5).add(0.12)), x = Q.x.add(bend.mul(0.9)).toVar()
      const wide = mix(float(0.62), float(0.06), pow(v, 0.8)).mul(n2.mul(0.7).add(0.62)), body = smoothstep(wide, wide.mul(0.15), abs(x)).mul(smoothstep(0, 0.09, v)).mul(smoothstep(1.0, 0.35, v.add(n2.sub(0.5).mul(0.7)))), hot = body.mul(v.oneMinus().mul(0.8).add(0.35)).toVar(), torn = smoothstep(0.12, 0.6, body.sub(smoothstep(0.35, 0.85, n1).mul(v).mul(0.9)))
      const c = mix(vec3(0.9, 0.11, 0.01), mix(vec3(1.9, 0.55, 0.08), vec3(2.6, 1.5, 0.5), smoothstep(0.55, 1.0, hot)), smoothstep(0.1, 0.6, hot)).mul(torn).mul(hot).mul(W.y); return vec4(squash(c.mul(1.25).mul(this.power).mul(this.light.exposure)), 0)
    })()
    const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.name = 'fire'; return mesh
  }
  update(dt) { this.time.value += dt }
}

// Lights of villages on a far coast: never smaller than two points of the screen, or they would blink.
export class Coast {
  constructor(light, away) { this.light = light; this.away = away; this.power = uniform(1); this.rise = uniform(0) }
  build() {
    let seed = 91; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, list = [], towns = [[-2.2, 0.16, 70, 26], [-2.62, 0.07, 26, 14], [-0.62, 0.14, 60, 20], [-0.3, 0.07, 24, 34], [0.35, 0.2, 50, 16], [2.6, 0.22, 70, 22], [1.5, 0.2, 50, 18], [-2.95, 0.1, 24, 12]] // angle round the club (0 = +x, -1.57 = far side), width, lamps, height
    for (const [a, w, n, h] of towns) for (let i = 0; i < n; i++) { const g = (rnd() + rnd() + rnd() - 1.5) * 0.9, b = a + g * w, up = rnd() ** 2.2 * h * Math.exp(-g * g * 3) + 1.2; list.push([Math.cos(b) * this.away, up, Math.sin(b) * this.away, 0.35 + rnd() ** 3 * 1.5, rnd()]) }
    const n = list.length, at = new Float32Array(n * 4), hue = new Float32Array(n * 4); list.forEach(([x, y, z, s, k], i) => { at.set([x, y, z, s], i * 4); hue.set(k < 0.72 ? [1, 0.62, 0.3, 0] : k < 0.93 ? [1, 0.84, 0.62, 0] : [0.7, 0.9, 1, 0], i * 4) })
    const g = quads(n, { at, hue }), m = new T.NodeMaterial(); Object.assign(m, add); const A = attribute('at', 'vec4'), C = varying(attribute('hue', 'vec4').xyz.mul(A.w)), P = varying(positionGeometry.xy)
    m.vertexNode = Fn(() => { const c = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(unmoved(vec3(A.x, A.y.add(this.rise), A.z)), 1))), size = A.w.mul(0.6).add(1.9).mul(screenSize.y.div(1080).max(0.6)); return vec4(c.xy.div(c.w).add(positionGeometry.xy.mul(size).mul(2).div(screenSize)).mul(c.w), c.zw) })()
    m.fragmentNode = Fn(() => { const r = dot(P, P), k = exp(r.mul(-4.5)).sub(0.011).max(0); return vec4(C.mul(k).mul(0.75).mul(this.power), 0) })()
    const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 0; mesh.name = 'coast lights'; return mesh
  }
}
