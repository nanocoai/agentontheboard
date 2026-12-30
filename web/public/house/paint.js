// SPDX-License-Identifier: Apache-2.0
// What the house is painted with. All floors are drawn at once from the same shapes; which floor a corner belongs to comes with
// `spot` (mesh.js), and what is its own on that floor (the colour of its panels and rugs, who sits where, what a screen shows, its
// words) comes from the house: `facts` (a small picture of numbers), `words` (texts.js), `wool` (rug.js), `prints` (tools/house/print.js).
import * as T from 'three/webgpu'
import { Fn, If, abs, attribute, cameraPosition, clamp, cos, cross, dFdx, dFdy, dot, faceDirection, float, floor, int, inverseSqrt, ivec2, length, max, min, mix, modelWorldMatrix, normalize, positionGeometry, positionWorld, pow, reflect as bounce, select, sin, smoothstep, sqrt, step, texture, textureLoad, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { lum } from '../engine/light.js'
import { sway } from '../engine/room.js'
import { KINDS } from './skins.js'
import { CABIN, FAN, MARK } from './moves.js'
import { DESKS } from './plan.js'
import { NX, NZ } from './rug.js'
import { INK } from './texts.js'
// the rows of `facts`: one point for each floor. room: [where its light in the air is, how much sun comes in, how far its lamps are on]; rugA has the number of the pattern of both rugs beside its colour, rugB whether there are any, panel whether one sees the tiles behind the coffee bar;
// wood, board (the band), wall: so much of each colour of what was built; cloth, drape: a dye, and how much of it (0: as it was built); name, number: the two inks of the band; gain: six rows, how much brighter than in the first rooms the
// sky, the sun and the lamps are there, on the walls and on the desks (house.js: enter). From DESK on one for each desk: [what its screen shows (0: it is off, 1 to 8), its chair (0 stands there, 1 somebody sits on it, 2 it is gone), what is taken away (1 the small things, 2 keyboard and mouse, 4 the screen, 8 the table itself, added up)]
export const ROW = { panel: 0, rugA: 1, rugB: 2, dotA: 3, dotB: 4, words: 5, room: 6, gain: 7, wood: 13, cloth: 14, board: 15, name: 16, number: 17, wall: 18, drape: 19, desk: 20 }, ROWS = ROW.desk + 16
const PANEL = new T.Color('#93988a'), CLOCK = [3.0, 3.35], SEAT = 0.4 /* so high is a chair without its back */, LAND = [33, 105] // so far from the house (metres) the land is whole, and there it ends
const lin = c => { const k = new T.Color(c); return vec3(k.r, k.g, k.b) }
// The light of the letters on a band (the number orange, the name warm white). A point of the band is paper with a share of each ink on it, also where the picture gets
// small and all three run together: what it lacks of the paper's red and green says how much of which. So the paper gives no light, and the letters are as sharp as by day
// (every floor has a band of its own colour, with inks that go with it: how much there is of which ink is all that the picture of the words says)
const shares = said => { const [p, a, b] = [INK.paper, INK.name, INK.number].map(c => new T.Color(c)), d = (p.r - a.r) * (p.g - b.g) - (p.r - b.r) * (p.g - a.g), miss = vec2(p.r, p.g).sub(said.rg), share = (x, y) => dot(miss, vec2(x / d, y / d)).max(0); return vec2(share(p.g - b.g, b.r - p.r), share(a.g - p.g, p.r - a.r)) }
const shine = s => vec3(0.72, 0.56, 0.38).mul(s.x).add(vec3(0.72, 0.19, 0.04).mul(s.y))
// A triangle thinner than a point of the screen: its normal and its light are worked out beside it, far beyond those of its corners, and every thin edge gets a row of
// sparks. `centroid` asks for a place inside of it, but the thinnest are too thin for that. Inside, a normal is never longer than 1: so where it is, one goes back the way
// it grows until it is not, and takes the light from there. (Not for places in a picture: there the steps from point to point must stay even)
const inside = n => varying(n).setInterpolation('perspective', 'centroid')
const tame = (n, ...lights) => { const x = dFdx(n), y = dFdy(n), xx = dot(x, x), yy = dot(y, y), more = step(yy, xx), way = mix(y, x, more), b = dot(n, way), c = dot(n, n).sub(1.03), d = b.mul(b).sub(max(xx, yy).mul(c)), t = select(c.lessThan(0), 0, select(d.greaterThan(0), c.div(b.add(select(b.lessThan(0), -1, 1).mul(sqrt(d.max(0))))), b.div(max(xx, yy).max(1e-9)))).toVar(); return [n.sub(way.mul(t)), ...lights.map(l => l.sub(mix(dFdy(l), dFdx(l), more).mul(t)).max(0))].map(v => v.toVar()) }
// Water, from near by: how it leans (x, z), and how bright the thin lines of light on it are. What falls down has stripes that run
const waves = (P, N, t) => Fn(() => {
  const { x, y, z } = P, o = vec3(0).toVar(), s = (a, b, c, d = 0) => sin(x.mul(a).add(z.mul(b)).add(t.mul(c)).add(d))
  If(N.y.greaterThan(0.6), () => { const u = abs(sin(x.mul(2.6).add(s(0, 1.9, 0.6).mul(1.2)).add(t.mul(0.35)))), v = abs(sin(z.mul(2.9).add(s(2.2, 0, -0.5).mul(1.3)).sub(t.mul(0.3)))); o.assign(vec3(s(2.1, 1.3, 0.9).mul(0.045).add(s(5.3, -4.1, 1.6).mul(0.03)), s(-1.7, 2.6, 0.7, 1).mul(0.045).add(s(3.9, 6.3, -1.3, 2).mul(0.03)), pow(min(u, v).oneMinus(), 10).mul(0.3))) })
    .Else(() => { const u = sin(x.mul(29).add(sin(y.mul(3.1).add(t.mul(3.3))).mul(1.6))), v = sin(y.mul(7).add(t.mul(9)).add(sin(x.mul(17)).mul(2.4))); o.assign(vec3(u.mul(0.14), 0, pow(u.mul(v).mul(0.5).add(0.5), 2).mul(0.42))) })
  return o
})()
export function paints(house) {
  const { light, facts, wool, prints, skin, cells, slots, polish } = house, words = house.words.picture, spot = attribute('spot', 'vec4'), where = int(spot.y), fact = row => textureLoad(facts, ivec2(where, row), int(0)), mark = floor(attribute('normal', 'vec4').w.mul(127).add(0.5)), is = (a, b = a) => step(a - 0.5, mark).mul(step(mark, b + 0.5))
  // (what every floor has was traced once, in the first rooms: elsewhere it is as much brighter or darker as that room is)
  const tops = house.tops, film = fact(ROW.room).w, on = fact(ROW.room).z, gain = k => mix(vec3(1), textureLoad(facts, ivec2(where, int(spot.z.sub(1).max(0).mul(3).add(ROW.gain + k + 0.5))), int(0)).rgb, step(0.5, spot.z)), traced = (side, alone = false) => tops.map((t, k) => { const c = attribute(`bake${side}${k}`, 'vec4').rgb, l = c.mul(c).mul(t).mul(alone ? light.weights[k] : house.weigh(k, film, on)); return alone ? l : l.mul(gain(k)) }).reduce((a, b) => a.add(b)).mul(light.fill), openTo = side => attribute(`bake${side}0`, 'vec4').a
  // ---- where a corner is: chairs move back for whoever sits on them, the hands of the clock turn, and the floor stands where it stands now
  const desk = mix(mark.sub(MARK.chair), mark.sub(MARK.small), step(MARK.small - 0.5, mark)).max(0).mod(16), state = textureLoad(facts, ivec2(where, int(desk.add(0.5)).add(ROW.desk)), int(0)), at = house.desks.element(int(desk.add(0.5)))
  // what is taken away from a desk has all its corners in one point: nothing is drawn. (The small things of a desk stand in four parts of it, with a gap between them: a plant at the left, a photo, books, and mug, lamp or plant at the right)
  const bit = n => step(0.5, floor(state.z.div(n).add(0.01)).mod(2)), side = positionGeometry.x.sub(at.x), [a, b, c] = [-0.35, 0.02, 0.45].map(x => step(x, side)), gone = is(MARK.small, MARK.small + 15).mul(bit(32).mul(a.oneMinus()).add(bit(64).mul(a.sub(b))).add(bit(16).mul(b.sub(c))).add(bit(1).mul(c))).add(is(MARK.keys, MARK.keys + 15).mul(bit(2))).add(is(MARK.body, MARK.body + 15).add(is(MARK.screen, MARK.screen + 15)).mul(bit(4))).add(is(MARK.table, MARK.table + 15).mul(bit(8))).add(is(MARK.rugA, MARK.rugB).add(is(MARK.fringe)).mul(fact(ROW.rugB).w.oneMinus())).add(is(MARK.tiles).mul(fact(ROW.panel).w.oneMinus()))
  // (while somebody sits on a chair, its back is down in the seat: the robots are round and move a lot, and a back would stick out of theirs)
  const placed = moves => { let P = positionGeometry; if (moves) { const chair = state.y.mul(is(MARK.chair, MARK.chair + 15)), fan = is(MARK.fan), hand = is(MARK.hour, MARK.minute).add(fan), a = mix(mix(house.clock.x, house.clock.y, is(MARK.minute)), house.wet.mul(2.6).mod(Math.PI * 2), fan).mul(hand), hub = mix(vec2(...CLOCK), vec2(...FAN), fan), d = P.xy.sub(hub), c = cos(a), s = sin(a), turned = vec3(d.x.mul(c).add(d.y.mul(s)).add(hub.x), d.y.mul(c).sub(d.x.mul(s)).add(hub.y), P.z); P = mix(P, turned, hand); P = mix(vec3(P.x, mix(P.y, min(P.y, SEAT), step(0.5, chair)), P.z.sub(chair.min(1).mul(0.17))), vec3(at.x, 0, at.y), max(step(1.5, chair), gone)) } return P.add(vec3(0, spot.x, 0)) }
  // The colour of a point. at: a floor that is not in its place yet (house.js: piece) has the light that it will have there, wherever it hangs
  const alone = (at, make) => { if (!at) return Fn(make)(); const home = varying(vec4(at.sub(vec3(0, spot.x, 0)), mix(fact(ROW.room).y, float(1), spot.w).add(spot.w.mul(2)))) /* (all in one: a card passes on sixteen at most) */, roof = step(1.5, home.w), sun = home.w.sub(roof.mul(2)), { seen, stillShade } = light; return Fn(() => { Object.assign(light, house.lightAt(home.xyz, sun, roof)); try { return make() } finally { Object.assign(light, { seen, stillShade }) } })() }
  // ---- wood, plaster, cloth, brass. rich: with grain and weave, for close by. ground: the floor, which is varnished. fades: the land round the house, which
  // is clearer and clearer with the way from the house, until only the sky behind it is left, whatever its colour is
  const solid = ({ rich = false, ground = false, fades = false, apart = false } = {}) => {
    const m = new T.NodeMaterial(), at_ = placed(!ground); m.positionNode = at_; if (fades) Object.assign(m, { transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); const tint = attribute('tint', 'vec4'), surf = inside(attribute('surf', 'vec4')), Nc = inside(attribute('normal', 'vec4').xyz), Ec = inside(vec4(traced(0), openTo(0))), own = tint.rgb.mul(tint.rgb), at = rich ? varying(attribute('uv', 'vec2')) : null
    // the panels have the colour of their floor; lamps behind screens shine while the screen does, the fire in the stove is never still
    const panel = fact(ROW.panel).rgb.mul(own).div(vec3(PANEL.r, PANEL.g, PANEL.b)), back = is(MARK.screen, MARK.screen + 15), lit = mix(float(1), step(0.5, state.x), back)
    // (the numbers of the papers: 0 paint, 1 wood, 5 and 6 cloth)
    const paper = floor(attribute('surf', 'vec4').x.mul(15).add(0.5)), of = (a, b = a) => step(a - 0.5, paper).mul(step(paper, b + 0.5)), chair = is(MARK.chair, MARK.chair + 15), cloth = fact(ROW.cloth), dyed = () => { const wood = chair.add(is(MARK.table, MARK.table + 15)).add(is(MARK.wood)).min(1).mul(of(1)), woven = chair.add(is(MARK.cushion)).min(1).mul(of(5, 6)).mul(cloth.w); return mix(mix(own, cloth.rgb, woven), panel, is(MARK.panel)).mul(mix(vec3(1), fact(ROW.wood).rgb, wood)).mul(mix(vec3(1), fact(ROW.wall).rgb, is(MARK.wall).mul(of(0)))).mul(mix(vec3(1), fact(ROW.board).rgb, is(MARK.board))) }
    const dye = inside(vec4(ground ? own : dyed(), on.mul(ground ? 1 : lit.mul(is(MARK.fire).mul(house.flame.sub(1)).add(1))).add(is(MARK.water).mul(4)))) // (4 more: it is water. A number of its own for that would be one more than a card can pass on)
    m.fragmentNode = alone(apart && at_, () => {
      const P = positionWorld, [Ng, E] = tame(Nc, Ec), N0 = normalize(Ng), kind = floor(surf.x.mul(15).add(0.5)), glows = step(14.5, kind); let N = N0, paint = dye.rgb, rough = inside(tint.a)
      if (rich) {
        const has = KINDS.reduce((s, [n]) => s.add(step(n - 0.5, kind).mul(step(kind, n + 0.5))), float(0)), layer = int(KINDS.reduce((s, [n], i) => s.add(step(n - 0.5, kind).mul(step(kind, n + 0.5)).mul(i)), float(0))), deep = KINDS.reduce((s, [n, , , d]) => s.add(step(n - 0.5, kind).mul(step(kind, n + 0.5)).mul(d)), float(0))
        const a = texture(skin.pattern, at).depth(layer), b = texture(skin.relief, at).depth(layer), px = dFdx(P), py = dFdy(P), ux = dFdx(at), uy = dFdy(at), p1 = cross(py, N0), p2 = cross(N0, px), X = p1.mul(ux.x).add(p2.mul(uy.x)), Y = p1.mul(ux.y).add(p2.mul(uy.y)), inv = inverseSqrt(max(dot(X, X), dot(Y, Y)).max(1e-14)), d = b.rg.mul(2).sub(1).mul(deep)
        N = normalize(N0.add(X.mul(inv).mul(d.x)).add(Y.mul(inv).mul(d.y))); paint = paint.mul(mix(vec3(1), a.rgb.mul(a.rgb).mul(4), has)); rough = rough.mul(mix(float(1), a.a.mul(0.75).add(0.35), has))
        if (!ground) { N = N.toVar(); paint = paint.toVar(); If(dye.a.greaterThan(3), () => { const w = waves(P, N0, house.wet).toVar(); N.assign(normalize(N0.add(vec3(w.x, 0, w.y)))); paint.assign(mix(paint, vec3(0.9, 0.97, 0.94), w.z)) }) }
      }
      const near = light.blobbed ? light.blobShade(P, N0).toVar() : float(1), sun = float(light.stillShade).mul(float(light.nearShade)).mul(near.mul(0.62).add(0.38)).toVar(); paint = paint.min(0.95)
      const o = { albedo: paint, normal: N, rough, metal: surf.y, coat: surf.z, coatRough: float(0.16), light: E.rgb.mul(near), sun, sheen: mix(paint, vec3(1), 0.25).mul(surf.w).mul(0.9), shine: smoothstep(0, 0.35, E.a).mul(0.8).add(0.2) }
      // how much full sun on the varnish is held back, so that the wood keeps its pattern
      if (ground) { o.coatNormal = normalize(mix(N0, N, 0.35)); o.coat = surf.z.mul(0.5); o.coatSun = float(0.5); o.coatSunRough = float(0.26); o.sun = sun.mul(sun.mul(-0.1).add(1)); if (polish) { const on = varying(polish.on(spot.y)), V = normalize(cameraPosition.sub(P)), held = smoothstep(0, 1.1, lum(o.light).div(light.level)).mul(0.92).add(0.08); o.coat = surf.z.mul(on.mul(0.4).add(0.5)); o.coatSeen = polish.seen(N, N0, light.seen(P, bounce(V.negate(), o.coatNormal), float(0.16)).mul(held).toVar(), on) } }
      const out = light.finish(mix(light.shade(o), dye.rgb.mul(rough).mul(12).mul(light.lamps).mul(dye.a), glows)); if (!fades) return out; const there = smoothstep(LAND[1], LAND[0], length(P.xz.sub(vec2(2.2, 2)))); return vec4(out.rgb.mul(there), there)
    }); return m
  }
  // ---- what is written, painted and woven. rich: for close by. There the knots of a rug have sharp edges, and rugs and plaids show the rows of their weave
  const print = ({ rich = false, apart = false } = {}) => {
    const m = new T.NodeMaterial(), at_ = placed(true); m.positionNode = at_; const { WIDE, HIGH } = cells, own = uv(), W = vec2(WIDE, HIGH), screen = is(MARK.screen, MARK.screen + 15), rug = is(MARK.rugA, MARK.rugB), told = is(MARK.sign, MARK.week), shows = state.x, shown = step(0.5, shows), n = shows.sub(1).max(0), cell = vec2(n.mod(4).mul(512), floor(n.div(4)).mul(296))
    // the place in the big picture (screens: the cell of what is on), and in the words of this floor
    const inCell = cell.add(vec2(1, 1)).add(vec2(own.x, own.y.oneMinus()).mul(vec2(506, 290))).div(W), at = varying(mix(own, vec2(inCell.x, inCell.y.oneMinus()), screen)), slot = fact(ROW.words).x, part = [MARK.sign, MARK.band, MARK.week].map((k, i) => vec4(...slots[i]).mul(is(k))).reduce((a, b) => a.add(b)), text = varying(vec3(part.xy.add(vec2(own.x, own.y.oneMinus()).mul(part.zw)), slot))
    const A = varying(vec4(mix(fact(ROW.rugA).rgb, fact(ROW.rugB).rgb, is(MARK.rugB)), rug)), B = varying(vec4(mix(fact(ROW.dotA).rgb, fact(ROW.dotB).rgb, is(MARK.rugB)), told)), C = varying(vec4(screen, shown, is(MARK.band), fact(ROW.rugA).w)), band_ = varying(vec4(fact(ROW.board).rgb, on)), paper = band_.rgb, lamps = band_.a, [name, number] = [ROW.name, ROW.number].map(r => varying(fact(r).rgb)), tint = inside(attribute('tint', 'vec4')), surf = inside(attribute('surf', 'vec4')), Nc = inside(attribute('normal', 'vec4').xyz), Ec = inside(vec4(traced(0), openTo(0)))
    m.fragmentNode = alone(apart && at_, () => {
      const P = positionWorld, [Ng, E] = tame(Nc, Ec), N0 = normalize(Ng), kind = floor(surf.x.mul(15).add(0.5)), dark = C.x.mul(C.y.oneMinus()), pattern = int(C.w.add(0.5)); let N = N0, w = texture(wool, at).depth(pattern), weave = float(1)
      if (rich) {
        // the picture of the knots is small: between two of them the change is as wide as one point of the screen, not as wide as a knot
        const knots = vec2(NX, NZ), x = at.mul(knots), seam = floor(x.add(0.5)), sharp = seam.add(x.sub(seam).div(max(abs(dFdx(x)).add(abs(dFdy(x))).min(1), 1e-3)).clamp(-0.5, 0.5)); w = texture(wool, sharp.div(knots)).depth(pattern).grad(dFdx(at), dFdy(at))
        // a dark line after every row, a weaker one after every column: exactly as much of them as a point of the screen covers, so they never flicker. And each knot is a little round
        const wove = max(step(0.5, A.w), step(5.5, kind).mul(step(kind, 6.5))), k = mix(P.xz.mul(30), x, step(0.5, A.w)).toVar(), wide = max(abs(dFdx(k)).add(abs(dFdy(k))), 1e-3).toVar(), all = t => floor(t).mul(0.2).add(min(t.sub(floor(t)), 0.2)), line = all(k.add(wide.mul(0.5))).sub(all(k.sub(wide.mul(0.5)))).div(wide), round = sin(k.sub(0.1).mul(Math.PI * 2)).mul(smoothstep(0.2, 0.75, max(wide.x, wide.y)).oneMinus()).mul(wove).mul(0.13)
        weave = float(1).sub(line.y.mul(0.26).mul(wove)).mul(float(1).sub(line.x.mul(0.15).mul(wove))); N = normalize(N0.add(vec3(round.x, 0, round.y.mul(mix(float(1), float(-1), step(0.5, A.w))))))
      }
      const rugs = A.rgb.mul(w.r).add(lin('#e8dfcb').mul(w.g)).add(B.rgb.mul(w.b)).mul(w.a.mul(2)), layer = int(text.z.add(0.5)), said = texture(words, text.xy).depth(layer).rgb, seen = texture(prints, vec2(at.x, at.y.oneMinus())).rgb
      // the letters of the band out of focus, for the light they throw on their paper: 128 points wide, the smallest copy in which the band has not yet run into the sign under it
      const around = texture(words, vec2(text.x, text.y.min(60 / 512))).depth(layer).level(float(Math.log2(words.image.width / 128))).rgb
      const inks = shares(said), band = lin(INK.paper).mul(paper).mul(inks.x.add(inks.y).oneMinus().max(0)).add(name.mul(inks.x)).add(number.mul(inks.y)), paint = mix(mix(mix(seen, mix(said, band, step(0.5, C.z)), step(0.5, B.w)), rugs, step(0.5, A.w)), vec3(0.012, 0.014, 0.017), dark).mul(weave).min(0.95), glows = step(14.5, kind).mul(dark.oneMinus()), near = light.blobbed ? light.blobShade(P, N0).toVar() : float(1)
      const c = light.shade({ albedo: paint, normal: N, rough: mix(tint.a, float(0.2), dark), metal: surf.y, coat: max(surf.z, dark), coatRough: float(0.16), light: E.rgb.mul(near), sun: float(light.stillShade).mul(float(light.nearShade)).mul(near.mul(0.62).add(0.38)), sheen: mix(paint, vec3(1), 0.25).mul(surf.w).mul(0.9), shine: smoothstep(0, 0.35, E.a).mul(0.8).add(0.2) })
      // a white screen is turned down in the evening, as one does it: else it is the brightest thing in the whole house
      const white = smoothstep(0.3, 0.8, dot(paint, vec3(0.3, 0.59, 0.11))).mul(smoothstep(0.66, 0.95, light.lamps)), strong = tint.a.mul(12).mul(light.lamps).mul(lamps).mul(white.mul(-0.62).add(1))
      return light.finish(mix(c, paint.mul(strong), glows).add(shine(inks).add(shine(shares(around)).mul(0.16)).mul(step(0.5, C.z)).mul(lamps).mul(smoothstep(0.66, 0.95, light.lamps))))
    }); return m
  }
  // ---- leaves, curtains, shades of lamps: light goes through them. From far away both sides have the same light, and no wind
  const leaf = ({ rich = false, apart = false } = {}) => {
    const m = new T.NodeMaterial(); m.side = T.DoubleSide; const up = vec3(0, spot.x, 0), rest = mix(positionGeometry, vec3(at.x, 0, at.y), gone), drape = fact(ROW.drape), leafs = attribute('tint', 'vec4'), tint = inside(vec4(mix(leafs.rgb.mul(leafs.rgb), drape.rgb, is(MARK.drape).mul(drape.w)), leafs.a)), more = inside(attribute('surf', 'vec4')), Nc = inside(attribute('normal', 'vec4').xyz), Ec0 = inside(vec4(traced(0), openTo(0))), Ec1 = rich ? inside(vec4(traced(1), openTo(1))) : null, deep = [0, 0.0016, 0.002, 0.0011, 0.0024, 0.004]
    m.positionNode = (rich ? rest.add(sway(rest.add(up), 0.55).mul(smoothstep(0, 0.12, length(rest.sub(attribute('grow', 'vec4').xyz))))) : rest).add(up)
    m.fragmentNode = alone(apart && m.positionNode, () => {
      const P = positionWorld, [Ng, E0, E1 = E0] = tame(Nc, Ec0, ...rich ? [Ec1] : []), V = normalize(cameraPosition.sub(P)), face = faceDirection, L = light.to, thin = more.x, N0 = normalize(Ng).mul(face).toVar(); let N = N0, vein = float(0.5), uneven = float(0)
      if (rich) { const at = uv(), tile = floor(more.y.mul(15).add(0.5)), s = texture(house.leaves, at).depth(int(tile)).bias(float(0.6)), high = deep.reduce((a, d, i) => mix(a, float(d), step(i - 0.5, tile)), float(0)), dx = dFdx(at), dy = dFdy(at), px = dFdx(P), py = dFdy(P), slope = s.xy.sub(0.5).mul(vec2(128, 256)).mul(high), r1 = cross(py, N0), r2 = cross(N0, px), det = dot(px, r1), pull = r1.mul(dot(slope, dx)).add(r2.mul(dot(slope, dy))).mul(det.sign()).div(abs(det).max(1e-10)), long = length(pull); N = normalize(N0.sub(pull.mul(face).div(max(long.div(0.8), 1)))).toVar(); vein = s.z; uneven = s.w.sub(0.5).mul(0.3) }
      const paint = tint.rgb.mul(vein.mul(0.3).add(0.82)).mul(uneven.add(1)).toVar(), nl = dot(N, L), lit = smoothstep(-0.04, 0.04, dot(N0, L)), front = step(0, face), mine = mix(E1.rgb, E0.rgb, front), his = mix(E0.rgb, E1.rgb, front), A = light.sun.mul(float(light.stillShade)).mul(float(light.nearShade)).toVar()
      const share = thin.mul(0.5), dye = pow(paint.max(1e-4), vec3(1.32)).mul(1.25).mul(vein.mul(-0.4).add(1.12)), ahead = pow(clamp(dot(V, L).negate(), 0, 1), 5), nv = clamp(dot(N, V), 1e-3, 1), on = clamp(nl.add(0.12).div(1.12), 0, 1).mul(lit), under = clamp(nl.negate().add(0.25).div(1.25), 0, 1).mul(lit.oneMinus())
      const c = paint.mul(share.oneMinus()).mul(mine.add(A.mul(on))).add(dye.mul(share).mul(1.7).mul(his.add(A.mul(under).mul(ahead.mul(1.5).add(1))))).toVar()
      if (rich) { c.addAssign(mix(paint, vec3(1), 0.35).mul(more.z).mul(pow(nv.oneMinus(), 3.2)).mul(mine.add(his).mul(0.4).add(A.mul(0.5)))); const rough = tint.a.sub(vein.mul(0.08)).clamp(0.24, 1), H = normalize(L.add(V)), nh = clamp(dot(N, H), 0, 1), a = rough.mul(rough), turn = dot(dFdx(N), dFdx(N)).add(dot(dFdy(N), dFdy(N))).min(0.25), a2 = a.mul(a).add(turn.mul(0.6)).min(1), q = nh.mul(nh).mul(a2.sub(1)).add(1), f = float(0.04).add(pow(clamp(dot(L, H), 0, 1).oneMinus(), 5).mul(0.96)); c.addAssign(A.mul(a2.div(q.mul(q)).mul(0.25).mul(f).mul(clamp(nl, 0, 1)).min(5))); c.addAssign(light.seen(P, bounce(V.negate(), N), rough).mul(pow(nv.oneMinus(), 4).mul(0.4).mul(rough.oneMinus()).add(0.025)).mul(smoothstep(0, 0.3, mix(E1.a, E0.a, front)))) }
      return light.finish(c)
    }); return m
  }
  // ---- what moves: the cap of the button on the roof (it stands where its mesh stands), the cabins of the lift (spot: [height, , how far the gate is open]).
  // Their light comes out of the air where they are; only how open a corner is, and what the lamp in the cabin gives, was traced
  const moving = ({ lift = false } = {}) => {
    const m = new T.NodeMaterial(), tint = inside(attribute('tint', 'vec4')), surf = inside(attribute('surf', 'vec4')), n = attribute('normal', 'vec4').xyz; let Nc, from = positionWorld
    if (lift) { const p = positionGeometry, g = is(MARK.gate).mul(spot.z), q = vec3(p.x, p.y, mix(p.z, p.z.add(CABIN.gate).mul(0.1).sub(CABIN.gate), g)), home = vec3(CABIN.x, 0, CABIN.z); m.positionNode = q.add(home).add(vec3(0, spot.x, 0)); Nc = inside(n); from = q.mul(vec3(1, 0.9, 1)).add(home).add(vec3(0, 0.5, 0)) /* the same light on every height: else it would jump where one floor ends and the next begins */ }
    else Nc = inside(normalize(modelWorldMatrix.mul(vec4(n, 0)).xyz))
    const open = openTo(0), Ec = inside(vec4(light.air(from, lift ? n : normalize(modelWorldMatrix.mul(vec4(n, 0)).xyz)).mul(open.mul(0.72).add(0.28)).add(traced(0, true)), open)), dye = inside(attribute('tint', 'vec4').rgb.mul(attribute('tint', 'vec4').rgb)), lit = varying(is(MARK.cap).mul(house.lit))
    m.fragmentNode = Fn(() => {
      const [Ng, E] = tame(Nc, Ec), N = normalize(Ng), kind = floor(surf.x.mul(15).add(0.5)), glows = step(14.5, kind), paint = dye.min(0.95), sun = float(light.stillShade).mul(float(light.nearShade)).toVar()
      return light.finish(mix(light.shade({ albedo: paint, normal: N, rough: tint.a, metal: surf.y, coat: surf.z, coatRough: float(0.16), light: E.rgb, sun, sheen: mix(paint, vec3(1), 0.25).mul(surf.w).mul(0.9), shine: smoothstep(0, 0.35, E.a).mul(0.8).add(0.2) }).add(mix(dye, vec3(1, 0.012, 0.006), 0.75).mul(lit)), dye.mul(tint.a).mul(12).mul(light.lamps), glows))
    })(); return m
  }
  // what only the sun sees: the shapes of one floor, where they stand in the shadow picture
  const caster = () => { const m = new T.MeshBasicNodeMaterial(); m.side = m.shadowSide = T.DoubleSide; m.colorNode = vec4(0, 0, 0, 1); return m }
  return { solid, print, leaf, moving, caster }
}
export { MARK }
export const desksOf = () => DESKS.map(d => new T.Vector4(d.x, d.z - 0.8, 0, 0))
