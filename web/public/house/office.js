// SPDX-License-Identifier: Apache-2.0
// The house as the panels see it (web/DESIGN.md): the same words as in the Tower (office/office.js), other places. Where one is,
// what one can do right here, going somewhere. A place to go to is { floor, x, z, turn } in the world, and `then`: what comes after.
import * as T from 'three/webgpu'
import { MID } from '../office/plan.js'
import { Office as World } from '../office/office.js'
import { nextPing } from '../link/waits.js'
import { OUT, wrap } from './ways.js'
import { MIRROR_AT, lookOf } from './plan.js'
const { sin, cos, atan2, hypot, max, min, abs, PI } = Math, clamp = (x, a, b) => max(a, min(b, x)), V = new T.Vector3()
// what one can do at the places of a floor (plan.js, `what`): the words, the move, for how long
const HERE = { coffee: ['Have a coffee', 'sip', 5, 'content'], sofa: ['Sit on the sofa'], grass: ['Sit in the grass'], keeper: ['Stand in the goal', 'keeper', 20, 'focus'], chair: ['Sit down'], window: ['Sit by the window'], bag: ['Sit in the beanbag'], meet: ['Sit down'], table: ['Sit down'], read: ['Sit and read'], eat: ['Sit down'], rail: ['Enjoy the view', 'airplane', 4, 'wonder'], edge: ['Put your feet in the water'], lounge: ['Lie down for a moment'], bar: ['Have something cold', 'sip', 5, 'content'], steps: ['Sit down'], film: ['Sit down and watch'], seat: ['Sit down'] }
export class Office extends World {
  get tells() { return false } // (somebody new waits for me: they have a chip of their own under my card)
  get where() { const { game, plan, eye, house } = this.stage, f = game.mode === 'me' ? eye.floor : game.me.floor, roof = f >= house.n; return { floor: f, name: plan.floors[f]?.name ?? 'Roof Garden', shop: null, roof, space: false, whole: game.mode !== 'me' } }
  /** The floors from the ground up, for the panels: { f, name, kind: 'team' or 'hall', team, hall, n (the build that made it), dye, ink }. dye: the colour of its edge, on which its name stands in ink (a room that has none: the colour of its rug). */
  get floors() { const { plan } = this.stage; if (this.said_ !== plan.sign) { this.said_ = plan.sign; this.list_ = plan.floors.map((q, f) => { const l = q.kind === 'team' ? lookOf(q) : null; return { f, name: q.name, kind: q.kind, team: q.team, hall: q.hall, n: q.n, dye: l?.band ?? l?.rugs[0], ink: l?.band && l.name } }) } return this.list_ }
  /** Who of the page's robots is on floor f just now, and does not go away from there. */
  there(f) { return this.stage.people.all.filter(p => p.soul && !p.trip && p.floor === f) }
  room(box) { super.room(box); this.stage.eye.fit(box) }
  /** A card lies over the picture, so far from the left and so far from below (points): the whole house stands beside it. */
  cardAt(place) { this.stage.eye.cardTo = place }
  // ---- going somewhere
  go(to) { const { game, launch } = this.stage, t = this.target(to); if (!t || launch.film) return false; return game.visit(t, t.then ?? null) }
  target(to) {
    const { stage, link, staff } = this, { house, game, eye } = stage, n = house.n; if (!staff) return null; if (typeof to === 'number') return game.gate(clamp(to, 0, n)); if (to === 'roof') return game.gate(n); if (to === 'lobby') return game.gate(0)
    if (to === 'market' || to?.shop) return this.corner(game.mode === 'me' && eye.floor < n ? eye.floor : min(game.me.floor, n - 1)); if (to === 'desk' || to?.person === link?.me) return this.chair()
    if (to?.place) return game.gate(to.place.floor); if (to?.floor !== undefined && !to.person) return game.gate(clamp(to.floor, 0, n)); const p = to?.person && staff.by.get(to.person); if (!p) return null
    // beside them, where one sees both faces: whoever is on the way somewhere is met there. Whoever walks about with their own keys (remote) is where they are,
    // not at the desk that they left
    const g = p.trip ? p.goal : null, place = g?.place ?? p.place ?? house.byFloor[clamp(Math.round(p.floor), 0, n)][0], at = g ? staff.spot(g).at.clone() : p.at, d = staff.desk(to.person), own = !g && !p.remote && d && p.goal?.i === d.i && p.goal.place === d.place, [x, z] = (own ? staff.beside(to.person)[0] : staff.ways.around(place, at.x, at.z + MID, 1, { from: 1, off: 0, prefer: [at.x + 0.7, at.z + MID + 1.1] })[0]) ?? [at.x, at.z + MID + 1], turn = atan2(at.x - x, at.z + MID - z)
    return { floor: place.floor, x, z: z - MID, turn: turn + clamp(wrap(game.yaw - turn), -0.62, 0.62), then: () => { if (p.robot && !p.queue) { p.robot.lookAt(null); p.robot.feel('happy', 3) } } }
  }
  /** My own chair: one sits down there. */
  chair() { const { staff } = this, d = staff.desk(this.me); if (!d) return null; const x = d.spot.x, z = d.spot.z - MID, { turn } = d.spot; return { floor: d.place.floor, x, z, turn: null, seat: { x, z, turn }, then: () => this.sit() } }
  /** The corner to dress up: on its round step, before the mirror. */
  corner(f) { return { floor: f, x: MIRROR_AT.x, z: MIRROR_AT.z, turn: PI / 2 - 0.5, feet: true } }
  sit() { const { me } = this.stage.game, d = this.staff?.desk(this.me); if (!d || me.mode !== 'walk' || me.floor !== d.place.floor) return; const { at, turn } = this.staff.spot({ place: d.place, i: d.i }); me.sit(at.clone(), turn, 'type'); this.tell('seated', true) }
  /** A postcard of the house (postcard.js). First the eye goes out in front of it, and whatever covered the window is gone.
   *  say(floors) → the words on the card. click(): it is taken now, the window should be white for a moment. → { canvas, words, stamp() }, or null while a film runs */
  async postcard(say, click) {
    const { stage } = this, { game, eye, house, launch } = stage, make = import('./postcard.js'); if (launch.film) return null; game.whole(); eye.busy = true /* it is on its way, also before its next picture says so */; const till = performance.now() + 6000
    while ((eye.busy || eye.part.w < 0.999 || eye.part.h < 0.999) && performance.now() < till) await new Promise(r => requestAnimationFrame(r)); const { postcard } = await make; if (launch.film) return null; click?.(); return postcard(stage, say(house.n))
  }
  /** Build! hall: one of the three that can be picked now (flight.choices). → { ok: true } or { ok: false, message }. Without a hall: the three cards. */
  build(hall) { return this.stage.together.press(hall) }
  press() { return this.build() }
  // ---- somebody keeps me waiting
  /** I walk over to somebody, on whatever floor they are. → them, when I stand beside them; null when that is not possible: they are off, a film runs, or I went somewhere else meanwhile. */
  reach(id, tries = 0) {
    const { game, launch } = this.stage, { me } = game, p = this.staff?.by.get(id), near = () => p.floor === me.floor && me.mode === 'walk' && p.at.distanceTo(me.pos) < 2.3; this.coming?.over(null); if (!p || launch.film || !p.remote && !['working', 'around'].includes(p.state)) return Promise.resolve(null); if (near()) return Promise.resolve(p)
    return new Promise(ok => { const t = this.beside(p); if (t) this.lifted(t.floor); if (!t || !game.visit(t)) return ok(null); const w = this.coming = { over: q => { if (this.coming === w) this.coming = null; ok(q) }, there: null }; w.there = game.after = () => { if (near()) w.over(p); else if (tries < 3) { this.coming = null; this.reach(id, tries + 1).then(ok) } else w.over(null) } })
  }
  /** On another floor my robot steps out of the lift there at once, however far away it was: nobody waits in front of a door that they do not see. */
  lifted(f) { const { me } = this.stage.game; if (me.floor !== f && !me.rides && me.mode !== 'play') me.at(f, ...OUT, PI / 2) }
  // at their side, so that whoever looks from the front sees both of us, and no back hides a face
  beside(p) {
    const { staff } = this, t = this.target({ person: p.soul.id }), d = staff.desk(p.soul.id); if (!t || !p.remote && d && p.goal?.i === d.i && p.goal.place === d.place) return t; const { me } = this.stage.game, place = this.stage.house.byFloor[t.floor][0], { x, z } = p.trip ? staff.spot(p.goal).at : p.at
    const l = [-1, 1].flatMap(k => staff.ways.around(place, x, z + MID, 1, { from: 0.95, off: 0, far: 2.2, prefer: [x + k * 1.35, z + MID + 0.12] })).filter(q => abs(q[1] - z - MID) < 0.9).sort((a, b) => hypot(a[0] - me.pos.x, a[1] - MID - me.pos.z) - hypot(b[0] - me.pos.x, b[1] - MID - me.pos.z))[0]; return l ? { ...t, x: l[0], z: l[1] - MID, turn: atan2(x - l[0], z + MID - l[1]) } : t
  }
  moved(dt) { const { game } = this.stage, w = this.coming; if (w && game.after !== w.there) w.over(null) /* one went somewhere else */; return super.moved(dt) }
  /** Remind somebody. wait: the id of what I wait for (one of waits.asked), else the oldest thing they owe me. rough: the less gentle way, with what I carry. In the moment it lands the office tells them.
   *  → when it is over: { ok, at: when it rings, there: did I stand beside them } or { ok: false, error } */
  async ping(id, { wait = null, rough = false } = {}) {
    const { smacks, people, game, together } = this.stage, w = this.waits?.asked.find(q => (wait ? q.id === wait : true) && q.to.includes(id)) ?? null, p = await this.reach(id); let r = { ok: true, at: null }
    if (p) { const { me } = game; me.turn = atan2(p.at.x - me.pos.x, p.at.z - me.pos.z); smacks.nearer(rough ? 4.4 : 3.6, p); await new Promise(ok => setTimeout(ok, 420)); if (rough) { together?.did('smack', id); me.busy = 1.7; me.act = null; me.feel('excited', 2) } else together?.did('poke', id); await (rough ? smacks.tap(people.mine, p) : smacks.poke(people.mine, p)) }
    if (w && (!rough || nextPing(w, id, this.link.now) <= 0)) { r = await this.link.act('ping', { person: id, wait: w.id }); if (!r.ok && rough && p) r = { ok: true, at: null } } else if (!p) r = { ok: false, error: { message: 'You did not get there, so nothing was sent. Try once more.' } }; return { ...r, there: !!p }
  }
  /** Somebody taps somebody else on the shoulder, on whatever screen: whoever sees the two sees it. */
  tapped(p, q) { this.tap_ = performance.now(); this.stage.smacks.poke(p, q) }
  /** Somebody pinged me. They come over to where I am and tap my shoulder (if one did not see it a moment ago, or their robot is led by themselves). */
  nudged(id, again = 2) {
    const { people, game: { me } } = this.stage, { staff } = this, p = staff?.by.get(id); if (!p || ['offline', 'away'].includes(p.state) || performance.now() - this.tap_ < 4000) return
    const taps = () => { const go = !!p.visit?.errand; if (p.floor === me.floor && p.at.distanceTo(me.pos) < 2.4) { this.tapped(p, people.mine); if (go) setTimeout(() => staff.back(p), 5200) } else if (again && go) this.nudged(id, again - 1); else if (go) staff.back(p) }
    if (p.floor === me.floor && p.at.distanceTo(me.pos) < 2.4) taps(); else if (!p.remote && ['walk', 'sit', 'path'].includes(me.mode)) staff.over(p, taps)
  }
  /** Where on the screen somebody is just now: { x, y }, or null when one does not see them. */
  whereIs(id) { const { people, game } = this.stage, me = id === this.me, p = me ? people.mine : this.staff?.by.get(id), f = me ? game.me.floor : p?.floor; if (!p || game.mode !== 'me' || f !== this.stage.eye.floor) return null; const q = this.spot({ kind: 'person', at: me ? game.me.pos : p.at }); return q && q.x > 0 && q.x < innerWidth && q.y > 0 && q.y < innerHeight ? q : null }
  /** Into a floor that the office built (b: { n, hall }). */
  enter(b) {
    const { launch } = this.stage, f = this.floors.findIndex(q => q.kind === 'hall' && q.n === b.n); if (f < 0) return launch.enter(b); if (launch.film) return false
    this.lifted(f); return this.go({ floor: f })
  }
  // ---- what one can do here
  find() {
    const { stage, staff } = this, { game, people, launch, house, eye } = stage, { me } = game; if (game.mode !== 'me' || launch.film || game.greet || !staff || me.floor !== eye.floor || !['walk', 'sit'].includes(me.mode)) return null; let best = null, low = 1; const fx = sin(me.turn), fz = cos(me.turn), { x: X, z: Z } = me.pos
    const see = (kind, id, at, far, say, more = {}) => { const dx = at.x - X, dz = at.z - Z, d = hypot(dx, dz); if (d > far) return; const face = d > 0.05 ? (dx * fx + dz * fz) / d : 1, bad = d / far - face * 0.35 + (more.bias ?? 0); if (bad < low) { low = bad; best = { kind, id, at, say, ...more } } }
    // (whoever drives past somebody does not want to talk to them)
    if (!me.car || me.speed < 0.5) for (const p of people.all) if (p.soul && !p.you && p.floor === me.floor && !p.trip) { const q = p.queue; if (q) see('wait', q.waits[0].id, p.at, 2.7, `Answer ${p.soul.name}`, { p, wait: q.waits[0], waits: q.waits, bias: -0.3 }); else see('person', p.soul.id, p.at, 1.65, p.soul.name, { p, bias: 0.12 }) }
    if (me.mode === 'walk') {
      const place = house.byFloor[me.floor][0], d = staff.desk(this.me); see('lift', 'lift', this.door ??= { x: OUT[0], y: 0, z: OUT[1] }, 1.3, 'Take the lift', { up: 2.6 })
      if (!me.car) staff.spots(place).forEach((q, i) => { const own = d?.place === place && d.i === i; if (q.desk !== undefined && !own) return; const [say, clip, long, mood] = own ? ['Sit down at your desk'] : HERE[q.what] ?? []; if (!say || !staff.free(place, i, null)) return; const at = { x: q.x, y: me.pos.y + (q.y ?? 0), z: q.z - MID }; see(own ? 'sit' : 'do', own ? 'desk' : `${q.what} ${i}`, at, own ? 1.6 : 1.15, say, { up: 0.55, bias: own ? -0.15 : 0.1, act: () => own ? this.sit() : this.rest(place, i, q, clip, long, mood) }) })
    }
    for (const src of this.more) if (!me.car || src.drives) src(see, me); return best
  }
  /** To a seat, and sit down on it: spot i of a place. Nobody else takes it meanwhile. */
  seat(place, i, clip = 'sit') {
    const { staff, stage: { game, people } } = this, { me } = game, { at, turn } = staff.spot({ place, i }), to = at.clone(), sit = () => { if (me.mode === 'walk' && me.floor === place.floor) me.sit(to, turn, clip) }; if (!staff.free(place, i, people.mine)) return false; staff.hold(people.mine, place, i)
    if (me.mode === 'walk' && me.floor === place.floor && hypot(me.pos.x - to.x, me.pos.z - to.z) < 1.3) { sit(); return true } return game.visit({ floor: place.floor, x: to.x, z: to.z, turn: null, seat: { x: to.x, z: to.z, turn } }, sit)
  }
  // sit down somewhere, or do what one does there
  rest(place, i, q, clip, long, mood) {
    const { me } = this.stage.game; if (me.mode !== 'walk') return; const { at, turn } = this.staff.spot({ place, i }); if (q.sit || clip === undefined) { this.seat(place, i); return }
    me.turn = turn; me.robot.play(clip, { then: 'idle', again: true, speed: 0.85 }); me.robot.feel(mood, long); me.busy = long; me.act = null
  }
  /** While something of a floor has me (a ring on the water, a car), the key does what that says: how.say, how.press(me). */
  plays(input) { const { me } = this.stage.game, { how } = me; if (me.mode !== 'play') { this.clear() /* (on the way to somewhere else: what I could do is behind me) */; return } if (!how?.say) { if (this.near?.id?.startsWith?.('play ')) this.clear(); return } const id = `play ${how.say}`; if (this.near?.id !== id) { this.near = { kind: 'do', id, at: me.pos, up: 1.9, say: how.say, act: () => how.press(me) }; this.tell('near', this.near) } if (!input.hits.has('KeyE') && !input.pad?.fresh(1)) return; how.press(me); return true }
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
