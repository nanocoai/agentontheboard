// The admin page's changes of its people, where they are kept elsewhere (src/member-changes.ts reportChange and passOn;
// Runtime.members: a hosted world's hub): someone taken out, made an admin, no longer an admin, or let back in, each
// with the admin who made it. Each waits in order until the hub answers, and someone taken out is refused at every
// sign-in meanwhile, in plain words; the hub's answer says from when its sign-ins agree, that a newer decision of its
// own wins, or that its rules refuse it (the page lists those). A change the hub did not answer is tried again 30
// seconds later, then after waits that double, and the changes after it wait with it. The hub's rules hold on the page:
// the world's owner stays in and stays an admin, only the owner makes or ends an admin, another admin takes out players
// only, and the page asks the hub first (its admins of now) before another admin's change reaches it. And a change the
// hub tells that came before a newer decision changes nothing. Made-up people, accounts and keys.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { generateKeyPair, exportJWK, SignJWT, type CryptoKey } from 'jose';
import { testOffice } from './helpers.ts';
import { startServer, type OfficeServer } from '../src/http.ts';
import type { Office } from '../src/office.ts';
import { passOn, refusals, reportChange, reportRetry, waitingChanges, TAKEN_OUT, TELL_MS, type ReportAnswer, type ReportChange } from '../src/member-changes.ts';
import { adminEdit } from '../src/admin.ts';
import { agentsOf } from '../src/board/agent-ids.ts';
import { log } from '../src/log.ts';

const TUESDAY = '2026-12-08T10:00:00Z';
const ENDED = 'Your sign-in has ended. Sign in again.';

