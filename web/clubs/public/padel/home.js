// SPDX-License-Identifier: Apache-2.0
// The club at home: who is here stands round me at the court, who is not here sits on the first steps and dreams, and the small robots
// of the club have the other places. Somebody comes: their robot wakes. A hello, a clap, a goal that was reached can be seen on them.
import * as T from 'three/webgpu'
import { Fn, attribute, dot, mix, normalize, positionWorld, smoothstep, varying, vec3 } from 'three/tsl'
import { phone } from '../engine/load.js'
import { MOVES } from '../engine/light.js'
import { mirrored } from '../engine/built.js'
import { CROWD } from './build.js'
import { Haze } from './lamps.js'
import { Member } from './member.js'
import { light as lit, mixed } from './colours.js'
import { clamp } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { PI, hypot, max, min, random, sin } = Math
const MANY = phone ? 9 : 16, CLOSE = phone ? 5 : 8, GONE = 6 // bodies in all; how many of them stand at the court; seconds until somebody counts as gone (a page that is loaded again)
// My own place, and those round me, the best ones first: x, z, the way one looks (0: at the picture). Between us one sees the heart in
// the glass. In an upright window there is room for two side by side, so there we stand one behind the other.
const spots = l => l.map(([x, z, turn]) => ({ x, y: 0, z, turn })), MINE = { wide: spots([[-0.95, 11.55, -0.36]])[0], tall: spots([[-1.05, 11.9, 0.1]])[0] }, PLACES = { wide: spots([[1.0, 10.3, -0.62], [-3.6, 9.4, 0.18], [2.6, 10.9, -0.85], [-2.3, 6.3, 0], [1.9, 8.2, -0.6], [3.45, 8.9, -0.75], [-4.2, 7.6, 0.25], [-1.6, 4.2, -0.1]]), tall: spots([[0.95, 10.85, -0.42], [-1.8, 8.9, 0.2], [2.0, 8.7, -0.38], [-0.7, 4.3, 0.05], [2.55, 5.4, -0.3], [-3.0, 5.6, 0.25], [2.75, 10.9, -0.5], [3.4, 7.2, -0.4]]) }
// the first two rows of the steps, two by two: neighbours lean on each other
const SEATS = []; for (const s of [1, -1]) for (const r of [0, 1]) for (const z of [6.75, 4.6, 8.9, 2.45]) for (const k of [0, 1]) SEATS.push({ x: s * (6.1 + r * 0.86), y: r ? 0.83 : 0.41, z: z - k * 0.8 + (r ? 0.35 : 0), turn: -s * PI / 2, side: (k ? -1 : 1) * s * 0.15 })

// While others play on the court (others.js) we stand outside its glass, where one sees the ball between us; for more than these there are the steps
const EDGE = { wide: spots([[1.4, 10.7, -0.95], [2.72, 10.75, -1.05], [-3.4, 10.75, 0.85]]), tall: spots([[1.0, 10.9, -0.75], [2.55, 10.9, -0.9], [-2.6, 10.6, 0.7]]) }
// While I look at things in the shop those beside me stand a little aside: a move takes three steps to my left. (The others stay where they are)
const aside = (l, o) => ({ wide: l.wide.map((p, i) => o.wide[i] ?? p), tall: l.tall.map((p, i) => o.tall[i] ?? p) }), SHOP = aside(PLACES, { wide: spots([[2.5, 9.7, -0.9]]), tall: spots([[2.2, 9.3, -0.6], [-2.7, 7.4, 0.3]]) }), SHOP_EDGE = aside(EDGE, { wide: spots([[2.6, 10.75, -1.0], [3.9, 10.75, -1.1]]), tall: spots([[2.4, 10.7, -0.8], [3.6, 10.7, -0.9], [-3.5, 10.5, 0.8]]) })

// Who is no member of the club plays all the same, and tries things on: as one of its robots, with no name (the panels show the same one: panels/card.js)
const GUEST = { id: 'guest', name: 'Guest', first: 'Guest', cast: 'bot-mint', worn: {}, colour: null, me: true }

