// SPDX-License-Identifier: Apache-2.0
// The sound of the ring: feet, leather, glass and steel, jets, a big crowd of small robots that hums, gasps and roars, sirens,
// and a beat that wakes up as the match gets hot. Everything is made here, nothing is loaded.
import { note, Sound } from '../engine/sound.js'
const { PI, random, min, max, sin, exp, abs, floor } = Math, R = (a, b) => a + (b - a) * random()
const CHORDS = [[38, 57, 60, 65, 69], [43, 58, 62, 65, 70], [36, 55, 60, 64, 67], [41, 57, 60, 65, 72]], RISE = [62, 65, 67, 69, 72, 74, 77, 79, 81].map(note)
const TUNES = { giant: [50, 45, 38], comet: [62, 69, 74, 81], magnet: [57, 64, 57, 64], ice: [81, 77, 74, 69], rain: [57, 58, 57, 50], puppy: [69, 74, 78, 81], gravity: [57, 62, 69, 76] }
export class Song extends Sound {
  constructor() { super(); this.heat = 0; this.level = 1; this.mode = ''; this.jets = 0; this.wind = 0 }
  prepare() {
    if (this.clap) return; super.prepare(); const c = this.ctx; if (!c) return; const rate = c.sampleRate, make = (long, fill) => { const n = floor(rate * long), b = c.createBuffer(2, n, rate), l = b.getChannelData(0), r = b.getChannelData(1); fill(l, r, n); let top = 0; for (let i = 0; i < n; i += 7) top = max(top, abs(l[i]), abs(r[i])); for (let i = 0; i < n; i++) { l[i] *= 0.9 / top; r[i] *= 0.9 / top } return b }
    this.clap = make(3.2, (l, r, n) => { for (let k = 0; k < 190; k++) { const at = floor((0.05 + 3 * random() ** 1.25) * rate), hz = R(900, 2100), pan = random(), a = R(0.3, 1) * (1 - at / n) ** 0.8, long = floor(0.03 * rate), w = 2 * PI * hz / rate; let x = 0, v = 0; for (let i = 0; i < long && at + i < n; i++) { v += (random() * 2 - 1) * exp(-i / rate * 420) - x * w * w - v * 0.09; x += v; const y = x * w * exp(-i / rate * 110) * a; l[at + i] += y * (1 - pan); r[at + i] += y * pan } } })
    const choir = (long, voices, base, glide, open, loop) => make(long, (l, r, n) => { for (let k = 0; k < voices; k++) { const hz = base * 2 ** R(-0.6, 0.9), pan = random(), late = loop ? 0 : R(0, 0.3), a = R(0.5, 1), f1 = 2 * PI * R(...open[0]) / rate, f2 = 2 * PI * R(...open[1]) / rate, w = floor(R(1, 4)); let ph = random(), x1 = 0, v1 = 0, x2 = 0, v2 = 0; for (let i = 0; i < n; i++) { const t = i / rate - late; if (t < 0) continue; const u = t / (long - late), e = loop ? 0.55 + 0.45 * sin(2 * PI * (u * w + k * 0.37)) : min(1, t / 0.09) * (1 - u) ** 1.4; if (!loop && e < 1e-4) break; ph += (loop ? floor(hz * long) / long : hz * glide(u, k)) * (1 + (loop ? 0 : 0.012 * sin(t * 38 + k))) / rate; ph -= floor(ph); const s = (ph * 2 - 1) * 0.4; v1 += (s - x1) * f1 * f1 - v1 * f1 * 0.16; x1 += v1; v2 += (s - x2) * f2 * f2 - v2 * f2 * 0.12; x2 += v2; const y = (x1 + x2 * 0.55) * e * a; l[i] += y * (1 - pan * 0.8); r[i] += y * (0.2 + pan * 0.8) } } })
    this.roar = choir(3.2, 22, 280, (u, k) => 1 + 0.4 * sin(min(1, u * 4) * PI * 0.5) - 0.25 * u + 0.05 * sin(u * 24 + k), [[600, 950], [1200, 1900]]); this.ooh = choir(1.5, 14, 270, u => 0.9 + 0.35 * sin(u * PI), [[330, 440], [760, 980]]); this.aww = choir(1.7, 12, 290, u => 1.12 - 0.42 * u, [[520, 640], [900, 1150]]); this.hum = choir(4, 16, 190, null, [[380, 620], [800, 1200]], true)
  }
  play(buffer, { loud = 0.3, rate = 1, pan = 0, wet = 0.3, at = 0, loop = false } = {}) { if (!this.on || !buffer) return; const s = this.ctx.createBufferSource(), b = this.bus(loud, pan, wet); s.buffer = buffer; s.playbackRate.value = rate; s.loop = loop; s.connect(b); s.start(max(this.now, at)); return b }
  begin() { this.jet = this.stream(900, 0.7); this.low = this.stream(180, 0.6, 'lowpass'); this.air = this.stream(520, 1.1); this.fire = this.stream(700, 0.9); this.murmur = this.play(this.hum, { loud: 0.05, wet: 0.5, loop: true }); this.at = this.now + 0.25; this.step16 = 0 }
  // ---- the ball. near: 1 at my own feet, less far away
  kick(power, near = 1, pan = 0, kind = 'shot') {
    if (!this.on) return; const t = this.now, b = this.bus((0.32 + 0.5 * power) * near, pan, 0.18), up = kind === 'header' ? 1.5 : 1
    this.tone(b, 'sine', 150 * up, t, 0.12 + power * 0.1, 1, { bend: 1.1, slide: 0.45 }); this.tone(b, 'triangle', 330 * up, t, 0.045, 0.5, { slide: 0.6 }); this.hiss(b, t, 0.025, 0.7, 1900 + power * 1400, 0.8); if (power > 0.6) { this.tone(b, 'sine', 62, t, 0.34, 1, { slide: 0.55 }); this.hiss(b, t, 0.2, 0.4, 900, 0.5, 'bandpass', 2.4) }
  }
  pass(near = 1, pan = 0) { if (!this.on) return; const t = this.now, b = this.bus(0.26 * near, pan, 0.16); this.tone(b, 'sine', 210, t, 0.08, 1, { bend: 0.6, slide: 0.6 }); this.hiss(b, t, 0.018, 0.5, 1500, 0.9) }
  touch(v, near = 1, pan = 0) { if (!this.on) return; const b = this.bus(min(0.2, 0.05 + v * 0.008) * near, pan, 0.15); this.tone(b, 'sine', 190, this.now, 0.06, 1, { slide: 0.7 }); this.hiss(b, this.now, 0.015, 0.4, 1200, 0.9) }
  bounce(v, on, near = 1, pan = 0) {
    if (!this.on) return; const t = this.now, k = min(1, v / 16), b = this.bus((0.05 + 0.3 * k) * near, pan, on === 'glass' ? 0.6 : 0.25)
    if (on === 'glass') { for (const [m, a, l] of [[1, 0.9, 0.3], [1.72, 0.4, 0.4], [2.9, 0.22, 0.5], [4.55, 0.1, 0.35]]) this.tone(b, 'sine', 168 * m * R(0.985, 1.015), t, l, a); this.tone(b, 'sine', 78, t, 0.14, 0.9, { slide: 0.7 }); this.hiss(b, t, 0.02, 0.4, 1700, 0.7) }
    else if (on === 'post') { for (const [m, a, l] of [[1, 1, 1.1], [2.76, 0.5, 0.8], [5.4, 0.25, 0.5], [8.9, 0.12, 0.3]]) this.tone(b, 'sine', 392 * m, t, l, a); this.hiss(b, t, 0.012, 0.7, 3200, 0.8) }
    else { this.tone(b, 'sine', 130 + 40 * k, t, 0.09, 1, { bend: 0.4, slide: 0.6 }); this.hiss(b, t, 0.03, 0.3, 700, 0.8) }
  }
  net() { if (!this.on) return; const b = this.bus(0.34, 0, 0.2), t = this.now; this.hiss(b, t, 0.3, 0.9, 520, 0.7, 'bandpass', 0.45); this.hiss(b, t, 0.12, 0.35, 2600, 0.8); this.tone(b, 'sine', 74, t, 0.3, 0.8, { slide: 0.6 }) }
  // ---- bodies
  foot(k = 1, pan = 0) { if (!this.on) return; const b = this.bus(0.035 * k, pan, 0.12); this.tone(b, 'sine', R(95, 125), this.now, 0.055, 1, { slide: 0.6 }); this.hiss(b, this.now, 0.03, 0.4, R(900, 1500), 0.7) }
  jump(near = 1) { if (!this.on) return; const b = this.bus(0.12 * near, 0, 0.25); this.tone(b, 'sine', 170, this.now, 0.16, 0.9, { slide: 2.1 }); this.hiss(b, this.now, 0.1, 0.4, 700, 0.6, 'bandpass', 2) }
  land(v, near = 1) { if (!this.on) return; const k = min(1, v / 18), b = this.bus((0.06 + 0.5 * k * k) * near, 0, 0.3); this.tone(b, 'sine', 90, this.now, 0.12 + 0.3 * k, 1, { slide: 0.45 }); this.hiss(b, this.now, 0.05 + 0.14 * k, 0.5, 600, 0.7) }
  dash(near = 1) { if (!this.on) return; const b = this.bus(0.17 * near, 0, 0.2); this.hiss(b, this.now, 0.24, 0.9, 700, 0.8, 'bandpass', 3.2); this.tone(b, 'triangle', 120, this.now, 0.18, 0.4, { slide: 2.2 }) }
  slide(near = 1) { if (!this.on) return; this.hiss(this.bus(0.16 * near, 0, 0.15), this.now, 0.42, 0.9, 1500, 0.6, 'bandpass', 0.4) }
  tumble(near = 1, high = 1) { if (!this.on) return; const t = this.now, b = this.bus(0.24 * near, 0, 0.3); this.tone(b, 'sine', 110, t, 0.12, 1, { slide: 0.5 }); this.hiss(b, t, 0.05, 0.6, 1000, 0.8); for (let i = 0; i < 4; i++) this.voice(300 * high * R(0.9, 1.4) * (i % 2 ? 1.3 : 1), { long: 0.09, loud: 0.07 * near, at: t + 0.45 + i * 0.12, kind: i % 3 }) }
  save(near = 1) { if (!this.on) return; const b = this.bus(0.4 * near, 0, 0.25); this.hiss(b, this.now, 0.05, 0.9, 1300, 0.8); this.tone(b, 'sine', 125, this.now, 0.16, 1, { bend: 0.5, slide: 0.5 }) }
  // ---- the crowd
  cheer(k = 1) { this.play(this.roar, { loud: 0.14 + 0.46 * k, rate: R(0.92, 1.06), wet: 0.6 }); this.play(this.clap, { loud: 0.12 + 0.3 * k, rate: R(0.94, 1.08) }) }
  gasp(k = 0.5) { this.play(this.ooh, { loud: 0.34 * k, rate: R(0.92, 1.12), wet: 0.6 }) }
  pity(k = 0.5) { this.play(this.aww, { loud: 0.32 * k, rate: R(0.95, 1.08), wet: 0.6 }) }
  // ---- signs
  beep(last = false) { this.mallet(note(last ? 86 : 74), { loud: last ? 0.3 : 0.2, long: last ? 0.9 : 0.35, wet: 0.4 }); if (last && this.on) { const b = this.bus(0.16, 0, 0.5), t = this.now; this.tone(b, 'square', 1480, t, 0.35, 0.4); this.tone(b, 'square', 1568, t, 0.35, 0.4) } }
  whistle(n = 2) { if (!this.on) return; const b = this.bus(0.09, 0, 0.6); for (let i = 0; i < n; i++) { const t = this.now + i * 0.24, l = i === n - 1 ? 0.6 : 0.16; for (let k = 0; k < l / 0.04; k++) this.tone(b, 'triangle', k % 2 ? 2350 : 2510, t + k * 0.04, 0.05, 0.7) } }
  goal(mine) { if (!this.on) return; const t = this.now, b = this.bus(0.3, 0, 0.5); for (const [n, d] of [[57, 0], [62, 0], [65, 0], [69, 0]]) this.tone(b, 'sawtooth', note(n) / 2, t + d, 1.5, 0.28, { attack: 0.03 }); (mine ? [74, 77, 81, 86, 89] : [74, 72, 69]).forEach((n, i) => this.bell(note(n), { loud: 0.13, at: t + 0.1 + i * 0.1, long: 1.8 })); this.tone(b, 'sine', 48, t, 1.2, 1, { slide: 0.6 }) }
  got() { this.sparkle(RISE, { loud: 0.09, n: 7, gap: 0.045 }) }
  // something crazy begins: a deep hit, everything else holds its breath, and a short call that is different for every kind
  wild(kind) {
    if (!this.on) return; const t = this.now, b = this.bus(0.36, 0, 0.45), f = this.ctx.createBiquadFilter(), tune = TUNES[kind] ?? TUNES.giant; f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(3600, t + 0.4); f.Q.value = 0.8; f.connect(b); this.tone(b, 'sine', 54, t, 0.8, 1, { bend: 1.2, slide: 0.55 }); this.hiss(b, t, 0.4, 0.55, 700, 0.5, 'bandpass', 4)
    tune.forEach((n, i) => { const at = t + 0.06 + i * 0.105, last = i === tune.length - 1; for (const d of [-8, 0, 8]) this.tone(f, 'sawtooth', note(n) * 2 ** (d / 1200), at, last ? 0.85 : 0.17, 0.3, { attack: 0.012 }); this.tone(f, 'triangle', note(n - 12), at, last ? 0.85 : 0.17, 0.5, { attack: 0.012 }) }); this.gasp(0.8)
  }
  siren(long = 1.6) { if (!this.on) return; const t = this.now, b = this.bus(0.17, 0, 0.6); for (let i = 0; i < long / 0.4; i++) { this.tone(b, 'sawtooth', 440, t + i * 0.4, 0.38, 0.5, { slide: 1.5, attack: 0.02 }) } }
  drop(down = true) { if (!this.on) return; const t = this.now, b = this.bus(0.4, 0, 0.7); this.tone(b, 'sine', down ? 190 : 46, t, 1.3, 1, { slide: down ? 0.2 : 4.2 }); this.hiss(b, t, 1.2, 0.35, down ? 2400 : 300, 0.5, 'bandpass', down ? 0.15 : 6) }
  boom(k = 1, near = 1) { if (!this.on) return; const t = this.now, b = this.bus(0.6 * k * near, 0, 0.5); this.tone(b, 'sine', 70, t, 0.6, 1, { bend: 0.8, slide: 0.4 }); this.hiss(b, t, 0.5, 0.8, 500, 0.5, 'lowpass', 0.3); this.hiss(b, t, 0.08, 0.6, 2400, 0.6) }
  zap(near = 1) { if (!this.on) return; const t = this.now, b = this.bus(0.16 * near, 0, 0.4); for (let i = 0; i < 5; i++) this.tone(b, 'square', R(300, 1500), t + i * 0.035, 0.05, 0.4, { slide: R(0.4, 2.4) }) }
  freeze(near = 1) { if (!this.on) return; const t = this.now; for (let i = 0; i < 9; i++) this.bell(note(86 + [0, 2, 3, 7, 10][floor(R(0, 5))] + (i % 2) * 12), { loud: 0.04 * near, at: t + i * 0.05, long: 0.9 }) ; this.hiss(this.bus(0.2 * near, 0, 0.6), t, 0.8, 0.7, 5200, 0.7, 'bandpass', 0.6) }
  bark(near = 1, pan = 0) { if (!this.on) return; for (const d of [0, 0.17]) { const t = this.now + d, b = this.bus(0.24 * near, pan, 0.3); this.tone(b, 'sawtooth', 420, t, 0.09, 0.5, { bend: 0.5, slide: 0.55 }); this.hiss(b, t, 0.05, 0.4, 1300, 1.2) } }
  // the tram: two strokes on a small bell of brass, and wheels on a rail (much: 0 to 1, as fast and as near as it is)
  ding(near = 1) { if (!this.on || near < 0.02) return; const t = this.now; for (const [i, d] of [0, 0.19].entries()) { this.bell(1318 + i * 6, { loud: 0.1 * near, at: t + d, long: 1.5 }); this.bell(3510, { loud: 0.028 * near, at: t + d, long: 0.5 }) } }
  rails(much, dt) { if (!this.on) return; (this.wheels ??= this.stream(430, 2.6))(much * 0.03, 0.7 + 0.5 * much); if (much > 0.12 && (this.joint = (this.joint ?? 0) - much * dt * 3.4) < 0) { this.joint = 1; const b = this.bus(0.05 * much, 0, 0.2); for (const d of [0, 0.085]) { this.tone(b, 'sine', 240, this.now + d, 0.05, 0.8, { slide: 0.7 }); this.hiss(b, this.now + d, 0.02, 0.5, 1900) } } }
  // sprinklers near by: a fine hiss that comes and goes with their beat
  spray(much) { if (this.on) (this.drizzle ??= this.stream(5600, 0.7))(much * 0.02 * (0.8 + 0.2 * Math.sin(this.now * 19)), 1) }
  // the small gardeners: a purr, a word (high: how high its voice is), and the knock when one runs into the other
  mow(much, dt) { if (!this.on) return; (this.purr ??= this.stream(270, 3))(much * 0.026, 0.9 + 0.2 * much); if (much > 0.04 && (this.putt = (this.putt ?? 0) - dt * 9.5) < 0) { this.putt = 1; this.tone(this.bus(0.05 * much, 0, 0.15), 'triangle', 86, this.now, 0.06, 0.9, { slide: 0.8 }) } }
  peep(high = 1, near = 1, pan = 0) { if (!this.on) return; const t = this.now, b = this.bus(0.07 * near, pan, 0.35); for (const [d, m] of [[0, 1], [0.1, 1.335]]) this.tone(b, 'triangle', 780 * high * m, t + d, 0.09, 0.8, { attack: 0.012, slide: 1.12 }) }
  bonk(near = 1, pan = 0) { this.mallet(392, { loud: 0.16 * near, long: 0.18, pan, wet: 0.2 }); if (this.on) this.hiss(this.bus(0.1 * near, pan, 0.1), this.now, 0.03, 0.6, 1200, 0.8) }
  // ---- small signs: what one points at, takes, opens; the eye flies somewhere
  tap(k = 1) { if (!this.on) return; const b = this.bus(0.12 * k, 0, 0.2); this.tone(b, 'sine', 190, this.now, 0.07, 1, { slide: 0.62 }); this.hiss(b, this.now, 0.014, 0.4, 1500, 0.9) }
  tick() { this.mallet(note(81), { loud: 0.06, long: 0.16, wet: 0.2 }) }
  swoosh(k = 0.5) { if (!this.on) return; const t = this.now, b = this.bus(0.13 * k, 0, 0.35); this.hiss(b, t, 0.75, 0.8, 380, 0.7, 'bandpass', 3.4); this.tone(b, 'sine', 92, t, 0.5, 0.35, { slide: 1.7, attack: 0.12 }) }
  // minutes on their way: they leave with a breath of air and light, and each one that sits down has its own note, higher and higher
  leave(k = 1) { if (!this.on) return; const t = this.now; this.hiss(this.bus(0.09 * k, 0, 0.6), t, 0.9, 0.7, 900, 0.8, 'bandpass', 4); this.sparkle(RISE, { loud: 0.05 * k, n: 6, gap: 0.05 }) }
  seat(n, near = 0.5) { if (!this.on || this.now - (this.sat ?? 0) < 0.035) return; this.sat = this.now; this.mallet(RISE[n % RISE.length] * (floor(n / RISE.length) % 2 ? 2 : 1), { loud: 0.035 + 0.075 * near, long: 0.8, wet: 0.6 }) }
  flock(long = 4) { if (!this.on) return; const t = this.now, b = this.bus(0.05, 0, 0.8); this.hiss(b, t, long, 0.6, 1400, 0.5, 'bandpass', 2.2); for (const [i, n] of [50, 57, 62, 65].entries()) this.tone(b, 'triangle', note(n), t + i * long * 0.12, long * 0.95, 0.4, { attack: long * 0.35 }) }
  // ---- what goes on all the time. hot: 0 to 1; jets, fire: how much burns near the ear; wind: speed of the ear
  update(dt, { hot = 0, jets = 0, wind = 0, fire = 0, play = true } = {}) {
    if (!this.on) return; const t = this.now, to = (p, v, k = 0.08) => p?.setTargetAtTime(v, t, k); this.heat += (hot - this.heat) * (1 - exp(-dt * 0.7)); this.tell ??= (s, v) => { if (typeof s === 'function') s(v) }; this.tell(this.jet, jets * 0.12); this.tell(this.low, 0.03 + jets * 0.1); this.tell(this.air, wind * 0.035); this.tell(this.fire, fire * 0.1); if (this.murmur) to(this.murmur.gain, 0.035 + this.heat * 0.12, 0.4)
    // the beat: a low drum and a bass from the start; with the heat come the hands, the high metal, the tune
    if (this.at < t - 0.3) this.at = t + 0.05
    while (play && this.at < t + 0.12) { const s = this.step16 % 16, bar = floor(this.step16 / 16), c = CHORDS[floor(bar / 2) % 4], at = this.at, h = this.heat, g = this.beat ??= this.bus(0.5, 0, 0.12); if (this.mode !== 'float') { if (s % 8 === 0 || h > 0.5 && s % 4 === 0) this.tone(g, 'sine', 52, at, 0.2, 0.42, { bend: 1.4, slide: 0.6 }); if (h > 0.25 && s % 8 === 4) { this.hiss(g, at, 0.09, 0.2, 1700, 0.7); this.tone(g, 'triangle', 190, at, 0.08, 0.16) } if (h > 0.45 && s % 2 === 0) this.hiss(g, at, 0.025, 0.06 + 0.05 * (s % 4 === 2), 8200, 0.8, 'highpass'); if ([0, 3, 6, 10, 13].includes(s)) this.tone(g, 'triangle', note(c[0]), at, 0.2, 0.3) } if (s === 0) this.pad(c.slice(1).map(note), { loud: 0.022 + h * 0.014, at, long: 2.6, bright: 700 + h * 1500 }); if (h > 0.6 && [2, 5, 8, 11, 14].includes(s)) this.mallet(note(c[1 + (s * 7 + bar) % 4] + 12), { loud: 0.05, at, long: 0.4 }); this.at += 60 / 124 / 4; this.step16++ }
  }
}
