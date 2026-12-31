// SPDX-License-Identifier: Apache-2.0
// The house as plain numbers: how big a floor is, who sits where, where one can stand, sit and walk. One floor for each team, over
// them the floors that the office built together (halls.js), all of them open to the front and to the right, so that one sees everybody.
// Nothing in here draws or needs a page: the shapes (tools/house), the page and the tests read the same numbers.
//   planOf(feed) → { floors, seats: Map(id → { f, i, r: 0 }), sign, people }, floors from the ground up:
//     { f, key, name, kind: 'team', team, style, way, look, side, seats }    a team sits here. style: a word of styles.js; null: one of the first four rooms
//     { f, key, name, kind: 'hall', hall, n, way, seats: [] }                the office built it, it was its build number n: nobody has a seat there
//   way: the name of what one can do there and walk through (spotsFor, hardOf, net, route); the garden on the roof has 'roof'
import { hash } from '../office/plan-feed.js'
import { HALLS, TRACK } from './halls.js'
import { LIFT, X0, X1, Z0, Z1, at, box, rows } from './measures.js'
import { STYLES } from './styles.js'
export { EDGE, H, LIFT, RISE, ROOF, SIT, SUN, T, X0, X1, Z0, Z1 } from './measures.js'
const { abs, ceil, cos, floor, hypot, max, min, round, sin, PI } = Math
export const LAWN = [-9.72, -6.72, 5.32, -1.38], GOAL = { x: -1.0, z: -6.2, w: 2.5, h: 1.2, d: 0.75 } // the grass on the roof, a step higher than its boards; and on it a goal: the middle of its back, open to the front
const GARDEN = { ground: (x, z) => x > LAWN[0] && x < LAWN[2] && z > LAWN[1] && z < LAWN[3] ? 0.15 : 0.04 }
export const PAD = { x: 9.6, z: 1.4, r: 3.4 } // the round place on the roof: what the next floor is made of piles up there
export const COURT = { x0: 11.9, x1: 14.9, z0: -1.6, z1: 4.4 }
export const MIRROR_AT = { x: -8.35, z: 3.95, r: 1.28 } // the corner to dress up: a round step, the mirror at its left
// ---- sixteen desks. Whoever works there sits behind them (z - 0.95) and looks to the front, to us
export const DESKS = Array.from({ length: 16 }, (_, i) => { const r = i >> 2, c = i % 4; return { i, x: -5.2 + 3.6 * c + (r % 2 ? 0.9 : 0), z: -2.6 + 3.4 * r } }), PER = DESKS.length
export const seatAt = i => ({ x: DESKS[i].x, z: DESKS[i].z - 0.95, turn: 0 })
// the order in which people take them: from the middle to the sides
const ORDER = [5, 6, 9, 10, 1, 2, 13, 14, 4, 7, 8, 11, 3, 0, 15, 12]
// ---- how the floors differ: what is on the right side, the colour of the panels, the two dyes of the rugs
export const SIDES = ['court', 'meet', 'library', 'canteen']
export const LOOKS = [
  { side: 3, panel: '#8d9a80', rugs: ['#8f9a80', '#bd8674'], dots: ['#cfa662', '#cfa662'] },
  { side: 0, panel: '#8d9a80', rugs: ['#bb7a5b', '#8f9a80'], dots: ['#cfa662', '#c7a86c'] },
  { side: 1, panel: '#8c9ba3', rugs: ['#7d93a2', '#c2ab84'], dots: ['#cfa662', '#b5704f'] },
  { side: 2, panel: '#a99b80', rugs: ['#c79d5e', '#7c8c78'], dots: ['#b5583a', '#cfa662'] },
  { side: 0, panel: '#b1917f', rugs: ['#b9826c', '#8296a0'], dots: ['#cfa662', '#cfa662'] },
  { side: 1, panel: '#98a283', rugs: ['#a3ab8c', '#c9a36a'], dots: ['#cfa662', '#a9502f'] }
]
/** The colours of a floor. */
export const lookOf = q => q.style ? STYLES[q.style].look : LOOKS[q.look]
/** Every way a floor can look, in the order in which floors take them: neighbours are far apart in colour. The last four are the rooms the house began with. */
export const WAYS = [...Object.keys(STYLES).filter(w => STYLES[w].made), 'court', 'library', 'canteen', 'meet']
// Which look each floor of a team has. The oldest floor chooses first, so whoever comes later changes nobody's room: what the office says (layout.wings[].style),
// then what the words of its name say (when nobody older has it), then one that nobody has yet, in an order of this office. In a tall house the looks come again, never twice within three floors.
function choose(floors, office, age) {
  const said = new Map((office.layout?.wings ?? []).map(w => [w.id, w.style])), used = new Map(WAYS.map(w => [w, 0])), turn = hash(String(office.id ?? office.name ?? '')) % WAYS.length, order = [...WAYS.slice(turn), ...WAYS.slice(0, turn)], near = (f, w) => [-2, -1, 1, 2].some(d => floors[f + d]?.wear === w)
  const old = [...floors].sort((a, b) => age(a) < age(b) ? -1 : age(a) > age(b) ? 1 : a.f - b.f), first = q => q.key.endsWith(':0')
  for (const q of old) if (first(q) && WAYS.includes(said.get(q.team))) { q.wear = said.get(q.team); used.set(q.wear, used.get(q.wear) + 1) }
  for (const q of old) if (!q.wear) { const own = first(q) && order.find(w => STYLES[w]?.words.test(q.name) && !used.get(w)), free = order.filter(w => !near(q.f, w)), w = own || (free.length ? free : order).reduce((a, b) => used.get(b) < used.get(a) ? b : a); q.wear = w; used.set(w, used.get(w) + 1) }
  for (const q of floors) { const { wear } = q; delete q.wear; if (STYLES[wear]) Object.assign(q, { style: wear, way: wear, side: SIDES.indexOf(STYLES[wear].like) }); else { q.side = SIDES.indexOf(wear); q.way = wear; q.look = LOOKS.findIndex(l => l.side === q.side) } }
}
export const levelY = f => f * RISE
// ---- where one can do something: on every floor, on every floor of a team, in the first four rooms, and on each side of them
export const SPOTS = {
  every: [at('rail', -4.6, 9.3, 0), at('rail', -3.2, 9.3, -0.25), at('rail', 2.3, 9.3, 0.1)],
  desks: [
    at('coffee', -9.25, -4.4, PI, { clip: 'sip' }), at('coffee', -8.35, -4.32, PI, { clip: 'idle' }), at('coffee', -7.25, -4.35, 2.75, { clip: 'sip' }),
    at('window', X0 + 0.5, -2.25, PI / 2, { clip: 'sit', sit: 0.55 }), at('window', X0 + 0.5, -3.35, PI / 2, { clip: 'sit', sit: 0.55 }), at('board', 3.3, -5.45, 2.2), at('board', 4.0, -4.1, 2.75), at('mirror', -8.2, 3.95, -PI / 2, { y: 0.08 })
  ],
  calm: [
    at('sofa', 8.2, -5.0, -PI / 2, { clip: 'sit', sit: 0.45 }), at('sofa', 8.2, -4.15, -PI / 2, { clip: 'sit', sit: 0.45 }), at('sofa', 8.2, -3.3, -PI / 2, { clip: 'sit', sit: 0.45 }), at('chair', 4.95, -5.15, 1.15, { clip: 'sit', sit: 0.45 }),
    at('books', -5.45, -5.85, PI), at('books', 1.75, -5.85, PI), at('stand', 9.0, 0.2, 1.2), at('stand', 9.15, 2.9, 1.7), at('warm', 7.38, -5.42, 2.75)
  ],
  court: [
    at('play', 13.4, -0.75, 0, { clip: 'pong' }), at('play', 13.4, 3.55, PI, { clip: 'pong' }), at('watch', 11.2, -0.4, PI / 2), at('watch', 11.15, 3.1, PI / 2, { clip: 'cheer' }),
    at('bag', 11.35, 6.5, 1.3, { clip: 'sit', sit: 0.42 }), at('bag', 12.75, 8.15, -3.03, { clip: 'sit', sit: 0.42 }), at('bag', 13.95, 6.75, -1.5, { clip: 'sit', sit: 0.42 })
  ],
  meet: [
    ...rows([[11.8, -5.4, 0], [12.55, -5.45, 0], [13.3, -5.4, 0], [11.8, -3.5, PI], [13.3, -3.5, PI], [14.3, -4.45, -PI / 2]], ([x, z, a]) => at('meet', x, z, a, { clip: 'talk', sit: 0.46 })),
    ...rows([[11.4, 1.25, 0], [12.6, 1.25, 0], [13.8, 1.25, 0], [11.4, 2.95, PI], [12.6, 2.95, PI], [13.8, 2.95, PI]], ([x, z, a]) => at('table', x, z, a, { clip: 'sit', sit: 0.78 })),
    ...rows([11.85, 12.6, 13.35], x => at('sofa', x, 8.15, PI, { clip: 'sit', sit: 0.45 })), at('slides', 10.95, -6.0, 0.75, { clip: 'talk' })
  ],
  library: [
    ...rows([-1.4, 0.1, 1.6], z => at('read', 11.35, z, PI / 2, { clip: 'sit', sit: 0.46 })), ...rows([-1.4, 0.1, 1.6], z => at('read', 13.55, z, -PI / 2, { clip: 'sit', sit: 0.46 })),
    at('chair', 11.2, 7.0, 0.9, { clip: 'sit', sit: 0.45 }), at('chair', 13.7, 7.0, -0.9, { clip: 'sit', sit: 0.45 }), at('books', 11.0, -5.75, PI), at('books', 14.0, -5.75, PI)
  ],
  canteen: [
    ...rows([11.2, 12.55, 13.9], x => at('coffee', x, -4.55, PI, { clip: 'sip' })),
    ...rows([0, 1.6, 3.2, 4.8], z => at('eat', 11.5, z, PI / 2, { clip: 'sit', sit: 0.46 })), ...rows([0, 4.8], z => at('eat', 13.5, z, -PI / 2, { clip: 'sit', sit: 0.46 })) // (the two in the middle are behind the table, there is no way in)
  ],
  roof: [
    ...rows([-6.1, -4.9, -3.7], x => at('table', x, 4.75, 0, { clip: 'sit', sit: 0.5, y: 0.04 })), ...rows([-6.1, -4.9, -3.7], x => at('table', x, 6.45, PI, { clip: 'sit', sit: 0.5, y: 0.04 })),
    at('chair', 0.2, 5.2, 2.6, { clip: 'sit', sit: 0.45, y: 0.04 }), at('chair', 2.6, 5.8, -2.5, { clip: 'sit', sit: 0.45, y: 0.04 }), at('bag', -1.2, 2.0, 0.4, { clip: 'sit', sit: 0.42, y: 0.04 }), at('bag', 0.4, 1.4, -1.2, { clip: 'sit', sit: 0.42, y: 0.04 }), at('bag', -3.2, 1.6, 1.4, { clip: 'sit', sit: 0.42, y: 0.04 }),
    at('rail', -1.0, 9.3, 0, { y: 0.04 }), at('rail', 1.6, 9.3, 0.2, { y: 0.04 }), at('stand', 4.6, 1.6, PI / 2, { y: 0.04 }), at('button', 5.55, 4.45, PI / 2, { y: 0.04 }),
    ...rows([2.55, 3.3, 4.05], z => at('chair', 14.0, z, -PI / 2, { clip: 'sit', sit: 0.48, y: 0.04 })), at('watch', 9.3, -2.35, PI, { y: 0.04 }), at('watch', 6.9, -5.1, PI, { y: 0.04 }), at('watch', 10.4, -5.1, PI, { y: 0.04 }),
    at('grass', -5.9, -4.4, 0.35, { clip: 'sit', sit: 0.12, y: 0.15 }), at('grass', 2.7, -4.6, -0.3, { clip: 'sit', sit: 0.12, y: 0.15 }), at('ball', -0.3, -2.0, -2.9, { y: 0.15 }), at('ball', -2.3, -2.5, 2.2, { y: 0.15 }), at('keeper', GOAL.x, GOAL.z + 0.62, 0, { clip: 'keeper', y: 0.15 })
  ]
}
const first = way => way.split(' ')[0], hall = way => way.startsWith('hall-') ? HALLS[way.slice(5)] : null
/** How the ground of a floor goes, for a floor that is not flat: ground(x, z), and tail and head: how one gets into its water and out again (halls.js says how). A hall has them, and a look (styles.js) may have them too. */
export const landOf = way => way === 'roof' ? GARDEN : hall(first(way)) ?? STYLES[first(way)] ?? {}
/** Everything one can do where the way has this name. */
export const spotsFor = way => way === 'roof' ? SPOTS.roof : [...(hall(way)?.rail === false ? [] : SPOTS.every), ...(hall(way) ? hall(way).spots : [...SPOTS.desks, ...(SPOTS[way] ? [...SPOTS.calm, ...SPOTS[way]] : STYLES[way].spots)])]
/** Everything one can do on floor f (roof: one above the last floor). */
export const spotsOf = (plan, f) => spotsFor(plan.floors[f]?.way ?? 'roof')
// ---- what one cannot walk through: [x0, z0, x1, z1], and how high its top is, when one can jump on it
export const HARD = {
  desks: [...DESKS.map(d => box(d.x, d.z, 2, 1)), ...DESKS.map(d => box(d.x, d.z - 0.86, 0.5, 0.5)), [X0, -4.35, X0 + 0.86, 1.25], [X0, 2.7, -9.35, 5.0], [-8.75, 2.9, -8.4, 4.1], [-9.45, 4.95, -8.0, 5.25], box(-8.85, 5.85, 0.5, 0.5), box(-8.35, -5.55, 2.7, 0.95), [X0, -7, -7.05, -6.5]],
  calm: [
    [-6.35, -7, -4.55, -6.5], [-2.85, -7, -0.65, -6.55], [0.85, -7, 2.65, -6.5], [3.6, -7, 6.75, -6.4],
    [4.38, -5.6, 5.35, -4.7], box(8.4, -4.15, 1.0, 2.75), box(6.72, -4.2, 0.9, 1.45), box(7.75, -6.3, 1.0, 0.9), box(8.6, -6.42, 0.6, 0.5),
    ...[[-9.3, -4.95], [-9.1, 9.0], [-3.62, -6.35], [-9.2, 2.35], [9.15, -2.45]].map(([x, z]) => box(x, z, 0.5, 0.5)), box(0.65, 9.25, 1.1, 1.1), box(8.3, 1.3, 1.2, 1.2) /* leaves as wide as a robot */, [3.4, 9.4, 5.8, 10], [7.0, 9.4, 10.8, 10], [11.7, 9.4, 15, 10], [14.4, 4.3, 15, 8.9], [14.4, -5.9, 15, -0.5], box(9.35, 5.5, 0.4, 0.4)
  ],
  court: [[COURT.x0 - 0.05, COURT.z0 - 0.1, COURT.x0 + 0.05, 0.85], [COURT.x0 - 0.05, 1.95, COURT.x0 + 0.05, COURT.z1], [COURT.x0, COURT.z0 - 0.1, COURT.x1, COURT.z0 + 0.03], [COURT.x0, COURT.z1 - 0.03, COURT.x1, COURT.z1 + 0.05], [COURT.x1 - 0.05, COURT.z0, COURT.x1 + 0.05, COURT.z1], [COURT.x0 + 0.7, 1.36, COURT.x1, 1.44, 0.42] /* the net */, box(12.6, 6.85, 0.9, 0.9, 0.45), ...[[11.35, 6.5], [12.75, 8.15], [13.95, 6.75]].map(([x, z]) => box(x, z, 0.9, 0.9, 0.42, 1)), box(9.55, -6.3, 0.5, 0.5), box(14.3, -6.2, 0.6, 0.6), box(14.3, 9.0, 0.6, 0.6), box(10.35, -6.3, 0.5, 0.5), box(11.0, 9.3, 0.5, 0.5)],
  meet: [[10.1, -7, 10.2, -1.85], [11.07, -1.97, 15, -1.83], [11.07, -1.9, 12.0, -1.68] /* the door, open all the way */, box(12.55, -4.45, 2.7, 1.25), ...[[-0.75, -0.95], [0, -1.0], [0.75, -0.95], [-0.75, 0.95], [0.75, 0.95], [1.75, 0]].map(([x, z]) => box(12.55 + x, -4.45 + z, 0.5, 0.5)), box(12.6, 2.1, 3.4, 0.95), ...[-1.2, 0, 1.2].flatMap(x => [0.85, -0.85].map(z => box(12.6 + x, 2.1 + z, 0.4, 0.4))), box(12.6, 8.3, 2.5, 0.95), box(12.6, 6.6, 0.95, 0.95, 0.4), box(14.3, 9.0, 0.6, 0.6), box(11.0, 9.3, 0.5, 0.5)],
  library: [[9.95, -7, 14.95, -6.5], [12.6, -6.5, 13.4, -5.6], box(12.45, 0.1, 1.25, 4.6), ...[-1.5, 0, 1.5].flatMap(z => [-1.1, 1.1].map(x => box(12.45 + x, 0.1 + z, 0.5, 0.5))), [10.68, 6.57, 11.63, 7.43], [13.27, 6.57, 14.22, 7.43], box(12.45, 6.6, 0.45, 0.45, 0.43), box(12.45, 8.2, 0.4, 0.4), box(14.3, 9.0, 0.6, 0.6), box(11.0, 9.3, 0.5, 0.5)],
  canteen: [box(12.55, -5.65, 4.2, 0.95), [10.4, -7, 14.7, -6.6], box(12.5, 2.4, 1.1, 6.4), ...[-2.4, -0.8, 0.8, 2.4].flatMap(z => [-1, 1].map(x => box(12.5 + x, 2.4 + z, 0.5, 0.5))), box(14.3, 9.0, 0.6, 0.6), box(11.0, 9.3, 0.5, 0.5)],
  roof: [...[[-8.2, -5.2], [-3.6, -5.7], [1.6, -5.2], [4.2, -3.0]].map(([x, z]) => box(x, z, 0.24, 0.24)) /* the trees */, [-9.75, -6.75, 5.35, -6.25] /* and what grows behind them */, ...[-8.7, -5.3, -1.9, 1.5, 4.7].map(x => box(x, -1.44, 0.12, 0.12)), box(5.16, -1.66, 0.2, 0.2), ...[-1, 1].map(e => box(GOAL.x + e * GOAL.w / 2, GOAL.z + GOAL.d / 2, 0.1, GOAL.d)), box(-4.9, 5.6, 3.6, 1.0), ...[-6.1, -4.9, -3.7].flatMap(x => [4.75, 6.45].map(z => box(x, z, 0.4, 0.4))), ...[-7.7, -4.9, -2.1].flatMap(x => [3.7, 7.5].map(z => box(x, z, 0.15, 0.15))), [-0.23, 4.77, 0.63, 5.77], [2.17, 5.37, 3.03, 6.37], ...[[-1.2, 2.0], [0.4, 1.4], [-3.2, 1.6]].map(([x, z]) => box(x, z, 0.85, 0.85, 0.46, 1)), box(1.4, 4.6, 0.45, 0.45, 0.41), ...[[-9.2, 1.2], [4.6, 8.8], [-1.6, 9.0], [5.6, -3.4], [13.8, 7.0], [14.0, -4.2]].map(([x, z]) => box(x, z, 0.65, 0.65)), box(PAD.x, PAD.z, 5.4, 5.4), box(6.3, 4.35, 0.5, 0.5), box(4.85, 5.35, 0.25, 0.25) /* the post of the lamp over the button */, box(12.9, -5.65, 1.4, 1.4), box(6.95, -6.1, 2.65, 1.0), box(10.4, -6.1, 2.45, 1.0), box(8.15, -3.3, 0.3, 0.3), box(9.35, -3.15, 1.15, 0.25), box(14.5, -1.6, 0.45, 0.45), box(14.1, 3.3, 0.75, 2.4), [14.58, -4, 15, 9.2] /* the edge of the roof, where the flowers are */]
}
/** What of it belongs to this way alone. */
export const ownOf = way => HARD[way] ?? hall(way)?.hard ?? STYLES[way].hard
/** What is hard on a floor. Its way may have a longer name when people put something there (desk.js: its first word is the way, and HARD[all of it] what is its own, with those things). */
export const hardOf = way => { const w = first(way), own = HARD[way] ?? ownOf(w); return w === 'roof' || hall(w) ? own : [...HARD.desks, ...(SPOTS[w] ? HARD.calm : []), ...own] }
// ---- the ways: a net of small squares, half a robot away from everything hard
export const CELL = 0.25, WIDE = round((X1 - X0) / CELL), DEEP = round((Z1 - Z0) / CELL), BODY = 0.27
/** Where the small car of a floor stands (wheels.js): before the lift, at the front edge. There is room for it on every kind of floor. On the race track there are four. */
export const PARK = { x: -7.85, z: 9.08, turn: PI / 2, w: 1.5, d: 0.96 }
export const parksOf = way => way === 'hall-track' ? TRACK.pits.map(q => ({ ...PARK, ...q })) : way === 'roof' ? [] : [PARK]
// (nobody walks over such a place, also when its car is on its way)
const wides = {}
/** The same net for something that is wider than a robot: its name, for route, nearest and standable. body: half of how wide it is. */
export const wider = (kind, body) => { const name = `${kind} ~${body}`; wides[name] ??= [kind, body]; return name }
const nets = {}, cell = (x, z) => [min(WIDE - 1, max(0, floor((x - X0) / CELL))), min(DEEP - 1, max(0, floor((z - Z0) / CELL)))]
/** kind: the way of a floor, or 'roof'. 1: one can stand there. */
export function net(kind) {
  if (nets[kind]) return nets[kind]; const free = new Uint8Array(WIDE * DEEP).fill(1), block = ([x0, z0, x1, z1], b) => { for (let j = max(0, floor((z0 - b - Z0) / CELL)); j < min(DEEP, ceil((z1 + b - Z0) / CELL)); j++) for (let i = max(0, floor((x0 - b - X0) / CELL)); i < min(WIDE, ceil((x1 + b - X0) / CELL)); i++) { const x = X0 + (i + 0.5) * CELL, z = Z0 + (j + 0.5) * CELL; if (hypot(max(x0 - x, 0, x - x1), max(z0 - z, 0, z - z1)) < b) free[j * WIDE + i] = 0 } }
  const [own, body] = wides[kind] ?? [kind, BODY]; for (const h of hardOf(own)) block(h, body); for (const w of [[X0 - 1, Z0 - 1, X0, Z1 + 1], [X1, Z0 - 1, X1 + 1, Z1 + 1], [X0 - 1, Z0 - 1, X1 + 1, Z0], [X0 - 1, Z1 - 0.2, X1 + 1, Z1 + 1]]) block(w, body); if (own === kind) for (const q of parksOf(first(own))) block(box(q.x, q.z, q.w, q.d), BODY)
  // only what one can get to from the lift: behind a long table there may be room, but no way in
  nets[kind] = free; const [i, j] = cell(...nearest(kind, ...LIFT.out)), seen = new Uint8Array(WIDE * DEEP), line = [j * WIDE + i]; seen[line[0]] = 1; while (line.length) { const v = line.pop(), x = v % WIDE; for (const w of [x ? v - 1 : -1, x < WIDE - 1 ? v + 1 : -1, v - WIDE, v + WIDE]) if (w >= 0 && w < WIDE * DEEP && free[w] && !seen[w]) { seen[w] = 1; line.push(w) } } return nets[kind] = seen
}
const lists = {}
/** All places where one can stand: [x, z], one for each square. */
export const spaces = kind => { if (lists[kind]) return lists[kind]; const F = net(kind), l = []; for (let k = 0; k < F.length; k++) if (F[k]) l.push([X0 + (k % WIDE + 0.5) * CELL, Z0 + (floor(k / WIDE) + 0.5) * CELL]); return lists[kind] = l }
export const standable = (kind, x, z) => { const [i, j] = cell(x, z); return x > X0 && x < X1 && z > Z0 && z < Z1 && net(kind)[j * WIDE + i] === 1 }
/** The nearest place where one can stand. */
export function nearest(kind, x, z, most = 3) {
  const F = net(kind), [ci, cj] = cell(x, z); let best = null, far = most * most; const r = ceil(most / CELL)
  for (let j = max(0, cj - r); j <= min(DEEP - 1, cj + r); j++) for (let i = max(0, ci - r); i <= min(WIDE - 1, ci + r); i++) { if (!F[j * WIDE + i]) continue; const a = X0 + (i + 0.5) * CELL, b = Z0 + (j + 0.5) * CELL, d = (a - x) ** 2 + (b - z) ** 2; if (d < far) { far = d; best = [a, b] } } return best
}
// ---- a seat is not a place to walk to: one gets on it with a small hop, from the free place before it, else from its side; from behind (there is its back) only when there is no other way
const doors = new Map(), REACH = 2.2
/** From where one gets on a seat, and where one stands after it: [x, z]. q: { x, z, turn }. to: [x, z], when one wants to go on from there in that direction. */
export function onto(kind, q, to = null) {
  const key = `${kind} ${q.x} ${q.z} ${q.turn}`, had = doors.get(key); if (had && !to) return had; const F = net(kind), [ci, cj] = cell(q.x, q.z), r = ceil(REACH / CELL), fx = sin(q.turn), fz = cos(q.turn), others = hardOf(kind).filter(h => q.x < h[0] || q.x > h[2] || q.z < h[1] || q.z > h[3]), l = to && hypot(to[0] - q.x, to[1] - q.z); let best = null, low = 1e9
  for (let j = max(0, cj - r); j <= min(DEEP - 1, cj + r); j++) for (let i = max(0, ci - r); i <= min(WIDE - 1, ci + r); i++) {
    if (!F[j * WIDE + i]) continue; const x = X0 + (i + 0.5) * CELL, z = Z0 + (j + 0.5) * CELL, dx = x - q.x, dz = z - q.z, d = hypot(dx, dz); if (d > REACH) continue; const front = d > 0.05 ? (dx * fx + dz * fz) / d : 1
    let bad = d * d * 0.8 + d * 0.4 + (front > 0.4 ? 0 : front > -0.3 ? 0.15 : 0.9); if (l > 0.05) bad += 0.5 * (1 - (dx * (to[0] - q.x) + dz * (to[1] - q.z)) / l / max(d, 0.05)); if (bad >= low) continue
    for (let k = 0.1; k < d; k += 0.1) { const a = q.x + dx * k / d, b = q.z + dz * k / d; if (others.some(h => a > h[0] - 0.12 && a < h[2] + 0.12 && b > h[1] - 0.12 && b < h[3] + 0.12)) bad += 0.35 } if (bad < low) { low = bad; best = [x, z] }
  }
  best ??= nearest(kind, q.x, q.z); if (!to) doors.set(key, best); return best
}
/** How high one hops to get on a seat, or down from it: over an arm of it from the side, over its back from behind. at: [x, z], where one stands. */
export const leap = (q, [x, z]) => { const d = hypot(x - q.x, z - q.z), front = d > 0.05 ? ((x - q.x) * sin(q.turn) + (z - q.z) * cos(q.turn)) / d : 1; return front > 0.4 ? 0.26 : front > -0.3 ? 0.4 : 0.66 }
// can one go from a to b in a straight line?
const straight = (F, ax, az, bx, bz) => { const l = hypot(bx - ax, bz - az), n = ceil(l / (CELL * 0.45)); for (let k = 0; k <= n; k++) { const [i, j] = cell(ax + (bx - ax) * k / n, az + (bz - az) * k / n); if (!F[j * WIDE + i]) return false } return true }
/** The way from a to b on one floor: points [x, z], without a. Both may lie where one cannot stand (a chair). route.looked: how many squares the last one took. */
export function route(kind, ax, az, bx, bz) {
  const F = net(kind), s = standable(kind, ax, az) ? [ax, az] : nearest(kind, ax, az) ?? [ax, az], e = standable(kind, bx, bz) ? [bx, bz] : nearest(kind, bx, bz) ?? [bx, bz], end = e[0] === bx && e[1] === bz ? [] : [[bx, bz]], begin = s[0] === ax && s[1] === az ? [] : [s]
  if (straight(F, ...s, ...e)) return [...begin, e, ...end]
  const [si, sj] = cell(...s), [ei, ej] = cell(...e), N = WIDE * DEEP, from = new Int32Array(N).fill(-1), cost = new Float64Array(N).fill(1e9) /* (with 32 bits two equal ways are not equal, and each square comes again and again) */, goal = ej * WIDE + ei, h = (i, j) => { const a = abs(i - ei), b = abs(j - ej); return max(a, b) + 0.414 * min(a, b) }
  // a heap of [how long at least, place]
  const Q = [], push = (k, v) => { let i = Q.length; Q.push([k, v]); while (i) { const u = i - 1 >> 1; if (Q[u][0] <= Q[i][0]) break; [Q[u], Q[i]] = [Q[i], Q[u]]; i = u } }, pop = () => { const t = Q[0], l = Q.pop(); if (Q.length) { Q[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= Q.length) break; if (c + 1 < Q.length && Q[c + 1][0] < Q[c][0]) c++; if (Q[i][0] <= Q[c][0]) break; [Q[i], Q[c]] = [Q[c], Q[i]]; i = c } } return t[1] }
  cost[sj * WIDE + si] = 0; push(h(si, sj), sj * WIDE + si); let ok = false; route.looked = 0
  while (Q.length) {
    const v = pop(), i = v % WIDE, j = floor(v / WIDE); route.looked++; if (v === goal) { ok = true; break }
    for (let q = 0; q < 8; q++) { const di = [1, -1, 0, 0, 1, 1, -1, -1][q], dj = [0, 0, 1, -1, 1, -1, 1, -1][q], a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= WIDE || b >= DEEP) continue; const w = b * WIDE + a; if (!F[w] || q > 3 && (!F[j * WIDE + a] || !F[b * WIDE + i])) continue; const c = cost[v] + (q > 3 ? 1.414 : 1); if (c < cost[w] - 1e-6) { cost[w] = c; from[w] = v; push(c + h(a, b), w) } }
  }
  if (!ok) return [...begin, e, ...end]
  const line = [e]; for (let v = from[goal]; v >= 0 && v !== sj * WIDE + si; v = from[v]) line.push([X0 + (v % WIDE + 0.5) * CELL, Z0 + (floor(v / WIDE) + 0.5) * CELL]); line.push(s); line.reverse()
  // pulled tight like a string
  const out = []; let k = 0; while (k < line.length - 1) { let m = line.length - 1; while (m > k + 1 && !straight(F, ...line[k], ...line[m])) m--; out.push(line[m]); k = m } return [...begin, ...out, ...end]
}
// ---- the floors of one office, worked out from its feed. The same people always give the same house, on every screen. Who joins later moves nobody, but for one moment: a team that gets one more floor sends its newest people up with them, so that nobody sits there alone.
const early = (a, b) => (a.joined_at ?? '') < (b.joined_at ?? '') ? -1 : (a.joined_at ?? '') > (b.joined_at ?? '') ? 1 : a.id < b.id ? -1 : 1
export function planOf(feed) {
  const { office } = feed, people = [...feed.people].sort(early), by = new Map(people.map(p => [p.id, p]))
  // the teams: the wings of the office in its own order, then everybody who has none
  const wings = new Map((office.layout?.wings ?? []).map(w => [w.id, { id: w.id, name: w.name, people: [] }])), rest = { id: '', name: '', people: [] }, wingOf = p => wings.get(p.wing) ?? wings.get(by.get(p.owner)?.wing) ?? rest
  for (const p of people) wingOf(p).people.push(p); const teams = [...wings.values(), rest].filter(w => w.people.length); if (rest.people.length) rest.name = teams.length > 1 ? 'Everybody else' : office.name ?? 'The Team'; if (!teams.length) teams.push(Object.assign(rest, { name: office.name ?? 'The Team' }))
  const floors = [], seats = new Map()
  for (const w of teams) {
    const n = max(1, ceil(w.people.length / PER)), mine = Array.from({ length: n }, (_, i) => { const q = { f: floors.length, key: `${w.id}:${i}`, name: w.name + (n > 1 ? ` ${i + 1}` : ''), kind: 'team', team: w.id, style: null, way: 'court', look: 0, side: 0, seats: Array(PER).fill(null) }; floors.push(q); return q })
    // people first come, first sit: a floor is filled to two thirds with them, so that their agents find a desk beside them
    const sit = (p, q, i) => { q.seats[i] = p.id; seats.set(p.id, { f: q.f, r: 0, i }) }, free = q => ORDER.find(i => !q.seats[i]), humans = q => q.seats.filter(id => id && by.get(id)?.kind !== 'agent').length
    const beside = (p, q, i) => { let best = -1, far = 1e9; for (const k of ORDER) { if (q.seats[k]) continue; const d = hypot((DESKS[k].x - DESKS[i].x) * 0.8, DESKS[k].z - DESKS[i].z); if (d < far - 1e-6) { far = d; best = k } } if (best < 0) return false; sit(p, q, best); return true }
    const take = p => { if (seats.has(p.id)) return; const boss = p.owner && by.get(p.owner); if (boss && wingOf(boss) === w) { take(boss); const s = seats.get(boss.id); if (beside(p, floors[s.f], s.i)) return } const agent = p.kind === 'agent', q = (agent ? null : mine.find(q => humans(q) < 11 && free(q) !== undefined)) ?? mine.find(q => free(q) !== undefined); sit(p, q, free(q)) }
    for (const p of w.people) take(p)
  }
  choose(floors, office, q => q.seats.reduce((a, id) => { const t = by.get(id)?.joined_at; return t && (!a || t < a) ? t : a }, ''))
  // over them what the office built, the newest on top. (A cellar would lie below the ground: not yet)
  for (const b of feed.flight?.built ?? []) if (b.hall !== 'cellar') floors.push(hallFloor(b, floors.length, floors))
  return { size: 'house', floors, seats, people: people.length, sign: signOf(floors) }
}
/** Two plans with the same sign are the same house. */
export const signOf = floors => floors.map(f => f.key + f.name + (f.kind === 'team' ? f.way : '')).join('|')
/** A floor that the office built, as number f of the house. b: { n, hall } of the feed. One that this page does not know yet is empty. */
export function hallFloor({ n, hall }, f, before = []) { const known = Object.hasOwn(HALLS, hall) ? hall : 'plain', v = before.filter(q => q.hall === known && q.n < n).length + 1; return { f, key: `hall:${n}:${hall}`, name: HALLS[known].name + (v > 1 ? ` v${v}` : ''), kind: 'hall', hall: known, n, way: `hall-${HALLS[known].made ? known : 'plain'}`, look: 0, side: 0, seats: [] } }
/** The parts of the house (tools/house/pack.mjs) of which a floor is made. */
export const partsOf = q => ['base', ...(q.kind === 'hall' ? [q.way] : ['desks', ...(q.style ? [q.style] : ['calm', `side${q.side}`])])]
/** On which floor somebody is at home. */
export const homeOf = (plan, id) => plan.seats.get(id)?.f ?? 0
export { hash }
