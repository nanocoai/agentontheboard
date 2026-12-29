// SPDX-License-Identifier: Apache-2.0
// What lives under the court: schools of small fish that shine at their sides, and jellyfish with pulsing bells. Drawn for the
// picture of the deep and, when they rise, in the open air as well.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cos, dot, exp, float, length, mix, normalize, positionGeometry, positionWorld, pow, sin, smoothstep, step, varying, vec3, vec4, max, min } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { net, soft } from '../engine/few.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { listed } from './shape.js'
const TAU = Math.PI * 2, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
// how much light is left after so much water, from a thing up to the skin of the water and on to the eye
export const water = P => { const far = length(P.sub(cameraPosition)), wet = far.mul(P.y.negate().max(0)).div(cameraPosition.y.sub(P.y).max(0.05)).min(far); return exp(vec3(0.24, 0.062, 0.05).mul(wet).negate()) }

// Schools of small fish, as the lamps above the court show them: a dark blue back, silver sides that flash when one of them
// rolls, a thin row of light along the flank. A school is a ribbon: every fish swims where its leader was a moment before.
// Three kinds: the many small silver ones, a few larger ones with a warm stripe, and the slow large ones far below.
const KINDS = [{ share: 0.62, size: 0.25, long: 3.4, wide: 0.75, high: 0.34, hue: [0.35, 0.85, 1.0], warm: 0 }, { share: 0.2, size: 0.46, long: 3.0, wide: 1.0, high: 0.4, hue: [1.0, 0.62, 0.22], warm: 1 }, { share: 0.18, size: 0.66, long: 6.5, wide: 1.9, high: 0.8, hue: [0.3, 1.0, 0.8], warm: 0.25 }]
// in the sky they swim round the club, outside the arches, and high over the head of whoever looks on from behind the court
const round = (k, t, o) => { const a = t * [0.2, -0.16, 0.1][k] + k * 2.1, c = Math.min(1, Math.max(0, (Math.cos(a) - 0.1) / 0.6)), over = c * c * (3 - 2 * c) * [9.5, 9, 0][k]; return o.set(Math.sin(a) * [9.6, 11.2, 19][k], [5.4, 7.2, 1.5][k] + Math.sin(a * 2 + k) * [1.7, 1.5, 4][k] + over, 0.5 + Math.cos(a) * [13.5, 15, 27][k]) }
const lead = (k, t, o, sky) => { if (sky) return round(k, t, o); const a = t * [0.2, -0.155, 0.085][k] + k * 2.3; return o.set(Math.sin(a) * [3.9, 3.2, 8][k] + Math.sin(a * 2.31 + k) * 0.9, [-1.5, -2.3, -5][k] + Math.sin(a * 1.7) * 0.42, 2 + Math.sin(a * 0.5 + k * 1.3) * [8.5, 7, 13][k]) }
export class Fish {
  constructor(n = phone ? 90 : 230) { this.n = n; this.t = 40; this.list = []; this.pull = null; this.wild = 0; this.whirl = 0; this.sky = 0; this.eye = V(); this.glow = uniform(1); this.lamp = uniform(new T.Vector3(0.62, 0.66, 0.66)) }
  build() {
    const rows = phone ? 8 : 15, sides = phone ? 8 : 10, pos = [], nrm = [], tip = [], fins = [], rowsOf = by => Array.from({ length: rows / by + 1 }, (_, i) => rows - i * by), half = u => [0.165 * Math.sin(Math.PI * Math.pow(u, 0.66)) ** 0.85 * (1 - 0.22 * u) + 0.006, 0.082 * Math.sin(Math.PI * Math.pow(u, 0.58)) ** 0.75 * (1 - 0.4 * u) + 0.004]
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= sides; j++) { const u = i / rows, a = j / sides * TAU, [h, w] = half(u), d = 0.02, [h2] = half(Math.min(1, u + d)), [h1] = half(Math.max(0, u - d)); pos.push(Math.sin(a) * w, Math.cos(a) * h, 0.5 - u); const n = V(Math.sin(a) / w, Math.cos(a) / h, (h1 - h2) / (2 * d) / h).normalize(); nrm.push(n.x, n.y, n.z); tip.push(0) }
    const fin = (pts, k) => { const o = pos.length / 3; for (const [x, y, z] of pts) { pos.push(x, y, z); nrm.push(0.5, 0.8, 0); tip.push(k) } for (let i = 1; i < pts.length - 1; i++) fins.push(o, o + i, o + i + 1, o, o + i + 1, o + i) }
    // the tail is a little turned, so that it is not a hair when one looks straight down on it
    fin([[0, 0.01, -0.45], [0.02, 0.1, -0.6], [0.045, 0.2, -0.74], [0.03, 0.15, -0.72], [0.01, 0.03, -0.59]], 1); fin([[0, -0.01, -0.45], [-0.02, -0.1, -0.6], [-0.045, -0.2, -0.74], [-0.03, -0.15, -0.72], [-0.01, -0.03, -0.59]], 1); fin([[0, 0.15, 0.1], [0.012, 0.225, -0.02], [0.008, 0.17, -0.14], [0, 0.13, -0.16]], 0.7); fin([[0.06, -0.03, 0.2], [0.19, -0.07, 0.07], [0.14, -0.06, 0.05]], 0.8); fin([[-0.06, -0.03, 0.2], [-0.14, -0.06, 0.05], [-0.19, -0.07, 0.07]], 0.8)
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('tip', new T.Float32BufferAttribute(tip, 1)); listed(g, (phone ? [1, 2] : [1]).map(by => [...net(0, sides, rowsOf(by), by), ...fins])); g.instanceCount = this.n
    this.at = new T.InstancedBufferAttribute(new Float32Array(this.n * 4), 4).setUsage(T.DynamicDrawUsage); this.way = new T.InstancedBufferAttribute(new Float32Array(this.n * 4), 4).setUsage(T.DynamicDrawUsage); const hue = new T.InstancedBufferAttribute(new Float32Array(this.n * 4), 4); g.setAttribute('at', this.at); g.setAttribute('way', this.way); g.setAttribute('hue', hue)
    // places in the ribbon by a fixed sequence that fills it evenly: no two fish in one place, no holes
    const of = [0, 0, 0], p = V(); for (let i = 0; i < this.n; i++) { const q = (i * 0.61803) % 1, k = q < KINDS[0].share ? 0 : q < KINDS[0].share + KINDS[1].share ? 1 : 2, c = KINDS[k], j = ++of[k], u = (j * 0.7549) % 1, v = (j * 0.5698) % 1, w = (j * 0.3247) % 1, taper = Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.13)) ** 0.6; hue.array.set([...c.hue, c.warm], i * 4)
      const o = { k, late: u * c.long, side: (v - 0.5) * 2 * c.wide * taper, up: (w - 0.5) * 2 * c.high * taper, size: c.size * (0.82 + w * 0.36), phase: i * 2.4, quick: 0.8 + v * 0.5, ring: 0.45 + 1.75 * Math.sqrt(u), turn: j * 2.39996, v: V(0, 0, 1), p: V() }; lead(k, this.t - o.late, p); o.p.copy(p).add(V(o.side, o.up, 0)); this.list.push(o) }
    const m = new T.NodeMaterial(); m.side = T.DoubleSide; const A = attribute('at', 'vec4'), W = attribute('way', 'vec4'), H = varying(attribute('hue', 'vec4')), tipV = varying(attribute('tip', 'float')), p0 = positionGeometry, nn = attribute('normal', 'vec3'), ph = W.w
    const f = normalize(W.xyz), r0 = normalize(vec3(f.z, 0, f.x.negate())), u0 = normalize(vec3(f.y.mul(r0.z).sub(f.z.mul(r0.y)), f.z.mul(r0.x).sub(f.x.mul(r0.z)), f.x.mul(r0.y).sub(f.y.mul(r0.x)))), roll = pow(sin(ph.mul(0.21)).abs(), 7).mul(1.1).add(0.12), r = r0.mul(cos(roll)).add(u0.mul(sin(roll))), u = u0.mul(cos(roll)).sub(r0.mul(sin(roll)))
    const back = float(0.5).sub(p0.z), bend = sin(ph.sub(back.mul(4.8))).mul(back.mul(back).mul(0.13).add(0.008)), turn = cos(ph.sub(back.mul(4.8))).mul(back.mul(0.4)), x = p0.x.add(bend)
    m.positionNode = A.xyz.add(r.mul(x).add(u.mul(p0.y)).add(f.mul(p0.z)).mul(A.w)); const N0 = varying(r.mul(nn.x).add(u.mul(nn.y)).add(f.mul(nn.z.add(turn.mul(nn.x))))), L = varying(vec3(p0))
    m.fragmentNode = Fn(() => {
      const P = positionWorld, N = normalize(N0), Vw = normalize(cameraPosition.sub(P)), up = N.y.mul(0.5).add(0.5).max(0), flank = smoothstep(0.075, -0.02, L.y), line = smoothstep(0.03, 0.0, abs(L.y.sub(0.045))).mul(smoothstep(-0.44, -0.3, L.z)).mul(smoothstep(0.4, 0.28, L.z))
      const backs = mix(vec3(0.012, 0.045, 0.075), vec3(0.03, 0.05, 0.03), H.w), sides = mix(vec3(0.5, 0.6, 0.66), vec3(0.62, 0.5, 0.3), H.w), own = mix(mix(backs, sides, flank), mix(vec3(0.05, 0.11, 0.15), H.xyz.mul(0.5), H.w), tipV.mul(0.8))
      // silver: a mirror for the lamps above, most of all when the fish rolls
      const flash = pow(up, 9).mul(flank.mul(1.5).add(0.12)), c0 = own.mul(this.lamp).mul(up.mul(1.15).add(0.12)).add(this.lamp.mul(flash)).add(H.xyz.mul(line).mul(mix(float(0.55), float(1.1), H.w)).mul(this.glow))
      return vec4(squash(c0.mul(water(P))), length(P.sub(cameraPosition)).add(1))
    })()
    const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'fish'; this.air = new T.Mesh(g, m); mesh.onBeforeRender = this.air.onBeforeRender = soft; this.air.frustumCulled = false; this.air.name = 'fish in the air'; this.air.visible = false; return mesh
  }
  // `pull` = { x, z, strong }: the small and the striped ones leave their ribbon and turn in a circle under that place.
  update(dt) {
    this.t += dt * (1 + this.wild * 0.5); const t = this.t, q = this.pull, to = V(), next = V(), side = V(), k6 = 1 - Math.exp(-dt * 7), soft = 1 - Math.exp(-dt * 3); this.whirl += ((q?.strong ?? 0) - this.whirl) * (1 - Math.exp(-dt * (q?.strong > this.whirl ? 1.8 : 0.7))); if (q) { this.eye.x += (q.x - this.eye.x) * soft; this.eye.z += (q.z - this.eye.z) * soft }
    const a = this.at.array, w = this.way.array, sky = this.sky > 0.5, whirl = sky ? 0 : this.whirl; this.air.visible = sky; this.mesh.visible = !sky; const jump = this.was !== sky; this.was = sky
    for (let i = 0; i < this.n; i++) {
      const o = this.list[i], s = t - o.late, come = o.k === 2 ? 0 : Math.max(0, Math.min(1, whirl * 1.7 - (i * 0.37 % 1) * 0.7)); lead(o.k, s, to, sky); lead(o.k, s + 0.25, next, sky); next.sub(to); side.set(next.z, 0, -next.x).normalize(); to.addScaledVector(side, o.side + Math.sin(t * 0.9 + o.phase) * 0.12).y += o.up + Math.sin(t * 0.7 + o.phase * 1.7) * 0.07
      if (come > 0) { const b = o.turn + t * (1.9 / (o.ring + 0.5)) * 1.5, c = come * come * (3 - 2 * come); next.set(this.eye.x + Math.sin(b) * o.ring, -0.62 - o.ring * 0.28 - (o.k ? 0.35 : 0) - (i % 3) * 0.14, this.eye.z + Math.cos(b) * o.ring); to.lerp(next, c) }
      if (jump) o.p.copy(to); to.sub(o.p); const far = to.length() || 1, want = Math.min(far * 2.6, 1.9 + whirl * 2 + far * 0.35) * o.quick; to.multiplyScalar(want / far); o.v.lerp(to, 1 - Math.exp(-dt * (2.6 + whirl * 2))); o.p.addScaledVector(o.v, dt); if (!sky && o.p.y > -0.42) o.p.y = -0.42
      const n = Math.max(o.v.length(), 1e-3); o.phase += dt * (4 + n * 6); a[i * 4] = o.p.x; a[i * 4 + 1] = o.p.y; a[i * 4 + 2] = o.p.z; a[i * 4 + 3] = o.size; w[i * 4] += (o.v.x / n - w[i * 4]) * k6; w[i * 4 + 1] += (o.v.y / n * 0.6 - w[i * 4 + 1]) * k6; w[i * 4 + 2] += (o.v.z / n - w[i * 4 + 2]) * k6; w[i * 4 + 3] = o.phase
    }
    this.at.needsUpdate = this.way.needsUpdate = true
  }
}

