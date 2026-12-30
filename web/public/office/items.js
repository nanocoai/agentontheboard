// SPDX-License-Identifier: Apache-2.0
// Everything one can buy, wherever it is: on a shelf, on a head, on a desk, in the hall. All things of all kinds are one mesh and
// one shader, and what is made of glass is a second one; the card draws each as often as somebody asked for it in this frame.
//   await items.load()   items.build()          (once: after tower.build, before the first picture)
//   items.add(id, { at, spin | turn, size, place, … }, camera)     draws one now: call it in every frame it should be seen
//   items.draw(dt, camera)                      once in every frame, after everybody has added, before tower.mirror
//   items.has(id)   items.size(id) → { w, h, d, lo, hi, r }   items.icon(id) → url   items.card(id) → url   items.about(id)
// id: of the catalogue ("living-wall"), of the pack ("default:cap") or plain ("cap"). What this page has no model of is a present.
// Auras and pets have their own ways of being drawn (aura.js, pets.js): add() knows them too, so a shelf can show everything.
// The things of the first shop lie in one file. Every later one has a file of its own (`alone`) that comes when somebody has it or
// looks at it: there is room for all of them in the buffers, and nothing is drawn until it is there.
//   items.ready(id)      is its shape there? If not, it is asked for
import * as T from 'three/webgpu'
import { Fn, If, abs, acos, atan, attribute, cameraPosition, cos, cross, dFdx, dFdy, dot, exp, faceDirection, float, floor, fract, fwidth, int, inverseSqrt, length, max, min, mix, normalize, positionGeometry, positionWorld, pow, reflect as bounce, select, sign, sin, smoothstep, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniformArray } from '../engine/uniform.js'
import { MOVES, squash } from '../engine/light.js'
import { json, pack, phone } from '../engine/load.js'
import { Auras } from './aura.js'
import { Cards, H as CARD_H, W as CARD_W } from './cards.js'
import { BACK, straps } from './fit.js'
import { Herd, Stock } from './herd.js'
import { Pets, petThings } from './pets.js'
import { FH, WALK } from './plan.js'
import { DEPTH, LAYERS } from './surfaces.js'
import { MIRROR } from './many.js'
import { WARDROBE } from './wardrobe.js'
// what a paint is made of: 1 to 12 are the pictures of the rooms (surfaces.js), then leaves, stones that shine, lamps, what is lit from inside (an aquarium), a ball of little mirrors
const KIND = { plain: 0, oak: 1, marble: 3, terrazzo: 4, plaster: 5, linen: 6, wool: 7, leather: 8, moss: 11, felt: 12, leaf: 13, gem: 14, glow: 15, lit: 16, mirrors: 17 }, TILE = [0.5, 1, 0.8, 0.5, 0.7, 0.15, 0.17, 0.2, 1, 0.6, 0.3, 0.16], SOFTER = DEPTH.map((v, i) => i === 7 ? v * 0.45 : v)
// numbers of parts that move in their own way for each thing: headphones around a head, cloth on a back, wings; the dark under a thing. And how many rows the table of all other parts has for each
const BAND = 119, CLOTH = 120, WING = 121, SPOT = 122, ROWS = 5, LAMP = 1.7
const OWN = { headphones: BAND, cape: CLOTH, wings: WING }
// a desk with less on it: without its own screen, where one of glass stands already. True for the corners that go
const BARE = { 'big-desk': (x, y, z) => x > 0.1 && y > 0.781 && z < 0.06, 'standing-desk': (x, y, z) => x > 0.1 && y > 0.921 && z < 0.06 }
const V = new T.Vector3(), Y = new T.Vector3(0, 1, 0), Q = new T.Quaternion(), BALL = new T.Sphere()
const { sin: S, cos: C, PI, atan2, hypot, floor: down, max: big, min: small } = Math
const WAVES = { sine: (m, a) => m[2] + m[3] * S(a), half: (m, a) => m[2] + m[3] * big(0, S(a)) ** m[6], saw: (m, a) => m[2] + m[3] * (a / (PI * 2) - down(a / (PI * 2))), square: (m, a) => m[2] + (S(a) > m[7] ? m[3] : 0), line: (m, a, t) => m[2] + m[4] * t }
// Without WebGPU a herd is a mesh for each shape, made when the shape is seen first, and each mesh is one call in the picture, one in the mirror of the
// floor and one in the shadow. So there one mesh is made at once (its shader is then built behind the page that loads, and nobody waits for the first
// hat), and the shapes in `far`, which nobody misses in a mirror, are only in the picture.
export function lighten(herd, far = []) {
  if (herd.whole || !herd.parts.length) return; const only = new Set(far), told = new Set(); herd.parts[0].mesh ??= herd.make(herd.most)
  herd.fill = (m, l) => { if (!told.has(m)) { told.add(m); if (only.has(l[0])) { m.castShadow = false; m.layers.set(0) } } Herd.prototype.fill.call(herd, m, l) }
}
// what this page has a shape or a picture of: the models, and the outfits, which are sewn (outfits.js)
export const known = models => ({ ...Object.fromEntries(Object.keys(WARDROBE).map(id => [id, { kind: 'wearable', slot: 'outfit' }])), ...models })
export class Items {
  constructor(stage) { Object.assign(this, { stage, time: 0, pool: [], used: 0, book: {}, names: new Map(), lists: {}, parts: [null], playing: new Set(), drawn: 0 }); this.pets = stage.pets = this.animals() }
  animals() { return new Pets(this) }
  async load() { const [book, file] = await Promise.all([json('items/items.json'), pack('items/items.bin'), this.pets.load()]); this.book = known(book.items); this.shapes(file) }
  // ---- names
  // the page's own name of a thing, or null: 'default:cap', 'cap', 'living-wall' → 'upgrade-living-wall'
  find(id) {
    if (!id || typeof id !== 'string') return null; let n = this.names.get(id); if (n !== undefined) return n; const all = this.book, ref = this.stage.link?.feed?.shop, of = l => l?.find?.(i => i?.id === id)?.item, own = String(of(ref?.catalog) ?? of(ref?.upgrades) ?? of(ref?.cards) ?? id), [kit, last] = own.includes(':') ? own.split(':') : ['default', own]
    n = kit !== 'default' ? null : all[last] ? last : all['upgrade-' + last] ? 'upgrade-' + last : null; if (n || ref) this.names.set(id, n); return n
  }
  has(id) { return !!this.find(id) }
  about(id) { return this.book[this.find(id) ?? 'present'] }
  size(id) { const e = this.about(id); if (e.size) return e.size; const [lo, hi] = e.box ?? [[-0.25, 0, -0.25], [0.25, 0.5, 0.25]], [w, h, d] = hi.map((v, i) => v - lo[i]); return e.size = { w, h, d, lo, hi, r: hypot(w, h, d) / 2 } }
  icon(id) { return new URL(`../assets/items/pics/${this.find(id) ?? 'present'}.webp`, import.meta.url).href }
  card(id) { return new URL(`../assets/items/pics/${this.about(id).card ?? 'card-01'}-big.webp`, import.meta.url).href }
  // ---- corners
  // what the shader and the panels have to know before any shape is there: the table of all parts that move, how capes fit, how big an aura and a card are
  tables() {
    for (const e of Object.values(this.book)) { if (e.at) for (const p of e.parts ?? []) { p.code = this.parts.length; this.parts.push(p) } if (e.fx) e.box = [[-0.85, 0, -0.85], [0.85, 1.4, 0.85]]; else if (e.card) e.box = [[-CARD_W / 2, 0, -0.08], [CARD_W / 2, CARD_H + 0.02, 0.05]] }
    this.fits = uniformArray(Array.from({ length: 26 }, (_, i) => i % 2 ? new T.Vector4(0, 1, 0, 0) : new T.Vector4(1, 1, 1, 0)), 'vec4'); this.table = uniformArray(Array.from({ length: this.parts.length * ROWS }, (_, i) => i % ROWS < 3 ? new T.Vector4(+(i % ROWS === 0), +(i % ROWS === 1), +(i % ROWS === 2), 0) : i % ROWS === 3 ? new T.Vector4(0, 0, 0, 0) : new T.Vector4(1, 1, 1, 0)), 'vec4')
  }
  shapes(file) { this.tables(); for (const _ of this.cut(file)); }
  // the corners of one thing, laid out like those of all others, and where each of its levels begins and how long it is
  shape(name, e, raw, lists, key) {
    const n = raw.length / 12, U = new Uint16Array(raw.buffer), I = new Int8Array(raw.buffer), gone = key === 'solid' && BARE[name]; if (gone) { const off = v => gone(...[0, 1, 2].map(a => e.lo[a] + U[v * 6 + a] * e.step)); lists = lists.concat(lists.map(l => { const o = []; for (let i = 0; i < l.length; i += 3) if (!off(l[i]) || !off(l[i + 1]) || !off(l[i + 2])) o.push(l[i], l[i + 1], l[i + 2]); return o })); e.bare = true } const to = new Int32Array(n).fill(-1); let m = 0, all = 0; for (const l of lists) { all += l.length; for (const v of l) if (to[v] < 0) to[v] = m++ } const pos = new Float32Array(m * 3), nrm = new Int8Array(m * 4), B = new Uint8Array(m * 8), idx = new Uint32Array(all), b = v => Math.round(small(1, big(0, v)) * 255), codes = (e.parts ?? []).map(p => p.code)
    for (let i = 0; i < n; i++) { const o = to[i]; if (o < 0) continue; const p = e.paints[raw[i * 12 + 6]], lit = p[7] === 'glow', part = I[i * 12 + 11]; if (part) e.parts[part - 1].rgb ??= p.slice(0, 3); for (let a = 0; a < 3; a++) { pos[o * 3 + a] = e.lo[a] + U[i * 6 + a] * e.step; nrm[o * 4 + a] = I[i * 12 + 8 + a]; B[o * 8 + a] = b(p[a]) } nrm[o * 4 + 3] = OWN[name] ?? (part ? codes[part - 1] : 0); B[o * 8 + 3] = b(key === 'clear' ? p[8] : p[3]); B[o * 8 + 4] = b((KIND[p[7]] ?? 0) / 31); B[o * 8 + 5] = b(lit ? p[6] / 8 : p[4]); B[o * 8 + 6] = b(p[5]); B[o * 8 + 7] = raw[i * 12 + 7] + 3 }
    let f = 0; const ranges = lists.map(l => { const r = [f, l.length]; for (const v of l) idx[f++] = to[v]; return r }); if (e.slot === 'hat') e.cpu = { pos, idx: idx.subarray(0, ranges[0][1]) }; const u = new T.InterleavedBuffer(B, 8); return [{ a: { position: new T.BufferAttribute(pos, 3), normal: new T.BufferAttribute(nrm, 4, true), tint: new T.InterleavedBufferAttribute(u, 4, 0, true), surf: new T.InterleavedBufferAttribute(u, 4, 4, true) }, index: new T.BufferAttribute(idx, 1) }, ranges]
  }
  // all shapes, one after the other: whoever has no time for all of them at once rests in between (house/items.js)
  *cut(file) {
    const levels = this.levels = phone ? [1, 2] : [0, 1, 2], solid = this.stock = new Stock(), clear = this.clearStock = new Stock(), at = { solid: {}, clear: {} }, take = (name, e, raw, lists, into, key) => { const [shape, ranges] = this.shape(name, e, raw, lists, key); at[key][name] = ranges.slice(0, levels.length); if (ranges.length > levels.length) at[key][name + '/bare'] = ranges.slice(levels.length); into.add(name, shape) }
    for (const [name, e] of Object.entries(this.book)) if (e.at && !e.alone) { const raw = file.corners(e.at, Uint8Array), of = l => levels.map(i => file.order(l[i])); take(name, e, raw, of(e.solid), solid, 'solid'); if (e.clear) take(name, e, raw, of(e.clear), clear, 'clear'); yield }
    // two things that no pack has: a small ring of brass where a feeler comes out of a hat, and the straps of a pack, cut for each body (fit.js)
    { const own = (name, { pos, nrm, idx, lists = null }, paint, box, glass = false) => { const n = pos.length / 3, N = new Int8Array(n * 4), B = new Uint8Array(n * 8); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) N[i * 4 + k] = nrm[i * 3 + k] * 127; B.set(paint[i]?.length ? paint[i] : paint, i * 8) } const u = new T.InterleavedBuffer(B, 8); this.book[name] = { at: true, box, kind: 'own', clear: glass }; (glass ? clear : solid).add(name, { a: { position: new T.BufferAttribute(new Float32Array(pos), 3), normal: new T.BufferAttribute(N, 4, true), tint: new T.InterleavedBufferAttribute(u, 4, 0, true), surf: new T.InterleavedBufferAttribute(u, 4, 4, true) }, index: new T.BufferAttribute(new Uint32Array(idx), 1) }); at[glass ? 'clear' : 'solid'][name] = levels.map(l => lists?.[l] ?? [0, idx.length]) }
      const A = phone ? 14 : 22, D = phone ? 6 : 10, pos = [], nrm = [], idx = []; for (let i = 0; i <= A; i++) for (let j = 0; j <= D; j++) { const a = i / A * PI * 2, b = j / D * PI * 2, x = C(b); pos.push(C(a) * (1 + 0.3 * x), S(b) * 0.24, S(a) * (1 + 0.3 * x)); nrm.push(C(a) * x, S(b), S(a) * x); if (i < A && j < D) { const p = i * (D + 1) + j, q = p + D + 1; idx.push(p, p + 1, q, q, p + 1, q + 1) } }
      own('eyelet', { pos, nrm, idx }, [236, 196, 116, 82, 0, 32, 90, 255], [[-1.3, -0.24, -1.3], [1.3, 0.24, 1.3]]); for (const id of Object.keys(BACK)) own('straps-' + id, straps(id, phone ? 0.6 : 1), [58, 56, 66, 200, Math.round(KIND.linen / 31 * 255), 0, 0, 235], [[-0.6, 0.4, -0.55], [0.6, 1.2, 0.55]])
      // the foot of a card: a small loaf of brass
      { const pos = [], nrm = [], idx = [], M = 10; for (let i = 0; i <= M; i++) { const a = i / M * PI, z = -C(a), y = S(a) ** 0.6; for (const [x, s] of [[-0.075, -1], [-0.071, 0], [0.071, 0], [0.075, 1]]) { const k = s ? 0.86 : 1; pos.push(x, y * 0.03 * k, z * 0.042 * k); const l = hypot(z, y, s); nrm.push(s / l, y / l, z / l) } if (i) for (let j = 0; j < 3; j++) { const p = (i - 1) * 4 + j, q = p + 4; idx.push(p, p + 1, q, q, p + 1, q + 1) } } own('card-foot', { pos, nrm, idx }, [232, 190, 110, 70, 0, 32, 60, 255], [[-0.075, 0, -0.042], [0.075, 0.03, 0.042]]); this.book['card-foot'].stands = true }
      // the stand of a sign that says how many coins are still missing (upgrades.js)
      { const pos = [], nrm = [], idx = [], M = phone ? 9 : 16, line = [[0.15, 0], [0.15, 0.01], [0.128, 0.022], [0.02, 0.034], [0.011, 0.055], [0.011, 0.985], [0, 0.985]]; for (let i = 1; i < line.length; i++) { const [r0, y0] = line[i - 1], [r1, y1] = line[i], l = hypot(r1 - r0, y1 - y0), nr = (y1 - y0) / l, ny = (r0 - r1) / l, o = pos.length / 3; for (let j = 0; j <= M; j++) { const a = j / M * PI * 2; pos.push(C(a) * r0, y0, S(a) * r0, C(a) * r1, y1, S(a) * r1); for (let k = 0; k < 2; k++) nrm.push(C(a) * nr, ny, S(a) * nr); if (j < M) { const p = o + j * 2; idx.push(p, p + 1, p + 2, p + 2, p + 1, p + 3) } } } own('sign-stand', { pos, nrm, idx }, [226, 178, 92, 74, 0, 235, 60, 255], [[-0.15, 0, -0.15], [0.15, 0.985, 0.15]]); this.book['sign-stand'].stands = true }
      // a small figure of porcelain: it stands in for a body where an aura is shown for sale
      { const pos = [], nrm = [], idx = [], line = [[0, 0.05], [0.26, 0.05], [0.31, 0.03], [0.31, 0], [0.31, 0.03], [0.29, 0.055], [0.12, 0.075]]; for (let i = 0; i <= 20; i++) { const a = i / 20 * PI; line.push([S(a) * 0.36 * (1 + 0.13 * C(a)) + 0.05 * (1 - i / 20), 0.66 - C(a) * 0.6]) } const L = line.slice(4), M = phone ? 18 : 30; L.forEach(([r, y], i) => { const [r0, y0] = L[big(0, i - 1)], [r1, y1] = L[small(L.length - 1, i + 1)], l = hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = -(r1 - r0) / l; for (let j = 0; j <= M; j++) { const a = j / M * PI * 2; pos.push(C(a) * r, y, S(a) * r); nrm.push(C(a) * nr, ny, S(a) * nr); if (i && j < M) { const p = (i - 1) * (M + 1) + j, q = p + M + 1; idx.push(p, q, p + 1, p + 1, q, q + 1) } } }); const white = [244, 238, 230, 70, 0, 0, 255, 255], ink = [34, 30, 44, 60, 0, 0, 255, 255], paints = pos.map(() => white).slice(0, pos.length / 3); for (const s of [-1, 1]) { const o = pos.length / 3, E = 12, on = (x, y) => { const a = Math.acos(small(1, big(-1, (0.66 - y) / 0.6))), r = S(a) * 0.36 * (1 + 0.13 * C(a)) + 0.05 * (1 - a / PI); return [x, y, Math.sqrt(big(0, r * r - x * x)) + 0.004] }; pos.push(...on(s * 0.095, 0.86)); nrm.push(s * 0.25, 0.25, 0.93); paints.push(ink); for (let j = 0; j <= E; j++) { const a = j / E * PI * 2; pos.push(...on(s * 0.095 + C(a) * 0.034, 0.86 + S(a) * 0.056)); nrm.push(s * 0.25, 0.25, 0.93); paints.push(ink); if (j < E) idx.push(o, o + 1 + j, o + 2 + j) } } own('figure', { pos, nrm, idx }, paints, [[-0.38, 0, -0.38], [0.38, 1.27, 0.38]]); this.book.figure.stands = true }
      yield; petThings(own, this.book); yield }
    // the dark spot under a thing
    { const u = new T.InterleavedBuffer(new Uint8Array(32), 8); clear.add('spot', { a: { position: new T.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1]), 3), normal: new T.BufferAttribute(new Int8Array([0, 127, 0, SPOT, 0, 127, 0, SPOT, 0, 127, 0, SPOT, 0, 127, 0, SPOT]), 4, true), tint: new T.InterleavedBufferAttribute(u, 4, 0, true), surf: new T.InterleavedBufferAttribute(u, 4, 4, true) }, index: new T.BufferAttribute(new Uint32Array([0, 2, 1, 1, 2, 3]), 1) }); at.clear.spot = [[0, 6]] }
    // those that come later: their names, and room for as much as they are
    const later = Object.entries(this.book).filter(([, e]) => e.at && e.alone), room = key => later.reduce(([n, m], [, e]) => e[key] ? [n + e.at[3], m + levels.reduce((a, l) => a + e[key][l][2], 0)] : [n, m], [0, 0])
    for (const [stock, key] of [[solid, 'solid'], [clear, 'clear']]) { stock.seal(later.filter(([, e]) => e[key]).map(([name]) => name), room(key)); for (const [name, e] of later) if (e[key]) levels.forEach((_, l) => stock.at.set(`${name} ${l}`, { from: 0, count: 0, base: 0, here: false })); yield; for (const [name, ranges] of Object.entries(at[key])) { const q = stock.at.get(name.split('/')[0]); ranges.forEach(([from, count], l) => stock.at.set(`${name} ${l}`, { from: q.from + from, count, base: q.base })) } }
  }
  // ---- things with a file of their own
  ready(id) { const name = this.find(id), e = name && this.book[name]; if (!e?.at || this.here === false) return false; if (e.alone && !e.here) this.need(name); return !e.alone || !!e.here }
  // (not before the first shop is there: until then nobody keeps room for it, and it would be lost)
  need(name) { const e = this.book[name]; if (!e?.alone || !this.here || e.asked > this.time) return; e.asked = Infinity; pack(`items/one/${name}.bin`).then(file => this.arrives(name, e, file)).catch(err => { e.asked = this.time + 20; console.warn('things:', err.message) }) }
  // its corners go into the room that was kept free, some in each picture; when the last one is there it can be seen
  arrives(name, e, file) {
    const raw = file.corners(e.at, Uint8Array), keys = ['solid', 'clear'].filter(k => e[k]); let left = keys.length; for (const key of keys) {
      const stock = key === 'solid' ? this.stock : this.clearStock, [shape, ranges] = this.shape(name, e, raw, this.levels.map(l => file.order(e[key][l])), key)
      stock.bring(name, shape, () => { const q = stock.at.get(name); ranges.forEach(([from, count], l) => Object.assign(stock.at.get(`${name} ${l}`), { from: q.from + from, count, base: q.base, here: true })); if (!--left) { e.here = true; this.solid.sign = this.glass.sign = null } })
    }
  }
  // ---- what the card has to know
  build() {
    const { tower, picture: { renderer } } = this.stage, group = this.group ?? tower.group, most = phone ? 420 : 1200, a = this.solid = new Herd(renderer, this.stock, this.paint(), most, 'items').set(m => { m.castShadow = true; m.layers.enable(MOVES); m.layers.enable(MIRROR) }), b = this.glass = new Herd(renderer, this.clearStock, this.pane(), phone ? 160 : 420, 'glass of items').set(m => { m.renderOrder = 4 }); group.add(a.group, b.group); const g = this.ghosts = new Herd(renderer, this.stock, this.ghost(), 24, 'what is not paid for yet').set(m => { m.renderOrder = 5 }); group.add(g.group); this.auras = new Auras(this); this.auras.build(); this.cards = new Cards(this); this.cards.build(); this.pets.build(); this.sort()
  }
  // every thing finds its shapes in the herds
  sort() {
    const { solid: a, glass: b, ghosts: g } = this; this.ghostOf = Object.fromEntries(Object.keys(this.book).filter(n => n.startsWith('upgrade-')).map(n => [n, g.part(`${n} 1`)]))
    for (const [name, e] of Object.entries(this.book)) if (e.at) this.lists[name] = this.levels.map((_, l) => [a.part(`${name} ${l}`), e.clear ? b.part(`${name} ${l}`) : null]); for (const [name, e] of Object.entries(this.book)) if (e.bare) this.lists[name + '/bare'] = this.levels.map((_, l) => [a.part(`${name}/bare ${l}`), null]); this.spots = b.part('spot 0'); this.begin()
    const last = this.levels.length - 1; lighten(a, Object.values(this.lists).map(l => l[last][0])); lighten(b); lighten(g); lighten(this.auras.herd, this.auras.herd.parts); lighten(this.cards.herd); lighten(this.pets.herd, Object.values(this.pets.parts).map(l => l[last]))
  }
  begin() { this.solid.begin(); this.glass.begin(); this.ghosts.begin(); this.used = 0; this.playing.clear() }
  // where a corner is now: some parts turn, shift and grow; what one wears is as wide as its wearer; a cape swings, wings beat.
  // how (at2): the stretch of this one thing (0: as it is), or its swing
  // Something that is still being paid for stands only as high as the coins reach (how.w: -10 and less, that height in metres): what is
  // higher is pressed flat there; for the ghost of it (above) it is what is lower. What comes out, besides the place and the normal: rest
  // (where the corner is on the thing itself; how far it is from the cut), lamp (light of a lamp, of glass; which part; the rim of light)
  moved(above = false) {
    const n4 = attribute('normal', 'vec4'), own = floor(n4.w.mul(127).add(0.5)), row = int(select(own.lessThan(BAND), own, float(0))).mul(ROWS), e = k => this.table.element(row.add(k)), M = [e(0), e(1), e(2)], p0 = positionGeometry, n0 = n4.xyz, how = attribute('at2', 'vec4'), p1 = vec4(p0, 1), time = this.now ??= uniformArray([new T.Vector4()], 'vec4'), t = time.element(0).x, long = how.xyz.add(1)
    const all = vec3(dot(M[0], p1), dot(M[1], p1), dot(M[2], p1)).mul(long), n1 = vec3(dot(M[0].xyz, n0), dot(M[1].xyz, n0), dot(M[2].xyz, n0)).div(long.max(0.2)), cut = select(how.w.lessThan(-5), how.w.negate().sub(10), float(above ? -99 : 99)), keep = v => above ? max(v, cut) : min(v, cut), p = vec3(all.x, keep(all.y), all.z), n = above ? n1 : select(all.y.greaterThan(cut), vec3(0, 1, 0), n1), under = above ? p.y.sub(cut) : cut.sub(p.y)
    // headphones: the band grows with the head, the cups keep their thickness
    const side = sign(p0.x), hx = abs(p0.x), top = step(-0.19, p0.y), band = vec3(side.mul(min(hx, 0.25).mul(long.x).add(max(hx.sub(0.25), 0))), max(p0.y, -0.19).mul(long.y).add(min(p0.y.add(0.19), 0)), p0.z.mul(mix(float(1), long.z, top))), bandN = vec3(n0.x.div(mix(float(1), long.x, step(hx, 0.25))), n0.y.div(mix(float(1), long.y, top)), n0.z)
    // cloth lies around the back of its wearer (fits, two rows for each: how wide at the shoulders and at the hem, how long, how round; how much is flat, how deep the collar is) …
    const kind = floor(how.z.div(4)), fit = this.fits.element(int(kind).mul(2)), more = this.fits.element(int(kind).mul(2).add(1)), low = p0.y.negate().div(0.87).clamp(), in1 = min(hx, 0.165), x1 = in1.mul(mix(fit.x, fit.y, low)).add(hx.sub(in1).mul(mix(min(fit.x, 1.15), fit.y, smoothstep(0, 0.15, p0.y.negate())))), y1 = p0.y.mul(fit.z), e1 = max(x1.sub(more.x.mul(low.mul(0.3).add(1))), 0), a = min(e1.mul(fit.w).mul(low.mul(-0.5).add(1)), 1.5), a2 = a.mul(a), x2 = side.mul(x1.sub(e1.mul(a2).div(6))), z2 = p0.z.mul(mix(more.z.oneMinus(), more.y, smoothstep(0, 0.06, p0.y))).add(e1.mul(a).mul(0.5).mul(a2.div(-12).add(1))), ca = cos(a), sa = sin(a).mul(side), n2 = vec3(n0.x.mul(ca).sub(n0.z.mul(sa)), n0.y, n0.x.mul(sa).add(n0.z.mul(ca)))
    // … hangs from the shoulders and bends the more the lower one looks: x how far back, y how far to the side, z how much it flutters
    const s = float(0.1).sub(y1).max(0), u = s.div(fit.z.mul(0.97)), f = how.x.mul(u), f2 = f.mul(f), c = cos(f), d = sin(f), wave = sin(p0.x.mul(8).add(s.mul(7)).sub(t.mul(6.5))).mul(how.z.sub(kind.mul(4))).mul(u).mul(0.055), z0 = z2.sub(wave), cloth = vec3(x2.add(how.y.mul(u).mul(s)), y1.min(0.1).add(s).sub(s.mul(f2.div(-6).add(1))).sub(z0.mul(d)).add(y1.sub(0.1).max(0)), z0.mul(c).sub(s.mul(f).mul(float(0.5).sub(f2.div(24))))), clothN = vec3(n2.x, n2.y.mul(c).sub(n2.z.mul(d)), n2.y.mul(d).add(n2.z.mul(c)))
    // wings turn about their roots, the tips a little later: x now, y a moment ago, z how high they are lifted
    const out = hx.sub(0.05).max(0), w = mix(how.x, how.y, smoothstep(0, 0.9, out)), cw = cos(w), sw = sin(w), z1 = p0.z.add(0.12), lift = how.z.mul(out).mul(out.add(0.3)), wing = vec3(side.mul(hx.min(0.05).add(out.mul(cw)).add(z1.mul(sw))), p0.y.add(lift), z1.mul(cw).sub(out.mul(sw)).sub(0.12)), nx = n0.x.mul(side), wingN = vec3(side.mul(nx.mul(cw).add(n0.z.mul(sw))), n0.y, n0.z.mul(cw).sub(nx.mul(sw)))
    // the spot under a thing: as wide (x) and deep (y) as the thing is
    const is = k => own.equal(k), flat = vec3(p0.x.mul(how.x), 0, p0.z.mul(how.y)), of = (a, b, c, d, e) => select(is(BAND), a, select(is(CLOTH), b, select(is(WING), c, select(is(SPOT), d, e)))); return { p: of(band, cloth, wing, flat, p), n: of(bandN, clothN, wingN, n, n), how, rest: varying(vec4(p0.x, keep(p0.y), p0.z, under)), lamp: varying(vec4(e(4).xy, own, how.w.max(0))), hue: varying(e(3)) }
  }
  place(m, q = this.moved()) { const { tower } = this.stage, W = tower.set(q.p, q.n), v = tower.common(m, null, 'thing', { ...W, i1: vec4(1) }); return { q, v } }
  // which of the pictures of cloth and wood a kind of paint is (the house has its own: house/items.js)
  layer(kind) { return kind.sub(1).toInt() }
  // paint, cloth, wood, gold, leaves, lamps
  paint(moved) {
    const { tower, light } = this.stage, m = new T.NodeMaterial(); m.shadowSide = T.DoubleSide; const { q, v } = this.place(m, moved), tint = varying(attribute('tint', 'vec4')), surf = varying(attribute('surf', 'vec4')), E = v.E(0), L = q.rest.xyz, n0 = abs(attribute('normal', 'vec4').xyz), axis = varying(select(n0.y.greaterThan(max(n0.x, n0.z)), float(1), select(n0.x.greaterThan(n0.z), float(0), float(2)))).setInterpolation('flat'), pick = (l, k) => l.reduce((a, x, i) => mix(a, float(x), step(i + 0.5, k)), float(l[0]))
    m.fragmentNode = Fn(() => {
      const P = positionWorld, Q = v.Q, V = v.V(), kind = floor(surf.x.mul(31).add(0.5)).toVar(), N0 = normalize(v.N), N = N0.toVar(), glows = step(14.5, kind).mul(step(kind, 15.5)), leaf = step(12.5, kind).mul(step(kind, 13.5)), gem = step(13.5, kind).mul(step(kind, 14.5)), own = mix(tint.rgb.mul(tint.rgb), q.hue.rgb, q.hue.w), rough = tint.a.toVar(), paint = own.toVar(), ao = surf.w.mul(0.9).add(0.1)
      // cloth, wood and leather: the pictures of the rooms, laid on from the side a triangle looks to
      const at = select(axis.lessThan(0.5), L.zy, select(axis.lessThan(1.5), L.zx, L.yx)).div(pick(TILE, kind)), ux = dFdx(at), uy = dFdy(at), px = dFdx(Q), py = dFdy(Q)
      const woven = kind.greaterThan(0.5).and(kind.lessThan(LAYERS + 0.5)); If(this.grain ? woven.and(this.grain.greaterThan(0.5)) : woven, () => { const layer = this.layer(kind), a = texture(tower.skin.pattern, at).depth(layer).grad(ux, uy), b = texture(tower.skin.relief, at).depth(layer).grad(ux, uy), deep = pick(SOFTER, kind), p1 = cross(py, N0), p2 = cross(N0, px), X = p1.mul(ux.x).add(p2.mul(uy.x)), Y = p1.mul(ux.y).add(p2.mul(uy.y)), inv = inverseSqrt(max(dot(X, X), dot(Y, Y)).max(1e-14)), d = b.rg.mul(2).sub(1).mul(deep); N.assign(normalize(N0.add(X.mul(inv).mul(d.x)).add(Y.mul(inv).mul(d.y)))); paint.assign(own.mul(a.rgb.mul(a.rgb).mul(4)).min(0.95)); rough.assign(tint.a.mul(a.a.mul(0.75).add(0.35)).clamp(0.05, 1)) })
      const lit = step(15.5, kind).mul(step(kind, 16.5)), flash = float(0).toVar()
      If(kind.greaterThan(16.5), () => { const n = normalize(L), rows = float(17), up = acos(n.y.clamp(-1, 1)).div(PI).mul(rows), row = floor(up).min(16), a = row.add(0.5).mul(PI).div(rows), many = floor(sin(a).mul(rows).mul(2).add(0.5)).max(4), round = atan(n.z, n.x).div(PI * 2).add(0.5).mul(many), col = floor(round), b = col.add(0.5).div(many).sub(0.5).mul(PI * 2), h = fract(sin(row.mul(12.9898).add(col.mul(78.233))).mul(43758.5453)), g = fract(h.mul(57.31)), t = vec3(sin(a).mul(cos(b)), cos(a), sin(a).mul(sin(b))).add(vec3(h, g, fract(g.mul(91.7))).sub(0.5).mul(0.2)), w = this.now.element(0).y, cw = cos(w), sw = sin(w), edge = min(min(fract(up), fract(up).oneMinus()), min(fract(round), fract(round).oneMinus())); N.assign(normalize(vec3(t.x.mul(cw).add(t.z.mul(sw)), t.y, t.z.mul(cw).sub(t.x.mul(sw))))); const gap = smoothstep(0.03, 0.09, edge); paint.assign(own.mul(gap.mul(0.92).add(0.08)).mul(h.mul(0.3).add(0.8))); const R = bounce(V.negate(), N); flash.assign(pow(max(max(dot(R, normalize(vec3(0.6, 0.35, 0.5))), dot(R, normalize(vec3(-0.7, 0.3, 0.2)))), max(dot(R, normalize(vec3(0.1, 0.4, -0.8))), dot(R, normalize(vec3(-0.2, -0.5, 0.7))))).max(0), 90).mul(gap).mul(6)) })
      const soft = smoothstep(5.5, 6, kind).mul(step(kind, 7.5)).max(step(11.5, kind).mul(step(kind, 12.5))), nv = dot(N, V).clamp(), near = light.blobShade(P, N0), see = (R, r) => tower.sees(Q, R, r, v.w, v.tone, v.hallTone), sun = tower.sunSeen(Q, v.w, N0, true)
      // a leaf lets the evening through, a stone catches light inside
      const through = light.sun.mul(sun).mul(dot(N, light.to).negate().clamp().mul(0.5)).add(E.mul(0.22)).mul(paint).mul(leaf), deepIn = own.mul(E).mul(pow(nv, 3).mul(1.6).add(0.5)).mul(gem)
      const c = tower.shade({ N, V, albedo: paint.mul(0.96).add(0.008), rough, metal: surf.y.mul(glows.oneMinus()), held: float(1.5), coat: surf.z, coatRough: float(0.12), light: E.add(light.front.mul(nv.mul(0.5).add(0.5))).add(light.front.mul(this.stage.city?.space ?? float(0)).mul(nv.mul(1.6))).mul(ao).mul(near), sun: sun.mul(near.mul(0.62).add(0.38)).mul(smoothstep(0.08, 0.5, surf.w)), sheen: mix(paint, vec3(1), 0.25).mul(soft).mul(this.sheen ?? 0.9), shine: smoothstep(0.02, 0.45, surf.w).mul(0.85).add(0.15), see })
      const wt = this.now.element(0).x, wave = k => sin(L.x.mul(k).add(wt.mul(0.9))).add(sin(L.x.mul(-0.7 * k).add(L.y.mul(k * 0.8)).add(L.z.mul(k)).sub(wt.mul(1.3)))).add(sin(L.y.mul(k * 1.1).add(L.x.mul(k * 0.5)).add(wt.mul(0.7)))), net = pow(abs(wave(17)).mul(-0.62).add(1).max(0), 3), inside = own.mul(vec3(0.62, 0.95, 1.1)).mul(net.mul(1.5).add(0.75)).mul(light.lamps).mul(lit).mul(0.85)
      const lamp = own.mul(surf.y.mul((this.strong ?? 8) * LAMP)).mul(q.lamp.x).mul(light.lamps).mul(nv.mul(0.45).add(0.6)), edge = smoothstep(0, 0.045, q.rest.w).oneMinus(); return tower.finish(mix(mix(c.add(through).add(deepIn).add(inside).add(vec3(1, 0.95, 0.9).mul(flash).mul(light.lamps)), lamp, glows).add(vec3(1, 0.86, 0.62).mul(pow(nv.oneMinus(), 2.2)).mul(q.lamp.w)), vec3(...this.seam ?? [0.45, 1.5, 1.9]).mul(light.lamps), edge), P)
    })(); return m
  }
  // glass, water, wax light in a lamp; and the dark spot under things
  pane() {
    const { tower, light } = this.stage, m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -1.5, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); const { q, v } = this.place(m), tint = varying(attribute('tint', 'vec4')), surf = varying(attribute('surf', 'vec4')), E = v.E(0), L = q.rest.xz, wide = varying(q.how.xy)
    m.fragmentNode = Fn(() => {
      const V = v.V(), N = normalize(v.N).mul(faceDirection), nv = dot(N, V).clamp(), f = pow(nv.oneMinus(), 5).mul(0.9).add(0.05), R = bounce(V.negate(), N), lit = step(14.5, floor(surf.x.mul(31).add(0.5))), own = tint.rgb.mul(tint.rgb), hi = max(own.r, max(own.g, own.b)), a = tint.a.mul(smoothstep(0.05, 0.6, hi.sub(min(own.r, min(own.g, own.b))).div(hi.max(0.01))).max(lit).mul(0.65).add(0.35)).mul(q.lamp.y).mul(pow(nv.oneMinus(), 2).mul(0.6).add(0.8)).min(1), body = own.mul(E.add(light.front)).mul(a).add(own.mul(surf.y.mul(8 * LAMP)).mul(q.lamp.x).mul(lit).mul(a)), c = body.add(tower.sees(v.Q, R, float(0.05), v.w, v.tone, v.hallTone).mul(f)), P = positionWorld, glass = vec4(squash((tower.city?.air(c, P, length(P.sub(cameraPosition))) ?? c).mul(light.exposure)), a.add(f.mul(0.6)).min(1)).mul(step(1e-4, q.rest.w))
      // darkest under the thing, gone a hand's width beside it
      const e = abs(L).mul(wide), r = wide.sub(e), rim = smoothstep(0, min(wide.x, wide.y).mul(0.75), min(r.x, r.y)), round = smoothstep(0.35, 1, dot(L, L)).oneMinus(), spot = vec4(0, 0, 0, rim.mul(rim).mul(mix(round, float(1), 0.35)).mul(q.lamp.w)); return mix(glass, spot, step(SPOT - 0.5, q.lamp.z))
    })(); return m
  }
  // what is not paid for yet: a ghost of light that stands on what is there already
  ghost() {
    const { light } = this.stage, m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); const { q, v } = this.place(m, this.moved(true)), t = this.now.element(0).x
    m.fragmentNode = Fn(() => {
      const rim = pow(abs(dot(normalize(v.N), v.V())).oneMinus().clamp(1e-4, 1), 2.2), y = q.rest.y, rows = y.mul(24).sub(t.mul(0.4)), line = mix(float(0.4), smoothstep(0.24, 0.5, abs(fract(rows).sub(0.5))), smoothstep(0.3, 0.8, fwidth(rows)).oneMinus()), up = fract(t.mul(0.13)).mul(3.6).sub(y), sweep = exp(up.mul(up).mul(-40)), a = rim.mul(0.5).add(line.mul(0.1)).add(sweep.mul(0.3)).add(0.07).mul(step(1e-4, q.rest.w))
      return vec4(squash(mix(vec3(0.12, 0.62, 1), vec3(0.7, 1.15, 1.25), rim.add(sweep).min(1)).mul(light.lamps).mul(2.4).mul(light.exposure)).mul(a), a.mul(0.55).min(0.9))
    })(); return m
  }
  // ---- in every frame
  record() { return this.pool[this.used++] ??= new Float32Array(16) }
  // which room a place belongs to: [its angle, half its width, the height of its floor, the number of its light]
  within(at, place) {
    const o = this.room_ ??= [0, 0, 0, 0], { tower } = this.stage; if (place?.data) { o[0] = place.A; o[1] = place.data[8]; o[2] = place.y; o[3] = place.data[11]; return o } if (place && place.zone !== undefined) { o[0] = place.A; o[1] = place.half; o[2] = place.floor * FH; o[3] = place.zone; return o }
    const f = small(tower.floors, big(0, down((at.y + 0.35) / FH))), r = hypot(at.x, at.z), a = atan2(-at.z, -at.x); if (r >= WALK) { const turn = x => Math.abs(x - Math.round(x / (PI * 2)) * PI * 2), p = tower.byFloor[f].find(p => p.room && turn(a - p.A) <= p.data[8]); if (p) return this.within(at, p) } o[0] = a; o[1] = PI; o[2] = f * FH; o[3] = tower.hall; return o
  }
  // at: Vector3 in the standing tower (inTower in things.js). spin: a Quaternion, or a number (as turn): about the upright axis, 0 looks to +z. place: the
  // room it is in (a place of the tower, or a person); without it the page looks for it. swing: [x, y, z] of a cape or of wings.
  // who: the person in an aura (without one it stands around a small figure). hang: a card hangs on a wall, `at` is its middle. stretch: [x, y, z] times as long along its own axes. glow: 0 to 1, a rim of light for what one stands in front of. built: 0 to 1, for what the office buys together: how much of it is there, the rest is a ghost of light. spot: false when it hangs or is worn, else a dark spot lies under it
  add(id, { at, spin = null, turn = 0, size = 1, place = null, stretch = null, swing = null, glow = 0, built = 1, spot = true, level = -1, who = null, hang = false }, camera = this.stage.camera) {
    const name = this.find(id) ?? 'present', e = this.book[name]; if (!e.at) { if (e.fx) return this.auras.add(name, { at, size, place, who, turn: spin?.isQuaternion ? 0 : spin ?? turn }, camera); if (e.pet) return this.pets.show(e.pet, { at, spin, turn, size, place, glow }, camera); if (e.card) return this.cards.add(name, { at, spin, turn, size, place, glow, hang }, camera); return this.add('present', { at, spin, turn, size, place, glow, spot }, camera) }
    if (e.alone && !e.here) return this.need(name)
    const { tower } = this.stage, o = this.size(name), c = camera.position, w = this.within(at, place), floorAt = Math.round(w[2] / FH), mid = (o.lo[1] + o.hi[1]) / 2 * size, r = o.r * size; if (tower.looks && !tower.looks[floorAt] && !place?.you) return; V.set(at.x, at.y + mid, at.z); if (tower.bent.value > 1e-4) { const b = tower.bendNow(atan2(-at.z, -at.x), hypot(at.x, at.z), V.y, w[0]); V.set(b[0], b[1], b[2]) } else if (tower.apart.value) tower.driftNow(floorAt, V); const d = V.distanceTo(c); if (r / d < 0.0016) return; BALL.center.copy(V); BALL.radius = r * 1.15 + mid * 0.2; if (tower.frustum && !tower.frustum.intersectsSphere(BALL)) return
    const wide = o.r > 1 ? 1.9 : 1, l = level >= 0 ? level : this.fine(d, wide), list = this.lists[name][big(0, small(this.levels.length - 1, l - this.levels[0]))], q = spin?.isQuaternion ? spin : Q.setFromAxisAngle(Y, spin ?? turn), R = this.record(); this.drawn++
    R[0] = at.x; R[1] = at.y; R[2] = at.z; R[3] = size; R[4] = q.x; R[5] = q.y; R[6] = q.z; R[7] = q.w; if (swing) { R[8] = swing[0]; R[9] = swing[1]; R[10] = swing[2] } else if (stretch) { R[8] = stretch[0] - 1; R[9] = stretch[1] - 1; R[10] = stretch[2] - 1 } else R[8] = R[9] = R[10] = 0; R[11] = built < 1 ? this.upTo(name, built) : glow; R[12] = w[0]; R[13] = w[1]; R[14] = w[2]; R[15] = w[3]; list[0]?.add(R, this.used); list[1]?.add(R, this.used); if (built < 1) this.ghostOf[name]?.add(R, this.used); if (e.parts && d < 26) this.playing.add(e)
    const dark = this.dark ?? 18; if (spot && e.stands && d < (phone ? dark / 2 : dark)) this.spot(at, o.w * size, o.d * size, { q, dx: (o.lo[0] + o.hi[0]) / 2 * size, dz: (o.lo[2] + o.hi[2]) / 2 * size, w, deep: small(1, (dark - d) / 5) * 0.62 })
  }
  // how fine the shape of something so far away is. wide: more for what is more than a metre across
  fine(d, wide) { return d < 4.2 * wide && !this.stage.tower.quick && !phone ? 0 : d < (phone ? 9 : 13) * wide ? 1 : 2 }
  // the number that says how much of a thing is there already (built: 0 to 1)
  upTo(name, built) { const { lo, h } = this.size(name); return -10 - lo[1] - big(0.004, h * built) }
  // a thing that stays where it is: all about it is worked out once (the same words as for add; bare: a desk without its own screen).
  // put(thing, level 0 to 2, with its dark spot?) draws it in this frame, whoever calls it looks whether it can be seen
  fixed(id, o) {
    const name = this.find(id) ?? 'present', e = this.book[name], { at, spin = null, turn = 0, size = 1, place = null, stretch = null, bare = false } = o, box = this.size(name), made = { name, e, r: box.r * size, o: { ...o, at, turn } }; if (!e.at) return e.card ? made : e.fx || e.pet ? null : this.fixed('present', o)
    const w = this.within(at, place), q = spin?.isQuaternion ? spin : new T.Quaternion().setFromAxisAngle(Y, spin ?? turn); made.R = Float32Array.from([at.x, at.y, at.z, size, q.x, q.y, q.z, q.w, ...(stretch ?? [1, 1, 1]).map(v => v - 1), 0, ...w]); made.lists = this.lists[bare && e.bare ? name + '/bare' : name]; made.id = this.count_ = (this.count_ ?? 0) + 1
    if (e.stands) { const l = box.lo, h = box.hi, [kx, , kz] = stretch ?? [1, 1, 1], S = new Float32Array(16), rim = small(0.09, 0.03 + 0.1 * small(box.w, box.d) * size); V.set((l[0] + h[0]) / 2 * size * kx, 0, (l[2] + h[2]) / 2 * size * kz).applyQuaternion(q); S.set([at.x + V.x, at.y + 0.003, at.z + V.z, 1, q.x, q.y, q.z, q.w, box.w * size * kx / 2 + rim, box.d * size * kz / 2 + rim, 0, 0.6, ...w]); made.S = S } return made
  }
  put(t, level, spot, camera) { if (!t.R) return this.cards.add(t.name, t.o, camera); if (t.e.alone && !t.e.here) return this.need(t.name); const l = t.lists[big(0, small(this.levels.length - 1, level - this.levels[0]))]; l[0]?.add(t.R, t.id); l[1]?.add(t.R, t.id); if (t.R[11] < -5) this.ghostOf[t.name]?.add(t.R, t.id); if (spot && t.S) this.spots.add(t.S, t.id); if (t.e.parts && level < 2) this.playing.add(t.e); this.drawn++ }
  // the soft dark where something w x d metres big stands
  spot(at, w, d, { q = Q.identity(), dx = 0, dz = 0, w: room = this.within(at), deep = 0.6 } = {}) { const R = this.record(), rim = small(0.09, 0.03 + 0.1 * small(w, d)); V.set(dx, 0, dz).applyQuaternion(q); R[0] = at.x + V.x; R[1] = at.y + 0.003; R[2] = at.z + V.z; R[3] = 1; R[4] = q.x; R[5] = q.y; R[6] = q.z; R[7] = q.w; R[8] = w / 2 + rim; R[9] = d / 2 + rim; R[10] = 0; R[11] = deep; R[12] = room[0]; R[13] = room[1]; R[14] = room[2]; R[15] = room[3]; this.spots.add(R, this.used) }
  draw(dt, camera = this.stage.camera) { for (const s of [this.stock, this.clearStock]) if (s?.coming.length) s.step(120_000); this.pets.update(dt, camera); this.time += dt; if (this.now) this.now.array[0].set(this.time % 1000, this.time * 0.6 % (PI * 2), 0, 0); for (const e of this.playing) for (const p of e.parts) this.play(p); this.auras.draw(dt); this.cards.draw(); this.solid.end(true); this.glass.end(true); this.ghosts.end(true); this.said = this.drawn; this.drawn = 0; this.begin() }
  // one moving part: its place in the table of rows (three of a matrix, its colour, its light)
  play(p) {
    const t = this.time, A = this.table.array, o = p.code * ROWS, M = this.m ??= new T.Matrix4(), e = this.e ??= new T.Euler(), at = this.a ??= new T.Vector3(), k = this.k ??= new T.Vector3(), q = this.q ??= new T.Quaternion(); e.set(0, 0, 0); at.set(...p.at); k.set(1, 1, 1); let glow = 1, clear = 1, bright = 1, hue = null
    for (const m of p.moves) { const a = m[4] * t + m[5], v = WAVES[m[1]](m, a, t), [prop, axis] = m[0].split('.'); if (prop === 'rotation') e[axis] = v % (PI * 2); else if (prop === 'position') at[axis] = v; else if (prop === 'scale') { if (axis) k[axis] = big(0.001, v); else k.setScalar(big(0.001, v)) } else if (prop === 'glow') glow = small(8, big(0, v)); else if (prop === 'alpha') clear = small(1, big(0, v)); else if (prop === 'brightness') bright = small(8, big(0, v)); else hue = v }
    M.compose(at, q.setFromEuler(e), k); const E = M.elements; for (let r = 0; r < 3; r++) A[o + r].set(E[r], E[4 + r], E[8 + r], E[12 + r] - E[r] * p.at[0] - E[4 + r] * p.at[1] - E[8 + r] * p.at[2]); A[o + 4].set(glow, clear, bright, 0)
    if (hue !== null) { const c = this.c ??= new T.Color(), was = p.was ??= (() => { const o = {}; c.setRGB(...p.rgb.map(v => v * v)).getHSL(o, T.SRGBColorSpace); return o })(); c.setHSL(hue - down(hue), was.s, was.l, T.SRGBColorSpace); A[o + 3].set(c.r, c.g, c.b, 1) }
  }
}
export { CLOTH, KIND, ROWS, SPOT, WING, exp }
