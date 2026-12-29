// SPDX-License-Identifier: Apache-2.0
// Hands on the world while nobody plays: what the mouse is over, what a finger or a click takes, and what the arrow keys or a stick go
// to, one after the other from the left to the right. Here it is only found; what comes of it is for the panels (place 'use').
import * as T from 'three/webgpu'
import { R, W } from '../play/soccer.js'
import { hueOf, shineOf } from './dress.js'
import { find, ray } from './look.js'
const { PI, abs, exp, hypot, max, sign, sqrt, tan } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), A = V(), D = V(), SEEN = { x: 0, y: 0, on: true, far: 0 }
export class Taps {
  constructor(stage) { Object.assign(this, { stage, more: [], over: null, on: null, left: 0, stick: 0, glow: 0, dye: V(), dir: V(), x: 0, y: 0, moved: false }) }
  // what can be meant: people first, then whatever a part of the world has put here: { kind, id, at(): V | null, size, says, act }. quiet: the panels hear nothing of it (there is nothing to read about a guest)
  *all() { const { home } = this.stage; for (const f of home.friends.values()) if (f.body.frame.visible) yield f.mark ??= { kind: 'person', id: f.id, me: f.me, quiet: f.id === 'guest', size: 0.85, at: () => f.body.frame.visible ? f.body.c : null, over: () => f.body.over, body: f.body, get person() { return f.person }, get says() { return f.me ? 'You' : f.person?.first || f.person?.name }, act: () => f.meet() }; for (const o of this.more) if (o.at()) yield o }
  // the nearest one under this point of the picture. Fingers are thick
  pick(x, y, thick = 0) {
    const { camera } = this.stage; let best = null, least = 1e9; for (const o of this.all()) { const v = find(camera, o.at(), SEEN); if (v.far < 0.4) continue; const r = o.size / (max(0.5, v.far) * tan(camera.fov * PI / 360)), d = hypot((v.x - x) * camera.aspect * (o.tall ?? 1.25), v.y - y); if (d < r + thick && v.far < least) { least = v.far; best = o } } return best ?? this.ground(x, y)
  }
  // no thing there: the grass is the court, the seats are the club's minutes
  ground(x, y) {
    const { camera } = this.stage, p = camera.position, d = ray(camera, x, y, D), a = d.x * d.x + d.y * d.y, hit = r => { const b = p.x * d.x + p.y * d.y, c = p.x * p.x + p.y * p.y - r * r, q = b * b - a * c; return q < 0 || a < 1e-6 ? 1e9 : (-b + sqrt(q)) / a }, t = hit(R), w = p.z + d.z * t; if (t > 1e8) return null
    if (abs(w) < W) return { kind: 'court', id: null, far: t, at: () => A.copy(p).addScaledVector(d, t) }; const s = hit(R - 3), z = p.z + d.z * s; return abs(z) < 19.5 && abs(z) > 11 ? { kind: 'heart', id: null, far: s, at: () => A.copy(p).addScaledVector(d, s) } : null
  }
  use(o) { if (!o) return; o.act?.(); this.stage.sound.tap?.(0.6); if (!o.quiet) this.stage.place.tell('use', { kind: o.kind, id: o.id ?? null }) }
  // once a frame, as long as the world has the hands
  update(dt, input) {
    const { stage } = this, { hands, camera } = stage; let over = null, mouse = null; this.moved = false; this.left = max(0, this.left - dt)
    for (const o of input.pointers) { if (o.touch) { if (o.down || o.fresh) { this.finger = { id: o.id, x: o.x, y: o.y, at: stage.time, far: o.far }; mouse = o } continue } mouse = o; over = this.pick(o.x, o.y); if (o.fresh && !o.button) { this.on = null; this.use(over) } }
    const f = this.finger; if (f && !input.pointers.some(o => o.id === f.id && o.down)) { this.finger = null; if (f.far < 0.12 && stage.time - f.at < 0.6) { this.on = null; this.use(this.pick(f.x, f.y, 0.045)) } }
    if (mouse) { this.moved = mouse.x !== this.x || mouse.y !== this.y || !!mouse.fresh; this.x = mouse.x; this.y = mouse.y; ray(camera, this.x, this.y, this.dir); if (this.moved) this.on = null }
    const { hits, pad } = input, side = hits.has('ArrowRight') || hits.has('KeyD') || pad?.fresh(15) ? 1 : hits.has('ArrowLeft') || hits.has('KeyA') || pad?.fresh(14) ? -1 : 0, tilt = pad ? pad.axes[0] : 0, push = abs(tilt) > 0.6 && !this.stick ? sign(tilt) : 0; this.stick = abs(tilt) > 0.4 ? 1 : 0; if (side || push) this.go(side || push)
    const take = hits.has('Enter') || hits.has('Space') || hits.has('KeyE') || pad?.fresh(0); if (take) if (this.on) this.use(this.on); else this.go(1)
    if (this.on && (this.left <= 0 || !this.on.at())) this.on = null; this.over = this.on ?? over; const point = over && (over.kind !== 'court' || this.stage.place.where === 'home') ? 'pointer' : ''; if (hands.canvas.style.cursor !== point) hands.canvas.style.cursor = point; this.light(dt)
  }
  go(way) { const { camera } = this.stage, l = [...this.all()].map(o => ({ o, x: find(camera, o.at(), SEEN).on ? SEEN.x : 9 })).filter(e => e.x < 2).sort((a, b) => a.x - b.x); if (!l.length) return; const i = this.on ? l.findIndex(e => e.o === this.on) : -1, me = l.findIndex(e => e.o.me); this.on = l[i < 0 ? me >= 0 ? me : way > 0 ? 0 : l.length - 1 : (i + way + l.length) % l.length].o; this.left = 14; this.dir.copy(this.on.at()).sub(camera.position).normalize(); this.moved = true /* my robot looks there */; this.stage.sound.tick?.() }
  // a ring of light on the grass under whom one means (trace.js, pitch.js), and over them who or what it is, with an arrow when the keys or a stick have gone there
  light(dt) {
    const { over: o, on } = this, b = o?.body; if (b && b !== this.lit) { this.lit = b; this.glow *= 0.3; this.dye.copy(shineOf(o.person)) }
    this.glow += ((b ? 1 : 0) - this.glow) * (1 - exp(-dt * 12)); if (this.glow < 0.01) this.lit = null; this.stage.signs.point(o?.says ? o.over?.() ?? o.at() : null, o?.says && { text: o.says, hue: o.person ? hueOf(o.person) : '', size: o.over ? 0 : o.size, arrow: !!on })
  }
  // for the head of my own robot
  get pointer() { return { x: this.x, y: this.y, dir: this.dir, moved: this.moved } }
  quiet() { this.over = this.on = this.finger = null; this.moved = false; this.glow = 0; this.lit = null; this.stage.signs.point(null); if (this.stage.hands.canvas.style.cursor) this.stage.hands.canvas.style.cursor = '' }
}
