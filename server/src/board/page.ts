// The board page (/board) for people: the threads, one thread, and forms to post, ask, reply, approve, resolve and
// reopen. Server-rendered like the setup pages (pages.ts): a nonce CSP, Referrer-Policy same-origin, forms checked by
// their Origin header and by a token this browser keeps in a cookie, and cookies with the __Host- prefix on https.
// Everything works without a script: one makes a proof's photo fit (activity/photo-fit.ts), and a club's first screen has
// one that follows the match that is on (match-card.ts).
// A club's page (a soccer or padel world: club.ts) starts with the person's own numbers, what waits for them and the
// match, keeps its forms closed until they are pressed, and is in the pages' light look. An office's starts with its forms.
// People sign in with the office's own sign-in (auth.type github: the page is a client of the office's issuer,
// oauth.ts, on the server itself), or through the office's identity provider (auth.type oidc with
// auth.web_client_id: rp.ts); a demo office (auth.type none) acts as its configured viewer.
// Texts are Markdown, drawn by markdown.ts: escaped first, links only to https, http and mailto, no pictures.
//   GET  /board                         threads (?filter=open|waiting|mentions|resolved|all, ?before=) and the forms
//                                       (?new=thread|proof: that form open)
//   GET  /board/t/<id>                  a thread and the reply form
//   POST /board/post                    a new thread
//   POST /board/proof?t=<token>         a proof with its photo (activity/page.ts)
//   POST /board/t/<id>/reply            a reply (approve: on approves the thread)
//   POST /board/t/<id>/resolve|reopen   the thread's state
//   GET  /board/signin, /board/callback the sign-in (auth.type github, or oidc with web_client_id); ?next=: the page to
//                                       go back to after it (the board, a form, a thread: nextOf)
//   POST /board/signout                 ends this browser's sign-in
import type { IncomingMessage, ServerResponse } from 'node:http';
import { hostRefusal, type BoardDeps } from './api.ts';
import type { Viewer } from '../types.ts';
import { BoardError, GAME_MASTER, LIMITS, isClub, type Filter, type PersonRef, type ThreadSummary, type ThreadView } from './board.ts';
import { markdown } from './markdown.ts';
import { shell, messagePage, localTime } from '../pages.ts';
import { brandLine, brandText } from '../brand.ts';
import { nameIn } from '../one-line.ts';
import { esc, nameHtml, random, sha256, cookies, setCookie, hostCookie, readForm, sendHtml, redirect, nonce, pageCsp, safeEqual, clientIp, rateKey, HttpError } from '../web.ts';
import { sameOrigin, clientIdOf, BOARD_SESSION_S } from '../oauth.ts';
import { PAGE_SESSION_S } from '../rp.ts';
import { log, errMsg } from '../log.ts';
import { proofCard, proofForm, proofFromPage, proofImage, proofTag, proofWaits, PROOF_CSS, type ProofAgain } from '../activity/page.ts';
import { PROOF_SCRIPT } from '../activity/photo-fit.ts';
import { CLUB_CSS, clubNumbers, clubPerson, ownProofs, toApprove } from './club.ts';
import { matchCard, pageScript } from './match-card.ts';
import { weekCard } from './week-card.ts';
import { challengesCard } from './challenges-card.ts';
import { say } from '../words.ts';

/** Page views and form posts a minute per address. */
export const PAGE_PER_MINUTE = 240;
const SIGNIN_TTL_S = 600;
const FORM_MAX = 256 * 1024;
const ANON: Viewer = { person: null, member: false, admin: false };
const TABS: Array<[Filter, string]> = [['open', 'Open'], ['waiting', 'Waiting on you'], ['mentions', 'Mentions you'], ['resolved', 'Resolved'], ['all', 'All']];

const sessionCookie = (base: string): { name: string; path: string; secure: boolean } => hostCookie(base, 'ao_board', '/board');
const signinCookie = (base: string): { name: string; path: string; secure: boolean } => hostCookie(base, 'ao_board_signin', '/board/callback');
const csrfCookie = (base: string): { name: string; path: string; secure: boolean } => hostCookie(base, 'ao_board_csrf', '/board');

