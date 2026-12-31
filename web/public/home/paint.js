// SPDX-License-Identifier: Apache-2.0
// What a room of one's own is painted with. Furniture is drawn many at a time: every copy of a thing brings four rows of numbers (many.js):
//   i0  where it stands and how it is turned      i1  how this part of it is turned (a quaternion)
//   i2  how far the part is moved, and its size   i3  power (its lamps, 0 to 1), warmth of the hand over it, squeezed (1: not), a number of its own
//       (of a thing that is still being put together, kits.js: how high one part is, the hand, squeezed, how high it stands)
// Its light comes out of the air of the room (light.js, worked out while one furnishes); the floor and the walls have a picture of their own.
import * as T from 'three/webgpu'
import { Fn, If, Loop, abs, attribute, cameraPosition, cos, cross, dFdx, dFdy, dot, exp, faceDirection, float, floor, fract, int, inverseSqrt, length, max, min, mix, normalize, positionGeometry, positionWorld, pow, reflect as bounce, sin, smoothstep, sqrt, step, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { squash } from '../engine/light.js'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { KINDS } from '../house/skins.js'
import { K } from './kinds.js'
const inside = n => varying(n).setInterpolation('perspective', 'centroid'), { PI } = Math
export const hash = p => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453))
const spin = (q, v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2))
// lines of code that run over a screen. at: columns and lines
const code = (at, t) => {
  const y = at.y.negate().add(floor(t)), row = floor(y), f = fract(y), r = hash(vec2(row, 3)), indent = floor(hash(vec2(row, 7)).mul(4)).mul(2).add(1), long = r.mul(16).add(5), x = at.x.sub(indent), word = floor(x.div(3.6)), gap = step(0.2, fract(x.div(3.6))), blank = step(0.16, hash(vec2(row, 11)))
  const on = step(0, x).mul(step(x, long)).mul(gap).mul(blank).mul(smoothstep(0.18, 0.3, f)).mul(smoothstep(0.7, 0.82, f).oneMinus()), w = hash(vec2(word, row)), hue = mix(mix(vec3(0.55, 0.85, 1), vec3(1, 0.72, 0.42), step(0.45, w)), mix(vec3(0.62, 0.95, 0.6), vec3(0.95, 0.95, 0.9), step(0.85, w)), step(0.66, w)), wide = max(abs(dFdx(at.y)), abs(dFdy(at.y)))
  return mix(hue.mul(on), vec3(0.2, 0.24, 0.24), smoothstep(0.35, 0.9, wide))
}
// room: { light, skin, prints (a texture), dye, time, wind }
export function paints({ light, skin, prints, dye, time, beat }) {
  const i0 = attribute('i0', 'vec4'), i1 = attribute('i1', 'vec4'), i2 = attribute('i2', 'vec4'), i3 = attribute('i3', 'vec4'), n4 = attribute('normal', 'vec4'), tint = attribute('tint', 'vec4'), surf = attribute('surf', 'vec4'), at = attribute('uv', 'vec2')
  const about = v => { const c = cos(i0.w), s = sin(i0.w); return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))) }
  const place = () => { const p = spin(i1, positionGeometry.mul(i2.w)).add(i2.xyz), wide = inverseSqrt(i3.z.max(0.05)); return about(vec3(p.x.mul(wide), p.y.mul(i3.z), p.z.mul(wide))).add(i0.xyz) }, across = about(spin(i1, n4.xyz.mul(255).sub(127).div(126)))
  const blobs = (P, N) => light.blobbed ? light.blobShade(P, N) : float(1), shades = () => float(light.stillShade).mul(float(light.nearShade))
  // the pictures of wood, cloth and plaster (house/skins.js): the paint, the roughness, and a normal that follows the relief
  const grain = (kind, uvs, P, N0) => {
    const near = n => step(n - 0.5, kind).mul(step(kind, n + 0.5)), sum = f => KINDS.reduce((s, k, i) => s.add(near(k[0]).mul(f(k, i))), float(0)), has = sum(() => 1), layer = int(sum((_, i) => i).add(0.5)), deep = sum(k => k[3]), a = texture(skin.pattern, uvs).depth(layer), b = texture(skin.relief, uvs).depth(layer)
    const px = dFdx(P), py = dFdy(P), ux = dFdx(uvs), uy = dFdy(uvs), p1 = cross(py, N0), p2 = cross(N0, px), X = p1.mul(ux.x).add(p2.mul(uy.x)), Y = p1.mul(ux.y).add(p2.mul(uy.y)), inv = inverseSqrt(max(dot(X, X), dot(Y, Y)).max(1e-14)), d = b.rg.mul(2).sub(1).mul(deep)
    return { paint: mix(vec3(1), a.rgb.mul(a.rgb).mul(4), has), rough: mix(float(1), a.a.mul(0.75).add(0.35), has), N: normalize(N0.add(X.mul(inv).mul(d.x)).add(Y.mul(inv).mul(d.y))) }
  }
  // light in a hollow goes to and fro, and takes the colour of the hollow
  const hollow = (air, paint) => vec3(air).div(vec3(1).sub(paint.mul(air.oneMinus())))
  // ---- half finished: up to the cut the thing is there, above it one sees a drawing of it. over: how far above the cut a place is, in metres
  const over = () => positionWorld.y.sub(varying(i0.y)).div(varying(i3.z)).sub(varying(i3.w)), slip = x => abs(dFdx(x)).add(abs(dFdy(x)))
  // (in the evening it is a quiet drawing) bright: the colour of the line along the cut
  const paper = light.level.mul(1.9).clamp(0.5, 1), bright = vec3(0.9, 1.35, 1.7).mul(paper).div(light.exposure)
  // the bright line along the cut. It is on both sides of it, so nobody sees where one ends and the other begins
  const seam = (d, N) => { const f = slip(d), w = f.max(0.008); return smoothstep(w, w.add(f).add(1e-3), abs(d)).oneMinus().mul(abs(N.y).oneMinus().mul(3).clamp()) }
  const solid = (half = false) => {
    const m = new T.NodeMaterial(); m.positionNode = place(); m.shadowSide = T.DoubleSide; m.name = half ? 'home half' : 'home solid'; if (half) { m.side = T.DoubleSide; m.maskShadowNode = over().lessThan(0) }
    const Nc = inside(across), dyeV = inside(vec4(tint.rgb.mul(tint.rgb), tint.a)), S = inside(surf), uvs = varying(at), air = inside(n4.w), own = varying(i3), low = phone ? inside(light.air(positionWorld.add(across.mul(0.2)), across)) : null
    m.fragmentNode = Fn(() => {
      const d = half && over().toVar(); if (half) d.greaterThan(0).discard()
      const P = positionWorld, N0 = normalize(Nc), kind = floor(S.x.mul(15).add(0.5)).toVar(), is = n => step(n - 0.5, kind).mul(step(kind, n + 0.5)), g = grain(kind, uvs, P, N0), written = is(K.print), wet = is(K.liquid), leafy = is(K.leaf)
      const said = texture(prints, uvs), base = dyeV.rgb.mul(mix(vec3(1), dye, is(K.dye))).mul(g.paint), paint = mix(base, base.mul(said.a.oneMinus()).add(said.rgb), written).min(0.95).toVar()
      const ripple = vec3(sin(P.x.mul(9).add(time.mul(1.3))).add(sin(P.z.mul(14).sub(time))), 0, cos(P.z.mul(11).add(time.mul(1.1)))).mul(0.012), N = normalize(g.N.add(ripple.mul(wet))), V = normalize(cameraPosition.sub(P)), near = blobs(P, N0).toVar(), sun = shades().mul(near.mul(0.6).add(0.4)).toVar()
      const amb = (phone ? low : light.air(P.add(N0.mul(0.2)), N)).mul(hollow(air, paint)).mul(near), nl = dot(N0, light.to)
      const c = light.shade({ albedo: paint, normal: N, rough: dyeV.a.mul(g.rough), metal: S.y, coat: S.z, coatRough: float(0.14), light: amb, sun: sun.mul(mix(float(1), smoothstep(0, 0.6, air), 0.5)), sheen: mix(paint, vec3(1), 0.25).mul(S.w).mul(0.8), shine: air.mul(0.75).add(0.25), back: leafy.mul(0.5) }).toVar()
      // a glow blinks if it has a way of blinking (metal: how much, coat: when), and goes out with its thing. A screen shows code
      const wave = sin(time.mul(S.z.mul(3).add(1.2)).add(S.z.mul(40)).add(own.w.mul(9))).mul(0.5).add(0.5), blink = mix(float(1), smoothstep(0.25, 0.75, wave), S.y), power = half ? float(0) : own.x, shine = paint.mul(dyeV.a).mul(12).mul(blink).mul(power)
      if (!half) c.assign(mix(c, shine, is(K.glow))); /* (half finished: no power yet, only its colour) */ const lines = code(uvs, time.mul(1.1).add(own.w.mul(50))).mul(paint).mul(dyeV.a).mul(20).add(paint.mul(0.02)).mul(power); c.assign(mix(c, lines.add(c.mul(0.12)), is(K.screen)))
      c.addAssign(vec3(1, 0.86, 0.6).mul(own.y).mul(pow(dot(N, V).clamp(0, 1).oneMinus(), 2.4).mul(0.55).add(0.012)).mul(light.level.mul(4))); void nl
      if (half) c.assign(mix(mix(c, sheet(P, d), step(faceDirection, 0)), bright, seam(d, N0)))
      return light.finish(c)
    })(); return m
  }
  // what is hollow is closed at the cut, with the slanting lines that such a place has in a drawing: where the eye goes through the cut, whatever is behind it
  const sheet = (P, d) => { const C = cameraPosition, cut = P.y.sub(d.mul(varying(i3.z))), Q = C.add(P.sub(C).mul(C.y.sub(cut).div(C.y.sub(P.y).max(1e-3)))), a = Q.x.add(Q.z).mul(14); return mix(vec3(0.2, 0.42, 0.74), vec3(0.62, 0.86, 1.1), lines(a, 0.24, slip(a))).mul(paper).div(light.exposure) }
  // the drawing: its front only (first how far away that is, then its colour), a fine line where each part ends, bright where it turns away from the eye
  const plan = veil => {
    const m = Object.assign(new T.NodeMaterial(), { name: veil ? 'home veil' : 'home plan', transparent: true, depthWrite: veil }, veil ? { colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 } : { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); m.positionNode = place()
    const Nc = varying(across), own = varying(i3)
    m.fragmentNode = Fn(() => {
      const d = over().toVar(); d.lessThan(0).discard(); if (veil) return vec4(0)
      const N = normalize(Nc), V = normalize(cameraPosition.sub(positionWorld)), rim = pow(dot(N, V).clamp(0, 1).oneMinus(), 2.2), n = d.div(own.x), thin = float(0.007).div(own.x), marks = lines(n.add(thin.mul(0.5)), thin, slip(n)).mul(abs(N.y).oneMinus().mul(3).clamp()), cut = seam(d, N), warm = own.y
      const a = N.y.mul(0.1).add(0.4).add(rim.mul(0.38)).add(marks.mul(0.22)).add(warm.mul(0.08)).max(cut).clamp(0, 1), c = mix(mix(vec3(0.13, 0.38, 0.72), vec3(0.6, 0.82, 0.95), rim.mul(0.85).max(marks.mul(0.7)).clamp()), squash(vec3(0.9, 1.35, 1.7)), cut).mul(paper)
      return vec4(c.mul(a), a)
    })(); return m
  }
  // glass, and flames (none in what is half finished). What one sees through it stays; what it mirrors comes on top
  const clear = (half = false) => {
    const m = Object.assign(new T.NodeMaterial(), { name: half ? 'home half clear' : 'home clear', transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); m.positionNode = place()
    const Nc = varying(across), C = varying(vec4(tint.rgb.mul(tint.rgb), tint.a)), S = varying(surf), uvs = varying(at), own = varying(i3)
    m.fragmentNode = Fn(() => {
      const d0 = half && over().toVar(); if (half) d0.greaterThan(0).discard()
      const P = positionWorld, V = normalize(cameraPosition.sub(P)), N = normalize(Nc).mul(faceDirection), nv = dot(N, V).abs().clamp(0.02, 1), kind = floor(S.x.mul(15).add(0.5)), fire = step(K.flame - 0.5, kind).mul(step(kind, K.flame + 0.5)), F = pow(nv.oneMinus(), 4).mul(0.9).add(0.05), R = bounce(V.negate(), N)
      const H = normalize(light.to.add(V)), glint = pow(dot(N, H).clamp(0, 1), 240).mul(6).mul(shades()), glass = light.seen(P, R, float(0.08)).mul(F).add(light.sun.mul(glint)).add(C.rgb.mul(light.air(P, N)).mul(0.035)), veil = F.mul(0.5).add(0.05)
      if (half) { fire.greaterThan(0.5).discard(); return mix(vec4(squash(glass.mul(light.exposure)), veil), vec4(squash(bright.mul(light.exposure)), 1), seam(d0, N)) }
      // a flame: a tongue whose edge is eaten away by waves that run up
      const y = uvs.y, x = uvs.x.sub(0.5).mul(2), t = time.mul(1.7).add(S.z.mul(20)), sway = sin(y.mul(5).sub(t.mul(3))).mul(0.16).add(sin(y.mul(11).sub(t.mul(5.3))).mul(0.07)).mul(y), d = abs(x.add(sway)), edge = pow(y.oneMinus().max(0), 0.7).mul(0.85).mul(smoothstep(0, 0.12, y).mul(0.4).add(0.6)), eaten = sin(x.mul(7).add(t)).mul(sin(y.mul(13).sub(t.mul(4)))).mul(0.16).mul(y.add(0.25)), body = smoothstep(0, 0.42, edge.sub(d).add(eaten)).mul(own.x)
      const hot = mix(vec3(1, 0.16, 0.02), vec3(1, 0.72, 0.26), smoothstep(0.15, 0.85, body.mul(y.oneMinus().mul(0.7).add(0.45)))), flame = hot.mul(body).mul(C.a).mul(7)
      return mix(vec4(squash(glass.mul(light.exposure)), veil), vec4(squash(flame.mul(light.exposure)), body.mul(0.35)), fire)
    })(); return m
  }
  return { solid: solid(), clear: clear(), half: solid(true), glass: clear(true), veil: plan(true), plan: plan(false) }
}
// ---- floor and walls: light from their own picture (light.js), and what one chose to put on them. The names are those of tools/home/things.json
export const FLOORS = ['own', 'oak', 'concrete', 'checker', 'carpet', 'terrazzo', 'grass'], WALLS = ['own', 'paint', 'plaster', 'ply', 'dark', 'blueprint', 'moss']
const OAK = 0, PLASTER = 1, LINEN = 2, WOOL = 3, lin = c => { const k = new T.Color(c); return vec3(k.r, k.g, k.b) }
// how much of a point of the screen is line, where a line as wide as w begins at every whole number: worked out exactly, so thin lines never flicker
const lines = (x, w, wide) => { const f = wide.max(1e-4), all = t => floor(t).mul(w).add(min(fract(t), w)); return all(x.add(f.mul(0.5))).sub(all(x.sub(f.mul(0.5)))).div(f).clamp() }
// room: { light, skin, dye, place: 0 to 2, contact: { map, size: vec2 }, floor: uniform, wall: uniform }
export function surfaces({ light, skin, dye, place, contact, floorKind, wallKind }) {
  const material = ground => {
    const m = new T.NodeMaterial(); m.name = ground ? 'home floor' : 'home walls'; m.shadowSide = T.DoubleSide; if (!ground) m.side = T.DoubleSide
    const n = varying(attribute('normal', 'vec4').xyz.mul(255).sub(127).div(126)), side = varying(uv().x), kind = ground ? floorKind : wallKind
    m.fragmentNode = Fn(() => {
      const P = positionWorld, N0 = normalize(n), q = ground ? P.xz : vec2(mix(P.x, P.z, step(1.5, side)), P.y).toVar(), dx = dFdx(q).toVar(), dy = dFdy(q).toVar(), wide = abs(dx).add(abs(dy)).max(1e-5).toVar()
      const U = ground ? vec3(1, 0, 0) : mix(vec3(1, 0, 0), vec3(0, 0, 1), step(1.5, side)), V = ground ? vec3(0, 0, 1) : vec3(0, 1, 0)
      const paint = vec3(0.5).toVar(), rough = float(0.6).toVar(), metal = float(0).toVar(), coat = float(0).toVar(), sheen = float(0).toVar(), bend = vec2(0).toVar(), dark = float(1).toVar(), own = float(0).toVar()
      // a picture of the house (skins.js), its place and how large it is there; across: its grain runs along the first of the two directions
      const skinAt = (layer, at, size, across = false) => { const t = x => (across ? vec2(x.y, x.x) : x).div(size), c = texture(skin.pattern, t(at)).depth(int(layer)).grad(t(dx), t(dy)), b = texture(skin.relief, t(at)).depth(int(layer)).grad(t(dx), t(dy)), r = b.rg.mul(2).sub(1); return { c: c.rgb.mul(c.rgb).mul(4), r: c.a.mul(0.75).add(0.35), b: across ? r.yx : r } }
      const is = (i, make) => If(kind.greaterThan(i - 0.5).and(kind.lessThan(i + 0.5)), make)
      // boards: each with a tone of its own, dark in the gaps
      const boards = (W, L, tone, deep, { uneven = 0.34, gap = 0.006 } = {}) => { const row = floor(q.y.div(W)), along = q.x.div(L).add(hash(vec2(row, 5))), id = hash(vec2(row, floor(along).add(17))), g = skinAt(OAK, q.add(vec2(id.mul(7.3), id.mul(3.1))), 0.95, true), seam = max(lines(q.y.div(W).add(gap / W / 2), gap / W, wide.y.div(W)), lines(along.add(gap / L / 2), gap / L, wide.x.div(L))); paint.assign(tone.mul(g.c).mul(id.sub(0.5).mul(uneven).add(1)).mul(seam.mul(-0.78).add(1))); rough.assign(g.r); bend.assign(g.b.mul(deep)); return seam }
      const cloudy = size => { const a = skinAt(PLASTER, q, size), b = skinAt(PLASTER, q.yx.add(3.7), size * 0.31); return { c: a.c.mul(b.c.mul(0.45).add(0.55)), b: b.b, r: b.r } }
      const concrete = (tone, size = 5.2) => { const g = cloudy(size); paint.assign(tone.mul(g.c.sub(1).mul(1.25).add(1).max(0.2))); rough.assign(g.r.mul(0.75)); bend.assign(g.b.mul(0.22)) }
      if (ground) {
        is(0, () => {
          if (place === 0) { boards(0.29, 2.42, lin('#8a6a49'), 0.4); rough.mulAssign(0.62); coat.assign(0.12); const s = q.x.sub(4).abs(), strip = smoothstep(0.07, 0.075, s).oneMinus(); paint.assign(mix(paint, vec3(0.42, 0.42, 0.43), strip)); metal.assign(strip.mul(0.85)); rough.assign(mix(rough, float(0.4), strip)) }
          else if (place === 1) { concrete(lin('#8b8276'), 6.4); rough.mulAssign(0.34); coat.assign(0.6); bend.mulAssign(0.22); const s = min(q.x.sub(9.2).abs(), float(9)), strip = smoothstep(0.012, 0.016, s).oneMinus(); paint.assign(mix(paint, lin('#c9973f'), strip)); metal.assign(strip); rough.assign(mix(rough, float(0.26), strip)) }
          else { boards(0.2, 3.4, lin('#c39a6c'), 0.45, { uneven: 0.26, gap: 0.012 }); rough.mulAssign(0.7); coat.assign(0.1) }
        })
        is(1, () => { boards(0.145, 1.5, lin('#bd9468'), 0.35, { uneven: 0.2, gap: 0.003 }); rough.mulAssign(0.5); coat.assign(0.35) })
        is(2, () => { concrete(lin('#85807a')); const j = max(lines(q.x.div(2).add(0.0025), 0.005, wide.x.div(2)), lines(q.y.div(2).add(0.0025), 0.005, wide.y.div(2))); paint.mulAssign(j.mul(-0.6).add(1)); rough.mulAssign(0.62); coat.assign(0.2) })
        is(3, () => { const t = q.div(0.5), c = floor(t), odd = fract(c.x.add(c.y).mul(0.5)).mul(2), edge = max(lines(t.x.add(0.006), 0.012, wide.x.mul(2)), lines(t.y.add(0.006), 0.012, wide.y.mul(2))), g = skinAt(PLASTER, q.add(hash(c).mul(9)), 2.3); paint.assign(mix(lin('#e9e2d4'), lin('#2c2d31'), step(0.5, odd)).mul(g.c.sub(1).mul(0.6).add(1)).mul(edge.mul(-0.5).add(1))); rough.assign(hash(c.add(3)).mul(0.1).add(0.16)); coat.assign(0.4); bend.assign(vec2(hash(c.add(5)), hash(c.add(8))).sub(0.5).mul(0.012)) })
        is(4, () => { const g = skinAt(WOOL, q, 0.42), far = skinAt(PLASTER, q, 3.1); paint.assign(lin('#5b7169').mul(g.c.mul(0.7).add(0.3)).mul(far.c.mul(0.4).add(0.6))); rough.assign(0.96); sheen.assign(0.7); bend.assign(g.b.mul(0.9)) })
        is(5, () => { // chips of stone: the nearest of nine points around, twice, in two sizes
          const chips = (s, seed) => { const x = q.div(s), c = floor(x), best = float(9).toVar(), what = float(0).toVar(); Loop({ start: int(0), end: int(9) }, ({ i }) => { const o = vec2(float(i.mod(int(3))).sub(1), float(i.div(int(3))).sub(1)), h = vec2(hash(c.add(o).add(seed)), hash(c.add(o).add(seed + 31))), r = hash(c.add(o).add(seed + 57)), v = x.sub(c.add(o).add(h)), a = r.mul(6.28), t = vec2(v.x.mul(cos(a)).add(v.y.mul(sin(a))), v.y.mul(cos(a)).sub(v.x.mul(sin(a))).mul(1.6)), d = max(abs(t.x).add(abs(t.y).mul(0.6)), abs(t.y).mul(1.1)).sub(r.mul(0.2)); If(d.lessThan(best), () => { best.assign(d); what.assign(r) }) }); const f = max(wide.x, wide.y).div(s); return [smoothstep(f, f.negate(), best.sub(0.13)), what] }
          const [a, x] = chips(0.115, 3), [b, y] = chips(0.052, 71), tone = r => mix(mix(lin('#c67a55'), lin('#3f4a4c'), step(0.3, fract(r.mul(7)))), mix(lin('#e7d7bc'), lin('#7f9a86'), step(0.5, fract(r.mul(13)))), step(0.55, fract(r.mul(7)))); paint.assign(mix(mix(lin('#dcd5c8'), tone(y), b.mul(0.9)), tone(x), a)); rough.assign(0.2); coat.assign(0.5)
        })
        is(6, () => { const g = skinAt(WOOL, q, 0.55), f = skinAt(WOOL, q.yx, 0.23), far = skinAt(PLASTER, q, 2.7); paint.assign(mix(lin('#3c652f'), lin('#74974a'), g.c.g.mul(0.55).clamp()).mul(f.c.g.mul(0.6).add(0.4)).mul(far.c.mul(0.6).add(0.4))); rough.assign(0.9); sheen.assign(0.6); bend.assign(g.b.add(f.b).mul(1.1)) })
      } else {
        is(0, () => {
          if (place === 0) { const g = cloudy(3.3), low = smoothstep(0, 0.5, q.y).oneMinus(), worn = smoothstep(1.25, 1.75, g.c.r).mul(0.35).add(low.mul(smoothstep(0.9, 1.4, g.c.g)).mul(0.5)); paint.assign(mix(dye.mul(g.c.r.mul(0.2).add(0.82)), lin('#6d4630'), worn.mul(0.55))); rough.assign(g.r.mul(0.3).add(0.3)); coat.assign(worn.oneMinus().mul(0.3)); own.assign(1) }
          else { // as it came out of its form: panels, the holes of the anchors, a little darker where the water ran
            concrete(lin('#a0968a'), 4.4); const s = q.div(vec2(2.8, 1.6)), j = max(lines(s.x.add(0.0014), 0.0028, wide.x.div(2.8)), lines(s.y.add(0.0024), 0.0048, wide.y.div(1.6))), c = floor(s), t = fract(s.mul(vec2(2, 1)).add(vec2(0.5, 0.5))).sub(0.5).mul(vec2(1.4, 1.6)), hole = smoothstep(0.028, 0.034, length(t)).oneMinus(), run = skinAt(PLASTER, q.mul(vec2(1, 0.12)), 1.9); paint.mulAssign(hash(c).sub(0.5).mul(0.12).add(1).mul(j.mul(-0.5).add(1)).mul(hole.mul(-0.6).add(1)).mul(run.c.r.mul(0.22).add(0.78))); rough.assign(0.72)
            // the wall with the slit is of light stone, in layers, so that it throws the sun back into the room
            const slab = q.div(vec2(1.5, 0.8)), row = floor(slab.y), at = vec2(slab.x.add(row.mul(0.5)), slab.y), id = hash(floor(at).add(9)), layers = skinAt(PLASTER, q.mul(vec2(0.16, 1.25)).add(id.mul(4)), 1.1), seam = max(lines(at.x.add(0.002), 0.004, wide.x.div(1.5)), lines(at.y.add(0.004), 0.008, wide.y.div(0.8))), left = step(1.5, side); paint.assign(mix(paint, lin('#e2d3bb').mul(layers.c.mul(0.55).add(0.45)).mul(id.mul(0.1).add(0.95)).mul(seam.mul(-0.4).add(1)), left)); rough.assign(mix(rough, float(0.5), left)); coat.assign(left.mul(0.12)); bend.assign(mix(bend, layers.b.mul(0.16), left))
          }
        })
        is(1, () => { const g = skinAt(PLASTER, q, 1.6), low = step(q.y, 1.12), edge = smoothstep(0.014, 0.018, q.y.sub(1.13).abs()).oneMinus(); paint.assign(mix(mix(lin('#d3c9b7'), dye, low), lin('#e9e2d4'), edge).mul(g.c.sub(1).mul(0.4).add(1))); rough.assign(mix(float(0.85), float(0.42), low)); coat.assign(low.mul(0.25)); bend.assign(g.b.mul(mix(float(0.4), float(0.14), low))) })
        is(2, () => { const g = skinAt(PLASTER, q, 1.5), f = cloudy(4.1); paint.assign(lin('#cdc0a9').mul(g.c.mul(0.6).add(0.4)).mul(f.c.mul(0.5).add(0.5))); rough.assign(0.9); bend.assign(g.b.mul(0.62)) })
        is(3, () => { const s = q.div(vec2(1.25, 2.5)), c = floor(s), id = hash(c.add(2)), g = skinAt(OAK, q.add(vec2(id.mul(5), id.mul(9))), 1.7), j = max(lines(s.x.add(0.003), 0.006, wide.x.div(1.25)), lines(s.y.add(0.0015), 0.003, wide.y.div(2.5))), t = abs(fract(s).sub(0.5)).mul(vec2(1.25, 2.5)), screw = smoothstep(0.007, 0.011, length(vec2(t.x.sub(0.575), fract(t.y.div(0.6)).sub(0.5).mul(0.6)))).oneMinus(); paint.assign(lin('#d9b98a').mul(g.c.mul(0.8).add(0.2)).mul(id.mul(0.12).add(0.94)).mul(j.mul(-0.75).add(1)).mul(screw.mul(-0.5).add(1))); rough.assign(g.r.mul(0.8)); coat.assign(0.1); bend.assign(g.b.mul(0.25)) })
        is(4, () => { const W = 0.064, t = q.x.div(W), f = fract(t), id = hash(vec2(floor(t), 4)), g = skinAt(OAK, q.add(vec2(id.mul(7), id.mul(4))), 0.9), on = lines(t.add(0.02), 0.72, wide.x.div(W)), near = smoothstep(0.2, 0.6, wide.x.div(W)).oneMinus(); paint.assign(mix(vec3(0.008), lin('#443026').mul(g.c).mul(id.mul(0.3).add(0.85)), on)); rough.assign(g.r.mul(0.7)); coat.assign(on.mul(0.2)); bend.assign(g.b.mul(0.2)); bend.x.addAssign(smoothstep(0.56, 0.7, f).sub(smoothstep(0, 0.14, f).oneMinus()).mul(0.8).mul(near)); dark.assign(on.mul(0.55).add(0.45)) })
        is(5, () => { const g = cloudy(3.6), fine = max(lines(q.x.div(0.125).add(0.02), 0.04, wide.x.div(0.125)), lines(q.y.div(0.125).add(0.02), 0.04, wide.y.div(0.125))), bold = max(lines(q.x.div(0.625).add(0.008), 0.016, wide.x.div(0.625)), lines(q.y.div(0.625).add(0.008), 0.016, wide.y.div(0.625))), P2 = q.sub(vec2(3.2, 1.7)), ring = (c, r) => smoothstep(0.004, 0.012, length(P2.sub(c)).sub(r).abs()).oneMinus(), box = (c, h) => { const d = abs(P2.sub(c)).sub(h), e = max(d.x, d.y); return smoothstep(0.004, 0.012, e.abs()).oneMinus() }, drawn = max(max(ring(vec2(0, 0), 0.42), ring(vec2(0, 0), 0.12)), max(max(box(vec2(1.35, 0.05), vec2(0.5, 0.62)), box(vec2(1.35, 0.32), vec2(0.36, 0.22))), box(vec2(-1.4, -0.2), vec2(0.62, 0.36)))); paint.assign(mix(lin('#1f4f86').mul(g.c.mul(0.35).add(0.65)), vec3(0.72, 0.84, 0.95), max(max(fine.mul(0.22), bold.mul(0.5)), drawn.mul(0.85)))); rough.assign(0.8); bend.assign(g.b.mul(0.1)) })
        is(6, () => { const g = skinAt(WOOL, q, 0.62), f = skinAt(WOOL, q.yx.add(1.3), 0.27), a = skinAt(PLASTER, q, 2.2), hue = a.c.r.mul(0.5); paint.assign(mix(mix(lin('#355a30'), lin('#6c8b44'), hue.clamp()), lin('#29442e'), smoothstep(1.1, 1.7, a.c.g).mul(0.7)).mul(g.c.g.mul(0.75).add(0.25)).mul(f.c.g.mul(0.5).add(0.5))); rough.assign(1); sheen.assign(0.7); bend.assign(g.b.add(f.b.mul(0.7)).mul(1.5)); dark.assign(g.c.g.mul(0.4).add(0.65).min(1)) })
      }
      const N = normalize(N0.add(U.mul(bend.x)).add(V.mul(bend.y))), near = light.blobbed ? light.blobShade(P, N0).toVar() : float(1), sun = float(light.stillShade).mul(float(light.nearShade)).mul(near.mul(0.6).add(0.4)).toVar(), E = light.flat(P, side).toVar()
      // painted steel is bent: its folds see the room under other angles than the wall as a whole (the air knows)
      if (!ground) { const flatN = mix(vec3(0, 0, 1), vec3(1, 0, 0), step(1.5, side)), turn = dot(N0, flatN).clamp(); E.assign(mix(E, light.air(P.add(flatN.mul(0.24)), N0), own.mul(turn.oneMinus()).mul(1.4).clamp())); E.mulAssign(mix(float(1), smoothstep(-0.07, 0, dot(P, flatN)).mul(0.22).add(0.78), own)) }
      const hem = ground ? texture(contact.map, P.xz.div(contact.size)).r : float(1), lit = E.mul(near).mul(dark).mul(hem)
      return light.finish(light.shade({ albedo: paint.clamp(0, 0.93), normal: N, rough, metal, coat, coatRough: float(0.13), coatNormal: ground ? normalize(mix(N0, N, 0.4)) : null, coatSunRough: float(0.24), light: lit, sun: ground ? sun.mul(hem.mul(0.7).add(0.3)) : sun, sheen: mix(paint, vec3(1), 0.25).mul(sheen).mul(0.8), shine: hem.mul(0.7).add(0.3) }))
    })(); return m
  }
  return { floor: material(true), walls: material(false) }
}
// ---- the ground under the thing in one's hand: green, red where it would leave the room, gold as long as it is not bought. On the floor, or on the wall for what hangs
export function plate() {
  const size = uniform(new T.Vector2(1, 1)), tone = uniform(new T.Color()), show = uniform(0), g = new T.BufferGeometry(), at = new T.BufferAttribute(new Float32Array(12), 3), uv = new T.BufferAttribute(new Float32Array(8), 2); g.setAttribute('position', at); g.setAttribute('uv', uv); g.setIndex([0, 1, 2, 2, 1, 3])
  const m = Object.assign(new T.NodeMaterial(), { name: 'home plate', transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }), p = varying(attribute('uv', 'vec2'))
  m.fragmentNode = Fn(() => { const r = float(0.12), q = abs(p).sub(size.mul(0.5)).add(r), d = length(q.max(0)).add(min(max(q.x, q.y), 0)).sub(r).toVar(), a = max(abs(dFdx(d)), abs(dFdy(d))).add(0.002), k = smoothstep(a, a.negate(), d).mul(0.3).add(smoothstep(a.add(0.022), 0.022, abs(d.add(0.024))).mul(0.65)).mul(show); return vec4(tone.mul(k), k) })()
  const mesh = new T.Mesh(g, m), TONE = { yes: new T.Color('#3f9a57'), no: new T.Color('#d3402a'), new: new T.Color('#e0a23a') }; Object.assign(mesh, { name: 'plate', frustumCulled: false, visible: false, renderOrder: 3 })
  // under this piece, or away
  mesh.under = (piece, kind) => {
    show.value += ((piece ? 1 : 0) - show.value) * 0.25; mesh.visible = show.value > 0.02; if (!piece) return; const { lo, hi } = piece.thing, wall = piece.on === 'wall', [x, z] = [piece.at[0], piece.at[2]], c = Math.cos(piece.turn), s = Math.sin(piece.turn), b = wall ? lo[1] : lo[2], t = wall ? hi[1] : hi[2], w = hi[0] - lo[0] + 0.16, h = t - b + 0.16; tone.value.lerp(TONE[kind], 0.4); size.value.set(w, h)
    for (let i = 0; i < 4; i++) { const u = i & 1 ? 0.5 : -0.5, v = i & 2 ? 0.5 : -0.5, a = (lo[0] + hi[0]) / 2 + u * w, q = (b + t) / 2 + v * h, f = wall ? 0.012 : q; at.setXYZ(i, x + a * c + f * s, wall ? q : 0.014, z + f * c - a * s); uv.setXY(i, u * w, v * h) } at.needsUpdate = uv.needsUpdate = true
  }; return mesh
}
// how high the clouds are, 0 to 1, on a square that repeats itself: large soft hills with round heaps on them, and smaller ones on those
function hills(n = 512) {
  const H = (x, y, s) => { const a = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return a - Math.floor(a) }, noise = (u, v, p, s) => { const x = u * p, y = v * p, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), at = (m, k) => H((m + p) % p, (k + p) % p, s); return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b }
  const all = new Float32Array(n * n); let lo = 9, hi = -9; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = i / n, v = j / n, base = noise(u, v, 5, 1) * 0.62 + noise(u, v, 10, 2) * 0.38; let h = base * 1.15, k = 0.3; for (let o = 0; o < 5; o++) { const q = 1 - Math.abs(noise(u, v, 16 << o, 3 + o) * 2 - 1); h += k * q * (0.35 + 0.65 * base); k *= 0.5 } all[j * n + i] = h; if (h < lo) lo = h; if (h > hi) hi = h }
  const data = new Uint16Array(n * n); for (let i = 0; i < data.length; i++) data[i] = T.DataUtils.toHalfFloat((all[i] - lo) / (hi - lo)); return Object.assign(new T.DataTexture(data, n, n, T.RedFormat, T.HalfFloatType), { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, unpackAlignment: 1, needsUpdate: true })
}
let clouds = null // (they are the same over there for everybody, and take a fifth of a second)
// ---- what is around the room. sky: { top, low, ground, above, side } as uniforms
export function around({ light, sky, time, size, kind }) {
  const stars = d => { const g = d.mul(90), c = floor(g), h = hash(c.xy.add(c.z.mul(17.3))), p = vec3(hash(c.xy.add(3)), hash(c.yz.add(7)), hash(c.xz.add(11))).mul(0.6).add(0.2), r = length(fract(g).sub(p)); return step(0.985, h).mul(smoothstep(0.02, 0.16, r).oneMinus()).mul(h.sub(0.985).mul(60)) }
  const air = d => { const up = d.y.max(0), toSun = dot(d, light.to).clamp(0, 1); return mix(sky.low, sky.top, pow(up.min(1), 0.55)).add(light.sun.mul(pow(toSun, 24)).mul(0.09)).add(stars(d).mul(sky.night).mul(smoothstep(0.05, 0.4, d.y)).mul(0.6)) }
  const dome = new T.NodeMaterial(); Object.assign(dome, { name: 'home sky', side: T.BackSide, depthWrite: false }); dome.fragmentNode = Fn(() => { const d = normalize(positionWorld.sub(cameraPosition)); return kind === 'clouds' ? sea(d) : vec4(squash(air(d)), 180) })()
  // the sea of clouds under The Cloud: hills that a ray walks into until it is under them. TOP and LOW: between which heights they are; WIDE: after so many metres they repeat
  const TOP = -1.1, LOW = -8.6, WIDE = 64, heaps = kind === 'clouds' ? clouds ??= hills() : null, high = (p, l) => texture(heaps, p.add(vec2(time.mul(0.11), time.mul(0.045))).div(WIDE)).level(l).r
  const sea = d => {
    const C = cameraPosition, down = d.y.min(-0.012), t0 = float(TOP).sub(C.y).div(down).max(0), t1 = float(LOW).sub(C.y).div(down).min(t0.add(90)), n = phone ? 18 : 34, step_ = t1.sub(t0).div(n), t = t0.add(step_.mul(hash(d.xy.mul(917).add(d.z)).mul(0.6))).toVar(), was = float(1).toVar(), hit = t1.toVar(), found = float(0).toVar(), deep = LOW - TOP
    Loop({ start: int(0), end: int(n) }, () => { If(found.lessThan(0.5), () => { const p = C.add(d.mul(t)), over = p.y.sub(TOP).div(deep).oneMinus().sub(high(p.xz, t.mul(0.022).min(4))).toVar(); If(over.lessThan(0), () => { found.assign(1); hit.assign(t.sub(step_.mul(over.negate().div(was.sub(over).max(1e-4))))) }); was.assign(over); t.addAssign(step_) }) })
    const P = C.add(d.mul(hit)).toVar(), l = hit.mul(0.022).min(4), e = float(0.34).add(hit.mul(0.004)), h = high(P.xz, l).toVar(), k = float(-deep).div(e), N = normalize(vec3(h.sub(high(P.xz.add(vec2(e, 0)), l)).mul(k), 1, h.sub(high(P.xz.add(vec2(0, e)), l)).mul(k))), L = light.to, flat = L.xz.div(L.y), up = s => h.add(float(s).div(-deep)), shade = smoothstep(-0.06, 0.10, max(high(P.xz.add(flat.mul(0.7)), l).sub(up(0.7)), high(P.xz.add(flat.mul(1.9)), l.add(1)).sub(up(1.9)))).oneMinus()
    // the platform throws its shadow on them
    const q = P.xz.add(flat.mul(P.y.negate())), c = vec2(size.wide / 2, size.deep / 2), off = abs(q.sub(c)).sub(c), roof = smoothstep(-0.6, 1.7, max(off.x, off.y)), sun = dot(N, L).mul(0.62).add(0.38).clamp().mul(shade).mul(roof), V = d.negate(), rim = pow(dot(N, V).clamp(0, 1).oneMinus(), 3).mul(dot(d, L).mul(0.5).add(0.5)), body = mix(sky.shade, sky.ground, sun.add(h.mul(0.3)).sub(0.08).clamp()).add(light.sun.mul(rim).mul(0.10)).mul(h.mul(0.42).add(0.70)), far = smoothstep(26, 88, hit).max(smoothstep(-0.16, -0.03, d.y))
    return vec4(squash(mix(body, air(vec3(d.x, d.y.max(0), d.z)), far)), hit)
  }
  // the ground: calm, and it ends in the sky. Dark where the room stands on it
  const ground = new T.NodeMaterial(); ground.name = 'home ground'; ground.fragmentNode = Fn(() => {
    const P = positionWorld, c = vec2(size.wide / 2, size.deep / 2), d = abs(P.xz.sub(c)).sub(vec2(size.wide / 2 + 0.17, size.deep / 2 + 0.17)), off = length(d.max(0)).add(min(max(d.x, d.y), 0)), far = length(P.xz.sub(c)), sun = float(light.stillShade).mul(float(light.nearShade)), hem = exp(off.max(0).mul(-1.7)).mul(0.62).oneMinus()
    const line = kind === 'yard' ? smoothstep(0.055, 0.075, abs(max(d.x, d.y).sub(0.95))).oneMinus().mul(0.85) : float(0), worn = hash(floor(P.xz.mul(90))).mul(0.05).add(0.975), paint = mix(sky.ground, vec3(0.9, 0.6, 0.16), line).mul(worn), lit = sky.above.mul(0.62).add(sky.side.mul(0.4)).mul(hem).add(light.sun.mul(light.to.y).mul(sun)), land = paint.mul(lit).mul(light.exposure), V = normalize(P.sub(cameraPosition))
    return vec4(squash(mix(land, air(vec3(V.x, 0.0, V.z)), smoothstep(size.wide * 0.9, size.wide * 2.6, far))), length(P.sub(cameraPosition)).add(1))
  })()
  return { dome, ground }
}
export { sqrt, PI, LINEN }
