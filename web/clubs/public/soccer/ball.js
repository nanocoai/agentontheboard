// SPDX-License-Identifier: Apache-2.0
// The ball: twenty white and twelve coloured pieces of leather, six for each team, with a thread of light in the seams. It rolls as it moves, is pressed flat when it hits, and draws a band of light behind it when it is fast.
import * as T from 'three/webgpu'
import { Fn, If, Loop, abs, attribute, cameraPosition, cameraProjectionMatrix, cos, cross, dot, exp, float, length, max, min, mix, normalLocal, normalize, positionGeometry, positionLocal, pow, sin, smoothstep, step, texture, transformNormal, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { own as each, uniform, uniformArray } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { MOVES, squash } from '../engine/light.js'
import { added } from './side.js'
import { light as hue, mural } from './teams.js'
import { heap, paint } from './easel.js'
export const SIZE = 0.17
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { abs: absolute, exp: ex, hypot, min: least, max: most, sqrt } = Math
// soft lumps for flames, dust and bands of light: four different ones in one picture
let lumps; export const noise = renderer => lumps ??= paint(renderer, 256, 256, at => vec4(heap(at, 5, 5, 0.55), heap(at.add(0.37), 9, 4, 0.6), heap(vec2(at.x, at.y.mul(0.999)).add(0.71), 3, 5, 0.6), heap(at.add(0.13), 17, 4, 0.6)), { type: T.UnsignedByteType })
const pieces = () => { const g = (1 + sqrt(5)) / 2, p = []; for (const a of [1, -1]) for (const b of [g, -g]) p.push(V(0, a, b), V(a, b, 0), V(b, 0, a)); p.forEach(v => v.normalize()); const h = [], edge = 1.0515; for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) if ([p[i].distanceTo(p[j]), p[j].distanceTo(p[k]), p[i].distanceTo(p[k])].every(d => absolute(d - edge) < 0.01)) h.push(p[i].clone().add(p[j]).add(p[k]).normalize()); const other = p.find(v => absolute(v.distanceTo(p[0]) - edge) < 0.01), t = p[0].clone().multiplyScalar(2).add(other).normalize(), H = h.find(c => c.distanceTo(p[0]) < 0.7 && c.distanceTo(other) < 0.7), w = t.dot(H) / t.dot(p[0]); return [...p.map((v, i) => new T.Vector4(v.x * w, v.y * w, v.z * w, p.indexOf(p.find(q => q.distanceTo(v.clone().negate()) < 0.01)) > i ? 1 : 2)), ...h.map(v => new T.Vector4(v.x, v.y, v.z, 0))] }
const A = V(), B = V(), C = V(), Q = new T.Quaternion(), Qa = new T.Quaternion(), M = new T.Matrix4(), M2 = new T.Matrix4(), UPY = V(0, 1, 0), ONE = V(1, 1, 1)
export class Balls {
  constructor(light) { this.light = light; this.at = Array.from({ length: 5 }, () => V()); this.time = uniform(0) }
  build(renderer) {
    const { light } = this, group = this.group = new T.Group(); group.name = 'balls'; const parts = uniformArray(pieces(), 'vec4'), hot = each(new T.Vector4()).onObjectUpdate(({ object }, self) => { if (object.hot) self.value.copy(object.hot) }), D0 = varying(positionLocal), m = this.leather = new T.NodeMaterial()
    light.mover(m, ({ N }) => {
      const d = normalize(D0), best = float(-9).toVar(), next = float(-9).toVar(), a = vec4(0).toVar(), b = vec4(0).toVar()
      Loop(32, ({ i }) => { const c = parts.element(i).toVar(), v = dot(d, c.xyz).toVar(); If(v.greaterThan(best), () => { next.assign(best); b.assign(a); best.assign(v); a.assign(c) }).ElseIf(v.greaterThan(next), () => { next.assign(v); b.assign(c) }) })
      const away = a.xyz.sub(b.xyz), edge = best.sub(next).div(length(away)).mul(SIZE), seam = smoothstep(0.0042, 0.0012, edge), soft = smoothstep(0.016, 0.001, edge), tilt = normalize(transformNormal(normalize(away))), core = length(d.sub(normalize(a.xyz))), sunny = step(0.5, a.w).mul(step(a.w, 1.5)), moony = step(1.5, a.w), five = sunny.add(moony), ring = smoothstep(0.02, 0.012, abs(core.sub(0.17))).mul(five)
      const paint = mix(mix(vec3(0.8, 0.79, 0.76), mural[0][1].mul(0.82), sunny), mural[1][1].mul(0.72), moony).toVar(); paint.assign(mix(paint, vec3(0.85, 0.83, 0.78), smoothstep(0.09, 0.082, core).mul(five))); paint.mulAssign(seam.mul(0.82).oneMinus())
      const light2 = mix(hue[0], hue[1], moony); return { albedo: paint, normal: normalize(N.sub(tilt.mul(soft.mul(0.5)))), rough: mix(float(0.36), float(0.7), seam), coat: seam.oneMinus().mul(0.55), coatRough: float(0.16), glow: hot.xyz.mul(hot.w).mul(seam.mul(1.6).add(0.12)).add(mix(light2, hot.xyz, hot.w.min(1)).mul(ring).mul(hot.w.mul(1.6).add(1.1))) }
    })
    const g = new T.SphereGeometry(SIZE, phone ? 28 : 44, phone ? 18 : 28); this.list = this.at.map((at, i) => { const o = new T.Mesh(g, m); Object.assign(o, { castShadow: true, matrixAutoUpdate: false, frustumCulled: false, name: 'ball' }); o.layers.enable(MOVES); o.hot = new T.Vector4(1, 0.8, 0.5, 0); o.visible = i === 0; group.add(o); return { o, at, was: V(), v: V(), turn: V(), q: new T.Quaternion(), flat: 0, flatV: 0, axis: V(0, 1, 0), heat: 0, hue: V(1, 0.9, 0.7), trail: [], seen: false } })
    group.add(this.bands(renderer)); return group
  }
  bands(renderer) {
    const n = this.n = phone ? 22 : 40, g = new T.BufferGeometry(), idx = []; this.pos = new T.BufferAttribute(new Float32Array(5 * n * 6), 3).setUsage(T.DynamicDrawUsage); this.how = new T.BufferAttribute(new Float32Array(5 * n * 8), 4).setUsage(T.DynamicDrawUsage); this.dye = new T.BufferAttribute(new Float32Array(5 * n * 6), 3).setUsage(T.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('how', this.how); g.setAttribute('dye', this.dye); for (let b = 0; b < 5; b++) for (let i = 0; i < n - 1; i++) { const o = (b * n + i) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) } g.setIndex(idx)
    const m = added(new T.NodeMaterial()), H = varying(attribute('how', 'vec4')), dye = varying(attribute('dye', 'vec3')); m.side = T.DoubleSide; m.forceSinglePass = true
    m.fragmentNode = Fn(() => { const x = H.x, u = H.y, N = texture(noise(renderer), vec2(H.w.mul(0.16).sub(this.time.mul(0.5)), x.mul(0.11).add(0.4))), torn = smoothstep(u.mul(0.9).sub(0.1), u.mul(0.9).add(0.42), N.x.mul(0.6).add(N.y.mul(0.5))), body = exp(x.mul(x).mul(-3.4)).sub(0.034).max(0), core = exp(x.mul(x).mul(-26)), c = dye.mul(body).mul(torn).add(mix(dye, vec3(1), 0.7).mul(core).mul(pow(u.oneMinus(), 4)).mul(1.4)).mul(pow(u.oneMinus(), 1.4)).mul(H.z); return vec4(squash(c.mul(this.light.exposure)), 0) })()
    const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 10; o.name = 'bands'; return o
  }
  // it hits something: pressed flat along n
  hit(i, n, v) { const b = this.list[i]; if (!b) return; b.axis.copy(n).normalize(); b.flatV -= least(9, v * 0.55) }
  kick(i, hue, spin = 1) { const b = this.list[i]; if (!b) return; b.hue.set(...hue); b.turn.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(9 + spin * 12) }
  update(dt, live, eye) {
    this.time.value += dt; const { game } = live
    this.list.forEach((b, i) => {
      const r = game.balls[i], p = live.at((live.men ?? 8) + i), shown = !!r.on; b.o.visible = shown || this.show; const jumped = !b.seen || hypot(p.x - b.at.x, p.y - b.at.y, p.z - b.at.z) > 3; b.was.copy(b.at); b.at.set(p.x, p.y, p.z); if (jumped) { b.was.copy(b.at); b.trail.length = 0 } b.seen = shown
      if (dt > 0) { A.copy(b.at).sub(b.was).divideScalar(dt); b.v.lerp(A, 1 - ex(-dt * 40)); const h = 17 - hypot(b.at.x, b.at.y); C.set(-b.at.x, -b.at.y, 0).normalize(); if (h < 0.24 && !r.net) { B.crossVectors(C, b.v).divideScalar(SIZE); b.turn.lerp(B, 1 - ex(-dt * 26)) } else b.turn.multiplyScalar(ex(-dt * 0.35)); const w = b.turn.length(); if (w > 1e-3) b.q.premultiply(Q.setFromAxisAngle(A.copy(b.turn).divideScalar(w), w * dt)) }
      b.flatV += (-900 * b.flat - 26 * b.flatV) * least(dt, 0.02); b.flat = most(-0.42, least(0.3, b.flat + b.flatV * least(dt, 0.02))); const speed = b.v.length(), k = 1 + b.flat, fast = speed > 9 && r.by < 0; if (absolute(b.flat) < 0.02 && fast) { b.axis.copy(b.v).divideScalar(speed); this.k = 1 + least(0.28, (speed - 9) * 0.011) } else this.k = k
      const s = this.k, side = 1 / sqrt(s), big = r.big ?? 1; Qa.setFromUnitVectors(UPY, b.axis); M.makeRotationFromQuaternion(Qa); M2.makeScale(side * big, s * big, side * big); M.multiply(M2); M2.makeRotationFromQuaternion(Qa.invert()); M.multiply(M2); M2.makeRotationFromQuaternion(b.q); M.multiply(M2); M.setPosition(b.at); b.o.matrix.copy(M); b.o.matrixWorldNeedsUpdate = true
      const heat = r.fire ? 1.7 : r.by < 0 ? least(1.25, most(0, (speed - 6.5) / 11)) : 0; b.heat += (heat - b.heat) * (1 - ex(-dt * 12)); if (r.fire || r.how === 'meteor') b.hue.set(1.5, 0.52, 0.1); b.o.hot.set(b.hue.x, b.hue.y, b.hue.z, b.heat * 1.4 + (b.charge ?? 0))
      const L = b.trail; for (const t of L) t.age += dt; if (dt > 0 && shown) L.unshift({ p: b.at.clone(), age: 0, s: b.heat, long: L.length ? L[0].long + L[0].p.distanceTo(b.at) : 0 }); while (L.length > this.n || L.length && L.at(-1).age > 0.62) L.pop()
      const end = L.length - 1, P = this.pos.array, H = this.how.array, D = this.dye.array; for (let j = 0; j < this.n; j++) { const o = (i * this.n + j) * 2; if (end < 2) { P.fill(0, o * 3, o * 3 + 6); H.fill(0, o * 4, o * 4 + 8); continue } const q = L[least(j, end)], n1 = L[least(j + 1, end)], n0 = L[most(least(j, end) - 1, 0)]; A.copy(n0.p).sub(n1.p); B.copy(eye).sub(q.p); C.crossVectors(A, B); const l = C.length() || 1, u = least(1, q.age / 0.62), w = (0.19 + 0.09 * least(1.7, q.s)) * (1 - u * 0.62) / l; for (const e of [-1, 1]) { const v = o + (e > 0 ? 1 : 0); P[v * 3] = q.p.x + C.x * w * e; P[v * 3 + 1] = q.p.y + C.y * w * e; P[v * 3 + 2] = q.p.z + C.z * w * e; H[v * 4] = e; H[v * 4 + 1] = u; H[v * 4 + 2] = j < end ? q.s : 0; H[v * 4 + 3] = q.long; D[v * 3] = b.hue.x; D[v * 3 + 1] = b.hue.y; D[v * 3 + 2] = b.hue.z } }
    }); this.pos.needsUpdate = this.how.needsUpdate = this.dye.needsUpdate = true
  }
}
// ---- the two flames of a jetpack: they hang under it, as long as it burns
export function jets(light, renderer, men) {
  const pos = [], uvs = [], idx = []; for (const s of [-1, 1]) for (let r = 0; r < 3; r++) { const b = pos.length / 3, a = r * Math.PI / 3; for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { pos.push(s, y, a); uvs.push(x, y) } idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); const time = uniform(0), heat = each(new T.Vector4()).onObjectUpdate(({ object }, self) => { self.value.copy(object.heat ?? self.value) }), m = added(new T.NodeMaterial()); m.side = T.DoubleSide
  const P = positionGeometry, at = varying(uv()), wide = float(0.075).mul(heat.x.mul(0.5).add(0.5)), long = heat.x.mul(0.62).add(heat.x.mul(sin(time.mul(61).add(P.x.mul(2)).add(heat.y))).mul(0.06)); m.positionNode = vec3(P.x.mul(0.105).add(cos(P.z).mul(uv().x).mul(wide)), P.y.mul(long).negate(), sin(P.z).mul(uv().x).mul(wide)); const H = varying(heat)
  m.fragmentNode = Fn(() => { const N = texture(noise(renderer), vec2(at.x.mul(0.16).add(H.y), at.y.mul(0.34).sub(time.mul(1.9)))), x = at.x, u = at.y, w = u.mul(0.55).oneMinus(), d = exp(x.mul(x).div(w.mul(w)).mul(-4.5)), body = smoothstep(0.1, 0.75, d.mul(1.35).add(N.y.sub(0.5).mul(0.9)).sub(u.mul(0.75))), core = exp(x.mul(x).mul(-34)).mul(smoothstep(0.55, 0, u)), hue = mix(vec3(0.35, 0.75, 1.6), vec3(1.5, 0.5, 0.14), smoothstep(0.08, 0.5, u)); return vec4(squash(hue.mul(body).mul(1.2).add(vec3(1.6, 1.5, 1.4).mul(core)).mul(H.x).mul(smoothstep(1, 0.6, u)).mul(light.exposure)), 0) })()
  const all = men.map((man, i) => { const o = new T.Mesh(g, m); o.heat = new T.Vector4(0, i * 0.37, 0, 0); o.position.set(0, -0.03, -0.18); o.frustumCulled = false; o.renderOrder = 9; o.name = 'jet'; man.b.bone.body.add(o); return o })
  return { all, update(dt, show = false) { time.value += dt; men.forEach((man, i) => { all[i].heat.x = show ? 1 : man.flame; all[i].visible = show || man.flame > 0.02 }) } }
}
