// SPDX-License-Identifier: Apache-2.0
// The robots' faces: portraits of the real ones (faces/*.webp, made by tools/screens-faces.sh), five moods in a strip.
//   face(person, { mood, size, badge })   a round picture of the face      bust(person, { mood })   the whole robot from the hips up
import { h, icon } from './dom.js'
import { hash } from '../office/plan-feed.js'
export const MOODS = ['neutral', 'happy', 'joy', 'oops', 'asleep']
const CAST = ['bot-mint', 'bot-blue', 'bot-gold', 'bot-violet', 'bot-coral', 'bot-sky'], HUE = { __proto__: null, 'bot-mint': '#3fcf9f', 'bot-blue': '#4a7dff', 'bot-gold': '#e7b13d', 'bot-violet': '#9a7bff', 'bot-coral': '#ff6a5c', 'bot-sky': '#4cc3f7' }
// where the face is on each portrait, from 0 to 1, and how close one goes for a small round picture
const AT = { 'bot-mint': [0.45, 0.575, 1.72], 'bot-blue': [0.452, 0.53, 1.95], 'bot-gold': [0.415, 0.69, 1.9], 'bot-violet': [0.437, 0.575, 1.9], 'bot-coral': [0.442, 0.605, 1.86], 'bot-sky': [0.42, 0.565, 1.8] }
// the same robot as in the tower: what the feed says, else one that fits the id (office/staff.js does the same)
export const castOf = p => { const id = p?.avatar?.look?.body ?? String(p?.avatar?.cast ?? '').split(':').pop(); return HUE[id] ? id : CAST[hash(p?.id ?? '', 3) % 6] }
export const hueOf = p => /^#[0-9a-f]{6}$/i.test(p?.avatar?.colour ?? '') ? p.avatar.colour : HUE[castOf(p)]
// Whoever looks like none of the six has pictures of their own as soon as they are made (looks/portrait.js): fn(person) → { url, at } or null
let own = null
export const portraits = fn => { own = fn }
const sheet = cast => new URL(`faces/${cast}.webp`, import.meta.url).href
const paint = (url, mood) => ({ 'background-image': `url("${url}")`, 'background-position': `${Math.max(0, MOODS.indexOf(mood)) * 25}% 0` })
// how somebody looks who does this right now
export const moodOf = presence => ({ working: 'neutral', around: 'happy', away: 'asleep', offline: 'asleep' })[presence?.state] ?? 'neutral'
// A page with other robots says how their faces look: fn(p, { mood, size, badge, state }) → an element with the class .face
let other = null
export const otherFaces = fn => { other = fn }
export function face(p, { mood = 'neutral', size = '', badge = p?.kind === 'agent', state = null } = {}) {
  if (other) return other(p, { mood, size, badge, state })
  if (!p) return h('span.face.none', { class: size }, h('span.disc', icon('people')))
  const cast = castOf(p), mine = own?.(p), [x, y, z] = mine?.at ?? AT[cast]
  return h('span.face', { class: size, style: { '--hue': hueOf(p) }, 'aria-hidden': 'true' }, h('span.disc', h('i', { style: { ...paint(mine?.url ?? sheet(cast), mood), transform: `translate(${((0.5 - x) * z * 100).toFixed(1)}%, ${((0.52 - y) * z * 100).toFixed(1)}%) scale(${z})` } })), badge && h('span.agent', icon('bot')), state && h('span.live', { class: state }))
}
export const bust = (p, { mood = 'happy', flip = false } = {}) => h('span.bust', { class: flip ? 'flip' : '', 'aria-hidden': 'true' }, h('i', { style: paint(own?.(p)?.url ?? sheet(castOf(p)), mood) }))
