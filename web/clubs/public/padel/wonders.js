// SPDX-License-Identifier: Apache-2.0
// The things the whale sends into a rally, as they look: a jellyfish as wide as a door, bubbles that lift everybody, a pane that
// bursts and grows together again, and pearls. When each of them comes the match decides (rules.js, wild.js).
import * as T from 'three/webgpu'
import { Discard, Fn, abs, acos, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, cos, cross, dot, exp, faceDirection, float, fract, fwidth, length, max, min, mix, normalize, positionGeometry, positionWorld, pow, sin, smoothstep, sqrt, step, texture, varying, varyingProperty, vec2, vec3, vec4 } from 'three/tsl'
import { uniform, uniformArray } from '../engine/uniform.js'
import { MIRROR } from '../engine/built.js'
import { squash } from '../engine/light.js'
import { phone } from '../engine/load.js'
import { water } from './life.js'
const TAU = Math.PI * 2, { random, hypot } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), R = (a, b) => a + (b - a) * random()
const over = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }
// a line that never gets thinner than the eye can hold: what it loses in width it keeps in light
const thin = (d, half) => { const w = fwidth(d).max(1e-5), h = max(float(half), w.mul(0.62)); return clamp(h.sub(abs(d)).div(w).add(0.5), 0, 1).mul(float(half).div(h)) }
const live = (g, name, size, n) => { const a = new T.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(T.DynamicDrawUsage); g.setAttribute(name, a); return a }
const quads = n => { const g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); g.instanceCount = n; return g }
const rainbow = x => cos(vec3(0, 0.33, 0.67).add(x).mul(TAU)).mul(0.5).add(0.5)

