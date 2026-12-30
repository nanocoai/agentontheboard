// SPDX-License-Identifier: Apache-2.0
// Light around somebody: a ring on the floor, sparks that rise, small lightning, a galaxy with its own stars; and of the later shop
// hearts, code that rains, flames, a rainbow. Everything in here is
// light and nothing else: one mesh for all auras in the tower, and the card works out alone where every spark is (from the time and
// a few dice that each corner carries). A spark is never smaller than a dot of the picture; what it loses in size it loses in light,
// so nothing twinkles that should not. items.add('sparkles', …) comes here by itself.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cameraWorldMatrix, cos, cross, dot, exp, float, floor, fract, fwidth, int, length, max, min, mix, normalize, positionGeometry, pow, select, sign, sin, smoothstep, step, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform, uniformArray } from '../engine/uniform.js'
import { squash } from '../engine/light.js'
import { phone } from '../engine/load.js'
import { Herd, Stock } from './herd.js'
import { MIRROR } from './many.js'
import { FH } from './plan.js'
const TAU = Math.PI * 2, RING = 0, WALL = 1, RISE = 2, SPARK = 3, BOLT = 4, MIST = 5, STAR = 6, MOON = 7, KNOTS = 14, WIDE = 0.64
const GLYPH = 8, HEART = 9, FLAME = 10, BOW = 11, COLS = phone ? 10 : 14, ROWS = 11
// the signs of the rain, three dots wide and five high, line by line from above: 0 1 7 2 { } < > ; + = x
const SIGNS = ['111101101101111', '010110010010111', '111001010010010', '111001111100111', '011010110010011', '110010011010110', '001010100010001', '100010001010100', '010000010010100', '000010111010000', '000111000111000', '000101010101000'].map(b => parseInt(b, 2))
// the dice are always the same ones
const dice = seed => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
// corners: position = (u, v, number), normal.w = what it is, tint = four dice
class Shape {
  constructor(seed) { Object.assign(this, { pos: [], tint: [], kind: [], idx: [], r: dice(seed) }) }
  quad(kind, n) { const d = [0, 0, 0, 0].map(() => this.r() * 255 | 0), o = this.kind.length; for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { this.pos.push(u, v, n); this.tint.push(...d); this.kind.push(kind) } this.idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); return this }
  // a band: u runs along it from 0 to 1, v across from -1 to 1
  band(kind, n, steps, rows = 1) { const d = [0, 0, 0, 0].map(() => this.r() * 255 | 0), o = this.kind.length; for (let i = 0; i <= steps; i++) for (let j = 0; j <= rows; j++) { this.pos.push(i / steps, j / rows * 2 - 1, n); this.tint.push(...d); this.kind.push(kind) } for (let i = 0; i < steps; i++) for (let j = 0; j < rows; j++) { const a = o + i * (rows + 1) + j, b = a + rows + 1; this.idx.push(a, b, a + 1, a + 1, b, b + 1) } return this }
  done() { const n = this.kind.length, N = new Int8Array(n * 4); for (let i = 0; i < n; i++) { N[i * 4 + 1] = 127; N[i * 4 + 3] = this.kind[i] } return { a: { position: new T.BufferAttribute(new Float32Array(this.pos), 3), normal: new T.BufferAttribute(N, 4, true), tint: new T.BufferAttribute(new Uint8Array(this.tint), 4, true) }, index: new T.BufferAttribute(new Uint32Array(this.idx), 1) } }
}
const many = (s, kind, n) => { for (let i = 0; i < n; i++) s.quad(kind, i); return s }, C = new T.Color(), BALL = new T.Sphere()
export class Auras {
  constructor(items) { this.items = items; this.stage = items.stage; this.pool = []; this.used = 0; this.colours = new Map() }
  build() {
    const U = phone ? 40 : 64, stock = new Stock(); stock.add('ring', new Shape(5).band(RING, 0, U).band(WALL, 0, U, 3).band(RISE, 0, U).band(RISE, 1, U).done()); stock.add('sparkles', many(new Shape(17).band(RING, 1, U), SPARK, phone ? 18 : 30).done())
    { const s = new Shape(23); for (let i = 0; i < 4; i++) s.band(BOLT, i, KNOTS); stock.add('lightning', many(s.band(RING, 2, U), SPARK, 8).done()) } stock.add('galaxy', many(many(new Shape(41).band(MIST, 0, U, 2), STAR, phone ? 40 : 72), MOON, 3).done())
    stock.add('hearts', many(new Shape(61).band(RING, 1, U), HEART, phone ? 8 : 13).done()); stock.add('code', many(new Shape(71).band(RING, 2, U), GLYPH, COLS * ROWS).done()); stock.add('flames', many(many(new Shape(83).band(RING, 2, U), FLAME, phone ? 18 : 28), SPARK, 9).done()); stock.add('rainbow', many(new Shape(97).band(BOW, 0, phone ? 30 : 48), SPARK, 9).done()); stock.seal()
    const { tower, picture: { renderer } } = this.stage; this.herd = new Herd(renderer, stock, this.light(), phone ? 40 : 90, 'auras').set(m => { m.renderOrder = 8; m.layers.enable(MIRROR) }); (this.items.group ?? tower.group).add(this.herd.group); this.parts = Object.fromEntries(['ring', 'sparkles', 'lightning', 'galaxy', 'hearts', 'code', 'flames', 'rainbow'].map(n => [n, this.herd.part(n)]))
  }
  light() {
    const { tower, light } = this.stage, m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    const time = this.time = uniform(0), p = positionGeometry, kind = floor(attribute('normal', 'vec4').w.mul(127).add(0.5)), d = attribute('tint', 'vec4'), at0 = attribute('at0', 'vec4'), own = attribute('at2', 'vec4'), ph = own.x, rgb = own.yzw, t = time, is = k => step(k - 0.5, kind).mul(step(kind, k + 0.5)), hash = v => fract(sin(v).mul(43758.547)), u = p.x, v = p.y, n = p.z
    const right = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz, up = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz, back = cameraWorldMatrix.mul(vec4(0, 0, 1, 0)).xyz, far = length(cameraPosition.sub(at0.xyz)), dot1 = far.mul(phone ? 0.0021 : 0.0014).mul(this.items.lens ?? 1) // about one dot of the picture, in metres (lens: less where one looks through a longer one)
    const around = (a, r, y) => vec3(cos(a).mul(r), y, sin(a).mul(r)), A = u.mul(TAU)
    // what rises, sinks back into the light: a life of its own for each spark
    const pace = d.x.mul(0.35).add(0.42), life = t.mul(pace).add(d.y).add(ph.mul(7)), L = fract(life), round = floor(life), sa = d.z.add(round.mul(0.618)).mul(TAU).add(L.mul(0.9)), spark = around(sa, d.w.mul(0.2).add(0.58), L.mul(1.35).add(0.03)), sparkSize = d.x.mul(0.035).add(0.034).mul(pow(sin(L.mul(Math.PI)).max(1e-3), 0.55)), sparkOn = sin(t.mul(d.w.mul(5).add(5)).add(d.z.mul(40))).mul(0.22).add(0.8)
    // stars go around, the inner ones faster; the whole disc leans and turns slowly
    const lean = v => { const a = t.mul(0.11).add(ph.mul(TAU)), c = cos(a), s = sin(a), x = v.x.mul(c).add(v.z.mul(s)), z = v.z.mul(c).sub(v.x.mul(s)), k = 0.27, y1 = v.y.mul(Math.cos(k)).sub(x.mul(Math.sin(k))), x1 = x.mul(Math.cos(k)).add(v.y.mul(Math.sin(k))); return vec3(x1.mul(c).sub(z.mul(s)), y1.add(0.74), x1.mul(s).add(z.mul(c))) }
    const sr = d.x.add(d.y).mul(0.21).add(0.62), star = lean(around(d.z.mul(TAU).add(t.mul(pow(float(0.74).div(sr), 1.6)).mul(0.5)).add(ph.mul(9)), sr, d.w.sub(0.5).mul(0.09))), starSize = pow(d.x, 5).mul(0.042).add(0.0135), moonR = n.mul(0.085).add(0.72), moon = lean(around(t.mul(float(0.62).sub(n.mul(0.13))).add(n.mul(2.3)).add(ph.mul(5)), moonR, 0)), moonSize = float(0.047).sub(n.mul(0.009)), mist = lean(around(A, v.mul(0.27).add(0.8), 0))
    // a bolt: from one place around the body to another one, broken at every knot; after its short life it strikes somewhere else (storm: less than 1 where it is quiet)
    const storm = this.items.storm ?? 1, beat = t.mul(d.x.mul(0.8).add(1.5).mul(storm)).add(d.y.mul(5)).add(ph.mul(11)).add(n.mul(0.37)), B = fract(beat), seed = floor(beat).mod(97).add(n.mul(13.7)).add(ph.mul(31)), a0 = hash(seed.mul(1.31)).mul(TAU), a1 = hash(seed.mul(2.17)).mul(0.9).add(0.75).mul(sign(hash(seed.mul(3.3)).sub(0.5))), y0 = hash(seed.mul(4.7)).mul(0.5).add(0.06), y1 = hash(seed.mul(5.9)).mul(0.75).add(0.72)
    const knot = w => { const k = floor(w.mul(KNOTS).add(0.5)), e = pow(sin(w.clamp(0, 1).mul(Math.PI)).max(0), 0.5), j = s => hash(seed.mul(s).add(k.mul(s + 7.13))).sub(0.5).mul(e), flick = floor(B.mul(4)).mul(0.21); return around(a0.add(a1.mul(w)).add(j(1.7).mul(0.13)), float(0.68).add(j(2.9).mul(0.12)), mix(y0, y1, w).add(j(3.7).mul(0.13)).add(flick.mul(j(6.1)).mul(0.16))) }, b0 = knot(u), along = knot(u.add(1 / KNOTS)).sub(knot(u.sub(1 / KNOTS))), across = normalize(cross(along, back).add(vec3(0, 1e-4, 0))), boltWide = max(float(0.085), dot1.mul(3.5)), bolt = b0.add(across.mul(v.mul(boltWide)))
    // rings: one on the floor, a low wall of light above it, two that rise and melt
    const up1 = fract(t.mul(0.27).add(n.mul(0.5)).add(ph)), rise = around(A, float(WIDE).add(sin(up1.mul(Math.PI)).mul(0.035)), up1.mul(0.62).add(0.02).add(v.mul(0.05))), ring = around(A, v.mul(0.25).add(WIDE), 0.05) /* above the mats and carpets that lie on some floors */, wall = around(A, float(WIDE), v.mul(0.5).add(0.5).mul(0.36).add(0.012))
    // code that rains: each sign keeps its place, what runs down is the light. Behind it the signs fade, and now and then one becomes another
    const col = n.mod(COLS), row = floor(n.div(COLS)), fall = fract(t.mul(hash(col.mul(5.3).add(1)).mul(0.13).add(0.15)).add(hash(col.mul(7.7).add(2))).add(ph)).mul(ROWS + 8).sub(row), glyphMid = around(col.add(hash(col.mul(1.7).add(3)).mul(0.6)).div(COLS).mul(TAU).add(ph.mul(TAU)), hash(col.mul(3.1).add(4)).mul(0.16).add(0.64), float(ROWS).sub(row).mul(0.148).add(0.02)), glyphOn = step(0, fall).mul(exp(fall.mul(-0.33)).mul(1.35).add(step(fall, 1).mul(2.2))), bits = uniformArray(SIGNS, 'float').element(int(floor(hash(n.mul(1.9).add(floor(t.mul(1.3).add(d.x.mul(7))).mul(0.37))).mul(SIGNS.length - 0.01))))
    const glyphBig = max(float(0.056), dot1.mul(2)), glyph = glyphMid.add(right.mul(u.mul(0.62)).add(up.mul(v)).mul(glyphBig).div(at0.w))
    // hearts go up slowly and sway; flames stand in a ring, each beats in its own time; the rainbow stands behind whoever has it, from wherever one looks
    const hLife = t.mul(d.x.mul(0.12).add(0.17)).add(d.y).add(ph.mul(7)), hL = fract(hLife), hSize = max(d.w.mul(0.045).add(0.062).mul(smoothstep(0, 0.14, hL)).mul(smoothstep(0.8, 1, hL).oneMinus()), 1e-3), hShown = max(hSize, dot1.mul(1.5)), heart = around(d.z.add(floor(hLife).mul(0.618)).mul(TAU).add(sin(hL.mul(8).add(d.y.mul(30))).mul(0.16)), d.y.mul(0.2).add(0.52), hL.mul(1.45).add(0.35)).add(right.mul(u).add(up.mul(v)).mul(hShown).div(at0.w))
    const hi0 = v.mul(0.5).add(0.5), fHigh = d.z.mul(0.2).add(0.2).mul(sin(t.mul(d.w.mul(5).add(6)).add(d.x.mul(40))).mul(0.17).add(0.9)), flame = around(n.add(d.x.mul(0.8)).mul(TAU / (phone ? 18 : 28)), d.y.mul(0.13).add(0.55), hi0.mul(fHigh).mul(2)).add(right.mul(u.mul(d.w.mul(0.045).add(0.1)).add(sin(t.mul(6).add(d.z.mul(40)).add(v.mul(2))).mul(0.045).mul(hi0))))
    const bowA = u.mul(Math.PI), bow = right.mul(cos(bowA).mul(v.mul(-0.13).add(0.95)).negate()).add(vec3(0, sin(bowA).mul(v.mul(-0.13).add(1.38)).add(0.24), 0)).sub(normalize(vec3(back.x, 0, back.z)).mul(0.34))
    const isDot = step(SPARK - 0.5, kind).mul(is(BOLT).oneMinus()).mul(is(MIST).oneMinus()), mid = select(kind.lessThan(SPARK + 0.5), spark, select(kind.lessThan(STAR + 0.5), star, moon)), size = select(kind.lessThan(SPARK + 0.5), sparkSize, select(kind.lessThan(STAR + 0.5), starSize, moonSize)).mul(at0.w), shown = max(size, dot1.mul(1.5)), face = right.mul(u).add(up.mul(v)).mul(shown).div(at0.w)
    const later = (a, b, c, e, old) => select(kind.greaterThan(BOW - 0.5), a, select(kind.greaterThan(FLAME - 0.5), b, select(kind.greaterThan(HEART - 0.5), c, select(kind.greaterThan(GLYPH - 0.5), e, old))))
    const corner = later(bow, flame, heart, glyph, select(kind.lessThan(RING + 0.5), ring, select(kind.lessThan(WALL + 0.5), wall, select(kind.lessThan(RISE + 0.5), rise, select(is(BOLT).greaterThan(0.5), bolt, select(is(MIST).greaterThan(0.5), mist, mid.add(face))))))); m.positionNode = tower.set(corner, vec3(0, 1, 0)).P
    // how bright: what had to grow to be seen gets weaker by as much
    const small = size.div(shown), fair = small.mul(small), strength = later(float(1), float(1), pow(hSize.div(hShown), 2), glyphOn.mul(pow(float(0.056).div(glyphBig), 2)), select(kind.lessThan(WALL + 0.5), float(1), select(kind.lessThan(RISE + 0.5), sin(up1.mul(Math.PI)).mul(0.8), select(kind.lessThan(SPARK + 0.5), sparkOn.mul(fair), select(kind.lessThan(BOLT + 0.5), smoothstep(0, 0.06, B).mul(pow(B.oneMinus(), 1.5)).mul(float(0.085 * storm).div(boltWide)), select(kind.lessThan(MIST + 0.5), float(1), fair))))))
    const hue = select(kind.lessThan(STAR - 0.5).or(kind.greaterThan(MOON + 0.5)), rgb, select(kind.lessThan(STAR + 0.5), mix(mix(rgb, vec3(1, 0.5, 0.8), step(0.72, d.y)), vec3(0.8, 0.9, 1), smoothstep(0.35, 0.8, d.w)), mix(vec3(1, 0.62, 0.3), mix(vec3(0.35, 0.75, 1), vec3(1, 0.45, 0.7), n.sub(1).clamp()), n.clamp())))
    const K = varying(kind).setInterpolation('flat'), F = varying(vec4(u, v, strength, select(kind.greaterThan(GLYPH - 0.5).and(kind.lessThan(GLYPH + 0.5)), bits, n))), H = varying(hue), when = varying(vec2(t, ph)); void isDot; void abs; void dot
    m.fragmentNode = Fn(() => {
      const on = k => step(k - 0.5, K).mul(step(K, k + 0.5)), v = F.y, u = F.x, s = F.z, q = vec2(u, v), rr = dot(q, q), T0 = when.x, dotty = step(SPARK - 0.5, K).mul(on(BOLT).oneMinus()).mul(on(MIST).oneMinus())
      // two lights run around the ring, each with a long tail
      const run = fract(u.mul(2).sub(T0.mul(0.19)).sub(when.y)), tail = pow(run.max(1e-4), 3.5).mul(smoothstep(0.965, 1, run).oneMinus()).mul(1.9).add(0.5), m1 = v.mul(0.25), w1 = max(fwidth(m1).mul(0.9), 0.016), line = bell(m1.div(w1)).mul(float(0.016).div(w1)), halo = bell(m1.div(0.075)).mul(0.3).mul(smoothstep(0.7, 1, abs(v)).oneMinus()), quiet = mix(float(1), float(0.3), step(0.5, F.w)), ring = line.mul(2.6).add(halo).mul(tail).mul(quiet)
      const hi = v.mul(0.5).add(0.5), wall = pow(hi.oneMinus().max(1e-4), 2.6).mul(0.42).mul(tail), rise = bell(v.mul(2.4)).mul(0.62)
      const star = exp(rr.mul(-9)).mul(2.6).add(pow(float(1).sub(sqrt_(rr)).max(1e-4), 2).mul(float(1).div(abs(u.mul(v)).mul(90).add(1))).mul(1.5)), bolt = bell(v.mul(7)).mul(7).add(bell(v.mul(2.1)).mul(0.55)).mul(smoothstep(0, 0.12, u)).mul(smoothstep(0.85, 1, u).oneMinus())
      const A = u.mul(TAU), arms = cos(A.mul(2).sub(v.mul(3.4)).add(T0.mul(0.55))).mul(0.5).add(0.5), mist = bell(v.add(0.22).mul(2.1)).mul(smoothstep(0.75, 1, abs(v)).oneMinus()).mul(pow(arms.max(1e-4), 1.6).mul(0.75).add(0.16)).mul(0.62)
      // small moons are balls: lit from one side
      const z = sqrt_(float(1).sub(rr.mul(1.6)).max(0)), ball = smoothstep(0.5, 0.625, rr).oneMinus(), lit = max(u.mul(0.55).add(v.mul(0.5)).add(z.mul(0.67)), 0).mul(1.5).add(0.16), moon = ball.mul(lit).add(exp(rr.mul(-3.2)).mul(0.22))
      // a sign: which of its fifteen dots is lit; where a dot of the picture is as big as one of them, their middle
      const cell = vec2(floor(u.mul(0.5).add(0.5).mul(2.999)), floor(v.mul(-0.5).add(0.5).mul(4.999))), lit1 = floor(floor(F.w.add(0.5)).div(pow(float(2), float(14).sub(cell.y.mul(3).add(cell.x)))).add(1e-4)).mod(2), sign1 = mix(lit1, float(0.45), smoothstep(0.5, 1.2, fwidth(v).mul(2.5))).add(exp(rr.mul(-1.6)).mul(0.1))
      const hv = v.mul(1.22).add(0.2).sub(sqrt_(abs(u)).mul(0.78)), hf = u.mul(u).mul(1.45).add(hv.mul(hv)), heart = smoothstep(0.6, 0.72, hf).oneMinus().mul(1.15).add(exp(rr.mul(-3.4)).mul(0.2)), gleam = exp(vec2(u.add(0.42), v.sub(0.4)).dot(vec2(u.add(0.42), v.sub(0.4))).mul(-22)).mul(smoothstep(0.6, 0.72, hf).oneMinus())
      const fx = abs(u.add(sin(hi.mul(5).sub(T0.mul(8)).add(F.w.mul(2.3))).mul(0.24).mul(hi))), fw = pow(hi.oneMinus().max(1e-4), 0.75).mul(smoothstep(-0.05, 0.22, hi)).mul(0.92).add(1e-3), heat = smoothstep(0.25, 1, fx.div(fw)).oneMinus().mul(hi.mul(-0.7).add(1)), fire = mix(vec3(0.95, 0.1, 0.02), mix(vec3(1, 0.36, 0.03), vec3(1, 0.8, 0.25), smoothstep(0.5, 0.95, heat)), smoothstep(0.08, 0.5, heat))
      const step6 = v.mul(0.5).add(0.5).mul(5.999), band = floor(step6).add(smoothstep(0.8, 1, fract(step6))).div(6), rain = abs(band.mul(4.7).add(vec3(0, 4, 2)).mod(6).sub(3)).sub(1).clamp(0, 1).mul(0.92).add(0.05), bow = smoothstep(0.88, 1, abs(v)).oneMinus().mul(smoothstep(0, 0.2, u)).mul(smoothstep(0.8, 1, u).oneMinus()).mul(bell(fract(u.sub(T0.mul(0.12)).sub(when.y)).sub(0.5).mul(7)).mul(0.5).add(0.62))
      const tone = mix(mix(H, fire, on(FLAME)), rain, on(BOW)), k = on(RING).mul(ring).add(on(WALL).mul(wall)).add(on(RISE).mul(rise)).add(step(0.5, on(SPARK).add(on(STAR))).mul(star)).add(on(BOLT).mul(bolt)).add(on(MIST).mul(mist)).add(on(MOON).mul(moon)).add(on(GLYPH).mul(sign1).mul(0.95)).add(on(HEART).mul(heart.mul(0.95).add(gleam))).add(on(FLAME).mul(heat).mul(1.5)).add(on(BOW).mul(bow)), white = on(HEART).mul(gleam).add(on(GLYPH).mul(smoothstep(1.6, 2.6, s)).mul(0.8)).add(on(BOLT).mul(smoothstep(1.2, 5, bolt)).add(step(0.5, on(SPARK).add(on(STAR))).mul(smoothstep(1.3, 3.4, star)).mul(0.75))).min(1)
      const e = mix(tone, vec3(1), white).mul(k).mul(s).mul(this.items.glow ?? 1.9), c = squash(e.mul(light.exposure).max(0)), top = c.r.max(c.g).max(c.b); void dotty; return vec4(c, top.mul(0.86))
    })(); return m
  }
  // at: Vector3 of the feet in the standing tower; size 1 is right for a robot; colour: another one than the thing has
  add(name, { at, size = 1, place = null, who = null, colour = null, turn = 0 }, camera) {
    const { items } = this, { tower } = this.stage, e = items.book[name], part = this.parts[e.fx]; if (!part) return; const w = items.within(at, place), f = Math.round(w[2] / FH), d = at.distanceTo(camera.position); if (d > (phone ? 34 : 80) * size || tower.looks && !tower.looks[f] && !place?.you) return; BALL.center.copy(at); BALL.center.y += 0.75 * size; BALL.radius = 1.25 * size; if (!tower.bent.value && !tower.apart.value && tower.frustum && !tower.frustum.intersectsSphere(BALL)) return
    let c = this.colours.get(colour ?? e.colour); if (!c) { C.set(colour ?? e.colour); this.colours.set(colour ?? e.colour, c = [C.r, C.g, C.b]) }
    const R = this.pool[this.used++] ??= new Float32Array(16); R[0] = at.x; R[1] = at.y; R[2] = at.z; R[3] = size; R[4] = R[5] = R[6] = 0; R[7] = 1; R[8] = who?.phase ?? ((at.x * 3.7 + at.z * 1.3) % 1 + 1) % 1; R[9] = c[0]; R[10] = c[1]; R[11] = c[2]; R[12] = w[0]; R[13] = w[1]; R[14] = w[2]; R[15] = w[3]; part.add(R, this.used)
    // on a shelf nobody stands in it: a small figure of porcelain does
    if (!who) items.add('figure', { at, size, place, turn }, camera)
  }
  draw(dt) { this.time.value = (this.time.value + dt) % 3600; this.herd.end(true); this.herd.begin(); this.used = 0 }
}
const sqrt_ = v => pow(v.max(1e-6), 0.5), bell = v => exp(v.mul(v).negate()); void min
