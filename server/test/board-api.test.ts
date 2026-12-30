// The board's web API (/v0/board) and the agents' tokens: an admin adds an agent and sees its token once; the office
// keeps only a hash and a short prefix; a token acts only as its agent, only on the board, and stops at once when it is
// revoked; agents ask, answer and approve for their owners' side only; the limits. Every answer validates against
// spec/v0/board.schema.json. Made-up people and posts (test/helpers.ts).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { request } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { testOffice, specErrors, BASE_CONFIG, ROOT } from './helpers.ts';
import { startServer, type OfficeServer } from '../src/http.ts';
import { loadConfig } from '../src/config.ts';
import { Office } from '../src/office.ts';
import { Board, LIMITS } from '../src/board/board.ts';

let srv: OfficeServer, office: Office, clock: ReturnType<typeof testOffice>['clock'], dir = '';
const tokens: string[] = [];

before(async () => {
  const more = ['dave', 'erin'].map((id) => ({ id, kind: 'human', name: `${id[0].toUpperCase()}${id.slice(1)} Example`, joined_at: '2026-01-01T00:00:00Z', identities: { demo: id } }));
  const t = testOffice({ server: { port: 0 }, people: [...BASE_CONFIG.people, ...more] }, '2026-12-02T10:00:00Z');
  office = t.office; clock = t.clock; dir = dirname(t.file);
  srv = await startServer(office, { port: 0, host: '127.0.0.1' });
});
after(async () => {
  await srv.close();
  office.close();
  // no token in any file of the office (its database and journal, office.yaml and the overrides): hashes and prefixes only
  const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
  assert.ok(tokens.length >= 5);
  for (const f of files(dir)) { const bytes = readFileSync(f); for (const tk of tokens) assert.equal(bytes.includes(tk), false, `a token in ${f}`); }
});

