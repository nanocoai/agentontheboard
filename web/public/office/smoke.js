// The smoke of the engines: some hundred soft puffs of many sizes. First they are pushed outwards, low over the clouds, then the
// rim rolls up; a trail hangs under the tower while it climbs. Near the fire they shine yellow, far from it they are violet.
// Where a puff touches the clouds it fades by the distance between the two, so there is no line.
import * as T from 'three/webgpu'
import { Fn, attribute, cameraPosition, clamp, cos, distance, dot, exp, float, length, max, mix, normalize, positionGeometry, positionWorld, sin, smoothstep, sqrt, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { SEA } from './city.js'
import { SUN } from './plan.js'
const { exp: E, sin: S, cos: C, min, max: X, PI, hypot } = Math, fade = (a, b, x) => { const t = min(1, X(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }, LONG = 84
export class Smoke {
  constructor(tower, city) {
    this.city = city; let s = 5; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, N = phone ? 220 : 540, M = phone ? 70 : 160; this.on = false; this.clock = 0; this.run = 0; this.valley = 0; this.time = 0
    this.skirt = Array.from({ length: N }, () => { const w = rnd(), close = rnd() < 0.3, u = close ? rnd() * 0.4 : rnd() ** 0.58; return { a: rnd() * PI * 2, u, v: rnd(), born: close ? 0.3 + rnd() * 4.4 : rnd() ** 1.6 * 3.4, size: w < 0.45 ? 2 + rnd() * 2.2 : w < 0.84 ? 4.2 + rnd() * 2.8 : 6.8 + rnd() * 2.6, turn: (rnd() - 0.5) * 0.7, seed: rnd(), thick: 0.6 + rnd() * 0.35 } })
    this.trail = Array.from({ length: M }, (_, i) => ({ d: (i + rnd()) / M * LONG, a: rnd() * PI * 2, v: rnd() ** 0.6, size: 0.55 + rnd() ** 2 * 0.9, turn: (rnd() - 0.5) * 0.9, seed: rnd(), thick: 0.6 + rnd() * 0.3 })); this.list = [...this.skirt, ...this.trail].map(() => new Float32Array(9))
    // a round leaf with some corners inside, so that its height over the clouds is known at many places
    const pos = [0, 0, 0], idx = [], K = 10; for (const [i, r] of [0.55, 1.05].entries()) for (let k = 0; k < K; k++) { const a = (k + i * 0.5) / K * PI * 2; pos.push(C(a) * r, S(a) * r, 0) } for (let k = 0; k < K; k++) { const n = (k + 1) % K; idx.push(0, 1 + k, 1 + n, 1 + k, 1 + K + k, 1 + n, 1 + n, 1 + K + k, 1 + K + n) }
    const m = this.material = new T.NodeMaterial(), a = attribute('spot', 'vec4'), b = attribute('own', 'vec4'), p = positionGeometry, right = this.right = uniform(new T.Vector3(1, 0, 0)), up = this.up = uniform(new T.Vector3(0, 1, 0)), at = a.xyz.add(right.mul(p.x).mul(a.w)).add(up.mul(p.y).mul(a.w)), c = cos(b.x), n = sin(b.x)
    Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); m.positionNode = at
    const over = at.y.add(city.high).sub(SEA).sub(city.surface(at.xz).y), uv4 = varying(vec4(p.x, p.y, p.x.mul(c).sub(p.y.mul(n)), p.x.mul(n).add(p.y.mul(c)))), k = varying(vec4(b.y, b.z.mul(smoothstep(a.w.mul(-0.12), a.w.mul(0.6), over)).mul(smoothstep(2, 14, distance(a.xyz, cameraPosition).sub(a.w.mul(0.6)))), c, n)), sun = vec3(...new T.Vector3(...SUN).normalize().toArray()), roll = varying(b.w)
    m.fragmentNode = Fn(() => {
      const P = positionWorld, q = uv4.zw, r2 = dot(uv4.xy, uv4.xy), n1 = texture(city.tops, q.mul(0.21).add(vec2(k.x.mul(7.3), k.x.mul(3.1).sub(roll)))).bias(1.1), n2 = texture(city.tops, q.mul(0.55).add(vec2(k.x.mul(13.7), k.x.mul(9.9).add(roll.mul(0.6))))).bias(0.8)
      const thick = float(1).sub(r2).mul(1.1).add(n1.b.sub(0.45).mul(1.05)).add(n2.b.sub(0.45).mul(0.45)).sub(0.16), alpha = smoothstep(0, 0.8, thick).mul(smoothstep(0.7, 1.02, r2).oneMinus()).mul(k.y), g = n1.rg.mul(0.14).add(n2.rg.mul(0.065)), slope = vec2(g.x.mul(k.z).add(g.y.mul(k.w)), g.y.mul(k.z).sub(g.x.mul(k.w))), eye = normalize(cameraPosition.sub(P)), N = normalize(right.mul(uv4.x.sub(slope.x)).add(up.mul(uv4.y.sub(slope.y))).add(eye.mul(sqrt(max(float(1).sub(r2), 0.06)))))
      const F = vec3(0, -18, 0).sub(P), d = length(F), fold = smoothstep(0.12, 0.62, n1.b.mul(0.7).add(n2.b.mul(0.3))), face = clamp(dot(N, F.div(d)).mul(0.58).add(0.42), 0, 1), hot = face.mul(exp(d.div(-10)).mul(15).add(exp(d.div(-27)).mul(3.6)).add(exp(d.div(-80)).mul(0.42))).mul(fold.mul(0.45).add(0.55)).add(exp(d.div(-13)).mul(7)).add(exp(d.div(-30)).mul(0.6)).mul(city.burn)
      const hue = mix(mix(vec3(1.0, 0.27, 0.13), vec3(1.0, 0.5, 0.2), smoothstep(0.25, 2.4, hot)), vec3(1.0, 0.8, 0.48), smoothstep(2, 9, hot)), wrap = clamp(dot(N, sun).add(0.5).div(1.5), 0, 1), sky = mix(vec3(0.12, 0.11, 0.33), vec3(0.46, 0.41, 0.82), N.y.mul(0.5).add(0.5)).add(vec3(1.7, 0.74, 0.7).mul(wrap.mul(wrap)).mul(0.62)).mul(fold.mul(0.5).add(0.5)).mul(city.dusk)
      return vec4(city.finish(city.through(sky.add(hue.mul(hot)), P), P).rgb.mul(alpha), alpha)
    })()
    this.meshes = [7, 9].map((order, i) => { const g = new T.InstancedBufferGeometry(), buf = new T.InstancedInterleavedBuffer(new Float32Array((N + M) * 8), 8, 1); buf.setUsage(T.DynamicDrawUsage); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.setAttribute('spot', new T.InterleavedBufferAttribute(buf, 4, 0)); g.setAttribute('own', new T.InterleavedBufferAttribute(buf, 4, 4)); g.instanceCount = 1; const mesh = new T.Mesh(g, m); Object.assign(mesh, { frustumCulled: false, renderOrder: order, name: `smoke ${i}`, visible: false }); mesh.buf = buf; tower.group.add(mesh); return mesh })
  }
  // clock: seconds since the engines hit the clouds; high: how far the tower is up, fast: how fast it climbs; look: the side of the
  // eye, where the wall of smoke stays low
  update(dt, camera, { high, fast, burn, look }) {
    const [A, B] = this.meshes; A.visible = B.visible = this.on; if (!this.on) return; this.time += dt; this.run += dt * (X(0, fast) + 17); const e = camera.matrixWorld.elements, c = camera.position; this.right.value.set(e[0], e[1], e[2]); this.up.value.set(e[4], e[5], e[6]); const fx = -e[8], fy = -e[9], fz = -e[10], { x: ringAt, y: ringHigh } = this.city.blast.value, wide = ringAt * 0.16 + 9; let n = 0
    const add = (x, y, z, size, turn, seed, alpha, roll) => { if (alpha < 0.012) return; const o = this.list[n++], d = (x - c.x) * fx + (y - c.y) * fy + (z - c.z) * fz; if (d < -size) { n--; return } o[0] = x; o[1] = y; o[2] = z; o[3] = size; o[4] = turn; o[5] = seed; o[6] = alpha; o[7] = roll; o[8] = d }
    if (high < 260) for (const p of this.skirt) {
      const age = this.clock - p.born; if (age <= 0) continue; const da = Math.abs(((p.a - look) / (PI * 2) % 1 + 1.5) % 1 - 0.5) * PI * 2, low = 1 - 0.66 * E(-((da / 0.7) ** 2)), front = 1 - E(-age / 1.35), roll = 1 - E(-age / 2.1), size = p.size * (0.5 + 0.85 * front) + p.u * age * 0.35, r = 7 + (15 + 60 * p.u) * low * front + age * 0.9, rise = (1.4 + 20 * p.u ** 1.6 * (0.3 + 0.7 * p.v)) * roll * (0.35 + 0.65 * low), a = p.a + p.turn * 0.12 * age
      add(-C(a) * r + S(p.seed * 40 + age * 0.8) * 0.9 * p.u, SEA - high + size * 0.34 + rise + ringHigh * E(-(((r - ringAt) / wide) ** 2)) * 0.8 + S(p.seed * 90 + age * 1.1) * 0.6 * p.u, -S(a) * r, size, p.seed * 6 + age * p.turn, p.seed, p.thick * min(1, age / 0.3) * (1 - fade(7, 12, age)), age * 0.045)
    }
    if (burn > 0.05 && high > 1.5) for (const p of this.trail) { const d = (p.d + this.run) % LONG, k = 1 - E(-d / 17), y = -18 - d, w = y + high - SEA; if (w < -2) continue; const r = (3.2 + 9.5 * k) * p.v + 22 * E(-X(0, w) / 8), size = (3.2 + 8 * k) * p.size + 4 * E(-X(0, w) / 9); add(-C(p.a + d * 0.012) * r, y, -S(p.a + d * 0.012) * r, size, p.seed * 6 + d * 0.03 * p.turn, p.seed, p.thick * fade(1, 9, d) * (1 - fade(0.62, 1, d / LONG)) * fade(-2, 6, w) * min(1, (high - 1.5) / 7) * min(1, burn * 1.6), d * 0.012) }
    // from far to near; those behind the engines are drawn before the fire, the others after it
    const l = this.list.slice(0, n).sort((a, b) => b[8] - a[8]), axis = (0 - c.x) * fx + (-20 - c.y) * fy + (0 - c.z) * fz, cut = l.findIndex(o => o[8] < axis), first = cut < 0 ? n : cut
    for (const [mesh, from, to] of [[A, 0, first], [B, first, n]]) { const f = mesh.buf.array; for (let i = from; i < to; i++) f.set(l[i].subarray(0, 8), (i - from) * 8); mesh.geometry.instanceCount = X(1, to - from); if (to === from) f.fill(0, 0, 8); mesh.buf.clearUpdateRanges?.(); mesh.buf.addUpdateRange?.(0, X(8, (to - from) * 8)); mesh.buf.needsUpdate = true }
  }
}
export { hypot }
