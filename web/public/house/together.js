// SPDX-License-Identifier: Apache-2.0
// Together, in the house: one sees the others walk about, and all fly in the same second (office/together.js). Whoever walks in
// the Tower meanwhile, in another window, is here where the office says: at the desk, in a break. The film brings everybody back to
// their desks; the rocket itself is away for some minutes, and until it lands on its pad again one can go and look at the crew.
import { Together as Live } from '../office/together.js'
const HOUSE = 2000
export class Together extends Live {
  get base() { return HOUSE }
  press() { if (this.state?.phase !== 'join') return super.press(); const { launch } = this.stage; launch.begin(['climb', 'orbit'], this.up.crew); launch.white = 0.6; return true }
  update(dt) { super.update(dt); const { launch } = this.stage; if (launch.film || this.going && !this.going.flew || launch.comes !== undefined) return; const away = !!this.up && this.state?.phase !== 'ready'; if (away !== launch.away) launch.leave(away, this.saw); this.saw = true }
  hear(m) {
    const { people } = this.stage, { staff } = people; if (m.on !== false && Math.floor((m.n || 0) / 1000) * 1000 !== HOUSE) m = { person: m.person, on: false }; if (m.n) m = { ...m, n: m.n % 1000 }
    const p = staff.by.get(m.person); staff.steer(m); if (p && m.do === 'smack' && m.to) this.hit(p, m.to); if (p && m.do === 'wave' && m.to === this.link.me) this.waved(p)
  }
  // (one's own robot goes on while one looks at the whole house: the others see that too)
  say(dt) {
    this.since += dt; if (this.since < 0.125) return; const { game, launch } = this.stage, { me } = game, { link } = this; if (launch.film || game.tv?.on || !link.walking || link.state !== 'live') return
    const r = v => Math.round(v * 100) / 100, m = me.mode, up = m === 'trip' && me.trip.leg === 'ride', what = me.busy > 0 && me.act ? me.act : up ? 'ride' : m === 'sit' ? 'sit' : me.speed > 3.4 ? 'run' : me.speed > 0.35 && (m === 'trip' || me.real > 0.15) ? 'walk' : 'stand', { pos } = me, y = pos.y + (m === 'sit' ? me.chair.at.y - me.floor * this.stage.house.rise : me.up + me.jump), step = { f: Math.max(0, Math.round(me.floor)), p: [r(pos.x), r(y), r(pos.z), r(me.turn)], do: what, n: HOUSE + (what === 'sit' && me.chair.how === 'type' ? 2 : 0) }, key = JSON.stringify(step); if (key === this.last) return; this.last = key; this.since = 0; link.step(step)
  }
}