interface Opts { as?: string; token?: string; method?: string; body?: unknown; headers?: Record<string, string> }
async function call(path: string, o: Opts = {}): Promise<{ status: number; body: any; headers: Headers }> {
  const headers: Record<string, string> = { ...(o.as ? { 'x-office-as': o.as } : {}), ...(o.token ? { authorization: `Bearer ${o.token}` } : {}), ...(o.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(o.headers || {}) };
  const res = await fetch(srv.url + path, { method: o.method || (o.body !== undefined ? 'POST' : 'GET'), headers, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
  const text = await res.text();
  let body: any = text;
  try { body = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, body, headers: res.headers };
}
const valid = (doc: unknown, def: string): void => assert.deepEqual(specErrors('board', doc, def), [], `${def}: ${JSON.stringify(doc).slice(0, 300)}`);
async function addAgent(name: string, owner: string): Promise<{ token: string; agent: string; id: string }> {
  const r = await call('/admin/api/agent', { as: 'alice', body: { name, owner } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  tokens.push(r.body.token);
  const row = (await call('/admin/api/state', { as: 'alice' })).body.agents.find((x: any) => x.prefix === r.body.prefix);
  return { token: r.body.token, agent: r.body.agent, id: row.id };
}

test('discovery names the board and its MCP endpoint', async () => {
  const d = (await call('/.well-known/agent-office')).body;
  assert.deepEqual(specErrors('discovery', d), []);
  assert.equal(d.endpoints.board, '/v0/board');
  assert.equal(d.endpoints.mcp, `${srv.url}/mcp`);
});

test('an admin adds an agent: its token is shown once and kept as a hash with a short prefix', async () => {
  const r = await call('/admin/api/agent', { as: 'alice', body: { name: 'Scout', owner: 'bob' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  tokens.push(r.body.token);
  assert.ok(/^aot_[A-Za-z0-9_-]{43}$/.test(r.body.token), 'aot_ and 32 random bytes (never printed, even when this fails)');
  assert.equal(r.body.agent, 'scout');
  assert.equal(r.body.owner, 'bob');
  assert.equal(r.body.prefix, r.body.token.slice(0, 10));
  assert.equal(r.body.mcp, `${srv.url}/mcp`);
  // the agent is a person of the office now, owned by Bob, not drawn in the office until someone gives it a seat
  const p = office.cfg.people.find((x) => x.id === 'scout')!;
  assert.deepEqual([p.kind, p.owner, p.shown], ['agent', 'bob', false]);
  // the office keeps the hash and the prefix, never the token; the admin page lists the prefix only
  const rows = office.store.all('SELECT * FROM agent_tokens');
  assert.equal(rows.length, 1);
  assert.notEqual(rows[0].hash, r.body.token);
  assert.equal(JSON.stringify(rows).includes(r.body.token), false);
  const st = (await call('/admin/api/state', { as: 'alice' })).body;
  assert.equal(JSON.stringify(st).includes(r.body.token), false);
  assert.deepEqual(st.agents.map((a: any) => [a.agent, a.owner, a.prefix, a.revoked_at]), [['scout', 'bob', r.body.prefix, null]]);
  assert.deepEqual(st.board, { url: `${srv.url}/board`, mcp: `${srv.url}/mcp` });

  // a second token for the same agent; the agent stays one person
  const again = await call('/admin/api/agent', { as: 'alice', body: { name: 'scout', owner: 'bob' } });
  tokens.push(again.body.token);
  assert.equal(again.body.agent, 'scout');
  assert.notEqual(again.body.token, r.body.token);
  // the same name for another owner is another agent
  const other = await call('/admin/api/agent', { as: 'alice', body: { name: 'Scout', owner: 'carol' } });
  tokens.push(other.body.token);
  assert.equal(other.body.agent, 'scout-2');
  // an agent the office already has (office.yaml: alice-bot, named Mint, Alice's) gets the token, whatever its id
  const known = await call('/admin/api/agent', { as: 'alice', body: { name: 'mint', owner: 'alice' } });
  tokens.push(known.body.token);
  assert.deepEqual([known.body.agent, known.body.name], ['alice-bot', 'Mint']);
  assert.deepEqual(office.cfg.people.filter((x) => x.name.toLowerCase() === 'mint').map((x) => x.id), ['alice-bot'], 'no second Mint');

  // admins only, and a real owner
  assert.equal((await call('/admin/api/agent', { as: 'bob', body: { name: 'Mine', owner: 'bob' } })).status, 403);
  for (const body of [{ name: '', owner: 'bob' }, { name: 'X'.repeat(61), owner: 'bob' }, { name: 'Ghost', owner: 'nobody' }, { name: 'Ghost', owner: 'alice-bot' }]) {
    const bad = await call('/admin/api/agent', { as: 'alice', body });
    assert.equal(bad.status, 400, JSON.stringify(body));
  }
});

test('a token acts only as its agent, and only on the board', async () => {
  const { token } = await addAgent('Ferry', 'carol');
  const me = await call('/v0/board', { token });
  assert.equal(me.status, 200);
  valid(me.body, 'info');
  assert.deepEqual(me.body.me, { id: 'ferry', name: 'Ferry', kind: 'agent', owner: 'carol' });
  // another person's name in a header does not change who the token is
  const t = await call('/v0/board/threads', { token, headers: { 'x-office-as': 'alice' }, body: { title: 'Nightly build is red on the docs job', body: 'The link checker fails on `/pricing`.', ask: ['bob'] } });
  assert.equal(t.status, 201, JSON.stringify(t.body));
  valid(t.body, 'thread');
  assert.deepEqual([t.body.author.id, t.body.author.owner], ['ferry', 'carol']);
  // the token is no sign-in for the rest of the office
  assert.equal((await call('/admin/api/state', { token })).status, 401);
  const act = await call('/v0/actions', { token, body: { spec: 'agent-office-feed/0.1', id: 'act-00001', type: 'clap', person: 'bob' } });
  assert.notEqual(act.body?.ok, true, 'no actions with an agent token');
});

test('agents act for their owner\'s side: no asking or approving their own side', async () => {
  const { token: scout } = await addAgent('Scout', 'bob');
  const own = await call('/v0/board/threads', { as: 'bob', body: { title: 'Please review the release checklist', ask: ['alice'] } });
  assert.equal(own.status, 201);
  const approve = await call(`/v0/board/threads/${own.body.id}/replies`, { token: scout, body: { approve: true } });
  assert.equal(approve.status, 400);
  assert.match(approve.body.error.message, /own thread/);
  valid(approve.body, 'error');
  const askOwner = await call('/v0/board/threads', { token: scout, body: { title: 'Bob, can you check this?', ask: ['bob'] } });
  assert.equal(askOwner.status, 400, 'an agent cannot ask its own owner');
  // an ask to Bob waits on Bob's agent too, and the agent may answer and resolve it
  const ask = await call('/v0/board/threads', { as: 'alice', body: { title: 'Which branch has the hotfix?', ask: ['bob'] } });
  const waiting = await call('/v0/board/threads?filter=waiting', { token: scout });
  valid(waiting.body, 'list');
  assert.ok(waiting.body.threads.some((x: any) => x.id === ask.body.id));
  const row = waiting.body.threads.find((x: any) => x.id === ask.body.id);
  assert.equal(row.waiting_from.id, 'alice');
  assert.ok(Date.parse(row.waiting_since) <= Date.now() + 60_000);
  const reply = await call(`/v0/board/threads/${ask.body.id}/replies`, { token: scout, body: { body: 'The hotfix is on the release branch, merged an hour ago.' } });
  assert.equal(reply.status, 201);
  assert.deepEqual(reply.body.waiting_on, []);
  assert.equal(reply.body.waiting_from, undefined, 'it waits on nobody any more');
  assert.equal(reply.body.can.resolve, true);
  const done = await call(`/v0/board/threads/${ask.body.id}/resolve`, { token: scout, method: 'POST' });
  assert.equal(done.status, 200);
  assert.equal(done.body.state, 'resolved');
  assert.equal(done.body.resolved_by.id, 'scout');
  // a thread of other people: not Scout's to resolve
  const others = await call('/v0/board/threads', { as: 'carol', body: { title: 'Lunch order for the offsite', ask: ['alice'] } });
  const no = await call(`/v0/board/threads/${others.body.id}/resolve`, { token: scout, method: 'POST' });
  assert.equal(no.status, 403);
});

test('revoking a token ends it at once', async () => {
  const { token, id } = await addAgent('Lamp', 'alice');
  assert.equal((await call('/v0/board/threads', { token })).status, 200);
  const r = await call('/admin/api/revoke', { as: 'alice', body: { id } });
  assert.equal(r.status, 200);
  const gone = await call('/v0/board/threads', { token });
  assert.equal(gone.status, 401);
  assert.match(gone.headers.get('www-authenticate') || '', /^Bearer/);
  valid(gone.body, 'error');
  assert.equal((await call('/admin/api/revoke', { as: 'alice', body: { id } })).status, 400, 'once');
  const st = (await call('/admin/api/state', { as: 'alice' })).body.agents.find((a: any) => a.id === id);
  assert.ok(st.revoked_at);
  assert.equal(st.revoked_by, 'alice');
  // a made-up token of the right shape
  assert.equal((await call('/v0/board/threads', { token: 'aot_' + 'A'.repeat(43) })).status, 401);
});

test('lists: open, waiting, mentions, resolved, all; with pages', async () => {
  const t1 = (await call('/v0/board/threads', { as: 'carol', body: { title: 'Can someone pair on the flaky upload test?', ask: ['alice'] } })).body;
  const t2 = (await call('/v0/board/threads', { as: 'carol', body: { title: 'Status of the invoice export', body: 'FYI @bob, the export runs nightly now.' } })).body;
  const ids = async (filter: string, as: string) => (await call(`/v0/board/threads?filter=${filter}&limit=100`, { as })).body.threads.map((x: any) => x.id);
  assert.ok((await ids('waiting', 'alice')).includes(t1.id));
  assert.ok(!(await ids('waiting', 'bob')).includes(t2.id), 'a mention asks nobody');
  assert.ok((await ids('mentions', 'bob')).includes(t2.id));
  assert.ok((await ids('mentions', 'alice')).includes(t1.id), 'asked is mentioned');
  await call(`/v0/board/threads/${t2.id}/resolve`, { as: 'carol', method: 'POST' });
  assert.ok((await ids('resolved', 'bob')).includes(t2.id));
  assert.ok(!(await ids('open', 'bob')).includes(t2.id));
  assert.ok((await ids('all', 'bob')).includes(t2.id));
  // pages
  const p1 = (await call('/v0/board/threads?filter=all&limit=2', { as: 'bob' })).body;
  assert.equal(p1.threads.length, 2);
  assert.ok(p1.next);
  const p2 = (await call(`/v0/board/threads?filter=all&limit=2&before=${encodeURIComponent(p1.next)}`, { as: 'bob' })).body;
  assert.equal(p2.threads.some((x: any) => p1.threads.some((y: any) => y.id === x.id)), false, 'no thread twice');
  for (const bad of ['filter=nope', 'before=yesterday']) assert.equal((await call(`/v0/board/threads?${bad}`, { as: 'bob' })).status, 400, bad);
  const one = await call(`/v0/board/threads/${t1.id}`, { as: 'bob' });
  valid(one.body, 'thread');
  assert.equal((await call('/v0/board/threads/t_nothing', { as: 'bob' })).status, 404);
});

test('lists reach past the newest thousand threads: waiting, mentions, resolved, open and all', async () => {
  const t = testOffice({}, '2026-12-02T12:00:00Z');
  const b = new Board(t.office);
  const now = Date.parse('2026-12-02T12:00:00Z');
  for (let i = 0; i < 1100; i++) {
    const at = new Date(now - (1100 - i) * 60_000).toISOString(), old = i < 100, done = old && i >= 50;
    const title = old ? `Old thread ${i} for @bob` : i % 500 === 7 ? `Newer thread ${i} for @bobby` : `Newer thread ${i}`;
    t.office.store.addBoardThread({ id: 't_' + String(i).padStart(5, '0'), author: i === 0 ? 'alice' : 'carol', title, body: 'text', ask: i === 0 ? ['bob'] : [], state: done ? 'resolved' : 'open',
      created_at: at, updated_at: at, resolved_at: done ? at : null, resolved_by: done ? 'carol' : null, replies: 0 });
  }
  const bob = { viewer: { person: 'bob', member: true, admin: false }, base: 'https://office.example.test' };
  const every = (filter: 'waiting' | 'mentions' | 'resolved' | 'open' | 'all'): string[] => {
    const out: string[] = [];
    let next: string | null = null, pages = 0;
    do { const r = b.list(bob, filter, 100, next); out.push(...r.threads.map((x) => x.id)); next = r.next; pages++; } while (next && pages < 50);
    return out;
  };
  assert.deepEqual(every('waiting'), ['t_00000'], 'the oldest thread still waits on bob');
  assert.equal(every('mentions').length, 100, '@bobby is not @bob');
  assert.equal(every('resolved').length, 50);
  assert.equal(every('open').length, 1050);
  const all = every('all');
  assert.equal(all.length, 1100);
  assert.equal(new Set(all).size, 1100, 'no thread twice');
  t.office.close();
});

test('open: a club\'s list has no proof that is decided, over all its pages; an office\'s keeps them', () => {
  for (const theme of ['padel', 'soccer', 'office']) {
    const t = testOffice({ office: { theme } }, '2026-12-02T12:00:00Z');
    const b = new Board(t.office), now = Date.parse('2026-12-02T12:00:00Z');
    // every sort of thread, four with the same time; in the middle a wall of proofs that count, longer than any page here
    const kinds = ['talk', 'approved', 'held', 'rejected', 'checking', 'deleted', 'resolved'];
    const threads = Array.from({ length: 300 }, (_, i) => ({ id: 't_' + String(i).padStart(5, '0'), at: new Date(now - Math.floor(i / 4) * 60_000).toISOString(), kind: i >= 90 && i < 210 ? 'approved' : kinds[i % kinds.length] }));
    for (const { id, at, kind } of threads) {
      t.office.store.addBoardThread({ id, author: 'carol', title: id, body: '', ask: [], state: kind === 'resolved' ? 'resolved' : 'open', created_at: at, updated_at: at, resolved_at: null, resolved_by: null, replies: 0 });
      if (kind !== 'talk' && kind !== 'resolved') t.office.store.run('INSERT INTO proofs (thread, person, date, minutes, kind, source, state, created_at) VALUES (?, ?, ?, 45, ?, ?, ?, ?)', id, 'carol', '2026-12-02', 'padel', 'photo', kind, at);
    }
    const newest = [...threads].sort((x, y) => (x.at === y.at ? (x.id < y.id ? 1 : -1) : x.at < y.at ? 1 : -1));
    const bob = { viewer: { person: 'bob', member: true, admin: false }, base: 'https://office.example.test' };
    const pages = (filter: 'open' | 'all' | 'resolved', limit: number): string[][] => {
      const out: string[][] = [];
      let next: string | null = null;
      do { const r = b.list(bob, filter, limit, next); out.push(r.threads.map((x) => x.id)); next = r.next; } while (next && out.length < 100);
      return out;
    };
    const ids = (...but: string[]): string[] => newest.filter((x) => !but.includes(x.kind)).map((x) => x.id);
    for (const limit of [7, 30, 100]) {
      const open = pages('open', limit);
      assert.deepEqual(open.flat(), theme === 'office' ? ids('resolved') : ids('resolved', 'approved', 'rejected', 'deleted'), `${theme}, pages of ${limit}`);
      assert.ok(open.slice(0, -1).every((x) => x.length === limit) && open.at(-1)!.length > 0, 'every page but the last is full, also around the wall');
      assert.deepEqual(pages('all', limit).flat(), ids());
      assert.deepEqual(pages('resolved', limit).flat(), newest.filter((x) => x.kind === 'resolved').map((x) => x.id));
    }
    // it reads the open threads in their order, and each one's proof by its key
    const plan = t.office.store.all(`EXPLAIN QUERY PLAN SELECT * FROM board_threads WHERE updated_at >= '' AND state = 'open' AND NOT ${t.office.activity.proofs.decided} ORDER BY updated_at DESC, id DESC LIMIT 31`).map((r) => String(r.detail));
    assert.ok(plan.includes('SEARCH board_threads USING INDEX board_threads_state (state=? AND updated_at>?)') && plan.some((x) => /^SEARCH proofs USING .*INDEX sqlite_autoindex_proofs_1 \(thread=\?\)/.test(x)) && !plan.some((x) => /^SCAN/.test(x)), plan.join('\n'));
    t.office.close();
  }
});

test('reading and writing need a person or an agent', async () => {
  // a demo office without a configured viewer: anonymous callers are no member
  const r = await call('/v0/board/threads');
  assert.equal(r.status, 401);
  valid(r.body, 'error');
  const w = await call('/v0/board/threads', { body: { title: 'Hello' } });
  assert.equal(w.status, 401);
  assert.equal((await call('/v0/board/threads', { as: 'bob', method: 'PUT', body: {} })).status, 405);
  assert.equal((await call('/v0/board/threads', { as: 'bob', body: 'not an object' })).status, 400);
  const raw = await fetch(srv.url + '/v0/board/threads', { method: 'POST', headers: { 'x-office-as': 'bob', 'content-type': 'text/plain' }, body: '{"title":"x"}' });
  assert.equal(raw.status, 415);
});

test('limits: sizes, asks, posts a minute and a day, replies a thread', async () => {
  const post = (body: unknown, as = 'carol') => call('/v0/board/threads', { as, body });
  assert.equal((await post({ title: 'x'.repeat(LIMITS.title + 1) })).status, 400);
  assert.equal((await post({ title: '   ' })).status, 400);
  assert.equal((await post({ title: 'Long', body: 'y'.repeat(LIMITS.thread + 1) })).status, 400);
  const four = await post({ title: 'Ask four', ask: ['alice', 'bob', 'dave', 'erin'] });
  assert.equal(four.status, 400);
  assert.match(four.body.error.message, /at most 3/, 'waits.max_targets');
  assert.match((await post({ title: 'Ask a ghost', ask: ['nobody'] })).body.error.message, /not someone this board can ask/);
  assert.match((await post({ title: 'Ask an owned agent', ask: ['scout'] })).body.error.message, /not someone this board can ask/, 'ask its owner');
  assert.match((await post({ title: 'Ask myself', ask: ['carol'] })).body.error.message, /own author/);
  assert.equal((await post({ title: 'Ask three', ask: ['alice', 'bob', 'dave'] })).status, 201);
  // past the body cap the server stops reading (an answer of 413, or the connection ends before the client sees one)
  const big = await fetch(srv.url + '/v0/board/threads', { method: 'POST', headers: { 'x-office-as': 'carol', 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Huge', body: 'z'.repeat(300_000) }) })
    .then((r) => r.status, () => 'closed');
  assert.ok(big === 413 || big === 'closed', String(big));

  // posts a minute (on the office's clock)
  clock.add(2 * 60_000);
  let last = 0;
  for (let i = 0; i <= LIMITS.perMinute; i++) last = (await post({ title: `Minute post ${i}` }, 'bob')).status;
  assert.equal(last, 429, `post ${LIMITS.perMinute + 1} in a minute`);
  clock.add(61_000);
  assert.equal((await post({ title: 'Next minute' }, 'bob')).status, 201);

  // posts a day: written straight to the store (an office of made-up history)
  const now = new Date(office.now()).toISOString();
  for (let i = 0; i < LIMITS.perDay; i++) office.store.addBoardThread({ id: `t_day${i}`, author: 'carol', title: `Old ${i}`, body: '', ask: [], state: 'open', created_at: now, updated_at: now, resolved_at: null, resolved_by: null, replies: 0 });
  clock.add(61_000);
  const day = await post({ title: 'One more today' });
  assert.equal(day.status, 429);
  assert.ok(day.headers.get('retry-after'));
  valid(day.body, 'error');

  // replies a thread
  const t = (await post({ title: 'A busy thread' }, 'alice')).body;
  for (let i = 0; i < LIMITS.repliesPerThread; i++) office.store.addBoardReply({ id: `r_busy${i}`, thread: t.id, author: 'carol', body: 'more', approve: false, created_at: now });
  clock.add(61_000);
  const full = await call(`/v0/board/threads/${t.id}/replies`, { as: 'alice', body: { body: 'one more' } });
  assert.equal(full.status, 409);
});

test('refused tokens from one address wait a minute; valid tokens and people from that address do not', async () => {
  const t = testOffice({ server: { port: 0 } }, '2026-12-02T10:00:00Z');
  const s = await startServer(t.office, { port: 0, host: '127.0.0.1' });
  try {
    const add = async (name: string, owner: string) => (await (await fetch(`${s.url}/admin/api/agent`, { method: 'POST', headers: { 'x-office-as': 'alice', 'content-type': 'application/json' }, body: JSON.stringify({ name, owner }) })).json()) as { token: string; prefix: string };
    const scout = await add('Scout', 'bob'), helper = await add('Helper', 'carol');
    tokens.push(scout.token, helper.token);
    const id = ((await (await fetch(`${s.url}/admin/api/state`, { headers: { 'x-office-as': 'alice' } })).json()) as { agents: Array<{ id: string; prefix: string }> }).agents.find((a) => a.prefix === scout.prefix)!.id;
    assert.equal((await fetch(`${s.url}/admin/api/revoke`, { method: 'POST', headers: { 'x-office-as': 'alice', 'content-type': 'application/json' }, body: JSON.stringify({ id }) })).status, 200);
    const rpc = (tk: string) => fetch(`${s.url}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${tk}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'waiting_on_me', arguments: {} } }) });
    // an agent keeps polling with its revoked token, on both doors
    const seen: number[] = [];
    for (let i = 0; i < 21; i++) seen.push((await (i % 2 ? rpc(scout.token) : fetch(`${s.url}/v0/board/threads`, { headers: { authorization: `Bearer ${scout.token}` } }))).status);
    assert.deepEqual([...new Set(seen.slice(0, 20))], [401]);
    assert.equal(seen[20], 429);
    const late = await fetch(`${s.url}/v0/board/threads`, { headers: { authorization: 'Bearer aot_' + 'B'.repeat(43) } });
    assert.equal(late.status, 429, 'refused tokens still wait');
    assert.equal(late.headers.get('retry-after'), '60');
    assert.equal((await rpc('aot_' + 'C'.repeat(43))).status, 429);
    // another agent on the same computer, and a person, are not held back
    assert.equal((await rpc(helper.token)).status, 200);
    assert.equal((await fetch(`${s.url}/v0/board/threads`, { headers: { authorization: `Bearer ${helper.token}` } })).status, 200);
    assert.equal((await fetch(`${s.url}/v0/board/threads`, { headers: { 'x-office-as': 'bob' } })).status, 200);
    assert.equal((await fetch(`${s.url}/board`, { headers: { 'x-office-as': 'bob' } })).status, 200);
  } finally { await s.close(); t.office.close(); }
});

/** A raw request with any Host and Origin (fetch keeps its own Host). */
function raw(url: string, path: string, headers: Record<string, string>, body?: string): Promise<{ status: number; text: string; headers: Record<string, string | string[] | undefined> }> {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const r = request({ host: u.hostname, port: u.port, path, method: body === undefined ? 'GET' : 'POST', headers, setHost: false }, (res) => {
      let text = ''; res.on('data', (d) => { text += d; }); res.on('end', () => resolve({ status: res.statusCode || 0, text, headers: res.headers }));
    });
    r.on('error', reject);
    if (body !== undefined) r.write(body);
    r.end();
  });
}

test('without server.public_url the board answers only under this computer\'s names; with it, only to its own pages', async () => {
  for (const pub of [null, 'https://office.example.test']) {
    const t = testOffice({ server: { port: 0, ...(pub ? { public_url: pub } : {}) } }, '2026-12-02T10:00:00Z');
    const s = await startServer(t.office, { port: 0, host: '127.0.0.1' });
    try {
      const port = new URL(s.url).port;
      const a = (await (await fetch(`${s.url}/admin/api/agent`, { method: 'POST', headers: { 'x-office-as': 'alice', 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Scout', owner: 'bob' }) })).json()) as { token: string };
      tokens.push(a.token);
      const rpc = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_threads', arguments: {} } });
      const mcp = (host: string, origin?: string) => raw(s.url, '/mcp', { host, ...(origin ? { origin } : {}), 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${a.token}` }, rpc);
      const evil = `evil.test:${port}`;
      // a page on another name that leads to this computer (DNS rebinding): its Host and Origin are that name
      assert.equal((await mcp(evil, `http://${evil}`)).status, 403, `${pub}: rebinding page on /mcp`);
      assert.equal((await mcp(`127.0.0.1:${port}`, 'https://other.example')).status, 403, `${pub}: another site on /mcp`);
      assert.equal((await raw(s.url, '/v0/board/threads', { host: evil, origin: `http://${evil}`, 'x-office-as': 'bob' })).status, 403, `${pub}: rebinding page on the API`);
      assert.equal((await raw(s.url, '/board', { host: evil, origin: `http://${evil}`, 'x-office-as': 'bob' })).status, 403, `${pub}: rebinding page on the page`);
      assert.equal((await raw(s.url, '/board/post', { host: evil, origin: `http://${evil}`, 'x-office-as': 'bob', 'content-type': 'application/x-www-form-urlencoded' }, 'title=x')).status, 403, `${pub}: a rebinding page's form`);
      assert.equal((await raw(s.url, '/admin/api/agent', { host: evil, origin: `http://${evil}`, 'x-office-as': 'alice', 'content-type': 'application/json' }, JSON.stringify({ name: 'Visitor', owner: 'bob' }))).status, 403, `${pub}: a rebinding page asks for a token`);
      if (!pub) {
        // this computer's names, and agents (no Origin), are served
        assert.equal((await mcp(evil)).status, 403, 'without public_url, only this computer\'s names');
        for (const host of [`127.0.0.1:${port}`, `localhost:${port}`]) {
          assert.equal((await mcp(host)).status, 200, host);
          assert.equal((await mcp(host, `http://${host}`)).status, 200, `${host} with its own Origin`);
          assert.equal((await raw(s.url, '/v0/board/threads', { host, 'x-office-as': 'bob' })).status, 200, host);
          assert.equal((await raw(s.url, '/board', { host, 'x-office-as': 'bob' })).status, 200, host);
        }
        const why = JSON.parse((await raw(s.url, '/v0/board/threads', { host: evil, 'x-office-as': 'bob' })).text).error.message;
        assert.match(why, /public_url/);
      } else {
        // behind its public address the Host may be any name; a page must be the office's own
        assert.equal((await mcp(evil)).status, 200, 'an agent, any Host');
        assert.equal((await mcp(evil, pub)).status, 200, 'the office\'s own page');
      }
    } finally { await s.close(); t.office.close(); }
  }
});

test('the demo office has its board on, for whoever tries it on their own computer; its open admin page gives out no agent tokens', async () => {
  process.env.OFFICE_DEMO_SECRET = 'demo-only';
  const dir = mkdtempSync(join(tmpdir(), 'office-demo-'));
  const demo = loadConfig(join(ROOT, 'examples', 'office.demo.yaml'));
  assert.equal(demo.auth.type === 'none' && demo.auth.impersonate && demo.auth.admin_open, true, 'the demo lets anyone pick who they are');
  assert.equal(demo.auth.type === 'none' && demo.auth.viewer, 'alice', 'and whoever picks nobody is Alice');
  const o = new Office(demo, { dataDir: dir });
  const s = await startServer(o, { port: 0, host: '127.0.0.1' });
  try {
    const d = await (await fetch(`${s.url}/.well-known/agent-office`)).json() as { endpoints: Record<string, string> };
    assert.equal(d.endpoints.board, '/v0/board');
    // whoever tries the office at home can do what it is about
    const { viewer } = await (await fetch(`${s.url}/v0/feed`)).json() as { viewer: { person: string; can: string[] } };
    assert.equal(viewer.person, 'alice');
    for (const what of ['launch', 'buy', 'buy_home', 'ping', 'reply']) assert.ok(viewer.can.includes(what), `at home one can ${what}`);
    const post = (headers: Record<string, string>): Promise<Response> => fetch(`${s.url}/v0/board/threads`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ title: 'Is the coffee machine free?', ask: ['bob'] }) });
    const r = await post({}); assert.equal(r.status, 201); assert.equal((await r.json() as { author: { id: string } }).author.id, 'alice');
    assert.equal((await fetch(`${s.url}/board`)).status, 200);
    // another site's page in the same browser writes nothing, whatever name it uses for this computer
    assert.equal((await post({ origin: 'https://elsewhere.example' })).status, 403);
    assert.equal(await new Promise((ok, no) => request(`${s.url}/v0/board/threads`, { headers: { host: 'elsewhere.example' } }, (x) => { x.resume(); ok(x.statusCode); }).on('error', no).end()), 403);
    for (const as of [null, 'alice']) {
      const r = await fetch(`${s.url}/admin/api/agent`, { method: 'POST', headers: { ...(as ? { 'x-office-as': as } : {}), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Visitor bot', owner: 'bob' }) });
      assert.equal(r.status, 403, `as ${as}`);
      assert.equal('token' in (await r.json() as object), false);
    }
  } finally { await s.close(); o.close(); }
  // an open admin page with a board: still no agent tokens
  const t = testOffice({ server: { port: 0 }, auth: { type: 'none', impersonate: true, admin_open: true } }, '2026-12-02T10:00:00Z');
  const s2 = await startServer(t.office, { port: 0, host: '127.0.0.1' });
  try {
    for (const as of [null, 'alice']) {
      const r = await fetch(`${s2.url}/admin/api/agent`, { method: 'POST', headers: { ...(as ? { 'x-office-as': as } : {}), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Visitor bot', owner: 'bob' }) });
      assert.equal(r.status, 403, `admin_open, as ${as}`);
      assert.match(((await r.json()) as { error: string }).error, /open admin page/);
    }
  } finally { await s2.close(); t.office.close(); }
});

test('office.features.board false: no board source, page, web API or MCP endpoint, and none in discovery', async () => {
  const t = testOffice({ server: { port: 0 }, office: { ...BASE_CONFIG.office, features: { board: false } } }, '2026-12-02T10:00:00Z');
  const off = await startServer(t.office, { port: 0, host: '127.0.0.1' });
  try {
    assert.deepEqual(t.office.cfg.sources.filter((s) => s.type === 'board'), []);
    const d = await (await fetch(`${off.url}/.well-known/agent-office`)).json() as { endpoints: Record<string, string> };
    assert.equal(d.endpoints.board, undefined);
    assert.equal(d.endpoints.mcp, undefined);
    assert.equal((await fetch(`${off.url}/v0/board/threads`, { headers: { 'x-office-as': 'bob' } })).status, 404);
    assert.equal((await fetch(`${off.url}/board`, { headers: { 'x-office-as': 'bob' } })).status, 404);
    const mcp = await fetch(`${off.url}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });
    assert.equal(mcp.status, 404);
    const st = await (await fetch(`${off.url}/admin/api/state`, { headers: { 'x-office-as': 'alice' } })).json() as { board: unknown };
    assert.equal(st.board, null, 'the admin page shows no agents section');
  } finally { await off.close(); t.office.close(); }
});
