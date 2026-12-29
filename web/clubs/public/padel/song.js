// SPDX-License-Identifier: Apache-2.0
// The sound of the club: rackets, glass, a crowd of small robots, the sea, a warm night tune that grows with the rally, and
// the voice of the whale. Everything is made here, nothing is loaded.
import { note, Sound } from '../engine/sound.js'
const { PI, random, min, max, sin, exp, abs, floor } = Math, R = (a, b) => a + (b - a) * random()
//               D minor 9        B flat maj 9      F maj 9          C 6/9
const NIGHT = [[38, 53, 57, 60, 64], [34, 53, 57, 60, 62], [41, 52, 57, 60, 67], [36, 52, 55, 62, 69]], SKY = [[38, 57, 62, 66, 69], [35, 54, 62, 66, 71], [43, 55, 62, 66, 71], [40, 55, 59, 64, 69]]
const RIFF = [[0, 3], [3, 4], [6, 2], [8, 3], [11, 4], [14, 5]], SCALE = [62, 64, 66, 69, 71, 74, 76, 78, 81].map(note)
export class Song extends Sound {
  constructor() { super(); this.near = 1; this.heat = 0; this.full = 1; this.mode = 'night'; this.level = 0.8 }
  prepare() {
    if (this.clap) return; super.prepare(); const c = this.ctx; if (!c) return; const rate = c.sampleRate, make = (long, fill) => { const n = floor(rate * long), b = c.createBuffer(2, n, rate), l = b.getChannelData(0), r = b.getChannelData(1); fill(l, r, n); let top = 0; for (let i = 0; i < n; i += 7) top = max(top, abs(l[i]), abs(r[i])); for (let i = 0; i < n; i++) { l[i] *= 0.9 / top; r[i] *= 0.9 / top } return b }
    // hands of robots: hollow clicks, no two the same
    this.clap = make(3.2, (l, r, n) => { for (let k = 0; k < 170; k++) { const at = floor((0.05 + 3.0 * (random() ** 1.25)) * rate), hz = R(900, 2100), pan = random(), a = R(0.3, 1) * (1 - at / n) ** 0.8, long = floor(0.03 * rate), w = 2 * PI * hz / rate; let x = 0, v = 0; for (let i = 0; i < long && at + i < n; i++) { v += (random() * 2 - 1) * exp(-i / rate * 420) - x * w * w - v * 0.09; x += v; const y = x * w * exp(-i / rate * 110) * a; l[at + i] += y * (1 - pan); r[at + i] += y * pan } } })
    // many small voices at once. glide: how each one moves
    const choir = (long, voices, base, glide, open) => make(long, (l, r, n) => { for (let k = 0; k < voices; k++) { const hz = base * 2 ** (R(-0.5, 0.9)), pan = random(), late = R(0, 0.3), a = R(0.5, 1), f1 = 2 * PI * R(...open[0]) / rate, f2 = 2 * PI * R(...open[1]) / rate; let ph = random(), x1 = 0, v1 = 0, x2 = 0, v2 = 0; for (let i = 0; i < n; i++) { const t = i / rate - late; if (t < 0) continue; const u = t / (long - late), e = min(1, t / 0.09) * (1 - u) ** 1.4; if (e < 1e-4) break; ph += hz * glide(u, k) * (1 + 0.012 * sin(t * 38 + k)) / rate; ph -= floor(ph); const s = (ph * 2 - 1) * 0.4; v1 += (s - x1) * f1 * f1 - v1 * f1 * 0.16; x1 += v1; v2 += (s - x2) * f2 * f2 - v2 * f2 * 0.12; x2 += v2; const y = (x1 + x2 * 0.55) * e * a; l[i] += y * (1 - pan * 0.8); r[i] += y * (0.2 + pan * 0.8) } } })
    this.cheer = choir(2.3, 15, 300, (u, k) => 1 + 0.35 * sin(min(1, u * 3) * PI * 0.5) - 0.3 * u + 0.05 * sin(u * 20 + k), [[640, 900], [1200, 1700]]); this.ooh = choir(1.5, 12, 270, u => 0.9 + 0.35 * sin(u * PI), [[330, 440], [760, 980]]); this.aww = choir(1.7, 10, 290, u => 1.12 - 0.42 * u, [[520, 640], [900, 1150]])
    // thunder: a crack, then a long uneven roll
    this.thunder = make(3.6, (l, r, n) => { let a = 0, b = 0, c1 = 0, c2 = 0; for (let i = 0; i < n; i++) { const t = i / rate, w = random() * 2 - 1, w2 = random() * 2 - 1, roll = exp(-t * 1.25) * (0.5 + 0.5 * sin(t * 9 + 3 * sin(t * 4.1))) + exp(-t * 6); a += (w - a) * 0.03; b += (a - b) * 0.05; c1 += (w2 - c1) * 0.028; c2 += (c1 - c2) * 0.05; const crack = w * exp(-t * 34) * 0.4 + (random() < 0.02 ? w * exp(-t * 9) * 0.5 : 0); l[i] = b * roll * 3.4 + crack; r[i] = c2 * roll * 3.4 + crack * 0.8 } })
  }
  // everything that f sounds comes from further away: k, 0 to 1
  from(k, f) { this.near = k; f(); this.near = 1 }
  bus(loud, pan, wet) { return super.bus(loud * this.near, pan, wet) }
  play(buffer, { loud = 0.3, rate = 1, pan = 0, wet = 0.3, at = 0 } = {}) { if (!this.on || !buffer) return; const s = this.ctx.createBufferSource(), b = this.bus(loud, pan, wet); s.buffer = buffer; s.playbackRate.value = rate; s.connect(b); s.start(max(this.now, at)); return b }
  begin() { this.sea = this.stream(210, 0.5, 'lowpass'); this.wash = this.stream(640, 0.7); this.air = this.stream(420, 1.4); this.comet = this.stream(1500, 2.6); this.crowd = this.stream(520, 1.1); this.at = this.now + 0.25; this.step16 = 0 }
  // ---- the game
  swish(k = 1) { if (!this.on) return; const b = this.bus(0.17 * k, 0, 0.1); this.hiss(b, this.now, 0.16, 0.9, 700, 1.1, 'bandpass', 2.6) }
  // the racket: foam and carbon, a dry warm "tock"; harder: deeper and brighter at once
  hit(power, { pan = 0, mine = false, perfect = false, smash = false } = {}) {
    if (!this.on) return; const t = this.now, k = mine ? 1 : 0.55, b = this.bus(0.62 * k, pan, 0.16), up = 1 + power * 0.12
    this.tone(b, 'sine', 235 * up, t, 0.11, 0.95, { bend: 0.75, slide: 0.72 }); this.tone(b, 'triangle', 540 * up, t, 0.05, 0.5, { slide: 0.8 }); this.tone(b, 'sine', 1180 * up, t, 0.028, 0.28); this.hiss(b, t, 0.022, 0.75, 2100, 0.8); this.tone(b, 'sine', 92, t, 0.1 + power * 0.12, 0.25 + power * 0.7, { slide: 0.55 })
    if (perfect) { const n = [74, 78, 81, 86].map(note), q = n[floor(min(0.99, this.heat) * 4)]; this.bell(q, { loud: 0.075, long: 1.6 }); this.bell(q * 1.5, { loud: 0.04, at: t + 0.05, long: 1.3 }) }
    if (smash) { this.play(this.thunder, { loud: 0.55 * k, rate: 1.05, pan, wet: 0.5 }); this.hiss(b, t, 0.16, 0.85, 3400, 0.5, 'highpass', 0.6); this.tone(b, 'sine', 58, t, 0.5, 1, { slide: 0.5 }) }
  }
  // a ball that hops on somebody's racket, not far away
  tock(k = 1, pan = 0) { if (!this.on) return; const t = this.now, b = this.bus(0.16 * k, pan, 0.2); this.tone(b, 'sine', 268, t, 0.09, 0.9, { bend: 0.6, slide: 0.74 }); this.tone(b, 'triangle', 610, t, 0.04, 0.4, { slide: 0.8 }); this.hiss(b, t, 0.016, 0.5, 2300, 0.8) }
  floor(v, pan = 0) { if (!this.on) return; const t = this.now, b = this.bus(0.05 + min(12, v) * 0.028, pan, 0.22); this.tone(b, 'sine', 410 + v * 9, t, 0.075, 0.9, { bend: 0.3, slide: 0.78 }); this.tone(b, 'sine', 1240, t, 0.05, 0.14); this.hiss(b, t, 0.014, 0.4, 2600, 0.9) }
  glass(v, pan = 0) { if (!this.on) return; const t = this.now, b = this.bus(0.05 + min(16, v) * 0.024, pan, 0.55); for (const [m, a, l] of [[1, 0.9, 0.26], [1.72, 0.4, 0.34], [2.9, 0.22, 0.42], [4.55, 0.1, 0.3]]) this.tone(b, 'sine', 176 * m * R(0.985, 1.015), t, l, a); this.tone(b, 'sine', 84, t, 0.12, 0.8, { slide: 0.7 }); this.hiss(b, t, 0.02, 0.4, 1700, 0.7) }
  mesh(v, pan = 0) { if (!this.on) return; const t = this.now, b = this.bus(0.055 + min(16, v) * 0.021, pan, 0.3); for (let i = 0; i < 7; i++) { const at = t + i * 0.028 + random() * 0.012, a = 0.75 ** i; this.hiss(b, at, 0.035, 0.6 * a, R(3200, 5600), 3); this.tone(b, 'triangle', R(1500, 2600), at, 0.05, 0.16 * a) } }
  net(v) { if (!this.on) return; const b = this.bus(0.2 + min(12, v) * 0.034, 0, 0.15); this.hiss(b, this.now, 0.17, 0.9, 420, 0.7, 'bandpass', 0.5); this.hiss(b, this.now, 0.08, 0.25, 2400, 0.8) }
  cord() { this.mallet(note(81), { loud: 0.09, long: 0.4 }); this.net(5) }
  squeak(k = 1) { if (!this.on) return; const hz = R(820, 1150), b = this.bus(0.034 * k, R(-0.3, 0.3), 0.25); this.tone(b, 'triangle', hz, this.now, R(0.05, 0.09), 0.8, { attack: 0.012, slide: R(1.15, 1.5) }) }
  land(v) { if (!this.on) return; const b = this.bus(0.1 + v * 0.055, 0, 0.3); this.tone(b, 'sine', 120, this.now, 0.16, 1, { slide: 0.5 }); this.hiss(b, this.now, 0.05, 0.3, 900, 0.8) }
  joy(k, happy = true) { this.play(this.clap, { loud: 0.2 + 0.4 * k, rate: R(0.94, 1.08) }); if (happy) this.play(this.cheer, { loud: 0.1 + 0.3 * k, rate: R(0.94, 1.1), wet: 0.5 }) }
  wonder(k = 0.5) { this.play(this.ooh, { loud: 0.28 * k, rate: R(0.92, 1.12), wet: 0.5 }) }
  pity(k = 0.5) { this.play(this.aww, { loud: 0.24 * k, rate: R(0.95, 1.08), wet: 0.5 }) }
  point(mine) { if (!this.on) return; const t = this.now; (mine ? [69, 74, 78] : [69, 65, 62]).forEach((n, i) => this.mallet(note(n), { loud: 0.16, at: t + 0.12 + i * 0.09, long: 1.2, wet: 0.5 })) }
  tick(k = 1) { this.mallet(note(93), { loud: 0.05 * k, long: 0.12, wet: 0.1 }) }
  // ---- the great moments
  rush(loud, long, from, to) { if (!this.on) return; const t = this.now, b = this.bus(loud, 0, 0.8); this.hiss(b, t, long, 0.9, from, 0.4, 'lowpass', to); this.hiss(b, t + 0.04, long * 0.7, 0.4, from * 3, 0.5, 'bandpass', to); this.tone(b, 'sine', 62, t, long * 0.6, 1, { attack: 0.02, slide: 0.55 }) }
  blow(k = 1) { if (!this.on) return; const t = this.now, b = this.bus(0.3 * k, 0, 0.9); this.hiss(b, t, 1.7, 0.9, 1300, 0.6, 'bandpass', 0.45); this.hiss(b, t, 0.8, 0.5, 3600, 0.5, 'bandpass', 0.6) }
  whale(near) { if (!this.on) return; const t = this.now + 0.1, b = this.bus(0.24 * near, 0, 1.3); for (const [at, hz, to, long, a] of [[0, 92, 1.9, 1.7, 1], [1.45, 176, 0.62, 2.1, 0.9], [3.2, 110, 1.5, 2.2, 0.7]]) { this.tone(b, 'sine', hz, t + at, long, 0.9 * a, { attack: 0.5, slide: to }); this.tone(b, 'triangle', hz * 2.01, t + at, long, 0.22 * a, { attack: 0.6, slide: to }); this.tone(b, 'sine', hz * 3.02, t + at + 0.05, long * 0.9, 0.1 * a, { attack: 0.7, slide: to * 1.02 }) } }
  rumble(long, k = 1) { if (!this.on) return; const t = this.now, b = this.bus(0.6 * k, 0, 0.3); this.hiss(b, t, long, 1, 90, 0.6, 'lowpass', 1.4); this.tone(b, 'sine', 34, t, long, 0.9, { attack: long * 0.5, slide: 1.3 }) }
  heart() { if (!this.on) return; const t = this.now, b = this.bus(0.4, 0, 0.1); this.tone(b, 'sine', 62, t, 0.16, 1, { slide: 0.6 }); this.tone(b, 'sine', 54, t + 0.19, 0.2, 0.7, { slide: 0.6 }) }
  glory() { if (!this.on) return; this.pad([38, 50, 57, 62, 66, 69].map(note), { loud: 0.06, long: 6, bright: 3000 }); this.sparkle(SCALE.map(h => h * 2), { loud: 0.055, n: 18, gap: 0.1 }) }
  cup() { if (!this.on) return; const t = this.now; [[62, 0], [66, 0.16], [69, 0.32], [74, 0.48], [69, 0.8], [74, 0.96]].forEach(([n, d]) => { this.mallet(note(n + 12), { loud: 0.2, at: t + d, long: 1.6, wet: 0.7 }); this.bell(note(n + 12), { loud: 0.06, at: t + d, long: 2.2 }) }); this.pad([50, 57, 62, 66, 74].map(note), { loud: 0.05, long: 4.5, bright: 2600 }) }
  // ---- lights that fly into the heart: each one a step higher, a small splash of glass, and the heart takes it
  wisp(k, pan = 0) { if (!this.on) return; const n = [62, 66, 69, 74, 78, 81][k % 6]; this.sparkle([n, n + 7, n + 12].map(note), { loud: 0.05, n: 5, pan, gap: 0.07 }); this.hiss(this.bus(0.05, pan, 0.6), this.now, 1.2, 0.8, 900, 1.4, 'bandpass', 3) }
  dip(pan = 0) { if (!this.on) return; const t = this.now, b = this.bus(0.09, pan, 0.8); this.tone(b, 'sine', 820, t, 0.2, 0.8, { slide: 0.45 }); this.tone(b, 'sine', 1420, t + 0.04, 0.3, 0.4, { slide: 0.6 }); this.hiss(b, t, 0.12, 0.3, 2600, 0.8) }
  taken(more) { this.heart(); this.bell(note(more ? 86 : 74), { loud: more ? 0.045 : 0.09, long: 2.2 }); if (!more) { this.bell(note(81), { loud: 0.05, long: 2.6 }); this.pad([50, 57, 66].map(note), { loud: 0.022, long: 2.6, bright: 900 }) } }
  // the ship's bell: brass, struck once. Its tones do not fit together quite, that is what makes it a bell
  brass(k = 1, at = 0) { if (!this.on) return; const t = max(this.now, at), b = this.bus(0.24 * k, 0, 1.1), hz = 587; for (const [m, a, l] of [[0.5, 0.35, 5.2], [1, 0.8, 4.6], [1.003, 0.4, 4.2], [1.19, 0.42, 3.2], [1.51, 0.3, 2.6], [2.0, 0.55, 2.8], [2.52, 0.2, 1.5], [3.01, 0.24, 1.2], [4.17, 0.16, 0.7], [5.43, 0.1, 0.4]]) this.tone(b, 'sine', hz * m, t, l, a, { attack: 0.003 }); this.hiss(b, t, 0.03, 0.9, 3600, 0.7); this.tone(b, 'triangle', 196, t, 0.09, 0.5, { slide: 0.6 }) }
  // the music of the journey, in four steps: the heart in the dark, out of the sea, over the clouds, and there it is
  voyage(k) { if (!this.on) return; const t = this.now, [list, long, bright, tune] = [[[38, 45, 50, 53, 57], 4.8, 700, []], [[34, 46, 53, 58, 62, 65], 7, 1900, [[0.1, 62], [0.75, 65], [1.4, 70], [2.05, 74], [3.2, 77]]], [[43, 50, 55, 59, 62, 67, 71], 5.4, 2600, [[0.5, 74], [0.95, 79], [1.4, 83], [2.1, 86]]], [[38, 50, 57, 62, 66, 69, 74, 78], 10, 3000, [[0.3, 74], [1.1, 78], [1.9, 81], [2.7, 86], [3.5, 90]]]][k]; this.pad(list.map(note), { loud: 0.05 + 0.012 * k, long, bright }); for (const [at, n] of tune) { this.mallet(note(n), { loud: 0.13, at: t + at, long: 1.8, wet: 0.9 }); this.bell(note(n + 12), { loud: 0.035, at: t + at, long: 2.4 }) } }
  // faster and faster
  ascend(long) { if (!this.on) return; const t = this.now, b = this.bus(0.4, 0, 0.7); this.hiss(b, t, long, 0.9, 240, 0.5, 'lowpass', 26); for (const [m, a] of [[1, 0.5], [1.5, 0.35], [2.01, 0.3], [3.01, 0.16]]) this.tone(b, 'sine', 110 * m, t, long, a, { attack: long * 0.75, slide: 4 }); for (let i = 0; i < 26; i++) this.mallet(note(62 + (i * 5) % 36), { loud: 0.02 + i * 0.002, at: t + long * (1 - (1 - i / 26) ** 0.6 * 1) * 0.98, long: 0.3, wet: 0.8 }) }
  // the ball of glass with the new place in it has come down
  landed() { if (!this.on) return; const t = this.now; for (const [i, n] of [86, 93, 98].entries()) this.bell(note(n), { loud: 0.055 - i * 0.012, at: t + i * 0.09, long: 2.6 }) }
  // a coin that I catch is one note of the tune
  caught(n, last) { if (!this.on) return; this.bell(note(n + 12), { loud: 0.085, long: 1.2 }); this.mallet(note(n), { loud: 0.12, long: 0.8, wet: 0.6 }); if (last) { this.pad([50, 57, 62, 66, 69, 74].map(note), { loud: 0.045, long: 3.4, bright: 2600 }); this.joy(0.7, true) } }
  // ---- what the panels ask for by name
  say(name) { this.voices[name]?.() }
  swoosh(k = 1) { if (!this.on) return; const b = this.bus(0.11 * k, 0, 0.35); this.hiss(b, this.now, 0.5, 0.9, 420, 0.9, 'bandpass', 3.2) }
  voices = {
    tap: () => this.mallet(note(79), { loud: 0.055, long: 0.14, wet: 0.15 }), tick: () => this.tick(0.8), pick: () => { this.mallet(note(76), { loud: 0.06, long: 0.2 }); this.mallet(note(83), { loud: 0.05, at: this.now + 0.05, long: 0.24 }) },
    open: () => { this.swoosh(0.6); this.mallet(note(74), { loud: 0.05, long: 0.3 }) }, close: () => { if (this.on) this.hiss(this.bus(0.055, 0, 0.3), this.now, 0.3, 0.9, 1100, 0.9, 'bandpass', 0.4) }, coin: () => { this.bell(note(88), { loud: 0.07, long: 0.5 }); this.bell(note(93), { loud: 0.08, at: this.now + 0.075, long: 1.1 }) },
    buy: () => { const t = this.now; [81, 86, 90, 93, 98].forEach((n, i) => this.bell(note(n), { loud: 0.055, at: t + i * 0.065, long: 1.2 })); this.pad([50, 57, 62, 66].map(note), { loud: 0.03, long: 1.8, bright: 1800 }) }, wear: () => { if (!this.on) return; this.hiss(this.bus(0.12, 0, 0.2), this.now, 0.16, 0.8, 1900, 0.7, 'bandpass', 0.6); this.pop({ loud: 0.12, hz: 540 }) },
    done: () => { const t = this.now; [74, 78, 81, 86].forEach((n, i) => this.mallet(note(n), { loud: 0.12, at: t + i * 0.085, long: 1.2, wet: 0.5 })) }, mine: () => { const t = this.now; [78, 81, 86].forEach((n, i) => this.bell(note(n), { loud: 0.06, at: t + i * 0.08, long: 1.5 })) }, spark: () => this.sparkle(SCALE.map(h => h * 2), { loud: 0.05, n: 6, gap: 0.05 }),
    // (there is no "bell": when somebody rings it, the bell of the club itself sounds.) The tank is full: the bell far away, and it goes up. The club has landed
    beat: () => this.mallet(note(69), { loud: 0.09, long: 0.5 }), full: () => { const t = this.now; [62, 66, 69, 74, 78, 81].forEach((n, i) => this.mallet(note(n), { loud: 0.12, at: t + i * 0.09, long: 1.4, wet: 0.6 })); this.pad([50, 57, 62, 66, 69].map(note), { loud: 0.04, long: 3.4, bright: 2200 }); this.brass(0.4, t + 0.6) }, land: () => { this.pad([50, 57, 62, 66, 69, 74].map(note), { loud: 0.045, long: 4, bright: 2800 }); this.sparkle(SCALE.map(h => h * 2), { loud: 0.05, n: 10, gap: 0.07 }) }, clap: () => this.play(this.clap, { loud: 0.3, rate: 1.05 }),
    error: () => { const t = this.now; this.mallet(note(62), { loud: 0.09, long: 0.3 }); this.mallet(note(58), { loud: 0.09, at: t + 0.12, long: 0.4 }) }, stamp: () => { if (!this.on) return; const t = this.now, b = this.bus(0.3, 0, 0.2); this.tone(b, 'sine', 110, t, 0.12, 1, { slide: 0.5 }); this.hiss(b, t, 0.05, 0.5, 900, 0.8) }, paper: () => { if (this.on) this.hiss(this.bus(0.09, 0, 0.2), this.now, 0.22, 0.8, 3200, 0.7, 'bandpass', 0.7) },
    photo: () => { if (!this.on) return; const t = this.now, b = this.bus(0.16, 0, 0.1); this.hiss(b, t, 0.02, 0.9, 2600, 0.8); this.hiss(b, t + 0.09, 0.03, 0.8, 1700, 0.8) }, hold: () => { if (this.on) this.tone(this.bus(0.05, 0, 0.4), 'sine', 220, this.now, 0.95, 0.8, { attack: 0.3, slide: 2 }) }
  }
  // ---- the wild things
  // the whale announces itself: a short horn, and a small turn for each thing that comes
  call(kind) { if (!this.on) return; const t = this.now, b = this.bus(0.3, 0, 1), [a, z] = { jelly: [146, 1.5], two: [174, 2], roll: [98, 0.66], breath: [123, 1.33] }[kind] ?? [130, 1.5]; for (const [m, k] of [[1, 0.9], [2.01, a < 130 ? 0.7 : 0.35], [3.02, a < 130 ? 0.4 : 0.18]]) { this.tone(b, 'sine', a * m, t, 0.5, k, { attack: 0.06 }); this.tone(b, 'sine', a * z * m, t + 0.42, 0.9, k, { attack: 0.08, slide: 0.97 }) } }
  groan() { if (!this.on) return; const t = this.now, b = this.bus(0.42, 0, 0.8); this.tone(b, 'sine', 52, t, 3.4, 1, { attack: 0.9, slide: 1.5 }); this.tone(b, 'triangle', 78, t + 0.3, 2.8, 0.5, { attack: 0.8, slide: 0.7 }); this.tone(b, 'triangle', 233, t + 0.4, 2.4, 0.2, { attack: 0.7, slide: 0.72 }); this.tone(b, 'sine', 311, t + 0.7, 1.9, 0.14, { attack: 0.6, slide: 1.25 }); this.hiss(b, t, 3.2, 0.7, 120, 0.8, 'lowpass', 1.8); for (let i = 0; i < 9; i++) this.hiss(b, t + 0.5 + i * 0.29 + random() * 0.12, 0.09, 1.3, R(260, 760), 9) }
  // water that runs from one side to the other
  swash(side) { if (!this.on) return; const t = this.now, b = this.bus(0.34, side * 0.6, 0.6); this.hiss(b, t, 2.4, 0.8, 480, 0.5, 'lowpass', 3.4); this.hiss(b, t + 0.35, 1.7, 0.5, 2600, 0.5, 'bandpass', 0.6); this.tone(b, 'sine', 58, t, 1.6, 0.6, { attack: 0.3, slide: 0.7 }) }
  plop() { if (!this.on) return; const t = this.now, b = this.bus(0.34, 0, 0.6); this.tone(b, 'sine', 210, t, 0.2, 1, { slide: 0.4 }); this.tone(b, 'sine', 330, t + 0.06, 0.24, 0.7, { slide: 2.3 }); this.hiss(b, t, 0.4, 0.4, 900, 0.7, 'bandpass', 2.2) }
  // the jellyfish: a deep drum of soft skin that goes on trembling
  boing(v, pan = 0) { if (!this.on) return; const t = this.now, b = this.bus(0.24 + min(16, v) * 0.016, pan, 0.5); for (let i = 0; i < 6; i++) this.tone(b, 'sine', 118 * (1 + 0.16 * (i % 2)), t + i * 0.07, 0.2, 0.95 * 0.68 ** i, { bend: i ? 0.12 : 0.5, slide: 0.86 }); this.tone(b, 'triangle', 236, t, 0.14, 0.4, { slide: 0.6 }); this.hiss(b, t, 0.09, 0.4, 520, 1.2); for (const [i, n] of [81, 86, 90].entries()) this.bell(note(n), { loud: 0.03, at: t + 0.05 + i * 0.06, long: 1.1, pan }) }
  second() { if (!this.on) return; this.sparkle(SCALE.map(h => h * 2), { loud: 0.09, n: 8, gap: 0.035, up: false }); this.hiss(this.bus(0.42, 0, 0.5), this.now, 0.4, 0.8, 1600, 0.7, 'bandpass', 0.4) }
  bubble() { this.pop({ loud: 0.12, pan: R(-0.8, 0.8), hz: R(420, 1400) }) }
  bubbles() { if (!this.on) return; const t = this.now, b = this.bus(0.25, 0, 0.6); for (let i = 0; i < 26; i++) { const at = t + (random() ** 1.6) * 1.5; this.tone(b, 'sine', R(300, 1100), at, R(0.05, 0.12), 0.5, { slide: R(1.6, 2.6), attack: 0.008 }) } }
  // fire
  burn(k = 1) { if (!this.on) return; const t = this.now, b = this.bus(0.5 * k, 0, 0.45); this.hiss(b, t, 0.7, 1, 460, 0.6, 'lowpass', 5); this.hiss(b, t + 0.03, 0.5, 0.9, 2200, 0.6, 'bandpass', 0.5); this.tone(b, 'sine', 74, t, 0.5, 1, { slide: 0.5 }); for (let i = 0; i < 14; i++) this.hiss(b, t + 0.12 + random() * 0.7, 0.014, 1.1, R(1800, 5200), 1.5) }
  // somebody flies far away and falls: a whistle that sinks
  fling(me) { if (!this.on) return; const t = this.now + 0.12, b = this.bus(me ? 0.15 : 0.1, 0, 0.6); this.tone(b, 'sine', 640, t, 0.32, 0.8, { attack: 0.03, slide: 1.9 }); this.tone(b, 'sine', 1210, t + 0.32, 1.25, 1, { attack: 0.03, slide: 0.2 }); this.tone(b, 'triangle', 1210, t + 0.32, 1.25, 0.18, { attack: 0.03, slide: 0.2 }) }
  spit() { if (!this.on) return; const t = this.now, b = this.bus(0.3, 0, 0.6); this.tone(b, 'sine', 90, t, 0.22, 1, { slide: 3.4 }); this.tone(b, 'sine', 320, t + 0.12, 0.8, 0.35, { attack: 0.04, slide: 3 }); this.hiss(b, t, 1.2, 0.8, 700, 0.6, 'bandpass', 2.4) }
  plunge(pan = 0) { if (!this.on) return; const t = this.now, b = this.bus(0.5, pan, 0.8); this.tone(b, 'sine', 150, t, 0.4, 1, { slide: 0.35 }); this.hiss(b, t, 1.9, 1, 1500, 0.45, 'lowpass', 0.25); this.hiss(b, t + 0.12, 1.5, 0.5, 3000, 0.6, 'bandpass', 0.5) }
  shatter(pan = 0) { if (!this.on) return; const t = this.now, b = this.bus(0.34, pan, 0.55); this.hiss(b, t, 0.16, 1, 4200, 0.5, 'highpass', 0.7); this.tone(b, 'sine', 160, t, 0.12, 0.8, { slide: 0.5 }); for (let i = 0; i < 34; i++) { const at = t + random() ** 2.2 * 1.5; this.tone(b, 'sine', R(2100, 7600), at, R(0.04, 0.24), R(0.08, 0.3) * (1 - (at - t) * 0.5)) } }
  // the same backwards: the glass is whole again
  mend(pan = 0) { if (!this.on) return; const t = this.now, b = this.bus(0.3, pan, 0.8); for (let i = 0; i < 22; i++) { const u = i / 22; this.tone(b, 'sine', R(2200, 6800), t + 0.75 * u ** 0.6, 0.09, 0.1 + 0.3 * u, { attack: 0.05 }) } this.bell(note(93), { loud: 0.06, at: t + 0.82, long: 1.8, pan }) }
  clang() { if (!this.on) return; const t = this.now, b = this.bus(0.4, 0, 0.8); for (const [m, a] of [[1, 0.8], [1.51, 0.5], [2.37, 0.4], [3.9, 0.22]]) this.tone(b, 'sine', 392 * m, t, 1.3 / m, a); this.hiss(b, t, 0.08, 0.8, 3000, 0.8); this.play(this.thunder, { loud: 0.4, rate: 1.3, wet: 0.5 }) }
  pearl(level, k = 1) { if (!this.on) return; [81, 85, 88, 93, 97].forEach((n, i) => this.bell(note(n + (level > 1 ? 5 : 0)), { loud: 0.075 * k, at: this.now + i * 0.07, long: 1.7 })); this.pad([57, 64, 69, 73].map(note), { loud: 0.03 * k, long: 2, bright: 2600 }) }
  gift() { if (!this.on) return; [76, 81, 88].forEach((n, i) => this.bell(note(n), { loud: 0.09, at: this.now + i * 0.13, long: 1.3, pan: -0.4 + i * 0.4 })); this.hiss(this.bus(0.06, 0, 0.6), this.now, 0.6, 0.8, 1800, 1.2, 'bandpass', 2) }
  // somebody comes to play, or goes
  arrive(comes) { if (!this.on) return; (comes ? [69, 76, 81] : [76, 69]).forEach((n, i) => this.bell(note(n), { loud: 0.1, at: this.now + i * 0.12, long: 1.2 })) }
  // ---- what goes on all the time. s: { time, sea, wind, fly (ball speed 0..1), crowd }
  update(dt, s) {
    if (!this.on || this.ctx.state !== 'running') return; const w = 0.5 + 0.5 * sin(s.time * 0.6) * sin(s.time * 0.21 + 1)
    this.sea((0.1 + w * 0.06) * s.sea, 0.8 + w * 0.3); this.wash((0.01 + w * 0.016) * s.sea, 0.8 + w * 0.5); this.air(s.wind * 0.1, 0.7 + s.wind * 0.7 + 0.2 * sin(s.time * 0.7)); this.comet(s.fly * 0.03 * (0.3 + this.heat), 0.6 + s.fly * 0.9); this.crowd(0.006 + 0.03 * this.heat * s.crowd, 0.9 + 0.2 * sin(s.time * 2.3))
    const beat = this.mode === 'sky' ? 0.17 : 0.1415, list = this.mode === 'sky' ? SKY : NIGHT; if (this.at < this.now - 1) this.at = this.now + 0.05
    while (this.at < this.now + 0.16) {
      const i = this.step16++, k = i % 16, bar = floor(i / 16), c = list[floor(bar / 2) % 4], h = this.heat, f = this.full, t = this.at + (k % 2) * 0.012; this.at += beat; if (f < 0.02) continue
      if (k === 0 && bar % 2 === 0) this.pad(c.slice(1).map(note), { loud: (0.012 + h * 0.012) * f, at: t, long: beat * 27, bright: 600 + h * 1700 })
      if (this.mode === 'night') {
        if (h > 0.08 && (k === 0 || k === 8 || h > 0.5 && k === 10)) { const b = this.bus(0.3 * f * min(1, 0.45 + h), 0, 0.05); this.tone(b, 'sine', 48, t, 0.2, 1, { bend: 1.4, slide: 0.8 }) }
        if (h > 0.18 && k % 2 === 0) { const b = this.bus(0.018 * f * (k % 4 === 2 ? 1.7 : 0.8) * min(1, 0.4 + h), 0.25, 0.05); this.hiss(b, t, 0.04, 1, 7600, 0.9) }
        if (h > 0.3 && [0, 3, 6, 10, 14].includes(k)) { const b = this.bus(0.17 * f * min(1, 0.4 + h), 0, 0.04), n = c[0] + (k === 6 || k === 14 ? 12 : k === 10 ? 7 : 0); this.tone(b, 'triangle', note(n), t, 0.24, 0.9, { attack: 0.008 }); this.tone(b, 'sine', note(n), t, 0.3, 0.8) }
        if (h > 0.62 && (k === 4 || k === 12)) for (const d of [0, 0.011, 0.023]) { const b = this.bus(0.07 * f, -0.1, 0.35); this.hiss(b, t + d, 0.06, 0.9, 1500, 0.9) }
      } else if (k % 8 === 0) { const b = this.bus(0.2 * f, 0, 0.4); this.tone(b, 'sine', note(c[0]), t, 1.2, 0.8, { attack: 0.03 }) }
      for (const [at, n] of RIFF) if (at === k && (h > 0.42 || this.mode === 'sky' || (bar % 2 === 0 && at < 7))) this.mallet(note(c[1 + (n + bar) % 4] + (n > 3 ? 24 : 12)), { loud: (0.035 + h * 0.05) * f, at: t, pan: sin(i) * 0.4, wet: this.mode === 'sky' ? 1 : 0.45, long: 0.9 })
      if (h > 0.8 && k % 4 === 2) this.bell(note(c[1 + (i >> 2) % 4] + 36), { loud: 0.014 * f, at: t, pan: sin(i * 2) * 0.6, long: 0.8 })
    }
  }
}