// ---- the hub as an identity provider: its keys, and its access tokens ----
let idp: Server, issuer = '', key: CryptoKey;
before(async () => {
  const kp = await generateKeyPair('RS256');
  key = kp.privateKey;
  const jwk = { ...(await exportJWK(kp.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  idp = createServer((req, res) => {
    if (req.url === '/.well-known/openid-configuration') { res.end(JSON.stringify({ issuer, jwks_uri: issuer + '/jwks' })); return; }
    if (req.url === '/jwks') { res.end(JSON.stringify({ keys: [jwk] })); return; }
    res.statusCode = 404; res.end();
  });
  await new Promise<void>((r) => idp.listen(0, '127.0.0.1', () => r()));
  issuer = `http://127.0.0.1:${(idp.address() as AddressInfo).port}`;
});
after(() => { idp.closeAllConnections(); idp.close(); });

/** An access token of the hub's for an account, made at `iat` (seconds; now when not given), with the admin role or
 *  not. */
function signIn(sub: string, o: { name?: string; admin?: boolean; iat?: number } = {}): Promise<string> {
  const iat = o.iat ?? Math.floor(Date.now() / 1000);
  return new SignJWT({ name: o.name ?? 'Someone Example', roles: o.admin ? ['admin'] : [] }).setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(issuer).setAudience('world').setSubject(sub).setIssuedAt(iat).setExpirationTime(iat + 600).sign(key);
}
/** A sign-in made two minutes ago (seconds). */
const old = (): number => Math.floor(Date.now() / 1000) - 120;
/** Waits into the next second: a token made then was made after anything kept until now. */
const nextSecond = (): Promise<void> => new Promise((r) => setTimeout(r, 1100 - (Date.now() % 1000)));

/** A world whose people its hub keeps: its owner is office.yaml's admin, and everyone else joins at their first
 *  sign-in. */
function hosted(): Office {
  const { office } = testOffice({
    office: { theme: 'padel' },
    people: [{ id: 'olga', kind: 'human', name: 'Olga Example', joined_at: '2026-01-01T00:00:00Z', identities: { oidc: 'acc-olga' } }],
    auth: { type: 'oidc', issuer, audience: 'world', client_id: 'world-app', person_claim: 'sub', match: 'oidc', add_members: true, admin_claim: 'roles', admin_values: ['admin'] },
    admins: ['olga'],
    server: { port: 0 },
  }, TUESDAY);
  office.activity.proofs.checker = null;
  return office;
}

/** The hub as the office reaches it (Runtime.members): what it was told (with the admin who made each change),
 *  whether it hears the page's changes, its answer, its list of the people taken out (null: it does not answer), and
 *  its admins (the owner's account by default). */
interface Hub { told: Array<[string, ReportChange, number, string]>; hears: boolean; answer: (subject: string, change: ReportChange, at: number) => unknown; removed: Array<{ subject: string; name: string; at: number }> | null; admins: string[] }
function withHub(office: Office, o: Partial<Hub> = {}): Hub {
  const h: Hub = { told: [], hears: true, answer: () => ({ status: 'done', at: Date.now() }), removed: [], admins: ['acc-olga'], ...o };
  office.runtime.members = {
    hears: () => h.hears,
    tell: async (subject, change, at, by) => { h.told.push([subject, change, at, by]); return h.answer(subject, change, at) as ReportAnswer; },
    people: async () => { if (h.removed === null) throw new Error('the hub is down'); return { removed: h.removed, admins: h.admins }; },
  };
  return h;
}

async function serving(office: Office, fn: (s: OfficeServer) => Promise<void>): Promise<void> {
  const s = await startServer(office, { port: 0, host: '127.0.0.1' });
  try { await fn(s); } finally { await s.close(); }
}
async function call(s: OfficeServer, path: string, token: string, body?: unknown): Promise<{ status: number; body: any }> {
  const res = await fetch(s.url + path, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let parsed: any = text;
  try { parsed = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, body: parsed };
}
/** Someone who joined at a sign-in: their person id. */
async function joined(s: OfficeServer, office: Office, account: string, name: string, admin = false): Promise<{ token: string; person: string }> {
  const token = await signIn(account, { name, admin, iat: old() });
  const r = await call(s, '/v0/feed', token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return { token, person: office.ids.resolve(`oidc:${account}`)! };
}
const waits = (office: Office) => waitingChanges(office).map((w) => [w.subject, w.change]);
/** A proof post of someone's on the board: its thread's id. */
async function proof(s: OfficeServer, token: string): Promise<string> {
  const r = await call(s, '/v0/board/proofs', token, { date: '2026-12-08', minutes: 45, kind: 'padel', text: 'Doubles' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return String(r.body.id);
}
/** An agent an admin adds for its owner: its id and token. */
async function agent(s: OfficeServer, admin: string, name: string, owner: string): Promise<{ id: string; token: string }> {
  const r = await call(s, '/admin/api/agent', admin, { name, owner });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return { id: String(r.body.agent), token: String(r.body.token) };
}
let mcpId = 0;
/** An agent's reply in a thread (the board's MCP tool, with the agent's token). */
async function reply(s: OfficeServer, token: string, thread: string, body: string): Promise<void> {
  const r = await fetch(`${s.url}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${token}`, 'mcp-protocol-version': '2025-06-18' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++mcpId, method: 'tools/call', params: { name: 'reply', arguments: { thread_id: thread, body } } }) });
  const j = await r.json() as any;
  assert.ok(j.result && !j.result.isError, JSON.stringify(j));
}
/** Someone's "Delete all my activity": the answer's status. */
async function deleteAll(s: OfficeServer, token: string): Promise<number> {
  const r = await fetch(s.url + '/v0/activity', { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
  await r.text();
  return r.status;
}

test('the page takes someone out: cut at once, refused at every sign-in in plain words until the hub hears it, then passed on; the hub\'s answer keeps the cut from its time, and Let back in goes the same way', async () => {
  const office = hosted(), hub = withHub(office, { hears: false });
  await serving(office, async (s) => {
    const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: old() });
    const bob = await joined(s, office, 'acc-bob', 'Bob Example');
    const edited = Date.now();
    assert.deepEqual(await call(s, '/admin/api/remove', olga, { person: bob.person }), { status: 200, body: { ok: true } });
    // their sign-ins until now end; a later one, which the hub can still make (there they are in), is refused too
    assert.deepEqual(await call(s, '/v0/feed', bob.token), { status: 401, body: { error: ENDED } });
    await nextSecond();
    const later = await signIn('acc-bob', { name: 'Bob Example' });
    assert.deepEqual(await call(s, '/v0/feed', later), { status: 403, body: { error: TAKEN_OUT } });
    assert.equal(office.ids.resolve('oidc:acc-bob'), null, 'nobody joins as them meanwhile');

    // a hub that does not hear the page's changes yet (older code): nothing is sent, and nothing is lost
    assert.equal(await s.passOnMembers(), 0);
    assert.deepEqual([hub.told, waits(office)], [[], [['acc-bob', 'removed']]]);
    const st = (await call(s, '/admin/api/state', olga)).body;
    assert.deepEqual([st.members.hears, st.members.removed, st.members.owner, st.members.waiting.map((w: any) => [w.subject, w.name, w.change])], [false, null, true, [['acc-bob', 'Bob Example', 'removed']]]);

    // it hears them now: the change goes, with the time it was made
    hub.hears = true;
    assert.equal(await s.passOnMembers(), 1);
    assert.equal(hub.told.length, 1);
    assert.deepEqual([hub.told[0][0], hub.told[0][1], hub.told[0][3]], ['acc-bob', 'removed', 'acc-olga'], 'with the admin who made it: the owner');
    assert.ok(hub.told[0][2] >= edited && hub.told[0][2] <= Date.now(), 'the time of the page\'s change');
    assert.deepEqual(waits(office), []);
    // the hub's answer: its sign-ins from before its time are refused (it made none since: it took them out)
    assert.deepEqual(await call(s, '/v0/feed', later), { status: 401, body: { error: ENDED } });
    hub.removed = [{ subject: 'acc-bob', name: 'Bob Example', at: hub.told[0][2] }];
    assert.deepEqual((await call(s, '/admin/api/state', olga)).body.members.removed, hub.removed);

    // Let back in: passed on the same way; then the hub signs them in again, and they join as someone new
    assert.deepEqual(await call(s, '/admin/api/back', olga, { subject: 'acc-bob', name: 'Bob Example' }), { status: 200, body: { ok: true } });
    assert.deepEqual(waits(office), [['acc-bob', 'back']]);
    assert.equal(await s.passOnMembers(), 1);
    assert.deepEqual(hub.told.map((t) => t[1]), ['removed', 'back']);
    await nextSecond();
    const again = await signIn('acc-bob', { name: 'Bob Example' });
    assert.equal((await call(s, '/v0/feed', again)).status, 200);
    const now = office.ids.resolve('oidc:acc-bob');
    assert.ok(now && now !== bob.person, 'a new id');
    // Let back in names someone, and only where the people are kept elsewhere
    assert.deepEqual(await call(s, '/admin/api/back', olga, { name: 'Bob Example' }), { status: 400, body: { ok: false, error: 'Pick someone who was taken out.' } });
  });
  const own = hosted();
  await serving(own, async (s) => {
    const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: old() });
    assert.deepEqual(await call(s, '/admin/api/back', olga, { subject: 'acc-bob', name: 'Bob Example' }), { status: 400, body: { ok: false, error: 'Nobody is kept out of this office: someone removed here can join again.' } });
    assert.equal((await call(s, '/admin/api/state', olga)).body.members, undefined);
  });
});

test('a change the hub does not answer is tried again 30 seconds later, then after waits that double up to an hour; the changes after it wait with it, the office wakes for it, and none is lost', async () => {
  const office = hosted(), hub = withHub(office, { answer: () => { throw new Error('the hub is down'); } });
  const lines: Array<{ level: string; msg: string; why?: string }> = [];
  log.setSink((l) => lines.push(JSON.parse(l)));
  log.setLevel('info');
  try {
    await serving(office, async (s) => {
      const t0 = Date.parse(TUESDAY);
      reportChange(office, ['acc-ann'], 'Ann Example', 'removed', 'acc-olga', t0);
      reportChange(office, ['acc-ben'], 'Ben Example', 'admin', 'acc-olga', t0 + 1);
      const rows = () => office.memberChanges.reports().map((r) => [r.subject, r.tries, r.due, r.error]);
      let now = t0 + 1_000;
      assert.equal(await s.passOnMembers(now), 0);
      assert.deepEqual(hub.told.map((t) => t[0]), ['acc-ann'], 'the first change only: the next waits behind it');
      assert.deepEqual(rows(), [['acc-ann', 1, now + 30_000, 'the hub is down'], ['acc-ben', 0, t0 + 1, null]]);
      // the office wakes for it (a World's alarm), only while the hub hears the page's changes
      hub.hears = false;
      const without = office.nextDue(now);
      hub.hears = true;
      assert.equal(office.nextDue(now), Math.max(now + 5_000, Math.min(without, now + 30_000)));
      // not due yet: not tried
      assert.equal(await s.passOnMembers(now + 29_999), 0);
      assert.equal(hub.told.length, 1);
      now += 30_000;
      assert.equal(await s.passOnMembers(now), 0);
      assert.deepEqual(rows()[0], ['acc-ann', 2, now + 60_000, 'the hub is down']);
      // an answer that is not one is no answer
      hub.answer = () => ({ status: 'maybe' });
      now += 60_000;
      assert.equal(await s.passOnMembers(now), 0);
      assert.deepEqual(rows()[0], ['acc-ann', 3, now + 120_000, 'an answer that is not one']);
      assert.deepEqual([1, 2, 3, 7, 8, 20].map(reportRetry), [30_000, 60_000, 120_000, 1_920_000, 3_600_000, 3_600_000]);
      // a hub that does not answer at all: the change waits for its next try after TELL_MS (here 50 ms), and the pass
      // ends (a World's alarm does not wait for it)
      hub.answer = () => new Promise(() => {});
      now += 120_000;
      // (a pass that does not end within 5 seconds fails the test here, and does not hang it)
      let timer: ReturnType<typeof setTimeout> | undefined;
      const hung = new Promise<'hung'>((ok) => { timer = setTimeout(() => ok('hung'), 5_000); });
      const passed = await Promise.race([passOn(office, { live: s.live, tokens: undefined as never }, now, 50), hung]);
      clearTimeout(timer);
      assert.equal(passed, 0);
      assert.deepEqual(rows()[0], ['acc-ann', 4, now + 240_000, 'no answer in time']);
      assert.equal(TELL_MS, 15_000);
      // answered: both go, in order, in one pass; a refusal goes too, and says why in the log
      hub.answer = (_s, change) => change === 'removed' ? { status: 'done', at: t0 + 5 } : { status: 'refused', why: 'The world\'s owner stays in the world and stays an admin.' };
      now += 240_000;
      assert.equal(await s.passOnMembers(now), 2);
      assert.deepEqual(hub.told.slice(-2).map((t) => t.slice(0, 2)), [['acc-ann', 'removed'], ['acc-ben', 'admin']]);
      assert.deepEqual(rows(), []);
    });
  } finally { log.setSink(null); log.setLevel('error'); }
  assert.deepEqual(lines.filter((l) => /admin page/.test(l.msg)).map((l) => [l.level, l.msg, l.why ?? null]), [
    ['warn', 'a change of the admin page did not reach where the office\'s people are kept: it is tried again later', null],
    ['warn', 'a change of the admin page did not reach where the office\'s people are kept: it is tried again later', null],
    ['warn', 'a change of the admin page did not reach where the office\'s people are kept: it is tried again later', null],
    ['warn', 'a change of the admin page did not reach where the office\'s people are kept: it is tried again later', null],
    ['info', 'a change of the admin page reached where the office\'s people are kept', null],
    ['warn', 'where the office\'s people are kept refused a change of the admin page', 'The world\'s owner stays in the world and stays an admin.'],
  ]);
});

test('the newer decision wins: a removal the hub tells late leaves someone who signed in since; the hub\'s newer decision leaves the page\'s late one; an older end of an admin role leaves the page\'s newer Make admin', async () => {
  const office = hosted(), hub = withHub(office, { hears: false });
  await serving(office, async (s) => {
    const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: old() });
    // the hub took bob out a minute ago, let him back in, and he signed in again since: its late call leaves him in
    const bob = await joined(s, office, 'acc-bob', 'Bob Example');
    const fresh = await signIn('acc-bob', { name: 'Bob Example' });
    assert.equal((await call(s, '/v0/feed', fresh)).status, 200);
    s.memberChanged('acc-bob', 'removed', Date.now() - 60_000);
    assert.equal(office.ids.resolve('oidc:acc-bob'), bob.person, 'he stays');
    assert.equal((await call(s, '/v0/feed', fresh)).status, 200);
    assert.deepEqual(await call(s, '/v0/feed', bob.token), { status: 401, body: { error: ENDED } }, 'a sign-in from before it is refused');

    // the page took cleo out; the hub let her back in and she joined again before it heard it: it answers newer, and
    // her sign-ins made since get in (as someone new: the page took her out)
    const cleo = await joined(s, office, 'acc-cleo', 'Cleo Example');
    assert.equal((await call(s, '/admin/api/remove', olga, { person: cleo.person })).status, 200);
    hub.hears = true;
    hub.answer = () => ({ status: 'newer' });
    assert.equal(await s.passOnMembers(), 1);
    await nextSecond();
    const back = await signIn('acc-cleo', { name: 'Cleo Example' });
    assert.equal((await call(s, '/v0/feed', back)).status, 200);
    assert.deepEqual(await call(s, '/v0/feed', cleo.token), { status: 401, body: { error: ENDED } });

    // the page made finn an admin; the hub's end of his admin role from before that reaches the world after it: he
    // stays an admin (the page's change tells the hub, which answers by its own order)
    hub.hears = false;
    const finn = await joined(s, office, 'acc-finn', 'Finn Example');
    assert.equal((await call(s, '/admin/api/admin', olga, { person: finn.person, admin: true })).status, 200);
    assert.deepEqual(waits(office), [['acc-finn', 'admin']]);
    s.memberChanged('acc-finn', 'not_admin', Date.now() - 30_000);
    assert.ok(office.cfg.admins.includes(finn.person), 'he stays on the list');
    // one from after it is carried out
    s.memberChanged('acc-finn', 'not_admin', Date.now() + 1);
    assert.ok(!office.cfg.admins.includes(finn.person), 'off the list');
  });
});

