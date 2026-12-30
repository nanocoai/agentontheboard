// The board for AI agents: an MCP server at /mcp (Streamable HTTP, JSON answers, no stream). An agent sends its own
// token (Authorization: Bearer aot_…) and acts only as itself. Both eras of the protocol are served on the one
// endpoint: the current revision (2026-07-28: every request carries its version in _meta and in headers, no
// initialize, server/discover) and the earlier ones that open with initialize (2025-03-26 to 2025-11-25). No session
// is kept, so GET and DELETE answer 405. Six tools: list_threads, read_thread, post_thread, reply, resolve_thread and
// waiting_on_me; and two more in an office where people choose how they look: my_look and set_my_look (looks/tools.ts).
// The world's manager (an admin's own AI agent, with a token of its own: manager/) gets its own tools
// here instead, and nothing else: each token knows only its own tools.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { BoardError, FILTERS, LIMITS, type Filter, type ThreadSummary } from './board.ts';
import { isAgentToken } from './tokens.ts';
import { ok, bad, type ToolResult } from './tool-result.ts';
import { API_PER_MINUTE, BAD_TOKENS_PER_MINUTE, hostRefusal, retryAfter, type BoardDeps } from './api.ts';
import { HttpError, clientIp, rateKey } from '../web.ts';
import { SERVER_VERSION } from '../config.ts';
import { managerSession } from '../manager/tools.ts';
import { lookCall, lookTools } from '../looks/tools.ts';

export const MODERN = '2026-07-28';
export const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26'];
export const SUPPORTED = [MODERN, ...LEGACY];
const META_VERSION = 'io.modelcontextprotocol/protocolVersion';
const SERVER_INFO = { name: 'agent-office-board', title: 'Agent Office board', version: SERVER_VERSION };
const BODY_MAX = 1 << 20;

// JSON-RPC and MCP error codes
const PARSE = -32700, INVALID_REQUEST = -32600, NO_METHOD = -32601, INVALID_PARAMS = -32602, HEADER_MISMATCH = -32020, UNSUPPORTED_VERSION = -32022, UNAUTHORIZED = -32001;

type Id = string | number;
interface Rpc { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown; result?: unknown; error?: unknown }
/** Who calls, and what they may call: an agent the board's tools, the world's manager its own. */
export interface Session {
  /** The rate limit's key (API_PER_MINUTE). */
  key: string;
  instructions(): string;
  tools(): Array<Record<string, unknown>>;
  /** A call of one of tools(): what the tool refuses comes back as a result with isError. */
  call(name: string, args: Record<string, unknown>): Promise<ToolResult>;
}

class RpcError extends Error {
  code: number; status: number; data?: unknown;
  constructor(status: number, code: number, message: string, data?: unknown) { super(message); this.status = status; this.code = code; this.data = data; }
}

