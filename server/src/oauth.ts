// The office as its own OpenID Connect provider (auth.type github). The apps sign in as they always do
// (spec/docs/auth.md): discovery names this server as the issuer, and people prove who they are with GitHub (the
// user authorization of the office's GitHub App). Only members of the organization (or the personal account
// itself) get in.
//   GET  /.well-known/openid-configuration   metadata
//   GET  /oauth/jwks                         the public key (ES256)
//   GET  /oauth/authorize                    Authorization Code with PKCE (S256 only); returns only to a loopback
//                                            http://127.0.0.1:<port>/callback (RFC 8252), to this office's /admin,
//                                            or to its own pages' callbacks: the board page's /board/callback and
//                                            the office in a browser's /play/callback (clients on this server)
//   GET  /oauth/github/callback              GitHub sends the person back here (bound to the browser that left)
//   POST /oauth/token                        authorization_code, refresh_token (rotated: a second use of one ends
//                                            the whole sign-in), device_code
//   POST /oauth/device_authorization         sign-in with a code (RFC 8628; auth.github.device_grant: false turns it off)
//   GET  /oauth/device, POST /oauth/device   the page where a person types the code (never filled in by a link)
//   POST /oauth/device/confirm               after GitHub: the person approves or denies, seeing who they are and
//                                            where the sign-in was asked from
//   POST /oauth/revoke                       ends a sign-in (RFC 7009)
// A person is their GitHub account's numeric id (identities.github_id), not its login: GitHub frees a login after
// a rename, and whoever takes it next is someone else.
// Access and ID tokens are JWTs signed with a key kept in <data>/secrets (10 minutes). Refresh tokens are random,
// kept only as hashes in the office's SQLite file, and rotated. Codes are random, single-use, and live 60 seconds.
// Tokens, codes and GitHub's answers are never logged.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomInt, type KeyObject } from 'node:crypto';
import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import type { Office } from './office.ts';
import { AuthError, type Session } from './auth.ts';
import type { TokenAnswer } from './rp.ts';
import { fullText } from './world.ts';
import { WindowLimiter } from './limits.ts';
import type { GhUser } from './github-app.ts';
import { HttpError, readForm, random, sha256, safeEqual, cookies, setCookie, hostCookie, clientIp, rateKey, callersApart, sendJson, sendHtml, redirect, nonce, pageCsp, originOf } from './web.ts';
import { devicePage, deviceConfirmPage, deviceDonePage, messagePage } from './pages.ts';
import { brandText, speaksAsClub } from './brand.ts';
import { log, errMsg } from './log.ts';

/** The apps' public client id (no secret: Authorization Code with PKCE). auth.client_id can name another. */
export const APP_CLIENT_ID = 'agent-office-app';
/** The audience of this office's access tokens. */
export const ACCESS_AUDIENCE = 'agent-office';
export const SCOPES = ['openid', 'profile', 'offline_access'];
export const DEVICE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const ACCESS_TTL_S = 600;
export const CODE_TTL_MS = MIN;
const PENDING_TTL_MS = 10 * MIN;
export const DEVICE_TTL_S = 600;
export const DEVICE_INTERVAL_S = 5;
const REFRESH_TTL_MS = 30 * DAY, FAMILY_TTL_MS = 180 * DAY;
/** A refresh asks GitHub again whether the person is still a member at most this often; GitHub out of reach is
 * forgiven for a day after the last yes. */
const MEMBER_RECHECK_MS = 10 * MIN, MEMBER_GRACE_MS = DAY;
const CLOCK_TOLERANCE_S = 30;
/** Codes and just-rotated tokens kept at once (made only for members back from GitHub). Sign-ins with a code kept at
 * once. Once more than BUSY_DEVICES are open (a flood), each caller (an address, or an IPv6 /64) may hold at most
 * DEVICES_PER_CALLER: filling the table then takes thousands of callers, and on a normal day a team behind one
 * address still signs in together. */
const MAX_CODES = 20_000, MAX_DEVICES = 10_000, BUSY_DEVICES = 1_000, DEVICES_PER_CALLER = 5;
/** The audience of the signed cookie that keeps a sign-in waiting at GitHub (never an access token's). */
const PENDING_AUDIENCE = 'agent-office-pending';
/** A refresh token used again this soon after it was rotated is a retry whose answer was lost, not a copy. */
const REUSE_GRACE_MS = MIN;
/** How long the approve-or-deny page of a sign-in with a code waits. */
const CONFIRM_TTL_MS = 5 * MIN;
/** A sign-in on one of the office's own pages: a family of the page's client id, kept in a cookie signed with the
 * office's key for at most maxAgeS; the family is checked on every use (ended, still in the office, still a member).
 * Each page has its own client id, cookie type and audience, so one page's cookie never counts as another's. */
export interface PageClient { id: string; typ: string; audience: string; maxAgeS: number; what: string }
/** The board page (board/page.ts). */
export const BOARD_PAGE: PageClient = { id: 'agent-office-board-page', typ: 'ao-board', audience: 'agent-office-board', maxAgeS: 7 * 24 * 3600, what: 'board page' };
/** The office in a browser (play.ts): its page session mints the app's short access tokens (webToken). */
export const WEB_PAGE: PageClient = { id: 'agent-office-web', typ: 'ao-web', audience: 'agent-office-web', maxAgeS: 7 * 24 * 3600, what: 'office in a browser' };
export const BOARD_CLIENT = BOARD_PAGE.id;
export const BOARD_SESSION_S = BOARD_PAGE.maxAgeS;
/** The scope of the web app's access tokens: what the apps' own tokens carry, without offline_access (no refresh token:
 * the page session mints a new one). */
export const WEB_SCOPE = 'openid profile';
/** RFC 8628 6.1: no vowels (no words), nothing that looks like a digit. */
const USER_CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;

/** A sign-in waiting at GitHub, in a signed cookie of the browser that left (no table on the server). */
interface Pending { kind: 'authorize' | 'device'; until: number; client_id?: string; redirect_uri?: string; scope?: string; state?: string; nonce?: string; challenge?: string; device?: string }
interface CodeRec { client_id: string; redirect_uri: string; challenge: string; nonce?: string; scope: string; person: string; login: string; ghid: number; until: number }
interface DeviceRec {
  user: string; client_id: string; scope: string; until: number; interval: number; last: number;
  /** Who asked (for the per-caller cap) and from where and when (shown on the approve page). */
  caller: string; from: string; at: number;
  /** Back from GitHub, waiting for the person's yes or no. */
  confirm?: { user: GhUser; token: string; until: number };
  approved?: { person: string; login: string; ghid: number }; denied?: string;
}
interface Family { id: string; person: string; login: string; ghid: number; client_id: string; created: number; checked: number; revoked: number | null }

export const clientIdOf = (o: Office): string => o.cfg.auth.client_id || APP_CLIENT_ID;
const trim = (u: string): string => u.replace(/\/+$/, '');

/** Where a sign-in may return: a loopback http://127.0.0.1:<port>/callback or http://[::1]:<port>/callback (RFC 8252,
 * any port, exactly that form), or this office's own /admin page, board page (/board/callback) or office in a browser
 * (/play/callback). */
