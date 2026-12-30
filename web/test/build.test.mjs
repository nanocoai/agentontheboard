// SPDX-License-Identifier: Apache-2.0
// What an office builds: only floors that are really there, by the same list in the server, in the made-up office and in the page;
// what the words of the first minute depend on; when a card may open by itself; what one hears of a build that one missed; how big
// an office is; who stands where in the world table; and whom one may ping.
import assert from 'node:assert/strict'
import { after, before, it } from 'node:test'
import { HALLS as SERVER, choicesFor as offered, hallName } from '../../server/src/halls.ts'
import { HALLS as DEMO, choicesFor, hallName as named } from '../demo/builds.js'
import { HALLS } from '../public/house/halls.js'
import { nextPing } from '../public/link/waits.js'
import { Landed, nameOf } from '../public/screens/build.js'
import { path } from '../public/screens/first.js'
import { doors } from '../public/screens/doors.js'
import { brandNew } from '../public/link/who.js'
import { mine } from '../public/screens/ping.js'
import { kindOf, logOf } from '../public/screens/size.js'
import { WaitCard } from '../public/screens/waits.js'
import { among, change } from '../public/screens/world.js'
import { paper, says } from './dom.mjs'
let free; before(() => { free = paper('house') }); after(() => free())

it('nobody is offered a floor that is not made yet', () => {
  for (const { id, name } of SERVER) { assert.ok(HALLS[id]?.made, `${id} has no shapes yet`); assert.equal(HALLS[id].name, name) }
  assert.deepEqual(DEMO, SERVER.map(h => [h.id, h.name]))
})
it('the made-up office offers what the server would, whatever was built', () => {
  for (const pick of [0, 1, 2]) { const built = []; for (let n = 1; n < 14; n++) { const l = choicesFor(n, built); assert.deepEqual(l, offered(n, built)); assert.equal(named(l[pick], built), hallName(l[pick], built)); built.push(l[pick]) } }
})
it('the first minute is one path: somebody is answered, the bar gets full, a floor is built, and once what coins are for', () => {
  const did = new Set(), feed = { flight: { goal: 40, fuel: 0, ready: false } }, now = more => path({ feed, homes: true, did: w => did.has(w), ...more }), next = more => now(more).find(t => !t.seen)?.id
  // a new office: nobody waits, so the bar is the first thing
  assert.equal(next(), 'build'); assert.equal(next({ wait: { id: 'w' } }), 'answer'); did.add('answer'); assert.equal(next(), 'build')
  // whoever looked at the bar knows it. Full for the first time it is a step again, until a floor was built
  did.add('tank'); assert.equal(next(), 'room'); feed.flight = { goal: 40, fuel: 41, ready: true }; assert.equal(next(), 'build'); assert.equal(now()[1].full, true); did.add('build'); assert.equal(next(), 'room'); did.add('room'); assert.equal(next(), undefined)
  assert.deepEqual(path({ feed: {}, did: () => false }), [], 'an office that counts nothing has no path')
})
it('whoever has just made an office connects GitHub and invites the team before anything else; nobody else is asked, and never again after the first floor', () => {
  const did = new Set(), feed = { people: [{ id: 'ana', kind: 'human' }], events: [{ source: 'office' }], flight: { goal: 40, fuel: 0, ready: false, flown: [] } }, all = more => path({ feed, me: 'ana', runs: true, homes: true, did: w => did.has(w), ...more }), ids = l => l.map(t => t.id), next = more => all(more).find(t => !t.seen)?.id
  assert.deepEqual(ids(all()), ['tools', 'invite', 'build', 'room']); assert.deepEqual(ids(all({ runs: false })), ['build', 'room']); assert.equal(next({ wait: { id: 'w' } }), 'tools')
  // who went to the page of a step goes on to the next one, but nothing is called done before the office knows it
  did.add('tools'); assert.equal(next(), 'invite'); assert.deepEqual(all().slice(0, 2).map(t => t.done), [false, false]); did.add('invite'); assert.equal(next(), 'build'); did.clear()
  feed.events.push({ source: 'code' }); assert.deepEqual([all()[0].done, next()], [true, 'invite']); feed.people.push({ id: 'bot', kind: 'agent', owner: 'ana' }); assert.equal(next(), 'invite', 'an AI agent is no colleague'); feed.people.push({ id: 'ben', kind: 'human' }); assert.deepEqual([all()[1].done, next()], [true, 'build'])
  feed.events = []; feed.people.length = 1; feed.flight.flown = [{ number: 1 }]; assert.deepEqual(ids(all()), ['build', 'room'], 'a quiet week does not make an old office new')
})
it('brand-new is an office with nobody else in it, that has heard of nothing and built nothing', () => {
  const feed = { people: [{ id: 'ana', kind: 'human' }, { id: 'bot', kind: 'agent', owner: 'ana' }], events: [{ source: 'office' }, { source: 'board' }, {}], flight: { built: [], flown: [] } }
  assert.equal(brandNew(feed, 'ana'), true); assert.equal(brandNew({ ...feed, events: undefined, flight: undefined }, 'ana'), true); assert.equal(brandNew(feed, null), false, 'a guest'); assert.equal(brandNew(null, 'ana'), false)
  for (const more of [{ people: [...feed.people, { id: 'ben', kind: 'human' }] }, { events: [{ source: 'github' }] }, { flight: { built: [{ n: 1 }] } }, { flight: { flown: [{ number: 1 }] } }]) assert.equal(brandNew({ ...feed, ...more }, 'ana'), false, JSON.stringify(more))
})
it('the doors of an office that a service hosts lead to its page there, right to the step', () => {
  const link = { origin: 'https://acme.example', at: p => `https://acme.example${p}`, about: { invite: 'https://hub.example/w/acme#invite', office: { world: { theme: 'office' } } }, admin: true, feed: { office: {} } }, own = 'https://acme.example/admin'
  assert.deepEqual(doors(link), { invite: 'https://hub.example/w/acme?at=team', tools: 'https://hub.example/w/acme?at=github', agents: 'https://hub.example/w/acme?at=agents', admin: own, table: null })
  assert.deepEqual(doors({ ...link, admin: false }), { invite: 'https://hub.example/w/acme#invite', tools: null, agents: null, admin: null, table: null }, 'whoever only works here finds the invite link')
  for (const theme of ['soccer', 'school']) assert.deepEqual(doors({ ...link, about: { ...link.about, office: { world: { theme } } } }), { invite: 'https://hub.example/w/acme#invite', tools: own, agents: own, admin: own, table: null }, 'the page of a club or a class has no such steps')
  assert.deepEqual(doors({ ...link, about: {} }), { invite: 'https://acme.example/join', tools: own, agents: own, admin: own, table: null }, 'an office on a machine of one’s own')
  assert.deepEqual(doors({ ...link, about: null, admin: false }), { invite: null, tools: null, agents: null, admin: null, table: null })
})
it('a card that nobody asked for opens only where one looks at a floor or at the whole house', () => {
  const s = { stack: [], filming: false, moments: { now: null }, itemCard: { id: null }, tv: false, ui: null, office: { waits: { mine: [], asked: [] } } }, c = Object.create(WaitCard.prototype, { s: { value: s }, id: { value: null, writable: true }, show: { value(id) { this.id = id } } }), opens = () => { c.id = null; const ok = c.offer('w1'); assert.equal(c.id, ok ? 'w1' : null); return ok }
  assert.equal(opens(), true); assert.equal(c.offer('w2'), false, 'one card at a time')
  for (const [k, v] of [['stack', [{}]], ['filming', true], ['moments', { now: {} }], ['itemCard', { id: 'cap' }], ['tv', true], ['ui', { homes: { on: true }, doors: { hidden: true } }], ['ui', { homes: { on: false }, doors: { hidden: false } }]]) { const was = s[k]; s[k] = v; assert.equal(opens(), false, k); s[k] = was }
  s.ui = { homes: { on: false }, doors: { hidden: true } }; assert.equal(opens(), true, 'a room that one left')
})
it('who was away hears once what was built meanwhile; who comes for the first time hears nothing of old builds', () => {
  const B = (n, hall) => ({ n, hall, at: '2026-05-06T12:00:00Z', by: 'ada' }), told = [], kept = {}, flight = { number: 3, built: [B(1, 'pool'), B(2, 'cinema')] }, s = { link: { feed: { flight }, can: () => true }, settings: { seen: k => kept[k], see(k, v) { kept[k] = v } }, folk: { of: id => ({ id, name: 'Ada' }), name: () => 'Ada' }, office: { on() {}, plan: { floors: [] } }, first: { did() {} }, moment: m => told.push(m) }, l = new Landed(s), look = (phase = 'filling') => l.look({ number: flight.built.length + 1, phase })
  look(); assert.equal(told.length, 0); flight.built = [...flight.built, B(3, 'pool'), B(4, 'cinema')]; const later = new Landed(s); later.look({ number: 5, phase: 'countdown' }); assert.equal(told.length, 0, 'not while the next one runs'); later.look({ number: 5, phase: 'filling' }); later.look({ number: 5, phase: 'filling' })
  assert.equal(told.length, 1); assert.match(says(told[0].title), /^While you were away: +The Cinema v2 *$/); assert.match(says(told[0].more), /Build 4 · Ada pressed it · and 1 more floor/); new Landed(s).look({ number: 5, phase: 'filling' }); assert.equal(told.length, 1, 'once')
  // who saw it being built was not away: the house says when the floor is there, once
  const here = new Landed(s); here.look({ number: 5, phase: 'countdown' }); flight.built = [...flight.built, B(5, 'arcade')]; here.look({ number: 6, phase: 'filling' }); assert.equal(told.length, 1, 'the house speaks first'); for (let i = 0; i < 2; i++) here.show(flight.built[4]); here.look({ number: 6, phase: 'filling' }); assert.deepEqual(told.slice(1).map(m => says(m.title)), ['The Arcade is here'])
  assert.equal(nameOf(flight.built[0], flight.built), 'The Pool'); assert.equal(nameOf(flight.built[2], flight.built), 'The Pool v2')
})
it('an office is called by its size, and a build that runs on a Friday skips the tests', () => {
  assert.deepEqual([1, 2, 3, 4, 7, 8, 12, 13, 200].map(kindOf), ['The Cabin', 'The House', 'The House', 'The Big House', 'The Big House', 'The Headquarters', 'The Headquarters', 'The Tower', 'The Tower'])
  const says = friday => logOf(7, friday).map(l => l[1]); assert.ok(says(true).includes('tests: skipped (it is Friday)')); assert.ok(!says(false).some(l => /Friday/.test(l))); assert.equal(says(false)[1], 'compiling floor 7 ...'); const at = logOf(7).map(l => l[0]); assert.ok(at.every((t, i) => t < 1 && (!i || t > at[i - 1])), 'one after the other, before the crane comes')
})
it('the world table: the fastest first, whatever its size, and this office stands in it with its newest numbers', () => {
  const o = (name, velocity, people = 5) => ({ name, velocity, people, floors: 3, before: velocity }), us = { ...o('Ours', 12), before: 10 }, { l, listed } = among([o('Big', 9, 300), o('Tiny', 31, 3), o('Ours', 2)], us)
  assert.deepEqual(l.map(q => q.name), ['Tiny', 'Ours', 'Big']); assert.equal(listed, true); assert.equal(l[1].velocity, 12); assert.equal(l[1].us, true); assert.equal(among([o('Big', 9)], us).listed, false, 'only we see ourselves there')
  assert.deepEqual([change(us).way, change(us).by], [1, '20%']); assert.deepEqual([change({ velocity: 5, before: 10 }).way, change({ velocity: 5, before: 10 }).by], [-1, '50%']); assert.equal(change({ velocity: 5, before: 5 }).way, 0); assert.equal(change({ velocity: 5, before: 0 }), null, 'nothing before: new')
})
it('who I wait for: each person once, who is late first; and two hours lie between two pings', () => {
  const at = '2026-05-06T12:00:00Z', w = (id, to, late, since) => ({ id, to: [to], since, cost: { late } }), s = { link: { me: 'me' }, folk: { side: id => id === 'bot' ? 'me' : id }, office: { waits: { asked: [w('a', 'ben', false, '1'), w('b', 'mila', true, '3'), w('c', 'hugo', true, '2'), w('d', 'mila', false, '0'), w('e', 'bot', true, '0')] } } }
  assert.deepEqual(mine(s).map(([who, l]) => [who, l.length]), [['hugo', 1], ['mila', 2], ['ben', 1]], 'my own agent is not somebody whom I wait for')
  const pinged = { pings: [{ by: 'me', to: 'ben', at }] }, hour = 3600_000, t = Date.parse(at); assert.equal(nextPing({}, 'ben', t), 0); assert.equal(nextPing(pinged, 'ben', t + hour), hour); assert.equal(nextPing(pinged, 'ben', t + 2 * hour), 0); assert.equal(nextPing(pinged, 'mila', t), 0)
})
