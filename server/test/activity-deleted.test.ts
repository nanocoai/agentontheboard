// "Delete all my activity" and what stays of it (spec/docs/privacy.md, item 7; activity/deleted.ts): the ledger keeps
// what the activity paid, but nobody sees its lines one by one any more, in the feed (every viewer, the person too),
// in its activity numbers or on the admin page; the coins and the XP stay, and later activity shows as before. The
// Game Master's summary of a week the person deleted leaves them out, the AI's request too, and an older completion
// reply's event loses their line. Made-up people; the "AI service" is a small server in this file.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { testOffice, specErrors, BASE_CONFIG } from './helpers.ts';
import type { Office } from '../src/office.ts';
import { snapshot } from '../src/feed.ts';
import { adminState } from '../src/admin.ts';
import { startServer } from '../src/http.ts';
import { ACTIVITY_RULES, DELETED_RULE, deletedHistory, isDeletedLine } from '../src/activity/deleted.ts';
import { localDate, ms } from '../src/time.ts';
import { GAME_MASTER } from '../src/board/board.ts';
import { agentsOf, freeAgentId, takenIds } from '../src/board/agent-ids.ts';
import { WORLD_LIMITS, type SqlValue } from '../src/db/driver.ts';
import { log } from '../src/log.ts';

const hc = (date: string, active_minutes: number) => ({ date, active_minutes });
const ctx = (office: Office, person: string) => ({ office, viewer: { person, member: true, admin: person === 'alice' }, base: 'http://localhost', now: office.now() });
const feed = (office: Office, person: string): any => { const f = snapshot(ctx(office, person)) as any; assert.deepEqual(specErrors('feed', f), []); return f; };
/** A padel world (the sport rules: 1 XP a minute, a day is active from 20 minutes, 4 active days pay 50 XP). */
const world = () => testOffice({ office: { theme: 'padel' }, server: { port: 0 } }, '2026-12-08T10:00:00Z');
/** "Delete all my activity" as the apps send it. */
async function deleteAll(office: Office, person: string): Promise<void> {
  const srv = await startServer(office, { port: 0, host: '127.0.0.1' });
  try { assert.equal((await fetch(`${srv.url}/v0/activity`, { method: 'DELETE', headers: { 'x-office-as': person } })).status, 200); }
  finally { await srv.close(); }
}
const numbers = (s: any) => ({ xp: s.xp, coins: s.coins, level: s.level, earned: s.earned, gifts: s.gifts, spent: s.spent });
/** Words a line of the deleted activity had: its minutes, days, the weekly goal and the challenge. */
const WORDS = /Active \d+ min|Mon 7 Dec|Tue 8 Dec|Wed 9 Dec|Thu 10 Dec|Weekly goal|Challenge:/;

// ---- the stand-in AI service ----
let ai: Server, aiUrl = '';
const asked: any[] = [];
/** While set, the stand-in answers once it resolves: the summary's text is on its way until then. */
let held: Promise<void> | null = null;
before(async () => {
  ai = createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    // the weekly summary only (a world that plays matches asks for the commentary's colour too: not this file's)
    if (req.url !== '/v1/weekly-summary') { res.writeHead(404).end(); return; }
    asked.push(JSON.parse(raw));
    if (held) await held;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ text: 'Bob had 40 active minutes this week, a fine start.' }));
  });
  await new Promise<void>((r) => ai.listen(0, '127.0.0.1', () => r()));
  aiUrl = `http://127.0.0.1:${(ai.address() as AddressInfo).port}`;
});
after(() => { ai.closeAllConnections(); ai.close(); });

