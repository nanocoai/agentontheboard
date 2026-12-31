// SPDX-License-Identifier: Apache-2.0
// The place where it happened (blood.js): four posts and a yellow tape around it, a small card with a number beside each big stain, and in the middle, in chalk, the
// outline of a bug. Whoever walks through the tape tears it. After a while all of it is put away again.
//   site.opens(f, at, stains, near)   floor f, round at; it finds a place where the posts can stand
//   site.closes(now)                  site.update(dt, y)   y: how high the boards of that floor are in the picture
import * as T from 'three/webgpu'
import { faceDirection, float, texture, uv, vec2 } from 'three/tsl'
import { phone } from '../engine/load.js'
import { outline } from './blood-shapes.js'
import { painted, shape, signs, word } from './hall/kit.js'
import { hardOf } from './plan.js'
const { PI, ceil, cos, exp, hypot, max, min, random, sin } = Math, clamp = (x, a, b) => max(a, min(b, x)), smooth = t => t * t * (3 - 2 * t)
const HIGH = [0.86, 0.5], WIDE = 0.078, STEPS = phone ? 8 : 14, PER = 1.56 /* metres of tape for one time the words */, M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), S = new T.Vector3()
// half as wide and half as deep as the place may be, the best first
const SIZES = [[1.3, 1.15], [1.5, 1.3], [1.15, 1.3], [1.3, 0.95], [1.05, 1.05], [0.9, 1.2], [0.8, 0.95], [0.6, 1.1], [0.6, 0.8]], OFF = [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2], [0.35, 0.2], [-0.35, 0.2], [0.35, -0.2], [-0.35, -0.2], [0.55, 0], [-0.55, 0], [0, 0.45], [0, -0.45]]
const CUT = ['I was never here.', 'Force push!', 'It said DO NOT CROSS.'], gap = (hard, x, z) => hard.reduce((d, [a, b, c, e]) => min(d, hypot(x - clamp(x, a, c), z - clamp(z, b, e))), 9)
/** Where the four posts stand: [x, z] four times, round and round, or null. hard: what stands there already ([x0, z0, x1, z1]). The tape goes past things, not through them. */
export function posts(hard, at) {
  let best = null, low = 1.2; for (const [i, [w, d]] of SIZES.entries()) for (const [ox, oz] of OFF) {
    const x = at.x + ox, z = at.z + oz, l = [[x - w, z + d], [x + w, z + d], [x + w, z - d], [x - w, z - d]]; if (l.some(([a, b]) => a < -9.7 || a > 14.7 || b < -6.7 || b > 9.5 || gap(hard, a, b) < 0.17)) continue
    let bad = i * 0.05 + hypot(ox, oz) * 0.2; for (let k = 0; k < 4; k++) { const [a, b] = l[k], [c, e] = l[(k + 1) % 4]; for (let t = 1; t < 10; t++) if (gap(hard, a + (c - a) * t / 10, b + (e - b) * t / 10) < 0.03) bad += 0.06 } if (bad < low) { low = bad; best = l }
  } return best
}
export class Site {
  constructor(s) {
    const { light } = s; Object.assign(this, { s, on: false, t: 0, n: 0, was: new Map() }); const g = this.group = new T.Group(); g.name = 'site'; g.visible = false
    this.posts = new T.InstancedMesh(shape(k => { const black = k.P('plain', '#24272c', { rough: 0.45, coat: 0.3 }), red = k.P('plain', '#e2382f', { rough: 0.4, coat: 0.5 }); k.turned([[0, 0], [0.15, 0], [0.15, 0], [0.15, 0.014], [0.06, 0.034], [0.03, 0.05], [0.019, 0.075], [0.019, 0.9]], black, { sides: 18 }); k.turned([[0.019, 0.9], [0.034, 0.905], [0.038, 0.94], [0.024, 0.968], [0, 0.975]], red, { sides: 16 }) }), painted(light), 4); Object.assign(this.posts, { frustumCulled: false, castShadow: true }); this.posts.layers.enable(2)
    this.tape = this.ribbon(); this.cards = [1, 2, 3].map(n => { const draw = (c, w, h) => { c.fillStyle = '#ffd21f'; c.beginPath(); c.roundRect(1, 1, w - 2, h - 2, w * 0.08); c.fill(); word(c, String(n), w, h * 0.86, { y: h * 0.5, colour: '#17130a', weight: 800, share: 0.92 }) }; const m = signs(light, [{ at: [0, 0.125, 0.05], lean: -0.36, w: 0.2, h: 0.26, draw }, { at: [0, 0.125, -0.05], turn: PI, lean: -0.36, w: 0.2, h: 0.26, draw }], { wide: 128, dense: 480 }); m.renderOrder = 3; return m }); this.chalk = signs(light, [{ at: [0, 0.017, 0], lean: -PI / 2, w: 0.92, h: 1.06, draw: outline }], { wide: 512, dense: 460 }); this.chalk.renderOrder = 3; g.add(this.posts, this.tape, this.chalk, ...this.cards)
  }
  get meshes() { return [this.posts, this.tape, this.chalk, this.cards[0]] }
  // two heights, four sides: a strip for each, its corners in the order in which the tape is unrolled. The words can be read from both sides
  ribbon() {
    const e = document.createElement('canvas'), c = e.getContext('2d'); e.width = 1024; e.height = 52; c.fillStyle = '#ffcf14'; c.fillRect(0, 0, 1024, 52); c.fillStyle = '#17130a'; c.fillRect(0, 0, 1024, 3); c.fillRect(0, 49, 1024, 3); word(c, 'CODE SCENE', 400, 52, { x: 205, y: 26, colour: '#17130a', weight: 800, px: 39, space: 0.05 }); word(c, 'DO NOT CROSS', 480, 52, { x: 660, y: 26, colour: '#17130a', weight: 800, px: 39, space: 0.05 }); for (const x of [398, 432, 912, 946, 980]) { c.beginPath(); c.moveTo(x + 14, 6); c.lineTo(x + 28, 6); c.lineTo(x + 14, 46); c.lineTo(x, 46); c.fill() }
    const map = Object.assign(new T.CanvasTexture(e), { colorSpace: T.SRGBColorSpace, wrapS: T.RepeatWrapping, anisotropy: 8 }), n = 8 * (STEPS + 1) * 2, g = new T.BufferGeometry(), idx = []; for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * size), size).setUsage(T.DynamicDrawUsage)); for (let side = 0; side < 4; side++) for (let i = 0; i < STEPS; i++) for (let r = 0; r < 2; r++) { const a = ((side * 2 + r) * (STEPS + 1) + i) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) } g.setIndex(idx)
    const m = this.s.light.mover(new T.MeshBasicNodeMaterial({ side: T.DoubleSide }), ({ N }) => ({ normal: N.mul(faceDirection), albedo: texture(map, vec2(uv().x.mul(faceDirection), uv().y)).rgb, rough: float(0.42), metal: float(0), coat: float(0.35) })), o = Object.assign(new T.Mesh(g, m), { frustumCulled: false, castShadow: true, name: 'tape' }); o.layers.enable(2); return o
  }
  opens(f, at, stains, near = []) {
    const { s } = this, kind = s.people.staff.ways.map(s.house.byFloor[f][0]), hard = hardOf(kind), l = posts(hard, at); this.t = 0; this.shut = null; this.f = f; this.torn = [null, null, null, null]; this.on = true; this.at = l; this.pops = 0; this.posts.visible = this.tape.visible = !!l; this.was.clear()
    // the drawing: on free boards beside the one who did it, rather to the front; the numbers beside the biggest stains
    const free = (x, z, r) => gap(hard, x, z) > r && near.every(q => hypot(q.x - x, q.z - z) > r + 0.12), chalk = [[-0.62, 0.72], [0.62, 0.72], [0, 0.95], [-0.95, 0.2], [0.95, 0.2], [0, -0.95], [-0.7, -0.7], [0.7, -0.7]].map(([x, z]) => [at.x + x, at.z + z]).find(([x, z]) => free(x, z, 0.42)) ?? null; this.chalk.visible = !!chalk; if (chalk) { this.chalk.position.set(chalk[0], 0, chalk[1]); this.chalk.rotation.y = 0.35 }
    const big = stains.filter(q => q.y < 0.1 && !q.print && q.gone === null).sort((a, b) => b.size - a.size), put = []; for (const q of big) { if (put.length > 2) break; for (const a of [0.5, -0.5, 1.6, -1.6]) { const x = q.x + sin(a) * q.size * 0.62, z = q.z + cos(a) * q.size * 0.62; if (free(x, z, 0.16) && put.every(o => hypot(o[0] - x, o[1] - z) > 0.55) && (!chalk || hypot(chalk[0] - x, chalk[1] - z) > 0.5)) { put.push([x, z]); break } } } this.cards.forEach((c, i) => { const q = put[i]; c.visible = !!q; if (q) { c.position.set(q[0], 0, q[1]); c.rotation.y = 0.2 + (random() - 0.5) * 0.7 } })
    if (l) this.lay()
  }
  // how the tape hangs. torn: since when somebody walks through it; then it lies on the boards
  lay() {
    const { position: A, normal: N, uv: U } = this.tape.geometry.attributes, { at } = this; let way = 0; for (let side = 0; side < 4; side++) {
      const [x0, z0] = at[side], [x1, z1] = at[(side + 1) % 4], long = hypot(x1 - x0, z1 - z0), nx = (z1 - z0) / -long * -1, nz = -(x1 - x0) / long * -1, down = this.torn[side] === null ? 0 : smooth(clamp((this.t - this.torn[side]) / 0.45, 0, 1))
      for (let r = 0; r < 2; r++) for (let i = 0; i <= STEPS; i++) { const t = i / STEPS, bow = 1 - (2 * t - 1) ** 2, k = ((side * 2 + r) * (STEPS + 1) + i) * 2, hang = HIGH[r] - (0.035 + 0.02 * r) * bow, fall = down * min(1, bow * 2.6), y = max(0.03, hang + (0.03 - hang) * fall), lean = (0.012 * sin(t * 9 + side * 2 + r) + 0.06 * fall) * (bow > 0 ? 1 : 0), out = 0.018 + fall * 0.16 * sin(t * 7 + side), x = x0 + (x1 - x0) * t + nx * out, z = z0 + (z1 - z0) * t + nz * out; for (const e of [0, 1]) { const h = (e ? 0.5 : -0.5) * WIDE * (1 - 0.86 * fall); A.setXYZ(k + e, x + nx * lean * (e ? 1 : -1), y + h, z + nz * lean * (e ? 1 : -1)); N.setXYZ(k + e, nx, fall, nz); U.setXY(k + e, (way + long * t + r * 0.6) / PER, e) } } way += long
    } A.needsUpdate = N.needsUpdate = U.needsUpdate = true
  }
  closes(now = false) { if (!this.on) return; if (now) { this.on = this.group.visible = false; return } this.shut ??= this.t }
  // somebody goes through it
  crosses() {
    const { s, at } = this, { me } = s.game; if (!at || this.t < 2.4) return; for (const p of s.people.all) {
      if (p.pet || (p.you ? me.floor : p.floor) !== this.f || p.lift !== undefined || p.you && me.car) continue; const { x, z } = p.you ? me.pos : p.at, was = this.was.get(p); this.was.set(p, [x, z]); if (!was || hypot(was[0] - x, was[1] - z) > 1) continue
      for (let k = 0; k < 4; k++) { if (this.torn[k] !== null) continue; const [a, b] = at[k], [c, d] = at[(k + 1) % 4], side = (px, pz) => (c - a) * (pz - b) - (d - b) * (px - a), u = side(was[0], was[1]), v = side(x, z); if (u * v >= 0) continue; const t = ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2); if (t < 0.04 || t > 0.96) continue; this.torn[k] = this.t; this.s.noise?.on && s.noise.hiss(s.noise.bus(0.12, 0, 0.2), s.noise.now, 0.16, 0.8, 2600, 1.4, 'bandpass', 0.4); s.names.jokes(p, CUT[this.n++ % CUT.length], { tone: 'calm', long: 2.2 }) }
    }
  }
  update(dt, y) {
    if (!this.on) { this.group.visible = false; return } this.t += dt; const { t, at, s } = this, off = this.shut === null ? 0 : t - this.shut; if (off > 1.1) { this.closes(true); return } this.group.visible = true; this.group.position.y = y; const pop = (from, end = 0) => { const a = t - from; if (a <= 0) return 0; const up = 1 - exp(-a * 9) * cos(a * 17), o = clamp((off - end) / 0.22, 0, 1); return max(0, up * (this.shut === null ? 1 : 1 - o * o)) }
    if (at) {
      at.forEach(([x, z], i) => { const k = pop(i * 0.16, 0.3 + i * 0.08); this.posts.setMatrixAt(i, M.compose(P.set(x, 0, z), Q.identity(), S.set(max(k, 1e-4), max(k, 1e-4), max(k, 1e-4)))) }); this.posts.instanceMatrix.needsUpdate = true; while (this.pops < 4 && t > this.pops * 0.16) { this.pops++; if (s.game.mode !== 'me' || s.eye.floor === this.f) s.noise?.tock?.() }
      const long = clamp((t - 0.8) / 1.15, 0, 1) * (1 - clamp(off / 0.45, 0, 1)); this.tape.visible = long > 0; this.tape.geometry.setDrawRange(0, max(1, ceil(long * 4 * STEPS)) * 12); if (long > 0 && long < 1 && s.noise?.on && (this.zip ?? 0) < t) { this.zip = t + 0.045; s.noise.hiss(s.noise.bus(0.05, 0, 0.2), s.noise.now, 0.03, 0.8, 2100 + random() * 900, 2.4) } this.crosses(); if (this.torn.some(q => q !== null && t - q < 0.6)) this.lay()
    }
    this.cards.forEach((c, i) => c.scale.setScalar(max(pop(2.1 + i * 0.22, 0.1 * i), 1e-4))); const k = pop(1.6); this.chalk.scale.set(max(k, 1e-4), 1, max(k, 1e-4))
  }
}
