// SPDX-License-Identifier: Apache-2.0
// Sweatbands of thick terry cloth. From behind, the heads of all four players are the same white ball, so everybody wears a band in
// the colour of the shirt, my own one golden, unless there is a hat on the head: wide at the back, where one sees it, narrow over the face, with a knot and two tails.
// It sits on the bone of the head and goes along with every nod and squash. Only the tails have a will of their own: they hang down
// wherever down is, stream behind whoever runs, and flutter in a flight.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cross, dFdx, dFdy, dot, float, fwidth, inverseSqrt, max, min, mix, normalGeometry, normalize, positionGeometry, positionWorld, select, sin, smoothstep, texture, transformNormal, uv, varying, vec3 } from 'three/tsl'
import { own as each, uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { MOVES } from '../engine/light.js'
import { skins } from '../engine/built.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { PI, hypot } = Math, TAU = PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lin = h => { const c = new T.Color(h); return V(c.r, c.g, c.b) }
// How far the shell of the head is from its middle, measured on the model (1/10000), every 10 degrees from the face (0) to the back of the
// head, at five heights across the band; over the step of the face plate the cloth is pulled tight. Then the bare shell at the two edges.
const SHELL = [2980, 2969, 2958, 2941, 2916, 2993, 2982, 2970, 2951, 2924, 3022, 3013, 2997, 2973, 2944, 3051, 3042, 3025, 2999, 2970, 3066, 3078, 3043, 3022, 2998, 3069, 3060, 3050, 3037, 3022, 3063, 3055, 3049, 3043, 3037, 3045, 3045, 3048, 3046, 3043, 3019, 3028, 3036, 3040, 3041, 2993, 3009, 3024, 3033, 3038, 2980, 2995, 3019, 3034, 3039, 2960, 2992, 3019, 3040, 3048, 2927, 2960, 2994, 3021, 3036, 2857, 2891, 2931, 2968, 2993, 2757, 2789, 2833, 2880, 2920, 2654, 2688, 2731, 2780, 2833, 2566, 2599, 2642, 2697, 2758, 2506, 2536, 2580, 2638, 2704, 2484, 2514, 2557, 2616, 2684]
const EDGE = [[2927, 2942, 2976, 3005, 3038, 3020, 3029, 3032, 3005, 2974, 2980, 2960, 2927, 2857, 2757, 2648, 2552, 2485, 2460], [2828, 2839, 2868, 2907, 2953, 2997, 3026, 3039, 3035, 3029, 3039, 3048, 3036, 2993, 2920, 2831, 2747, 2686, 2662]]
const MID = 0.92 - 0.282, THICK = 0.017 // the middle of the head as its bone sees it; how thick the cloth is
const curve = (a, b, c, d, t) => b + (c - a + (2 * a - 5 * b + 4 * c - d + (3 * (b - c) + d - a) * t) * t) * t * 0.5
const round = (A, of) => { const i = Math.min(17.999, A / PI * 18), k = Math.floor(i), at = q => { q = Math.abs(q); return of(q > 18 ? 36 - q : q) }; return curve(at(k - 1), at(k), at(k + 1), at(k + 2), i - k) / 1e4 }
const shell = (A, t) => round(A, q => { const x = (t + 1) * 2, j = Math.min(3, Math.floor(x)), g = n => SHELL[q * 5 + clamp(n, 0, 4)]; return curve(g(j - 1), g(j), g(j + 1), g(j + 2), x - j) })
const LINK = [0.255, 0.215] // how long the tails are
const KNOT = V(0, MID + 0.0705, -0.27)

function cloth() {
  const pos = [], tail = [], at = [], line = [], idx = [], grid = (n, m, f) => { const o = pos.length / 3; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const q = f(i, j); pos.push(...q.p); at.push(...q.at); tail.push(...(q.tail ?? [0, 0, 0, 0])); line.push(q.line ?? 0) } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = o + i * (m + 1) + j, b = a + m + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) } }
  // the band: once round, from the knot to the knot. Its edges lie on the shell, in the middle it is thick; at the knot it is gathered in folds.
  const T0 = phone ? [-1, -0.88, -0.4, 0.4, 0.88, 1] : [-1, -0.965, -0.85, -0.5, 0, 0.5, 0.85, 0.965, 1], M = T0.length + 1, N = phone ? 40 : 84
  grid(N, M, (i, j) => {
    const a = PI + i / N * TAU, A = a > TAU ? a - TAU : TAU - a, near = 1 - 0.34 * Math.exp(-(((A - PI) / 0.24) ** 2)), under = j === 0 || j === M, t = under ? (j ? 1 : -1) : T0[j - 1], up = (31 + 16 * Math.cos(A)) * PI / 180, wide = (6 + 10 * ((1 - Math.cos(A)) / 2) ** 1.5) * PI / 180 * near
    const folds = Math.cos(t * 10.5) * 0.0042 * Math.exp(-(((A - PI) / 0.5) ** 2)) * (1 - t * t), r = under ? round(A, q => EDGE[j ? 1 : 0][q]) - 0.007 : shell(A, t * near) + THICK * Math.sqrt(Math.max(0, 1 - t ** 4)) + folds, e = up + t * wide
    return { p: [Math.cos(e) * Math.sin(a) * r, MID + Math.sin(e) * r, Math.cos(e) * Math.cos(a) * r], at: [i / N * 7, t * wide * 1.12], line: t, tail: [0, 0.75 * Math.exp(-(((A - PI) / 0.2) ** 2)), 0, 0] }
  })
  // the knot: the cloth goes round it once, from top to bottom
  const kn = phone ? 10 : 18, km = phone ? 6 : 12; grid(kn, km, (i, j) => { const a = -i / kn * TAU, b = (j / km - 0.5) * PI, x = Math.cos(b) * Math.sin(a), y = Math.sin(b), z = Math.cos(b) * Math.cos(a), f = 1 + 0.1 * Math.cos(x * 8.5 + y * 0.9) + 0.04 * Math.cos(y * 6 + 1); return { p: [KNOT.x + x * 0.042 * f, KNOT.y + y * 0.06 * f, KNOT.z - z * 0.038 * f], at: [x * 0.17 + 0.4, y * 0.27 + 0.2], line: 0, tail: [0, clamp(0.42 - z * 0.42 + 0.2 * (1 - Math.cos(x * 8.5 + y * 0.9))), 0, 0] } })
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos.slice(), 3)); g.setIndex(idx.slice()); g.computeVertexNormals(); const normal = [...g.getAttribute('normal').array]
  // the tails: a flat tube each. Which one, how far along, and where round the tube; the card lays them where the wind wants them.
  const n = phone ? 5 : 10, m = phone ? 6 : 10; for (const side of [-1, 1]) grid(n + 1, m, (i, j) => { const s = Math.min(1, i / n), q = i > n ? 0 : 1, a = -j / m * TAU, long = LINK[side < 0 ? 0 : 1]; normal.push(0, 0, -1); return { p: [KNOT.x + side * (0.016 + s * 0.05), KNOT.y - 0.02 - s * long, KNOT.z - s * 0.03], at: [Math.cos(a) * 0.13 + 0.3 * side, s * long * 4.2], tail: [side, s, Math.cos(a) * q, Math.sin(a) * q], line: (s - 0.84) * 5 + 0.62 } })
  const put = (k, a, size) => g.setAttribute(k, new T.Float32BufferAttribute(a, size)); put('position', pos, 3); put('normal', normal, 3); put('uv', at, 2); put('tail', tail, 4); put('line', line, 1); g.setIndex(idx); g.boundingSphere = new T.Sphere(V(0, 0.65, 0), 0.8); g.boundingBox = new T.Box3(V(-0.7, 0, -0.7), V(0.7, 1.2, 0.7)); return g
}
const A = V(), B = V()
export class Bands {
  constructor(light) { this.light = light; this.clock = uniform(0) }
  async build(renderer, players) {
    const { light } = this, { relief } = await skins(renderer), m = new T.NodeMaterial(), own = (key, rest) => each(rest).onObjectUpdate(({ object }, self) => { self.value.copy(object[key] ?? self.value) }), hue = own('hue', V(1, 1, 1)), trim = own('trim', V(1, 1, 1)), wind = own('wind', V(0, -1, 0))
    // ---- a tail: it leaves the knot downwards and out to its side, then bends towards where the wind (with the weight in it) points
    const q = attribute('tail', 'vec4'), side = q.x, s = q.y, strong = wind.length(), flap = sin(this.clock.mul(17).add(side.mul(1.9)).sub(s.mul(5.2))).mul(strong.sub(1).clamp(0, 1.5)).mul(0.3).mul(s), roll = sin(this.clock.mul(23).add(side.mul(3.1)).sub(s.mul(6.5))).mul(strong.sub(1).clamp(0, 1.5)).mul(0.14).mul(s)
    const down = normalize(vec3(side.mul(0.5), -0.1, -0.3).mul(s.oneMinus().mul(0.75).add(0.4)).add(wind.mul(s.mul(0.75).add(0.3))).add(vec3(flap, roll, flap.mul(0.4)))), lean = vec3(1, 0.12, 0), X = normalize(lean.sub(down.mul(dot(down, lean))).add(vec3(0, 0, 1e-3))), Z = cross(X, down), wide = mix(float(0.015), float(0.034), smoothstep(0, 0.6, s)), thin = float(0.0075), long = mix(float(LINK[0]), float(LINK[1]), side.mul(0.5).add(0.5))
    const on = abs(side).greaterThan(0.5), place = vec3(KNOT.x, KNOT.y - 0.022, KNOT.z - 0.004).add(vec3(side.mul(0.014), 0, 0)).add(down.mul(s.mul(long).add(q.z.mul(side).mul(s).mul(0.014)))).add(X.mul(q.z.mul(wide))).add(Z.mul(q.w.mul(thin)))
    m.positionNode = select(on, place, positionGeometry); const turned = select(on, normalize(X.mul(q.z.mul(thin)).add(Z.mul(q.w.mul(wide))).add(down.mul(1e-5))), normalGeometry), Nw = varying(normalize(transformNormal(turned))), amb = varying(light.air(positionWorld, normalize(transformNormal(turned)))), at = varying(uv()), line = varying(attribute('line', 'float')), dark = varying(select(on, smoothstep(0.3, 0, s).mul(0.55), s)) // darker where cloth lies on cloth
    m.shadowSide = T.DoubleSide
    m.fragmentNode = Fn(() => {
      const P = positionWorld, N0 = normalize(Nw).toVar(), loops = texture(relief, at).depth(5).toVar(), px = dFdx(P), py = dFdy(P), ux = dFdx(at), uy = dFdy(at), p1 = cross(py, N0), p2 = cross(N0, px), U = p1.mul(ux.x).add(p2.mul(uy.x)), W = p1.mul(ux.y).add(p2.mul(uy.y)), inv = inverseSqrt(max(dot(U, U), dot(W, W)).max(1e-14)), d = loops.rg.mul(2).sub(1).mul(1.7), N = normalize(N0.add(U.mul(inv).mul(d.x)).add(W.mul(inv).mul(d.y))).toVar()
      // two thin lines along the band; far away they grow paler instead of thinner, so nothing flickers
      const w = fwidth(line).max(1e-4), off = abs(abs(line).sub(0.62)), drawn = smoothstep(w.mul(0.8).add(0.075), float(0.075).sub(w.mul(0.8)).max(0), off).mul(min(float(0.15).div(w), 1)), c = mix(hue, trim, drawn).toVar(), deep = loops.b.mul(1.1).add(0.33).mul(dark.mul(0.62).oneMinus())
      const air = amb.add(light.front.mul(dot(N, normalize(cameraPosition.sub(P))).mul(0.5).add(0.5).clamp()))
      return light.finish(light.shade({ albedo: c.mul(deep).min(0.92), normal: N, rough: float(0.95), sheen: c.mul(0.75).add(0.06), wrap: vec3(0.22), light: air, sun: light.sunOnMover(), glow: c.mul(0.035) }), { P })
    })()
    const g = cloth(); this.list = players.map(b => { const o = new T.Mesh(g, m); o.name = 'sweatband'; o.hue = V(1, 1, 1); o.trim = V(1, 1, 1); o.wind = V(0, -1, 0); o.castShadow = !phone; o.layers.enable(MOVES); b.bone.body.add(o); return { o, b, last: V(), v: V(), speed: V(), fresh: true } }); return this
  }
  // whose band it is now
  colour(i, team, on, mine) { const { o } = this.list[i]; o.visible = on; o.hue.copy(lin(mine ? '#ffc414' : team.hex)); o.trim.copy(lin(mine ? team.hex : team.second)) }
  update(dt) {
    if (!(dt > 0)) return; this.clock.value += dt
    for (const e of this.list) {
      const { o, b } = e, M = b.bone.body.matrixWorld.elements; A.copy(KNOT).applyMatrix4(b.bone.body.matrixWorld); if (e.fresh || A.distanceToSquared(e.last) > 9) { e.last.copy(A); e.v.set(0, 0, 0); e.fresh = false }
      B.copy(A).sub(e.last).divideScalar(dt); e.last.copy(A); e.v.lerp(B, 1 - Math.exp(-dt * 24)); const { v } = e
      // down, and against the way it flies, as the head sees it; never through the head
      const into = k => { const x = M[k], y = M[k + 1], z = M[k + 2], l = hypot(x, y, z) || 1; return (-y - (v.x * x + v.y * y + v.z * z) * 0.21) / l * 1 }
      A.set(into(0), into(4), into(8)); A.clampLength(0.2, 3.2); A.z = Math.min(A.z, 0.12)
      // a soft spring: it is late, and it swings on
      for (let n = Math.min(4, Math.ceil(dt * 90)), h = Math.min(dt, 0.05) / n; n--;) { e.speed.addScaledVector(A, h * 190).addScaledVector(o.wind, -h * 190).multiplyScalar(Math.exp(-h * 8.5)); o.wind.addScaledVector(e.speed, h) } o.wind.clampLength(0.05, 4)
    }
  }
}
