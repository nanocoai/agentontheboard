// SPDX-License-Identifier: Apache-2.0
// The place, as the panels know it (web/clubs/DESIGN.md): where the eye stands, what goes on, what one can do here. The panels never
// touch the world, and the world knows nothing of panels; this is the door between them.
import * as T from 'three/webgpu'
import { ask } from '../engine/load.js'
import { front } from './front.js'
import { past } from './past.js'
import { Touch } from './touch.js'
import { clamp, mix, smooth } from '../play/padel.js'
import { chime } from '../panels/sounds.js'
import { calm } from '../screens/dom.js'
import { Settings } from '../screens/settings.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { PI, abs, atan, exp, hypot, max, min, sin, tan } = Math, near = (a, b, k, dt) => a + (b - a) * (1 - exp(-dt * k))
// Where the eye stands: from, to, field of view. wide: a window that is wider than high; tall: a phone. Round the court every shape lies
// between them. At home people stand in other places in an upright window, so there it is one or the other; `fits`: the shape it is made
// for (width by height). A narrower one shows more above and below, never less of the people; `least`: how near it may come in a flat one.
const STAND = {
  home: { wide: [[-2.8, 2.0, 15.4], [0.9, 1.0, 4], 44], tall: [[-0.8, 2.75, 16.3], [0.4, 0.3, 5.2], 48], fits: [1, 0.7], least: [1, 0.74] },
  stands: { wide: [[0, 5.0, 15.9], [0, 1.12, -2.4], 41], tall: [[0, 8.6, 18.4], [0, 0.4, -0.6], 62] }
}
const KEY = 'court-on-the-whale', store = { get: () => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? {} } catch { return {} } }, set: o => { try { localStorage.setItem(KEY, JSON.stringify({ ...store.get(), ...o })) } catch { /* a page without a memory works too */ } } }
// everybody who stands or sits here; whoever is on the way counts where they go
const around = ({ cast, home }, but = () => true) => [...cast.fans.filter(g => !g.gone).map(g => g.seat), ...home.list.filter(o => o.state !== 'off' && but(o)).map(o => o.state === 'way' && (o.then === 'here' ? o.spot : o.seat) || o.at)]

export class Place {
  constructor(s, club) {
    Object.assign(this, { s, club, where: 'home', who: null, ears: new Map(), panels: null, flight: null, free: null, told: '', drift: [0, 0] }); this.known = !!store.get().seen; new Settings().start() // (the opening is already as somebody wants it, before the panels are there)
    this.touch = new Touch(s).add({ kind: 'heart', size: 1.25, behind: 3, at: () => s.heart.world(0, 0.1, 0), act: () => s.heart.touched() }, { kind: 'heart', id: 'bell', size: 0.85, wide: 0.9, at: () => s.club.tank.ready && !s.club.tank.next ? s.bell.at : null, act: () => s.bell.strike(0.35) }, { all: () => this.where === 'home' ? s.keep.list.map(o => o.hand ??= { kind: 'heart', id: o.n, size: 0.34, at: () => o.p, act: () => s.keep.nudge(o) }) : [] }, { all: () => this.where === 'heart' ? [] : s.home.list.filter(m => m.state !== 'off').map(m => m.target ??= { kind: 'person', id: m.id, first: m.person.me, quiet: m.id === 'guest' /* (nobody can read about a guest) */, size: 0.62, wide: 0.72, at: () => m.state === 'off' ? null : V(m.at.x, m.at.y + m.tall * 0.5, m.at.z), ground: () => m.at, act: () => s.home.does(m, m.state === 'dream' ? 'cheer' : 'greet') }) }, { all: () => this.where === 'heart' ? [] : s.others.targets })
  }
  // ---- both directions
  on(name, fn) { let l = this.ears.get(name); if (!l) this.ears.set(name, l = new Set()); l.add(fn); return () => l.delete(fn) }
  tell(name, what) { for (const fn of this.ears.get(name) ?? []) try { fn(what) } catch (e) { console.error(e) } }
  // The page is ready. panels: a promise of (place => panels), or of null
  async open(panels) { const make = await panels; if (!make) return; try { this.panels = await make(this) ?? null } catch (e) { console.error('no panels:', e) } }
  get sport() { return 'padel' }
  // Less motion: the eye flies nowhere, and nothing shakes. The device says so, or the switch in the panels; both put `calm` on the page
  get still() { return calm() }
  get me() { return this.club.me }
  get memory() { return store }

