// SPDX-License-Identifier: Apache-2.0
// Every Cup Night is another one: what lets go of the ground in it, in which light, and to which chords. After the sixth they begin
// again. Everything is drawn from numbers on the card (swarm.js), and nothing of it is made before its night comes.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cameraViewMatrix, cameraWorldMatrix, cos, dot, exp, float, fract, frontFacing, length, max, mix, normalize, positionGeometry, positionWorld, pow, reflect as bounce, refract, select, sin, smoothstep, step, varying, vec2, vec3, vec4 } from 'three/tsl'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { added } from './side.js'
import { Swarm, aloft, lit } from './swarm.js'
import { Q0 } from './cupspace.js'
const { PI, cos: co, sin: si, sqrt: root } = Math, TAU = PI * 2, max0 = v => Math.max(0, v), few = (n, p) => phone ? p : n, dye = () => attribute('dye', 'vec4')
// they grow as they leave, and are gone some seconds after they have come down
const size = (q, long = 9) => q.clear.mul(smoothstep(0, 0.7, q.go)).mul(smoothstep(long, long - 2, q.back))
// ---- a thousand balls
function balls(stage, clock) {
  const g = new T.IcosahedronGeometry(1, few(2, 1)), q = aloft(clock, { high: [1.2, 13.4], late: 3.2, wide: 5, spin: 1.3 }), p = positionGeometry, C = varying(dye().xyz), d0 = varying(p), k = size(q).mul(dye().w).mul(0.17), x = (1 + root(5)) / 2, l = Math.hypot(1, x), spots = [[0, 1, x], [0, 1, -x], [1, x, 0], [1, -x, 0], [x, 0, 1], [-x, 0, 1]].map(v => vec3(...v.map(e => e / l)))
  const m = lit(stage, q.P.add(q.put(p).add(q.U).mul(k)), q.put(normalize(p)), ({ shade }) => Fn(() => { const d = normalize(d0), near = spots.map(s => abs(dot(d, s))).reduce((a, b) => max(a, b)), cap = smoothstep(0.925, 0.935, near), seam = smoothstep(0.012, 0.004, abs(near.sub(0.93))); return shade({ albedo: mix(vec3(0.82, 0.81, 0.78), C, cap).mul(seam.mul(-0.6).add(1)), rough: float(0.34), coat: float(0.6), glow: C.mul(cap).mul(0.22) }) })())
  return new Swarm('balls of the night', g, few(1000, 300), { from: 'all', size: [0.85, 1.35], paint: stage.teams.all.flatMap(t => [t.paper[0], t.paper[1]]), seed: 11 }, m)
}
// ---- paper that stands still in the air; in every night
export function paper(stage, clock) {
  const g = new T.PlaneGeometry(1, 1), q = aloft(clock, { high: [0.6, 14], soft: true, late: 5, wide: 6, spin: 1.7, near: 1.1 }), p = positionGeometry, C = varying(dye().xyz), k = size(q, 15).mul(dye().w), N = q.put(vec3(0, 0, 1)), flat = q.lie.mul(step(0.98, q.lie)), v = mix(q.put(vec3(p.x.mul(0.05), p.y.mul(0.08), 0)), q.L.mul(p.x.mul(0.05)).add(vec3(0, 0, 1).mul(p.y.mul(0.08))).add(q.U.mul(0.015)), flat), P = q.P.add(v.mul(k)), NN = varying(mix(N, q.U, flat))
  const m = lit(stage, P, N, ({ light, E }) => Fn(() => { const n = normalize(NN), V = normalize(cameraPosition.sub(positionWorld)), glint = pow(abs(dot(n, normalize(V.add(light.to)))), 24).mul(0.9).add(pow(abs(dot(n, V)), 60).mul(0.7)); return light.finish(C.mul(E.mul(1.15).add(light.sun.mul(float(light.stillShade)).mul(abs(dot(n, light.to)).mul(0.6)))).add(C.mul(glint).mul(0.9)).add(C.mul(0.05))) })(), { side: T.DoubleSide })
  return new Swarm('paper of the night', g, few(2600, 700), { from: 'all', size: [0.8, 1.5], paint: [...stage.teams.all.flatMap(t => t.paper), [1, 0.72, 0.2]], seed: 23 }, m)
}
// ---- water: drops as large as a robot that sway, and in each of them the whole stadium upside down
function drops(stage, clock, big) {
  const g = new T.IcosahedronGeometry(1, big ? few(6, 4) : few(2, 1)), q = aloft(clock, { high: big ? [2.2, 11] : [0.6, 14], late: big ? 4 : 3, wide: big ? 7 : 5, spin: 0.3, near: big ? 3.2 : 1.4, soft: false }), p = positionGeometry, { light } = stage, t = clock.t, s = q.S.w.mul(50)
  const e = vec3(sin(t.mul(1.9).add(s)), sin(t.mul(1.55).add(s.mul(1.7))), sin(t.mul(1.7).add(s.mul(2.3)))).mul(big ? 0.17 : 0.1), f1 = p.x.mul(3.1).add(p.y.mul(2)).add(t.mul(2.6)).add(s), f2 = p.z.mul(3.7).sub(p.y.mul(2.4)).sub(t.mul(2.1)).add(s), hill = sin(f1).add(sin(f2)).mul(big ? 0.045 : 0), slope = vec3(cos(f1).mul(3.1), cos(f1).mul(2).sub(cos(f2).mul(2.4)), cos(f2).mul(3.7)).mul(big ? 0.045 : 0), n0 = normalize(p.div(e.add(1)).sub(slope.sub(p.mul(dot(slope, p))))), v = p.mul(e.add(1)).add(p.mul(hill)), k = size(q, 5).mul(dye().w).mul(smoothstep(1, 0.1, q.lie.mul(step(0.97, q.lie))))
  const m = new T.NodeMaterial(), N = varying(q.put(n0)), hue = varying(dye().xyz); m.positionNode = q.P.add(q.put(v).mul(k)).add(q.U.mul(k.mul(0.4))); m.fragmentNode = Fn(() => {
    const n = normalize(N), P = positionWorld, V = normalize(cameraPosition.sub(P)), nv = dot(n, V).clamp(), fres = pow(nv.oneMinus(), 4).mul(0.86).add(0.05), through = light.seen(P, refract(V.negate(), n, float(0.74)), float(0.06)), mirrored = light.seen(P, bounce(V.negate(), n), float(0.03)), L = light.to, H = normalize(L.add(V)), up = normalize(vec3(P.xy.negate(), 0.001)), H2 = normalize(up.add(V)), rim = pow(nv.oneMinus(), 2.2)
    return light.finish(through.mul(mix(vec3(0.82, 0.95, 1), hue, 0.35)).mul(1.15).mul(fres.oneMinus()).add(mirrored.mul(fres).mul(1.3)).add(vec3(1.2, 1.35, 1.5).mul(pow(dot(n, H2).clamp(), 220)).mul(2.2)).add(light.sun.mul(pow(dot(n, H).clamp(), 320)).mul(3)).add(hue.mul(rim).mul(0.34)))
  })()
  return new Swarm(big ? 'great drops' : 'drops', g, big ? few(120, 34) : few(900, 220), { from: 'all', size: big ? [0.28, 0.95] : [0.025, 0.1], paint: [[0.3, 0.85, 1.2], [0.35, 0.65, 1.3], [0.5, 1, 1.05]], seed: big ? 31 : 37 }, m)
}
// ---- lanterns of paper with a small fire in them. rows: folds of the paper, sides: how round
export function lanternShape(rows, sides) { const p = (x, y) => new T.Vector2(x, y), fold = Array.from({ length: rows + 1 }, (_, i) => { const y = i / rows * 2 - 1; return p(0.09 + 0.3 * root(1 - (y * 0.93) ** 2) * (1 - 0.055 * (i % 2)), y * 0.38) }); return new T.LatheGeometry([p(0.0001, -0.39), p(0.084, -0.395), p(0.084, -0.415), p(0.105, -0.41), ...fold, p(0.105, 0.41), p(0.084, 0.415), p(0.084, 0.395), p(0.0001, 0.39)], sides) }
export const paperLight = ({ light, time, C, y, mouth, seed, N, rows = few(18, 10) }) => Fn(() => { const V = normalize(cameraPosition.sub(positionWorld)), nv = dot(normalize(N), V).clamp(), cap = smoothstep(0.385, 0.395, abs(y)), fire = exp(y.add(0.12).mul(y.add(0.12)).mul(-17)), flick = sin(time.mul(seed.mul(3).add(7)).add(seed.mul(90))).mul(0.07).add(1), fold = cos(y.mul(PI * rows / 0.76)).mul(0.1).add(0.95), c = mix(C, vec3(1.7, 1.25, 0.7), fire.mul(nv).mul(0.62)).mul(fire.mul(1.15).add(0.42)).mul(nv.mul(0.5).add(0.6)).mul(fold).mul(flick).mul(1.25); return light.finish(mix(mix(c, vec3(0.16, 0.07, 0.02), cap), vec3(1.9, 1.35, 0.7).mul(flick), smoothstep(0.082, 0.076, mouth))) })()
function lanterns(stage, clock) {
  const rows = few(18, 10), g = lanternShape(rows, few(20, 12)), q = aloft(clock, { high: [2, 13], late: 5, wide: 5, spin: 0.35, upright: 0.82, soft: true, near: 2.4 }), p = positionGeometry, D = dye(), k = size(q, 12).mul(D.w), m = new T.NodeMaterial(); m.positionNode = q.P.add(q.put(p).mul(k)).add(q.U.mul(k.mul(0.42))); m.fragmentNode = paperLight({ light: stage.light, time: clock.t, C: varying(D.xyz), y: varying(p.y), mouth: varying(length(p.xz)), seed: varying(q.S.w), N: varying(q.put(attribute('normal', 'vec3'))), rows })
  return new Swarm('lanterns', g, few(520, 150), { from: 'all', size: [0.62, 1.35], paint: [[1.5, 0.5, 0.14], [1.55, 0.68, 0.2], [1.5, 0.9, 0.42], ...stage.teams.all.map(t => t.dye)], seed: 41, lift: 0.05 }, m)
}
// ---- flowers as large as a robot's face that open while they rise. A petal is a strip that bends: [across, along, which angle]
export function flowerShape(rows = few(6, 4)) {
  const pos = [], more = [], idx = [], leaf = (at, long, wide, inner) => { const b = pos.length / 3; for (let j = 0; j <= rows; j++) { const l = si(j / rows * PI / 2), w = wide * (0.22 + 0.86 * si(PI * 0.62 * l)) * root(max0(1 - l ** 5)); for (let i = -1; i <= 1; i++) { pos.push(i * w, l * long, at); more.push(l, i, inner) } } for (let j = 0; j < rows; j++) for (let i = 0; i < 2; i++) { const a = b + j * 3 + i; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4) } }
  for (let i = 0; i < 7; i++) leaf(i / 7 * TAU, 0.5, 0.185, 0); for (let i = 0; i < 6; i++) leaf((i + 0.5) / 6 * TAU, 0.33, 0.13, 1); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('more', new T.Float32BufferAttribute(more, 3)); g.setIndex(idx); return g
}
export function petal(open) { const p = positionGeometry, M = attribute('more', 'vec3'), l = M.x, way = mix(float(0.12), mix(float(1.42), float(0.95), M.z), open).mul(l.mul(0.75).add(0.4)), r = sin(way).mul(p.y).add(0.03), y = cos(way).mul(p.y).add(l.mul(l).mul(open).mul(-0.05)), ca = cos(p.z), sa = sin(p.z), cup = p.x.mul(p.x).mul(1.6), R = vec3(ca, 0, sa), S = vec3(sa.negate(), 0, ca); return { v: R.mul(r).add(S.mul(p.x)).add(vec3(0, 1, 0).mul(y.add(cup))), n: vec3(0, 1, 0).mul(sin(way)).sub(R.mul(cos(way))), l, M } }
export const petalLook = ({ light, E, C, l, mid, inner, N }) => { const V = normalize(cameraPosition.sub(positionWorld)), n = N.mul(select(frontFacing, float(1), float(-1))), vein = abs(mid).mul(-0.16).add(1).mul(sin(mid.mul(26)).mul(0.03).add(1)), paint = mix(mix(vec3(1.0, 0.82, 0.3), C, smoothstep(0.06, 0.42, l)), C.mul(0.55).add(0.45), smoothstep(0.62, 1, l).mul(0.6)).mul(vein), sun = light.sun.mul(float(light.stillShade)).mul(abs(dot(n, light.to)).mul(0.7).add(0.1)), heart = exp(l.mul(-7)).mul(inner.mul(0.8).add(0.5)); return light.finish(paint.mul(E.mul(1.05).add(sun)).add(paint.mul(pow(dot(n, V).abs().oneMinus(), 2)).mul(0.3)).add(paint.mul(0.12)).add(vec3(1.5, 0.95, 0.3).mul(heart))) }
function flowers(stage, clock) {
  const g = flowerShape(), q = aloft(clock, { high: [0.8, 13], late: 3.4, wide: 5, spin: 0.55, upright: 0.35, soft: true, near: 1.7 }), open = smoothstep(1.4, 5.2, q.go.sub(q.Q.z.mul(1.6))), o = petal(open), D = dye(), C = varying(D.xyz), k = size(q, 14).mul(D.w), l = varying(o.l), mid = varying(o.M.y), inner = varying(o.M.z)
  return new Swarm('flowers', g, few(760, 210), { from: 'all', size: [0.6, 1.7], paint: [[1, 0.24, 0.46], [1, 0.5, 0.62], [0.98, 0.9, 0.95], [1, 0.42, 0.16], [0.62, 0.3, 1], ...stage.teams.all.map(t => t.paper[1])], seed: 53, lift: 0.02 }, lit(stage, q.P.add(q.put(o.v).mul(k)), q.put(o.n), ({ light, E, N }) => Fn(() => petalLook({ light, E, C, l, mid, inner, N }))(), { side: T.DoubleSide }))
}
// ---- snow: it comes out of the middle and falls to all sides. Small flakes are soft points, large ones stars of ice with six arms
function snow(stage, clock, big) {
  const g = new T.PlaneGeometry(2, 2), q = aloft(clock, { high: [0.3, 13.5], late: big ? 4 : 5, wide: 9, spin: 0.8, soft: true, near: big ? 1.6 : 0.9, sky: true }), p = positionGeometry, D = dye(), k = size(q, 15).mul(D.w), at = varying(p.xy), C = varying(D.xyz), right = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz, above = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz, m = added(new T.NodeMaterial()), N = varying(q.put(vec3(0, 0, 1))); m.side = T.DoubleSide
  const far = length(q.P.sub(cameraPosition)); m.positionNode = big ? q.P.add(q.put(vec3(p.xy, 0)).mul(k)) : q.P.add(right.mul(p.x).add(above.mul(p.y)).mul(max(k, far.mul(0.0022)))).add(q.U.mul(k)); m.fragmentNode = Fn(() => {
    const r = length(at); if (!big) return vec4(squash(C.mul(exp(r.mul(r).mul(-3.2)).sub(0.04).max(0)).mul(1.05).mul(stage.light.exposure)), 0)
    const a = at.y.atan(at.x).div(TAU / 6), f = abs(fract(a).sub(0.5)).mul(TAU / 6), x = cos(f).mul(r), y = sin(f).mul(r), soft = length(vec2(at.x.dFdx(), at.y.dFdy())).add(0.012), arm = smoothstep(soft.add(0.03), float(0.022), y).mul(step(x, 0.95)), twig = (x0, l) => { const u = x.sub(x0), along = u.mul(0.5).add(y.mul(0.866)), off = abs(u.mul(0.866).sub(y.mul(0.5))); return smoothstep(soft.add(0.024), float(0.016), off).mul(step(0, along)).mul(step(along, l)) }, hex = smoothstep(soft.add(0.02), float(0.012), abs(x.sub(0.2))), on = max(max(arm, twig(0.42, 0.26)), max(twig(0.64, 0.17), hex)), V = normalize(cameraPosition.sub(positionWorld)), flash = pow(abs(dot(normalize(N), V)), 26).mul(1.6).add(0.55)
    return vec4(squash(C.mul(on).mul(flash).mul(smoothstep(1, 0.86, r)).mul(stage.light.exposure)), 0)
  })()
  const o = new Swarm(big ? 'stars of ice' : 'snow', g, big ? few(900, 220) : few(9000, 2400), { from: 'all', size: big ? [0.1, 0.4] : [0.022, 0.062], paint: [[0.75, 0.95, 1.3], [0.95, 1.05, 1.2], [0.6, 0.85, 1.35]], seed: big ? 61 : 67 }, m); o.mesh.renderOrder = 7; return o
}
// ---- a galaxy of small stars that wheels round the cup; its two arms are the two teams
function galaxy(stage, clock) {
  const g = new T.PlaneGeometry(2, 2), n = few(9000, 2200), S = attribute('seat', 'vec4'), Q = attribute('luck', 'vec4'), D = dye(), p = positionGeometry, at = varying(p.xy), C = varying(D.xyz), t = clock.t, b = clock.b.max(0), m = added(new T.NodeMaterial()), right = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz, above = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz
  // where it belongs in the wheel: the arm by its luck, the further out the later round
  const rad = pow(Q.x, 0.62).mul(11.5).add(0.6), arm = step(0.5, S.w).mul(PI), a = rad.mul(-0.42).add(arm).add(Q.y.sub(0.5).mul(Q.y.sub(0.5)).mul(Q.y.sub(0.5)).mul(9)).add(t.mul(float(0.55).div(rad.mul(0.16).add(1)))), high = Q.z.sub(0.5).mul(exp(rad.mul(-0.32)).mul(3.4).add(0.35)), come = smoothstep(0, 1, t.sub(Q.w.mul(2.4)).sub(0.4).div(3.2)), leave = b.mul(b).mul(Q.w.mul(1.6).add(1.4))
  const lean = [co(0.5), si(0.5)], X = vec3(...Q0.X), Z = vec3(...Q0.U.map(v => v * -lean[1])).add(vec3(0, 0, lean[0])), U = vec3(...Q0.U.map(v => v * lean[0])).add(vec3(0, 0, lean[1])), home = X.mul(cos(a).mul(rad)).add(Z.mul(sin(a).mul(rad))).add(U.mul(high)), start = vec3(0, 0, 1).mul(select(S.w.greaterThan(0.5), float(48), float(-48))).add(X.mul(Q.y.sub(0.5).mul(16))).add(U.mul(Q.z.sub(0.5).mul(16))), P = mix(start, home, come).add(normalize(home).mul(leave)), seen = cameraViewMatrix.mul(vec4(P, 1)).xyz, far = seen.z.negate(), clear = smoothstep(0.5, 2.2, far).mul(smoothstep(0.62, 0.4, length(seen.xy).div(max(far, 0.1))).mul(smoothstep(clock.free, clock.free.sub(1), far)).oneMinus()), k = max(D.w, far.mul(0.0026)).mul(clear).mul(step(0.01, come))
  m.positionNode = P.add(right.mul(p.x).add(above.mul(p.y)).mul(k)); const glow = varying(sin(t.mul(Q.x.mul(3).add(1.4)).add(Q.y.mul(60))).mul(0.3).add(0.8).mul(smoothstep(5, 1.5, b))); m.fragmentNode = Fn(() => { const r = dot(at, at); return vec4(squash(C.mul(exp(r.mul(-5)).sub(0.007).max(0).add(exp(r.mul(-40)).mul(1.4))).mul(glow).mul(stage.light.exposure)), 0) })()
  const [A, B] = stage.teams.all, o = new Swarm('galaxy', g, n, { from: 'all', size: [0.016, 0.05], seed: 71 }, m); o.mesh.renderOrder = 7; const { seat, dye: d, luck } = o.mesh.geometry.attributes; for (let i = 0; i < n; i++) { const own = seat.array[i * 4 + 3] > 0.5 ? B : A, white = luck.array[i * 4] < 0.1 ? 0.7 : luck.array[i * 4 + 1] ** 4 * 0.6, k = 1.5 + 2.4 * luck.array[i * 4 + 2] ** 2; for (let c = 0; c < 3; c++) d.array[i * 4 + c] = (own.light[c] * (1 - white) + [1.1, 1, 0.92][c] * white) * k } return o
}
// air: [the colour of the heart and of the lamps under the rows, how much of it, the rows by themselves]; dim: how much darker the
// stadium is, so that what floats is the light
export const NIGHTS = [
  { id: 'balls', name: 'A thousand balls', air: [[0.32, 0.44, 1.2], 0.9, [1.5, 0.66, 0.24]], make: (s, c) => [balls(s, c)] },
  { id: 'water', name: 'The night of water', air: [[0.1, 0.62, 1.15], 1, [0.16, 0.85, 1.45]], make: (s, c) => [drops(s, c, true), drops(s, c, false)] },
  { id: 'lanterns', name: 'The night of lanterns', dim: 0.4, air: [[0.95, 0.4, 0.14], 1, [1.5, 0.6, 0.16]], make: (s, c) => [lanterns(s, c)] },
  { id: 'flowers', name: 'The night of flowers', air: [[0.85, 0.28, 0.72], 0.95, [1.3, 0.4, 0.95]], make: (s, c) => [flowers(s, c)] },
  { id: 'snow', name: 'The night of snow', air: [[0.5, 0.78, 1.3], 1, [0.5, 0.85, 1.5]], make: (s, c) => [snow(s, c, false), snow(s, c, true)] },
  { id: 'stars', name: 'The night of stars', dim: 0.55, air: [[0.26, 0.2, 0.95], 1, [0.5, 0.34, 1.5]], make: (s, c) => [galaxy(s, c)] }
]
export const nightOf = number => NIGHTS[((Math.max(1, number) - 1) % NIGHTS.length + NIGHTS.length) % NIGHTS.length]
