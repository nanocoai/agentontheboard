// SPDX-License-Identifier: Apache-2.0
// What people have at their desks in the house: what they show of what they own stands on their desk and beside it, they sit on the chair they
// bought and type on their own keyboard, the cards they won stand in front, and whoever has a pet has a basket for it. What is shown, and how
// many, is the same as in the Tower (office/desk.js); only the desks are others. What the house has put there itself makes room (house.bare,
// house.desk). What stands on the floor is in the way of whoever walks by: they go around it.
//   desk.chair(f, i)   does somebody at desk i of floor f sit on a chair of their own?
//   desk.map(place)    the name of the net of ways of a floor, with all that stands there now (plan.js: HARD)
//   desk.tell(f, see)  everything on floor f that one can tap on
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { CHAIR, Desk, HIPS } from '../office/desk.js'
import { LIKE } from '../office/pets.js'
import { MARK } from './moves.js'
import { DESKS, HARD, RISE, X0, X1, Z0, Z1, hardOf, ownOf } from './plan.js'
const { PI, abs, exp, hypot, max, min, round } = Math
// all in metres from the middle of a desk: x to our right, z to us, y over the boards of the floor. Whoever sits there looks to us
const TOP = 0.778, SEAT = -0.95, DOWN = 0.785
const TABLE = 'table' in MARK // can the house take its own table away too (bare: 8)? Else a desk that can stand up stays down: under it one would see the other one
// What the house has put on desk i itself (tools/house/build.js): in which part of the desk, and its box. Whatever somebody shows stands beside it as long
// as there is room: whoever buys a duck still has the lamp. GONE: what house.bare takes away (paint.js), one part of a desk at a time
const LAMP = [0.76, 0.24, 0.94, 0.47], MUG = [0.65, -0.2, 0.79, 0.02], PLANT = [0.55, 0.06, 1.1, 0.6], FERN = [-1.1, 0.06, -0.55, 0.6], BOOKS = [0.07, 0.2, 0.37, 0.44], PHOTO = [-0.2, 0.3, -0.04, 0.42], WIDE = [-0.97, 0, 0.05, 0.45] /* three screens */
const own = i => [['right', MUG], ...(i % 3 ? [] : [['right', LAMP]]), ...(i % 3 === 1 ? [i % 2 ? ['left', FERN] : ['right', PLANT]] : []), ...(i % 4 === 3 || i === 6 ? [['books', BOOKS]] : []), ...(i % 4 && i !== 6 && i !== 13 ? [] : [['photo', PHOTO]])]
const GONE = { right: 1, keys: 2, screens: 4, table: 8, books: 16, left: 32, photo: 64 }, ALL = TABLE ? 127 : 119
const FREE = [[0.56, 0.2], [0.3, 0.3], [0.84, 0.3], [0.82, -0.32]], BACK = [...FREE].reverse(), over = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
// where things stand when there is no room beside them: the tallest first, they get the places at the back
const FEW = [[0.8, -0.24], [0.55, 0.1], [0.84, 0.2]], MANY = [[0.92, -0.3], [0.62, -0.28], [0.9, 0.08], [0.58, 0.08], [-0.92, 0.24]], CARDS = [[0.22, 0.36], [0, 0.4], [0.43, 0.41]]
// beside the desk at its right, seen by us: in front, behind; then beside the chair. (Never at the left: between two desks there must be a way)
const SIDE = [[1.05, 0.2, 1], [1.05, -0.36, 1], [-0.36, -1, -1], [0.36, -1, 1]]
const SMALL = phone ? 21 : 31, BIG = phone ? 34 : 58 // from how far away (metres, for eyes with the lens of the Tower) one still sees what stands on a desk, and what is as big as a chair
const V = new T.Vector3(), BALL = new T.Sphere(), hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h ^ h >>> 13) >>> 0) / 4294967296 }
const clear = (boxes, x, z, r) => x > X0 + r && x < X1 - 0.15 - r && z > Z0 + r && z < Z1 - 0.3 - r && boxes.every(([x0, z0, x1, z1]) => hypot(max(x0 - x, 0, x - x1), max(z0 - z, 0, z - z1)) >= r)
export class Desks extends Desk {
  constructor(stage) { super(stage); this.chairs = new Set(); (stage.office.points ??= []).push(see => { const { eye, house } = stage; if (eye.floor < house.n) this.tell(eye.floor, see) }) }
  // ---- whose desk is it
  sort() {
    this.made = this.version; const { link: { feed }, people: { staff }, house } = this.stage; this.who = new Map(); this.catalog = new Map((feed.shop?.catalog ?? []).map(i => [i?.id, i])); this.cards = new Map(); for (const c of feed.collectibles?.cards ?? []) if (c?.owner && c.item) (this.cards.get(c.owner) ?? this.cards.set(c.owner, []).get(c.owner)).push(c.item)
    if (staff) for (const [id, s] of staff.plan.seats) { const p = house.byFloor[s.f]?.[0]; if (!p) continue; let l = this.who.get(p.id); if (!l) this.who.set(p.id, l = []); l[s.i] = id }
  }
  body(place, i) { const { people, link } = this.stage, id = this.who.get(place.id)?.[i]; return HIPS[(id === link.me ? people.mine : people.staff?.by.get(id))?.cast] ?? null }
  // ---- one desk, worked out once
  lay(place, i, o) {
    if (!o) return null; const { items } = this, d = DESKS[i], f = place.floor, out = { list: [], lift: [], bits: 0, set: false, chair: null, up: null, pet: null, bag: 1, hard: [], id: o.id }, E = id => items.about(id), at = (x, y, z) => new T.Vector3(d.x + x, f * RISE + y, d.z + z), size = id => items.size(id)
    const put = (id, x, y, z, { big = false, lift = false, ...how } = {}) => { const q = items.fixed(id, { at: at(x, y, z), place, ...how }); if (!q) return null; q.what = id; q.big = big; out.list.push(q); if (lift) out.lift.push(q); return q }
    // a desk of their own stands where the one of the house was. One that can stand up lifts all that is on it
    let top = TOP; const set = o.set && items.find(o.set), screens = o.gear.find(id => E(id).replaces === 'monitor')
    if (set) { top = E(o.set).top ?? TOP; const q = put(o.set, 0, 0, 0, { turn: PI, bare: !!screens, big: true }); out.set = true; if (top > 0.85) out.up = { q, x: top, to: top, top } }
    const slots = set ? MANY : FEW, n = o.top.slice().sort((a, b) => size(b).h - size(a).h), keys = o.gear.find(id => E(id).replaces === 'keyboard')
    const beside = set ? null : this.beside(i, n, o.cards.length, !!screens); n.forEach((id, k) => { const s = (beside?.at ?? slots)[k]; if (s) put(id, s[0], top, s[1], { turn: (hash(`${o.id} ${id}`) - 0.5) * 0.5 - s[0] * 0.15, lift: true }) }); o.cards.forEach((id, k) => { const [x, z] = CARDS[k]; put(id, x, top, z, { turn: (hash(`${o.id} ${id}`) - 0.5) * 0.3, size: 0.5, lift: true }) })
    if (keys && !set) put(keys, -0.05, TOP + 0.003, -0.27, { turn: PI, size: 1.07, lift: true }); if (screens) put(screens, set ? 0 : -0.46, top, set ? 0.12 : 0.17, { turn: PI - (set ? 0 : 0.3), lift: true })
    out.bits = set ? ALL : beside.bits + (keys ? GONE.keys : 0) + (screens ? GONE.screens : 0)
    // the chair: as wide as the one who sits on it, and so far back that its back is behind theirs
    let wide = 0; if (o.chair) { const name = items.find(o.chair), [arms, deep, high] = CHAIR[name] ?? [0, 0.3, 1], b = this.body(place, i) ?? HIPS[0], kx = arms ? min(1.75, max(1.1, (b[0] + 0.01) / arms)) : 1.12, kz = arms ? 1.22 : 1.1, back = max(0, b[1] + (o.worn.back === 'cape' ? 0.085 : 0.03) - deep * kz); wide = size(o.chair).w / 2 * kx; put(o.chair, 0, 0, SEAT - back, { stretch: [kx, 1.04, kz], big: true }); out.chair = { high: high > 1.2 ? high * 1.04 : 0, back: back + deep * kz, name } }
    // on the floor: the basket gets the best place, then what they show there. `r` is how much room it takes, `foot` how much of that is in one's way (a plant is wide only over the ground)
    const boxes = [...hardOf(place.kind), ...this.stage.upgrades?.hard(place) ?? []], stand = (r, foot = r) => { const over = E(o.set ?? '')?.floorX ? 0.1 : 0; for (const [x, z, side] of SIDE) { const X = side * (abs(x) + (abs(x) > 1 ? over : max(0, wide - 0.36)) + r + 0.03), on = clear(boxes, d.x + X, d.z + z, foot) && out.hard.every(h => hypot(h.x - X, h.z - z) > h.r + r); if (on) { out.hard.push({ x: X, z, r: foot }); if (z < SEAT + 0.2 && X > 0) out.bag = 0; return [X, z] } } return null }
    if (o.pet) { const R = LIKE[o.pet].basket, s = stand(R + 0.02); if (s) { const turn = s[0] > 0 ? -0.35 : 0.35; const q = put('basket-' + o.pet, s[0], 0, s[1], { turn, big: true }); if (q) q.what = [...this.catalog.keys()].find(id => E(id).pet === o.pet); out.pet = { at: at(s[0], 0, s[1]), turn } } }
    for (const id of o.floor) { const z = size(id), w = max(z.w, z.d), k = w > 0.9 ? 0.72 : 1, s = stand(w > 0.9 ? 0.34 : w / 2 * k, w > 0.9 ? 0.2 : w / 2 * k); if (s) put(id, s[0], 0, s[1], { turn: w > 0.9 ? hash(o.id) * 6 : -0.12, size: k, big: true }) }
    out.c = at(0, 0.6, 0); out.seat = at(0, 0, SEAT); out.wide = max(0, wide - 0.4); if (out.up) { out.up.base = out.lift.map(q => q.R ? q.R[1] : q.o.at.y); out.up.desk = out.up.q.R[1] } return out
  }
  /** Where the things n stand on desk i (the tallest first: it stands at the back), and which parts of it the house clears for them, for cards and for screens */
  beside(i, n, cards, screens) {
    const taken = CARDS.slice(0, cards).map(([x, z]) => [x - 0.11, z - 0.07, x + 0.11, z + 0.07]), out = []; if (screens) taken.push(WIDE); let bits = 0; const away = own(i).filter(([, b]) => taken.some(t => over(b, t))); for (const [part] of away) bits |= GONE[part]; for (const [part, b] of own(i)) if (!(bits & GONE[part])) taken.push(b)
    for (const [k, id] of n.entries()) { const { w, d } = this.items.size(id), box = ([x, z]) => [x - w / 2 - 0.015, z - d / 2 - 0.015, x + w / 2 + 0.015, z + d / 2 + 0.015], at = (k || n.length < 2 ? FREE : BACK).find(p => { const b = box(p); return b[0] > -1.02 && b[2] < 1.02 && b[1] > -0.51 && b[3] < 0.51 && !taken.some(t => over(b, t)) }); if (!at) return { at: FEW, bits: bits | GONE.right }; taken.push(box(at)); out.push(at) } return { at: out, bits }
  }
  room(place) {
    const old = this.rooms.get(place.id); if (old?.version === this.version) return old; if (this.made !== this.version) this.sort()
    const roof = place.kind === 'roof' || place.hall, r = { version: this.version, seats: roof ? [] : DESKS.map((_, i) => this.seat(place, i, old?.seats[i])) }, boxes = [...this.stage.upgrades?.hard(place) ?? [], ...r.seats.flatMap((s, i) => s ? s.hard.map(({ x, z, r }) => [x - r, z - r, x + r, z + r].map((v, k) => round((v + (k % 2 ? DESKS[i].z : DESKS[i].x)) * 100) / 100)) : [])]
    r.map = place.kind; if (boxes.length) { r.map = `${place.kind} ${boxes.map(b => b.slice(0, 2).join(',')).join(' ')}`; HARD[r.map] ??= [...ownOf(place.kind), ...boxes] } if (old?.map !== r.map) this.stage.people.staff?.sides?.clear(); this.rooms.set(place.id, r); return r
  }
  // ---- what others ask
  map(place) { return this.rooms.get(place.id)?.map ?? place.kind }
  chair(f, i) { return this.chairs.has(f * 16 + i) }
  under(p) { const { house, game } = this.stage, place = p.you ? house.byFloor[game.me.floor][0] : p.place, r = place && this.rooms.get(place.id); if (r) for (const s of r.seats) if (s && abs(s.seat.x - p.at.x) + abs(s.seat.z - p.at.z) < 0.4) return s }
  // a card shows its own page, any other thing the page of the shop. What stands at somebody else's desk while I have one too: there is nothing to buy, so it is about them. And at my agent's desk: on its card one builds it
  tell(f, see) {
    const { house, items, link: { me, feed }, people: { staff } } = this.stage, raise = house.raised(f), mine = feed.shop?.inventory?.[me]?.owned ?? []; if (items.here) for (const s of this.rooms.get(house.byFloor[f][0].id)?.seats ?? []) if (s) for (const q of s.list) {
      const id = q.what, k = q.o.size ?? 1, z = items.size(q.name), h = z.h * k, at = q.R ? { x: q.R[0], y: q.R[1], z: q.R[2] } : q.o.at, more = { raise, wide: max(0.16, min(0.5, max(z.w, z.h) / 2 * k)), up: h, who: s.id }, c = q.e.card && feed.collectibles.cards.find(c => c.item === id), i = !c && this.catalog.get(id), p = staff?.by.get(s.id)
      if (c) see('card', c.id, at, h / 2, c.name, more); else if (i && s.id !== me && p && (mine.includes(id) || p.soul.owner === me)) see('person', s.id, at, h / 2, p.soul.name, { ...more, p }); else if (i) see('item', id, at, h / 2, i.name, more)
    }
  }
  // ---- in every picture
  update(dt, camera) {
    const { house, items, people, eye } = this.stage, c = camera.position, mine = people.mine?.pet_ ?? null; if (mine !== this.mine_) { this.mine_ = mine; this.version++ } this.tick++; this.chairs.clear(); if (!items.here) return
    for (const p of house.near) {
      const f = p.floor, r = this.room(p); if (p.kind === 'roof') continue; const up = house.raised(f), far = hypot(max(0, abs(c.x - 0.6) - 8), c.y - up - f * RISE - 1, max(0, abs(c.z - 2.5) - 6)), small = far < SMALL, big = far < BIG
      r.seats.forEach((s, i) => {
        // before the mirror: what stands between the eye and the corner is not in the picture (eye.js)
        const d0 = DESKS[i], cut = eye.before(V.set(d0.x, f * RISE + 0.8, d0.z), 1); if (cut) this.chairs.add(f * 16 + i); house.bare(f, i, cut ? ALL : s && (s.set ? big : small) ? s.bits : 0); if (!s || !big || cut) return; if (s.chair) this.chairs.add(f * 16 + i); BALL.center.copy(s.c); BALL.center.y += up; BALL.radius = 2.1; if (house.frustum && !house.frustum.intersectsSphere(BALL)) return; const d = BALL.center.distanceTo(c)
        // a desk that can stand up does so when its owner gets up, and comes down to whoever sits (where nobody looked it is there already)
        const { up: u } = s; if (u) { const w = s.id === this.stage.link.me ? people.mine : people.staff?.by.get(s.id), sits = !TABLE || !!w?.sits && !w.trip && w.floor === f && abs(s.seat.x - w.at.x) + abs(s.seat.z - w.at.z) < 0.4; u.to = sits ? DOWN : u.top; if (s.seen !== this.tick - 1) { u.x = u.to; u.set = false } const was = u.x; u.x += (u.to - u.x) * (1 - exp(-dt * 1.7)); if (abs(u.x - was) > 1e-5 || !u.set) { u.set = true; const by = u.x - u.top; s.lift.forEach((q, n) => { if (!q.R) { q.o.at.y = u.base[n] + by; return } q.R[1] = u.base[n] + by; if (q.S) q.S[1] = q.R[1] + 0.003 }); u.q.R[9] = u.x / u.top - 1 } }
        s.seen = this.tick; for (const q of s.list) if (q.big || small) { if (q.pop) this.pop(q, dt); items.put(q, items.fine(d, q.r > 0.45 ? 1.9 : 1), d < 34, camera) }
      })
    }
  }
}
