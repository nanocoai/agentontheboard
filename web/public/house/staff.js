// SPDX-License-Identifier: Apache-2.0
// Who is where in the house, and why. As in the Tower (office/staff.js) everybody does what the feed says; only the places are
// others: sixteen desks on each floor, the coffee bar, the lounge, the court, the library, the garden on the roof, and the lift.
import { chance, hash } from '../office/plan-feed.js'
import { joined } from '../link/who.js'
import { MID } from '../office/plan.js'
import { DOES, Staff, wrap } from '../office/staff.js'
import { Aside } from './aside.js'
import { RISE, standable } from './plan.js'
import { LINE, OUT, Ways } from './ways.js'
const { abs, atan2, exp, floor, hypot, max, min, PI } = Math, clamp = (x, a, b) => max(a, min(b, x))
// how much each place is liked in a break, and what one does there
const LIKED = { coffee: 3.6, sofa: 3, chair: 2.2, window: 2.6, board: 0.8, books: 1.4, rail: 1, stand: 0.8, watch: 1, bag: 2, meet: 1.6, table: 1.4, read: 2, eat: 2.4, play: 0.7, edge: 2.2, lounge: 2.8, float: 3.4, bar: 2.2, steps: 1.2, film: 3.6, corn: 2, cookie: 1.8, machine: 3, whack: 2, collector: 2.6, dance: 2.8, hockey: 2.4, pit: 3.2, lunch: 3.4, cook: 1.6, soup: 1.4, fridge: 1.6, menu: 1.2, koi: 2.2, wade: 2.6, grass: 2.4, ball: 3, keeper: 3, warm: 1.6, slides: 1.8 }
const DOING = { sip: ['sip', 0.8, ['content', 'happy']], sit: ['sit', 0.7, ['content', 'happy', 'neutral', 'wonder']], idle: ['idle', 1, ['wonder', 'content', 'happy']], talk: ['talk', 0.85, ['happy', 'excited', 'wonder', 'neutral']], cheer: ['cheer', 0.8, ['joy', 'excited']], pong: ['pong', 1, ['excited', 'joy']], dance: ['dance', 1, ['joy', 'excited', 'happy']], type: ['type', 1, DOES.type[2]] }
const BREAK = 170_000 // about how long somebody stays at one place in a break
const seatIn = q => !!q && (!!q.sit || q.desk !== undefined) && !q.lie // does one sit there?
const LOOK = 0.4 // where the eye is, as seen from the middle of a floor: people who talk turn a little to it
export class Crew extends Staff {
  paths() { return new Ways(this.tower) }
  kind(f) { return this.tower.byFloor[f][0].kind }
  goal(p, now) {
    const { id } = p.soul, desk = this.desk(id), slot = floor(now / BREAK + chance(id, 21)), moods = (l, k = 0) => l[hash(`${id} ${slot} ${k}`) % l.length]
    if (p.visit) return p.visit; const at = (kind, more) => desk && { key: `desk ${kind} ${desk.place.id} ${desk.i}`, place: desk.place, i: desk.i, ...more }
    if (p.state === 'working') return at('work', { clip: 'type', speed: 0.94 + chance(id, 2) * 0.12, mood: moods(DOES.type[2]) })
    const wanted = this.wanted === id /* somebody builds its desk (at-desk.js) */; if (p.state === 'around' && !wanted) { const g = this.pause(p, slot); if (g) return g }
    if (p.state === 'away' || p.state === 'around' && (wanted || !joined(this.feed))) return at('rest', { clip: 'sit', speed: 0.6, mood: 'content' }) // (nothing is free, and nobody can say that they sleep)
    return at('sleep', { clip: 'sit', speed: 0.35, mood: 'asleep' })
  }
  // a break: on one's own floor, now and then in the garden on the roof, and often in what the office built together
  pause(p, slot) {
    const meal = this.meal && this.table(p); if (meal) return meal; const { id } = p.soul, home = this.plan.seats.get(id)?.f ?? 0, key = `${id} ${slot}`, halls = this.plan.floors.filter(q => q.kind === 'hall'), way = chance(key, 33), f = way < 0.13 ? this.tower.floors : halls.length && way < 0.5 ? halls[floor(chance(key, 35) * halls.length)].f : home, place = this.tower.byFloor[f][0], list = []
    this.spots(place).forEach((q, i) => { let like = LIKED[q.what]; if (!like || q.desk !== undefined) return; if (q.what === 'play') { const other = this.spots(place).findIndex((o, k) => o.what === 'play' && k !== i), who = this.taken.get(place.id * 64 + other); like = who && who !== p ? 9 : like } list.push([like * (0.25 + chance(`${key} ${i}`, 37)), i, q]) }); list.sort((a, b) => b[0] - a[0])
    for (const [, i, q] of list) if (this.free(place, i, p)) { const [clip, speed, moods] = DOING[q.clip] ?? DOING.idle; return { key: `spot ${place.id} ${i}`, place, i, clip, speed: speed * (0.94 + chance(key, 39) * 0.12), mood: moods[hash(key) % moods.length] } } return null
  }
  /** Somebody rang: for so many seconds whoever is on a break eats on floor f, as long as there are seats. Then everybody goes back to what they did. */
  lunch(f, long) { this.meal = { f, until: this.t + long }; this.each(p => { if (p.state === 'around' && !p.visit && !p.remote) this.aim(p) }) }
  table(p) {
    const { f, until } = this.meal; if (this.t > until) { this.meal = null; return null } if (p.goal?.meal === f) return p.goal; const [place] = this.tower.byFloor[f], [i] = this.spots(place).map((q, i) => [i, q.what === 'lunch' ? chance(`${p.soul.id} ${i}`, 45) : 9]).filter(([i, l]) => l < 9 && this.free(place, i, p)).sort((a, b) => a[1] - b[1])[0] ?? []
    return i === undefined ? null : { key: `meal ${place.id} ${i}`, meal: f, place, i, clip: 'sit', speed: 0.9, mood: 'excited', hurry: 1.5 }
  }
  // does anybody look when somebody goes from here to there?
  seen(p, g) { const { game, launch } = this.stage, { tower } = this; if (!game || launch?.film || this.people.flying || document.hidden) return false; const l = tower.looks; return !!(l[floor(p.floor)] || l[g.place?.floor ?? g.floor]) }
  hall(p) { p.place = null; p.A = PI / 2; p.half = PI; p.zone = 0 }
  // whoever talks to somebody stands half turned to us, so that one sees the face
  spot(g) { const o = super.spot(g); if (g.visit) { const d = wrap(LOOK - o.turn); o.turn += clamp(d, -0.62, 0.62) } return o }
  // the first one beside the chair, where one sees them best, then the other side, then behind; nobody stands in the way of somebody else
  beside(id) {
    const l = (this.sides ??= new Map()).get(id); if (l) return l; const d = this.desk(id), { x, z } = d.spot, { ways } = this, own = [[-1.5, 0.35], [1.5, 0.35], [-0.95, -1.25], [0.95, -1.25], [-0.6, 2.1], [0.6, 2.1]].map(([a, b]) => ways.around(d.place, x + a, z + b, 1, { from: 0, off: 0, far: 0.55 })[0]).filter(Boolean), out = []
    for (const q of own) if (out.every(o => hypot(o[0] - q[0], o[1] - q[1]) > 0.8)) out.push(q); for (const q of ways.around(d.place, x, z, 6, { from: 1.2, off: 0.95, taken: out })) out.push(q); this.sides.set(id, out); return out
  }
  /** Somebody comes over to where I am just now (office.js, nudged), and there(p) when they stand beside me. After it, back(p): to my desk if they wait there, else to what they did. */
  over(p, there) {
    const { me } = this.stage.game, place = this.tower.byFloor[me.floor]?.[0]; if (!place || p.remote) return false; const { x } = me.pos, z = me.pos.z + MID, at = this.ways.around(place, x, z, 1, { from: 0.95, off: 0, prefer: [x + (p.at.x < x ? -1.1 : 1.1), z + 0.5] })[0]; if (!at) return false
    p.visit = { key: `over ${performance.now()}`, visit: this.link.me, errand: true, fixed: p.visit?.fixed, k: p.visit?.k, place, x: at[0], z: at[1], turn: atan2(x - at[0], z - at[1]), clip: 'idle', speed: 1, mood: 'happy', hurry: 1.7, there: () => there(p) }; this.aim(p); return true
  }
  back(p) { if (!p.visit?.errand) return; const { fixed } = p.visit; p.visit = null; if (fixed) this.line(this.stage.office.waits?.mine ?? []); if (!p.visit) this.aim(p) }
  // somebody new comes with the lift, in the morning of their first day. Several at once: one beside the other
  aim(p, first = false) { if (p.come && !p.goal && !p.at.lengthSq()) { const t = performance.now(), n = this.nth = t - (this.last ?? -1e9) < 1500 ? this.nth + 1 : 0, [x, z] = LINE[n % LINE.length]; this.last = t; p.late = n * 1.3; p.at.set(OUT[0] + x, 0, OUT[1] + z); p.floor = 0 } super.aim(p, first) }
  put(p) { p.lift = undefined; super.put(p) }
  send(p) {
    const g = p.goal, { at, turn, q } = this.spot(g), { place, hurry = 1 } = g, to = { floor: place.floor, x: at.x, z: at.z, place, ...(seatIn(q) && { y: at.y, seat: { x: at.x, z: at.z, turn } }) }; if (p.trip?.change(to, hurry)) return this.off(p)
    const { seat } = p, sat = seat && hypot(seat.x - p.at.x, seat.z - p.at.z) < 0.1 ? { y: p.at.y, seat } : null
    this.stop(p); p.trip = this.ways.go({ floor: clamp(Math.round(p.floor), 0, this.tower.floors), x: clamp(p.at.x, -9.6, 14.6), z: clamp(p.at.z, -6.6, 9.4), place: p.place, ...sat }, to, { hurry }); p.lift = undefined; this.off(p)
  }
  // where they sit now: they get up again to the free side of it
  settle(p) { super.settle(p); p.seat = seatIn(p.spot) ? { x: p.at.x, z: p.at.z, turn: p.turn } : null; p.dodge?.rest(9) }
  off(p) { const g = p.goal; p.sits = p.walks = false; p.spot = null; p.base = null; p.give = null; delete p.lean; p.mood = g.way ?? (g.visit ? 'excited' : 'happy'); p.robot?.feel(p.mood); this.trips.add(p); this.moves(p, p.trip.how) }
  moves(p, how) { const t = p.trip; p.how = how; const walks = how === 'walk'; p.clip = walks ? 'walk' : how === 'glide' ? 'sit' : 'idle'; if (how === 'hop') p.robot?.hop?.(0.5); p.speed = walks ? clamp((t.pace ?? 1.7) / 1.75, 0.6, 2.2) : 1; p.robot?.play(p.clip, { speed: p.speed, fade: 0.16 }) }
  travel(p, dt) {
    if (p.late > 0) { p.late -= dt; if (p.how !== 'wait') this.moves(p, 'wait'); return } // (one after the other)
    const t = p.trip, a = this.beware(p, t, dt); t.step(dt * a.slow); p.at.copy(t.at); p.at.x += a.x; p.at.z += a.z; if (t.turn !== null) p.turn = t.turn; const how = t.how === 'walk' && a.slow < 0.2 ? 'wait' : t.how; if (how !== p.how) this.moves(p, how); const up = t.how === 'lift'; p.lift = up || t.leg === 'in' || t.leg === 'out' ? t.floor : undefined; if (up) this.hall(p); else this.within(p, t.place); p.floor = up ? Math.round(t.floor) : t.floor
    if (t.waited > 16) { this.put(p); return } if (!t.over) return; this.trips.delete(p); p.trip = null; p.lift = undefined; this.within(p, p.goal.place); this.settle(p)
  }
  // Whoever walks goes round those who stand or walk there, and round me (aside.js). On floors that nobody sees they need not
  beware(p, t, dt) {
    const a = p.dodge ??= new Aside(), f = Math.round(p.floor), w = t.trip; if (!['there', 'last'].includes(t.leg) || !w || t.turn === null || !this.tower.looks?.[f]) return a.rest(dt)
    const map = this.ways.map(this.tower.byFloor[f][0]); return a.step(dt, w.at, t.turn, w.long - w.s, this.crowd_(f, p), (x, z) => standable(map, x, z))
  }
  // who is in the way on floor f just now, but for p: whoever stands or walks there, or sits where one can walk (at the edge of the pool)
  crowd_(f, p) {
    const all = this.stands ??= new Map(), map = this.ways.map(this.tower.byFloor[f][0]); let l = all.get(f); if (!l) all.set(f, l = this.people.all.filter(o => !o.pet && (!o.sits || standable(map, o.at.x, o.at.z)) && o.lift === undefined && !o.spot?.lie && !o.fly && Math.round(o.floor) === f).map(o => o.at).concat(this.stage.cars?.round(f) ?? [])); return l.filter(at => at !== p?.at)
  }
  // somebody who walks about with their own keys, on their own screen
  follow(p, dt) {
    if (this.stage.launch?.film) return // (they look at the crane, too)
    const r = p.remote, x0 = p.at.x, z0 = p.at.z; r.since += dt; const late = min(0.35, (performance.now() - r.time) / 1000), x = r.at.x + r.v.x * late, y = r.at.y + r.v.y * late, z = r.at.z + r.v.z * late, k = 1 - exp(-dt * 10), f = clamp(r.f ?? 0, 0, this.tower.floors)
    if (hypot(x - p.at.x, y - p.at.y, z - p.at.z) > 7) p.at.set(x, y, z); else { p.at.x += (x - p.at.x) * k; p.at.y += (y - p.at.y) * k; p.at.z += (z - p.at.z) * k } p.turn += wrap(r.turn - p.turn) * (1 - exp(-dt * 12)); p.floor = f; p.lift = r.do === 'ride' ? clamp(p.at.y / RISE, 0, this.tower.floors) : undefined; p.car = r.n >= 100 ? r.n - 100 : null /* (cars.js) */; this.within(p, this.tower.byFloor[f][0])
    const v = hypot(p.at.x - x0, p.at.z - z0) / max(dt, 1e-3), clip = p.car !== null && this.stage.cars ? 'type' : r.do === 'stand' && v > 0.7 ? 'walk' : r.do === 'sit' && r.n === 2 ? 'type' : ({ walk: 'walk', run: 'walk', sit: 'sit', wave: 'wave', dance: 'dance', laugh: 'cheer', smack: 'smack', point: 'talk' })[r.do] ?? 'idle', speed = p.car !== null ? 0.02 : clip === 'walk' ? (r.do === 'run' ? 2.2 : 1.35) : 1; p.sits = r.do === 'sit'; if (clip !== p.clip || abs(speed - p.speed) > 0.3) { p.clip = clip; p.speed = speed; p.robot?.play(clip, { speed, fade: 0.15 }) }
    if (r.fresh) { r.fresh = false; p.mood = { wave: 'joy', dance: 'excited', laugh: 'joy', sleep: 'asleep' }[r.do] ?? 'happy'; p.robot?.feel(p.mood) }
  }
  update(dt) {
    this.tower.cabin.step(dt); this.stands?.clear(); super.update(dt); this.chairs_()
    const { mine } = this.people, me = this.stage.game?.me; if (mine?.held_ !== undefined && me && !['sit', 'path', 'trip'].includes(me.mode)) this.leave(mine) // (my seat is free again)
  }
  // the furniture knows who sits on it, and a screen is on while somebody works at it
  chairs_() {
    const { tower, plan, by } = this, me = this.link.me, mine = this.stage.game?.me; for (const f of tower.seen ?? []) { const l = plan.floors[f]; if (!l) continue; l.seats.forEach((id, i) => { if (!id) { tower.desk(f, i, 0, 0); return } const own = id === me, p = by.get(id), there = own ? mine?.chair?.how === 'type' && (mine.mode === 'sit' || mine.mode === 'path') : p && !p.trip && !p.remote && p.goal?.i === i && p.goal.place?.floor === f, works = own ? there : p?.state === 'working'; tower.desk(f, i, works ? 1 + (f * 5 + i * 3) % 8 : 0, this.stage.desk?.chair(f, i) ? 2 : there ? 1 : 0) }) }
  }
}
