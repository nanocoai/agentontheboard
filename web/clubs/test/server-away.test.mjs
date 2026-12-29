// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/server-away.test.mjs : a bet begins when both look at it (the server's side: server/test/court.test.ts).
// Whoever waits writes a message in another window meanwhile. What their page tells the server then, how it calls them when the
// other one is here, and what the two read.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Room } from '../../../server/src/court/room.ts'
import { openClub, own, pause } from './panels-page.mjs'
const [{ Live }, { rules }, { aloud }] = await Promise.all(['play/live.js', 'play/padel.js', 'panels/sounds.js'].map(own))
const ROOM = 'bet:m_7', wait = more => ({ op: 'wait', until: '2030-01-12T18:33:00.000Z', ...more }), HERE = { here: 'alice' }
// as much of a document as it needs
class Page {
  hidden = false; title = 'Moon Club'; ears = new Set()
  addEventListener(type, f) { assert.equal(type, 'visibilitychange'); this.ears.add(f) } removeEventListener(type, f) { this.ears.delete(f) }
  turn(hidden) { this.hidden = hidden; for (const f of [...this.ears]) f() }
}
// Bob's page. asked: what it asked the server since the last look. clock: its time, in milliseconds
function bob(t, room = ROOM) {
  const ears = {}, sent = [], page = new Page(), clock = { t: 1000 }, club = { me: 'bob', person: id => ({ alice: { first: 'Alice' } })[id] ?? null, on: (k, f) => { ears[k] = f; return () => { delete ears[k] } }, link: { say: m => { sent.push(m); return true } } }
  const live = new Live(rules, { club, room, page, time: () => clock.t }), rung = [], hear = m => ears.play({ t: 'play', ...m }); live.oncall = () => rung.push(page.title); t.after(() => live.close()); void live.open(2 ** 30); sent.length = 0
  return { live, page, clock, rung, hear, asked: () => sent.splice(0).map(({ op, away }) => away === undefined ? op : `${op} away ${away}`) }
}
// the other one looks too, and the game begins
const begin = b => { const at = b.live.room, room = new Room(at, rules, { seed: 1, level: 'easy' }); room.come(room.keep('bob', room.free(1, 1), { stamina: 50, speed: 50, power: 50, form: 50 }), { send: text => b.hear(JSON.parse(text)), full: () => false }, at); assert.equal(b.live.state, 'on') }

