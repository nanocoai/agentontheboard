// SPDX-License-Identifier: Apache-2.0
// The sign of "Try it": this club is made up, and one can have a real one. Small while one looks around; whoever presses it reads more,
// and after the first journey it says so once by itself. It steps aside for whatever the club shows (demo.css).
const $ = id => document.getElementById(id), AFTER = { padel: 'What a journey!', soccer: 'What a night!' }
export class Sign {
  constructor(club, place, { sport, seen }) {
    Object.assign(this, { club, place, sport, seen, el: $('madeup'), what: $('madeup-what'), card: $('madeup-card'), first: club.tank.number, rest: 0, told: false }); const { el, what, card } = this
    what.addEventListener('click', () => { this.open(card.hidden); if (!card.hidden) card.focus({ preventScroll: true }) }); $('madeup-on').addEventListener('click', () => this.open(false))
    // keys pressed on the sign are for the sign: nobody rings a bell with them, and Esc closes only this
    for (const t of ['keydown', 'keyup']) addEventListener(t, e => { if (!el.contains(document.activeElement) || e.key === 'Tab') return; if (e.key === 'Escape' && !card.hidden) { if (t === 'keydown') this.open(false); e.stopImmediatePropagation(); e.preventDefault() } else if ([' ', 'Enter'].includes(e.key)) e.stopImmediatePropagation() }, true)
    this.clock = setInterval(() => this.look(), 500)
  }
  open(on, { after = false } = {}) {
    const { card, what } = this; if (on === !card.hidden) return; $('madeup-title').textContent = after ? AFTER[this.sport] : 'This club is made up'; card.hidden = !on; what.setAttribute('aria-expanded', String(on)); if (!on && this.el.contains(document.activeElement)) $('view').focus({ preventScroll: true })
  }
  look() {
    const { place, club } = this, b = document.body.classList; if (b.contains('open') && this.seen) { this.seen(); this.seen = null } // (the club's story begins when somebody sees it)
    const quiet = place.mode === 'home' && !place.busy && !club.tank.next /* the seconds before the lift-off are for the club alone */; this.el.classList.toggle('away', !quiet)
    // home again after the first journey: now is the moment to say it. (It does not take the keys.)
    if (this.told || club.tank.number === this.first) return; if (!quiet || document.hidden || b.contains('reads') || b.contains('asked')) { this.rest = 0; return } if (++this.rest < 7) return; this.told = true; this.open(true, { after: true })
  }
}
