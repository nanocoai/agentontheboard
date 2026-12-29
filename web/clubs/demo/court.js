// SPDX-License-Identifier: Apache-2.0
// The court of the made-up club. The page plays the server's part too, for one visitor: by the same rules, in the same words
// (play/line.js), as the server's own room does (server/src/court/room.ts). A friend on the court has a seat and a name, and the
// rules play for them, as they do for everybody who is away. Nobody plays while the visitor is not there.
const { abs, min } = Math, FAR = 240 /* hands for a step so far away are not of this game */, LATE = 500 /* ms: a longer pause of the page is lost */

// ---- one game
class Room {
  // line: the words of a live game (play/line.js). say(m): one of them to the visitor's page. able(person): what their body can.
  // over(result): a game ended -> the visitor's coins
  constructor(id, rules, line, { me, say, able, over = () => 0, level = 'easy', seed = 1 }) {
    Object.assign(this, { id, rules, line, me, say, able, over, level, talk: line.hands(rules), people: new Map(), hands: Array(rules.seats).fill(null), due: [], mine: [], bits: '', quiet: 0, changes: [], tick: 0, left: 0, early: null, result: null, end: null, felt: 0, mood: null })
    this.game = rules.fresh(seed, { able: this.bodies, level })
  }
  get seats() { const l = Array(this.rules.seats).fill(null); for (const [p, at] of this.people) for (const i of at) l[i] = p; return l }
  get bodies() { return this.seats.map(p => p && this.able(p)) }
  get score() { const s = this.game.score; return Array.isArray(s) && s.length === 2 ? [...s] : [0, 0] }
  // free seats for the people of one screen: on the side they ask for, else where more are free
  free(count = 1, side = null) { const { sides, order = [...sides.keys()] } = this.rules, l = this.seats, on = [0, 1].map(s => order.filter(i => sides[i] === s && !l[i])), [best] = [0, 1].filter(s => on[s].length >= count).sort((a, b) => (b === side) - (a === side) || on[b].length - on[a].length); return best === undefined ? [] : on[best].slice(0, count) }
  sit(person, seats) { if (!seats.length) return false; this.people.set(person, seats); return this.moved = true }
  // the visitor is on the court: the whole game, and who else is in it
  come(asked) { Object.assign(this, { due: [], mine: [], bits: '', quiet: 0, early: null, moved: true }); this.hands.fill(null); this.changes = []; this.say({ op: 'hello', room: asked, id: this.id, seats: this.people.get(this.me), level: this.level, tick: this.tick, ...this.whole(), able: this.bodies }); this.names() }
  names() { this.moved = false; this.say({ op: 'people', list: [...this.people].map(([person, seats]) => ({ person, seats })) }) }
  // The whole game as it goes over the line: this one goes on from exactly these digits, as the page does
  whole() { const { rules } = this, game = JSON.parse(JSON.stringify(rules.save(this.game), this.line.thin)); if (this.moved) this.game = rules.fresh(1, { able: this.bodies, level: this.level }); rules.load(this.game, game); return { game, hands: this.hands.map(h => this.talk.pack(h)) } }

  // what the visitor's page sends all the time
  hear({ k, l }) {
    this.quiet = 0; if (!Number.isInteger(k) || abs(k - this.tick) > FAR) return; this.early = min(this.early ?? FAR, k - this.tick)
    for (const [at, ...h] of l ?? []) { if (abs(at - this.tick) > FAR) continue; const hands = this.people.get(this.me).map((_, i) => this.talk.unpack(h[i])); this.due.push({ at, hands, bits: this.talk.buttons(hands) }) }
  }
  run(ms) { const STEP = 1000 / this.line.HZ; this.left = min(this.left + ms, LATE); while (this.left >= STEP) { this.left -= STEP; this.step() } }
  step() {
    const { rules, talk, due, line: { SILENT, WORD } } = this, at = ++this.tick, was = this.score, want = Array(rules.seats).fill(null)
    while (due.length && due[0].at <= at) { const d = due.shift(), turned = d.bits !== this.bits; this.mine = d.hands; this.bits = d.bits; if (turned) break } // (a button that was pressed and let go in one word was pressed all the same)
    if (++this.quiet <= SILENT) this.people.get(this.me).forEach((s, i) => { want[s] = this.mine[i] ?? null })
    want.forEach((h, i) => { const old = this.hands[i]; if (h === old) return; this.hands[i] = h; const p = talk.pack(h); if (String(p) !== String(talk.pack(old))) this.changes.push([(at - 1) % WORD, i, p]) })
    rules.step(this.game, this.hands); this.game.events.length = 0; this.feels(was); const r = rules.result(this.game); if (r && !this.result) this.end = { op: 'over', result: r, coins: this.over(r) }; this.result = r; if (at % WORD === 0) this.word()
  }
  // what happened in the last steps
  word() {
    const { tick, moved, changes } = this, m = { op: 'now', tick, ...(changes.length && { h: changes }) }; this.changes = []; if (moved || tick % this.line.WHOLE === 0) Object.assign(m, this.whole(), moved && { able: this.bodies }); if (this.early !== null) m.e = this.early; this.early = null; this.say(m)
    if (moved) this.names(); if (this.mood && tick >= this.mood.at) { const { seat, k } = this.mood; this.mood = null; if (this.seats[seat]) this.say({ op: 'mood', seat, k }) } if (this.end) { this.say(this.end); this.end = null }
  }
  // Now and then a friend shows what they think of a point: a moment after it, and never two at once
  feels(was) { const [a, b] = this.score, side = a > was[0] ? 0 : b > was[1] ? 1 : -1; if (side < 0 || this.tick < this.felt) return; const l = [...this.people].filter(([p]) => p !== this.me); if (!l.length) return; const [, [seat]] = l[this.tick % l.length]; this.felt = this.tick + 480; this.mood = { at: this.tick + 40, seat, k: this.rules.sides[seat] !== side ? 2 : this.tick % 2 } }
}

