// SPDX-License-Identifier: Apache-2.0
// Another world in the sky of a moon nobody has been to: a giant with belts of cloud and round storms, alone or with rings.
import * as T from 'three/webgpu'
import { atan, clamp, dot, exp, float, length, log2, max, mix, normalize, pow, screenUV, smoothstep, sqrt, step, texture, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { S, footprint, sun, v3 } from './heavens.js'
import { belts, lines } from './rings.js'
const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), INNER = 1.32, OUTER = 2.3
// the colours of its belts: dark, light, and at the poles
const HUES = [[[0.2, 0.42, 0.78], [0.5, 0.78, 0.95], [0.82, 0.92, 0.98]], [[0.62, 0.22, 0.2], [0.95, 0.62, 0.45], [0.98, 0.84, 0.68]], [[0.4, 0.3, 0.68], [0.78, 0.66, 0.94], [0.95, 0.8, 0.86]], [[0.16, 0.5, 0.45], [0.55, 0.86, 0.7], [0.92, 0.95, 0.74]], [[0.72, 0.42, 0.14], [0.98, 0.82, 0.5], [0.7, 0.75, 0.82]]]
export class Globe {
  // wide: half of how wide it stands in the sky, in radians
  constructor(rnd, { wide = 0.16, rings = false, hue = null } = {}) {
    Object.assign(this, { rnd, wide, ringed: rings, seed: Math.floor(rnd() * 60), hue: hue ?? rnd.of(HUES) }); this.spin = uniform(rnd() * 6)
    const lean = rnd.in(0.16, 0.5) * (rnd() < 0.5 ? -1 : 1), n = this.n = V(Math.sin(lean), Math.cos(lean), rings ? rnd.in(0.2, 0.34) : rnd.in(-0.2, 0.3)).normalize(); this.a = V(1, 0, 0).addScaledVector(n, -n.x).normalize(); this.b = V().crossVectors(n, this.a)
  }
  async make(painter) {
    this.belts = await belts(painter, phone ? 1024 : this.wide > 0.3 ? 4096 : 2048, this.seed, this.rnd); if (!this.ringed) return
    this.rings = painter.target(phone ? 512 : 2048, 2, {}); await painter.paint(this.rings, () => { const r = screenUV.x, slow = lines(r.mul(17).add(this.seed), 4), fine = lines(r.mul(120).add(this.seed), 4, 0.7), gap = smoothstep(0.03, 0.045, r.sub(0.62).abs()).mul(smoothstep(0.012, 0.02, r.sub(0.31).abs())); return vec4(smoothstep(0, 0.04, r).mul(smoothstep(0.96, 1, r).oneMinus()).mul(gap).mul(slow.mul(1.9).sub(0.45).clamp(0.04, 1)), fine.mul(0.7).add(slow.mul(0.5)), 0, 1) }, 0.2)
  }
  // what one sees in the direction D when it stands in the direction E, in front of the sky c
  draw(D, E, c) {
    const d = 1 / Math.sin(this.wide), n = v3(this.n), a = v3(this.a), b = v3(this.b), [dark, light, pole] = this.hue.map(h => vec3(...h)), mu = dot(D, E), b2 = mu.mul(mu).oneMinus().mul(d * d), r = sqrt(max(b2, 0)).toVar(), px = footprint(D).mul(d).max(1e-5).toVar(), front = step(0, mu), on = smoothstep(float(1).add(px), float(1).sub(px), r).mul(front).toVar()
    const t = mu.mul(d).sub(sqrt(max(b2.oneMinus(), 0))), N = normalize(D.mul(t).sub(E.mul(d))).toVar(), day = dot(N, sun).toVar(), face = clamp(dot(N, D).negate(), 0, 1), W = this.belts.width, y = clamp(dot(N, n), -1, 1), m = texture(this.belts.texture, vec2(atan(dot(N, b), dot(N, a)).div(PI * 2).add(this.spin), y.asin().div(PI).add(0.5))).level(max(log2(px.mul(W / PI / 2)), 0)).toVar()
    const prof = q => texture(this.rings.texture, vec2(q.sub(INNER).div(OUTER - INNER).clamp(0.001, 0.999), 0.5)).level(max(log2(px.mul(this.rings.width / (OUTER - INNER))), 0)), inside = q => step(INNER, q).mul(step(q, OUTER))
    // the ball
    let shade = float(1); if (this.ringed) { const k = this.n.dot(S), up = dot(N, n), rr = length(N.sub(sun.mul(up.div(k)))); shade = prof(rr).r.mul(inside(rr)).mul(step(0, up.mul(-k))).mul(0.86).oneMinus() }
    const hue = mix(mix(dark, light, smoothstep(0.24, 0.62, m.r)), pole, smoothstep(0.42, 0.8, y.abs()).mul(0.62)).mul(m.r.mul(0.5).add(0.72)).mul(m.g.sub(0.5).mul(0.34).add(1)).add(m.b.sub(0.4).mul(vec3(0.34, 0.3, 0.24))), warm = mix(vec3(1.0, 0.42, 0.2), vec3(1), smoothstep(-0.02, 0.26, day)), rim = light.mul(vec3(0.85, 0.97, 1.2))
    const ball = hue.mul(warm).mul(pow(max(day.add(0.05), 0).div(1.05), 0.82)).mul(pow(face.max(1e-3), 0.22)).mul(shade).mul(2.7).add(hue.mul(0.006).mul(smoothstep(-0.2, 0.25, day).oneMinus())).add(rim.mul(pow(face.oneMinus(), 5)).mul(smoothstep(-0.1, 0.4, day)).mul(0.5)), off = r.sub(1).max(0), air = rim.mul(exp(off.mul(-60))).mul(smoothstep(-0.12, 0.35, dot(normalize(D.sub(E.mul(mu)).add(1e-6)), sun))).mul(0.5).mul(front)
    c.assign(mix(c.add(air), ball, on)); if (!this.ringed) return
    // the rings: in front of the ball and behind it, with its shadow across them
    const O = E.mul(-d), dn = dot(D, n), far = dot(O, n).negate().div(mix(dn, float(1e-5), step(dn.abs(), 1e-5))).toVar(), R = O.add(D.mul(far)).toVar(), l = length(R).toVar(), p = prof(l), down = dot(R, sun), hide = smoothstep(0.97, 1.02, length(R.sub(sun.mul(down)))).oneMinus().mul(step(down, 0)), seen = on.mul(step(t, far)).oneMinus().mul(inside(l)).mul(step(0, far))
    c.assign(mix(c, light.mul(0.55).add(vec3(0.5, 0.44, 0.38)).mul(p.g).mul(2.3).mul(hide.mul(0.985).oneMinus()), p.r.mul(seen).mul(0.94)))
  }
  update(dt) { this.spin.value += dt * 0.0009 }
  dispose() { this.belts?.dispose(); this.rings?.dispose() }
}
