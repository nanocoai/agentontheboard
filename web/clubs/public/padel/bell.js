// SPDX-License-Identifier: Apache-2.0
// The ship's bell over the head of the court. It hangs dark and still while the whale's heart is filling. When the heart is full it comes to
// light and sways a little, so that everybody sees: somebody may ring it. When it is rung, twelve seconds later the whale goes.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cos, dot, exp, float, mix, normalize, positionGeometry, positionWorld, pow, sin, smoothstep, step, varying, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { mirrored } from '../engine/built.js'
import { squash } from '../engine/light.js'
import { BRASS, gilt } from './gilt.js'
import { Haze, add } from './lamps.js'
import { clamp } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { PI, exp: fade, max: most, sin: si, cos: co } = Math, near = (a, b, k, dt) => a + (b - a) * (1 - fade(-dt * k))
export const AT = V(0, 5.62, -10.09) // where it hangs: its yoke
const BIG = 1.24, KIND = { brass: 0, wood: 1, rope: 2 }, STILL = 0, SWINGS = 1, TONGUE = 2
// the bell from its crown down to the lip, and inside up again: [radius, height]
const LINE = [[0.02, 0], [0.1, 0], [0.165, -0.018], [0.225, -0.06], [0.258, -0.13], [0.272, -0.22], [0.279, -0.3], [0.292, -0.312], [0.292, -0.33], [0.286, -0.345], [0.302, -0.48], [0.332, -0.6], [0.378, -0.7], [0.436, -0.78], [0.462, -0.8], [0.478, -0.806], [0.494, -0.83], [0.508, -0.86], [0.498, -0.88], [0.466, -0.868], [0.41, -0.8], [0.345, -0.68], [0.3, -0.54], [0.27, -0.34], [0.235, -0.14], [0.12, -0.07], [0.02, -0.066]], INNER = 19

