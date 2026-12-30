// What is outside: a pink and blue evening high over a sea of clouds. Other towers with lit windows stand in it like islands.
// The sky and the tops of the clouds are painted once when the page opens and then only looked at, so they are cheap and still.
import * as T from 'three/webgpu'
import { Fn, If, abs, acos, attribute, cameraPosition, cross, dFdx, dFdy, clamp, cos, dot, exp, float, floor, fract, fwidth, length, max, min, mix, mod, normalize, positionGeometry, positionWorld, pow, reflect as bounce, round, screenUV, sin, smoothstep, sqrt, step, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { prepared } from '../engine/quad.js'
import { heap } from '../engine/sky.js'
import { SUN } from './plan.js'
import { MOON, Space } from './space.js'
export const SEA = -25, FAR = 5200
// the part of the globe that comes into the picture: from this latitude to that one
const BAND = [0.09, 1.4]
const S = new T.Vector3(...SUN).normalize(), sun = vec3(S.x, S.y, S.z), flat = new T.Vector2(S.x, S.z).normalize(), west = vec2(flat.x, flat.y), PI = Math.PI
const h1 = p => fract(sin(p.mul(91.345).add(3.7)).mul(43758.5453)), h2 = p => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)), h22 = p => fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))).mul(43758.5453)), v3 = a => vec3(...a)
const ramp = (t, l) => { let c = v3(l[0][1]); for (let i = 1; i < l.length; i++) c = mix(c, v3(l[i][1]), smoothstep(l[i - 1][0], l[i][0], t)); return c }
// the clouds are heaps on heaps: how wide one tile of them is, how high its heaps are. All drift together, slowly: heaps that
// pass through each other look like water.
const HEAPS = [[980, 150], [270, 46], [74, 9]], DRIFT = [0.42, 0.17]
export class City {
  constructor(light) { this.light = light; this.time = uniform(0); this.high = uniform(0); this.space = uniform(0)
    // the take-off: how strong the engines burn, the ring in the clouds (how wide, how high, how deep the hole in it, how much it
    // boils), the mist one flies through, and in space the direction of the earth's middle (w: the cosine of its size) and its turn
    this.burn = uniform(0); this.blast = uniform(new T.Vector4(0, 0, 0, 0)); this.roll = uniform(0); this.mist = uniform(0); this.run = uniform(0); this.earth = uniform(new T.Vector4(0, -1, 0, 0.3)); this.spin = uniform(0); this.thick = uniform(0.0013)
    this.dusk = uniform(new T.Vector3(1, 1, 1)); this.night = uniform(0.35); this.inside = uniform(new T.Vector3(0.2, 0.2, 0.32)); this.group = new T.Group(); this.group.name = 'outside'; this.above = new Space() }
  toWest(d) { return dot(normalize(d.xz.add(1e-5)), west).mul(0.5).add(0.5).max(0) } // never below nothing: pow() of that is black dots
  // ---- painted once
  load(renderer) {
    const was = renderer.getRenderTarget(), paint = (target, f) => { const m = new T.NodeMaterial(); m.fragmentNode = Fn(f)(); const q = new T.QuadMesh(m); renderer.setRenderTarget(target); q.render(renderer); m.dispose() }, half = { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }
    // the sky: around the horizon and up; x: 0 is west
    const sky = new T.RenderTarget(phone ? 1024 : 2048, phone ? 512 : 1024, half); sky.texture.wrapS = T.RepeatWrapping
    paint(sky, () => {
      const a = screenUV.x.mul(PI * 2), b = screenUV.y.oneMinus().mul(PI / 2 + 0.12).sub(0.12), W = vec2(cos(a), sin(a)), D = vec3(b.cos().mul(W.x.mul(flat.x).sub(W.y.mul(flat.y))), b.sin(), b.cos().mul(W.x.mul(flat.y).add(W.y.mul(flat.x)))).toVar(), up = D.y.max(0), w = this.toWest(D), k = pow(w, 2.6), s = dot(D, sun)
      const c = mix(ramp(up, [[0, [0.3, 0.27, 0.56]], [0.07, [0.6, 0.38, 0.66]], [0.2, [0.46, 0.38, 0.78]], [0.45, [0.17, 0.23, 0.62]], [1, [0.035, 0.065, 0.27]]]), ramp(up, [[0, [1.9, 0.72, 0.42]], [0.045, [2.1, 0.98, 0.66]], [0.13, [1.65, 0.8, 0.86]], [0.28, [0.88, 0.6, 1.0]], [0.5, [0.32, 0.37, 0.88]], [1, [0.05, 0.09, 0.33]]]), k).toVar()
      c.addAssign(vec3(1.5, 0.8, 0.36).mul(exp(s.sub(1).mul(26))))
      // thin high clouds, long streaks and small flakes, lit from below
      const p = D.xz.div(up.add(0.09)), q = vec3(p.x.mul(0.5), 0, p.y.mul(1.15)).toVar(), warp = heap(q.mul(0.8).add(4), 3), at = q.add(vec3(warp.mul(1.5), 2, warp.mul(0.8))).toVar(), n = heap(at, 6), n2 = heap(at.add(vec3(S.x * 0.16, 0.05, S.z * 0.16)), 5), on = smoothstep(0.47, 0.72, n).mul(smoothstep(0.03, 0.16, D.y)).mul(smoothstep(0.45, 1.0, up).oneMinus().mul(0.85).add(0.15)), lit = clamp(n.sub(n2).mul(5).add(0.55), 0, 1)
      c.assign(mix(c, mix(mix(vec3(0.3, 0.27, 0.6), vec3(0.95, 0.5, 0.72), k), mix(vec3(0.95, 0.6, 0.88), vec3(3.2, 1.35, 0.98), k), lit), on.mul(0.8))); return vec4(c, 1)
    }); this.skyMap = sky.texture
    // the tops of the clouds: round puffs on round puffs. rg: how steep, b: how high
    const N = phone ? 512 : 1024, tops = new T.RenderTarget(N, N, half); tops.texture.wrapS = tops.texture.wrapT = T.RepeatWrapping; tops.texture.anisotropy = phone ? 2 : 8
    const puffs = (p, n, k = 14) => { const q = p.mul(n), i = floor(q), f = fract(q); let h = float(0); for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const c = mod(i.add(vec2(x, y)), n), o = h22(c.add(n * 1.7)), z = h1(c.x.mul(7.13).add(c.y.mul(3.71)).add(n)).mul(0.5).add(0.5), d = length(vec2(x, y).add(o.mul(0.8).add(0.1)).sub(f)); h = h.add(exp(sqrt(max(z.mul(z).sub(d.mul(d).mul(0.8)), 0)).mul(k))) } return h.log().div(k) }
    const high = p => { const a = puffs(p, 4), b = puffs(p.add(0.13), 9), wob = b.sub(0.5).mul(0.02); return a.mul(0.5).add(b.mul(0.21)).add(puffs(p.add(wob).add(0.37), 19).mul(0.066)).add(puffs(p.add(wob).add(0.71), 41, 9).mul(0.014)) }
    paint(tops, () => { const p = vec2(screenUV.x, screenUV.y), e = 1 / N, h = high(p); return vec4(high(p.add(vec2(e, 0))).sub(high(p.sub(vec2(e, 0)))).div(2 * e), high(p.add(vec2(0, e))).sub(high(p.sub(vec2(0, e)))).div(2 * e), h, 1) }); this.tops = tops.texture
    renderer.setRenderTarget(was)
  }
  // ---- looking at it. blur: 0 sharp, larger softer
  sky(d, blur = float(0)) { const a = d.z.mul(flat.x).sub(d.x.mul(flat.y)).atan(d.x.mul(flat.x).add(d.z.mul(flat.y))).div(PI * 2), b = clamp(d.y, -1, 1).asin(), v = float(1).sub(b.add(0.12).div(PI / 2 + 0.12)).clamp(0.002, 0.998); return texture(this.skyMap, vec2(a, v)).level(blur).rgb.mul(this.dusk) }
  haze(d) { const k = pow(this.toWest(d), 2.6); return mix(vec3(0.36, 0.3, 0.6), vec3(1.75, 0.76, 0.56), k).mul(this.dusk) }
  // the mean colour of the clouds below, seen from inside: what floors and panes mirror of them
  below(d) { const k = pow(this.toWest(d), 2); return mix(vec3(0.26, 0.24, 0.5), vec3(1.1, 0.62, 0.68), k).mul(this.dusk) }
  mirror(d, rough) {
    const e = rough.mul(rough).mul(0.7).add(0.02), shine = exp(dot(d, sun).sub(1).mul(float(2).div(rough.mul(rough).add(0.006)))), here = mix(this.below(d), this.sky(d, rough.mul(7).add(1.5)).add(vec3(7, 3.6, 1.8).mul(shine)), smoothstep(e.negate(), e, d.y))
    return mix(here, mix(vec3(0.014, 0.016, 0.036), vec3(0.16, 0.36, 0.78).mul(this.toWest(d).mul(0.8).add(0.3)), smoothstep(e.negate(), e, dot(d, this.earth.xyz).sub(this.earth.w))).add(vec3(7, 6.4, 5.4).mul(shine)).add(this.above.shine(d, rough, dot(d, this.earth.xyz).sub(this.earth.w), this.toWest(d))), this.space).mul(0.62)
  }
  air(c, P, far) { const f = exp(far.mul(this.thick).negate()).oneMinus(); return mix(c, this.inside, f) }
  finish(c, P) { const far = length(P.sub(cameraPosition)); return vec4(squash(c.mul(0.6).mul(this.light.exposure).max(0)), far.add(1)) }
  through(c, P) { const d = P.sub(cameraPosition), l = length(d), f = exp(pow(l.div(3600), 1.25).negate()); return mix(this.haze(d.div(l)), c, f) }
  // how high the heaps are at a distance: near the house they are low, far away they pile up
  swell(r, i) { const near = [0.13, 0.4, 0.8][i]; return smoothstep(50, [620, 380, 260][i], r).mul(1 - near).add(near).mul(smoothstep(1600, 7000, r).mul(1.4).add(1)) }
  heaps(x) { const t = this.time; return HEAPS.map(([wide, high], i) => { const c = Math.cos(i * 1.9 + 0.4), s = Math.sin(i * 1.9 + 0.4), q = x.add(vec2(t.mul(DRIFT[0]), t.mul(DRIFT[1]))); return { at: vec2(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c))).div(wide), c, s, high, wide } }) }
  build(scene) {
    { const t = new T.DataTexture(new Uint8Array([90, 100, 0, 128]), 1, 1); Object.assign(t, { needsUpdate: true, wrapS: T.RepeatWrapping, magFilter: T.LinearFilter, minFilter: T.LinearMipmapLinearFilter, anisotropy: phone ? 4 : 8 }); /* the sampler of the first picture stays */ this.world = texture(t) }
    const m = new T.NodeMaterial(); Object.assign(m, { side: T.BackSide, depthWrite: false })
    m.fragmentNode = Fn(() => {
      const D = normalize(positionWorld.sub(cameraPosition)).toVar(), s = dot(D, sun), c = this.sky(D).toVar(), up = D.y.max(0), w = this.toWest(D); c.addAssign(vec3(5, 2.7, 1.2).mul(exp(s.sub(1).mul(300))).mul(this.dusk.x)); c.addAssign(vec3(70, 44, 24).mul(smoothstep(0.99962, 0.9998, s)).mul(this.dusk.x))
      // the first stars; each is a soft dot larger than a point of the screen
      const o = D.xz.div(abs(D.x).add(abs(D.y)).add(abs(D.z))).mul(70), px = length(fwidth(o)).mul(0.62).max(1e-4), stars = (g, share, bright) => { const i = floor(g), r = h22(i.add(17)), z = h2(i.add(5)), d = length(fract(g).sub(r.mul(0.7).add(0.15))).div(px); return exp(d.mul(d).negate()).mul(step(share, z)).mul(pow(fract(z.mul(57.3)), 6).mul(bright).mul(1.25).add(0.09)).mul(sin(this.time.mul(fract(z.mul(91)).mul(2).add(0.6)).add(z.mul(400))).mul(0.18).add(0.82)) }
      c.addAssign(vec3(1.2, 1.25, 1.5).mul(stars(o, 0.86, float(6)).add(stars(o.mul(1.9).add(9), 0.84, float(1.5)))).mul(smoothstep(mix(float(-0.05), float(0.16), this.dusk.x), 0.6, up)).mul(w.mul(-0.75).add(1).max(this.dusk.x.oneMinus())))
      // a young moon in the east
      const M = new T.Vector3(-flat.x * 0.8 + flat.y * 0.42, 0.46, -flat.y * 0.8 - flat.x * 0.42).normalize(), X = new T.Vector3(0, 1, 0).cross(M).normalize(), Y = M.clone().cross(X), at = vec2(dot(D, v3(X.toArray())), dot(D, v3(Y.toArray()))).div(0.026), r2 = dot(at, at), on = smoothstep(0.97, 1.03, r2.sqrt()).oneMinus().mul(step(0, dot(D, v3(M.toArray())))), z = sqrt(max(r2.oneMinus(), 0)), lit = smoothstep(-0.05, 0.35, at.x.mul(0.86).add(at.y.mul(-0.28)).add(z.mul(-0.42)))
      c.assign(mix(c, c.add(vec3(1.9, 1.75, 1.6).mul(lit.mul(heap(vec3(at.x.mul(2.2), at.y.mul(2.2), 3), 3).mul(0.7).add(0.55)))), on)); If(this.space.greaterThan(0), () => { c.assign(mix(c, this.night0(D, stars, o), this.space)) })
      If(this.mist.greaterThan(0), () => { const a = D.z.atan(D.x).div(PI * 2), n = (k, m, v) => texture(this.tops, vec2(a.mul(k), D.y.mul(m).add(this.run.mul(v)))).level(2.5).b, w = n(3, 0.35, 1).mul(0.55).add(n(7, 0.7, 1.7).mul(0.45)), k = pow(this.toWest(D), 2); c.assign(mix(c, mix(vec3(0.5, 0.42, 0.85), vec3(2.1, 1.15, 1.05), k).mul(w.mul(1.5).add(0.35)), smoothstep(0, 1, this.mist.mul(1.8).sub(w.oneMinus().mul(0.8))))) })
      return vec4(squash(c.mul(0.6).mul(this.light.exposure)), FAR)
    })()
    const dome = new T.Mesh(new T.SphereGeometry(9800, 48, 28), m); dome.name = 'sky'; dome.layers.enable(6); dome.renderOrder = 3; dome.frustumCulled = false; dome.onBeforeRender = (_, __, camera) => { dome.position.setFromMatrixPosition(camera.matrixWorld); dome.updateMatrixWorld() }; this.dome = dome; scene.add(dome)
    this.sea(); this.towers(); scene.add(this.group)
  }
  // ---- space: stars, the band of the milky way, the sun, and the earth with its thin blue air
  night0(D, stars, o) {
    const E = this.earth.xyz, sin2 = this.earth.w.mul(this.earth.w).oneMinus(), k = float(1).div(sqrt(sin2)), mu = dot(D, E), b2 = k.mul(k).mul(mu.mul(mu).oneMinus()), b = sqrt(max(b2, 0)), edge = fwidth(b).max(1e-4), on = smoothstep(float(1).add(edge), float(1).sub(edge), b).mul(step(0, mu)), s = dot(D, sun)
    const turn = (v, a) => { const c = cos(a), q = sin(a); return vec3(v.x.mul(c).add(v.z.mul(q)), v.y, v.z.mul(c).sub(v.x.mul(q))) }, W = turn(D, this.spin.mul(0.35))
    const way = this.above.way(W).toVar(), band = way.a.min(1.4), c = vec3(0.0035, 0.005, 0.014).add(way.rgb.mul(0.5)).toVar(), g = W.xz.div(abs(W.x).add(abs(W.y)).add(abs(W.z))).mul(64).add(W.y.sign().mul(31.7))
    c.addAssign(vec3(1.35, 1.4, 1.6).mul(stars(g, 0.86, float(13)).add(stars(g.mul(1.9).add(9), 0.8, float(2.4))).add(stars(g.mul(3.3).add(3), 0.62, float(0.7)).mul(band.mul(1.3).add(0.05)))))
    // the earth where it is hit: its own turn, a painted map, and small heaps of cloud on top of it
    const t = k.mul(mu).sub(sqrt(max(b2.oneMinus(), 0))), P = D.mul(t).sub(E.mul(k)).toVar(), day0 = dot(P, sun).toVar(), own = p => turn(vec3(p.x.mul(0.85).add(p.y.mul(0.527)), p.y.mul(0.85).sub(p.x.mul(0.527)), p.z), this.spin), at = q => vec2(q.z.atan(q.x).div(PI * 2), clamp(q.y, -1, 1).asin().sub(BAND[0]).div(BAND[1] - BAND[0]))
    const Q = own(P).toVar(), u = at(Q).toVar(), ux = dFdx(u).toVar(), uy = dFdy(u).toVar(), gx = vec2(ux.x.sub(round(ux.x)), ux.y).toVar(), gy = vec2(uy.x.sub(round(uy.x)), uy.y).toVar(), tile = vec2(24, (BAND[1] - BAND[0]) * 5.4), m = this.world.sample(u).grad(gx, gy).toVar(), to = this.world.sample(at(own(normalize(P.add(sun.mul(0.022)))))).grad(gx, gy).r, tiny = tile.mul(7), small = texture(this.tops, u.mul(tile)).grad(gx.mul(tile), gy.mul(tile)).toVar(), close = smoothstep(0.06, 0.34, t).oneMinus().toVar(), dots = texture(this.tops, u.mul(tiny).add(0.37)).grad(gx.mul(tiny), gy.mul(tiny)).mul(close).toVar()
    const SQ = own(sun), flatQ = max(sqrt(Q.x.mul(Q.x).add(Q.z.mul(Q.z))), 0.05), se = SQ.z.mul(Q.x).sub(SQ.x.mul(Q.z)).div(flatQ), sn = SQ.y.sub(Q.y.mul(day0)).div(flatQ), low = smoothstep(0.02, 0.42, day0).oneMinus(), heapy = small.b.sub(0.42).add(dots.b.sub(close.mul(0.42)).mul(0.5)), cloud = smoothstep(0.5, 0.66, m.r.add(heapy.mul(0.42))).toVar(), bump = small.rg.add(dots.rg.mul(0.55)), relief = clamp(float(1).sub(bump.x.mul(se).add(bump.y.mul(sn)).mul(low.mul(0.2).add(0.06))), 0.25, 1.9), shadow = clamp(to.sub(m.r).mul(9), 0, 1).mul(low).mul(0.75).oneMinus()
    const land = smoothstep(0.5, 0.52, m.g), high = clamp(m.g.sub(0.54).mul(6), 0, 1), dry = m.a, water = mix(vec3(0.006, 0.026, 0.085), vec3(0.02, 0.15, 0.19), smoothstep(0.44, 0.5, m.g)), ground = mix(mix(mix(vec3(0.03, 0.075, 0.022), vec3(0.38, 0.25, 0.12), dry), vec3(0.2, 0.16, 0.125), high.mul(0.6)), vec3(0.8, 0.84, 0.9), smoothstep(0.62, 0.9, high.add(smoothstep(0.8, 0.95, Q.y).mul(0.5)))), H = normalize(sun.sub(D)), glint = pow(max(dot(H, P), 0), 90).mul(land.oneMinus()).mul(cloud.oneMinus())
    const day = smoothstep(-0.09, 0.3, day0), light = mix(vec3(2.7, 0.8, 0.26), vec3(2.5, 2.35, 2.2), smoothstep(-0.03, 0.34, day0)).mul(day), slant = max(dot(P, D).negate(), 0.02), air = exp(slant.mul(-6.5)).mul(0.8), rim = exp(slant.mul(-24)), top = vec3(0.88, 0.9, 0.93).mul(relief).mul(shadow)
    const e = mix(mix(water, ground, land).mul(shadow), top, cloud).mul(light.add(mix(vec3(0.02, 0.03, 0.07), vec3(0.045, 0.066, 0.15), cloud)).add(vec3(0.05, 0.075, 0.14).mul(dot(P, v3(MOON.toArray())).max(0)).mul(cloud.mul(0.75).add(0.35)).mul(relief))).add(vec3(3.4, 2.3, 1.3).mul(glint).mul(day)).toVar(), lamps = pow(m.b, 1.25).mul(cloud.mul(0.82).oneMinus()).mul(smoothstep(-0.1, 0.09, day0).oneMinus()).mul(land)
    { const n = vec2(PI * 2, BAND[1] - BAND[0]).mul(820), w = max(length(gx.mul(n)), length(gy.mul(n))).div(820); e.addAssign(mix(vec3(8, 3.9, 1.3), vec3(8, 5.2, 2.6), small.b).mul(lamps).mul(this.above.streets(u.mul(vec2(PI * 2, BAND[1] - BAND[0])), w, float(820)).mul(0.85).add(0.1))) } e.assign(mix(e, mix(vec3(0.008, 0.016, 0.05), mix(vec3(0.75, 0.42, 0.42), vec3(0.22, 0.5, 1.15), smoothstep(-0.02, 0.2, day0)), day), air)); e.addAssign(vec3(0.5, 0.85, 1.7).mul(rim).mul(day))
    // and the air over its edge: blue, with a red seam where it is evening
    const U = normalize(D.mul(k.mul(mu)).sub(E.mul(k))), h = acos(mu.clamp(-1, 1)).sub(acos(this.earth.w)).max(0).mul(0.534).toVar(), lit = smoothstep(-0.26, 0.2, dot(U, sun)), near = pow(max(s, 0), 6), out = vec3(0.32, 0.66, 1.7).mul(exp(h.mul(-85))).mul(lit).add(vec3(2.3, 0.8, 0.26).mul(exp(h.mul(-230))).mul(near.mul(2.4).add(0.25)).mul(lit)).add(vec3(0.12, 0.3, 0.95).mul(exp(h.mul(-26))).mul(lit).mul(0.35))
    const veil = smoothstep(0.012, 0.045, h).mul(on.oneMinus()), night = smoothstep(-0.34, 0.02, dot(U, sun)).oneMinus(); c.assign(this.above.moon(D, c, sun, on.oneMinus().mul(veil))); c.addAssign(out.add(vec3(0.05, 0.12, 0.085).mul(exp(h.sub(0.0105).div(0.0032).pow(2).negate())).mul(night)).add(vec3(0.02, 0.045, 0.09).mul(exp(h.mul(-120))).mul(night)).add(this.above.aurora(D, h, night, this.tops))); c.assign(mix(c, e, on))
    // the sun: small and sharp, with the six thin rays a lens gives it
    const free = on.oneMinus(), X1 = normalize(cross(sun, vec3(0, 1, 0))), Y1 = cross(X1, sun), sx = dot(D, X1), sy = dot(D, Y1), far = sqrt(sx.mul(sx).add(sy.mul(sy))), rays = pow(abs(cos(sy.atan(sx).mul(3).add(0.4))), 70).mul(exp(far.mul(-15))).add(pow(abs(cos(sy.atan(sx).mul(3).add(0.4))), 500).mul(exp(far.mul(-6))).mul(0.4)).mul(step(0, s))
    c.addAssign(vec3(120, 108, 92).mul(smoothstep(0.99984, 0.99992, s)).mul(free)); c.addAssign(vec3(7, 5.9, 4.6).mul(exp(s.sub(1).mul(2600))).add(vec3(0.55, 0.46, 0.38).mul(exp(s.sub(1).mul(230)))).add(vec3(0.13, 0.12, 0.13).mul(exp(s.sub(1).mul(26)))).add(vec3(1.5, 1.3, 1.1).mul(rays)).mul(free.mul(0.9).add(0.1))); return c
  }
  // painted once, after the start and in strips, so that no picture has to wait for it: clouds, land, the lights of cities,
  // where it is dry. Only the band that one can see from the tower.
  async globe(renderer) {
    const m = new T.NodeMaterial(), W = phone ? 2048 : 4096, H = W / 4, N = 16, t = this.worldMap = new T.RenderTarget(W, H, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); t.texture.wrapS = T.RepeatWrapping; t.texture.anisotropy = phone ? 4 : 8
    m.fragmentNode = Fn(() => {
      const a = screenUV.x.mul(PI * 2), b = mix(float(BAND[0]), float(BAND[1]), screenUV.y), P = vec3(cos(b).mul(cos(a)), sin(b), cos(b).mul(sin(a))).toVar(), wind = vec3(heap(P.mul(2.6).add(7), 4), heap(P.mul(2.6).add(17), 4), heap(P.mul(2.6).add(27), 4)).sub(0.45).toVar(), h = heap(P.mul(2.5).add(wind.mul(0.8)).add(3), 8).toVar()
      const q = P.mul(vec3(3.4, 5.2, 3.4)).add(wind.mul(4.4)).toVar(), swirl = heap(q.add(heap(q.mul(1.3).add(40), 3).mul(1.6)), 8), town = heap(P.mul(95).add(3), 3), group = heap(P.mul(13).add(11), 3), coast = smoothstep(0.0, 0.1, abs(h.sub(0.52))).oneMinus(), lamps = smoothstep(0.5, 0.86, heap(P.mul(230).add(3), 2)).mul(smoothstep(0.42, 0.66, town.mul(0.45).add(group.mul(0.55)).add(coast.mul(0.05)))).add(smoothstep(0.62, 0.8, town.mul(0.3).add(group.mul(0.7))).mul(0.35))
      return vec4(swirl, h, lamps, smoothstep(0.42, 0.6, heap(P.mul(4).add(40), 4)))
    })(); const q = new T.QuadMesh(m); await prepared(renderer, q, t)
    t.scissorTest = true; for (let i = 0; i < N; i++) { t.scissor.set(i * W / N, 0, W / N, H); const was = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = !i; renderer.setRenderTarget(t); q.render(renderer); renderer.setRenderTarget(was); renderer.autoClear = auto; await new Promise(r => setTimeout(r, 24)) }
    m.dispose(); this.world.value = t.texture; await this.above.paint(renderer)
  }
  // how high the clouds are at a place (x, z): heaps on heaps. Where the engines blow, they are pushed away, boil, and a ring runs outwards
  surface(xz) {
    const size = this.tops.image?.width ?? 1024, B = this.blast, r = length(xz), out = xz.div(max(r, 1)), boil = B.w.mul(exp(r.mul(r).div(-9800))), grow = [0, 1, 2].map(i => this.swell(r, i).add(boil.mul([0.03, 0.3, 1.5][i]))), x = xz.sub(out.mul(this.roll).mul(exp(r.div(-190)))), lift = this.heaps(x).reduce((s, w, i) => s.add(texture(this.tops, w.at).level(r.mul(0.05).div(w.wide).mul(size).max(1).log2()).b.sub(0.34).mul(w.high).mul(grow[i])), float(0))
    const wide = B.x.mul(0.16).add(9), off = r.sub(B.x).div(wide), ring = exp(off.mul(off).negate()).mul(B.y), hole = exp(r.mul(r).div(-1500)).mul(B.z); return { y: lift.add(ring).sub(hole), lift, grow, x, slope: out.mul(off.mul(-2).div(wide).mul(ring).add(r.mul(2 / 1500).mul(hole))) }
  }
  // what the light on a cloud needs to know from the corners of a mesh: where it is, how high, how steep
  cloudPlace({ x, lift, grow, slope }) { return { at: varying(x), h: varying(lift.div(grow[0].mul(HEAPS[0][1] * 0.5).add(grow[1].mul(HEAPS[1][1] * 0.5)))), k3: varying(vec3(...grow)), frame: varying(slope) } }
  // soft: light goes around every heap and through its top, nothing shines. The folds are deep and blue, and where the cloud
  // is thin the streets below glow through it.
  cloud({ at, h, k3, frame }, P, D) {
    const l = this.heaps(at), slope = vec2(0).toVar(), fold = float(0).toVar(), over = float(0).toVar(), ks = [k3.x, k3.y, k3.z]
    l.forEach((w, i) => { const q = texture(this.tops, w.at), k = ks[i].mul(w.high / w.wide * [1, 0.85, 0.5][i]); slope.addAssign(vec2(q.r.mul(w.c).add(q.g.mul(w.s)), q.g.mul(w.c).sub(q.r.mul(w.s))).mul(k)); fold.addAssign(q.b.sub(0.4).mul([0.6, 0.7, 0.4][i])); if (i < 2) { const far = [80, 26][i] / w.wide; over.addAssign(texture(this.tops, w.at.add(vec2(flat.x * w.c - flat.y * w.s, flat.x * w.s + flat.y * w.c).mul(far))).bias(1).b.sub(q.b).mul(ks[i]).mul(w.high)) } })
    slope.addAssign(frame); const steep = length(slope), S = slope.div(steep.mul(0.22).add(1)), N = normalize(vec3(S.x.negate(), 1, S.y.negate())).toVar(), crease = fold.add(h.mul(0.12)), nl = dot(N, sun), open = smoothstep(-0.3, 0.3, crease), wrap = clamp(nl.add(0.55).div(1.45), 0, 1), lit = wrap.mul(wrap).mul(open.mul(0.6).add(0.4)).mul(smoothstep(-3, 15, over).mul(0.86).oneMinus()), k = pow(this.toWest(D), 2), veil = pow(clamp(dot(N, D).add(1), 0, 1), 1.6)
    const under = smoothstep(-0.28, 0.1, fold).oneMinus(), streets = texture(this.tops, at.div(1480).add(0.27)).level(3).b, city = under.mul(smoothstep(0.3, 0.52, streets)).mul(mix(float(0.85), float(0.2), smoothstep(0.35, 1, this.dusk.x))), blue = mix(vec3(0.115, 0.11, 0.32), vec3(0.4, 0.37, 0.74), open.mul(0.7).add(N.y.mul(0.3)))
    const c = blue.add(vec3(1.75, 0.76, 0.68).mul(lit).mul(k.mul(0.45).add(0.62))).toVar(); c.assign(mix(c, mix(vec3(0.42, 0.38, 0.74), vec3(1.5, 0.78, 0.74), k), veil.mul(0.42).mul(open)))
    // the fire of the engines on the clouds: a warm light that falls off slowly, and a glow that goes through them
    const F = vec3(0, -14, 0).sub(P), d = length(F), hot = clamp(dot(N, F.div(d)).mul(0.7).add(0.3), 0, 1).mul(exp(d.div(-15)).mul(9).add(exp(d.div(-42)).mul(2.6)).add(exp(d.div(-140)).mul(0.42))).mul(open.mul(0.75).add(0.25)).add(exp(d.div(-60)).mul(open.mul(0.3).add(0.12))).mul(this.burn)
    return c.mul(this.dusk).add(vec3(1.15, 0.5, 0.2).mul(city)).add(mix(mix(vec3(1.0, 0.27, 0.13), vec3(1.0, 0.5, 0.2), smoothstep(0.25, 2.4, hot)), vec3(1.0, 0.8, 0.48), smoothstep(2.5, 10, hot)).mul(hot))
  }
  sea() {
    const R = phone ? 96 : 168, K = phone ? 120 : 256, pos = [], idx = []
    for (let i = 0; i <= R; i++) { const r = i ? 6 * (9600 / 6) ** ((i - 1) / (R - 1)) : 0.02; for (let k = 0; k < K; k++) { const a = (k + (i & 1) * 0.5) / K * PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r) } } for (let i = 0; i < R; i++) for (let k = 0; k < K; k++) { const a = i * K + k, a1 = i * K + (k + 1) % K; idx.push(a, a1, a + K, a1, a1 + K, a + K) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const m = new T.NodeMaterial(), p = positionGeometry, { y } = this.surface(p.xz); m.side = T.DoubleSide; // no heap may swallow the eye: around the camera the clouds stay under a wide flat cone
    const top = y.add(SEA).sub(this.high), cone = cameraPosition.y.sub(4).add(length(p.xz.sub(cameraPosition.xz)).mul(0.24)), k = clamp(cone.sub(top).div(6).add(0.5), 0, 1); m.positionNode = vec3(p.x, mix(cone, top, k).sub(k.mul(k.oneMinus()).mul(3)), p.z)
    const place = this.cloudPlace(this.surface(p.xz)); m.fragmentNode = Fn(() => { const P = positionWorld; return this.finish(this.through(this.cloud(place, P, normalize(P.sub(cameraPosition)).toVar()), P), P)
    })()
    const mesh = this.seaMesh = new T.Mesh(g, m); mesh.name = 'sea'; mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.layers.enable(6); this.group.add(mesh)
  }
  towers() {
    let s = 78; const rnd = () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }, R = (a, b) => a + (b - a) * rnd(), all = { box: [[], [], []], round: [[], [], []] }
    // one: middle, width, depth, height, foot; kind 0 glass, 1 stone, 2 a red light on a mast, 3 the mast
    const put = (x, z, w, d, h, y, kind, turn, seed, form = 'box') => { const [A, B, C] = all[form]; A.push(x, z, w, d); B.push(h, seed, kind, y); C.push(Math.cos(turn), Math.sin(turn)) }
    const tower = (x, z, w, top, kind, turn, form) => { const seed = rnd(), foot = SEA - 60, h = top - foot, steps = rnd() < 0.5 ? [[1, 0.8], [0.8, 0.93], [0.52, 1]] : rnd() < 0.5 ? [[1, 0.9], [0.62, 1]] : [[1, 0.62], [0.88, 0.78], [0.74, 0.9], [0.5, 1]]; let y = 0; for (const [k, e] of steps) { put(x, z, w * k, w * k * (form === 'round' ? 1 : 0.86), h * (e - y), foot + h * y, kind, turn, seed, form); y = e } if (rnd() < 0.72) { const m = R(8, 26); put(x, z, 0.7, 0.7, m, top, 3, turn, seed); put(x, z, 1.5, 1.5, 1.5, top + m, 2, turn, seed) } }
    const deg = PI / 180, spot = (a, r) => { const t = Math.atan2(flat.y, flat.x) + a * deg; return [Math.cos(t) * r, Math.sin(t) * r] }, far = []
    // a few the eye likes, by their angle from the sun and how far they are, then a loose crowd to the horizon
    for (const [a, r, w, top, k, f] of [[-15, 330, 38, 92, 0, 'round'], [-27, 230, 34, 46, 0, 'box'], [13, 420, 46, 132, 0, 'box'], [24, 260, 36, 66, 1, 'box'], [39, 350, 44, 118, 0, 'round'], [-46, 380, 48, 108, 1, 'box'], [58, 240, 34, 38, 0, 'box'], [-66, 270, 40, 74, 0, 'round'], [82, 380, 50, 126, 0, 'box'], [-95, 330, 42, 60, 1, 'box'], [118, 290, 38, 82, 0, 'box'], [-128, 360, 46, 112, 0, 'box'], [152, 420, 50, 96, 0, 'round'], [-160, 300, 40, 56, 1, 'box']]) { const [x, z] = spot(a, r); tower(x, z, w, top, k, R(0, 1.5), f); far.push([x, z]) }
    for (let i = 0; i < (phone ? 60 : 130); i++) { const a = R(-180, 180), r = 480 + 2700 * rnd() ** 1.5, [x, z] = spot(a, r); if (Math.abs(a) < 3.5 || far.some(q => Math.hypot(q[0] - x, q[1] - z) < 70)) continue; far.push([x, z]); tower(x, z, R(30, 58), (Math.abs(a) < 9 ? R(-6, 30) : R(-4, 120)) * (1 + r / 2600), rnd() < 0.7 ? 0 : 1, R(0, 1.5), rnd() < 0.24 ? 'round' : 'box') }
    const a = attribute('siteA', 'vec4'), b = attribute('siteB', 'vec4'), c = attribute('siteC', 'vec2'), m = new T.NodeMaterial(), p = positionGeometry, local = vec3(p.x.mul(a.z), p.y.mul(b.x), p.z.mul(a.w)), spin = v => vec3(v.x.mul(c.x).add(v.z.mul(c.y)), v.y, v.z.mul(c.x).sub(v.x.mul(c.y))), n = attribute('normal', 'vec3'), wide = attribute('around', 'float'), side = step(0.5, abs(n.x))
    m.positionNode = spin(local).add(vec3(a.x, b.w.sub(this.high), a.y)); const N0 = varying(n.y), NW = varying(spin(n)), own = varying(b), tall = varying(local.y.add(b.w)), across = varying(uv().x.mul(mix(mix(a.z, a.w, side), a.z.mul(PI), wide))), base = varying(vec2(a.x, a.y)), ground = this.surface(spin(local).xz.add(a.xy)), cloudAt = varying(ground.y), there = this.cloudPlace(ground)
    m.fragmentNode = Fn(() => {
      const P = positionWorld, V = normalize(cameraPosition.sub(P)), N = normalize(NW).toVar(), roof = step(0.7, N0), seed = own.y, glassy = step(own.z, 0.5), red = step(1.5, own.z).mul(step(own.z, 2.5)), mast = step(2.5, own.z), line = (x, w, e) => smoothstep(w.sub(e), w.add(e), abs(x.sub(0.5)))
      const bay = mix(mix(float(3.2), float(4.4), h1(seed)), mix(float(1.6), float(2.8), h1(seed.add(0.3))), glassy), story = mix(float(3.6), float(4.1), h1(seed.add(0.7))), u = vec2(across.div(bay), tall.div(story)), id = floor(u).toVar(), f = fract(u), px = fwidth(across).div(bay).max(1e-4), py = fwidth(tall).div(story).max(1e-4), blur = smoothstep(0.35, 1.1, max(px, py))
      const w = mix(mix(float(0.27), float(0.38), h1(seed.add(1.1))), float(0.46), glassy), h = mix(mix(float(0.3), float(0.38), h1(seed.add(1.9))), float(0.4), glassy), pane = line(f.x, w, px).oneMinus().mul(line(f.y, h, py).oneMinus()), on = mix(pane, w.mul(h).mul(4), blur).mul(roof.oneMinus()), dice = h2(id.add(seed.mul(77))), dice2 = h22(id.add(seed.mul(31)).add(5))
      const k = h1(seed.add(2.3)), wall = mix(mix(vec3(0.3, 0.17, 0.16), vec3(0.42, 0.34, 0.32), smoothstep(0.2, 0.5, k)), vec3(0.3, 0.3, 0.38), smoothstep(0.6, 0.85, k)), steel = mix(vec3(0.07, 0.08, 0.13), vec3(0.24, 0.22, 0.27), h1(seed.add(4.4))), skin = mix(wall, steel, glassy), body = skin.mul(vec3(3.4, 1.5, 0.95).mul(clamp(dot(N, sun), 0, 1)).add(mix(vec3(0.2, 0.17, 0.34), vec3(0.26, 0.28, 0.62), N.y.mul(0.5).add(0.5))).mul(this.dusk).add(this.haze(N).mul(0.14)))
      // every pane hangs a little differently, so every pane mirrors another piece of the sky; behind it is a lamp, a blind, or night
      const bent = normalize(N.add(vec3(dice2.x.sub(0.5), dice2.y.sub(0.5).mul(0.7), dice.sub(0.5)).mul(mix(float(0.045), float(0.014), blur)))), Q = bounce(V.negate(), bent), F = pow(clamp(dot(N, V), 0, 1).oneMinus(), 4).mul(0.75).add(mix(float(0.1), float(0.3), glassy)), seen = mix(this.below(Q).mul(0.7), this.sky(Q, float(3)), smoothstep(-0.1, 0.05, Q.y))
      const busy = h2(vec2(floor(id.x.div(mix(float(2), float(7), h1(seed.add(6.1))))), id.y).add(seed.mul(53))), share = mix(float(0.7), float(0.36), this.night), lamp = step(share, busy).mul(mix(float(0.22), float(1), step(0.3, dice))).mul(dice2.y.mul(dice2.y).mul(0.8).add(0.2)), behind = mix(float(0.45), float(1.35), smoothstep(-0.4, 0.42, f.y.sub(0.5))).mul(mix(float(1), float(0.4), step(f.y, dice2.x.mul(0.5)).mul(step(0.6, dice2.y)))), bar = line(fract(f.x.mul(2).add(0.5)), float(0.465), px.mul(2)).oneMinus().mul(0.55).add(0.45), hue = mix(vec3(2.9, 1.5, 0.62), vec3(1.9, 1.75, 1.6), step(0.74, h1(seed.add(3.3)).mul(0.5).add(dice.mul(0.5))))
      const room = vec3(0.01, 0.012, 0.024).add(hue.mul(mix(lamp.mul(behind).mul(bar), share.oneMinus().mul(0.36), blur))), top = mix(vec3(0.1, 0.09, 0.14), vec3(0.2, 0.18, 0.24), h1(seed.add(8))).mul(vec3(1.6, 1.0, 1.0)), c = mix(mix(mix(body, room.add(seen.mul(F)), on), top, roof), vec3(0.08, 0.07, 0.12), mast).toVar()
      c.assign(mix(c, vec3(26, 1.6, 1.2).mul(smoothstep(0.0, 0.5, sin(this.time.mul(1.5).add(seed.mul(20))))).add(vec3(0.6, 0.04, 0.03)), red))
      // the clouds lap at its foot
      const over = P.y.add(this.high).sub(SEA).sub(cloudAt), wisp = texture(this.tops, vec2(across.mul(0.012).add(seed), tall.mul(0.013).add(this.time.mul(0.004)))).b, lap = exp(over.sub(wisp.mul(26)).add(6).max(0).div(-9)).max(exp(over.max(0).div(-30)).mul(0.72)), dir = P.sub(cameraPosition).div(length(P.sub(cameraPosition)))
      const near = over.max(0), cloudy = this.cloud({ ...there, at: there.at.add(vec2(near.mul(0.9), near.mul(-0.55))) }, P, dir), high = mix(vec3(0.3, 0.26, 0.56), vec3(1.25, 0.6, 0.66), clamp(dot(N, sun), 0, 1).mul(0.7).add(pow(this.toWest(dir), 3).mul(0.3)))
      return this.finish(this.through(mix(c, mix(high.mul(this.dusk), cloudy, exp(near.div(-22))), lap), P), P)
    })()
    for (const [form, [A, B, C]] of Object.entries(all)) {
      const g = new T.InstancedBufferGeometry(), o = form === 'box' ? new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0) : new T.CylinderGeometry(0.5, 0.5, 1, 40, 1).translate(0, 0.5, 0); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, o.attributes[k]); g.setIndex(o.index); g.setAttribute('around', new T.BufferAttribute(new Float32Array(o.attributes.position.count).fill(form === 'box' ? 0 : 1), 1))
      g.setAttribute('siteA', new T.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('siteB', new T.InstancedBufferAttribute(new Float32Array(B), 4)); g.setAttribute('siteC', new T.InstancedBufferAttribute(new Float32Array(C), 2)); g.instanceCount = A.length / 4; const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'towers ' + form; mesh.layers.enable(6); mesh.renderOrder = 1; this.group.add(mesh)
    }
  }
  update(dt) { this.time.value += dt; this.above.time.value += dt }
}
export { S as toSun, If, min }
