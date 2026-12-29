// SPDX-License-Identifier: Apache-2.0
// The patches of the flights, in the house: each of them in a wooden hoop, as needlework hangs on a wall, over the sofa. Every
// floor has those of the flights that somebody who sits there was aboard: the last one large in the middle, those before it around
// it. Has nobody of a floor flown yet, then its wall is empty. The sewing is that of the Tower (office/patchwall.js). This file is
// fetched after the first flight.
import * as T from 'three/webgpu'
import { attribute, int, mix, select, step, texture, uv, varying, vec3 } from 'three/tsl'
import { phone } from '../engine/load.js'
import { Herd, Stock } from '../office/herd.js'
import { sewn } from '../office/patches.js'
import { PatchWall, behind, disc, sheet } from '../office/patchwall.js'
import { facts } from '../office/sew.js'
import { placeOf } from '../screens/places.js'
import { Closer } from './closer.js'
import { calm } from './game.js'
import { RISE } from './plan.js'
const { PI, cos, hypot, min, round, sin } = Math, TAU = PI * 2, V = new T.Vector3(), BALL = new T.Sphere()
// where they hang: the middle of the wall over the sofa, and from there each of them, with the radius of its patch (metres). The last flight
// first, then those before it: a few look as much at home there as many
const X = 8.98, Y = 2.86, WALL = -6.962, HANG = [[0, 0, 0.26], [0.5, -0.24, 0.125], [-0.5, 0.2, 0.115], [-0.4, -0.4, 0.13], [0.38, 0.42, 0.12], [0.05, -0.56, 0.11], [-0.1, 0.57, 0.125], [0.8, 0.1, 0.115], [-0.78, -0.13, 0.12], [0.42, -0.66, 0.12], [-0.46, 0.66, 0.115], [0.74, -0.53, 0.11], [-0.3, -0.8, 0.115]]
// the picture with all patches: sixteen of them, so of the last sixteen flights
const NAMED = 50 // so many of a crew the feed names (spec/v0)
const U = phone ? 192 : 384, ROW = 4, CELLS = ROW * ROW, WIDE = U * ROW, FAR = phone ? 60 : 110
// ---- one hoop: the patch in it has the radius 1, around it are the linen, the wood, and a brass screw on top. normal.w says which of them (in thirds)
const RINGS = [[56, null], [28, [[0, 0.036], [0.6, 0.032], [0.915, 0.028], [0.952, 0.064], [1, 0]]], [14, [[0, 0.036], [1, 0.03]]]]
const WOOD = [[[1.15, 0], [1.15, 0.1], [1.166, 0.118], [1.2, 0.118], [1.206, 0.098], [1.212, 0.118], [1.25, 0.118], [1.266, 0.1], [1.266, 0]], [[1.15, 0.03], [1.152, 0.112], [1.262, 0.112], [1.266, 0]], [[1.1, 0.1], [1.266, 0.1]]], CLOTH = 0.012
function hoop(level) {
  const [sides, form] = RINGS[level], P = [], N = [], W = [], I = [], corner = (p, n, w, k) => { P.push(...p); N.push(...n.map(v => round(v * 127)), round(k * 127 / 3)); W.push(...w); return P.length / 3 - 1 }
  const patch = form ? disc(sides, form) : disc(sides); for (let i = 0; i < patch.P.length / 3; i++) corner([patch.P[i * 3], patch.P[i * 3 + 1], patch.P[i * 3 + 2] + CLOTH], patch.N.slice(i * 4, i * 4 + 3), patch.W.slice(i * 2, i * 2 + 2), 0); I.push(...patch.I)
  // turned: each piece of the outline by itself, so that its edges stay sharp
  const ring = (line, k) => { let far = 0; for (let j = 1; j < line.length; j++) { const [a, b] = [line[j - 1], line[j]], l = hypot(b[0] - a[0], b[1] - a[1]), nr = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, base = P.length / 3; for (const [r, z, u] of [[...a, far], [...b, far + l]]) for (let i = 0; i <= sides; i++) { const t = i / sides * TAU, c = cos(t), s = sin(t); corner([c * r, s * r, z], [c * nr, s * nr, nz], k === 1 ? [c * r, s * r] : [t * 1.2, u], k) } for (let i = 0; i < sides; i++) { const p = base + i, q = p + sides + 1; I.push(p, q, q + 1, p, q + 1, p + 1) } far += l } }
  ring([[level > 1 ? 0.99 : 0.96, CLOTH], [1.17, CLOTH]], 1); ring(WOOD[level], 2)
  const side = (list, n) => { const [a, b, c, d] = list.map(p => corner(p, n, [p[0], p[1]], 3)); I.push(a, b, c, a, c, d) }
  if (level < 2) { const [x, y0, y1, z0, z1] = [0.075, 1.24, 1.36, 0.02, 0.112]; side([[-x, y0, z1], [x, y0, z1], [x, y1, z1], [-x, y1, z1]], [0, 0, 1]); side([[x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1]], [1, 0, 0]); side([[-x, y0, z0], [-x, y0, z1], [-x, y1, z1], [-x, y1, z0]], [-1, 0, 0]); side([[-x, y1, z1], [x, y1, z1], [x, y1, z0], [-x, y1, z0]], [0, 1, 0]) }
  // the head of the screw, beside it
  if (!level) { const n = 10, r = 0.05, [x0, x1, y, z] = [0.075, 0.2, 1.305, 0.066], p = (x, t) => [x, y + sin(t) * r, z + cos(t) * r]; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, m = (a + b) / 2; side([p(x0, b), p(x0, a), p(x1, a), p(x1, b)], [0, sin(m), cos(m)]); side([p(x1, a), [x1, y, z], [x1, y, z], p(x1, b)], [1, 0, 0]) } }
  return shape(P, N, W, I)
}
const shape = (P, N, W, I) => ({ a: { position: new T.BufferAttribute(new Float32Array(P), 3), normal: new T.BufferAttribute(new Int8Array(N), 4, true), uv: new T.BufferAttribute(new Float32Array(W), 2) }, index: new T.BufferAttribute(new Uint32Array(I), 1) })
export class Hoops extends PatchWall {
  constructor(s) {
    super(s); Object.assign(this, { floors: new Map(), free: Array.from({ length: CELLS }, (_, i) => CELLS - 1 - i), changed: true, ready: false }); const { office, house, link, eye } = s; s.closer ??= new Closer(s)
    link.on('feed', n => { if (['flight', 'people', 'full'].some(k => n.has(k))) this.changed = true })
    // each of them says which flight it was, and a tap opens its page; beside the wall one sees them all
    office.add((see, me) => { if (me.mode === 'walk' && this.floors.has(me.floor)) see('patches', 'wall', (this.edge ??= new T.Vector3()).set(X, me.pos.y, WALL + 0.4), 1.5, 'See our flights', { up: 1.2, act: () => this.open() }) })
    ;(office.points ??= []).push(see => { const raise = house.raised(eye.floor); for (const h of this.floors.get(eye.floor) ?? []) if (h.cell.here) see('patches', h.cell.id, h.at, 0, h.cell.say, { raise, wide: h.r * 1.27, up: 0, act: () => this.open(h.cell.id) }) })
    this.warm()
  }
  // its page beside the wall: that of one flight, with the list of all of them under it
  open(id) {
    const { closer, eye, office: { screens } } = this.stage; screens?.show('flight', { tab: 'patches' }, { root: true }); if (id) screens?.show('trip', { id }); if (screens && this.floors.has(eye.floor)) closer.look('flight', { c: new T.Vector3(X, eye.floor * RISE + Y, WALL), side: 0.22, w: 2, h: innerWidth <= 640 ? 0.6 : this.floors.get(eye.floor).length < 5 ? 1.2 : 2, d: 0.1 })
  }
  async warm() {
    const { stage } = this, { house, picture: { renderer } } = stage; await house.skin.fill(renderer); this.map = sheet(WIDE, WIDE, true); this.way = sheet(WIDE / 2, WIDE / 2, false); const most = HANG.length * ((house.most ?? 12) + 1), e = 1.8, n = [0, 0, 127, 0]
    this.herd = new Herd(renderer, new Stock().add(0, hoop(0)).add(1, hoop(1)).add(2, hoop(2)).seal(), this.cloth(), most, 'hoops'); this.parts = [0, 1, 2].map(i => this.herd.part(i))
    this.dark = new Herd(renderer, new Stock().add('dark', shape([-e, -e, 0, e, -e, 0, e, e, 0, -e, e, 0], [...n, ...n, ...n, ...n], [-e, -e, e, -e, e, e, -e, e], [0, 1, 2, 0, 2, 3])).seal(), behind(stage, { low: 0.12, out: 1.68, full: 1.1, deep: 0.5 }), most, 'shade of the hoops').set(m => { m.renderOrder = 2 }); this.shade = this.dark.part('dark')
    for (const h of [this.herd, this.dark]) { house.group.add(h.group); if (!h.whole && !h.meshes.length) { h.make(h.most); h.spare = [...h.meshes] } } await house.prepare([...this.herd.meshes, ...this.dark.meshes]); renderer.initTexture(this.map); renderer.initTexture(this.way); this.map.image.data = this.way.image.data = null; this.ready = true
  }
  // around the patch: linen, the wood of the hoop, the brass of its screw (PatchWall.cloth asks for it)
  rim() {
    const { skin } = this.stage.house, what = varying(attribute('normal', 'vec4').w.mul(3)), wood = step(1.5, what), brass = step(2.5, what), at = varying(uv().mul(attribute('at0', 'vec4').w).div(0.4)), grain = texture(skin.pattern, at).depth(select(what.greaterThan(1.5), int(0), int(2))).rgb
    return { is: step(0.5, what), colour: mix(mix(vec3(1.05, 0.97, 0.84), vec3(0.6, 0.36, 0.17), wood).mul(grain.mul(grain).mul(4)).min(0.95), vec3(0.95, 0.66, 0.3), brass), rough: mix(mix(0.92, 0.5, wood), 0.34, brass), metal: brass }
  }
  // which flights hang on which floor, the last one first. A flight keeps its place in the picture of all patches
  lay() {
    const { people: { staff }, link: { feed }, house, desk } = this.stage, flown = (feed.flight?.flown ?? []).slice(0, CELLS), seats = staff?.plan.seats, floors = this.floors; this.changed = false; this.seats = desk?.version; floors.clear()
    for (const [id, c] of this.cells) if (!flown.some(v => v.id === id)) { this.cells.delete(id); this.free.push(c.i) }
    for (const v of flown) {
      let c = this.cells.get(v.id); if (!c) { this.cells.set(v.id, c = { id: v.id, i: this.free.pop(), here: false, k: 0, say: `Flight ${v.number} to ${placeOf(v.number).say}` }); this.sew(c, v) }
      // (the feed names NAMED of a big crew only: then on every floor. A short list with a larger number: somebody has left the company)
      for (const f of (v.crew?.length ?? 0) >= NAMED && v.crew_count > v.crew.length ? house.plan.floors.keys() : new Set((v.crew ?? []).map(id => seats?.get(id)?.f))) if (house.byFloor[f]) { const l = floors.get(f) ?? floors.set(f, []).get(f); if (l.length < HANG.length) l.push(c) }
    }
    // few of them are larger, so that the wall does not look empty
    for (const [f, l] of floors) {
      const big = l.length < 5 ? 1.32 : l.length < 8 ? 1.14 : 1; floors.set(f, l.map((cell, i) => {
        const [x, y, r] = HANG[i], lean = (i * 0.37 % 1 - 0.5) * 0.09, at = new T.Vector3(X + x * big, f * RISE + Y + y * big, WALL); return { cell, r: r * big, at, key: ((f * 64 + i) * 32 + cell.i) * 4 + big * 10 % 4, R: new Float32Array([at.x, at.y, at.z, 0, 0, 0, sin(lean / 2), cos(lean / 2), cell.i % ROW / ROW, (cell.i / ROW | 0) / ROW, 1 / ROW, 1 / ROW, PI / 2, PI, f * RISE, 0]) }
      }))
    }
  }
  async sew(c, v) { const made = await sewn(v.number, facts(v), U, U / 2); if (this.cells.get(c.id) === c) this.jobs.push([c, made]); else made.forEach(b => b.close?.()) }
  update(dt, camera) {
    if (!this.ready) return; const { house, eye, desk } = this.stage, c = camera.position; if (this.changed || this.seats !== desk?.version) this.lay(); let moves = false
    if (this.jobs.length) { const [cell, made] = this.jobs.shift(); this.into(made, cell.i % ROW * U, (cell.i / ROW | 0) * U); cell.here = true } for (const q of this.cells.values()) if (q.here && q.k < 1) { q.k = calm() ? 1 : min(1, q.k + dt * 1.7); moves = true }
    for (const p of house.near) {
      const l = this.floors.get(p.floor); if (!l) continue; V.set(X, p.floor * RISE + Y, WALL); if (eye.before(V, 0.3)) continue; V.y += house.raised(p.floor); const d = V.distanceTo(c); if (d > FAR) continue; BALL.center.copy(V); BALL.radius = 1.3; if (house.frustum && !house.frustum.intersectsSphere(BALL)) continue
      const part = this.parts[d < 7 && !phone ? 0 : d < 28 ? 1 : 2]; for (const h of l) { const { k, here } = h.cell; if (!here) continue; h.R[3] = h.r * k * k * (3 - 2 * k); part.add(h.R, h.key); if (d < 45) this.shade.add(h.R, h.key) }
    } for (const h of [this.herd, this.dark]) { h.end(moves); h.begin() }
  }
}
