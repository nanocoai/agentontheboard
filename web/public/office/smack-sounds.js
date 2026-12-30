// SPDX-License-Identifier: Apache-2.0
// What it sounds like when somebody is hit with a thing of the Smack Bar: each has a sound of its own, made of a few tones and a
// little noise. n: the page's sound (noise.js: tone, hiss, thump, squeak); l: how loud from here, pan: from which side.
//   SOUNDS['smack-pan'](n, { at, l, pan })
const { random } = Math, some = (n, f) => { for (let i = 0; i < n; i++) f(i) }
// one key of a keyboard: a click, and the wood under it
const key = (n, b, t, hz) => { n.hiss(b, t, 0.018, 0.85, hz, 2.4); n.tone(b, 'square', hz * 0.4, t, 0.01, 0.12) }
// a duck, high or low: two short edges that fall
const quack = (n, b, t, hz, loud = 1) => { n.tone(b, 'sawtooth', hz, t, 0.13, 0.34 * loud, { slide: 0.7, attack: 0.008 }); n.tone(b, 'square', hz * 1.52, t, 0.1, 0.13 * loud, { slide: 0.66, attack: 0.008 }); n.hiss(b, t, 0.1, 0.16 * loud, hz * 3.1, 3) }
export const SOUNDS = {
  'smack-chicken': (n, { at }) => n.squeak(at),
  'smack-pan': (n, { t, b, l, pan }) => { for (const [k, v, s] of [[1, 0.9, 1.5], [2.71, 0.4, 0.9], [5.2, 0.2, 0.5]]) n.tone(b, 'sine', 331 * k, t, s, v, { attack: 0.002 }); n.thump(165, 0.16, 0.24 * l, pan); n.hiss(b, t, 0.03, 0.7, 3600, 0.8) },
  'smack-hammer': (n, { t, b, l, pan }) => { n.tone(b, 'square', 620, t, 0.1, 0.16, { slide: 0.62, attack: 0.006 }); n.tone(b, 'square', 540, t + 0.15, 0.17, 0.14, { slide: 1.75, attack: 0.012 }); n.thump(128, 0.14, 0.2 * l, pan) },
  'smack-anvil': (n, { t, b, l, pan }) => { for (const [k, v, s] of [[1, 0.6, 2.4], [1.51, 0.5, 2], [2.83, 0.35, 1.3], [4.1, 0.25, 0.8]]) n.tone(b, 'triangle', 523 * k, t, s, v, { attack: 0.002 }); n.thump(54, 0.7, 0.5 * l, pan); n.hiss(b, t, 0.5, 0.35, 420, 0.6, 'lowpass', 0.4) },
  'smack-keyboard': (n, { t, b, l, pan }) => { some(6, i => key(n, b, t + i * 0.034 + random() * 0.02, 2300 + random() * 1900)); n.thump(240, 0.07, 0.16 * l, pan) },
  // old bread: the crust breaks in many places, then the crumbs fall
  'smack-baguette': (n, { t, b, l, pan }) => { n.thump(205, 0.1, 0.26 * l, pan); some(11, i => n.hiss(b, t + i * 0.015 + random() * 0.012, 0.03, 1.1 - i * 0.07, 1100 + random() * 2300, 1.6)); some(9, i => n.hiss(b, t + 0.3 + i * 0.06 + random() * 0.04, 0.014, 0.28, 3800 + random() * 2600, 3)) },
  // a toy full of air: it squeaks, wobbles like a spring, and loses a little of the air
  'smack-mallet': (n, { t, b, l, pan }) => { n.tone(b, 'sine', 330, t, 0.12, 0.5, { slide: 2.9, attack: 0.006 }); some(9, i => n.tone(b, 'triangle', (i % 2 ? 196 : 294) * (1 + i * 0.02), t + 0.09 + i * 0.062, 0.075, 0.6 * (1 - i / 10), { slide: i % 2 ? 1.4 : 0.72, attack: 0.008 })); n.hiss(b, t + 0.1, 0.75, 0.16, 5400, 0.8, 'highpass', 0.7); n.thump(150, 0.12, 0.16 * l, pan) },
  // a wet slap, the tail that flaps on, and the drops
  'smack-salmon': (n, { t, b, l, pan }) => { n.hiss(b, t, 0.09, 1.3, 1250, 0.6, 'lowpass', 0.5); n.hiss(b, t, 0.06, 0.8, 2900, 0.9); n.thump(118, 0.12, 0.3 * l, pan); for (const [d, v] of [[0.2, 0.6], [0.31, 0.45], [0.4, 0.34], [0.47, 0.22]]) n.hiss(b, t + d, 0.045, v, 1700, 0.8, 'bandpass', 0.6); some(8, i => n.tone(b, 'sine', 700 + random() * 900, t + 0.35 + i * 0.075 + random() * 0.05, 0.05, 0.22, { slide: 1.9, attack: 0.003 })) },
  // all keys at once, twice, and a spring that rings
  'smack-mech': (n, { t, b, l, pan }) => { some(24, i => key(n, b, t + i * 0.017 + (i > 11 ? 0.11 : 0) + random() * 0.012, 2700 + random() * 2900)); for (const [k, v] of [[2630, 0.09], [3940, 0.05]]) n.tone(b, 'sine', k, t + 0.02, 0.7, v, { attack: 0.002 }); n.thump(196, 0.09, 0.26 * l, pan) },
  // one duck, then the others have an opinion too, and the smallest one comes too late
  'smack-duck': (n, { t, b, l, pan }) => { n.thump(150, 0.1, 0.22 * l, pan); quack(n, b, t, 520, 1.25); quack(n, b, t + 0.17, 640); quack(n, b, t + 0.26, 455, 0.9); quack(n, b, t + 0.4, 700, 0.8); quack(n, b, t + 0.95, 930, 0.6) },
  // glass, a short circuit, and the whistle of a screen that goes out
  'smack-monitor': (n, { t, b, l, pan }) => { n.thump(98, 0.2, 0.36 * l, pan); n.hiss(b, t, 0.2, 0.8, 5200, 0.8, 'highpass'); some(6, i => n.tone(b, 'sine', 2300 + random() * 3200, t + 0.03 + i * 0.045, 0.12, 0.1, { attack: 0.002 })); some(5, i => n.hiss(b, t + 0.16 + i * 0.07 + random() * 0.03, 0.035, 0.9, 1500 + random() * 2500, 0.7)); n.tone(b, 'sawtooth', 62, t + 0.05, 0.5, 0.42, { attack: 0.01 }); n.tone(b, 'sine', 3400, t + 0.3, 0.65, 0.07, { slide: 0.1, attack: 0.02 }) },
  // it is heavy, its insides rattle, all fans run down, and somewhere an alarm begins
  'smack-rack': (n, { t, b, l, pan }) => { n.thump(46, 0.65, 0.62 * l, pan); n.hiss(b, t, 0.5, 0.7, 400, 0.6, 'lowpass', 0.4); some(9, i => n.tone(b, 'triangle', 320 + random() * 900, t + 0.02 + i * 0.04 + random() * 0.03, 0.09, 0.26, { attack: 0.002 })); n.tone(b, 'sawtooth', 230, t + 0.12, 1.35, 0.13, { slide: 0.14, attack: 0.05 }); n.hiss(b, t + 0.1, 1.2, 0.16, 1500, 0.9, 'bandpass', 0.22); some(3, i => n.tone(b, 'square', 1175, t + 0.62 + i * 0.2, 0.09, 0.1, { attack: 0.004 })) },
  // thunder, a gong, and then the two knocks of a judge
  'smack-ban': (n, { t, b, l, pan }) => { n.thump(38, 1.1, 0.66 * l, pan); n.hiss(b, t, 1.7, 0.75, 300, 0.6, 'lowpass', 0.35); for (const [hz, v, s] of [[98, 0.55, 3], [147.5, 0.4, 2.6], [233, 0.3, 2.2], [392.6, 0.18, 1.5], [661, 0.1, 1]]) n.tone(b, 'triangle', hz, t, s, v, { attack: 0.004 }); for (const d of [0.95, 1.2]) { n.tone(b, 'triangle', 420, t + d, 0.06, 0.7, { slide: 0.6, attack: 0.002 }); n.hiss(b, t + d, 0.03, 0.6, 1500, 1) } },
  // gold rings, cement does not
  'smack-trowel': (n, { t, b, l, pan }) => { for (const [k, v, s] of [[1, 0.42, 1.1], [1.5, 0.26, 0.9], [2.76, 0.16, 0.6]]) n.tone(b, 'sine', 1870 * k, t, s, v, { attack: 0.002 }); n.hiss(b, t + 0.05, 0.13, 1.1, 720, 0.7, 'lowpass', 0.6); n.hiss(b, t + 0.06, 0.07, 0.6, 1700, 1.1); n.thump(140, 0.1, 0.24 * l, pan); n.hiss(b, t + 0.42, 0.17, 0.4, 3300, 2.4, 'bandpass', 1.8) }
}
