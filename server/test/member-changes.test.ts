// The provider's changes of its people (src/member-changes.ts): a hosting service that keeps a world's people tells the
// world that it removed someone, or that someone is no longer an admin there (a hosted world's hub: its Remove, a role
// change that drops admin). The world does what its own admin page does, at once: their agents' tokens and a manager
// token of theirs end, the proofs that waited for that manager go to people, their live sockets and page sign-ins end;
// and their sign-ins made before the change are refused, so that an access token still within its life does not bring
// them back as someone new, nor its roles claim make them an admin. The tokens a removed admin made for other people's
// agents end too (they saw them), there and at the world's own Remove; and so do those of an admin made a player (their
// own agents keep theirs), there and at the world's own Remove admin. Told twice, it does the same as once. Made-up
// people, accounts and keys.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { generateKeyPair, exportJWK, SignJWT, type CryptoKey } from 'jose';
import WebSocket from 'ws';
import { testOffice } from './helpers.ts';
import { shot } from './photo-fixtures.ts';
import { startServer, officeApp, type OfficeServer } from '../src/http.ts';
import type { Office } from '../src/office.ts';
import { sha256 } from '../src/web.ts';
import { TOKEN_ENDED, TOKEN_REFUSED } from '../src/board/tokens.ts';

const TUESDAY = '2026-12-08T10:00:00Z', DAY = '2026-12-08';
const ENDED_SIGN_IN = 'Your sign-in has ended. Sign in again.';
const held = (name: string): string => `\u2068${name}\u2069 stopped checking photos before it checked this one: it counts when an admin or a teammate approves it.`;

// ---- the provider: its keys, and its access tokens ----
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

/** An access token of the provider's for an account, made at `iat` (seconds; now when not given), with the admin role
 *  or not (the roles claim, as a hosting service's hub gives it). */
function signIn(sub: string, o: { name?: string; admin?: boolean; iat?: number } = {}): Promise<string> {
  const iat = o.iat ?? Math.floor(Date.now() / 1000);
  return new SignJWT({ name: o.name ?? 'Someone Example', roles: o.admin ? ['admin'] : [] }).setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(issuer).setAudience('world').setSubject(sub).setIssuedAt(iat).setExpirationTime(iat + 600).sign(key);
}
/** The moments of a test: sign-ins made before the change (`old`, seconds), the change (`at`, ms), and sign-ins made
 *  after it (`fresh`, seconds). */
function moments(): { old: number; at: number; fresh: number } {
  const now = Date.now();
  return { old: Math.floor(now / 1000) - 120, at: now - 60_000, fresh: Math.floor(now / 1000) };
}

// ---- a world whose people a provider keeps, as a hosted world's are ----
function hosted(over: Record<string, unknown> = {}): Office {
  const { office } = testOffice({
    office: { theme: 'padel' },
    people: [
      { id: 'olga', kind: 'human', name: 'Olga Example', joined_at: '2026-01-01T00:00:00Z', identities: { oidc: 'acc-olga' } },
      { id: 'olga-bot', kind: 'agent', name: 'Mint', owner: 'olga', shown: false },
    ],
    auth: { type: 'oidc', issuer, audience: 'world', client_id: 'world-app', person_claim: 'sub', match: 'oidc', add_members: true, admin_claim: 'roles', admin_values: ['admin'] },
    admins: ['olga'],
    server: { port: 0 },
    ...over,
  }, TUESDAY);
  office.activity.proofs.checker = null;
  return office;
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
let rpcId = 0;
async function mcp(s: OfficeServer, token: string): Promise<number> {
  const res = await fetch(`${s.url}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18', authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method: 'tools/list' }),
  });
  await res.text();
  return res.status;
}
/** What an agent's token gets on /mcp and on the board's web API: each status, with its words when refused. */
async function refusals(s: OfficeServer, token: string): Promise<Array<[number, string | null]>> {
  const res = await fetch(`${s.url}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18', authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method: 'tools/list' }),
  });
  const text = await res.text();
  const board = await call(s, '/v0/board', token);
  return [[res.status, res.status === 200 ? null : JSON.parse(text).error.message], [board.status, board.status === 200 ? null : board.body.error.message]];
}
/** A live socket signed in with `token`: its close code when it closes. */
async function socket(s: OfficeServer, token: string): Promise<{ closed: Promise<number>; messages: any[] }> {
  const ws = new WebSocket(s.url.replace(/^http/, 'ws') + '/v0/live');
  const messages: any[] = [];
  ws.on('message', (d) => messages.push(JSON.parse(String(d))));
  const closed = new Promise<number>((r) => ws.once('close', (code) => r(code)));
  await new Promise((r) => ws.once('open', r));
  ws.send(JSON.stringify({ t: 'hello', token }));
  for (const end = Date.now() + 3000; !messages.some((m) => m.t === 'welcome');) {
    if (Date.now() > end) throw new Error('no welcome: ' + JSON.stringify(messages));
    await new Promise((r) => setTimeout(r, 10));
  }
  return { closed, messages };
}
/** A page sign-in of a person (rp.ts), as its row is kept. */
function pageSession(office: Office, id: string, person: string, admin: boolean): void {
  const now = Date.now();
  office.store.run('INSERT INTO page_sessions (id, page, person, admin, sid, sealed, access_exp, created, checked) VALUES (?,?,?,?,?,?,?,?,?)', id, 'play', person, admin ? 1 : 0, 'sid-' + id, 'sealed-tokens', now + 600_000, now, now);
}
const pageRow = (office: Office, id: string) => ({ ...office.store.get('SELECT admin, sealed, ended FROM page_sessions WHERE id = ?', id) });
const proofRow = (office: Office, id: string) => office.activity.proofs.row(id)!;

