// SPDX-License-Identifier: Apache-2.0
// What somebody moved, as a ticket of the club: how long, what it was, which day. It counts when it has its stamp, and the stamp
// is somebody's yes. The same ticket stands in "I moved" (mine, it waits), in "Do you believe it?" (theirs, I hold the stamp) and
// in "My robot" (what still waits).
//   ticket(club, { minutes, kind, date, person?, coins? }, { state: 'held' | 'checking' | 'approved' | 'rejected', by })
import { bdi, calm, h, move } from '../screens/dom.js'
import { head } from './card.js'
import { pin } from './signs.js'
import { dayName, kindOf, num, signOf } from './words.js'
const STAMP = { approved: 'Counts', checking: 'One moment', held: 'Waits for a yes', rejected: 'Not this one', ask: 'Your stamp' }
export function ticket(club, t, { state = 'held', small = false, key = null } = {}) {
  const p = t.person && club.person(t.person), kind = kindOf(t.kind), day = dayName(t.date, club.day())
  return h('div.ticket', { key: key ?? `ticket ${t.thread ?? ''}`, class: `${state} ${small ? 'small' : ''}` }, h('i.ticket-lines', { 'aria-hidden': 'true' }), h('span.ticket-sign', p && !p.me ? head(p, { size: 'l', mood: 'joy' }) : pin(signOf(t.kind))),
    h('span.ticket-say', h('b.big', num(t.minutes)), h('span', t.minutes === 1 ? 'minute' : 'minutes', kind && ` of ${kind}`), h('small', p && !p.me ? [bdi(p.first), ', ', /^(Today|Yesterday)$/.test(day) ? day.toLowerCase() : day] : day)), h('span.ticket-stub', h('span.stamp', { class: state, key: state }, h('span', STAMP[state]))))
}
// the stamp comes down on it: heavy, a little crooked, and the ticket gives
export function stamped(el, s) {
  const mark = el?.querySelector('.stamp'); if (!mark) return Promise.resolve(); s.sound('stamp'); if (calm()) return Promise.resolve()
  move(el, [{ transform: 'none' }, { transform: 'translateY(5px) scale(.985) rotate(.4deg)', offset: 0.3 }, { transform: 'none' }], { ms: 420, wait: 150, ease: 'ease-out' }); return move(mark, [{ transform: 'scale(3.2) rotate(-34deg)', opacity: 0 }, { transform: 'scale(.92) rotate(-13deg)', opacity: 1, offset: 0.52, easing: 'cubic-bezier(.6,0,.9,.4)' }, { transform: 'rotate(-13deg)', opacity: 1 }], { ms: 420, ease: 'cubic-bezier(.5,0,.9,.5)' })
}
