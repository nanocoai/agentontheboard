// SPDX-License-Identifier: Apache-2.0
// What every panel is: a title and a sign, and draw(), which says what stands in it now. The frame, the way back, the keys and the
// moving are done by panels.js; draw() is called again after every change, and only what is new is touched. It may also have:
//   static at     where the eye goes while it is open ('shop' 'heart' 'stands' 'home')      tab, tabs()     look   a class
//   extra()       more in the head      foot()   what always stays at the bottom            focus(el)       what has the keys first
//   open() close() again(data) drawn(el) turned() (another tab) tick() (each second) news(names) happened(event) escape() (true: used)
import { bust, face, hueOf } from '../screens/face.js'
export class Card {
  constructor(s, data = {}) { this.s = s; this.club = s.club; this.place = s.place; for (const [k, v] of Object.entries(data)) this[k] = v }
  get title() { return '' } get sign() { return 'board' }
  draw() { return [] }
  soon() { this.s.soon() }
  // Is it what one sees now? An answer may come when somebody has closed it already, or opened something else: then nothing flies out of
  // it, and what stands there now stays
  get atop() { return this.s.panel === this }
}
// a person of the club as the portraits want it
const of = p => p && { id: p.id, avatar: { cast: `default:${p.cast}`, colour: p.colour } }
export const head = (p, how = {}) => face(of(p), { badge: false, ...how })
export const body = (p, how = {}) => bust(of(p), how)
export const hue = p => p ? hueOf(of(p)) : null
// I, as the portraits want me. A guest plays too: as one of the club's robots
export const myself = club => club.guest ? { id: 'guest', name: 'Guest', first: 'Guest', cast: 'bot-mint', colour: null, me: true } : club.person(club.me)
// what one calls somebody: "You", or the first name
export const called = (p, you = 'You') => p?.me ? you : p?.first ?? 'Somebody'
// A part that is made once and looks after itself (dial.js): the first drawing takes it, every later one only finds it again. (An
// element that is put into a new drawing leaves the page for a moment, and loses the keys and whatever moves in it.)
export const live = part => { const { el } = part; if (!el.isConnected) return el; const s = document.createElement(el.localName); s._own = part; s._key = el._key; return s }
