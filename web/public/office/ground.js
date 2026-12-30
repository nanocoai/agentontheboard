// SPDX-License-Identifier: Apache-2.0
// Land to fly low over: craters, plains, canyons. It is worked out once as a picture of heights that repeats without a seam;
// from it a second picture is made that already holds the light of the low sun with all its long shadows. The sun never moves
// up here, so nothing has to be worked out again: the ground is only looked at, and that is why it is sharp, cheap and still.
import * as T from 'three/webgpu'
import { Fn, Loop, abs, atan, cameraPosition, clamp, cos, dFdx, dFdy, dot, exp, float, floor, fract, int, length, max, min, mix, mod, normalize, positionGeometry, positionWorld, pow, screenUV, sin, smoothstep, sqrt, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { LOOK, S, ending, h2, h22 } from './heavens.js'
const PI = Math.PI
export const WEST = (() => { const l = Math.hypot(S.x, S.z); return [S.x / l, S.z / l] })() // where the sun stands, on the map
// noise that repeats after n cells: round hills without the squares of plain noise
export const waves = Fn(([p, n]) => { const i = floor(p), f = fract(p), u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)), g = (x, y) => { const a = h2(mod(i.add(vec2(x, y)), n)).mul(PI * 2); return dot(vec2(cos(a), sin(a)), f.sub(vec2(x, y))) }; return mix(mix(g(0, 0), g(1, 0), u.x), mix(g(0, 1), g(1, 1), u.x), u.y).mul(1.45) })
export const hills = (u, n, k, keep = 0.5, o = 0) => { let s = float(0), a = 1; for (let i = 0; i < k; i++) { s = s.add(waves(u.mul(n).add(o + i * 5.3), float(n)).mul(a)); n *= 2; a *= keep } return s }
export const ridges = (u, n, k, keep = 0.5, o = 0) => { let s = float(0), a = 1, w = float(1); for (let i = 0; i < k; i++) { const r = abs(waves(u.mul(n).add(o + i * 5.3), float(n))).mul(1.6).oneMinus().max(0).pow(2).mul(w); s = s.add(r.mul(a)); w = r.mul(1.4).clamp(0, 1); n *= 2; a *= keep } return s }
// Craters of one size: n x n cells, each may hold one. Young ones are deep, sharp and bright with rays, old ones are worn.
// Large ones have a flat floor, steps at the wall and a hill in the middle. Gives heights as a share of the picture's width.
export const craters = (u, n, seed, { share = 0.6, deep = 1, large = false, rough = float(0), bare = float(0) } = {}) => {
  const q = u.mul(n), i = floor(q), f = fract(q), high = float(0).toVar(), bright = float(0).toVar()
  Loop({ start: int(-1), end: int(1), condition: '<=' }, { start: int(-1), end: int(1), condition: '<=' }, ({ i: y, j: x }) => {
    const c = vec2(float(x), float(y)), m = mod(i.add(c), n), o = h22(m.add(seed)), k = h2(m.add(seed + 4.1)), age = h2(m.add(seed + 9.7)), rad = mix(float(0.09), float(0.4), k.mul(k)), e = f.sub(c.add(o.mul(0.5).add(0.25))), l = length(e), d = l.div(rad).mul(rough.mul(0.16).add(1)).toVar(), on = step(h2(m.add(seed + 1.3)), float(share).mul(bare.mul(0.75).oneMinus())), fresh = age.mul(age).mul(0.75).oneMinus()
    let bowl = d.mul(d).oneMinus().mul(-1); if (large) bowl = max(bowl.add(sin(d.mul(26)).mul(0.035).mul(smoothstep(0.55, 0.75, d))), float(-0.62)).add(exp(d.mul(d).mul(-46)).mul(0.42).mul(rough.mul(0.9).add(1))).add(rough.mul(0.05))
    const rim = mix(pow(d.max(1e-3), 5), pow(d.max(1), -3.2), step(1, d)).mul(0.24), shape = mix(bowl.mul(smoothstep(0.9, 1.02, d).oneMinus()), float(0), step(1.02, d)).add(rim.mul(rough.mul(1.3).add(1)).mul(smoothstep(1.6, 3.0, d).oneMinus()))
    high.addAssign(shape.mul(rad).mul(on).mul(fresh).mul(0.38 * deep / n)); const a = atan(e.y, e.x), streak = pow(sin(a.mul(floor(k.mul(13)).add(5)).add(k.mul(90)).add(rough.mul(5))).mul(0.5).add(0.5), 2.4).mul(0.75).add(0.25); bright.addAssign(on.mul(step(0.86, age.oneMinus())).mul(exp(d.mul(-0.5)).mul(streak).mul(smoothstep(0.7, 1.35, l).oneMinus()).add(exp(d.mul(d).mul(-1.2)).mul(0.35))))
  }); return { high, bright }
}
// Cracks in ice that run nearly straight over the whole land and cross each other. (p, q): the way across them, in whole numbers, so that the
// picture repeats; n: how many between two of those steps; share of them that are there; w: half the width in metres. L: metres the picture covers.
// Gives how far the next one is, in half widths, and how strong it is there: some of them end somewhere
export const cracks = (u, L, [p, q, n, share, w], o) => {
  const l = Math.hypot(p, q), k = p * 3.7 + q * 1.9 + o, bend = waves(u.mul(3).add(k), float(3)).mul(0.0175).add(waves(u.mul(11).add(k * 1.7), float(11)).mul(0.0029)).add(waves(u.mul(43).add(k), float(43)).mul(0.0003)), s = dot(u, vec2(p, q)).add(bend.mul(l)).mul(n).toVar(), id = mod(floor(s), n), r = h22(vec2(id.mul(1.31).add(k), id.add(o * 0.37)))
  return { x: fract(s).sub(r.x.mul(0.5).add(0.25)).mul(L / l / n / w), on: step(r.y, share).mul(smoothstep(-0.42, -0.22, waves(u.mul(5).add(k * 2.3), float(5)))) }
}
// Broken sheets of ice that have drifted apart: how far it is to the next gap (as a share of a sheet), where one stands on it, and three numbers of it
export const sheets = (u, n, seed) => {
  const q = u.mul(n), i = floor(q), f = fract(q), best = float(9).toVar(), at = vec2(0).toVar(), me = vec2(0).toVar(), edge = float(9).toVar(), spot = c => h22(mod(i.add(c), n).add(seed)).mul(0.84).add(0.08).add(c).sub(f)
  Loop({ start: int(-1), end: int(1), condition: '<=' }, { start: int(-1), end: int(1), condition: '<=' }, ({ i: y, j: x }) => { const c = vec2(float(x), float(y)), e = spot(c).toVar(), d = dot(e, e).toVar(), on = step(d, best).toVar(); at.assign(mix(at, e, on)); me.assign(mix(me, c, on)); best.assign(min(best, d)) })
  Loop({ start: int(-2), end: int(2), condition: '<=' }, { start: int(-2), end: int(2), condition: '<=' }, ({ i: y, j: x }) => { const e = spot(vec2(float(x), float(y)).add(me)).toVar(), d = e.sub(at).toVar(), l = length(d).toVar(); edge.assign(min(edge, mix(float(9), dot(e.add(at).mul(0.5), d.div(l.max(1e-4))), step(0.001, l)))) })
  const who = mod(i.add(me), n); return { edge, at, who: vec3(h22(who.add(seed + 3.7)), h2(who.add(seed + 8.3))) }
}
export class Ground {
  // wide: how many metres the picture covers; rise: how high the sun stands over the land (radians)
  // rim: how far the land rises around the horizon, over the feet of the tower, and how much higher its mountains are. So one sees it
  // from inside as well: from the middle of a floor the windows show no more than 7 degrees up and down
  // rough: how much the small things change the light. turned: by how much the map is turned under the tower. tall: the land is higher than a thousand metres; then its height comes in two parts, r and b, or the numbers of the picture were too coarse
  constructor(journey, painter, { wide = 24000, rise = 0.17, down = 720, seed = 0, rim = [40, 640], turned = 0, tall = false, rough = 1 } = {}) { const c = Math.cos(turned), s = Math.sin(turned); Object.assign(this, { journey, painter, wide, rise, seed, turned, rough, two: tall, to: [WEST[0] * c + WEST[1] * s, WEST[1] * c - WEST[0] * s], rim: [down + rim[0], rim[1]] }); this.down = uniform(down); this.round = uniform(27e7 / down); this.move = uniform(new T.Vector2(0, 0)); this.time = uniform(0) }
  // land(u): vec4(height in metres, how light it is, how far it may be seen from above …, anything) at a place u of the picture (0 to 1)
  async make(land, grit) {
    const { painter, wide: L, rise } = this, N = phone ? 1024 : 4096, M = phone ? 1024 : 2048, tall = painter.target(N, N, { repeat: true }); await painter.paint(tall, () => land(screenUV), 3.2)
    this.lit = painter.target(N, N, { half: false, repeat: true, sharp: phone ? 4 : 12 }); await painter.paint(this.lit, () => this.light(tall, L, rise, 5200), 1.6)
    // the heights once more, smaller: they move the corners of the mesh
    const m = phone ? 512 : this.two ? 2048 : 1024; this.tall = painter.target(m, m, { repeat: true, one: this.two }); await painter.paint(this.tall, () => { const q = texture(tall.texture, screenUV).level(Math.log2(N / m)); return this.two ? vec4(q.r.add(q.b), 0, 0, 1) : q }, 0.1); tall.dispose()
    // what one sees from near: small stones and pits, the same picture laid down again and again in two sizes
    this.near = 1500; const fine = painter.target(M, M, { repeat: true }); await painter.paint(fine, () => grit(screenUV), 3); this.grit = painter.target(M, M, { half: false, repeat: true, sharp: phone ? 4 : 12 }); await painter.paint(this.grit, () => this.light(fine, this.near, rise, 420, true, false), 1.4); fine.dispose(); return this
  }
  // r: how much of the sun falls on it (as a root, so that the dark has enough steps); g: how light the stuff is; b: how much of the sky it sees; a: 0 in the shadow of something, 1 in the sun. all: r holds the shadows as well
  light(tall, L, rise, reach, all = false, two = this.two) {
    const N = tall.width, e = 1 / N, u = screenUV, WEST = this.to, at = (o, l = 0) => { const q = texture(tall.texture, u.add(o)).level(l); return two ? vec4(q.r.add(q.b), q.g, 0, 1) : q }; const c = at(vec2(0)).toVar(), px = L / N, sx = at(vec2(e, 0)).r.sub(at(vec2(-e, 0)).r).div(2 * px), sz = at(vec2(0, e)).r.sub(at(vec2(0, -e)).r).div(2 * px), n = normalize(vec3(sx.negate(), 1, sz.negate())), up = Math.sin(rise), to = vec3(WEST[0] * Math.cos(rise), up, WEST[1] * Math.cos(rise)), dir = vec2(WEST[0], WEST[1])
    const open = float(1).toVar(), steps = phone ? 30 : 46, grow = Math.pow(reach / px / 1.5, 1 / steps); let s = 1.5; for (let i = 0; i < steps; i++) { const d = s * px; open.assign(min(open, c.r.add(d * Math.tan(rise)).sub(at(dir.mul(s * e), Math.max(0, Math.log2(s * (grow - 1)))).r).div(d * 0.016 + px * 0.2).add(0.5))); s *= grow }
    const wide = [3, 5, 7].map(l => at(vec2(0), l).r.sub(c.r).div(px * 2 ** l * 0.4)).reduce((a, b) => a.add(b.clamp(-0.5, 1.2))), free = clamp(open, 0, 1), sun = max(dot(n, to), 0); return vec4(sqrt(all ? sun.mul(free) : sun), c.g, clamp(float(0.86).sub(wide.mul(0.3)), 0.12, 1), free)
  }
  // ---- the mesh: a wide net around the tower, close in the middle. skin(q) gives the colour of a point: see Moon and Mars
  build(skin, name) {
    const R = phone ? 130 : 270, K = phone ? 256 : 768, pos = [], idx = []; for (let i = 0; i <= R; i++) { const r = i ? 30 * (10700 / 30) ** ((i - 1) / (R - 1)) : 0.02; for (let k = 0; k < K; k++) { const a = (k + (i & 1) * 0.5) / K * PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r) } } for (let i = 0; i < R; i++) for (let k = 0; k < K; k++) { const a = i * K + k, a1 = i * K + (k + 1) % K; idx.push(a, a1, a + K, a1, a1 + K, a + K) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const m = new T.NodeMaterial(), p = positionGeometry, r = length(p.xz), size = this.tall.width, step_ = max(r.mul(2 * PI / K), r.mul(Math.log(10700 / 30) / R)), map = p.xz.add(this.move).div(this.wide).toVar()
    const crest = q => { const l = length(q), a = atan(q.y, q.x), s = f => sin(a.mul(f[0]).add(f[1] + this.seed).add(l.mul(f[3] ?? 0))).mul(f[2]), jag = s([3, 1.1, 0.2]).add(s([5, 2.7, 0.2])).add(s([11, 0.4, 0.17, 0.0004])).add(s([23, 5.1, 0.1, 0.001])).add(s([47, 3.3, 0.05, -0.002])).add(0.5).clamp(0, 1.2); return smoothstep(2300, 9900, l).mul(this.rim[0]).add(smoothstep(5200, 9900, l).mul(jag).mul(this.rim[1])) }
    this.crest = crest; const up = crest(p.xz).toVar(), e = 60, slant = varying(vec2(crest(p.xz.add(vec2(e, 0))).sub(up).div(e), crest(p.xz.add(vec2(0, e))).sub(up).div(e)))
    const y = texture(this.tall.texture, map).level(step_.div(this.wide / size).max(1).log2()).r; m.side = T.DoubleSide; m.positionNode = vec3(p.x, y.sub(this.down).sub(r.mul(r).div(this.round.mul(2))).add(up), p.z)
    m.fragmentNode = this.surface(skin, varying(p.xz), varying(y), slant); const mesh = this.mesh = new T.Mesh(g, m); mesh.name = name; mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.layers.enable(6); mesh.layers.enable(LOOK); return mesh
  }
  // what one sees at a place: at is the way from the tower on the map, high the height of the land there
  surface(skin, at, high, slant) {
    const WEST = this.to; return Fn(() => {
      const P = positionWorld, d = P.sub(cameraPosition), far = length(d).toVar(), D = d.div(far).toVar(), x = at.add(this.move).toVar(), big = texture(this.lit.texture, x.div(this.wide)).toVar(), a = texture(this.grit.texture, x.div(this.near)).toVar(), b = texture(this.grit.texture, x.div(this.near * 0.173).add(0.31)).toVar(), flat = Math.sin(this.rise)
      // near and small things on the large ones: what they change of the light on flat land. Plains have few of them. The edge of a
      // long shadow is drawn sharp again when one is close, and it follows the small things it falls on
      const even = smoothstep(0.38, 0.52, big.g).oneMinus(), change = q => q.r.mul(q.r).sub(flat).mul(this.rough), da = change(a), db = change(b), w = max(length(dFdx(x)), length(dFdy(x))).div(this.wide / this.lit.width).mul(1.05).clamp(0.09, 0.5), open = smoothstep(float(0.5).sub(w), float(0.5).add(w), big.a.add(da.add(db).mul(1.1).clamp(-0.4, 0.4).mul(float(0.5).sub(w)).mul(1.6)))
      const s0 = big.r.mul(big.r).sub(slant ? dot(slant, vec2(WEST[0], WEST[1])).mul(Math.cos(this.rise)) : 0).toVar(), s1 = s0.add(da.mul(mix(float(0.95), float(0.4), even)).add(db.mul(mix(float(0.75), float(0.5), even))).mul(smoothstep(0, flat * 0.7, s0))).toVar(), s = s1.add(sqrt(s1.mul(s1).add(0.0009))).mul(0.5).sub(0.004).max(0).mul(open), sky = big.b.mul(a.b.mul(0.5).add(0.5))
      // the land is a ball: to the west the sun is higher, to the east it sets
      const west = slant ? dot(at, vec2(WEST[0], WEST[1])).div(this.round) : float(0), sunny = s.mul(clamp(west.div(this.rise).add(1), 0, 2.2)).toVar(); return skin({ P, D, far, x, big, a, b, sunny, sky, high, west, at, open, even })
    })()
  }
  dispose() { for (const t of [this.lit, this.tall, this.grit]) t?.dispose(); this.mesh?.geometry.dispose(); this.mesh?.material.dispose() }
}
export { ending }