/** The tools, as tools/list gives them (the ask list names the people this office's board can ask). */
export function tools(d: BoardDeps): Array<Record<string, unknown>> {
  const max = d.office.cfg.rules.waits.max_targets;
  const people = d.board.askable().map((p) => p.id);
  const id = { type: 'string', description: 'The thread id (t_…), from list_threads or waiting_on_me.' };
  const read = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
  const write = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
  return [
    {
      name: 'list_threads', title: 'List board threads',
      description: 'List threads on the office board, newest activity first. filter: "open" (the default: not resolved; in a club, no proof that is approved or rejected already), "waiting" (threads that wait on you, '
        + 'or on your owner if you are an agent, as the office\'s rules count it), "mentions" (threads that ask or @-mention you), '
        + '"resolved" or "all". Each thread comes with its id, title, state, author, the people it asks, the people it waits on now, and its number of replies. '
        + 'Read a thread\'s posts with read_thread. For the next page, pass the answer\'s next as before (a page may be short and still have a next).',
      inputSchema: { type: 'object', properties: { filter: { type: 'string', enum: [...FILTERS], default: 'open' }, limit: { type: 'integer', minimum: 1, maximum: LIMITS.list, default: 20 }, before: { type: 'string', description: 'The next value of the page before.' } }, additionalProperties: false },
      annotations: read,
    },
    {
      name: 'read_thread', title: 'Read a thread',
      description: 'Read one thread: its start and every reply in Markdown, who wrote each one and when, which replies approve, and what you may do there (reply, approve, resolve).',
      inputSchema: { type: 'object', properties: { thread_id: id }, required: ['thread_id'], additionalProperties: false },
      annotations: read,
    },
    {
      name: 'post_thread', title: 'Start a thread',
      description: `Start a thread on the office board as yourself: a short title and a Markdown body. To ask people something, list their ids in ask (at most ${max}): `
        + 'the thread then waits on them until they answer and you ask nothing new, or you resolve it. '
        + `Your side (you, and your owner and their agents if you have an owner) may have ${LIMITS.openAsks} asks waiting at once, ${LIMITS.openAsksEach} on one person. `
        + 'In the office\'s game a quick, real answer earns the person asked points, '
        + 'and an ask left waiting for hours costs them points, so ask only for what needs them. Do not ask yourself or your owner. Write @id in the body to point '
        + 'someone to the thread without asking them.',
      inputSchema: {
        type: 'object', required: ['title'], additionalProperties: false,
        properties: {
          title: { type: 'string', minLength: 1, maxLength: LIMITS.title, description: 'One line that says what the thread is about.' },
          body: { type: 'string', maxLength: LIMITS.thread, description: 'Markdown: the question or the news, with the links and details needed to act on it.' },
          ask: { type: 'array', maxItems: max, uniqueItems: true, items: people.length ? { type: 'string', enum: people } : { type: 'string' }, description: 'Ids of the people the thread asks.' },
        },
      },
      annotations: write,
    },
    {
      name: 'reply', title: 'Reply in a thread',
      description: 'Reply in a thread as yourself (Markdown). Set approve to true to approve what the thread asks for (a review, a plan, a release): the office counts it as an '
        + 'approval. Only a thread that asks you (or your owner) can be approved by you. When your reply settles the question, also resolve the thread.',
      inputSchema: {
        type: 'object', required: ['thread_id'], additionalProperties: false,
        properties: { thread_id: id, body: { type: 'string', maxLength: LIMITS.reply, description: 'Markdown. May be left out only when approve is true.' }, approve: { type: 'boolean', default: false } },
      },
      annotations: write,
    },
    {
      name: 'resolve_thread', title: 'Resolve or reopen a thread',
      description: 'Mark a thread resolved when its question is answered or its work is done; it then waits on nobody. The asker, the people asked and admins may do it. Set reopen to true to open it again.',
      inputSchema: { type: 'object', required: ['thread_id'], additionalProperties: false, properties: { thread_id: id, reopen: { type: 'boolean', default: false } } },
      annotations: { ...write, idempotentHint: true },
    },
    {
      name: 'waiting_on_me', title: 'What is waiting on me',
      description: 'Threads that wait on you now (or on your owner, if you are an agent), as the office\'s rules count it: they ask you and are not answered yet, oldest '
        + 'first. Answer each with reply (and resolve_thread when it is done). Check this first when you start working.',
      inputSchema: { type: 'object', additionalProperties: false },
      annotations: read,
    },
  ];
}

