// SPDX-License-Identifier: Apache-2.0
// Makes .glb files for the tests of own 3D models (own-model.test.mjs): boxes, a person of boxes with bones, a picture, and files that lie.
import { deflateSync } from 'node:zlib'
import { BONES } from '../public/looks/model.js'
const four = (b, fill = 0) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, fill)])
/** A .glb from its index and the bytes that belong to it. */
export function glb(doc, data = Buffer.alloc(0)) {
  const parts = [[four(Buffer.from(typeof doc === 'string' ? doc : JSON.stringify(doc)), 0x20), 0x4e4f534a], ...(data.length ? [[four(data), 0x004e4942]] : [])].map(([b, kind]) => { const h = Buffer.alloc(8); h.writeUInt32LE(b.length, 0); h.writeUInt32LE(kind, 4); return Buffer.concat([h, b]) }), head = Buffer.alloc(12)
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + parts.reduce((n, b) => n + b.length, 0), 8); return new Uint8Array(Buffer.concat([head, ...parts]))
}
const KIND = { VEC3: 3, VEC2: 2, VEC4: 4, SCALAR: 1, MAT4: 16 }, WIDE = new Map([[Float32Array, 5126], [Uint32Array, 5125], [Uint16Array, 5123], [Uint8Array, 5121]])
/** Collects lists of numbers and gives them their places in the file. */
export class Maker {
  constructor() { this.bytes = []; this.at = 0; this.doc = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [] } }
  raw(b) { const q = four(Buffer.from(b.buffer ?? b, b.byteOffset ?? 0, b.byteLength)); this.doc.bufferViews.push({ buffer: 0, byteOffset: this.at, byteLength: b.byteLength }); this.bytes.push(q); this.at += q.length; return this.doc.bufferViews.length - 1 }
  list(numbers, type) { const bufferView = this.raw(numbers); this.doc.accessors.push({ bufferView, componentType: WIDE.get(numbers.constructor), count: numbers.length / KIND[type], type }); return this.doc.accessors.length - 1 }
  file() { return glb({ ...this.doc, buffers: [{ byteLength: this.at }] }, Buffer.concat(this.bytes)) }
}
const SIDES = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]
/** The corners of a box: 24, each side with its own. */
export function box([w, h, d], [x, y, z] = [0, 0, 0]) {
  const pos = [], nrm = [], uv = [], idx = [], half = [w / 2, h / 2, d / 2], mid = [x, y, z]
  for (const [axis, sign] of SIDES) { const [u, v] = [(axis + 1) % 3, (axis + 2) % 3], from = pos.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[axis] = sign * half[axis]; p[u] = a * half[u]; p[v] = b * half[v]; n[axis] = sign; pos.push(...p.map((q, i) => q + mid[i])); nrm.push(...n); uv.push((a + 1) / 2, (1 - b) / 2) } idx.push(...(sign > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(i => i + from)) }
  return { pos, nrm, uv, idx }
}
const joined = list => list.reduce((all, b) => { const from = all.pos.length / 3; all.pos.push(...b.pos); all.nrm.push(...b.nrm); all.uv.push(...b.uv); all.idx.push(...b.idx.map(i => i + from)); return all }, { pos: [], nrm: [], uv: [], idx: [] })
/** Boxes: [{ size, at, colour }], each colour one material. more(maker): changes whatever one likes before it is written. */
export function boxes(list, more = () => {}) {
  const m = new Maker(); m.doc.materials = list.map(b => ({ pbrMetallicRoughness: { baseColorFactor: [...(b.colour ?? [0.8, 0.8, 0.8]), 1], metallicFactor: 0, roughnessFactor: 0.6 } }))
  m.doc.meshes = [{ primitives: list.map((b, i) => { const q = box(b.size, b.at); return { attributes: { POSITION: m.list(Float32Array.from(q.pos), 'VEC3'), NORMAL: m.list(Float32Array.from(q.nrm), 'VEC3'), TEXCOORD_0: m.list(Float32Array.from(q.uv), 'VEC2') }, indices: m.list(Uint16Array.from(q.idx), 'SCALAR'), material: i } }) }]; m.doc.nodes = [{ mesh: 0, name: 'Boxes' }]; m.doc.scenes[0].nodes = [0]; more(m); return m.file()
}
/** A PNG of one's own: paint(x, y) → [red, green, blue, how solid], 0 to 255. */
export function png(w, h, paint) {
  const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0) } return ~c >>> 0 }, part = (name, b) => { const n = Buffer.alloc(4), body = Buffer.concat([Buffer.from(name), b]), end = Buffer.alloc(4); n.writeUInt32BE(b.length); end.writeUInt32BE(crc(body)); return Buffer.concat([n, body, end]) }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 6, 0, 0, 0], 8); const rows = Buffer.alloc(h * (w * 4 + 1)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rows.set(paint(x, y), y * (w * 4 + 1) + 1 + x * 4)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), part('IHDR', head), part('IDAT', deflateSync(rows)), part('IEND', Buffer.alloc(0))])
}
/** How programs call the bones of a person: hips, spine, head, then for the left and the right side: arm, elbow, hand, leg, knee, foot, toes. */
export const CALLED = {
  mixamo: ['mixamorig:Hips', 'mixamorig:Spine', 'mixamorig:Head', ...['Left', 'Right'].flatMap(s => ['Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'].map(n => `mixamorig:${s}${n}`))],
  vrm: ['J_Bip_C_Hips', 'J_Bip_C_Spine', 'J_Bip_C_Head', ...['L', 'R'].flatMap(s => ['UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot', 'ToeBase'].map(n => `J_Bip_${s}_${n}`))],
  blender: ['hips', 'spine', 'head', ...['L', 'R'].flatMap(s => ['upper_arm', 'forearm', 'hand', 'thigh', 'shin', 'foot', 'toe'].map(n => `${n}.${s}`))],
  unreal: ['pelvis', 'spine_01', 'head', ...['l', 'r'].flatMap(s => ['upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball'].map(n => `${n}_${s}`))]
}
/** A person of boxes, 1.8 m tall. arms: how far they hang, in degrees (0: straight out, 45, 80). back: looks at -z. size: in what unit it is (100: centimetres). skin: colours and a picture */
export function person({ names = 'mixamo', arms = 0, back = false, size = 1, picture = null } = {}) {
  const m = new Maker(), N = CALLED[names], a = arms * Math.PI / 180, out = (s, x, from) => [s * (0.2 + Math.cos(a) * x), 1.45 - Math.sin(a) * x, from ?? 0], J = [[0, 0.95, 0], [0, 1.15, 0], [0, 1.55, 0]], up = [-1, 0, 1], parts = [[[0.34, 0.2, 0.2], [0, 0.98, 0], 0, 0], [[0.38, 0.45, 0.22], [0, 1.3, 0], 1, 1], [[0.24, 0.27, 0.24], [0, 1.665, 0.01], 2, 2]]
  for (const s of [1, -1]) { const at = J.length; J.push(out(s, 0), out(s, 0.28), out(s, 0.54), [s * 0.1, 0.9, 0], [s * 0.1, 0.5, 0.01], [s * 0.1, 0.09, 0], [s * 0.1, 0.03, 0.14]); up.push(1, at, at + 1, 0, at + 3, at + 4, at + 5)
    for (let k = 0; k < 9; k++) { const x = 0.02 + k * 0.07; parts.push([[0.075, 0.075, 0.075], out(s, x), at + (x < 0.27 ? 0 : x < 0.53 ? 1 : 2), k > 6 ? 2 : 1]) } parts.push([[0.14, 0.38, 0.15], [s * 0.1, 0.7, 0], at + 3, 0], [[0.12, 0.38, 0.13], [s * 0.1, 0.3, 0], at + 4, 0], [[0.11, 0.09, 0.26], [s * 0.1, 0.045, 0.06], at + 5, 3]) }
  const turn = ([x, y, z]) => (back ? [-x, y, -z] : [x, y, z]).map(v => v * size), P = J.map(turn), colours = [[0.13, 0.2, 0.42], [0.85, 0.35, 0.2], [0.95, 0.76, 0.6], [0.15, 0.12, 0.12]]
  m.doc.nodes = P.map((p, i) => { const o = up[i] < 0 ? [0, 0, 0] : P[up[i]], kids = up.flatMap((u, k) => u === i ? [k] : []); return { name: N[i], translation: p.map((v, k) => v - o[k]), ...(kids.length && { children: kids }) } }); const body = P.length; m.doc.nodes.push({ mesh: 0, skin: 0, name: 'Body' }); m.doc.scenes[0].nodes = [0, body]
  m.doc.skins = [{ joints: P.map((_, i) => i), skeleton: 0, inverseBindMatrices: m.list(Float32Array.from(P.flatMap(([x, y, z]) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1])), 'MAT4') }]
  if (picture) { m.doc.images = [{ bufferView: m.raw(picture), mimeType: 'image/png' }]; m.doc.textures = [{ source: 0 }] } m.doc.materials = colours.map((c, i) => ({ pbrMetallicRoughness: { baseColorFactor: [...(picture && i === 1 ? [1, 1, 1] : c), 1], metallicFactor: 0, roughnessFactor: 0.7, ...(picture && i === 1 && { baseColorTexture: { index: 0 } }) } }))
  m.doc.meshes = [{ primitives: colours.map((_, c) => { const mine = parts.filter(p => p[3] === c), q = joined(mine.map(([s, at]) => box(s, at))), n = q.pos.length / 3, jnt = new Uint8Array(n * 4), wgt = new Float32Array(n * 4); for (let i = 0; i < n; i++) { jnt[i * 4] = mine[Math.floor(i / 24)][2]; wgt[i * 4] = 1 } const both = l => Float32Array.from({ length: l.length }, (_, i) => turn(l.slice(i - i % 3, i - i % 3 + 3))[i % 3]); return { attributes: { POSITION: m.list(both(q.pos), 'VEC3'), NORMAL: m.list(Float32Array.from(both(q.nrm), v => v / size), 'VEC3'), TEXCOORD_0: m.list(Float32Array.from(q.uv), 'VEC2'), JOINTS_0: m.list(jnt, 'VEC4'), WEIGHTS_0: m.list(wgt, 'VEC4') }, indices: m.list(Uint16Array.from(q.idx), 'SCALAR'), material: c } }) }]; return m.file()
}
/** A figure of boxes with the bones of the office. away: how far out its shoulders are (m); tied: so many small triangles that hang on both hands and on the body; plate: its face, { n: triangles, wide, z, side: how large one is }; weight: what a corner says of its bone; bare: its directions are none */
export function figure({ away = 0.25, tied = 0, plate = null, weight = 1, bare = false, name = 'Body' } = {}) {
  const m = new Maker(), home = { pelvis: [0, 0.34, 0], body: [0, 0.1, 0], hipL: [-0.1, 0, 0], hipR: [0.1, 0, 0], kneeL: [0, -0.17, 0], kneeR: [0, -0.17, 0], armS: [away, 0.4, 0], armE: [0.15, 0, 0], hand: [0.1, 0, 0], cardS: [-away, 0.4, 0], cardE: [-0.15, 0, 0], cards: [-0.1, 0, 0] }, no = name => BONES.findIndex(b => b[0] === name), P = []; BONES.forEach(([name, up], i) => { P[i] = (home[name] ?? [0, 0, 0]).map((v, k) => v + (up < 0 ? 0 : P[up][k])) })
  const parts = [['body', [0.4, 0.9, 0.4], [0, 0.85, 0]], ['kneeL', [0.12, 0.3, 0.2], [-0.1, 0.15, 0]], ['kneeR', [0.12, 0.3, 0.2], [0.1, 0.15, 0]], ...(away < 1 ? [['hand', [0.3, 0.12, 0.12], [0.35, 0.84, 0]], ['cards', [0.3, 0.12, 0.12], [-0.35, 0.84, 0]]] : [])], q = joined(parts.map(([, size, at]) => box(size, at))), jnt = parts.flatMap(([bone]) => Array.from({ length: 24 }, () => [no(bone), 0, 0, 0]).flat())
  for (let t = 0; t < tied; t++) { const a = t * 2.4, y = 0.5 + (t % 97) / 97 * 0.7, x = Math.cos(a) * 0.2, z = Math.sin(a) * 0.2, from = q.pos.length / 3; q.pos.push(x, y, z, x + 0.01, y, z, x, y + 0.01, z); q.nrm.push(0, 0, 1, 0, 0, 1, 0, 0, 1); q.uv.push(0, 0, 0, 0, 0, 0); q.idx.push(from, from + 1, from + 2); jnt.push(no('hand'), 0, 0, 0, no('cards'), 0, 0, 0, no('body'), 0, 0, 0) }
  const n = q.pos.length / 3, prim = (pos, nrm, uv, idx, more) => ({ primitives: [{ attributes: { POSITION: m.list(Float32Array.from(pos), 'VEC3'), NORMAL: m.list(Float32Array.from(nrm, v => bare ? 0 : v), 'VEC3'), TEXCOORD_0: m.list(Float32Array.from(uv), 'VEC2'), ...more }, indices: m.list(Uint16Array.from(idx), 'SCALAR') }] })
  m.doc.nodes = BONES.map(([name], i) => { const kids = BONES.flatMap((b, k) => b[1] === i ? [k] : []); return { name, translation: home[name] ?? [0, 0, 0], ...(kids.length && { children: kids }) } }); m.doc.nodes.push({ name, mesh: 0, skin: 0 }); m.doc.scenes[0].nodes = [0, 13]; m.doc.skins = [{ joints: BONES.map((_, i) => i), inverseBindMatrices: m.list(Float32Array.from(P.flatMap(([x, y, z]) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1])), 'MAT4') }]
  m.doc.meshes = [prim(q.pos, q.nrm, q.uv, q.idx, { JOINTS_0: m.list(Uint8Array.from(jnt), 'VEC4'), WEIGHTS_0: m.list(Float32Array.from({ length: n * 4 }, (_, i) => i % 4 ? 0 : weight), 'VEC4') })]
  if (plate) { const { n: many = 2, wide = 0.3, z = 0.21, side = wide } = plate, pos = [], idx = []; for (let t = 0; t < many; t++) { const x = -wide / 2 + (many > 2 ? t / many * (wide - side) : 0), y = 0.85; pos.push(x, y, z, x + side, y, z, t % 2 ? x : x + side, y + side, z); idx.push(t * 3, t * 3 + 1, t * 3 + 2) } m.doc.meshes.push(prim(pos, pos.map((_, i) => +(i % 3 === 2)), pos.filter((_, i) => i % 3 < 2), idx, {})); m.doc.nodes.push({ name: 'face', mesh: 1 }); m.doc.scenes[0].nodes.push(14) } return m.file()
}
