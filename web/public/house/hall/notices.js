// SPDX-License-Identifier: Apache-2.0
// What hangs beside the door of a hall: one sheet in a thin frame, and what the house asks of whoever comes in. Drawn, not printed.
// (The frame: `notice` in tools/house/halls/parts.js. Its measures: NOTICE in ../halls.js.)
import { NOTICE } from '../halls.js'
import { X0 } from '../measures.js'
import { word } from './kit.js'
const INK = '#2a2622', { PI, hypot, sin } = Math, FACES = {
  // somebody dives, head first
  pool: (c, W, H) => {
    sheet(c, W, H, '#f7f3e8'); c.save(); c.translate(W / 2, H * 0.355); c.scale(W, W); c.save(); c.beginPath(); c.arc(0, 0, 0.35, 0, 7); c.clip(); for (const y of [0.2, 0.27]) line(c, '#2f9fa6', 0.022, Array.from({ length: 41 }, (_, i) => [-0.4 + i * 0.02, y + sin(i * 0.02 * PI / 0.07) * 0.012]))
    c.translate(0.035, -0.055); c.rotate(-2.42); c.scale(1.1, 1.1); for (const e of [-1, 1]) { line(c, INK, 0.036, [[e * 0.115, 0.0], [e * 0.1, -0.13], [e * 0.018, -0.235]]); line(c, INK, 0.036, [[e * 0.05, 0.08], [e * 0.06, 0.175]]) } box(c, '#12696b', 0, 0, 0.24, 0.21, 0.06); box(c, '#f7f3e8', 0, -0.015, 0.165, 0.105, 0.04); for (const e of [-1, 1]) box(c, INK, e * 0.036, -0.015, 0.024, 0.042, 0.012); c.restore()
    c.strokeStyle = '#c42f1e'; c.lineWidth = 0.058; c.beginPath(); c.arc(0, 0, 0.335, 0, 7); c.stroke(); line(c, '#c42f1e', 0.058, [[-0.225, -0.225], [0.225, 0.225]]); c.restore()
    word(c, 'NO DIVING', W, 0, { y: H * 0.745, px: H * 0.112, colour: '#b3261a', weight: 800, space: 0.02 }); word(c, 'into main', W, 0, { y: H * 0.875, px: H * 0.094, colour: INK, weight: 700 })
  },
  // a coin out of 13 x 13 points
  arcade: (c, W, H) => {
    sheet(c, W, H, '#17103a'); const n = 13, p = W * 0.6 / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const d = hypot(i - 6, j - 6); if (d > 6.4) continue; c.fillStyle = d > 5.1 ? '#c27a12' : i > 4 && i < 8 && j > 2 && j < 10 ? (i === 4 + 1 ? '#c27a12' : '#ffdf6b') : i + j < 9 ? '#fff1b0' : '#ffc23d'; c.fillRect(W * 0.2 + i * p, H * 0.1 + j * p, p + 0.6, p + 0.6) }
    word(c, 'INSERT COIN', W, 0, { y: H * 0.7, px: H * 0.09, colour: '#ffd42e', weight: 800, space: 0.03 }); word(c, 'to retry', W, 0, { y: H * 0.83, px: H * 0.094, colour: '#8fe6ff', weight: 700 })
  },
  // a bell that sleeps, and what it has missed
  cinema: (c, W, H) => {
    sheet(c, W, H, '#f3ead8'); c.strokeStyle = '#b98a35'; c.lineWidth = W * 0.012; c.strokeRect(W * 0.05, W * 0.05, W * 0.9, H - W * 0.1); c.save(); c.translate(W * 0.49, H * 0.35); c.scale(W, W)
    box(c, '#a3202b', 0, 0.185, 0.1, 0.1, 0.05); box(c, '#e2ab52', 0, -0.215, 0.07, 0.09, 0.03); c.fillStyle = '#e2ab52'; c.beginPath(); c.moveTo(-0.25, 0.165); c.bezierCurveTo(-0.15, 0.08, -0.19, -0.2, 0, -0.2); c.bezierCurveTo(0.19, -0.2, 0.15, 0.08, 0.25, 0.165); c.closePath(); c.fill(); line(c, '#e2ab52', 0.03, [[-0.24, 0.155], [0.24, 0.155]])
    c.strokeStyle = INK; c.lineWidth = 0.014; for (const e of [-1, 1]) { c.beginPath(); c.arc(e * 0.062, -0.005, 0.03, 0.15 * PI, 0.85 * PI); c.stroke() } c.beginPath(); c.arc(0, 0.045, 0.018, 0.1 * PI, 0.9 * PI); c.stroke(); box(c, '#c0281c', 0.19, -0.17, 0.235, 0.14, 0.07); c.restore(); word(c, '99+', W, 0, { x: W * 0.68, y: H * 0.35 - W * 0.17, px: W * 0.098, colour: '#fff', weight: 800 })
    word(c, 'Please silence', W, 0, { y: H * 0.7, px: H * 0.077, colour: INK, weight: 700 }); word(c, 'your notifications.', W, 0, { y: H * 0.81, px: H * 0.068, colour: INK, weight: 700 })
  },
  // the hand that everybody knows, under a tap
  canteen: (c, W, H) => {
    sheet(c, W, H, '#f7f4ea'); c.save(); c.translate(W * 0.48, H * 0.36); c.scale(W, W); line(c, '#7d9791', 0.062, [[0.36, -0.29], [-0.03, -0.29], [-0.085, -0.255], [-0.085, -0.235]]); box(c, '#b5332a', 0.13, -0.355, 0.15, 0.045, 0.02)
    for (const [x, y, r] of [[-0.085, -0.175, 0.02], [-0.18, -0.09, 0.016], [0.02, -0.11, 0.016]]) { c.fillStyle = '#2b8fa3'; c.beginPath(); c.moveTo(x, y - r * 2.1); c.quadraticCurveTo(x + r * 1.5, y, x, y + r); c.quadraticCurveTo(x - r * 1.5, y, x, y - r * 2.1); c.fill() }
    c.translate(0, 0.045); const hand = [[-0.085, -0.02, 0.084, 0.29], [0, 0.04, 0.084, 0.19], [0.085, 0.05, 0.084, 0.17], [0.17, 0.065, 0.084, 0.15], [0.0425, 0.16, 0.339, 0.2]], all = (colour, more) => { for (const [x, y, w, h] of hand) box(c, colour, x, y, w + more, h + more, 0.042 + more / 2); line(c, colour, 0.084 + more, [[-0.2, 0.08], [-0.1, 0.19]]) }; all(INK, 0.04); all('#fff', 0)
    for (const x of [-0.0425, 0.0425, 0.1275]) line(c, INK, 0.014, [[x, 0.0], [x, 0.085]]); for (const [x, y, r] of [[-0.23, 0.0, 0.034], [0.25, -0.02, 0.028], [0.285, 0.21, 0.04], [-0.255, 0.235, 0.028]]) { c.fillStyle = '#cfe8ea'; c.strokeStyle = '#2b8fa3'; c.lineWidth = 0.008; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke() } c.restore()
    word(c, 'WASH YOUR HANDS', W, 0, { y: H * 0.745, px: H * 0.06, colour: '#1f5a4b', weight: 800, space: 0.02 }); word(c, 'before you paste.', W, 0, { y: H * 0.855, px: H * 0.074, colour: INK, weight: 700 })
  }
}
const sheet = (c, W, H, colour) => { c.fillStyle = colour; c.fillRect(0, 0, W, H) }, box = (c, colour, x, y, w, h, r) => { c.fillStyle = colour; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, r); c.fill() }
const line = (c, colour, wide, l) => { c.strokeStyle = colour; c.lineWidth = wide; c.lineCap = c.lineJoin = 'round'; c.beginPath(); l.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke() }
/** For signs(...) in kit.js. */
export const notice = (hall, lit = 1.2) => ({ at: [X0 + NOTICE.d + 0.0015, NOTICE.y, NOTICE.z], turn: PI / 2, w: NOTICE.w, h: NOTICE.h, dense: 360, lit, draw: FACES[hall] })
