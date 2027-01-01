// SPDX-License-Identifier: Apache-2.0
// Everybody's own desk: what they show of what they own stands on it and beside it, they sit on the chair they bought, type on
// their own keyboard, and the cards they won lean at the back. A desk one bought is laid over one's part of the long table. Whoever
// has a pet has a basket for it beside the chair.
//   desk.update(dt, camera)        once in every frame, before items.draw
//   desk.under(person)             → what the others have to know about the desk they sit at, or undefined: { chair: { high, back, name }, bag: may a bag
//                                    stand to their left, wide: how much wider than usual the chair is, pet: { at, turn } of the basket }
// Nothing here moves (but for a desk that can), so every thing is worked out once and then only counted (items.fixed / items.put):
// a room full of things costs no more script than a few names.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { LIKE } from './pets.js'
import { inTower, turnInTower } from './where.js'
const still = () => document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches
const GONE = { gone: true }, { sin, cos, min, max, atan2, hypot, abs, exp } = Math, V = new T.Vector3(), BALL = new T.Sphere(), hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h ^ h >>> 13) >>> 0) / 4294967296 }
// all in the frame of the one who sits there, seen from the desk: x to their right hand, z towards them, y over the table
const TABLE = 0.745, SEAT = 0.8
// where things stand: the tallest first, they get the places at the back
const FEW = [[0.72, -0.16], [1.13, -0.17], [0.94, 0.17]], MANY = [[0.6, -0.48], [0.97, -0.42], [-0.92, -0.46], [0.66, -0.06], [1.01, 0]], CARDS = [[0.53, -0.27], [-0.86, -0.2], [-0.34, -0.36]], FLOOR = [[0.8, 0.95], [-0.8, 0.86]]
// chairs: how far apart the arms are inside (0: it has none), how far behind the middle the back begins, how high it goes
export const CHAIR = { throne: [0.305, 0.235, 1.64], 'racing-chair': [0.27, 0.17, 1.39], 'ball-chair': [0, 0.3, 0.8], 'egg-chair': [0.5, 0.42, 1.17], beanbag: [0, 0.2, 0.82] }
export class Desk {
  constructor(stage) { Object.assign(this, { stage, items: stage.items, version: 1, rooms: new Map(), made: 0, tick: 0 }); stage.link?.on('feed', n => { if (n.has('shop') || n.has('people') || n.has('collectibles')) this.version++ }) }
  // ---- whose desk is it, and what is on it
  sort() {
    this.made = this.version; const { link, people: { staff } } = this.stage, shop = link?.feed?.shop; this.who = new Map(); this.catalog = new Map((shop?.catalog ?? []).map(i => [i?.id, i])); this.cards = new Map(); for (const c of link?.feed?.collectibles?.cards ?? []) if (c?.owner && c.item) (this.cards.get(c.owner) ?? this.cards.set(c.owner, []).get(c.owner)).push(c.item)
    if (staff) for (const [id, s] of staff.plan.seats) { const p = staff.rooms(s.f)[s.r]; if (!p) continue; let l = this.who.get(p.id); if (!l) this.who.set(p.id, l = []); l[s.i % 7] = id }
  }
  // own: for tests without a feed; gives { owned, worn, shown, cards } for a seat
  things(place, i) {
    const id = this.who.get(place.id)?.[i], own = this.own ? this.own(place, i) : id && this.stage.link.feed.shop?.inventory?.[id], cards = this.own ? own?.cards : this.cards.get(id), pet = this.items.pets.kind(this.own ? own?.pet : id && (id === this.stage.link.me ? this.stage.people.mine : this.stage.people.staff?.by.get(id))?.pet_); if (!own && !cards && !pet) return null
    const kind = x => { const c = this.catalog.get(x), e = this.items.about(x); return c?.slot ?? (e.replaces ? 'gear' : e.place ?? e.slot ?? e.kind) }, owned = own?.owned ?? [], worn = own?.worn ?? {}, conf = this.stage.link?.feed?.shop?.desk ?? {}, many = !!worn.deskset, room = many ? conf.big_spots ?? 5 : conf.spots ?? 3, low = conf.floor_spots ?? 2
    let shown = (own?.shown ?? []).filter(x => owned.includes(x) && kind(x) !== 'shelf'); if (!shown.length) shown = owned
    return { id, set: worn.deskset, chair: worn.chair, gear: owned.filter(x => kind(x) === 'gear'), top: shown.filter(x => kind(x) === 'desk').slice(-room), floor: shown.filter(x => kind(x) === 'floor').slice(-low), cards: (cards ?? []).slice(-3), worn, pet }
  }
  // ---- one seat, worked out once
  // at(x, y, z): from the frame of the one who sits at desk i into the tower; way: which way they are looked at from their desk
  frame(place, d) { const t = d.keys.turn, S = sin(t), C = cos(t), ox = d.keys.x - (0.03 * C + 0.2 * S), oz = d.keys.z - (-0.03 * S + 0.2 * C); return { at: (x, y, z) => inTower(place.A, place.floor, ox + x * C + z * S, TABLE + y, oz - x * S + z * C, new T.Vector3()), way: turnInTower(place.A, t) } }
  lay(place, i, o) {
    const { items, stage } = this, d = this.stage.tower.kinds[place.kind].info.desks?.[i], out = { list: [], lift: [], chair: null, cup: 0, up: null, c: null, id: o?.id }; if (!o || !d) return null
    const { at, way } = this.frame(place, d), W = place, E = id => items.about(id)
    const put = (id, x, y, z, more = {}) => { const { turn = 0, lift = false, far = 0, ...o } = more, q = items.fixed(id, { at: at(x, y, z), turn: way + turn, place: W, ...o }); if (!q) return null; q.far = far || (q.r < 0.3 ? phone ? 9 : 15 : 60); out.list.push(q); if (lift) out.lift.push(q); return q }
    // the desk itself lies over the long table: its own screen stays away, the one of glass stands on it
    let top = 0; const set = o.set ? items.find(o.set) : null, e = set && E(o.set); if (set) { top = (e.top ?? 0.78) - TABLE; const stands = top > 0.1; put(o.set, 0, -TABLE, -0.14, { bare: true, far: 60 }); if (stands) out.up = { q: out.list[0], x: top, v: 0, to: top, top } } out.cup = top
    const slots = set ? MANY : FEW, tall = id => items.size(id).h, face = (x, z) => atan2(-x * 0.55, SEAT - z), n = o.top.slice().sort((a, b) => tall(b) - tall(a)); n.forEach((id, k) => { const s = slots[k]; if (s) put(id, s[0], top, s[1], { turn: face(s[0], s[1]) + (hash(`${o.id ?? i} ${id}`) - 0.5) * 0.4, lift: true }) })
    for (const id of o.gear) { const part = E(id).replaces; if (part === 'keyboard') { if (!set) put(id, 0.03, 0.006, 0.2, { size: 1.07 }) } else if (part === 'monitor') put(id, 0, top, -0.09, { size: 1.12, lift: true }); else if (n.length < slots.length) put(id, ...[slots[n.length]].flatMap(s => [s[0], top, s[1]]), { lift: true }) }
    o.cards.forEach((id, k) => { const [x, z] = CARDS[k]; put(id, x, top, z, { turn: face(x, z) * 0.7, size: 0.5, lift: true }) })
    // the chair: as wide as the one who sits on it, and so far back that its back is behind theirs
    let wide = 0; if (o.chair) { const name = items.find(o.chair), [arms, deep, high] = CHAIR[name] ?? [0, 0.3, 1], b = this.body(place, i) ?? HIPS[0], kx = arms ? min(1.75, max(1.1, (b[0] + 0.01) / arms)) : 1.12, kz = arms ? 1.22 : 1.1, back = max(0, b[1] + (o.worn.back === 'cape' ? 0.085 : 0.03) - deep * kz); wide = items.size(o.chair).w / 2 * kx; put(o.chair, 0, -TABLE, SEAT + back, { turn: Math.PI, stretch: [kx, 1.04, kz], far: 60 }); out.chair = { high: high > 1.2 ? high * 1.04 : 0, back: back + deep * kz, name } }
    // on the floor: on their right first, the bag of the one who sits there stands on the other side
    o.floor.forEach((id, k) => { const s = FLOOR[k], z = items.size(id), big = max(z.w, z.d), size = big > 0.9 ? 0.72 : 1, x = s[0] + Math.sign(s[0]) * (max(0, wide - 0.5) + max(0, big * size / 2 - 0.32)); put(id, x, -TABLE, s[1] + (big > 0.9 ? 0.24 : 0), { turn: -x * 0.3, size, far: 60 }) }); out.bag = o.floor.length > 1 ? 0 : 1
    // the basket: beside the chair where nothing else stands, else behind it
    if (o.pet) { const R = LIKE[o.pet].basket, pack = o.worn.back && !['cape', 'wings'].includes(items.find(o.worn.back)), x = max(0.4, wide) + R + 0.1, behind = SEAT + 0.42 + (out.chair ? out.chair.back - 0.2 : 0.2) + R, l = [...(o.floor.length ? [] : [[x, 0.72]]), ...(o.floor.length > 1 || pack ? [] : [[-x, 0.72]]), [pack && o.floor.length > 1 ? 0.62 : 0.3, behind], [-0.5, behind]], free = ([a, b]) => { const w = at(a, 0, b); return items.pets.free(w.x, w.z, place.floor, place, R * 0.8) }, [a, b] = l.find(free) ?? l[0], turn = (a < 0 ? -1 : 1) * 0.55; put('basket-' + o.pet, a, -TABLE, b, { turn, far: 60 }); out.pet = { at: at(a, -TABLE, b), turn: way + turn } }
    out.c = at(0, 0, 0.3); out.seat = at(0, 0, SEAT); out.wide = max(0, wide - 0.4); if (out.up) { out.up.base = out.lift.map(q => q.R ? q.R[1] : q.o.at.y); out.up.desk = out.up.q.R[1] } return out
  }
  // the robot whose seat this is (in a made-up tower: who happens to sit there), and how big it is there
  body(place, i) { const { people, link } = this.stage, id = this.who.get(place.id)?.[i]; if (link) return HIPS[(id === link.me ? people.mine : people.staff?.by.get(id))?.cast] ?? null; const d = this.stage.tower.kinds[place.kind].info.desks[i], P = this.frame(place, d).at(0, -TABLE, SEAT); return HIPS[people.all.find(p => p.place === place && abs(p.at.x - P.x) + abs(p.at.z - P.z) < 0.4)?.cast] ?? null }
  // a message came: a seat where nothing is new stays as it is, so whatever moves there goes on. Where something is new, the desk goes on from its height
  seat(place, i, old) { const o = this.things(place, i), key = o && JSON.stringify([o, this.body(place, i)]); if (old && old.key === key) return old; const s = this.lay(place, i, o); if (s) { s.key = key; this.comes(s, old); if (s.up && old?.up && old.id === s.id) { s.up.x = min(s.up.top, old.up.x); s.seen = old.seen } } return s }
  // What was not there a moment ago pops up. (Whoever comes in finds everything standing)
  comes(s, old) { if (old === undefined || old && old.id !== s.id || still()) return; const had = old?.list.map(q => q.name) ?? []; for (const q of s.list) if (q.R && !had.includes(q.name)) { q.pop = { t: 0, size: q.R[3] }; q.R[3] = 1e-3 } }
  pop(q, dt) { const { pop } = q, t = (pop.t = min(1, pop.t + dt / 0.6)) - 1; q.R[3] = pop.size * max(0.02, 1 + 2.7 * t * t * t + 1.7 * t * t); if (!t) q.pop = null }
  // ---- in every frame
  room(place) {
    let r = this.rooms.get(place.id); const old = r?.seats; if (r?.version === this.version) return r; if (this.made !== this.version) this.sort()
    const { things } = this.stage, seats = this.stage.tower.kinds[place.kind].info.desks ?? [], props = things.of(place), chairs = props.filter(q => q.what === 'chair'), cups = props.filter(q => q.what === 'cup'); r = { version: this.version, seats: seats.map((_, i) => this.seat(place, i, old?.[i])) }
    r.seats.forEach((s, i) => { const q = chairs[i], cup = cups[i]; if (q) { if (s?.chair) q.loose ??= GONE; else if (q.loose === GONE) q.loose = null; const b = this.body(place, i), { at } = this.frame(place, seats[i]); q.home.copy(q.base ??= q.home.clone()); if (b) q.home.add(at(0, 0, b[2]).sub(at(0, 0, 0))); if (!q.loose && !q.fly) q.at.copy(q.home) } if (cup && !cup.loose && !cup.fly) cup.at.y = cup.home.y + (s?.up?.x ?? s?.cup ?? 0) }); r.cups = cups; this.rooms.set(place.id, r); if (this.rooms.size > 60) this.rooms.delete(this.rooms.keys().next().value); return r
  }
  under(p) { const place = p.you ? this.stage.game.me.inRoom : p.place, r = place && this.rooms.get(place.id); if (r) for (const s of r.seats) if (s && abs(s.seat.x - p.at.x) + abs(s.seat.z - p.at.z) < 0.4) return s }
  update(dt, camera) {
    const own = this.stage.people?.mine?.pet_ ?? null; if (own !== this.mine_) { this.mine_ = own; this.version++ } this.tick++
    const { tower, items, people } = this.stage, c = camera.position, free = tower.bent.value > 1e-4 || tower.apart.value > 0, k = phone ? 0.6 : 1; for (const p of tower.near) { if (!p.room || !tower.kinds[p.kind].info.desks?.length) continue; const r = this.room(p); r.seats.forEach((s, i) => {
      if (!s) return; let d; if (tower.apart.value) d = tower.driftNow(p.floor, V.copy(s.c)).distanceTo(c); else d = s.c.distanceTo(c); if (!free && tower.frustum) { BALL.center.copy(s.c); BALL.radius = 1.9; if (!tower.frustum.intersectsSphere(BALL)) return }
      // a desk that can stand up does so when its owner gets up, and comes down to whoever sits (where nobody looked it is there already)
      const { up } = s; if (up) { const w = people.staff?.by.get(s.id), sits = this.sits ? this.sits(p, i) : w ? w.sits && !w.trip && w.goal?.place === p : people.mine?.soul?.id === s.id ? this.stage.game.me.mode === 'sit' : false; up.to = sits ? 0.04 : up.top; if (s.seen !== this.tick - 1) { up.x = up.to; up.set = false } const was = up.x; up.x += (up.to - up.x) * (1 - exp(-dt * 1.7)); if (abs(up.x - was) > 1e-5 || !up.set) { up.set = true; const by = up.x - up.top; s.lift.forEach((q, n) => { if (!q.R) { q.o.at.y = up.base[n] + by; return } q.R[1] = up.base[n] + by; if (q.S) q.S[1] = q.R[1] + 0.003 }); const y = (0.745 + up.x) / (0.745 + up.top); up.q.R[9] = y - 1; const cup = r.cups[i]; if (cup && !cup.loose && !cup.fly) cup.at.y = cup.home.y + up.x } }
      s.seen = this.tick; const level = tower.quick ? 2 : d < 2.7 * k && !phone ? 0 : d < 7 * k ? 1 : 2; for (const q of s.list) if (d < q.far) { if (q.pop) this.pop(q, dt); items.put(q, q.r > 0.45 && level > 0 && d < 13 * k ? 1 : level, d < 10, camera) }
    }) }
  }
}
// the six robots where the arms of a chair are: how wide, how deep, and how far back the chair of the office stands, so that its back is behind theirs
export const HIPS = [[0.485, 0.343, 0.14], [0.35, 0.373, 0.1], [0.541, 0.449, 0.17], [0.47, 0.433, 0.15], [0.553, 0.47, 0.235], [0.49, 0.5, 0.21]]; void hypot
