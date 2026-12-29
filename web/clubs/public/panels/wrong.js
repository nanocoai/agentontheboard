// SPDX-License-Identifier: Apache-2.0
// When something is wrong with the line to the club. It is away for a moment: a small word at the top says so, and goes by itself.
// It is over for good (signed out, not a member any more, the club is closed): one calm card, and the one thing one can do now.
import { calm, fill, h, leave, move } from '../screens/dom.js'
import { body } from './card.js'
import { headLines } from './shapes.js'
import { pin } from './signs.js'
const OVER = {
  'signed-out': { mood: 'asleep', title: 'See you soon!', text: 'Your robot sleeps here until you are back.', act: 'Come in again', go: link => link.signIn() },
  forbidden: { sign: 'lock', title: 'This club does not know you', text: 'Ask somebody who plays here to let you in. If they just did, try again.', act: 'Try again' },
  gone: { sign: 'moon', title: 'This club is closed', text: 'Nobody answers at this address any more.', act: 'Look again' }
}, SOON = 4000 // a line that is back after so many ms was never gone
export class Wrong {
  constructor(s) { Object.assign(this, { s, is: null, away: 0, told: null, el: h('div.ended-box', { hidden: true }), line: h('div.line-box', { role: 'status' }) }) }
  get holds() { return !!this.is }
  draw() {
    const { s, el } = this, { state } = s.link, say = OVER[state], was = this.is; this.is = say ? state : null; this.away = state === 'offline' ? this.away || Date.now() : 0; this.tick(); if (!say && !was) return
    for (const e of s.el.children) if (e !== el) e.inert = !!say; el.hidden = !say; if (!say) return fill(el)
    const me = s.club.person(s.club.me), pic = say.mood && me ? body(me, { mood: say.mood }) : pin(say.sign ?? 'moon')
    fill(el, h('section.ended-card.plate', { key: state, role: 'alertdialog', 'aria-labelledby': 'ended-title', 'aria-describedby': 'ended-text' }, h('div.ended-top', { 'aria-hidden': 'true' }, headLines(s.sport, 460, { x: 230, y: 4, r: 84 }), h('span.ended-pic', { class: say.mood && me ? me.cast : 'sign' }, pic)), h('h2.big#ended-title', say.title), h('p#ended-text', say.text), h('button.go.wide.tall', { 'data-first': true, onclick: () => say.go ? say.go(s.link) : location.reload() }, say.act)))
    if (was !== state) { s.moments.skip(); s.shut(true); el.querySelector('button').focus({ preventScroll: true }); move(el.firstChild, calm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(4rem) scale(.92)' }, { opacity: 1, transform: 'none' }], { ms: 620 }) }
  }
  // once a second, and with every news of the line. A game in play tells of its own line (way.js)
  tick() {
    const { s } = this, gone = this.away && Date.now() - this.away > SOON && s.mode !== 'play' && !s.filming; if (gone === this.told) return; const old = this.line.firstElementChild, back = this.told && !gone && s.link.state !== 'offline' && !this.is; this.told = gone; leave(old, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-2rem)' }], 200)
    if (!gone && !back) return; const el = h('p.line-gone.plate', { class: back ? 'back-again' : '' }, h('i.three', h('i'), h('i'), h('i')), back ? 'There you are again.' : 'The line to the club is gone. We keep looking.'); this.line.append(el); move(el, [{ opacity: 0, transform: 'translateY(-2rem)' }, { opacity: 1, transform: 'none' }], { ms: 420 }); if (back) setTimeout(() => leave(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-2rem)' }], 220), 2200)
  }
}
