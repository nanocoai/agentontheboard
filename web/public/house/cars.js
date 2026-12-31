// SPDX-License-Identifier: Apache-2.0
// The small cars in the picture: where each of them is, who sits in it, what one hears and sees of it. How they drive, in plain numbers: wheels.js; what they
// look like: car-shapes.js. One stands on every floor, before the lift; whoever gets in keeps all the office's keys and taps, they only drive now instead of
// walking: me.car (me.js). A tap on the boards drives there, a tap on a seat or a thing to do gets out first. With the lift the car comes along.
//   cars.board(car)   my robot goes there and gets in      cars.out(me)   it gets out      cars.left(me)   it is out, however that came
//   cars.move(car, dt, go, how)   one moment of any car, with all that belongs to it (the race drives the others with it: hall/track.js)
// Whoever has the page open as well sees who drives which car (together.js: n). A car that nobody needs drives home by itself.
import * as T from 'three/webgpu'
import { attribute, positionWorld, smoothstep, texture, vec3 } from 'three/tsl'
import { phone } from '../engine/load.js'
import { uniform } from '../engine/uniform.js'
import { CARS } from './car-shapes.js'
import { Dust } from './dust.js'
import { laid, over, painted, shape, word } from './hall/kit.js'
import { LIFT, MIRROR_AT, RISE, SIT, hardOf, landOf, nearest, parksOf, route, standable, wider } from './plan.js'
import { AXLE, KINDS, Pilot, WIDE, Wheels, carsOf, landFor, wrap } from './wheels.js'
const { PI, abs, atan2, cos, exp, floor, hypot, max, min, random, round, sin } = Math, clamp = (x, a, b) => max(a, min(b, x)), smooth = t => t * t * (3 - 2 * t), pick = l => l[floor(random() * l.length)]
const DOOR = [-7.85, 7.55], ROOM = 0.46 /* so much room a car has at each side when it finds its way alone */, MOST = 24, MARKS = phone ? 90 : 220, HOME = 5 /* seconds: a car that stands around nobody needs */
const M = new T.Matrix4(), M2 = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(0, 0, 0, 'YXZ'), P = new T.Vector3(), S = new T.Vector3(), NONE = new T.Matrix4().makeScale(0, 0, 0)
// what colleagues say when one drives past them (words over a head that nobody said: they are jokes, like in the halls)
const PAST = ['Merge lane!', 'Beep beep!', 'Is this the critical path?', 'Straight to production!', 'I was standing there!', 'Speed limit: one deploy per hour.', 'Fast-forward merge!', 'Who gave you a license?', 'Mind the coffee!'], BUMP = ['Ouch. Merge conflict.', 'Sorry! Rebasing.', 'My fault. git blame me.', 'That was a soft crash.', 'It worked in staging.'], WALL = ['Wall found.', 'Segmentation fault.', 'Unexpected wall.', 'Exit code 1.', 'Turning is a feature.']
export class Cars {
  constructor(s) {
    Object.assign(this, { s, all: [], t: 0, lands: new Map(), group: new T.Group(), said: -9, look: new T.Vector3(), looks: false, marks: { n: 0, f: null } }); this.group.name = 'cars'; const skin = painted(s.light), fine = phone ? 0.6 : 1, add = (g, n) => { const o = new T.InstancedMesh(g, skin, n); o.count = 0; o.frustumCulled = false; o.castShadow = true; o.layers.enable(2); this.group.add(o); return o }
    this.sets = Object.fromEntries(KINDS.map(({ id }) => [id, { body: add(shape(CARS[id].body, { seed: 2, fine }), MOST), wheel: add(shape(CARS[id].wheel, { seed: 2, fine }), MOST * 4), helm: add(shape(CARS[id].helm, { seed: 2, fine }), MOST) }])); this.park = this.places(); this.skids = this.skid(); this.dust = new Dust(s); s.scene.add(this.group); this.lay(); this.offer(); s.eye.who = () => this.ahead() ?? s.game.me.robot.at
  }
  /** Everything that needs a shader, so that it has one before somebody sees it (main.js). */
  get meshes() { return this.group.children }
  // ---- which cars there are: one on each floor, four on the race track. A new floor brings its own
  lay() {
    const { plan } = this.s; this.sign = plan.sign; const old = this.all; this.all = carsOf(plan.floors.map(q => q.way)).map(c => { const was = old[c.n]; if (was && was.home.f === c.f && was.kind === c.kind) return was; const home = { f: c.f, x: c.x, z: c.z, turn: c.turn }; return { n: c.n, kind: c.kind, look: CARS[c.kind.id], home, f: c.f, pit: c.pit, w: new Wheels(c.kind, this.land(c.f), home), by: null, spun: 0, lean: 0, nick: 0, squash: 0, idle: 0, goes: null, beat: 0, fast: 0 } })
  }
  /** What a car has to know of floor f (what people have put beside their desks belongs to it). */
  land(f) { const { house, desk } = this.s, place = house.byFloor[f][0], map = desk?.map(place) ?? place.kind; let l = this.lands.get(map); if (!l) { const { kind } = place, g = landOf(kind).ground, step = kind !== 'roof' && !kind.startsWith('hall-'); this.lands.set(map, l = Object.assign(landFor(kind, hardOf(map), (x, z) => max(g?.(x, z) ?? 0, step && hypot(x - MIRROR_AT.x, z - MIRROR_AT.z) < MIRROR_AT.r ? 0.08 : 0)), { map })) } return l }
  on(f) { return this.all.filter(c => c.f === f && !c.lift) }
  /** Is it where it belongs? */
  home(c) { return c.f === c.home.f && hypot(c.w.x - c.home.x, c.w.z - c.home.z) < 0.12 && abs(wrap(c.w.turn - c.home.turn)) < 0.2 }
  // ---- getting in and out. side: the free place beside it, [x, z]; to: rather there
  side(c, to = null) {
    const { x, z, turn } = c.w, { map } = this.land(c.f), s = sin(turn), o = cos(turn); let best = null, low = 1e9; for (const [a, b, bad] of [[1, -0.1, 0], [-1, -0.1, 0], [0.85, -0.85, 0.25], [-0.85, -0.85, 0.25], [0, -1.25, 0.5], [0.9, 0.9, 0.5], [-0.9, 0.9, 0.5], [0, 1.4, 0.8]]) { const X = x + a * 0.88 * o + b * s, Z = z - a * 0.88 * s + b * o; if (!standable(map, X, Z) || this.all.some(q => q !== c && q.f === c.f && hypot(q.w.x - X, q.w.z - Z) < 0.95)) continue; const v = bad + (to ? hypot(to[0] - X, to[1] - Z) * 0.6 : (Z < z ? 0.12 : 0) /* (rather to the front, where one sees who gets out) */); if (v < low) { low = v; best = [X, Z] } } return best ?? nearest(map, x, z) ?? [x, z]
  }
  /** The place where its driver sits, on the measure of the world. */
  seat(c, out = new T.Vector3()) { const [y, z] = c.look.seat; return out.set(c.w.x + sin(c.w.turn) * z, c.f * RISE + c.w.y + y - SIT, c.w.z + cos(c.w.turn) * z) }
  board(c) {
    const { game } = this.s, { me } = game; if (c.by || me.car === c) return false; c.goes = null; c.idle = 0; const at = this.seat(c), { turn } = c.w, side = this.side(c, [me.pos.x, me.pos.z])
    const get = () => { if (me.mode !== 'walk' || me.floor !== c.f || me.car || c.by || hypot(me.pos.x - c.w.x, me.pos.z - c.w.z) > 2.6) return; me.sit(this.seat(c), c.w.turn, 'type', null, this.side(c, [me.pos.x, me.pos.z])); me.climbs = c }
    if (me.mode === 'walk' && !me.car && me.floor === c.f && hypot(me.pos.x - at.x, me.pos.z - at.z) < 1.5) { get(); return true } return game.visit({ floor: c.f, x: at.x, z: at.z, turn: null, seat: { x: at.x, z: at.z, turn, out: side } }, get)
  }
  /** It sits in it now (me.js, work). */
  enter(me, c) {
    const { eye, noise } = this.s; if (c.by) { me.stand(); return } Object.assign(me, { mode: 'walk', chair: null, climbs: null, car: c, v: [0, 0], jump: 0, rise: 0, busy: 0, act: null }); c.by = 'me'; c.goes = null; c.w.land = this.land(c.f); c.w.u = c.w.w = 0; this.since = this.t; this.rode = 0; this.was = eye.inTo; if (eye.mode === 'floor') { if (!this.calm) eye.inTo = 1; eye.wideTo = this.wide(c.f) }
    me.robot.play('type', { speed: 0.02, fade: 0.2 }); me.feel('excited', 3); c.squash = 0.12; this.motor?.stop(); this.motor = noise?.on ? new Motor(noise, c.kind.id) : null; this.starts(c); this.said = this.t; this.s.names?.jokes(this.s.people.mine, c.kind.line, { tone: 'joy', long: 2.6 })
  }
  /** How much farther away the eye is while one drives there. */
  wide(f) { return this.s.plan.floors[f]?.way === 'hall-track' ? 0.75 : 0.5 }
  /** Nobody drives it any more. (Me: on foot again, or already somewhere else) */
  left(me) { const c = me.car, { eye } = this.s; if (!c) return; me.car = null; c.by = null; c.idle = 0; c.lift = false; this.looks = false; this.motor?.stop(); this.motor = null; me.v = [0, 0]; me.up = c.w.y; me.jump = me.rise = 0; me.robot.tiltTo = 0; me.robot.reach = null; me.robot.lookAt(null); me.robot.group.rotation.order = 'XYZ'; eye.wideTo = 0; if (this.was !== undefined && eye.mode === 'floor' && eye.inTo > 0.98) eye.inTo = this.was; this.was = undefined; this.quiet() }
  /** Out of it, to the side. go: rather that way */
  out(me, go = null) { const c = me.car; if (!c || me.mode !== 'walk') return; const at = this.seat(c), l = go && hypot(...go) > 0.3 ? [c.w.x + go[0] * 2, c.w.z + go[1] * 2] : null, out = this.side(c, l), { turn } = c.w; this.left(me); me.chair = { at, turn, how: 'type', out, from: me.pos.clone(), t: 1 }; me.stand(); c.squash = 0.08; this.sound(0.1, (n, b, t) => { n.tone(b, 'triangle', 170, t, 0.08, 0.8, { slide: 0.6 }); n.hiss(b, t, 0.05, 0.4, 700, 0.8) }) }
  // ---- driving. go: which way, x and z of the world, 0 to 1 long (me.js, walk)
  drive(me, dt, go, run) {
    const c = me.car, { w } = c; this.move(c, dt, go, { run, more: this.race?.more?.(c) ?? 1 }); me.pos.set(w.x, me.floor * RISE, w.z); me.v = [w.u, w.w]; if (me.busy > 0) me.busy -= dt; else me.act = null; this.sits(me, c, dt, go)
  }
  /** My robot, in it: on its seat, both hands at the wheel, its eyes where it goes. */
  sits(me, c, dt, go = [0, 0]) {
    const { w, look } = c, r = me.robot; me.turn = w.turn; me.speed = me.real = w.speed; me.up = this.land(c.f).ground(w.x, w.z); me.jump = max(0, w.y - me.up); if (!(me.busy > 0)) r.play('type', { speed: 0.02, fade: 0.15 }); this.pose(c, this.y(c)); P.set(0, look.seat[0] - SIT, look.seat[1]).applyMatrix4(M); r.at.copy(P); r.group.rotation.order = 'YXZ'; r.group.rotation.set(c.nick - w.rose, w.turn, c.lean); r.tiltTo = clamp(-w.yaw * 0.05, -0.16, 0.16)
    this.holds(c, me.busy > 0 ? null : r); if (me.busy > 0) r.reach = null; const l = hypot(...go), a = l > 0.1 ? atan2(go[0], go[1]) : w.turn, d = clamp(wrap(a - w.turn), -0.9, 0.9); if (w.speed > 0.4 || l > 0.1) r.lookAt((this.gaze ??= new T.Vector3()).set(w.x + sin(w.turn + d) * 4, r.at.y + 0.95, w.z + cos(w.turn + d) * 4)); else r.lookAt(null); this.rode += w.speed * dt
    // where the eye looks: a little ahead, softly
    const k = 1 - exp(-dt * 3.2), v = this.calm ? 0 : 0.34; if (!this.looks) { this.look.set(w.x, r.at.y, w.z); this.looks = true } this.look.x += (w.x + w.u * v - this.look.x) * k * (this.calm ? 9 : 1); this.look.z += (w.z + w.w * v - this.look.z) * k * (this.calm ? 9 : 1); this.look.y = r.at.y; if (this.calm) this.look.set(w.x, r.at.y, w.z)
  }
  /** Both hands of robot r at the wheel, wherever that is just now. */
  holds(c, r) { if (!r) return; const { hold: [x, y], wheelAt: [Y, Z, lean], seat } = c.look, l = c.hands ??= [new T.Vector3(), new T.Vector3()], a = this.helm(c), k = cos(a), s = sin(a), o = cos(lean), q = sin(lean); l.forEach((v, i) => { const u = i ? -x : x, X = u * k - y * s, W = u * s + y * k; v.set(X, Y + W * o - seat[0] + SIT + 0.02, Z + W * q - seat[1]) }); r.reach = l }
  helm(c) { return -c.w.steer * 2.3 }
  ahead() { const { me } = this.s.game; return me.car && this.looks && !me.rides ? this.look : null }
  /** One moment of a car: it drives, and what it meets notices it. how: { run, more, posts } */
  move(c, dt, go, how = {}) {
    const { w } = c, mine = c.by === 'me', seen = this.sees(c), was = w.along; if (w.land.map !== this.land(c.f).map) w.land = this.land(c.f); w.step(dt, go, { ...how, posts: how.posts ?? this.posts(c) }); c.spun += w.along * dt; c.idle = 0
    const soft = 1 - exp(-dt * 9); c.lean += (clamp(w.yaw * w.speed * 0.011 * (w.air ? 0.3 : 1), -0.12, 0.12) - c.lean) * soft; c.nick += (clamp((was - w.along) / max(dt, 1e-3) * 0.0062, -0.075, 0.09) - c.nick) * soft; c.squash *= exp(-dt * 7)
    if (w.fell > 1) { c.squash = clamp(w.fell * 0.055, 0.05, 0.22); if (seen) { this.puffs(c, 5, 0.9); this.sound(0.2, (n, b, t) => { n.tone(b, 'sine', 90, t, 0.16, 0.9, { slide: 0.5 }); n.hiss(b, t, 0.07, 0.5, 500, 0.7) }, c); if (mine && w.fell > 2) this.s.game.me.feel('joy', 1.6) } }
    if (w.hit) this.hits(c); if (!seen) return
    // what one sees of it: marks and smoke when it slides, dust on the grass, what its pipe blows out
    if (w.slip > 0.25) this.draws(c, w.slip); else c.trace = null; c.beat -= dt; if (c.beat < 0) { c.beat = 0.055; if (w.slip > 0.5 && w.speed > 1.6) this.puffs(c, 1, 0.4 + 0.3 * w.slip, true); if (w.onGrass && w.speed > 2) this.s.bits?.burst({ at: { x: w.x - sin(w.turn) * 0.4, y: this.y(c) + 0.06, z: w.z - cos(w.turn) * 0.4, floor: this.y(c) }, n: 2, fast: 1.4, up: 1.5, wide: 1, long: 0.7, colours: ['#4c9a3f', '#6db24f', '#7a5a34'], size: 0.022, fall: 9 }); if (w.boost > 0) this.s.bits?.burst({ at: { x: w.x - sin(w.turn) * 0.7, y: this.y(c) + 0.25, z: w.z - cos(w.turn) * 0.7, floor: this.y(c) }, kind: 'spark', n: 3, fast: 0.9, up: 0.5, wide: 1, long: 0.4, colours: ['#6fe0ff', '#ffffff', '#ffb03a'], size: 0.07, fall: 0 }) }
    c.pipe = (c.pipe ?? 0) - dt * (0.5 + w.speed * 0.4); if (c.pipe < 0 && c.by) { const old = c.kind.id === 'legacy'; c.pipe = old ? 0.34 : 1.5; if (old || c.kind.id === 'hotfix') this.blows(c, old ? 0.5 : 0.16) } if (mine) this.passes(c)
  }
  y(c) { return this.s.game.me.high(c.lift ? c.up : c.f, (c.lift ? c.up * RISE : c.f * RISE) + c.w.y) }
  sees(c) { const { house, launch } = this.s; return !house.away && !launch.film && !!house.seen?.includes(c.f) }
  get calm() { return document.documentElement.classList.contains('calm') || (this.less ??= matchMedia('(prefers-reduced-motion: reduce)')).matches }
  // everything round that is in its way: people, and the other cars (two circles each)
  posts(c) {
    const { people } = this.s, l = []; for (const p of people.all) { if (p.you || p.floor !== c.f || p.lift !== undefined || p.spot?.lie || p.remote && p.car !== undefined && p.car !== null) continue; const dx = p.at.x - c.w.x, dz = p.at.z - c.w.z; if (dx * dx + dz * dz > 4) continue; l.push({ x: p.at.x, z: p.at.z, r: p.pet ? 0.16 : p.sits ? 0.2 : 0.27, y: p.at.y - c.f * RISE, p, hit: () => this.met(c, p) }) }
    for (const o of this.all) { if (o === c || o.f !== c.f || o.lift) continue; const { w } = o; if (hypot(w.x - c.w.x, w.z - c.w.z) > 2.4) continue; const s = sin(w.turn) * AXLE, k = cos(w.turn) * AXLE; for (const q of [1, -1]) l.push({ x: w.x + s * q, z: w.z + k * q, r: WIDE, y: w.y, u: w.u, w: w.w, car: o, ...(o.by && { weight: o.kind.weight }), hit: (_, nx, nz, v) => this.rams(c, o, nx, nz, v) }) } return l
  }
  // ---- what happens
  met(c, p) {
    if (c.by !== 'me' || (p.bumped ?? -9) > this.t - 1.2) return; p.bumped = this.t; const r = p.robot; r?.hop?.(1); r?.feel?.('surprised', 1.4); this.s.game.me.feel('oops', 1.6); if (this.t - this.said > 3) { this.said = this.t; this.s.names?.jokes(this.s.people.mine, pick(BUMP), { tone: 'joy', long: 2.4 }) }
  }
  rams(c, o, nx, nz, v) { if (!o.by) { o.squash = min(0.16, v * 0.05); o.lean = clamp(-(nx * cos(o.w.turn) - nz * sin(o.w.turn)) * v * 0.03, -0.12, 0.12) } else { o.w.u -= nx * v * 0.5 * c.kind.weight / o.kind.weight; o.w.w -= nz * v * 0.5 * c.kind.weight / o.kind.weight } }
  hits(c) {
    const { w } = c, v = w.hit, mine = c.by === 'me', [x, z] = w.hitAt, y = this.y(c), soft = w.tyre; c.squash = max(c.squash, min(0.2, v * 0.035)); if (!this.sees(c) || (c.bumped ?? -9) > this.t - 0.16) return; c.bumped = this.t
    this.sound(min(0.34, 0.06 + v * 0.05), (n, b, t) => { if (soft) { n.tone(b, 'sine', 150, t, 0.2, 0.9, { slide: 0.45 }); n.tone(b, 'triangle', 300, t, 0.1, 0.4, { slide: 1.7 }) } else { n.tone(b, 'triangle', c.kind.id === 'mvp' ? 110 : 190, t, 0.12, 0.8, { slide: 0.6 }); n.hiss(b, t, 0.06, 0.7, c.kind.id === 'mvp' ? 420 : 1300, 0.8) } if (c.kind.id === 'duck') n.tone(b, 'square', 900, t + 0.02, 0.14, 0.24, { slide: 1.5 }) }, c)
    if (v > 1.6) this.s.bits?.burst({ at: { x, y: y + 0.3, z, floor: y }, kind: soft ? 'spark' : 'star', n: 3 + round(min(8, v * 1.4)), fast: 1.6 + v * 0.2, up: 1.6, wide: 1, long: 0.7, size: 0.05 }); if (!mine) return; const { me } = this.s.game; this.s.input?.pad && this.s.input.rumble?.(min(1, v * 0.16), 120); me.feel(v > 3.4 ? 'oops' : 'surprised', 1); if (v > 3.6 && !this.calm) this.s.smacks.kick = max(this.s.smacks.kick ?? 0, min(0.5, v * 0.055)); if (v > 4 && !w.hitBy && this.t - this.said > 4) { this.said = this.t; this.s.names?.jokes(this.s.people.mine, pick(WALL), { tone: 'calm', long: 2 }) }
  }
  // past a desk: the paper flies up. Past a colleague: they look, and somebody says something
  passes(c) {
    const { w } = c, { people, bits, names } = this.s; if (w.speed < 3.6 || (this.paper ?? 0) > this.t) return; const l = people.all.filter(p => !p.you && !p.pet && p.soul && !p.trip && p.floor === c.f && hypot(p.at.x - w.x, p.at.z - w.z) < 1.9); this.paper = this.t + 0.35; if (!l.length) return; const p = l.sort((a, b) => hypot(a.at.x - w.x, a.at.z - w.z) - hypot(b.at.x - w.x, b.at.z - w.z))[0]; if ((p.blown ?? -9) > this.t - 7) return; p.blown = this.t; const y = this.y(c)
    if (p.sits) { const a = p.turn, x = p.at.x + sin(a) * 0.62, z = p.at.z + cos(a) * 0.62; bits?.burst({ at: { x, y: y + 0.82, z, floor: y }, n: 7, fast: 1.5, up: 2.3, wide: 1, long: 2.2, colours: ['#fdfaf2', '#f3efe4', '#fff6c9'], size: 0.085, fall: 2.6, drag: 1.7 }); this.sound(0.07, (n, b, t) => n.hiss(b, t, 0.34, 0.6, 2300, 0.7, 'bandpass', 0.5), c) } p.robot?.feel?.('surprised', 1.2); if (this.t - this.said > 3.6) { this.said = this.t; names?.jokes(p, pick(PAST), { tone: 'joy', long: 2.3 }) }
  }
  /** The key to jump, a tap on oneself: each car has its own horn, and hops with it. */
  horn(c = this.s.game.me.car) {
    if (!c || (c.honked ?? -9) > this.t - 0.28) return; c.honked = this.t; const mine = c.by === 'me'; if (!c.w.air) { c.w.hop(mine && !this.calm ? 1.7 : 1.1); c.squash = -0.1 } this.sound(0.2, (n, b, t) => HORNS[c.kind.id](n, b, t), c); if (mine) { this.s.game.me.feel('joy', 1.4); this.s.input?.pad && this.s.input.rumble?.(0.2, 60) } const { people } = this.s; for (const p of people.all) if (!p.you && p.soul && !p.trip && p.floor === c.f && hypot(p.at.x - c.w.x, p.at.z - c.w.z) < 4 && (p.heard ?? -9) < this.t - 5) { p.heard = this.t; p.robot?.hop?.(0.5); p.robot?.feel?.('surprised', 1) }
  }
  starts(c) { this.sound(0.13, (n, b, t) => { if (c.kind.id === 'legacy') for (let i = 0; i < 5; i++) n.tone(b, 'sawtooth', 44 + i * 5, t + i * 0.13, 0.1, 0.8, { slide: 0.7 }); else if (c.kind.id === 'duck') HORNS.duck(n, b, t); else n.tone(b, 'sawtooth', 70, t, 0.4, 0.5, { slide: 2.4, attack: 0.05 }) }, c) }
  sound(loud, make, c = null) { const { noise: n, game, eye } = this.s; if (n?.on && n.now && game.mode === 'me' && (!c || c.f === eye.floor)) make(n, n.bus(loud * (c && c.by !== 'me' ? 0.5 : 1), c ? clamp((c.w.x - 2.5) / 14, -0.7, 0.7) : 0, 0.3), n.now) }
  // ---- dust and smoke, marks on the boards
  puffs(c, n, thick, back = false) { const { w } = c, y = this.y(c); for (let i = 0; i < n; i++) { const s = random() < 0.5 ? -1 : 1, a = back ? -0.45 : random() - 0.5; this.dust.add({ x: w.x + sin(w.turn) * a + cos(w.turn) * s * 0.34, y: y + 0.06, z: w.z + cos(w.turn) * a - sin(w.turn) * s * 0.34, vx: -w.u * 0.12 + (random() - 0.5) * 0.7, vy: 0.35 + random() * 0.4, vz: -w.w * 0.12 + (random() - 0.5) * 0.7, from: 0.08, to: 0.34 + random() * 0.3, long: 0.6 + random() * 0.5, thick: thick * 0.55, drag: 2.2, floor: y - 0.05 }) } }
  blows(c, thick) { const { w, look } = c; this.pose(c, this.y(c)); P.set(...look.pipe).applyMatrix4(M); this.dust.add({ x: P.x, y: P.y, z: P.z, vx: -sin(w.turn) * 0.5 + w.u * 0.3, vy: 0.32, vz: -cos(w.turn) * 0.5 + w.w * 0.3, from: 0.045, to: 0.2 + thick * 0.4, long: 0.8 + thick, thick, drag: 1.5 }) }
  skid() {
    const g = new T.BufferGeometry(), n = MARKS * 4, idx = []; g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('ink', new T.BufferAttribute(new Float32Array(n * 2), 2).setUsage(T.DynamicDrawUsage)); for (let i = 0; i < MARKS; i++) { const a = i * 4; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) } g.setIndex(idx); this.clock = uniform(0); const m = over({ polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: T.DoubleSide }), ink = attribute('ink', 'vec2'); m.fragmentNode = laid(this.s.light, vec3(0.012), ink.x.mul(smoothstep(2.2, 6.5, this.clock.sub(ink.y)).oneMinus())); const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 1; o.visible = false; this.group.add(o); return o
  }
  draws(c, much) {
    const { w } = c, { marks, skids } = this, y = this.y(c) + 0.012; if (w.air || c.f !== this.s.eye.floor) { c.trace = null; return } const s = sin(w.turn), o = cos(w.turn), now = [-1, 1].map(q => [w.x - s * 0.44 + o * q * 0.35, w.z - o * 0.44 - s * q * 0.35]), old = c.trace; if (old && hypot(now[0][0] - old[0][0], now[0][1] - old[0][1]) < 0.07) return; c.trace = now; if (!old || hypot(now[0][0] - old[0][0], now[0][1] - old[0][1]) > 0.6) return
    const pos = skids.geometry.attributes.position, ink = skids.geometry.attributes.ink; now.forEach((b, k) => { const a = old[k], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * 0.045, nz = (b[0] - a[0]) / l * 0.045, i = marks.n++ % MARKS * 4; [[a, 1], [a, -1], [b, 1], [b, -1]].forEach(([p, v], j) => { pos.setXYZ(i + j, p[0] + nx * v, y, p[1] + nz * v); ink.setXY(i + j, 0.55 * much, this.t) }) }); pos.needsUpdate = ink.needsUpdate = true; skids.visible = true; marks.last = this.t; marks.f = c.f
  }
  // the place painted on the boards before the lift
  places() {
    const e = document.createElement('canvas'), c = e.getContext('2d'); e.width = 420; e.height = 276; c.strokeStyle = 'rgba(255,255,255,.92)'; c.lineWidth = 11; c.lineCap = 'round'; c.setLineDash([46, 24]); c.beginPath(); c.roundRect(9, 9, 402, 258, 30); c.stroke(); c.setLineDash([]); c.globalAlpha = 0.92; word(c, 'P', 120, 150, { x: 76, y: 104, colour: '#ffffff', weight: 700 }); word(c, 'max. 1 deploy', 260, 40, { x: 260, y: 236, colour: '#ffffff', weight: 600 })
    const map = new T.CanvasTexture(e), m = over({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), t = texture(map); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; m.fragmentNode = laid(this.s.light, t.rgb.mul(this.s.light.air(positionWorld.add(vec3(0, 0.55, 0)), vec3(0, 1, 0))), t.a.mul(0.8)); const o = new T.InstancedMesh(new T.PlaneGeometry(1.78, 1.17).rotateX(-PI / 2), m, MOST); o.count = 0; o.frustumCulled = false; o.renderOrder = 1; this.group.add(o); return o
  }
  // ---- drawing. M: where the body is
  pose(c, y) { const { w } = c; M.compose(P.set(w.x, y, w.z), Q.setFromEuler(E.set(c.nick - w.rose, w.turn, c.lean, 'YXZ')), S.set(1 + c.squash * 0.4, 1 - c.squash, 1 + c.squash * 0.4)); return M }
  put(c, n) {
    const { w, look } = c, y = this.y(c), { body, wheel, helm } = this.sets[c.kind.id], i = n[c.kind.id] = (n[c.kind.id] ?? -1) + 1; if (i >= MOST) return; body.setMatrixAt(i, this.pose(c, y)); { const [Y, Z, lean] = look.wheelAt; helm.setMatrixAt(i, M2.compose(P.set(0, Y, Z), Q.setFromEuler(E.set(lean, 0, this.helm(c), 'XYZ')), S.set(1, 1, 1)).premultiply(M)) } M2.compose(P.set(w.x, y, w.z), Q.setFromEuler(E.set(-w.rose, w.turn, 0, 'YXZ')), S.set(1, 1, 1))
    for (let k = 0; k < 4; k++) { const front = k < 2 ? 0 : 1, side = k % 2 ? 1 : -1, r = look.r[front]; M.compose(P.set(side * look.wide, r, look.axles[front]), Q.setFromEuler(E.set(c.spun / r, front ? 0 : w.steer, 0, 'YXZ')), S.set(look.thick[front], r, r)); wheel.setMatrixAt(i * 4 + k, M.premultiply(M2)) }
  }
  // ---- others, on their own screens: who drives which one (staff.js, follow: p.car)
  others(dt) {
    const { people } = this.s, now = new Set(); for (const p of people.staff?.by.values() ?? []) { const c = p.remote && p.car !== undefined && p.car !== null ? this.all[p.car] : null; if (!c || c.by === 'me') continue; now.add(c); if (c.by !== p) { c.by = p; c.goes = null; c.w.land = this.land(p.floor) } const { w } = c, f = p.lift !== undefined, x = p.at.x, z = p.at.z, u = (x - w.x) / max(dt, 1e-3), v = (z - w.z) / max(dt, 1e-3), far = hypot(x - w.x, z - w.z) > 1.5; c.f = clamp(round(p.floor), 0, this.s.house.n); c.lift = f; c.up = p.lift ?? c.f; const was = w.turn; w.x = x; w.z = z; w.turn = p.turn; w.y = f ? 0 : max(0, p.at.y - c.f * RISE); if (!far) { const k = 1 - exp(-dt * 8); w.u += (u - w.u) * k; w.w += (v - w.w) * k } w.speed = hypot(w.u, w.w); w.along = w.u * sin(w.turn) + w.w * cos(w.turn); w.yaw += (wrap(w.turn - was) / max(dt, 1e-3) - w.yaw) * (1 - exp(-dt * 6)); w.steer = clamp(w.yaw * 0.2, -0.5, 0.5); c.spun += w.along * dt; c.lean += (clamp(w.yaw * w.speed * 0.011, -0.1, 0.1) - c.lean) * (1 - exp(-dt * 6)); c.squash *= exp(-dt * 7)
      const r = p.robot; if (r && this.sees(c)) { this.pose(c, this.y(c)); P.set(0, c.look.seat[0] - SIT, c.look.seat[1]).applyMatrix4(M); r.at.copy(P); r.group.rotation.order = 'YXZ'; r.group.rotation.set(0, w.turn, c.lean); this.holds(c, r) } }
    for (const c of this.all) if (c.by && c.by !== 'me' && c.by.soul && !now.has(c)) { const r = c.by.robot; if (r) { r.group.rotation.order = 'XYZ'; r.reach = null } c.by = null; c.lift = false; c.w.put(c.w.x, c.w.z, c.w.turn); c.idle = 0 }
  }
  // ---- a car that nobody needs drives home by itself. Nobody sees it: it is there
  rests(c, dt) {
    const { w } = c; if (c.by || c.held) return; if (c.goes) { const p = c.goes; if (p.over) { c.goes = null; if (this.home(c) || hypot(w.x - c.home.x, w.z - c.home.z) < 0.7) { c.settles = true } else if (p.gaveUp) c.idle = -6; return } this.move(c, dt, p.go(dt, w).map(v => v * 0.62)); return }
    if (c.settles) { w.u = w.w = 0; w.speed = w.along = 0; const k = 1 - exp(-dt * 5); if (c.f === c.home.f) { w.x += (c.home.x - w.x) * k; w.z += (c.home.z - w.z) * k; w.turn = wrap(w.turn + wrap(c.home.turn - w.turn) * k); w.yaw = 0; w.steer *= 1 - k } if (this.home(c)) c.settles = false; return }
    if (w.speed > 0.02 || w.air > 0 || abs(c.lean) > 0.002 || c.squash > 0.002) this.move(c, dt, [0, 0]); if (this.home(c)) { c.idle = 0; return } c.idle += dt; const seen = this.sees(c) && this.s.game.mode === 'me' && this.s.eye.floor === c.f, { me } = this.s.game, near = seen && me.floor === c.f && hypot(me.pos.x - w.x, me.pos.z - w.z) < 3.2; if (c.idle < (near ? 45 : seen ? HOME : 1.5)) return; c.idle = 0
    if (!seen) { c.f = c.home.f; w.land = this.land(c.f); w.put(c.home.x, c.home.z, c.home.turn); c.lean = c.nick = c.squash = 0; return } if (c.f !== c.home.f) { this.puffs(c, 7, 0.9); this.s.noise?.puff?.(); c.f = c.home.f; w.land = this.land(c.f); w.put(c.home.x, c.home.z, c.home.turn); return } c.goes = this.pilot(c, [c.home.x, c.home.z])
  }
  /** Its own way to [x, z] of its floor. */
  pilot(c, to, o) { const map = wider(this.land(c.f).map, ROOM), { x, z } = c.w; return new Pilot(route(map, x, z, ...to), o) }
  /** It is there now (one looks at another floor and wants to drive on there). */
  bring(f) { const { me } = this.s.game, c = me.car; if (!c) return; me.trip?.drop?.(); Object.assign(me, { trip: null, mode: 'walk', floor: f, rides: false }); c.f = f; c.lift = false; c.w.land = this.land(f); c.w.put(...DOOR, PI / 2); this.s.eye.wideTo = this.wide(f); me.on = me.inRoom = me.room(f); me.pos.set(DOOR[0], f * RISE, DOOR[1]); this.looks = false; this.s.noise?.puff?.() }
  haul(c, to) { return new Haul(this, c, to) }
  // ---- who walks: around a car that stands somewhere. (x, z: where I would be → where I am)
  keep(me, x, z) { for (const c of this.all) { if (c.f !== me.floor || c.lift || c.w.y > 0.7) continue; const { w } = c; if (abs(w.x - x) > 1.6 || abs(w.z - z) > 1.6) continue; const s = sin(w.turn), o = cos(w.turn), a = clamp((x - w.x) * s + (z - w.z) * o, -0.42, 0.42), dx = x - w.x - s * a, dz = z - w.z - o * a, d = hypot(dx, dz), r = 0.66; if (d < r && d > 1e-3) { x = w.x + s * a + dx / d * r; z = w.z + o * a + dz / d * r } } return [x, z] }
  /** For the others who walk there (staff.js, crowd_). */
  round(f) { return this.all.filter(c => c.f === f && !c.lift && !this.home(c)).flatMap(({ w }) => [1, -1].map(q => ({ x: w.x + sin(w.turn) * 0.32 * q, z: w.z + cos(w.turn) * 0.32 * q }))) }
  // ---- what one can do: near it, and with a tap from anywhere on its floor
  offer() {
    const { office, eye } = this.s; if (!office) return; const V = new T.Vector3(), at = c => V.clone().set(c.w.x, c.f * RISE, c.w.z), mine = (see, me) => { const c = me.car; if (c) { if (c.w.speed < 0.7 && !this.race?.runs) see('do', 'car out', at(c), 9, 'Get out', { up: 2.1, bias: 0.2, act: () => this.out(me) }); return } if (me.mode === 'walk') for (const q of this.on(me.floor)) if (!q.by && !q.held) see('do', `car ${q.n}`, at(q), 1.75, `Drive ${q.kind.name}`, { up: 1.35, bias: -0.12, act: () => this.board(q) }) }; mine.drives = true; office.add(mine)
    ;(office.points ??= []).push(see => { const f = eye.floor, raise = this.s.house.raised(f); for (const q of this.on(f)) if (!q.by && !q.held) see('do', `car ${q.n}`, at(q), 0.45, `Drive ${q.kind.name}`, { raise, wide: 0.75, up: 0, act: () => this.board(q) }) })
  }
  quiet() { this.squeal?.(0) }
  update(dt, camera) {
    const { s } = this, { house, plan, game, light } = s, { me } = game; this.t += dt; this.clock.value = this.t; if (this.sign !== plan.sign) this.lay(); this.others(dt); for (const c of this.all) this.rests(c, dt)
    // what one hears of mine: how fast it is, and its tyres
    const c = me.car; if (c) s.eye.wideTo = this.wide(s.eye.floor); if (c && this.motor) { const pan = clamp((c.w.x - 2.5) / 14, -0.6, 0.6), here = game.mode === 'me' && s.eye.floor === (c.lift ? round(c.up) : c.f) && !s.launch.film; this.motor.set(c.w.speed / 9, here ? 1 : 0, pan, c.w.boost > 0); if (s.noise.on) { this.squeal ??= s.noise.stream(1900, 7); this.squeal(here && c.w.slip > 0.3 && !c.w.onGrass ? 0.02 * c.w.slip * min(1, c.w.speed / 4) : 0, 0.86 + c.w.speed * 0.03) } } else if (c && s.noise?.on && !this.motor) this.motor = new Motor(s.noise, c.kind.id)
    const shows = this.group.visible = !house.away && !s.launch.film; if (!shows) return; const n = {}, seen = house.seen ?? []; for (const q of this.all) if (seen.includes(q.lift ? clamp(round(q.up), 0, house.n) : q.f) || q.by === 'me') this.put(q, n)
    for (const { id } of KINDS) { const { body, wheel, helm } = this.sets[id], k = min(MOST, (n[id] ?? -1) + 1); body.count = helm.count = k; wheel.count = k * 4; body.visible = wheel.visible = helm.visible = k > 0; if (k) body.instanceMatrix.needsUpdate = wheel.instanceMatrix.needsUpdate = helm.instanceMatrix.needsUpdate = true }
    let i = 0; for (const f of seen) for (const q of parksOf(plan.floors[f]?.way ?? 'roof')) if (plan.floors[f]?.way !== 'hall-track' && i < MOST) this.park.setMatrixAt(i++, M.makeTranslation(q.x, house.y(f) + 0.011, q.z)); this.park.count = i; this.park.visible = i > 0; this.park.instanceMatrix.needsUpdate = true
    if (this.skids.visible && (this.t - this.marks.last > 6.6 || this.marks.f !== s.eye.floor)) { this.skids.visible = false; this.skids.geometry.attributes.ink.array.fill(0); this.skids.geometry.attributes.ink.needsUpdate = true } this.dust.tone.value.setScalar(0.34 + 0.4 * min(1, light.sun.value.x / 5.1)); this.dust.update(dt, camera)
  }
}
// ---- on its own way with somebody in it: to a place of this floor, or with the lift to another one. The same words as a way on foot (ways.js, Way)
class Haul {
  constructor(cars, car, to) { Object.assign(this, { cars, car, to, floor: car.f, at: new T.Vector3(car.w.x, car.f * RISE, car.w.z), turn: car.w.turn, how: 'car', over: false, v: 0, tries: 0, waited: 0, ways: cars.s.people.staff.ways }); if (to.floor === car.f) this.last(); else this.leave() }
  last() { this.leg = 'last'; this.pilot = this.cars.pilot(this.car, [this.to.x, this.to.z]) }
  // to the door of the lift. It keeps the places before the door free: nobody lines up where it stands
  leave() { this.leg = 'there'; this.pilot = this.cars.pilot(this.car, DOOR); this.line = [0, 1, 2, 3, 4].map(nth => ({ floor: this.car.f, nth, leg: 'car' })); this.ways.line.push(...this.line) }
  drop() { const { ways, car } = this; if (this.line) ways.line = ways.line.filter(w => !this.line.includes(w)); this.line = null; if (this.ticket) ways.cabin.gone(this.ticket); this.ticket = null; if (car.lift) { car.lift = false; car.f = round(this.floor); car.w.land = this.cars.land(car.f) } }
  // a few moments along a line, without anything in the way: into the cabin, and out of it
  glides(dt, x, z, turn, long) { const { w } = this.car, s = this.s ??= { t: 0, x: w.x, z: w.z, turn: w.turn }; s.t = min(1, s.t + dt / long); const k = smooth(s.t), X = s.x + (x - s.x) * k, Z = s.z + (z - s.z) * k, v = hypot(X - w.x, Z - w.z) / max(dt, 1e-3) * (sin(w.turn) * (x - s.x) + cos(w.turn) * (z - s.z) < 0 ? -1 : 1); w.x = X; w.z = Z; w.turn = s.turn + wrap(turn - s.turn) * k; w.along = v; w.speed = abs(v); w.u = sin(w.turn) * v; w.w = cos(w.turn) * v; w.yaw = w.steer = 0; this.car.spun += v * dt; if (s.t < 1) return false; this.s = null; w.u = w.w = w.along = w.speed = 0; return true }
  step(dt) {
    const { cars, car, ways, to } = this, { w } = car, { cabin } = ways; if (this.over) return
    if (this.leg === 'last' || this.leg === 'there') {
      const go = this.pilot.go(dt, w); cars.move(car, dt, go, { run: this.leg === 'last' && (to.hurry ?? 1) > 1.5 }); if (this.pilot.over) { if (this.leg === 'last') { this.over = true; w.u *= 0.3; w.w *= 0.3 } else if (hypot(w.x - DOOR[0], w.z - DOOR[1]) < 1.1 || ++this.tries > 4) this.leg = 'wait'; else { this.pilot = cars.pilot(car, DOOR); this.pilot.waits = -1.5 } }
    } else if (this.leg === 'wait') {
      // whoever waits here already goes first
      this.waited += dt; const first = !this.ticket && this.waited < 9 && ways.line.some(q => q.leg === 'wait' && q.floor === car.f && !q.from?.inside); if (!first) this.ticket ??= cabin.ask(car.f, to.floor, { first: true, all: true }); if (this.faces !== true) this.faces = this.glides(dt, ...DOOR, -PI / 2, 0.55); else { w.u = w.w = w.speed = w.along = 0 } if (this.ticket?.state === 'done') this.ticket = null; if (this.ticket?.state === 'in' && this.faces === true) { this.leg = 'in'; car.lift = true; car.up = car.f }
    } else if (this.leg === 'in') { if (this.glides(dt, LIFT.x, LIFT.z, -PI / 2, 1)) { cabin.inside(this.ticket); this.leg = 'ride'; this.from = car.f } }
    else if (this.leg === 'ride') {
      // (the floor of the cabin turns it round: it drives out with its nose first)
      const t = this.ticket, far = abs(to.floor - this.from), k = far ? clamp(abs(cabin.y - this.from) / far, 0, 1) : 1; w.turn = -PI / 2 + PI * smooth(k); this.floor = car.up = cabin.y; w.y = 0.02; if (t.state === 'out' || t.state === 'done') { this.floor = t.state === 'out' ? cabin.at : to.floor; car.f = this.floor; car.up = this.floor; w.turn = PI / 2; w.land = cars.land(car.f); this.leg = 'out' }
    } else if (this.leg === 'out' && this.glides(dt, ...DOOR, PI / 2, 0.85)) { car.lift = false; w.y = 0; w.u = 2; const t = this.ticket; this.ticket = null; cabin.gone(t); this.drop(); this.faces = false; if (to.floor !== car.f) { this.waited = 0; this.leave() } else this.last() }
    if (this.leg !== 'ride') this.floor = car.f; this.at.set(w.x, (this.leg === 'ride' ? cabin.y : this.floor) * RISE, w.z); this.turn = w.turn; this.v = w.speed
  }
}
// ---- what the engines sound like: made from nothing, like every sound here. hotfix: it screams. mvp: there is no engine, somebody makes the noise with their
// mouth. legacy: it coughs. duck: its wheels squeak
const MOTORS = {
  hotfix: { tones: [['sawtooth', 1, 0.5], ['square', 0.5, 0.34], ['sawtooth', 2.01, 0.12]], hz: [64, 250], pass: [['lowpass', 880, 1.1, 1]], beat: ['sine', 27, 40, 0.12], loud: [0.026, 0.05] },
  mvp: { tones: [['sawtooth', 1, 0.8]], hz: [98, 208], pass: [['bandpass', 430, 4, 1], ['bandpass', 1080, 6, 0.6], ['bandpass', 2400, 8, 0.18]], beat: ['sine', 21, 29, 0.62], loud: [0.05, 0.075] },
  legacy: { tones: [['sawtooth', 1, 0.8], ['triangle', 0.5, 0.7]], hz: [42, 88], pass: [['lowpass', 420, 1.4, 1]], beat: ['square', 7, 17, 0.48], loud: [0.06, 0.08] },
  duck: { tones: [['sine', 1, 0.5], ['triangle', 2.02, 0.12]], hz: [760, 1180], pass: [['bandpass', 1300, 1, 1]], beat: ['triangle', 2.4, 9, 0.5], loud: [0.004, 0.02], bend: 190 }
}
export class Motor {
  constructor(noise, id) {
    const c = noise.ctx, o = this.o = MOTORS[id], g = this.g = c.createGain(), p = this.p = c.createStereoPanner(), am = c.createGain(), mix = c.createGain(); Object.assign(this, { noise, all: [], tones: [] }); g.gain.value = 0; am.gain.value = 1 - o.beat[3]; g.connect(p).connect(noise.out); for (const [type, hz, q, k] of o.pass) { const f = c.createBiquadFilter(), v = c.createGain(); f.type = type; f.frequency.value = hz; f.Q.value = q; v.gain.value = k; mix.connect(f).connect(v).connect(am) } am.connect(g)
    const run = (type, hz) => { const x = c.createOscillator(); x.type = type; x.frequency.value = hz; x.start(); this.all.push(x); return x }; for (const [type, k, loud] of o.tones) { const x = run(type, o.hz[0] * k), v = c.createGain(); v.gain.value = loud; x.connect(v).connect(mix); this.tones.push([x, k]) } const b = this.b = run(o.beat[0], o.beat[1]), v = c.createGain(); v.gain.value = o.beat[3]; b.connect(v).connect(am.gain); if (o.bend) { const w = c.createGain(); w.gain.value = o.bend; b.connect(w); for (const [x] of this.tones) w.connect(x.frequency) }
  }
  /** k: how fast, 0 to 1 */
  set(k, loud, pan, boost = false) { const { o, noise: { now } } = this, v = Math.min(1.15, k * (boost ? 1.15 : 1)), hz = o.hz[0] + (o.hz[1] - o.hz[0]) * v; for (const [x, q] of this.tones) x.frequency.setTargetAtTime(hz * q, now, 0.07); this.b.frequency.setTargetAtTime(o.beat[1] + (o.beat[2] - o.beat[1]) * v, now, 0.08); this.g.gain.setTargetAtTime(loud * (o.loud[0] + (o.loud[1] - o.loud[0]) * v), now, 0.08); this.p.pan.setTargetAtTime(pan, now, 0.1) }
  stop() { const { now } = this.noise; this.g.gain.setTargetAtTime(0.0001, now, 0.07); for (const x of this.all) x.stop(now + 0.5) }
}
export const HORNS = {
  hotfix: (n, b, t) => { for (const w of [0, 0.15]) for (const hz of [440, 554]) n.tone(b, 'square', hz, t + w, 0.1, 0.3) },
  mvp: (n, b, t) => { n.tone(b, 'sawtooth', 233, t, 0.34, 0.5, { slide: 1.05, attack: 0.03 }); n.hiss(b, t, 0.3, 0.2, 900, 2) },
  legacy: (n, b, t) => { n.tone(b, 'sawtooth', 190, t, 0.16, 0.6, { slide: 1.9 }); n.tone(b, 'sawtooth', 380, t + 0.16, 0.34, 0.6, { slide: 0.5 }); n.tone(b, 'square', 191, t + 0.16, 0.34, 0.2, { slide: 0.5 }) },
  duck: (n, b, t) => { for (const w of [0, 0.19]) { n.tone(b, 'square', 720, t + w, 0.12, 0.4, { slide: 1.35 }); n.tone(b, 'sawtooth', 1440, t + w, 0.1, 0.12, { slide: 1.3 }) } }
}
