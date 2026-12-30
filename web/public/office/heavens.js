// SPDX-License-Identifier: Apache-2.0
// What all places up there have in common: a painter that works beside the game without holding it up, the stars, the milky
// way, the sun, and the mist one flies through. Directions are unit vectors; an angle up there is a length on that ball.
import * as T from 'three/webgpu'
import { Fn, If, abs, atan, cameraPosition, clamp, cos, cross, dFdx, dFdy, dot, exp, float, floor, fract, length, max, mix, normalize, positionWorld, pow, screenUV, sin, smoothstep, sqrt, step, texture, vec2, vec3, vec4 } from 'three/tsl'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { prepared } from '../engine/quad.js'
import { heap } from '../engine/sky.js'
import { PITCH } from './apart.js'
import { FH, SUN } from './plan.js'
const PI = Math.PI
export const FAR = 5200, LOOK = 7 // how far away a sky says it is; the layer of what the glass of the tower mirrors
export const S = new T.Vector3(...SUN).normalize(), sun = vec3(S.x, S.y, S.z), v3 = a => a.isVector3 || a.isColor ? vec3(a.x ?? a.r, a.y ?? a.g, a.z ?? a.b) : vec3(...a)
export const h2 = p => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)), h22 = p => fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))).mul(43758.5453)), h33 = p => fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))).mul(43758.5453))
export const turn = (v, a) => { const c = cos(a), q = sin(a); return vec3(v.x.mul(c).add(v.z.mul(q)), v.y, v.z.mul(c).sub(v.x.mul(q))) }
export const lum = c => dot(c, vec3(0.3, 0.55, 0.15))
// the same numbers from the same number: a small dice for everything that is made from the number of a flight
export const dice = seed => { let s = Math.imul(seed | 0, 0x9e3779b1) ^ 0x5bd1e995; const next = () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }; next.in = (a, b) => a + (b - a) * next(); next.of = l => l[Math.floor(next() * l.length)]; return next }
export const clamp1 = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ease = (t, a, b) => { const k = clamp1((t - a) / (b - a)); return k * k * (3 - 2 * k) }, lerp = (a, b, k) => a + (b - a) * k
// added light: it hides nothing
export const glowing = m => Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })

// ---- the painter: one heavy picture in many small strips, one strip for each picture of the screen. The strips grow while the
// screen keeps its pace and shrink when it does not, so a slow card simply takes longer.
export class Painter {
  constructor(renderer) { this.renderer = renderer; this.pace = 1; this.least = 0.12; this.longest = 0 } // least: how slow it may get. More than that when somebody is on the way already
  // the next picture of the screen; a page in a hidden tab does not wait for one
  beat() { return new Promise(done => { let over = false; const end = () => { if (!over) { over = true; done(performance.now()) } }; requestAnimationFrame(() => setTimeout(end)); setTimeout(end, 70) }) }
  target(w, h, { half = true, mips = true, repeat = false, sharp = 1, one = false, two = false } = {}) {
    const t = new T.RenderTarget(w, h, { type: half ? T.HalfFloatType : T.UnsignedByteType, ...((one || two) && { format: two ? T.RGFormat : T.RedFormat }), depthBuffer: false, generateMipmaps: mips, minFilter: mips ? T.LinearMipmapLinearFilter : T.LinearFilter, magFilter: T.LinearFilter }); t.texture.anisotropy = sharp; if (repeat) t.texture.wrapS = t.texture.wrapT = T.RepeatWrapping; return t
  }
  // cost: how much work one point is, 1 for about fifty looks at noise
  async paint(target, f, cost = 1) {
    const { renderer } = this, m = new T.NodeMaterial(); m.depthTest = m.depthWrite = false; m.fragmentNode = Fn(f)(); const q = new T.QuadMesh(m), { width: W, height: H, texture: t } = target
    await prepared(renderer, q, target); let calm = 99; { let t = await this.beat(); for (let i = 0; i < 3; i++) { const now = await this.beat(); calm = Math.min(calm, now - t); t = now } } calm = Math.max(16, calm) * 1.35 + 5 // longer than this: the painting holds the screen up
    const auto = t.mipmapsAutoUpdate; target.scissorTest = true; let y = 0, last = performance.now(); while (y < H) {
      const n = Math.min(H - y, Math.max(1, Math.round(this.pace * (phone ? 5e4 : 2.6e5) / W / cost))); target.scissor.set(0, y, W, n); y += n; t.mipmapsAutoUpdate = y >= H
      const was = renderer.getRenderTarget(), clear = renderer.autoClear; renderer.autoClear = y === n; renderer.setRenderTarget(target); q.render(renderer); renderer.setRenderTarget(was); renderer.autoClear = clear
      const now = await this.beat(), long = now - last; last = now; this.longest = Math.max(this.longest, long); this.pace = Math.max(this.least, long > calm ? this.pace * 0.7 : Math.min(6, this.pace * 1.12))
    }
    t.mipmapsAutoUpdate = auto; target.scissorTest = false; m.dispose(); return target
  }
}

