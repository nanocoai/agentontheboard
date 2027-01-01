// SPDX-License-Identifier: Apache-2.0
// The eye goes near something, and stays there as long as its page is open beside it. Then it goes back to the floor.
//   closer.look('market', { c, turn, w, h, d })      closer.watch(dt) in every picture
import { calm } from './game.js'
const { PI, atan, max } = Math, AWAY = 9 // metres, through a long lens: so that it looks as it does in the room
export class Closer {
  constructor(stage) { Object.assign(this, { s: stage, page: null, t: 0 }) }
  /** page: the name of its page. c: its middle, turn: where its front looks to, side: from how far beside it one looks at it, down: and from how far above, w, h, d: how large it is. lift: on a phone, by how much of the picture it stands lower than its middle. */
  look(page, { c, turn = 0, side = 0.4, down = 0.25, lift = -0.1, w, h, d }) {
    const { eye, game, market } = this.s; if (game.mode !== 'me' || eye.mode !== 'floor' && !this.page || market?.on) return
    const low = innerWidth <= 640 /* on a phone only a strip over the page is free, with one's coins on it */, high = low ? max(1.2, h * 2.5) : max(2.4, h * 1.5), to = c.clone(); if (low) to.y += high * lift
    this.page = page; this.t = 0; eye.go('shot', { floor: eye.floor, long: calm() ? 0.9 : 1.5, shot: { floor: eye.floor, to, a: turn + side, b: down, r: AWAY, lens: atan(high / 2 / AWAY) * 360 / PI, wide: max(0.9, w * 1.3 / high), clear: 0.85 + d } })
  }
  // the page is closed: back to the floor. (Before the mirror, and in the film, the eye is somebody else's)
  watch(dt) {
    if (!this.page) return; this.t += dt; const { eye, office, market } = this.s; if (eye.mode !== 'shot' || market?.on) { this.page = null; return }
    if (this.t > 0.6 && !(office.screens?.stack ?? []).some(p => p.name === this.page)) { this.page = null; eye.pan0(); eye.go('floor', { floor: eye.floor }) }
  }
}