export class Bell {
  constructor(s) { Object.assign(this, { s, angle: 0, speed: 0, tongue: 0, tongueSpeed: 0, time: 0, on: 0, hit: 0 }); this.lit = uniform(0); this.flash = uniform(0); this.swing = uniform(0); this.beat = uniform(0); this.clock = uniform(0) }
  build() {
    const pos = [], nrm = [], how = [], idx = [], put = (P, N, kind, part, inner = 0, v = 0) => { pos.push(P.x, P.y, P.z); nrm.push(N.x, N.y, N.z); how.push(kind, part, inner, v); return pos.length / 3 - 1 }
    // a turned thing round the y axis, and a tube along points
    const turned = (line, n, kind, part, { inner = () => 0, x = 0, y = 0 } = {}) => { const N = line.length, from = pos.length / 3; for (let j = 0; j < N; j++) { const a = line[most(0, j - 1)], b = line[Math.min(N - 1, j + 1)], nr = a[1] - b[1], ny = b[0] - a[0]; for (let i = 0; i <= n; i++) { const t = i / n * 2 * PI; put(V(x + co(t) * line[j][0], y + line[j][1], si(t) * line[j][0]), V(co(t) * nr, ny, si(t) * nr).normalize(), kind, part, inner(j), line[j][1]) } } for (let j = 0; j < N - 1; j++) for (let i = 0; i < n; i++) { const a = from + j * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) } }
    const tube = (pts, wide, kind, part, sides = 9) => { const c = new T.CatmullRomCurve3(pts), n = pts.length * 4, f = c.computeFrenetFrames(n), from = pos.length / 3, l = c.getLength(); for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), r = typeof wide === 'function' ? wide(i / n) : wide; for (let k = 0; k <= sides; k++) { const t = k / sides * 2 * PI, N = f.normals[i].clone().multiplyScalar(co(t)).addScaledVector(f.binormals[i], si(t)); put(p.clone().addScaledVector(N, r), N, kind, part, 0, i / n * l) } } for (let i = 0; i < n; i++) for (let k = 0; k < sides; k++) { const a = from + i * (sides + 1) + k, b = a + sides + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) } }
    const round = phone ? 30 : 52; turned(LINE.map(([r, y]) => [r * BIG, y * BIG - 0.16]), round, KIND.brass, SWINGS, { inner: j => j >= INNER ? 1 : 0 })
    tube(Array.from({ length: 9 }, (_, i) => { const t = PI * (i / 8) * 1.24 - PI * 0.12; return V(co(t) * 0.085, si(t) * 0.1 - 0.12, 0) }), 0.03, KIND.brass, SWINGS)
    // the arch that carries it stands on the far wall, bent like the ribs of the club, with two shoes of brass
    const a0 = 4.02 - AT.y; tube([V(-0.98, a0, 0), V(-1.02, a0 + 0.62, 0), V(-0.8, -0.34, 0), V(-0.36, 0.0, 0), V(0, 0.07, 0), V(0.36, 0.0, 0), V(0.8, -0.34, 0), V(1.02, a0 + 0.62, 0), V(0.98, a0, 0)], u => 0.058 - 0.016 * si(u * PI), KIND.wood, STILL, 10)
    for (const x of [-0.98, 0.98]) turned([[0.001, 0.16], [0.075, 0.15], [0.08, 0], [0.1, -0.02], [0.001, -0.02]], 14, KIND.brass, STILL, { x, y: a0 })
    tube([V(0, -0.02, -0.1), V(0, 0, 0), V(0, -0.02, 0.1)], 0.034, KIND.brass, STILL) // the hook
    // the tongue, and the rope on it with its knots
    const low = -0.16 - 0.84 * BIG; tube([V(0, -0.3, 0), V(0, -0.7, 0), V(0, low + 0.06, 0)], 0.022, KIND.brass, TONGUE, 7); turned(Array.from({ length: 9 }, (_, i) => { const t = i / 8 * PI; return [si(t) * 0.085 + 0.001, co(t) * 0.1 + low] }), 16, KIND.brass, TONGUE)
    const rope = [V(0, low - 0.08, 0), V(0.012, low - 0.3, 0.01), V(-0.01, low - 0.52, 0), V(0, low - 0.74, 0)]; tube(rope, u => 0.02 + 0.016 * (fade(-(((u - 0.3) * 14) ** 2)) + fade(-(((u - 0.62) * 14) ** 2))), KIND.rope, TONGUE, 8); turned([[0.001, 0.05], [0.04, 0.04], [0.06, 0], [0.045, -0.05], [0.03, -0.08], [0.05, -0.2], [0.035, -0.26], [0.001, -0.262]].map(([r, y]) => [r, y + low - 0.76]), 10, KIND.rope, TONGUE)
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('how', new T.Float32BufferAttribute(how, 4)); g.setIndex(idx)

    const { s } = this, { light } = s, H = attribute('how', 'vec4'), kind = varying(H.x), inner = varying(H.z), along = varying(H.w), a = this.swing.mul(step(0.5, H.y).mul(step(H.y, 1.5))).add(this.beat.mul(step(1.5, H.y))), c = cos(a), q = sin(a), roll = v => vec3(v.x.mul(c).sub(v.y.mul(q)), v.x.mul(q).add(v.y.mul(c)), v.z), m = new T.NodeMaterial(); m.side = T.DoubleSide; m.positionNode = roll(positionGeometry); const N0 = varying(roll(attribute('normal', 'vec3'))), L = varying(positionGeometry)
    m.fragmentNode = Fn(() => {
      const P = positionWorld, N = normalize(N0).toVar(), air = light.air(P, N).toVar(), { gold } = gilt(s, P, N, { hue: BRASS, rough: 0.14, open: false, air }), wood = step(0.5, kind).mul(step(kind, 1.5)), rope = step(1.5, kind), glow = this.lit.add(this.flash), V0 = normalize(cameraPosition.sub(P)), f = pow(dot(N, V0).abs().oneMinus().clamp(), 3)
      // bands of letters nobody can read run round it, and the hands of a hundred journeys have made its lip bright
      const band = smoothstep(0.012, 0.004, abs(L.y.add(0.56))).add(smoothstep(0.012, 0.004, abs(L.y.add(0.86)))).mul(step(kind, 0.5)), old = mix(float(0.62), float(1.1), smoothstep(-0.9, -1.18, L.y)), larch = vec3(0.52, 0.29, 0.12).mul(sin(along.mul(3).add(L.z.mul(120))).mul(0.12).add(0.95)).mul(air.mul(1.05).add(0.02)), twist = sin(along.mul(190).add(L.x.atan(L.z).mul(2))).mul(0.25).add(0.75), hemp = vec3(0.86, 0.72, 0.5).mul(twist).mul(air.mul(0.95).add(glow.mul(vec3(0.5, 0.3, 0.12))))
      const fire = vec3(2.6, 1.25, 0.34).mul(inner).mul(glow).mul(smoothstep(-0.1, -1.1, L.y).mul(0.7).add(0.5)), c = gold.mul(old).mul(band.mul(-0.4).add(1)).mul(inner.mul(-0.6).add(1)).add(fire).add(vec3(1.5, 0.62, 0.16).mul(f.mul(0.55).add(0.05)).mul(glow).mul(inner.oneMinus()).mul(smoothstep(0, -1, L.y).add(0.2))); return light.finish(mix(mix(c, larch, wood), hemp, rope), { P })
    })()
    const bell = this.mesh = new T.Mesh(g, m); bell.position.copy(AT); bell.frustumCulled = false; bell.name = 'bell'; mirrored(bell)
    // what comes out of it when it is awake: a wide soft beam down on the head of the court
    const cone = new T.CylinderGeometry(0.5, 1.75, 4.4, phone ? 24 : 40, 1, true).translate(0, -2.2, 0), b = new T.NodeMaterial(); Object.assign(b, add, { side: T.DoubleSide, forceSinglePass: true }); const Bn = varying(attribute('normal', 'vec3')), B = varying(positionGeometry)
    b.fragmentNode = Fn(() => { const D = normalize(positionWorld.sub(cameraPosition)), e = dot(normalize(vec3(Bn.x, 0, Bn.z)), normalize(vec3(D.x, 0, D.z))).abs(), u = B.y.negate().div(4.4), dust = sin(B.y.mul(3).add(B.x.mul(4)).sub(this.clock)).mul(0.08).add(0.95); return vec4(squash(vec3(1, 0.6, 0.22).mul(pow(e, 2.2)).mul(exp(u.mul(-2.6))).mul(u.oneMinus()).mul(dust).mul(this.lit.mul(0.3).add(this.flash.mul(0.4)))), 0) })()
    const beam = this.beam = new T.Mesh(cone, b); beam.position.set(AT.x, AT.y - 0.16 - 0.8 * BIG, AT.z); beam.frustumCulled = false; beam.renderOrder = 7; beam.name = 'light of the bell'; mirrored(beam)
    this.haze = new Haze(light, [{ at: [AT.x, AT.y - 1.02, AT.z + 0.3], size: 2.5, hue: [1, 0.56, 0.2], strong: 1.15, part: 0 }]); const haze = this.haze.build(); haze.name = 'haze of the bell'; mirrored(haze); this.group = new T.Group(); this.group.add(bell, beam, haze); s.scene.add(this.group); return this
  }
  // where a finger finds it
  get at() { return this.spot ??= V(AT.x, AT.y - 0.75, AT.z) }
  // somebody strikes it. much: 1 a real stroke; it swings out and the tongue follows
  strike(much = 1) { const way = this.speed > 0 ? 1 : -1; this.speed += way * 3.4 * much; this.hit = most(this.hit, much); this.s.song.brass(much) }
  update(dt) {
    const { s } = this, { tank } = s.club, awake = tank.next || s.story.phase === 'journey' && s.story.t < 0.6 ? 1.5 : tank.ready ? 1 : 0; this.time += dt; this.on = near(this.on, awake, awake > this.on ? 1.2 : 2.4, dt); this.hit = near(this.hit, 0, 1.7, dt)
    // a pendulum; while it is awake something moves it all the time, very little
    const want = this.on > 0.02 ? si(this.time * 2.3) * 0.52 * clamp(this.on) * (0.72 + 0.28 * si(this.time * 0.37)) : 0; for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.speed += (want - 10.2 * si(this.angle) - this.speed * 0.36) * h; this.angle += this.speed * h; this.tongueSpeed += ((this.angle - this.tongue) * 30 - 10.2 * si(this.tongue) * 0.4 - this.tongueSpeed * 1.5) * h; this.tongue += this.tongueSpeed * h }
    this.clock.value = this.time; const breath = 0.82 + 0.18 * si(this.time * 2.1); this.swing.value = this.angle; this.beat.value = this.tongue; this.lit.value = this.on * breath; this.flash.value = this.hit * 1.6; this.haze.power.value.x = this.on * breath * 0.9 + this.hit * 1.4; this.beam.visible = this.haze.mesh.visible = this.on > 0.004 || this.hit > 0.01
  }
}
