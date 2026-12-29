// SPDX-License-Identifier: Apache-2.0
// What stays. Every kind of Cup Night leaves something in the stadium for ever: a ring of flags, waterfalls, strings of lanterns, a
// hedge of blossoms, a rainbow round the axis, a second small sun. A new club has none of it; after six nights the ring is another one.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, dot, exp, float, fract, length, mix, normalize, positionGeometry, positionWorld, pow, sin, smoothstep, step, varying, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { RIBS, TIP, place, ribAt } from './build.js'
import { star } from './gold.js'
import { flowerShape, lanternShape, paperLight, petal, petalLook } from './nights.js'
import { added } from './side.js'
import { lit, lucky } from './swarm.js'
import { solid } from './wild.js'
const { PI, floor, min } = Math, TAU = PI * 2, few = (n, p) => phone ? p : n
// The eye of the club's match stands right under the edge of the roof, where strings hang and water falls: what is that near to it is not
// there, or one would look through it at the ball. 0 near the eye, 1 further away
const away = (P, near, far) => smoothstep(near, far, length(cameraPosition.sub(P)))
// what it is called when it comes
export const NAMES = ['a ring of flags', 'waterfalls', 'lanterns over the stands', 'a hedge of blossoms', 'a rainbow round the axis', 'a small sun of our own']
// ---- strings from rib to rib. rows: [height, across, how deep they hang]. f: gets the point and how far along it is, 0 to 1
function spans(rows, f) { for (const s of [1, -1]) for (const [h, w, sag] of rows) for (let i = 0; i < RIBS; i++) { const a0 = ribAt(i), a1 = a0 + TAU / RIBS; f(t => [a0 + (a1 - a0) * t, h - sag * 4 * t * (1 - t), s * w], i, s) } }
function rope(rows, r = 0.012) {
  const pos = [], nrm = [], idx = [], n = few(10, 6); spans(rows, at => { const b = pos.length / 3; for (let i = 0; i <= n; i++) { const [a, h, w] = at(i / n); for (let k = 0; k < 3; k++) { const q = k / 3 * TAU, y = Math.cos(q), z = Math.sin(q); pos.push(...place(a, h + y * r, w + z * r)); nrm.push(-Math.sin(a) * y, Math.cos(a) * y, z) } } for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const p = b + i * 3 + k, q = b + i * 3 + (k + 1) % 3; idx.push(p, p + 3, q, q, p + 3, q + 3) } })
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setIndex(idx); return g
}
// many of one thing, each at (angle, height, across, luck); dye: its colour and how large
function many(geometry, list, material, name) { const g = new T.InstancedBufferGeometry(), n = list.length; g.index = geometry.index; for (const [k, a] of Object.entries(geometry.attributes)) g.setAttribute(k, a); g.setAttribute('seat', new T.InstancedBufferAttribute(new Float32Array(list.flatMap(o => o.seat)), 4)); g.setAttribute('dye', new T.InstancedBufferAttribute(new Float32Array(list.flatMap(o => o.dye)), 4)); g.instanceCount = n; const m = new T.Mesh(g, material); m.name = name; m.frustumCulled = false; m.matrixAutoUpdate = false; return m }
const frame = () => { const S = attribute('seat', 'vec4'), D = attribute('dye', 'vec4'), U = vec3(sin(S.x).negate(), cos(S.x), 0), L = vec3(cos(S.x), sin(S.x), 0), Z = vec3(0, 0, 1), r = float(17).sub(S.y); return { S, D, U, L, Z, side: S.z.sign(), P: vec3(sin(S.x).mul(r), cos(S.x).mul(r).negate(), S.z) } }
export class Keeps {
  constructor(stage) { this.stage = stage; this.group = new T.Group(); this.group.name = 'keeps'; this.time = uniform(0); this.grown = Array.from({ length: 6 }, () => uniform(0)); this.to = Array(6).fill(0); this.made = [] }
  // so many nights there were. at once: the page opens and everything hangs there already
  sync(nights, now = true) { for (let i = 0; i < 6; i++) { const n = floor((nights + 5 - i) / 6); this.to[i] = min(1, n); if (n && !this.made[i]) { const l = this.made[i] = [this[MAKE[i]](this.grown[i])].flat(); this.group.add(...l) } if (now) this.grown[i].value = this.to[i] } }
  // the last night has just left something: it grows before everybody's eyes
  show(kind) { this.to[kind] = 1; this.grown[kind].value = 0; if (!this.made[kind]) { const l = this.made[kind] = [this[MAKE[kind]](this.grown[kind])].flat(); this.group.add(...l) } }
  update(dt) { this.time.value += dt; for (let i = 0; i < 6; i++) { const g = this.grown[i]; if (g.value !== this.to[i]) g.value = min(this.to[i], g.value + dt / 2.2); for (const m of this.made[i] ?? []) m.visible = g.value > 0.002 } if (this.suns?.visible) { this.suns.rotation.z += dt * 0.05; this.suns.scale.setScalar(this.grown[5].value) } }
  // ---- flags on two strings all the way round
  flags(k) {
    const { stage, time } = this, rows = [[8.5, 17.9, 1.15], [7.0, 18.75, 0.75]], r = lucky(5), list = [], n = few(11, 7), hues = stage.teams.all.flatMap(t => [t.scarf?.[0] ?? t.paper[0], t.paper[1]]).concat([[0.95, 0.9, 0.8]]); let c = 0
    spans(rows, at => { for (let i = 0; i < n; i++) { const [a, h, w] = at((i + 0.5) / n), q = hues[c++ % hues.length]; list.push({ seat: [a, h, w, r()], dye: [...q, 0.9 + r() * 0.25] }) } })
    const g = new T.PlaneGeometry(1, 1, 1, 4), p = positionGeometry, v = float(0.5).sub(p.y), { S, D, U, L, Z, side, P } = frame(), t = time.add(S.x.mul(7)), wind = sin(t.mul(1.7).add(S.w.mul(9))).mul(0.3).add(0.22), bend = wind.add(sin(t.mul(3.7).add(v.mul(-3)).add(S.w.mul(30))).mul(v).mul(0.42)), down = U.mul(cos(bend).negate()).sub(Z.mul(side).mul(sin(bend))), size = D.w.mul(k), wide = v.oneMinus().mul(0.2), shape = L.mul(p.x.mul(2).mul(wide)).add(down.mul(v.mul(0.56))).mul(size), N = Z.mul(side).mul(cos(bend).negate()).add(U.mul(sin(bend))), C = varying(D.xyz), y = varying(v)
    const m = lit(stage, P.add(shape), N, ({ light, E, N }) => Fn(() => { const V = normalize(cameraPosition.sub(positionWorld)), thin = float(1).sub(smoothstep(0.05, 0.12, y).oneMinus().mul(0.35)); return light.finish(C.mul(thin).mul(E.mul(1.15).add(light.sun.mul(float(light.stillShade)).mul(abs(dot(N, light.to)).mul(0.75).add(0.1)))).add(C.mul(0.05)).add(C.mul(pow(abs(dot(N, V)).oneMinus(), 3)).mul(0.2))) })(), { side: T.DoubleSide }), l = many(g, list, m, 'flags of the night'); return [l, this.string(rows, k)]
  }
  string(rows, k) { const { light } = this.stage, m = new T.NodeMaterial(), P = positionGeometry, N = varying(attribute('normal', 'vec3')), E = varying(light.air(P, attribute('normal', 'vec3'))); m.fragmentNode = Fn(() => { k.mul(length(cameraPosition.sub(positionWorld)).sub(2)).sub(0.02).lessThan(0).discard(); return light.finish(vec3(0.5, 0.42, 0.32).mul(E).add(N.x.mul(0))) })(); const o = new T.Mesh(rope(rows), m); o.name = 'strings'; o.frustumCulled = false; return o }
  // ---- lanterns on strings in front of the roof
  lanterns(k) {
    const { stage, time } = this, rows = [[TIP[1] - 0.1, TIP[0] + 0.15, 2.3]], r = lucky(9), list = [], n = few(5, 4), hues = [[1.5, 0.5, 0.14], [1.55, 0.68, 0.2], [1.5, 0.9, 0.42], ...stage.teams.all.map(t => t.dye)]; spans(rows, at => { for (let i = 0; i < n; i++) { const [a, h, w] = at((i + 0.5) / n); list.push({ seat: [a, h, w, r()], dye: [...hues[floor(r() * hues.length)], 0.72 + r() * 0.5] }) } })
    const g = lanternShape(few(12, 8), few(16, 10)), p = positionGeometry, { S, D, U, L, Z, P } = frame(), t = time.mul(1.1).add(S.w.mul(40)), x = sin(t).mul(0.13), z = sin(t.mul(0.83).add(1.3)).mul(0.15), down = normalize(U.negate().add(L.mul(x)).add(Z.mul(z))), up = down.negate(), F = normalize(Z.sub(up.mul(up.z))), X = up.cross(F), put = v => X.mul(v.x).add(up.mul(v.y)).add(F.mul(v.z)), size = D.w.mul(k).mul(away(P, 1.6, 3.4)), m = new T.NodeMaterial(); m.positionNode = P.add(down.mul(size.mul(0.52).add(0.06))).add(put(p).mul(size)); m.fragmentNode = paperLight({ light: stage.light, time, C: varying(D.xyz), y: varying(p.y), mouth: varying(length(p.xz)), seed: varying(S.w), N: varying(put(attribute('normal', 'vec3'))) }); return [many(g, list, m, 'lanterns over the stands'), this.string(rows, k)]
  }
  // ---- blossoms on the boards, all round the pitch
  blossoms(k) {
    const { stage, time } = this, r = lucky(13), list = [], each = few(0.52, 1.1), n = floor(TAU * 16.2 / each), hues = [[1, 0.24, 0.46], [1, 0.5, 0.62], [0.98, 0.9, 0.95], [1, 0.42, 0.16], [0.62, 0.3, 1], ...stage.teams.all.map(t => t.paper[1])]; for (const s of [1, -1]) for (let i = 0; i < n; i++) { const a = (i + r() * 0.8) / n * TAU, h = 0.83 + r() * 0.1; list.push({ seat: [a, h, s * (11.16 + r() * 0.14), r()], dye: [...hues[floor(r() * hues.length)], 0.3 + r() * 0.26] }, { seat: [a + (r() - 0.5) * 0.02, h - 0.05, s * (11.2 + r() * 0.1), r()], dye: [0.12, 0.34 + r() * 0.12, 0.06, 0.44 + r() * 0.22] }) }
    const { S, D, U, L, Z, side, P } = frame(), green = step(D.x, 0.13), sway = sin(time.mul(1.3).add(S.x.mul(5)).add(S.w.mul(20))).mul(0.07), o = petal(mix(sin(time.mul(0.23).add(S.w.mul(50))).mul(0.09).add(0.84), float(1), green)), tilt = fract(S.w.mul(37)).sub(0.5), up = normalize(U.mul(0.62).sub(Z.mul(side).mul(0.7)).add(L.mul(tilt.mul(1.1).add(sway)))), F = normalize(L.sub(up.mul(dot(L, up)))), X = up.cross(F), put = v => X.mul(v.x).add(up.mul(v.y)).add(F.mul(v.z)), size = D.w.mul(k), C = varying(D.xyz), l = varying(o.l), mid = varying(o.M.y), inner = varying(o.M.z.mul(green.oneMinus()))
    return many(flowerShape(few(4, 3)), list, lit(stage, P.add(put(o.v).mul(size)), put(o.n), ({ light, E, N }) => Fn(() => petalLook({ light, E, C, l, mid, inner, N }))(), { side: T.DoubleSide }), 'blossoms')
  }
  // ---- water that falls from the edge of the roof in the gaps between the stands
  water(k) {
    const { stage, time } = this, { light } = stage, pos = [], uv = [], idx = [], U = few(10, 6), H = few(18, 12), half = 0.112; for (const s of [1, -1]) for (const c of [PI / 2, PI * 1.5]) { const b = pos.length / 3; for (let j = 0; j <= H; j++) { const v = j / H, h = 9.05 * (1 - v * v), w = 15.55 - v * 0.9; for (let i = 0; i <= U; i++) { const u = i / U * 2 - 1; pos.push(...place(c + u * half * (0.93 + 0.12 * v) * 17 / (17 - h * 0.45) * 0.82, h, s * w)); uv.push(u, v) } } for (let j = 0; j < H; j++) for (let i = 0; i < U; i++) { const p = b + j * (U + 1) + i; idx.push(p, p + 1, p + U + 1, p + 1, p + U + 2, p + U + 1) } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const m = added(new T.NodeMaterial()), at = varying(attribute('uv', 'vec2')), E = varying(light.air(positionGeometry, vec3(0, 0, 1))); m.side = T.DoubleSide
    m.fragmentNode = Fn(() => { const u = at.x, v = at.y, t = time, fall = v.sqrt(), wave = (n, s, q) => sin(u.mul(n).add(sin(u.mul(n * 0.37).add(q)).mul(2.4)).add(q)).mul(0.5).add(0.5).mul(sin(fall.mul(9 + n * 0.2).sub(t.mul(s)).add(sin(u.mul(n * 0.6).add(q * 2)).mul(3))).mul(0.5).add(0.5)), lines = wave(23, 7.2, 0.4).mul(0.55).add(wave(41, 8.6, 2.1).mul(0.4)).add(wave(67, 9.8, 4.2).mul(0.32)), edge = smoothstep(1, 0.82, abs(u).add(sin(fall.mul(17).sub(t.mul(6))).mul(0.03))), foam = smoothstep(0.8, 1, v).mul(sin(u.mul(31).add(t.mul(4))).mul(sin(u.mul(17).sub(t.mul(5.3)))).mul(0.25).add(0.8)), lip = smoothstep(0.05, 0, v), on = edge.mul(smoothstep(0, 0.02, v).mul(0.6).add(0.4)).mul(step(v, k.mul(1.02))).mul(away(positionWorld, 1.8, 4.5)); return vec4(squash(mix(vec3(0.55, 0.85, 1.05), vec3(1), lines).mul(E.mul(0.9).add(0.16)).mul(lines.mul(lines).mul(1.1).add(0.1).add(foam.mul(1.3)).add(lip.mul(0.6))).mul(on).mul(light.exposure)), 0) })()
    const o = new T.Mesh(g, m); o.name = 'waterfalls'; o.frustumCulled = false; o.renderOrder = 6; return [o, this.mist(k)]
  }
  // what stands in the air over the foot of the water
  mist(k) {
    const { stage, time } = this, r = lucky(17), list = []; for (const s of [1, -1]) for (const c of [PI / 2, PI * 1.5]) for (let i = 0; i < few(16, 7); i++) list.push({ seat: [c + (r() - 0.5) * 0.24, 0.1, s * (14.6 + r() * 0.9), r()], dye: [0.62, 0.85, 1, 0.7 + r() * 0.9] }); const { S, D, U, P } = frame(), life = fract(time.mul(0.23).add(S.w)), size = D.w.mul(life.mul(1.2).add(0.4)), c = cameraViewMatrix.mul(vec4(P.add(U.mul(life.mul(1.9))), 1)), p = positionGeometry, at = varying(p.xy), a = varying(sin(life.mul(PI)).mul(k)), m = added(new T.NodeMaterial()); m.vertexNode = cameraProjectionMatrix.mul(vec4(c.xy.add(p.xy.mul(size)), c.z, 1)); m.fragmentNode = Fn(() => vec4(squash(vec3(0.6, 0.85, 1.05).mul(exp(dot(at, at).mul(-3)).sub(0.05).max(0)).mul(a).mul(0.17).mul(stage.light.exposure)), 0))(); const o = many(new T.PlaneGeometry(2, 2), list, m, 'mist'); o.renderOrder = 7; return o
  }
  // ---- a rainbow that goes all the way round the axis, outside of both open sides
  rainbow(k) {
    const { stage, time } = this, g = new T.RingGeometry(6.0, 9.2, few(120, 64), 1), m = added(new T.NodeMaterial()), P = varying(positionGeometry.xy); m.side = T.DoubleSide
    m.fragmentNode = Fn(() => { const r = length(P).sub(6).div(3.2), a = P.y.atan(P.x), u = r.sub(0.12).div(0.76), hue = u.oneMinus(), red = smoothstep(0.44, 0.14, hue).add(smoothstep(0.82, 1, hue).mul(0.42)), green = smoothstep(0.08, 0.34, hue).mul(smoothstep(0.72, 0.5, hue)).mul(0.86), blue = smoothstep(0.48, 0.68, hue), on = smoothstep(0, 0.16, u).mul(smoothstep(1, 0.84, u)), shine = sin(a.mul(3).add(time.mul(0.21))).mul(0.22).add(0.85).mul(sin(a.mul(7).sub(time.mul(0.13))).mul(0.12).add(0.95)), grow = smoothstep(0, 0.02, k.mul(PI * 1.02).sub(abs(P.x.atan(P.y.negate())))); return vec4(squash(vec3(red, green, blue).mul(on).mul(shine).mul(grow).mul(0.62).mul(stage.light.exposure)), 0) })()
    return [1, -1].map(s => { const o = new T.Mesh(g, m); o.position.z = s * 27; o.name = 'rainbow'; o.frustumCulled = false; o.renderOrder = 2; o.updateMatrix(); o.matrixAutoUpdate = false; return o })
  }
  // ---- a small sun with a ring, that belongs to this club alone, before both open sides
  sun() {
    const { stage } = this, all = this.suns = new T.Group(), m = added(new T.NodeMaterial()), p = positionGeometry, at = varying(p.xy), g = star(), core = solid([[new T.SphereGeometry(0.37, few(40, 20), few(28, 14)), '#ffcf70', { glow: 3.2 }]]); m.vertexNode = Fn(() => { const c = cameraViewMatrix.mul(vec4(attribute('mid', 'vec3'), 1)); return cameraProjectionMatrix.mul(vec4(c.xy.add(p.xy.mul(9).mul(this.grown[5])), c.z.add(1.6), 1)) })(); m.fragmentNode = Fn(() => { const r = length(at), a = at.y.atan(at.x), rays = pow(abs(cos(a.mul(4).add(this.time.mul(0.1)))), 18).add(pow(abs(cos(a.mul(3).sub(this.time.mul(0.07)))), 24).mul(0.7)); return vec4(squash(vec3(1.5, 0.95, 0.4).mul(exp(r.mul(-7)).mul(0.9).add(exp(r.mul(-3.6)).mul(rays).mul(0.22))).mul(smoothstep(1, 0.5, r)).mul(stage.light.exposure)), 0) })()
    const q = new T.InstancedBufferGeometry(), plane = new T.PlaneGeometry(2, 2); q.index = plane.index; q.setAttribute('position', plane.attributes.position); q.setAttribute('mid', new T.InstancedBufferAttribute(new Float32Array([0, 0, 38, 0, 0, -38]), 3)); q.instanceCount = 2; const glow = new T.Mesh(q, m); glow.frustumCulled = false; glow.renderOrder = 3; glow.name = 'glow of the small sun'
    for (const s of [1, -1]) for (const [geometry, turn] of [[core, 0], [g, 0.42]]) { const o = new T.Mesh(geometry, stage.kit.plain); o.position.z = s * 38; o.scale.setScalar(geometry === g ? 2.7 : 2.76); o.rotation.set(turn + PI / 2 * 0.35, 0, turn); o.frustumCulled = false; all.add(o) } return [all, glow]
  }
}
const MAKE = ['flags', 'water', 'lanterns', 'blossoms', 'rainbow', 'sun']
