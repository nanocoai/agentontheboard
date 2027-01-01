// SPDX-License-Identifier: Apache-2.0
// The world as the screens see it (web/DESIGN.md): where one is, what one can do right here, going somewhere, buying, wearing,
// saying hello. The screens never touch the 3D world themselves, and the world knows nothing about buttons and panels.
import * as T from 'three/webgpu'
import { FH, MID, OPEN, WALK, gateAngle, postAt } from './plan.js'
import { DESKS, LOBBY, MARKET } from './plan-feed.js'
import { inTower, turnInTower } from './where.js'
const { sin, cos, atan2, hypot, abs, max, min, PI, floor } = Math, wrap = a => a - floor(a / (PI * 2) + 0.5) * PI * 2, V = new T.Vector3()
export class Office {
  constructor(stage, link = null, waits = null) { Object.assign(this, { stage, link, waits, ears: new Map(), near: null, trying: null, wait: 0, more: [], screens: null }); waits?.on('change', () => this.line()); this.line() }
  on(name, fn) { let l = this.ears.get(name); if (!l) this.ears.set(name, l = new Set()); l.add(fn); return () => l.delete(fn) }
  tell(name, what) { for (const fn of this.ears.get(name) ?? []) try { fn(what) } catch (e) { console.error(e) } }
  toast(t) { this.tell('toast', t) }
  get me() { return this.link?.me ?? null }
  get busy() { return !!this.screens?.busy }
  // does a line say it when somebody new waits for me?
  get tells() { return true }
  get items() { return this.stage.items ?? null }
  sound(name, more) { this.stage.noise?.ui?.(name, more) }
  // an open panel covers a part of the window: the picture moves over, so that the robot stands in the middle of what is free
  room(box) { this.stage.view.free = [(innerWidth - box.w) / 2 / innerWidth - (box.x ?? 0) / innerWidth, (innerHeight - box.h) / 2 / innerHeight - (box.y ?? 0) / innerHeight] }
  whole() { this.stage.game.whole() }
  // how loud the world is (0 to 1) and how fine its picture ('auto', 'fine', 'fast'); the screens keep what somebody chose
  loud(v) { this.stage.noise?.loud?.(v); this.stage.muted = !(v > 0) }
  quality(v) { this.stage.picture.quality(v) }
  get staff() { return this.stage.people.staff }
  // ---- where one is
  get where() { const { game, plan, tower } = this.stage, { me } = game, r = me.inRoom?.room; return { floor: me.floor, name: r?.name ?? plan.floors[me.floor]?.name ?? 'Roof Garden', shop: r?.shop ?? null, roof: me.floor >= tower.floors, space: this.stage.launch.state === 'space' } }
  // one came to another floor or into another room: the screens show its name
  moved(dt) { if ((this.looked = (this.looked ?? 0) - dt) > 0) return; this.looked = 0.2; const w = this.where, at = `${w.floor} ${w.name} ${w.space} ${!!w.whole}`; if (at === this.at) return; const first = this.at === undefined; this.at = at; if (!first) this.tell('where', w) }
  // ---- going somewhere: the robot runs and flies there itself; any key takes over again
  go(to) {
    const { stage } = this, { game, launch, tower, weight } = stage, t = this.target(to); if (!t || launch.film) return false
    if (game.mode === 'tower') { game.enter(t.place ?? tower.byFloor[t.floor].find(p => p.room || p.title)); return true } if (game.mode !== 'me') return false; if (launch.state === 'space') { game.go(t.floor); return true } void weight
    return game.travel(t)
  }
  // a place to stand: { floor, place, x, z, turn } in the frame of the world
  target(to) {
    const { stage, link } = this, { tower, people } = stage, ways = this.staff?.ways, F = tower.floors, gate = f => { const a = this.stop(f); return { floor: f, place: null, x: -cos(a) * 5.7, z: -sin(a) * 5.7, turn: atan2(cos(a), sin(a)) } }
    if (to === 'lobby') return gate(LOBBY); if (to === 'market') return gate(min(MARKET, F - 1)); if (to === 'roof') return gate(F); if (typeof to === 'number') return gate(max(0, min(F, to))); if (to === 'desk') to = { person: link?.me, desk: true }; if (to?.floor !== undefined && !to.person) return gate(max(0, min(F, to.floor)))
    if (to?.shop) { const place = tower.places.find(p => p.room && (p.room.shop === to.shop || p.kind === to.shop)); return place ? this.front(place, to.shelf) : gate(min(MARKET, F - 1)) }
    if (to?.place) return this.front(to.place); if (!to?.person || !this.staff) return null
    const id = to.person, p = this.staff.by.get(id), d = this.staff.desk(id), g = p?.trip ? p.goal : null, way = !to.desk && g && !g.walks && g.place ? this.staff.spot(g).q ?? (g.x !== undefined ? g : null) : null /* on their way: to where they are going, for example to my desk */; if (!to.desk && p && !way && (p.trip || p.walks || p.remote || !p.place)) { const a = atan2(-p.at.z, -p.at.x) + 0.16, r = max(5.3, min(6, hypot(p.at.x, p.at.z))); return p.place ? this.front(p.place) : { floor: p.floor, place: null, x: -cos(a) * r, z: -sin(a) * r, turn: atan2(p.at.x + cos(a) * r, p.at.z + sin(a) * r) } }
    if (!d && !way) return null; const own = id === link?.me, spot = way ? { place: g.place, x: way.x, z: way.z } : !own && p?.spot && p.place ? { place: p.place, x: p.spot.x, z: p.spot.z } : { place: d.place, x: d.spot.x, z: d.spot.z }, l = ways.around(spot.place, spot.x, spot.z, 3, { from: 0.95, prefer: this.toFront(spot.place, spot) }), at = l[own ? 0 : 1] ?? l[0]; if (!at) return this.front(spot.place); inTower(spot.place.A, spot.place.floor, at[0], 0, at[1], V)
    return { floor: spot.place.floor, place: spot.place, x: V.x, z: V.z, turn: turnInTower(spot.place.A, atan2(spot.x - at[0], spot.z - at[1])) }
  }
  // on the walk of a floor, near its gate, with one's back to a room without a glass front: the eye stands in there, and the posts of a front would stand before it
  stop(f) {
    const { stage } = this, g = gateAngle(f), l = [-0.62, 0.62, -0.95, 0.95, -1.3, 1.3]; if (f >= stage.tower.floors) return g + l[0]
    return g + (l.find(q => { const p = stage.game.me.room(f, g + q); return !OPEN.has(p.kind) && abs(wrap(g + q - p.A)) < p.data[8] - 0.1 }) ?? l[0])
  }
  toFront(place, s) { const l = hypot(s.x, MID - s.z); return [s.x * (l - 1.2) / l, MID - (MID - s.z) * (l - 1.2) / l] }
  front(place, shelf = null) { const r = shelf ? null : WALK + 1.1, x = shelf ? shelf.x : 0, z = shelf ? shelf.z : MID - r; inTower(place.A, place.floor, x, 0, z, V); return { floor: place.floor, place, x: V.x, z: V.z, turn: turnInTower(place.A, shelf ? shelf.turn : PI) } }
  // ---- what one can do here
  find() {
    const { stage } = this, { game, people, launch } = stage, { me } = game; let best = null, low = 1; if (game.mode !== 'me' || launch.film || game.greet) return null; const fx = -sin(game.yaw), fz = -cos(game.yaw)
    const see = (kind, id, at, far, say, more = {}) => { const dx = at.x - me.pos.x, dz = at.z - me.pos.z, d = hypot(dx, dz); if (d > far || abs(at.y - me.pos.y) > 2.2) return; const face = d > 0.05 ? (dx * fx + dz * fz) / d : 1; if (face < -0.1 && d > 0.7) return; const bad = d / far - face * 0.45 + (more.bias ?? 0); if (bad < low) { low = bad; best = { kind, id, at, say, ...more } } }
    if (me.mode === 'walk' || me.mode === 'float' || me.mode === 'sit') { for (const p of people.all) if (p.soul && !p.you && p.floor === me.floor && !p.trip) { const q = p.queue; if (q) see('wait', q.waits[0].id, p.at, 3.1, `Answer ${p.soul.name}`, { p, wait: q.waits[0], waits: q.waits, bias: -0.3 }); else see('person', p.soul.id, p.at, 1.9, p.soul.name, { p }) } }
    if (me.mode === 'walk') { const d = this.staff?.desk(this.me); if (d && d.place.floor === me.floor && me.inRoom === d.place) { const c = this.chair_ ??= this.staff.spot({ place: d.place, i: d.i }).at.clone(); see('sit', 'desk', c, 1.7, 'Sit down at your desk', { act: () => this.sit(), up: 0.55 }) } for (const src of this.more) src(see, me) } return best
  }
  add(fn) { this.more.push(fn); return this }
  // nothing is near while one looks at the whole tower or at a film
  clear() { if (this.near) { this.near = null; this.tell('near', null) } }
  // the engines light, or the wall screen takes over: whatever one was in the middle of is over
  leave() { if (this.trying) this.try(null); this.stage.market?.leave(); this.clear() }
  // once in every frame of the game, before anything else gets the keys. True: it took the key
  step(dt, input, taps) {
    this.wait -= dt; if (this.wait <= 0) { this.wait = 0.1; const n = this.find(), o = this.near; if (n?.kind !== o?.kind || n?.id !== o?.id || n?.say !== o?.say) { this.near = n; this.tell('near', n) } else if (n) Object.assign(o, n) } const n = this.near
    // a tap on somebody or something: that one, also when it is not the nearest
    const tap = taps.find(t => t.touch || t.button === 0); if (tap) { const hit = this.under(tap); if (hit) { this.use(hit); return true } }
    if (n && (input.hits.has('KeyE') || input.pad?.fresh(1)) && !this.stage.throws.held) { this.use(n); return true } return false
  }
  under(tap) {
    const { stage } = this, { camera, people, game, throws } = stage; if (throws.held || game.mode !== 'me') return null; let best = null, most = 0.065; const ratio = innerWidth / innerHeight, see = (kind, id, at, up, say, more = {}) => { const d = at.distanceTo(camera.position); if (d > (more.reach ?? 9)) return; V.set(at.x, at.y + up, at.z).project(camera); if (V.z > 1) return; const off = hypot((V.x - tap.x) * ratio, V.y - tap.y) / 2 - min(0.16, 0.42 / d); if (off < most) { most = off; best = { kind, id, at, say, ...more } } }
    for (const p of people.all) if (p.soul && !p.you && abs(p.floor - game.me.floor) < 1) { if (p.queue) see('wait', p.queue.waits[0].id, p.at, 0.95, `Answer ${p.soul.name}`, { p, wait: p.queue.waits[0], waits: p.queue.waits }); else see('person', p.soul.id, p.at, p.sits ? 0.8 : 0.95, p.soul.name, { p }) }
    stage.market?.pointed?.(see); if (this.near && !['person', 'wait'].includes(this.near.kind)) see(this.near.kind, this.near.id, this.near.at, 0.1, this.near.say, this.near); return best
  }
  use(n) { if (n.act) n.act(n); else this.tell('use', n) }
  sit() { const d = this.staff?.desk(this.me), { me } = this.stage.game; if (!d || me.mode !== 'walk') return; const { at, turn } = this.staff.spot({ place: d.place, i: d.i }); me.sit(at, turn); this.tell('seated', true) }
  // a panel about the flight opens: the place where it goes to is made meanwhile
  flightSoon() { this.stage.journey?.prepare?.() }
  // people came or went, and somebody has another seat now (perhaps I)
  reseat(seats) { const { me } = this.stage.game, was = this.staff.plan.seats.get(this.me), is = seats.get(this.me); if (me.mode === 'sit' && (was?.f !== is?.f || was?.r !== is?.r || was?.i !== is?.i)) me.stand(); this.chair_ = null; this.staff.reseat(seats); this.stage.desk.version++; this.line() }
  // where a thing is on the screen: x and y in points of the page, near: how far from the eye
  spot(n) { if (!n?.at) return null; const { camera } = this.stage, up = n.kind === 'person' || n.kind === 'wait' ? 1.5 : n.up ?? 0.15; V.set(n.at.x, n.at.y + up, n.at.z); const near = V.distanceTo(camera.position); V.project(camera); return V.z > 1 ? null : { x: (V.x + 1) / 2 * innerWidth, y: (1 - V.y) / 2 * innerHeight, near } }
  // ---- things that wait: those who wait for me come to my desk, hourglasses hang over the desks of the others
  line() {
    const { waits, stage } = this, { staff } = stage.people; if (!waits || !staff) return; const was = new Set(staff.queue.map(q => q.p)); staff.line(waits.mine); for (const p of was) p.queue = null; for (const q of staff.queue) { q.p.queue = q; if (!was.has(q.p) && this.opened) { stage.noise?.visitor?.(q.p); if (this.tells) this.toast({ icon: 'wait', who: q.p.soul.id, text: `${q.p.soul.name} has a question for you`, tone: 'calm', wait: q.waits[0].id }) } } this.opened = true
    const over = new Map(); for (const w of waits.others) for (const to of w.to) if (!over.has(to) && to !== this.me) over.set(to, { to, cost: w.cost }); if (stage.queue) stage.queue.more = [...over.values()]; this.tell('waits', waits.mine)
  }
  async answer(id, choice, text) {
    const q = this.staff?.waiting(id), r = await this.waits.answer(id, choice, text), { bits, names, noise, game } = this.stage; if (!r.ok) { noise?.no?.(); return r }
    // it reached them for real: a high five, and they go back to work
    const p = q?.p; if (p) { const { me } = game, near = p.at.distanceTo(me.pos) < 4 && me.mode === 'walk' && p.floor === me.floor; if (near) { me.turn = atan2(p.at.x - me.pos.x, p.at.z - me.pos.z); if (choice === 'no') { p.robot?.play('complain', { loop: false, then: 'idle', again: true }); p.robot?.feel('thinking', 2) } else { me.robot.play('highfive', { loop: false, then: 'idle', again: true, fade: 0.1 }); me.busy = 1.3; me.act = 'wave'; p.turn = atan2(me.pos.x - p.at.x, me.pos.z - p.at.z); p.robot?.play('highfive', { loop: false, then: 'cheer', again: true, fade: 0.1 }); p.robot?.feel('joy', 3); setTimeout(() => { noise?.clap?.(p.at); bits?.burst({ at: { x: (p.at.x + me.pos.x) / 2, y: me.pos.y + 1.4, z: (p.at.z + me.pos.z) / 2 }, kind: 'star', n: 14, fast: 2 }) }, 480) } } names?.jokes(p, choice === 'no' ? 'ok!' : 'thank you!', { tone: 'joy' }) } return r
  }
  // ---- what one can buy and wear
  worn() { return this.link?.person(this.me)?.avatar?.worn ?? {} }
  // (whoever tries an outfit sees the hat that belongs to it, not their own; with a whole set on, `also` says what is in every other place)
  dress() { const { mine } = this.stage.people, t = this.trying; if (!mine) return; mine.worn = { ...this.worn(), ...(t && { ...(t.slot === 'outfit' && { hat: null }), [t.slot]: t.id, ...this.also }) }; mine.pet_ = t?.tab === 'pets' ? t.id : (t && this.also?.pet) ?? this.worn().pet ?? this.link?.person(this.me)?.avatar?.companion ?? null }
  try(item, also = null) { this.trying = item ?? null; this.also = item ? also : null; this.dress(); this.link?.shopping?.(!!item, item?.id); this.tell('trying', this.trying) }
  async act(type, fields) { const r = await this.link.act(type, fields); if (!r.ok) this.stage.noise?.no?.(); return r }
  async buy(item) { const r = await this.act('buy', { item: item.id ?? item }); if (r.ok) { await this.bare(item); this.try(null); this.tell('bought', item); this.stage.market?.bought?.(item) } return r }
  async wear(item, on = true) { const r = await (on ? this.act('wear', { item: item.id ?? item }) : this.act('unwear', { slot: item.slot })); if (r.ok && on) await this.bare(item); return r }
  // an outfit has a hat of its own: what one wore on the head comes off for it. A hat that one puts on later goes over it
  bare(item) { return item.slot === 'outfit' && this.worn().hat ? this.act('unwear', { slot: 'hat' }) : null }
  // from head to toe: buys what is not mine yet, puts everything on, and takes off what is not part of it
  async dressAll(items, stand) {
    const off = ['hat', 'back', 'aura'].filter(slot => this.worn()[slot] && !items.some(i => i.slot === slot)); for (const i of items) if (!['mine', 'free'].includes(stand(i).is)) { const r = await this.act('buy', { item: i.id }); if (!r.ok) return r }
    for (const i of items) { const r = await this.act('wear', { item: i.id }); if (!r.ok) return r } for (const slot of off) await this.act('unwear', { slot }); this.stage.market?.bought?.(items[0], { ...Object.fromEntries(['hat', 'back', 'aura'].map(slot => [slot, null])), ...Object.fromEntries(items.map(i => [i.slot, i.id])) }); this.try(null); return { ok: true }
  }
  show(item, on = true) { return this.act(on ? 'show' : 'hide', { item: item.id ?? item }) }
  /** For the desk of an agent of mine (screens/for-agent.js): buy, show, hide, wear, unwear, or give it a thing of mine; back: it is mine again */
  async forAgent(what, item, who) { const back = what === 'back', r = await this.act(back ? 'give' : what, { ...(what === 'unwear' ? { slot: item.slot } : { item: item.id }), for: who, ...(back && { back }) }); if (r.ok && what === 'give') this.stage.director?.thanks(who, { ref: item.id, title: item.name }); return r }
  async donate(upgrade, coins) { const r = await this.act('donate', { upgrade: upgrade.id ?? upgrade, coins }); if (r.ok) this.tell('donated', { upgrade, coins }); return r }
  async card(card) { const r = await this.act('buy_collectible', { card: card.id ?? card }); if (r.ok) { this.tell('bought', card); this.stage.market?.bought?.(card) } return r }
  async hello(person, coins = 0) { const r = await this.act('hello', { person, ...(coins && { coins }) }); if (r.ok) this.wave(person); return r }
  async clap(person) { const r = await this.act('clap', person ? { person } : {}); if (r.ok) { const p = this.staff?.by.get(person), { bits, noise, game } = this.stage; game.me.robot.play('cheer', { loop: false, then: 'idle', again: true }); game.me.busy = 1.2; game.me.act = 'laugh'; if (p) { bits?.burst({ at: { x: p.at.x, y: p.at.y + 1.7, z: p.at.z }, kind: 'heart', n: 8, fast: 0.9, up: 1.8 }); noise?.clap?.(p.at); p.robot?.feel('joy', 3) } } return r }
  wave(person) { const p = this.staff?.by.get(person), { me } = this.stage.game; if (p) me.turn = atan2(p.at.x - me.pos.x, p.at.z - me.pos.z); me.robot.play('wave', { loop: false, then: 'idle', again: true }); me.busy = 1; me.act = 'wave'; me.feel('joy', 2); if (p?.robot) { p.robot.play('wave', { loop: false, then: p.clip, again: true }); p.robot.feel('joy', 3) } this.stage.together?.did('wave', person) }
  // with what I carry, a rubber chicken for example: harmless, but one hears it (smacks.js)
  smack(person, again = 0) {
    const { game, people, smacks, together } = this.stage, p = this.staff?.by.get(person), { me } = game; if (!p || me.mode !== 'walk' || me.floor !== p.floor) return false; if (p.at.distanceTo(me.pos) > 2.3) { if (again < 3 && this.go({ person })) game.after = () => this.smack(person, again + 1); return again < 3 }
    me.turn = atan2(p.at.x - me.pos.x, p.at.z - me.pos.z); smacks.tap(people.mine, p); me.busy = 1.4; me.act = null; me.feel('excited', 2); together?.did('smack', person); return true
  }
  // ---- the red button. flight → { phase: filling | ready | countdown | film | space | join, left, fuel, goal, number, by, crew, place } or null
  get flight() { return this.stage.together?.state ?? null }
  press() { return this.stage.launch.press() }
  film(on) { this.stage.game.show_?.(on) }
}
export { DESKS, postAt, FH }