test('after "Delete all my activity" nobody sees what the activity paid line by line; its coins and XP stay; later activity shows as before', async () => {
  const { office, clock } = world();
  office.tick();
  // Thursday morning: four active days (the weekly goal) and this week's first challenge
  clock.set('2026-12-10T08:00:00Z');
  office.activity.save('alice', 'health_connect', [hc('2026-12-07', 60), hc('2026-12-08', 45), hc('2026-12-09', 50), hc('2026-12-10', 30)]);
  office.tick();
  const paid = office.store.all('SELECT rule, xp, coins, text FROM ledger WHERE person = ? ORDER BY seq', 'alice').filter((r) => ACTIVITY_RULES.has(String(r.rule)));
  const xp = paid.reduce((n, r) => n + Number(r.xp), 0), coins = paid.reduce((n, r) => n + Number(r.coins), 0);
  assert.equal(xp, 60 + 45 + 50 + 30 + 50, 'four days and the weekly goal');
  assert.ok(coins > 0 && paid.some((r) => r.rule === 'gm_challenge'), 'a challenge paid coins');
  const was = feed(office, 'bob');
  assert.match(JSON.stringify(was.scores.alice.history), /Active 60 min, Mon 7 Dec/);
  assert.equal(was.activity.alice.today.xp, 30);
  assert.equal(was.activity.alice.week.bonus, true);
  assert.deepEqual([was.scores.alice.stats.minutes, was.scores.alice.stats.active_days], [155, 3], 'the match stats read the days before today');

  // a minute later (the match stats are kept for 10 minutes)
  clock.set('2026-12-10T08:01:00Z');
  await deleteAll(office, 'alice');
  for (const viewer of ['alice', 'bob', 'carol']) {
    const f = feed(office, viewer), s = f.scores.alice;
    assert.deepEqual(numbers(s), numbers(was.scores.alice), `${viewer}: the coins and the XP stay`);
    assert.ok(!s.history.some((h: any) => ACTIVITY_RULES.has(h.rule)), `${viewer}: no line of the deleted activity`);
    assert.deepEqual(s.history.filter((h: any) => h.rule === DELETED_RULE), [
      { at: '2026-12-10T00:00:00Z', rule: DELETED_RULE, xp, text: 'Points from deleted activity' },
      { at: '2026-12-10T00:00:00Z', rule: DELETED_RULE, coins, text: 'Coins from deleted activity' },
    ], `${viewer}: one line for the points, one for the coins, on the day of the delete`);
    assert.doesNotMatch(JSON.stringify(s), WORDS, viewer);
    assert.deepEqual(f.activity.alice.today, { date: '2026-12-10', minutes: 0, counted: 0, active: false, xp: 0 }, `${viewer}: today's numbers`);
    assert.equal(f.activity.alice.week.bonus, false, `${viewer}: the week's bonus`);
    assert.deepEqual([s.stats.minutes, s.stats.active_days], [0, 0], `${viewer}: the match stats, at once`);
    assert.ok(!f.game_master.challenges.some((x: any) => x.done.includes('alice')), `${viewer}: done nowhere`);
  }
  // the admin's list of recent ledger lines leaves them out; the ledger itself keeps them
  const admin = adminState(office, { person: 'alice', member: true, admin: true }) as { ledger: Array<{ person: string; rule: string; text: string }> };
  assert.ok(!admin.ledger.some((l) => l.person === 'alice' && ACTIVITY_RULES.has(l.rule)));
  assert.doesNotMatch(JSON.stringify(admin.ledger), WORDS);
  assert.equal(Number(office.store.get('SELECT COUNT(*) AS n FROM ledger WHERE person = ?', 'alice')!.n), office.store.ledgerOf('alice').length);

  // Friday: a new day shows as before; the same days sent again pay nothing twice
  clock.set('2026-12-11T20:00:00Z');
  office.activity.save('alice', 'health_connect', [hc('2026-12-09', 50), hc('2026-12-11', 70)]);
  office.tick();
  const f = feed(office, 'bob'), s = f.scores.alice;
  assert.equal(s.xp, was.scores.alice.xp + 70);
  assert.deepEqual(s.history.filter((h: any) => h.rule === 'sport_day').map((h: any) => [h.xp, h.text]), [[70, 'Active 70 min, Fri 11 Dec']]);
  assert.equal(s.history.filter((h: any) => h.rule === DELETED_RULE).length, 2);
  assert.equal(f.activity.alice.today.xp, 70);
  assert.ok((adminState(office, { person: 'alice', member: true, admin: true }) as any).ledger.some((l: any) => l.text === 'Active 70 min, Fri 11 Dec'));

  // a second delete takes that day in too
  clock.set('2026-12-12T09:00:00Z');
  await deleteAll(office, 'alice');
  const again = feed(office, 'carol').scores.alice;
  assert.ok(!again.history.some((h: any) => ACTIVITY_RULES.has(h.rule)));
  assert.deepEqual(again.history.filter((h: any) => h.rule === DELETED_RULE).map((h: any) => [h.at, h.xp ?? 0, h.coins ?? 0]),
    [['2026-12-12T00:00:00Z', xp + 70, 0], ['2026-12-12T00:00:00Z', 0, coins]]);
  assert.equal(again.xp, s.xp);
  office.close();
});

test('activity sent after the delete shows at once, on the day of the delete too, and the same second too', async () => {
  const { office, clock } = world();
  office.tick();
  clock.set('2026-12-10T08:00:00Z');
  office.activity.save('alice', 'health_connect', [hc('2026-12-07', 60), hc('2026-12-08', 45), hc('2026-12-09', 50), hc('2026-12-10', 30)]);
  office.tick();
  clock.set('2026-12-10T08:01:00Z');
  await deleteAll(office, 'alice');
  assert.deepEqual({ ...office.store.get('SELECT date, at FROM activity_deletes WHERE person = ?', 'alice') }, { date: '2026-12-10', at: '2026-12-10T08:01:00Z' });
  // in the same second the phone sends a new session of yesterday's: it is new activity (the ledger's place tells)
  office.activity.save('alice', 'health_connect', [hc('2026-12-09', 75)]);
  // at 18:00 today's 60 minutes (30 of them were paid before the delete: the day pays the rest)
  clock.set('2026-12-10T18:00:00Z');
  office.activity.save('alice', 'health_connect', [hc('2026-12-10', 60)]);
  office.tick();
  for (const viewer of ['alice', 'bob']) {
    const f = feed(office, viewer), h = f.scores.alice.history;
    assert.deepEqual(h.filter((x: any) => x.rule === 'sport_day').map((x: any) => [x.xp, x.text]), [[30, 'Active 60 min, Thu 10 Dec'], [25, 'Active 75 min, Wed 9 Dec']], viewer);
    assert.deepEqual(h.filter((x: any) => x.rule === DELETED_RULE).map((x: any) => x.text), ['Points from deleted activity', 'Coins from deleted activity'], viewer);
    assert.deepEqual(f.activity.alice.today, { date: '2026-12-10', minutes: 60, counted: 60, active: true, xp: 30 }, `${viewer}: today shows what it paid since the delete`);
  }
  const admin = (adminState(office, { person: 'alice', member: true, admin: true }) as any).ledger.filter((l: any) => l.person === 'alice').map((l: any) => l.text);
  assert.deepEqual(admin, ['Active 60 min, Thu 10 Dec', 'Active 75 min, Wed 9 Dec']);
  office.close();
});

