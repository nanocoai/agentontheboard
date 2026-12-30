// SPDX-License-Identifier: Apache-2.0
// How big an office is: in a word, and as a small picture of its house with its true number of floors. The teams' floors and the
// built ones count alike.
//   kindOf(6)                          'The Big House'
//   nextKind(6)                        { floors: 8, name: 'The Headquarters' }: what it is called next, and with how many floors
//   houseOf(6)                         a small house with six floors
//   houseOf(6, { next: 0.4, max: 3 })  its upper three, and over them the next one: four tenths of its planks are there
import { draw } from './dom.js'
const KINDS = [[1, 'The Cabin'], [2, 'The House'], [4, 'The Big House'], [8, 'The Headquarters'], [13, 'The Tower']]
export const kindOf = floors => KINDS.findLast(([n]) => n <= Math.max(1, floors))[1]
export const nextKind = floors => { const k = KINDS.find(([n]) => n > floors); return k ? { floors: k[0], name: k[1] } : null }
const X = 6, W = 32, TREES = [[11, 5.4, 3.3], [16.5, 6.2, 2.5], [31, 5.7, 3]]
// max: so many floors at most, else the picture would be too high; tall: how high one floor is, in points of the drawing
export function houseOf(floors, { next = null, max = 99, tall = 8, cls = '' } = {}) {
  const n = Math.max(1, Math.min(max, floors)), up = next === null ? 0 : tall + 2.5, top = 10 + up, H = top + n * tall + 2.5, slab = Math.min(1.8, tall * 0.3), l = []
  l.push(draw('path', { class: 'land', d: `M1.500 ${H - 1.2}h41` }))
  for (let i = 0; i < n; i++) {
    const y = top + i * tall; l.push(draw('rect', { class: 'room', x: X, y, width: W, height: tall }), draw('rect', { class: 'wall', x: X, y, width: 2.4, height: tall }))
    if (tall > 4.5) l.push(draw('path', { class: 'things', d: `M${X + 6 + i * 5 % 7} ${y + tall - slab}v-${tall * 0.34}h5v${tall * 0.34}M${X + 19 + i * 3 % 5} ${y + tall - slab}v-${tall * 0.42}h4v${tall * 0.42}` }))
    l.push(draw('rect', { class: 'slab', x: X - 1.5, y: y + tall - slab, width: W + 3, height: slab, rx: slab / 2 }))
  }
  // the next one: its outline, and the planks that are there
  if (next !== null) { const y = 10, k = Math.max(0, Math.min(1, next)), rows = 3, high = (tall - 1) / rows; for (let r = 0; r < rows; r++) { const share = Math.max(0, Math.min(1, k * rows - r)); if (share > 0.02) l.push(draw('rect', { class: `plank p${r % 2}`, x: X + 1, y: y + tall - 1 - (r + 1) * high + 0.25, width: (W - 2) * share, height: high - 0.5, rx: 0.5 })) } l.push(draw('rect', { class: 'plan', x: X, y: y - 0.4, width: W, height: tall, rx: 1 })) }
  const y = 10 - (next === null ? 0 : 1.6); l.push(...TREES.map(([x, r0, r]) => draw('circle', { class: 'tree', cx: x, cy: y - r0 + 1.6, r })), draw('rect', { class: 'slab', x: X - 1.5, y: y - 1.6, width: W + 3, height: 1.8, rx: 0.9 }))
  return draw('svg', { viewBox: `0 0 44 ${H.toFixed(1)}`, class: `small-house ${cls}`, 'aria-hidden': 'true' }, l)
}
/** What a build writes while it runs, and when (0: at the press, 1: the crane comes). floor: which one of the house it makes, from the ground up. */
export const logOf = (floor, friday = new Date().getDay() === 5) => [[0, `$ build --floor ${floor}`], [0.08, `compiling floor ${floor} ...`], [0.24, 'linking stairs ...'], [0.38, 'watering 14 plants ...'], [0.52, '0 errors, 214 warnings'], [0.66, friday ? 'tests: skipped (it is Friday)' : 'tests: 211 passed, 1 is shy'], [0.8, 'build passed'], [0.92, 'calling the crane ...']]
