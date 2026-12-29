// SPDX-License-Identifier: Apache-2.0
// The court itself: a floor of thick blue glass with light in its lines and the sea under it, panes, wire mesh and the net.
// Mesh and net are not geometry: every pixel works out exactly how much of it is wire, so they never crawl or sparkle.
import * as T from 'three/webgpu'
import { Fn, If, Loop, abs, attribute, cameraPosition, cameraViewMatrix, cos, dot, exp, faceDirection, float, floor, fract, fwidth, length, log2, max, min, mix, normalize, positionGeometry, positionWorld, pow, reflect, screenUV, select, sin, smoothstep, sqrt, step, texture, uv, varying, vec2, vec3, vec4, clamp } from 'three/tsl'
import { uniform, uniformArray } from '../engine/uniform.js'
import { squash, unsquash } from '../engine/light.js'
import { netAt } from '../play/padel.js'
const V4 = () => new T.Vector4(0, 0, 99, 0), over = { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }
// The share of a pixel that is wire: wires `thick` wide every `gap`, summed up exactly over the width of the pixel.
const share = (x, gap, thick) => { const w = fwidth(x).max(1e-5), u = x.div(gap), k = thick / gap, sum = v => floor(v).mul(k).add(min(fract(v), k)), h = w.div(gap).mul(0.62); return sum(u.add(h)).sub(sum(u.sub(h))).div(h.mul(2)).clamp() }
const PULSES = 6, PRINTS = 6, FEET = 8