test('the hub\'s rules on the page: the owner stays in and stays an admin, only the owner makes or ends an admin, another admin takes out players only, and an admin by the hub\'s word is one on the page and gets a manager', async () => {
  const office = hosted();
  withHub(office, { admins: ['acc-olga', 'acc-kim', 'acc-lena'] });
  await serving(office, async (s) => {
    const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: old() });
    const kim = await joined(s, office, 'acc-kim', 'Kim Example', true);
    const lena = await joined(s, office, 'acc-lena', 'Lena Example', true);
    const dee = await joined(s, office, 'acc-dee', 'Dee Example');
    const refused = (error: string) => ({ status: 403, body: { ok: false, error } });
    const ROLES = 'Only the world\'s owner makes someone else an admin, or ends an admin role.';
    assert.deepEqual(await call(s, '/admin/api/admin', kim.token, { person: dee.person, admin: true }), refused(ROLES));
    assert.deepEqual(await call(s, '/admin/api/admin', kim.token, { person: lena.person, admin: false }), refused(ROLES));
    // nor their own (the hub's page does not let an admin end their own role either)
    assert.deepEqual(await call(s, '/admin/api/admin', kim.token, { person: kim.person, admin: false }), refused(ROLES));
    assert.deepEqual(await call(s, '/admin/api/remove', kim.token, { person: 'olga' }), refused('The world\'s owner stays in the world.'));
    assert.deepEqual(await call(s, '/admin/api/admin', olga, { person: 'olga', admin: false }), refused('The world\'s owner stays an admin.'));
    assert.deepEqual(await call(s, '/admin/api/remove', kim.token, { person: lena.person }), refused('Only the world\'s owner takes out an admin.'));
    assert.deepEqual(waits(office), []);
    // an admin by the hub's word is one on the page
    const people = (await call(s, '/admin/api/state', olga)).body.people as Array<{ id: string; admin: boolean }>;
    assert.deepEqual(people.map((p) => [p.id, p.admin]), [['olga', true], [kim.person, true], [lena.person, true], [dee.person, false]]);
    // another admin takes out a player
    assert.equal((await call(s, '/admin/api/remove', kim.token, { person: dee.person })).status, 200);
    assert.deepEqual(waits(office), [['acc-dee', 'removed']]);
    // an admin puts themselves on the list (as a manager needs): nothing to pass on, they are one at the hub
    assert.equal((await call(s, '/admin/api/admin', kim.token, { person: kim.person, admin: true })).status, 200);
    assert.ok(office.cfg.admins.includes(kim.person));
    assert.deepEqual(waits(office), [['acc-dee', 'removed']]);
    // and an admin not on it who connects a manager goes on it then
    const made = await call(s, '/admin/api/manager', lena.token, { name: 'Lena\'s Claude' });
    assert.equal(made.status, 200, JSON.stringify(made.body));
    assert.ok(office.cfg.admins.includes(lena.person));
    assert.equal(office.manager.state()?.admin, lena.person);
    assert.deepEqual(waits(office), [['acc-dee', 'removed']]);
    // the owner ends an admin role: passed on, and the hub's word on her sign-ins from before no longer counts
    assert.equal((await call(s, '/admin/api/admin', olga, { person: lena.person, admin: false })).status, 200);
    assert.deepEqual(waits(office), [['acc-dee', 'removed'], ['acc-lena', 'not_admin']]);
    assert.equal((await call(s, '/admin/api/state', lena.token)).status, 403);
    assert.equal(office.manager.state(), null, 'her manager ended');
  });
});

