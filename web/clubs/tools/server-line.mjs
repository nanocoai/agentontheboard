// SPDX-License-Identifier: Apache-2.0
// Several people play one live game over a bad line: the server's own room (server/src/court/room.ts) and the pages' own
// live.js, in a made-up time, so a minute takes a few seconds and every run is the same. What does each of them see, is it
// everywhere the same game, and what does it cost? The tests (web/clubs/test/server-line.test.mjs) ask the same.
//   node web/clubs/tools/server-line.mjs [padel | soccer] [people] [there and back, ms] [shake, ms] [lost, percent] [seconds]
import { pathToFileURL } from 'node:url'
import { Room } from '../../../server/src/court/room.ts'
import { Live } from '../public/play/live.js'
export const dice = seed => () => { let t = seed += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296 }
// what a ball does when somebody plays it
const HITS = new Set(['hit', 'kick', 'cannon', 'touch', 'steal', 'save', 'block', 'tackle', 'leap', 'counter', 'begin', 'point', 'goal', 'start', 'bounce', 'glass', 'snatch', 'caught', 'gone', 'over'])
const { abs, hypot, max, min } = Math, flat = p => ({ x: p.x, y: p.y, z: p.z }), far = (a, b) => hypot(a.x - b.x, a.y - b.y, a.z - b.z)
// Somebody who plays: after the ball, with a swing when it is near, and now and then somewhere else. Every second one has a
// stick that never stands still, the others have keys
export function player(rules, rnd, keys) {
  const probe = rules.clean({}), [a, b] = Object.keys(probe).filter(k => typeof probe[k] === 'number'), buttons = Object.keys(probe).filter(k => typeof probe[k] === 'boolean').slice(0, 4); let next = 0, way = [0, 0], down = {}
  return (live, now) => {
    const all = rules.bodies(live.game), me = all[max(0, live.seat)], ball = all[rules.seats], dx = ball[a] - me[a], db = ball[b] - me[b], l = hypot(dx, db) || 1
    if (now > next) { next = now + 80 + rnd() * 320; way = rnd() < 0.7 ? [dx / l, db / l] : [rnd() * 2 - 1, rnd() * 2 - 1]; if (keys) way = way.map(v => abs(v) < 0.35 ? 0 : Math.sign(v)); down = {}; for (const k of buttons) if (rnd() < (far(me, ball) < 2.5 ? 0.45 : 0.06)) down[k] = true }
    return { [a]: way[0] + (keys ? 0 : (rnd() - 0.5) * 0.1), [b]: way[1] + (keys ? 0 : (rnd() - 0.5) * 0.1), ...down }
  }
}
// One way of a line: everything comes in the order it was sent. What is lost comes a round later, and all the rest waits for it
class Way {
  constructor(get, { trip, shake, lost }, rnd) { Object.assign(this, { get, trip, shake, lost, rnd, on: [], last: 0, bytes: 0, words: 0, biggest: 0 }) }
  send(now, text) { this.bytes += text.length + 6; this.words++; this.biggest = max(this.biggest, text.length); this.last = max(this.last, now + this.trip / 2 + this.rnd() * this.shake + (this.rnd() * 100 < this.lost ? this.trip + 40 : 0)); this.on.push([this.last, text]) }
  run(now) { while (this.on.length && this.on[0][0] <= now) this.get(this.on.shift()[1]) }
}
export class Evening {
  constructor(rules, { people = 2, trip = 80, shake = 15, lost = 3, seed = 1, fps = [60, 60, 30, 120], able = i => ({ stamina: 20 + i * 8, speed: 85 - i * 7, power: 15 + i * 9, form: 50 }), beat = () => 16, speed = 1, room = new Room('open', rules, { seed }) } = {}) {
    const rnd = dice(seed * 77); Object.assign(this, { rules, rnd, room, beat, speed, now: 0, pages: [], states: new Map(), track: [], hits: [], jumps: [], looks: 0, wrongs: 0, checked: 0, next: 0, ran: 0 }); this.was = rules.bodies(room.game).map(flat)
    for (let i = 0; i < people; i++) this.come(`p${i}`, { trip, shake, lost, able: able(i), hz: fps[i % fps.length], keys: i % 2 === 1 })
  }
  // a page opens, and asks for a seat
  come(id, { trip, shake, lost, able, hz = 60, keys = false }) {
    const { rules, rnd } = this, ears = new Map(), page = { id, able, hz, next: rnd() * 16, up: true, sleeps: 0, play: player(rules, dice(this.pages.length + 5), keys), events: [], was: null, cost: 0, frames: 0, late: 0 }
    page.down = new Way(text => { if (page.sleeps <= this.now) { const m = JSON.parse(text); for (const fn of ears.get('play') ?? []) fn(m); this.same(page) } else page.later.push(text) }, { trip, shake, lost }, rnd)
    page.to = new Way(text => this.hear(page, JSON.parse(text)), { trip, shake, lost }, rnd); page.later = []
    page.club = { me: id, person: p => ({ first: p }), on: (n, fn) => { ears.set(n, [...(ears.get(n) ?? []), fn]); return () => ears.set(n, ears.get(n).filter(f => f !== fn)) }, tell: (n, m) => { for (const fn of ears.get(n) ?? []) fn(m) }, link: { say: m => { if (page.up) page.to.send(this.now, JSON.stringify(m)); return page.up } } }
    page.live = new Live(rules, { club: page.club, room: 'open', time: () => this.now }); page.live.open(2 ** 30); this.pages.push(page)
    // the way that each body really goes in this page's game during one frame (steps that are played again do not count)
    { const { live } = page, play = live.play.bind(live), correct = live.correct.bind(live); page.way = live.new.map(() => 0); live.play = t => { play(t); live.new.forEach((p, i) => { page.way[i] += far(p, live.old[i]) }) }; live.correct = () => { correct(); page.way.fill(0) } }
    return page
  }
  // what the server does with a message (court.ts does it for real)
  hear(page, m) {
    const { room } = this, p = room.people.get(page.id), line = { send: text => page.down.send(this.now, text), full: () => !!page.full }
    if (m.op === 'join') { if (p) room.come(p, line, m.room); else { const seats = room.free(m.count, m.side ?? null); if (seats.length) room.come(room.keep(page.id, seats, page.able), line, m.room) } }
    else if (m.op === 'leave') room.go(page.id); else if (!p) return
    else if (m.op === 'h') { for (const e of Array.isArray(m.l) ? m.l : []) if (e?.[0] <= room.tick) page.late++; room.hear(p, m) } else if (m.op === 'mood') room.mood(p, m.k); else if (m.op === 'more') room.more(p); else if (m.op === 'less') room.less(p); else if (m.op === 'seat') room.sit(p, m.seat)
  }
  // is the page's game at the server's last word exactly the server's game?
  same({ live }) { if (live.alone) return; const s = this.states.get(live.done); if (s === undefined) return; this.checked++; if (JSON.stringify(this.rules.save(live.base)) !== s) this.wrongs++ }
  run(seconds, each = () => {}) {
    const { rules, room } = this
    for (const end = this.now + seconds * 1000; this.now < end; this.now++) {
      if (this.now >= this.next) { // the server: every 16 ms (beat: when it looks again; speed: less than 1 when it has not enough time), now and then a little late
        const before = room.tick; room.run((this.now - this.ran) * this.speed); this.ran = this.now; this.next = this.now + this.beat(this.now) + (this.rnd() < 0.05 ? this.rnd() * 12 : 0)
        if (room.tick > before) { const b = rules.bodies(room.game).map(flat), n = room.tick - before; for (let k = 1; k <= n; k++) this.track[before + k] = b.map((p, i) => far(p, this.was[i]) / n); this.was = b; if (room.tick % 3 === 0) this.states.set(room.tick, JSON.stringify(rules.save(room.game))) }
      }
      for (const page of this.pages) {
        page.to.run(this.now); page.down.run(this.now); if (page.sleeps > this.now) continue; if (page.later.length) for (const text of page.later.splice(0)) for (const m of [JSON.parse(text)]) { page.club.tell('play', m); this.same(page) }
        if (this.now < page.next) continue; const dt = page.last === undefined ? 1 / page.hz : (this.now - page.last) / 1000; page.last = this.now; page.next += 1000 / page.hz; if (page.next < this.now) page.next = this.now + 1000 / page.hz
        const { live } = page, a = performance.now(), from = live.tick; if (page.play) for (let i = 0; i < live.seats.length; i++) live.hands[i] = page.play(live, this.now); live.update(dt); page.cost += performance.now() - a; page.frames++; for (const e of live.events) { page.events.push([e.type, live.tick, !!e.sure]); if (HITS.has(e.type)) this.hits.push(live.tick) }
        // (what is drawn lies between two steps: so a frame also shows a part of the way of the step before)
        const seen = live.new.map((_, i) => flat(live.at(i))), n = max(1, live.tick - from); if (page.was && !live.alone && !page.jumped) seen.forEach((p, i) => { const d = far(p, page.was[i]) - page.way[i] - (page.before?.[i] ?? 0); if (d > 0.1) this.jumps.push([page, i, live.tick, n, d]); this.looks++ }); page.jumped = live.alone; page.was = seen; page.before = live.new.map((p, i) => far(p, live.old[i])); page.way.fill(0)
      }
      each(this)
    }
    return this
  }
  // How far something moved on a screen in one frame, beyond its own running or flying in that page's game: [metres, page,
  // body, step, was a ball played just before]. Somebody whom the rules put on another place did not leap
  leaps(least = 0.35) {
    const out = []; for (const [page, i, tick, n, d] of this.jumps) { let most = 0; for (let t = tick - 40; t <= tick + 25; t++) most = max(most, this.track[t]?.[i] ?? 0); const more = most > 1.2 ? d - most * n : d; if (more > least) out.push([more, page.id, i, tick, this.hits.some(t => t > tick - 45 && t <= tick + 25)]) }
    return out
  }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [sport = 'padel', people = '2', trip = '80', shake = '15', lost = '3', seconds = '60'] = process.argv.slice(2), { rules } = await import(`../public/play/${sport}.js`), t = performance.now(), e = new Evening(rules, { people: +people, trip: +trip, shake: +shake, lost: +lost }).run(+seconds), f = (n, d = 1) => n.toFixed(d)
  console.log(`${sport}, ${people} people, ${trip} ms and back, shaking ${shake} ms, ${lost}% lost, ${seconds} s (${f((performance.now() - t) / 1000)} s here). Server at step ${e.room.tick}, score ${e.room.score}`)
  for (const p of e.pages) { const l = p.live, leaps = e.leaps().filter(j => j[1] === p.id), body = leaps.filter(j => j[2] < rules.seats); console.log(`  ${p.id} seat ${l.seat} ${l.state} at ${p.hz}: ${f(l.ahead, 0)} steps ahead, hands ${f(l.early)} early, late ${p.late}; down ${f(p.down.bytes / +seconds / 1000)} KB/s (${f(p.down.words / +seconds, 0)} words, biggest ${p.down.biggest}), up ${f(p.to.bytes / +seconds / 1000, 2)} KB/s (${f(p.to.words / +seconds, 0)}); usual correction ${f(l.wrong * 100)} cm; leaps of people ${body.length}, of things ${leaps.length - body.length}, longest ${f(max(0, ...leaps.map(j => j[0])), 2)} m; ${f(p.cost / p.frames, 3)} ms a frame; score ${rules.save(l.base).score ?? rules.save(l.base).s?.slice(0, 2)}`) }
  console.log(`  the page's game was the server's ${e.checked - e.wrongs} of ${e.checked} times`); process.exit(e.wrongs ? 1 : 0)
}