  // ---- what goes on
  get mode() { const { s } = this; return s.story?.film ? 'film' : s.on ? 'play' : s.watching ? 'watch' : this.flight ? 'fly' : 'home' }
  get busy() { const { s } = this; return this.mode === 'film' || s.on && !s.live.result || !!s.watching?.point }
  get game() { return this.s.play.game }

  // ---- where the eye is
  // One standpoint in the shape of the free part of the window: { at, to, fov, lens }
  stay(name = this.where, who = this.who) {
    const { s } = this, W = innerWidth, H = innerHeight, r = this.free ?? { x: 0, y: 0, w: W, h: H }, aspect = r.w / r.h, up = +this.narrow, o = this.special(name, who, up) ?? STAND[name] ?? STAND.home; if (o.eye) return { ...o.eye, dive: false, kind: null } // (it has looked at the window itself)
    const tall = o.fits ? up : 1 - smooth(0.55, 1.35, aspect), a = o.wide, b = o.tall ?? o.wide, m = i => V(...a[i].map((v, k) => mix(v, b[i][k], tall))), at = m(0), to = m(1); let fov = mix(a[2], b[2], tall); if (o.face) to.y = mix(to.y, o.face, smooth(0.3, 0.14, r.h / H)) // only a strip is left over the card of a phone: then the face, not the belt
    if (aspect > 2) fov /= 1 + (aspect - 2) * 0.12 // very wide: closer, or everybody is small
    fov = 2 * atan(tan(fov * PI / 360) * (o.fits ? max(o.least[up], o.fits[up] / aspect) : 1) * H / r.h) * 180 / PI; return { at, to, fov: min(fov, 86), lens: o.lens ?? (o.dive ? at.distanceTo(to) : at.distanceTo(s.home?.me?.at ?? to)), dive: !!o.dive, kind: o.kind ?? null }
  }
  // an upright window. It is the window that counts, not its free part: nobody changes places because a card came
  get narrow() { return innerWidth / innerHeight < 0.86 }
  special(name, who) { return name === 'person' ? this.facing(who) : this.s.stands?.[name]?.() ?? null }
  // In front of somebody, and nobody between (front.js): from the side of the picture, or who sits on the steps from the court, and the cage lets
  // the eye through; who plays, from the door at the net, through a long lens that goes with them
  facing(id) {
    const { s } = this, m = s.home.member(id), q = s.others.at(id); if (q) { const at = [6.2, 1.75, q.z > 0 ? -0.3 : 0.3], far = hypot(at[0] - q.x, at[2] - q.z); return { kind: 'court', wide: [at, [q.x, 0.74, q.z], atan(1.25 / far) * 360 / PI], lens: far, face: 0.9 } }
    if (!m) return null; const way = m.state === 'way', up = m.at.y > 0.2 && !way, was = this.side?.id === id && this.side.up === up ? this.side.way : -1, others = way && was >= 0 ? [] : around(s, o => o !== m)
    const o = front(m.at, up, others, was); this.side = { id, up, way: o.way }; return { kind: o.name + o.way, wide: [o.at, o.to, o.fov], lens: o.lens, face: m.at.y + m.eyes }
  }
  go(where) {
    const who = where?.person ?? null, name = who ? 'person' : where; if (this.mode === 'film' || this.s.on || this.s.watching && name !== 'home') return false; if (name === 'person' ? !this.s.home.member(who) : name !== 'home' && !STAND[name] && !this.s.stands?.[name]) return false; if (name === this.where && who === this.who) return true
    this.fly(() => { this.where = name; this.who = who }); if (who) this.meets(who); this.tell('where', name); return true
  }
  // whoever is awake greets when the eye comes
  meets(id) { const { home } = this.s; home.later(this.still ? 0 : 0.5, () => { const m = home.member(id); if (this.who === id && (m?.state === 'here' && m.doing !== 'greet' || m?.state === 'watch' && !m.until)) home.does(m, 'greet') }) }
  // what one sees now
  eyeNow() { const v = this.s.view; return { at: v.seenAt.clone(), to: v.seenTo.clone(), fov: v.seenFov, lens: this.s.picture.focus.value } }
  // from there to the next standpoint. swap: what changes meanwhile
  fly(swap, long) {
    const from = this.eyeNow(), was = this.stay().dive; swap?.(); const to = this.stay(), far = from.at.distanceTo(to.at) + from.to.distanceTo(to.to) * 0.4; if (this.still) { this.flight = null; return } if (to.dive !== was) { const low = to.dive ? to.at : from.at; from.over = V(low.x * 0.7, 2.6, low.z + 2.4) } /* through the glass goes the way over the middle of the court, not through its edge */ else { const o = past(from.at.toArray(), to.at.toArray(), around(this.s)); if (o) from.over = V(...o) }
    this.flight = { ...from, t: 0, long: long ?? clamp(0.5 + far * 0.075, 0.6, 1.2) }; this.s.song.swoosh?.(0.5)
  }
  // the eye, once a frame, while nobody plays
  look(real, v) {
    const w = this.stay(), { s } = this, p = s.input?.pointers?.find(p => !p.touch)
    // whoever one looks at goes on (from the steps to the court, onto it, or away from it): the eye flies after them, it never jumps. And it goes softly with who plays
    if (w.kind && this.kind && w.kind !== this.kind && !this.flight) this.fly(); this.kind = w.kind; if (w.kind === 'court') w.to.copy(this.soft = this.soft?.lerp(w.to, 1 - exp(-real * 6)) ?? w.to.clone()); else this.soft = null; const f = this.flight; if (f) { f.t += real; const u = clamp(f.t / f.long), k = u * u * u * (u * (u * 6 - 15) + 10); if (f.over) w.at.multiplyScalar(k * k).addScaledVector(f.over, 2 * k * (1 - k)).addScaledVector(f.at, (1 - k) * (1 - k)); else w.at.lerpVectors(f.at, w.at, k); w.to.lerpVectors(f.to, w.to, k); w.fov = mix(f.fov, w.fov, k); w.lens = mix(f.lens, w.lens, k); w.at.y += sin(u * PI) * min(1.2, f.at.distanceTo(w.at) * 0.03); if (u >= 1) this.flight = null }
    // it breathes, and goes a little with the mouse, so one feels the room
    if (!this.still) { const t = s.time0, k = this.where === 'home' ? 1 : 0.5; this.drift[0] = near(this.drift[0], (p?.x ?? 0) * 0.16 * k, 2.2, real); this.drift[1] = near(this.drift[1], (p?.y ?? 0) * 0.07 * k, 2.2, real); w.at.x += this.drift[0] + sin(t * 0.31) * 0.035 * k; w.at.y += this.drift[1] + sin(t * 0.43 + 1) * 0.022 * k } if (s.cam.shake > 0.001) { s.cam.shake = near(s.cam.shake, 0, 7, real); w.at.x += sin(s.time0 * 71) * s.cam.shake; w.at.y += sin(s.time0 * 83 + 1) * s.cam.shake }
    v.at.copy(w.at); v.to.copy(w.to); v.fov = w.fov; v.roll = near(v.roll, 0, 6, real); v.go(real, 0); s.lens(w.lens)
  }
  // The part of the window that no panel covers. The middle of the picture goes there, and the standpoints fit into it
  room(r) { this.want = r && r.w > 40 && r.h > 40 ? { x: r.x, y: r.y, w: r.w, h: r.h } : null; if (!this.free) this.free = { ...this.space } }
  // ... and on a phone that lies on its side the round dial of home stands before the lower part: right where my face would be
  get space() { const W = innerWidth, H = innerHeight, o = this.want ?? { x: 0, y: 0, w: W, h: H }; return H < 480 && W > H && o.h > H * 0.9 && this.where === 'home' && (this.mode === 'home' || this.mode === 'fly') ? { ...o, h: H * 0.74 } : o }

