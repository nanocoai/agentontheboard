// SPDX-License-Identifier: Apache-2.0
// What moves, shines and answers on the floors: water, words on the walls, things that float, what one can do there. A floor that the office built brings its own
// file when the house has it; a floor of a team when somebody looks at it for the first time (play.js). A floor that has none stands still and is there all the same.
//   Each gives: update(dt, camera), and `acts`, what one can do with one tap: { id, say, at: [x, y, z], far, up, wide, to: { x, z, turn, play }, run(me) }
//   at, also: where its words hang and where one can tap, on the floor's own measure; far: from how near it is offered (0: only for a tap); sits: to whoever sits in
//   this hall. to: where one goes first, none: run(me, p) knows the way itself, p: the place tapped on; play: what one does from there on (me.js, play)
import * as T from 'three/webgpu'
import { again } from '../../engine/load.js'
const FILES = {
  'hall-pool': () => import('./pool.js'), 'hall-cinema': () => import('./cinema.js'), 'hall-arcade': () => import('./arcade.js'), 'hall-canteen': () => import('./canteen.js'),
  tea: () => import('./tea.js'), harbour: () => import('./harbour.js'), garage: () => import('./garage.js'), machines: () => import('./machines.js'), atelier: () => import('./atelier.js'), roof: () => import('./roof.js'), greenhouse: () => import('./greenhouse.js'), lab: () => import('./lab.js'),
  court: () => import('./calm.js'), meet: () => import('./calm.js'), library: () => import('./calm.js'), canteen: () => import('./calm.js')
}, { floor, hypot, random } = Math
export class Halls {
  constructor(s) { this.s = s; this.all = new Map(); this.coming = new Set(); this.offer() }
  /** The moving part of the hall on floor f, if it is there. */
  on(f) { return this.all.get(f) }
  async come(q) {
    const { s } = this, { Hall } = await again(FILES[q.way]), group = new T.Group(), list = []; group.name = q.way; group.visible = false; group.position.y = s.house.y(q.f); const hall = new Hall(s, q, group); s.scene.add(group); group.traverse(o => { if (o.isMesh) list.push(o) }); await s.house.prepare(list); this.all.set(q.f, Object.assign(hall, { q, group }))
  }
  update(dt, camera) {
    const { s } = this, { house, plan, launch, eye } = s, near = launch.film || eye.mode === 'house' ? -1 : eye.floor, come = q => { if (!FILES[q.way] || this.coming.has(q.f)) return; this.coming.add(q.f); this.come(q).catch(e => console.warn(`${q.way}:`, e.message)) }
    const { roof } = this, h = roof && roof.f !== house.n && this.all.get(roof.f); if (h) { this.all.delete(roof.f); this.coming.delete(roof.f); roof.f = house.n; this.all.set(roof.f, h); this.coming.add(roof.f) } // (the office built a floor: the garden went up)
    for (const q of plan.floors) if (q.kind === 'hall' || q.f === near) come(q); if (near === house.n) come(this.roof ??= { f: near, kind: 'roof', way: 'roof' })
    for (const h of this.all.values()) { const here = h.group.visible = !house.away && !launch.film && !!house.seen?.includes(h.q.f); h.group.position.y = house.y(h.q.f); if (here) { h.update(dt, camera); this.lead(h, dt) } }
  }
  // the others do it, too: whoever stands beside one of these things in their break uses it now and then
  lead(h, dt) {
    if (h.q.kind === 'hall' || (h.wait = (h.wait ?? 2.5) - dt) > 0) return; h.wait = 4 + random() * 5; const l = []
    for (const a of h.acts) for (const [x, z, far] of !a.they ? [] : a.they[0].length ? a.they : [a.they]) for (const p of this.s.people.all) if (p.soul && !p.you && !p.remote && !p.trip && !p.sits && !p.queue && p.floor === h.q.f && hypot(p.at.x - x, p.at.z - z) < far) l.push([a, p]); if (l.length) { const [a, p] = l[floor(random() * l.length)]; a.does(p) }
  }
  // ---- what one can do: offered when one stands near it, and with a tap from anywhere on that floor
  offer() {
    const { office, eye, house } = this.s; if (!office) return; const V = new T.Vector3()
    office.add((see, me) => { const h = this.on(me.floor), sits = me.mode === 'sit' && !!h?.sat; for (const a of h?.acts ?? []) if (sits ? a.sits : me.mode === 'walk' && !a.sits && a.far !== 0) see('do', `${h.q.way} ${a.id}`, a.sits ? me.robot.at : V.clone().set(a.at[0], me.pos.y, a.at[2]), a.far || 1.7, a.say, { up: a.sits ? 1.7 : a.at[1] + (a.up ?? 0.4), bias: a.bias ?? 0, act: () => this.start(h, a) }) })
    ;(office.points ??= []).push(see => { const h = this.on(eye.floor), raise = house.raised(eye.floor); for (const a of h?.acts ?? []) if (!a.sits || h.sat) for (const p of a.also ? [a.at, ...a.also] : [a.at]) see('do', `${h.q.way} ${a.id}`, V.clone().set(p[0], eye.floor * house.rise + p[1], p[2]), 0, a.say, { raise, wide: a.wide ?? 0.7, up: 0, act: () => this.start(h, a, p) }) })
  }
  start(h, a, p = a.at) {
    const { game } = this.s, { me } = game, { to } = a; if (me.mode === 'play' && a.again?.(me)) return
    const run = (me, p) => a.run ? a.run(me, p) : a.does(this.s.people.mine); if (!to || me.mode === 'walk' && !me.car && !to.play && me.floor === h.q.f && hypot(me.pos.x - to.x, me.pos.z - to.z) < 0.5) { if (to) me.turn = to.turn ?? me.turn; run(me, p); return } const { play } = to; game.visit({ floor: h.q.f, x: to.x, z: to.z, turn: to.turn, ...(play && { play: play(me) }) }, () => { if (me.floor === h.q.f && (a.run || a.does)) run(me) })
  }
}