export class Court {
  constructor(light, sea, heaven) {
    Object.assign(this, { light, sea, heaven }); this.time = uniform(0)
    this.lines = uniform(new T.Vector3(0.62, 0.92, 1.05)); this.power = uniform(1); this.tide = uniform(0) // colour and strength of the light in the lines; tide: how wild the light under the glass is
    this.deepHue = uniform(new T.Vector3(0.0025, 0.036, 0.085)); this.rays = uniform(1); this.stars = uniform(0); this.pool = uniform(new T.Vector3(0.05, 0.42, 0.52)) // lamps under the rim that shine into the water
    this.pulses = uniformArray(Array.from({ length: PULSES }, V4), 'vec4'); this.pulseHue = uniformArray(Array.from({ length: PULSES }, () => new T.Vector4()), 'vec4'); this.nextPulse = 0
    this.prints = uniformArray(Array.from({ length: PRINTS }, V4), 'vec4'); this.printAt = uniformArray(Array.from({ length: PRINTS }, V4), 'vec4'); this.nextPrint = 0
    this.balls = uniformArray([0, 1].map(() => new T.Vector4(0, 1, 0, 0)), 'vec4'); this.ballHues = uniformArray([0, 1].map(() => new T.Vector4(1, 0.85, 0.35, 0)), 'vec4'); this.lands = uniformArray([0, 1].map(() => new T.Vector4(0, 0, 0.5, 0)), 'vec4') // both balls: where they are, their light, where they will come down
    this.guest = uniform(new T.Vector4(0, 1, 0, 0)); this.guestHue = uniform(new T.Vector3(0.5, 0.6, 1)) // the great jellyfish: its light on the floor
    this.mark = uniform(new T.Vector4(0, 0, 0, 0)); this.markHue = uniform(new T.Vector3(1, 0.5, 0.16)); this.markOn = uniform(0); this.mark2 = uniform(new T.Vector4(0, 0, 0, 0)); this.mark2Hue = uniform(new T.Vector3(1, 0.22, 0.7)); this.mark2On = uniform(0) // the ring under my feet: x, z, how many of its five parts are full, 1: all of them burn
    this.wash = uniform(new T.Vector4(6, 1, 0, 0)); this.gone = uniform(new T.Vector4(0, 0, 0, 0)) // water that runs to the low side: where it ends, which side, how much; the pane that is broken: x, side, how much of it is missing
    this.feet = uniformArray(Array.from({ length: FEET }, () => new T.Vector4(0, 0, 99, 0)), 'vec4'); this.texel = uniform(new T.Vector2(1 / 960, 1 / 540)); this.mirror = uniform(1); this.lampsHigh = uniform(new T.Vector4(6.8, 7, 3.4, 9)); this.lampHue = uniform(new T.Vector3(1, 0.83, 0.64)) // soles: x, z, height, how much; the two rows of lamps on each side: how far out, how high
    this.heart = uniform(new T.Vector4(0, 0, 2.4, 0)); this.ringAt = uniform(new T.Vector4(0, 0, 99, 0)); this.ringHue = uniform(new T.Vector3(1, 0.6, 0.2)) // the light of the whale's heart in the water: x, z, how deep, how much; the ring of light it answers with: x, z, how long ago, how strong
    this.under = uniform(1); this.pull = uniform(new T.Vector4(0, 0.5, 99, 0)); this.near = uniform(1); this.table = uniform(1); this.clear = uniform(1) // the net's last blow: x, y, how long ago, how hard; how much of the wall behind the player is there, and of the round table on the deck (an upright window would see only a piece of its top); so many times as far as usual the eye goes through steel and wire
  }
  // How much of steel and wire is there for the eye. What comes nearer than two and a half metres dissolves, and the posts and rails of
  // our own corners go away together with the wall behind us (end: all of it belongs to that wall), only the glass stays: black
  // posts would stand between the eye and the play.
  keep(P, end = false) { const x = abs(P.x), ours = P.z.greaterThan(6.12).and(P.z.lessThan(10.5)).and(x.greaterThan(4.9)).and(x.lessThan(5.35)).and(P.y.greaterThan(0.03)); const table = length(P.xz.sub(vec2(0, 14.6))).lessThan(0.7).and(P.y.greaterThan(-0.044)); return smoothstep(1.1, 2.6, length(P.sub(cameraPosition)).div(this.clear)).mul(end ? this.near : select(ours, this.near, select(table, this.table, float(1)))) }
  // the ball touched the floor: light runs along the lines from there
  pulse(x, z, strong, hue = [0.6, 1, 1]) { const i = this.nextPulse; this.nextPulse = (i + 1) % PULSES; this.pulses.array[i].set(x, z, 0, strong); this.pulseHue.array[i].set(...hue, 0) }
  // the heart answers: a ring of light runs over the whole court
  answer(x, z, strong, hue = [1, 0.6, 0.2]) { this.ringAt.value.set(x, z, 0, strong); this.ringHue.value.set(...hue) }
  // the ball touched the glass: a print of light that fades
  print(x, y, z, strong, hue = [1, 0.85, 0.35]) { const i = this.nextPrint; this.nextPrint = (i + 1) % PRINTS; this.prints.array[i].set(x, y, z, 0); this.printAt.array[i].set(strong, ...hue) }
  build() { const g = this.group = new T.Group(); g.add(this.floor(), ...this.panes(), ...this.fence(), this.net()); return g }
  update(dt) { this.time.value += dt; for (const p of this.pulses.array) p.z = Math.min(99, p.z + dt); for (const p of this.prints.array) p.w += dt; this.ringAt.value.z = Math.min(99, this.ringAt.value.z + dt); this.pull.value.z = Math.min(99, this.pull.value.z + dt) }
  // ---- the floor
  floor() {
    const m = new T.NodeMaterial(), { light, sea, heaven } = this, t = this.time
    m.fragmentNode = Fn(() => {
      const P = positionWorld, q = P.xz.toVar(), to = cameraPosition.sub(P), far = length(to).toVar(), V = to.div(far).toVar(), D = V.negate().toVar(), nv = V.y.max(0.02).toVar()
      const at = sea.field(q).toVar(), F = texture(sea.shown.texture, at).toVar(), fine = texture(sea.fine, q.div(6.3)).xy.mul(0.012).add(texture(sea.fine, q.yx.div(2.1)).xy.mul(0.004))
      // panes of 2 by 2.5 m with ground edges
      const cx = fract(q.x.add(5).div(2)), cz = fract(q.y.add(10).div(2.5)), ex = float(0.5).sub(abs(cx.sub(0.5))).mul(2), ez = float(0.5).sub(abs(cz.sub(0.5))).mul(2.5), fx = fwidth(q.x).max(1e-4), fz = fwidth(q.y).max(1e-4), line = (d, half, w) => { const h = max(float(half), w.mul(0.62)); return clamp(h.sub(abs(d)).div(w).add(0.5), 0, 1).mul(float(half).div(h)) }
      const seam = max(line(ex, 0.004, fx), line(ez, 0.004, fz)).toVar(), bev = vec2(line(ex.sub(0.011), 0.006, fx).mul(cx.sub(0.5).sign()), line(ez.sub(0.011), 0.006, fz).mul(cz.sub(0.5).sign())).mul(0.16)
      const s = fine.add(F.xy.mul(0.04)).add(bev).toVar(), view = cameraViewMatrix.mul(vec4(normalize(vec3(s.x.negate(), 1, s.y.negate())).sub(vec3(0, 1, 0)), 0)).xy.toVar() // the water under the glass moves
      const N = normalize(vec3(bev.x.negate(), 1, bev.y.negate())).toVar(), tilt = cameraViewMatrix.mul(vec4(N.sub(vec3(0, 1, 0)), 0)).xy.toVar() // the glass itself is flat, only its ground edges bend the light
      // ---- under the glass. The eye's ray goes on, bent down, through water that swallows red first
      const slip = D.xz.mul(0.752).div(sqrt(float(1).sub(float(0.565).mul(nv.mul(nv).oneMinus())))).toVar(), deep = d => q.add(slip.mul(d)).add(F.xy.mul(d * 0.25))
      const below = this.deepHue.mul(nv.mul(0.6).add(0.62)).toVar(), pat = (p, size) => texture(sea.pattern, p.div(size))
      // rays of light that stand in the water, and the web of light the waves throw, in four depths
      const lean = vec2(0.16, 0.42), web = (p, k) => { const a = pat(p.add(vec2(t.mul(0.045), t.mul(0.03))), 7.1).b, b = pat(p.yx.mul(1.07).sub(vec2(t.mul(0.036), t.mul(-0.05))), 5.3).b; return smoothstep(k, 0, abs(a.sub(b))) }
      let rays = float(0); for (const [d, w, k] of [[0.35, 0.5, 0.05], [1.1, 0.42, 0.085], [2.3, 0.3, 0.13], [4.2, 0.2, 0.19]]) rays = rays.add(web(deep(d).add(lean.mul(d)), k).mul(w)); below.addAssign(vec3(0.012, 0.13, 0.2).mul(rays.mul(rays).mul(0.16).add(rays.mul(0.07))).mul(this.rays))
      const lampAt = (p, k, r0) => { const w1 = float(5.05).sub(abs(p.x)), w2 = float(10.05).sub(abs(p.y)), s1 = fract(p.y.div(2.5)).sub(0.5).mul(2.5), s2 = fract(p.x.div(2.5).add(0.5)).sub(0.5).mul(2.5), r1 = w1.mul(w1).mul(k).add(s1.mul(s1)), r2 = w2.mul(w2).mul(k).add(s2.mul(s2)); return float(r0).div(r1.add(r0)).add(float(r0).div(r2.add(r0))) }
      below.addAssign(this.pool.mul(lampAt(deep(0.5), 0.55, 0.2).mul(0.5).add(lampAt(deep(1.9), 0.32, 0.9).mul(0.22)).mul(rays.mul(0.5).add(0.72))))
      // living light: sleeps in the deep, wakes where somebody touches the glass
      const g1 = texture(sea.shown.texture, sea.field(deep(0.12))).level(0.8).z.toVar(), g2 = texture(sea.shown.texture, sea.field(deep(0.7))).level(3).z.toVar(), p1 = pat(deep(0.1), 1.35), p2 = pat(deep(0.3).add(0.7), 3.1), p3 = pat(deep(1.1).add(0.3), 6.7), cloud = p2.b.mul(0.55).add(p3.b.mul(0.45)).toVar(), veins = smoothstep(0.36, 0.8, p1.b.mul(0.45).add(p2.b.mul(0.55)))
      const live = g => { const k = g.min(1.6), spark = smoothstep(k.oneMinus().max(0.03), k.oneMinus().max(0.03).add(0.3), p1.g.mul(0.7).add(p2.g.mul(0.45)).add(veins.mul(0.25))).mul(k.min(1)); return sea.cold.mul(pow(k, 1.45).mul(veins.mul(0.9).add(0.2)).mul(0.5)).add(mix(sea.cold, sea.hot, 0.55).mul(spark)).add(sea.hot.mul(pow(smoothstep(0.55, 1.5, k.mul(veins.mul(0.5).add(0.75))), 2)).mul(1.2)) }
      below.addAssign(live(g1)); below.addAssign(sea.cold.mul(vec3(1, 0.7, 0.9)).mul(pow(g2, 1.4)).mul(cloud.mul(0.3).add(0.05))); below.addAssign(live(this.tide.mul(cloud.mul(0.9).add(0.1))).mul(0.8))
      // specks that drift: two depths, large and few near the glass, small and many below
      const dust = pow(pat(deep(0.8).add(vec2(t.mul(0.05), t.mul(-0.03))), 4.2).g, 2.2).mul(0.35).add(pow(pat(deep(2.6).add(vec2(t.mul(-0.04), t.mul(0.05))), 6.6).g, 2.6).mul(0.3)); below.addAssign(mix(sea.cold, sea.hot, 0.5).mul(dust).mul(this.tide.mul(1.3).add(0.1)))
      // where the ball will come down light gathers
      for (const i of [0, 1]) { const o = this.lands.element(i), ld = length(deep(0.15).sub(o.xy)).div(o.z.max(0.05)); below.addAssign(mix(this.ballHues.element(i).xyz, sea.hot, 0.35).mul(exp(ld.mul(ld).mul(-1.7))).mul(cloud.mul(0.7).add(0.55)).mul(o.w)) }
      { const o = this.guest, d = deep(0.5).sub(o.xz), k = exp(dot(d, d).mul(-0.42)); below.addAssign(this.guestHue.mul(k).mul(cloud.mul(1.1).add(0.25)).mul(o.w).mul(0.55)) }
      { const h = this.heart, d = deep(2.3).sub(h.xy), k = dot(d, d); below.addAssign(vec3(1, 0.42, 0.1).mul(exp(k.mul(-0.16)).mul(0.13).add(exp(k.mul(-0.03)).mul(0.03))).mul(rays.mul(0.5).add(cloud.mul(0.7)).add(0.3)).mul(h.w)) }
      // what swims there
      const uvB = screenUV.add(view.mul(vec2(0.28, -0.28)).mul(float(6).div(far.add(2)))).clamp(0.002, 0.998), S = sea.under.sample(uvB).level(0.4), there = S.a.mul(0.25).clamp(0, 1).mul(sea.hasUnder).toVar(); below.assign(below.mul(there.mul(0.8).oneMinus()).add(unsquash(S.rgb.min(0.985)).mul(sea.hasUnder).mul(this.under)))
      // in the sky the glass is a window into the whale's own night: clouds of stars that slide past under the feet
      If(this.stars.greaterThan(0.004), () => { const near1 = deep(1.2).add(vec2(0, t.mul(-0.5))), at = deep(3.6).add(vec2(0, t.mul(-0.36))), c1 = pat(at, 21).b.toVar(), c2 = pat(at.yx.mul(0.93).add(3.7), 33).b.toVar(), silk = pat(at.add(near1).mul(0.5), 11).b, mist = max(c1, c2).mul(0.6).add(c1.add(c2).mul(0.25)).toVar(), dust = smoothstep(0.12, 0.98, mist).mul(silk.mul(0.75).add(0.45)).toVar(), core = smoothstep(0.5, 0.95, mist.mul(silk.mul(0.5).add(0.66)))
        const star = (q, size, c, hard) => { const v = texture(sea.splat, q.div(size))[c].toVar(); return pow(v, 7).mul(hard).add(pow(v, 2.6).mul(0.1)) }, crowd = smoothstep(0.15, 0.8, mist).mul(1.2).add(0.2)
        below.addAssign(mix(vec3(0.03, 0.09, 0.42), vec3(0.34, 0.07, 0.62), smoothstep(0.3, 0.75, c2)).mul(dust.mul(dust)).mul(0.95).add(vec3(0.42, 0.3, 0.95).mul(core).mul(0.4)).add(vec3(0.75, 0.88, 1).mul(star(near1, 5.2, 'r', 1.5)).add(mix(vec3(0.45, 0.8, 1), vec3(0.95, 0.6, 1), c1).mul(star(at, 6.7, 'b', 1.1))).mul(crowd)).mul(this.stars)) })
      // ---- light in the lines, and its ghost on the lower side of the glass, 6 cm deeper
      const dash = p => { const ax = abs(p.x), az = abs(p.y); return { a: abs(az.sub(6.95)), b: max(ax, az.sub(7.12).max(0).mul(3)), c: abs(min(float(4.965).sub(ax), float(9.965).sub(az)).sub(0.05)) } }
      const L0 = dash(q), L1 = dash(q.add(slip.mul(0.062))), glow = L => exp(L.a.mul(-6)).add(exp(L.b.mul(-6))).add(exp(L.c.mul(-7)).mul(0.7)), hard = (L, w, soft) => max(max(line(L.a, w, fz.mul(soft)), line(L.b, w, fx.mul(soft))), line(L.c, w * 0.5, max(fx, fz).mul(soft))), wide = L => exp(L.a.mul(-1.3)).add(exp(L.b.mul(-1.3))).add(exp(L.c.mul(-1.5)))
      const run = vec3(0).toVar(); Loop(PULSES, ({ i }) => { const o = this.pulses.element(i), d = length(q.sub(o.xy)), w = d.sub(o.z.mul(11)); run.addAssign(this.pulseHue.element(i).xyz.mul(o.w).mul(exp(w.mul(w).mul(-0.9)).mul(exp(o.z.mul(-1.7))).mul(2.6).add(exp(d.mul(-0.9)).mul(exp(o.z.mul(-5))).mul(2)))) })
      const o9 = this.ringAt, d9 = length(q.sub(o9.xy)), w9 = d9.sub(o9.z.mul(7.5)).toVar(), loud9 = o9.w.mul(exp(o9.z.mul(-0.95))).toVar(), answer = this.ringHue.mul(loud9).mul(exp(w9.mul(w9).mul(-1.5)).add(exp(w9.min(0).mul(0.8)).mul(step(w9, 0)).mul(0.16))).toVar(); run.addAssign(answer.mul(1.9)); below.addAssign(answer.mul(cloud.mul(0.8).add(0.12)))
      const hue = this.lines.mul(this.power).add(run).toVar(), core = hard(L0, 0.025, 1).toVar()
      below.mulAssign(seam.mul(0.6).oneMinus()); below.addAssign(hue.mul(glow(L1).mul(0.1).add(wide(L1).mul(0.016)).add(hard(L1, 0.03, 2.4).mul(0.3)))); below.addAssign(hue.add(sea.cold.mul(0.1)).mul(seam).mul(0.03))
      // ---- printed dots against slipping and the dust of shoes: the glass takes a little light itself, so shadows lie on it
      const dark = light.blobShade(P, vec3(0, 1, 0)).toVar(), day = light.air(P.add(vec3(0, 0.1, 0)), vec3(0, 1, 0)).mul(dark), sun = float(light.stillShade).mul(float(light.nearShade)).toVar(), rub = pat(q, 0.9).b.mul(0.35).add(pat(q, 3.7).b.mul(0.4)).add(pat(q.yx, 11).b.mul(0.25)).toVar(), wall = min(float(5).sub(abs(q.x)), float(10).sub(abs(q.y))), sand = smoothstep(0.55, 0.0, wall.add(rub.sub(0.5).mul(0.7))).mul(0.05), frost = rub.mul(0.022).add(0.008).add(sand)
      const shade = float(1).toVar(), lit = vec3(0).toVar(); for (const i of [0, 1]) { const o = this.balls.element(i), bd = length(q.sub(o.xz)), br = o.y.mul(0.11).add(0.1), bh = o.xyz.sub(P); shade.mulAssign(exp(bd.mul(bd).div(br.mul(br)).negate()).mul(o.w).mul(float(0.85).div(o.y.mul(0.5).add(1))).oneMinus()); lit.addAssign(this.ballHues.element(i).xyz.mul(o.w.mul(this.ballHues.element(i).w.add(0.012))).div(dot(bh, bh).add(0.03))) }
      { const gh = this.guest.xyz.sub(P); lit.addAssign(this.guestHue.mul(this.guest.w).mul(0.06).div(dot(gh, gh).mul(0.35).add(0.5))) }
      const c = below.mul(mix(float(1), dark, 0.75)).mul(mix(float(1), sun, 0.5)).add(vec3(0.6, 0.8, 0.9).mul(frost).mul(day.add(light.sun.mul(light.to.y).mul(sun)))).toVar(); c.mulAssign(shade); c.addAssign(lit)
      // ---- where a sole comes near the glass it grows dark: small and deep at the touch, wide and faint when the foot is in the air
      const tread = float(1).toVar(); Loop(FEET, ({ i }) => { const o = this.feet.element(i), d = q.sub(o.xy), d2 = dot(d, d), r1 = o.z.mul(0.34).add(0.085), r2 = o.z.mul(0.5).add(0.27); tread.mulAssign(float(1).sub(o.w.mul(exp(d2.div(r1.mul(r1)).negate()).mul(float(0.8).div(o.z.mul(7).add(1))).add(exp(d2.div(r2.mul(r2)).negate()).mul(float(0.34).div(o.z.mul(1.6).add(1))))).min(0.96))) }); c.mulAssign(tread)
      // ---- what stands over it, mirrored. The glass is flat, so edges stay straight and calm: sharp at the foot, a little softer the longer the way
      const flip = vec2(screenUV.x.oneMinus(), screenUV.y).add(vec2(tilt.x.negate(), tilt.y.negate()).mul(0.2)).toVar(), four = [[1, 0.42], [-0.42, 1], [-1, -0.42], [0.42, -1]], look = (r, l) => four.map(([x, y]) => sea.mirrored.sample(flip.add(this.texel.mul(vec2(x, y)).mul(r)).clamp(0.002, 0.998)).level(l).toVar()), way = look(float(6), float(1.5)).map(w => w.a).reduce((a, b) => max(a, b)).sub(1).max(far).toVar(), soft = way.sub(far).div(way).div(this.texel.y).mul(0.017).toVar(), W = look(soft.mul(0.75).max(0.6), log2(soft.mul(0.8).add(1)).min(3.2)), least = far.add(1), full = W.map(w => w.a.div(least).clamp()).reduce((a, b) => a.add(b)).mul(0.25).toVar()
      const R0 = reflect(D, N), sky = heaven.at(normalize(vec3(R0.x, abs(R0.y).add(0.01), R0.z)), float(0.05)), dull = this.stars.mul(-0.4).add(1), seen0 = light.seen(P, normalize(vec3(R0.x, abs(R0.y).add(0.01), R0.z)), float(0.05)), here = sky.mul(dull).mul(full.oneMinus()).add(unsquash(W.map(w => w.rgb).reduce((a, b) => a.add(b)).mul(0.25).min(0.975)).div(light.exposure)), mir = mix(seen0, here, this.mirror), f = pow(max(dot(N, V), 0.02).oneMinus(), 5).mul(0.92).add(0.042).mul(rub.mul(-0.12).add(0.98)).toVar()
      c.assign(mix(c, mir.mul(mix(float(1), tread, 0.55)), f.mul(mix(float(1), dark, 0.25)).clamp(0, 1))); c.assign(mix(c, hue.mul(1.15).add(0.1), core.mul(mix(0.9, 1, dark))))
      // ---- the ring under my feet: five parts, one for every good hit; all five burn when I have a pearl
      const ring = (mark, hue, on1) => { const o = q.sub(mark.xy), r = length(o).toVar(), turn = mark.w.mul(t).mul(0.35), a = fract(o.y.atan(o.x).div(Math.PI * 2).add(turn).add(1)).mul(5), i = floor(a), f = abs(fract(a).sub(0.5)), w = max(fwidth(r), 1e-4), on = line(r.sub(0.56), 0.02, w).mul(smoothstep(0.455, 0.44, f)), full = max(clamp(mark.z.sub(i), 0, 1), mark.w), beat = sin(t.mul(7).sub(r.mul(9))).mul(0.25).mul(mark.w).add(1), halo = exp(abs(r.sub(0.56)).mul(-11)).mul(0.16); c.addAssign(hue.mul(on.mul(full.mul(1.5).add(0.32)).add(halo.mul(full.mul(0.8).add(0.12)))).mul(beat).mul(on1)) }
      ring(this.mark, this.markHue, this.markOn); If(this.mark2On.greaterThan(0.002), () => ring(this.mark2, this.mark2Hue, this.mark2On)) // the second one is for the second person at this screen
      // the front of the ring of light lies on the glass itself, so one sees it also from low
      { const wide9 = fwidth(d9).max(0.075), front = exp(w9.div(wide9).abs().pow(2).negate()).mul(float(0.075).div(wide9)).mul(1.6).add(exp(w9.mul(w9).mul(-5)).mul(0.45)).add(exp(w9.min(0).mul(2.2)).mul(step(w9, 0)).mul(0.1)); c.addAssign(this.ringHue.mul(vec3(1.5, 1.2, 1)).mul(front).mul(loud9)) }
      // ---- when the whale rolls: water runs over the glass to the low side, foam at its edge
      If(this.wash.z.greaterThan(0.004), () => { // a thin sheet of sea that runs to the low side: a soft edge of foam, behind it long threads and moving light
        const side = this.wash.y, u = q.x.mul(side), run = t.mul(1.7).mul(side), f1 = vec2(q.x.sub(run).mul(0.5), q.y), f2 = vec2(q.x.sub(run.mul(1.3)).mul(0.62), q.y.add(0.7)), n1 = pat(f1, 2.9), n2 = pat(f2, 1.25), n3 = pat(f2.yx, 0.43), e = u.sub(this.wash.x).add(n1.b.sub(0.5).mul(1.7)).add(n2.b.sub(0.5).mul(0.55)).toVar(), film = smoothstep(-0.02, 0.3, e).mul(this.wash.z).toVar(), far = e.max(0)
        const fine = n3.r.mul(0.7).add(n3.b.mul(0.5)), edge = exp(far.mul(-2.1)).mul(n2.b.mul(0.7).add(0.3)).mul(fine.mul(0.8).add(0.25)), threads = n2.r.mul(n1.b.mul(1.1).add(0.12)).mul(fine.mul(0.8).add(0.3)).mul(exp(far.mul(-0.42)).mul(0.62).add(0.12)), wall = smoothstep(4.0, 5.0, u).mul(n2.b.add(n3.b).mul(0.5)).mul(0.6), foam = edge.add(threads).add(wall).mul(film).min(0.72)
        const gl = n1.b.sub(0.5).mul(1.3).add(n2.b.sub(0.5)), sky2 = heaven.at(normalize(vec3(R0.x.add(gl.mul(0.4)), abs(R0.y).add(0.05), R0.z.add(gl.mul(0.5)))), float(0.12)), shine = smoothstep(0.5, 0.78, n1.b.mul(0.55).add(n2.b.mul(0.5))); c.assign(mix(c, sky2.mul(0.85).add(sea.cold.mul(0.05)), film.mul(0.34).mul(f.mul(4).add(0.4).min(1)))); c.addAssign(day.mul(vec3(0.32, 0.36, 0.36)).mul(shine).mul(film).mul(0.3)); c.assign(mix(c, vec3(0.44, 0.6, 0.66).mul(day.mul(1.05).add(0.05)).add(sea.hot.mul(0.05)), foam)) })
      return vec4(squash(c.mul(light.exposure).max(0)), far.add(1))
    })()
    const g = new T.PlaneGeometry(10.16, 20.16, 1, 1).rotateX(-Math.PI / 2), mesh = this.ground = new T.Mesh(g, m); mesh.name = 'glass floor'; mesh.renderOrder = 2; return mesh
  }
  // Rectangles that stand: [x, y, z of the middle, half width, half height, turn round y]. uv counts metres; rim: how far the edge is.
  sheets(list) {
    const pos = [], nrm = [], uvs = [], rim = [], idx = []; for (const [x, y, z, w, h, a] of list) { const o = pos.length / 3, c = Math.cos(a), s = Math.sin(a); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const u = i * w, v = j * h; pos.push(x + u * c, y + v, z - u * s); nrm.push(s, 0, c); uvs.push(u + w, y + v); rim.push(u, v, w, h) } idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setAttribute('rim', new T.Float32BufferAttribute(rim, 4)); g.setIndex(idx); return g
  }
  panes() {
    const O = 5.06, B = 10.06, H = Math.PI / 2, far = [], near = [], sides = []; for (let i = 0; i < 5; i++) { const x = -4 + i * 2; far.push([x, 1.51, -B, 0.994, 1.49, 0]); near.push([x, 1.51, B, 0.994, 1.49, Math.PI]) } for (const s of [1, -1]) for (const q of [1, -1]) { sides.push([s * O, 1.51, q * 9.0, 0.98, 1.49, H * -s]); sides.push([s * O, 1.01, q * 7, 0.96, 0.99, H * -s]) }
    const { light, heaven } = this, make = (list, share, name) => {
      const m = new T.NodeMaterial(); Object.assign(m, over); const N0 = varying(attribute('normal', 'vec3')), rim = varying(attribute('rim', 'vec4'))
      m.fragmentNode = Fn(() => {
        const P = positionWorld, V = normalize(cameraPosition.sub(P)), N = normalize(N0).mul(faceDirection), wob = texture(this.sea.pattern, uv().div(9)).ba.sub(0.5).mul(0.012), M = normalize(N.add(vec3(wob.x, wob.y, wob.x))), nv = dot(M, V).clamp(0.02, 1), f = pow(nv.oneMinus(), 5).mul(0.9).add(0.075), R = M.mul(nv.mul(2)).sub(V)
        const shine = mix(heaven.at(normalize(vec3(R.x, abs(R.y), R.z)), float(0.04)), light.seen(P, R, float(0.03)), 0.75).mul(f).toVar(), d = min(rim.z.sub(abs(rim.x)), rim.w.sub(abs(rim.y))), w = fwidth(d).max(1e-4), band = max(float(0.013), w.mul(1.15)), edge = clamp(band.sub(d).div(w).add(0.5), 0, 1).mul(sqrt(float(0.013).div(band))).toVar(), inner = exp(d.max(0).mul(-24)).mul(0.5), air = light.air(P, N).add(light.air(P, N.negate())).mul(0.5)
        // the lamps on the ribs, mirrored: where the mirrored ray passes their two heights, how far is the next lamp?
        const lamps = float(0).toVar(); for (const [out, high] of [[this.lampsHigh.x, this.lampsHigh.y], [this.lampsHigh.z, this.lampsHigh.w]]) { const t = high.sub(P.y).div(max(R.y, 0.02)), h = P.xz.add(R.xz.mul(t)), row = h.y.div(3.6).add(2.5).clamp(-0.2, 5.2), nz = floor(row.add(0.5)).clamp(0, 5).sub(2.5).mul(3.6), dx = abs(h.x).sub(out), dz = h.y.sub(nz), r = t.mul(0.0045).add(0.1).max(fwidth(h.x).add(fwidth(h.y)).min(1.5).mul(0.55)), d2 = dx.mul(dx).add(dz.mul(dz)); lamps.addAssign(exp(d2.div(r.mul(r)).negate()).mul(float(0.02).div(r.mul(r)).min(1.4)).add(float(0.012).div(d2.add(0.05)).mul(0.25)).mul(step(0.02, R.y)).mul(smoothstep(26, 14, t))) }
        // prints of the ball: a bright flower of light where it struck, and light that runs through the pane to its rim
        const glow = vec3(0).toVar(); Loop(PRINTS, ({ i }) => { const o = this.prints.element(i), r = length(P.sub(o.xyz)), k = this.printAt.element(i), age = o.w, ring = r.sub(age.mul(5)); glow.addAssign(k.yzw.mul(k.x).mul(exp(r.mul(r).mul(-26)).mul(exp(age.mul(-2.4))).mul(1.3).add(exp(r.mul(-2.4)).mul(exp(age.mul(-6))).mul(0.4)).add(edge.mul(exp(ring.mul(ring).mul(-1.2))).mul(exp(age.mul(-2))).mul(3)))) })
        // fingers and salt: the pane is not quite clean
        const salt = texture(this.sea.pattern, uv().div(3.3)).b.mul(texture(this.sea.pattern, uv().div(vec2(1.1, 2.7))).b).mul(0.022), c = shine.add(this.lampHue.mul(lamps).mul(f.mul(9).min(2.4))).add(vec3(0.2, 0.74, 0.6).mul(edge.mul(1.5).add(inner.mul(0.09))).mul(exp(P.y.max(0).mul(-0.8)).mul(0.95).add(0.22)).mul(smoothstep(4, 13, length(P.sub(cameraPosition))).mul(0.72).add(0.28)).mul(air.mul(1.5).add(this.lines.mul(this.power).mul(0.2)).add(0.05))).add(glow).add(vec3(0.8, 0.9, 1).mul(air).mul(salt)), a = f.mul(0.8).add(edge.mul(0.62)).add(inner.mul(0.05)).add(salt).add(0.02)
        const here = step(0.5, this.gone.z).mul(step(abs(P.x.sub(this.gone.x)), 1)).mul(step(9.9, P.z.mul(this.gone.y))).oneMinus(); return vec4(squash(c.mul(light.exposure)).mul(share).mul(here), a.min(1).mul(share).mul(here))
      })(); const mesh = new T.Mesh(this.sheets(list), m); mesh.name = name; mesh.renderOrder = 6; return mesh
    }
    this.nearPanes = make(near, this.near, 'near panes'); return [make(far, uniform(1), 'far panes'), make(sides, uniform(1), 'side panes'), this.nearPanes]
  }
  // ---- wire mesh over the glass and along the middle, open at the doors
  fence() {
    const O = 5.09, B = 10.09, H = Math.PI / 2, far = [], near = [], sides = []; for (let i = 0; i < 5; i++) { const x = -4 + i * 2; far.push([x, 3.51, -B, 0.98, 0.47, 0]); near.push([x, 3.51, B, 0.98, 0.47, 0]) } for (const s of [1, -1]) for (const q of [1, -1]) { sides.push([s * O, 3.51, q * 9.04, 1.0, 0.47, H]); sides.push([s * O, 2.51, q * 7, 0.96, 0.47, H]); for (const z of [1.6, 3, 5]) sides.push([s * O, 1.53, q * z, z < 2 ? 0.37 : 0.97, 1.44, H]) }
    const { light } = this, make = (list, share0, name) => {
      const m = new T.NodeMaterial(); Object.assign(m, over); const N0 = varying(attribute('normal', 'vec3'))
      m.fragmentNode = Fn(() => {
        const P = positionWorld, at = uv(), a = float(1).sub(share(at.x, 0.05, 0.0046).oneMinus().mul(share(at.y, 0.05, 0.0046).oneMinus())).mul(this.keep(P)), N = normalize(N0).mul(faceDirection), all = light.air(P, N).add(light.air(P, vec3(0, 1, 0))).mul(0.5), c = vec3(0.05, 0.055, 0.06).mul(all.mul(1.5)).add(all.mul(0.012)).add(this.lines.mul(this.power).mul(0.006)); return vec4(squash(c.mul(light.exposure)).mul(a).mul(share0), a.mul(share0))
      })(); const mesh = new T.Mesh(this.sheets(list), m); mesh.name = name; mesh.renderOrder = 7; return mesh
    }
    this.nearFence = make(near, this.near, 'near mesh'); return [make(far, uniform(1), 'far mesh'), make(sides, uniform(1), 'side mesh'), this.nearFence]
  }
  // ---- the net: cords that give way where the ball strikes
  net() {
    const n = 60, k = 8, pos = [], uvs = [], idx = []; for (let j = 0; j <= k; j++) for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * 9.9, top = netAt(x) - 0.03, y = 0.02 + (top - 0.02) * j / k; pos.push(x, y, 0); uvs.push(x + 5, y) } for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { const p = j * (n + 1) + i, q = p + n + 1; idx.push(p, p + 1, q, p + 1, q + 1, q) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); const m = new T.NodeMaterial(); Object.assign(m, over); const { light } = this, p = positionGeometry, o = this.pull, d = length(p.xy.sub(o.xy)), free = sin(p.y.div(0.86).clamp(0, 1).mul(3.1)).max(0), wind = sin(this.time.mul(1.3).add(p.x.mul(1.4))).mul(0.006)
    m.positionNode = vec3(p.x, p.y, p.z.add(free.mul(o.w.mul(exp(d.mul(d).mul(-2.2))).mul(exp(o.z.mul(-3.2))).mul(cos(o.z.mul(17))).mul(0.3).add(wind))))
    m.fragmentNode = Fn(() => { const P = positionWorld, at = uv(), a = float(1).sub(share(at.x, 0.045, 0.0036).oneMinus().mul(share(at.y, 0.045, 0.0036).oneMinus())), all = light.air(P, vec3(0, 0, 1)).add(light.air(P, vec3(0, 0, -1))).add(light.air(P, vec3(0, 1, 0))).mul(0.4), low = exp(P.y.mul(-3.4)), c = vec3(0.03, 0.035, 0.04).mul(all.mul(1.6)).add(this.lines.mul(this.power).mul(low.mul(0.03))); return vec4(squash(c.mul(light.exposure)).mul(a), a) })()
    const mesh = new T.Mesh(g, m); mesh.name = 'net'; mesh.renderOrder = 5; return mesh
  }
}
