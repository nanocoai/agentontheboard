// The crowd: everybody who is not near enough for a robot with real bones. Each kind of robot and pet is a few meshes that are
// drawn many times. All moves lie in one picture (the matrices of the bones in every frame), and all faces, painted once with
// the formulas of the real ones, in another. One robot is 16 numbers: place, turn, what it does and since when, its room, and the row
// of its own colours (looks/styles.js). Characters of a pack join later (join): each brings its shapes, its picture and its moves along.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, dot, exp, float, floor, fract, int, ivec2, length, max, min, mix, mod, normalize, positionGeometry, positionWorld, pow, smoothstep, step, texture, textureLoad, varying, vec2, vec3, vec4 } from 'three/tsl'
import { four, own, uniform } from '../engine/uniform.js'
import { MOVES, squash } from '../engine/light.js'
import { phone } from '../engine/load.js'
import { HOLDS, drawFace, dyes, looks, painted } from '../engine/robots.js'
import { HELD, PART } from '../looks/parts.js'
import { bench } from './kit.js'
import { FH } from './plan.js'
import { MIRROR } from './many.js'
export const CAST = ['bot-mint', 'bot-blue', 'bot-gold', 'bot-violet', 'bot-coral', 'bot-sky', 'corgi', 'robo-pup'], PETS = 6
// the six, and everybody who joined after the two pets
export const isBot = cast => cast < PETS || cast > PETS + 1
export const MOODS = ['neutral', 'happy', 'joy', 'excited', 'wonder', 'content', 'focus', 'thinking', 'surprised', 'asleep']
const CLIPS = ['idle', 'walk', 'carry', 'sit', 'type', 'stype', 'talk', 'sip', 'wave', 'cheer', 'dance', 'pong', 'pongready', 'hold', 'complain', 'dribble', 'airplane', 'highfive', 'smack', 'run', 'hug', 'throw'], PET = ['idle', 'walk', 'sit', 'jump'], BONES = 13, WIDE = BONES * 3, CELL = 128
// a move made of two: these bones do what b does, all others what a does
export function blend(kit, set, name, a, b, bones) {
  const all = kit.moves[set], A = all[a], B = all[b], names = kit.bones[set].map(x => x.name), n = names.length, turn = A.turn.slice(); for (let f = 0; f < A.frames; f++) names.forEach((x, i) => { if (!bones.includes(x)) return; const g = Math.round(f / (A.frames - 1) * (B.frames - 1)); for (let k = 0; k < 4; k++) turn[(f * n + i) * 4 + k] = B.turn[(g * n + i) * 4 + k] })
  all[name] = { ...A, turn }
}
// ---- all bones of all frames of all moves, of one kind of robot or of several
function poses(kit, ids) {
  const rows = ids.map(id => { const set = kit.moves[kit.models[id].set], o = {}; for (const c of kit.models[id].pet ? PET : CLIPS) o[c] = { long: set[c].long, frames: set[c].frames, from: 0 }; return o }); let total = 0; for (const o of rows) for (const c of Object.values(o)) { c.from = total; total += c.frames }
  const hands = ids.some(id => kit.models[id].held?.length) ? Object.entries(HELD) : [], wide = hands.length ? WIDE + 9 : WIDE, data = new Float32Array(wide * total * 4), q = new T.Quaternion(), L = new T.Matrix4(), H = new T.Matrix4(), one = new T.Vector3(1, 1, 1), at = new T.Vector3(), up = new T.Vector3(0, 1, 0)
  ids.forEach((id, c) => {
    const model = kit.models[id], { bones } = model, order = kit.bones[model.set].map(b => bones.findIndex(x => x.name === b.name)), rest = [], W = bones.map(() => new T.Matrix4()), Q = bones.map(() => new T.Quaternion()), root = bones.findIndex(b => b.name === (model.pet ? 'body' : 'pelvis')), elbow = bones.findIndex(b => b.name === 'cardE'), low = model.low ?? 0
    bones.forEach((b, i) => { rest[i] = b.up < 0 ? b.at.slice() : b.at.map((v, k) => v + rest[b.up][k]) }); model.rest = rest; const put = (M, R, o) => { const e = M.elements; for (let k = 0; k < 3; k++) data.set([e[k], e[4 + k], e[8 + k], e[12 + k] - e[k] * R[0] - e[4 + k] * R[1] - e[8 + k] * R[2]], o + k * 4) }
    for (const [name, r] of Object.entries(rows[c])) { const m = kit.moves[model.set][name], n = order.length, holds = HOLDS.has(name) ? 1 : 1e-3; for (let f = 0; f < m.frames; f++) {
      for (const x of Q) x.identity(); for (let b = 0; b < n; b++) { const o = (f * n + b) * 4; Q[order[b]].set(m.turn[o], m.turn[o + 1], m.turn[o + 2], m.turn[o + 3]).normalize() } if (model.bend && holds === 1) Q[elbow].multiply(q.setFromAxisAngle(up, model.bend))
      bones.forEach((b, i) => { at.set(...(i === root ? [0, 1, 2].map(k => m.pelvis[f * 3 + k] + (k === 1 ? low : 0)) : b.at)); const s = m.press && b.name === 'body' ? m.press[f] : 1; L.compose(at, Q[i], one.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s))); if (b.up < 0) W[i].copy(L); else W[i].multiplyMatrices(W[b.up], L); put(W[i], rest[i], ((r.from + f) * wide + i * 3) * 4) })
      for (const [hand, k] of hands) { const i = bones.findIndex(b => b.name === hand); put(H.copy(W[i]).multiply(L.makeScale(holds, holds, holds)), rest[i], ((r.from + f) * wide + (BONES + k) * 3) * 4) }
    } }
  }); const tex = new T.DataTexture(data, wide, total, T.RGBAFormat, T.FloatType); tex.needsUpdate = true; return { rows, tex, data, wide }
}
// ---- all faces, eyes open and shut. Each kind of face (how it is built, which eyes) is painted once, when the first one has it, and gets a
// place of ten rows (the moods) and two columns. Ink is painted black: everybody's own comes in when the crowd is drawn.
const LOGOS = 16 /* so many logos in a row of their sheet (looks/logo.js) */, max_ = Math.max, ACROSS = 8, CELL_ = phone ? CELL / 2 : CELL
class Faces {
  constructor(renderer) { this.renderer = renderer; this.list = []; this.known = new Map(); this.rows = uniform(1); this.room = 1; this.scene = new T.Scene(); this.eye = new T.OrthographicCamera(); const m = this.paint = new T.NodeMaterial(); m.vertexNode = vec4(positionGeometry.xy, 0, 1); m.side = T.DoubleSide; m.depthTest = m.depthWrite = false; m.fragmentNode = Fn(() => { const { paint, lit } = drawFace(); return vec4(paint.rgb.add(lit.mul(0.3)).mul(paint.a).max(0).sqrt(), paint.a) })(); this.target = this.sheet(1); this.node = texture(this.target.texture) }
  sheet(rows) { const t = new T.RenderTarget(ACROSS * 2 * CELL_, rows * MOODS.length * CELL_, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }); t.texture.anisotropy = 4; return t }
  /** The place of a face. key: what it is called; plate, dye, moods: how it is built (engine/robots.js). */
  of(key, plate, dye, moods) { let i = this.known.get(key); if (i !== undefined) return i; i = this.list.length; this.known.set(key, i); this.list.push({ plate, dye: { ...dye, ink: new T.Vector3(), brow: new T.Vector3() }, moods }); const rows = Math.ceil(this.list.length / ACROSS); if (rows > this.room) { this.room *= 2; const old = this.target; this.target = this.sheet(this.room); this.rows.value = this.room; this.node.value = this.target.texture; this.draw(0); old.dispose() } else if (this.on) this.draw(i); return i }
  // all from the first one on that is new
  draw(from = 0) {
    this.on = true; const { scene, renderer } = this, w = ACROSS * 2, h = MOODS.length * this.room; this.list.slice(from).forEach((f, n) => MOODS.forEach((mood, y) => { for (let shut = 0; shut < 2; shut++) {
      const i = from + n, x = i % ACROSS * 2 + shut, z = Math.floor(i / ACROSS) * MOODS.length + y, X = [x / w * 2 - 1, (x + 1) / w * 2 - 1], Y = [1 - z / h * 2, 1 - (z + 1) / h * 2], g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([X[0], Y[0], 0, X[1], Y[0], 0, X[0], Y[1], 0, X[1], Y[1], 0], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 2, 1, 1, 2, 3])
      const q = new T.Mesh(g, this.paint), l = looks[f.moods?.[mood] ?? mood]; q.frustumCulled = false; q.plate = f.plate; q.dye = f.dye; q.feel = [new T.Vector4(0, 0, shut ? 0 : l[0], shut ? 0 : l[1]), new T.Vector4(l[2], l[3], l[4], l[5]), new T.Vector4(l[6], l[7], l[8], l[9]), new T.Vector4(l[10], l[11], l[12], 0.7)]; scene.add(q)
    } }))
    const was = renderer.getRenderTarget(), clear = renderer.autoClear; renderer.autoClear = from === 0; renderer.setRenderTarget(this.target); renderer.render(scene, this.eye); renderer.setRenderTarget(was); renderer.autoClear = clear; for (const q of [...scene.children]) { q.geometry.dispose(); scene.remove(q) }
  }
}
// ---- the same body with fewer corners: all corners in one cell of a grid that belong together become one
export function coarse(g, order, cell) {
  const { position: P, normal: N, skinIndex: J, skinWeight: W, tint: C, surf: S } = g.attributes, n = P.count, key = new Map(), to = new Int32Array(n).fill(-1), sum = [], used = new Uint8Array(n); for (const i of order) used[i] = 1
  for (let i = 0; i < n; i++) if (used[i]) {
    let j = 0; for (let k = 1; k < 4; k++) if (W.array[i * 4 + k] > W.array[i * 4 + j]) j = k; const bone = J.array[i * 4 + j], thin = bone > 2 ? 0.62 : 1, s = cell * thin, nx = N.array[i * 4], ny = N.array[i * 4 + 1], nz = N.array[i * 4 + 2], side = bone > 2 || cell < 0.08 ? (nx > 0) + 2 * (ny > 0) + 4 * (nz > 0) : (nz > 60) + 2 * (nz < -60), p = [P.getX(i), P.getY(i), P.getZ(i)], id = cell ? [bone, side, C.array[i * 4] >> 4, C.array[i * 4 + 1] >> 4, C.array[i * 4 + 2] >> 4, ...p.map(v => Math.floor(v / s))].join() : i
    let q = key.get(id); if (q === undefined) { q = sum.length; key.set(id, q); sum.push({ p: [0, 0, 0], n: [0, 0, 0], c: 0, i }) } const o = sum[q]; for (let k = 0; k < 3; k++) { o.p[k] += p[k]; o.n[k] += N.array[i * 4 + k] } o.c++; to[i] = q
  }
  const idx = [], seen = new Set(); for (let t = 0; t < order.length; t += 3) { const a = to[order[t]], b = to[order[t + 1]], c = to[order[t + 2]]; if (a === b || b === c || a === c) continue; const id = [a, b, c].sort((x, y) => x - y).join(); if (cell && seen.has(id)) continue; seen.add(id); idx.push(a, b, c) }
  return pack(sum.length, i => { const o = sum[i], l = Math.hypot(...o.n) || 1, w = [0, 1, 2, 3].map(k => [W.array[o.i * 4 + k], J.array[o.i * 4 + k]]).sort((a, b) => b[0] - a[0]); return { p: o.p.map(v => v / o.c), n: o.n.map(v => v / l), j: [w[0][1], w[1][0] ? w[1][1] : w[0][1]], w: w[0][0] / Math.max(1, w[0][0] + w[1][0]), c: [0, 1, 2, 3].map(k => C.array[o.i * 4 + k]), s: [0, 1, 2, 3].map(k => S.array[o.i * 4 + k]), part: N.array[o.i * 4 + 3] } }, idx)
}
// The corners that a list of triangles of a character uses. Near, a corner knows its place in the picture (four bytes instead of its colour);
// far away it has a colour of its own, and `away` says whether that is the shell
function only({ g, away }, order, far) {
  const { position: P, normal: N, skinIndex: J, skinWeight: W, tint: C, surf: S, uv: U } = g.attributes, to = new Map(), from = [], idx = []; for (const i of order) { let q = to.get(i); if (q === undefined) { to.set(i, q = from.length); from.push(i) } idx.push(q) }
  return pack(from.length, q => { const i = from[q], drawn = N.array[i * 4 + 3] >> 4 === PART.picture, u = U.array[i * 2], v = U.array[i * 2 + 1], w = [0, 1, 2, 3].map(k => [W.array[i * 4 + k], J.array[i * 4 + k]]).sort((a, b) => b[0] - a[0]); return { p: [P.getX(i), P.getY(i), P.getZ(i)], n: [0, 1, 2].map(k => N.array[i * 4 + k] / 127), j: [w[0][1], w[1][0] ? w[1][1] : w[0][1]], w: w[0][0] / Math.max(1, w[0][0] + w[1][0]), c: drawn && !far ? [u >> 8, u & 255, v >> 8, v & 255] : [0, 1, 2, 3].map(k => C.array[i * 4 + k]), s: [0, 1, 2, 3].map(k => S.array[i * 4 + k]), part: drawn && far ? away[i] : N.array[i * 4 + 3] } }, idx)
}
export function pack(n, of, idx) {
  const F = new Float32Array(n * 3), B = new Uint8Array(n * 16), I = new Int8Array(B.buffer); for (let i = 0; i < n; i++) { const v = of(i); F.set(v.p, i * 3); for (let k = 0; k < 3; k++) I[i * 16 + k] = Math.round(v.n[k] * 127); I[i * 16 + 3] = v.part ?? 0; B[i * 16 + 4] = v.j[0]; B[i * 16 + 5] = v.j[1]; B[i * 16 + 6] = Math.round(v.w * 255); B.set(v.c, i * 16 + 8); B.set(v.s, i * 16 + 12) }
  const u = new T.InterleavedBuffer(B, 16), s = new T.InterleavedBuffer(I, 16); return { a: { position: new T.BufferAttribute(F, 3), normal: new T.InterleavedBufferAttribute(s, 4, 0, true), bones: new T.InterleavedBufferAttribute(u, 4, 4, true), tint: new T.InterleavedBufferAttribute(u, 4, 8, true), surf: new T.InterleavedBufferAttribute(u, 4, 12, true) }, index: new T.BufferAttribute(n < 65536 ? Uint16Array.from(idx) : Uint32Array.from(idx), 1), count: n, tris: idx.length / 3 }
}
// the part of a body behind the face glows a little, so one sees who looks at you from far away
export function shine(shape, plate, much, more) {
  const P = shape.a.position.array, F = plate.a.position.array, B = shape.a.tint.data.array, N = shape.a.normal, lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < F.length; i++) { lo[i % 3] = Math.min(lo[i % 3], F[i]); hi[i % 3] = Math.max(hi[i % 3], F[i]) } for (let i = 0; i < P.length / 3; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (x < lo[0] - more || x > hi[0] + more || y < lo[1] - more || y > hi[1] + more || z < lo[2] - 0.12 || N.getZ(i) < 0.35) continue; const o = i * 16 + 8; for (let k = 0; k < 3; k++) B[o + k] = Math.round(B[o + k] * 0.45 + [235, 250, 255][k] * 0.55); B[o + 3] = Math.round(much * 255) }
}
// One list of robots and the meshes that are drawn from it: the body, the face, the dark spot under the feet.
export class Lot {
  constructor(shapes, most, name) {
    this.data = new Float32Array(most * 16); this.buffer = new T.InstancedInterleavedBuffer(this.data, 16, 1); this.buffer.setUsage(T.DynamicDrawUsage); this.most = most; this.n = 0
    this.meshes = shapes.map(([shape, material]) => { const g = new T.InstancedBufferGeometry(); for (const [k, v] of Object.entries(shape.a)) g.setAttribute(k, v); g.setIndex(shape.index); for (let i = 0; i < 4; i++) g.setAttribute('at' + i, new T.InterleavedBufferAttribute(this.buffer, 4, i * 4)); g.instanceCount = 0; const m = new T.Mesh(g, material); m.name = name; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; return m })
  }
  begin() { this.n = 0 }
  add(r) { if (this.n < this.most) this.data.set(r, 16 * this.n++) }
  end() { for (const m of this.meshes) { m.visible = this.n > 0; m.geometry.instanceCount = this.n } if (!this.n) return; this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, this.n * 16); this.buffer.needsUpdate = true }
}
export class Crowd {
  constructor(stage) { this.stage = stage; this.time = uniform(0); this.group = new T.Group(); this.group.name = 'crowd'; this.reach = phone ? 0.6 : 1 /* how far the finer shapes go */; this.lots = []; this.tables = []; this.rows = []; this.stuck = new Map(); this.names = CAST; this.free = []; this.shared = {} }
  // most: of everybody together
  build(renderer, most) {
    const { kit } = this.stage; this.most = most; blend(kit, 'office', 'carry', 'walk', 'hold', ['armS', 'armE', 'cardS', 'cardE', 'cards', 'hand', 'body']); const first = CAST.slice(0, PETS + 2), p = poses(kit, first); this.tex = p.tex; first.forEach((id, c) => { this.rows[c] = p.rows[c]; this.tables[c] = { ...p, rows: p.rows[c] } }); this.faces = new Faces(renderer)
    // the colours of those who have their own: a row for each look (looks/styles.js), the first one says "as it is"
    this.styles = Object.assign(new T.DataTexture(new Float32Array(8 * 4 * 1024), 8, 1024, T.RGBAFormat, T.FloatType), { needsUpdate: true })
    this.mats = { near: this.skin(false), far: this.skin(true), face: this.face() }; first.forEach((id, c) => this.kind(id, c)); this.faces.draw()
    { const a = { a: { position: new T.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1]), 3), normal: new T.BufferAttribute(new Int8Array([0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0]), 4, true) }, index: new T.BufferAttribute(new Uint16Array([0, 2, 1, 1, 2, 3]), 1) }; this.spots = new Lot([[a, this.dark()]], most, 'dark spots'); this.spots.meshes[0].renderOrder = 2; this.group.add(this.spots.meshes[0]) }
    this.cargo(this.mats.near, most); return this.group
  }
  // one kind of robot: its body in three sizes, each a list of its own
  kind(id, c) {
    const { kit } = this.stage, m = kit.models[id], { near, far, face } = this.mats, few = !m.pack && kit.books.club.file.order(m.few), [B, C, D] = m.pack ? m.crowd.map((o, i) => only(m, o, i > 0)) : [coarse(m.g, few, 0.024), coarse(m.g, few, m.pet ? 0.03 : 0.062), coarse(m.g, few, m.pet ? 0.07 : 0.15)], f = m.f && this.plate(m), slot = m.f ? this.faces.of(m.faces ?? id, m.plate, dyes(m.colours), m.moods) : 0
    if (f) shine(D, f, 0.6, 0.05); const lot = (shape, mat, withFace, n, name) => new Lot([[shape, mat], ...(withFace && f ? [[f, face]] : [])], n, `${id} ${name}`)
    const most = m.most ?? this.most, l = [lot(B, near, true, 64, 'near'), lot(C, near, true, most, 'middle'), lot(D, far, false, most, 'far')]; l.forEach((x, i) => { const b = x.meshes[0]; if (i < 2) { b.castShadow = true; b.layers.enable(MOVES); for (const q of x.meshes) q.layers.enable(MIRROR) } if (x.meshes[1]) x.meshes[1].renderOrder = 3; for (const q of x.meshes) Object.assign(q, { poses: this.tables[c].tex, picture: m.picture, hue: m.hue, slot }); this.group.add(...x.meshes) }); l.size = [B.tris, C.tris, D.tris]; this.lots[c] = l
  }
  /** A character of a pack joins, or somebody's own model (it is in the kit): gives the number that people have as `cast`. */
  join(id) { let c = CAST.indexOf(id); if (c < 0) { c = this.free.pop() ?? CAST.length; CAST[c] = id } if (this.lots[c]?.length) return c; const { kit } = this.stage, { table } = kit.models[id], p = table ? this.shared[table] ??= poses(kit, [id]) : poses(kit, [id]); this.rows[c] = p.rows[0]; this.tables[c] = { ...p, rows: p.rows[0] }; if (kit.models[id].own) this.lots[c] = [] /* its shapes come when the crowd draws it for the first time, or before (ready) */; else this.kind(id, c); return c }
  ready(id) { const c = CAST.indexOf(id); if (c >= 0 && !this.lots[c]?.length) this.kind(id, c) }
  /** Nobody looks like that any more: its shapes go, and its number is free for the next one. */
  leave(id) {
    const c = CAST.indexOf(id); if (c < PETS + 2) return; const gone = l => { for (const m of l.meshes) { m.removeFromParent(); m.geometry.dispose() } }; for (const l of this.lots[c] ?? []) gone(l); for (const [key, l] of this.stuck) if (key.startsWith(`${c} `)) { gone(l); this.stuck.delete(key) }
    if (!this.stage.kit.models[id]?.table) this.tables[c]?.tex.dispose(); this.lots[c] = []; CAST[c] = `(${c})`; this.free.push(c)
  }
  /** The colours of a look: row 1 to 1023; four colours [red, green, blue, 1 or 0], the place of its face, 0: the one of the body, and that of its logo. */
  style(row, { shell, trim, plate, ink, face = 0, logo = 0 }) { const { data } = this.styles.image, o = row * 32; [shell, trim, plate, ink].forEach((c, i) => data.set(c ? [c.x, c.y, c.z, c.w] : [0, 0, 0, 0], o + i * 4)); data.set([face, 0, 0, 0, max_(0, logo - 1), 0, 0, 0], o + 16); this.styles.needsUpdate = true }
  /** Whoever has a logo: a list for each body, place and size, made for the first one who has it there. sticks: (looks/looks.js) makes the shape */
  sticker(c, at, l) {
    const key = `${c} ${at} ${l}`, had = this.stuck.get(key); if (had) return had; const on = this.lots[c][l].meshes[0], lot = new Lot([[this.sticks(on, this.stage.kit.models[CAST[c]], at, l === 0), this.mats.near]], this.most, `logos ${key}`), m = lot.meshes[0]
    m.layers.mask = on.layers.mask; Object.assign(m, { poses: on.poses, picture: this.sheet }); this.group.add(m); this.stuck.set(key, lot); return lot
  }
  // what they carry: a box of paper, a pile of books, a tray with cups
  cargo(material, most) {
    const make = f => { const k = bench({ level: 1, seed: 4 }); f(k); const { S } = k, n = S.pos.length / 3; return pack(n, i => ({ p: [S.pos[i * 3], S.pos[i * 3 + 1], S.pos[i * 3 + 2]], n: [S.nrm[i * 3], S.nrm[i * 3 + 1], S.nrm[i * 3 + 2]], j: [2, 2], w: 1, c: [0, 1, 2].map(q => Math.round(Math.min(1, Math.max(0, S.col[i * 4 + q])) ** (1 / 2.2) * 255)).concat(0), s: [150, 0, 0, 255] }), S.idx) }, box = (k, x, y, z, w, h, d, c, ry = 0) => k.at({ p: [x, y, z], ry }, () => k.board(w, h, d, k.P('plain', c), { soft: 0.012, keep: true }))
    this.loads = [k => { box(k, 0, 0.62, 0.66, 0.6, 0.3, 0.36, '#c99a63'); box(k, 0, 0.775, 0.66, 0.1, 0.012, 0.37, '#e8d3a4') }, k => { [['#c8473a', 0.05], ['#2f7f86', -0.1], ['#e0ab3f', 0.12], ['#5b4a9c', -0.04], ['#e9e2d2', 0.07]].forEach(([c, r], i) => box(k, 0, 0.5 + i * 0.07, 0.64, 0.42 - i * 0.02, 0.062, 0.3, c, r)) }, k => { box(k, 0, 0.5, 0.66, 0.62, 0.025, 0.38, '#8d5a34'); for (const [x, z, c] of [[-0.2, 0.6, '#f2ede2'], [0, 0.7, '#e2675a'], [0.2, 0.6, '#f2ede2'], [-0.1, 0.76, '#3f8f8a'], [0.12, 0.8, '#f0c24f']]) box(k, x, 0.56, z, 0.085, 0.1, 0.085, c) }].map((f, i) => { const l = new Lot([[make(f), material]], most, 'cargo ' + i); l.meshes[0].layers.enable(MIRROR); l.meshes[0].castShadow = true; l.meshes[0].layers.enable(MOVES); this.group.add(l.meshes[0]); return l })
  }
  // the plate with the face, in the frame of the whole robot
  plate(m) {
    const { position: P, normal: N, uv: U } = m.f.attributes, n = P.count, body = m.bones.findIndex(b => b.name === 'body'), R = m.rest[body], s = pack(n, i => ({ p: [P.getX(i) + R[0], P.getY(i) + R[1], P.getZ(i) + R[2]], n: [N.getX(i), N.getY(i), N.getZ(i)], j: [body, body], w: 1, c: [0, 0, 0, 0], s: [0, 0, 0, 0] }), Array.from(m.f.index.array)), u = new Float32Array(n * 2); for (let i = 0; i < n; i++) { u[i * 2] = U.getX(i); u[i * 2 + 1] = U.getY(i) } delete s.a.tint; delete s.a.surf; s.a.uv = new T.BufferAttribute(u, 2); return s
  }
  // where a corner is in this moment of the move. one: a single bone and no step between two frames, for far away
  moved(one) {
    const table = this.table ??= Object.assign(texture(this.tex), { mergeable: false }).onObjectUpdate(({ object }) => object.poses ?? this.tex)
    const p = vec4(positionGeometry, 1), n = four('normal').xyz, b = attribute('bones', 'vec4'), how = attribute('at2', 'vec4'), frames = mod(how.y, 256), f = fract(this.time.mul(how.w).add(how.z)).mul(frames.sub(1)), i = floor(f), k = f.sub(i), row = (j, y, r) => table.load(ivec2(int(floor(j.mul(255).add(0.5)).mul(3).add(r)), int(how.x.add(y).add(0.5)))), M = j => [0, 1, 2].map(r => one ? row(j, i, r) : mix(row(j, i, r), row(j, i.add(1), r), k)), A = M(b.x), R = one ? A : (B => A.map((a, r) => mix(B[r], a, b.z)))(M(b.y))
    return { p: vec3(dot(R[0], p), dot(R[1], p), dot(R[2], p)), n: normalize(vec3(dot(R[0].xyz, n), dot(R[1].xyz, n), dot(R[2].xyz, n))) }
  }
  // one of the numbers of somebody's look. i: 0 shell, 1 details, 2 plate, 3 ink, 4 the face, 5 the logo
  look(i) { return textureLoad(this.styles, ivec2(int(i), int(floor(attribute('at2', 'vec4').y.div(4096).add(1e-4))))) }
  // the colour of a corner, as in engine/robots.js: its own, or that of the look of whoever it is. drawn: 1 where the picture of a character says it
  paint() {
    const kind = floor(four('normal').w.mul(127).add(0.5)), part = floor(kind.div(16)), raw = attribute('tint', 'vec4'), logo = step(PART.logo - 0.5, part), drawn = step(PART.picture - 0.5, part), has = step(0.5, part), d = this.look(mix(part.sub(1).clamp(0, 2).mul(drawn.oneMinus()), 5, logo)), on = d.a.mul(has)
    const spot = vec2(raw.x.mul(65280).add(raw.y.mul(255)), raw.z.mul(65280).add(raw.w.mul(255))).div(65535)
    return { drawn, colour: mix(vec4(mix(pow(raw.rgb, vec3(2.2)), d.rgb.mul(kind.sub(part.mul(16)).div(10)), on), raw.a), d, drawn), at: mix(spot, vec2(mod(d.x, LOGOS), floor(d.x.div(LOGOS).add(1e-3))).add(spot).div(LOGOS), logo) }
  }
  // more(o, { N }): the same with something laid over it, as in engine/robots.js (the cloth of an outfit)
  skin(one, more = null) {
    const { tower, light } = this.stage, m = new T.NodeMaterial(), q = this.moved(one), v = tower.common(m, null, 'thing', tower.set(q.p, q.n)), paint0 = this.paint(), tint = varying(paint0.colour), surf = varying(attribute('surf', 'vec4')), at = varying(vec3(paint0.at, paint0.drawn)), E = v.E(0); m.shadowSide = T.DoubleSide
    const { white } = this.stage.kit, seen = !one && texture(white, at.xy).onObjectUpdate(({ object }) => object.picture ?? white), none = new T.Vector4(0, 0, 0, 0), hue = own(new T.Vector4(0, 0, 0, 0)).onObjectUpdate(({ object }, self) => { self.value.copy(object.hue ?? none) }); if (seen) seen.mergeable = false
    m.fragmentNode = Fn(() => {
      const P = positionWorld, Q = v.Q, N = normalize(v.N), V = v.V(), paint = (one ? tint.rgb : mix(tint.rgb, painted(seen.rgb, tint, hue), at.z)).mul(0.8).add(0.032).toVar(), ao = surf.w.mul(0.86).add(0.14), cloth = smoothstep(0.7, 0.85, surf.x), see = (R, r) => tower.sees(Q, R, r, v.w, v.tone, v.hallTone), front = light.front.mul(dot(N, V).mul(0.5).add(0.5).clamp())
      const plain = { albedo: paint, normal: N, sheen: mix(vec3(0.1), paint.mul(0.7).add(0.1), cloth) }, o = more ? more(plain, { N }) : plain
      const c = tower.shade({ N: o.normal, V, albedo: o.albedo, rough: surf.x.max(0.2), metal: surf.z, coat: surf.y, coatRough: float(0.1), light: E.add(front).mul(ao).mul(vec3(1, 0.97, 0.98)), sun: tower.sunSeen(Q, v.w, N, true).mul(light.share).mul(smoothstep(0.1, 0.5, surf.w)), sheen: o.sheen, shine: float(0.85), see })
      return tower.finish(c.add(o.albedo.mul(one ? tint.a : tint.a.mul(at.z.oneMinus())).mul(tower.aside.mul(1.6).add(1.7))), P)
    })(); return m
  }
  face() {
    const { tower, light } = this.stage, m = new T.NodeMaterial(), q = this.moved(false), v = tower.common(m, null, 'thing', tower.set(q.p, q.n)), E = v.E(0), how = attribute('at2', 'vec4'), at = varying(attribute('uv', 'vec2')), mood = mod(floor(how.y.div(256).add(1e-3)), 16), shut = step(0.962, fract(this.time.mul(0.31).add(how.z.mul(7.7)).add(how.x)))
    // the ink is that of the look, else that of the body; the place on the sheet too
    const mine = own(0).onObjectUpdate(({ object }, self) => { self.value = object.slot ?? 0 }), other = this.look(4).x, slot = mix(mine, other.sub(1), step(0.5, other)), dye = this.look(3), ink = varying(mix(vec3(0.0123, 0.0176, 0.0331), dye.rgb, dye.a)), corner = varying(vec2(mod(slot, ACROSS).mul(2).add(shut), floor(slot.div(ACROSS).add(1e-3)).mul(MOODS.length).add(mood)))
    Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    m.fragmentNode = Fn(() => { const t = this.faces.node.sample(floor(corner.add(0.5)).add(at).div(vec2(ACROSS * 2, this.faces.rows.mul(MOODS.length)))), seen = t.rgb.mul(t.rgb), black = t.a.sub(max(seen.r, max(seen.g, seen.b))).max(0), N = normalize(v.N), sun = light.sun.mul(tower.sunSeen(v.Q, v.w, N, true)).mul(light.share).mul(dot(N, light.to).clamp()), c = seen.add(ink.mul(black)).div(t.a.max(0.02)).mul(E.add(light.front).add(sun).add(0.1).add(tower.aside.mul(0.5))), out = tower.finish(c, positionWorld); return vec4(out.rgb.mul(t.a), t.a) })(); return m
  }
  dark() {
    const { tower } = this.stage, m = new T.NodeMaterial(), W = tower.set(positionGeometry, attribute('normal', 'vec4').xyz), at = varying(positionGeometry.xz), deep = varying(attribute('at2', 'vec4').x); m.positionNode = W.P; Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    m.fragmentNode = Fn(() => { const r = dot(at, at), foot = at.sub(vec2(0.32, 0.12)), foot2 = at.sub(vec2(-0.32, 0.12)), a = exp(r.mul(-2.6)).mul(0.5).add(exp(dot(foot, foot).mul(-22)).add(exp(dot(foot2, foot2).mul(-22))).mul(0.42)).mul(smoothstep(0.7, 1, r).oneMinus()).mul(deep); return vec4(0, 0, 0, a.min(0.9)) })(); return m
  }
  // ---- what everybody does now. all: people (see people.js)
  // what the body of somebody does. (A move that only the real robots have, like a kick, is not in the table: the crowd stands meanwhile)
  clip(p) { const c = this.rows[p.cast]; return c[p.clip] ?? c.idle }
  record(p) { const clip = this.clip(p), r = p.record ??= new Float32Array(16); r[0] = p.at.x; r[1] = p.at.y; r[2] = p.at.z; r[3] = p.size ?? 1; if (p.lean) { r[4] = p.lean.x; r[5] = p.lean.y; r[6] = p.lean.z; r[7] = p.lean.w } else { r[4] = 0; r[5] = Math.sin(p.turn / 2); r[6] = 0; r[7] = Math.cos(p.turn / 2) } r[8] = clip.from; r[9] = clip.frames + 256 * Math.max(0, MOODS.indexOf(p.mood)) + 4096 * (p.style?.row ?? 0); r[10] = p.phase; r[11] = p.speed / clip.long; r[12] = p.A; r[13] = p.half; r[14] = (p.lift ?? p.floor) * FH; r[15] = p.zone; return r }
  // how far a move is: 0 to 1
  now(p) { const x = this.time.value * p.speed / this.clip(p).long + p.phase; return x - Math.floor(x) }
  since(p, t) { const x = t - this.time.value * p.speed / this.clip(p).long; p.phase = x - Math.floor(x) }
  // where the body of somebody is, as they stand: a matrix in their own frame (for what they wear)
  body(p, out) { const { rows, data, wide } = this.tables[p.cast], clip = rows[p.clip] ?? rows.idle, x = this.time.value * p.speed / clip.long + p.phase, f = (x - Math.floor(x)) * (clip.frames - 1), i = Math.floor(f), k = f - i, o = ((clip.from + i) * wide + 6) * 4, q = o + wide * 4, v = n => data[o + n] + (data[q + n] - data[o + n]) * k; return out.set(v(0), v(1), v(2), v(3), v(4), v(5), v(6), v(7), v(8), v(9), v(10), v(11), 0, 0, 0, 1) }
  // the graphics card counts in steps that grow with the number: once an hour the clock begins again, and everybody goes on where they are
  hour(all) { const t = this.time.value; for (const p of all) { const x = p.phase + t * p.speed / this.clip(p).long; p.phase = x - Math.floor(x) } this.time.value = 0 }
  update(dt, all, camera, show) {
    this.time.value += dt; if (this.time.value > 3600) this.hour(all); for (const l of this.lots) for (const q of l) q.begin(); for (const q of this.extra ?? []) q.begin(); for (const q of this.stuck.values()) q.begin(); this.spots.begin(); for (const l of this.loads) l.begin(); const { tower } = this.stage, c = camera.position, F = tower.frustum, ball = this.ball ??= new T.Sphere(new T.Vector3(), 1.1), bent = tower.bent.value > 1e-4, spot = this.spot ??= new Float32Array(16), k = this.reach; let n = 0; if (!show || !F) { this.end(); return }
    for (const p of all) {
      if (!tower.looks[p.floor]) continue; const o = ball.center; if (bent) { const r = Math.hypot(p.at.x, p.at.z), b = tower.bendNow(Math.atan2(-p.at.z, -p.at.x), r, p.at.y + 0.8, p.A); o.set(b[0], b[1], b[2]) } else { o.set(p.at.x, p.at.y + 0.8, p.at.z); if (tower.apart.value) tower.driftNow(p.lift ?? p.floor, o) } if (!F.intersectsSphere(ball)) continue
      const d = o.distanceTo(c), r = p.robot ? null : this.record(p); if (r) { const l = d < 11 * k ? 0 : d < 38 * k ? 1 : 2; if (!this.lots[p.cast].length) this.kind(CAST[p.cast], p.cast); const suit = this.dressed?.(p, l); (suit ?? this.lots[p.cast][l]).add(r) /* extra, dressed: whoever wears an outfit has other shapes */; if (l < 2 && !suit && p.style?.logo?.cell && this.sticks) this.sticker(p.cast, p.style.logo.at, l).add(r); if (p.load !== undefined && l < 2) this.loads[p.load].add(r); n++ }
      if (d < 45 && !p.lean && !(p.robot && p.robot.blobbed)) { spot.set(r ?? this.record(p)); const h = isBot(p.cast) ? 0.52 : 0.3; spot[3] = h; spot[1] = (p.sits && p.lift === undefined ? p.floor * FH : p.at.y) + 0.008; spot[8] = p.sits ? 0.55 : 1; this.spots.add(spot) }
    }
    this.drawn = n; this.end()
  }
  end() { for (const l of this.lots) for (const q of l) q.end(); for (const q of this.extra ?? []) q.end(); for (const q of this.stuck.values()) q.end(); this.spots.end(); for (const l of this.loads) l.end() }
}
