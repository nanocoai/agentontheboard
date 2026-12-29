// SPDX-License-Identifier: Apache-2.0
// The Court on the Whale: a padel club on the back of a sleeping whale. What its people move in real life wakes it, minute by minute;
// in the evening they play together. Everything on this page comes from the club (club/club.js) and answers through the place (place.js).
//   ?as=ada   who one is, in a test club        ?gl   WebGL 2        ?still   nothing runs by itself: game.frame(dt, input) moves it
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { Robots } from '../engine/robots.js'
import { open } from '../engine/stage.js'
import { Things } from '../club/things.js'
import { airs } from './airs.js'
import { balls } from './balls.js'
import { NAMES } from './cast.js'
import { Whale } from './deep.js'
import { eyes } from './eye.js'
import { Few } from './few.js'
import { frame } from './frame.js'
import { painted } from './heaven.js'
import { hits } from './hits.js'
import { Home } from './home.js'
import { Others } from './others.js'
import { People } from './people.js'
import { Place } from './place.js'
import { Play } from './play.js'
import { Shop } from './shop.js'
import { Song } from './song.js'
import { stand } from './stand.js'
import { Watch } from './watch.js'
import { wishes } from './wish.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)

const demo = {
  light: { reach: 11.2, deep: 46, blobs: true }, hands: { stick: true, drag: false }, picture: { far: true }, sound: new Song(), stays: true,
  async load(s) { s.kit = new Robots(s.light); s.whale = new Whale(); s.things = s.kit.things = new Things(s); s.few = phone ? new Few() : null; await Promise.all([s.kit.load(...NAMES), s.kit.open('club'), s.whale.load(), s.things.load(), s.few?.load()]); s.few?.robots(s.kit) },
  async build(s) {
    const { scene, picture } = s, r = picture.renderer; Object.assign(s, airs, balls, eyes, frame, hits, wishes); s.club = demo.club; s.song = demo.sound; s.on = false; await stand(s)
    s.place = new Place(s, demo.club); s.play = new Play(s); s.others = new Others(s); s.play.sides(); s.home = new Home(s).build(); s.people = new People(s).build(); s.watch = new Watch(s); s.shop = new Shop(s)
    // What the deep shows is not part of the scene: its shaders are built here, all at once. Nothing may be drawn before the shaders are
    // ready, or they are built one after the other.
    for (const root of [scene, s.twice.below]) root.traverse(o => { if (o.material && !o.material.name) o.material.name = o.name || o.parent?.name || '' })
    const { under, below } = s.twice, shown = []; below.traverse(o => { shown.push([o, o.visible]); o.visible = true }); r.setRenderTarget(under); const deep = r.compileAsync(below, s.view.camera), { target, scene: faces, eye } = s.cast.crowd.paint; r.setRenderTarget(target); r.depth = false; const drawn = r.compileAsync(faces, eye); r.depth = true; r.setRenderTarget(null); for (const [o, v] of shown) o.visible = v; const { ready } = picture, once = painted(r); picture.ready = async () => { const done = await ready.call(picture); await Promise.all([deep, drawn, once]); return done }
    s.play.idle(); s.story.go('arrive'); s.eye(0, null); s.view.cut()
  },
  // first use of everything happens behind the curtain
  warm(s, i) {
    const p = V(0, 1, 5), { story } = s, { lit } = s.sides[1]; if (i === 0) { s.sky.update(0, s.view.camera); s.sea.update(0, 0, 0); s.cast.crowd.warm(s.picture.renderer); s.mirrorAll() } if (i === 1) { s.lanterns.up = 1; s.whale.shade.visible = true } if (i === 2) { s.hour = s.sky.hour.value = 2; s.fish.sky = 1; s.heaven(true) } if (i === 3) { s.morning(); s.height(620) } if (i === 4) { story.reset(); s.lanterns.up = 0 }
    if (i < 2) s.bolts.strike(p, [V(3, 0.1, 4), V(-3, 2, 4)], [0.5, 0.8, 1.3], 0.01)
    if (i === 0) { s.sparks.burst(p, V(0, 1, 0), 9, 3, lit); s.sparks.flash(p, 0.3, lit); s.sparks.mist(p, 3, 0.2, lit); s.paper.throw(0, 2, 5, 9, [0, 3, 0], [lit]) }
    story.warm(i); s.wild.warm(i); s.home.warm(i); s.wisps.warm(i < 4); s.heart.near.visible = i === 1; s.within.warm(i === 1)
  },
  start(s) { s.play.idle(); s.home.settle(); s.story.go('arrive'); s.place.open(demo.panels) },
  pass(dt, input, s) { s.turn(dt, input) },
  before(dt, s) { const c = s.view.camera; if (s.aloft) s.clouds.row.value = c.fov * Math.PI / 180 / Math.max(8, s.twice.under.height); s.sea.look(c); s.sea.update(s.dt, 0, 0); s.sky.update(s.dt, c); s.far.update(s.dt, c); s.drift.update(s.dt); if (!s.within.deep) { s.house.update(dt, c); s.twice.update(c) } s.things.update(s.dt); s.few?.worn(s.things); s.people.update(s.real, s.input); s.place.after(s.real) },
  menu(s) { s.place.menu() }
}
// club: club/club.js. panels: a promise of (place => the panels), or of null
export const run = (club, panels) => open(Object.assign(demo, { club, panels }))