test('the page of the hub where its people are (Runtime.peoplePage): an admin\'s state names it for the invite card, and someone who is no admin reads that the owner makes admins; without one, the office\'s own words', async () => {
  const office = hosted();
  withHub(office);
  const page = 'https://hub.example.com/w/padel-pals';
  await serving(office, async (s) => {
    const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: old() });
    const bob = await joined(s, office, 'acc-bob', 'Bob Example');
    const words = async (): Promise<[unknown, unknown]> => {
      const state = await call(s, '/admin/api/state', olga), no = await call(s, '/admin/api/state', bob.token);
      assert.deepEqual([state.status, no.status], [200, 403]);
      return [state.body.invite.page, no.body.error];
    };
    assert.deepEqual(await words(), [undefined, 'Only the office\'s admins can open this page. An admin can make you one here (People, Make admin).']);
    office.runtime.peoplePage = () => page;
    assert.deepEqual(await words(), [page, 'Only the world\'s owner and its admins can open this page. The owner can make you an admin.']);
    // an edit of theirs says the same
    assert.deepEqual(await call(s, '/admin/api/world', bob.token, { ai: 'off' }), { status: 403, body: { error: 'Only the world\'s owner and its admins can open this page. The owner can make you an admin.' } });
  });
});

test('the pages of an office whose people are kept elsewhere (a hosted world): its own address welcomes and leads to the page that has the invite link, and its admin page has the look of it; an office with its own people keeps its invite and its look', async () => {
  const office = hosted();
  const page = 'https://hub.example.com/w/padel-pals';
  await serving(office, async (s) => {
    const read = async (path: string): Promise<string> => { const r = await fetch(s.url + path); assert.ok(r.status < 500, path); return r.text(); };
    const light = (html: string): boolean => html.includes('--mint:#5ff5d2');
    const pages = async (): Promise<Record<'join' | 'play' | 'admin', string>> => ({ join: await read('/join'), play: await read('/play'), admin: await read('/admin') });
    const own = await pages();
    assert.match(own.join, /You are invited to/);
    assert.doesNotMatch(own.join, /Welcome to|hub\.example\.com/);
    assert.match(own.play, /<a href="\/join">Invite page<\/a>/);
    assert.equal(light(own.admin), false);
    office.runtime.peoplePage = () => page;
    const there = await pages();
    assert.match(there.join, /Welcome to/);
    assert.match(there.join, /<a class="button" href="https:\/\/hub\.example\.com\/w\/padel-pals">People and the invite link<\/a>/);
    assert.doesNotMatch(there.join, /You are invited to/);
    assert.match(there.play, /<a href="\/join">Start page<\/a>/);
    assert.equal(light(there.admin), true);
  });
});

