// SPDX-License-Identifier: Apache-2.0
// The station as the eye sees it: mother of pearl, larch, cloth, steel with the light that was traced for every corner. Five lights
// are mixed while the page runs: the planet and the stars, the sun, the floodlights, small warm lamps, and the heart, the light in
// the axis that takes the colour of whoever scores. The station turns under the sun, always: its pool of light wanders round the
// ring, the floodlights go out in front of it and come on again behind it.
import * as T from 'three/webgpu'
import { Fn, If, abs, attribute, cameraPosition, clamp, cos, cross, dFdx, dFdy, dot, float, floor, fract, fwidth, inverseSqrt, length, max, min, mix, normalize, positionWorld, pow, select, sign, sin, smoothstep, sqrt, step, texture, texture3D, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { skins, traced } from '../engine/built.js'
import { BLOCKS, RIM, RING, ROWS, STEP, SUNS, sunTo } from './build.js'
import { mural } from './teams.js'
const TAU = Math.PI * 2, KINDS = [0, 0.55, 0.42, 0.8, 0.5, 0.9, 0.8, 0.8, 1.1]
// where a point is on the ring: its own up, the way along the ring, height over the grass, angle in turns (-0.5 to 0.5)
export const ringAt = P => { const r = length(P.xy).max(0.01), n = P.xy.div(r); return { r, h: float(RING).sub(r), up: vec3(n.negate(), 0), along: vec3(n.y.negate(), n.x, 0), turn: P.x.atan(P.y.negate()).div(TAU) } }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

export const KEY = [1.75, 1.36, 0.9] // what a white floor shows under the lamp of the night
const PARTS = ['sky', 'sun', 'floods', 'warm', 'heart'], COLS = 2, GOLD = [5.0, 3.72, 2.15] // GOLD: the sun as the eye sees it, a little whiter than what it throws around; COLS: so many slices of the air are mixed anew in every frame

export class World {
  constructor(stage, made) {
    this.stage = stage; this.made = made; this.group = new T.Group(); this.group.name = 'station'; this.time = uniform(0)
    this.noon = SUNS[0]; this.first = SUNS[0]  // where on the ring the sun stands highest, now and when it was traced
    this.gold = uniform(new T.Vector2())       // the same as a direction in the plane of the wheel
    this.shift = uniform(0)                    // how far the sun has wandered, in turns
    this.w = { sky: uniform(2.2), sun: uniform(1), floods: uniform(1), warm: uniform(1.5) }; this.calm = new T.Vector3(0.1, 0.13, 0.22); this.heart = uniform(this.calm.clone()); this.flash = uniform(new T.Vector3()); this.dusk = [0.52, 0.84]; this.lampDay = 0.06; this.tint = uniform(new T.Vector3(1, 1, 1))
    this.hush = uniform(this.calm.clone())     // the heart as the grass sees it: a goal colours the stands, never the pitch
    this.key = uniform(new T.Vector3(...KEY)); this.edge = uniform(1) // the one warm lamp of the night; the light of space on every edge
    stage.light.stillShade = this.rim(positionWorld); const plain = stage.light.mover.bind(stage.light); stage.light.mover = (m, make) => plain(m, ({ N, P }) => { const o = make({ N, P }); o.glow = this.lamps(o, N, P, o.glow ?? vec3(0)); return o })
  }
  // The key: one warm light from the side of the sun, everywhere in the night from the same way. (Where the sun is, the sun is it.)
  keyWay(q) { return normalize(q.up.mul(0.84).add(q.along.mul(0.14)).add(vec3(0, 0, 0.66))) }
  // What everybody who moves gets on top of the traced light: the key with a small bright spot in the paint, and on the edges the
  // cool light of space, which looks in from the open side of the moon.
  lamps(o, N, P, glow) {
    const q = ringAt(P), K = this.keyWay(q), V = normalize(cameraPosition.sub(P)), on = this.key.mul(this.lampShare(P)).mul(this.pool(q, P)).mul(o.shade ?? 1).mul(1.75), H = normalize(K.add(V)), edge = pow(dot(N, V).clamp().oneMinus(), 2.3), cool = smoothstep(-0.2, 0.95, N.z.negate()).add(smoothstep(0.25, 1, dot(N, q.up)).mul(0.35)).add(smoothstep(0.35, 1, N.z).mul(0.25))
    return glow.add(o.albedo.mul(float(o.metal ?? 0).oneMinus()).mul(on).mul(dot(N, K).mul(0.92).add(0.08).clamp())).add(on.mul(pow(dot(N, H).clamp(), 60)).mul(float(o.coat ?? 0.1)).mul(0.8)).add(vec3(0.34, 0.7, 1.65).mul(edge).mul(cool).mul(this.edge))
  }
  // its light lies on the pitch in pools
  pool(q, P) { return cos(q.turn.mul(TAU * 10)).mul(0.25).add(0.87).mul(smoothstep(13, 6, abs(P.z)).mul(0.35).add(0.65)) }
  // the lower rows stand in the light of the pitch, the upper ones nearly in the dark: the players are the brightest thing
  low(h) { return mix(0.74, 0.14, smoothstep(0.4, 4.7, h)) }
  async load() {
    const renderer = this.stage.picture.renderer, { made } = this
    const [pictures, got] = await Promise.all([skins(renderer), traced('soccer').catch(e => (console.warn('no traced light yet:', e.message), null))]); this.pictures = pictures
    if (got && got[0].parts.map(p => p.name).join() !== PARTS.join()) { console.warn('the traced light belongs to an older station: run tools/soccer-bake.sh'); got.length = 0 }
    if (got?.length) for (const s of got[0].sets) if (s.name !== 'air' && made.sets[s.name]?.pos.length / 3 !== s.count) { console.warn(`the light of "${s.name}" belongs to an older station: run tools/soccer-bake.sh`); got.length = 0; break }
    this.info = got?.[0] ?? null; this.raw = got?.[1] ?? null
    this.tops = this.info ? this.info.parts.map(p => p.top) : [0.5, 0.2, 1.5, 0.5, 1.5]; this.airs()
  }
  // Does the sun reach this place? It comes in through the round opening of one side, over the last row: that is one circle, so
  // the edge between day and night can be worked out exactly. It is as soft as the sun is wide, and it moves without steps.
  past(P) { const L = this.stage.light.to, t = float(RIM[1]).sub(P.z).max(0).div(L.z.max(0.05)); return [length(P.xy.add(L.xy.mul(t))).sub(RING - RIM[2]), t] } // how many metres outside the sunlight, and how far it has come from the roof
  rim(P) { const [r, t] = this.past(P), soft = t.mul(0.014).add(0.02); return smoothstep(soft, soft.negate(), r) }
  // ---- the light in the air: one picture of the whole ring, a few slices of it mixed anew in every frame
  airs() {
    const g = this.info?.grid ?? this.made.light.grid, n = g.n, N = n[0] * n[1] * n[2] * 6, set = this.info?.sets.find(s => s.name === 'air'), from = set ? new Uint8Array(this.raw, set.from) : null, K = PARTS.length
    this.airParts = Array.from({ length: K }, () => new Float32Array(N * 3)); for (let y = 0; y < n[1]; y++) for (let z = 0; z < n[2]; z++) for (let x = 0; x < n[0]; x++) for (let d = 0; d < 6; d++) for (let k = 0; k < K; k++) { const b = ((z * n[1] * 6 + y + d * n[1]) * n[0] + x) * 3, a = ((((y * n[2] + z) * n[0] + x) * 6 + d) * K + k) * 4; for (let c = 0; c < 3; c++) this.airParts[k][b + c] = from ? (from[a + c] / 255) ** 2 * this.tops[k] : 0.12 }
    const t = this.airTexture = new T.Data3DTexture(new Uint16Array(N * 4), n[0], n[1] * 6, n[2]); Object.assign(t, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); this.airGrid = g
    // what the sun throws around, by itself: it is turned, not mixed
    const own = new Uint8Array(N * 4), top = this.tops[1]; for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) own[i * 4 + c] = Math.round(Math.sqrt(Math.min(1, this.airParts[1][i * 3 + c] / top)) * 255); const u = this.sunTexture = new T.Data3DTexture(own, n[0], n[1] * 6, n[2]); Object.assign(u, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1, needsUpdate: true })
    const { light } = this.stage; light.air = (P, N) => { const q = ringAt(P); return this.look(t, q, P, N, float(0)).add(this.beat(q, N)).mul(light.fill) }; this.sunAir = (P, N) => { const q = ringAt(P), c = this.look(u, q, P, N, this.shift, true); return c.mul(top).mul(this.w.sun) }
  }
  look(t, q, P, N, shift, square = false) {
    const g = this.airGrid, n = g.n, x = fract(q.turn.sub(shift)).mul(n[0] - 1).add(0.5).div(n[0]), y = clamp(q.h.sub(g.h[0]).div(g.h[1]).add(0.5), 0.5, n[1] - 0.5), z = P.z.sub(g.w[0]).div(g.w[1]).add(0.5).div(n[2]), L = vec3(dot(N, q.along), dot(N, q.up), N.z), w = L.mul(L)
    const pick = d => { const c = texture3D(t, vec3(x, y.add(d.mul(n[1])).div(n[1] * 6), z)).level(0).rgb; return square ? c.mul(c) : c }
    return pick(step(0, L.x).oneMinus()).mul(w.x).add(pick(step(0, L.y).oneMinus().add(2)).mul(w.y)).add(pick(step(0, L.z).oneMinus().add(4)).mul(w.z))
  }
  // a goal: the heart flares up, and everybody sees it at once (it is mixed into the air too slowly for that)
  beat(q, N) { return this.flash.mul(dot(N, q.up).mul(0.5).add(0.5).clamp()).mul(float(9).div(q.r.add(3))).mul(0.42) }
  // how much of the floodlights is on at an angle: they go out where the sun is
  floodAt(a) { return 1 + (this.lampDay - 1) * smooth(...this.dusk, Math.cos(a - this.noon)) }
  slices(from, many) {
    const { n } = this.airGrid, D = this.airTexture.image.data, half = T.DataUtils.toHalfFloat, [A, B, C, L, H] = this.airParts, w = this.w, a = w.sky.value, b = w.sun.value, l = w.warm.value, h = this.calm.toArray(), way = ((this.shift.value % 1) + 1) % 1 * (n[0] - 1)
    for (let j = 0; j < many; j++) { const x = (from + j) % n[0], f = w.floods.value * this.floodAt(x / (n[0] - 1) * TAU), s = ((x - way) % (n[0] - 1) + n[0] - 1) % (n[0] - 1), s0 = Math.floor(s), t = s - s0; for (let i = x, N = A.length / 3; i < N; i += n[0]) { const o = i * 3, p = (i - x + s0) * 3; for (let k = 0; k < 3; k++) D[i * 4 + k] = half(A[o + k] * a + (B[p + k] * (1 - t) + B[p + 3 + k] * t) * b + C[o + k] * f + L[o + k] * l + H[o + k] * h[k]) } }
  }
  remix() { this.slices(0, this.airGrid.n[0]); this.airTexture.needsUpdate = true; this.next = 0 }
  // the sun stands highest over the angle `noon`; share: how strong
  sun(noon, share = 1) {
    const { light } = this.stage; this.noon = noon; this.share = share; this.gold.value.set(Math.sin(noon), -Math.cos(noon)); this.shift.value = (noon - this.first) / TAU; light.sunFrom(sunTo(noon), GOLD, share, [0, 0, 0]); this.w.sun.value = share
  }
  update(dt, noon) {
    this.time.value += dt; this.sun(noon, this.share ?? 1); const n = this.airGrid.n[0]; this.slices(this.next, COLS); this.next += COLS; if (this.next >= n) { this.next = 0; this.airTexture.needsUpdate = true }
    this.flash.value.multiplyScalar(Math.exp(-dt * 1.7)); this.heart.value.copy(this.calm).add(this.flash.value); { const c = this.calm, l = (c.x * 0.3 + c.y * 0.6 + c.z * 0.1) * 0.7; this.hush.value.set(c.x * 0.3 + l, c.y * 0.3 + l, c.z * 0.3 + l) }
  }
  // 0 in the night, 1 where the sun is
  goldAt(P) { return dot(P.xy.div(length(P.xy).max(0.01)), this.gold) }
  // the lamps of the night: out where the sun is, on again a few steps behind its edge
  lampShare(P) { return mix(1, this.lampDay, smoothstep(6.5, -0.5, this.past(P)[0])) }
  // the light of a corner: four parts of its own, and what the sun throws around, taken from the air
  traced(sun = true) { const w = this.w, P = positionWorld, of = [[0, w.sky], [2, w.floods.mul(this.lampShare(P))], [3, w.warm], [4, this.heart]], c = of.map(([k, v], i) => { const c = attribute('bake' + i, 'vec4').rgb; return c.mul(c).mul(this.tops[k]).mul(v) }).reduce((a, b) => a.add(b)); return (sun ? c.add(this.sunAir(P, attribute('normal', 'vec4').xyz).mul(attribute('bake0', 'vec4').a.mul(0.8).add(0.2))) : c).mul(this.tint) }
  // The line of light under the edge of every row, worked out exactly: it shines down, on the step behind it and on the cushions.
  lines(P, N, q) {
    const w = abs(P.z), k = floor(w.sub(STEP[0]).div(STEP[1])), n = vec2(N.z.mul(sign(P.z)), dot(N, q.up)), far = abs(fract(q.turn.mul(2)).sub(0.5)).mul(180), here = smoothstep(7.6, 8, far).mul(smoothstep(74.4, 74, far))
    const one = j => { const d = vec2(j.mul(STEP[1]).add(STEP[0] - 0.012), j.mul(STEP[3]).add(STEP[2] - 0.05)).sub(vec2(w, q.h)); return dot(n, d).max(0).div(dot(d, d).max(0.0022)).mul(smoothstep(0, 0.03, d.y)).mul(step(-0.5, j)).mul(step(j, ROWS - 0.5)) }
    const { wave } = this.stage; return mix(wave.mood.mul(0.13), wave.hue.mul(0.55), wave.at(q.turn).min(1)).mul(one(k).add(one(k.add(1))).min(9)).mul(here).mul(wave.dim)
  }

  // ---- shell, wood, steel, rubber: picture and relief of the kind, traced light, live sun
  solid(hull = false) {
    const { light } = this.stage, m = new T.NodeMaterial(), { pictures } = this; m.shadowSide = T.DoubleSide
    const tint = varying(attribute('tint', 'vec4')), surf = varying(attribute('surf', 'vec4')), Ng = varying(attribute('normal', 'vec4').xyz), E0 = varying(this.traced().mul(mix(1, this.low(ringAt(positionWorld).h), step(11.3, abs(positionWorld.z))))), open = varying(attribute('bake0', 'vec4').a), at = varying(attribute('uv', 'vec2'))
    m.fragmentNode = Fn(() => {
      const P = positionWorld, q = ringAt(P), N0 = normalize(Ng), E = E0.add(this.lines(P, N0, q)), kind = floor(surf.x.mul(15).add(0.5)), has = step(0.5, kind).mul(step(kind, 8.5)), layer = kind.sub(1).clamp(0, 7).toInt(), a = texture(pictures.pattern, at).depth(layer), b = texture(pictures.relief, at).depth(layer), deep = KINDS.reduce((q, k, i) => i ? mix(q, float(k), step(i - 0.5, kind)) : q, float(0)).mul(has)
      const px = dFdx(P), py = dFdy(P), ux = dFdx(at), uy = dFdy(at), p1 = cross(py, N0), p2 = cross(N0, px), X = p1.mul(ux.x).add(p2.mul(uy.x)), Y = p1.mul(ux.y).add(p2.mul(uy.y)), inv = inverseSqrt(max(dot(X, X), dot(Y, Y)).max(1e-14)), d = b.rg.mul(2).sub(1).mul(deep), N = normalize(N0.add(X.mul(inv).mul(d.x)).add(Y.mul(inv).mul(d.y)))
      const paint = tint.rgb.mul(tint.rgb).mul(mix(vec3(1), a.rgb.mul(a.rgb).mul(4), has)).min(0.92).toVar(), glows = step(14.5, kind), rough = tint.a.mul(mix(float(1), a.a.mul(0.75).add(0.35), has)).toVar()
      // mother of pearl: colours that turn with the eye, plates of one and a half metres with a fine joint between them
      const pearl = step(10.5, kind).mul(step(kind, 11.5)); If(pearl.greaterThan(0.5), () => { const nv = dot(N0, normalize(cameraPosition.sub(P))).clamp(), grain = texture(pictures.pattern, vec2(q.turn.mul(TAU * 17), P.z.add(q.h)).div(3.1)).depth(3), soft = grain.g.mul(grain.g).mul(4), x = q.turn.mul(60), wide = fwidth(x).min(0.5), joint = smoothstep(wide.mul(1.4).add(0.006), wide.mul(0.4).add(0.002), abs(fract(x).sub(0.5))).mul(smoothstep(0.35, 0.08, wide)), f = nv.mul(7).add(soft.mul(2.4)).add(P.z.mul(0.35)); paint.mulAssign(mix(vec3(1), vec3(cos(f), cos(f.add(2.1)), cos(f.add(4.2))).mul(0.5).add(0.62), 0.16)); paint.mulAssign(soft.mul(0.1).add(0.92)); paint.mulAssign(joint.mul(-0.55).add(1)); rough.mulAssign(soft.mul(0.5).add(0.72)) })
      // the pictures on the big end walls, in the colours of the two teams: rays, and on the other side rings among stars
      If(kind.greaterThan(11.5).and(kind.lessThan(12.5)), () => {
        const x = float(19.35).sub(abs(P.z)), y = q.h.add(0.15), r = length(vec2(x, y)), t = y.atan(x).mul(2 / Math.PI), wide = fwidth(r).max(0.0005), edge = (d, w) => smoothstep(w.negate(), w, d), grain = texture(pictures.pattern, vec2(x, y).div(1.9)).depth(3).g, dry = grain.mul(grain).mul(4).mul(0.22).add(0.8)
        const ray = t.mul(13), rays = edge(abs(fract(ray).sub(0.5)).sub(0.25), fwidth(ray).max(0.0005)), [a0, a1, a2, a3] = mural[0], day = mix(mix(a1, a0, smoothstep(1.4, 7.6, r)), mix(a3, a2, smoothstep(1.4, 7.6, r)), rays), disc = mix(day, a3, edge(float(1.55).sub(r), wide)), dayAll = mix(disc, vec3(0.95, 0.9, 0.8), edge(float(0.045).sub(abs(r.sub(1.78))), wide))
        const n = r.div(0.92), band = floor(n), f1 = fract(n), k = band.div(8).clamp(0, 1), [b0, b1, b2, b3] = mural[1], night = mix(mix(b2, b1, smoothstep(0.12, 0.5, k)), b0.mul(0.3), smoothstep(0.45, 0.95, k)), line = edge(float(0.045).sub(min(f1, f1.oneMinus())), fwidth(n).max(0.0005)), cell = floor(vec2(x, y).div(0.62)), star = fract(sin(dot(cell, vec2(12.9898, 78.233))).mul(43758.5453)), spot = fract(vec2(x, y).div(0.62)).sub(0.5).sub(vec2(fract(star.mul(17)).sub(0.5), fract(star.mul(31)).sub(0.5)).mul(0.5)), shine = edge(star.mul(0.09).add(0.02).sub(abs(spot.x).mul(abs(spot.y)).mul(9).add(length(spot).mul(0.35))), fwidth(x).max(0.0005)).mul(step(0.62, star)).mul(smoothstep(1.5, 3, r)), moonDisc = edge(float(1.5).sub(r), wide), nightAll = mix(mix(mix(night, night.mul(1.5).add(0.08), line), vec3(0.95, 0.95, 0.82), shine), b3, moonDisc)
        paint.assign(mix(nightAll, dayAll, step(0, P.z)).mul(dry).mul(0.74)); rough.assign(grain.mul(0.4).add(0.3))
      })
      const c = light.shade({ albedo: paint, normal: N, rough, metal: surf.y, coat: surf.z, coatRough: float(0.18), light: E, sun: float(light.stillShade).mul(float(light.nearShade)).mul(mix(1, this.low(q.h), step(11.3, abs(P.z)))), sheen: mix(paint, vec3(1), 0.25).mul(surf.w).mul(0.9), shine: smoothstep(0, 0.35, open).mul(0.8).add(0.2) })
      return light.finish(mix(c, tint.rgb.mul(tint.rgb).mul(tint.a).mul(12).mul(this.lampShare(P).mul(0.9).add(0.1)), glows))
    })(); return m
  }
  // ---- the hull: plates with dark seams, no two the same, rows of small warm windows
  plates() {
    this.names(); const { light } = this.stage, m = new T.NodeMaterial(), Ng = varying(attribute('normal', 'vec4').xyz), E = varying(this.traced()), at = varying(attribute('uv', 'vec2'))
    const dice = p => fract(sin(dot(p, vec2(12.9898, 78.233))).mul(43758.5453))
    m.fragmentNode = Fn(() => {
      const P = positionWorld, N0 = normalize(Ng), big = at.mul(vec2(120, 26)), row = floor(big.y), q = vec2(big.x.add(floor(row.mul(0.5)).mul(0.5)), big.y), cell = floor(q), f = fract(q), wide = fwidth(q).max(0.0001), half = dice(cell.add(3.7)).greaterThan(0.62), f2 = fract(vec2(f.x.mul(2), f.y)), g = mix(f, f2, half.select ? half.select(1, 0) : 0), e = min(f, f.oneMinus()), seam = smoothstep(vec2(0.012), vec2(0.012).add(wide.mul(1.5)), e), line = seam.x.mul(seam.y), n = dice(cell.add(floor(f.x.mul(2)).mul(half.select ? half.select(17, 0) : 0)))
      const tone = mix(0.55, 0.78, n), paint = mix(vec3(0.05, 0.055, 0.06), vec3(tone, tone.mul(1.0), tone.mul(1.01)), line).toVar(), port = step(0.86, dice(cell.add(9.1))).mul(smoothstep(0.02, 0.06, f.x.sub(0.2))).mul(smoothstep(0.02, 0.06, float(0.8).sub(f.x))).mul(smoothstep(0.03, 0.09, f.y.sub(0.36))).mul(smoothstep(0.03, 0.09, float(0.64).sub(f.y))), bars = step(0.12, fract(f.x.mul(9)))
      // a broad stripe in the colour of the side, and the name of the club
      const own = P.z.greaterThan(0), v = select(own, at.y, at.y.oneMinus()), hue = select(own, mural[0][1].mul(0.9), mural[1][1].mul(0.8)), wv = fwidth(v).max(0.0001), stripe = smoothstep(wv.negate(), wv, float(0.011).sub(abs(v.sub(0.255)))).add(smoothstep(wv.negate(), wv, float(0.0035).sub(abs(v.sub(0.274)))))
      const flip = step(0, P.y), tu = select(own, at.x, at.x.oneMinus()), tv = v.sub(0.12).div(0.078), word = texture(this.name, vec2(mix(tu, tu.oneMinus(), flip), mix(tv, tv.oneMinus(), flip))).r.mul(step(0, tv)).mul(step(tv, 1))
      paint.assign(mix(paint, hue.mul(line.mul(0.5).add(0.5)), stripe.min(1).mul(0.92))); paint.assign(mix(paint, vec3(0.03, 0.035, 0.07), word.mul(0.92)))
      paint.assign(mix(paint, vec3(0.02), port)); const N = normalize(N0.add(vec3(dice(cell).sub(0.5), dice(cell.add(1.3)).sub(0.5), dice(cell.add(2.1)).sub(0.5)).mul(0.03)))
      const c = light.shade({ albedo: paint, normal: N, rough: mix(float(0.3), float(0.55), n), metal: step(0.8, dice(cell.add(5.5))).mul(0.7), light: E, sun: float(1) })
      return light.finish(c.mul(vec3(0.8, 1.16, 1.95)).add(vec3(1, 0.62, 0.3).mul(port).mul(bars).mul(2.4)))
    })(); return m
  }
  // the name of the club, painted eight times round the hull, over the middle of every stand
  names() {
    const c = Object.assign(document.createElement('canvas'), { width: phone ? 2048 : 4096, height: phone ? 64 : 128 }), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.font = `900 italic ${c.height * 0.86}px "Arial Black", "Helvetica Neue", Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; for (const [a, b] of BLOCKS) x.fillText(this.stage.club?.name?.toUpperCase() || 'THE SOCCER CLUB', (a + b) / 2 / TAU * c.width, c.height * 0.54, (b - a) / TAU * c.width * 0.9)
    const t = this.name = new T.CanvasTexture(c); Object.assign(t, { flipY: false, wrapS: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, anisotropy: 8 }); return t
  }
  // One set of corners, cut into pieces of the ring, so that what is behind the eye is not drawn.
  pieces(S, set, material, { cuts = phone ? 6 : 8, sides = true } = {}) {
    const n = S.pos.length / 3, where = this.info?.sets.find(s => s.name === set), K = PARTS.length * 4, all = where ? new Uint8Array(this.raw, where.from, n * K) : null, raw = new Uint8Array(n * 16).fill(120), nrm = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) nrm[i * 4 + k] = Math.round(S.nrm[i * 3 + k] * 127)
    if (all) for (let i = 0; i < n; i++) [0, 8, 12, 16].forEach((p, k) => { for (let c = 0; c < 4; c++) raw[i * 16 + k * 4 + c] = all[i * K + p + c] })
    const small = (a, f = x => x) => { const o = new Uint8Array(a.length); for (let i = 0; i < o.length; i++) o[i] = Math.round(Math.min(1, Math.max(0, f(a[i], i))) * 255); return o }, both = new T.InterleavedBuffer(raw, 16)
    const shared = { position: new T.BufferAttribute(Float32Array.from(S.pos), 3), normal: new T.BufferAttribute(nrm, 4, true), tint: new T.BufferAttribute(small(S.col, (x, i) => i % 4 === 3 ? x : Math.sqrt(x)), 4, true), uv: new T.BufferAttribute(Float32Array.from(S.uv), 2), surf: new T.BufferAttribute(small(S.surf), 4, true) }; for (let k = 0; k < 4; k++) shared['bake' + k] = new T.InterleavedBufferAttribute(both, 4, k * 4, true)
    const lists = new Map(), { idx, pos } = S; for (let i = 0; i < idx.length; i += 3) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { const v = idx[i + k] * 3; x += pos[v]; y += pos[v + 1]; z += pos[v + 2] } const key = Math.floor((Math.atan2(x, -y) / TAU + 1) * cuts) % cuts * 2 + (sides && z > 0 ? 1 : 0); let l = lists.get(key); if (!l) lists.set(key, l = []); l.push(idx[i], idx[i + 1], idx[i + 2]) }
    const group = new T.Group(); group.name = set; for (const list of lists.values()) { const g = new T.BufferGeometry(); for (const [k, a] of Object.entries(shared)) g.setAttribute(k, a); g.setIndex(new T.BufferAttribute(Uint32Array.from(list), 1)); const b = new T.Box3(), p = new T.Vector3(); for (const v of list) b.expandByPoint(p.set(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2])); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new T.Sphere()); const mesh = new T.Mesh(g, material); mesh.name = set; mesh.matrixAutoUpdate = false; group.add(mesh) }
    return group
  }
  build() {
    const { sets } = this.made; this.group.add(this.pieces(sets.solid, 'solid', this.solid()), this.pieces(sets.hull, 'hull', this.plates(), { sides: false })); this.sun(this.noon); return this.group
  }
}