export class Home {
  constructor(s) { Object.assign(this, { s, club: s.club, list: [], away: new Map(), focus: V(0, 1, 4), eye: V(0, 2, 16), pointer: V(0, 2, 16), moved: 0, fresh: false, next_: 0, wave: 0 }) }
  build() {
    const { s, club } = this, n = MANY + 2; this.lights = new Haze(s.light, Array.from({ length: n }, () => ({ at: [0, -50, 0], size: 0.36, hue: [1, 0.6, 0.25], strong: 0, part: 2 }))); const m = this.lights.build(); m.name = 'dreams'; s.scene.add(m); mirrored(m); this.ats = m.geometry.attributes.at; this.hues = m.geometry.attributes.hue; for (const a of [this.ats, this.hues]) a.setUsage(T.DynamicDrawUsage)
    this.balls = this.makeBalls(CLOSE + 1); this.sync(true)
    club.on('change', names => { if (names.has('people') || names.has('here') || names.has('matches')) this.fresh = true; if (names.has('moved')) this.goals() }); club.on('event', e => this.heard(e)); club.on('clap', c => this.clapped(c.person, c.target)); this.goals(true); return this
  }
  // small balls for those who play alone with one
  makeBalls(n) {
    const { light } = this.s, g = new T.InstancedBufferGeometry(), b = new T.SphereGeometry(0.036, 14, 10), m = new T.NodeMaterial(); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('normal', b.attributes.normal); const at = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute('at', at); g.instanceCount = n; const A = attribute('at', 'vec4'), N0 = varying(attribute('normal', 'vec3')); m.positionNode = A.xyz.add(attribute('position', 'vec3').mul(A.w))
    m.fragmentNode = Fn(() => { const P = positionWorld, N = normalize(N0), seam = smoothstep(0.1, 0.05, N.x.mul(N.x).sub(N.y.mul(N.z).mul(0.9)).abs()), felt = mix(vec3(0.62, 0.78, 0.06), vec3(0.85, 0.86, 0.78), seam); return light.finish(felt.mul(light.air(P, N).add(light.sun.mul(dot(N, light.to).clamp()).mul(2.2)).add(0.22)), { P }) })()
    const o = new T.Mesh(g, m); o.name = 'practice balls'; o.frustumCulled = false; o.layers.enable(MOVES); mirrored(o); this.s.scene.add(o); return { at, free: Array.from({ length: n }, (_, i) => i) }
  }

  // ---- who is who
  member(id) { return this.list.find(m => m.id === id) ?? null }
  person(id) { return id === GUEST.id ? GUEST : this.club.person(id) }
  get me() { return this.member(this.club.me) ?? this.member(GUEST.id) }
  awake(p) { return p.here || p.me || (this.away.get(p.id) ?? 99) < GONE }
  wanted(p) { const { s } = this; if ((s.on || s.watching) && s.live.people.some(q => q.me && p.me || q.id === p.id) || !p.me && s.others.at(p.id)) return 'off'; if (p.me) return s.watching ? 'watch' : 'here'; return !this.awake(p) ? 'dream' : s.on || s.watching ? 'watch' : 'here' }
  // everybody who has a body here: I, those who are here, and then the others in the order of the club
  sync(now = false) {
    const { club, s } = this, all = club.players, mine = all.find(p => p.me) ?? (club.guest ? GUEST : null), here = all.filter(p => !p.me && this.awake(p)).slice(0, CLOSE), rest = all.filter(p => !p.me && !here.includes(p)), stands = p => this.member(p.id)?.state === 'here' ? 0 : 1; here.sort((a, b) => stands(a) - stands(b)); const want = [...(mine ? [mine] : []), ...here, ...rest].slice(0, MANY); this.fresh = false; this.tall = s.place.narrow; let room = s.others.on ? EDGE[this.tall ? 'tall' : 'wide'].length : CLOSE
    for (const m of [...this.list]) if (!want.some(p => p.id === m.id) || m.cast !== (s.kit.models[m.person.cast] ? m.person.cast : 'bot-mint')) this.drop(m)
    for (const m of this.list) if (this.wanted(m.person) !== 'here') m.spot = null // their place is free for others
    for (const p of want) { let m = this.member(p.id); const fresh = !m; if (fresh) { this.next_++; m = new Member(this, p, this.next_); this.list.push(m) } let to = this.wanted(p); if (to === 'here' && !p.me && --room < 0) to = 'watch'; this.placed(m, p, to); if (p.me && to === 'here' && m.wants === 'watch') m.want('off', true) /* I am there when the eye comes home, and do not walk */; m.want(to, now || fresh && to === 'dream'); if (!fresh || !now) m.wear() } this.guests()
  }
  // a place at the court for those who are here, a seat for everybody
  placed(m, p, to) { const shape = this.tall ? 'tall' : 'wide'; if (p.me) m.spot = MINE[shape]; else if (to === 'here') { const shop = this.s.place?.where === 'shop', l = (this.s.others.on ? shop ? SHOP_EDGE : EDGE : shop ? SHOP : PLACES)[shape]; if (!l.includes(m.spot)) { const free = l.filter(q => !this.list.some(o => o.spot === q)), far = q => hypot(q.x - m.at.x, q.z - m.at.z); m.spot = (m.state === 'here' ? free.slice(0, 3).sort((a, b) => far(a) - far(b))[0] : free[0]) ?? l[0] } } if (!m.seat) { m.seat = SEATS.find(q => !this.list.some(o => o.seat === q)) ?? SEATS[0]; m.side = m.seat.side } }
  drop(m) { m.want('off', true); this.s.things.undress(m.b); m.b.group.removeFromParent(); this.list.splice(this.list.indexOf(m), 1) }
  // the small robots of the club leave the seats that belong to somebody
  guests() { const { cast } = this.s, c = cast.crowd; for (const g of cast.fans) { const q = g.seat, gone = this.list.some(m => m.seat && !m.person.me && hypot(m.seat.x - q.x, m.seat.z - q.z) < 0.72) || !this.s.on && this.list.some(m => m.spot && hypot(m.spot.x - q.x, m.spot.z - q.z) < 0.8); if (gone !== !!g.gone) { g.gone = gone; if (gone) c.hide(g); else c.place(g, q.x, q.y, q.z, q.turn) } } }

