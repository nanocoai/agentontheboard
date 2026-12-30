// SPDX-License-Identifier: Apache-2.0
// The four rooms that the house began with (plan.js: SIDES): in all of them a stove, and at the right a small court, a room of glass, a library or a kitchen.
import * as T from 'three/webgpu'
import { COURT } from '../plan.js'
import { Gaze, mesh, screen, shape, word } from './kit.js'
import { Arc, Room, land } from './play.js'
const { PI, abs, exp, floor, hypot, max, min, random, sin, cos } = Math, wrap = a => a - floor(a / (PI * 2) + 0.5) * PI * 2, NET = (COURT.z0 + COURT.z1) / 2, ENDS = [[13.4, -0.75, 0], [13.4, 3.55, PI]], RUNG = [13.0, 1.5]
const SLIDES = [['This meeting', 'could have been a message'], ['Slide 2 of 94', 'We are making good progress'], ['The plan', null], ['Questions?', 'We have no time for questions'], ['Next steps', 'Another meeting']]
export class Hall extends Room {
  constructor(s, q, group) {
    super(s, q, group); this.gaze = new Gaze(this); this.heat = 0; const wood = k => k.turned([[0, -0.17], [0.05, -0.17], [0.056, -0.155], [0.056, 0.155], [0.05, 0.17], [0, 0.17]], k.P('oak', '#8a6242', { rough: 0.9 }), { sides: 10, per: 1 }); this.thing('log', wood, 2)
    this.acts = [{ id: 'fire', say: 'Put wood on the fire', at: [7.75, 0.8, -6.0], far: 1.3, wide: 0.6, to: { x: 7.38, z: -5.42, turn: 2.75 }, does: p => this.stoke(p), they: [7.38, -5.42, 0.5] }]; this[q.way.split(' ')[0]]?.(group)
  }
  put(make, at = [0, 0, 0]) { const m = mesh(shape(make), this.skin); m.position.set(...at); m.castShadow = true; m.layers.enable(2); this.group.add(m); return m }
  // ---- the stove
  stoke(p) {
    if (this.fed > this.t) return; this.fed = this.t + 3; this.does(p, 'throw', 0.9, { mood: 'happy', loop: false, speed: 1.3 }); const a = p.you ? this.s.game.me.turn : p.turn; this.fly('log', [p.at.x + sin(a) * 0.4, 0.95, p.at.z + cos(a) * 0.4], [7.75, 0.62, -6.05], { high: 0.3, long: 0.42, wait: 0.22, spin: 9, then: () => { this.heat = 1; for (const w of [0, 0.12, 0.3]) this.after(w, () => this.burst(7.75, 0.7, -5.84, { kind: 'spark', n: 14, fast: 0.8, up: 1.7, wide: 0.7, long: 1.0, colours: ['#ffd27a', '#ff9a3a', '#ff6a2a'], size: 0.045, fall: -0.6 })); this.sound(0.16, 0.2, (n, b, t) => { n.tone(b, 'sine', 120, t, 0.12, 0.9, { slide: 0.6 }); n.hiss(b, t + 0.03, 1.4, 0.4, 700, 0.5, 'bandpass', 1.6); for (let i = 0; i < 7; i++) n.hiss(b, t + 0.1 + random() * 1.3, 0.02, 0.8, 1800 + 1400 * random(), 0.9) }) } })
    this.after(1.0, () => { this.say(p, this.next('fire', ['That is our burndown chart.', 'Warm. Like a laptop in July.', 'We burn only old docs.', 'Hot fix.']), { long: 3 }); this.body(p)?.feel('content', 3) })
  }
  // ---- the court: ping, pong, until a packet gets lost
  court() {
    this.thing('ping', k => k.ball(0.075, k.P('wool', '#d6df4a', { rough: 1, soft: 0.6, tile: 0.05 }), { sides: 14, rows: 9 }), 1); const at = i => this.here.find(o => !o.you && !o.trip && !o.sits && hypot(o.at.x - ENDS[i][0], o.at.z - ENDS[i][1]) < 0.6), self = this; this.at_ = at
    this.acts.push({ id: 'ping', say: 'Play a round', at: [12.9, 0.7, NET], far: 2.7, wide: 1.1, also: [[13.4, 0.5, -0.6], [13.4, 0.5, 3.2]], get to() { const [x, z, turn] = ENDS[at(0) ? 1 : 0]; return { x, z, turn } }, does: p => self.rally(p), they: ENDS.map(([x, z]) => [x, z, 0.6]) })
  }
  rally(p) {
    if (this.game_ > this.t) return; const i = p.at.z < NET ? 0 : 1, other = this.at_(1 - i), hits = 5 + floor(random() * 5); this.game_ = this.t + 60; const who = [i ? other : p, i ? p : other], stands = o => o && hypot(o.at.x - 13.4, o.at.z - (o.at.z < NET ? ENDS[0][1] : ENDS[1][1])) < 1.1
    const hand = k => [12.95 + random() * 0.7, 0.72, ENDS[k][1] + (k ? -0.42 : 0.42)], hit = (k, n, from) => {
      const o = who[k], q = who[1 - k], miss = n >= hits || o && !stands(o); if (miss) { this.lost(o ?? q, from, k); return } const word = q ? n % 2 ? 'pong' : 'ping' : 'ping'; if (o) { this.does(o, 'pong', 0.42, { mood: 'focus', loop: false }); this.say(o, word, { long: 1.05 }) } this.tok(word === 'ping' ? 1 : 0.75); const wall = !q, to = wall ? [12.7 + random(), 0.6, k ? COURT.z0 + 0.12 : COURT.z1 - 0.12] : hand(1 - k), mid = [from[0] + (to[0] - from[0]) * 0.68, 0.085, from[2] + (to[2] - from[2]) * 0.68]
      this.fly('ping', from, mid, { high: 0.42, long: 0.42, spin: 9, then: () => { this.tok(0.5, 0.4); this.fly('ping', mid, to, { high: 0.16, long: 0.2, spin: 9, then: () => { if (!wall) { hit(1 - k, n + 1, to); return } this.tok(0.4, 0.8); const back = hand(k); this.fly('ping', to, back, { high: 0.5, long: 0.5, spin: 9, then: () => hit(k, n + 1, back) }) } }) } })
    }; if (p.you) { this.s.game.me.feel('focus', 3); this.gaze.to([13.0, 0.7, NET], { a: -1.2, b: 0.34, r: 8.2, lens: 34, wide: 1.5, long: 14 }) } hit(i, 0, hand(i))
  }
  lost(p, from, k) {
    const end = [from[0] + (random() - 0.5) * 1.2, 0.085, k ? COURT.z1 - 0.2 : COURT.z0 + 0.2]; this.fly('ping', from, end, { high: 0.3, long: 0.5, spin: 9, stays: 2 }); this.game_ = this.t + 1.6; this.tok(0.35, 0.8); this.after(2.2, () => { if (this.t > this.game_) this.gaze.back() })
    this.after(0.35, () => { if (!p) return; this.say(p, this.next('lost', ['Packet lost.', 'Request timed out.', 'Connection reset by peer.', '100% packet loss.']), { tone: 'calm', long: 2.6 }); this.does(p, 'complain', 1.4, { mood: 'oops' }) })
  }
  tok(k, loud = 1) { this.sound(0.14 * loud, 0.4, (n, b, t) => { n.tone(b, 'triangle', 900 * k, t, 0.05, 1, { slide: 0.7 }); n.hiss(b, t, 0.02, 0.6, 2600 * k, 0.8) }) }
  // ---- the room of glass: slides
  meet(group) {
    const o = this.tv = screen(this.s.light, 1.98, 1.13, { W: 640, H: 366, glow: 1.25 }); o.position.set(12.55, 1.78, -6.925); o.visible = false; group.add(o); this.page = -1; this.acts.push({ id: 'slides', get say() { return this.shows ? 'Next slide' : 'Show your slides' }, at: [11.3, 1.2, -6.3], far: 1.3, wide: 0.9, also: [[12.55, 1.8, -6.9]], to: { x: 10.95, z: -6.0, turn: 0.75 }, does: p => this.slide(p), they: [10.95, -6.0, 0.5] })
  }
  slide(p) {
    if (this.shown > this.t) return; this.shown = this.t + 1.2; this.until_ = this.t + 14; this.acts.at(-1).shows = true; this.page = (this.page + 1) % SLIDES.length; this.does(p, 'talk', 3.4, { mood: 'happy' }); if (p.you) this.gaze.to([12.2, 1.4, -6.3], { a: 0.03, b: -0.05, r: 3.9, lens: 44, wide: 1.6, long: 6 }) /* (from within the room: its frame of iron is not before the slides) */; const [a, b] = SLIDES[this.page]; this.tv.visible = true
    this.tv.show((c, W, H) => {
      c.fillStyle = '#f7f3ea'; c.fillRect(0, 0, W, H); c.fillStyle = '#c4572f'; c.fillRect(0, 0, 14, H); if (b) { word(c, a, W, 0, { y: H * 0.44, px: 62, colour: '#2a2622', weight: 700 }); word(c, b, W, 0, { y: H * 0.64, px: 29, colour: '#7a7066', weight: 500 }) } else { word(c, a, W, 0, { y: H * 0.24, px: 48, colour: '#2a2622', weight: 700 }); [['Soon', '#8fbf6a'], ['Later', '#e0ac3c'], ['Never', '#d4553a']].forEach(([t, f], i) => { const x = 46 + i * 188; c.fillStyle = f; c.beginPath(); c.moveTo(x, H * 0.44); c.lineTo(x + 150, H * 0.44); c.lineTo(x + 180, H * 0.59); c.lineTo(x + 150, H * 0.74); c.lineTo(x, H * 0.74); c.closePath(); c.fill(); c.save(); c.translate(x + 78 - W / 2, 0); word(c, t, W, 0, { y: H * 0.59, px: 33, colour: '#fffaf0', weight: 700 }); c.restore() }) }
      word(c, `${this.page + 1} / 94`, W * 1.84, 0, { y: H * 0.93, px: 18, colour: '#a59a8c', weight: 500 })
    }); this.sound(0.07, 0.4, (n, b, t) => { n.tone(b, 'sine', 660, t, 0.06, 0.6); n.tone(b, 'sine', 880, t + 0.06, 0.1, 0.5) })
    this.here.filter(o => o !== p && !o.trip && hypot(o.at.x - 12.5, o.at.z + 4.4) < 3.4).slice(0, 2).forEach((o, i) => this.after(1 + i * 1.3, () => this.say(o, this.next('call', ['You are on mute.', 'I have a hard stop.', 'Let us take it offline.', 'Can you share the slides?', 'Quick question. It is long.']), { tone: 'calm', long: 2.6 })))
  }
  // ---- the library: a book, and the shelf on top that nobody reaches
  library() {
    this.thing('book', k => { for (const e of [-1, 1]) k.at({ p: [e * 0.115, 0.012, 0], rz: e * 0.2 }, () => { k.at({ p: [0, -0.012, 0] }, () => k.board(0.23, 0.012, 0.3, k.P('plain', '#a8452f', { rough: 0.7 }), { soft: 0.003 })); k.board(0.215, 0.02, 0.28, k.P('plain', '#f7f1e2', { rough: 0.9 }), { soft: 0.004 }) }) }, 3)
    const at = [[11.0, -5.75], [14.0, -5.75]], near = x => abs(x - at[0][0]) < abs(x - at[1][0]) ? 0 : 1, { game } = this.s; this.acts.push({ id: 'book', say: 'Take a book', get at() { return [at[near(game.me.pos.x)][0], 1.2, -6.2] }, get to() { const [x, z] = at[near(game.me.pos.x)]; return { x, z, turn: PI } }, far: 1.1, wide: 0.9, also: [[11.0, 1.5, -6.7], [14.0, 1.5, -6.7]], does: p => this.book(p), they: at.map(([x, z]) => [x, z, 0.5]) },
      { id: 'climb', say: 'Climb the ladder', at: [13.0, 1.4, -5.8], far: 1.05, wide: 0.4, also: [[13.0, 2.6, -6.3]], to: { x: 13.0, z: -5.25, turn: PI }, run: me => me.play(new Climb(this, me)) })
  }
  book(p) {
    if ((p.reads ?? -9) > this.t) return; p.reads = this.t + 5.4; const { you } = p, from = [p.at.x + (random() - 0.5) * 0.7, 1.1 + random() * 0.9, -6.6], a = PI * 1.86; this.does(p, 'hold', 4.6, { mood: 'focus' }); this.after(0.2, () => this.face(p, a)); this.after(0.3, () => { const hand = [p.at.x + sin(a) * 0.5, 0.86, p.at.z + cos(a) * 0.5]; this.fly('book', from, hand, { high: 0.3, long: 0.45, spin: 7, stays: 3.5, then: () => this.after(3.3, () => this.fly('book', hand, from, { high: 0.4, long: 0.4, spin: 7 })) }) }); this.sound(0.09, 0.4, (n, b, t) => { n.hiss(b, t + 0.1, 0.22, 0.5, 1100, 0.7, 'bandpass', 1.5); n.tone(b, 'sine', 170, t + 0.75, 0.08, 0.7, { slide: 0.7 }); n.hiss(b, t + 2.2, 0.14, 0.35, 2600, 0.8, 'bandpass', 0.7) })
    this.after(1.4, () => this.say(p, this.next('book', ['"It depends", volume 3.', 'The first chapter is chapter 0.', 'Last read: 2009.', '"Regex for pets". Interesting.', 'Spoiler: it was a race condition.']), { tone: 'calm', long: 3.2 }))
  }
  // ---- the kitchen: a toast says "ping"
  canteen() {
    const at = this.box = [12.02, 1.06, -5.6]; this.put(k => { const c = k.P('plain', '#c4572f', { rough: 0.25, coat: 0.9 }), m = k.P('plain', '#d9dbdd', { rough: 0.2, metal: 0.9 }), d = k.P('plain', '#1d1a18', { rough: 0.9 }); k.at({ p: [0, 0.12, 0] }, () => k.cushion(0.36, 0.21, 0.23, c, { round: 5, cuts: 12 })); k.at({ p: [0, 0.012, 0] }, () => k.board(0.33, 0.024, 0.2, m, { soft: 0.006 })); for (const e of [-1, 1]) k.at({ p: [0, 0.2235, e * 0.045] }, () => k.board(0.25, 0.006, 0.036, d, { soft: 0.001 })); k.at({ p: [0.186, 0.15, 0] }, () => k.board(0.03, 0.022, 0.07, d, { soft: 0.006 })) }, at)
    this.thing('toast', k => { k.board(0.2, 0.19, 0.026, k.P('plain', '#d79a52', { rough: 0.9 }), { soft: 0.012 }); for (const e of [-1, 1]) k.at({ p: [0, 0, e * 0.0135] }, () => k.board(0.165, 0.155, 0.003, k.P('plain', '#f0cd92', { rough: 0.95 }), { soft: 0.001 })) }, 4)
    this.acts.push({ id: 'toast', say: 'Make toast', at: [at[0] + 0.5, 1.2, -5.2], far: 1.1, wide: 0.6, bias: -0.75, also: [[at[0], 1.25, at[2]]], to: { x: 12.72, z: -4.76, turn: -2.45 }, does: p => this.toast(p), they: [12.55, -4.55, 0.5] })
  }
  toast(p) {
    if (this.heats > this.t) return; this.heats = this.t + 5; const [x, y, z] = this.box; this.does(p, 'poke', 0.7, { mood: 'happy', loop: false }); this.sound(0.12, 0.4, (n, b, t) => { n.hiss(b, t + 0.2, 0.03, 0.9, 1500, 0.8); n.tone(b, 'square', 190, t + 0.2, 0.04, 0.5) }); this.after(0.9, () => this.body(p)?.lookAt(new T.Vector3(x, this.q.f * this.s.house.rise + y, z)))
    this.after(2.1, () => {
      this.sound(0.2, 0.4, (n, b, t) => { n.tone(b, 'sine', 1976, t, 0.6, 0.8); n.tone(b, 'sine', 2637, t + 0.09, 0.8, 0.6); n.hiss(b, t, 0.05, 0.7, 900, 0.7) }); this.gasp(x, y + 1, z, { some: 0, long: 1.6 }); const a = p.you ? this.s.game.me.turn : p.turn, mouth = [p.at.x + sin(a) * 0.4, 1.0, p.at.z + cos(a) * 0.4]
      for (const e of [-1, 1]) this.fly('toast', [x, y + 0.2, z + e * 0.045], e > 0 ? mouth : [x - 0.42, y + 0.1, z + 0.1], { high: 1.15, long: 1.05, spin: 8, stays: e > 0 ? 0 : 2.4, then: e > 0 ? () => this.crunch(p, mouth) : null }); this.say(p, this.next('toast', ['Toast notification!', 'You have 2 new toasts.', 'Ding! Build finished.']), { long: 2.6 }); this.body(p)?.lookAt(null)
    })
  }
  crunch(p, at) { this.does(p, 'sip', 1.3, { mood: 'joy', loop: false }); this.burst(...at, { kind: 'spark', n: 12, fast: 0.9, up: 0.6, wide: 1, long: 0.5, colours: ['#d79a52', '#f0cd92', '#b5793a'], size: 0.04, fall: 8 }); this.sound(0.12, 0.4, (n, b, t) => { for (const w of [0, 0.16, 0.3]) n.hiss(b, t + w, 0.08, 0.9, 2600 - w * 2600, 0.7, 'bandpass', 0.8) }) }
  update(dt) {
    super.update(dt); this.gaze.step(dt); const { house } = this.s; if (this.heat > 0) { this.heat = max(0, this.heat - dt / 3.2); house.heat = 1.5 * this.heat } if (this.tv?.visible && this.t > this.until_) { this.tv.visible = false; this.acts.at(-1).shows = false }
  }
}
/** Up the ladder, to the book that nobody has read, and down again. */
class Climb {
  constructor(hall, me) { Object.assign(this, { hall, y: 0, up: true, t: 0, say: 'Come down' }); me.turn = PI }
  press() { this.up = false; this.t = 9 }
  step(dt, me, go) {
    const { hall } = this, [x, top] = RUNG, r = me.robot; if (hypot(...go) > 0.4 && this.y > 0.4) this.up = false; const was = this.y; this.y = this.up ? min(top, this.y + dt * 0.95) : max(0, this.y - dt * 1.3); const moves = this.y !== was, z = -5.22 - this.y * 0.25; me.turn += wrap(PI - me.turn) * (1 - exp(-dt * 12)); me.pos.set(x, me.floor * me.house.rise, z); me.speed = me.real = 0
    r.play(moves ? 'smackwalk' : 'hold', { speed: 0.9, fade: 0.15 }); r.tiltTo = moves ? 0.07 * sin(this.y * 13) : 0; me.show(me.pos.y + this.y + 0.05); if (moves && floor(this.y / 0.3) !== floor(was / 0.3)) hall.sound(0.08, 0.4, (n, b, t) => { n.tone(b, 'triangle', 210 + 60 * random(), t, 0.05, 0.8, { slide: 0.7 }) })
    if (this.up && !moves) { this.t += dt; if (!this.found) { this.found = true; for (let i = 0; i < 3; i++) hall.after(i * 0.12, () => hall.burst(x + 0.1, 2.75, -6.5, { kind: 'spark', n: 26, fast: 0.7, up: 0.5, wide: 1, long: 1.9, colours: ['#cfc6b6', '#b8ad9b', '#e4ddcf'], size: 0.06, fall: 0.35, drag: 1.5 })); hall.fly('book', [x + 0.25, 2.8, -6.6], [x, 2.35, z - 0.5], { high: 0.2, long: 0.5, spin: 6, stays: 2.4 }); hall.after(0.5, () => { hall.say(hall.s.people.mine, hall.next('top', ['Found it: the documentation.', 'Nobody has been here since v1.', 'So this is the top of the stack.']), { long: 3.2 }); me.feel('wonder', 2) }); hall.sound(0.1, 0.4, (n, b, t) => { n.hiss(b, t, 0.5, 0.5, 500, 0.5, 'bandpass', 0.6); n.tone(b, 'sine', 130, t + 0.4, 0.1, 0.7, { slide: 0.7 }) }) } if (this.t > 4) this.up = false }
    if (!this.up && this.y <= 0) { r.tiltTo = 0; land(me, x, -5.2) }
  }
}
void Arc; void cos
