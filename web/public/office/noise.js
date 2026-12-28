// What one hears. The tower has lift music: a small bossa from the speaker of the lift, dull and far in the rooms, clear in the
// cabin. The robots on the stage sing its tune, the rings of the slide play it note by note, the red button stops it like a
// tape, and in space it comes back as a slow music box. Every kind of room has small sounds of its own.
import { Sound, note } from '../engine/sound.js'
const { min, max, abs, hypot, random, sin, floor } = Math, T = 60 / 124, E = T / 2
// eight bars: bass note, the hand of the keys; and the tune: [eighth, note, how many eighths]
const CHORDS = [[41, 57, 60, 64, 67], [41, 57, 60, 64, 67], [43, 58, 62, 65, 69], [36, 58, 62, 64, 69], [45, 55, 60, 64, 67], [38, 54, 60, 63, 69], [43, 58, 62, 65, 69], [36, 58, 60, 65, 69]]
const TUNE = [[0, 69, 3], [3, 72, 1], [4, 76, 2], [6, 74, 2], [8, 72, 5], [13, 69, 1], [14, 67, 2], [16, 70, 3], [19, 74, 1], [20, 77, 2], [22, 76, 2], [24, 74, 4], [28, 72, 2], [30, 70, 2], [32, 72, 3], [35, 76, 1], [36, 79, 2], [38, 76, 2], [40, 78, 3], [43, 75, 1], [44, 74, 4], [48, 70, 2], [50, 74, 2], [52, 77, 3], [55, 81, 1], [56, 79, 6]]
const FIVE = [53, 55, 57, 60, 62], up = n => FIVE[((n % 5) + 5) % 5] + 12 * floor(n / 5), PITCH = [1, 0.86, 0.72, 1.22, 1.08, 1.4, 1.5, 1.8]
export class Office extends Sound {
  constructor() { super(); this.level = 2; this.i = 0; this.play = 'bossa'; this.wait = 1; this.told = {} }
  begin() {
    const c = this.ctx, band = this.band = c.createGain(), f = this.dull = c.createBiquadFilter(), w = this.bandWet = c.createGain(); f.type = 'lowpass'; f.frequency.value = 1500; band.gain.value = 0.0001; band.connect(f).connect(this.out); w.gain.value = 0; f.connect(w).connect(this.wet)
    // the engines: a deep noise and two strings that rub against each other, behind one more filter
    const roar = this.roarGain = c.createGain(), low = this.roarLow = c.createBiquadFilter(), n = c.createBufferSource(); roar.gain.value = 0; low.type = 'lowpass'; low.frequency.value = 200; low.Q.value = 0.4; n.buffer = this.noise; n.loop = true; n.connect(low); n.start(); const b = c.createGain(), l2 = c.createBiquadFilter(); b.gain.value = 0.5; l2.type = 'lowpass'; l2.frequency.value = 130; for (const hz of [36.5, 41.2, 54.8]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.connect(l2); o.start() } l2.connect(b).connect(roar); low.connect(roar); roar.connect(this.out)
    this.motor = this.stream(230, 3.2); this.rush = this.stream(620, 0.6); this.wind = this.stream(420, 0.5); this.air = this.stream(260, 0.4, 'lowpass'); this.rack = this.stream(118, 7); this.jet = this.stream(760, 0.55); this.from = this.now + 0.25
  }
  // the music goes through its own filter, everything else straight out
  bus(loud, pan = 0, wet = 0.4) { if (!this.to) return super.bus(loud, pan, wet); const g = this.ctx.createGain(), p = this.ctx.createStereoPanner(); g.gain.value = loud; p.pan.value = max(-1, min(1, pan)); g.connect(p); p.connect(this.to); return g }
  // where something is for the ear: how loud, and on which side
  at(x, y, z, near = 4) { const c = this.s.camera, e = c.matrixWorld.elements, X = x - c.position.x, Y = y - c.position.y, Z = z - c.position.z, d = hypot(X, Y * 1.6, Z); return { loud: 1 / (1 + (d / near) ** 2), pan: d > 0.3 ? (X * e[0] + Y * e[1] + Z * e[2]) / d * 0.75 : 0, d } }
  // ---- instruments
  keys(n, at, long, loud, pan) { const b = this.bus(loud, pan, 0.3), hz = note(n); this.tone(b, 'sine', hz, at, long, 0.8, { attack: 0.006 }); this.tone(b, 'triangle', hz, at, long * 0.6, 0.18, { attack: 0.008 }); this.tone(b, 'sine', hz * 7.02, at, 0.09, 0.05) }
  bass(n, at, long, loud) { const b = this.bus(loud, 0, 0.05), hz = note(n); this.tone(b, 'sine', hz, at, long, 0.95, { attack: 0.012 }); this.tone(b, 'triangle', hz * 2, at, long * 0.5, 0.16, { attack: 0.01 }) }
  whistle(n, at, long, loud, pan = 0.15) { const c = this.ctx, b = this.bus(loud, pan, 0.5), o = c.createOscillator(), v = c.createOscillator(), d = c.createGain(), g = c.createGain(), hz = note(n); o.type = 'sine'; o.frequency.setValueAtTime(hz * 0.965, at); o.frequency.exponentialRampToValueAtTime(hz, at + 0.07); v.frequency.value = 5.3; d.gain.setValueAtTime(0, at); d.gain.linearRampToValueAtTime(hz * 0.009, at + min(0.5, long)); v.connect(d).connect(o.frequency); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.8, at + 0.05); g.gain.setValueAtTime(0.8, at + long * 0.75); g.gain.exponentialRampToValueAtTime(0.0001, at + long + 0.08); o.connect(g).connect(b); o.start(at); v.start(at); o.stop(at + long + 0.1); v.stop(at + long + 0.1); this.hiss(b, at, long * 0.9, 0.05, hz * 2, 5) }
  thump(hz, long, loud, pan = 0) { const t = this.now, b = this.bus(loud, pan, 0.35); this.tone(b, 'sine', hz, t, long, 0.95, { slide: 0.42, attack: 0.003 }); this.hiss(b, t, long * 0.3, 0.3, hz * 5, 0.7, 'lowpass') }
  // ---- one eighth of the music
  beat(i, at) {
    const k = i % 64, bar = floor(k / 8), e = k % 8, c = CHORDS[bar], [r, ...hand] = c, round = floor(i / 64), stage = this.told.kind === 'theatre' || this.told.kind === 'studio'
    this.hiss(this.bus(e % 2 ? 0.03 : 0.045, 0.35), at, 0.045, 0.5, 7800, 0.8, 'highpass'); if ([0, 3, 6, 10, 13].includes(k % 16)) { const b = this.bus(0.05, -0.3); this.hiss(b, at, 0.03, 0.6, 1750, 5); this.tone(b, 'triangle', 860, at, 0.03, 0.4) } if (e % 4 === 0) this.tone(this.bus(0.1), 'sine', 66, at, 0.13, 0.9, { slide: 0.6, attack: 0.003 })
    if (e === 0) this.bass(r, at, E * 2.7, 0.24); if (e === 3) this.bass(r + 7, at, E * 0.9, 0.19); if (e === 4) this.bass(r + 7, at, E * 2.7, 0.22); if (e === 7) this.bass(r, at, E * 0.9, 0.18)
    if ([1, 3, 6, 9, 11, 14].includes(k % 16)) hand.forEach((n, j) => this.keys(n, at + j * 0.006, E * (k % 16 === 6 ? 2.6 : 1.5), 0.085, j * 0.16 - 0.24))
    if (round % 3 < 2 || stage) for (const [b, n, l] of TUNE) if (b === k) { if (!stage) this.whistle(n, at, l * E * 0.92, 0.085); else { const p = this.told.stage; this.to = null; this.voice(note(n - 12), { at, long: l * E * 0.9, loud: 0.42 * p.loud, pan: p.pan, kind: bar % 3 }); if (l > 1) this.voice(note(n - 17 + (bar % 2)), { at, long: l * E * 0.9, loud: 0.2 * p.loud, pan: p.pan + 0.2, kind: 1 }); this.to = this.band } }
    if (round % 3 === 2 && !stage && [9, 26, 41, 60].includes(k)) this.keys(hand[3] + 12, at, E * 4, 0.05, 0.3)
  }
  // the same tune far out: bells, half as fast, and a wide soft chord
  box(i, at) { const k = i % 128, c = CHORDS[floor(k / 16)]; if (k % 16 === 0) { this.to = null; this.pad(c.slice(1).map(n => note(n)), { at, long: E * 30, loud: 0.02, bright: 620 }); this.to = this.band } for (const [b, n, l] of TUNE) if (b * 2 === k) this.bell(note(n + 12), { at, loud: 0.075, pan: sin(k) * 0.5, long: 1.6 + l * 0.5 }); if (k % 8 === 4) this.bell(note(c[1 + (k >> 3) % 4] + 12), { at, loud: 0.028, pan: -sin(k * 0.7) * 0.6, long: 2.2 }) }
  // ---- every frame
  run(dt) {
    if (!this.on || !this.from) return; const { s } = this, { game, launch, lift } = s, { me } = game, t = this.now, film = !!launch.film, shot = film ? launch.film[launch.i] : '', space = launch.state === 'space' && !film || shot === 'orbit', kind = game.mode === 'me' ? me.inRoom?.room?.kind ?? '' : '', set = (p, v, slow = 0.25) => p.setTargetAtTime(v, t, slow); this.told.kind = kind
    if (kind === 'theatre' || kind === 'studio') { const p = me.inRoom; this.told.stage = this.at(p.x * 1.22, p.y + 1.3, p.z * 1.22, 7) }
    // how the music comes to the ear
    const inside = me.mode === 'lift' && game.mode === 'me', r = hypot(me.pos.x, me.pos.z), tower = game.mode === 'tower' || game.mode === 'flight', stage = kind === 'theatre' || kind === 'studio', quiet = film && shot !== 'orbit' && shot !== 'welcome'
    const loud = quiet ? 0 : space ? 1 : tower ? 0.85 : inside ? 1.05 : stage ? 1 : 0.64 + 0.26 * max(0, 1 - max(0, r - 3) / 6), clear = space ? 9000 : tower ? 5200 : inside ? 7000 : stage ? 6000 : 900 + 1500 * max(0, 1 - max(0, r - 3) / 7); if (!this.stopped) { set(this.band.gain, loud, quiet ? 0.08 : 0.35); set(this.dull.frequency, clear, 0.3); set(this.bandWet.gain, space ? 0.9 : stage ? 0.45 : tower ? 0.5 : 0.22) }
    // notes a little ahead of time
    const play = space ? 'box' : 'bossa'; if (play !== this.play) { this.play = play; this.i = 0; this.from = t + (play === 'box' ? 1.6 : 0.3) } if (this.from + this.i * E < t - 0.4) { this.from = t + 0.1 - this.i * E } if (quiet) this.from = max(this.from, t + 0.2 - this.i * E); while (!quiet && this.from + this.i * E < t + 0.24) { const at = max(t, this.from + this.i * E); this.to = this.band; try { this.play === 'box' ? this.box(this.i, at) : this.beat(this.i, at) } finally { this.to = null } this.i++ }
    // the engines: outside a storm, in a room a tremble in the walls
    const out = shot === 'fire' || shot === 'dive' || shot === 'touch', burn = launch.burn, far = shot === 'fire' ? 1 / (1 + (launch.H / 260) ** 2) : 1; set(this.roarGain.gain, burn * (out ? 0.19 : shot === 'burnBack' ? 0.11 : 0.12) * (0.35 + 0.65 * far), 0.12); set(this.roarLow.frequency, out ? 240 + 1300 * burn * far : 170 + 60 * burn, 0.15); if (burn > 0.25 && random() < dt * 26 * burn) this.hiss(this.bus(0.09 * burn * far * (out ? 1 : 0.25), random() * 1.4 - 0.7, 0.3), t, 0.05 + random() * 0.09, 0.7, out ? 500 + random() * 900 : 300, 1.2)
    if (shot === 'climb' && burn > 0.1 && random() < dt * 22 * burn) this.glass(0.05 * burn)
    // streams that follow what happens
    const v = abs(lift.v), near = this.at(0, lift.y + 1.2, 0, 5).loud; this.motor(space ? 0 : min(0.05, v * 0.008) * (inside ? 0.8 : near), 0.75 + v * 0.09); if (this.wasV && !v && !film && (inside || near > 0.3)) this.ding(near); this.wasV = v
    this.air(space ? 0.006 : tower ? 0.02 : 0.011, tower ? 1.6 : 0.9); const sp = s.journey?.speed ?? 0; this.wind(tower ? 0.016 + 0.01 * sin(game.t * 0.5) : shot === 'climb' ? 0.02 + 0.13 * sp * sp : shot === 'burnBack' ? 0.09 * sp : 0, 1 + 0.3 * sin(game.t * 0.7) + 3.4 * sp * sp); { const fly = me.mode === 'float' && game.mode === 'me' ? s.weight.burn : 0; this.jet(fly * 0.055, 0.7 + 0.75 * fly + 0.03 * min(12, me.speed)); this.rack(kind === 'server' ? 0.3 : space && !film ? 0.16 / (1 + (r / 1.7) ** 2) * s.apart.power.value : 0, 1) } this.rush(me.mode === 'slide' && !film ? min(0.17, 0.012 + max(0, me.fast - 1.5) * 0.017) : shot === 'dive' ? 0.03 + 0.12 * (launch.t / 3.1) ** 2 : 0, me.mode === 'slide' ? 0.55 + me.fast * 0.09 : 0.6 + launch.t * 0.5)
    this.wait -= dt; if (this.wait < 0 && game.mode === 'me' && me.mode === 'walk' && !space) this.wait = this.room(kind)
  }
  // the stars rush past: everything rises until it stops dead
  warp(long = 2.3) { if (!this.on) return; const t = this.now, b = this.bus(0.07, 0, 0.5); for (const [hz, k] of [[55, 1], [82.5, 0.7], [110.4, 0.6], [165, 0.35]]) this.tone(b, 'sawtooth', hz, t, long, 0.4 * k, { slide: 5.2, attack: long * 0.7 }); this.tone(b, 'sine', 220, t, long, 0.6, { slide: 6, attack: long * 0.8 }) }
  // small sounds of the rooms; gives back how long until the next one
  room(kind) {
    const pan = random() * 1.4 - 0.7, t = this.now
    if (kind === 'desks' || kind === 'lab') { let at = t; const b = this.bus(0.11 + random() * 0.07, pan, 0.25); for (let i = 0, n = 4 + floor(random() * 9); i < n; i++) { this.hiss(b, at, 0.016, 0.7, 1900 + random() * 1700, 2.2); this.tone(b, 'triangle', 300 + random() * 160, at, 0.02, 0.35); at += 0.07 + random() * 0.09 } if (random() < 0.3) this.bell(note(up(12 + floor(random() * 5))), { loud: 0.04, pan, at: at + 0.1, long: 0.7 }); if (kind === 'lab') this.tone(this.bus(0.09, -pan, 0.5), 'sine', 260 + random() * 300, at, 0.12, 0.8, { slide: 1.9 }); return 0.8 + random() * 2.2 }
    if (kind === 'kitchen') { if (random() < 0.35) this.hiss(this.bus(0.24, pan, 0.4), t, 0.9 + random(), 0.5, 3600, 0.6, 'bandpass', 0.7); else for (let i = 0; i < 2; i++) this.bell(2100 + random() * 900, { loud: 0.05, pan, at: t + i * 0.09, long: 0.35 }); return 1.6 + random() * 3 }
    if (kind === 'library') { if (random() < 0.5) this.hiss(this.bus(0.16, pan, 0.3), t, 0.22, 0.6, 3000, 0.7, 'bandpass', 1.8); else for (let i = 0; i < 4; i++) this.mallet(i % 2 ? 1180 : 1500, { loud: 0.05, pan: 0.4, at: t + i * 0.5, long: 0.06 }); return 2.4 + random() * 3 }
    if (kind === 'garden') { this.bird(pan); return 0.7 + random() * 2.6 }
    if (kind === 'meet') { this.babble(PITCH[floor(random() * 6)], { loud: 0.05, pan, n: 2 + floor(random() * 4) }); return 1 + random() * 2 }
    if (kind === 'server') { this.tone(this.bus(0.05, pan, 0.4), 'square', 900 + floor(random() * 5) * 220, t, 0.05, 0.5); return 0.25 + random() * 1.1 }
    if (kind === 'nap') { const b = this.bus(0.16, pan, 0.4); this.hiss(b, t, 1.1, 0.4, 260, 3, 'bandpass', 1.7); this.tone(b, 'sine', 230, t + 1.35, 0.9, 0.25, { slide: 0.55, attack: 0.3 }); return 3.2 }
    if (random() < 0.3) this.babble(PITCH[floor(random() * 6)], { loud: 0.025, pan, n: 3 }); return 2 + random() * 3
  }
  glass(loud) { this.bell(1500 + random() * 2600, { loud: loud * (0.4 + random()), pan: random() * 1.6 - 0.8, long: 0.12 + random() * 0.2 }) }
  ding(near = 1) { for (const [n, d] of [[81, 0], [77, 0.24]]) this.bell(note(n), { loud: 0.07 * (0.3 + 0.7 * near), at: this.now + d, long: 1.7 }) }
  // ---- you
  step(me) { if (!this.on) return; const k = me.inRoom?.room?.kind ?? '', soft = ['theatre', 'meet', 'studio', 'nap'].includes(k), moss = k === 'garden', wood = ['desks', 'library', 'play'].includes(k) && hypot(me.pos.x, me.pos.z) > 6.4 || me.on === 'bridge', t = this.now, b = this.bus(soft ? 0.045 : 0.075, this.foot = -(this.foot ?? 0.14), 0.25); this.tone(b, 'sine', (wood ? 150 : 190) + random() * 25, t, wood ? 0.1 : 0.06, 0.8, { slide: 0.6 }); this.hiss(b, t, moss ? 0.09 : 0.03, moss ? 0.5 : soft ? 0.12 : 0.32, moss ? 900 : wood ? 1200 : 2600 + random() * 500, 0.9); if (!soft && !moss) this.tone(b, 'triangle', 880 + random() * 90, t + 0.012, 0.018, 0.1) }
  hop() { if (!this.on) return; const t = this.now, b = this.bus(0.12, 0, 0.25); this.tone(b, 'triangle', 260, t, 0.17, 0.6, { slide: 2.5, attack: 0.01 }); this.hiss(b, t, 0.1, 0.16, 1500, 1, 'bandpass', 2) }
  land(me) { if (!this.on) return; this.step(me); this.thump(150, 0.13, 0.16); this.tone(this.bus(0.05, 0, 0.3), 'triangle', 420, this.now + 0.02, 0.12, 0.5, { slide: 0.5 }) }
  fly() { if (!this.on) return; this.hiss(this.bus(0.2, 0, 0.6), this.now, 1.1, 0.6, 420, 0.7, 'bandpass', 4); this.sparkle([0, 1, 2, 3, 4].map(n => note(up(n + 10))), { loud: 0.03, n: 7, gap: 0.05 }) }
  hello(p) {
    if (!this.on) return; const q = p ? this.at(p.at.x, p.at.y + 1, p.at.z, 5) : { loud: 1, pan: 0 }; if (q.loud < 0.08) return; const c = p?.cast ?? 0
    if (c > 5) { for (let i = 0; i < 2; i++) c === 6 ? this.voice(190, { long: 0.09, loud: 0.15 * q.loud, pan: q.pan, at: this.now + i * 0.19, kind: 0 }) : this.tone(this.bus(0.09 * q.loud, q.pan, 0.4), 'square', 700 + i * 350, this.now + i * 0.13, 0.08, 0.35); return }
    const h = PITCH[c] * 330; this.voice(h * 1.1, { long: 0.13, loud: 0.13 * q.loud, pan: q.pan, kind: 2 }); this.voice(h * 1.5, { long: 0.26, loud: 0.13 * q.loud, pan: q.pan, at: this.now + 0.16, kind: 0 })
  }
  // ---- lift, slide, ball, the open tower
  door() { if (!this.on) return; this.hiss(this.bus(0.1, 0, 0.4), this.now, 0.5, 0.45, 700, 1.2, 'bandpass', 1.8); this.ding(0.7) }
  call() { if (!this.on || this.now - (this.called ?? 0) < 1) return; this.called = this.now; this.mallet(note(77), { loud: 0.09, long: 0.4 }); this.mallet(note(81), { loud: 0.07, at: this.now + 0.09, long: 0.5 }) }
  go() { if (!this.on) return; this.turn = 0; this.hiss(this.bus(0.2, 0, 0.5), this.now, 0.6, 0.6, 500, 0.8, 'bandpass', 3); this.whee(1) }
  whee(k) { const c = this.ctx, t = this.now, b = this.bus(0.1 * k, 0, 0.5), o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(840, t + 0.28); o.frequency.exponentialRampToValueAtTime(610, t + 0.95); f.type = 'bandpass'; f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(2100, t + 0.4); f.Q.value = 3; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.06); g.gain.setValueAtTime(1, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 1); o.connect(f).connect(g).connect(b); o.start(t); o.stop(t + 1.05) }
  // every ring is the next note of the tune
  ring(f, fast = 4) { if (!this.on) return; const [, n] = TUNE[(this.turn = (this.turn ?? 0) + 1) % TUNE.length]; this.bell(note(n + 12), { loud: 0.09, long: 1.5, pan: sin(f) * 0.4 }); this.mallet(note(n), { loud: 0.12 }); if (fast > 7 && this.turn % 5 === 0) this.whee(0.7) }
  leave() { if (!this.on) return; this.pop({ loud: 0.2, hz: 480 }); this.sparkle([0, 2, 4].map(n => note(up(n + 10))), { loud: 0.05, n: 5, gap: 0.06 }) }
  tock(p, to) { if (!this.on || !p) return; const q = this.at(p.x, p.y + 0.8, p.z, 4.5); if (q.loud > 0.05) this.tone(this.bus(0.16 * q.loud, q.pan, 0.35), 'sine', to ? 1240 : 1060, this.now, 0.05, 0.8, { slide: 0.8, attack: 0.002 }) }
  unfold(on) { if (!this.on) return; const t = this.now; this.hiss(this.bus(0.16, 0, 0.6), t, 2.0, 0.5, on ? 380 : 1700, 0.5, 'bandpass', on ? 4 : 0.25); for (let i = 0; i < 16; i++) this.bell(note(up((on ? i : 15 - i) + 2)), { loud: 0.032, at: t + 0.15 + i * 0.09, pan: (on ? i : 15 - i) / 9 - 0.8, long: 1.4 }) }
  tick(f) { if (!this.on) return; this.mallet(note(up(floor(f / max(1, this.s.tower.floors) * 14) + 4)), { loud: 0.1, long: 0.45 }) }
  // ---- no weight
  puff() { if (!this.on) return; this.hiss(this.bus(0.09, 0, 0.3), this.now, 0.16, 0.7, 900, 0.8, 'bandpass', 2.2) }
  // force in metres a second; who: a robot, a pet, or nobody
  bump(force, at, who) {
    if (!this.on || this.now - (this.bumped ?? 0) < 0.07) return; const q = this.at(at.x, at.y, at.z, 4), l = min(1, force / 6) * q.loud; if (l < 0.03) return; this.bumped = this.now
    this.thump(who ? 260 : 170, 0.12 + 0.1 * l, 0.12 + 0.26 * l, q.pan); if (who && who.cast < 6) { const h = PITCH[who.cast] * 330; this.voice(h * 1.6, { long: 0.12, loud: 0.12 * q.loud, pan: q.pan, kind: 1 }); this.tone(this.bus(0.05 * q.loud, q.pan, 0.5), 'sine', 900 * PITCH[who.cast], this.now, 0.16, 0.6, { slide: 1.5 }) } else if (who) this.squeeze(700, { loud: 0.1 * q.loud, pan: q.pan })
  }
  grab(b) { if (!this.on) return; const t = this.now; this.tone(this.bus(0.09, 0, 0.35), 'sine', 340, t, 0.2, 0.8, { slide: 2.1, attack: 0.01 }); this.pop({ loud: 0.09, hz: 700 }); if (b.p) { if (b.p.cast < 6) { const h = PITCH[b.p.cast] * 330; this.voice(h * 1.2, { at: t + 0.08, long: 0.1, loud: 0.13, kind: 2 }); this.voice(h * 1.7, { at: t + 0.2, long: 0.2, loud: 0.12, kind: 0 }) } else this.hello(b.p) } }
  toss(b) {
    if (!this.on) return; const t = this.now; this.hiss(this.bus(0.2, 0, 0.4), t, 0.4, 0.7, 700, 0.8, 'bandpass', 3); this.thump(210, 0.12, 0.13); const c = b.p?.cast; if (c === undefined || c > 5) return
    // somebody who flies away sings a slide
    const h = PITCH[c] * 330; for (let i = 0; i < 5; i++) this.voice(h * (1.25 + 0.16 * i), { at: t + 0.06 + i * 0.1, long: 0.13, loud: 0.13 * (1 - i * 0.14), kind: 0 }); this.voice(h * 2.1, { at: t + 0.58, long: 0.5, loud: 0.06, kind: 0 })
  }
  lighter() { if (!this.on) return; const t = this.now; this.tone(this.bus(0.06, 0, 0.8), 'sine', 196, t, 1.5, 0.8, { slide: 2.02, attack: 0.3 }); this.sparkle([0, 1, 2, 3, 4].map(n => note(up(n + 11))), { loud: 0.028, n: 12, gap: 0.11 }); for (let i = 0; i < 5; i++) this.voice(330 * PITCH[i] * 1.2, { at: t + 0.25 + i * 0.09, long: 0.4, loud: 0.04, pan: i * 0.35 - 0.7, kind: 1 }) }
  // the floors let go of each other, one after the other, and a chord opens with them
  unlock() { if (!this.on) return; const t = this.now; for (let i = 0; i < 7; i++) { const b = this.bus(0.13 * (1 - i * 0.1), (i % 2 ? 0.5 : -0.5) * i / 7, 0.8), at = t + 0.12 + i * 0.27; this.tone(b, 'sine', 98 - i * 5, at, 0.32, 0.95, { slide: 0.55, attack: 0.003 }); this.hiss(b, at, 0.05, 0.4, 1500, 1.6); this.hiss(b, at + 0.03, 0.5, 0.28, 900, 0.7, 'bandpass', 0.4); this.bell(note(up(i * 2 + 5)), { at: at + 0.02, loud: 0.034, pan: i % 2 ? 0.4 : -0.4, long: 2.6 }) } this.pad([41, 48, 57, 64, 67, 72, 79].map(n => note(n)), { at: t + 0.2, long: 4.4, loud: 0.034, bright: 2300 }) }
  pass(f) { if (!this.on) return; const n = up(((f * 2) % 10) + 7); this.bell(note(n), { loud: 0.06, long: 1.9 }); this.bell(note(n + 7), { loud: 0.03, at: this.now + 0.07, long: 1.6 }); this.hiss(this.bus(0.05, 0, 0.6), this.now, 0.5, 0.5, 500, 0.8, 'bandpass', 2) }
  // ---- the film
  arm() { if (!this.on) return; this.tone(this.bus(0.13, 0, 0.4), 'triangle', 240, this.now, 0.46, 0.7, { slide: 2.4, attack: 0.2 }) }
  slam() {
    if (!this.on) return; const t = this.now; this.thump(150, 0.5, 0.42); this.hiss(this.bus(0.12, 0, 0.5), t, 0.06, 0.8, 2300, 2); this.bell(392, { loud: 0.1, long: 0.9 })
    // the tape stops
    this.stopped = true; this.dull.frequency.setTargetAtTime(130, t, 0.16); this.band.gain.setTargetAtTime(0.0001, t + 0.15, 0.12); setTimeout(() => { this.stopped = false }, 900); this.tone(this.bus(0.14, 0, 0.5), 'sawtooth', 310, t + 0.05, 0.75, 0.25, { slide: 0.12 })
    for (let i = 0; i < 5; i++) this.voice(330 * PITCH[i], { at: t + 0.25 + i * 0.03, long: 0.34, loud: 0.035, pan: i * 0.35 - 0.7, kind: 1 })
  }
  dive() { if (!this.on) return; const t = this.now, b = this.bus(0.08, 0, 0.5); for (let i = 0; i < 4; i++) this.tone(b, 'sawtooth', 55 * 2 ** (i * 0.5), t + i * 0.2, 3.1 - i * 0.2, 0.16, { slide: 3.4, attack: 1.4 }); for (let i = 0; i < 26; i++) { const a = i / 26; this.hiss(this.bus(0.03 + 0.08 * a, a % 0.2 * 5 - 0.5, 0.4), t + 3.0 * a ** 0.7, 0.05, 0.8, 2400, 1.2) } }
  // the whole house counts
  count(n) { if (!this.on) return; const t = this.now, c = [65, 67, 72][3 - n] ?? 72; this.thump(90, 0.35, 0.26); this.mallet(note(c + 12), { loud: 0.17, long: 0.8, wet: 0.6 }); for (let i = 0; i < 6; i++) this.voice(note(c - (i % 3) * 5 + 0.2 * random()), { at: t + random() * 0.05, long: 0.36, loud: 0.075, pan: i * 0.3 - 0.75, kind: [2, 1, 0][n % 3] }) }
  ignite() {
    if (!this.on) return; const t = this.now; this.thump(70, 1.4, 0.42); this.hiss(this.bus(0.16, 0, 0.7), t, 1.6, 0.8, 260, 0.5, 'lowpass', 7); for (let i = 0; i < 6; i++) { this.thump(95 - i * 6, 0.22, 0.13, i % 2 ? 0.5 : -0.5) } for (let i = 0; i < 7; i++) this.voice(note(77 - (i % 3) * 5), { at: t + 0.2 + random() * 0.08, long: 0.9, loud: 0.05, pan: i * 0.28 - 0.8, kind: 0 })
    this.pad([41, 48, 53, 57, 60, 64].map(n => note(n)), { at: t + 0.8, long: 6.2, loud: 0.034, bright: 2400 }); this.pad([43, 50, 58, 62, 65, 69].map(n => note(n)), { at: t + 3.6, long: 4, loud: 0.034, bright: 2900 })
  }
  climb() { if (!this.on) return; const t = this.now; this.pad([45, 52, 60, 64, 67, 72].map(n => note(n)), { at: t, long: 2.2, loud: 0.032, bright: 2100 }); this.pad([48, 55, 58, 64, 69, 74, 77].map(n => note(n)), { at: t + 1.9, long: 2.6, loud: 0.04, bright: 3400 }) }
  silence() { if (!this.on) return; const t = this.now; this.pad([53, 60, 64, 67, 72, 79].map(n => note(n)), { at: t + 0.15, long: 5.4, loud: 0.035, bright: 1500 }); this.bell(note(89), { at: t + 0.5, loud: 0.06, long: 4 }) }
  back() { if (!this.on) return; this.thump(80, 0.9, 0.28); this.hiss(this.bus(0.1, 0, 0.6), this.now, 2.2, 0.7, 300, 0.5, 'lowpass', 4); this.pad([43, 50, 58, 62, 65, 69].map(n => note(n)), { long: 2.2, loud: 0.05, bright: 1900 }) }
  descend() { if (!this.on) return; const t = this.now; this.tone(this.bus(0.05, 0, 0.6), 'sine', 1500, t, 3.6, 0.5, { slide: 0.3, attack: 0.4 }); this.pad([36, 52, 58, 62, 65, 69].map(n => note(n)), { at: t + 0.2, long: 4.4, loud: 0.045, bright: 2100 }) }
  thud() { if (!this.on) return; this.thump(62, 1.2, 0.5); this.hiss(this.bus(0.15, 0, 0.6), this.now, 1.5, 0.7, 900, 0.5, 'lowpass', 0.3); for (let i = 0; i < 16; i++) setTimeout(() => this.glass(0.07 * (1 - i / 18)), 60 + i * 55 + random() * 40) }
  // ---- work that is done, coins, visitors. at: where it is
  yay(at, big = 0.6) { if (!this.on) return; const q = this.at(at.x, at.y + 1, at.z, 5); if (q.loud < 0.04) return; const root = 5 + floor(random() * 3); for (let i = 0; i < (big > 0.8 ? 6 : 4); i++) this.mallet(note(up(root + i * 2)), { loud: 0.13 * q.loud * (0.6 + big * 0.5), at: this.now + i * 0.062, pan: q.pan, long: 0.7 }); if (big > 0.8) { this.bell(note(up(root + 13)), { loud: 0.09 * q.loud, at: this.now + 0.4, pan: q.pan, long: 1.8 }); this.hiss(this.bus(0.12 * q.loud, q.pan, 0.5), this.now, 0.4, 0.5, 3200, 0.7, 'bandpass', 2) } }
  fanfare(at) { if (!this.on) return; const q = this.at(at.x, at.y + 1, at.z, 7), t = this.now, l = 0.05 + 0.1 * q.loud; [[60, 0], [64, 0.13], [67, 0.26], [72, 0.42], [76, 0.42], [79, 0.42]].forEach(([n, d]) => { const b = this.bus(l, q.pan, 0.5); this.tone(b, 'sawtooth', note(n), t + d, d > 0.4 ? 0.9 : 0.16, 0.16, { attack: 0.02 }); this.tone(b, 'triangle', note(n), t + d, d > 0.4 ? 1.1 : 0.2, 0.5, { attack: 0.01 }) }); this.sparkle([0, 2, 4, 5, 7].map(n => note(up(n + 10))), { loud: 0.05, n: 9, gap: 0.05 }) }
  coin(at, i = 0) { if (!this.on) return; const q = at ? this.at(at.x, at.y + 1, at.z, 5) : { loud: 1, pan: 0 }, t = this.now; for (let k = 0; k < 3; k++) { this.bell(note(88 + (k ? 5 : 0) + i % 5), { loud: 0.055 * q.loud, at: t + k * 0.075, pan: q.pan, long: 0.5 }) } }
  whizz(at) { if (!this.on) return; const q = this.at(at.x, at.y, at.z, 5); this.hiss(this.bus(0.09 * q.loud, q.pan, 0.6), this.now, 1.5, 0.5, 700, 1.4, 'bandpass', 2.6); this.tone(this.bus(0.035 * q.loud, q.pan, 0.7), 'sine', 520, this.now, 1.5, 0.6, { slide: 2.2, attack: 0.2 }) }
  // fuel arrives: a round drop, the more the deeper; far: only the light in the pipe
  plop(at, xp = 4, far = false, i = 0) { if (!this.on) return; const q = this.at(at.x, at.y, at.z, far ? 9 : 5), l = q.loud * (far ? 0.4 : 1); this.tone(this.bus(0.16 * l, q.pan, 0.5), 'sine', 420 - min(220, xp * 12) + i * 40, this.now, 0.22, 0.9, { slide: 2.3, attack: 0.004 }); this.bell(note(up(9 + i * 2 + floor(random() * 3))), { loud: 0.05 * l, at: this.now + 0.08, pan: q.pan, long: 1.6 }) }
  clap(at) { if (!this.on) return; const q = this.at(at.x, at.y + 1, at.z, 5); this.hiss(this.bus(0.3 * q.loud, q.pan, 0.35), this.now, 0.07, 0.9, 1700, 0.8); this.thump(220, 0.09, 0.12 * q.loud, q.pan) }
  sad(at) { if (!this.on) return; const q = this.at(at.x, at.y + 1, at.z, 5), t = this.now; [[64, 0], [63, 0.18], [62, 0.36], [58, 0.54]].forEach(([n, d]) => this.tone(this.bus(0.07 * q.loud, q.pan, 0.4), 'triangle', note(n), t + d, d > 0.5 ? 0.6 : 0.16, 0.7, { attack: 0.02, slide: d > 0.5 ? 0.9 : 1 })) }
  flutter(at) { if (!this.on) return; const q = this.at(at.x, at.y + 1, at.z, 5); for (let i = 0; i < 5; i++) this.hiss(this.bus(0.09 * q.loud, q.pan, 0.3), this.now + i * 0.055, 0.04, 0.6, 2400 + i * 250, 1) }
  // somebody comes to your desk: a small door bell of their own
  visitor(p) { if (!this.on) return; const n = [72, 74, 76, 79, 81, 77][p.cast % 6] ?? 74; this.bell(note(n), { loud: 0.11, long: 1.4 }); this.bell(note(n + 5), { loud: 0.09, at: this.now + 0.16, long: 1.8 }) }
  // twelve seconds before the start: a horn that sweeps up, and one soft beep for each second
  siren() { if (!this.on) return; const t = this.now, b = this.bus(0.05, 0, 0.7); this.tone(b, 'sawtooth', 300, t, 0.95, 0.5, { slide: 1.9, attack: 0.15 }); this.tone(b, 'square', 151, t, 0.95, 0.22, { slide: 1.9, attack: 0.15 }) }
  beep(n) { if (!this.on) return; this.mallet(note(n > 6 ? 76 : 79), { loud: 0.12, long: 0.35, wet: 0.5 }); if (n <= 6) this.mallet(note(83), { loud: 0.07, at: this.now + 0.09, long: 0.25 }) }
  // the rubber chicken
  squeak(at) { if (!this.on) return; const q = this.at(at.x, at.y + 1, at.z, 5), t = this.now, b = this.bus(0.15 * q.loud, q.pan, 0.3); this.tone(b, 'sawtooth', 980, t, 0.16, 0.35, { slide: 1.5, attack: 0.01 }); this.tone(b, 'square', 1420, t + 0.13, 0.22, 0.22, { slide: 0.6, attack: 0.01 }); this.thump(190, 0.12, 0.2 * q.loud, q.pan) }
  // what one taps somebody with: each thing sounds like itself
  smack(what, at) {
    if (!this.on) return; if (what === 'smack-chicken') return this.squeak(at); const q = this.at(at.x, at.y + 1, at.z, 5), t = this.now, l = q.loud, b = this.bus(0.2 * l, q.pan, 0.35)
    if (what === 'smack-pan') { for (const [k, v, s] of [[1, 0.9, 1.5], [2.71, 0.4, 0.9], [5.2, 0.2, 0.5]]) this.tone(b, 'sine', 331 * k, t, s, v, { attack: 0.002 }); this.thump(165, 0.16, 0.24 * l, q.pan); this.hiss(b, t, 0.03, 0.7, 3600, 0.8) }
    else if (what === 'smack-hammer') { this.tone(b, 'square', 620, t, 0.1, 0.16, { slide: 0.62, attack: 0.006 }); this.tone(b, 'square', 540, t + 0.15, 0.17, 0.14, { slide: 1.75, attack: 0.012 }); this.thump(128, 0.14, 0.2 * l, q.pan) }
    else if (what === 'smack-anvil') { for (const [k, v, s] of [[1, 0.6, 2.4], [1.51, 0.5, 2], [2.83, 0.35, 1.3], [4.1, 0.25, 0.8]]) this.tone(b, 'triangle', 523 * k, t, s, v, { attack: 0.002 }); this.thump(54, 0.7, 0.5 * l, q.pan); this.hiss(b, t, 0.5, 0.35, 420, 0.6, 'lowpass', 0.4) }
    else { for (let i = 0; i < 6; i++) this.hiss(this.bus(0.3 * l, q.pan, 0.2), t + i * 0.034 + random() * 0.02, 0.022, 0.8, 2300 + random() * 1900, 2.2); this.thump(240, 0.07, 0.16 * l, q.pan) }
  }
  // buttons and panels: short, soft and in tune with the music of the lift
  ui(name, more) {
    if (!this.on) return; const t = this.now, m = (n, loud, at = 0, long = 0.3) => this.mallet(note(n), { loud, at: t + at, long, wet: 0.25 })
    if (name === 'open') { m(77, 0.075); m(81, 0.06, 0.06) } else if (name === 'close') { m(77, 0.055); m(72, 0.06, 0.06) } else if (name === 'tap') m(79, 0.075, 0, 0.18); else if (name === 'tick') m(84, 0.035, 0, 0.08)
    else if (name === 'coin') this.coin(null, more ?? 0); else if (name === 'spend') [93, 88, 84, 81].forEach((n, i) => this.bell(note(n), { loud: 0.045, at: t + i * 0.055, long: 0.35 }))
    else if (name === 'buy') { this.bell(note(84), { loud: 0.12, long: 1.2 }); this.bell(note(91), { loud: 0.12, at: t + 0.09, long: 1.6 }); this.hiss(this.bus(0.1, 0, 0.3), t, 0.09, 0.8, 4200, 1.4, 'highpass'); this.thump(150, 0.12, 0.16); this.sparkle([0, 2, 4, 7].map(n => note(77 + n)), { loud: 0.035, n: 8, gap: 0.05 }) }
    else if (name === 'wear') { this.hiss(this.bus(0.12, 0, 0.3), t, 0.2, 0.6, 1500, 1.1, 'bandpass', 2); this.pop({ loud: 0.13, hz: 640 }) } else if (name === 'stamp') { this.thump(118, 0.16, 0.42); this.hiss(this.bus(0.16, 0, 0.2), t, 0.05, 0.8, 1300, 0.9); m(79, 0.06, 0.12) }
    else if (name === 'send') this.hiss(this.bus(0.12, 0.2, 0.5), t, 0.34, 0.6, 900, 1.3, 'bandpass', 3.4); else if (name === 'error') this.no(); else if (name === 'level') this.fanfare(this.s.game.me.pos)
  }
  no() { if (!this.on) return; const t = this.now, b = this.bus(0.07, 0, 0.25); this.tone(b, 'triangle', 220, t, 0.11, 0.7); this.tone(b, 'triangle', 185, t + 0.12, 0.2, 0.7) }
  cheer() { if (!this.on) return; const t = this.now; this.pad([41, 48, 57, 60, 64, 69].map(n => note(n)), { long: 2.6, loud: 0.05, bright: 2800 }); for (let i = 0; i < 12; i++) this.voice(330 * PITCH[i % 6] * (1 + (i % 4) * 0.12), { at: t + 0.1 + random() * 0.5, long: 0.28 + random() * 0.4, loud: 0.05, pan: random() * 1.8 - 0.9, kind: i % 3 }); for (let i = 0; i < 9; i++) setTimeout(() => this.pop({ loud: 0.07, pan: random() * 1.6 - 0.8, hz: 500 + random() * 700 }), i * 90 + random() * 60) }
}
