// SPDX-License-Identifier: Apache-2.0
// built.js: what craft.js and plants.js made, as the eye sees it: real wood, varnish, brass and cloth, petals the sun shines
// through, the traced light on every corner, live sun shadows, and a polished floor that mirrors the room.
//   const world = await raise(stage, 'glass', build)      // build: the function of public/glass/build.js
//   scene.add(world.group); world.mix('sky', 1); world.mix('lamps', 0.6, [1, 0.8, 0.6]); world.mix('sun', 1)
//   world.bloom(zone, 0.4)                                // plants of a zone (0 to 7) are 40 % grown
//   world.update(dt, camera)                              // every frame, before the picture (draws the mirror)
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, clamp, cross, dFdx, dFdy, dot, faceDirection, float, floor, inverseSqrt, log2, max, min, mix, normalize, positionGeometry, positionWorld, pow, reflect as bounce, screenUV, select, smoothstep, step, texture, uv, varying, vec2, vec3, vec4, length } from 'three/tsl'
import { uniform, uniformArray } from './uniform.js'
import { chain, keep, soft } from './few.js'
import { ask, json, once, phone, skin } from './load.js'
import { STILL, squash, unsquash } from './light.js'
import { readAir, readCorners } from '../office/light-pack.js'
import { sway } from './room.js'
import { weave } from './weave.js'
export const MIRROR = 6 // the layer of what the floor mirrors

