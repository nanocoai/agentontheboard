// SPDX-License-Identifier: Apache-2.0
// The sea round the club. Eight long waves (the same sum in JavaScript and in the shader); forty short ones run in a small
// repeating picture that is worked out again every frame; and round the court a real wave field answers to everything that
// touches the water and makes the living light in it. Whatever is too fine for a pixel becomes roughness, never sparkle.
import * as T from 'three/webgpu'
import { Fn, log2, Loop, abs, cameraPosition, cameraViewMatrix, clamp, cos, dFdx, dFdy, dot, exp, float, floor, fract, length, max, min, mix, normalize, positionGeometry, positionWorld, pow, reflect, screenUV, select, sin, smoothstep, sqrt, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform, uniformArray } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { lum, squash, unsquash } from '../engine/light.js'
import { Sheet, cells, early, heap, paint } from './heaven.js'
import { splatter } from './deep.js'
import { lean, moved, unmoved, unturned } from './lean.js'

const TAU = Math.PI * 2
//             length height towards(rad, 0 = +z) start
const SWELL = [[47, 0.42, 0.35, 0], [31, 0.29, -0.3, 1.3], [19.5, 0.175, 0.95, 4.1], [12.6, 0.112, -0.75, 2.2], [8.2, 0.072, 0.2, 5.2], [5.4, 0.048, 1.3, 0.6], [3.5, 0.031, -0.5, 3.3], [2.3, 0.02, 0.8, 1.9]].map(([l, a, d, p]) => { const k = TAU / l; return { k, a, w: Math.sqrt(9.81 * k) * 0.8, x: Math.sin(d), z: Math.cos(d), p, s: k * a } })
export const N = phone ? 256 : 512, WIDE = 44            // the field that answers: points along one side, metres
const TOUCH = phone ? 16 : 28

export class Water {
  constructor(light, heaven) {
    Object.assign(this, { light, heaven, time: 0, touches: [], mid: new T.Vector2(), moved: new T.Vector2() })
    this.t = uniform(0); this.sea = uniform(1); this.level = uniform(-0.75); this.mirrorY = uniform(0); this.focal = uniform(1.37) // where it stands; how much the lens enlarges
    this.edgeAt = texture(blank()); this.edgeOn = uniform(1); this.edgeHue = uniform(new T.Vector3(0.3, 0.8, 1)) // how far the deck is from every point of the water, and the light under its rim
    this.centre = uniform(new T.Vector2()); this.shift = uniform(new T.Vector2()); this.dt = uniform(1 / 60); this.first = uniform(1)
    this.aim = uniform(new T.Vector2(1, 0)); this.foot = uniform(new T.Vector2()); this.grow = uniform(1)
    this.moonlight = uniform(new T.Vector3(1.0, 0.86, 0.66)); this.lamp = uniform(new T.Vector3(0, -50, 0)); this.lampHue = uniform(new T.Vector3())
    this.boom = uniform(new T.Vector4(0, 0, 0, 0)) // the ring wave of the great splash: how far out, how high, how much foam
    this.milk = uniform(0); this.wave = uniform(new T.Vector4(0, 0, -1, 0)) // the whole sea lights up; a front of light that runs out: x, z, radius, strength
    this.ring = uniform(new T.Vector4(0, 0, -1, 0)); this.ringHue = uniform(new T.Vector3(1, 0.4, 0.5)); this.cold = uniform(new T.Vector3(0.0, 0.42, 1.0)); this.hot = uniform(new T.Vector3(0.32, 1.0, 0.86))
    this.glim = uniformArray(Array.from({ length: 11 }, () => new T.Vector4(0, 0, 1, 0)), 'vec4'); this.glimHue = uniformArray(Array.from({ length: 11 }, () => new T.Vector4()), 'vec4'); this.lens = uniform(new T.Vector2(6, 0.3))
    this.one = uniformArray(Array.from({ length: TOUCH }, () => new T.Vector4(0, 0, 0, 0)), 'vec4'); this.two = uniformArray(Array.from({ length: TOUCH }, () => new T.Vector4(0.001, 0, 0, 0)), 'vec4')
  }
  // ---- the sum of the long waves for the rules: where a point of the still sea is now
  push(x, z) { let dx = 0, dz = 0, y = 0, sx = 0, sz = 0, j = 0; const sea = this.sea.value; for (const w of SWELL) { const a = (x * w.x + z * w.z) * w.k - this.time * w.w + w.p, c = Math.cos(a) * w.a * sea, s = Math.sin(a) * w.a * sea; dx += w.x * c; dz += w.z * c; y += s; sx += w.x * c * w.k; sz += w.z * c * w.k; j += s * w.k } return { dx, dz, y, sx: sx / (1 - j), sz: sz / (1 - j) } }
  // ... and how high the water stands over a place of the world. q: that place in the still sea, where the field lives.
  at(x, z) { let qx = x, qz = z, d; for (let i = 0; i < 4; i++) { d = this.push(qx, qz); qx = x - d.dx; qz = z - d.dz } d = this.push(qx, qz); return { y: d.y, sx: d.sx, sz: d.sz, qx, qz } }
  // Something touches the water: from a to b, so wide. push (m/s, down is negative), light, foam. Places of the world.
  touch(ax, az, bx, bz, wide, push, glow, foam = 0) { if (this.touches.length >= 200) return; const a = this.at(ax, az), b = ax === bx && az === bz ? a : this.at(bx, bz); this.touches.push([a.qx, a.qz, b.qx, b.qz, wide, push, glow, foam]) }

