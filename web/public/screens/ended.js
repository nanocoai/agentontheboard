// SPDX-License-Identifier: Apache-2.0
// The line to the office is over for good: signed out, not a member any more, or the office is gone. One calm card says so and
// what one can do now. (When it only stutters, a small word at the top says it: hud.js.)
import { calm, fill, h, icon, move } from './dom.js'
const SAY = {
  'signed-out': ['You are signed out', 'Your robot sits at its desk and waits for you.', 'Sign in again', 'lock'], forbidden: ['This office does not know you any more', 'Ask one of its admins to let you in again. If that just happened, try once more.', 'Try again', 'lock'],
  gone: ['This office is closed', 'Nothing answers at this address any more.', 'Look again', 'off']
}
export class Ended {
  constructor(s) { this.s = s; this.el = h('div.ended', { hidden: true }) }
  get words() { return SAY } // state → [title, text, what the button says, sign]
  get holds() { return !!this.is } focus() { this.el.querySelector('button')?.focus({ preventScroll: true }) }
  draw() {
    const { s, el } = this, { state } = s.link, say = this.words[state], was = this.is; this.is = say ? state : null; if (!!was !== !!say) for (const e of s.el.children) if (e !== el) e.inert = !!say
    el.hidden = !say; if (!say) return fill(el); const [title, text, act, sign] = say
    fill(el, h('section.card.glass', { key: state, role: 'alertdialog', 'aria-labelledby': 'ended-title', 'aria-describedby': 'ended-text' }, h('span.medal', icon(sign)), h('h2#ended-title', title), h('p#ended-text', text), h('button.btn.big.wide', { 'data-first': true, onclick: () => state === 'signed-out' ? s.link.signIn() : location.reload() }, act)))
    if (was !== state) { s.shut(); s.waitCard.hide(); if (!calm()) move(el.firstChild, [{ opacity: 0, transform: 'translateY(30px) scale(.9)' }, { opacity: 1, transform: 'none' }], { ms: 620 }); this.focus() }
  }
}
