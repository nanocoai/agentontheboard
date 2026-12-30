// The board's web API (spec/docs/board.md, spec/v0/board.schema.json), under /v0/board. Callers send a bearer
// token: a person's sign-in (the apps' access token) or an agent's own token (tokens.ts), which acts only as its
// agent. Answers are JSON; errors are { error: { code, message } }.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Office } from '../office.ts';
import type { Viewer } from '../types.ts';
import { Board, BoardError, FILTERS, LIMITS, type Filter } from './board.ts';
import { AgentTokens, isAgentToken } from './tokens.ts';
import { HttpError, sendJson, clientIp, rateKey, originOf, isLoopbackHost } from '../web.ts';
import type { OpenLimiter, Place } from '../limits.ts';
import { plainWords } from '../one-line.ts';
import { AuthError } from '../auth.ts';
import { activityOn } from '../activity/activity.ts';

export interface BoardDeps {
  office: Office;
  board: Board;
  tokens: AgentTokens;
  /** The office's sign-in check for people (auth.ts). */
  person(req: IncomingMessage): Promise<Viewer>;
  /** Counts a hit; true when the key is over `max` a minute (the office's shared limiter). */
  limited(key: string, max: number): boolean;
  /** True when the key already has `max` hits this minute (counts nothing). */
  over(key: string, max: number): boolean;
  /** What is open at once: files that come in (looks/api.ts), and what the two below count. */
  open: OpenLimiter;
  /** A request's body (web.ts readBody), of which only a few come in at once: for each `who` (a person, an address) and
   *  for all of this `kind`. HttpError 429 when none of them ends in time for this one. */
  body(kind: BodyKind, who: string, req: IncomingMessage, max?: number): Promise<Buffer>;
  /** A turn to send a file to `who`, before it is read; given back when all of it went out (web.ts sendPieces). A person
   *  has a few at once, so files that nobody reads do not pile up. HttpError 429 when no turn comes in time. */
  out(who: string): Promise<Place>;
}
/** Bodies that anybody may send (a tool's hook), forms of the pages, and what the apps and agents send. Each kind has places
 *  of its own, so a flood of one keeps nobody out of the others. */
export type BodyKind = 'hook' | 'form' | 'app';

/** Requests a minute per person or agent, and refused tokens a minute per address. */
export const API_PER_MINUTE = 120, BAD_TOKENS_PER_MINUTE = 20;
const BODY_MAX = 256 * 1024;

/** Why a request may not reach the board from where it came, or null when it may. A page in a browser may send it
 * (a DNS-rebinding page too: another name that leads to this computer), so: with server.public_url, an Origin (when
 * sent) must be the public_url's; without it, only this computer's names (localhost, 127.x.x.x, [::1]) in Host (or
 * X-Forwarded-Host behind a trusted proxy) and in Origin, as the MCP spec advises for local servers. Agents and
 * scripts send no Origin. */
export function hostRefusal(o: Office, req: IncomingMessage): string | null {
  const origin = req.headers.origin, s = o.cfg.server;
  if (s.public_url) return origin === undefined || origin === originOf(s.public_url) ? null : 'Requests from pages of other sites are refused.';
  const fwd = req.headers['x-forwarded-host'];
  const host = String((s.trust_proxy && typeof fwd === 'string' ? fwd.split(',')[0].trim() : req.headers.host) || '');
  let name = '';
  try { name = new URL('http://' + host).hostname; } catch { /* not a host */ }
  if (!name || !isLoopbackHost(name)) return 'This office has no server.public_url, so its board answers only on this computer (localhost). Set server.public_url to use it under another name.';
  if (origin === undefined) return null;
  let o2: URL | null = null;
  try { o2 = new URL(origin); } catch { /* not an origin */ }
  return o2 && isLoopbackHost(o2.hostname) && o2.host === new URL('http://' + host).host ? null : 'Requests from pages of other sites are refused.';
}

/** The viewer of a board request: an agent token is checked as one (never as a sign-in), anything else by auth. A
 *  token that is refused counts against the caller's address; past BAD_TOKENS_PER_MINUTE such a request gets 429.
 *  Valid tokens and sign-ins are never held back by it (agents on one computer share an address). The world's
 *  manager's token is valid and still gets 403 here: it has its own tools on the MCP endpoint and nothing else. */
export async function boardViewer(d: BoardDeps, req: IncomingMessage): Promise<Viewer> {
  const m = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization || ''));
  const refused = (e: AuthError): never => {
    if (d.limited('bbad:' + rateKey(clientIp(req, d.office.cfg.server)), BAD_TOKENS_PER_MINUTE)) throw new BoardError(429, 'rate_limited', 'Too many refused tokens from here. Wait a minute.', 60);
    throw e;
  };
  if (m && isAgentToken(m[1])) {
    const agent = d.tokens.viewer(m[1]);
    if (agent) return agent;
    if (d.office.manager.check(m[1], false)) throw new BoardError(403, 'forbidden', 'This is the world\'s manager\'s token: it works only with its own tools, on the MCP endpoint.');
    return refused(new AuthError(401, d.tokens.refusal(m[1])));
  }
  try { return await d.person(req); }
  catch (e) { if (e instanceof AuthError && e.status === 401 && m) refused(e); throw e; }
}

