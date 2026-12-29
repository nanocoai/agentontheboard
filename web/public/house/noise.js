// SPDX-License-Identifier: Apache-2.0
// What one hears in the house: not much. A soft piano plays a few bars now and then and leaves long pauses. The stove crackles,
// somebody types, cups and pages, birds by day and crickets in the evening; the lift hums while it goes. The sounds of panels,
// coins, visitors and of the flight are the ones of the office (office/noise.js).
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
    const roar = this.roarGain = c.createGain(), low = this.roarLow = c.createBiquadFilter(), n = c.createBufferSource(); roar.gain.value = 0; low.type = 'lowpass'; low.frequency.value = 200; low.Q.value = 0.4; n.buffer = this.noise; n.loop = true; n.connect(low); n.start(); low.connect(roar); roar.connect(this.out)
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
    if (!this.on || !this.from) return; const { s } = this, { game, launch, eye, house } = s, { me } = game, t = this.now, film = !!launch.film, shot = film ? launch.film[launch.i] : '', inside = game.mode === 'me' && !film, f = eye.floor, roof = inside && f >= house.n, evening = document.body.dataset.hour === 'evening', set = (p, v, slow = 0.25) => p.setTargetAtTime(v, t, slow), near = inside ? 0.35 + 0.65 * eye.in : 0
    // the piano: twelve to sixteen bars, then a long rest. Never during the flight
    set(this.dull.frequency, inside && !roof ? 1900 : 2900, 0.6); if (film) this.next = max(this.next, t + 6); else { if (this.next < t - 1) this.next = t + 0.2; while (this.next < t + 0.4) { this.play_(this.next); this.next += BAR; if (++this.played >= 12 + floor(random() * 2) * 4) { this.played = 0; this.bar = 0; this.next += 24 + random() * 26 } } }
    // the engines
    const out = ['fire', 'dive'].includes(shot), burn = max(launch.burn, launch.comes !== undefined && house.seen?.includes(house.n) ? 0.35 : 0), far = shot === 'fire' ? 1 / (1 + (launch.H / 160) ** 2) : 1; set(this.roarGain.gain, burn * (out ? 0.15 : shot === 'climb' ? 0.07 : 0.05) * (0.35 + 0.65 * far), 0.14); set(this.roarLow.frequency, out ? 220 + 900 * burn * far : 200, 0.15)
    // the lift, for whoever looks at it
    const { cabin } = house, v = abs(cabin.y - (this.was ?? cabin.y)) / max(dt, 1e-3), by = me.rides ? 1 : inside ? max(0, 0.6 - abs(cabin.y - f) * 0.35) : 0.12; this.was = cabin.y; this.motor(film ? 0 : min(0.03, v * 0.012) * by, 0.8 + v * 0.12); if (this.moved > 0.2 && v < 0.02 && by > 0.3) this.ding(by * 0.7); this.moved = v
    this.air(film ? shot === 'climb' ? 0.02 : 0.004 : 0.008, 1); this.wind(film ? shot === 'climb' ? 0.05 + 0.1 * (s.journey?.speed ?? 0) ** 2 : 0 : roof || !inside ? 0.01 + 0.006 * sin(game.t * 0.5) : 0.002, 1 + 0.3 * sin(game.t * 0.7)); this.fire(film || roof ? 0 : 0.012 * near, 1)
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
  step() { if (!this.on) return; const t = this.now, b = this.bus(0.05, this.foot = -(this.foot ?? 0.12), 0.25); this.tone(b, 'sine', 150 + random() * 25, t, 0.09, 0.8, { slide: 0.6 }); this.hiss(b, t, 0.03, 0.26, 1300 + random() * 300, 0.9) }
  unfold(on) { if (!this.on) return; const t = this.now; this.hiss(this.bus(0.07, 0, 0.6), t, 1.1, 0.45, on ? 420 : 900, 0.6, 'bandpass', on ? 2 : 0.5); for (let i = 0; i < 4; i++) this.mallet(note([65, 69, 72, 76][on ? i : 3 - i]), { loud: 0.045, at: t + 0.08 + i * 0.09, long: 0.8, wet: 0.6 }) }
  fly() { if (!this.on) return; this.hiss(this.bus(0.07, 0, 0.5), this.now, 0.7, 0.45, 600, 0.7, 'bandpass', 1.6) }
}