const CSS = `
main{max-width:760px;overflow-wrap:anywhere}
textarea{display:block;width:100%;margin-top:6px;font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--fg);resize:vertical}
.top{display:flex;justify-content:space-between;align-items:baseline;gap:4px 12px;flex-wrap:wrap}
.brandrow{display:flex;justify-content:space-between;align-items:baseline;gap:0 16px;flex-wrap:wrap;margin:0 0 14px}
.brandrow .brand{margin:0;min-width:0}
.host{display:flex;gap:18px}
.host a{padding:12px 0;margin:-12px 0;font-size:14px;font-weight:650;text-decoration:none}
.me{display:flex;align-items:baseline;gap:6px;min-width:0;max-width:100%;color:var(--muted);font-size:14px}
.me .who{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.me form{flex:none}
form.inline{display:inline}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 16px}
.tabs a{font-size:14px;padding:5px 12px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--fg);text-decoration:none}
.tabs a.now{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}
.tabs a.new{margin-left:auto;border-color:var(--accent);color:var(--accent);font-weight:600}
.threads{list-style:none;margin:0 0 16px;padding:0}
.threads li{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:0 0 8px}
.threads a.t{font-weight:600;text-decoration:none;color:var(--fg)}
.meta{display:block;color:var(--muted);font-size:13px;margin-top:2px}
.tag{display:inline-block;font-size:12px;font-weight:600;padding:1px 8px;border-radius:999px;border:1px solid var(--line);color:var(--muted);margin-left:6px;vertical-align:1px}
.tag.wait{color:var(--bad);border-color:var(--bad)}
.tag.ok{color:var(--ok);border-color:var(--ok)}
.gm{display:inline-block;font-weight:700;padding:0 8px;border-radius:999px;background:#f5b700;color:#2a1d00;white-space:nowrap}
.post{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:0 0 10px}
.post h1{margin-bottom:2px}
.post h1 .tag{vertical-align:middle}
.replies{list-style:none;margin:0 0 16px;padding:0}
.md{margin-top:10px}
.md>:first-child{margin-top:0}.md>:last-child{margin-bottom:0}
.md h3,.md h4,.md h5,.md h6{font-size:16px;margin:14px 0 6px}
.md pre{background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:10px;overflow:auto;font-size:13px}
.md code{font:13px ui-monospace,Menlo,Consolas,monospace;background:var(--bg);padding:1px 4px;border-radius:4px}
.md pre code{padding:0;background:none}
.md blockquote{margin:0 0 10px;padding:2px 12px;border-left:3px solid var(--line);color:var(--muted)}
.md .at{color:var(--accent);font-weight:600}
.actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.actions .primary{width:auto}
.check{display:inline-flex;align-items:center;gap:6px;font-weight:500;margin:0 0 12px}
.more{text-align:center}
`;

interface Ctx { d: BoardDeps; req: IncomingMessage; res: ServerResponse; base: string; viewer: Viewer; csrf: string }

