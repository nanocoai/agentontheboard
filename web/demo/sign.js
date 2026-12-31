// SPDX-License-Identifier: Apache-2.0
// The sign of the demo: the people in here are made up, and one can have a real office. (In the office of a public repository, repo.js: they are real, and where it is from.) It is always there. After twenty seconds, or when
// one has answered somebody, it is only one line. Whoever presses it reads more, and after the first floor that they built it asks once by itself. It makes room for whatever the office shows (demo.css).
// And one small help for the first minute: whoever stays at the desk while the first question waits gets its card opened.
import { inHouse } from '../screens/looks.js'
const $ = id => document.getElementById(id)
export class Sign {
  constructor(stage) {
    Object.assign(this, { stage, el: $('madeup'), what: $('madeup-what'), card: $('madeup-card'), title: $('madeup-title').textContent, text: $('madeup-text').textContent, saw: false, told: false }); const { el, what, card } = this
    what.addEventListener('click', () => { this.open(card.hidden); if (!card.hidden) card.focus({ preventScroll: true }) }); $('madeup-on').addEventListener('click', () => this.open(false))
    // a press beside the card closes it (and does what it does there), and so does Back of the browser (way-back.js)
    addEventListener('pointerdown', e => { if (!card.hidden && !el.contains(e.target) && performance.now() - this.since > 700) this.open(false) }, true); stage.above = () => card.hidden ? [] : [['demo', () => this.open(false)]]
    // keys pressed on the sign are for the sign: the robot does not jump at each Space, and Esc closes only this
    for (const t of ['keydown', 'keyup']) addEventListener(t, e => { if (!el.contains(document.activeElement) || e.key === 'Tab') return; if (e.key === 'Escape' && !card.hidden) { if (t === 'keydown') this.open(false); e.stopImmediatePropagation(); e.preventDefault() } else if ([' ', 'Enter'].includes(e.key)) e.stopImmediatePropagation() }, true)
    const small = () => el.classList.add('is-small'); setTimeout(small, 20_000); stage.link?.on('event', e => { if (e.actor === stage.link.me) small() })
    setInterval(() => { if (this.screens?.side || this.screens?.waitCard?.shown) this.open(false); this.look(); this.help(); this.beside() }, 700)
  }
  // "Talk to Ben" comes out right of the round buttons. The sign is short while it is there, and a little longer: whoever walks along the desks sees no to and fro
  beside() {
    if (this.prompt) return; const p = this.prompt = document.querySelector('.prompt'); if (!p) return
    const see = () => { clearTimeout(this.wide); if (p.querySelector('.offer')) this.el.classList.add('is-tight'); else this.wide = setTimeout(() => this.el.classList.remove('is-tight'), 5000) }; new MutationObserver(see).observe(p, { childList: true }); see()
  }
  open(on, asks = false) {
    const { card, what, screens: s } = this; if (on === !card.hidden) return; if (on) { s?.waitCard?.hide(); s?.shut() } // (one card at a time)
    if (on) { $('madeup-title').textContent = asks ? 'Like it?' : this.title; $('madeup-text').textContent = asks ? card.dataset.asks : this.text }
    card.hidden = !on; this.since = performance.now(); /* (it may open by itself while somebody taps) */ what.setAttribute('aria-expanded', String(on)); if (!on && this.el.contains(document.activeElement)) $('view').focus({ preventScroll: true })
  }
  get screens() { return this.stage.office?.screens ?? null }
  // the show of the first build (in the Tower the first flight) is over, and nothing else goes on: now is the moment to ask. (It does not
  // take the keys: somebody may be walking.)
  get shows() { const { launch } = this.stage; return inHouse() ? !!launch?.film : launch?.state === 'space' }
  look() {
    if (this.told) return; if (this.shows) { this.saw = true; this.rest = 0; return }
    if (!this.saw || this.stage.launch?.film || document.hidden || this.screens?.moments?.now || this.screens?.side || document.body.classList.contains('in-room')) return; if ((this.rest = (this.rest ?? 0) + 1) < 20) return // (first one looks around up there, and hears what coins are for)
    this.told = true; this.open(true, true)
  }
  help() {
    const { game } = this.stage, { screens } = this; if (this.helped || !screens?.waitCard || !game || game.greet || game.mode !== 'me' || this.stage.blood?.busy) return; const { me } = game, l = screens.waitCard.list; this.from ??= { x: me.pos.x, z: me.pos.z, f: me.floor }
    if (screens.waitCard.shown || screens.side || me.mode === 'play' || me.car || me.floor !== this.from.f || Math.hypot(me.pos.x - this.from.x, me.pos.z - this.from.z) > 1.4) { this.helped = true; return }
    if (l.length && (this.waited = (this.waited ?? 0) + 1) >= 6) this.helped = screens.waitCard.offer(l[0].id)
  }
}
