// SPDX-License-Identifier: Apache-2.0
// For the screen on the office's wall (?tv): the tower films itself. Quiet shots of people at work, rides along the open middle,
// the fuel that rises, now and then the whole tower from outside; and whoever just finished something is on the screen first.
import * as T from 'three/webgpu'
import { FH, VOID, bridgeAngle } from './plan.js'
import { pipeAngle } from './where.js'
const { sin, cos, atan2, hypot, abs, min, max, round, random, PI, floor } = Math, TAU = PI * 2, wrap = a => a - TAU * round(a / TAU), smooth = t => { t = max(0, min(1, t)); return t * t * (3 - 2 * t) }, mix = (a, b, k) => a + (b - a) * k, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), on = (al, r, y) => V(-cos(al) * r, y, -sin(al) * r)
// from where one looks at somebody: turned away from their face, how far, how high. At a desk past the glass screen
const DESK = [[0.84, 2.45, 1.52], [-0.84, 2.45, 1.52], [1.08, 2.35, 1.5], [-1.08, 2.35, 1.5], [1.4, 2.4, 1.6], [-1.4, 2.4, 1.6], [0.4, 2.9, 2.15], [-0.4, 2.9, 2.15]], STANDS = [[0.45, 2.7, 1.5], [-0.45, 2.7, 1.5], [0.2, 3.1, 1.7], [-0.2, 3.1, 1.7], [0.9, 2.7, 1.6], [-0.9, 2.7, 1.6]]
export class Tv {
  constructor(s) { Object.assign(this, { s, on: false, shot: null, t: 0, n: 0, seen: [] }) }
  start() {
    const { s } = this, { me } = s.game; if (this.on) return; s.office?.leave(); this.on = true; s.game.greet = null; me.mode = 'tv'; me.robot.group.visible = false; s.link?.walk(false); s.hint(''); this.says = s.hint; s.hint = () => {}; document.body.classList.add('tv')
    // the screen stays awake
    this.awake ??= () => { if (this.on && !document.hidden) navigator.wakeLock?.request('screen').then(l => { if (this.on) this.lock = l; else l.release() }).catch(() => {}) }; this.awake(); document.addEventListener('visibilitychange', this.awake); this.next()
  }
  stop() { const { s } = this, { me } = s.game; if (!this.on) return; this.on = false; this.shot = null; document.removeEventListener('visibilitychange', this.awake); this.lock?.release().catch(() => {}); this.lock = null; s.hint = this.says; const f = min(me.floor, s.tower.floors); me.at(f, bridgeAngle(f) + 0.5, 5.6); me.robot.group.visible = true; s.game.place(0, true); s.link?.walk(true); document.body.classList.remove('tv') }
  get people() { const { staff } = this.s.people; return staff ? [...staff.by.values()].filter(p => !p.trip && (!p.remote || p.remote.do === 'stand' || p.remote.do === 'sit') && p.floor < this.s.tower.floors) : [] }
  // ---- which picture comes next
  next(p = null) {
    const { s } = this; this.t = 0; this.n++; if (p) { this.shot = this.at(p, 7.5) ?? this.hall(p.floor); return this.cut() }
    if (this.n % 7 === 0 && s.launch.state === 'ground') { this.shot = { whole: true, long: 15 }; const { me } = s.game; me.mode = 'walk'; s.game.whole(); return }
    const l = this.people.filter(p => p.queue || p.state === 'working' || p.state === 'around').map(p => [(p.queue ? 1.2 : p.state === 'working' ? 1 : 0.6) * (this.seen.includes(p.soul.id) ? 0.15 : 1) * random(), p]).sort((a, b) => b[0] - a[0]).map(q => q[1])
    if (this.n % 3 === 2 || !l.length) { const f = l[0]?.floor ?? floor(random() * s.tower.floors); this.shot = this.n % 6 === 2 && s.tank.shown ? this.fuel() : random() < 0.5 ? this.crane(f) : this.hall(f) } else { this.shot = null; for (const q of l.slice(0, 5)) if (this.shot = this.at(q)) break; this.shot ??= this.crane(l[0].floor) } this.cut()
  }
  cut() { const { s, shot } = this, { view, game } = s; this.move(0); view.cut(); game.roll = 0; view.roll = 0; void shot }
  // somebody at the desk or in a break: from the front, a little from the side, and slowly past. Only where one really sees them
  at(p, long = 9.5) {
    const { s } = this, { me } = s.game, turn = p.robot?.group.rotation.y ?? p.turn ?? 0, head = V(p.at.x, p.at.y + (p.sits ? 1.0 : 1.15), p.at.z), side = random() < 0.5 ? -1 : 1; for (const [a, r, y] of p.sits ? DESK : STANDS) {
      const w = turn + a * side, e = V(p.at.x + sin(w) * r, p.at.y + y, p.at.z + cos(w) * r), rr = hypot(e.x, e.z); me.inRoom = p.place?.room ? p.place : null; if (rr > 15 || !this.open(e, head, p.floor)) continue; const go = side * Math.sign(a) * 0.42, e2 = V(p.at.x + sin(w - go * 0.8) * (r - 0.35), e.y - 0.16, p.at.z + cos(w - go * 0.8) * (r - 0.35)); if (!this.open(e2, head, p.floor)) continue
      this.seen.push(p.soul.id); if (this.seen.length > 8) this.seen.shift(); return { long, floor: p.floor, p, fov: 38, eye: k => V().lerpVectors(e, e2, k), to: () => V(p.at.x, p.at.y + (p.sits ? 0.85 : 0.95), p.at.z) }
    } return null
  }
  // nothing hard between the eye and a head
  open(a, b, f) { for (let i = 0; i < 7; i++) { const k = i / 9; if (!this.s.game.me.clear(mix(a.x, b.x, k), mix(a.y, b.y, k), mix(a.z, b.z, k), f)) return false } return true }
  // along the walk around the middle, over to the other side
  hall(f) { const a = bridgeAngle(f) + 1.1 + random() * 3.6, d = random() < 0.5 ? -1 : 1; return { long: 11, floor: f, fov: 56, eye: k => on(a + d * 0.5 * k, 5.75, f * FH + mix(1.75, 2.25, k)), to: k => on(a + PI + d * (0.55 * k - 0.4), 8, f * FH + 1.15) } }
  // up along the open middle, past two floors
  crane(f) {
    // not through the pipe of the tank, and not through a funnel of it: of a few places the one that stays farthest away
    const F = this.s.tower.floors, up = f > F / 2 ? -1 : 1, y0 = f * FH + (up > 0 ? -1.4 : 2.9), far = q => { let least = 9; for (let i = 0; i <= 8; i++) { const k = i / 8, y = max(1.2, y0 + up * 4.4 * smooth(k)); least = min(least, abs(wrap(q + 0.55 * k - pipeAngle(y / FH))), 0.35 + abs(wrap(q + 0.55 * k - bridgeAngle(round(y / FH))))) } return least }
    let a = 0, best = -1; for (let i = 0; i < 9; i++) { const q = random() * TAU, d = far(q); if (d > best) { best = d; a = q } }
    return { long: 13, floor: f, fov: 58, eye: k => on(a + 0.55 * k, VOID - 1.15, max(1.2, y0 + up * 4.4 * smooth(k))), to: k => on(a + PI + 0.55 * k + 0.35, 9.5, max(1, y0 + up * 4.4 * smooth(k) - 0.75)) } }
  // where the fuel ends now
  fuel() { const { front } = this.s.tank, y = front?.y ?? 4, s = y / FH, a = pipeAngle(s); return { long: 10, floor: min(this.s.tower.floors - 1, max(0, floor(s))), fov: 46, eye: k => on(a + mix(0.9, 0.35, k), 4.3, max(1.2, y + mix(-1.3, 0.85, smooth(k)))), to: () => on(a, 1.6, y - 0.1) } }
  // ---- once in every frame. Somebody finished something: they are the next picture, and their show waits a moment for it
  wants(p) { if (!this.on || !p || p.you || p.trip || this.shot?.whole || this.s.launch.film) return false; if (this.shot?.p === p && this.t > 0.7) return false; if (this.shot?.p === p) return true; if (this.t < 3.5) return (this.s.director?.list.length ?? 9) < 4; this.next(p); return this.shot?.p === p }
  update(dt) {
    const { s, shot } = this, { game } = s; if (this.high) { this.high = false; return this.back() } if (!shot) return this.next(); this.t += dt
    if (shot.whole) { if (game.mode === 'tower' && this.t > shot.long) { const p = this.people.find(p => p.place?.room); game.enter(p?.place ?? game.home) } return }
    if (this.t >= shot.long) return this.next(); this.move(this.t / shot.long); s.view.go(dt, 0, 0)
  }
  // up in space: the tower from outside under its planet, then a room where everybody floats, and so on
  above(dt) {
    const { game, tower } = this.s; if (!this.high) { this.high = true; this.t = 0; this.shot = null } this.t += dt
    if (game.mode === 'me') { game.yaw += dt * 0.075; if (this.t > 16) { this.t = 0; game.whole() } } else if (game.mode === 'tower' && this.t > 24) { this.t = 0; game.go(floor(random() * tower.floors)) }
  }
  // back in a room after the whole tower
  back() { const { me } = this.s.game; me.mode = 'tv'; me.robot.group.visible = false; this.next() }
  move(k) { const { s, shot } = this, { view, game } = s, { me } = game; view.at.copy(shot.eye(k)); view.to.copy(shot.to(k)); view.fov = shot.fov; me.floor = shot.floor; me.pos.set(view.to.x, shot.floor * FH, view.to.z); me.robot.at.copy(me.pos); me.robot.group.visible = false; game.yaw = atan2(view.at.x - view.to.x, view.at.z - view.to.z); s.picture.focus.value = view.at.distanceTo(view.to); s.picture.blur.value = shot.p ? 0.085 : 0.03; me.inRoom = hypot(me.pos.x, me.pos.z) > 6.4 ? me.room(shot.floor, atan2(-me.pos.z, -me.pos.x)) : null }
}
export { round }