test('a deleted proof keeps nothing of the activity: not its thread, its author\'s replies, its list entry, its page, its events or the board\'s tools', async () => {
  const { office, clock } = world();
  office.tick();
  const srv = await startServer(office, { port: 0, host: '127.0.0.1' });
  try {
    const call = async (path: string, as: string, body?: unknown, method?: string): Promise<{ status: number; body: any; text: string }> => {
      const r = await fetch(srv.url + path, { method: method || (body ? 'POST' : 'GET'), headers: { 'x-office-as': as, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
      const text = await r.text();
      let json: any = null;
      try { json = JSON.parse(text); } catch { /* a page */ }
      return { status: r.status, body: json, text };
    };
    /** An agent's call of a board tool (MCP), with its token: the result as JSON text. */
    let n = 0;
    const tool = async (token: string, name: string, args: Record<string, unknown>): Promise<string> => {
      const r = await fetch(`${srv.url}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${token}`, 'mcp-protocol-version': '2025-06-18' },
        body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name, arguments: args } }) });
      const j = await r.json() as any;
      assert.ok(j.result && !j.result.isError, JSON.stringify(j));
      return JSON.stringify(j.result);
    };
    const agent = async (name: string, owner: string): Promise<string> => {
      const made = await fetch(`${srv.url}/admin/api/agent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-office-as': 'alice' }, body: JSON.stringify({ name, owner }) });
      assert.equal(made.status, 200);
      return ((await made.json()) as any).token;
    };
    const runner = await agent('Runner', 'bob');
    // Tuesday: Bob's proof without a photo, Carol approves it, Bob thanks her; the week after, another one, and Bob's
    // agent adds a word
    const old = await call('/v0/board/proofs', 'bob', { date: '2026-12-08', minutes: 75, kind: 'padel', text: 'Doubles at the club with my knee brace' });
    assert.equal(old.status, 201);
    assert.equal(old.body.title, '75 min of padel, Tue 8 Dec');
    clock.set('2026-12-08T10:30:00Z');
    assert.equal((await call(`/v0/board/threads/${old.body.id}/replies`, 'carol', { body: 'I saw it', approve: true })).status, 201);
    clock.set('2026-12-08T10:40:00Z');
    assert.equal((await call(`/v0/board/threads/${old.body.id}/replies`, 'bob', { body: 'Thanks! 75 minutes with my knee brace, a hard one.' })).status, 201);
    await office.syncAll();
    clock.set('2026-12-16T09:00:00Z');
    const recent = await call('/v0/board/proofs', 'bob', { date: '2026-12-16', minutes: 40, kind: 'running', text: 'Morning run by the river' });
    assert.equal(recent.status, 201);
    clock.set('2026-12-16T09:20:00Z');
    assert.equal((await call(`/v0/board/threads/${recent.body.id}/replies`, 'carol', { body: 'Nice one', approve: true })).status, 201);
    clock.set('2026-12-16T09:30:00Z');
    await tool(runner, 'reply', { thread_id: recent.body.id, body: 'Bob ran 40 minutes along the river this morning.' });
    await office.syncAll();
    const ids = [old.body.id, recent.body.id];
    const stored = () => office.store.all(`SELECT id, kind, subject, text FROM events WHERE ${ids.map(() => "json_extract(subject, '$.ref') = ?").join(' OR ')} ORDER BY id`, ...ids.map((id) => `board:${id}`))
      .map((r) => ({ kind: String(r.kind), title: JSON.parse(String(r.subject)).title, text: String(r.text) }));
    assert.match(JSON.stringify(stored()), /75 min of padel, Tue 8 Dec/);
    assert.match(JSON.stringify(stored()), /Answered 40 min of running/);
    assert.match(JSON.stringify(stored()), /knee brace, a hard one/);
    assert.match(JSON.stringify(stored()), /Bob ran 40 minutes/);

    // Thursday the 17th: Bob deletes all his activity; the first proof's events are older than the board's sync reads
    clock.set('2026-12-17T12:00:00Z');
    assert.equal((await call('/v0/activity', 'bob', undefined, 'DELETE')).status, 200);
    await office.syncAll();
    // what the proofs said (the posts keep their own times: a page shows when Bob posted, not the activity's day)
    const SAID = /75 min|knee brace|of padel|40 min|Morning run|of running/;
    for (const id of ids) {
      assert.deepEqual({ ...office.store.get('SELECT date, minutes, kind, approved_by, decided_at, reused, check_json, counted FROM proofs WHERE thread = ?', id) },
        { date: '2026-12-17', minutes: 0, kind: '', approved_by: null, decided_at: null, reused: null, check_json: null, counted: null });
      for (const viewer of ['carol', 'bob', 'alice']) {
        const t = await call(`/v0/board/threads/${id}`, viewer);
        assert.deepEqual(specErrors('board', t.body, 'thread'), []);
        assert.equal(t.body.title, 'Deleted activity', viewer);
        assert.equal(t.body.body, '', viewer);
        assert.deepEqual(t.body.proof, { person: 'bob', source: 'peer', state: 'deleted' }, viewer);
        assert.doesNotMatch(t.text, SAID, `${viewer}: the thread`);
        const page = await call(`/board/t/${id}`, viewer);
        assert.equal(page.status, 200);
        assert.doesNotMatch(page.text, SAID, `${viewer}: the thread's page`);
        assert.match(page.text, /Its author deleted their activity/);
        // the replies: Bob's own and his agent's lose their text; Carol's stay, with her "approved"
        assert.deepEqual(t.body.posts.map((x: any) => [x.author.id, x.body, x.approve]), id === old.body.id
          ? [['carol', 'I saw it', true], ['bob', '', false]]
          : [['carol', 'Nice one', true], [t.body.posts[1].author.id, '', false]], viewer);
        assert.match(page.text, /I saw it|Nice one/);
        assert.match(page.text, /Deleted with the activity\./);
      }
    }
    assert.equal(office.ids.people.get((await call(`/v0/board/threads/${recent.body.id}`, 'alice')).body.posts[1].author.id)?.owner, 'bob');
    for (const viewer of ['carol', 'bob', 'alice']) {
      const list = await call('/v0/board/threads?filter=all', viewer);
      assert.deepEqual(specErrors('board', list.body, 'list'), []);
      const mine = list.body.threads.filter((x: any) => ids.includes(x.id));
      assert.deepEqual(mine.map((x: any) => [x.title, x.proof]), [['Deleted activity', { state: 'deleted' }], ['Deleted activity', { state: 'deleted' }]], viewer);
      assert.doesNotMatch(list.text, SAID, `${viewer}: the list`);
      assert.doesNotMatch((await call('/board?filter=all', viewer)).text, SAID, `${viewer}: the list page`);
      assert.doesNotMatch(JSON.stringify(feed(office, viewer)), SAID, `${viewer}: the feed`);
    }
    // the stored events, the older thread's too: the title in each, the post's, the answer's and Bob's side's replies'
    // text
    const sorted = (x: unknown[]): string[] => x.map((e) => JSON.stringify(e)).sort();
    assert.deepEqual(sorted(stored()), sorted([
      ...[old, recent].flatMap(() => [
        { kind: 'answer', title: 'Deleted activity', text: 'Answered Deleted activity' },
        { kind: 'post', title: 'Deleted activity', text: 'Deleted activity' },
        { kind: 'reply', title: 'Deleted activity', text: '' },
      ]),
      { kind: 'reply', title: 'Deleted activity', text: 'I saw it' },
      { kind: 'reply', title: 'Deleted activity', text: 'Nice one' },
    ]));
    // the board's tools: an agent of Carol's reads the thread and the list
    const scout = await agent('Scout', 'carol');
    for (const id of ids) {
      const read = await tool(scout, 'read_thread', { thread_id: id });
      assert.match(read, /Deleted activity/);
      assert.doesNotMatch(read, SAID, 'read_thread');
    }
    assert.doesNotMatch(await tool(scout, 'list_threads', { filter: 'all' }), SAID, 'list_threads');
  } finally { await srv.close(); }
  office.close();
});