test('the page\'s state lists the people the hub took out, or says it does not know now', async () => {
  const office = hosted(), hub = withHub(office, { removed: [{ subject: 'acc-eve', name: 'Eve Example', at: 1_700_000_000_000 }] });
  await serving(office, async (s) => {
    const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: old() });
    const kim = await joined(s, office, 'acc-kim', 'Kim Example', true);
    const st = (await call(s, '/admin/api/state', olga)).body.members;
    assert.deepEqual(st, { owner: true, owners: ['olga'], hears: true, removed: [{ subject: 'acc-eve', name: 'Eve Example', at: 1_700_000_000_000 }], admins_there: ['olga'], list_only: [], waiting: [], refused: [] });
    assert.equal((await call(s, '/admin/api/state', kim.token)).body.members.owner, false);
    hub.removed = null;
    const down = await call(s, '/admin/api/state', olga);
    assert.deepEqual([down.status, down.body.members.removed, down.body.members.admins_there], [200, null, null]);
  });
});

test('another admin\'s change asks the hub first: they take out no admin of the hub\'s, also one the world saw only as a player; an admin of this page only takes nobody out and lets nobody back in; the hub\'s admins show as admins', async () => {
  const office = hosted(), hub = withHub(office, { admins: ['acc-olga', 'acc-kim', 'acc-xena'] });
  await serving(office, async (s) => {
    const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: old() });
    const kim = await joined(s, office, 'acc-kim', 'Kim Example', true);
    // the hub made xena an admin after her last sign-in here, as a player
    const xena = await joined(s, office, 'acc-xena', 'Xena Example');
    const dee = await joined(s, office, 'acc-dee', 'Dee Example');
    // lou is on the world's own list only (its page made her an admin before it passed its changes on)
    const lou = await joined(s, office, 'acc-lou', 'Lou Example');
    assert.ok(!adminEdit(office, 'admin', { person: lou.person, admin: true }));
    const refused = (error: string) => ({ status: 403, body: { ok: false, error } });

    // the page shows the hub's admins as admins (xena too), and lou as an admin of this page only
    const st = (await call(s, '/admin/api/state', olga)).body;
    const admin = Object.fromEntries(st.people.map((p: { id: string; admin: boolean }) => [p.id, p.admin]));
    assert.deepEqual(admin, { olga: true, [kim.person]: true, [xena.person]: true, [dee.person]: false, [lou.person]: true });
    assert.deepEqual([st.members.admins_there.slice().sort(), st.members.list_only], [['olga', kim.person, xena.person].sort(), [lou.person]]);

    // kim takes out xena: the hub says she is an admin there, so only the owner can
    assert.deepEqual(await call(s, '/admin/api/remove', kim.token, { person: xena.person }), refused('Only the world\'s owner takes out an admin.'));
    // lou, an admin of this page only, takes nobody out and lets nobody back in
    const PAGE_ONLY = 'You are an admin of this page only: at the hub you are a player, so you cannot take people out or let them back in. Ask the world\'s owner to make you an admin on the hub\'s page.';
    assert.deepEqual(await call(s, '/admin/api/remove', lou.token, { person: dee.person }), refused(PAGE_ONLY));
    assert.deepEqual(await call(s, '/admin/api/back', lou.token, { subject: 'acc-eve', name: 'Eve Example' }), refused(PAGE_ONLY));
    // the hub does not answer, or does not hear the page's changes now: another admin's change cannot be checked
    hub.removed = null;
    assert.deepEqual(await call(s, '/admin/api/remove', kim.token, { person: dee.person }), refused('The hub did not answer, so this page cannot check who is an admin there. Try again in a moment.'));
    hub.removed = [];
    hub.hears = false;
    assert.deepEqual(await call(s, '/admin/api/back', kim.token, { subject: 'acc-eve', name: 'Eve Example' }), refused('The hub does not hear this page\'s changes now, so only the world\'s owner can do this for the moment. Try again in a few minutes.'));
    assert.deepEqual(waits(office), [], 'nothing passed on');
    assert.ok(office.ids.resolve('oidc:acc-dee') && office.ids.resolve('oidc:acc-xena'), 'both still in');
    hub.hears = true;

    // kim takes out dee, a player, and lets her back in, each with kim's account; the owner takes out xena
    assert.equal((await call(s, '/admin/api/remove', kim.token, { person: dee.person })).status, 200);
    assert.equal((await call(s, '/admin/api/back', kim.token, { subject: 'acc-dee', name: 'Dee Example' })).status, 200);
    assert.equal((await call(s, '/admin/api/remove', olga, { person: xena.person })).status, 200);
    assert.equal(await s.passOnMembers(), 3);
    assert.deepEqual(hub.told.map((t) => [t[0], t[1], t[3]]), [['acc-dee', 'removed', 'acc-kim'], ['acc-dee', 'back', 'acc-kim'], ['acc-xena', 'removed', 'acc-olga']]);
  });
});

