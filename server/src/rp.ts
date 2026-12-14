// The office's own pages sign people in through the office's OpenID Connect provider (auth.type oidc with
// auth.web_client_id): the office in a browser (/play, play.ts) and the board page (/board, board/page.ts). The pages
// are one client of the provider, auth.web_client_id: a public client with PKCE (S256), or with web_client_secret_env
// a confidential one; its return addresses are <office>/play/callback and <office>/board/callback.
// Back from the provider, the office trades the code at the provider's token endpoint (at auth.backchannel_url when it
// is set), checks the token as it checks the apps' (auth.ts: the person, and add_members), and keeps a page session: a
// row of the office's SQLite file with the provider's tokens sealed with a key in <data>/secrets (AES-256-GCM), under
// the hash of a random id that only the page's HttpOnly cookie holds. The office in a browser gets the provider's
// access tokens from /play/token (one renewal at a time per session, with the refresh token); the board page asks the
// provider again (a renewal) at most every 10 minutes whether the person may still sign in. A provider that does not
// answer is forgiven for a day after the last yes, as the GitHub sign-in is (oauth.ts). Signing out ends the session
// and revokes its refresh token at the provider. Tokens and codes are never logged.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { decodeJwt } from 'jose';
import type { Office } from './office.ts';
import { Auth, AuthError } from './auth.ts';
import { deadline, random, sha256 } from './web.ts';
import { log, errMsg } from './log.ts';

export type Page = 'play' | 'board';
/** A page session that may be used: who, whether an admin, its sign-in family at the provider (the token's sid, to
 * end its live sockets), and until when its token is good (ms). */
export interface PageSession { person: string; admin: boolean; family: string; until: number }
/** What /play/token answers: a token, and the person it is for (their id in the feed): the app then knows when the browser
 * is signed in as another person than the one on its screen. */
export type TokenAnswer = { access_token: string; token_type: 'Bearer'; expires_in: number; person: string };
export type TokenRefusal = { status: number; error: string; message: string };

const MIN = 60_000, DAY = 24 * 60 * MIN;
/** The pages' cookie lives a week, as the GitHub sign-in's pages' cookies do (oauth.ts WEB_PAGE). */
export const PAGE_SESSION_S = 7 * 24 * 3600;
/** A token with less than this left is renewed before it is handed out. */
const RENEW_EARLY_MS = 2 * MIN;
/** The board page asks the provider again at most this often; a provider out of reach is forgiven for a day. */
const RECHECK_MS = 10 * MIN, GRACE_MS = DAY;
const DEFAULT_SCOPES = ['openid', 'email', 'profile', 'offline_access'];

class ProviderError extends Error {
  status: number; code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}

interface Tokens { bearer: string; refresh: string | null }
interface Row { id: string; page: string; person: string; admin: number; sid: string | null; sealed: string; access_exp: number; created: number; checked: number; ended: number | null }

export class PageSignIn {
  private o: Office;
  private auth: Auth;
  private aead: Buffer | null = null;
  /** One renewal at a time per session (a refresh token is spent by its use). */
  private renewing = new Map<string, Promise<TokenAnswer | TokenRefusal>>();
  constructor(office: Office) { this.o = office; this.auth = new Auth(office); }

  /** The pages sign in through the provider: auth oidc with web_client_id. */
  on(): boolean { const a = this.o.cfg.auth; return a.type === 'oidc' && !!a.web_client_id; }