/** Answers /board requests; false for other paths. */
export async function boardPage(d: BoardDeps, req: IncomingMessage, res: ServerResponse, url: URL, base: string): Promise<boolean> {
  const path = url.pathname, method = req.method || 'GET';
  if (path !== '/board' && !path.startsWith('/board/')) return false;
  if (d.limited('bp:' + rateKey(clientIp(req, d.office.cfg.server)), PAGE_PER_MINUTE)) {
    message(d, res, 429, 'Too many requests', 'Too many requests from here. Wait a minute and try again.', { 'retry-after': '60' });
    return true;
  }
  if (!d.board.source()) { message(d, res, 404, 'No board here', 'This office has no board (office.features.board is off).'); return true; }
  // a page on another name that leads to this computer (DNS rebinding) or another site's form gets nothing here
  const refusal = hostRefusal(d.office, req);
  if (refusal) { message(d, res, 403, 'Refused', refusal); return true; }
  if (path === '/board/signin' && method === 'GET') { await signIn(d, req, res, base, url); return true; }
  if (path === '/board/callback' && method === 'GET') { await callback(d, req, res, url, base); return true; }

  const viewer = await pageViewer(d, req, base);
  const c: Ctx = { d, req, res, base, viewer, csrf: '' };
  if (method === 'GET' || method === 'HEAD') c.csrf = csrfOf(req, res, base);

  let m = /^\/board\/t\/([A-Za-z0-9_-]{1,64})$/.exec(path);
  if (method === 'GET' || method === 'HEAD') {
    const img = /^\/board\/t\/([A-Za-z0-9_-]{1,64})\/image$/.exec(path);
    if (path === '/board' || path === '/board/') listPage(c, url);
    else if (m) threadPage(c, m[1]);
    else if (img && await proofImage(d, res, viewer, img[1])) { /* a proof's photo */ }
    else message(d, res, 404, 'Not found', 'There is nothing at this address.', {}, [['Back to the board', '/board']]);
    return true;
  }
  if (method !== 'POST') { message(d, res, 405, 'Not here', 'This address takes no such request.'); return true; }

  // every form: from this office's own page (its Origin), with this browser's token
  if (!sameOrigin(req, base)) { message(d, res, 403, 'Refused', 'This form came from another site.'); return true; }
  // a proof with its photo (a multipart form: activity/page.ts)
  if (path === '/board/proof') {
    c.csrf = cookies(req)[csrfCookie(base).name] || '';
    const r = await proofFromPage(d, req, viewer, base, url, c.csrf);
    if ('thread' in r) redirect(res, `/board/t/${encodeURIComponent(r.thread)}`);
    // the same page again, with what was typed and why it did not go through
    else if ('again' in r) listPage(c, new URL('/board', base), undefined, r.again);
    else message(d, res, r.status, 'Not posted', r.error, {}, [['Back to the board', '/board#proof']]);
    return true;
  }
  let form: URLSearchParams;
  // (anybody can send one: whose it is, its own fields say)
  try { form = await readForm(req, FORM_MAX, (q, max) => d.body('form', rateKey(clientIp(q, d.office.cfg.server)), q, max)); }
  catch (e) {
    const x = e instanceof HttpError ? e : null, busy = x?.status === 429;
    message(d, res, x && [408, 413, 429].includes(x.status) ? x.status : 400, busy ? 'Too many at once' : x?.status === 413 ? 'Too long' : 'Send it again', x?.message ?? 'Send the form again.', busy ? { 'retry-after': String(x.retry) } : {});
    return true;
  }
  const mine = cookies(req)[csrfCookie(base).name] || '';
  if (!mine || !safeEqual(mine, form.get('csrf') || '')) { message(d, res, 403, 'This page is too old', 'Reload the page and try again.', {}, [['Back to the board', '/board']]); return true; }
  c.csrf = mine;

  if (path === '/board/signout') { await signOut(c); return true; }
  try {
    if (path === '/board/post') {
      const t = await d.board.post({ viewer, base }, { title: form.get('title') ?? '', body: form.get('body') ?? '', ask: form.getAll('ask') });
      redirect(res, `/board/t/${encodeURIComponent(t.id)}`);
      return true;
    }
    m = /^\/board\/t\/([A-Za-z0-9_-]{1,64})\/(reply|resolve|reopen|reject)$/.exec(path);
    const button = !!m && m[2] === 'reply' && form.get('approve') === 'on' && !form.get('body');
    // a proof's Approve or Reject pressed twice, or after somebody else's: it is so already, which is what was asked for
    if (m && (button || m[2] === 'reject') && d.board.canRead(viewer) && d.office.activity.proofs.row(m[1])?.state === (button ? 'approved' : 'rejected')) {
      redirect(res, `/board/t/${encodeURIComponent(m[1])}`);
      return true;
    }
    if (m && m[2] === 'reply') {
      const before = new Set(d.board.thread({ viewer, base }, m[1]).posts.map((p) => p.id));
      const t = await d.board.reply({ viewer, base }, m[1], { body: form.get('body') ?? '', approve: form.get('approve') === 'on' });
      const mineNow = t.posts.find((p) => !before.has(p.id) && p.author.id === viewer.person);
      // to the new reply; after a proof's Approve button, to the top, where the proof says that it counts
      redirect(res, `/board/t/${encodeURIComponent(t.id)}${mineNow && !(t.proof && button) ? '#' + mineNow.id : ''}`);
      return true;
    }
    if (m && m[2] === 'reject') {
      d.office.activity.proofs.reject(d.board, { viewer, base }, m[1]);
      redirect(res, `/board/t/${encodeURIComponent(m[1])}`);
      return true;
    }
    if (m) {
      await d.board.setState({ viewer, base }, m[1], m[2] === 'resolve' ? 'resolved' : 'open');
      redirect(res, `/board/t/${encodeURIComponent(m[1])}`);
      return true;
    }
    message(d, res, 404, 'Not found', 'There is nothing at this address.', {}, [['Back to the board', '/board']]);
  } catch (e) {
    if (!(e instanceof BoardError)) throw e;
    // the same page again, with what was typed and why it did not go through
    if (path === '/board/post') listPage(c, new URL('/board', base), { status: e.status, error: e.message, title: form.get('title') ?? '', body: form.get('body') ?? '', ask: form.getAll('ask') });
    else if (m && e.status !== 404) threadPage(c, m[1], { status: e.status, error: e.message, body: form.get('body') ?? '', approve: form.get('approve') === 'on' });
    else message(d, res, e.status, 'Not done', e.message, {}, [['Back to the board', '/board']]);
  }
  return true;
}

// ---- who is looking ----

async function pageViewer(d: BoardDeps, req: IncomingMessage, base: string): Promise<Viewer> {
  const a = d.office.cfg.auth;
  if (a.type === 'github') {
    const v = cookies(req)[sessionCookie(base).name];
    const s = v ? await d.office.issuer.boardSession(v) : null;
    return s ? { person: s.person, member: true, admin: s.admin } : ANON;
  }
  if (a.type === 'oidc' && d.office.pages.on()) {
    const v = cookies(req)[sessionCookie(base).name];
    const s = v ? await d.office.pages.check('board', v) : null;
    return s && s !== 'unknown' ? { person: s.person, member: true, admin: s.admin } : ANON;
  }
  // a demo office: its configured viewer (or the X-Office-As person, where impersonate is on for tests)
  if (a.type === 'none') return d.person(req);
  return ANON;
}

