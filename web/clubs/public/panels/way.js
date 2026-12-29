// SPDX-License-Identifier: Apache-2.0
// What stands in the window while one plays: a small way out, and one line when something has to be said (we wait for Ben, the line
// broke, somebody is ready for a match). Nothing else: the ball is the hero. After the last point it brings the result.
import { bdi, fill, h } from '../screens/dom.js'
import { bump } from '../screens/money.js'
import { head } from './card.js'
import { calls, callsYou } from './next.js'
import { mmss } from './words.js'
const SAY = {
  unavailable: 'The club cannot open a court now. You play with robots.', offline: 'No line to the club. You play with robots until it is back.', lost: 'The line broke. It comes back by itself, play on!', busy: 'You play on another device now.', forbidden: 'This court belongs to the two of them.', gone: 'The other one is not in the club any more, so your match is off. You keep your coins.', idle: 'You were away for a while, so a robot has your place. Go out and in again to join the others.', full: 'All courts are full. You play with robots until there is a place.'
}
// Onto the stands, where one sees the club's match. false: the world has nothing to show of it (then its page says more)
export function see(s, id, live = true) { if (!s.place.watch?.(id, { live })) return false; s.shut(true); s.sound('whistle'); return true }
// Onto a court. how: { room: 'open' | 'alone' | 'bet:…', team, level }     seat: the place I want there     two: a second person here
// (a guest plays with robots: the courts of the club are for its people)
export async function start(s, how, { seat = -1, two = false } = {}) { if (s.club.guest) { how = { ...how, room: 'alone' }; s.hud.away.add('guest') } s.hud.way.want = { seat, two, room: how.room }; s.shut(true); s.sound('whistle'); try { return await s.place.play(how) } catch (e) { console.error(e); return false } }
export class Way {
  constructor(s) { this.s = s; this.el = h('div.wayout'); this.want = null; this.told = null }
  // one line, or null: { who, text, act }
  get line() {
    const { s } = this, { club, place } = s, g = place.game; if (!g) return null; const rival = g.room.startsWith('bet:') ? club.bets.find(b => b.room === g.room)?.other ?? null : null, p = rival && club.person(rival)
    const name = p && bdi(p.first); if (g.why === 'away') return { who: rival, text: [name ?? 'The other one', ' is in another window. We called.'] }
    if (g.state === 'joining') return g.why === 'waiting' ? { who: rival, text: [name ?? 'The other one', ' is on the way', g.until ? `: ${mmss(Math.max(0, g.until - club.now) / 1000)}` : '', '. Warm up!'] } : { text: 'Looking for your place' }
    if (g.why === 'missed') return { who: rival, text: ['You and ', name ?? 'the other one', ' missed each other. Your match stays open: try it later.'] }
    if (g.why === 'nobody') return { who: rival, text: [name ?? 'The other one', ' did not come. Your match stays open: try it later.'] }
    if (g.state === 'old' || g.why === 'old') return { text: 'There is a newer page of the club.', act: ['Open it', () => location.reload()] }
    if (g.why === 'forbidden' && !g.room.startsWith('bet:')) return { text: 'Only the people of this club play together. You play with robots.' }
    if (g.room !== 'alone' && SAY[g.why || g.state]) return { text: SAY[g.why || g.state] }
    const call = calls(club, place); if (call) return { who: call.other, text: [bdi(club.person(call.other).first), ` ${callsYou(call)}`], act: ['Go', () => start(s, { room: call.room })] }
    const on = club.bets.find(b => b.way === 'on' && b.room !== g.room); return on ? { who: on.other, text: [bdi(club.person(on.other).first), ' is ready for your match.'], act: ['Go', () => { place.leave(); s.show('play', { bet: on.id }, { root: true }) }] } : null
  }
  draw() {
    const { s, el } = this, on = s.mode === 'play', l = on ? this.line : null; if (!on) { if (el.firstChild) el.replaceChildren(); return }
    fill(el, s.panel?.name === 'result' ? null : h('button.knob.plate.out', { key: 'out', 'aria-label': 'A short break', title: 'A short break', class: s.panel?.name === 'pause' ? 'open' : '', onclick: e => s.toggle('pause', { from: e.currentTarget }) }, h('i.two-bars')), l && h('p.way-say.plate', { key: 'say', role: 'status' }, l.who && head(s.club.person(l.who), { size: 's', mood: 'happy' }), h('span', l.text), l.act && h('button.go', { onclick: l.act[1] }, l.act[0])))
  }
  // somebody waits for me on another court: the line says it, and comes forward once
  call() { const { s, el } = this; s.sound('call'); this.draw(); const e = el.querySelector('.way-say'); if (e) bump(e, 0.5) }
  tick() { if (this.s.mode === 'play' && this.s.place.game?.until) this.draw() }
  // something is new in the game: I am on the court (my place, the second person), or it is over
  played() {
    const { s, want } = this, g = s.place.game; if (!g) { this.want = this.told = null; return }
    if (g.state === 'on' && want && want.room === g.room) { this.want = null; if (want.two && !g.two) s.place.two?.(true); if (want.seat >= 0 && g.seats[want.seat]?.robot && g.room !== 'alone') s.place.seat?.(want.seat) }
    if (!g.result) { this.told = null; return } if (this.told) return; this.told = g.result; const { room } = g, seats = g.seats.map(q => ({ ...q }))
    setTimeout(() => { if (this.told && s.place.game?.result && s.mode === 'play') s.show('result', { result: this.told, seats, room }, { root: true }) }, 1700)
  }
}
