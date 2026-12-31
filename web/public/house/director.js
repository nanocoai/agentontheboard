// SPDX-License-Identifier: Apache-2.0
// What one sees in the house when something happened at work (office/director.js says what, here is where). Work that earned points
// is a warm light: seen from outside it flies from the desk out of the open front, up along the house and onto the pile on the roof,
// where it is a plank. (Whoever looks into a floor sees planks fly to the bar: screens/hud.js.)
import * as T from 'three/webgpu'
import { banter, joined } from '../link/who.js'
import { inBlood } from '../link/written.js'
import { Director as Show } from '../office/director.js'
import { MID } from '../office/plan.js'
import { Z1 } from './plan.js'
const { max, min, floor } = Math, FUEL = ['#ffb340', '#ff8a4a', '#ffc97a', '#ffe08a']
export class Director extends Show {
  constructor(stage, link) { super(stage, link); link.on('feed', n => { if (n.has('waits') || n.has('full')) this.asked() }); this.asked() }
  // Somebody waits for a yes to work that is written in Blood: what is needed for it comes now, so that it is here when somebody says yes (main.js, LATER). Not where one looks at people from outside (they did not ask for it), nor in an office without jokes
  get fun() { const { feed } = this.link; return joined(feed) && banter(feed) }
  asked() { const { feed } = this.link; if (!this.red && this.fun) this.red = (feed.waits ?? []).some(w => inBlood({ title: w.subject?.title, redacted: w.subject?.redacted })) }
  // it was merged. (Is the rest not here yet, they wait where they are until it is)
  bleeds(e) { const { stage } = this, p = this.robot(e.actor); if (!p || !this.fun) return; this.red = true; const { staff } = stage.people, waits = !p.you && !p.remote && !stage.blood; if (waits && !p.sits) { p.visit = { key: `red ${this.t}`, visit: this.link.me, errand: true, place: stage.house.byFloor[p.floor]?.[0], x: p.at.x, z: p.at.z + MID, turn: p.turn, clip: 'idle', speed: 1, mood: 'proud' }; if (p.visit.place) staff.aim(p); else p.visit = null }
    const go = left => { if (stage.blood && (this.sees(p) ? stage.blood.begins(p) : stage.blood.left(p))) return; if (!stage.blood && left > 0) stage.smacks.after(0.2, () => go(left - 1)); else if (waits) staff.back(p) }; stage.smacks.after(0.3, () => go(30)) }
  sees(p) { const { game, launch, eye, house } = this.stage; if (!p || launch.film || game.opens) return false; const f = p.you ? game.me.floor : p.floor; return game.mode === 'me' ? f === eye.floor : !!house.looks[f] }
  /** How many points of the screen a metre has: far away the lights are bigger, else one would not see them. */
  get big() { return max(1, 46 / this.stage.eye.fine) }
  over(p, out = this.b) { const o = super.over(p, out); if (!p.robot) o.y += this.stage.house.raised(p.lift ?? p.floor); return o }
  fly(from, { n = 1, xp = 4, then = null }) {
    const { bits, tank, noise, house, game } = this.stage, { big } = this, out = new T.Vector3(from.x + (5 - from.x) * 0.25, from.y + 1.0, Z1 + 1.6), to = tank.mouth(new T.Vector3()), top = new T.Vector3(to.x - 0.5, to.y + 3.2, Z1 - 0.5), whole = game.mode !== 'me', way = new T.CatmullRomCurve3([from, out, top, to], false, 'centripetal')
    // one bow: out of the front, up, and down onto the pile
    for (let i = 0; i < n; i++) bits.later.push({ wait: i * 0.18, make: () => bits.fly({ kind: 'spark', size: 0.12 * big, solid: 1.25 + min(1, xp / 25), side: 0.3, trail: FUEL[floor(xp) % 4], colours: FUEL, from, to, way, long: whole ? 2.3 : 1.8, then: () => { tank.pulse(0, 0.3 + min(1, xp / 12)); bits.burst({ at: to, kind: 'spark', n: 10, fast: 1.4, up: 1.2, long: 0.7, colours: FUEL, size: 0.05 * big }); if (whole || this.stage.eye.floor >= house.n) noise?.plop?.(to, xp, false, i); if (i === n - 1) then?.() } }) })
  }
  capsule(p, xp, near) {
    const { tank, game } = this.stage, set = () => { const n = this.link.feed.flight; if (n) tank.set(n.goal ? n.fuel / n.goal : 0) }; if (!tank.shown) return; if (!near || !p || game.mode === 'me' && !game.tv?.on) { tank.pulse(0, 0.3); set(); return } this.flying++; this.fly(this.over(p).clone(), { n: min(4, 1 + floor(xp / 6)), xp, then: () => { this.flying--; set() } }); this.stage.noise?.whizz?.(p.at)
  }
  show(e) { if (e.kind === 'merged' && inBlood(e.subject)) this.bleeds(e); if (e.kind === 'donation') { const p = this.robot(e.actor); if (p && this.sees(p)) this.fly(this.over(p).clone(), { n: 4, xp: 3 }); return } super.show(e) }
}
