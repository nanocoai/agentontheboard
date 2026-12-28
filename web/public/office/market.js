// SPDX-License-Identifier: Apache-2.0
// The market: what stands on the shelves of the shops (from the live catalogue), which thing one looks at, who sells it, the
// mirror, and the show of a purchase. The shops themselves are rooms like all others (rooms5.js, rooms6.js); they say in `info.shop`
// where there is a place for something.
//   market.update(dt, camera)    once in every frame: after tower.update and people.draw, before wear.update and items.draw
//   market.bought(item)          the office said yes: the show runs by itself        market.show(item, me) → a promise that ends with it
//   market.mirror(on)            in front of the mirror of this shop, and back
//   market.pointed(see)          for a tap: every thing in this shop that one could mean (office.js, under)
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { stand } from '../screens/sums.js'
import { Alive } from './market-alive.js'
import { Beams } from './market-beams.js'
import { Shows } from './market-shows.js'
import { Keeper } from './market-staff.js'
import { Moving } from './market-things.js'
import { PLATES, Prints } from './prints.js'
import { inTower, turnInTower } from './things.js'
const { sin, cos, PI, abs, max, min, exp, hypot, floor, atan2 } = Math, TAU = PI * 2, V = new T.Vector3(), W = new T.Vector3(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), clamp = (v, a, b) => min(b, max(a, v)), wrap = a => a - floor(a / TAU + 0.5) * TAU, soft = t => t * t * (3 - 2 * t)
// a way of standing for every sort of place: where the plate is (to the front, up, how far tilted back), how near one must be, how far the thing comes out when one looks at it
const WAYS = {
  niche: { plate: [0.185, -0.055, 0.12], sign: 'sign', far: 1.75, out: 0.13, up: 0.05 }, cushion: { plate: [0.235, -0.085, 0.45], sign: 'sign', far: 1.5, out: 0, up: 0.12 }, halo: { plate: [0.33, 0.035, 0.55], sign: 'plate', far: 1.75, out: 0.16, up: 0.06 }, bell: { plate: [0.372, 0.02, 0.5], sign: 'sign', far: 1.5, out: 0, up: 0 },
  pet: { plate: [0.42, 0.19, 0.3], sign: 'plate', peg: true, far: 1.9, out: 0, up: 0 }, rack: { plate: [0.3, -0.045, 0.2], sign: 'sign', far: 1.55, out: 0.1, up: 0.1 }, stage: { plate: [0.06, 0.035, 0.7], sign: 'plate', big: 1.7, far: 1.35, out: 0, up: 0.05 }, shelf: { plate: [0.16, -0.055, 0.1], sign: 'sign', far: 1.6, out: 0.1, up: 0.07 },
  part: { plate: [0.33, 0.045, 0.6], sign: 'plate', far: 1.6, out: 0.05, up: 0.12 }, frame: { plate: [0.03, -0.4, 0.05], sign: 'sign', far: 1.9, out: 0.14, up: 0 }
}
const SHUT = ['closed', PLATES.closed()]
const wayOf = (s, shop) => s.hang ? 'frame' : s.part ? 'part' : s.pet ? 'pet' : s.bell ? 'bell' : s.big ? 'stage' : s.back ? 'shelf' : shop === 'hats' ? (s.i < 10 ? 'niche' : 'cushion') : shop === 'wings' ? 'halo' : 'rack'
class Shop {
  constructor(market, place) {
    const { tower } = market.stage, info = tower.kinds[place.kind].info.shop; Object.assign(this, { market, place, info, id: info.id, room: [place.A, place.data[8], place.y, place.data[11]], page: 0, pages: 1, entries: [], turning: 0 })
    this.shelves = info.shelves.map((s, i) => { const q = { ...s, i }, turn = turnInTower(place.A, s.turn); return { s: q, i, way: wayOf(q, info.id), at: inTower(place.A, place.floor, s.x, s.y, s.z, new T.Vector3()), turn, f: [sin(turn), cos(turn)], e: null, up: 0, angle: 0, slow: 0, gone: 0 } })
    this.keeper = null; this.middle = inTower(place.A, place.floor, 0, 1.4, 0, new T.Vector3())
  }
  // a point of the room in the world
  point(x, y, z, out = new T.Vector3()) { return inTower(this.place.A, this.place.floor, x, y, z, out) }
  turn(t) { return turnInTower(this.place.A, t) }
  // ---- which thing stands where
  fill(all) {
    const { items } = this.market.stage, l = this.entries = all.filter(e => this.info.takes(e.data)), left = new Set(this.shelves), out = new Map(), give = (q, e) => { out.set(q, e); left.delete(q) }, take = (ways, list) => { const Q = [...left].filter(q => ways.includes(q.way)); let i = 0; for (const e of list) { if (i >= Q.length) return list.slice(i); give(Q[i++], e) } return [] }
    const price = (a, b) => (a.price ?? 0) - (b.price ?? 0) || (a.id < b.id ? -1 : 1), shift = list => { const room = this.room_(list); this.pages = max(this.pages, Math.ceil(list.length / max(1, room))); const n = Math.ceil(list.length / max(1, room)); return n > 1 ? list.slice((this.page % n) * room, (this.page % n) * room + room) : list }; this.pages = 1; l.sort(price)
    if (this.id === 'hats') { const wide = e => ['top-hat', 'wizard-hat', 'crown', 'shades'].includes(e.name), top = l.filter(wide).slice(-4), rest = l.filter(e => !top.includes(e)); take(['niche', 'cushion'], shift([...rest])); const c = this.shelves.filter(q => q.way === 'cushion'); top.forEach((e, i) => { if (left.has(c[i])) give(c[i], e) }) }
    else if (this.id === 'wings') { const glow = l.filter(e => e.data.slot === 'aura'); take(['bell'], shift(glow)); take(['halo'], shift(l.filter(e => !glow.includes(e)))) }
    else if (this.id === 'depot') { const area = e => { const z = items.size(e.id); return max(z.w, z.d) }, big = l.filter(e => ['floor', 'deskset', 'chair'].includes(e.data.slot) || area(e) > 0.85 || items.size(e.id).h > 0.7), small = l.filter(e => !big.includes(e)), S = this.shelves.filter(q => q.way === 'stage').sort((a, b) => b.s.stage - a.s.stage || a.i - b.i); shift(big).sort((a, b) => area(b) - area(a) || price(a, b)).forEach((e, i) => { if (S[i]) give(S[i], e) }); const wide = small.filter(e => area(e) > 0.62), R = this.shelves.filter(q => q.way === 'rack' && q.s.size > 0.9); wide.forEach((e, i) => { if (R[i]) give(R[i], e) }); take(['rack'], shift(small.filter(e => !wide.includes(e)))) }
    else if (this.id === 'smackbar') { const bat = l.filter(e => e.data.tab === 'racket'); const half = (k, list) => { const Q = [...left].filter(q => q.s.back === k); shift(list).forEach((e, i) => { if (Q[i]) give(Q[i], e) }) }; half('smack', l.filter(e => !bat.includes(e))); half('racket', bat) }
    else take([...new Set(this.shelves.map(q => q.way))], shift(l))
    // fewer things than places: the shop has some of them twice, never the same two side by side
    const again = (ways, list) => { let i = [...out.keys()].filter(q => ways.includes(q.way)).length; if (list.length > 1) for (const q of [...left]) if (ways.includes(q.way)) give(q, list[i++ % list.length]) }
    if (this.id === 'hats') again(['niche', 'cushion'], l); else if (this.id === 'wings') { again(['bell'], l.filter(e => e.data.slot === 'aura')); again(['halo'], l.filter(e => e.data.slot !== 'aura')) } else if (this.id === 'petshop') again(['pet'], [...l].reverse()); else if (this.id === 'smackbar') for (const k of ['smack', 'racket']) { const own = l.filter(e => (e.data.tab === 'racket') === (k === 'racket')); let i = own.length; if (own.length > 1) for (const q of [...left]) if (q.s.back === k) give(q, own[i++ % own.length]) }
    for (const q of this.shelves) { const e = out.get(q) ?? null; if (q.e?.id !== e?.id) { q.up = 0; q.angle = 0 } q.e = e; if (e) this.fit(q, e) }
  }
  room_(list) { return this.id === 'wings' ? 5 : this.id === 'smackbar' ? 6 : this.id === 'depot' ? (['floor', 'deskset', 'chair'].includes(list[0]?.data.slot) ? 8 : 10) : this.shelves.length }
  // how big a thing is shown there, and how it stands
  fit(q, e) {
    const { items } = this.market.stage, z = items.size(e.id), { s, way } = q, o = q.fit = { size: 1, y: 0, z: 0, turn: 0, form: 0, tilt: 0, mid: 0.2, own: 0 }, flat = hypot(z.w, z.d)
    if (way === 'niche' || way === 'cushion') { const free = way === 'cushion' ? s.size * 1.42 : s.size, shades = e.name === 'shades', top = shades ? 0.5 : 0.49 + z.hi[1]; o.form = min(0.95, free * 0.88 / max(z.w, z.d * 0.92), free * 0.98 / top); o.size = o.form * (shades ? 1.45 : 1); o.y = o.form * (shades ? 0.3 : 0.49); o.z = shades ? o.form * 0.105 : 0; o.mid = o.form * 0.5; if (e.name === 'present') { o.form = 0; o.y = 0; o.size = 1 } }
    else if (way === 'halo') { o.size = clamp(min(1.24 / z.w, 0.86 / z.h), 0.4, 1.35); o.y = 0.44 - (z.lo[1] + z.hi[1]) / 2 * o.size; o.turn = PI; o.mid = 0.44; o.z = 0.02 } else if (way === 'bell') { o.size = 0.41; o.y = 0.012; o.mid = 0.32 }
    else if (way === 'pet') { o.size = clamp(s.size / max(z.w, z.d, z.h), 0.6, 1.25); o.mid = z.h * o.size * 0.5; o.turn = 0.2 } else if (way === 'stage') { o.size = clamp((s.stage * 2 - 0.1) / flat, 0.6, 1.12); o.y = -z.lo[1] * o.size; o.mid = min(1.1, z.h * o.size * 0.6) }
    else if (way === 'frame') { o.size = 1.2; o.mid = 0 } else if (way === 'part') { o.size = clamp(0.62 / flat, 0.1, 1); o.y = 0.03 - z.lo[1] * o.size; o.mid = z.h * o.size * 0.5 }
    else { const free = s.size; o.size = clamp(min(free * 0.92 / max(z.w, z.d), free * 0.95 / z.h), 0.3, 1.5); o.y = -z.lo[1] * o.size; o.mid = z.h * o.size * 0.5; o.tilt = e.data.tab === 'racket' ? -0.14 : 0 }
  }
  plate(e) { const { data } = e, rare = data.rarity; if (e.kind === 'upgrade') return data.done ? ['done', PLATES.done()] : [`part ${data.funded} ${data.goal}`, PLATES.part(data.funded ?? 0, data.goal)]; if (e.mine) return ['mine ' + rare, PLATES.mine(rare)]; if (e.level) return [`level ${e.level} ${rare}`, PLATES.level(e.level, rare)]; if (e.shut) return ['shut ' + rare, PLATES.shut(rare)]; return [`price ${e.price} ${rare}`, PLATES.price(e.price, rare)] }
  // ---- in every frame while it is in the picture
  draw(dt, camera) {
    const { market } = this, { stage, things, prints } = market, { items } = stage, near = market.near, c = camera.position, room = this.room, quiet = market.show_?.shop === this
    for (const q of this.shelves) {
      const { e, fit: o, way } = q, w = WAYS[way]; if (way === 'bell') { things.put('bellrim', { at: V.copy(q.at), turn: q.turn, room }, camera); things.put('bell', { at: V.copy(q.at).setY(q.at.y + 0.004), turn: q.turn, room, far: 24 }, camera) } if (!e) continue
      const hot = near?.q === q && !quiet ? 1 : 0, far = q.at.distanceTo(c); q.up += (hot - q.up) * (1 - exp(-dt * (hot ? 7 : 5))); if (q.up < 0.002 && !hot) q.up = 0; q.slow += ((hot || way === 'part' ? 1 : way === 'rack' && this.id === 'depot' ? 0.32 : 0) - q.slow) * (1 - exp(-dt * 3)); q.angle += dt * 1.15 * q.slow; if (!hot && q.slow < 0.05 && q.angle) { q.angle = wrap(q.angle); q.angle *= exp(-dt * 4); if (abs(q.angle) < 0.004) q.angle = 0 }
      const k = q.up, [fx, fz] = q.f, bob = k * 0.018 * sin(market.t * 2.4 + q.i), z = o.z + w.out * k; if (o.form) things.put('form', { at: V.copy(q.at), turn: q.turn, size: o.form, room }, camera)
      if (q.gone <= 0) { V.set(q.at.x + fx * z, q.at.y + o.y + (w.up + (o.form ? 0.07 : 0)) * k + bob, q.at.z + fz * z); const spin = Q.setFromAxisAngle(Y, q.turn + o.turn + q.angle); if (o.tilt) spin.multiply(Q2.setFromAxisAngle(X, o.tilt * (1 - k))); items.add(e.id, { at: V, spin, turn: q.turn + o.turn + q.angle, size: o.size * (1 + 0.1 * k), place: this.place, hang: way === 'frame', glow: k * 0.55, spot: !o.form && way !== 'halo' && way !== 'frame' && way !== 'bell' }, camera) } else q.gone -= dt
      if (far > (phone ? 9 : 15)) continue
      // the plate: under the thing, and when one looks at it a little higher, bigger and turned to the eye
      const [key, draw] = e.sign ??= this.plate(e), [pz, py, lean] = w.plate, R = way === 'stage' ? q.s.stage + pz : pz, size = (w.big ?? 1) * (1 + 0.55 * k); V.set(q.at.x + fx * R, q.at.y + py + 0.05 * k, q.at.z + fz * R); if (way === 'stage') V.y = this.place.y + 0.14 + 0.05 + 0.05 * k; Q.setFromAxisAngle(Y, q.turn).multiply(Q2.setFromAxisAngle(X, -lean)); if (w.peg) things.put('peg', { at: W.set(V.x - fx * 0.02, this.ground(q.at.y, V), V.z - fz * 0.02), room }, camera)
      if (k > 0.01) { W.set(c.x, c.y, c.z); const turn = atan2(c.x - V.x, c.z - V.z), rise = atan2(c.y - V.y, hypot(c.x - V.x, c.z - V.z)); Q.slerp(Q2.setFromAxisAngle(Y, turn).multiply(TILT.setFromAxisAngle(X, -rise)), k * 0.85) } prints.put(w.sign, { at: V, q: Q, size, room, glow: 0.1 + 0.25 * k, key, draw }, camera)
    }
    this.keeper?.draw(camera); if (this.closed && this.info.counter) { const o = this.info.counter, turn = this.turn((o.turn ?? this.info.keeper.turn) * 0.55), [key, draw] = SHUT; const hat = this.id === 'hats'; V.copy(this.sign_ ??= hat ? this.point(0, 0, 2.5) : this.point(o.x, o.y, o.z)); prints.put('tent', { at: V, q: Q.setFromAxisAngle(Y, turn), size: hat ? 2.3 : 1.15, room, glow: 0.3, key, draw }, camera) }
  }
  ground(y, at) { void at; return y - 0.01 }
  // where a card beside the thing should point to
  middleOf(q, out = V) { const w = WAYS[q.way], k = q.up, z = q.fit.z + w.out * k; return out.set(q.at.x + q.f[0] * z, q.at.y + q.fit.mid + w.up * k, q.at.z + q.f[1] * z) }
}
const TILT = new T.Quaternion()
export class Market {
  constructor(stage) {
    this.stage = stage; this.t = 0; const t0 = performance.now(); this.show_ = null; this.near = null; this.glass = null; const { tower } = stage, places = tower.places.filter(p => p.room && tower.kinds[p.kind].info.shop); this.on = places.length > 0; this.shops = []; if (!this.on) return
    this.things = new Moving(stage); this.prints = new Prints(stage); this.beams = new Beams(stage); for (const p of places) this.shops.push(new Shop(this, p)); this.podiums = tower.places.filter(p => p.room && tower.kinds[p.kind].info.beams); this.shows = new Shows(this); this.alive = new Alive(this); this.stock(); for (const s of this.shops) for (const q of s.shelves) if (q.e) { const [key, draw] = q.e.sign = s.plate(q.e); this.prints.cell(key, draw) } this.prints.all(); this.took = performance.now() - t0
  }
  // the first frame: now there are people, and the office that asks what is near
  open() {
    this.opened = true; const { office, link } = this.stage; for (const s of this.shops) if (s.id !== 'none') s.keeper = new Keeper(s); for (const s of this.shops) this.prints.cell('badge ' + s.id, s.keeper.sign); link?.on?.('feed', n => { if (['shop', 'collectibles', 'scores', 'full'].some(k => n.has(k))) this.stale = true }); if (!office) return
    office.add((see, me) => this.find(see, me)); office.on('trying', i => this.mirror(!!i, i)); office.on('donated', d => this.shows.donated(d))
  }
  // ---- the live catalogue
  stock() {
    const { link, items } = this.stage, feed = link?.feed ?? this.stage.goods ?? {}, on = f => feed.office?.features?.[f] !== false, shop = on('shop') && feed.shop || {}, cards = on('collectibles') && feed.collectibles?.cards || [], me = link?.me, level = link?.score?.()?.level?.n ?? 1, name = id => items.find(id) ?? 'present'
    const all = [...(shop.catalog ?? []).map(i => { const st = stand(i, { coins: link?.coins ?? 0, level, inventory: shop.inventory?.[me] }); return { kind: 'item', id: i.id, name: name(i.id), data: i, price: i.price ?? 0, mine: st.is === 'mine', on: st.on, level: st.is === 'level' ? i.level_min : 0, shut: st.is === 'locked' } }), ...cards.map(c => ({ kind: 'card', id: c.id, name: name(c.id), data: { rarity: 'unique', ...c }, price: c.price ?? 0, mine: !!c.owner && c.owner === me, shut: !!c.locked || !!c.owner && c.owner !== me })), ...(shop.upgrades ?? []).map(u => ({ kind: 'upgrade', id: u.id, name: name(u.id), data: u, price: u.goal - (u.funded ?? 0) }))]
    // an office can leave out any part of the market: a shop that has nothing to sell is closed
    this.all = all; for (const s of this.shops) { s.fill(all); s.closed = !['scoredesk', 'none'].includes(s.id) && !s.entries.length; this.lamps(s, s.closed ? 0.4 : 1) }
  }
  // the lamps of a shop, 1: as they were made
  lamps(s, k) {
    if ((s.lamp ?? 1) === k) return; s.lamp = k; const { tower } = this.stage, { data, room, floor: f } = s.place, own = s.own ??= data.slice(12, 15); for (let i = 0; i < 3; i++) data[12 + i] = own[i] * k
    const map = tower.lampMap; if (!map) return; for (let i = 0; i < room.size; i++) { const o = (f * 12 + (room.from + i) % 12) * 4; for (let c = 0; c < 3; c++) map[o + c] = min(255, Math.round(own[c] * k / 2.5 * 255)) } tower.lampTex.needsUpdate = true
  }
  // where a thing is for sale: [shop, shelf]. When it stands there twice: the one I look at, or the one nearest to me
  where(id) { const { pos } = this.stage.game.me, l = this.shops.flatMap(s => s.shelves.filter(q => q.e?.id === id).map(q => [s, q, q === this.near?.q ? -1 : hypot(q.at.x - pos.x, (q.at.y - pos.y) * 9, q.at.z - pos.z)])).sort((a, b) => a[2] - b[2]); if (l[0]) return l[0]; const e = this.all?.find(e => e.id === id), s = e && this.shops.find(s => s.info.takes(e.data)); return s ? [s, null] : [null, null] }
  get here() { const { me, mode } = this.stage.game; return mode === 'me' ? this.shops.find(s => s.place === me.inRoom) ?? null : null }
  // ---- what one can do here
  find(see, me) {
    if (this.show_) return; const { camera, hands } = this.stage, shop = this.here ?? this.shops.find(s => s.place.floor === me.floor && hypot(s.middle.x - me.pos.x, s.middle.z - me.pos.z) < 7.5); if (!shop || shop.closed) return
    if (this.glass) { const { item } = this.glass; if (item) see('item', item.id, me.pos, 9, item.name, { bias: -5, up: 1.15 }); return }
    // where the mouse points, when it was moved a moment ago
    let mouse = null; for (const p of hands?.pointers.values() ?? []) if (!p.touch && !p.down) { if (this.mx !== p.x || this.my !== p.y) { this.mx = p.x; this.my = p.y; this.moved = this.t } if (this.t - (this.moved ?? -9) < 2.5) mouse = p } const wide = camera.aspect
    for (const q of shop.shelves) {
      const { e } = q; if (!e || q.gone > 0) continue; const w = WAYS[q.way], far = w.far + (q.way === 'stage' ? q.s.stage : 0), at = shop.middleOf(q, q.mid ??= new T.Vector3()); V.copy(at).project(camera); const off = V.z > 1 ? 2 : hypot(V.x * 0.8, V.y + 0.05), hit = mouse && V.z < 1 ? hypot((V.x - mouse.x) * wide, V.y - mouse.y) : 9, on = hit < 0.13, d = hypot(at.x - me.pos.x, at.z - me.pos.z); if (d > (on ? far + 1.7 : far)) continue; const low = q.low ??= new T.Vector3(); low.set(at.x, min(at.y, me.pos.y + 1.9), at.z)
      see(e.kind, e.id, low, on ? far + 1.7 : far, e.data.name ?? e.id, { q, bias: min(0.5, off * 0.3) - (on ? 0.7 : 0) - (this.near?.q === q ? 0.07 : 0), up: at.y - low.y })
    }
    const k = shop.keeper; if (k) { const o = shop.id === 'scoredesk', p = o && shop.info.printer ? shop.point(shop.info.printer.x, 1.2, shop.info.printer.z, this.desk ??= new T.Vector3()) : k.p.at; see(o ? 'score' : 'keeper', o ? 'score' : shop.id, p, 2.7, o ? 'Print my score' : `Everything in ${shop.info.name}`, { up: o ? 0.2 : 1.2, bias: 0.22, ...(o && this.here === shop ? { act: n => this.shows.print().then(() => this.stage.office.tell('use', { ...n, act: null })) } : {}) }) }
    // one may try it
    const h = shop.info.striker; if (h && this.here === shop) see('strike', 'strike', shop.point(h.stand.x, 0, h.stand.z, this.stand ??= new T.Vector3()), 1.15, 'Ring the bell', { up: 1.5, bias: 0.3, act: () => this.shows.strike() })
  }
  pointed(see, me = this.stage.game.me) { const s = this.here; if (!s || this.show_ || me.mode !== 'walk') return; for (const q of s.shelves) if (q.e && q.gone <= 0) { const at = s.middleOf(q, W); if (hypot(at.x - me.pos.x, at.z - me.pos.z) < 5.5) see(q.e.kind, q.e.id, (q.tap ??= new T.Vector3()).copy(at), 0, q.e.data.name, { q, up: 0 }) } }
  // ---- in front of the mirror. One hops there, the eye goes behind the glass, and one turns to see all of it. A shop without a mirror: the eye comes round
  mirror(on, item = null) {
    const { stage, shows: { eye } } = this, { game } = stage, { me } = game; if (!on) { const g = this.glass; if (!g) return; if (!g.to) { g.back = true; return } this.glass = null; game.yaw = g.face + PI; eye.back(); return }
    if (this.show_ || me.mode !== 'walk') return; if (this.glass) { Object.assign(this.glass, { item, since: this.t, back: false }); return } const shop = this.here, m = shop?.info.mirror, g = this.glass = { item, t: 0, since: this.t, shop, from: me.pos.clone(), yaw: game.yaw, face: me.turn, want: me.turn + 0.3 }; if (!m) return
    g.to = shop.point(m.x, 0, m.z); g.face = shop.turn(m.turn); const d = g.to.distanceTo(me.pos), at = shop.point(...m.eye); g.long = d < 0.35 ? 0.01 : 0.45 + d * 0.075; eye.shot(at, () => W.set(me.pos.x, me.pos.y + this.high(), me.pos.z), { fov: 46, wide: 30, long: 0.95 })
    if (d > 0.35) { me.robot.play('jump', { loop: false, then: 'idle', again: true, fade: 0.1 }); me.robot.hop(0.8); me.busy = g.long; stage.noise?.hop?.(me) } shop.keeper?.say(['How do I look? No, how do YOU look!', 'Turn around once. Oh yes.', 'The mirror likes you.'][floor(this.t) % 3], { soon: 0.9, mood: 'love' })
  }
  high() { return 0.96 + (this.stage.people.mine?.hatUp ?? 0) * 0.35 }
  mirrored(dt) {
    const g = this.glass, { game, office } = this.stage, { me } = game; g.t += dt; game.rest = 0; if (g.back) { game.yaw += wrap(g.yaw - game.yaw) * (1 - exp(-dt * 5)); if (abs(wrap(g.yaw - game.yaw)) < 0.02) this.glass = null; return }
    if (g.to) { const k = clamp(g.t / g.long, 0, 1); if (k < 1) { me.pos.x = g.from.x + (g.to.x - g.from.x) * k; me.pos.z = g.from.z + (g.to.z - g.from.z) * k; me.jump = sin(k * PI) * min(1.15, 0.25 + g.long * 0.75); me.rise = 0 } else if (!g.there) { g.there = true; me.pos.x = g.to.x; me.pos.z = g.to.z; me.jump = me.rise = 0; me.robot.hop(-0.7); me.feel('joy', 3); this.stage.noise?.land?.(me) } } else game.yaw += wrap(g.want - game.yaw) * (1 - exp(-dt * 4))
    if (g.t > g.long && hypot(...me.v) > 0.5) { if (office?.trying) office.try(null); else this.mirror(false); return }
    // what is on the back one sees from behind
    const t = this.t - g.since, a = g.item?.slot === 'back' ? (() => { const p = (t % 7.2) / 7.2; return PI * soft(clamp((p - 0.1) / 0.14, 0, 1)) + PI * soft(clamp((p - 0.72) / 0.14, 0, 1)) })() : 0.62 * sin(t * 1.15); if (!g.to || g.t >= g.long * 0.6) me.turn += wrap(g.face + a - me.turn) * (1 - exp(-dt * 8)); if (g.there && t > 1.2 && !g.posed) { g.posed = true; me.robot.play('wave', { loop: false, then: 'idle', again: true }); me.busy = 1.2 }
  }
  // ---- a purchase
  bought(item) { return this.show(item, this.stage.game.me) }
  show(item, me = this.stage.game.me) { return this.on ? this.shows.start(item, me) : Promise.resolve() }
  // all of it is over at once
  leave() { if (!this.on) return; const { shows } = this; shows.finish(); this.glass = null; shows.eye.on = false; shows.eye.goal = null; this.stage.view.own = null }
  // ---- in every frame
  update(dt, camera) {
    if (!this.on) return; if (!this.opened) this.open(); this.t += dt; const { stage } = this, { tower, office, game } = stage; if (this.stale && !this.show_) { this.stale = false; this.stock() }
    this.near = office?.near?.q ? office.near : null; if (this.glass) this.mirrored(dt); this.shows.step(dt); const near = tower.near
    for (const s of this.shops) {
      s.keeper.update(dt, camera); if (near.includes(s.place)) { s.draw(dt, camera); this.alive.draw(s, dt, camera) } else this.alive.rest(s)
      // more things than places: other ones come out when nobody looks
      if (s.pages > 1) { s.turning += dt; if (s.turning > 40 && game.me.inRoom !== s.place && !near.includes(s.place)) { s.turning = 0; s.page++; s.fill(this.all) } }
    }
    if (this.near?.q && this.near.q !== this.last) { const s = this.here; if (s && this.near.q.e) s.keeper?.about(this.near.q.e) } this.last = this.near?.q ?? null
    for (const p of this.podiums) if (near.includes(p)) this.lit(p, camera); this.things.draw(); this.prints.draw(); this.beams.draw(dt)
  }
  // the lights over the three steps
  lit(p, camera) { const { beams } = this.stage.tower.kinds[p.kind].info, L = this.lights ??= new Map(); let l = L.get(p); if (!l) L.set(p, l = beams.map(b => [inTower(p.A, p.floor, ...b.at, new T.Vector3()), inTower(p.A, p.floor, ...b.to, new T.Vector3())])); l.forEach(([a, b], i) => this.beams.put({ at: a, to: b, wide: 0.17, colour: [1, 0.83, 0.55], loud: 0.16 + 0.03 * sin(this.t * 0.7 + i * 2), room: [p.A, p.data[8], p.y, p.data[11]] }, camera)) }
}
