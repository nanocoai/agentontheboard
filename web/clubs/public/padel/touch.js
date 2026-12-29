// SPDX-License-Identifier: Apache-2.0
// Hands on the world while nobody plays: what the mouse is over, what a finger or a click takes, and what the arrow keys or a stick
// go to, one thing after the other, from the left to the right. The world says only what was taken (place.tell('use')); what comes
// then is for the panels.
//   touch.add({ kind, id, at: () => V or null, size: metres, act: what the thing itself does, quiet: the panels need not know })
import * as T from 'three/webgpu'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { abs, hypot, max, tan, PI } = Math, p = V(), q = V()
export class Touch {
  constructor(s) { Object.assign(this, { s, things: [], over: null, on: null, seen: 0, stick: 0 }); this.ray = new T.Raycaster(); this.floor = new T.Plane(V(0, 1, 0), 0) }
  add(...l) { this.things.push(...l); return this }
  // where a thing is in the window (-1 to 1), and how large; null: not to be seen
  spot(o) { const { camera } = this.s.view, a = o.at(); if (!a) return null; const far = q.copy(a).sub(camera.position).length(); p.copy(a).project(camera); if (p.z > 1 || p.z < -1) return null; const r = o.size / (far * tan(camera.fov * PI / 360)); if (abs(p.x) > 1 + r / camera.aspect || abs(p.y) > 1 + r) return null; return { x: p.x, y: p.y, r, far } }
  all() { return this.things.flatMap(o => o.all ? o.all() : o).filter(o => !o.off?.()) }
  // the nearest thing under this point of the window. Fingers are thick
  pick(x, y, thick = 0) { const { aspect } = this.s.view.camera; let best = null; for (const o of this.all()) { const a = this.spot(o); if (!a) continue; const d = hypot((x - a.x) * aspect / (o.wide ?? 1), y - a.y); if (d < a.r + thick && (!best || a.far + (o.behind ?? 0) < best.far)) best = { o, far: a.far + (o.behind ?? 0) } } return best?.o ?? this.court(x, y) }
  // the floor between the walls is the court
  court(x, y) { this.ray.setFromCamera({ x, y }, this.s.view.camera); const h = this.ray.ray.intersectPlane(this.floor, p); return h && abs(h.x) < 5 && abs(h.z) < 10 && this.s.place.where === 'home' ? { ...(this.s.others.what?.m ? { kind: 'match', id: this.s.others.what.id } : { kind: 'court', id: null }), at: () => V(h.x, 0, h.z), size: 1 } : null }
  use(o) { if (!o) return; o.act?.(); this.s.song.pop({ loud: 0.1, hz: 560 }); if (!o.quiet) this.s.place.tell('use', { kind: o.kind, id: o.id ?? null }) }
  // once a frame, only when the world listens
  update(real, input) {
    const { s } = this, { canvas } = s.hands; let over = null; this.seen = max(0, this.seen - real)
    for (const o of input.pointers) { if (o.touch) { if (o.down && !o.walks || o.fresh) this.held = { x: o.x, y: o.y, at: s.time0, far: o.far, id: o.id }; continue } over = this.pick(o.x, o.y); if (o.fresh && !o.button) { this.on = null; this.use(over) } }
    // a finger takes a thing when it goes up where it came down
    const h = this.held; if (h && !input.pointers.some(o => o.id === h.id && o.down)) { this.held = null; if (h.far < 0.12 && s.time0 - h.at < 0.6) { this.on = null; this.use(this.pick(h.x, h.y, 0.045)) } }
    // keys and stick
    const { hits, pad } = input, side = hits.has('ArrowRight') || hits.has('KeyD') || pad?.fresh(15) ? 1 : hits.has('ArrowLeft') || hits.has('KeyA') || pad?.fresh(14) ? -1 : 0, tilt = pad ? pad.axes[0] : 0, push = abs(tilt) > 0.6 && !this.stick ? Math.sign(tilt) : 0; this.stick = abs(tilt) > 0.4 ? 1 : 0; if (side || push) this.go(side || push)
    if (this.on && (hits.has('Enter') || hits.has('Space') || hits.has('KeyE') || pad?.fresh(0))) this.use(this.on); else if (!this.on && (hits.has('KeyE') || pad?.fresh(0))) this.go(1)
    if (this.on && (this.seen <= 0 || !this.spot(this.on))) this.on = null
    const now = over ?? this.on; if (now !== this.over || now?.id !== this.over?.id) { this.over = now; canvas.style.cursor = over ? 'pointer' : '' } this.ring(real)
  }
  // the next one on the screen
  go(way) { const l = this.all().map(o => ({ o, a: this.spot(o) })).filter(e => e.a && abs(e.a.x) < 0.97 && abs(e.a.y) < 0.97).sort((a, b) => a.a.x - b.a.x); if (!l.length) return; const i = this.on ? l.findIndex(e => e.o.kind === this.on.kind && e.o.id === this.on.id) : -1; this.on = l[i < 0 ? l.findIndex(e => e.o.first) >= 0 ? l.findIndex(e => e.o.first) : way > 0 ? 0 : l.length - 1 : (i + way + l.length) % l.length].o; this.seen = 14; this.s.song.tick(0.8) }
  // a ring of light on the floor under what is meant
  ring(real) { const { court } = this.s, o = this.over, a = o?.ground?.() ?? null, r = court.mark; if (!r) return; r.value.w += ((a ? 1 : 0) - r.value.w) * (1 - Math.exp(-real * 12)); if (a) r.value.set(a.x, a.y ?? 0, a.z, r.value.w) }
  quiet() { this.over = this.on = this.held = null; this.s.hands.canvas.style.cursor = '' }
}
