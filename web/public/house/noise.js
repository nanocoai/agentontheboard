// SPDX-License-Identifier: Apache-2.0
// What one hears in the house: not much. A soft piano plays a few bars now and then and leaves long pauses. The stove crackles,
// somebody types, cups and pages, birds by day and crickets in the evening; the lift hums while it goes. The sounds of panels,
// coins and visitors are the ones of the office (office/noise.js); the build has its own: keys, a motor, four drones, wood on wood.
import { note } from '../engine/sound.js'
import { Office } from '../office/noise.js'
const { min, max, abs, random, floor, sin } = Math, BEAT = 60 / 66, BAR = BEAT * 4
// eight bars: the chord and the bass; the tune above comes new each time, from the notes of the chord
const CHORDS = [[41, [57, 60, 64, 67]], [38, [57, 60, 65, 69]], [43, [58, 62, 65, 69]], [36, [55, 58, 64, 69]], [45, [55, 60, 64, 67]], [38, [54, 60, 62, 69]], [43, [58, 62, 65, 72]], [41, [57, 60, 65, 67]]]
const pick = l => l[floor(random() * l.length)]
export class Noise extends Office {
  constructor() { super(); this.level = 1.7; this.next = 0; this.bar = 0; this.played = 0 }
  begin() {
    const c = this.ctx, f = this.dull = c.createBiquadFilter(), g = this.band = c.createGain(), w = this.bandWet = c.createGain(); f.type = 'lowpass'; f.frequency.value = 2400; g.gain.value = 0.9; g.connect(f).connect(this.out); w.gain.value = 0.5; f.connect(w).connect(this.wet)
    this.motor = this.stream(190, 2.6); this.air = this.stream(260, 0.4, 'lowpass'); this.wind = this.stream(420, 0.5); this.fire = this.stream(320, 0.5, 'lowpass'); this.from = this.now; this.next = this.now + 2.5
  }
  // one bar of the piano, a little ahead of time: a low note, the chord one note after the other, and sometimes a tune
  play_(at) {
    const [bass, hand] = CHORDS[this.bar % 8], soft = 0.8 + random() * 0.3, key = (n, t, long, loud, pan = 0) => { const b = this.bus(loud * soft, pan, 0.6), hz = note(n), q = t + random() * 0.018; this.tone(b, 'sine', hz, q, long, 0.8, { attack: 0.006 }); this.tone(b, 'triangle', hz, q, long * 0.55, 0.13, { attack: 0.01 }); this.tone(b, 'sine', hz * 2.003, q, long * 0.4, 0.1); this.hiss(b, q, 0.012, 0.05, 1900, 0.8) }
    key(bass, at, 3.4, 0.17, -0.15); if (random() < 0.6) key(bass + 7, at + BEAT * 2, 2.2, 0.09, -0.1); const roll = pick([[0, 0.5, 1, 1.5], [0.5, 1, 1.5, 2.5], [0, 0.04, 0.08, 0.12]]); hand.forEach((n, i) => key(n, at + roll[i] * BEAT, 2.6, 0.072, i * 0.12 - 0.2))
    if (this.bar % 4 !== 3 || random() < 0.4) { const l = [...hand.slice(1), hand[1] + 12, hand[2] + 12, hand[3] + 5], times = pick([[1, 2, 3], [0.5, 1.5, 3], [1, 1.5, 2, 3.5], [2, 3]]); let n = pick(l); for (const t of times) { key(n + 12, at + t * BEAT, 2.2, 0.075, 0.22); const near = l.filter(q => abs(q - n) < 6 && q !== n); n = pick(near.length ? near : l) } }
    this.bar++
  }
  run(dt) {
    if (!this.on || this.from === undefined) return; const { s } = this, { game, launch, eye, house } = s, { me } = game, t = this.now, film = !!launch.film, inside = game.mode === 'me' && !film, f = eye.floor, roof = inside && f >= house.n, evening = document.body.dataset.hour === 'evening', set = (p, v, slow = 0.25) => p.setTargetAtTime(v, t, slow), near = inside ? 0.35 + 0.65 * eye.in : 0
    // the piano: twelve to sixteen bars, then a long rest. Never while the crane is there
    set(this.dull.frequency, inside && !roof ? 1900 : 2900, 0.6); if (film) this.next = max(this.next, t + 6); else { if (this.next < t - 1) this.next = t + 0.2; while (this.next < t + 0.4) { this.play_(this.next); this.next += BAR; if (++this.played >= 12 + floor(random() * 2) * 4) { this.played = 0; this.bar = 0; this.next += 24 + random() * 26 } } }
    // the lift, for whoever looks at it
    const { cabin } = house, v = abs(cabin.y - (this.was ?? cabin.y)) / max(dt, 1e-3), by = me.rides ? 1 : inside ? max(0, 0.6 - abs(cabin.y - f) * 0.35) : 0.12; this.was = cabin.y; this.motor(film ? 0 : min(0.03, v * 0.012) * by, 0.8 + v * 0.12); if (this.moved > 0.2 && v < 0.02 && by > 0.3) this.ding(by * 0.7); this.moved = v
    this.air(0.008, 1); this.wind(film ? 0.012 : roof || !inside ? 0.01 + 0.006 * sin(game.t * 0.5) : 0.002, 1 + 0.3 * sin(game.t * 0.7)); this.fire(film || roof ? 0 : 0.012 * near, 1)
    this.wait -= dt; if (this.wait < 0 && !film) this.wait = this.room(roof ? 'roof' : inside ? house.byFloor[f][0].kind : 'house', { near, evening, f })
  }
  // small sounds; gives back how long until the next one
  room(kind, { near = 0.5, evening = false, f = 0 } = {}) {
    const pan = random() * 1.4 - 0.7, t = this.now, l = 0.3 + 0.7 * near; if (kind === 'roof' || kind === 'house') { if (evening) { const b = this.bus(0.012, pan, 0.6), hz = 4200 + random() * 500; for (let i = 0; i < 3; i++) this.tone(b, 'sine', hz, t + i * 0.055, 0.035, 0.7, { attack: 0.01 }) } else this.bird(pan); return kind === 'roof' ? 0.9 + random() * 2.6 : 3 + random() * 6 }
    const { people } = this.s, works = people.all.filter(p => p.floor === f && p.state === 'working' && !p.trip).length, what = random(); if (works && what < min(0.6, 0.18 + works * 0.07)) { let at = t; const b = this.bus((0.035 + random() * 0.03) * l, pan, 0.3); for (let i = 0, n = 3 + floor(random() * 8); i < n; i++) { this.hiss(b, at, 0.014, 0.6, 1700 + random() * 1200, 2); this.tone(b, 'triangle', 260 + random() * 120, at, 0.018, 0.3); at += 0.08 + random() * 0.1 } return 1 + random() * 2 }
    if (what < 0.74) { const b = this.bus(0.05 * l, -0.4, 0.3); for (let i = 0, n = 1 + floor(random() * 3); i < n; i++) this.hiss(b, t + random() * 0.3, 0.012 + random() * 0.02, 0.8, 1100 + random() * 1600, 1.6); return 0.7 + random() * 2 }
    if (what < 0.84) { for (let i = 0; i < 2; i++) this.bell(2200 + random() * 700, { loud: 0.016 * l, pan: 0.3, at: t + i * 0.1, long: 0.3 }); return 2 + random() * 4 } if (what < 0.93) { this.hiss(this.bus(0.05 * l, pan, 0.3), t, 0.24, 0.5, 2800, 0.7, 'bandpass', 1.7); return 2 + random() * 3 } this.babble([1, 0.86, 1.22, 1.08][floor(random() * 4)], { loud: 0.018 * l, pan, n: 2 + floor(random() * 3) }); return 2.5 + random() * 4
  }
  // wood under the feet, a little softer than in the Tower; on the roof the boards of the garden
  // up again from something soft
  boing(me, v = 3) { if (!this.on) return; const t = this.now, b = this.bus(0.12, 0, 0.2); this.tone(b, 'sine', 120 + v * 14, t, 0.22, 0.9, { slide: 1.9 }); this.tone(b, 'triangle', 240 + v * 26, t + 0.01, 0.14, 0.3, { slide: 2.2 }); this.hiss(b, t, 0.07, 0.14, 700, 0.8) }
  step() { if (!this.on) return; const t = this.now, b = this.bus(0.05, this.foot = -(this.foot ?? 0.12), 0.25); this.tone(b, 'sine', 150 + random() * 25, t, 0.09, 0.8, { slide: 0.6 }); this.hiss(b, t, 0.03, 0.26, 1300 + random() * 300, 0.9) }
  unfold(on) { if (!this.on) return; const t = this.now; this.hiss(this.bus(0.07, 0, 0.6), t, 1.1, 0.45, on ? 420 : 900, 0.6, 'bandpass', on ? 2 : 0.5); for (let i = 0; i < 4; i++) this.mallet(note([65, 69, 72, 76][on ? i : 3 - i]), { loud: 0.045, at: t + 0.08 + i * 0.09, long: 0.8, wet: 0.6 }) }
  fly() { if (!this.on) return; this.hiss(this.bus(0.07, 0, 0.5), this.now, 0.7, 0.45, 600, 0.7, 'bandpass', 1.6) }
  // ---- the build. The log: a few keys for each line, and at the end of it two notes that say that it passed
  line(n, all) { if (!this.on) return; const t = this.now, b = this.bus(0.05, 0.1, 0.2); for (let i = 0, k = 3 + floor(random() * 3); i < k; i++) { const at = t + i * (0.045 + random() * 0.02); this.hiss(b, at, 0.014, 0.7, 1800 + random() * 1200, 2); this.tone(b, 'triangle', 250 + random() * 110, at, 0.018, 0.35) } if (n >= all - 1) for (const [i, q] of [79, 84].entries()) this.mallet(note(q), { loud: 0.09, at: t + 0.22 + i * 0.11, long: 0.7, wet: 0.5 }) }
  plank(near = 1) { if (!this.on) return; const t = this.now, b = this.bus(0.13 * near, 0.35, 0.25), hz = 300 + random() * 90; this.tone(b, 'triangle', hz, t, 0.07, 0.8, { slide: 0.86, attack: 0.002 }); this.tone(b, 'sine', hz * 2.4, t, 0.035, 0.35); this.hiss(b, t, 0.02, 0.4, 1500, 1) }
  arm() { if (!this.on) return; this.hiss(this.bus(0.06, 0, 0.6), this.now, 0.9, 0.5, 420, 0.7, 'bandpass', 2.1) }
  // something that runs for a while: it starts, sings and stops; whoever skips the show stops it (hush_)
  runs(long, loud, pan, hz, make) { const c = this.ctx, t = this.now, b = this.bus(1, pan, 0.25), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(loud, t + 0.45); g.gain.setValueAtTime(loud, t + long - 0.6); g.gain.linearRampToValueAtTime(0.0001, t + long); f.connect(g).connect(b); make(f, t, t + long + 0.05); (this.going = (this.going ?? []).filter(q => q.till > t)).push({ g, till: t + long }) }
  hush_() { if (!this.on) return; const t = this.now; for (const { g, till } of this.going ?? []) if (till > t) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, 0.08) } this.going = [] }
  crane(long) {
    if (!this.on) return; this.runs(long, 0.05, 0.35, 420, (to, t, end) => { for (const [hz, k] of [[52, 1], [78.6, 0.6], [157, 0.22]]) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'sawtooth'; g.gain.value = k; o.frequency.setValueAtTime(hz * 0.55, t); o.frequency.linearRampToValueAtTime(hz, t + 0.7); o.frequency.setValueAtTime(hz, end - 0.9); o.frequency.linearRampToValueAtTime(hz * 0.5, end); o.connect(g).connect(to); o.start(t); o.stop(end) } })
    for (let i = 0; i < 5; i++) this.hiss(this.bus(0.035, 0.4, 0.5), this.now + 0.5 + i * 0.72 + random() * 0.1, 0.05, 0.6, 2600, 5)
  }
  // four of them, never quite in tune
  drones(long) { if (!this.on) return; this.runs(long, 0.022, -0.3, 1900, (to, t, end) => { for (const hz of [203, 217, 229, 246]) { const o = this.ctx.createOscillator(), v = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(hz * 0.8, t); o.frequency.linearRampToValueAtTime(hz * 1.12, t + 0.8); o.frequency.linearRampToValueAtTime(hz, end); v.frequency.value = 4.5 + random() * 3; g.gain.value = 5; v.connect(g).connect(o.frequency); o.connect(to); for (const q of [o, v]) { q.start(t); q.stop(end) } } }) }
  wings() { if (!this.on) return; const t = this.now; for (let i = 0; i < 16; i++) this.hiss(this.bus(0.075 * (1 - i / 20), -0.3 + i * 0.05, 0.4), t + i * 0.052 + random() * 0.02, 0.035, 0.6, 1500 + i * 70, 1.1); this.bird(-0.2); setTimeout(() => this.on && this.bird(0.3), 260) }
  lever() { if (!this.on) return; const t = this.now, b = this.bus(0.12, 0.1, 0.2); this.hiss(b, t, 0.03, 0.8, 2100, 2.4); this.tone(b, 'triangle', 190, t + 0.015, 0.07, 0.8, { slide: 0.7 }); this.tone(b, 'sine', 640, t + 0.02, 0.14, 0.2) }
  // wood on wood, at one corner only
  tock() { if (!this.on) return; const t = this.now, b = this.bus(0.3, -0.35, 0.5); this.tone(b, 'triangle', 210, t, 0.16, 0.8, { slide: 0.62, attack: 0.002 }); this.tone(b, 'sine', 480, t, 0.07, 0.4); this.thump(92, 0.34, 0.24, -0.3); this.hiss(b, t, 0.05, 0.4, 900, 0.9) }
  creak() { if (!this.on) return; const t = this.now; for (let i = 0; i < 9; i++) this.tone(this.bus(0.05, 0.1, 0.4), 'sawtooth', 128 + i * 13 + random() * 9, t + i * (0.05 + random() * 0.016), 0.034, 0.5, { attack: 0.003, slide: 1.2 }) }
  // a flute that slides down, and a small robot that says what it thinks of it
  falls(long) { if (!this.on) return; const t = this.now; this.tone(this.bus(0.075, 0.2, 0.5), 'sine', 1250, t + 0.06, long, 0.8, { slide: 0.24, attack: 0.05 }); this.voice(620, { at: t, long: 0.16, loud: 0.13, pan: 0.2, kind: 2 }); this.voice(780, { at: t + 0.17, long: long * 0.75, loud: 0.1, pan: 0.2, kind: 0 }) }
  thump_(k) { if (!this.on) return; const t = this.now; this.thump(66, 0.9, 0.62 * k); this.thump(118, 0.24, 0.34 * k); this.hiss(this.bus(0.2 * k, 0, 0.6), t, 0.8, 0.7, 760, 0.5, 'lowpass', 0.3); for (let i = 0; i < 11; i++) setTimeout(() => this.on && this.glass(0.045 * k * (1 - i / 13)), 90 + i * 48 + random() * 40) }
  oops() { if (!this.on) return; this.tone(this.bus(0.07, -0.3, 0.4), 'sawtooth', 240, this.now, 0.36, 0.4, { slide: 2.1, attack: 0.03 }); this.voice(520, { at: this.now + 0.1, long: 0.14, loud: 0.12, pan: -0.2, kind: 1 }) }
  lamp(k) { if (!this.on) return; const t = this.now, n = [65, 69, 72, 76, 77, 81][k % 6], p = k * 0.24 - 0.6; this.hiss(this.bus(0.1, p, 0.2), t, 0.016, 0.8, 2700, 2); this.mallet(note(n + 12), { loud: 0.1, at: t + 0.02, long: 1.3, pan: p, wet: 0.6 }) }
  // a finger on a shoulder: two soft taps and a small bell
  nudge(at) { if (!this.on) return; const q = this.at(at.x, at.y + 1, at.z, 5), t = this.now; for (const d of [0, 0.16]) this.tone(this.bus(0.16 * q.loud, q.pan, 0.3), 'sine', 250, t + d, 0.07, 0.8, { slide: 0.7, attack: 0.003 }); this.bell(note(81), { loud: 0.07 * q.loud, at: t + 0.34, pan: q.pan, long: 1.2 }) }
  ui(name, more) {
    if (name === 'plank') return this.plank(); if (name === 'nudge') return this.nudge(this.s.game.me.pos); if (name === 'full') { this.plank(); if (this.on) [65, 69, 72, 77].forEach((n, i) => this.mallet(note(n + 12), { loud: 0.11, at: this.now + i * 0.085, long: 0.9, wet: 0.5 })); return } if (name === 'launch') { this.lever(); return } if (name === 'land') { if (this.on) this.fanfare(this.s.camera.position) ; return } super.ui(name, more)
  }
}
