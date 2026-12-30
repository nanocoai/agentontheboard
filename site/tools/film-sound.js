// SPDX-License-Identifier: Apache-2.0
// The rhythm under the launch film, made of the sounds of the house (web/public/house/noise.js): keys that somebody types on are the
// cymbals, a plank is the snare drum, a soft bump the bass drum; an electric piano, wooden bars, bells, and at the end the robots sing.
// film.mjs runs it in a page of the demo. What the world itself plays in each scene is laid over it (film-join.js).
//   score({ at: { scene: its first beat }, beats: all of them })   → the samples, 48000 a second, left and right in turn
const { Noise } = await import('/world/house/noise.js'), { note } = await import('/world/engine/sound.js'), B = 0.6, S = B / 4;
let seed = 7; const dice = () => (seed = seed * 48271 % 2147483647) / 2147483647;
globalThis.score = async ({ at, beats }) => {
  const long = beats * B + 0.05, own = window.AudioContext, old = Math.random; Math.random = dice; let clock = 0; window.AudioContext = function () { const c = new OfflineAudioContext(2, Math.round(48000 * long), 48000); c.resume = () => Promise.resolve(); return c; };
  const n = new Noise(); n.s = {}; Object.defineProperty(n, 'now', { get: () => clock }); try { n.wake(); } finally { window.AudioContext = own; } n.out.gain.value = 1.5;
  // ---- the players. b: a beat, k: how loud
  const T = (b) => Math.max(0, b * B), play = (b, f) => { clock = T(b); f(clock); clock = 0; };
  const kick = (b, k = 1) => play(b, (t) => { n.thump(62, 0.3, 0.34 * k); n.hiss(n.bus(0.03 * k, 0, 0.05), t, 0.012, 0.6, 1400, 1); });
  const wood = (b, k = 1) => play(b, (t) => { const o = n.bus(0.12 * k, 0.12, 0.35), hz = 330; n.tone(o, 'triangle', hz, t, 0.07, 0.8, { slide: 0.86, attack: 0.002 }); n.tone(o, 'sine', hz * 2.4, t, 0.035, 0.35); n.hiss(o, t, 0.05, 0.55, 1900, 0.8); });
  const type = (b, k = 1) => play(b, (t) => { const o = n.bus(0.062 * k, dice() * 0.9 - 0.45, 0.2); n.hiss(o, t, 0.014, 0.7, 2300 + dice() * 1500, 2); n.tone(o, 'triangle', 280 + dice() * 110, t, 0.018, 0.3); });
  const bass = (b, m, l = 1, k = 1) => n.bass(m, T(b), l * B, 0.24 * k);
  const chord = (b, list, l = 3, k = 1, roll = 0.02) => list.forEach((m, i) => n.keys(m, T(b) + i * roll, l * B, 0.055 * k, i * 0.16 - 0.24));
  const bar = (b, m, k = 1, pan = 0.15) => n.mallet(note(m), { loud: 0.13 * k, at: T(b), long: 0.9, wet: 0.5, pan }), bell = (b, m, k = 1, l = 2.4) => n.bell(note(m), { loud: 0.06 * k, at: T(b), long: l, pan: -0.2 }), pad = (b, list, l, k = 1, bright = 1100) => n.pad(list.map(note), { loud: 0.034 * k, at: T(b), long: l * B, bright }), sing = (b, m, l, k = 1, pan = 0) => n.voice(note(m), { long: l * B, loud: 0.05 * k, at: T(b), pan, kind: 0 });
  const rise = (b, l, k = 1) => play(b, (t) => { const s = n.ctx.createBufferSource(), f = n.ctx.createBiquadFilter(), g = n.ctx.createGain(); s.buffer = n.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(2600, t + l * B); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 * k, t + l * B - 0.03); g.gain.linearRampToValueAtTime(0.0001, t + l * B); s.connect(f).connect(g).connect(n.bus(1, 0, 0.3)); s.start(t); s.stop(t + l * B + 0.05); });
  /** The large bump: low, short and dry, and the air that goes with it. */
  const boom = (b, k = 1) => play(b, (t) => { n.thump(47, 0.95, 0.8 * k); n.thump(92, 0.28, 0.5 * k); n.hiss(n.bus(0.3 * k, 0, 0.5), t, 0.55, 0.7, 620, 0.5, 'lowpass', 0.3); });
  // ---- the harmony: F, a minor, B flat, C. [bass, hand, the notes one may play above]
  const F = [41, [57, 60, 64, 67], [69, 72, 76, 77, 81]], A = [45, [55, 60, 64, 67], [67, 69, 72, 76, 79]], Bb = [46, [57, 62, 65, 69], [69, 70, 74, 77, 81]], C = [48, [58, 62, 65, 67], [67, 70, 72, 74, 79]], Dm = [38, [57, 60, 64, 65], [69, 72, 74, 77, 81]];
  // a tune for one bar of each: [quarter of a beat, which of the notes above]
  const TUNE = [[[0, 4], [3, 3], [6, 2], [8, 1], [11, 2], [14, 3]], [[0, 2], [3, 3], [6, 4], [10, 3], [12, 2]], [[0, 1], [2, 2], [6, 4], [9, 3], [12, 2], [14, 1]], [[0, 2], [4, 3], [8, 4], [12, 4], [14, 3]]];
  /** One bar (or less) of the groove. much: 0 only keys, 1 with bass, 2 with drums, 3 with everything */
  const groove = (b, [low, hand], much, { l = 4, tune = -1, k = 1, up = F[2] } = {}) => {
    for (let i = 0; i < l * 4; i++) { if (i % 2 === 0 || dice() < 0.3) type(b + i / 4 + (i % 2 ? 0.02 : 0), (i % 4 === 2 ? 1 : 0.62) * k * (i % 2 ? 0.5 : 1)); }
    if (much > 0) for (const [i, m, q] of [[0, low, 1.4], [6, low, 0.5], [8, low + 7, 1], [14, low + 12, 0.45]]) if (i < l * 4) bass(b + i / 4, m, q, k);
    if (much > 1) { for (const i of [0, 7, 8]) if (i < l * 4) kick(b + i / 4, (i === 7 ? 0.45 : 1) * k); for (const i of [4, 12]) if (i < l * 4) wood(b + i / 4, k); }
    if (much > 0) for (const [i, q] of [[0, 1.6], [6, 0.7], [11, 1.2]]) if (i < l * 4) chord(b + i / 4, hand, q, (i ? 0.72 : 1) * k, i ? 0.004 : 0.018);
    if (tune >= 0) for (const [i, x] of TUNE[tune]) if (i < l * 4) { bar(b + i / 4, up[x], (i % 8 ? 0.8 : 1) * k); if (much > 2) bell(b + i / 4, up[x] + 12, 0.32 * k, 0.8); }
  };
  // ---- the film
  let o = at.open; pad(o - 0.0, [41, 48, 57, 64], 2.2, 0.9, 700); for (let i = 0; i < 8; i++) type(o + i / 4, 0.35 + i * 0.09); rise(o + 0.25, 1.75, 1.1);
  boom(o + 2, 1); chord(o + 2, [53, ...F[1], 72], 5, 1.5, 0.012); [77, 81, 84].forEach((m, i) => bell(o + 2 + i * 0.06, m, 0.9, 3)); bass(o + 2, 29 + 12, 3, 1.1);
  groove(o + 4, F, 0, { l: 2, k: 0.8 }); groove(o + 6, A, 2, { tune: 1, k: 0.86, up: A[2] }); groove(o + 10, Bb, 2, { l: 3, tune: 2, k: 0.92, up: Bb[2] });
  // the doors: nearly nothing. Then four things, four beats, and everybody is there
  o = at.room; pad(o, [41, 48, 53, 57], 1.4, 0.6, 700); for (const i of [2, 3, 4]) type(o + i, 0.8); bar(o + 2.4, 72, 0.7); bar(o + 2.9, 69, 0.6); bar(o + 3.4, 65, 0.6); bar(o + 4, 60, 0.7); rise(o + 4, 1, 0.5);
  [[5, 65, F], [6, 69, A], [7, 70, Bb], [8, 72, C]].forEach(([i, m, [low, hand]]) => { play(o + i, () => n.thump(70, 0.34, 0.5)); bass(o + i, low, 0.8, 1); chord(o + i, hand, 0.8, 1.1, 0.004); bar(o + i, m + 12, 1); wood(o + i + 0.5, 0.7); type(o + i + 0.25, 0.7); type(o + i + 0.75, 0.8); });
  o = at.party; kick(o, 1); groove(o, F, 3, { tune: 0, k: 1.05 }); [65, 69, 72].forEach((m, i) => sing(o + 2, m, 0.5, 1, i * 0.4 - 0.4)); [65, 70, 74].forEach((m, i) => sing(o + 3, m, 0.7, 1, i * 0.4 - 0.4));
  // the bar, the press, the log; then the crane alone, and after its bump everything at once
  o = at.build; groove(o, Dm, 2, { l: 2.5, tune: 0, k: 0.9, up: Dm[2] }); groove(o + 2.75, Dm, 0, { l: 1.75, k: 0.7 }); for (let i = 0; i < 9; i++) type(o + 5 + i / 4, 0.55 + 0.04 * i); [5, 6, 7].forEach((i, x) => { bass(o + i, 36, 0.4, 0.8); bar(o + i, [60, 64, 67][x], 0.55); }); pad(o + 5, [48, 55, 58, 62], 3, 0.8, 900); o -= 1;
  pad(o + 9, [46, 53, 57, 60, 64], 4.4, 1.2, 1300); [9, 10, 11, 12].forEach((i) => { bass(o + i, 34 + 12, 0.35, 0.7); type(o + i + 0.5, 0.5); }); [77, 76, 72, 74].forEach((m, i) => bell(o + 9 + i, m, 0.55)); pad(o + 13, [48, 55, 60, 65], 2.4, 0.9, 1000); for (const i of [13, 13.5, 14, 14.5, 15]) bar(o + i, 60, 0.42); rise(o + 15.6, 1.4, 0.9);
  boom(o + 17, 1.12); chord(o + 17, [53, ...F[1], 72], 4, 1.6, 0.012); bass(o + 17, 41, 2.4, 1.2); [77, 81, 84, 88].forEach((m, i) => bell(o + 17 + i * 0.06, m, 0.9, 3)); groove(o + 18, Bb, 1, { l: 2, k: 0.7 }); groove(o + 20, C, 3, { l: 3, tune: 3, k: 1, up: C[2] });
  o = at.pool; groove(o, F, 3, { tune: 0, k: 1 }); o = at.cinema; groove(o, Bb, 3, { tune: 2, k: 0.95, up: Bb[2] });
  if (at.robot !== undefined) groove(at.robot, C, 3, { tune: 3, k: 0.95, up: C[2] });
  // somebody waits: a clock, and nothing else. Two taps. Then the bill
  o = at.ping; for (let i = 0; i < 11; i++) if (i / 2 < 5.4) bar(o + i / 2, i % 2 ? 60 : 65, 0.5, i % 2 ? 0.3 : -0.3); bass(o, 38, 0.5, 0.6); bass(o + 2, 38, 0.5, 0.6); bass(o + 4, 36, 0.5, 0.7); rise(o + 4.9, 1.05, 0.7); boom(o + 6, 0.62); [[7, 65], [7.25, 64], [7.5, 63], [7.75, 62]].forEach(([i, m]) => n.keys(m, T(o + i), i > 7.6 ? 0.7 : 0.16, 0.09, 0));
  // the evening: four floors, a chord higher with each, and the name with all of them
  o = at.end; pad(o, [41, 48, 53, 57], 2, 0.9, 900); [[1, F, 65], [2, [43, [58, 62, 65, 69]], 67], [3, A, 69], [4, Bb, 70]].forEach(([i, [low, hand], m]) => { play(o + i, () => { n.thump(56, 0.5, 0.62); n.thump(110, 0.16, 0.3); }); bass(o + i, low, 0.9, 1); chord(o + i, hand, 0.9, 1.1, 0.006); bar(o + i, m + 12, 1); type(o + i + 0.25, 0.6); type(o + i + 0.5, 0.8); type(o + i + 0.75, 0.6); });
  pad(o + 5, [41, 48, 53, 57, 60, 64], 7, 1.5, 1500); boom(o + 5, 0.5); groove(o + 5, F, 2, { l: 3, tune: 0, k: 0.8 }); [65, 69, 72, 76].forEach((m, i) => sing(o + 5, m, 2.6, 1, i * 0.4 - 0.6)); [65, 70, 74, 77].forEach((m, i) => sing(o + 8, m, 1.7, 0.9, i * 0.4 - 0.6)); chord(o + 8, Bb[1], 2, 1, 0.02); bass(o + 8, 46, 1.6, 0.9);
  [65, 69, 72, 77].forEach((m, i) => sing(o + 10, m, 1.6, 0.9, i * 0.4 - 0.6)); chord(o + 10, [53, ...F[1], 72, 77], 4, 1.3, 0.05); bass(o + 10, 41, 2, 1); [77, 81, 84, 89].forEach((m, i) => bell(o + 10 + i * 0.12, m, 0.8, 3));
  Math.random = old; const r = await n.ctx.startRendering(), [l, q] = [r.getChannelData(0), r.getChannelData(1)], out = new Float32Array(l.length * 2); for (let i = 0; i < l.length; i++) { out[2 * i] = l[i]; out[2 * i + 1] = q[i]; } const u = new Uint8Array(out.buffer); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t);
};
