// SPDX-License-Identifier: Apache-2.0
// What lies outside: a giant world with rings of ice, its moons, the arm of a galaxy, a low sun. The big world and the galaxy are
// painted once, ray by ray, while the page opens. When the station turns, all of it wheels round the axis together with the sun.
import * as T from 'three/webgpu'
import { Fn, If, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, cos, dot, cross, exp, float, floor, fract, length, max, min, mix, normalize, positionGeometry, positionWorld, pow, screenSize, select, sin, smoothstep, sqrt, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash, unsquash } from '../engine/light.js'
import { cloud, heap, paint } from './easel.js'
import { LOW, SUNS } from './build.js'
const { PI } = Math, TAU = PI * 2, V = (x, y, z) => new T.Vector3(x, y, z), v3 = a => vec3(a.x, a.y, a.z)
// everything in the frame of the sun: the axis of the wheel is z, the sun stands over +y
export const SUNWARD = V(0, Math.sin(LOW), Math.cos(LOW))
// One sees out over both stands and through the floor, so the great things stand between the axis and the plane of the wheel: over the
// side of the moon the giant with its rings, over the other one a world of seas and the sun; the broken moon under the pitch.
const seen = (deg, z) => { const d = deg * PI / 180, e = z * PI / 180, x = Math.cos(d) * Math.cos(e), y = Math.sin(d) * Math.cos(e), c = Math.cos(SUNS[0]), s = Math.sin(SUNS[0]); return V(x * c + y * s, y * c - x * s, Math.sin(e)) }
const WORLD = seen(58, -34), BIG = Math.sin(27 * PI / 180), WIDE = [1.45, 0.96], MID = [-0.11, -0.3], ICE = 1.85 // the window it is painted in: half its size, its middle; how far out the rings go
const M0 = V(0, 0, -1).addScaledVector(WORLD, WORLD.z).normalize(), Y0 = WORLD.clone().cross(M0).normalize(), lean = 13 * PI / 180, AXIS = Y0.clone().multiplyScalar(Math.cos(lean)).addScaledVector(M0, Math.sin(lean)).multiplyScalar(Math.cos(0.27)).addScaledVector(WORLD, -Math.sin(0.27)).normalize(), E1 = AXIS.clone().cross(WORLD).normalize(), E2 = AXIS.clone().cross(E1)
// The world of seas stands across from the sun, so that its day is seen (beside the sun it was a black hole in the sky).
const MOONS = [{ at: seen(140, 9), r: 0.21, hue: [0.86, 0.8, 0.74], seed: 3 }, { at: seen(103, 35), r: 0.24, hue: [0.35, 0.66, 0.95], seed: 11, sea: 1 }, { at: seen(-128, 12), r: 0.05, hue: [0.95, 0.72, 0.55], seed: 23 }, { at: seen(-120, -38), r: 0.12, hue: [0.9, 0.82, 0.74], seed: 5 }]
const GALAXY = V(0.3, 0.34, 0.89).normalize()

// is the ring of the giant in this direction?
const icy = d => { const t = WORLD.dot(AXIS) / d.dot(AXIS); if (t < 0) return false; const r = d.clone().multiplyScalar(t).sub(WORLD).length() / BIG; return r > 1.27 && r < ICE + 0.02 }