test('a removed agent\'s replies stay its owner\'s: they lose their text in the owner\'s delete; nobody new takes the id of one', async () => {
  const { office, clock } = world();
  office.tick();
  const srv = await startServer(office, { port: 0, host: '127.0.0.1' });
  try {
    const call = async (path: string, as: string, body?: unknown, method?: string): Promise<{ status: number; body: any }> => {
      const r = await fetch(srv.url + path, { method: method || (body ? 'POST' : 'GET'), headers: { 'x-office-as': as, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
      return { status: r.status, body: await r.json().catch(() => null) };
    };
    let n = 0;
    const reply = async (token: string, thread: string, body: string): Promise<void> => {
      const r = await fetch(`${srv.url}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${token}`, 'mcp-protocol-version': '2025-06-18' },
        body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name: 'reply', arguments: { thread_id: thread, body } } }) });
      const j = await r.json() as any;
      assert.ok(j.result && !j.result.isError, JSON.stringify(j));
    };
    const agent = async (name: string, owner: string): Promise<{ id: string; token: string }> => {
      const made = await call('/admin/api/agent', 'alice', { name, owner });
      assert.equal(made.status, 200);
      return { id: made.body.agent, token: made.body.token };
    };
    // Bob's proof; his agent "Runner" and Carol's agent "Helper" reply under it
    clock.set('2026-12-08T10:10:00Z');
    const proof = await call('/v0/board/proofs', 'bob', { date: '2026-12-08', minutes: 75, kind: 'padel', text: 'Doubles' });
    assert.equal(proof.status, 201);
    const runner = await agent('Runner', 'bob'), helper = await agent('Helper', 'carol');
    assert.deepEqual([runner.id, helper.id], ['runner', 'helper']);
    clock.set('2026-12-08T10:20:00Z');
    await reply(runner.token, proof.body.id, 'Bob played 75 minutes of padel.');
    clock.set('2026-12-08T10:21:00Z');
    await reply(helper.token, proof.body.id, 'Carol says well played.');
    await office.syncAll();
    // an admin removes both agents: the overrides keep whose they were (and nothing more, no time)
    for (const id of [runner.id, helper.id]) assert.equal((await call('/admin/api/remove', 'alice', { person: id })).status, 200);
    assert.deepEqual(office.overrides().removed_agents, [{ id: 'runner', owner: 'bob' }, { id: 'helper', owner: 'carol' }]);
    assert.equal(office.ids.people.has('helper'), false);
    // a new agent never takes the id of an agent that wrote on the board, nor of a removed one: Bob's "Helper", and a
    // "Runner" of Bob's again
    assert.equal((await agent('Helper', 'bob')).id, 'helper-2');
    assert.equal((await agent('Runner', 'bob')).id, 'runner-2');
    // nor does a new member who signs in with a removed agent's name: what they write stays their own
    const member = office.addMember({ login: 'runner', id: 4242, name: 'Runner', avatar_url: null });
    assert.equal(member, 'runner-3');
    assert.equal(office.addSignedIn('oidc', 'sub-helper', 'Helper'), 'helper-3');
    clock.set('2026-12-09T12:00:00Z');
    assert.equal((await call(`/v0/board/threads/${proof.body.id}/replies`, member, { body: 'Nice doubles, Bob!' })).status, 201);
    await office.syncAll();
    // Bob deletes all his activity: his removed agent's reply loses its text; Carol's agent's and the member's stay
    clock.set('2026-12-10T12:00:00Z');
    assert.equal((await call('/v0/activity', 'bob', undefined, 'DELETE')).status, 200);
    await office.syncAll();
    const t = await call(`/v0/board/threads/${proof.body.id}`, 'alice');
    assert.deepEqual(t.body.posts.map((x: any) => [x.author.id, x.body]), [['runner', ''], ['helper', 'Carol says well played.'], ['runner-3', 'Nice doubles, Bob!']]);
    const events = office.store.all("SELECT actor, text FROM events WHERE kind = 'reply' AND json_extract(subject, '$.ref') = ? ORDER BY actor", `board:${proof.body.id}`);
    assert.deepEqual(events.map((e) => [e.actor, e.text]), [['helper', 'Carol says well played.'], ['runner', ''], ['runner-3', 'Nice doubles, Bob!']]);
    // and the record no longer names Bob: his agents are the ones he has now, and Runner's id stays taken
    assert.deepEqual(office.overrides().removed_agents, [{ id: 'runner' }, { id: 'helper', owner: 'carol' }]);
    assert.deepEqual(agentsOf(office, 'bob').sort(), ['helper-2', 'runner-2']);
    assert.equal(takenIds(office).has('runner'), true);
    assert.equal(freeAgentId(office, 'runner'), 'runner-4');
    // and a new agent never takes a person's name: "Runner" is the member's now
    assert.deepEqual(await call('/admin/api/agent', 'alice', { name: 'Runner', owner: 'carol' }), { status: 400, body: { ok: false, error: 'That is the name of a person in this world. Give the agent another name.' } });
  } finally { await srv.close(); }
  office.close();
});

