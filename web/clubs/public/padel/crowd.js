// SPDX-License-Identifier: Apache-2.0
// The guests: forty robots in one mesh and their faces in a second one. Every corner knows whose it is. A small picture says
// where each guest is, what it does and since when; a larger one holds the bones of every frame of every move. So a guest costs
// the script nothing until it changes its mind: moves, jumps, turning heads and blinking are all worked out in the shader.
import * as T from 'three/webgpu'
import { Fn, abs, atan, attribute, cameraPosition, clamp, cos, cross, dot, exp, float, floor, fract, int, ivec2, length, max, mix, normalize, positionGeometry, positionWorld, pow, sin, smoothstep, step, texture, textureLoad, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { MIRROR } from '../engine/built.js'
import { chain, soft } from '../engine/few.js'
import { phone } from '../engine/load.js'
import { drawFace, looks } from '../engine/robots.js'
const CLIPS = { office: ['sit', 'idle', 'talk', 'wave', 'cheer', 'dance', 'complain'] }
const MOODS = ['happy', 'content', 'excited', 'wonder', 'joy', 'love', 'sing', 'surprised', 'oops'], BONES = 14, WIDE = BONES * 3 + 1, BLOCKS = 4, TEXELS = 6, CELL = phone ? 80 : 128

// ---- all bones in all frames of all moves: four blocks beside each other, each robot in its own block
function poses(kit, ids) {
  const rows = {}, high = new Array(BLOCKS).fill(0); ids.forEach(id => { const m = kit.models[id], b = high.indexOf(Math.min(...high)), o = rows[id] = { column: b * WIDE, clips: {} }; for (const c of CLIPS[m.set]) { const { long, frames } = kit.moves[m.set][c]; o.clips[c] = { long, frames, from: high[b] }; high[b] += frames } })
  const H = Math.max(...high), W = WIDE * BLOCKS, out = new Uint16Array(W * H * 4), half = T.DataUtils.toHalfFloat, q = new T.Quaternion(), L = new T.Matrix4(), one = new T.Vector3(1, 1, 1), at = new T.Vector3(), put = (x, y, a, b, c, d) => { const o = (y * W + x) * 4; out[o] = half(a); out[o + 1] = half(b); out[o + 2] = half(c); out[o + 3] = half(d) }
  for (const id of ids) {
    const m = kit.models[id], { bones } = m, order = kit.bones[m.set].map(b => bones.findIndex(x => x.name === b.name)), rest = m.rest = [], M = bones.map(() => new T.Matrix4()), Q = bones.map(() => new T.Quaternion()), hips = bones.findIndex(b => b.name === 'pelvis'), body = bones.findIndex(b => b.name === 'body'), { column, clips } = rows[id]
    bones.forEach((b, i) => { rest[i] = b.up < 0 ? b.at.slice() : b.at.map((v, k) => v + rest[b.up][k]) })
    for (const [name, c] of Object.entries(clips)) { const move = kit.moves[m.set][name], n = order.length; for (let f = 0; f < c.frames; f++) {
      for (const x of Q) x.identity(); order.forEach((b, j) => { const o = (f * n + j) * 4; if (b >= 0) Q[b].set(move.turn[o], move.turn[o + 1], move.turn[o + 2], move.turn[o + 3]).normalize() })
      bones.forEach((b, i) => { if (i === hips) at.fromArray(move.pelvis, f * 3); else at.fromArray(b.at); L.compose(at, Q[i], one); if (b.up < 0) M[i].copy(L); else M[i].multiplyMatrices(M[b.up], L); const e = M[i].elements, R = rest[i]; for (let k = 0; k < 3; k++) put(column + i * 3 + k, c.from + f, e[k], e[4 + k], e[8 + k], e[12 + k] - e[k] * R[0] - e[4 + k] * R[1] - e[8 + k] * R[2]); if (i === body) put(column + BONES * 3, c.from + f, e[12], e[13], e[14], 0) })
    } }
  }
  const tex = new T.DataTexture(out, W, H, T.RGBAFormat, T.HalfFloatType); Object.assign(tex, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, needsUpdate: true }); return { rows, tex, W, H }
}
// ---- all faces, with the eyes open and shut, painted once with the formulas of the real ones
function faces(kit, ids) {
  const w = ids.length * 2, h = MOODS.length, target = new T.RenderTarget(w * CELL, h * CELL, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }), scene = new T.Scene(), m = new T.NodeMaterial(); target.texture.anisotropy = 4; m.name = 'faces'
  m.vertexNode = vec4(positionGeometry.xy, 0, 1); m.side = T.DoubleSide; m.depthTest = m.depthWrite = false; m.fragmentNode = Fn(() => { const { paint, lit } = drawFace(); return vec4(paint.rgb.add(lit.mul(0.3)).mul(paint.a).max(0).sqrt(), paint.a) })()
  ids.forEach((id, c) => MOODS.forEach((mood, y) => { for (let shut = 0; shut < 2; shut++) {
    const model = kit.models[id], x = c * 2 + shut, X = [x / w * 2 - 1, (x + 1) / w * 2 - 1], Y = [1 - y / h * 2, 1 - (y + 1) / h * 2], g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([X[0], Y[0], 0, X[1], Y[0], 0, X[0], Y[1], 0, X[1], Y[1], 0], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 2, 1, 1, 2, 3])
    const q = new T.Mesh(g, m), l = looks[mood], C = model.colours, lin = c => { const k = new T.Color(c); return new T.Vector3(k.r, k.g, k.b) }; q.frustumCulled = false; q.plate = model.plate; q.dye = { ink: lin(C.ink), lip: lin(C.lip), tongue: lin(C.tongue), brow: lin(C.brow ?? C.ink) }; q.feel = [new T.Vector4(0, 0, shut ? 0 : l[0], shut ? 0 : l[1]), new T.Vector4(l[2], l[3], l[4], l[5]), new T.Vector4(l[6], l[7], l[8], l[9]), new T.Vector4(l[10], l[11], l[12], 0.7)]; scene.add(q)
  } })); return { target, scene, eye: new T.OrthographicCamera() }
}

