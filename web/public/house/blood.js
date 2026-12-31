// SPDX-License-Identifier: Apache-2.0
// Somebody's work is written in Blood (the programming language: link/written.js), and it has just been merged. Then it looks as it is called: whoever did it has
// red hands, and the rest is all over the place: on the boards, on the desks, on everybody who stands near. It is paint, as in a cartoon. Nobody is hurt, and the one
// with the red hands says so.
//   blood.begins(p)            p (one of people.all) did it, and I look: the whole story
//   blood.left(p)              the same, but nobody looks: whoever comes by finds the stains and the tape
//   blood.update(dt, camera)   in every picture
// A drop falls as drops do and leaves its stain where it lands. Whoever walks through what is still wet takes it along on their soles. All of it dries, and is gone
// after a minute and a half; with the mop it goes at once. Whoever likes less movement sees the stains and the hands, and nothing that flies or shakes.
import * as T from 'three/webgpu'
import { Fn, attribute, float, fwidth, mix, normalize, positionGeometry, positionWorld, smoothstep, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { geometry, phone } from '../engine/load.js'
import { MID } from '../office/plan.js'
import { BIG, COLS, ROWS, SLANT, SMALL, SOLE, picture } from './blood-shapes.js'
import { Site } from './blood-site.js'
import { calm } from './game.js'
import { over, painted, shape } from './hall/kit.js'
import { DESKS, X0, X1, Z0, Z1, landOf } from './plan.js'
import { wrap } from './wheels.js'
const { PI, abs, atan2, cos, exp, floor, hypot, max, min, random, sin, sqrt } = Math, TAU = PI * 2, clamp = (x, a, b) => max(a, min(b, x)), smooth = t => t * t * (3 - 2 * t), pick = l => l[floor(random() * l.length)]
const STAINS = phone ? 110 : 260, DROPS = phone ? 70 : 180, DABS = phone ? 26 : 64, WET = 26, DRY = 52, GONE = 90 // seconds: until then it is wet, from then on it is dry, and then one sees nothing of it any more
const TOP = 0.778, NEAR = 7, RED = '#b00c18', M = new T.Matrix4(), M2 = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), S = new T.Vector3(), V = new T.Vector3(), W = new T.Vector3(), UP = new T.Vector3(0, 1, 0)
// what they say. (Blood really has no garbage collector, and its effects have types.) One after the other, so the second time it is another story
const FIRST = ["It's not what it looks like.", 'I can explain. It compiles.', 'Nobody panic. It passed review.'], ASKED = ['Is that... Blood?!', 'Who died?!', 'Is it supposed to drip?!'], ANSWER = ['Yes! Stupidly fast!', 'Only the garbage collector.', 'All side effects are typed.'], THEN = [['Who died?!', 'Only the garbage collector.'], ['I just mopped here.', "It's memory-safe. Not carpet-safe."], ['Call a doctor!', 'Call a linter.']]
const POOLS = [[0, 0.05, 0.92], [-0.5, 0.42, 0.6], [0.55, 0.3, 0.5]] // the big ones: x, z, size
const LAST = ['Nobody touches the keyboard.', 'Everybody saw who approved it.', 'Check the git blame.'], CLEAN = ['Spotless. No evidence.', 'What merge?', 'git reset --hard']
export class Blood {
  constructor(s) {
    Object.assign(this, { s, t: 0, f: -1, n: 0, last: -99, drops: [], dabs: [], stains: [], hands: [], cut: new Map(), feet: new Map(), soon: [], near: [], drip: 0, show: null }); const g = this.group = new T.Group(); g.name = 'blood'; g.visible = false; this.flat = this.decal(); this.fluid = this.drop(); this.site = new Site(s); g.add(this.flat, this.fluid, this.site.group); s.scene.add(g); this.offer()
  }
  /** Everything that needs a shader, so that it has one before somebody sees it (main.js). */
  get meshes() { return [this.flat, this.fluid, ...this.site.meshes] }
  after(wait, then) { this.soon.push({ at: this.t + wait, then }) }
  body(p) { return p.you ? this.s.game.me.robot : p.robot }
  at(p, out = V) { return out.copy(p.you ? this.s.game.me.pos : p.at) }
  // ---- the stains: flat pieces, close over what they lie on. Their picture is a field (blood-shapes.js): its edge is sharp, and what is thick is round and mirrors the lamps
  decal() {
    const { light } = this.s, { data, w, h } = picture(phone ? 96 : 128), map = Object.assign(new T.DataTexture(data, w, h), { minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true }), g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1], 3)); g.setIndex([0, 2, 1, 2, 3, 1])
    this.data = new Float32Array(STAINS * 12); const b = this.buffer = new T.InstancedInterleavedBuffer(this.data, 12, 1); b.setUsage(T.DynamicDrawUsage); for (let i = 0; i < 3; i++) g.setAttribute('b' + i, new T.InterleavedBufferAttribute(b, 4, i * 4)); g.instanceCount = 0
    // where it is and half its size; where it points to (sine, cosine), which shape, how far it has grown; how much one sees of it, how dry it is, how long it is drawn out
    const a = attribute('b0', 'vec4'), q = attribute('b1', 'vec4'), c = attribute('b2', 'vec4'), p = positionGeometry, X = p.x.mul(a.w), Y = p.z.mul(a.w).mul(c.z), m = over({ polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: T.DoubleSide }), row = q.z.div(COLS).floor(), col = q.z.sub(row.mul(COLS)), at = varying(vec2(col.add(p.x.mul(0.5).add(0.5)).div(COLS), row.add(p.z.mul(0.5).add(0.5)).div(ROWS))), way = varying(q.xy), how = varying(vec3(q.w, c.x, c.y))
    m.positionNode = vec3(a.x.add(X.mul(q.y)).add(Y.mul(q.x)), a.y, a.z.sub(X.mul(q.x)).add(Y.mul(q.y))); const air = varying(light.air(positionWorld.add(vec3(0, 0.5, 0)), vec3(0, 1, 0)))
    m.fragmentNode = Fn(() => {
      const t = texture(map, at), dry = how.z, edge = mix(float(0.97), float(0.5), how.x), w = fwidth(t.r).mul(0.8).max(0.005), cover = smoothstep(edge.sub(w), edge.add(w), t.r).mul(how.y).toVar(), thick = smoothstep(edge, edge.add(0.32), t.r), k = t.gb.mul(2).sub(1).mul(mix(float(1.15), float(0.25), dry)), N = normalize(vec3(k.x.mul(way.y).add(k.y.mul(way.x)).negate(), 1, k.x.mul(way.x).sub(k.y.mul(way.y)))), sun = light.sunOnMover().toVar()
      const c = light.shade({ normal: N, albedo: mix(mix(vec3(0.42, 0.002, 0.006), vec3(0.24, 0.001, 0.005), thick), vec3(0.13, 0.006, 0.006), dry), rough: mix(float(0.42), float(0.85), dry), coat: dry.oneMinus().mul(0.5), coatRough: float(0.12), light: air, sun }); return vec4(light.finish(c).rgb.mul(cover), cover)
    })(); return Object.assign(new T.Mesh(g, m), { frustumCulled: false, renderOrder: 2, visible: false })
  }
  /** One more stain. x, z: where; y: how high it lies over the boards; size: half of how wide it is. */
  stain({ x, z, y = 0.013, size = 0.2, cell = pick(BIG), turn = random() * TAU, long = 1, slow = 0.22, life = 1, print = false, alpha = 0.97 }) {
    if (this.stains.length >= STAINS) this.stains.splice(max(0, this.stains.findIndex(s => s.print)), 1); const s = { x, y, z, size, cell, turn, long, slow, life, print, alpha, t: 0, gone: null }; this.stains.push(s); this.last = this.t; return s
  }
  // ---- what flies, and what sticks to somebody: round drops, one mesh for both
  drop() { const g = shape(k => k.ball(1, k.P('plain', RED, { rough: 0.2, coat: 1 }), { sides: 14, rows: 10 })), o = Object.assign(new T.InstancedMesh(g, painted(this.s.light), DROPS + DABS), { count: 0, frustumCulled: false, castShadow: true, visible: false }); o.layers.enable(2); return o }
  /** n drops from where p is, to all sides. high: how far over its feet they begin; to: rather that way (an angle) */
  spray(p, n, { up = 3, out = 2.4, high = 0.8, to = null, wide = PI, from = null } = {}) {
    const at = from ?? this.at(p, new T.Vector3()), base = from ? this.y : 0, y = from ? from.y - base : at.y - this.f * this.s.house.rise + high; for (let i = 0; i < (phone ? n * 0.5 : n); i++) { if (this.drops.length >= DROPS) break; const a = to === null ? random() * TAU : to + (random() - 0.5) * 2 * wide, v = out * (0.2 + random() ** 0.8), r = 0.012 + random() ** 2.4 * 0.036, off = from ? 0.03 : 0.2; this.drops.push({ x: at.x + sin(a) * off, y: y + random() * 0.25, z: at.z + cos(a) * off, vx: sin(a) * v, vz: cos(a) * v, vy: up * (0.3 + random() * 0.95), r, p, t: 0 }) }
  }
  lands(d, y) { const v = hypot(d.vx, d.vz), fast = v > 1.7 && random() < 0.6; if (d.r < 0.014 && random() < 0.4) return; this.stain({ x: d.x, z: d.z, y: y + 0.013, size: d.r * (4.6 + random() * 3.4) * (fast ? 1.15 : 1), cell: fast ? SLANT : d.r > 0.026 ? pick(BIG) : pick(SMALL), turn: fast ? atan2(d.vx, d.vz) : random() * TAU, long: fast ? 1 + min(0.7, (v - 1.7) * 0.3) : 1, slow: 0.07 }); this.plip(d) }
  flies(dt) {
    const { place } = this, ground = landOf(place.kind).ground, desks = this.desks; this.drops = this.drops.filter(d => {
      d.t += dt; const was = d.y; d.vy -= 9.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.t > 0.05) for (const q of this.near) if ((q.p !== d.p || d.t > 0.7) && (d.x - q.x) ** 2 + (d.z - q.z) ** 2 < 0.075 && d.y > q.low && d.y < q.high) { this.sticks(q.p, W.set(d.x, d.y + this.y, d.z), d.r * 1.25); return false }
      if (d.vy < 0 && d.y < TOP && was >= TOP) { const k = desks.find(k => abs(d.x - k.x) < 0.95 && abs(d.z - k.z) < 0.45); if (k) { const size = min(d.r * 6.5, (1 - abs(d.x - k.x)) * 1.1, (0.5 - abs(d.z - k.z)) * 1.2); if (size > 0.03) this.stain({ x: d.x, z: d.z, y: TOP + 0.005, size, cell: pick(d.r > 0.024 ? BIG : SMALL), slow: 0.08 }); this.plip(d); return false } }
      const y = ground?.(d.x, d.z) ?? 0; if (d.y <= y + 0.006) { this.lands(d, y); return false } return d.t < 4
    })
  }
  // on somebody: at the nearest corner of its shape, and from then on it moves with that bone
  sticks(p, at, r) { const b = this.body(p), q = b?.mesh && this.skin(b, at); if (!q) return; if (this.dabs.length >= DABS) this.dabs.shift(); this.dabs.push({ p, b, ...q, r: clamp(r, 0.018, 0.052), long: GONE * (0.6 + random() * 0.4), t: 0 }); if (p.you && this.t - (this.hit ?? -9) > 4) { this.hit = this.t; this.s.game.me.robot.hop(0.5) } }
  skin(b, at) {
    const { mesh: { geometry: { attributes: { position, normal, skinIndex: J, skinWeight: G } }, skeleton: { bones, boneInverses } } } = b, n = position.count; let best = null, low = 0.3; for (let i = 0; i < 90; i++) {
      const c = floor(random() * n); let k = 0; for (let j = 1; j < 4; j++) if (G.getComponent(c, j) > G.getComponent(c, k)) k = j; if (G.getComponent(c, k) < 0.78) continue; const own = J.getComponent(c, k), bone = bones[own]; if (!bone || bone.name === 'feeler') continue
      P.fromBufferAttribute(position, c).applyMatrix4(boneInverses[own]); const d = S.copy(P).applyMatrix4(bone.matrixWorld).distanceTo(at); if (d < low) { low = d; best = { bone, at: P.clone(), turn: new T.Quaternion().setFromUnitVectors(UP, S.fromBufferAttribute(normal, c).transformDirection(boneInverses[own])) } }
    } return best
  }
  // ---- the hands. The part of its own shape that is a hand, a little thicker, in red: on its bones, with its material, so it needs no program of its own
  gloves(p) { let h = this.hands.find(h => h.p === p); if (!h) this.hands.push(h = { p }); h.t = 0; this.dips(h) }
  dips(h) {
    const b = this.body(h.p) ?? null, { mesh } = b ?? {}, g = mesh && this.cutout(b); h.m?.removeFromParent(); Object.assign(h, { b, m: null, g: mesh?.geometry, skin: mesh?.material }); if (!g) return; const m = h.m = new T.SkinnedMesh(g, mesh.material); m.layers.mask = mesh.layers.mask; m.bind(mesh.skeleton, mesh.bindMatrix); m.boundingSphere = mesh.boundingSphere; m.name = 'red hands'; b.group.add(m)
  }
  // (a hand is what hangs on the lower arm and lies beyond its last third, seen from the elbow; so the end of a sleeve belongs to it)
  cutout({ mesh: { geometry: g, skeleton: { bones, boneInverses } } }) {
    if (this.cut.has(g)) return this.cut.get(g); const joint = n => { const i = bones.findIndex(b => b.name === n); return i < 0 ? null : new T.Vector3().setFromMatrixPosition(M.copy(boneInverses[i]).invert()) }, arms = [['armE', 'hand'], ['cardE', 'cards']].map(([e, h]) => { const from = joint(e), to = joint(h); return from && to && { bone: bones.findIndex(b => b.name === e), from, way: to.sub(from).divideScalar(to.lengthSq()) } }); let out = null; if (g.index && arms.every(Boolean)) {
      const { position: X, normal: N, skinIndex: J, skinWeight: G, uv, tint, surf, pat } = g.attributes, hand = i => arms.some(a => { for (let j = 0; j < 4; j++) if (J.getComponent(i, j) === a.bone && G.getComponent(i, j) > 0.55) return P.fromBufferAttribute(X, i).sub(a.from).dot(a.way) > 0.6; return false }), idx = g.index.array, order = [], now = new Map(), old = [], of = i => { if (!now.has(i)) { now.set(i, old.length); old.push(i) } return now.get(i) }
      for (let i = 0; i < idx.length; i += 3) if (hand(idx[i]) && hand(idx[i + 1]) && hand(idx[i + 2])) order.push(of(idx[i]), of(idx[i + 1]), of(idx[i + 2]))
      if (order.length) { const m = old.length, pos = new Float32Array(m * 3), nrm = new Int8Array(m * 4), jnt = new Uint32Array(m * 4), wgt = new Uint8Array(m * 4), dye = new Uint8Array(m * 4), sf = new Uint8Array(m * 4), rgb = [1, 3, 5].map(i => parseInt(RED.slice(i, i + 2), 16)); old.forEach((i, k) => { P.fromBufferAttribute(X, i); S.fromBufferAttribute(N, i).normalize(); P.addScaledVector(S, 0.007); P.toArray(pos, k * 3); [S.x, S.y, S.z, 0].forEach((v, j) => { nrm[k * 4 + j] = Math.round(v * 127) }); for (let j = 0; j < 4; j++) { jnt[k * 4 + j] = J.getComponent(i, j); wgt[k * 4 + j] = Math.round(G.getComponent(i, j) * 255) } dye.set([...rgb, 0], k * 4); sf.set([51, 255, 0, 255], k * 4) }); out = geometry({ position: [pos, 3], normal: [nrm, 4, true], skinIndex: [jnt, 4], skinWeight: [wgt, 4, true], tint: [dye, tint.itemSize, tint.normalized], surf: [sf, surf.itemSize, surf.normalized], uv: [new uv.array.constructor(m * 2), 2, uv.normalized], ...(pat && { pat: [new Uint8Array(m * 4), 4, true] }) }, m > 65535 ? Uint32Array.from(order) : Uint16Array.from(order)) }
    } this.cut.set(g, out); return out
  }
  // (they may have no body for a while, or put something else on: the hands stay red)
  drips(dt) {
    this.drip -= dt; const go = this.drip < 0 && !calm(), { me } = this.s.game; if (this.drip < 0) this.drip = 0.13 + random() * 0.2; this.hands = this.hands.filter(h => {
      h.t += dt; if (h.t > GONE * 0.8) { h.m?.removeFromParent(); return false } const { p } = h, b = this.body(p) ?? null; if (b !== h.b || b?.mesh?.geometry !== h.g || b?.mesh?.material !== h.skin) this.dips(h)
      if (go && h.m && h.t < WET * 0.7 && random() < 1 - h.t / (WET * 0.7) && this.drops.length < DROPS && !p.trip && (p.you ? me.floor : p.floor) === this.f) { b.point(random() < 0.5 ? 'hand' : 'cards', V); this.drops.push({ x: V.x, y: V.y - this.y - 0.07, z: V.z, vx: 0, vy: 0, vz: 0, r: 0.011 + random() * 0.012, p, t: 0 }) } return true
    })
  }
  // ---- the story
  // First to where one can see it, in a hurry: to me, if I am on this floor and not far, else a few steps. (I stay where I am, and so does whoever walks here with their own hands)
  begins(p) {
    const { s } = this, { game: { me }, people: { staff } } = s; if (s.eye.mode === 'house' || (p.you || p.remote) && !this.body(p)) return this.left(p); if (!this.comes(p)) return false; const { f } = this; if (this.busy || p.you || p.remote) return this.bursts(p)
    const at = this.at(p, new T.Vector3()), [x, z] = this.open(p, at), d = me.floor === f ? hypot(me.pos.x - x, me.pos.z - z) : 99, eye = atan2(s.camera.position.x - x, s.camera.position.z - z), turn = wrap(eye + (d < 4 ? clamp(wrap(atan2(me.pos.x - x, me.pos.z - z) - eye), -0.12, 0.12) : 0)); let done = false; this.looks(p, x, z, 20); const go = () => { if (done) return; done = true; if (this.f !== f) return; if (this.body(p)) this.bursts(p); else { this.left(p); staff.back(p) } }
    p.visit = { key: `blood ${this.t}`, visit: s.link.me, errand: true, place: this.place, x, z: z + MID, turn, clip: 'idle', speed: 1, mood: 'joy', hurry: 2, there: go }; staff.aim(p); if (hypot(x - at.x, z - at.z) < 0.3) go(); else { this.last = this.t; this.after(6.5, go) } return true
  }
  comes(p) {
    const { s } = this, { house, plan } = s, f = p.you ? s.game.me.floor : p.floor; if (!Number.isInteger(f)) return false; if (f !== this.f) this.wipe(); this.f = f; this.place = house.byFloor[f][0]; this.y = house.y(f); this.desks = plan.floors[f]?.kind === 'team' ? DESKS : []; return true
  }
  /** The show is on: just now nothing else should come into the picture. */
  get busy() { return !!this.show && this.t - this.show.t < 14 }
  left(p) {
    if (this.busy || !this.comes(p)) return false; const { s, f } = this, { me } = s.game, at = this.at(p, new T.Vector3()); [at.x, at.z] = this.open(p, at, true); const show = this.show = { p, t: this.t - 20, at }; this.last = this.t; this.gloves(p); for (const [x, z, size] of POOLS) this.stain({ x: at.x + x, z: at.z + z, size, slow: 0.01 })
    for (let i = 0; i < 48; i++) { const a = random() * TAU, d = 0.5 + random() ** 1.4 * 1.9, x = at.x + sin(a) * d, z = at.z + cos(a) * d, long = random() < 0.4; if (me.gap(f, x, z) > 0.02) this.stain({ x, z, size: 0.04 + random() ** 2 * 0.14, slow: 0.01, ...(long ? { cell: SLANT, turn: a } : { cell: pick(random() < 0.4 ? BIG : SMALL) }) }) }
    this.who(); this.site.opens(f, at, this.stains, this.near); this.after(70, () => { if (this.show === show) { this.site.closes(); this.show = null } }); return true
  }
  // the eye comes along, unless I walk away
  looks(p, x, z, long) { const { s } = this, { me, mode } = s.game; if (me.floor !== this.f || mode !== 'me') return; const d = hypot(me.pos.x - x, me.pos.z - z); s.smacks?.nearer?.(long, p, undefined, p.you || d < 3 ? 0.5 : min(0.94, 1 - 1.3 / d)); this.from = me.pos.clone() }
  // open boards near there, with no desk and nobody between them and the eye. wide: they may be farther away, if one sees them better
  open(p, at, wide = false) {
    const { s } = this, { me } = s.game, { position: c } = s.camera, here = me.floor === this.f, others = s.people.all.filter(q => q !== p && !q.pet && (q.you ? me.floor : q.floor) === this.f).map(q => q.you ? me.pos : q.at), mine = !wide && here && s.game.mode === 'me', most = wide ? 7 : 3.5; let best = [at.x, at.z], low = 99; for (let x = X0 + 1.4; x < X1 - 1.4; x += 0.42) for (let z = Z0 + 1.2; z < Z1 - 1.6; z += 0.42) {
      const room = me.gap(this.f, x, z), far = hypot(x - at.x, z - at.z), d = mine ? hypot(me.pos.x - x, me.pos.z - z) : 0; if (room < 0.36 || !mine && far > most || mine && d < 1.15) continue; const l = hypot(c.x - x, c.z - z) || 1, u = (c.x - x) / l, v = (c.z - z) / l
      let bad = far * (mine ? 0.04 : wide ? 0.12 : 0.3) - min(room, 1) * 0.9 + (mine ? abs(d - 1.7) * 0.45 + ((me.pos.x - x) * v - (me.pos.z - z) * u > 0 ? 0 : 0.2) /* (beside me, on the left as one sees it) */ : 0); for (let d = 0.5; d < 2.3; d += 0.3) if (me.gap(this.f, x + u * d, z + v * d) < 0.05) bad += 0.55 - d * 0.18; for (const q of others) { const d = (q.x - x) * u + (q.z - z) * v, side = abs((q.x - x) * v - (q.z - z) * u); if (hypot(q.x - x, q.z - z) < 0.95) bad += 1.2; if (d > 0 && d < 3 && side < 0.75) bad += 1.1 } if (bad < low) { low = bad; best = [x, z] }
    } return best
  }
  bursts(p) {
    const { s } = this, { game, house, people: { staff } } = s, { me } = game, { f } = this; this.who()
    const again = this.busy, k = again ? 0 : this.n++, quiet = calm(), at = this.at(p, new T.Vector3()), feet = max(0, at.y - f * house.rise), here = me.floor === f && game.mode === 'me', near = this.near.filter(q => q.p !== p && !q.p.you).map(q => q.p); this.last = this.t
    this.gloves(p); const r = this.body(p); if (quiet) for (const [x, z, size] of [...POOLS, [0.9, -0.4, 0.4], [-0.95, -0.3, 0.42], [0.2, 1.05, 0.34]]) this.stain({ x: at.x + x, z: at.z + z, size, slow: 0.01 }); else {
      this.squelch(at, 1); if (!again) this.looks(p, at.x, at.z, 14.6); POOLS.forEach(([x, z, size], i) => this.after(0.1 + i * 0.09, () => this.stain({ x: at.x + x * (0.8 + random() * 0.4), z: at.z + z * (0.8 + random() * 0.4), size, slow: 0.4 }))); this.spray(p, 120, { high: feet + 0.75 }); this.after(0.09, () => this.spray(p, 60, { high: feet + 0.95, up: 4.2, out: 1.7 })); for (let i = 0; i < 9; i++) this.after(0.05 + i * 0.03, () => { this.at(p, V); this.sticks(p, W.set(V.x + (random() - 0.5) * 0.5, this.y + feet + 0.3 + random() * 0.75, V.z + 0.3), 0.022 + random() * 0.028) }); if (here) { s.smacks.kick = max(s.smacks.kick ?? 0, 0.8); this.lens() } r.hop?.(1.1)
    }
    const looks = long => { s.smacks?.stares?.(p, p, long); if (here && !p.you) { for (const t of [0, 0.5, 1.3]) this.after(t, () => me.feel('surprised', 1.9)); if (hypot(me.pos.x - at.x, me.pos.z - at.z) < NEAR && me.mode !== 'path') me.robot.lookAt(this.at(p, new T.Vector3()).setY(this.y + 1.1)); this.after(long, () => me.robot.lookAt(null)) } }; looks(3.4); r.feel?.('surprised', 2)
    if (again) { this.after(7, () => { if (p.visit?.errand) staff.back(p) }); return true } const show = this.show = { p, t: this.t, at }, still = () => this.show === show && this.body(p) === r, voice = () => { const q = this.voice(p, this.last_); if (q) this.last_ = q; return q }, says = (q, l, i, o) => { if (q) { s.names.jokes(q, typeof l === 'string' ? l : l[i % l.length], { tone: 'calm', long: 2.1, ...o }); const w = this.at(q, V); s.noise?.babble?.(q === p ? 1.12 : 0.92, { loud: 0.05, n: 4, pan: clamp((w.x - 2.5) / 14, -0.6, 0.6) }) } }, both = (x, y, z) => [new T.Vector3(x, y, z), new T.Vector3(-x, y, z)], step = (wait, then) => this.after(wait, () => { if (still()) then() }), more = THEN[k % THEN.length]; if (s.names) s.names.star = p
    step(0.3, () => { this.scratch(); if (s.noise?.next) s.noise.next = max(s.noise.next, s.noise.now + 11) })
    // it looks at its hands. Then it hides them
    step(0.95, () => { r.play?.('idle', { fade: 0.15 }); r.reach = both(0.17, 0.74, 0.36); r.lookAt(this.at(p, new T.Vector3()).add(V.set(sin(p.turn ?? 0) * 0.5, 0.45, cos(p.turn ?? 0) * 0.5))); r.feel('surprised', 1.4) })
    step(2.1, () => { r.reach = both(0.1, 0.56, -0.3); r.lookAt(here && !p.you ? me.pos.clone().setY(this.y + 1.15) : null); r.feel('oops', 3); says(p, FIRST, k); this.boo() })
    step(4.2, () => says(voice(), ASKED, k, { tone: 'late' }))
    // and then it is proud of it, with both arms
    step(5.7, () => { r.reach = null; r.lookAt(null); r.play?.('cheer', { loop: false, then: p.clip === 'type' ? 'type' : 'idle', again: true, fade: 0.12 }); r.feel('joy', 4); r.hop?.(0.8); says(p, ANSWER, k, { tone: 'joy' }); if (!quiet) for (const [i, n] of [[0.12, 26], [0.3, 22], [0.52, 14]]) this.after(i, () => { for (const h of ['hand', 'cards']) { r.point(h, V); this.spray(p, n / 2, { from: V.clone(), up: 2.6, out: 2.9 }) } this.squelch(at, 0.5) }) })
    step(6.1, () => { for (const q of near.slice(0, 5)) { q.robot?.feel('surprised', 1); q.robot?.hop?.(0.5) } })
    step(7.8, () => says(voice(), more[0], 0, { tone: 'late' })); step(9.5, () => { says(p, more[1], 0, { tone: 'joy' }); r.play?.('talk', { loop: false, then: p.clip, again: true }) }); step(10.4, () => { for (const q of near.slice(0, 5)) q.robot?.feel('joy', 3) })
    step(quiet ? 3 : 10.9, () => this.site.opens(f, at, this.stains, this.near)); step(13, () => says(voice(), LAST, k)); this.after(quiet ? 8 : 15.4, () => { if (this.show !== show) return; if (s.names) s.names.star = null; if (this.body(p) === r) { r.reach = null; r.lookAt?.(null) } staff.back(p) }); step(40, () => { this.site.closes(); this.show = null }); return true
  }
  // who says the next thing: somebody whom one sees well, not too near to the one with the red hands, and not twice the same
  voice(p, last) {
    const { camera } = this.s, side = innerWidth < 700 ? 0.6 : 0.8; let best = null, low = 9; for (const { p: q, x, z, d } of this.near) { if (q === p || q.you || q.trip || !q.robot || ['offline', 'away'].includes(q.state)) continue; const at = W.set(x, this.y + 1.7, z).project(camera); if (at.x > side || at.x < -side + 0.18 /* (there the page has its cards) */ || at.y > 0.55 || at.y < -0.8 || at.z > 1) continue; const bad = abs(d - 2.2) + (q === last ? 2.5 : 0); if (bad < low) { low = bad; best = q } } return best
  }
  // who is near enough to get some of it, and to walk through it
  who() { const { people: { all }, game: { me } } = this.s, o = this.show?.at, l = this.near; l.length = 0; for (const p of all) { const b = this.body(p); if (!b?.mesh || p.pet || (p.you ? me.floor : p.floor) !== this.f || p.lift !== undefined) continue; const at = p.you ? me.pos : p.at, y = at.y - this.f * this.s.house.rise; if (o && hypot(at.x - o.x, at.z - o.z) > NEAR) continue; l.push({ p, x: at.x, z: at.z, low: y + 0.2, high: y + 1.2, d: o ? hypot(at.x - o.x, at.z - o.z) : 0 }) } l.sort((a, b) => a.d - b.d) }
  // ---- red soles: a print at every step, each a little paler than the one before
  soles() {
    for (const { p } of this.near) {
      const at = this.at(p), you = p.you, w = this.feet.get(p) ?? { x: at.x, z: at.z, far: 0, side: 1, ink: 0 }, dx = at.x - w.x, dz = at.z - w.z, d = hypot(dx, dz); this.feet.set(p, w); if (d > 1.5) { Object.assign(w, { x: at.x, z: at.z, far: 0 }); continue } if (d < 0.03 || p.sits || you && (this.s.game.me.car || this.s.game.me.jump > 0.1)) continue; w.x = at.x; w.z = at.z; w.far += d; w.way = w.way === undefined ? atan2(dx, dz) : w.way + wrap(atan2(dx, dz) - w.way) * 0.5
      for (const s of this.stains) if (!s.print && s.y < 0.1 && s.size > 0.12 && s.t > 0.4 && s.t < WET * s.life && s.gone === null && hypot(s.x - at.x, s.z - at.z) < s.size * 0.42) { w.ink = 1; break }
      if (w.far > 0.31 && w.ink > 0.07) { w.far = 0; w.side = -w.side; const o = 0.085 * w.side; this.stain({ x: at.x + cos(w.way) * o, z: at.z - sin(w.way) * o, size: 0.13, cell: SOLE, turn: w.way, long: 1.15, slow: 0.03, print: true, alpha: 0.96 * sqrt(w.ink), life: 0.6 }); w.ink *= 0.86; if (w.ink > 0.5) this.plip(null, 0.02) }
    }
  }
  // ---- the mop
  offer() {
    const { office } = this.s; if (!office?.add) return; office.add((see, me) => {
      if (me.car || me.mode !== 'walk' || me.floor !== this.f || !this.group.visible || this.show && this.t - this.show.t < 13 || this.mopping) return; let best = null, low = 1.5; for (const s of this.stains) { const d = hypot(s.x - me.pos.x, s.z - me.pos.z) - s.size * 0.5; if (s.gone === null && !s.print && s.t < GONE * 0.85 && d < low) { low = d; best = s } } if (best) see('do', 'mop', { x: best.x, y: me.pos.y, z: best.z }, 1.7, 'Mop it up', { up: 0.5, bias: 0.2, act: () => this.mops(best) })
    })
  }
  mops(q) {
    const { me } = this.s.game, { x, z } = me.pos, mine = this.s.people.mine, r = me.robot; me.turn = atan2(q.x - x, q.z - z); me.busy = 1.5; me.act = 'mop'; r.play('smack', { loop: false, then: 'idle', again: true, speed: 0.95, fade: 0.1 }); this.mopping = true; const mop = this.mop ??= this.broom(), hand = r.bone.hand; hand?.add(mop); this.after(1.45, () => { mop.removeFromParent(); this.mopping = false })
    for (const s of this.stains) { const d = hypot(s.x - x, s.z - z); if (s.gone === null && d < 1.75) this.after(0.45 + d * 0.22, () => { s.gone ??= this.t }) } for (let i = 0; i < 3; i++) this.after(0.42 + i * 0.22, () => { this.squeak(i); this.s.bits?.burst({ at: { x: x + sin(me.turn) * 0.7 + (random() - 0.5) * 0.6, y: this.y + 0.1, z: z + cos(me.turn) * 0.7 + (random() - 0.5) * 0.6 }, kind: 'spark', n: 9, fast: 0.9, up: 0.9, long: 0.6, colours: ['#dff4ff', '#ffffff', '#bfe6ff'] }) })
    this.after(1.5, () => { if (this.stains.some(s => s.gone === null && !s.print)) return; for (const s of this.stains) s.gone ??= this.t; this.site.closes(); r.feel('proud', 3); r.play('cheer', { loop: false, then: 'idle', again: true }); this.s.names.jokes(mine, CLEAN[this.n % CLEAN.length], { tone: 'joy', long: 3 }) })
  }
  broom() {
    const o = Object.assign(new T.Mesh(shape(k => { const wood = k.P('plain', '#c99a5b', { rough: 0.5, coat: 0.2 }), blue = k.P('plain', '#3b82c4', { rough: 0.4, coat: 0.4 }), white = k.P('plain', '#f2efe6', { rough: 0.9 }); k.turned([[0, -0.35], [0.013, -0.35], [0.014, 0.8], [0.014, 0.8], [0.03, 0.81], [0.034, 0.87], [0, 0.88]], wood, { sides: 10 }); k.at({ p: [0, 0.84, 0] }, () => k.ball([0.05, 0.035, 0.05], blue, { sides: 12, rows: 6 })); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, w = 0.045 + (i % 3) * 0.018; k.at({ p: [cos(a) * w, 0.955, sin(a) * w], rz: -cos(a) * 0.35, rx: sin(a) * 0.35 }, () => k.ball([0.017, 0.11, 0.017], white, { sides: 7, rows: 6 })) } }, { seed: 5 }), this.fluid.material), { castShadow: true, name: 'mop' }); o.layers.enable(2); return o
  }
  // ---- a few drops on the glass one looks through. They run down and are gone
  lens() {
    if (typeof document === 'undefined') return; const glass = this.glass ??= BIG.map(i => this.pane(i)), n = innerWidth < 640 ? 3 : 5, spots = [[0.04, 0.27], [0.95, 0.24], [0.88, 0.86], [0.09, 0.84], [0.985, 0.56], [0.3, 0.02]].sort(() => random() - 0.5).slice(0, n); spots.forEach(([x, y], i) => {
      const e = document.createElement('canvas'), from = glass[i % glass.length], w = min(max(innerWidth, innerHeight * 0.7), 1300) * (0.15 + random() * 0.19), o = random() * 360; e.width = e.height = from.width; e.getContext('2d').drawImage(from, 0, 0); e.setAttribute('aria-hidden', 'true'); Object.assign(e.style, { position: 'fixed', left: `${x * 100}%`, top: `${y * 100}%`, width: `${w}px`, height: `${w}px`, margin: `${-w / 2}px`, pointerEvents: 'none', filter: 'blur(1.6px)' }); (this.s.picture?.renderer.domElement ?? document.body.lastElementChild).after(e) /* (over the picture, and below all that one reads) */; const at = (d, k, tall) => `translateY(${d}px) scale(${k}, ${k * tall}) rotate(${o}deg)`
      e.animate([{ transform: at(0, 0.1, 1), opacity: 0 }, { transform: at(0, 1.12, 1), opacity: 0.94, offset: 0.035 }, { transform: at(0, 1, 1), opacity: 0.92, offset: 0.08 }, { transform: at(w * 0.05, 1, 1.05), opacity: 0.9, offset: 0.45 }, { transform: at(w * 0.55, 0.9, 1.5), opacity: 0 }], { duration: 3400 + random() * 900, delay: 90 + i * 70, fill: 'both', easing: 'ease-out' }).onfinish = () => e.remove()
    })
  }
  pane(i) {
    const n = 220, { data, w } = this.fine ??= picture(n), e = document.createElement('canvas'), c = e.getContext('2d'); e.width = e.height = n; const o = c.createImageData(n, n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const p = (y * w + (i % COLS) * n + x) * 4, a = clamp((data[p] / 255 - 0.47) / 0.07, 0, 1), k = 1 - (data[p + 1] - 127) / 150 + (127 - data[p + 2]) / 190, q = ((n - 1 - y) * n + x) * 4; o.data[q] = clamp(168 * k + 30 * max(0, k - 1.25) * 4, 40, 255); o.data[q + 1] = clamp(12 * k + 150 * max(0, k - 1.3), 0, 210); o.data[q + 2] = clamp(20 * k + 150 * max(0, k - 1.3), 0, 210); o.data[q + 3] = a * 242 } c.putImageData(o, 0, 0); return e
  }
  // ---- what one hears
  hear(loud, make, at = null) { const { noise: n, game, eye } = this.s; if (!n?.on || !n.now || game.mode === 'me' && eye.floor !== this.f) return; const q = at ? n.at(at.x, this.y + 1, at.z, 7) : { loud: 1, pan: 0 }; make(n, n.bus(loud * q.loud, q.pan, 0.35), n.now) }
  squelch(at, k) { this.hear(0.5 * k, (n, b, t) => { n.hiss(b, t, 0.13, 0.9, 1100, 0.7, 'lowpass', 0.25); n.tone(b, 'sine', 230, t, 0.22, 0.85, { slide: 0.25 }); n.hiss(b, t + 0.035, 0.34, 0.5, 2400, 0.9, 'bandpass', 0.3); n.tone(b, 'sine', 120, t + 0.06, 0.18, 0.5, { slide: 2.2 }) }, at) }
  plip(d, loud = 0.05) { if ((this.heard ?? 0) > this.t) return; this.heard = this.t + 0.035; this.hear(loud, (n, b, t) => { const hz = 420 + random() * 760; n.tone(b, 'sine', hz, t, 0.055, 0.8, { slide: 1.9 }); n.hiss(b, t, 0.02, 0.3, 2600, 1) }, d) }
  scratch() { this.hear(0.16, (n, b, t) => { n.hiss(b, t, 0.13, 0.9, 600, 3.2, 'bandpass', 5); n.hiss(b, t + 0.12, 0.22, 0.9, 3200, 3.2, 'bandpass', 0.13) }) }
  // three low notes, as when the door of the dark house opens
  boo() { this.hear(0.2, (n, b, t) => [[0, 0.24, [110, 220]], [0.3, 0.24, [110, 220]], [0.62, 1.7, [77.8, 155.6, 185, 220, 311]]].forEach(([d, long, l]) => l.forEach((hz, i) => { n.tone(b, 'triangle', hz, t + d, long, 0.5 / (1 + i * 0.3), { attack: 0.015 }); n.tone(b, 'sine', hz * 1.004, t + d, long, 0.4, { attack: 0.02 }) }))) }
  squeak(i) { this.hear(0.05, (n, b, t) => { n.tone(b, 'sine', 820 + i * 130, t, 0.12, 0.8, { slide: 1.5, attack: 0.02 }); n.hiss(b, t, 0.16, 0.5, 1800, 0.8) }) }
  // ---- everything at once (somebody else has it on another floor now)
  wipe() { this.drops.length = this.dabs.length = this.stains.length = 0; for (const h of this.hands) h.m?.removeFromParent(); this.hands.length = 0; this.feet.clear(); this.site.closes(true); this.show = null; if (this.s.names) this.s.names.star = null }
  update(dt) {
    this.t += dt; if (this.soon.length) { const now = this.soon.filter(s => s.at <= this.t); if (now.length) { this.soon = this.soon.filter(s => s.at > this.t); for (const s of now) s.then() } } const { s, group } = this, any = this.stains.length || this.drops.length || this.hands.length || this.dabs.length || this.site.on; if (!any) { group.visible = false; return }
    const { house, launch } = s, sees = !house.away && !launch.film && (house.seen ?? []).includes(this.f); this.y = house.y(this.f); this.who(); if (this.from && (s.game.me.pos.distanceTo(this.from) > 0.8 || s.game.mode !== 'me')) { this.from = null; if (s.smacks) s.smacks.till = min(s.smacks.till, s.smacks.t) /* whoever walks on has the eye with them again */ } if (dt > 0) { this.flies(min(dt, 0.05)); this.drips(dt); if (this.t - this.last < WET + 8) this.soles() } for (const q of this.stains) q.t += dt; this.stains = this.stains.filter(q => q.t < GONE * q.life && (q.gone === null || this.t - q.gone < 0.5)); this.site.update(dt, this.y); group.visible = sees; if (!sees) return
    const { data, flat, fluid } = this; this.stains.forEach((q, i) => { const p = i * 12, t = q.t / q.life, wiped = q.gone === null ? 1 : 1 - smooth(clamp((this.t - q.gone) / 0.45, 0, 1)), grown = (1 - exp(-q.t / q.slow * 2.6)) * (0.35 + 0.65 * wiped) - 0.1 * smooth(clamp((t - WET) / (GONE - WET), 0, 1)); data[p] = q.x; data[p + 1] = this.y + q.y + (i % 7) * 0.0002; data[p + 2] = q.z; data[p + 3] = q.size; data[p + 4] = sin(q.turn); data[p + 5] = cos(q.turn); data[p + 6] = q.cell; data[p + 7] = grown; data[p + 8] = q.alpha * wiped * (1 - smooth(clamp((t - DRY - 10) / (GONE - DRY - 10), 0, 1))); data[p + 9] = smooth(clamp((t - WET * 0.6) / (DRY - WET * 0.6), 0, 1)); data[p + 10] = q.long }); flat.geometry.instanceCount = this.stains.length; flat.visible = this.stains.length > 0; this.buffer.needsUpdate = true
    // a drop is long where it is fast; what sticks to somebody is flat
    let n = 0; for (const d of this.drops) { const v = hypot(d.vx, d.vy, d.vz), k = 1 + min(1.3, v * 0.2), w = d.r / sqrt(k); fluid.setMatrixAt(n++, M.compose(P.set(d.x, this.y + d.y, d.z), v > 0.05 ? Q.setFromUnitVectors(UP, S.set(d.vx / v, d.vy / v, d.vz / v)) : Q.identity(), S.set(w, d.r * k, w))) } const seen = new Set(); this.dabs = this.dabs.filter(d => { d.t += dt; if (d.t > d.long || this.body(d.p) !== d.b) return false; if (!seen.has(d.bone)) { seen.add(d.bone); d.bone.updateWorldMatrix(true, false) } const r = d.r * min(1, d.t * 12) * min(1, (d.long - d.t) / 6); fluid.setMatrixAt(n++, M.compose(d.at, d.turn, S.set(r, r * 0.34, r)).premultiply(M2.copy(d.bone.matrixWorld))); return true }); fluid.count = n; fluid.visible = n > 0; if (n) fluid.instanceMatrix.needsUpdate = true
  }
}
