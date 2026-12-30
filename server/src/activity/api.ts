// The world's web API: /v0/activity, a person's own activity (spec/docs/activity.md); the proof endpoints under
// /v0/board/proofs (spec/docs/board.md, Proof); and /api/league, the hosting service's numbers (spec/docs/league.md).
// Errors are { error: { code, message } } as on the board; /api/league answers as the server's other routes.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { boardViewer, errorCode, hostRefusal, retryAfter, API_PER_MINUTE, type BoardDeps } from '../board/api.ts';
import { BoardError } from '../board/board.ts';
import { isAgentToken } from '../board/tokens.ts';
import { forgetOwner } from '../board/agent-ids.ts';
import { AuthError } from '../auth.ts';
import { HttpError, readBody, sendJson, sendPieces, inPieces, clientIp, rateKey } from '../web.ts';
import { log } from '../log.ts';
import { activityOn, UPLOAD_DAYS, type DayInput, type Session } from './activity.ts';
import { addDays, isDate, kindOf, KIND_WORD } from './sport.ts';
import { leagueDoc } from './league.ts';
import { say } from '../words.ts';
import type { ProofInput } from './proofs.ts';

/** Requests a minute per person on /v0/activity; wrong hub tokens a minute per address. */
export const ACTIVITY_PER_MINUTE = 20, LEAGUE_BAD_PER_MINUTE = 10;
/** A proof post: at most 7 MB, sent in at most two minutes (a slow phone link), read only once its sender may post. Of
 *  one that is not kept, at most 64 MB are read and dropped (readStart): far more than a usual phone photo. */
export const PROOF_BODY = 7 * 1024 * 1024, UPLOAD_MS = 120_000, DROP_BODY = 64 * 1024 * 1024;
const ACTIVITY_BODY = 64 * 1024;

type Fail = (status: number, code: string, message: string, headers?: Record<string, string>) => void;

/** Answers the world's routes; false for other paths. */
export async function worldRoutes(d: BoardDeps, req: IncomingMessage, res: ServerResponse, url: URL, base: string): Promise<boolean> {
  const path = url.pathname;
  if (path === '/api/league') { league(d, req, res); return true; }
  if (path !== '/v0/activity' && path !== '/v0/board/proofs' && !path.startsWith('/v0/board/proofs/')) return false;
  const fail: Fail = (status, code, message, headers = {}) => sendJson(res, status, { error: { code, message } }, headers);
  try {
    if (path === '/v0/activity') await activity(d, req, res, url, fail);
    else await proofs(d, req, res, url, base, fail);
  } catch (e) {
    if (e instanceof BoardError) fail(e.status, e.code, e.message, e.status === 429 ? { 'retry-after': String(e.retry ?? 30) } : {});
    // a full world's refusal is forbidden here, with its words (the error codes are the board's)
    else if (e instanceof AuthError) fail(e.status, e.status === 401 ? 'unauthorized' : 'forbidden', e.message, e.status === 401 ? { 'www-authenticate': 'Bearer realm="agent-office"' } : {});
    else if (e instanceof HttpError) fail(e.status, errorCode(e), e.message, retryAfter(e));
    else throw e;
  }
  return true;
}

// ---- /v0/activity ----

