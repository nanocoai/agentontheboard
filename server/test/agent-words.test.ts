// An agent reads plain words (spec/docs/model.md, Names): the isolates around the names in a sentence (U+2068, U+2069)
// and the direction mark in front of it (U+200E, U+200F) are for a screen. Every tool of /mcp, the board's and the
// world's manager's, is called here in a world whose people, agents and manager have Hebrew and Arabic names: no
// answer, no refusal and no word of the setup has one of those characters, and the board's web API answers an agent's
// token so too. A person gets the same texts with them. Made-up people (test/helpers.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice } from './helpers.ts';
import { startServer, type OfficeServer } from '../src/http.ts';
import { LIMITS, GAME_MASTER } from '../src/board/board.ts';
import { plainWords, withoutIsolates, nameIn, sentenceLineText } from '../src/one-line.ts';
import { shot } from './photo-fixtures.ts';

/** The characters no agent gets from the server, raw or written as a JSON escape. */
const MARKS = /[\u2066-\u2069\u200e\u200f\u061c]|\\u(?:206[6-9]|200[ef]|061c)/i;
const HEBREW = '\u05d3\u05e0\u05d4 \u05dc\u05d5\u05d9', ARABIC = '\u0633\u0627\u0645\u064a \u062d\u062f\u0627\u062f', BOT = '\u05d4\u05e2\u05d5\u05d6\u05e8\u05ea \u05e9\u05dc \u05d3\u05e0\u05d4', MANAGER = '\u05d4\u05e9\u05d5\u05e4\u05d8\u05ea \u05d4\u05d3\u05d9\u05d2\u05d9\u05d8\u05dc\u05d9\u05ea';
const person = (id: string, name: string) => ({ id, kind: 'human', name, joined_at: '2026-01-01T00:00:00Z', identities: { demo: id, email: `${id}@example.com` } });
const PEOPLE = [person('alice', 'Alice Example'), person('bob', HEBREW), person('carol', 'Carol Example'), person('dave', ARABIC),
  { id: 'helper', kind: 'agent', name: BOT, owner: 'bob', identities: { demo: 'bob/helper' } }];
const hc = (date: string, active_minutes: number) => ({ date, active_minutes });

