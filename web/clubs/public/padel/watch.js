// SPDX-License-Identifier: Apache-2.0
// The club's match on our own court (place.watch). The server has decided it: every point has its second, its winner and the last shot. Here
// four robots play it (told.js) as clips (clips.js), in the suits of the people it is about, and television cameras look on (tv.js).
// Live its time is the club's own clock, so everybody sees the same ball at the same second, and whoever comes late is in the middle of
// it. Afterwards one can see it again: to and fro, still, and twice as fast. Nothing is told before it was seen: 'match' { i }.
import { Clips } from './clips.js'
import { flags, tint } from './colours.js'
import { Scenes } from './scenes.js'
import { Seen } from './seen.js'
import { Strip } from './strip.js'
import { Tv } from './tv.js'
const { abs, max, min } = Math, TAIL = 60, JUMP = 45 // seconds that one can still look on after the last moment, when one sees it again; ticks that a rally may go on in one picture: more is another place of it

export class Watch {
  constructor(s) { this.s = s; this.strip = new Strip(); this.scenes = new Scenes(s, this); this.tv = new Tv(s, this); this.films = new Map(); this.focus = s.home.focus.clone(); this.end(true) }
  // the clips of a match are kept: whoever sees it again waits for nothing
  film(m) { let c = this.films.get(m.id); if (!c || c.list !== m.timeline) { this.films.set(m.id, c = new Clips(m)); if (this.films.size > 3) this.films.delete(this.films.keys().next().value) } return c }

  // ---- what the panels ask
  begin(id, { live = false } = {}) {
    const { s } = this, { club, place } = s, m = club.match(id); if (!m?.timeline?.length || place.mode === 'film') return false; if (s.on) place.leave(true)
    const from = place.eyeNow(); this.clips = this.film(m); Object.assign(this, { m, live: live && club.clock(m) < this.clips.long + 4, paused: false, fast: 1, told: -1, scene: '', clip: null, flip: null, point: true }); this.t = this.live ? max(0, club.clock(m)) : 0; this.teams = ['home', 'away'].map(k => tint({ id: m[k].team, name: m[k].name, colour: m[k].colour }))
    s.others.clear(); s.play.end(); s.live = this.strip; s.watching = this; this.show(this.t, true); this.tv.from(from); s.home.sync(true); return true
  }
  // the match is over for me: the court is empty again (place.leave flies home)
  end(first) { Object.assign(this, { m: null, clips: null, live: false, paused: false, fast: 1, t: 0, scene: '', point: false }); this.s.watching = null; if (!first) { this.scenes.stop(); this.tv.stop(); this.s.play.sides(); this.s.play.idle(); this.s.home.sync() } }
  get state() { const { m, t, live, paused } = this; return m && { id: m.id, t: min(t, this.clips.long), long: this.clips.long, live, paused } }
  seek(t) { if (!this.m || this.live) return; this.t = max(0, min(this.clips.long, t)); this.told = -1; this.scene = ''; this.show(this.t, true) }
  pause(on) { if (this.m && !this.live) this.paused = !!on }
  speed(k) { if (this.m && !this.live) this.fast = k === 2 ? 2 : 1 }

  // ---- what is to be seen at the second t. i: the point whose rally it is; scene: what they do instead of playing, '' for the rally itself
  // (scenes.js); u: for how many seconds already
  find(t, now) {
    const { clips } = this, l = clips.list, n = clips.at(t), next = l[n + 1]; if (next?.kind === 'point') { const c = clips.clip(n + 1, now && next.t - t < 1); if (c && t >= c.start) return { i: n + 1, scene: '', u: 0 } } // (after a pause the next clip may begin a little before its time)
    let i = n; if (l[n]?.kind === 'point' && t < clips.clip(n, true).start) i--; while (i >= 0 && l[i].kind !== 'point') i--; if (i < 0) return { i: clips.first, scene: 'row', u: t }
    for (const [scene, from] of clips.after(i)) if (t >= from) return { i, scene, u: t - from }; return { i, scene: '', u: 0 }
  }
  show(t, now = false) {
    const { s, clips, strip, scenes } = this, { i, scene, u } = this.find(t, now), c = clips.clip(i, true), tick = scene === 'row' ? 1 : clips.tick(c, t), key = scene + i, was = strip.game?.tick, jump = this.clip !== c || tick < was - 1 || tick > was + JUMP
    if (jump || key !== this.scene) { const cut = this.scene !== ''; this.scene = key; if (jump) { scenes.stop(); this.clip = c; this.dress(i); strip.set(c.told.play(), tick); s.match = new Seen(strip); s.calm(); s.cast.show(true) } scenes.set(scene, u, c.told.won ? -1 : 1); this.tv.cut(scene, c, t - u, cut) } else { strip.to(tick); scenes.u = u }
    // only now it was to be seen, and may be told
    const l = clips.list; let seen = clips.at(t); if (l[seen]?.kind === 'point' && (i < seen || scene === 'row')) seen--; if (seen !== this.told) { this.told = seen; if (seen >= 0) s.place.tell('match', { i: seen }) } this.point = l[seen]?.kind !== 'end'
  }
  // Who plays in which of the four bodies, and in what. bodies: false when they are dressed one by one
  dress(i, bodies = true) {
    const { s, clips } = this, { club } = s, { flip } = clips.of[i]; this.four = clips.seats(i); this.strip.people = this.four.map((p, seat) => ({ seat, id: p.id, name: club.person(p.id)?.first ?? p.name ?? '', me: p.id === club.me })); if (flip === this.flip) return; this.flip = flip
    const [a, b] = flip ? [1, 0] : [0, 1]; flags(s, this.teams[a], this.teams[b]); if (bodies) for (let seat = 0; seat < 4; seat++) { const { person, team } = this.who(seat); s.cast.suit(seat, person, team) }
  }
  who(seat) { const { s } = this; return { person: s.club.person(this.four[seat].id) ?? null, team: s.sides[seat < 2 ? 1 : -1] } }
  // how many points of this game each side has: the glass floats on the far wall count them
  get points() { const { score } = this.s.club.shown(this.m, this.t), p = score.points ?? [0, 0]; return this.flip ? { 1: p[1], [-1]: p[0] } : { 1: p[0], [-1]: p[1] } }

  // ---- once a frame, instead of a game
  turn(real, input) {
    const { s, clips, m } = this, { club } = s; if (this.live) { const c = club.clock(m), off = c - this.t; this.t = abs(off) > 0.5 ? max(0, c) : this.t + real + (off - real) * min(1, real * 0.8) } else if (!this.paused) this.t = min(clips.long + TAIL, this.t + real * this.fast)
    // the next clips are looked for in good time, a little in every frame
    const i = clips.at(this.t); for (let k = i + 1, n = 0; k < clips.list.length && n < 2; k++) if (clips.list[k].kind === 'point') { clips.clip(k); n++ } clips.work(1.5)
    this.show(this.t); const told = s.match.update(real), dt = this.paused ? 0 : this.scenes.name ? real * (this.live ? 1 : this.fast) : s.match.advance; this.scenes.update(real, dt); s.flight(real, dt, input, told); this.focus.copy(s.orbs[s.match.ball.id].mesh.position); return dt
  }
}
