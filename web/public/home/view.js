// SPDX-License-Identifier: Apache-2.0
// The eye on a room: one looks into it from the front and a little from the right, as into a box. Drag turns it, the wheel (or two fingers) goes nearer.
// Whatever covers a side of the page (a panel, the shelf) is told to it, and the room moves into what is free.
import * as T from 'three/webgpu'
const { cos, max, min, PI, sin, tan, exp, hypot } = Math, clamp = (x, a, b) => max(a, min(b, x)), HOME = { a: 0.56, b: 0.44 }
export class View {
  constructor({ wide, deep, high }, { a = HOME.a, b = HOME.b, fov = 24 } = {}) {
    if (innerHeight > innerWidth * 1.2) b = 0.62 // (a phone that stands: more from above, so that a thumb has more floor)
    Object.assign(this, { size: { wide, deep, high }, a, b, near: 0, home: { a, b }, look: new T.Vector3(wide / 2, 0, deep / 2) }); this.camera = new T.PerspectiveCamera(fov, innerWidth / innerHeight, 0.3, 320); this.free = { top: 0.1, bottom: 0.12, left: 0.02, right: 0.02 }; this.is = { a, b, near: 0, x: wide / 2, y: high * 0.3, z: deep / 2, far: 30 }; this.to = null; this.cut()
  }
  // from how far away all corners of the room are in the free part of the page
  reach(a, b) {
    const { wide, deep, high } = this.size, { camera, free } = this, t = tan(camera.fov * PI / 360), k = innerWidth / innerHeight, X = [cos(a), 0, -sin(a)], Z = [sin(a) * cos(b), sin(b), cos(a) * cos(b)], Y = [-sin(a) * sin(b), cos(b), -cos(a) * sin(b)], w = max(0.2, 1 - free.left - free.right), h = max(0.2, 1 - free.top - free.bottom), top = min(high, 3.4), c = [wide / 2, top * 0.4, deep / 2], T_ = [t * k * w, t * h]
    const pts = [0, wide].flatMap(x => [0, deep].flatMap(z => [-0.25, x === wide && z === deep ? 0.6 : top].map(y => [x - c[0], y - c[1], z - c[2]]))), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; let far = 4; [X, Y].forEach((axis, i) => { const l = pts.map(p => dot(p, axis) + T_[i] * dot(p, Z)), r = pts.map(p => T_[i] * dot(p, Z) - dot(p, axis)), a = max(...l), o = max(...r), by = (a - o) / 2; far = max(far, (a + o) / 2 / T_[i]); for (let j = 0; j < 3; j++) c[j] += axis[j] * by }); return { far: far * 1.02, c }
  }
  turn(da, db) { this.a = clamp(this.a + da, -0.12, 1.32); this.b = clamp(this.b + db, 0.12, 1.25) }
  nearer(d, at) { this.near = clamp(this.near + d, 0, 1); if (at && d > 0) this.look.lerp(new T.Vector3(clamp(at[0], 0, this.size.wide), 0, clamp(at[2], 0, this.size.deep)), 0.35) }
  update(dt, speed = 6) {
    const e = 1 - exp(-dt * speed), { is, size } = this, { far, c } = this.reach(this.a, this.b), k = this.near, m = k * k * (3 - 2 * k), want = { a: this.a, b: this.b, far: far * (1 - 0.72 * m), x: c[0] + (this.look.x - c[0]) * m, y: c[1] + (1.0 - c[1]) * m, z: c[2] + (this.look.z - c[2]) * m }; for (const q of Object.keys(want)) is[q] += (want[q] - is[q]) * e; void size; this.put()
  }
  cut() { this.update(9) ; const { is } = this, s = this.reach(this.a, this.b); if (!this.near) Object.assign(is, { a: this.a, b: this.b, far: s.far, x: s.c[0], y: s.c[1], z: s.c[2] }); this.put() }
  put() {
    const { is, camera, free } = this; camera.position.set(is.x + sin(is.a) * cos(is.b) * is.far, is.y + sin(is.b) * is.far, is.z + cos(is.a) * cos(is.b) * is.far); camera.up.set(0, 1, 0); camera.lookAt(is.x, is.y, is.z)
    // the middle of what is free is the middle of the picture
    const x = (free.right - free.left) / 2, y = (free.bottom - free.top) / 2, v = this.moved ??= [0, 0]; v[0] += (x - v[0]) * 0.12; v[1] += (y - v[1]) * 0.12; camera.view = { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: v[0], offsetY: v[1], width: 1, height: 1 }; camera.updateProjectionMatrix(); camera.updateMatrixWorld()
  }
  // the way a finger points: [from, direction]. x and y from -1 to 1
  ray(x, y) { const { camera } = this, o = new T.Vector3().setFromMatrixPosition(camera.matrixWorld), d = new T.Vector3(x, y, 0.5).unproject(camera).sub(o).normalize(); return [o.toArray(), d.toArray()] }
  ground(x, y, high = 0) { const [o, d] = this.ray(x, y); if (d[1] > -1e-3) return null; const t = (high - o[1]) / d[1]; return [o[0] + d[0] * t, high, o[2] + d[2] * t] }
}
