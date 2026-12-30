// SPDX-License-Identifier: Apache-2.0
// The light of a room as its shaders see it. The numbers come from the worker beside the page; each new picture of the light comes in softly over the
// one before it (two places, the `hours` of engine/light.js, take turns), so one can push a sofa about and the light follows.
import * as T from 'three/webgpu'
import { mix, step, texture, vec2 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { Light } from '../engine/light.js'
import { phone } from '../engine/load.js'
const half = (Kind, data, ...size) => Object.assign(new Kind(data, ...size), { format: T.RGBAFormat, type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1, generateMipmaps: false, needsUpdate: true })
export class RoomLight extends Light {
  // size: { wide, deep, high, walls }
  constructor({ wide, deep, high, walls = true }) {
    const reach = Math.hypot(wide, deep) * 0.62; super({ beams: true, box: true, blobs: true, reach, deep: 60, bias: reach / 9 }); this.size = { wide, deep, high, walls }; this.box = [new T.Vector3(0, 0, 0), new T.Vector3(wide, high, deep)]; this.centre = new T.Vector3(wide * 0.5, 1.3, deep * 0.55)
    const big = wide * deep > 60, make = this.make = { wide, deep, high, walls, texel: big ? 0.14 : 0.1, step: big ? 0.5 : 0.4, rays: phone ? 40 : big ? 48 : 64, air: phone ? 64 : 96 }
    // the same numbers as in the worker (trace.js): how large the two pictures are
    const n = v => Math.round(v), a = [n(wide / make.texel), n(deep / make.texel), Math.ceil(high / make.texel - 1e-6)], w = a[0] + a[1], h = Math.max(a[1] + a[2], a[2]), m = [wide, high, deep].map(l => Math.max(2, n(l / make.step))), steps = [wide, high, deep].map((l, i) => l / m[i])
    Object.assign(this, { cut: a, w, h, m }); const slot = () => ({ map: half(T.DataTexture, new Uint16Array(w * h * 4), w, h), air: half(T.Data3DTexture, new Uint16Array(m[0] * m[1] * 6 * m[2] * 4), m[0], m[1] * 6, m[2]), gain: uniform(1), grid: { n: m, from: steps.map(s => s / 2), step: steps } })
    this.hours = [slot(), slot()]; this.weights = [uniform(1), uniform(0)]; this.now_ = 0; this.jobs = 0; this.busy = false; this.next = null; this.came = 0; this.first = new Promise(r => { this.arrived = r })
    this.worker = new Worker(new URL('./light-worker.js', import.meta.url), { type: 'module' }); this.worker.onmessage = ({ data }) => this.take(data); this.worker.onerror = e => { console.warn('home light:', e.message); this.arrived() }; this.send({ make })
  }
  // what has changed: { hour, things, lamps, times, few }. While the worker is busy the newest of each waits; older ones are never worked out
  send(what) { this.next = { ...this.next, ...what }; if (!this.busy) this.go() }
  go() { const job = this.next; if (!job || (this.came === 0 && !job.hour)) return; this.next = null; this.busy = true; this.worker.postMessage({ n: ++this.jobs, ...job }) }
  take(d) {
    // (a picture that is still coming in is finished first: the place it leaves is the one for the new light)
    if (this.came && this.turn > 0.02 && this.turn < 0.98) { this.held = d; return } this.held = null; const to = this.came ? 1 - this.now_ : 0, s = this.hours[to]
    s.map.image.data.set(d.map); s.map.needsUpdate = true; s.air.image.data.set(d.air); s.air.needsUpdate = true; this.now_ = to; this.turn = this.came ? 0 : 1; if (!this.came++) { this.weights[to].value = 1; this.weights[1 - to].value = 0 } this.busy = false; this.ms = d.ms; this.arrived(); this.fresh = true; this.go()
  }
  // in every picture
  run(dt) { if (this.turn < 1) { this.turn = Math.min(1, this.turn + dt / 0.22); const k = this.turn * this.turn * (3 - 2 * this.turn); this.weights[this.now_].value = k; this.weights[1 - this.now_].value = 1 - k } if (this.held && this.turn >= 0.98) this.take(this.held) }
  // light on the floor (side 0), the back wall (1) and the left one (2) at a place in the room
  flat(P, side) {
    const { cut: a, w, h, size } = this, pick = (u, v, [x, y, nx, ny]) => vec2(u.mul(nx).clamp(0.5, nx - 0.5).add(x).div(w), v.mul(ny).clamp(0.5, ny - 0.5).add(y).div(h)), at = [pick(P.x.div(size.wide), P.z.div(size.deep), [0, 0, a[0], a[1]]), pick(P.x.div(size.wide), P.y.div(size.high), [0, a[1], a[0], a[2]]), pick(P.z.div(size.deep), P.y.div(size.high), [a[0], 0, a[1], a[2]])]
    const uv = mix(mix(at[0], at[1], step(0.5, side)), at[2], step(1.5, side)); return this.hours.map((s, i) => { const c = texture(s.map, uv).level(0).rgb; return c.mul(c).mul(this.weights[i]) }).reduce((x, y) => x.add(y)).mul(this.fill)
  }
  free() { super.free(); this.worker.terminate(); for (const s of this.hours) { s.map.dispose(); s.air.dispose() } }
}
