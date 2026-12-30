// SPDX-License-Identifier: Apache-2.0
// What a corner of a robot belongs to: the 4th number of its direction (`normal`, whole numbers from 0 to 127). So a person's own
// colours need no other shape and no other shader: engine/robots.js and office/crowd.js paint a part with the numbers of whoever it is.
//   16 x part + how bright it is there (10: just like the colour, 5: half as bright). 0: nobody may paint this one (a cloth, a thing, metal)
// shell, trim (the details), plate (behind the face): the colours of a look. picture: from the picture of a character (looks/cast.js), or of a
// sticker (looks/logo.js); logo: only in the crowd, from the sheet with everybody's logos
export const PART = { none: 0, shell: 1, trim: 2, plate: 3, picture: 4, logo: 5 }
export const code = (part, bright = 1) => part ? part * 16 + (part >= PART.picture ? 0 : Math.max(0, Math.min(15, Math.round(bright * 10)))) : 0
// Bones for what a character holds: after its own bones and the feeler, the first for the right hand (`cards`), the second for the left one
export const HELD = { cards: 1, hand: 2 }
/** How somebody's own 3D model stands, in numbers that can be, whatever was sent (the limits of the office: server/src/looks/looks.ts). tall: undefined, if nobody said */
export const stands = m => { const num = (v, lo, hi, none) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : none, { face } = m; return { tall: num(m.tall, 0.4, 2.4), turn: Math.round(num(m.turn, 0, 7, 0)), lift: num(m.lift, -1, 1, 0), face: Array.isArray(face) && face.length === 4 && face.every(Number.isFinite) ? face.map((v, i) => num(v, i < 3 ? -3 : 0.02, i < 3 ? 3 : 1)) : null } }
/** The name in the kit of the body that it makes (looks/own.js), or '': its file, and how it stands */
export const ownId = m => { if (typeof m?.file !== 'string' || !m.file) return ''; const { tall, turn, lift, face } = stands(m); return `own ${m.file} ${[tall, turn, lift, ...(face ?? [])].map(v => +(v ?? 0).toFixed(3)).join(' ')}` }
export const linear = hex => [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }), bright = ([r, g, b]) => r * 0.2126 + g * 0.7152 + b * 0.0722
// How much a colour of a picture is the shell of the character, 0 to 1. to: the shell's own colour (linear). The shader does the same sum (engine/robots.js)
export function shellIn([r, g, b], to) { const hue = c => { const lo = Math.min(...c), l = Math.hypot(...c.map(v => v - lo)) || 1; return c.map(v => (v - lo) / l) }, hi = Math.max(r, g, b, 1e-4), a = hue([r, g, b]), t = hue(to), ramp = (x, p, q) => { const k = Math.max(0, Math.min(1, (x - p) / (q - p))); return k * k * (3 - 2 * k) }; return ramp(a[0] * t[0] + a[1] * t[1] + a[2] * t[2], 0.8, 0.95) * ramp((hi - Math.min(r, g, b)) / hi, 0.12, 0.34) }

// Which paint of the six robots is which part, and how bright that part is beside the main paint of its kind: a second green on the shell stays
// a little darker than the first one, also when the shell is pink. What is not here (metal, a white badge, a lens) keeps its colour.
// '/87': only where it is so rough (the lid of the golden one has the paint of its face, but it shines). The plate is only on the body: gloves are gloves.
const { shell, trim, plate } = PART
export const PAINTS = {
  'bot-mint': { '#3fcf9f': [shell], '#2a9e7c': [shell, 0.6], '#2c3038': [trim], '#7dffc9': [trim], '#ffd45e': [trim], '#eefaf4': [plate] },
  'bot-blue': { '#3b7cf5': [shell], '#1d3b8f': [shell, 0.35], '#262a33': [trim], '#5ee7ff': [trim], '#f2f6ff': [plate] },
  'bot-gold': { '#f0c25a': [shell], '#2c2a2a': [trim], '#6b4426': [trim], '#ff9a3c': [trim], '#fbf3dc/87': [trim], '#fbf3dc': [plate] },
  'bot-violet': { '#8d5cf6': [shell], '#4b2f86': [shell, 0.35], '#2e2838': [trim], '#ff8fd8': [trim], '#ff74d4': [trim], '#f1ebff': [plate] },
  'bot-coral': { '#ff6a5c': [shell], '#c8443a': [shell, 0.6], '#2b2f3a': [trim], '#2c3038': [trim], '#4fe3ff': [trim], '#fff4ea': [plate] },
  'bot-sky': { '#4cc3f7': [shell], '#1f6fa8': [shell, 0.35], '#283039': [trim], '#9ff3ff': [trim], '#f4f8fb': [plate] }
}
