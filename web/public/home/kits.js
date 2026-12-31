// SPDX-License-Identifier: Apache-2.0
// What big furniture looks like while somebody puts it together (screens/kits.js counts the parts). Up to the cut it stands there, above that is a drawing of itself (paint.js: half
// and plan), and beside it the box with what is left. In my own room I put in by hand what came since I was last here: each part wants one blow of the hammer. In the rooms of others
// a thing simply is as far as it is.
//   kits.look()       after anything changed: every piece knows how far it is (p.kit), and every box stands beside its piece
//   kits.use(p)       the next part goes in, or one reads what is missing. kits.press: the button is held down, so all of them follow
//   kits.unpack(p)    bought a second ago: it becomes a drawing, and the box lands
import * as T from 'three/webgpu'
import { calm } from '../screens/dom.js'
import { built, myKits, note, putIn } from '../screens/kits.js'
import { burst } from '../screens/money.js'
import { SHOULDER } from '../office/grip.js'
import { around, corner } from './plan.js'
import { at_hand, thing } from './things.js'
const { abs, atan2, ceil, cos, hypot, max, min, PI, random, sin } = Math, BOX = 'kit-box', BITS = 8, HIT = 0.66 /* so long after its start the move `smack` lands */, NONE = 1e-3, soft = k => k * k * (3 - 2 * k), A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), D = new T.Vector3(), UP = new T.Vector3(0, 1, 0), Q = new T.Quaternion(), E = new T.Euler(), M = new T.Matrix4()
export class Kits {
  constructor(homes) { this.homes = homes; this.end() }
  end() { Object.assign(this, { work: null, more: null, goes: null, held: false, press: false, near: null, tool: null, arm: 0, idle: 0, rest: 0, hops: 2 }) }
  get room() { return this.homes.room } get s() { return this.homes.mine ? this.homes.screens : null }
  // does this room need the box? (mine may, one day: then it has what it takes from the start)
  get wanted() { const { homes } = this, { link } = homes; return !!Object.keys(homes.homeOf(homes.person)?.kits ?? {}).length || homes.mine && !!link?.feed?.shop?.homes?.things?.some(t => t.parts) }
  // the paints of a thing that is half finished are made before the doors open
  ready() { const { many } = this.room; if (this.wanted && at_hand(BOX)) many.half(many.kind(BOX)) }
  look() {
    const { homes, room, s } = this; if (!room?.many) return; if (s) note(s); const all = new Map(s ? myKits(s).map(k => [k.id, k]) : Object.entries(homes.homeOf(homes.person)?.kits ?? {}).map(([id, k]) => [id, built(k)]))
    for (const p of room.many.all) { if (p.ghost || p.gone) continue; const k = all.get(p.id), { kit } = p; if (k && !kit) this.begin(p, k); else if (k) { const { has } = kit; Object.assign(kit, k); if (k.has !== has) this.grow(p) } else if (kit && !kit.over) this.done(p) } this.boxes()
  }
  // ---- how high it stands
  high(p) { const { lo, hi } = p.thing, { has, needs, part } = p.kit; return has >= needs ? hi[1] + 0.03 : has ? lo[1] + has * part : lo[1] - 0.03 }
  begin(p, k) { p.kit = { ...k, part: (p.thing.hi[1] - p.thing.lo[1]) / k.needs, cut: 0 }; p.kit.cut = this.high(p); p.power = 0; for (const w of p.parts_) { w.r = [0, 0, 0]; w.m = [0, 0, 0]; w.s = 1 } this.room.many.dirty = true }
  grow(p, then = null) { const { kit } = p, a = kit.cut, b = this.high(p); this.room.play.run(p, calm() ? 0.02 : 0.34, k => { const q = k - 1; kit.cut = a + (b - a) * (1 + 2.6 * q ** 3 + 1.6 * q ** 2) }, { key: 'cut', done: () => { kit.cut = b; this.rest = 0.5; then?.() } }) }
  // the last part is in: now it is a thing like all others
  done(p) {
    const { homes, room } = this, { play, many, me } = room; p.kit.over = true; p.kit.has = p.kit.needs; this.grow(p, () => { p.kit = null; many.dirty = true; play.power(p, room.dark && p.thing.head.lamps?.length ? 0 : 1, 0.5); play.settle() }); if (!homes.mine) return
    const [x, y] = homes.ui?.place(p) ?? []; room.sound('fork'); play.squash(p, 0.16, 0.7); room.dust(p, 0.8); if (homes.ui) burst(homes.ui.air, { x, y: y + 40 }, 26, 170); play.wave(p, 0.16); setTimeout(() => { if (room !== this.room) return; room.sound('star'); if (me?.mode === 'walk') me.do('cheer', 1.7, 'proud'); room.say(p, 'It stands. One screw is left over. That is normal.', 4.6) }, 420)
  }
  // ---- the boxes: one for each thing that is not finished
  boxes() {
    const { room } = this, { many, play } = room, first = new Map(); let moved = false; for (const p of many.all) if (p.kit && !p.kit.over && !p.gone && !first.has(p.id)) first.set(p.id, p)
    for (const b of many.beside) if (!b.over && first.get(b.of.id) !== b.of) { this.fold(b); moved = true }
    for (const p of first.values()) {
      let b = this.box(p); if (p.held) continue; const at = p.q.join(), to = b?.by === at ? null : corner(p, [...many.all, ...many.beside], room.place)
      if (!b) { b = many.add(BOX, [to[0], 0, to[1]], 0.18 + 0.3 * p.seed, p); if (!b) { thing(BOX).then(() => { if (this.room === room) this.look() }).catch(() => {}); continue } b.parts.screw.s = NONE; moved = true }
      else if (to) { const from = [...b.at]; play.run(b, 0.3, k => { b.at[0] = from[0] + (to[0] - from[0]) * soft(k); b.at[2] = from[2] + (to[1] - from[2]) * soft(k) }, { key: 'glide', done: () => { room.settle(); room.aside() } }); moved = true }
      b.by = at; this.fill(b)
    } if (moved) { room.settle(); room.aside() }
  }
  box(p) { return this.room.many.beside.find(b => !b.over && b.of.id === p.id) ?? null }
  left({ has, needs }) { return ceil((needs - has) / needs * BITS) }
  fill(b) { const n = this.left(b.of.kit); for (let i = 0; i < BITS; i++) { const w = b.parts['bit' + i]; if (w.flies) continue; w.s = i < n ? 1 : NONE; w.r = [0, 0, 0]; w.m = [0, 0, 0] } this.room.many.dirty = true }
  // nobody needs it any more. Beside a thing that stands lies the screw, for a while
  fold(b) {
    const { room } = this, { play, many } = room, { box, hammer, screw } = b.parts, stands = b.of.kit?.over; b.over = true; for (let i = 0; i < BITS; i++) b.parts['bit' + i].s = NONE; if (stands) screw.s = 1
    play.run(b, 0.32, k => { box.s = hammer.s = max(NONE, 1 - soft(k)) }, { key: 'fold', done: () => play.run(null, stands ? 9 : 0.01, k => { if (k > 0.96) { screw.s = max(NONE, (1 - k) / 0.04); many.dirty = true } }, { key: b, done: () => { many.remove(b) } }) })
  }
  // bought: what one tried a moment ago is a drawing now, and there is the box
  unpack(p) {
    const { room } = this, { play, me } = room, { kit } = p, a = p.thing.hi[1], b = kit.cut, box = this.box(p), quiet = calm(); play.run(p, quiet ? 0.02 : 0.8, k => { kit.cut = a + (b - a) * soft(k) }, { key: 'cut', done: () => { kit.cut = b } }); room.sound('paper')
    if (box && !quiet) play.run(box, 0.62, k => { box.at[1] = k < 1 ? 3.4 * (1 - k * k) : 0 }, { key: 'jump', done: () => { play.sound('put', box, 0.8); play.squash(box, 0.2, 0.6); room.dust(box, 0.9); if (me?.mode === 'walk') me.robot.hop(0.6) } })
    setTimeout(() => { if (this.room !== room || !p.kit) return; room.say(p, 'Some assembly required.', 3, 'yes'); if (me?.mode === 'walk') { me.face = room.view.is.a; me.feel('surprised', 1.6) } }, quiet ? 0 : 700); setTimeout(() => { if (this.room === room && me && p.kit) room.say(me, `${kit.needs} parts. How hard can it be?`, 2.6) }, 2300)
  }
  // ---- the work
  use(p) {
    const { room } = this, { me } = room, { kit } = p; if (!kit.waits || !this.s || !me) return this.tell(p); if (kit.over || this.goes?.p === p) return; if (this.work) { this.more = p; return }
    const gap = this.gap(p); if (gap > 0 && gap < 0.8) { if (me.use) me.off(); if (me.mode === 'walk') return this.hit(p) } const [x, z] = this.beside(p); this.goes = { p, t: 0 }; me.go(x, z, { run: hypot(x - me.pos.x, z - me.pos.z) > 3, then: () => this.hit(p) })
  }
  tell(p) {
    const { has, needs, next } = p.kit, { room, s } = this, first = s && !next && myKits(s).find(k => k.next); room.play.squash(p, 0.04); room.sound('click')
    room.say(p, `${has} of ${needs} parts. ${!s ? 'Please do not lean on it.' : first ? `“${room.shop.get(first.id)?.name ?? first.id}” comes first.` : `Finish something to get the ${has ? 'next' : 'first'} one.`}`, 3.4)
  }
  to(p) { const { pos } = this.room.me; return atan2(p.at[0] - pos.x, p.at[2] - pos.z) }
  // how far I am from its edge
  gap(p) { const { pos: { x, z } } = this.room.me, [l, r, b, f] = around(p.thing, p.q[2]), [X, , Z] = p.at; return hypot(max(0, X - l - x, x - X - r), max(0, Z - b - z, z - Z - f)) }
  // the piece that I go to or stand at, first one for which a part is here
  beside_me() { let best = null, far = 1.6; if (this.goes) return this.goes.p; if (this.room.me) for (const p of this.room.many.all) { if (!p.kit || p.kit.over || p.gone) continue; const d = this.gap(p) + (p.kit.waits ? 0 : 1); if (d < far) { far = d; best = p } } return best }
  // where one stands to work on it: close to its edge, not behind it, and not far to walk
  beside(p) {
    const { me: { pos }, ways, place } = this.room, [l, r, b, f] = around(p.thing, p.q[2]), [X, , Z] = p.at; let best = [pos.x, pos.z], least = 1e9
    for (let i = 0; i < 24; i++) {
      const s = sin(i * PI / 12), c = cos(i * PI / 12), edge = min(s ? (s > 0 ? r : l) / abs(s) : 99, c ? (c > 0 ? f : b) / abs(c) : 99)
      for (let d = edge + 0.3; d < edge + 1.5; d += 0.1) { const x = X + s * d, z = Z + c * d; if (min(x, z, place.wide - x, place.deep - z) < 0.3) break; if (!ways.free(x, z)) continue; const cost = (d - edge) * 3 + hypot(x - pos.x, z - pos.z) * 0.4 + (c < -0.3 ? 0.6 : 0); if (cost < least) { least = cost; best = [x, z] } break }
    } return best
  }
  // where the next part goes in
  spot(p) { const { me } = this.room, [l, r, b, f] = around(p.thing, p.q[2]), x = min(r, max(-l, me.pos.x - p.at[0])), z = min(f, max(-b, me.pos.z - p.at[2])); return [p.at[0] + x * 0.8, p.at[1] + max(p.thing.lo[1], p.kit.cut) + 0.06, p.at[2] + z * 0.8] }
  hit(p) {
    const { room } = this, { me, play } = room; this.goes = null; if (this.work || p.gone || !p.kit?.waits || p.kit.over) return; const speed = this.held ? 2.4 : 1.7, at = HIT / speed; me.halt(); me.face = this.to(p) - SHOULDER; me.busy = at + 0.5; me.robot.play('smack', { again: true, loop: false, then: 'idle', fade: 0.06, speed }); me.feel('focus', 1.2); this.work = { p, t: 0, at }
    // its part jumps out of the box and is there when the hammer comes down
    const b = this.box(p), w = b?.parts[`bit${this.left(p.kit) - 1}`]; if (!w) return; if (this.tool !== b) { this.lay(); this.tool = b; play.wake(b.parts.hammer) } if (calm()) return
    const to = this.own(b, this.spot(p)).map((v, i) => v - w.at[i]); w.flies = true; play.run(w, at, k => { if (!w.flies) return; const e = soft(k); w.m = to.map((v, i) => v * e + (i === 1 ? 2.4 * k * (1 - k) : 0)); w.r = [k * 6, k * 4, 0] }, { key: 'fly' })
  }
  land(p) {
    const { homes, room, s } = this, { play, me } = room, at = this.spot(p), [x, y] = homes.ui?.project(at) ?? []; putIn(s, p.id); const { has, needs } = p.kit, b = this.box(p); for (let i = 0; b && i < BITS; i++) b.parts['bit' + i].flies = false; play.sound('knock', { at: [at[0], at[1] - 1, at[2]] }, (has + 1) / needs); if (homes.ui) burst(homes.ui.air, { x, y }, 9, 58); play.squash(p, 0.05, 0.4); me.robot.hop(-0.7); this.look(); homes.ui?.soon()
  }
  // a place of the room as the box sees it
  own(b, [x, y, z]) { const c = cos(b.turn), s = sin(b.turn), a = x - b.at[0], d = z - b.at[2]; return [a * c - d * s, y - b.at[1], a * s + d * c] }
  update(dt, input) {
    const { room, homes, work: w } = this, { me, many } = room; if (this.rest > 0 && (this.rest -= dt) <= 0) room.relight()
    // (somebody stands in the way: near enough is good enough)
    const { goes: g } = this; if (g) { g.t += dt; if (me.mode !== 'way') this.goes = null; else if (g.t > 3 && this.gap(g.p) < 1.2) { me.halt(); this.hit(g.p) } }
    if (w) { w.t += dt; if (!w.hit && w.t >= w.at) { w.hit = true; if (w.p.kit && !w.p.gone) this.land(w.p) } if (w.t >= w.at + (this.held ? 0.06 : 0.2)) { this.work = null; const next = this.held || this.more ? w.p : null; this.more = null; if (me.mode !== 'walk') return; if (next?.kit?.waits) this.hit(next); else me.face = this.to(w.p) } }
    if (!many.beside.length) { this.near = null; return } this.held = !!this.press || !homes.hand.on && !!(input.codes?.has('KeyE') || input.codes?.has('Enter') || input.pad?.value(0) > 0.5); this.hold(dt)
    const near = homes.hand.on ? null : this.beside_me(); if (near !== this.near) { this.near = near; homes.ui?.soon() }
    // a box in which something waits cannot sit still
    if ((this.hops -= dt) < 0) { this.hops = 2.4 + random(); if (!calm() && !this.work) for (const b of many.beside) if (!b.over && b.of.kit?.waits) { room.play.jump(b, 0.1, 0.3); b.parts.bit0.s === 1 && room.play.sway(b.parts.bit0, 0.25, 0.7, 2) } }
  }
  // the hammer: out of the box into the hand, away from the body, and back when it is quiet
  lay() { const w = this.tool?.parts.hammer; if (w) { w.r = [0, 0, 0]; w.m = [0, 0, 0]; this.room.play.rest(w) } this.tool = null; this.arm = 0 }
  hold(dt) {
    const { tool: b, room } = this, { me } = room; if (!b || !me) return; this.idle = this.work ? 0 : this.idle + dt; this.arm = max(0, min(1, this.arm + (this.idle < 0.5 ? dt / 0.12 : -dt / 0.3))); const k = soft(this.arm), w = b.parts.hammer; if (!k) return this.lay()
    const hand = me.robot.point('hand', A), dir = B.copy(hand).sub(C.set(me.pos.x, me.robot.group.position.y + 0.62, me.pos.z)); dir.y += 0.42; dir.normalize(); const side = C.set(cos(me.turn), 0, -sin(me.turn)); side.addScaledVector(dir, -side.dot(dir)).normalize(); Q.setFromRotationMatrix(M.makeBasis(side, dir, D.crossVectors(side, dir))); Q.premultiply(new T.Quaternion().setFromAxisAngle(UP, -b.turn)); if (k < 1) Q.slerp(new T.Quaternion(), 1 - k); E.setFromQuaternion(Q, 'YXZ'); w.r = [E.x, E.y, E.z]
    const at = this.own(b, hand.toArray()); w.m = at.map((v, i) => (v - w.at[i]) * k + (i === 1 ? 1.2 * k * (1 - k) : 0))
  }
}
