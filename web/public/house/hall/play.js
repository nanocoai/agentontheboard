// SPDX-License-Identifier: Apache-2.0
// What the floors share on which one can do something with the things that stand there: who does it (you, or a colleague in their break), small things that fly,
// rings on water, sounds, and everybody who looks up. Such a floor is a class of hall/<look>.js, like a hall (kit.js); it comes when somebody looks at that floor.
//   its acts (all.js) may have: does(p) instead of run(me): p does it, you or somebody else; they: [x, z, far], or a list of such places: whoever of the office stands there in their break does it now and then
import * as T from 'three/webgpu'
import { abs, attribute, cross, instanceIndex, length, normalize, positionGeometry, positionWorld, smoothstep, varying, vec3 } from 'three/tsl'
import { uniform, uniformArray } from '../../engine/uniform.js'
import { laid, mesh, over, painted, shape } from './kit.js'
const { PI, atan2, exp, floor, hypot, max, min, round, sin, cos } = Math, wrap = a => a - floor(a / (PI * 2) + 0.5) * PI * 2, MX = new T.Matrix4(), QT = new T.Quaternion(), AT = new T.Vector3(), SZ = new T.Vector3(), AXIS = new T.Vector3(0.6, 0.64, 0.48).normalize()
export const pick = l => l[floor(Math.random() * l.length)], clamp = (x, a, b) => max(a, min(b, x))
export class Room {
  constructor(s, q, group) { Object.assign(this, { s, q, group, t: 0, soon: [], flying: [], faces: [], kinds: {}, turn: {} }); this.skin = painted(s.light) }
  get calm() { return document.documentElement.classList.contains('calm') }
  after(wait, then) { this.soon.push([this.t + wait, then]) }
  /** One of the list, never the same one twice in a row. */
  next(name, l) { const i = this.turn[name] = ((this.turn[name] ?? floor(Math.random() * l.length)) + 1) % l.length; return l[i] }
  // ---- places, sparks, sounds: on the measure of the floor
  place(x, y, z) { const h = this.group.position.y; return { x, y: h + y, z, floor: h } }
  burst(x, y, z, o) { if (this.group.visible) this.s.bits?.burst({ at: this.place(x, y, z), ...o }) }
  get near() { const { game, eye } = this.s; return game.mode === 'me' && eye.floor === this.q.f }
  /** make(n, b, t): with the tools of noise.js. Nobody hears what happens on another floor. */
  sound(loud, pan, make, wet = 0.4) { const { noise: n } = this.s; if (n?.on && n.now && this.near) make(n, n.bus(loud, pan, wet), n.now) }
  // ---- who is here, and what they do
  get here() { const { people, game: { me } } = this.s, { f } = this.q; return people.all.filter(p => !p.pet && (p.you ? me.floor === f : p.soul && p.lift === undefined && round(p.floor) === f)) }
  body(p) { return p.you ? this.s.game.me.robot : p.robot }
  /** Somebody does this for a while, and then again what they did before. */
  does(p, clip, long = 2, { mood = 'happy', speed = 1, loop = true } = {}) {
    const { people, game: { me } } = this.s; this.body(p)?.feel(mood, long); if (p.you) { me.robot.play(clip, { loop, then: 'idle', again: true, speed }); me.busy = long; me.act = null; return }
    const { goal } = p; people.does(p, clip, speed); this.after(long, () => { if (p.goal === goal && !p.trip && !p.remote) people.staff.settle(p) })
  }
  /** They turn that way. Somebody of the office turns back when what they do is over. */
  face(p, a) { if (p.you) this.s.game.me.turn = a; else this.faces.push({ p, a, t: 0 }) }
  /** Words over somebody's head that nobody said (an office can do without them). */
  say(p, text, o) { this.s.names?.jokes(p, text, { tone: 'joy', long: 2.8, ...o }) }
  /** Everybody here looks to a place, and then it is funny. words: what some of them say to it. */
  gasp(x, y, z, { words = [], mood = 'surprised', then = 'joy', long = 2.6, some = 3 } = {}) {
    const at = new T.Vector3(x, this.q.f * this.s.house.rise + y, z); let k = 0; this.here.filter(p => !p.you && !p.trip && !['offline', 'away'].includes(p.state)).map(p => [hypot(p.at.x - x, p.at.z - z), p]).sort((a, b) => a[0] - b[0]).forEach(([d, p], i) => this.after(0.1 + d * 0.05, () => {
      const r = this.body(p); if (!r) return; r.lookAt(at); r.feel(mood, 1.3); this.after(1.3, () => this.body(p)?.feel(then, 2)); this.after(long, () => this.body(p)?.lookAt(null)); if (i % 3 === 1 && k < min(some, words.length)) this.say(p, words[k++])
    }))
  }
  // ---- small things that fly. A floor says at its beginning which ones there are, so that nothing is made while somebody plays
  thing(kind, make, most = 24) { const o = this.kinds[kind] = new T.InstancedMesh(shape(make, { seed: 2 }), this.skin, most); o.count = 0; o.frustumCulled = false; o.castShadow = true; o.layers.enable(2); this.group.add(o); return o }
  /** In a bow from a to b, both [x, y, z]. then(): it has landed. stays: seconds that it lies there. */
  fly(kind, a, b, { high = 0.6, long = 0.6, size = 1, spin = 6, wait = 0, stays = 0, then = null } = {}) { this.flying.push({ kind, a, b, high, long, size, spin, stays, t: -wait, then }) }
  update(dt) {
    this.t += dt; if (this.soon.length) { const now = this.soon.filter(q => q[0] <= this.t); if (now.length) { this.soon = this.soon.filter(q => q[0] > this.t); for (const [, then] of now) then() } }
    if (this.faces.length) this.faces = this.faces.filter(q => { const { p } = q; if (!p.robot || p.trip || (q.t += dt) > 0.7) return false; p.face = (p.face ?? p.turn) + wrap(q.a - (p.face ?? p.turn)) * (1 - exp(-dt * 9)); p.robot.group.rotation.set(0, p.face, 0); return true })
    if (!this.flying.length && !this.flew) return; const n = {}, done = []; this.flew = this.flying.length > 0
    this.flying = this.flying.filter(q => { q.t += dt; if (q.t >= q.long && q.then) { done.push(q.then); q.then = null } return q.t < q.long + q.stays }); for (const then of done) then() // (afterwards: what lands may throw the next one)
    for (const q of this.flying) { if (q.t < 0) continue; const o = this.kinds[q.kind], i = n[q.kind] ?? 0; if (i >= o.instanceMatrix.count) continue; n[q.kind] = i + 1; const k = min(1, q.t / q.long), m = j => q.a[j] + (q.b[j] - q.a[j]) * k, left = q.stays ? min(1, (q.long + q.stays - q.t) * 3) : 1; o.setMatrixAt(i, MX.compose(AT.set(m(0), m(1) + q.high * 4 * k * (1 - k), m(2)), QT.setFromAxisAngle(AXIS, (k - 1) * q.long * q.spin) /* (it lands the right way up) */, SZ.setScalar(q.size * left))) }
    for (const [kind, o] of Object.entries(this.kinds)) if (o.isInstancedMesh && !o.userData.own) { o.count = n[kind] ?? 0; o.instanceMatrix.needsUpdate = true }
  }
}
/** Rings on still water, laid over the picture. y: where the water is. */
export class Rings {
  constructor(room, y, most = 14) {
    this.l = []; const at = this.at = uniformArray(Array.from({ length: most }, () => new T.Vector4(0, 0, 1, 0)), 'vec4'), g = new T.InstancedBufferGeometry(), m = over({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), q = at.element(instanceIndex), p = positionGeometry; this.most = most
    g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = most
    m.positionNode = vec3(p.x.mul(q.w).mul(0.95).add(q.x), y, p.z.mul(q.w).mul(0.95).add(q.y)); const r = length(varying(p.xz)), age = varying(q.z), band = (c, w) => smoothstep(0, w, r.sub(c).abs()).oneMinus()
    m.fragmentNode = laid(room.s.light, vec3(0.9, 0.98, 0.96).mul(room.s.light.air(positionWorld.add(vec3(0, 0.5, 0)), vec3(0, 1, 0))), band(age.mul(0.86).add(0.06), 0.07).add(band(age.mul(0.52).add(0.03), 0.06).mul(0.6)).mul(age.oneMinus().pow(1.3)).mul(0.62).clamp())
    const o = this.mesh = mesh(g, m, 3); o.frustumCulled = false; room.group.add(o)
  }
  /** much: 1 for somebody who jumps in, 0.3 for a crumb */
  ring(x, z, much = 1) { if (this.l.length >= this.most) this.l.shift(); this.l.push({ x, z, much, t: 0, long: 0.7 + much * 0.8 }) }
  step(dt) { this.l = this.l.filter(q => (q.t += dt) < q.long); for (let i = 0; i < this.most; i++) { const q = this.l[i], v = this.at.array[i]; if (q) v.set(q.x, q.z, q.t / q.long, q.much); else v.set(0, 0, 1, 0) } this.mesh.visible = this.l.length > 0 }
}
/** Beams of light in the air: each is a blade that always shows its broad side. l: [x, y, z, 1 or -1: along the way or against it]; off: so far from there it begins; wide: there, and at its end */
export class Beam {
  constructor(room, l, { long = 5, off = 0, wide = [0.1, 0.8], colour = [1, 0.9, 0.7] } = {}) {
    this.room = room; this.eye = uniform(new T.Vector3()); this.dir = uniform(new T.Vector3(1, 0, 0)); this.much = uniform(0); const pos = [], from = [], idx = [], N = 12; for (const [k, [x, y, z, way = 1]] of l.entries()) { for (let i = 0; i <= N; i++) for (const w of [-1, 1]) { pos.push(way, i / N, w); from.push(x, y, z) } for (let i = 0; i < N; i++) { const a = k * (N + 1) * 2 + i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) } }
    const g = new T.BufferGeometry(), m = over({ side: T.DoubleSide }), p = positionGeometry, dir = this.dir.mul(p.x); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('root', new T.Float32BufferAttribute(from, 3)); g.setIndex(idx)
    const at = attribute('root', 'vec3').add(dir.mul(p.y.mul(long).add(off))), v = varying(p.yz); m.positionNode = at.add(normalize(cross(dir, this.eye.sub(at))).mul(p.z).mul(p.y.mul(wide[1] - wide[0]).add(wide[0]))); m.fragmentNode = laid(room.s.light, vec3(0), 0, vec3(...colour).mul(smoothstep(0, 1, abs(v.y).oneMinus()).pow(1.4)).mul(v.x.oneMinus().pow(1.7)).mul(this.much)); const o = this.mesh = mesh(g, m, 4); o.frustumCulled = o.visible = false; room.group.add(o)
  }
  shine(much, dir, camera) { this.much.value = much; this.mesh.visible = much > 0.004; if (!dir) return; this.dir.value.set(...dir); this.eye.value.copy(camera.position); this.eye.value.y -= this.room.group.position.y }
}
/** You, in the air: from where you are to [x, y, z] of this floor, and then. spin: so many times head over heels. */
export class Arc {
  constructor(me, to, { high = 0.6, clip = 'idle', spin = 0, long = 0, then = null } = {}) { const y0 = me.robot.at.y - me.house.y(me.floor); Object.assign(this, { from: [me.pos.x, y0, me.pos.z], to, high, clip, spin, then, t: 0, long: long || 0.36 + 0.16 * hypot(to[0] - me.pos.x, to[2] - me.pos.z) + high * 0.18 }); me.robot.hop(0.6); me.robot.lookAt(null); me.stage.noise?.hop(me) }
  step(dt, me) {
    const { from: a, to: b, high, spin } = this, k = this.t = min(1, this.t + dt / this.long), m = i => a[i] + (b[i] - a[i]) * k, r = me.robot; me.pos.set(m(0), me.floor * me.house.rise, m(2)); if (hypot(b[0] - a[0], b[2] - a[2]) > 0.05) me.turn += wrap(atan2(b[0] - a[0], b[2] - a[2]) - me.turn) * (1 - exp(-dt * 12)); r.play(spin ? 'airplane' : this.clip, { fade: 0.1 }); me.show(me.pos.y + m(1) + high * 4 * k * (1 - k))
    if (spin && k < 1) { const h = 0.75, w = spin * PI * 2 * k; r.group.rotation.order = 'YXZ'; r.group.rotation.x = w; r.at.y += h * (1 - cos(w)); r.at.x -= h * sin(w) * sin(me.turn); r.at.z -= h * sin(w) * cos(me.turn) } else r.group.rotation.order = 'XYZ'
    if (k >= 1) { this.then?.(me) }
  }
}
/** Down on firm ground again, at x, z. */
export function land(me, x, z) { me.at(me.floor, x, z, me.turn); me.robot.hop(-0.7); me.stage.noise?.land(me) }
