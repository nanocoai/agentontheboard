// SPDX-License-Identifier: Apache-2.0
// The sprinklers of the morning: small heads of brass come up out of the grass all round the ring and throw water along the boards, to
// and fro. Every drop is worked out by the card from the clock alone. In the spray stands a small rainbow. Where somebody stands on the
// grass the nearest head is polite and goes down.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, dot, exp, float, fract, length, max, mix, normalize, positionGeometry, pow, sin, smoothstep, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { squash } from '../engine/light.js'
import { phone } from '../engine/load.js'
import { uniformArray } from '../engine/uniform.js'
import { noise } from './ball.js'
import { RING } from './build.js'
import { A0 } from './home.js'
import { added } from './side.js'
import { lucky } from './swarm.js'
import { moved, solid } from './wild.js'
const { PI, abs: size1, atan2, cos: co, exp: ex, hypot, max: most, sin: si } = Math, TAU = PI * 2, wrap = a => atan2(si(a), co(a))
export const EACH = 12 // heads on each side of the pitch
const HEADS = EACH * 2, DROPS = phone ? 110 : 340, PUFF = 0.07, LIFE = 1.3, G = 13, REACH = 4.4, BOW = [2.3, 1.12] // BOW: so far from its head the rainbow stands, and how large it is
export class Water {
  constructor(stage, k, time) {
    this.stage = stage; this.k = k; this.time = time; this.up = uniformArray(new Array(HEADS).fill(0), 'float'); this.to = Array(HEADS).fill(1); this.next = 0
    this.heads = Array.from({ length: HEADS }, (_, i) => { const s = i < EACH ? 1 : -1, n = i % EACH; return { a: A0 + (n + 0.5) / EACH * TAU, w: s * 8.9, s, way: n % 2 ? 1 : -1, seed: n * 1.7 + (s > 0 ? 0 : 3) } }); this.meshes = [this.drops(), this.bows(), this.posts()]
  }
  // each head on a stalk that comes out of the grass; the card lifts it
  posts() {
    const one = solid([[moved(new T.CylinderGeometry(0.03, 0.036, 0.26, 14), 0, -0.1, 0), '#3a404c', { rough: 0.5, metal: 0.4 }], [moved(new T.CylinderGeometry(0.05, 0.042, 0.06, 18), 0, 0.05, 0), '#eebb57', { metal: 0.85, rough: 0.2, coat: 1 }], [moved(new T.SphereGeometry(0.046, 16, 8, 0, TAU, 0, PI / 2), 0, 0.08, 0), '#eebb57', { metal: 0.85, rough: 0.2, coat: 1 }], [moved(new T.CylinderGeometry(0.016, 0.02, 0.07, 10), 0, 0.075, 0.045, 1.0), '#c9ccd2', { metal: 1, rough: 0.25 }]])
    const group = new T.Group(); this.posts0 = this.heads.map(h => { const m = new T.Mesh(one, this.stage.kit.plain); m.castShadow = false; m.name = 'sprinkler'; m.rotation.z = h.a; group.add(m); return m }); return group
  }
  drops() {
    const { stage: { light, station }, k, time } = this, r = lucky(17), n = HEADS * DROPS, quad = new T.PlaneGeometry(2, 2), g = new T.InstancedBufferGeometry(), head = new Float32Array(n * 4), luck = new Float32Array(n * 4), id = new Float32Array(n); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.instanceCount = n
    for (let i = 0; i < n; i++) { const j = i % HEADS, h = this.heads[j]; head.set([h.a, h.w, h.s * h.way, h.seed], i * 4); luck.set([r(), r(), r(), r()], i * 4); id[i] = j } g.setAttribute('head', new T.InstancedBufferAttribute(head, 4)); g.setAttribute('luck', new T.InstancedBufferAttribute(luck, 4)); g.setAttribute('no', new T.InstancedBufferAttribute(id, 1))
    // when it left the head, how old it is, and the way the head looked at that moment
    const H = attribute('head', 'vec4'), Q = attribute('luck', 'vec4'), open = this.up.element(attribute('no', 'float').toInt()).mul(k), age = fract(time.div(LIFE).add(Q.x)).mul(LIFE), born = time.sub(age), puff = step(Q.w, PUFF), beat = sin(born.mul(19)), yaw = sin(born.mul(0.5).add(H.w)).mul(0.36).add(beat.mul(0.03)).add(Q.z.sub(0.5).mul(0.05)), high = Q.z.mul(0.1).add(0.64), v = mix(float(4.4), float(7.8), pow(Q.y, 0.55)).mul(beat.mul(0.08).add(0.92)).mul(open.mul(0.5).add(0.5)).mul(mix(float(1), float(0.84), puff))
    const out = v.mul(cos(high)), rise = v.mul(sin(high)), x = exp(age.mul(-0.4)).oneMinus().div(0.4).mul(out).add(0.06), h = float(0.115).add(rise.mul(age)).sub(age.mul(age).mul(mix(float(G / 2), float(3.6), puff))), way = cos(yaw).mul(H.z), side = sin(yaw), a = H.x.add(way.mul(x).div(RING)), w = H.y.add(side.mul(x)), l = float(RING).sub(h.max(0)), sa = sin(a), ca = cos(a), U = vec3(sa.negate(), ca, 0), L = vec3(ca, sa, 0), P = vec3(sa.mul(l), ca.mul(l).negate(), w)
    const go = L.mul(way.mul(out)).add(vec3(0, 0, 1).mul(side.mul(out))).add(U.mul(rise.sub(age.mul(G)))), eye = cameraViewMatrix.mul(vec4(P, 1)), dir = cameraViewMatrix.mul(vec4(go, 0)).xy, fast = length(dir).max(1e-3), far = eye.z.negate(), on = open.mul(smoothstep(-0.02, 0.05, h)).mul(smoothstep(0.5, 2.2, far)), p = positionGeometry.xy
    // a drop is as large as it is, but never smaller than one point of the picture; then it is paler instead
    const real = pow(Q.z, 4).mul(0.011).add(0.0042), thin = max(real, far.mul(0.00095)), long = fast.mul(0.007).div(thin).min(2.2).add(1), t = dir.div(fast), streak = vec2(t.y, t.x.negate()).mul(p.x).add(t.mul(p.y.mul(long))).mul(thin), big = age.mul(0.4).add(0.12), m = added(new T.NodeMaterial()); m.vertexNode = cameraProjectionMatrix.mul(eye.add(vec4(mix(streak, p.mul(big), puff).mul(step(0.01, on)), big.mul(puff).mul(0.5), 0)))
    // against the sun the drops shine like glass
    const V = normalize(cameraPosition.sub(P)), sun = station.rim(P), shine = pow(max(dot(V, light.to).negate(), 0), 2).mul(2.6).add(0.75), glitter = pow(sin(time.mul(Q.y.mul(30).add(22)).add(Q.x.mul(60))).mul(0.5).add(0.5), 3).mul(2.4).add(0.5)
    const E = varying(mix(vec3(1.2, 1.1, 0.92).mul(sun).mul(shine).mul(glitter).add(vec3(0.24, 0.33, 0.42)), vec3(1, 0.88, 0.7).mul(sun).mul(shine).mul(0.06).add(vec3(0.016, 0.022, 0.028)), puff).mul(on).mul(mix(real.div(thin).min(1), smoothstep(0.1, 0.5, age).mul(smoothstep(1, 0.45, age.div(LIFE))), puff))), at = varying(p), soft = varying(puff)
    m.fragmentNode = Fn(() => { const r2 = dot(at, at), bead = exp(at.x.mul(at.x).mul(-3.2)).mul(smoothstep(1, 0.1, abs(at.y))), cloud = exp(r2.mul(-3.2)).sub(0.04).max(0); return vec4(squash(E.mul(mix(bead, cloud, soft)).mul(light.exposure)), 0) })()
    const o = new T.Mesh(g, m); Object.assign(o, { name: 'water', renderOrder: 9, frustumCulled: false, matrixAutoUpdate: false }); return o
  }
  // in the spray of each head stands a small rainbow, with both feet in the grass. It turns to whoever looks at it, as rainbows do
  bows() {
    const { stage: { light, station, picture: { renderer } }, k, time, heads } = this, quad = new T.PlaneGeometry(2, 1), g = new T.InstancedBufferGeometry(), c = new Float32Array(HEADS * 4); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.instanceCount = HEADS; heads.forEach((h, i) => { const a = h.a + h.s * h.way * BOW[0] / RING; c.set([si(a) * RING, -co(a) * RING, h.w, i], i * 4) }); g.setAttribute('foot', new T.InstancedBufferAttribute(c, 4))
    const F = attribute('foot', 'vec4'), U = vec3(normalize(F.xy).negate(), 0), p = positionGeometry.xy, eye = cameraViewMatrix.mul(vec4(F.xyz, 1)), V = normalize(cameraPosition.sub(F.xyz)), X = normalize(U.cross(V)), Y = V.cross(X), m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    const much = this.up.element(F.w.toInt()).mul(k), P = F.xyz.add(X.mul(p.x.mul(BOW[1]))).add(Y.mul(p.y.add(0.5).mul(BOW[1]))); m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(P, 1))); const at = varying(vec2(p.x, p.y.add(0.5))), on = varying(much.mul(station.rim(F.xyz).mul(0.75).add(0.25)).mul(smoothstep(1.5, 4, eye.z.negate()))), n = varying(F.w)
    m.fragmentNode = Fn(() => {
      const q = length(at).sub(0.66).div(0.32), band = (x, y) => exp(q.sub(x).mul(q.sub(x)).mul(-y)), hue = vec3(band(0.86, 13).add(band(0.1, 60).mul(0.35)), band(0.56, 17), band(0.24, 17)), wet = texture(noise(renderer), at.mul(0.6).add(vec2(n.mul(0.37), time.mul(-0.12)))).x.mul(0.9).add(0.35), a = smoothstep(-0.05, 0.12, q).mul(smoothstep(1.1, 0.95, q)).mul(smoothstep(0, 0.34, at.y)).mul(wet).mul(on).min(1).toVar()
      return vec4(squash(hue.mul(1.2).mul(light.exposure)).mul(a).mul(0.6), a.mul(0.36))
    })(); const o = new T.Mesh(g, m); Object.assign(o, { name: 'rainbows', renderOrder: 8, frustumCulled: false, matrixAutoUpdate: false }); return o
  }
  // up where nobody is on the grass near by, else down
  update(dt) {
    const { heads, to, up, stage, k } = this; if ((this.next -= dt) <= 0) { this.next = 0.4; const l = []; for (const f of stage.home.friends.values()) if (f.here && !f.me && f.body.frame.visible) l.push(f.walk); heads.forEach((h, i) => { to[i] = l.some(b => { const x = wrap(b.a - h.a) * RING * h.way; return x > -0.8 && x < REACH + 0.6 && size1(b.w - h.w) < 1.5 }) ? 0 : 1 }) }
    heads.forEach((h, i) => { const u = up.array[i] + (to[i] - up.array[i]) * (1 - ex(-dt * (to[i] ? 1.1 : 4))); up.array[i] = u; const m = this.posts0[i], y = -0.2 + 0.2 * u * k.value, l = RING - y; m.position.set(si(h.a) * l, -co(h.a) * l, h.w) })
  }
  // how much of it one hears at a place
  near(p) { let best = 0; this.heads.forEach((h, i) => { const d = hypot(si(h.a) * RING - p.x, -co(h.a) * RING - p.y, h.w - p.z); best = most(best, this.up.array[i] * (1 - d / 14)) }); return best * this.k.value }
}
