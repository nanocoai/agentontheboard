// SPDX-License-Identifier: Apache-2.0
// Everything one can buy, in the house: the same things as in the Tower (office/items.js), in the light of the house. The page opens
// without their shapes. With it come the names, sizes and pictures that the panels ask for, and all shaders. The shapes are fetched
// when somebody has something; they are cut in small steps, a few thousandths of a second in each picture, and then grow in softly.
//   goods.here      are the shapes there?      await goods.bring()     brings them now (it is done once)
import * as T from 'three/webgpu'
import { Fn, abs, dot, float, mix, normalize, pow, step, vec3, vec4 } from 'three/tsl'
import { squash } from '../engine/light.js'
import { uniform } from '../engine/uniform.js'
import { json, pack, phone } from '../engine/load.js'
import { Stock } from '../office/herd.js'
import { Items, known } from '../office/items.js'
import { Flock } from './pets.js'
import { RISE } from './plan.js'
const { PI, max, min, tan, exp } = Math, LENS = 0.52 // the lens of the Tower: half the height of its picture, one metre away
// which picture of wood and cloth of the house (skins.js: oak, plaster, linen, wool) is the nearest to a kind of paint (KIND in office/items.js, from 1 on)
const CLOTH = [0, 0, 1, 1, 1, 2, 3, 1, 1, 1, 3, 3], SLICE = 5
const RUG = 0.011, low = at => { const y = at.y / RISE; return Math.abs(y - Math.round(y)) * RISE < 0.02 }, edge = (w, d) => min(0.15, 0.3 * min(w, d))
// light around somebody is quiet here, and by day it needs a little more to be seen at all
const GLOW = { day: 1.15, evening: 0.85 }
// a corner of nothing, laid out like the corners of everything else: the shaders are made for it while the page opens
export const nothing = () => { const u = new T.InterleavedBuffer(new Uint8Array(24), 8); return new Stock().add('nothing', { a: { position: new T.BufferAttribute(new Float32Array(9), 3), normal: new T.BufferAttribute(new Int8Array(12), 4, true), tint: new T.InterleavedBufferAttribute(u, 4, 0, true), surf: new T.InterleavedBufferAttribute(u, 4, 4, true) }, index: new T.BufferAttribute(new Uint32Array(3), 1) }).seal() }
// the next picture, or soon after when nobody looks at the page
const next = () => new Promise(done => { const t = setTimeout(done, 120); requestAnimationFrame(() => { clearTimeout(t); setTimeout(done) }) })
export class Goods extends Items {
  constructor(stage) { super(stage); Object.assign(this, { group: new T.Group(), grain: uniform(0), lens: uniform(1), glow: uniform(1), grow: uniform(0), dark: 34, sheen: 0.2, storm: 0.55, strong: 3.6, seam: [1.5, 1.22, 0.82], here: false, job: null, looked: 0.4 }); this.group.name = 'things' }
  animals() { return new Flock(this) }
  async load() { const [book, pets] = await Promise.all([json('items/items.json'), json('items/pets.json')]); this.book = known(book.items); this.pets.book = pets.pets; this.levels = this.pets.levels = phone ? [1, 2] : [0, 1, 2]; this.tables() }
  build() {
    this.stock = this.clearStock = this.pets.stock = nothing(); super.build(); this.herds = [this.solid, this.glass, this.ghosts, this.pets.herd]; for (const h of [...this.herds, this.auras.herd, this.cards.herd]) { h.few = 2; if (!h.whole && !h.meshes.length) h.make(h.most) }
    this.stage.scene.add(this.group); return this // (what people own comes a moment after the house is open: `looked`, draw)
  }
  // ---- the shapes
  /** Has anybody anything that one could see? */
  get wanted() { const { shop, collectibles } = this.stage.link?.feed ?? {}; return Object.values(shop?.inventory ?? {}).some(o => o?.owned?.length || Object.keys(o?.worn ?? {}).length) || (shop?.upgrades ?? []).some(u => u.done || u.funded > 0) || (collectibles?.cards ?? []).some(c => c?.owner) }
  files() { return this.coming ??= Promise.all([pack('items/items.bin'), pack('items/pets.bin')]) }
  bring() { return this.job ??= this.cutting().catch(e => { this.job = this.coming = null; this.looked = 20; console.warn('things:', e.message) }) }
  async cutting() {
    const { house, picture: { renderer } } = this.stage, [file, pets] = await this.files(); let t = performance.now(); const slow = async list => { for (const _ of list) if (performance.now() - t > SLICE) { await next(); t = performance.now() } }
    await next(); await slow(this.cut(file)); await next(); await slow(this.stand(file)); await next(); t = performance.now(); this.pets.shapes(pets); await next(); await house.skin.fill(renderer); await next()
    this.solid.restock(this.stock); this.glass.restock(this.clearStock); this.ghosts.restock(this.stock); this.pets.herd.restock(this.pets.stock); this.sort(); this.pets.sort(); this.grain.value = 1
    // the floor shows them too, in a picture of its own kind
    if (house.polish) await house.prepare([...this.herds, this.auras.herd, this.cards.herd].flatMap(h => h.meshes), house.polish.sharp, house.polish.eye); await next(); this.here = this.pets.here = true
  }
  // ---- parts of the shaders
  layer(kind) { return CLOTH.reduce((a, l, i) => mix(a, float(l), step(i + 0.5, kind)), float(CLOTH[0])).add(0.5).toInt() }
  place(m, q = this.moved()) { return super.place(m, { ...q, p: q.p.mul(this.grow) }) }
  // what is not paid for yet: pale, like a drawing in the air (in the Tower it is blue, and lines of light run up)
  ghost() {
    const { light } = this.stage, m = Object.assign(new T.NodeMaterial(), { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }), { q, v } = this.place(m, this.moved(true))
    m.fragmentNode = Fn(() => { const rim = pow(abs(dot(normalize(v.N), v.V())).oneMinus().clamp(1e-4, 1), 1.6), a = rim.mul(0.62).add(0.14).mul(step(1e-4, q.rest.w)); return vec4(squash(vec3(1, 0.95, 0.86).mul(light.lamps.mul(-1.6).add(3.2))).mul(a), a) })(); return m
  }
  // ---- in every picture
  // which floor something is on: that of its owner (in the lift between two), or the one under it
  within(at, place) { const o = this.room_ ??= [PI / 2, PI, 0, 0]; o[0] = PI / 2; o[1] = PI; o[2] = (place ? place.lift ?? place.floor : min(this.stage.house.n, max(0, Math.floor((at.y + 0.35) / RISE)))) * RISE; o[3] = 0; return o }
  // (the eye is far away, but with a long lens: `d` is how far it would be with the lens of the Tower)
  fine(d, wide) { return d < 5.4 * wide && !phone ? 0 : d < (phone ? 15 : 24) * wide ? 1 : 2 }
  add(id, o, camera) { if (this.here) super.add(id, o, camera) }
  // the soft dark under what stands on the floor: it lies on the rugs, which are a centimetre thick, and it is wide enough to be seen from above
  spot(at, w, d, o = {}) { if (!low(at)) return super.spot(at, w, d, o); const e = 2 * edge(w, d); super.spot({ x: at.x, y: at.y + RUG, z: at.z }, w + e, d + e, { ...o, deep: min(0.85, (o.deep ?? 0.6) * 1.4) }) }
  // what of each thing touches the ground (less than 5 cm over it), as [x0, z0, x1, z1]: a plant is wide, its pot is not
  *stand(file) { this.feet = {}; for (const [name, e] of Object.entries(this.book)) if (e.feet) this.feet[name] = e.feet; else if (e.stands && e.at && e.step && !e.alone) { const U = new Uint16Array(file.corners(e.at, Uint8Array).buffer), f = [9, 9, -9, -9]; for (let i = 0; i < U.length; i += 6) if (U[i + 1] * e.step < 0.05) { const x = e.lo[0] + U[i] * e.step, z = e.lo[2] + U[i + 2] * e.step; f[0] = min(f[0], x); f[1] = min(f[1], z); f[2] = max(f[2], x); f[3] = max(f[3], z) } if (f[0] < 9) this.feet[name] = f; yield } }
  // the soft dark under it is there, and not under all its leaves
  under(t, { at, size: k = 1, stretch }) {
    const { S } = t, f = this.feet?.[t.name], [kx, , kz] = stretch ?? [1, 1, 1]; if (!f) return; const w = (f[2] - f[0]) * k * kx, d = (f[3] - f[1]) * k * kz, box = this.size(t.name); if (w * d > 0.5 * box.w * box.d * k * k * kx * kz) return
    const m = this.m_ ??= new T.Vector3(), rim = min(0.09, 0.03 + 0.1 * min(w, d)); m.set((f[0] + f[2]) / 2 * k * kx, 0, (f[1] + f[3]) / 2 * k * kz).applyQuaternion((this.q_ ??= new T.Quaternion()).set(S[4], S[5], S[6], S[7])); S[0] = at.x + m.x; S[2] = at.z + m.z; S[8] = w / 2 + rim; S[9] = d / 2 + rim
  }
  fixed(id, o) { const t = super.fixed(id, o); if (t?.S && low(o.at)) { this.under(t, o); const { S } = t, e = edge(S[8] * 2, S[9] * 2); S[1] += RUG; S[8] += e; S[9] += e; S[11] = 0.85 } return t }
  put(t, level, spot, camera) { if (this.here) super.put(t, level, spot, camera) }
  draw(dt, camera) {
    const { stage } = this; if (!this.here) { if (!this.job && (this.looked -= dt) < 0) { this.looked = 1; if (this.wanted) this.bring() } return }
    if (this.grow.value < 1) { this.up = min(1, (this.up ?? 0) + dt / 0.7); const t = this.up - 1; this.grow.value = this.up < 1 ? 1 + 2.2 * t * t * t + 1.2 * t * t : 1 } this.lens.value = tan(stage.camera.fov * PI / 360) / LENS
    const glow = GLOW[document.body.dataset.hour] ?? 1; this.glow.value += (glow - this.glow.value) * (1 - exp(-dt * 2)); super.draw(dt, camera)
  }
}