async function activity(d: BoardDeps, req: IncomingMessage, res: ServerResponse, url: URL, fail: Fail): Promise<void> {
  const o = d.office, method = req.method || 'GET';
  if (!activityOn(o)) return fail(404, 'not_found', 'This world does not count activity.');
  if (!['GET', 'POST', 'DELETE'].includes(method)) return fail(405, 'method_not_allowed', 'Use GET, POST or DELETE.');
  // like /v0/actions: a person's own sign-in, from the apps (phones on any address), so no host guard (the board's)
  const bearer = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization || ''));
  if (bearer && isAgentToken(bearer[1])) throw new AuthError(403, 'Agents have no activity: use your own sign-in.');
  const v = await d.person(req);
  if (!v.person || !v.member) throw new AuthError(401, 'Sign in first.');
  if (o.ids.people.get(v.person)?.kind !== 'human') throw new AuthError(403, 'Only people have activity.');
  if (d.limited('act:' + v.person, ACTIVITY_PER_MINUTE)) return fail(429, 'rate_limited', 'Too many requests. Wait a minute.', { 'retry-after': '30' });
  const A = o.activity, me = v.person;
  if (method === 'GET') {
    const q = url.searchParams, to = q.get('to') || A.today(), from = q.get('from') || addDays(isDate(to) ? to : A.today(), -(UPLOAD_DAYS - 1));
    if (!isDate(from) || !isDate(to) || from > to) return fail(400, 'invalid', 'from and to are days (YYYY-MM-DD), from before to.');
    return sendJson(res, 200, { from, to, days: A.records(me, from, to) });
  }
  if (method === 'DELETE') {
    // the store's part in one transaction: when a part fails, nothing of it is gone. The Game Master's past posts leave
    // the person out too (gm/game-master.ts, forget). The photos' files go once it is kept
    const { days, files } = o.store.tx(() => {
      const days = A.deleteAll(me), files = A.proofs.deleteAll(me);
      o.gm.forget(me);
      return { days, files };
    });
    const photos = A.proofs.removePhotos(files);
    // the record of the agents an admin removed no longer names them (board/agent-ids.ts): their agents' replies have
    // just lost their text
    forgetOwner(o, me);
    o.store.whenDurable(() => log.info('activity deleted', { person: me })); // ids only: how many days a person had is theirs
    return sendJson(res, 200, { deleted: { days, photos } });
  }
  const days = upload(await jsonBody(d, me, req, ACTIVITY_BODY));
  const r = A.save(me, 'health_connect', days);
  const summary = A.summary(me);
  sendJson(res, 200, { ...r, summary: { ...summary, xp_today: summary.today.xp } });
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const whole = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** The days of an upload (activity.schema.json#/$defs/upload); 400 names the first field that is wrong. */
export function upload(b: Record<string, unknown>): DayInput[] {
  const bad = (m: string): never => { throw new BoardError(400, 'invalid', m); };
  for (const k of Object.keys(b)) if (k !== 'source' && k !== 'days') bad(`Unknown field: ${k}.`);
  if (b.source !== 'health_connect') bad(b.source === 'photo' || b.source === 'peer' ? 'Photo and peer minutes come only from proof posts on the board.' : 'source is health_connect.');
  if (!Array.isArray(b.days) || !b.days.length || b.days.length > UPLOAD_DAYS) bad(`days holds 1 to ${UPLOAD_DAYS} days.`);
  const seen = new Set<string>();
  return (b.days as unknown[]).map((x, i): DayInput => {
    const at = `days[${i}]`;
    if (!isObj(x)) return bad(`${at} is an object.`);
    for (const k of Object.keys(x)) if (!['date', 'active_minutes', 'sessions'].includes(k)) bad(`${at}: unknown field ${k}.`);
    if (!isDate(x.date)) bad(`${at}.date is a day, as YYYY-MM-DD.`);
    const date = x.date as string;
    if (seen.has(date)) bad(`${at}.date: ${date} is there twice.`);
    seen.add(date);
    if (!whole(x.active_minutes, 0, 1440)) bad(`${at}.active_minutes is a whole number from 0 to 1440.`);
    const list = x.sessions ?? [];
    if (!Array.isArray(list) || list.length > 20) bad(`${at}.sessions holds at most 20 sessions.`);
    const sessions = (list as unknown[]).map((s, j): Session => {
      const sa = `${at}.sessions[${j}]`;
      if (!isObj(s)) return bad(`${sa} is an object.`);
      for (const k of Object.keys(s)) if (!['kind', 'minutes', 'distance_m', 'avg_hr'].includes(k)) bad(`${sa}: unknown field ${k}.`);
      if (typeof s.kind !== 'string' || !KIND_WORD.test(s.kind)) bad(`${sa}.kind is a word such as padel or running.`);
      if (!whole(s.minutes, 1, 1440)) bad(`${sa}.minutes is a whole number from 1 to 1440.`);
      if (s.distance_m !== undefined && !(typeof s.distance_m === 'number' && s.distance_m >= 0 && s.distance_m <= 500_000)) bad(`${sa}.distance_m is metres, from 0 to 500000.`);
      if (s.avg_hr !== undefined && !whole(s.avg_hr, 30, 230)) bad(`${sa}.avg_hr is a whole number from 30 to 230.`);
      return { kind: kindOf(s.kind as string), minutes: s.minutes as number, ...(s.distance_m !== undefined ? { distance_m: Math.round(s.distance_m as number) } : {}), ...(s.avg_hr !== undefined ? { avg_hr: s.avg_hr as number } : {}) };
    });
    return { date, active_minutes: x.active_minutes as number, sessions };
  });
}

async function jsonBody(d: BoardDeps, me: string, req: IncomingMessage, max: number): Promise<Record<string, unknown>> {
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'Send JSON (Content-Type: application/json).');
  let v: unknown;
  try { v = JSON.parse((await d.body('app', me, req, max)).toString('utf8')); } catch (e) { if (e instanceof HttpError) throw e.status === 413 ? new HttpError(413, 'The body is too large.') : e; throw new HttpError(400, 'The body is not JSON.'); }
  if (!isObj(v)) throw new HttpError(400, 'The body is a JSON object.');
  return v;
}

// ---- /v0/board/proofs ----