export function redirectAllowed(uri: string, base: string): boolean {
  if (!uri) return false;
  if (uri === `${trim(base)}/admin` || uri === `${trim(base)}/board/callback` || uri === `${trim(base)}/play/callback`) return true;
  let u: URL;
  try { u = new URL(uri); } catch { return false; }
  if (u.protocol !== 'http:' || (u.hostname !== '127.0.0.1' && u.hostname !== '[::1]') || !u.port) return false;
  return uri === `http://${u.hostname}:${u.port}/callback`;
}

/** A code as people type it (any case, spaces, dashes) → the 8 letters, or '' when it cannot be one. */
export function normalizeUserCode(s: string): string {
  const c = s.toUpperCase().replace(/[\s-]/g, '');
  return c.length === 8 && [...c].every((ch) => USER_CODE_LETTERS.includes(ch)) ? c : '';
}
const showCode = (c: string): string => (c ? `${c.slice(0, 4)}-${c.slice(4)}` : '');
/** The cookie that ties a sign-in to the browser that left for GitHub (its state is inside, signed). One name: a browser
 * keeps one waiting sign-in, and a new one replaces it, so another site cannot pile them up in a browser until the
 * office's pages are too big to ask for. */
const pendingCookie = (base: string): { name: string; path: string; secure: boolean } => hostCookie(base, 'ao_s', '/oauth/github/callback');
const csrfCookie = (base: string): { name: string; path: string; secure: boolean } => hostCookie(base, 'ao_csrf', '/oauth/device');
const confirmCookie = (base: string): { name: string; path: string; secure: boolean } => hostCookie(base, 'ao_confirm', '/oauth/device');
/** "3 minutes ago", for the approve page. */
const ago = (ms: number): string => { const m = Math.max(0, Math.round(ms / MIN)); return m < 1 ? 'just now' : m === 1 ? 'a minute ago' : `${m} minutes ago`; };

export class Issuer {
  private o: Office;
  private key: { priv: KeyObject; pub: KeyObject; kid: string; jwk: Record<string, string> } | null = null;
  private codes = new Map<string, CodeRec>();
  /** A just-rotated refresh token (by hash) → its successor and who asked, for a minute, where callers can be told
   * apart: a retry from the same address gets the same successor. Memory only: refresh tokens are never on disk. */
  private rotated = new Map<string, { refresh: string; until: number; caller: string }>();
  /** The approve page's token (by hash) → its sign-in with a code. */
  private confirms = new Map<string, string>();
  /** Codes already traded, with the sign-in they started: a second try ends that sign-in (RFC 6749 4.1.2). */
  private spent = new Map<string, { family: string | null; until: number }>();
  private devices = new Map<string, DeviceRec>();
  private userCodes = new Map<string, string>();
  /** Open sign-ins with a code per caller (rateKey), for the per-caller cap. */
  private devicesBy = new Map<string, number>();
  private limits = new WindowLimiter();
  private prunedAt = 0;
  private storePrunedAt = 0;

  constructor(office: Office) { this.o = office; }

  /** The signing key (ES256, P-256), made on first use and kept in <data>/secrets/signing-key.pem. */
  keys(): { priv: KeyObject; pub: KeyObject; kid: string; jwk: Record<string, string> } {
    if (this.key) return this.key;
    let pem = this.o.secrets.read('signing-key.pem');
    if (!pem) {
      const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
      pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
      this.o.secrets.write('signing-key.pem', pem);
      log.info('sign-in: made a token signing key');
    }
    const priv = createPrivateKey(pem), pub = createPublicKey(priv);
    const j = pub.export({ format: 'jwk' }) as Record<string, string>;
    // RFC 7638 thumbprint as the key id
    const kid = createHash('sha256').update(JSON.stringify({ crv: j.crv, kty: j.kty, x: j.x, y: j.y })).digest('base64url');
    this.key = { priv, pub, kid, jwk: { kty: j.kty, crv: j.crv, x: j.x, y: j.y, kid, alg: 'ES256', use: 'sig' } };
    return this.key;
  }

  /** Sign-in with a code is on unless auth.github.device_grant is false. */
  deviceOn(): boolean { return this.o.cfg.auth.github?.device_grant !== false; }

  metadata(base: string): Record<string, unknown> {
    return {
      issuer: base,
      authorization_endpoint: `${base}/oauth/authorize`,
      token_endpoint: `${base}/oauth/token`,
      ...(this.deviceOn() ? { device_authorization_endpoint: `${base}/oauth/device_authorization` } : {}),
      jwks_uri: `${base}/oauth/jwks`,
      revocation_endpoint: `${base}/oauth/revoke`,
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code', 'refresh_token', ...(this.deviceOn() ? [DEVICE_GRANT] : [])],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: SCOPES,
      subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['ES256'],
      claims_supported: ['iss', 'sub', 'aud', 'exp', 'iat', 'nonce', 'name', 'preferred_username'],
      authorization_response_iss_parameter_supported: true,
    };
  }

  /** Answers the sign-in routes; false when the path is not one of them. */
  async handle(req: IncomingMessage, res: ServerResponse, url: URL, base: string): Promise<boolean> {
    const path = url.pathname, method = req.method || 'GET';
    if (path === '/.well-known/openid-configuration' && method === 'GET') {
      sendJson(res, 200, this.metadata(base), this.o.cfg.server.public_url ? { 'cache-control': 'public, max-age=300' } : {});
    } else if (path === '/oauth/jwks' && method === 'GET') {
      sendJson(res, 200, { keys: [this.keys().jwk] }, { 'cache-control': 'public, max-age=300' });
    } else if (path === '/oauth/authorize' && method === 'GET') await this.authorize(req, res, url, base);
    else if (path === '/oauth/github/callback' && method === 'GET') await this.callback(req, res, url, base);
    else if (path === '/oauth/token' && method === 'POST') await this.token(req, res, base);
    else if (path === '/oauth/device_authorization' && method === 'POST' && !this.deviceOn()) sendJson(res, 400, { error: 'unsupported_grant_type', error_description: 'This office does not take sign-ins with a code.' });
    else if (path === '/oauth/device_authorization' && method === 'POST') await this.deviceStart(req, res, base);
    else if ((path === '/oauth/device' || path === '/oauth/device/confirm') && !this.deviceOn()) {
      const n = nonce();
      sendHtml(res, 404, messagePage({ nonce: n, title: 'Sign-in with a code is off', text: 'This office does not take sign-ins with a code. Sign in from the app on this computer.', bad: true, brand: this.brand() }), pageCsp(n));
    } else if (path === '/oauth/device' && method === 'GET') this.devicePageGet(res, base);
    else if (path === '/oauth/device' && method === 'POST') await this.devicePagePost(req, res, base);
    else if (path === '/oauth/device/confirm' && method === 'POST') await this.deviceConfirm(req, res, base);
    else if (path === '/oauth/revoke' && method === 'POST') await this.revoke(req, res);
    else return false;
    return true;
  }

  // ---- checking tokens (Auth calls this for auth.type github) ----