/** An admin of the provider's who joined at a sign-in, put themselves on the world's list of admins and connected the
 *  manager; a member posted a proof with a photo, which waits for the manager. */
async function withManager(s: OfficeServer, office: Office, account: string, name: string, iat: number): Promise<{ token: string; person: string; manager: string; proof: string }> {
  const token = await signIn(account, { name, admin: true, iat });
  assert.equal((await call(s, '/admin/api/state', token)).status, 200, 'an admin by the provider\'s roles claim');
  const person = office.ids.resolve(`oidc:${account}`)!;
  assert.ok(person);
  assert.equal((await call(s, '/admin/api/admin', token, { person, admin: true })).status, 200);
  const made = await call(s, '/admin/api/manager', token, { name: `${name.split(' ')[0]}'s Claude` });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const bob = await signIn('acc-bob', { name: 'Bob Example', iat });
  const posted = await call(s, '/v0/board/proofs', bob, { date: DAY, kind: 'padel', minutes: 30, image: shot(500 + account.length).toString('base64') });
  assert.equal(posted.status, 201, JSON.stringify(posted.body));
  assert.equal(proofRow(office, posted.body.id).state, 'checking', 'the manager reads it');
  return { token, person, manager: made.body.token, proof: posted.body.id };
}

test('the provider removes someone: their agents\' tokens and their manager token end, its proofs go to people, their sockets and page sign-ins end, and their sign-ins from before bring nobody back', async () => {
  const office = hosted();
  const { old, at, fresh } = moments();
  await serving(office, async (s) => {
    const gil = await withManager(s, office, 'acc-gil', 'Gil Example', old);
    const agent = await call(s, '/admin/api/agent', gil.token, { name: 'Gil Scout', owner: gil.person });
    assert.equal(agent.status, 200, JSON.stringify(agent.body));
    assert.equal(await mcp(s, agent.body.token), 200);
    const live = await socket(s, gil.token);
    pageSession(office, 'page-of-gil', gil.person, true);
    pageSession(office, 'page-of-olga', 'olga', true);
    const removedBefore = office.overrides().removed_people || [];

    assert.deepEqual(s.memberChanged('acc-gil', 'removed', at), { person: gil.person, agents: [agent.body.agent], madeFor: [], sockets: 1 });
    // at once: the manager's token, the agent's, the socket, the page sign-in
    assert.equal(await live.closed, 4401);
    assert.equal(await mcp(s, gil.manager), 401);
    assert.equal(await mcp(s, agent.body.token), 401);
    assert.deepEqual([proofRow(office, gil.proof).state, proofRow(office, gil.proof).held_reason], ['held', held('Gil\'s Claude')]);
    assert.equal(office.store.get('SELECT end_reason FROM manager_tokens WHERE hash = ?', sha256(gil.manager))?.end_reason, 'left');
    assert.equal(office.store.get('SELECT revoked_at FROM agent_tokens WHERE agent = ?', agent.body.agent)?.revoked_at !== null, true);
    const page = pageRow(office, 'page-of-gil');
    assert.deepEqual([page.sealed, typeof page.ended], ['', 'number'], 'ended, and its tokens gone');
    assert.equal(pageRow(office, 'page-of-olga').ended, null, 'nobody else\'s');
    // out of the world as the admin page's Remove takes them: the ids stay taken
    const ov = office.overrides();
    assert.equal((ov.people || []).some((p) => p.id === gil.person || p.id === agent.body.agent), false);
    assert.deepEqual(ov.removed_people, [...removedBefore, gil.person]);
    assert.deepEqual((ov.removed_agents || []).map((x) => x.id), [agent.body.agent]);
    assert.equal((ov.admins || []).includes(gil.person), false);
    // their sign-in from before the change, still within its life: refused, and it brings nobody back (with the
    // provider's admin role it would have made them an admin again)
    const people = office.cfg.people.length;
    for (const path of ['/admin/api/state', '/v0/feed']) assert.deepEqual(await call(s, path, gil.token), { status: 401, body: { error: ENDED_SIGN_IN } }, path);
    assert.deepEqual(await call(s, '/v0/board', gil.token), { status: 401, body: { error: { code: 'unauthorized', message: ENDED_SIGN_IN } } });
    assert.equal(office.cfg.people.length, people);
    assert.equal(office.ids.resolve('oidc:acc-gil'), null);
    // asked in again, a sign-in made after the change joins them as someone new
    const again = await signIn('acc-gil', { name: 'Gil Example', iat: fresh });
    assert.equal((await call(s, '/v0/feed', again)).status, 200);
    const back = office.ids.resolve('oidc:acc-gil')!;
    assert.ok(back && back !== gil.person, 'a new id: what the old one left stays its own');
    // the change told again (an answer that did not reach the provider): their new membership stays
    assert.deepEqual(s.memberChanged('acc-gil', 'removed', at), { person: null, agents: [], madeFor: [], sockets: 0 });
    assert.equal(office.ids.resolve('oidc:acc-gil'), back);
    assert.equal((await call(s, '/v0/feed', again)).status, 200);
    // removed again, later: the new membership goes
    assert.equal(s.memberChanged('acc-gil', 'removed', Date.now()).person, back);
    assert.equal((await call(s, '/v0/feed', again)).status, 401);
    // a removal of someone the world never saw: their sign-ins from before it are refused all the same
    assert.deepEqual(s.memberChanged('acc-zed', 'removed', at), { person: null, agents: [], madeFor: [], sockets: 0 });
    assert.equal((await call(s, '/v0/feed', await signIn('acc-zed', { iat: old }))).status, 401);
    assert.equal(office.ids.resolve('oidc:acc-zed'), null);
    assert.equal((await call(s, '/v0/feed', await signIn('acc-zed', { iat: fresh }))).status, 200);
    // a sign-in that does not say when it was made counts as made before
    const noIat = await new SignJWT({ name: 'Gil Example' }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuer(issuer).setAudience('world').setSubject('acc-zed').setExpirationTime(fresh + 600).sign(key);
    assert.equal((await call(s, '/v0/feed', noIat)).status, 401);
  });
  office.close();
});

test('the provider says someone is no longer an admin: off the world\'s list, their manager token ends and its proofs go to people, and the admin role of their sign-ins from before no longer counts', async () => {
  const office = hosted();
  const { old, at, fresh } = moments();
  await serving(office, async (s) => {
    const dana = await withManager(s, office, 'acc-dana', 'Dana Example', old);
    pageSession(office, 'page-of-dana', dana.person, true);
    assert.ok(office.cfg.admins.includes(dana.person));
    const live = await socket(s, dana.token);

    assert.deepEqual(s.memberChanged('acc-dana', 'not_admin', at), { person: dana.person, agents: [], madeFor: [], sockets: 1 });
    assert.equal(await live.closed, 4401, 'the app comes back without the admin role');
    assert.equal(await mcp(s, dana.manager), 401);
    assert.deepEqual([proofRow(office, dana.proof).state, proofRow(office, dana.proof).held_reason], ['held', held('Dana\'s Claude')]);
    assert.equal(office.store.get('SELECT end_reason FROM manager_tokens WHERE hash = ?', sha256(dana.manager))?.end_reason, 'not_admin');
    assert.equal(office.cfg.admins.includes(dana.person), false);
    assert.deepEqual(pageRow(office, 'page-of-dana'), { admin: 0, sealed: 'sealed-tokens', ended: null }, 'a player\'s page sign-in now');
    // still in the world: the old sign-in opens it as a player, never the admin page
    assert.equal((await call(s, '/v0/feed', dana.token)).status, 200);
    assert.equal((await call(s, '/admin/api/state', dana.token)).status, 403);
    assert.equal((await call(s, '/admin/api/manager', dana.token, { name: 'Dana\'s Codex' })).status, 403);
    // made an admin again at the provider: a sign-in made since counts its role
    const again = await signIn('acc-dana', { name: 'Dana Example', admin: true, iat: fresh });
    assert.equal((await call(s, '/admin/api/state', again)).status, 200);
    // listed again by an admin, then the change told again (an answer that did not reach the provider): nothing more
    assert.equal((await call(s, '/admin/api/admin', again, { person: dana.person, admin: true })).status, 200);
    assert.deepEqual(s.memberChanged('acc-dana', 'not_admin', at), { person: null, agents: [], madeFor: [], sockets: 0 });
    assert.ok(office.cfg.admins.includes(dana.person));
    assert.equal((await call(s, '/admin/api/state', again)).status, 200);
  });
  office.close();
});

test('an admin made a token for another person\'s agent, and saw it: when the provider removes them, or the world\'s own Remove does, that token ends too; the agent stays, and its refused calls say that it needs a new token from an admin', async () => {
  const office = hosted();
  const { old, at, fresh } = moments();
  await serving(office, async (s) => {
    const ada = await signIn('acc-ada', { name: 'Ada Example', admin: true, iat: old });
    const bo = await signIn('acc-bo', { name: 'Bo Example', iat: old });
    assert.equal((await call(s, '/v0/feed', bo)).status, 200);
    const boId = office.ids.resolve('oidc:acc-bo')!;
    const made = await call(s, '/admin/api/agent', ada, { name: 'Bo Helper', owner: boId });
    assert.equal(made.status, 200, JSON.stringify(made.body));
    assert.deepEqual(await refusals(s, made.body.token), [[200, null], [200, null]]);
    const adaId = office.ids.resolve('oidc:acc-ada')!;

    // the provider removes Ada: the token she made for Bo's agent ends; Bo's agent stays, and its calls say what to do
    assert.deepEqual(s.memberChanged('acc-ada', 'removed', at), { person: adaId, agents: [], madeFor: [made.body.agent], sockets: 0 });
    assert.deepEqual(await refusals(s, made.body.token), [[401, TOKEN_ENDED], [401, TOKEN_ENDED]]);
    assert.ok(office.ids.people.has(made.body.agent), 'the agent stays in the world');
    assert.match(TOKEN_ENDED, /needs a new one\. Ask an admin of this world/);
    // a token that was never one keeps the words it had
    assert.deepEqual(await refusals(s, 'aot_' + 'x'.repeat(43)), [[401, TOKEN_REFUSED], [401, TOKEN_REFUSED]]);
    // an admin makes Bo's agent a new token (the same name and owner: the same agent), and it works
    const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: fresh });
    const again = await call(s, '/admin/api/agent', olga, { name: 'Bo Helper', owner: boId });
    assert.deepEqual([again.status, again.body.agent], [200, made.body.agent]);
    assert.deepEqual(await refusals(s, again.body.token), [[200, null], [200, null]]);

    // the world's own Remove: Cleo, an admin, made Bo's agent a token too; Olga removes her on the admin page
    const cleo = await signIn('acc-cleo', { name: 'Cleo Example', admin: true, iat: fresh });
    const cleoMade = await call(s, '/admin/api/agent', cleo, { name: 'Bo Helper', owner: boId });
    assert.equal(cleoMade.status, 200, JSON.stringify(cleoMade.body));
    const cleoId = office.ids.resolve('oidc:acc-cleo')!;
    assert.deepEqual(await call(s, '/admin/api/remove', olga, { person: cleoId }), { status: 200, body: { ok: true, tokens_ended: ['Bo Helper'] } });
    assert.deepEqual(await refusals(s, cleoMade.body.token), [[401, TOKEN_ENDED], [401, TOKEN_ENDED]]);
    assert.deepEqual(await refusals(s, again.body.token), [[200, null], [200, null]], 'the token Olga made stays');
    assert.equal(office.store.get('SELECT revoked_by FROM agent_tokens WHERE hash = ?', sha256(cleoMade.body.token))?.revoked_by, 'olga');
    // a Remove of someone who made no token says nothing more
    const dee = await signIn('acc-dee', { name: 'Dee Example', iat: fresh });
    assert.equal((await call(s, '/v0/feed', dee)).status, 200);
    assert.deepEqual(await call(s, '/admin/api/remove', olga, { person: office.ids.resolve('oidc:acc-dee')! }), { status: 200, body: { ok: true } });
  });
  office.close();
});

