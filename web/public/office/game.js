// What happens when: the opening, walking, the lift, the slide, the look at the whole tower, and flying from one to the other.
import * as T from 'three/webgpu'
import { ask, phone } from '../engine/load.js'
import { Arrive } from './arrive.js'
import { Mark } from './mark.js'
import { Me, clamp, mix, smooth, wrap } from './me.js'
import { CEIL, EDGE, FH, KINDS, MID, SEG, SLIDE, VOID, WALK, bridgeAngle, gateAngle } from './plan.js'
import { Tv } from './tv.js'
const { sin, cos, atan2, hypot, abs, max, min, PI, floor, round, exp, tan } = Math, $ = id => document.getElementById(id), R0 = 13
const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), GO = new T.Vector3(), AIM = new T.Vector3()
// where else the eye may stand while one floats: up and down, then round the side
const AROUND = [[0.35, 0], [-0.35, 0], [0.7, 0], [-0.7, 0], [0, 0.6], [0, -0.6], [0.5, 0.6], [0.5, -0.6], [-0.5, 0.6], [-0.5, -0.6], [1.05, 0], [-1.05, 0], [0, 1.2], [0, -1.2], [0.6, 1.2], [0.6, -1.2], [-0.6, 1.2], [-0.6, -1.2], [0, 1.9], [0, -1.9]]
// long lamps that follow the tables (metres from the middle): the eye stays under them
const BARS = { desks: [10.3, 13.3] }, BRIGHT = { library: 3, garden: 2.9, kitchen: 2.6, desks: 2.5, play: 2.3, theatre: 0.9, meet: 0.8, studio: 0.5, server: 0.3, nap: 0.2 }
export class Game {
  constructor(s) {
    this.s = s; this.tower = s.tower; this.lift = s.lift; this.me = new Me(s, s.cast ?? 'bot-mint', s.floor); this.yaw = 0; this.pitch = 0.3; this.far = 4.1; this.mode = 'me'; this.open = 0; this.quiet = 0; this.shown = {}
    this.view = s.view; this.look(this.me.pos.x > 0 ? PI / 2 : -PI / 2); this.yaw = atan2(this.me.pos.x, this.me.pos.z); this.floors = this.tower.floors; this.list(); this.pick = null; this.cam = { along: 0, y: 0, far: 100 }; this.focus = new T.Vector3(); this.reach = this.far; this.side = 0; this.rest = 0; this.mark = s.marker = new Mark(this.tower); s.scene.add(this.mark.mesh); this.start(); this.hello(0); this.place(0, true)
  }
  look(yaw) { this.yaw = yaw }
  // ---- the list of the floors at the side
  list() {
    const box = $('floors'), { plan } = this.s; if (!box) return; const names = plan.floors.map((f, i) => `${i + 1} · ${f.name}`).concat('Roof Garden'), n = names.length; this.tag = document.createElement('b'); box.replaceChildren(...names.map((_, i) => { const e = document.createElement('i'); e.dataset.f = i; e.style.setProperty('--h', round((plan.floors[i]?.hue ?? 0.12) * 360)); return e }).reverse(), this.tag); const at = e => { const r = box.getBoundingClientRect(); return clamp(floor((1 - (e.clientY - r.top) / r.height) * n), 0, n - 1) }
    let held = false; const show = f => { this.tag.textContent = names[f]; this.tag.style.bottom = `${(f + 0.5) / n * 100}%`; box.classList.add('on') }
    box.addEventListener('pointerdown', e => { held = true; try { box.setPointerCapture(e.pointerId) } catch {} show(at(e)) }); box.addEventListener('pointermove', e => show(at(e))); box.addEventListener('pointerleave', () => { if (!held) box.classList.remove('on') }); box.addEventListener('pointerup', e => { held = false; box.classList.remove('on'); this.go(at(e)); $('view').focus({ preventScroll: true }) }); this.rows = [...box.querySelectorAll('i')].reverse()
    for (const [id, f] of [['whole', () => this.whole()], ['up', null], ['down', null]]) { const e = $(id); if (!e) continue; if (f) e.addEventListener('click', () => { f(); $('view').focus({ preventScroll: true }) }); else { const d = id === 'up' ? 1 : -1; e.addEventListener('pointerdown', q => { try { e.setPointerCapture(q.pointerId) } catch {} this.held = d }); for (const t of ['pointerup', 'pointercancel']) e.addEventListener(t, () => { this.held = 0 }) } }
  }
  // to another floor: with the lift if one stands in it, else in one flight along the open middle
  go(f) { const { me } = this; if (this.arrive) this.comes(false); if (this.mode === 'tower') { this.enter(this.tower.byFloor[f].filter(p => p.room || p.title).sort((a, b) => abs(wrap(a.A - this.front)) - abs(wrap(b.A - this.front)))[0]); return } if (me.mode === 'lift') { this.lift.to = f; this.sent = true; return } if (me.mode === 'float' && f !== me.floor && this.mode === 'me') { const { weight } = this.s, n = abs(f - me.floor); weight.goTo(f); this.glide = { from: this.view.seenAt.clone(), look: this.view.seenTo.clone(), t: 0, long: 1.4 + min(2.4, n * 0.12) }; const a = gateAngle(f) + 0.35; weight.me.c.set(-cos(a) * 3.3, f * FH + 1.8, -sin(a) * 3.3); weight.me.v.set(0, 0, 0); this.yaw = atan2(cos(a), sin(a)); this.pitch = -0.05; this.s.noise?.fly(); return } if (me.mode !== 'walk' || f === me.floor || this.mode !== 'me') return; this.glide = { from: this.view.seenAt.clone(), look: this.view.seenTo.clone(), t: 0, long: 1.1 + min(1.6, abs(f - me.floor) * 0.07) }; me.at(f, gateAngle(f) - 0.62, 5.4); this.yaw = atan2(me.pos.x, me.pos.z); this.s.noise?.fly(); me.robot.hop(1) }
  // to a place, by itself: t { floor, place, x, z, turn } (office.js)
  travel(t, hurry = 1.75) {
    const { me } = this, ways = this.s.people.staff?.ways; if (this.mode !== 'me' || !ways) return false; if (me.mode === 'lift') { me.floor = clamp(round(this.lift.y / FH), 0, this.floors); const b = bridgeAngle(me.floor); me.pos.set(-cos(b) * 5.45, me.floor * FH, -sin(b) * 5.45) } else if (me.mode !== 'walk' && me.mode !== 'trip') return false; if (me.mode === 'trip') me.floor = clamp(round(me.pos.y / FH), 0, this.floors)
    if (this.s.throws.held) this.s.throws.drop(); const from = { floor: me.floor, x: me.pos.x, z: me.pos.z, place: me.mode === 'trip' && me.flies ? null : me.inRoom?.room ? me.inRoom : null }; if (from.floor >= this.floors || t.floor >= this.floors) { from.place = null } me.to = t; me.trip = ways.go(from, t.floor >= this.floors ? { ...t, place: null } : t, { hurry }); me.mode = 'trip'; me.flies = undefined; this.greet = null; this.quiet = 1; this.after = null; return true
  }
  // what the player holds: a phone is held in two hands before the first touch too
  get by() { const { by } = this.input; return by === 'mouse' && phone ? 'touch' : by }
  words(id, text) { if (this.shown[id] === text) return; this.shown[id] = text; $(id).textContent = text ?? ''; $(id).classList.toggle('on', !!text) }
  step(dt, input) {
    this.mark.update(dt, this.cam.far);    const { s, me } = this; this.t = (this.t ?? 0) + dt; this.input = input; const taps = input.pointers.filter(p => p.ended && p.far < 0.035 && performance.now() - p.since < 420 && !p.walks)
    if (input.look[0] || input.look[1] || input.pointers.some(p => p.down)) this.quiet = 0; else this.quiet += dt
    if (this.mode !== 'me' || s.launch.film) s.office?.clear()
    if (this.tv?.on && !s.launch.film) {
      const was = this.mode, calm = { ...input, pointers: [], hits: new Set(), press: false, wheel: 0, move: [0, 0], look: [0, 0] }, up = s.launch.state === 'space'; if (was === 'tower') this.stand(dt, calm, []); else if (was === 'flight') this.flight(dt); else if (up) this.play(dt, calm, []); else { this.lift.update(dt); this.tv.update(dt); return }
      if (up) this.tv.above(dt); else if (this.mode === 'me') this.tv.back(); else this.tv.update(dt); return
    }
    if (this.mode === 'flight') this.flight(dt); else if (this.mode === 'tower') this.stand(dt, input, taps); else this.play(dt, input, taps)
    this.rows?.forEach((r, i) => { const on = i === me.floor; if (r.on !== on) { r.on = on; r.classList.toggle('here', on) } })
    document.body.classList.toggle('riding', (me.mode === 'lift' || me.mode === 'float' && this.by === 'touch') && this.mode === 'me' && !s.launch.film)
  }
  // where one stands when the page opens: before one's own room or another bright one, near the gate, with room for the eye behind one
  // and before one. Everybody of a floor has a place of their own there: a team that opens the page in the morning stands side by side
  start() {
    const { me } = this, f = me.floor, g = gateAngle(f) - 0.62, { staff } = this.s.people, { seats } = this.s.plan, id = this.s.link?.me, o = new T.Vector3(), d = new T.Vector3()
    const eye = (x, z, yaw, p) => this.free(o.set(x, f * FH + 1.46, z), d.set(sin(yaw) * cos(p), sin(p), cos(yaw) * cos(p))), list = []
    for (const p of this.tower.byFloor[f] ?? []) if (p.room) for (let row = 0; row < 4; row++) for (let n = -4; n <= 4; n++) {
      const q = p.A + n * 0.15 + (row % 2 ? 0.075 : 0), R = 7.35 + row * 0.95, X = -cos(q) * R, Z = -sin(q) * R; if (abs(wrap(q - p.A)) > p.data[8] - 0.09) continue; const [x, z] = me.settle(f, X, Z); if (hypot(x - X, z - Z) > 0.45) continue
      const t = atan2(-x, -z), back = min(eye(x, z, t + PI, 0.3), eye(x, z, t + PI + 0.28, 0.3), eye(x, z, t + PI - 0.28, 0.3)); list.push({ x, z, p, like: (BRIGHT[p.kind] ?? 1.4) - abs(wrap(p.A - g)) * 0.3 - abs(n) * 0.1 - row * 0.2 + min(0, back - 3.4) * 1.6 + min(0, eye(x, z, t + 0.3, 0.05) - 2.3) })
    }
    me.on = 'walk'; const taken = []; for (const i of seats?.get(id)?.f === f ? [...seats].filter(([, q]) => q.f === f).map(([i]) => i).sort() : [id]) { const own = staff?.desk(i)?.place; let best = null, most = -1e9; for (const e of list) { const m = e.like + (e.p === own ? 1.2 : 0) - (taken.some(t => hypot(t.x - e.x, t.z - e.z) < 1.05) ? 50 : 0); if (m > most) { most = m; best = e } } taken.push(best ?? { x: -cos(g) * 6.4, z: -sin(g) * 6.4 }); if (i === id) break }
    const { x, z } = taken.at(-1); me.at(f, atan2(-z, -x), hypot(x, z)); this.greet = { t: 0, a: me.turn }
  }
  // On a first visit the card still works on the pictures nobody sees when the page opens: the world stands still like the waiting
  // picture until that is done, so that the greeting never jumps.
  hold() { const g = this.greet, card = this.s.picture.renderer.backend.device; if (!g || !card || ask.has('still')) return; const from = performance.now(); g.still = () => performance.now() - from < 2500; card.queue.onSubmittedWorkDone().then(() => { g.still = null }) }
  // the eye comes in from outside (arrive.js); then the robot waves
  comes(on = true) { if (!on && this.arrive) { this.evening(0); this.tower.quick = false } this.arrive = on ? new Arrive(this) : null; document.body.classList.toggle('arrives', on) }
  // the first seconds: it looks around, sees you, waves, and the eye goes round behind it
  hello(dt) {
    const g = this.greet, { me } = this, r = me.robot, c = this.view.seenAt, at = this.gaze ??= new T.Vector3(); g.t += dt; const { t } = g, k = smooth(clamp((t - 2.15) / 1.35, 0, 1)); this.yaw = g.a + 0.3 * (1 - k) + PI * k; this.far = mix(2.35, 4.1, k); this.pitch = mix(0.05, 0.3, k)
    if (!g.one) { g.one = true; r.feel('wonder', 1); me.busy = 9 } const a = me.turn + (t < 0.45 ? 0.9 : -0.8); if (t < 0.95) at.set(me.pos.x + sin(a) * 3, me.pos.y + (t < 0.45 ? 2.1 : 1.0), me.pos.z + cos(a) * 3); else at.copy(c); r.lookAt(k < 0.35 ? at : null); this.fill(1 - smooth(clamp((t - 2.0) / 1.1, 0, 1)))
    if (t > 0.95 && !g.two) { g.two = true; r.feel('joy', 2.4); r.hop(0.5); r.play('wave', { loop: false, then: 'idle', again: true }); this.s.noise?.hello(null, r) } if (k >= 1) { this.greet = null; me.busy = 0; this.rest = 0 }
  }
  // a soft light from beside the eye, for a face that looks at you
  fill(k) { this.s.light.front.value.set(0.22 + 0.36 * k, 0.2 + 0.32 * k, 0.18 + 0.27 * k) }
  // whoever designs a look sees it: one gets up, turns round to the eye, and shows one's back while the logo goes there (in the house: corner.js)
  poses(dt) {
    const { me, s } = this, r = me.robot, on = !!s.looks.trial, q = this.tries ??= { far: this.far, pitch: this.pitch, t: 0, sat: me.mode === 'sit' }, near = 1 - exp(-dt * 4); if (!on) { this.tries = null; this.far = q.far; this.pitch = q.pitch; r.lookAt(null); if (q.sat && me.mode === 'walk') s.office?.go('desk'); return }
    q.t += dt; this.rest = 0; if (q.t < 1.6) { this.far += (2.75 - this.far) * near; this.pitch += (0.1 - this.pitch) * near } this.warm = min(1, (this.warm ?? 0) + dt * 0.8); this.fill(this.warm * 0.25); if (me.mode === 'sit' && me.chair.t >= 1) me.stand(); if (me.mode !== 'walk' || me.speed > 0.1) return
    // (from where nothing stands between the two: no desk, no screens)
    if (q.way === undefined) { let most = 0; for (let i = 0; i < 16; i++) { const a = this.yaw + (i & 1 ? 1 : -1) * (i + 1 >> 1) * PI / 8; let l = 0; for (let d = 0.4; d < 3.2; d += 0.2) { const x = me.pos.x + sin(a) * d, z = me.pos.z + cos(a) * d, [X, Z] = me.settle(me.floor, x, z); if (hypot(X - x, Z - z) > 0.04) break; l = d } if (l > most + 0.3) { most = l; q.way = a } } q.way ??= this.yaw; q.t = 0 } if (q.t < 1.6) this.yaw += wrap(q.way - this.yaw) * near
    const c = this.view.seenAt, back = s.looks.side === 'back'; me.turn += wrap(atan2(c.x - me.pos.x, c.z - me.pos.z) + (back ? 2.7 : 0) - me.turn) * near; r.lookAt(back ? null : (this.gaze ??= new T.Vector3()).copy(c))
  }
  // nobody presses anything: after a while it turns round to you and does something small
  idle(dt, busy) {
    const { me } = this, r = me.robot; if (this.tries || this.s.looks?.trial) return this.poses(dt); if (busy || me.speed > 0.1 || me.mode !== 'walk') { if (this.rest > 5) { r.lookAt(null); me.busy = 0 } this.rest = 0; this.act = -1; this.warm = max(0, (this.warm ?? 0) - dt * 2); this.fill(this.warm * 0.25); return } this.rest += dt; if (this.rest < 5) return; this.warm = min(1, (this.warm ?? 0) + dt * 0.8); this.fill(this.warm * 0.25)
    const c = this.view.seenAt, want = atan2(c.x - me.pos.x, c.z - me.pos.z); me.turn += wrap(want - me.turn) * (1 - exp(-dt * 4)); r.lookAt(this.gaze.copy(c)); const n = floor((this.rest - 5.3) / 4.6); if (n >= 0 && n !== this.act) { this.act = n; const [mood, clip, speed] = [['joy', 'wave', 1], ['thinking', 'complain', 0.8], ['excited', 'dance', 1], ['wonder', 'idle', 1], ['happy', 'cheer', 1], ['content', 'airplane', 0.9], ['surprised', 'idle', 1]][n % 7]; r.feel(mood, 4); r.play(clip, { loop: clip === 'dance' || clip === 'airplane', speed, then: 'idle', again: true }); me.busy = 4.6; if (n % 3 === 0) r.hop(0.4) }
  }
  play(dt, input, taps) {
    if (this.s.launch.state === 'space') { if (this.arrive) this.comes(false); if (this.me.mode !== 'float') { this.s.weight.begin(); this.s.weight.rise() } this.float(dt, input, taps); return }
    const any = input.press || input.wheel || input.up || hypot(...input.move) > 0.1 || input.look[0] || input.look[1] || input.hits.size > 0 || taps.length > 0; if (this.arrive && !this.greet) this.comes(false) /* already on its way to somewhere */; if (this.arrive) { const c = this.arrive; if (any && c.t > 0.3) c.hurry(); this.me.walk(dt, [0, 0], false); this.lift.update(dt); c.step(dt); if (c.done) { this.comes(false); this.greet.t = 0.95; this.greet.one = true } return }
    if (this.greet) { if (any && this.greet.t > 0.3) this.greet.t = max(this.greet.t, 2.15); this.hello(dt); this.me.walk(dt, [0, 0], false); this.lift.update(dt); this.place(dt); this.tell(); return } this.idle(dt, any)
    const { me, lift, s } = this, press = input.press || (me.mode !== 'walk' && taps.length > 0), jump = input.press || taps.some(t => t.touch || t.button === 0)
    this.yaw -= input.look[0] * 1.25; this.pitch = clamp(this.pitch + input.look[1] * 1.1, -0.55, 1.15); if (input.wheel) { if (input.wheel > 0 && this.far >= 6.4) { this.whole(); return } this.far = clamp(this.far * (1 + input.wheel * 0.16), 1.9, 6.5) }
    if (input.hits.has('KeyZ') || input.hits.has('Tab') || input.pad?.fresh(3)) { this.whole(); return }
    let up = 0
    if (me.mode === 'walk') {
      const f = [-sin(this.yaw), -cos(this.yaw)], go = [f[0] * -input.move[1] + -f[1] * input.move[0], f[1] * -input.move[1] + f[0] * input.move[0]], what = me.walk(dt, go, input.run), done = s.office?.step(dt, input, taps) || this.handy(input, taps); if (this.come > 0) { this.come -= dt; if (hypot(...go) > 0.2 || this.quiet < 0.3) this.come = 0; else { me.turn += wrap(me.face - me.turn) * (1 - exp(-dt * 7)); this.yaw += wrap(me.face + PI + 0.35 - this.yaw) * (1 - exp(-dt * 4)) } } if (jump && !done) { if (me.on === 'bridge' && !lift.here(me.floor)) this.call(); else me.hop() }
      if (me.on === 'bridge' && !lift.here(me.floor) && lift.to !== me.floor) this.call()
      // the view comes round behind whoever walks and does not look around
      if (this.quiet > 0.9 && hypot(...input.move) > 0.3) this.yaw += wrap(me.turn + PI - this.yaw) * (1 - exp(-dt * 1.1)) * min(1, abs(input.move[0]) * 1.2 + 0.12) * (input.move[1] > 0.5 ? 0 : 1)
      if (what === 'lift') { this.yaw = atan2(-1, -0.12) + PI; this.pitch = 0.16; s.noise?.door(); this.sent = false }
      if (what === 'slide') s.noise?.go()
    } else if (me.mode === 'lift') {
      up = clamp(-input.move[1] + input.up * (input.by === 'pad' ? 1 : 0) + (this.held ?? 0), -1, 1); if (abs(up) < 0.25) up = 0; if (up) this.sent = false; me.ride(dt, this.yaw); const out = (abs(input.move[0]) > 0.6 && !up) || press; if (out && lift.v === 0) { me.leave(); s.noise?.door(); this.yaw = -bridgeAngle(me.floor) - PI / 2 + PI + PI } else if (press) this.wants = true; if (this.wants && lift.v === 0) { this.wants = false; me.leave(); s.noise?.door() }
    } else if (me.mode === 'trip') {
      if (hypot(...input.move) > 0.3 && !me.flies || press && !me.flies) { me.trip = null; me.mode = 'walk'; me.v = [0, 0]; me.floor = clamp(round(me.pos.y / FH), 0, this.floors); this.after = null } else { if (this.quiet > 0.6) { const f = me.flies; this.yaw += wrap((me.trip.turn ?? me.turn) + PI - this.yaw) * (1 - exp(-dt * (f ? 3.4 : 3))); this.pitch += ((f ? 0.16 : 0.26) - this.pitch) * (1 - exp(-dt * 2)) } if (me.journey(dt)) { this.quiet = 1; this.come = 1.2; const go = this.after; this.after = null; go?.() } }
    } else if (me.mode === 'path') me.follow(dt)
    else if (me.mode === 'sit') { me.work(dt); const used = s.office?.step(dt, input, taps); if (!used && me.chair.t >= 1 && (hypot(...input.move) > 0.4 || input.press)) me.stand() }
    else if (me.mode === 'slide') { const what = me.slide(dt, clamp(input.move[0], -1, 1)); if (what === 'ring') { s.noise?.ring(me.last, me.fast); this.flash = 1 } if (press && me.stop === null && me.last > 0) { const f = floor((me.s - 5) / FH); if (f > 0) me.stop = f; this.s.say(f > 0 ? `Out at floor ${f + 1}` : '') } if (what === 'out') { s.noise?.leave(); this.quiet = 0 } }
    else if (me.mode === 'leap') { if (me.land(dt)) this.yaw = atan2(me.pos.x, me.pos.z) + 0.3 }
    lift.update(dt, up); this.place(dt); this.tell()
  }
  // take what lies about, throw it at whom you like. Returns true when the tap was for that
  handy(input, taps) {
    const { me, s } = this, { throws, weight, view, camera, launch } = s, { hits, pad } = input; if (me.mode !== 'walk') { weight.aim = null; return false } const key = hits.has('KeyR') || !s.office?.near && (hits.has('KeyE') || pad?.fresh(1)) || throws.held && (hits.has('KeyE') || pad?.fresh(1)), tap = launch.close ? null : taps.find(t => t.touch || t.button === 0) ?? input.pointers.find(p => p.ended && p.walks && p.far < 0.03 && performance.now() - p.since < 260), m = tap ?? (this.by === 'mouse' ? input.pointers.find(p => !p.ended) : null), ahead = this.front3 ??= new T.Vector3(), eye = camera.position; ahead.set(-sin(this.yaw), 0, -cos(this.yaw)); view.put()
    const ray = m ? AIM.set(m.x, m.y, 0.5).unproject(camera).sub(eye).normalize() : null, free = this.free3 ??= new T.Vector3(); free.set(0, 0.1, 0.5).unproject(camera).sub(eye).normalize()
    if (throws.held) { const p = (ray && throws.whom(eye, ray)) || (!tap && throws.whom(eye, free)) || null; weight.aim = p ? this.spot(p, p.at, p.pet ? 0.3 : 0.8, p.pet ? 0.4 : 0.72) : null; if (key || tap) { throws.toss(eye, tap || !p && ray ? ray : free, p); return true } return false }
    let q = ray && throws.find(eye, ray, ahead); if (!q && (!s.office?.near || tap || key)) { q = throws.find(eye, null, ahead); if (q && tap) { const p = this.spot(q, q.at, throws.size(q.what).y, throws.size(q.what).r), o = this.o3 ??= new T.Vector3(); o.copy(p.c).project(camera); if (hypot((o.x - tap.x) * innerWidth / 2, (o.y - tap.y) * innerHeight / 2) > max(60, p.r * 1.5 * innerHeight / eye.distanceTo(p.c))) q = null } } weight.aim = q ? this.spot(q, q.at, throws.size(q.what).y, throws.size(q.what).r) : null; if (q && (key || tap)) { throws.take(q); return true } return false
  }
  spot(o, at, y, r) { const m = o.mark ??= { c: new T.Vector3(), r }; m.c.set(at.x, at.y + y, at.z); return m }
  call() { this.lift.to = this.me.floor; this.s.noise?.call() }
  // ---- without weight: forward is where one looks. Take something, throw it, fly to the next floor
  float(dt, input, taps) {
    const { me, s } = this, { weight, view, camera } = s, { codes, hits, pad, move } = input; this.fill(0); this.rest = 0
    // a short touch of the left thumb that does not push is a tap as well
    if (!taps.length) taps = input.pointers.filter(p => p.ended && p.walks && p.far < 0.03 && performance.now() - p.since < 260)
    this.yaw -= input.look[0] * 1.25; this.pitch = clamp(this.pitch + input.look[1] * 1.1, -1.32, 1.32); if (input.wheel) { if (input.wheel > 0 && this.far >= 9) { this.whole(); return } this.far = clamp(this.far * (1 + input.wheel * 0.16), 1.9, 9.2) }
    if (hits.has('KeyZ') || hits.has('Tab') || pad?.fresh(3)) { this.whole(); return }
    const c = cos(this.pitch), ahead = -move[1], up = codes.has('Space') - (codes.has('KeyQ') || codes.has('KeyC')) + (pad ? pad.value(7) - pad.value(6) : 0) + (this.held ?? 0), fast = input.run || !!(pad && (pad.on(5) || pad.on(10))) || this.by === 'touch' && hypot(move[0], move[1]) > 0.96
    GO.set(-sin(this.yaw) * c * ahead + cos(this.yaw) * move[0], -sin(this.pitch) * ahead + up, -cos(this.yaw) * c * ahead - sin(this.yaw) * move[0]); if (GO.lengthSq() > 0.01) this.moved ??= this.t; weight.fly(dt, GO, fast); this.place(dt)
    // what is under the mouse or the finger; with keys and controller the middle of the picture counts
    const by = this.by, tap = taps.find(t => t.touch || t.button === 0), m = tap ?? (by === 'mouse' ? input.pointers.find(p => !p.ended) : null), front = this.front3 ??= new T.Vector3(); front.set(-sin(this.yaw) * c, -sin(this.pitch), -cos(this.yaw) * c); view.put(); AIM.set(m?.x ?? 0, m?.y ?? 0.05, 0.5).unproject(camera).sub(camera.position).normalize(); const take = tap || hits.has('KeyE') || hits.has('Enter') || pad?.fresh(0)
    if (weight.held) { weight.aim = null; if (take) { A.copy(camera.position).addScaledVector(AIM, 26).sub(weight.held.c).normalize(); weight.toss(A) } } else { const b = weight.look(camera.position, m ? AIM : null, front); if (take && b && !b.button) weight.take(b) }
    this.lift.update(dt); this.tell()
  }
  // how far the eye can go from o along d before something hard is in its way
  free(o, d) { const { me } = this; let l = 0.5; for (let q = 0.62; q < this.far + 0.12; q += 0.12) { C.copy(o).addScaledVector(d, q); const c = me.clear(C.x, C.y, C.z, me.floor); if (!c) break; if (c !== 'glass') l = q } return min(l, this.far) }
  // the lamps that hang in a room: the eye slides around them, so that none fills the picture
  dodge(P) {
    const { me } = this, r = hypot(P.x, P.z), f = me.floor; if (r < WALK || r > EDGE || f >= this.floors) return; const p = me.room(f, atan2(-P.z, -P.x)), l = this.tower.kinds[p?.kind]?.info.hung ?? [], bars = BARS[p?.kind]; if (!l.length && !bars) return; const c = cos(p.A), s = sin(p.A); let X = P.x * s - P.z * c, Y = P.y - f * FH, Z = P.x * c + P.z * s + MID
    // under a wide shade it goes down, for from above the shade would hide the robot
    for (const [x, y, z, w] of l) { if (w > 0.2) { const t = smooth(clamp((2.3 - hypot(X - x, Z - z)) / 1.2, 0, 1)), low = y - 0.62; if (Y > low) Y += (low - Y) * t; continue } const a = X - x, b = Y - y - 0.04, e = Z - z, R = w + 0.95, d = hypot(a, b, e); if (d > R || d < 1e-3) continue; const k = (w + 0.42 + 0.53 * (d / R) ** 2) / d; X = x + a * k; Y = y + b * k; Z = z + e * k } if (bars && abs(X) < r * 0.34) for (const R of bars) { const d = abs(r - R); if (d < 2.4) Y = min(Y, mix(2.06, 2.75, smooth(clamp((d - 0.7) / 1.7, 0, 1)))) } Y = min(Y, CEIL - 0.14); P.set(X * s + (Z - MID) * c, Y + f * FH, (Z - MID) * s - X * c)
  }
  // ---- where the eye is
  place(dt, cut = false) {
    const { me, view, lift } = this, r = me.robot; let speed = 14, turn = 16, fov = 60
    if (me.mode === 'slide' || me.mode === 'leap') {
      // behind the robot in the channel, a little over it; at the start it looks from the side
      const way = hypot(FH, SLIDE.r * SLIDE.turn) / FH, fast = clamp((me.fast - 2) / 7, 0, 1), back = me.mode === 'leap' ? 1.7 : mix(2.0, 2.5, fast), P = Me.line(me.s + back / way, A), Q = Me.line(me.s - 3.2 / way, B), over = 1.35 - 0.2 * fast; view.at.copy(P); view.at.y += over; const k = 1 - 0.5 / hypot(P.x, P.z); view.at.x *= k; view.at.z *= k; view.to.copy(Q).lerp(r.at, 0.55); view.to.y += 0.5; fov = mix(62, 84, fast * fast); this.roll = mix(this.roll ?? 0, clamp(-me.lean * 0.2, -0.3, 0.3), 1 - exp(-dt * 5)); speed = me.since < 0.8 ? 5 : 18; turn = me.since < 0.8 ? 6 : 14; this.reach = this.far
      if (this.input?.codes.has('KeyC') || this.input?.look[1] > 0.02) { }
    } else if (me.mode === 'lift') {
      if (!this.settled && this.rode !== undefined) { const up = lift.y - this.rode; view.seenAt.y += up; view.seenTo.y += up } this.rode = lift.y // the eye rides along: else it stays behind and cuts off the head
      const inside = this.far < 2.6, p = clamp(this.pitch - 0.1, -0.9, 0.9); let a = atan2(-cos(this.yaw), -sin(this.yaw)); const eye = lift.y + (inside ? 1.92 : 1.6 + p * 1.6)
      if (!inside) for (let f = max(0, floor(eye / FH) - 1), e = min(this.floors - 1, floor(eye / FH) + 1); f <= e; f++) { const near = smooth(clamp(1 - (abs(f * FH + 0.2 - eye) - 0.9) / 2.8, 0, 1)), b = bridgeAngle(f), o = wrap(a - b), room = 0.62 * near; if (abs(o) < room) a = b + (o < 0 ? -room : room) }
      const d = [-cos(a), -sin(a)], out = inside ? 0.8 : 2.32; view.at.set(d[0] * out, eye, d[1] * out); view.to.set(-d[0] * 4, eye - (inside ? tan(p) * 4.8 : (eye - lift.y - 0.95) * (out + 4) / out), -d[1] * 4); fov = inside ? 76 : 74; speed = 9; turn = 12; this.roll = (this.roll ?? 0) * exp(-dt * 6); if (this.settled) { speed = 0; turn = 0 } else if (view.seenAt.distanceTo(view.at) < 0.06) this.settled = true
    } else if (me.mode === 'float') {
      const { weight } = this.s, b = weight.me, fast = clamp(b.v.length() / 9, 0, 1), o = B.copy(b.c), D = this.D2 ??= new T.Vector3(); let h = 0.5 + 0.42 * cos(this.pitch); while (h > 0.05 && !weight.free(o.x, b.c.y + h, o.z)) h -= 0.08; this.over = mix(this.over ?? 0, h, 1 - exp(-dt * 12)); o.y += min(h, this.over)
      // something is behind the robot: the eye goes over it, under it or beside it, the shortest way to a free place, so that one still sees who flies
      const bow = this.bow ??= { p: 0, y: 0, P: 0, Y: 0 }, way = (p, y) => D.set(sin(this.yaw + y) * cos(p), sin(p), cos(this.yaw + y) * cos(p)), long = (p, y, end, step) => { way(p, y); let l = 0.15; for (let q = 0.3; q < end + step; q += step) { C.copy(o).addScaledVector(D, q); if (!weight.free(C.x, C.y, C.z)) break; l = q } return min(l, end) }
      const want = min(2.3, this.far); let l = long(this.pitch, 0, want, 0.15), most = l; if (l >= want) bow.P = bow.Y = 0; else if (long(this.pitch + bow.P, bow.Y, want, 0.3) < want - 0.35) { bow.P = bow.Y = 0; for (const [dp, dy] of AROUND) { const p = this.pitch + dp; if (abs(p) > 1.35) continue; const m = long(p, dy, want, 0.3) - 0.45 * hypot(dp, dy * cos(p)); if (m > most + 0.2) { most = m; bow.P = dp; bow.Y = dy } } }
      { const k = cut ? 1 : 1 - exp(-dt * (this.reach < 1.2 ? 16 : 6.5)); bow.p += (bow.P - bow.p) * k; bow.y += (bow.Y - bow.y) * k } const bent = clamp(hypot(bow.p, bow.y) / 0.8, 0, 1); l = long(clamp(this.pitch + bow.p, -1.4, 1.4), bow.y, this.far, 0.15)
      this.reach = l < this.reach ? mix(this.reach, l, 1 - exp(-dt * 20)) : mix(this.reach, l, 1 - exp(-dt * (this.reach < 1.6 ? 9 : 2.5))); view.at.copy(o).addScaledVector(D, max(0.2, this.reach)); view.to.copy(o).addScaledVector(D, -0.4); view.to.x -= sin(this.yaw) * cos(this.pitch) * bent; view.to.y -= sin(this.pitch) * bent; view.to.z -= cos(this.yaw) * cos(this.pitch) * bent; { const g = r.group; if (this.reach < 1.05) g.visible = false; else if (this.reach > 1.2) g.visible = true } const R = C.set(cos(this.yaw), 0, -sin(this.yaw)), X = this.X ??= new T.Vector3(); let e = (weight.held ? 0.78 : 0.98) * min(1, this.reach / 3.4) * (innerHeight > innerWidth ? 0.4 : 1); while (e > 0.05) { X.copy(view.at).addScaledVector(R, e + 0.15); if (weight.free(X.x, X.y, X.z)) break; e -= 0.1 } this.side += (max(0, e) - this.side) * (1 - exp(-dt * 4)); view.at.addScaledVector(R, this.side); view.to.addScaledVector(R, this.side); this.dodge(view.at)
      const lean = clamp(wrap((this.wasYaw ??= this.yaw) - this.yaw) / max(dt, 1e-3) * 0.05, -0.16, 0.16); this.wasYaw = this.yaw; this.roll = mix(this.roll ?? 0, lean + 0.025 * sin((this.t ?? 0) * 0.4), 1 - exp(-dt * 2.6)); speed = 13; turn = 20; fov = 62 + 9 * fast
    } else {
      this.roll = (this.roll ?? 0) * exp(-dt * 6); const h = me.mode === 'path' ? 1.3 : 1.46, o = B.set(r.at.x, me.pos.y + h + me.jump * 0.4 + (me.mode === 'walk' ? me.up ?? 0 : 0), r.at.z), D = this.D2 ??= new T.Vector3(), way = p => D.set(sin(this.yaw) * cos(p), sin(p), cos(this.yaw) * cos(p))
      // with a wall behind it the eye climbs over the head and looks at what lies ahead
      let l = this.free(o, way(this.pitch)), best = this.pitch; if (l < min(2.6, this.far)) for (let q = max(this.pitch, 0) + 0.14; q < 1.2; q += 0.14) { const m = this.free(o, way(q)); if (m > l + 0.12) { l = m; best = q } } this.over = cut ? best - this.pitch : mix(this.over ?? 0, best - this.pitch, 1 - exp(-dt * 7)); const d = way(min(1.25, this.pitch + this.over)); l = this.free(o, d)
      this.reach = l < this.reach ? mix(this.reach, l, 1 - exp(-dt * 22)) : mix(this.reach, l, 1 - exp(-dt * 3)); view.at.copy(o).addScaledVector(d, max(0.75, this.reach)); const climbed = this.greet ? 0 : clamp(this.over / 0.8, 0, 1); view.to.copy(o).addScaledVector(way(0), -1.15 * climbed); { const R = C.set(cos(this.yaw), 0, -sin(this.yaw)), X = this.X ??= new T.Vector3(); const rr = hypot(o.x, o.z) || 1, inner = -(o.x * R.x + o.z * R.z) / rr, along = me.mode === 'walk' && rr < WALK && !me.load ? smooth(clamp((abs(inner) - 0.35) / 0.4, 0, 1)) : 0, s = along && inner < 0 ? -1 : 1
      let e = (this.greet ? 0 : this.rest > 5 ? 0.4 : (me.load ? 1.15 : 1.02 + 0.33 * along) * min(1, this.reach / 3.4)) * (innerHeight > innerWidth ? me.load ? 0.6 : 0.4 : 1); const wide = q => { X.copy(view.at).addScaledVector(R, (e + (q === 0.55 ? 0.7 : q ? 0.42 : 0.15)) * s).addScaledVector(d, -q); return me.clear(X.x, X.y, X.z, me.floor) === true || q > 0 && hypot(X.x, X.z) < VOID }; while (e > 0.05 && !(wide(0) && wide(0.55) && wide(1.2) && wide(1.9))) e -= 0.1; this.side += (max(0, e) * s - this.side) * (1 - exp(-dt * 3)); view.at.addScaledVector(R, this.side); view.to.addScaledVector(R, this.side) } this.dodge(view.at); speed = 20; turn = 20; fov = 60 + 9 * climbed
    }
    if (me.mode !== 'lift') { this.settled = false; this.rode = undefined }
    if (this.s.phone && innerHeight > innerWidth) fov = min(92, fov * 1.24)
    view.fov = fov; view.roll = this.roll ?? 0
    if (this.glide) { const g = this.glide; g.t += dt / g.long; const k = smooth(min(1, g.t)), P = A.copy(view.at), Q = B.copy(view.to), m = sin(k * PI) * 0.75; view.seenAt.set(mix(g.from.x, P.x, k) * (1 - m), mix(g.from.y, P.y, k), mix(g.from.z, P.z, k) * (1 - m)); view.seenTo.set(mix(g.look.x, Q.x, k), mix(g.look.y, Q.y, k), mix(g.look.z, Q.z, k)); view.seenFov = fov; if (g.t >= 1) this.glide = null; view.go(0, 1e-6); return }
    if (this.s.people.mine) this.s.people.mine.bare = me.mode === 'lift' && this.far < 2.6 // one looks over one's own head there: no hat in the picture
    if (cut) view.cut(); else view.go(dt, speed, turn); if (me.mode === 'walk' || me.mode === 'float') this.dodge(view.seenAt); if (cut || (me.mode === 'lift' && this.settled)) { view.seenAt.copy(view.at); view.seenTo.copy(view.to) }
    const p = this.s.picture; p.focus.value = max(1.2, view.seenAt.distanceTo(r.at)); p.blur.value = me.mode === 'slide' ? 0.03 : me.mode === 'float' ? 0.012 : 0.045
  }
  // the few words one needs, where one needs them
  tell() {
    const { me, lift } = this, touch = this.by === 'touch', pad = this.by === 'pad', f = this.s.plan.floors; let t = ''
    if (me.mode === 'lift') t = lift.v || this.sent ? '' : touch ? 'up and down at the side, tap to get out' : pad ? '<b>stick</b> up and down, <b>A</b> get out' : '<b>W</b> up  <b>S</b> down  <b>space</b> get out'
    else if (me.mode === 'slide') t = me.since < 5 ? (touch ? 'tap to get out at the next floor' : pad ? '<b>stick</b> lean  <b>A</b> out at the next floor' : '<b>A</b> <b>D</b> lean  <b>space</b> out at the next floor') : ''
    else if (me.mode === 'walk' && this.t < (touch ? 7 : 14) && !this.moved) { t = touch ? 'left thumb walks, right thumb looks' : pad ? '<b>left stick</b> walk  <b>right stick</b> look  <b>Y</b> whole tower' : '<b>WASD</b> walk  <b>drag</b> look  <b>Z</b> whole tower'; if (me.speed > 1 && this.t > 5) this.moved = true }
    else if (me.mode === 'walk' && !this.greet && (this.s.throws.held ? (this.s.throws.threw ?? 0) < 3 : this.s.weight.aim && this.s.throws.many < 3 && !this.s.office?.near)) { const A_ = touch ? 'tap to' : pad ? '<b>B</b>' : '<b>E</b>'; t = `${A_} ${this.s.throws.held ? 'throw' : 'take'}` }
    else if (me.mode === 'float') { const { weight } = this.s, n = this.thrown ?? 0, b = weight.held, A_ = touch ? 'tap' : pad ? '<b>A</b>' : '<b>E</b>'; if (b) t = `${A_} throw`; else if (!weight.through && hypot(weight.me.c.x, weight.me.c.z) > 16) t = 'fly through the rings'; else if (weight.aim && !weight.aim.button && n < 3) t = `${A_} take`; else if (this.risen === undefined || this.t - this.risen < (touch ? 9 : 16)) { this.risen ??= this.t; t = touch ? 'left thumb flies, right thumb looks' : pad ? '<b>left stick</b> fly  <b>right stick</b> look  <b>triggers</b> up and down' : '<b>WASD</b> fly where you look  <b>shift</b> fast  <b>space</b> <b>Q</b> up and down' } }
    const { launch } = this.s, phase = this.s.together?.state?.phase; if (launch.close && !['filling', 'countdown', 'film'].includes(phase)) { const home = launch.state === 'space' ? 'land' : 'ship it'; t = touch ? `tap: ${home}` : pad ? `<b>A</b> ${home}` : `<b>${me.mode === 'float' ? 'E' : 'space'}</b> ${home}` }
    this.s.hint(t); const room = me.inRoom?.room; this.words('where', me.mode === 'slide' ? '' : room ? `Floor ${me.floor + 1} · ${room.name}` : f[me.floor] ? `Floor ${me.floor + 1} · ${f[me.floor].name}` : 'Roof Garden')
  }
  // the tower films itself, for a screen on the wall
  show_(on) { if (this.arrive) this.comes(false); (this.tv ??= new Tv(this.s))[on ? 'start' : 'stop']() }
  // ---- the whole tower: it opens like a book, every room looks at you
  whole() {
    const { me, view } = this; if (this.mode !== 'me' || (me.mode !== 'walk' && me.mode !== 'lift' && me.mode !== 'float')) return; if (this.arrive) this.comes(false); this.greet = null; this.s.weight.drop(); const p = me.inRoom?.room ? me.inRoom : me.room(min(me.floor, this.floors - 1), atan2(-me.pos.z, -me.pos.x)); this.front = p.A; this.home = p; this.pick = null; this.mode = 'flight'; const H = this.floors * FH, wide = innerWidth / innerHeight, half = tan(24.5 * PI / 180); const low = 1 - clamp((H - 14) / 40, 0, 1) /* a small tower is seen from nearer */; this.cam = { along: 0, y: H > 130 ? clamp(me.pos.y + 1.7, 46, H - 40) : H * 0.5 - 2 + 1.7 * low, far: clamp(max((min(H, 104) / 2 + 11 - low) / half, (wide < 1 ? 16 : 38 - 9 * low) / half / wide), 40 - 5 * low, 260), turn: 0, t: 0 }
    this.path = { out: true, t: 0, long: this.s.apart.k ? 3.7 : 2.6, space: this.s.apart.k > 0, at: view.seenAt.clone(), to: view.seenTo.clone(), fov: view.seenFov }; me.robot.group.visible = false; me.robot.lookAt(null); this.s.noise?.unfold(true); this.words('where', ''); this.s.hint(''); this.quiet = 0; this.rest = 0
  }
  // fly into a room; the tower closes around you
  enter(p) {
    if (!p || this.mode !== 'tower') return; const { me, view } = this; this.mode = 'flight'; this.target = p; const f = p.floor; me.at(f, p.A - 0.06, 7.3, atan2(-cos(p.A), -sin(p.A))); me.inRoom = p; me.on = p; this.yaw = atan2(cos(p.A), sin(p.A)) + 0.35; this.pitch = 0.24; this.far = 4.1; this.reach = 4.1
    this.path = { out: false, t: 0, long: 2.5, at: view.seenAt.clone(), to: view.seenTo.clone(), fov: view.seenFov }; this.s.noise?.unfold(false); this.words('tag', ''); this.mark.set(null); this.s.hint(''); this.lift.to ??= f
  }
  bend(o) { const { tower } = this, k = smooth(clamp(o, 0, 1)); this.open = o; tower.bent.value = o > 1e-4 ? 1 : 0; tower.curve.value = mix(1 / R0, 1 / 58, 1 - (1 - k) ** 1.6); tower.front.value = this.front; tower.aside.value = k; this.evening(k); if (o <= 0) this.s.people.hide(false); else this.s.people.hide(true) }
  // the further one is away, the later it gets: outside the blue hour, inside the lamps
  evening(k) { const { s, tower } = this, d = [mix(1, 0.2, k), mix(1, 0.26, k), mix(1, 0.52, k)]; tower.dusk.value.set(...d); s.city.dusk.value.set(...d); s.city.inside.value.set(0.2 * d[0], 0.2 * d[1], 0.32 * d[2]); (this.sunNow ??= s.light.sun.value.clone()); s.light.sun.value.copy(this.sunNow).multiplyScalar(mix(1, 0.1, k)); tower.lampsOf.value.set(0.95, 1, 1.2).multiplyScalar(mix(1, 1.35, k)); s.picture.glow.value = mix(0.42, 0.6, k) }
  // the lens: wide for the whole tower, longer near a room
  get lens() { return mix(40, 49, smooth(clamp((this.cam.far - 30) / 80, 0, 1))) }
  // the eye in front of the opened tower: it follows the curve of the wall when it is near, it stands low and turns a little
  eye(at, to) {
    const { cam } = this, near = 1 - smooth(clamp((cam.far - 26) / 70, 0, 1)), [x, y, z, t] = this.tower.bendNow(this.front + cam.along / R0, WALK, cam.y, this.front + cam.along / R0), f = this.front, a = f + cam.along * this.tower.curve.value * near + cam.turn; to.set(x, y + 1.6 * near, z); at.set(x + cos(a) * cam.far, y + 1.6 * near - cam.far * 0.055 * (1 - near), z + sin(a) * cam.far)
  }
  flight(dt) {
    const { view, path: p, cam } = this; p.t = min(1, p.t + dt / p.long); const t = p.t; this.lift.update(dt)
    if (p.out) {
      // in space the floors have to come together first
      if (p.space) { const { apart } = this.s; apart.k = apart.want = 1 - smooth(min(1, t * 2.9)); this.bend(clamp((t - 0.34) * 1.75, 0, 1)) } else this.bend(clamp(t * 1.35, 0, 1)); const k = smooth(t), mid = B.set(cos(this.front) * 6, mix(p.at.y, cam.y, 0.25), sin(this.front) * 6), end = C, D = this.D ??= new T.Vector3(); this.eye(end, D); const q = k * k * (1.4 - 0.4 * k); view.seenAt.set(...['x', 'y', 'z'].map(a => (1 - q) ** 2 * p.at[a] + 2 * q * (1 - q) * mid[a] + q * q * end[a])); view.seenTo.lerpVectors(p.to, D, smooth(min(1, t * 1.5))); view.seenFov = mix(p.fov, this.lens, k); if (t >= 1) { this.mode = 'tower'; this.tip = 3; this.s.hint(this.by === 'touch' ? 'tap a room to fly in' : this.by === 'pad' ? '<b>stick</b> choose a room  <b>A</b> fly in' : '<b>click</b> a room to fly in') }
    } else {
      const g = this.target, open = 1 - smooth(clamp((t - 0.12) / 0.8, 0, 1)); this.bend(open); this.place(0.016); A.copy(view.at); const end = B.copy(view.to), [x, y, z] = this.tower.bendNow(g.A, 9, g.y + 1.4, g.A), k = smooth(t), e = 1 - (1 - t) ** 2.6, mid = C.set(cos(g.A) * 3.4, g.y + 2.1, sin(g.A) * 3.4), q = e; view.seenAt.set(...['x', 'y', 'z'].map(a => (1 - q) ** 2 * p.at[a] + 2 * q * (1 - q) * mid[a] + q * q * A[a])); C.set(x, y, z).lerp(end, smooth(clamp((t - 0.55) / 0.45, 0, 1))); view.seenTo.lerpVectors(p.to, C, smooth(min(1, t * 2.2))); view.seenFov = mix(p.fov, view.fov, k)
      if (t >= 1) { this.mode = 'me'; this.bend(0); this.me.robot.group.visible = true; this.apart_(); view.seenAt.copy(A); view.seenTo.copy(end); this.quiet = 0 }
    }
    view.roll = 0; view.put(); const pic = this.s.picture; pic.focus.value = max(2, view.seenAt.distanceTo(view.seenTo)); pic.blur.value = 0
  }
  apart_() { const { s, me } = this; if (s.launch.state !== 'space') return; s.weight.move_(me.floor); s.apart.middle = me.floor; s.apart.want = 1; s.apart.pace = 0.4; s.weight.rise(0.1); this.s.noise?.unlock?.() }
  // the size of one room on the opened wall, as seen now: its corners on the screen
  frameOf(p) { const w = (p.room?.size ?? 1) * SEG / 2, l = []; for (const [a, y] of [[-w, 0], [w, 0], [w, CEIL], [-w, CEIL]]) { const [X, Y, Z] = this.tower.bendNow(p.A + a, WALK, p.y + y, p.A); A.set(X, Y, Z).project(this.s.camera); l.push([A.x, A.y, A.z]) } return l }
  stand(dt, input, taps) {
    const { cam, view, s } = this, H = this.floors * FH; this.lift.update(dt); if (this.tip > 0 && (this.tip -= dt) <= 0) s.hint(''); cam.t += dt; const swing = sin(cam.t * 0.17) * 0.15 * clamp(cam.far / 120, 0.12, 1); cam.turn += (swing - cam.turn) * (1 - exp(-dt * 2))
    const drag = input.pointers.filter(p => p.down); if (drag.length === 2 && this.pinch) { const d = hypot(drag[0].x - drag[1].x, drag[0].y - drag[1].y); cam.far *= clamp(this.pinch / d, 0.9, 1.1); this.pinch = d } else this.pinch = drag.length === 2 ? hypot(drag[0].x - drag[1].x, drag[0].y - drag[1].y) : 0
    if (drag.length === 1 && drag[0].far > 0.03) { cam.along += (input.look[0] / 1.7) * -0.5 * cam.far * 0.73 * innerWidth / innerHeight; cam.y += (input.look[1] / 1.1) * 0.5 * cam.far * 0.73 }
    if (input.wheel) cam.far *= 1 + input.wheel * 0.12; cam.far = clamp(cam.far, 16, max(150, H * 1.7)); cam.along = clamp(cam.along, -46, 46); cam.y = clamp(cam.y, 0, H)
    // keys and controller go from room to room
    const mv = input.move, now = performance.now(), l = hypot(...mv); if (l > 0.55 && now > (this.nextAt ?? 0)) { this.nextAt = now + (this.again ? 130 : 320); this.again = true; const p = this.pick ?? this.home; if (!this.pick) this.pick = this.home; else if (abs(mv[1]) > abs(mv[0])) { const f = clamp(p.floor + (mv[1] < 0 ? 1 : -1), 0, this.floors); this.pick = this.tower.byFloor[f].filter(q => q.room || q.title).sort((a, b) => abs(wrap(a.A - p.A)) - abs(wrap(b.A - p.A)))[0] } else { const d = mv[0] > 0 ? 1 : -1, o = this.tower.byFloor[p.floor].filter(q => q.room || q.title).map(q => [wrap(q.A - this.front), q]).sort((a, b) => a[0] - b[0]), i = o.findIndex(q => q[1] === p); this.pick = o[clamp(i + d, 0, o.length - 1)][1] } this.follow = true; s.noise?.tick(this.pick.floor) } else if (l < 0.3) { this.nextAt = 0; this.again = false }
    if (this.follow && this.pick) { const a = wrap(this.pick.A - this.front) * R0, tanY = tan(20 * PI / 180), hy = cam.far * tanY * 0.62, hx = hy * innerWidth / innerHeight, k = 1 - exp(-dt * 5); cam.along += (clamp(cam.along, a - hx, a + hx) - cam.along) * k; cam.y += (clamp(cam.y, this.pick.y - hy, this.pick.y + hy) - cam.y) * k }
    this.eye(view.at, view.to); view.fov = this.lens; view.go(dt, 9, 9); s.camera.updateMatrixWorld()
    const m = input.pointers.find(p => !p.down && !p.ended) ?? taps[0]; if (m && (input.by !== 'keys' && input.by !== 'pad')) { this.follow = false; let hit = null, best = 1.25; for (const p of this.tower.places) { if (!(p.room || p.title) || abs(p.y - cam.y) > cam.far) continue; const q = this.frameOf(p), xs = q.map(v => v[0]), ys = q.map(v => v[1]); const x0 = min(...xs), x1 = max(...xs), y0 = min(...ys), y1 = max(...ys), off = max(abs(m.x - (x0 + x1) / 2) / (x1 - x0), abs(m.y - (y0 + y1) / 2) / (y1 - y0)) * 2; if (q[0][2] < 1 && off < best) { best = off; hit = p } } if (hit !== this.pick) { this.pick = hit; if (hit) s.noise?.tick(hit.floor) } }
    const p = this.pick; if (p) { const q = this.frameOf(p), x = (q[0][0] + q[1][0]) / 2, y = Math.max(...q.map(v => v[1])); const e = $('tag'); this.words('tag', p.room ? `Floor ${p.floor + 1} · ${p.room.name}` : p.title); e.style.left = `${clamp((x + 1) / 2 * 100, 8, 92)}%`; e.style.top = `${clamp((1 - y) / 2 * 100, 6, 94)}%` } else this.words('tag', '')
    s.marker?.set(p)
    if ((taps.length && p) || input.press || (input.wheel < 0 && cam.far < 19)) { this.enter(p ?? this.home) } else if (input.hits.has('KeyZ') || input.hits.has('Tab') || input.pad?.fresh(3) || input.pad?.fresh(1)) this.enter(this.home)
    s.picture.focus.value = cam.far; s.picture.blur.value = 0
  }
}
export { EDGE, MID, VOID, phone }