  // ---- once a frame
  update(dt, real, input) {
    const { s, club } = this, eye = s.view.camera.position; if (this.fresh || this.tall !== s.place.narrow) this.sync(); this.time = s.time0
    for (const p of club.players) { const was = this.away.get(p.id) ?? 99, n = p.here ? 0 : was + real; if (was < GONE !== n < GONE) this.fresh = true; this.away.set(p.id, n) }
    this.eye.lerp(eye, 0.3); this.look(real, input); if (s.on) this.focus.copy(s.orbs[s.match.ball.id].mesh.position); else if (s.watching) this.focus.copy(s.watching.focus); else if (s.others.on) this.focus.copy(s.orbs[0].mesh.position); else this.focus.lerp(this.point ?? this.eye, 1 - Math.exp(-real * 1.5))
    let k = 0; const { ats, hues } = this; for (const m of this.list) { m.update(dt); if (m.state === 'off') continue
      // the light of a dream: it leaves the head, goes up with the breath, and sinks again
      const glow = m.dreams = clamp((m.dreams ?? 0) + (m.state === 'dream' ? real * 0.7 : -real * 2.4)); if (glow > 0.01 && k < ats.count) { const u = sin(m.b.time * 1.9 + m.b.seed), h = m.hue ??= lit(mixed(m.person.colour ?? '#ffb75e', '#ffb75e', 0.55)), a = (0.0105 + 0.0045 * u) * glow; ats.setXYZW(k, m.head.x + sin(m.b.time * 0.5 + m.i) * 0.05, m.head.y + 0.62 + u * 0.05, m.head.z, 0.34); hues.setXYZW(k, h[0] * a * 60, h[1] * a * 60, h[2] * a * 60, 2); k++ } }
    for (; k < ats.count; k++) if (ats.getY(k) > -40) ats.setXYZW(k, 0, -50, 0, 0); ats.needsUpdate = hues.needsUpdate = true
    if (this.greets) { this.greets -= real; if (this.greets <= 0) this.greets = 0 } for (const o of this.soon ?? []) if ((o.t -= real) <= 0) { o.done = true; o.f() } if (this.soon?.length) this.soon = this.soon.filter(o => !o.done)
  }
  // where I point: my robot looks at it. With no pointer (thumbs, a controller) it looks at whoever looks at the picture
  look(real, input) {
    const { camera } = this.s.view, p = input?.pointers?.find(p => p.id !== undefined); this.moved += real; if (p && (abs(p.x - (this.px ?? 9)) > 0.004 || abs(p.y - (this.py ?? 9)) > 0.004)) { this.px = p.x; this.py = p.y; this.moved = 0 }
    if (this.px !== undefined && this.moved < 9 && this.me) { const q = (this.ray ??= V()).set(this.px, this.py, 0.5).unproject(camera).sub(camera.position).normalize(), far = max(1, this.me.at.distanceTo(camera.position) - 1.7); this.pointer.copy(camera.position).addScaledVector(q, far) } else this.pointer.lerp(camera.position, 1 - Math.exp(-real * 3))
  }
  later(t, f) { (this.soon ??= []).push({ t, f }) }
  // everybody at the court does the same, not quite at the same moment
  all(act) { this.list.forEach((m, i) => this.later(m.person.me ? 0 : (i * 0.618 % 1) * 0.28, () => { if (m.state === 'here') m.start(act); else if (act === 'cheer' || act === 'ride') m.joy(2.4) })) }
  // how little somebody weighs: 1 nothing. Far out in the sky those on the steps float a little all the time, also asleep
  light = 0
  airy(m) { return max(this.light, this.s.away && (m.state === 'dream' || m.state === 'watch') ? 0.45 : 0) }
  // the page is open: they see me come
  settle() { this.list.forEach(m => m.want(this.wanted(m.person), true)) }
  greet() { const { me } = this; me?.start('greet'); this.list.filter(m => m !== me && m.state === 'here').forEach((m, i) => this.later(0.35 + i * 0.28 + random() * 0.2, () => { if (m.state === 'here') m.start('greet') })) }
  warm(i) { if (i < 2) for (const m of this.list) m.b.group.visible = true; if (i === 2) this.settle(); this.lights.power.value.set(1, 1, 1, 1) }
  shadows(light, court, full) { let k = full ? 4 : 0; for (const m of this.list) { if (m.state === 'off' || m.state === 'dream' || m.state === 'watch') continue; light.blob(m.at.x, m.at.y + m.up + 0.3, m.at.z, 0.2); light.blob(m.at.x, m.at.y + m.up + 0.7, m.at.z, 0.25); if (k < 4) { const c = Math.cos(m.turn), q = Math.sin(m.turn); for (const e of [1, -1]) court.feet.array[k * 2 + (e > 0 ? 0 : 1)].set(m.at.x + c * 0.11 * e, m.at.z - q * 0.11 * e, m.at.y + m.up, 1); k++ } } for (; k < 4; k++) for (const e of [0, 1]) court.feet.array[k * 2 + e].set(0, 0, 9, 0) }

