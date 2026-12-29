// SPDX-License-Identifier: Apache-2.0
// The sound of a Cup Night: the whistle, a drum that comes nearer, the great ring that stops; silence, a heart; a light from every
// seat; the hymn of the cup; coins; the motors that come up again. All of it is made here, nothing is loaded.
import { note } from '../engine/sound.js'
const { PI, random, min, sin } = Math, R = (a, b) => a + (b - a) * random(), BEAT = 60 / 84
// [beats, note] of the tune, and what stands under every bar: a low note and a chord. The last bar hangs: home is when one lands
const TUNE = [[1.5, 74], [0.5, 69], [1, 74], [1, 78], [1.5, 76], [0.5, 74], [1, 76], [1, 69], [1.5, 79], [0.5, 78], [1, 76], [1, 74], [3, 81], [0.5, 79], [0.5, 78], [3, 76]], UNDER = [[38, 62, 66, 69], [37, 61, 64, 69], [43, 62, 67, 71], [45, 62, 66, 69], [45, 61, 64, 67]]
export class Hymn {
  constructor(song) { this.song = song; this.coins = 0 }
  get now() { return this.song.now }
  // the whistle of the club, long, and it rings through the whole ring
  trill() { const { song: s } = this; if (!s.on) return; const t = s.now, b = s.bus(0.16, 0, 0.85); for (const [at, long] of [[0, 0.34], [0.46, 0.34], [0.92, 1.5]]) for (let k = 0; k < long / 0.032; k++) { const u = k * 0.032 / long; s.tone(b, 'triangle', (k % 2 ? 2290 : 2480) * (1 + 0.02 * sin(u * PI)), t + at + k * 0.032, 0.045, 0.75) } s.hiss(b, t, 2.3, 0.12, 3800, 2) }
  // one second of the count. left: how many are to come
  count(left) { const { song: s } = this; if (!s.on) return; const t = s.now, near = 1 - left / 13, b = s.bus(0.2 + 0.42 * near, 0, 0.4); for (const at of left > 6 ? [0] : left > 3 ? [0, 0.5] : [0, 0.25, 0.5, 0.75]) { s.tone(b, 'sine', 58 + near * 16, t + at, 0.42, 1, { bend: 1.1, slide: 0.5 }); s.hiss(b, t + at, 0.09, 0.35, 420, 0.7) } if (left <= 3) s.mallet(note(74 + (3 - left) * 5), { loud: 0.2, long: 0.7, wet: 0.6 }) }
  // everything gets faster, for so many seconds
  rush(long) { const { song: s } = this; if (!s.on || long < 1) return; const t = s.now, b = s.bus(0.17, 0, 0.5); s.hiss(b, t, long, 0.9, 190, 0.6, 'bandpass', 15); for (const n of [38, 45, 50]) s.tone(b, 'sawtooth', note(n), t, long, 0.16, { attack: long * 0.85, slide: 1.9 }) }
  // the great ring stops: steel that groans, everything that hummed goes out, then nothing
  stop() { const { song: s } = this; if (!s.on) return; const t = s.now, b = s.bus(0.55, 0, 0.75); s.tone(b, 'sine', 86, t, 1.9, 1, { slide: 0.22 }); s.tone(b, 'sawtooth', 210, t, 1.5, 0.16, { slide: 0.12 }); s.hiss(b, t, 0.5, 0.8, 700, 0.5, 'lowpass', 0.2); for (const [m, at] of [[1, 0.05], [1.47, 0.22], [0.82, 0.5]]) s.tone(b, 'triangle', 132 * m, t + at, 0.8, 0.3, { bend: 0.4, slide: 0.7 }); s.mode = 'float' }
  heart(k = 1) { const { song: s } = this; if (!s.on) return; const t = s.now, b = s.bus(0.4 * k, 0, 0.3); s.tone(b, 'sine', 52, t, 0.2, 1, { bend: 0.6, slide: 0.6 }); s.tone(b, 'sine', 47, t + 0.24, 0.26, 0.7, { bend: 0.5, slide: 0.6 }) }
  // it lets go: very soft, very high
  loose() { const { song: s } = this; if (!s.on) return; const t = s.now; [62, 69, 74, 76, 81].forEach((n, i) => s.tone(this.air ??= s.bus(0.07, 0, 0.95), 'sine', note(n), t + i * 0.5, 7 - i * 0.6, 0.5, { attack: 1.6 })); s.gasp(0.7); s.sparkle([74, 78, 81, 86, 88, 90].map(note), { loud: 0.03, n: 12, gap: 0.16 }) }
  // from every seat a light, all of them to the middle, and there it is
  gather(long) { const { song: s } = this; if (!s.on) return; const t = s.now, b = s.bus(0.13, 0, 0.8); s.hiss(b, t, long, 0.7, 700, 0.8, 'bandpass', 7); for (let i = 0; i < 26; i++) s.mallet(note([62, 66, 69, 74, 78, 81, 86][i % 7] + (i > 16 ? 12 : 0)), { loud: 0.02 + 0.05 * (i / 26) ** 2, at: t + long * (1 - (1 - i / 26) ** 1.7), long: 0.7, wet: 0.8 }) }
  gold() { const { song: s } = this; if (!s.on) return; const t = s.now, b = s.bus(0.5, 0, 0.7); s.tone(b, 'sine', 46, t, 2.2, 1, { bend: 0.9, slide: 0.6 }); s.hiss(b, t, 1.8, 0.5, 5200, 0.4, 'highpass', 0.6); for (const [i, n] of [62, 69, 74, 78, 81, 86].entries()) s.bell(note(n), { loud: 0.15, at: t + i * 0.045, long: 3 }); s.cheer(1) }
  // the hymn, from its first bar
  play() {
    const { song: s } = this; if (!s.on) return; const c = s.ctx, t0 = s.now + 0.05, brass = c.createBiquadFilter(), b = s.bus(0.32, 0, 0.6); brass.type = 'lowpass'; brass.Q.value = 0.7; brass.frequency.setValueAtTime(700, t0); brass.frequency.linearRampToValueAtTime(2500, t0 + BEAT * 12); brass.connect(b); let at = t0
    for (const [beats, n] of TUNE) { const long = beats * BEAT; for (const d of [-7, 0, 6]) s.tone(brass, 'sawtooth', note(n) * 2 ** (d / 1200), at, long * 1.08, 0.2, { attack: 0.045 }); s.tone(brass, 'triangle', note(n - 12), at, long * 1.05, 0.36, { attack: 0.04 }); s.bell(note(n + 12), { loud: 0.045, at, long: 1.6 }); at += long }
    UNDER.forEach(([low, ...l], i) => { const t = t0 + i * 4 * BEAT; s.pad(l.map(note), { loud: 0.07, at: t, long: 4 * BEAT + 0.5, bright: 1500 }); for (const k of [0, 1, 2, 3]) s.tone(b, 'triangle', note(low), t + k * BEAT, BEAT * 0.9, k ? 0.32 : 0.5); s.tone(b, 'sine', 52, t, 0.6, 0.9, { bend: 0.9, slide: 0.5 }); for (let k = 0; k < 8; k++) s.mallet(note(l[k % 3] + 12), { loud: 0.028, at: t + k * BEAT / 2, long: 0.5, wet: 0.6 }) })
  }
  // a shell opens, near or far, and crackles
  burst(near = 0.5, pan = 0) { const { song: s } = this; if (!s.on) return; const t = s.now, b = s.bus(0.13 + 0.28 * near, pan, 0.7); s.tone(b, 'sine', R(62, 84), t, 0.5, 1, { bend: 0.8, slide: 0.4 }); s.hiss(b, t, 0.34, 0.6, R(500, 900), 0.5, 'lowpass', 0.3); for (let i = 0; i < 7; i++) s.hiss(b, t + 0.5 + random() * 1.1, 0.012, 0.22, R(2600, 6000), 1.4) }
  coin(last = false) { const { song: s } = this; if (!s.on) return; const l = [74, 76, 78, 81, 83, 86, 88, 90, 93], n = l[min(l.length - 1, this.coins++ % 9)]; s.bell(note(n + 12), { loud: last ? 0.16 : 0.09, long: last ? 2 : 0.7 }); s.bell(note(n + 7), { loud: 0.06, long: 0.9, at: s.now + 0.06 }); if (last) s.got() }
  // the motors come up, everything has weight again
  back() { const { song: s } = this; if (!s.on) return; const t = s.now, b = s.bus(0.4, 0, 0.55); s.tone(b, 'sine', 34, t, 2.8, 1, { slide: 2.6, attack: 0.3 }); s.tone(b, 'sawtooth', 48, t, 2.6, 0.12, { slide: 3.2, attack: 0.6 }); s.hiss(b, t, 2.6, 0.55, 260, 0.5, 'bandpass', 8); s.gasp(0.9); s.mode = '' }
  // something new is in the stadium
  new() { this.song.sparkle([74, 78, 81, 86, 90, 93].map(note), { loud: 0.07, n: 9, gap: 0.09 }) }
  // feet in the grass, and everybody laughs: the last chord
  home() { const { song: s } = this; if (!s.on) return; const t = s.now, b = s.bus(0.4, 0, 0.6); for (const n of [38, 50, 57, 62, 66, 69, 74]) { s.tone(b, 'sawtooth', note(n) * 0.5, t, 2.4, 0.13, { attack: 0.03 }); s.bell(note(n + 12), { loud: 0.07, at: t + 0.02, long: 2.6 }) } s.tone(b, 'sine', 55, t, 0.8, 1, { bend: 1, slide: 0.5 }); s.cheer(1); this.coins = 0 }
}