// Jellyfish: a bell that beats, a skirt of frills, threads. Light from inside. Each: place, size, hue, how much it is there.
export class Jellies {
  constructor(n = phone ? 10 : 18) { this.n = n; this.t = uniform(0); this.list = Array.from({ length: n }, (_, i) => ({ p: V(((i * 0.618) % 1 - 0.5) * 16, -2.2 - (i * 0.37 % 1) * 3.5, ((i * 0.414) % 1 - 0.5) * 24), size: 0.55 + (i * 0.73 % 1) * 0.65, hue: [[0.35, 0.85, 1.0], [1.0, 0.42, 0.72], [0.62, 0.5, 1.0], [1.0, 0.66, 0.3]][i % 4], phase: i * 1.7, home: null, out: 0 })) }
  build() {
    const rows = 14, sides = phone ? 22 : 34, bell = [], parts = [], add = (o, a, b) => parts.push([o, a, b]), half = (n, by) => Array.from({ length: n / by + 1 }, (_, i) => i * by) // position: angle, along (0 top to 1 rim; 1 to 2 the inner skin; 3.. arms; 5.. threads), across
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= sides; j++) bell.push(j / sides * TAU, i / rows, 0); add(0, rows, sides)
    let o = bell.length / 3; for (let i = 0; i <= 6; i++) for (let j = 0; j <= sides; j++) bell.push(j / sides * TAU, 1.0002 + i / 6, 0); add(o, 6, sides)
    for (let k = 0; k < 5; k++) { o = bell.length / 3; for (let i = 0; i <= 16; i++) for (const s of [-1, 0, 1]) bell.push(k / 5 * TAU + 0.3, 3 + i / 16, s); add(o, 16, 2) } for (let k = 0; k < 10; k++) { o = bell.length / 3; for (let i = 0; i <= 12; i++) for (const s of [-1, 1]) bell.push(k / 10 * TAU, 5 + i / 12, s); add(o, 12, 1) }
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(bell, 3)); listed(g, (phone ? [1, 2] : [1]).map(by => parts.flatMap(([o, a, b]) => net(o, b, half(a, by), Math.min(b, by))))); g.instanceCount = this.n; this.at = new T.InstancedBufferAttribute(new Float32Array(this.n * 4), 4).setUsage(T.DynamicDrawUsage); this.hue = new T.InstancedBufferAttribute(new Float32Array(this.n * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute('at', this.at); g.setAttribute('hue', this.hue)
    const p = positionGeometry, A = attribute('at', 'vec4'), H0 = attribute('hue', 'vec4'), ph = this.t.mul(2.1).add(H0.w), beat = sin(ph).mul(0.5).add(0.5), wide = beat.mul(0.2).add(0.86), a = p.x, along = p.y
    const shape = Fn(() => {
      const u = along.min(1), th = u.mul(1.72), lobes = cos(a.mul(8)).mul(0.035).mul(smoothstep(0.6, 1, u)), r = sin(th).mul(0.5).mul(wide.mul(smoothstep(0.2, 1, u)).add(smoothstep(0.2, 1, u).oneMinus().mul(0.95))).mul(lobes.add(1)), y = cos(th).mul(0.42).add(cos(a.mul(8)).mul(0.02).mul(smoothstep(0.85, 1, u))), outer = vec3(cos(a).mul(r), y, sin(a).mul(r))
      const w = along.sub(1).clamp(0, 1), r1 = float(0.496).mul(wide).mul(w.mul(0.62).oneMinus()), inner = vec3(cos(a).mul(r1), w.mul(0.2).sub(0.055), sin(a).mul(r1))
      const s = along.sub(3).clamp(0, 1), drift = sin(ph.sub(s.mul(4.5)).add(a.mul(3))).mul(s).mul(0.13), q = s.mul(s).mul(0.06).add(0.09), ruffle = sin(s.mul(34).add(a.mul(5)).sub(ph)).mul(0.028).mul(p.z), arm = vec3(cos(a).mul(q).add(drift).add(ruffle).add(p.z.mul(sin(a)).mul(0.05).mul(s.oneMinus().mul(0.8).add(0.35))), s.mul(-1.25).add(0.05), sin(a).mul(q).add(drift.mul(0.6)).sub(p.z.mul(cos(a)).mul(0.05).mul(s.oneMinus().mul(0.8).add(0.35))).add(ruffle))
      const t = along.sub(5).clamp(0, 1), sw = sin(ph.sub(t.mul(5)).add(a.mul(2))).mul(t).mul(0.16), e = float(0.49).mul(wide), line = vec3(cos(a).mul(e.sub(t.mul(0.12))).add(sw).add(p.z.mul(0.005)), t.mul(-1.9).sub(0.03), sin(a).mul(e.sub(t.mul(0.12))).add(sw.mul(0.7)))
      return mix(mix(mix(outer, inner, step(1.0001, along)), arm, step(2.5, along)), line, step(4.5, along))
    })()
    const m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); m.positionNode = A.xyz.add(shape.mul(A.w))
    const C = varying(H0.xyz), k = varying(vec3(a, along, p.z)), pulse = varying(beat)
    m.fragmentNode = Fn(() => {
      const P = positionWorld, dx = P.dFdx(), dy = P.dFdy(), across = dx.cross(dy), N = across.div(length(across).max(1e-9)), Vw = normalize(cameraPosition.sub(P)), f = float(1).sub(abs(dot(N, Vw))).max(0), al = k.y, bell = step(al, 1.0001), skirt = step(1.0001, al).mul(step(al, 2.5)), arms = step(2.5, al).mul(step(al, 4.5)), line = step(4.5, al)
      const ribs = pow(abs(cos(k.x.mul(8))), 18).mul(smoothstep(0.15, 0.5, al)).mul(smoothstep(1.02, 0.8, al)), rim = smoothstep(0.86, 1, al).mul(bell), spots = pow(sin(k.x.mul(16)).mul(sin(al.mul(26))).abs(), 6).mul(smoothstep(0.1, 0.3, al)).mul(smoothstep(0.75, 0.55, al)), heart = pow(smoothstep(0.75, 0, al), 2)
      const lum = bell.mul(pow(f, 1.6).mul(0.75).add(0.1).add(ribs.mul(0.5)).add(rim.mul(0.9)).add(spots.mul(0.5)).add(heart.mul(0.32))).add(skirt.mul(0.22)).add(arms.mul(smoothstep(4, 3, al).mul(0.55).add(0.08)).mul(k.z.abs().mul(0.7).add(0.35))).add(line.mul(smoothstep(6, 5, al)).mul(0.4)).mul(pulse.mul(0.45).add(0.75)).toVar(), bright = max(C.r, max(C.g, C.b)).max(1e-3), tone = C.div(bright)
      const c = mix(tone, vec3(1), lum.mul(0.32).min(0.6)).mul(lum).mul(bright).mul(water(P)), a1 = lum.mul(0.34).clamp(0, 0.75).mul(bright.min(1)).mul(dot(water(P), vec3(0.33))); return vec4(squash(c), a1)
    })()
    this.material = m; const make = () => { const q = new T.Mesh(g, m); q.frustumCulled = false; q.onBeforeRender = soft; q.name = 'jellyfish'; return q }; this.mesh = make(); this.shade = make(); this.shade.renderOrder = 4; this.mesh.renderOrder = 8; return this
  }
  update(dt) { this.t.value += dt; const t = this.t.value; this.list.forEach((o, i) => { const beat = Math.sin(t * 2.1 + o.phase); if (o.go) o.go(o, dt); else { o.p.y += (Math.max(0, beat) * 0.34 - 0.11) * dt * (o.p.y > -1.7 ? -0.6 : 1); if (o.p.y < -6) o.p.y = -6; o.p.x += Math.sin(t * 0.13 + i * 2.1) * dt * 0.12; o.p.z += Math.cos(t * 0.11 + i * 1.3) * dt * 0.12 } this.at.array.set([o.p.x, o.p.y, o.p.z, o.size], i * 4); const l = o.light ?? 1; this.hue.array.set([o.hue[0] * l, o.hue[1] * l, o.hue[2] * l, o.phase], i * 4) }); this.at.needsUpdate = this.hue.needsUpdate = true }
}

