#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// The office's sounds, rendered from the web office's own recipes ("bake, don't port"): the web plays them with
// WebAudio oscillators and filtered noise (beep, sfxTone, sfxNoise); this renders the same parts offline into 16-bit
// mono WAV files, so the app plays the same sounds without a synthesizer.
//   node client/tools/make-sounds.mjs [--out client/app/sound/wav]
// The noise is seeded, so every run writes the same bytes. The sounds are CC0-1.0 (see the folder's README.md).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const OUT = resolve(args.includes('--out') ? args[args.indexOf('--out') + 1] : join(HERE, '../app/sound/wav'));
const SR = 44100;
const GAIN = 6.0; // the web's volumes are small (0.012 to 0.17, WebAudio sums at 1.0); this keeps their balance

// ---- the web's parts, rendered into a buffer of seconds ----

class Track {
  constructor(seconds) { this.s = new Float64Array(Math.ceil(seconds * SR)); }
  add(i, v) { if (i >= 0 && i < this.s.length) this.s[i] += v; }
}

// WebAudio's exponential ramp from a to b over d seconds, at t seconds in
const ramp = (a, b, t, d) => a * Math.pow(b / a, Math.min(1, Math.max(0, t / d)));

// A band-limited oscillator (the harmonics under Nyquist, as WebAudio's are), frequency f(t) in Hz.
function osc(type, phase, f) {
  if (type === 'sine') return Math.sin(phase);
  const nmax = Math.max(1, Math.floor(SR / 2 / f));
  let v = 0;
  if (type === 'square') for (let k = 1; k <= nmax; k += 2) v += Math.sin(k * phase) / k;
  else if (type === 'sawtooth') for (let k = 1; k <= nmax; k++) v += ((k % 2 ? 1 : -1) * Math.sin(k * phase)) / k;
  else if (type === 'triangle') for (let k = 1, s = 1; k <= nmax; k += 2, s = -s) v += (s * Math.sin(k * phase)) / (k * k);
  if (type === 'square') return v * (4 / Math.PI);
  if (type === 'sawtooth') return v * (2 / Math.PI);
  return v * (8 / (Math.PI * Math.PI));
}

// sfxTone(f0, f1, d, type, vol, at): a tone gliding from f0 to f1 (exponential) and fading out over d seconds
function tone(tr, f0, f1, d, type = 'sine', vol = 0.05, at = 0) {
  const n = Math.ceil((d + 0.02) * SR), i0 = Math.round(at * SR);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = ramp(f0, Math.max(20, f1), t, d);
    ph += (2 * Math.PI * f) / SR;
    tr.add(i0 + i, osc(type, ph, f) * (t <= d ? ramp(vol, 0.0001, t, d) : 0));
  }
}

// beep(f, d, type, vol): a steady tone fading out over d seconds
const beep = (tr, f, d = 0.08, type = 'sine', vol = 0.05, at = 0) => tone(tr, f, f, d, type, vol, at);

// The web's noise: one second of white noise (seeded here), through a filter.
let seed = 0x5eed;
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const NOISE = Float64Array.from({ length: SR }, () => rand() * 2 - 1);

// WebAudio's BiquadFilterNode (Audio EQ Cookbook), its frequency gliding from f0 to f1. For a lowpass WebAudio reads
// Q in dB; for a bandpass it is the plain Q.
function noise(tr, d, f0, f1, vol = 0.05, at = 0, q = 1, kind = 'bandpass') {
  const n = Math.ceil((d + 0.02) * SR), i0 = Math.round(at * SR);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = Math.min(SR / 2 - 1, ramp(f0, Math.max(20, f1), t, d)), w = (2 * Math.PI * f) / SR;
    const Q = kind === 'lowpass' ? Math.pow(10, q / 20) : q, alpha = Math.sin(w) / (2 * Q), cw = Math.cos(w);
    let b0, b1, b2;
    if (kind === 'lowpass') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = (1 - cw) / 2; } else { b0 = alpha; b1 = 0; b2 = -alpha; }
    const a0 = 1 + alpha, a1 = -2 * cw, a2 = 1 - alpha;
    const x = NOISE[i % NOISE.length];
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    tr.add(i0 + i, y * (t <= d ? ramp(vol, 0.0001, t, d) : 0));
  }
}