  // ---- every frame: first what hands want, at the end what has changed
  update(real, input) {
    const { s } = this, o = this.space; s.view.free = [0.5 - (o.x + o.w / 2) / innerWidth, 0.5 - (o.y + o.h / 2) / innerHeight]; if (this.free) for (const k of ['x', 'y', 'w', 'h']) this.free[k] = this.still ? o[k] : near(this.free[k], o[k], 9, real); s.court.table.value = this.narrow || s.story.part ? 0 : near(s.court.table.value, this.where === 'shop' ? 0 : 1, 7, real) /* (in the shop it would stand before my moves) */; s.court.clear.value = near(s.court.clear.value, this.where === 'person' && !this.kind?.startsWith('deck') ? 2.4 : 1, 5, real)
    s.shop.update(real); if (this.mode === 'home' && !this.panels?.busy) this.touch.update(real, input); else this.touch.quiet()
  }
  after() { const { s } = this; s.play.update(); const m = this.mode; if (m !== this.told) { this.told = m; this.tell('mode', m) } }
  // the arrival is over
  arrived() { const { s } = this; store.set({ seen: 1 }); this.known = true; this.where = 'home'; this.who = null; if (s.home && !s.on) { s.home.greet(); s.wisps.shower() } this.tell('where', 'home') }
  menu() { this.tell('menu') }

