// SPDX-License-Identifier: Apache-2.0
// The page's side of a live game. The server decides everything, and the page has the same game: it plays each step that the
// server tells of, with the same hands (`base`). The game on the screen is a few steps further, so one's own hands count at
// once: it is base, and after it the own last steps, with everybody else as they were last. Somebody did something new? Then
// those last steps are played again from base, and the small difference is hidden. Alone it is the same without a server.
//   const live = new Live(rules, { club, room: 'open' }); await live.open(); each frame: live.hands[0] = {...}; live.update(dt); live.at(i); live.events
// Read live.game anew in each frame: it is another one when somebody comes or goes. What goes over the line: line.js.
//
//   state   alone | joining | on | full | old (this page is from before an update) | lost (it asks again by itself)
//   why     alone: '', or why we do not play together: unavailable offline forbidden busy (I play on another device) nobody (the other one
//           of the bet did not come) missed (they came, and one of us never looked) gone (they are not in the club any more: no match, no coins)
//           idle (I did nothing for minutes, and a robot has my place)
//           joining: waiting (a bet, and the other one is not here yet. `until` says how long; meanwhile one warms up with robots) or away
//           (they are here, in a window that they do not look at). Is it this page that nobody looks at? Then its title says who is here until
//           somebody does, and live.oncall() is called once: the world rings
import { HZ, WORD, hands as handsOf, version } from './line.js'
export { HZ }
const { abs, exp, hypot, max, min, round, sign } = Math, DT = 1 / HZ
const AIM = 2.8 // so many steps before their time my hands should be at the server
const MOST = 150 // more steps ahead of the server than this: one of us was away
const QUIET = 2.5, AGAIN = 4000 // no word for so many seconds: the line is broken. How often we ask again (ms)
const EARLY = 60_000 // the server gives up a bet in the first seconds of its game, and somebody who does nothing after five minutes: it says `nobody` to both
const GLIDE = 9 // metres a second: so quickly somebody glides to where they really are. Things (a ball) are quicker
const PLACED = 1.2 // metres in one step: nobody runs like that, the rules put them there
const NONE = { x: 0, y: 0, z: 0 }, copy = p => ({ x: p.x, y: p.y, z: p.z }), put = (a, b) => { a.x = b.x; a.y = b.y; a.z = b.z }, far = (a, b) => hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export class Live {
  // club: whose line it is. room: 'open' (everybody of the club), a challenge ('bet:…'), or 'alone': only robots, in this page.
  // able: what the players can when the page decides alone; else the server says it. side: on which side I want to play.
  // seats: where I play when I am alone ([]: nowhere, robots play by themselves). time: a clock in milliseconds, and page: the document, for tests
  constructor(rules, { club = null, room = 'open', side = null, seed = (Math.random() * 1e9) | 0, count = 1, seats = [0], able = null, level = 'normal', time = () => performance.now(), page = globalThis.document } = {}) {
    Object.assign(this, { rules, club, room, side, count, able, level, time, page, looks: null, title: null, both: false, since: Infinity, rang: false, talk: handsOf(rules), game: rules.fresh(seed, { able, level }), tick: 0, left: 0, alone: true, state: 'alone', why: '', message: '', until: 0, result: null, seats: [...seats], hands: [rules.clean({})], people: [], moods: [], events: [], told: [], early: AIM, odd: 0, ahead: 0, wrong: 0, ears: [] })
    // the server's game after its step `done`, with the hands that it held there. Alone everybody else is a robot
    Object.assign(this, { base: null, next: null, done: 0, got: 0, held: Array(rules.seats).fill(null), log: [], stale: false, fresh: true })
    // my own hands in each step; what of them is not sent yet; when I spoke last, and heard last
    Object.assign(this, { mine: new Map(), turned: 0, line: [], spoke: 0, unheard: 0, asked: null, trip: 0 })
    this.all = Array(rules.seats).fill(null); const b = rules.bodies(this.game); this.new = b.map(copy); this.old = b.map(copy); this.real = b.map(copy); this.off = b.map(() => ({ x: 0, y: 0, z: 0 })); this.placed = b.map(() => -99); this.seen = { x: 0, y: 0, z: 0 }; this.me()
  }
  get seat() { return this.seats[0] ?? -1 }
  be(state, why = '') { if (this.state === state && this.why === why) return; this.state = state; this.why = why; this.onstate?.(state, why) }

  // ---- coming and going
  // Asks the club for a seat. Answers whether we play together (true), or alone: `state` and `why` say more. In a bet the
  // answer comes when the other one is here too
  async open(wait = 4000) {
    if (!this.club || this.room === 'alone') return false; this.out = this.rang = false
    if (!this.ears.length) this.ears = [this.club.on('play', m => this.hear(m)), this.club.on('line', up => up ? this.out || this.ask() : this.lost())]
    this.be('joining'); return new Promise(done => { this.ends = setTimeout(() => this.stop('alone', 'unavailable'), wait); this.joined = ok => { clearTimeout(this.ends); this.joined = null; done(ok) }; if (!this.ask()) this.stop('alone', 'offline', false) })
  }
  // and again every few seconds until there is an answer (a server that slept forgot who waits)
  ask() { clearInterval(this.asks); this.both = false; this.since = Infinity; this.asks = setInterval(() => this.join(), AGAIN); this.watch(true); return this.join() }
  join() { this.asked = this.time(); return !this.closed && this.send({ op: 'join', v: version(this.rules), room: this.room, count: this.count, ...(this.side !== null && { side: this.side }), ...(this.bet && this.page?.hidden && { away: true }) }) }
  answered() { if (this.asked !== null) this.trip = this.time() - this.asked; this.asked = null }
  // The page decides alone: robots go on from where the game is
  solo(state, why) { if (!this.alone) { this.alone = true; this.held.fill(null); this.log.length = this.line.length = 0; this.result = null; this.me() } this.be(state, why) }
  // There is no seat for us. out: and we do not ask again when the line is back
  stop(state, why, out = true) { clearInterval(this.asks); this.watch(false); this.out = out; this.until = 0; this.solo(state, why); this.joined?.(false) }
  // The line broke, or nobody speaks any more: we ask for our seat until we have it again
  lost() { if (this.alone) return; this.solo('lost'); this.ask() }
  close() { if (this.closed) return; if (this.ears.length) this.send({ op: 'leave' }); this.closed = true; clearInterval(this.asks); this.watch(false); for (const end of this.ears) end(); this.ears = []; this.alone = true; this.joined?.(false) }
  // ---- a bet begins when both look: whoever waits may write a message in another window meanwhile, and a page that is not drawn does not play.
  //      So the club hears at once when nobody looks at this page any more, and when somebody does again
  get bet() { return this.room.startsWith('bet:') }
  watch(on) {
    const { page } = this; if (this.looks) page.removeEventListener('visibilitychange', this.looks); this.looks = null; if (!on) return this.call(null)
    if (this.bet && page?.addEventListener) page.addEventListener('visibilitychange', this.looks = () => { if (!page.hidden) this.call(null); this.join() })
  }
  // id: the other one is here. Nobody looks at this page? Its title says it until somebody does, and the world rings, once. Then the title is as it was
  call(id) {
    const { page, title } = this; if (!id || !page?.hidden) { if (title && page.title === title.says) page.title = title.was; this.title = null; return }
    if (title) return; const was = page.title; page.title = `${this.name(id) || 'The other one'} is here!`; this.title = { was, says: page.title }; if (this.rang) return; this.rang = true; try { this.oncall?.() } catch (e) { console.error(e) }
  }
  me() { this.people = this.seats.map((seat, i) => ({ seat, id: this.club?.me ?? null, name: this.name(this.club?.me, i), me: true })); this.onpeople?.(this.people) }
  name(id, i = 0) { const n = this.club?.person(id)?.first ?? ''; return i && n ? `${n} 2` : n }

  // ---- what the server says
  hear(m) {
    if (m.op === 'now') { if (!this.alone) this.word(m) }
    else if (m.op === 'hello') { if (m.room === this.room) this.begin(m) }
    else if (m.op === 'people') { if (this.alone) return; this.people = m.list.flatMap(p => p.seats.map((seat, i) => ({ seat, id: p.person, name: this.name(p.person, i), me: p.person === this.club?.me }))); this.seats = m.list.find(p => p.person === this.club?.me)?.seats ?? this.seats; this.stale = true; this.onpeople?.(this.people) }
    else if (m.op === 'mood') this.moods.push({ seat: m.seat, k: m.k, at: performance.now() })
    else if (m.op === 'over') { this.result = { ...m.result, coins: m.coins ?? 0 }; this.onresult?.(this.result) }
    else if (m.op === 'wait') { this.answered(); clearTimeout(this.ends); this.until = Date.parse(m.until); this.both ||= !!m.here; this.be('joining', m.away ? 'away' : 'waiting'); this.call(m.here) }
    else if (m.op === 'no') { this.message = m.message ?? ''; if (m.code === 'lost') this.lost(); else this.stop(m.code === 'full' || m.code === 'old' ? m.code : 'alone', m.code !== 'nobody' ? m.code : this.time() - this.since > EARLY ? 'idle' : this.both ? 'missed' : 'nobody') }
  }
  begin(m) {
    this.answered(); clearInterval(this.asks); this.watch(false); this.both = this.bet; this.since = this.time(); this.fresh = this.state !== 'lost'; Object.assign(this, { alone: false, seats: m.seats, level: m.level, until: 0, result: null, early: AIM, odd: 0, unheard: 0, spoke: 0 })
    this.bodies(m.able); this.whole(m); this.log.length = this.line.length = 0; this.mine.clear(); this.tick = m.tick + 3 + min(60, round(this.trip / 1000 * HZ)); this.be('on'); this.joined?.(true)
  }
  bodies(able) { this.able = able; this.base = this.rules.fresh(1, { able, level: this.level }); this.next = this.rules.fresh(1, { able, level: this.level }) }
  whole(m) { this.rules.load(this.base, m.game); this.rules.bodies(this.base).forEach((p, i) => put(this.real[i], p)); this.held = m.hands.map(h => this.talk.unpack(h)); this.got = this.done = m.tick; this.stale = true }
  // How early my hands were there. Once far away from the usual? Something got lost on the way, that is no reason to run. Twice: it is so now
  heard(e) { const d = e - this.early, odd = abs(d) > 4; this.early += (odd && !(d * this.odd > 0) ? 4 * sign(d) : d) * 0.15; this.odd = odd ? d : 0 }
  // Three more steps of the server. Some words are missing? Our line was too slow for all of them, and a whole one comes soon
  word(m) {
    const { rules, talk, base, held, mine } = this, from = m.tick - WORD, h = m.h ?? []; this.unheard = 0; this.got = m.tick; if (m.e !== undefined) this.heard(m.e)
    if (from <= this.done) for (let n = 0; this.done < m.tick;) {
      const t = ++this.done; for (; n < h.length && from + 1 + h[n][0] <= t; n++) { const [, seat, hand] = h[n]; held[seat] = talk.unpack(hand); if (!this.seats.includes(seat)) this.stale = true }
      this.seats.forEach((s, i) => { if (String(talk.pack(held[s])) !== String(talk.pack(mine.get(t)?.[i]))) this.stale = true }) // my hands were there too late
      rules.step(base, held); for (const e of base.events) this.log.push([e, t]); base.events.length = 0; rules.bodies(base).forEach((p, i) => { if (far(p, this.real[i]) > PLACED) this.placed[i] = t; put(this.real[i], p) })
    }
    if (m.game) { if (m.able) this.bodies(m.able); this.whole(m); for (const e of m.log ?? []) this.log.push([e, e.at]) }
    if (this.result && !rules.result(this.base)) this.result = null
  }

  // ---- what I do
  send(m) { return !!this.club?.link.say({ t: 'play', ...m }) }
  say(k) { if (this.alone) this.moods.push({ seat: this.seat, k, at: performance.now() }); else this.send({ op: 'mood', k }) }
  sit(seat) { if (!this.alone) this.send({ op: 'seat', seat }); else if (!this.seats.includes(seat)) { this.seats = [seat]; this.me() } }
  // One more person at this same screen, on my side: from now on hands[1] plays too. Answers whether there is a free seat (in a bet: never)
  more() {
    const { rules, seats } = this, side = i => rules.sides?.[i] ?? 0, taken = new Set(this.alone ? seats : this.people.map(p => p.seat)), free = (rules.order ?? [...Array(rules.seats).keys()]).find(i => !taken.has(i) && side(i) === side(seats[0])); if (free === undefined || !seats.length || this.bet) return false
    this.count = seats.length + 1; if (this.alone) { this.seats = [...seats, free]; this.me() } else this.send({ op: 'more', seat: free }); return true
  }
  less() { if (this.seats.length < 2) return; this.count = this.seats.length - 1; if (this.alone) { this.seats = this.seats.slice(0, -1); this.me() } else this.send({ op: 'less' }) }
  // My hands in this step, just as the server will play them. A button counts at once. A stick moves in every second step
  // only: nobody feels that, and it is half the words
  wish() {
    const { talk, tick } = this, was = this.mine.get(tick - 1), now = this.seats.map((_, i) => talk.tidy(this.hands[i]))
    if (was?.length === now.length && (now.every((h, i) => String(talk.pack(h)) === String(talk.pack(was[i]))) || tick - this.turned < 2 && talk.buttons(now) === talk.buttons(was))) return was
    this.turned = tick; if (!this.alone) this.line.push([tick, ...now.map(talk.pack)]); return now
  }
  // What is new in my hands; and ten times a second that I am here
  speak() { if (this.alone || !this.line.length && this.tick < this.spoke + 6) return; this.spoke = this.tick; this.send({ op: 'h', k: this.tick, r: this.got, ...(this.line.length && { l: this.line.splice(0) }) }) }

  // ---- the game goes on
  update(dt) {
    this.events = []; if (!this.alone && (this.unheard += min(dt, 0.25)) > QUIET) this.lost()
    for (const [e, t] of this.log.splice(0)) this.tell(e, t); if (!this.alone && this.stale) this.correct()
    // The own clock keeps so far ahead of the server that my hands are there just in time. Far too early? Then the server has not
    // enough time for all its steps, and we go as slowly as it does
    const off = AIM - this.early, pace = this.alone || abs(off) < 1 ? 1 : 1 + (off > -4 ? max(-0.05, min(0.4, off * 0.03)) : max(-0.6, 0.11 + off * 0.04))
    this.left = min(this.left + dt * pace, 0.25)
    while (this.left >= DT) { this.left -= DT; this.tick++; this.mine.set(this.tick, this.wish()); this.mine.delete(this.tick - MOST - 90); this.play(this.tick) }
    this.speak(); if (this.alone && this.state !== 'joining' && this.state !== 'lost') this.end(this.rules.result(this.game))
    const k = exp(-dt * 11); this.off.forEach((o, i) => { const l = hypot(o.x, o.y, o.z), f = l < 0.002 ? 0 : i < this.rules.seats ? max(k, 1 - GLIDE * dt / l) : k; o.x *= f; o.y *= f; o.z *= f })
    while (this.told.length && this.told[0].at < this.tick - 90) this.told.shift()
  }
  // alone the page sees by itself that a game is over, and that another one began
  end(r) { if (!r) this.result = null; else if (!this.result) { this.result = { ...r, coins: 0 }; this.onresult?.(this.result) } }
  // One step with everything known about it
  play(tick) {
    const { rules, game, all } = this, mine = this.mine.get(tick) ?? this.mine.get(tick - 1); for (let i = 0; i < all.length; i++) all[i] = this.held[i]; this.seats.forEach((s, i) => { all[s] = mine?.[i] ?? null })
    rules.step(game, all); for (const e of game.events) if (!e.sure || this.alone) this.tell(e, tick); game.events.length = 0
    const b = rules.bodies(game), swap = this.old; this.old = this.new; this.new = swap; b.forEach((p, i) => { put(this.new[i], p); if (far(p, this.old[i]) > PLACED) { this.placed[i] = tick; put(this.old[i], p); put(this.off[i], NONE) } })
  }
  // Everything is told once, however often its step is played; and what must be right only when the server said it
  tell(e, tick) { if (!this.alone && !e.sure) { if (this.told.some(o => o.type === e.type && o.who === e.who && abs(o.at - tick) < 7)) return; this.told.push({ type: e.type, who: e.who, at: tick }) } this.events.push(e) }
  // Back to the server's game, and my own last steps again
  correct() {
    const { rules, done } = this, before = this.new.map((_, i) => copy(this.at(i))); this.stale = false; if (this.next) { this.game = this.next; this.next = null }
    if (this.tick <= done || this.tick > done + MOST) { this.tick = done + 4; this.spoke = 0; this.mine.clear(); this.fresh = true }
    rules.load(this.game, rules.save(this.base)); rules.bodies(this.game).forEach((p, i) => { put(this.new[i], p); put(this.old[i], p) })
    for (let t = done + 1; t <= this.tick; t++) this.play(t)
    let most = 0; this.new.forEach((_, i) => { const o = this.off[i], was = before[i]; put(o, NONE); const p = this.at(i), l = far(was, p); if (this.fresh || l > (i < rules.seats ? 14 : 6) || l > 1 && this.placed[i] > this.tick - 60) return; o.x = was.x - p.x; o.y = was.y - p.y; o.z = was.z - p.z; most = max(most, l) })
    this.fresh = false; this.wrong += (most - this.wrong) * 0.05; this.ahead = this.tick - done
  }
  // The place of body i as it should be drawn now. The answer is one shared object: use it at once.
  at(i) { const a = this.old[i], b = this.new[i], o = this.off[i], k = this.left * HZ, s = this.seen; s.x = a.x + (b.x - a.x) * k + o.x; s.y = a.y + (b.y - a.y) * k + o.y; s.z = a.z + (b.z - a.z) * k + o.z; return s }
}
