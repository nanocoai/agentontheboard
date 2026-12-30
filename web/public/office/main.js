// The Tower: a round office of any size, made from the people of a real one (start.js opens the line to it and calls run).
import * as T from 'three/webgpu'
import { open } from '../engine/stage.js'
import { MOVES } from '../engine/light.js'
import { ask, phone } from '../engine/load.js'
import { Robots } from '../engine/robots.js'
import { Apart } from './apart.js'
import { Arrive } from './arrive.js'
import { City } from './city.js'
import { Game } from './game.js'
import { CEIL, EDGE, FH, SEG, SUN, VOID, WALK, plan } from './plan.js'
import { Life } from './life.js'
import { Journey } from './journey.js'
import { Desk } from './desk.js'
import { dots } from './disco.js'
import { Launch } from './launch.js'
import { Items } from './items.js'
import { Market } from './market.js'
import { PatchWall } from './patchwall.js'
import { Wear } from './wear.js'
import { Screens } from '../screens/screens.js'
import { Lift } from './lift.js'
import { CAST, People } from './people.js'
import { homeOf, planOf } from './plan-feed.js'
import { castOf } from './staff.js'
import { Looks } from '../looks/looks.js'
import { Office } from './noise.js'
import { follow, lowSun, movers, rounder } from './skin.js'
import { Names } from './names.js'
import { Queue } from './queue.js'
import { Director } from './director.js'
import { Office as World } from './office.js'
import { Waits } from '../link/waits.js'
import { Bits } from './bits.js'
import { Capsules } from './capsules.js'
import { Tank } from './tank.js'
import { Together } from './together.js'
import { Things } from './things.js'
import { Throws } from './throws.js'
import { Dust } from './space.js'
import { Tower, outward } from './tower.js'
import { Upgrades } from './upgrades.js'
import { PITCH } from './apart.js'
import { Smacks } from './smacks.js'
import { Weightless } from './weightless.js'
const SIZE = ask.get('plan') ?? 'normal'
// the left thumb on a phone
const nub = input => { const w = input.walks, e = document.getElementById('nub'); e.classList.toggle('on', !!w); if (w) { e.style.left = `${(w.x0 + 1) / 2 * 100}%`; e.style.top = `${(1 - w.y0) / 2 * 100}%`; const [x, y, l] = w.nub ?? [0, 0, 1], k = Math.min(1, 0.26 / Math.max(l, 1e-3)) * 130; e.style.setProperty('--x', `${x * k}px`); e.style.setProperty('--y', `${-y * k}px`) } }
// a panel has the keys: the world only keeps what the mouse and the fingers do on it
const quiet = input => ({ ...input, move: [0, 0], act: false, calm: false, press: false, next: false, up: 0, run: false, codes: new Set(), hits: new Set(), pad: null })
// the office grew or shrank by a floor: the page opens again when nobody is busy with it, and one stands where one stood
const KEEP = 'tower.at', keep = s => { const { me, yaw, pitch } = s.game; try { sessionStorage.setItem(KEEP, JSON.stringify({ t: Date.now(), f: me.floor, x: me.pos.x, z: me.pos.z, yaw, pitch })) } catch {} }, kept = () => { try { const o = JSON.parse(sessionStorage.getItem(KEEP) ?? 'null'); sessionStorage.removeItem(KEEP); return o && Date.now() - o.t < 90_000 ? o : null } catch { return null } }
const demo = {
  stays: true, menu: s => { if (!s.launch.film) s.office?.tell('menu', true) },
  light: { box: false, beams: false, blobs: true, reach: 17.4, deep: 90, bias: 1.4 }, picture: { far: !phone }, hands: { stick: true }, sound: new Office(),
  async load(s) { s.link = demo.link; lowSun(s.light); movers(s.light); s.plan = s.link ? planOf(s.link.feed) : plan(SIZE); s.cast = s.link ? CAST[castOf(s.link.person(s.link.me), CAST)] : 'bot-mint'; s.kit = new Robots(s.light); s.tower = new Tower(s, s.plan).begin(); s.city = new City(s.light); s.items = new Items(s); await Promise.all([s.items.load(), s.kit.load(...CAST), s.picture.renderer.init().then(() => { s.city.load(s.picture.renderer); return s.tower.load(s.picture.renderer) })]) },
  async build(s) {
    rounder(s.kit.models[s.cast]); const { light, scene, picture, tower } = s; light.exposure.value = 0.62; light.front.value.set(0.05, 0.045, 0.04); light.lamps.value = 1; light.mirror.value = 1; light.seen = (P, R, rough) => tower.seenBy(P, R, rough); if (!phone) light.party = dots
    s.floor = ask.has('floor') ? Math.min(Math.max(0, (Number(ask.get('floor')) | 0) - 1), s.plan.floors.length - 1) : s.link ? homeOf(s.plan, s.link.me) : Math.floor(s.plan.floors.length * 0.55); const city = s.city; s.journey = new Journey(s); city.build(scene); tower.build(city); scene.add(tower.group); s.things = new Things(tower); s.patchwall = new PatchWall(s); s.items.build(); s.market = new Market(s); s.lift = new Lift(tower, s.floor); s.looks = new Looks(s); s.people = new People(s); s.looks.tell(); s.wear = new Wear(s); s.desk = new Desk(s); s.upgrades = new Upgrades(s); s.life = new Life(s)
    light.middle = [0, s.floor * FH + 1.6, 0]; light.sunFrom(SUN, [6.4, 3.4, 2.3]); light.centreOn(light.near, ...light.middle)
    s.noise = demo.sound; s.noise.s = s; s.camera.far = 12000; s.camera.near = 0.08; s.camera.updateProjectionMatrix(); picture.focus.value = 9; picture.blur.value = 0.05; picture.glow.value = 0.42; s.apart = new Apart(tower, city); s.launch = new Launch(s); s.game = new Game(s); s.weight = new Weightless(s); s.throws = new Throws(s); s.dust = new Dust(s); s.people.guests.push(s.game.me.robot); s.people.you(s.game.me); s.names = new Names(s); s.bits = new Bits(s); s.capsules = new Capsules(s); s.tank = new Tank(s); s.queue = new Queue(s); s.smacks = new Smacks(s); this.join(s); s.view.cut()
  },
  // what comes from the office: people and what they do, events, who waits, where the others walk
  join(s) {
    const { link } = s, { staff } = s.people; if (ask.has('fuel')) { s.tank.shown = true; s.tank.litres = [Math.round(+ask.get('fuel') * 480), 480]; s.tank.set(+ask.get('fuel'), { now: true }) } if (link) { s.director = new Director(s, link); s.waits = new Waits(link); link.on('feed', n => { if (['people', 'presence', 'full'].some(k => n.has(k))) staff.sync(); if (n.has('people') || n.has('full')) s.looks.changed() }); s.together = new Together(s, link) }
    s.office = new World(s, link, s.waits); s.office.dress()
  },
  // somebody new has a seat in the rooms that are there: they come in. Is there a new floor: the page opens again in a quiet moment
  grow(dt, s, input) { this.calm = input.hits.size || input.pointers.some(p => p.down) || Math.hypot(...input.move) > 0.1 ? 0 : (this.calm ?? 0) + dt; if (!s.link || (this.looked = (this.looked ?? 0) - dt) > 0) return; this.looked = 2; if (this.people !== s.link.feed.people) { this.people = s.link.feed.people; const now = planOf(s.link.feed), { seats } = s.plan; this.grown = now.sign !== s.plan.sign; if (!this.grown && (now.seats.size !== seats.size || [...now.seats].some(([id, q]) => { const o = seats.get(id); return !o || o.f !== q.f || o.r !== q.r || o.i !== q.i }))) s.office.reseat(now.seats) } if (this.grown && !s.launch.film && s.launch.state === 'ground' && !s.together?.going && !s.office.busy && (document.hidden || this.calm > 12)) { keep(s); location.reload() } },
  start(s) { const at = kept(); if (at && at.f <= s.tower.floors) { const { me } = s.game; me.at(at.f, 0, 6); const [x, z] = me.settle(at.f, at.x, at.z); me.pos.x = x; me.pos.z = z; s.game.yaw = at.yaw; s.game.pitch = at.pitch; s.game.greet = null; s.game.place(0, true) } if (s.game.greet && (ask.has('arrive') || Arrive.now(s))) s.game.comes(); s.game.hold(); s.waits?.start(); s.together?.start(); s.launch.label(); s.looks.begin(); if (s.link && !ask.has('bare')) new Screens(s.office).open(); if (ask.has('tv') && ask.get('tv') !== '0') s.game.show_(true) },
  pass(dt, input, s) { this.grow(dt, s, input); if (s.office.busy) input = quiet(input); if (s.game.greet?.still?.()) dt = 0; s.light.clearBlobs(); each(MOVE, s, dt, input); nub(input) },
  before(dt, s) { each(DRAW, s, dt) },
  // the graphics card was taken away (a phone that slept, a driver that started again): the page opens again, and one stands where one stood. Twice in a short time: with less on the screen
  sorry: 'Something went wrong while the tower was being built.',
  gone(s) { const again = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', again); let n = 0; try { const l = JSON.parse(sessionStorage.getItem('tower.gone') ?? '[]').filter(t => Date.now() - t < 600_000); n = l.push(Date.now()); sessionStorage.setItem('tower.gone', JSON.stringify(l)) } catch { n = 9 } if (n > 3) { document.body.classList.remove('open'); document.body.classList.add('failed'); document.getElementById('oops').textContent = 'This device has not enough memory left for the tower.'; return } keep(s); const to = new URL(location.href); if (n > 1) to.searchParams.set('tier', 'phone'); location.replace(to) }; document.addEventListener('visibilitychange', again); again() }
}
// What runs in every picture, in this order: first everything moves, then everything is drawn. A part that breaks must not stop
// the rest of the tower: it rests for a while, each time twice as long, and the console says what was wrong.
const each = (list, s, dt, input) => { for (const p of list) { if (p.rest > 0) { p.rest--; continue } try { p.f(s, dt, input) } catch (e) { p.rest = 30 << Math.min(p.n, 7); if (p.n++ < 6) console.error(`${p.name}:`, e) } } }
// whatever goes wrong in the sums: nobody ends up nowhere, where the picture would be black
const fine = v => Math.abs(v.x + v.y + v.z) < 1e6, here = s => { const { game, view, tower } = s, { me } = game; if (fine(me.pos) && fine(view.at)) return; console.error('game: nowhere,', me.mode); const f = me.floor >= 0 && me.floor <= tower.floors ? me.floor : s.floor; me.at(f, 0, 5.5); me.inRoom = null; if (s.launch.state === 'space') s.weight.rise(0); if (!Number.isFinite(game.yaw + game.pitch)) { game.yaw = 0; game.pitch = 0.2 } game.place(0, true) }
const parts = list => Object.entries(list).map(([name, f]) => ({ name, f, rest: 0, n: 0 }))
const MOVE = parts({
  game: (s, dt, input) => { if (!s.launch.step(dt, input)) s.game.step(dt, input); else s.lift.update(dt) },
  weight: (s, dt) => s.weight.update(dt), here: s => here(s), where: (s, dt) => s.office.moved(dt), robot: (s, dt) => s.game.me.robot.update(dt), back: (s, dt) => s.game.me.back?.update(dt), together: (s, dt) => s.together?.update(dt), director: (s, dt) => s.director?.update(dt),
  people: (s, dt) => s.people.update(dt, s.camera), throws: (s, dt) => s.throws.update(dt), smacks: (s, dt) => s.smacks.update(dt),
  apart: (s, dt) => { const { apart, tower, view, game, weight } = s; apart.update(dt, tower.home + (view.seenAt.y - tower.home * FH - 1.6) / PITCH); if (game.me.mode === 'float' && game.mode === 'me') apart.hero.value.copy(weight.me.c); else apart.hero.value.y = -999 }
})
const DRAW = parts({
  light: s => follow(s.light, s.weight.on ? s.tower.home * FH : s.game.me.pos.y), city: (s, dt) => { s.city.update(dt); s.city.above.through(s.camera) }, dust: (s, dt) => s.dust.update(dt, s.launch.state === 'space' && !s.launch.film && s.game.mode === 'me'),
  launch: (s, dt) => s.launch.before(dt), journey: (s, dt) => s.journey.update(dt, s.camera), tower: (s, dt) => s.tower.update(dt, s.camera), people: (s, dt) => s.people.draw(dt, s.camera),
  tank: (s, dt) => s.tank.update(dt, s.camera), queue: (s, dt) => s.queue.update(dt), bits: (s, dt) => s.bits.update(dt, s.camera), capsules: (s, dt) => s.capsules.update(dt), names: (s, dt) => s.names.update(dt, s.camera),
  life: (s, dt) => { s.alive = s.life.update(dt, s.camera) }, things: (s, dt) => s.things.update(dt, s.tower.near, s.camera, (s.alive ?? []).concat(s.launch.props(s.camera), s.weight.extra, s.throws.extra)),
  market: (s, dt) => s.market.update(dt, s.camera), desk: (s, dt) => s.desk.update(dt, s.camera), wear: (s, dt) => s.wear.update(dt, s.camera), patchwall: s => s.patchwall.update(s.camera), upgrades: (s, dt) => s.upgrades.update(dt, s.camera),
  items: (s, dt) => s.items.draw(dt, s.camera), mirror: s => s.tower.mirror(s.camera), noise: (s, dt) => s.noise.run(dt)
})
// link: the line to the office (link/link.js), or null for a made-up tower (?plan=)
export function run(link = null) { demo.link = link; return open(demo) }
export { MOVES, CEIL, EDGE, SEG, VOID, WALK, outward, T }
