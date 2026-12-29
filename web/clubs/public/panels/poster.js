// SPDX-License-Identifier: Apache-2.0
// Two against each other, as the title card of a broadcast: two colours, the three lines between them, and whoever plays looks over
// the upper edge.
//   poster({ left: { art: [bust…], name, sub }, right: {…}, mid, cls })
import { draw, h } from '../screens/dom.js'
const side = (o, cls) => h('div.po-side', { key: cls, class: cls }, h('span.po-art', { class: `n${o.art.length}` }, o.art), h('b', { class: String(o.name?.textContent ?? o.name).length > 10 ? 'long' : '' }, o.name), o.sub && h('small', o.sub))
export const poster = ({ left, right, mid = null, cls = '' }) => h('div.poster', { key: 'poster', class: cls },
  draw('svg', { viewBox: '0 0 400 180', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, draw('path', { d: 'M0 0H219L181 180H0Z', class: 'pl' }), draw('path', { d: 'M219 0H400V180H181Z', class: 'pr' }), ...[['a', -7], ['b', 0], ['c', 7]].map(([c, x]) => draw('path', { d: `M${219 + x} -2 ${181 + x} 182`, class: c }))),
  side(left, 'l'), side(right, 'r'), mid && h('div.po-mid', { key: 'mid' }, mid))
