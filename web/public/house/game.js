// SPDX-License-Identifier: Apache-2.0
// What happens when, in the house: the opening, the look at the whole house and into one floor, walking, going somewhere by itself.
//   mode: 'tower' one sees the whole house, 'me' one looks into a floor (the same two words as in office/game.js: the panels, the
//   signs and the live line ask for them)
// One looks where one likes at once; one's own robot comes after, on foot and with the lift. Any key that walks puts it there.
import * as T from 'three/webgpu'
import { ask, phone } from '../engine/load.js'
import { joined } from '../link/who.js'
import { num } from '../screens/words.js'
import { hallOf } from './halls.js'
import { BASE } from './house.js'
import { Mark } from './mark.js'
import { Me, clamp, wrap } from './me.js'
import { RISE, X0, X1, Z0, Z1 } from './plan.js'
import { OUT } from './ways.js'
import { Tv } from './tv.js'
const { sin, cos, hypot, abs, max, PI, floor, exp, round } = Math, $ = id => document.getElementById(id), A = new T.Vector3(), B = new T.Vector3(), RAY = new T.Ray(), BOX = new T.Box3()
// less motion: the system says so, or somebody chose it (screens/settings.js)
export const calm = () => ask.has('calm') || document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches
const HOME = 75 // after so many quiet seconds one's robot goes back to its desk
export class Game {
  constructor(s) {
    Object.assign(this, { s, house: s.house, tower: s.house, eye: s.eye, floors: s.house.floors, mode: 'me', t: 0, quiet: 0, rest: 0, did: -1, shown: {}, yaw: 0, pitch: 0.4, greet: null, arrive: null, after: null, later: null, pick: null, opens: null, drift: 0, hover: null })
    this.me = new Me(s, s.cast ?? 'bot-mint', s.floor); this.eye.who = () => this.me.robot.at; this.mark = new Mark(s); this.list(); this.start()
  }
  // ---- the list of the floors, and the arrows for fingers
  list() {
    const box = $('floors'), { plan } = this.s, names = plan.floors.map((f, i) => `${i + 1} · ${f.name}`).concat('Roof Garden'), n = names.length; if (!box) return; this.tag = document.createElement('b'); box.replaceChildren(...names.map((_, i) => { const e = document.createElement('i'); e.dataset.f = i; e.style.setProperty('--h', 32); return e }).reverse(), this.tag); this.rows = [...box.querySelectorAll('i')].reverse()
    const at = e => { const r = box.getBoundingClientRect(); return clamp(floor((1 - (e.clientY - r.top) / r.height) * n), 0, n - 1) }, show = f => { this.tag.textContent = names[f]; this.tag.style.bottom = `${(f + 0.5) / n * 100}%`; box.classList.add('on') }; let held = false
    box.addEventListener('pointerdown', e => { held = true; try { box.setPointerCapture(e.pointerId) } catch {} show(at(e)) }); box.addEventListener('pointermove', e => show(at(e))); box.addEventListener('pointerleave', () => { if (!held) box.classList.remove('on') }); box.addEventListener('pointercancel', () => { held = false; box.classList.remove('on') }); box.addEventListener('pointerup', e => { held = false; box.classList.remove('on'); this.go(at(e)); $('view').focus({ preventScroll: true }) })
    for (const [id, f] of [['whole', () => this.whole()], ['up', () => this.next(1)], ['down', () => this.next(-1)]]) $(id)?.addEventListener('click', () => { f(); $('view').focus({ preventScroll: true }) })
  }
  // ---- the beginning. Everybody of a floor has a place of their own: a team that opens the page in the morning stands side by side. On a wide
  // screen that is the free floor beside the desks (at the front one would stand behind the buttons), on a phone before the desks
  start() {
    const { me, s } = this, { seats } = s.plan, id = s.link?.me, f = me.floor, { ways } = s.people.staff, place = this.house.byFloor[f][0], mine = seats.get(id)?.f === f ? seats.get(id).i : 0, [x, z] = f >= this.floors ? [2.4, 7.4] : innerWidth > innerHeight ? [10.1, 1.6] : [2.2, 8.55], l = ways.around(place, x, z + ways.local(place, 0, 0)[1], 9, { from: 0, off: 1.15, far: 8 }), at = l[mine % max(1, l.length)] ?? OUT; me.at(f, at[0], l.length ? at[1] - ways.local(place, 0, 0)[1] : at[1], this.yaw + 0.3)
  }
  /** The page is ready. from: where one stood when it was open before. */
  begin(from = null) {
    const { me, eye } = this; if (from) { me.at(from.f, from.x, from.z, from.turn); const [x, z] = me.settle(from.f, from.x, from.z); me.pos.x = x; me.pos.z = z; if (from.mode === 'tower') this.whole(true); else { eye.go('floor', { floor: from.eye ?? from.f, now: true, near: from.in ?? eye.start }); eye.turn = from.turned ?? 0 } this.mode = eye.mode === 'house' ? 'tower' : 'me'; return }
    if (ask.has('view') || ask.has('still')) { this.mode = eye.mode === 'house' ? 'tower' : 'me'; return } if (calm()) { eye.go('floor', { floor: me.floor, now: true }); this.mode = 'me'; this.greet = { t: 0, long: 0.2 }; return }
    // first the whole house, then into one's own floor
    this.mode = 'tower'; this.opens = { t: 0 }
  }
  opening(dt, any) { const o = this.opens; o.t += dt; if (o.t < 1.5 && !any) return; this.opens = null; this.eye.go('floor', { floor: this.me.floor, long: 2.1 }); this.mode = 'me'; this.greet = { t: 0, long: 1.5 }; this.s.noise?.unfold?.(false) }
  // it sees you, and waves
  hello(dt) { const g = this.greet, { me } = this, r = me.robot; g.t += dt; r.lookAt(this.viewer()); if (me.mode === 'walk') me.turn += wrap(this.yaw - me.turn) * (1 - exp(-dt * 5)); if (g.t > g.long && !g.two) { g.two = true; r.feel('joy', 2.6); r.hop(0.5); r.play('wave', { loop: false, then: 'idle', again: true }); me.busy = 1.2; me.act = 'wave'; this.s.noise?.hello?.(null, r) } if (g.t > g.long + 1.8) { this.greet = null; r.lookAt(null) } }
  // a point before a robot in the direction from which one looks
  viewer(out = this.gaze ??= new T.Vector3()) { const { at } = this.me.robot, a = this.eye.now?.a ?? 0.3; return out.set(at.x + sin(a) * 5, at.y + 3.1, at.z + cos(a) * 5) }
  // ---- where one looks
  /** The whole house. (`from`: the floor one looked at; the robot may still be on its way there.) Whoever wants less movement is there at once, here and in go(). */
  whole(now = calm()) { if (this.s.launch?.film) return; this.opens = null; this.greet = null; this.from = this.mode === 'me' ? this.eye.floor : this.me.floor; this.eye.go('house', { floor: this.from, now }); this.mode = 'tower'; this.pick = null; this.drift = 0; this.s.noise?.unfold?.(true) }
  /** Into floor f. My robot comes after a moment, if it is on another one. */
  go(f, { bring = true, near } = {}) {
    f = clamp(round(f), 0, this.floors); const { eye } = this; if (this.s.launch?.film) return; const was = this.mode; this.opens = null; this.pick = null; if (was === 'tower' || eye.floor !== f || eye.mode !== 'floor') { eye.go('floor', { floor: f, near, now: calm() }); this.s.noise?.[was === 'tower' ? 'unfold' : 'fly']?.(false) } this.mode = 'me'; this.words('tag', '')
    if (this.goal === f) this.later = null; else if (bring) { this.wish = null; this.later = this.stay(f) ? null : { t: 0.55, f } }
  }
  /** The floor on which my robot is, or to which it is on its way. */
  get goal() { const { me } = this; return me.mode === 'trip' ? (this.wish ?? me.to)?.floor ?? me.floor : me.floor }
  /** One looks at floor f again, and my robot has not left it yet: then it does not go at all. */
  stay(f) { const { me } = this; if (me.floor !== f || !me.halt()) return false; this.after = null; this.mark.done(); return true }
  enter(place) { this.go(place?.floor ?? this.me.floor) }
  next(d) { if (this.mode === 'tower') this.eye.levelTo = clamp(this.eye.levelTo + d, 0, this.floors); else this.go(this.eye.floor + d) }
  // ---- going somewhere: t { floor, x, z, turn } (office.js). The robot runs and rides there by itself. In a car it drives there, if feet does not say that one has to walk
  travel(t, hurry = 1.45, feet = false) {
    const { me, s } = this, { ways } = s.people.staff; this.later = null; this.greet = null; this.after = null; this.come = 0; me.robot.lookAt(null); const drives = me.car && !feet; if (me.mode === 'trip' && me.rides && (!me.car || drives)) { const w = me.trip; if (['out', 'glide', 'head'].includes(w.leg)) { this.wish = t; return true } w.to = { floor: t.floor, x: t.x, z: t.z, seat: t.seat }; if (w.ticket) w.ticket.to = t.floor; me.to = t; this.wish = null; return true }
    this.wish = null; if (drives) { me.go(s.cars.haul(me.car, { ...t, hurry }), t); return true } me.go(ways.go(me.here, { floor: t.floor, x: t.x, z: t.z, seat: t.seat }, { hurry, first: true }), t); return true
  }
  /** Look there and go there. */
  visit(t, then = null) { if (this.mode !== 'me' || this.eye.floor !== t.floor) this.go(t.floor, { bring: false }); const ok = this.travel(t, undefined, !!(then || t.then || t.seat || t.play || t.feet)); this.after = then; return ok }
  // where one stands who comes to floor f with the lift: at the front, where one sees oneself come in, beside whoever stands there already
  gate(f) { const { ways } = this.s.people.staff, place = this.house.byFloor[f][0], d = ways.local(place, 0, 0)[1], taken = this.s.people.all.filter(p => !p.you && p.floor === f && !p.sits && !p.trip).map(p => [p.at.x, p.at.z + d]), [x, z] = ways.around(place, -2.4, 8.5 + d, 1, { from: 0, off: 1.3, taken, far: 8 })[0] ?? [OUT[0], OUT[1] + d]; return { floor: f, place: null, x, z: z - d, turn: this.yaw } }
  // ---- every moment
  get by() { const { by } = this.input ?? { by: 'mouse' }; return by === 'mouse' && phone ? 'touch' : by }
  words(id, text) { if (this.shown[id] === text) return; this.shown[id] = text; const e = $(id); if (!e) return; e.textContent = text ?? ''; e.classList.toggle('on', !!text) }
  step(dt, input) {
    const { s, me, eye } = this; this.t += dt; this.input = input; this.yaw = eye.now?.a ?? this.yaw; this.pitch = eye.now?.b ?? 0.4; const taps = input.pointers.filter(p => p.ended && (p.far < 0.035 && performance.now() - p.since < 420 && !p.walks || p.walks && p.far < 0.03 && performance.now() - p.since < 260)), held = input.pointers.filter(p => p.down)
    const any = input.press || !!input.wheel || !!input.squeeze || hypot(...input.move) > 0.1 || held.some(p => p.far > 0.02) || input.look[0] || input.look[1] || input.hits.size > 0 || taps.length > 0; if (any) this.quiet = 0; else this.quiet += dt
    if (this.mode !== 'me' || s.launch?.film) s.office?.clear(); if (this.opens) this.opening(dt, any); if (this.greet) this.hello(dt); if (this.tv?.on) this.tv.update(dt, any); else if (this.mode === 'me') this.floor_(dt, input, taps, held); else this.house_(dt, input, taps, held)
    this.walks(dt); this.mark.update(dt)
    const f = this.mode === 'me' ? eye.floor : me.floor; this.rows?.forEach((r, i) => { const on = i === f; if (r.on !== on) { r.on = on; r.classList.toggle('here', on) } }); document.body.classList.toggle('riding', this.floors > 1 && this.mode === 'me' && this.by === 'touch' && !s.launch?.film); this.tell()
  }
  // my robot: whatever it does just now goes on, also while one looks somewhere else
  walks(dt) {
    const { me } = this, go = this.push ?? [0, 0], runs = this.runs; this.push = null
    if (this.later && (this.later.t -= dt) <= 0) { const { f } = this.later; this.later = null; if (this.goal !== f && !this.stay(f)) this.travel(this.gate(f)) }
    if (me.mode === 'walk') { if (this.come > 0) { this.come -= dt; if (hypot(...go) > 0.2) this.come = 0; else me.turn += wrap((me.face ?? me.turn) - me.turn) * (1 - exp(-dt * 7)) } me.walk(dt, go, runs) }
    else if (me.mode === 'trip') { if (me.journey(dt)) { this.come = 1.1; const next = this.wish, go = this.after; this.wish = null; if (next) { this.travel(next); this.after = go } else { this.after = null; this.mark.done(); go?.() } } }
    else if (me.mode === 'path') { if (me.path.way && hypot(...go) > 0.3) me.mode = 'walk' /* (no, not that chair) */; else me.follow(dt) } else if (me.mode === 'sit') me.work(dt); else if (me.mode === 'play') me.how.step(dt, me, go, runs)
  }
  // ---- in a floor
  floor_(dt, input, taps, held) {
    const { me, eye, s } = this; if (me.mode === 'play' && me.how.own && me.floor === eye.floor) { s.office?.clear(); me.how.own(dt, input); return } // (as long as somebody plays, the game has all keys and taps)
    const two = held.filter(p => !p.walks), m = input.move, l = hypot(...m), far = p => p.far > 0.02
    // looking: drag turns a little (or moves the picture, where it is wider than the window), the wheel and two fingers go nearer
    if (two.length === 2) { const d = hypot((two[0].x - two[1].x) * innerWidth, (two[0].y - two[1].y) * innerHeight); if (this.pinch) this.zoom(Math.log(d / this.pinch) * 5); this.pinch = d } else { this.pinch = 0; if (two.length === 1 && far(two[0])) { const p = two[0]; if (eye.narrow) eye.push(-p.dx, p.dy); else eye.swing(p.dx / 2, -p.dy / 2) } }
    if (input.pad && (input.look[0] || input.look[1])) eye.swing(-input.look[0] * 0.5, -input.look[1] * 0.5); if (input.wheel) this.zoom(-(input.squeeze ? -input.squeeze * 0.09 : clamp(input.scroll * 0.014, -1.6, 1.6)), true); const { codes, hits, pad } = input, keys = codes.has('Equal') || codes.has('NumpadAdd') ? 1 : codes.has('Minus') || codes.has('NumpadSubtract') ? -1 : 0, z = keys + (pad ? pad.value(7) - pad.value(6) : 0); if (abs(z) > 0.1) this.zoom(z * dt * 7, true); if (this.mode !== 'me') return
    if (hits.has('KeyZ') || pad?.fresh(3)) { this.whole(); return } if (hits.has('PageUp') || hits.has('BracketRight') || pad?.fresh(5)) this.next(1); else if (hits.has('PageDown') || hits.has('BracketLeft') || pad?.fresh(4)) this.next(-1)
    // walking: which way that is depends on where one looks from
    const moves = l > 0.05, a = this.yaw, go = [cos(a) * m[0] + sin(a) * m[1], -sin(a) * m[0] + cos(a) * m[1]]; if (moves && l > 0.3) { this.greet = null; this.later = null; if (me.floor !== eye.floor && !me.rides) { if (me.car) s.cars.bring(eye.floor); else me.at(eye.floor, ...OUT, PI / 2); this.after = this.wish = null; s.noise?.puff?.() } else if (me.mode === 'trip' && me.halt()) { this.after = null; this.mark.done() } eye.pan0() } if (me.floor === eye.floor) { this.push = go; this.runs = input.run || this.by === 'touch' && l > 0.96 }
    // what is near, and what one points at
    const used = me.floor === eye.floor && ['walk', 'sit'].includes(me.mode) ? s.office?.step(dt, input, taps) : s.office?.plays?.(input) || this.points(taps); if (!used) { const tap = taps.find(t => t.touch || t.button === 0); if (tap) this.ground(tap); if (me.mode === 'sit' && me.chair.t >= 1 && (l > 0.4 || input.press)) me.stand(l > 0.4 ? go : null); else if (input.press) me.hop() } this.idle(dt, this.quiet < 0.2); this.cursor(input, held)
  }
  points(taps) { const tap = taps.find(t => t.touch || t.button === 0), hit = tap && this.s.office?.under(tap); if (hit) this.s.office.use(hit); return !!hit }
  // nearer; and beyond the whole room to the whole house, but only after a short rest: one long turn of a wheel stops there
  zoom(n, rest = false) { const { eye } = this, now = performance.now(), out = eye.closer(n); if (out !== 'out') { this.turned = now; return } if (rest && now - (this.turned ?? 0) < 420) { this.turned = now; return } this.whole() }
  // a tap on the boards: go there
  ground(tap) {
    const { me, eye } = this, p = this.boards(tap); if (!p) return; const [x, z] = p, [a, b] = me.fits(eye.floor, x, z) ?? [1e3, 0]; if (hypot(a - x, b - z) > 1.3) return; this.greet = null; const near = me.floor === eye.floor && hypot(a - me.pos.x, b - me.pos.z) < 0.35; if (near) { me.hop(); return } this.mark.set(a, b, eye.floor); this.s.noise?.tick?.(eye.floor); this.travel({ floor: eye.floor, x: a, z: b, turn: null }, this.s.input?.run ? 1.8 : 1.35); eye.pan0()
  }
  ray(p) { const { camera, view } = this.s; view.put(); A.set(p.x, p.y, 0.5).unproject(camera); RAY.origin.copy(camera.position); RAY.direction.copy(A).sub(camera.position).normalize(); return RAY }
  boards(p) {
    const { origin: o, direction: d } = this.ray(p), f = this.eye.floor, hall = hallOf(this.house.byFloor[f][0].kind), at = h => { const t = (this.house.y(f) + h - o.y) / d.y, x = o.x + d.x * t, z = o.z + d.z * t; return t > 0 && x > X0 - 0.4 && x < X1 + 0.4 && z > Z0 - 0.4 && z < Z1 + 0.4 ? [x, z] : null }
    for (const h of hall?.levels ?? []) { const q = at(h); if (q && hall.ground(...q) > h - 0.12) return q } return at(0) // a deck above the floor hides what lies behind it
  }
  // which floor of the house is under the pointer
  over(p) { const r = this.ray(p); let best = null, near = 1e9; for (const f of this.house.seen ?? []) { const y = this.house.y(f), top = f >= this.floors; BOX.min.set(X0 - 3.2, y + BASE, Z0 - 0.4); BOX.max.set(X1 + 0.4, y + (top ? 7.5 : RISE + BASE), Z1 + 0.4); const hit = r.intersectBox(BOX, B); if (hit) { const d = hit.distanceToSquared(r.origin); if (d < near) { near = d; best = f } } } return best }
  cursor(input, held) { const e = this.s.picture.renderer.domElement, m = input.by === 'mouse' ? input.pointers.find(p => !p.touch) : null; let c = ''; if (held.some(p => p.far > 0.02)) { c = 'grabbing'; this.hover = null } else if (m) { if ((this.looked = (this.looked ?? 0) + 1) % 6) return; const on = this.s.office?.under(m); this.hover = on?.p ?? null; c = on || this.mode === 'tower' && this.pick !== null ? 'pointer' : '' } else { this.hover = null; return } if (e.style.cursor !== c) e.style.cursor = c }
  // ---- the whole house
  house_(dt, input, taps, held) {
    const { eye, s } = this, drags = held.filter(p => p.far > 0.02), visible = innerHeight / eye.fine
    if (held.length === 2) { const d = hypot((held[0].x - held[1].x) * innerWidth, (held[0].y - held[1].y) * innerHeight); if (this.pinch) eye.closer(Math.log(d / this.pinch) * 6); this.pinch = d; this.drift = 0 } else { this.pinch = 0; if (drags.length === 1) { const p = drags[0], m = -p.dy / 2 * visible; eye.swing(p.dx / 2, eye.slides ? 0 : -p.dy / 2); if (eye.slides) { eye.slide(m); this.drift = this.drift * 0.7 + m / max(dt, 0.004) * 0.3 } } else if (abs(this.drift) > 0.4) { eye.slide(this.drift * dt); this.drift *= exp(-dt * 3.4) } }
    if (input.squeeze) eye.closer(input.squeeze * 0.09); else if (input.scroll) { if (eye.slides) eye.slide(-input.scroll / eye.fine); else if (input.scroll < -1 && (this.pushed = (this.pushed ?? 0) - input.scroll) > 30) { this.pushed = 0; this.go(this.at(input) ?? this.me.floor); return } } else if (this.quiet > 0.3) this.pushed = 0; if (input.pad) { eye.swing(-input.look[0] * 0.4, 0); const z = input.pad.value(7) - input.pad.value(6); if (abs(z) > 0.1) eye.closer(z * dt * 6) }
    // keys and controller go from floor to floor. (On a phone the left thumb does not walk here, it pushes the house)
    const thumb = held.some(p => p.walks), m = thumb ? [0, 0] : input.move, now = performance.now(), up = input.hits.has('PageUp') || input.hits.has('BracketRight') || input.pad?.fresh(5) ? 1 : input.hits.has('PageDown') || input.hits.has('BracketLeft') || input.pad?.fresh(4) ? -1 : 0; if (up || abs(m[1]) > 0.55 && now > (this.nextAt ?? 0)) { this.nextAt = now + (this.again ? 140 : 340); this.again = true; const d = up || (m[1] < 0 ? 1 : -1); this.pick = clamp((this.pick ?? this.from ?? this.me.floor) + d, 0, this.floors); eye.levelTo = this.pick; this.byKeys = true; s.noise?.tick?.(this.pick) } else if (abs(m[1]) < 0.3) { this.nextAt = 0; this.again = false }
    if (input.by === 'mouse' && !drags.length && input.pointers.some(p => !p.touch) && (hypot(...input.look) || !this.byKeys || input.pointers.some(p => p.dx || p.dy))) { this.byKeys = false; if ((this.asked = (this.asked ?? 0) + 1) % 4 === 0) this.pick = this.at(input) } else if (input.by === 'touch') this.pick = null
    const tap = taps.find(t => t.touch || t.button === 0), to = tap ? this.over(tap) : null, enter = input.press || input.hits.has('KeyE') || input.pad?.fresh(1); if (to !== null) this.go(to); else if (enter) this.go(this.pick ?? this.from ?? this.me.floor); else if (input.hits.has('KeyZ') || input.pad?.fresh(3) || hypot(...m) > 0.4 && abs(m[0]) > abs(m[1])) this.go(this.from ?? this.me.floor); this.sign(); this.cursor(input, held)
  }
  at(input) { const m = input.pointers.find(p => !p.touch && !p.ended); return m ? this.over(m) : null }
  // the name of the floor one points at, beside it
  sign() {
    const f = this.mode === 'tower' ? this.pick : null; if (f === null || f === undefined) { this.words('tag', ''); return } const { plan, people } = this.s, p = plan.floors[f], l = p ? p.seats.filter(Boolean) : [], here = !joined(this.s.link?.feed) ? 0 : l.filter(id => id === this.s.link.me || ['working', 'around'].includes(people.staff.by.get(id)?.state)).length, e = $('tag'); this.words('tag', !p ? 'Roof Garden' : p.kind === 'hall' ? `${p.name} · build ${num(p.n)}` : `${p.name} · ${num(l.length)} ${l.length === 1 ? 'person' : 'people'}${here ? `, ${num(here)} here now` : ''}`); if (!e) return
    A.set(4, this.house.y(f) + (p ? 4.9 : 3.2), Z1).project(this.s.camera); e.style.left = `${clamp((A.x + 1) / 2 * 100, 10, 90)}%`; e.style.top = `${clamp((1 - A.y) / 2 * 100, 8, 94)}%`
  }
  // ---- nobody presses anything: it looks at you, does something small, and after a while it goes back to its desk
  idle(dt, busy) {
    const { me, s } = this, r = me.robot; if (this.greet) return; if (busy || me.speed > 0.1 || me.mode !== 'walk' || s.office?.busy) { if (this.rest > 6) { r.lookAt(null); if (this.did >= 0) me.busy = 0 } this.rest = 0; this.did = -1; return } this.rest += dt; if (this.rest < 6) return
    if (!me.car) me.turn += wrap(this.yaw - me.turn) * (1 - exp(-dt * 3)); r.lookAt(this.viewer()); if (this.rest > HOME && !s.launch?.film && s.plan.seats.has(s.link?.me)) { this.rest = 0; r.lookAt(null); s.office?.go('desk'); return } const n = floor((this.rest - 6) / 8); if (n === this.did) return; this.did = n; const [mood, clip, speed] = [['joy', 'wave', 1], ['content', 'idle', 1], ['thinking', 'idle', 1], ['happy', 'cheer', 0.9], ['wonder', 'idle', 1], ['content', 'sip', 0.8], ['excited', 'dance', 1]][n % 7]; r.feel(mood, 5); if (me.car) { if (n % 4 === 0) { r.play('wave', { loop: false, then: 'type', again: true }); me.busy = 1.4; me.act = 'wave' } return } if (clip !== 'idle') { r.play(clip, { loop: clip === 'dance' || clip === 'sip', speed, then: 'idle', again: true }); me.busy = clip === 'dance' ? 3.6 : clip === 'sip' ? 3 : 1.4; me.act = { wave: 'wave', dance: 'dance', cheer: 'laugh' }[clip] ?? null }
  }
  // the few words one needs
  tell() {
    const { s, me } = this, touch = this.by === 'touch', pad = this.by === 'pad'; let t = ''; if (this.tv?.on || this.opens) t = ''
    else if (this.mode === 'tower') { if ((this.seenHouse = (this.seenHouse ?? 0) + 1) < 60 * 9) t = touch ? 'tap a floor to go in' : pad ? '<b>stick</b> choose a floor  <b>A</b> go in' : this.byKeys ? '<b>\u2191 \u2193</b> choose a floor  <b>Enter</b> go in' : '<b>click</b> a floor to go in' } else if (this.t < (touch ? 13 : 18) && !this.knows) { t = touch ? 'tap where you want to go' : pad ? '<b>left stick</b> walk  <b>Y</b> whole house' : '<b>WASD</b> walk  <b>click</b> go there  <b>Z</b> whole house'; if (me.speed > 1 && this.t > 7) this.knows = true }
    // in a car for the first time
    if (me.car && this.mode === 'me' && !this.tv?.on && s.cars.rode < 26 && s.cars.t - s.cars.since < 14) t = touch ? '<b>left thumb</b> drive  <b>tap yourself</b> horn' : pad ? '<b>left stick</b> drive  <b>A</b> horn  <b>B</b> get out' : '<b>WASD</b> drive  <b>Shift</b> faster  <b>Space</b> horn  <b>E</b> get out'
    s.hint(s.office?.busy ? '' : t); const p = s.plan.floors[this.mode === 'me' ? this.eye.floor : me.floor]; this.words('where', p ? `Floor ${p.f + 1} · ${p.name}` : 'Roof Garden')
  }
  /** For a screen on the wall: the office shows itself. */
  show_(on) { (this.tv ??= new Tv(this.s))[on ? 'start' : 'stop']() }
  /** What one needs to stand here again when the page opens again. */
  get kept() { const { me, eye } = this; return { f: me.floor, x: me.pos.x, z: me.pos.z, turn: me.turn, mode: this.mode, eye: eye.floor, in: eye.inTo, turned: eye.turn } }
}
