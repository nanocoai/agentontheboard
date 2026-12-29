// SPDX-License-Identifier: Apache-2.0
// A body, measured. Seven very different robots wear the same things, so nothing is placed by hand that a body can say itself:
// how wide it is at a height, where its back is under the shoulders, how big a foot is. All in metres, in the frame of a robot that
// stands at 0, 0, 0 with its arms out and looks to +z. Plain numbers, no picture: the page and the tests ask the same words.
const { PI, abs, atan2, ceil, cos, floor, hypot, max, min, round, sin } = Math, TAU = PI * 2
export const clamp = (v, a, b) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }
// which way the triangles look that meet in a corner, the big ones count more. order: lists of triangles, from fine to coarse; for each
// corner the first list that has it is asked. 0 0 0: none has it
export function faces(pos, order) {
  const S = new Float32Array(pos.length), first = new Uint8Array(pos.length / 3)
  order.forEach((L, l) => { for (let t = 0; t < L.length; t += 3) { const a = L[t] * 3, b = L[t + 1] * 3, c = L[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const i of [a, b, c]) { const k = i / 3; if (!first[k]) first[k] = l + 1; if (first[k] === l + 1) { S[i] += x; S[i + 1] += y; S[i + 2] += z } } } })
  for (let i = 0; i < S.length; i += 3) { const l = hypot(S[i], S[i + 1], S[i + 2]); if (l > 1e-12) { S[i] /= l; S[i + 1] /= l; S[i + 2] /= l } } return S
}
export const TORSO = 0, LEG = 1, UPPER = 2, LOWER = 3, FEELER = 4
// which bone belongs to which part, and to which side (1: +x, the robot's left)
const PART = { root: [TORSO, 0], pelvis: [TORSO, 0], body: [TORSO, 0], hipR: [LEG, 1], kneeR: [LEG, 1], hipL: [LEG, -1], kneeL: [LEG, -1], armS: [UPPER, 1], cardS: [UPPER, -1], armE: [LOWER, 1], hand: [LOWER, 1], cardE: [LOWER, -1], cards: [LOWER, -1] }
export const BONE = { foot: { 1: 'kneeR', '-1': 'kneeL' }, arm: { 1: 'armE', '-1': 'cardE' }, hand: { 1: 'hand', '-1': 'cards' } }
const BIN = 100, WRIST = 0.045 // bins a metre; how far before the middle of the hand its wrist is
class Box { constructor() { this.lo = [9, 9, 9]; this.hi = [-9, -9, -9] } add(x, y, z) { const { lo, hi } = this; if (x < lo[0]) lo[0] = x; if (y < lo[1]) lo[1] = y; if (z < lo[2]) lo[2] = z; if (x > hi[0]) hi[0] = x; if (y > hi[1]) hi[1] = y; if (z > hi[2]) hi[2] = z } size(a) { return this.hi[a] - this.lo[a] } mid(a) { return (this.hi[a] + this.lo[a]) / 2 } }
export class Body {
  // id: 'player-bot' …; pos (3 a corner), joints and weights (4 a corner), order (triangles), bones [{ name, up, at }], face: { pos }
  constructor({ id, pos, joints, weights, order, bones, face }) {
    Object.assign(this, { id, pos, joints, weights, order, bones, kept: new Map() }); const n = pos.length / 3
    // where every bone is in the standing robot
    this.at = {}; bones.forEach((b, i) => { b = bones[i]; const up = b.up >= 0 ? this.at[bones[b.up].name] : [0, 0, 0]; this.at[b.name] = up.map((v, k) => v + b.at[k]) }); this.number = Object.fromEntries(bones.map((b, i) => [b.name, i])); this.number.feeler = bones.length
    const part = this.part = new Uint8Array(n), side = this.side = new Int8Array(n), bone = this.bone = new Uint8Array(n); this.foot = { 1: new Box(), '-1': new Box() }; this.hand = { 1: new Box(), '-1': new Box() }; this.arm = { 1: new Box(), '-1': new Box() }; this.all = new Box()
    for (let i = 0; i < n; i++) { let q = 0; for (let k = 1; k < 4; k++) if (weights[i * 4 + k] > weights[i * 4 + q]) q = k; const b = bone[i] = joints[i * 4 + q], name = bones[b]?.name, [p, s] = PART[name] ?? [FEELER, 0], x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; part[i] = p; side[i] = s; if (p === FEELER) continue; this.all.add(x, y, z); if (p === LOWER) (abs(x) > abs(this.at[BONE.hand[s]][0]) - WRIST ? this.hand : this.arm)[s].add(x, y, z) } // a fist hangs on the bone of the forearm
    // a foot: what hangs on the knee, below where it gets thin; the lowest part of it is as long as the shoe
    for (const s of [1, -1]) { const knee = this.at[BONE.foot[s]][1]; for (let i = 0; i < n; i++) if (part[i] === LEG && side[i] === s && bones[bone[i]].name === BONE.foot[s] && pos[i * 3 + 1] < knee * 0.62) this.foot[s].add(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) }
    // the triangles of the torso in bins of a centimetre, so that an outline looks only at those at its height
    this.top = 0; const bins = this.bins = Array.from({ length: 210 }, () => []); for (let t = 0; t < order.length; t += 3) { const a = order[t], b = order[t + 1], c = order[t + 2]; if (part[a] || part[b] || part[c]) continue; const y = [pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1]], lo = floor(min(...y) * BIN), hi = floor(max(...y) * BIN); this.top = max(this.top, ...y); for (let k = max(0, lo); k <= min(209, hi); k++) bins[k].push(t) }
    this.low = 9; for (let i = 0; i < n; i++) if (!part[i]) this.low = min(this.low, pos[i * 3 + 1])
    this.face = new Box(); this.front = face?.pos ?? new Float32Array(0); const f = this.at.body; if (face) for (let i = 0; i < face.pos.length; i += 3) this.face.add(face.pos[i] + f[0], face.pos[i + 1] + f[1], face.pos[i + 2] + f[2]) // the face hangs on the body's bone
  }
  keep(key, make) { let v = this.kept.get(key); if (v === undefined) this.kept.set(key, v = make()); return v }
  // the pieces of the torso that do not hang together: the skin, rings, lamps, the plate that the face lies on. of: the piece of each corner;
  // box: how large each piece is; plate: the piece of the face (-1: none), at: its box
  shells() {
    return this.keep('shells', () => {
      const { pos, order, part, face } = this, n = part.length, up = new Int32Array(n), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }, join = (a, b) => { a = find(a); b = find(b); if (a !== b) up[b] = a }, box = new Map(), of = new Int32Array(n).fill(-1), drawn = new Uint8Array(n), SIZE = 65536, same = new Int32Array(SIZE).fill(-1), at4 = i => round(pos[i] * 1e4)
      for (let i = 0; i < n; i++) up[i] = i; for (const i of order) if (!part[i]) drawn[i] = 1 // (a phone draws fewer triangles: most corners belong to none)
      // corners in the same place are one, though each may look another way (a table of places, found by a number made of them)
      for (let i = 0; i < n; i++) if (drawn[i]) { const x = at4(i * 3), y = at4(i * 3 + 1), z = at4(i * 3 + 2); let k = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & SIZE - 1; for (;; k = k + 1 & SIZE - 1) { const j = same[k]; if (j < 0) { same[k] = i; break } if (at4(j * 3) === x && at4(j * 3 + 1) === y && at4(j * 3 + 2) === z) { join(j, i); break } } }
      for (let t = 0; t < order.length; t += 3) if (!part[order[t]]) { join(order[t], order[t + 1]); join(order[t], order[t + 2]) } for (let i = 0; i < n; i++) if (drawn[i]) { const r = of[i] = find(i); if (!box.has(r)) box.set(r, new Box()); box.get(r).add(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) }
      const [plate, at] = [...box].filter(([, b]) => b.lo[2] > 0.05 && [0, 1].every(a => b.lo[a] < face.lo[a] && b.hi[a] > face.hi[a])).sort((a, b) => a[1].size(0) - b[1].size(0))[0] ?? [-1, null]; return { of, box, plate, at }
    })
  }
  // the torso cut at a height: the ends of all cuts, [x, z, x, z …], two and two
  cut(y) {
    return this.keep(`cut ${round(y * 1000)}`, () => { const { pos, order } = this, out = []; for (const t of this.bins[floor(y * BIN)] ?? []) { const hit = []; for (let k = 0; k < 3; k++) { const p = order[t + k] * 3, q = order[t + (k + 1) % 3] * 3, a = pos[p + 1] - y, b = pos[q + 1] - y; if (a * b < 0) { const f = a / (a - b); hit.push(mix(pos[p], pos[q], f), mix(pos[p + 2], pos[q + 2], f)) } } if (hit.length === 4) out.push(...hit) } return out })
  }
  // { w: half the width, front, back } at a height
  wide(y) { return this.keep(`wide ${round(y * 1000)}`, () => { const c = this.cut(y); let w = 0, front = -9, back = 9; for (let i = 0; i < c.length; i += 2) { w = max(w, abs(c[i])); front = max(front, c[i + 1]); back = min(back, c[i + 1]) } return c.length ? { w, front, back } : { w: 0, front: 0, back: 0 } }) }
  // the plate of the face around a height: half its width, how it leans there (depth per height), how far in front it is at |x|
  plate(y0) {
    return this.keep(`plate ${round(y0 * 1000)}`, () => {
      const { front, face } = this, f = this.at.body, half = face.hi[0], P = []; for (let i = 0; i < front.length; i += 3) { const y = front[i + 1] + f[1] - y0, z = front[i + 2] + f[2]; if (abs(y) < 0.1 && z > face.lo[2] + 0.004) P.push([abs(front[i]), y, z]) }
      let sy = 0, sz = 0, n = 0, a = 0, b = 0; const flat = P.filter(p => p[0] < half * 0.55); for (const [, y, z] of flat) { sy += y; sz += z; n++ } for (const [, y, z] of flat) { a += (y - sy / n) * (z - sz / n); b += (y - sy / n) ** 2 } const lean = b ? a / b : 0, N = 12, rows = new Float32Array(N + 1); for (const [x, y, z] of P) { const i = round(min(1, x / half) * N); rows[i] = max(rows[i], z - lean * y) }
      for (let i = 1; i <= N; i++) if (!rows[i]) rows[i] = rows[i - 1]; for (let i = N - 1; i >= 0; i--) rows[i] = max(rows[i], rows[i + 1]); return { half, lean, z: x => { const q = x / half * N; if (q >= N) return rows[N] - (x - half) * 0.6; const i = floor(q); return mix(rows[i], rows[i + 1], q - i) } }
    })
  }
  // how far the skin is from the upright axis at (0, z0) in direction a (0: +z, a quarter turn: +x); the farthest of several
  skin(y, a, z0 = 0) { const c = this.cut(y), dx = sin(a), dz = cos(a); let far = 0; for (let i = 0; i < c.length; i += 4) { const x0 = c[i], u0 = c[i + 1] - z0, ex = c[i + 2] - x0, ez = c[i + 3] - z0 - u0, den = dx * ez - dz * ex; if (abs(den) < 1e-9) continue; const r = (x0 * ez - u0 * ex) / den, s = (x0 * dz - u0 * dx) / den; if (r > far && s >= -1e-4 && s <= 1.0001) far = r } return far }
  // the same for a band that is pulled tight around the body: the hull of the outline, at n directions
  hull(y, n = 72, z0 = 0) {
    return this.keep(`hull ${round(y * 1000)} ${n} ${round(z0 * 1000)}`, () => {
      const c = this.cut(y), p = []; for (let i = 0; i < c.length; i += 2) p.push([c[i], c[i + 1] - z0]); p.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = l => { const h = []; for (const q of l) { while (h.length > 1 && turn(h.at(-2), h.at(-1), q) <= 0) h.pop(); h.push(q) } h.pop(); return h }, h = p.length > 2 ? [...half(p), ...half(p.slice().reverse())] : [], out = new Float32Array(n)
      for (let k = 0; k < n; k++) { const a = k / n * TAU, dx = sin(a), dz = cos(a); for (let i = 0; i < h.length; i++) { const [x, z] = h[i], [u, v] = h[(i + 1) % h.length], ex = u - x, ez = v - z, den = dx * ez - dz * ex; if (abs(den) < 1e-9) continue; const r = (x * ez - z * ex) / den, s = (x * dz - z * dx) / den; if (r > out[k] && s >= -1e-4 && s <= 1.0001) out[k] = r } } return out
    })
  }
  // between two directions of a hull
  tight(y, a, z0 = 0, n = 72) { const h = this.hull(y, n, z0), f = ((a / TAU % 1) + 1) % 1 * n, i = floor(f) % n; return mix(h[i], h[(i + 1) % n], f - floor(f)) }
  // the skin of the torso straight before or behind a point: its z. side 1: the front, -1: the back
  skinZ(x, y, side = 1) { const c = this.cut(y); let z = null; for (let i = 0; i < c.length; i += 4) { const a = c[i] - x, b = c[i + 2] - x; if (a * b > 0 || a === b) continue; const v = mix(c[i + 1], c[i + 3], a / (a - b)); if (z === null || v * side > z * side) z = v } return z }
  // the height of the skin above a point (the crown of the head)
  skinY(x, z) { return this.keep(`y ${round(x * 1e3)} ${round(z * 1e3)}`, () => { const { pos, order } = this; let top = 0; for (let y = floor(this.top * BIN); y >= 0; y--) { for (const t of this.bins[y] ?? []) { const [a, b, c] = [0, 1, 2].map(k => order[t + k] * 3), d = (pos[b + 2] - pos[c + 2]) * (pos[a] - pos[c]) + (pos[c] - pos[b]) * (pos[a + 2] - pos[c + 2]); if (abs(d) < 1e-12) continue; const u = ((pos[b + 2] - pos[c + 2]) * (x - pos[c]) + (pos[c] - pos[b]) * (z - pos[c + 2])) / d, v = ((pos[c + 2] - pos[a + 2]) * (x - pos[c]) + (pos[a] - pos[c]) * (z - pos[c + 2])) / d; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue; top = max(top, u * pos[a + 1] + v * pos[b + 1] + (1 - u - v) * pos[c + 1]) } if (top) return top } return top }) }
}
// for the packer's and the tests' files: the body of a robot out of assets/robots/club.json and .bin. pack: what engine/load.js calls a packed file
export function bodyOf(id, book, file) { const e = book.robots[id], joints = file.corners(e.jnt, Uint8Array); for (let i = e.feeler; i < e.count; i++) joints[i * 4] = e.bones.length; return new Body({ id, pos: file.places(e, e.pos), joints, weights: file.corners(e.wgt, Uint8Array), order: file.order(e.idx), bones: e.bones, face: { pos: file.places(e.face, e.face.pos) } }) }
// … and of one that is loaded already
export const bodyFrom = (id, model) => { const a = model.g.attributes; return new Body({ id, pos: a.position.array, joints: a.skinIndex.array, weights: a.skinWeight.array, order: model.g.index.array, bones: model.bones, face: { pos: model.f.attributes.position.array } }) }
export { TAU, atan2, ceil, hypot, round }