// ==== THE JELLYFISH. The bell is as wide as the rules say (1.02 m), light runs through its canals with every beat, and where the
// ball strikes it gives way and rings.
const WIDE = 1.02, HIGH = 0.85, TOUCHES = 3
export class Medusa {
  constructor(light, sea, heaven) { Object.assign(this, { light, sea, heaven }); this.at = uniform(V(0, -9, 0)); this.t = uniform(0); this.on = uniform(0); this.sway = uniform(new T.Vector2()); this.touches = uniformArray(Array.from({ length: TOUCHES }, () => new T.Vector4(0, 1, 0, 99)), 'vec4'); this.dyes = uniformArray(Array.from({ length: TOUCHES }, () => new T.Vector4(1, 0.8, 0.4, 0)), 'vec4'); this.next = 0 }
  build() {
    const rows = phone ? 22 : 46, sides = phone ? 64 : 144, threads = phone ? 16 : 40, pos = [], idx = [], net = (o, a, b) => { for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const p = o + i * (b + 1) + j, q = p + b + 1; idx.push(p, q, p + 1, p + 1, q, q + 1) } }
    // what a corner is: angle; along: 0 to 1 the bell from the top to the rim, 1 to 2 the skin inside, 3 to 4 arms, 5 to 6 threads; across
    const sheet = (n, m, put) => { const o = pos.length / 3; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) pos.push(...put(i / n, j / m)); net(o, n, m) }
    sheet(phone ? 9 : 16, sides, (u, v) => [v * TAU, 1.0002 + u * 0.999, 0]); for (let k = 0; k < 5; k++) sheet(phone ? 24 : 52, 4, (u, v) => [k / 5 * TAU + 0.3, 3 + u, v * 2 - 1]); for (let k = 0; k < threads; k++) sheet(phone ? 14 : 30, 1, (u, v) => [(k + 0.5) / threads * TAU, 5 + u, v * 2 - 1]); sheet(rows, sides, (u, v) => [v * TAU, u, 0])
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const p = positionGeometry, t = this.t, ph = t.mul(1.9), grip = pow(sin(ph).mul(0.5).add(0.5).max(0), 2).mul(0.15)
    const bell = (a, u) => {
      const th = u.mul(1.74), lobe = cos(a.mul(16)), rim = smoothstep(0.74, 1, u), up = vec3(sin(th).mul(cos(a)), cos(th), sin(th).mul(sin(a))), out = float(0).toVar()
      for (let i = 0; i < TOUCHES; i++) { const o = this.touches.element(i), d = acos(dot(up, o.xyz).clamp(-0.999, 0.999)), age = o.w; out.addAssign(exp(age.mul(-2.1)).mul(sin(age.mul(17).sub(d.mul(4.2)))).mul(exp(d.mul(-0.75))).mul(smoothstep(0, 0.05, age)).mul(0.12).sub(exp(d.mul(d).mul(-4.5)).mul(exp(age.mul(-8))).mul(0.34))) }
      const r = sin(th).mul(WIDE).mul(grip.mul(smoothstep(0.25, 1, u)).oneMinus()).mul(lobe.mul(0.02).mul(rim).add(1)), y = cos(th).mul(HIGH).mul(grip.mul(0.5).add(1)).add(lobe.mul(0.028).mul(rim)); return vec3(cos(a).mul(r), y, sin(a).mul(r)).add(up.mul(out))
    }
    const N0 = varyingProperty('vec3', 'jellyN'), L = varying(p), out = Fn(() => {
      const a = p.x, al = p.y, across = p.z, skin = step(al, 1.0001), inner = step(1.0001, al).mul(step(al, 2.5)), arm = step(2.5, al).mul(step(al, 4.5)), w = al.sub(1).clamp(0, 1), u = mix(al.min(1), w.mul(0.9).oneMinus(), inner).toVar(), slim = mix(float(1), float(0.87), smoothstep(0, 0.3, w).mul(inner))
      const here = bell(a, u).toVar(), da = bell(a.add(0.02), u).sub(here), du = bell(a, u.add(0.012)).sub(here).add(vec3(cos(a), 0, sin(a)).mul(1e-5)), n = normalize(cross(da, du).negate().add(vec3(0, 1e-5, 0))), dome = here.mul(slim).sub(vec3(0, 0.03, 0).mul(inner))
      // four times slower than the bell the arms follow it, with frills at both edges
      const s = al.sub(3).clamp(0, 1), drift = sin(ph.sub(s.mul(4.2)).add(a.mul(3))).mul(s).mul(0.16), q = s.mul(0.1).add(0.12), wide = float(1).sub(s.mul(0.78)).mul(0.13), ruffle = sin(s.mul(46).add(a.mul(5)).sub(ph.mul(0.8))).mul(0.055).mul(across.mul(across)).mul(s.mul(-0.6).add(1)), side = vec3(sin(a), 0, cos(a).negate()), armP = vec3(cos(a).mul(q).add(drift), s.mul(-1.78).add(0.36), sin(a).mul(q).add(drift.mul(0.6))).add(side.mul(across).mul(wide)).add(vec3(cos(a), 0.4, sin(a)).mul(ruffle))
      const k = al.sub(5).clamp(0, 1), rim = bell(a, float(0.985)), sw = sin(ph.sub(k.mul(5.2)).add(a.mul(2))).mul(k).mul(0.2), at = rim.add(vec3(cos(a).mul(k.mul(-0.2)).add(sw), k.mul(-2.5), sin(a).mul(k.mul(-0.2)).add(sw.mul(0.7)))), toEye = cameraPosition.sub(this.at).sub(at), far = length(toEye), flat = normalize(vec3(toEye.z, 0, toEye.x.negate())), line = at.add(flat.mul(across).mul(max(float(0.0065), far.mul(0.0008))))
      N0.assign(mix(n, normalize(vec3(cos(a), 0.2, sin(a)).add(side.mul(ruffle.mul(6)))), step(2.5, al))); const all = mix(mix(dome, armP, arm), line, step(4.5, al)); return all.add(vec3(this.sway.x, 0, this.sway.y).mul(all.y.min(0.2).sub(0.2).abs().pow(1.4))).add(this.at)
    })()
    const look = deep => Fn(() => {
      const P = positionWorld, al = L.y, a = L.x; if (deep) Discard(P.y.greaterThan(0.01)); const Vw = normalize(cameraPosition.sub(P)), N = normalize(N0).mul(faceDirection), nv = abs(dot(N, Vw)), f = nv.oneMinus().toVar(), skin = step(al, 1.0001), inner = step(1.0001, al).mul(step(al, 2.5)), arm = step(2.5, al).mul(step(al, 4.5)), line = step(4.5, al), u = al.clamp(0, 1), pat = (q, s) => texture(this.sea.pattern, q.mul(s))
      // four horseshoes shine through the top; canals run from them to the rim and branch on the way
      const fold = fract(a.div(TAU).mul(4)).sub(0.5).mul(TAU / 4), c = vec2(cos(fold), sin(fold)).mul(u).sub(vec2(0.33, 0)), rd = length(c.mul(vec2(1, 1.1))), wob = pat(vec2(a.mul(0.16), u.mul(0.5)), 1).b, shoe = exp(pow(abs(rd.sub(0.13).add(wob.sub(0.5).mul(0.03)).div(0.034)), 2).negate()).mul(smoothstep(-0.13, -0.045, c.x)), heart = exp(u.mul(u).mul(-46))
      const ring = u.mul(1.74).sin().mul(WIDE), spoke = (n, half, from) => thin(abs(fract(a.div(TAU).mul(n).add(wob.sub(0.5).mul(0.22))).sub(0.5)).mul(TAU / n).mul(ring), half).mul(smoothstep(from, from + 0.12, u)), canals = spoke(16, 0.007, 0.36).add(spoke(48, 0.0035, 0.66).mul(0.8)).add(thin(u.sub(0.955).mul(1.7), 0.008)), veil = pat(vec2(a.mul(0.5), u.mul(1.6)), 0.8).b
      const lobe = cos(a.mul(16)).mul(0.5).add(0.5).max(0), beads = pow(lobe, 14).mul(smoothstep(0.93, 0.965, u)).mul(smoothstep(1.0, 0.985, u)), comb = pow(abs(cos(a.mul(4))), 90).mul(smoothstep(0.22, 0.4, u)).mul(smoothstep(0.93, 0.8, u)), scale = pow(abs(sin(u.mul(92))), 2), run = exp(pow(abs(u.sub(fract(t.mul(0.302)).mul(1.5))), 2).mul(-34))
      const rays = rainbow(u.mul(1.6).sub(t.mul(0.55))), blue = vec3(0.1, 0.42, 1), cyan = vec3(0.24, 0.9, 1.05), rose = vec3(1.05, 0.3, 0.6), gold = vec3(1.2, 0.62, 0.3)
      const glow = blue.mul(0.055).add(blue.mul(pow(f, 1.4)).mul(0.34)).add(cyan.mul(pow(f, 4)).mul(0.75)).add(mix(rose, gold, wob).mul(shoe).mul(sin(ph).mul(0.25).add(0.95))).add(rose.mul(heart).mul(0.7)).add(cyan.mul(canals).mul(run.mul(1.2).add(0.34))).add(cyan.mul(beads).mul(1.7)).add(rays.mul(comb).mul(scale).mul(1.15)).add(blue.mul(veil.mul(veil)).mul(0.1)).add(blue.mul(run).mul(0.2)).toVar()
      // where the ball struck: a flash, and a ring of light that runs round the whole bell
      const n1 = normalize(P.sub(this.at).mul(vec3(1 / WIDE, 1 / HIGH, 1 / WIDE))); for (let i = 0; i < TOUCHES; i++) { const o = this.touches.element(i), d = acos(dot(n1, o.xyz).clamp(-0.999, 0.999)), w = d.sub(o.w.mul(3.1)); glow.addAssign(this.dyes.element(i).xyz.mul(exp(w.mul(w).mul(-22)).mul(exp(o.w.mul(-1.35))).mul(1.5).add(exp(d.mul(d).mul(-9)).mul(exp(o.w.mul(-4.5))).mul(2.6))).mul(canals.mul(1.5).add(veil).add(0.45))) }
      const inside = rose.mul(0.5).add(blue.mul(0.5)).mul(pow(f, 1.6).mul(0.42).add(0.045)).add(mix(rose, gold, 0.4).mul(run.mul(0.07))), s = al.sub(3).clamp(0, 1), frill = pat(vec2(s.mul(2.4), L.z.mul(0.11).add(a)), 1).b, arms = mix(vec3(1.1, 0.62, 0.66), rose.mul(0.7).add(blue.mul(0.3)), smoothstep(0, 0.6, s)).mul(pow(abs(L.z), 2).mul(0.75).add(0.16)).mul(frill.mul(1.2).add(0.25)).mul(s.mul(-0.82).add(1)), k = al.sub(5).clamp(0, 1), strings = cyan.mul(pow(sin(k.mul(70).sub(t.mul(5)).add(a.mul(9))).mul(0.5).add(0.5).max(0), 6).mul(1.1).add(0.16)).mul(k.mul(-0.9).add(1))
      const c0 = glow.mul(skin).add(inside.mul(inner)).add(arms.mul(arm)).add(strings.mul(line)).toVar(), wet = skin.mul(pow(f, 4).mul(0.75).add(0.03)), R1 = N.mul(dot(N, Vw).mul(2)).sub(Vw), body = skin.mul(0.3).add(inner.mul(0.2)).add(arm.mul(0.45)).add(line.mul(0.2))
      const cover = skin.mul(pow(f, 1.5).mul(0.42).add(0.13).add(shoe.mul(0.5)).add(canals.mul(0.12))).add(inner.mul(pow(f, 1.5).mul(0.3).add(0.09))).add(arm.mul(0.5).mul(s.mul(-0.7).add(1))).add(line.mul(0.35).mul(k.oneMinus())).clamp(0, 0.92)
      if (deep) { const w = water(P); return vec4(squash(c0.mul(w)).mul(this.on), cover.mul(w.y).mul(this.on)) }
      const air = this.light.air(P, N); c0.addAssign(air.mul(vec3(0.3, 0.5, 0.75)).mul(body).mul(0.34)); c0.addAssign(this.heaven.at(normalize(vec3(R1.x, abs(R1.y).add(0.02), R1.z)), float(0.08)).add(this.light.seen(P, R1, float(0.06)).mul(0.8)).mul(wet)); return vec4(squash(c0.mul(this.light.exposure)).mul(this.on), cover.mul(this.on))
    })()
    const make = (deep, order) => { const m = new T.NodeMaterial(); Object.assign(m, over, { side: T.DoubleSide, forceSinglePass: true }); m.positionNode = out; m.fragmentNode = look(deep); const q = new T.Mesh(g, m); q.frustumCulled = false; q.renderOrder = order; q.name = deep ? 'great jellyfish below' : 'great jellyfish'; q.visible = false; return q }
    this.mesh = make(false, 8.2); this.mesh.layers.enable(MIRROR); this.shade = make(true, 4.2); return this
  }
  // the ball strikes it at (x, y, z), a place of the world
  strike(x, y, z, hue) { const i = this.next, a = this.at.value, d = V((x - a.x) / WIDE, (y - a.y) / HIGH, (z - a.z) / WIDE).normalize(); this.next = (i + 1) % TOUCHES; this.touches.array[i].set(d.x, d.y, d.z, 0); this.dyes.array[i].set(...hue, 0) }
  update(dt, x, y, on) {
    const a = this.at.value, w = this.sway.value, k = 1 - Math.exp(-dt * 2.2); this.t.value += dt; if (dt > 0 && on > 0.01 && this.mesh.visible) { w.x += (Math.max(-0.4, Math.min(0.4, -(x - a.x) / dt * 0.16)) - w.x) * k } else w.set(0, 0)
    a.set(x, y, 0); this.on.value = on; for (const o of this.touches.array) o.w = Math.min(99, o.w + dt); this.mesh.visible = on > 0.004 && y > -1.2; this.shade.visible = on > 0.004
  }
}

