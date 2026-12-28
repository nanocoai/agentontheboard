// The rooms: what the converter packed, with the traced light on it.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cross, dot, faceDirection, float, fwidth, mix, normalize, positionLocal, positionWorld, sin, smoothstep, texture, time, transformNormal, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from './uniform.js'
import { geometry, json, pack, phone, picture } from './load.js'
import { STILL, lum, squash } from './light.js'

// How each paint behaves. map, bump: pictures. r: roughness (times the picture's). coat: a layer of varnish. back: light shines through.
const paints = {
  floor: { map: 'floor', bump: 'parquet', r: 0.62, deep: 0.55, coat: 0.55, coatRough: 0.2 },
  parquet: { map: 'parquet', bump: 'parquet', r: 0.62, deep: 0.45, coat: 0.6, coatRough: 0.17, tint: [1.43, 1.22, 1.13] },
  wood: { map: 'oak', bump: 'oak', r: 0.8, deep: 0.55, coat: 0.32, coatRough: 0.24, tint: [1.2, 1.12, 1.0] },
  wall: { map: 'plaster', bump: 'plaster', r: 1, deep: 0.5, tint: [1.45, 1.45, 1.45] },
  ply: { map: 'ply', bump: 'ply', r: 1, deep: 0.8, tint: [1.12, 1.06, 0.98] },
  soil: { map: 'soil', bump: 'soil', r: 1, deep: 1 }, bark: { map: 'bark', bump: 'bark', r: 1, deep: 1 },
  grass: { map: 'grass', bump: 'grass', r: 1, deep: 0.8 },
  linen: { bump: 'linen', r: 1, deep: 1, sheen: [0.5, 0.5, 0.5] }, fabric: { bump: 'boucle', r: 1, deep: 0.8, sheen: [0.55, 0.52, 0.5] },
  paper: { map: 'art', r: 0.85 }, board: { r: 0.2, colour: [0.955, 0.98, 0.98] },
  trim: { r: 0.42 }, paint: { r: 0.48 }, gloss: { r: 0.3, coat: 0.5, coatRough: 0.12 }, metal: { r: 0.27, metal: 0.85 }, garden: { r: 0.55, wind: 1 },
  petal: { r: 0.62, back: 0.75, wind: 1, two: 1 }, silk: { r: 0.5, back: 0.8, wind: 1, two: 1, sheen: [0.25, 0.22, 0.25] }, stem: { r: 0.55, back: 0.35, wind: 1, two: 1 }, bud: { r: 0.36, back: 0.5, wind: 1, two: 1, glow: [0.16, 0.1, 0.05] },
  leaf_core: { r: 0.9, wind: 1 }, blossom_core: { r: 0.9, wind: 1 }, leaf_cards: { map: 'leaves', r: 0.75, back: 0.9, wind: 1, two: 1, cut: 1 }, blossom_cards: { map: 'blossom', r: 0.8, back: 0.8, wind: 1, two: 1, cut: 1 },
  bird: { r: 0.6 }, fur: { r: 0.95, sheen: [0.6, 0.6, 0.6] },
  lampglow: { lamp: [3.4, 2.5, 1.45] }, bulb: { lamp: [5.5, 4, 2.1] }, nectar: { lamp: [1.6, 1.05, 0.5], always: 0.5 }
}
const skip = new Set(['shade', 'glow'])
const maps = new Map(), photo = (name, options) => { if (!maps.has(name)) maps.set(name, picture(`skin/${name}.webp`, options)); return maps.get(name) }
// Air that moves: slow, wide, and never quite the same twice. The same for a stem and its flower, because it only asks where they are.
export const gust = uniform(1)
export const sway = (p, still = 1) => { const t = time, a = sin(t.mul(0.83).add(p.x.mul(0.9)).add(p.z.mul(0.6))), b = sin(t.mul(1.37).sub(p.z.mul(1.7)).add(p.y.mul(1.1))), c = sin(t.mul(2.9).add(p.x.mul(3.1)).sub(p.y.mul(2.3))), d = sin(t.mul(0.31).add(p.x.mul(0.25))).mul(0.5).add(0.6); return vec3(a.mul(0.011).add(c.mul(0.0035)), b.mul(0.005), b.mul(0.009).add(c.mul(0.003))).mul(d).mul(gust).mul(still) }