  build(renderer) {
    this.renderer = renderer; this.splat = splatter(renderer)
    // R: foam like torn lace. G: small living things, large and small dots. B: threads and clouds of them. A: gusts.
    this.pattern = paint(renderer, 1024, 1024, q0 => { const q = q0.toVar(), bend = vec2(heap(q, 6, 4), heap(q.add(vec2(0.31, 0.57)), 6, 4)).sub(0.5), w = q.add(bend.mul(0.06)).toVar(), a = cells(w, 9), c = cells(w.add(vec2(0.4, 0.2)), 23), lace = max(smoothstep(0.2, 0.02, a.y.sub(a.x)), smoothstep(0.26, 0.02, c.y.sub(c.x)).mul(0.75)).mul(heap(q, 14, 4).mul(0.9).add(0.45)), e = cells(q, 26).x, g = cells(q.add(vec2(0.17, 0.33)), 61).x; return vec4(lace.clamp(), smoothstep(0.24, 0.02, e).add(smoothstep(0.3, 0.05, g).mul(0.6)).clamp(), smoothstep(0.32, 0.72, heap(w, 7, 6, 0.58)), smoothstep(0.34, 0.66, heap(q, 4, 4))) }, { type: T.UnsignedByteType, sharp: 12 })
    this.buildFine(renderer); this.buildField(renderer)
    this.under = texture(blank()); this.mirrored = texture(blank()) // set by whoever draws them
    this.hasUnder = uniform(0); this.hasMirror = uniform(0); this.boatFar = uniform(5)
    return this.mesh = this.surface()
  }
  // Forty short waves of wind in a square that repeats: R, G slope, B slope squared (what a pixel loses is roughness), A height
  buildFine(renderer) {
    const size = phone ? 256 : 512, target = this.fineTarget = new T.RenderTarget(size, size, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: phone ? 4 : 16 }), material = new T.NodeMaterial(), SIDE = this.side = 7.4
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, list = [], n = phone ? 26 : 44
    for (let i = 0; i < n; i++) { const f = 3 * 15 ** (i / (n - 1)), a = (rnd() + rnd() + rnd() - 1.5) * 1.15 + 0.25; let x = Math.round(Math.sin(a) * f), z = Math.round(Math.cos(a) * f); if (!x && !z) z = 1; const k = Math.hypot(x, z) * TAU / SIDE; list.push({ x, z, k, w: Math.sqrt(9.81 * k + 7.4e-5 * k ** 3) * 0.72, p: rnd() * TAU, s: 0.031 * (0.65 + rnd() * 0.7) * Math.sqrt(44 / n) }) }
    material.fragmentNode = Fn(() => { const q = screenUV.mul(TAU), s = vec2(0).toVar(), h = float(0).toVar(); for (const w of list) { const l = Math.hypot(w.x, w.z), a = q.x.mul(w.x).add(q.y.mul(w.z)).sub(this.t.mul(w.w)).add(w.p).toVar(); s.addAssign(vec2(w.x / l, w.z / l).mul(cos(a).mul(w.s))); h.addAssign(sin(a).mul(w.s / w.k)) } return vec4(s, dot(s, s), h) })()
    this.fineQuad = early(renderer, target, new Sheet(material)); this.fine = target.texture
  }
  // The field: R height, G speed, B light, A foam. Two pictures take turns. A third holds slopes, for smooth reflections.
  buildField(renderer) {
    const make = mips => new T.RenderTarget(N, N, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: mips, minFilter: mips ? T.LinearMipmapLinearFilter : T.LinearFilter, magFilter: T.LinearFilter, anisotropy: mips ? 8 : 1 })
    this.pair = [make(false), make(false)]; this.shown = make(true); this.turn = 0
    const prev = this.prev = texture(this.pair[0].texture), px = 1 / N, dx = WIDE / N, C = 1.75, dt = this.dt, m = new T.NodeMaterial()
    m.fragmentNode = Fn(() => {
      const at = screenUV.add(this.shift).toVar(), s = (x, y) => prev.sample(at.add(vec2(x * px, y * px))).level(0), c = s(0, 0).toVar(), n = s(0, -1).toVar(), e = s(1, 0).toVar(), S = s(0, 1).toVar(), w = s(-1, 0).toVar(), ne = s(1, -1), nw = s(-1, -1), se = s(1, 1), sw = s(-1, 1)
      const near4 = n.add(e).add(S).add(w), lap = near4.r.mul(4).add(ne.r).add(nw.r).add(se.r).add(sw.r).sub(c.r.mul(20)).div(6)
      const inside = smoothstep(0, 0.06, at.x).mul(smoothstep(1, 0.94, at.x)).mul(smoothstep(0, 0.06, at.y)).mul(smoothstep(1, 0.94, at.y))
      const v = c.g.add(lap.mul(C * C / dx / dx).mul(dt)).mul(exp(dt.mul(-0.55))).toVar(), soft = near4.g.mul(0.25), g = mix(c.b, near4.b.mul(0.25), 0.03).toVar(), f = mix(c.a, near4.a.mul(0.25), 0.04).toVar()
      v.assign(mix(v, soft, 0.05)) // the finest ripples die first
      const q = this.centre.add(screenUV.sub(0.5).mul(WIDE)), Q = uniformTouch(this, q); v.addAssign(Q.x.mul(this.first)); g.assign(max(g, g.mul(0.35).add(Q.y.mul(this.first)))); f.addAssign(Q.z.mul(this.first))
      v.subAssign(c.r.mul(abs(c.r)).mul(dt).mul(9)); const h = c.r.add(v.mul(dt)).mul(exp(dt.mul(-0.35)))
      // moving water wakes the light: a flash that falls quickly, then a long fading
      g.addAssign(smoothstep(0.3, 1.7, abs(v)).mul(dt).mul(4.2)); g.mulAssign(exp(dt.mul(g.mul(1.05).add(0.5)).negate())); f.mulAssign(exp(dt.mul(-0.42)))
      return vec4(h.mul(inside).clamp(-1.3, 1.5), v.mul(inside).clamp(-7, 7), g.mul(inside).clamp(0, 3.5), f.mul(inside).clamp(0, 1.6))
    })()
    this.stepQuad = early(renderer, this.pair[1], new Sheet(m))
    const state = this.state = texture(this.pair[1].texture), l = new T.NodeMaterial(), s = (x, y) => state.sample(screenUV.add(vec2(x * px, y * px))).level(0)
    l.fragmentNode = Fn(() => { const c = s(0, 0), e = s(1, 0).r, w = s(-1, 0).r, n = s(0, -1).r, S = s(0, 1).r, ne = s(1, -1).r, nw = s(-1, -1).r, se = s(1, 1).r, sw = s(-1, 1).r, k = 1 / (8 * dx); return vec4(ne.add(e.mul(2)).add(se).sub(nw).sub(w.mul(2)).sub(sw).mul(k), sw.add(S.mul(2)).add(se).sub(nw).sub(n.mul(2)).sub(ne).mul(k), c.b, c.a) })()
    this.showQuad = early(renderer, this.shown, new Sheet(l))
    for (const t of [...this.pair, this.shown]) { renderer.setRenderTarget(t); renderer.clear() } renderer.setRenderTarget(null)
  }
  // One frame. x, z: the middle of the field in the world. dt may be slow motion.
  update(dt, x, z) {
    const r = this.renderer, cell = WIDE / N; this.time += dt; this.t.value = this.time
    const q = this.at(x, z), nx = Math.round(q.qx / cell) * cell, nz = Math.round(q.qz / cell) * cell
    this.shift.value.set((nx - this.centre.value.x) / WIDE, (nz - this.centre.value.y) / WIDE); this.centre.value.set(nx, nz)
    const now = this.touches.splice(0, TOUCH); for (let i = 0; i < TOUCH; i++) { const o = now[i]; this.one.array[i].set(...(o ? o.slice(0, 4) : [1e4, 1e4, 1e4, 1e4])); this.two.array[i].set(...(o ? o.slice(4) : [0.001, 0, 0, 0])) }
    r.setRenderTarget(this.fineTarget); this.fineQuad.render(r)
    const steps = Math.max(1, Math.ceil(dt * 1.75 / cell / 0.62)); this.dt.value = dt / steps
    for (let i = 0; i < steps; i++) { this.first.value = i ? 0 : 1; if (i) this.shift.value.set(0, 0); this.prev.value = this.pair[this.turn].texture; this.turn ^= 1; r.setRenderTarget(this.pair[this.turn]); this.stepQuad.render(r) }
    this.state.value = this.pair[this.turn].texture; if (this.high) this.high.value = this.state.value
    r.setRenderTarget(this.shown); this.showQuad.render(r); r.setRenderTarget(null)
  }
  // Where the eye stands: the net of the surface is finest near it and wider in front of it.
  look(camera) { const d = lean.turn(camera.getWorldDirection(new T.Vector3())), l = Math.hypot(d.x, d.z) || 1, c = lean.move(camera.position.clone()); this.aim.value.set(d.x / l, d.z / l); this.foot.value.set(c.x, c.z); this.grow.value = Math.max(1, c.y / 5) }
  lace(q) { return texture(this.pattern, q.div(3.7)).level(1).b }
  field(q) { return q.sub(this.centre).div(WIDE).add(0.5) }

  surface() {
    const rings = phone ? 120 : 230, spokes = phone ? 200 : 420, R0 = 0.35, R1 = 1500, step1 = (R1 / R0) ** (1 / (rings - 1)), pos = new Float32Array((rings * (spokes + 1) + 1) * 3), idx = []
    // more spokes in front (towards +x of the net) than behind
    for (let i = 0; i < rings; i++) for (let j = 0; j <= spokes; j++) { const u = j / spokes * 2 - 1, a = Math.PI * (0.42 * u + 0.58 * u ** 5), o = (i * (spokes + 1) + j) * 3; pos[o] = Math.cos(a); pos[o + 1] = R0 * step1 ** i; pos[o + 2] = Math.sin(a) }
    const last = rings * (spokes + 1); for (let j = 0; j < spokes; j++) idx.push(last, j + 1, j)
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < spokes; j++) { const a = i * (spokes + 1) + j, b = a + spokes + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(idx)
    const material = new T.NodeMaterial(), p = positionGeometry, r = p.y.mul(this.grow), way = vec2(p.x.mul(this.aim.x).sub(p.z.mul(this.aim.y)), p.x.mul(this.aim.y).add(p.z.mul(this.aim.x))), Q = this.foot.add(way.mul(r)), gap = r.mul(step1 - 1).max(0.03), t = this.t, sea = this.sea
    // the ring wave of the great splash: metres from the body, height of the water there, how steep it is, how much foam lies on it
    const ringWave = q => { const o = q.sub(vec2(0, -1)), r = length(o).max(0.01), e = length(o.div(vec2(14, 43))).max(0.02), d = r.mul(float(1).sub(float(1).div(e))), x = d.sub(this.boom.x), h = this.boom.y.div(d.max(0).mul(0.022).add(1)), hill = (at, w) => { const k = x.sub(at).div(w); return exp(k.mul(k).negate()) }, a = hill(0, 3.4), b = hill(-6.4, 4.2), c = hill(-13, 3.8); return { y: h.mul(a.sub(b.mul(0.72)).add(c.mul(0.45))), slope: o.div(r).mul(h.mul(x.mul(-2 / (3.4 * 3.4)).mul(a).add(x.add(6.4).mul(2 * 0.72 / (4.2 * 4.2)).mul(b)).sub(x.add(13).mul(2 * 0.45 / (3.8 * 3.8)).mul(c)))), foam: this.boom.z.mul(smoothstep(4, -2, x)).mul(smoothstep(-34, -3, x).mul(0.55).add(hill(-1, 3).mul(0.6)).add(exp(d.max(0).mul(-0.09)).mul(0.6))) } }
    const high = this.high = texture(this.pair[0].texture)
    material.positionNode = Fn(() => {
      const q = Q.toVar(), x = float(0).toVar(), y = float(0).toVar(), z = float(0).toVar()
      for (const w of SWELL) { const keep = smoothstep(2.6, 6, float(TAU / w.k).div(gap)).mul(w.a).mul(sea), a = q.x.mul(w.k * w.x).add(q.y.mul(w.k * w.z)).sub(t.mul(w.w)).add(w.p).toVar(), c = cos(a).mul(keep); x.addAssign(c.mul(w.x)); z.addAssign(c.mul(w.z)); y.addAssign(sin(a).mul(keep)) }
      const f = this.field(q), on = step(0.01, f.x).mul(step(f.x, 0.99)).mul(step(0.01, f.y)).mul(step(f.y, 0.99))
      y.addAssign(high.sample(f).level(0).r.mul(on).mul(smoothstep(1.2, 0.35, gap))); y.addAssign(ringWave(q).y)
      return unmoved(vec3(q.x.add(x), y.add(this.level), q.y.add(z)))
    })()
    const q = varying(Q), { heaven, light } = this
    material.fragmentNode = Fn(() => {
      const P = moved(positionWorld).toVar(), to = moved(cameraPosition).sub(P), far = length(to).toVar(), V = to.div(far).toVar(), D = V.negate(), a = dFdx(q).toVar(), b = dFdy(q).toVar()
      const s = vec2(0).toVar(), fold = float(0).toVar(), lost = float(0).toVar(), lift = float(0).toVar()
      for (const w of SWELL) {
        const kx = w.k * w.x, kz = w.k * w.z, u = a.x.mul(kx).add(a.y.mul(kz)), v = b.x.mul(kx).add(b.y.mul(kz)), keep = exp(u.mul(u).add(v.mul(v)).mul(-0.42)).toVar(), h = q.x.mul(kx).add(q.y.mul(kz)).sub(t.mul(w.w)).add(w.p).toVar(), S = sin(h).mul(keep)
        s.addAssign(vec2(w.x, w.z).mul(cos(h).mul(keep).mul(w.s))); fold.addAssign(S.mul(w.s)); lift.addAssign(S.mul(w.a)); lost.addAssign(keep.mul(keep).oneMinus().mul(w.s * w.s * 0.5))
      }
      s.mulAssign(sea); fold.mulAssign(sea); lost.mulAssign(sea.mul(sea)); const tall = lift.mul(sea), boom = ringWave(q), boomFoam = boom.foam.min(0.84).toVar(); s.addAssign(boom.slope)
      // wind: the short waves, twice, in two sizes and two directions, stronger in gusts
      const pat = (at, size) => texture(this.pattern, at.div(size)), gust = pat(q.add(vec2(t.mul(0.9), t.mul(0.4))), 118).a.mul(0.75).add(pat(q.sub(vec2(t.mul(0.3), 0)), 43).a.mul(0.25)).mul(0.85).add(0.42).toVar()
      const short = (turn, size, gain) => { const c = Math.cos(turn), e = Math.sin(turn), at = vec2(q.x.mul(c).add(q.y.mul(e)), q.y.mul(c).sub(q.x.mul(e))).div(size), f = texture(this.fine, at), k = gust.mul(gain); s.addAssign(vec2(f.x.mul(c).sub(f.y.mul(e)), f.x.mul(e).add(f.y.mul(c))).mul(k)); lost.addAssign(f.z.sub(dot(f.xy, f.xy)).max(0).mul(k.mul(k))) }
      short(0.15, this.side, 1); short(-0.62, this.side * 0.31, 0.85)
      // the field around the boat
      const at = this.field(q).toVar(), inside = smoothstep(0.0, 0.05, at.x).mul(smoothstep(1, 0.95, at.x)).mul(smoothstep(0.0, 0.05, at.y)).mul(smoothstep(1, 0.95, at.y)).toVar(), F = texture(this.shown.texture, at).mul(inside).toVar()
      s.addAssign(F.xy); s.divAssign(fold.oneMinus().max(0.35))
      const rough = lost.add(0.0011).toVar(), sigma = sqrt(rough).toVar(), N0 = normalize(vec3(s.x.negate(), 1, s.y.negate())).toVar(), away = dot(N0, V), N1 = normalize(N0.add(V.mul(max(float(0.03).sub(away), 0)))).toVar(), nv = max(dot(N1, V), 0.03).toVar()
      // what the sky puts on it
      const fresnel = pow(nv.oneMinus(), exp(sigma.mul(-2.69)).mul(5)).div(pow(sigma, 1.5).mul(22.7).add(1)).mul(0.98).add(0.02).toVar(), R0v = reflect(D, N1).toVar(), R = normalize(vec3(R0v.x, abs(R0v.y).add(sigma.mul(0.42)), R0v.z)).toVar(), cone = max(sigma.mul(1.7), length(dFdx(R)).add(length(dFdy(R))).mul(0.8))
      const sky = heaven.over(R, cone).toVar(), view = cameraViewMatrix.mul(vec4(unturned(N1.sub(vec3(0, 1, 0))), 0)).xy
      // what stands over the water: the picture was drawn for a mirror at height mirrorY, the water lies at its own level. Lamps become long broken lines.
      const flip = vec2(screenUV.x.oneMinus(), screenUV.y).toVar(), drop = this.mirrorY.sub(this.level).mul(this.focal), rough0 = this.mirrored.sample(flip).level(3), away1 = rough0.a.div(rough0.a.min(1).max(0.02)).sub(1).max(far.add(2)), guess = this.mirrored.sample(flip.sub(vec2(0, drop.div(away1))).clamp(0.002, 0.998)).level(2), away2 = mix(away1, guess.a.div(guess.a.min(1).max(0.02)).sub(1).max(far.add(1)), step(0.3, guess.a)), part = away2.sub(far).div(away2).clamp(0.12, 1).toVar(), base = flip.sub(vec2(0, drop.div(away2))).add(vec2(view.x.negate(), view.y.negate()).mul(vec2(0.8, 1.15)).mul(part)).toVar(), long = sigma.mul(1.5).add(0.012).mul(part).min(0.16).toVar(), M = vec4(0).toVar()
      for (const [o, w] of [[-1.6, 0.07], [-1, 0.13], [-0.45, 0.19], [0, 0.22], [0.45, 0.19], [1, 0.13], [1.6, 0.07]]) { const one = this.mirrored.sample(base.add(vec2(0, long.mul(o))).clamp(0.002, 0.998)).level(log2(long.mul(210).max(1)).min(3.5)).toVar(); M.addAssign(vec4(one.rgb, one.a.div(far.add(2)).clamp()).mul(w)) }
      const there0 = M.a.toVar(); sky.assign(mix(sky, unsquash(M.rgb.div(there0.max(0.02)).min(0.985)).div(light.exposure), there0.mul(this.hasMirror)))
      // a bright thing small and far away: the share of the surface that turns towards it. Never narrower than the finest waves.
      const glint = (L, hue, soft) => { const H = normalize(V.add(L)), z = H.xz.negate().div(H.y.max(0.05)), e = z.sub(s), m2 = rough.add(soft), d = dot(e, e).div(m2), f = pow(dot(V, H).clamp().oneMinus(), 5).mul(0.98).add(0.02); return hue.mul(exp(d.mul(-0.5)).div(m2.mul(TAU))).mul(f).div(pow(H.y.max(0.1), 4).mul(4).mul(nv.max(0.09))) }
      const moon = heaven.moonAt, L = vec3(moon), road = glint(L, this.moonlight, float(0.0032)).mul(0.0088)
      const lampWay = this.lamp.sub(P), lampFar = dot(lampWay, lampWay).max(0.05), lampTo = lampWay.div(sqrt(lampFar)), warm = this.lampHue.div(lampFar)
      // light that comes back out of the water: the open sky, more where a crest is thin and stands before the light
      const thin = smoothstep(-0.25, 0.85, tall.add(fold.mul(0.6))), before = max(dot(normalize(vec3(D.x, 0, D.z)), normalize(vec3(moon.x, 0, moon.z))), 0), side = N0.y.oneMinus().mul(9).clamp(0, 1), body = light.above.mul(vec3(0.012, 0.05, 0.062)).add(vec3(0.0, 0.055, 0.05).mul(thin.mul(thin)).mul(before.mul(0.8).add(0.25)).mul(side.mul(0.8).add(0.3)).mul(light.fill)).toVar()
      body.addAssign(warm.mul(vec3(0.012, 0.03, 0.022)).mul(max(dot(N0, lampTo), 0)))
      // the living light: under the skin of the water, so it slides against it; near it falls apart into single sparks
      const slip = V.xz.negate().div(V.y.max(0.22)).mul(0.75).toVar(), lens = s.mul(-0.35), deepAt = d => this.field(q.add(slip.add(lens).mul(d))), g0 = F.z, g1 = texture(this.shown.texture, deepAt(0.16)).level(1.2).z.mul(inside), g2 = texture(this.shown.texture, deepAt(0.6)).level(3.4).z.mul(inside)
      const p1 = pat(q.add(slip.mul(0.12)), 1.7), p2 = pat(q.add(slip.mul(0.3)).add(vec2(0.7, 0.3)), 4.3), p3 = pat(vec2(q.x.mul(0.83).add(q.y.mul(0.56)), q.y.mul(0.83).sub(q.x.mul(0.56))), 19.3), p4 = pat(vec2(q.x.mul(0.36).sub(q.y.mul(0.93)), q.y.mul(0.36).add(q.x.mul(0.93))), 83), close = smoothstep(46, 9, far).toVar(), dots = p1.g.mul(0.75).add(p2.g.mul(0.5)), cloud = mix(p4.b.mul(0.62).add(mix(float(0.5), p3.b, smoothstep(150, 40, far)).mul(0.38)), p2.b.mul(0.6).add(p3.b.mul(0.4)), close).toVar()
      const veins = smoothstep(0.34, 0.78, mix(cloud, p1.b.mul(0.42).add(p2.b.mul(0.58)), close)).toVar(), live = (g, hot) => { const m = g.min(1.5), spark = smoothstep(m.oneMinus().max(0.02), m.oneMinus().max(0.02).add(0.3), dots.mul(0.72).add(veins.mul(0.3))).mul(m.min(1)), body = pow(m, 1.5).mul(veins.mul(1.1).add(0.14)), core = smoothstep(0.62, 1.5, m.mul(veins.mul(0.5).add(0.72))); return this.cold.mul(body.mul(0.46)).add(mix(this.cold, this.hot, 0.55).mul(spark.mul(1.05))).add(this.hot.mul(core.mul(core)).mul(1.15).mul(hot)) }
      const glow = live(g0.mul(0.85).add(g1.mul(0.2)), 1).add(this.cold.mul(vec3(1, 0.6, 0.85)).mul(pow(g1, 1.3).mul(0.1).add(pow(g2, 1.4).mul(0.12)))).toVar()
      const halo = vec3(0).toVar()
      for (let i = 0; i < 11; i++) { const o = this.glim.element(i), d = length(q.add(slip.add(lens.mul(2)).mul(0.5)).sub(o.xy)).div(o.z), k = exp(d.mul(d).mul(-1.6)).mul(0.62).add(exp(d.mul(-1.05)).mul(0.17)).mul(o.w); halo.addAssign(this.glimHue.element(i).xyz.mul(k)) }
      glow.addAssign(halo.mul(cloud.mul(0.7).add(0.62))); const lit0 = min(lum(halo).mul(1.6), 1); glow.addAssign(halo.mul(smoothstep(lit0.oneMinus().mul(0.8).add(0.1), lit0.oneMinus().mul(0.8).add(0.5), p1.g.add(p2.g.mul(0.5)))).mul(1.5))
      // far away the breaking crests glow by themselves, and later the whole sea
      const crest = smoothstep(0.2, 0.42, fold.add(cloud.sub(0.5).mul(0.22))).mul(cloud.mul(0.8).add(0.2)).mul(gust), front = length(q.sub(this.wave.xy)).sub(this.wave.z), ring = exp(front.mul(front).mul(-0.012)).add(smoothstep(4, -26, front).mul(0.35)).mul(this.wave.w).mul(step(0, this.wave.z)), all = this.milk.add(ring).toVar()
      glow.addAssign(this.cold.mul(crest).mul(0.13)); glow.addAssign(live(all.mul(cloud.mul(0.75).add(0.25)).mul(thin.mul(0.6).add(0.55)), 0.75))
      // a freed star: a thin wave of its light runs out, single sparks stay behind it for a moment
      const run = length(q.sub(this.ring.xy)).sub(this.ring.z).add(cloud.sub(0.5).mul(1.3)).toVar(), rim = exp(run.mul(run).mul(-2.4)).mul(this.ring.w).toVar(), tail = exp(min(run, 0).mul(0.42)).mul(smoothstep(0.5, -0.2, run)).mul(this.ring.w).min(1).toVar(), bright = smoothstep(tail.oneMinus().mul(0.8).add(0.2), tail.oneMinus().mul(0.8).add(0.55), dots.mul(0.8).add(veins.mul(0.12))).mul(tail)
      glow.addAssign(this.ringHue.mul(this.ringHue).mul(rim.mul(smoothstep(0.25, 0.8, cloud).mul(1.25).add(0.12)).mul(0.72).add(tail.mul(cloud).mul(0.1)))); glow.addAssign(this.ringHue.add(0.12).mul(bright).mul(1.05))
      // round the deck: a dark strip, the light under its rim in the water, torn foam that comes and goes
      const rimAt = this.edgeAt.sample(vec2(P.x.add(24).div(48), P.z.add(50).div(100))).r.mul(3).sub(0.6).toVar(), close0 = exp(rimAt.max(0).mul(-1.5)).mul(this.edgeOn).toVar(), lap = sin(t.mul(1.15).add(p4.b.mul(9)).add(q.x.mul(0.5)).add(q.y.mul(0.35))).mul(0.5).add(0.5)
      glow.addAssign(this.edgeHue.mul(vec3(0.5, 1, 1)).mul(close0.mul(close0).mul(0.42).add(exp(rimAt.max(0).mul(-0.42)).mul(this.edgeOn).mul(0.035))).mul(cloud.mul(0.8).add(0.5)).mul(thin.mul(0.5).add(0.6)))
      // foam: torn lace that dies away; the lamp, the sky and the light in the water shine on it
      const lace = p1.r.mul(0.5).add(p2.r.mul(0.42)).mul(p2.b.mul(1.1).add(0.3)).add(p1.b.mul(0.22)), much = F.w.add(smoothstep(0.34, 0.6, fold).mul(0.4)).add(smoothstep(lap.mul(0.55).add(0.14), 0, rimAt).mul(this.edgeOn).mul(0.75)).clamp(0, 1.3), foam = smoothstep(much.oneMinus().mul(0.9).max(0.12), much.oneMinus().mul(0.9).max(0.12).add(0.6), lace).mul(much.min(1)).mul(0.8).toVar()
      // the foam of the great splash: wide torn fields, seen from far away
      const torn = p3.b.mul(0.5).add(p2.b.mul(0.34)).add(p4.b.mul(0.3)).add(p1.r.mul(0.25)), wide = smoothstep(boomFoam.oneMinus().mul(0.62).add(0.26), boomFoam.oneMinus().mul(0.62).add(0.52), torn).mul(boomFoam.min(1)).toVar(); foam.assign(max(foam, wide.mul(0.95)))
      const lit = light.above.mul(0.55).add(light.ember.mul(wide).mul(0.3)).add(this.moonlight.mul(max(dot(N0, L), 0).mul(0.5).add(0.03))).add(warm.mul(max(dot(N0, lampTo), 0).mul(0.8).add(0.05))).add(glow.mul(0.9)).add(this.cold.mul(g1.mul(0.35)))
      // what swims below, or the wet half of the boat, seen through the skin
      const bend = view.mul(vec2(0.085, -0.085)).mul(float(5).div(far.add(2))), uv0 = screenUV.add(bend).clamp(0.002, 0.998), first = this.under.sample(uv0).level(0), ok = step(far.add(1), first.a), uvB = mix(screenUV, uv0, ok), S0 = this.under.sample(uvB).level(0), thick0 = S0.a.sub(1).sub(far).max(0), thick = thick0.mul(abs(D.y).div(sqrt(D.y.mul(D.y).mul(0.565).add(0.435)))).toVar(), there = step(0.5, S0.a).mul(step(far.add(1).sub(0.05), S0.a)), S1 = this.under.sample(uvB).level(thick.mul(0.26).add(0.4).clamp(0, 3)), seen = unsquash(S1.rgb).mul(exp(vec3(0.62, 0.13, 0.1).mul(thick).negate())).mul(there).mul(this.hasUnder)
      const c = mix(body.add(glow).add(seen), sky, fresnel).add(road).add(glint(lampTo, warm, float(0.004)).mul(0.055)).toVar()
      c.assign(mix(c, lit.mul(0.8), foam.mul(0.85)))
      // mist: the far sea ends in what stands over the horizon
      const bank = pat(q.add(vec2(t.mul(1.1), t.mul(0.5))), 420).b.mul(1.5).add(0.25), air = exp(pow(far.mul(bank.mul(0.55).add(0.45)).div(210), 1.3).negate()).oneMinus().toVar(); air.assign(max(air, exp(V.y.mul(-46)).mul(smoothstep(18, 110, far)).mul(bank.mul(0.6).add(0.2)).min(0.92))); c.assign(mix(c, heaven.rim(D), air))
      return vec4(squash(c.mul(light.exposure).max(0)), mix(far, this.lens.x.add(this.lens.x.mul(this.lens.y).mul(exp(far.sub(this.lens.x).max(0).div(this.lens.x.mul(-2.5))).oneMinus())), step(this.lens.x, far)).add(1))
    })()
    const mesh = new T.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.name = 'sea'; return mesh
  }
}
// All touches of this step at one point: speed, light, foam
const uniformTouch = (w, q) => { const sum = vec3(0).toVar(); Loop(TOUCH, ({ i }) => { const o = w.one.element(i), k = w.two.element(i), a = o.xy, b = o.zw.sub(a), p = q.sub(a), l = clamp(dot(p, b).div(dot(b, b).max(1e-6)), 0, 1), d = length(p.sub(b.mul(l))).div(k.x), e = smoothstep(1, 0, d).toVar(), torn = mix(float(1), w.lace(q).mul(1.9).add(0.1), smoothstep(0.7, 1.6, k.x)); sum.addAssign(vec3(k.y.mul(e.mul(e)).mul(torn), k.z.mul(e).mul(torn.mul(0.6).add(0.4)), k.w.mul(e).mul(torn))) }); return sum }
const blank = () => { const t = new T.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t }
