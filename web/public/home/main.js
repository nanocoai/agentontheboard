// SPDX-License-Identifier: Apache-2.0
// Rooms of one's own. Everybody can buy one, fill it with huge and silly things, visit the others. A room is a stage of its own: while one is in there, the house (or the
// Tower) is put away, as it stands. Nothing of this is loaded before somebody opens a room (screens/home.js).
//   const homes = new Homes(stage); await homes.open(person)      homes.enter()      homes.leave()
import { again, ask, phone } from '../engine/load.js'
import { blank } from '../engine/stage.js'
import { CAST } from '../office/crowd.js'
import { hash } from '../office/plan-feed.js'
import { castOf } from '../office/staff.js'
import { dyeOf } from './dye.js'
import { Hand } from './hand.js'
import { Kits } from './kits.js'
import { NEW, change } from './plan.js'
import { Room } from './room.js'
import { fetchAll } from './things.js'
const { cos, floor, hypot, max, min, round, sin, random } = Math, r2 = v => round(v * 100) / 100, hourNow = () => { const h = document.body.dataset.hour ?? ask.get('hour'); if (h === 'day' || h === 'evening') return h; const n = new Date().getHours(); return n >= 7 && n < 18 ? 'day' : 'evening' }
// these answer at once when somebody taps them, the others when the robot is there
const AT_ONCE = new Set(['duck-xl', 'fireplace', 'carrier', 'teapot', 'rack', 'aquarium', 'rope-desk'])
// what somebody has on: { hat, back, outfit }, or null
const worn = p => { const w = p?.avatar?.worn; return w && (w.hat || w.back || w.outfit) ? w : null }
export class Homes {
  constructor(stage) { Object.assign(this, { stage, room: null, on: false, person: null, ui: null, since: 0, told: '', readme: NEW.readme, from: undefined }); this.hand = new Hand(this); this.kits = new Kits(this); this.offs = [] }
  get link() { return this.stage.link } get mine() { return this.person === this.link?.me } get screens() { return this.stage.office?.screens ?? null }
  homeOf(person) { return this.link?.feed?.homes?.[person] ?? null }
  color(person) { return dyeOf(this.link?.person?.(person)) }
  // somebody's robot in the light of this room
  robot(person) { const { room, stage } = this, who = this.link?.person?.(person) ?? { id: person }, { kit } = room; return stage.looks?.make?.(who, { kit }) ?? kit.make(CAST[castOf(who, CAST)]) }
  // everything is made while the other world still runs; then enter() changes over
  // bare: nothing stands in it yet (scenes.js puts it there)
  async open(person, { size, bare = false } = {}) {
    const { stage } = this, home = this.homeOf(person) ?? { ...NEW, size: size ?? 'container' }, t = [performance.now()]; this.person = person; this.readme = home.readme || NEW.readme; this.from = home.from ?? undefined
    const room = this.room = new Room(stage, size ?? home.size, { dye: this.color(person) }); room.homes = this; room.kits = this.kits; await room.load([...new Set(home.things.map(q => q[0])), ...this.kits.wanted ? ['kit-box'] : []], CAST.slice(0, 8)); /* (a company's own characters come with stage.looks) */ this.kits.ready(); t.push(performance.now()); room.setHour(hourNow()); await room.set(bare ? { ...home, things: [] } : home); if (this.link?.me) { const me = room.join(this.robot(this.link.me), { id: this.link.me, me: true }), at = room.ways.nearest(...this.start()); me.at(...at, 0.6).feel('happy') } this.life = await this.link?.life?.(this).catch(e => console.warn('at home:', e.message)); /* (the made-up office) */ t.push(performance.now())
    const picture = room.pictures(this.on ? this.was.want : stage.picture.want), hats = this.dress(), done = await picture.ready(room.light); t.push(performance.now()); await room.light.first; room.update(1); room.view.cut(); room.draw(); room.ball(); room.draw(); done(); await Promise.race([hats, new Promise(r => setTimeout(r, 500))]); t.push(performance.now()); this.times = t.slice(1).map((v, i) => round(v - t[i])); return room
  }
  // hats, capes and outfits: the wardrobe comes with the first one who has something on
  dress() {
    const { room, link } = this; if (!room) return; for (const w of room.walkers) w.wears = worn(link?.person?.(w.id)); if (room.rail !== undefined || !room.walkers.some(w => w.wears)) return; room.rail = null
    return again(() => import('./worn.js')).then(m => m.wardrobe(room)).then(r => { if (this.room === room) room.rail = r; else r?.free() }).catch(e => console.warn('wardrobe:', e.message))
  }
  // one comes in at the right and stops where one is not in front of anything important
  start() { const { place } = this.room; return [place.wide - 0.5, place.deep * 0.6] } arrive() { const { me, place, ways, view } = this.room; if (!me) return; const host = this.room.walkers.find(w => w !== me), to = ways.nearest(...this.stop(host)), turn = host ? Math.atan2(host.pos.x - to[0], host.pos.z - to[1]) : view.is.a + 0.12; /* (one looks at whoever is at home) */ me.go(...to, { turn, then: () => me.do('wave', 1.1, 'joy') }) }
  // whoever lives here stops in the middle; the others each somewhere else around it, so that nobody stands in somebody
  stop(host) { const { place, walkers, me } = this.room, l = this.mine ? [[0.74, 0.72]] : [[0.8, 0.76], [0.88, 0.5], [0.62, 0.86], [0.9, 0.88], [0.5, 0.9], [0.7, 0.55]], from = this.mine || host ? 0 : hash(this.link.me, 5) % 6, free = l.map((_, i) => l[(i + from) % l.length]).map(([x, z]) => [x * place.wide, z * place.deep]); return free.find(([x, z]) => walkers.every(w => w === me || hypot(w.pos.x - x, w.pos.z - z) > 1)) ?? free[0] }
  // ---- the canvas changes hands
  enter() {
    const { stage, link } = this; if (this.on) return; this.on = true; this.was = { stick: stage.hands.stick, want: stage.picture.want }; stage.hands.stick = false; stage.picture.want ??= 1; this.away(true); stage.frame = (dt, input = stage.hands.read(dt)) => this.frame(dt, input); document.body.classList.add('in-room'); this.sized = () => { this.away(true); this.room.picture.size(); this.room.view.cut() }; addEventListener('resize', this.sized)
    // what the cards of people want of the house while one is in a room: first out of it, then there
    const { office } = stage; if (office) { const go = office.go.bind(office); office.go = to => { this.ui?.exit().then(() => go(to)); return true }; office.wave = () => this.room?.me?.do('wave', 1.1, 'joy'); office.smack = () => this.room?.me?.do('smack', 1.6, 'joy')
      // (a floor that was built meanwhile comes onto the house when one is out again: that takes a moment)
      const enter = office.enter?.bind(office), card = office.postcard?.bind(office); if (enter) office.enter = b => { let n = 0; const to = () => office.floors?.some(q => q.kind === 'hall' && q.n === b.n) ? enter(b) : n++ < 60 && setTimeout(to, 250); this.ui?.exit().then(to); return true }; if (card) office.postcard = (...a) => this.ui.exit().then(() => card(...a)) }
    if (link?.on) this.offs = [link.on('walk', m => this.hear(m)), link.on('feed', n => { if (n.has('people') || n.has('full')) this.dress(); if (n.has('homes') || n.has('full') || n.has('people')) this.news() }), link.on('line', () => { this.told = '' })]
  }
  // the pictures of the other world are given back while nobody looks at them: they are the largest things on the graphics card
  away(on) { const { picture } = this.stage; if (on) { picture.lit.setSize(8, 8); for (const t of [picture.small, picture.soft, picture.tiny, picture.blurred]) t?.setSize(4, 4) } else picture.size() }
  leave() { if (!this.on) return; if (this.hand.on) this.hand.stop(); if (this.hand.dirty) { this.hand.busy = false; this.hand.save() } for (const off of this.offs) off?.(); this.offs = []; removeEventListener('resize', this.sized); this.on = false; const { office, together } = this.stage; if (together) together.last = '' /* (the others see me at my place in the house again, also when I stand still there) */; if (office) for (const k of ['go', 'wave', 'smack', 'enter', 'postcard']) delete office[k]; delete this.stage.frame; this.stage.hands.stick = this.was.stick; this.stage.picture.want = this.was.want; this.away(false); this.close(); document.body.classList.remove('in-room'); this.canvas?.style.removeProperty('cursor') }
  close() { const { room } = this; if (!room) return; this.life = null; for (const w of [...room.walkers]) { if (w.use) w.off(); clearTimeout(w.calms); room.part(w) } room.sounds.end(); this.room = null; this.kits.end(); room.free(); Object.assign(this.hand, { past: [], future: [], chosen: null, over: null, held: null }) }
  // ---- news from the office: somebody furnishes while I look, or I do it in another window
  news() {
    const home = this.homeOf(this.person), { room, hand } = this; if (home && room) this.kits.look(); if (!home || !room || this.mine && (hand.on || hand.dirty || hand.busy)) return this.ui?.soon(); this.readme = home.readme || NEW.readme; if (home.size !== room.id) return this.ui?.soon(); const { stay, fresh, gone } = change(room.things, home.things); if (!fresh.length && !gone.length && stay.every(([p, w]) => p.q.every((v, i) => v === w[i + 1])) && room.wall === home.wall && room.floor === home.floor) return this.ui?.soon()
    fetchAll(home.things.map(t => t[0])).then(() => { if (this.room === room) { hand.become(home); room.play.settle(); this.ui?.soon() } })
  }
  // the office did not take it: the room is again as the office has it
  back() { const home = this.homeOf(this.person); if (home) this.hand.become(home); this.hand.past = [] }
  // ---- who else is here
  hear(m) {
    const { room } = this; if (!room || m.person === this.link.me) return; const l = room.walkers, w = l.find(w => w.id === m.person && !w.me), here = m.on !== false && m.f === -1 && m.to === this.person && Array.isArray(m.p) && m.p.every(Number.isFinite); if (!here) { if (w) { room.part(w); this.ui?.soon() } return }
    if (w) return w.hear(m); if (l.length > 24) return; const n = room.join(this.robot(m.person), { id: m.person }); n.at(m.p[0], m.p[2], m.p[3]); n.hear(m); n.feel('happy'); n.robot.hop(1); room.sound('hop', n); this.dress(); this.ui?.came(m.person)
  }
  tell(dt) {
    const { link, room } = this, { me } = room; this.since += dt; if (!me || this.since < 0.125 || !link?.walking || link.state !== 'live') return; const u = me.use, y = me.robot.group.position.y, doing = me.busy > 0 && ['wave', 'dance'].includes(me.robot.doing) ? me.robot.doing : u && me.mode === 'use' ? u.how.do : me.speed > 3.4 ? 'run' : me.speed > 0.35 && me.real > 0.15 ? 'walk' : 'stand', m = { f: -1, to: this.person, p: [r2(me.pos.x), r2(y), r2(me.pos.z), r2(me.turn)], do: doing, ...(u?.how.n && { n: u.how.n }) }, key = JSON.stringify(m); if (key === this.told && this.since < 4) return; this.told = key; this.since = 0; link.step(m)
  }
  // ---- every picture
  frame(dt, given) {
    const { room, hand } = this; if (!room) return; let input = { ...blank(), ...given }; const s = this.screens; if (s?.busy) input = { ...input, move: [0, 0], act: false, press: false, next: false, run: false, codes: new Set(), hits: new Set(), pad: null }; room.picture.steady?.(this.stage.took ?? dt); const still = room.frozen > 0; if (still) room.frozen -= dt; const step = still ? 0 : dt
    this.fit(); if (this.scene) input = { ...input, move: [0, 0], pointers: [], look: [0, 0], scroll: 0, squeeze: 0 }; else { this.point(dt, input); this.keys(dt, input); if (!this.room) return; this.kits.update(step, input) } if (!this.on && !this.films) return; const c = cos(room.view.is.a), n = sin(room.view.is.a), [mx, mz] = hand.on && (hand.held || hand.cursor) ? [0, 0] : input.move, go = [c * mx + n * mz, -n * mx + c * mz]
    room.me?.update(step, go, input.run); for (const w of [...room.walkers]) if (!w.me && !w.acts) { w.steer(step); if (performance.now() - w.last > 20_000 && !this.link?.feed?.presence?.[w.id]) { room.part(w); this.ui?.soon() } } this.squeeze(); for (const w of room.walkers) w.use?.each?.(step); this.ride(); hand.update(dt); this.scene?.(step); this.life?.update(step); room.update(step); if (still) room.light.run(dt)
    room.view.update(dt); room.sounds.hum(dt, room.time.value, room.hour === 'evening'); const e = room.light.exposure, want = room.place[room.hour].exposure * (room.gloom || 1); e.value += (want - e.value) * min(1, dt * 7); room.draw(); this.ui?.frame(dt); this.tell(dt); this.hourly(dt)
  }
  hourly(dt) { if ((this.clock = (this.clock ?? 0) + dt) < 3) return; this.clock = 0; const { room } = this, h = hourNow(); if (h !== room.hour) { room.setHour(h); room.settle() } }
  // what covers a side of the window: a panel, the shelf. (Whoever holds a thing has the shelf come up under it: the room waits with its step aside until they let go)
  fit() { if (this.hand.on && this.grip?.long) return; const { view } = this.room, f = this.screens?.free, low = this.ui?.low ?? 0; const edge = innerHeight > innerWidth * 1.2 ? -0.05 : 0.02; view.free.left = edge; view.free.right = f && f.w < innerWidth - 40 ? max(edge, (innerWidth - f.w - f.x) / innerWidth + 0.01) : edge; view.free.bottom = max(phone ? 0.16 : 0.13, low / innerHeight + 0.03, f ? (innerHeight - f.h) / innerHeight + 0.03 : 0); view.free.top = this.ui?.high ?? 0.1 }
  // two who stand in one place step aside
  squeeze() { const { me, walkers } = this.room; if (!me || me.mode !== 'walk') return; for (const w of walkers) { if (w === me) continue; const x = me.pos.x - w.pos.x, z = me.pos.z - w.pos.z, d = hypot(x, z); if (d < 0.62 && d > 1e-3) { const [a, b] = this.room.ways.settle(w.pos.x + x / d * 0.62, w.pos.z + z / d * 0.62); me.pos.x += (a - me.pos.x) * 0.2; me.pos.z += (b - me.pos.z) * 0.2 } } }
  // on the slide one follows its path
  ride() { for (const w of this.room.walkers) { const u = w.use; if (!u?.path || w.mode !== 'use') continue; const l = u.path, k = u.go * (l.length - 1), i = floor(k), a = l[i], b = l[min(l.length - 1, i + 1)], q = k - i, p = this.room.onto(u.piece, a.map((v, j) => v + (b[j] - v) * q)); w.pos.x = p[0]; w.pos.z = p[2]; const A = this.room.onto(u.piece, a), B = this.room.onto(u.piece, b); w.turn = Math.atan2(B[0] - A[0], B[2] - A[2]); w.show(p[1] - 0.34, max(-0.5, min(0.5, (A[1] - B[1]) * 1.4))) } }
  // ---- the pointer
  point(dt, input) {
    const { room, hand } = this, { view } = room, l = input.pointers, [a, b] = l.filter(p => p.down), canvas = this.canvas ??= document.getElementById('view'); let { look } = input
    if (b) { const d = hypot((a.x - b.x) * innerWidth, (a.y - b.y) * innerHeight) / innerHeight; if (this.wide) view.nearer((d - this.wide) * 0.9); this.wide = d; this.twice = true; this.grip = this.long = null; if (hand.held) hand.cancel(); look = [look[0] / 2, look[1] / 2] } else { this.wide = 0; if (!a) this.twice = false }
    const p = a ?? l.find(p => p.ended) ?? l.find(p => !p.touch); if (!p) hand.hover(null)
    if (hand.on && p && !this.twice) {
      const h = hand.held, at = view.ground(p.x, p.y, h?.p.on === 'wall' ? 1.4 : 0); if (h?.loose) { h.from ??= [p.x, p.y]; if (h.from[0] !== p.x || h.from[1] !== p.y || p.fresh) h.loose = false } // (it hangs on the pointer from the moment that one comes back from the shelf)
      if (p.fresh && p.down && !hand.held) { const hit = room.many.pick(...view.ray(p.x, p.y)); this.grip = hit && p.button !== 2 ? { ...hit, x: p.x, y: p.y } : null; if (p.button === 2 && hit) { hand.choose(hit.piece); hand.away() } else if (!hit) this.empty = true }
      if (this.grip && p.down) { const g = this.grip; look = [0, 0]; if (!hand.held && hypot((p.x - g.x) * innerWidth, (p.y - g.y) * innerHeight) / 2 > (p.touch ? 9 : 5)) hand.take(g.piece, view.ground(g.x, g.y, g.piece.on === 'wall' ? 1.4 : 0)); if (hand.held && at) hand.move(at[0], at[2]) } else if (hand.held && at && !hand.held.loose) { hand.move(at[0], at[2]); if (p.down) look = [0, 0] }
      if (p.ended) { if (hand.held) { if (!hand.held.loose) hand.put() } else if (this.grip?.long) hand.sound('snap'); else if (this.grip) { const again = hand.chosen === this.grip.piece || !p.touch; hand.choose(this.grip.piece); if (again) hand.turn(1); else hand.sound('snap') } else if (this.empty && p.far < 0.02) hand.choose(null); this.grip = null; this.empty = false }
      if (hand.held) canvas.style.cursor = 'grabbing'; else if (!p.touch && !p.down) { const hit = room.many.pick(...view.ray(p.x, p.y)); hand.hover(hit?.piece ?? null); canvas.style.cursor = hit ? 'grab' : '' } if (hand.held && input.wheel) { hand.turn(input.wheel > 0 ? 1 : -1); input.scroll = input.squeeze = 0 }
    } else if (p && !hand.on && !this.twice) {
      this.grip = null
      // whoever holds one of their own things for a moment can move it
      if (!this.mine || !p.down || hypot((p.x - p.x0) * innerWidth, (p.y - p.y0) * innerHeight) / 2 > (p.touch ? 10 : 5)) this.long = null; else if (p.fresh) { const { hit } = p.button === 2 ? {} : this.under(p.x, p.y); this.long = hit ? { ...hit, x: p.x, y: p.y, long: true } : null } else if (this.long && performance.now() - p.since > 480) { this.grip = this.long; this.long = null; this.ui?.change(this.grip.piece); return }
      if (p.ended && p.far < (p.touch ? 0.05 : 0.02) && performance.now() - p.since < 600) this.tap(p.x, p.y); if (!p.touch && !p.down) { const { hit, who } = this.under(p.x, p.y); hand.hover(hit && hit.piece.on !== 'flat' ? hit.piece : null); canvas.style.cursor = hit || who ? 'pointer' : '' } }
    if (look[0] || look[1]) view.turn(-look[0] * 0.62, look[1] * -0.5); if (input.scroll || input.squeeze) view.nearer(-input.scroll * 0.0011 + input.squeeze * 0.006, p && view.ground(p.x, p.y))
  }
  /** What is under the pointer: somebody, or a thing. Whatever stands in front gets the press: whoever sits at a desk is behind it. */
  under(x, y) { const { view, many } = this.room, hit = many.pick(...view.ray(x, y)), who = this.whoAt(x, y, hit?.far); return { who, hit: who ? null : hit } }
  whoAt(x, y, far = 1e9) { const [o, d] = this.room.view.ray(x, y); let best = null; for (const w of this.room.walkers) { const g = w.robot.group.position, flat = hypot(d[0], d[2]), t = ((g.x - o[0]) * d[0] + (g.z - o[2]) * d[2]) / (flat * flat), side = hypot(o[0] + d[0] * t - g.x, o[2] + d[2] * t - g.z), high = o[1] + d[1] * t - g.y; if (side < 0.42 && high > -0.05 && high < 1.75 && t > 0 && t < far) { far = t; best = w } } return best }
  tap(x, y) {
    const { room } = this, { me, view } = room, { who, hit } = this.under(x, y), at = view.ground(x, y); if (who?.me) { if (me.use) return me.off(); me.do(['wave', 'dance', 'cheer'][floor(random() * 3)], 1.6, 'joy'); return } if (who) { this.screens?.show?.('person', { id: who.id }, { root: true }); me?.go(...this.beside(who), { then: () => me.do('wave', 1.1, 'joy') }); return }
    this.ui?.touch(this.mine && hit ? hit.piece : null); if (hit) return this.use(hit.piece, hit.point); const { wide, deep } = room.place; if (at && at[0] > -0.3 && at[2] > -0.3 && at[0] < wide + 0.3 && at[2] < deep + 0.3 && me) { me.go(at[0], at[2], { run: hypot(at[0] - me.pos.x, at[2] - me.pos.z) > 4 }); this.ui?.spot(at) }
  }
  beside(w) { const { me, ways } = this.room, x = me.pos.x - w.pos.x, z = me.pos.z - w.pos.z, d = hypot(x, z) || 1; return ways.nearest(w.pos.x + x / d * 1.1, w.pos.z + z / d * 1.1) }
  // somebody wants to use a thing: it answers, or the robot goes there first and sits on the nearest seat
  use(p, point = p.at) {
    if (p.kit) return this.kits.use(p); const { room } = this, { me, play } = room, seats = p.thing.head.seats ?? []; if (!me) return play.tap(p, null); if (me.use?.piece === p) return play.tap(p, me); if (!seats.length) { play.tap(p, me); if (me.mode === 'walk') me.face = Math.atan2(p.at[0] - me.pos.x, p.at[2] - me.pos.z); return }
    let best = seats[0], i = 0, far = 1e9; seats.forEach((s, j) => { const a = room.onto(p, s.at), taken = room.walkers.some(w => w !== me && hypot(w.pos.x - a[0], w.pos.z - a[2]) < 0.4), d = hypot(a[0] - point[0], a[2] - point[2]) + (taken ? 50 : 0); if (d < far) { far = d; best = s; i = j } }); if (AT_ONCE.has(p.id)) { play.tap(p, me); if (best.how === 'touch') return } else play.squash(p, 0.03, 0.3); me.take(p, best, i)
  }
  // ---- keys and controller
  keys(dt, input) {
    const { room, hand } = this, { me } = room, k = input.hits, { pad } = input; if (k.has('Escape') || pad?.fresh(1)) { if (hand.held) hand.cancel(); else if (hand.on && pad?.fresh(1) && this.ui?.tried) this.ui.drop(); else if (hand.on) this.ui?.furnish(false); else if (me?.use) me.off(); else this.ui?.exit(); return } if ((k.has('KeyF') || pad?.fresh(3)) && this.mine) return this.ui?.furnish(!hand.on)
    if (hand.on) {
      if (k.has('KeyR') || pad?.fresh(5)) hand.turn(input.run ? -1 : 1); if (pad?.fresh(4)) hand.turn(-1); if (k.has('Delete') || k.has('Backspace') || pad?.fresh(2)) hand.away(); if (pad) this.padHand(dt, input); return
    }
    // (a part that waits for one's hands comes first: that is what the sign there says)
    const go = k.has('KeyE') || k.has('Enter') || pad?.fresh(0), kit = go && this.kits.near?.kit?.waits ? this.kits.near : null, p = kit ?? (go ? this.near() : null)
    if (k.has('Space') || pad?.fresh(0) && !p) { if (me?.use) me.off(); else me?.hop() } if (go) { if (me?.use && !kit) me.off(); else if (p) { this.ui?.touch(this.mine ? p : null); this.use(p, me.pos.toArray()) } } if (k.has('KeyV')) me?.do('dance', 3, 'joy'); if (pad && (pad.value(7) || pad.value(6))) room.view.nearer((pad.value(7) - pad.value(6)) * dt)
  }
  // an arrow key moves what is chosen one step, to where the arrow points on the screen
  nudge(x, z) { const { a } = this.room.view.is, c = cos(a), n = sin(a), [rx, rz] = Math.abs(c) >= Math.abs(n) ? [Math.sign(c), 0] : [0, -Math.sign(n)]; return this.hand.nudge(rx * x - rz * z, rz * x + rx * z) }
  // with a controller a ring on the floor is the hand
  padHand(dt, input) {
    const { room, hand } = this, { place, view } = room, c = hand.cursor ??= [place.wide / 2, place.deep / 2], a = cos(view.is.a), b = sin(view.is.a), [mx, mz] = [0, 1].map(i => Math.abs(input.pad.axes[i]) < 0.16 ? 0 : input.pad.axes[i]) /* (the cross goes along the shelf) */, v = 5.5 * dt; c[0] = max(-1.2, min(place.wide + 1.2, c[0] + (a * mx + b * mz) * v)); c[1] = max(-1.2, min(place.deep + 1.2, c[1] + (-b * mx + a * mz) * v)); if (hand.held) hand.move(c[0], c[1])
    if (input.pad.fresh(0)) { if (hand.held) hand.put(); else if (this.ui?.tried) this.ui.buyIt(); else { let best = null, far = 1; for (const p of room.many.all) { const d = hypot(p.at[0] - c[0], p.at[2] - c[1]) - room.half(p.id) * 0.6; if (d < far) { far = d; best = p } } if (best) hand.take(best, [c[0], 0, c[1]]) } } if (input.pad.fresh(14) || input.pad.fresh(15)) this.ui?.step(input.pad.fresh(15) ? 1 : -1)
  }
  // the thing within reach that one can use
  near() { const { me, many } = this.room; if (!me) return null; let best = null, far = 1.7; for (const p of many.all) { if (p.on === 'flat') continue; const d = hypot(p.at[0] - me.pos.x, p.at[2] - me.pos.z) - this.room.half(p.id) * 0.7; if (d < far) { far = d; best = p } } return best }
}
