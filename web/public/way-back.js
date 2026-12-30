// SPDX-License-Identifier: Apache-2.0
// Back of the browser (on Android a swipe from the edge) does what Escape does: what is open closes, one leaves the room, one goes from the floor to the whole house. Only
// then it leaves the page. For that each of these layers has one entry in the history of this tab; the address stays as it is.
//   layers(stage)             what is open now, the outermost first: [its name, how it closes]. (stage.above: what else the page has on top of it, as the demo its card)
//   new Back(stage).start()   from now on there are as many entries as layers (opening.js)
// An entry comes only when the visitor has touched something: whoever just had a look leaves with one press, and browsers jump over entries that a page made all by itself.
const KEY = 'office-layers', EVERY = 250, SOON = 40, PATIENCE = 1200 // milliseconds
export function layers(s) {
  const { game, launch, office } = s, q = office?.screens, l = []; if (!game || !q || q.tv) return l; const { ui, moments, itemCard, waitCard } = q, { me } = game
  if (game.mode === 'me') l.push(['floor', () => game.whole()])
  if (me?.mode === 'play' && me.how?.leave) l.push(['game', () => me.how.leave()])
  if (ui?.homes.on && !ui.leaving) { l.push(['room', () => ui.exit()]); if (ui.furnishing) l.push(['shelf', () => { if (ui.hand.held) ui.hand.cancel(); ui.furnish(false) }]) }
  if (itemCard?.held) l.push(['thing', () => itemCard.letGo()])
  for (const p of q.stack) l.push([p.name, () => q.back()])
  if (waitCard?.shown) l.push(['question', () => waitCard.hide()])
  l.push(...s.above?.() ?? [])
  if (launch?.film) l.push(['film', () => launch.skip()]); else if (moments?.now?.act) l.push(['moment', () => moments.skip()]) // (a card with a button in the middle; mere words go by themselves)
  return l
}
export class Back {
  constructor(stage, win = window) { Object.assign(this, { stage, win, at: win.history.state?.[KEY] ?? 0, goes: 0, tries: 0 }) }
  start() {
    const { win } = this, look = () => this.look(); win.addEventListener('popstate', e => this.went(e.state?.[KEY] ?? 0)); for (const t of ['pointerdown', 'keydown']) win.addEventListener(t, () => { this.touched = true }, true); for (const t of ['click', 'keyup']) win.addEventListener(t, () => setTimeout(look, SOON), true)
    this.timer = setInterval(look, EVERY); return this
  }
  get awake() { return this.win.navigator?.userActivation?.hasBeenActive ?? !!this.touched }
  /** As many entries as layers: more when something opened, fewer when it was closed another way (its cross, Escape, a tap beside it). */
  look() {
    const { history } = this.win, n = layers(this.stage).length, now = performance.now(); if (this.goes && now - this.goes < PATIENCE) return; this.goes = 0
    if (n > this.at) { if (this.awake) try { while (this.at < n) { history.pushState({ ...history.state, [KEY]: this.at + 1 }, ''); this.at++ } } catch { /* a browser that has seen enough of them for now: the next look tries again */ } }
    else if (n < this.at) { if (++this.tries > 3) { history.replaceState({ ...history.state, [KEY]: n }, ''); this.at = n; return } this.goes = now; history.go(n - this.at) } else this.tries = 0
  }
  /** The browser went to the entry of n layers. Was it the visitor, then what is open above it closes, the newest first. */
  went(n) {
    const mine = this.goes, was = this.at; this.goes = 0; this.at = n; if (mine || n >= was) return
    for (let l = layers(this.stage); l.length > n;) { l.at(-1)[1](); const now = layers(this.stage); if (now.length >= l.length) break; l = now }
  }
}
