// SPDX-License-Identifier: Apache-2.0
// Stands in for a world (web/clubs/DESIGN.md, "The place for the panels") over a still picture: spots are fixed points, a game counts
// its score up by itself, a match runs through its story in its own time. For panels.html and the tests of the panels.
const NAMES = ['where', 'mode', 'game', 'match', 'use', 'toast', 'menu', 'got']
export class StandIn {
  constructor(club, { scene = null, fast = 1, song = null, chime = null } = {}) { Object.assign(this, { club, scene, fast, song, chime, sport: club.sport, me: club.me, where: 'home', mode: 'home', game: null, match: null, ears: Object.fromEntries(NAMES.map(n => [n, new Set()])), told: [] }); this.show() }
  on(name, fn) { this.ears[name].add(fn); return () => this.ears[name].delete(fn) }
  tell(name, what) { for (const f of this.ears[name]) f(what) }
  show() { const { scene } = this; if (scene) { scene.dataset.where = this.where; scene.dataset.mode = this.mode } const s = globalThis.document?.getElementById('stand-score'); if (s) s.textContent = this.mode === 'play' && this.game ? this.game.score.join(' : ') : '' }
  be(mode) { if (this.mode === mode) return; this.mode = mode; this.show(); this.tell('mode', mode) }
  get busy() { return this.mode === 'film' || this.mode === 'play' && this.game?.state === 'on' }
  go(where) { this.told.push(['go', where]); if (this.busy) return false; this.where = typeof where === 'object' ? 'person' : where; if (this.mode !== 'watch') { this.be('fly'); clearTimeout(this.way); this.way = setTimeout(() => { if (this.mode === 'fly') this.be('home') }, 700 / this.fast) } this.show(); this.tell('where', this.where); return true }
  play({ room = 'open', team = null } = {}) {
    this.told.push(['play', room, team]); clearInterval(this.clock); const { club } = this, bots = club.players.filter(p => !p.me).slice(0, 3), n = this.sport === 'soccer' ? 8 : 4, seats = Array.from({ length: n }, (_, i) => i === (team === 'away' ? n / 2 : 0) ? { id: club.me, name: club.person(club.me)?.first ?? '', me: true, robot: false, side: +(i >= n / 2) } : bots[i - 1] && room !== 'alone' ? { id: bots[i - 1].id, name: bots[i - 1].first, me: false, robot: false, side: +(i >= n / 2) } : { id: null, name: 'Robot', me: false, robot: true, side: +(i >= n / 2) })
    this.game = { room, state: 'joining', seats, score: [0, 0], phase: 'serve', result: null, two: false }; this.where = 'court'; this.be('play'); this.tell('game'); setTimeout(() => { if (!this.game) return; this.game.state = 'on'; this.tell('game'); this.show() }, 400 / this.fast)
    this.clock = setInterval(() => { const g = this.game; if (g?.state !== 'on') return; g.score[Math.random() < 0.6 ? 0 : 1]++; this.show(); if (Math.max(...g.score) >= 5) { const won = g.score[0] > g.score[1]; g.state = 'over'; g.phase = 'over'; g.result = { won, score: [...g.score], coins: room.startsWith('bet:') ? (won ? 10 : 0) : 0, best: won ? club.me : seats[n / 2].id }; clearInterval(this.clock) } this.tell('game') }, 1200 / this.fast)
  }
  leave() { this.told.push(['leave']); clearInterval(this.clock); this.game = null; this.where = 'home'; this.be('home'); this.tell('game'); this.show() }
  seat(i) { this.told.push(['seat', i]); const s = this.game?.seats; if (!s?.[i]?.robot) return false; const from = s.findIndex(q => q.me); [s[i], s[from]] = [{ ...s[from], side: s[i].side }, { ...s[i], side: s[from].side }]; this.tell('game'); return true }
  two(on) { this.told.push(['two', on]); if (this.game) { this.game.two = on; this.tell('game') } } mood(k) { this.told.push(['mood', k]) }
  // ---- the club's match
  watch(id, { live = false } = {}) { this.told.push(['watch', id, live]); const m = this.club.match(id); if (!m?.timeline) return false; clearInterval(this.film); this.at = live ? this.club.clock(m) : 0; this.pace = 1; this.i = -2; this.match = { id, t: this.at, long: m.duration, live, paused: false }; this.where = 'stands'; this.be('watch'); this.film = setInterval(() => this.step(0.25 * this.fast), 250); this.step(0); return true }
  step(dt) { const o = this.match, m = o && this.club.match(o.id); if (!m) return this.stop(); if (o.live) o.t = this.club.clock(m); else if (!o.paused) o.t = Math.min(o.long, o.t + dt * this.pace); const { i } = this.club.shown(m, o.t); if (i !== this.i) { this.i = i; this.tell('match', { i }) } }
  stop() { clearInterval(this.film); this.match = null; this.be('home') } seek(t) { this.told.push(['seek', t]); if (!this.match || this.match.live) return; this.match.t = t; this.i = -2; this.step(0) } pause(on) { if (this.match && !this.match.live) this.match.paused = on } speed(k) { this.pace = k }
  // ----
  async ring() { this.told.push(['ring']); return this.club.launch() } try(thing) { this.told.push(['try', thing?.id ?? null]) } celebrate(move) { this.told.push(['celebrate', move]) } sound(name) { this.told.push(['sound', name]); this.chime?.(this.song, name) } loud(v) { this.told.push(['loud', v]) } quality(q) { this.told.push(['quality', q]) } room(r) { this.free = r }
  spot(what) { const w = globalThis.innerWidth ?? 1440, h = globalThis.innerHeight ?? 810, p = typeof what === 'object' ? [0.2 + (what.person ? this.club.players.findIndex(q => q.id === what.person) * 0.13 % 0.6 : 0), 0.5] : { heart: [0.5, 0.78], shop: [0.82, 0.5], court: [0.5, 0.45], board: [0.16, 0.4], match: [0.5, 0.12] }[what]; return p ? { x: p[0] * w, y: p[1] * h, near: true } : null }
  // the film of the flight: the test page starts it when the countdown is over
  fly(ms = 3600) { this.be('film'); setTimeout(() => { this.where = 'home'; this.be('home') }, ms) }
}
