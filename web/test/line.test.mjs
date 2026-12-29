// SPDX-License-Identifier: Apache-2.0
// The line when things go wrong: an answer that gets lost, an old answer that comes late, a wait that two sources tell of.
// Everything here is made up; the line against a real server is in link.test.mjs.   node --test web/test/line.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { Link } from '../public/link/link.js'
import { Waits, threadOf } from '../public/link/waits.js'
const at = m => new Date(Date.now() - m * 60_000).toISOString(), P = (id, owner) => ({ id, name: id, kind: owner ? 'agent' : 'human', ...(owner && { owner }) })
const FEED = { cursor: '1.1', generated_at: at(0), viewer: { person: 'dora', roles: [], can: [] }, office: { features: {} }, people: [P('ada'), P('ben'), P('cleo'), P('dora'), P('finn'), P('ben-bot', 'ben'), P('dora-bot', 'dora')], waits: [], events: [], scores: { dora: { xp: 0, coins: 100 } } }
// an office that answers what `on` says: { 'POST /v0/actions': body => answer }. An answer may be a function that throws.
function office(on, feed = FEED) {
  const calls = [], say = (b, status = 200) => ({ status, ok: status < 400, json: async () => structuredClone(b) }), ways = { 'GET /.well-known/agent-office': () => ({ auth: { type: 'none' }, endpoints: { board: '/v0/board' } }), 'GET /v0/feed': () => feed, ...on }
  const fetch = async (url, { method = 'GET', body } = {}) => { const key = `${method} ${url}`; calls.push([key, body && JSON.parse(body)]); const f = ways[key] ?? ways[key.split('?')[0]]; if (!f) return say({ error: { code: 'not_found', message: 'no' } }, 404); const r = await f(body && JSON.parse(body), url); return r?.status ? r : say(r) }
  return { fetch, calls, say, count: key => calls.filter(c => c[0] === key).length }
}
const line = async o => { const l = new Link({ base: 'http://x', fetch: (u, q) => o.fetch(u.replace('http://x', ''), q), WebSocket: class { constructor() { this.readyState = 0 } close() {} send() {} } }); await l.discover(); await l.snapshot(); return l }
const broken = () => { throw new TypeError('Failed to fetch') }