  async session(token: string): Promise<Session> {
    let p: JWTPayload;
    try {
      ({ payload: p } = await jwtVerify(token, this.keys().pub, { algorithms: ['ES256'], audience: ACCESS_AUDIENCE, typ: 'at+jwt', clockTolerance: CLOCK_TOLERANCE_S, requiredClaims: ['exp', 'iat', 'sub', 'iss'] }));
    } catch (e) {
      log.info('token refused', { reason: errMsg(e).slice(0, 120) });
      throw new AuthError(401, 'Your sign-in is not valid or has expired.');
    }
    const pub = this.o.cfg.server.public_url;
    if (pub && p.iss !== trim(pub)) throw new AuthError(401, 'Your sign-in is not valid or has expired.');
    if (typeof p.sid === 'string' && this.family(p.sid)?.revoked) throw new AuthError(401, 'Your sign-in has ended. Sign in again.');
    // the person the token was made for, still tied to the same GitHub account (by its id, not its login)
    const person = typeof p.sub === 'string' ? p.sub : '';
    if (!this.bound(person, Number(p.ghid))) throw new AuthError(403, 'You are not a member of this office.');
    // an admin ended this person's sign-ins after this token was made
    if (Number(p.gen || 0) < this.generation(person)) throw new AuthError(401, 'Your sign-in has ended. Sign in again.');
    return {
      viewer: { person, member: true, admin: this.o.cfg.admins.includes(person) }, expiresAt: (Number(p.exp) + CLOCK_TOLERANCE_S) * 1000,
      ...(typeof p.sid === 'string' ? { family: p.sid } : {}), client: typeof p.client_id === 'string' ? p.client_id : '',
    };
  }

  // ---- the browser sign-in ----

  private async authorize(req: IncomingMessage, res: ServerResponse, url: URL, base: string): Promise<void> {
    const n = nonce();
    const page = (status: number, title: string, text: string): void => sendHtml(res, status, messagePage({ nonce: n, title, text, bad: true, brand: this.brand() }), pageCsp(n));
    if (this.limited(req, 'authorize', 30)) return page(429, 'Too many sign-ins', 'Too many sign-ins from here. Wait a minute and try again.');
    const q = url.searchParams;
    // a parameter given twice counts as missing (RFC 6749 3.1)
    const one = (k: string): string => { const all = q.getAll(k); return all.length === 1 ? all[0] : ''; };
    const client = one('client_id'), redirectUri = one('redirect_uri');
    // before the return address is known to be ours, errors stay on this page (never an open redirect)
    if (!safeEqual(client, clientIdOf(this.o))) return page(400, 'Unknown app', 'This sign-in is for an app this office does not know.');
    if (!redirectAllowed(redirectUri, base)) return page(400, 'Wrong return address', 'This sign-in asks to go back somewhere this office does not allow.');
    const state = one('state'), nonceIn = one('nonce'), challenge = one('code_challenge');
    const back = (error: string, description: string): void => {
      const u = new URL(redirectUri);
      u.searchParams.set('error', error);
      u.searchParams.set('error_description', description);
      if (state) u.searchParams.set('state', state);
      u.searchParams.set('iss', base);
      redirect(res, u.toString(), 302);
    };
    if (one('response_type') !== 'code') return back('unsupported_response_type', 'Only response_type=code.');
    if (one('code_challenge_method') !== 'S256' || !CHALLENGE.test(challenge)) return back('invalid_request', 'PKCE with S256 is required.');
    if (!state || state.length > 512) return back('invalid_request', 'A state is required (at most 512 characters).');
    if (nonceIn.length > 512) return back('invalid_request', 'The nonce is too long.');
    const asked = one('scope').split(' ').filter(Boolean);
    if (!asked.includes('openid')) return back('invalid_scope', 'The openid scope is required.');
    const app = this.o.githubApp();
    if (!app) return back('temporarily_unavailable', 'This office has no GitHub App yet.');
    const id = random();
    await this.keepPending(res, base, id, {
      kind: 'authorize', until: Date.now() + PENDING_TTL_MS, client_id: client, redirect_uri: redirectUri,
      scope: asked.filter((s) => SCOPES.includes(s)).join(' '), state, ...(nonceIn ? { nonce: nonceIn } : {}), challenge,
    });
    redirect(res, app.authorizeUrl(`${base}/oauth/github/callback`, id), 302);
  }

  private async callback(req: IncomingMessage, res: ServerResponse, url: URL, base: string): Promise<void> {
    const n = nonce();
    const page = (status: number, ok: boolean, text: string): void => sendHtml(res, status, deviceDonePage({ nonce: n, ok, text, brand: this.brand() }), pageCsp(n));
    if (this.limited(req, 'callback', 30)) return page(429, false, 'Too many sign-ins from here. Wait a minute and try again.');
    const state = url.searchParams.get('state') || '';
    // the sign-in waits in a signed cookie of the browser that left: another browser (or a second use) has none
    const p = state ? await this.pendingOf(req, base, state) : null;
    if (!p) return page(400, false, 'This sign-in was started in another browser, was replaced by a newer one, was already used, or is too old. Start again from the app.');
    const cookie = pendingCookie(base);
    setCookie(res, cookie.name, '', { path: cookie.path, maxAge: 0, secure: cookie.secure });
    const fail = (error: string, text: string): void => {
      if (p.kind === 'device') {
        const d = this.devices.get(p.device!);
        if (d) d.denied = text;
        return page(403, false, text);
      }
      const u = new URL(p.redirect_uri!);
      u.searchParams.set('error', error);
      u.searchParams.set('error_description', text);
      u.searchParams.set('state', p.state!);
      u.searchParams.set('iss', base);
      redirect(res, u.toString(), 302);
    };
    if (url.searchParams.get('error')) return fail('access_denied', 'The sign-in was cancelled at GitHub.');
    const app = this.o.githubApp();
    if (!app) return fail('temporarily_unavailable', 'This office has no GitHub App.');
    let user: GhUser;
    try { user = await app.signedIn(url.searchParams.get('code') || '', `${base}/oauth/github/callback`); }
    catch (e) { log.warn('sign-in: GitHub did not confirm', { error: errMsg(e) }); return fail('access_denied', 'GitHub did not confirm who you are. Try again.'); }
    if (p.kind === 'device') {
      // a code can be sent to someone by a stranger who started it: the person sees who they are and where the
      // sign-in was asked from, and says yes or no (members only get this far; nobody is added before the yes)
      const who = await this.admit(user, false);
      if ('error' in who) { log.info('sign-in refused', { login: user.login, why: who.why }); return fail('access_denied', who.error); }
      const d = this.devices.get(p.device!);
      if (!d || d.until < Date.now() || d.approved || d.denied) return page(400, false, 'The code has run out. Start the sign-in again in the app.');
      const t = random();
      if (d.confirm) this.confirms.delete(d.confirm.token);
      d.confirm = { user, token: sha256(t), until: Math.min(Date.now() + CONFIRM_TTL_MS, d.until) };
      this.confirms.set(d.confirm.token, p.device!);
      const c = confirmCookie(base);
      setCookie(res, c.name, t, { path: c.path, maxAge: CONFIRM_TTL_MS / 1000, secure: c.secure });
      return sendHtml(res, 200, deviceConfirmPage({ nonce: n, office: this.o.cfg.office.name, code: showCode(d.user), login: user.login, name: user.name, from: d.from, ago: ago(Date.now() - d.at), token: t, brand: this.brand() }), pageCsp(n));
    }
    const who = await this.admit(user);
    if ('error' in who) { log.info('sign-in refused', { login: user.login, why: who.why }); return fail('access_denied', who.error); }
    const code = random();
    this.put(this.codes, sha256(code), { client_id: p.client_id!, redirect_uri: p.redirect_uri!, challenge: p.challenge!, nonce: p.nonce, scope: p.scope!, person: who.person, login: user.login, ghid: user.id, until: Date.now() + CODE_TTL_MS }, MAX_CODES);
    const u = new URL(p.redirect_uri!);
    u.searchParams.set('code', code);
    u.searchParams.set('state', p.state!);
    u.searchParams.set('iss', base);
    log.info('sign-in: code issued', { person: who.person });
    redirect(res, u.toString(), 302);
  }

