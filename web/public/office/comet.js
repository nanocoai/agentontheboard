// SPDX-License-Identifier: Apache-2.0
// The comet. A dark mountain of dust and ice hangs beside the tower, so near that one could almost touch it: two lumps that stick
// together, with cliffs, round pits and loose rocks. Where the sun shines on it, it steams; the light carries the dust away past all
// windows, as a straight blue tail and a wide pale one. Now and then a cliff breaks, and a cloud of glitter comes over.
import * as T from 'three/webgpu'
import { Fn, abs, asin, atan, attribute, cameraPosition, clamp, cos, cross, dot, exp, float, floor, fract, length, log, max, min, mix, normalize, positionGeometry, positionWorld, screenUV, sin, smoothstep, sqrt, step, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { heap } from '../engine/sky.js'
import { FH } from './plan.js'
import { hills, waves } from './ground.js'
import { LOOK, S, clamp1, dice, dome, ease, ending, frame, glowing, h33, lerp, sun, sunAt, v3 } from './heavens.js'
import { glitter, icy } from './rings.js'
const PI = Math.PI, V = (...a) => new T.Vector3(...a), AWAY = V(-S.x, -S.y, -S.z)
const wayOf = u => { const a = u.x.mul(PI * 2), b = u.y.sub(0.5).mul(PI); return vec3(cos(a).mul(cos(b)), sin(b), sin(a).mul(cos(b))) }, mapOf = d => vec2(fract(atan(d.z, d.x).div(PI * 2)), asin(d.y.clamp(-1, 1)).div(PI).add(0.5))
export class Comet {
  constructor(journey, spec, heavens, painter) {
    Object.assign(this, { journey, spec, heavens, painter }); const d = this.dice = dice(spec.seed + 9), size = clamp1(journey.s.tower.floors * FH * 1.02, 46, 190); this.group = new T.Group(); this.group.name = spec.name; this.sun = V(6.5, 6.0, 5.3); this.base = V(0.012, 0.016, 0.022); this.fill = 1
    this.R = Math.max(130, size * 1.15); this.far = this.R * 2.35; this.face = V(0.34, 0, -0.94); this.at = uniform(V(0, 0, -400)); this.time = uniform(0); this.flow = uniform(0); this.burst = uniform(0); this.rain = uniform(0.5)
    const [gas, tail, dust, rock] = spec.round ? d.of([[[0.7, 0.35, 0.95], [0.55, 0.4, 1.3], [1.0, 0.8, 0.72], [0.25, 0.2, 0.22]], [[0.95, 0.7, 0.25], [1.2, 0.62, 0.3], [0.8, 0.9, 1.0], [0.21, 0.21, 0.24]], [[0.95, 0.35, 0.45], [1.2, 0.35, 0.5], [1.0, 0.86, 0.7], [0.26, 0.19, 0.18]], [[0.3, 0.9, 0.5], [0.35, 1.1, 0.6], [1.0, 0.95, 0.8], [0.2, 0.22, 0.2]]]) : [[0.22, 0.72, 0.62], [0.3, 0.62, 1.3], [1.0, 0.86, 0.68], [0.25, 0.215, 0.19]]
    this.hue = { gas: vec3(...gas), tail: vec3(...tail), dust: vec3(...dust), rock: vec3(...rock) }; this.spin = new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(0.28, spec.round ? d.in(0, 6) : 0.55, 0.2)))
  }
  async make() {
    const { painter, dice: d, journey, R } = this, N = phone ? 2048 : 4096, o = this.spec.seed % 53, lump = (c, r) => { const C = vec3(...c), Q = vec3(...r); return D => { const a = D.div(Q), b = C.negate().div(Q), A = dot(a, a), B = dot(a, b), k = B.mul(B).sub(A.mul(dot(b, b).sub(1))); return B.negate().add(sqrt(k.max(0))).div(A) } }
    // round holes where the ground fell in, and the places from which it steams
    const pits = Array.from({ length: phone ? 14 : 26 }, () => { const y = d.in(-0.85, 0.85), a = d() * PI * 2, q = Math.sqrt(1 - y * y); return [Math.cos(a) * q, y, Math.sin(a) * q, d.in(0.05, 0.2), d.in(0.45, 1)] }), one = lump([-0.55, 0.03, 0.02], [0.8, 0.64, 0.68]), two = lump([0.62, -0.05, 0.05], [0.66, 0.5, 0.54])
    this.tall = painter.target(N, N / 2, { two: true }); this.tall.texture.wrapS = T.RepeatWrapping
    await painter.paint(this.tall, () => {
      const D = wayOf(screenUV).toVar(), a = one(D), b = two(D), h = clamp(a.sub(b).div(0.22).add(0.5), 0, 1), r = mix(b, a, h).add(h.mul(h.oneMinus()).mul(0.05)).toVar(), P = D.mul(r).toVar(), wide = heap(P.mul(2.4).add(o), 4).sub(0.5).toVar(), rough = heap(P.mul(9).add(o + 7), 5).sub(0.5).toVar(), fine = heap(P.mul(44).add(o + 3), 4).sub(0.5)
      // layers, as in an onion: steps in the slopes; then the pits; then dust that has settled in the hollows, with rocks on it
      const w = P.y.mul(5.5).add(P.x.mul(1.7)).add(wide.mul(4.4)).add(rough.mul(0.9)), shelf = floor(w).add(smoothstep(0.56, 0.98, fract(w))).sub(w), soft = smoothstep(-0.14, 0.02, wide.add(rough.mul(0.35))).oneMinus().toVar(); r.addAssign(wide.mul(0.26)); r.addAssign(rough.mul(0.1).mul(soft.mul(0.75).oneMinus())); r.addAssign(shelf.mul(0.036).mul(soft.mul(0.8).oneMinus())); r.addAssign(fine.mul(0.022).mul(soft.mul(0.8).oneMinus()))
      for (const [x, y, z, q, deep] of pits) { const l = length(D.sub(vec3(x, y, z))).div(q).add(rough.mul(0.42)).add(fine.mul(0.16)); r.subAssign(smoothstep(0.78, 1.0, l).oneMinus().mul(q * 0.36 * deep)); r.addAssign(exp(l.sub(1.06).pow2().mul(-60)).mul(q * 0.05)) }
      const cell = P.mul(58), i = floor(cell), f = fract(cell).sub(0.5), k = h33(i.add(o)), stone = smoothstep(k.x.mul(0.34).add(0.06), 0, length(f.sub(k.yzx.sub(0.5).mul(0.4)))).mul(step(0.6, k.z)); r.addAssign(stone.mul(0.0075).mul(soft.mul(0.7).add(0.3))); const main = floor(r.mul(32).add(0.5)).div(32); return vec4(main, r.sub(main), 0, 1) // in two parts: one alone would make steps
    }, 1.8)
    // the light of the sun on it, with all shadows
    const L = V().copy(S).applyMatrix3(this.spin.clone().transpose()), to = vec3(L.x, L.y, L.z); this.lit = painter.target(N, N / 2, { half: false, sharp: phone ? 4 : 12 }); this.lit.texture.wrapS = T.RepeatWrapping
    await painter.paint(this.lit, () => {
      const e = vec2(1 / N, 2 / N), r = (u, l = 0) => { const h = texture(this.tall.texture, u).level(l); return h.r.add(h.g) }, u = screenUV, p = q => wayOf(q).mul(r(q)), P = p(u).toVar(), n = normalize(cross(p(u.add(vec2(0, e.y))).sub(p(u.sub(vec2(0, e.y)))), p(u.add(vec2(e.x, 0))).sub(p(u.sub(vec2(e.x, 0)))))).toVar(), r0 = length(P), out = n.mul(step(0, dot(n, P)).mul(2).sub(1)).toVar()
      const open = float(1).toVar(), steps = phone ? 26 : 44; let s = 0.0035; for (let i = 0; i < steps; i++) { const q = P.add(out.mul(0.0022)).add(to.mul(s)), l = length(q); open.assign(min(open, l.sub(r(mapOf(q.div(l)), Math.max(0, Math.log2(s * N / 26)))).div(s * 0.045 + 0.0012).add(0.5))); s *= phone ? 1.25 : 1.143 }
      const wide = [3, 5, 6.5].map(l => r(u, l).sub(r0).div(2 ** l * 6.28 / N * 0.6)).reduce((a, b) => a.add(b.clamp(-0.6, 1.1))), day = max(dot(out, to), 0), hollow = r(u, 6).sub(r0), ice = smoothstep(0.012, 0.045, hollow).mul(smoothstep(0.45, 0.75, heap(P.mul(13).add(o + 90), 4))); return vec4(sqrt(day.mul(clamp(open, 0, 1))), ice, clamp(float(0.85).sub(wide.mul(0.3)), 0.1, 1), heap(P.mul(21).add(o + 60), 5))
    }, 1.7)
    this.veil = painter.target(phone ? 256 : 512, phone ? 256 : 512, { half: false, repeat: true }); await painter.paint(this.veil, () => { const w = screenUV; return vec4(hills(w, 5, 6, 0.55, 3).mul(0.5).add(0.5), hills(w.mul(vec2(1, 1)), 13, 5, 0.6, 21).mul(0.5).add(0.5), abs(waves(w.mul(7).add(3), float(7))).mul(1.6), 1).clamp(0, 1) }, 1)
    // ---- the body
    const m = new T.NodeMaterial(), g = new T.SphereGeometry(1, phone ? 200 : 460, phone ? 100 : 230), M = this.turning = uniform(this.spin.clone()), w = uv(), at = varying(w), tall = texture(this.tall.texture, w).level(phone ? 2 : 2.4); m.side = T.DoubleSide; m.positionNode = M.mul(wayOf(w).mul(tall.r.add(tall.g))).mul(R).add(this.at)
    m.fragmentNode = Fn(() => {
      const d = positionWorld.sub(cameraPosition), far = length(d).toVar(), D = d.div(far).toVar(), q = texture(this.lit.texture, at).toVar(), fine = texture(this.veil.texture, at.mul(vec2(34, 17))), day = q.r.mul(q.r), stuff = mix(this.hue.rock.mul(q.a.mul(1.0).add(0.45)), vec3(0.72, 0.84, 0.95), q.g.mul(0.62)).mul(fine.g.mul(0.5).add(0.76))
      const c = stuff.mul(vec3(4.3, 3.95, 3.45).mul(day).add(this.hue.gas.mul(0.09).add(vec3(0.05, 0.055, 0.07)).mul(q.b)).add(this.hue.dust.mul(this.burst.mul(0.16)).mul(q.b))).add(this.haze(D, far).mul(0.4)); return ending(journey, c, far)
    })(); const body = this.body = new T.Mesh(g, m); body.name = 'comet'; body.frustumCulled = false; body.renderOrder = 2; body.layers.enable(6); body.layers.enable(LOOK); this.group.add(body)
    this.dome = dome(journey, D => { const c = this.heavens.sky(D, undefined, 0.75).toVar(); c.addAssign(this.tails(D)); c.addAssign(this.haze(D, float(1e5))); c.addAssign(sunAt(D, float(1), vec3(1, 0.95, 0.87))); return c }, 'sky of the comet'); this.group.add(this.dome); this.steam()
    const run = AWAY.clone(); this.pieces = [icy(journey, { count: phone ? 18 : 56, detail: phone ? 2 : 4, size: [0.7, 4.6], box: [340, 180, 340], clear: 27, run, time: this.time, seed: 26 }), icy(journey, { count: phone ? 200 : 900, detail: 1, size: [0.04, 0.45], box: [190, 110, 190], clear: 17.4, run, time: this.time, seed: 31 }), glitter(journey, { count: phone ? 900 : 5200, box: [230, 130, 230], run, time: this.flow, seed: 37, much: this.rain })]; this.group.add(...this.pieces)
  }
  // light of gas and dust around the body, up to the distance far
  haze(D, far) { const E = cameraPosition.sub(this.at), near = dot(E, D).negate(), b = sqrt(max(dot(E, E).sub(near.mul(near)), this.R * this.R * 0.16)), k = atan(near.div(b)).add(atan(far.sub(near).div(b))).max(0).div(b).mul(this.R * 0.3); return this.hue.gas.mul(0.34).add(this.hue.dust.mul(this.burst.mul(0.5).add(0.2))).mul(k.mul(k).mul(0.58).add(k.mul(0.075))) }
  // the tails lie in space, not on the sky: how near does the look come to the line of each, and where along it
  tails(D) {
    const one = (axis, w0, open, hue, much, lines, seed) => {
      const A = v3(axis), E = cameraPosition.sub(this.at), d = dot(D, A), e = dot(E, D), f = dot(E, A), q = d.mul(d).oneMinus().max(2e-3), t = d.mul(f).sub(e).div(q), s = f.add(d.mul(t)), h = dot(E, normalize(cross(D, A))), w = s.max(0).mul(open).add(w0), u = h.div(w), along = log(s.max(0).div(this.R).add(1)), k = texture(this.veil.texture, vec2(u.mul(lines).add(seed), along.mul(0.16).sub(this.time.mul(0.0032)))), k2 = texture(this.veil.texture, vec2(u.mul(lines * 2.7).add(seed + 0.4), along.mul(0.1).sub(this.time.mul(0.006))))
      return hue.mul(exp(u.mul(u).mul(-1.5))).mul(float(1).div(sqrt(q)).min(3.2)).mul(float(w0).div(w).pow(0.8)).mul(smoothstep(-0.1 * this.R, this.R * 0.7, s)).mul(smoothstep(-40, 60, t)).mul(k.r.mul(0.7).add(k2.g.mul(0.55)).mul(1.1).pow(2.2)).mul(much) }
    const side = V(AWAY.x, AWAY.y + 0.06, AWAY.z + 0.36).normalize(), all = one(AWAY, this.R * 0.62, 0.1, this.hue.tail, 0.62, 0.55, 0.1).add(one(side, this.R * 0.8, 0.36, this.hue.dust, 0.4, 0.8, 0.6).mul(this.burst.mul(0.5).add(1)))
    // the tower is inside the thin outer part of it: threads of light come out of the west, pass by on every side and run together in the east
    const A = v3(AWAY), X = v3(V(0, 1, 0).cross(AWAY).normalize()), Y = cross(A, X), c = dot(D, A), q = sqrt(c.mul(c).oneMinus().max(1e-3)), way = c.div(q), round = dot(D, Y).atan(dot(D, X)).div(PI * 2), t1 = texture(this.veil.texture, vec2(round.mul(3), way.mul(0.055).sub(this.time.mul(0.006)))).level(1), t2 = texture(this.veil.texture, vec2(round.mul(7).add(0.3), way.mul(0.03).sub(this.time.mul(0.011)))).level(1), t3 = texture(this.veil.texture, vec2(round.mul(1).add(0.7), way.mul(0.08).sub(this.time.mul(0.003)))).level(2)
    const thread = t1.g.mul(0.6).add(t2.r.mul(0.55)).pow(3).mul(smoothstep(0.3, 0.75, t3.r)).mul(smoothstep(-5, 0.5, way)).mul(q.mul(0.7).add(0.3)); return all.add(mix(this.hue.tail, this.hue.dust, t3.g.mul(0.9)).mul(thread).mul(this.burst.mul(0.7).add(1)).mul(0.62))
  }
  // ---- it steams: fans of dust from the side where it is day, bent away by the light. They always turn their flat side to the eye
  steam() {
    const { journey, dice: d, R, veil } = this, n = phone ? 7 : 13, L = V().copy(S), g = new T.InstancedBufferGeometry(), P = new T.PlaneGeometry(1, 1, 2, 30), a = [], b = []; g.setAttribute('position', P.attributes.position); g.setIndex(P.index)
    for (let i = 0; i < n; i++) { const v = V(d.in(-1, 1), d.in(-0.75, 0.75), d.in(-1, 1)).normalize().multiplyScalar(0.72).addScaledVector(L, 0.75).normalize(); a.push(v.x, v.y, v.z, d.in(0.34, 0.5)); b.push(i < 2 ? 1.5 : d.in(0.5, 1.25), d.in(0.09, 0.24), d() * 10, i < 3 ? 1 : 0) } g.setAttribute('jet', new T.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('how', new T.InstancedBufferAttribute(new Float32Array(b), 4)); g.instanceCount = n
    const m = glowing(new T.NodeMaterial()), j = attribute('jet', 'vec4'), q = attribute('how', 'vec4'), s = positionGeometry.y.add(0.5), x = positionGeometry.x.mul(2), A = v3(AWAY), long = q.x.mul(this.burst.mul(q.w).mul(0.9).add(1)).mul(R), O = this.at.add(j.xyz.mul(j.w.mul(R))), C = O.add(j.xyz.mul(s.mul(long))).add(A.mul(s.mul(s).mul(long).mul(0.85))), way = j.xyz.add(A.mul(s.mul(1.7))), side = normalize(cross(way, C.sub(cameraPosition)))
    m.positionNode = C.add(side.mul(x.mul(s.mul(q.y).add(0.018)).mul(long))); const at = varying(vec2(x.mul(s.mul(q.y).add(0.018)), s)), h = varying(q), t = this.time; m.fragmentNode = Fn(() => {
      const v = at.y, u = at.x.div(v.mul(h.y).add(0.018)), k = texture(veil.texture, vec2(u.mul(0.32).mul(v.mul(0.6).add(0.4)).add(h.z), v.mul(0.42).sub(t.mul(0.021)))), k2 = texture(veil.texture, vec2(u.mul(0.9).mul(v.mul(0.7).add(0.3)).add(h.z.mul(3)), v.mul(0.9).sub(t.mul(0.045)))), thick = exp(u.mul(u).mul(-3.4)).sub(0.034).max(0).mul(k.r.mul(0.8).add(k2.g.mul(0.6)).pow(2.4)).mul(smoothstep(0, 0.05, v)).mul(v.oneMinus().max(0).pow(1.7)).div(v.mul(3.2).add(0.42)), E = normalize(positionWorld.sub(cameraPosition)), towards = dot(E, sun).max(0).pow(3).mul(1.6).add(0.75)
      return vec4(mix(this.hue.dust, vec3(0.75, 0.9, 1.1), v.mul(0.6)).mul(2.6).mul(thick).mul(towards).mul(this.burst.mul(h.w).mul(1.5).add(1)).mul(journey.s.light.exposure).mul(0.6).min(0.9), 0)
    })(); const o = new T.Mesh(g, m); o.name = 'steam'; o.frustumCulled = false; o.renderOrder = 6; o.layers.enable(6); o.layers.enable(LOOK); this.group.add(o)
  }
  update(dt, t) {
    // it comes near, then the tower goes around it a little, so that one sees more of it
    const { far, R } = this, a = Math.atan2(this.face.z, this.face.x) - 0.16 * ease(t, 6, 300) + 0.05, l = lerp(far * 1.9, far, ease(t, -1, 9.2)) - R * 0.12 * ease(t, 10, 200), y = this.journey.s.tower.home * FH + R * 0.06; this.at.value.set(Math.cos(a) * l, y, Math.sin(a) * l); this.time.value += dt
    // every two minutes a cliff breaks; the glitter needs a while to come over
    const c = (Math.max(0, t) + 78) % 120, b = ease(c, 0, 1.6) * (1 - ease(c, 3, 34)), r = ease(c, 12, 22) * (1 - ease(c, 34, 62)); this.burst.value = t < 12 ? 0 : b; this.rain.value = 0.55 + 2.6 * (t < 12 ? 0 : r); this.flow.value += dt * (1.6 + 5 * (t < 12 ? 0 : r))
  }
  // over its sunny side with the fans of dust, then away from it and around the west of the tower, which comes past in front of it
  shot(t) {
    const { mid, size } = frame(this.journey, t), k = ease(t, 0.3, 9.3), C = this.at.value, { R } = this, arc = Math.sin(Math.PI * k), q = ease(t, 2.6, 8.8)
    return { at: V(lerp(C.x - R * 0.86, size * 0.62, k) - arc * size * 1.5, lerp(C.y + R * 0.42, mid + size * 0.16, k), lerp(C.z + R * 1.02, size * 1.92, k)), to: V(lerp(C.x + R * 0.1, C.x * 0.62, q), lerp(C.y + R * 0.02, mid + size * 0.1, q), lerp(C.z, C.z * 0.7, q)), fov: lerp(58, 60, k), roll: lerp(0.12, 0, k), long: 10.2 }
  }
  dispose() { for (const t of [this.tall, this.lit, this.veil]) t?.dispose(); this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose() }); this.group.removeFromParent() }
}
