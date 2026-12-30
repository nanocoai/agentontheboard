// SPDX-License-Identifier: Apache-2.0
// Small drawings of the robots for the designer: they take on every colour at once, and need no file.
//   robot(body, look)   the whole one      eyes(kind, look)   only its face      swatch(pair)   a pair of colours
import { draw as el } from './dom.js'
const PLAIN = { 'bot-mint': ['#3fcf9f', '#2c3038', '#eefaf4'], 'bot-blue': ['#3b7cf5', '#262a33', '#f2f6ff'], 'bot-gold': ['#e2b04a', '#2c2a2a', '#fbf3dc'], 'bot-violet': ['#8d5cf6', '#2e2838', '#f1ebff'], 'bot-coral': ['#ff6a5c', '#2c3038', '#fff4ea'], 'bot-sky': ['#4cc3f7', '#283039', '#f4f8fb'] }
export const coloursOf = (body, l) => { const [paint, trim, face] = PLAIN[body] ?? PLAIN['bot-mint']; return { paint: l?.paint ?? paint, trim: l?.trim ?? trim, face: l?.face ?? face, ink: l?.ink ?? '#1d2433' } }
// the shell, and where the plate is on it: [middle x, middle y, how wide]
const SHAPE = {
  'bot-mint': { d: 'M20 13h24a9 9 0 0 1 9 9v23a9 9 0 0 1-9 9H20a9 9 0 0 1-9-9V22a9 9 0 0 1 9-9Z', at: [32, 31, 27] }, 'bot-blue': { d: 'M32 5c9 0 15 7 15 17v18c0 9-6 15-15 15s-15-6-15-15V22C17 12 23 5 32 5Z', at: [32, 26, 21] },
  'bot-gold': { d: 'M20 21h24c8 0 12 5 12 13v7c0 8-5 13-13 13H21c-8 0-13-5-13-13v-7c0-8 4-13 12-13Z', at: [32, 36, 24] }, 'bot-violet': { d: 'M32 6c10 0 20 21 20 33 0 10-8 16-20 16s-20-6-20-16C12 27 22 6 32 6Z', at: [32, 32, 23] },
  'bot-coral': { d: 'M32 8c11 0 14 9 17 25l3 15c1 5-2 7-7 7H19c-5 0-8-2-7-7l3-15c3-16 6-25 17-25Z', at: [32, 33, 24] }, 'bot-sky': { d: 'M32 9a23 23 0 1 1 0 46 23 23 0 0 1 0-46Z', at: [32, 30, 25] }
}
const MORE = {
  'bot-mint': t => [el('path', { d: 'M32 13V7', stroke: '#9aa2ad', 'stroke-width': 2 }), el('circle', { cx: 32, cy: 5, r: 3, fill: t })], 'bot-blue': t => [el('path', { d: 'M23 13.500c5-3 13-3 18 0', stroke: t, 'stroke-width': 2.4, fill: 'none', 'stroke-linecap': 'round' }), el('circle', { cx: 32, cy: 46, r: 3, fill: 'none', stroke: t, 'stroke-width': 2 })],
  'bot-gold': t => [el('path', { d: 'M15 22c2-6 9-9 17-9s15 3 17 9c-8 2.500-26 2.500-34 0Z', fill: t }), el('circle', { cx: 32, cy: 11, r: 3, fill: t })], 'bot-violet': t => [el('path', { d: 'M27 9 22 2M37 9l5-7', stroke: '#9aa2ad', 'stroke-width': 1.8 }), el('circle', { cx: 21.5, cy: 2.6, r: 2.4, fill: t }), el('circle', { cx: 42.5, cy: 2.6, r: 2.4, fill: t })],
  'bot-coral': t => [el('path', { d: 'M13 32C13 12 22 5 32 5s19 7 19 27', fill: 'none', stroke: t, 'stroke-width': 3 }), el('rect', { x: 9, y: 28, width: 7, height: 12, rx: 3, fill: t }), el('rect', { x: 48, y: 28, width: 7, height: 12, rx: 3, fill: t })], 'bot-sky': t => [el('path', { d: 'M34 9c0-4 3-6 7-6', fill: 'none', stroke: '#9aa2ad', 'stroke-width': 1.8 }), el('circle', { cx: 42, cy: 3.4, r: 2.6, fill: t }), el('path', { d: 'M10 40c8 6 36 6 44 0', fill: 'none', stroke: '#d8dce2', 'stroke-width': 2.4 })]
}
// a face, 40 wide and 30 high, its middle at 0, 0
function faceOf(kind, { face, ink }) {
  const two = (x, f) => [f(-x), f(x)], ball = (x, y, r, fill) => el('circle', { cx: x, cy: y, r, fill }), light = '#ffffff', line = { fill: 'none', stroke: ink, 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, smile = el('path', { d: 'M-4 7.500c2 2.600 6 2.600 8 0', ...line, 'stroke-width': 2 })
  const kinds = {
    oval: () => two(9, x => [el('ellipse', { cx: x, cy: -2, rx: 4, ry: 6.2, fill: ink }), ball(x - 1.3, -4.4, 1.5, light), ball(x + 1.4, 0.8, 0.8, light)]), pill: () => two(8.5, x => [el('rect', { x: x - 3.4, y: -8.6, width: 6.8, height: 13, rx: 2.6, fill: ink }), ball(x - 1, -5.4, 1.4, light), ball(x + 1.2, 1.4, 0.8, light)]),
    round: () => two(9.5, x => [ball(x, -2, 5.8, ink), ball(x, -2, 4.6, light), ball(x + 0.4, -1.6, 2.7, ink), ball(x - 0.6, -2.8, 0.9, light)]), dots: () => two(8, x => ball(x, -1.5, 2.5, ink)),
    pixel: () => [...two(8.5, x => el('path', { d: `M${x - 3} -8h2.700v3.100h-2.700zM${x + 0.3} -8h2.700v3.100h-2.700zM${x - 3} -4.400h2.700v3.100h-2.700zM${x + 0.3} -4.400h2.700v3.100h-2.700zM${x - 3} -.800h2.700v3.100h-2.700zM${x + 0.3} -.800h2.700v3.100h-2.700z`, fill: ink })), el('path', { d: 'M-5 6h2.600v2.600H-5zM-2 9h2.600v2.600H-2zM1 9h2.600v2.600H1zM4 6h2.600v2.600H4z', fill: ink, transform: 'translate(-.8 -.6)' })],
    cat: () => two(9.5, x => [el('path', { d: `M${x < 0 ? x - 6 : x + 6} -6c${x < 0 ? 1 : -1} 7 ${x < 0 ? 4 : -4} 9 ${x < 0 ? 7 : -7} 8 ${x < 0 ? 3 : -3} -1 ${x < 0 ? 5 : -5} -4 ${x < 0 ? 4 : -4} -7 ${x < 0 ? -3 : 3} -3 ${x < 0 ? -7 : 7} -3 ${x < 0 ? -11 : 11} -1Z`, fill: ink }), el('ellipse', { cx: x, cy: -2.4, rx: 1.1, ry: 3.6, fill: face })]),
    visor: () => [el('rect', { x: -15, y: -6.500, width: 30, height: 8.4, rx: 4.2, fill: ink, opacity: 0.34 }), el('rect', { x: -7, y: -5, width: 12, height: 5.4, rx: 2.7, fill: ink })], code: () => [el('path', { d: 'M-7 -8c-3 0-3 1-3 3s0 3-2.600 3C-10 -2-10-1-10 1s0 3 3 3M7 -8c3 0 3 1 3 3s0 3 2.600 3C10 -2 10-1 10 1s0 3-3 3', ...line })]
  }, l = (kinds[kind] ?? kinds.oval)(); return kind === 'pixel' ? l : [...l.flat(2), kind === 'cat' ? el('path', { d: 'M-5 6.500c1 2 4 2 5 0 1 2 4 2 5 0', ...line, 'stroke-width': 1.9 }) : smile]
}
const svg = (box, name, ...inside) => el('svg', { viewBox: box, class: name, 'aria-hidden': 'true' }, inside)
const plate = (c, kind, [x, y, wide]) => el('g', { transform: `translate(${x} ${y}) scale(${wide / 40})` }, el('rect', { x: -20, y: -16, width: 40, height: 32, rx: 9, fill: c.face }), faceOf(kind, c))
export function robot(body, look, kind) {
  const c = coloursOf(body, look), { d, at } = SHAPE[body] ?? SHAPE['bot-mint'], limb = { stroke: c.trim, 'stroke-width': 4.6, 'stroke-linecap': 'round', fill: 'none' }, under = { ...limb, stroke: 'rgba(60,45,30,.28)', 'stroke-width': 6 }
  return svg('0 0 64 68', 'rob', el('path', { d: 'M13 36 6 45M51 36l7 9M25 52v11M39 52v11M21 65h7M36 65h7', ...under }), el('path', { d: 'M13 36 6 45M51 36l7 9', ...limb, 'stroke-width': 3.8 }), el('path', { d: 'M25 52v11M39 52v11', ...limb }), el('path', { d: 'M21 65h7M36 65h7', ...limb }), el('circle', { cx: 5.500, cy: 46, r: 3, fill: '#f6f3ec' }), el('circle', { cx: 58.5, cy: 46, r: 3, fill: '#f6f3ec' }), el('path', { d, fill: c.paint }), el('path', { d, fill: 'none', stroke: 'rgba(0,0,0,.16)', 'stroke-width': 1 }), MORE[body]?.(c.trim), plate(c, kind ?? look?.eyes ?? 'oval', at))
}
export const eyes = (kind, body, look) => svg('-20 -16 40 32', 'eyes', faceOf(kind, coloursOf(body, look)))
export const swatch = p => svg('0 0 48 48', 'swatch', el('circle', { cx: 24, cy: 24, r: 23, fill: p.paint }), el('path', { d: 'M4.500 36A23 23 0 0 0 43.500 36Z', fill: p.trim }), plate(p, 'dots', [24, 22, 28]))
/** Where a logo is: the chest, the back or the head of a body, as a dot on its outline. */
export function where(at, body, look) {
  const c = coloursOf(body, look), back = at === 'back', { d, at: [x, y, w] } = SHAPE[body] ?? SHAPE['bot-mint'], half = w * 0.37, dot = { chest: [x, y + half + 7, 5.6], back: [x, y + 1, 9.5], head: [x, y - half - 6, 5.2] }[at]
  return svg('0 0 64 68', 'rob', el('path', { d: 'M13 36 6 45M51 36l7 9M25 52v11M39 52v11M21 65h7M36 65h7', stroke: c.trim, 'stroke-width': 4.6, 'stroke-linecap': 'round', fill: 'none' }), el('path', { d, fill: c.paint, stroke: 'rgba(0,0,0,.16)', 'stroke-width': 1 }), !back && el('rect', { x: x - w / 2, y: y - half, width: w, height: half * 2, rx: w * 0.24, fill: c.face }), el('circle', { cx: dot[0], cy: dot[1], r: dot[2], fill: '#fff', stroke: 'rgba(60,45,30,.35)', 'stroke-width': 1 }), el('circle', { cx: dot[0], cy: dot[1], r: dot[2] * 0.62, class: 'dot' }))
}
