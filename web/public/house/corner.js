// SPDX-License-Identifier: Apache-2.0
// The corner to dress up is the shop of the house: the round step with the mirror, at the front left of every floor. Whoever opens the
// list of the shop (screens/shop.js) goes there: one's own robot steps before the mirror, the eye comes near, and what one tries on it
// wears at once, turns once around and is happy. Dragging turns it by hand. When the list is closed one is back where one was.
import * as T from 'three/webgpu'
import { calm } from './game.js'
import { wrap } from './me.js'
import { Mirror } from './mirror.js'
import { MIRROR_AT, RISE } from './plan.js'
import { grip } from '../office/grip.js'
import { OUT } from './ways.js'
const { sin, cos, atan, hypot, exp, max, min, PI } = Math, TAU = PI * 2, smooth = t => t * t * (3 - 2 * t)
// where one stands: beside the rail with the clothes, so that one sees the face and the glass one's back. Somebody else stands there: at the front
const STAND = [[-7.72, 3.32], [-8.1, 4.75]]
const SHOT = { to: [-8.27, 0.9, 3.66], a: 1.14, b: 0.27, r: 9, lens: 20, wide: 0.95, clear: 1.65 }, FACE = SHOT.a - 0.2 // (a little to the mirror)
// on a phone the name and the coins stand over the top of the picture (points of the page), and the list comes from below: one's head and hat are what is in between
const OVER = 122, HEAD = 2.05, SHOWN = 1.75
// what one holds, and the card beside one, are at one's side: so far (metres) the eye goes along, else a small window would cut them off
const ASIDE = 0.5
const LISTS = new Set(['market', 'ware', 'card', 'design']), WORN = ['hat', 'back', 'aura', 'pet', 'outfit'], slot = i => i?.tab === 'pets' ? 'pet' : i?.slot
const STAY = 3.4 // so long (seconds) one still sees oneself after buying something to wear
const AT_GLASS = new T.Vector3(-9.5, 1.2, 3.9)
// What one does not wear is there too while its page is open: a card hangs in the air beside one, what has a handle is in one's hand
// (what belongs to a desk stands there as large as BESIDE, on nothing, and shows its sides)
const HELD = new Set(['smack', 'racket']), BESIDE = { tall: 0.98, wide: 1.05, up: 0.92 }, CARD = { right: 0.86, near: 0.3, up: 1.06, turn: SHOT.a - 0.42, size: 1.45 }, P = new T.Vector3(), Q = new T.Quaternion(), GRIP = new T.Quaternion(), S = new T.Vector3(), UP = new T.Vector3(0, 1, 0)
export class Corner {
  constructor(s) {
    const { office } = s; Object.assign(this, { s, on: false, here: false, left: false, floor: 0, t: 0, spin: 0, held: 0, stay: 0, twirl: null, aside: 0, keep: null, sign: '', signT: 0, look: new T.Vector3(), mirror: new Mirror(s) }); const at = f => ({ x: MIRROR_AT.x, y: f * RISE, z: MIRROR_AT.z })
    // a tap on the corner, or E on its step. (Before the mirror every tap is for one's robot: it does not walk away)
    ;(office.points ??= []).push(see => { const { game, eye } = s; if (this.on) see('me', 'me', game.me.pos, 0.8, '', { wide: 99, act: () => this.tickle() }); else if (this.sells && s.house.corner(eye.floor)) see('keeper', 'shop', at(eye.floor), 1.1, 'Try something on', { wide: 1.15 }) })
    office.add((see, me) => { if (!this.on && this.sells && s.house.corner(me.floor) && me.mode === 'walk') see('keeper', 'shop', at(me.floor), 1.7, 'Try something on', { up: 1.9, bias: 0.05 }) })
  }
  get sells() { return !!this.s.link.feed.shop?.catalog?.length }
  get stack() { return this.s.office.screens?.stack ?? [] }
  /** The thing that the open page is about: its own page, or what one has chosen in the list (screens/shop.js) */
  get about() { const p = this.on ? this.stack.at(-1) : null; return p?.name === 'ware' ? p.i : p?.name === 'market' ? p.i : null }
  /** Where one stands on floor f: the first place where nobody else is. */
  place(f) { const { all } = this.s.people; return STAND.find(([x, z]) => !all.some(p => p.remote && p.floor === f && hypot(p.at.x - x, p.at.z - z) < 0.8)) ?? STAND[1] }
  // ---- going there, and back
  enter() {
    const { s } = this, { game, eye, house, items } = s, { me } = game, f = house.dressing(game.mode === 'me' ? eye.floor : me.floor), [x, z] = this.place(f); this.was = { house: game.mode !== 'me', desk: me.mode === 'sit' && me.chair.how === 'type' }
    Object.assign(this, { on: true, here: false, floor: f, t: 0, spin: 0, held: 0, stay: 0, twirl: null, aside: 0, sign: this.signs() }); items.bring(); this.mirror.prepare(f).catch(e => console.warn('mirror:', e.message))
    if (game.mode !== 'me' || eye.floor !== f || eye.mode !== 'floor') game.go(f, { bring: false }); eye.go('shot', { floor: f, long: calm() ? 0.9 : 1.6, shot: { ...SHOT, floor: f, to: new T.Vector3(SHOT.to[0], f * RISE + SHOT.to[1], SHOT.to[2]) } }); this.frame()
    if (me.floor !== f && !me.rides) { me.at(f, ...OUT, PI / 2); s.noise?.puff?.() } if (calm()) { game.later = game.after = null; me.at(f, x, z, FACE); this.arrive() } else { game.travel({ floor: f, x, z, turn: FACE }, 1.9); game.after = () => this.arrive() }
  }
  frame(dt = 0) {
    // (who sits between the eye and the mirror is cut away only once I am there: I come from that side, too)
    const { eye } = this.s, { shot } = eye, high = innerHeight * eye.part.h, to = this.thing ? ASIDE : 0; shot.clear = this.here ? SHOT.clear : 0; this.aside = calm() ? to : this.aside + (to - this.aside) * (1 - exp(-dt * 4)); shot.to.x = SHOT.to[0] + cos(SHOT.a) * this.aside; shot.to.z = SHOT.to[2] - sin(SHOT.a) * this.aside; if (innerWidth > 640 || high > 600) { shot.lens = SHOT.lens; shot.wide = SHOT.wide; shot.to.y = this.floor * RISE + SHOT.to[1]; return }
    // (a model of one's own may be a duck of one metre, or a tree)
    const { model } = this.s.game.me.robot, head = model.own ? model.tall + 0.3 : HEAD, one = max(72, min(innerWidth / 2.5, (high - OVER) / (model.own ? max(1.2, head * 0.88) : SHOWN))) /* points for a metre */; shot.wide = 0; shot.lens = atan(high / 2 / SHOT.r / one) * 360 / PI; shot.to.y = this.floor * RISE + head - (high / 2 - OVER) / one / cos(SHOT.b)
  }
  arrive() { const { game } = this.s, r = game.me.robot; this.here = true; this.t = 0; game.come = 0; r.feel('happy', 3); if (!calm()) this.wave = 0.7 }
  /** The film begins, or the wall screen takes over (office.js): everything as it was. home: back to the desk one came from. */
  leave(home = false) {
    if (!this.on) return; const { s, was } = this, { game, eye, office } = s, { me } = game; this.on = this.here = false; this.left = true; me.robot.lookAt(null); if (eye.mode === 'shot') { eye.pan0(); if (was.house) game.whole(); else eye.go('floor', { floor: eye.floor }) } if (home && was.desk && ['walk', 'trip'].includes(me.mode)) office.go('desk')
  }
  // ---- every moment
  update(dt, input) {
    const { s } = this, { game, eye, launch } = s, theirs = this.stack.some(p => p.mate) /* it is about the desk of an agent of mine: the eye goes there (at-desk.js) */, open = !theirs && this.stack.some(p => LISTS.has(p.name)); if (!open) this.left = false
    if (!this.on && open && !this.left && !launch.film && !game.tv?.on && this.stack.some(p => p.name === 'ware' || p.name === 'design' || p.name === 'market' && p.sells)) this.enter()
    if (this.on) { if (theirs || eye.mode !== 'shot') this.leave(theirs); else if (!open && ((this.stay -= dt) <= 0 || hypot(...input.move) > 0.2 || input.press)) this.leave(this.stay <= 0); else { this.frame(dt); this.pose(dt, input) } }
    this.mine(); if (this.keep) this.bridge(dt); this.mirror.update(dt, this.on && eye.k > 0.55, eye.fine)
  }
  draw() { this.shades(); this.mirror.draw() }
  /** So near one would see the points of the shadow picture: here it is made for the corner alone, four times as fine */
  shades() { const { light, eye } = this.s, { near } = light, c = near.shadow.camera, close = this.on && eye.k > 0.75; light.open.value = this.on ? smooth(max(0, min(1, eye.k * 4 - 3))) : 0; const r = light.reach * 0.93 / (close ? 4 : 1); if (c.right !== r) { Object.assign(c, { left: -r, right: r, top: r, bottom: -r }); c.updateProjectionMatrix() } if (close) light.centreOn(near, STAND[0][0], this.floor * RISE + 1, STAND[0][1] + 0.3) }
  // The shop puts on what one could buy (screens/shop.js). What is mine already I see on me too, until I choose another thing or wear it for good
  mine() {
    const { office, game } = this.s, i = this.about, on = i && office.worn()[slot(i)] === i.id
    if (i?.id !== this.shown) { this.shown = i?.id; this.own = !!i && !on && WORN.includes(slot(i)) && !office.trying; if (this.own) office.try(i) } else if (this.own && on) { this.own = false; if (office.trying?.id === i.id) office.try(null); game.me.robot.feel('joy', 3); if (!calm()) game.me.robot.hop(0.5) }
  }
  /** What the open page is about, when one does not wear it (before the things are drawn: main.js) */
  goods(dt, camera) {
    const { s } = this, { items, house, game: { me } } = s, page = this.on && this.here ? this.stack.at(-1) : null, it = page?.name === 'ware' ? page.i : page?.name === 'market' ? page.beside : null, i = it && !WORN.includes(slot(it)) ? it : null, c = page?.name === 'card' ? page.c : null, id = c?.item ?? i?.id ?? null, held = !!i && HELD.has(i.slot)
    if (id !== this.thing) { this.thing = id; this.card = c || i && !held ? this.card ?? new T.Vector3() : null; me.load = held /* the arm is up */; this.up = 0; this.swing = held && !calm() ? 0.5 : 0; if (id) { items.bring(); me.robot.feel(c ? 'surprised' : 'joy', 2.4) } } if (!id || !items.here) return
    this.up = min(1, this.up + dt / 0.6); const r = me.robot, place = house.byFloor[this.floor][0], t = this.up - 1, k = calm() ? 1 : 1 + 2.4 * t * t * t + 1.4 * t * t, y = this.floor * RISE
    if (c) { const w = innerWidth <= 640 ? 0.8 : 1, right = CARD.right * w, a = SHOT.a, way = calm() ? 0 : this.t; this.card.set(me.pos.x + cos(a) * right + sin(a) * CARD.near, y + CARD.up + 0.025 * sin(way * 1.3), me.pos.z - sin(a) * right + cos(a) * CARD.near); items.add(id, { at: this.card, spin: Q.setFromAxisAngle(UP, CARD.turn + 0.3 * sin(way * 0.8) + (1 - k) * 2.6), size: CARD.size * w * max(0.05, k), place, hang: true, glow: 0.9, lit: document.body.dataset.hour === 'evening' ? 0.42 : 0.12 }, camera)
      if (!calm() && (this.spark = (this.spark ?? 0) - dt) < 0) { this.spark = 0.22 + Math.random() * 0.3; const e = Math.random() * TAU, h = CARD.size * w; s.bits?.trail(P.set(this.card.x + sin(e) * 0.2 * h, this.card.y + house.raised(this.floor) + (Math.random() - 0.5) * 0.4 * h, this.card.z + cos(e) * 0.2 * h), Math.random() < 0.5 ? '#ffe3a1' : '#fff6df', 0.028, 1.1) } return }
    // what belongs to a desk, beside one
    if (!held) { const o = items.size(id), size = min(BESIDE.tall / o.h, BESIDE.wide / hypot(o.w, o.d)) * max(0.05, k), w = innerWidth <= 640 ? 0.85 : 1, a = SHOT.a, way = calm() ? 0 : this.t; this.card.set(me.pos.x + cos(a) * CARD.right * w + sin(a) * CARD.near, y + BESIDE.up + 0.02 * sin(way * 1.3), me.pos.z - sin(a) * CARD.right * w + cos(a) * CARD.near); const turn = SHOT.a - 0.1 + 0.62 * sin(way * 0.55) + (1 - k) * 2.4; Q.setFromAxisAngle(UP, turn); P.set(-(o.lo[0] + o.hi[0]) / 2, -(o.lo[1] + o.hi[1]) / 2, -(o.lo[2] + o.hi[2]) / 2).multiplyScalar(size).applyQuaternion(Q).add(this.card); items.add(id, { at: P, spin: Q, size, place, spot: false }, camera); return }
    // in the hand. (Floors over an open one hang higher, and what is drawn is lifted with them)
    const { hand } = r.bone; hand.updateWorldMatrix(true, false); hand.matrixWorld.decompose(P, Q, S); Q.multiply(GRIP.fromArray(grip(id))); P.y -= house.raised(this.floor); if (i.slot === 'racket') P.addScaledVector(S.set(0, 1, 0).applyQuaternion(Q), -0.07); items.add(id, { at: P, spin: Q, size: 1.3 * max(0.05, k), place, spot: false }, camera)
    if (this.swing > 0 && (this.swing -= dt) <= 0) { r.play('smack', { loop: false, then: 'idle', again: true, speed: 1.05, fade: 0.12 }); me.busy = max(me.busy ?? 0, 1.3); me.act = null; if (i.slot === 'smack') s.smacks.after(0.6, () => { const a = me.turn; s.smacks.tries(id, { x: me.pos.x + Math.sin(a) * 0.5, y: me.pos.y + 1.45, z: me.pos.z + Math.cos(a) * 0.5 }) }) }
  }
  // before the mirror: it sways a little, looks at you, and now and then at itself
  pose(dt, input) {
    const { s } = this, { game } = s, { me } = game, r = me.robot; if (!this.here || me.mode !== 'walk') return; this.t += dt; const quiet = calm(), drag = input.pointers.find(p => p.down && p.far > 0.02), y = me.pos.y
    if (drag) { this.spin += drag.dx * 2.6; this.held = 2.4 } else if ((this.held -= dt) < 0) this.spin = wrap(this.spin) * exp(-dt * 1.8); const q = this.t % 15, card = !this.twirl && this.held < 0 && this.card, self = !quiet && !card && !this.twirl && this.held < 0 && !(me.busy > 0) && q > 9 && q < 11.4
    let turn = self ? -1.25 : FACE + (card ? 0.5 : 0) + this.spin + (quiet ? 0 : (card ? 0.1 : 0.3) * sin(this.t * 0.75)); if (this.twirl) { const w = this.twirl; w.t = min(1, w.t + dt / w.long); turn += TAU * smooth(w.t); if (w.t >= 1) this.twirl = null }
    me.turn += wrap(turn - me.turn) * (1 - exp(-dt * (self || q < 12.4 && q > 9 ? 4 : 8))); r.group.rotation.y = me.turn; r.lookAt(self ? this.look.copy(AT_GLASS).setY(y + 1.2) : card && q % 5 < 4 ? card : game.viewer()); if (this.wave > 0 && (this.wave -= dt) <= 0) this.does('wave', 1.2)
    // what one wears is another thing now (tried on, bought, or put on from what one has)
    const now = this.signs(); if (now !== this.sign) { if (now !== this.next) { this.next = now; this.signT = 0 } else if ((this.signT += dt) > 0.12) { const was = this.sign.split(' '), slot = WORN.find((_, i) => now.split(' ')[i] !== was[i] && now.split(' ')[i] !== '-'); this.sign = now; if (slot) this.shows(slot) } }
  }
  signs() { const { mine } = this.s.people, w = mine?.worn ?? {}; return WORN.map(k => (k === 'pet' ? mine?.pet_ : w[k]) ?? '-').join(' ') }
  does(clip, long, how = {}) { const { me } = this.s.game; me.robot.play(clip, { loop: false, then: 'idle', again: true, ...how }); me.busy = long; me.act = { wave: 'wave', cheer: 'laugh' }[clip] ?? null }
  // it has something new on: a hop, and once around. What hangs on the back one sees for longer
  shows(slot) { const { me } = this.s.game, r = me.robot; r.feel('joy', 3); if (calm()) return; this.t = 0; r.hop(0.4); if (!this.twirl) this.twirl = { t: 0, long: slot === 'back' ? 2.9 : 1.9 } }
  tickle() { const { me } = this.s.game; if (!this.here) return; me.robot.feel('joy', 2); me.robot.hop(0.5); if (!(me.busy > 0)) this.does('wave', 1.2) }
  // ---- it is mine now. The list closes (screens/item.js), and for a moment one still sees oneself with it. set: slot → id, a whole one at once
  bought(item, set = null) {
    if (!this.on) return; const { s } = this, { me } = s.game, { x, y, z } = me.pos, worn = !!set || WORN.includes(slot(item)); this.stay = worn ? STAY : 1.6; if (worn) this.keep = { t: 0, set: set ?? { [slot(item)]: item.id, ...(item.slot === 'outfit' && { hat: null }) } }
    me.robot.feel('joy', 4); if (!this.here) return; this.does('cheer', 1.5, { speed: 0.9 }); s.bits.burst({ at: { x, y: y + 1.75, z }, kind: 'star', n: 12, fast: 1.5, up: 1.6 }); s.bits.burst({ at: { x, y: y + 1.5, z }, kind: 'paper', n: 22, fast: 1.9, up: 2.2 })
  }
  // tried on, bought, worn: between the second and the third the office needs a moment. Meanwhile it stays on
  bridge(dt) {
    const { office, people: { mine } } = this.s, k = this.keep, worn = office.worn(), on = ([slot, id]) => (worn[slot] ?? null) === id; k.t += dt; if (office.trying) { this.keep = null; return } if (k.t > 2.5 || Object.entries(k.set).every(on)) { this.keep = null; office.dress(); return }
    for (const [slot, id] of Object.entries(k.set)) if (slot === 'pet') mine.pet_ = id; else if ((mine.worn?.[slot] ?? null) !== id) mine.worn = { ...mine.worn, [slot]: id }
  }
}