async function proofs(d: BoardDeps, req: IncomingMessage, res: ServerResponse, url: URL, base: string, fail: Fail): Promise<void> {
  const o = d.office, path = url.pathname, method = req.method || 'GET';
  const refusal = hostRefusal(o, req);
  if (refusal) return fail(403, 'forbidden', refusal);
  if (!activityOn(o) || !d.board.source()) return fail(404, 'not_found', 'This world does not count activity.');
  const viewer = await boardViewer(d, req);
  if (d.limited('b:' + (viewer.person || rateKey(clientIp(req, o.cfg.server))), API_PER_MINUTE)) return fail(429, 'rate_limited', 'Too many requests. Wait a moment.', { 'retry-after': '10' });
  const c = { viewer, base }, P = o.activity.proofs;
  if (path === '/v0/board/proofs') {
    if (method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.');
    // who posts, before the body is read; then one post per person at a time
    P.mayPost(viewer);
    const end = P.startUpload(viewer.person!);
    try { sendJson(res, 201, await P.post(d.board, c, await proofBody(req))); } finally { end(); }
    return;
  }
  const m = /^\/v0\/board\/proofs\/([A-Za-z0-9_-]{1,64})\/(image|reject)$/.exec(path);
  if (m && m[2] === 'image' && method === 'GET') {
    if (!d.board.canRead(viewer)) throw new BoardError(viewer.person ? 403 : 401, viewer.person ? 'forbidden' : 'unauthorized', viewer.person ? 'You cannot read this board.' : 'Sign in first.');
    const place = await d.out(viewer.person || rateKey(clientIp(req, o.cfg.server)));
    try {
      const img = await P.image(m[1], viewer);
      if (img === 'forbidden') return fail(403, 'forbidden', 'Only its author, an admin, or a teammate who may approve it sees this photo.');
      if (!img) return fail(404, 'not_found', say(o.cfg.world.theme, 'This proof has no photo.'));
      await sendPhoto(d, res, img);
    } finally { place(); }
    return;
  }
  if (m && m[2] === 'reject' && method === 'POST') { sendJson(res, 200, P.reject(d.board, c, m[1])); return; }
  fail(m ? 405 : 404, m ? 'method_not_allowed' : 'not_found', m ? 'Use GET for the photo and POST to reject.' : 'No such proof endpoint.');
}

/** A proof's photo as the answer. no-store: the app shows it while the thread is open, and no copy stays on the device (an
 *  app in a browser gets it through the browser's cache). */
export function sendPhoto(d: BoardDeps, res: ServerResponse, img: { body: Buffer; type: string }): Promise<void> {
  res.writeHead(200, { 'content-type': img.type, 'content-length': img.body.length, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" });
  return (d.office.runtime.sendPieces ?? sendPieces)(res, inPieces(img.body));
}

/** A proof post's body: at most PROOF_BODY bytes in at most `ms` (a post that is too slow ends: it holds memory and
 *  its sender's turn). A declared length over the limit is refused before anything is read. */
export async function readUpload(req: IncomingMessage, ms = UPLOAD_MS): Promise<Buffer> {
  try { return await readBody(req, PROOF_BODY, { ms }); } catch (e) {
    const why = e instanceof HttpError ? { 413: 'The post is larger than 7 MB.', 408: 'The post took too long to arrive.' }[e.status] : null;
    throw why ? new HttpError((e as HttpError).status, why) : e;
  }
}
/** The start of a post that is not kept whole (at most `max` bytes), for what was typed in it: the board page's form has
 *  the photo last. The rest is read and dropped before the answer, for at most `ms`: a browser shows the answer only once
 *  it has sent its whole post, and a hosted world's runtime closes the connection of a post that nobody reads, so the
 *  answer would be lost. A post that goes on past `most` bytes is cut off: nobody keeps a world busy with one. */
export function readStart(req: IncomingMessage, max = 64 * 1024, ms = UPLOAD_MS, most = DROP_BODY): Promise<Buffer> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let n = 0;
    const done = (): void => {
      clearTimeout(timer);
      req.off('data', take);
      req.resume();
      resolve(Buffer.concat(chunks).subarray(0, max));
    };
    const take = (c: Buffer): void => {
      if (n < max) chunks.push(c);
      n += c.length;
      if (n > most) { done(); req.destroy(); }
    };
    const timer = setTimeout(done, ms);
    req.on('data', take);
    for (const e of ['end', 'close', 'error']) req.once(e, done);
  });
}
/** Base64 with any white space (line breaks) in it; a check in one pass, whatever the text is. */
export function base64Photo(s: string): Buffer | null {
  const t = s.replace(/\s+/g, '');
  return /^[A-Za-z0-9+/]*={0,2}$/.test(t) ? Buffer.from(t, 'base64') : null;
}

/** A proof post: JSON with the photo in base64 (board.schema.json#/$defs/new_proof), or a form with the photo as the
 *  file part image. The route checks who posts first. */