export class Heaven {
  constructor(stage) { this.stage = stage; this.turn = uniform(new T.Vector2(1, 0)); this.rich = uniform(1); this.sunny = uniform(1) }
  build(renderer) {
    this.world = paint(renderer, phone ? 1536 : 4096, phone ? 1016 : 2712, at => this.giant(at), { type: T.UnsignedByteType, repeat: false })
    this.arm = paint(renderer, phone ? 2048 : 4096, phone ? 1024 : 2048, at => { const a = at.x.mul(TAU), e = at.y.mul(PI), D = vec3(sin(e).mul(cos(a)), cos(e), sin(e).mul(sin(a))); return vec4(this.galaxy(D).sqrt(), 1) }, { type: T.UnsignedByteType }); this.arm.wrapT = T.ClampToEdgeWrapping
    return [this.dome(), this.stars()]
  }
  // ---- the giant: bands of cloud that tear at each other, a storm, the shadow of the rings on it and its shadow on them
  giant(at) {
    const S = v3(SUNWARD), A = v3(AXIS), C = v3(WORLD), d = normalize(C.add(v3(M0).mul(at.x.sub(0.5).mul(2 * WIDE[0]).add(MID[0]))).add(v3(Y0).mul(at.y.sub(0.5).mul(-2 * WIDE[1]).add(MID[1])))).toVar()
    const b = dot(d, C), under = b.mul(b).sub(1 - BIG * BIG).toVar(), on = smoothstep(-0.0012, 0.0012, under).toVar(), s = b.sub(sqrt(max(under, 0))).toVar(), p = d.mul(s).sub(C).toVar(), n = normalize(p).toVar()
    // the clouds
    const lat = dot(n, A).asin().toVar(), x = dot(n, v3(E1)), z = dot(n, v3(E2)), lon = z.atan(x).toVar(), spin = vec3(cos(lon), sin(lon), 0).toVar()
    const eye = vec2(-1.86, -0.36), away = vec2(lon.sub(eye.x), lat.sub(eye.y).mul(1.75)).toVar(), dist = length(away), inEye = smoothstep(0.34, 0, dist).toVar(), twist = inEye.mul(inEye).mul(5.5), c = cos(twist), q = sin(twist), curl = vec2(away.x.mul(c).sub(away.y.mul(q)), away.x.mul(q).add(away.y.mul(c))), L0 = eye.x, l2 = float(L0).add(curl.x).toVar(), a2 = float(eye.y).add(curl.y.div(1.75)).toVar()
    const ringed = (k, o, h) => vec3(cos(l2).mul(k), sin(l2).mul(k), a2.mul(h).add(o)), slow = cloud(ringed(2.2, 3, 7), 4), torn = cloud(ringed(5, 9, 26).add(slow.mul(2.2)), 5, 0.55), fine = cloud(ringed(14, 1, 70).add(torn.mul(3)), 5, 0.6)
    const y = a2.add(slow.sub(0.5).mul(0.13)).add(torn.sub(0.5).mul(0.075)).add(fine.sub(0.5).mul(0.018)).toVar(), band = cloud(vec3(0.5, y.mul(6.2).add(3.1), 0.5), 3, 0.6).toVar(), thin = cloud(vec3(0.5, y.mul(26).add(1.7), 2.5), 2).toVar()
    const deep = vec3(0.012, 0.105, 0.19), teal = vec3(0.035, 0.30, 0.42), mint = vec3(0.30, 0.62, 0.62), cream = vec3(0.90, 0.82, 0.66), coral = vec3(0.86, 0.36, 0.23), plum = vec3(0.24, 0.12, 0.3)
    const paintOf = mix(mix(mix(deep, teal, smoothstep(0.2, 0.42, band)), mint, smoothstep(0.42, 0.55, band)), cream, smoothstep(0.54, 0.68, band)).toVar(); paintOf.assign(mix(paintOf, coral, smoothstep(0.62, 0.78, thin).mul(smoothstep(0.42, 0.6, band)).mul(0.75))); paintOf.assign(mix(paintOf, plum, smoothstep(0.36, 0.2, thin).mul(0.4))); paintOf.assign(mix(paintOf, mix(coral, cream, torn), smoothstep(0.05, 0.6, inEye).mul(0.85))); paintOf.assign(mix(paintOf, mix(teal, deep, 0.4), smoothstep(0.95, 1.4, abs(lat)).mul(0.8))); paintOf.mulAssign(fine.mul(0.5).add(0.75))
    const nl = dot(n, S).toVar(), day = smoothstep(-0.06, 0.55, nl).mul(max(nl, 0).mul(0.55).add(0.45)).toVar(), edge = dot(n, d).negate().clamp().toVar()
    // the shadow the rings throw on it
    const ringOf = r => { const k = r.sub(1.28).div(ICE - 1.28).toVar(), grain = heap(vec2(k.mul(0.9).add(0.03), 0.37), 40, 4, 0.62), wide = heap(vec2(k.mul(0.9).add(0.03), 0.71), 7, 3), gap = smoothstep(0.018, 0.03, abs(k.sub(0.6))).mul(smoothstep(0.006, 0.012, abs(k.sub(0.83)))).mul(smoothstep(0.008, 0.016, abs(k.sub(0.33)).add(0.004))); return smoothstep(0, 0.22, k).mul(smoothstep(1, 0.965, k)).mul(gap).mul(grain.mul(0.9).add(wide.mul(0.5)).add(0.05)).clamp() }
    const st = dot(p, A).negate().div(dot(S, A)), sr = length(p.add(S.mul(st))).div(BIG), shadow = ringOf(sr).mul(step(0, st)).mul(0.82).oneMinus()
    const lit = paintOf.mul(mix(vec3(1.0, 0.42, 0.2), vec3(1.0, 0.95, 0.88), smoothstep(-0.02, 0.5, nl))).mul(day).mul(shadow).mul(pow(edge, 0.45).mul(0.75).add(0.25)).mul(1.35).add(paintOf.mul(vec3(0.02, 0.03, 0.05))).add(vec3(0.25, 0.62, 0.85).mul(pow(edge.oneMinus(), 4.5)).mul(smoothstep(-0.25, 0.5, nl)).mul(0.85)).toVar()
    // air that shines just over the edge
    const near = b.mul(b).sub(1).add(BIG * BIG).negate().max(0).sqrt(), top = normalize(d.mul(b).sub(C)), halo = exp(near.mul(-26)).mul(smoothstep(-0.35, 0.6, dot(top, S))).mul(on.oneMinus())
    // the rings
    const t = dot(C, A).div(dot(d, A)).toVar(), pr = d.mul(t).sub(C).toVar(), rr = length(pr).div(BIG).toVar(), ice = ringOf(rr).mul(step(0, t)).toVar(), sb = dot(pr, S), far = sqrt(max(dot(pr, pr).sub(sb.mul(sb)), 0)).div(BIG), dark = smoothstep(0.985, 1.02, far).max(step(0, sb)), hue = mix(vec3(0.95, 0.78, 0.58), vec3(0.72, 0.62, 0.66), heap(vec2(rr.mul(0.31), 0.2), 11, 3)), front = select(t.lessThan(s), float(1), on.oneMinus())
    const ring = hue.mul(1.05).mul(dark.mul(0.97).add(0.03)).mul(heap(vec2(rr.mul(0.4), 0.55), 60, 3, 0.7).mul(0.7).add(0.65)), cover = ice.mul(0.93).mul(front)
    const all = mix(lit.mul(on), ring, cover).add(vec3(0.3, 0.7, 0.9).mul(halo).mul(0.55).mul(cover.oneMinus())), alpha = max(on, cover).max(halo.mul(0.4)).clamp()
    return vec4(squash(all.max(0)).sqrt(), alpha)
  }
  // A nebula all around: walls of gas in rose and gold, blue air between them, dark dust in front, threads that glow
  galaxy(D) {
    const three = (p, k) => vec3(cloud(p.add(k), 4), cloud(p.add(k + 14.3), 4), cloud(p.add(k + 31.7), 4)).sub(0.5), w1 = three(D.mul(1.5), 3).toVar(), w2 = three(D.add(w1.mul(1.1)).mul(3.4), 7).toVar(), s = D.add(w1.mul(0.85)).add(w2.mul(0.36)).toVar()
    const body = cloud(s.mul(1.7).add(5), 6, 0.56).toVar(), other = cloud(s.mul(1.5).add(37), 6, 0.56).toVar(), fine = cloud(s.mul(7).add(11), 6, 0.62).toVar(), thread = pow(abs(cloud(s.mul(3.4).add(50), 6, 0.6).sub(0.5)).mul(2).oneMinus(), 9).toVar(), hair = pow(abs(cloud(s.mul(8.5).add(71), 5, 0.62).sub(0.5)).mul(2).oneMinus(), 8), dust = smoothstep(0.5, 0.68, cloud(s.mul(2.7).add(60), 7, 0.6)).toVar()
    const violet = vec3(0.17, 0.05, 0.52), rose = vec3(0.92, 0.13, 0.36), coral = vec3(1.0, 0.42, 0.2), gold = vec3(1.0, 0.8, 0.5), teal = vec3(0.02, 0.42, 0.56), ice = vec3(0.45, 0.85, 1.0)
    const a = smoothstep(0.4, 0.68, body).toVar(), b = smoothstep(0.42, 0.7, other).mul(a.mul(0.75).oneMinus()).toVar(), hot = smoothstep(0.6, 0.76, body).toVar(), warm = mix(mix(violet, rose, smoothstep(0.38, 0.6, fine.mul(0.5).add(body.mul(0.5)))), coral, smoothstep(0.52, 0.72, fine.mul(0.35).add(body.mul(0.65))))
    const c = vec3(0.007, 0.012, 0.042).add(violet.mul(smoothstep(0.3, 0.62, cloud(s.mul(1.1).add(80), 4))).mul(0.16)).add(warm.mul(a).mul(fine.mul(1.5).sub(0.2).max(0.05)).mul(0.62)).add(mix(teal, ice, smoothstep(0.5, 0.72, fine)).mul(b).mul(fine.mul(1.35).sub(0.15).max(0.05)).mul(0.62)).add(gold.mul(hot).mul(fine.add(0.25)).mul(0.75)).add(mix(rose, gold, body).mul(thread).mul(a).mul(0.42)).add(ice.mul(hair).mul(b.mul(0.35).add(hot.mul(0.5)))).toVar()
    c.mulAssign(dust.mul(hot.mul(-0.5).add(0.86)).oneMinus()); return c
  }
  // from the station to the frame of the sun
  back(D) { const c = this.turn.x, s = this.turn.y; return vec3(D.x.mul(c).add(D.y.mul(s)), D.y.mul(c).sub(D.x.mul(s)), D.z) }
  colour(D, sharp = true) {
    const S = v3(SUNWARD), c = texture(this.arm, vec2(D.z.atan(D.x).div(TAU).add(1).fract(), D.y.clamp(-1, 1).acos().div(PI))).level(sharp ? 0 : 2).rgb.toVar(); c.assign(c.mul(c).mul(this.rich))
    // the moons
    MOONS.forEach(m => { const C = v3(m.at), b = dot(D, C); If(b.greaterThan(Math.cos(Math.asin(m.r)) - (m.sea ? 0.004 : 0.0004)), () => {
      const q = b.mul(b).sub(1 - m.r * m.r), n = normalize(D.mul(b.sub(sqrt(max(q, 0)))).sub(C)).toVar(), nl = dot(n, S).toVar(), edge = dot(n, D).negate().clamp(), soft = 0.00016, on = smoothstep(-soft, soft, q)
      if (m.sea) { const warp = cloud(n.mul(2.2).add(m.seed), 4, 0.55).toVar(), land = smoothstep(0.52, 0.56, cloud(n.mul(1.7).add(m.seed * 2).add(warp.mul(0.5)), 6, 0.55)), high = smoothstep(0.46, 0.7, cloud(n.mul(vec3(3.2, 5.5, 3.2)).add(warp.mul(1.7)), 6, 0.6)), day = smoothstep(-0.05, 0.4, nl), base = mix(mix(vec3(0.01, 0.07, 0.16), vec3(0.03, 0.34, 0.4), warp.mul(1.2).sub(0.3).clamp()), mix(vec3(0.1, 0.17, 0.05), vec3(0.5, 0.38, 0.2), warp), land), shown = mix(base, vec3(0.93), high.mul(0.92)).mul(mix(vec3(1, 0.5, 0.28), vec3(1), smoothstep(0, 0.4, nl))).mul(day).mul(nl.max(0).mul(0.6).add(0.4)), night = smoothstep(0.12, -0.12, nl), towns = smoothstep(0.5, 0.72, cloud(n.mul(17).add(m.seed), 3, 0.6)).mul(smoothstep(0.52, 0.8, cloud(n.mul(5.2).add(m.seed * 3), 3))).mul(land).mul(high.mul(-0.85).add(1)), dusk = mix(base, vec3(0.3, 0.36, 0.5), high.mul(0.7)).mul(vec3(0.05, 0.075, 0.13)).add(vec3(0.012, 0.03, 0.07).mul(pow(edge.oneMinus(), 2))).add(vec3(1.5, 0.82, 0.3).mul(towns)).mul(night); c.assign(mix(c, shown.add(dusk).add(vec3(0.2, 0.5, 0.95).mul(pow(edge.oneMinus(), 3.2)).mul(day).mul(0.9)), on)); c.addAssign(vec3(0.16, 0.42, 0.85).mul(exp(q.negate().max(0).sqrt().mul(-60))).mul(on.oneMinus()).mul(smoothstep(-0.2, 0.5, dot(normalize(D.sub(C)), S))).mul(0.6)) }
      else { const pits = cloud(n.mul(9).add(m.seed), 5, 0.62), seas = smoothstep(0.42, 0.6, cloud(n.mul(1.7).add(m.seed * 2), 4)), e = 0.02, h = p => { let v = cloud(p.mul(6).add(m.seed), 6, 0.55).mul(0.42); for (let k = 0; k < 3; k++) { const f = 2.6 * 2.1 ** k, g = floor(p.mul(f)), w = fract(p.mul(f)).sub(0.5), j = fract(sin(vec3(dot(g, vec3(127.1, 311.7, 74.7)), dot(g, vec3(269.5, 183.3, 246.1)), dot(g, vec3(113.5, 271.9, 124.6)))).mul(43758.5453)), d = length(w.sub(j.sub(0.5).mul(0.5))).div(j.x.mul(0.16).add(0.14)); v = v.add(smoothstep(1.05, 0.35, d).mul(-0.16).add(exp(d.sub(1.02).mul(d.sub(1.02)).mul(-18)).mul(0.055)).mul(smoothstep(0.35, 0.7, j.y)).mul(0.9 / (k * 1.2 + 1))) } return v }, t1 = normalize(cross(n, vec3(0.3, 0.9, 0.31))), t2 = cross(n, t1), h0 = h(n).toVar(), slope = t1.mul(h(n.add(t1.mul(e))).sub(h0)).add(t2.mul(h(n.add(t2.mul(e))).sub(h0))).div(e), N = normalize(n.sub(slope.mul(m.r > 0.12 ? 0.13 : 0.09))), l = dot(N, S), day = smoothstep(-0.02, 0.16, nl).mul(l.max(0)); c.assign(mix(c, vec3(...m.hue).mul(pits.mul(0.8).add(0.45)).mul(seas.mul(-0.5).add(1)).mul(day.mul(1.35).add(0.022)).add(vec3(0.004, 0.008, 0.017)), on)) } }) })
    // the giant, seen through its window
    const f = dot(D, v3(WORLD)), wx = dot(D, v3(M0)).div(f).sub(MID[0]).div(2 * WIDE[0]).add(0.5), wy = dot(D, v3(Y0)).div(f).sub(MID[1]).div(-2 * WIDE[1]).add(0.5), inside = step(0.2, f).mul(step(0, wx)).mul(step(wx, 1)).mul(step(0, wy)).mul(step(wy, 1)), g = texture(this.world, vec2(wx, wy)).level(sharp ? 0 : 2), big = unsquash(g.rgb.mul(g.rgb)); c.assign(mix(c, big.mul(0.9), g.a.mul(inside)))
    // the sun: a white disc, a corona, and light that runs over everything near it
    const m = dot(D, S).max(0), way = m.clamp(0, 1).acos(), ring = way.div(0.021); c.addAssign(vec3(1.0, 0.72, 0.42).mul(exp(way.mul(-7)).mul(0.24).add(exp(way.mul(-26)).mul(0.8)).add(exp(ring.sub(1).max(0).mul(-1.7)).mul(5))).mul(this.sunny)); if (sharp) c.addAssign(vec3(60, 48, 30).mul(smoothstep(1.06, 0.94, ring)).mul(this.sunny))
    return c
  }
  dome() {
    const m = new T.NodeMaterial(); Object.assign(m, { side: T.BackSide, depthWrite: false })
    m.fragmentNode = Fn(() => vec4(squash(this.colour(this.back(normalize(positionWorld.sub(cameraPosition)))).mul(this.stage.light.exposure)), 301))()
    const mesh = this.mesh = new T.Mesh(new T.SphereGeometry(300, 32, 20), m); mesh.frustumCulled = false; mesh.renderOrder = -3; mesh.name = 'sky'
    mesh.onBeforeRender = (_, __, camera) => { mesh.position.setFromMatrixPosition(camera.matrixWorld); mesh.updateMatrixWorld() }
    return mesh
  }
  // Stars never smaller than about two points of the screen: smaller ones blink when the view turns.
  stars() {
    const n = phone ? 1200 : 3400, at = new Float32Array(n * 3), look = new Float32Array(n * 4), axis = GALAXY, d = V(0, 0, 0); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < n; i++) {
      for (;;) { d.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); if (d.lengthSq() > 1 || d.lengthSq() < 0.05) continue; d.normalize(); if (d.angleTo(WORLD) < 0.49 || MOONS.some(m => d.angleTo(m.at) < m.r + 0.004) || d.angleTo(SUNWARD) < 0.12 || icy(d)) continue; if (rnd() < 0.4 + 0.6 * Math.exp(-(d.dot(axis) ** 2) * 14)) break }
      at.set([d.x, d.y, d.z], i * 3); const bright = 0.3 + 3.4 * rnd() ** 7, warm = rnd(); look.set([bright, ...(warm < 0.2 ? [1, 0.62, 0.32] : warm < 0.35 ? [1, 0.84, 0.55] : warm < 0.7 ? [0.55, 0.76, 1] : [0.88, 0.94, 1])], i * 4)
    }
    const g = new T.InstancedBufferGeometry(), quad = new T.PlaneGeometry(2, 2); g.setAttribute('position', quad.attributes.position); g.setIndex(quad.index); g.setAttribute('place', new T.InstancedBufferAttribute(at, 3)); g.setAttribute('look', new T.InstancedBufferAttribute(look, 4)); g.instanceCount = n
    const m = new T.NodeMaterial(), W0 = attribute('place', 'vec3'), c = this.turn.x, s = this.turn.y, W = vec3(W0.x.mul(c).sub(W0.y.mul(s)), W0.x.mul(s).add(W0.y.mul(c)), W0.z), L = attribute('look', 'vec4'), C = varying(L), P = varying(positionGeometry.xy)
    m.vertexNode = Fn(() => { const c = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(W, 0)).add(vec4(0, 0, 0, 1))), size = L.x.mul(1.5).add(2.3).min(7.5).mul(screenSize.y.div(1080).max(0.62)); return vec4(c.xy.div(c.w).add(positionGeometry.xy.mul(size).mul(2).div(screenSize)).mul(c.w), c.w.mul(0.99999), c.w) })()
    Object.assign(m, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    m.fragmentNode = Fn(() => { const r = dot(P, P), g = exp(r.mul(-5.5)).add(exp(r.mul(-26)).mul(0.9)).sub(0.006).max(0); return vec4(mix(C.yzw, vec3(1), exp(r.mul(-14)).mul(0.6)).mul(C.x).mul(g).mul(this.rich).mul(1.15), 0) })()
    const mesh = this.starMesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -2; mesh.name = 'stars'; return mesh
  }
  noon(a) { this.turn.value.set(Math.cos(a), Math.sin(a)) }
}