/** This browser's form token: kept in a cookie, sent back in each form (a site elsewhere can read neither). */
function csrfOf(req: IncomingMessage, res: ServerResponse, base: string): string {
  const c = csrfCookie(base), have = cookies(req)[c.name];
  if (have && /^[A-Za-z0-9_-]{24}$/.test(have)) return have;
  const t = random(18);
  setCookie(res, c.name, t, { path: c.path, maxAge: BOARD_SESSION_S, secure: c.secure });
  return t;
}

// ---- sign-in (auth.type github: the office's own sign-in; oidc with web_client_id: the provider's, rp.ts) ----

/** Whether this page signs people in (auth github, or oidc with the pages' client). */
const signsIn = (d: BoardDeps): boolean => d.office.cfg.auth.type === 'github' || d.office.pages.on();

/** Where a sign-in leads back to (`next`): the board, one of its forms, or a thread; never another address. */
export function nextOf(s: string | null | undefined): string {
  return s && /^\/board(?:\?new=(?:proof|thread)|\/t\/[A-Za-z0-9_-]{1,64})?$/.test(s) ? s : '/board';
}
/** The sign-in button's address on a page: with the page to come back to, when it is not the board's first one. */
const signInLink = (next: string): string => (next === '/board' ? '/board/signin' : `/board/signin?next=${encodeURIComponent(next)}`);

async function signIn(d: BoardDeps, req: IncomingMessage, res: ServerResponse, base: string, url: URL): Promise<void> {
  if (!signsIn(d)) return message(d, res, 404, 'No sign-in here', 'This office does not sign people in on its own pages.');
  // someone who is signed in and may read the board goes on at once (the hub's Add activity, a page added to a phone's
  // home screen); someone signed in as another person signs in again
  const next = nextOf(url.searchParams.get('next')), now = await pageViewer(d, req, base);
  if (now.person && d.board.canRead(now)) return redirect(res, next, 302);
  // PKCE and a state, kept in a cookie of this browser until it comes back from the sign-in, with the page to go to then
  const verifier = random(32), state = random(18), c = signinCookie(base);
  let to: string;
  if (d.office.cfg.auth.type === 'oidc') {
    try { to = await d.office.pages.authorizeUrl('board', base, state, verifier); }
    catch (e) {
      log.warn('board sign-in: the identity provider did not answer', { error: errMsg(e) });
      return message(d, res, 503, 'The sign-in did not start', 'The sign-in service did not answer. Try again in a minute.', { 'retry-after': '60' }, [['Try again', '/board/signin']]);
    }
  } else {
    to = `/oauth/authorize?${new URLSearchParams({
      response_type: 'code', client_id: clientIdOf(d.office), redirect_uri: `${base}/board/callback`, scope: 'openid',
      state, code_challenge: sha256(verifier), code_challenge_method: 'S256',
    })}`;
  }
  setCookie(res, c.name, `${state}.${verifier}.${encodeURIComponent(next)}`, { path: c.path, maxAge: SIGNIN_TTL_S, secure: c.secure });
  redirect(res, to, 302);
}

async function callback(d: BoardDeps, req: IncomingMessage, res: ServerResponse, url: URL, base: string): Promise<void> {
  if (!signsIn(d)) return message(d, res, 404, 'No sign-in here', 'This office does not sign people in on its own pages.');
  const c = signinCookie(base), kept = cookies(req)[c.name] || '';
  setCookie(res, c.name, '', { path: c.path, maxAge: 0, secure: c.secure });
  const [state, verifier, back] = kept.split('.');
  let next = '/board';
  try { next = nextOf(decodeURIComponent(back || '')); } catch { /* not one: the board */ }
  const q = url.searchParams;
  const ours = !!state && !!verifier && safeEqual(state, q.get('state') || '');
  const again: Array<[string, string]> = [['Sign in again', signInLink(next)]];
  if (!ours) return message(d, res, 400, 'The sign-in did not go through', 'This sign-in was started in another browser, or it is too old.', {}, again);
  // RFC 9207: the answer names its sign-in service (the office itself, or the identity provider)
  const oidc = d.office.cfg.auth.type === 'oidc', issuer = oidc ? d.office.cfg.auth.issuer : base;
  if (q.get('iss') && q.get('iss') !== issuer) return message(d, res, 400, 'The sign-in did not go through', 'The answer came from another sign-in service.', {}, again);
  if (q.get('error')) return message(d, res, 403, 'The sign-in did not go through', (q.get('error_description') || 'The sign-in was refused.').slice(0, 300), {}, again);
  if (oidc) {
    let r: Awaited<ReturnType<typeof d.office.pages.finish>>;
    try { r = await d.office.pages.finish('board', base, q.get('code') || '', verifier); }
    catch (e) { log.warn('board sign-in failed', { error: errMsg(e) }); return message(d, res, 500, 'The sign-in did not go through', 'Something went wrong. Try again.', {}, again); }
    if ('error' in r) return message(d, res, 400, 'The sign-in did not go through', r.error, {}, again);
    const s = sessionCookie(base);
    setCookie(res, s.name, r.cookie, { path: s.path, maxAge: PAGE_SESSION_S, secure: s.secure });
    return redirect(res, next);
  }
  let r: Awaited<ReturnType<typeof d.office.issuer.boardSignIn>>;
  try { r = await d.office.issuer.boardSignIn(q.get('code') || '', `${base}/board/callback`, verifier); }
  catch (e) { log.warn('board sign-in failed', { error: errMsg(e) }); return message(d, res, 500, 'The sign-in did not go through', 'Something went wrong. Try again.', {}, again); }
  if ('error' in r) return message(d, res, 400, 'The sign-in did not go through', r.error, {}, again);
  const s = sessionCookie(base);
  setCookie(res, s.name, r.cookie, { path: s.path, maxAge: BOARD_SESSION_S, secure: s.secure });
  redirect(res, next);
}