export async function proofBody(req: IncomingMessage): Promise<ProofInput> {
  const ct = String(req.headers['content-type'] || ''), type = ct.split(';')[0].trim().toLowerCase();
  if (type === 'multipart/form-data') {
    const parts = multipart(await readUpload(req), ct), field = (n: string): string | undefined => { const p = parts.find((x) => x.name === n && x.filename === null); return p ? p.data.toString('utf8') : undefined; };
    const img = parts.find((x) => x.name === 'image');
    return { date: field('date'), minutes: field('minutes'), kind: field('kind'), text: field('text'), image: img && img.data.length ? img.data : null };
  }
  if (type !== 'application/json') throw new HttpError(415, 'Send JSON (Content-Type: application/json) or a form (multipart/form-data).');
  let v: unknown;
  try { v = JSON.parse((await readUpload(req)).toString('utf8')); } catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(400, 'The body is not JSON.'); }
  if (!isObj(v)) throw new HttpError(400, 'The body is a JSON object.');
  const b = v;
  for (const k of Object.keys(b)) if (!['date', 'minutes', 'kind', 'text', 'image'].includes(k)) throw new BoardError(400, 'invalid', `Unknown field: ${k}.`);
  let image: Buffer | null = null;
  if (b.image !== undefined && b.image !== null && b.image !== '') {
    image = typeof b.image === 'string' ? base64Photo(b.image) : null;
    if (!image) throw new BoardError(400, 'invalid', 'image is the photo in base64.');
  }
  return { date: b.date, minutes: b.minutes, kind: b.kind, text: b.text, image };
}

export interface Part { name: string; filename: string | null; type: string | null; data: Buffer }
/** The parts of a multipart/form-data body (at most 20). `cut`: the body may break off anywhere; its whole parts. */
export function multipart(body: Buffer, contentType: string, cut = false): Part[] {
  const parts: Part[] = [];
  const broken = (why: string): Part[] => { if (cut) return parts; throw new HttpError(400, why); };
  const m = /boundary=(?:"([^"]{1,70})"|([^;\s]{1,70}))/i.exec(contentType);
  if (!m) return broken('The form has no boundary.');
  const dash = Buffer.from(`--${m[1] || m[2]}`), next = Buffer.from(`\r\n--${m[1] || m[2]}`);
  let i = body.indexOf(dash);
  if (i < 0) return broken('The form is empty.');
  i += dash.length;
  for (;;) {
    if (body[i] === 0x2d && body[i + 1] === 0x2d) return parts;
    if (body[i] === 0x0d && body[i + 1] === 0x0a) i += 2;
    const headEnd = body.indexOf('\r\n\r\n', i);
    if (headEnd < 0) return broken('The form is damaged.');
    const head = body.subarray(i, headEnd).toString('utf8');
    const end = body.indexOf(next, headEnd + 4);
    if (end < 0) return broken('The form is damaged.');
    const disp = /content-disposition:\s*form-data([^\r\n]*)/i.exec(head)?.[1] || '';
    const name = /;\s*name="([^"]*)"/i.exec(disp)?.[1] ?? '';
    const filename = /;\s*filename="([^"]*)"/i.exec(disp)?.[1] ?? null;
    const type = /content-type:\s*([^\r\n;]+)/i.exec(head)?.[1]?.trim().toLowerCase() ?? null;
    parts.push({ name, filename, type, data: body.subarray(headEnd + 4, end) });
    if (parts.length > 20) return broken('The form has too many parts.');
    i = end + next.length;
  }
}

// ---- /api/league ----

function league(d: BoardDeps, req: IncomingMessage, res: ServerResponse): void {
  const token = (process.env.OFFICE_HUB_TOKEN || '').trim();
  if (!token) { sendJson(res, 404, { error: 'not found' }); return; }
  if ((req.method || 'GET') !== 'GET') { sendJson(res, 405, { error: 'Use GET.' }); return; }
  const key = 'lbad:' + rateKey(clientIp(req, d.office.cfg.server));
  if (d.over(key, LEAGUE_BAD_PER_MINUTE)) { sendJson(res, 429, { error: 'Too many wrong tokens from here. Wait a minute.' }, { 'retry-after': '60' }); return; }
  const m = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization || ''));
  const digest = (s: string): Buffer => createHash('sha256').update(s).digest();
  if (!m || !timingSafeEqual(digest(m[1]), digest(token))) {
    d.limited(key, LEAGUE_BAD_PER_MINUTE);
    sendJson(res, 401, { error: 'This is not the hosting service\'s token.' }, { 'www-authenticate': 'Bearer realm="agent-office-league"' });
    return;
  }
  sendJson(res, 200, leagueDoc(d.office), { 'cache-control': 'no-store' });
}