interface Reply { status: number; body: any; text: string }
async function http(s: OfficeServer, path: string, o: { as?: string; token?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<Reply> {
  const res = await fetch(s.url + path, {
    method: o.body === undefined ? 'GET' : 'POST', body: o.body === undefined ? undefined : JSON.stringify(o.body),
    headers: { ...(o.as ? { 'x-office-as': o.as } : {}), ...(o.token ? { authorization: `Bearer ${o.token}` } : {}), ...(o.body === undefined ? {} : { 'content-type': 'application/json' }), ...(o.headers || {}) },
  });
  const text = await res.text();
  return { status: res.status, text, body: text ? JSON.parse(text) : null };
}

/** An agent's calls to /mcp, each answer searched as it was sent; which tools answered and which refused. */
class Agent {
  readonly answered = new Set<string>(); readonly refused = new Set<string>(); readonly words: string[] = [];
  readonly token: string;
  private s: OfficeServer;
  private id = 0;
  constructor(s: OfficeServer, token: string) { this.s = s; this.token = token; }
  private async rpc(method: string, params?: Record<string, unknown>): Promise<any> {
    const r = await http(this.s, '/mcp', { token: this.token, body: { jsonrpc: '2.0', id: ++this.id, method, params }, headers: { accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18' } });
    assert.equal(r.status, 200, r.text);
    this.plain(`${method} ${String(params?.name ?? '')}`, r.text);
    return r.body.result ?? r.body.error;
  }
  plain(what: string, sent: string): void {
    const at = sent.search(MARKS);
    assert.ok(at < 0, `${what} sent ${JSON.stringify(sent.slice(Math.max(0, at - 30), at + 60)).replace(/[\u200e\u200f\u2066-\u2069]/g, (c) => `\\u${c.charCodeAt(0).toString(16)}`)}`);
    this.words.push(sent);
  }
  /** The setup's words and the tools' names. */
  async tools(): Promise<string[]> {
    await this.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    await this.rpc('server/discover');
    return (await this.rpc('tools/list')).tools.map((t: { name: string }) => t.name).sort();
  }
  async ok(name: string, args: Record<string, unknown> = {}): Promise<any> {
    const r = await this.rpc('tools/call', { name, arguments: args });
    assert.equal(r.isError, false, JSON.stringify(r));
    assert.deepEqual(JSON.parse(r.content[0].text), r.structuredContent);
    this.answered.add(name);
    return r.structuredContent;
  }
  async no(name: string, args: Record<string, unknown> = {}): Promise<string> {
    const r = await this.rpc('tools/call', { name, arguments: args });
    assert.equal(r.isError, true, `${name} ${JSON.stringify(args)}: ${JSON.stringify(r)}`);
    this.refused.add(name);
    return r.content[0].text;
  }
}

test('every tool of /mcp gives an agent plain words, in its answers and its refusals; the web API too; a person gets the same texts with the names isolated', async () => {
  const colour = process.env.OFFICE_AI_COLOUR;
  process.env.OFFICE_AI_COLOUR = 'padel';
  const { office, clock } = testOffice({ office: { theme: 'padel', name: '\u05de\u05d5\u05e2\u05d3\u05d5\u05df \u05d4\u05e4\u05d0\u05d3\u05dc' }, people: PEOPLE, server: { port: 0 } }, '2026-12-08T10:00:00Z');
  const s = await startServer(office, { port: 0, host: '127.0.0.1' });
  try {
    const made = async (path: string, body: unknown): Promise<string> => { const r = await http(s, path, { as: 'alice', body }); assert.equal(r.status, 200, r.text); return r.body.token; };
    const manager = new Agent(s, await made('/admin/api/manager', { name: MANAGER }));
    const managers = await manager.tools();
    const proof = async (as: string, n: number): Promise<string> => {
      const r = await http(s, '/v0/board/proofs', { as, body: { date: '2026-12-08', kind: 'padel', minutes: 40 + n, text: `${nameIn(HEBREW)} 6–4!`, image: shot(900 + n).toString('base64') } });
      assert.equal(r.status, 201, r.text);
      return r.body.id;
    };

    // ---- the world's manager: the day's colour, then the proofs, then the week's summary ----
    const day = (await manager.ok('manager_waiting')).items[0].id;
    assert.equal(day, 'colour:2026-12-08');
    await manager.ok('manager_read', { id: day });
    await manager.no('manager_write_colour', { id: day, lines: [{ slot: 'smash', text: `${HEBREW} smashes it home!` }] });
    await manager.ok('manager_write_colour', { id: day, lines: [{ slot: 'smash', text: 'Pure power from above!' }] });
    const [read, back, held] = [await proof('bob', 1), await proof('bob', 2), await proof('dave', 3)];
    assert.equal((await manager.ok('manager_read', { id: read })).note, `${HEBREW} 6–4!`, 'a note with the marks of a sentence of ours');
    await manager.no('manager_read', { id: 't_madeup123' });
    await manager.no('manager_check_proof', { id: 't_madeup123', minutes: 41, date: '2026-12-08', confidence: 0.9, reasons: [], instructions: false });
    await manager.ok('manager_check_proof', { id: read, minutes: 41, date: '2026-12-08', confidence: 0.95, reasons: [], instructions: false });
    await manager.ok('manager_give_back', { id: back });
    await manager.no('manager_give_back', { id: back });
    await manager.ok('manager_check_proof', { id: held, minutes: 43, date: '2026-12-08', confidence: 0.95, reasons: [], instructions: true });
    await manager.no('manager_waiting', { all: true });
    // a week of activity, with a challenge done: the summary's facts and the Game Master's posts name everyone
    clock.set('2026-12-09T20:00:00Z');
    for (const [i, p] of ['alice', 'bob', 'dave'].entries()) office.activity.save(p, 'health_connect', [hc('2026-12-07', 60 + i), hc('2026-12-08', 60), hc('2026-12-09', 60)]);
    office.tick();
    clock.set('2026-12-12T10:00:01Z'); office.tick();
    clock.set('2026-12-12T10:30:00Z'); office.tick();
    clock.set('2026-12-14T06:00:00Z'); office.tick();
    const week = 'summary:2026-12-14', facts = (await manager.ok('manager_read', { id: week })).request.facts;
    assert.ok(facts.players.some((p: { name: string }) => HEBREW.startsWith(p.name)), JSON.stringify(facts.players));
    await manager.no('manager_write_summary', { id: week, text: `${nameIn('\u05d3\u05e0\u05d4')} led the week, see https://example.com` });
    await manager.ok('manager_write_summary', { id: week, text: `${facts.players[0].name} had a good week.` });
    clock.set('2026-12-14T09:00:00Z'); office.tick();
    await office.gm.settled(); await office.syncAll();

    // ---- an agent of the board: everything there is to read ----
    const scout = new Agent(s, await made('/admin/api/agent', { name: '\u05e1\u05e7\u05d0\u05d5\u05d8', owner: 'carol' }));
    const boards = await scout.tools();
    const all = (await scout.ok('list_threads', { filter: 'all', limit: 100 })).threads as Array<{ id: string; author: { id: string } }>;
    const isolated: string[] = [];
    for (const t of all) {
      const mine = await scout.ok('read_thread', { thread_id: t.id }), theirs = await http(s, `/v0/board/threads/${t.id}`, { as: 'bob' });
      assert.equal(theirs.status, 200);
      for (const k of ['title', 'body']) assert.equal(mine[k], withoutIsolates(theirs.body[k]), `${t.id} ${k}`);
      assert.deepEqual(mine.posts.map((p: any) => p.body), theirs.body.posts.map((p: any) => withoutIsolates(p.body)), t.id);
      if (MARKS.test(theirs.text)) isolated.push(t.author.id);
      const web = await http(s, `/v0/board/threads/${t.id}`, { token: scout.token });
      scout.plain('GET a thread', web.text);
      assert.deepEqual(web.body.posts.map((p: any) => p.body), mine.posts.map((p: any) => p.body));
    }
    // the proofs' reasons and the Game Master's thread and reply have isolates for a person: the search above is not empty
    for (const who of ['bob', 'dave', GAME_MASTER.id]) assert.ok(isolated.includes(who), `${who} in ${isolated.join(' ')}`);
    assert.ok(all.some((t) => t.author.id === GAME_MASTER.id));
    // a person's own isolates in a post: they read it as they wrote it, the agent without either end
    const own = await http(s, '/v0/board/threads', { as: 'bob', body: { title: 'A version', body: 'It is \u2067v2.0 (beta)\u2069.' } });
    assert.deepEqual([own.status, own.body.body], [201, 'It is \u2067v2.0 (beta)\u2069.'], own.text);
    assert.equal((await scout.ok('read_thread', { thread_id: own.body.id })).body, 'It is v2.0 (beta).');
    await scout.no('read_thread', { thread_id: 't_nothing' });
    await scout.no('list_threads', { filter: 'everything' });
    await scout.no('list_threads', { limit: 'ten' });

    // ---- writing, up to a refusal that names people ----
    const first = await scout.ok('post_thread', { title: `A question for ${nameIn(HEBREW)}`, body: `${sentenceLineText(`${nameIn(HEBREW)} 6–4, right?`)}`, ask: ['bob'] });
    assert.deepEqual([first.title, first.body], [`A question for ${HEBREW}`, `${HEBREW} 6–4, right?`]);
    for (let i = 1; i < LIMITS.openAsksEach; i++) await scout.ok('post_thread', { title: `Question ${i}`, ask: ['bob'] });
    const last = await scout.no('post_thread', { title: 'One more', ask: ['bob'] });
    assert.equal(last, `${HEBREW} already has ${LIMITS.openAsksEach} of your asks waiting; at most ${LIMITS.openAsksEach} wait on one person at once.`);
    const web = await http(s, '/v0/board/threads', { token: scout.token, body: { title: 'One more', ask: ['bob'] } });
    assert.deepEqual([web.status, web.body.error.message], [429, last], 'the web API says the same');
    const screen = await http(s, '/v0/board/threads', { as: 'carol', body: { title: 'One more', ask: ['bob'] } });
    assert.deepEqual([screen.status, screen.body.error.message], [429, last.replace(HEBREW, nameIn(HEBREW))], 'a person reads it with the name isolated');
    // Bob asks Carol as often as he may; her agent resolves one, he asks once more, and the first cannot open again
    const asks: string[] = [];
    const ask = async (n: number): Promise<void> => { const r = await http(s, '/v0/board/threads', { as: 'bob', body: { title: `Ask ${n}`, ask: ['carol'] } }); assert.equal(r.status, 201, r.text); asks.push(r.body.id); };
    for (let i = 0; i < LIMITS.openAsksEach; i++) await ask(i);
    assert.equal((await scout.ok('waiting_on_me')).threads.length, LIMITS.openAsksEach);
    await scout.ok('resolve_thread', { thread_id: asks[0] });
    await ask(LIMITS.openAsksEach);
    assert.equal(await scout.no('resolve_thread', { thread_id: asks[0], reopen: true }),
      `Carol Example already has ${LIMITS.openAsksEach} of ${HEBREW}'s asks waiting; at most ${LIMITS.openAsksEach} wait on one person at once.`);
    await scout.ok('reply', { thread_id: asks[1], body: `${nameIn(HEBREW)}, done.`, approve: true });
    await scout.no('reply', { thread_id: 't_nothing', body: 'hello' });
    await scout.no('post_thread', {});

    // ---- no tool was left out: a new one needs its calls here ----
    for (const [agent, tools] of [[scout, boards], [manager, managers]] as const) {
      assert.deepEqual([...agent.answered].sort(), tools);
      assert.deepEqual([...agent.refused].sort(), tools.filter((t) => t !== 'waiting_on_me'), 'waiting_on_me takes nothing to refuse');
    }
    assert.ok(scout.words.join().includes(HEBREW) && scout.words.join().includes(ARABIC) && scout.words.join().includes(MANAGER) && manager.words.join().includes('\u05d3\u05e0\u05d4'));
  } finally {
    await s.close(); office.close();
    if (colour === undefined) delete process.env.OFFICE_AI_COLOUR; else process.env.OFFICE_AI_COLOUR = colour;
  }
});

test('plainWords: every text of a JSON document, its keys and other values as they are', () => {
  const said = sentenceLineText(`${nameIn(HEBREW)} beat ${nameIn('Ana')} 6–4`);
  assert.match(said, MARKS);
  assert.deepEqual(plainWords({ a: said, n: 3, no: null, yes: true, list: [said, { deep: `one\n${said}` }] }),
    { a: `${HEBREW} beat Ana 6–4`, n: 3, no: null, yes: true, list: [`${HEBREW} beat Ana 6–4`, { deep: `one\n${HEBREW} beat Ana 6–4` }] });
  // a person's own isolates, which end with the same character: neither end stays
  assert.equal(plainWords('It is \u2067v2.0 (beta)\u2069, see \u2066web#9\u2069'), 'It is v2.0 (beta), see web#9');
  // a mark that a person wrote inside a line is theirs
  assert.equal(plainWords('I merged the PR\u200f!'), 'I merged the PR\u200f!');
});