  // ---- what they do next. I look at the pointer; when nothing moves for a while I find something to do too
  next(m) {
    const p = m.person; if (p.me) { if (this.moved < 14 || m.doing === 'attend') return m.last = 'attend'; return m.last = m.last === 'attend' ? ['bounce', 'stretch', 'twist'][Math.floor(random() * 3)] : 'attend' }
    const mate = this.list.find(o => o !== m && !o.person.me && o.state === 'here' && !o.mate && o.doing === 'look' && hypot(o.at.x - m.at.x, o.at.z - m.at.z) < 3.4); if (mate && random() < 0.6) { m.mate = mate; mate.mate = null; const o = mate; o.end(); o.mate = m; o.start('talk'); return 'talk' }
    const all = ['bounce', 'stretch', 'look', 'twist', 'look', 'swing', 'bounce', 'look', 'dance'].filter(n => n !== m.last || n === 'look'); return m.last = all[Math.floor(random() * all.length)]
  }
  // something to look at: somebody who is near, the sea, whoever looks at the picture
  something(m) { if (this.s.others.on && random() < 0.7) return this.focus; const l = this.list.filter(o => o !== m && o.state !== 'off' && o.state !== 'dream'), r = random(); return r < 0.45 && l.length ? l[Math.floor(random() * l.length)].head : r < 0.75 ? this.eye : V(m.at.x + (random() - 0.5) * 16, 2 + random() * 3, m.at.z - 9) }