test('a change the hub does not take (refused by its rules, or a newer decision of its own) is listed on the page in plain words, for a week; someone taken out whom the hub kept in is back as they were, with their id and points', async () => {
  const office = hosted(), hub = withHub(office, { admins: ['acc-olga', 'acc-kim'] });
  const answers: Record<string, unknown> = {};
  hub.answer = (subject) => answers[subject];
  await serving(office, async (s) => {
    const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: old() });
    const kim = await joined(s, office, 'acc-kim', 'Kim Example', true);
    const people: Record<string, { token: string; person: string }> = {};
    for (const n of ['dee', 'ann', 'bea', 'cleo', 'gil', 'hal', 'jo']) people[n] = await joined(s, office, `acc-${n}`, `${n[0].toUpperCase()}${n.slice(1)} Example`);
    // dee has points: they stay with her id; ann has an identity the overrides added to her
    office.store.appendLedger({ id: 'test-dee-points', person: people.dee.person, at: TUESDAY, rule: 'test', kind: 'earn', xp: 40, coins: 4 });
    const added = office.overrides();
    added.identities = { ...(added.identities || {}), [people.ann.person]: { github: ['ann-gh'] } };
    office.saveOverrides(added);

    // kim takes out dee, ann, bea, gil, hal and jo (players when the page checks); the owner makes cleo an admin
    for (const n of ['dee', 'ann', 'bea', 'gil', 'hal', 'jo']) assert.equal((await call(s, '/admin/api/remove', kim.token, { person: people[n].person })).status, 200, n);
    assert.equal((await call(s, '/admin/api/admin', olga, { person: people.cleo.person, admin: true })).status, 200);
    // meanwhile the hub made dee an admin (its rules refuse kim's Remove), and ann one (a newer decision): both have
    // been in since before it (kept); bea joined the world again there after it; the hub made cleo a player later
    answers['acc-dee'] = { status: 'refused', why: 'Only the world\'s owner takes out an admin.', kept: true };
    answers['acc-ann'] = { status: 'newer', kept: true };
    answers['acc-bea'] = { status: 'newer' };
    answers['acc-cleo'] = { status: 'newer' };
    answers['acc-gil'] = { status: 'newer', kept: true };
    answers['acc-hal'] = { status: 'newer', kept: true };
    answers['acc-jo'] = { status: 'newer', kept: true };
    // and hand edits meanwhile gave gil's account, and hal's id, to someone else, and took jo's id off the removed
    // people's list: they cannot be put back
    const ov = office.overrides();
    ov.people = [...(ov.people || []), { id: 'gil-other', kind: 'human', name: 'Gil Other', identities: { oidc: 'acc-gil-other' } }, { id: people.hal.person, kind: 'human', name: 'Hal Other', identities: { oidc: 'acc-hal-other' } }];
    ov.identities = { ...(ov.identities || {}), 'gil-other': { oidc: ['acc-gil'] } };
    ov.removed_people = (ov.removed_people || []).filter((id) => id !== people.jo.person);
    office.saveOverrides(ov);
    assert.equal(await s.passOnMembers(), 7);
    assert.deepEqual(waits(office), []);

    // dee and ann are back as they were: their ids (off the removed people's list), dee's points with hers, ann's
    // added identity with her
    assert.equal(office.ids.resolve('oidc:acc-dee'), people.dee.person);
    assert.equal(office.ids.resolve('oidc:acc-ann'), people.ann.person);
    assert.equal(office.ids.resolve('github:ann-gh'), people.ann.person);
    assert.deepEqual((office.overrides().removed_people || []).filter((id) => id === people.dee.person || id === people.ann.person), []);
    assert.equal(Number(office.store.get('SELECT SUM(xp) AS xp FROM ledger WHERE person = ?', people.dee.person)?.xp), 40);
    // their sign-ins from before the Remove stay ended; a new one finds them
    assert.deepEqual(await call(s, '/v0/feed', people.dee.token), { status: 401, body: { error: ENDED } });
    await nextSecond();
    const again = await call(s, '/v0/feed', await signIn('acc-dee', { name: 'Dee Example' }));
    assert.equal(again.status, 200);
    assert.equal(office.ids.resolve('oidc:acc-dee'), people.dee.person);
    // bea, gil and hal are not: bea's next sign-in brings her back as someone new
    assert.equal(office.ids.resolve('oidc:acc-bea'), null);
    assert.equal((await call(s, '/v0/feed', await signIn('acc-bea', { name: 'Bea Example' }))).status, 200);
    assert.notEqual(office.ids.resolve('oidc:acc-bea'), people.bea.person);
    assert.equal(office.ids.resolve('oidc:acc-gil'), 'gil-other');
    assert.equal(office.ids.resolve('oidc:acc-hal'), null);
    assert.equal(office.ids.resolve('oidc:acc-jo'), null);

    // the page lists each, newest first, in plain words
    const NEWER = 'The hub made a newer decision about them, and keeps it.';
    const listed = (await call(s, '/admin/api/state', olga)).body.members.refused;
    assert.deepEqual(listed.map((r: { name: string; change: string; why: string }) => [r.name, r.change, r.why]), [
      ['Cleo Example', 'admin', NEWER],
      ['Jo Example', 'removed', `${NEWER} If they sign in again, they come back as someone new.`],
      ['Hal Example', 'removed', `${NEWER} If they sign in again, they come back as someone new.`],
      ['Gil Example', 'removed', `${NEWER} If they sign in again, they come back as someone new.`],
      ['Bea Example', 'removed', `${NEWER} If they sign in again, they come back as someone new.`],
      ['Ann Example', 'removed', `${NEWER} They are back in this world, as they were.`],
      ['Dee Example', 'removed', 'Only the world\'s owner takes out an admin. They are back in this world, as they were.'],
    ]);
    assert.ok(Math.abs(listed[0].at - Date.now()) < 60_000);
    assert.deepEqual(refusals(office, Date.now() + 8 * 86_400_000), [], 'a week later it is gone');
  });
});

