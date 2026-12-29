// SPDX-License-Identifier: Apache-2.0
// The sign of "Walk in": this office is made up, and one can have a real one. Small while one plays; whoever presses it reads
// more, and after the first flight home it says so once by itself. It steps aside for whatever the tower shows (demo.css).
// And one small help for the first minute: whoever stays at the desk while the first question waits gets its card opened.
import { inHouse } from '../screens/looks.js'
import { placeOf } from '../screens/places.js'
const $ = id => document.getElementById(id)
export class Sign {
  constructor(stage) {
    Object.assign(this, { stage, el: $('madeup'), what: $('madeup-what'), card: $('madeup-card'), flew: false, told: false }); const { el, what, card } = this
    what.addEventListener('click', () => { this.open(card.hidden); if (!card.hidden) card.focus({ preventScroll: true }) }); $('madeup-on').addEventListener('click', () => this.open(false))
    // keys pressed on the sign are for the sign: the robot does not jump at each Space, and Esc closes only this
    for (const t of ['keydown', 'keyup']) addEventListener(t, e => { if (!el.contains(document.activeElement) || e.key === 'Tab') return; if (e.key === 'Escape' && !card.hidden) { if (t === 'keydown') this.open(false); e.stopImmediatePropagation(); e.preventDefault() } else if ([' ', 'Enter'].includes(e.key)) e.stopImmediatePropagation() }, true)
    setInterval(() => { this.look(); this.help() }, 700)
  }
  open(on, { flight = null, next = null } = {}) {
    const { card, what } = this; if (on === !card.hidden) return; $('madeup-title').textContent = flight ? `You flew to ${flight}!` : 'This office is made up'; const more = $('madeup-next'); more.hidden = !next; more.textContent = next ? `The next tank is small here: stay a few minutes, and you can fly on to ${next}.` : ''; card.hidden = !on; what.setAttribute('aria-expanded', String(on)); if (!on && this.el.contains(document.activeElement)) $('view').focus({ preventScroll: true })
  }
  get screens() { return this.stage.office?.screens ?? null }
  // home again after the first flight: now is the moment to say it. (It does not take the keys: somebody may be walking.)
  look() {
    const { launch, link } = this.stage; if (!launch || this.told) return; if (inHouse() ? launch.film?.includes('fire') : launch.state === 'space') { this.flew = true; return } if (!this.flew || launch.film || document.hidden || this.screens?.moments?.now || this.screens?.side) return; if ((this.rest = (this.rest ?? 0) + 1) < 4) return
    this.told = true; const n = link.feed.flight.flown[0]?.number; this.open(true, { flight: n && placeOf(n).say, next: n && placeOf(n + 1).say })
    // and now the tower's own first steps: the desk and the tank they know, so it is the new colleague who is left
    const { first } = this.screens ?? {}; if (first) { first.did('desk'); first.did('tank'); first.from = performance.now() + 5000 }
  }
  help() {
    const { game } = this.stage, { screens } = this; if (screens?.first && !this.steps) { this.steps = true; if (!this.told) screens.first.from = Infinity /* the first steps wait until the story of the visit is over */ }
    if (this.helped || !screens?.waitCard || !game || game.greet || game.mode !== 'me') return; const { me } = game, l = screens.waitCard.list; this.from ??= { x: me.pos.x, z: me.pos.z, f: me.floor }; if (screens.waitCard.shown || screens.side || me.floor !== this.from.f || Math.hypot(me.pos.x - this.from.x, me.pos.z - this.from.z) > 1.4) { this.helped = true; return }
    if (l.length && (this.waited = (this.waited ?? 0) + 1) >= 6) { this.helped = true; screens.waitCard.show(l[0].id) }
  }
}
