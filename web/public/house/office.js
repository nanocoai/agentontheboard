// SPDX-License-Identifier: Apache-2.0
// The house as the panels see it (web/DESIGN.md): the same words as in the Tower (office/office.js), other places. Where one is,
// what one can do right here, going somewhere. A place to go to is { floor, x, z, turn } in the world, and `then`: what comes after.
import * as T from 'three/webgpu'
import { MID } from '../office/plan.js'
import { Office as World } from '../office/office.js'
import { OUT, wrap } from './ways.js'
import { MIRROR_AT } from './plan.js'
const { sin, cos, atan2, hypot, max, min, PI } = Math, clamp = (x, a, b) => max(a, min(b, x)), V = new T.Vector3()
// what one can do at the places of a floor (plan.js, `what`): the words, the move, for how long
const HERE = { coffee: ['Have a coffee', 'sip', 5, 'content'], sofa: ['Sit on the sofa'], chair: ['Sit down'], window: ['Sit by the window'], bag: ['Sit in the beanbag'], meet: ['Sit down'], table: ['Sit down'], read: ['Sit and read'], eat: ['Sit down'], rail: ['Enjoy the view', 'airplane', 4, 'wonder'] }
export class Office extends World {
  get where() { const { game, plan, eye, house } = this.stage, f = game.mode === 'me' ? eye.floor : game.me.floor, roof = f >= house.n; return { floor: f, name: plan.floors[f]?.name ?? 'Roof Garden', shop: null, roof, space: false } }
  room(box) { super.room(box); this.stage.eye.fit(box) }
  // ---- going somewhere
  go(to) { const { game, launch } = this.stage, t = this.target(to); if (!t || launch.film) return false; return game.visit(t, t.then ?? null) }
  target(to) {
    const { stage, link, staff } = this, { house, game, eye } = stage, n = house.n; if (!staff) return null; if (typeof to === 'number') return game.gate(clamp(to, 0, n)); if (to === 'roof') return game.gate(n); if (to === 'lobby') return game.gate(0)
    if (to === 'market' || to?.shop) return this.corner(game.mode === 'me' && eye.floor < n ? eye.floor : min(game.me.floor, n - 1)); if (to === 'desk' || to?.person === link?.me) return this.chair()
    if (to?.place) return game.gate(to.place.floor); if (to?.floor !== undefined && !to.person) return game.gate(clamp(to.floor, 0, n)); const p = to?.person && staff.by.get(to.person); if (!p) return null
    // beside them, where one sees both faces: whoever is on the way somewhere is met there
    const g = p.trip ? p.goal : null, place = g?.place ?? p.place ?? house.byFloor[clamp(Math.round(p.floor), 0, n)][0], at = g ? staff.spot(g).at.clone() : p.at, d = staff.desk(to.person), own = !g && d && p.goal?.i === d.i && p.goal.place === d.place, [x, z] = (own ? staff.beside(to.person)[0] : staff.ways.around(place, at.x, at.z + MID, 1, { from: 1, off: 0, prefer: [at.x + 0.7, at.z + MID + 1.1] })[0]) ?? [at.x, at.z + MID + 1], turn = atan2(at.x - x, at.z + MID - z)
    return { floor: place.floor, x, z: z - MID, turn: turn + clamp(wrap(game.yaw - turn), -0.62, 0.62), then: () => { if (p.robot && !p.queue) { p.robot.lookAt(null); p.robot.feel('happy', 3) } } }
  }
  /** My own chair: one sits down there. */
  chair() { const { staff } = this, d = staff.desk(this.me); return d && { floor: d.place.floor, x: d.spot.x, z: d.spot.z - MID, turn: d.spot.turn, then: () => this.sit() } }
  /** The corner to dress up: on its round step, before the mirror. */
  corner(f) { return { floor: f, x: MIRROR_AT.x, z: MIRROR_AT.z, turn: PI / 2 - 0.5 } }
  sit() { const { me } = this.stage.game, d = this.staff?.desk(this.me); if (!d || me.mode !== 'walk' || me.floor !== d.place.floor) return; const { at, turn } = this.staff.spot({ place: d.place, i: d.i }); me.sit(at.clone(), turn, 'type'); this.tell('seated', true) }
  // ---- what one can do here
  find() {
    const { stage, staff } = this, { game, people, launch, house, eye } = stage, { me } = game; if (game.mode !== 'me' || launch.film || game.greet || !staff || me.floor !== eye.floor || !['walk', 'sit'].includes(me.mode)) return null; let best = null, low = 1; const fx = sin(me.turn), fz = cos(me.turn), { x: X, z: Z } = me.pos
    const see = (kind, id, at, far, say, more = {}) => { const dx = at.x - X, dz = at.z - Z, d = hypot(dx, dz); if (d > far) return; const face = d > 0.05 ? (dx * fx + dz * fz) / d : 1, bad = d / far - face * 0.35 + (more.bias ?? 0); if (bad < low) { low = bad; best = { kind, id, at, say, ...more } } }
    for (const p of people.all) if (p.soul && !p.you && p.floor === me.floor && !p.trip) { const q = p.queue; if (q) see('wait', q.waits[0].id, p.at, 2.7, `Answer ${p.soul.name}`, { p, wait: q.waits[0], waits: q.waits, bias: -0.3 }); else see('person', p.soul.id, p.at, 1.65, p.soul.name, { p, bias: 0.12 }) }
    if (me.mode === 'walk') {
      const place = house.byFloor[me.floor][0], d = staff.desk(this.me); see('lift', 'lift', this.door ??= { x: OUT[0], y: 0, z: OUT[1] }, 1.3, 'Take the lift', { up: 2.6 })
      staff.spots(place).forEach((q, i) => { const own = d?.place === place && d.i === i; if (q.desk !== undefined && !own) return; const [say, clip, long, mood] = own ? ['Sit down at your desk'] : HERE[q.what] ?? []; if (!say || !staff.free(place, i, null)) return; const at = { x: q.x, y: me.pos.y + (q.y ?? 0), z: q.z - MID }; see(own ? 'sit' : 'do', own ? 'desk' : `${q.what} ${i}`, at, own ? 1.6 : 1.15, say, { up: 0.55, bias: own ? -0.15 : 0.1, act: () => own ? this.sit() : this.rest(place, i, q, clip, long, mood) }) })
    }
    for (const src of this.more) src(see, me); return best
  }
  // sit down somewhere, or do what one does there
  rest(place, i, q, clip, long, mood) {
    const { me } = this.stage.game; if (me.mode !== 'walk') return; const { at, turn } = this.staff.spot({ place, i }); if (q.sit || clip === undefined) { me.sit(at.clone(), turn, 'sit'); return }
    me.turn = turn; me.robot.play(clip, { then: 'idle', again: true, speed: 0.85 }); me.robot.feel(mood, long); me.busy = long; me.act = null
  }
  // ---- who or what is under a tap: measured on the screen
  under(tap) {
    const { stage } = this, { camera, people, game, eye, house } = stage, touch = tap.touch, W = innerWidth / 2, Hh = innerHeight / 2, whole = game.mode !== 'me'; let best = null, most = 1; if (stage.launch.film) return null
    const see = (kind, id, at, up, say, more = {}) => { V.set(at.x, at.y + up + (more.raise ?? 0), at.z).project(camera); if (V.z > 1) return; const off = hypot((V.x - tap.x) * W, (V.y - tap.y) * Hh), wide = max(touch ? 26 : 15, eye.fine * (more.wide ?? 0.55)); if (off / wide < most) { most = off / wide; best = { kind, id, at, say, ...more } } }
    for (const p of people.all) if (p.soul && !p.you && (whole ? house.looks[p.floor] : p.floor === eye.floor)) { const q = p.queue, more = { p, raise: house.raised(p.lift ?? p.floor) }; if (q) see('wait', q.waits[0].id, p.at, 0.85, `Answer ${p.soul.name}`, { ...more, wait: q.waits[0], waits: q.waits, wide: 0.7 }); else see('person', p.soul.id, p.at, p.sits ? 0.7 : 0.8, p.soul.name, more) }
    if (!whole) { for (const src of this.points ?? []) src(see); const n = this.near; if (n && !['person', 'wait'].includes(n.kind)) see(n.kind, n.id, n.at, 0.3, n.say, n) } return best
  }
  // whoever one taps on from far away: one's own robot goes there meanwhile
  use(n) { const { game, eye } = this.stage, { me } = game; if (n.kind === 'person' && n.p && (me.floor !== eye.floor || hypot(n.at.x - me.pos.x, n.at.z - me.pos.z) > 2.2) && game.mode === 'me') this.go({ person: n.id }); super.use(n) }
  reseat(seats) { const { me } = this.stage.game, was = this.staff.plan.seats.get(this.me), is = seats.get(this.me); if (me.mode === 'sit' && me.chair.how === 'type' && (was?.f !== is?.f || was?.i !== is?.i)) me.stand(); this.staff.reseat(seats); if (this.stage.desk) this.stage.desk.version++; this.line() }
  spot(n) { if (!n?.at) return null; const { camera, eye } = this.stage, up = n.kind === 'person' || n.kind === 'wait' ? 1.5 : n.up ?? 0.15; V.set(n.at.x, n.at.y + up, n.at.z).project(camera); return V.z > 1 ? null : { x: (V.x + 1) / 2 * innerWidth, y: (1 - V.y) / 2 * innerHeight, near: 160 / eye.fine } }
}
