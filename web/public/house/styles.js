// SPDX-License-Identifier: Apache-2.0
// How the floors of the teams differ. The first four are the rooms the house began with (plan.js: SIDES, LOOKS); each of the others is a place of its own,
// and what stands in it is made by tools/house/rooms.
//   like: which of the first four plans it follows, so that what the office buys together finds its place (upgrades.js)
//   words: what the name of a team says when this is its floor.   spots, hard: as in plan.js, for what stands there besides the desks
//   look: what every floor of a team has, in the colours of this one. panel: the wood round the window. rugs, dots: the dyes of the two rugs; rug: their pattern (rug.js),
//     null: there are none. wood, cloth: desks, chairs, the bar. band, name, number: the band of the floor and its letters. wall: the wall with the window.
//     drape: its curtains. sign: the board with the name of the team, and its letters. tiles: false where its own wall covers those behind the coffee bar, which would come through it
import { at, box, rows } from './measures.js'
const { PI, abs, atan2, cos, hypot, max, min, sin } = Math, sit = (clip = 'sit', y = 0.46) => ({ clip, sit: y }), E = 11.05 // where the pier of the harbour ends
// The pond of the tea house: its middle, how far its shore is in a direction, the water; the bridge over it, and what of it one can stand in (a robot is wider than a koi)
export const POND = { x: 12.35, z: -0.65, y: 0.235, shore: a => 1 / (abs(cos(a) / 2.3) ** 2.6 + abs(sin(a) / 4.25) ** 2.6) ** (1 / 2.6) * (1 + 0.05 * sin(a * 3 + 1)), bridge: { z: 1.35, x0: 10, x1: 14.72, wide: 1.25 }, in: (x, z, off = 0.55) => { const a = atan2(z - POND.z, x - POND.x); return hypot(x - POND.x, z - POND.z) < POND.shore(a) - off }, banks: { left: 9.4, front: 4.12, back: 0.32, fore: 2.4 } }
const plank = x => { const { x0, x1 } = POND.bridge; return x < x0 ? 0.185 * max(0, (x - x0 + 0.3) / 0.3) : 0.185 + 0.82 * max(0, sin(min(1, (x - x0) / (x1 - x0)) * PI)) ** 0.9 }
// The sea of the harbour: where the pier ends, how high the water is, and how deep somebody in a life ring hangs in it
export const SEA = { edge: E, y: 0.03, deep: -0.6 }
export const STYLES = {
  // ---- The tea house: mats of straw, walls of paper, a pond with a red bridge, a garden of sand round an old stone
  tea: {
    made: true, like: 'canteen', words: /product|people|culture|\bhr\b|strategy|founders|leadership|partner/i,
    look: { panel: '#4a3527', rug: null, rugs: ['#8f9a80', '#8f9a80'], dots: ['#cfa662', '#cfa662'], wood: '#73513a', cloth: '#3f4f74', band: '#38423d', name: '#f2e8d4', number: '#e58a5e', wall: '#e8dcc2', drape: '#39476b', sign: ['#2f3a35', '#f2e8d4', '#b98a55'], tiles: false },
    spots: [
      ...rows([-5.75, -4.75], z => at('sofa', 4.78, z, PI / 2, sit('talk', 0.33))), ...rows([-5.75, -4.75], z => at('sofa', 7.32, z, -PI / 2, sit('sit', 0.33))),
      ...rows([2.5, 3.1, 3.7], z => at('chair', 9.45, z, PI / 2, sit('sit', 0.44))), at('koi', 9.4, -1.6, 1.4, { clip: 'talk' }), at('koi', 9.4, -3.3, 1.2), at('koi', 12.2, 1.2, -2.9, { y: plank(12.2) }), at('wade', 11.6, -2.6, 0.6), at('wade', 12.9, -1.1, -0.9), at('stand', 9.85, 5.6, 1.1), at('stand', 9.9, 7.6, 1.5, { clip: 'talk' }), at('books', -3.9, -5.95, PI), at('stand', 1.9, -5.95, PI), at('stand', 8.9, -5.85, PI)
    ],
    hard: [[-6.3, -7, -4.05, -6.4], [-3.3, -7, 2.8, -6.4], [4.2, -6.3, 7.9, -4.2], [8.1, -7, 9.8, -6.35], [9.7, -7, 11.0, -6.0], [10.95, -7, 15, -4.7], [9.75, -5.0, 15, 0.77], [9.75, 1.93, 15, 3.75] /* the pond, and the bridge between them */, [9.65, 0.77, 10.0, 1.12] /* a stone at its foot */, box(9.45, 3.1, 0.5, 2.4, 0.44), box(14.45, 4.42, 0.75, 0.75), [10.15, 4.9, 15, 9.05], [3.3, 9.25, 10.1, 9.8], box(-9.12, 9.0, 0.6, 0.6)],
    // the bridge goes up and down; into the pond one hops over its stones, and out of it the same way
    ground: (x, z) => abs(z - POND.bridge.z) < POND.bridge.wide / 2 && x > POND.bridge.x0 - 0.3 ? plank(x) : 0,
    tail: (x, z) => POND.in(x, z, 0.3) && abs(z - POND.bridge.z) > 0.7 ? { how: 'walk', at: [POND.banks.left, z], line: [[POND.banks.left, 0, z, 1.7], [9.9, 0.5, z, 1.5], [10.5, 0.42, z, 1.3], [11.0, -0.02, z, 1.3], [x, -0.02, z, 0.9]] } : null,
    head: (x, z) => { if (!POND.in(x, z, 0.3) || abs(z - POND.bridge.z) < 0.7) return null; const { left, front } = POND.banks, a = z > POND.bridge.z ? [[x, 0.45, 3.5, 1.4], [x, 0, front, 1.7]] : [[11.0, -0.02, z, 1.3], [10.5, 0.42, z, 1.4], [9.9, 0.5, z, 1.6], [left, 0, z, 1.7]]; return { how: 'walk', line: [[x, -0.02, z, 1.2], ...a], at: z > POND.bridge.z ? [x, front] : [left, z] } }
  },
  // ---- The atelier: white boards with paint on them, shapes on the wall as high as a robot, a cup of pencils as tall as a tree
  atelier: {
    made: true, like: 'meet', words: /design|brand|creative|\bux\b|\bui\b|studio|\bart\b|content|video/i,
    look: { panel: '#e9e4d8', rug: 'shapes', rugs: ['#3f6f8f', '#c9553b'], dots: ['#e0ac3c', '#e0ac3c'], wood: '#d8c3a2', cloth: '#3f6f8f', band: '#e2ae3e', name: '#2b2622', number: '#a63a24', wall: '#f1ede4', drape: '#f3ead8', sign: ['#27313a', '#f6efe0', '#e0ac3c'] },
    spots: [
      at('stand', 4.75, -4.35, 2.8), at('stand', 6.25, -5.05, PI), at('stand', 7.7, -4.4, -2.8, { clip: 'talk' }), at('stand', 8.6, -4.7, -2.7),
      ...rows([11.4, 12.55, 13.7], x => at('table', x, 5.58, 0, sit('sit', 0.68))), ...rows([11.4, 12.55, 13.7], x => at('table', x, 7.62, PI, sit('talk', 0.68))), at('stand', 10.6, 1.4, PI / 2), at('stand', 12.4, -0.75, 0), at('stand', 12.4, -3.9, 1.9), at('books', 11.2, -5.75, PI), at('stand', -2.0, -5.9, PI)
    ],
    hard: [box(4.35, -5.6, 1.15, 1.2), box(6.25, -5.95, 1.1, 1.0), box(8.15, -5.6, 1.15, 1.2), box(6.25, -3.75, 0.62, 0.62), box(12.5, 1.35, 2.05, 2.05), box(13.55, -4.6, 1.1, 1.0), box(11.2, -6.66, 2.35, 0.7), box(12.55, 6.6, 3.55, 1.4), ...rows([11.4, 12.55, 13.7], x => box(x, 5.58, 0.36, 0.36)), ...rows([11.4, 12.55, 13.7], x => box(x, 7.62, 0.36, 0.36)), box(10.2, 5.2, 0.5, 0.5), [4.1, 9.35, 14.6, 9.8], ...[[-9.15, 9.0], [14.35, -6.45], [9.3, -6.5]].map(([x, z]) => box(x, z, 0.6, 0.6))]
  },
  // ---- The harbour: planks of a pier, white and navy, a boat as a table, a lighthouse
  harbour: {
    made: true, like: 'meet', words: /support|customer|success|help|service|operation|\bops\b|logistic|travel/i,
    look: { panel: '#2f4a60', rug: 'stripes', rugs: ['#33506a', '#33506a'], dots: ['#c2533a', '#c2533a'], wood: '#c3b299', cloth: '#c2533a', band: '#2c4860', name: '#f6f1e4', number: '#f0937a', wall: '#eef0ec', drape: '#e9ecea', sign: ['#f1ece0', '#2c4860', '#c2533a'], tiles: false },
    spots: [
      ...rows([-5.2, -4.4, -3.6], z => at('sofa', 9.2, z, -PI / 2, sit('sit', 0.45))), at('sofa', 5.7, -4.35, 1.4, sit('sit', 0.5)), at('sofa', 5.0, -5.2, 0.9, sit('talk', 0.5)),
      ...rows([11.98, 12.7], x => at('meet', x, 1.23, 0, { clip: 'talk', sit: 0.65 })), ...rows([11.98, 12.7], x => at('meet', x, 3.98, PI, { clip: 'talk', sit: 0.65 })), at('watch', 10.6, -3.5, 1.9), at('watch', 10.6, -1.2, 1.5), at('watch', 10.55, 7.4, 1.4), at('stand', 2.5, -5.9, PI), at('stand', 8.4, -5.75, PI), at('wade', 12.7, -1.5, -1.1, { y: SEA.deep }), at('wade', 12.9, 7.0, -0.7, { y: SEA.deep })
    ],
    hard: [[E, -7, 15, 0.68], [11.62, 0.68, 15, 4.62], [E, 1.78, 11.62, 3.52], [E, 4.62, 15, 9.6], box(9.35, -4.4, 1.0, 2.75), box(7.55, -4.35, 0.75, 0.75), box(5.7, -4.35, 0.66, 0.66), box(5.0, -5.2, 0.66, 0.66), [3.6, -7, 7.75, -6.1], [2.2, -7, 2.9, -6.7], box(9.45, -6.45, 0.6, 0.6), box(-9.15, 9.0, 0.6, 0.6), box(10.6, 8.75, 0.7, 0.6, 0.43), box(10.55, 6.3, 0.6, 0.6), box(10.8, -5.3, 0.28, 0.28) /* the switch of the light */, ...rows([3.7, 5.25, 6.8, 8.35, 9.9], x => box(x, 9.62, 0.3, 0.3))],
    // into the sea one hops from the pier, and out of it onto the pier
    tail: (x, z) => x > E + 0.4 && (z < 0.3 || z > 5) ? { how: 'walk', at: [10.5, z], line: [[10.5, 0, z, 1.7], [11.1, 0.42, z, 1.6], [11.7, SEA.deep, z, 1.6], [x, SEA.deep, z, 0.8]] } : null,
    head: (x, z) => x > E + 0.4 && (z < 0.3 || z > 5) ? { how: 'walk', line: [[x, SEA.deep, z, 0.9], [11.7, SEA.deep, z, 1.3], [11.1, 0.34, z, 1.5], [10.5, 0, z, 1.6]], at: [10.5, z] } : null
  },
  // ---- The garage: brick, a door that rolls up, a racer that is nearly ready
  garage: {
    made: true, like: 'court', words: /mobile|\bcore\b|\bapps?\b|android|\bios\b|hardware|engine|payment|integration/i,
    look: { panel: '#3a3c3e', rug: null, rugs: ['#555', '#555'], dots: ['#cfa662', '#cfa662'], wood: '#8d6b4a', cloth: '#3b3f43', band: '#a94c32', name: '#f8eddc', number: '#f6c65a', wall: '#b9b4aa', drape: '#4b4f52', sign: ['#2b2d2f', '#f2c14e', '#8b8f92'] },
    spots: [
      ...rows([5.2, 6.6, 8.0], x => at('table', x, -5.45, PI, sit('sit', 0.6))), at('stand', 11.05, 1.2, PI / 2), at('stand', 11.2, 3.6, 2.6, { clip: 'talk' }), at('stand', 14.35, 3.3, -2.4), at('stand', 12.4, 4.4, PI), at('watch', 9.2, -3.1, 2.75), at('watch', 10.35, -5.4, -1.9),
      at('chair', 13.55, 7.6, -2.6, sit('sit', 0.45)), at('chair', 14.05, 6.35, -1.9, sit('talk', 0.45)), at('bag', 12.1, 8.05, 2.9, sit('sit', 0.74)), at('stand', 12.3, -5.6, PI), at('stand', -2.6, -5.8, PI)
    ],
    hard: [[-6.2, -7, 0.5, -6.4], box(1.25, -6.6, 0.62, 0.62), [2.3, -7, 2.85, -6.6], [3.95, -7, 9.3, -5.95], ...rows([5.2, 6.6, 8.0], x => box(x, -5.45, 0.36, 0.36)), box(9.55, -4.35, 0.95, 0.9), box(12.62, 1.35, 2.15, 4.3), box(14.12, -2.1, 0.95, 0.95, 0.3), box(10.95, 7.2, 1.05, 1.05), box(12.1, 8.05, 1.05, 1.05), box(13.55, 7.6, 0.8, 0.8), box(14.05, 6.35, 0.8, 0.8), box(14.5, -5.5, 0.7, 1.5), [3.4, 9.4, 14.8, 9.75], ...[[-9.15, 9.0], [4.2, 9.2], [7.1, 9.25], [9.9, 9.15], [10.2, 5.8], [14.6, 9.1]].map(([x, z]) => box(x, z, 0.45, 0.45))]
  },
  // ---- The greenhouse: the desks stand in the grass, glass at the wall, green from the ceiling
  greenhouse: {
    made: true, like: 'library', words: /growth|\bweb|front|green|sustain|garden|community|health|food/i,
    look: { panel: '#5d7a5a', rug: null, rugs: ['#7f9a52', '#7f9a52'], dots: ['#cfa662', '#cfa662'], wood: '#c49a68', cloth: '#d08a4a', band: '#4f7453', name: '#f5efdc', number: '#f4c66a', wall: '#dfe6d6', drape: '#dfe8d2', sign: ['#3c5a40', '#f3ecd4', '#c79a5a'], tiles: false },
    spots: [
      ...rows([-5.2, -3.6, -2.0, -0.4, 1.2, 2.8], x => at('watch', x, -5.75, PI)), at('watch', 9.9, -4.9, 1.9), at('watch', 11.7, -4.4, PI), at('watch', 13.2, -4.75, PI, { clip: 'talk' }), at('watch', 11.6, -0.05, PI), at('watch', 13.4, -0.2, 0),
      at('sofa', 12.25, 5.98, 2.38, sit('sit', 0.62)), at('stand', 10.4, 3.3, 1.2), at('watch', 12.98, 8.55, -1.4), at('stand', 8.7, -4.6, 0.6, { clip: 'talk' })
    ],
    hard: [[-5.95, -7, 3.2, -6.3], [9.75, -7, 15, -5.35], [11.1, -5.35, 12.2, -4.85], [10.8, -0.9, 11.9, -0.5] /* what grows there: two signs */, box(12.6, -1.55, 3.75, 1.35), box(12.6, 1.2, 3.75, 1.35), box(14.25, 3.35, 0.5, 0.5), ...rows([0, 0.25, 0.5, 0.75, 1], k => box(10.55 + 3.4 * k, 4.35 + 3.25 * k, 0.75, 0.75)), box(10.45, 2.35, 0.8, 0.8), [10.6, 7.6, 12.0, 9.1], [11.95, 8.35, 12.65, 9.25] /* the wheelbarrow, its handles */, [3.4, 9.3, 10.3, 9.8], ...[[-9.15, 9.0], [9.35, -6.35], [13.7, 9.1]].map(([x, z]) => box(x, z, 0.62, 0.62))]
  },
  // ---- The machine room: old cabinets, a monolith, a boiler, and a fan that never stops
  machines: {
    made: true, like: 'court', words: /platform|infra|devops|\bsre\b|back.?end|server|system|cloud|reliab|network|\bapi\b/i,
    look: { panel: '#5d4a58', rug: 'star', rugs: ['#6a4a61', '#6a4a61'], dots: ['#d8793a', '#d8793a'], wood: '#8a6248', cloth: '#d8793a', band: '#6a3f5a', name: '#f6ead8', number: '#f0a45c', wall: '#d9cbd0', drape: '#7a566e', sign: ['#2c2430', '#f0d9a4', '#c08362'], tiles: false },
    spots: [
      ...rows([5.2, 6.6, 8.0], x => at('table', x, -5.45, PI, sit('sit', 0.6))), at('bag', 11.5, 7.5, 2.05, sit('sit', 0.42)), at('bag', 13.95, 7.6, -2.12, sit('talk', 0.42)), at('bag', 12.7, 5.5, 0.03, sit('sit', 0.42)),
      at('watch', 10.3, -3.75, 2.75), at('watch', 11.75, -3.7, -2.8, { clip: 'talk' }), at('watch', 9.6, -5.55, -2.5), at('watch', 10.55, -1.6, PI / 2), at('stand', 12.3, 0.75, PI), at('watch', 10.05, 3.6, 2.2), at('watch', 12.6, 3.9, -2.2), at('stand', -1.4, -5.8, PI), at('stand', 1.8, -5.85, PI)
    ],
    hard: [[-6.2, -7, 3.4, -6.4], [3.95, -7, 9.05, -5.95], ...rows([5.2, 6.6, 8.0], x => box(x, -5.45, 0.36, 0.36)), box(9.7, -6.8, 0.4, 0.4), [10.0, -7, 12.0, -4.35], [11.2, -2.85, 14.1, -0.25], box(14.02, 1.25, 1.5, 1.5), [10.55, 2.38, 12.8, 3.75], box(12.75, 6.85, 1.3, 1.3, 0.54), ...[[11.5, 7.5], [13.95, 7.6], [12.7, 5.5]].map(([x, z]) => box(x, z, 0.95, 0.95, 0.42, 1)), box(10.95, 4.95, 0.95, 0.6), [3.4, 9.3, 14.8, 9.9], box(-9.12, 9.0, 0.7, 0.7), box(14.35, -3.75, 0.7, 0.7), box(14.8, -6.76, 0.4, 0.5)]
  },
  // ---- The bug lab: bugs in jars, a magnifier as high as a robot, a hotel that nobody has ever left
  lab: {
    made: true, like: 'library', words: /\bqa\b|quality|test|\bbugs?\b|\blabs?\b|research|science/i,
    look: { panel: '#dfe8e0', rug: null, rugs: ['#cfe0d6', '#cfe0d6'], dots: ['#c8372b', '#c8372b'], wood: '#d3b88e', cloth: '#4d8f7c', band: '#8cc4ae', name: '#1f3a33', number: '#b8322a', wall: '#f3f1e9', drape: '#cfe4d8', sign: ['#f6f3ea', '#2f5a4c', '#c8372b'] },
    spots: [
      ...rows([5.2, 6.6, 8.0], x => at('table', x, -5.45, PI, sit('sit', 0.6))), ...rows([5.65, 6.35, 7.05], z => at('sofa', 14.15, z, -PI / 2, sit(z === 6.35 ? 'talk' : 'sit', 0.45))), at('bag', 11.35, 7.15, 1.9, sit('sit', 0.42)),
      ...rows([10.75, 11.95, 13.2], x => at('watch', x, -2.3, PI)), at('watch', 10.4, 1.9, 2.1), at('watch', 13.6, 2.2, -2.5, { clip: 'talk' }), at('stand', 10.05, 4.6, 1.6), at('stand', -3.4, -5.85, PI), at('stand', 0.6, -5.85, PI)
    ],
    hard: [[-6.2, -7, 3.4, -6.45], [3.95, -7, 9.05, -5.9], ...rows([5.2, 6.6, 8.0], x => box(x, -5.45, 0.36, 0.36)), [11.1, -7, 14.6, -6.2], ...rows([10.75, 11.95, 13.15, 14.3], x => box(x, -3.35, 0.8, 0.75)), box(12.35, 0.75, 2.0, 0.6), box(11.9, -0.6, 0.8, 0.8), box(11.15, 4.35, 1.0, 2.2), box(14.2, 6.35, 1.1, 2.4), box(12.7, 6.5, 1.15, 1.15, 0.38), box(11.35, 7.15, 0.95, 0.95, 0.42, 1), [3.4, 9.35, 14.8, 9.9], box(-9.12, 9.0, 0.62, 0.62), box(14.4, 3.2, 0.62, 0.62)]
  }
}
