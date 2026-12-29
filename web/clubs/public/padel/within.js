// SPDX-License-Identifier: Apache-2.0
// The room of the heart, inside the whale. The eye goes through the glass; down there the arches of the club go on as the whale's own
// ribs, its skin is a night with stars in it, and over one's head the court lies as a roof of light. The heart hangs in the middle.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, cross, dot, exp, float, fract, fwidth, length, max, min, mix, normalize, positionGeometry, positionWorld, pow, reflect, sin, smoothstep, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { RIBS } from './build.js'
import { add, quads } from './lamps.js'
import { tubes } from './nets.js'
import { twin } from './shape.js'
import { mix as lerp, smooth } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { PI, atan, max: most, abs: size, sin: si, cos: co } = Math, TAU = PI * 2
const RX = 5.08, RZ = 10.08, DEEP = 7.6 // the edge of the glass; how far down the keel lies
// ---- a place on the wall: u once round the edge of the glass, v from there (0) down to the keel (1). The edge is a rectangle, further down it is a body
export function wall(u, v, inward = 0) {
  const at = (u, v) => { const a = u * TAU, C = co(a), S = si(a), t = lerp(1 / most(size(C), size(S)), 1.1, smooth(0, 0.6, v)), f = v * PI / 2, k = co(f) + 0.42 * si(2 * f) * co(f); return V(C * t * RX * k, -0.06 - DEEP * si(f) ** 1.12, S * t * RZ * (0.62 * k + 0.38)) }
  const p = at(u, v); if (!inward) return p; const e = 2e-3, n = at(u + e, v).sub(at(u - e, v)).cross(at(u, v + e).sub(at(u, most(0, v - e)))).normalize(); if (n.dot(V(-p.x, -2.6 - p.y, -p.z * 0.4)) < 0) n.negate(); return p.addScaledVector(n, inward)
}