async function signOut(c: Ctx): Promise<void> {
  const s = sessionCookie(c.base), v = cookies(c.req)[s.name];
  if (v && c.d.office.cfg.auth.type === 'github') await c.d.office.issuer.endBoardSession(v);
  else if (v && c.d.office.pages.on()) await c.d.office.pages.end('board', v);
  setCookie(c.res, s.name, '', { path: s.path, maxAge: 0, secure: s.secure });
  redirect(c.res, '/board');
}

// ---- pages ----

function message(d: BoardDeps, res: ServerResponse, status: number, title: string, text: string, headers: Record<string, string> = {}, links: Array<[string, string]> = []): void {
  const n = nonce();
  sendHtml(res, status, messagePage({ nonce: n, title, text, links, bad: status >= 400, brand: brandText(d.office.cfg) }), pageCsp(n), headers);
}

/** On a touch screen (a phone) the small links and buttons are as high as a finger, 44 px, as Apple's and Google's
 *  guides ask: the space each one takes stays as it was (a margin gives its padding back), only its press area grows. */
const TOUCH_CSS = `@media (pointer:coarse){
.tabs a{display:inline-flex;align-items:center;min-height:44px}
.me button.link{padding:14px 0;margin:-14px 0}
.back a{padding:13px 0}
.week p>a{display:inline-block;padding:12px 0;margin:-12px 0}
}`;

/** A board page. `asks`: its script asks the world whether it is there (match-card.ts). */
function send(c: Ctx, status: number, title: string, body: string, script?: string, asks = false): void {
  const n = nonce(), club = isClub(c.d.office);
  sendHtml(c.res, status, shell({ nonce: n, title, body, css: CSS + PROOF_CSS + (club ? CLUB_CSS : '') + TOUCH_CSS, look: club ? 'site' : undefined, script, home: c.d.office.cfg.office.name }), pageCsp(n, asks ? { connect: ["'self'"] } : {}));
}

/** A person's or an agent's name in the page's sentences ("Signed in as", "waiting on", a byline): in <bdi>. */
const name = (p: PersonRef): string => nameHtml(p.name);
/** Who wrote a post: the Game Master with its own mark, which a person's name (text) cannot draw, and which names
 *  cannot copy (gm/names.ts keeps the name "Game Master" for it); an agent with "(agent)". */
const byline = (p: PersonRef, bold = false): string => (p.id === GAME_MASTER.id
  ? `<span class="gm" title="The world's own Game Master: not a person">★ ${esc(GAME_MASTER.name)}</span>`
  : `${bold ? `<b>${name(p)}</b>` : name(p)}${p.kind === 'agent' ? ' (agent)' : ''}`);
const names = (ps: PersonRef[]): string => ps.map(name).join(', ');
const csrfField = (c: Ctx): string => `<input type="hidden" name="csrf" value="${esc(c.csrf)}">`;

const when = (at: string, tz: string): string => `<time datetime="${esc(at)}">${esc(localTime(at, tz))}</time>`;

/** The top of every board page: the office, and who is signed in. */
function top(c: Ctx): string {
  const me = c.viewer.person ? c.d.board.ref(c.viewer.person) : null;
  // a div, not a p: a form inside a p ends the p, and "Sign out" would stand apart from the name
  const out = me && signsIn(c.d)
    ? `<span aria-hidden="true">·</span><form method="post" action="/board/signout" class="inline">${csrfField(c)}<button class="link">Sign out</button></form>` : '';
  return `${hostLine(c)}
<div class="top"><h1>Board</h1>${me ? `<div class="me"><span class="who">Signed in as <b>${name(me)}</b></span>${out}</div>` : ''}</div>`;
}
/** The line above the title: the office's name, and in one that a service hosts, its page there (Invite friends, as
 *  the apps' menu calls it: the page with the invite link and the people) and in a club the League. */