test('an admin made a player: the tokens they made for other people\'s agents end, at the provider\'s change and at the world\'s own Remove admin; their own agent keeps its token, and the other agents\' refused calls say that they need a new token from an admin', async () => {
  const office = hosted();
  const { old, at, fresh } = moments();
  await serving(office, async (s) => {
    const ada = await signIn('acc-ada', { name: 'Ada Example', admin: true, iat: old });
    const bo = await signIn('acc-bo', { name: 'Bo Example', iat: old });
    assert.equal((await call(s, '/v0/feed', bo)).status, 200);
    assert.equal((await call(s, '/v0/feed', ada)).status, 200);
    const boId = office.ids.resolve('oidc:acc-bo')!, adaId = office.ids.resolve('oidc:acc-ada')!;
    const forBo = await call(s, '/admin/api/agent', ada, { name: 'Bo Helper', owner: boId });
    const forAda = await call(s, '/admin/api/agent', ada, { name: 'Ada Helper', owner: adaId });
    assert.deepEqual([forBo.status, forAda.status], [200, 200], JSON.stringify([forBo.body, forAda.body]));

    // the provider says Ada is no longer an admin: the token she made for Bo's agent ends, and Bo's agent stays; the
    // token of her own agent stays hers
    assert.deepEqual(s.memberChanged('acc-ada', 'not_admin', at), { person: adaId, agents: [], madeFor: [forBo.body.agent], sockets: 0 });
    assert.deepEqual(await refusals(s, forBo.body.token), [[401, TOKEN_ENDED], [401, TOKEN_ENDED]]);
    assert.ok(office.ids.people.has(forBo.body.agent), 'Bo\'s agent stays in the world');
    assert.deepEqual(await refusals(s, forAda.body.token), [[200, null], [200, null]], 'her own agent keeps its token');
    // Ada is a player now: in the world, not on the admin page
    assert.equal((await call(s, '/v0/feed', ada)).status, 200);
    assert.equal((await call(s, '/admin/api/state', ada)).status, 403);
    // an admin makes Bo's agent a new token (the same name and owner: the same agent), and it works
    const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: fresh });
    const again = await call(s, '/admin/api/agent', olga, { name: 'Bo Helper', owner: boId });
    assert.deepEqual([again.status, again.body.agent], [200, forBo.body.agent]);
    assert.deepEqual(await refusals(s, again.body.token), [[200, null], [200, null]]);
    // someone the office's office.yaml lists as an admin stays one, and so do the tokens she made
    assert.deepEqual(s.memberChanged('acc-olga', 'not_admin', at), { person: 'olga', agents: [], madeFor: [], sockets: 0 });
    assert.deepEqual(await refusals(s, again.body.token), [[200, null], [200, null]]);

    // the world's own Remove admin: Olga made Cleo an admin on the admin page, and Cleo made tokens for Bo's agent and
    // for her own; then Olga makes her a player again there
    const cleo = await signIn('acc-cleo', { name: 'Cleo Example', iat: fresh });
    assert.equal((await call(s, '/v0/feed', cleo)).status, 200);
    const cleoId = office.ids.resolve('oidc:acc-cleo')!;
    assert.deepEqual(await call(s, '/admin/api/admin', olga, { person: cleoId, admin: true }), { status: 200, body: { ok: true } });
    const cleoForBo = await call(s, '/admin/api/agent', cleo, { name: 'Bo Helper', owner: boId });
    const cleoForCleo = await call(s, '/admin/api/agent', cleo, { name: 'Cleo Helper', owner: cleoId });
    assert.deepEqual([cleoForBo.status, cleoForCleo.status], [200, 200], JSON.stringify([cleoForBo.body, cleoForCleo.body]));
    assert.deepEqual(await call(s, '/admin/api/admin', olga, { person: cleoId, admin: false }), { status: 200, body: { ok: true, tokens_ended: ['Bo Helper'] } });
    assert.deepEqual(await refusals(s, cleoForBo.body.token), [[401, TOKEN_ENDED], [401, TOKEN_ENDED]]);
    assert.equal(office.store.get('SELECT revoked_by FROM agent_tokens WHERE hash = ?', sha256(cleoForBo.body.token))?.revoked_by, 'olga');
    assert.deepEqual(await refusals(s, cleoForCleo.body.token), [[200, null], [200, null]], 'her own agent keeps its token');
    assert.deepEqual(await refusals(s, again.body.token), [[200, null], [200, null]], 'the token Olga made stays');
    assert.equal((await call(s, '/admin/api/state', cleo)).status, 403);
    // an admin again, then a player again, with no token made between: nothing more ends, and the answer says nothing more
    assert.equal((await call(s, '/admin/api/admin', olga, { person: cleoId, admin: true })).status, 200);
    assert.deepEqual(await call(s, '/admin/api/admin', olga, { person: cleoId, admin: false }), { status: 200, body: { ok: true } });
    assert.deepEqual(await refusals(s, cleoForCleo.body.token), [[200, null], [200, null]]);
  });
  office.close();
});

