// SPDX-License-Identifier: Apache-2.0
// What a hit leaves in the air: the comet of light behind the ball, sparks, a flash, fine mist from the wet glass, paper that
// falls when somebody wins. All of it is written once and flies by itself on the card.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, cross, dot, exp, float, length, max, mix, normalize, positionGeometry, positionWorld, pow, sin, smoothstep, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
const add = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), root = x => x.max(1e-6).sqrt()

// ---- the comet: a band through the last places of the ball, turned to the eye
export class Comet {
  constructor(light, sea) { Object.assign(this, { light, sea }); this.n = phone ? 26 : 44; this.list = []; this.heat = uniform(0); this.dye = uniform(new T.Vector4(0, 0, 0, 0)); this.fire = uniform(0); this.burning = 0; this.wide = 1; this.time = uniform(0); this.a = V(); this.b = V(); this.c = V() }
  build() {
    const n = this.n, g = new T.BufferGeometry(), idx = []; this.at = new T.BufferAttribute(new Float32Array(n * 6), 3).setUsage(T.DynamicDrawUsage); this.how = new T.BufferAttribute(new Float32Array(n * 8), 4).setUsage(T.DynamicDrawUsage); g.setAttribute('position', this.at); g.setAttribute('how', this.how); for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx)
    const m = new T.NodeMaterial(); Object.assign(m, add, { side: T.DoubleSide, forceSinglePass: true }); const H = varying(attribute('how', 'vec4')) // across, age 0 to 1, strength, metres along
    m.fragmentNode = Fn(() => {
      // (a piece much thinner than a pixel is read beside its edge: there the age runs past its end, and pow() of a number below 0 is a black spot in WebGL 2)
      const x = H.x, u = H.y.clamp(), h = this.heat, web = texture(this.sea.pattern, vec2(H.w.mul(0.21).sub(this.time.mul(0.12)), x.mul(0.06).add(0.3))).b, web2 = texture(this.sea.pattern, vec2(H.w.mul(0.5), x.mul(0.13).add(0.7).add(this.time.mul(0.07)))).b, torn = smoothstep(u.mul(0.95), u.mul(0.95).add(0.5), web.mul(0.65).add(web2.mul(0.5)).add(0.12)), core = exp(x.mul(x).mul(-16)), body = exp(x.mul(x).mul(-3.2)).sub(0.04).max(0)
      const hot = mix(vec3(1, 0.86, 0.42), mix(vec3(1, 0.5, 0.12), vec3(0.45, 0.85, 1.25), smoothstep(0.55, 1, h)), smoothstep(0.05, 0.5, h)).toVar(), cold = mix(vec3(0.75, 0.5, 0.12), mix(vec3(1.0, 0.16, 0.16), vec3(0.42, 0.16, 1.2), smoothstep(0.45, 1, h)), smoothstep(0.05, 0.45, h)).toVar()
      hot.assign(mix(hot, this.dye.xyz.add(0.25), this.dye.w)); cold.assign(mix(cold, this.dye.xyz, this.dye.w))
      // a burning ball: only a slim hot core here, the flames are puffs of their own (Sparks, kind 3)
      const burn = mix(vec3(2.6, 1.1, 0.24), vec3(0.4, 1.3, 2.9), step(1.5, this.fire)).mul(exp(x.mul(x).mul(-9))).mul(pow(u.oneMinus(), 1.6))
      const c = mix(hot, cold, smoothstep(0, 0.6, u)).mul(body.mul(torn).mul(h.mul(0.75).add(0.4))).add(vec3(1, 0.95, 0.85).mul(core).mul(pow(u.oneMinus(), 5)).mul(h.mul(0.8).add(0.5))); return vec4(squash(mix(c.mul(pow(u.oneMinus(), 1.3)), burn, this.fire.min(1)).mul(H.z).mul(this.light.exposure)), 0)
    })(); const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.name = 'comet'; return mesh
  }
  cut() { this.list.length = 0 }
  update(dt, p, on, eye) {
    const { min, max } = Math; this.burning += (min(1, this.fire.value) - this.burning) * (1 - Math.exp(-dt * 14)); const wide = 1 + this.burning * 0.7, life = 0.26 + this.heat.value * 0.42 + this.burning * 0.1, L = this.list; this.time.value += dt
    if (dt > 0) { for (const o of L) o.age += dt; if (on) L.unshift({ p: p.clone(), age: 0, long: L.length ? L[0].long + L[0].p.distanceTo(p) : 0 }); while (L.length > this.n || L.length && L.at(-1).age > life) L.pop() } else if (on && L.length) L[0].p.copy(p)
    const { at, how, n, a, b, c } = this, end = L.length - 1; if (end < 2) { at.array.fill(0); how.array.fill(0) } else for (let i = 0; i < n; i++) { const o = L[min(i, end)], q = L[min(i + 1, end)], r = L[max(min(i, end) - 1, 0)]; a.copy(r.p).sub(q.p); b.copy(eye).sub(o.p); c.crossVectors(a, b); const l = c.length() || 1, u = min(1, o.age / life), w = (0.075 + this.heat.value * 0.1) * wide * this.wide * (1 - u * 0.65) / l, fast = min(1, max(0, (a.length() / max(1e-3, q.age - r.age) - 3) / 9)), s = i < end ? 0.35 + fast * 0.65 : 0; for (const k of [0, 1]) { const e = k ? 1 : -1, j = (i * 2 + k) * 3, m = (i * 2 + k) * 4; at.array[j] = o.p.x + c.x * w * e; at.array[j + 1] = o.p.y + c.y * w * e; at.array[j + 2] = o.p.z + c.z * w * e; how.array[m] = e; how.array[m + 1] = u; how.array[m + 2] = s; how.array[m + 3] = o.long } }
    at.needsUpdate = how.needsUpdate = true
  }
}

