// SPDX-License-Identifier: Apache-2.0
// The floors that a team builds together, as plain numbers and words: what they are called, what one can do there, what one cannot walk
// through, how high the ground is. What they look like is made by tools/house/halls; what moves in them is drawn by hall/<id>.js, and both are
// loaded when a house has that hall. (No three.js in here: the tests, the tools and the cards of the office read it too.)
//   name: on the band of the floor and in the list of floors.   line: one dry line for its card.   pic: is there a picture for its card, assets/house/hall-<id>.webp (tools/house/cards.mjs)?
//   spots, hard: as in plan.js (SPOTS, HARD), for what stands in this hall.   rail: false: nobody stands at the front rail there
//   made: its shapes are there (tools/house/halls). One without looks like the empty floor, and nobody is offered it
//   ground(x, z): how high the ground is at that place, levels: its big flat parts, the highest first; a hall without them is flat
//   tail(x, z): how one gets to a place to which nobody walks: { at: [x, z] where the walk ends, line: [[x, y, z, metres in a second], …] from there, how: 'walk' for whoever goes there on foot (else one slides) }
//   head(x, z): and how one gets out of there again: { line, at: where the walk begins }. Both give null where one walks
import { SIT, X0, X1, at, box, rows } from './measures.js'
const { PI, abs, atan2, cos, floor, hypot, max, min, sin, sqrt } = Math, smooth = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const empty = (name, line) => ({ name, line, pic: false, spots: [at('stand', -4, -2, 0.4), at('stand', 1.5, -1, -0.5), at('stand', 6, 2, -0.8), at('stand', 11, -2.5, -1.2), at('stand', -2, 4, 2.6)], hard: [] })