  /** A GitHub account → a person of this office: a member of the account, found by its numeric id (then by its
   * login, for an office.yaml written by hand: the id is kept at that first sign-in). A login whose person is tied
   * to another id was freed by a rename and taken by someone else: refused. A member who is nobody yet is added
   * when auth.github.add_members is on (the default). With keep false, nothing is written yet (the person has not
   * said yes). */
  private async admit(user: GhUser, keep = true): Promise<{ person: string } | { error: string; why: string }> {
    const app = this.o.githubApp()!;
    if (!Number.isSafeInteger(user.id) || user.id <= 0) return { error: 'GitHub did not say who you are. Try again.', why: 'no id' };
    let member: boolean;
    try { member = await app.isMember(user); }
    catch (e) { log.warn('sign-in: membership check failed', { error: errMsg(e) }); return { error: 'GitHub did not answer. Try again in a minute.', why: 'check failed' }; }
    if (!member) return { error: `Only members of ${app.rec.account} on GitHub can sign in to this office. Ask an admin of ${app.rec.account} to add you, then try again.`, why: 'not a member' };
    const found = this.o.githubPerson(user);
    if (found && 'taken' in found) return { error: `The GitHub login ${user.login} belongs to another GitHub account in this office (its owner renamed it). Ask an admin.`, why: 'login of another account' };
    if (found) {
      if (keep && found.bind) { this.o.addIdentity(found.person, 'github_id', String(user.id)); log.info('sign-in: GitHub id kept', { person: found.person }); }
      if (keep && found.rename) {
        // the new login, for the GitHub source's events, unless another person still has it (an admin sorts that out)
        const other = this.o.ids.resolve(`github:${user.login}`);
        if (!other) this.o.addIdentity(found.person, 'github', user.login);
        log.info('sign-in: a renamed GitHub account', { person: found.person, ...(other ? { login_listed_for: other } : {}) });
      }
      return { person: found.person };
    }
    if (this.o.cfg.auth.github?.add_members === false) return { error: 'You are not in this office yet. Ask an admin to add you.', why: 'not in people' };
    // a full world lets in only the people already in it (spec/docs/model.md, Joining)
    const full = this.o.full();
    if (full) return { error: fullText(full.players, full.max), why: 'world full' };
    if (!keep) return { person: '' };
    try { return { person: this.o.addMember(user) }; }
    catch (e) { log.error('sign-in: could not add a member', { error: errMsg(e) }); return { error: 'This office could not add you. Ask an admin.', why: 'add failed' }; }
  }

  // ---- the token endpoint ----

  private async token(req: IncomingMessage, res: ServerResponse, base: string): Promise<void> {
    const err = (status: number, error: string, description: string, headers: Record<string, string> = {}): void =>
      sendJson(res, status, { error, error_description: description }, { pragma: 'no-cache', ...headers });
    if (this.limited(req, 'token', 120)) return err(429, 'slow_down', 'Too many requests. Wait a moment.', { 'retry-after': '10' });
    let f: URLSearchParams;
    try { f = await readForm(req, 16 * 1024); }
    catch (e) { return err(400, 'invalid_request', e instanceof HttpError ? e.message : 'Send a form.'); }
    const one = (k: string): string => { const all = f.getAll(k); return all.length === 1 ? all[0] : ''; };
    if (!safeEqual(one('client_id'), clientIdOf(this.o))) return err(401, 'invalid_client', 'Unknown client.');
    const grant = one('grant_type');
    if (grant === 'authorization_code') return this.codeGrant(one, res, base, err);
    if (grant === 'refresh_token') return this.refreshGrant(one, this.refreshCaller(req), res, base, err);
    if (grant === DEVICE_GRANT && this.deviceOn()) return this.deviceGrant(one, res, base, err);
    return err(400, 'unsupported_grant_type', 'Use authorization_code, refresh_token or the device code grant.');
  }

  private async codeGrant(one: (k: string) => string, res: ServerResponse, base: string, err: (s: number, e: string, d: string) => void): Promise<void> {
    const code = one('code'), h = sha256(code);
    const rec = code ? this.codes.get(h) : undefined;
    if (code) this.codes.delete(h); // single use: gone before anything else is checked
    if (!rec) {
      const s = code ? this.spent.get(h) : undefined;
      if (s?.family) { this.revokeFamily(s.family, 'code used twice'); log.warn('sign-in: a code was used twice; the sign-in it started is ended'); }
      return err(400, 'invalid_grant', 'This code is not valid or was already used.');
    }
    const spent = { family: null as string | null, until: Date.now() + PENDING_TTL_MS };
    this.spent.set(h, spent);
    if (rec.until < Date.now()) return err(400, 'invalid_grant', 'This code has run out.');
    if (rec.redirect_uri !== one('redirect_uri')) return err(400, 'invalid_grant', 'The redirect_uri is not the sign-in\'s.');
    const verifier = one('code_verifier');
    if (!VERIFIER.test(verifier) || !safeEqual(sha256(verifier), rec.challenge)) return err(400, 'invalid_grant', 'The code_verifier does not match.');
    if (!this.bound(rec.person, rec.ghid)) return err(400, 'invalid_grant', 'You are no longer in this office.');
    const t = await this.issue(base, { person: rec.person, login: rec.login, ghid: rec.ghid, scope: rec.scope, client_id: rec.client_id, nonce: rec.nonce });
    spent.family = t.family;
    sendJson(res, 200, t.body, { pragma: 'no-cache' });
  }

  private async refreshGrant(one: (k: string) => string, from: string | null, res: ServerResponse, base: string, err: (s: number, e: string, d: string, h?: Record<string, string>) => void): Promise<void> {
    const rt = one('refresh_token'), h = rt ? sha256(rt) : '';
    const row = rt ? this.o.store.get('SELECT * FROM oauth_refresh WHERE hash = ?', h) : undefined;
    if (!row) return err(400, 'invalid_grant', 'This refresh token is not valid.');
    const fam = this.family(String(row.family));
    if (!fam || fam.revoked) return err(400, 'invalid_grant', 'This sign-in has ended. Sign in again.');
    if (row.used != null) return this.reused(h, fam, String(row.scope), from, base, res, err);
    const now = Date.now();
    if (Number(row.expires) < now || fam.created + FAMILY_TTL_MS < now) return err(400, 'invalid_grant', 'This sign-in has run out. Sign in again.');
    if (!this.bound(fam.person, fam.ghid)) { this.revokeFamily(fam.id, 'not in the office'); return err(400, 'invalid_grant', 'You are no longer in this office.'); }
    const still = await this.stillMember(fam);
    if (still === 'no') { this.revokeFamily(fam.id, 'left the organization'); return err(400, 'invalid_grant', 'You are no longer a member of the organization.'); }
    if (still === 'unknown') return err(503, 'temporarily_unavailable', 'GitHub did not answer. Try again in a minute.', { 'retry-after': '60' });
    // spend the token and make its successor in one step (no await in between): a retry that comes while this
    // answer is on its way finds the successor
    const fresh = random(), at = Date.now();
    const took = Number(this.o.store.run('UPDATE oauth_refresh SET used = ? WHERE hash = ? AND used IS NULL', at, h).changes);
    if (took !== 1) return this.reused(h, fam, String(row.scope), from, base, res, err);
    // a retry window only where callers can be told apart
    if (from !== null) this.put(this.rotated, h, { refresh: fresh, until: at + REUSE_GRACE_MS, caller: from }, MAX_CODES);
    const t = await this.issue(base, { person: fam.person, login: fam.login, ghid: fam.ghid, scope: String(row.scope), client_id: fam.client_id, family: fam.id, refresh: fresh });
    sendJson(res, 200, t.body, { pragma: 'no-cache' });
  }