export class Crowd {
  constructor(kit, light) { Object.assign(this, { kit, light, now: 0, list: [], fresh: true }); this.time = uniform(0); this.eyes = uniform(new T.Vector3(0, 1, 0)); this.float = uniform(0); this.stir = uniform(0); this.slope = uniform(0) }
  // guests: [{ id, size, x, y, z, turn }]
  async build(guests) {
    const { kit } = this, ids = [...new Set(guests.map(g => g.id))]; this.table = poses(kit, ids); this.rows = this.table.rows; this.paint = faces(kit, ids)
    this.state = new Float32Array(guests.length * TEXELS * 4); this.data = new T.DataTexture(this.state, TEXELS, guests.length, T.RGBAFormat, T.FloatType); this.list = guests.map((g, i) => ({ ...g, i, seed: i * 0.618 % 1 }))
    const parts = this.list.map(g => this.part(g.id, kit.few?.guests[g.i])), group = this.group = new T.Group(); group.name = 'guests'
    const join = (of, material, name, order) => { const g = new T.BufferGeometry(), all = parts.map(of), n = all.reduce((s, p) => s + p.n, 0), P = new Float32Array(n * 3), stride = all[0].stride, B = new Uint8Array(n * stride), U = all[0].uv ? new Float32Array(n * 2) : null, lists = all[0].lists.map(() => []); let v = 0; all.forEach((p, i) => { P.set(p.pos, v * 3); B.set(p.bytes, v * stride); for (let j = 0; j < p.n; j++) B[(v + j) * stride + 7] = i; if (U) U.set(p.uv, v * 2); p.lists.forEach((l, i) => lists[i].push(l.map(q => q + v))); v += p.n })
      const u = new T.InterleavedBuffer(B, stride), s = new T.InterleavedBuffer(new Int8Array(B.buffer), stride); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.InterleavedBufferAttribute(s, 4, 0, true)); g.setAttribute('bones', new T.InterleavedBufferAttribute(u, 4, 4, true)); if (stride > 8) { g.setAttribute('tint', new T.InterleavedBufferAttribute(u, 4, 8, true)); g.setAttribute('surf', new T.InterleavedBufferAttribute(u, 4, 12, true)) } if (U) g.setAttribute('uv', new T.BufferAttribute(U, 2)); const { idx, levels } = chain(lists.map(l => l.flatMap(q => Array.from(q)))); g.setIndex(new T.BufferAttribute(idx, 1)); g.levels = levels
      const m = new T.Mesh(g, material); if (levels.length > 1) m.onBeforeRender = soft; m.name = material.name = name; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; m.layers.enable(MIRROR); group.add(m); this.points = (this.points ?? 0) + n; return m }
    this.bodies = join(p => p.body, this.skin(), 'guests', 0); this.plates = join(p => p.face, this.face(), 'faces of the guests', 3); this.dark = this.spots(guests.length)
    for (const g of this.list) { this.place(g, g.x, g.y, g.z, g.turn); this.play(g, 'idle', { fade: 0.01 }); this.play(g, 'idle', { fade: 0.01 }); this.feel(g, 'happy'); this.look(g, 1) } this.update(0); return this
  }
  // one robot: its few triangles (on a phone as few as are enough for its seat, near: which list, and then those for a soft picture), two bones for
  // each corner, and in the last byte of the normal whether it belongs to the part that turns with the head
  part(id, near = 0) {
    const key = `${id} ${near}`, made = (this.parts ??= {})[key]; if (made) return made
    const { kit } = this, { few } = kit, m = kit.models[id], { book, file } = kit.books.club, own = few ? [few.bodies[id][near], few.bodies[id].at(-1)] : [file.order(book.robots[id].few)], plates = few ? [few.faces[id][near < 2 ? 0 : 1], few.faces[id][1]] : [m.f.index.array], { position: P, normal: N, skinIndex: J, skinWeight: W, tint: C, surf: S } = m.g.attributes, to = new Int32Array(P.count).fill(-1), used = [], lists = own.map(l => Uint32Array.from(l, v => { if (to[v] < 0) { to[v] = used.length; used.push(v) } return to[v] }))
    const n = used.length, pos = new Float32Array(n * 3), B = new Uint8Array(n * 16), I = new Int8Array(B.buffer), body = m.bones.findIndex(b => b.name === 'body'), upper = m.bones.map((b, i) => { for (let k = i; k >= 0; k = m.bones[k].up) if (k === body) return 1; return 0 })
    used.forEach((v, i) => { pos.set([P.getX(v), P.getY(v), P.getZ(v)], i * 3); for (let k = 0; k < 3; k++) I[i * 16 + k] = N.array[v * 4 + k]; const w = [0, 1, 2, 3].map(k => [W.array[v * 4 + k], J.array[v * 4 + k] >= m.bones.length ? body : J.array[v * 4 + k]]).sort((a, b) => b[0] - a[0]), a = w[0], b = w[1][0] ? w[1] : w[0], share = a[0] / Math.max(1, a[0] + w[1][0]); I[i * 16 + 3] = Math.round(127 * (upper[a[1]] * share + upper[b[1]] * (1 - share))); B[i * 16 + 4] = a[1]; B[i * 16 + 5] = b[1]; B[i * 16 + 6] = Math.round(share * 255); for (let k = 0; k < 4; k++) { B[i * 16 + 8 + k] = C.array[v * 4 + k]; B[i * 16 + 12 + k] = S.array[v * 4 + k] } })
    const F = m.f.attributes, k = F.position.count, fp = new Float32Array(k * 3), fb = new Uint8Array(k * 8), fi = new Int8Array(fb.buffer), fu = new Float32Array(k * 2), R = m.rest[body], c = Object.keys(this.rows).indexOf(id); for (let i = 0; i < k; i++) { fp.set([F.position.getX(i) + R[0], F.position.getY(i) + R[1], F.position.getZ(i) + R[2]], i * 3); for (let q = 0; q < 3; q++) fi[i * 8 + q] = F.normal.array[i * 4 + q]; fi[i * 8 + 3] = 127; fb[i * 8 + 4] = fb[i * 8 + 5] = body; fb[i * 8 + 6] = 255; fu[i * 2] = c * 2 + F.uv.getX(i); fu[i * 2 + 1] = F.uv.getY(i) }
    return this.parts[key] = { body: { n, pos, bytes: B, stride: 16, lists }, face: { n: k, pos: fp, bytes: fb, stride: 8, uv: fu, lists: plates.map(l => Uint32Array.from(l)) } }
  }
  // Where a corner is now. The six numbers of a guest: place and size | turn, seed, column, height of the eyes | move before | move now
  // (first row, frames, start, moves in a second) | since when, how long the change takes, how much it looks, mood | jump: start, long, high; mood since
  moved() {
    const { table, time: t } = this, at = attribute('bones', 'vec4'), nn = attribute('normal', 'vec4'), who = int(at.w.mul(255).add(0.5)), row = k => textureLoad(this.data, ivec2(int(k), who), int(0)), A = row(0), B = row(1), C1 = row(2), C2 = row(3), D = row(4), E = row(5)
    const line = C => C.x.add(fract(t.sub(C.z).mul(C.w)).mul(C.y.sub(1))).add(0.5).div(table.H), y1 = line(C1), y2 = line(C2), k = smoothstep(0, 1, t.sub(D.x).div(D.y)), seen = (x, y) => texture(table.tex, vec2(B.z.add(x).add(0.5).div(table.W), y)).level(0), both = x => mix(seen(x, y1), seen(x, y2), k)
    const bone = j => { const x = floor(j.mul(255).add(0.5)).mul(3); return [0, 1, 2].map(r => both(x.add(r))) }, MA = bone(at.x), MB = bone(at.y), M = MA.map((a, r) => mix(MB[r], a, at.z)), p0 = vec4(positionGeometry, 1), n0 = nn.xyz, p1 = vec3(dot(M[0], p0), dot(M[1], p0), dot(M[2], p0)), n1 = vec3(dot(M[0].xyz, n0), dot(M[1].xyz, n0), dot(M[2].xyz, n0))
    // the head goes after the ball
    const J = both(float(BONES * 3)).xyz, cT = cos(B.x), sT = sin(B.x), to = this.eyes.sub(A.xyz), lx = to.x.mul(cT).sub(to.z.mul(sT)), lz = to.x.mul(sT).add(to.z.mul(cT)), yaw0 = atan(lx, lz), yaw = clamp(yaw0, -1.25, 1.25).mul(smoothstep(2.6, 2.0, abs(yaw0))).mul(0.62).mul(D.z), pitch = clamp(atan(to.y.sub(B.w), length(vec2(lx, lz))), -0.5, 0.75).mul(-0.46).mul(D.z), roll = sin(t.mul(0.9).add(B.y.mul(40))).mul(0.014).add(sin(t.mul(B.y.mul(1.5).add(6.4)).add(B.y.mul(20))).mul(0.075).mul(this.stir)), cy = cos(yaw), sy = sin(yaw), cx = cos(pitch), sx = sin(pitch), cz = cos(roll), sz = sin(roll)
    const turned = v => { const a = vec3(v.x.mul(cz).sub(v.y.mul(sz)), v.x.mul(sz).add(v.y.mul(cz)), v.z), b = vec3(a.x, a.y.mul(cx).sub(a.z.mul(sx)), a.y.mul(sx).add(a.z.mul(cx))); return vec3(b.x.mul(cy).add(b.z.mul(sy)), b.y, b.z.mul(cy).sub(b.x.mul(sy))) }, p2 = mix(p1, turned(p1.sub(J)).add(J), nn.w), n2 = mix(n1, turned(n1), nn.w)
    // a jump: down for a moment, up, long in the air, a soft landing
    const w = t.sub(E.x), u = w.div(E.y), after = w.sub(E.y), rise = sin(clamp(u, 0, 1).mul(Math.PI)).mul(E.z), puff = sin(clamp(w.add(0.13).div(0.13), 0, 1).mul(Math.PI)).mul(-0.16).add(cos(clamp(u, 0, 1).mul(Math.PI)).mul(0.13).mul(step(0, u)).mul(step(u, 1))).add(exp(after.mul(-9)).mul(cos(after.mul(21))).mul(-0.17).mul(step(0, after))).mul(smoothstep(0, 0.1, E.z)), p3 = p2.mul(vec3(puff.mul(-0.4).add(1), puff.mul(0.75).add(1), puff.mul(-0.4).add(1)))
    // in the sky nobody quite touches the seat
    const f = this.float, h = B.y.mul(9), tx = sin(t.mul(0.5).add(h.mul(1.3))).mul(0.13).mul(f), tz = sin(t.mul(0.43).add(h)).mul(0.15).mul(f), tip = vec3(tx, 0, tz), lean = v => v.add(cross(tip, v)), up = rise.mul(f.mul(2).add(1)).add(f.mul(fract(B.y.mul(3.7)).mul(0.42).add(0.16).add(sin(t.mul(0.7).add(h)).mul(0.1)))), p4 = lean(p3).mul(A.w), n4 = lean(n2), world = v => vec3(v.x.mul(cT).add(v.z.mul(sT)), v.y, v.z.mul(cT).sub(v.x.mul(sT)))
    // when the club leans everybody leans against it
    const w4 = world(p4), slope = this.slope; return { p: w4.add(vec3(w4.y.mul(slope).negate(), w4.x.mul(slope), 0)).add(A.xyz).add(vec3(0, up, 0)), n: normalize(world(n4)), mood: D.w, seed: B.y, since: t.sub(E.w) }
  }
  // the same surface as the robots with real bones
  skin() {
    const { light, kit } = this, m = new T.NodeMaterial(), q = this.moved(); m.positionNode = q.p; const N0 = varying(q.n), P = positionWorld, amb = varying(light.air(P, q.n)), tint = varying(attribute('tint', 'vec4')), surf = varying(attribute('surf', 'vec4')), lamp = kit.lamp
    m.fragmentNode = Fn(() => { const N = normalize(N0), V = normalize(cameraPosition.sub(P)), own = pow(tint.rgb, vec3(2.2)), cloth = smoothstep(0.7, 0.85, surf.x), o = { albedo: own, normal: N, metal: surf.z, rough: surf.x.max(0.2), coat: surf.y, coatRough: float(0.1), wrap: vec3(0.24, 0.13, 0.1), sheen: mix(vec3(0.1), own.mul(0.7).add(0.1), cloth), glow: own.mul(tint.a).mul(1.7).mul(lamp), light: amb.add(light.front.mul(dot(N, V).mul(0.5).add(0.5).clamp())).mul(surf.w.mul(0.86).add(0.14)).mul(vec3(1, 0.97, 0.98)), sun: light.sunOnMover().mul(smoothstep(0.1, 0.5, surf.w)) }; return light.finish(light.shade(o), o) })(); return m
  }
  face() {
    const { light, kit } = this, m = new T.NodeMaterial(), q = this.moved(); m.positionNode = q.p; const N0 = varying(q.n), P = positionWorld, amb = varying(light.air(P, q.n)), at = varying(attribute('uv', 'vec2')), mood = varying(q.mood), shut = varying(max(step(0.962, fract(this.time.mul(0.31).add(q.seed.mul(17.7)))), step(q.since, 0.09))), size = vec2(Object.keys(this.rows).length * 2, MOODS.length)
    Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    m.fragmentNode = Fn(() => { const t = texture(this.paint.target.texture, vec2(at.x.add(floor(shut.add(0.5))), floor(mood.add(0.5)).add(at.y)).div(size)), N = normalize(N0), V = normalize(cameraPosition.sub(P)), nv = dot(N, V).clamp(), day = light.sun.mul(light.sunOnMover()).mul(dot(N, light.to).clamp()), c = t.rgb.mul(t.rgb).div(t.a.max(0.02)).mul(amb.add(light.front.mul(nv)).add(day).add(kit.screen)), out = light.finish(c, { P }); return vec4(out.rgb.mul(t.a), t.a) })(); return m
  }
  // the dark under their feet: fainter while somebody is in the air
  spots(n) {
    const g = new T.InstancedBufferGeometry(), m = new T.NodeMaterial(), who = attribute('who', 'float'), row = k => textureLoad(this.data, ivec2(int(k), int(who.add(0.5))), int(0)), A = row(0), B = row(1), E = row(5), t = this.time, at = positionGeometry.xz, u = clamp(t.sub(E.x).div(E.y), 0, 1), up = sin(u.mul(Math.PI)).mul(E.z).add(this.float.mul(0.5)), c = cos(B.x), s = sin(B.x), wide = B.w.mul(0.62).mul(up.add(1)), q = varying(at), deep = varying(exp(up.mul(-4)))
    g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1], 3)); g.setIndex([0, 2, 1, 1, 2, 3]); g.setAttribute('who', new T.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1)); g.instanceCount = n
    m.positionNode = A.xyz.add(vec3(at.x.mul(c).add(at.y.mul(s)).mul(wide), 0.008, at.y.mul(c).sub(at.x.mul(s)).mul(wide))); Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    m.fragmentNode = Fn(() => { const r = dot(q, q), foot = v => exp(dot(q.sub(v).mul(vec2(1.25, 0.9)), q.sub(v).mul(vec2(1.25, 0.9))).mul(-15)), a = exp(r.mul(-2.8)).mul(0.62).add(foot(vec2(0.24, 0.06)).add(foot(vec2(-0.24, 0.06))).mul(0.42)).mul(smoothstep(1, 0.6, r)).mul(deep); return vec4(0, 0, 0, a.min(0.86)) })()
    const o = new T.Mesh(g, m); o.name = m.name = 'dark under the guests'; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 1; this.group.add(o); return o
  }
  // the faces are painted once, when their shader is ready
  warm(renderer) { const was = renderer.getRenderTarget(), { target, scene, eye } = this.paint; renderer.setRenderTarget(target); renderer.render(scene, eye); renderer.setRenderTarget(was); for (const q of scene.children) q.geometry.dispose(); scene.clear() }

  // ---- what they do
  set(g, k, ...v) { this.state.set(v, (g.i * TEXELS + k) * 4); this.fresh = true }
  place(g, x, y, z, turn, size = g.size) { Object.assign(g, { x, y, z, turn }); this.set(g, 0, x, y, z, size); this.set(g, 1, turn, g.seed, this.rows[g.id].column, this.kit.models[g.id].tall * 0.62 * size) }
  // a guest that is away has no size where it is. It must not go deep down instead: whoever flies under the whale looks there
  hide(g) { this.place(g, g.x, g.y, g.z, g.turn, 0) }
  can(g, clip) { return !!this.rows[g.id].clips[clip] }
  play(g, clip, { fade = 0.25, speed = 1, from = g.seed } = {}) { const c = this.rows[g.id].clips[clip]; if (!c) return; const o = g.i * TEXELS * 4, a = this.state, rate = speed / c.long; a.copyWithin(o + 8, o + 12, o + 16); a[o + 12] = c.from; a[o + 13] = c.frames; a[o + 14] = this.now - from / rate; a[o + 15] = rate; a[o + 16] = this.now; a[o + 17] = fade; g.doing = clip; this.fresh = true }
  look(g, much) { this.state[g.i * TEXELS * 4 + 18] = much; this.fresh = true }
  feel(g, mood) { const i = MOODS.indexOf(mood), o = g.i * TEXELS * 4; if (i < 0 || g.mood === mood) return; g.mood = mood; this.state[o + 19] = i; this.state[o + 23] = this.now; this.fresh = true }
  jump(g, wait, long, high) { const o = g.i * TEXELS * 4 + 20; this.state[o] = this.now + wait; this.state[o + 1] = long; this.state[o + 2] = high; this.fresh = true }
  update(dt) { this.now += dt; this.time.value = this.now; if (this.fresh) { this.data.needsUpdate = true; this.fresh = false } }
}
