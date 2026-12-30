// SPDX-License-Identifier: Apache-2.0
// The colour of somebody's container: that of their robot, as they painted it themselves or as it came. Steel has it deeper and calmer than plastic.
import { isColour } from '../looks/colours.js'
import { hueOf } from '../screens/face.js'
// hex → hex
export const steel = hex => {
  const n = parseInt(hex.slice(1), 16), [r, g, b] = [n >> 16, n >> 8 & 255, n & 255].map(v => v / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0
  const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4, S = 0.46 * s, L = 0.17 + l * 0.42, a = S * Math.min(L, 1 - L), f = k => { const q = (k + h * 2) % 12; return Math.round((L - a * Math.max(-1, Math.min(q - 3, 9 - q, 1))) * 255).toString(16).padStart(2, '0') }
  return `#${f(0)}${f(8)}${f(4)}`
}
/** p: a person of the feed. */
export const dyeOf = p => { const own = p?.avatar?.look?.paint; return steel(isColour(own) ? own : p ? hueOf(p) : '#3fcf9f') }
