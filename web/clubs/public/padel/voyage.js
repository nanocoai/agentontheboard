// SPDX-License-Identifier: Apache-2.0
// The journey of the club. Somebody rings the bell; twelve seconds long everybody who has the club open counts, all at the same second; then
// the whale breathes in and carries the club to the place of this journey (places.js). There it stays for a day, for whoever comes. What one
// sees on the way is in shots.js. Every deed in here belongs to the story (Object.assign(Story.prototype, voyage)).
//   by hand, on a page with ?still:   story.depart(3, 0)   the journey with this number begins now; from the sea (0), or from the place of another one
//                                     story.seek(15.5)     its film stands at this second; then stage.frame(1 / 30) goes on from there
import { DAY, whereNow } from './places.js'
import { SHOTS, WAYS } from './shots.js'
import { clamp, mix, smooth } from '../play/padel.js'
const { ceil, max, min } = Math, GOLD = [1, 0.62, 0.22], COUNT = 12
export const voyage = {
  // Where does the club live now? 0: in the sea. Else the number of the journey that is not older than a day. Asked in every frame
  abide(real) {
    const { s } = this, { club } = s, { tank, now } = club, { next } = tank; if (next && this.trip?.id !== next.id) this.trip = { id: next.id, number: next.number, at: Date.parse(next.at), last: 99 }
    const o = this.trip; this.left = null; this.inhale = max(0, (this.inhale ?? 0) - real * 1.4)
    if (o && !o.gone) { const left = (o.at - now) / 1000; if (left > 0) { this.left = left; this.count(o, left) } else { o.gone = true; this.base = o.number; if (this.free() && !document.hidden && left > -1.5) this.go('journey'); else this.settle() } return }
    this.looked = (this.looked ?? 9) + real; if (this.looked > 2) { this.looked = 0; this.base = this.abode(); this.remember(); this.settle() }
  },
  // the balls of glass: one for each journey. The one of this journey comes down when the film ends
  remember(now = false) { const { s, trip: o } = this, l = new Set((s.club.tank.flown ?? []).map(v => v.number)); if (o?.gone) { if (this.phase === 'journey' && !/back|calm/.test(this.scene?.name)) l.delete(o.number); else l.add(o.number) } s.keep.set([...l].sort((a, b) => b - a), now) },
  abode() { const { tank, now } = this.s.club, o = this.trip; return o?.hand || o?.gone && now - o.at < DAY && o.number >= (tank.flown?.[0]?.number ?? 0) ? o.number : whereNow(tank, now) },
  // nobody plays, nothing runs: the eye is at home, or at one of its places
  free() { const { s } = this; return this.phase === 'home' && !s.on && !s.watching },
  // the sky over the club is another one than where it lives: a cloud goes by, and behind it is the right one
  settle() { const { s } = this; if (!this.free() || this.place === (this.base ? 'away' : 'evening') && (s.away ?? 0) === this.base) return; this.mask = 1; s.veil(1, this.base ? 'night' : 'dawn'); this.homeward() },
  homeward() { if (this.base) this.toAway(this.base); else this.reset() },
  // the place of journey n, at once, without the way there
  toAway(n) { const { s } = this; this.place = 'away'; s.outside(false); s.hour = s.sky.hour.value = 2; s.heaven(true, n); s.waters(0.12); s.lagoon.visible = true; s.fish.sky = 1; s.song.mode = 'sky'; s.wantDim = 1; s.height(0); s.cast.float = 0; s.whale.shade.visible = false; s.ride.nose = 0.06; s.ride.swim = 0.3; this.stir = 0.6; this.lid = undefined; this.sound = { sea: 0.12, wind: 0.2 }; this.leavePodium(); this.surf.clear(); this.spray.clear() },

  // A match goes up to the moon in its middle (saga.js, the rise). Lives the club far out already, there is no sea to come out of: it leaves
  // its place, as on a journey
  offReel() { const { off, stars } = SHOTS, tall = this.s.view.camera.aspect < 0.9, a = off.way(this, tall), b = stars.way(this, tall); return [[7.1, t => a(t - 3.5)], [10.1, t => b((t - 7.1) * 0.65)]] },
  offAgain(t, real, dt) { const one = SHOTS[t < 3.5 || t > 10.02 ? '' : t < 7.1 ? 'off' : 'stars']; if (!one) return; if (this.leaves !== one) { this.leaves = one; one.begin(this) } one.run(this, t < 7.1 ? t - 3.5 : (t - 7.1) * 0.65, real, dt, (name, at, make) => this.once(`off ${name}`, at + 3.5, make)) },
  offEnd() { if (this.leaves) SHOTS.stars.end(this); this.leaves = null },

  // ==== THE TWELVE SECONDS. The panels count in the middle of the picture; the club counts with its heart, and with its ten lamps on the wall (airs.lamps)
  count(o, left) {
    const { s } = this, { song, heart, court, home, cast, bell } = s, n = ceil(left), k = clamp(1 - left / COUNT), free = this.free(); if (free) { this.inhale = smooth(3.2, 0.2, left); this.stir = max(this.stir, smooth(8, 2, left) * 0.9); if (left < 3.4) { s.wantDim = mix(1, 0.4, smooth(3.4, 0.4, left)); s.cam.shake = max(s.cam.shake, 0.022 * smooth(3.2, 0, left)) } }
    if (n >= o.last) return; const first = o.last === 99, at = heart.at.value; o.last = n; heart.beat(0.5 + k * 0.9); heart.glad = max(heart.glad, 0.3 + k); court.answer(at.x, at.z, s.on ? 0.3 : 0.45 + k * 1.3, GOLD); song.heart()
    if (first) { bell.strike(1.25); home.later(0.42, () => bell.strike(0.9)); court.answer(0, -9.2, 1.7, GOLD); if (s.on) s.say('The bell! The whale sets off. Leave the court to come along', 4200) } if (!free) return
    if (first || n === 11) { cast.watch = bell.at; home.all('gaze'); if (first) { cast.gasp(); song.wonder(0.7) } } if (n === 10) { cast.watch = null; cast.cheer(0.9, 2.2, true); home.all('cheer'); song.joy(0.7, true) }
    if (n === 7) { this.slap(1); song.whale(1); this.lid = 0.95 } if (n === 6) { this.wave(2.6); this.pulse = 1 } if (n === 5 && s.place.where !== 'home') s.place.go('home'); if (n === 4) { home.all('ride'); cast.cheer(0.6, 3.4); song.rumble(4.4, 0.7) } if (n <= 3) { s.hands.rumble(0.2 + 0.15 * (3 - n), 160); this.wave(1.4) } if (n === 1) song.wonder(0.9)
  },

  // ==== THE FILM: one shot after the other
  to_journey() {
    const { s } = this, { view: v, place } = s, from = { at: v.seenAt.clone(), to: v.seenTo.clone(), fov: v.seenFov }, list = WAYS[place.still ? 'calm' : s.aloft ? 'on' : 'out']; if (place.where !== 'home') { s.leaves?.(place.where); place.where = 'home'; place.who = null; place.tell('where', 'home') } place.flight = null; place.touch.quiet(); this.title(0); this.remember()
    Object.assign(this, { takes: false, plays: true, eyes: true, told: {}, back: 0, step: -1, scene: null, from: from.at.y < 0.3 ? null : from, holds: 0, held: -9, inhale: 0 }); let t = 0; this.shots = list.map(name => ({ ...SHOTS[name], name, from: t, until: t += SHOTS[name].long })); this.lasts = t; s.hint(''); s.cast.watch = null
  },
  journey(real, dt, input) {
    const { s } = this, o = this.trip, { shots } = this, last = shots.length - 1
    // it follows the clock of the club, so everybody sees the same. Whoever looked away for a while finds it where it is now
    if (o && !o.hand) { const off = (s.club.now - o.at) / 1000 - this.t; this.t += off > 1.5 ? off : clamp(off, -0.02, 0.04) * min(1, real * 5) }
    while (this.step < last && this.t >= shots[this.step + 1].from) this.next()
    const c = this.scene, t = this.t - c.from; c.run?.(this, t, real, dt, (name, at, make) => { if (t >= at && !this.told[c.name + name]) { this.told[c.name + name] = 1; make() } })
    if (this.t >= this.lasts) { c.end?.(this); this.go('home'); return }
    // whoever holds a key, a button or a finger for a second goes on
    const down = input.act || input.pointers.some(p => p.down && !p.walks), key = input.by === 'pad' ? 'A' : input.by === 'touch' ? 'a finger' : input.by === 'mouse' ? 'the button' : 'Space'; this.holds = down ? this.holds + real : 0; if (down) this.held = this.t; s.hint(this.step < last && this.t - this.held < 1.4 ? `Hold <b>${key}</b> to skip` : ''); if (this.holds > 1 && this.step < last && !s.place.still) { this.trip = { ...o, hand: true }; this.mask = 1; s.veil(1, 'night'); this.t = shots[last].from }
  },
  // the next shot. What the one before had to do is done, also when nobody saw it
  next() { const { s } = this, i = ++this.step, was = this.scene, c = this.scene = this.shots[i]; was?.end?.(this); c.begin?.(this); c.fly = c.way(this, s.view.camera.aspect < 0.9); if (!c.glides || !was && !this.from) s.view.cut() },
  // by hand
  depart(n, from) { if (from !== undefined) { this.base = from; this.homeward() } this.trip = { id: `by hand ${n}`, number: n, at: this.s.club.now, last: 99, gone: true, hand: true }; this.base = n; this.go('journey') },
  seek(t) { const { s } = this, input = { ...s.input, act: false, pointers: [], codes: new Set(), hits: new Set(), move: [0, 0], look: [0, 0] }, { on } = s.song; s.song.on = false; if (t < this.t) this.go('journey'); while (this.phase === 'journey' && this.t < t - 1e-3) s.turn(min(1 / 30, t - this.t), input); s.song.on = on; s.view.cut() }
}
