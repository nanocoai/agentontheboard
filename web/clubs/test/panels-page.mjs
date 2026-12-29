// SPDX-License-Identifier: Apache-2.0
// A page for the tests of the panels, in plain node: as much of a browser as they need, and nothing is painted. What the page server
// finds in web/clubs/public over web/public is found here in the folders too.
//   const page = await openClub('padel', 'filling', { w: 390, h: 844 })   the panels over a stand-in world, with a made-up club
//   page.panels page.place page.link page.wrong (what went wrong)   page.text(el)   page.close()
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
const over = new URL('../public/', import.meta.url).href, under = new URL('../../public/', import.meta.url).href, tools = new URL('../tools/', import.meta.url).href
const real = url => { for (const dir of [over, under]) if (url.startsWith(dir)) { const path = url.slice(dir.length), own = over + path; return existsSync(fileURLToPath(own.split('?')[0])) ? own : under + path } return url }
registerHooks({ resolve(name, about, next) { if (name.startsWith('.') && about.parentURL && [over, under].some(d => about.parentURL.startsWith(d))) return next(real(new URL(name, about.parentURL).href), about); return next(name, about) } })

// ---- nodes
const HTML = 'http://www.w3.org/1999/xhtml', EMPTY = { x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }
class Target {
  #ears = []
  addEventListener(type, fn, how) { this.#ears.push({ type, fn, first: how === true || !!how?.capture }) }
  removeEventListener(type, fn) { this.#ears = this.#ears.filter(e => e.type !== type || e.fn !== fn) }
  hear(e, first) { for (const o of [...this.#ears]) if (o.type === e.type && (first === undefined || o.first === first)) { if (e.stopped > 1) return; e.currentTarget = this; typeof o.fn === 'function' ? o.fn.call(this, e) : o.fn.handleEvent(e) } }
  dispatchEvent(e) { const way = []; e.target = this; for (let n = this; n; n = n.parentNode) way.push(n); if (this !== globalThis.window) way.push(globalThis.window); for (const n of [...way].reverse()) { if (e.stopped) return !e.defaultPrevented; n.hear?.(e, true) } for (const n of e.bubbles === false ? way.slice(0, 1) : way) { if (e.stopped) break; n.hear?.(e, false) } return !e.defaultPrevented }
}
export class PageEvent { constructor(type, more = {}) { Object.assign(this, { type, bubbles: true, stopped: 0, defaultPrevented: false }, more) } preventDefault() { this.defaultPrevented = true } stopPropagation() { this.stopped ||= 1 } stopImmediatePropagation() { this.stopped = 2 } }
class Knot extends Target {
  constructor() { super(); this.parentNode = null; this.childNodes = [] }
  get parentElement() { return this.parentNode?.nodeType === 1 ? this.parentNode : null } get firstChild() { return this.childNodes[0] ?? null } get lastChild() { return this.childNodes.at(-1) ?? null }
  get nextSibling() { const l = this.parentNode?.childNodes; return l?.[l.indexOf(this) + 1] ?? null } get children() { return this.childNodes.filter(c => c.nodeType === 1) } get firstElementChild() { return this.children[0] ?? null } get lastElementChild() { return this.children.at(-1) ?? null }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === globalThis.document }
  contains(o) { for (let n = o; n; n = n.parentNode) if (n === this) return true; return false }
  remove() { const p = this.parentNode; if (!p) return; if (this.contains(document.activeElement)) document.activeElement = document.body; p.childNodes.splice(p.childNodes.indexOf(this), 1); this.parentNode = null }
  insertBefore(n, at) { if (n.nodeType === 11) { for (const c of [...n.childNodes]) this.insertBefore(c, at); return n } if (n === at) return n; if (n.contains(this)) throw new Error('a node cannot stand in itself'); const keys = n.contains(document.activeElement) && n.isConnected ? document.activeElement : null; n.remove(); const i = at ? this.childNodes.indexOf(at) : -1; if (at && i < 0) throw new Error('insertBefore: not a child of this'); this.childNodes.splice(at ? i : this.childNodes.length, 0, n); n.parentNode = this; if (keys) document.lost = keys; if (n.localName === 'link' && this.isConnected) queueMicrotask(() => { const bad = document.weak?.(n.getAttribute('href')); if (!bad) n.sheet = {}; n.dispatchEvent(new PageEvent(bad ? 'error' : 'load', { bubbles: false })) }); return n }
  append(...l) { for (const n of l) this.insertBefore(n?.nodeType ? n : new Words(String(n)), null) } prepend(...l) { const at = this.firstChild; for (const n of l) this.insertBefore(n?.nodeType ? n : new Words(String(n)), at) }
  before(...l) { for (const n of l) this.parentNode.insertBefore(n?.nodeType ? n : new Words(String(n)), this) } after(...l) { const at = this.nextSibling; for (const n of l) this.parentNode.insertBefore(n?.nodeType ? n : new Words(String(n)), at) }
  replaceWith(n) { const p = this.parentNode; if (!p || n === this) return; p.insertBefore(n, this); this.remove() } replaceChildren(...l) { for (const c of [...this.childNodes]) c.remove(); this.append(...l) }
  get textContent() { return this.childNodes.map(c => c.textContent).join('') } set textContent(t) { this.replaceChildren(...(t === '' ? [] : [new Words(String(t))])) }
  querySelectorAll(q) { const out = [], go = n => { for (const c of n.children) { if (c.matches(q)) out.push(c); go(c) } }; go(this); return out } querySelector(q) { return this.querySelectorAll(q)[0] ?? null }
}
class Words extends Knot { constructor(t) { super(); this.nodeType = 3; this.nodeName = '#text'; this.data = t } get textContent() { return this.data } set textContent(t) { this.data = t } cloneNode() { return new Words(this.data) } }
class Style { #all = new Map(); setProperty(k, v) { v === '' || v === null || v === undefined ? this.#all.delete(k) : this.#all.set(k, String(v)) } getPropertyValue(k) { return this.#all.get(k) ?? '' } removeProperty(k) { this.#all.delete(k) } get cssText() { return [...this.#all].map(([k, v]) => `${k}: ${v};`).join(' ') } set cssText(t) { this.#all.clear(); for (const p of t.split(';')) { const i = p.indexOf(':'); if (i > 0) this.setProperty(p.slice(0, i).trim(), p.slice(i + 1).trim()) } } }
const styles = () => new Proxy(new Style(), { get: (s, k) => k in Style.prototype || typeof k === 'symbol' ? typeof s[k] === 'function' ? s[k].bind(s) : s[k] : s.getPropertyValue(String(k).replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)), set: (s, k, v) => { if (k === 'cssText') s.cssText = v; else s.setProperty(String(k).replace(/[A-Z]/g, c => `-${c.toLowerCase()}`), v); return true } })
const FLAGS = ['hidden', 'inert', 'disabled'], TYPED = ['input', 'textarea', 'select', 'option']
export class Piece extends Knot {
  constructor(tag, ns = HTML) { super(); Object.assign(this, { nodeType: 1, localName: tag, nodeName: ns === HTML ? tag.toUpperCase() : tag, namespaceURI: ns, all: new Map(), style: styles(), scrollTop: 0, scrollLeft: 0 }); if (TYPED.includes(tag)) Object.assign(this, { value: '', checked: false, files: [] }) }
  get attributes() { return [...this.all].map(([name, value]) => ({ name, value })) } getAttribute(k) { return this.all.get(k) ?? null } hasAttribute(k) { return this.all.has(k) } removeAttribute(k) { this.all.delete(k) }
  setAttribute(k, v) { if (/^on|^style$/.test(k)) throw new Error(`the page's policy allows no ${k}="…"`); this.all.set(k, String(v)) }
  get id() { return this.all.get('id') ?? '' } set id(v) { this.all.set('id', v) } get className() { return this.all.get('class') ?? '' } set className(v) { this.all.set('class', v) } get type() { return this.all.get('type') ?? (this.localName === 'input' ? 'text' : '') } set type(v) { this.all.set('type', v) } get href() { return this.all.get('href') ?? '' }
  get classList() { const now = () => this.className.split(' ').filter(Boolean), put = l => { l.length || this.all.has('class') ? this.all.set('class', l.join(' ')) : 0 }; return { contains: n => now().includes(n), add: (...n) => put([...new Set([...now(), ...n])]), remove: (...n) => put(now().filter(c => !n.includes(c))), toggle: (n, on = !now().includes(n)) => { put(on ? [...new Set([...now(), n])] : now().filter(c => c !== n)); return on } } }
  get dataset() { const { all } = this, k = n => `data-${n.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`; return new Proxy({}, { get: (_, n) => all.get(k(String(n))), set: (_, n, v) => { all.set(k(n), String(v)); return true }, has: (_, n) => all.has(k(n)), deleteProperty: (_, n) => all.delete(k(n)) }) }
  get tabIndex() { return this.all.has('tabindex') ? +this.all.get('tabindex') : /^(button|input|textarea|select)$/.test(this.localName) || this.localName === 'a' && this.all.has('href') ? 0 : -1 } set tabIndex(v) { this.all.set('tabindex', String(v)) }
  get innerHTML() { return this.childNodes.map(c => c.nodeType === 3 ? c.data : c.outerHTML).join('') } get outerHTML() { return `<${this.localName}${this.attributes.map(({ name, value }) => ` ${name}="${value}"`).join('')}${this.style.cssText ? ` [${this.style.cssText}]` : ''}>${this.innerHTML}</${this.localName}>` } set innerHTML(t) { throw new Error('innerHTML is never written: what somebody typed would become part of the page') }
  cloneNode(deep) { const e = new Piece(this.localName, this.namespaceURI); for (const [k, v] of this.all) e.all.set(k, v); e.style.cssText = this.style.cssText; if (deep) for (const c of this.childNodes) e.append(c.cloneNode(true)); return e }
  matches(q) { return parse(q).some(way => fits(this, way, way.length - 1)) } closest(q) { for (let n = this; n?.nodeType === 1; n = n.parentNode) if (n.matches(q)) return n; return null }
  focus() { const f = this.closest('[inert]'); if (f || !this.isConnected || this.disabled || (this.tabIndex < 0 && !this.all.has('tabindex'))) return; const was = document.activeElement; if (was === this) return; document.activeElement = this; was?.dispatchEvent?.(new PageEvent('focusout')); this.dispatchEvent(new PageEvent('focusin')) } blur() { if (document.activeElement === this) document.activeElement = document.body }
  click() { if (this.disabled || this.closest('[inert]')) return; this.dispatchEvent(new PageEvent('click')) }
  getBoundingClientRect() { return this.closest('[hidden]') ? EMPTY : { x: 10, y: 10, left: 10, top: 10, right: 130, bottom: 58, width: 120, height: 48 } } get offsetParent() { return this.isConnected && !this.closest('[hidden]') ? this.parentNode : null }
  animate() { return { finished: Promise.resolve(), cancel() {}, finish() {}, pause() {}, play() {} } } getAnimations() { return [] } scrollIntoView() {} scrollTo() {} setPointerCapture() {} releasePointerCapture() {} setSelectionRange() {} select() {} getContext() { return new Proxy({}, { get: () => () => ({ addColorStop() {} }) }) }
}
for (const k of ['offsetWidth', 'offsetHeight', 'clientWidth', 'clientHeight', 'scrollWidth', 'scrollHeight']) Object.defineProperty(Piece.prototype, k, { get() { return /Width/.test(k) ? 120 : 48 } }); for (const k of ['offsetTop', 'offsetLeft']) Object.defineProperty(Piece.prototype, k, { get() { return 10 } })
for (const k of FLAGS) Object.defineProperty(Piece.prototype, k, { get() { return this.all.has(k) }, set(v) { v ? this.all.set(k, '') : this.all.delete(k) } })

// ---- what `a > .b:not(.c), d [e="f"]` finds
const known = new Map(), split = (q, on) => { const l = ['']; let deep = 0; for (const c of q) { if ('([' .includes(c)) deep++; if (')]'.includes(c)) deep--; if (!deep && on.test(c)) l.push(''); else l[l.length - 1] += c } return l.map(s => s.trim()).filter(Boolean) }
function parse(q) { let l = known.get(q); if (!l) known.set(q, l = split(q, /,/).map(s => { const way = []; let how = ' '; for (const t of split(s.replace(/\s*([>+~])\s*/g, ' $1 '), /\s/)) if (/^[>+~]$/.test(t)) how = t; else { way.push({ how, bits: t.match(/::?[\w-]+(?:\((?:[^()]|\([^()]*\))*\))?|\[[^\]]+\]|[.#]?[\w-]+|\*/g) ?? [] }); how = ' ' } return way })); return l }
function fits(e, way, i) {
  if (!way[i].bits.every(b => bit(e, b))) return false; if (!i) return true; const { how } = way[i]; if (how === '>') return e.parentElement ? fits(e.parentElement, way, i - 1) : false
  if (how === '+' || how === '~') { const l = e.parentNode?.children ?? [], at = l.indexOf(e); return how === '+' ? at > 0 && fits(l[at - 1], way, i - 1) : l.slice(0, at).some(o => fits(o, way, i - 1)) } for (let p = e.parentElement; p; p = p.parentElement) if (fits(p, way, i - 1)) return true; return false
}
function bit(e, b) {
  if (b === '*') return true; if (b[0] === '.') return e.classList.contains(b.slice(1)); if (b[0] === '#') return e.id === b.slice(1); if (b[0] !== ':' && b[0] !== '[') return e.localName === b.toLowerCase()
  if (b[0] === '[') { const [, k, how, v] = b.match(/^\[([\w-]+)(?:([*^$]?=)["']?([^"'\]]*)["']?)?\]$/), a = e.getAttribute(k); return a !== null && (!how || (how === '=' ? a === v : how === '^=' ? a.startsWith(v) : how === '$=' ? a.endsWith(v) : a.includes(v))) }
  const [, name, inside] = b.match(/^::?([\w-]+)(?:\((.*)\))?$/), l = e.parentNode?.children ?? []; switch (name) { case 'not': return !e.matches(inside); case 'is': case 'where': return e.matches(inside); case 'has': return !!e.querySelector(inside.replace(/^>\s*/, '')); case 'checked': return !!e.checked; case 'disabled': return e.disabled; case 'enabled': return !e.disabled; case 'focus': case 'focus-visible': return document.activeElement === e; case 'focus-within': return e.contains(document.activeElement); case 'first-child': return l[0] === e; case 'last-child': return l.at(-1) === e; case 'nth-child': return l.indexOf(e) + 1 === +inside; case 'nth-of-type': return l.filter(o => o.localName === e.localName).indexOf(e) + 1 === +inside; default: throw new Error(`the stand-in page does not know :${name}`) }
}

// ---- the window. Its timers never keep a test alive: only what a test waits for itself does (pause)
const later = globalThis.setTimeout, each = globalThis.setInterval; globalThis.setTimeout = (...a) => later(...a).unref(); globalThis.setInterval = (...a) => each(...a).unref()
globalThis.window = globalThis; const win = new Target(); for (const k of ['addEventListener', 'removeEventListener', 'dispatchEvent', 'hear']) globalThis[k] = win[k].bind(win)
class Doc extends Knot { constructor() { super(); this.nodeType = 9; this.hidden = false; this.documentElement = new Piece('html'); this.head = new Piece('head'); this.body = new Piece('body'); this.activeElement = this.body; this.childNodes = [this.documentElement]; this.documentElement.parentNode = this; for (const p of [this.head, this.body]) { p.parentNode = this.documentElement; this.documentElement.childNodes.push(p) } } createElement(t) { return new Piece(t.toLowerCase()) } createElementNS(ns, t) { return new Piece(t, ns) } createTextNode(t) { return new Words(t) } createDocumentFragment() { return Object.assign(new Knot(), { nodeType: 11 }) } getElementById(id) { return this.querySelector(`#${id}`) } elementFromPoint() { return null } }
const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) } }
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [], language: 'en-US', clipboard: { writeText: async () => {} } }, configurable: true, writable: true })
Object.assign(globalThis, { location: { href: 'http://localhost/world/', origin: 'http://localhost', pathname: '/world/', search: '', reload() {} }, matchMedia: q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }), requestAnimationFrame: fn => setTimeout(() => fn(performance.now()), 4), cancelAnimationFrame: clearTimeout, getComputedStyle: () => ({ getPropertyValue: () => '' }), Element: Piece, Node: Knot, HTMLElement: Piece })
export function newPage({ w = 1440, h = 900 } = {}) { Object.assign(globalThis, { fetch: async url => { if (document.weak?.(String(url))) throw new TypeError('no line'); const ok = !document.old?.(String(url)); return { ok, status: ok ? 200 : 404 } }, document: new Doc(), innerWidth: w, innerHeight: h, devicePixelRatio: 1, localStorage: store() }); const view = new Piece('canvas'); view.id = 'view'; view.tabIndex = 0; document.body.append(view); return document }
newPage()

export const own = path => import(real(over + path)), tool = name => import(tools + name)
const errors = []; console.error = (...l) => { errors.push(l.map(e => e?.stack ?? String(e)).join(' ')) }
export const pause = ms => new Promise(ok => later(ok, ms))
/** waits until it is so (a busy computer takes its time), and says whether it ever was */
export async function until(so, ms = 4000) { for (const end = performance.now() + ms; performance.now() < end; await pause(4)) if (so()) return true; return !!so() }
let last = null
/** A club without a server, its line, a stand-in for the world, and the real panels over it. state: one of STATES, or a whole feed.
 *  fresh (another number each time): nothing of the later part has come yet. document.weak = url => true: a file that does not come; document.old = url => true: one that is
 *  not there any more. */
export async function openClub(sport, state = 'filling', { w, h, me, seen = true, guest = false, fresh = 0 } = {}) {
  last?.close(); last = null; newPage({ w, h }); errors.length = 0; const [{ Panels }, { Club }, { made, line, unknown }, { StandIn }] = await Promise.all([own(`panels/panels.js${fresh ? `?${fresh}` : ''}`), own('club/club.js'), tool('panels-feeds.js'), tool('panels-stand-in.js')])
  const feed = typeof state === 'string' ? made(sport, state, me ? { me } : {}) : state, link = line(guest ? unknown(feed) : feed), club = new Club(link), place = new StandIn(club, { fast: 50 }), panels = new Panels(place, club).open(); if (seen) for (const step of ['look', 'move', 'play']) panels.settings.do(step); if (!fresh) await panels.all(); await until(() => !panels.el.classList.contains('wait')); await pause(8)
  return last = { link, club, place, panels, get side() { return panels.side ?? null }, wrong: errors, close() { if (last !== this) return; last = null; panels.close(); clearInterval(place.clock); clearInterval(place.film) } }
}