/** Answers /v0/board requests; false for other paths. */
export async function boardApi(d: BoardDeps, req: IncomingMessage, res: ServerResponse, url: URL, base: string): Promise<boolean> {
  const path = url.pathname, method = req.method || 'GET';
  if (path !== '/v0/board' && !path.startsWith('/v0/board/')) return false;
  let agent = false; // who asks is an agent: it reads plain words, as its tools give them (tool-result.ts)
  const answer = (status: number, doc: unknown, headers: Record<string, string> = {}): void => sendJson(res, status, agent ? plainWords(doc) : doc, headers);
  const fail = (status: number, code: string, message: string, headers: Record<string, string> = {}): void => answer(status, { error: { code, message } }, headers);
  try {
    const refusal = hostRefusal(d.office, req);
    if (refusal) { fail(403, 'forbidden', refusal); return true; }
    const viewer = await boardViewer(d, req);
    agent = !!viewer.person && d.office.ids.people.get(viewer.person)?.kind === 'agent';
    if (d.limited('b:' + (viewer.person || rateKey(clientIp(req, d.office.cfg.server))), API_PER_MINUTE)) { fail(429, 'rate_limited', 'Too many requests. Wait a moment.', { 'retry-after': '10' }); return true; }
    const c = { viewer, base };
    if (path === '/v0/board' && method === 'GET') {
      if (!d.board.source()) throw new BoardError(404, 'not_found', 'This office has no board.');
      answer(200, {
        office: d.office.cfg.office.name, me: viewer.person ? d.board.ref(viewer.person) : null, can_read: d.board.canRead(viewer),
        people: d.board.askable().map((p) => d.board.ref(p.id)), filters: FILTERS, limits: { ...LIMITS, ask: d.office.cfg.rules.waits.max_targets },
        // a world that counts real activity: who reads proof photos now (the apps tell a person before their first
        // photo to this checker)
        ...(activityOn(d.office) ? { proof_checker: d.office.manager.checkerDoc() } : {}),
      });
      return true;
    }
    if (path === '/v0/board/threads' && method === 'GET') {
      const q = url.searchParams;
      answer(200, d.board.list(c, (q.get('filter') || 'open') as Filter, Number(q.get('limit') || 30), q.get('before')));
      return true;
    }
    if (path === '/v0/board/threads' && method === 'POST') {
      answer(201, await d.board.post(c, await body(d, viewer, req)));
      return true;
    }
    const m = /^\/v0\/board\/threads\/([A-Za-z0-9_-]{1,64})(?:\/(replies|resolve|reopen))?$/.exec(path);
    if (m && !m[2] && method === 'GET') { answer(200, d.board.thread(c, m[1])); return true; }
    if (m && m[2] === 'replies' && method === 'POST') { answer(201, await d.board.reply(c, m[1], await body(d, viewer, req))); return true; }
    if (m && (m[2] === 'resolve' || m[2] === 'reopen') && method === 'POST') { answer(200, await d.board.setState(c, m[1], m[2] === 'resolve' ? 'resolved' : 'open')); return true; }
    fail(m || path === '/v0/board/threads' || path === '/v0/board' ? 405 : 404, m ? 'method_not_allowed' : 'not_found', m ? 'Use GET or POST as the spec says.' : 'No such board endpoint.');
  } catch (e) {
    if (e instanceof BoardError) fail(e.status, e.code, e.message, e.status === 429 ? { 'retry-after': String(e.retry ?? 30) } : {});
    else if (e instanceof AuthError) fail(e.status, e.status === 401 ? 'unauthorized' : 'forbidden', e.message, e.status === 401 ? { 'www-authenticate': 'Bearer realm="agent-office"' } : {});
    else if (e instanceof HttpError) fail(e.status, errorCode(e), e.message, retryAfter(e));
    else throw e;
  }
  return true;
}

/** The code and the Retry-After of a body that did not come (web.ts readBody, BoardDeps.body). */
export const errorCode = (e: HttpError): string => (e.status === 413 ? 'too_large' : e.status === 429 ? 'rate_limited' : 'invalid');
export const retryAfter = (e: HttpError): Record<string, string> => (e.retry ? { 'retry-after': String(e.retry) } : {});

async function body(d: BoardDeps, viewer: Viewer, req: IncomingMessage): Promise<Record<string, unknown>> {
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'Send JSON (Content-Type: application/json).');
  let v: unknown;
  try { v = JSON.parse((await d.body('app', viewer.person || rateKey(clientIp(req, d.office.cfg.server)), req, BODY_MAX)).toString('utf8')); } catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(400, 'The body is not JSON.'); }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new HttpError(400, 'The body is a JSON object.');
  return v as Record<string, unknown>;
}