  /** A refresh token used a second time. Within a minute of its rotation, from the address that rotated it, while its
   * successor is unused, it is a retry whose answer was lost (the app tries again after 20 seconds, and GitHub can be
   * slow): it gets the same successor again, with new access and ID tokens, so the sign-in still has one refresh
   * token. Otherwise (later, from another address, or after the successor was used) the token was copied, and the
   * whole sign-in ends (RFC 9700 4.14.2). A copy used within that minute from the same address is not told apart.
   * Where callers cannot be told apart (from is null: behind a proxy without trust_proxy, all have its address), there
   * is no such minute: any reuse ends the sign-in. */
  private async reused(h: string, fam: Family, scope: string, from: string | null, base: string, res: ServerResponse, err: (s: number, e: string, d: string) => void): Promise<void> {
    const g = this.rotated.get(h), now = Date.now();
    const next = g && from !== null && g.until >= now && g.caller === from ? this.o.store.get('SELECT family, used FROM oauth_refresh WHERE hash = ?', sha256(g.refresh)) : undefined;
    if (g && next && next.used == null && String(next.family) === fam.id && this.bound(fam.person, fam.ghid)) {
      log.info('sign-in: a refresh was sent again; the same new refresh token is sent again', { person: fam.person });
      const t = await this.issue(base, { person: fam.person, login: fam.login, ghid: fam.ghid, scope, client_id: fam.client_id, family: fam.id, refresh: g.refresh, again: true });
      return sendJson(res, 200, t.body, { pragma: 'no-cache' });
    }
    const elsewhere = !!g && from !== null && g.until >= now && g.caller !== from;
    this.rotated.delete(h);
    const why = from === null ? 'refresh token used twice behind a proxy without trust_proxy (callers cannot be told apart)'
      : elsewhere ? 'refresh token used again from another address' : 'refresh token used twice';
    this.revokeFamily(fam.id, why);
    log.warn('sign-in: a refresh token was used twice; the sign-in is ended', { person: fam.person, why });
    return err(400, 'invalid_grant', 'This refresh token was already used. Sign in again.');
  }

  private async deviceGrant(one: (k: string) => string, res: ServerResponse, base: string, err: (s: number, e: string, d: string) => void): Promise<void> {
    const dc = one('device_code'), h = sha256(dc);
    const d = dc ? this.devices.get(h) : undefined;
    if (!d) return err(400, 'invalid_grant', 'This device code is not valid.');
    const now = Date.now();
    if (d.until < now) { this.dropDevice(h); return err(400, 'expired_token', 'The code has run out. Start again.'); }
    if (d.last && now - d.last < (d.interval - 1) * 1000) {
      d.interval = Math.min(d.interval + 5, 60);
      d.last = now;
      return err(400, 'slow_down', `Ask at most every ${d.interval} seconds.`);
    }
    d.last = now;
    if (d.denied) { this.dropDevice(h); return err(400, 'access_denied', d.denied); }
    if (!d.approved) return err(400, 'authorization_pending', 'Waiting for the person to sign in.');
    this.dropDevice(h); // single use
    if (!this.bound(d.approved.person, d.approved.ghid)) return err(400, 'access_denied', 'You are no longer in this office.');
    const t = await this.issue(base, { person: d.approved.person, login: d.approved.login, ghid: d.approved.ghid, scope: d.scope, client_id: d.client_id });
    sendJson(res, 200, t.body, { pragma: 'no-cache' });
  }

  /** Tokens for a person. refresh: the successor already chosen by a rotation; again: it is stored already (a retry). */
  private async issue(base: string, g: { person: string; login: string; ghid: number; scope: string; client_id: string; nonce?: string; family?: string; refresh?: string; again?: boolean }): Promise<{ body: Record<string, unknown>; family: string | null }> {
    const k = this.keys(), now = Math.floor(Date.now() / 1000);
    let family = g.family || null, refresh: string | undefined;
    if (g.scope.split(' ').includes('offline_access')) {
      if (!family) {
        family = random(16);
        this.o.store.run('INSERT INTO oauth_families (id, person, login, ghid, client_id, created, checked) VALUES (?,?,?,?,?,?,?)', family, g.person, g.login, g.ghid, g.client_id, Date.now(), Date.now());
      }
      refresh = g.refresh || random();
      if (!g.again) this.o.store.run('INSERT INTO oauth_refresh (hash, family, scope, created, expires) VALUES (?,?,?,?,?)', sha256(refresh), family, g.scope, Date.now(), Date.now() + REFRESH_TTL_MS);
    }
    // ghid: the GitHub account the person was when signing in; gen: their sign-ins' generation (an admin can end them)
    const access = await new SignJWT({ scope: g.scope, client_id: g.client_id, login: g.login, ghid: g.ghid, gen: this.generation(g.person), ...(family ? { sid: family } : {}) })
      .setProtectedHeader({ alg: 'ES256', kid: k.kid, typ: 'at+jwt' }).setIssuer(base).setSubject(g.person).setAudience(ACCESS_AUDIENCE)
      .setIssuedAt(now).setExpirationTime(now + ACCESS_TTL_S).setJti(random(12)).sign(k.priv);
    const id = await new SignJWT({ ...(g.nonce ? { nonce: g.nonce } : {}), name: this.o.ids.name(g.person), preferred_username: g.login })
      .setProtectedHeader({ alg: 'ES256', kid: k.kid, typ: 'JWT' }).setIssuer(base).setSubject(g.person).setAudience(g.client_id)
      .setIssuedAt(now).setExpirationTime(now + ACCESS_TTL_S).sign(k.priv);
    this.pruneStore();
    return { family, body: { access_token: access, token_type: 'Bearer', expires_in: ACCESS_TTL_S, id_token: id, scope: g.scope, ...(refresh ? { refresh_token: refresh } : {}) } };
  }

  // ---- the office's own pages' sign-ins (board/page.ts, play.ts: clients of this issuer on the server itself) ----

