// The files of looks over the web (spec/docs/looks.md): POST /v0/files keeps one, GET /v0/files/<id> gives it back. For the
// members of the office, people and agents (each with its own token), and nobody else: a page of another site has no token
// (in an office without sign-in it is refused as the board refuses it). A file is named by what is in it, so it never
// changes and a page asks for it once.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { BoardDeps } from '../board/api.ts';
import { boardViewer, errorCode, hostRefusal, retryAfter } from '../board/api.ts';
import { BoardError } from '../board/board.ts';
import { AuthError } from '../auth.ts';
import { HttpError, readBody, sendPieces } from '../web.ts';
import { FileError } from './picture.ts';
import { MODEL } from './model.ts';

/** Files that one person and their agents may send in a minute (in a day: looks.ts FILES), and that one may ask for. */
export const SENT_PER_MINUTE = 10, READ_PER_MINUTE = 600;
/** Files that may come in at once: from one person and their agents, and in the whole office. One more waits this long. */
export const IN_EACH = 2, IN_ALL = 12;
const IN_TURN_MS = 5_000;
/** Up to here the rest of a file that is too large still comes in (and is dropped), so that who sent it can read why. */
const HEAR_OUT = 64 * 1024 * 1024;
/** A drawing that somebody opens by its address: nothing in it runs, and it loads nothing. */
const NOTHING_RUNS = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";

/** Answers /v0/files; false for other paths. */
export async function fileRoutes(d: BoardDeps, req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  const path = url.pathname, method = req.method || 'GET', looks = d.office.looks;
  if (path !== '/v0/files' && !path.startsWith('/v0/files/')) return false;
  const answer = (status: number, doc: unknown, headers: Record<string, string> = {}): void => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }); res.end(JSON.stringify(doc)); };
  const fail = (status: number, code: string, message: string, headers: Record<string, string> = {}): void => answer(status, { error: { code, message } }, headers);
  try {
    if (!looks.on()) { fail(404, 'not_found', 'This office has no files.'); return true; }
    const refusal = d.office.cfg.auth.type === 'none' ? hostRefusal(d.office, req) : null;
    if (refusal) { fail(403, 'forbidden', refusal); return true; }
    const viewer = await boardViewer(d, req), me = viewer.person;
    if (!me || !viewer.member || !d.office.ids.people.has(me)) { fail(403, 'forbidden', 'Only members of this office have its files.'); return true; }
    if (path === '/v0/files') {
      if (method !== 'POST') { fail(405, 'method_not_allowed', 'Send a file with POST.', { allow: 'POST' }); return true; }
      const payer = looks.payer(me), said = Number(req.headers['content-length']);
      if (d.limited('f:' + payer, SENT_PER_MINUTE)) { fail(429, 'rate_limited', 'Too many files at once. Wait a minute.', { 'retry-after': '60' }); return true; }
      // before a byte is read: too large by its own word, or no room for it
      if (said > MODEL.bytes) { fail(413, 'too_large', 'A file is at most 4 MB.', said > HEAR_OUT ? { connection: 'close' } : {}); return true; }
      looks.room(payer, 0, d.office.now());
      const place = await d.open.wait([[`in ${payer}`, IN_EACH], ['in', IN_ALL]], IN_TURN_MS);
      if (!place) { fail(429, 'rate_limited', `Too many files at once: at most ${IN_EACH}. Try again in a moment.`, { 'retry-after': '5' }); return true; }
      try { answer(200, await looks.keep(me, await readBody(req, MODEL.bytes))); } finally { place(); }
      return true;
    }
    const id = path.slice('/v0/files/'.length);
    if (method !== 'GET') { fail(405, 'method_not_allowed', 'A file never changes: only GET.', { allow: 'GET' }); return true; }
    if (d.limited('g:' + me, READ_PER_MINUTE)) { fail(429, 'rate_limited', 'Too many files at once. Wait a moment.', { 'retry-after': '10' }); return true; }
    const headers = { etag: `"${id}"`, 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'content-security-policy': NOTHING_RUNS };
    const f = looks.file(id);
    if (!f) { fail(404, 'not_found', 'There is no such file.'); return true; }
    if (req.headers['if-none-match'] === headers.etag) { res.writeHead(304, headers); res.end(); return true; }
    const place = await d.out(looks.payer(me));
    try {
      const pieces = await d.office.runtime.files.pieces(f.id, f.size);
      if (!pieces) { fail(404, 'not_found', 'There is no such file.'); return true; }
      res.writeHead(200, { ...headers, 'content-type': f.type, 'content-length': f.size });
      await (d.office.runtime.sendPieces ?? sendPieces)(res, pieces);
    } finally { place(); }
  } catch (e) {
    if (e instanceof FileError) fail(e.status, e.code, e.message, e.status === 429 ? { 'retry-after': '3600' } : {});
    else if (e instanceof BoardError) fail(e.status, e.code, e.message, e.status === 429 ? { 'retry-after': String(e.retry ?? 30) } : {});
    else if (e instanceof AuthError) fail(e.status, e.status === 401 ? 'unauthorized' : 'forbidden', e.message, e.status === 401 ? { 'www-authenticate': 'Bearer realm="agent-office"' } : {});
    else if (e instanceof HttpError) fail(e.status, errorCode(e), e.status === 413 ? 'A file is at most 4 MB.' : e.message, retryAfter(e));
    else throw e;
  }
  return true;
}
