// SPDX-License-Identifier: Apache-2.0
// The office as a house: every team has a floor, everybody is in sight, and it is quiet. (start.js opens the line to the office.)
//   ?view=house|floor|near   ?floor=2   ?hour=day|evening   ?still   ?tv
import { open } from '../engine/stage.js'
import { again, ask, phone } from '../engine/load.js'
import { Robots } from '../engine/robots.js'
import { uniform } from '../engine/uniform.js'
import { Waits } from '../link/waits.js'
import { brandNew } from '../link/who.js'
import { Bits } from '../office/bits.js'
import { CAST } from '../office/crowd.js'
import { storeys } from '../office/plan.js'
import { castOf } from '../office/staff.js'
import { Looks } from '../looks/looks.js'
import { visit } from '../screens/looks.js'
import { Screens } from '../screens/screens.js'
import { Building } from './building.js'
import { Corner } from './corner.js'
import { Desks } from './desk.js'
import { Director } from './director.js'
import { Eye } from './eye.js'
import { Game, calm } from './game.js'
import { Goods } from './items.js'
import { Grow } from './grow.js'
import { Lift } from './lift.js'
import { Names } from './names.js'
import { Noise } from './noise.js'
import { Office } from './office.js'
import { each, parts } from './parts.js'
import { Folk } from './people.js'
import { Pile } from './pile.js'
import { RISE, homeOf, planOf } from './plan.js'
import { Crew } from './staff.js'
import { Taps } from './taps.js'
import { Together } from './together.js'
import { Dress } from './wear.js'
storeys(RISE)
const { max, min, hypot, abs } = Math
// the left thumb on a phone
const nub = (input, on) => { const w = on && input.walks, e = document.getElementById('nub'); e.classList.toggle('on', !!w); if (w) { e.style.left = `${(w.x0 + 1) / 2 * 100}%`; e.style.top = `${(1 - w.y0) / 2 * 100}%`; const [x, y, l] = w.nub ?? [0, 0, 1], k = min(1, 0.26 / max(l, 1e-3)) * 130; e.style.setProperty('--x', `${x * k}px`); e.style.setProperty('--y', `${-y * k}px`) } }
// a panel has the keys: the world only keeps what the mouse and the fingers do on it
const quiet = input => ({ ...input, move: [0, 0], act: false, calm: false, press: false, next: false, up: 0, run: false, codes: new Set(), hits: new Set(), pad: null })
// the office grew or shrank by a floor: the page opens again when nobody is busy with it, and one stands where one stood
const KEEP = 'house.at', keep = s => { try { sessionStorage.setItem(KEEP, JSON.stringify({ t: Date.now(), ...s.game.kept })) } catch {} }, kept = () => { try { const o = JSON.parse(sessionStorage.getItem(KEEP) ?? 'null'); sessionStorage.removeItem(KEEP); return o && Date.now() - o.t < 90_000 ? o : null } catch { return null } }
// An office that somebody has just made is not here yet: the crane brings it, once. (Whoever likes less movement finds it standing there)
const HERE = 'house.here', brought = ({ link, plan }) => {
  if (!link.admin || visit() || calm() || plan.floors.length !== 1 || !brandNew(link.feed, link.me) || ['view', 'floor', 'still', 'peek', 'tv', 'bare', 'home'].some(k => ask.has(k))) return false
  try { return !localStorage.getItem(HERE) } catch { return false }
}
// day or evening: by the clock on the wall of whoever looks
const hourNow = () => { const h = ask.get('hour'); if (h === 'day' || h === 'evening') return h; const n = new Date().getHours(); return n >= 7 && n < 18 ? 'day' : 'evening' }
const demo = {
  stays: true, menu: s => { if (!s.launch.film) s.office?.tell('menu', true) }, hands: { stick: true }, sound: new Noise(), light: { box: true, blobs: true, reach: 15.5, deep: 74 }, picture: { far: false },
  async load(s) {
    s.link = demo.link; s.Staff = Crew; s.plan = planOf(s.link.feed); s.cast = CAST[castOf(s.link.person(s.link.me), CAST)]; s.light.share = uniform(1); s.kit = new Robots(s.light); s.tower = s.house = new Building(s, s.plan); s.house.tell(s.link.feed); s.items = new Goods(s); s.comes = brought(s); if (s.comes) for (const f of [import('./crane.js'), import('./dust.js')]) f.catch(() => {}); /* (on their way already, while the rest loads) */ await Promise.all([s.house.load(), s.kit.load(...CAST), s.items.load()])
  },
  async build(s) {
    const { house, plan, light } = s; house.build(); s.lift = new Lift(s, house); house.hour(hourNow()); house.time(); s.eye = new Eye(s, house); s.floor = ask.has('floor') ? min(plan.floors.length, max(0, (Math.round(+ask.get('floor')) || 1) - 1)) : homeOf(plan, s.link.me); const view = ask.get('view')
    s.looks = new Looks(s); s.people = new Folk(s); s.looks.tell(); s.noise = demo.sound; s.noise.s = s; s.launch = s.grow = new Grow(s); s.bits = new Bits(s); s.game = new Game(s); s.eye.go(view === 'floor' || view === 'near' ? 'floor' : 'house', { floor: s.floor, now: true, ...(view === 'near' && { near: 1 }) }); s.people.guests.push(s.game.me.robot); s.people.you(s.game.me); s.names = new Names(s); s.tank = s.pile = new Pile(s); s.queue = { more: [] }; s.smacks = new Taps(s); s.throws = { held: null, came() {}, extra: [] }; s.items.build(); s.wear = new Dress(s); this.join(s)
    s.desk = new Desks(s); s.market = new Corner(s)
    light.near.shadow.needsUpdate = true; s.eye.update(9); house.see(s.camera); house.tidy()
  },
  // (everything has its shader now, and nobody sees anything yet)
  async first(s) { if (s.comes) s.comes = await s.grow.first() },
  // what comes from the office: people and what they do, events, who waits, where the others walk
  join(s) {
    const { link, house, people: { staff } } = s; if (ask.has('fuel')) { s.tank.shown = true; s.tank.litres = [Math.round(+ask.get('fuel') * 480), 480]; s.tank.set(+ask.get('fuel'), { now: true }) }
    s.director = new Director(s, link); s.waits = new Waits(link); link.on('feed', n => { if (['people', 'presence', 'full'].some(k => n.has(k))) staff.sync(); if (n.has('people') || n.has('full')) s.looks.changed(); house.tell(link.feed) }); s.together = new Together(s, link); s.office = new Office(s, link, s.waits); s.office.dress()
  },
  // somebody new has a seat at a desk that is there: they come in with the lift. Is there a new floor: the page opens again in a quiet moment
  grow(dt, s, input) {
    this.calm = input.hits.size || input.pointers.some(p => p.down) || hypot(...input.move) > 0.1 ? 0 : (this.calm ?? 0) + dt; if ((this.looked = (this.looked ?? 0) - dt) > 0) return; this.looked = 2; s.house.time(); const hour = hourNow(); if (hour !== this.hour && !s.launch.film) { if (this.hour) (s.house.change ?? s.house.hour).call(s.house, hour, s.house.change ? 9 : 1); this.hour = hour }
    if (this.people !== s.link.feed.people) { this.people = s.link.feed.people; const now = planOf(s.link.feed), { seats } = s.plan; this.grown = now.sign !== s.plan.sign; if (!this.grown && (now.seats.size !== seats.size || [...now.seats].some(([id, q]) => { const o = seats.get(id); return !o || o.f !== q.f || o.i !== q.i }))) { now.floors.forEach((f, i) => { s.plan.floors[i].seats = f.seats }); s.office.reseat(now.seats); s.house.tell(s.link.feed) } } if (this.grown && !s.launch.film && !s.launch.home && !s.together?.going && !s.office.busy && !visit() /* (the made-up office lives in this page: it would be gone) */ && (document.hidden || this.calm > 12) && (this.grown = planOf(s.link.feed).sign !== s.plan.sign) /* (the crane has brought it meanwhile) */) { keep(s); location.reload() }
  },
  start(s) { s.house.ball(); s.house.ball(); this.hour = hourNow(); const at = kept(); if (s.comes && s.grow.begin()) try { localStorage.setItem(HERE, '1') } catch {} else s.game.begin(at && at.f <= s.house.n ? at : null); s.waits?.start(); s.together?.start(); s.looks.begin(); if (!ask.has('bare')) new Screens(s.office).open(); if (ask.has('tv') && ask.get('tv') !== '0') s.game.show_(true) },
  pass(dt, input, s) { if (input.pad?.fresh(7) && !input.pad.fresh(0) && !input.hits.has('Space') && !input.hits.has('Enter')) input = { ...input, press: false } /* the trigger goes nearer here, it does not jump */; this.grow(dt, s, input); if (s.office.busy) input = quiet(input); s.light.clearBlobs(); each(MOVE, s, dt, input); nub(input, s.game.mode === 'me' && !s.launch.film) },
  before(dt, s) { each(DRAW, s, dt) },
  // the graphics card was taken away (a phone that slept, a driver that started again): the page opens again, and one stands where one stood. Twice in a short time: with less on the screen
  sorry: 'Something went wrong while the office was being built.',
  gone(s) { const again = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', again); let n = 0; try { const l = JSON.parse(sessionStorage.getItem('house.gone') ?? '[]').filter(t => Date.now() - t < 600_000); n = l.push(Date.now()); sessionStorage.setItem('house.gone', JSON.stringify(l)) } catch { n = 9 } if (n > 3) { document.body.classList.remove('open'); document.body.classList.add('failed'); document.getElementById('oops').textContent = 'This device has not enough memory left for the office.'; return } keep(s); const to = new URL(location.href); if (n > 1) to.searchParams.set('tier', 'phone'); location.replace(to) }; document.addEventListener('visibilitychange', again); again() }
}
// whatever goes wrong in the sums: nobody ends up nowhere
const fine = v => abs(v.x + v.y + v.z) < 1e6, here = s => { const { me } = s.game; if (fine(me.pos)) return; console.error('game: nowhere,', me.mode); me.at(me.floor >= 0 && me.floor <= s.house.n ? me.floor : s.floor, -9, 7.5) }
const MOVE = parts({
  game: (s, dt, input) => { if (!s.launch.step(dt, input)) s.game.step(dt, input) }, here: s => here(s), corner: (s, dt, input) => s.market.update(dt, input), eye: (s, dt) => s.eye.update(dt), house: s => { s.house.see(s.camera); s.house.tidy(); s.launch.bald() },
  where: (s, dt) => s.office.moved(dt), robot: (s, dt) => s.game.me.robot.update(dt), together: (s, dt) => s.together.update(dt), director: (s, dt) => s.director.update(dt),
  people: (s, dt) => { s.people.hide(!!s.launch.film || s.game.tv?.on || s.eye.mode === 'house' && !s.eye.busy); s.people.update(dt, s.camera) }, smacks: (s, dt) => s.smacks.update(dt),
  lift: s => { const { cabin } = s.house; s.lift.put(s.house.away ? [] : [{ y: s.house.y(cabin.y), open: cabin.door }]); s.lift.update() }, near: (s, dt) => close(s, dt)
})
const DRAW = parts({
  light: s => { const { eye, house, light, launch, game } = s, film = launch.film, f = film ? house.n : eye.mode === 'house' ? game.me.floor : eye.floor; house.live.value = f; house.casting(film || eye.mode === 'house' ? null : f); if (film) launch.lit(light); else light.centreOn(light.near, 2.5, house.y(f) + 1.2, 1.5) },
  people: (s, dt) => s.people.draw(dt, s.eye.eyes), desk: (s, dt) => s.desk.update(dt, s.eye.eyes), goods: (s, dt) => s.market.goods(dt, s.eye.eyes), upgrades: (s, dt) => later(s, 'upgrades', dt), halls: (s, dt) => later(s, 'halls', dt), cars: (s, dt) => later(s, 'cars', dt), blood: (s, dt) => later(s, 'blood', dt), yard: (s, dt) => later(s, 'yard', dt), bench: (s, dt) => later(s, 'bench', dt), closer: (s, dt) => s.closer?.watch(dt), wear: (s, dt) => s.wear.update(dt, s.eye.eyes), items: (s, dt) => s.items.draw(dt, s.eye.eyes), dust: (s, dt) => s.launch.before(dt), pile: (s, dt) => s.pile.update(dt), bits: (s, dt) => s.bits.update(dt, s.camera), names: (s, dt) => s.names.update(dt, s.camera), ball: s => { if (s.house.stale && !s.launch.film) s.house.ball() }, noise: (s, dt) => s.noise.run(dt),
  varnish: s => s.house.varnish(s.camera), mirror: s => s.market.draw()
})
// What comes a moment after the page, and only when there is any of it: what everybody bought together or is saving for and what
// moves in the halls that the office built
const LATER = {
  upgrades: { is: s => s.items.here && s.link.feed.shop?.upgrades?.some(u => u.done || u.funded > 0), get: async s => new (await again(() => import('./upgrades.js'))).Upgrades(s) },
  cars: { is: s => s.game.t > 0.5, get: async s => { const o = new (await again(() => import('./cars.js'))).Cars(s); await s.house.prepare(o.meshes); return o } }, // (the small ones, one on each floor)
  blood: { is: s => s.director.red, get: async s => { const o = new (await again(() => import('./blood.js'))).Blood(s); await s.house.prepare(o.meshes); return o } }, // (for the day when somebody writes something in Blood)
  bench: { is: s => s.office.screens?.stack.some(p => p.mate), get: async s => new (await again(() => import('./at-desk.js'))).AtDesk(s) }, // (the desk of an agent of mine, while I build it)
  halls: { is: s => s.plan.floors.some(q => q.kind === 'hall') || s.eye.mode === 'floor', get: async s => new (await again(() => import('./hall/all.js'))).Halls(s) },
  yard: { is: s => s.link.has('homes') && !!s.link.feed.shop?.homes, get: async s => new (await again(() => import('../home/yard.js'))).Yard(s) } // (the containers of everybody, in the garden)
}
function later(s, name, dt) { const q = LATER[name]; if (s[name]) s[name].update(dt, s.eye.eyes); else if (!q.job && q.is(s)) q.job = q.get(s).then(o => { s[name] = o }, e => console.warn(`${name}:`, e.message)) }
// From near one sees more: the finer shapes of a floor come when somebody looks at it for a moment, and stay
function close(s, dt) {
  const { eye, house, launch } = s, f = launch.film ? null : ['floor', 'shot'].includes(eye.mode) ? eye.floor : null, at = close.at ??= { f: null, t: 0, got: new Set() }; if (f !== at.f) { at.f = f; at.t = 0 } at.t += dt; house.close = at.got.has(f) ? [f] : [] // (only when all of it is there: without its grain the wood would be grey)
  if (f === null || at.got.has(f) || at.busy || at.t < (phone ? 1.2 : 0.35) || s.saving && phone) return
  at.busy = true; house.fetch(f).then(() => at.got.add(f)).catch(e => { console.warn('near parts:', e.message); at.t = -20 }).finally(() => { at.busy = false })
}
export function run(link) { demo.link = link; return open(demo) }