// ==== BUBBLES. A skin of soap round a breath of air: the sky and the lamps in it, colours that swim, a small sun above and its
// picture below. Each is written once and rises by itself on the card.
export class Bubbles {
  constructor(light, sea, heaven) { Object.assign(this, { light, sea, heaven }); this.most = phone ? 110 : 320; this.next = 0; this.time = 0; this.clock = uniform(0); this.last = -99 }
  build() {
    const n = this.most, g = quads(n), begin = attribute('begin', 'vec4'), how = attribute('how', 'vec4'); this.begin = live(g, 'begin', 4, n); this.how = live(g, 'how', 4, n); for (let i = 0; i < n; i++) this.begin.array[i * 4 + 3] = -99
    const age = this.clock.sub(begin.w), u = age.div(how.z.max(0.05)), on = step(0, age).mul(step(u, 1)), seed = how.w.mul(40), r0 = how.x, wob = sin(age.mul(float(4.4).sub(r0.mul(9))).add(seed)).mul(r0.mul(0.55).add(0.05)), pos = vec3(begin.x.add(wob), begin.y.add(how.y.mul(age)).add(how.y.mul(age.mul(age)).mul(0.05)), begin.z.add(cos(age.mul(3.1).add(seed)).mul(r0.mul(0.4).add(0.03)))), end = smoothstep(0.97, 1, u), m = new T.NodeMaterial(); Object.assign(m, over)
    const at = varying(positionGeometry.xy), S = varying(how.w), A = varying(age), E = varying(end), Y = varying(pos), soft = varying(float(1))
    m.vertexNode = Fn(() => { const c = cameraViewMatrix.mul(vec4(pos, 1)).toVar(), far = c.z.negate(), born = smoothstep(0, 0.22, age), r = r0.mul(born).mul(end.mul(0.3).add(1)).mul(age.mul(0.05).add(1)), real = max(r, far.mul(0.0014)), quake = sin(age.mul(11).add(seed)).mul(0.05).mul(exp(age.mul(-1.2)).mul(2).add(0.6)); soft.assign(r.div(real)); return cameraProjectionMatrix.mul(c.add(vec4(positionGeometry.xy.mul(vec2(quake.add(1), quake.oneMinus())).mul(real).mul(on), 0, 0))) })()
    m.fragmentNode = Fn(() => {
      const r2 = dot(at, at).toVar(); Discard(r2.greaterThan(1)); const z = sqrt(r2.oneMinus().max(0)), M = cameraViewMatrix, right = vec3(M[0].x, M[1].x, M[2].x), up = vec3(M[0].y, M[1].y, M[2].y), Vw = normalize(cameraPosition.sub(Y)), N = normalize(right.mul(at.x).add(up.mul(at.y)).add(Vw.mul(z))), N2 = normalize(right.mul(at.x.negate()).add(up.mul(at.y.negate())).add(Vw.mul(z))), rim = pow(z.oneMinus(), 1.7), edge = smoothstep(1, float(1).sub(fwidth(r2).mul(1.4).max(0.02)), r2)
      const R1 = N.mul(z.mul(2)).sub(Vw), swim = texture(this.sea.pattern, at.mul(0.17).add(vec2(S.mul(7), S.mul(3).add(A.mul(0.045))))).b, thick = swim.mul(1.5).add(N.y.mul(0.55)).add(z.mul(0.9)).add(S), film = rainbow(thick).mul(0.75).add(0.2), air = this.light.air(Y, N), env = this.heaven.at(normalize(vec3(R1.x, abs(R1.y).add(0.02), R1.z)), float(0.05)).add(this.light.seen(Y, R1, float(0.04)).mul(0.8))
      const lampAt = (n, k) => pow(dot(n, normalize(vec3(0.16, 0.95, 0.27).add(Vw))).clamp(), k), sun = lampAt(N, 260).mul(3.4).add(lampAt(N2, 120).mul(0.9)), below = vec3(0.12, 0.8, 0.9).mul(exp(A.mul(-1.1)).mul(0.5).add(0.1)).mul(smoothstep(-0.1, -0.9, at.y)).mul(rim)
      const c = env.mul(rim.mul(0.85).add(0.05)).add(film.mul(rim.mul(1.1).add(0.035)).mul(air.mul(0.9).add(0.17))).add(vec3(1, 0.9, 0.76).mul(sun)).add(below), a = rim.mul(0.34).add(0.02), k = edge.mul(E.oneMinus()).mul(soft); return vec4(squash(c.mul(this.light.exposure)).mul(k), a.mul(k))
    })(); const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 8.6; mesh.name = 'bubbles'; mesh.visible = false; return mesh
  }
  put(x, y, z, r, rise, life) { const i = this.next * 4; this.begin.array.set([x, y, z, this.time], i); this.how.array.set([r, rise, life, random()], i); this.next = (this.next + 1) % this.most; this.last = this.time + life; this.fresh = true }
  update(dt) { this.time += dt; this.clock.value = this.time; this.mesh.visible = this.time < this.last + 0.1; if (this.fresh) { this.begin.needsUpdate = this.how.needsUpdate = true; this.fresh = false } }
}

