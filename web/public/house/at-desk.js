// SPDX-License-Identifier: Apache-2.0
// While I build the desk of an agent of mine (screens/for-agent.js) the eye stands before it, and the agent sits there: whoever is on a break comes
// back for this. Afterwards one sees again what one saw before. (main.js: it comes with the first page of this kind)
import * as T from 'three/webgpu'
import { Closer } from './closer.js'
import { DESKS, RISE } from './plan.js'
// From the side: there the face is between the screen and the things on the desk, also behind the two widest screens of the shop.
const DESK = { side: 0.8, down: 0.33, lift: 0.24 /* (the list is low there: shop.js) */, w: 2.5, h: 1.55, d: 1.2 }, C = new T.Vector3(0.1, 0.92, -0.3) // with what stands on it and beside it; its middle as seen from the middle of the desk (metres)
export class AtDesk {
  constructor(s) { Object.assign(this, { s, id: null, was: null }); s.closer ??= new Closer(s); s.items.bring() }
  /** The agent that the open page is about */
  get asks() { return this.s.office.screens?.stack.find(p => p.mate)?.mate ?? null }
  update() {
    const { s } = this, { closer, eye, game, launch, market, people: { staff } } = s, id = this.asks; if (id === this.id || launch.film || id && market.on) return
    const before = this.id; this.id = staff.wanted = id; for (const k of [before, id]) { const p = staff.by.get(k); if (p) staff.aim(p) }
    if (id) { this.was ??= { house: game.mode !== 'me' && !game.opens /* (whoever comes by a link, ?desk=beep, was on the way in) */, floor: eye.floor }; const q = staff.plan.seats.get(id); if (q) this.look(q); return }
    // (when I look at myself in the mirror now, the eye is there: corner.js)
    const { was } = this; this.was = null; if (!closer.page || market.on) return; closer.page = null; eye.pan0(); if (was.house) game.whole(); else if (was.floor !== eye.floor) game.go(was.floor, { bring: false }); else eye.go('floor', { floor: was.floor })
  }
  look({ f, i }) { const { closer, eye, game } = this.s, d = DESKS[i]; if (game.mode !== 'me' || eye.floor !== f || !['floor', 'shot'].includes(eye.mode)) game.go(f, { bring: false }); closer.look('market', { ...DESK, c: new T.Vector3(d.x, f * RISE, d.z).add(C) }) }
}
