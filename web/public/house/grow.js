// SPDX-License-Identifier: Apache-2.0
// The build that builds: the bar is full, somebody presses Build, and a crane puts the next floor on the house. Everybody who has the
// office open sees it in the same second, because all of it follows one clock: `at`, the time since the moment that the office named
// (flight.next.at). So whoever comes late sees the rest of it, and every page shows the same mistake.
//   0      the eye goes out in front of the house. Four drones carry the garden away, the crane brings the floor, with its lights on
//   CAB    from near by: the driver. It is harder than it looks
//   DOWN   the floor comes down, and sits there crooked. So the driver jumps after it
//   LID    the drones bring the garden back. One of them lets go too early
//   LIGHT  the lamps go on, one after the other, and everybody cheers
// The crane and the dust are fetched when a build begins (crane.js, dust.js); this file is small.
// An office that somebody has just made comes the same way: the land is bare, and the crane brings the first floor (first()).
import * as T from 'three/webgpu'
import { MOVES } from '../engine/light.js'
import { again } from '../engine/load.js'
import { between } from './eye.js'
import { calm } from './game.js'
import { HALLS } from './halls.js'
import { RISE, X0, X1, Z0, Z1, hallFloor } from './plan.js'
const { sin, cos, max, min, exp, PI, sqrt, abs, sign, floor } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => max(a, min(b, x)), mix = (a, b, k) => a + (b - a) * k, ease = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k) }, soft = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * k * (k * (6 * k - 15) + 10) }
export const CAB = 4.7, DOWN = 6.5, TOCK = 7.35, JUMP = 8.15, THUMP = 9.0, LID = 10.0, LET = 11.2, SHUT = 11.55, LIGHT = 12.2, CHEER = 13.5, LONG = 16
const SHOTS = [['come', CAB], ['cab', DOWN - CAB], ['down', LID - DOWN], ['lid', LIGHT - LID], ['light', LONG - LIGHT]]
const MID = V((X0 + X1) / 2, 0, (Z0 + Z1) / 2), FAR = 1.32 /* so far round the crane begins */, CROOKED = 0.058, HANG = 30, STEP = 1 / 120
// where one waits for one's own office: on the path in front of it
const PATH = [1.5, 12.4], ON_PATH = -0.835
export class Grow {
  constructor(s) { Object.assign(this, { s, state: 'ground', film: null, i: 0, t: 0, at: 0, ears: new Set(), floor: null, crowd: [] }) }
  // ---- for whoever looks on from outside (the web page): what happens now
  on(fn) { this.ears.add(fn); return () => this.ears.delete(fn) }
  tell(phase, more = {}) { this.phase = phase; const o = this.now = { phase, n: this.what?.n ?? null, hall: this.what?.hall ?? null, ...more }; for (const f of this.ears) try { f(o) } catch (e) { console.error(e) } }
  label() {} poke() {}
  press() { if (this.film) { this.skip(); return true } return this.s.together?.press() ?? false }
  // ---- before it: everything is fetched and made while the countdown runs, so that no picture waits
  /** what: { n, hall } of the feed (flight.next). Resolves when the show can begin. */
  prepare(what) {
    const key = `${what.n} ${what.hall} ${this.s.house.n}`; if (this.key === key) return this.job; this.key = key; this.what = what; this.set = false; this.clear()
    return this.job = (async () => {
      const { s } = this, { house } = s; site_ ??= await again(() => import('./crane.js'), 4); const { Dust } = await again(() => import('./dust.js'), 4); this.site ??= new site_.Site(s); this.dust ??= new Dust(s); this.site.stand(house.n * RISE); if (what.floor) this.site.foundation()
      // (a piece is in the picture as soon as it is made: out of it at once, the others may take longer. And what came is given back when the other one did not: without its roof the house would stand there bald)
      const hide = p => { p.group.visible = false; if ('bald' in house) house.bald = false; return p }
      const [floor, roof] = await Promise.allSettled([house.piece(what.floor ?? hallFloor(what, house.n, house.plan.floors)).then(hide), house.piece('roof').then(hide), this.site.ready()]), bad = [floor, roof].find(r => r.reason); if (bad || this.key !== key) { floor.value?.free(); roof.value?.free(); if (bad) throw bad.reason; return }
      this.floor = floor.value; this.roof = roof.value; await house.prepare([this.dust.mesh]); this.shade ??= this.shadow(); if (this.key === key) this.set = true
    })().catch(e => { console.warn('the build:', e.message); this.set = false; this.key = null })
  }
  /** The first floor of all, before the page opens: from now on nothing stands on the land but its garden, and begin() brings the rest. False: it cannot be, and the house stands there as always. */
  async first() { const { house } = this.s; house.none(true); await this.prepare({ n: 0, hall: null, floor: house.plan.floors[0] }); if (!this.set) house.none(false); return this.set }
  // the pieces of a show that is over
  clear() { this.floor?.free(); this.roof?.free(); this.floor = this.roof = null; this.home = false }
  // the shadow of the floor in the air: a plain board that only the sun sees
  shadow() { const m = new T.Mesh(new T.BoxGeometry(X1 - X0 + 0.6, 0.9, Z1 - Z0 + 0.6), this.s.house.caster); m.castShadow = true; m.frustumCulled = false; m.layers.set(MOVES); m.visible = false; this.s.scene.add(m); return m }
  // ---- the show. late: so many seconds of it are over already. If it breaks, it is over, and the floor is simply there
  begin(late = 0) { if (this.film || !this.set) return false; try { this.opens(late) } catch (e) { this.broke(e) } return true }
  broke(e) { console.error('the crane:', e); this.end() }
  opens(late) {
    const { s } = this, { game, people, eye, office } = s, { me } = game; office?.leave(); document.body.classList.add('film'); this.was = { mode: eye.mode, floor: eye.floor, near: eye.inTo, turn: eye.turn }; game.greet = game.opens = null; me.robot.lookAt(null); s.hint(''); game.words('where', ''); game.words('tag', '')
    if (this.what.floor) { s.together.first(); this.stands = [me.pos.x, me.pos.z, me.turn]; me.robot.place(...PATH, 0.86 * PI, ON_PATH); me.robot.feel('wonder') } else if (this.site.base) this.site.base.visible = false; this.film = SHOTS.map(q => q[0]); this.at = 0; this.lines = []; this.done = new Set(); people.hide(true); eye.go('film', { floor: s.house.n, long: 1.5 }); this.start(); if (late > 0.05) { eye.go('film', { floor: s.house.n, now: true }); this.quietly = true; for (let k = 0; k < late; k += 0.05) this.world(min(0.05, late - k)); this.quietly = false } s.noise?.arm?.(); this.tell('crane')
  }
  start() {
    const { s, site } = this, { house, people } = s; this.floor.group.visible = true; if (this.roof) { this.roof.group.visible = true; if ('bald' in house) house.bald = true } site.show(true); this.swing = { x: 0, z: 0, vx: 0, vz: 0 }; this.sag = { x: 0.016, v: 0 }; this.bend = 0.016; this.shakes = 0; this.hop = -9; this.dust.hour(document.body.dataset.hour === 'evening'); this.dust.clean(); this.last = null; this.floor.lamps?.(1)
    // what stands and who sits in the garden goes along with it (what the office bought together, too: ride)
    this.R = null
    if (this.roof) { const g = s.pile.group; this.roof.group.add(g); g.position.set(0, house.n * RISE, 0); g.quaternion.identity() }
    // (whoever is just walking there is there at once: the boards under them leave)
    this.up = new Map(); for (const p of people.all) if (p.trip && !p.you && !p.remote && (p.floor === house.n || p.goal?.place?.floor === house.n)) people.staff.put(p); if (site.man) { const r = site.man; r.group.visible = true; r.feel('focus'); r.play('type', { again: true }) }
  }
  skip() { if (this.at < 0.6) return; this.end() }
  /** Without the show: the floor is simply there, and a card says so. */
  async still() { const { what } = this; if (this.film) return; this.clear(); this.set = false; this.key = null; await this.more(); this.tell('done'); this.s.office?.tell('built', what) }
  /** The floors that the office built and this house does not have (together.js, missing: one was in one's own room, two came one after the other, the computer slept): they are simply there, the oldest first. */
  more() { return this.adds ??= this.add().finally(() => { this.adds = null }) }
  async add() {
    const { house, together } = this.s; await this.settled
    for (let b; !this.film && (b = together.missing[0]);) {
      // (a piece that waits for its show was made for the place of this one: it is made again, one floor higher)
      const old = house.n, { set, key } = this; this.set = false; let ok = false; try { ok = await house.grow(hallFloor(b, old, house.plan.floors)) } catch (e) { console.warn('the new floor:', e.message) }
      if (!ok) { if (set && this.key === key) this.set = true; this.again = together.link.now + 20_000; return } this.clear(); this.key = null; this.higher(old)
    }
    const g = together.going; if (g && !g.flew && !calm() && this.what?.n === g.number) this.prepare(this.what)
  }
  /** Into the new floor, as soon as the house has it. False: it is one like all others already, and one goes there like anywhere. */
  enter(b) { const { plan, together } = this.s; if (plan.floors.some(q => q.kind === 'hall' && q.n === b.n)) return false; this.into = { n: b.n, till: together.link.now + 15_000 }; return true }
  end() {
    if (!this.film) return; const { s } = this, { game, people, eye, noise } = s, { me } = game; this.film = null; document.body.classList.remove('film'); this.rest(); noise?.hush_?.(); this.riders(); this.dust.clean(); this.shade.visible = false; people.hide(false)
    me.robot.group.visible = !game.tv?.on; game.whole(); game.mode = 'tower'; if (this.what.floor) { this.settle(); me.at(0, ...this.stands); me.robot.lookAt(null); me.feel('happy'); this.tell('done'); game.begin(); return } if (!s.office?.screens) this.back(); this.tell('done'); s.office?.tell('built', this.what); this.settle()
  }
  /** Back to where one was before it: whoever looks at the whole house stays there. */
  back() { const w = this.was, { eye, game } = this.s; this.was = null; if (!w || w.mode === 'house' || this.film) return; eye.go('floor', { floor: w.floor, near: w.near }); eye.turn = w.turn; game.mode = 'me' }
  // everything in its place, as if it had always been there (without the show nobody has seen the pieces yet)
  rest() { const { floor: q, roof, site, s: { pile, scene } } = this; scene.add(pile.group); for (const p of [q, roof]) if (p) p.group.visible = true; pose(q.group, V(), V(), 0, 0, 0); if (roof) pose(roof.group, V(), V(0, RISE, 0), 0, 0, 0); q.lamps?.(1); site.show(false); this.home = true }
  /** Where the things of the garden are while it is away: from where they stand in the house to where they are now. null: they are at their place. */
  get ride() {
    const { n } = this.s.house, m = this.over ??= new T.Matrix4(); if (!this.roof || !(this.film ? this.R : this.home)) return null
    return this.film ? m.copy(this.R).multiply((this.under ??= new T.Matrix4()).makeTranslation(0, -n * RISE, 0)) : m.makeTranslation(0, RISE, 0)
  }
  // The house takes the new floor in. Until it can, my two pieces stay where they are, and go up with the lid like the floor under them
  settle() { return this.settled = this.takes() }
  async takes() {
    const { house } = this.s, old = house.n; let ok = false; if (this.what.floor) { this.clear(); this.set = false; this.key = null; house.none(false); return true }
    try { ok = await house.grow(this.floor.floor) } catch (e) { console.warn('the new floor:', e.message) } if (!ok) return false; this.clear(); this.set = false; this.key = null; this.higher(old); return true
  }
  // the garden is one floor higher, and so is whoever stands there or is on the way to it. The list of the floors has one more
  higher(old) {
    const { game, eye, people, office } = this.s, { me } = game, { staff, all } = people; game.floors = me.floors = this.s.house.floors
    for (const p of all) if (!p.you) { if (p.trip || p.remote) { if (!p.remote && (p.floor === old || p.goal?.place?.floor === old + 1)) staff.put(p) } else if (p.floor === old) { p.floor++; p.at.y += RISE; if (p.base) p.base.y += RISE } }
    if (me.floor === old && me.mode !== 'trip') { me.floor++; me.pos.y += RISE; if (me.chair) me.chair.at.y += RISE } if (eye.mode !== 'house' && eye.floor === old) eye.go('floor', { floor: old + 1, now: true }); game.list(); office?.tell('grew', old)
    const { into } = this, f = into ? this.s.plan.floors.findIndex(q => q.kind === 'hall' && q.n === into.n) : -1; if (f >= 0) { this.into = null; if (this.s.together.link.now < into.till) office.go({ floor: f }) }
  }
  // ---- every moment. True: the show has the picture
  step(dt, input) {
    if (!this.film) { if (this.crowd.length) this.home_(); if (this.home && this.floor) { const up = this.s.house.raised(this.s.house.n); this.floor.group.position.y = up; if (this.roof) this.roof.group.position.y = up + RISE } return false }
    const any = input.press || input.hits.has('Escape') || input.pad?.fresh(1) || input.pointers.some(p => p.ended && p.far < 0.035); if (any && this.at > 1) { this.skip(); return true }
    try { this.world(dt) } catch (e) { this.broke(e) } if (!this.film) return true; let t = this.at; this.i = 0; while (this.i < SHOTS.length - 1 && t >= SHOTS[this.i][1]) t -= SHOTS[this.i++][1]; this.t = t; const fresh = this.shot !== this.film[this.i]; this.shot = this.film[this.i]; if (fresh) this.s.together?.tell(); this.look(this.shot, t, fresh); if (this.at >= LONG) this.end(); return true
  }
  before(dt) { this.dust?.update(dt, this.s.camera) }
  // once, when its time has come (a second is not enough: somebody may come late, then all that is over makes no noise)
  once(at, name, f) { if (this.at < at || this.done.has(name)) return; this.done.add(name); if (!this.quietly || at > this.at - 0.12) f() }
  world(dt) {
    const { s, site, floor: q, roof } = this, { house, noise, bits, people } = s, top = house.n * RISE, was = this.at, t = this.at += dt
    // the crane turns: the arm first, then the rope, then the floor, each a little later than what it hangs on
    const turn = x => HOME() + FAR * (1 - soft(x, -1.6, 4.5)) + 1.5 * soft(x, THUMP + 0.45, SHUT + 0.6), out = x => REACH() * (1 - 0.05 * sin(clamp((x + 0.5) / 4.6) * PI)), eyelet = x => { const a = turn(x), r = out(x); return [FOOT().x + sin(a) * r, FOOT().z + cos(a) * r] }
    let n = max(1, Math.round(dt / STEP)); const h = dt / n, w = this.swing, L = 13; for (let k = 1; k <= n; k++) { const x = was + h * k, e = 0.05, [a0, b0] = eyelet(x - e), [a1, b1] = eyelet(x), [a2, b2] = eyelet(x + e), ax = (a2 - 2 * a1 + a0) / e / e, az = (b2 - 2 * b1 + b0) / e / e, c = 0.32 + 3.4 * ease(x, DOWN - 1.4, TOCK); w.vx += (-HANG / L * w.x - c * w.vx - ax / L) * h; w.vz += (-HANG / L * w.z - c * w.vz - az / L) * h; w.x += w.vx * h; w.z += w.vz * h; this.sag.v += (-(this.sag.x - this.bend) * 160 - this.sag.v * 5) * h; this.sag.x += this.sag.v * h }
    this.bend = t < THUMP + 0.75 ? 0.016 : -0.004; site.turn(turn(t), out(t), { sag: this.sag.x }); const from = site.eyelet(this.e ??= V())
    // the floor: how high its boards hang over the old roof; the hook is over them; and at last it lies there
    const high = 11.5 - 5.2 * ease(t, 1.6, 4.2) - 3.3 * ease(t, CAB, DOWN + 0.2) - 3 * soft(t, DOWN + 0.1, TOCK), hang = this.c ??= V(), lies = ease(t, DOWN + 0.2, TOCK), rz = w.x * 0.62, rx = -w.z * 0.62, long = from.y - (top + high + FRAME_() + HOOK_())
    hang.set(from.x + w.x * (long + 6), top + high, from.z + w.z * (long + 6)); const yaw = -0.42 * (1 - soft(t, 0.6, 5.6)) - 0.03 * (1 - ease(t, THUMP - 0.02, THUMP + 0.1)); let crook = 0
    if (t > DOWN) { const d = t - TOCK, fall = clamp((t - THUMP) / 0.13), b = t - THUMP - 0.13; crook = CROOKED * (ease(t, DOWN, TOCK - 0.1) + (d > 0 ? 0.09 * sin(d * 9) * exp(-d * 2.6) : 0)) * (1 - fall * fall); if (b > 0) crook += 0.0085 * abs(sin(b * 13)) * exp(-b * 6) }
    // crooked: its left edge lies on the house, its right edge does not
    pose(q.group, this.pivot ??= V(X0, 0, 0), V(mix(hang.x - MID.x, 0, lies), mix(hang.y - top, 0, lies), mix(hang.z - MID.z, 0, lies)), rx * (1 - lies), mix(yaw, t < THUMP ? -0.03 : 0, lies), rz * (1 - lies) + crook, top); q.group.updateMatrixWorld(true)
    const M = (this.M ??= new T.Matrix4()).copy(q.group.matrixWorld).multiply((this.Up ??= new T.Matrix4()).makeTranslation(0, top, 0)), hook = this.h ??= V(), gone = ease(t, THUMP + 0.4, LID + 0.45); hook.set(MID.x, FRAME_() + HOOK_(), MID.z).applyMatrix4(M); hook.x += w.vx * 0.25; if (gone > 0) { hook.lerp(this.k ??= V().set(from.x, from.y - 6.4, from.z), gone); site.frame.position.set(hook.x, hook.y - HOOK_() - 0.02, hook.z); site.frame.rotation.set(0.05 * sin(t * 2.1), yaw * 0.2 + gone * 0.5, 0.06 * sin(t * 1.7)) } this.k?.set(from.x, from.y - 6.4, from.z); site.carry(gone > 0 ? null : M, hook)
    this.shade.visible = t < THUMP; this.shade.position.set(MID.x, 0, MID.z).applyMatrix4(M); this.shade.quaternion.copy(q.group.quaternion)
    // the garden: the drones pull, one corner gives in first, up and to the left it goes; and later it comes back, a little too soon at one corner
    if (roof) {
      const away = soft(t, 0.95, 3.35) * (1 - soft(t, LID - 0.55, SHUT - 0.55)), up = 1.1 * ease(t, 0.7, 1.3) + 5.4 * soft(t, 0.9, 2.3), over = t < LID ? up : mix(up + 4, RISE + 1.5, soft(t, LID - 0.3, SHUT - 0.45)), last = clamp((t - LET) / (SHUT - LET)), y = t < LET ? over : mix(RISE + 1.5, RISE, last ** 2), b = t - SHUT, wob = 0.012 * sin(t * 3.1) * min(1, up) * (t < LET ? 1 : 0)
      const lean = 0.05 * (ease(t, 0.45, 0.8) - ease(t, 1.0, 1.6)) - 0.075 * (ease(t, 1.3, 2.0) - ease(t, 2.6, 3.5)) + 0.06 * (ease(t, LID - 0.3, LID + 0.2) - ease(t, LID + 0.5, LET - 0.1)), drop = t > LET ? 0.075 * (last < 0.55 ? ease(last, 0, 0.55) : 1 - ease(last, 0.55, 1)) : 0, bounce = b > 0 ? 0.11 * abs(sin(b * 12)) * exp(-b * 6.5) : 0
      pose(roof.group, V(MID.x, 0, MID.z), V(-34 * away, y + bounce, -3 * away), 0.5 * wob + drop * 0.7, -0.1 * away, lean + wob - drop, top); roof.group.updateMatrixWorld(true); const R = (this.R ??= new T.Matrix4()).copy(roof.group.matrixWorld).multiply(this.Up); const free = [1, 2, 3, 0].map((_, i) => clamp((t - (i === 2 ? LET : SHUT + 0.1 + i * 0.09)) / 1.5)); site.haul(R, t, free); this.riders(top, R)
    }
    // the birds sat on the roof
    site.flock(this.perch ??= [V(-2, top + 0.9, Z1 - 0.2), V(1.5, top + 0.9, Z1 - 0.2), V(5, top + 0.9, Z1 - 0.2)], t - 0.8)
    // the driver: at the levers; and then not any more
    const r = site.man; if (r) { const cab = this.q ??= V(); site.cab.localToWorld(cab.set(-0.15, -1.29, -0.18)); const a = turn(t); if (t < JUMP) { r.at.copy(cab); r.group.rotation.set(0, a, 0); site.levers[0].rotation.x = -0.35 * sin(t * 2.2) - 0.1; site.levers[1].rotation.x = 0.3 * sin(t * 1.4 + 1) } else { const k = clamp((t - JUMP) / (THUMP - JUMP)), to = (this.l ??= V()).set(X1 - 1.3, 0.02, Z1 - 1.1).applyMatrix4(M), b = t - THUMP, jumps = b > 0 && b < 0.5 ? 0.9 * sin(b / 0.5 * PI) : 0; r.at.set(mix(cab.x, to.x, k), mix(cab.y, to.y, k * k) + 3.2 * k * (1 - k) + jumps, mix(cab.z, to.z, k)); r.group.rotation.set(0, mix(a, a + PI * 2 + 0.9, ease(k, 0, 1)) , 0); if (t > THUMP) r.group.rotation.set(0, 0.45, 0) } if (this.done.has('jump')) void 0; r.update(dt) }
    // ---- what one hears, and what happens once
    const no = house.n + 1, own = this.what.floor && s.link.feed.office.name, say = (at, line) => this.once(at, `say ${line}`, () => this.say(line)); say(0.3, own ? 'clearing the lawn ...' : 'lifting the roof ...'); say(1.9, own ? `unloading ${own} ...` : `mounting floor ${no} ...`); say(CAB + 0.25, 'lowering by hand ...'); say(TOCK + 0.3, 'warning: not level'); say(JUMP, 'retrying with a kick ...'); say(THUMP + 0.35, own ? 'ok: it is level' : `ok: floor ${no} is level`); say(LID, own ? 'putting the garden on top ...' : 'putting the roof back ...'); say(SHUT + 0.25, 'ok: that was close'); say(LIGHT, 'lights: on'); say(LIGHT + 0.95, `ok: ${own || this.name} is live`)
    this.once(0.35, 'motor', () => noise?.crane?.(4.4)); this.once(0.6, 'drones', () => noise?.drones?.(3.4)); this.once(0.85, 'birds', () => noise?.wings?.()); this.once(CAB + 0.1, 'levers', () => { r?.feel('focus'); noise?.lever?.() }); this.once(CAB + 0.95, 'hm', () => { r?.feel('thinking'); noise?.lever?.() })
    this.once(TOCK, 'tock', () => { noise?.tock?.(); this.dust.ring({ x: MID.x, z: MID.z, w: X1 - X0, d: Z1 - Z0, y: top - 0.3 }, 0.35, 34, (ox, _, px) => ox < 0 || px < -7); r?.feel('surprised') }); this.once(TOCK + 0.35, 'creak', () => noise?.creak?.())
    this.once(JUMP, 'jump', () => { r?.play('cheer', { again: true, fade: 0.05, speed: 1.4 }); r?.feel('excited'); noise?.falls?.(THUMP - JUMP) }); this.once(THUMP + 0.03, 'thump', () => { this.hits(1, top - 0.3); r?.play('idle', { again: true }); r?.hop(1.4); r?.feel('joy', 3); bits.burst({ at: { x: X1 - 1.3, y: top + 0.6, z: Z1 }, kind: 'star', n: 14, fast: 4, up: 4, size: 0.2 }) }); this.once(THUMP + 0.6, 'waves', () => r?.play('wave', { loop: false, then: 'idle', again: true }))
    this.once(LID - 0.4, 'back', () => noise?.drones?.(2.2)); this.once(LET, 'let', () => noise?.oops?.()); this.once(LET + 0.19, 'corner', () => { this.shakes = max(this.shakes, 0.4); noise?.tock?.() }); this.once(SHUT, 'shut', () => { this.hits(0.8, top + RISE - 0.3); this.leaves(top + RISE) })
    this.once(CAB + 0.5, 'rally', () => this.rally()); const lamps = clamp(floor((t - LIGHT) / 0.21 + 1) / 6); if (t > THUMP + 0.03) q.lamps?.(t < LIGHT ? 0 : lamps); for (let k = 0; k < 6; k++) this.once(LIGHT + k * 0.21, `lamp ${k}`, () => noise?.lamp?.(k)); this.once(CHEER, 'cheer', () => { people.excite(true); for (const p of this.crowd) this.does(p, p.id % 3 ? 'cheer' : 'wave', 'joy'); noise?.cheer?.(); this.paper(top); r?.play('cheer', { again: true }) }); this.once(SHUT + 0.4, 'in', () => this.tell('in', { lines: [...this.lines] }))
    if (this.what.floor) this.waits(t); this.hops()
  }
  // Whoever has just made the office stands before it, and looks up at what comes
  waits(t) {
    const { robot: r } = this.s.game.me, q = this.floor.group, see = this.sees ??= V(); see.set(MID.x, 2, Z1).applyMatrix4(q.matrixWorld); if (t < CHEER) r.lookAt(see); this.once(1.7, 'oh', () => r.feel('surprised', 1.6)); this.once(TOCK, 'me: tock', () => { r.hop(0.8); r.feel('surprised', 1.4) }); this.once(THUMP + 0.05, 'me: thump', () => { r.hop(1.5); r.feel('excited') })
    this.once(LIGHT + 0.3, 'me: joy', () => { r.feel('joy'); r.play('cheer', { again: true }) }); if (t > LIGHT) r.group.rotation.y = mix(0.86 * PI, 0.1 * PI, ease(t, LIGHT, LIGHT + 0.6)); this.once(CHEER, 'me: look', () => r.lookAt(this.s.game.viewer()))
  }
  // Whoever is in the garden goes along with it, and so does whoever is put there meanwhile. Who has gone from there does not. Without a place (R): all are back
  riders(top, R) {
    const { house, people: { all } } = this.s, { up } = this; for (const [p, q] of up) { const there = p.floor === house.n && p.goal === q.goal; if (there && !R) p.at.copy(q.at); if (!there || !R) { if (p.lift === q.lift) p.lift = undefined; up.delete(p) } } if (!R) return
    for (const p of all) { if (p.floor !== house.n || p.you || p.trip) continue; let q = up.get(p); if (!q) up.set(p, q = { goal: p.goal, at: p.at.clone() }); p.at.copy(q.at).setY(q.at.y - top).applyMatrix4(R); p.lift = q.lift = p.at.y / RISE }
  }
  // While the eye is with the driver, all who are at work go to the rail of their floor: they want to see this
  rally() {
    const { house, people: { all } } = this.s, floors = new Map(); for (const p of all) { const { kind } = house.byFloor[p.floor]?.[0] ?? {}; if (p.you || p.trip || p.remote || p.visit || !p.soul || !p.goal || !['working', 'around'].includes(p.state) || p.floor >= house.n || kind === 'hall') continue; floors.set(p.floor, [...floors.get(p.floor) ?? [], p]) }
    for (const [f, l] of floors) l.slice(0, 12).forEach((p, i, { length: n }) => { const x = X0 + 1.6 + (i + 0.5) * (X1 - X0 - 3.2) / n + sin(p.id * 7.3) * 0.35; p.at.set(x, f * RISE, 8.72 + sin(p.id * 3.1) * 0.16); p.turn = 0.27 + sin(p.id * 5.7) * 0.4; p.sits = p.walks = false; p.spot = p.base = null; delete p.lean; this.crowd.push(p); this.does(p, 'idle', p.id % 2 ? 'surprised' : 'wonder') })
  }
  does(p, clip, mood) { p.clip = clip; p.speed = 0.9 + (p.id * 0.37 % 1) * 0.35; p.mood = mood; p.old = false }
  // … and afterwards back to their desks, a few in each picture: a hundred ways at once would take too long
  home_() { const { staff } = this.s.people; for (let i = 0; i < 2 && this.crowd.length; i++) { const p = this.crowd.pop(); if (p.goal && !p.trip && !p.remote && !p.sits) staff.send(p) } }
  /** The near shadow falls where the show is. */
  lit(light) { const t = this.at, top = this.s.house.n * RISE; if (this.shot === 'cab') light.centreOn(light.near, FOOT().x - 1, top + 23, FOOT().z + 1); else light.centreOn(light.near, 2.5, top + (t < DOWN ? 7 : 2.5), 1.5) }
  /** After the house knows what one sees of it: its own roof is not drawn while mine is out. */
  bald() { const { house } = this.s; if ((this.film || this.home) && this.roof && !house.bald) for (const way of ['few', 'tiny', 'near']) for (const m of house.sets[way].top ?? []) m.visible = false }
  /** Something heavy came down. */
  hits(k, y) { const { noise } = this.s; this.shakes = k; this.hop = this.at; noise?.thump_?.(k); this.dust.ring({ x: MID.x, z: MID.z, w: X1 - X0 + 0.8, d: Z1 - Z0 + 0.8, y }, k, 62) }
  // everybody in the house hops with it
  hops() { const { people } = this.s, k = (this.at - this.hop) / 0.42; if (k > 1.4 && !this.high) return; this.high = k <= 1.4; for (const p of people.all) p.up = p.trip ? 0 : max(0, sin(clamp(k - (p.phase ?? 0) * 0.3) * PI)) * 0.42 }
  leaves(y) { for (let i = 0; i < 26; i++) this.s.bits.add({ x: mix(X0, X1, i / 26), y: y + 1 + (i % 5) * 0.5, z: Z1 - (i * 7 % 6), vx: (i % 3 - 1) * 1.2, vy: 1.5 + (i % 4) * 0.6, vz: 1 + (i % 3), kind: 1, colour: [[0.2, 0.42, 0.1], [0.36, 0.5, 0.12], [0.5, 0.42, 0.1]][i % 3], size: 0.11, long: 2.6, fall: 2.2, drag: 1.6, tall: 1.5 }) }
  paper(top) { const { bits } = this.s, big = max(0.12, 1.6 / this.s.eye.fine * 2.2); for (const x of [-7, 0, 7, 13]) bits.burst({ at: { x, y: top + RISE + 1.2, z: Z1 + 0.6 }, n: 42, fast: 5, up: 7, long: 4.4, size: big, wide: 1.2 }) }
  // the show writes a line, too (together.js keeps them, screens/build.js shows them in large letters)
  get name() { const { hall } = this.what; return HALLS[Object.hasOwn(HALLS, hall) ? hall : 'plain'].name }
  say(line) { (this.lines ??= []).push(line); this.s.together?.write(line); this.tell(this.phase, { lines: [...this.lines] }) }
  // ---- the eye. All of it is measured from how one looks at the whole house
  // low, high: what one has to see, in metres from the old roof; wide: how wide it is. At the left some of the picture stays free: there the
  // show writes (on a phone that is held upright it writes below)
  frame(low, high, wide, { x = MID.x, lens = 15, a = 0, b = 0, left = 0.26 } = {}) { const { eye, house } = this.s, { aspect, part } = eye, v = eye.view('house'), A = v.a + a, free = aspect > 1.15 ? left : 0, half = max((high - low) * cos(v.b), wide / (1 - free) / aspect) / 2, by = half * aspect * free; return { to: V(x - cos(A) * by, house.n * RISE + (high + low) / 2, 1 + sin(A) * by), a: A, b: v.b + b, r: half / Math.tan(lens * PI / 360) / part.h, lens } }
  look(shot, t, fresh) {
    const { eye, house } = this.s, top = house.n * RISE, { site } = this; let v; this.shakes *= 0.9
    if (shot === 'come') { const k = ease(t, 0.8, CAB); v = this.frame(-13, 27 - 2 * k, 48, { x: 5 - 1.5 * k, a: 0.1 - 0.12 * k, b: -0.03, left: 0.2 }) }
    else if (shot === 'cab') { const at = site.cab.localToWorld(V(0, 0.1 - 0.05 * t, 0)), a = site.top.rotation.y; v = { to: at, a: a - 0.3 + 0.07 * t, b: 0.02 + 0.02 * t, r: (8.6 - 0.35 * t) * max(1, 1.1 / eye.aspect), lens: 34 } }
    else if (shot === 'down') { const k = ease(t, 0, 3.4); v = this.frame(-8.5 - k, 14 - 1.5 * k, 34, { x: 2.5 + 0.8 * k, a: -0.04 + 0.1 * k, b: -0.02 }) }
    else if (shot === 'lid') v = this.frame(-9.5, 19, 35, { x: 2.5, a: 0.06 - 0.03 * t, b: 0 })
    else { eye.level = eye.levelTo = house.n; eye.a = 0.27; eye.b = 0.24; v = between(this.frame(-6, 14.5, 33, { x: 2.6, a: 0.03, b: 0.01 }), eye.view('house'), soft(t, CHEER - LIGHT - 0.35, LONG - LIGHT - 0.7)) }
    site.back.visible = shot !== 'cab'; if (this.shakes > 0.004) { const k = this.shakes * v.r * 0.0035; v.to.x += sin(this.at * 71) * k; v.to.y += sin(this.at * 83 + 1) * k } eye.reel = v; if (fresh && shot !== 'come') eye.go('film', { now: true, floor: house.n }); void top; void sqrt; void sign
  }
}
// a thing turned round a place of its own (`pivot`, in metres of a floor, whose boards are at `top`) and moved
const Q = new T.Quaternion(), E = new T.Euler()
function pose(group, pivot, by, rx, ry, rz, top = 0) { E.set(rx, ry, rz, 'YXZ'); Q.setFromEuler(E); const p = V(pivot.x, top + pivot.y, pivot.z); group.quaternion.copy(Q); group.position.copy(p).applyQuaternion(Q).multiplyScalar(-1).add(p).add(by) }
// (the numbers of the crane come with its file)
let site_ = null
const HOME = () => site_.HOME, REACH = () => site_.REACH, FOOT = () => site_.FOOT, FRAME_ = () => site_.FRAME, HOOK_ = () => site_.HOOK
export { calm, SHOTS }
