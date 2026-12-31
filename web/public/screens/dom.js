// SPDX-License-Identifier: Apache-2.0
// The few lines that stand in for a framework. Styles go through the CSSOM and texts are always text: the page runs under a
// policy that allows no inline styles and no handlers in HTML, and nothing that somebody wrote may become part of the page.
//   h('button.btn', { onclick, 'aria-label': 'Close' }, icon('close'), 'Close')      an element
//   line`${ada} waits for you`                                                       a sentence; names stand in <bdi>
//   morph(old, now)                                                                  makes old look like now, and keeps what one typed,
//                                                                                    where one scrolled, what has the focus and what moves
import { ICONS } from './icons.js'
const SVG = 'http://www.w3.org/2000/svg'
const dispatch = e => { const f = e.currentTarget._on?.[e.type]; if (f) return f.call(e.currentTarget, e) }
export function listen(el, type, fn) { el._on ??= {}; if (!(type in el._on)) el.addEventListener(type, dispatch, type === 'touchstart' || type === 'wheel' ? { passive: true } : false); el._on[type] = fn }
export function add(el, ...inside) { for (const c of inside.flat(9)) if (c !== null && c !== undefined && c !== false && c !== '') el.append(c.nodeType ? c : String(c)); return el }
export function h(what, props, ...inside) {
  const [tag, ...names] = what.split(/(?=[.#])/), el = document.createElement(tag[0] === '.' || tag[0] === '#' ? (names.unshift(tag), 'div') : tag)
  for (const n of names) if (n[0] === '.') el.classList.add(n.slice(1)); else el.id = n.slice(1)
  if (props && (props.nodeType || typeof props !== 'object' || Array.isArray(props))) { inside.unshift(props); props = null }
  if (el.localName === 'button') el.type = 'button'
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue
    if (k === 'class') el.classList.add(...String(v).split(' ').filter(Boolean)); else if (k === 'style') for (const [n, s] of Object.entries(v)) el.style.setProperty(n, s); else if (k.startsWith('on')) listen(el, k.slice(2), v)
    else if (k === 'key') el._key = String(v); else if (k === 'own') el._own = v; else if (k === 'value') { el.value = v; el._was = String(v) } else if (k === 'checked') el.checked = !!v; else el.setAttribute(k, v === true ? '' : v)
  }
  return add(el, inside)
}
export const icon = (name, cls = '') => { const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', `ic ${cls}`); for (const [d, kind] of ICONS[name] ?? ICONS.dot) { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); p.setAttribute('class', kind); s.append(p) } return s }
export function draw(tag, props = {}, ...inside) { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(props)) if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v); for (const c of inside.flat(5)) if (c) e.append(c.nodeType ? c : String(c)); return e }
export const bdi = t => { const b = document.createElement('bdi'); b.textContent = t; return b }
// A sentence with names in it: whatever is no text yet stands in <bdi>, so that a name written from right to left keeps the rest in order.
export const line = (texts, ...names) => texts.flatMap((t, i) => i < names.length ? [t, names[i]?.nodeType || Array.isArray(names[i]) ? names[i] : typeof names[i] === 'number' ? String(names[i]) : bdi(names[i])] : [t])
// a tree of markdown.js as elements. at(id, text): how somebody who is mentioned looks
export const grow = (tree, at) => tree.map(n => typeof n === 'string' ? n : n[0] === 'at' ? at?.(n[1].id, n[2]) ?? h('b.at', n[2]) : h(n[0], n[1], grow(n.slice(2), at)))

// ---- make a look like b
const key = n => n._key ?? (n.nodeType === 1 && n.id ? '#' + n.id : null), same = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && key(a) === key(b) && (a._own?.constructor === b._own?.constructor)
export function morph(a, b) {
  if (a === b) return a; if (!same(a, b)) { a.replaceWith(b); return b } if (a.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return a }
  if (a._own) { if (a._own !== b._own) a._own.become?.(b._own); return a } // it looks after itself: it only hears what is new
  for (const { name } of [...a.attributes]) if (name !== 'style' && !b.hasAttribute(name) && !(a._keep?.has(name))) a.removeAttribute(name)
  for (const { name, value } of [...b.attributes]) if (name !== 'style' && a.getAttribute(name) !== value) a.setAttribute(name, value)
  if (a._busy) a.classList.add('busy') /* it still works on what it was pressed for (screens.ask_) */; if (a.style && a.style.cssText !== b.style.cssText) a.style.cssText = b.style.cssText
  for (const t of Object.keys(b._on ?? {})) listen(a, t, b._on[t]); for (const t of Object.keys(a._on ?? {})) if (!b._on?.[t]) a._on[t] = null
  if ('value' in a && '_was' in b && a._was !== b._was) { a._was = b._was; if (a.value !== b.value) a.value = b.value } if ('checked' in a && a.type !== 'text' && a.checked !== b.checked) a.checked = b.checked
  if (a.localName === 'textarea' || a.localName === 'svg') { if (a.localName === 'svg' && a.innerHTML !== b.innerHTML) a.replaceChildren(...b.childNodes); return a }
  children(a, [...b.childNodes]); return a
}
// What a has now becomes the list. What is on its way out is never used again. And whatever has the keys (the box one types in)
// stays where it is, the others go around it: a box that is moved loses the keys, and the next letters would walk the robot.
export function children(a, now) {
  const all = [...a.childNodes].filter(c => !c._going), named = new Map(), loose = [], keys = document.activeElement, held = keys && keys !== a && a.contains(keys) ? all.find(c => c.contains(keys)) : null; let i = 0
  for (const c of all) if (key(c) !== null) named.set(key(c), c); else loose.push(c)
  const list = now.map(n => {
    const k = key(n); let old = null; if (k !== null) { old = named.get(k); named.delete(k) } else { const j = loose.findIndex((c, q) => q >= i && same(c, n)); if (j >= 0) { old = loose[j]; i = j + 1 } }
    return old && same(old, n) ? morph(old, n) : n
  }), stay = new Set(list); for (const c of all) if (!stay.has(c)) c.remove()
  let at = a.firstChild; for (const c of list) {
    while (at?._going) at = at.nextSibling; if (c === at) { at = at.nextSibling; continue } if (c !== held) { a.insertBefore(c, at); continue }
    const after = c.nextSibling; while (at !== c) { const next = at.nextSibling; if (!at._going) a.insertBefore(at, after); at = next } at = c.nextSibling
  }
}
// put these into el, and keep what stayed the same
export const fill = (el, ...inside) => { const f = document.createDocumentFragment(); add(f, inside); children(el, [...f.childNodes]); return el }
// a style that comes only when somebody needs it: once. It did not arrive (the line broke)? Then nothing is kept of it, and the next one who needs it asks again.
// (ms: so long one waits for it, then one goes on without)
export const style = (href, ms = 0) => new Promise((ok, no) => {
  let l = [...document.querySelectorAll('link[rel=stylesheet]')].find(l => l.href === href); if (l?.sheet) return ok(); const there = l; l ??= h('link', { rel: 'stylesheet', href })
  l.addEventListener('load', () => ok()); l.addEventListener('error', () => { l.remove(); no(Error(`${href} did not arrive`)) }); if (!there) document.head.append(l); if (ms) setTimeout(ok, ms)
})
// the first thing in el that stays (what leaves is still there for a moment)
export const live = el => [...el.children].find(c => !c._going) ?? null
// the keys were in this box, and the button that had them is gone: then the box itself has them, never the robot
export const holdKeys = (box, draw) => { const had = !!box?.contains(document.activeElement); draw(); if (had && box.isConnected && !box.contains(document.activeElement)) (box.tabIndex >= -1 && box.hasAttribute('tabindex') ? box : live(box))?.focus({ preventScroll: true }) }

// ---- moving things. Only transform and opacity, so that the picture behind keeps its pace
export const calm = () => document.documentElement.classList.contains('calm')
export const SPRING = 'linear(0, .009, .035 2.1%, .141, .281 6.7%, .723 12.9%, .938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, .991, .977 51%, .974 53.8%, .975 57.1%, .997 69.8%, 1.003 76.9%, 1.004 83.8%, 1)'
// el.animate that does nothing much for people who like it calm, and nothing at all in a tab that nobody sees: there no picture
// is made, nothing moves, and whatever waits for the end would wait until somebody looks. → a promise for its end
export function move(el, frames, { ms = 400, ease = SPRING, wait = 0, keep = false } = {}) {
  if (!el?.animate || document.hidden) return Promise.resolve(); const quiet = calm(), a = el.animate(quiet ? frames.map(f => ({ opacity: f.opacity ?? 1 })) : frames, { duration: quiet ? Math.min(ms, 160) : ms, delay: quiet ? 0 : wait, easing: ease, fill: keep ? 'both' : 'backwards' }); return a.finished.catch(() => {})
}
// a number that goes from a to b in time, for what CSS cannot do
export function glide(ms, step, done) { if (document.hidden) { step(1); done?.(); return () => {} } if (calm()) ms = 1; const from = performance.now(); let id = requestAnimationFrame(function go(t) { const k = Math.min(1, Math.max(0, (t - from) / ms)); step(k); if (k < 1) id = requestAnimationFrame(go); else done?.() }); return () => cancelAnimationFrame(id) }
export const soft = k => 1 - (1 - k) ** 3
// leave with a small move, then really go
export function leave(el, frames = [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)' }], ms = 170) { if (!el || el._going) return; el._going = true; el.inert = true; return move(el, frames, { ms, ease: 'ease-in', keep: true }).then(() => el.remove()) }