function hostLine(c: Ctx): string {
  const R = c.d.office.runtime, web = (u: string | null | undefined): URL | null => (u && URL.canParse(u) && /^https?:$/.test(new URL(u).protocol) ? new URL(u) : null);
  const page = web(R.peoplePage?.()), league = isClub(c.d.office) ? web(R.leaguePage?.()) : null, brand = brandLine(brandText(c.d.office.cfg, true));
  if (page) page.hash = 'invite';
  const links = [page && `<a href="${esc(page.href)}">Invite friends</a>`, league && `<a href="${esc(league.href)}">League</a>`].filter(Boolean);
  return links.length ? `<div class="brandrow">${brand}<nav class="host" aria-label="More">${links.join('')}</nav></div>` : brand;
}
/** The filters. `newThread`: where a link to the form goes (on the filters that show their threads first). */
function filters(c: Ctx, now: Filter | null, newThread = ''): string {
  const me = c.viewer.person;
  let waiting = 0;
  if (me) { try { waiting = c.d.board.list({ viewer: c.viewer, base: c.base }, 'waiting', LIMITS.list).threads.length; } catch { waiting = 0; } }
  const tabs = me ? TABS : TABS.filter(([f]) => f !== 'waiting' && f !== 'mentions');
  return `<nav class="tabs">${tabs.map(([f, label]) => `<a href="/board?filter=${f}"${f === now ? ' class="now" aria-current="page"' : ''}>${esc(label)}${f === 'waiting' && waiting ? ` (${waiting}${waiting >= LIMITS.list ? '+' : ''})` : ''}</a>`).join('')}${newThread ? `<a class="new" href="${newThread}">New thread</a>` : ''}</nav>`;
}
const head = (c: Ctx, now: Filter | null): string => `${top(c)}\n${filters(c, now)}`;

/** What a page shows to someone who may not read the board. `next`: the page, to come back to after the sign-in. */
function closed(c: Ctx, next = '/board'): boolean {
  if (c.d.board.canRead(c.viewer)) return false;
  const a = c.d.office.cfg.auth;
  const why = isClub(c.d.office) ? say(c.d.office.cfg.world.theme, 'see your points, post a proof and read the board') : 'read and post on the board';
  const body = signsIn(c.d)
    ? `<p class="lead">Sign in to ${why} of ${nameHtml(c.d.office.cfg.office.name)}.</p><p><a class="button primary big" href="${esc(signInLink(next))}">${a.type === 'github' ? 'Sign in with GitHub' : 'Sign in'}</a></p>`
    : a.type === 'oidc'
      ? '<p class="note">This office signs people in through its identity provider, and this page cannot do that yet. Use the board from the apps\' API or from an agent (see the board\'s docs).</p>'
      : c.viewer.person ? '<p class="note">You cannot read this board.</p>' : '<p class="note">This demo office has no sign-in: set auth.viewer to read and post here.</p>';
  // signed out: a page to sign in from (200, as any page); signed in without access: 403
  send(c, c.viewer.person ? 403 : 200, 'Board', `${brandLine(brandText(c.d.office.cfg, true))}<h1>Board</h1>${body}`);
  return true;
}

interface PostForm { status: number; error: string; title: string; body: string; ask: string[] }
interface ReplyForm { status: number; error: string; body: string; approve: boolean }

/** The threads and the forms. `again`, `proofAgain`: a post of one of the forms that was refused, as it was typed. An
 *  office's Open and All start with the forms, a club's first screen with its own top (club.ts) and the forms closed; the
 *  other filters show their threads first (the form is a link away), so what waits on someone is on the first screen. */
