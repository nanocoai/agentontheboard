// SPDX-License-Identifier: Apache-2.0
// The nebula. The tower floats over a valley inside a cloud where stars are born: mountains of dust stand all around it on the
// horizon, tall pillars rise from them in the north, and the low light of a hot star in the west draws their edges. Three young stars
// are still hidden. One after the other they begin to burn, and one can see their light run out through the clouds.
// The clouds have a real shape in space, with real shadows. They are so far away that they look the same from every window, so
// they are worked out only once, as two pictures of everything around the tower; after that they are only looked at.
import * as T from 'three/webgpu'
import { Break, Continue, If, Loop, clamp, cos, cross, dot, exp, float, floor, fract, int, ivec2, length, max, min, mix, mod, normalize, pow, screenCoordinate, screenUV, sin, smoothstep, sqrt, step, texture, texture3D, textureLoad, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { S, dice, dome, ease, footprint, frame, h2, lerp, stars, sunAt, v3 } from './heavens.js'
import { glitter } from './rings.js'
const PI = Math.PI, V = (...a) => new T.Vector3(...a), way = (a, e, l = 1) => V(Math.cos(a) * Math.cos(e) * l, Math.sin(e) * l, Math.sin(a) * Math.cos(e) * l), WIDE = 3.7, TALL = 1.5, CELL = 96, SLICES = 64
// ---- noise in space that repeats: round shapes, thin sheets, small round shapes, balls like those of a thundercloud
export async function mist(n, seed, beat) {
  const rnd = dice(seed), data = new Uint8Array(n * n * n * 4), net = P => { const g = new Float32Array(P * P * P * 3); for (let i = 0; i < g.length; i += 3) { const y = rnd() * 2 - 1, a = rnd() * PI * 2, q = Math.sqrt(1 - y * y); g[i] = Math.cos(a) * q; g[i + 1] = y; g[i + 2] = Math.sin(a) * q } const at = Array.from({ length: n }, (_, i) => { const x = i / n * P, c = Math.floor(x), f = x - c; return [c, (c + 1) % P, f, f * f * f * (f * (f * 6 - 15) + 10)] }); return { P, g, at } }
  const nets = [4, 7, 11, 4, 7, 11, 7, 11].map(net) // no finer: a wave needs about 6 cells, or the straight lines between the cells show as ribs
  const look = (o, i, j, k) => {
    const { P, g } = o, [x0, x1, fx, u] = o.at[i], [y0, y1, fy, v] = o.at[j], [z0, z1, fz, w] = o.at[k], one = (x, y, z, a, b, c) => { const q = ((z * P + y) * P + x) * 3; return g[q] * a + g[q + 1] * b + g[q + 2] * c }
    const a = one(x0, y0, z0, fx, fy, fz), b = one(x1, y0, z0, fx - 1, fy, fz), c = one(x0, y1, z0, fx, fy - 1, fz), d = one(x1, y1, z0, fx - 1, fy - 1, fz), e = one(x0, y0, z1, fx, fy, fz - 1), f = one(x1, y0, z1, fx - 1, fy, fz - 1), h = one(x0, y1, z1, fx, fy - 1, fz - 1), l = one(x1, y1, z1, fx - 1, fy - 1, fz - 1)
    const p = a + (b - a) * u, q = c + (d - c) * u, r = e + (f - e) * u, s = h + (l - h) * u, m = p + (q - p) * v, t = r + (s - r) * v; return (m + (t - m) * w) * 1.5
  }
  const B = 6, balls = new Float32Array(B * B * B * 3).map(() => rnd()), near = (i, j, k) => { const x = i / n * B, y = j / n * B, z = k / n * B, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let best = 9; for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const q = ((((Z + c + B) % B) * B + (Y + b + B) % B) * B + (X + a + B) % B) * 3, dx = X + a + balls[q] - x, dy = Y + b + balls[q + 1] - y, dz = Z + c + balls[q + 2] - z, l = dx * dx + dy * dy + dz * dz; if (l < best) best = l } return Math.sqrt(best) }
  const sheet = x => 1 - Math.min(1, Math.abs(x) * 1.9), byte = x => x < 0 ? 0 : x > 1 ? 255 : Math.round(x * 255); let begin = performance.now(), o = 0
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) { const L = m => look(nets[m], i, j, k); data[o++] = byte(0.5 + 0.5 * (L(0) + L(1) * 0.5 + L(2) * 0.25) / 1.3); data[o++] = byte((sheet(L(3)) + sheet(L(4)) * 0.5 + sheet(L(5)) * 0.25) / 1.75); data[o++] = byte(0.5 + 0.5 * (L(6) + L(7) * 0.5) / 1.15); data[o++] = byte(1 - near(i, j, k) * 1.05) }
    if (performance.now() - begin > 4) { await beat(); begin = performance.now() }
  }
  const t = new T.Data3DTexture(data, n, n, n); Object.assign(t, { format: T.RGBAFormat, type: T.UnsignedByteType, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, wrapR: T.RepeatWrapping, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, unpackAlignment: 4 }); t.needsUpdate = true; return t
}
// from a height on the picture to the angle up there and back: twice as many points near the horizon, where the windows look, as at the poles
const upOf = v => { const x = v.mul(2).sub(1); return x.mul(x.mul(x).mul(0.5).add(0.5)).mul(PI / 2) }, vOf = e => { const y = e.div(PI / 2).toVar(), w = sqrt(y.mul(y).add(1 / 27)).toVar(); return pow(y.add(w), 1 / 3).sub(pow(w.sub(y), 1 / 3)).mul(0.5).add(0.5) }
// the same place in a grid that is turned: so the grids of the noise never lie upon each other
const tilt = (q, a, b) => { const [X, Y, Z] = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)].map(v => v.applyEuler(new T.Euler(a, b, a * 0.7))); return vec3(dot(q, v3(X)), dot(q, v3(Y)), dot(q, v3(Z))) }
// a young star: a small hot point, its glow, and four thin rays
export const spark = (D, P, hue) => { const at = P.isVector3 ? v3(P) : P, X = normalize(cross(at, vec3(0, 1, 0))), Y = cross(X, at), s = dot(D, at), x = dot(D, X).abs(), y = dot(D, Y).abs(), r = sqrt(x.mul(x).add(y.mul(y))), ray = exp(min(x, y).mul(-1500)).mul(exp(max(x, y).mul(-26))).add(exp(x.sub(y).abs().mul(-1900)).mul(exp(r.mul(-60))).mul(0.4)); return hue.mul(vec3(60).mul(exp(s.sub(1).mul(260000))).add(exp(s.sub(1).mul(26000)).mul(7)).add(exp(r.mul(-34)).mul(0.8)).add(exp(r.mul(-9)).mul(0.1)).add(ray.mul(2.2)).mul(step(0, s))) }
const code = x => sqrt(x.max(0).div(8)).min(1), pack = (a, b) => floor(a.clamp(0, 1).mul(4095).add(0.5)).mul(4096).add(floor(b.clamp(0, 1).mul(4095).add(0.5))), high = p => floor(p.div(4096)).div(4095), low = p => mod(p, 4096).div(4095)
export class Nebula {
  constructor(journey, spec, heavens, painter) {
    Object.assign(this, { journey, spec, heavens, painter }); const d = this.dice = dice(spec.seed + 5), first = !spec.round; this.group = new T.Group(); this.group.name = spec.name; this.sun = V(5.5, 5.7, 6.1); this.base = V(0.022, 0.022, 0.034); this.fill = 1
    this.time = uniform(0); this.lit = [0, 1, 2].map(() => uniform(0)); this.wave = [0, 1, 2].map(() => uniform(-9)); this.echo = uniform(-9)
    const a = this.az = PI * 1.5 + (first ? -0.17 : d.in(-0.3, 0.12)); this.face = way(a, 0)
    // colours. far, mid, near: the thin gas, by how much light it gets; veil: what the light blows off the edges of the clouds; dust: the clouds
    this.hue = first ? { far: [0.13, 0.09, 0.36], mid: [0.05, 0.3, 0.62], near: [0.36, 0.82, 1.0], veil: [1.0, 0.33, 0.36], dust: [1.0, 0.56, 0.3], young: [[1.0, 0.66, 0.34], [0.5, 0.75, 1.25], [1.0, 0.42, 0.66]] } : d.of([
      { far: [0.3, 0.08, 0.22], mid: [0.7, 0.22, 0.3], near: [1.0, 0.72, 0.5], veil: [0.3, 0.7, 1.0], dust: [0.56, 0.62, 0.86], young: [[0.5, 0.8, 1.25], [1.1, 0.8, 0.5], [0.9, 0.5, 1.0]] },
      { far: [0.05, 0.14, 0.12], mid: [0.12, 0.46, 0.32], near: [0.75, 1.0, 0.6], veil: [1.0, 0.62, 0.22], dust: [0.95, 0.62, 0.34], young: [[1.1, 0.5, 0.3], [0.6, 1.0, 0.9], [0.95, 0.85, 1.1]] },
      { far: [0.2, 0.1, 0.4], mid: [0.42, 0.22, 0.85], near: [0.9, 0.75, 1.15], veil: [0.3, 0.9, 0.85], dust: [0.9, 0.52, 0.62], young: [[0.5, 0.95, 1.15], [1.1, 0.85, 0.55], [1.0, 0.4, 0.5]] },
      { far: [0.07, 0.1, 0.3], mid: [0.5, 0.3, 0.12], near: [1.1, 0.86, 0.5], veil: [0.95, 0.3, 0.2], dust: [0.72, 0.5, 0.42], young: [[0.6, 0.75, 1.3], [1.05, 0.9, 0.7], [0.5, 1.0, 0.8]] }])
    // the hot star in the west and the three young ones; the pillars: direction, height and distance of the top, direction of the foot, how wide at both
    const j = (x, w) => x + (first ? 0 : d.in(-w, w)); this.stars = [V().copy(S).multiplyScalar(2.5), way(a + j(0.105, 0.08), j(0.235, 0.04), 1.62), way(j(0.42, 0.3), j(-0.075, 0.03), 1.5), way(PI / 2 + j(0.15, 0.3), j(-0.02, 0.04), 1.22)]
    this.pillars = [[0, 0.33, 1.36, 0.16, 0.07, 0.17], [-0.23, 0.17, 1.46, -0.12, 0.062, 0.18], [0.3, 0.09, 1.2, 0.4, 0.05, 0.15], [2.15, 0.16, 1.7, 2.22, 0.085, 0.22], [3.7, 0.1, 1.5, 3.6, 0.06, 0.17]].map(([a0, e0, l0, a1, w0, w1]) => [way(a + j(a0, 0.08), j(e0, 0.07), l0), way(a + j(a1, 0.06), -0.52, l0 * 1.05), w0 * j(1, 0.25), w1 * j(1, 0.2)])
  }
  look(q, k) { return texture3D(this.noise, q.mul(k).add(this.at)).level(0) }
  // the land under everything: how far below the top of the clouds a place is; a valley around the tower, mountains further out
  deep(q) { const r = length(q.xz), m = this.look(vec3(q.x, 1.9, q.z), 0.235); return smoothstep(0.5, 2.5, r).mul(0.47).sub(0.47).add(m.r.sub(0.5).mul(1.05).add(m.b.sub(0.5).mul(0.3)).mul(smoothstep(0.35, 1.3, r))).sub(smoothstep(2.8, 3.5, r).mul(0.7)).sub(q.y) }
  pillar(q) { let l = float(9); for (const [P, F, w0, w1] of this.pillars) { const L = v3(V().subVectors(F, P)), s = q.sub(v3(P)), h = clamp(dot(s, L).div(F.distanceToSquared(P)), 0, 1); l = min(l, length(s.sub(L.mul(h))).div(mix(float(w0), float(w1), h))) } return l }
  // how far inside a cloud a place is: over 0 there is dust. Balls on balls on balls, as in a thundercloud
  body(q, deep, pillar, fine = true) {
    const Q = q.add(this.look(q, 0.31).rgb.sub(0.5).mul(0.3)).toVar(), b = this.look(Q, 0.93).toVar(), c = this.look(tilt(Q.mul(vec3(1, 0.62, 1)), 0.62, 0.41), 2.9).toVar(), n = b.a.sub(0.45).mul(1.05).add(b.r.sub(0.5).mul(0.9)).add(c.a.sub(0.45).mul(0.56)).add(c.b.sub(0.5).mul(0.34)).toVar(); if (fine) { const e = this.look(tilt(Q.mul(vec3(1, 0.7, 1)), -0.83, 1.13), 8.7); n.addAssign(e.a.sub(0.45).mul(0.27).add(e.g.sub(0.45).mul(0.2)).mul(smoothstep(1.1, 3.4, length(q)).oneMinus())) }
    return max(deep.mul(4.2).add(n), pillar.oneMinus().mul(1.3).add(n.mul(0.85)))
  }
  // how much light of each star comes through to a place: worked out for a grid of 96 x 64 x 96 places
  shade(q) { const x = q.x.div(WIDE * 2).add(0.5).mul(CELL).clamp(0.5, CELL - 0.5), z = q.z.div(WIDE * 2).add(0.5).mul(CELL).clamp(0.5, CELL - 0.5), y = q.y.div(TALL * 2).add(0.5).mul(SLICES).sub(0.5).clamp(0, SLICES - 1.001), i = floor(y), one = s => texture(this.grid.texture, vec2(mod(s, 8).mul(CELL).add(x), floor(s.div(8)).mul(CELL).add(z)).div(CELL * 8)).level(0); return mix(one(i), one(i.add(1)), y.sub(i)) }
  // one look out into the clouds, step by step: the light of the hot star in colour, how much one sees through, the light of the three young ones, how far away it is
  march(D) {
    const { hue } = this, n = phone ? 80 : 190, s = float(0.4).toVar('far'), step_ = float(0.03).toVar('pace'), odd = fract(fract(dot(floor(screenCoordinate.xy), vec2(0.06711056, 0.00583715))).mul(52.9829189)).toVar('odd'), sum = vec4(0, 0, 0, 1).toVar('sum'), young = vec4(0, 0, 0, 1e-4).toVar('young'), depth = float(3e-4).toVar('depth'), thick = float(0).toVar('thick'), lit = vec4(0, 0, 0, 0).toVar('lit'), was = float(-1.01).toVar('lastB'), from = float(0.401).toVar('lastAt'), [s1, ...three] = this.stars.map(v3)
    Loop(n, () => {
      // each point of the picture looks at another place within the step: the mean of 3 x 3 points has no stripes
      const at = s.add(step_.mul(odd)).toVar(), q = D.mul(at).toVar(), deep = this.deep(q).toVar(), pillar = this.pillar(q).toVar(), close = max(deep.mul(4.2), pillar.oneMinus()).add(1.35).toVar(), b = float(-1).toVar(); If(close.greaterThan(0), () => { b.assign(this.body(q, deep, pillar)) })
      // the light changes fast right under the skin of a cloud. So a step that has come into a cloud goes back to the skin and starts there, small
      If(b.greaterThan(0.004).and(was.lessThan(0)), () => { s.assign(from.add(at.sub(from).mul(was.negate()).div(b.sub(was)))); step_.assign(0.003); was.assign(1); Continue() }); from.assign(at); was.assign(mix(b, was, step(0, b)))
      const L = s1.sub(q).toVar(), d = length(L).toVar(), I = float(2.7).div(pow(d, 1.25).add(0.22)).toVar(), shade = this.shade(q).toVar(), g = this.look(q.mul(vec3(1, 0.7, 1)), 0.52), g2 = this.look(q, 1.43)
      const gas = pow(g.g.mul(0.6).add(g2.g.mul(0.4)), 3.4).mul(1.35).add(g.r.mul(0.12)).mul(exp(deep.min(0).mul(1.7))).mul(smoothstep(0.4, 0.9, s)).toVar(), light = I.mul(shade.r.mul(0.8).add(0.2)), tone = mix(mix(v3(hue.far), v3(hue.mid), smoothstep(0.3, 1.0, light.add(g.b.sub(0.5).mul(0.4)))), v3(hue.near), smoothstep(1.0, 3.4, light))
      thick.assign(0); lit.assign(vec4(tone.mul(gas).mul(light.mul(0.85).add(0.14)).mul(0.9).add(tone.mul(smoothstep(2.0, 3.6, s)).mul(0.1)), gas.mul(0.22).add(smoothstep(2.2, 3.6, s).mul(0.5))))
      If(close.greaterThan(0), () => {
        const solid = smoothstep(0, 0.2, b).mul(34), veil = smoothstep(-0.6, 0.02, b).mul(smoothstep(0.02, 0.3, b).oneMinus()).mul(g2.g.mul(1.3).add(0.15)).toVar(), to = q.add(L.div(d).mul(0.026)), near = exp(this.body(to, this.deep(to), this.pillar(to)).add(0.05).clamp(0, 0.9).mul(-4.6)), sunny = I.mul(shade.r).mul(near).toVar(), through = shade.r.mul(near).max(0.02)
        const cold = mix(v3(hue.mid), v3(hue.far), 0.4).mul(exp(b.max(0).mul(-1.3))).mul(0.05), dust = v3(hue.dust).mul(pow(vec3(through), vec3(0.05, 0.24, 0.42))).mul(sunny).mul(0.74).add(cold).mul(solid)
        lit.addAssign(vec4(dust.add(mix(v3(hue.veil), v3(hue.dust), 0.25).mul(veil).mul(sunny.mul(1.5).add(I.mul(0.06)))), solid.add(veil.mul(0.7)))); thick.assign(solid.add(veil.mul(1.6)))
      })
      const all = lit.a.add(1e-3).toVar(), gone = exp(all.mul(step_).negate()).toVar(), part = sum.a.mul(gone.oneMinus()).div(all).toVar()
      const M = shade.gba.mul(vec3(...three.map(p => float(1).div(dot(p.sub(q), p.sub(q)).add(0.016))))); young.addAssign(vec4(M.mul(thick.mul(0.36).add(gas.mul(0.7))).mul(part).mul(0.12), part.mul(all))); depth.addAssign(part.mul(all).mul(at))
      sum.assign(vec4(sum.rgb.add(lit.rgb.mul(part)), sum.a.mul(gone))); s.addAssign(step_); step_.assign(min(step_.mul(1.25), at.mul(phone ? 0.02 : 0.0112).add(phone ? 0.02 : 0.011).mul(mix(float(2.4), mix(float(1), float(0.42), smoothstep(0.85, 1.3, close)), smoothstep(-0.8, 0, close))))); If(sum.a.lessThan(0.01).or(s.greaterThan(3.6)), () => { Break() })
    }); const c = code(sum.rgb), y = code(young.rgb); return vec4(pack(c.r, c.g), pack(c.b, smoothstep(0.01, 1, sum.a)), pack(y.r, y.g), pack(y.b, depth.div(young.a.max(2e-4)).div(4)))
  }
  async make() {
    const { painter, dice: d, journey } = this; this.noise = await mist(phone ? 48 : 64, 77, () => painter.beat()); this.at = this.spec.round ? vec3(d(), d(), d()) : vec3(0.13, 0.52, 0.31)
    this.grid = painter.target(CELL * 8, CELL * 8, { mips: false }); await painter.paint(this.grid, () => {
      const p = floor(screenUV.mul(CELL * 8)), i = mod(p, CELL).add(0.5).div(CELL).sub(0.5).mul(WIDE * 2), y = floor(p.x.div(CELL)).add(floor(p.y.div(CELL)).mul(8)).add(0.5).div(SLICES).sub(0.5).mul(TALL * 2), q = vec3(i.x, y, i.y).toVar()
      const one = P => { const L = v3(P).sub(q), l = length(L).toVar(), dir = L.div(l).toVar(), t = float(0).toVar(), n = 15; let s = 0.045; for (let i = 0; i < n; i++) { const k = 0.045 * 1.19 ** i, at = q.add(dir.mul(s)); t.addAssign(smoothstep(-0.1, 0.4, this.body(at, this.deep(at), this.pillar(at), false)).mul(k).mul(step(s, l.sub(0.07)))); s += k } return exp(t.mul(-9.5)) }
      return vec4(...this.stars.map(one))
    }, 7)
    const W = phone ? 2048 : 4096, H = W / 4, raw = new T.RenderTarget(W, H, { type: T.FloatType, depthBuffer: false, generateMipmaps: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter }), look = screenUV; this.high = H
    await painter.paint(raw, () => { const a = look.x.mul(PI * 2), b = upOf(look.y); return this.march(vec3(cos(a).mul(cos(b)), sin(b), sin(a).mul(cos(b))).toVar()) }, 6); const from = textureLoad(raw.texture, ivec2(int(screenCoordinate.x), int(screenCoordinate.y)))
    this.one = painter.target(W, H, {}); this.one.texture.wrapS = T.RepeatWrapping; await painter.paint(this.one, () => { const at = (x, y) => { const p = textureLoad(raw.texture, ivec2(int(screenCoordinate.x).add(x).clamp(0, W - 1), int(screenCoordinate.y).add(y).clamp(0, H - 1))).toVar(), c = vec3(high(p.r), low(p.r), high(p.g)); return vec4(c.mul(c).mul(8), low(p.g)) }; return at(0, 0).mul(0.16).add(at(1, 0).add(at(-1, 0)).add(at(0, 1)).add(at(0, -1)).mul(0.115)).add(at(1, 1).add(at(-1, 1)).add(at(1, -1)).add(at(-1, -1)).mul(0.095)) }, 0.1); this.two = painter.target(W, H, { half: false }); this.two.texture.wrapS = T.RepeatWrapping; await painter.paint(this.two, () => { const p = from.toVar(), grain = h2(screenCoordinate.xy).sub(0.5).div(255); return vec4(high(p.b), low(p.b), high(p.a), low(p.a)).add(grain) }, 0.1)
    raw.dispose(); this.noise.dispose(); this.grid.dispose(); this.dome = dome(journey, D => this.sky(D), 'the nebula'); this.group.add(this.dome)
    this.motes = glitter(journey, { count: phone ? 600 : 2600, box: [230, 140, 230], run: V(0.8, 0.05, 0.3), time: this.time, seed: 71, hue: [1, 0.86, 0.8] }); this.group.add(this.motes)
  }
  sky(D) {
    const W = this.one.width, px = footprint(D), at = vec2(fract(D.z.atan(D.x).div(PI * 2)), vOf(D.y.clamp(-1, 1).asin())), lod = max(px.mul(W / PI / 2).log2(), 0), A = texture(this.one.texture, at).level(lod).toVar(), b = texture(this.two.texture, at).level(lod).toVar(), B = b.rgb.mul(b.rgb).mul(8), c = A.rgb.toVar(), q = D.mul(b.a.mul(4)).toVar()
    // the light of the hot star is not quite steady: now and then a brighter ring runs out from it through the clouds
    const ring = (P, t, w) => exp(length(q.sub(v3(P))).sub(t).div(w).pow2().negate()); c.mulAssign(ring(this.stars[0], this.echo, 0.16).mul(0.75).add(1))
    this.stars.slice(1).forEach((P, i) => { const d = length(q.sub(v3(P))), on = smoothstep(0, 0.25, this.wave[i].sub(d)), front = ring(P, this.wave[i], 0.09), hue = v3(this.hue.young[i]); c.addAssign(mix(hue, mix(v3(this.hue.veil), hue, 0.35), smoothstep(0.1, 0.9, d)).mul([B.r, B.g, B.b][i]).mul(on.add(front.mul(1.6))).mul(this.lit[i])) })
    c.addAssign(this.heavens.sky(D, px, 0.42).mul(A.a.min(1))); c.addAssign(stars(D.zxy, px, float(0)).mul(0.34).mul(A.a.mul(0.8).add(0.2)))
    this.stars.slice(1).forEach((P, i) => c.addAssign(spark(D, P.clone().normalize(), v3(this.hue.young[i]).mul(0.7).add(0.35)).mul(this.lit[i]))); c.addAssign(sunAt(D, float(1), vec3(0.86, 0.95, 1.12))); return c
  }
  update(dt, t) {
    this.time.value += dt; const T_ = [6.6, 34, 78]; T_.forEach((w, i) => { const k = t - w; this.lit[i].value = k < 0 ? 0 : ease(k, 0, 0.7) * (1 + 2.6 * Math.exp(-k * 1.1)) * (1 + 0.05 * Math.sin(this.time.value * (0.7 + i * 0.23) + i)); this.wave[i].value = k < 0 ? -9 : k * 0.2 }); const c = (t - 100) % 60; this.echo.value = t < 100 ? -9 : c * 0.14
  }
  // first against the star in the west, then around the south of the tower until the pillars stand beside it
  shot(t) {
    const { mid, size } = frame(this.journey, t), k = ease(t, 0, 9.2), a = lerp(0.12, this.az - PI + 0.44, k), l = size * lerp(1.45, 2.05, k), f = this.face, q = ease(t, 0.8, 8.8)
    return { at: V(Math.cos(a) * l, mid + size * lerp(-0.46, 0.12, k), Math.sin(a) * l), to: V(lerp(-size * 1.4, f.x * size * 0.9, q), mid + size * lerp(0.16, 0.07, q), lerp(-size * 0.1, f.z * size * 0.9, q)), fov: lerp(62, 58, k), roll: lerp(0.1, 0, k), long: 10.2 }
  }
  dispose() { for (const t of [this.one, this.two]) t?.dispose(); this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose() }); this.group.removeFromParent() }
}
