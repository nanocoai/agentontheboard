// SPDX-License-Identifier: Apache-2.0
// Furnishing: take a thing, drag it, turn it, put it away, and take it all back. Mouse, finger, keys and controller do the same.
//   hand.start() / hand.stop()      hand.add('duck-xl', { ghost })      hand.turn(1)      hand.away()      hand.undo()
// The office hears the whole room, at most once a second (link.act('arrange')). What only tries to be here (ghost: not bought yet) is never told.
import { around, change, formOf, inside, toWall } from './plan.js'
import { at_hand } from './things.js'
const { exp, floor, hypot, max, min, PI, round } = Math, TAU = PI * 2, wrap = a => a - floor(a / TAU + 0.5) * TAU, KEEP = 60
export class Hand {
  constructor(homes) { Object.assign(this, { homes, on: false, held: null, chosen: null, past: [], future: [], wait: 0, busy: false, cursor: null, few: 0 }) }
  get room() { return this.homes.room } get place() { return this.room.place }
  // ---- what the office would hear
  get form() { const { room, homes } = this; return { wall: room.wall, floor: room.floor, readme: homes.readme, things: room.things.map(formOf), ...(homes.from && { from: homes.from }) } }
  start() { this.on = true; this.choose(null) } stop() { if (this.held) this.put(); for (const p of [...this.room.many.all]) if (p.ghost) this.drop(p); this.on = false; this.choose(null); this.hover(null); this.cursor = null }
  // ---- back and forth
  remember() { const f = JSON.stringify({ ...this.form, readme: undefined }); if (this.past.at(-1) !== f) this.past.push(f); if (this.past.length > KEEP) this.past.shift(); this.future.length = 0; this.homes.ui?.soon() }
  // (a thing that I only try is the first to go)
  undo() { const tried = !this.held && this.on && this.room.many.all.find(p => p.ghost && !p.gone); if (tried) { this.drop(tried); return true } return this.step(this.past, this.future) } redo() { return this.step(this.future, this.past) }
  step(from, to) { if (this.held) { this.cancel(); return true } const now = JSON.stringify({ ...this.form, readme: undefined }); let f = from.pop(); if (f === now) f = from.pop(); if (!f) return false; to.push(now); this.become(JSON.parse(f)); this.sound('undo'); this.changed(); return true }
  // the room becomes this: what is there already walks to its new place
  become({ wall, floor, things }) { const { room } = this, { stay, fresh, gone } = change(room.things, things); for (const p of gone) this.drop(p, false); for (const [p, w] of stay) this.lay(p, w.slice(1)); for (const [id, ...q] of fresh) { const p = room.bring(id, q); if (p) { p.squash = 0.02; room.play.run(p, 0.45, k => { p.squash = max(0.02, 1 - (1 - k) ** 3 + 0.1 * Math.sin(k * PI)) }, { key: 'squash', done: () => { p.squash = 1 } }) } } if (wall !== undefined && (wall !== room.wall || floor !== room.floor)) room.dress(wall, floor); room.settle(); room.aside(); this.choose(null) }
  // furniture out of the room of somebody else: all of each thing inside of this one
  fit(things) { const { room, place } = this; return things.map(([id, x, z, t]) => { const thing = room.on(id) !== 'wall' && at_hand(id); return [id, ...(thing ? inside(x, z, place, around(thing, t)) : [x, z]), t] }) }
  lay(p, q) { p.q = [...q]; this.glide(p) }
  // a piece moves softly to its place. (Whoever takes it meanwhile decides where it goes: then this one is over)
  glide(p) { const { room } = this, { q } = p, on = () => p.q === q && !p.held, a = [...p.at], t = p.turn, to = [p.q[0] / 4, 0, p.q[1] / 4], d = wrap(p.q[2] * PI / 4 - t); room.play.run(p, 0.28, k => { if (!on()) return; const e = 1 - (1 - k) ** 3; p.at[0] = a[0] + (to[0] - a[0]) * e; p.at[2] = a[2] + (to[2] - a[2]) * e; p.turn = t + d * e }, { key: 'glide', done: () => { if (!on()) return; p.at[0] = to[0]; p.at[2] = to[2]; p.turn = p.q[2] * PI / 4; room.settle(); room.aside() } }) }
  // ---- it hangs on the hand
  hover(p) { if (this.over === p) return; if (this.over) this.over.hover = this.over === this.chosen ? 0.35 : 0; this.over = p; if (p) p.hover = 1; this.room.many.dirty = true }
  choose(p) { if (this.chosen && this.chosen !== p) this.chosen.hover = 0; this.chosen = p; if (p) p.hover = 0.35; if (this.room) this.room.many.dirty = true; this.homes.ui?.soon() }
  sound(name, k, p) { this.room.sounds.play(name, p ? p.at : null, k) }
  heavy(p) { const { lo, hi } = p.thing; return min(1, (hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]) / 7) }
  take(p, at = null, fresh = false) { if (this.held) this.put(); if (!fresh) this.remember(); const { room } = this; room.leave(p); this.held = { p, off: at && !fresh ? [p.at[0] - at[0], p.at[2] - at[2]] : [0, 0], was: fresh ? null : [...p.q], x: p.at[0], z: p.at[2], out: false }; p.held = true; room.held = true; room.play.wake(p); this.choose(p); p.hover = 0; this.sound('lift', 0, p); room.settle({ few: 2 }) }
  // the pointer is over this point of the floor (metres)
  move(x, z) {
    const { held: h, place } = this; if (!h) return; const { p } = h; h.x = x + h.off[0]; h.z = z + h.off[1]; const out = h.x < -0.7 || h.z < -0.7 || h.x > place.wide + 0.7 || h.z > place.deep + 0.7; if (out !== h.out) { h.out = out; this.homes.ui?.soon() } const q = p.on === 'wall' ? toWall(h.x * 4, h.z * 4, place, (p.thing.hi[0] - p.thing.lo[0]) / 2) : [...inside(h.x * 4, h.z * 4, place, around(p.thing, p.q[2])), p.q[2]]
    if (q.some((v, i) => v !== p.q[i])) { p.q = q; this.sound('snap'); this.few = min(this.few, 0.05) }
  }
  turn(d = 1) { const p = this.held?.p ?? this.chosen; if (!p) return false; if (p.on === 'wall') { if (this.held || !this.place.walls) { this.room.play.squash(p, 0.05); return true } if (!p.ghost) this.remember(); const { wide, deep } = this.place, w = this.room.half(p.id) * 4, [x, z, side] = p.q; this.lay(p, side ? [round(min(wide * 4 - w, max(w, z))), 0, 0] : [0, round(min(deep * 4 - w, max(w, x))), 2]); this.sound('turn'); if (!p.ghost) this.changed(); return true } /* (it goes to the other wall) */ if (!this.held) this.remember(); const t = (p.q[2] + d + 8) % 8; p.q = [...inside(p.q[0], p.q[1], this.place, around(p.thing, t)), t]; this.sound('turn'); if (!this.held) { this.glide(p); if (!p.ghost) this.changed() } return true }
  // one step on the grid (to the right, to the front), for keys
  nudge(x, z) {
    const p = this.chosen, { wide, deep } = this.place; if (!p || this.held) return false; if (!p.ghost) this.remember(); const [a, b, t] = p.q, w = this.room.half(p.id) * 4, on = (v, most) => round(min(most - w, max(w, v)))
    this.lay(p, p.on !== 'wall' ? [...inside(a + x, b + z, this.place, around(p.thing, t)), t] : t ? [0, on(b + (z || -x), deep * 4), t] : [on(a + x, wide * 4), 0, t]); this.sound('snap'); if (!p.ghost) this.changed(); return true
  }
  // it stays here
  put() {
    const h = this.held; if (!h) return; const { p } = h, { room } = this; this.held = null; p.held = false; room.held = false; room.play.rest(p); p.hover = 0.35; if (h.out) { this.drop(p); this.changed(); return } this.sound('put', this.heavy(p), p); p.at[0] = p.q[0] / 4; p.at[2] = p.q[1] / 4; p.turn = p.q[2] * PI / 4; room.settle(); room.play.squash(p, 0.1, 0.4); room.dust(p, 0.25 + this.heavy(p)); room.aside(); if (!p.ghost) this.changed()
  }
  cancel() { const h = this.held; if (!h) return; if (!h.was) { h.out = true; this.put(); return } h.p.q = h.was; h.out = false; this.past.pop(); this.put() }
  // out of the room: it is still mine, and goes back to the shelf
  drop(p, sound = true) { const { room } = this; if (this.held?.p === p) { this.held = null; p.held = false; room.held = false; room.play.rest(p) } if (this.chosen === p) this.choose(null); if (this.over === p) this.over = null; if (sound) this.sound('gone', 0, p); room.leave(p); p.gone = true; room.play.run(p, 0.2, k => { p.squash = max(0.02, 1 - k) }, { key: 'gone', done: () => { room.many.remove(p); room.settle(); room.play.settle(); this.homes.ui?.soon() } }) }
  away(p = this.held?.p ?? this.chosen) { if (!p) return false; if (!p.ghost && !this.held) this.remember(); this.drop(p); if (!p.ghost) this.changed(); return true }
  // a thing from the shelf. at: the point of the floor under the pointer; none: in the middle of what one looks at, where there is room
  add(id, { at = null, ghost = false, hang = false } = {}) {
    const { room, place } = this; if (!ghost) this.remember(); const on = room.on(id), spot = at ? [at[0] * 4, at[2] * 4] : this.gap(id), q = on === 'wall' ? toWall(spot[0], spot[1], place, room.half(id)) : [...inside(spot[0], spot[1], place, at_hand(id) && around(at_hand(id), 0)), 0], p = room.bring(id, q); if (!p) return null; p.ghost = ghost; if (hang) { this.take(p, at, true); this.held.loose = !at } else { room.play.jump(p, 0.35, 0.4); this.sound('put', this.heavy(p), p); room.settle(); room.aside(); this.choose(p) } if (!ghost && !hang) this.changed(); room.play.settle(); return p
  }
  // where there is room for it: rings around the middle
  gap(id) { const { room, place } = this, r = room.half(id) + 0.2, X = place.wide / 2, Z = place.deep / 2, all = room.many.all.filter(p => p.on !== 'wall' && p.on !== 'flat'); let best = [X, Z], most = -1e9; for (let i = 0; i < 90; i++) { const a = i * 2.39996, d = Math.sqrt(i / 90), x = X + Math.cos(a) * d * (X - r), z = Z + Math.sin(a) * d * (Z - r); if (x < r || z < r || x > place.wide - r || z > place.deep - r) continue; let free = 9; for (const p of all) free = min(free, hypot(p.at[0] - x, p.at[2] - z) - r - room.half(p.id)); if (free > 0.1) return [x * 4, z * 4]; if (free > most) { most = free; best = [x, z] } } return [best[0] * 4, best[1] * 4] }
  bought(p) { p.ghost = false; this.changed() }
  dress(wall, floor) { this.remember(); this.room.dress(wall ?? this.room.wall, floor ?? this.room.floor); this.room.settle(); this.sound('put', 0.3); this.changed() }
  // ---- the office hears it
  changed() { this.dirty = true; this.wait = max(this.wait, 0.35); this.room.play.settle(); this.homes.ui?.soon() }
  async save() { if (this.busy || !this.dirty || this.held) return; this.dirty = false; this.busy = true; this.wait = 1; const r = await this.homes.link.act('arrange', { home: this.form }).catch(e => ({ ok: false, error: { message: e.message } })); this.busy = false; this.homes.ui?.saved(r); if (!r.ok && !this.dirty) this.homes.back() }
  update(dt) {
    const { held: h, room } = this; this.wait -= dt; if (this.dirty && this.wait <= 0) this.save(); const tried = !h && this.on && room.many.all.find(p => p.ghost && !p.gone); room.plate.under(h?.p ?? tried ?? null, h ? h.out ? 'no' : 'yes' : 'new'); if (!h) return; const { p } = h, { me } = room, k = 1 - exp(-dt * 20), tx = h.out ? h.x : p.q[0] / 4, tz = h.out ? h.z : p.q[1] / 4; p.at[0] += (tx - p.at[0]) * k; p.at[2] += (tz - p.at[2]) * k; p.turn += wrap(p.q[2] * PI / 4 - p.turn) * k; const y = (p.on === 'wall' ? 0 : 0.16) + (p.small ? room.under(p) : 0); p.at[1] += (y - p.at[1]) * k; if (me?.mode === 'walk') me.face = Math.atan2(p.at[0] - me.pos.x, p.at[2] - me.pos.z); /* (the robot looks on) */ p.squash += ((h.out ? 0.75 : 1) - p.squash) * k
    if ((this.few -= dt) <= 0 && !room.light.busy) { this.few = 0.16; const key = p.q.join(); if (key !== this.told) { this.told = key; room.settle({ few: 2 }) } }
  }
}
