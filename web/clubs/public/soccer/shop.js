// SPDX-License-Identifier: Apache-2.0
// In front of the tram (tram.js): where one looks at the things of the shop. My robot comes over with one great leap, has the thing on at
// once, and shows it: a cape from behind, everything else from the front. The thing itself stands beside it on a small column that comes
// out of the grass, in good light, and turns. Whatever is bought jumps over and stays. Only I see any of this until it is mine.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { shirt } from './goods.js'
import { facing } from './look.js'
import { GATE } from './tram.js'
import { CREAM, GOLD } from './waggon.js'
import { spot } from './walk.js'
import { moved, solid } from './wild.js'
const { PI, abs, cos, exp, floor, hypot, max, min, random, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ease = x => { const t = clamp(x); return t * t * (3 - 2 * t) }, A = V(), B = V(), C = V(), D = V(), X = V(), Y = V(), Z = V(), M = new T.Matrix4(), R = 17
// Metres to the right of the middle of the picture, and across: where I stand, where the column is; TOP: how high it is; FLY: seconds from it to me
const ME = [-0.74, 9.1], TABLE = [0.8, 9.3], TOP = 0.46, FLY = 0.62
// how high on the body a bought thing arrives
const PLACES = { feet: 0.2, hat: 1.42, neck: 0.85, shirt: 0.75, back: 0.85, hands: 0.6, pet: 0.5, shelf: 1.1 }
const LIGHT = { common: [0.95, 0.9, 0.8], rare: [0.3, 0.75, 1.5], epic: [1.05, 0.42, 1.5], legendary: [1.6, 1.02, 0.28], unique: [1.6, 0.5, 0.72] }, HEX = { common: '#f4ecdc', rare: '#5fb6ff', epic: '#b97bff', legendary: '#ffc64a', unique: '#ff7f9e' }
// what has a front and a back shows one of them for a while, turns quickly, and shows the other
const sides = x => { const n = floor(x / PI), u = x / PI - n; return PI * (n + ease((u - 0.62) / 0.38)) + 0.28 * sin(x * 2) }
export class Shop {
  constructor(stage) { Object.assign(this, { stage, open: false, wish: null, id: null, thing: null, old: [], t: 0, spin: 0, back: 0, warm: 0, up: 0, far: 0, rare: 'common', rings: {}, group: new T.Group() }); this.group.name = 'shop'; this.group.visible = false }
  get S() { return this.stage.home.S }
  get light() { return LIGHT[this.rare] ?? LIGHT.common }
  build() {
    const { kit } = this.stage, n = phone ? 28 : 56, turned = l => new T.LatheGeometry(l.map(q => new T.Vector2(...q)), n), m = new T.Mesh(solid([[turned([[0.001, 0], [0.42, 0], [0.42, 0.05], [0.4, 0.075], [0.31, 0.1], [0.285, 0.16], [0.28, 0.33], [0.31, 0.37], [0.385, 0.39], [0.4, 0.41], [0.4, TOP - 0.012], [0.388, TOP], [0.001, TOP]]), CREAM, { rough: 0.3, coat: 1 }], ...[[0.4, 0.062], [0.29, 0.13], [0.29, 0.345]].map(([r, y]) => [moved(new T.TorusGeometry(r, 0.012, 8, n), 0, y, 0, PI / 2), ...GOLD])]), kit.plain); m.name = 'column'; m.castShadow = true; this.group.add(m); return this.group
  }
  // a ring of light on the column says how rare the thing is
  ring(rarity) { const r = this.rings[rarity] ??= (() => { const o = new T.Mesh(solid([[moved(new T.TorusGeometry(0.335, 0.011, 8, phone ? 28 : 56), 0, TOP + 0.002, 0, PI / 2), HEX[rarity] ?? HEX.common, { glow: 1.7 }], [moved(new T.CylinderGeometry(0.3, 0.3, 0.004, phone ? 28 : 56), 0, TOP + 0.001, 0), HEX[rarity] ?? HEX.common, { glow: 0.32 }]]), this.stage.kit.plain); this.group.add(o); return o })(); for (const o of Object.values(this.rings)) o.visible = o === r }
  // a place in front of the tram: metres to the right as one sees it, metres across, h over the grass
  at([x, w], h, out) { return spot(GATE - this.S * x / R, h, this.S * w, out) }
  // ---- the eye. With nothing on the column it takes a step back: whoever shows a move needs room
  view = (dt, out) => {
    const { look, home, time } = this.stage, tall = clamp((1.15 - look.aspect / look.part.h) / 0.5), { far } = this, { low } = look; this.at([0.02, 4.7 - 1.7 * far - 1.1 * low], 1.38 + 0.1 * tall + 0.2 * far - 0.28 * low, A); this.at([0, 11.2], 1.24 - 0.1 * tall - 0.1 * far - 0.52 * low, B); facing(out, A, B, C.set(-sin(GATE), cos(GATE), 0), look.fit(0.4, 0.335)); if (look.calm.matches) return out
    const { x, y } = home.lean ?? { x: 0, y: 0 }; A.set(1, 0, 0).applyQuaternion(out.q); B.set(0, 1, 0).applyQuaternion(out.q); out.at.addScaledVector(A, x * 0.12 + sin(time * 0.23) * 0.04).addScaledVector(B, y * 0.05 + sin(time * 0.31 + 1) * 0.02); return out
  }
  // the eye goes there, or anywhere else
  go(name) {
    const on = name === 'shop', { stage: s } = this, { me } = s.home; s.tram.at(name); if (on === this.open) return; this.open = on; this.t = 0; this.show(on ? this.wish : null); if (!me) return
    if (on) { me.rise(); me.drop(); me.doing = null; me.move?.end(); me.do('shop'); this.send(me, GATE - this.S * ME[0] / R, this.S * ME[1]) } else if (me.state === 'shop') { me.do('back'); if (me.spot) this.send(me, ...me.spot) }
  }
  send({ walk }, a, w) { const { look, sound } = this.stage; if (look.calm.matches) return void walk.put(a, 0, w); walk.jump(a, 0, w, 1.7); sound.jump?.(0.7) }
  // ---- the thing one looks at; null: none. (The panel may say it before the eye is on its way.) What is not mine yet waits a moment: it may be the one that was just bought
  show(id = null) {
    const { stage: s } = this, { things } = s.dress; this.wish = id; if (!this.open) id = null; if (id === this.id) return; this.id = id; if (this.thing && !id && this.open && !this.had) return void (this.thing.late = 0.6); this.away(); if (!id || !things) return
    const t = s.club?.thing(id), item = String(t?.item ?? id).split(':').at(-1), e = things.book[item]; if (!e) return; this.had = !!t?.own; this.rare = t?.rarity ?? e.rarity ?? 'common'; const hold = new T.Group(), pet = e.pet ? things.pet(item) : null, o = e.pet ? null : e.shirt ? shirt(s, item) : things.make(item); hold.name = 'on the column'; let k = 0, mid = 0.45
    if (pet) { k = min(2.4, 0.78 / max(0.2, pet.tall)); pet.at.y = -0.45 / k; pet.feel('joy'); hold.add(pet.group) } else if (o?.mesh) { const { size: q, middle: m } = o; k = clamp(min(0.92 / max(0.05, q.y), 0.98 / max(0.05, hypot(q.x, q.z))), 0.4, 5); mid = 0.07 + q.y * k / 2; o.position.copy(m).negate(); hold.add(o) } else return // (a light round the body has no shape of its own: only I wear it)
    this.ring(this.rare); this.back = e.slot === 'back' ? 2.6 : 0; this.thing = { id, hold, pet, k0: k, mid: TOP + mid, flat: !!e.shirt || e.slot === 'back' || /^medal/.test(item), high: PLACES[e.slot] ?? 0.86, t: 0, k: 0, v: 0, gone: null }; this.group.add(hold); this.spin = 0; s.sound.pop?.({ loud: 0.07, hz: 420 }); this.sparkle(this.at(TABLE, TOP + mid, A), 10); const { me } = s.home; if (me?.state === 'shop' && !me.walk.leap) { me.body.feel('joy', 1.2); me.body.dip.v -= 1.5; this.sparkle(me.body.c, 8) }
  }
  away() { const { thing } = this; if (!thing) return; this.left = this.had ? null : thing; thing.when = this.t; thing.gone = 0; this.old.push(thing); this.thing = null }
  sparkle(p, n) { const { sparks } = this.stage; Y.set(-p.x, -p.y, 0).normalize(); sparks.flash(p, 0.8, this.light, 0.35); sparks.burst(p, Y, phone ? n >> 1 : n, 2.1, this.light, 0.014) }
  // the club tells that something has changed: is it mine now? Then it leaves the column and comes over to me
  changed(names) {
    const { stage: s } = this, late = this.left && this.t - this.left.when < 5 ? this.left : null, thing = this.thing && !this.had ? this.thing : late; if (!this.open || !thing || !(names.has('shop') || names.has('purse')) || !s.club.thing(thing.id)?.own) return
    if (thing === this.thing) this.thing = null; if (this.id === thing.id) this.id = this.wish = null; this.left = null; this.old = this.old.filter(o => o !== thing); this.old.push(Object.assign(thing, { fly: 0, gone: null, from: this.at(TABLE, thing.mid, V()).clone() })); this.group.add(thing.hold); s.sound.swoosh?.(0.7)
  }
  // ---- my robot in front of the tram
  guest(f, dt) {
    const { walk, p } = f, { S, thing } = this; if (f.move) return; if (walk.leap) { this.flew = true; p.clip = 'airplane'; p.mien = 'joy'; return } if (this.flew) { this.flew = false; walk.va = walk.vw = 0; f.say('wave', 1.3) }
    const d = f.doing; p.clip = 'idle'; if (d) { d.t += dt; p.clip = d.clip; if (d.t > d.long) f.doing = null }
    // beside the column, or in the middle when there is none: the moves need room
    const x = thing || this.old.length ? ME[0] : -0.3; this.alone = x === ME[0] ? 0 : (this.alone ?? 0) + dt; const a = GATE - S * x / R; if (!d && (!this.alone || this.alone > 0.5) && abs(a - walk.a) * R > 0.25 && !walk.goal) walk.to(a, S * ME[1], 2.4); if (walk.goal) { p.clip = null; return }
    // who wears something on the back shows it: half round, a look over the shoulder, and round again. Else the eyes go from the thing to the eye of the page
    this.back = max(0, this.back - dt); const turn = this.back > 0 ? 2.5 * ease(min(1, (2.6 - this.back) / 0.5, this.back / 0.5)) : 0; f.face(S * (turn - 0.16)); if (thing && thing.t > 0.25 && thing.t % 7 < 1.7) this.at(TABLE, thing.mid, B); else f.eye(B); f.gaze(B, dt, 5); if (thing?.t < 1.6) p.mien = 'joy'
  }
  // ---- every frame
  update(dt) {
    const { group, stage: s, S } = this, { look, side, sparks } = s, near = (v, to, k) => v + (to - v) * (1 - exp(-dt * k)); this.t += dt; this.warm = near(this.warm, this.open ? 1 : 0, 3.2); this.far = near(this.far, this.open && !this.thing && !this.old.length ? 1 : 0, 2.6); this.up = near(this.up, this.thing ? 1 : 0, this.thing ? 9 : 4); side.hush.value.set(GATE / (2 * PI), this.warm, S); side.hushed.value.set(...s.teams.all[s.teams.mine].dye).multiplyScalar(0.3)
    group.visible = this.up > 0.004 || this.old.length > 0; if (!group.visible) return
    // the column comes out of the grass, as soon as there is something to show
    this.at(TABLE, 0, A); Y.set(-A.x, -A.y, 0).normalize(); Z.set(0, 0, -S); X.crossVectors(Y, Z); M.makeBasis(X, Y, Z); for (const o of group.children) if (o.isMesh) { o.quaternion.setFromRotationMatrix(M); o.position.copy(A).addScaledVector(Y, (this.up - 1) * (TOP + 0.02)) }
    const put = (o, p, turn, k) => { const { hold } = o; hold.position.copy(p); C.copy(Z).multiplyScalar(cos(turn)).addScaledVector(X, sin(turn)); A.crossVectors(Y, C); hold.quaternion.setFromRotationMatrix(M.makeBasis(A, Y, C)); hold.scale.setScalar(max(1e-4, k * o.k0)) }, o = this.thing; this.spin += dt * (look.calm.matches ? 0.35 : 0.8)
    if (o?.late && (o.late -= dt) <= 0) this.away(); if (this.thing) { const h = min(dt, 0.033); o.t += dt; o.v += ((1 - o.k) * 150 - o.v * 15) * h; o.k = max(0, o.k + o.v * h); this.at(TABLE, o.mid + (o.pet ? 0 : 0.025 * sin(this.t * 1.7)), B); put(o, B, (o.pet ? 0.35 * sin(this.spin * 0.6) : o.flat ? sides(this.spin) : this.spin + 0.35 * sin(this.spin * 2)) * S, o.k); if (o.pet) { o.pet.lookAt(s.camera.position); if (random() < dt * 0.12) o.pet.play('jump') } if (random() < dt * (phone ? 0.7 : 1.6)) { C.set(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(0.9).add(B); sparks.flash(C, 0.05 + random() * 0.09, this.light, 0.5) } }
    // what goes: it shrinks where it is, or it was bought and flies to me
    this.old = this.old.filter(o => {
      if (o.gone !== null) { o.gone += dt; const k = 1 - ease(o.gone / 0.16); this.at(TABLE, o.mid + o.gone * 0.8, B); put(o, B, this.spin * S, o.k * k); if (k > 0) return true } else {
        o.fly += dt; const { me } = s.home, u = min(1, o.fly / FLY), k = u * u * (3 - 2 * u); if (me) spot(me.walk.a, o.high, me.walk.w - S * 0.55, D); if (me && u < 1) { B.copy(o.from).lerp(D, k).addScaledVector(Y, 2.4 * k * (1 - k)).addScaledVector(Z, 1.2 * k * (1 - k)); put(o, B, this.spin * S + u * 9, 1 - 0.55 * k); if (random() < dt * 40) sparks.flash(B, 0.12, this.light, 0.4); return true }
        if (me) { this.sparkle(D, 40); me.body.dip.v -= 2.4; me.body.feel('joy', 2.4); me.say(o.pet ? 'highfive' : 'cheer', 1.9); s.bits.paper(spot(me.walk.a, 1.6, me.walk.w - S * 0.3, D), Y, phone ? 24 : 60, 2.6, s.teams.all[s.teams.mine].paper); s.sound.got?.() }
      } o.hold.removeFromParent(); return false
    })
  }
  // the light of the tram on the grass, and of the column (trace.js asks, once a frame)
  shine(pitch) { const { stage: s } = this, { tram } = s; if (s.camera.position.distanceTo(tram.middle) < 22) pitch.orb(spot(tram.a, 0.9, this.S * 10.6, A), [1.35, 0.78, 0.36], 0.55 * tram.lamp); if (this.up > 0.02) pitch.orb(this.at(TABLE, 0.5, A), this.light, 0.35 * this.up) }
}
