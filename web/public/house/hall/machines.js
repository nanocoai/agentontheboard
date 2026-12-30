// SPDX-License-Identifier: Apache-2.0
// The machine room: the switch that says "Do not turn off", the Monolith that answers every question, and the microservices. (The room: tools/house/rooms/machines.js)
import * as T from 'three/webgpu'
import { Gaze, mesh, screen, shape, word } from './kit.js'
import { Arc, Room, land } from './play.js'
const { PI, exp, floor, max, min, random, sin, cos } = Math, wrap = a => a - floor(a / (PI * 2) + 0.5) * PI * 2, HINGE = [8.3, 1.5, -6.81], TOP = [8.42, 0.87, -6.2], DESK = [9.6, 0, -5.5]
const ASK = [['Do we need a rewrite?', 'NO.'], ['Is it DNS?', 'YES.'], ['Can we ship on Friday?', 'ONCE.'], ['When is it done?', 'DEFINE\nDONE.'], ['Tabs or spaces?', 'PEACE.'], ['Who wrote this?', 'YOU DID.'], ['Is it a bug?', 'IT IS\nVINTAGE.'], ['Should I test it?', 'I DID.\nIN 2009.'], ['How long will it take?', 'TWICE\nTHAT.'], ['Are microservices better?', 'LISTEN\nTO THEM.']]
export class Hall extends Room {
  constructor(s, q, group) {
    super(s, q, group); this.gaze = new Gaze(this); this.down = 0
    // the lever, and the lock that was never closed
    const iron = '#a9a49b', put = (make, at) => { const m = mesh(shape(make), this.skin); m.position.set(...at); m.castShadow = true; m.layers.enable(2); group.add(m); return m }
    this.lever = put(k => { const c = k.P('plain', '#c07a4e', { rough: 0.32, metal: 0.85 }), d = k.P('plain', '#2b2530', { rough: 0.5 }), r = k.P('plain', '#c2332a', { rough: 0.25, coat: 0.9 }); for (const e of [-1, 1]) k.at({ p: [e * 0.17, 0.47, 0.02] }, () => k.board(0.035, 1.0, 0.07, c, { soft: 0.008 })); k.at({ p: [0, 0.94, 0.04] }, () => k.board(0.44, 0.07, 0.07, d, { soft: 0.012 })); k.at({ p: [0, 1.0, 0.05], rx: 0.35 }, () => k.turned([[0, 0], [0.034, 0.01], [0.04, 0.05], [0.036, 0.3], [0.05, 0.36], [0.04, 0.4], [0, 0.41]], r, { sides: 18, per: 2 })) }, HINGE)
    const lock = k => { const m = k.P('plain', iron, { rough: 0.35, metal: 0.8 }), b = k.P('plain', '#c9a24a', { rough: 0.3, metal: 0.8 }); k.tube(Array.from({ length: 37 }, (_, i) => { const a = i / 36 * PI * 2; return [cos(a) * 0.25, 0.21 + sin(a) * 0.06 - 0.05 * (1 - cos(a * 2)), -0.07 + sin(a) * 0.07] }), 0.012, m, { sides: 6 }); k.board(0.13, 0.11, 0.05, b, { soft: 0.014 }); k.tube([[-0.04, 0.05, 0], [-0.04, 0.12, 0], [0, 0.15, 0], [0.04, 0.12, 0], [0.04, 0.05, 0]], 0.011, m, { sides: 7, smoothBy: 4 }) }
    this.lock = put(lock, [8.3, 2.09, -6.69]); this.thing('lock', lock, 2); this.thing('call', k => k.ball(0.034, k.P('glow', '#ffd98a', { rough: 0.6 }), { sides: 8, rows: 6 }), 24)
    const o = this.face = screen(s.light, 1.1, 0.95, { W: 330, H: 285, glow: 1.5 }); o.position.set(11.0, 2.55, -5.593); o.visible = false; group.add(o)
    this.boxes = Array.from({ length: 24 }, (_, i) => [12.75 + (i % 6 - 2.5) * 0.4, 0.3, -1.75 + (floor(i / 6) - 1.5) * 0.44])
    this.acts = [
      { id: 'off', say: 'Turn it off', at: [8.9, 1.2, -6.1], far: 1.7, wide: 0.7, also: [[8.3, 2.1, -6.6], [8.3, 3.1, -6.8]], to: { x: DESK[0], z: DESK[2], turn: -2.3 }, again: me => { if (!(me.how instanceof Pull)) return false; me.how.press(me); return true }, run: me => me.play(new Arc(me, TOP, { high: 0.6, then: () => me.play(new Pull(this, me)) })) },
      { id: 'ask', say: 'Ask the Monolith', at: [11.0, 1.2, -4.9], far: 1.75, wide: 0.9, also: [[11.0, 2.8, -5.6]], to: { x: 10.95, z: -3.85, turn: PI }, does: p => this.ask(p), they: [[10.3, -3.75, 0.6], [11.75, -3.7, 0.6]] },
      { id: 'micro', say: 'Poke a microservice', at: [11.7, 0.5, -1.4], far: 1.7, wide: 0.9, also: [[12.7, 0.4, -1.6]], to: { x: 10.66, z: -1.2, turn: PI / 2 }, does: p => this.poke(p), they: [[10.55, -1.6, 0.6], [12.3, 0.75, 0.6]] }
    ]
  }
  // ---- off, and on again
  cut() {
    const { house } = this.s, { f } = this.q; this.out = true; house.power(f, 0); this.lock.visible = false; this.fly('lock', [8.3, 2.05, -6.5], [8.75, 0.05, -5.35], { high: 0.35, long: 0.55, spin: 9, stays: 5 }); for (const [x, y] of [[8.13, 2.35], [8.47, 2.35], [8.3, 1.6]]) this.burst(x, y, -6.65, { kind: 'star', n: 9, fast: 1.8, up: 1.1, wide: 1, long: 0.55, colours: ['#ffffff', '#ffe9a0', '#8fd0ff'], size: 0.09, fall: 4 })
    this.sound(0.3, -0.1, (n, b, t) => { n.hiss(b, t, 0.05, 1, 1900, 0.8); n.tone(b, 'square', 70, t, 0.09, 0.7); for (const [hz, a] of [[210, 0.35], [140, 0.4], [70, 0.5]]) n.tone(b, 'sawtooth', hz, t + 0.03, 1.5, a * 0.5, { slide: 0.12 }); n.hiss(b, t, 1.3, 0.35, 900, 0.5, 'bandpass', 0.15); n.tone(b, 'sine', 900, t + 0.58, 0.05, 0.25); n.tone(b, 'sine', 1300, t + 0.63, 0.06, 0.2) }, 0.7)
    this.gasp(8.3, 1.6, -6.4, { words: ['My build!', 'It is always DNS.', 'Who did that?', 'I did not save!', 'So quiet...'].sort(() => random() - 0.5), long: 3.4, some: 4, then: 'wonder' })
  }
  back() {
    const { house } = this.s, { f } = this.q; this.out = false; for (const [w, k] of [[0, 1], [0.09, 0.2], [0.2, 1], [0.27, 0.35], [0.42, 1]]) this.after(w, () => house.power(f, k)); this.after(1.6, () => { this.lock.visible = true })
    this.sound(0.22, -0.1, (n, b, t) => { n.hiss(b, t, 0.05, 1, 1700, 0.8); n.tone(b, 'square', 80, t, 0.09, 0.7); for (const [hz, a] of [[45, 0.5], [90, 0.35], [135, 0.2]]) n.tone(b, 'sawtooth', hz, t + 0.05, 1.1, a * 0.5, { slide: 2, attack: 0.3 }); for (const [i, hz] of [523, 659, 784, 1046].entries()) n.tone(b, 'triangle', hz, t + 0.7 + i * 0.09, 0.14, 0.4) }, 0.6); this.after(0.5, () => { for (const p of this.here) if (!p.you && !p.trip) this.body(p)?.feel('joy', 2) })
    this.after(1.0, () => this.say(this.s.people.mine, this.next('off', ['Off and on again. It works.', 'Uptime: 0 seconds.', 'It was only the coffee machine.', 'Nobody write this down.']), { long: 3.4 }))
  }
  // ---- one knocks, one asks, it answers
  ask(p) {
    if (this.asked > this.t) return; this.asked = this.t + 5.4; const [say, back] = this.next('ask', ASK); this.does(p, 'poke', 1.0, { mood: 'wonder', loop: false }); if (p.you) this.gaze.to([11.0, 1.95, -5.5], { a: 0.3, b: 0.1, r: 6.0, lens: 34, wide: 1.2, long: 5.6 })
    this.sound(0.16, 0.2, (n, b, t) => { for (const w of [0.18, 0.4, 0.62]) { n.tone(b, 'sine', 96, t + w, 0.12, 0.9, { slide: 0.7 }); n.hiss(b, t + w, 0.03, 0.5, 700, 0.8) } }, 0.8); this.after(0.9, () => this.say(p, say, { tone: 'calm', long: 2.4 }))
    this.after(2.3, () => {
      this.shown = { t: 0, back }; this.sound(0.3, 0.2, (n, b, t) => { for (const [hz, a] of [[55, 0.6], [82.4, 0.4], [110, 0.35], [164.8, 0.2], [221, 0.12]]) n.tone(b, 'sine', hz, t, 2.6, a, { attack: 0.5, slide: 0.99 }) }, 1); this.after(0.7, () => this.body(p)?.feel(random() < 0.5 ? 'surprised' : 'joy', 2.2))
    })
  }
  answer(dt) {
    const a = this.shown, o = this.face; if (!a) return; a.t += dt; const k = min(1, a.t / 0.7) * min(1, max(0, 3.4 - a.t) / 0.6); if (a.t > 3.4) { this.shown = null; o.visible = false; return } o.visible = true; if (a.k !== undefined && Math.abs(a.k - k) < 0.02) return; a.k = k
    o.show((c, W, H) => { c.globalAlpha = k; const l = a.back.split('\n'), px = min(64, 250 / max(...l.map(t => t.length)) * 1.7); c.shadowColor = '#9fd4ff'; c.shadowBlur = 16; l.forEach((t, i) => word(c, t, W, 0, { y: H / 2 + (i - (l.length - 1) / 2) * px * 1.15, px, colour: '#e9f5ff', weight: 500, space: 0.14 })); c.shadowBlur = 0; c.globalAlpha = 1 })
  }
  // ---- one call, and all of them talk
  poke(p) {
    if (this.calls > this.t) return; const N = 17, fine = random() < 0.25; this.calls = this.t + 3.6; this.does(p, 'poke', 0.9, { mood: 'happy', loop: false }); let a = this.boxes[2 + floor(random() * 3) + 18]
    for (let i = 0; i < N; i++) { const b = i === N - 1 ? this.boxes[19] : this.boxes[floor(random() * 24)], from = a, w = 0.35 + i * 0.12; this.after(w, () => { this.fly('call', from, b, { high: 0.32, long: 0.17, then: () => { const bad = i === N - 1 && !fine; this.burst(b[0], b[1] + 0.05, b[2], { kind: 'star', n: bad ? 14 : 4, fast: bad ? 1.6 : 0.7, up: bad ? 1.6 : 0.6, wide: 1, long: bad ? 0.7 : 0.35, colours: bad ? ['#ff5a3a', '#ff9a5a'] : ['#9dffd0', '#ffffff'], size: bad ? 0.11 : 0.07, fall: 2 }) } }); this.sound(0.05, 0.4, (n, q, t) => { const last = i === N - 1; if (last && !fine) { n.tone(q, 'square', 130, t, 0.3, 0.8, { slide: 0.6 }); n.tone(q, 'square', 137, t, 0.3, 0.6, { slide: 0.6 }) } else n.tone(q, 'square', 420 + i * 46, t, 0.05, 0.35) }) }); a = b }
    this.after(0.5 + N * 0.12, () => { this.body(p)?.feel(fine ? 'joy' : 'surprised', 2); this.say(p, fine ? this.next('fine', ['200 OK. Do not touch it.', '17 calls to say hello.']) : this.next('bad', ['One said no. Guess which.', '503. Ask the next one.', 'Timeout. Retry. Timeout.', 'It works on the other 23.']), { long: 3 }) })
  }
  update(dt) {
    super.update(dt); this.gaze.step(dt); this.answer(dt); this.lever.rotation.x = 1.55 * this.down; const { me } = this.s.game, pulls = me.mode === 'play' && me.how instanceof Pull && me.floor === this.q.f; if (!pulls && this.down > 0) { this.down = max(0, this.down - dt * 3); if (this.out) this.back() } // (whoever leaves in the middle of it: somebody turns it on again)
  }
}
/** You, on the console, with both hands on the lever. */
class Pull {
  constructor(hall, me) { Object.assign(this, { hall, leg: 'grab', t: 0 }); me.robot.hop(-0.5); me.stage.noise?.land(me) }
  get say() { return this.leg === 'dark' ? 'Turn it on again' : null }
  press() { if (this.leg === 'dark' && this.t > 0.6) this.t = 9 }
  step(dt, me) {
    const { hall } = this; this.t += dt; const { t, leg } = this, face = a => { me.turn += wrap(a - me.turn) * (1 - exp(-dt * 11)) }; let low = 0; me.pos.set(TOP[0], me.floor * me.house.rise, TOP[2]); me.speed = me.real = 0
    if (leg === 'grab') { face(PI); me.robot.play('cheer', { speed: 0.7, fade: 0.12 }); if (t > 0.55) this.go('pull') }
    else if (leg === 'pull') { const k = min(1, t / 0.26); hall.down = k * k; low = 0.1 * sin(k * PI); me.robot.play('smack', { speed: 1.2, fade: 0.06 }); if (k >= 1) { hall.cut(); if (!hall.calm) hall.s.smacks.kick = 0.6; this.go('dark'); me.feel('surprised', 2.4) } }
    else if (leg === 'dark') { face(0.35); me.robot.play('idle', { fade: 0.2 }); if (t > 3.6) this.go('on') }
    else if (leg === 'on') { face(PI); me.robot.play('cheer', { speed: 0.8, fade: 0.12 }); const k = min(1, max(0, t - 0.4) / 0.24); hall.down = 1 - k; if (k >= 1) { hall.back(); this.go('done'); me.feel('joy', 3) } }
    else if (t > 0.5) { me.play(new Arc(me, DESK, { high: 0.45, then: () => land(me, DESK[0], DESK[2]) })); return } me.show(me.pos.y + TOP[1] - low)
  }
  go(leg) { this.leg = leg; this.t = 0 }
}
void T