test('a person the office keeps in its office.yaml stays there, their agents\' tokens end and their sign-ins from before are refused; a change the office cannot take is refused', async () => {
  const office = hosted();
  const { old, at, fresh } = moments();
  await serving(office, async (s) => {
    const olga = await signIn('acc-olga', { name: 'Olga Example', admin: true, iat: old });
    const agent = await call(s, '/admin/api/agent', olga, { name: 'Mint', owner: 'olga' });
    assert.deepEqual([agent.status, agent.body.agent], [200, 'olga-bot']);
    assert.deepEqual(s.memberChanged('acc-olga', 'removed', at), { person: 'olga', agents: ['olga-bot'], madeFor: [], sockets: 0 });
    assert.ok(office.cfg.people.some((p) => p.id === 'olga'), 'the page never edits office.yaml');
    assert.equal(await mcp(s, agent.body.token), 401);
    assert.equal((await call(s, '/v0/feed', olga)).status, 401);
    assert.equal((await call(s, '/v0/feed', await signIn('acc-olga', { iat: fresh }))).status, 200);
    for (const [subject, change, when, why] of [
      ['', 'removed', at, 'The change names no one the provider signs in.'], ['x'.repeat(256), 'removed', at, 'The change names no one the provider signs in.'], [42, 'removed', at, 'The change names no one the provider signs in.'],
      ['acc-bob', 'gone', at, 'The change is not one the office knows.'], ['acc-bob', 'removed', 0, 'The change has no time.'], ['acc-bob', 'removed', Number.NaN, 'The change has no time.'], ['acc-bob', 'removed', String(at), 'The change has no time.'],
    ] as Array<[unknown, unknown, unknown, string]>) {
      assert.throws(() => s.memberChanged(subject as string, change as 'removed', when as number), { message: why }, `${String(subject).slice(0, 9)} ${String(change)} ${String(when)}`);
    }
    assert.equal(office.store.get('SELECT COUNT(*) AS n FROM member_changes')?.n, 1, 'nothing kept of a change refused');
  });
  office.close();
  // an office that does not sign in with a provider hears none
  const { office: open } = testOffice({}, TUESDAY);
  const app = officeApp(open, { play: null });
  assert.throws(() => app.memberChanged('acc-bob', 'removed', Date.now()), { message: 'Only an office that signs in with an identity provider (auth type oidc) hears its changes.' });
  app.close();
  open.close();
});
