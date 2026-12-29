// SPDX-License-Identifier: Apache-2.0
// The place, as the panels know it (web/clubs/DESIGN.md): where the eye stands, what goes on, what one can do here. The panels never
// touch the world, and the world knows nothing of panels; this is the door between them.
import * as T from 'three/webgpu'
import { chime } from '../panels/sounds.js'
import { Game } from './game.js'
import { find } from './look.js'
import { Opening } from './opening.js'
import { Taps } from './taps.js'
import { heart, person, stands } from './views.js'
const { max, min } = Math, A = new T.Vector3(), SEEN = { x: 0, y: 0, on: true, far: 0 }, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), KEY = 'the-ring'
// what this browser remembers of the club: the way in is shorter the second time, and the stands know when I was here last
export const memory = { get all() { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {} } catch { return {} } }, set(more) { try { localStorage.setItem(KEY, JSON.stringify({ ...this.all, ...more })) } catch { /* a page without a memory works too */ } } }
export class Place {
  constructor(stage) { Object.assign(this, { stage, sport: 'soccer', where: 'home', who: null, ears: new Map(), panels: null, told: 'home' }); this.taps = new Taps(stage) }
  // ---- both directions
  on(name, fn) { let l = this.ears.get(name); if (!l) this.ears.set(name, l = new Set()); l.add(fn); return () => l.delete(fn) }
  tell(name, what) { for (const fn of this.ears.get(name) ?? []) try { fn(what) } catch (e) { console.error(e) } }
  // the page is ready. panels: a promise of (place => the panels), or of null
  async join(panels) { try { const make = await panels; this.panels = await make?.(this) ?? null } catch (e) { console.error('no panels:', e) } }
  get me() { return this.stage.club?.me ?? null }
  // ---- what goes on
  get mode() { const { stage: s } = this; return s.opening?.on || s.cup?.on ? 'film' : s.game ? 'play' : s.match ? 'watch' : s.look.flying ? 'fly' : 'home' }
  get busy() { const { stage: s } = this; return s.opening?.on || s.cup?.on || (s.game ? !s.game.result : !!s.match?.hot) || false }
  get game() { return this.stage.game?.told ?? null }
  // ---- where the eye stands
  view(name, who) { const { stage: s } = this; return name === 'home' ? s.home.view : name === 'heart' ? heart(s) : name === 'stands' ? stands(s) : name === 'person' ? person(s, who) : name === 'shop' ? s.shop.view : null }
  go(to) {
    const { stage: s } = this, who = to?.person ?? null, name = who ? 'person' : to; if (s.game || s.opening?.on || s.cup?.on || who && !s.home.person(who)) return false; if (s.match) return name === 'home' ? this.leave() : name === 'stands'
    if (name === this.where && who === this.who) return true; const view = this.view(name, who); if (!view) return false; const was = this.where; this.where = name; this.who = who; s.look.to(view, was === 'heart' || name === 'heart' || name === 'stands' || was === 'stands' ? 1.2 : 0.95); s.sound.swoosh?.(0.4); s.shop.go(name); if (who) s.home.person(who).meet(); if (name === 'home') s.home.again(); this.tell('where', name); return true
  }
  // ---- a ball in play, and back
  // room: 'open' (everybody of the club), 'alone' (only robots, in this page) or that of a challenge. team: for whom I play
  async play({ room = 'open', team = null, level } = {}) {
    const { stage: s } = this; if (s.opening?.on || s.cup?.on) return false; if (s.game) { if (s.game.room === room) return true; s.game.close(); s.game = null } if (s.match) { s.match.close(); s.match = null }
    const mine = s.teams.of(team ? { team } : this.me); s.home.quietly(); s.shop.go('court'); this.taps.quiet(); s.game = new Game(s, { room, side: mine, level }); s.cast.show(true); this.where = 'court'; this.who = null; document.body.classList.add('playing'); s.look.to((dt, out) => s.game?.view(dt, out) ?? s.home.pose(out), 1.15); s.game.open(); s.sound.swoosh?.(0.6); this.tell('where', 'court'); this.tell('game'); return true
  }
  leave() {
    const { stage: s } = this; if (s.game) { s.game.close(); s.game = null } else if (s.match) { s.match.close(); s.match = null } else return this.go('home')
    s.cast.show(false); document.body.classList.remove('playing', 'quiet'); this.where = 'home'; this.who = null; s.home.back(); s.look.to(s.home.view, 1.1); s.sound.swoosh?.(0.5); this.tell('where', 'home'); this.tell('game'); return true
  }
  seat(i) { this.stage.game?.live.sit(i) }
  two(on) { const { stage: s } = this, g = s.game; if (!g || String(g.room).startsWith('bet')) return false; if (on === g.live.seats.length > 1) return true; if (on) { if (!g.live.more()) return false } else g.live.less(); s.hands.two = !!on; s.signs.hint(on ? 'two' : ''); this.tell('game'); return true }
  mood(k) { this.stage.game?.live.say(k) }
  // ---- the club's match (match.js)
  watch(id, how) { const { stage: s } = this, was = this.where; if (!s.see?.(id, how)) return false; this.where = 'stands'; this.who = null; if (was !== 'stands') this.tell('where', 'stands'); this.tell('game'); return true }
  get match() { return this.stage.match?.told ?? null }
  seek(t) { this.stage.match?.seek(t) } pause(on) { this.stage.match?.pause(on) } speed(k) { this.stage.match?.speed(k) }
  // ---- the great whistle: the club asks the server, the countdown comes back to everybody
  async ring() { return this.stage.club?.launch() ?? { ok: false } }
  // ---- what I wear, and my moves
  try(thing) { const id = thing?.id ?? thing ?? null; this.stage.home.me?.try(id); this.stage.shop.show(id) }
  celebrate(move) { this.stage.home.me?.celebrate(move) }
  // ---- where something is in the window, in points. near: 1 beside the eye, 0 thirty metres away. null: not to be seen
  spot(what) {
    const { stage: s } = this, id = what?.person; let p = null; if (id) { const f = s.home.person(id); if (f?.body.frame.visible) p = f.body.over; else { const m = s.cast.on && s.cast.men.find(m => m.person === id); if (m) p = m.over } } else p = this.taps.more.find(o => o.kind === what)?.at() ?? (what === 'court' ? A.set(0.65 * 16.6, -0.76 * 16.6, 0) : what === 'heart' ? s.home.middle : null); if (!p) return null
    const v = find(s.camera, p, SEEN); return v.on ? { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, near: clamp(1.1 - v.far / 30) } : null
  }
  // ---- sound and picture
  // the small sounds of the panels. While Cup Night is counted the drum and the great whistle of the ring speak
  sound(name) { const { cup, sound } = this.stage; if (!(cup?.counts && ['tick', 'beat', 'whistle'].includes(name))) chime(sound, name) }
  loud(k) { this.stage.sound.loud(k) }
  quality(v) { this.stage.picture.quality(v) }
  // the part of the window that no panel covers
  room(r) { this.stage.look.room(r?.w > 40 && r?.h > 40 ? r : undefined) }
  // ---- the way in, once. A key, a tap, a stick makes it short; with less motion there is none
  enter(still) {
    const { stage: s } = this, { look, home } = s; if (still || look.calm.matches) { look.cut(home.view); home.greet(); s.stands.stream(); return this.tell('mode', this.told = this.mode) }
    const way = s.opening = new Opening(s, (dt, out) => home.pose(out), () => home.me?.body.c ?? home.middle, { side: home.S, again: !!memory.all.seen }); memory.set({ seen: 1 }); document.body.classList.add('quiet'); look.cut((dt, out) => way.pose(dt, out)); this.tell('mode', this.told = 'film')
  }
  // every frame: hands first
  hands(dt, input) {
    const { stage: s } = this, way = s.opening; if (way) { if (input.press || input.hits.size || input.pointers.some(p => p.fresh)) way.short(); if (way.left < 0.5 && !this.waved) { this.waved = true; s.home.greet() } if (!way.on) { s.opening = null; document.body.classList.remove('quiet'); s.stands.stream(); if (this.where === 'home' && !s.cup?.on) { s.look.cut(s.home.view); this.tell('where', 'home') } } return this.taps.quiet() } // (whoever has pressed Play in this very moment is at the court already)
    if (s.cup?.on) s.cup.hold(dt, input); if (s.game || s.match || s.cup?.on || this.panels?.busy) this.taps.quiet(); else this.taps.update(dt, input)
  }
  // at the end of a frame: what has changed
  after() { const { mode } = this; if (mode !== this.told) { this.told = mode; this.tell('mode', mode) } }
  menu() { this.tell('menu') }
}
