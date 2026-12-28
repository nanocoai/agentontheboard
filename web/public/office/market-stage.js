// SPDX-License-Identifier: Apache-2.0
// What every show of a purchase is made of: time, an eye of its own, the thing in the light, me, coins, smoke and the last picture.
// The shows themselves are in market-shows.js.
// A show is a generator: it asks for the time of the next frame with `yield`. So it runs the same at every speed, and any key makes it
// run faster (nobody has to watch it to the end for the tenth time).
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { FIT } from './fit.js'
import { inTower, turnInTower } from './things.js'
const { sin, cos, PI, min, max, exp, abs, atan, tan, atan2, hypot, floor, round } = Math, A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), D = new T.Vector3(), Q = new T.Quaternion()
export const TAU = PI * 2, UP = new T.Vector3(0, 1, 0), clamp = (v, a, b) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, soft = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }, out = t => 1 - (1 - t) ** 3, back = t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2, wrap = a => a - floor(a / TAU + 0.5) * TAU, die = n => { const x = sin(n * 127.1 + 311.7) * 43758.5453; return x - floor(x) }
// ---- time. over: f(how far, seconds) in every frame. all: several things at once
export const over = function* (long, f) { let t = 0; while (t < long) { t += yield; f?.(min(1, t / long), min(t, long)) } }
export const all = function* (...l) { let live = l.filter(g => !g.next().done); while (live.length) { const dt = yield; live = live.filter(g => !g.next(dt).done) } }
export const later = function* (wait, g) { yield* over(wait); yield* g }
export const once = function* (wait, f) { yield* over(wait); f() }
// a way through points: k from 0 to 1 → [x, y, z]
export const way = (l, k) => { const n = l.length - 1, u = clamp(k, 0, 1) * n, i = min(n - 1, floor(u)), t = u - i, p = [l[max(0, i - 1)], l[i], l[i + 1], l[min(n, i + 2)]]; return [0, 1, 2].map(j => 0.5 * (2 * p[1][j] + (p[2][j] - p[0][j]) * t + (2 * p[0][j] - 5 * p[1][j] + 4 * p[2][j] - p[3][j]) * t * t + (3 * p[1][j] - p[0][j] - 3 * p[2][j] + p[3][j]) * t * t * t)) }
// a room as a show sees it: its points and turns in the world, and its light
export const site = place => ({ place, room: [place.A, place.data[8], place.y, place.data[11]], point: (x, y, z, o = new T.Vector3()) => inTower(place.A, place.floor, x, y, z, o), turn: t => turnInTower(place.A, t) })
// ---- an eye of its own: from where one looks now to the place of a shot, and softly back to the eye of the game
export class Eye {
  constructor(stage) { Object.assign(this, { stage, at: new T.Vector3(), to: new T.Vector3(), fov: 60, on: false, a: new T.Vector3(), b: new T.Vector3(), f: 60, goal: null, t: 0, long: 1, kick: 0 }) }
  take() { const { view } = this.stage; if (!this.on) { this.at.copy(view.seenAt); this.to.copy(view.seenTo); this.fov = view.seenFov; this.on = true; view.own = c => this.put(c) } return this }
  // at, to: a point, or a function that gives one. wide: how many degrees one must see from left to right, also on an upright phone
  shot(at, to, { fov = 48, wide = 40, long = 1, ease = soft } = {}) { this.take(); this.a.copy(this.at); this.b.copy(this.to); this.f = this.fov; this.goal = { at, to, fov: () => { const k = this.stage.camera.aspect || 1.6; return 2 * atan(max(tan(fov * PI / 360), tan(wide * PI / 360) / k)) * 180 / PI }, ease }; this.t = 0; this.long = max(0.001, long); return this }
  // another picture at once, as in a film
  cut(at, to, how = {}) { return this.shot(at, to, { ...how, long: 0.001 }) }
  back(long = 0.95) { if (!this.on) return; const { view } = this.stage; this.a.copy(this.at); this.b.copy(this.to); this.f = this.fov; this.goal = { at: () => view.seenAt, to: () => view.seenTo, fov: () => view.seenFov, ease: soft, end: true }; this.t = 0; this.long = long }
  step(dt) {
    if (!this.on || !this.goal) return; const g = this.goal, of = v => typeof v === 'function' ? v() : v, k = g.ease(this.t = min(1, this.t + dt / this.long)); this.at.lerpVectors(this.a, of(g.at), k); this.to.lerpVectors(this.b, of(g.to), k); this.fov = mix(this.f, g.fov(), k)
    // never through me: the eye goes around
    { const { pos } = this.stage.game.me, dx = this.at.x - pos.x, dz = this.at.z - pos.z, d = hypot(dx, dz), room = min(1.7, d + 0.6 * sin(k * PI) + (d < 1.7 ? (1.7 - d) * sin(k * PI) : 0)); if (d < 1.7 && k < 1 && abs(this.at.y - pos.y - 1) < 1.4) { const e = d > 0.05 ? room / d : 0; this.at.x = pos.x + (e ? dx * e : room); this.at.z = pos.z + dz * e } }
    this.kick *= exp(-dt * 7); if (this.kick < 0.0005) this.kick = 0
    const { view, picture } = this.stage; if (g.end && this.t >= 1) { this.on = false; this.goal = null; view.own = null } else { picture.focus.value = max(0.8, this.at.distanceTo(this.to)); picture.blur.value = 0.04 } view.put()
  }
  put(c) { c.position.copy(this.at); c.up.set(0, 1, 0); if (this.kick) { const t = performance.now() / 1000; c.position.x += sin(t * 61) * this.kick; c.position.y += sin(t * 73 + 1) * this.kick } c.lookAt(this.to); if (abs(c.fov - this.fov) > 1e-3) { c.fov = this.fov; c.updateProjectionMatrix() } }
}
// ---- where it happens, in the frame of the room. me: x, z where I stand; eye: from where one sees it; light: where the thing turns
// (without it: between me and the keeper, a little nearer than both)
const STAGE = { hats: { me: [-1.15, 3.1], eye: [2.3, 1.7, 6.3] }, wings: { me: [-0.3, 2.45], eye: [1.25, 1.7, 7.2], light: [0.98, 1.72, 3.6] }, petshop: { me: [0.2, 3.0], eye: [2.3, 1.6, 6.3] }, depot: { me: [-0.55, 3.85], eye: [-0.5, 1.75, 7.1] }, smackbar: { me: [-0.35, 3.1], eye: [-0.55, 1.65, 6.7] }, workshop: { me: [0.2, 3.1], eye: [0.7, 1.65, 6.7] }, gallery: { me: [-0.5, 3.1], eye: [-0.6, 1.65, 6.8] }, scoredesk: { me: [-0.6, 3.2], eye: [0.2, 1.65, 6.7] } }
const between = (set, k) => { const [ex, , ez] = set.eye, l = [set.me, [k.x, k.z]].map(([x, z]) => [atan2(x - ex, ez - z), hypot(x - ex, z - ez)]), a = l[0][0] * 0.42 + l[1][0] * 0.58, d = 0.74 * min(l[0][1], l[1][1]); return [ex + sin(a) * d, 1.72, ez - cos(a) * d] }
export const GLOW = { common: '#ffe3b0', rare: '#8cc8ff', epic: '#cf9bff', legendary: '#ffc64a', unique: '#ff9ac6' }
// the colour of the light: mostly warm white, with a little of the colour of the thing
const mixed = c => new T.Color(c).lerp(new T.Color('#ffe9c4'), 0.62).toArray()
// Everything one show needs: the thing, me, the light, the eye
export class Scene {
  constructor(shows, shop, shelf, e, me) {
    const { stage, market } = shows; Object.assign(this, { shows, stage, market, shop, shelf, e, me, id: e.id, data: e.data, eye: shows.eye, bells: shows.bells, time: 0, hurry: false, room: shop?.room, place: shop?.place, set: STAGE[shop?.id] ?? STAGE.hats, extra: [], ends: [], puffs: [], beam: 0, fill: 0 })
    if (shop) { const k = shop.info.keeper; this.light = this.set.light ?? between(this.set, k); this.look = this.P((this.set.me[0] + k.x) / 2, 1.24, (this.set.me[1] + k.z) / 2 * 0.5 + this.light[2] * 0.5) }
    // what one wears stays as it was until the thing is there
    this.slot = ['hat', 'back', 'aura'].includes(e.data.slot) ? e.data.slot : null; const w = stage.people.mine?.worn; this.was = this.slot && w?.[this.slot] !== this.id ? w?.[this.slot] ?? null : null; this.held = false
    const z = stage.items.size(e.id); this.mid = new T.Vector3((z.lo[0] + z.hi[0]) / 2, (z.lo[1] + z.hi[1]) / 2, (z.lo[2] + z.hi[2]) / 2); this.big = max(z.w, z.h, z.d); this.high = z.h
    // hero: the thing itself. at is its middle; turn, tip and roll: how it is turned (or own: a quaternion)
    this.hero = { on: false, at: new T.Vector3(), turn: 0, tip: 0, roll: 0, size: 1, glow: 0, q: new T.Quaternion(), own: null, id: e.id }; this.colour = GLOW[e.data.rarity] ?? GLOW.common
  }
  P(x, y, z, o = new T.Vector3()) { return this.shop.point(x, y, z, o) }
  // f(dt) in every frame until the show is over, or until what this gives back is called
  each(f) { this.extra.push(f); return () => { this.extra = this.extra.filter(g => g !== f) } }
  // done when the show is over, also when somebody stops it
  after(f) { this.ends.push(f) }
  // ---- me, moved by hand
  begin() { const { me, stage } = this; me.mode = 'show'; me.v = [0, 0]; me.speed = me.real = 0; me.jump = me.rise = 0; me.busy = 0; this.put(me.pos.x, me.pos.z, me.turn, me.up ?? 0); this.held = !!this.slot; this.on_ = true; me.feel('wonder', 2) }
  put(x, z, turn = this.me.turn, up = 0) { const { me } = this, r = me.robot; me.pos.x = x; me.pos.z = z; me.turn = turn; me.up = up; r.at.set(x, me.pos.y + up, z); r.group.rotation.set(0, turn, 0); r.tiltTo = 0 }
  ground(x, z) { const p = this.place, g = p && this.stage.tower.kinds[p.kind].info.ground; if (!g) return 0; const c = cos(p.A), s = sin(p.A); return g(x * s - z * c, x * c + z * s + 11) }
  // to a place in the room with one jump; it turns on the way
  *jump(x, z, turn, { long = 0.7, high = 0.55, up = null, clip = 'jump' } = {}) {
    const { me, stage } = this, r = me.robot, a = { x: me.pos.x, z: me.pos.z, t: me.turn, u: me.up ?? 0 }, b = this.P(x, 0, z), u = up ?? this.ground(b.x, b.z), d = wrap(this.shop.turn(turn) - a.t); r.play(clip, { loop: false, then: 'idle', again: true, fade: 0.1 }); r.hop(0.7); stage.noise?.hop?.(me)
    yield* over(long, k => this.put(mix(a.x, b.x, k), mix(a.z, b.z, k), a.t + d * soft(k), mix(a.u, u, k) + 4 * high * k * (1 - k))); r.hop(-0.6); stage.noise?.land?.(me); r.play('idle')
  }
  *face(turn, long = 0.35) { const { me } = this, a = me.turn, d = wrap(turn - a); yield* over(long, k => this.put(me.pos.x, me.pos.z, a + d * soft(k), me.up)) }
  toEye() { const { me, eye } = this; return atan2(eye.at.x - me.pos.x, eye.at.z - me.pos.z) }
  to(p) { const { me } = this; return atan2(p.x - me.pos.x, p.z - me.pos.z) }
  chest(o = new T.Vector3()) { const { me } = this; return o.set(me.pos.x + sin(me.turn) * 0.42, me.pos.y + (me.up ?? 0) + 0.72, me.pos.z + cos(me.turn) * 0.42) }
  head(o = new T.Vector3()) { const { me } = this; return o.set(me.pos.x, me.pos.y + (me.up ?? 0) + 1.1, me.pos.z) }
  // where it sits when I wear it: the middle of the thing
  worn(o = new T.Vector3()) {
    const { me } = this, r = me.robot, size = 1.15, at = o; if (this.slot === 'back') { at.set(me.pos.x - sin(me.turn) * 0.42, me.pos.y + (me.up ?? 0) + 0.82, me.pos.z - cos(me.turn) * 0.42); return at } if (this.slot === 'aura') return at.set(me.pos.x, me.pos.y + (me.up ?? 0) + 0.8, me.pos.z)
    const f = FIT[r.id]?.[this.e.name], y = f ? f[0] + 0.1 : 1.05; r.point('body', at); at.x = me.pos.x + (at.x - me.pos.x) * 0.6; at.z = me.pos.z + (at.z - me.pos.z) * 0.6; at.y = r.at.y + y + this.high * 0.35 * size; return at
  }
  // ---- the thing: flies in a bow from where it is to a point (or to a function that gives one)
  *fly(to, long, { high = 0.6, size = this.hero.size, turns = 1, ease = soft, tip = 0, end = null } = {}) { const h = this.hero, a = h.at.clone(), s0 = h.size, t0 = h.turn, i0 = h.tip, t1 = end === null ? t0 + turns * TAU : end + round((t0 - end) / TAU + turns) * TAU; yield* over(long, k => { const e = ease(k), b = typeof to === 'function' ? to(B) : to; h.at.lerpVectors(a, b, e); h.at.y += 4 * high * e * (1 - e); h.size = mix(s0, size, e); h.turn = mix(t0, t1, e); h.tip = mix(i0, tip, e) }) }
  // coins from me to the counter: the more it costs, the more fly
  coins(to, all_ = null) { const { bits } = this.stage, price = this.e.price ?? 0, n = all_ ?? (price > 0 ? round(clamp(price / 9, 4, 22)) : 0), at = to.clone(); if (!n) return 0.2; this.bells.toss(this.me.pos); bits?.fly({ from: () => this.chest(A), to: at, kind: 'coin', n, long: 0.62, high: 0.75, size: 0.062, every: min(0.07, 1.15 / n), side: 0.22, each: i => { this.bells.coin(at, i, n); if (i % 2 === 0 || i === n - 1) bits.burst({ at, kind: 'spark', n: i === n - 1 ? 14 : 3, fast: 1, up: 1.2, long: 0.6, size: 0.045 }) } }); return 0.62 + n * min(0.07, 1.15 / n) }
  // from now on I really wear it
  wear() { this.held = false; const { mine } = this.stage.people; if (mine && this.slot) mine.worn = { ...mine.worn, [this.slot]: this.id }; this.force = this.slot ? 2 : 0 }
  party(at, big = 1) { const { bits } = this.stage; bits?.burst({ at, kind: 'star', n: 16 * big, fast: 2.6, up: 2.4, wide: 1, long: 1.1 }); bits?.burst({ at, kind: 'paper', n: 34 * big, fast: 2.2, up: 3.4, wide: 1, long: 2.2, floor: this.me.pos.y }); bits?.burst({ at, kind: 'spark', n: 20 * big, fast: 2.2, up: 1.6, wide: 1, long: 0.8 }) }
  // smoke as in a film for children: white balls that swell, drift and are gone. dir: where most of it goes
  smoke(at, { n = 12, dir = null, fast = 1.5, size = 0.2, long = 0.8, dye = SMOKE, wide = 0.05 } = {}) { n = phone ? round(n * 0.7) : n; for (let i = 0; i < n; i++) { const a = i * 2.39996 + die(this.puffs.length), y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), v = new T.Vector3(sin(a) * r, y * 0.8 + 0.15, cos(a) * r), l = fast * (0.55 + 0.6 * die(i + 7)); this.puffs.push({ at: at.clone().addScaledVector(v, wide), v: v.multiplyScalar(dir ? l * 0.45 : l).addScaledVector(dir ?? UP, dir ? fast * 2.2 * die(i + 31) : 0), t: 0, long: long * (0.65 + 0.5 * die(i + 3)), size: size * (0.6 + 0.7 * die(i + 13)), turn: a, dye, room: this.room }) } }
  // the last picture: I look at you, with what I bought
  *pose({ long = 1.5, far = 2.35, side = 0.55, up = 1.32, look = 0.92, behind = this.slot === 'back', cut = false, clip = 'cheer', aside = 0 } = {}) {
    const { me, eye } = this, r = me.robot, a = this.toEye(), at = new T.Vector3(me.pos.x + sin(a + side * 0.4) * far, me.pos.y + (me.up ?? 0) + up, me.pos.z + cos(a + side * 0.4) * far), to = new T.Vector3(me.pos.x, me.pos.y + (me.up ?? 0) + look + min(look < 1 ? 0.3 : 0, (this.stage.people.mine?.hatUp ?? 0) * 0.5), me.pos.z); eye[cut ? 'cut' : 'shot'](at, to, { fov: 44, wide: 34, ...(cut ? {} : { long: 0.75 }) }); r.feel('joy', long + 1.4); r.play(clip, { loop: false, then: 'idle', again: true, fade: 0.12 }); r.hop(1); r.lookAt(at)
    if (!behind) { yield* all(this.face(a + aside, 0.4), over(long, k => { this.fill = min(1, k * 4) * (1 - max(0, k - 0.85) / 0.15) })); return } yield* all(this.face(a, 0.35), over(long * 0.55, k => { this.fill = min(1, k * 4) })); yield* this.face(a + PI * 0.86, 0.45); yield* over(long * 0.75); yield* this.face(a, 0.45); this.fill = 0
  }
  end() {
    for (const f of this.ends) try { f() } catch (e) { console.error(e) } this.ends.length = 0; if (!this.on_) return; this.on_ = false; this.hero.on = false; this.beam = this.fill = 0; this.extra = []; const { me, eye, stage } = this, { game } = stage; me.mode = 'walk'; me.v = [0, 0]; me.jump = me.rise = 0; me.busy = 0.4; me.robot.lookAt(null); const g = me.settle(me.floor, me.pos.x, me.pos.z); me.pos.x = g[0]; me.pos.z = g[1]; me.inRoom = typeof me.on === 'object' ? me.on : null; if (eye.on) { game.yaw = atan2(eye.at.x - me.pos.x, eye.at.z - me.pos.z); game.pitch = 0.2; game.place(0, true); eye.back() } this.held = false; if (!this.force) stage.office?.dress?.()
  }
  // in every frame, after the generator
  draw(dt) {
    const { stage, market, hero: h } = this, { items, people, camera } = stage; this.time += dt; if (this.slot && people.mine) { if (this.held) people.mine.worn = { ...people.mine.worn, [this.slot]: this.was }; else if (this.force > 0) people.mine.worn = { ...people.mine.worn, [this.slot]: this.id } } if (this.pal && this.force > 0 && people.mine) people.mine.pet_ = this.id; if (this.fill) stage.game.fill(this.fill); for (const f of this.extra) f(dt); const { room } = this
    if (h.on) { if (h.own) h.q.copy(h.own); else { (this.angle ??= new T.Euler()).set(h.tip, h.turn, h.roll, 'YXZ'); h.q.setFromEuler(this.angle) } A.copy(this.mid).multiplyScalar(h.size).applyQuaternion(h.q); B.copy(h.at).sub(A); items.add(h.id, { at: B, spin: h.q, turn: h.turn, size: h.size, place: this.place, glow: h.glow, spot: false, level: phone ? 1 : 0 }, camera) }
    if (this.puffs.length) { let gone = false; for (const p of this.puffs) { p.t += dt; const k = p.t / p.long; if (k >= 1) { gone = true; continue } p.v.multiplyScalar(exp(-dt * 3.3)); p.v.y += dt * 0.4; p.at.addScaledVector(p.v, dt); market.things.put('puff', { at: p.at, turn: p.turn + k * 1.5, size: p.size * (1 - (1 - min(1, k * 5)) ** 2) * (1 - soft((k - 0.3) / 0.7)), dye: p.dye, room: p.room, far: 40 }, camera) } if (gone) this.puffs = this.puffs.filter(p => p.t < p.long) }
    if (this.beam > 0.01 && room) { const c = this.pale ??= mixed(this.colour), top = this.top ??= new T.Vector3(); top.set(h.at.x, this.place.y + 3.42, h.at.z); A.set(h.at.x, this.place.y + 0.02, h.at.z); market.beams.put({ at: top, to: A, wide: 0.72, colour: c, loud: 0.17 * this.beam, room }); market.beams.pool({ at: A, size: 0.95, colour: c, loud: 0.42 * this.beam, room }); this.shine = this.beam }
    if (this.shine > 0.01 && room) market.beams.rays({ at: C.copy(h.at).addScaledVector(D.copy(h.at).sub(camera.position).normalize(), 0.3), size: (1.05 + 0.08 * sin(this.time * 3)) * (this.wide ?? 1), colour: this.colour, loud: 0.5 * this.shine, room }, camera); this.shine = this.beam
  }
}
const SMOKE = [0.92, 0.88, 0.84]
// ---- the part most shops share: off the shelf, into the light, coins on the counter, a cheer
export function* open(S) {
  const { shop, shelf, hero: h, set, eye, bells, me, market } = S, c = shop.info.counter, light = S.P(...S.light), size = clamp(0.56 / S.big, 0.3, 1.6), desk = S.P(c.x, c.y + 0.06, c.z); S.begin()
  if (shelf) { const at = shop.middleOf(shelf, new T.Vector3()); h.at.copy(at); h.size = shelf.fit.size; h.turn = shelf.turn + shelf.fit.turn + shelf.angle; shelf.gone = 3.2 } else { h.at.set(light.x, S.place.y + 3.2, light.z); h.size = 0.2 } h.on = true; h.glow = 0.4
  eye.shot(S.P(...set.eye), () => B.lerpVectors(S.look, h.at, 0.25), { long: 1.0 }); bells.hop(h.at); me.robot.lookAt(h.at)
  const turn = atan2(S.light[0] - set.me[0], S.light[2] - set.me[1]); yield* all(S.jump(set.me[0], set.me[1], turn), S.fly(light, 0.95, { size, high: 0.75, turns: 1.5 }), once(0.45, () => bells.shine(light)), over(0.95, k => { S.beam = k * k }))
  const from = h.at.y, spin = h.turn; yield* pays(S, desk, (k, s) => { h.turn = spin + s * 3.1; h.at.y = from + 0.05 * sin(s * 3) }); void market
}
// I throw the coins, and the keeper is glad. f: what else happens in every frame
export function* pays(S, desk, f = null, least = 1.2) {
  const { me, shop, stage } = S, long = S.coins(desk); me.robot.play('throw', { loop: false, then: 'idle', again: true, fade: 0.1, speed: 1.3 }); me.robot.feel('excited', 3); let done = false
  yield* over(max(least, long + 0.2), (k, s) => { f?.(k, s); if (!done && s > long) { done = true; shop.keeper?.cheer(); stage.noise?.yay?.(desk, 0.6) } }); if (!done) shop.keeper?.cheer()
}
// it flies to where one wears it, and there it is
export function* onto(S) {
  const { hero: h, bells, me } = S, face = S.toEye(); bells.whoosh(h.at, 0.6)
  yield* all(S.face(face, 0.4), S.fly(o => S.worn(o), 0.65, { high: 0.45, size: S.slot === 'aura' ? 1 : 1.15, turns: 1, end: face }), over(0.65, k => { S.beam = 1 - k })); h.on = false; S.wear(); bells.tada(me.pos); S.party(S.worn()); yield* S.pose()
}
// held up high, with rays behind it, and put away
export function* lift(S, { long = 1.6, side = 0.55 } = {}) {
  const { hero: h, bells, me, stage } = S, face = S.toEye(), size = clamp(0.5 / S.big, 0.16, 1.3), tall = 1.52 + (stage.people.mine?.hatUp ?? 0), over_ = o => o.set(me.pos.x, me.pos.y + (me.up ?? 0) + (me.jump ?? 0) + tall + 0.12 + S.high * size / 2, me.pos.z); h.own = null; bells.whoosh(h.at, 0.6)
  yield* all(S.face(face, 0.4), S.fly(over_, 0.65, { high: 0.4, size, turns: 1, end: S.e.kind === 'card' ? face : null }), over(0.65, k => { S.beam = 1 - k })); S.beam = 0; bells.tada(me.pos); S.party(h.at.clone()); S.wear(); const stop = S.each(dt => { over_(h.at); h.at.y += 0.03 * sin(S.time * 3.4); if (S.e.kind === 'card') h.turn = S.toEye() + 0.5 * sin((S.up_ = (S.up_ ?? 0) + dt) * 2.2); else h.turn += dt * 1.9; S.shine = S.left ?? 1 }); S.wide = 0.72; yield* S.pose({ far: 3.05, up: 1.75, look: 1.28 + (tall - 1.52) * 0.5, long, side, behind: false }); stop()
  const at = h.at.clone(); bells.whoosh(at, 0.3); yield* over(0.28, k => { h.at.lerpVectors(at, B.set(me.pos.x - sin(me.turn) * 0.42, me.pos.y + 0.9, me.pos.z - cos(me.turn) * 0.42), k * k); h.size = size * (1 - 0.92 * k); h.turn += 0.3 }); h.on = false
}
export const home = S => S.slot ? onto(S) : lift(S)
