// SPDX-License-Identifier: Apache-2.0
// Together, in the house: one sees the others walk about (office/together.js), and all see the crane in the same second. The office
// says when (feed.flight.next: which build, which floor, at what moment); until then the build writes its log, then the show begins
// (grow.js). Whoever walks in the Tower meanwhile, in another window, is here where the office says: at the desk, in a break.
import { Together as Live } from '../office/together.js'
import { logOf } from '../screens/size.js'
import { calm } from './game.js'
import { LONG } from './grow.js'
const { ceil, max } = Math, HOUSE = 2000
export class Together extends Live {
  get base() { return HOUSE }
  hear(m) {
    const { people } = this.stage, { staff } = people; if (m.on !== false && Math.floor((m.n || 0) / 1000) * 1000 !== HOUSE) m = { person: m.person, on: false }; if (m.n) m = { ...m, n: m.n % 1000 }
    const p = staff.by.get(m.person); staff.steer(m); if (p && m.do === 'smack' && m.to) this.hit(p, m.to); if (p && m.do === 'poke' && m.to) this.poked(p, m.to); if (p && m.do === 'wave' && m.to === this.link.me) this.waved(p)
  }
  // somebody taps somebody on the shoulder: whoever sees the two sees it
  poked(p, to) { const { people, office } = this.stage, q = to === this.link.me ? people.mine : people.staff.by.get(to); if (q && q !== p) office.tapped?.(p, q) }
  // (one's own robot goes on while one looks at the whole house: the others see that too)
  say(dt) {
    this.since += dt; if (this.since < 0.125) return; const { game, launch } = this.stage, { me } = game, { link } = this; if (launch.film || game.tv?.on || !link.walking || link.state !== 'live') return
    const r = v => Math.round(v * 100) / 100, m = me.mode, up = m === 'trip' && me.trip.leg === 'ride', what = me.busy > 0 && me.act ? me.act : up ? 'ride' : m === 'sit' ? 'sit' : me.speed > 3.4 ? 'run' : me.speed > 0.35 && (m === 'trip' || me.real > 0.15) ? 'walk' : 'stand', { pos } = me, y = pos.y + (m === 'sit' ? me.chair.at.y - me.floor * this.stage.house.rise : me.up + me.jump), step = { f: Math.max(0, Math.round(me.floor)), p: [r(pos.x), r(y), r(pos.z), r(me.turn)], do: what, n: HOUSE + (me.car ? 100 + me.car.n : what === 'sit' && me.chair.how === 'type' ? 2 : 0) }, key = JSON.stringify(step); if (key === this.last) return; this.last = key; this.since = 0; link.step(step)
  }
  // ---- the build
  /** What the office has built and this house does not have. (Not the one whose show is still to come.) */
  get missing() { const g = this.going, has = new Set(this.stage.house.plan.floors.map(q => q.n)); return (this.flight?.built ?? []).filter(b => b.hall !== 'cellar' && !has.has(b.n) && !(g && !g.flew && g.number === b.n)) }
  get long() { return max(1, this.link.feed?.office?.rules?.flight?.countdown_seconds ?? 12) }
  /** Somebody pressed Build, or one comes in while a build runs. */
  news() {
    const n = this.flight?.next; if (n && this.going?.id !== n.id && !this.far(Date.parse(n.at))) { const { house, launch } = this.stage, at = Date.parse(n.at), what = { n: n.number, hall: n.hall ?? 'plain', by: n.by, at: n.at }; this.going = { id: n.id, number: n.number, hall: what.hall, at, by: n.by, flew: false, log: logOf(house.n + 1), film: [], long: max(1, Math.min(this.long, (at - this.link.now) / 1000)) }; this.n = 0; launch.what = what; launch.tell?.('countdown', { lines: [] }); if (!calm() && !this.missing.length) launch.prepare(what) } this.tell()
  }
  /** The crane brings the office itself, for whoever has just made it (grow.js, first): nobody pressed anything, so this page is alone with it. */
  first() { this.going = { id: 'first', number: 0, hall: null, at: this.link.now, by: null, flew: true, log: [], film: [], long: 1 } }
  get left() { return this.going ? (this.going.at - this.link.now) / 1000 : 0 }
  /** What the build has written so far. */
  get log() { const g = this.going; if (!g) return []; if (this.stage.launch.film) return g.film; const k = 1 - this.left / g.long; return g.log.filter(l => l[0] <= k + 0.02).map(l => l[1]) }
  /** The show writes too, one line at each of its beats (grow.js). */
  write(text) { const g = this.going; if (g && g.film.at(-1) !== text) { g.film.push(text); this.tell() } }
  get state() {
    // (whoever is in a room of one's own sees no crane: there the house does not run. When the show is over for the others, the build is over there too)
    const f = this.flight, { launch, house } = this.stage, g = this.going; if (!f) return null; const { left } = this, phase = launch.film ? 'film' : g && (left > 0 || !g.flew && left > -LONG) ? 'countdown' : f.ready && !g ? 'ready' : 'filling'
    return { phase, number: g?.number ?? f.number, left: phase === 'countdown' ? max(0, ceil(left)) : 0, fuel: f.fuel, goal: f.goal, by: g?.by ?? null, hall: g?.hall ?? null, choices: f.choices ?? [], floor: house.n + 1, log: ['countdown', 'film'].includes(phase) ? [...this.log] : [], side: launch.shot === 'cab' && phase === 'film' ? 'right' : 'left', crew: [], place: null }
  }
  tell() { const s = this.state, k = JSON.stringify(s && [s.phase, s.left, s.fuel, s.goal, s.number, s.log.length, s.side]); if (k === this.told) return; this.told = k; this.stage.office?.tell('flight', s) }
  /** Build! hall: one of the three. → { ok: true } or { ok: false, message } */
  async press(hall) {
    const { office, noise } = this.stage, s = this.state, no = message => { noise?.no?.(); return { ok: false, message } }; if (!s) return no('Nobody counts points in this office.'); if (s.phase === 'film' || s.phase === 'countdown') return { ok: true }
    if (s.phase !== 'ready') { const l = max(1, ceil(s.goal - s.fuel)); return no(`${l} ${l === 1 ? 'point' : 'points'} to go. Finished work fills the bar.`) } if (this.asked) return { ok: true }
    if (!hall) { office.tell('build', s); return { ok: true } } this.asked = true; const r = await this.link.act('launch', { hall }); this.asked = false; return r.ok ? { ok: true } : no(r.error?.message ?? 'The button does not work right now.')
  }
  flew() {} land() {}
  update(dt) {
    const { launch, noise, people } = this.stage; if (this.going && this.far(this.going.at)) this.going = null; const g = this.going; this.say(dt); if (this.loud && !launch.film && !g) { this.loud = false; people.excite(false) }
    if (g) {
      const { left } = this; if (left > 0) { const n = this.log.length; if (n !== this.n) { this.n = n; noise?.line?.(n, g.log.length); launch.tell?.('countdown', { lines: this.log }) } if (left < 5 && !this.loud) { this.loud = true; people.excite(true) } }
      // its moment: the show, or for whoever likes it quiet (or came too late) a line, and the floor is there
      else if (!g.flew && !launch.film) { if (!calm() && left > -(LONG - 4) && launch.set && !this.missing.length /* (first those that came before it) */) { g.flew = true /* (also when it breaks in the middle: one floor comes once) */; g.flew = launch.begin(-left) } else if (calm() || left < -7) { g.flew = true; launch.still() } }
      if (g.flew && !launch.film && left < -1) this.going = null
    }
    if (this.tidy > 0 && (this.tidy -= dt) <= 0) people.staff?.sure(); this.wait = (this.wait ?? 0) - dt; if (this.wait <= 0) { this.wait = 0.2; this.tell(); if (!launch.film && !(this.link.now < launch.again) && this.missing.length) launch.more() }
  }
}