// ---- the pictures of real things, all in one stack: pattern (its mean is 1) with roughness, and relief
// (parquet and ply have a number in engine/craft.js, but no club uses them: oak lies in their place)
const kinds = [['oak', 'oak', 0.55], ['oak', 'oak', 0.42], ['oak', 'oak', 0.8], ['plaster', 'plaster', 0.5], [null, 'linen', 0.9], [null, 'boucle', 0.8], ['plaster', 'soil', 0.8], ['bark', 'bark', 1.1]]
let stack
export async function skins(renderer) {
  if (stack) return stack
  const size = phone ? 512 : 1024, got = new Map(), own = k => got.get(k) ?? got.set(k, skin(k, { srgb: !k.endsWith('bump'), repeat: true })).get(k), all = await Promise.all(kinds.map(async ([m, b]) => [m && await own(m), await own(b + '-bump')]))
  const make = () => { const r = new T.RenderTarget(size, size, { depth: kinds.length, type: T.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), t = r.texture; t.isArrayTexture = true; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = phone ? 4 : 12; return r }
  const A = make(), B = make(), was = renderer.getRenderTarget()
  // one shader draws all of them; `what`: pattern or relief, `has`: whether there is a colour picture
  const at = vec2(screenUV.x, screenUV.y), M = texture(all[0][0], at), B0 = texture(all[0][1], at), M1 = texture(all[0][0], vec2(0.5)).level(12), B1 = texture(all[0][1], vec2(0.5)).level(12), what = uniform(0), has = uniform(0), mat = new T.NodeMaterial(), quad = new T.QuadMesh(mat)
  mat.fragmentNode = Fn(() => { const m = M.rgb.div(M1.rgb.max(0.01)), b = vec3(B0.b.div(B1.b.max(0.05)).mul(0.6).add(0.4)), c = mix(b, m, has); return mix(vec4(c.div(4).clamp().sqrt(), B0.b), vec4(B0.rgb, 1), what) })()
  all.forEach(([m, b], i) => { for (const [target, w] of [[A, 0], [B, 1]]) { what.value = w; has.value = m ? 1 : 0; M.value = M1.value = m ?? all[0][0]; B0.value = B1.value = b; renderer.setRenderTarget(target, i); quad.render(renderer) } }); mat.dispose()
  renderer.setRenderTarget(was); for (const p of got.values()) (await p).dispose()
  return stack = { pattern: A.texture, relief: B.texture }
}
const bytesOf = (a, f = x => x) => { const o = new Uint8Array(a.length); for (let i = 0; i < o.length; i++) o[i] = Math.round(Math.min(1, Math.max(0, f(a[i], i))) * 255); return o }
// One set of corners, cut into cells: what is out of sight is not drawn.
// Every piece costs script time in every picture (the mirror, the shadows, the giant world), so there are only a few:
// about nine over the whole width, unless the caller wants another size.
function cells(S, shared, material, cell, name) {
  if (!cell) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < S.pos.length; i += 3) { a = Math.min(a, S.pos[i]); b = Math.max(b, S.pos[i]); c = Math.min(c, S.pos[i + 2]); d = Math.max(d, S.pos[i + 2]) } cell = Math.max(4, b - a, d - c) / 2.98 }
  const lists = new Map(), { idx, pos, levels = [[0, idx.length]] } = S; levels.forEach(([from, many], n) => { for (let i = from; i < from + many; i += 3) { const v = idx[i] * 3, k = `${Math.round(pos[v] / cell)} ${Math.round(pos[v + 2] / cell)}`; let l = lists.get(k); if (!l) lists.set(k, l = levels.map(() => [])); l[n].push(idx[i], idx[i + 1], idx[i + 2]) } })
  const group = new T.Group(); group.name = name
  for (const l of lists.values()) { const g = new T.BufferGeometry(), all = chain(l), list = all.idx; for (const [k, a] of Object.entries(shared)) g.setAttribute(k, a); g.setIndex(new T.BufferAttribute(list, 1)); const b = new T.Box3(), p = new T.Vector3(); for (const v of list) b.expandByPoint(p.set(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2])); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new T.Sphere()); g.boundingSphere.radius += 0.1; const m = new T.Mesh(g, material); m.name = name; m.matrixAutoUpdate = false; if (S.levels) { g.levels = all.levels; m.onBeforeRender = soft } group.add(m) }
  return group
}
const attributes = (S, count, sides, parts, raw, extra) => {
  const nrm = new Int8Array(count * 4); for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) nrm[i * 4 + k] = Math.round(S.nrm[i * 3 + k] * 127)
  const both = new T.InterleavedBuffer(raw, sides * parts * 4), a = { position: new T.BufferAttribute(Float32Array.from(S.pos), 3), normal: new T.BufferAttribute(nrm, 4, true), tint: new T.BufferAttribute(bytesOf(S.col, (x, i) => i % 4 === 3 ? x : Math.sqrt(x)), 4, true), uv: new T.BufferAttribute(Float32Array.from(S.uv), 2), ...extra }
  for (let s = 0; s < sides; s++) for (let k = 0; k < parts; k++) a[`bake${s}${k}`] = new T.InterleavedBufferAttribute(both, 4, (s * parts + k) * 4, true)
  return a
}
// what tools/small-light.mjs told as differences, as colours again
const joined = l => { const all = new Uint8Array(l.reduce((n, b) => n + b.byteLength, 0)); let at = 0; for (const b of l) { all.set(new Uint8Array(b), at); at += b.byteLength } return all }
const unfold = (raw, s, sides, parts) => { const to = new Uint8Array(s.count * sides * parts * 4); readCorners(raw, s.from, s.count, sides, parts, {}, to); return to }
// The same for a world that mixes its light itself (soccer/world.js): the whole file again, as the bake wrote it.
export async function traced(name) {
  const file = `light/${name}${phone ? '-small' : ''}`, [info, ...l] = await Promise.all([json(file + '.json'), ...[1, 2, 3].map(n => once(`${file}-${n}.bin`))]); if (info.packed !== 3) throw Error('the light is as the bake made it: run tools/small-light.mjs')
  const told = joined(l), K = info.parts.length, { n } = info.grid, many = s => s.name === 'air' ? n[0] * n[1] * n[2] * 6 * K * 4 : s.count * s.sides * K * 4, all = new Uint8Array(info.sets.reduce((a, s) => a + many(s), 0)); let at = 0
  const sets = info.sets.map(s => {
    const o = { ...s, from: at }; if (s.name !== 'air') readCorners(told, s.from, s.count, s.sides, K, {}, all, at)
    else for (let k = 0, q = s.from; k < K; k++) { const [out, end] = readAir(told, q, n[0], n[1] * 6, n[2], n[0], n[1], {}); q = end; for (let y = 0; y < n[1]; y++) for (let z = 0; z < n[2]; z++) for (let x = 0; x < n[0]; x++) for (let d = 0; d < 6; d++) { const a = at + ((((y * n[2] + z) * n[0] + x) * 6 + d) * K + k) * 4, b = ((z * n[1] * 6 + y + d * n[1]) * n[0] + x) * 4; for (let c = 0; c < 4; c++) all[a + c] = out[b + c] } }
    at += many(s); return o
  }); return [{ ...info, sets }, all.buffer]
}
export async function raise(stage, name, build, { cell = 0, mirror = !phone && !ask.has('plain'), wet = 0.9, glare = [1, 0.16, 0], few = null } = {}) { // few: for each set the lists of few.js. glare: how strong and how wide the low sun shines in the lacquer of the floor; how much full sun on it is held back, so that the wood keeps its pattern
  const { light } = stage, renderer = stage.picture.renderer, made = build({ fine: phone ? 0.5 : 1 }), pictures = await skins(renderer); let info = null, raw = null; for (const [set, lists] of Object.entries(few ?? {})) made.sets[set] = keep(made.sets[set], lists)
  try { let l; [info, ...l] = await Promise.all([json(`light/${name}${phone ? '-small' : ''}.json`), ...[1, 2, 3].map(n => once(`light/${name}${phone ? '-small' : ''}-${n}.bin`))]); raw = joined(l); for (const s of info.sets) if (s.name !== 'air' && made.sets[s.name]?.pos.length / 3 !== s.count) throw Error(`the light of "${s.name}" belongs to an older room: run the bake of this world`); if (info.packed !== 3) throw Error('the light is as the bake made it: run tools/small-light.mjs') } catch (e) { console.warn('no traced light yet:', e.message); info = null }
  const world = { group: new T.Group(), made, info, parts: {}, meshes: {} }, plan = info ?? { parts: made.light.parts.map(p => ({ name: p.name, top: 1, to: p.sun, sun: p.colour })), grid: made.light.grid }, K = plan.parts.length
  // ---- the parts of the light, each with its own strength and colour
  const weights = plan.parts.map(p => world.parts[p.name] = uniform(new T.Vector3(1, 1, 1))), tops = plan.parts.map(p => p.top)
  if (info) {
    const { n } = info.grid, air = info.sets.find(s => s.name === 'air'); let at = air.from; const told = raw
    light.hours = info.parts.map(p => { const [out, end] = readAir(told, at, n[0], n[1] * 6, n[2], n[0], n[1], {}); at = end; const t = new T.Data3DTexture(out, n[0], n[1] * 6, n[2]); Object.assign(t, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1, needsUpdate: true }); return { name: p.name, grid: info.grid, air: t, gain: uniform(p.top) } })
    light.weights = weights
  }
  const sun = plan.parts.find(p => p.sun); if (sun) light.sunFrom(sun.to, sun.sun)
  world.mix = (part, strong, tint = [1, 1, 1]) => { world.parts[part].value.set(...tint).multiplyScalar(strong); if (sun && part === sun.name) light.sun.value.set(...sun.sun).multiply(world.parts[part].value) }
  const traced = side => plan.parts.map((p, k) => { const c = attribute(`bake${side}${k}`, 'vec4').rgb; return c.mul(c).mul(tops[k]).mul(weights[k]) }).reduce((a, b) => a.add(b)).mul(light.fill)
  const openTo = side => attribute(`bake${side}0`, 'vec4').a
  // ---- the mirror in the floor
  const ground = made.floor ?? 0, look = world.mirror = mirror && made.sets.floor ? new Below(stage, ground) : null
  // ---- wood, brass, cloth, plaster
  const solid = floorToo => {
    const m = new T.NodeMaterial(); m.shadowSide = T.DoubleSide; const tint = varying(attribute('tint', 'vec4')), surf = varying(attribute('surf', 'vec4')), Ng = varying(attribute('normal', 'vec4').xyz), E = varying(traced(0)), open = varying(openTo(0)), at = varying(attribute('uv', 'vec2'))
    m.fragmentNode = Fn(() => {
      const P = positionWorld, N0 = normalize(Ng), kind = floor(surf.x.mul(15).add(0.5)), has = step(0.5, kind).mul(step(kind, kinds.length + 0.5)), layer = kind.sub(1).clamp(0, kinds.length - 1).toInt(), a = texture(pictures.pattern, at).depth(layer), b = texture(pictures.relief, at).depth(layer), deep = kinds.reduce((q, k, i) => mix(q, float(k[2]), step(i + 0.5, kind)), float(0)).mul(has)
      const px = dFdx(P), py = dFdy(P), ux = dFdx(at), uy = dFdy(at), p1 = cross(py, N0), p2 = cross(N0, px), X = p1.mul(ux.x).add(p2.mul(uy.x)), Y = p1.mul(ux.y).add(p2.mul(uy.y)), inv = inverseSqrt(max(dot(X, X), dot(Y, Y)).max(1e-14)), d = b.rg.mul(2).sub(1).mul(deep), N = normalize(N0.add(X.mul(inv).mul(d.x)).add(Y.mul(inv).mul(d.y)))
      const paint = tint.rgb.mul(tint.rgb).mul(mix(vec3(1), a.rgb.mul(a.rgb).mul(4), has)).min(0.95), glows = step(14.5, kind), rough = tint.a.mul(mix(float(1), a.a.mul(0.75).add(0.35), has))
      // what stands on something also keeps a little of the low sun away where it touches, or it seems to float
      const near = light.blobbed ? light.blobShade(P, N0).toVar() : float(1)
      const o = { albedo: paint, normal: N, rough, metal: surf.y, coat: surf.z, coatRough: float(0.16), light: E.mul(near), sun: float(light.stillShade).mul(float(light.nearShade)).mul(near.mul(0.62).add(0.38)), sheen: mix(paint, vec3(1), 0.25).mul(surf.w).mul(0.9), shine: smoothstep(0, 0.35, open).mul(0.8).add(0.2) }
      if (floorToo && look) o.coatSeen = look.seen(P, N, N0)
      if (floorToo) { o.coatNormal = normalize(mix(N0, N, 0.35)); o.coat = surf.z.mul(wet); o.coatSun = float(glare[0]); o.coatSunRough = float(glare[1]); if (glare[2]) o.sun = o.sun.mul(o.sun.mul(-glare[2]).add(1)) }
      const c = light.shade(o)
      return light.finish(mix(c, tint.rgb.mul(tint.rgb).mul(tint.a).mul(12).mul(light.lamps), glows))
    })(); return m
  }
  // ---- leaves and petals: light from both sides goes through them; they open from the point they hang on
  const zones = world.zones = uniformArray(Array.from({ length: 8 }, () => new T.Vector4(1.2, 0, 0, 0)), 'vec4'); let leaves = null
  const green = () => {
    leaves = weave(renderer); const m = new T.NodeMaterial(); m.side = m.shadowSide = T.DoubleSide
    const grow = attribute('grow', 'vec4'), more0 = attribute('more', 'vec4'), zone = zones.element(floor(more0.w.mul(15).add(0.5)).toInt()), t = clamp(zone.x.sub(grow.w).div(0.17), 0, 1), k = t.sub(1), e = k.mul(k).mul(k).mul(2.7).add(k.mul(k).mul(1.7)).add(1).mul(step(1e-4, t)), rest = grow.xyz.add(positionGeometry.sub(grow.xyz).mul(e))
    m.positionNode = rest.add(sway(rest, zone.z.add(0.55))); m.castShadowPositionNode = rest
    const spark = varying(t.mul(t.oneMinus()).mul(4).mul(zone.y)), tint = varying(attribute('tint', 'vec4')), more = varying(more0), Ng = varying(attribute('normal', 'vec4').xyz), E0 = varying(traced(0)), E1 = varying(traced(1)), open = varying(vec2(openTo(0), openTo(1))), deep = [0, 0.0016, 0.002, 0.0011, 0.0024, 0.004]
    m.fragmentNode = Fn(() => {
      const P = positionWorld, V = normalize(cameraPosition.sub(P)), face = faceDirection, L = light.to, tile = floor(more.y.mul(15).add(0.5)), thin = more.x, N0 = normalize(Ng).mul(face).toVar(), at = uv(), s = texture(leaves, at).depth(tile.toInt()).bias(float(0.6)), high = deep.reduce((a, d, i) => mix(a, float(d), step(i - 0.5, tile)), float(0))
      const dx = dFdx(at), dy = dFdy(at), px = dFdx(P), py = dFdy(P), slope = s.xy.sub(0.5).mul(vec2(128, 256)).mul(high), r1 = cross(py, N0), r2 = cross(N0, px), det = dot(px, r1), pull = r1.mul(dot(slope, dx)).add(r2.mul(dot(slope, dy))).mul(det.sign()).div(abs(det).max(1e-10)), long = length(pull), N = normalize(N0.sub(pull.mul(face).div(max(long.div(0.8), 1)))).toVar()
      const vein = s.z, paint = tint.rgb.mul(tint.rgb).mul(vein.mul(0.3).add(0.82)).mul(s.w.sub(0.5).mul(0.3).add(1)).toVar(), nl = dot(N, L), lit = smoothstep(-0.04, 0.04, dot(N0, L)), mine = mix(E1, E0, step(0, face)), his = mix(E0, E1, step(0, face)), sky = mix(open.y, open.x, step(0, face)), A = light.sun.mul(float(light.stillShade)).mul(float(light.nearShade))
      const share = thin.mul(0.5), dye = pow(paint, vec3(1.32)).mul(1.25).mul(vein.mul(-0.4).add(1.12)), ahead = pow(clamp(dot(V, L).negate(), 0, 1), 5), nv = clamp(dot(N, V), 1e-3, 1), on = clamp(nl.add(0.12).div(1.12), 0, 1).mul(lit), under = clamp(nl.negate().add(0.25).div(1.25), 0, 1).mul(lit.oneMinus())
      const c = paint.mul(share.oneMinus()).mul(mine.add(A.mul(on))).add(dye.mul(share).mul(1.7).mul(his.add(A.mul(under).mul(ahead.mul(1.5).add(1))))).toVar()
      c.addAssign(mix(paint, vec3(1), 0.35).mul(more.z).mul(pow(nv.oneMinus(), 3.2)).mul(mine.add(his).mul(0.4).add(A.mul(0.5))))
      const rough = tint.a.sub(vein.mul(0.08)).clamp(0.24, 1), H = normalize(L.add(V)), nh = clamp(dot(N, H), 0, 1), a = rough.mul(rough), turn = dot(dFdx(N), dFdx(N)).add(dot(dFdy(N), dFdy(N))).min(0.25), a2 = a.mul(a).add(turn.mul(0.6)).min(1), q = nh.mul(nh).mul(a2.sub(1)).add(1), f = float(0.04).add(pow(clamp(dot(L, H), 0, 1).oneMinus(), 5).mul(0.96))
      c.addAssign(A.mul(a2.div(q.mul(q)).mul(0.25).mul(f).mul(clamp(nl, 0, 1)).min(5))); c.addAssign(light.seen(P, bounce(V.negate(), N), rough).mul(pow(nv.oneMinus(), 4).mul(0.4).mul(rough.oneMinus()).add(0.025)).mul(smoothstep(0, 0.3, sky)))
      return light.finish(c.add(mix(paint, vec3(1, 0.85, 0.6), 0.35).mul(spark).mul(1.6)))
    })(); return m
  }
  let at = 0; const flat = (n, sides) => { const b = new Uint8Array(n * sides * K * 4).fill(150); return b }
  for (const [set, S] of Object.entries(made.sets)) {
    const n = S.pos.length / 3, sides = S.two ? 2 : 1, where = info?.sets.find(s => s.name === set), own = where ? unfold(raw, where, sides, K) : flat(n, sides)
    const extra = S.two ? { grow: new T.BufferAttribute(Float32Array.from(S.grow), 4), more: new T.BufferAttribute(bytesOf(S.more, (x, i) => i % 4 === 1 || i % 4 === 3 ? x / 15 : x), 4, true) } : { surf: new T.BufferAttribute(bytesOf(S.surf), 4, true) }
    const g = world.meshes[set] = cells(S, attributes(S, n, sides, K, own, extra), S.two ? green() : solid(set === 'floor'), cell, set)
    for (const m of g.children) { m.castShadow = set !== 'floor' && S.shadow !== false; m.layers.enable(STILL); if (set !== 'floor') m.layers.enable(MIRROR) } world.group.add(g); at += n
  }
  // how far the plants of a zone are: 0 nothing, 1 all of it open. glow: they shine while they open.
  world.bloom = (zone, far, glow = 0) => { const z = zones.array[zone], to = far * 1.2; if (Math.abs(z.x - to) > 1e-4) { z.x = to; world.changed = 2 } z.y = glow }
  world.update = (dt, camera) => { if (world.changed) { world.changed--; light.still.shadow.needsUpdate = true } if (!stage.saving || stage.oddFrame) look?.update(camera) }
  return world
}
// Glass: what it mirrors, and frost that creeps in from the edges. uv: 0 to 1 across each pane; tint alpha: how old and uneven.
export function glass(light, { frost = null, tint = [0.75, 0.9, 0.86] } = {}) {
  const m = new T.NodeMaterial(), N0 = varying(attribute('normal', 'vec3')); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
  m.fragmentNode = Fn(() => { const P = positionWorld, V = normalize(cameraPosition.sub(P)), N = normalize(N0).mul(faceDirection), nv = dot(N, V).clamp(), f = nv.oneMinus().pow(5).mul(0.9).add(0.05), R = N.mul(nv.mul(2)).sub(V), shine = light.seen(P, R, float(0.05)).mul(f), ice = frost ? frost(uv(), P) : null, c = squash(shine.mul(light.exposure)), a = f.mul(0.7).add(0.03); if (!ice) return vec4(c.add(vec3(...tint).mul(0.004)), a); const day = light.air(P, N).add(light.air(P, N.negate())).mul(0.42).add(light.sun.mul(float(light.stillShade)).mul(abs(dot(N, light.to))).mul(0.3)), cold = squash(ice.rgb.mul(day).mul(light.exposure)); return vec4(mix(c, cold, ice.a), mix(a, float(0.96), ice.a)) })()
  return m
}
// The room upside down, for a polished floor at height y.
class Below {
  constructor(stage, y) { this.stage = stage; this.y = y; this.eye = new T.PerspectiveCamera(); this.eye.layers.set(MIRROR); this.eye.matrixAutoUpdate = this.eye.matrixWorldAutoUpdate = false; this.target = new T.RenderTarget(4, 4, { type: T.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }); this.high = uniform(540); this.size = new T.Vector2() }
  seen(P, N, N0) {
    const t = this.target.texture, { light } = this.stage, at = vec2(screenUV.x.oneMinus(), screenUV.y), far = length(P.sub(cameraPosition)), there = texture(t, at).level(2).a.sub(1).max(far), dz = there.sub(far), bend = N.sub(N0).xz.mul(dz.div(there)).mul(0.22), wide = dz.div(there).mul(this.high).mul(0.028), lod = log2(wide.add(1)).min(6), e = lod.exp2().mul(0.35).div(this.high), q = at.add(vec2(bend.x.negate(), bend.y)), tap = (x, y) => unsquash(texture(t, q.add(vec2(x, y).mul(e))).level(lod).rgb)
    return tap(1, 0.4).add(tap(-0.4, 1)).add(tap(-1, -0.4)).add(tap(0.4, -1)).mul(0.25).div(light.exposure)
  }
  update(camera) {
    const { renderer } = this.stage.picture, { eye, y: h } = this, s = renderer.getDrawingBufferSize(this.size), w = Math.max(8, Math.round(s.x * 0.5 / 8) * 8), t = Math.max(8, Math.round(s.y * 0.5 / 8) * 8); if (this.target.width !== w || this.target.height !== t) { this.target.setSize(w, t); this.high.value = t }
    const x = new T.Vector3(), y = new T.Vector3(), z = new T.Vector3(); camera.updateMatrixWorld(); camera.matrixWorld.extractBasis(x, y, z); for (const v of [x, y, z]) v.y *= -1; x.negate(); const c = camera.position
    eye.matrixWorld.makeBasis(x, y, z).setPosition(c.x, 2 * h - c.y, c.z); eye.matrixWorldInverse.copy(eye.matrixWorld).invert(); eye.position.setFromMatrixPosition(eye.matrixWorld); eye.projectionMatrix.copy(camera.projectionMatrix); eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse); eye.near = camera.near; eye.far = camera.far
    const was = renderer.getRenderTarget(); renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(this.target); renderer.render(this.stage.scene, eye); renderer.setRenderTarget(was)
  }
}
export const mirrored = (...objects) => { for (const o of objects) o.traverse(c => c.layers.enable(MIRROR)) }
