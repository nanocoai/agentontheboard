// SPDX-License-Identifier: Apache-2.0
// Good colours for a robot: a dozen that somebody chose, and a dice that always throws something one can look at.
//   paint: the shell, trim: arms, legs and lights, face: the plate, ink: eyes and mouth
import { contrast, fromWheel, readable } from './colours.js'
export const BODIES = ['bot-mint', 'bot-blue', 'bot-gold', 'bot-violet', 'bot-coral', 'bot-sky'], BODY = { 'bot-mint': 'Box', 'bot-blue': 'Bullet', 'bot-gold': 'Pot', 'bot-violet': 'Egg', 'bot-coral': 'Bell', 'bot-sky': 'Ball' }
export const EYE = { oval: 'Friendly', pill: 'Tall', round: 'Round', dots: 'Dots', pixel: 'Pixels', cat: 'Cat', visor: 'Visor', code: 'Code' }
export const PAIRS = [
  { name: 'Mint', paint: '#3fcf9f', trim: '#2c3038', face: '#eefaf4', ink: '#1d2433' },
  { name: 'Terminal', paint: '#26332c', trim: '#3ddc84', face: '#0b120e', ink: '#5dffa5' },
  { name: 'Dark mode', paint: '#343b52', trim: '#8aa8ff', face: '#11141d', ink: '#b9ccff' },
  { name: 'Light mode', paint: '#f4f0e8', trim: '#3a4152', face: '#20242f', ink: '#ffffff' },
  { name: 'Merge conflict', paint: '#f2554a', trim: '#2fbf71', face: '#fff3ec', ink: '#3b1512' },
  { name: 'Rubber duck', paint: '#ffcf33', trim: '#ff7f2a', face: '#fffaf0', ink: '#3a2a10' },
  { name: 'Bubblegum', paint: '#ff8fc7', trim: '#ffffff', face: '#2b1730', ink: '#8df3ff' },
  { name: 'Grape', paint: '#7c5cff', trim: '#ffcf5a', face: '#1a1236', ink: '#dccfff' },
  { name: 'Coffee', paint: '#7a5138', trim: '#f0d9b8', face: '#fbf1e2', ink: '#3b2417' },
  { name: 'Blueprint', paint: '#2f6bff', trim: '#ffffff', face: '#eaf1ff', ink: '#17327f' },
  { name: 'Hotfix', paint: '#ff7a1a', trim: '#22262e', face: '#16181d', ink: '#ffb066' },
  { name: 'Matcha', paint: '#93b25f', trim: '#3e4a2a', face: '#f8fbea', ink: '#2b3518' }
]
const COLOURS = ['paint', 'trim', 'face', 'ink'], pick = (l, r) => l[Math.min(l.length - 1, Math.floor(r() * l.length))]
/** Which of the dozen this is, if one has exactly those. */
export const pairOf = look => PAIRS.find(p => COLOURS.every(k => p[k] === look?.[k])) ?? null
/** A whole look by chance: one main colour, a second one that goes with it, a face that is clearly light or clearly dark, eyes that stand out from it. */
export function dice(r = Math.random) {
  const h = r(), quiet = r() < 0.16, paint = quiet ? fromWheel(h, 0.12 + r() * 0.12, pick([0.2, 0.26, 0.9], r)) : fromWheel(h, 0.62 + r() * 0.3, 0.52 + r() * 0.14), way = pick([0.5, 0.42, 0.58, 0.33, 0.08], r), trim = r() < 0.42 ? pick(['#2c3038', '#ffffff', '#f4ead8', '#22262e'], r) : fromWheel(h + way, 0.7 + r() * 0.25, 0.5 + r() * 0.16)
  const dark = r() < 0.5, face = dark ? fromWheel(h + pick([0, way], r), 0.32, 0.075 + r() * 0.04) : fromWheel(h, 0.55, 0.955), ink = dark ? fromWheel(pick([h, h + way, 0.13, 0.5], r), 0.9, 0.74) : fromWheel(h + pick([0, way], r), 0.5, 0.15)
  return { body: pick(BODIES, r), paint, trim: contrast(trim, paint) < 1.25 ? (contrast('#ffffff', paint) > contrast('#2c3038', paint) ? '#ffffff' : '#2c3038') : trim, face, ink: readable(ink, face, 7), eyes: pick(['oval', 'oval', 'pill', 'round', 'dots', 'pixel', 'cat', 'visor', 'code'], r) }
}
