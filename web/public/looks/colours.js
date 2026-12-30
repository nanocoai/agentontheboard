// SPDX-License-Identifier: Apache-2.0
// The colours of a look, and how they stay readable: whatever somebody (or their agent) picks, the eyes can always be seen on the face.
import { bright, linear } from './parts.js'
const HEX = /^#[0-9a-f]{6}$/i
export const isColour = c => HEX.test(c ?? '')
/** How far apart two colours are, 1 to 21, as the rules for readable pages say it. */
export const contrast = (a, b) => { const [x, y] = [a, b].map(c => bright(linear(c)) + 0.05).sort((p, q) => q - p); return x / y }
const toHex = rgb => '#' + rgb.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join(''), parts = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
export const mixed = (a, b, k) => { const p = parts(a), q = parts(b); return toHex(p.map((v, i) => v + (q[i] - v) * k)) }
/** The same ink, moved towards white or black until it stands out from the plate. */
export function readable(ink, plate, least = 4.5) {
  if (contrast(ink, plate) >= least) return ink; const soft = '#0b0d12', to = contrast('#ffffff', plate) > contrast('#000000', plate) ? '#ffffff' : contrast(soft, plate) >= least ? soft : '#000000' /* (a plate in the middle between light and dark needs all of it) */
  for (let k = 0.1; k < 1; k += 0.1) { const c = mixed(ink, to, k); if (contrast(c, plate) >= least) return c } return to
}
/** A colour as a wheel sees it: [hue 0 to 1, how full 0 to 1, how light 0 to 1], and back. */
export const wheel = hex => { const [r, g, b] = parts(hex), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2; return [d ? ((hi === r ? (g - b) / d + 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6) / 6 : 0, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l] }
export const fromWheel = (h, s, l) => { const a = s * Math.min(l, 1 - l), f = n => { const k = (n + (h - Math.floor(h)) * 12) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }; return toHex([f(0), f(8), f(4)]) }
