// What shines over the tower in space besides the sun and the earth: a large moon with its craters, the milky way with its dark
// clouds of dust, and northern lights over the night side. Moon and milky way are painted once and then only looked at.
import * as T from 'three/webgpu'
import { Fn, Loop, abs, atan, attribute, cameraPosition, clamp, cross, dot, exp, float, floor, fract, int, length, max, mix, normalize, positionGeometry, pow, screenUV, sin, smoothstep, sqrt, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { prepared } from '../engine/quad.js'
import { heap } from '../engine/sky.js'
const PI = Math.PI, h2 = p => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)), h22 = p => fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))).mul(43758.5453)), v3 = a => vec3(a.x, a.y, a.z)
// where the moon stands and how wide it is (radians from its middle to its edge); the milky way: the pole of its band, and its bright middle
export const MOON = new T.Vector3(0.72, 0.34, 0.6).normalize(), WIDE = 0.165
const POLE = new T.Vector3(0.42, 0.62, 0.66).normalize(), HEART = new T.Vector3(0.9, 0.42, -0.62), blank = (c, far = T.LinearFilter) => Object.assign(new T.DataTexture(new Uint8Array(c), 1, 1), { needsUpdate: true, magFilter: T.LinearFilter, minFilter: far }) // the sampler of the first picture stays, so it must be a smooth one
HEART.addScaledVector(POLE, -HEART.dot(POLE)).normalize(); const SIDE = new T.Vector3().crossVectors(POLE, HEART)
export class Space {
  constructor() { this.moonMap = texture(blank([128, 128, 150, 255], T.LinearMipmapLinearFilter)); this.wayMap = texture(Object.assign(blank([0, 0, 0, 255]), { wrapS: T.RepeatWrapping })); this.time = uniform(0); this.lens = uniform(new T.Vector3()) }
  // A wide lens pulls round things at the edge of the picture into eggs. The moon stays round: here is how much it has to be pressed, and which way
  through(camera) { const F = camera.getWorldDirection(this.f ??= new T.Vector3()), c = MOON.dot(F), X = this.x ??= new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), MOON).normalize(), Y = this.y ??= new T.Vector3().crossVectors(MOON, X), e = (this.e ??= new T.Vector3()).copy(MOON).multiplyScalar(c).sub(F); if (c < 0.2 || e.lengthSq() < 1e-6) { this.lens.value.set(0, 0, 0); return } e.normalize(); this.lens.value.set(e.dot(X), e.dot(Y), 1 / c - 1) }
  // in strips, so that no picture has to wait for it
  async paint(renderer) {
    const slowly = async (target, f, N) => {
      const m = new T.NodeMaterial(); m.fragmentNode = Fn(f)(); const q = new T.QuadMesh(m), { width: W, height: H } = target; await prepared(renderer, q, target)
      target.scissorTest = true; for (let i = 0; i < N; i++) { target.scissor.set(Math.floor(i * W / N), 0, Math.ceil(W / N), H); const was = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = !i; renderer.setRenderTarget(target); q.render(renderer); renderer.setRenderTarget(was); renderer.autoClear = auto; await new Promise(r => setTimeout(r, 24)) } m.dispose()
    }, half = o => ({ type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o })
    // the milky way: along it, and 0.6 to each side of it
    const way = new T.RenderTarget(phone ? 1024 : 2048, phone ? 384 : 768, half()); way.texture.wrapS = T.RepeatWrapping
    await slowly(way, () => {
      const a = screenUV.x.sub(0.5).mul(PI * 2), y = screenUV.y.sub(0.5).mul(1.2), P = vec3(a.cos(), a.sin(), y.mul(1.35)).toVar(), bend = heap(P.mul(2.2).add(5), 4).sub(0.5).mul(0.16), l = y.add(bend.mul(0.7)).toVar(), near = exp(a.mul(a).div(-0.55)), core = exp(a.mul(a).div(-0.075).sub(l.mul(l).div(0.02)))
      const long = (k, across, o, n) => heap(vec3(P.x.mul(k), P.y.mul(k), y.mul(across)).add(o), n), cloud = long(3.4, 7, 11, 5), fine = long(11, 24, 3, 5), l2 = l.mul(l), disc = exp(l2.div(-0.0105)).mul(0.62).add(exp(l2.div(-0.052)).mul(0.3)).add(exp(l2.div(-0.16)).mul(0.07)), stars = cloud.mul(0.95).add(fine.mul(0.55)).add(0.12)
      // dust: a long dark rift that splits the band, with branches; what shines through it turns red
      const warp = vec3(cloud, fine, cloud).mul(0.9), rift = smoothstep(0.4, 0.64, heap(vec3(P.x.mul(2.6), P.y.mul(2.6), y.mul(8)).add(warp).add(21), 6)).mul(exp(l.add(0.018).add(fine.sub(0.5).mul(0.05)).pow(2).div(-0.0042))), arms = smoothstep(0.5, 0.7, heap(vec3(P.x.mul(7), P.y.mul(7), y.mul(17)).add(warp.mul(1.3)).add(41), 5)).mul(exp(l2.div(-0.022))), dust = rift.mul(1.5).add(arms.mul(0.75))
      const light = disc.mul(stars).mul(near.mul(1.35).add(0.5)).add(core.mul(0.85)), warm = mix(vec3(0.66, 0.78, 1.0), vec3(1.0, 0.83, 0.64), clamp(near.mul(0.75).add(core).add(cloud.sub(0.5).mul(0.5)), 0, 1))
      const c = warm.mul(light).mul(exp(dust.mul(vec3(-1.35, -1.75, -2.1)))).toVar(), rose = smoothstep(0.68, 0.8, long(9, 16, 70, 4)).mul(exp(l2.div(-0.006))); c.addAssign(vec3(0.8, 0.13, 0.26).mul(rose).mul(0.3)); return vec4(c, light.mul(exp(dust.mul(-1.2))))
    }, 12); this.wayMap.value = way.texture
    // the moon, flat like a map around the point that looks at us: first how high it is, then how steep and how light
    const N = phone ? 512 : 1024, high = new T.RenderTarget(N, N, half()), moon = new T.RenderTarget(N, N, half({ generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })), at = () => screenUV.mul(2).sub(1).mul(1.6)
    await slowly(high, () => {
      const p = at(), rough = heap(vec3(p.mul(3.1), 4), 6), sea = smoothstep(0.5, 0.62, heap(vec3(p.mul(1.15).add(1.7), 9), 4).add(rough.sub(0.5).mul(0.18))).toVar(), h = rough.mul(0.05).mul(sea.mul(-0.8).add(1)).toVar(), rays = float(0).toVar()
      for (const [n, share, deep] of [[1.3, 0.72, 0.5], [3.1, 0.6, 0.55], [7.3, 0.55, 0.62], [17, 0.6, 0.6], [39, 0.55, 0.55]]) {
        const q = p.mul(n).add(n * 3.7), i = floor(q), f = fract(q); Loop({ start: int(-1), end: int(1), condition: '<=' }, { start: int(-1), end: int(1), condition: '<=' }, ({ i: y, j: x }) => {
          const c = i.add(vec2(float(x), float(y))), o = h22(c.add(n * 3.1)), k = h2(c.add(n * 7.7)), r = mix(float(0.1), float(0.4), k.mul(k)), e = vec2(float(x), float(y)).add(o.mul(0.6).add(0.2)).sub(f), d = length(e).mul(e.y.atan(e.x).mul(5).add(k.mul(40)).sin().mul(0.03).add(1)).div(r), on = step(h2(c.add(n * 1.3)), mix(float(share), float(share * 0.2), sea)), bowl = mix(float(-1), float(0.34), smoothstep(0.45, 1.0, d)), out = float(0.34).mul(exp(d.sub(1).mul(-4.2)))
          h.addAssign(mix(out, bowl, step(d, 1)).add(exp(d.mul(d).mul(-60)).mul(step(0.24, r)).mul(0.5)).mul(r).mul(deep / n).mul(on)); if (n < 8) rays.addAssign(on.mul(step(0.9, k)).mul(exp(d.mul(-0.55))).mul(pow(e.y.atan(e.x).mul(9).add(k.mul(90)).sin().mul(0.5).add(0.5), 3).mul(0.7).add(0.3)))
        })
      }
      return vec4(h, sea, rays, rough)
    }, 10)
    await slowly(moon, () => { const e = 1 / N, u = screenUV, s = (x, y) => texture(high.texture, u.add(vec2(x * e, y * e))).level(0), c = s(0, 0), dx = s(1, 0).r.sub(s(-1, 0).r).div(2 * e * 3.2), dy = s(0, 1).r.sub(s(0, -1).r).div(2 * e * 3.2); return vec4(dx, dy, mix(float(0.86), float(0.36), c.g).add(c.b.min(1).mul(0.3)).add(c.a.sub(0.5).mul(0.24)), 1) }, 6); high.dispose(); this.moonMap.value = moon.texture
  }
  // W: where one looks, in the frame of the stars
  way(W) { const p = vec3(dot(W, v3(HEART)), dot(W, v3(SIDE)), dot(W, v3(POLE))), at = vec2(atan(p.y, p.x).div(PI * 2).add(0.5), p.z.div(1.2).add(0.5)); return this.wayMap.sample(at).level(0).mul(smoothstep(0.5, 0.6, abs(p.z)).oneMinus()) }
  // the moon in front of what is behind it (c). free: 0 where the earth hides it
  moon(D, c, sun, free) {
    const X = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), MOON).normalize(), Y = new T.Vector3().crossVectors(MOON, X), mu = dot(D, v3(MOON)), s = Math.sin(WIDE), p0 = vec2(dot(D, v3(X)), dot(D, v3(Y))).div(s), p = p0.add(this.lens.xy.mul(dot(p0, this.lens.xy)).mul(this.lens.z)).toVar(), r2 = dot(p, p), r = sqrt(r2), front = step(0, mu), z = sqrt(max(r2.oneMinus(), 0)), px = length(vec2(r.dFdx(), r.dFdy())).max(1e-4), on = smoothstep(float(1).add(px), float(1).sub(px), r).mul(front), q = p.mul(clamp(r, 1e-4, 1).asin().div(r.max(1e-4))).div(1.6).mul(0.5).add(0.5), m = this.moonMap.sample(q).toVar()
    const N = normalize(v3(X).mul(p.x.sub(m.r.mul(0.85))).add(v3(Y).mul(p.y.sub(m.g.mul(0.85)))).sub(v3(MOON).mul(z.max(0.05)))), l = dot(N, sun).max(0), flat = dot(normalize(v3(X).mul(p.x).add(v3(Y).mul(p.y)).sub(v3(MOON).mul(z))), sun), lit = pow(l, 0.62).mul(smoothstep(-0.06, 0.12, flat)), look = vec3(1.5, 1.42, 1.3).mul(m.b).mul(lit).add(vec3(0.012, 0.018, 0.034).mul(m.b))
    const off = r.sub(1).max(0), halo = vec3(0.12, 0.135, 0.17).mul(exp(off.mul(-7))).add(vec3(0.028, 0.034, 0.05).mul(exp(off.mul(-1.3)))).mul(front).mul(on.oneMinus()); return mix(c, look, on.mul(free)).add(halo.mul(free))
  }
  // what a smooth body mirrors of it: the thin blue line of the air over the earth's edge, and the moon
  shine(d, rough, over, west) { const e = rough.mul(rough).mul(0.5).add(0.012), line = exp(over.add(0.012).div(e.add(0.02)).pow(2).negate()).mul(float(0.032).div(e.add(0.02))), m = dot(d, v3(MOON)), soft = rough.mul(rough).mul(0.6).add(0.004); return mix(vec3(0.05, 0.3, 0.22), vec3(0.7, 1.15, 2.4), smoothstep(0.2, 0.75, west)).mul(line).mul(1.3).add(vec3(1.25, 1.2, 1.08).mul(smoothstep(float(Math.cos(WIDE)).sub(soft), float(Math.cos(WIDE)).add(soft.mul(0.5)), m).mul(float(1).div(rough.mul(rough).mul(26).add(1))))) }
  // northern lights. h: how high over the edge of the earth, dark: 1 on its night side
  aurora(D, h, dark, tops) {
    const a = atan(D.z, D.x).div(PI * 2), t = this.time, n = (k, y, v) => texture(tops, vec2(a.mul(k).add(t.mul(v)), y)).level(k > 30 ? 1 : 2).b
    const one = (o, v, base) => {
      const wave = n(3, 0.21 + o, 0.0011 * v).sub(0.42).mul(0.075).add(n(11, 0.47 + o, -0.002 * v).sub(0.42).mul(0.014)), y = h.sub(wave.add(base).max(0.007)), long = smoothstep(0.4, 0.66, n(2, 0.63 + o, -0.0016 * v)), ray = pow(n(23, 0.37 + o, 0.004 * v).mul(0.6).add(n(61, 0.81 + o, -0.007 * v).mul(0.55)), 3).mul(4.2), up = max(y, 0).div(mix(float(0.03), float(0.1), n(7, 0.11 + o, 0.003 * v))), edge = smoothstep(-0.003, 0.0012, y)
      const hue = mix(mix(vec3(0.16, 1.0, 0.42), vec3(0.08, 0.6, 0.7), smoothstep(0.15, 1.0, up)), vec3(0.62, 0.16, 0.9), smoothstep(0.55, 1.9, up)); return hue.mul(edge.mul(exp(up.mul(-1.7)).mul(ray.mul(0.9).add(0.12)).add(exp(up.mul(-9)).mul(0.55))).mul(long))
    }
    return one(0, 1, 0.02).add(one(0.29, -1.3, 0.034).mul(0.5)).mul(dark)
  }
  // the lights of streets, one point in each cell. u: the place, wide: how much of it one point of the picture covers
  streets(u, wide, many) { const f = (n, share) => { const q = u.mul(n), i = floor(q), o = h22(i.add(3)), k = h2(i.add(9)), px = wide.mul(n), size = max(px.mul(0.75), 0.16), d = length(fract(q).sub(o.mul(0.7).add(0.15))).div(size), point = exp(d.mul(d).negate()).mul(k.mul(k).mul(k).mul(3.4).add(0.12)).mul(float(0.16).div(size).pow(2)).mul(9); return mix(point, float(0.55), smoothstep(0.35, 0.8, px)).mul(step(share, h2(i.add(27)))) }; return f(many, 0.25).add(f(many.mul(3.7), 0.35).mul(0.6)) }
}
// Fine dust in the sun around whoever flies. Every grain is a soft point; in fast flight it becomes a line, so that one feels how fast.
export class Dust {
  constructor(s) {
    const many = phone ? 260 : 760, g = new T.InstancedBufferGeometry(), own = new Float32Array(many * 4); let z = 7; const rnd = () => { z = Math.imul(z ^ z >>> 15, 0x2c1b3c6d) + 0x6d2b79f5 | 0; return ((z ^ z >>> 14) >>> 0) / 4294967296 }; for (let i = 0; i < own.length; i++) own[i] = rnd()
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('own', new T.InstancedBufferAttribute(own, 4)); g.instanceCount = many; this.s = s; this.go = uniform(new T.Vector3()); this.on = uniform(0); this.px = uniform(0.001); this.was = new T.Vector3(); this.v = new T.Vector3()
    const m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    const o = attribute('own', 'vec4'), p = positionGeometry, box = 19, c = o.xyz.mul(box).add(vec3(0.07, 0.045, -0.06).mul(s.city.above.time)), at = fract(c.sub(cameraPosition).div(box)).sub(0.5).mul(box), l = length(at), eye = at.div(l.max(0.01)), size = max(o.w.pow(3).mul(0.021).add(0.0045), l.mul(this.px).mul(0.85)), fast = this.go, side = normalize(cross(fast.add(vec3(1e-4, 2e-4, 0)), eye)), up = cross(eye, side), long = length(fast), P = at.add(cameraPosition).add(side.mul(p.x).mul(size)).add(up.mul(p.y).mul(size.add(long.mul(0.5))))
    m.positionNode = P; const near = smoothstep(0.35, 1.1, l).mul(smoothstep(box * 0.5, box * 0.34, l)), thin = o.w.pow(3).mul(0.021).add(0.0045).div(size), k = varying(near.mul(thin.mul(thin)).mul(float(1).div(long.mul(9).add(1))).mul(sin(s.city.above.time.mul(o.x.mul(2.4).add(0.7)).add(o.y.mul(50))).mul(0.42).add(0.58))), q = varying(p.xy)
    const L = s.light.to, a = dot(L.xz, L.xz), b = dot(P.xz, L.xz), rr = dot(P.xz, P.xz), hit = smoothstep(-6, 6, b.mul(b).sub(a.mul(rr.sub(240)))).mul(step(b, 0)), hue = varying(mix(vec3(1.25, 1.12, 0.95), vec3(0.24, 0.34, 0.62), hit).add(vec3(0.9, 0.55, 0.28).mul(exp(sqrt(rr).sub(15).max(0).div(-5)))))
    m.fragmentNode = Fn(() => vec4(squash(hue.mul(exp(dot(q, q).mul(-3.2))).mul(k).mul(3.2).mul(this.on).mul(s.light.exposure)), 0))(); const mesh = this.mesh = new T.Mesh(g, m); mesh.name = 'dust in space'; mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; s.scene.add(mesh)
  }
  update(dt, on) {
    const { camera } = this.s, p = this.v.setFromMatrixPosition(camera.matrixWorld); this.on.value += ((on ? 1 : 0) - this.on.value) * (1 - Math.exp(-dt * 2)); this.mesh.visible = this.on.value > 0.01; this.px.value = 2 * Math.tan(camera.fov * PI / 360) / innerHeight
    const g = this.go.value, k = 1 - Math.exp(-dt * 12), d = p.distanceTo(this.was) < 2 ? 0.045 / Math.max(dt, 1e-3) : 0; g.x += ((p.x - this.was.x) * d - g.x) * k; g.y += ((p.y - this.was.y) * d - g.y) * k; g.z += ((p.z - this.was.z) * d - g.z) * k; this.was.copy(p)
  }
}
