// SPDX-License-Identifier: Apache-2.0
// The edge of the galaxy. The film begins among the stars of an arm; then the tower climbs out of the disc, further and further,
// until all of it lies in front of the windows and below the feet: a warm middle with a bar, blue arms, dark lanes of dust, rose
// clouds. It turns, slowly. Now and then a star in it blows up. On the other side there is almost nothing: a ball of old stars, a
// small galaxy that goes with the large one, and the faint light of very many others. All lengths are in radii of the galaxy.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cos, cross, dot, exp, float, floor, fract, length, log, max, min, mix, normalize, positionGeometry, pow, screenUV, sin, smoothstep, sqrt, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { heap } from '../engine/sky.js'
import { waves } from './ground.js'
import { LOOK, dice, dome, ease, footprint, frame, glowing, h33, lerp, stars, sunAt, v3 } from './heavens.js'
import { glitter } from './rings.js'
import { spark } from './nebula.js'
const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), WIDE = 1.16
export class Galaxy {
  constructor(journey, spec, heavens, painter) {
    Object.assign(this, { journey, spec, heavens, painter }); const d = this.dice = dice(spec.seed + 1), first = !spec.round; this.group = new T.Group(); this.group.name = spec.name; this.sun = V(6.2, 5.6, 4.8); this.base = V(0.012, 0.013, 0.02); this.fill = 1
    const az = PI * 1.5 + (first ? -0.5 : d.in(-0.62, 0.1)), el = first ? 0.2 : d.in(0.15, 0.24), F = this.toward = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)), up = V(0, 1, 0).addScaledVector(F, -F.y).normalize(), right = V().crossVectors(F, up), roll = first ? -0.16 : d.in(-0.3, 0.3), i = this.lean = first ? 0.5 : d.in(0.4, 0.66)
    const n = this.n = up.multiplyScalar(Math.cos(roll)).addScaledVector(right, Math.sin(roll)).multiplyScalar(Math.cos(i)).addScaledVector(F, -Math.sin(i)).normalize(); this.to = F.clone().addScaledVector(n, -F.dot(n)).normalize(); this.side = V().crossVectors(n, this.to); this.face = V(F.x, 0, F.z).normalize()
    this.eye = uniform(V(-1.2, 0, 0.6)); this.turn = uniform(d.in(0, 6)); this.time = uniform(0); this.nova = uniform(V(0, 0, 0)); this.burn = uniform(0); this.ring = uniform(0)
    this.hue = first ? { old: [1.0, 0.76, 0.5], young: [0.5, 0.7, 1.2], gas: [1.0, 0.22, 0.4] } : d.of([{ old: [1.0, 0.86, 0.66], young: [0.72, 0.5, 1.2], gas: [0.3, 0.9, 1.0] }, { old: [1.0, 0.62, 0.42], young: [0.4, 0.95, 1.0], gas: [1.0, 0.5, 0.2] }, { old: [0.95, 0.85, 0.8], young: [0.45, 0.6, 1.25], gas: [1.0, 0.3, 0.7] }, { old: [1.0, 0.7, 0.55], young: [0.95, 0.75, 0.9], gas: [0.5, 0.6, 1.2] }])
    // its shape: how many arms, how tightly they are wound, how long the bar is
    this.form = first ? { arms: 2, wind: 3.5, bar: 0.25 } : { arms: d.of([2, 2, 3, 4]), wind: d.in(2.4, 4.6), bar: d.of([0, 0.16, 0.24, 0.32]) }
  }
  async make() {
    const { painter, journey, form, dice: d } = this, N = phone ? 2048 : 4096, o = this.spec.seed % 47, m = form.arms
    // seen from straight above: light of old stars, of young ones, glowing gas, dust
    this.map = painter.target(N, N, { half: false, sharp: phone ? 4 : 12 }); await painter.paint(this.map, () => {
      const p = screenUV.mul(2).sub(1).mul(WIDE).toVar(), r = length(p).toVar(), a = p.y.atan(p.x), wob = heap(vec3(p.mul(2.1), o), 4).sub(0.5).toVar(), wob2 = heap(vec3(p.mul(8), o + 5), 5).sub(0.5).toVar(), l = log(r.add(0.03)).add(wob.mul(0.26)).add(wob2.mul(0.075)), w = a.add(l.mul(form.wind)).toVar(), P = vec2(cos(w), sin(w)).mul(r).toVar()
      // noise that is drawn out along the arms: coarse, middle, fine, all three nearly as strong, so that nothing looks smooth
      const n1 = heap(vec3(P.mul(5), o + 2), 4).toVar(), n2 = heap(vec3(P.mul(17).add(p.mul(6)), o + 7), 4).toVar(), n3 = heap(vec3(P.mul(46).add(p.mul(48)), o + 11), 4).toVar(), n4 = heap(vec3(p.mul(230), o + 9), 3).toVar(), rough = n1.mul(0.3).add(n2.mul(0.3)).add(n3.mul(0.25)).add(n4.mul(0.15)).toVar(), thread = (x, k) => pow(abs(x.mul(2).sub(1)).mul(2.4).oneMinus().max(0), k)
      // across an arm: first a dark lane, right behind it the young stars, then they get fewer
      const across = (k, off, soft) => { const s = fract(w.mul(k / (PI * 2)).add(off).add(rough.sub(0.5).mul(0.3))), lane = exp(min(s, s.oneMinus()).div(0.045).pow2().negate()); return { s, lane, light: smoothstep(0.015, 0.12, s).mul(exp(s.sub(0.1).max(0).mul(-soft))).mul(smoothstep(0.82, 1, s).oneMinus()) } }, main = across(m, 0, 3.6), more = across(m * 2, wob.mul(0.6).add(0.32), 5)
      const inside = smoothstep(form.bar * 0.62, form.bar * 0.62 + 0.13, r), rim = smoothstep(0.66, 1.1, r.add(wob.mul(0.5)).add(wob2.mul(0.25))).oneMinus(), arms = main.light.add(more.light.mul(0.42)).mul(inside).mul(rim).toVar(), fall = exp(r.mul(r).div(-0.42)).toVar()
      // knots: groups of young stars, and clouds of glowing gas next to the lanes
      const spots = (k, seed, fill) => { const q = p.mul(k), i = floor(q), h = h33(vec3(i, seed)), g = h33(vec3(i, seed + 9)), d = length(q.sub(i).sub(h.xy.mul(0.56).add(0.22))).div(g.x.mul(0.2).add(0.1)); return exp(d.mul(d).negate()).mul(step(h.z, fill)).mul(g.y.pow3().mul(1.6).add(0.12)) }
      const cloudy = pow(rough.mul(1.62), 3.2).toVar(), young = arms.mul(cloudy.mul(0.85).add(0.14).add(spots(170, 3, arms.mul(cloudy).mul(0.7)).mul(0.9)).add(spots(380, 5, arms.mul(cloudy)).mul(0.9))).mul(fall.mul(0.8).add(0.24)), groups = smoothstep(0.5, 0.72, n2.mul(0.6).add(n1.mul(0.4))).toVar(), gas = spots(62, 21, main.light.mul(groups).mul(0.2)).mul(n4.mul(1.1).add(0.4)).add(spots(150, 25, main.light.mul(groups.mul(0.6).add(0.05))).mul(0.8)).add(spots(320, 27, main.light.mul(groups.mul(0.6).add(0.1))).mul(0.7)).add(main.light.mul(groups).mul(n3.pow3()).mul(0.35)).mul(inside).mul(rim).mul(smoothstep(0.07, 0.16, main.s)).mul(smoothstep(0.25, 0.5, main.s).oneMinus())
      const b = vec2(p.x.mul(0.94).add(p.y.mul(0.34)), p.y.mul(0.94).sub(p.x.mul(0.34))), bar = form.bar ? exp(b.x.div(form.bar).pow2().mul(-1.3).sub(b.y.div(form.bar * 0.3 + 0.012).pow2())) : float(0), old = exp(r.div(-0.14)).mul(0.9).add(bar.mul(0.4)).add(exp(r.div(-0.4)).mul(arms.mul(0.34).add(0.26)).mul(rough.mul(1.2).add(0.4))).mul(rim)
      const dust = main.lane.mul(rough.mul(2.2)).mul(1.15).add(more.lane.mul(rough).mul(0.7)).add(thread(n2, 5).mul(0.5)).add(thread(n3, 4).mul(0.3)).add(smoothstep(0.54, 0.68, rough).mul(arms).mul(0.4)).mul(smoothstep(0.02, 0.12, r)).mul(fall.add(0.12)).mul(rim); return vec4(sqrt(old.mul(0.8)), sqrt(young.mul(0.7)), sqrt(gas.mul(0.7)), dust.mul(0.62)).clamp(0, 1)
    }, 2.4)
    // single stars, so many that one cannot count them: seen where the disc is near, further away they melt to an even light
    const M = phone ? 512 : 1024; this.grains = painter.target(M, M, { half: false, repeat: true, sharp: 4 }); await painter.paint(this.grains, () => {
      const one = (n, o, most) => { const q = screenUV.mul(n), i = floor(q), f = q.sub(i), k = h33(vec3(i, o)), g = f.sub(k.xy.mul(0.7).add(0.15)).length().mul(M / n); return exp(g.mul(g).mul(-0.75)).mul(pow(k.z, 7).mul(most).add(0.1)) }; return vec4(one(128, 3, 1.4).add(one(64, 5, 1.8)), one(200, 9, 1).add(one(90, 11, 1.2)), abs(waves(screenUV.mul(9), float(9))).mul(1.5), 1).clamp(0, 1)
    }, 0.4)
    this.dome = dome(journey, D => this.sky(D), 'the galaxy'); this.group.add(this.dome)
    // the ball of old stars in the south, the small galaxy in the east
    const j = this.spec.round ? () => d.in(-0.3, 0.3) : () => 0, dir = (a, e, l) => V(Math.cos(a) * Math.cos(e) * l, Math.sin(e) * l, Math.sin(a) * Math.cos(e) * l); this.ball = dir(PI / 2 + 0.25 + j(), 0.03, 3000); this.small = dir(0.12 + j(), 0.045, 3400)
    this.group.add(this.swarm(this.ball, phone ? 2600 : 9000, 640, 0), this.swarm(this.small, phone ? 2200 : 9000, 800, 1)); this.motes = glitter(journey, { count: phone ? 300 : 1300, box: [220, 130, 220], run: V(0.6, 0.1, 0.4), time: this.time, seed: 43, hue: [0.85, 0.9, 1] }); this.group.add(this.motes)
  }
  // many single stars at real places far out: kind 0 a ball, dense in the middle; kind 1 a crooked bar with knots of young stars
  swarm(at, count, wide, kind) {
    const d = dice(this.spec.seed + 71 + kind), spots = new Float32Array(count * 4), tint = new Float32Array(count * 3), knots = Array.from({ length: 9 }, () => [d.in(-0.5, 0.5), d.in(-0.12, 0.2), d.in(-0.2, 0.2), d.in(0.02, 0.07)]), g1 = () => { let s = 0; for (let i = 0; i < 5; i++) s += d(); return (s - 2.5) * 1.55 }, O = at.clone().normalize(), X = V().crossVectors(O, V(0, 1, 0)).normalize(), Y = V().crossVectors(X, O), p = V()
    for (let i = 0; i < count; i++) {
      let x, y, z, l = d() ** 9, young = 0; if (!kind) { const r = Math.min(1, 0.13 / Math.sqrt((0.03 + 0.97 * d()) ** (-2 / 3) - 0.995)), c = d() * 2 - 1, a = d() * PI * 2, s = Math.sqrt(1 - c * c); x = r * s * Math.cos(a); y = r * c; z = r * s * Math.sin(a) } else if (d() < 0.36) { const k = d.of(knots); x = k[0] + g1() * k[3]; y = k[1] + k[0] * 0.35 + g1() * k[3]; z = k[2] + g1() * k[3]; young = 1 } else { x = g1() * 0.3; y = g1() * 0.11 + x * 0.35; z = g1() * 0.15 }
      p.copy(at).addScaledVector(X, x * wide).addScaledVector(Y, y * wide).addScaledVector(O, z * wide); spots.set([p.x, p.y, p.z, (kind ? 0.05 : 0.08) + l * 2.6], i * 4); const h = d(), hot = kind ? young : h > 0.9 ? 0.8 : 0; tint.set(hot ? [0.55, 0.75, 1.3] : h < 0.25 ? [1.25, 0.62, 0.34] : [1.1, 0.9, 0.68], i * 3)
    }
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = count; g.setAttribute('spot', new T.InstancedBufferAttribute(spots, 4)); g.setAttribute('tint', new T.InstancedBufferAttribute(tint, 3))
    const m = glowing(new T.NodeMaterial()), s = attribute('spot', 'vec4'), q = positionGeometry, C = s.xyz, far = length(C.sub(cameraPosition)), size = far.mul(0.00125).mul(smoothstep(0.4, 2.4, s.w).mul(0.7).add(1)); m.positionNode = C.add(v3(X).mul(q.x).add(v3(Y).mul(q.y)).mul(size)); const e = varying(q.xy), l = varying(attribute('tint', 'vec3').mul(s.w)); m.fragmentNode = Fn(() => vec4(l.mul(exp(dot(e, e).mul(-4))).mul(1.5).mul(this.journey.s.light.exposure).mul(0.6).min(0.95), 0))()
    const o = new T.Mesh(g, m); o.name = kind ? 'small galaxy' : 'ball of stars'; o.frustumCulled = false; o.renderOrder = 5; o.layers.enable(6); o.layers.enable(LOOK); return o
  }
  sky(D) {
    const { hue } = this, n = v3(this.n), to = v3(this.to), side = v3(this.side), O = this.eye, dz = dot(D, n).toVar(), down = min(dz, -1e-3), E = vec2(dot(D, to), dot(D, side)), c1 = cos(this.turn), s1 = sin(this.turn), px = footprint(D).toVar(), turned = q => vec2(q.x.mul(c1).add(q.y.mul(s1)), q.y.mul(c1).sub(q.x.mul(s1))), hit = z => turned(O.xy.add(E.mul(float(z).sub(O.z).div(down))))
    // far, far away: other galaxies, each a small smear of light; only very few stars
    const smear = (k, seed, wide) => { const i = floor(D.mul(k)), a = h33(i.add(seed)), b = h33(i.add(seed + 17)), Q = normalize(i.add(a.mul(0.3).add(0.35))), d = D.sub(Q), X = normalize(cross(Q, b.sub(0.5))), w = b.x.mul(b.y).mul(wide).add(wide * 0.16).max(px.mul(1.3)), u = dot(d, X).div(w), v = dot(d, cross(Q, X)).div(w).mul(b.z.mul(2.2).add(1)), r = sqrt(u.mul(u).add(v.mul(v))), off = abs(Q.mul(k).sub(i).sub(0.5)), room = float(0.5).sub(max(off.x, max(off.y, off.z))).div(k).div(w); return mix(vec3(1.0, 0.72, 0.5), vec3(0.6, 0.75, 1.15), a.z).mul(exp(r.mul(-2.6)).mul(b.y.mul(1.2).add(0.15))).mul(smoothstep(1.4, 2.3, r).oneMinus()).mul(smoothstep(1.5, 2.3, room)).mul(step(0.2, a.x)) }
    const c = vec3(0.0016, 0.002, 0.0045).add(smear(9, 3, 0.016).mul(0.6)).add(smear(23, 8, 0.0048).mul(0.42)).add(stars(D, px, float(0)).mul(0.4)).toVar()
    // the light of the disc: one thin sheet; dust lies in it and a little over it, so it hides less where one looks past its edge
    const above = smoothstep(-0.03, 0, dz).oneMinus(), long = float(1).div(max(abs(dz), 0.2)).mul(0.5), q0 = hit(0).toVar(), qd = hit(0.007), uv0 = q0.div(WIDE * 2).add(0.5), on = smoothstep(WIDE * 0.995, WIDE * 0.93, max(abs(q0.x), abs(q0.y))), M = texture(this.map.texture, uv0).toVar(), over = texture(this.map.texture, qd.div(WIDE * 2).add(0.5)).a, G = this.grains.texture, g1 = texture(G, q0.mul(12)), g2 = texture(G, q0.mul(41).add(0.3)), points = g1.r.mul(5).add(g2.g.mul(4)).add(0.82)
    const thickness = over.mul(0.55).add(M.a.mul(0.6)).mul(long).mul(on).mul(2.1), open = exp(vec3(-0.8, -1.2, -1.75).mul(thickness)).toVar(), old = M.r.mul(M.r).mul(1.25), young = M.g.mul(M.g).mul(1.43), gas = M.b.mul(M.b).mul(1.43)
    const sum = v3(hue.old).mul(old).mul(open.mul(0.8).add(0.2)).mul(0.8).add(v3(hue.young).mul(young).mul(points).mul(open.mul(0.85).add(0.15)).mul(2.3)).add(v3(hue.gas).mul(gas).mul(open.mul(0.7).add(0.3)).mul(2.8)).mul(long).mul(on).toVar()
    // the middle is thick, like the yolk of an egg: half of its light is in front of the dust
    const thick = (a, b) => { const S3 = vec3(1 / a, 1 / a, 1 / b), P = vec3(O.xy, O.z).mul(S3), W = vec3(E, dz).mul(S3), w = dot(W, W), k = dot(P, W); return exp(dot(P, P).sub(k.mul(k).div(w)).negate()).div(sqrt(w)).mul(smoothstep(-0.2, 0.2, k.div(sqrt(w))).oneMinus()) }, core = thick(0.05, 0.038).mul(30).add(thick(0.12, 0.075).mul(4.2)).add(thick(0.42, 0.16).mul(0.07)); sum.addAssign(v3(hue.old).mul(vec3(1.02, 0.94, 0.82)).mul(core).mul(open.mul(0.5).add(0.5)))
    c.assign(c.mul(mix(vec3(1), open, above)).add(sum.mul(above).mul(1.15)).add(v3(hue.old).mul(core).mul(above.oneMinus()).mul(0.2)))
    // a star that blows up in one of the arms, and the ring of its light in the dust around it
    const off = length(q0.sub(this.nova.xy)), P = turnBack(this.nova.xy, c1, s1).sub(O.xy), at = normalize(to.mul(P.x).add(side.mul(P.y)).sub(n.mul(O.z))); c.addAssign(spark(D, at, vec3(0.9, 0.95, 1.1)).mul(this.burn)); c.addAssign(vec3(0.6, 0.75, 1.1).mul(exp(off.sub(this.ring).div(0.012).pow2().negate())).mul(texture(this.map.texture, uv0).a.mul(2).add(0.12)).mul(this.burn.min(1).mul(0.55)).mul(above))
    c.addAssign(this.glows(D)); c.addAssign(this.others(D)); c.addAssign(sunAt(D, float(1), vec3(1, 0.92, 0.8))); return c
  }
  // the light of all the stars in the two swarms that are too weak to see one by one
  glows(D) { const one = (P, w, hue, much) => { const a = D.sub(v3(P.clone().normalize())), r = length(a).div(w); return v3(hue).mul(exp(r.mul(-3.4)).mul(much)) }, P = this.small.clone().normalize(), X = V().crossVectors(P, V(0, 1, 0)).normalize(), Y = V().crossVectors(X, P), a = D.sub(v3(P)), u = dot(a, v3(X)), v = dot(a, v3(Y)).sub(u.mul(0.35)), cloud = texture(this.grains.texture, vec2(u, v).mul(3.1)).level(2).b, r = sqrt(u.div(0.11).pow2().add(v.div(0.045).pow2())); return one(this.ball, 0.16, [1.0, 0.82, 0.58], 0.75).add(vec3(0.62, 0.72, 1.0).mul(exp(r.mul(-1.7)).mul(cloud.mul(0.8).add(0.25)).mul(step(0, dot(D, v3(P)))).mul(0.95))) }
  // two other large galaxies, far away and still wide in the window: one from its edge with the dark line of its dust, one from above
  others(D) {
    const d = dice(this.spec.seed + 5), one = (az, el, tilt, w) => { const P = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)), X = V().crossVectors(P, V(0, 1, 0)).normalize(), Y = V().crossVectors(X, P), U = X.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(Y, Math.sin(tilt)), W = V().crossVectors(U, P), k = step(0, dot(D, v3(P))); return [dot(D, v3(U)).div(w), dot(D, v3(W)).div(w), k] }, first = !this.spec.round
    const [u, v, k1] = one(PI * 0.5 - 0.62 + (first ? 0 : d.in(-0.2, 0.2)), 0.02, first ? 0.32 : d.in(-0.7, 0.7), 0.1), l = abs(u), h = v.mul(l.mul(-0.25).add(1)), bend = v.add(u.mul(u).mul(0.02)), edge = exp(l.mul(-3.1)).mul(exp(abs(bend).mul(-17))).mul(1.5).add(exp(sqrt(u.div(0.17).pow2().add(h.div(0.115).pow2()).add(0.05)).mul(-2.6)).mul(2.6)), knots = texture(this.grains.texture, vec2(u.mul(0.9), v.mul(2.2)).add(0.31)).level(1).b, dark = exp(bend.add(knots.sub(0.35).mul(0.02)).div(knots.mul(0.03).add(0.017)).pow2().negate()).mul(smoothstep(0.6, 1.15, l).oneMinus()).mul(knots.mul(0.5).add(0.66))
    const [p, q, k2] = one(PI * 0.5 + 0.98 + (first ? 0 : d.in(-0.15, 0.15)), 0.035, 0.7, 0.15), s = vec2(p, q.mul(1.6)), M = texture(this.map.texture, s.mul(vec2(-0.93, 0.93)).add(0.5)).level(phone ? 1.5 : 2.5).toVar(), r = length(s), on = smoothstep(0.44, 0.52, r).oneMinus(), round = vec3(1.0, 0.78, 0.55).mul(M.r.mul(M.r).mul(1.6).add(exp(r.mul(-17)).mul(1.3))).add(vec3(0.5, 0.68, 1.15).mul(M.g.mul(M.g)).mul(2.6)).add(vec3(1, 0.3, 0.45).mul(M.b.mul(M.b)).mul(1.2)).mul(exp(vec3(-0.9, -1.3, -1.8).mul(M.a.mul(1.3)))).mul(on).mul(k2)
    return mix(vec3(0.95, 0.72, 0.5), vec3(1.0, 0.9, 0.74), edge.min(1)).mul(edge).mul(exp(vec3(-1.5, -2.1, -2.9).mul(dark))).mul(smoothstep(1.2, 2, l).oneMinus()).mul(k1).mul(0.62).add(round.mul(0.62))
  }
  update(dt, t) {
    this.time.value += dt; this.turn.value += dt * 0.0125
    // out of the arm, up and away
    const k = ease(t, -0.6, 9.6), q = ease(t, 0.6, 9.6), D0 = 1.17 + 0.08 * ease(t, 12, 240), h = D0 * Math.sin(this.lean), x = D0 * Math.cos(this.lean); this.eye.value.set(-lerp(0.62, x, q), 0.12 * (1 - k), lerp(0.035, h, k * k))
    const c = ((t < 0 ? 0 : t) + 30) % 44, f = c - 1; if (f < 0 || this.last === undefined) { const d = dice(Math.floor((t + 30) / 44) * 31 + this.spec.seed), r = d.in(0.34, 0.72), a = d() * PI * 2; this.nova.value.set(Math.cos(a) * r, Math.sin(a) * r, 0); this.last = c } this.burn.value = f < 0 || t < 12 ? 0 : ease(f, 0, 0.35) * (Math.exp(-f / 7) * 1.1 + 0.18 * (1 - ease(f, 20, 40))); this.ring.value = 0.008 + Math.max(0, f) * 0.008
  }
  shot(t) {
    const { mid, size } = frame(this.journey, t), k = ease(t, 0.4, 9.4), f = this.face, back = Math.atan2(-f.z, -f.x), a = back + lerp(-0.75, 0.26, k), l = size * lerp(1.15, 2.7, k)
    return { at: V(Math.cos(a) * l, mid + size * lerp(-0.34, 0.34, k), Math.sin(a) * l), to: V(f.x * size * 0.7, mid + size * lerp(0.28, 0.15, k), f.z * size * 0.7), fov: lerp(68, 58, k), roll: lerp(0.2, 0, k), long: 10.3 }
  }
  dispose() { for (const t of [this.map, this.grains]) t?.dispose(); this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose() }); this.group.removeFromParent() }
}
const turnBack = (q, c, s) => vec2(q.x.mul(c).sub(q.y.mul(s)), q.y.mul(c).add(q.x.mul(s)))