// ==== A PANE THAT BURSTS. Cracks run out from the place that was struck; every shard flies, falls on the deck and lies there; then
// time runs backwards for the glass, and it is whole again, with light in its seams for a moment.
const SPOKES = phone ? 11 : 17, RINGS = phone ? 5 : 8, SHARDS = (SPOKES + 4) * RINGS
export class Shards {
  constructor(light, heaven) { Object.assign(this, { light, heaven }); this.tau = uniform(0); this.heal = uniform(0); this.age = 99; this.glow = uniform(V(1, 0.5, 0.2)) }
  build() {
    const n = SHARDS * 4, g = new T.BufferGeometry(), idx = [], make = (name, k) => { const a = new T.BufferAttribute(new Float32Array(n * k), k).setUsage(T.DynamicDrawUsage); g.setAttribute(name, a); return a }; this.pos = make('position', 3); this.mid = make('mid', 4); this.fling = make('fling', 4); this.rim = make('rim', 3); for (let i = 0; i < SHARDS; i++) { const o = i * 4; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) } g.setIndex(idx)
    const m = new T.NodeMaterial(); Object.assign(m, over, { side: T.DoubleSide, forceSinglePass: true }); const p = positionGeometry, C = attribute('mid', 'vec4'), F = attribute('fling', 'vec4'), t = this.tau, tf = min(t, C.w), slide = min(t, C.w.add(0.22)), seed = F.w, axis = normalize(vec3(sin(seed.mul(91)), cos(seed.mul(57)), sin(seed.mul(23)).mul(0.6))), turn = tf.mul(seed.mul(9).add(4)), rest = smoothstep(0, 0.2, t.sub(C.w)).mul(0.86)
    const spin = v => { const s = sin(turn), c = cos(turn), a = v.mul(c).add(cross(axis, v).mul(s)).add(axis.mul(dot(axis, v).mul(c.oneMinus()))); return a.mul(vec3(1, rest.oneMinus(), 1)) }
    m.positionNode = C.xyz.add(spin(p.sub(C.xyz))).add(vec3(F.x.mul(slide), F.y.mul(tf).sub(tf.mul(tf).mul(4.9)), F.z.mul(slide))); const N0 = varying(mix(spin(vec3(0, 0, 1)), vec3(0, 1, 0), rest)), E = varying(attribute('rim', 'vec3')), T1 = varying(seed)
    m.fragmentNode = Fn(() => {
      const P = positionWorld, Vw = normalize(cameraPosition.sub(P)), N = normalize(N0).mul(faceDirection), nv = abs(dot(N, Vw)).clamp(0.02, 1), f = pow(nv.oneMinus(), 4).mul(0.9).add(0.08), R1 = N.mul(dot(N, Vw).mul(2)).sub(Vw), env = this.heaven.at(normalize(vec3(R1.x, abs(R1.y).add(0.02), R1.z)), float(0.04)).add(this.light.seen(P, R1, float(0.03)).mul(0.8)), d = min(min(E.x, E.x.oneMinus()), min(E.y, E.y.oneMinus())), apart = smoothstep(0, 0.1, this.tau), edge = thin(d, 0.03).mul(apart), seam = thin(d, 0.012), air = this.light.air(P, N), sun = pow(dot(R1, normalize(vec3(0.16, 0.95, 0.27))).clamp(), 60).mul(1.9)
      const c = env.mul(f).add(vec3(0.3, 0.95, 0.78).mul(edge).mul(air.mul(1.3).add(0.16))).add(vec3(1, 0.92, 0.8).mul(sun)).add(this.glow.mul(seam.mul(0.85).add(0.03)).mul(this.heal).mul(E.z)), a = f.mul(0.7).add(edge.mul(0.55)).add(0.05).mul(apart.mul(0.75).add(0.25)).min(0.9); return vec4(squash(c.mul(this.light.exposure)), a)
    })(); const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 7.2; mesh.name = 'shards'; mesh.visible = false; mesh.layers.enable(MIRROR); return mesh
  }
  // x: the middle of the pane; side: which wall (z = side * 10); hx, hy: where it was struck
  burst(x, side, hx, hy) {
    const x0 = x - 0.99, x1 = x + 0.99, y0 = 0.03, y1 = 3, Z = side * 10.06, all = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([a, b]) => Math.atan2(b - hy, a - hx)); for (let j = 0; j < SPOKES; j++) all.push((j + R(0.15, 0.85)) / SPOKES * TAU - Math.PI); all.sort((a, b) => a - b); const N = all.length
    const reach = a => { const c = Math.cos(a), s = Math.sin(a), u = Math.abs(c) < 1e-6 ? 1e9 : ((c > 0 ? x1 : x0) - hx) / c, v = Math.abs(s) < 1e-6 ? 1e9 : ((s > 0 ? y1 : y0) - hy) / s; return Math.min(u, v) }
    const pts = []; for (let i = 0; i <= RINGS; i++) for (let j = 0; j < N; j++) { const a = all[j], u = i === 0 ? 0.0 : i === RINGS ? 1 : ((i + R(-0.3, 0.3)) / RINGS) ** 1.55, l = reach(a) * u; pts.push([hx + Math.cos(a) * l, hy + Math.sin(a) * l]) }
    let k = 0; for (let i = 0; i < RINGS; i++) for (let j = 0; j < N; j++, k++) {
      const q = (j + 1) % N, c = [pts[i * N + j], pts[i * N + q], pts[(i + 1) * N + j], pts[(i + 1) * N + q]], mx = (c[0][0] + c[1][0] + c[2][0] + c[3][0]) / 4, my = (c[0][1] + c[1][1] + c[2][1] + c[3][1]) / 4, d = hypot(mx - hx, my - hy), near = Math.exp(-d * 1.15), vz = side * (1.4 + near * R(7, 15) + R(0, 1.6)), vx = (mx - hx) * R(1.2, 3.4) + R(-0.6, 0.6), vy = (my - hy) * R(0.6, 1.8) + R(0.2, 2.6) * (0.4 + near), th = (vy + Math.sqrt(vy * vy + 19.6 * (my + 0.03))) / 9.8, seed = random()
      c.forEach(([a, b], e) => { const o = k * 4 + e; this.pos.array.set([a, b, Z], o * 3); this.mid.array.set([mx, my, Z, th], o * 4); this.fling.array.set([vx, vy, vz, seed], o * 4); this.rim.array.set([e % 2, e >> 1, near * 0.6 + 0.4], o * 3) })
    }
    for (const a of [this.pos, this.mid, this.fling, this.rim]) a.needsUpdate = true; this.age = 0; this.mesh.visible = true; this.x = x; this.side = side
  }
  // returns 1 while the pane itself is not there
  update(dt) {
    const t = this.age += dt, back = 2.75, whole = 3.65; if (t > whole + 0.9) { this.mesh.visible = false; return 0 } const u = Math.max(0, Math.min(1, (t - back) / (whole - back))), e = u * u * (3 - 2 * u); this.tau.value = Math.min(t, 1.9) * (1 - e); this.heal.value = t < back ? Math.exp(-t * 7) * 1.6 : t < whole ? e * 1.3 : 1.3 * Math.exp(-(t - whole) * 6.5); if (t >= whole) this.tau.value = 0; return t < whole ? 1 : 0
  }
}