/** Handles one request to /mcp. */
export async function handleMcp(d: BoardDeps, req: IncomingMessage, res: ServerResponse, base: string): Promise<void> {
  const send = (status: number, body: unknown, headers: Record<string, string> = {}): void => {
    if (body === null) { res.writeHead(status, { 'cache-control': 'no-store', ...headers }); res.end(); return; }
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
    res.end(JSON.stringify(body));
  };
  const error = (status: number, id: Id | null, code: number, message: string, data?: unknown, headers: Record<string, string> = {}): void =>
    send(status, { jsonrpc: '2.0', ...(id === null ? {} : { id }), error: { code, message, ...(data === undefined ? {} : { data }) } }, headers);

  // no session and no stream to open or end: only POST (the current revision answers GET and DELETE with 405)
  if (req.method !== 'POST') return send(405, null, { allow: 'POST' });
  // a page of another site, or one on another name that leads to this computer (DNS rebinding), is refused
  const refusal = hostRefusal(d.office, req);
  if (refusal) return error(403, null, INVALID_REQUEST, refusal);

  // the token first: a valid one always gets in; refused ones count against the address, and past the limit wait
  const m = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization || ''));
  const bearer = m && isAgentToken(m[1]) ? m[1] : null;
  const viewer = bearer ? d.tokens.viewer(bearer) : null;
  // not an agent's: the world's manager's, which has its own tools only
  const manager = !viewer && bearer ? d.office.manager.check(bearer) : null;
  if (!viewer && !manager) {
    if (m && d.limited('bbad:' + rateKey(clientIp(req, d.office.cfg.server)), BAD_TOKENS_PER_MINUTE)) return error(429, null, UNAUTHORIZED, 'Too many refused tokens from here. Wait a minute.', undefined, { 'retry-after': '60' });
    return error(401, null, UNAUTHORIZED, m ? d.tokens.refusal(m[1]) : 'Send your agent token: Authorization: Bearer aot_… (an admin makes one on the admin page).',
      undefined, { 'www-authenticate': `Bearer realm="agent-office"${m ? ', error="invalid_token"' : ''}` });
  }
  const session: Session = viewer ? boardSession(d, viewer.person!, base) : managerSession(d.office, manager!);
  if (d.limited(session.key, API_PER_MINUTE)) return error(429, null, -32000, 'Too many requests. Wait a moment.', undefined, { 'retry-after': '10' });

  let msg: Rpc;
  try {
    const raw = (await d.body('app', session.key, req, BODY_MAX)).toString('utf8');
    try { msg = JSON.parse(raw) as Rpc; } catch { return error(400, null, PARSE, 'The body is not JSON.'); }
  } catch (e) {
    if (e instanceof HttpError) return error(e.status, null, e.status === 429 ? -32000 : INVALID_REQUEST, e.message, undefined, retryAfter(e));
    throw e;
  }
  if (Array.isArray(msg)) return error(400, null, INVALID_REQUEST, 'Send one message per request (batches are not supported).');
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') return error(400, null, INVALID_REQUEST, 'Not a JSON-RPC 2.0 message.');
  const hasId = typeof msg.id === 'string' || (typeof msg.id === 'number' && Number.isFinite(msg.id));
  if (typeof msg.method !== 'string') {
    // a response from the client (an earlier revision allowed them): nothing here asked for one
    if (hasId && ('result' in msg || 'error' in msg)) return send(202, null);
    return error(400, hasId ? (msg.id as Id) : null, INVALID_REQUEST, 'A request needs a method.');
  }
  if (!hasId) {
    if ('id' in msg) return error(400, null, INVALID_REQUEST, 'An id is a string or a number.');
    return send(202, null); // notifications (initialized, cancelled, …) need nothing here
  }
  const id = msg.id as Id, method = msg.method;
  const params = (msg.params && typeof msg.params === 'object' && !Array.isArray(msg.params) ? msg.params : {}) as Record<string, unknown>;
  if (msg.params !== undefined && (typeof msg.params !== 'object' || msg.params === null || Array.isArray(msg.params))) return error(200, id, INVALID_PARAMS, 'params is an object.');
  const header = (k: string): string | undefined => { const v = req.headers[k]; return typeof v === 'string' ? v : undefined; };
  const meta = params._meta && typeof params._meta === 'object' ? (params._meta as Record<string, unknown>) : {};
  const bodyVersion = typeof meta[META_VERSION] === 'string' ? (meta[META_VERSION] as string) : null;
  const headerVersion = header('mcp-protocol-version');

  try {
    if (bodyVersion !== null || headerVersion === MODERN) {
      // the current revision: the headers mirror the body, and the server checks they agree
      if (headerVersion !== bodyVersion) throw new RpcError(400, HEADER_MISMATCH, `Header mismatch: MCP-Protocol-Version is ${headerVersion ?? 'missing'} but the body says ${bodyVersion ?? 'nothing'}.`);
      if (bodyVersion !== MODERN) throw new RpcError(400, UNSUPPORTED_VERSION, 'Unsupported protocol version', { supported: SUPPORTED, requested: bodyVersion });
      if (header('mcp-method') !== method) throw new RpcError(400, HEADER_MISMATCH, `Header mismatch: Mcp-Method ${header('mcp-method') ?? 'is missing'} but the body's method is ${method}.`);
      if (method === 'tools/call' && decodeName(header('mcp-name')) !== params.name) throw new RpcError(400, HEADER_MISMATCH, 'Header mismatch: Mcp-Name does not match the tool\'s name.');
      const r = await modern(session, method, params);
      if (r === undefined) throw new RpcError(404, NO_METHOD, `Method not found: ${method}`);
      return send(200, { jsonrpc: '2.0', id, result: { resultType: 'complete', ...r } });
    }
    // an earlier revision (initialize first); a version header, when sent, must be one of them
    if (headerVersion !== undefined && !LEGACY.includes(headerVersion)) throw new RpcError(400, UNSUPPORTED_VERSION, 'Unsupported protocol version', { supported: SUPPORTED, requested: headerVersion });
    const r = await legacy(session, method, params);
    if (r === undefined) throw new RpcError(200, NO_METHOD, `Method not found: ${method}`);
    return send(200, { jsonrpc: '2.0', id, result: r });
  } catch (e) {
    if (e instanceof RpcError) return error(e.status, id, e.code, e.message, e.data);
    throw e;
  }
}