test('a delete with more than 100 of each: 120 agents and 150 of their replies under one proof, at most 100 values a statement', async () => {
  const { office, clock } = world();
  office.tick();
  const srv = await startServer(office, { port: 0, host: '127.0.0.1' });
  const S = office.store, all = S.all, get = S.get, run = S.run;
  try {
    clock.set('2026-12-08T10:10:00Z');
    const posted = await fetch(`${srv.url}/v0/board/proofs`, { method: 'POST', headers: { 'x-office-as': 'bob', 'content-type': 'application/json' }, body: JSON.stringify({ date: '2026-12-08', minutes: 75, kind: 'padel', text: 'Doubles' }) });
    assert.equal(posted.status, 201);
    const thread = String(((await posted.json()) as { id: string }).id);
    // Bob's side: him and 120 agents (written once, as the admin page writes each). The delete lists his side next to
    // the thread's id, 99 a statement
    const bots = Array.from({ length: 120 }, (_, i) => `bot-${i}`), ov = office.overrides();
    ov.people = [...(ov.people || []), ...bots.map((id, i) => ({ id, kind: 'agent' as const, name: `Bot ${i}`, owner: 'bob', shown: false, joined_at: '2026-12-08T10:15:00Z' }))];
    office.saveOverrides(ov);
    assert.equal(agentsOf(office, 'bob').length, 120);
    // 150 replies of his side under the proof, which lose their text 100 a statement; Carol's reply keeps its text
    clock.set('2026-12-08T10:20:00Z');
    for (let i = 0; i < 150; i++) S.addBoardReply({ id: `r_${i}`, thread, author: i % 3 ? bots[i % 120] : 'bob', body: `Reply ${i}`, approve: false, created_at: '2026-12-08T10:20:00Z' });
    S.addBoardReply({ id: 'r_carol', thread, author: 'carol', body: 'Well played, Bob.', approve: false, created_at: '2026-12-08T10:21:00Z' });
    // the values each statement binds: a world's SQL takes 100 (on Node 24 the test office applies that limit too; on
    // Node 22, which cannot, this count stands in for it)
    let most = 0;
    S.all = (sql: string, ...p: SqlValue[]) => { most = Math.max(most, p.length); return all.call(S, sql, ...p); };
    S.get = (sql: string, ...p: SqlValue[]) => { most = Math.max(most, p.length); return get.call(S, sql, ...p); };
    S.run = (sql: string, ...p: SqlValue[]) => { most = Math.max(most, p.length); return run.call(S, sql, ...p); };
    clock.set('2026-12-10T12:00:00Z');
    const del = await fetch(`${srv.url}/v0/activity`, { method: 'DELETE', headers: { 'x-office-as': 'bob' } });
    assert.equal(del.status, 200, await del.text());
    assert.ok(most <= WORLD_LIMITS.variableNumber, `a statement bound ${most} values`);
    const bodies = new Map(all.call(S, 'SELECT id, body FROM board_replies WHERE thread = ?', thread).map((r) => [String(r.id), String(r.body)]));
    assert.equal([...bodies.values()].filter((b) => b === '').length, 150, 'his side\'s replies lost their text');
    assert.equal(bodies.get('r_carol'), 'Well played, Bob.');
  } finally { S.all = all; S.get = get; S.run = run; await srv.close(); }
  office.close();
});

