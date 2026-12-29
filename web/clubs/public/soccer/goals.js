// SPDX-License-Identifier: Apache-2.0
// The two goals: white arches across the pitch with a line of light in them, and one net in the middle that shines a little. It
// gives when a ball flies in, stretches far, swings back; robots who run through it leave it trembling.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cross, dot, float, length, max, min, mix, normalize, positionGeometry, positionWorld, screenSize, smoothstep, sqrt, step, texture, varying, vec2, vec3 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { MOVES } from '../engine/light.js'
import { RING } from './build.js'
import { light as team } from './teams.js'
const { PI, abs: absolute, sign, sin, cos, sqrt: root, hypot } = Math, WIDE = 3.6, HIGH = 2.6, NW = 33, NH = 13, WS = WIDE * 2 / (NW - 1), HS = HIGH / (NH - 1)
const point = t => { const c = cos(t), s = sin(t); return [WIDE * sign(c) * root(absolute(c)), HIGH * root(Math.max(0, s))] }, top = w => HIGH * root(root(Math.max(0, 1 - (w / WIDE) ** 4))), side = h => WIDE * root(root(Math.max(0, 1 - (h / HIGH) ** 4)))
export class Goals {
  constructor(stage, wave) { this.stage = stage; this.wave = wave; this.group = new T.Group(); this.group.name = 'goals'; this.d = [0, 1].map(() => new Float32Array(NW * NH)); this.v = [0, 1].map(() => new Float32Array(NW * NH)); this.in = new Uint8Array(NW * NH); for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) { const w = -WIDE + i * WS, h = j * HS; this.in[j * NW + i] = absolute(w) < WIDE - 0.05 && h < top(w) - 0.05 ? 1 : 0 } this.rest = 0; this.flash = uniform(new T.Vector2()); this.thin = uniform(new T.Vector2()); this.close = uniform(1); this.swap = uniform(0) } // swap: 1 after half time of the club's match: then each goal belongs to the other team
  // a goal that stands between the eye and its robot is seen through; g: which goal, far: how far from the eye
  cover(g, far) { return min(mix(float(1), smoothstep(0.7, 2.9, far).mul(0.8).add(0.2), this.close), mix(float(1), float(0.24), mix(this.thin.x, this.thin.y, step(0.5, g)))) }
  between(dt, eye, to, on) { const t = eye.x * to.x < 0 ? eye.x / (eye.x - to.x) : absolute(to.x) < 0.5 ? 1 : -1, y = eye.y + (to.y - eye.y) * t, z = eye.z + (to.z - eye.z) * t, G = y > 0 ? 1 : 0, hit = on && t >= 0 && absolute(z) < WIDE + 0.7 && RING - absolute(y) < HIGH + 0.7, k = 1 - Math.exp(-dt * 14), v = this.thin.value; v.x += ((hit && !G ? 1 : 0) - v.x) * k; v.y += ((hit && G ? 1 : 0) - v.y) * k; this.close.value = on ? 1 : 0 }
  arch() {
    const { light } = this.stage, { wave } = this, pos = [], nrm = [], look = [], idx = [], n = phone ? 40 : 84, pts = Array.from({ length: n + 1 }, (_, i) => point(PI * i / n)); pts[0][1] = -0.1; pts[n][1] = -0.1
    // the cross-section: along the ring, out of the arch; the last number: 1 where the light is let in
    const sec = [[-0.13, 0, 0], [0.13, 0, 0], [0.155, 0.012, 0], [0.16, 0.035, 0], [0.152, 0.042, 1], [0.152, 0.112, 1], [0.16, 0.119, 0], [0.155, 0.146, 0], [0.13, 0.158, 0], [-0.13, 0.158, 0], [-0.155, 0.146, 0], [-0.16, 0.119, 0], [-0.152, 0.112, 1], [-0.152, 0.042, 1], [-0.16, 0.035, 0], [-0.155, 0.012, 0]], m = sec.length
    for (const g of [0, 1]) { const Y = g ? 1 : -1, b = pos.length / 3; for (let i = 0; i <= n; i++) { const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n, i + 1)], l = hypot(q[0] - p[0], q[1] - p[1]) || 1, N = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; for (let j = 0; j < m; j++) { const [t, o, s] = sec[j], a = sec[(j + m - 1) % m], c = sec[(j + 1) % m], dt = c[0] - a[0], dn = c[1] - a[1], k = hypot(dt, dn), ot = dn / k, on = -dt / k, w = pts[i][0] + N[0] * o, h = pts[i][1] + N[1] * o; pos.push(t, Y * (RING - h), w); nrm.push(ot, -Y * N[1] * on, N[0] * on); look.push(s, g, i / n) } }
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = b + i * m + j, q = b + i * m + (j + 1) % m, r = p + m, s = q + m; idx.push(...(g ? [p, q, r, q, s, r] : [p, r, q, q, r, s])) } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('look', new T.Float32BufferAttribute(look, 3)); g.setIndex(idx)
    const m2 = new T.NodeMaterial(), k = varying(attribute('look', 'vec3')); m2.side = T.DoubleSide; m2.alphaToCoverage = true
    light.mover(m2, ({ P, N }) => { const hue = mix(team[0], team[1], abs(step(0.5, k.y).sub(this.swap))), on = smoothstep(0.35, 0.75, k.x), w = wave.at(P.x.atan(P.y.negate()).div(PI * 2)).min(1.5), f = mix(this.flash.x, this.flash.y, step(0.5, k.y)); return { cover: this.cover(k.y, length(P.sub(cameraPosition))), normal: N, albedo: vec3(0.78, 0.79, 0.8), rough: float(0.3), metal: float(0), coat: float(0.8), coatRough: float(0.1), glow: mix(hue.mul(f.mul(6).add(3.4)), wave.hue.mul(4), w.min(1)).mul(on) } })
    const a = new T.Mesh(g, m2); a.name = 'arches'; a.castShadow = true; a.layers.enable(MOVES); a.frustumCulled = false; this.group.add(a)
  }
  net() {
    const { light } = this.stage, A = [], B = [], idx = [], quad = [0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], add = (g, w0, h0, w1, h1, main) => { A.push(w0, h0, g, main); B.push(w1, h1) }, gap = phone ? 0.36 : 0.24, cut = phone ? 9 : 16
    for (const g of [0, 1]) { for (let w = -WIDE + gap * 0.5; w < WIDE - 0.05; w += gap) { const t = top(w), n = Math.max(2, Math.ceil(t / HIGH * cut * 0.6)); for (let i = 0; i < n; i++) add(g, w, t * i / n, w, t * (i + 1) / n, 0) } for (let h = gap * 0.6; h < HIGH - 0.05; h += gap) { const s = side(h), n = cut * 2; for (let i = 0; i < n; i++) add(g, -s + 2 * s * i / n, h, -s + 2 * s * (i + 1) / n, h, 1) } }
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(quad, 3)); g.setIndex([0, 2, 1, 1, 2, 3]); g.setAttribute('one', new T.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('two', new T.InstancedBufferAttribute(new Float32Array(B), 2)); g.instanceCount = A.length / 4
    this.tex = new T.DataTexture(new Uint16Array(NW * NH * 2 * 4), NW, NH * 2, T.RGBAFormat, T.HalfFloatType); Object.assign(this.tex, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, needsUpdate: true })
    const f = attribute('one', 'vec4'), t = attribute('two', 'vec2'), G = f.z, Y = G.mul(2).sub(1), at = (w, h) => { const d = texture(this.tex, vec2(w.add(WIDE).div(WS).add(0.5).div(NW), h.div(HS).clamp(0, NH - 1).add(0.5).add(G.mul(NH)).div(NH * 2))).level(0).r; return vec3(d, Y.mul(float(RING).sub(h)), w) }
    const a = at(f.x, f.y), b = at(t.x, t.y), p = mix(a, b, positionGeometry.x), d = normalize(b.sub(a)), eye = p.sub(cameraPosition), far = length(eye), one = far.div(screenSize.y.mul(0.5).mul(cameraProjectionMatrix.element(1).y)), X = normalize(cross(eye, d)), half = max(float(0.0075), one.mul(0.55)) , thin = varying(float(0.0075).div(half.max(0.001)).min(1)), S = varying(positionGeometry.y), XX = varying(X), g1 = varying(G), pull = varying(abs(p.x))
    const m = new T.NodeMaterial(); m.side = T.DoubleSide; m.alphaToCoverage = true; m.positionNode = p.add(X.mul(half).mul(positionGeometry.y))
    m.fragmentNode = Fn(() => { const P = positionWorld, V = normalize(cameraPosition.sub(P)), N = normalize(XX.mul(S).add(V.mul(sqrt(S.mul(S).oneMinus().max(0.05))))), hue = mix(team[0], team[1], abs(step(0.5, g1).sub(this.swap))), f = mix(this.flash.x, this.flash.y, step(0.5, g1)); return light.finish(light.shade({ albedo: vec3(0.8), normal: N, rough: float(0.7), light: light.air(P, N), sun: float(light.stillShade) }).add(mix(hue, vec3(1), 0.35).mul(f.mul(4).add(0.34).add(pull.mul(1.1)))).mul(thin.mul(0.7).add(0.3)), { cover: this.cover(g1, length(P.sub(cameraPosition))).mul(mix(float(1), smoothstep(0.9, 2.4, length(P.sub(cameraPosition))), this.close)) }) })()
    const n = new T.Mesh(g, m); n.name = 'nets'; n.frustumCulled = false; this.group.add(n)
  }
  build() { this.arch(); this.net(); return this.group }
  // g: the match. One small step of cloth for each goal that moves.
  update(dt, game, place) {
    let busy = false; for (const G of [0, 1]) { const Y = G ? 1 : -1, d = this.d[G], v = this.v[G]
      const push = (x, y, z, r, vx, hold) => { const h = RING - Math.abs(y); if (y * Y < 0 || h > HIGH + 0.6 || absolute(z) > WIDE + 0.5) return; for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) { const k = j * NW + i; if (!this.in[k]) continue; const q = hypot(-WIDE + i * WS - z, j * HS - h); if (q > r * 2.4) continue; const e = Math.exp(-q * q / (r * r)); if (hold) { d[k] += (x - d[k]) * Math.min(1, e * 1.3); v[k] += (vx - v[k]) * e } else v[k] += (vx * 0.55 - v[k]) * e * 0.35 } busy = true }
      if (game) { for (const b of game.balls) if (b.on && b.net) { const q = place(b); push(q.x, q.y, q.z, 0.34, b.vx, true) } for (const p of game.players) if (absolute(p.x) < 0.45) for (const o of [-0.45, 0.35]) push(p.x, p.y + p.uy * o, p.z, 0.4, p.vx, false) }
      const steps = 2, q = Math.min(dt, 0.033) / steps, C = 44 / (WS * WS) * 0.05; for (let s = 0; s < steps; s++) {
        // first all speeds, then all places: in one go every knot would pull at a neighbour that has moved already, and the net tears itself to pieces
        for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) { const k = j * NW + i; if (!this.in[k]) { d[k] = 0; continue } const L = d[k - 1] + d[k + 1] + (j + 1 < NH ? d[k + NW] : 0) + (j ? d[k - NW] : d[k]) - 4 * d[k]; v[k] += (L * C * 7 - 16 * d[k] - 1.9 * v[k]) * q }
        for (let k = 0; k < NW * NH; k++) if (this.in[k]) { d[k] = Math.max(-3.2, Math.min(3.2, d[k] + v[k] * q)); if (absolute(v[k]) > 0.02) busy = true }
      } }
    this.flash.value.x *= Math.exp(-dt * 1.6); this.flash.value.y *= Math.exp(-dt * 1.6)
    if (busy || this.rest < 3) { this.rest = busy ? 0 : this.rest + 1; const D = this.tex.image.data, half = T.DataUtils.toHalfFloat; for (const G of [0, 1]) for (let k = 0; k < NW * NH; k++) D[(G * NW * NH + k) * 4] = half(this.d[G][k]); this.tex.needsUpdate = true }
  }
}
