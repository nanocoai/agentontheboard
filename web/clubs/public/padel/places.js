// SPDX-License-Identifier: Apache-2.0
// Where the whale carries the club, one journey after the other. Plain numbers and nothing else: far.js paints the sky of a place,
// drift.js lets things float in it, airs.js gives its light to the club. The first six are made by hand; every later one is put together
// from its number, so everybody sees the same, and never the same sky twice.
//   globe  the great body in the sky: at (a direction), wide (half its angle), kind 0 rock 1 bands 2 sea and land 3 ice 4 embers, hues, air
//   rings  round it: normal, from, to (in its radii)      moons  two small ones      comet  head, where its tail goes
//   gas    the clouds between the stars: how much, how large, how much dust, how strong the river of stars; and their three colours
//   ground 'plain' (dust with craters), 'clouds' (the whale swims on them), 'still' (a lake without a wave) or nothing: stars below too
//   drift  what floats near the club      deck  how the place lights the club      keep  what is in the ball of glass that stays (keep.js), if it is not the globe
const { PI, cos, floor, sin, sqrt } = Math
const way = (east, up) => { const a = east * PI / 180, e = up * PI / 180; return [sin(a) * cos(e), sin(e), -cos(a) * cos(e)] } // east: degrees to the right of the tail
const HAND = [
  { // the Moon: low over its plains, and at home it is evening
    name: 'the Moon', seed: 3, low: [0.0022, 0.0035, 0.009], high: [0.001, 0.0016, 0.0052], hues: [[0.05, 0.09, 0.2], [0.1, 0.09, 0.17], [0.16, 0.13, 0.14]], gas: [0.12, 1, 0.5, 0.75], sun: { at: way(-112, 15), hue: [1.5, 1.42, 1.3] },
    globe: { at: way(27, 9.5), wide: 0.165, kind: 2, hues: [[0.012, 0.075, 0.24], [0.1, 0.24, 0.07], [0.5, 0.36, 0.17]], axis: [0.38, 0.9, 0.2], look: [0, 1, 0, 0.14], air: [0.18, 0.46, 1.1] }, ground: 'plain', plain: { hue: [0.7, 0.69, 0.74], round: 15000, high: 46, craters: 1 },
    keep: { kind: 0, hues: [[0.62, 0.62, 0.67], [0.27, 0.27, 0.31]] }, drift: { kind: 'mote', many: 0.5, size: 0.022, hues: [[0.75, 0.8, 0.95], [1, 0.9, 0.7]] }, deck: { sky: [0.52, 0.72, 0.86, 1.2], ember: [0.62, 1.02, 1.75], front: [0.12, 0.135, 0.17], deep: [0.008, 0.012, 0.03] }
  },
  { // the Red Planet: over its storms of dust
    name: 'the Red Planet', seed: 11, low: [0.02, 0.006, 0.012], high: [0.004, 0.0025, 0.009], hues: [[0.32, 0.07, 0.07], [0.42, 0.17, 0.07], [0.16, 0.06, 0.24]], gas: [0.5, 1.2, 0.8, 0.5], sun: { at: way(-106, 24), hue: [1.6, 1.24, 0.92] },
    globe: { at: way(28, 10.5), wide: 0.265, kind: 0, hues: [[0.56, 0.17, 0.062], [0.2, 0.052, 0.03], [0.78, 0.4, 0.2]], axis: [-0.34, 0.92, 0.18], look: [1, 0, 0, 0.1], air: [0.85, 0.42, 0.3], cap: 1, scar: 1 }, moons: [[way(-4, 15.5), 0.016, [0.62, 0.5, 0.42]], [way(47, 14.5), 0.01, [0.55, 0.45, 0.4]]], ground: 'clouds', clouds: { moon: [0.94, 0.44, 0.26], shade: [0.085, 0.026, 0.034], mist: [0.075, 0.022, 0.024], glow: [0.5, 0.2, 0.12] },
    drift: { kind: 'mote', many: 0.8, size: 0.026, hues: [[1, 0.5, 0.26], [1, 0.75, 0.5]] }, deck: { sky: [0.58, 1.18, 0.72, 0.6], ember: [1.75, 0.62, 0.32], front: [0.165, 0.125, 0.115], deep: [0.06, 0.014, 0.02] }
  },
  { // the Rings: we float in the last of them
    name: 'the Rings', seed: 23, low: [0.012, 0.008, 0.026], high: [0.004, 0.0035, 0.014], hues: [[0.2, 0.1, 0.36], [0.4, 0.17, 0.27], [0.12, 0.16, 0.42]], gas: [0.6, 1, 0.7, 0.8], sun: { at: way(-104, 26), hue: [1.5, 1.3, 1.04] },
    globe: { at: way(25, 8.5), wide: 0.215, kind: 1, hues: [[0.86, 0.6, 0.34], [0.56, 0.29, 0.17], [0.98, 0.83, 0.62]], axis: [-0.3, 0.915, 0.27], look: [0, 0, 0, 0.3], air: [0.72, 0.5, 0.42] }, rings: { from: 1.28, to: 2.62, hue: [0.86, 0.68, 0.5], dark: [0.4, 0.24, 0.3], far: 0.5 }, moons: [[way(-7, 14.5), 0.013, [0.8, 0.84, 0.95]], [way(49, 16), 0.008, [0.9, 0.7, 0.5]]],
    drift: { kind: 'shard', many: 1, size: 0.3, hues: [[0.95, 0.82, 0.66], [0.62, 0.6, 0.78]], gloss: 0.35 }, deck: { sky: [0.56, 1.1, 0.9, 0.86], ember: [1.7, 1.02, 0.58], front: [0.15, 0.135, 0.145], deep: [0.03, 0.018, 0.05] }
  },
  { // the Comet: in the glitter of its tail
    name: 'the Comet', seed: 37, low: [0.004, 0.022, 0.034], high: [0.0016, 0.006, 0.018], hues: [[0.03, 0.26, 0.32], [0.05, 0.13, 0.4], [0.14, 0.38, 0.34]], gas: [0.42, 1.3, 0.6, 0.6], sun: { at: way(118, 8), hue: [1.1, 1.35, 1.5] },
    comet: { at: way(41, 6.2), to: way(-72, 15), hue: [0.36, 1.12, 1.2], dust: [1.02, 0.86, 0.72] }, ground: 'clouds', clouds: { moon: [0.42, 0.86, 1.0], shade: [0.014, 0.058, 0.09], mist: [0.012, 0.062, 0.09], glow: [0.16, 0.42, 0.46] },
    drift: { kind: 'shard', many: 1, size: 0.17, hues: [[0.72, 0.96, 1.05], [0.46, 0.8, 1.02]], gloss: 1 }, deck: { sky: [0.64, 0.56, 1.06, 1.16], ember: [0.5, 1.5, 1.7], front: [0.11, 0.15, 0.17], deep: [0.004, 0.05, 0.07] }
  },
  { // the Nebula: where stars are made
    name: 'the Nebula', seed: 58, low: [0.02, 0.006, 0.034], high: [0.007, 0.004, 0.022], hues: [[0.92, 0.09, 0.36], [0.03, 0.34, 0.66], [1.2, 0.5, 0.14]], gas: [1.05, 0.82, 1.2, 0.2], sun: { at: way(29, 11), hue: [1.7, 1.25, 1.1] }, births: 1,
    ground: 'clouds', clouds: { moon: [0.98, 0.42, 0.6], shade: [0.055, 0.022, 0.11], mist: [0.11, 0.026, 0.1], glow: [0.6, 0.3, 0.3] },
    drift: { kind: 'mote', many: 1.4, size: 0.036, hues: [[1.1, 0.5, 0.75], [0.45, 0.85, 1.2]] }, deck: { sky: [0.66, 1.16, 0.66, 1.06], ember: [1.75, 0.72, 0.86], front: [0.16, 0.125, 0.165], deep: [0.055, 0.012, 0.07] }
  },
  { // the far lights: more lanterns than anybody can count, and a lake that has all of them once more
    name: 'the far lights', seed: 71, low: [0.05, 0.024, 0.045], high: [0.006, 0.008, 0.032], hues: [[0.16, 0.1, 0.36], [0.4, 0.17, 0.24], [0.1, 0.16, 0.42]], gas: [0.4, 0.8, 0.5, 0.9], sun: { at: way(-118, 18), hue: [1.4, 1.2, 1.0] }, dusk: { at: way(18, 0), hue: [0.9, 0.36, 0.17] },
    ground: 'still', still: { hue: [0.62, 0.66, 0.8], level: -46 }, moons: [[way(38, 13.5), 0.05, [0.98, 0.9, 0.76]], [way(-60, 20), 0.01, [0.6, 0.7, 0.9]]],
    drift: { kind: 'lantern', many: 1, size: 1.25, hues: [[1.9, 0.82, 0.26], [1.85, 0.48, 0.2]] }, deck: { sky: [0.52, 1.16, 0.82, 0.76], ember: [1.8, 0.86, 0.4], front: [0.165, 0.135, 0.125], deep: [0.03, 0.014, 0.03] }
  }
]
// ---- further. Each family of colours: the dark, three hues of the clouds, the light, the body, and how the club looks in it
const COLOURS = [
  { low: [0.012, 0.02, 0.012], hues: [[0.08, 0.3, 0.2], [0.05, 0.16, 0.34], [0.5, 0.42, 0.16]], sun: [1.45, 1.4, 1.15], body: [[0.12, 0.42, 0.3], [0.04, 0.18, 0.2], [0.72, 0.8, 0.5]], ring: [0.8, 0.92, 0.7], ember: [0.6, 1.5, 0.95] }, // jade
  { low: [0.03, 0.01, 0.024], hues: [[0.6, 0.14, 0.32], [0.24, 0.1, 0.44], [0.8, 0.42, 0.3]], sun: [1.6, 1.25, 1.15], body: [[0.78, 0.34, 0.42], [0.36, 0.1, 0.24], [0.98, 0.74, 0.66]], ring: [1, 0.76, 0.78], ember: [1.7, 0.66, 0.8] },         // rose
  { low: [0.006, 0.012, 0.036], hues: [[0.08, 0.16, 0.6], [0.12, 0.34, 0.6], [0.3, 0.24, 0.66]], sun: [1.3, 1.4, 1.6], body: [[0.12, 0.26, 0.74], [0.04, 0.08, 0.34], [0.56, 0.74, 1]], ring: [0.7, 0.82, 1], ember: [0.56, 0.86, 1.9] },     // sapphire
  { low: [0.03, 0.016, 0.008], hues: [[0.6, 0.28, 0.08], [0.4, 0.1, 0.1], [0.9, 0.62, 0.24]], sun: [1.7, 1.35, 0.9], body: [[0.86, 0.5, 0.16], [0.44, 0.17, 0.05], [1, 0.8, 0.46]], ring: [1, 0.82, 0.52], ember: [1.85, 0.96, 0.36] },       // amber
  { low: [0.02, 0.01, 0.04], hues: [[0.34, 0.12, 0.66], [0.14, 0.16, 0.6], [0.66, 0.3, 0.62]], sun: [1.45, 1.3, 1.6], body: [[0.42, 0.22, 0.78], [0.16, 0.07, 0.4], [0.82, 0.66, 1]], ring: [0.84, 0.74, 1], ember: [1.1, 0.7, 1.85] },      // violet
  { low: [0.014, 0.016, 0.02], hues: [[0.22, 0.26, 0.34], [0.12, 0.2, 0.34], [0.5, 0.46, 0.42]], sun: [1.5, 1.5, 1.5], body: [[0.6, 0.64, 0.72], [0.26, 0.29, 0.36], [0.95, 0.96, 1]], ring: [0.92, 0.95, 1], ember: [1.05, 1.2, 1.55] }      // silver
]
const roll = seed => () => { let t = seed += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296 }
function further(n) {
  const k = n - HAND.length - 1, die = roll(n * 7919 + 13), r = (a, b) => a + (b - a) * die(), c = COLOURS[(k * 5 + 4) % COLOURS.length], other = COLOURS[(k * 5 + 4 + 1 + floor(die() * 4)) % COLOURS.length], kind = [1, 3, 2, 4, 0][k % 5], ringed = k % 3 !== 1, ground = ['clouds', null, 'still', 'plain'][k % 4], lit = v => v.map(x => x * 1.05)
  return {
    name: `the far lights ${n - HAND.length + 1}`, seed: n * 13 + 5, low: c.low, high: c.low.map((v, i) => v * 0.2 + [0.001, 0.001, 0.004][i]), hues: [c.hues[0], other.hues[1], c.hues[2]], gas: [r(0.5, 1.4), r(0.8, 1.4), r(0.4, 1), r(0.3, 0.9)], sun: { at: way(r(-122, -92), r(10, 30)), hue: c.sun }, dusk: die() < 0.5 ? { at: way(r(5, 30), 0), hue: c.ember.map(v => v * 0.35) } : null, births: die() < 0.4 ? 1 : 0,
    globe: { at: way(r(23, 31), r(7, 12)), wide: r(0.17, 0.3), kind, hues: kind === 4 ? [[0.06, 0.03, 0.03], [0.03, 0.015, 0.02], c.body[2]] : c.body, axis: [r(-0.5, 0.5), 0.88, r(0.05, 0.35)], look: [[1, 0, 0, 0.1], [0, 0, 0, 0.3], [0, 1, 0, 0.14], [0.6, 0.4, 0, 0.16], [1, 0, 1, 0.12]][kind], air: other.sun.map((v, i) => v * c.ring[i] * 0.55), cap: kind === 0 && die() < 0.6 ? 1 : 0, scar: kind === 0 && die() < 0.5 ? 1 : 0 },
    rings: ringed ? { from: r(1.25, 1.5), to: r(1.9, 2.7), hue: c.ring, dark: c.body[1], far: 0 } : null, moons: [[way(r(-14, 2), r(12, 16)), r(0.008, 0.03), lit(other.ring)], [way(r(44, 58), r(12, 18)), r(0.006, 0.014), lit(c.ring)]], comet: k % 7 === 5 ? { at: way(-20, 13), to: way(-70, 48), hue: other.ember, dust: c.sun.map(v => v * 0.6) } : null,
    ground, clouds: { moon: c.sun.map((v, i) => v * c.ring[i] * 0.62), shade: c.hues[0].map(v => v * 0.16), mist: c.hues[0].map(v => v * 0.2), glow: c.hues[2].map(v => v * 0.6) }, still: { hue: [0.66, 0.68, 0.76], level: -46 }, plain: { hue: c.ring.map(v => v * 0.7), round: 15000, high: 46, craters: r(0.3, 1) },
    drift: [{ kind: 'lantern', many: 0.7, size: 1.2, hues: [c.ember, other.ember] }, { kind: 'shard', many: 0.8, size: 0.24, hues: [c.ring, other.ring], gloss: 0.8 }, { kind: 'lantern', many: 1, size: 1.1, hues: [other.ember, c.ember] }, { kind: 'mote', many: 1.2, size: 0.034, hues: [c.ember, other.ember] }][k % 4],
    deck: { sky: [0.58, ...c.ring.map(v => v * 1.1)], ember: c.ember, front: [0.14, 0.135, 0.15].map((v, i) => v * (0.7 + 0.3 * c.ring[i])), deep: c.low }
  }
}
// The place of journey n (from 1 on). aside: everything in its sky stands so many degrees further to the right: an upright window sees
// only a narrow piece of the sky, and the great body belongs into it
export const placeOf = (n, aside = 0) => {
  const p = { n, ...(HAND[n - 1] ?? further(n)) }; if (!aside) return p; const c = cos(aside * PI / 180), s = sin(aside * PI / 180), at = ([x, y, z]) => [x * c - z * s, y, z * c + x * s], body = (o, ...keys) => o && { ...o, ...Object.fromEntries(keys.map(k => [k, at(o[k])])) }
  return { ...p, sun: body(p.sun, 'at'), globe: body(p.globe, 'at'), dusk: body(p.dusk, 'at'), comet: body(p.comet, 'at', 'to'), moons: p.moons?.map(([v, ...more]) => [at(v), ...more]) }
}
export const DAY = 86_400_000 // so long the club stays there, in milliseconds
// Where the club is now: the number of a journey that is not older than a day, or 0 for home, the sea
export const whereNow = (tank, now) => { const v = tank.flown?.[0], at = v ? Date.parse(v.at) : 0; return v && now >= at - 1000 && now - at < DAY ? v.number : 0 }
export const norm = v => { const l = sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2); return v.map(x => x / l) }