test('a Remove kept from before the page kept the person (an older row) and that the hub did not take: they come back as someone new', async () => {
  const office = hosted(), hub = withHub(office, { answer: () => ({ status: 'newer', kept: true }) });
  await serving(office, async (s) => {
    const ivy = await joined(s, office, 'acc-ivy', 'Ivy Example');
    assert.ok(!adminEdit(office, 'remove', { person: ivy.person }));
    reportChange(office, ['acc-ivy'], 'Ivy Example', 'removed', 'acc-olga');
    assert.equal(await s.passOnMembers(), 1);
    assert.equal(office.ids.resolve('oidc:acc-ivy'), null);
    assert.deepEqual(refusals(office).map((r) => r.why), ['The hub made a newer decision about them, and keeps it. If they sign in again, they come back as someone new.']);
    assert.equal(hub.told.length, 1);
  });
});

test('someone the hub kept in is back with the agents an admin removed before as theirs again: their "Delete all my activity" takes the text of those agents\' replies, as anyone else\'s does', async () => {
  const office = hosted(), hub = withHub(office, { admins: ['acc-olga', 'acc-kim'] });
  office.tick();
  await serving(office, async (s) => {
    const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: old() });
    const kim = await joined(s, office, 'acc-kim', 'Kim Example', true);
    const pat = await joined(s, office, 'acc-pat', 'Pat Example');
    const quinn = await joined(s, office, 'acc-quinn', 'Quinn Example');
    // pat and quinn each post a proof, and each one's agent replies under it
    const patProof = await proof(s, pat.token), quinnProof = await proof(s, quinn.token);
    const patbot = await agent(s, olga, 'Patbot', pat.person), quinnbot = await agent(s, olga, 'Quinnbot', quinn.person);
    await reply(s, patbot.token, patProof, 'Pat played 45 minutes of padel at the harbour courts.');
    await reply(s, quinnbot.token, quinnProof, 'Quinn played 45 minutes of padel.');
    await office.syncAll();
    // an admin removes both agents (the page takes out nobody who has agents): the record keeps whose they were
    for (const b of [patbot, quinnbot]) assert.equal((await call(s, '/admin/api/remove', olga, { person: b.id })).status, 200);
    assert.deepEqual(office.overrides().removed_agents, [{ id: patbot.id, owner: pat.person }, { id: quinnbot.id, owner: quinn.person }]);

    // kim takes pat out, and the record names pat no more; the hub made a newer decision, and keeps pat in
    hub.answer = () => ({ status: 'newer', kept: true });
    assert.equal((await call(s, '/admin/api/remove', kim.token, { person: pat.person })).status, 200);
    assert.deepEqual(office.overrides().removed_agents, [{ id: patbot.id }, { id: quinnbot.id, owner: quinn.person }]);
    assert.equal(await s.passOnMembers(), 1);
    // pat is back as they were: their id, and patbot is theirs again
    assert.equal(office.ids.resolve('oidc:acc-pat'), pat.person);
    assert.deepEqual(office.overrides().removed_agents, [{ id: patbot.id, owner: pat.person }, { id: quinnbot.id, owner: quinn.person }]);
    assert.deepEqual(agentsOf(office, pat.person), [patbot.id]);
    assert.deepEqual(refusals(office).map((r) => r.why), ['The hub made a newer decision about them, and keeps it. They are back in this world, as they were.']);

    // both delete all their activity: pat with a new sign-in (the ones from before the Remove stay ended)
    await nextSecond();
    const patAgain = await signIn('acc-pat', { name: 'Pat Example' });
    assert.equal((await call(s, '/v0/feed', pat.token)).status, 401);
    assert.equal(await deleteAll(s, patAgain), 200);
    assert.equal(await deleteAll(s, quinn.token), 200);
    await office.syncAll();
    // each agent's reply lost its text, on the board and in the board's events
    for (const [thread, bot] of [[patProof, patbot.id], [quinnProof, quinnbot.id]]) {
      const t = await call(s, `/v0/board/threads/${thread}`, olga);
      assert.deepEqual(t.body.posts.map((x: any) => [x.author.id, x.body]), [[bot, '']], bot);
      const events = office.store.all("SELECT actor, text FROM events WHERE kind = 'reply' AND json_extract(subject, '$.ref') = ?", `board:${thread}`);
      assert.deepEqual(events.map((e) => [e.actor, e.text]), [[bot, '']], bot);
    }
    // and the record names neither of them any more: the ids stay
    assert.deepEqual(office.overrides().removed_agents, [{ id: patbot.id }, { id: quinnbot.id }]);
  });
});

test('a Remove whose copy holds no removed agents (one kept by the code before): someone the hub kept in is back as they were, without them', async () => {
  const office = hosted();
  withHub(office, { answer: () => ({ status: 'newer', kept: true }) });
  await serving(office, async (s) => {
    const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: old() });
    const rae = await joined(s, office, 'acc-rae', 'Rae Example');
    const raebot = await agent(s, olga, 'Raebot', rae.person);
    for (const id of [raebot.id, rae.person]) assert.equal((await call(s, '/admin/api/remove', olga, { person: id })).status, 200);
    // the copy kept with the Remove holds raebot's id; the code before kept no such ids: the copy as it kept it
    const row = office.store.get('SELECT seq, person FROM member_reports')!;
    const copy = JSON.parse(String(row.person));
    assert.deepEqual(copy.agents, [raebot.id]);
    delete copy.agents;
    office.store.run('UPDATE member_reports SET person = ? WHERE seq = ?', JSON.stringify(copy), Number(row.seq));
    assert.equal(await s.passOnMembers(), 1);
    // rae is back, with their id; raebot stays without an owner
    assert.equal(office.ids.resolve('oidc:acc-rae'), rae.person);
    assert.deepEqual(office.overrides().removed_agents, [{ id: raebot.id }]);
    assert.deepEqual(agentsOf(office, rae.person), []);
    assert.deepEqual(refusals(office).map((r) => r.why), ['The hub made a newer decision about them, and keeps it. They are back in this world, as they were.']);
  });
});

