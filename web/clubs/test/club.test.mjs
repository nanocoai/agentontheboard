// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/club.test.mjs : what the club says, from a feed as the server sends it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Club, robotOf } from '../public/club/club.js'
const sample = n => JSON.parse(readFileSync(new URL(`../../../spec/v0/examples/feed.${n}.sample.json`, import.meta.url), 'utf8'))
const line = (feed, more = {}) => { const ears = new Map(); return { feed, me: feed.viewer?.person ?? feed.people.find(p => p.kind !== 'agent').id, admin: false, now: Date.parse(feed.generated_at), ends: { board: '/v0/board' }, can: () => true, on(n, f) { ears.set(n, [...(ears.get(n) ?? []), f]) }, tell(n, m) { for (const f of ears.get(n) ?? []) f(m) }, act: async (type, f) => ({ ok: true, type, ...f }), ask: async () => ({}), ...more } }
for (const sport of ['padel', 'soccer']) test(`${sport}: people, teams, matches`, () => {
  const link = line(sample(sport)), club = new Club(link); assert.equal(club.sport, sport); assert.ok(club.players.length); assert.equal(club.teams.length, 2)
  for (const p of club.players) { assert.ok(p.name && p.first && p.cast && !p.cast.includes(':')); const s = club.stats(p.id); assert.ok(s.overall >= 1 && s.overall <= 99) }
  const { next, live, last } = club.fixture, m = live ?? last; assert.ok(next || live || last); for (const k of ['home', 'away']) for (const p of m[k].players) assert.ok(club.person(p.id).name !== 'Somebody', `nobody knows ${p.id}`)
})
test('a robot that these pages do not know: one of the six, always the same one, for people and for the club\'s robots', () => {
  const link = line(sample('padel')), of = cast => { link.feed = { ...link.feed, people: link.feed.people.map(p => p.id === link.me ? { ...p, avatar: { ...p.avatar, cast } } : p) }; return new Club(link).person(link.me).cast }
  assert.equal(of('default:bot-gold'), 'bot-gold'); const a = of('default:fox'); assert.match(a, /^bot-(mint|blue|gold|violet|coral|sky)$/); assert.equal(of('mypack:owl'), a); assert.equal(of(undefined), a)
  assert.ok(new Set(Array.from({ length: 40 }, (_, i) => robotOf('default:fox', `p${i}`))).size > 3, 'not everybody the same'); assert.equal(robotOf('constructor', 'x'), robotOf(null, 'x'))
})
test('alone: nobody else has joined yet; an agent is no company', () => {
  const link = line(sample('padel')), club = new Club(link); assert.equal(club.alone, false); link.feed = { ...link.feed, people: link.feed.people.filter(p => p.id === link.me || p.kind === 'agent') }; assert.equal(new Club(link).alone, true)
})
test('a guest: nobody is signed in, or the club has not taken them in', () => {
  const { viewer, ...feed } = sample('padel'), as = v => new Club(line({ ...feed, ...(v && { viewer: v }) }, { me: v?.person ?? null })).guest; void viewer
  assert.equal(as(null), true); assert.equal(as({ person: 'zoe', roles: ['guest'], can: [] }), true); assert.equal(as({ person: 'ada', roles: ['member'], can: [] }), false); assert.equal(as({ person: 'ada', roles: ['member', 'admin'], can: [] }), false)
})
test('the shop: what one can have, and why not; nothing of the office', () => {
  const feed = sample('padel'), me = feed.viewer?.person ?? feed.people.find(p => p.kind !== 'agent').id
  feed.scores = { ...feed.scores, [me]: { xp: 200, coins: 60, level: { n: 2, name: 'Amateur', progress: 0.1, next_xp: 500 } } }; feed.people = feed.people.map(p => p.id === me ? { ...p, avatar: { ...p.avatar, worn: { racket: 'rk-basic' } } } : p)
  feed.shop = { tabs: [{ id: 'racket', name: 'Rackets' }, { id: 'desk', name: 'Desk' }, { id: 'trophies', name: 'Trophies' }], inventory: { [me]: { owned: ['rk-basic', 'medal-bronze'], worn: {}, shown: ['medal-bronze'] } }, catalog: [
    { id: 'rk-basic', name: 'Basic One', tab: 'racket', price: 30, level_min: 1 }, { id: 'rk-soft', name: 'Soft Touch', tab: 'racket', price: 55, level_min: 1 }, { id: 'rk-control', name: 'Control Nine', tab: 'racket', price: 95, level_min: 2 }, { id: 'rk-golden', name: 'Golden Ace', tab: 'racket', price: 260, level_min: 4 },
    { id: 'medal-bronze', name: 'Bronze medal', tab: 'trophies', price: 20 }, { id: 'racing-chair', name: 'Chair', tab: 'desk', price: 80 }] }
  const { tabs, things } = new Club(line(feed)).shop; assert.deepEqual(tabs.map(t => t.id), ['racket', 'trophies'])
  assert.deepEqual(things.map(t => [t.id, t.can, t.on, t.need]), [['rk-basic', 'mine', true, 0], ['rk-soft', 'buy', false, 0], ['rk-control', 'poor', false, 35], ['rk-golden', 'level', false, 200], ['medal-bronze', 'mine', true, 0]])
})
test('a match never tells what comes later', () => {
  for (const sport of ['padel', 'soccer']) {
    const club = new Club(line(sample(sport))), m = [club.fixture.live, ...club.played].find(m => m?.timeline?.length); assert.equal(club.shown(m, -1).i, -1); let was = -1
    for (let t = -1; t < m.duration + 5; t += 0.5) { const s = club.shown(m, t); assert.ok(s.i >= was); was = s.i; if (s.moment) assert.ok(s.moment.t <= t); if (s.line) assert.ok(m.timeline[s.line.moment].t <= t); if (sport === 'padel' && s.moment?.kind === 'point' && t < s.moment.t + s.moment.d * 0.9) assert.notDeepEqual(s.score, s.moment.score) }
    const end = club.shown(m, m.duration + 9); assert.ok(end.over); if (sport === 'soccer') assert.deepEqual(end.score, m.timeline.at(-1).score)
  }
})
test('somebody moved: a spark for what is new, and never for the past', () => {
  const link = line(sample('padel')), club = new Club(link), p = club.players[0].id, got = []; club.on('spark', s => got.push(s)); link.tell('feed', new Set(['activity'])); assert.deepEqual(got, [])
  const a = link.feed.activity ??= {}, was = a[p]?.week?.counted ?? 0; link.feed.activity = { ...a, [p]: { ...a[p], week: { ...a[p]?.week, counted: was + 12 } } }; link.tell('feed', new Set(['activity'])); assert.deepEqual(got, [{ person: p, minutes: 12 }])
})
test('what a person does goes to the server, and a wrong number never does', async () => {
  const sent = [], club = new Club(line(sample('padel'), { ask: async (path, o) => { sent.push([path, o]); return { id: 't_1', proof: { state: 'held' } } } })); assert.equal((await club.tellClub({ minutes: 0 })).ok, false); assert.equal((await club.tellClub({ minutes: 301 })).ok, false); assert.equal(sent.length, 0)
  const r = await club.tellClub({ minutes: 45, text: ' two sets ' }); assert.deepEqual([r.ok, r.state], [true, 'held']); assert.equal(sent[0][0], '/v0/board/proofs'); assert.equal(sent[0][1].body.kind, 'padel'); assert.equal(sent[0][1].body.text, 'two sets')
})
test('a yes and a word go to the board, and only the yes is one', async () => {
  const sent = [], club = new Club(line(sample('padel'), { board: { reply: async (id, what) => { sent.push([id, what]) } } }))
  assert.equal((await club.approve('t_1')).ok, true); assert.equal((await club.word('t_1', 'Where was that?')).ok, true); assert.deepEqual(sent, [['t_1', { body: 'Well done!', approve: true }], ['t_1', { body: 'Where was that?' }]])
})
test('who plays together now: people and robots, and nobody when nobody does', () => {
  const link = line(sample('padel')), club = new Club(link), [a, b] = club.players.map(p => p.id), seen = []; delete link.feed.live?.courts; assert.deepEqual(club.courts, []); club.on('change', l => seen.push(...l))
  link.feed.live = { ...link.feed.live, courts: [{ id: 'open', seats: [a, a, b, null], score: [3, 1] }, { id: 'bet:m_1', seats: [null, null, b, null], score: [0, 0], waiting: true }] }; link.tell('feed', new Set(['live'])); assert.ok(seen.includes('courts'))
  const [open, bet] = club.courts; assert.deepEqual([open.people.map(p => p.id), open.seats[3], open.score, open.bet, open.waiting, open.mine], [[a, b], null, [3, 1], false, false, [a, b].includes(link.me)]); assert.deepEqual([bet.bet, bet.waiting, bet.people.map(p => p.id)], [true, true, [b]])
})
test('hands for one person: over the live line, and without it only counted', async () => {
  const link = line(sample('padel')), said = [], did = [], club = new Club(link), other = club.players.find(p => !p.me).id; link.act = async (type, fields) => { did.push([type, fields]); return { ok: true } }
  link.say = m => { said.push(m); return true }; assert.deepEqual(await club.cheer(other), { ok: true }); assert.deepEqual(said, [{ t: 'clap', target: other }]); assert.equal(did.length, 0)
  link.say = () => false; await club.cheer(other); assert.deepEqual(did, [['clap', { person: other }]])
})