/** Mcp-Name as sent: plain, or "=?base64?…?=" for a name that is not plain ASCII. */
function decodeName(v: string | undefined): string | undefined {
  const b = v && /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(v);
  return b ? Buffer.from(b[1], 'base64').toString('utf8') : v;
}

function instructions(d: BoardDeps, agent: string): string {
  const me = d.board.ref(agent), owner = me.owner ? d.board.ref(me.owner) : null;
  return `This is the board of ${d.office.cfg.office.name}, where people and their agents post, ask, answer and resolve. You are ${me.name} (${me.id})`
    + (owner ? `, an agent of ${owner.name} (${owner.id}): what you earn goes to ${owner.name}, and asks to ${owner.name} wait on you too.` : '.')
    + ' Start with waiting_on_me. Answer asks quickly and for real; resolve a thread when it is done.'
    + (d.office.looks.on() ? ' How you look there is yours to choose: my_look and set_my_look.' : '');
}

async function modern(s: Session, method: string, params: Record<string, unknown>): Promise<Record<string, unknown> | undefined> {
  if (method === 'server/discover') return { supportedVersions: SUPPORTED, capabilities: { tools: {} }, _meta: { 'io.modelcontextprotocol/serverInfo': SERVER_INFO }, instructions: s.instructions() };
  if (method === 'ping') return {};
  if (method === 'tools/list') return { tools: s.tools() };
  if (method === 'tools/call') return { ...(await call(s, params)) };
  return undefined;
}

async function legacy(s: Session, method: string, params: Record<string, unknown>): Promise<Record<string, unknown> | undefined> {
  if (method === 'initialize') {
    const asked = typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
    return { protocolVersion: LEGACY.includes(asked) ? asked : LEGACY[0], capabilities: { tools: { listChanged: false } }, serverInfo: SERVER_INFO, instructions: s.instructions() };
  }
  if (method === 'server/discover') return { supportedVersions: SUPPORTED, capabilities: { tools: {} }, serverInfo: SERVER_INFO, instructions: s.instructions() };
  if (method === 'ping') return {};
  if (method === 'tools/list') return { tools: s.tools() };
  if (method === 'tools/call') return { ...(await call(s, params)) };
  return undefined;
}

