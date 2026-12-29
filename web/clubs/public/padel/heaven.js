// SPDX-License-Identifier: Apache-2.0
// The sky over the club, from the last red of the sun to the night to the edge of space. Clouds, stars and the coast are painted
// once; their colours follow the hour. The northern lights are worked out every frame, once for the eye and once, small, for
// everything that mirrors them. Nothing random per frame, so nothing flickers.
//   hour: 0 the sun touches the sea, 1 deep blue evening, 2 night.   power: how strong the northern lights are.
import * as T from 'three/webgpu'
import { Fn, Loop, If, int, attribute, cameraPosition, clamp, cos, dot, exp, float, floor, fract, length, log2, max, min, mix, normalize, positionGeometry, positionWorld, pow, screenUV, sin, smoothstep, sqrt, step, tanh, abs, select, texture, varying, vec2, vec3, vec4, cameraProjectionMatrix, cameraViewMatrix, screenSize } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash, unsquash } from '../engine/light.js'
import { lean, turned, unturned } from './lean.js'

const TAU = Math.PI * 2
// Real functions of the shader language: written once in a program, however often they are called. That is ten times less to build.
export const named = (name, type, inputs, f) => Fn(f).setLayout({ name, type, inputs: Object.entries(inputs).map(([name, type]) => ({ name, type })) })
const dice = p => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453))
const lattice = named('padelLattice', 'float', { p: 'vec2', n: 'float' }, ([p, n]) => { const i = floor(p).toVar(), f = fract(p).toVar(), u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar(), at = (x, y) => dice(i.add(vec2(x, y)).mod(n)); return mix(mix(at(0, 0), at(1, 0), u.x), mix(at(0, 1), at(1, 1), u.x), u.y) })
const heapOf = named('padelHeap', 'float', { q: 'vec2', n: 'float', octaves: 'int', gain: 'float' }, ([q, n, octaves, gain]) => { const s = float(0).toVar(), a = float(1).toVar(), all = float(0).toVar(), m = n.toVar(); Loop({ start: int(0), end: octaves, type: 'int', condition: '<' }, () => { s.addAssign(lattice(q.mul(m), m).mul(a)); all.addAssign(a); a.mulAssign(gain); m.mulAssign(2) }); return s.div(all) })
export const heap = (q, n, octaves, gain = 0.5) => heapOf(q, float(n), int(octaves), float(gain))
// cells: how far it is to the nearest of the scattered points and to the second nearest
export const cells = named('padelCells', 'vec2', { q: 'vec2', n: 'float' }, ([q, n]) => { const p = q.mul(n), i = floor(p).toVar(), f = fract(p).toVar(), a = float(9).toVar(), b = float(9).toVar(); Loop(9, ({ i: j }) => { const o = vec2(float(j.mod(3)), float(j.div(3))).sub(1).toVar(), c = i.add(o).mod(n).toVar(), h = fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))).mul(43758.5453)), d = length(o.add(h).sub(f)).toVar(); b.assign(min(b, max(a, d))); a.assign(min(a, d)) }); return vec2(a, b) })
// Pictures that are painted once. Their shaders are built side by side while the rest of the club is made: a shader that is asked
// for and used at once stops the whole card until it is there. `early` asks for one that is used every frame later on.
const easel = [], sheet = new T.BufferGeometry(), front = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); sheet.setAttribute('position', new T.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3))
// One picture over the whole target. (T.QuadMesh exchanges the vertex shader while it draws, so what was built ahead is never used.)
export class Sheet extends T.Mesh { constructor(material) { super(sheet, material); material.vertexNode = vec4(positionGeometry.xy, 0, 1); material.depthTest = material.depthWrite = false; this.frustumCulled = false; this.camera = front } render(renderer) { renderer.render(this, front) } }
export const early = (renderer, target, quad) => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(target); const { depth } = renderer; renderer.depth = target.depthBuffer; const made = renderer.compileAsync(quad, quad.camera); renderer.depth = depth; renderer.setRenderTarget(was); easel.push({ made }); return quad }
export async function painted(renderer) { await Promise.all(easel.map(o => o.made)); for (const { target, quad } of easel) if (target) { renderer.setRenderTarget(target); quad.render(renderer); renderer.setRenderTarget(null); quad.material.dispose() } easel.length = 0 }
export function paint(renderer, w, h, make, { type = T.HalfFloatType, repeat = true, sharp = 8 } = {}) {
  const target = new T.RenderTarget(w, h, { type, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: phone ? 4 : sharp }), material = new T.NodeMaterial()
  // (all of this before the first use: WebGL asks only once)
  if (repeat) target.texture.wrapS = T.RepeatWrapping; if (repeat === true) target.texture.wrapT = T.RepeatWrapping
  material.fragmentNode = Fn(() => make(screenUV))()
  const quad = early(renderer, target, new Sheet(material)); Object.assign(easel.at(-1), { target, quad })
  return target.texture
}
// Direction <-> place in the picture of the upper half of the sky. More room for what lies near the horizon.
const place = D => vec2(D.z.atan(D.x).div(TAU), float(1).sub(sqrt(D.y.clamp(0, 1).asin().div(Math.PI / 2))))
const towards = at => { const a = at.x.mul(TAU), up = at.y.oneMinus(), e = up.mul(up).mul(Math.PI / 2), c = e.cos(); return vec3(a.cos().mul(c), e.sin(), a.sin().mul(c)) }
const V3 = a => vec3(a.x, a.y, a.z)

