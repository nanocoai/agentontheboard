// SPDX-License-Identifier: Apache-2.0
// Who waits: the hourglass over the head of whoever stands at your desk, and over the desk of a colleague somebody else waits for.
// Its sand runs as the time runs; when the time is over it is red, shakes and costs points.
import * as T from 'three/webgpu'
import { Fn, attribute, dot, float, mix, normalize, positionWorld, pow, sin, smoothstep, step, varying, vec3 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { MOVES } from '../engine/light.js'
import { bench } from './kit.js'
import { paints } from './pieces.js'
import { FH } from './plan.js'
import { MIRROR, Many, corners } from './tower.js'
const { sin: S, cos: C, max, min, PI, hypot, exp } = Math, MOST = 40, HIGH = 0.5
// the inside of the glass: how wide at the height y (-1 to 1)
const wide = y => { const a = Math.abs(y); return 0.05 + 0.62 * Math.sin(min(1, a * 1.12) * PI / 2) ** 1.5 * (a > 0.86 ? Math.sqrt(max(0, 1 - ((a - 0.86) / 0.16) ** 2)) * 0.35 + 0.65 : 1) }
export class Queue {
  constructor(stage) {
    this.stage = stage; const { tower } = stage, { stuff } = tower, thing = f => { const k = bench({ level: 1, seed: 6 }); f(k, paints(k)); return corners(k.S, null, 1, 0) }, turn = (k, r, y0, y1, paint, n = 22, m = 18) => k.sheet((u, v) => { const y = y0 + (y1 - y0) * u, q = wide(y) * r, a = v * PI * 2; return [C(a) * q, y * HIGH * 0.86, S(a) * q] }, n, m, paint, { wrapV: true, keep: true, uv: () => [0.5, 0.5] })
    const frame = thing((k, p) => { for (const y of [-1, 1]) k.at({ p: [0, y * HIGH, 0] }, () => { k.at({ p: [0, y > 0 ? 0.045 : 0, 0] }, () => k.plate(k.circle(0.4, 26), 0.045, p.brass, { soft: 0.012, rings: 1 })) }); for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2 + 0.4, q = [C(a) * 0.35, 0, S(a) * 0.35]; k.rod([q[0], -HIGH, q[2]], [q[0], HIGH, q[2]], 0.022, p.brass, 8) } })
    const bulb = thing((k, p) => turn(k, 0.49, -1, 1, p.brass, 30, 20)), sand = thing((k, p) => { turn(k, 0.455, -0.99, 0.99, p.brass, 34, 18); k.rod([0, -HIGH * 0.8, 0], [0, 0, 0], 0.012, p.brass, 6) })
    this.time = uniform(0); const add = (shape, m, order = 0) => { const q = new Many(shape, m, MOST, 'hourglass'); q.mesh.renderOrder = order; q.mesh.layers.enable(MOVES); q.mesh.layers.enable(MIRROR); tower.group.add(q.mesh); return q }; this.parts = [add(frame, stuff.thing), add(sand, this.sand()), add(bulb, stuff.bell, 7)]; this.records = Array.from({ length: MOST }, () => new Float32Array(16)); this.list = []; this.t = 0
  }
  // at2.w: how much has run through
  sand() {
    const { tower } = this.stage, m = new T.NodeMaterial(), v = tower.common(m, attribute('normal', 'vec4').xyz, 'thing'), y = varying(attribute('position', 'vec3').y.div(HIGH * 0.86)), how = varying(attribute('at2', 'vec4')); m.side = T.DoubleSide
    m.fragmentNode = Fn(() => { const gone = how.w, top = pow(gone.oneMinus().max(0), 0.62).mul(0.86), low = pow(gone, 0.62).mul(0.9).sub(1), r = positionWorld.x.add(positionWorld.z), thin = step(attribute('position', 'vec3').xz.length(), 0.014); y.greaterThan(top).or(y.lessThan(0).and(y.greaterThan(low)).and(varying(thin).lessThan(0.5))).or(varying(thin).greaterThan(0.5).and(gone.greaterThan(0.985))).discard(); const N = normalize(v.N), nv = dot(N, v.V()).abs(), grain = sin(r.mul(900)).mul(sin(y.mul(700).add(this.time.mul(9)))).mul(0.12).add(1), c = how.rgb.mul(nv.mul(0.75).add(0.45)).mul(grain).mul(1.5); void float; void mix; void smoothstep; void vec3; return tower.finish(c, positionWorld) })(); return m
  }
  // what hangs in the air now. at: a point; high: how big; share: 0 to 1; late
  put(at, floor, size, share, late, seed = 0) { if (this.list.length < MOST) this.list.push({ x: at.x, y: at.y, z: at.z, floor, size, share, late, seed }) }
  update(dt) {
    this.t += dt; this.time.value = this.t; const { stage, records, parts, list } = this, { tower, people, names, game } = stage; for (const p of parts) p.begin(); const show = game.mode === 'me' && !stage.launch.film && !people.hidden
    if (show) {
      const { staff } = people; if (staff) for (const q of staff.queue) { const { p } = q; if (p.trip && p.how === 'fly') continue; const w = q.waits[0], at = names.top(p, this.v ??= new T.Vector3()); at.y += (p.tag ? p.over : 0.1) + 0.27; this.put(at, p.floor, 0.4, w.cost.share, w.cost.late, q.k) }
      for (const o of this.more ?? []) { const p = staff?.by.get(o.to); if (!p || p.trip || Math.abs(p.floor - game.me.floor) > 1) continue; const at = names.top(p, this.v ??= new T.Vector3()); at.y += (p.tag ? p.over : 0.1) + 0.2; this.put(at, p.floor, 0.24, o.cost.share, o.cost.late, 3) }
    }
    list.forEach((q, i) => {
      const r = records[i], t = this.t + q.seed * 1.7, shake = q.late ? S(t * 31) * 0.05 * max(0, S(t * 2.1)) : 0, turn = t * 0.9, tilt = S(t * 1.6) * 0.07 + shake, a = turn / 2, b = tilt / 2, y = q.y + q.size * HIGH + S(t * 1.8) * 0.02, al = Math.atan2(-q.z, -q.x), room = hypot(q.x, q.z) > 6.4 ? game.me.room(min(q.floor, tower.floors), al) : null
      // turned round itself, then leaning a little
      r.set([q.x, y, q.z, q.size, S(b) * C(a), C(b) * S(a), S(b) * S(a), C(b) * C(a), ...(q.late ? [1.75, 0.2, 0.12] : [1.55, 0.92, 0.26]), q.late ? 1 : max(0.02, min(0.98, q.share)), room ? room.A : 0, room ? room.data[8] : PI, q.floor * FH, room ? room.data[11] : tower.hall]); for (const p of parts) p.add(r, i)
    }); list.length = 0; for (const p of parts) p.end(Math.floor(this.t * 120))
  }
}
export { exp }