// ---- the Pool. A deck of larch, five steps above the floor, with the basin in it; glass in front, so that one sees them swim
export const POOL = {
  deck: 1.1, water: 1.03, float: 0.72 /* how high somebody's feet are who sits in a ring on the water */, x0: -3.2, x1: 14.3, z0: 2, z1: 9.35, // the basin: its left and its right wall, its back wall and its glass front
  steps: { x: -6.2, deep: 0.32, high: 0.22, n: 5 },
  tower: { x0: 0.4, x1: 2.6, x2: 4.7, z0: -6.1, z1: -4.3, y: 3.3 }, // where its stairs begin, the platform, and how high that is
  // the way down the slide, by the bottom of its channel
  slide: [[4.5, 3.32, -5.2], [6.6, 3.08, -5.5], [9.0, 2.74, -5.15], [10.9, 2.42, -3.85], [11.4, 2.13, -1.95], [10.7, 1.86, -0.2], [9.3, 1.62, 1.1], [8.35, 1.45, 2.6], [8.45, 1.36, 4.0], [8.95, 1.33, 4.9]],
  bar: { x: 7.45, z: -2.35, r: 0.96 },
  board: { x0: -4.4, x1: -1.5, z: 5.6, y: 1.52 }, ladder: { x: 4.1, z: 2 }
}
/** The way of somebody who sits in the slide: points with the speed at each, by how far it goes down. */
export function slideLine(n = 5) {
  const P = POOL.slide, o = [], at = (i, k) => P[max(0, min(P.length - 1, i))][k]; for (let i = 0; i < P.length - 1; i++) for (let j = i ? 1 : 0; j <= n; j++) { const t = j / n, q = [0, 1, 2].map(k => { const [a, b, c, d] = [at(i - 1, k), at(i, k), at(i + 1, k), at(i + 2, k)]; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) }); o.push([q[0], q[1] - 0.2, q[2], 1.2 + 2.4 * sqrt(max(0, P[0][1] - q[1]))]) } return o
}
// The end of the slide reaches into the water, between two places where one sits in a ring: whoever wants to its other side swims around it, not through it
const FLOATS = [[0.4, 4.4, 0.9], [3.6, 7.9, 0.2], [6.4, 4.9, -0.5], [11.7, 5.6, -0.9], [-1.3, 7.2, 1.0]], SPOUT = [8.35, 2, 8.95, 4.9, 1], AROUND = [[10.1, 5.3], [9.1, 6.15], [7.9, 5.6], [7.35, 3.9]]
const off = ([a, b, c, d], x, z) => { const u = c - a, w = d - b, t = max(0, min(1, ((x - a) * u + (z - b) * w) / (u * u + w * w || 1))); return hypot(x - a - u * t, z - b - w * t) }
const free = (x, z, gx, gz, bars = [SPOUT, ...FLOATS.map(([a, b]) => [a, b, a, b, 0.65])]) => bars.every(q => { const r = min(q[4], off(q, x, z), off(q, gx, gz)) - 1e-6; for (let i = 1; i < 30; i++) if (off(q, x + (gx - x) * i / 30, z + (gz - z) * i / 30) < r) return false; return true })
/** The corners of the way from a place in the water to another one: none where the slide is not in between. */
export function swim(x, z, gx, gz) { if (free(x, z, gx, gz, [SPOUT])) return []; const l = gx < 8.65 ? AROUND : [...AROUND].reverse(), o = []; for (let i = 0; i < l.length && !free(x, z, gx, gz); i++) { let k = l.length - 1; while (k > i && !free(x, z, ...l[k])) k--; o.push(l[k]); [x, z] = l[i = k] } return o }
const pool = (() => {
  const { deck, steps: s, tower: t, x0, bar: b } = POOL, front = POOL.z0, foot = s.x + s.n * s.deep
  const ground = (x, z) => {
    if (z > t.z0 && z < t.z1 && x > t.x0 && x < t.x2) return x < t.x1 ? deck + (x - t.x0) / (t.x1 - t.x0) * (t.y - deck) : t.y // the stairs of the tower, its platform
    if (x >= foot) return deck; if (x <= s.x) return 0
    const u = (x - s.x) / s.deep, i = floor(u); return min(deck, (i + smooth(0.5, 1, u - i)) * s.high)
  }
  const { x1, z0: z, z1, float: low } = POOL, wet = (x, y) => x > x0 && x < x1 && y > z && y < z1, beside = (x, y) => off(SPOUT, x, y) < 1 && y < 5.3 ? [8.65 + (x < 8.35 + (y - 2) * 0.207 ? -1.35 : 1.4), y] : [x, y], inside = (x, y) => beside(max(x0 + 0.7, min(x1 - 0.7, x)), max(z + 0.7, min(z1 - 0.7, y)))
  return {
    // down the slide, faster and faster, under the water for a moment, up again and slowly to one's place
    tail(x, y) { if (!wet(x, y)) return null; const l = slideLine(), [a, b, c] = l.at(-1), [p, , q] = l.at(-3), d = hypot(a - p, c - q), u = (a - p) / d, w = (c - q) / d, [gx, gz] = inside(x, y), e = [a + u * 1.35, c + w * 1.35]; return { at: [4.1, -5.2], line: [[4.1, t.y, -5.2, 0.9], [4.45, t.y - 0.1, -5.2, 0.8], ...l, [a + u * 0.5, b - 0.16, c + w * 0.5, 4], [a + u * 0.85, low - 0.42, c + w * 0.85, 2.2], [a + u * 1.05, low - 0.5, c + w * 1.05, 0.9], [a + u * 1.2, low + 0.05, c + w * 1.2, 1.3], [e[0], low, e[1], 0.8], ...swim(...e, gx, gz).map(([x, z]) => [x, low, z, 0.8]), [gx, low, gz, 0.35]] } },
    // to the ladder and up
    head(x, y) { if (!wet(x, y)) return null; const { x: lx, z: lz } = POOL.ladder, [a, b] = inside(x, y); return { at: [lx, lz - 0.95], line: [[a, low, b, 0.7], ...swim(a, b, lx, lz + 0.55).map(([x, z]) => [x, low, z, 0.9]), [lx, low, lz + 0.55, 1], [lx, low + 0.1, lz + 0.34, 0.7], [lx, deck + 0.02, lz + 0.02, 0.7], [lx, deck, lz - 0.95, 1.2]] } },
    levels: [t.y, deck], name: 'The Pool', line: 'At most 10 connections. Please close yours.', pic: true, made: true, rail: false, ground,
    spots: [
      // on the edge, the feet in the water
      ...rows([-1.9, -0.9, 2.2, 5.4, 6.4], x => at('edge', x, 1.86, 0, { clip: 'sit', sit: 0.12 })), ...rows([3.2, 7.4], z => at('edge', -3.36, z, PI / 2, { clip: 'sit', sit: 0.12 })),
      at('lounge', -8.6, -4.5, PI / 2, { clip: 'sit', sit: 0.4 }), at('lounge', -8.6, -2.75, PI / 2, { clip: 'sit', sit: 0.4 }), at('lounge', -2.53, -2.45, 0.14, { clip: 'sit', sit: 0.4 }), at('lounge', -0.96, -2.6, -0.08, { clip: 'sit', sit: 0.4 }),
      ...rows([0.3, 1.3, 2.3], a => at('bar', b.x + cos(a) * 1.42, b.z + sin(a) * 1.42, atan2(-cos(a), -sin(a)), { clip: 'sit', sit: 0.72 })),
      ...FLOATS.map(([x, z, turn]) => at('float', x, z, turn, { y: POOL.float, clip: 'sit', sit: SIT })),
      at('steps', -5.4, 1.4, -PI / 2, { clip: 'sit', sit: 0.3 }), at('steps', -5.4, 4.6, -PI / 2, { clip: 'sit', sit: 0.3 }), at('stand', 0.9, -2.6, 0.3), at('stand', 5.2, -0.8, 0.5), at('stand', -3.3, -0.6, 2.4)
    ],
    hard: [
      [x0, front, X1, 10], [s.x, 9.3, X1, 10], [14.8, -7, X1, 10], // the basin, what lies in front of it, the rail at the right
      [t.x0, t.z1, t.x2, t.z1 + 0.1], [t.x0, t.z0 - 0.9, t.x2, t.z0], [t.x2, t.z0, t.x2 + 0.1, t.z1], // the tower: its stairs are open at their foot
      [10.0, -4.7, 12.0, 0.6], [8.5, -0.9, 11.2, 2], [7.6, 0.9, 9.8, 2], // under the slide
      [-4.35, -7, -0.05, -5.9], [5.1, -7, 9.6, -6.6], box(1.0, 0.75, 1.0, 1.1), box(-4.1, 0.55, 0.95, 0.2), [-4.45, 5.3, x0, 5.9], // cabins, the wall with the rings, the high chair, the rules, the springboard
      ...[-4.5, -2.75].map(z => box(-8.75, z, 1.9, 0.75)), box(-2.55, -2.6, 0.75, 1.9), box(-0.95, -2.75, 0.75, 1.9), box(-1.74, -2.95, 0.5, 0.5), box(-8.9, -3.64, 0.5, 0.5), box(9.4, -4.97, 0.26, 0.3), ...[3.85, 4.35].map(x => box(x, 1.72, 0.12, 0.5)) /* the ladder */, [13.3, -7, 13.8, -6.42], box(b.x, b.z, 1.9, 1.9), ...[0.3, 1.3, 2.3].map(a => box(b.x + cos(a) * 1.42, b.z + sin(a) * 1.42, 0.36, 0.36)), // long chairs, the small table, the bar and its stools
      box(-9.4, 1.9, 0.7, 0.7), box(-9.35, -6.35, 0.8, 0.8), box(13.9, -4.3, 0.8, 0.8), box(13.75, -1.2, 0.7, 0.7), [12.2, 0.6, 14.6, 1.2]
    ]
  }
})()
// ---- the Cinema: a screen on the back wall, four rows of red seats that go up by a step each, and in front of them the place where one gets popcorn
export const CINEMA = {
  screen: { x: 4.4, y: 2.86, z: -6.6, w: 10.4, h: 4.35 }, stage: { x0: -3.3, x1: 12.1, z1: -5.35, y: 0.34 },
  block: { x0: -2, x1: 10.8, rise: 0.16 }, rows: [-2.3, -0.45, 1.4, 3.25], ahead: 1.1 /* so far before a seat its step begins */, end: 4.05, xs: Array.from({ length: 8 }, (_, i) => 4.4 + (i - 3.5) * 1.16),
  projector: { x: 4.4, y: 2.75, z: 5.2 }, cart: { x: -6.5, z: 3.9 }, sweet: { x: -8.75, z: -1.7, long: 4.4 }, round: { x: 0.4, z: 7.4, r: 1.3 }, booth: { x: 12.2, z: 6.9, r: 0.95 }, door: { x: 13.6 }, posters: [-8.95, -7.05, -5.15], sign: { x: -7.05, y: 4.3, w: 4.6, h: 0.74 }
}
const cinema = (() => {
  const C = CINEMA, { block: b, rows, ahead, end, xs, round: o, cart: c, booth: t, projector: r, sweet: w } = C, step = z => { let i = 0; while (i < 3 && z > rows[i + 1] - ahead) i++; return i }
  const ground = (x, z) => { if (x < b.x0 || x > b.x1 || z > end || z < rows[1] - ahead - 0.3) return 0; const i = step(z), edge = rows[i] - ahead, next = rows[min(3, i + 1)] - ahead; return (i + (i < 3 && z > next - 0.3 ? smooth(next - 0.3, next, z) : 0)) * b.rise * (z < edge ? 0 : 1) }
  return {
    name: 'The Cinema', line: 'Now showing: a loading bar at 99%.', pic: true, made: true, ground, levels: [3, 2, 1].map(i => i * b.rise),
    spots: [
      ...rows.flatMap(z => xs.map(x => at('film', x, z - 0.2, PI, { clip: 'sit', sit: 0.5 }))),
      ...[0.5, 1.6, 2.7, -0.6].map(a => at('sofa', o.x + sin(a) * 1.02, o.z + cos(a) * 1.02, a, { clip: 'sit', sit: 0.44 })), at('corn', c.x - 0.55, c.z + 1.15, 2.9), at('corn', c.x + 0.6, c.z + 1.15, -2.9), at('stand', t.x - 1.45, t.z + 0.7, 1.9), at('cookie', w.x + 1.35, w.z - 0.9, -PI / 2), at('cookie', w.x + 1.35, w.z + 0.5, -PI / 2), at('sofa', -7.9, -6.15, 0, { clip: 'sit', sit: 0.47 }), at('sofa', -6.4, -6.15, 0.2, { clip: 'sit', sit: 0.47 })
    ],
    hard: [
      [C.stage.x0 - 0.3, -7, C.stage.x1 + 0.3, C.stage.z1], ...rows.map(z => [xs[0] - 0.62, z - 0.42, xs[7] + 0.62, z + 0.45]), // the stage, the rows
      [b.x0 - 0.2, rows[1] - ahead, b.x0, end], [b.x0 - 0.2, end - 0.05, b.x1 + 0.2, end + 0.1], [b.x1, rows[1] - ahead, b.x1 + 0.2, end], // one goes up by the two aisles, from below
      box(r.x, r.z, 0.9, 1.3), box(c.x, c.z, 1.7, 1.2), box(o.x, o.z, 2.7, 1.5), box(o.x, o.z, 1.5, 2.7), box(o.x, o.z, 2.2, 2.2), box(t.x, t.z, 1.9, 1.9), [-10, w.z - w.long / 2 - 0.1, w.x + 0.42, w.z + w.long / 2 + 0.1], [-9.5, -7, -4.7, -5.95] /* the counter, the bench */, [-10, -5.8, -9.62, -4.15], [-10, 0.75, -9.62, 2.4], [-5.7, 3.7, -5.38, 4.1], [13.4, -7, 13.8, -6.7] /* curtains, the handle of the cart, the posts of the rope */
    ]
  }
})()
// ---- the Arcade: machines along the back wall, in the middle the one where one hits bugs, a garbage collector that hardly ever gets a duck, a floor to dance on
export const ARCADE = {
  row: { z: -6.32, xs: Array.from({ length: 8 }, (_, i) => -3.3 + i * 1.24), w: 0.86, d: 0.94, h: 1.98 }, games: ['SNAKE_CASE', 'RACE CONDITION', 'BUG REPORTS', 'MERGE CONFLICT', 'HEAP', 'OFF BY ONE', 'PING', 'KERNEL PANIC'],
  whack: { x: 1.6, z: 1.4, w: 2.7, d: 2.0, back: 1.26, front: 0.84 }, collector: { x: 9.2, z: 1.9, w: 1.9, d: 1.7, h: 2.75 }, dance: { x: 10.4, z: -4.2, w: 3.7, d: 2.1, y: 0.2, pads: [9.5, 11.3] },
  pins: { x: -7.9, zs: [-3.4, -1.3, 0.8] }, hockey: { x: 6.6, z: 6.7, w: 3.1, d: 1.7, y: 0.86 }, change: { x: -5.15, z: -6.45 }, scores: { x: -7.7, y: 2.7, w: 3.1, h: 3.3 }, neon: { x: 1.05, y: 3.75 }, rug: [-4.9, -4.7, 6.9, 4.7],
  pit: { x: -5.3, z: 6.4, w: 3.9, d: 3.0, y: 0.56, r: 0.165, seats: [[-1.05, -0.45, 0.3], [0.15, 0.7, 0.1], [1.1, -0.4, -0.35]], out: [[2.55, 0.9], [2.75, 1.35], [2.45, 1.75], [3.25, 1.15], [1.75, 2.15], [1.2, 2.35], [2.95, 2.05], [-0.4, 2.2], [-1.5, 2.25], [3.9, 1.8], [2.6, -0.4], [2.2, 2.6], [4.4, 0.7]] }, // the buffer, and the balls that left it
  stick: { x: 12.2, z: 6.6, w: 2.7, d: 1.7, pads: [[0.42, -0.36, '#ffd42e'], [0.86, 0.4, '#2f8fe8']] }
}
/** Where hole i of the bug table is, 0 at the back left, 8 at the front right: [x, y, z]. */
export const holeAt = i => { const { x, z, d, back, front } = ARCADE.whack, r = (floor(i / 3) + 0.62) / 3.24; return [x + (i % 3 - 1) * 0.8, back + (front - back) * r, z - d / 2 + 0.32 + (d - 0.4) * r] }
/** Its game: seconds, and how it gets faster: how long a bug looks out, and how soon the next one comes. t: 0 at the beginning, 1 at the end. */
export const LONG = 10, READY = 0.95, pace = t => ({ stay: 1.05 - 0.45 * t, next: 0.62 - 0.27 * t, most: t < 0.25 ? 2 : t < 0.7 ? 3 : 4 })
/** What it says at the end. fresh: those that got away, and two for each feature that somebody broke. */
export const result = ({ score, missed, broken }, best) => ({ score, fresh: missed + broken * 2, first: score > best, best: max(best, score) })
const arcade = (() => {
  const { row: r, whack: w, collector: c, dance: d, pins: p, hockey: h, change: g, stick: j, pit: b } = ARCADE
  return {
    name: 'The Arcade', line: 'It is not a break. It is load testing.', pic: true, made: true, levels: [d.y], ground: (x, z) => d.y * smooth(0.3, 0, hypot(max(0, abs(x - d.x) - d.w / 2), max(0, z - d.z - d.d / 2))),
    spots: [
      ...r.xs.map(x => at('machine', x, r.z + 1.02, PI, { clip: 'type' })), at('whack', w.x - w.w / 2 - 0.55, w.z + 0.1, PI / 2), at('collector', c.x - 0.1, c.z + c.d / 2 + 0.72, PI), ...d.pads.map(x => at('dance', x, d.z + 0.15, 0, { clip: 'dance' })),
      ...p.zs.map(z => at('machine', p.x + 1.4, z, -PI / 2, { clip: 'type' })), at('hockey', h.x - h.w / 2 - 0.5, h.z, PI / 2, { clip: 'pong' }), at('hockey', h.x + h.w / 2 + 0.5, h.z, -PI / 2, { clip: 'pong' }),
      at('watch', w.x + 0.6, w.z + 1.75, PI - 0.2), at('watch', w.x - 0.7, w.z + 1.8, PI + 0.3), at('stand', g.x + 0.1, g.z + 1.1, PI), at('stand', -7.6, -5.0, PI - 0.15), at('watch', d.x - 2.6, d.z + 1.2, 1.9), ...b.seats.map(([x, z, turn]) => at('pit', b.x + x, b.z + z, turn, { clip: 'sit', sit: 0.24 })), ...j.pads.map(([x, z], i) => at('sofa', j.x + x, j.z + z, i ? 0.3 : -0.5, { clip: 'sit', sit: 0.49 }))
    ],
    hard: [
      ...r.xs.map(x => box(x, r.z, r.w, r.d)), box(w.x, w.z, w.w, w.d + 0.1), box(c.x, c.z, c.w, c.d), [d.x - d.w / 2, -7, d.x + d.w / 2, d.z - d.d / 2 + 0.37], ...p.zs.map(z => box(p.x, z, 1.75, 0.86)), box(h.x, h.z, h.w, h.d), box(g.x, g.z, 1.1, 0.8), box(j.x, j.z, j.w, j.d), box(b.x, b.z, b.w + 0.5, b.d + 0.5), [-9.4, -7, -6, -6.72], [8.4, 2.7, 9.3, 3.1], [-2.95, 4.75, -2, 5.0] /* the best of all time, the coin slot of the collector, the sign of the buffer */
    ]
  }
})()
// ---- the Canteen: a round oven, and a belt that carries what comes out of it down one long table for everybody; a kitchen along the back wall, and a bell that no one misses
export const CANTEEN = {
  oven: { x: -6.5, z: 0.4, r: 1.85, base: 0.8, high: 1.75, mouth: 1.9, w: 1.2, h: 0.86 }, // the dome over its base; mouth: so far right of its middle the arch ends
  table: { x0: -4.2, x1: 10.0, z: 0.4, d: 1.96, y: 0.76 }, belt: { x0: -5.6, x1: 10.1, w: 0.56, y: 0.835, speed: 0.36 }, seats: { xs: Array.from({ length: 8 }, (_, i) => -2.9 + i * 1.62), off: 1.52, y: 0.42 }, end: { x: 10.35, w: 1.0, d: 1.2, h: 1.5 },
  kitchen: { x0: -5.7, x1: 2.7, z: -6.5, d: 0.96, y: 0.92 }, pot: { x: 0.75, z: -6.42, r: 0.46, y: 1.5 }, fridge: { x: -7.75, z: -6.3, w: 1.8, d: 1.1, h: 2.3 }, menu: { x: 6.9, y: 2.62, w: 5.3, h: 3.1 }, neon: { x: -3.3, y: 4.15 }, java: { x: 12.3, z: -5.35, w: 3.1 },
  bell: { x: 2.4, z: 5.7, r: 0.74, y: 0.34 }, stack: { x: 11.9, z: 6.2, r: 1.22, y: 1.18 }, salt: [[6.6, 6.5], [7.75, 6.0]], round: { x: -4.1, z: 5.5, r: 0.66 }
}
const canteen = (() => {
  const { oven: o, table: t, seats: e, end: n, kitchen: k, pot: s, fridge: c, java: j, bell: b, stack: p, salt, round: r } = CANTEEN, sit = { clip: 'sit', sit: e.y }
  return {
    name: 'The Canteen', line: 'Soup of the day: technical debt.', pic: true, made: true,
    spots: [
      ...e.xs.flatMap(x => [at('lunch', x, t.z + e.off, PI, sit), at('lunch', x, t.z - e.off, 0, sit)]), ...[0.5, 2.6, 4.7].map(a => at('lunch', r.x + sin(a) * 1.18, r.z + cos(a) * 1.18, a + PI, sit)),
      at('soup', s.x, k.z + 1.12, PI), at('cook', -2.9, k.z + 1.1, PI, { clip: 'type' }), at('cook', -4.9, k.z + 1.1, PI, { clip: 'type' }), at('fridge', c.x + 0.1, c.z + 1.25, PI), at('coffee', j.x - 0.75, j.z + 1.25, PI, { clip: 'sip' }), at('coffee', j.x + 0.7, j.z + 1.3, PI - 0.3, { clip: 'sip' }), at('watch', o.x + 2.9, o.z - 2.0, -1.0), at('stand', b.x - 1.5, b.z + 0.9, 0.7), at('menu', 6.2, -4.7, PI), at('menu', 7.6, -4.6, PI + 0.2, { clip: 'talk' })
    ],
    hard: [
      box(o.x, o.z, o.r * 2 + 0.1, o.r * 2 + 0.1), [o.x + o.r - 0.1, t.z - 0.5, t.x0, t.z + 0.5], [t.x0, t.z - e.off - 0.24, t.x1, t.z + e.off + 0.24], box(n.x, t.z, n.w + 0.1, n.d + 0.1), [k.x0, -7, k.x1, k.z + k.d / 2], box(c.x, c.z, c.w, c.d), [4.2, -7, 9.6, -6.55], box(j.x, j.z, j.w, 1.0), box(b.x, b.z, 1.9, 1.9), box(p.x, p.z, p.r * 2 + 0.7, p.r * 2 + 0.7), [3.3, 5.8, 4.15, 6.2] /* what the bell hangs on */, box(13.82, 6.7, 0.4, 0.3), ...[0.5, 2.6, 4.7].map(a => box(r.x + sin(a) * 1.18, r.z + cos(a) * 1.18, 0.42, 0.42)), ...salt.map(([x, z]) => box(x, z, 0.86, 0.86)), box(r.x, r.z, 1.2, 1.2), box(-9.35, 3.4, 0.9, 0.9), box(14.2, 1.6, 0.9, 0.9), [-10, -5.2, -9.35, 0.4]
    ]
  }
})()
// ---- the Race Track: one lap through the whole room, over a ramp and past the people who cheer; the cars stand beside the lift. Everybody may walk over it: whoever drives looks out
export const TRACK = (() => {
  const wide = 1.15 /* half of the road */, [A, B, C, D] = [-3.9, 0.2, 4.1, 8.1] /* its four straight parts, from the back to the front: to the right, to the left, to the right, to the left */, start = [2, A]
  // the corners of the road as it is driven, and how round each is
  const corners = [[12.7, A, 2.3], [12.7, D, 2.3], [-3.6, D, 2], [-3.6, C, 2], [8, C, 1.95], [8, B, 1.95], [-7.6, B, 2.05], [-7.6, A, 2.05]], parts = []; let long = 0, [x, z] = start; const put = q => { if (q.long < 1e-6) return; parts.push({ ...q, s: long }); long += q.long }
  corners.forEach(([X, Z, r], i) => {
    const [u, w] = corners[i + 1] ?? start, a = [Math.sign(X - x), Math.sign(Z - z)], b = abs(u - X) > abs(w - Z) ? [Math.sign(u - X), 0] : [0, Math.sign(w - Z)], from = [X - a[0] * r, Z - a[1] * r], way = a[0] * b[1] - a[1] * b[0] // way: 1 to the right, -1 to the left
    put({ x, z, u: a[0], w: a[1], long: hypot(from[0] - x, from[1] - z) }); const c = [from[0] + b[0] * r, from[1] + b[1] * r]; put({ c, r, a: atan2(from[1] - c[1], from[0] - c[0]), way, long: r * PI / 2 }); [x, z] = [X + b[0] * r, Z + b[1] * r]
  }); put({ x, z, u: 1, w: 0, long: start[0] - x })
  const ring = (cx, cz, r, a, b, n) => Array.from({ length: n }, (_, i) => { const t = (a + (b - a) * i / (n - 1)) * PI / 180; return [cx + cos(t) * r, cz + sin(t) * r] })
  return {
    wide, parts, long, start, lanes: [A, B, C, D], grid: [0, 1, 2, 3].map(i => ({ back: 1.05 + i * 1.02, off: i % 2 ? 0.56 : -0.56 })), // so far behind the line, so far beside the middle
    ramp: { x0: 4.9, x1: 6.7, z: D, half: 1.1, y: 0.42 }, // one drives up from x1 and flies off at x0
    boosts: [{ x: -3.85, z: A, turn: PI / 2 }, { x: 8.75, z: D, turn: -PI / 2 }], puddle: { x: 1.4, z: B + 0.1, r: 0.64 },
    pits: [2.3, 3.4, 4.5, 5.6].map(z => ({ x: -7.55, z, turn: PI / 2 })), bench: [-10, 1.7, -9.38, 4.7], tiles: [-10, 1.6, -5.3, 10], // the cars, the tools at the wall, the floor under them
    screen: { x: -3.7, y: 2.95, w: 5.2, h: 2.75 }, gantry: { x: 2, z0: -5.35, z1: -2.45, y: 2.75 }, stand: { x0: 4.75, x1: 12.25, z0: -7, z1: -5.52, rows: [[-5.86, 0.45, [5.4, 6.7, 8, 9.3, 10.6, 11.9].map(x => x - 0.2)], [-6.52, 0.8, [6.05, 7.35, 8.65, 9.95, 11.25].map(x => x - 0.2)]] }, neon: { x: 8.5, y: 4.2 },
    // stacks of tyres around the bends: one jumps back from them, in a car or on foot
    tyres: { y: 0.5, r: 0.25, at: [...ring(10.4, -1.6, 3.85, -78, 2, 11), ...ring(10.4, 5.8, 3.85, -2, 62, 9), ...ring(-1.6, 6.1, 3.45, 116, 206, 11), ...ring(-5.55, -1.85, 3.55, 140, 236, 12), ...ring(6.05, 2.15, 3.42, -56, 56, 13)] },
    barrier: [14.05, -1.3, 14.4, 5.45, 0.42], rail: [-1.4, 9.5, 11.4, 9.68, 0.4], board: [-3.4, -1.98, 3.6, -1.82, 0.72], podium: { x: 4.6, z: 6.1, w: 0.86, d: 0.8, y: [0.5, 0.34, 0.22] }, duck: { x: 10.55, z: 1.9, r: 0.62, y: 1.35 },
    // cones: whoever drives into one sends it flying
    cones: [[-4.85, 1.75], [-4.85, 2.45], [-4.85, 3.15], [6.35, -2.35], [7.1, -2.1], [7.75, -1.7], [-1.3, 5.45], [-1.55, 6.1], [-1.3, 6.75], [9.9, 5.35], [10.35, 4.95], [3.3, 2.15], [-2.4, 2.15]]
  }
})()
/** The middle of the road after s metres: { x, z, turn: where one drives to, bend: 1 / how round, more than 0 to the right }. */
export function roadAt(s) {
  const { parts, long } = TRACK; s = (s % long + long) % long; let q = parts[0]; for (const p of parts) if (p.s <= s + 1e-9) q = p; const d = s - q.s; if (!q.c) return { x: q.x + q.u * d, z: q.z + q.w * d, turn: atan2(q.u, q.w), bend: 0 }
  const a = q.a + q.way * d / q.r; return { x: q.c[0] + cos(a) * q.r, z: q.c[1] + sin(a) * q.r, turn: atan2(-sin(a) * q.way, cos(a) * q.way), bend: q.way / q.r }
}
/** Where on the road x, z is: { s: after so many metres, off: so far beside its middle, more than 0 to the right }. near: about where one was, so that nobody jumps to the lane beside. */
export function onRoad(x, z, near = null) {
  const { parts, long } = TRACK; let best = null, low = 1e9
  for (const q of parts) {
    let d, off, far; if (!q.c) { d = max(0, min(q.long, (x - q.x) * q.u + (z - q.z) * q.w)); off = (z - q.z) * q.u - (x - q.x) * q.w; far = hypot(x - q.x - q.u * d, z - q.z - q.w * d) } else { const X = x - q.c[0], Z = z - q.c[1]; let t = (atan2(Z, X) - q.a) * q.way; t -= floor(t / (2 * PI) + 0.25 / 2 + 0.25) * 2 * PI /* from -135 to 225 degrees: the quarter is in the middle */; t = max(0, min(PI / 2, t)); d = t * q.r; const a = q.a + q.way * t; far = hypot(X - cos(a) * q.r, Z - sin(a) * q.r); off = (q.r - hypot(X, Z)) * q.way }
    const s = q.s + d, away = near === null ? 0 : abs(((s - near) / long % 1 + 1.5) % 1 - 0.5) * long, bad = far + max(0, away - 3) * 0.5; if (bad < low) { low = bad; best = { s, off, far } }
  } return best
}
const track = (() => {
  const { ramp: r, tyres, stand: t, barrier, rail, board, podium: p, duck: d, bench, gantry: g } = TRACK
  return {
    name: 'The Race Track', line: 'First one to the end wins. Race conditions apply.', pic: true, made: true, rail: false, levels: [r.y],
    ground: (x, z) => x > r.x0 && x < r.x1 && abs(z - r.z) < r.half ? r.y * (r.x1 - x) / (r.x1 - r.x0) : 0,
    spots: [...t.rows.flatMap(([z, sit, xs]) => xs.map(x => at('stands', x, z, 0, { clip: 'sit', sit }))), at('tools', bench[2] + 0.42, 3.05, -PI / 2, { clip: 'type' }), at('tools', bench[2] + 0.42, 4.25, -PI / 2, { clip: 'idle' }), at('watch', -5.6, 7.3, 1.9), at('watch', -6.2, 8.9, 2.1), at('watch', 3.4, -5.6, 0.5)],
    hard: [
      Object.assign([r.x0, r.z - r.half, r.x1, r.z + r.half, r.y], { ramp: true }) /* nobody walks over it, but whoever drives does */, ...tyres.at.map(([x, z]) => box(x, z, tyres.r * 1.8, tyres.r * 1.8, tyres.y, 1)), barrier, rail, board, [t.x0, t.z0, t.x1, t.z1], bench,
      ...[[g.x, g.z0], [g.x, g.z1]].map(([x, z]) => box(x, z, 0.24, 0.24)), box(p.x, p.z, p.w, p.d, p.y[0]), box(p.x - p.w, p.z, p.w, p.d, p.y[1]), box(p.x + p.w, p.z, p.w, p.d, p.y[2]), box(d.x, d.z, d.r * 2, d.r * 2), [-6.4, -7, -1, -6.5] /* the shelf under the screen */
    ]
  }
})()
/** What hangs on the left wall beside the door of every hall (hall/notices.js): the middle, how wide and high, how far its sheet is from the wall. */
export const NOTICE = { z: 5.75, y: 2.35, w: 0.84, h: 1.14, d: 0.036 }
export const HALLS = {
  canteen, arcade, cinema, pool, track,
  garden: empty('The Garden', 'Beehives. The only bugs we keep.'), quiet: empty('The Quiet Floor', 'Please do not merge loudly.'), gym: empty('The Gym', 'Heavy lifting, for once without a queue.'),
  // whatever the page does not know yet: a bare floor
  plain: { ...empty('A New Floor', 'Nobody knows yet what it will be.'), made: true }
}
// somebody stands or sits as high as the ground is there
for (const h of Object.values(HALLS)) if (h.ground) h.spots = h.spots.map(q => ({ ...q, y: q.y ?? h.ground(q.x, q.z) }))
/** What a hall is, by the name that plan.js gives a floor ('hall-pool'); null: another kind of floor. */
export const hallOf = way => typeof way === 'string' && way.startsWith('hall-') ? HALLS[way.slice(5).split(' ')[0]] ?? HALLS.plain : null
