// SPDX-License-Identifier: Apache-2.0
// The seconds before the lift-off, large and in the middle, for everybody at once: whoever rang, the club counts together. The three
// lines that ran round the bell while it was held run back now; when they are gone, it goes. It is part of home, because somebody
// may open the page in the middle of it.
import { bdi, calm, draw, h, leave, move } from '../screens/dom.js'
import { head } from './card.js'
import { lift } from './next.js'
import { rollTrack, track } from './numbers.js'
import { goal } from './words.js'
export class Count {
  // from: where the bell was, for whoever rang it
  constructor(s) { this.s = s; this.el = h('div.count-box'); this.at = null; this.from = null }
  get on() { return !!this.box }
  draw() {
    const { s } = this, { club } = s, n = club.tank.next, left = s.hud.free ? lift(club) : 0; if (left < 1) return this.go(); if (this.at !== n.at) this.start(n, left)
    if (left === this.left) return; this.left = left; rollTrack(this.big, left, true); s.sound(left > 3 ? 'tick' : 'beat'); if (calm()) this.lines.forEach(l => l.setAttribute('stroke-dashoffset', 100 - left / this.whole * 100)); else move(this.big, [{ transform: `scale(${left > 3 ? 1.14 : 1.42})` }, { transform: 'none' }], { ms: 620 })
  }
  start(n, left) {
    this.go(); const { s, from } = this, { club, sport } = s, soccer = sport === 'soccer', by = n.by && club.person(n.by), whole = this.whole = Math.max(left, club.office.rules?.flight?.countdown_seconds ?? 12); this.at = n.at; this.from = null
    this.lines = [47, 43.200, 39.400].map((r, i) => draw('circle', { cx: 50, cy: 50, r, class: 'abc'[i], pathLength: 100, 'stroke-dasharray': '100 100', transform: 'rotate(-90 50 50)' })); this.big = track(left)
    const who = by?.me ? soccer ? 'You whistled.' : 'You rang the bell.' : by ? [bdi(by.first), soccer ? ' whistled.' : ' rang the bell.'] : soccer ? 'The whistle blew.' : 'The bell rang.'
    const box = this.box = h('div.count', { role: 'timer', 'aria-live': 'off' }, h('div.count-ring', draw('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, draw('circle', { cx: 50, cy: 50, r: 49.500, class: 'well' }), ...this.lines), this.big), h('p.plate', by && head(by, { size: 's', mood: 'joy' }), h('span', h('b', who), soccer ? ' Cup Night begins!' : ` ${goal(sport, n.number).to.replace(/^t/, 'T')}!`))); this.el.append(box); s.say(`${box.querySelector('p').textContent} ${left} seconds.`)
    if (calm()) return; for (const l of this.lines) l.animate([{ strokeDashoffset: Math.max(0, 100 - n.left / whole / 10) }, { strokeDashoffset: 100 }], { duration: n.left, fill: 'forwards' })
    const ring = box.firstChild, r = ring.getBoundingClientRect(); move(ring, [from ? { transform: `translate(${from.x + from.width / 2 - r.x - r.width / 2}px, ${from.y + from.height / 2 - r.y - r.height / 2}px) scale(${from.width / r.width})` } : { transform: 'scale(.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], { ms: 900 }); move(box.lastChild, [{ transform: 'translateY(1.5rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], { ms: 600, wait: 420 })
  }
  // it is over: the ring opens and lets the picture through
  go() { const { box } = this; this.left = 0; if (!box) return; this.box = null; leave(box, [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.7)', opacity: 0 }], 420) }
}
