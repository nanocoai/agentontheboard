// SPDX-License-Identifier: Apache-2.0
// Together: one sees the others walk about, and when the tank is full everybody flies at the same moment. The office says when
// (feed.flight.next.at); each page starts its film so that the engines light in that second.
import { FH } from './plan.js'
const { min, max, ceil, round, floor, exp } = Math, SHOTS = [['dive', 3.1], ['fire', 5.7], ['climb', 7], ['orbit', 10]], LONG = SHOTS.reduce((s, q) => s + q[1], 0), r2 = v => round(v * 100) / 100
// in the walking messages n says which thing; the thousands say where: 0 in the Tower, 1 up in space, where its floors are far apart,
// 2 in the house (house/together.js). Whoever walks elsewhere is, on this page, where the office says
const SPACE = 1000
const FAR = 125e3 // no countdown is longer (the office's most is two minutes)
export const STAY = 300 // so many seconds after the start the crew comes home, and until then one can still fly after them
export class Together {
  constructor(stage, link) { Object.assign(this, { stage, link, since: 0, last: '', going: null, n: 0, landing: 0, told: null }); link.on('walk', m => this.hear(m)); link.on('feed', n => { if (n.has('flight') || n.has('full')) this.news() }); link.on('event', e => { if (e.kind === 'launched') this.flew(e) })
    // the line broke: for a moment everybody stays where they are. It is back: the office tells who walks about, and the others see me again
    link.on('line', on => { this.last = ''; this.tidy = on ? 2.5 : 8; stage.people.staff?.doubt() }) }
  start() { this.link.walk(true); this.news() }
  get flight() { return this.link.feed?.flight ?? null }
  // ---- walking
  get base() { return this.stage.launch.state === 'space' ? SPACE : 0 }
  hear(m) { const { people, launch, apart } = this.stage, up = launch.state === 'space', { staff } = people; if (m.on !== false && floor((m.n || 0) / SPACE) * SPACE !== this.base) m = { person: m.person, on: false }; if (m.n) m = { ...m, n: m.n % SPACE }; if (up && Array.isArray(m.p)) m = { ...m, p: [m.p[0], m.p[1] + (apart.up[m.f] ?? 0), m.p[2], m.p[3]] }; const p = staff.by.get(m.person); staff.steer(m); if (p && m.do === 'smack' && m.to) this.hit(p, m.to); if (p && m.do === 'wave' && m.to === this.link.me) this.waved(p); if (p && m.do === 'throw' && Array.isArray(m.v) && m.v.every(Number.isFinite) && !up) { const what = this.kinds[m.n]; if (what) this.stage.throws.came(p, what, m.v, m.to === this.link.me) } }
  // what one can throw, by number: both pages know the same list
  get kinds() { return this.kinds_ ??= Object.keys(this.stage.things.size) }
  threw(b, who) { const { me } = this.stage.game, n = this.kinds.indexOf(b.thing.what), { at } = me.robot; if (n < 0 || !this.link.walking) return; this.since = 0; this.last = ''; this.link.step({ f: max(0, round(me.floor)), p: [r2(at.x), r2(at.y), r2(at.z), r2(me.turn)], do: 'throw', n: this.base + n, v: [r2(b.v.x), r2(b.v.y), r2(b.v.z)], ...(who?.remote && { to: who.soul.id }) }) }
  // something that I do to somebody: the others see it, and they notice
  did(what, to) { const { me } = this.stage.game, { at } = me.robot; if (!this.link.walking) return; this.since = 0; this.last = ''; this.link.step({ f: max(0, round(me.floor)), p: [r2(at.x), r2(at.y), r2(at.z), r2(me.turn)], do: what, to, ...(this.base && { n: this.base }) }) }
  // somebody waves at me: from anywhere in the tower. Whoever has them in view sees it, all others get a line
  waved(p) { const { names, noise, game, office } = this.stage, { me } = game, near = p.floor === me.floor && p.at.distanceTo(me.pos) < 8, { camera } = this.stage, v = p.at.clone().sub(camera.position), seen = near && v.dot(camera.getWorldDirection(me.pos.clone())) > v.length() * 0.92; noise?.hello?.(near ? p : null); if (seen) { names?.jokes(p, 'hello!', { tone: 'joy' }); me.feel('joy', 2.4) } else office?.toast({ icon: 'hello', who: p.soul.id, text: `${p.soul.name} waves at you`, tone: 'good' }) }
  // somebody taps somebody with what they carry
  hit(p, to) { const { people, smacks } = this.stage, q = to === this.link.me ? people.mine : people.staff.by.get(to); if (q && q !== p) smacks.came(p, q) }
  say(dt) {
    this.since += dt; if (this.since < 0.125) return; const { game, launch } = this.stage, { me } = game, { link } = this; if (launch.film || game.mode !== 'me' || !link.walking || link.state !== 'live') return
    const up = launch.state === 'space', m = me.mode, what = me.busy > 0 && me.act ? me.act : m === 'slide' ? 'slide' : m === 'lift' ? 'ride' : m === 'float' ? 'float' : m === 'trip' ? me.flies ? 'float' : 'run' : m === 'sit' ? 'sit' : me.real > 0.15 && me.speed > 3.6 ? 'run' : me.real > 0.15 && me.speed > 0.35 ? 'walk' : 'stand', { at } = me.robot, step = { f: max(0, round(me.floor)), p: [r2(at.x), r2(at.y), r2(at.z), r2(me.turn)], do: what, ...(up ? { n: SPACE } : (this.base || what === 'sit') && { n: this.base + (what === 'sit' ? 2 : 0) }) }, key = JSON.stringify(step); if (key === this.last) return; this.last = key; this.since = 0; link.step(step)
  }
  // ---- the flight
  // (a take-off further away than a countdown can be was set by a clock that was wrong: it does not count, and one may press again)
  far(at) { return at - this.link.now > FAR }
  news() { const n = this.flight?.next; if (n && this.going?.id !== n.id && !this.far(Date.parse(n.at))) { this.going = { id: n.id, number: n.number, at: Date.parse(n.at), by: n.by, flew: false }; this.n = 0; const p = this.link.person(n.by); this.stage.office?.toast({ icon: 'rocket', who: n.by, text: n.by === this.link.me ? 'You pressed the red button. Hold on!' : `${p?.name ?? 'Somebody'} pressed the red button. We all fly!`, tone: 'good' }) } this.tell() }
  // the last one that took off, as long as its crew is up there
  get up() { const f = this.flight?.flown?.[0], t = f ? (this.link.now - Date.parse(f.at)) / 1000 : 1e9; return t < STAY - 15 ? { ...f, left: STAY - t } : null }
  get state() {
    const f = this.flight, { launch } = this.stage; if (!f) return null; const left = this.going ? (this.going.at - this.link.now) / 1000 : 0, space = launch.state === 'space', phase = launch.film ? 'film' : space ? 'space' : this.going && left > 0 ? 'countdown' : f.ready ? 'ready' : this.up ? 'join' : 'filling'
    return { phase, number: this.going?.number ?? f.number, left: phase === 'countdown' ? ceil(left) : phase === 'space' ? ceil(max(0, this.home - this.link.now / 1000)) : phase === 'join' ? ceil(this.up.left) : 0, fuel: f.fuel, goal: f.goal, by: this.going?.by ?? null, crew: this.up?.crew ?? [], place: this.stage.journey?.name?.(this.going?.number ?? f.number)?.name ?? null }
  }
  tell() { const s = this.state, k = JSON.stringify(s && [s.phase, s.left, s.fuel, s.goal, s.number]); if (k === this.told) return; this.told = k; this.stage.office?.tell('flight', s); this.stage.launch.label() }
  // the red button, from anywhere. Says whether something happened
  press() {
    const { launch, office, noise } = this.stage, s = this.state; if (!s) { launch.begin(['button', 'dive', 'fire', 'climb', 'orbit']); return true }
    if (s.phase === 'space') { this.land(); return true } if (s.phase === 'join') { launch.begin(['button', 'dive', 'fire', 'climb', 'orbit']); this.home = Date.parse(this.up.at) / 1000 + STAY; return true }
    if (s.phase === 'countdown') { office?.toast({ icon: 'rocket', text: `We fly in ${s.left} seconds`, tone: 'good' }); return true }
    if (s.phase !== 'ready') { const l = max(1, round(s.goal - s.fuel)); launch.poke(); noise?.no?.(); office?.toast({ icon: 'drop', text: `${l} ${l === 1 ? 'litre' : 'litres'} to go. Finished work fills the tank.`, tone: 'calm' }); return true }
    if (this.asked) return true; this.asked = true; launch.begin(['button']); this.link.act('launch').then(r => { this.asked = false; if (!r.ok) office?.toast({ icon: 'rocket', text: r.error?.message ?? 'The button does not work right now.', tone: 'late' }) }); return true
  }
  fly(late) { const { launch, game } = this.stage; if (!['me', 'tower'].includes(game.mode)) return false; launch.begin(SHOTS.map(q => q[0])); let i = 0; while (i < SHOTS.length - 1 && late > SHOTS[i][1]) late -= SHOTS[i++][1]; launch.i = i; launch.t = late; this.home = this.going.at / 1000 + STAY; return true }
  land() { this.stage.launch.begin(['burnBack', 'touch', 'welcome']) }
  flew(e) { const { stage, link } = this, n = +(e.subject?.ref ?? '').split('-')[1] || null, to = n && stage.journey?.name?.(n)?.name, gift = link.feed?.office?.rules?.flight?.gift, mine = this.up?.crew?.includes(link.me); stage.office?.toast({ icon: 'rocket', text: `Flight ${n ?? ''} has left${to ? ` for ${to.replace(/^The /, 'the ')}` : ''}.${gift && mine ? ` +${gift} coins for you` : ''}`, tone: 'good' }) }
  update(dt) {
    const { launch, noise, people, office } = this.stage, now = this.link.now; if (this.going && this.far(this.going.at)) this.going = null; const g = this.going; let siren = 0; this.say(dt); if (this.loud && !launch.film && !(g?.at > now)) { this.loud = false; people.excite(false) } // (the film is over, or it was called off)
    if (g) {
      const left = (g.at - now) / 1000; if (left > 0 && launch.state === 'ground') { siren = 1; const n = ceil(left); if (n !== this.n && !launch.film) { this.n = n; if (n > 3) { if (n % 2 === 0) noise?.siren?.(n); noise?.beep?.(n); if (n === 6) { this.loud = true; people.excite(true) } } } }
      if (!g.flew && left <= SHOTS[0][1]) { if (left < -(LONG - 2)) g.flew = true; else if (launch.state === 'space') g.flew = true; else if (!launch.film) g.flew = this.fly(SHOTS[0][1] - left) } if (left < -LONG - 5) this.going = null
    }
    launch.siren += (siren - launch.siren) * (1 - exp(-dt * 3))
    // home again, all of them, when the time up there is over
    if (launch.state === 'space' && !launch.film && this.flight) { this.home ??= now / 1000 + STAY; const l = this.home - now / 1000; if (l < 20 && !this.warned) { this.warned = true; office?.toast({ icon: 'rocket', text: 'We fly home in 20 seconds', tone: 'calm' }) } if (l <= 0) { this.warned = false; this.land() } } else if (launch.state === 'ground' && !launch.film) { this.warned = false; if (!this.going) this.home = undefined }
    if (this.tidy > 0 && (this.tidy -= dt) <= 0) people.staff?.sure()
    this.wait = (this.wait ?? 0) - dt; if (this.wait <= 0) { this.wait = 0.25; this.tell() }
  }
}
export { FH, floor, min }
