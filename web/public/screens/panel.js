// SPDX-License-Identifier: Apache-2.0
// What every panel is: a title and a sign, perhaps tabs, and draw(), which says what stands in it now. The frame, the way back,
// the keys and the moving are done by screens.js; draw() is called again after every change and only what is new is touched.
// It may also have: sub (a line under the title), extra() (more in the head), foot() (what always stays at the bottom), tab and
// tabs(), wide, bare (no head: the first thing in it is the head), look (a class), focus(el) (what has the keys first), open(),
// close(), again(data), turned() (another tab), happened(event), escape() (Escape while one types: true when used), drawn(el).
export class Panel {
  constructor(s, data = {}) { this.s = s; this.link = s.link; this.office = s.office; this.folk = s.folk; this.data = data; for (const [k, v] of Object.entries(data)) this[k] = v }
  get key() { return JSON.stringify(this.data?.id ?? '') } get title() { return '' } get sign() { return 'dot' }
  draw() { return [] }
  soon() { this.s.soon() }
}
