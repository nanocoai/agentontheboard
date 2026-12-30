// SPDX-License-Identifier: Apache-2.0
// A postcard: the whole house from outside, without names, signs and buttons, on a card of paper with the office's name and a stamp.
// It is drawn here and stays in the page: whoever made it says where it goes (screens/postcard.js).
import { RISE, X0, X1, Z0, Z1 } from './plan.js'
const { sin, cos, tan, abs, min, max, round, PI } = Math
// the card, the frame around the picture, and the strip under it that has the words: in points. Four to five: it stays whole wherever one puts it
export const CARD = { w: 1200, h: 1500, edge: 44, foot: 232 }
export const PHOTO = { w: CARD.w - 2 * CARD.edge, h: CARD.h - CARD.edge - CARD.foot }
const LOOK = { a: 0.4, b: 0.2, lens: 9 }, ROOF = 6.5 /* the trees up there */, INK = '#33291f', SOFT = '#75665a', PAPER = '#fffaf0', STAMP = '#c0431b'
/** From where the camera has the whole house in the middle of the picture: n floors, a window of W x H points of which the middle becomes the picture. */
export function frame(n, W, H, { w, h } = PHOTO) {
  const cw = min(W, H * w / h), ch = cw * h / w, { a, b, lens } = LOOK, top = n * RISE + ROOF, x = (X1 - X0) / 2 + 1.2, y = top / 2 + 0.8, z = (Z1 - Z0) / 2 + 1.2
  const wide = abs(cos(a)) * x + abs(sin(a)) * z, high = abs(sin(a) * sin(b)) * x + cos(b) * y + abs(cos(a) * sin(b)) * z, r = max(high / (0.94 * ch / H), wide / (0.93 * cw / H)) / tan(lens * PI / 360)
  return { cut: { x: (W - cw) / 2, y: (H - ch) / 2, w: cw, h: ch }, at: [(X0 + X1) / 2, top / 2 - 0.4, (Z0 + Z1) / 2], a, b, lens, r }
}
/** The largest size up to `size` with which these words fit into so many points. */
export const fits = (pen, words, font, size, wide) => { pen.font = font(size); const w = pen.measureText(words).width; return w <= wide ? size : max(12, Math.floor(size * wide / w)) }
// The picture for the card. The eye stands somewhere else for three pictures of the screen (what a canvas gives away is the last one that was
// really shown), and nobody sees that: the flash is over the window meanwhile
const next = () => new Promise(r => { const t = setTimeout(r, 250); requestAnimationFrame(() => { clearTimeout(t); r() }) })
async function shoot(stage, pen, x, y) {
  const { eye, picture, names } = stage, from = picture.renderer.domElement, { cut, at, a, b, r, lens } = frame(stage.house.n, innerWidth, innerHeight), signs = names?.labels?.meshes ?? [], was = signs.map(m => m.layers.mask), now = eye.now
  try {
    for (const m of signs) m.layers.mask = 0; eye.view = () => ({ to: eye.at.clone().set(...at), a, b, r, lens }); for (let i = 0; i < 3; i++) { stage.frame(1 / 60, {}); await next() }
    const k = from.width / innerWidth; pen.imageSmoothingQuality = 'high'; pen.drawImage(from, cut.x * k, cut.y * k, cut.w * k, cut.h * k, x, y, PHOTO.w, PHOTO.h)
  } finally { delete eye.view; eye.now = now; signs.forEach((m, i) => { m.layers.mask = was[i] }); stage.frame(1 / 60, {}) }
}
// a stamp of rubber: two lines in a frame, not quite straight, and the ink is not everywhere
function stamp(pen, [big, small], x, y, font) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 460; c.height = 230; const mid = c.width / 2; g.strokeStyle = g.fillStyle = STAMP; g.lineWidth = 9; g.beginPath(); g.roundRect(12, 12, 436, 206, 26); g.stroke(); g.lineWidth = 3; g.beginPath(); g.roundRect(26, 26, 408, 178, 16); g.stroke(); g.textAlign = 'center'
  fits(g, big, s => `900 ${s}px ${font}`, 84, 372); g.font = `900 ${fits(g, big, s => `900 ${s}px ${font}`, 84, 372)}px ${font}`; g.fillText(big, mid, 112); g.font = `800 ${fits(g, small, s => `800 ${s}px ${font}`, 50, 372)}px ${font}`; g.fillText(small, mid, 176)
  g.globalCompositeOperation = 'destination-out'; let q = 7; const dice = () => (q = q * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 900; i++) { g.globalAlpha = 0.25 + dice() * 0.6; g.beginPath(); g.arc(dice() * 460, dice() * 230, 0.6 + dice() ** 6 * 7, 0, 7); g.fill() }
  pen.save(); pen.translate(x, y); pen.rotate(-0.15); pen.globalCompositeOperation = 'multiply'; pen.globalAlpha = 0.9; pen.drawImage(c, -c.width / 2, -c.height / 2); pen.restore()
}
/** → { canvas, words, stamp() }: the card, and what puts the stamp on it (a moment later, one wants to see that).
 *  words: { title: the office, line: what kind of house it is, foot: the address, stamp: [big, small] } */
export async function postcard(stage, words) {
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), { w, h, edge } = CARD, font = getComputedStyle(document.querySelector('.scr') ?? document.body).fontFamily, low = edge + PHOTO.h; canvas.width = w; canvas.height = h
  pen.fillStyle = PAPER; pen.fillRect(0, 0, w, h); pen.save(); pen.beginPath(); pen.roundRect(edge, edge, PHOTO.w, PHOTO.h, 14); pen.clip(); await shoot(stage, pen, edge, edge); pen.restore()
  pen.strokeStyle = 'rgba(51,41,31,.13)'; pen.lineWidth = 2; pen.beginPath(); pen.roundRect(edge, edge, PHOTO.w, PHOTO.h, 14); pen.stroke() // (by day the sky is almost as light as the paper)
  const wide = w - 2 * edge - 8, bold = s => `800 ${s}px ${font}`, plain = s => `600 ${s}px ${font}`; pen.fillStyle = INK; pen.textBaseline = 'alphabetic'; pen.font = bold(fits(pen, words.title, bold, 78, wide)); pen.fillText(words.title, edge + 4, low + 98)
  pen.font = plain(30); const foot = pen.measureText(words.foot).width; pen.fillStyle = SOFT; pen.font = plain(fits(pen, words.line, plain, 36, wide - foot - 40)); pen.fillText(words.line, edge + 4, low + 166); pen.font = plain(30); pen.textAlign = 'right'; pen.fillText(words.foot, w - edge - 4, low + 166); pen.textAlign = 'left'
  let done = false; return { canvas, words, stamp() { if (done || !words.stamp) return false; done = true; stamp(pen, words.stamp, w - edge - round(PHOTO.w * 0.2), low - 6, font); return true } }
}
