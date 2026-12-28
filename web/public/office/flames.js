// The fire under the engines: thirteen flames, each a hot thin one inside a wide soft one. Every flame is a skin of light: it is
// brightest where one looks straight at it and fades to its edge, so it looks full without any smoke or dice.
import * as T from 'three/webgpu'
import { Fn, attribute, cameraPosition, cos, dot, exp, float, fract, length, mix, normalize, positionGeometry, positionWorld, pow, sin, smoothstep, sqrt, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { SEG } from './plan.js'
export class Flames {
  constructor(tower, city) {
    const U = phone ? 18 : 30, V = phone ? 16 : 26, pos = [], idx = []; for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) pos.push(i / U, j / V, 0); for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + U + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) }
    // one: x, z, how high its mouth is, how wide. soft: 0 the hot one, 1 the wide one; when it lights
    const A = [], B = [], put = (x, z, y, r, on) => { for (const s of [0, 1]) { A.push(x, z, y, r); B.push(s, on, A.length * 0.377 % 1) } }; for (let i = 0; i < 12; i++) { const a = (i + 0.5) * SEG; put(-Math.cos(a) * 10.3, -Math.sin(a) * 10.3, -8.3, 1.72, (i * 5 % 12) / 12 * 0.75) } put(0, 0, -9.8, 3.2, 0.86)
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.setAttribute('one', new T.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('how', new T.InstancedBufferAttribute(new Float32Array(B), 3)); g.instanceCount = B.length / 3
    // power: 0 to 1, each engine comes when it is its turn; push: how long the flames are
    const power = this.power = uniform(0), time = this.time = uniform(0), one = attribute('one', 'vec4'), how = attribute('how', 'vec3'), p = positionGeometry, soft = how.x, on = smoothstep(how.y, how.y.add(0.13), power), a = p.x.mul(Math.PI * 2), v = p.y, r0 = one.w
    const long = r0.mul(mix(float(11), float(14.5), soft)).mul(on).mul(sin(time.mul(31).add(how.z.mul(40))).mul(0.035).add(sin(time.mul(17.3).add(how.z.mul(90))).mul(0.05)).add(1)), belly = sin(pow(v, 0.62).mul(2.6)).mul(0.42).add(1).mul(sqrt(v.oneMinus().max(0)).mul(0.75).add(0.25)).mul(v.pow(5).oneMinus()), r = r0.mul(mix(float(0.62), float(1.02), soft)).mul(belly).mul(on), sway = v.mul(v).mul(r0).mul(0.35)
    const c = cos(a), s = sin(a); m0(this).positionNode = vec3(one.x.add(c.mul(r)).add(sin(time.mul(23).add(v.mul(8)).add(how.z.mul(50))).mul(sway)), one.z.sub(v.mul(long)), one.y.add(s.mul(r)).add(sin(time.mul(19).add(v.mul(7)).add(how.z.mul(70))).mul(sway)))
    const N0 = varying(vec3(c, v.sub(0.3).mul(0.25), s)), k = varying(vec4(v, soft, on, p.x)), seed = varying(how.z), { light } = tower
    this.material.fragmentNode = Fn(() => {
      const V0 = normalize(cameraPosition.sub(positionWorld)), flat = normalize(vec3(V0.x, V0.y.mul(0.35), V0.z)), nv = dot(normalize(N0), flat).abs(), full = smoothstep(0.02, 0.92, nv), rush = texture(city.tops, vec2(k.w.mul(2), k.x.mul(0.9).sub(time.mul(3.1)).add(seed))).level(2).b, rush2 = texture(city.tops, vec2(k.w.mul(4).add(0.4), k.x.mul(2.1).sub(time.mul(5.2)).add(seed.mul(3)))).level(2).b, streak = rush.mul(0.6).add(rush2.mul(0.5)).add(0.42)
      const x = fract(k.x.mul(7.5).sub(0.1)).sub(0.5), knots = exp(x.mul(x).mul(-26)).mul(exp(k.x.mul(-2.6))).mul(2.6), hot = mix(mix(vec3(1.5, 1.55, 2.9), vec3(2.3, 1.02, 0.25), smoothstep(0, 0.2, k.x)), vec3(1.9, 0.36, 0.07), smoothstep(0.2, 0.85, k.x)).mul(knots.add(0.55)), wide = mix(mix(vec3(0.24, 0.2, 0.75), vec3(0.95, 0.33, 0.085), smoothstep(0, 0.2, k.x)), vec3(0.8, 0.13, 0.05), smoothstep(0.25, 1, k.x)), body = rush.mul(0.6).add(rush2.mul(0.5)), lick = smoothstep(k.x.mul(0.85).sub(0.3), k.x.mul(0.85).add(0.08), body)
      const e = mix(hot.mul(pow(full, 1.7)), wide.mul(pow(full, 1.35)), k.y).mul(streak).mul(lick).mul(pow(k.x.oneMinus().max(0), 0.6)).mul(k.z), q = squash(e.mul(light.exposure)), top = q.r.max(q.g).max(q.b); void float; void length; return vec4(q, top)
    })()
    this.mesh = new T.Mesh(g, this.material); Object.assign(this.mesh, { frustumCulled: false, renderOrder: 8, name: 'flames', visible: false }); tower.group.add(this.mesh)
  }
  update(dt) { this.time.value += dt; this.mesh.visible = this.power.value > 0.001 }
}
const m0 = f => { const m = f.material = new T.NodeMaterial(); return Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }) }
