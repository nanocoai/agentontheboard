// SPDX-License-Identifier: Apache-2.0
// What one hears in the shops, made from the instruments of the house (noise.js): a thing leaves its shelf, coins on a counter, and
// a short tune for every kind of purchase.
import { note } from '../engine/sound.js'
const { random, floor, max, min } = Math, FIVE = [0, 2, 4, 7, 9], five = (n, root = 77) => note(root + FIVE[((n % 5) + 5) % 5] + 12 * floor(n / 5))
export class Bells {
  constructor(stage) { this.stage = stage }
  get n() { const n = this.stage.noise; return n?.on ? n : null }
  ear(at, near = 6) { return at ? this.n.at(at.x, at.y, at.z, near) : { loud: 1, pan: 0 } }
  // it jumps off its shelf
  hop(at) { const { n } = this; if (!n) return; const q = this.ear(at), t = n.now; n.pop({ loud: 0.16 * q.loud, hz: 620, pan: q.pan }); [0, 1, 2, 4].forEach((k, i) => n.mallet(five(k), { loud: 0.12 * q.loud, at: t + 0.05 + i * 0.07, pan: q.pan, long: 0.5 })) }
  // it turns in the light
  shine(at) { const { n } = this; if (!n) return; const q = this.ear(at); n.sparkle([0, 1, 2, 3, 4].map(k => five(k, 77)), { loud: 0.04 * q.loud, n: 10, gap: 0.085, pan: q.pan }); n.pad([53, 60, 65, 69, 72].map(k => note(k)), { loud: 0.035 * q.loud, long: 2.2, bright: 2300 }) }
  // coin number i of n falls on the counter: the last ones ring higher
  coin(at, i, all) { const { n } = this; if (!n) return; const q = this.ear(at), k = floor(i / max(1, all) * 9); n.bell(five(k, 84), { loud: 0.06 * q.loud, pan: q.pan, long: 0.45 }); n.hiss(n.bus(0.035 * q.loud, q.pan, 0.2), n.now, 0.03, 0.7, 5200, 2) }
  // somebody throws coins
  toss(at) { const { n } = this; if (!n) return; const q = this.ear(at); n.hiss(n.bus(0.07 * q.loud, q.pan, 0.3), n.now, 0.16, 0.5, 1300, 1.2, 'bandpass', 2.2) }
  whoosh(at, long = 0.5, up = 2.4) { const { n } = this; if (!n) return; const q = this.ear(at); n.hiss(n.bus(0.13 * q.loud, q.pan, 0.4), n.now, long, 0.6, 520, 1.1, 'bandpass', up) }
  // ---- the machines of the shops: quiet, for whoever stands near. show: this one belongs to a show, everybody may hear it well
  soft(at, near = 3.2, show = false) { const q = this.ear(at, show ? 7 : near); if (show) q.loud = max(0.5, q.loud) * 2.2; return q.loud > 0.06 ? q : null }
  servo(at, k = 1, show) { const { n } = this, q = n && this.soft(at, 3.2, show); if (!q) return; const t = n.now, b = n.bus(0.032 * q.loud, q.pan, 0.25); n.tone(b, 'sawtooth', 118 * k, t, 0.55, 0.3, { slide: 1.7, attack: 0.05 }); n.tone(b, 'triangle', 236 * k, t, 0.55, 0.5, { slide: 1.7, attack: 0.05 }); n.hiss(b, t + 0.5, 0.05, 0.6, 1900, 1.2) }
  rattle(at, show) { const { n } = this, q = n && this.soft(at, 3.2, show); if (!q) return; for (let i = 0; i < 3; i++) n.mallet(300 + random() * 260, { loud: 0.055 * q.loud, at: n.now + i * 0.045, pan: q.pan, long: 0.12, wet: 0.15 }) }
  rotors(at, long = 2, show) { const { n } = this, q = n && this.soft(at, 5, show); if (!q) return; const t = n.now, b = n.bus(0.045 * q.loud, q.pan, 0.3); n.tone(b, 'triangle', 96, t, long, 0.6, { slide: 1.9, attack: 0.4 }); n.tone(b, 'sawtooth', 193, t, long, 0.13, { slide: 1.9, attack: 0.5 }); n.hiss(b, t, long, 0.35, 420, 1.1, 'bandpass', 2.2) }
  gong(at, big = 1) { const { n } = this; if (!n) return; const q = this.ear(at, 8), t = n.now; for (const [k, l] of [[77, 0.16], [84, 0.1], [89, 0.06]]) n.bell(note(k), { loud: l * big * q.loud, at: t, long: 3.2, pan: q.pan }); n.thump(210, 0.3, 0.16 * big * q.loud, q.pan); n.hiss(n.bus(0.1 * big * q.loud, q.pan, 0.5), t, 0.05, 0.8, 5200, 1.4) }
  thud(at, show) { const { n } = this, q = n && this.soft(at, 5, show); if (!q) return; n.thump(92, 0.22, 0.24 * q.loud, q.pan); n.hiss(n.bus(0.07 * q.loud, q.pan, 0.2), n.now, 0.07, 0.7, 760, 0.9) }
  boing(at, k = 1, show) { const { n } = this, q = n && this.soft(at, 5, show); if (!q) return; const t = n.now, b = n.bus(0.11 * q.loud, q.pan, 0.35); for (let i = 0; i < 5; i++) n.tone(b, 'triangle', (190 + i * 26) * k, t + i * 0.085, 0.1, 0.6 * 0.8 ** i, { slide: i % 2 ? 0.62 : 1.6, attack: 0.008 }) }
  clack(at, show) { const { n } = this, q = n && this.soft(at, 3.2, show); if (!q) return; n.mallet(880 + random() * 300, { loud: 0.06 * q.loud, pan: q.pan, long: 0.12, wet: 0.2 }); n.hiss(n.bus(0.04 * q.loud, q.pan, 0.2), n.now, 0.03, 0.6, 2300) }
  // ---- what belongs to one show only. The cannon swallows, burns down its cord, and goes off
  gulp(at) { const { n } = this; if (!n) return; const q = this.ear(at), t = n.now, b = n.bus(0.2 * q.loud, q.pan, 0.3); n.tone(b, 'sine', 330, t, 0.13, 0.8, { slide: 0.45, attack: 0.01 }); n.tone(b, 'sine', 140, t + 0.12, 0.2, 0.9, { slide: 1.7, attack: 0.02 }); n.thump(120, 0.18, 0.16 * q.loud, q.pan) }
  fuse(at, long = 0.7) { const { n } = this; if (!n) return; const q = this.ear(at), t = n.now, b = n.bus(0.075 * q.loud, q.pan, 0.25); n.hiss(b, t, long, 0.8, 5200, 0.8, 'bandpass', 1.25); for (let i = 0; i < 12; i++) n.hiss(b, t + random() * long, 0.02, 0.9, 3000 + random() * 3500, 3); n.tone(b, 'triangle', 420, t, long, 0.25, { slide: 2.3, attack: 0.1 }) }
  boom(at) { const { n } = this; if (!n) return; const q = this.ear(at, 8), t = n.now; n.thump(74, 0.7, 0.62 * q.loud, q.pan); n.thump(148, 0.22, 0.34 * q.loud, q.pan); const b = n.bus(0.3 * q.loud, q.pan, 0.55); n.hiss(b, t, 0.34, 0.9, 700, 0.6, 'lowpass', 0.3); n.hiss(b, t, 0.06, 0.6, 2600, 0.8); n.hiss(n.bus(0.12 * q.loud, q.pan, 0.4), t + 0.05, 0.6, 0.5, 900, 1.1, 'bandpass', 2.6) }
  plop(at) { const { n } = this; if (!n) return; const q = this.ear(at); n.pop({ loud: 0.24 * q.loud, hz: 420, pan: q.pan }); n.squeeze(430, { loud: 0.12 * q.loud, pan: q.pan }) }
  // the tunnel
  storm(at, long = 3) { const { n } = this; if (!n) return; const q = this.ear(at), t = n.now, b = n.bus(0.16 * q.loud, q.pan, 0.5); n.hiss(b, t, long * 0.62, 0.65, 300, 0.7, 'bandpass', 3.2); n.hiss(b, t + long * 0.42, long * 0.58, 0.55, 950, 0.7, 'bandpass', 0.35); n.tone(b, 'sine', 210, t, long, 0.16, { slide: 1.5, attack: 0.6 }); n.pad([57, 64, 69, 73, 76].map(k => note(k)), { loud: 0.034 * q.loud, long: long * 0.9, bright: 2600 }) }
  unfold(at) { const { n } = this; if (!n) return; const q = this.ear(at), t = n.now; for (let i = 0; i < 4; i++) n.hiss(n.bus(0.12 * q.loud, q.pan, 0.3), t + i * 0.055, 0.07, 0.7, 520 + i * 160, 1.2, 'bandpass', 1.8); n.sparkle([0, 2, 4, 5, 7].map(k => five(k, 77)), { loud: 0.055 * q.loud, n: 9, gap: 0.045, pan: q.pan }) }
  // the egg
  star(at, i) { const { n } = this; if (!n) return; const q = this.ear(at); n.bell(five(i, 77), { loud: 0.055 * q.loud, pan: q.pan, long: 0.7 }) }
  crack(at, i) { const { n } = this; if (!n) return; const q = this.ear(at), t = n.now, b = n.bus((0.1 + 0.04 * i) * q.loud, q.pan, 0.2); for (let j = 0; j < 4 + i * 2; j++) n.hiss(b, t + j * 0.028 + random() * 0.02, 0.018, 0.9, 2400 + random() * 2600, 2.2); n.mallet(five(i + 1, 65), { loud: 0.11 * q.loud, at: t, long: 0.16, pan: q.pan }) }
  hatch(at, kind) { const { n } = this; if (!n) return; const q = this.ear(at), t = n.now, root = { hamster: 1500, corgi: 720, 'robo-pup': 860, turtle: 520, dragon: 640 }[kind] ?? 760; n.pop({ loud: 0.24 * q.loud, hz: 700, pan: q.pan }); n.sparkle([0, 1, 2, 4, 5, 7].map(k => five(k, 77)), { loud: 0.07 * q.loud, n: 12, gap: 0.04, pan: q.pan }); const b = n.bus(0.14 * q.loud, q.pan, 0.3), form = kind === 'robo-pup' ? 'square' : kind === 'hamster' || kind === 'turtle' ? 'sine' : 'sawtooth'; for (const [d, k] of [[0.28, 1], [0.46, 1.18]]) n.tone(b, form, root * k, t + d, 0.11, form === 'sine' ? 0.8 : 0.3, { slide: 0.62, attack: 0.01 }) }
  // the box
  pack(at) { const { n } = this; if (!n) return; const q = this.ear(at), t = n.now; for (let i = 0; i < 3; i++) n.hiss(n.bus(0.12 * q.loud, q.pan, 0.2), t + i * 0.07, 0.06, 0.7, 1500 - i * 260, 1.1); n.pop({ loud: 0.2 * q.loud, hz: 360, pan: q.pan }) }
  // the striker. It grows while it swings, like a balloon
  grow(at, long = 0.6) { const { n } = this; if (!n) return; const q = this.ear(at), t = n.now, b = n.bus(0.12 * q.loud, q.pan, 0.25); n.tone(b, 'triangle', 150, t, long * 0.75, 0.6, { slide: 3.4, attack: 0.05 }); n.tone(b, 'sine', 302, t, long * 0.75, 0.3, { slide: 3.4, attack: 0.08 }); n.hiss(b, t + long * 0.7, long * 0.3, 0.8, 700, 0.8, 'bandpass', 0.4) }
  slam(at) { const { n } = this; if (!n) return; const q = this.ear(at), t = n.now; n.thump(105, 0.26, 0.5 * q.loud, q.pan); n.hiss(n.bus(0.22 * q.loud, q.pan, 0.3), t, 0.07, 0.9, 1100, 0.8); n.tone(n.bus(0.08 * q.loud, q.pan, 0.4), 'triangle', 240, t + 0.02, 0.44, 0.7, { slide: 4.6, attack: 0.02 }) }
  // the machine with the capsules
  motor(at, long = 1.6) { const { n } = this; if (!n) return; const q = this.ear(at), t = n.now, b = n.bus(0.05 * q.loud, q.pan, 0.25); n.tone(b, 'square', 88, t, long, 0.16, { attack: 0.05 }); n.tone(b, 'triangle', 176, t, long, 0.4, { attack: 0.05 }); for (let i = 0; i * 0.17 < long; i++) n.mallet(five([0, 2, 4, 2, 3, 1, 4, 5][i % 8], 77), { loud: 0.075 * q.loud, at: t + i * 0.17, long: 0.14, pan: q.pan }) }
  pop(at) { const { n } = this; if (!n) return; const q = this.ear(at); n.pop({ loud: 0.24 * q.loud, hz: 520, pan: q.pan }) }
  capsule(at) { const { n } = this; if (!n) return; const q = this.ear(at), t = n.now; n.pop({ loud: 0.26 * q.loud, hz: 820, pan: q.pan }); n.sparkle([0, 1, 2, 3, 4, 5, 6, 7, 9].map(k => five(k, 77)), { loud: 0.075 * q.loud, n: 16, gap: 0.05, pan: q.pan }); n.pad([65, 69, 72, 77, 81].map(k => note(k)), { loud: 0.055 * q.loud, long: 2.4, bright: 3200 }); n.hiss(n.bus(0.08 * q.loud, q.pan, 0.6), t, 0.8, 0.5, 2600, 0.8, 'bandpass', 2) }
  // a coin that rolls round a funnel of glass: faster and higher
  ring(at, i) { const { n } = this; if (!n) return; const q = this.ear(at), t = n.now, b = n.bus(0.03 * q.loud, q.pan, 0.3); n.tone(b, 'triangle', five(i, 65), t, 1.2, 0.5, { slide: 2.4, attack: 0.05 }); n.hiss(b, t, 1.2, 0.35, 2600, 3, 'bandpass', 2) }
  printer(at, long = 2.4) { const { n } = this; if (!n) return; const q = this.ear(at), t = n.now, b = n.bus(0.055 * q.loud, q.pan, 0.2); for (let i = 0; i * 0.058 < long; i++) { n.hiss(b, t + i * 0.058, 0.035, 0.7, 2100 + (i * 7 % 5) * 260, 2.4); if (i % 4 === 0) n.tone(b, 'square', 330 + (i * 5 % 7) * 40, t + i * 0.058, 0.04, 0.2) } n.bell(note(89), { loud: 0.07 * q.loud, at: t + long + 0.05, long: 1.2, pan: q.pan }) }
  // it is mine
  tada(at, big = 1) { const { n } = this; if (!n) return; const q = this.ear(at), t = n.now; for (const k of [65, 69, 72]) n.mallet(note(k), { loud: 0.12 * q.loud, at: t, long: 0.3, pan: q.pan }); for (const k of [65, 69, 72, 77, 81]) n.mallet(note(k), { loud: 0.13 * q.loud, at: t + 0.16, long: 1.1, pan: q.pan }); n.bell(note(89), { loud: 0.08 * q.loud, at: t + 0.18, long: 2, pan: q.pan }); if (big > 0.5) for (let i = 0; i < 6; i++) n.voice(330 * (1 + (i % 3) * 0.25) * (i % 2 ? 1 : 1.5), { at: t + 0.22 + random() * 0.06, long: 0.4, loud: 0.035 * q.loud, pan: min(0.9, max(-0.9, q.pan + i * 0.25 - 0.6)), kind: i % 3 }) }
}
export { five, note }