// ---- the club's courts
// Who comes when the visitor plays with the club: [who, after so many seconds, on the visitor's side?]
// and who asks for a match of two when they know each other
export const RIVAL = 'eve'
const COMES = { padel: [['cleo', 4, false], ['ben', 9, true]], soccer: [['cleo', 3, false], ['ben', 6, true], ['dora', 11, false], ['eve', 17, true]] }
export class Courts {
  // club: the made-up club (club.js), with its clock and its people. play: { rules, line } of the game; without it nobody plays here
  constructor(club, play) { Object.assign(this, { club, ...play, room: null, n: 0, last: 0, beats: false }) }
  // who plays, as the feed tells it (live.courts)
  get doc() { const { room } = this; return room ? [{ id: room.id, seats: room.seats, score: room.score, ...(room.waits && { waiting: true }) }] : [] }
  hear(m, line) {
    const { room, club } = this; if (m.op === 'join') return this.join(m, line); if (!room) return
    if (m.op === 'leave') { this.room = null; club.tell(['live']) } else if (m.op === 'h') { if (!room.waits) room.hear(m) } else if (m.op === 'mood') line.tell({ t: 'play', op: 'mood', seat: room.people.get(club.me)[0], k: m.k })
    else if (!room.id.startsWith('bet:')) { const own = room.people.get(club.me), l = room.seats, { sides } = room.rules
      if (m.op === 'seat' && own.length === 1 && Number.isInteger(m.seat) && l[m.seat] === null) room.sit(club.me, [m.seat]); else if (m.op === 'more' && own.length === 1) { const i = (room.rules.order ?? [...sides.keys()]).find(i => sides[i] === sides[own[0]] && !l[i]); if (i !== undefined) room.sit(club.me, [...own, i]) } else if (m.op === 'less') room.sit(club.me, own.slice(0, 1)); club.tell(['live']) }
  }
  join({ v, room: asked, count = 1, side = null }, to) {
    const { club, rules } = this, say = m => to.tell({ t: 'play', ...m }), no = (code, message) => say({ op: 'no', code, message }); if (!rules) return no('unavailable', 'In this club you play with robots.'); if (v !== this.line.version(rules)) return no('old', 'This page is older than the game.')
    const make = (id, more) => { const n = ++this.n; return this.room = new Room(id, rules, this.line, { me: club.me, say: m => { if (this.n === n && this.room) say(m) }, able: p => club.can(p), seed: n * 7 + 5, ...more }) }
    if (asked.startsWith('bet:')) {
      const b = club.bets.find(b => `bet:${b.id}` === asked); if (b?.state !== 'accepted') return no('forbidden', 'This match is over.'); if (this.room?.id === asked) return this.room.waits ? say({ op: 'wait', until: this.room.waits }) : this.room.come(asked)
      const other = b.from === club.me ? b.to : b.from, room = make(asked, { over: r => b.state === 'accepted' && r.side >= 0 ? club.settles(b, r.side === 0 ? club.me : other, r.score) : 0 }); room.sit(club.me, room.free(1, 0)); room.sit(other, room.free(1, 1)); room.waits = new Date(club.now() + 60_000).toISOString(); say({ op: 'wait', until: room.waits }); club.tell(['live'])
      return club.later(2.6, () => { if (this.room !== room) return; room.waits = null; room.come(asked); club.tell(['live']); this.beat(true) })
    }
    const room = make(asked === 'open' || !asked.startsWith('open') ? 'open' : asked); room.sit(club.me, room.free(min(2, count), side)); room.come(asked); club.tell(['live']); this.beat(true); const own = rules.sides[room.people.get(club.me)[0]]
    for (const [who, s, beside] of COMES[club.sport] ?? []) club.later(s, () => { if (this.room !== room || room.people.has(who) || !club.by.get(who)?.here) return; if (room.sit(who, room.free(1, beside ? own : 1 - own))) club.tell(['live']) })
  }
  // the time goes on while somebody plays
  beat(first = false) { const { club, room } = this, t = club.now(); if (first && this.beats) return; if (!room || room.waits) { this.beats = false; return } if (!first) room.run(t - this.last); this.last = t; this.beats = true; club.later(0.016, () => this.beat()) }
}
