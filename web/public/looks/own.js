// SPDX-License-Identifier: Apache-2.0
// Own 3D models: somebody's .glb instead of one of the six bodies. A helper beside the page turns the file into one of ours (model.js); here
// it gets its size and direction, its moves, a face if it wants one, and joins the crowd. This file comes with the first such model.
//   take(file)     a file that somebody chose → { id: 'local:m1', base }. Only this page has it, until keep(id) sends it to the office → its id
//   wear(model)    look.model of somebody → the name of its body in the kit, as soon as it is there
// What comes from others is theirs: a model that cannot be read, that takes too long, or for which there is no room any more is not worn. Its
// owner is one of the robots then, in their colours, and the reason stands in the console.
import * as T from 'three/webgpu'
import { geometry, phone } from '../engine/load.js'
import { EYES } from '../engine/robots.js'
import { HAT, shape, unshape } from '../office/fit.js'
import { Wrong } from './glb.js'
import { drape } from './logo.js'
import { BONES, MOST, large } from './model.js'
import { ownId, stands } from './parts.js'
import { humanMoves, toyMoves } from './toy.js'
const { abs, cos, max, min, PI, round, sin } = Math
/** Room for all own models together: how many, and how many bytes on the graphics card. Late: so long (ms) may one of others take, and one of one's own */
export const ROOM = { models: phone ? 12 : 40, bytes: phone ? 40e6 : 160e6, late: 3000, mine: 30_000 }
const SWAP = { hipL: 'hipR', hipR: 'hipL', kneeL: 'kneeR', kneeR: 'kneeL', armS: 'cardS', cardS: 'armS', armE: 'cardE', cardE: 'armE', hand: 'cards', cards: 'hand' }, NAMES = BONES.map(([name]) => name)
class Helper {
  start() { const w = new Worker(new URL('./model-worker.js', import.meta.url), { type: 'module' }), o = { w }; o.ready = new Promise((ok, no) => { const t = setTimeout(() => no(Error('the helper did not start')), 12_000); w.onmessage = ({ data }) => { clearTimeout(t); data.ready ? ok() : no(Error(data.wrong)) }; w.onerror = e => { clearTimeout(t); no(Error(e.message || 'the helper did not start')) } }); return o }
  stop() { this.on?.w.terminate(); this.on = null }
  // one after the other, and none longer than it may
  run(raw, how, late) { const job = (this.line ?? Promise.resolve()).catch(() => {}).then(() => this.one(raw, how, late)); this.line = job; return job }
  async one(raw, how, late) {
    clearTimeout(this.rest); const on = this.on ??= this.start(); try { await on.ready } catch (e) { this.stop(); throw e }
    try { return await new Promise((ok, no) => { const t = setTimeout(() => { this.stop(); no(Object.assign(Error('it takes too long'), { late: true })) }, late); on.w.onmessage = ({ data }) => { clearTimeout(t); if (data.wrong) no(data.plain ? new Wrong(data.wrong) : Error(data.wrong)); else ok(data) }; on.w.onerror = e => { clearTimeout(t); this.stop(); no(Error(e.message || 'the helper stopped')) }; on.w.postMessage({ raw, ...how }) }) } finally { this.rest = setTimeout(() => this.stop(), 15_000) }
  }
}
export class Own {
  constructor(looks) { this.looks = looks; this.stage = looks.stage; this.helper = new Helper(); this.bases = new Map(); this.bad = new Set(); this.slow = new Set(); this.made = 0 }
  /** A file from this computer. Throws `Wrong` with a sentence for whoever dropped it. */
  async take(file) {
    if (file.size > MOST.bytes) throw new Wrong(`This file has ${round(file.size / 1048576)} MB. ${MOST.bytes / 1048576} MB is the most: smaller pictures in it would help.`)
    let got; try { got = await this.helper.run(new Uint8Array(await file.arrayBuffer()), { keep: true, side: phone ? 512 : MOST.side }, ROOM.mine) } catch (e) { if (e instanceof Wrong) throw e; console.warn('looks: a model did not work:', e); throw new Wrong('This model did not work here. Fewer triangles or smaller pictures would help.') } const id = `local:m${++this.made}`; this.bases.set(id, { ...got, id }); return { id, base: got.base }
  }
  /** One that was only tried on becomes a file of the office → its id. The one of the answer counts: the office writes the file once more. */
  async keep(id) { const o = this.bases.get(id); if (!id?.startsWith('local:') || !o) return id; const { id: name } = await this.stage.link.upload(new Blob([o.file], { type: 'model/gltf-binary' }), 'model/gltf-binary'); this.bases.set(name, { ...o, id: name }); return name }
  async base(id) {
    const had = this.bases.get(id); if (had) return had.base; if (this.bad.has(id) || id.startsWith('local:')) return null
    try { const blob = await this.stage.link.file(id); if (!blob) return null; const { base } = await this.helper.run(new Uint8Array(await blob.arrayBuffer()), { side: phone ? 256 : 512 }, ROOM.late); this.bases.set(id, { base, id }); return base } catch (e) { this.bad.add(id); if (e.late && !this.slow.has(id)) { this.slow.add(id); setTimeout(() => this.bad.delete(id), 60_000) } /* (perhaps only this computer was busy: once more, later) */ console.warn(`looks: a 3D model is not worn (${id}):`, e.message); return null }
  }
  get size() { let n = 0; for (const { base } of this.bases.values()) n += base.count * 96 + (base.picture ? base.picture.width * base.picture.height * 5.4 : 0); return n }
  /** Its body joins the crowd → its name in the kit, or null. */
  async wear(model) {
    const id = ownId(model), { people, kit } = this.stage; if (kit.models[id]) return id; const base = await this.base(model.file); if (!base) return null; if (kit.models[id]) return id
    try { const m = this.build(base, model); kit.models[id] = m; shape(id, m.fit); people.crowd.join(id); return id } catch (e) { delete kit.models[id]; unshape(id); this.bad.add(model.file); console.warn(`looks: a 3D model is not worn (${model.file}):`, e.message); return null }
  }
  /** One that was only tried on goes: its body as soon as nobody has it, its numbers at once. */
  forget(id) { const o = this.bases.get(id); if (!o) return; for (const k of Object.keys(this.stage.kit.models)) if (k.startsWith(`own ${id} `)) this.drop(k); o.base.map?.dispose(); this.bases.delete(id) }
  /** Where a face of ours would sit well on it: [x, y, z, size], where it is flat and wide in front, and rather high. */
  brow(base, model) {
    const { tall = base.tall, turn } = stands(model), k = large(base, tall), a = base.kind === 'toy' ? turn * PI / 4 : turn ? PI : 0, c = cos(a), s = sin(a), P = Float32Array.from(base.pos); for (let i = 0; i < P.length; i += 3) { const x = P[i], z = P[i + 2]; P[i] = (x * c + z * s) * k; P[i + 1] *= k; P[i + 2] = (z * c - x * s) * k } const deep = (x, y) => { let d = -9; for (let t = 0; t < base.middle.length; t += 3) { const [i, j, l] = [base.middle[t] * 3, base.middle[t + 1] * 3, base.middle[t + 2] * 3], ax = P[i] - x, ay = P[i + 1] - y, bx = P[j] - x, by = P[j + 1] - y, cx = P[l] - x, cy = P[l + 1] - y, u = bx * cy - cx * by, v = cx * ay - ax * cy, w = ax * by - bx * ay, sum = u + v + w; if (sum <= 1e-12 || u < 0 || v < 0 || w < 0) continue; d = max(d, (u * P[i + 2] + v * P[j + 2] + w * P[l + 2]) / sum) } return d }
    let best = [0, tall * 0.65, 0, 0.36], most = -1e9; for (const size of [0.5, 0.42, 0.34, 0.26]) for (let q = 0.42; q < 0.9; q += 0.06) { const y = tall * q, r = size * 0.36, l = [[0, 0], [-r, 0], [r, 0], [0, r], [0, -r], [-r * 0.7, r * 0.7], [r * 0.7, r * 0.7], [-r * 0.7, -r * 0.7], [r * 0.7, -r * 0.7]].map(([x, d]) => deep(x, y + d)), on = l.filter(d => d > -8), mid = on.reduce((n, d) => n + d, 0) / (on.length || 1), rough = on.reduce((n, d) => n + abs(d - mid), 0) / (on.length || 1), uneven = [[-0.16, 0.08, 0.085], [0.16, 0.08, 0.085], [0, -0.14, 0.09]].reduce((sum, [x, u, w]) => { const d = [[0, 0], [w, 0], [-w, 0], [0, w], [0, -w]].map(([a, b]) => deep((x + a) * size, y + (u + b) * size)); return sum + min(0.5, max(...d) - min(...d)) }, 0) /* each eye and the mouth on something even: what lies between them may be a beak */, score = on.length * 0.5 - (9 - on.length) * 1.5 - rough / size * 6 - uneven / size * 14 + size * 5 + q * 2.5; if (score > most) { most = score; best = [0, y, mid, size] } } return best.map(v => round(v * 1000) / 1000)
  }
  /** Nobody wears it any more: its shapes go. file: its numbers and its picture too. */
  drop(id, file = null) {
    const { people, kit } = this.stage, m = kit.models[id]; if (m) { if (people.all.some(p => CASTS(people)[p.cast] === id) || people.me?.robot.id === id) return false; people.crowd.leave(id); people.let(id); for (const g of [m.g, m.f]) g?.dispose(); delete kit.models[id]; unshape(id) }
    if (file) { const o = this.bases.get(file); if (o) { o.base.map?.dispose(); o.base.picture?.close?.(); this.bases.delete(file) } } return true
  }
  // ---- one of ours: as tall as one likes, looking where it should, on the ground or over it
  build(base, model) {
    const { kit } = this.stage, { tall = base.tall, turn, lift, face } = stands(model), folk = base.kind !== 'toy', k = large(base, tall), half = folk && turn > 2 && turn < 6, a = folk ? (half ? PI : 0) : turn * PI / 4, c = cos(a), s = sin(a), n = base.count, pos = new Float32Array(n * 3), nrm = base.nrm.slice(), spin = ([x, y, z]) => [x * c + z * s, y, z * c - x * s]
    for (let i = 0; i < n; i++) { const [x, y, z] = spin([base.pos[i * 3], base.pos[i * 3 + 1], base.pos[i * 3 + 2]]); pos[i * 3] = x * k; pos[i * 3 + 1] = y * k + lift; pos[i * 3 + 2] = z * k; if (a) { const d = spin([nrm[i * 4], nrm[i * 4 + 1], nrm[i * 4 + 2]]); for (let j = 0; j < 3; j++) nrm[i * 4 + j] = round(d[j]) } }
    // (whoever is turned round has the other arm on the left)
    const other = NAMES.map(b => NAMES.indexOf(half ? SWAP[b] ?? b : b)), jnt = half ? base.jnt.map(j => other[j]) : base.jnt, bones = base.bones.map((_, i) => { const b = base.bones[other[i]], at = spin(b.at).map(v => v * (folk ? k : 1)); return { name: NAMES[i], up: BONES[i][1], at: folk && NAMES[i] === 'pelvis' ? [at[0], at[1] + lift, at[2]] : folk ? at : ['armS', 'cardS'].includes(NAMES[i]) ? [b.at[0] * k, b.at[1], 0] : b.at } })
    const rest = []; bones.forEach((b, i) => { rest[i] = b.up < 0 ? b.at.slice() : b.at.map((v, j) => v + rest[b.up][j]) }); const list = o => n < 65536 ? Uint16Array.from(o) : o, g = geometry({ position: [pos, 3], normal: [nrm, 4, true], skinIndex: [jnt, 4], skinWeight: [base.wgt, 4, true], tint: [base.tint, 4, true], surf: [base.surf, 4, true], uv: [base.uv, 2, true] }, list(base.order)), top = head(pos, base.middle), high = tall + lift
    g.boundingSphere = new T.Sphere(new T.Vector3(0, high * 0.5, 0), max(high, 1) * 0.95)
    if (base.picture) base.map ??= Object.assign(new T.Texture(base.picture), { flipY: false, colorSpace: T.SRGBColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: phone ? 2 : 8, needsUpdate: true })
    // its face: the one that the character kit gave it, or ours, laid on it like a sticker
    let f = null; if (base.face) f = geometry({ position: [base.face.pos.map(v => v * k), 3], normal: [base.face.nrm, 4, true], uv: [base.face.uv, 2, true] }, list(base.face.idx)); else if (face) { const [x, y, z, size] = face, q = drape({ P: pos, I: base.order }, { at: [x, y, z], to: [0, 0, 1], r: size / 2 }, { rings: 10, sides: 40, lift: 0.006 }), o = rest[2]; f = geometry({ position: [Float32Array.from(q.pos, (v, i) => v - o[i % 3]), 3], normal: [Int8Array.from({ length: q.nrm.length / 3 * 4 }, (_, i) => i % 4 === 3 ? 0 : round(q.nrm[(i >> 2) * 3 + i % 4] * 127)), 4, true], uv: [Uint16Array.from(q.uv, v => round(min(1, max(0, v)) * 65535)), 2, true] }, Uint16Array.from(q.idx)) }
    let ground = null; if (f) { const [x, y, , size] = base.face ? [rest[2][0], rest[2][1] + mean(base.face.pos, 1) * k, 0, 0.5] : face, sum = [0, 0, 0, 0]; for (let t = 0, o = base.order; t < o.length; t += 3) { const [i, j, l] = [o[t], o[t + 1], o[t + 2]], cx = (pos[i * 3] + pos[j * 3] + pos[l * 3]) / 3 - x, cy = (pos[i * 3 + 1] + pos[j * 3 + 1] + pos[l * 3 + 1]) / 3 - y; if (nrm[i * 4 + 2] < 30 || abs(cx) > size * 0.4 || abs(cy) > size * 0.4) continue; const area = abs((pos[j * 3] - pos[i * 3]) * (pos[l * 3 + 1] - pos[i * 3 + 1]) - (pos[l * 3] - pos[i * 3]) * (pos[j * 3 + 1] - pos[i * 3 + 1])); for (let q = 0; q < 3; q++) sum[q] += (base.tint[i * 4 + q] + base.tint[j * 4 + q] + base.tint[l * 4 + q]) / 3 * area; sum[3] += area } if (sum[3]) ground = `#${sum.slice(0, 3).map(v => round(v / sum[3]).toString(16).padStart(2, '0')).join('')}` }
    // toys share their moves; whoever has legs gets hips of the right height
    const names = kit.bones.office.map(b => b.name), leg = (i, j) => Math.hypot(...bones[j].at) || 0.17; let set = 'office', low = 0; if (base.kind === 'toy') { set = 'toy'; kit.moves.toy ??= toyMoves(kit.moves.office, names) } else if (base.kind === 'human') { set = `own ${this.sets = (this.sets ?? 0) + 1}`; const thigh = leg(3, 4), shin = max(0.05, rest[4][1] - lift - foot(pos, jnt, base.wgt)); kit.moves[set] = humanMoves(kit.moves.office, names, { hipL: bones[3].at, hipR: bones[5].at, thigh, shin }, under(pos, jnt, base.wgt, rest) - lift) } else low = bones[1].at[1] - 0.3432
    kit.bones[set] ??= kit.bones.office
    // how near its portrait goes (portrait.js): a toy is in it as a whole, somebody with legs from the hips up
    let wide = 0, low_ = Infinity; for (let i = 0; i < n; i++) { wide = max(wide, abs(pos[i * 3]), abs(pos[i * 3 + 2]) * 0.8); low_ = min(low_, pos[i * 3 + 1]) }
    const frame = folk ? [rest[1][1] + (high - rest[1][1]) * 0.54, (high - rest[1][1]) * 1.2] : [(low_ + high) / 2, max((high - low_) * 1.1, wide * 2.16)]
    return { bones, rest, frame, ground, tall: high, g, f, plate: EYES.oval, lined: false, root: [top.x, top.y, top.z], picture: base.map ?? null, hue: null, material: kit.plain, set, low, away: new Uint8Array(n), crowd: [base.close, base.middle, base.far], pack: true, own: true, table: base.kind === 'toy' ? 'toy' : null, faces: 'own', most: 64, colours: { ink: '#1d2433', lip: '#5a1d2a', tongue: '#ee7a8a' }, fit: top.fit, top }
  }
}
const CASTS = people => people.crowd.names, mean = (P, j) => { let s = 0; for (let i = j; i < P.length; i += 3) s += P[i]; return s / (P.length / 3) }
// how far under the hips somebody is who sits, and where the feet end
function under(pos, J, W, rest) { let low = 0.05; const y0 = rest[3][1], y1 = rest[4][1]; for (let i = 0; i < pos.length / 3; i++) { if (W[i * 4] < 150 || J[i * 4] !== 3 && J[i * 4] !== 5) continue; const t = (y0 - pos[i * 3 + 1]) / max(0.05, y0 - y1); if (t > 0.25 && t < 0.75) low = max(low, rest[3][2] - pos[i * 3 + 2]) } return min(0.2, low) }
function foot(pos, J, W) { let low = Infinity; for (let i = 0; i < pos.length / 3; i++) if (W[i * 4] > 120 && (J[i * 4] === 4 || J[i * 4] === 6)) low = min(low, pos[i * 3 + 1]); return Number.isFinite(low) ? low : 0 }
// ---- its head, wherever it is: the highest place that is wide enough for a hat. And its outline, for whoever stands beside it
function head(P, I) {
  const cut = (y, x0 = 0, z0 = 0, far = 9) => { const r = [9, 9, -9, -9]; for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e] * 3, b = I[t + (e + 1) % 3] * 3, p = P[a + 1], q = P[b + 1]; if (p > y === q > y) continue; const k = (y - p) / (q - p), x = P[a] + (P[b] - P[a]) * k, z = P[a + 2] + (P[b + 2] - P[a + 2]) * k; if (abs(x - x0) > far || abs(z - z0) > far) continue; r[0] = min(r[0], x); r[1] = min(r[1], z); r[2] = max(r[2], x); r[3] = max(r[3], z) } return r[2] < r[0] ? null : { x: (r[0] + r[2]) / 2, z: (r[1] + r[3]) / 2, w: (r[2] - r[0]) / 2, d: (r[3] - r[1]) / 2 } }
  let high = -9; for (const i of I) high = max(high, P[i * 3 + 1]); let y = high - 0.012, c = null; for (; y > high * 0.45; y -= 0.02) { c = cut(y); if (c && c.w > 0.07 && c.d > 0.07) break } if (!c) c = { x: 0, z: 0, w: 0.2, d: 0.2 }
  // a hat goes over a head that fits into it; on what is wider (a roof, a box) it stands, a size larger than on us
  const hats = {}; for (const [name, tall, back, side] of [['cap', 1.3, 0.08, 0], ['beanie', 1.2, 0.08, 0], ['crown', 1.35, 0.05, 0.1], ['top-hat', 1.3, 0.04, 0.1], ['wizard-hat', 1.3, 0.05, 0]]) { const [inner, deep] = HAT[name]; let at = y - deep * tall * 0.85, s = cut(at, c.x, c.z, 0.42); if (!s || s.w > 0.36 || s.d > 0.36) { at = y - 0.012; s = { ...c, w: min(c.w, 0.3), d: min(c.d, 0.3) } } hats[name] = [at, tall, back, side, [max(0.45, (s.w + 0.014) / inner), max(0.45, (s.d + 0.014) / inner)], [s.x, s.z]] }
  const wide = Array.from({ length: 22 }, (_, i) => { const s = cut(0.45 + i * 0.05); return s ? [max(0.02, abs(s.x) + s.w), max(0.02, abs(s.z) + s.d)] : [0.02, 0.02] }); return { x: c.x, y: high, z: c.z, fit: { body: [wide.map(w => w[0]), wide.map(w => w[1]), 2], hats } }
}
