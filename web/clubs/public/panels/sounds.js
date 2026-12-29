// SPDX-License-Identifier: Apache-2.0
// What the buttons of a club sound like: small things of wood, glass and paper, all on five notes that go with the tunes of both
// worlds. A world says one line for all of them:   sound(name) { chime(this.song, name) }     (song: its engine/sound.js)
import { note } from '../engine/sound.js'
const [D4, E4, F4, A4, B4] = [62, 64, 66, 69, 71].map(note), up = [1, 2, 4].map(k => [D4, E4, F4, A4, B4].map(hz => hz * k)).flat(), R = (a, b) => a + (b - a) * Math.random()
const paper = (s, n, loud) => { const b = s.bus(loud, 0, 0.12); for (let i = 0; i < n; i++) s.hiss(b, s.now + i * 0.055 + R(0, 0.02), R(0.05, 0.09), R(0.5, 1), R(2600, 5200), 0.8, 'bandpass', R(0.6, 1.5)) }
const thump = (s, loud, hz = 120, long = 0.16) => { const b = s.bus(loud, 0, 0.18); s.tone(b, 'sine', hz, s.now, long, 1, { slide: 0.45 }); s.hiss(b, s.now, 0.035, 0.5, 900, 0.7) }
const ping = (s, hz, loud, wait = 0) => { const b = s.bus(loud, R(-0.12, 0.12), 0.3), t = s.now + wait; s.tone(b, 'sine', hz, t, 0.34, 0.8); s.tone(b, 'sine', hz * 2.76, t, 0.12, 0.3); s.tone(b, 'sine', hz * 5.4, t, 0.05, 0.16) }
const row = (s, list, { gap = 0.075, loud = 0.16, long = 0.9 } = {}) => list.forEach((hz, i) => s.mallet(hz, { loud: loud * (0.8 + i / list.length * 0.3), at: s.now + i * gap, long, wet: 0.45 }))
const MAKE = {
  // ---- hands
  tick: s => { const b = s.bus(0.09, 0, 0.1), t = s.now; s.tone(b, 'sine', R(1500, 1640), t, 0.028, 0.9, { slide: 0.8 }); s.hiss(b, t, 0.012, 0.5, 3400, 0.9) },
  tap: s => { const b = s.bus(0.12, 0, 0.16), t = s.now; s.tone(b, 'sine', 460, t, 0.07, 0.8, { slide: 1.5 }); s.hiss(b, t, 0.016, 0.3, 2200) },
  pick: s => s.mallet(up[5 + Math.floor(Math.random() * 5)], { loud: 0.1, long: 0.4, wet: 0.25 }),
  open: s => { s.hiss(s.bus(0.05, 0, 0.3), s.now, 0.2, 0.7, 900, 0.8, 'bandpass', 2.6); row(s, [A4, D4 * 2], { loud: 0.09, gap: 0.06, long: 0.5 }) },
  close: s => { s.hiss(s.bus(0.035, 0, 0.2), s.now, 0.16, 0.7, 1900, 0.8, 'bandpass', 0.4); s.mallet(A4, { loud: 0.07, long: 0.35, wet: 0.25 }) },
  // it did not work: two low soft ones, nobody is told off
  error: s => row(s, [E4 / 2, D4 / 2], { loud: 0.2, gap: 0.13, long: 0.5 }),
  wear: s => { s.squeeze(420, { loud: 0.07, out: true }); s.pop({ loud: 0.09, hz: 640 }) },
  // ---- paper: a word, a photo, a ticket and its stamp
  paper: s => paper(s, 3, 0.3), send: s => { paper(s, 2, 0.16); s.hiss(s.bus(0.09, 0.2, 0.4), s.now + 0.05, 0.34, 0.8, 700, 1.1, 'bandpass', 4.2); s.mallet(D4 * 2, { loud: 0.09, at: s.now + 0.22, long: 0.7 }) },
  photo: s => { const b = s.bus(0.42, 0, 0.1); for (const [wait, hz] of [[0, 2700], [0.075, 1700]]) { s.hiss(b, s.now + wait, 0.03, 0.9, hz, 1.6); s.tone(b, 'triangle', hz * 0.4, s.now + wait, 0.02, 0.3) } },
  stamp: s => { thump(s, 0.46, 128, 0.15); s.mallet(D4, { loud: 0.12, at: s.now + 0.05, long: 0.5 }) },
  // ---- coins and minutes
  coin: s => { const hz = up[10 + Math.floor(R(1, 4))]; ping(s, hz, 0.07); ping(s, hz * 1.335, 0.075, 0.055) }, spend: s => { ping(s, up[13], 0.06); ping(s, up[10], 0.06, 0.07) },
  buy: s => { thump(s, 0.2, 150, 0.12); row(s, [D4, F4, A4, D4 * 2], { loud: 0.17 }); ping(s, up[13], 0.05, 0.3) }, mine: s => { row(s, [D4, A4, D4 * 2, F4 * 2], { loud: 0.15, gap: 0.09, long: 1.2 }); s.sparkle(up.slice(8), { loud: 0.035, n: 7 }) },
  spark: s => s.sparkle(up.slice(9), { loud: 0.03, n: 4, gap: 0.05 }), smack: s => { s.pop({ loud: 0.16, hz: 760 }); s.mallet(A4 * 2, { loud: 0.06, long: 0.4 }) },
  clap: s => { for (let i = 0; i < 9; i++) { const b = s.bus(R(0.18, 0.36), R(-0.6, 0.6), 0.3), t = s.now + i * 0.062 + R(0, 0.045); s.hiss(b, t, 0.03, 0.9, R(950, 1900), 1.4); s.tone(b, 'sine', R(500, 800), t, 0.03, 0.3) } },
  // ---- somebody is at the door: two notes, twice
  call: s => row(s, [A4, D4 * 2, A4, D4 * 2], { loud: 0.15, gap: 0.13, long: 0.9 }),
  // ---- something is reached
  done: s => { row(s, [D4, F4, A4, D4 * 2], { gap: 0.085, loud: 0.18, long: 1.3 }); s.bell(D4 * 4, { loud: 0.035, at: s.now + 0.34, long: 1.8 }) },
  level: s => { row(s, [D4, A4, D4 * 2, E4 * 2, F4 * 2, A4 * 2], { gap: 0.1, loud: 0.2, long: 1.6 }); s.pad([D4 / 2, A4 / 2, F4, A4], { loud: 0.03, long: 1.6 }); s.sparkle(up.slice(7), { loud: 0.035, n: 9, gap: 0.07 }) },
  full: s => { s.pad([D4 / 4, D4 / 2, A4 / 2, D4, F4], { loud: 0.05, long: 2.4, bright: 1800 }); s.sparkle(up.slice(4), { loud: 0.045, n: 11, gap: 0.08 }) },
  land: s => { thump(s, 0.4, 74, 0.6); s.pad([D4 / 4, A4 / 4, D4 / 2, F4 / 2, A4 / 2], { loud: 0.05, long: 2.8, bright: 1500 }); row(s, [A4, D4 * 2, F4 * 2, A4 * 2], { gap: 0.16, loud: 0.15, long: 1.8 }) },
  // ---- the lift-off. The button fills under the finger; the bell of the whale, far away and very large; the whistle of the ring
  hold: s => { const b = s.bus(0.075, 0, 0.3), t = s.now; s.tone(b, 'sine', D4 / 2, t, 0.85, 0.8, { slide: 2, attack: 0.25 }); s.hiss(b, t, 0.85, 0.35, 500, 1.2, 'bandpass', 4) }, beat: s => { thump(s, 0.5, 92, 0.24); s.mallet(D4, { loud: 0.15, long: 0.5 }) },
  bell: s => { const t = s.now, b = s.bus(0.34, 0, 0.9); for (const [m, a, l] of [[0.5, 0.5, 6], [1, 0.9, 5], [1.19, 0.34, 3.6], [1.5, 0.3, 3], [2, 0.42, 3.4], [2.76, 0.16, 1.6], [4.1, 0.1, 0.8]]) s.tone(b, 'sine', 146.83 * m, t, l, a * 0.5, { attack: 0.006 }); s.hiss(b, t, 0.05, 0.5, 1200, 0.7) },
  whistle: s => { const t = s.now, b = s.bus(0.17, 0, 0.35); for (let i = 0; i < 13; i++) for (const [hz, a] of [[2230, 0.9], [2790, 0.4]]) s.tone(b, 'triangle', hz * (i % 2 ? 1.018 : 1), t + i * 0.034, 0.05, a, { attack: 0.006 }); s.hiss(b, t, 0.44, 0.3, 2500, 2.5) }
}
export const SOUNDS = Object.keys(MAKE)
// A hidden page is quiet (engine/stage.js), and now and then it must call somebody all the same: what play() sounds goes straight to the end, as
// loud as it is at other times. Nobody has touched the page yet, or the sound is off? Then it stays quiet
export function aloud(sound, play) {
  const { on, ctx, out, level } = sound ?? {}; if (!on || ctx.state !== 'running' || !(level > 0)) return
  const way = sound.out = ctx.createGain(); way.gain.value = level / 2; way.connect(sound.end); try { play() } finally { sound.out = out }
}
const last = {}
// (many of one kind in one moment are one: a dial that turns fast, coins that land together)
export function chime(sound, name) { const make = MAKE[name]; if (!make || !sound?.on) return; const t = sound.now; if (t - (last[name] ?? -1) < 0.03 && t >= last[name]) return; last[name] = t; make(sound) }
