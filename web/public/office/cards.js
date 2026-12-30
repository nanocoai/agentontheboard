// SPDX-License-Identifier: Apache-2.0
// The cards one can collect: real cards with a golden rim, a picture that shimmers like foil when one walks past, and a back. All
// of them are one shape and one picture with every card on it, which arrives when the first card comes into sight.
// items.add('card-03', { at, turn, size }) stands it on a small foot of brass; with hang: true `at` is its middle, for a frame on a wall.
// glow: a light around its rim; lit: how much its picture shines by itself.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cos, cross, dFdx, dFdy, dot, float, floor, fract, fwidth, length, max, min, mix, normalize, positionGeometry, positionWorld, pow, reflect as bounce, sin, smoothstep, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { MOVES } from '../engine/light.js'
import { phone, picture } from '../engine/load.js'
import { Herd, Stock } from './herd.js'
import { MIRROR } from './many.js'
import { FH } from './plan.js'
export const W = 0.3, H = 0.45
const R = W * 0.0625, THICK = 0.007, FRONT = 0, BACK = 1, RIM = 2, V = new T.Vector3(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), LEAN = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -0.15), Y = new T.Vector3(0, 1, 0), BALL = new T.Sphere()
export class Cards {
  constructor(items) { Object.assign(this, { items, stage: items.stage, pool: [], used: 0 }) }
  build() {
    const n = phone ? 3 : 6, line = [], pos = [], nrm = [], idx = []; for (let c = 0; c < 4; c++) for (let i = 0; i <= n; i++) { const a = (c + i / n) * Math.PI / 2; line.push([(c === 0 || c === 3 ? 1 : -1) * (W / 2 - R) + Math.cos(a) * R, (c < 2 ? 1 : -1) * (H / 2 - R) + Math.sin(a) * R]) }
    const put = (x, y, z, N, k) => { pos.push(x, y, z); nrm.push(N[0] * 127, N[1] * 127, N[2] * 127, k); return pos.length / 3 - 1 }, L = line.length; for (const [k, s] of [[FRONT, 1], [BACK, -1]]) { const mid = put(0, 0, s * THICK / 2, [0, 0, s], k), o = line.map(([x, y]) => put(x, y, s * THICK / 2, [0, 0, s], k)); for (let i = 0; i < L; i++) s > 0 ? idx.push(mid, o[i], o[(i + 1) % L]) : idx.push(mid, o[(i + 1) % L], o[i]) }
    { const o = line.map(([x, y], i) => { const [x0, y0] = line[(i + L - 1) % L], [x1, y1] = line[(i + 1) % L], l = Math.hypot(x1 - x0, y1 - y0), N = [(y1 - y0) / l, -(x1 - x0) / l, 0]; return [put(x, y, THICK / 2, N, RIM), put(x, y, -THICK / 2, N, RIM)] }); for (let i = 0; i < L; i++) { const [a, b] = o[i], [c, d] = o[(i + 1) % L]; idx.push(a, b, c, c, b, d) } }
    const stock = new Stock().add('card', { a: { position: new T.BufferAttribute(new Float32Array(pos), 3), normal: new T.BufferAttribute(new Int8Array(nrm), 4, true) }, index: new T.BufferAttribute(new Uint32Array(idx), 1) }).seal(), { tower, picture: { renderer } } = this.stage; this.herd = new Herd(renderer, stock, this.paint(), 60, 'cards').set(m => { m.castShadow = true; m.layers.enable(MOVES); m.layers.enable(MIRROR) }); this.part = this.herd.part('card'); (this.items.group ?? tower.group).add(this.herd.group)
  }
  async load() { if (this.asked) return; this.asked = true; this.sheet.value = await picture('items/pics/cards.webp', { srgb: true }); this.here = true }
  paint() {
    const { tower, light } = this.stage, blank = new T.DataTexture(new Uint8Array([24, 26, 34, 255]), 1, 1); Object.assign(blank, { colorSpace: T.SRGBColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: phone ? 4 : 12, needsUpdate: true }) /* the sampler of the first picture stays */; const sheet = this.sheet = texture(blank), m = new T.NodeMaterial(); m.shadowSide = T.DoubleSide; const N4 = attribute('normal', 'vec4'), S = tower.set(positionGeometry, N4.xyz), v = tower.common(m, null, 'thing', { ...S, i1: vec4(1) }), kind = varying(floor(N4.w.mul(127).add(0.5))).setInterpolation('flat'), L = varying(positionGeometry), how = varying(attribute('at2', 'vec4')), E = v.E(0)
    m.fragmentNode = Fn(() => {
      const P = positionWorld, Q = v.Q, V = v.V(), N = normalize(v.N), nv = dot(N, V).clamp(), u = L.x.div(W).add(0.5), w = float(0.5).sub(L.y.div(H)), uv = vec2(u.clamp(0.004, 0.996), w.clamp(0.003, 0.997)), col = how.x.mod(6), row = floor(how.x.div(6)), at = uv.add(vec2(col, row)).div(vec2(6, 3)), own = sheet.sample(at).grad(dFdx(uv).div(vec2(6, 3)), dFdy(uv).div(vec2(6, 3))).rgb
      // every line is as soft as a point of the picture is wide, or it would shimmer from far away; one that is thinner than a point gets paler
      const soft = max(0.001, length(vec2(fwidth(L.x), fwidth(L.y))).mul(0.62)), side = (x, at) => smoothstep(float(at).add(soft), float(at).sub(soft), x), thin = (x, at, half) => side(abs(x.sub(at)), half).mul(min(1, float(half).div(soft)))
      const edge = min(min(u, u.oneMinus()).mul(W), min(w, w.oneMinus()).mul(H)), gold = side(edge, 0.0135), back = step(0.5, kind).mul(step(kind, 1.5)), rim = step(1.5, kind)
      // the back: a night blue with rays that meet in a small sun
      const c = vec2(L.x, L.y), r = length(c), ray = sin(at2(c).mul(24)).mul(smoothstep(0.5, 1.4, soft.mul(24).div(r.max(0.01))).oneMinus()).mul(0.5).add(0.5), sun = side(r, 0.0505).add(thin(r, 0.066, 0.005)).min(1), frame = thin(edge, 0.026, 0.0025), backs = mix(mix(vec3(0.018, 0.026, 0.075), vec3(0.03, 0.045, 0.13), ray.mul(smoothstep(0.06, 0.24, r).oneMinus())), vec3(0.86, 0.55, 0.17), max(max(sun, frame), gold))
      const bright = mix(mix(own, backs, back), vec3(0.95, 0.64, 0.26), rim), metal = mix(mix(gold.mul(0.75), max(max(sun, frame), gold).mul(0.4), back), float(1), rim), R0 = bounce(V.negate(), N)
      // foil: colours of the rainbow run over the picture with the way one looks at it, and small grains flash up. From far away they rest.
      const inside = smoothstep(0.03, 0.05, w).mul(smoothstep(0.68, 0.7, w).oneMinus()).mul(smoothstep(0.045, 0.06, min(u, u.oneMinus()))).mul(back.oneMinus()).mul(rim.oneMinus()), way = dot(R0, vec3(1.9, 2.6, 1.3)).add(u.mul(0.9)).add(w.mul(0.7)), rainbow = cos(vec3(0, 0.33, 0.67).add(way).mul(Math.PI * 2)).mul(0.5).add(0.5), sweep = pow(sin(u.mul(3.2).add(w.mul(2.1)).add(dot(R0, vec3(5.2, 3.1, 2.4)))).mul(0.5).add(0.5).max(1e-4), 5), g = vec2(u.mul(46), w.mul(69)), cell = floor(g), h = fract(sin(dot(cell, vec2(12.9898, 78.233))).mul(43758.5453)), h2 = fract(h.mul(57.31)), grain = pow(max(dot(R0, normalize(vec3(h.sub(0.5), h2.sub(0.35), fract(h2.mul(91.7)).sub(0.5)))), 1e-4), 46).mul(smoothstep(0.05, 0.42, length(fract(g).sub(0.5).add(vec2(h, h2).sub(0.5).mul(0.3)))).oneMinus()).mul(smoothstep(0.3, 0.9, max(fwidth(g.x), fwidth(g.y))).oneMinus()), lum = dot(own, vec3(0.3, 0.6, 0.1))
      const near = light.blobShade(P, N), sun1 = tower.sunSeen(Q, v.w, N, true), shone = E.add(light.front.mul(nv.mul(0.5).add(0.5))).mul(near), foil = rainbow.mul(sweep.mul(0.34).add(0.05)).mul(lum.mul(0.8).add(0.25)).add(mix(vec3(1), rainbow, 0.5).mul(grain).mul(2.2)).mul(inside).mul(dot(shone, vec3(0.4)).add(0.25))
      const s = tower.shade({ N, V, albedo: bright.mul(0.97).add(0.004), rough: mix(float(0.42), float(0.24), metal), metal, held: float(1.5), coat: float(0.9), coatRough: float(0.1), light: shone, sun: sun1.mul(near.mul(0.62).add(0.38)), shine: float(1), see: (R, r) => tower.sees(Q, R, r, v.w, v.tone, v.hallTone) })
      return tower.finish(s.add(foil).add(bright.mul(how.y)).add(vec3(1, 0.86, 0.62).mul(pow(nv.oneMinus().max(1e-4), 2.2)).mul(how.w)), P)
    })(); return m
  }
  add(name, { at, spin = null, turn = 0, size = 1, place = null, glow = 0, lit = 0, hang = false }, camera) {
    this.load(); const { items } = this, { tower } = this.stage, w = items.within(at, place), f = Math.round(w[2] / FH), d = at.distanceTo(camera.position); if (H * size / d < 0.004 || tower.looks && !tower.looks[f]) return; BALL.center.copy(at); if (!hang) BALL.center.y += H / 2 * size; BALL.radius = 0.6 * H * size * 1.2; if (!tower.bent.value && !tower.apart.value && tower.frustum && !tower.frustum.intersectsSphere(BALL)) return
    if (spin?.isQuaternion) Q.copy(spin); else Q.setFromAxisAngle(Y, spin ?? turn); const R = this.pool[this.used++] ??= new Float32Array(16)
    if (hang) V.copy(at); else { if (d < 16) items.add('card-foot', { at, spin: Q2.copy(Q), size, place }, camera); Q.multiply(LEAN); V.set(0, H / 2, 0).applyQuaternion(Q).multiplyScalar(size).add(at); V.y += 0.016 * size }
    R[0] = V.x; R[1] = V.y; R[2] = V.z; R[3] = size; R[4] = Q.x; R[5] = Q.y; R[6] = Q.z; R[7] = Q.w; R[8] = items.book[name].sheet ?? 0; R[9] = lit; R[10] = 0; R[11] = glow; const q = items.within(at, place); R[12] = q[0]; R[13] = q[1]; R[14] = q[2]; R[15] = q[3]; if (this.here) this.part.add(R, this.used)
  }
  draw() { this.herd.end(true); this.herd.begin(); this.used = 0 }
}
// the angle of a point around the middle
const at2 = c => c.y.atan(c.x.add(1e-5)); void cross
