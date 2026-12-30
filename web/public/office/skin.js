// The low sun on what one sees from near: its two shadow pictures cut to the size of one floor, and everything that moves
// (robots, their things) with its own share of it, so that a body keeps its form where the evening shines right on it.
import * as T from 'three/webgpu'
import { Fn, abs, cameraPosition, dot, float, length, max, mix, normalGeometry, normalLocal, normalize, positionGeometry, positionWorld, property, smoothstep, sqrt, step, texture, transformNormal, varying, vec2, vec3, vec4 } from 'three/tsl'
import { own, uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { FH } from './plan.js'
// Set by each surface before it asks for the shadow: from where it looks (metres off its own place), for the picture of what
// stands (offStill) and of what moves (offNear); soft: 1 for a wide, even filter that melts the thin bars of the windows.
export const offStill = property('vec3', 'offStill'), offNear = property('vec3', 'offNear'), soft = property('float', 'shadeSoft')
// A floor in light that comes in at 7 degrees is wide and flat: 32 x 8 metres as the sun sees it.
export function lowSun(light) {
  const near = light.near.shadow; near.mapSize.set(phone ? 2048 : 4096, phone ? 512 : 1024); Object.assign(near.camera, { left: -16.2, right: 16.2, top: 4.05, bottom: -4.05 })
  const row = n => Array.from({ length: n }, (_, i) => i - (n - 1) / 2), sharp = row(4).flatMap(y => row(4).map(x => [x, y])), wide = row(16).map(x => [x, 0])
  for (const [lamp, off, a, b] of [[light.still, offStill, [1.5, 1.2], [1.15, 1]], [light.near, offNear, [1.9, 0.8], [1.9, 0.8]]]) {
    const { shadow } = lamp, M = uniform(shadow.matrix), { x, y } = shadow.mapSize; shadow.bias = shadow.normalBias = 0
    shadow.filterNode = Fn(({ depthTexture, shadowCoord }) => { const q = M.mul(vec4(off, 0)).xyz, c = shadowCoord.xyz.add(vec3(q.x, q.y.negate(), q.z)).toVar(); return sharp.map((s, i) => texture(depthTexture, c.xy.add(vec2(mix(float(s[0] * a[0]), float(wide[i][0] * b[0]), soft).div(x), mix(float(s[1] * a[1]), float(wide[i][1] * b[1]), soft).div(y)))).compare(c.z)).reduce((p, r) => p.add(r)).div(16) })
  }
}
// the picture of what moves goes with you, from floor to floor
export function follow(light, y) { const at = Math.round(y * 50) / 50 + 1.6; if (light.nearAt === at) return; light.nearAt = at; light.centreOn(light.near, 0, at, 0) }
// share: how much of the sun a body takes. A camera would do the same with a filter: the floor gets it at 7 degrees, a back in full.
export function movers(light) {
  const share = light.share = uniform(0.25), first = light.mover, pack = own(0).onObjectUpdate(({ object }, self) => { self.value = object.pack ? 1 : 0 }), bent = own(0).onObjectUpdate(({ object }, self) => { self.value = object.geometry.userData.bent ? 1 : 0 })
  // how far rounder() has turned this corner (its sine), worked out from where the corner is: the shine along an edge must not
  // know about it, or a wide pale border runs around the whole body
  const far = positionGeometry.sub(BENT.mid).div(BENT.half), out = normalize(far), t = dot(normalGeometry, out).mul(BENT.k), m = t.add(sqrt(t.mul(t).add(1 - 2 * BENT.k).max(0))), was = normalize(normalGeometry.mul(m).sub(out.mul(BENT.k))), c = dot(was, normalGeometry).clamp(0, 1), turned = varying(sqrt(c.mul(c).oneMinus().max(0)).mul(bent).mul(step(max(abs(far.x), max(abs(far.y), abs(far.z))), 1.002)))
  light.sunOnMover = () => { const N = normalize(varying(normalize(transformNormal(normalLocal)))), L = light.to; soft.assign(1); offNear.assign(N.mul(dot(N, L).clamp(0, 1).oneMinus().pow(2).mul(0.06).add(0.028)).add(L.mul(0.03))); offStill.assign(N.mul(0.02).add(L.mul(0.06))); const seen = float(light.stillShade).mul(float(light.nearShade)).mul(share); return light.outer ? mix(seen, light.outer.sun(positionWorld).mul(0.42), light.outer.on(positionWorld)) : seen }
  light.mover = (material, make) => first.call(light, material, q => {
    const o = make(q), at = varying(positionGeometry), n = varying(normalLocal)
    // real paint swallows some of every colour and gives back some of every colour
    o.albedo = o.albedo.mul(0.8).add(0.032); if (o.coat) { o.coatRough = float(0.2); o.coatNormal = normalize(q.N.add(normalize(cameraPosition.sub(q.P)).mul(turned))) }
    // the dark behind the rockets on the back, for whoever wears them
    const p = abs(vec2(at.x, at.y.sub(0.7))).sub(vec2(0.16, 0.2)), d = length(max(p, 0)), p2 = abs(vec2(at.x, at.y.sub(1.29))).sub(vec2(0.27, 0.125)), d2 = length(max(p2, 0)), dark = max(smoothstep(0.0, 0.13, d).oneMinus(), smoothstep(0.0, 0.09, d2).oneMinus().mul(0.8)).pow(1.6).mul(step(at.z, -0.2)).mul(pack).mul(0.66)
    o.shade = (o.shade ?? vec3(1)).mul(dark.oneMinus()); o.sunShade = float(o.sunShade ?? 1).mul(dark.mul(0.75).oneMinus())
    return o
  })
}
// Big flat faces of a body are never quite flat: turn their corners a little to the outside, so light runs over them.
const BENT = { k: 0.42, mid: uniform(new T.Vector3()), half: uniform(new T.Vector3(1, 1, 1)) }
export function rounder(model, k = BENT.k) {
  const { position: P, normal: N, skinIndex: J, skinWeight: W } = model.g.attributes, body = model.bones.findIndex(b => b.name === 'body'), lo = [9, 9, 9], hi = [-9, -9, -9], on = []
  for (let i = 0; i < P.count; i++) { let w = 0; for (let j = 0; j < 4; j++) if (J.getComponent(i, j) === body) w += W.getComponent(i, j); if (w < 0.9) continue; on.push(i); for (let a = 0; a < 3; a++) { const v = P.getComponent(i, a); lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v) } }
  const mid = lo.map((v, a) => (v + hi[a]) / 2), half = lo.map((v, a) => (hi[a] - v) / 2); for (const i of on) { const t = [0, 1, 2].map(a => (P.getComponent(i, a) - mid[a]) / half[a]), l = Math.hypot(...t) || 1, n = [0, 1, 2].map(a => N.getComponent(i, a) * (1 - k) + t[a] / l * k), m = Math.hypot(...n) || 1; n.forEach((v, a) => N.setComponent(i, a, v / m)) } N.needsUpdate = true
  BENT.mid.value.set(...mid); BENT.half.value.set(...half); model.g.userData.bent = true
}
