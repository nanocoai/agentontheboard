// SPDX-License-Identifier: Apache-2.0
// All furniture of a room, drawn many at a time: one mesh for each part of each kind of thing, however often it stands there. What rests is drawn into the shadow
// picture that is kept (STILL), what moves into the one that is new in every picture (MOVES).
//   const p = many.add('duck-xl', [x, y, z], turn)      p.at, p.turn, p.parts.lid.r = [rx, ry, rz], .m = [x, y, z], .s, .live (it moves now); p.power, p.hover, p.squash
//   many.draw(camera)      many.pick(ray)      many.remove(p)
import * as T from 'three/webgpu'
import { MOVES, STILL } from '../engine/light.js'
import { at_hand } from './things.js'
const { abs, cos, floor, hypot, max, min, PI, sin } = Math, ROW = 16
let seeds = 0
class Pile {
  // layer: whose shadow it throws, or 0. order: what one looks through is drawn after the rest
  constructor(scene, thing, group, material, layer, order = 0) {
    this.thing = thing; this.group = group
    this.mesh = new T.Mesh(new T.BufferGeometry(), material); Object.assign(this.mesh, { name: `${thing.id} ${group.part}`, frustumCulled: false, visible: false, castShadow: !!layer, matrixAutoUpdate: false, renderOrder: order }); if (layer) this.mesh.layers.enable(layer); this.room = 0; this.n = 0; this.make(4); scene.add(this.mesh)
  }
  make(room) {
    const g = new T.InstancedBufferGeometry(), old = this.rows; for (const [k, a] of Object.entries(this.thing.attributes)) g.setAttribute(k, a); g.setIndex(this.group.order); this.rows = new Float32Array(room * ROW); if (old) this.rows.set(old); this.buffer = new T.InstancedInterleavedBuffer(this.rows, ROW).setUsage(T.DynamicDrawUsage); for (let i = 0; i < 4; i++) g.setAttribute('i' + i, new T.InterleavedBufferAttribute(this.buffer, 4, i * 4)); g.instanceCount = 0; this.room = room; const small = this.mesh.geometry; this.mesh.geometry = g; small.dispose(); this.level(this.coarse)
  }
  level(coarse) { this.coarse = coarse; const [a, n] = coarse ? this.group.few : this.group.fine; this.mesh.geometry.setDrawRange(a, n) }
  begin() { this.n = 0 }
  push(p, part) {
    if (this.n === this.room) this.make(this.room * 2); const R = this.rows, o = this.n++ * ROW, { at } = p, w = p.parts_[part], S = part ? w.s : 1; R[o] = at[0]; R[o + 1] = at[1]; R[o + 2] = at[2]; R[o + 3] = p.turn
    if (!part) { R[o + 4] = R[o + 5] = R[o + 6] = 0; R[o + 7] = 1; R[o + 8] = R[o + 9] = R[o + 10] = 0 }
    else { // turned around its own place: first about z, then x, then y
      const [rx, ry, rz] = w.r, a = cos(ry / 2), b = sin(ry / 2), c = cos(rx / 2), d = sin(rx / 2), e = cos(rz / 2), f = sin(rz / 2), x = a * d * e + b * c * f, y = b * c * e - a * d * f, z = a * c * f - b * d * e, q = a * c * e + b * d * f, [px, py, pz] = w.at.map(v => v * S), tx = 2 * (y * pz - z * py), ty = 2 * (z * px - x * pz), tz = 2 * (x * py - y * px)
      R[o + 4] = x; R[o + 5] = y; R[o + 6] = z; R[o + 7] = q; R[o + 8] = w.at[0] + w.m[0] - (px + q * tx + y * tz - z * ty); R[o + 9] = w.at[1] + w.m[1] - (py + q * ty + z * tx - x * tz); R[o + 10] = w.at[2] + w.m[2] - (pz + q * tz + x * ty - y * tx)
    }
    const { kit } = p; R[o + 11] = S; R[o + 12] = kit ? kit.part : p.power; R[o + 13] = p.hover; R[o + 14] = p.squash; R[o + 15] = kit ? kit.cut : p.seed
  }
  end() { const { mesh, n } = this; mesh.visible = n > 0; mesh.geometry.instanceCount = n; if (n) this.buffer.needsUpdate = true }
  free() { this.mesh.removeFromParent(); this.mesh.geometry.dispose() }
}
export class Many {
  constructor(scene, paper, light) { Object.assign(this, { scene, paper, light, all: [], beside: [], kinds: new Map(), dirty: true }); this.few = null }
  kind(id) { let k = this.kinds.get(id); if (!k) { const thing = at_hand(id); if (!thing) return null; k = { thing, list: [], piles: thing.groups.map(g => g.clear ? [new Pile(this.scene, thing, g, this.paper.clear, 0, 2)] : [new Pile(this.scene, thing, g, this.paper.solid, STILL), new Pile(this.scene, thing, g, this.paper.solid, MOVES)]) }; this.kinds.set(id, k) } return k }
  // What somebody still puts together (kits.js) is drawn by piles of its own: what is there of it, at rest and moving, and the drawing of the rest (of glass only what is there)
  half(k) { const { scene, paper } = this; return k.half ??= k.thing.groups.map(g => g.clear ? [, , new Pile(scene, k.thing, g, paper.glass, 0, 2)] : [new Pile(scene, k.thing, g, paper.half, STILL), new Pile(scene, k.thing, g, paper.half, MOVES), new Pile(scene, k.thing, g, paper.veil, 0, 1), new Pile(scene, k.thing, g, paper.plan, 0, 1.5)]) }
  // of: it belongs to this piece and is no furniture (the box beside it): whoever points at it means the piece
  add(id, at, turn = 0, of = null) {
    const k = this.kind(id); if (!k) return null; const parts_ = k.thing.parts.map(({ name, at }) => ({ name, at, r: [0, 0, 0], m: [0, 0, 0], s: 1, live: false })), p = { id, thing: k.thing, at: [...at], turn, parts_, parts: Object.fromEntries(parts_.map(w => [w.name, w])), power: 1, hover: 0, squash: 1, seed: (++seeds * 0.61803) % 1, live: false, kit: null, of }; k.list.push(p); (of ? this.beside : this.all).push(p); this.dirty = true; return p
  }
  remove(p) { const k = this.kinds.get(p.id); for (const l of [k.list, this.all, this.beside]) { const i = l.indexOf(p); if (i >= 0) l.splice(i, 1) } this.dirty = true }
  clear() { for (const k of this.kinds.values()) k.list.length = 0; this.all.length = this.beside.length = 0; this.dirty = true }
  // how fine: what is near is drawn with all its triangles
  draw(camera, phone) {
    const { dirty } = this; for (const k of this.kinds.values()) {
      if (!k.list.length && !dirty) continue; const { lo, hi } = k.thing, big = max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); let near = 1e9; for (const p of k.list) near = min(near, hypot(p.at[0] - camera.position.x, p.at[1] - camera.position.y, p.at[2] - camera.position.z)); const lens = camera.projectionMatrix.elements[5], coarse = (near - big / 2) / lens > (phone ? 0.9 : 1.75)
      k.thing.groups.forEach((g, i) => { const [a, b] = k.piles[i]; if (a.coarse !== coarse) { a.level(coarse); b?.level(coarse) } if (b) { if (dirty) { a.begin(); for (const p of k.list) if (!p.kit && !p.live && !p.parts_[g.part].live) a.push(p, g.part); a.end() } b.begin(); for (const p of k.list) if (!p.kit && (p.live || p.parts_[g.part].live)) b.push(p, g.part); if (b.n || b.mesh.visible) b.end() } else { a.begin(); for (const p of k.list) if (!p.kit) a.push(p, g.part); a.end() } })
      const l = k.list.filter(p => p.kit); if (l.length || k.half && dirty) this.half(k).forEach((lanes, i) => lanes.forEach((q, n) => { if (!n && !dirty) return; if (q.coarse !== coarse) q.level(coarse); q.begin(); for (const p of l) if (n > 1 || !!n === p.live) q.push(p, k.thing.groups[i].part); q.end() }))
    }
    if (dirty) this.light.still.shadow.needsUpdate = true; this.dirty = false
  }
  // what a finger points at: the boxes of each thing are asked (tools/home/pack.mjs: cells), so nothing needs its triangles. o: from, d: direction
  pick(o, d, but = null) {
    let best = null, far = 1e9; for (const p of [...this.all, ...this.beside]) { if (p === but || p.gone) continue; const t = hit(p, o, d, far); if (t < far) { far = t; best = p } } return best && { piece: best.of ?? best, far, point: o.map((v, i) => v + d[i] * far) }
  }
  free() { for (const k of this.kinds.values()) for (const l of [...k.piles, ...k.half ?? []]) for (const p of l) p?.free(); this.kinds.clear(); this.all.length = this.beside.length = 0 }
}
function hit(p, o, d, far) {
  const c = cos(p.turn), s = sin(p.turn), x = o[0] - p.at[0], z = o[2] - p.at[2], O = [x * c - z * s, o[1] - p.at[1], x * s + z * c], D = [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c], { lo, hi, cells } = p.thing, pad = cells ? 0 : 0.05; let a = 0, b = far
  for (let i = 0; i < 3; i++) { const L = lo[i] - pad, H = hi[i] + pad; if (abs(D[i]) < 1e-9) { if (O[i] < L || O[i] > H) return 1e9; continue } const u = (L - O[i]) / D[i], v = (H - O[i]) / D[i]; a = max(a, min(u, v)); b = min(b, max(u, v)) } if (a > b) return 1e9; if (!cells) return a
  for (let t = a + 0.01; t < b; t += 0.045) { const q = [0, 1, 2].map(i => floor((O[i] + D[i] * t - cells.from[i]) / 0.1)); if (q.every((v, i) => v >= 0 && v < cells.n[i]) && cells.data[(q[2] * cells.n[1] + q[1]) * cells.n[0] + q[0]]) return t } return 1e9
}
// ---- how dark the floor is close under things: a picture of the whole floor with a point every 2.5 cm, painted anew when something was moved
export class Hem {
  constructor(wide, deep) { this.w = Math.round(wide / 0.025); this.h = Math.round(deep / 0.025); this.data = new Uint8Array(this.w * this.h).fill(255); this.map = Object.assign(new T.DataTexture(this.data, this.w, this.h, T.RedFormat, T.UnsignedByteType), { minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1, needsUpdate: true }); this.size = new T.Vector2(wide, deep) }
  paint(pieces) {
    const { w, h, data } = this; data.fill(255); for (const p of pieces) {
      const g = p.thing.ground; if (!g || p.at[1] > 0.05) continue; const [nx, nz] = g.n, c = cos(p.turn), s = sin(p.turn), X = p.at[0] / 0.025, Z = p.at[2] / 0.025, fx = g.from[0] / 0.025, fz = g.from[1] / 0.025; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const i of [fx, fx + nx]) for (const j of [fz, fz + nz]) { const a = i * c + j * s, b = j * c - i * s; x0 = min(x0, a); x1 = max(x1, a); z0 = min(z0, b); z1 = max(z1, b) }
      const A = max(0, floor(X + x0)), B = min(w - 1, Math.ceil(X + x1)), C = max(0, floor(Z + z0)), D = min(h - 1, Math.ceil(Z + z1)); for (let j = C; j <= D; j++) for (let i = A; i <= B; i++) { const a = i + 0.5 - X, b = j + 0.5 - Z, u = floor(a * c - b * s - fx), v = floor(a * s + b * c - fz); if (u < 0 || v < 0 || u >= nx || v >= nz) continue; const dark = g.data[v * nx + u]; if (dark) { const o = j * w + i; data[o] = data[o] * (255 - dark) / 255 } }
    } this.map.needsUpdate = true
  }
}