// A referee's whistle: about 2.9 kHz with the pea's fast trill, a quick start and end. A pure tone where the ear hears
// best: at 0.03 it stood 9 dB over the crowd at a goal and 13 dB over the office's own sounds, so it is as loud as the
// crowd now.
function whistle(tr, d, at = 0, vol = 0.0134) {
  const n = Math.ceil(d * SR), i0 = Math.round(at * SR);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = 2900 + 170 * Math.sin(2 * Math.PI * 27 * t);
    ph += (2 * Math.PI * f) / SR;
    tr.add(i0 + i, Math.sin(ph) * vol * Math.min(1, t / 0.012) * Math.min(1, (d - t) / 0.05));
  }
}

// ---- the sounds, by the names the app plays ----

const SOUNDS = {
  // the sound switch turned on (the web's 🔊)
  open: (t) => beep(t, 660, 0.1),
  // a purchase and anything that went through (office3d.js buy: 880 then 1174 Hz)
  ok: (t) => { beep(t, 880, 0.08, 'triangle', 0.04); beep(t, 1174, 0.14, 'triangle', 0.04, 0.09); },
  // a loss (reward with a negative value)
  no: (t) => beep(t, 180, 0.2, 'sawtooth', 0.03),
  // coins land (reward: 880 Hz, then 1320 Hz 90 ms later)
  coin: (t) => { beep(t, 880, 0.09, 'triangle', 0.05); beep(t, 1320, 0.12, 'triangle', 0.05, 0.09); },
  // a coin reaching its person (chime(), 1400-2100 Hz; the app varies the pitch)
  chime: (t) => beep(t, 1750, 0.07, 'triangle', 0.025),
  // a clap, sent or seen
  clap: (t) => beep(t, 880, 0.06, 'triangle', 0.03),
  // a knock on a focus room's door: two knocks
  knock: (t) => { beep(t, 180, 0.06, 'square', 0.03); beep(t, 170, 0.06, 'square', 0.03, 0.25); },
  // a level-up: C, E, G
  level_up: (t) => { beep(t, 523, 0.12, 'triangle'); beep(t, 659, 0.12, 'triangle', 0.05, 0.12); beep(t, 784, 0.25, 'triangle', 0.05, 0.24); },
  // a high five's slap
  five: (t) => beep(t, 1046, 0.08, 'square', 0.03),
  // a hello hug: G, then C
  hug: (t) => { beep(t, 784, 0.09, 'sine', 0.04); beep(t, 1046, 0.12, 'sine', 0.04, 0.12); },
  // a person dropping in lands (220-300 Hz; the app varies the pitch)
  drop: (t) => beep(t, 260, 0.07, 'triangle', 0.03),
  // feel C: a combo grows, and a fever starts (the web is quiet here; short and in the same voice)
  combo: (t) => { beep(t, 1046, 0.07, 'triangle', 0.04); beep(t, 1568, 0.1, 'triangle', 0.04, 0.07); },
  fever: (t) => { [523, 659, 784, 1046].forEach((f, i) => beep(t, f, i === 3 ? 0.3 : 0.1, 'triangle', 0.05, i * 0.08)); },
  // padel: a swing, a bounce, the ball on the glass
  swing: (t) => beep(t, 470, 0.04, 'triangle', 0.02),
  bounce: (t) => beep(t, 300, 0.04, 'sine', 0.02),
  glass: (t) => beep(t, 180, 0.06, 'square', 0.012),
  // the smack kit (SMK_SFX at weight 1: v = 0.87), the bonk under every hit, and the birds that circle after
  smack_clack: (t) => { for (let i = 0; i < 8; i++) tone(t, 1700 + 1600 * rand(), 1400 + 1200 * rand(), 0.04, 'square', 0.022 * 0.87, i * (0.022 + 0.023 * rand())); noise(t, 0.12, 3200, 1500, 0.07 * 0.87); },
  smack_squeak: (t) => { tone(t, 650, 1900, 0.12, 'square', 0.035 * 0.87); tone(t, 1900, 820, 0.24, 'square', 0.03 * 0.87, 0.12); },
  smack_crunch: (t) => { noise(t, 0.24, 1900, 380, 0.13 * 0.87, 0, 0.7, 'lowpass'); for (let i = 0; i < 6; i++) noise(t, 0.03, 3400, 2200, 0.06 * 0.87, i * 0.03); },
  smack_boing: (t) => { tone(t, 105, 540, 0.4, 'sine', 0.1 * 0.87); tone(t, 210, 720, 0.32, 'triangle', 0.03 * 0.87, 0.03); },
  smack_splat: (t) => { noise(t, 0.32, 2400, 170, 0.14 * 0.87, 0, 0.8, 'lowpass'); tone(t, 160, 55, 0.2, 'sine', 0.07 * 0.87); },
  smack_clang: (t) => { [523, 1247, 1873, 2690].forEach((f, i) => tone(t, f, f * 0.985, 1.1 - i * 0.18, i ? 'sine' : 'triangle', (0.06 - i * 0.012) * 0.87)); noise(t, 0.05, 5200, 3000, 0.08 * 0.87); },
  smack_zap: (t) => { tone(t, 1500, 70, 0.36, 'sawtooth', 0.05 * 0.87); noise(t, 0.36, 6400, 800, 0.07 * 0.87, 0, 2); },
  smack_thud: (t) => { tone(t, 95, 36, 0.48, 'sine', 0.17 * 0.87); noise(t, 0.2, 620, 110, 0.13 * 0.87, 0, 0.7, 'lowpass'); },
  bonk: (t) => tone(t, 150, 60, 0.14, 'sine', 0.08 * 0.87),
  tweets: (t) => { [0, 0.18, 0.36, 0.54].forEach((at, i) => tone(t, 2500 + i * 280, 3500 + (i % 2) * 300, 0.07, 'sine', 0.022, at)); },
  // the smack's wind-up (smackPre: sfxNoise(0.2, 400, 2600, 0.05 + 0.01 * heavy, 0, 1.4)), made for weight 1; the
  // app plays it louder for heavier smackers. Last in the list: the seeded random numbers above stay the same.
  whoosh: (t) => noise(t, 0.2, 400, 2600, 0.06, 0, 1.4),
  // the padel game's own (one tone each, as the reference game's: f0 → f1 over d, its volume × 0.4 so the six sit
  // with the office's sounds); after the noise sounds, so those stay the same
  pd_hit: (t) => tone(t, 320, 160, 0.1, 'sine', 0.12 * 0.4),
  pd_smash: (t) => tone(t, 200, 50, 0.25, 'square', 0.22 * 0.4),
  pd_glass: (t) => tone(t, 1900, 1500, 0.22, 'triangle', 0.06 * 0.4),
  pd_point: (t) => tone(t, 520, 880, 0.18, 'triangle', 0.08 * 0.4),
  pd_coffee: (t) => tone(t, 380, 1100, 0.35, 'sine', 0.07 * 0.4),
  pd_win: (t) => tone(t, 440, 1320, 0.6, 'triangle', 0.09 * 0.4),
  // the soccer match's own: a kick, the referee's whistle (one blast; three at half and full time), the crowd at a
  // goal (four bands of noise coming in one after another, fading over two seconds and more)
  // (the kick's thump is all under 200 Hz, where a phone's speaker gives nothing: the leather's short knock over it is
  // what a phone plays)
  sc_kick: (t) => { tone(t, 170, 70, 0.11, 'sine', 0.08 * 0.4); noise(t, 0.06, 1800, 300, 0.035, 0, 1, 'lowpass'); noise(t, 0.03, 1500, 1000, 0.14, 0, 1.2); },
  sc_whistle: (t) => whistle(t, 0.38),
  sc_whistle3: (t) => { whistle(t, 0.2); whistle(t, 0.2, 0.3); whistle(t, 0.7, 0.6); },
  sc_cheer: (t) => { [[0, 2.6, 520], [0.12, 2.4, 900], [0.25, 2.2, 1400], [0.4, 1.8, 2100]].forEach(([at, d, f]) => noise(t, d, f, f * 0.8, 0.045, at, 0.9)); },
};
// longer than the 1.4 s the others fit in
const LENGTH = { sc_cheer: 3.0 };

// ---- WAV out ----

function wav(samples) {
  const n = samples.length, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return buf;
}

mkdirSync(OUT, { recursive: true });
let total = 0;
for (const [name, make] of Object.entries(SOUNDS)) {
  const tr = new Track(LENGTH[name] ?? 1.4);
  make(tr);
  // trim the silence at the end (below -66 dB), keep 10 ms after the last sound
  let end = tr.s.length;
  while (end > 1 && Math.abs(tr.s[end - 1] * GAIN) < 0.0005) end--;
  end = Math.min(tr.s.length, end + Math.round(0.01 * SR));
  const out = tr.s.subarray(0, end).map((v) => v * GAIN);
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak > 0.98) for (let i = 0; i < out.length; i++) out[i] *= 0.98 / peak;   // never clip
  const file = join(OUT, name + '.wav');
  const bytes = wav(out);
  writeFileSync(file, bytes);
  total += bytes.length;
  console.log(`${name}.wav  ${(out.length / SR).toFixed(2)} s  peak ${Math.min(peak, 0.98).toFixed(2)}`);
}
console.log(`${Object.keys(SOUNDS).length} sounds, ${(total / 1024).toFixed(0)} KB in ${OUT}`);