export class Within {
  constructor(s) { Object.assign(this, { s, deep: false, since: 9 }); this.burst = uniform(new T.Vector4(0, -90, 0, 9)) }
  build() {
    const { s } = this, { scene, heart, fish, jellies } = s, make = (g, m, name, order = 0) => Object.assign(new T.Mesh(g, m), { name, frustumCulled: false, renderOrder: order })
    this.group = new T.Group(); this.group.visible = false; const life = this.life = new T.Group(); life.scale.y = s.lagoon.scale.y; life.add(twin(fish.mesh, 'fish near'), twin(jellies.shade, 'jellyfish near'))
    this.group.add(make(this.shell(), this.night(), 'inner skin'), make(this.bones(), this.night(true), 'ribs'), make(new T.PlaneGeometry(RX * 2, RZ * 2).rotateX(PI / 2).translate(0, -0.02, 0), this.roof(), 'glass from below', 2), make(quads(phone ? 5 : 9, { seed: this.seeds(phone ? 5 : 9) }), this.beams(), 'light from above', 3), make(quads(phone ? 60 : 120, { seed: this.seeds(phone ? 60 : 120) }), this.bubbles(), 'bubbles', 5), life); scene.add(this.group)
    s.stands = { ...s.stands, heart: () => { const { x, y, z } = heart.at.value; return { wide: [[x - 1.55, y - 1.9, z + 4.9], [x, y + 0.06, z], 42], tall: [[x - 1.0, y - 1.9, z + 4.9], [x, y + 0.06, z], 42], fits: [1.05, 0.98], least: [1, 1], dive: true } } }; return this
  }
  seeds(n) { const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([(i * 0.618034) % 1, (i * 0.7548777) % 1, (i * 0.5698403) % 1, (i * 0.3819) % 1], i * 4); return a }
  // ---- the forms
  shell() {
    const U = phone ? 64 : 128, W = phone ? 14 : 24, pos = [], idx = [], on = [], half = Array.from({ length: U + 1 }, (_, i) => wall(i / U, 0.45)), round = half.reduce((l, p, i) => (l.push(i ? l[i - 1] + p.distanceTo(half[i - 1]) : 0), l), [])
    for (let i = 0; i <= U; i++) { let deep = 0, was = null; for (let j = 0; j <= W; j++) { const p = wall(i / U, (j / W) ** 1.15), o = j * (U + 1) + i; if (was) deep += p.distanceTo(was); was = p; pos[o * 3] = p.x; pos[o * 3 + 1] = p.y; pos[o * 3 + 2] = p.z; on[o * 2] = round[i]; on[o * 2 + 1] = deep } } // on: metres round the room, metres down the wall
    for (let j = 0; j < W; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + U + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('on', new T.Float32BufferAttribute(on, 2)); g.setIndex(idx); g.computeVertexNormals(); return g
  }
  bones() {
    const n = phone ? 18 : 34, ways = []; for (const [i, z] of RIBS.entries()) for (const side of [1, -1]) { const u = atan(z / RZ) / TAU, w = side > 0 ? u : 0.5 - u; ways.push({ points: Array.from({ length: n }, (_, k) => wall(w, 0.004 + k / (n - 1) * 0.93, 0.1)), wide: s => lerp(0.19, 0.085, s) * (1 + 0.35 * Math.exp(-s * 12)), tag: (i * 2 + (side > 0)) * 0.083 }) }
    // the keel: one bone behind the other
    const L = RZ * 0.38 - 0.1; ways.push({ points: Array.from({ length: phone ? 40 : 90 }, (_, k, m = phone ? 39 : 89) => V(0, -DEEP + 0.06, lerp(-L, L, k / m))), wide: s => 0.15 + 0.12 * size(si(s * PI * 13)) ** 0.6, tag: 0.99 }); return tubes(ways, phone ? 7 : 11)
  }
  // ---- the skin from inside, and the bones on it. The heart is the lamp; from above comes what the lamps of the club leave to the water
  night(bone = false) {
    const m = new T.NodeMaterial(); if (!bone) m.side = T.DoubleSide; const { sea, heart: h, court } = this.s, t = h.clock, N0 = varying(attribute('normal', 'vec3')), How = bone ? varying(attribute('how', 'vec4')) : null, On = bone ? null : varying(attribute('on', 'vec2'))
    m.fragmentNode = Fn(() => {
      const P = positionWorld, to = P.sub(cameraPosition), far = length(to).toVar(), D = to.div(far).toVar(), N = normalize(N0).toVar(); N.assign(N.mul(step(0, dot(N, D)).mul(-2).add(1))); const q = (bone ? vec2(How.x.mul(0.13), How.w.mul(7).add(dot(N, vec3(0.2, 0.1, 0.2)))) : On.mul(0.105)).toVar(), pat = (k, o = 0) => texture(sea.pattern, q.mul(k).add(o))
      const f1 = pat(1.9).r, f2 = pat(5.7, 0.3).r, cloud = pat(0.75, 0.2).b, silk = pat(2.6, 0.7).b, film = texture(sea.fine, q.mul(bone ? 5 : 3.1)).xy, B = normalize(N.add(vec3(film.x, film.y.mul(0.4), film.y).mul(bone ? 0.35 : 0.8))).toVar()
      const L = h.at.sub(P), d2 = dot(L, L).toVar(), l = L.div(d2.sqrt()).toVar(), turn = dot(B, l), beat = h.pump.y.mul(0.8).add(h.pump.x.mul(0.35)), power = h.glow.add(beat).mul(h.share.mul(0.86).add(0.14)).toVar(), age = h.runs.x, w = d2.sqrt().sub(age.mul(6.4)).toVar(), wave = exp(w.mul(w).mul(-1.4)).mul(h.runs.y).mul(exp(age.mul(-0.6))).mul(step(0, age)).toVar()
      const lamp = vec3(1.55, 0.6, 0.17).mul(power.mul(float(2.1).div(d2.mul(0.17).add(1))).add(wave.mul(0.35))).toVar(), high = smoothstep(-DEEP, 0, P.y).toVar(), above = vec3(0.05, 0.34, 0.46).mul(pow(high, 2.4)).mul(N.y.mul(0.5).add(0.62).max(0.1)).mul(this.lift)
      const fold = f1.mul(0.6).add(f2.mul(0.4)), dye = bone ? mix(vec3(0.5, 0.4, 0.34), vec3(0.95, 0.84, 0.7), fold) : mix(vec3(0.045, 0.05, 0.12), vec3(0.17, 0.1, 0.19), smoothstep(0.2, 0.85, fold.add(cloud.mul(0.3))))
      const c = dye.mul(lamp.mul(bone ? pow(turn.mul(0.55).add(0.45).max(0), 1.6).mul(1.9).add(0.02) : turn.mul(0.75).add(0.25).max(0)).add(above)).toVar(), shine = pow(dot(reflect(D, B), l).max(0), bone ? 14 : 26); c.addAssign(lamp.mul(shine).mul(bone ? 0.16 : 0.3)) // it is wet
      if (!bone) { // the night in the skin: clouds of light, and stars, as many as the tank is full
        const full = h.share.mul(0.85).add(0.15), star = (k, o, c1, hard) => pow(texture(sea.splat, q.mul(k).add(o))[c1], 9).mul(hard), blink = sin(t.mul(1.7).add(q.x.mul(40)).add(q.y.mul(30))).mul(0.25).add(0.8), crowd = smoothstep(0.3, 0.8, cloud.mul(0.7).add(silk.mul(0.4))).mul(1.3).add(0.15)
        c.addAssign(mix(vec3(0.01, 0.1, 0.27), vec3(0.09, 0.045, 0.3), smoothstep(0.35, 0.75, cloud)).mul(pow(smoothstep(0.4, 1.0, cloud.mul(0.6).add(silk.mul(0.5))), 2)).mul(full).mul(0.4)); c.addAssign(vec3(0.7, 0.9, 1).mul(star(2.3, 0.2, 'r', 2.2)).add(vec3(0.6, 0.75, 1).mul(star(1.7, 0.6, 'b', 1.7))).mul(crowd).mul(blink).mul(full.add(wave.mul(1.5))).mul(0.9))
      }
      return vec4(squash(this.water(c, P, D, far)), far.add(1))
    })(); return m
  }
  // the water between a thing and the eye: blue-green near the roof, dark further down
  water(c, P, D, far) { const hue = mix(vec3(0.004, 0.014, 0.05), vec3(0.012, 0.1, 0.15), smoothstep(-0.55, 0.7, D.y)).mul(this.lift.mul(0.7).add(0.3)); return mix(c, hue, exp(far.mul(-0.062)).oneMinus()) }
  lift = uniform(1) // how much light comes down through the glass

  // ---- the court from below: its lines, a roof of moving light, and straight up one sees out
  roof() {
    const m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); const { sea, court, heart: h } = this.s, t = court.time
    m.fragmentNode = Fn(() => {
      const P = positionWorld, to = P.sub(cameraPosition), far = length(to).toVar(), D = to.div(far).toVar(), up = D.y.clamp(0, 1).toVar(), ripple = texture(sea.fine, P.xz.div(5.3).add(t.mul(0.011))).xy.mul(0.5).add(texture(sea.fine, P.zx.div(2.3).sub(t.mul(0.017))).xy.mul(0.3)).toVar(), q = P.xz.add(ripple.mul(0.1)).toVar()
      const line = (d, w) => { const wide = fwidth(d).max(1e-4), half = max(float(w), wide.mul(0.62)); return clamp(half.sub(d).div(wide).add(0.5), 0, 1).mul(float(w).div(half)) }, ax = abs(q.x), az = abs(q.y), a = abs(az.sub(6.95)), b = max(ax, az.sub(7.12).max(0).mul(3)), e = abs(min(float(4.965).sub(ax), float(9.965).sub(az)).sub(0.05)), core = max(max(line(a, 0.03), line(b, 0.03)), line(e, 0.02)), glow = exp(a.mul(-5)).add(exp(b.mul(-5))).add(exp(e.mul(-4)).mul(0.8)).mul(0.14)
      const o = court.ringAt, away = length(q.sub(o.xy)).sub(o.z.mul(7.5)), ring = court.ringHue.mul(o.w).mul(exp(o.z.mul(-0.95))).mul(exp(away.mul(away).mul(-2.5)).add(exp(away.min(0).mul(0.8)).mul(step(away, 0)).mul(0.12)))
      // the web of light in moving water, and the heart as the roof mirrors it
      const pat = (p, k) => texture(sea.pattern, p.div(k)).b, web = smoothstep(0.075, 0, abs(pat(q.add(t.mul(0.05)), 6.1).sub(pat(q.yx.mul(1.07).sub(t.mul(0.06)), 4.7)))), R = normalize(vec3(D.x.add(ripple.x.mul(0.5)), up.negate().min(-0.02), D.z.add(ripple.y.mul(0.5)))), w = h.at.sub(P), near = dot(w, w).sub(pow(dot(w, R).max(0), 2)).max(0), warm = vec3(1.5, 0.62, 0.18).mul(exp(near.mul(-0.9)).mul(0.75).add(exp(near.mul(-0.16)).mul(0.13))).mul(h.glow.add(h.pump.y.mul(0.6))).mul(h.share.mul(0.85).add(0.15))
      const out = smoothstep(0.24, 0.62, up).toVar(), c = vec3(0.012, 0.1, 0.16).mul(this.lift).mul(web.mul(0.9).add(0.55)).add(warm).mul(out.mul(-0.75).add(1)).toVar(); c.addAssign(vec3(0.1, 0.6, 0.72).mul(web).mul(0.07).mul(this.lift)); const hue = court.lines.mul(court.power).add(ring.mul(2)); c.addAssign(hue.mul(core.mul(0.95).add(glow))); c.addAssign(ring.mul(0.25)); const fog = exp(far.mul(-0.05)); return vec4(squash(this.water(c, P, D, far)), out.mul(-0.78).add(0.94).mul(fog).add(fog.oneMinus().mul(0.9)).min(1))
    })(); return m
  }
  // light that stands in the water under the lamps
  beams() {
    const m = new T.NodeMaterial(); Object.assign(m, add, { side: T.DoubleSide }); const S = attribute('seed', 'vec4'), Q = varying(positionGeometry.xy), { sea, court } = this.s, t = court.time, foot = vec3(S.x.sub(0.5).mul(8.6), 0, S.y.sub(0.5).mul(17).sub(1.5)), lean = vec3(0.12, 0, 0.2)
    m.vertexNode = Fn(() => { const y = positionGeometry.y.mul(0.5).sub(0.5).mul(S.z.mul(2.5).add(4.6)), p = foot.add(vec3(0, y, 0)).add(lean.mul(y)).toVar(), side = normalize(cross(vec3(0, 1, 0), cameraPosition.sub(p))); return cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(p.add(side.mul(positionGeometry.x).mul(S.w.mul(0.7).add(0.6))), 1))) })(); const live = varying(sin(t.mul(S.w.mul(0.3).add(0.25)).add(S.x.mul(30))).mul(0.4).add(0.6)), id = varying(S.x)
    m.fragmentNode = Fn(() => { const k = abs(Q.x).oneMinus().max(0), thread = texture(sea.pattern, vec2(Q.x.mul(0.21).add(id.mul(7)), t.mul(0.013).add(id))).b, high = Q.y.mul(0.5).add(0.5).max(0) /* at its very edge it can be less than nothing, and a power of that is no number: black spots in WebGL */; return vec4(squash(vec3(0.07, 0.42, 0.52).mul(k.mul(k)).mul(pow(high, 1.7)).mul(smoothstep(1, 0.9, high)).mul(thread.mul(0.9).add(0.2)).mul(live).mul(0.36).mul(this.lift)), 0) })(); return m
  }
  // bubbles: some rise all the time; a crowd of them where the eye came through
  bubbles() {
    const m = new T.NodeMaterial(); Object.assign(m, add); const S = attribute('seed', 'vec4'), Q = varying(positionGeometry.xy), t = this.s.heart.clock, b = this.burst, mine = step(S.z, 0.68), age = b.w.sub(S.y.mul(0.22)).max(0)
    m.vertexNode = Fn(() => {
      const y = fract(S.y.add(t.mul(S.w.mul(0.05).add(0.05)))), calm = vec3(S.x.sub(0.5).mul(8), y.mul(DEEP - 0.3).sub(DEEP - 0.2), S.w.sub(0.5).mul(15)).add(vec3(sin(t.mul(1.9).add(S.x.mul(50))), 0, sin(t.mul(1.6).add(S.w.mul(50)))).mul(0.06))
      const a = S.x.mul(TAU), out = vec3(sin(a), S.w.sub(0.55).mul(1.3), sin(a.add(PI / 2))).mul(age.mul(-3).exp().oneMinus()).mul(S.w.mul(1.1).add(0.35)), fly = b.xyz.add(out).add(vec3(0, age.mul(S.w.mul(0.9).add(0.7)), 0)), p = mix(calm, fly, mine).toVar(), life = mix(smoothstep(0, 0.06, y).mul(smoothstep(1, 0.96, y)), smoothstep(0, 0.05, age).mul(smoothstep(1.7, 0.9, age)).mul(step(p.y, -0.05)), mine)
      const v = cameraViewMatrix.mul(vec4(p, 1)); return cameraProjectionMatrix.mul(vec4(v.xy.add(positionGeometry.xy.mul(mix(S.z.mul(0.03).add(0.012), S.w.mul(0.05).add(0.018), mine)).mul(life)), v.zw))
    })()
    m.fragmentNode = Fn(() => { const r = length(Q), rim = smoothstep(0.55, 0.92, r).mul(smoothstep(1, 0.93, r)), spot = exp(length(Q.sub(vec2(-0.32, 0.42))).mul(-7)).mul(1.4), low = exp(length(Q.sub(vec2(0.28, -0.45))).mul(-5)).mul(0.5); return vec4(squash(vec3(0.45, 0.85, 1).mul(rim.mul(0.55).add(spot)).add(vec3(1.2, 0.55, 0.2).mul(low)).mul(0.8)), 0) })(); return m
  }

  // ---- the eye has gone through the glass, down or up again
  through(down, at) {
    const { s } = this, { heart, song, story } = s; this.deep = down; this.group.visible = heart.near.visible = heart.within = down; s.whale.mesh.visible = s.house.meshes.hull.visible = !down; s.seaMesh.visible = !down && !s.aloft; this.burst.value.set(at.x, down ? -0.7 : -0.2, at.z - 1.1, 0); story.mask = 0.62; s.veil(0.62, 'deep'); song.dip?.(0); song.under?.(down)
  }
  update(real, at) {
    this.burst.value.w = Math.min(9, this.burst.value.w + real); const { s } = this, { place } = s, may = !s.on && !s.story.film && !s.watching && (place.where === 'heart' || this.deep), down = may && at.y < 0; if (down !== this.deep) this.through(down, at)
    if (place.where === 'heart') { const eye = place.stay().at; for (const o of s.jellies.list) { const d = V(o.p.x, o.p.y * 0.78, o.p.z).sub(eye), l = d.length(); if (l < 3) o.p.addScaledVector(d.setY(d.y * 0.3).normalize(), (3 - l) * Math.min(1, real * 6)) } } // nobody swims before the lens
  }
  warm(on) { this.group.visible = on }
}
