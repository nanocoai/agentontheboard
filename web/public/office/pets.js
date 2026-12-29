// SPDX-License-Identifier: Apache-2.0
// The pets one can buy: a corgi, a hamster, a turtle, a robot dog and a small dragon. Each lives with the one it belongs to: it
// sleeps in its basket beside the desk, wakes up when you come near, sits, plays, meets the pet of a neighbour, and comes along
// wherever its owner goes, each in its own way: the dogs run, the hamster rolls in a ball, the turtle has a board, the dragon flies.
//   items.pets.update(dt, camera)                                   once in every frame (items.draw does it): whoever has person.pet_
//   items.pets.show(name, { at, turn | spin, size, place, glow }, camera)      one for sale, in every frame it should be seen (items.add does it)
//   items.pets.sitting(name, at)                                   the one for sale at that place, or null: b.trick = { what: 'jump', t: 0, long: 0.66 }, b.joy = 1
//   one that belongs to nobody, for a show: b = pets.make(name, key), b.act = 'show', b.fresh = false; in every frame b.at, b.turn, b.v (it runs), b.pose, b.sees, then
//   pets.where(b), pets.draw(b, dt, camera, size); pets.leave(b) when it is over, or pets.of.set(person, b) when it is theirs from now on
// They are one mesh. The places of their bones are rows of a small picture that is worked out here. A move is a few angles that
// always glide to where they should be: so every move flows into the next one, and a head looks at you whatever the legs do.
import * as T from 'three/webgpu'
import * as L from 'three/tsl'
import { MOVES } from '../engine/light.js'
import { json, pack, phone } from '../engine/load.js'
import { Herd, Stock } from './herd.js'
import { KIND } from './items.js'
import { hex } from './kit.js'
import { FH, SLIDE, VOID, WALK, bridgeAngle, gateAngle, postAt } from './plan.js'
import { MIRROR } from './many.js'
import { Ways } from './way.js'
const { sin, cos, atan2, hypot, abs, max, min, PI, floor, exp, sqrt, sign, round } = Math, TAU = PI * 2, wrap = a => a - floor(a / TAU + 0.5) * TAU, clamp = (x, a, b) => max(a, min(b, x)), mix = (a, b, t) => a + (b - a) * t, smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }
const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h ^ h >>> 13) >>> 0) / 4294967296 }
// the picture of the bones: three points for each of eight, one row for each animal. In the place of the first one (nothing hangs on
// it) is what else a corner may ask for: how far the eyes are shut, the wings, the ears, the light; and where eyes, ears and wings are
const WIDE = 24, ROWS = phone ? 40 : 120, FAR = phone ? 17 : 36, BOARD = 31
// what a move is made of: how high the body is, its angles, head, tail, four legs (more than 0: nose down, leg to the back), eyes, wings, ears, how
// far a turtle is in its shell, how much higher and wider apart the legs are than when it stands, how much it is pressed together
const Y = 0, PITCH = 1, ROLL = 2, HP = 3, HY = 4, HR = 5, TP = 6, TY = 7, FL = 8, FR = 9, BL = 10, BR = 11, LID = 12, WING = 13, EAR = 14, TUCK = 15, UP = 16, SPLAY = 17, SQ = 18, MANY = 19
// [height, body, head, tail, front legs, hind legs, legs higher, legs apart]
const LIKE = {
  corgi: { stand: [0.1496, 0, 0, 0.35, 0, 0], sit: [0.121, -0.234, 0.141, -0.3, 0.234, -0.979], lie: [0.076, 0.02, 0.05, 0.05, -1.47, 1.5, 0.02, 0.12], nod: 0.42, bow: [0.123, 0.2, -0.5, 0.9, -1.6, -0.2], leg: 0.088, gait: 0.17, basket: 0.33, wag: 1, way: 'run', hue: '#3c78d8', soft: '#f4ead8' },
  'robo-pup': { stand: [0.272, 0, 0, 0.35, 0, 0], sit: [0.199, -0.572, 0.344, -0.3, 0.572, -0.64], lie: [0.1, 0, 0.1, 0.2, -1.5, -1.35, 0.012, 0.1], nod: 0.62, bow: [0.175, 0.66, -0.95, 0.7, -2, -0.66], leg: 0.204, gait: 0.36, basket: 0.36, wag: 1.2, way: 'run', hue: '#f07a35', soft: '#e9edf2' },
  hamster: { stand: [0.0962, 0, 0, 0, 0, 0], sit: [0.086, -0.31, 0.185, -0.1, 0.31, -0.9], lie: [0.093, 0.06, 0.1, 0, -0.5, -0.9, 0.01, 0], nod: 0.3, bow: [0.128, -0.95, 0.85, 0, 0.5, 0.95], leg: 0.039, gait: 0.12, basket: 0.2, wag: 0.4, way: 'ball', hue: '#f0b429', soft: '#fff3dc' },
  turtle: { stand: [0.108, 0, 0, 0, 0, 0], sit: [0.092, -0.2, 0.12, 0, 0.2, -0.6], lie: [0.063, 0, 0.12, 0, -0.9, 0.9, 0.01, 0.5], nod: 0.1, bow: [0.1, 0.12, -0.7, 0.3, -0.5, 0], leg: 0.065, gait: 0.12, basket: 0.25, wag: 0.5, way: 'board', hue: '#3fae7a', soft: '#eaf5d8' },
  dragon: { stand: [0.1824, 0, 0, 0.1, 0, 0], sit: [0.136, -0.492, 0.295, -0.3, 0.492, -0.72], lie: [0.124, 0.02, 0.2, -0.12, -1.35, -1.15, 0.012, 0.2], nod: 0.55, bow: [0.14, 0.42, -0.7, 0.6, -1.8, -0.42], leg: 0.115, gait: 0.2, basket: 0.35, wag: 0.8, way: 'fly', hue: '#7a4fe0', soft: '#ffe2a6' }
}
const V = new T.Vector3(), P = new T.Vector3(), O = new T.Vector3(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), E = new T.Euler(), UPWARD = new T.Vector3(0, 1, 0), BALL = new T.Sphere(), GAZE = new T.Vector3()
// three turns as nine numbers: about the upright axis, then nose down, then to the side
const turned = (m, x, y, z) => { const a = cos(x), b = sin(x), c = cos(y), d = sin(y), e = cos(z), f = sin(z); m[0] = c * e + d * f * b; m[1] = d * e * b - c * f; m[2] = a * d; m[3] = a * f; m[4] = a * e; m[5] = -b; m[6] = c * f * b - d * e; m[7] = d * f + c * e * b; m[8] = a * c; return m }
const times = (o, a, b) => { for (let r = 0; r < 9; r += 3) for (let c = 0; c < 3; c++) o[r + c] = a[r] * b[c] + a[r + 1] * b[3 + c] + a[r + 2] * b[6 + c]; return o }
// the last metres somebody walked: whoever comes after them walks there too, so nobody has to look for walls
class Trail {
  constructor() { this.a = new Float32Array(480); this.n = 0; this.long = 0; this.tip = new T.Vector3() }
  start(p) { this.n = 1; this.long = 0; this.tip.copy(p); this.a[0] = p.x; this.a[1] = p.y; this.a[2] = p.z; this.a[3] = 0 }
  step(p) { const { a } = this, i = (this.n - 1) % 120 * 4, l = hypot(p.x - a[i], p.y - a[i + 1], p.z - a[i + 2]); this.tip.copy(p); this.long = a[i + 3] + l; if (l < 0.1) return; const j = this.n++ % 120 * 4; a[j] = p.x; a[j + 1] = p.y; a[j + 2] = p.z; a[j + 3] = this.long }
  at(s, out) { const { a } = this; let j = this.n - 1; const lo = max(0, this.n - 120); while (j > lo && a[j % 120 * 4 + 3] > s) j--; const i = j % 120 * 4, last = j === this.n - 1, k = (j + 1) % 120 * 4, x = last ? this.tip.x : a[k], y = last ? this.tip.y : a[k + 1], z = last ? this.tip.z : a[k + 2], e = last ? this.long : a[k + 3], t = e > a[i + 3] ? clamp((s - a[i + 3]) / (e - a[i + 3]), 0, 1) : 1; return out.set(mix(a[i], x, t), mix(a[i + 1], y, t), mix(a[i + 2], z, t)) }
}
export class Pets {
  constructor(items) { Object.assign(this, { items, stage: items.stage, of: new Map(), shelf: new Map(), frame: 0, puts: 0, rows: Array.from({ length: ROWS }, (_, i) => ROWS - 1 - i), time: 0, parts: {}, drawn: 0, far: FAR }) }
  async load() { const [book, file] = await Promise.all([json('items/pets.json'), pack('items/pets.bin')]); this.book = book.pets; this.shapes(file) }
  // the name of the animal of a thing one can buy ("robot-dog" → "robo-pup"), or null
  kind(id) { const e = this.items.about(id); return LIKE[e?.pet] ? e.pet : LIKE[id] ? id : null }
  shapes(file) {
    const levels = this.levels = phone ? [1, 2] : [0, 1, 2], stock = this.stock = new Stock(), at = {}, b = v => round(clamp(v, 0, 1) * 255), put = (name, pos, nrm, B, idx, ranges) => { const u = new T.InterleavedBuffer(B, 8); stock.add(name, { a: { position: new T.BufferAttribute(pos, 3), normal: new T.BufferAttribute(nrm, 4, true), tint: new T.InterleavedBufferAttribute(u, 4, 0, true), surf: new T.InterleavedBufferAttribute(u, 4, 4, true) }, index: new T.BufferAttribute(idx, 1) }); at[name] = ranges }
    for (const [name, e] of Object.entries(this.book)) {
      const raw = file.corners(e.at, Uint8Array), n = raw.length / 12, U = new Uint16Array(raw.buffer), I = new Int8Array(raw.buffer), pos = new Float32Array(n * 3), nrm = new Int8Array(n * 4), B = new Uint8Array(n * 8), lists = levels.map(l => file.order(e.solid[l]))
      for (let i = 0; i < n; i++) { const p = e.paints[raw[i * 12 + 6]]; for (let a = 0; a < 3; a++) { pos[i * 3 + a] = e.lo[a] + U[i * 6 + a] * e.step; nrm[i * 4 + a] = I[i * 12 + 8 + a]; B[i * 8 + a] = b(p[a]) } nrm[i * 4 + 3] = I[i * 12 + 11]; B[i * 8 + 3] = b(p[3]); B[i * 8 + 4] = b((KIND[p[7]] ?? 0) / 31); B[i * 8 + 5] = b(p[7] === 'glow' ? p[6] / 8 : p[4]); B[i * 8 + 6] = b(p[5]); B[i * 8 + 7] = raw[i * 12 + 7] + 3 }
      const idx = new Uint32Array(lists.reduce((s, l) => s + l.length, 0)); let f = 0; const ranges = lists.map(l => { const r = [f, l.length]; idx.set(l, f); f += l.length; return r }); put(name, pos, nrm, B, idx, ranges)
    }
    { const { pos, nrm, idx, paint } = board(); const n = pos.length / 3, N = new Int8Array(n * 4), B = new Uint8Array(n * 8); for (let i = 0; i < n; i++) { for (let a = 0; a < 3; a++) N[i * 4 + a] = nrm[i * 3 + a] * 127; N[i * 4 + 3] = BOARD; B.set(paint[i], i * 8) } put('board', new Float32Array(pos), N, B, new Uint32Array(idx), levels.map(() => [0, idx.length])) }
    stock.seal(); for (const [name, ranges] of Object.entries(at)) { const q = stock.at.get(name); ranges.forEach(([from, count], l) => stock.at.set(`${name} ${l}`, { from: q.from + from, count, base: q.base })) }
  }
  build() {
    this.data = new Float32Array(WIDE * ROWS * 4); const t = this.tex = new T.DataTexture(this.data, WIDE, ROWS, T.RGBAFormat, T.FloatType); t.needsUpdate = true
    const { tower, picture: { renderer } } = this.stage, h = this.herd = new Herd(renderer, this.stock, this.items.paint(this.moved()), ROWS * 2, 'pets').set(m => { m.castShadow = true; m.layers.enable(MOVES); m.layers.enable(MIRROR) }); (this.items.group ?? tower.group).add(h.group); this.sort()
  }
  sort() { const { herd: h } = this; for (const name of [...Object.keys(this.book), 'board']) this.parts[name] = this.levels.map((_, l) => h.part(`${name} ${l}`)); h.begin() }
  // where a corner is now. Its number: which bone it hangs on, 8 to 23: between body and head, then eyes, the light in them, wings, ears
  moved() {
    const { abs: abs_, attribute, cos: cos_, dot, floor: floor_, int, ivec2, max: max_, mix: mix_, positionGeometry, select, sin: sin_, smoothstep, textureLoad, varying, vec3, vec4, float } = L, n4 = attribute('normal', 'vec4'), part = floor_(n4.w.mul(127).add(0.5)), how = attribute('at2', 'vec4'), row = int(how.x.add(0.5)), at = i => textureLoad(this.tex, ivec2(i, row), int(0)), is = k => part.equal(float(k)), more = at(int(0)), where = at(int(1))
    const neck = part.greaterThan(7.5).and(part.lessThan(23.5)), w = select(neck, part.sub(8).div(15), float(0)), wings = part.greaterThan(25.5).and(part.lessThan(27.5)), bone = select(part.lessThan(7.5), part, select(neck.or(wings), float(1), float(2))), M = j => [0, 1, 2].map(r => at(int(j.mul(3).add(r + 0.5)))), A = M(bone), B = M(float(2)), R = A.map((a, i) => mix_(a, B[i], w))
    const p0 = positionGeometry, n0 = n4.xyz, shut = more.x
    // an eye that shuts becomes a line, and the light in it goes
    const eye = vec3(p0.x, mix_(p0.y, where.x, shut.mul(0.86)), p0.z), glint = mix_(p0, vec3(p0.x, where.x, p0.z.sub(0.02)), smoothstep(0.1, 0.6, shut))
    // ears bend the more the higher one looks, wings turn about where they grow and point a little to the back
    const u = max_(p0.y.sub(where.y), 0), bend = more.z.mul(smoothstep(0, 0.09, u)), ear = vec3(p0.x, where.y.add(u.mul(cos_(bend))).min(p0.y.max(where.y)), p0.z.sub(u.mul(sin_(bend)))), side = select(p0.x.lessThan(0), float(-1), float(1)), out = abs_(p0.x).sub(where.z), up = p0.y.sub(where.w), f = more.y.mul(smoothstep(-0.01, 0.06, out)), cf = cos_(f), sf = sin_(f), back = max_(out, 0).mul(0.62), wing = vec3(side.mul(where.z.add(out.mul(cf)).sub(up.mul(sf))), where.w.add(out.mul(sf)).add(up.mul(cf)), p0.z.sub(back)), nx = n0.x.mul(side).add(n0.z.mul(0.62)), wingN = vec3(side.mul(nx.mul(cf).sub(n0.y.mul(sf))), nx.mul(sf).add(n0.y.mul(cf)), n0.z)
    const p1 = select(is(24), eye, select(is(25), glint, select(wings, wing, select(is(28), ear, p0)))), n1 = select(wings, wingN, n0), v = vec4(p1, 1), own = is(BOARD), p = select(own, p0, vec3(dot(R[0], v), dot(R[1], v), dot(R[2], v))), n = select(own, n0, vec3(dot(R[0].xyz, n1), dot(R[1].xyz, n1), dot(R[2].xyz, n1)))
    return { p, n, rest: varying(vec4(positionGeometry, 1)), lamp: varying(vec4(more.w, 1, 0, how.y)), hue: vec4(0) }
  }
  // ---- one animal
  make(name, key) { const seed = hash(key), k = LIKE[name]; const b = { name, key, k, e: this.book[name], seed, n: 0, at: new T.Vector3(), o: new T.Vector3(), turn: 0, v: 0, vo: 0, still: 9, late: 0, J: new Float32Array(MANY), R: new Float32Array(16), q: new T.Quaternion(), row: -1, t: seed * 97, step: seed * 6, run: 0, joy: 0, blink: 1 + seed * 4, ear: 0, earV: 0, gaze: [0, 0, 0], room: [0, 0, 0, 0], place: null, up: 0, hover: 0, toy: 0, spin: new T.Quaternion(), roll: 0, side: seed > 0.5 ? 1 : -1, trail: new Trail(), s: 0, plan: [], act: 'home', pose: 'stand', trick: null, home: null, tick: seed * 0.4, fresh: true, aside: 0, asideTo: 1, glow: 0 }; b.J.set(k.stand.slice(0, 4)); return b }
  dice(b) { const x = sin(b.seed * 917.3 + ++b.n * 78.233) * 43758.5453; return x - floor(x) }
  // ---- once in every frame
  update(dt, camera) {
    const { people } = this.stage; this.time += dt; this.camera = camera; if (people && this.herd) {
      const { all } = people; for (let i = 0; i < all.length; i++) { const p = all[i], b = this.of.get(p); if (!p.pet_) { if (b) this.drop(p, b); continue } if (b?.id === p.pet_) { this.live(p, b, dt, camera); continue } const name = this.kind(p.pet_); if (b) this.drop(p, b); if (!name) continue; const n = this.make(name, `${p.soul?.id ?? p.id ?? 'me'} ${name}`); n.id = p.pet_; this.of.set(p, n); this.live(p, n, dt, camera) }
      if ((this.sweep = (this.sweep ?? 3) - dt) < 0) { this.sweep = 3; const here = new Set(all); for (const [p, b] of this.of) if (!here.has(p)) this.drop(p, b); for (const [k, b] of this.shelf) if (this.time - b.last > 4) { this.leave(b); this.shelf.delete(k) } }
    }
    if (!this.herd) return; if (this.rows.length < ROWS) this.tex.needsUpdate = true; this.herd.end(true); this.herd.begin(); this.said = this.drawn; this.drawn = 0; this.frame++; this.puts = 0
  }
  leave(b) { if (b.row >= 0) { this.rows.push(b.row); b.row = -1 } }
  drop(p, b) { this.leave(b); this.of.delete(p) }
  get ways() { return this.stage.people.staff?.ways ?? (this.ways_ ??= new Ways(this.stage.tower)) }
  // ---- where things are
  // the feet of its owner, and how they move: 'walk', 'fly', 'lift', 'slide' or 'sit'
  whose(p) {
    const { game } = this.stage; if (p.you) { const { me } = game, m = me.mode; O.copy(m === 'float' ? this.stage.weight.me?.c ?? me.pos : me.pos); if (m === 'walk') O.y += me.up ?? 0; else if (m === 'float') O.y -= 0.7; this.floor = me.floor; this.place = me.inRoom ?? null; return m === 'float' || m === 'trip' && me.flies || me.flies ? 'fly' : m === 'lift' ? 'lift' : m === 'slide' ? 'slide' : m === 'sit' ? 'sit' : 'walk' }
    O.copy(p.at); this.floor = p.floor; this.place = p.place ?? null; if (p.fly) { O.copy(p.fly.c); O.y -= p.fly.tall ?? 0.7; return 'fly' } if (p.trip) return p.trip.how === 'fly' ? 'fly' : 'walk'; const does = p.remote?.do; if (does) return does === 'float' ? 'fly' : does === 'ride' ? 'lift' : does === 'slide' ? 'slide' : does === 'sit' ? 'sit' : 'walk'; if (p.sits || p.lean) { O.y = p.floor * FH + (p.spot?.lie ? 0 : 0); return 'sit' } return 'walk'
  }
  // may something small be here? place: the room, or null for the walk around the open middle
  free(x, z, f, place, wide = 0.17) { if (place) { const w = this.ways, [X, Z] = w.local(place, x, z); return w.net(place).open(X, Z, wide) } const r = hypot(x, z); if (r < VOID + 0.24 + wide || r > WALK - 0.05) return false; const a = atan2(-z, -x); for (const [q, half] of [[bridgeAngle(f), 0.6], [f > 0 ? gateAngle(f) : 99, 0.6], [postAt(f), 0.4]]) if (abs(wrap(a - q)) * r < half) return false; return true }
  ground(x, z, f, place) { if (!place) return f * FH; const w = this.ways, [X, Z] = w.local(place, x, z); return f * FH + w.ground(place, X, Z) }
  // the room at a point of floor f
  room(x, z, f) { const r = hypot(x, z); if (r < WALK) return null; const a = atan2(-z, -x); return this.stage.tower.byFloor[clamp(f, 0, this.stage.tower.floors)].find(p => p.room && abs(wrap(a - p.A)) <= p.data[8]) ?? null }
  // where it stays while its owner does: the basket beside the desk, or a free spot next to them
  find(p, b, how) {
    if (how === 'sit') { const s = this.stage.desk?.under(p); if (s?.pet) return { at: s.pet.at, turn: s.pet.turn, basket: true, place: this.place, floor: this.floor } }
    const f = this.floor, { place } = this, face = p.you ? this.stage.game.me.turn : p.turn, sits = how === 'sit', l = []; for (const a of [0.75, -0.75, 1.5, -1.5, 2.3, -2.3, 0.2, PI]) for (const r of sits ? [0.85, 1.05, 1.3] : [0.8, 1.05]) { const x = O.x + sin(face + a) * r, z = O.z + cos(face + a) * r; if (!this.free(x, z, f, place, b.k.basket * 0.55)) continue; let cost = abs(abs(a) - 1) * 0.3 + r + hypot(x - b.at.x, z - b.at.z) * 0.12; for (const q of this.stage.people.all) if (q !== p && q.floor === f) { const d = hypot(q.at.x - x, q.at.z - z); if (d < 0.75) cost += (0.75 - d) * 5 } for (const [, c] of this.of) if (c !== b && c.home && c.home.floor === f) { const d = hypot(c.home.at.x - x, c.home.at.z - z); if (d < 0.6) cost += (0.6 - d) * 5 } l.push([cost, x, z]) }
    l.sort((u, v) => u[0] - v[0]); const [, x, z] = l[0] ?? [0, O.x - sin(face) * 0.75, O.z - cos(face) * 0.75]; return { at: new T.Vector3(x, this.ground(x, z, f, place), z), turn: face + (this.dice(b) - 0.5) * 1.2, basket: false, place, floor: f, o: O.clone() }
  }
  // ---- its life. p: whose it is
  live(p, b, dt, camera) {
    const how = this.whose(p), { tower } = this.stage, far = b.fresh ? O : b.at; V.copy(far); if (tower.apart.value) tower.driftNow(b.fresh ? this.floor : b.floor, V); const d = V.distanceTo(camera.position); if (d > this.far) { if (!b.fresh) { b.fresh = true; this.leave(b) } return }
    // one that stays at home where nobody looks thinks four times in a second
    if (!p.you && !b.fresh && b.act === 'home' && d > 6 && this.hidden(b)) { b.slow = (b.slow ?? 0) + dt; if (b.slow < 0.25) return } if (b.slow) { dt = max(dt, b.slow); b.slow = 0 }
    const moved = hypot(O.x - b.o.x, O.y - b.o.y, O.z - b.o.z); if (b.fresh || moved > 3) { if (this.puts++ > 9 && !p.you) { b.fresh = true; return } return this.put(p, b, how, dt, camera) /* a whole floor of them that comes into sight is spread over some pictures */ } b.vo += (moved / max(dt, 1e-3) - b.vo) * (1 - exp(-dt * 9)); b.o.copy(O); if (dt <= 0) return this.draw(b, dt, camera)
    const goes = how === 'lift' || how === 'fly' || how === 'slide' || b.vo > (b.act === 'along' ? 0.12 : 0.4); if (goes) { b.still = 0; b.late += dt; b.trail.step(O) } else { b.still += dt; b.late = 0; if (b.act !== 'along') b.trail.start(O) }
    if (goes && b.act !== 'along' && b.late > (b.pose === 'sleep' ? 0.55 : 0.18)) { b.act = 'along'; b.s = 0; b.plan.length = 0; b.pose = 'stand'; b.home = null; b.joy = max(b.joy, 0.6) }
    b.tick -= dt; if (b.act === 'along') { this.along(p, b, how, dt); if (b.still > 0.45 && b.v < 0.5) { b.act = 'home'; b.home = null; b.plan.length = 0; b.tick = 0 } } else {
      if (b.tick <= 0) { b.tick = 0.35 + b.seed * 0.1; const h = b.home, bed = how === 'sit' ? this.stage.desk?.under(p)?.pet : null; if (!h || h.basket !== !!bed || bed && h.at.distanceTo(bed.at) > 0.03 || h.o && h.o.distanceTo(O) > (p.you ? 1.5 : 0.7)) { b.home = this.find(p, b, how); if (h) b.plan.length = 0 } } if (b.home) this.alone(p, b, dt)
    }
    this.draw(b, dt, camera)
  }
  hidden(b) { const { tower } = this.stage; if (tower.bent.value > 1e-4 || tower.apart.value) return false; if (tower.looks && !tower.looks[clamp(b.floor, 0, tower.floors)]) return true; BALL.center.set(b.at.x, b.at.y + 0.3 + b.hover, b.at.z); BALL.radius = 0.8; return !!tower.frustum && !tower.frustum.intersectsSphere(BALL) }
  // it comes into sight: there it is, and has been for a while
  put(p, b, how, dt, camera) {
    b.o.copy(O); b.fresh = false; b.vo = 0; b.still = 9; b.late = 0; b.v = 0; b.trail.start(O); b.plan.length = 0; b.trick = null; b.toy = b.hover = 0; const goes = !!(p.trip || p.walks || how === 'fly' || how === 'lift' || how === 'slide'), face = p.you ? this.stage.game.me.turn : p.turn
    if (goes) { b.act = 'along'; b.s = 0; b.at.set(O.x - sin(face) * 0.9, O.y, O.z - cos(face) * 0.9); b.turn = face; b.pose = 'stand' } else { b.act = 'home'; b.home = this.find(p, b, how); b.at.copy(b.home.at); b.turn = b.home.turn; b.up = b.home.basket ? 0.055 : 0; this.next(p, b); b.pose = b.plan[0]?.pose ?? 'stand' } this.goal(b); b.J.set(TO); b.floor = this.floor; b.place = this.place; this.where(b); this.draw(b, dt, camera)
  }
  where(b) { const w = this.items.within(b.at, b.place ?? null), r = b.room; r[0] = w[0]; r[1] = w[1]; r[2] = w[2]; r[3] = w[3] }
  // ---- after its owner
  along(p, b, how, dt) {
    const { trail } = b, me = p.you ? this.stage.game.me : null; b.pose = 'stand'; b.floor = this.floor
    if (how === 'lift') { // at its owner's side, where the glass shows it; it sits down for the ride
      this.beside(b, P, O); const d = hypot(P.x - b.at.x, P.z - b.at.z), s = min(1, b.v * dt / max(d, 1e-3)); b.v += (min(3, d * 5) - b.v) * (1 - exp(-dt * 9)); b.at.x += (P.x - b.at.x) * s; b.at.z += (P.z - b.at.z) * s; b.at.y = O.y
      b.rides = d < 0.1 ? (b.rides ?? 0) + dt : 0; if (b.rides > 0.7) b.pose = 'sit'; if (d > 0.08) this.face(b, atan2(P.x - b.at.x, P.z - b.at.z), dt, 12); else this.face(b, (me ?? p).turn, dt, 5); trail.start(O); b.s = 0; b.place = null; b.air = b.slides = false; return this.where(b)
    }
    if (how === 'fly' && this.drift(p, b, dt)) return
    const gap = how === 'fly' ? 1.25 : how === 'slide' ? 0.75 : 0.7 + b.e.box[1][2], end = max(0, trail.long - gap); let n = 0; while (b.s < end && n++ < 90) { trail.at(b.s, P); if (hypot(P.x - b.at.x, P.y - b.at.y, P.z - b.at.z) > 0.38) break; b.s += 0.09 } b.s = min(b.s, end); trail.at(b.s, P)
    // a little beside the way, if there is room
    trail.at(b.s + 0.25, V); let sx = V.z - P.z, sz = -(V.x - P.x); const sl = hypot(sx, sz); if (sl > 0.05 && how === 'walk') { sx *= b.side * 0.36 / sl; sz *= b.side * 0.36 / sl; if (b.tick <= 0) { b.tick = 0.12; b.place = this.room(b.at.x, b.at.z, this.floor); b.asideTo = this.free(P.x + sx, P.z + sz, this.floor, this.room(P.x + sx, P.z + sz, this.floor), 0.12) ? 1 : 0 } } else { b.asideTo = 0; sx = sz = 0; if (b.tick <= 0) { b.tick = 0.12; b.place = this.room(b.at.x, b.at.z, this.floor) } } b.aside += (b.asideTo - b.aside) * (1 - exp(-dt * 5)); P.x += sx * b.aside; P.z += sz * b.aside
    const dx = P.x - b.at.x, dy = P.y - b.at.y, dz = P.z - b.at.z, d = hypot(dx, dz), rest = d + (end - b.s); if (rest > 9 || abs(dy) > 5) { trail.at(end, b.at); b.s = end; b.v = b.vo; this.where(b); return }
    // in the air it swims after them, as fast as they are, on the floor it runs
    const air = how === 'fly' || b.air && dy < -0.25; b.air = air; if (air || how === 'slide') { const l = hypot(dx, dy, dz), want = min(16, (air && how !== 'fly' ? 0 : b.vo) + (l + end - b.s) * 2.8); b.v += (want - b.v) * (1 - exp(-dt * 8)); const s = min(1, b.v * dt / max(l, 1e-3)); b.at.x += dx * s; b.at.y += dy * s; b.at.z += dz * s; if (d > 0.06) this.face(b, atan2(dx, dz), dt, 7) } else {
      const want = rest < 0.06 ? 0 : min(7.5, rest * 3.4) * (0.35 + 0.65 * max(0, cos(wrap(atan2(dx, dz) - b.turn)))); b.v += (want - b.v) * (1 - exp(-dt * (want > b.v ? 6 : 10))); const s = d > 1e-3 ? min(1, b.v * dt / d) : 0; b.at.x += dx * s; b.at.z += dz * s; b.at.y += dy * (1 - exp(-dt * 16)); if (d > 0.05) this.face(b, atan2(dx, dz), dt, 10)
    } b.slides = how === 'slide'; this.where(b)
  }
  // where in the cabin of the lift it sits. O: its owner
  beside(b, P, O) { const a = (hypot(O.x, O.z) > 0.1 ? atan2(O.x, O.z) : b.seed * TAU) + 1.7, r = 0.56; P.set(sin(a) * r, O.y, cos(a) * r) }
  // whoever hangs in one place has it swim around them, as far as there is room
  drift(p, b, dt) {
    const { weight } = this.stage, on = b.ring !== undefined; if (b.vo > (on ? 1.2 : 0.6)) { if (on) { b.ring = undefined; b.trail.start(O); b.s = 0 } return false }
    if (!on) { b.ring = atan2(b.at.x - O.x, b.at.z - O.z); b.way = b.side; b.hit = 0 } b.ring += b.way * dt * 0.45; P.set(O.x + sin(b.ring) * 1.12, O.y + 0.32 + 0.17 * sin(this.time * 0.8 + b.seed * 9), O.z + cos(b.ring) * 1.12)
    const dx = P.x - b.at.x, dy = P.y - b.at.y, dz = P.z - b.at.z, l = hypot(dx, dy, dz), want = min(9, b.vo + l * 2); b.v += (want - b.v) * (1 - exp(-dt * 4)); const s = min(1, b.v * dt / max(l, 1e-3)); b.at.x += dx * s; b.at.y += dy * s; b.at.z += dz * s; if (weight?.on && weight.solid(V.set(b.at.x, b.at.y + 0.25, b.at.z), 0.24, b.floor)) { b.at.set(V.x, V.y - 0.25, V.z); if (l > 0.35 && (b.hit += dt) > 0.4) { b.hit = 0; b.way = -b.way; b.ring = atan2(b.at.x - O.x, b.at.z - O.z) } } else b.hit = 0
    this.face(b, l > 0.5 ? atan2(dx, dz) : b.ring + b.way * PI / 2, dt, l > 0.5 ? 5 : 2.5); b.air = true; b.slides = false; b.trail.start(O); b.s = 0; if (b.tick <= 0) { b.tick = 0.12; b.place = this.room(b.at.x, b.at.z, this.floor) } this.where(b); return true
  }
  face(b, to, dt, fast) { const d = wrap(to - b.turn), s = d * (1 - exp(-dt * fast)); b.turn = wrap(b.turn + s); b.bend = (b.bend ?? 0) + (clamp(s / max(dt, 1e-3) * 0.12, -0.6, 0.6) - (b.bend ?? 0)) * (1 - exp(-dt * 8)) }
  // ---- by itself: a list of what it does next
  // { to: a place, v: how fast } walk there; { pose, long, turn, look } stay like that for a while; { trick } something nice; wait: until this is true
  alone(p, b, dt) {
    b.air = b.slides = false; b.floor = b.home.floor; const q = b.plan[0]; if (!q) { this.next(p, b); return } if (q.to) {
      if (!q.way) { b.place = this.room(b.at.x, b.at.z, b.floor); q.way = this.ways.go({ floor: b.floor, x: b.at.x, z: b.at.z, place: b.place }, { floor: b.floor, x: q.to.x, z: q.to.z, place: this.room(q.to.x, q.to.z, b.floor) }); q.s = 0; b.tick = min(b.tick, 0.1) } b.pose = 'stand'; const w = q.way; w.point(min(w.long, q.s + 0.3), P); const a = atan2(P.x - b.at.x, P.z - b.at.z), off = cos(wrap(a - b.turn)), want = min(q.v ?? 0.75, 0.2 + (w.long - q.s) * 2.4) * clamp(off * 1.4, 0, 1); b.v += (want - b.v) * (1 - exp(-dt * 7)); if (w.long - q.s > 0.06) this.face(b, a, dt, 7); q.s += b.v * dt; w.point(min(w.long, q.s), P); b.at.x = P.x; b.at.z = P.z; b.at.y += (P.y - b.at.y) * (1 - exp(-dt * 14)); if ((b.look_ = (b.look_ ?? 0) - dt) < 0) { b.look_ = 0.15; b.place = this.room(b.at.x, b.at.z, b.floor); this.where(b) } if (q.s >= w.long - 0.015) { b.plan.shift(); b.v = min(b.v, 0.3) } return
    }
    b.v += (0 - b.v) * (1 - exp(-dt * 10)); if (q.trick) { if (!b.trick) { b.trick = { what: q.trick, t: 0, long: q.long ?? 0.9 }; b.pose = q.pose ?? 'stand' } if (b.trick.t >= b.trick.long) { b.trick = null; b.plan.shift() } return } b.pose = q.pose; if (q.turn !== undefined) this.face(b, q.turn, dt, 5); else b.bend = 0; if (q.look) b.look = q.look; q.long -= dt; if (q.long <= 0 && (!q.wait || q.wait() || q.long < -5)) { b.plan.shift(); b.look = null }
  }
  next(p, b) {
    const h = b.home, d = () => this.dice(b), l = b.plan, far = hypot(h.at.x - b.at.x, h.at.z - b.at.z), owner = { person: p }; if (far > 0.1) { l.push({ to: h.at, v: far > 2.2 ? 1.7 : 0.8 }, { pose: 'stand', long: 0.35, turn: h.turn }); return }
    if (p.mood === 'asleep' && !p.you) { l.push({ pose: 'lie', long: 1 + d() * 2, turn: h.turn }, { pose: 'sleep', long: 60 + d() * 60, turn: h.turn }); return } const r = d()
    if (h.basket ? r < 0.52 : r < 0.18) l.push({ pose: 'lie', long: 2 + d() * 3, turn: h.turn }, { pose: 'sleep', long: 22 + d() * 50, turn: h.turn }, { pose: 'lie', long: 2 + d() * 2 }); else if (r < (h.basket ? 0.66 : 0.45)) l.push({ pose: 'lie', long: 9 + d() * 12, turn: h.turn }); else if (r < 0.8) l.push({ pose: 'sit', long: 6 + d() * 9, look: d() < 0.6 ? owner : null }); else if (r < 0.9 && this.meet(b)) return; else this.play(p, b)
  }
  // a small round: here and there, something nice, and home
  spots(b, many, far) { const { place, floor: f } = b.home, l = []; for (let i = 0; i < 24 && l.length < many; i++) { const a = this.dice(b) * TAU, r = 0.7 + this.dice(b) * (far - 0.7), x = b.home.at.x + sin(a) * r, z = b.home.at.z + cos(a) * r; if (!this.free(x, z, f, place, 0.22) || this.stage.people.all.some(q => q.floor === f && hypot(q.at.x - x, q.at.z - z) < 0.6)) continue; l.push(new T.Vector3(x, 0, z)) } return l }
  play(p, b) { const l = b.plan, d = () => this.dice(b), T_ = TRICKS[b.name], t = () => { const n = T_[floor(d() * T_.length)]; return { trick: n, long: LONG[n] } }; l.push({ pose: 'bow', long: 1.1 }, t()); for (const s of this.spots(b, 1 + floor(d() * 2.5), 2.6)) l.push({ to: s, v: 0.6 + d() * 0.9 }, d() < 0.5 ? { pose: 'sit', long: 1.5 + d() * 3 } : { pose: 'sniff', long: 1.2 + d() * 1.4 }, ...(d() < 0.6 ? [t()] : [])) }
  // two of the same room go to each other, look, bow, and run around together
  meet(b) {
    const h = b.home; let c = null; for (const [, x] of this.of) if (x !== b && x.act === 'home' && x.home?.floor === h.floor && x.home.place === h.place && x.pose !== 'sleep' && !x.busy && !x.fresh && x.row >= 0 && x.home.at.distanceTo(h.at) < 6) { c = x; break } if (!c) return false
    const mx = (b.at.x + c.at.x) / 2, mz = (b.at.z + c.at.z) / 2, near = this.dots(mx, mz, h, 1.4), m = near[0]; if (!m) return false; const a = atan2(c.at.x - b.at.x, c.at.z - b.at.z), half = (b.e.box[1][2] + c.e.box[1][2]) / 2 + 0.03, B = new T.Vector3(m.x - sin(a) * half, 0, m.z - cos(a) * half), C = new T.Vector3(m.x + sin(a) * half, 0, m.z + cos(a) * half), round_ = this.spots(b, 3, 2.4), here = { b: false, c: false }
    const one = (at, turn, key, late) => { const other = key === 'b' ? 'c' : 'b', o = { pet: key === 'b' ? c : b }; return [{ to: at, v: 1.3 }, { pose: 'stand', long: 0.2, turn, look: o, wait: () => { here[key] = true; return here[other] } }, { pose: 'sniff', long: 1.4, turn, look: o }, { pose: 'bow', long: 1.1, look: o }, { trick: 'jump', long: 0.62 }, ...(late ? [{ pose: 'stand', long: 0.45, look: o }] : []), ...round_.map(q => ({ to: q.clone(), v: 2.4 })), { pose: 'sit', long: 2.5, look: o }] }
    b.plan.push(...one(B, a, 'b', false)); c.plan.length = 0; c.trick = null; c.plan.push(...one(C, a + PI, 'c', true)); b.joy = c.joy = 1; return true
  }
  dots(x, z, h, far) { const l = []; for (let r = 0; r <= far; r += 0.35) for (let i = 0; i < (r ? 8 : 1); i++) { const X = x + sin(i * PI / 4) * r, Z = z + cos(i * PI / 4) * r; if (this.free(X, Z, h.floor, h.place, 0.3)) { l.push({ x: X, z: Z }); if (l.length > 2) return l } } return l }
  // ---- how it holds itself
  goal(b) {
    const { k, pose } = b, s = k[pose === 'sleep' ? 'lie' : pose === 'sniff' ? 'stand' : pose] ?? k.stand; TO.fill(0); TO[Y] = s[0]; TO[PITCH] = s[1]; TO[HP] = s[2]; TO[TP] = s[3]; TO[FL] = TO[FR] = s[4]; TO[BL] = TO[BR] = s[5]; TO[UP] = s[6] ?? 0; TO[SPLAY] = s[7] ?? 0; if (b.name === 'dragon') TO[WING] = pose === 'stand' ? -0.25 : -0.5
    if (pose === 'sleep') { TO[HP] += k.nod; TO[HY] = b.side * 0.35; TO[HR] = -b.side * 0.12; TO[TY] = b.side * 1; TO[LID] = 1; TO[EAR] = 0.5; if (b.name === 'turtle') TO[TUCK] = 1 } else if (pose === 'lie' && b.name === 'turtle') TO[TUCK] = 0.25; if (pose === 'sniff') { TO[HP] = 0.75; TO[PITCH] = 0.08 }
  }
  // the angles of this moment: glide to the goal, then what goes round and round: steps, breath, tail
  hold(b, dt) {
    const { k, J } = b, t = b.t += dt, sleeps = b.pose === 'sleep', tr = b.trick; this.goal(b); if (tr) tr.t += dt
    // where it looks: at whoever it has in mind, at you when you are near, else here and there
    const me = this.stage.game?.me, pitch0 = TO[PITCH]; let eyes = null; if (!sleeps && b.act !== 'along') { const l = b.look; if (l?.pet) { eyes = GAZE.copy(l.pet.at); eyes.y += l.pet.e.box[1][1] * 0.75 } else if (l?.person) { const o = l.person; eyes = GAZE.copy(o.you ? me.pos : o.at); eyes.y += 1.05 } else if (b.sees) eyes = GAZE.copy(b.sees); else if (me && b.floor === me.floor && hypot(me.pos.x - b.at.x, me.pos.z - b.at.z) < 2.8) { eyes = GAZE.copy(me.pos); eyes.y += 1.1 } }
    if (eyes) { const dx = eyes.x - b.at.x, dz = eyes.z - b.at.z, dy = eyes.y - b.at.y - b.e.bones[2][1], yaw = clamp(wrap(atan2(dx, dz) - b.turn), -1.15, 1.15); TO[HY] = yaw; TO[HP] = clamp(-atan2(dy, max(0.25, hypot(dx, dz))) - pitch0, -0.95, 0.5); TO[HR] = yaw * 0.12 } else if (!sleeps) { const g = b.gaze; if ((g[2] -= dt) < 0) { g[2] = 1.2 + this.dice(b) * 3.2; g[0] = (this.dice(b) - 0.5) * 1.5; g[1] = (this.dice(b) - 0.6) * 0.5 } if (b.act !== 'along') { TO[HY] += g[0]; TO[HP] += g[1]; TO[HR] += g[0] * 0.12 } else { TO[HY] = clamp(b.bend ?? 0, -0.5, 0.5); TO[HP] -= 0.12 } }
    // you stand beside it: it wakes up and is glad
    const close = me && b.act !== 'along' && b.floor === me.floor && hypot(me.pos.x - b.at.x, me.pos.z - b.at.z) < 1.15; if (close && !b.met) { b.hello = (b.hello ?? 0) + dt; if (b.hello > 0.5) { b.met = true; b.joy = 1; if (sleeps && b.plan[0]) { b.plan[0].long = 0; b.pose = 'lie' } } } else if (!close) { b.hello = 0; b.met = false } b.joy = max(close ? 0.55 : 0, b.joy - dt * 0.12)
    // each keeps up in its own way
    const fast = b.v > 0.45 && b.act === 'along', fly = b.name === 'dragon' && (fast && b.v > 0.9 || b.air || tr?.what === 'flutter'), ball = b.name === 'hamster' && (fast && b.v > 0.7 || b.air), rides = b.name === 'turtle' && (fast && b.v > 0.55 || b.air); if (fly || ball || rides) b.linger = 0.5; else b.linger = max(0, (b.linger ?? 0) - dt); const on = b.linger > 0; b.toy += ((on && b.name !== 'dragon' ? 1 : 0) - b.toy) * (1 - exp(-dt * (on ? 11 : 9))); b.hover += ((on && b.name === 'dragon' ? b.air ? 0.15 : tr ? 0.45 : 0.78 : 0) - b.hover) * (1 - exp(-dt * (on ? 3.4 : 2.8)))
    if (b.hover > 0.03) { const h = min(1, b.hover * 3); TO[PITCH] = mix(TO[PITCH], 0.12 + min(0.3, b.v * 0.09), h); TO[HP] = mix(TO[HP], -0.2, h); TO[FL] = TO[FR] = mix(TO[FL], 0.55, h); TO[BL] = TO[BR] = mix(TO[BL], 0.75, h); TO[WING] = mix(TO[WING], 0.05, h); TO[TP] = mix(TO[TP], 0.05, h) } else if (b.air && b.name !== 'hamster') { TO[PITCH] = 0.1; TO[HP] = -0.35; if (b.name === 'turtle') { TO[FL] = TO[FR] = -0.2; TO[BL] = TO[BR] = 0.2 } else { TO[FL] = TO[FR] = -1.25; TO[BL] = TO[BR] = 1.2; TO[EAR] = 0.8 } } else if (rides || b.toy > 0.4 && b.name === 'turtle') { TO[Y] *= 0.94; TO[FL] = TO[FR] = -0.32; TO[BL] = TO[BR] = 0.32; TO[SPLAY] = 0.3; TO[HP] = -0.25 }
    if (b.slides) { const s = k.sit; TO[Y] = s[0]; TO[PITCH] = s[1]; TO[HP] = s[2]; TO[FL] = TO[FR] = s[4] - 1.1; TO[BL] = TO[BR] = s[5] } const a = 1 - exp(-dt * (tr ? 16 : sleeps ? 3 : 8.5)), lid = 1 - exp(-dt * (sleeps ? 2.5 : 22)); if (!sleeps) { if ((b.blink -= dt) < 0) { TO[LID] = 1; if (b.blink < -0.11) b.blink = 1.6 + this.dice(b) * 4.5 } } for (let i = 0; i < MANY; i++) J[i] += (TO[i] - J[i]) * (i === LID ? lid : i === HY || i === HP ? 1 - exp(-dt * 6) : a); const H = NOW; H.set(J)
    // steps: legs crosswise when it walks, front and hind together when it runs, and then the back swings
    let up = 0; b.lift = 0; const v = b.hover > 0.2 || b.slides || b.air && !ball || b.toy > 0.4 && b.name === 'turtle' ? 0 : tr?.what === 'spin' ? 1.4 : b.v; if (v > 0.05) { const runs = k.way === 'run' || b.name === 'dragon'; b.run += ((runs && v > 1.15 ? 1 : 0) - b.run) * (1 - exp(-dt * 7)); const A = min(0.95, 0.42 + v * 0.3), f = mix(min(b.name === 'hamster' ? 7 : 4.6, v / (4 * k.leg * sin(A))), 2.1 + v * 0.3, b.run); b.step += dt * f * TAU; const s = sin(b.step), c = cos(b.step), w = min(1, v * 5), tr_ = (1 - b.run) * w, g = b.run * w, q = min(1.05, 0.55 + v * 0.13); H[FL] += A * s * tr_ - q * cos(b.step) * g; H[FR] += -A * s * tr_ - q * cos(b.step - 0.45) * g; H[BL] += -A * s * tr_ + q * cos(b.step - 0.2) * g; H[BR] += A * s * tr_ + q * cos(b.step + 0.2) * g; H[PITCH] += 0.15 * sin(b.step) * g; H[ROLL] += 0.045 * s * tr_; H[HP] += (0.05 * cos(b.step * 2)) * tr_ - 0.1 * sin(b.step) * g; up += abs(c) * k.leg * (0.13 * tr_ + 0.75 * g); H[SQ] -= 0.05 * c * g; H[EAR] += (0.25 + 0.5 * max(0, s)) * g; H[TP] += 0.35 * g } else b.run *= exp(-dt * 8)
    // breath, tail, ears that swing after
    H[SQ] += sleeps ? 0.022 * sin(t * 1.35) : 0.008 * sin(t * 2.6); const glad = sleeps ? 0 : min(1, b.joy + (v > 0.4 ? 0.25 : 0)); b.wags = (b.wags ?? 0) + dt * (4.5 + 11 * glad); H[TY] += k.wag * (sleeps ? 0 : 0.1 + 0.55 * glad) * sin(b.wags); H[ROLL] += 0.025 * glad * sin(b.wags) * k.wag; const jolt = (up - (b.was ?? 0)) / max(dt, 4e-3); b.was = up; b.earV += ((clamp(jolt * 0.5, -0.5, 0.7) - b.ear) * 160 - b.earV * 14) * min(dt, 0.03); b.ear += b.earV * min(dt, 0.03); H[EAR] += b.ear
    // tricks
    if (tr) { const x = clamp(tr.t / tr.long, 0, 1), w = sin(PI * x); if (tr.what === 'jump') { const j = clamp((x - 0.16) / 0.68, 0, 1), h = 4 * j * (1 - j); up += h * (0.2 + k.leg * 1.3); H[PITCH] -= 0.36 * sin(TAU * j) * 0.9; H[FL] -= 0.95 * h; H[FR] -= 0.95 * h; H[BL] += 0.85 * h; H[BR] += 0.85 * h; H[HP] -= 0.35 * h; H[SQ] += 0.16 * (smooth(x / 0.13) * (1 - smooth((x - 0.13) / 0.07)) + smooth((x - 0.82) / 0.06) * (1 - smooth((x - 0.9) / 0.1))) - 0.07 * h; H[EAR] += 0.7 * h } else if (tr.what === 'spin') { b.lift = TAU * 2 * smooth(x) * b.side; H[HY] += 0.7 * b.side * w; H[TY] -= 0.6 * b.side * w } else if (tr.what === 'shake') { const f = (1 - x) * min(1, x * 6); H[ROLL] += 0.26 * f * sin(tr.t * 46); H[HR] -= 0.3 * f * sin(tr.t * 46 - 0.8) } else if (tr.what === 'roll') { const a = TAU * smooth(x) * b.side; H[ROLL] += a; up += (1 - cos(a)) * 0.5 * (b.e.box[1][0] - 0.02); H[FL] -= 0.7 * w; H[BR] += 0.6 * w; H[LID] = max(H[LID], 0.4 * w) } else if (tr.what === 'hide') { H[TUCK] = max(H[TUCK], smooth(x * 5) * (1 - smooth(x * 5 - 4))); H[Y] -= 0.045 * H[TUCK]; H[LID] = max(H[LID], H[TUCK] * 0.7) } else if (tr.what === 'beg') { const s = k.bow, m = smooth(x * 5) * (1 - smooth(x * 5 - 4)); if (b.name === 'hamster') { H[Y] = mix(H[Y], s[0], m); H[PITCH] = mix(H[PITCH], s[1], m); H[HP] = mix(H[HP], s[2], m); H[FL] = mix(H[FL], 0.4 + 0.5 * sin(t * 11), m); H[FR] = mix(H[FR], 0.4 - 0.5 * sin(t * 11), m); H[BL] = H[BR] = mix(H[BL], s[5], m) } } }
    if (b.hover > 0.02) { b.beat = (b.beat ?? 0) + dt * 13.5; const h = min(1, b.hover * 2.5); H[WING] += h * (0.15 + 0.75 * sin(b.beat)); up += b.hover + h * 0.028 * sin(b.beat - 1.1); H[TY] += 0.25 * h * sin(t * 2.3) } else if (b.name === 'dragon') H[WING] += 0.05 * sin(t * 1.7)
    if (b.air && b.hover < 0.1) { H[FL] += 0.22 * sin(t * 9); H[FR] -= 0.22 * sin(t * 9); H[BL] += 0.2 * sin(t * 9 + 1); H[BR] -= 0.2 * sin(t * 9 + 1) } b.rise = up; b.roll += ((b.slides /* the slide is half a pipe: whoever is up on its wall leans over to its middle */ ? -Math.asin(clamp((hypot(b.at.x, b.at.z) - SLIDE.r) / (SLIDE.bore - 0.05), -0.95, 0.95)) : b.toy > 0.4 || b.hover > 0.2 || b.run > 0.5 ? clamp(-(b.bend ?? 0) * 0.55, -0.35, 0.35) : 0) - b.roll) * (1 - exp(-dt * (b.slides ? 14 : 7))); return H
  }
  // from the angles to the bones, into its row
  write(b, H) {
    const { e, row } = b, D = this.data, B = e.bones, o0 = row * WIDE * 4, body = turned(RB, H[PITCH], 0, H[ROLL]), sq = H[SQ], sx = 1 + sq * 0.6, sy = 1 - sq, y = H[Y], m = BM; for (let r = 0; r < 9; r += 3) { m[r] = body[r] * sx; m[r + 1] = body[r + 1] * sy; m[r + 2] = body[r + 2] * sx }
    const lit = e.eye ? 1 : H[LID] > 0.02 && b.pose === 'sleep' ? 0.35 + 0.25 * sin(b.t * 1.35) : 1 - H[LID] * 0.8; D[o0] = e.eye ? H[LID] : 0; D[o0 + 1] = H[WING]; D[o0 + 2] = H[EAR]; D[o0 + 3] = lit; D[o0 + 4] = e.eye?.y ?? 0; D[o0 + 5] = e.ear ?? 9; D[o0 + 6] = e.wing?.[0] ?? 0; D[o0 + 7] = e.wing?.[1] ?? 0
    const by = B[1][1], put = (j, R, x, yy, z, rx, ry, rz) => { const o = o0 + j * 12; for (let r = 0; r < 3; r++) { const a = R[r * 3], c = R[r * 3 + 1], d = R[r * 3 + 2]; D[o + r * 4] = a; D[o + r * 4 + 1] = c; D[o + r * 4 + 2] = d; D[o + r * 4 + 3] = (r === 0 ? x : r === 1 ? yy : z) - a * rx - c * ry - d * rz } }; put(1, m, 0, y, 0, 0, by, 0)
    const child = (j, ax, ay, az, dx, dy, dz) => { const [x, yy, z] = B[j], ox = x + dx, oy = yy - by + dy, oz = z + dz; put(j, times(RC, body, turned(RL, ax, ay, az)), m[0] * ox + m[1] * oy + m[2] * oz, y + m[3] * ox + m[4] * oy + m[5] * oz, m[6] * ox + m[7] * oy + m[8] * oz, x, yy, z) }, k = H[TUCK], up = H[UP], w = H[SPLAY]
    child(2, H[HP], H[HY], H[HR], 0, -0.02 * k, -0.078 * k); child(3, H[TP], H[TY], 0, 0, 0, 0.03 * k); for (let j = 4; j < 8; j++) { const s = j % 2 ? -1 : 1, f = j < 6 ? 1 : -1; child(j, H[FL + j - 4], 0, s * w, -s * 0.035 * k, up + 0.014 * k, -f * 0.032 * k) }
  }
  // ---- into the picture
  draw(b, dt, camera, size = 1) {
    const { tower } = this.stage, { at, R } = b, w = b.room, home = b.act === 'home' && b.home?.basket && b.plan[0]?.to === undefined && hypot(b.home.at.x - at.x, b.home.at.z - at.z) < 0.14; b.up += ((home ? 0.055 : 0) - b.up) * (1 - exp(-dt * 9)); V.set(at.x, at.y + b.up + 0.25 + b.hover, at.z)
    if (tower.bent.value > 1e-4) { const q = tower.bendNow(atan2(-at.z, -at.x), hypot(at.x, at.z), V.y, w[0]); V.set(q[0], q[1], q[2]) } else if (tower.apart.value) tower.driftNow(round(w[2] / FH), V); const d = V.distanceTo(camera.position), seen = !(tower.looks && !tower.looks[round(w[2] / FH)]) && (BALL.center.copy(V), BALL.radius = 0.62 * size, !tower.frustum || tower.frustum.intersectsSphere(BALL)); b.d = d
    if (b.row < 0) { if (!seen) return; b.row = this.rows.pop() ?? -1; if (b.row < 0) { this.far = max(8, this.far * 0.96); return } } else if (!seen && d > 6) { b.t += dt; return } else if (this.rows.length > ROWS * 0.4) this.far = min(FAR, this.far + dt)
    // whoever is far away moves in every second or third picture
    b.owe = (b.owe ?? 0) + dt; b.beat_ = (b.beat_ ?? 0) + 1; const every = d > 16 ? 3 : d > 8 ? 2 : 1; if (b.beat_ % every === 0 || !b.H) { const H = b.H ??= new Float32Array(MANY); H.set(this.hold(b, min(0.1, b.owe))); b.owe = 0; this.write(b, H) } if (!seen) return
    const toy = b.toy, onBoard = b.name === 'turtle' ? toy * 0.078 : b.name === 'hamster' ? toy * 0.012 : 0, y = at.y + b.up + (b.rise + onBoard) * size, turn = b.turn + b.lift, tilt = b.slides ? 0.42 : 0; if (b.free) Q.copy(b.free); else { E.set(tilt, turn, b.roll, 'YXZ'); Q.setFromEuler(E) }
    R[0] = at.x; R[1] = y; R[2] = at.z; R[3] = size; R[4] = Q.x; R[5] = Q.y; R[6] = Q.z; R[7] = Q.w; R[8] = b.row; R[9] = b.glow; R[10] = R[11] = 0; R[12] = w[0]; R[13] = w[1]; R[14] = w[2]; R[15] = w[3]; const l = d < 2.7 && !phone && !tower.quick ? 0 : d < (phone ? 3.5 : 8.5) ? 1 : 2, i = clamp(l - this.levels[0], 0, this.levels.length - 1); this.parts[b.name][i].add(R, b.row); this.drawn++
    const { items } = this, box = b.e.box, low = max(0, 1 - (b.rise + (y - at.y)) * 1.6); if (d < (phone ? 7 : 14) && low > 0.05) { Q2.setFromAxisAngle(UPWARD, turn); items.spot(V.set(at.x, at.y + b.up * 0.9, at.z), (box[1][0] - box[0][0]) * size * 1.05, (box[1][2] - box[0][2]) * size * 0.8, { q: Q2, w, deep: 0.6 * low * min(1, (14 - d) / 4) }) }
    if (toy > 0.05) this.toy(b, toy, i, camera)
  }
  // what it rides on or in
  toy(b, k, l, camera) {
    const { at, room: w } = b, { items } = this; if (b.name === 'turtle') { const R = b.R2 ??= new Float32Array(16); E.set(b.slides ? 0.42 : 0, b.turn, b.roll * (b.slides ? 1 : 1.3), 'YXZ'); Q.setFromEuler(E); R[0] = at.x; R[1] = at.y + b.up; R[2] = at.z; R[3] = smooth(k); R[4] = Q.x; R[5] = Q.y; R[6] = Q.z; R[7] = Q.w; R[8] = b.row; R[9] = R[10] = R[11] = 0; for (let i = 0; i < 4; i++) R[12 + i] = w[i]; this.parts.board[l].add(R, b.row + 500); return }
    // the ball rolls as far as it goes
    const r = 0.19, x = at.x - (b.rx ?? at.x), z = at.z - (b.rz ?? at.z), s = hypot(x, z); b.rx = at.x; b.rz = at.z; if (s > 1e-5 && s < 1) b.spin.premultiply(Q.setFromAxisAngle(V.set(z / s, 0, -x / s), s / r)).normalize(); const y = at.y + b.up + r * smooth(k), o = { at: P.set(at.x, y, at.z), spin: b.spin, size: r * smooth(k), place: b.place, spot: false }; items.add('ball-rings', o, camera); items.add('ball-glass', o, camera)
  }
  // the one for sale that sits at a place (at most 1 m away), or null; not: the frame in which it must not have been drawn yet
  sitting(name, at, not = -1) { let b = null, least = 1; for (const q of this.shelf.values()) if (q.name === name && q.frame !== not) { const s = q.at.distanceToSquared(at); if (s < least) { least = s; b = q } } return b }
  // ---- for sale, on a shelf: it sits or stands, looks at you, and is glad when you look at it. The same kind can sit in several places: the one that
  // was nearest to a place in the last frame is still the one there
  show(name, { at, spin = null, turn = 0, size = 1, place = null, glow = 0 }, camera) {
    let b = this.sitting(name, at, this.frame); if (!b) { const key = `${name} ${place?.id ?? ''}`; let k = key, n = 1; while (this.shelf.has(k)) k = `${key} ${++n}`; this.shelf.set(k, b = this.make(name, `${k} ${at.x.toFixed(1)}`)); b.act = 'show'; b.last = this.time } const dt = clamp(this.time - b.last, 0, 0.1); b.last = this.time; b.frame = this.frame; b.at.copy(at); if (spin?.isQuaternion) { b.free = (b.free ?? new T.Quaternion()).copy(spin); b.turn = atan2(2 * (spin.w * spin.y + spin.x * spin.z), 1 - 2 * (spin.y * spin.y + spin.x * spin.x)) } else { b.free = null; b.turn = spin ?? turn } b.place = place; b.glow = glow; this.where(b); b.floor = round(b.room[2] / FH)
    const c = camera.position, d = hypot(c.x - at.x, c.y - at.y, c.z - at.z); b.sees = d < 6 ? (b.sees ?? new T.Vector3()).copy(c) : null; b.joy = max(b.joy - dt * 0.2, glow > 0.3 ? 1 : 0); if (b.trick && b.trick.t >= b.trick.long) b.trick = null; if ((b.until = (b.until ?? 0) - dt) < 0) { b.until = 3 + this.dice(b) * 5; b.pose = glow > 0.3 ? 'stand' : ['sit', 'sit', 'stand', 'lie'][floor(this.dice(b) * 4)] } if (glow > 0.3) { b.pose = b.pose === 'lie' ? 'stand' : b.pose; if ((b.hop = (b.hop ?? 0.4) - dt) < 0) { b.hop = 2.6 + this.dice(b) * 2; const l = TRICKS[name].filter(n => n !== 'flutter' && n !== 'spin'), n = l[floor(this.dice(b) * l.length)]; b.trick = { what: n, t: 0, long: LONG[n] } } }
    this.draw(b, dt, camera, size)
  }
}
const TO = new Float32Array(MANY), NOW = new Float32Array(MANY), RB = new Float32Array(9), BM = new Float32Array(9), RC = new Float32Array(9), RL = new Float32Array(9)
const LONG = { jump: 0.66, spin: 1.5, shake: 0.9, roll: 1.25, hide: 2.4, beg: 2.6, flutter: 2.4 }, TRICKS = { corgi: ['jump', 'spin', 'shake', 'roll'], 'robo-pup': ['jump', 'spin', 'shake'], hamster: ['beg', 'jump', 'beg'], turtle: ['hide', 'jump', 'hide'], dragon: ['flutter', 'jump', 'shake', 'flutter'] }
// ---- what belongs to them
const paint = (rgb, rough, kind = 'plain', metal = 0, coat = 0) => [...hex(rgb).map(v => round(sqrt(v) * 255)), round(rough * 255), round((KIND[kind] ?? 0) / 31 * 255), round(metal * 255), round(coat * 255), 255]
// a board on four wheels, 42 cm long
function board() {
  const pos = [], nrm = [], idx = [], paints = [], corner = (p, n, c) => { const l = hypot(...n) || 1; pos.push(...p); nrm.push(...n.map(v => v / l)); paints.push(c); return pos.length / 3 - 1 }, top = paint('#2c2840', 0.8, 'felt'), under = paint('#ff8f3c', 0.35, 'plain', 0, 0.8), rim = paint('#ffd35a', 0.4, 'plain', 0, 0.6), wheel = paint('#35c9b4', 0.4, 'plain', 0, 0.4), steel = paint('#c8ccd6', 0.3, 'plain', 1), N = 18, M = 8, H = 0.21
  const y = z => 0.063 + max(0, abs(z) - 0.13) ** 2 * 6, wide = z => 0.078 * sqrt(max(0.02, 1 - (max(0, abs(z) - 0.12) / 0.092) ** 2)); for (const s of [1, -1]) { const o = pos.length / 3; for (let i = 0; i <= N; i++) { const z = (i / N * 2 - 1) * H, dy = (y(z + 0.002) - y(z - 0.002)) / 0.004; for (let j = 0; j <= M; j++) { const u = j / M * 2 - 1; corner([u * wide(z), y(z) + s * 0.006 + abs(u) ** 3 * 0.005, z], [-u * 0.12 * s, s, -dy * s], s > 0 ? top : under); if (i && j) { const a = o + (i - 1) * (M + 1) + j - 1, b = a + M + 1; if (s > 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b) } } } }
  { const l = []; for (let i = 0; i <= N; i++) l.push([wide((i / N * 2 - 1) * H), (i / N * 2 - 1) * H]); for (let i = N; i >= 0; i--) l.push([-wide((i / N * 2 - 1) * H), (i / N * 2 - 1) * H]); const o = pos.length / 3; l.forEach(([x, z], i) => { const [a, c] = l[(i + 1) % l.length], [e, f] = l[(i + l.length - 1) % l.length], n = [c - f, 0, e - a]; corner([x, y(z) + 0.012, z], n, rim); corner([x, y(z) - 0.006, z], n, rim); const q = (i + 1) % l.length, A = o + i * 2, B = o + q * 2; idx.push(A, B, A + 1, A + 1, B, B + 1) }) }
  for (const z of [-0.115, 0.115]) { for (const x of [-0.058, 0.058]) { const K = 14, r = 0.024, h = 0.013, o = pos.length / 3; for (let i = 0; i <= K; i++) { const a = i / K * TAU, c = cos(a), s = sin(a); corner([x - h, r + c * r, z + s * r], [0, c, s], wheel); corner([x + h, r + c * r, z + s * r], [0, c, s], wheel); corner([x - h, r + c * r, z + s * r], [-1, 0, 0], steel); corner([x + h, r + c * r, z + s * r], [1, 0, 0], steel); if (i) { const p = o + (i - 1) * 4, q = p + 4; idx.push(p, q, p + 1, p + 1, q, q + 1) } } for (const [d, e] of [[2, -1], [3, 1]]) { const m = corner([x + e * h, r, z], [e, 0, 0], steel); for (let i = 0; i < K; i++) idx.push(m, o + i * 4 + d, o + i * 4 + 4 + d) } } const o = pos.length / 3, w = [[-0.05, 0.018], [0.05, 0.018], [0.05, 0.034], [0.018, 0.058], [-0.018, 0.058], [-0.05, 0.034]]; for (const s of [-1, 1]) for (const [x, yy] of w) corner([x, yy, z + s * 0.011], [0, 0.3, s], steel); for (const s of [0, 6]) for (let i = 1; i < 5; i++) idx.push(o + s, o + s + i, o + s + i + 1) }
  return { pos, nrm, idx, paint: paints }
}
// the baskets (one for each animal, in its own colour) and the ball of the hamster. own: see items.js
export function petThings(own, book) {
  const steps = phone ? [[26, 8], [14, 5], [14, 5]] : [[44, 12], [28, 8], [14, 5]]
  for (const [name, k] of Object.entries(LIKE)) {
    const R = k.basket, pos = [], nrm = [], idx = [], paints = [], lists = [], cloth = paint(k.hue, 0.85, 'linen'), pillow = paint(k.soft, 0.9, 'wool'), cord = paint(k.soft, 0.8, 'linen'), u = R / 0.33
    steps.forEach(([A, B]) => {
      const from = idx.length, o = pos.length / 3; for (let i = 0; i <= A; i++) { const a = i / A * TAU, dip = 1 - 0.42 * exp(-((wrap(a) / 0.55) ** 2)), S = sin(a), C = cos(a); for (let j = 0; j <= B; j++) { const t = j / B * TAU, c = cos(t), s = sin(t), r = R - 0.055 * u + c * 0.055 * u, h = (0.052 + s * 0.05 * (s > 0 ? 1.35 * dip : 1)) * u; pos.push(S * r, max(0, h), C * r); const nl = hypot(c, s * 0.9); nrm.push(S * c / nl, s * 0.9 / nl, C * c / nl); paints.push(B > 8 && j === 3 ? cord : cloth); if (i && j) { const p = o + (i - 1) * (B + 1) + j - 1, q = p + B + 1; idx.push(p, q, p + 1, p + 1, q, q + 1) } } }
      const m = pos.length / 3, rings = [0, 0.45, 0.8, 1]; for (const f of rings) for (let i = 0; i <= A; i++) { const a = i / A * TAU, r = f * (R - 0.075 * u); pos.push(sin(a) * r, (0.066 - 0.022 * f * f - (f === 1 ? 0.012 : 0)) * u, cos(a) * r); nrm.push(sin(a) * f * 0.35, 0.94, cos(a) * f * 0.35); paints.push(pillow) } for (let q = 1; q < rings.length; q++) for (let i = 0; i < A; i++) { const a = m + (q - 1) * (A + 1) + i, b = a + A + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) } lists.push([from, idx.length - from])
    }); own('basket-' + name, { pos, nrm, idx, lists }, paints, [[-R, 0, -R], [R, 0.12 * u, R]]); book['basket-' + name].stands = true
  }
  { const pos = [], nrm = [], idx = [], A = phone ? 18 : 30, B = phone ? 10 : 18; for (let i = 0; i <= B; i++) for (let j = 0; j <= A; j++) { const a = i / B * PI, b = j / A * TAU, x = sin(a) * cos(b), y = cos(a), z = sin(a) * sin(b); pos.push(x, y, z); nrm.push(x, y, z); if (i && j) { const p = (i - 1) * (A + 1) + j - 1, q = p + A + 1; idx.push(p, p + 1, q, q, p + 1, q + 1) } } const c = paint('#bfe6ff', 0.1); c[3] = 120; c[4] = 0; own('ball-glass', { pos, nrm, idx }, c, [[-1, -1, -1], [1, 1, 1]], true) }
  { const pos = [], nrm = [], idx = [], A = phone ? 28 : 44, B = 6, paints = [], ring = (turn, c) => { const o = pos.length / 3; for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) { const a = i / A * TAU, t = j / B * TAU, e = cos(t), r = 1 + e * 0.022, y = sin(t) * 0.05, p = turn(cos(a) * r, y, sin(a) * r), n = turn(cos(a) * e, sin(t) * 0.6, sin(a) * e), l = hypot(...n); pos.push(...p); nrm.push(...n.map(v => v / l)); paints.push(c); if (i && j) { const u = o + (i - 1) * (B + 1) + j - 1, v = u + B + 1; idx.push(u, u + 1, v, v, u + 1, v + 1) } } }; ring((x, y, z) => [x, y, z], paint('#ff8f3c', 0.35, 'plain', 0, 0.7)); ring((x, y, z) => [y, x, z], paint('#ffd35a', 0.35, 'plain', 0, 0.7)); own('ball-rings', { pos, nrm, idx }, paints, [[-1.03, -1.03, -1.03], [1.03, 1.03, 1.03]]) }
}
export { LIKE, sign }
