// SPDX-License-Identifier: Apache-2.0
// The Ring: a soccer club on the inside of a turning wheel. What its people move in real life fills the stands, minute by minute; down on
// the grass they meet and play. Everything on this page comes from the club (club/club.js) and answers through the place (place.js).
//   ?as=ada   who one is, in a test club        ?gl   WebGL 2        ?still   nothing runs by itself: game.frame(dt, input) moves it
import * as T from 'three/webgpu'
import { mirror, reflect } from '../engine/light.js'
import { ask, phone } from '../engine/load.js'
import { Robots } from '../engine/robots.js'
import { open } from '../engine/stage.js'
import { Settings } from '../screens/settings.js'
import { Axis } from './axis.js'
import { Balls, jets } from './ball.js'
import { Beams, Shafts } from './beams.js'
import { Blades } from './blades.js'
import { build } from './build.js'
import { Cast } from './cast.js'
import { Crowd } from './crowd.js'
import { Cup } from './cup.js'
import { Deeds } from './deeds.js'
import { Dress } from './dress.js'
import { painted } from './easel.js'
import { Eye } from './eye.js'
import { Bits, Sparks } from './feel.js'
import { Film } from './film.js'
import { Garden } from './garden.js'
import { Goals } from './goals.js'
import { Green } from './green.js'
import { Heaven } from './heaven.js'
import { Home } from './home.js'
import { Keeps } from './keeps.js'
import { Lights } from './lights.js'
import { Look } from './look.js'
import { Match } from './match.js'
import { Mood } from './mood.js'
import { News } from './news.js'
import { Own } from './own.js'
import { Pitch } from './pitch.js'
import { Place } from './place.js'
import { Shop } from './shop.js'
import { Side, Wave } from './side.js'
import { Signs } from './signs.js'
import { Song } from './song.js'
import { Stands } from './stands.js'
import { Teams } from './teams.js'
import { Trace } from './trace.js'
import { Tram } from './tram.js'
import { Wild } from './wild.js'
import { World } from './world.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), A = V(), N = V(), CREAM = [1.2, 1.05, 0.8]
const demo = {
  hands: { stick: true, drag: false }, light: { blobs: true, reach: 23, deep: 66, bias: 1.4 }, picture: { far: false }, sound: new Song(), stays: true,
  async load(s) {
    new Settings().start() // what somebody chose is there before the first picture, long before the panels
    s.club = demo.club; s.teams = new Teams(s.club); s.look = new Look(s); s.station = new World(s, build({ fine: phone ? 0.5 : 1, hues: s.teams.all.map(t => t.rows) })); s.pitch = new Pitch(s, s.station); s.wave = new Wave(); s.side = new Side(s, s.wave); s.goals = new Goals(s, s.wave); s.kit = new Robots(s.light); s.dress = new Dress(s)
    await Promise.all([s.pitch.load(), s.kit.load('player-bot', 'robo-pup', ...Crowd.names), s.kit.open('club'), s.dress.load()])
  },
  async build(s) {
    const { picture, light, scene } = s, { renderer } = picture; await s.station.load(); light.centre.set(0, 0, 0); light.level.value = 0.35; light.exposure.value = 0.7
    s.heaven = new Heaven(s); scene.add(...s.heaven.build(renderer)); scene.add(s.station.build(), s.side.build(), s.pitch.build(), s.goals.build()); s.station.remix(); s.eye = new Eye(s.look, () => s.signs.veil())
    s.cast = new Cast(s).build(scene); s.balls = new Balls(light); scene.add(s.balls.build(renderer)); s.jets = jets(light, renderer, s.cast.all); s.sparks = new Sparks(light); s.bits = new Bits(light); s.lights = new Lights(light); scene.add(s.sparks.build(renderer), s.bits.build(), s.lights.build()); s.wild = new Wild(s).build(scene); s.axis = new Axis(s); scene.add(s.axis.build()); s.film = new Film(); s.deeds = new Deeds(s); s.own = new Own(s).build(scene); for (const m of s.cast.all) s.dress.player(m, null)
    s.beams = new Beams(s); s.shafts = new Shafts(s); scene.add(s.beams.build(renderer), s.shafts.build(renderer)); s.green = new Green(s); scene.add(s.green.build()); s.blades = new Blades(s); scene.add(s.blades.build()); s.crowd = new Crowd(s); scene.add(await s.crowd.build(renderer)); s.mood = new Mood(s); s.trace = new Trace(s); s.signs = new Signs(s); s.news = new News(s); s.home = new Home(s).build(scene); s.stands = new Stands(s).build(); s.place = new Place(s); s.keeps = new Keeps(s); scene.add(s.keeps.group); if (s.club?.tank.on) s.keeps.sync(s.club.tank.number - 1); s.cup = new Cup(s).build(scene); s.tram = new Tram(s); s.garden = new Garden(s); s.garden.build(); s.shop = new Shop(s); scene.add(s.tram.build(), s.shop.build())
    s.see = (id, how) => demo.see(s, id, how); Object.defineProperty(s, 'live', { get: () => s.game?.live ?? s.match?.live ?? s.home.live }); Object.defineProperty(s, 'act', { get: () => s.game ?? s.match ?? null }); s.cast.show(false); s.look.cut(s.home.view); s.view.own = c => s.look.put(c); s.camera.far = 420
    await painted(renderer); picture.glow.value = 0.6; picture.edge.value = 0.3; light.farAt.set(400, 500); light.haze.value = 0; light.front.value.set(0.34, 0.36, 0.4); s.look.update(0); s.view.put(); s.mood.wander(0); reflect(light, mirror(renderer, scene, light)); if (s.club) this.hear(s)
  },
  // what the club tells: who comes and goes, how the teams are called, what somebody wears
  hear(s) {
    const { club, home } = s; club.on('change', names => { if (s.teams.read()) this.colours(s); if (['here', 'people', 'purse', 'shop'].some(k => names.has(k))) home.sync(); if (names.has('people')) s.stands.mine(); if (names.has('tank')) { s.cup.sync(); s.stands.sync() } s.shop.changed(names) }); club.on('clap', e => home.clap(e)); club.on('event', e => home.happened(e)); club.on('spark', e => s.stands.spark(e)); club.on('state', () => { if (s.teams.read()) this.colours(s); home.sync() })
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { s.stands.seen(); s.game?.seen() } }) // somebody looks at this page again
  },
  // the club's match, live or once more (place.js asks). false: nobody knows what happens in it yet
  see(s, id, { live = false } = {}) {
    const m = s.club?.match(id); if (!m?.timeline?.length || s.opening?.on || s.cup?.on) return false; if (s.game) { s.game.close(); s.game = null } s.match?.close(); s.home.quietly(); s.shop.go('stands'); s.place.taps.quiet(); s.match = new Match(s, m, { live }); s.cast.show(true); s.match.open(); s.look.to((dt, out) => s.match?.view(dt, out) ?? s.home.pose(out), 1.2); s.sound.swoosh?.(0.6); return true
  },
  // the club has given its teams other names or colours
  colours(s) { s.crowd.dress(); s.signs.colours(); s.side.score(); s.tram.paint(); for (const m of s.cast.all) s.dress.player(m, m.person ? s.club.person(m.person) : null) },
  // behind the curtain: one of everything that can ever appear, so that nothing is drawn for the first time in the middle of a match
  warm(s, i) {
    const { cast, sparks, bits, signs, side, goals, station, camera, lights } = s; s.warming = i < 5; cast.show(s.warming); if (!s.warming) { sparks.clear(); bits.clear(); signs.clear(); side.score(); side.ages.fill(9); s.wave.age = 99; goals.flash.value.set(0, 0); station.flash.value.set(0, 0, 0); s.crowd.calm(); cast.calm(); return }
    A.set(0, 0, -5).applyMatrix4(camera.matrixWorld); N.set(-A.x, -A.y, 0).normalize(); for (let k = 0; k < 4; k++) sparks.one(A, [0.5 * k - 1, 0.4, 0.2], 0.4, CREAM, 3, k, 1, 0); bits.grass(A, N, N, 20); bits.paper(A, N, 20, 2, s.teams.all[0].paper); lights.begin(); lights.one(A, 0.4, CREAM); lights.end()
    signs.big(['GOAL!', 'METEORS!', 'SAVED!', 'Round 1', '3'][i], { small: 'Overhead kick!', hue: s.teams.all[i % 2].ink, long: 2, size: [1, 0.95, 0.5, 0.62, 1][i] }); signs.wipe(i % 2); side.loud(['GOAL', s.teams.name(0), '', s.teams.name(1), 'GOAL'][i]); side.hit(A, 1, CREAM); s.wave.run(1, CREAM, 2); goals.flash.value.set(1, 1); station.flash.value.set(1, 1, 1); s.crowd.goal(i % 2); s.crowd.surge(1); cast.goal(i % 2, i)
  },
  // everything that is hidden most of the time, for the pictures behind the curtain
  show(s) { s.jets.update(0, true); s.wild.update(0, s.live, s.balls, true); for (const b of s.balls.list) b.o.visible = true },
  start(s) { s.jets.update(0); s.wild.cold.value.x = 0; s.wild.update(0, s.live, s.balls); if (s.club) { s.stands.begin(s.look.calm.matches); s.cup.sync(true) } s.place.enter(ask.has('still')); s.place.join(demo.panels) },
  // ---- one frame
  pass(dt, input, s) {
    if (!s.place) return; const { place, home, cast, balls, look, mood, trace, act, eye } = s; if (place.panels?.busy) input = quiet(input); s.cup.update(dt); s.keeps.update(dt); s.tram.update(dt); s.garden.update(dt); place.hands(dt, input)
    const seen = act ? act.step(dt, input) : { live: home.live, slow: 1 }, step = dt * seen.slow, show = seen.live !== s.live; home.update(dt, place.taps.pointer); s.shop.update(dt); balls.update(step, seen.live, s.camera.position); cast.update(step, seen.live, balls.at); act?.after(dt, input, seen.slow); look.update(dt); s.jets.update(step); const { game } = s.live, me = cast.on ? cast.men[s.live.seat] : null
    mood.wander(dt); mood.air(dt); s.wave.update(dt); s.side.update(dt); s.own.update(step, s.camera.position, seen.live.game.pull ?? 1); s.goals.between(dt, look.at, eye.hero && s.game ? eye.hero.man.c : me ? me.c : look.at, !show && !look.flying && !!me); s.goals.update(step, seen.live.game, b => balls.at[seen.live.game.balls.indexOf(b)]); s.wild.update(dt, s.live, balls); s.news.update(dt); s.axis.update(dt, game, look, balls.at[cast.last])
    trace.trails(step); mood.weather(step); s.sparks.update(step); s.bits.update(step); s.lights.begin(); home.lights(s.lights); s.stands.update(step, s.lights); s.lights.end(); s.dress.update(step); trace.shade(); if (s.warming) return demo.show(s); trace.hear(dt); if (input.by !== s.by) { s.by = input.by; document.body.classList.toggle('touch', input.by === 'touch' || phone && input.by === 'mouse') }
  },
  before(dt, s) { if (!s.place) return; s.signs.update(dt); s.crowd.update(dt, s.live, s.balls, s.cast.last, s.camera, s.trace.heat); s.green.update(dt, s.camera, s.live.game.pull ?? 1); s.blades.update(dt, s.camera, s.trace.steps(), !s.ready); if (!s.ready) { s.crowd.warm(); s.green.warm() } else s.place.after() },
  menu(s) { s.place?.menu() }
}
// a panel has the keys: the world hears none of them, but it still sees where the mouse is
const quiet = input => ({ ...input, move: [0, 0], look: [0, 0], act: false, calm: false, press: false, codes: new Set(), hits: new Set(), pad: null, second: null, pointers: input.pointers.filter(p => !p.button || !p.down) })
// club: club/club.js. panels: a promise of (place => the panels), or of null
export const run = (club, panels) => open(Object.assign(demo, { club, panels }))