test('a deed whose answer got lost counts once, also when it is pressed again', async () => {
  let lost = true; const paid = new Set(), o = office({ 'POST /v0/actions': b => { paid.add(b.id); if (lost) broken(); return { ok: true, coins: 90 } } }), l = await line(o)
  const r = await l.act('donate', { upgrade: 'x', coins: 10 }); assert.equal(r.ok, false); assert.equal(r.error.message, 'The office did not answer. Try again in a moment.'); assert.equal(paid.size, 1)
  lost = false; assert.equal((await l.act('donate', { upgrade: 'x', coins: 10 })).ok, true); assert.equal(paid.size, 1, 'the same id again')
  assert.equal((await l.act('donate', { upgrade: 'x', coins: 10 })).ok, true); assert.equal(paid.size, 2, 'after an answer it is a new deed')
})
test('a refusal is an answer: the next try is a new deed', async () => {
  const ids = [], o = office({ 'POST /v0/actions': b => { ids.push(b.id); return o.say({ error: { code: 'too_dear', message: 'Too dear.' } }, 409) } }), l = await line(o)
  assert.equal((await l.act('buy', { item: 'cap' })).error.message, 'Too dear.'); await l.act('buy', { item: 'cap' }); assert.equal(ids.length, 2); assert.notEqual(ids[0], ids[1])
})
test('a reply whose answer got lost is not posted twice', async () => {
  const posts = [], o = office({ 'POST /v0/board/threads/t_1234/replies': b => { posts.push({ id: `r${posts.length}`, author: { id: 'dora' }, body: b.body, created_at: at(0) }); broken() }, 'GET /v0/board/threads/t_1234': () => ({ id: 't_1234', posts }) }), l = await line(o)
  const t = await l.board.reply('t_1234', { body: 'Red,  please.' }); assert.equal(t.id, 't_1234'); assert.equal(posts.length, 1)
})
test('a reply that never arrived goes out again when it is pressed again, once', async () => {
  let down = true; const posts = [], o = office({ 'POST /v0/board/threads/t_1234/replies': b => { if (down) broken(); posts.push({ author: { id: 'dora' }, body: b.body, created_at: at(0) }); return { id: 't_1234', posts } }, 'GET /v0/board/threads/t_1234': () => { if (down) broken(); return { id: 't_1234', posts } } }), l = await line(o)
  await assert.rejects(l.board.reply('t_1234', { body: 'Red.' }), { message: 'The office did not answer. Try again in a moment.' }); down = false
  await l.board.reply('t_1234', { body: 'Red.' }); assert.equal(posts.length, 1); await l.board.reply('t_1234', { body: 'Red.' }); assert.equal(posts.length, 2, 'the same words a second time, on purpose')
})
test('an old answer never covers newer numbers', async () => {
  let go; const slow = new Promise(r => { go = r }), o = office({ 'GET /v0/feed': (_, url) => url.includes('since') ? slow.then(() => ({ cursor: '2.1', replace: { scores: { dora: { xp: 0, coins: 100 } } } })) : FEED }), l = await line(o)
  const p = l.poll(); l.take({ cursor: '3.1', replace: { scores: { dora: { xp: 0, coins: 40 } } } }); go(); await p; assert.equal(l.coins, 40); assert.equal(l.feed.cursor, '3.1')
})
// a line that the test holds in its hands, with a clock of its own. socks: the lines so far, the newest last. news: what the page heard
async function held(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: Date.now() }); let keys = 0; const socks = [], news = [], rest = () => new Promise(r => setImmediate(r))
  const o = office({ 'GET /.well-known/agent-office': () => ({ auth: { type: 'oidc' }, endpoints: {} }), 'POST /play/token': () => ({ access_token: `key ${++keys}`, expires_in: 600 }) }), l = new Link({ base: 'http://x', fetch: (u, q) => o.fetch(u.replace('http://x', ''), q), WebSocket: class {
    constructor() { this.readyState = 1; this.keys = []; socks.push(this) } close() {}
    send(s) { const m = JSON.parse(s); if (m.t === 'hello') this.keys.push(m.token); if (m.t === 'ping') this.onmessage({ data: '{"t":"pong"}' }) }
    welcome() { this.onopen(); this.onmessage({ data: '{"t":"welcome"}' }) } async end(code) { this.onclose({ code }); await rest() } } })
  for (const k of ['line', 'state']) l.on(k, w => news.push(`${k} ${w}`)); t.after(() => l.end('gone')); await l.open(); await rest(); socks[0].welcome()
  return { l, o, socks, heard: () => news.splice(0), last: () => socks.at(-1), pass: async s => { for (let n = 0; n < s * 10; n++) { t.mock.timers.tick(100); await rest() } } }
}
test('the end of a sign-in is no broken line: the next one begins at once, with a new sign-in', async t => {
  const h = await held(t); assert.deepEqual([h.heard(), h.last().keys], [['state live', 'line true'], ['key 1']])
  for (let n = 2; n < 5; n++) { await h.pass(600); await h.last().end(4401); assert.equal(h.socks.length, n, 'no wait'); h.last().welcome(); assert.deepEqual([h.heard(), h.last().keys, h.l.state], [['line false', 'line true'], [`key ${n}`], 'live'], 'the page hears it once each') }
  await h.pass(20); assert.equal(h.socks.length, 4, 'and nothing comes after it')
})
test('is the new sign-in refused too, or does a line end as soon as it is there, it waits', async t => {
  const h = await held(t); await h.pass(600); await h.last().end(4401); assert.equal(h.socks.length, 2); await h.last().end(4401); await h.pass(1.9); assert.equal(h.socks.length, 2); await h.pass(0.7); assert.equal(h.socks.length, 3, 'after two seconds'); assert.deepEqual(h.heard().filter(w => w.startsWith('line')), ['line true', 'line false'])
  h.last().welcome(); for (let n = 4; n < 7; n++) { await h.last().end(4401); await h.pass(0.9); assert.equal(h.socks.length, n - 1); await h.pass(0.5); assert.equal(h.socks.length, n); h.last().welcome() }
})
test('every other end is as it was: what breaks waits, too much waits long, and who is not in the club any more is told', async t => {
  const h = await held(t); await h.pass(60); await h.last().end(1006); await h.pass(0.9); assert.equal(h.socks.length, 1); await h.pass(0.5); assert.equal(h.socks.length, 2); h.last().welcome(); assert.equal(h.l.state, 'live')
  h.heard(); await h.pass(60); await h.last().end(1006); await h.pass(1.4); await h.last().end(1006); assert.deepEqual(h.heard().filter(w => w.startsWith('line')), ['line false'], 'a second try that fails is no second break'); await h.pass(2.6); assert.equal(h.socks.length, 4); h.last().welcome(); assert.equal(h.heard().at(-1), 'line true')
  await h.pass(60); await h.last().end(4429); await h.pass(29); assert.equal(h.socks.length, 4); await h.pass(10); assert.equal(h.socks.length, 5); h.last().welcome(); await h.pass(60); await h.last().end(4403); await h.pass(60); assert.deepEqual([h.socks.length, h.l.state], [5, 'forbidden'])
})
test('what waits for me: one thread and one person is one wait, two people are two', async () => {
  assert.equal(threadOf('board:t_abcd'), 't_abcd'); assert.equal(threadOf('tt_abcd'), 't_abcd'); assert.equal(threadOf('t_abcd'), 't_abcd'); assert.equal(threadOf('web#12'), null)
  const wait = (id, from, ref, m) => ({ id, from, to: ['dora'], since: at(m), kind: 'question', subject: { ref, title: 'Which colour?' }, penalty: { now: 3, cap: 20, clock_seconds: 1500, grace_seconds: 14400 } })
  const o = office({ 'GET /v0/board/threads': () => ({ threads: [{ id: 't_abcd', title: 'Which colour?', author: { id: 'ben' }, ask: [{ id: 'dora' }], waiting_on: [{ id: 'dora' }], waiting_from: { id: 'ben' }, waiting_since: at(25), created_at: at(25) }, { id: 't_mine', title: 'Lunch?', author: { id: 'dora' }, ask: [{ id: 'cleo' }], waiting_on: [{ id: 'dora' }], waiting_from: { id: 'cleo' }, waiting_since: at(5), created_at: at(90) }] }) },
    { ...FEED, waits: [wait('w1', 'ben-bot', 'board:t_abcd', 25), wait('w2', 'cleo', 'hub/1', 40), wait('w3', 'finn', 'hub/1', 30)] }), l = await line(o), w = new Waits(l); w.join(); await w.look()
  assert.deepEqual(w.mine.map(q => [q.id, q.from]), [['w2', 'cleo'], ['w3', 'finn'], ['t_abcd', 'ben'], ['t_mine', 'cleo']]); assert.equal(w.mine[2].cost.now, 3, 'the feed knows what it costs')
  l.board.reply = async () => ({ id: 't_abcd' }); l.boards.reply = l.board.reply; assert.equal((await w.answer('t_abcd', 'yes')).ok, true); assert.deepEqual(w.mine.map(q => q.id), ['w2', 'w3', 't_mine']); clearTimeout(w.wait)
})
test('a look at the board that is asked for during another one comes after it', async () => {
  let go, n = 0; const slow = new Promise(r => { go = r }), T = id => ({ id, title: id, author: { id: 'ben' }, ask: [{ id: 'dora' }], waiting_on: [{ id: 'dora' }], waiting_from: { id: 'ben' }, waiting_since: at(5), created_at: at(5) })
  const o = office({ 'GET /v0/board/threads': async () => { n++; if (n === 1) { await slow; return { threads: [T('t_first')] } } return { threads: [T('t_first'), T('t_later')] } } }), l = await line(o), w = new Waits(l)
  const p = w.look(); await w.look(); go(); await p; assert.equal(n, 1); assert.deepEqual(w.mine.map(q => q.id), ['t_first']); await new Promise(r => setTimeout(r, 900)); assert.equal(n, 2); assert.deepEqual(w.mine.map(q => q.id).sort(), ['t_first', 't_later']); clearTimeout(w.wait)
})