// ==== PEARLS: up to four, one for each player. Mother of pearl, lit from inside; the ones that grew burn blue.
export class Pearls {
  constructor(light, sea, heaven) { Object.assign(this, { light, sea, heaven }); this.time = uniform(0) }
  build() {
    const s = new T.SphereGeometry(1, phone ? 18 : 30, phone ? 12 : 20), g = new T.InstancedBufferGeometry(); g.index = s.index; g.setAttribute('position', s.attributes.position); g.instanceCount = 4; this.at = live(g, 'at', 4, 4); this.how = live(g, 'how', 4, 4); const A = attribute('at', 'vec4'), H = varying(attribute('how', 'vec4')), N0 = varying(positionGeometry), m = new T.NodeMaterial(); m.positionNode = A.xyz.add(positionGeometry.mul(A.w))
    m.fragmentNode = Fn(() => { const P = positionWorld, N = normalize(N0), Vw = normalize(cameraPosition.sub(P)), nv = dot(N, Vw).clamp(0.02, 1), t = this.time, swirl = texture(this.sea.pattern, vec2(N.x.atan(N.z).div(TAU).add(t.mul(0.05)), N.y.mul(0.3))).b, film = rainbow(nv.mul(1.1).add(swirl.mul(0.7)).add(t.mul(0.08))), R1 = N.mul(nv.mul(2)).sub(Vw), env = this.heaven.at(normalize(vec3(R1.x, abs(R1.y).add(0.02), R1.z)), float(0.1)).add(this.light.seen(P, R1, float(0.08)).mul(0.8)), skin = mix(vec3(1, 0.9, 0.84), film, 0.42), air = this.light.air(P, N), spark = pow(dot(N, normalize(Vw.add(vec3(0.3, 0.9, 0.3)))).clamp(), 90).mul(1.6)
      const c = mix(skin, H.xyz, 0.6).mul(air.mul(0.75).add(0.2)).add(env.mul(pow(nv.oneMinus(), 4).mul(0.9).add(0.08))).add(H.xyz.mul(film.mul(0.5).add(0.6)).mul(pow(nv, 2).mul(0.35).add(0.5)).mul(sin(t.mul(5)).mul(0.12).add(1))).add(spark); return vec4(squash(c.mul(this.light.exposure)), length(P.sub(cameraPosition)).add(1)) })()
    const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'pearls'; mesh.visible = false; mesh.layers.enable(MIRROR); return mesh
  }
  set(i, x, y, z, r, hue) { this.at.array.set([x, y, z, r], i * 4); this.how.array.set([...hue, 0], i * 4) }
  update(dt, any) { this.time.value += dt; this.mesh.visible = any; if (any) this.at.needsUpdate = this.how.needsUpdate = true }
}