export async function loadRoom(name, light, { parquet = false, without = [], tint = {} } = {}) {
  const [book, file] = await Promise.all([json(`rooms/${name}.json`), pack(`rooms/${name}.bin`)]), group = new T.Group(), parts = {}
  group.name = name
  // which corners of the traced light belong to which part
  const from = {}; let at = 0; for (const c of light.hours[0].corners) { from[c.id] = [at, c.count]; at += c.count }
  await Promise.all(book.meshes.map(async m => {
    if (skip.has(m.mat) || without.includes(m.id)) return
    const paint = paints[m.mat === 'floor' && parquet ? 'parquet' : m.mat] ?? {}, hidden = m.group === 'Hidden', of = r => [...r, m.vertices], order = file.order(phone && m.few ? m.few : m.idx), attributes = { position: [file.places(m, of(m.pos)), 3], normal: [file.corners(of(m.nrm), Int8Array), 4, true] }
    if (m.uv) attributes.uv = [file.corners(of(m.uv), Float32Array), 2]
    if (m.tan && paint.bump) attributes.along = [file.corners(of(m.tan), Int8Array), 4, true]
    if (m.uv2) attributes.place = [file.corners(of(m.uv2), Uint16Array), 2, true]
    if (m.col) attributes.tint = [file.corners(of(m.col), Uint8Array), 4, true]
    const mine = from[m.id]
    if (!m.uv2 && mine) light.hours.forEach((h, i) => { attributes['bake' + i] = [new Uint8Array(h.raw, mine[0] * 4, mine[1] * 4), 4, true] })
    const g = geometry(attributes, order), glass = m.mat === 'glass'
    const material = hidden ? new T.MeshBasicNodeMaterial() : glass ? pane(light) : paint.lamp ? bulb(light, paint) : await surface(light, paint, m, tint[m.id] ?? tint[m.mat])
    const mesh = parts[m.id] = new T.Mesh(g, material)
    mesh.name = m.id; mesh.matrixAutoUpdate = false
    if (hidden) mesh.layers.set(STILL)
    else if (!glass && !paint.lamp) mesh.layers.enable(STILL)
    mesh.castShadow = hidden || (!glass && !paint.lamp); if (glass) mesh.renderOrder = 5
    group.add(mesh)
  }))
  return { group, parts, lights: book.lights, glows: book.glows }
}
async function surface(light, paint, m, tint) {
  const [map, bump] = await Promise.all([paint.map ? photo(paint.map, { srgb: true, repeat: paint.map !== 'art' }) : null, paint.bump ? photo(paint.bump + '-bump', { repeat: true }) : null]), material = new T.NodeMaterial()
  material.side = paint.two ? T.DoubleSide : T.FrontSide; material.shadowSide = T.DoubleSide
  const N0 = varying(normalize(transformNormal(attribute('normal', 'vec3')))), along = bump && m.tan ? varying(attribute('along', 'vec4')) : null
  const dye = m.col ? varying(attribute('tint', 'vec4').rgb.pow(2.2)) : vec3(...(paint.colour ?? [1, 1, 1])), traced = m.uv2 ? null : light.corner(), tracedSun = m.uv2 ? null : light.cornerSun()
  if (paint.wind) material.positionNode = positionLocal.add(sway(positionLocal))
  if (paint.cut) { material.alphaToCoverage = true; material.maskShadowNode = texture(map, uv()).a.greaterThan(0.45) }
  material.fragmentNode = Fn(() => {
    let albedo = dye, rough = float(paint.r ?? 0.5), cover = null, N = normalize(N0)
    if (map) { const c = texture(map, uv()); albedo = albedo.mul(c.rgb); if (paint.cut) cover = c.a.sub(0.45).div(fwidth(c.a).max(0.004)).add(0.5).clamp() }
    if (paint.tint) albedo = albedo.mul(vec3(...paint.tint)); if (tint) albedo = albedo.mul(vec3(...tint))
    if (bump) {
      const b = texture(bump, uv()); rough = rough.mul(b.b.mul(0.75).add(0.25))
      if (along) { const x = normalize(along.xyz.sub(N.mul(dot(N, along.xyz)))), y = cross(N, x).mul(along.w), d = b.rg.mul(2).sub(1).mul(paint.deep); N = normalize(N.add(x.mul(d.x)).add(y.mul(d.y))) }
    }
    if (paint.two && !paint.cut) N = N.mul(faceDirection)
    const at = m.uv2 ? varying(attribute('place', 'vec2')) : null, P = positionWorld, near = float(light.nearShade)
    const o = { albedo: albedo.min(0.95), normal: N, rough, metal: paint.metal ? float(paint.metal) : undefined, light: (at ? light.map(at) : traced).mul(light.blobShade(P, normalize(N0))), sun: (at ? light.mapSun(at) : tracedSun).mul(near) }
    if (paint.coat) { o.coat = float(paint.coat); o.coatRough = float(paint.coatRough) }
    if (paint.back) o.back = float(paint.back)
    if (paint.sheen) o.sheen = vec3(...paint.sheen).mul(albedo)
    if (paint.glow) o.glow = vec3(...paint.glow).mul(albedo)
    return light.finish(light.shade(o), { cover })
  })()
  return material
}
// A lamp or a bulb: gives its own light.
function bulb(light, paint) {
  const material = new T.NodeMaterial(), N = varying(normalize(transformNormal(attribute('normal', 'vec3'))))
  material.fragmentNode = Fn(() => { const face = abs(dot(normalize(N), normalize(light.eye.sub(positionWorld)))); return light.finish(vec3(...paint.lamp).mul(light.lamps.max(paint.always ?? 0.12)).mul(face.mul(0.6).add(0.5))) })()
  return material
}
// Window glass: only what it mirrors.
function pane(light) {
  const material = new T.NodeMaterial(), N0 = varying(normalize(transformNormal(attribute('normal', 'vec3'))))
  Object.assign(material, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
  material.fragmentNode = Fn(() => { const V = normalize(light.eye.sub(positionWorld)), N = normalize(N0).mul(faceDirection), nv = dot(N, V).clamp(), f = nv.oneMinus().pow(5).mul(0.9).add(0.05), R = N.mul(nv.mul(2)).sub(V); return vec4(squash(light.seen(positionWorld, R, float(0.06)).mul(f).mul(light.exposure)), f.mul(0.6)) })()
  return material
}
export { lum }