test('an owner who leaves the office is no removed agent\'s owner, and someone new with their login gets a new id; the ids stay taken; a hand edit stops no removal', async () => {
  const { office } = world();
  office.tick();
  const srv = await startServer(office, { port: 0, host: '127.0.0.1' });
  try {
    const post = async (path: string, body: unknown): Promise<{ status: number; body: any }> => {
      const r = await fetch(srv.url + path, { method: 'POST', headers: { 'x-office-as': 'alice', 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return { status: r.status, body: await r.json().catch(() => null) };
    };
    // Dana joins at her first sign-in; an admin gives her an agent, then removes it, then her
    assert.equal(office.addMember({ login: 'dana', id: 501, name: 'Dana', avatar_url: null }), 'dana');
    assert.equal((await post('/admin/api/agent', { name: 'Scout', owner: 'dana' })).body.agent, 'scout');
    assert.equal((await post('/admin/api/remove', { person: 'scout' })).status, 200);
    assert.deepEqual(office.overrides().removed_agents, [{ id: 'scout', owner: 'dana' }]);
    assert.equal((await post('/admin/api/remove', { person: 'dana' })).status, 200);
    assert.equal(office.ids.people.has('dana'), false);
    assert.deepEqual(office.overrides().removed_agents, [{ id: 'scout' }]);
    // someone new with her login never gets her id (test/person-ids.test.ts), nor an agent; the record names her no
    // more; nobody new takes Scout's id
    assert.equal(office.addMember({ login: 'dana', id: 502, name: 'Dana', avatar_url: null }), 'dana-2');
    assert.deepEqual(agentsOf(office, 'dana'), []);
    assert.deepEqual(agentsOf(office, 'dana-2'), []);
    assert.equal(office.addMember({ login: 'scout', id: 503, name: 'Scout', avatar_url: null }), 'scout-2');
    assert.equal(freeAgentId(office, 'scout'), 'scout-3');
    // a hand-edited record that is not a list stops no removal: it is a list again after it
    office.saveOverrides({ ...office.overrides(), removed_agents: { scout: 'dana' } as any });
    const relay = await post('/admin/api/agent', { name: 'Relay', owner: 'alice' });
    assert.equal(relay.body.agent, 'relay');
    assert.equal((await post('/admin/api/remove', { person: 'relay' })).status, 200);
    assert.deepEqual(office.overrides().removed_agents, [{ id: 'relay', owner: 'alice' }]);
    // nor do entries that are not ones; an older entry's removed_at goes at the next write
    office.saveOverrides({ ...office.overrides(), removed_agents: [null, 'x', { id: 5 }, { id: 'old', owner: 'bob', removed_at: '2026-12-01T10:00:00Z' }, { id: 'relay', owner: 'alice' }] as any });
    const relay2 = await post('/admin/api/agent', { name: 'Relay', owner: 'carol' });
    assert.equal(relay2.body.agent, 'relay-2');
    assert.equal((await post('/admin/api/remove', { person: 'relay-2' })).status, 200);
    assert.deepEqual(office.overrides().removed_agents, [{ id: 'old', owner: 'bob' }, { id: 'relay', owner: 'alice' }, { id: 'relay-2', owner: 'carol' }]);
  } finally { await srv.close(); }
  office.close();
});

test('nobody new takes the id of an agent that wrote on the board or had a token, though nothing else names it now', () => {
  const { office } = world();
  const at = '2026-12-08T09:00:00.000Z';
  // as agents an office dropped before it kept removed agents: one with a post, one with a reply, one with a revoked token
  office.store.run("INSERT INTO board_threads (id, author, title, body, state, created_at, updated_at) VALUES ('t_old', 'ghost', 'Hello', '', 'open', ?, ?)", at, at);
  office.store.run("INSERT INTO board_replies (id, thread, author, body, created_at) VALUES ('r_old', 't_old', 'echo', 'Hi', ?)", at);
  office.store.addAgentToken({ id: 'k_relic', agent: 'relic', prefix: 'aot_abcdef', created_at: at, created_by: 'alice', last_used_at: null, revoked_at: null, revoked_by: null }, 'f'.repeat(64));
  assert.equal(office.store.revokeAgentToken('k_relic', at, 'alice'), true);
  for (const id of ['ghost', 'echo', 'relic']) {
    assert.equal(office.ids.people.has(id), false, id);
    assert.equal(freeAgentId(office, id), `${id}-2`, id);
  }
  assert.equal(freeAgentId(office, 'fresh'), 'fresh');
  // a new member never takes the id of one that had a token
  assert.equal(takenIds(office).has('relic'), true);
  assert.equal(office.addMember({ login: 'relic', id: 601, name: 'Relic', avatar_url: null }), 'relic-2');
  office.close();
});

test('the lines of a delete: the activity rules\' lines paid up to it (the ledger\'s place, else its time, else its day)', () => {
  const mark = { date: '2026-12-10', at: '2026-12-10T08:01:00Z', seq: 40 };
  for (const rule of ['sport_day', 'sport_week', 'sport_month', 'gm_challenge']) {
    assert.equal(isDeletedLine({ rule, at: '2026-12-10T08:01:00Z', seq: 40 }, mark, 'UTC'), true, `${rule} the last line before the delete`);
    // a line paid in the same second, after the delete: the ledger's place tells
    assert.equal(isDeletedLine({ rule, at: '2026-12-10T08:01:00Z', seq: 41 }, mark, 'UTC'), false, `${rule} right after`);
    assert.equal(isDeletedLine({ rule, at: '2026-12-10T18:00:00Z', seq: 52 }, mark, 'UTC'), false, `${rule} later that day`);
    assert.equal(isDeletedLine({ rule, at: '2026-12-10T08:01:00Z', seq: 41 }, null, 'UTC'), false, `${rule} without a delete`);
    // without the line's place: the delete's time
    assert.equal(isDeletedLine({ rule, at: '2026-12-10T08:00:59Z' }, mark, 'UTC'), true, `${rule} by time`);
    assert.equal(isDeletedLine({ rule, at: '2026-12-10T08:01:01Z' }, mark, 'UTC'), false, `${rule} by time, after`);
  }
  for (const rule of ['match_play', 'match_win', 'hello', 'buy', 'merged', 'wait_penalty']) assert.equal(isDeletedLine({ rule, at: '2026-12-01T10:00:00Z', seq: 3 }, mark, 'UTC'), false, rule);
  // a delete an older store kept with its day only: the lines up to the end of that day, in the world's time zone
  const day = { date: '2026-12-10', at: null, seq: null };
  assert.equal(isDeletedLine({ rule: 'sport_day', at: '2026-12-10T20:00:00Z', seq: 60 }, day, 'UTC'), true);
  assert.equal(isDeletedLine({ rule: 'sport_day', at: '2026-12-11T00:00:00Z', seq: 61 }, day, 'UTC'), false);
  // 23:30 UTC on 10 Dec is already 11 Dec in Jerusalem
  assert.equal(isDeletedLine({ rule: 'sport_day', at: '2026-12-10T23:30:00Z' }, day, 'Asia/Jerusalem'), false);
  assert.equal(isDeletedLine({ rule: 'sport_day', at: '2026-12-10T23:30:00Z' }, day, 'UTC'), true);
});

test('the history lines of a delete start at its day\'s first minute, also where a clock change skips midnight (Santiago, Sunday 8 September 2030)', () => {
  // Chile's summer time began at that midnight: the Sunday started at 01:00 (04:00 UTC). Its midnight read as an hour
  // earlier would be Saturday 23:00 (03:00 UTC): the lines would show on the day before the delete.
  const tz = 'America/Santiago', lines = deletedHistory(40, 10, '2030-09-08', tz);
  assert.deepEqual(lines.map((l) => [l.at, l.rule, l.xp ?? l.coins]), [['2030-09-08T04:00:00Z', DELETED_RULE, 40], ['2030-09-08T04:00:00Z', DELETED_RULE, 10]]);
  assert.equal(localDate(ms(lines[0].at), tz), '2030-09-08');
  // a day with its midnight: at 00:00
  assert.deepEqual(deletedHistory(40, 0, '2030-09-07', tz).map((l) => l.at), ['2030-09-07T04:00:00Z']);
});

test('the summary of a week a player deleted leaves them out entirely, the AI\'s request too; a delete from before the week does not', async () => {
  const { office, clock } = world();
  office.gm.ai = { url: aiUrl, token: '' };
  office.tick();
  // Carol deleted her activity before this week began: what she sends this week counts
  office.store.run("INSERT INTO activity_deletes (person, date) VALUES ('carol', '2026-12-06')");
  clock.set('2026-12-09T20:00:00Z');
  office.activity.save('alice', 'health_connect', [hc('2026-12-07', 60), hc('2026-12-08', 45), hc('2026-12-09', 50)]);
  office.activity.save('bob', 'health_connect', [hc('2026-12-09', 40)]);
  office.activity.save('carol', 'health_connect', [hc('2026-12-09', 30)]);
  office.tick();
  assert.ok(office.store.ledgerOf('alice').some((e) => e.rule === 'gm_challenge'), 'Alice completed a challenge');
  clock.set('2026-12-10T12:00:00Z');
  await deleteAll(office, 'alice');
  asked.length = 0;
  clock.set('2026-12-14T09:00:00Z');
  office.tick();
  await office.gm.settled();
  assert.equal(asked.length, 1);
  assert.deepEqual(asked[0].facts.players.map((p: any) => [p.name, p.minutes, p.active_days, p.challenges]), [['Bob', 40, 1, 0], ['Carol', 30, 1, 0]]);
  assert.doesNotMatch(JSON.stringify(asked[0]), /Alice/);
  const row = office.gm.weekRow('2026-12-14')!, body = String(office.store.get('SELECT body FROM board_threads WHERE id = ?', row.thread)!.body);
  assert.equal(row.summary, 'ai');
  const [text, list] = body.split('\n\n'), facts = list.split('\n');
  assert.equal(text, 'Bob had 40 active minutes this week, a fine start.');
  assert.deepEqual(facts.slice(0, 3), ['**Last week (7–13 Dec)**', '- Player of the week: \u2068Bob\u2069 (40 active minutes)', '- Active minutes: \u2068Bob\u2069 40 (1 day), \u2068Carol\u2069 30 (1 day)']);
  // the two others, and nobody else (who of them is first hangs on Saturday's match)
  assert.match(facts[facts.length - 1], /^- Coins earned: \u2068(Bob|Carol)\u2069 \d+, \u2068(?!\1)(Bob|Carol)\u2069 \d+$/);
  assert.doesNotMatch(body, /Alice|155|190/);
  office.close();
});

test('a completion reply older than the board\'s week loses the person\'s line in its event too', async () => {
  const { office, clock } = world();
  office.tick();
  // Alice and Bob complete the same challenge in one check: one reply, Alice's line first
  clock.set('2026-12-09T20:00:00Z');
  office.activity.save('alice', 'health_connect', [hc('2026-12-07', 60), hc('2026-12-08', 45), hc('2026-12-09', 50)]);
  office.activity.save('bob', 'health_connect', [hc('2026-12-08', 70), hc('2026-12-09', 60)]);
  office.tick();
  await office.syncAll();
  const src = office.cfg.sources.find((x) => x.type === 'board')!.id;
  const reply = office.store.all('SELECT id, body FROM board_replies WHERE author = ?', GAME_MASTER.id).map((r) => ({ id: String(r.id), body: String(r.body) }))[0];
  assert.deepEqual(reply.body.split('\n').map((l) => l.split(' ')[0]), ['\u2068Alice\u2069', '\u2068Bob\u2069']);
  const event = () => office.store.event(`${src}:${reply.id}:reply`);
  assert.match(event()!.text!, /^\u2068Alice\u2069 completed Court time/);
  // nine days on, past the week the board's sync reads again
  clock.set('2026-12-18T21:00:00Z');
  office.tick();
  await office.syncAll();
  await deleteAll(office, 'alice');
  await office.syncAll();
  assert.equal(event()!.text, '\u2068Bob\u2069 completed Court time: 120 active minutes. +25 coins.');
  assert.ok(!office.store.allEvents().some((e) => e.source === src && /Alice/.test(e.text || '')), 'no event of the board names her');
  office.close();
});

/** The first word of each line of the Game Master's completion replies. */
const gmLines = (office: Office): string[][] => office.store.all('SELECT body FROM board_replies WHERE author = ? ORDER BY created_at, id', GAME_MASTER.id).map((r) => String(r.body).split('\n').map((l) => l.split(' ')[0]));

test('an id of 60 bytes deletes its activity under a world\'s SQL limits too: its completion lines go (no LIKE pattern holds the id)', async () => {
  const long = 'dana-' + 'x'.repeat(55);
  assert.equal(Buffer.byteLength(long), 60);
  const people = [...BASE_CONFIG.people, { id: long, kind: 'human', name: 'Dana Example', joined_at: '2026-01-01T00:00:00Z', identities: { demo: long } }];
  const { office, clock } = testOffice({ office: { theme: 'padel' }, server: { port: 0 }, people }, '2026-12-08T10:00:00Z');
  office.tick();
  // Dana and Bob complete the same challenge in one check: one reply for both
  clock.set('2026-12-09T20:00:00Z');
  office.activity.save(long, 'health_connect', [hc('2026-12-07', 60), hc('2026-12-08', 45), hc('2026-12-09', 50)]);
  office.activity.save('bob', 'health_connect', [hc('2026-12-08', 70), hc('2026-12-09', 60)]);
  office.tick();
  assert.deepEqual(gmLines(office), [['\u2068Bob\u2069', '\u2068Dana\u2069']]);
  await deleteAll(office, long);
  assert.deepEqual(gmLines(office), [['\u2068Bob\u2069']]);
  assert.equal(Number(office.store.get("SELECT COUNT(*) AS n FROM gm_replies WHERE instr(done, ?) > 0", JSON.stringify(long))!.n), 0);
  assert.equal(Number(office.store.get('SELECT COUNT(*) AS n FROM activity_days WHERE person = ?', long)!.n), 0);
  office.close();
});

test('"Delete all my activity" is all or nothing: when a part fails (the Game Master\'s, after its own changes), the days, the proofs, their photos and the posts all stay', async () => {
  const { office, clock } = world();
  office.tick();
  clock.set('2026-12-09T20:00:00Z');
  office.activity.save('alice', 'health_connect', [hc('2026-12-07', 60), hc('2026-12-08', 45), hc('2026-12-09', 50)]);
  office.activity.save('bob', 'health_connect', [hc('2026-12-08', 70), hc('2026-12-09', 60)]);
  office.tick();
  const srv = await startServer(office, { port: 0, host: '127.0.0.1' });
  try {
    const send = async (method: string, path: string, body?: unknown): Promise<{ status: number; body: any }> => {
      const r = await fetch(srv.url + path, { method, headers: { 'x-office-as': 'bob', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
      const text = await r.text();
      try { return { status: r.status, body: JSON.parse(text) }; } catch { return { status: r.status, body: text }; }
    };
    // Bob's proof, with its photo as an upload keeps it (a file, and its name on the proof)
    const proof = await send('POST', '/v0/board/proofs', { date: '2026-12-09', minutes: 60, kind: 'padel', text: 'Doubles at the club' });
    assert.equal(proof.status, 201);
    const file = `${proof.body.id}.jpg`;
    await office.runtime.photos.put(file, Buffer.from('the photo'));
    office.store.run("UPDATE proofs SET image = ?, mime = 'image/jpeg' WHERE thread = ?", file, proof.body.id);
    const state = () => ({
      days: Number(office.store.get('SELECT COUNT(*) AS n FROM activity_days WHERE person = ?', 'bob')!.n),
      proof: { ...office.store.get('SELECT state, image FROM proofs WHERE thread = ?', proof.body.id) },
      photo: existsSync(join(office.dataDir, 'proofs', file)),
      gm: gmLines(office),
    });
    const before = state();
    assert.deepEqual({ ...before, proof: before.proof.image }, { days: 2, proof: file, photo: true, gm: [['\u2068Alice\u2069', '\u2068Bob\u2069']] });
    // the Game Master's part fails after it took Bob's line out
    const forget = office.gm.forget.bind(office.gm);
    office.gm.forget = (person: string) => { forget(person); throw new Error('the Game Master failed'); };
    const logs: string[] = [];
    log.setSink((l) => logs.push(l));
    try { assert.equal((await send('DELETE', '/v0/activity')).status, 500); } finally { log.setSink(null); }
    assert.deepEqual(logs.map((l) => [JSON.parse(l).msg, JSON.parse(l).error]), [['request failed', 'the Game Master failed']]);
    assert.deepEqual(state(), before, 'nothing went');
    // again, when it works: all of it goes
    office.gm.forget = forget;
    const done = await send('DELETE', '/v0/activity');
    assert.equal(done.status, 200);
    assert.deepEqual(done.body, { deleted: { days: 2, photos: 1 } });
    assert.deepEqual(state(), { days: 0, proof: { state: 'deleted', image: null }, photo: false, gm: [['\u2068Alice\u2069']] });
  } finally { await srv.close(); }
  office.close();
});

test('a delete that fails leaves nothing behind in memory either: a summary that waits for the AI\'s text keeps the person, no log line says what went, no delete counts', async () => {
  // Alice's week (she completes a challenge: a reply names her) and a proof of hers; on Monday the summary waits for
  // the stand-in's text, which names Bob only
  const week = async () => {
    const { office, clock } = world();
    office.gm.ai = { url: aiUrl, token: '' };
    office.tick();
    clock.set('2026-12-09T20:00:00Z');
    office.activity.save('alice', 'health_connect', [hc('2026-12-07', 60), hc('2026-12-08', 45), hc('2026-12-09', 50)]);
    office.activity.save('bob', 'health_connect', [hc('2026-12-09', 40)]);
    office.store.run("INSERT INTO proofs (thread, person, date, minutes, kind, source, state, created_at) VALUES ('t_proofalice1', 'alice', '2026-12-09', 30, 'padel', 'photo', 'held', '2026-12-09T20:00:00Z')");
    office.tick();
    let release = (): void => {};
    held = new Promise<void>((r) => { release = r; });
    clock.set('2026-12-14T09:00:00Z');
    office.tick();
    assert.equal(office.gm.weekRow('2026-12-14'), null, 'the summary waits for its text');
    return { office, release };
  };
  /** Alice's "Delete all my activity" (the Game Master's part failing after its work, or not): the answer, the log. */
  const send = async (office: Office, fail: boolean): Promise<{ status: number; lines: string[] }> => {
    const forget = office.gm.forget.bind(office.gm), lines: string[] = [];
    if (fail) office.gm.forget = (person: string) => { forget(person); throw new Error('the Game Master failed'); };
    log.setLevel('info');
    log.setSink((l) => { if (/deleted|left the posts/.test(JSON.parse(l).msg)) lines.push(JSON.parse(l).msg); });
    const srv = await startServer(office, { port: 0, host: '127.0.0.1' });
    try { return { status: (await fetch(`${srv.url}/v0/activity`, { method: 'DELETE', headers: { 'x-office-as': 'alice' } })).status, lines }; }
    finally { await srv.close(); log.setSink(null); log.setLevel('error'); office.gm.forget = forget; }
  };
  const summary = async (o: { office: Office; release: () => void }) => {
    o.release();
    await o.office.gm.settled();
    const row = o.office.store.get("SELECT summary, facts, thread FROM gm_weeks WHERE week = '2026-12-14'")!;
    const body = String(o.office.store.get('SELECT body FROM board_threads WHERE id = ?', String(row.thread))!.body);
    return { summary: row.summary, players: (JSON.parse(String(row.facts)) as { players: Array<{ id: string }> }).players.map((p) => p.id), body };
  };
  try {
    // the delete fails: her activity stays, and so does she in the summary; no line says what went, no delete counts
    const one = await week();
    const deletes = one.office.activity.deletes;
    assert.deepEqual(await send(one.office, true), { status: 500, lines: [] });
    assert.equal(one.office.activity.deletes, deletes, 'no delete counts');
    assert.equal(Number(one.office.store.get("SELECT COUNT(*) AS n FROM activity_days WHERE person = 'alice'")!.n), 3);
    const kept = await summary(one);
    assert.deepEqual([kept.summary, kept.players], ['ai', ['alice', 'bob', 'carol']]);
    assert.match(kept.body, /^Bob had 40 active minutes this week, a fine start\.\n\n\*\*Last week \(7–13 Dec\)\*\*\n- Player of the week: \u2068Alice\u2069 \(155 active minutes\)/);
    one.office.close();
    // the delete is kept: the summary leaves her out, the lines say what went, the delete counts
    const two = await week();
    assert.deepEqual(await send(two.office, false), { status: 200, lines: ['proofs deleted', 'game master: a person left the posts', 'activity deleted'] });
    assert.equal(two.office.activity.deletes, deletes + 1);
    const gone = await summary(two);
    assert.deepEqual([gone.summary, gone.players], ['ai', ['bob', 'carol']]);
    assert.doesNotMatch(gone.body, /Alice|155/);
    two.office.close();
  } finally { held = null; }
});
