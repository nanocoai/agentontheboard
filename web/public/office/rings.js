// SPDX-License-Identifier: Apache-2.0
// The giant with its rings. The tower flies just above them: below it thousands of fine grooves run around the planet as far as
// one can see, the shadow of the giant lies across them, theirs lies on the giant, and pieces of ice drift past and between the floors.
import * as T from 'three/webgpu'
import { Fn, abs, atan, attribute, cameraPosition, clamp, cos, cross, dFdx, dFdy, dot, exp, float, floor, fract, fwidth, hash, instanceIndex, length, max, min, mix, mx_noise_float, normalize, positionGeometry, positionWorld, pow, reflect, screenUV, sin, smoothstep, sqrt, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { heap } from '../engine/sky.js'
import { FH } from './plan.js'
import { LOOK, S, dome, ease, ending, frame, glowing, h2, lerp, sun, sunAt, v3 } from './heavens.js'
import { dice } from './places.js'
const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), RING = [1.1, 2.36] // what the picture of the rings covers, in radii of the planet
// noise along one line, in several sizes
const line = Fn(([x]) => { const i = floor(x), f = fract(x), u = f.mul(f).mul(f.mul(-2).add(3)), h = k => fract(sin(i.add(k).mul(127.1)).mul(43758.5453)); return mix(h(0), h(1), u) })
export const lines = (x, k, keep = 0.5) => { let s = float(0), a = 1, all = 0; for (let i = 0; i < k; i++) { s = s.add(line(x.add(i * 17.7)).mul(a)); all += a; x = x.mul(2.13); a *= keep } return s.div(all) }
const band = (x, a, b, soft = 0.002) => smoothstep(a - soft, a + soft, x).mul(smoothstep(b + soft, b - soft, x))
// the face of a giant: belts of cloud that blow past each other, with waves and round storms where they meet
export async function belts(painter, B, o, rnd) {
  const storms = Array.from({ length: 26 }, () => [rnd() * PI * 2, rnd.in(-0.5, 1.25), rnd.in(0.008, 0.03), rnd()]), to = painter.target(B, B / 2, { half: false, sharp: phone ? 4 : 8 }); to.texture.wrapS = T.RepeatWrapping
  return painter.paint(to, () => {
    const a = screenUV.x.mul(PI * 2), y = screenUV.y.sub(0.5).mul(PI).toVar(), P = c => vec3(cos(a).mul(cos(y)), y.mul(c), sin(a).mul(cos(y))), jet = lines(y.mul(9).add(o + 20), 3).sub(0.5), Q = P(1).toVar(), pull = heap(vec3(Q.x.mul(3), y.mul(22), Q.z.mul(3)).add(o), 5).sub(0.48), curl = heap(vec3(Q.x.mul(9).add(jet.mul(5)), y.mul(60), Q.z.mul(9)).add(pull.mul(6)), 6).sub(0.48)
    const v = y.add(pull.mul(0.03)).add(curl.mul(0.011)).toVar(), belt = lines(v.mul(11).add(o), 4, 0.6), thin = lines(v.mul(60).add(o + 9), 4, 0.7), spot = float(0).toVar(); for (const [sa, sy, r, k] of storms) { const d = vec2(sin(a.sub(sa).mul(0.5)).mul(2 * Math.cos(sy)), y.sub(sy).mul(1.5)).length().div(r); spot.addAssign(exp(d.mul(d).mul(-1.1)).mul(k - 0.35).add(exp(d.sub(1.5).pow2().mul(-9)).mul(0.2))) }
    return vec4(belt.mul(0.72).add(thin.mul(0.28)), clamp(curl.mul(1.5).add(0.5), 0, 1), clamp(spot.mul(0.6).add(0.4), 0, 1), smoothstep(0.35, 0.68, lines(v.mul(4.3).add(o + 31), 3)))
  }, 1.6)
}
export class Saturn {
  constructor(journey, spec, heavens, painter) {
    Object.assign(this, { journey, spec, heavens, painter }); const rnd = this.rnd = dice(spec.seed), first = !spec.round; this.group = new T.Group(); this.group.name = spec.name; this.sun = V(6.5, 5.7, 4.7); this.base = V(0.004, 0.004, 0.006); this.fill = 1
    // how the rings lie: nearly level, so that one sees them from every window; a little lower in the west, so that the light of the
    // sun runs across them, and lower towards the planet. That one stands behind the tower, to the right
    const a = first ? 2.05 : rnd.in(1.95, 2.2), to = V(-Math.cos(a), 0, -Math.sin(a)), n = this.n = V(-0.115, 1, 0).addScaledVector(to, first ? 0.055 : rnd.in(0.03, 0.09)).normalize(); this.face = to.clone().applyAxisAngle(V(0, 1, 0), 0.14); to.addScaledVector(n, -to.dot(n)).normalize(); this.to = to; this.along = V().crossVectors(n, to)
    this.away = uniform(2.05); this.high = uniform(0.1); this.spin = uniform(spec.seed % 6); this.time = uniform(0); this.dance = uniform(0)
    this.look = first ? { hue: [[0.96, 0.81, 0.56], [0.82, 0.6, 0.36], [0.62, 0.7, 0.78]], ice: [0.9, 0.79, 0.63] } : rnd.of([{ hue: [[0.42, 0.72, 0.9], [0.2, 0.42, 0.78], [0.8, 0.9, 0.95]], ice: [0.8, 0.86, 0.95] }, { hue: [[0.86, 0.5, 0.42], [0.6, 0.24, 0.24], [0.95, 0.75, 0.6]], ice: [0.93, 0.74, 0.62] }, { hue: [[0.66, 0.56, 0.86], [0.4, 0.32, 0.66], [0.9, 0.74, 0.8]], ice: [0.84, 0.78, 0.92] }, { hue: [[0.5, 0.82, 0.66], [0.22, 0.52, 0.46], [0.9, 0.93, 0.7]], ice: [0.86, 0.9, 0.76] }])
    // where the rings are thick and where there is nothing: from, to, how thick, how bright, how brown
    this.parts = first ? [[1.115, 1.236, 0.004, 0.2, 0.9], [1.239, 1.527, 0.11, 0.34, 0.85], [1.527, 1.66, 1.1, 0.84, 0.75], [1.66, 1.951, 2.2, 1.0, 0.42], [1.958, 2.024, 0.09, 0.42, 0.55], [2.027, 2.2645, 0.62, 0.74, 0.2], [2.267, 2.271, 0.5, 0.7, 0.2], [2.326, 2.3285, 0.25, 0.7, 0.2]] : (() => { const l = []; let r = rnd.in(1.14, 1.3); while (r < 2.3) { const w = rnd.in(0.03, 0.3), e = Math.min(2.33, r + w); l.push([r, e, rnd() < 0.3 ? rnd.in(0.05, 0.2) : rnd.in(0.5, 2.3), rnd.in(0.45, 1), rnd()]); r = e + (rnd() < 0.35 ? rnd.in(0.02, 0.07) : 0.004) } return l })()
  }
  async make() {
    const { painter, journey, parts } = this, wide = RING[1] - RING[0], W = phone ? 2048 : 8192, o = this.spec.seed % 61
    // the rings from the inside to the outside: how thick, how bright, how brown; hundreds of ringlets, no two the same
    this.rings = painter.target(W, 2, {}); await painter.paint(this.rings, () => {
      const r = screenUV.x.mul(wide).add(RING[0]).toVar(), thick = float(0).toVar(), light = float(0.5).toVar(), hue = float(0.5).toVar()
      for (const [a, b, tau, bright, brown] of parts) { const on = band(r, a, b, 0.0006), slow = lines(r.mul(34).add(o + a), 4), fine = lines(r.mul(240).add(o), 5, 0.72), dense = tau > 0.4; thick.addAssign(on.mul(tau).mul(dense ? slow.mul(1.1).add(fine.mul(1.5)).sub(0.32).max(0.12) : pow(slow.mul(0.8).add(fine.mul(0.9)), 3).mul(1.5))); light.assign(mix(light, float(bright).mul(fine.sub(0.5).mul(1.5).add(slow.sub(0.5).mul(0.95)).add(0.86).max(0.12)), on)); hue.assign(mix(hue, float(brown).add(slow.sub(0.5).mul(1.5)).add(fine.sub(0.5).mul(0.6)), on)) }
      if (!this.spec.round) { thick.mulAssign(band(r, 2.2115, 2.2168, 0.0004).oneMinus()); thick.mulAssign(band(r, 1.4715, 1.4735, 0.0003).oneMinus()) } return vec4(thick, light, hue.clamp(0, 1), 1)
    }, 1)
    this.belts = await belts(painter, phone ? 2048 : 4096, o, this.rnd)
    this.dome = dome(journey, D => this.sky(D), 'the giant'); this.group.add(this.dome); this.ice()
  }
  sky(D) {
    const { look } = this, n = v3(this.n), to = v3(this.to), al = v3(this.along), wide = RING[1] - RING[0], W = this.rings.width, c = this.heavens.sky(D, undefined, 0.75).toVar(), O = n.mul(this.high).sub(to.mul(this.away)).toVar(), prof = (r, fine) => texture(this.rings.texture, vec2(r.sub(RING[0]).div(wide).clamp(0.0005, 0.9995), 0.5)).level(max(fine.div(wide).mul(W), 1).log2()), inside = r => step(RING[0] + 0.002, r).mul(step(r, RING[1] - 0.002))
    // ---- the planet: a ball a little flat at its poles
    const k = 1 / 0.905 - 1, flat = a => a.add(n.mul(dot(a, n).mul(k))), O1 = flat(O), D1 = flat(D), A = dot(D1, D1), Bq = dot(O1, D1), near = sqrt(max(dot(O1, O1).sub(Bq.mul(Bq).div(A)), 0)).toVar(), e = fwidth(near).max(1e-5), front = step(Bq, 0), on = smoothstep(float(1).add(e), float(1).sub(e), near).mul(front).toVar(), t = Bq.negate().sub(sqrt(max(Bq.mul(Bq).sub(A.mul(dot(O1, O1).sub(1))), 0))).div(A).toVar(), N1 = normalize(O1.add(D1.mul(t))).toVar(), N = normalize(flat(N1)).toVar(), X = O.add(D.mul(t)).toVar()
    const day = dot(N, sun).toVar(), face = clamp(dot(N, D).negate(), 0, 1), at = vec2(atan(dot(N1, al), dot(N1, to)).div(PI * 2).add(this.spin), clamp(dot(N1, n), -1, 1).asin().div(PI).add(0.5)).toVar(), gx = dFdx(at), gy = dFdy(at), m = texture(this.belts.texture, at).grad(vec2(gx.x.sub(gx.x.round()), gx.y), vec2(gy.x.sub(gy.x.round()), gy.y)).toVar()
    // the shadow of the rings on the ball: thin dark lines that bend around it
    const up = dot(X, n), S2 = normalize(sun.sub(n.mul(dot(sun, n).add(0.31)))), q = X.add(S2.mul(up.div(dot(S2, n).negate()))), rr = length(q).toVar(), sh = prof(rr, fwidth(rr).add(0.0012)), dim = exp(sh.r.mul(inside(rr)).mul(step(0.0, up)).mul(-2.1)).mul(0.94).add(0.06)
    const hue = mix(mix(vec3(...look.hue[1]), vec3(...look.hue[0]), smoothstep(0.24, 0.62, m.r)), vec3(...look.hue[2]), smoothstep(0.42, 0.78, dot(N1, n).abs()).mul(0.62)).mul(m.r.mul(0.5).add(0.72)).mul(m.g.sub(0.5).mul(0.34).add(1)).add(m.b.sub(0.4).mul(vec3(0.34, 0.3, 0.24))), warm = mix(vec3(1.0, 0.42, 0.2), vec3(1), smoothstep(-0.02, 0.26, day)), ball = hue.mul(warm).mul(pow(max(day.add(0.05), 0).div(1.05), 0.82)).mul(pow(face, 0.22)).mul(dim).mul(3.1).add(hue.mul(vec3(0.02, 0.017, 0.013)).mul(smoothstep(-0.2, 0.25, day).oneMinus())).toVar()
    const rim = v3(this.look.hue[0]).mul(mix(vec3(1), vec3(0.6, 0.9, 1.5), 0.5)); ball.addAssign(rim.mul(pow(face.oneMinus(), 5)).mul(smoothstep(-0.1, 0.4, day)).mul(0.6)); const off = near.sub(1).max(0), air = rim.mul(exp(off.mul(-260))).mul(smoothstep(-0.12, 0.35, dot(normalize(O1.add(D1.mul(Bq.negate().div(A)))), sun))).mul(1.1).mul(front); c.assign(mix(c.add(air), ball, on))
    // ---- the rings: a wide flat sheet, thinner than paper
    const dn = dot(D, n).toVar(), below = smoothstep(-0.0006, 0, dn).oneMinus(), far = this.high.negate().div(min(dn, -1e-5)).toVar(), R = O.add(D.mul(far)).toVar(), r = length(R).toVar(), fr = max(abs(dFdx(r)), abs(dFdy(r))).min(0.4).toVar(), p = prof(r, fr).toVar(), mu = abs(dn).max(0.004), mu0 = float(Math.max(0.27, this.n.dot(S))), seen = on.mul(step(t, far)).oneMinus().mul(below).mul(inside(r)).toVar()
    // finer still, close by: grooves, and long clumps that the giant pulls apart
    const ang = atan(dot(R, al), dot(R, to).negate()), near2 = (n2, fade) => smoothstep(fade, fade * 0.25, fr.mul(n2)), groove = line(r.mul(2600)).sub(0.5).mul(near2(2600, 0.7)).add(line(r.mul(6100)).sub(0.5).mul(near2(6100, 0.7))).mul(0.55), clump = line2(vec2(r.mul(700), ang.mul(46).add(r.mul(210)))).sub(0.5).mul(near2(700, 0.6)).mul(0.17), tau = p.r.mul(groove.add(clump).add(1).max(0.05)).toVar()
    const fill = tau.mul(float(1).div(mu)).negate().exp().oneMinus(), lit = tau.mul(float(1).div(mu).add(float(1).div(mu0))).negate().exp().oneMinus().mul(mu0.div(mu0.add(mu))), s = dot(D, sun), phase = exp(s.sub(1).mul(7)).mul(1.9).add(exp(s.add(1).mul(-9)).mul(0.5)).add(0.86), tone = mix(vec3(...look.ice), vec3(...look.ice).mul(vec3(0.78, 0.6, 0.45)), p.b).mul(p.g).mul(groove.mul(0.5).add(1))
    // the giant's shadow on them
    const down = dot(R, sun), side = flat(R.sub(sun.mul(down))).length(), dark = smoothstep(0.985, 1.014, side).oneMinus().mul(step(down, 0)), hot = exp(s.sub(1).mul(90)).mul(2.2).add(1), sheet = tone.mul(lit).mul(phase).mul(hot).mul(vec3(3.6, 3.38, 3.08)).mul(dark.mul(0.985).oneMinus()).add(tone.mul(fill).mul(0.006)).add(tone.mul(fill).mul(this.dance).mul(sin(r.mul(90).sub(this.time.mul(2.6))).mul(0.5).add(0.5).pow(6)).mul(vec3(0.6, 1.3, 2.4)))
    c.assign(mix(c, c.mul(fill.oneMinus()).add(sheet), seen)); this.moons(D, c, on.oneMinus()); c.addAssign(sunAt(D, float(1), vec3(1, 0.93, 0.84))); return c
  }
  // small moons on the far side, each lit from the west
  moons(D, c, free) { for (const [da, up, size, tone] of [[0.72, 0.085, 0.0125, [0.72, 0.71, 0.7]], [-0.95, 0.2, 0.0065, [0.8, 0.77, 0.7]], [0.36, 0.52, 0.0042, [0.6, 0.62, 0.68]]]) { const at = v3(this.to.clone().multiplyScalar(Math.cos(da)).addScaledVector(this.along, Math.sin(da)).addScaledVector(this.n, up).normalize()), X = normalize(cross(vec3(0, 1, 0), at)), Y = cross(at, X), p = vec2(dot(D, X), dot(D, Y)).div(size), r = length(p), e = fwidth(r).max(1e-4), on = smoothstep(float(1).add(e), float(1).sub(e), r).mul(step(0, dot(D, at))).mul(free), z = sqrt(max(r.mul(r).oneMinus(), 0)), N = X.mul(p.x).add(Y.mul(p.y)).sub(at.mul(z)), rough = heap(vec3(p, z).mul(5).add(da * 9), 4); c.assign(mix(c, vec3(...tone).mul(max(dot(N, sun), 0).mul(rough.mul(1.3).add(0.35)).mul(4.2).add(0.006)), on)) } }
  // ---- ice: broken pieces with flat faces, large ones far out, small ones everywhere, some between the floors
  ice() {
    const { journey } = this, along = this.along.clone(); this.pieces = [icy(journey, { count: phone ? 26 : 90, detail: phone ? 2 : 4, size: [0.7, 4.2], box: [300, 150, 300], clear: 27, run: along, time: this.time, seed: 6 }), icy(journey, { count: phone ? 260 : 1500, detail: 1, size: [0.05, 0.62], box: [190, 110, 190], clear: 17.4, run: along, time: this.time, seed: 11 }), glitter(journey, { count: phone ? 700 : 3600, box: [210, 120, 210], run: along, time: this.time, seed: 17 })]; this.group.add(...this.pieces)
  }
  update(dt, t) {
    this.time.value += dt; this.spin.value -= dt * 0.0006
    // down to the rings from high above, then along them
    const k = ease(t, -0.5, 9.5); this.high.value = lerp(0.62, 0.062, k); this.away.value = lerp(2.45, 1.84, k) + 0.05 * ease(t, 14, 200)
  }
  shot(t) { const { mid, size } = frame(this.journey, t), k = ease(t, 0.4, 9), b = Math.atan2(this.to.z, this.to.x) + PI + lerp(0.3, -0.36, k), far = size * lerp(0.82, 1.32, k), x = size * 0.3 * k; return { at: V(Math.cos(b) * far, mid + size * lerp(0.95, 0.1, k), Math.sin(b) * far), to: V(Math.sin(b) * x, mid - size * lerp(0.4, 0.02, k), -Math.cos(b) * x), fov: lerp(60, 54, k), roll: lerp(0.16, 0.0, k), long: 10.4 } }
  dispose() { for (const t of [this.rings, this.belts]) t?.dispose(); this.dome?.geometry.dispose(); this.dome?.material.dispose(); for (const m of this.pieces ?? []) { m.geometry.dispose(); m.material.dispose() } this.group.removeFromParent() }
}
const line2 = Fn(([p]) => { const i = floor(p), f = fract(p), u = f.mul(f).mul(f.mul(-2).add(3)), h = (x, y) => h2(i.add(vec2(x, y))); return mix(mix(h(0, 0), h(1, 0), u.x), mix(h(0, 1), h(1, 1), u.x), u.y) })
// a broken piece: a ball cut by flat planes, its edges worn a little
export function shard(detail, seed, cuts = 15, worn = 42) {
  const g = new T.IcosahedronGeometry(1, detail), rnd = dice(seed), planes = Array.from({ length: cuts }, () => { const y = rnd.in(-1, 1), a = rnd() * PI * 2, q = Math.sqrt(1 - y * y); return [Math.cos(a) * q, y, Math.sin(a) * q, rnd.in(0.62, 1.05)] }), p = g.attributes.position, v = V()
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let s = 0; for (const [x, y, z, h] of planes) { const d = (v.x * x + v.y * y + v.z * z) / h; if (d > 0) s += d ** worn } v.multiplyScalar(Math.min(1.5, s ** (-1 / worn))); p.setXYZ(i, v.x, v.y, v.z) } g.deleteAttribute('uv'); g.deleteAttribute('normal'); const h = weld(g); h.computeVertexNormals(); return h
}
const weld = g => { const p = g.attributes.position, map = new Map(), pos = [], idx = []; for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`; let j = map.get(k); if (j === undefined) { map.set(k, j = pos.length / 3); pos.push(p.getX(i), p.getY(i), p.getZ(i)) } idx.push(j) } const h = new T.BufferGeometry(); h.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); h.setIndex(idx); g.dispose(); return h }
// where piece i is now. They all go the same way through a box that begins again at its other end; near the tower their way
// bends so that they pass between two floors, or around it
const lane = (journey, { box, clear, run, time, seed }) => {
  const { tower } = journey.s, F = tower.floors, mid = Math.min(F * 0.5, 14) * 11.2 * 0.5, i = float(instanceIndex), r = k => hash(i.add(seed * 1000).add(k * 7919)), B = vec3(...box), dir = v3(run), pace = r(5).mul(0.7).add(0.5), q = vec3(r(1), r(2), r(3)).add(dir.mul(time.mul(pace).mul(1.5)).div(B)), P = fract(q).sub(0.5).mul(B).add(vec3(0, mid, 0)).toVar(), l = length(P.xz)
  const gate = tower.home * FH + 7.7, row = P.y.sub(gate).div(11.2), into = row.sub(row.round()).mul(11.2), pull = smoothstep(clear + 16, clear, l), edge = smoothstep(0.42, 0.5, abs(fract(q.x).sub(0.5))).oneMinus().mul(smoothstep(0.42, 0.5, abs(fract(q.z).sub(0.5))).oneMinus()); return { P, l, r, into, pull, edge }
}
export function icy(journey, spec) {
  const { count, detail, size, clear, time, seed } = spec, g = new T.InstancedBufferGeometry(), base = shard(detail, seed); for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); g.setIndex(base.index); g.instanceCount = count; const m = new T.NodeMaterial(), { P, l, r, into, pull, edge } = lane(journey, spec), large = size[1] > 1
  const wide = mix(float(size[0]), float(size[1]), pow(r(4), 3.2)), spinning = r(8).sub(0.5).mul(large ? 0.16 : 1.1).mul(time).add(r(9).mul(6.28)), ax = normalize(vec3(r(10), r(11), r(12)).sub(0.5)), rot = v => v.mul(cos(spinning)).add(cross(ax, v).mul(sin(spinning))).add(ax.mul(dot(ax, v)).mul(cos(spinning).oneMinus()))
  // large ones go around the tower, small ones between its floors
  const out = large ? P.xz.div(l).mul(smoothstep(clear + 14, 0, l).mul(clear + 6)) : vec2(0), Y = large ? float(0) : into.mul(pull).mul(-0.62), fit = large ? smoothstep(clear * 0.7, clear, l.add(out.length())) : mix(smoothstep(3.2, 4.4, abs(into)).oneMinus(), float(1), pull.oneMinus()).mul(mix(journey.s.tower.apart, float(1), smoothstep(16, 19, l))), stretch = vec3(1, r(13).mul(0.5).add(0.55), r(14).mul(0.5).add(0.7)), here = rot(positionGeometry.mul(stretch)).mul(wide.mul(fit).mul(edge)).add(P).add(vec3(out.x, Y, out.y)); m.positionNode = here
  const N0 = varying(rot(attribute('normal', 'vec3').div(stretch))), rest = varying(positionGeometry.mul(wide.mul(1.4))), dye = varying(r(15)), w = varying(wide); m.fragmentNode = Fn(() => {
    const D = positionWorld.sub(cameraPosition), far = length(D).toVar(), E = D.div(far).toVar(), S1 = this_sun(journey), { around } = journey.s.tower
    // old ice: frost and small dents on its faces, cracks inside, blue light that comes through where it is thin, flashes from flat places
    const fade = smoothstep(0.03, 0.35, far.mul(0.0009)).oneMinus(), n = q => mx_noise_float(q), bump = large ? vec3(n(rest.mul(1.7)), n(rest.mul(1.7).add(9)), n(rest.mul(1.7).add(19))).mul(0.34).add(vec3(n(rest.mul(7)), n(rest.mul(7).add(9)), n(rest.mul(7).add(19))).mul(0.1).mul(fade)) : vec3(0), frost = large ? n(rest.mul(0.8).add(40)).mul(0.8).add(n(rest.mul(3)).mul(0.1).mul(fade)).add(0.8).clamp(0, 1) : dye.mul(0.6).add(0.4), crack = large ? smoothstep(0.0, 0.055, abs(n(rest.mul(0.9).add(n(rest.mul(2.3)).mul(0.5)).add(70)))).oneMinus().mul(0.55) : float(0)
    const N = normalize(normalize(N0).add(bump)).toVar(), face = clamp(dot(N, E).negate(), 0, 1), nl = dot(N, sun), H = normalize(sun.sub(E)), towards = max(dot(E, sun), 0), deep = mix(vec3(0.34, 0.55, 0.7), vec3(0.6, 0.74, 0.82), dye), skin = mix(deep, vec3(0.93, 0.94, 0.95), smoothstep(0.2, 0.75, frost).mul(0.9).add(crack).min(1))
    const light = S1.mul(max(nl, 0)).mul(0.5).add(around(N).mul(0.95)), through = vec3(0.12, 0.42, 0.8).mul(S1).mul(smoothstep(-1, 0.5, nl).mul(0.09).add(pow(towards, 4).mul(face.oneMinus().mul(0.9).add(0.12)).mul(0.5))), glint = pow(max(dot(N, H), 0), 420).mul(9).add(pow(max(dot(N, H), 0), 36).mul(0.24)).mul(step(0, nl))
    const c = skin.mul(light).add(through).add(S1.mul(glint)).add(around(reflect(E, N)).mul(pow(face.oneMinus(), 4).mul(0.9).add(0.06))); return ending(journey, c, far)
  })(); const mesh = new T.Mesh(g, m); mesh.name = large ? 'large ice' : 'small ice'; mesh.frustumCulled = false; mesh.layers.enable(6); if (large) mesh.layers.enable(LOOK); return mesh
}
const this_sun = journey => journey.s.light.sun
// dust of ice: each grain is only a point of light that flashes when it turns
export function glitter(journey, spec) {
  const { count, time, seed } = spec, g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = count
  const m = glowing(new T.NodeMaterial()), { P, r, edge, l } = lane(journey, { clear: 17, ...spec }), out = P.xz.div(l).mul(smoothstep(0, 24, l).oneMinus().mul(21)), C = P.add(vec3(out.x, 0, out.y)), E = C.sub(cameraPosition), far = length(E), X = normalize(cross(E, vec3(0, 1, 0))), Y = cross(X, normalize(E)), real = r(6).mul(0.012).add(0.006), size = max(real.mul(2.4), far.mul(0.0013)), p = positionGeometry; m.positionNode = C.add(X.mul(p.x)).add(Y.mul(p.y)).sub(C).mul(size).add(C)
  const flash = pow(sin(time.mul(r(7).mul(2.6).add(0.5)).add(r(8).mul(6.28))).abs(), 22), light = varying(real.div(size).pow(2).mul(2.4).min(1).mul(edge).mul(flash.mul(26).add(1.1)).mul(smoothstep(1.0, 3.5, far)).mul(dot(normalize(E), sun).max(0).pow(3).mul(2.4).add(1)).mul(spec.much ?? 1)), at = varying(p.xy); m.fragmentNode = Fn(() => { const d = dot(at, at); return vec4(vec3(...(spec.hue ?? [0.95, 0.97, 1])).mul(this_sun(journey)).mul(0.2).mul(exp(d.mul(-4.5))).mul(light).mul(journey.s.light.exposure).mul(0.6).min(0.96), 0) })()
  const mesh = new T.Mesh(g, m); mesh.name = 'glitter'; mesh.frustumCulled = false; mesh.renderOrder = 30; return mesh
}