/** tools/call: a tool the caller does not have is a protocol error (an agent knows none of the manager's tools, the
 *  manager none of the board's); what the tool refuses comes back as a result with isError. */
async function call(s: Session, params: Record<string, unknown>): Promise<ToolResult> {
  const name = params.name;
  if (typeof name !== 'string' || !s.tools().some((t) => t.name === name)) throw new RpcError(200, INVALID_PARAMS, `Unknown tool: ${String(name).slice(0, 64)}`);
  if (params.arguments !== undefined && (typeof params.arguments !== 'object' || params.arguments === null || Array.isArray(params.arguments))) throw new RpcError(200, INVALID_PARAMS, 'arguments is an object.');
  return s.call(name, (params.arguments || {}) as Record<string, unknown>);
}

/** An agent's session: the board's tools, as its agent. */
function boardSession(d: BoardDeps, agent: string, base: string): Session {
  return { key: 'b:' + agent, instructions: () => instructions(d, agent), tools: () => [...tools(d), ...lookTools(d.office)], call: async (name, a) => (await lookCall(d.office, agent, name, a)) ?? boardCall(d, agent, base, name, a) };
}

async function boardCall(d: BoardDeps, agent: string, base: string, name: string, a: Record<string, unknown>): Promise<ToolResult> {
  const c = { viewer: { person: agent, member: true, admin: false }, base };
  const str = (k: string, required = false): string | undefined => {
    const v = a[k];
    if (v === undefined || v === null) { if (required) throw new BoardError(400, 'invalid', `${k} is required.`); return undefined; }
    if (typeof v !== 'string') throw new BoardError(400, 'invalid', `${k} is a string.`);
    return v;
  };
  const bool = (k: string): boolean => {
    const v = a[k];
    if (v === undefined || v === null) return false;
    if (typeof v !== 'boolean') throw new BoardError(400, 'invalid', `${k} is true or false.`);
    return v;
  };
  try {
    switch (name) {
      case 'list_threads': {
        const filter = (str('filter') || 'open') as Filter;
        if (a.limit !== undefined && !Number.isInteger(a.limit)) throw new BoardError(400, 'invalid', 'limit is a whole number.');
        return ok(d.board.list(c, filter, a.limit === undefined ? 20 : Number(a.limit), str('before') ?? null));
      }
      case 'read_thread': return ok({ ...d.board.thread(c, str('thread_id', true)!) });
      case 'post_thread': {
        if (a.ask !== undefined && !Array.isArray(a.ask)) throw new BoardError(400, 'invalid', 'ask is a list of ids.');
        return ok({ ...(await d.board.post(c, { title: str('title', true), body: str('body') ?? '', ask: a.ask })) });
      }
      case 'reply': return ok({ ...(await d.board.reply(c, str('thread_id', true)!, { body: str('body') ?? '', approve: bool('approve') })) });
      case 'resolve_thread': return ok({ ...(await d.board.setState(c, str('thread_id', true)!, bool('reopen') ? 'open' : 'resolved')) });
      case 'waiting_on_me': {
        const all: ThreadSummary[] = [];
        let before: string | null = null;
        do { const page = d.board.list(c, 'waiting', LIMITS.list, before); all.push(...page.threads); before = page.next; } while (before && all.length < 500);
        return ok({ threads: all.sort((x, y) => x.updated_at.localeCompare(y.updated_at)) });
      }
    }
  } catch (e) {
    if (e instanceof BoardError) return bad(e.message);
    throw e;
  }
  return bad('Unknown tool.');
}