  /** Trades a code a page got back at its callback for a page session: a sign-in family of the page's client id with no
   * refresh token, in a cookie signed with the office's key. The token endpoint's checks: single use (a second try ends
   * the sign-in it started), the return address, PKCE, still in the office. */
  async pageSignIn(c: PageClient, code: string, redirectUri: string, verifier: string): Promise<{ cookie: string; person: string } | { error: string }> {
    const h = sha256(code);
    const rec = code ? this.codes.get(h) : undefined;
    if (code) this.codes.delete(h);
    if (!rec) {
      const s = code ? this.spent.get(h) : undefined;
      if (s?.family) { this.revokeFamily(s.family, 'code used twice'); log.warn('sign-in: a code was used twice; the sign-in it started is ended'); }
      return { error: 'This sign-in was already used or is too old. Sign in again.' };
    }
    const spent = { family: null as string | null, until: Date.now() + PENDING_TTL_MS };
    this.spent.set(h, spent);
    if (rec.until < Date.now()) return { error: 'This sign-in took too long. Sign in again.' };
    if (rec.redirect_uri !== redirectUri || !VERIFIER.test(verifier) || !safeEqual(sha256(verifier), rec.challenge)) return { error: 'This sign-in was started in another browser. Sign in again.' };
    if (!this.bound(rec.person, rec.ghid)) return { error: 'You are no longer in this office.' };
    const family = random(16), now = Date.now(), k = this.keys(), s = Math.floor(now / 1000);
    this.o.store.run('INSERT INTO oauth_families (id, person, login, ghid, client_id, created, checked) VALUES (?,?,?,?,?,?,?)', family, rec.person, rec.login, rec.ghid, c.id, now, now);
    spent.family = family;
    const cookie = await new SignJWT({ ghid: rec.ghid, gen: this.generation(rec.person), sid: family })
      .setProtectedHeader({ alg: 'ES256', kid: k.kid, typ: c.typ }).setAudience(c.audience).setSubject(rec.person)
      .setIssuedAt(s).setExpirationTime(s + c.maxAgeS).sign(k.priv);
    this.pruneStore();
    log.info(`sign-in: ${c.what}`, { person: rec.person });
    return { cookie, person: rec.person };
  }

  private async pageClaims(c: PageClient, cookie: string): Promise<JWTPayload | null> {
    try {
      const { payload } = await jwtVerify(cookie, this.keys().pub, { algorithms: ['ES256'], typ: c.typ, audience: c.audience, requiredClaims: ['exp', 'sub', 'sid'] });
      return typeof payload.sub === 'string' && typeof payload.sid === 'string' ? payload : null;
    } catch { return null; }
  }

  /** The person of a page session, or null: ended (signed out, or by an admin), run out, no longer in the office, or no
   * longer a member of the organization (asked again every 10 minutes, as a renewal does). family: the sign-in's id;
   * until: when the cookie runs out (ms). */
  async pageSession(c: PageClient, cookie: string): Promise<{ person: string; admin: boolean; family: string; login: string; ghid: number; until: number } | null> {
    const r = await this.pageCheck(c, cookie);
    return r === 'unknown' ? null : r;
  }

  /** pageSession, or 'unknown' when GitHub did not answer whether the person is still a member and the last answer is
   * over a day old: the sign-in is kept, as a renewal keeps it (503), and asked about again later. `ask` false: the
   * sign-in as the office knows it, without a question to GitHub. */
  async pageCheck(c: PageClient, cookie: string, ask = true): Promise<{ person: string; admin: boolean; family: string; login: string; ghid: number; until: number } | null | 'unknown'> {
    const p = await this.pageClaims(c, cookie);
    if (!p) return null;
    const person = String(p.sub), fam = this.family(String(p.sid));
    if (!fam || fam.revoked || fam.person !== person || fam.client_id !== c.id || fam.created + FAMILY_TTL_MS < Date.now()) return null;
    if (!this.bound(person, Number(p.ghid))) { this.revokeFamily(fam.id, 'not in the office'); return null; }
    if (Number(p.gen || 0) < this.generation(person)) return null;
    const still = ask ? await this.stillMember(fam) : 'yes';
    if (still === 'no') { this.revokeFamily(fam.id, 'left the organization'); return null; }
    if (still === 'unknown') return 'unknown';
    return { person, admin: this.o.cfg.admins.includes(person), family: fam.id, login: fam.login, ghid: fam.ghid, until: Number(p.exp) * 1000 };
  }

  /** Signs a page session out (its family ends). The family that ended, or null (not a session of this page). */
  async endPageSession(c: PageClient, cookie: string): Promise<string | null> {
    const p = await this.pageClaims(c, cookie);
    if (!p) return null;
    this.revokeFamily(String(p.sid), 'signed out');
    return String(p.sid);
  }

  /** The board page's session (board/page.ts). */
  boardSignIn(code: string, redirectUri: string, verifier: string): Promise<{ cookie: string; person: string } | { error: string }> { return this.pageSignIn(BOARD_PAGE, code, redirectUri, verifier); }
  async boardSession(cookie: string): Promise<{ person: string; admin: boolean } | null> {
    const s = await this.pageSession(BOARD_PAGE, cookie);
    return s ? { person: s.person, admin: s.admin } : null;
  }
  async endBoardSession(cookie: string): Promise<void> { await this.endPageSession(BOARD_PAGE, cookie); }

  /** An access token for the office in a browser (play.ts), from its page session: the apps' kind of token (audience
   * agent-office, at most 10 minutes and never past the page session), with the web page's client id and the page
   * session's family as its sid, so ending that session ends the token too. No refresh token: the page asks again. The
   * answer names the person the token is for. */
  async webToken(base: string, s: { person: string; family: string; login: string; ghid: number; until: number }): Promise<TokenAnswer> {
    const k = this.keys(), now = Math.floor(Date.now() / 1000);
    const exp = Math.min(now + ACCESS_TTL_S, Math.floor(s.until / 1000));
    const access = await new SignJWT({ scope: WEB_SCOPE, client_id: WEB_PAGE.id, login: s.login, ghid: s.ghid, gen: this.generation(s.person), sid: s.family })
      .setProtectedHeader({ alg: 'ES256', kid: k.kid, typ: 'at+jwt' }).setIssuer(base).setSubject(s.person).setAudience(ACCESS_AUDIENCE)
      .setIssuedAt(now).setExpirationTime(exp).setJti(random(12)).sign(k.priv);
    return { access_token: access, token_type: 'Bearer', expires_in: Math.max(0, exp - now), person: s.person };
  }

  // ---- sign-in with a code (RFC 8628) ----

  private async deviceStart(req: IncomingMessage, res: ServerResponse, base: string): Promise<void> {
    const err = (status: number, error: string, description: string): void => sendJson(res, status, { error, error_description: description }, { pragma: 'no-cache' });
    if (this.limited(req, 'device', 10)) return err(429, 'slow_down', 'Too many sign-ins from here. Wait a minute.');
    let f: URLSearchParams;
    try { f = await readForm(req, 4096); } catch (e) { return err(400, 'invalid_request', e instanceof HttpError ? e.message : 'Send a form.'); }
    const client = f.getAll('client_id').length === 1 ? f.get('client_id')! : '';
    if (!safeEqual(client, clientIdOf(this.o))) return err(401, 'invalid_client', 'Unknown client.');
    const asked = (f.get('scope') || 'openid').split(' ').filter(Boolean);
    if (!asked.includes('openid')) return err(400, 'invalid_scope', 'The openid scope is required.');
    if (!this.o.githubApp()) return err(503, 'temporarily_unavailable', 'This office has no GitHub App yet.');
    this.prune();
    const caller = this.caller(req);
    if (this.devices.size >= BUSY_DEVICES && (this.devicesBy.get(caller) || 0) >= DEVICES_PER_CALLER) return err(429, 'slow_down', 'Too many sign-ins with a code are open from here. Finish one, or wait a few minutes.');
    if (this.devices.size >= MAX_DEVICES) return err(503, 'temporarily_unavailable', 'Too many sign-ins at once. Try again in a minute.');
    const dc = random();
    let user = '';
    do user = Array.from({ length: 8 }, () => USER_CODE_LETTERS[randomInt(USER_CODE_LETTERS.length)]).join(''); while (this.userCodes.has(user));
    const h = sha256(dc), now = Date.now();
    this.devices.set(h, {
      user, client_id: client, scope: asked.filter((s) => SCOPES.includes(s)).join(' '), until: now + DEVICE_TTL_S * 1000, interval: DEVICE_INTERVAL_S, last: 0,
      caller, from: clientIp(req, this.o.cfg.server).slice(0, 64), at: now,
    });
    this.devicesBy.set(caller, (this.devicesBy.get(caller) || 0) + 1);
    this.userCodes.set(user, h);
    // no verification_uri_complete: a link with the code filled in is what a stranger would send a member; the
    // person types the code their own device shows
    sendJson(res, 200, {
      device_code: dc, user_code: showCode(user), verification_uri: `${base}/oauth/device`, expires_in: DEVICE_TTL_S, interval: DEVICE_INTERVAL_S,
    }, { pragma: 'no-cache' });
  }

