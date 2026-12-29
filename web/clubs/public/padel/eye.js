// SPDX-License-Identifier: Apache-2.0
// Where the eye is while a ball is in play: behind the player, a little to the side; it leans into every hit.
import * as T from 'three/webgpu'
import { clamp, smooth } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { exp, max, min, sin } = Math, near = (a, b, k, dt) => a + (b - a) * (1 - exp(-dt * k))
export const eyes = {
  // where that is when nothing else happens
  behindMe(out = {}) { const m = this.match, y = m.you, b = m.ball, c = this.cam, tall = this.view.camera.aspect < 0.8, wide = this.view.camera.aspect > 2.05; out.at = tall ? V(c.x * 0.8, 8.6, 18.4 + c.z) : V(c.x, 5.0 - c.z * 0.1, 15.9 + c.z); out.to = tall ? V(c.x * 0.66, 0.4, -0.6) : V(c.x * 0.7, 1.12, -2.4); out.fov = tall ? 62 : wide ? 37 : 41; if (this.aloft) { out.to.y += tall ? 0.6 : 0.75; out.fov += tall ? 3 : 5 } return out },
  // the story may take the eye, the whale may; and when nobody plays, the place says where it stands (place.js)
  eye(real, input) {
    const { still } = this.place; if (still) { const c = this.cam; c.shake = c.lean = c.push = 0; c.kick.set(0, 0, 0) } // less motion: nothing shakes, and no hit pulls the eye along
    if (!this.on) { if (this.watching) return this.watching.tv.look(real, this.view); if (!this.story.film || !this.story.eye(real, this.view, null)) this.place.look(real, this.view); return }
    const v = this.view, c = this.cam, m = this.match, y = m.you, b = m.ball, k = real || 1, q = this.two ? m.players.find(p => p.i === 1) : null, x = q ? (y.x + q.x) / 2 : y.x, z = q ? max(y.z, q.z) : y.z // with two at this screen it looks after the one who stands further back
    c.x = near(c.x, x * 0.4 + clamp(b.x, -5, 5) * 0.2, 2.6, k); c.z = near(c.z, clamp(z - 6.6, -3, 3) * (z > 6.6 ? 0.6 : 0.32), z > 8 ? 3.4 : 2, k); if (still && v.camera.aspect >= 0.8) { c.x = 0; c.z = 1.5 } /* it stands where it sees every corner; on an upright phone it has to come along */ c.lean = near(c.lean, 0, 6, real); c.kick.multiplyScalar(exp(-real * 8)); c.shake = near(c.shake, 0, 7, real)
    const h = this.behindMe(); if (this.story.eye(real, v, h)) return
    const w = this.wild.eye(h); if (w) { v.at.copy(w.at).addScaledVector(c.kick, 0.3); v.to.copy(w.to); v.at.x += sin(this.time0 * 71) * c.shake; v.at.y += sin(this.time0 * 83 + 1) * c.shake; v.fov = v.camera.aspect < 0.8 ? w.fov * 1.4 : w.fov; v.roll = w.roll; c.roll = 0; v.go(real, 0); return }
    const t = this.time0, on = this.great > 0 && !still; c.push = near(c.push, on ? c.far : 0, on ? 11 : 3.6, real); if (on) c.pushTo.lerp(this.orbs[b.id].mesh.position, 1 - exp(-real * 3.2)); if (c.push > 0.002) { const u = smooth(0, 1, c.push); h.at.lerp(c.pushAt, u); h.to.lerp(c.pushTo, u); h.fov += u * 3 }
    v.at.copy(h.at).add(c.kick); v.to.copy(h.to).addScaledVector(c.kick, 0.4); v.at.x += sin(t * 71) * c.shake; v.at.y += sin(t * 83 + 1) * c.shake; v.fov = h.fov - c.lean; c.roll = near(c.roll ?? 0, -(y.vx ?? 0) * 0.0016, 4, real); v.roll = still ? 0 : c.roll - this.wild.tip; v.go(real, 0)
  }
}