function listPage(c: Ctx, url: URL, again?: PostForm, proofAgain?: ProofAgain): void {
  if (closed(c, nextOf(`/board${url.search}`))) return;
  const q = url.searchParams;
  const filter = (TABS.some(([f]) => f === q.get('filter')) ? q.get('filter') : 'open') as Filter;
  let list: { threads: ThreadSummary[]; next: string | null };
  try { list = c.d.board.list({ viewer: c.viewer, base: c.base }, filter, 30, q.get('before')); }
  catch (e) {
    if (!(e instanceof BoardError)) throw e;
    return send(c, e.status, 'Board', `${head(c, filter)}<p class="note bad">${esc(e.message)}</p>`);
  }
  const tz = c.d.office.cfg.office.timezone, theme = c.d.office.cfg.world.theme, mine = new Set(c.d.office.activity.proofs.toApprove(c.viewer).map((p) => p.thread));
  const items = list.threads.map((t) => {
    const tags = proofTag(theme, t, mine.has(t.id)) + (t.state === 'resolved' && !proofWaits(t) ? '<span class="tag ok">resolved</span>' : '')
      + (t.waiting_on.length ? `<span class="tag wait">waiting on ${names(t.waiting_on)}</span>` : '');
    const meta = [t.author.id === GAME_MASTER.id ? byline(t.author) : name(t.author), t.ask.length ? `asks ${names(t.ask)}` : '', `${t.replies} ${t.replies === 1 ? 'reply' : 'replies'}`, when(t.updated_at, tz)].filter(Boolean).join(' · ');
    return `<li><a class="t" href="/board/t/${encodeURIComponent(t.id)}">${esc(t.title)}</a>${tags}<span class="meta">${meta}</span></li>`;
  }).join('');
  const empty = filter === 'waiting' ? 'Nothing waits on you.' : filter === 'mentions' ? 'No thread asks or mentions you.' : 'No threads here yet.';
  const more = list.next ? `<p class="more"><a href="/board?filter=${filter}&amp;before=${encodeURIComponent(list.next)}">Older threads</a></p>` : '';
  const club = isClub(c.d.office), open = q.get('new');
  const forms = filter === 'open' && !(club && q.get('before')) || filter === 'all' && !club;
  const proof = forms ? proofForm(c.d, c.viewer, c.csrf, proofAgain, open === 'proof') : '', thread = forms ? postForm(c, again, open === 'thread') : '';
  const link = proof || thread || !c.viewer.person || !c.viewer.member ? '' : club ? '/board?new=thread#post' : '/board#post';
  const threads = `${items ? `<ul class="threads">${items}</ul>` : `<p class="muted">${empty}</p>`}${more}`;
  // a club's numbers step aside for a form that was refused, or that the address asks for: it is then at the top
  const O = c.d.office, now = O.now(), me = club && forms && !again && !proofAgain && !open ? clubPerson(O, c.viewer) : null, match = me === null ? null : matchCard(O, me, now);
  // (on a match's day the match is first; the forms' two buttons stay on a phone's first screen either way)
  const numbers = me ? clubNumbers(O, me, now) : '', both = proof || thread ? `<div class="forms">${proof}${thread}</div>` : '';
  const page = club ? `${top(c)}
${match?.first ? `${match.html}${both}${numbers}` : `${numbers}${both}`}
${me ? toApprove(O, c.viewer) : ''}${match && !match.first ? match.html : ''}${me ? weekCard(O, me, now) + challengesCard(O, me, now) + ownProofs(O, c.viewer) : ''}
${filters(c, filter, link)}
${threads}` : `${top(c)}
${filters(c, filter, link)}
${again ? `<p class="note bad">${esc(again.error)}</p>` : ''}
${proof}${thread}
${threads}`;
  send(c, again?.status || proofAgain?.status || 200, club ? `${nameIn(O.cfg.office.name)} · Board` : 'Board', page, [proof && PROOF_SCRIPT, me && pageScript(match?.follow)].filter(Boolean).join('\n'), !!me);
}

/** The form for a new thread: open in an office, closed in a club until it is pressed (`open`: from the start), with
 *  help in a club's words. */
function postForm(c: Ctx, again?: PostForm, open = false): string {
  const me = c.viewer.person;
  if (!me || !c.viewer.member) return '';
  const club = isClub(c.d.office), W = c.d.office.cfg.rules.waits, side = c.d.board.side(me);
  const people = c.d.board.askable().filter((p) => c.d.board.side(p.id) !== side);
  const chips = people.map((p) => `<label><input type="checkbox" name="ask" value="${esc(p.id)}"${again?.ask.includes(p.id) ? ' checked' : ''}> ${esc(p.name)}</label>`).join('');
  const asks = club ? `The thread waits on them (at most ${W.max_targets}) until they answer.${W.per_hour > 0 ? ` After ${W.grace_hours} hours, waiting costs them points.` : ''}`
    : `The thread waits on the people you ask (at most ${W.max_targets}) until they answer and you ask nothing new, or you Resolve it. A quick, real answer earns them points; an ask left waiting for hours costs them points. You may have ${LIMITS.openAsks} asks waiting at once, ${LIMITS.openAsksEach} on one person.`;
  const fields = `<label for="title">Title</label><input type="text" id="title" name="title" maxlength="${LIMITS.title}" required value="${esc(again?.title || '')}"${club ? ' placeholder="Who plays on Thursday?"' : ''}>
<p></p><label for="body">Text<span class="hint">${club ? 'Optional.' : 'Markdown: **bold**, `code`, lists, quotes, [links](https://…). Write @name to point someone to the thread.'}</span></label>
<textarea id="body" name="body" rows="${club ? 3 : 5}" maxlength="${LIMITS.thread}">${esc(again?.body || '')}</textarea>
<p></p>${people.length ? `<fieldset><legend>${club ? 'Ask someone' : 'Ask'}</legend><span class="hint">${asks}</span><div class="chips">${chips}</div></fieldset>` : ''}
<button class="primary">Post</button>
</form>`;
  return club ? `<details class="card" id="post"${again || open ? ' open' : ''}><summary><h2>Start a thread</h2></summary>
<form method="post" action="/board/post">${csrfField(c)}
${again ? `<p class="note bad" role="alert">${esc(again.error)}</p>` : ''}
${fields}</details>` : `<form method="post" action="/board/post" class="card" id="post">${csrfField(c)}
<h2>Start a thread</h2>
${fields}`;
}

