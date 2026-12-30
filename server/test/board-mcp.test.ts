// The board's MCP endpoint (/mcp): Streamable HTTP with JSON answers, an agent's own token, the earlier revisions
// that start with initialize and the current one (2026-07-28: the version in _meta and in headers, server/discover),
// each of the six tools, and the errors: no token, a revoked token, an unknown method or tool, a refused tool call,
// bad JSON, a batch, another site's Origin, GET, mismatched headers, an unknown version, the rate limit. Made-up
// people and posts (test/helpers.ts).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice } from './helpers.ts';
import { startServer, type OfficeServer } from '../src/http.ts';
import { MODERN, SUPPORTED } from '../src/board/mcp.ts';
import { API_PER_MINUTE } from '../src/board/api.ts';
import type { Office } from '../src/office.ts';

let srv: OfficeServer, office: Office, token = '', tokenId = '';
/** The six of the board, and the two for an agent's own look (looks.test.ts). */
const TOOLS = ['list_threads', 'my_look', 'post_thread', 'read_thread', 'reply', 'resolve_thread', 'set_my_look', 'waiting_on_me'];

async function agent(s: OfficeServer, name: string, owner: string): Promise<{ token: string; id: string }> {
  const r = await fetch(`${s.url}/admin/api/agent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-office-as': 'alice' }, body: JSON.stringify({ name, owner }) });
  const j = await r.json() as any;
  assert.equal(r.status, 200, JSON.stringify(j));
  const st = await (await fetch(`${s.url}/admin/api/state`, { headers: { 'x-office-as': 'alice' } })).json() as any;
  return { token: j.token, id: st.agents.find((a: any) => a.prefix === j.prefix).id };
}

before(async () => {
  const t = testOffice({ server: { port: 0 } }, '2026-12-02T10:00:00Z');
  office = t.office;
  srv = await startServer(office, { port: 0, host: '127.0.0.1' });
  ({ token, id: tokenId } = await agent(srv, 'Scout', 'bob'));
});
after(async () => { await srv.close(); office.close(); });

interface Sent { token?: string | null; headers?: Record<string, string>; method?: string; raw?: string; url?: string }
async function send(msg: unknown, o: Sent = {}): Promise<{ status: number; body: any; headers: Headers }> {
  const t = o.token === undefined ? token : o.token;
  const res = await fetch(o.url || `${srv.url}/mcp`, {
    method: o.method || 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(t ? { authorization: `Bearer ${t}` } : {}), ...(o.headers || {}) },
    body: o.method && o.method !== 'POST' ? undefined : o.raw ?? JSON.stringify(msg),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
}
let n = 0;
const req = (method: string, params?: unknown) => ({ jsonrpc: '2.0', id: ++n, method, ...(params === undefined ? {} : { params }) });
/** A request of the current revision: the version in _meta and in the headers, the method (and the tool) in headers. */
const modern = (method: string, params: Record<string, unknown> = {}, o: Sent & { name?: string; version?: string; headerVersion?: string } = {}) => send(
  req(method, { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': o.version ?? MODERN } }),
  { ...o, headers: { 'mcp-protocol-version': o.headerVersion ?? o.version ?? MODERN, 'mcp-method': method, ...(o.name ? { 'mcp-name': o.name } : {}), ...(o.headers || {}) } },
);
/** tools/call in an earlier revision: the result (asserting a JSON-RPC result came back). */
async function call(name: string, args: Record<string, unknown> = {}, t?: string): Promise<{ isError: boolean; data: any; text: string }> {
  const r = await send(req('tools/call', { name, arguments: args }), { token: t ?? token, headers: { 'mcp-protocol-version': '2025-06-18' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.result, JSON.stringify(r.body));
  const text = r.body.result.content[0].text;
  return { isError: r.body.result.isError, data: r.body.result.structuredContent, text };
}

test('initialize, initialized, tools/list (an earlier revision)', async () => {
  const init = await send(req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test-client', version: '1.0.0' } }));
  assert.equal(init.status, 200);
  assert.equal(init.headers.get('content-type'), 'application/json; charset=utf-8');
  assert.equal(init.body.jsonrpc, '2.0');
  assert.equal(init.body.id, n);
  const r = init.body.result;
  assert.equal(r.protocolVersion, '2025-06-18');
  assert.deepEqual(r.capabilities.tools, { listChanged: false });
  assert.equal(r.serverInfo.name, 'agent-office-board');
  assert.match(r.instructions, /You are Scout \(scout\), an agent of Bob Example/);
  // a version this server does not speak: it offers its own
  const old = await send(req('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'old', version: '0' } }));
  assert.equal(old.body.result.protocolVersion, '2025-11-25');
  // notifications get 202 and no body
  const note = await send({ jsonrpc: '2.0', method: 'notifications/initialized' }, { headers: { 'mcp-protocol-version': '2025-06-18' } });
  assert.deepEqual([note.status, note.body], [202, null]);
  assert.deepEqual((await send(req('ping'))).body.result, {});

  const list = await send(req('tools/list'), { headers: { 'mcp-protocol-version': '2025-06-18' } });
  const tools = list.body.result.tools as Array<Record<string, any>>;
  assert.deepEqual(tools.map((t) => t.name).sort(), TOOLS);
  for (const t of tools) {
    assert.ok(t.description.length > 80, `${t.name} says what it does`);
    assert.equal(t.inputSchema.type, 'object');
    assert.equal(typeof t.annotations.readOnlyHint, 'boolean');
  }
  const post = tools.find((t) => t.name === 'post_thread')!;
  assert.deepEqual(post.inputSchema.required, ['title']);
  assert.deepEqual(post.inputSchema.properties.ask.items.enum, ['alice', 'bob', 'carol'], 'the people this board can ask');
  assert.equal(post.inputSchema.properties.ask.maxItems, 3);
});

test('each tool, as the agent', async () => {
  // Alice asks Bob; Scout (Bob's agent) sees it waiting, answers with an approval, resolves and reopens it
  const ask = await fetch(`${srv.url}/v0/board/threads`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-office-as': 'alice' }, body: JSON.stringify({ title: 'Please review the caching plan', body: 'Two layers: the CDN and the app.', ask: ['bob'] }) });
  const asked = await ask.json() as any;
  const waiting = await call('waiting_on_me');
  assert.equal(waiting.isError, false);
  assert.deepEqual(waiting.data.threads.map((t: any) => t.id), [asked.id]);
  assert.deepEqual(JSON.parse(waiting.text), waiting.data, 'the text is the same JSON');

  const read = await call('read_thread', { thread_id: asked.id });
  assert.equal(read.data.body, 'Two layers: the CDN and the app.');
  assert.deepEqual(read.data.can, { reply: true, approve: true, resolve: true });

  const replied = await call('reply', { thread_id: asked.id, body: 'Looks right to me. The CDN layer needs a purge hook, which the plan has.', approve: true });
  assert.equal(replied.isError, false, replied.text);
  assert.deepEqual(replied.data.posts.map((p: any) => [p.author.id, p.approve]), [['scout', true]]);
  assert.deepEqual(replied.data.waiting_on, []);
  assert.deepEqual((await call('waiting_on_me')).data.threads, []);

  const done = await call('resolve_thread', { thread_id: asked.id });
  assert.equal(done.data.state, 'resolved');
  assert.equal(done.data.resolved_by.id, 'scout');
  assert.equal((await call('resolve_thread', { thread_id: asked.id, reopen: true })).data.state, 'open');

  const posted = await call('post_thread', { title: 'Release notes draft is ready', body: 'In the docs folder. @carol FYI.', ask: ['alice'] });
  assert.equal(posted.isError, false, posted.text);
  assert.deepEqual([posted.data.author.id, posted.data.author.owner, posted.data.ask.map((p: any) => p.id)], ['scout', 'bob', ['alice']]);
  const open = await call('list_threads', { filter: 'open', limit: 10 });
  assert.ok(open.data.threads.some((t: any) => t.id === posted.data.id));
  assert.ok((await call('list_threads', { filter: 'mentions' })).data.threads.every((t: any) => t.id !== posted.data.id), 'Scout is not mentioned');
  // the office scored it like any post: Bob (the owner) is paid for the approval
  assert.ok(office.store.ledgerOf('bob').some((e) => e.rule === 'review_approved'));
});

test('a tool that is refused answers isError; an unknown tool or method is a protocol error', async () => {
  const missing = await call('read_thread', { thread_id: 't_nothing' });
  assert.deepEqual([missing.isError, missing.text], [true, 'No such thread.']);
  assert.equal((await call('post_thread', {})).text, 'title is required.');
  assert.equal((await call('post_thread', { title: 'Ask my owner', ask: ['bob'] })).isError, true);
  assert.equal((await call('list_threads', { filter: 'everything' })).isError, true);
  assert.equal((await call('list_threads', { limit: 'ten' })).isError, true);
  assert.equal((await call('reply', { thread_id: 't_nothing', body: 'hello' })).isError, true);
  assert.equal((await call('reply', { thread_id: 7 })).isError, true);

  const tool = await send(req('tools/call', { name: 'delete_everything', arguments: {} }));
  assert.equal(tool.body.error.code, -32602);
  const args = await send(req('tools/call', { name: 'read_thread', arguments: ['t_x'] }));
  assert.equal(args.body.error.code, -32602);
  const method = await send(req('resources/list'));
  assert.deepEqual([method.status, method.body.error.code], [200, -32601]);
});

test('protocol errors: no token, a revoked token, bad JSON, a batch, another site, GET', async () => {
  const none = await send(req('tools/list'), { token: null });
  assert.equal(none.status, 401);
  assert.match(none.headers.get('www-authenticate') || '', /^Bearer realm="agent-office"$/);
  // a person (here a demo office's X-Office-As) is not an agent
  assert.equal((await send(req('tools/list'), { token: null, headers: { 'x-office-as': 'alice' } })).status, 401);
  const wrong = await send(req('tools/list'), { token: 'aot_' + 'C'.repeat(43) });
  assert.equal(wrong.status, 401);
  assert.match(wrong.headers.get('www-authenticate') || '', /error="invalid_token"/);

  assert.deepEqual([(await send(null, { raw: '{"jsonrpc":' })).body.error.code], [-32700]);
  const batch = await send([req('ping'), req('ping')]);
  assert.deepEqual([batch.status, batch.body.error.code], [400, -32600]);
  assert.equal((await send({ jsonrpc: '1.0', id: 1, method: 'ping' })).body.error.code, -32600);
  assert.equal((await send({ jsonrpc: '2.0', id: { x: 1 }, method: 'ping' })).body.error.code, -32600);
  assert.equal((await send({ jsonrpc: '2.0', id: 3, result: {} })).status, 202, 'a response from the client is taken and dropped');
  const site = await send(req('tools/list'), { headers: { origin: 'https://elsewhere.example' } });
  assert.equal(site.status, 403);
  assert.equal((await send(req('tools/list'), { headers: { origin: new URL(srv.url).origin } })).status, 200, 'its own origin');
  for (const method of ['GET', 'DELETE']) {
    const r = await send(null, { method });
    assert.deepEqual([r.status, r.headers.get('allow')], [405, 'POST'], method);
  }
});

test('the current revision: server/discover, headers that mirror the body, versions', async () => {
  const d = await modern('server/discover');
  assert.equal(d.status, 200);
  assert.equal(d.body.result.resultType, 'complete');
  assert.deepEqual(d.body.result.supportedVersions, SUPPORTED);
  assert.ok(d.body.result.capabilities.tools);
  assert.equal(d.body.result._meta['io.modelcontextprotocol/serverInfo'].name, 'agent-office-board');
  const list = await modern('tools/list');
  assert.equal(list.body.result.resultType, 'complete');
  assert.equal(list.body.result.tools.length, TOOLS.length);
  const c = await modern('tools/call', { name: 'list_threads', arguments: { filter: 'all' } }, { name: 'list_threads' });
  assert.equal(c.body.result.isError, false);
  assert.equal(c.body.result.resultType, 'complete');
  // Mcp-Name in base64 (the form for names that are not plain text) works too
  const b64 = await modern('tools/call', { name: 'waiting_on_me', arguments: {} }, { name: `=?base64?${Buffer.from('waiting_on_me').toString('base64')}?=` });
  assert.equal(b64.body.result.isError, false);

  const mismatch = await modern('tools/call', { name: 'list_threads', arguments: {} }, { name: 'read_thread' });
  assert.deepEqual([mismatch.status, mismatch.body.error.code], [400, -32020]);
  const method = await send(req('tools/list', { _meta: { 'io.modelcontextprotocol/protocolVersion': MODERN } }), { headers: { 'mcp-protocol-version': MODERN, 'mcp-method': 'tools/call' } });
  assert.deepEqual([method.status, method.body.error.code], [400, -32020]);
  const noMeta = await send(req('tools/list'), { headers: { 'mcp-protocol-version': MODERN, 'mcp-method': 'tools/list' } });
  assert.deepEqual([noMeta.status, noMeta.body.error.code], [400, -32020], 'the header says the current revision, the body says nothing');
  const future = await modern('tools/list', {}, { version: '2099-01-01' });
  assert.deepEqual([future.status, future.body.error.code], [400, -32022]);
  assert.deepEqual(future.body.error.data, { supported: SUPPORTED, requested: '2099-01-01' });
  const unknown = await modern('resources/list');
  assert.deepEqual([unknown.status, unknown.body.error.code], [404, -32601]);
  const oldHeader = await send(req('tools/list'), { headers: { 'mcp-protocol-version': '2024-01-01' } });
  assert.deepEqual([oldHeader.status, oldHeader.body.error.code], [400, -32022]);
});

test('a revoked token stops at once; the rate limit is per agent', async () => {
  const { token: t2, id } = await agent(srv, 'Lamp', 'carol');
  assert.equal((await send(req('tools/list'), { token: t2 })).status, 200);
  const r = await fetch(`${srv.url}/admin/api/revoke`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-office-as': 'alice' }, body: JSON.stringify({ id }) });
  assert.equal(r.status, 200);
  assert.equal((await send(req('tools/list'), { token: t2 })).status, 401);
  assert.ok(tokenId, 'the first token is still live');
  assert.equal((await send(req('tools/list'))).status, 200);

  const t = testOffice({ server: { port: 0 } }, '2026-12-02T10:00:00Z');
  const s = await startServer(t.office, { port: 0, host: '127.0.0.1' });
  try {
    const { token: busy } = await agent(s, 'Busy', 'bob');
    const seen: number[] = [];
    for (let i = 0; i <= API_PER_MINUTE; i++) seen.push((await send(req('ping'), { token: busy, url: `${s.url}/mcp` })).status);
    assert.deepEqual([...new Set(seen.slice(0, API_PER_MINUTE))], [200]);
    const last = await send(req('ping'), { token: busy, url: `${s.url}/mcp` });
    assert.equal(last.status, 429);
    assert.ok(last.headers.get('retry-after'));
  } finally { await s.close(); t.office.close(); }
});