  /** The line at the top of the sign-in pages: the world's name in a sport world (brand.ts). */
  private brand(): string { return brandText(this.o.cfg); }

  private devicePageGet(res: ServerResponse, base: string): void {
    const n = nonce(), csrf = random(18), c = csrfCookie(base);
    setCookie(res, c.name, csrf, { path: c.path, maxAge: 1800, secure: c.secure });
    // never filled in from the address: the person types the code their own device shows
    sendHtml(res, 200, devicePage({ nonce: n, office: this.o.cfg.office.name, code: '', csrf, brand: this.brand() }), this.formCsp(n));
  }

  private async devicePagePost(req: IncomingMessage, res: ServerResponse, base: string): Promise<void> {
    const n = nonce(), c = csrfCookie(base);
    const again = (status: number, error: string, code = ''): void => {
      const csrf = random(18);
      setCookie(res, c.name, csrf, { path: c.path, maxAge: 1800, secure: c.secure });
      sendHtml(res, status, devicePage({ nonce: n, office: this.o.cfg.office.name, code, csrf, error, brand: this.brand() }), this.formCsp(n));
    };
    if (this.limited(req, 'device-page', 10)) return again(429, 'Too many tries. Wait a minute.');
    if (!sameOrigin(req, base)) return again(403, 'This form came from another site.');
    let f: URLSearchParams;
    try { f = await readForm(req, 4096); } catch { return again(400, 'Send the form again.'); }
    const csrf = cookies(req)[c.name] || '';
    if (!csrf || !safeEqual(csrf, f.get('csrf') || '')) return again(403, 'This page is too old. Check the code and try again.');
    const user = normalizeUserCode(f.get('user_code') || '');
    const h = user ? this.userCodes.get(user) : undefined;
    const d = h ? this.devices.get(h) : undefined;
    if (!h || !d || d.until < Date.now() || d.approved || d.denied) return again(400, 'That code is not valid or has run out. Check the code your app shows.', showCode(user));
    const app = this.o.githubApp();
    if (!app) return again(503, 'This office has no GitHub App yet.');
    const id = random();
    await this.keepPending(res, base, id, { kind: 'device', until: Math.min(Date.now() + PENDING_TTL_MS, d.until), device: h });
    redirect(res, app.authorizeUrl(`${base}/oauth/github/callback`, id), 303);
  }

  /** The approve page's answer: the person saw who they are signing in as and where the sign-in was asked from. */
  private async deviceConfirm(req: IncomingMessage, res: ServerResponse, base: string): Promise<void> {
    const n = nonce();
    const page = (status: number, ok: boolean, text: string): void => sendHtml(res, status, deviceDonePage({ nonce: n, ok, text, brand: this.brand() }), pageCsp(n));
    if (this.limited(req, 'device-confirm', 20)) return page(429, false, 'Too many tries. Wait a minute.');
    if (!sameOrigin(req, base)) return page(403, false, 'This form came from another site.');
    let f: URLSearchParams;
    try { f = await readForm(req, 4096); } catch { return page(400, false, 'Send the form again.'); }
    // the token is in the page and in a cookie of the browser that came back from GitHub (both must match)
    const c = confirmCookie(base), t = f.get('token') || '', mine = cookies(req)[c.name] || '';
    if (!t || !mine || !safeEqual(t, mine)) return page(403, false, 'This page is too old, or it was opened in another browser. Start the sign-in again in the app.');
    setCookie(res, c.name, '', { path: c.path, maxAge: 0, secure: c.secure });
    const h = this.confirms.get(sha256(t));
    this.confirms.delete(sha256(t));
    const d = h ? this.devices.get(h) : undefined;
    if (!h || !d || !d.confirm || d.confirm.token !== sha256(t) || d.confirm.until < Date.now() || d.until < Date.now() || d.approved || d.denied) return page(400, false, 'The code has run out. Start the sign-in again in the app.');
    const user = d.confirm.user;
    d.confirm = undefined;
    if (f.get('action') !== 'approve') {
      d.denied = 'The sign-in was denied.';
      log.info('sign-in with a code denied', { login: user.login });
      return sendHtml(res, 200, deviceDonePage({ nonce: n, ok: true, title: 'Denied', text: 'Nobody was signed in. If you did not start this sign-in yourself, someone sent you the code: you can forget it.', brand: this.brand() }), pageCsp(n));
    }
    const who = await this.admit(user);
    if ('error' in who) { d.denied = who.error; log.info('sign-in refused', { login: user.login, why: who.why }); return page(403, false, who.error); }
    // the code may have run out or been ended while GitHub answered
    if (this.devices.get(h) !== d || d.until < Date.now() || d.denied) return page(400, false, 'The code has run out. Start the sign-in again in the app.');
    d.approved = { person: who.person, login: user.login, ghid: user.id };
    log.info('sign-in with a code approved', { person: who.person });
    return page(200, true, `Go back to Agent Office: it opens the ${speaksAsClub(this.o.cfg.world.theme) ? 'world' : 'office'} in a moment. You can close this page.`);
  }

  private async revoke(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (this.limited(req, 'revoke', 30)) { sendJson(res, 429, { error: 'slow_down' }); return; }
    let f: URLSearchParams;
    try { f = await readForm(req, 4096); } catch { sendJson(res, 400, { error: 'invalid_request' }); return; }
    if (!safeEqual(f.get('client_id') || '', clientIdOf(this.o))) { sendJson(res, 401, { error: 'invalid_client' }); return; }
    const row = this.o.store.get('SELECT family FROM oauth_refresh WHERE hash = ?', sha256(f.get('token') || ''));
    if (row) this.revokeFamily(String(row.family), 'signed out');
    sendJson(res, 200, {}); // RFC 7009: the same answer whether or not the token was known
  }

  // ---- sign-in families (one sign-in and the refresh tokens rotated from it) ----