function threadPage(c: Ctx, id: string, again?: ReplyForm): void {
  if (closed(c, nextOf(`/board/t/${id}`))) return;
  let t: ThreadView;
  try { t = c.d.board.thread({ viewer: c.viewer, base: c.base }, id); }
  catch (e) {
    if (!(e instanceof BoardError)) throw e;
    return send(c, e.status, 'Board', `${head(c, null)}<p class="note bad">${esc(e.message)}</p><p><a href="/board">All threads</a></p>`);
  }
  const tz = c.d.office.cfg.office.timezone, theme = c.d.office.cfg.world.theme, path = `/board/t/${encodeURIComponent(t.id)}`, club = isClub(c.d.office), waits = proofWaits(t);
  const state = t.state === 'resolved' && !waits
    ? `<span class="tag ok">resolved${t.resolved_by ? ` by ${name(t.resolved_by)}` : ''}</span>`
    : t.waiting_on.length ? `<span class="tag wait">waiting on ${names(t.waiting_on)}</span>` : t.proof ? '' : '<span class="tag">open</span>';
  // a proof: where it stands next to its title, and under its author's words the photo and what can be done (activity/page.ts)
  const proof = proofCard(t, { path, csrf: c.csrf, admin: c.viewer.admin, percent: c.d.office.activity.rules.percent, theme });
  const start = `<article class="post${t.proof ? ' proof' : ''}"><h1>${esc(t.title)} ${proofTag(theme, t, t.can.approve, true)}${state}</h1><span class="meta">${byline(t.author)} · ${when(t.created_at, tz)}${t.ask.length ? ` · asks ${names(t.ask)}` : ''}</span>${t.body ? `<div class="md">${markdown(t.body)}</div>` : ''}${proof}</article>`;
  const replies = t.posts.map((p) => `<li class="post" id="${esc(p.id)}"><span class="meta">${byline(p.author, true)} · ${when(p.created_at, tz)}${p.approve ? '<span class="tag ok">approved</span>' : ''}</span>${p.body ? `<div class="md">${markdown(p.body)}</div>` : `<div class="md"><p class="muted">${say(theme, 'Deleted with the proof\'s activity.')}</p></div>`}</li>`).join('');
  const reply = t.can.reply ? `<form method="post" action="${path}/reply" class="card" id="reply">${csrfField(c)}
<label for="body">Reply${club ? '' : '<span class="hint">Markdown, as in a thread.</span>'}</label>
<textarea id="body" name="body" rows="${club ? 3 : 4}" maxlength="${LIMITS.reply}">${esc(again?.body || '')}</textarea>
<p></p>${t.can.approve && !t.proof ? `<label class="check"><input type="checkbox" name="approve"${again?.approve ? ' checked' : ''}> Approve what this thread asks for</label><br>` : ''}
<button${waits && t.can.approve ? '' : ' class="primary"'}>Reply</button>
</form>` : '';
  const done = club ? 'It is settled: the thread then waits on nobody.' : 'The question is answered or the work is done: it then waits on nobody.';
  // a club's proof has nothing to resolve: it leaves Open by itself when it is decided (board.ts, list)
  const flip = t.can.resolve && !waits && !(club && t.proof && t.state === 'open') ? `<form method="post" action="${path}/${t.state === 'resolved' ? 'reopen' : 'resolve'}" class="actions">${csrfField(c)}<button>${t.state === 'resolved' ? 'Reopen' : 'Resolve'}</button><span class="muted">${t.state === 'resolved' ? 'Open the thread again.' : done}</span></form>` : '';
  send(c, again?.status || 200, t.title, `${club ? `${top(c)}
<p class="back"><a href="/board">← All threads</a></p>` : `${head(c, null)}
<p class="back"><a href="/board">All threads</a></p>`}
${start}
${replies ? `<ol class="replies">${replies}</ol>` : ''}
${again ? `<p class="note bad">${esc(again.error)}</p>` : ''}
${reply}
${flip}`);
}
