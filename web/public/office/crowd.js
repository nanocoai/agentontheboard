// The crowd: everybody who is not near enough for a robot with real bones. Each kind of robot and pet is a few meshes that are
// drawn many times. All moves lie in one picture (the matrices of the bones in every frame), and all faces, painted once with
// the formulas of the real ones, in another. One robot is 16 numbers: place, turn, what it does and since when, its room.
import * as T from 'three/webgpu'
import { Fn, attribute, cameraPosition, dot, exp, float, floor, fract, int, ivec2, length, max, mix, mod, normalize, positionGeometry, positionWorld, pow, smoothstep, step, texture, textureLoad, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { MOVES, squash } from '../engine/light.js'
import { phone } from '../engine/load.js'
import { drawFace, looks } from '../engine/robots.js'
import { bench } from './kit.js'
import { FH } from './plan.js'
import { MIRROR } from './many.js'
export const CAST = ['bot-mint', 'bot-blue', 'bot-gold', 'bot-violet', 'bot-coral', 'bot-sky', 'corgi', 'robo-pup'], PETS = 6
export const MOODS = ['neutral', 'happy', 'joy', 'excited', 'wonder', 'content', 'focus', 'thinking', 'surprised', 'asleep']
const CLIPS = ['idle', 'walk', 'carry', 'sit', 'type', 'stype', 'talk', 'sip', 'wave', 'cheer', 'dance', 'pong', 'pongready', 'hold', 'complain', 'dribble', 'airplane', 'highfive', 'smack', 'run', 'hug', 'throw'], PET = ['idle', 'walk', 'sit', 'jump'], BONES = 13, WIDE = BONES * 3, CELL = 128
// a move made of two: these bones do what b does, all others what a does
export function blend(kit, set, name, a, b, bones) {
  const all = kit.moves[set], A = all[a], B = all[b], names = kit.bones[set].map(x => x.name), n = names.length, turn = A.turn.slice(); for (let f = 0; f < A.frames; f++) names.forEach((x, i) => { if (!bones.includes(x)) return; const g = Math.round(f / (A.frames - 1) * (B.frames - 1)); for (let k = 0; k < 4; k++) turn[(f * n + i) * 4 + k] = B.turn[(g * n + i) * 4 + k] })
  all[name] = { ...A, turn }
}
// ---- all bones of all frames of all moves
function poses(kit) {
  const rows = CAST.map(id => { const set = kit.moves[kit.models[id].set], o = {}; for (const c of kit.models[id].pet ? PET : CLIPS) o[c] = { long: set[c].long, frames: set[c].frames, from: 0 }; return o }); let total = 0; for (const o of rows) for (const c of Object.values(o)) { c.from = total; total += c.frames }
  const data = new Float32Array(WIDE * total * 4), q = new T.Quaternion(), L = new T.Matrix4(), one = new T.Vector3(1, 1, 1), at = new T.Vector3()
  CAST.forEach((id, c) => {
    const model = kit.models[id], { bones } = model, order = kit.bones[model.set].map(b => bones.findIndex(x => x.name === b.name)), rest = [], W = bones.map(() => new T.Matrix4()), Q = bones.map(() => new T.Quaternion()), root = bones.findIndex(b => b.name === (model.pet ? 'body' : 'pelvis'))
    bones.forEach((b, i) => { rest[i] = b.up < 0 ? b.at.slice() : b.at.map((v, k) => v + rest[b.up][k]) }); model.rest = rest
    for (const [name, r] of Object.entries(rows[c])) { const m = kit.moves[model.set][name], n = order.length; for (let f = 0; f < m.frames; f++) {
      for (const x of Q) x.identity(); for (let b = 0; b < n; b++) { const o = (f * n + b) * 4; Q[order[b]].set(m.turn[o], m.turn[o + 1], m.turn[o + 2], m.turn[o + 3]).normalize() }
      bones.forEach((b, i) => { at.set(...(i === root ? [0, 1, 2].map(k => m.pelvis[f * 3 + k]) : b.at)); L.compose(at, Q[i], one); if (b.up < 0) W[i].copy(L); else W[i].multiplyMatrices(W[b.up], L); const e = W[i].elements, R = rest[i], o = ((r.from + f) * WIDE + i * 3) * 4; for (let k = 0; k < 3; k++) data.set([e[k], e[4 + k], e[8 + k], e[12 + k] - e[k] * R[0] - e[4 + k] * R[1] - e[8 + k] * R[2]], o + k * 4) })
    } }
  }); const t = new T.DataTexture(data, WIDE, total, T.RGBAFormat, T.FloatType); t.needsUpdate = true; return { rows, tex: t }
}
// ---- all faces, eyes open and shut
function faces(kit, renderer) {
  const w = PETS * 2, h = MOODS.length, target = new T.RenderTarget(w * CELL, h * CELL, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }), scene = new T.Scene(), m = new T.NodeMaterial(); target.texture.anisotropy = 4
  m.vertexNode = vec4(positionGeometry.xy, 0, 1); m.side = T.DoubleSide; m.depthTest = m.depthWrite = false; m.fragmentNode = Fn(() => { const { paint, lit } = drawFace(); return vec4(paint.rgb.add(lit.mul(0.3)).mul(paint.a).max(0).sqrt(), paint.a) })()
  for (let c = 0; c < PETS; c++) MOODS.forEach((mood, y) => { for (let shut = 0; shut < 2; shut++) {
    const model = kit.models[CAST[c]], x = c * 2 + shut, X = [x / w * 2 - 1, (x + 1) / w * 2 - 1], Y = [1 - y / h * 2, 1 - (y + 1) / h * 2], g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([X[0], Y[0], 0, X[1], Y[0], 0, X[0], Y[1], 0, X[1], Y[1], 0], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 2, 1, 1, 2, 3])
    const q = new T.Mesh(g, m), l = looks[mood], C = model.colours, lin = c => { const k = new T.Color(c); return new T.Vector3(k.r, k.g, k.b) }; q.frustumCulled = false; q.plate = model.plate; q.dye = { ink: lin(C.ink), lip: lin(C.lip), tongue: lin(C.tongue), brow: lin(C.brow ?? C.ink) }; q.feel = [new T.Vector4(0, 0, shut ? 0 : l[0], shut ? 0 : l[1]), new T.Vector4(l[2], l[3], l[4], l[5]), new T.Vector4(l[6], l[7], l[8], l[9]), new T.Vector4(l[10], l[11], l[12], 0.7)]; scene.add(q)
  } })
  const was = renderer.getRenderTarget(), eye = new T.OrthographicCamera(); renderer.setRenderTarget(target); renderer.render(scene, eye); renderer.setRenderTarget(was); for (const q of scene.children) q.geometry.dispose(); m.dispose(); return target.texture
}
// ---- the same body with fewer corners: all corners in one cell of a grid that belong together become one
function coarse(g, order, cell, rest) {
  const { position: P, normal: N, skinIndex: J, skinWeight: W, tint: C, surf: S } = g.attributes, n = P.count, key = new Map(), to = new Int32Array(n).fill(-1), sum = [], used = new Uint8Array(n); for (const i of order) used[i] = 1
  for (let i = 0; i < n; i++) if (used[i]) {
    let j = 0; for (let k = 1; k < 4; k++) if (W.array[i * 4 + k] > W.array[i * 4 + j]) j = k; const bone = J.array[i * 4 + j], thin = bone > 2 ? 0.62 : 1, s = cell * thin, nx = N.array[i * 4], ny = N.array[i * 4 + 1], nz = N.array[i * 4 + 2], side = bone > 2 || cell < 0.08 ? (nx > 0) + 2 * (ny > 0) + 4 * (nz > 0) : (nz > 60) + 2 * (nz < -60), p = [P.getX(i), P.getY(i), P.getZ(i)], id = cell ? [bone, side, C.array[i * 4] >> 4, C.array[i * 4 + 1] >> 4, C.array[i * 4 + 2] >> 4, ...p.map(v => Math.floor(v / s))].join() : i
    let q = key.get(id); if (q === undefined) { q = sum.length; key.set(id, q); sum.push({ p: [0, 0, 0], n: [0, 0, 0], c: 0, i }) } const o = sum[q]; for (let k = 0; k < 3; k++) { o.p[k] += p[k]; o.n[k] += N.array[i * 4 + k] } o.c++; to[i] = q
  }
  const idx = [], seen = new Set(); for (let t = 0; t < order.length; t += 3) { const a = to[order[t]], b = to[order[t + 1]], c = to[order[t + 2]]; if (a === b || b === c || a === c) continue; const id = [a, b, c].sort((x, y) => x - y).join(); if (cell && seen.has(id)) continue; seen.add(id); idx.push(a, b, c) }
  return pack(sum.length, i => { const o = sum[i], l = Math.hypot(...o.n) || 1, w = [0, 1, 2, 3].map(k => [W.array[o.i * 4 + k], J.array[o.i * 4 + k]]).sort((a, b) => b[0] - a[0]); return { p: o.p.map(v => v / o.c), n: o.n.map(v => v / l), j: [w[0][1], w[1][0] ? w[1][1] : w[0][1]], w: w[0][0] / Math.max(1, w[0][0] + w[1][0]), c: [0, 1, 2, 3].map(k => C.array[o.i * 4 + k]), s: [0, 1, 2, 3].map(k => S.array[o.i * 4 + k]) } }, idx)
}
function pack(n, of, idx) {
  const F = new Float32Array(n * 3), B = new Uint8Array(n * 16), I = new Int8Array(B.buffer); for (let i = 0; i < n; i++) { const v = of(i); F.set(v.p, i * 3); for (let k = 0; k < 3; k++) I[i * 16 + k] = Math.round(v.n[k] * 127); B[i * 16 + 4] = v.j[0]; B[i * 16 + 5] = v.j[1]; B[i * 16 + 6] = Math.round(v.w * 255); B.set(v.c, i * 16 + 8); B.set(v.s, i * 16 + 12) }
  const u = new T.InterleavedBuffer(B, 16), s = new T.InterleavedBuffer(I, 16); return { a: { position: new T.BufferAttribute(F, 3), normal: new T.InterleavedBufferAttribute(s, 4, 0, true), bones: new T.InterleavedBufferAttribute(u, 4, 4, true), tint: new T.InterleavedBufferAttribute(u, 4, 8, true), surf: new T.InterleavedBufferAttribute(u, 4, 12, true) }, index: new T.BufferAttribute(n < 65536 ? Uint16Array.from(idx) : Uint32Array.from(idx), 1), count: n, tris: idx.length / 3 }
}
// the part of a body behind the face glows a little, so one sees who looks at you from far away
function shine(shape, plate, much, more) {
  const P = shape.a.position.array, F = plate.a.position.array, B = shape.a.tint.data.array, N = shape.a.normal, lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < F.length; i++) { lo[i % 3] = Math.min(lo[i % 3], F[i]); hi[i % 3] = Math.max(hi[i % 3], F[i]) } for (let i = 0; i < P.length / 3; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (x < lo[0] - more || x > hi[0] + more || y < lo[1] - more || y > hi[1] + more || z < lo[2] - 0.12 || N.getZ(i) < 0.35) continue; const o = i * 16 + 8; for (let k = 0; k < 3; k++) B[o + k] = Math.round(B[o + k] * 0.45 + [235, 250, 255][k] * 0.55); B[o + 3] = Math.round(much * 255) }
}
// One list of robots and the meshes that are drawn from it: the body, the face, the dark spot under the feet.
class Lot {
  constructor(shapes, most, name) {
    this.data = new Float32Array(most * 16); this.buffer = new T.InstancedInterleavedBuffer(this.data, 16, 1); this.buffer.setUsage(T.DynamicDrawUsage); this.most = most; this.n = 0
    this.meshes = shapes.map(([shape, material]) => { const g = new T.InstancedBufferGeometry(); for (const [k, v] of Object.entries(shape.a)) g.setAttribute(k, v); g.setIndex(shape.index); for (let i = 0; i < 4; i++) g.setAttribute('at' + i, new T.InterleavedBufferAttribute(this.buffer, 4, i * 4)); g.instanceCount = 0; const m = new T.Mesh(g, material); m.name = name; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; return m })
  }
  begin() { this.n = 0 }
  add(r) { if (this.n < this.most) this.data.set(r, 16 * this.n++) }
  end() { for (const m of this.meshes) { m.visible = this.n > 0; m.geometry.instanceCount = this.n } if (!this.n) return; this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, this.n * 16); this.buffer.needsUpdate = true }
}
export class Crowd {
  constructor(stage) { this.stage = stage; this.time = uniform(0); this.group = new T.Group(); this.group.name = 'crowd'; this.reach = phone ? 0.6 : 1 /* how far the finer shapes go */ }
  build(renderer, most) {
    const { kit, tower } = this.stage; blend(kit, 'office', 'carry', 'walk', 'hold', ['armS', 'armE', 'cardS', 'cardE', 'cards', 'hand', 'body']); const p = poses(kit); this.rows = p.rows; this.tex = p.tex; this.faces = faces(kit, renderer)
    const near = this.body(false), far = this.body(true), face = this.face(), dark = this.dark(), S = 64; this.lots = CAST.map((id, c) => {
      const m = kit.models[id], few = kit.books.club.file.order(m.few), B = coarse(m.g, few, 0.024), C = coarse(m.g, few, m.pet ? 0.03 : 0.062), D = coarse(m.g, few, m.pet ? 0.07 : 0.15), f = m.f && this.plate(m, c); if (f) { shine(D, f, 0.6, 0.05) } const lot = (shape, mat, withFace, n, name) => new Lot([[shape, mat], ...(withFace && f ? [[f, face]] : [])], n, `${id} ${name}`)
      const l = [lot(B, near, true, S, 'near'), lot(C, near, true, most, 'middle'), lot(D, far, false, most, 'far')]; l.forEach((x, i) => { const b = x.meshes[0]; if (i < 2) { b.castShadow = true; b.layers.enable(MOVES); for (const q of x.meshes) q.layers.enable(MIRROR) } if (x.meshes[1]) x.meshes[1].renderOrder = 3; this.group.add(...x.meshes) }); l.size = [B.tris, C.tris, D.tris]; return l
    }); { const a = { a: { position: new T.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1]), 3), normal: new T.BufferAttribute(new Int8Array([0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0]), 4, true) }, index: new T.BufferAttribute(new Uint16Array([0, 2, 1, 1, 2, 3]), 1) }; this.spots = new Lot([[a, dark]], most, 'dark spots'); this.spots.meshes[0].renderOrder = 2; this.group.add(this.spots.meshes[0]) }
    this.cargo(near, most); return this.group
  }
  // what they carry: a box of paper, a pile of books, a tray with cups
  cargo(material, most) {
    const make = f => { const k = bench({ level: 1, seed: 4 }); f(k); const { S } = k, n = S.pos.length / 3; return pack(n, i => ({ p: [S.pos[i * 3], S.pos[i * 3 + 1], S.pos[i * 3 + 2]], n: [S.nrm[i * 3], S.nrm[i * 3 + 1], S.nrm[i * 3 + 2]], j: [2, 2], w: 1, c: [0, 1, 2].map(q => Math.round(Math.min(1, Math.max(0, S.col[i * 4 + q])) ** (1 / 2.2) * 255)).concat(0), s: [150, 0, 0, 255] }), S.idx) }, box = (k, x, y, z, w, h, d, c, ry = 0) => k.at({ p: [x, y, z], ry }, () => k.board(w, h, d, k.P('plain', c), { soft: 0.012, keep: true }))
    this.loads = [k => { box(k, 0, 0.62, 0.66, 0.6, 0.3, 0.36, '#c99a63'); box(k, 0, 0.775, 0.66, 0.1, 0.012, 0.37, '#e8d3a4') }, k => { [['#c8473a', 0.05], ['#2f7f86', -0.1], ['#e0ab3f', 0.12], ['#5b4a9c', -0.04], ['#e9e2d2', 0.07]].forEach(([c, r], i) => box(k, 0, 0.5 + i * 0.07, 0.64, 0.42 - i * 0.02, 0.062, 0.3, c, r)) }, k => { box(k, 0, 0.5, 0.66, 0.62, 0.025, 0.38, '#8d5a34'); for (const [x, z, c] of [[-0.2, 0.6, '#f2ede2'], [0, 0.7, '#e2675a'], [0.2, 0.6, '#f2ede2'], [-0.1, 0.76, '#3f8f8a'], [0.12, 0.8, '#f0c24f']]) box(k, x, 0.56, z, 0.085, 0.1, 0.085, c) }].map((f, i) => { const l = new Lot([[make(f), material]], most, 'cargo ' + i); l.meshes[0].layers.enable(MIRROR); l.meshes[0].castShadow = true; l.meshes[0].layers.enable(MOVES); this.group.add(l.meshes[0]); return l })
  }
  // the plate with the face, in the frame of the whole robot; its u already points into the picture of all faces
  plate(m, c) {
    const { position: P, normal: N, uv: U } = m.f.attributes, n = P.count, body = m.bones.findIndex(b => b.name === 'body'), R = m.rest[body], s = pack(n, i => ({ p: [P.getX(i) + R[0], P.getY(i) + R[1], P.getZ(i) + R[2]], n: [N.getX(i), N.getY(i), N.getZ(i)], j: [body, body], w: 1, c: [0, 0, 0, 0], s: [0, 0, 0, 0] }), Array.from(m.f.index.array)), u = new Float32Array(n * 2); for (let i = 0; i < n; i++) { u[i * 2] = c * 2 + U.getX(i); u[i * 2 + 1] = U.getY(i) } delete s.a.tint; delete s.a.surf; s.a.uv = new T.BufferAttribute(u, 2); return s
  }
  // where a corner is in this moment of the move. one: a single bone and no step between two frames, for far away
  moved(one) {
    const p = vec4(positionGeometry, 1), n = attribute('normal', 'vec4').xyz, b = attribute('bones', 'vec4'), how = attribute('at2', 'vec4'), frames = mod(how.y, 128), f = fract(this.time.mul(how.w).add(how.z)).mul(frames.sub(1)), i = floor(f), k = f.sub(i), row = (j, y, r) => textureLoad(this.tex, ivec2(int(floor(j.mul(255).add(0.5)).mul(3).add(r)), int(how.x.add(y).add(0.5))), int(0)), M = j => [0, 1, 2].map(r => one ? row(j, i, r) : mix(row(j, i, r), row(j, i.add(1), r), k)), A = M(b.x), R = one ? A : (B => A.map((a, r) => mix(B[r], a, b.z)))(M(b.y))
    return { p: vec3(dot(R[0], p), dot(R[1], p), dot(R[2], p)), n: normalize(vec3(dot(R[0].xyz, n), dot(R[1].xyz, n), dot(R[2].xyz, n))) }
  }
  body(one) {
    const { tower, light } = this.stage, m = new T.NodeMaterial(), q = this.moved(one), v = tower.common(m, null, 'thing', tower.set(q.p, q.n)), tint = varying(attribute('tint', 'vec4')), surf = varying(attribute('surf', 'vec4')), E = v.E(0); m.shadowSide = T.DoubleSide
    m.fragmentNode = Fn(() => {
      const P = positionWorld, Q = v.Q, N = normalize(v.N), V = v.V(), paint = pow(tint.rgb, vec3(2.2)).mul(0.8).add(0.032), ao = surf.w.mul(0.86).add(0.14), cloth = smoothstep(0.7, 0.85, surf.x), see = (R, r) => tower.sees(Q, R, r, v.w, v.tone, v.hallTone), front = light.front.mul(dot(N, V).mul(0.5).add(0.5).clamp())
      const c = tower.shade({ N, V, albedo: paint, rough: surf.x.max(0.2), metal: surf.z, coat: surf.y, coatRough: float(0.1), light: E.add(front).mul(ao).mul(vec3(1, 0.97, 0.98)), sun: tower.sunSeen(Q, v.w, N, true).mul(light.share).mul(smoothstep(0.1, 0.5, surf.w)), sheen: mix(vec3(0.1), paint.mul(0.7).add(0.1), cloth), shine: float(0.85), see })
      return tower.finish(c.add(paint.mul(tint.a).mul(tower.aside.mul(1.6).add(1.7))), P)
    })(); return m
  }
  face() {
    const { tower, light } = this.stage, m = new T.NodeMaterial(), q = this.moved(false), v = tower.common(m, null, 'thing', tower.set(q.p, q.n)), E = v.E(0), how = attribute('at2', 'vec4'), at = varying(attribute('uv', 'vec2')), mood = varying(floor(how.y.div(128).add(0.001))), shut = varying(step(0.962, fract(this.time.mul(0.31).add(how.z.mul(7.7)).add(how.x))))
    Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    m.fragmentNode = Fn(() => { const t = texture(this.faces, vec2(at.x.add(floor(shut.add(0.5))).div(PETS * 2), floor(mood.add(0.5)).add(at.y).div(MOODS.length))), N = normalize(v.N), sun = light.sun.mul(tower.sunSeen(v.Q, v.w, N, true)).mul(light.share).mul(dot(N, light.to).clamp()), c = t.rgb.mul(t.rgb).div(t.a.max(0.02)).mul(E.add(light.front).add(sun).add(0.1).add(tower.aside.mul(0.5))), out = tower.finish(c, positionWorld); return vec4(out.rgb.mul(t.a), t.a) })(); return m
  }
  dark() {
    const { tower } = this.stage, m = new T.NodeMaterial(), W = tower.set(positionGeometry, attribute('normal', 'vec4').xyz), at = varying(positionGeometry.xz), deep = varying(attribute('at2', 'vec4').x); m.positionNode = W.P; Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    m.fragmentNode = Fn(() => { const r = dot(at, at), foot = at.sub(vec2(0.32, 0.12)), foot2 = at.sub(vec2(-0.32, 0.12)), a = exp(r.mul(-2.6)).mul(0.5).add(exp(dot(foot, foot).mul(-22)).add(exp(dot(foot2, foot2).mul(-22))).mul(0.42)).mul(smoothstep(1, 0.7, r)).mul(deep); return vec4(0, 0, 0, a.min(0.9)) })(); return m
  }
  // ---- what everybody does now. all: people (see people.js)
  record(p) { const c = this.rows[p.cast], clip = c[p.clip] ?? c.idle, r = p.record ??= new Float32Array(16); r[0] = p.at.x; r[1] = p.at.y; r[2] = p.at.z; r[3] = p.size ?? 1; if (p.lean) { r[4] = p.lean.x; r[5] = p.lean.y; r[6] = p.lean.z; r[7] = p.lean.w } else { r[4] = 0; r[5] = Math.sin(p.turn / 2); r[6] = 0; r[7] = Math.cos(p.turn / 2) } r[8] = clip.from; r[9] = clip.frames + 128 * Math.max(0, MOODS.indexOf(p.mood)); r[10] = p.phase; r[11] = p.speed / clip.long; r[12] = p.A; r[13] = p.half; r[14] = (p.lift ?? p.floor) * FH; r[15] = p.zone; return r }
  // how far a move is: 0 to 1
  now(p) { const c = this.rows[p.cast][p.clip], x = this.time.value * p.speed / c.long + p.phase; return x - Math.floor(x) }
  since(p, t) { const c = this.rows[p.cast][p.clip], x = t - this.time.value * p.speed / c.long; p.phase = x - Math.floor(x) }
  // the graphics card counts in steps that grow with the number: once an hour the clock begins again, and everybody goes on where they are
  hour(all) { const t = this.time.value; for (const p of all) { const c = this.rows[p.cast], clip = c[p.clip] ?? c.idle, x = p.phase + t * p.speed / clip.long; p.phase = x - Math.floor(x) } this.time.value = 0 }
  update(dt, all, camera, show) {
    this.time.value += dt; if (this.time.value > 3600) this.hour(all); for (const l of this.lots) for (const q of l) q.begin(); this.spots.begin(); for (const l of this.loads) l.begin(); const { tower } = this.stage, c = camera.position, F = tower.frustum, ball = this.ball ??= new T.Sphere(new T.Vector3(), 1.1), bent = tower.bent.value > 1e-4, spot = this.spot ??= new Float32Array(16), k = this.reach; let n = 0; if (!show || !F) { this.end(); return }
    for (const p of all) {
      if (!tower.looks[p.floor]) continue; const o = ball.center; if (bent) { const r = Math.hypot(p.at.x, p.at.z), b = tower.bendNow(Math.atan2(-p.at.z, -p.at.x), r, p.at.y + 0.8, p.A); o.set(b[0], b[1], b[2]) } else { o.set(p.at.x, p.at.y + 0.8, p.at.z); if (tower.apart.value) tower.driftNow(p.lift ?? p.floor, o) } if (!F.intersectsSphere(ball)) continue
      const d = o.distanceTo(c), r = p.robot ? null : this.record(p); if (r) { const l = d < 11 * k ? 0 : d < 38 * k ? 1 : 2; this.lots[p.cast][l].add(r); if (p.load !== undefined && l < 2) this.loads[p.load].add(r); n++ }
      if (d < 45 && !p.lean && !(p.robot && p.robot.blobbed)) { spot.set(r ?? this.record(p)); const h = p.cast < PETS ? 0.52 : 0.3; spot[3] = h; spot[1] = (p.sits ? p.floor * FH : p.at.y) + 0.008; spot[8] = p.sits ? 0.55 : 1; this.spots.add(spot) }
    }
    this.drawn = n; this.end()
  }
  end() { for (const l of this.lots) for (const q of l) q.end(); this.spots.end(); for (const l of this.loads) l.end() }
}