  family(id: string): Family | null {
    const r = this.o.store.get('SELECT * FROM oauth_families WHERE id = ?', id);
    return r ? { id: String(r.id), person: String(r.person), login: String(r.login), ghid: Number(r.ghid) || 0, client_id: String(r.client_id), created: Number(r.created), checked: Number(r.checked), revoked: r.revoked == null ? null : Number(r.revoked) } : null;
  }
  revokeFamily(id: string, why: string): void {
    this.o.store.run('UPDATE oauth_families SET revoked = ?, why = ? WHERE id = ? AND revoked IS NULL', Date.now(), why, id);
  }
  /** Ends every sign-in of a person, at once (the admin page's "End sign-ins"): their refresh tokens stop working,
   * the access tokens they hold now are refused (a new generation), and codes and approved device sign-ins not yet
   * traded are dropped. They can sign in again (if they still may). */
  revokePerson(person: string, why: string): number {
    this.o.store.setKv(`oauth:gen:${person}`, this.generation(person) + 1);
    for (const [k, c] of this.codes) if (c.person === person) this.codes.delete(k);
    for (const d of this.devices.values()) if (d.approved?.person === person) { d.approved = undefined; d.denied = 'This sign-in was ended by an admin.'; }
    const n = Number(this.o.store.run('UPDATE oauth_families SET revoked = ?, why = ? WHERE person = ? AND revoked IS NULL', Date.now(), why, person).changes);
    log.info('sign-in: all sign-ins of a person ended', { person, why, families: n });
    return n;
  }
  /** Live sign-ins (that can still be renewed) per person, for the admin page. */
  liveSignins(): Record<string, number> {
    const out: Record<string, number> = {}, now = Date.now();
    for (const r of this.o.store.all('SELECT person, COUNT(*) AS n FROM oauth_families WHERE revoked IS NULL AND created > ? GROUP BY person', now - FAMILY_TTL_MS)) out[String(r.person)] = Number(r.n);
    return out;
  }
  /** Per person, for the admin page: the last time one of their sign-ins was made or renewed (ms), ended ones too
   *  (kept 7 days after they end). */
  lastSignins(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const r of this.o.store.all('SELECT person, MAX(MAX(created, checked)) AS last FROM oauth_families GROUP BY person')) out[String(r.person)] = Number(r.last);
    return out;
  }
  /** A person's sign-in generation: tokens of an older one are refused. */
  private generation(person: string): number { return this.o.store.kv<number>(`oauth:gen:${person}`, 0); }
  /** The person is in the office and is still that GitHub account (by its numeric id). */
  private bound(person: string, ghid: number): boolean {
    return !!person && Number.isSafeInteger(ghid) && ghid > 0 && this.o.ids.people.has(person) && this.o.identityValues(person, 'github_id').includes(String(ghid));
  }
  private async stillMember(f: Family): Promise<'yes' | 'no' | 'unknown'> {
    const now = Date.now();
    if (now - f.checked < MEMBER_RECHECK_MS) return 'yes';
    const app = this.o.githubApp();
    try {
      if (!app) throw new Error('no GitHub App');
      // by the account's id: its login may have changed (and been taken by someone else) since the sign-in
      const m = await app.memberById(f.ghid);
      if (m.member) this.o.store.run('UPDATE oauth_families SET checked = ?, login = ? WHERE id = ?', now, m.login || f.login, f.id);
      return m.member ? 'yes' : 'no';
    } catch (e) {
      log.warn('sign-in: membership check failed', { error: errMsg(e) });
      return now - f.checked < MEMBER_GRACE_MS ? 'yes' : 'unknown';
    }
  }

  // ---- housekeeping ----

  /** The code page's policy: its form posts here, and the answer goes on to GitHub (form-action covers redirects). */
  private formCsp(n: string): string {
    const web = this.o.githubApp()?.web;
    return pageCsp(n, { formAction: web ? [originOf(web)] : [] });
  }

  /** Who a caller counts as: their address, an IPv6 address by its /64. */
  private caller(req: IncomingMessage): string { return rateKey(clientIp(req, this.o.cfg.server)); }
  /** Who a refresh comes from, for its retry window: the caller, or null where callers cannot be told apart (behind a
   * proxy the office does not trust, every caller has the proxy's address). */
  private refreshCaller(req: IncomingMessage): string | null {
    const s = this.o.cfg.server;
    return callersApart(req, s.public_url, !!s.trust_proxy) ? this.caller(req) : null;
  }
  private limited(req: IncomingMessage, what: string, max: number): boolean {
    return this.limits.limited(`${what}:${this.caller(req)}`, max);
  }
  private put<T>(m: Map<string, T>, k: string, v: T, max: number): void {
    while (m.size >= max) m.delete(m.keys().next().value as string);
    m.set(k, v);
  }

  /** Keeps a sign-in that leaves for GitHub in a cookie signed with the office's key, tied to its state: the office
   * keeps nothing per waiting sign-in, so no number of callers can fill a table or push a sign-in out. The cookie
   * replaces the browser's older waiting sign-in, if any. */
  private async keepPending(res: ServerResponse, base: string, state: string, p: Pending): Promise<void> {
    const k = this.keys(), c = pendingCookie(base);
    const jwt = await new SignJWT({ ...p, s: sha256(state) } as unknown as JWTPayload).setProtectedHeader({ alg: 'ES256', kid: k.kid, typ: 'ao-pending' })
      .setAudience(PENDING_AUDIENCE).setExpirationTime(Math.floor(p.until / 1000)).sign(k.priv);
    setCookie(res, c.name, jwt, { path: c.path, maxAge: PENDING_TTL_MS / 1000, secure: c.secure });
  }
  /** The waiting sign-in this browser keeps for this state, or null (another browser, run out, or not ours). */
  private async pendingOf(req: IncomingMessage, base: string, state: string): Promise<Pending | null> {
    const v = cookies(req)[pendingCookie(base).name];
    if (!v) return null;
    try {
      const { payload } = await jwtVerify(v, this.keys().pub, { algorithms: ['ES256'], typ: 'ao-pending', audience: PENDING_AUDIENCE, requiredClaims: ['exp'] });
      const p = payload as unknown as Pending & { s?: string };
      return p.s === sha256(state) && (p.kind === 'authorize' || p.kind === 'device') && p.until >= Date.now() ? p : null;
    } catch { return null; }
  }

  private dropDevice(h: string): void {
    const d = this.devices.get(h);
    if (d) {
      this.userCodes.delete(d.user);
      if (d.confirm) this.confirms.delete(d.confirm.token);
      const n = (this.devicesBy.get(d.caller) || 1) - 1;
      if (n > 0) this.devicesBy.set(d.caller, n); else this.devicesBy.delete(d.caller);
    }
    this.devices.delete(h);
  }
  private prune(now = Date.now()): void {
    if (now - this.prunedAt < 10_000) return;
    this.prunedAt = now;
    for (const [k, v] of this.codes) if (v.until < now) this.codes.delete(k);
    for (const [k, v] of this.spent) if (v.until < now) this.spent.delete(k);
    for (const [k, v] of this.rotated) if (v.until < now) this.rotated.delete(k);
    // run-out codes stay 10 more minutes, so a late ask hears expired_token
    for (const [k, v] of this.devices) if (v.until + PENDING_TTL_MS < now) this.dropDevice(k);
  }
  private pruneStore(now = Date.now()): void {
    if (now - this.storePrunedAt < HOUR) return;
    this.storePrunedAt = now;
    this.o.store.run('DELETE FROM oauth_refresh WHERE expires < ?', now - DAY);
    this.o.store.run('DELETE FROM oauth_families WHERE (revoked IS NOT NULL AND revoked < ?) OR created < ?', now - 7 * DAY, now - FAMILY_TTL_MS - DAY);
    this.o.store.run('DELETE FROM oauth_refresh WHERE family NOT IN (SELECT id FROM oauth_families)');
  }
}

/** A form post from this office's own pages (a missing Origin header is allowed: some browsers send none). */
export function sameOrigin(req: IncomingMessage, base: string): boolean {
  const o = req.headers.origin;
  return o === undefined || o === originOf(base);
}
