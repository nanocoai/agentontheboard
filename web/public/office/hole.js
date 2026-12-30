// SPDX-License-Identifier: Apache-2.0
// The black hole. It stands in the west, and the ring of fire around it is the light of this place. Light cannot go straight past
// it: one sees the far side of the ring lifted over the dark ball and once more under it, and the stars behind are smeared to arcs.
// The paths of the light are worked out once, from the real equation, and kept in a small table; the picture only looks them up.
// In the north a giant star comes too near. Its gas is pulled out in a long stream that winds into the ring, and every time a
// thick piece of it falls in, everything flares up. All lengths in here are counted in radii of the dark ball.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cos, cross, dFdx, dFdy, dot, exp, float, fract, length, log, max, mix, normalize, positionGeometry, positionWorld, pow, screenUV, sign, sin, smoothstep, sqrt, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { heap } from '../engine/sky.js'
import { waves } from './ground.js'
import { LOOK, S, clamp1, dice, dome, ease, ending, footprint, frame, glowing, lerp, v3 } from './heavens.js'
import { glitter } from './rings.js'
const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), UNIT = 190, SPAN = 3 * PI, IN = 3, OUT = 28
export class Hole {
  constructor(journey, spec, heavens, painter) {
    Object.assign(this, { journey, spec, heavens, painter }); const d = this.dice = dice(spec.seed + 3), first = !spec.round; this.group = new T.Group(); this.group.name = spec.name; this.fill = 1; this.base = V(0.014, 0.01, 0.012)
    const el = 0.082, az = Math.atan2(S.z, S.x), to = this.to = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)), up = V(0, 1, 0).addScaledVector(to, -to.y).normalize(), right = V().crossVectors(to, up), roll = first ? 0.15 : d.in(-0.25, 0.25), tilt = this.tilt = first ? 0.115 : d.in(0.08, 0.2)
    // n: the axis of the ring; ax: in the ring, towards the tower; ay: in the ring, a quarter further on, the way it turns
    this.r0 = first ? 21 : d.in(18, 24); const n = this.n = up.clone().multiplyScalar(Math.cos(roll)).addScaledVector(right, Math.sin(roll)).multiplyScalar(Math.cos(tilt)).addScaledVector(to, -Math.sin(tilt)).normalize(), e1 = to.clone().negate(); this.ax = e1.clone().addScaledVector(n, -e1.dot(n)).normalize(); this.ay = V().crossVectors(n, this.ax); this.face = V(to.x, 0, to.z).normalize()
    this.hue = first ? { fire: [[0.62, 0.075, 0.02], [1.0, 0.36, 0.08], [1.0, 0.76, 0.46], [0.86, 0.93, 1.12]], jet: [0.3, 0.55, 1.2], star: [[1.0, 0.5, 0.17], [0.85, 0.17, 0.04]], sun: [6.9, 5.3, 3.7] } : d.of([
      { fire: [[0.1, 0.1, 0.6], [0.25, 0.45, 1.1], [0.72, 0.85, 1.15], [1.0, 1.0, 1.05]], jet: [0.8, 0.4, 1.1], star: [[1.0, 0.42, 0.2], [0.8, 0.13, 0.06]], sun: [4.7, 5.6, 7.2] }, { fire: [[0.4, 0.03, 0.2], [0.95, 0.2, 0.36], [1.0, 0.7, 0.62], [1.0, 0.95, 1.05]], jet: [0.3, 0.9, 1.0], star: [[0.75, 0.88, 1.2], [0.3, 0.45, 1.0]], sun: [6.6, 5.0, 5.0] },
      { fire: [[0.05, 0.3, 0.2], [0.2, 0.75, 0.5], [0.8, 1.0, 0.75], [1.0, 1.05, 1.0]], jet: [1.0, 0.55, 0.25], star: [[1.0, 0.7, 0.3], [0.9, 0.3, 0.06]], sun: [5.2, 6.2, 5.0] }, { fire: [[0.5, 0.16, 0.02], [1.0, 0.6, 0.12], [1.0, 0.9, 0.6], [1.0, 1.0, 1.1]], jet: [0.5, 0.95, 0.7], star: [[1.0, 0.95, 0.85], [0.95, 0.65, 0.3]], sun: [6.6, 5.8, 4.0] }])
    this.day = V(...this.hue.sun); this.sun = this.day.clone(); this.time = uniform(0); this.flare = uniform(0); this.puff = uniform(-9); this.knot = uniform(-9); this.blob = uniform(V(0, 99, 0)); this.hot = uniform(0); this.spot = { r: 12, a: 0 }
    this.star = { r: 19.5, a: first ? 0.7 : d.in(0.6, 0.95), size: first ? 2.45 : d.in(1.7, 2.7), high: 2.1 }
  }
  // ---- how light goes past the hole. One column for each angle between the look and the hole, close together near the edge of
  // the shadow; down the column the light goes round. In it: 1 / distance. A second small picture: by how much it is bent at the end
  async bend() {
    const { r0, painter } = this, W = 1024, H = 512, table = new Uint16Array(W * H), end = new Uint16Array(W * 4), half = T.DataUtils.toHalfFloat, k = Math.sqrt(1 - 1 / r0), edge = this.edge = Math.asin(1.5 * Math.sqrt(3) * k / r0), h = SPAN / H / 2, f = u => u * (1.5 * u - 1); let begin = performance.now()
    for (let i = 0; i < W; i++) {
      const q = (2 * (i + 0.5) / W - 1) ** 3, psi = q < 0 ? edge * (1 + q) : edge + (PI - edge) * q, b = r0 * Math.sin(psi) / k; let u = 1 / r0, v = Math.sqrt(Math.max(1 / (b * b) - u * u * (1 - u), 0)) * (psi < PI / 2 ? 1 : -1), out = 0, a = 0
      for (let j = 0; j < H; j++) {
        // half a step, note, half a step
        for (let s = 0; s < 2; s++) { if (out) { u -= Math.abs(v) * h; a += h } else if (u < 1.05) { const was = u, k1 = v, l1 = f(u), k2 = v + h / 2 * l1, l2 = f(u + h / 2 * k1), k3 = v + h / 2 * l2, l3 = f(u + h / 2 * k2), k4 = v + h * l3, l4 = f(u + h * k3); u += h / 6 * (k1 + 2 * k2 + 2 * k3 + k4); v += h / 6 * (l1 + 2 * l2 + 2 * l3 + l4); a += h; if (!out && u <= 0) out = a - h * u / (u - was) } if (!s) table[j * W + i] = half(clamp1(u, -0.12, 1.05)) }
      }
      end[i * 4] = half(q < 0 ? 6 : clamp1((out || SPAN) - PI + psi, 0, 7)); end[i * 4 + 1] = half(q < 0 ? 0 : 1); if (performance.now() - begin > 4) { await painter.beat(); begin = performance.now() }
    }
    const made = (data, w, h, format) => { const t = new T.DataTexture(data, w, h, format, T.HalfFloatType); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t }; this.table = made(table, W, H, T.RedFormat); this.end = made(end, W, 1, T.RGBAFormat)
  }
  async make() {
    const { painter, journey, r0 } = this; await this.bend()
    // gas that is drawn out to threads by its way round: along the picture the way round, up the distance
    const N = phone ? 512 : 1024; this.gas = painter.target(N, N, { half: false, repeat: true, sharp: phone ? 4 : 8 }); await painter.paint(this.gas, () => {
      const w = screenUV, heapOf = (x, y, k, o, keep = 0.55) => { let s = float(0), a = 1, all = 0; for (let i = 0; i < k; i++) { s = s.add(waves(w.mul(vec2(x, y)).add(o + i * 7.3), vec2(x, y)).mul(a)); all += a; x *= 2; y *= 2; a *= keep } return s.div(all) }, bend = heapOf(4, 6, 3, 3), v = heapOf(5, 44, 4, 11, 0.62), thin = heapOf(9, 120, 3, 31, 0.7), wide = heapOf(3, 9, 3, 51), clump = heapOf(12, 16, 4, 71)
      return vec4(v.add(bend.mul(0.3)).mul(0.85).add(0.5), clump.mul(0.8).add(0.5), wide.mul(0.85).add(0.5), abs(thin).mul(2.1).oneMinus().max(0)).clamp(0, 1)
    }, 1.4)
    this.dome = dome(journey, D => this.sky(D), 'the hole'); this.group.add(this.dome); this.giant()
    this.motes = glitter(journey, { count: phone ? 500 : 2200, box: [220, 130, 220], run: V(-0.3, 0.02, -1), time: this.time, seed: 91, hue: [1, 0.8, 0.6] }); this.group.add(this.motes)
  }
  // ---- the fire at distance r, going round at the angle a, with the shift g of its light (over 1: it comes towards us)
  fire(r, a, g, lod) {
    const { hue, time } = this, turn = pow(float(IN).div(r), 1.5).mul(0.42), long = 26, up = log(r), one = j => { const p = fract(time.div(long).add(j / 2)), al = a.sub(turn.mul(p.mul(long))).div(PI * 2), s = texture(this.gas.texture, vec2(al.mul(2).add(j * 0.37), up.mul(0.8).add(j * 0.21))).level(lod), t = texture(this.gas.texture, vec2(al.mul(5).add(j * 0.13), up.mul(2.3))).level(lod.add(1)); return vec3(s.r.mul(0.62).add(t.r.mul(0.38)), s.g.mul(0.6).add(t.b.mul(0.4)), s.a.mul(0.5).add(t.a.mul(0.5))).mul(p.mul(2).sub(1).abs().oneMinus()) }, n = one(0).add(one(1)).toVar()
    const heat = pow(float(IN).div(r), 0.75).mul(pow(max(float(1).sub(sqrt(float(2.9).div(r))), 0), 0.25)).mul(2.05), grain = n.x.sub(0.5).mul(2.6).add(0.5).clamp(0, 1.6).toVar(), t = heat.mul(g).add(grain.sub(0.5).mul(0.16)), [a1, a2, a3, a4] = hue.fire, tone = mix(mix(v3(a1), v3(a2), smoothstep(0.3, 0.72, t)), mix(v3(a3), v3(a4), smoothstep(1.0, 1.5, t)), smoothstep(0.66, 1.08, t))
    const inner = pow(heat, 4.4).mul(smoothstep(IN - 0.08, IN + 0.5, r)), outer = exp(r.sub(10).max(0).div(-7)).mul(0.07).mul(smoothstep(OUT, OUT - 8, r)), much = inner.mul(4.9).mul(this.flare.mul(1.3).mul(smoothstep(3, 9, r).oneMinus()).add(1)).mul(grain.mul(1.15).add(0.2)).add(outer.mul(pow(grain, 2.2).mul(1.7).add(n.z.mul(0.2)))).mul(n.y.mul(1.1).add(0.45)).mul(pow(g, 2.4))
    const thick = smoothstep(IN - 0.05, IN + 0.35, r).mul(mix(float(0.62).add(grain.mul(0.5)), pow(grain, 1.5).mul(n.y).mul(0.62), smoothstep(8.5, 14, r))).mul(smoothstep(OUT, OUT - 10, r)).clamp(0, 1); return { c: tone.mul(much), a: thick }
  }
  sky(D) {
    const H = v3(this.to), n = v3(this.n), ax = v3(this.ax), ay = v3(this.ay), { r0, edge } = this, ca = dot(D, H), X = D.sub(H.mul(ca)), sa = length(X).max(1e-6).toVar(), e2 = X.div(sa).toVar(), e1 = H.negate(), psi = sa.atan(ca).toVar(), q = psi.sub(edge).div(mix(float(edge), float(PI - edge), step(edge, psi))), x = sign(q).mul(pow(abs(q).max(1e-9), 1 / 3)).mul(0.5).add(0.5).toVar(), A = Math.sin(this.tilt), B = dot(e2, n)
    // where the light on its way back from the eye goes through the plane of the ring: after the angle p, after half a turn more, and once more
    const p = float(A).atan(B.negate()).toVar(), dir = e1.mul(cos(p)).add(e2.mul(sin(p))).toVar(), round = dot(dir, ay).atan(dot(dir, ax)), lean = sa.mul(-r0 / Math.sqrt(1 - 1 / r0)).mul(dot(cross(e1, e2), n)).toVar(), c = vec3(0).toVar(), open = float(1).toVar(); let first
    for (let k = 0; k < (phone ? 2 : 3); k++) {
      const u = texture(this.table, vec2(x, p.add(k * PI).div(SPAN))).level(0).r.toVar(), r = float(1).div(u.max(1 / 60)).toVar(), on = step(1 / OUT, u).mul(step(u, 1 / (IN - 0.1))), speed = sqrt(u.max(0).pow3().mul(0.5)), g = sqrt(max(float(1).sub(u.mul(1.5)), 0.01)).div(float(1).sub(speed.mul(lean)).max(0.3)).clamp(0.2, 2.4), lod = k ? float(k + 1) : max(max(abs(dFdx(r)), abs(dFdy(r))).min(1.5).div(r).mul(0.8 * this.gas.width), 1).log2()
      const { c: light, a } = this.fire(r, round.add(k * PI), g, lod), here = dir.mul(r).mul(k & 1 ? -1 : 1), lump = exp(length(here.sub(this.blob)).div(1.1).pow2().negate()).mul(this.hot).mul(6); c.addAssign(light.add(v3(this.hue.fire[2]).mul(lump).mul(g)).mul(on).mul(open)); open.mulAssign(a.mul(on).oneMinus()); if (!k) first = a.mul(on)
    }
    // the stars behind, where their light really comes from; near the edge their pictures are drawn out to arcs
    const e = texture(this.end, vec2(x, 0.5)).level(0), w = float(PI).sub(psi).add(e.r), W = e1.mul(cos(w)).add(e2.mul(sin(w))).toVar(), px = footprint(W).min(0.03); c.addAssign(this.heavens.sky(W, px, 0.85).mul(smoothstep(0.45, 0.55, e.g)).mul(open))
    // beams of thin gas along the axis, up and down; knots run out in them when something has fallen in
    const beam = (s0, hidden) => { const Ax = n.mul(s0), E = H.mul(-r0), d = dot(D, Ax), f = dot(E, Ax), z = d.mul(d).oneMinus().max(1e-3), t = d.mul(f).sub(dot(E, D)).div(z), s = f.add(d.mul(t)), h = dot(E, normalize(cross(D, Ax))), wide = s.max(0).mul(0.034).add(0.11), v = h.div(wide), flow = texture(this.gas.texture, vec2(v.mul(0.13).add(0.5), s.max(0).mul(0.055).sub(this.time.mul(0.03)))).level(2); return exp(v.mul(v).negate()).mul(smoothstep(0.6, 3, s)).mul(exp(s.max(0).div(-11))).mul(step(0, t)).mul(flow.g.mul(1.1).add(flow.b.mul(0.6))).mul(this.flare.mul(1.3).add(0.4).add(exp(s.sub(this.knot).div(2.2).pow2().negate()).mul(5))).mul(hidden) }
    c.addAssign(v3(this.hue.jet).mul(beam(1, float(1)).add(beam(-1, first.oneMinus()))).mul(0.55))
    // the glow that a lens sees around something so bright; the light of the giant
    c.addAssign(v3(this.hue.fire[1]).mul(exp(psi.mul(-7)).mul(0.3).add(exp(psi.mul(-2.6)).mul(0.035))).mul(smoothstep(edge * 0.8, edge * 1.35, psi).mul(0.9).add(0.1)).mul(this.flare.mul(0.9).add(1))); const g = this.starAt.clone().normalize(), away = dot(D, v3(g)).clamp(-1, 1).acos().sub(this.starWide).max(0); c.addAssign(v3(this.hue.star[0]).mul(exp(away.mul(-34)).mul(0.42).add(exp(away.mul(-7)).mul(0.06)))); return c
  }
  // a place in the frame of the ring (distance, angle, height over it) seen from the tower
  at(r, a, h = 0) { return this.to.clone().multiplyScalar(this.r0).addScaledVector(this.ax, Math.cos(a) * r).addScaledVector(this.ay, Math.sin(a) * r).addScaledVector(this.n, h) }
  get starAt() { return this.at(this.star.r, this.star.a, this.star.high) }
  get starWide() { return Math.asin(this.star.size / this.starAt.length()) }
  // ---- the giant star and its gas
  giant() {
    const { journey, star } = this, mid = this.middle = uniform(0), P = this.starAt, L = this.to.clone().multiplyScalar(this.r0).sub(P).normalize(), m = new T.NodeMaterial(), g = new T.SphereGeometry(1, phone ? 48 : 96, phone ? 32 : 64), p = positionGeometry, pull = dot(p, v3(L)).max(0), at = v3(P.clone().multiplyScalar(UNIT)).add(vec3(0, mid, 0)); m.positionNode = p.add(v3(L).mul(pull.pow3().mul(0.42))).mul(star.size * UNIT).add(at); const N0 = varying(p)
    m.fragmentNode = Fn(() => { const d = positionWorld.sub(cameraPosition), far = length(d).toVar(), D = d.div(far), N = normalize(N0).toVar(), face = dot(N, D).negate().clamp(0, 1), t = this.time.mul(0.02), big = heap(N.mul(3.2).add(vec3(t, 0, 3)), 4), cells = heap(N.mul(17).add(big.mul(2.2)).add(vec3(0, t.mul(2), 0)), 4), small = heap(N.mul(58).add(cells.mul(3)).add(vec3(0, 0, t.mul(5))), 3), hot = cells.sub(0.5).mul(1.25).add(big.sub(0.5).mul(1.2)).add(small.sub(0.5).mul(0.8)), rim = pow(face.oneMinus(), 3), k = pow(face, 0.62), spot = smoothstep(0.6, 0.72, heap(N.mul(2.1).add(vec3(7, t.mul(0.5), 0)), 5)), much = k.mul(hot.mul(1.25).add(0.78)).mul(spot.mul(0.5).oneMinus()).clamp(0, 1.5); return ending(journey, mix(v3(this.hue.star[1]).mul(0.55), v3(this.hue.star[0]).mul(2.3), much).add(vec3(1.1, 0.95, 0.7).mul(smoothstep(0.95, 1.5, much)).mul(1.2)).add(v3(this.hue.star[1]).mul(rim).mul(0.8)), far) })()
    const body = this.body = new T.Mesh(g, m); body.name = 'the giant star'; body.frustumCulled = false; body.renderOrder = 4; body.layers.enable(6); body.layers.enable(LOOK); this.group.add(body)
    // the stream: from the side of the star that looks to the hole, ahead of its way, down into the ring
    const n = phone ? 60 : 140, line = [], r1 = 10.4, turn = 2.0; for (let i = 0; i <= n; i++) { const s = i / n, k = s ** 1.25; line.push(this.at(lerp(star.r - star.size * 1.15, r1, k), star.a + 0.02 + turn * k ** 1.18, star.high * (1 - ease(s, 0, 0.62)) + 0.12).multiplyScalar(UNIT)) } this.way = line
    const G = new T.BufferGeometry(), c = [], q = [], w = [], x = []; line.forEach((v, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(n, i + 1)], d = V().subVectors(b, a).normalize(); for (const e of [-1, 1]) { c.push(v.x, v.y, v.z); q.push(d.x, d.y, d.z); w.push(e, i / n) } if (i) { const k = i * 2; x.push(k - 2, k - 1, k, k, k - 1, k + 1) } }); G.setAttribute('position', new T.Float32BufferAttribute(c, 3)); G.setAttribute('along', new T.Float32BufferAttribute(q, 3)); G.setAttribute('part', new T.Float32BufferAttribute(w, 2)); G.setIndex(x)
    const M = glowing(new T.NodeMaterial()), part = attribute('part', 'vec2'), C = positionGeometry.add(vec3(0, mid, 0)), s = part.y, wide = mix(float(0.95), float(0.55), smoothstep(0, 0.35, s)).add(smoothstep(0.6, 1, s).mul(1.3)).mul(UNIT), side = normalize(cross(attribute('along', 'vec3'), C.sub(cameraPosition))); M.positionNode = C.add(side.mul(part.x).mul(wide)); const v = varying(part); M.fragmentNode = Fn(() => {
      const u = v.x, z = v.y, run = this.time.mul(0.035), k = texture(this.gas.texture, vec2(z.mul(1.3).sub(run), u.mul(0.11).add(z.mul(0.12)))), k2 = texture(this.gas.texture, vec2(z.mul(3.1).sub(run.mul(1.6)), u.mul(0.21).add(0.4).sub(z.mul(0.2)))), core = exp(u.mul(u).mul(-9)), soft = exp(u.mul(u).mul(-3.2)).sub(0.041).max(0), knot = exp(z.sub(this.puff).div(0.055).pow2().negate()).mul(3.4), much = core.mul(1.5).add(soft).mul(k.r.mul(1.5).sub(0.25).max(0).mul(0.8).add(k2.a.mul(0.75)).add(0.1)).mul(knot.add(1)).mul(smoothstep(0, 0.03, z)).mul(smoothstep(0.72, 1, z).oneMinus())
      return vec4(mix(v3(this.hue.star[0]), v3(this.hue.fire[2]), smoothstep(0.35, 1, z)).mul(much).mul(1.15).mul(journey.s.light.exposure).mul(0.6).min(0.9), 0) })()
    const o = this.stream = new T.Mesh(G, M); o.name = 'stream of gas'; o.frustumCulled = false; o.renderOrder = 6; o.layers.enable(6); o.layers.enable(LOOK); this.group.add(o)
  }
  update(dt, t) {
    this.time.value += dt; this.middle.value = Math.min(this.journey.s.tower.floors * 4.2 * 0.52, 110)
    // a thick piece of gas leaves the star every 70 seconds: 16 s along the stream, 11 s round and round in the ring, then it is gone and everything flares up
    const c = t < 0 ? -1 : (t + 21.5) % 70, s = c / 16, k = (c - 15) / 11; this.puff.value = c >= 0 && c < 17 ? s : -9
    if (k > 0 && k < 1) { const q = this.spot; if (this.last_ === undefined || k < this.last_) Object.assign(q, { a: this.star.a + 2.0 }); q.r = lerp(10.4, 2.9, k ** 1.5); q.a += dt * 0.42 * 2.4 * (3 / q.r) ** 1.5 + dt * 0.12; this.blob.value.copy(this.ax).multiplyScalar(Math.cos(q.a) * q.r).addScaledVector(this.ay, Math.sin(q.a) * q.r); this.hot.value = ease(k, 0, 0.15) * (1 - ease(k, 0.93, 1)) } else this.hot.value = 0; this.last_ = k
    const f = c - 26, on = f > 0 ? ease(f, 0, 0.5) * Math.exp(-Math.max(0, f - 0.5) / 7) : 0; this.flare.value = on; this.knot.value = f > 0 && f < 24 ? 0.5 + f * 1.5 : -9; this.sun.copy(this.day).multiplyScalar(1 + 0.42 * on + 0.025 * Math.sin(this.time.value * 1.7) * Math.sin(this.time.value * 0.63))
  }
  // from the giant star and its stream over to the hole; at the end the tower stands dark in front of the fire
  shot(t) {
    const { mid, size } = frame(this.journey, t), k = ease(t, 0.2, 9.2), q = ease(t, 0, 7.8), a = lerp(0.95, -0.1, k), l = size * lerp(1.5, 3.5, k), P = this.starAt
    return { at: V(Math.cos(a) * l, mid + size * lerp(0.42, -0.02, k), Math.sin(a) * l), to: V(lerp(P.x * UNIT, this.to.x * 4000, q), lerp(mid + P.y * UNIT * 0.5, mid + 4000 * 0.055, q), lerp(P.z * UNIT, this.to.z * 4000 - 260, q)), fov: lerp(58, 40, k), roll: lerp(-0.16, 0, k), long: 10.2 }
  }
  dispose() { for (const t of [this.table, this.end, this.gas]) t?.dispose(); this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose() }); this.group.removeFromParent() }
}