test('nobody looks at the page of somebody who waits: the server hears it at once, and again when somebody does', t => {
  const b = bob(t); b.page.turn(true); assert.deepEqual(b.asked(), ['join away true']); b.live.join(); assert.deepEqual(b.asked(), ['join away true'], 'and every few seconds'); b.page.turn(false); assert.deepEqual(b.asked(), ['join']); assert.equal(b.page.ears.size, 1)
  b.hear(wait()); b.page.turn(true); assert.deepEqual(b.asked(), ['join away true']); b.page.turn(false); b.asked(); begin(b); b.page.turn(true); b.page.turn(false); assert.deepEqual([b.asked(), b.page.ears.size], [[], 0], 'in the game nobody asks')
  const open = bob(t, 'open'); open.page.hidden = true; open.live.join(); assert.deepEqual([open.asked(), open.page.ears.size], [['join'], 0], 'only a bet waits for both')
})
test('the other one comes while nobody looks: the title says so until somebody does, and it rings once', t => {
  const b = bob(t), { page, rung, hear } = b; hear(wait()); page.turn(true); hear(wait()); assert.equal(page.title, 'Moon Club'); hear(wait(HERE)); assert.deepEqual([page.title, rung], ['Alice is here!', ['Alice is here!']]); hear(wait(HERE)); page.turn(false); assert.equal(page.title, 'Moon Club')
  page.turn(true); hear(wait({ ...HERE, away: true })); assert.equal(page.title, 'Alice is here!'); hear(wait()); assert.equal(page.title, 'Moon Club', 'she went'); hear(wait({ here: 'somebody' })); assert.equal(page.title, 'The other one is here!'); assert.equal(rung.length, 1)
  page.title = 'Moon Club (3)'; page.turn(false); assert.equal(page.title, 'Moon Club (3)', 'somebody else wrote it meanwhile')
  const c = bob(t); c.live.oncall = () => { throw Error('no bell') }; c.page.turn(true); const error = console.error; try { console.error = () => {}; c.hear(wait(HERE)) } finally { console.error = error } assert.deepEqual([c.page.title, c.live.why], ['Alice is here!', 'waiting'])
})
for (const [how, end] of [['the server gives up', b => b.hear({ op: 'no', code: 'nobody', message: '' })], ['I go', b => b.live.close()], ['it begins', begin]]) test(`however it ends (${how}), the title is as it was, and the page listens no more`, t => {
  const b = bob(t); b.page.turn(true); b.hear(wait(HERE)); assert.equal(b.page.title, 'Alice is here!'); end(b); assert.deepEqual([b.page.title, b.page.ears.size], ['Moon Club', 0])
})
test('whoever looks reads that the other one does not, and at the end that they missed each other', t => {
  const b = bob(t), said = () => [b.live.state, b.live.why]; b.hear(wait({ ...HERE, away: true })); assert.deepEqual([said(), b.page.title, b.rung], [['joining', 'away'], 'Moon Club', []]); b.hear(wait()); assert.deepEqual(said(), ['joining', 'waiting']); b.hear({ op: 'no', code: 'nobody', message: '' }); assert.deepEqual(said(), ['alone', 'missed'])
  const c = bob(t); c.hear(wait()); c.hear({ op: 'no', code: 'nobody', message: '' }); assert.deepEqual([c.live.state, c.live.why], ['alone', 'nobody'], 'she never came')
  const d = bob(t); d.hear(wait()); begin(d); d.hear({ op: 'no', code: 'nobody', message: '' }); assert.deepEqual([d.live.state, d.live.why], ['alone', 'missed'], 'it began, and nobody was at one of the pages')
})
test('the server says nobody for two things: in the first seconds of a game it is about the two of a bet, after minutes it is about me', t => {
  const on = room => { const b = bob(t, room); if (b.live.bet) b.hear(wait(HERE)); b.clock.t += 170_000; begin(b); return b }, why = (b, seconds) => { b.clock.t += seconds * 1000; b.hear({ op: 'no', code: 'nobody', message: '' }); return `${b.live.state} ${b.live.why}` }
  assert.equal(why(on(ROOM), 10.4), 'alone missed', 'nobody was at one of the pages'); assert.equal(why(on(ROOM), 300), 'alone idle'); assert.equal(why(on('open'), 300), 'alone idle')
  const b = on(ROOM); b.hear({ op: 'over', result: { side: 0, score: [4, 2] }, coins: 5 }); assert.equal(why(b, 301), 'alone idle', 'we have played, and I went for a coffee'); void b.live.open(2 ** 30); b.hear(wait()); assert.equal(why(b, 180), 'alone nobody', 'another time, and she does not come')
  const c = on(ROOM); c.clock.t += 100_000; c.hear({ op: 'no', code: 'lost', message: '' }); assert.equal(c.live.state, 'lost'); c.hear(wait()); assert.equal(why(c, 180), 'alone nobody', 'the server began anew, and she did not come back')
})
test('the words beside the way out', async () => {
  const p = await openClub('padel', 'filling'), says = async more => { p.place.game = { room: ROOM, seats: [], score: [0, 0], phase: 'sea', result: null, ...more }; p.place.tell('game'); await pause(20); return p.panels.hud.way.el.querySelector('.way-say').lastElementChild.textContent }
  p.link.feed.matches = { ...p.link.feed.matches, challenges: [{ id: 'm_7', from: 'ben', to: p.club.me, at: new Date().toISOString(), stake: 5, state: 'accepted' }] }; p.link.set('matches'); p.place.be('play'); const until = p.club.now + 100_000
  assert.match(await says({ state: 'joining', why: 'waiting', until }), /^Ben is on the way: 1:\d\d\. Warm up!$/); assert.equal(await says({ state: 'joining', why: 'away', until }), 'Ben is in another window. We called.')
  assert.equal(await says({ state: 'lost', why: 'missed' }), 'You and Ben missed each other. Your match stays open: try it later.'); assert.equal(await says({ state: 'lost', why: 'nobody' }), 'Ben did not come. Your match stays open: try it later.')
  p.link.feed.matches = { ...p.link.feed.matches, challenges: [] }; p.link.set('matches'); assert.equal(await says({ state: 'lost', why: 'gone' }), 'The other one is not in the club any more, so your match is off. You keep your coins.'); assert.match(await says({ state: 'lost', why: 'idle' }), /^You were away for a while, so a robot has your place\. /); assert.deepEqual(p.wrong, []); p.close()
})
test('a hidden page is quiet; a call goes round that, as loud as the world is set, and only the call', () => {
  const ways = [], node = name => ({ name, gain: { value: 1 }, connect: to => { ways.push(`${name} to ${to.name}`) } }), out = node('out'), sound = { on: true, level: 0.8, out, end: node('end'), ctx: { state: 'running', createGain: () => node('way') } }, heard = []
  aloud(sound, () => heard.push(sound.out.name, sound.out.gain.value)); assert.deepEqual([heard, ways, sound.out], [['way', 0.4], ['way to end'], out]); assert.throws(() => aloud(sound, () => { throw Error('broken') }), /broken/); assert.equal(sound.out, out)
  for (const quiet of [null, { ...sound, on: false }, { ...sound, level: 0 }, { ...sound, ctx: { state: 'suspended' } }]) aloud(quiet, () => assert.fail('it sounds'))
})
