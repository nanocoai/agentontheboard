// SPDX-License-Identifier: Apache-2.0
// The things of the shop, on bodies and by themselves. Everybody shows what the club says they wear.
//   const things = await new Things(stage).load()        call it where the robots are loaded: then both stand in the same light
//   things.dress(robot, worn, { suit, team })            puts everything on; again with others: only what changed. worn: slot → 'default:cap'
//   things.undress(robot)                                everything off, also when somebody leaves (else the robot is kept in mind)
//   things.make(id) → Object3D                           a thing by itself in its real size: a shelf, a hand, the shop. .size, .middle
//   things.pet(id) → an animal that lives               group, at, place, play, lookAt, glad (things-pets.js)
//   things.suit(person, team) → { dress, … }             the colours of a player-bot that stands for this person: kit.make('player-bot', { dress })
//   things.update(dt)                                    once in a frame, after the robots: cloth, wings, light
// Whatever one body wears is one mesh on that body's own bones, so a full dress costs one draw more than none, and one more for light.
// It carries three levels of triangles; how far away somebody is says which one is drawn.
import * as T from 'three/webgpu'
import { MOVES } from '../engine/light.js'
import { json, pack, phone } from '../engine/load.js'
import { air, shape } from './things-air.js'
import { BONE, bodyFrom, clamp, mix, smooth } from './things-body.js'
import { EXTRA, hinges, lay, places, player, tucked } from './things-fit.js'
import { more } from './things-more.js'
import { props } from './things-props.js'
import { KIND, solid, time } from './things-paint.js'
import { Animal, hang } from './things-pets.js'
import { beside, look, readable, sew } from './things-shirt.js'
const { abs, atan2, exp, hypot, max, min, round, sin } = Math, bare = id => id?.includes(':') ? id.split(':')[1] : id ?? null, V = new T.Vector3(), W = new T.Vector3(), W2 = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler()
const byte = v => round(clamp(v, 0, 1) * 255), hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 13) >>> 0 }
const SLOTS = ['hat', 'back', 'shirt', 'feet', 'hands', 'neck', 'racket'], NEAR = phone ? 400 : 250, FAR = phone ? 100 : 85 // so many points tall on the screen a body is where the finest triangles end, and the middle ones (on a phone oneself is 100 to 200 points tall)
const turned = l => { const f = Array.from(l); for (let t = 0; t < f.length; t += 3) { const x = f[t]; f[t] = f[t + 1]; f[t + 1] = x } return f } // seen in a mirror, triangles look the other way
const two = at => [1, -1].map(s => Object.assign(at(s), { flip: s < 0 })), PAIR = { feet: two(s => ([x, y, z]) => [s * (x + 0.105), y, z]), 'keeper-gloves': two(s => ([x, y, z]) => [s * (z - 0.125), x + 0.147, y]), wristbands: [([x, y, z]) => [y - 0.049, x + 0.139, -z], ([x, y, z]) => [y + 0.049, x + 0.139, -z]] }
const undressed = robot => robot.kit.models[robot.id] ?? robot.model // (a team's colours are painted into a copy of the body)
const SOFT = new Set([KIND.cloth, KIND.satin])
const starOf = s => { const c = [0, 0, 0]; let n = 0; for (let i = 0; i < s.n; i++) if (s.e.paints[s.mat[i]][8] === 'star') { n++; for (let a = 0; a < 3; a++) c[a] += s.pos[i * 3 + a] } return n ? c.map(v => v / n) : null } // the middle of a star
// a spring that is never faster than the frame allows
const swing = (s, to, dt, stiff, damp) => { const n = dt > 0.012 ? 2 : 1, h = dt / n; for (let i = 0; i < n; i++) { s.v += ((to - s.x) * stiff - s.v * damp) * h; s.x += s.v * h } return s.x }
export class Things {
  constructor(stage) { Object.assign(this, { stage, ready: false, shapes: new Map(), hues: new Map(), bodies: new Map(), pieces: new Map(), dressed: new Map(), made: new Set(), zoo: new Set(), bare: new WeakMap(), time: 0 }) }
  async load() {
    const [book, file, zoo, animals] = await Promise.all([json('things/things.json'), pack('things/things.bin'), json('items/pets.json'), pack('items/pets.bin')]); Object.assign(this, { book: book.things, file }); for (const e of Object.values(this.book)) { const z = zoo.pets[e.pet]; if (z) Object.assign(e, { ...z, order: z.solid, file: animals }) } this.paint = solid(this.stage.light); this.light = air(this.stage.light)
    // one of each kind of mesh, never seen: so their shaders are built behind the curtain, before anybody puts something on
    const g = this.geometry([this.blank()]), bones = Array.from({ length: 14 + EXTRA.length }, () => new T.Bone()), a = new T.SkinnedMesh(g, this.paint), b = new T.Mesh(this.alone('medal-gold', 2), this.paint); a.add(bones[0]); a.bind(new T.Skeleton(bones), new T.Matrix4()); for (const m of [a, b]) { m.visible = false; m.castShadow = true; m.layers.enable(MOVES); m.name = 'things'; this.stage.scene.add(m) } const c = new T.Mesh(shape('ring', true), this.light); c.visible = false; c.name = 'air of things'; this.stage.scene.add(c); this.ready = true; props.things = this; return this
  }
  about(id) { return this.book[bare(id)] ?? null }
  // ---- shapes
  shape(id) {
    let s = this.shapes.get(id); if (s) return s; const e = this.book[id], file = e.file ?? this.file, raw = file.corners(e.at, Uint8Array), n = raw.length / 12, U = new Uint16Array(raw.buffer), I = new Int8Array(raw.buffer), pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), tint = new Uint8Array(n * 4), surf = new Uint8Array(n * 4), part = new Uint8Array(n), mat = new Uint8Array(n)
    for (let i = 0; i < n; i++) { const p = e.paints[raw[i * 12 + 6]]; mat[i] = raw[i * 12 + 6]; for (let a = 0; a < 3; a++) { pos[i * 3 + a] = e.lo[a] + U[i * 6 + a] * e.step; nrm[i * 3 + a] = I[i * 12 + 8 + a] / 126; tint[i * 4 + a] = byte(p[a]) } tint[i * 4 + 3] = raw[i * 12 + 7] + 3; part[i] = I[i * 12 + 11]; surf[i * 4] = byte((KIND[p[7]] ?? 0) / 31); surf[i * 4 + 1] = byte(p[3]); surf[i * 4 + 2] = byte(p[4]); surf[i * 4 + 3] = byte(p[7] === 'glow' ? p[6] / 8 : p[5]) }
    s = { id, e, n, pos, nrm, tint, surf, part, mat, order: e.order.map(o => file.order(o)) }; this.shapes.set(id, s); return s
  }
  blank() { return { pos: new Float32Array(9), nrm: new Float32Array(9), tint: new Uint8Array(12), surf: new Uint8Array(12), joints: new Uint8Array(12), weights: new Uint8Array(12).fill(255), flutter: null, order: [[0, 1, 2], [0, 1, 2], [0, 1, 2]] } }
  // ---- a body and what is laid on it: worked out once for each kind of robot
  body(robot) { const { id } = robot; let b = this.bodies.get(id); if (!b) this.bodies.set(id, b = bodyFrom(id, undressed(robot))); return b }
  piece(robot, id) {
    const e = id === 'suit' ? { slot: 'shirt' } : this.book[id], key = `${robot.id} ${e?.slot === 'shirt' ? 'shirt' : id}`; let p = this.pieces.get(key); if (p !== undefined) return p; const body = this.body(robot); // (all shirts of a body are one shape in other colours)
    if (!e) { this.pieces.set(key, null); return null }
    if (e.slot === 'shirt') { const { books } = robot.kit, few = books.club.file.order(books.club.book.robots[robot.id].few), s = sew(body, undressed(robot), few), n = s.kind.length, tint = new Uint8Array(n * 4), surf = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { tint.fill(s.tone[i] * 255, i * 4, i * 4 + 3); tint[i * 4 + 3] = 240; surf[i * 4] = byte((s.kind[i] ? KIND.trim : KIND.shirt) / 31); surf[i * 4 + 1] = 190 } p = { parts: [{ pos: new Float32Array(s.pos), nrm: new Float32Array(s.nrm), tint, surf, joints: new Uint8Array(s.joints), weights: new Uint8Array(s.weights), flutter: null, order: s.order }], hinges: {} }; this.pieces.set(key, p); return p }
    const list = places(body, id, e); if (!list || !e.at) { this.pieces.set(key, null); return null } const s = this.shape(id), number = name => EXTRA.includes(name) ? 14 + EXTRA.indexOf(name) : name === 'feeler' ? 13 : body.number[name]
    const parts = list.map(place => { const { pos, nrm } = lay(place, s.pos, s.nrm, s.part, s.order), joints = new Uint8Array(s.n * 4), weights = new Uint8Array(s.n * 4), flutter = place.bone === 'body' && /cape/.test(id) || id === 'flag-pole' ? new Float32Array(s.n) : null, star = flutter && starOf(s), sewn = i => (star ? smooth((hypot(s.pos[i * 3] - star[0], s.pos[i * 3 + 1] - star[1], s.pos[i * 3 + 2] - star[2]) - 0.08) / 0.12) : 1); // (cloth is calm around a star that is sewn on it)
     for (let i = 0; i < s.n; i++) { const own = place.part ? [[place.part(s.part[i]), 1]] : place.joint ? place.joint([s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]]) : [[place.bone, 1]]; let left = 255; own.forEach(([b, w], k) => { const v = k === own.length - 1 ? left : byte(w); joints[i * 4 + k] = number(b); weights[i * 4 + k] = v; left -= v }); if (flutter) flutter[i] = id === 'flag-pole' ? (s.part[i] ? clamp((-s.pos[i * 3 + 2] - 0.26) / 0.6, 0, 1) : 0) * sewn(i) * (nrm[i * 3] < 0 ? -1 : 1) : clamp(-s.pos[i * 3 + 1] / 0.85, 0, 1) * 0.6 * sewn(i) * (nrm[i * 3] * pos[i * 3] + nrm[i * 3 + 2] * pos[i * 3 + 2] < 0 ? -1 : 1) } const skip = place.skip && new Set(place.skip), keep = skip ? l => { const out = []; for (let t = 0; t < l.length; t += 3) if (!skip.has(s.e.paints[s.mat[l[t]]][8])) out.push(l[t], l[t + 1], l[t + 2]); return out } : l => l; return { pos, nrm, tint: s.tint, surf: s.surf, joints, weights, flutter, order: s.order.map(l => { const k = keep(l); return place.flip ? turned(k) : k }) } })
    for (const m of more(body, id, e, parts[0])) { const n = m.pos.length / 3, tint = new Uint8Array(n * 4), surf = new Uint8Array(n * 4), joints = new Uint8Array(n * 4), weights = new Uint8Array(n * 4), [r, g, b, rough, metal, coat, , kind] = m.paint; for (let i = 0; i < n; i++) { tint.set([byte(r), byte(g), byte(b), byte(m.air(i))], i * 4); surf.set([byte((KIND[kind] ?? 0) / 31), byte(rough), byte(metal), byte(coat)], i * 4); joints[i * 4] = number(m.bone); weights[i * 4] = 255 } parts.push({ pos: m.pos, nrm: m.nrm, tint, surf, joints, weights, flutter: null, order: m.order }) }
    p = { parts, hinges: hinges(id, list) }; this.pieces.set(key, p); return p
  }
  // everything one body wears in one set of buffers, first all fine triangles, then the middle ones, then the few of far away
  geometry(parts) {
    const n = parts.reduce((s, p) => s + p.pos.length / 3, 0), pos = new Float32Array(n * 3), nrm = new Int8Array(n * 4), tint = new Uint8Array(n * 4), surf = new Uint8Array(n * 4), joints = new Uint8Array(n * 4), weights = new Uint8Array(n * 4), levels = [0, 1, 2].map(l => parts.reduce((s, p) => s + p.order[l].length, 0)), idx = n < 65535 ? new Uint16Array(levels[0] + levels[1] + levels[2]) : new Uint32Array(levels[0] + levels[1] + levels[2]), g = new T.BufferGeometry()
    let at = 0; const to = [0, levels[0], levels[0] + levels[1]]; for (const p of parts) { const k = p.pos.length / 3; pos.set(p.pos, at * 3); tint.set(p.tint, at * 4); surf.set(p.surf, at * 4); if (p.joints) { joints.set(p.joints, at * 4); weights.set(p.weights, at * 4) } for (let i = 0; i < k; i++) { const o = (at + i) * 4; nrm[o] = round(p.nrm[i * 3] * 127); nrm[o + 1] = round(p.nrm[i * 3 + 1] * 127); nrm[o + 2] = round(p.nrm[i * 3 + 2] * 127); if (SOFT.has(round(p.surf[i * 4] / 255 * 31))) surf[o + 3] = 128 + round((p.flutter?.[i] ?? 0) * 127) } for (let l = 0; l < 3; l++) { const list = p.order[l]; for (let i = 0; i < list.length; i++) idx[to[l]++] = list[i] + at } at += k }
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nrm, 4, true)); g.setAttribute('tint', new T.BufferAttribute(tint, 4, true)); g.setAttribute('surf', new T.BufferAttribute(surf, 4, true)); if (parts[0].joints) { g.setAttribute('skinIndex', new T.BufferAttribute(joints, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(weights, 4, true)) } g.setIndex(new T.BufferAttribute(idx, 1)); g.levels = [[0, levels[0]], [levels[0], levels[1]], [levels[0] + levels[1], levels[2]]]; g.setDrawRange(...g.levels[0]); return g
  }
  // ---- on a body
  dress(robot, worn = {}, { suit = null, team = null } = {}) {
    if (!this.ready) return this; const small = player(robot.id), w = Object.fromEntries(Object.entries(worn ?? {}).filter(([, v]) => v).map(([k, v]) => [k, bare(v)])); let d = this.dressed.get(robot)
    const list = SLOTS.map(s => w[s]).filter(id => id && this.book[id]), key = [...list, small && !w.shirt ? 'suit' : ''].join(); if (!d) { d = { robot, key: null, mesh: null, air: null, at: new T.Vector3(), v: new T.Vector3(), back: { x: 0, v: 0 }, side: { x: 0, v: 0 }, neck: { x: 0, v: 0 }, hat: { x: 0, v: 0 }, beat: 0, wing: 0, fresh: true }; this.dressed.set(robot, d) } d.worn = w; d.suit = suit; d.team = team
    if (key !== d.key) { d.key = key; this.sew(d, list, small && !w.shirt) } this.strip(d); this.colour(d); this.shine(d); return this
  }
  undress(robot) { const d = this.dressed.get(robot); if (!d) return; this.off(d); d.worn = {}; this.strip(d); d.air?.removeFromParent(); this.dressed.delete(robot) }
  // feet that are in shoes and hands that are in gloves: the same body with other places (one list for all robots of a kind)
  strip(d) {
    const { robot, worn } = d, { g } = robot.model, feet = !!this.book[worn.feet]?.at, hands = worn.hands === 'keeper-gloves', key = feet || hands ? `tucked ${feet} ${hands}` : ''; if ((d.bare ?? '') === key) return; d.bare = key; if (!key) { robot.mesh.geometry = g; return } let all = this.bare.get(g); if (!all) this.bare.set(g, all = {})
    if (!all[key]) { const body = this.body(robot), pos = body.keep(key, () => new T.BufferAttribute(tucked(body, feet, hands), 3)), b = all[key] = new T.BufferGeometry(); for (const [name, a] of Object.entries(g.attributes)) b.setAttribute(name, name === 'position' ? pos : a); b.setIndex(g.index); b.boundingSphere = g.boundingSphere; b.boundingBox = g.boundingBox } robot.mesh.geometry = all[key]
  }
  off(d) { if (d.mesh) { d.mesh.removeFromParent(); d.mesh.geometry.dispose(); d.mesh.skeleton.dispose(); for (const b of d.more) b.removeFromParent(); d.mesh = null } }
  sew(d, list, suit) {
    this.off(d); const { robot } = d, body = this.body(robot), pieces = [...list, ...(suit ? ['suit'] : [])].map(id => this.pieces.get(`${robot.id} ${id}`) ?? this.piece(robot, id)).filter(Boolean); if (!pieces.length) return
    // the bones of the body, and behind them those that swing
    const hinge = Object.assign({}, ...pieces.map(p => p.hinges)), parent = robot.bone.body, at = body.at.body, more = d.more = [], put = {}; for (const name of EXTRA) { const b = new T.Bone(), h = hinge[name] ?? at, up = name === 'back2' ? 'back1' : name === 'back3' ? 'back2' : null, from = up ? put[up].h : at; b.name = name; b.position.set(h[0] - from[0], h[1] - from[1], h[2] - from[2]); (up ? put[up].b : parent).add(b); put[name] = { b, h }; more.push(b) }
    const rest = [...robot.bones.map((b, i) => i < body.bones.length ? body.at[b.name] : robot.model.root), ...more.map(b => put[b.name].h)], bones = [...robot.bones, ...more], mesh = d.mesh = new T.SkinnedMesh(this.geometry(pieces.flatMap(p => p.parts)), this.paint); mesh.bind(new T.Skeleton(bones, rest.map(([x, y, z]) => new T.Matrix4().makeTranslation(-x, -y, -z))), new T.Matrix4()); mesh.name = 'worn'; mesh.castShadow = true; mesh.layers.mask = robot.mesh.layers.mask; mesh.boundingSphere = new T.Sphere(new T.Vector3(0, robot.model.tall * 0.6, 0), robot.model.tall * 1.25); d.put = put; d.fresh = true; d.level = null; robot.group.add(mesh)
  }
  // light: the aura, and the fire of a jetpack
  shine(d) {
    const { robot, worn } = d, e = this.book[worn.aura], jets = worn.back === 'jetpack', key = e || jets ? `${e?.fx ?? ''} ${jets} ${e?.colour ?? ''}` : null; if (key === (d.lit ?? null)) return; d.lit = key; d.air?.removeFromParent(); d.air = null; if (!key) return
    const small = player(robot.id), m = d.air = new T.Mesh(shape(e?.fx ?? '', jets), this.light), c = new T.Color(e?.colour ?? '#ffffff'); m.name = 'air'; m.renderOrder = 8; m.layers.mask = robot.mesh.layers.mask; m.air = [new T.Vector4(c.r, c.g, c.b, robot.seed * 0.37 % 1), ...Array.from({ length: 4 }, () => new T.Vector4()), small ? new T.Vector4(0.72, 0.86) : new T.Vector4(1, 1)]; if (jets) { const { at } = places(this.body(robot), 'jetpack', this.book.jetpack)[0]; d.jets = [1, -1].map(s => new T.Vector3(...at([0.098 * s, -0.462, -0.13])).sub(V.set(...this.body(robot).at.body))); m.air[4].w = small ? 0.62 : 0.8 } d.push ??= { x: 0.3, v: 0 }; robot.group.add(m)
  }
  // the look of a shirt: the one that was bought, as it is. In a match everybody wears the colours of the team, from far away one must
  // see who is which side: there the bought pattern is drawn in that colour and one beside it, and it has its crest. Who has no shirt has
  // a small quiet pattern of their own.
  colour(d) {
    if (!d.mesh) return; const { worn, suit, team, robot } = d, e = this.book[worn.shirt]?.shirt, main = team?.colour ?? suit?.colour; if (!e && !player(robot.id)) return; const number = suit?.number ?? e?.number ?? 0
    const shirt = main ? e ? { pattern: e.pattern, colours: [main, beside(main), readable(main)], number, crest: 1 } : { pattern: 'plain', colours: [main, suit?.second ?? readable(main), readable(main)], number } : e ? { ...e, number: e.number ?? 0, crest: 1 } : { pattern: 'plain', colours: ['#2f6fd6', '#f4f4f2', '#ffffff'], number }
    d.mesh.shirt = look(shirt, e ? 0 : suit?.seed ?? 0, this.body(robot), d.mesh.shirt)
  }
  // ---- the player that stands for a person: shirt, shorts and socks in the colours of the team, the lights of the helmet in the colour of their own robot
  suit(person, team) {
    const h = hash(person?.id ?? 'nobody'), colour = team?.colour ?? '#2f6fd6', own = person?.colour ?? '#56e3ff', c = new T.Color(colour), hsl = c.getHSL({}, T.SRGBColorSpace), hex = l => '#' + new T.Color().setHSL(hsl.h, hsl.s, clamp(l, 0.06, 0.94), T.SRGBColorSpace).getHexString(T.SRGBColorSpace), light = new T.Color(own).getHSL({}, T.SRGBColorSpace), lamp = '#' + new T.Color().setHSL(light.h, max(light.s, 0.75), clamp(light.l, 0.56, 0.72), T.SRGBColorSpace).getHexString(T.SRGBColorSpace), second = readable(colour), shorts = hex(hsl.l * 0.74)
    return { colour, second, number: h % 98 + 1, seed: (h >>> 8) % 5, own, dress: { '#2f6fd6': colour, '#f4f4f2': second, '#56e3ff': lamp, '#f0c14b': lamp, hips: { '#f4f4f2': shorts }, legs: { '#f4f4f2': shorts, '#2f6fd6': colour } } }
  }
  // ---- by itself. What is worn in pairs lies there as a pair: shoes side by side, gloves with the fingers up
  alone(id, only = null) {
    const key = `alone ${id} ${only ?? ''}`; let g = this.pieces.get(key); if (g) return g; const s = this.shape(id), pair = PAIR[id] ?? PAIR[s.e.slot], parts = (pair ?? [null]).map(at => { const p = at ? lay({ at, flip: at.flip }, s.pos, s.nrm) : s, order = only === null ? s.order : [s.order[only], s.order[only], s.order[only]]; return { pos: p.pos, nrm: p.nrm, tint: s.tint, surf: s.surf, flutter: null, order: at?.flip ? order.map(turned) : order } })
    g = this.geometry(parts); g.computeBoundingBox(); g.computeBoundingSphere(); this.pieces.set(key, g); return g
  }
  make(id) {
    id = bare(id); const e = this.book[id], o = new T.Group(); o.name = id; if (!e?.at) { o.size = new T.Vector3(0.3, 0.3, 0.3); o.middle = new T.Vector3(0, 0.15, 0); return o }
    const own = this.alone(id), g = own.clone(); g.levels = own.levels; const m = new T.Mesh(g, this.paint); m.castShadow = true; m.layers.enable(MOVES); m.name = id; o.add(m); o.mesh = m; o.size = own.boundingBox.getSize(new T.Vector3()); o.middle = own.boundingBox.getCenter(new T.Vector3()); this.made.add(new WeakRef(o)); return o
  }
  // ---- an animal: 'corgi', 'default:turtle' … It breathes, sits, looks around; whoever moves it makes its legs run
  pet(id) {
    id = bare(id); const e = this.book[id]; if (!e?.pet || !e.at) return null; const key = `pet ${id}`; let g = this.pieces.get(key); if (!g) { const s = this.shape(id); g = this.geometry([{ pos: s.pos, nrm: s.nrm, tint: s.tint, surf: s.surf, flutter: null, order: s.order, ...hang(e, s.pos, s.part) }]); this.pieces.set(key, g) } const own = g.clone(); own.levels = g.levels; own.setDrawRange(...g.levels[0])
    const m = new T.SkinnedMesh(own, this.paint); m.castShadow = true; m.layers.enable(MOVES); m.name = id; m.boundingSphere = new T.Sphere(new T.Vector3(0, e.box[1][1] * 0.5, 0), 0.75); const a = new Animal(id, e.pet, e, m, 14 + EXTRA.length); this.zoo.add(new WeakRef(a)); return a
  }
  // ---- in every frame
  update(dt) {
    if (!this.ready) return; this.time += dt; time.value = this.time % 600; const { camera, picture } = this.stage, { height } = picture.renderer.domElement, see = height / 2 / Math.tan(camera.fov * Math.PI / 360) / (picture.renderer.getPixelRatio?.() || 1); W.setFromMatrixPosition(camera.matrixWorld)
    // (was: the level it has. It keeps that a little longer, else somebody who stands just at the limit changes in every breath of the camera)
    const level = (o, tall, was) => { if (this.level !== undefined) return this.level; const px = tall * see / max(0.1, V.setFromMatrixPosition(o.matrixWorld).distanceTo(W)); return px > (was === 0 ? NEAR * 0.9 : NEAR) ? 0 : px > (was < 2 ? FAR * 0.9 : FAR) ? 1 : 2 }
    for (const d of this.dressed.values()) { const { robot, mesh } = d; if (!mesh && !d.air) continue; if (!robot.group.visible) { d.fresh = true; continue } if (mesh) { const l = level(robot.group, 1.7, d.level); if (l !== d.level) { d.level = l; mesh.geometry.setDrawRange(...mesh.geometry.levels[l]) } mesh.layers.mask = robot.mesh.layers.mask; mesh.visible = robot.mesh.visible } this.sway(d, dt); if (d.air) this.burn(d, dt) }
    for (const r of this.made) { const o = r.deref(); if (!o) { this.made.delete(r); continue } if (!o.parent) continue; const l = level(o, 1.7 * o.getWorldScale(V).x, o.level); if (l !== o.level) { o.level = l; o.mesh.geometry.setDrawRange(...o.mesh.geometry.levels[l]) } }
    for (const r of this.zoo) { const a = r.deref(); if (!a) { this.zoo.delete(r); continue } if (!a.group.parent || !a.group.visible) { a.fresh = true; continue } a.update(dt); const l = level(a.group, 1.1 * a.group.getWorldScale(V).x, a.level); if (l !== a.level) { a.level = l; a.mesh.geometry.setDrawRange(...a.mesh.geometry.levels[l]) } }
  }
  // cloth falls behind whoever runs, wings beat when one jumps, a hat hops when one lands. (All places are those of the last picture: to work
  // them out again for so little would cost more than all the rest)
  sway(d, dt) {
    const { robot, put } = d; if (d.fresh) robot.group.updateWorldMatrix(true, true); const m = robot.bone.body.matrixWorld, e = m.elements, size = hypot(e[0], e[1], e[2]) || 1; V.setFromMatrixPosition(m); if (d.fresh || dt <= 0) { d.at.copy(V); d.v.set(0, 0, 0); d.fresh = false } else { const k = 1 - exp(-dt * 14); d.v.x += ((V.x - d.at.x) / dt - d.v.x) * k; d.v.y += ((V.y - d.at.y) / dt - d.v.y) * k; d.v.z += ((V.z - d.at.z) / dt - d.v.z) * k; d.at.copy(V) }
    const vx = (d.v.x * e[0] + d.v.y * e[1] + d.v.z * e[2]) / size, vy = (d.v.x * e[4] + d.v.y * e[5] + d.v.z * e[6]) / size, vz = (d.v.x * e[8] + d.v.y * e[9] + d.v.z * e[10]) / size, t = this.time + robot.seed * 7, w = d.worn; d.rise = vy; if (!put || !d.mesh) return
    // (how far the body leans forward: what hangs hangs down, not along the back)
    const g = robot.group.matrixWorld.elements, lean = atan2(-(g[4] * e[8] + g[5] * e[9] + g[6] * e[10]), g[4] * e[4] + g[5] * e[5] + g[6] * e[6])
    if (w.back === 'cape' || w.back === 'flag-cape') { const back = swing(d.back, clamp(max(0.03, -lean) + clamp(vz, -0.3, 6) * 0.17 + clamp(-vy, -0.6, 7) * 0.13, -0.05, 1.05), dt, 46, 7.5), side = swing(d.side, clamp(-vx * 0.1, -0.4, 0.4), dt, 36, 6), breeze = sin(t * 1.3) * 0.02, over = w.neck && !player(robot.id) ? 0.06 : 0; /* (a cape lies over the roll of a scarf) */ put.back1.b.rotation.set(max(max(0, back) * 0.55 + breeze, over, this.heels(robot, m, put.back1.b.position)), 0, side * 0.4); put.back2.b.rotation.set(max(back, over) * 0.4 + sin(t * 1.3 - 0.8) * 0.025, 0, side * 0.4); put.back3.b.rotation.set(max(back, over) * 0.3 + sin(t * 1.3 - 1.6) * 0.03, 0, side * 0.3) }
    if (w.back === 'wings') { const want = clamp(abs(vy) * 0.8 - 0.4, 0, 1); d.beat += (want - d.beat) * (1 - exp(-dt * (want > d.beat ? 14 : 2.6))); d.wing += dt * mix(1.5, 14, min(1, d.beat * 1.6)); const a = 0.35 + clamp(vz, 0, 5) * 0.06 + sin(d.wing) * mix(0.05, 0.45, d.beat); put.wingR.b.rotation.set(0, a, sin(d.wing + 0.6) * mix(0.02, 0.3, d.beat)); put.wingL.b.rotation.set(0, -a, -sin(d.wing + 0.6) * mix(0.02, 0.3, d.beat)) }
    if (w.back === 'flag-pole') put.flag.b.rotation.set(0, sin(t * 3.1) * 0.24 + swing(d.side, clamp(-vx * 0.16, -0.7, 0.7), dt, 30, 6), sin(t * 6.2 + 1) * 0.04)
    if (w.neck) { const f = swing(d.neck, clamp(-vz * 0.1 + clamp(-vy, -1, 5) * 0.12, -0.5, 0.9), dt, 60, 7), s = clamp(-vx * 0.12, -0.5, 0.5); const hang = -max(f, clamp(lean, -0.02, 1.2)); put.endR.b.rotation.set(hang, 0, s); put.endL.b.rotation.set(hang, 0, s) }
    if (w.hat) { d.hat.v -= clamp((vy - (d.was ?? 0)) / max(dt, 1e-3), -30, 30) * 0.4 * dt; d.was = vy; swing(d.hat, 0, dt, 170, 15); if (d.hat.x < 0) { d.hat.x = 0; d.hat.v = abs(d.hat.v) * 0.25 } else if (d.hat.x > 0.06) { d.hat.x = 0.06; d.hat.v = 0 } put.hat.b.position.y = put.hat.h[1] - this.body(robot).at.body[1] + d.hat.x }
  }
  // how far a cape has to stand off so that no foot comes through it: as far as the line from where it turns to a heel or the tip of a foot
  heels(robot, body, from) {
    const b = this.body(robot); let far = 0; M.copy(body).invert(); for (const s of [1, -1]) { const name = BONE.foot[s], bone = robot.bone[name], at = b.at[name], { lo, hi } = b.foot[s]; for (const [y, z] of [[lo[1] + 0.05, lo[2] - 0.045], [lo[1] - 0.045, hi[2]]]) { V.set(0, y - at[1], z - at[2]).applyMatrix4(bone.matrixWorld).applyMatrix4(M); if (V.y < from.y - 0.05) far = max(far, atan2(from.z - V.z, from.y - V.y)) } } return min(far, 1.3)
  }
  // light knows how its owner moves; a jet breathes as long as one stands, and roars when one leaves the ground
  burn(d, dt) {
    const { robot, air: { air: a, layers } } = d, m = robot.group.matrixWorld, e = m.elements, size = hypot(e[0], e[1], e[2]) || 1; layers.mask = robot.mesh.layers.mask; d.air.visible = robot.mesh.visible; W2.copy(d.v).clampLength(0, 7).multiplyScalar(1 / size / size); a[1].set(W2.x * e[0] + W2.y * e[1] + W2.z * e[2], W2.x * e[4] + W2.y * e[5] + W2.z * e[6], W2.x * e[8] + W2.y * e[9] + W2.z * e[10], 0); if (!d.jets || d.worn.back !== 'jetpack') return
    const t = this.time + robot.seed, want = clamp(0.3 + sin(t * 2.1) * 0.06 + max(0, d.rise) * 0.5 + hypot(d.v.x, d.v.z) * 0.05, 0.22, 1.25); swing(d.push, d.fly ?? want, dt, 90, 14); M.copy(m).invert().multiply(robot.bone.body.matrixWorld); d.jets.forEach((j, i) => { V.copy(j).applyMatrix4(M); a[2 + i].set(V.x, V.y, V.z, max(0.15, d.push.x)) }); const f = M.elements; a[4].set(-f[4], -f[5], -f[6], a[4].w)
  }
}
void Q; void E
