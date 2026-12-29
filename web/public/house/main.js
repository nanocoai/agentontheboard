// SPDX-License-Identifier: Apache-2.0
// The office as a house: every team has a floor, everybody is in sight, and it is quiet. (start.js opens the line to the office.)
//   ?view=house|floor|near   ?floor=2   ?hour=day|evening   ?still   ?tv
import { open } from '../engine/stage.js'
import { ask, phone } from '../engine/load.js'
import { Robots } from '../engine/robots.js'
import { uniform } from '../engine/uniform.js'
import { Waits } from '../link/waits.js'
import { Bits } from '../office/bits.js'
import { CAST } from '../office/crowd.js'
import { storeys } from '../office/plan.js'
import { Smacks } from '../office/smacks.js'
import { castOf } from '../office/staff.js'
import { Screens } from '../screens/screens.js'
import { Building } from './building.js'
import { Corner } from './corner.js'
import { Desks } from './desk.js'
import { Director } from './director.js'
import { Eye } from './eye.js'
import { Game } from './game.js'
import { Goods } from './items.js'
import { Launch } from './launch.js'
import { Lift } from './lift.js'
import { Names } from './names.js'
import { Noise } from './noise.js'
import { Office } from './office.js'
import { Folk } from './people.js'
import { RISE, homeOf, planOf } from './plan.js'
import { Ship } from './ship.js'
import { Crew } from './staff.js'
import { Tank } from './tank.js'
import { Together } from './together.js'
import { Voyage } from './voyage.js'
import { Dress } from './wear.js'
storeys(RISE)
const { max, min, hypot, abs } = Math
// the left thumb on a phone
const nub = (input, on) => { const w = on && input.walks, e = document.getElementById('nub'); e.classList.toggle('on', !!w); if (w) { e.style.left = `${(w.x0 + 1) / 2 * 100}%`; e.style.top = `${(1 - w.y0) / 2 * 100}%`; const [x, y, l] = w.nub ?? [0, 0, 1], k = min(1, 0.26 / max(l, 1e-3)) * 130; e.style.setProperty('--x', `${x * k}px`); e.style.setProperty('--y', `${-y * k}px`) } }
// a panel has the keys: the world only keeps what the mouse and the fingers do on it
const quiet = input => ({ ...input, move: [0, 0], act: false, calm: false, press: false, next: false, up: 0, run: false, codes: new Set(), hits: new Set(), pad: null })
// the office grew or shrank by a floor: the page opens again when nobody is busy with it, and one stands where one stood
const KEEP = 'house.at', keep = s => { try { sessionStorage.setItem(KEEP, JSON.stringify({ t: Date.now(), ...s.game.kept })) } catch {} }, kept = () => { try { const o = JSON.parse(sessionStorage.getItem(KEEP) ?? 'null'); sessionStorage.removeItem(KEEP); return o && Date.now() - o.t < 90_000 ? o : null } catch { return null } }
// day or evening: by the clock on the wall of whoever looks
const hourNow = () => { const h = ask.get('hour'); if (h === 'day' || h === 'evening') return h; const n = new Date().getHours(); return n >= 7 && n < 18 ? 'day' : 'evening' }
const demo = {
  stays: true, menu: s => { if (!s.launch.film) s.office?.tell('menu', true) }, hands: { stick: true }, sound: new Noise(), light: { box: true, blobs: true, reach: 15.5, deep: 74 }, picture: { far: false },
  async load(s) {
    s.link = demo.link; s.Staff = Crew; s.plan = planOf(s.link.feed); s.cast = CAST[castOf(s.link.person(s.link.me), CAST)]; s.light.share = uniform(1); s.kit = new Robots(s.light); s.tower = s.house = new Building(s, s.plan); s.house.tell(s.link.feed); s.items = new Goods(s); await Promise.all([s.house.load(), s.kit.load(...CAST), s.items.load()])
  },
  async build(s) {
    const { house, plan, light } = s; house.build(); s.lift = new Lift(s, house); s.ship = new Ship(s, house); house.hour(hourNow()); house.time(); s.eye = new Eye(s, house); s.floor = ask.has('floor') ? min(plan.floors.length, max(0, (Math.round(+ask.get('floor')) || 1) - 1)) : homeOf(plan, s.link.me); const view = ask.get('view')
    s.people = new Folk(s); s.noise = demo.sound; s.noise.s = s; s.launch = new Launch(s); s.journey = new Voyage(s); s.bits = new Bits(s); s.game = new Game(s); s.eye.go(view === 'floor' || view === 'near' ? 'floor' : 'house', { floor: s.floor, now: true, ...(view === 'near' && { near: 1 }) }); s.people.guests.push(s.game.me.robot); s.people.you(s.game.me); s.names = new Names(s); s.tank = new Tank(s); s.queue = { more: [] }; s.smacks = new Smacks(s); s.throws = { held: null, came() {}, extra: [] }; s.items.build(); s.wear = new Dress(s); this.join(s)
    s.desk = new Desks(s); s.market = new Corner(s)
    light.near.shadow.needsUpdate = true; s.eye.update(9); house.see(s.camera); house.tidy()
  },
  // what comes from the office: people and what they do, events, who waits, where the others walk
  join(s) {
    const { link, house, people: { staff } } = s; if (ask.has('fuel')) { s.tank.shown = true; s.tank.litres = [Math.round(+ask.get('fuel') * 480), 480]; s.tank.set(+ask.get('fuel'), { now: true }) }
    s.director = new Director(s, link); s.waits = new Waits(link); link.on('feed', n => { if (['people', 'presence', 'full'].some(k => n.has(k))) staff.sync(); house.tell(link.feed) }); s.together = new Together(s, link); s.office = new Office(s, link, s.waits); s.office.dress()
  },
  // somebody new has a seat at a desk that is there: they come in with the lift. Is there a new floor: the page opens again in a quiet moment
  grow(dt, s, input) {
    this.calm = input.hits.size || input.pointers.some(p => p.down) || hypot(...input.move) > 0.1 ? 0 : (this.calm ?? 0) + dt; if ((this.looked = (this.looked ?? 0) - dt) > 0) return; this.looked = 2; s.house.time(); const hour = hourNow(); if (hour !== this.hour && !s.launch.film) { if (this.hour) (s.house.change ?? s.house.hour).call(s.house, hour, s.house.change ? 9 : 1); this.hour = hour }
    if (this.people !== s.link.feed.people) { this.people = s.link.feed.people; const now = planOf(s.link.feed), { seats } = s.plan; this.grown = now.sign !== s.plan.sign; if (!this.grown && (now.seats.size !== seats.size || [...now.seats].some(([id, q]) => { const o = seats.get(id); return !o || o.f !== q.f || o.i !== q.i }))) { now.floors.forEach((f, i) => { s.plan.floors[i].seats = f.seats }); s.office.reseat(now.seats); s.house.tell(s.link.feed) } } if (this.grown && !s.launch.film && !s.together?.going && !s.office.busy && (document.hidden || this.calm > 12)) { keep(s); location.reload() }
  },
  start(s) { s.house.ball(); s.house.ball(); this.hour = hourNow(); const at = kept(); s.game.begin(at && at.f <= s.house.n ? at : null); s.waits?.start(); s.together?.start(); s.launch.label(); if (!ask.has('bare')) new Screens(s.office).open(); if (ask.has('tv') && ask.get('tv') !== '0') s.game.show_(true) },
  pass(dt, input, s) { if (input.pad?.fresh(7) && !input.pad.fresh(0) && !input.hits.has('Space') && !input.hits.has('Enter')) input = { ...input, press: false } /* the trigger goes nearer here, it does not jump */; this.grow(dt, s, input); if (s.office.busy) input = quiet(input); s.light.clearBlobs(); each(MOVE, s, dt, input); nub(input, s.game.mode === 'me' && !s.launch.film) },
  before(dt, s) { each(DRAW, s, dt) },
  // the graphics card was taken away (a phone that slept, a driver that started again): the page opens again, and one stands where one stood. Twice in a short time: with less on the screen
  sorry: 'Something went wrong while the office was being built.',
  gone(s) { const again = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', again); let n = 0; try { const l = JSON.parse(sessionStorage.getItem('house.gone') ?? '[]').filter(t => Date.now() - t < 600_000); n = l.push(Date.now()); sessionStorage.setItem('house.gone', JSON.stringify(l)) } catch { n = 9 } if (n > 3) { document.body.classList.remove('open'); document.body.classList.add('failed'); document.getElementById('oops').textContent = 'This device has not enough memory left for the office.'; return } keep(s); const to = new URL(location.href); if (n > 1) to.searchParams.set('tier', 'phone'); location.replace(to) }; document.addEventListener('visibilitychange', again); again() }
}
// What runs in every picture, in this order: first everything moves, then everything is drawn. A part that breaks must not stop
// the rest: it rests for a while, each time twice as long, and the console says what was wrong.
const each = (list, s, dt, input) => { for (const p of list) { if (p.rest > 0) { p.rest--; continue } try { p.f(s, dt, input) } catch (e) { p.rest = 30 << min(p.n, 7); if (p.n++ < 6) console.error(`${p.name}:`, e) } } }
const parts = list => Object.entries(list).map(([name, f]) => ({ name, f, rest: 0, n: 0 }))
// whatever goes wrong in the sums: nobody ends up nowhere
const fine = v => abs(v.x + v.y + v.z) < 1e6, here = s => { const { me } = s.game; if (fine(me.pos)) return; console.error('game: nowhere,', me.mode); me.at(me.floor >= 0 && me.floor <= s.house.n ? me.floor : s.floor, -9, 7.5) }
const MOVE = parts({
  game: (s, dt, input) => { if (!s.launch.step(dt, input)) s.game.step(dt, input) }, here: s => here(s), corner: (s, dt, input) => s.market.update(dt, input), eye: (s, dt) => s.eye.update(dt), house: s => { s.house.see(s.camera); s.house.tidy() },
  where: (s, dt) => s.office.moved(dt), robot: (s, dt) => s.game.me.robot.update(dt), together: (s, dt) => s.together.update(dt), director: (s, dt) => s.director.update(dt),
  people: (s, dt) => { s.people.hide(!!s.launch.film || s.game.tv?.on || s.eye.mode === 'house' && !s.eye.busy); s.people.update(dt, s.camera) }, smacks: (s, dt) => s.smacks.update(dt),
  lift: s => { const { cabin } = s.house; s.lift.put(s.house.away ? [] : [{ y: s.house.y(cabin.y), open: cabin.door }]); s.lift.update() }, near: (s, dt) => close(s, dt)
})
const DRAW = parts({
  light: s => { const { eye, house, light, launch, game } = s, film = launch.film, f = film ? house.n : eye.mode === 'house' ? game.me.floor : eye.floor; house.live.value = f; if (film) light.centreOn(light.near, launch.H > 1 ? launch.at.x : 7, launch.H > 1 && launch.film[launch.i] !== 'fire' ? launch.at.y + 2.5 : house.y(f) + 2, launch.H > 1 ? launch.at.z + 1.5 : 2.5); else light.centreOn(light.near, 2.5, house.y(f) + 1.2, 1.5) },
  people: (s, dt) => s.people.draw(dt, s.eye.eyes), desk: (s, dt) => s.desk.update(dt, s.eye.eyes), goods: (s, dt) => s.market.goods(dt, s.eye.eyes), upgrades: (s, dt) => later(s, 'upgrades', dt), hoops: (s, dt) => later(s, 'hoops', dt), closer: (s, dt) => s.closer?.watch(dt), wear: (s, dt) => s.wear.update(dt, s.eye.eyes), items: (s, dt) => s.items.draw(dt, s.eye.eyes), ship: s => s.ship.update(), sky: (s, dt) => s.launch.before(dt), journey: (s, dt) => s.journey.update(dt, s.camera), tank: (s, dt) => s.tank.update(dt), bits: (s, dt) => s.bits.update(dt, s.camera), names: (s, dt) => s.names.update(dt, s.camera), ball: s => { if (s.house.stale && !s.launch.film) s.house.ball() }, noise: (s, dt) => s.noise.run(dt),
  varnish: s => s.house.varnish(s.camera), mirror: s => s.market.draw()
})
// What comes a moment after the page, and only when there is any of it: what everybody bought together or is saving for, and the patches of the flights
const LATER = {
  upgrades: { is: s => s.items.here && s.link.feed.shop?.upgrades?.some(u => u.done || u.funded > 0), get: async s => new (await import('./upgrades.js')).Upgrades(s) },
  hoops: { is: s => s.game.t > 2 && s.link.feed.flight?.flown?.length, get: async s => new (await import('./hoops.js')).Hoops(s) }
}
function later(s, name, dt) { const q = LATER[name]; if (s[name]) s[name].update(dt, s.eye.eyes); else if (!q.job && q.is(s)) q.job = q.get(s).then(o => { s[name] = o }, e => console.warn(`${name}:`, e.message)) }
// From near one sees more: the finer shapes of a floor come when somebody looks at it for a moment, and stay. Those of the roof come as soon
// as the tank is full too: the film begins right in front of its boards and its trees
function close(s, dt) {
  const { eye, house, launch, link } = s, f = launch.film ? house.n : ['floor', 'shot'].includes(eye.mode) ? eye.floor : null, at = close.at ??= { f: null, t: 0, got: new Set() }; if (f !== at.f) { at.f = f; at.t = 0 } at.t += dt; house.close = at.got.has(f) ? [f] : [] // (only when all of it is there: without its grain the wood would be grey)
  const now = f !== null && !at.got.has(f), next = now ? f : link.feed?.flight?.ready && !at.got.has(house.n) ? house.n : null; if (next === null || launch.film || at.busy || at.t < (now ? phone ? 1.2 : 0.35 : 3) || s.saving && phone) return
  at.busy = true; house.fetch(next).then(() => at.got.add(next)).catch(e => { console.warn('near parts:', e.message); at.t = -20 }).finally(() => { at.busy = false })
}
export function run(link) { demo.link = link; return open(demo) }
