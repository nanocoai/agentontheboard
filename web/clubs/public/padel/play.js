// SPDX-License-Identifier: Apache-2.0
// A game that somebody plays on this page: on the open court of the club, alone with robots, or a bet. It opens the line to the
// server (play/live.js), says who stands in which body and in which colours, and what the panels may know about it.
import { ask } from '../engine/load.js'
import { aloud } from '../panels/sounds.js'
import { Live } from '../play/live.js'
import { rules } from '../play/padel.js'
import { flags, teamsOf } from './colours.js'
import { Seen } from './seen.js'
const LEVELS = { easy: 'easy', normal: 'normal', hard: 'hard', 0: 'easy', 1: 'normal', 2: 'hard' }
export class Play {
  constructor(s) { Object.assign(this, { s, room: null, told: '', worn: [], near: 0, coins: 0 }) }

  // ---- colours: near is the team (0 or 1) that stands on our side of the net
  sides(near = this.near) {
    const { s } = this; this.near = near; this.teams = teamsOf(s.club); flags(s, this.teams[near], this.teams[1 - near])
  }
  // which of the two teams stands on side 0 of the rules. On the club's courts that is the home team; alone I play in my own colours
  get home0() { return this.room === 'alone' ? this.mine : 0 }
  get mine() { const i = this.s.club.teams.findIndex(t => t.id === this.s.club.person(this.s.club.me)?.team); return i > 0 ? 1 : 0 }
  // the seat is another one, so the whole court is turned round: our side has another colour
  turned() { const near = this.s.match.turn > 0 ? this.home0 : 1 - this.home0; if (near !== this.near) this.sides(near); this.worn = []; this.dress(true) }

  // ---- a match that nobody plays: whoever asks the match gets an answer, and nothing moves. Then others may have the court (others.js)
  idle() { const { s } = this; s.others.clear(); this.end(); this.room = null; s.on = false; s.live = new Live(rules, { club: s.club, room: 'alone', seats: [] }); s.match = new Seen(s.live); s.calm(); s.lit.fill(0); s.cast.show(false); for (const o of s.orbs) { o.mesh.visible = false; o.comet.cut() } const { balls, lands, feet } = s.court; for (const l of [balls, lands, feet]) for (const v of l.array) v.w = 0; s.others.look(true) }
  end() { const { live } = this.s; if (live) { live.onpeople = live.onresult = live.onstate = null; live.close() } }

  // room: 'open', 'alone' or that of a bet. team: whose side I want. level: how good the robots are, alone
  async begin({ room = 'open', team = null, level = 'normal' } = {}) {
    const { s } = this, { club } = s; this.end(); this.room = room; this.coins = 0; const i = team === null ? this.mine : Math.max(0, this.teams.findIndex(t => t.id === team)), me = club.stats(club.me)
    s.two = s.hands.two = false; s.held = {}; s.idle = 0; s.again = false; const live = s.live = new Live(rules, { club, room, level: LEVELS[level] ?? 'normal', side: room === 'open' ? i : null, able: [me, null, null, null], ...(ask.has('seed') && { seed: +ask.get('seed') }) })
    s.match = new Seen(live); s.calm(); s.lit.fill(0); s.on = true; s.cast.show(true); this.sides(this.home0); this.worn = []; this.dress(true); live.onpeople = () => { s.match.newPeople = true; this.dress(false) }; live.onresult = r => { this.coins = r.coins ?? 0 }; live.oncall = () => aloud(s.song, () => s.place.sound('call')); this.told = ''
    if (room !== 'alone') { const ok = await live.open(); if (s.live !== live) return false; return ok } return true
  }
  // ---- who stands in the four bodies: somebody new takes over from a robot, or the other way round. The second person at one screen
  // wears the team's shirt without the things of the first one, or nobody could tell the two apart
  dress(now) {
    const { s } = this, { live, match: m, club, cast } = s; m.players.forEach((q, slot) => { const p = live.people.find(p => p.seat === m.seat[slot]), beside = p && live.people.find(o => o.id === p.id) !== p, key = p ? `${p.id ?? 'me'}|${beside ? 2 : 1}` : `robot-${slot}`; if (this.worn[slot] === key) return; const old = this.worn[slot]; this.worn[slot] = key; cast.suit(slot, p && !beside ? club.person(p.id) : null, s.sides[slot < 2 ? 1 : -1], !now && old !== undefined) })
  }
  // ---- what the panels may know
  get game() {
    if (!this.room) return null; const { s } = this, { live, match: m, story } = s, us = m.turn > 0 ? 0 : 1, r = live.result
    return { room: this.room, state: r ? 'over' : live.alone && this.room !== 'alone' ? { joining: 'joining', full: 'full', old: 'old', lost: 'lost' }[live.state] ?? 'lost' : 'on', why: live.why, message: live.message, until: live.until, seats: rules.sides.map((side, i) => { const p = live.people.find(p => p.seat === i); return { id: p?.id ?? null, name: p?.name ?? '', me: !!p?.me, robot: !p, side } }), score: [m.score[1], m.score[-1]], phase: story.phase === 'match' ? m.phase : story.phase, result: r && { won: r.side === us, score: us ? [r.score[1], r.score[0]] : [...r.score], coins: this.coins, best: r.best ?? -1 }, two: !!s.two }
  }
  // is something new for them? Asked once in every frame, so it only looks at a few numbers
  update() {
    if (!this.room) return; const { live, match: m, two } = this.s; if (!live.result) this.coins = 0; const key = `${live.state}|${live.people.length}|${live.seat}|${m.score[1]}|${m.score[-1]}|${m.phase}|${!!live.result}|${!!two}`; if (key !== this.told || this.people !== live.people) { this.told = key; this.people = live.people; this.s.place.tell('game', this.game) }
  }
}