  // ---- what happens in the club
  woke(m) { const { s } = this; s.song.arrive?.(true); s.sparks.mist(V(m.at.x, m.at.y + 1.3, m.at.z), 5, 0.3, lit(m.person.colour ?? '#ffb75e')); for (const o of this.list) if (o !== m && o.state === 'here' && o.doing !== 'talk') this.later(0.4 + random() * 0.6, () => { if (o.state === 'here' && o.act) o.b.lookAt(m.head) }) }
  // somebody has arrived where they wanted to go
  landed(m) { if (m.state !== 'here' || m.went < 3 /* a step aside is no arrival */ || m.person.me && this.s.story.phase === 'arrive') return; m.start('greet'); const { me } = this; if (me && me !== m && me.state === 'here') this.later(0.5, () => { if (me.state === 'here' && m.state === 'here') { me.toward = m.head; me.start('greet') } }) }
  heard(e) {
    const a = this.member(e.actor), to = (e.targets ?? []).map(t => this.member(t)).filter(Boolean); if (e.kind === 'hello' && a) { const b = to[0]; if (b) { a.toward = b.head; b.toward = a.head } this.does(a, 'greet'); if (b) this.later(0.9, () => this.does(b, 'greet')) }
    else if (e.kind === 'clap') this.clapped(e.actor, e.targets?.[0]); else if (e.kind === 'gift') for (const m of to) this.does(m, 'cheer'); else if (e.kind === 'level_up') this.shine(a ?? to[0])
  }
  does(m, act) { if (!m) return; if (m.state === 'here') m.start(act); else m.joy(2, act === 'greet' ? 'happy' : 'joy') }
  clapped(from, to) { const a = this.member(from), b = this.member(to); if (this.last_ && this.last_.key === from + to && this.s.time0 - this.last_.at < 1.5) return; this.last_ = { key: from + to, at: this.s.time0 }; if (a) { a.toward = b?.head ?? null; this.does(a, 'cheer') } if (b) this.later(0.5, () => this.does(b, 'greet')); this.s.song.joy(0.3) }
  // somebody reached the goal of the day: gold runs up, and whoever sleeps smiles
  goals(first) { const is = this.active ??= new Set(); for (const p of this.club.players) { const on = this.club.moved(p.id).today.active; if (on && !is.has(p.id) && !first) this.shine(this.member(p.id)); if (on) is.add(p.id); else is.delete(p.id) } }
  shine(m) { if (!m || m.state === 'off') return; const { s } = this, p = V(m.at.x, m.at.y + 0.9, m.at.z); s.sparks.flash(p, 1.6, [1, 0.72, 0.28], 0.4); s.sparks.burst(p, V(0, 1, 0), phone ? 16 : 34, 3.4, [1, 0.72, 0.28]); s.song.pearl?.(1, 0.6); if (m.state === 'dream') { m.b.feel('joy', 2.6); m.b.hop(0.5) } else this.does(m, 'cheer') }
  flash(m) { const { s } = this, p = V(m.at.x, m.at.y + 0.85, m.at.z); s.sparks.flash(p, 1.4, lit(m.person.colour ?? '#ffd9a0'), 0.32); s.sparks.burst(p, V(0, 1, 0), phone ? 8 : 18, 2.4, lit(m.person.colour ?? '#ffd9a0')) }
  // those who look on are glad with a good point
  cheer(strong, long = 1.6) { for (const m of this.list) if (m.state === 'watch' && random() < strong + 0.25) this.later(random() * 0.3, () => m.joy(long * (0.8 + random() * 0.5))) }

  // ---- the shop: I wear something that is not mine yet (null: again what is mine). A move that somebody shows
  try(id) { const { me } = this, t = id && this.club.thing(id); if (!me) return; me.trial = t && t.slot !== 'shelf' && t.slot !== 'celebration' ? { [t.slot]: t.id } : null; me.wear() }
  celebrate(move, m = this.me) { return m?.celebrate(move) ?? false }

  // ---- small things: the ball on a racket, and what one hears of it
  show(m, on) { const { at, free } = this.balls; if (on) { m.slot ??= free.pop() ?? null; if (m.slot === null) return; const p = m.balls; if (p) at.setXYZW(m.slot, p.x, p.y, p.z, 1) } else if (m.slot !== undefined && m.slot !== null) { at.setXYZW(m.slot, 0, 0, 0, 0); free.push(m.slot); m.slot = null } else return; at.needsUpdate = true }
  near(m) { return clamp(1.25 - m.at.distanceTo(this.eye) / 14) }
  pan(m) { return clamp((m.at.x - this.eye.x) / 6, -1, 1) }
  tick(m, k) { const n = this.near(m); if (n > 0.05) this.s.song.tock(k * n, this.pan(m)) }
  step(m, k) { const n = this.near(m); if (n > 0.05) this.s.song.step({ loud: 0.05 * k * n, pan: this.pan(m) }) }
  swish(m) { this.s.song.swish(0.3 * this.near(m)) }
  babble(m) { this.s.song.babble(1.2 + m.seed * 0.7, { loud: 0.022 * this.near(m), pan: this.pan(m) }) }
}
const { abs } = Math
export { MINE, min }
