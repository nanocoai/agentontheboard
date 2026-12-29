// SPDX-License-Identifier: Apache-2.0
// The grass. A pitch that curves up in front of you: mown in stripes, painted lines, light from the sun, from the floodlights and
// from the boards at its edge, one clear shadow under everybody, a wet shine at a low angle. It stays green in every light. On it one
// sees where the own robot is (a ring of light with an arrow), where a high ball will come down, and the light that flies with a ball.
import * as T from 'three/webgpu'
import { Fn, If, Loop, abs, attribute, atan, cameraPosition, clamp, cos, dot, exp, float, floor, fract, fwidth, int, length, max, min, mix, mod, normalize, positionWorld, pow, reflect as bounce, sin, smoothstep, sqrt, step, texture, varying, vec2, vec3 } from 'three/tsl'
import { uniform, uniformArray } from '../engine/uniform.js'
import { phone, picture } from '../engine/load.js'
import { GRID, HALF, RIBS, RING, TIP } from './build.js'
import { cells } from './easel.js'
import { ICE } from '../play/soccer.js'
import { ringAt } from './world.js'
const TAU = Math.PI * 2, ORBS = phone ? 4 : 8, BODIES = 14, SCARS = 8
export const STICKS = phone ? 5 : 9, SHOES = phone ? [2, 3] : [7, 8] // so many rounded sticks make the shadow of a body; these end in its shoes
export const DEEP = [[0.021, 0.073, 0.023], [0.03, 0.087, 0.027]], WARM = [0.53, 0.71, 0.99] // the paint of the blades, two kinds of it; the sun on the grass is whiter and weaker than on everything else
export const lum = c => dot(c, vec3(0.2126, 0.7152, 0.0722))
export const ROUND = TAU * RING, BANDS = 20, LINE = 0.055
// How far a place is from the nearest painted line, in metres. x: metres along the ring, w: across.
export const lineAt = (x, w) => {
  const goal = abs(mod(x.add(ROUND / 4), ROUND / 2).sub(ROUND / 4)), mid = float(ROUND / 4).sub(goal), side = abs(w), box = (g, s) => abs(max(goal.sub(g), side.sub(s))), field = side.sub(10.25), out = (d, q) => max(d, q)
  const spot = length(vec2(goal.sub(6.4), w)), d = min(abs(field), min(out(min(goal, max(mid, float(4.4).sub(length(vec2(mid, w))))), field), min(box(3.3, 5.1), min(box(8.6, 7.6), min(out(abs(spot.sub(4.3)), float(8.6).sub(goal)), spot.sub(0.07))))))
  return d
}
export class Pitch {
  constructor(stage, world) {
    this.stage = stage; this.world = world; const list = n => uniformArray(Array.from({ length: n }, () => new T.Vector4(0, 0, 0, 0)), 'vec4'); this.bodies = list(BODIES); this.sticks = list(BODIES * STICKS * 2); this.many = 0; this.cold = uniform(new T.Vector4(0, 0, 0, 0))
    this.mark = uniform(new T.Vector4(0, 0, 0, 0)); this.way = uniform(new T.Vector2(1, 0)); this.dye = uniform(new T.Vector3(1.4, 0.7, 0.2)) // the own robot: metres along, across, height over the grass, how clear
    this.fall = uniform(new T.Vector4(0, 0, 0, 0))                          // where a high ball comes down: along, across, seconds, how clear
    this.scars = list(SCARS * 2); this.scar = 0; this.ages = Array(SCARS).fill(99) // from and to on the grass; how wide, how hot, how strong, burnt or torn
    this.orbs = list(ORBS); this.orbHue = list(ORBS); this.lights0 = 0      // what flies and shines: place and strength, colour
  }
  async load() { [this.photo, this.bump] = await Promise.all([picture('skin/grass.webp', { srgb: true, repeat: true }), picture('skin/grass-bump.webp', { repeat: true })]) }
  // ---- the traced light of the grass: five pictures on top of each other (along the ring, across), one for every kind of light
  lights() {
    const { world } = this, S = world.made.sets.pitch, [n, m] = GRID(phone ? 0.5 : 1), set = world.info?.sets.find(s => s.name === 'pitch'), from = set ? new Uint8Array(world.raw, set.from) : null, w = n + 1, h = m + 1, K = 5, data = new Uint8Array(w * h * K * 4)
    if (S.pos.length / 3 !== w * h) throw Error('the grid of the grass does not fit'); for (let k = 0; k < K; k++) for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { const a = ((i * h + j) * K + k) * 4, o = ((k * h + j) * w + i) * 4; for (let c = 0; c < 4; c++) data[o + c] = from ? from[a + c] : 120 }
    const t = this.glow = new T.DataArrayTexture(data, w, h, K); Object.assign(t, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1, needsUpdate: true }); this.size = [w, h, n, m]
  }
  // light on the grass at (metres along, across): from the floodlights, and all the rest
  lit(x, w, P) {
    const { world } = this, W = world.w, [X, H, n, m] = this.size, v = w.div(HALF + 0.03).mul(0.5).add(0.5).mul(m).add(0.5).div(H), at = turn => vec2(fract(turn).mul(n).add(0.5).div(X), v), pick = (k, u) => { const c = texture(this.glow, u).depth(k).level(0).rgb; return c.mul(c).mul(world.tops[k]) }, u = at(x.div(ROUND))
    const even = (c, k) => mix(c, vec3(lum(c)), k); return { flood: even(pick(2, u), 0.35).mul(W.floods).mul(world.lampShare(P)), rest: even(pick(0, u).mul(W.sky).add(pick(1, at(x.div(ROUND).sub(world.shift))).mul(W.sun)).add(pick(3, u).mul(W.warm)).add(pick(4, u).mul(world.hush)), 0.6) }
  }
  // which way the blades were bent when it was mown: 1 and -1 in turn
  mown(x, soft) { const s = sin(x.div(ROUND).mul(TAU * BANDS / 2)); return s.div(soft).clamp(-1, 1) }
  // One clear shadow under everybody, away from the key light: crisp at the feet, softer the higher the thing is that throws it.
  // soft: how much of the light from all around a body takes away. shoe: right under a sole and round it no light comes at all, from nowhere:
  // this is what ties somebody to the ground.
  shadows(P, q, wide = float(0.004)) {
    const rd = this.world.keyWay(q), hard = float(1).toVar(), soft = float(1).toVar(), shoe = float(1).toVar()
    Loop(BODIES, ({ i }) => {
      const c = this.bodies.element(i).toVar(), oc = c.xyz.sub(P).toVar(), d2 = dot(oc, oc).toVar(), first = i.mul(STICKS * 2).toVar()
      If(c.w.greaterThan(0).and(d2.lessThan(400)), () => {
        If(d2.lessThan(c.w.mul(c.w).mul(2.2)), () => { for (const k of SHOES) { const f = this.sticks.element(first.add(k * 2 + 1)).toVar(), v = f.xyz.sub(P), h = dot(v, q.up), r2 = dot(v, v).sub(h.mul(h)).max(0); shoe.mulAssign(exp(r2.div(-0.034)).mul(0.6).add(exp(r2.div(-0.17)).mul(0.32)).mul(smoothstep(0.42, 0.06, h)).mul(f.w).oneMinus()) } })
        soft.mulAssign(dot(oc, q.up).max(0).mul(c.w.mul(c.w)).div(d2.mul(sqrt(d2)).add(0.02)).mul(0.55).min(0.55).oneMinus())
        const t = dot(oc, rd).toVar(), reach = c.w.add(t.max(0).mul(0.05)).add(0.05)
        If(t.greaterThan(c.w.negate()).and(d2.sub(t.mul(t)).lessThan(reach.mul(reach))), () => { Loop({ start: int(0), end: int(STICKS), type: 'int', condition: '<', name: 'j' }, ({ j }) => {
          const lo = this.sticks.element(first.add(j.mul(2))).toVar(), hi = this.sticks.element(first.add(j.mul(2)).add(1)).toVar()
          If(lo.w.greaterThan(0), () => { const ba = hi.xyz.sub(lo.xyz), oa = P.sub(lo.xyz), baba = dot(ba, ba).max(1e-5), oaba = dot(oa, ba), oad = dot(oa, rd), dba = dot(rd, ba), det = baba.sub(dba.mul(dba)).max(1e-5), t1 = dba.mul(oaba).sub(oad.mul(baba)).div(det).max(0.01), y = oaba.add(t1.mul(dba)).div(baba).clamp(), tt = dot(ba.mul(y).sub(oa), rd).max(0.01), d = length(oa.add(rd.mul(tt)).sub(ba.mul(y))).sub(lo.w), r = clamp(d.div(tt.mul(0.026).add(wide)).add(0.5), 0, 1); hard.assign(min(hard, r.mul(r).mul(float(3).sub(r.mul(2))))) })
        }) })
      })
    })
    return { hard, soft, shoe }
  }
  // how strongly a board of light at this distance shines on flat ground
  edge(d) { const x = max(d, 0.02), low = x.div(sqrt(x.mul(x).add(0.0012))), high = x.div(sqrt(x.mul(x).add(0.585))); return low.sub(high).mul(0.42) }
  // the floodlights in wet blades: under each of the nearest a soft lane of light that runs towards the eye
  wet(P, q, N, V) {
    const { world } = this, sum = float(0).toVar(), r = RING - TIP[1] + 0.34
    for (const s of [1, -1]) { const a0 = (s > 0 ? 0.5 : 1.5) / RIBS, x = q.turn.sub(a0).mul(RIBS / 2), base = floor(x.add(0.5)); for (const k of [-1, 0, 1]) { const near = smoothstep(1.5, 0.75, abs(x.sub(base).sub(k))), a = base.add(k).mul(2 / RIBS).add(a0).mul(TAU), way = vec2(sin(a), cos(a).negate()), L = vec3(way.mul(r), s * (TIP[0] - 0.1)).sub(P), d2 = dot(L, L), H = normalize(L.div(sqrt(d2)).add(V)), on = mix(1, world.lampDay, smoothstep(world.dusk[0], world.dusk[1], dot(way, world.gold))); sum.addAssign(pow(dot(N, H).clamp(), 46).mul(on).mul(near).div(d2.add(60))) } }
    return sum.mul(300)
  }
  // the ring of light under the own robot, open in front, with an arrow the way it runs. aw: how soft its edge is
  marked(x, w, aw) {
    const M = this.mark, g = vec2(mod(x.sub(M.x).add(ROUND / 2), ROUND).sub(ROUND / 2), w.sub(M.y)), l = length(g), f = vec2(dot(g, this.way), g.x.mul(this.way.y).sub(g.y.mul(this.way.x))), R1 = M.z.mul(0.07).add(0.6), open = smoothstep(0.5, 0.62, abs(atan(f.y, f.x.add(1e-5)))), ring = smoothstep(aw.add(0.034), float(0.034).sub(aw), abs(l.sub(R1))).mul(open), base = R1.sub(0.02), tip = min(f.x.sub(base).add(abs(f.y).mul(0.5)).sub(0.1), base.add(0.42).sub(f.x).mul(0.62).sub(abs(f.y))), arrow = smoothstep(aw.negate(), aw, tip)
    return this.dye.mul(ring.add(arrow).min(1)).mul(M.w).mul(step(l, 2.4))
  }
  ground() {
    const { light } = this.stage, m = new T.NodeMaterial(), at = varying(attribute('uv', 'vec2')); m.shadowSide = T.DoubleSide
    m.fragmentNode = Fn(() => {
      const P = positionWorld, q = ringAt(P), N0 = q.up, V = normalize(cameraPosition.sub(P)), x = at.x, w = at.y, wide = fwidth(at).length(), nv = dot(V, N0).clamp(0.02, 1)
      const t1 = texture(this.photo, at.div(1.7)).rgb, t2 = texture(this.photo, vec2(at.y, at.x.negate()).div(7.3)).rgb, bump = texture(this.bump, at.div(1.7)).rg.mul(2).sub(1), slow = texture(this.photo, at.div(31)).level(4.5).rgb, broad2 = texture(this.photo, vec2(at.y, at.x).div(17)).level(3).rgb
      const mean = vec3(0.1, 0.19, 0.022), pattern = mix(t1.div(mean), vec3(1), 0.12).mul(mix(t2.div(mean), vec3(1), 0.5)), broad = slow.g.div(mean.g), patch = broad2.g.div(mean.g)
      const bent = this.mown(x, wide.mul(0.7).add(0.02).add(t2.g.div(mean.g).mul(0.012))), lean = q.along.mul(bent), go = dot(V, q.along), sheen = go.mul(bent).mul(-0.27).add(bent.mul(0.03)).add(1)
      const green = mix(vec3(...DEEP[0]), vec3(...DEEP[1]), patch.sub(0.7).mul(0.9).clamp()).mul(pattern).mul(mix(0.84, 1.16, broad.mul(0.5).clamp())).mul(sheen).toVar()
      // in front of the goals it is worn: thinner, a little brown
      const goal = abs(mod(x.add(ROUND / 4), ROUND / 2).sub(ROUND / 4)), worn = smoothstep(1, 0.2, length(vec2(goal.div(3.4), w.div(3.3)))).mul(smoothstep(0.75, 1.25, patch.add(t2.g.div(mean.g).mul(0.35)))).mul(0.36); green.assign(mix(green, vec3(0.075, 0.08, 0.036).mul(pattern.g.mul(0.6).add(0.4)), worn))
      const rag = t1.g.div(mean.g).sub(1).mul(0.018), d = lineAt(x.add(rag), w.add(rag)), white = smoothstep(wide.mul(0.8).add(0.012), wide.mul(-0.8).sub(0.004), d.sub(LINE)).mul(t1.g.div(mean.g).mul(0.35).add(0.62).min(1))
      const paint = mix(green, vec3(0.74, 0.76, 0.7), white).toVar(), embers = vec3(0).toVar(), lost = v => mod(v.add(ROUND / 2), ROUND).sub(ROUND / 2)
      Loop(SCARS, ({ i }) => { const p = this.scars.element(i.mul(2)), h = this.scars.element(i.mul(2).add(1)); If(h.z.greaterThan(0.004), () => {
        const g = vec2(lost(x.sub(p.x)), w.sub(p.y)), e = vec2(lost(p.z.sub(p.x)), p.w.sub(p.y)), k = dot(g, e).div(dot(e, e).max(1e-4)).clamp(), torn = t2.g.div(mean.g), d = length(g.sub(e.mul(k))).div(h.x).add(torn.sub(1).mul(0.55)).add(t1.g.div(mean.g).sub(1).mul(0.3)), in0 = smoothstep(1, 0.55, d).mul(h.z), burnt = step(0.5, h.w)
        paint.assign(mix(paint, mix(vec3(0.105, 0.075, 0.035), vec3(0.012, 0.01, 0.009), burnt).mul(pattern.g.mul(0.7).add(0.45)), in0.mul(mix(0.72, 0.94, burnt)))); embers.addAssign(vec3(2.4, 0.5, 0.06).mul(burnt).mul(h.y).mul(smoothstep(0.52, 0.36, abs(d.sub(0.62)).mul(1.1).add(pattern.r.mul(0.24)))).mul(h.z)) }) })
      // ice: it creeps out from a goal over the grass, with cracks and a white edge. cold: how far (0 to 1), -, which goal
      const edge = this.cold.x.mul(ICE + 1.4).sub(P.x.abs()).add(broad.sub(1).mul(1.5)).add(t2.g.div(mean.g).sub(1).mul(0.5)), ice = smoothstep(0, 0.35, edge).mul(step(P.y.mul(this.cold.z), 0)).mul(step(0.001, this.cold.x)).toVar()
      If(ice.greaterThan(0.001), () => { const c1 = cells(at.div(23), float(9)), crack = smoothstep(0.045, 0.005, c1.y.sub(c1.x)), rim = smoothstep(1.7, 0, edge), snow = max(max(crack.mul(0.75), rim.mul(0.8)), t1.g.div(mean.g).sub(0.75).clamp().mul(0.5)); paint.assign(mix(paint, mix(mix(paint, vec3(0.07, 0.3, 0.5), 0.86), vec3(0.42, 0.7, 0.9), snow), ice)) })
      const N = normalize(N0.add(q.along.mul(bump.x.mul(0.6))).add(vec3(0, 0, 1).mul(bump.y.mul(0.6))).add(lean.mul(0.12)))
      const got = this.lit(x, w, P), dim = this.shadows(P, q, wide.mul(0.7)), near = light.blobbed ? light.blobShade(P, N0).toVar() : float(1), relief = dot(N, normalize(N0.add(V.mul(0.35)))).clamp().mul(0.75).add(0.28)
      const sun = float(light.stillShade).mul(float(light.nearShade)).mul(near.mul(0.62).add(0.38)), A = light.sun.mul(vec3(...WARM)).mul(sun), L = light.to, K = this.world.keyWay(q), key = mix(this.world.key, vec3(lum(this.world.key)), 0.7).mul(this.world.lampShare(P)).mul(this.world.pool(q, P)).mul(dim.hard).mul(0.7), nl = dot(N, L).clamp().mul(0.6).add(dot(N0, L).clamp().mul(0.4)), through = pow(dot(V, L).negate().clamp(), 3).mul(white.oneMinus())
      // what flies and shines
      const orbs = vec3(0).toVar(); Loop(ORBS, ({ i }) => { const o = this.orbs.element(i); If(o.w.greaterThan(0), () => { const v = o.xyz.sub(P), r2 = dot(v, v).add(0.05); orbs.addAssign(this.orbHue.element(i).xyz.mul(o.w).mul(dot(N, v).max(0)).div(r2.mul(sqrt(r2)))) }) })
      const boards = this.stage.side.glow(q.turn, 1, float(HALF).sub(w)).mul(this.edge(float(HALF).sub(w))).add(this.stage.side.glow(q.turn, -1, float(HALF).add(w)).mul(this.edge(float(HALF).add(w)))), E = got.rest.mul(0.85).add(got.flood.mul(0.42)).mul(dim.soft).add(mix(boards, vec3(lum(boards)), 0.75)).mul(near).mul(relief).add(orbs), c = paint.mul(E.add(key.mul(dot(N, K).clamp()).mul(near.mul(0.5).add(0.5))).add(A.mul(nl))).mul(dim.shoe).toVar(); c.addAssign(vec3(0.03, 0.1, 0.018).mul(A).mul(through).mul(0.6))
      const low = nv.oneMinus(), H = normalize(L.add(V)); c.addAssign(A.mul(pow(dot(N, H).clamp(), 24)).mul(0.05).mul(low.mul(low))); c.addAssign(A.mul(nl).mul(vec3(0.7, 1, 0.75)).mul(white.oneMinus()).mul(pattern.g.mul(0.5).add(0.35)).mul(low.mul(low).mul(0.022).add(0.003)))
      const wet = this.wet(P, q, normalize(mix(N0, N, 0.55)), V).mul(pow(low, 3).mul(0.95).add(0.05)).mul(dim.hard).mul(pattern.g.mul(0.6).add(0.3)); c.addAssign(vec3(0.86, 0.95, 1).mul(wet).mul(ice.mul(1.6).add(0.55)))
      c.addAssign(light.seen(P, bounce(V.negate(), N0), float(0.62)).mul(pow(low, 4).mul(0.12).add(ice.mul(low.mul(low).mul(0.5).add(0.06))))); c.addAssign(A.mul(pow(dot(normalize(mix(N, N0, 0.8)), H).clamp(), 160)).mul(ice).mul(0.9))
      // the ring of light under the own robot, open in front, with an arrow the way it runs
      const M = this.mark, blade = pattern.g.mul(0.55).add(0.35), aw = wide.mul(0.7).add(0.006); If(M.w.greaterThan(0.01), () => { c.addAssign(this.marked(x, w, aw).mul(blade)) })
      // the place where a high ball comes down: four short strokes that close in on it
      const F = this.fall; If(F.w.greaterThan(0.01), () => { const g = vec2(lost(x.sub(F.x)), w.sub(F.y)), l = length(g); If(l.lessThan(3), () => { const R1 = F.z.mul(0.9).add(0.2), a = abs(abs(g.x).sub(abs(g.y))), cross = min(abs(g.x), abs(g.y)), stroke = smoothstep(aw.add(0.035), float(0.035).sub(aw), cross).mul(smoothstep(R1.sub(aw), R1.add(aw), l)).mul(smoothstep(R1.add(0.34).add(aw), R1.add(0.34).sub(aw), l)), dotIn = smoothstep(aw.add(0.075), float(0.075).sub(aw), l); c.addAssign(vec3(1.5, 1.35, 1.0).mul(stroke.add(dotIn)).mul(blade).mul(F.w)) }) })
      return light.finish(c.add(embers))
    })()
    const { sets } = this.world.made; return this.world.pieces(sets.pitch, 'pitch', m, { sides: false })
  }
  // a mark that stays for a while: from and to in metres along and across, how wide; burnt: a meteor, else torn by a slide
  hurt(x0, w0, x1, w1, wide, burnt = 0) { const i = this.scar; this.scar = (i + 1) % SCARS; this.scars.array[i * 2].set(x0, w0, x1, w1); this.scars.array[i * 2 + 1].set(wide, burnt, 1, burnt); this.ages[i] = 0; return i }
  heal(dt) { for (let i = 0; i < SCARS; i++) { const h = this.scars.array[i * 2 + 1]; if (h.z <= 0) continue; const t = this.ages[i] += dt, burnt = h.w > 0.5; h.y = burnt ? Math.exp(-t * 0.55) : 0; h.z = Math.min(1, t * 14) * Math.max(0, Math.min(1, ((burnt ? 20 : 13) - t) / 6)) } }
  clear() { for (let i = 0; i < this.many; i++) this.bodies.array[i].w = 0; this.many = 0; for (let i = 0; i < this.lights0; i++) this.orbs.array[i].w = 0; this.lights0 = 0 }
  // Somebody who throws a shadow under the lamp: a middle, how far it reaches, and its sticks, each from a to b, r thick.
  body(c, reach, sticks) { if (this.many >= BODIES) return; const i = this.many++, S = this.sticks.array; this.bodies.array[i].set(c.x, c.y, c.z, reach); for (let k = 0; k < STICKS; k++) { const o = (i * STICKS + k) * 2, s = sticks[k]; if (!s) { S[o].w = S[o + 1].w = 0; continue } S[o].set(s[0].x, s[0].y, s[0].z, s[2]); S[o + 1].set(s[1].x, s[1].y, s[1].z, SHOES.includes(k) ? 1 : 0) } }
  orb(p, hue, strong) { if (this.lights0 >= ORBS || strong <= 0.002) return; const i = this.lights0++; this.orbs.array[i].set(p.x, p.y, p.z, strong); this.orbHue.array[i].set(...hue, 0) }
  build() { this.lights(); return this.ground() }
}