// ---- sparks: thrown once. kind 0 a streak of light, 1 a soft puff of mist, 2 a flash that opens and goes, 3 a lick of flame
export class Sparks {
  constructor(light, sea) { Object.assign(this, { light, sea }); this.most = phone ? 260 : 700; this.next = 0; this.time = 0; this.clock = uniform(0); this.fall = uniform(9.8) }
  build() {
    const n = this.most, g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); this.data = ['begin', 'fling', 'dye', 'more'].map(k => { const a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a }); g.instanceCount = n; for (let i = 0; i < n; i++) this.data[0].array[i * 4 + 3] = -99
    const B = attribute('begin', 'vec4'), F = attribute('fling', 'vec4'), D = attribute('dye', 'vec4'), M = attribute('more', 'vec4'), age = this.clock.sub(B.w), u = age.div(D.w.max(0.02)), on = step(0, age).mul(step(u, 1)), kind = M.x, drag = M.y.max(0.05), damp = exp(age.mul(drag).negate()), k = damp.oneMinus().div(drag), G = vec3(0, this.fall.negate().mul(M.z), 0), pos = B.xyz.add(F.xyz.mul(k)).add(G.mul(age.sub(k).div(drag))), vel = F.xyz.mul(damp).add(G.mul(k)), m = new T.NodeMaterial(); Object.assign(m, add, { blendDst: T.OneMinusSrcAlphaFactor }) // all of it only adds light, but a thick flame also hides what is behind it
    const at = varying(positionGeometry.xy), U = varying(u), C = varying(D.xyz), K = varying(kind), S = varying(B.x.mul(7.7).add(F.z.mul(3.3)).fract()), puff = step(0.5, kind), flash = step(1.5, kind).mul(step(kind, 2.5)), lick = step(2.5, kind)
    m.vertexNode = Fn(() => {
      const c = cameraViewMatrix.mul(vec4(pos, 1)), v = cameraViewMatrix.mul(vec4(vel, 0)).xy, l = length(v).max(1e-3), along = mix(v.div(l), vec2(0, 1), puff), side = vec2(along.y, along.x.negate()), far = c.z.negate(), px = far.mul(0.0009), size0 = F.w.mul(mix(u.oneMinus().mul(0.8).add(0.2), mix(age.mul(2.2).add(0.5).min(2.4), pow(u.max(1e-4), 0.35).mul(0.75).add(0.25), flash).mul(mix(float(1), age.mul(2.2).add(0.5).min(2.4).reciprocal().mul(u.mul(0.9).add(0.62)), lick)), puff)), size = max(size0, px), long = mix(l.mul(0.016).div(size).min(9).add(1), float(1), puff), p = positionGeometry.xy
      return cameraProjectionMatrix.mul(c.add(vec4(side.mul(p.x).add(along.mul(p.y.mul(long))).mul(size).mul(on), size.mul(puff).mul(0.6), 0)))
    })()
    m.fragmentNode = Fn(() => {
      const r2 = dot(at, at), a = U.oneMinus().max(0), spark = exp(at.x.mul(at.x).mul(-5)).mul(smoothstep(1, 0.1, abs(at.y))).mul(a.mul(1.5).min(1)), lump = texture(this.sea.pattern, at.mul(0.1).add(vec2(S, S.mul(3.1)))).b, mist = exp(r2.mul(-3)).sub(0.05).max(0).mul(smoothstep(U.mul(0.8), U.mul(0.8).add(0.5), lump.add(0.2))).mul(a), ang = at.y.atan(at.x), star = exp(root(r2).mul(-7)).mul(pow(abs(cos(ang.mul(3).add(S.mul(6)))), 6).mul(0.8).add(0.35)).add(exp(r2.mul(-26)).mul(1.4)).mul(a.mul(a)).mul(smoothstep(1, 0.75, r2))
      // a lick of flame: its lumps climb and tear as it cools; white inside, its own colour, then a deep dark end
      const turn = S.mul(6.3), q = vec2(at.x.mul(cos(turn)).sub(at.y.mul(turn.sin())), at.x.mul(turn.sin()).add(at.y.mul(cos(turn)))), f1 = texture(this.sea.pattern, q.mul(0.13).add(vec2(S.mul(5.3), S.sub(U.mul(0.16))))).b, f2 = texture(this.sea.pattern, q.mul(0.31).add(vec2(S.mul(2.7), S.mul(9.1).add(U.mul(0.2))))).b, dens = exp(r2.mul(-2.6)).mul(1.25).sub(0.12).add(f1.mul(0.85).add(f2.mul(0.45)).sub(0.62)).sub(U.mul(0.95)), lick = smoothstep(0.0, 0.5, dens).mul(smoothstep(1, 0.6, r2)).mul(smoothstep(1, 0.7, U)), hot = dens.mul(1.15).sub(U.mul(0.25)).clamp()
      const fire = mix(mix(C.mul(C).mul(0.32), C.mul(1.35), smoothstep(0.02, 0.42, hot)), C.mul(1.7).add(vec3(0.9, 1.4, 0.7)), smoothstep(0.45, 1, hot)), flame = step(2.5, K), veil = lick.mul(0.82);
      const g = mix(spark, mix(mist, star, step(1.5, K)), step(0.5, K)), c = mix(mix(C, vec3(1).mul(max(C.x, max(C.y, C.z))), spark.mul(a).mul(0.35).mul(step(K, 0.5))).mul(g), fire, flame); return vec4(squash(c.mul(this.light.exposure)).mul(mix(float(1), veil, flame)), veil.mul(flame))
    })(); const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 11; mesh.name = 'sparks'; return mesh
  }
  put(p, v, size, dye, life, kind = 0, drag = 2.2, heavy = 1) { const i = this.next * 4, [A, B, C, D] = this.data; A.array.set([p.x, p.y, p.z, this.time], i); B.array.set([v[0], v[1], v[2], size], i); C.array.set([...dye, life], i); D.array.set([kind, drag, heavy, 0], i); this.next = (this.next + 1) % this.most; this.fresh = true }
  // sparks that fly the way the ball goes
  burst(p, dir, n, speed, dye, size = 0.012) { for (let i = 0; i < n; i++) { const s = speed * (0.25 + Math.random() ** 2 * 0.95), r = () => (Math.random() - 0.5) * 1.5; this.put(p, [(dir.x + r()) * s, (dir.y + r()) * s + 0.6, (dir.z + r()) * s], size * (0.5 + Math.random()), dye, 0.18 + Math.random() * 0.4, 0, 3.4) } }
  flash(p, size, dye, life = 0.14) { this.put(p, [0, 0, 0], size, dye, life, 2, 1, 0) }
  mist(p, n, size, dye, life = 0.7, up = 0.5) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, s = 0.3 + Math.random() * 0.9; this.put(p, [Math.cos(a) * s, up * Math.random(), Math.sin(a) * s], size * (0.6 + Math.random() * 0.7), dye, life * (0.6 + Math.random() * 0.7), 1, 2.6, 0.03) } }
  drops(p, n, up, dye) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, s = up * (0.15 + Math.random() * 0.45); this.put(p, [Math.cos(a) * s, up * (0.4 + Math.random() * 0.7), Math.sin(a) * s], 0.006 + Math.random() * 0.007, dye, 0.35 + Math.random() * 0.4, 0, 0.6) } }
  // what burns leaves flames where it was: from a to b, moving on a little with it, and now and then an ember that falls
  flames(a, b, v, size, dye, step = 0.12) { const R = Math.random, d = a.distanceTo(b), n = Math.min(phone ? 2 : 5, Math.max(1, Math.ceil(d / step))), p = this.v ??= V(); for (let i = 0; i < n; i++) { p.lerpVectors(a, b, (i + R()) / n); p.x += (R() - 0.5) * size * 0.6; p.y += (R() - 0.5) * size * 0.6; p.z += (R() - 0.5) * size * 0.6; this.put(p, [v.x * 0.1 + (R() - 0.5) * 1.1, v.y * 0.1 + 0.3 + R() * 0.9, v.z * 0.1 + (R() - 0.5) * 1.1], size * (0.75 + R() * 0.7), dye, 0.24 + R() * 0.32, 3, 2.4, -0.12) } if (R() < 0.6) this.put(b, [v.x * 0.25 + (R() - 0.5) * 2, v.y * 0.2 + R() * 1.6, v.z * 0.25 + (R() - 0.5) * 2], 0.007 + R() * 0.007, dye, 0.5 + R() * 0.6, 0, 1.6, 0.35) }
  update(dt) { this.time += dt; this.clock.value = this.time; if (this.fresh) { for (const a of this.data) a.needsUpdate = true; this.fresh = false } }
}