// Mantas: wide wings that beat slowly, a dark back with pale shoulders, a thread for a tail. The large shadows under the glass.
export class Mantas {
  constructor(n = phone ? 2 : 4) { this.n = n; this.t = 0; this.glow = uniform(0.5); this.lamp = uniform(new T.Vector3(0.2, 0.5, 0.68)); this.list = Array.from({ length: n }, (_, i) => ({ a: i * 1.7 + 0.6, size: [1.7, 1.25, 2.1, 1.05][i % 4], deep: [-2.1, -1.5, -3.4, -2.6][i % 4], wide: [3.4, 5.6, 7.5, 2.4][i % 4], long: [8.2, 10.5, 12, 6.5][i % 4], quick: [0.16, -0.13, 0.1, -0.2][i % 4], p: V(0, -4, 0), was: V(0, -4, 1), way: V(0, 0, 1), lean: 0, beat: i })) }
  build() {
    // u across the wings (-1 to 1), v from the nose to the end of the back
    const nu = phone ? 24 : 40, nv = phone ? 10 : 16, pos = [], idx = [], put = (u, v, side) => { const a = Math.abs(u), lead = 0.62 - 0.95 * a ** 1.35 + 0.12 * Math.exp(-((a - 0.16) ** 2) * 160), rear = -0.42 + 0.3 * a - 0.42 * a ** 3 - 0.16 * Math.exp(-a * a * 60), z = lead + (rear - lead) * v, thick = 0.15 * Math.max(0, 1 - a) ** 1.3 * Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.06)) ** 0.7; pos.push(u, side * thick * (side > 0 ? 1 : 0.55), z) }
    for (const side of [1, -1]) { const o = pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) put(i / nu * 2 - 1, j / nv, side); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = o + j * (nu + 1) + i, q = p + nu + 1; idx.push(...(side > 0 ? [p, p + 1, q, p + 1, q + 1, q] : [p, q, p + 1, p + 1, q, q + 1])) } }
    const o = pos.length / 3; for (let i = 0; i <= 12; i++) for (const s of [-1, 1]) pos.push(s * 0.014 * (1 - i / 13), 0.01, -0.55 - i / 12 * 1.15); for (let i = 0; i < 12; i++) { const p = o + i * 2; idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2) }
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.instanceCount = this.n; this.at = new T.InstancedBufferAttribute(new Float32Array(this.n * 4), 4).setUsage(T.DynamicDrawUsage); this.way = new T.InstancedBufferAttribute(new Float32Array(this.n * 4), 4).setUsage(T.DynamicDrawUsage); this.beat = new T.InstancedBufferAttribute(new Float32Array(this.n * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute('at', this.at); g.setAttribute('way', this.way); g.setAttribute('beat', this.beat)
    const m = new T.NodeMaterial(); m.side = T.DoubleSide; const p = positionGeometry, A = attribute('at', 'vec4'), W = attribute('way', 'vec4'), B = attribute('beat', 'vec4'), out = abs(p.x), flap = sin(B.x.sub(out.mul(1.5)).add(p.z.mul(0.9))).mul(out.mul(out).mul(0.42)).add(out.mul(out).mul(0.08)), lean = W.w, y0 = p.y.add(flap), x1 = p.x.mul(out.mul(out).mul(sin(B.x).abs()).mul(0.08).oneMinus()), x = x1.mul(cos(lean)).sub(y0.mul(sin(lean))), y = x1.mul(sin(lean)).add(y0.mul(cos(lean))), f = normalize(W.xyz), r = normalize(vec3(f.z, 0, f.x.negate()))
    m.positionNode = A.xyz.add(r.mul(x).add(vec3(0, 1, 0).mul(y)).add(f.mul(p.z)).mul(A.w)); const L = varying(vec3(p)), slope = varying(cos(B.x.sub(out.mul(1.5))).mul(out).mul(0.8)), nn = varying(attribute('normal', 'vec3'))
    m.fragmentNode = Fn(() => {
      const P = positionWorld, top = step(0, nn.y), a = abs(L.x), shoulder = smoothstep(0.13, 0.0, abs(L.z.sub(0.3).add(a.mul(0.55)))).mul(smoothstep(0.05, 0.16, a)).mul(smoothstep(0.52, 0.2, a)), back = smoothstep(0.55, 1, a), dots = pow(sin(L.x.mul(41)).mul(sin(L.z.mul(37).add(L.x.mul(9)))).abs(), 9).mul(smoothstep(0.75, 0.3, a)), light = nn.y.mul(0.5).add(0.62).sub(slope.mul(L.x.sign()).mul(0.25)).max(0.1)
      const skin = mix(vec3(0.006, 0.014, 0.024), vec3(0.3, 0.4, 0.46), shoulder.mul(0.55).add(back.mul(0.12))), c = skin.mul(this.lamp).mul(light.mul(1.8)).add(vec3(0.05, 0.6, 1).mul(this.glow).mul(back.mul(back).mul(0.3).add(dots.mul(0.5)).add(shoulder.mul(0.06)))).mul(water(P)); return vec4(squash(mix(c.mul(1.4), c, top)), length(P.sub(cameraPosition)).add(1))
    })()
    const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'mantas'; return mesh
  }
  update(dt) {
    this.t += dt; this.list.forEach((o, i) => { const a = o.a + this.t * o.quick, k = 1 + 0.18 * Math.sin(this.t * 0.11 + i * 2); o.was.copy(o.p); o.p.set(Math.sin(a) * o.wide * k, o.deep + Math.sin(this.t * 0.23 + i) * 0.35, Math.sin(a * 2 + i) * o.long * 0.5 * k + Math.cos(a) * o.long * 0.35); const d = o.p.clone().sub(o.was); if (d.lengthSq() > 1e-9) { d.normalize(); const turn = Math.atan2(o.way.z * d.x - o.way.x * d.z, o.way.x * d.x + o.way.z * d.z) / Math.max(dt, 1e-3); o.lean += (Math.max(-0.6, Math.min(0.6, -turn * 1.1)) - o.lean) * (1 - Math.exp(-dt * 1.5)); o.way.lerp(d, 1 - Math.exp(-dt * 4)).normalize() } o.beat += dt * 1.35
      this.at.array.set([o.p.x, o.p.y, o.p.z, o.size], i * 4); this.way.array.set([o.way.x, o.way.y, o.way.z, o.lean], i * 4); this.beat.array[i * 4] = o.beat }); this.at.needsUpdate = this.way.needsUpdate = this.beat.needsUpdate = true
  }
}