// How the film frames the tower: the middle of it, and how large it is. The film starts close to the floors. In the end all of the tower is
// in the picture, however many floors it has: up there they stand PITCH apart, and the floor one was at stays where it is
export const frame = (journey, t) => { const { floors: N, home } = journey.s.tower, k = ease(t, 1.5, 8.6); return { mid: lerp(Math.min(N * FH * 0.52, 110), home * FH + ((N - 1) / 2 - home) * PITCH + 2, k), size: lerp(clamp1(N * FH * 1.02, 46, 190), clamp1(((N - 1) * PITCH + 12) * 0.92, 46, 420), k) } }
// ---- stars. The sky is cut into cells by a grid in space; each cell may hold one star. Its light is a soft round spot that
// never gets smaller than two points of the picture, so it stays the same wherever it falls between them. Few are bright and
// many are weak, as it is in the real sky, and each has the colour of its heat. px: how wide one point of the picture is.
const heat = t => mix(mix(vec3(1.35, 0.72, 0.42), vec3(1.12, 1.0, 0.86), smoothstep(0, 0.42, t)), vec3(0.68, 0.85, 1.4), smoothstep(0.42, 1, t))
const layer = (W, px, n, seed, most, spread, wide) => {
  const c = floor(W.mul(n)), r = h33(c.add(seed)), k = h33(c.add(seed + 31.7)), Q = normalize(c.add(r.mul(0.98).add(0.01))), off = abs(Q.mul(n).sub(c).sub(0.5)), room = float(0.5).sub(max(off.x, max(off.y, off.z))).div(n)
  const size = px.mul(wide), d = length(Q.sub(W)).div(size), light = float(most).div(k.x.mul(spread).add(1)); return { d, light, hue: heat(k.y), on: smoothstep(1.2, 2.6, room.div(size)), spot: exp(d.mul(d).negate()) }
}
export const footprint = W => max(length(dFdx(W)), length(dFdy(W))).max(1e-5)
export const stars = (W, px, dense = float(0.3)) => {
  const a = layer(W, px, 6, 3, 26, 34, 1.75), b = layer(W, px, 15, 11, 4.4, 22, 1.4), c = layer(W, px, 37, 23, 1.5, 9, 1.3), halo = float(1).div(a.d.mul(a.d).mul(0.3).add(1)).pow(1.6).mul(0.035).mul(smoothstep(3, 9, a.light)).mul(smoothstep(4, 9, a.d).oneMinus())
  const sum = a.hue.mul(a.spot.add(halo)).mul(a.light).mul(a.on).add(b.hue.mul(b.spot).mul(b.light).mul(b.on)).add(c.hue.mul(c.spot).mul(c.light).mul(c.on).mul(dense.mul(1.1).add(0.35))); if (phone) return sum
  const e = layer(W, px, 88, 41, 0.72, 5, 1.25); return sum.add(e.hue.mul(e.spot).mul(e.light).mul(e.on).mul(dense.mul(1.5)))
}
// ---- the milky way: a band of light with a bright middle, dark clouds of dust in front of it, and rose clouds of glowing gas
const POLE = new T.Vector3(0.42, 0.62, 0.66).normalize(), HEART = new T.Vector3(0.9, 0.42, -0.62); HEART.addScaledVector(POLE, -HEART.dot(POLE)).normalize(); const SIDE = new T.Vector3().crossVectors(POLE, HEART)
export class Heavens {
  constructor(painter) { this.painter = painter }
  async make() {
    if (this.way) return this; const t = this.painter.target(phone ? 2048 : 4096, phone ? 512 : 1024, { mips: false }); t.texture.wrapS = T.RepeatWrapping
    await this.painter.paint(t, () => {
      const a = screenUV.x.sub(0.5).mul(PI * 2), y = screenUV.y.sub(0.5).mul(1.2), P = vec3(a.cos(), a.sin(), y.mul(1.35)).toVar(), bend = heap(P.mul(2.2).add(5), 4).sub(0.5).mul(0.16), l = y.add(bend.mul(0.7)).toVar(), near = exp(a.mul(a).div(-0.55)), core = exp(a.mul(a).div(-0.075).sub(l.mul(l).div(0.02)))
      const long = (k, across, o, n) => heap(vec3(P.x.mul(k), P.y.mul(k), y.mul(across)).add(o), n), cloud = long(3.4, 7, 11, 6), fine = long(12, 27, 3, 6), tiny = long(47, 80, 31, 4), l2 = l.mul(l), disc = exp(l2.div(-0.0105)).mul(0.62).add(exp(l2.div(-0.052)).mul(0.3)).add(exp(l2.div(-0.16)).mul(0.07)), swarm = cloud.mul(0.95).add(fine.mul(0.6)).add(tiny.sub(0.47).mul(0.5)).add(0.1).max(0)
      // dust: a long dark rift that splits the band, with branches; what shines through it turns red
      const warp = vec3(cloud, fine, cloud).mul(0.9), rift = smoothstep(0.4, 0.66, heap(vec3(P.x.mul(2.6), P.y.mul(2.6), y.mul(8)).add(warp).add(21), 7)).mul(exp(l.add(0.018).add(fine.sub(0.5).mul(0.06)).pow(2).div(-0.0046))), arms = smoothstep(0.48, 0.72, heap(vec3(P.x.mul(7), P.y.mul(7), y.mul(17)).add(warp.mul(1.3)).add(41), 6)).mul(exp(l2.div(-0.024))), dust = rift.mul(1.7).add(arms.mul(0.95))
      const light = disc.mul(swarm).mul(near.mul(1.35).add(0.5)).add(core.mul(0.85)), warm = mix(vec3(0.62, 0.77, 1.0), vec3(1.0, 0.8, 0.6), clamp(near.mul(0.75).add(core).add(cloud.sub(0.5).mul(0.6)), 0, 1))
      const c = warm.mul(light).mul(exp(dust.mul(vec3(-1.3, -1.75, -2.2)))).toVar(), rose = smoothstep(0.66, 0.8, long(9, 16, 70, 5)).mul(exp(l2.div(-0.006))); c.addAssign(vec3(0.8, 0.13, 0.26).mul(rose).mul(0.34)); return vec4(c, light.mul(exp(dust.mul(-1.4))))
    }, 1.6); this.way = t; return this
  }
  // the sky behind everything: W is where one looks, in the frame of the stars
  sky(W, px = footprint(W), much = 1) {
    const p = vec3(dot(W, v3(HEART)), dot(W, v3(SIDE)), dot(W, v3(POLE))), at = vec2(atan(p.y, p.x).div(PI * 2).add(0.5), p.z.div(1.2).add(0.5)), band = texture(this.way.texture, at).level(0).mul(smoothstep(0.5, 0.6, abs(p.z)).oneMinus())
    return vec3(0.002, 0.003, 0.009).add(band.rgb.mul(0.55 * much)).add(stars(W, px, band.a.min(1.4)).mul(much))
  }
}
// ---- the sun: small and sharp, with the six thin rays that a lens gives it. free: how much of it nothing hides
export const sunAt = (D, free, hue = vec3(1, 0.9, 0.77), at = sun) => {
  const s = dot(D, at), X = normalize(cross(at, vec3(0, 1, 0))), Y = cross(X, at), x = dot(D, X), y = dot(D, Y), far = sqrt(x.mul(x).add(y.mul(y))), star = abs(cos(y.atan(x).mul(3).add(0.4))), rays = pow(star, 170).mul(exp(far.mul(-18))).add(pow(star, 1100).mul(exp(far.mul(-7))).mul(0.3)).mul(step(0, s))
  return hue.mul(vec3(120).mul(smoothstep(0.999945, 0.999965, s)).add(vec3(15, 14.2, 13).mul(exp(s.sub(1).mul(3400)))).add(vec3(2.6, 2.4, 2.2).mul(exp(s.sub(1).mul(900)))).add(vec3(0.55, 0.51, 0.5).mul(exp(s.sub(1).mul(230)))).add(vec3(0.13, 0.135, 0.17).mul(exp(s.sub(1).mul(26)))).add(vec3(1.5, 1.45, 1.43).mul(rays))).mul(free)
}
// ---- a ball around everything, painted by sky(D). It goes with the eye. The mist of the clouds one flies through lies on top.
export function dome(journey, sky, name, radius = 9800) {
  const { city, light } = journey.s, m = new T.NodeMaterial(); Object.assign(m, { side: T.BackSide, depthWrite: false }); m.fragmentNode = Fn(() => {
    const D = normalize(positionWorld.sub(cameraPosition)).toVar(), c = vec3(sky(D)).toVar(); c.addAssign(vec3(3.2, 4.0, 6.0).mul(journey.flash)); if (city.toWest) If(city.mist.greaterThan(0), () => { c.assign(misty(city, D, c)) }); return vec4(squash(c.max(0).mul(0.6).mul(light.exposure)), FAR)
  })()
  const mesh = new T.Mesh(new T.SphereGeometry(radius, 48, 28), m); mesh.name = name; mesh.layers.enable(6); mesh.layers.enable(LOOK); mesh.renderOrder = 3; mesh.frustumCulled = false; mesh.onBeforeRender = (_, __, camera) => { mesh.position.setFromMatrixPosition(camera.matrixWorld); mesh.updateMatrixWorld() }; return mesh
}
export const misty = (city, D, c) => { const a = D.z.atan(D.x).div(PI * 2), n = (k, m, v) => texture(city.tops, vec2(a.mul(k), D.y.mul(m).add(city.run.mul(v)))).level(2.5).b, w = n(3, 0.35, 1).mul(0.55).add(n(7, 0.7, 1.7).mul(0.45)), k = pow(city.toWest(D), 2); return mix(c, mix(vec3(0.5, 0.42, 0.85), vec3(2.1, 1.15, 1.05), k).mul(w.mul(1.5).add(0.35)), smoothstep(0, 1, city.mist.mul(1.8).sub(w.oneMinus().mul(0.8)))) }
// what is painted by a mesh of a place (ground, ice): in the same measure as the sky, with its distance for the soft lens
export const ending = (journey, c, far = length(positionWorld.sub(cameraPosition))) => vec4(squash(c.max(0).mul(0.6).mul(journey.s.light.exposure)), far.add(1))
