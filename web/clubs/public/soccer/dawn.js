// SPDX-License-Identifier: Apache-2.0
// The light of the early day: dew that glitters in the grass before the eye, mist that lies over the pitch in thin veils, and the rays of
// a low sun that come in over the gallery. k: how much of the morning there is, 0 to 1; time: seconds.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, dot, exp, float, floor, fract, instanceIndex, length, max, mix, mod, normalize, positionGeometry, positionWorld, pow, sin, smoothstep, sqrt, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { squash } from '../engine/light.js'
import { phone } from '../engine/load.js'
import { noise } from './ball.js'
import { HALF, RIM, RING, place } from './build.js'
import { ROUND } from './pitch.js'
import { added } from './side.js'
import { lucky } from './swarm.js'
import { ringAt } from './world.js'
const { PI, cos: co, sin: si } = Math, TAU = PI * 2, GOLD = [1.3, 0.9, 0.5]
const named = (g, m, name, order) => { const o = new T.Mesh(g, m); Object.assign(o, { name, renderOrder: order, frustumCulled: false, matrixAutoUpdate: false }); return o }
// ---- dew. A carpet of drops that goes along with the eye, like the blades (blades.js): where each of them hangs comes from the number of
// its cell. A drop throws the sun to one side only, so another one lights up with every small move of the head
export function dew({ light, station, blades: { mid } }, k, time) {
  const cells = phone ? 480 : 760, many = phone ? 46 : 96, gap = ROUND / cells, reach = many * gap / 2, quad = new T.PlaneGeometry(2, 2), g = new T.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.instanceCount = many * many
  const i = float(instanceIndex), c = vec2(mod(i, many), floor(i.div(many))).sub(many / 2).add(floor(mid.xy.div(gap))), id = vec2(mod(c.x.add(cells), cells), c.y), dice = n => fract(sin(dot(id, vec2(12.9898, 78.233)).add(n * 37.7)).mul(43758.5453)), [h1, h2, h3, h4, h5] = [0, 1, 2, 3, 4].map(dice)
  const at = c.add(vec2(h1, h2)).mul(gap), a = at.x.div(RING), r = float(RING - 0.016).sub(h3.mul(0.032)), P = vec3(sin(a).mul(r), cos(a).mul(r).negate(), at.y), away = cameraPosition.sub(P), far = length(away), E = away.div(far)
  const phase = dot(E, vec3(h1, h4, h5).sub(0.5).mul(170)).add(h3.mul(40)).add(sin(time.mul(0.8).add(h4.mul(30))).mul(0.6)), on = pow(cos(phase).mul(0.5).add(0.5), 12), against = smoothstep(-0.4, 0.75, dot(E, light.to).negate()), here = smoothstep(reach, reach * 0.5, length(at.sub(mid.xy))).mul(mid.z).mul(step(abs(at.y), HALF - 0.05)).mul(smoothstep(0.6, 1.4, far))
  const much = on.mul(against.mul(0.8).add(0.2)).mul(station.rim(P).mul(0.94).add(0.06)).mul(here).mul(k), big = h5.mul(h5).mul(0.034).add(0.01).mul(on.mul(0.6).add(0.4)), size = max(big, far.mul(0.0019)), p = positionGeometry.xy, eye = cameraViewMatrix.mul(vec4(P, 1)), D = varying(mix(vec3(1.7, 1.4, 0.95), cos(phase.mul(0.7).add(vec3(0, 2.1, 4.2))).mul(0.9).add(1), 0.4).mul(much).mul(big.div(size).pow(1.4)).mul(2.6)), xy = varying(p)
  const m = added(new T.NodeMaterial()); m.vertexNode = cameraProjectionMatrix.mul(eye.add(vec4(p.mul(size).mul(step(0.012, much)), size.mul(0.5), 0)))
  m.fragmentNode = Fn(() => { const r2 = dot(xy, xy), x = abs(xy), ray = exp(x.x.mul(-5).sub(x.y.mul(x.y).mul(190))).add(exp(x.y.mul(-5).sub(x.x.mul(x.x).mul(190)))).mul(0.55), core = exp(r2.mul(-34)).mul(1.5).add(exp(r2.mul(-7)).mul(0.16)); return vec4(squash(D.mul(ray.add(core)).mul(smoothstep(1, 0.6, r2)).mul(light.exposure)), 0) })()
  return named(g, m, 'dew', 10)
}
// ---- mist: a few veils, one over the other, so thin that nobody sees where a body goes through one of them. Against the sun it shines
export function mist({ light, station, picture: { renderer } }, k, time) {
  const veils = phone ? [0.12, 0.34] : [0.07, 0.17, 0.3, 0.46], round = phone ? 72 : 120, wide = 6, pos = [], more = [], idx = []; veils.forEach((h, v) => { const b = pos.length / 3; for (let i = 0; i <= round; i++) for (let j = 0; j <= wide; j++) { pos.push(...place(i / round * TAU, h, (j / wide * 2 - 1) * 10.95)); more.push(i / round, v / veils.length + 0.13) } for (let i = 0; i < round; i++) for (let j = 0; j < wide; j++) { const p = b + i * (wide + 1) + j, q = p + wide + 1; idx.push(p, q, p + 1, p + 1, q, q + 1) } })
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('more', new T.Float32BufferAttribute(more, 2)); g.setIndex(idx)
  const m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
  const M = varying(attribute('more', 'vec2')), up = varying(ringAt(positionWorld).up), E = varying(light.air(positionWorld, ringAt(positionWorld).up)), sunny = varying(station.rim(positionWorld))
  m.fragmentNode = Fn(() => {
    const P = positionWorld, away = cameraPosition.sub(P), far = length(away), V = away.div(far), flat = abs(dot(V, up)).max(0.05), w = P.z, t = time, o = M.y.mul(7.3), n1 = texture(noise(renderer), vec2(M.x.mul(9).add(t.mul(0.004)).add(o), w.mul(0.055).add(t.mul(0.003)))).level(0).x, n2 = texture(noise(renderer), vec2(M.x.mul(25).sub(t.mul(0.009)), w.mul(0.15).add(o))).level(0).y
    const lump = smoothstep(0.32, 0.78, n1.mul(0.72).add(n2.mul(0.34))), thick = lump.mul(0.85).add(0.15).mul(M.y.oneMinus()).mul(phone ? 0.16 : 0.085), cover = exp(thick.div(flat).negate()).oneMinus().min(0.42).mul(smoothstep(1.1, 4.2, far)).mul(smoothstep(10.95, 9.4, abs(w))).mul(k), to = max(dot(V, light.to).negate(), 0), shine = pow(to, 3).mul(2.1).add(0.5)
    return vec4(squash(E.mul(0.62).add(vec3(...GOLD).mul(sunny).mul(shine).mul(0.85)).mul(light.exposure)).mul(cover), cover)
  })(); return named(g, m, 'mist', 7)
}
// ---- the rays: soft bars of light, all of them the way of the sun, each through its own gap over the flowers of the gallery. For every pixel
// it is worked out how near the eye's way passes to the middle of a bar (as in beams.js). They stand still on the ring; the sun wanders
export function rays({ light, station, picture: { renderer } }, k, time) {
  const many = phone ? 22 : 40, LONG = 17.5, tube = new T.CylinderGeometry(1, 1, 1, phone ? 8 : 12, 1), g = new T.InstancedBufferGeometry(), r = lucky(29), foot = [], luck = []; g.setAttribute('position', tube.attributes.position); g.setIndex(tube.index)
  for (let i = 0; i < many; i++) { const a = (i + r() * 0.9) / many * TAU, l = RING - RIM[2] - 0.15 - r() ** 1.4 * 3.1; foot.push(si(a) * l, -co(a) * l, 19, 0.15 + r() ** 1.7 * 0.52); luck.push(si(a), -co(a), r(), 0.45 + r() * 0.55) } g.setAttribute('foot', new T.InstancedBufferAttribute(new Float32Array(foot), 4)); g.setAttribute('luck', new T.InstancedBufferAttribute(new Float32Array(luck), 4)); g.instanceCount = many
  const m = added(new T.NodeMaterial()), F = attribute('foot', 'vec4'), K = attribute('luck', 'vec4'), A = light.to.negate(), p = positionGeometry, X = normalize(A.cross(vec3(0.31, 0.93, 0.2))), Z = X.cross(A), on = smoothstep(0.1, 0.72, dot(K.xy, station.gold)).mul(K.w).mul(k), wide = F.w.mul(1.75).mul(step(0.01, on)); m.positionNode = F.xyz.add(A.mul(p.y.add(0.5).mul(LONG))).add(X.mul(p.x).add(Z.mul(p.z)).mul(wide))
  const w0 = cameraPosition.sub(F.xyz), out = smoothstep(0.7, 2.6, length(w0.sub(A.mul(dot(A, w0).clamp(0, LONG)))).div(F.w)), f = varying(F), s0 = varying(vec2(K.z, on.mul(out)))
  m.fragmentNode = Fn(() => {
    const v = normalize(positionWorld.sub(cameraPosition)), w = cameraPosition.sub(f.xyz), b = dot(v, A), d = dot(v, w), e = dot(A, w), q = float(1).sub(b.mul(b)).max(0.004), u = e.sub(b.mul(d)).div(q).clamp(0, LONG), s = b.mul(e).sub(d).div(q).max(0), W = w.add(v.mul(s)), off = length(W.sub(A.mul(u))).div(f.w), Q = W.add(f.xyz), low = float(RING).sub(length(Q.xy)).sub(abs(Q.z).sub(11.2).max(0).mul(0.72)), free = smoothstep(-1.2, 1.4, low)
    const dust = texture(noise(renderer), vec2(u.mul(0.05).add(s0.x.mul(7)), time.mul(0.011).add(s0.x.mul(3)))).x.mul(texture(noise(renderer), vec2(off.mul(0.07).add(s0.x), u.mul(0.11).sub(time.mul(0.02)))).y).mul(3).add(0.12), body = exp(off.mul(off).mul(-2.4)).sub(0.012).max(0), c = vec3(...GOLD).mul(body).mul(dust).mul(smoothstep(0, 2.5, u)).mul(pow(max(b.negate(), 0), 2).mul(1.3).add(0.35)).mul(f.w).div(sqrt(q.add(0.05))).mul(free).mul(s0.y).mul(1.5)
    return vec4(squash(c.mul(light.exposure)), 0)
  })(); return named(g, m, 'rays', 9)
}
// ---- the sun itself, in air that is a little damp: a glow far beyond its edge, with fine needles in it. It lies over everything, as it does
// in an eye, and is gone where the gallery hides the sun
export function glare({ light, station }, k) {
  const quad = new T.PlaneGeometry(2, 2), p = positionGeometry.xy, m = added(new T.NodeMaterial()), at = varying(p), much = varying(station.rim(cameraPosition).mul(k)), C = cameraViewMatrix.mul(vec4(cameraPosition.add(light.to.mul(40)), 1)); m.depthTest = false; m.vertexNode = cameraProjectionMatrix.mul(C.add(vec4(p.mul(46), 0, 0)))
  m.fragmentNode = Fn(() => { const r = length(at), a = at.y.atan(at.x), needle = pow(abs(sin(a.mul(7).add(sin(a.mul(3)).mul(1.7)))), 5).mul(0.5).add(pow(abs(sin(a.mul(11).add(1))), 9).mul(0.4)), c = exp(r.mul(-4.2)).mul(0.27).add(exp(r.mul(-11)).mul(needle.mul(0.7).add(0.5))).add(exp(r.mul(-34)).mul(1.6)); return vec4(squash(vec3(1.35, 0.86, 0.42).mul(c).mul(smoothstep(1, 0.5, r)).mul(much).mul(light.exposure)), 0) })()
  return named(quad, m, 'glare', 13)
}
