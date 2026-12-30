// SPDX-License-Identifier: Apache-2.0
// As much of a document as the panels need to be drawn without a browser (public/screens/dom.js makes the elements): names, words,
// attributes and what a press does. Nothing is painted, measured or loaded.
//   const free = paper('house')      there is a document now, with this class on <html>; free() takes it away again
//   all(list, 'button.row')          every element in the list that has this name and this class
//   says(el)                         the words in it, as one reads them.   press(el)
class Words { nodeType = 3; constructor(t) { this.data = t } get textContent() { return this.data } }
class Thing {
  nodeType = 1; childNodes = []; style = { setProperty() {} }; #names = new Set(); #says = new Map()
  constructor(tag) { this.localName = tag; this.nodeName = tag.toUpperCase(); const n = this.#names; this.classList = { add: (...l) => l.forEach(x => n.add(x)), remove: (...l) => l.forEach(x => n.delete(x)), contains: x => n.has(x), toggle: (x, on = !n.has(x)) => { if (on) n.add(x); else n.delete(x) } } }
  append(...l) { for (const c of l) this.childNodes.push(c?.nodeType ? c : new Words(String(c))) }
  prepend(...l) { const had = this.childNodes; this.replaceChildren(...l, ...had) }
  replaceChildren(...l) { this.childNodes = []; this.append(...l) }
  get firstChild() { return this.childNodes[0] ?? null } insertBefore(c, at) { const i = this.childNodes.indexOf(at); if (i < 0) this.append(c); else this.childNodes.splice(i, 0, c) } contains(e) { return e === this || this.childNodes.some(c => c.contains?.(e)) }
  setAttribute(k, v) { if (k === 'class') this.classList.add(...String(v).split(' ').filter(Boolean)); this.#says.set(k, String(v)) }
  getAttribute(k) { return this.#says.get(k) ?? null }
  addEventListener() {}
  get children() { return this.childNodes.filter(c => c.nodeType === 1) }
  get textContent() { return this.childNodes.map(c => c.textContent).join('') } set textContent(t) { this.replaceChildren(t) }
}
export function paper(...names) {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'document'), root = new Thing('html'); root.classList.add(...names)
  Object.defineProperty(globalThis, 'document', { configurable: true, writable: true, value: { documentElement: root, body: new Thing('body'), activeElement: null, createElement: t => new Thing(t), createDocumentFragment: () => new Thing('fragment'), addEventListener() {}, removeEventListener() {}, createElementNS: (_, t) => new Thing(t), getElementById: () => null } })
  return () => { if (had) Object.defineProperty(globalThis, 'document', had); else delete globalThis.document }
}
export function all(list, what) {
  const [tag, ...names] = what.split('.'), out = [], look = e => { if (e?.nodeType !== 1) return; if ((!tag || e.localName === tag) && names.every(n => e.classList.contains(n))) out.push(e); e.childNodes.forEach(look) }; [list].flat(9).forEach(look); return out
}
export const says = e => [e].flat(9).filter(Boolean).map(x => x.nodeType === 1 ? x.childNodes.map(says).join(' ') : x.data ?? x).join(' ').replace(/\s+/g, ' ').trim()
export const press = e => e._on.click.call(e, { currentTarget: e, target: e, stopPropagation() {} })