  // ---- onto the court, and back
  async play({ room = 'open', team = null, level } = {}) {
    const { s } = this; if (this.mode === 'film') return false; if (s.on && s.play.room === room) { if (s.live.result) s.again = true; return true } if (s.watching) this.leave(true)
    s.others.clear(); const from = this.eyeNow(); this.flight = null; this.touch.quiet(); this.where = 'court'; this.who = null; const { story } = s, coming = s.play.begin({ room, team, level }); s.home.sync(); story.key = ''; story.follow(0); story.last = from; story.back = story.long = this.still ? 0 : 1.25; s.song.arrive(true); this.tell('where', 'court'); this.told = ''; return coming
  }
  leave(now = false) {
    const { s } = this, { story } = s; if (s.watching) { const from = this.eyeNow(); s.watch.end(); this.where = 'home'; this.fly(null, 1.1); if (this.flight) Object.assign(this.flight, from); if (!now) this.tell('where', 'home'); return true } if (!s.on) return true; const home = story.base ? 'away' : 'evening', far = story.phase !== 'match' || story.place !== home || (s.away ?? 0) !== story.base; s.play.idle(); s.hint(''); if (far) { story.mask = 1; s.veil(1, s.aloft ? 'night' : 'dawn'); story.homeward() } story.go('home'); s.home.sync(); this.where = 'home'; this.fly(null, 1.1); if (far) this.flight = null; if (!now) this.tell('where', 'home'); return true
  }
  seat(i) { const { s } = this; if (s.on) s.live.sit(i) }
  two(on) { const { s } = this; if (s.on && s.play.room !== 'bet' && !String(s.play.room).startsWith('bet:')) s.pair(!!on) }
  mood(k) { if (this.s.on) this.s.live.say(k) }

  // ---- the club's match (watch.js)
  watch(id, o) { const ok = this.s.watch.begin(id, o); if (ok) { this.flight = null; this.touch.quiet(); this.where = 'stands'; this.who = null; this.tell('where', 'stands') } return ok }
  get match() { return this.s.watch.state }
  seek(t) { this.s.watch.seek(t) }
  pause(on) { this.s.watch.pause(on) }
  speed(k) { this.s.watch.speed(k) }

  // ---- the bell
  async ring() { return this.club.launch() }

  // ---- what I wear, and moves
  try(thing) { const id = thing?.id ?? thing ?? null; this.s.home.try(id); this.s.shop.show(id) }
  celebrate(move) { this.s.home.celebrate(move) }

  // ---- where something is in the window: { x, y } in points, near: 1 beside the eye, 0 far away
  spot(what) {
    const { s } = this, { camera } = s.view, id = what?.person; let at = null; if (id) { const m = s.home.member(id), o = s.others.at(id); if (o) at = V(o.x, o.y + 1.9, o.z); else if (!m || m.state === 'off') return null; else at = V(m.at.x, m.at.y + m.up + m.tall + 0.12, m.at.z) } else at = this.touch.all().find(o => o.kind === what)?.at() ?? (what === 'court' ? V(0, 1.2, 0) : null); if (!at) return null
    const far = at.distanceTo(camera.position); at.project(camera); if (at.z > 1 || Math.abs(at.x) > 1.05 || Math.abs(at.y) > 1.05) return null; return { x: (at.x + 1) / 2 * innerWidth, y: (1 - at.y) / 2 * innerHeight, near: clamp(1.15 - far / 16) }
  }

  // ---- sound and picture
  // most of what the panels want to hear the club has in a voice of its own; the bell rings itself
  // (somebody calls me onto the court: the bell of the club itself rings, once)
  sound(name) { const { song, bell } = this.s; if (name === 'call') bell.strike(1); if (song.voices[name]) song.say(name); else if (name !== 'bell') chime(song, name) }
  loud(k) { this.s.song.loud(k) }
  quality(v) { this.s.picture.quality(v) }
}
export { STAND, ask, store }