test('the put-back takes back only the removed agents they owned that are still removed and have no owner: not one with another owner now, one off the list, one that is someone\'s again, or another person\'s', async () => {
  const office = hosted();
  // the hub takes tia out, and keeps sam in
  withHub(office, { answer: (subject) => (subject === 'acc-sam' ? { status: 'newer', kept: true } : { status: 'done', at: Date.now() }) });
  await serving(office, async (s) => {
    const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: old() });
    // tia's agent is removed, then tia: her removed agent has no owner any more
    const tia = await joined(s, office, 'acc-tia', 'Tia Example');
    const tiabot = (await agent(s, olga, 'Tiabot', tia.person)).id;
    for (const id of [tiabot, tia.person]) assert.equal((await call(s, '/admin/api/remove', olga, { person: id })).status, 200);
    // so are sam's four agents, then sam
    const sam = await joined(s, office, 'acc-sam', 'Sam Example');
    const bots: string[] = [];
    for (const name of ['Sambot', 'Samhelper', 'Samscout', 'Samrunner']) bots.push((await agent(s, olga, name, sam.person)).id);
    for (const id of [...bots, sam.person]) assert.equal((await call(s, '/admin/api/remove', olga, { person: id })).status, 200);
    assert.deepEqual(office.overrides().removed_agents, [tiabot, ...bots].map((id) => ({ id })));
    // meanwhile, by hand edits: samhelper got another owner, samscout is off the removed list, and samrunner is an
    // agent of olga's now
    const [sambot, samhelper, samscout, samrunner] = bots;
    const ov = office.overrides();
    ov.removed_agents = (ov.removed_agents || []).filter((x) => x.id !== samscout).map((x) => (x.id === samhelper ? { id: x.id, owner: 'olga' } : x));
    ov.people = [...(ov.people || []), { id: samrunner, kind: 'agent', name: 'Runner', owner: 'olga', shown: false, joined_at: '2026-12-08T10:15:00Z' }];
    office.saveOverrides(ov);
    assert.equal(await s.passOnMembers(), 2);
    // tia stays out; sam is back, with sambot only
    assert.equal(office.ids.resolve('oidc:acc-tia'), null);
    assert.equal(office.ids.resolve('oidc:acc-sam'), sam.person);
    assert.deepEqual(office.overrides().removed_agents, [{ id: tiabot }, { id: sambot, owner: sam.person }, { id: samhelper, owner: 'olga' }, { id: samrunner }]);
    assert.deepEqual(agentsOf(office, sam.person), [sambot]);
    assert.deepEqual(agentsOf(office, 'olga').sort(), [samhelper, samrunner].sort());
  });
});

test('the page\'s Make admin that the hub carried out wins over the hub\'s older end of that admin role, when that reaches the world after it', async () => {
  const office = hosted(), hub = withHub(office);
  await serving(office, async (s) => {
    const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: old() });
    const finn = await joined(s, office, 'acc-finn', 'Finn Example');
    // the hub carries out the page's Make admin at its time `made`
    const made = Date.now() + 5_000;
    hub.answer = () => ({ status: 'done', at: made });
    assert.equal((await call(s, '/admin/api/admin', olga, { person: finn.person, admin: true })).status, 200);
    assert.equal(await s.passOnMembers(), 1);
    assert.deepEqual(waits(office), []);
    // the hub's own end of his admin role, from before that, was on its way: it reaches the world now, and he stays
    s.memberChanged('acc-finn', 'not_admin', made - 10_000);
    assert.ok(office.cfg.admins.includes(finn.person), 'he stays on the list');
    // one made after it is carried out
    s.memberChanged('acc-finn', 'not_admin', made + 1);
    assert.ok(!office.cfg.admins.includes(finn.person), 'off the list');
  });
});

test('once the hub hears the page\'s changes, the admins of the world\'s own list who are players at the hub are logged, one line each, once', async () => {
  const office = hosted(), hub = withHub(office, { hears: false, admins: ['acc-olga', 'acc-kim'] });
  const lines: Array<{ msg: string; person?: string; subjects?: string[] }> = [];
  log.setSink((l) => lines.push(JSON.parse(l)));
  log.setLevel('info');
  let lou = '';
  try {
    await serving(office, async (s) => {
      const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: old() });
      const kim = await joined(s, office, 'acc-kim', 'Kim Example', true);
      lou = (await joined(s, office, 'acc-lou', 'Lou Example')).person;
      const mae = await joined(s, office, 'acc-mae', 'Mae Example');
      assert.ok(!adminEdit(office, 'admin', { person: kim.person, admin: true }));
      assert.ok(!adminEdit(office, 'admin', { person: lou, admin: true }));
      // the owner makes mae an admin while the hub does not hear the page's changes: that waits, and goes later
      assert.equal((await call(s, '/admin/api/admin', olga, { person: mae.person, admin: true })).status, 200);
      // not while the hub does not hear the page's changes
      assert.equal(await s.passOnMembers(), 0);
      // it hears them: the page lists lou as an admin of this page only (mae's change waits, and is listed as such)
      hub.hears = true;
      assert.deepEqual((await call(s, '/admin/api/state', olga)).body.members.list_only, [lou]);
      // it does not answer: tried again at the next pass
      hub.removed = null;
      hub.answer = () => { throw new Error('the hub is down'); };
      await s.passOnMembers();
      hub.removed = [];
      hub.answer = () => ({ status: 'done', at: Date.now() });
      office.store.run('UPDATE member_reports SET due = 0');
      assert.equal(await s.passOnMembers(), 1);
      await s.passOnMembers();
    });
  } finally { log.setSink(null); log.setLevel('error'); }
  const found = lines.filter((l) => /own list is not an admin where its people are kept/.test(l.msg));
  assert.deepEqual(found.map((l) => [l.person, l.subjects]), [[lou, ['acc-lou']]]);
});
