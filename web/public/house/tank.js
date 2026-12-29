// SPDX-License-Identifier: Apache-2.0
// The fuel, in the house: the glass in the rocket on the roof. Work that is done fills it (the office counts); when it is full,
// everybody flies. The same words as office/tank.js, without a pipe.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { pill } from '../office/labels.js'
import { num } from '../screens/words.js'
import { BUTTON, SHIP } from './moves.js'
const { exp, max, min, round } = Math
// a soft round light: (g, w, h) as a sign is painted (office/labels.js)
const glow = (g, w, h) => { const r = h / 2, c = g.createRadialGradient(w / 2, r, 0, w / 2, r, r); for (const [at, a] of [[0, 1], [0.2, 0.72], [0.45, 0.3], [0.7, 0.09], [1, 0]]) c.addColorStop(at, `rgba(255,58,30,${a})`); g.fillStyle = c; g.fillRect(w / 2 - r, 0, h, h); return h / w }
export class Tank {
  constructor(stage) { Object.assign(this, { stage, F: stage.house.n, shown: false, litres: null, want: 0, now: 0, v: 0 }); this.at = new T.Vector3() }
  set(share, { now = false } = {}) { this.want = max(0, min(1, share)); if (now) { this.now = this.want; this.v = 0 } }
  /** Something came in: the fuel jumps a little. */
  pulse(_, force = 1) { this.v += 0.12 * force }
  get full() { const l = this.litres; return this.now > 0.997 && (!l || l[0] >= l[1]) } // (a big tank looks full a few litres too early)
  /** The middle of the glass, where it stands now. */
  mouth(out = this.at) { const { house } = this.stage; return out.set(SHIP.x, house.y(house.n) + SHIP.y + SHIP.glass, SHIP.z) }
  update(dt) {
    const d = this.want - this.now; this.v += (d * 26 - this.v * 7.5) * dt; this.now = max(0, min(1, this.now + this.v * dt)); const { stage, litres } = this, { ship, names, game, launch, eye, house } = stage; if (launch.film || launch.away) return; ship.fuel(this.shown ? this.now : 0)
    // how much is in it, beside the glass: on the roof, and in the picture of the whole house when it is full
    const near = game.mode === 'me' && eye.floor >= house.n && eye.k > 0.7 && eye.in < 0.6, far = game.mode === 'tower' && this.full && house.seen?.includes(house.n), on = this.shown && litres && (near || far); this.much = max(0, min(1, (this.much ?? 0) + (on ? dt : -dt) * 4)); if (this.much <= 0 || !litres) return
    const at = this.mouth(), px = 1 / eye.fine, evening = names.hour === 'evening', text = this.full ? 'Full! Press the red button' : `${num(round(litres[0]))} of ${num(litres[1])} litres`; names.labels.put({ key: `fuel ${evening} ${text}`, draw: pill({ text, dot: this.full ? '#ff5a4a' : '#ffa62b', ink: evening ? '#fff4e2' : '#3a3128', paper: evening ? 'rgba(48,38,30,.86)' : 'rgba(255,252,246,.93)', line: 'rgba(96,74,46,.2)' }), x: at.x, y: at.y, z: at.z, high: (phone ? 26 : 30) * px, side: -(text.length * 4 + 46) * px, up: 0, alpha: this.much, front: 2 })
    // the red button glows: it wants to be pressed
    if (this.full) names.labels.put({ key: 'the glow of the button', draw: glow, x: BUTTON.x, y: house.y(house.n) + BUTTON.y + BUTTON.cap + 0.04, z: BUTTON.z, high: 0.8, alpha: this.much * (evening ? 0.36 : 0.12) * (0.45 + house.lit.value * 0.5), front: 0.12 }); void exp
  }
}
