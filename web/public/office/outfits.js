// SPDX-License-Identifier: Apache-2.0
// Outfits: clothes for the whole robot, sewn for each of the six bodies (tailor.js) when somebody in sight wears one. Whoever is near is
// dressed with their own bones, so sleeves bend and coats sit down with them; the crowd has the same clothes with fewer corners.
//   outfits.wears(p, 'dino', { bare, far })   in every frame. Gives what they have on now, { top, back, hood, box, full }, or null: nothing yet
//   outfits.end()                             after everybody: whoever takes theirs off gets their own body back
// Nothing of this is loaded before the first outfit is in sight (wear.js).
import * as T from 'three/webgpu'
import { geometry, phone } from '../engine/load.js'
import { MOVES } from '../engine/light.js'
import { clothing } from './cloth.js'
import { CAST, Lot, shine } from './crowd.js'
import { MIRROR } from './many.js'
const BODY = CAST.map(id => /^bot-/.test(id)), FINE = phone ? 0.62 : 0.84, KEEP = phone ? 14 : 48
export class Outfits {
  constructor(stage) {
    Object.assign(this, { stage, can: null, made: new Map(), want: new Map(), jobs: new Map(), known: new Set(), on: new Map(), frame: 0, n: 0, ready: false })
    const { people: { crowd }, kit } = stage; this.real = kit.skin(clothing()); this.near = crowd.skin(false, clothing()); crowd.extra = this.lots = []; crowd.dressed = (p, l) => this.lot(p, l)
    this.worker = new Worker(new URL('./tailor-worker.js', import.meta.url), { type: 'module' }); this.worker.onmessage = e => this.hears(e.data); this.worker.onerror = e => { console.warn('tailor:', e.message); this.closed = true }
  }
  /** Can somebody with this body wear it? (People with a body of another kind keep their own clothes. A page that wants it dresses the characters of
   *  its pack too: link.dress = id => true, or [half width of its face, from, to] for one whose face is painted on; looks/looks.js keeps it as model.dress.) */
  fits(p) { return !p.pet && (p.cast < 6 ? BODY[p.cast] : !!this.stage.kit.models[CAST[p.cast]]?.dress) }
  wears(p, what, { bare = false, far = 0 } = {}) {
    if (!this.fits(p) || this.can && !this.can[what]) return null; if (p.suitOf !== what || p.suitBare !== bare || p.suitCast !== p.cast) { p.suitOf = what; p.suitBare = bare; p.suitCast = p.cast; p.suitKey = `${what} ${CAST[p.cast]}${bare ? ' bare' : ''}` }
    const m = this.made.get(p.suitKey); if (!m) { const w = this.want.get(p.suitKey); if (!w || far < w.far) this.want.set(p.suitKey, { what, id: CAST[p.cast], bare, far }); return p.suit = null } if (m.sorry || !this.ready) return p.suit = null
    m.used = this.frame; p.suit = m; p.suitAt = this.frame; const r = p.robot; if (r?.id === m.id) { const { mesh } = r; if (mesh.geometry !== m.g) { mesh.geometry = m.g; mesh.material = this.real; mesh.boundingSphere.copy(m.g.boundingSphere) } this.on.set(r, this.frame) }
    return m
  }
  end() {
    for (const [r, at] of this.on) if (at !== this.frame) { this.on.delete(r); r.mesh.geometry = r.model.g; r.mesh.material = r.model.material; r.mesh.boundingSphere.copy(r.model.g.boundingSphere) }
    this.frame++; if (this.closed || !this.can || this.jobs.size) return
    // one after the other, and first for whoever is nearest (not again what somebody asked for while it was being sewn)
    let key = null, best = null; for (const [k, w] of this.want) if (!this.made.has(k) && (!best || w.far < best.far)) { key = k; best = w } this.want.clear(); if (best && this.can[best.what]) this.sew(key, best)
  }
  sew(key, { what, id, bare }) {
    if (!this.known.has(id)) { this.known.add(id); const m = this.stage.kit.models[id], a = m.g.attributes; this.worker.postMessage({ body: { id, names: [...m.bones.map(b => b.name), 'feeler'], pos: a.position.array, nrm: a.normal.array, jnt: a.skinIndex.array, wgt: a.skinWeight.array, tint: a.tint.array, surf: a.surf.array, idx: m.g.index.array, ...(m.pack && { uv: a.uv.array, away: m.away, made: { bones: m.bones.map(({ name, up, at }) => ({ name, up, at })), face: m.f?.attributes.position.array ?? null, plate: m.plate ?? null, window: Array.isArray(m.dress) ? m.dress : null } }) } }) }
    const job = ++this.n; this.jobs.set(job, { key, what, id }); this.worker.postMessage({ job, what, id, bare, fine: FINE })
  }
  hears({ can, job, suit, crowd, sorry }) {
    if (can) return void (this.can = can); const { key, what, id } = this.jobs.get(job); if (sorry) { console.warn(`tailor: ${key}:`, sorry); this.made.set(key, { sorry }); return void this.jobs.delete(job) }
    const model = this.stage.kit.models[id], g = geometry({ position: [suit.pos, 3], normal: [suit.nrm, 4, true], skinIndex: [suit.jnt, 4], skinWeight: [suit.wgt, 4, true], tint: [suit.tint, 4, true], surf: [suit.surf, 4, true], uv: [suit.uv, 2, true], pat: [suit.pat, 4, true] }, suit.idx.length && suit.pos.length / 3 < 65536 ? Uint16Array.from(suit.idx) : suit.idx)
    const high = Math.max(suit.top, model.tall); g.boundingSphere = new T.Sphere(new T.Vector3(0, high * 0.52, 0), high * 0.95); const m = { id, what, g, crowd, lots: [], top: suit.top, back: suit.back, hood: suit.hood, box: suit.box, full: this.can[what].full, used: this.frame }
    this.made.set(key, m); const done = () => { this.jobs.delete(job); this.room() }; if (this.ready) return done(); this.warm(m).catch(e => console.warn('outfits:', e.message)).finally(() => { this.ready = true; done() })
  }
  // the crowd draws whoever wears this in a list of its own: made when the first one is seen from this far
  lot(p, l) {
    const m = p.suit; if (!m || p.suitAt < this.frame - 1) return null; return m.lots[l] ??= this.hang(m, l)
  }
  hang(m, l) {
    const { crowd } = this.stage.people, base = crowd.lots[CAST.indexOf(m.id)][l].meshes, { pos, bytes, more, idx } = m.crowd[l], n = pos.length / 3, u = new T.InterleavedBuffer(bytes, 16), s = new T.InterleavedBuffer(new Int8Array(bytes.buffer), 16), e = new T.InterleavedBuffer(more, 8), w = new T.InterleavedBuffer(new Uint16Array(more.buffer), 4)
    const shape = { a: { position: new T.BufferAttribute(pos, 3), normal: new T.InterleavedBufferAttribute(s, 4, 0, true), bones: new T.InterleavedBufferAttribute(u, 4, 4, true), tint: new T.InterleavedBufferAttribute(u, 4, 8, true), surf: new T.InterleavedBufferAttribute(u, 4, 12, true) }, index: new T.BufferAttribute(idx, 1), count: n, tris: idx.length / 3 }; if (l < 2) { shape.a.pat = new T.InterleavedBufferAttribute(e, 4, 0, true); shape.a.uv = new T.InterleavedBufferAttribute(w, 2, 2, true) }
    // (the face is the one of the plain body. Far away the plate behind it glows a little)
    const face = base[1] && { a: Object.fromEntries(Object.entries(base[1].geometry.attributes).filter(([k]) => !/^at\d/.test(k))), index: base[1].geometry.index }; if (l === 2) shine(shape, m.face ??= this.plate(m.id), 0.6, 0.05)
    const lot = new Lot([[shape, l < 2 ? this.near : crowd.mats.far], ...(face ? [[face, crowd.mats.face]] : [])], crowd.most, `${m.id} ${m.what} ${l}`); lot.meshes.forEach((q, i) => { const b = base[i]; q.castShadow = b.castShadow; q.layers.mask = b.layers.mask; q.renderOrder = b.renderOrder; for (const k of ['poses', 'picture', 'hue', 'slot']) if (k in b) q[k] = b[k] }); crowd.group.add(...lot.meshes); this.lots.push(lot); lot.of = m; return lot
  }
  plate(id) { const q = this.stage.people.crowd.lots[CAST.indexOf(id)][0].meshes[1].geometry.attributes.position; return { a: { position: q } } }
  // not more than a wardrobe can hold: what nobody has worn for longest goes away
  room() {
    if (this.made.size <= KEEP) return; const old = [...this.made].filter(([, m]) => !m.sorry && this.frame - m.used > 600).sort((a, b) => a[1].used - b[1].used).slice(0, this.made.size - KEEP)
    for (const [k, m] of old) { this.made.delete(k); m.g.dispose(); for (const lot of m.lots) if (lot) { this.lots.splice(this.lots.indexOf(lot), 1); for (const q of lot.meshes) { q.removeFromParent(); q.geometry.dispose() } } }
  }
  // The shaders of the first outfit, made before anybody wears it: near and in the crowd, with their shadows, in the floor and in the mirror
  async warm(m) {
    const { stage } = this, { picture, scene, camera, light, house, kit } = stage, { renderer } = picture, r = kit.make(m.id), lots = [0, 1, 2].map(l => m.lots[l] = this.hang(m, l)), all = [r.mesh, ...lots.flatMap(l => l.meshes)]; r.mesh.geometry = m.g; r.mesh.material = this.real; r.group.visible = false; scene.add(r.group); r.group.traverse(o => o.layers.enable(MIRROR)); r.mesh.layers.enable(MOVES)
    const make = async (target, eye) => { for (const q of all) { const was = renderer.getRenderTarget(), { visible } = q, up = q === r.mesh ? r.group : null; q.visible = true; if (up) up.visible = true; q.frustumCulled = false; renderer.setRenderTarget(target); let made; try { made = renderer.compileAsync(q, eye, scene) } finally { renderer.setRenderTarget(was); q.visible = visible; if (up) up.visible = false } await made.catch(() => {}); await new Promise(f => setTimeout(f)) } }
    try { await make(picture.lit.renderTarget, camera); if (house?.polish) await make(house.polish.sharp, house.polish.eye); const glass = stage.market?.mirror; if (glass?.target && !phone) await make(glass.target, glass.eye); await light.shades(renderer, scene, () => false, all) } finally { r.group.removeFromParent(); r.mesh.skeleton.dispose(); const i = kit.all.indexOf(r); if (i >= 0) kit.all.splice(i, 1) }
  }
}
