// SPDX-License-Identifier: Apache-2.0
// Who is in the tower and why they are where they are. Every person and agent of the office is one robot with a desk of its
// own, and does what the feed says: it types while it works, walks about while it is around, naps while it is away and sleeps
// at its desk while it is offline. When that changes it gets up and goes there. Whoever waits for you comes to your desk and
// stays until you answer. Whoever has the tower open themselves is steered by them (the `walk` messages of the live line).
import * as T from 'three/webgpu'
import { FH } from './plan.js'
import { FIRST, LOBBY, chance, hash } from './plan-feed.js'
import { inTower, turnInTower } from './where.js'
import { Ways } from './way.js'
import { ownId } from '../looks/parts.js'
const { sin, cos, atan2, hypot, abs, max, min, PI, floor, exp } = Math, TAU = PI * 2, wrap = a => a - floor(a / TAU + 0.5) * TAU, clamp = (x, a, b) => max(a, min(b, x)), X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0)
// what a place in a room asks for: the move, how fast, the moods that fit (people.js uses it too)
export const DOES = { type: ['type', 1, ['focus', 'happy', 'content', 'thinking', 'neutral']], stype: ['stype', 1, ['focus', 'wonder', 'thinking']], talk: ['talk', 0.85, ['happy', 'excited', 'wonder', 'neutral']], sip: ['sip', 0.8, ['content', 'happy']], sit: ['sit', 0.7, ['content', 'happy', 'neutral']], idle: ['idle', 1, ['wonder', 'content', 'happy']], pong: ['pongready', 1.2, ['excited', 'joy']], dribble: ['dribble', 1, ['joy', 'excited']], sing: ['dance', 0.8, ['excited', 'joy']], sleep: ['idle', 0.5, ['asleep']] }
// where one goes who is around but does not work: how much each kind of room is liked
const LIKED = { kitchen: 5, library: 3, garden: 3, play: 3, meet: 2, theatre: 1.5, studio: 1, lab: 1, podium: 0.6, bigboard: 1.2, patchwall: 0.8, hats: 1, wings: 0.8, petshop: 1.4, depot: 0.6, smackbar: 0.7, gallery: 0.7 }
// what the others send while they walk about themselves, and the move that shows it
const MOVES_ = { stand: 'idle', walk: 'walk', run: 'walk', sit: 'sit', wave: 'wave', dance: 'dance', laugh: 'cheer', ride: 'idle', slide: 'sit', float: 'airplane', throw: 'smack', catch: 'hold', smack: 'smack', point: 'talk', sleep: 'idle' }
const SLOT = 420_000 // about how long somebody stays at one place in a break
// Who looks like what: the character of a pack if it is here already (looks/looks.js brings them), else one of the six: the one that a look
// or the feed names, or one that fits the id. Before all that: a 3D model of their own, as soon as it is here (looks/own.js)
export const castOf = (person, casts) => { const a = person?.avatar, made = a?.look?.model ? casts.indexOf(ownId(a.look.model)) : -1; if (made > 7) return made; const own = casts.indexOf(String(a?.cast ?? '')); if (own > 7) return own; const i = casts.indexOf(a?.look?.body ?? String(a?.cast ?? '').split(':').pop()); return i >= 0 && i < 6 ? i : hash(person?.id ?? '', 3) % 6 }
export class Staff {
  constructor(people, casts) {
    const { stage } = people; Object.assign(this, { people, stage, casts, link: stage.link, tower: stage.tower, plan: stage.plan, by: new Map(), taken: new Map(), trips: new Set(), queue: [], next: 0, t: 0 }); this.ways = this.paths(); this.v = new T.Vector3(); this.q = new T.Quaternion()
    this.sync(true)
  }
  get feed() { return this.link.feed }
  paths() { return new Ways(this.tower) }
  // ---- places
  rooms(f) { return (this.roomsOf ??= [])[f] ??= this.tower.byFloor[f].filter(p => p.room) }
  spots(place) { return this.tower.kinds[place.kind].info.spots }
  // the desk of somebody: its room, the spot of the chair
  desk(id) { const s = this.plan.seats.get(id); if (!s) return null; const place = this.rooms(s.f)[s.r], l = (this.chairs ??= new Map()).get(place.kind) ?? this.spots(place).map((q, i) => [q, i]).filter(([q]) => q.move === 'type'); this.chairs.set(place.kind, l); const [spot, i] = l[s.i % l.length]; return { place, spot, i, seat: s.i } }
  free(place, i, p) { const who = this.taken.get(place.id * 64 + i); return !who || who === p }
  hold(p, place, i) { this.leave(p); const k = place.id * 64 + i; this.taken.set(k, p); p.held_ = k }
  leave(p) { if (p.held_ !== undefined) { this.taken.delete(p.held_); p.held_ = undefined } }
  // the way ends here, wherever that is (and the place in the lift is free: house/ways.js)
  stop(p) { p.trip?.drop?.(); p.trip = null; this.trips.delete(p) }
  // ---- One person's mistake stops nobody else: whoever breaks is at their desk again and goes on from there
  each(f) { for (const p of this.by.values()) try { f(p) } catch (e) { this.broke(p, e) } }
  broke(p, e) {
    if ((this.broken = (this.broken ?? 0) + 1) < 7) console.error('people:', p.goal?.key, p.trip?.leg ?? '', e); try { this.stop(p) } catch { p.trip = null; this.trips.delete(p) }
    p.remote = p.visit = p.goal = p.fly = null; delete p.lean; const d = p.soul && this.desk(p.soul.id); if (!d) return; try { p.goal = { key: 'desk again', place: d.place, i: d.i, clip: p.state === 'working' ? 'type' : 'sit', speed: 0.9, mood: 'neutral' }; this.hold(p, d.place, d.i); this.put(p) } catch (e) { if (this.broken < 7) console.error('people:', e) }
  }
  // ---- the feed changed: people come and go, and everybody looks what to do now
  sync(first = false) {
    const { feed, by, people } = this, seen = new Set(); for (const person of feed.people) if (person.id !== this.link.me) { seen.add(person.id); try { this.know(person, first) } catch (e) { const p = by.get(person.id); if (p) this.broke(p, e); else console.error('people:', person.id, e) } }
    for (const [id, p] of by) if (!seen.has(id)) { this.leave(p); this.stop(p); by.delete(id); people.drop(p) }
    this.each(p => this.aim(p, first)); this.stage.office?.dress()
  }
  // what the feed says of one of them
  know(person, first) {
    const { feed, by, people } = this; let p = by.get(person.id); const soul = { id: person.id, name: person.name, kind: person.kind, owner: person.owner ?? null, me: false, person }
    if (!p) { if (!this.plan.seats.has(person.id)) return; p = people.add({ cast: castOf(person, this.casts), size: 0.965 + chance(person.id, 9) * 0.07, phase: chance(person.id, 4), soul }); by.set(person.id, p); p.come = !first } p.soul = soul; this.dressed(p, person); p.worn = person.avatar?.worn ?? {}; p.pet_ = p.worn.pet ?? person.avatar?.companion ?? null /* the pet from the shop, else the one that belongs to the avatar */
    const pr = feed.presence?.[person.id]; p.state = pr?.state ?? 'offline'; p.doing = pr?.task?.title ?? pr?.activity ?? ''
  }
  // the body and the colours that somebody has now
  dressed(p, person) { const { people, stage } = this, cast = castOf(person, this.casts), style = stage.looks?.style(person) ?? null; if (cast !== p.cast) people.recast(p, cast); if (style !== (p.style ?? null)) { p.style = style; p.robot?.paint?.(style) } }
  // ---- what somebody does now
  goal(p, now) {
    const { id } = p.soul, desk = this.desk(id), slot = floor(now / SLOT + chance(id, 21)), moods = (l, k = 0) => l[hash(`${id} ${slot} ${k}`) % l.length]
    if (p.visit) return p.visit; const at = (kind, more) => desk && { key: `desk ${kind} ${desk.place.id} ${desk.i}`, place: desk.place, i: desk.i, ...more }
    if (p.state === 'working') return at('work', { clip: 'type', speed: 0.94 + chance(id, 2) * 0.12, mood: moods(DOES.type[2]) })
    if (p.state === 'around') { const g = this.pause(p, slot); if (g) return g }
    if (p.state === 'away') { const naps = this.rooms(desk?.place.floor ?? FIRST).filter(r => r.kind === 'nap'); for (const r of naps) { const l = this.spots(r), from = hash(id) % max(1, l.length); for (let k = 0; k < l.length; k++) { const i = (from + k) % l.length; if (this.free(r, i, p)) return { key: `nap ${r.id} ${i}`, place: r, i, clip: 'idle', speed: 0.5, mood: 'asleep' } } } return at('rest', { clip: 'sit', speed: 0.6, mood: 'content' }) }
    return at('sleep', { clip: 'sit', speed: 0.35, mood: 'asleep' })
  }
  // a break: a room one likes on one's own floor, sometimes in the lobby; or a walk around the open middle
  pause(p, slot) {
    const { id } = p.soul, home = this.plan.seats.get(id)?.f ?? FIRST, key = `${id} ${slot}`; if (chance(key, 31) < 0.22) return { key: `walk ${slot}`, walks: true, floor: home, clip: 'walk', mood: 'happy' }
    const f = chance(key, 33) < 0.26 ? LOBBY : home, list = []; for (const place of this.rooms(f)) { const like = LIKED[place.kind]; if (like) this.spots(place).forEach((q, i) => { if (q.lie || q.sing && chance(key, 35) < 0.7) return; list.push([like * (0.25 + chance(`${key} ${place.id} ${i}`, 37)), place, i, q]) }) } list.sort((a, b) => b[0] - a[0])
    for (const [, place, i, q] of list) if (this.free(place, i, p)) { const [clip, speed, moods] = DOES[q.sing ? 'sing' : q.sit ? 'sit' : q.move] ?? DOES.idle; return { key: `spot ${place.id} ${i}`, place, i, clip, speed, mood: moods[hash(key) % moods.length] } } return null
  }
  aim(p, first = false) {
    if (p.remote || this.people.flying && p.goal) return; const g = this.goal(p, this.link.now); if (!g) return; const was = p.goal; if (was?.key === g.key) { if (was.clip !== g.clip || was.mood !== g.mood) { Object.assign(was, g); if (!p.trip) this.settle(p) } return }
    p.goal = g; if (g.i !== undefined && g.place) this.hold(p, g.place, g.i); else this.leave(p)
    if (first || !was && !p.come || !this.seen(p, g)) this.put(p); else this.send(p)
  }
  // up in space nobody walks: whoever is on the way is there at once, and all stay until the tower stands again
  still(on) { if (on) for (const p of [...this.trips]) this.put(p); else for (const p of this.by.values()) if (!p.remote) { p.goal = null; this.aim(p, true) } }
  // does anybody look when it goes?
  seen(p, g) { const { game, launch } = this.stage; if (!game || game.mode !== 'me' || launch?.film || this.people.flying || this.people.hidden) return false; const f = game.me.floor, to = g.floor ?? g.place?.floor ?? 0; return abs(p.floor - f) <= 2 || abs(to - f) <= 2 || (p.floor - f) * (to - f) < 0 }
  // where that is in the tower
  spot(g) {
    const o = this.v; if (g.place) { const q = g.i !== undefined ? this.spots(g.place)[g.i] : null, x = q ? q.x : g.x, z = q ? q.z : g.z, y = q ? q.y ?? 0 : this.ways.ground(g.place, x, z); inTower(g.place.A, g.place.floor, x, y, z, o); return { at: o, turn: turnInTower(g.place.A, q ? q.turn : g.turn ?? 0), q } }
    const a = g.a ?? 0, r = g.r ?? 5.86; o.set(-cos(a) * r, g.floor * FH, -sin(a) * r); return { at: o, turn: g.turn ?? atan2(cos(a), sin(a)), q: null }
  }
  // at once
  put(p) {
    const g = p.goal; this.stop(p); if (g.walks) { this.rounds(p, g.a ?? chance(p.soul?.id ?? String(p.id), 41) * TAU); p.at.set(-cos(p.a) * p.r, p.floor * FH, -sin(p.a) * p.r) } else { const { at } = this.spot(g); p.at.copy(at); if (g.place) this.within(p, g.place); else { p.floor = g.floor; this.hall(p, g.a ?? 0) } } this.settle(p)
  }
  // from here on it walks around the open middle (people.js, walk)
  rounds(p, a, r = 5.98 + chance(String(p.id), 43) * 0.1) { p.floor = p.goal.floor; p.a = a; p.r = r; p.way = p.id % 2 ? 1 : -1; p.go = 0.9; this.hall(p, a) }
  within(p, place) { p.place = place; p.floor = place.floor; p.A = place.A; p.half = place.data[8]; p.zone = place.data[11] }
  hall(p, a) { p.place = null; p.A = a; p.half = PI; p.zone = this.tower.hall }
  // it is there: sit down, turn, begin
  settle(p) {
    const g = p.goal, { turn, q, at } = this.spot(g); p.base = null; p.give = null; p.walks = !!g.walks; p.held = false; p.wait = 0; delete p.lean; p.spot = q; p.sits = !g.walks && (!!q?.sit || !!q?.lie || ['type', 'sit', 'sip'].includes(q?.move)); p.clip = g.clip ?? 'idle'; p.speed = g.speed ?? 1; p.mood = g.mood ?? 'happy'
    if (!g.walks) { p.at.copy(at); p.turn = turn; if (q?.lie) { p.lean = new T.Quaternion().setFromAxisAngle(Y, turn).multiply(this.q.setFromAxisAngle(X, -1.18)); p.at.addScaledVector(this.v.set(0, 1, 0).applyQuaternion(p.lean), -0.62); p.at.y += 0.12 } } if (p.robot) { p.face = undefined; p.robot.play(p.clip, { speed: p.speed }); p.robot.feel(p.mood); if (p.lean) p.robot.group.quaternion.copy(p.lean) } g.there?.(p)
  }
  // on foot, and through the open middle if it is on another floor
  send(p) {
    const g = p.goal, { at } = this.spot(g), a = g.walks ? atan2(-p.at.z, -p.at.x) : 0; if (g.walks) g.a = a; const to = g.walks ? { floor: g.floor, x: -cos(a) * 5.98, z: -sin(a) * 5.98, place: null } : { floor: g.place?.floor ?? g.floor, x: at.x, z: at.z, place: g.place ?? null }
    p.trip = this.ways.go({ floor: p.floor, x: p.at.x, z: p.at.z, place: p.place ?? null }, to, { hurry: g.hurry ?? 1 }); p.sits = p.walks = false; p.spot = null; p.base = null; p.give = null; delete p.lean; p.mood = g.way ?? (g.visit ? 'excited' : 'happy'); p.robot?.feel(p.mood); this.trips.add(p); this.moves(p, 'walk')
  }
  moves(p, how) { const t = p.trip; p.how = how; p.clip = how === 'fly' ? 'airplane' : 'walk'; p.speed = how === 'fly' ? 1.1 : clamp(t.pace / 1.75, 0.6, 2.4); if (how !== 'fly') delete p.lean; p.robot?.play(p.clip, { speed: p.speed, fade: 0.14 }) }
  travel(p, dt) {
    const t = p.trip; t.step(dt); p.at.copy(t.at); if (t.turn !== null) p.turn = t.turn; if (t.how !== p.how) { if (t.how === 'fly') this.stage.noise?.whoosh?.(p.at); this.moves(p, t.how) }
    if (t.how === 'fly') { p.floor = clamp(floor((p.at.y + 1.2) / FH), 0, this.tower.floors); this.hall(p, atan2(-p.at.z, -p.at.x)); (p.lean ??= new T.Quaternion()).setFromAxisAngle(Y, p.turn).multiply(this.q.setFromAxisAngle(X, clamp(0.95 - t.climb * 0.75, -0.2, 1.35))) } else if (t.place) this.within(p, t.place); else { p.floor = max(0, Math.round(p.at.y / FH)); this.hall(p, atan2(-p.at.z, -p.at.x)) }
    if (t.over) { this.trips.delete(p); p.trip = null; const g = p.goal; if (g.walks) this.rounds(p, atan2(-p.at.z, -p.at.x), hypot(p.at.x, p.at.z)); else if (g.place) this.within(p, g.place); this.settle(p) }
  }
  // ---- visits: to the desk of somebody, for a while or until it is over
  // to: a person's id. who comes stands beside the chair and talks. until: seconds, or null for "until sent home"
  visit(p, to, { long = 9, mood = 'excited', clip = 'talk', then = null, hurry = 1.25, there = null } = {}) {
    if (!p || p.remote || p.visit?.fixed || this.people.flying) return false; const d = this.desk(to); if (!d) return false; const l = this.beside(to), k = (this.count = (this.count ?? 0) + 1) % l.length, at = l[k] ?? l[0]; if (!at) return false
    p.visit = { key: `visit ${to} ${this.link.now}`, visit: to, place: d.place, x: at[0], z: at[1], turn: atan2(d.spot.x - at[0], d.spot.z - at[1]), clip, speed: 0.9, mood, hurry, there: () => { if (p.visit?.over === undefined && long !== null) p.visit.over = this.t + long; there?.(p) }, then }; this.aim(p); return true
  }
  home(p) { if (!p.visit) return; const { then } = p.visit; p.visit = null; then?.(p); this.aim(p) }
  // good places to stand beside somebody's chair: nobody stands on the chair of a neighbour
  beside(id) { const l = (this.sides ??= new Map()).get(id); if (l) return l; const d = this.desk(id), t = d.spot.turn, taken = this.spots(d.place).map(q => [q.x, q.z]), o = this.ways.around(d.place, d.spot.x, d.spot.z, 7, { from: 0.86, off: 0.92, taken, prefer: [d.spot.x - sin(t) * 0.7 + cos(t) * 0.8, d.spot.z - cos(t) * 0.7 - sin(t) * 0.8] }); this.sides.set(id, o); return o }
  // Those who wait for you stand at your desk, the longest first. waits: [{ id, from, … }] (link/waits.js)
  line(waits) {
    const me = this.link.me; if (!me || !this.plan.seats.has(me)) return; const seats = this.beside(me), d = this.desk(me), want = new Map(); this.queue = []; for (const w of waits) { const p = this.by.get(w.from); if (!p) continue; let q = this.queue.find(q => q.p === p); if (q) { q.waits.push(w); continue } const k = this.queue.length; if (k >= seats.length) break; q = { p, waits: [w], at: seats[k], k }; this.queue.push(q); want.set(p, q) }
    for (const p of this.by.values()) if (p.visit?.fixed && !want.has(p)) this.home(p)
    for (const q of this.queue) { const { p, at, k } = q; if (p.remote) continue; if (p.visit?.fixed && p.visit.k === k) continue; p.visit = { key: `line ${k}`, k, fixed: true, visit: me, place: d.place, x: at[0], z: at[1], turn: atan2(d.spot.x - at[0], d.spot.z - at[1]), clip: k ? 'idle' : 'talk', speed: 0.9, mood: k ? 'wonder' : 'excited', hurry: 1.2 }; this.aim(p) }
  }
  // where a waiting one stands: for the hourglass over its head, and to walk there
  waiting(id) { return this.queue.find(q => q.waits.some(w => w.id === id)) ?? null }
  // ---- who walks about themselves: m as the live line brings it
  steer(m) {
    const p = this.by.get(m.person); if (!p) return; if (m.on === false) { if (!p.remote) return; p.remote = null; p.goal = null; delete p.lean; p.come = true; const g = this.goal(p, this.link.now); this.aim(p, !g); return } if (!Array.isArray(m.p)) return
    const fresh = !p.remote, r = p.remote ??= { at: new T.Vector3(), turn: 0, v: new T.Vector3() }, now = performance.now(); r.v.set(m.p[0], m.p[1], m.p[2]).sub(r.at); const gap = r.time ? clamp((now - r.time) / 1000, 0.05, 0.6) : 0.3; r.v.divideScalar(gap); if (r.v.length() > 14) r.v.set(0, 0, 0); r.at.set(m.p[0], m.p[1], m.p[2]); r.turn = m.p[3] ?? 0; r.do = m.do; r.f = m.f; r.n = m.n; r.to = m.to; r.throw = m.v; r.time = now; r.old = false
    if (fresh) { this.leave(p); this.stop(p); p.visit = null; p.sits = p.walks = false; p.spot = null; delete p.lean; if (!this.near(p, r.at)) p.at.copy(r.at) } if (r.do !== r.did) { r.did = r.do; r.since = 0; p.remote.fresh = true }
  }
  near(p, at) { return p.at.distanceTo(at) < 9 }
  // the line broke or came back: who walks about now is what the office says from here on. Whoever it does not name again is not walking any more
  doubt() { for (const p of this.by.values()) if (p.remote) p.remote.old = true }
  sure() { for (const p of this.by.values()) if (p.remote?.old) this.steer({ person: p.soul.id, on: false }) }
  // people came or went and the rooms stayed as they are: the new seats. Whoever sits elsewhere now goes there
  reseat(seats) { this.plan.seats = seats; this.sides?.clear(); this.sync() }
  follow(p, dt) {
    const r = p.remote, old = this.v.copy(p.at); r.since += dt; const late = min(0.35, (performance.now() - r.time) / 1000), x = r.at.x + r.v.x * late, y = r.at.y + r.v.y * late, z = r.at.z + r.v.z * late, k = 1 - exp(-dt * 10); if (hypot(x - p.at.x, y - p.at.y, z - p.at.z) > 7) p.at.set(x, y, z); else { p.at.x += (x - p.at.x) * k; p.at.y += (y - p.at.y) * k; p.at.z += (z - p.at.z) * k }
    p.turn = p.turn + wrap(r.turn - p.turn) * (1 - exp(-dt * 12)); p.floor = clamp(r.f ?? floor((p.at.y + 0.5) / FH), 0, this.tower.floors); const rr = hypot(p.at.x, p.at.z); if (rr > 6.4) { const place = this.stage.game?.me.room(p.floor, atan2(-p.at.z, -p.at.x)); if (place) { p.A = place.A; p.half = place.data[8]; p.zone = place.data[11]; p.place = place } } else this.hall(p, atan2(-p.at.z, -p.at.x))
    const v = hypot(p.at.x - old.x, p.at.z - old.z) / max(dt, 1e-3), clip = r.do === 'stand' && v > 0.7 ? 'walk' : r.do === 'sit' && r.n === 2 ? 'type' : MOVES_[r.do] ?? 'idle', speed = clip === 'walk' ? (r.do === 'run' ? 2.2 : 1.35) : 1; p.sits = r.do === 'sit'; if (clip !== p.clip || abs(speed - p.speed) > 0.3) { p.clip = clip; p.speed = speed; p.robot?.play(clip, { speed, fade: 0.15 }) }
    if (r.fresh) { r.fresh = false; const mood = { wave: 'joy', dance: 'excited', laugh: 'joy', sleep: 'asleep', slide: 'excited', float: 'wonder' }[r.do]; p.mood = mood ?? 'happy'; p.robot?.feel(p.mood) }
  }
  // ---- every frame
  update(dt) {
    this.t += dt; for (const p of this.trips) try { this.travel(p, dt) } catch (e) { this.broke(p, e) } let n = 0; this.each(p => { if (!(abs(p.at.x + p.at.y + p.at.z) < 1e6)) { if (!this.lost) console.error('people:', p.goal?.key, 'is nowhere'); this.lost = true; p.goal = p.remote = p.fly = null; delete p.lean; p.at.set(0, 0, 0); this.aim(p, true) } if (p.remote) { this.follow(p, dt); n++ } else if (p.visit && p.visit.over !== undefined && this.t > p.visit.over && !p.trip) this.home(p) }); this.here = n
    // now and then somebody finishes a break or begins one
    this.next -= dt; if (this.next <= 0) { this.next = 2.5; this.each(p => { if (p.state === 'around' && !p.visit && !p.trip && !p.remote) this.aim(p) }) }
  }
}
export { wrap }
