// SPDX-License-Identifier: Apache-2.0
// What is written in the house: the name on the band of a floor, the sign on its wall, and the board of the week with the real numbers of
// the people who sit there. A stack of pictures, as many as floors can be in sight: a floor that comes into sight gets one of them, and
// gives it back to the one that has not been seen for the longest time.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { crowd, joined } from '../link/who.js'
import { lookOf } from './plan.js'
const W = 1024, H = 512, K = phone ? 0.5 : 1, { max, min, round } = Math, SANS = '"Avenir Next", Avenir, "Segoe UI", "Helvetica Neue", Roboto, system-ui, sans-serif'
// where each of them lies on a picture: [left, top, wide, high] as parts of it. sign, band, week: the order that paint.js asks for
const AT = { sign: [0, 68, 516, 130], band: [0, 0, 1024, 62], week: [522, 68, 502, 314] }
// the band of a floor: its paper and its two inks. In the evening the letters give light: paint.js finds them by these colours
export const INK = { paper: '#efe7da', number: '#b04a2c', name: '#33291f' }
const SIGN = ['#5c3b28', '#f0e3c8', '#d9bd8a'] // the sign on the wall: dark oak, cream letters, a line of brass round them
// Hebrew and Arabic run the other way (the … of a cut name too), and letters that hold each other by the hand get no gaps between them
const OTHER = /^[^A-Za-z\u00c0-\u058f]*[\u0590-\u08ff\ufb1d-\ufefc]/, HOLD = /[\u0600-\u08ff\u0900-\u0dff\u1800-\u18af]/
export const SLOTS = Object.values(AT).map(([x, y, w, h]) => [(x + 0.5) / W, (y + 0.5) / H, (w - 1) / W, (h - 1) / H])
export class Words {
  constructor(many) { const LAYERS = max(2, many), n = W * K * H * K * 4; this.data = new Uint8Array(n * LAYERS); const t = this.picture = new T.DataArrayTexture(this.data, W * K, H * K, LAYERS); Object.assign(t, { format: T.RGBAFormat, type: T.UnsignedByteType, colorSpace: T.SRGBColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: phone ? 4 : 12, needsUpdate: true }); this.holds = Array(LAYERS).fill(null); this.used = Array(LAYERS).fill(-1); this.signs = Array(LAYERS).fill(''); this.turn = 0; const c = document.createElement('canvas'); c.width = W * K; c.height = H * K; this.pen = c.getContext('2d', { willReadFrequently: true }) }
  /** Which picture belongs to this floor (it is painted when it is new, or when what it says has changed). say(): { number, name, week: { a, an, b, bn, line, bars, days } } */
  of(f, say) {
    let i = this.holds.indexOf(f); if (i < 0) { i = this.used.indexOf(min(...this.used)); this.holds[i] = f; this.signs[i] = '' } this.used[i] = ++this.turn
    const what = say(), sign = JSON.stringify(what); if (sign !== this.signs[i]) { this.signs[i] = sign; this.paint(i, what) } return i
  }
  paint(i, { number, name, sign: [oak, cream, gold] = SIGN, week: { a, an, b, bn, line, bars, days } }) {
    const c = this.pen; c.setTransform(K, 0, 0, K, 0, 0); c.clearRect(0, 0, W, H); let s = 7 + i; const rnd = () => { s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6d2b79f5 | 0; const t = Math.imul(s ^ s >>> 14, 61 | s); return ((t ^ t >>> 14) >>> 0) / 4294967296 }
    let space = 0; const font = (px, weight) => { c.font = `${weight} ${px}px ${SANS}` }, gap = (px, t = '') => { space = HOLD.test(t) ? 0 : px; if ('letterSpacing' in c) c.letterSpacing = space + 'px' }, wide = (t, px, weight) => { font(px, weight); return c.measureText(t).width }
    // too long for its place: smaller letters first (and what is between them), then the end goes
    const text = (t, x, y, colour, px, weight = 500, most = 0) => { c.direction = OTHER.test(t) ? 'rtl' : 'ltr'; const k = most ? min(1, most / max(1, wide(t, px, weight))) : 1; font(px * max(k, 0.62), weight); if (space && 'letterSpacing' in c) c.letterSpacing = space * max(k, 0.62) + 'px'; if (k < 0.62) { let l = [...t]; while (l.length > 2 && c.measureText(l.join('') + '…').width > most) l = l.slice(0, -1); t = l.join('').trimEnd() + '…' } c.fillStyle = colour; c.fillText(t, x, y); const long = c.measureText(t).width; if (space && 'letterSpacing' in c) c.letterSpacing = space + 'px'; return long }
    const inside = ([x, y, w, h], wide, draw) => { c.save(); c.beginPath(); c.rect(x - 2, y - 2, w + 4, h + 4); c.clip(); c.translate(x, y); c.scale(w / wide, w / wide); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; draw(wide, h / w * wide); c.restore() }, NAME = name.toLocaleUpperCase()
    inside(AT.band, 2200 * 13.6 / 8.2, (w, h) => { c.fillStyle = INK.paper; c.fillRect(-9, -9, w + 18, h + 18); gap(10, NAME); const x = 60 + text(String(number), 60, 174, INK.number, 190, 800) + 46; text(NAME, x, 174, INK.name, 190, 700, w - x - 40) })
    // the sign: letters on boards
    inside(AT.sign, 2060, (w, h) => { c.fillStyle = oak; c.fillRect(-9, -9, w + 18, h + 18); for (let k = 0; k < 6; k++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '20,8,2' : '255,220,180'},${0.03 + rnd() * 0.06})`; c.fillRect(0, k * h / 6, w, h / 6); c.fillStyle = 'rgba(12,5,2,.55)'; c.fillRect(0, k * h / 6 - 1.5, w, 3) } c.strokeStyle = gold; c.lineWidth = 5; c.strokeRect(46, 46, w - 92, h - 92); c.lineWidth = 3; c.strokeRect(62, 62, w - 124, h - 124); c.textAlign = 'center'; gap(26, NAME); const M = w / 2 + (HOLD.test(NAME) ? 0 : 13), room = w - 260, all = wide(NAME, 218, 600)
      // a long name stands in two lines, broken where both are about as long
      let [a, b, long] = [NAME, '', all]; if (all > room * 1.35) for (let i = 1; i < NAME.length - 1; i++) if (NAME[i] === ' ') { const p = NAME.slice(0, i), q = NAME.slice(i + 1), l = max(wide(p, 218, 600), wide(q, 218, 600)); if (l < long) [a, b, long] = [p, q, l] }
      if (!b) text(NAME, M, h / 2 + 78, cream, 218, 600, room); else { const px = 218 * min(0.66, max(0.5, room / long)); gap(26 * px / 218, NAME); text(a, M, h / 2 - 0.2 * px, cream, px, 600, room); text(b, M, h / 2 + 0.95 * px, cream, px, 600, room) } })
    // the board of the week: paper, two colours, nothing that shouts
    inside(AT.week, 1440, (w, h) => {
      c.fillStyle = '#f3ecdd'; c.fillRect(-9, -9, w + 18, h + 18); gap(6); text('THIS WEEK', 84, 138, '#4a4238', 56, 600); gap(0)
      // two numbers of the same size, as large as they may be beside each other, each with its word under it
      const A = String(a), B = String(b), END = 868, under = max(wide(bn, 48, 500), wide(B, 100, 600)), k = min(1, (END - 84 - 84 - under) / wide(A, 210, 600)), size = 210 * max(k, 0.42), two = min(END - max(under, wide(B, size, 600)), 84 + max(wide(A, size, 600), wide(an, 48, 500)) + 110)
      text(A, 78, 380, '#b5583a', size, 600, two - 78 - 50); text(an, 86, 450, '#7b7163', 48); text(B, two - 6, 380, '#5f7352', size, 600, END - two); text(bn, two, 450, '#7b7163', 48, 500, END - two)
      c.fillStyle = 'rgba(74,66,56,.16)'; c.fillRect(84, 540, END - 84, 3); text(line, 84, 630, '#4a4238', 52, 500, END - 84); text(name, 84, 712, '#7b7163', 46, 500, END - 84)
      const top = max(1e-6, ...bars); bars.forEach((v, k) => { const x = 940 + k * 62, y = max(0.02, v / top) * 410; c.fillStyle = k === bars.length - 1 ? '#b5583a' : '#93a181'; c.beginPath(); c.roundRect(x, 640 - y, 38, y, 9); c.fill(); c.textAlign = 'center'; text(days[k] ?? '', x + 19, 712, '#7b7163', 34) })
    })
    this.data.set(c.getImageData(0, 0, W * K, H * K).data, i * W * K * H * K * 4); this.picture.addLayerUpdate?.(i); this.picture.needsUpdate = true
  }
}
const day = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en', { weekday: 'narrow', timeZone: 'UTC' })
/** What the boards of a floor say: only what the feed knows. */
export function told(feed, floor) {
  const ids = floor.seats.filter(Boolean), points = ids.reduce((s, id) => s + (feed.scores?.[id]?.week ?? 0), 0), here = joined(feed), busy = ids.filter(id => feed.presence?.[id]?.state === 'working').length, [folk, are] = here ? [] : crowd(feed.people.filter(p => ids.includes(p.id))), week = (feed.team?.daily ?? []).slice(-7), done = d => (d.messages ?? 0) + (d.approvals ?? 0) + (d.merges ?? 0) + (d.asks ?? 0)
  return { number: floor.f + 1, name: floor.name, sign: lookOf(floor).sign, week: { a: points < 1e5 ? round(points).toLocaleString('en') : points.toLocaleString('en', { notation: 'compact', maximumFractionDigits: 1 }), an: 'points', b: here ? busy : folk, bn: !here ? are : ids.length ? `of ${ids.length} at work` : 'nobody here yet', line: !here ? 'From what is public' : feed.team?.totals ? (n => `${n.toLocaleString('en')} ${n === 1 ? 'merge' : 'merges'} in the whole office`)(feed.team.totals.merges ?? 0) : 'A new week', bars: week.length ? week.map(done) : [0, 0, 0, 0, 0, 0, 0], days: week.map(d => day(d.date)) } }
}
