// SPDX-License-Identifier: Apache-2.0
// "Share a picture": the eye goes out in front of the house, a click, and there is a postcard of one's office. It is made in this page and
// stays in it. One copies it, saves it, or gives it to another app with the list that the device itself has for that.
import { h, icon, move } from './dom.js'
import { Panel } from './panel.js'
import { kindOf } from './size.js'
import { count, num } from './words.js'
import { HALLS } from '../house/halls.js'
const FOOT = 'agentontheboard.dev'
/** What the card says: the office, what kind of house it is and what it built last, and the stamp of its last build.
 *  kind: the name for a house of so many floors. last: { n, name } or null */
export function sayings({ office, floors, kind = '', last = null }) {
  return { title: office, line: [kind, count(floors, 'floor'), last && `new: ${last.name}`].filter(Boolean).join(' · '), foot: FOOT, stamp: last ? [`BUILD ${num(last.n)}`, 'PASSED'] : null }
}
// what the office built last: { n, name }, or null
const built = feed => { const l = feed.flight?.built ?? [], b = l.at(-1); if (!b) return null; const v = l.filter(q => q.hall === b.hall).length; return { n: b.n, name: `${(HALLS[b.hall] ?? HALLS.plain).name}${v > 1 ? ` v${v}` : ''}` } }
// a name for the file that every computer takes
export const fileName = title => `${title.normalize('NFKD').replace(/\p{M}+/gu, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 60) || 'our-office'}.jpg`
// a page in a closed frame (inside a hub or a wiki, with no origin of its own) may neither copy nor save. The browser's own menu may, on a real picture
const shut = () => globalThis.origin === 'null'
const blobOf = (canvas, type, q) => new Promise((ok, no) => canvas.toBlob(b => b ? ok(b) : no(new Error('no picture')), type, q))
/** The button, wherever something is worth a picture: nothing where the world cannot make one. */
export const sharing = (s, words = 'Share a picture', look = 'small') => s.office.postcard && !s.tv ? h('button.btn', { key: 'postcard', class: look, onclick: () => snap(s) }, icon('camera'), words) : null
export async function snap(s) {
  if (s.snapping) return; s.snapping = true; s.shut(); const flash = h('div.flash', { 'aria-hidden': 'true' })
  try { const card = await s.office.postcard(floors => sayings({ office: s.link.feed.office.name, floors, kind: kindOf(floors), last: built(s.link.feed) }), () => { s.el.append(flash); s.sound('tick') }); if (card) s.show('postcard', { card }, { root: true }) } catch (e) { console.warn('postcard:', e); s.toast({ icon: 'camera', tone: 'late', text: 'That picture did not work. Try once more.' }) } finally { s.snapping = false; move(flash, [{ opacity: 1 }, { opacity: 0 }], { ms: 420, ease: 'ease-out' }).then(() => flash.remove()) }
}
export class Postcard extends Panel {
  sign = 'camera'; look = 'postcard'; get key() { return 'postcard' } get title() { return 'A postcard of your office' }
  open() {
    const { canvas } = this.card; canvas._own = this; canvas._key = 'card'; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `Your house from outside. ${this.card.words.title}, ${this.card.words.line}`)
    const file = () => blobOf(canvas, 'image/jpeg', 0.92).then(b => { this.file = new File([b], fileName(this.card.words.title), { type: b.type }); if (shut()) this.at = URL.createObjectURL(b); this.soon() })
    this.timer = setTimeout(() => { if (this.card.stamp()) { this.s.sound('stamp'); move(canvas, [{ transform: 'rotate(-1.200deg) scale(1.012)' }, { transform: 'rotate(-1.200deg) scale(.985)' }, { transform: 'rotate(-1.200deg)' }], { ms: 260, ease: 'ease-out' }) } file() }, 700)
  }
  close() { clearTimeout(this.timer); if (this.at) URL.revokeObjectURL(this.at) }
  draw() {
    const { canvas } = this.card, picture = this.at ? h('img', { key: 'img', src: this.at, alt: canvas.getAttribute('aria-label') }) : canvas.isConnected ? h('canvas', { key: 'card', own: this }) : canvas
    return [picture, h('p.soft.small', { key: 'say' }, shut() ? `${this.s.input === 'touch' ? 'Press and hold' : 'Right click'} the picture to save it or to copy it.` : 'Made here, in your browser. Nothing is sent until you do it.')]
  }
  foot() {
    if (shut()) return []; const { file } = this, hands = file && navigator.canShare?.({ files: [file] }) && this.s.input === 'touch', copies = !!globalThis.ClipboardItem && !!navigator.clipboard?.write
    return [h('div.acts', { key: 'acts' }, hands ? h('button.btn.big', { key: 'hand', onclick: () => this.hand() }, icon('send'), 'Share') : null, copies ? h('button.btn', { key: 'copy', class: hands ? 'dark' : 'big', disabled: !file, onclick: () => this.copy() }, icon('copy'), 'Copy') : null, h('button.btn', { key: 'save', class: hands || copies ? 'dark' : 'big', disabled: !file, onclick: () => this.save() }, icon('save'), 'Save'))]
  }
  async hand() { try { await navigator.share({ files: [this.file] }) } catch (e) { if (e.name !== 'AbortError') this.save() } }
  // (the clipboard of a browser takes pictures only as PNG)
  async copy() { const { s } = this; try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobOf(this.card.canvas, 'image/png') })]); s.toast({ icon: 'check', tone: 'good', text: 'Copied. Paste it wherever you like.' }) } catch { s.toast({ icon: 'camera', tone: 'late', text: 'Your browser does not let the page copy a picture. Save it instead.' }) } }
  save() { const a = h('a', { href: URL.createObjectURL(this.file), download: this.file.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30_000); this.s.toast({ icon: 'save', tone: 'good', text: `Saved as ${this.file.name}` }) }
}
