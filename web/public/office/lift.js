// The glass lift in the middle of the tower: it goes where it is asked to, softly, and stops level with the floor.
import * as T from 'three/webgpu'
import { MOVES } from '../engine/light.js'
import { bench } from './kit.js'
import { paints } from './pieces.js'
import { FH } from './plan.js'
import { cabin } from './rooms3.js'
import { MIRROR, Many, corners } from './tower.js'
export class Lift {
  constructor(tower, floor) {
    this.tower = tower; this.y = floor * FH; this.v = 0; this.to = floor; this.turn = 0; this.record = new Float32Array([0, this.y, 0, 1, 0, 0, 0, 1, 0.6, 0.5, 0.4, 1, 0, Math.PI, this.y, tower.hall])
    const k = bench({ level: 0, seed: 9 }), g = bench({ level: 0, seed: 9 }); cabin(k, paints(k)); for (let i = 0; i < 24; i++) { const a = [i / 24, (i + 1) / 24].map(t => t * Math.PI * 2); g.sheet((u, v) => { const t = a[0] + (a[1] - a[0]) * u; return [Math.sin(t) * 0.955, 0.03 + 2.32 * v, Math.cos(t) * 0.955] }, 1, 1, g.P('plain', [0.5, 0.5, 0.5]), { uv: () => [0.5, 0.5] }) }
    this.body = new Many(corners(k.S, null, 1, 0), tower.stuff.thing, 1, 'lift'); this.glass = new Many(corners(g.S, null, 1, 0), tower.stuff.bell, 1, 'lift glass'); this.body.mesh.castShadow = true; this.body.mesh.layers.enable(MOVES); this.body.mesh.layers.enable(MIRROR); this.glass.mesh.renderOrder = 7; tower.group.add(this.body.mesh, this.glass.mesh); this.update(0)
  }
  // is it standing still at this floor?
  here(f) { return this.v === 0 && Math.abs(this.y - f * FH) < 0.01 }
  // up: -1 to 1, held. Without it the lift glides to the floor it was sent to.
  update(dt, up = 0) {
    const top = this.tower.floors * FH; // the last stop is the garden on the roof
     if (up) { this.to = null; this.v += (up * 9 - this.v) * (1 - Math.exp(-dt * 1.6)) } else { this.to ??= Math.max(0, Math.min(this.tower.floors, Math.round((this.y + this.v * 0.5) / FH))); const d = this.to * FH - this.y, l = Math.abs(d), want = Math.sign(d) * Math.min(Math.sqrt(2 * 3.6 * l), 9 + l * 0.12), pull = (want - this.v) * (1 - Math.exp(-dt * 9)), most = 9 * dt; this.v += Math.abs(want) < Math.abs(this.v) ? pull : Math.max(-most, Math.min(most, pull)); if (l < 0.014 && Math.abs(this.v) < 0.6) { this.y = this.to * FH; this.v = 0 } }
    this.y = Math.max(0, Math.min(top, this.y + this.v * dt)); if ((this.y === 0 || this.y === top) && this.to === null) this.v = 0; const j = this.tower.stage.launch?.rattle ?? 0, w = this.clock = (this.clock ?? 0) + dt; this.record[0] = Math.sin(w * 47) * 0.012 * j; this.record[2] = Math.sin(w * 39 + 1) * 0.012 * j; this.record[1] = this.y + Math.sin(w * 53) * 0.006 * j; this.record[14] = Math.round(this.y / FH) * FH; for (const m of [this.body, this.glass]) { m.begin(); if (!this.away) m.add(this.record, 1); m.end(Math.round(this.y * 2000) + (j > 0.01 ? w : 0)) }
  }
}
export { T }
