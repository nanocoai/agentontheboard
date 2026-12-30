// SPDX-License-Identifier: Apache-2.0
// Small things that fly for a moment: confetti, sparks, stars, hearts, coins. One mesh for all of them.
//   bits.burst({ at, kind: 'paper' | 'spark' | 'star' | 'heart' | 'coin', n, fast, up, wide, long, colours, size })
//   bits.fly({ from, to, kind, n, long, high, size, colours, each, then })     from one place to another in a bow; to may be a function. way: a curve to fly along instead (T.Curve), from and to are its ends
//   bits.trail(at, colour, size)      a grain of light that stays behind
import * as T from 'three/webgpu'
import { Fn, abs, atan, attribute, cameraPosition, cos, cross, dot, float, length, max, min, mix, normalize, positionGeometry, positionWorld, pow, select, sin, smoothstep, step, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
const MOST = phone ? 260 : 900, KIND = { spark: 0, paper: 1, star: 2, heart: 3, coin: 4 }, M = Math, V = new T.Vector3(), W = new T.Vector3()
const PAPER = ['#ff5d5d', '#ffc93c', '#4fd18b', '#4aa8ff', '#b47cff', '#ff8ad1', '#ffffff'], lin = new Map(), rgb = h => lin.get(h) ?? (lin.set(h, new T.Color(h).toArray()), lin.get(h))
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
export class Bits {
  constructor(stage) {
    this.stage = stage; this.list = []; this.later = []; const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); this.data = new Float32Array(MOST * 16); const b = this.buffer = new T.InstancedInterleavedBuffer(this.data, 16, 1); b.setUsage(T.DynamicDrawUsage); for (let i = 0; i < 4; i++) g.setAttribute('b' + i, new T.InterleavedBufferAttribute(b, 4, i * 4)); g.instanceCount = 0; this.shape = g
    // place and size; the way it is turned; colour and how strong; kind, how much longer than wide
    const X = this.X = uniform(new T.Vector3(1, 0, 0)), Y = this.Y = uniform(new T.Vector3(0, 1, 0)), a = attribute('b0', 'vec4'), q = attribute('b1', 'vec4'), c = attribute('b2', 'vec4'), k = attribute('b3', 'vec4'), p = positionGeometry, spin = v => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2)), flat = step(0.5, k.x), own = vec3(p.x.mul(a.w), p.y.mul(a.w).mul(k.y), 0)
    const m = new T.NodeMaterial(), { light, city } = stage, at = varying(p.xy), dye = varying(c), kind = varying(k.x), N0 = varying(spin(vec3(0, 0, 1))); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    m.positionNode = a.xyz.add(select(flat.greaterThan(0.5), spin(own), X.mul(own.x).add(Y.mul(own.y))))
    m.fragmentNode = Fn(() => {
      const V0 = normalize(cameraPosition.sub(positionWorld)), N = normalize(N0), n = N.mul(dot(N, V0).sign()), r = length(at), is = i => step(i - 0.5, kind).mul(step(kind, i + 0.5)), sun = dot(n, light.to).mul(0.5).add(0.5)
      const glow = pow(r.oneMinus().max(0), 2.2), core = smoothstep(0.05, 0.42, r).oneMinus(), sparks = mix(dye.rgb.mul(2.6), vec3(6, 5.4, 4.6), core.mul(0.55)).mul(glow.mul(0.9).add(core.mul(0.7)))
      const paper = dye.rgb.mul(sun.mul(1.15).add(0.5)).add(pow(dot(normalize(light.to.add(V0)), n).abs(), 24).mul(0.7)), angle = atan(at.x, at.y), five = cos(angle.mul(5)).mul(0.24).add(0.62), star = smoothstep(five.add(0.05), five.sub(0.05), r), h = vec2(at.x.abs(), at.y.add(0.18)), heart = smoothstep(-0.05, 0.05, length(vec2(h.x.mul(1.12), h.y.sub(h.x.sqrt().mul(0.62)))).sub(0.68)).oneMinus()
      // a coin: a rim, a star in the middle, gold that mirrors the lamps
      const rim = smoothstep(0.94, 0.98, r).oneMinus(), edge = smoothstep(0.76, 0.8, r), inner = smoothstep(five.mul(0.82).add(0.03), five.mul(0.82).sub(0.03), r), shine = pow(abs(dot(n, normalize(V0.add(vec3(0.3, 0.9, 0.2))))), 18), gold = mix(vec3(0.95, 0.52, 0.07), vec3(1.25, 0.82, 0.24), max(edge, inner)).mul(sun.mul(0.9).add(0.55)).add(vec3(2.6, 2.1, 1.2).mul(shine))
      const lit = paper.mul(is(1)).add(dye.rgb.mul(1.9).mul(star).mul(is(2))).add(dye.rgb.mul(sun.mul(0.6).add(1)).mul(heart).mul(is(3))).add(gold.mul(rim).mul(is(4))), A = is(1).add(star.mul(is(2))).add(heart.mul(is(3))).add(rim.mul(is(4))).mul(dye.a), all = lit.mul(dye.a).add(sparks.mul(is(0)).mul(dye.a)); void city; void mix; void min; void float; void sin
      const s = squash(all.mul(light.exposure).mul(1.25)); return vec4(s, max(A, max(s.r, max(s.g, s.b)).mul(is(0))))
    })(); this.mesh = new T.Mesh(g, m); Object.assign(this.mesh, { frustumCulled: false, renderOrder: 23, name: 'bits', visible: false }); stage.scene.add(this.mesh)
  }
  // the oldest one makes room; what brings something (it has an `end`) goes last, and brings it at once
  drop() { const { list } = this, [b] = list.splice(M.max(0, list.findIndex(b => !b.end)), 1); b.end?.() }
  add(o) { if (this.list.length >= MOST) this.drop(); const b = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0.03, long: 1.4, t: 0, kind: 0, colour: [1, 1, 1], fall: 9.8, drag: 0, tall: 1, turn: rnd() * 6.3, spin: (rnd() - 0.5) * 16, ax: rnd() - 0.5, ay: rnd() - 0.5, az: rnd() - 0.5, ...o }; const l = M.hypot(b.ax, b.ay, b.az) || 1; b.ax /= l; b.ay /= l; b.az /= l; this.list.push(b); return b }
  burst({ at, kind = 'paper', n = 40, fast = 4, up = 3, wide = 1, long = 2.4, colours = null, size = null, fall = null, drag = null }) {
    n = M.round(n * (phone ? 0.5 : 1)); const k = KIND[kind] ?? 0, C = colours ?? (k === 1 ? PAPER : k === 3 ? ['#ff5d86', '#ff8fb0'] : k === 2 ? ['#ffd84a', '#fff1a8'] : ['#ffc35a', '#ff8f4a', '#ffe9b0']); for (let i = 0; i < n; i++) { const a = rnd() * 6.2832, q = M.sqrt(rnd()) * wide, v = fast * (0.4 + rnd() * 0.6); this.add({ x: at.x, y: at.y, z: at.z, vx: M.cos(a) * q * v, vz: M.sin(a) * q * v, vy: up * (0.5 + rnd() * 0.8), kind: k, colour: rgb(C[i % C.length]), size: (size ?? [0.05, 0.026, 0.06, 0.06, 0.07][k]) * (0.7 + rnd() * 0.6), tall: k === 1 ? 1.5 : 1, long: long * (0.6 + rnd() * 0.5), fall: fall ?? [2.5, 2.4, 5, 1.2, 9.8][k], drag: drag ?? [1.6, 2.1, 1.2, 1.4, 0.2][k], floor: at.floor }) }
  }
  fly({ from, to, kind = 'coin', n = 1, long = 0.9, high = 1.2, size = null, colours = null, every = 0.05, side = 0.35, trail = null, solid = 0, way = null, each = null, then = null }) {
    const k = KIND[kind] ?? 0, C = colours ?? ['#ffffff']; for (let i = 0; i < n; i++) this.later.push({ wait: i * every, make: () => { const f = typeof from === 'function' ? from(V) : from, a = rnd() * 6.2832; const b = this.add({ x: f.x, y: f.y, z: f.z, kind: k, colour: rgb(C[i % C.length]), size: size ?? 0.075, long: long * (0.9 + rnd() * 0.2), path: { x: f.x, y: f.y, z: f.z, to, way, high: high * (0.75 + rnd() * 0.5), sx: M.cos(a) * side, sz: M.sin(a) * side }, solid, spin: 9 + rnd() * 5, trail }); b.end = () => { each?.(i); if (i === n - 1) then?.() } } })
  }
  trail(at, colour = '#ffc35a', size = 0.06, long = 0.6) { this.add({ x: at.x + (rnd() - 0.5) * 0.04, y: at.y + (rnd() - 0.5) * 0.04, z: at.z + (rnd() - 0.5) * 0.04, vx: (rnd() - 0.5) * 0.3, vy: (rnd() - 0.5) * 0.3, vz: (rnd() - 0.5) * 0.3, kind: 0, colour: rgb(colour), size, long, fall: 0.4, drag: 1 }) }
  update(dt, camera) {
    for (const l of this.later) l.wait -= dt; if (this.later.some(l => l.wait <= 0)) { const go = this.later.filter(l => l.wait <= 0); this.later = this.later.filter(l => l.wait > 0); for (const l of go) l.make() }
    // (what ends here may begin something new: the next list is made beside the old one)
    const { data, list: old } = this, list = this.list = this.spare ?? [], e = camera.matrixWorld.elements; list.length = 0; this.spare = old; this.X.value.set(e[0], e[1], e[2]).normalize(); this.Y.value.set(e[4], e[5], e[6]).normalize(); let n = 0
    for (const b of old) {
      b.t += dt; b.turn += b.spin * dt; if (b.t >= b.long) { b.end?.(); continue } list.push(b)
      if (b.path) { const p = b.path, k = b.t / b.long, q = k * k * (3 - 2 * k), to = typeof p.to === 'function' ? p.to(W) : p.to, s = M.sin(q * M.PI), X = b.x, Y = b.y, Z = b.z; b.x = p.x + (to.x - p.x) * q + p.sx * s; b.z = p.z + (to.z - p.z) * q + p.sz * s; b.y = p.y + (to.y - p.y) * q + p.high * s; if (p.way) { const o = p.way.getPointAt(q, W); b.x = o.x + p.sx * s; b.y = o.y; b.z = o.z + p.sz * s } b.vx = b.x - X; b.vy = b.y - Y; b.vz = b.z - Z; if (b.trail) { const m = M.min(p.way ? 9 : 5, 1 + M.floor(M.hypot(b.vx, b.vy, b.vz) / (p.way ? b.size * 0.4 : 0.045))); for (let i = 0; i < m; i++) { const w = i / m; (this.grains ??= []).push([b.x - b.vx * w, b.y - b.vy * w, b.z - b.vz * w, b.trail, b.size]) } } } else { const d = M.exp(-b.drag * dt); b.vy -= b.fall * dt; b.vx *= d; b.vy *= d; b.vz *= d; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.floor !== undefined && b.y < b.floor + 0.012) { b.y = b.floor + 0.012; if (b.kind === 4 && b.vy < -1) { b.vy *= -0.42; b.vx *= 0.7; b.vz *= 0.7 } else { b.vx = b.vy = b.vz = 0; b.spin = 0; b.ax = 1; b.ay = b.az = 0; b.turn = 1.5708 } } }
      const k = b.t / b.long, fade = b.path && b.kind === 0 ? 1 : b.kind === 0 ? (1 - k) ** 1.4 : k > 0.8 ? (1 - k) / 0.2 : 1, h = b.turn / 2, s = M.sin(h), o = n++ * 16, pop = M.min(1, b.t / 0.08); data[o] = b.x; data[o + 1] = b.y; data[o + 2] = b.z; data[o + 3] = b.size * pop * (b.kind === 0 && !b.path ? 0.6 + 0.4 * (1 - k) : 1); if (b.kind === 4 || b.kind === 2 || b.kind === 3) { data[o + 4] = 0; data[o + 5] = s; data[o + 6] = 0; data[o + 7] = M.cos(h) } else { data[o + 4] = b.ax * s; data[o + 5] = b.ay * s; data[o + 6] = b.az * s; data[o + 7] = M.cos(h) } data[o + 8] = b.colour[0]; data[o + 9] = b.colour[1]; data[o + 10] = b.colour[2]; data[o + 11] = fade; data[o + 12] = b.kind; data[o + 13] = b.tall
    }
    old.length = 0; while (list.length > MOST) this.drop(); if (this.grains) { const l = this.grains; this.grains = null; for (const [x, y, z, c, s] of l) this.trail({ x, y, z }, c, s * 0.55, 0.5) }
    this.shape.instanceCount = n; this.mesh.visible = n > 0; if (n) { this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, n * 16); this.buffer.needsUpdate = true }
  }
}
export { KIND, rnd }
