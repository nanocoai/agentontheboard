// SPDX-License-Identifier: Apache-2.0
// Where the flights go (the list is the world's: office/places.js), and how one says it inside a sentence.
import { placeOf as where } from '../office/places.js'
const HUE = { orbit: '#6fc3ff', moon: '#dcd8cf', mars: '#f07f4f', saturn: '#f2cd8c', comet: '#8fe9ff', nebula: '#ff83c4', hole: '#b48cff', galaxy: '#8fa6ff' }
// → { number, id, kind, name: "The Moon", say: "the Moon", line, colour }
export function placeOf(number) { const p = where(number); return { ...p, say: p.name.replace(/^The /, 'the '), colour: HUE[p.kind] ?? '#9fc4ff' } }