  /** Where the browser goes to sign in (the provider's own address, never the back channel). */
  async authorizeUrl(page: Page, base: string, state: string, verifier: string): Promise<string> {
    const a = this.o.cfg.auth, m = await this.auth.metadata();
    if (!m.authorization_endpoint || !/^https?:\/\//.test(m.authorization_endpoint)) throw new Error('the provider names no authorization endpoint');
    const u = new URL(m.authorization_endpoint);
    for (const [k, v] of Object.entries({
      response_type: 'code', client_id: a.web_client_id!, redirect_uri: `${base}/${page}/callback`, scope: (a.scopes || DEFAULT_SCOPES).join(' '),
      state, code_challenge: sha256(verifier), code_challenge_method: 'S256', ...(a.audience ? { audience: a.audience } : {}),
    })) u.searchParams.set(k, v);
    return u.toString();
  }

  /** Back from the provider with a code: the page session's cookie value and its person, or why not. */
  async finish(page: Page, base: string, code: string, verifier: string): Promise<{ cookie: string; person: string } | { error: string }> {
    if (!code) return { error: 'The sign-in came back without a code. Sign in again.' };
    let t: Tokens;
    try { t = await this.call('authorization_code', { code, redirect_uri: `${base}/${page}/callback`, code_verifier: verifier }); }
    catch (e) { return { error: e instanceof ProviderError && e.status === 400 ? 'This sign-in was already used or is too old. Sign in again.' : 'The sign-in service did not answer. Try again in a minute.' }; }
    let s: Awaited<ReturnType<Auth['session']>>;
    try { s = await this.auth.session(`Bearer ${t.bearer}`); }
    catch (e) { return { error: e instanceof AuthError ? e.message : 'Your sign-in could not be checked. Sign in again.' }; }
    const person = s.viewer.person!, cookie = random(32), now = Date.now();
    this.o.store.run('INSERT INTO page_sessions (id, page, person, admin, sid, sealed, access_exp, created, checked) VALUES (?,?,?,?,?,?,?,?,?)',
      sha256(cookie), page, person, s.viewer.admin ? 1 : 0, s.family || null, this.seal(t), expOf(t.bearer, s.expiresAt), now, now);
    this.prune(now);
    log.info(`sign-in: ${page === 'play' ? 'office in a browser' : 'board page'}`, { person });
    return { cookie, person };
  }

  /** The person of a page session, or null (none, signed out, ended at the provider, no longer in the office), or
   * 'unknown' when the provider did not answer and its last yes is over a day old. The board page asks the provider
   * again every 10 minutes; the office in a browser asks when the app wants a new token (token). */
  async check(page: Page, cookie: string): Promise<PageSession | null | 'unknown'> {
    const r = this.row(page, cookie);
    if (!r) return null;
    const now = Date.now();
    if (!this.o.ids.people.has(r.person)) { this.endRow(r, 'not in the office'); return null; }
    if (page === 'play' || now - r.checked < RECHECK_MS) return this.session(r);
    const t = await this.renew(r);
    if ('access_token' in t) return this.session(this.row(page, cookie) || r);
    if (t.status === 503) return now - r.checked < GRACE_MS ? this.session(r) : 'unknown';
    return null;
  }

  /** POST /play/token: the provider's access token for the app, renewed when it has less than two minutes left. */
  async token(cookie: string): Promise<TokenAnswer | TokenRefusal> {
    const r = this.row('play', cookie);
    if (!r) return { status: 401, error: 'signed_out', message: 'Your sign-in has ended. Sign in again.' };
    if (!this.o.ids.people.has(r.person)) { this.endRow(r, 'not in the office'); return { status: 401, error: 'signed_out', message: 'You are no longer in this office.' }; }
    const left = r.access_exp - Date.now();
    if (left >= RENEW_EARLY_MS) {
      const t = this.open(r.sealed);
      if (t) return { access_token: t.bearer, token_type: 'Bearer', expires_in: Math.floor(left / 1000), person: r.person };
    }
    return this.renew(r);
  }

  /** Ends every page session of a person at once (the provider removed them: member-changes.ts). Their refresh tokens
   * are not revoked here: the provider ended them itself. How many ended. */
  endPerson(person: string, why: string): number {
    const n = Number(this.o.store.run('UPDATE page_sessions SET ended = ?, sealed = ? WHERE person = ? AND ended IS NULL', Date.now(), '', person).changes);
    if (n) log.info('sign-in: a person\'s page sign-ins ended', { person, why, sessions: n });
    return n;
  }
  /** A person's page sessions are no admin's from now on (the provider says they are no longer an admin; each one's
   * next renewal reads the provider's new token). */
  notAdmin(person: string): void {
    this.o.store.run('UPDATE page_sessions SET admin = 0 WHERE person = ? AND ended IS NULL', person);
  }

  /** Signs a page session out: it ends here, and its refresh token at the provider. Its sign-in family at the
   * provider (to end its live sockets), or null when the cookie was no session of this page. */
  async end(page: Page, cookie: string): Promise<string | null> {
    const r = this.row(page, cookie);
    if (!r) return null;
    this.endRow(r, 'signed out');
    const t = this.open(r.sealed);
    if (t?.refresh) await this.revoke(t.refresh);
    return r.sid || '';
  }

  // ---- the provider's token endpoint ----

  private renew(r: Row): Promise<TokenAnswer | TokenRefusal> {
    const going = this.renewing.get(r.id);
    if (going) return going;
    const p = this.renewNow(r).finally(() => this.renewing.delete(r.id));
    this.renewing.set(r.id, p);
    return p;
  }

  private async renewNow(r: Row): Promise<TokenAnswer | TokenRefusal> {
    const signedOut = (message: string): TokenRefusal => ({ status: 401, error: 'signed_out', message });
    const t = this.open(r.sealed);
    if (!t?.refresh) { this.endRow(r, 'no refresh token'); return signedOut('Your sign-in has ended. Sign in again.'); }
    let next: Tokens;
    try { next = await this.call('refresh_token', { refresh_token: t.refresh }); }
    catch (e) {
      if (e instanceof ProviderError && e.status >= 400 && e.status < 500 && e.code !== 'slow_down' && e.code !== 'temporarily_unavailable') {
        this.endRow(r, 'ended at the provider');
        return signedOut('Your sign-in has ended. Sign in again.');
      }
      log.warn('sign-in: the provider did not renew a page sign-in', { error: errMsg(e) });
      return { status: 503, error: 'temporarily_unavailable', message: 'The sign-in service did not answer. Try again in a minute.' };
    }
    // the provider may keep the same refresh token (no rotation)
    if (!next.refresh) next.refresh = t.refresh;
    let s: Awaited<ReturnType<Auth['session']>>;
    try { s = await this.auth.session(`Bearer ${next.bearer}`); }
    catch (e) {
      if (e instanceof AuthError && e.status < 500) { this.endRow(r, 'refused'); return signedOut(e.message); }
      return { status: 503, error: 'temporarily_unavailable', message: 'Your sign-in could not be checked. Try again in a minute.' };
    }
    if (s.viewer.person !== r.person) { this.endRow(r, 'another person'); return signedOut('Your sign-in has ended. Sign in again.'); }
    const exp = expOf(next.bearer, s.expiresAt), now = Date.now();
    this.o.store.run('UPDATE page_sessions SET sealed = ?, access_exp = ?, checked = ?, admin = ?, sid = COALESCE(?, sid) WHERE id = ? AND ended IS NULL',
      this.seal(next), exp, now, s.viewer.admin ? 1 : 0, s.family || null, r.id);
    return { access_token: next.bearer, token_type: 'Bearer', expires_in: Math.max(0, Math.floor((exp - now) / 1000)), person: r.person };
  }

  /** A grant at the provider's token endpoint (through the back channel): the token the office checks (the access
   * token, or the ID token with auth.token id) and the refresh token, if any. */
  private async call(grant: 'authorization_code' | 'refresh_token', fields: Record<string, string>): Promise<Tokens> {
    const a = this.o.cfg.auth, m = await this.auth.metadata();
    if (!m.token_endpoint) throw new ProviderError(0, 'no_endpoint', 'the provider names no token endpoint');
    const body = new URLSearchParams({ grant_type: grant, ...fields });
    const headers = this.clientAuth(body, { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' });
    const limit = deadline(15_000);
    let res: Response, j: Record<string, unknown>;
    try {
      res = await this.o.runtime.fetchHub(m.token_endpoint, { method: 'POST', headers, body, signal: limit.signal });
      j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    } finally { limit.done(); }
    if (!res.ok) throw new ProviderError(res.status, typeof j.error === 'string' ? j.error : '', `the token endpoint answered ${res.status}`);
    const bearer = a.token === 'id' ? j.id_token : j.access_token;
    if (typeof bearer !== 'string' || !bearer) throw new ProviderError(502, 'no_token', 'the provider sent no token');
    return { bearer, refresh: typeof j.refresh_token === 'string' && j.refresh_token ? j.refresh_token : null };
  }

  /** The pages' client says who it is, at the token endpoint and at revocation alike: a confidential one with HTTP
   * Basic (RFC 6749 2.3.1, RFC 7009 2.1), a public one by naming itself. The headers, with its credentials. */
  private clientAuth(body: URLSearchParams, headers: Record<string, string>): Record<string, string> {
    const a = this.o.cfg.auth;
    const secret = a.web_client_secret_env ? process.env[a.web_client_secret_env] : undefined;
    if (secret) headers.authorization = 'Basic ' + Buffer.from(`${encodeURIComponent(a.web_client_id!)}:${encodeURIComponent(secret)}`).toString('base64');
    else body.set('client_id', a.web_client_id!);
    return headers;
  }

  private async revoke(refresh: string): Promise<void> {
    try {
      const m = await this.auth.metadata();
      if (!m.revocation_endpoint) return;
      const body = new URLSearchParams({ token: refresh, token_type_hint: 'refresh_token' });
      const headers = this.clientAuth(body, { 'content-type': 'application/x-www-form-urlencoded' });
      const limit = deadline(5_000);
      try {
        const res = await this.o.runtime.fetchHub(m.revocation_endpoint, { method: 'POST', headers, body, signal: limit.signal });
        // refused: the refresh token stays good at the provider until it runs out (the page session here ends all the same)
        if (!res.ok) {
          const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          log.warn('sign-in: the provider refused a sign-out', { status: res.status, error: typeof j.error === 'string' ? j.error.slice(0, 60) : '' });
        }
      } finally { limit.done(); }
    } catch (e) { log.info('sign-in: the provider did not take a sign-out', { error: errMsg(e) }); }
  }

  // ---- the sessions ----

  private row(page: Page, cookie: string): Row | null {
    if (!cookie || cookie.length > 200) return null;
    const r = this.o.store.get('SELECT * FROM page_sessions WHERE id = ?', sha256(cookie)) as unknown as Row | undefined;
    return r && r.page === page && r.ended == null && Date.now() - Number(r.created) < PAGE_SESSION_S * 1000 ? r : null;
  }
  private session(r: Row): PageSession {
    return { person: r.person, admin: !!r.admin || this.o.cfg.admins.includes(r.person), family: r.sid || '', until: Number(r.access_exp) };
  }
  private endRow(r: Row, why: string): void {
    this.o.store.run('UPDATE page_sessions SET ended = ?, sealed = ? WHERE id = ? AND ended IS NULL', Date.now(), '', r.id);
    log.info('sign-in: a page sign-in ended', { person: r.person, why });
  }
  private prune(now: number): void {
    this.o.store.run('DELETE FROM page_sessions WHERE created < ? OR (ended IS NOT NULL AND ended < ?)', now - PAGE_SESSION_S * 1000, now - DAY);
  }

  // ---- the tokens at rest: AES-256-GCM with a key of this office's own ----

  private key(): Buffer {
    if (this.aead) return this.aead;
    let k = this.o.secrets.read('page-tokens.key');
    if (!k) { k = randomBytes(32).toString('base64'); this.o.secrets.write('page-tokens.key', k); }
    const key = Buffer.from(k.trim(), 'base64');
    if (key.length !== 32) throw new Error('secrets/page-tokens.key is not a 32-byte key');
    return (this.aead = key);
  }
  private seal(t: Tokens): string {
    const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', this.key(), iv);
    const body = Buffer.concat([c.update(JSON.stringify(t), 'utf8'), c.final()]);
    return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
  }
  private open(sealed: string): Tokens | null {
    const [v, iv, tag, body] = String(sealed || '').split('.');
    if (v !== 'v1' || !iv || !tag || body === undefined) return null;
    try {
      const d = createDecipheriv('aes-256-gcm', this.key(), Buffer.from(iv, 'base64url'));
      d.setAuthTag(Buffer.from(tag, 'base64url'));
      return JSON.parse(Buffer.concat([d.update(Buffer.from(body, 'base64url')), d.final()]).toString('utf8')) as Tokens;
    } catch { return null; }
  }
}

/** When a token stops being good (ms): its exp, else the session's, else in five minutes. */
function expOf(token: string, sessionEnds: number | null): number {
  try { const exp = Number(decodeJwt(token).exp); if (exp > 0) return exp * 1000; } catch { /* not a JWT */ }
  return sessionEnds ?? Date.now() + 5 * MIN;
}