// ---- paper for the winners: every piece turns and slips through the air in its own way
export class Paper {
  constructor(light) { this.light = light; this.most = phone ? 160 : 520; this.time = 0; this.clock = uniform(0); this.next = 0; this.fall = uniform(0.95) }
  build() {
    const n = this.most, g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 0.62, 3, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); this.data = ['begin', 'fling', 'dye'].map(k => { const a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a }); g.instanceCount = n; for (let i = 0; i < n; i++) this.data[0].array[i * 4 + 3] = -99
    const B = attribute('begin', 'vec4'), F = attribute('fling', 'vec4'), D = attribute('dye', 'vec4'), age = this.clock.sub(B.w), on = step(0, age).mul(step(age, 9)), s = F.w, damp = exp(age.mul(-2.6)), k = damp.oneMinus().div(2.6), sink = age.sub(k).mul(this.fall).mul(s.mul(0.5).add(0.75)), wob = age.mul(s.mul(2.2).add(2.4)).add(s.mul(40)), pos0 = B.xyz.add(F.xyz.mul(k)).add(vec3(sin(wob).mul(0.16), sink.negate().add(cos(wob.mul(2)).mul(0.03)), cos(wob.mul(0.83)).mul(0.14))), rest = step(pos0.y, 0.015), a = wob.mul(1.3).mul(rest.oneMinus()), b = age.mul(s.mul(5).add(2)).mul(rest.oneMinus()).add(s.mul(30)), p = positionGeometry.mul(0.062), curl = p.x.mul(p.x).mul(3.2)
    const e1 = vec3(cos(b), 0, sin(b)), tilt = mix(a, float(1.5708), rest), e2 = vec3(sin(b).mul(sin(tilt)).negate(), cos(tilt), cos(b).mul(sin(tilt))), n0 = cross(e1, e2), m = new T.NodeMaterial(); m.side = T.DoubleSide; m.positionNode = vec3(pos0.x, max(pos0.y, 0.012), pos0.z).add(e1.mul(p.x)).add(e2.mul(p.y)).add(n0.mul(curl)).mul(on); const N = varying(n0), C = varying(D.xyz)
    m.fragmentNode = Fn(() => { const P = positionWorld, Vw = normalize(cameraPosition.sub(P)), nn = normalize(N), M = nn.mul(dot(nn, Vw).sign()), L = this.light, all = L.air(P, M).add(L.air(P, M.negate()).mul(0.45)), H = normalize(Vw.add(vec3(0.1, 0.95, 0.2))); return L.finish(C.mul(all.add(L.sun.mul(abs(dot(M, L.to))).mul(0.5))).add(all.mul(pow(dot(M, H).clamp(), 24)).mul(0.5)), { P }) })()
    const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'paper'; return mesh
  }
  throw(x, y, z, n, v, dyes) { for (let i = 0; i < n; i++) { const j = this.next * 4, [A, B, C] = this.data, d = dyes[Math.floor(Math.random() * dyes.length)], s = Math.random(); A.array.set([x, y, z, this.time + Math.random() * 0.12], j); B.array.set([v[0] + (Math.random() - 0.5) * 6.5, v[1] * (0.35 + Math.random() * 0.8), v[2] + (Math.random() - 0.5) * 6.5, s], j); C.array.set([...d, 0], j); this.next = (this.next + 1) % this.most } this.fresh = true }
  update(dt) { this.time += dt; this.clock.value = this.time; if (this.fresh) { for (const a of this.data) a.needsUpdate = true; this.fresh = false } }
}
