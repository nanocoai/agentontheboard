// SPDX-License-Identifier: Apache-2.0
// The fuel: a pipe of glass that winds through all floors beside the slide, from the pool in the lobby up to the roof. Work that
// is done comes flying in as a glowing capsule; then light runs along the pipe and the fuel rises. When it is full, everybody flies.
//   tank.set(share, { now })   how full it is (0 to 1), softly or at once      tank.pulse(height, how much)   light runs up from there
//   tank.front → { x, y, z, floor }   where the fuel ends now                  pipeAt(s) → the middle of the pipe, s in floors
import * as T from 'three/webgpu'
import { Fn, attribute, cameraPosition, dot, exp, float, floor, fract, fwidth, length, max as most, mix, normalize, positionWorld, pow, sin, smoothstep, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform, uniformArray } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { bench } from './kit.js'
import { pill } from './labels.js'
import { paints } from './pieces.js'
import { FH, SLIDE, gateAngle } from './plan.js'
import { MIRROR, Many, corners } from './tower.js'
const { sin: S, cos: C, PI, max, min, abs, hypot, floor: down, exp: E, ceil } = Math, TAU = PI * 2
export const PIPE = { r: 1.72, wide: 0.235, inner: 0.205 }
export const pipeAngle = s => gateAngle(0) + PI / 2 + s * SLIDE.turn
export const pipeAt = (s, out = new T.Vector3(), r = PIPE.r) => { const a = pipeAngle(s); return out.set(-C(a) * r, s * FH, -S(a) * r) }
const SLOPE = Math.atan2(FH, PIPE.r * SLIDE.turn), DOOR = 0.645
// the mouth of the funnel of floor f: there the capsules go in
export const mouthAt = (f, out = new T.Vector3(), more = 0.24) => { const s = f + DOOR, a = pipeAngle(s), q = PIPE.r + PIPE.wide - 0.03 + 0.8 * more; return out.set(-C(a) * q, s * FH + 0.6 * more, -S(a) * q) }
// the pipe of one floor as corners: its middle line, and rings around it
const line = s => { const a = pipeAngle(s), c = [-C(a) * PIPE.r, s * FH, -S(a) * PIPE.r], out = [-C(a), 0, -S(a)], t = [S(a) * C(SLOPE), S(SLOPE), -C(a) * C(SLOPE)], up = [t[1] * out[2] - t[2] * out[1], t[2] * out[0] - t[0] * out[2], t[0] * out[1] - t[1] * out[0]]; return { c, out, t, up } }
const around = (l, f, r) => [0, 1, 2].map(k => l.c[k] + (l.out[k] * C(f) + l.up[k] * S(f)) * r)
function pipe(r, U, V, from = 0, to = 1) {
  const s = { pos: [], nrm: [], col: [], uv: [], surf: [], idx: [] }; for (let j = 0; j <= V; j++) { const h = from + (to - from) * j / V, l = line(h); for (let i = 0; i <= U; i++) { const f = i / U * TAU; s.pos.push(...around(l, f, r)); s.nrm.push(...[0, 1, 2].map(k => l.out[k] * C(f) + l.up[k] * S(f))); s.col.push(0.5, 0.5, 0.5, 0.5); s.uv.push(i / U, h); s.surf.push(0, 0, 0, 0) } }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + U + 1; s.idx.push(a, a + 1, b, a + 1, b + 1, b) } return s
}
// rings and holders of brass, and a fine scale on the outside
function brass(k, p, part) {
  const hoop = (s, r, q, sides = 26, from = 0, to = TAU) => { const l = line(s), o = []; for (let i = 0; i <= sides; i++) o.push(around(l, from + (to - from) * i / sides, r)); k.tube(o, q, p.brass, { sides: 6, keep: true }) }
  if (part === 'foot') { const l = line(0), a = l.c, b = [a[0], a[1] - 0.25, a[2]]; hoop(0.004, PIPE.wide, 0.03); hoop(0.03, PIPE.wide, 0.018); k.tube([around(l, 0, 0), [a[0], a[1] - 0.06, a[2]], b, [b[0], b[1] - 2.4, b[2]]], 0.2, p.brass, { sides: 18, smoothBy: 5, keep: true }); return }
  if (part === 'top') { const l = line(0), t = l.t; hoop(-0.004, PIPE.wide, 0.03); hoop(-0.03, PIPE.wide, 0.018); const o = []; for (let i = 0; i <= 8; i++) { const q = i / 8 * PI / 2; o.push([S(q) * 0.24, C(q) * 0.24]) } k.sheet((u, v) => { const q = u * PI / 2, f = v * TAU, r = C(q) * 0.235, h = S(q) * 0.2, w = around(l, f, r); return w.map((x, i) => x + t[i] * h) }, 8, 20, p.brass, { wrapV: true, keep: true, back: true }); return }
  for (const s of [0.02, 0.27, 0.52, 0.77]) { hoop(s, PIPE.wide + 0.006, 0.014); const l = line(s), i = around(l, PI, PIPE.wide), q = 1.13 / hypot(i[0], i[2]); k.rod(i, [i[0] * q, i[1], i[2] * q], 0.011, p.brass, 6); k.at({ p: [i[0] * q, i[1], i[2] * q] }, () => k.ball(0.026, p.brass, { sides: 10, rows: 6, keep: true })) }
  { const l = line(DOOR), d = [l.out[0] * 0.8, 0.6, l.out[2] * 0.8], a = around(l, 0, PIPE.wide - 0.03), q = v => a.map((x, i) => x + d[i] * v), n = k.few > 0.4 ? 30 : 16; k.at({ p: a, ry: Math.atan2(d[0], d[2]), rx: Math.acos(0.6) }, () => { k.turned([[0.1, 0], [0.085, 0.06], [0.088, 0.12], [0.115, 0.19], [0.175, 0.25], [0.21, 0.27], [0.222, 0.275], [0.212, 0.284], [0.17, 0.262], [0.108, 0.2], [0.078, 0.12], [0.07, 0.03]], p.brass, { sides: n, keep: true }); if (k.few > 0.4) for (const y of [0.075, 0.105]) k.tube(Array.from({ length: 25 }, (_, i) => [C(i / 24 * TAU) * 0.09, y, S(i / 24 * TAU) * 0.09]), 0.007, p.brass, { sides: 6, keep: true }) }); void q }
  if (k.few > 0.4) for (let i = 0; i < 40; i++) { const long = i % 10 === 0 ? 0.9 : i % 5 === 0 ? 0.55 : 0.3; if (i % 10) hoop(0.02 + i / 40, PIPE.wide + 0.002, 0.0032, 5, -long, long) }
}
export class Tank {
  constructor(stage) {
    this.stage = stage; const { tower } = stage, F = this.F = tower.floors, { stuff } = tower; this.level = uniform(0); this.time = uniform(0); this.slosh = uniform(0); this.hot = uniform(0); this.high = uniform(6); this.runs = [0, 1, 2, 3].map(() => new T.Vector4(-99, 0, 1, 0)); this.lights = uniformArray(this.runs, 'vec4'); this.now = this.want = 0; this.v = 0; this.t = 0; this.shown = false
    const liquid = this.liquid(), P = k => paints(k), make = (level, part) => { const k = bench({ level, seed: 4 }); brass(k, P(k), part); return corners(k.S, null, 1, 0) }, grid = phone ? [[14, 36], [7, 18]] : [[22, 60], [9, 24]], clear = S0 => { S0.uv = S0.uv.map(() => 0.5); return corners(S0, null, 1, 0) }
    const add = (shape, material, n, name, order = 0, shade = false) => { const m = new Many(shape, material, n, name); m.mesh.renderOrder = order; m.mesh.layers.enable(MIRROR); if (shade) m.mesh.castShadow = false; tower.group.add(m.mesh); return m }
    this.fuel = grid.map(([u, v], i) => add(corners(pipe(PIPE.inner, u, v), null, 1, 0), liquid, i ? F + 1 : 6, 'fuel')); this.glass = grid.map(([u, v], i) => add(clear(pipe(PIPE.wide, u, v)), stuff.bell, i ? F + 1 : 6, 'pipe', 7)); this.brass = [phone ? 1 : 0, 2].map((l, i) => add(make(l, ''), stuff.thing, i ? F + 1 : 6, 'pipe brass')); this.ends = [add(make(phone ? 1 : 0, 'foot'), stuff.thing, 1, 'pipe foot'), add(make(phone ? 1 : 0, 'top'), stuff.thing, 1, 'pipe top')]
    { const s = { pos: [0, 0, 0], nrm: [0, 1, 0], col: [1, 1, 1, 1], uv: [0, 9], surf: [0, 0, 0, 0], idx: [] }, n = 28; for (let i = 0; i <= n; i++) { const a = i / n * TAU; s.pos.push(C(a) * PIPE.inner * 1.012, -0.003, S(a) * PIPE.inner * 1.012 / S(SLOPE)); s.nrm.push(0, 1, 0); s.col.push(1, 1, 1, 1); s.uv.push(1, 9); s.surf.push(0, 0, 0, 0); if (i) s.idx.push(0, i + 1, i) } this.top = add(corners(s, null, 1, 0), liquid, 1, 'fuel top') }
    this.records = Array.from({ length: F + 1 }, (_, f) => this.record(0, f * FH, 0, -f * SLIDE.turn, f)); this.lid = this.record(0, 0, 0, 0, 0); this.front = { x: 0, y: 0, z: 0, floor: 0 }
  }
  record(x, y, z, turn, f) { return new Float32Array([x, y, z, 1, 0, S(turn / 2), 0, C(turn / 2), 1, 1, 1, 1, 0, PI, f * FH, this.stage.tower.hall]) }
  // glowing fuel: gold at its top, then orange, rose and violet, the deeper the darker; bubbles rise in it
  liquid() {
    const { tower, city } = this.stage, m = new T.NodeMaterial(), v = tower.common(m, attribute('normal', 'vec4').xyz, 'thing'), at = varying(attribute('uv', 'vec2')), on = varying(attribute('at3', 'vec4').z.div(FH)), { time } = this
    m.fragmentNode = Fn(() => {
      const Q = v.Q, lid = smoothstep(8.5, 9, at.y), s = on.add(at.y), wave = sin(Q.x.mul(9).add(time.mul(2.6))).mul(0.007).add(sin(Q.z.mul(11).sub(time.mul(3.4))).mul(0.005)).mul(this.slosh.mul(2.2).add(1)), under = this.level.add(wave).sub(Q.y); under.add(lid.mul(9)).lessThan(0).discard()
      const N = normalize(v.N), V = v.V(), nv = dot(N, V).abs().clamp(), g = under.div(this.high).clamp(0, 1), gold = vec3(1.95, 0.7, 0.04), orange = vec3(1.8, 0.25, 0.025), rose = vec3(1.35, 0.055, 0.3), violet = vec3(0.48, 0.075, 1.35)
      const c = mix(mix(mix(gold, orange, smoothstep(0, 0.28, g)), rose, smoothstep(0.25, 0.62, g)), violet, smoothstep(0.6, 1, g)).toVar(), noise = (x, y, l) => texture(city.tops, vec2(x, y)).level(l).b, bow = noise(at.x.mul(1), s.mul(0.31).add(time.mul(0.013)), 2).sub(0.4).mul(0.55), swirl = smoothstep(0.18, 0.78, noise(at.x.mul(1).add(bow), s.mul(0.62).sub(time.mul(0.045)).add(bow.mul(0.6)), 1).mul(0.72).add(noise(at.x.mul(2).sub(bow), s.mul(1.7).sub(time.mul(0.085)), 1).mul(0.36)))
      // through the middle one looks through more of it: there it is brightest; veins of brighter fuel wind through it
      c.mulAssign(pow(nv, 1.7).mul(0.72).add(0.13).mul(swirl.mul(1.35).add(0.34))); c.addAssign(mix(vec3(1.5, 0.75, 0.16), vec3(1.1, 0.3, 1.2), g).mul(pow(swirl, 5)).mul(nv).mul(0.85))
      const bubbles = (n, k, fast, big) => { const q = vec2(at.x.mul(n), s.mul(k).sub(time.mul(fast))), i = floor(q), h = fract(sin(dot(i, vec2(12.9898, 78.233))).mul(vec3(437.585, 283.41, 651.23))), p = fract(q).sub(0.5).sub(h.xy.sub(0.5).mul(0.55)), r = h.z.mul(big).add(0.05), d = length(p).div(r), px = length(fwidth(q)); return smoothstep(1, 0.86, d).mul(smoothstep(0.35, 0.95, d).mul(0.8).add(0.2)).mul(smoothstep(0.42, 0.12, px)).mul(smoothstep(0.35, 0.5, h.x)) }
      c.addAssign(vec3(1.9, 1.2, 0.6).mul(bubbles(7, 34, 1.1, 0.16).add(bubbles(13, 62, 1.7, 0.2).mul(0.6)).add(bubbles(5, 23, 0.7, 0.2))).mul(nv.mul(0.9).add(0.15)))
      // the bright line at its top, and what lies on it
      c.addAssign(vec3(3.4, 2.5, 1.1).mul(exp(under.max(0).mul(-26)))); c.assign(mix(c, vec3(4.2, 2.5, 0.75).mul(swirl.mul(0.8).add(0.65)), lid))
      const run = [0, 1, 2, 3].map(i => { const l = this.lights.element(i), d = s.sub(l.x).div(l.z); return exp(d.mul(d).negate()).mul(l.y) }).reduce((a, b) => a.add(b)).min(1); c.addAssign(mix(vec3(2.6, 1.7, 0.8), c, 0.55).mul(run).mul(swirl.mul(1.1).add(0.35)).mul(1.5)); c.mulAssign(this.hot.mul(sin(time.mul(5).sub(s.mul(5))).mul(0.4).add(0.75)).add(1))
      { const R = N.mul(nv.mul(2)).sub(V), f = pow(nv.oneMinus(), 5).mul(0.85).add(0.05); c.addAssign(tower.sees(Q, R, float(0.08), v.w, v.tone, v.hallTone).mul(f).mul(lid.oneMinus())) }
      void most; return tower.finish(c, positionWorld)
    })(); return m
  }
  set(share, { now = false } = {}) { share = max(0, min(1, share)); this.want = share; if (now) { this.now = share; this.v = 0 } }
  // how much is in it, on a little sign where the fuel ends. litres: [now, goal]
  sign(on, camera) { const { names, game, launch } = this.stage, { front: f, litres } = this; if (!on || !litres || !names || game?.mode !== 'me' || launch?.film) return; const d = hypot(f.x - camera.position.x, f.y - camera.position.y, f.z - camera.position.z); if (d > 17 || d < 1.2) return; const s = max(0.8, min(2.2, d / 4.6)), text = this.full ? 'Full! Press the red button' : `${litres.map(n => Math.round(n).toLocaleString('en-US')).join(' of ')} litres`; names.labels.put({ key: `fuel ${text}`, draw: pill({ text, dot: this.full ? '#ff5a4a' : '#ffb340', paper: 'rgba(38,16,10,.8)' }), x: f.x, y: f.y, z: f.z, high: 0.18 * s, up: 0.42, alpha: min(1, (17 - d) / 2, (d - 1.2) * 2) }) }
  // light that runs along the fuel, from height s (in floors) to its top
  pulse(s, force = 1) { const l = this.runs[this.nextRun = ((this.nextRun ?? -1) + 1) % 4]; l.set(s, force, 0.1, 1); this.v += 0.004 * force; this.slosh.value = min(1.4, this.slosh.value + 0.5 * force) }
  get full() { return this.now > 0.997 }
  update(dt, camera) {
    this.t += dt; this.time.value = this.t % 3600; const { stage, F } = this, { tower } = stage, on = !!this.shown && !(tower.bent.value > 1e-4 && tower.aside.value > 0.97)
    // it rises like something heavy: a little too far, and back
    const d = this.want - this.now; this.v += (d * 26 - this.v * 7.5) * dt; this.now = max(0, min(1, this.now + this.v * dt)); this.slosh.value = max(this.slosh.value * E(-dt * 0.9), min(1, abs(this.v) * 9)); const y = this.now * (F - 0.12) * FH; this.level.value = on ? y : -99; this.high.value = max(7, y); this.hot.value += ((this.full ? 1 : 0) - this.hot.value) * (1 - E(-dt * 2))
    for (const l of this.runs) if (l.y > 0.003) { const to = y / FH; l.x += (to > l.x ? 1 : -1) * dt * max(1.2, abs(to - l.x) * 2.4) * l.w; if (abs(to - l.x) < 0.08) { l.y *= E(-dt * 5); l.w = 0 } l.z = min(0.26, l.z + dt * 0.4) } else l.y = 0
    pipeAt(y / FH, this.p ??= new T.Vector3()); Object.assign(this.front, { x: this.p.x, y, z: this.p.z, floor: down(y / FH) })
    this.sign(on, camera)
    const all = [...this.fuel, ...this.glass, ...this.brass, ...this.ends, this.top]; for (const m of all) m.begin(); if (on) { const c = camera.position, near = (c.y - 1) / FH, last = ceil(y / FH + 0.02); for (let f = 0; f < F; f++) { if (!tower.looks[f] && !tower.looks[f + 1]) continue; const i = abs(f - near + 0.5) < 1.8 ? 0 : 1, r = this.records[f]; if (f < last) this.fuel[i].add(r, f); this.glass[i].add(r, f); if (i === 0 || abs(f - near) < 14) this.brass[i].add(r, f) } this.ends[0].add(this.records[0], 1); this.ends[1].add(this.records[F], 1); if (y > 0.02 && this.now < 0.999) { const a = pipeAngle(y / FH), t = -a; this.lid.set([this.p.x, y + 0.002, this.p.z, 1, 0, S(t / 2), 0, C(t / 2)]); this.lid[14] = down(y / FH) * FH; this.top.add(this.lid, 1) } } for (const m of all) m.end(m === this.top ? down(this.t * 60) : 0)
  }
}
export { cameraPosition }