export class Heaven {
  constructor(light, sun, moon) {
    this.light = light; this.sunFlat = new T.Vector3(sun[0], 0, sun[2]).normalize(); this.moon = new T.Vector3(...moon).normalize(); this.time = uniform(0)
    this.sunAt = uniform(new T.Vector3(...sun).normalize()); this.rich = uniform(0); // rich: deep colours of the first minutes of a day
    this.moonAt = uniform(this.moon.clone())
    this.hour = uniform(0); this.space = uniform(0)        // space: 1 high above the clouds, no haze at the horizon, more stars
    this.power = uniform(0); this.low = uniform(new T.Vector3(0.10, 0.95, 0.42)); this.mid = uniform(new T.Vector3(0.05, 0.62, 0.85)); this.high = uniform(new T.Vector3(0.62, 0.16, 0.85))
    this.lune = uniform(0); this.luneSize = uniform(0.118) // the moon: how bright, half as wide as this angle
    this.mistHue = uniform(new T.Vector3()); this.mistNear = uniform(new T.Vector3()); this.mistLit = uniform(new T.Vector3()); this.foggy(); this.far = null // far: the sky of a place far out (far.js) instead of this one
    this.spun = uniform(0); this.flare = uniform(1); this.whirl = uniform(0); this.deep = uniform(90); this.drift = uniform(0)
  }
  build(renderer) {
    this.renderer = renderer
    this.noise = paint(renderer, 512, 512, q => { const warp = vec2(heap(q, 3, 3), heap(q.add(vec2(0.37, 0.71)), 3, 3)).sub(0.5).mul(0.22); return vec4(heap(q.add(warp), 4, 3, 0.42), heap(q, 24, 3, 0.6), heap(q.add(vec2(0.2, 0.6)), 2, 3), heap(q.add(warp.yx).add(vec2(0.5, 0.13)), 3, 3, 0.4)) })
    this.stillNight = paint(renderer, phone ? 1024 : 2048, phone ? 512 : 1024, at => vec4(squash(this.night(towards(at))), 1), { repeat: 'x' })
    // clouds of the evening. R: how thick, G: how much light from the side of the sun gets through, B: the thin veils high up, A: fine structure
    this.clouds = paint(renderer, phone ? 1536 : 3072, phone ? 768 : 1024, at => this.sheets(at), { repeat: 'x' })
    this.moment = uniform(0); this.spunThen = uniform(0); this.part = 0
    const make = (w, h, dome, steps) => { const target = new T.RenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: dome, minFilter: dome ? T.LinearMipmapLinearFilter : T.LinearFilter, magFilter: T.LinearFilter, wrapS: dome ? T.RepeatWrapping : T.ClampToEdgeWrapping }), material = new T.NodeMaterial(); material.fragmentNode = Fn(() => { const D = dome ? towards(screenUV) : normalize(this.corner.add(this.across.mul(screenUV.x)).add(this.down.mul(screenUV.y))); return vec4(squash(dome ? this.colour(D, 1, false).add(this.lights(D, steps, this.moment, this.spunThen)) : this.lights(D, steps)), 1) })(); return { target, quad: early(renderer, target, new Sheet(material)) } }
    this.corner = uniform(new T.Vector3()); this.across = uniform(new T.Vector3()); this.down = uniform(new T.Vector3())
    this.round = make(phone ? 512 : 1024, phone ? 128 : 256, true, phone ? 12 : 18)
    this.seen = make(phone ? 320 : 960, phone ? 200 : 540, false, phone ? 20 : 42)
    this.mirror = this.round.target.texture
    return [this.dome(), this.stars()]
  }
  // ---- painted once: the clouds of an evening by the sea. Long flat banks over the horizon, broken fields above them.
  sheets(at) {
    const D = towards(at), up = D.y.max(0.004), flat = D.xz.div(up.add(0.13)).toVar(), S = this.sunFlat, toSun = vec2(S.x, S.z)
    // a layer seen in its plane; shifted towards the sun it tells how much cloud stands before the light
    const layer = (scale, n, o, warp, shift) => { const p = flat.mul(scale).add(shift), w = vec2(heap(p.mul(0.7), 4, 3), heap(p.mul(0.7).add(vec2(0.4, 0.8)), 4, 3)).sub(0.5).mul(warp); return heap(p.add(w).mul(vec2(1, 1)), n, o, 0.53) }
    const field = s => layer(0.052, 5, 6, 0.22, vec2(0.13, 0.37).add(toSun.mul(s))), a = field(0), b = field(0.016), c = field(0.042), cover = smoothstep(0.47, 0.72, a), before = smoothstep(0.42, 0.78, b).mul(0.6).add(smoothstep(0.42, 0.78, c).mul(0.4))
    const veil = smoothstep(0.42, 0.85, heap(vec2(dot(flat, toSun).mul(0.018), dot(flat, vec2(toSun.y.negate(), toSun.x)).mul(0.075)).add(vec2(0.21, 0.55)), 6, 6, 0.6)), bank = smoothstep(0.5, 0.66, heap(vec2(at.x.mul(1), up.mul(3.4)).add(vec2(0.17, 0.31)), 10, 5, 0.5)).mul(smoothstep(0.0, 0.03, D.y)).mul(smoothstep(0.17, 0.05, D.y))
    return vec4(max(cover.mul(smoothstep(0.06, 0.22, D.y)), bank), before.oneMinus(), veil.mul(smoothstep(0.05, 0.3, D.y)), smoothstep(0.35, 0.7, heap(at.mul(vec2(1, 1)), 60, 4)))
  }
  // ---- painted once: dark blue, the galaxy with its lanes of dust
  night(D) {
    const up = D.y.max(0), deep = mix(vec3(0.012, 0.028, 0.078), vec3(0.0035, 0.0065, 0.024), smoothstep(0, 0.75, up)).toVar()
    deep.addAssign(vec3(0.018, 0.062, 0.085).mul(exp(up.mul(-7)))); deep.addAssign(vec3(0.03, 0.05, 0.075).mul(exp(up.mul(-26))))
    const axis = new T.Vector3(0.62, 0.44, 0.35).normalize(), u = new T.Vector3(0, 1, 0).cross(axis).normalize(), w = axis.clone().cross(u), lat = dot(D, V3(axis)), lon = dot(D, V3(w)).atan(dot(D, V3(u))), q = vec2(lon.div(TAU), lat.mul(0.36).add(0.5))
    const cloud = (n, o, k) => heap(q.add(vec2(k, k * 0.37)), n, o, 0.56), wob = cloud(5, 3, 0.1).sub(0.5).mul(0.16), y = lat.add(wob), band = exp(y.mul(y).mul(-22)), core = exp(y.mul(y).mul(-90)), swell = cos(lon.sub(1.9)).mul(0.5).add(0.5), fine = cloud(22, 5, 0.3), dust = smoothstep(0.47, 0.66, cloud(11, 5, 0.6).add(core.mul(0.16)).add(wob.mul(0.5)))
    const milk = band.mul(fine.mul(1.5).add(0.1)).add(core.mul(0.8).mul(fine.add(0.3))).mul(swell.mul(0.8).add(0.35)).mul(dust.mul(core.mul(0.4).add(0.52)).oneMinus()), hue = mix(vec3(0.32, 0.45, 0.95), vec3(1.0, 0.72, 0.62), core.mul(swell).mul(0.85)).add(vec3(0.5, 0.05, 0.35).mul(smoothstep(0.6, 0.8, cloud(9, 3, 0.8))).mul(0.5))
    return deep.add(hue.mul(milk).mul(0.125).mul(smoothstep(0.02, 0.3, up)))
  }
  // the air over the horizon, high above the clouds: dark blue, brighter where the moon stands
  mist(D) { const M = this.moonAt, m = dot(normalize(vec3(D.x, 0.0001, D.z)), normalize(vec3(M.x, 0, M.z))).clamp(); return this.mistHue.add(this.mistNear.mul(pow(m, 4))).add(this.mistLit.mul(pow(m, 40))) }
  foggy(hue = [0.026, 0.046, 0.098], near = [0.05, 0.075, 0.125], lit = [0.3, 0.36, 0.46]) { this.mistHue.value.set(...hue); this.mistNear.value.set(...near); this.mistLit.value.set(...lit) }
  // ---- the colour of the sky now. sharp: with the disc of the sun and all details
  colour(D, lod = 0, sharp = true) {
    const up = D.y.max(0), h = this.hour, S = this.sunAt, flat = normalize(vec3(D.x, 0.0001, D.z)), a = dot(flat, V3(this.sunFlat)).mul(0.5).add(0.5).max(0).toVar(), day = smoothstep(1.15, 0, h).toVar(), dusk = smoothstep(2, 0.7, h).toVar()
    const c = D.y.max(0.0).pow(0.42).toVar(), near = pow(a, 3).toVar()
    // evening: fire at the horizon, rose, violet, then blue
    const fire = mix(vec3(0.42, 0.26, 0.42), mix(vec3(2.35, 0.92, 0.26), vec3(1.15, 0.34, 0.2), smoothstep(0, 1, h)), near), rose = mix(vec3(0.34, 0.27, 0.52), vec3(1.05, 0.42, 0.42), near), blue = mix(vec3(0.075, 0.13, 0.34), vec3(0.16, 0.22, 0.46), a), top = vec3(0.035, 0.075, 0.24)
    const eve = mix(mix(mix(fire, rose, smoothstep(0.08, 0.38, c)), blue, smoothstep(0.28, 0.72, c)), top, smoothstep(0.6, 1, c)).toVar(), nightly = unsquash(texture(this.stillNight, place(normalize(vec3(D.x, up.max(0.0005), D.z)))).level(lod).rgb).mul(this.space.mul(-0.5).add(1))
    // the blue hour: a line of embers where the sun went, amber and pale green over it, then blue, deeper and deeper
    const steps = (l, at) => { let c = vec3(...l[0]); for (let i = 1; i < l.length; i++) c = mix(c, vec3(...l[i]), smoothstep(at[i - 1], at[i], up)); return c }, late = mix(steps([[0.1, 0.13, 0.235], [0.088, 0.122, 0.245], [0.056, 0.096, 0.22], [0.028, 0.062, 0.17], [0.009, 0.026, 0.092]], [0, 0.06, 0.17, 0.38, 0.85]), steps([[1.5, 0.52, 0.13], [0.82, 0.43, 0.21], [0.29, 0.33, 0.38], [0.06, 0.145, 0.32], [0.012, 0.034, 0.118]], [0, 0.055, 0.16, 0.36, 0.85]), pow(a, 4.5)).toVar(), sky = mix(nightly, mix(late, eve, day), dusk).toVar()
    const m = max(dot(D, S), 0).toVar(); sky.addAssign(vec3(1.0, 0.5, 0.2).mul(pow(m, 9).mul(0.42).add(pow(m, 90).mul(1.0)).add(pow(m, 900).mul(3))).mul(day))
    // the clouds take their light from the side of the sun: gold where it shines through, rose above, slate below
    const q = place(normalize(vec3(D.x, up.max(0.0005), D.z))), cl = texture(this.clouds, vec2(q.x.add(this.drift), q.y)).level(lod).toVar(), lit = cl.y, gold = mix(vec3(0.62, 0.3, 0.42), vec3(2.7, 1.12, 0.42), pow(a, 2.2)), slate = mix(vec3(0.13, 0.14, 0.27), vec3(0.42, 0.2, 0.24), near), puff = mix(slate, gold, lit.mul(lit).mul(0.9).add(pow(m, 6).mul(0.35))).mul(mix(0.55, 1, day)), dark = vec3(0.018, 0.026, 0.055).add(vec3(0.08, 0.05, 0.07).mul(near).mul(dusk)), ember = mix(vec3(0.026, 0.038, 0.08), vec3(0.085, 0.07, 0.11), a).add(vec3(1.15, 0.4, 0.12).mul(pow(a, 7)).mul(smoothstep(0.34, 0.02, up)).mul(lit.mul(0.8).add(0.2))), body = mix(mix(dark, ember, dusk), puff, day)
    const keep = this.space.oneMinus(); sky.assign(mix(sky, mix(sky, gold.mul(0.62), 0.55), cl.z.mul(0.55).mul(day).mul(keep))); sky.assign(mix(sky, body, cl.x.mul(0.86).mul(keep)))
    // the moon that comes up out of the clouds: seas and craters, a little darker at the rim, and its light in the air round it
    const M = this.moonAt, mm = dot(D, M).toVar(), mx = normalize(vec3(M.z, 0, M.x.negate())), my = M.cross(mx), mp = vec2(dot(D, mx), dot(D, my)).div(this.luneSize).toVar(), mr = length(mp).toVar(), at = mp.mul(float(1).add(mr.mul(mr).mul(0.18))), seas = smoothstep(0.44, 0.6, texture(this.noise, at.mul(0.2).add(vec2(0.31, 0.62))).level(1).r).mul(0.62), pits = texture(this.noise, at.mul(0.19).add(vec2(0.11, 0.77))).level(0).g.sub(0.5).mul(0.8), face = vec3(1.0, 0.93, 0.82).mul(seas.oneMinus().add(pits)).mul(sqrt(max(mr.mul(mr).oneMinus(), 0)).mul(0.4).add(0.62)), sink = smoothstep(0.004, 0.1, D.y).toVar(), disc = smoothstep(1.006, 0.99, mr).mul(step(0, mm)), ring = mr.sub(1).max(0)
    sky.assign(mix(sky, face.mul(mix(vec3(0.78, 0.8, 0.98), vec3(0.98), sink)), disc.mul(this.lune).mul(sink))); sky.addAssign(vec3(0.62, 0.74, 1).mul(exp(ring.mul(-2.1)).mul(0.2).add(exp(ring.mul(-0.5)).mul(0.07))).mul(step(0, mm)).mul(disc.mul(sink).oneMinus()).mul(this.lune))
    sky.assign(mix(sky, this.mist(D), exp(up.mul(-19)).mul(0.9).mul(this.space)))
    // haze over the sea
    const hz = exp(up.mul(-15)).mul(0.6).mul(keep); sky.assign(mix(sky, mix(nightly.mul(1.3), mix(late, fire.mul(0.85), day), dusk), hz))
    sky.mulAssign(mix(vec3(1), vec3(0.74, 0.54, 0.62), this.rich.mul(pow(m, 30).mul(0.8).oneMinus())))
    if (sharp) { // the sun: a soft flat disc, redder below; it burns through thin clouds
      const S3 = S, side = normalize(vec3(S3.z, 0, S3.x.negate())), lift = S3.cross(side), p = vec2(dot(D, side), dot(D, lift)).div(0.034), r = length(p.mul(vec2(1, 1.06))), on = smoothstep(1.03, 0.97, r).mul(step(0, dot(D, S3))).mul(smoothstep(-0.002, 0.004, D.y)); sky.assign(mix(sky, mix(vec3(13, 4.6, 1.1), vec3(17, 10.5, 4.4), smoothstep(-0.9, 0.7, p.y.negate())), on.mul(cl.x.mul(0.4).oneMinus()).mul(day))) }
    return sky
  }
  // Northern lights: the way of the eye goes up through a layer in which thin curtains stand. Between two heights the curtain
  // is crossed at one point: light, rays and colour are taken there, and its share is added up exactly. So a few steps are enough.
  lights(D, steps, t = this.time, spun = this.spun) {
    const all = vec3(0).toVar()
    If(D.y.greaterThan(0.012).and(this.power.greaterThan(0.004)), () => {
      const up = D.y, sum = vec3(0).toVar(), was = vec2(0).toVar(), before = vec2(0).toVar(), old = vec2(0).toVar(), bent = vec2(0).toVar(), gave = float(0).toVar(), n = (at, l) => texture(this.noise, at).level(l), flat = D.xz.div(up.add(0.16)).toVar(), far = length(flat).toVar(), lod = clamp(log2(far.mul(0.55).add(0.35)).add(0.4), 0, 5).toVar(), spin = this.whirl, fine = clamp(log2(far.mul(0.9).add(0.3)).add(0.6), 0, 5).toVar()
      // a real loop: written out step by step this shader alone took two seconds to build
      Loop(steps, ({ i: step0 }) => {
        const i = float(step0).toVar(), high = i.div(steps - 1).mul(1.55).add(1), p0 = flat.mul(high.mul(0.135)).toVar(), turn = spin.mul(length(p0).mul(3.2).add(0.5).reciprocal().mul(1.9).add(spun)).toVar(), c = cos(turn), s = sin(turn), p = vec2(p0.x.mul(c).sub(p0.y.mul(s)), p0.x.mul(s).add(p0.y.mul(c))).add(vec2(t.mul(0.0011), t.mul(-0.0016))).toVar()
        const slow = n(p.mul(0.6).add(vec2(t.mul(0.0021), 0)), 4.4).b.toVar(), w = vec2(slow, n(p.mul(0.7).add(vec2(0.4, t.mul(0.0017))), 4.4).b).sub(0.5).mul(0.24).toVar(), now = vec2(n(p.add(w), lod).r, n(p.mul(0.72).sub(w.mul(0.7)).add(vec2(0.31, 0.77)), lod).a).sub(0.5).toVar()
        If(i.greaterThan(0.5), () => { for (const [k, thin0, share] of [['x', 0.021, s => smoothstep(0.36, 0.62, s)], ['y', 0.018, s => smoothstep(0.6, 0.4, s).mul(0.8)]]) {
          const v1 = now[k], v0 = was[k], thin = far.mul(0.0016).add(thin0)
          If(min(abs(v0), abs(v1)).lessThan(thin.mul(2.6)).or(v0.mul(v1).lessThan(0)), () => {
            const mid = select(i.greaterThan(1.5), before[k].mul(-0.125).add(v0.mul(0.75)).add(v1.mul(0.375)), v1.add(v0).mul(0.5)).toVar(), g = float(1.2).div(thin)
            const part = (e, s) => { const d = e.sub(s).toVar(), flat = abs(d).lessThan(0.0016), m = e.add(s).mul(0.5).mul(g).clamp(-20, 20), c = m.cosh(); return select(flat, float(1).div(c.mul(c)), tanh(e.mul(g)).sub(tanh(s.mul(g))).div(g).div(select(flat, float(1), d))) }
            const line = part(mid, v0).add(part(v1, mid)).mul(0.53).toVar()
            const d = v1.sub(v0).toVar(), bow = select(i.greaterThan(1.5), d.sub(v0.sub(before[k])), float(0)).toVar(), soft = thin.mul(thin).mul(0.09), at = clamp(float(0.5).sub(mid.mul(d).div(d.mul(d).add(soft))), -2.5, 3.5).toVar(), P = mix(old, p, at), W = mix(bent, w, at)
            const v = (k === 'x' ? n(P.add(W), lod).r : n(P.mul(0.72).sub(W.mul(0.7)).add(vec2(0.31, 0.77)), lod).a).sub(0.5).toVar(), e = d.add(bow.mul(at.sub(0.5))).toVar(); at.assign(clamp(at.sub(v.mul(e).div(e.mul(e).add(soft))), -2.5, 3.5))
            const q = mix(old, p, at), f = at.add(i).sub(1).div(steps - 1).clamp(0, 1), ray = q.mul(2.3).add(mix(bent, w, at).mul(0.6)), rays = n(ray, fine).g.mul(0.62).add(n(ray.mul(0.31).add(0.37), fine.sub(1).max(0)).g.mul(0.38)), body = min(f.div(0.05), 1).mul(exp(f.mul(-2.7))), edge = f.sub(0.045).div(0.05), hue = mix(mix(this.low, this.mid, smoothstep(0.12, 0.42, f)), this.high, smoothstep(0.34, 0.9, f)), on = line.mul(share(mix(gave, slow, at.clamp(0, 1))))
            sum.addAssign(hue.mul(on).mul(smoothstep(0.36, 0.66, rays).mul(1.75).add(0.3)).mul(body).add(this.low.add(vec3(0.3, 0.1, 0.2)).mul(on).mul(exp(edge.mul(edge).negate())).mul(0.25)))
          })
        } })
        before.assign(was); was.assign(now); old.assign(p); bent.assign(w); gave.assign(slow)
      })
      const haze = n(flat.mul(0.05).add(vec2(t.mul(0.002), 0.2)), 3).b
      all.assign(sum.mul(9.5 / steps).mul(smoothstep(0.02, 0.2, D.y)).add(this.low.mul(0.06).add(this.mid.mul(0.04)).mul(smoothstep(0.35, 0.75, haze)).mul(smoothstep(0.0, 0.25, D.y))).mul(this.power).mul(this.flare))
    })
    return all
  }
  // The sky as something shiny sees it, for a cone of directions `wide` radians across.
  at(D, wide) { return this.over(turned(D), wide) } // D: a direction of the club
  over(D, wide) { const p = place(D), lod = log2(wide.mul((phone ? 512 : 1024) / TAU).max(1)); return unsquash(texture(this.mirror, p).level(lod).rgb) }
  // What lies just over the horizon in this direction: the far sea ends in it.
  rim(D) { return this.over(normalize(vec3(D.x, 0.035, D.z)), float(0.07)) }
  dome() {
    const material = new T.NodeMaterial(); Object.assign(material, { side: T.BackSide, depthWrite: false })
    material.fragmentNode = Fn(() => {
      const D = turned(normalize(positionWorld.sub(cameraPosition))).toVar(), H = normalize(vec3(D.x, abs(D.y).max(0.0005), D.z)), c = this.colour(H, 0, true).toVar()
      const curtain = vec3(0).toVar(), row = 1 / (phone ? 200 : 540); for (const [o, w] of [[-6.6, 0.055], [-4.4, 0.12], [-2.2, 0.2], [0, 0.25], [2.2, 0.2], [4.4, 0.12], [6.6, 0.055]]) curtain.addAssign(texture(this.seen.target.texture, screenUV.add(vec2(0, o * row * (phone ? 0.5 : 0.85)))).rgb.mul(w)); c.addAssign(unsquash(curtain).mul(smoothstep(-0.002, 0.03, D.y)))
      // far hills with a few lamps in their windows
      const az = D.z.atan(D.x).div(TAU).add(0.5).toVar(), hill = (k, o, hgt) => texture(this.noise, vec2(az.mul(k).add(o), float(o))).level(0).r.sub(0.36).max(0).mul(hgt), way = dot(normalize(vec3(D.x, 0, D.z)), V3(this.sunFlat)), stand = smoothstep(0.93, 0.55, way).toVar(), h1 = hill(3, 0.13, 0.17).mul(stand), h2 = hill(5, 0.57, 0.1).mul(stand), px = screenSize.y.reciprocal().mul(0.9)
      const keep = this.space.oneMinus(), tone = this.rim(D), s1 = smoothstep(px, px.negate(), D.y.sub(h1)).mul(smoothstep(0, 0.008, h1)), s2 = smoothstep(px, px.negate(), D.y.sub(h2)).mul(smoothstep(0, 0.006, h2)); const foot = smoothstep(0.03, 0, D.y).mul(0.4); c.assign(mix(c, mix(tone.mul(0.42).add(vec3(0.016, 0.024, 0.05)), tone, foot), s1.mul(0.9).mul(keep))); c.assign(mix(c, mix(tone.mul(0.16).add(vec3(0.01, 0.017, 0.036)), tone, foot.mul(0.7)), s2.mul(0.95).mul(keep)))
      return vec4(squash(c.mul(this.light.exposure)), this.deep.add(1))
    })()
    const mesh = this.mesh = new T.Mesh(new T.SphereGeometry(1500, 40, 24), material); mesh.frustumCulled = false; mesh.renderOrder = -2; mesh.name = 'sky'
    mesh.onBeforeRender = (_, __, camera) => { mesh.position.copy(camera.position); mesh.updateMatrixWorld() }
    return mesh
  }
  // Stars never smaller than about two points of the screen: smaller ones blink when the view turns.
  stars() {
    const n = phone ? 1100 : 2600, at = new Float32Array(n * 3), look = new Float32Array(n * 4); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, axis = new T.Vector3(0.62, 0.44, 0.35).normalize()
    for (let i = 0; i < n; i++) { const d = new T.Vector3(); for (;;) { d.set(rnd() * 2 - 1, rnd() * 1.02 - 0.02, rnd() * 2 - 1); if (d.lengthSq() > 1 || d.lengthSq() < 0.05) continue; d.normalize(); if (rnd() < 0.42 + 0.58 * Math.exp(-(d.dot(axis) ** 2) * 14)) break } at.set([d.x, d.y, d.z], i * 3); const bright = 0.16 + 1.9 * rnd() ** 7, warm = rnd(); look.set([bright, warm < 0.25 ? 1 : warm < 0.6 ? 0.78 : 0.95, warm < 0.25 ? 0.62 : warm < 0.6 ? 0.88 : 0.93, warm < 0.25 ? 0.4 : 1], i * 4) }
    const g = new T.InstancedBufferGeometry(), quad = new T.PlaneGeometry(2, 2); g.setAttribute('position', quad.attributes.position); g.setIndex(quad.index); g.setAttribute('place', new T.InstancedBufferAttribute(at, 3)); g.setAttribute('look', new T.InstancedBufferAttribute(look, 4)); g.instanceCount = n
    const material = new T.NodeMaterial(), W = attribute('place', 'vec3'), L = attribute('look', 'vec4'), C = varying(L), P = varying(positionGeometry.xy), out = varying(smoothstep(0.55, 1.7, this.hour).mul(this.space.mul(0.5).add(1)))
    material.vertexNode = Fn(() => { const c = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(unturned(W), 0)).add(vec4(0, 0, 0, 1))), size = L.x.mul(0.55).add(1.7).min(3.1).mul(screenSize.y.div(1080).max(0.62)).mul(step(0.55, this.hour)); return vec4(c.xy.div(c.w).add(positionGeometry.xy.mul(size).mul(2).div(screenSize)).mul(c.w), c.w.mul(0.99999), c.w) })()
    Object.assign(material, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    // behind the moon and behind the clouds there are none
    const q = place(normalize(vec3(W.x, W.y.max(0.0005), W.z))), hidden = texture(this.clouds, vec2(q.x.add(this.drift), q.y)).level(0).x.mul(0.95).mul(this.space.oneMinus()), low = varying(smoothstep(0.015, 0.16, W.y).mul(hidden.oneMinus().clamp()).mul(mix(1, smoothstep(0.98, 1.06, length(W.sub(this.moonAt)).div(this.luneSize)), this.lune.clamp())))
    material.fragmentNode = Fn(() => { const r = dot(P, P), g = exp(r.mul(-4.2)).sub(0.015).max(0); return vec4(C.yzw.mul(C.x).mul(g).mul(low).mul(out).mul(0.62), 0) })()
    const mesh = this.starMesh = new T.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = -1; mesh.name = 'stars'; return mesh
  }
  // Before the frame: the lights, for the eye and for what mirrors them.
  update(dt, camera) {
    this.time.value += dt; this.drift.value = this.time.value * 0.00006; if (this.whirl.value > 0) this.spun.value += dt * 0.09; else this.spun.value = 0; const r = this.renderer
    const p = camera.projectionMatrixInverse, w = camera.matrixWorld, ray = (x, y) => new T.Vector3(x, y, 0.5).applyMatrix4(p).applyMatrix4(w).sub(camera.position).normalize(), front = camera.getWorldDirection(new T.Vector3()), flatTo = d => d.multiplyScalar(1 / d.dot(front)), a = flatTo(ray(-1, 1)), b = flatTo(ray(1, 1)), c = flatTo(ray(-1, -1))
    for (const d of [a, b, c]) lean.turn(d); this.corner.value.copy(a); this.across.value.copy(b).sub(a); this.down.value.copy(c).sub(a)
    if (this.power.value > 0.004 || !this.begun) { r.setRenderTarget(this.seen.target); this.seen.quad.render(r) } else if (!this.dark) { this.dark = true; r.setRenderTarget(this.seen.target); this.seen.quad.render(r) } if (this.power.value > 0.004) this.dark = false
    const o = this.round, t = o.target, all = !this.begun; this.begun = true; if (this.part === 0 || all) { this.moment.value = this.time.value; this.spunThen.value = this.spun.value }
    const clear = r.autoClear; r.autoClear = all; t.scissorTest = !all; t.scissor.set(all ? 0 : this.part * t.width / 4, 0, all ? t.width : t.width / 4, t.height); r.setRenderTarget(t); (this.far?.round ?? o.quad).render(r); r.setRenderTarget(null); r.autoClear = clear; this.part = (this.part + 1) % 4
  }
}
