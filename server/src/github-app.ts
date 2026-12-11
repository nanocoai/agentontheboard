// The office's GitHub App. The setup page makes it from a manifest (GitHub's app manifest flow) and installs it on
// the organization or a personal account. The server then uses it three ways:
//   - as the app: a JWT signed with the app's private key buys installation tokens (an hour; renewed 5 minutes before
//     they end), which read the organization's members and the repositories the GitHub source reads;
//   - to sign people in: GitHub's user authorization of the same app proves who someone is (the user token is used
//     once, for GET /user, and never kept);
//   - for live events: the app's webhook posts to /hooks/github, signed with its webhook secret.
// The app's keys live in <data>/secrets/github-app.json (secrets.ts). None of them is ever logged or served.
import { createHmac, createPrivateKey, timingSafeEqual, type KeyObject } from 'node:crypto';
import { SignJWT } from 'jose';

export const GITHUB_WEB = 'https://github.com';
export const GITHUB_API = 'https://api.github.com';
const UA = 'agent-office-server';
const TIMEOUT_MS = 15_000;
/** A GitHub login (a bot's ends in [bot]). */
export const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})(?:\[bot\])?$/;
/** Events the app's webhook asks for: the ones the GitHub source turns into office events. */
export const APP_EVENTS = ['pull_request', 'pull_request_review', 'pull_request_review_comment', 'issue_comment'];

export class GithubError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }

export interface AppRecord {
  id: number; slug: string; name: string; client_id: string; client_secret: string; webhook_secret: string | null; pem: string;
  owner: { login: string; id: number; type: string } | null; html_url: string;
  /** GitHub's web and API addresses (GitHub Enterprise Server, or a stand-in in tests). */
  web_url: string; api_url: string;
  account?: string; account_type?: 'org' | 'user'; installation_id?: number;
  /** The account's numeric id (fixed for its life; its login can change). */
  account_id?: number;
  /** The office address the app's callbacks point to (where it was made). */
  base?: string;
}
export interface GhUser { login: string; id: number; name: string | null; avatar_url: string | null; type?: string }

const trim = (u: string): string => u.replace(/\/+$/, '');

/** The manifest the setup page posts to GitHub: read-only permissions, and a webhook only when GitHub can reach us. */
export function appManifest(o: { account: string; accountType: 'org' | 'user'; base: string; officeName: string; hooks: boolean; try?: number }): Record<string, unknown> {
  const base = trim(o.base);
  // a GitHub App's name is unique on all of GitHub, at most 34 characters: a second app made by one setup (after
  // "start over", or when GitHub made one whose keys never arrived) gets a number, so it does not clash with the first
  const n = o.try && o.try > 1 ? ` ${o.try}` : '';
  const m: Record<string, unknown> = {
    name: `${o.account} Agent Office`.slice(0, 34 - n.length) + n,
    url: base,
    description: `Agent Office for ${o.officeName}: reads pull requests, reviews and comments, and signs the team in. Read-only.`,
    public: false,
    redirect_url: `${base}/setup/github/created`,
    callback_urls: [`${base}/oauth/github/callback`, `${base}/setup/github/signed-in`],
    setup_url: `${base}/setup/github/installed`,
    setup_on_update: false,
    request_oauth_on_install: false,
    default_permissions: { metadata: 'read', pull_requests: 'read', issues: 'read', ...(o.accountType === 'org' ? { members: 'read' } : {}) },
  };
  if (o.hooks) {
    m.hook_attributes = { url: `${base}/hooks/github`, active: true };
    m.default_events = APP_EVENTS;
  }
  return m;
}

/** Where the manifest form posts: the organization's new-app page, or the personal account's. */
export function manifestPostUrl(web: string, account: string, accountType: 'org' | 'user', state: string): string {
  const path = accountType === 'org' ? `/organizations/${encodeURIComponent(account)}/settings/apps/new` : '/settings/apps/new';
  return `${trim(web)}${path}?state=${encodeURIComponent(state)}`;
}

function call(url: string, o: { method?: string; token?: string; body?: string; form?: boolean; accept?: string; timeout?: number } = {}): Promise<Response> {
  const headers: Record<string, string> = { accept: o.accept || 'application/vnd.github+json', 'user-agent': UA, 'x-github-api-version': '2022-11-28' };
  if (o.token) headers.authorization = 'Bearer ' + o.token;
  if (o.body) headers['content-type'] = o.form ? 'application/x-www-form-urlencoded' : 'application/json';
  return fetch(url, { method: o.method || 'GET', headers, body: o.body, redirect: 'manual', signal: AbortSignal.timeout(o.timeout || TIMEOUT_MS) });
}

/** What a GitHub name is, from GitHub's public API (no sign-in needed): an organization, a personal account, no
 *  account at all, or null when GitHub gives no clear answer (its limit for calls without a token is reached, or it
 *  cannot be reached): the setup then goes on without this check. `login`: the name as GitHub writes it. */
export async function accountKind(api: string, account: string): Promise<{ kind: 'org' | 'user'; login: string } | { kind: 'none' } | null> {
  if (!LOGIN.test(account) || account.endsWith('[bot]')) return null;
  try {
    const res = await call(`${trim(api)}/users/${encodeURIComponent(account)}`, { timeout: 5000 });
    if (res.status === 404) return { kind: 'none' };
    if (!res.ok) return null;
    const j = (await res.json()) as { login?: unknown; type?: unknown };
    if (typeof j.login !== 'string' || j.login.toLowerCase() !== account.toLowerCase() || !LOGIN.test(j.login)) return null;
    return j.type === 'Organization' ? { kind: 'org', login: j.login } : j.type === 'User' ? { kind: 'user', login: j.login } : null;
  } catch { return null; }
}

/** GitHub's page with the account's GitHub Apps (where one is deleted): the organization's, or the personal account's. */
export function appsSettingsUrl(web: string, account: string, accountType: 'org' | 'user'): string {
  return accountType === 'org' ? `${trim(web)}/organizations/${encodeURIComponent(account)}/settings/apps` : `${trim(web)}/settings/apps`;
}

/** The next page from a Link header, only when it stays on the same API. */
function nextLink(link: string | null, api: string): string | null {
  const m = /<([^>]+)>;\s*rel="next"/.exec(link || '');
  return m && m[1].startsWith(api + '/') ? m[1] : null;
}

const CODE = /^[A-Za-z0-9_-]{1,200}$/;

/** Turns the code GitHub sends back after the app was made into the app's id, keys and secrets. */
export async function convertManifest(web: string, api: string, code: string): Promise<AppRecord> {
  if (!CODE.test(code)) throw new GithubError(400, 'GitHub sent back a code this server cannot use.');
  const res = await call(`${trim(api)}/app-manifests/${code}/conversions`, { method: 'POST' });
  if (res.status !== 201 && res.status !== 200) throw new GithubError(res.status, `GitHub answered HTTP ${res.status} (its code for the new app works once, for an hour).`);
  const j = (await res.json()) as Record<string, any>;
  if (typeof j.id !== 'number' || typeof j.slug !== 'string' || typeof j.client_id !== 'string' || typeof j.client_secret !== 'string' || typeof j.pem !== 'string') {
    throw new GithubError(502, 'GitHub\'s answer about the new app is missing parts.');
  }
  return {
    id: j.id, slug: j.slug, name: String(j.name || j.slug), client_id: j.client_id, client_secret: j.client_secret,
    webhook_secret: typeof j.webhook_secret === 'string' && j.webhook_secret ? j.webhook_secret : null, pem: j.pem,
    owner: j.owner && typeof j.owner.login === 'string' ? { login: j.owner.login, id: Number(j.owner.id), type: String(j.owner.type || '') } : null,
    html_url: String(j.html_url || ''), web_url: trim(web), api_url: trim(api),
  };
}

/** A webhook delivery's X-Hub-Signature-256 against the app's webhook secret, in constant time. */
export function verifySignature(secret: string, raw: Buffer, header: string | undefined): boolean {
  if (!secret || !header || !header.startsWith('sha256=')) return false;
  const want = Buffer.from('sha256=' + createHmac('sha256', secret).update(raw).digest('hex'));
  const got = Buffer.from(header);
  return want.length === got.length && timingSafeEqual(want, got);
}

export class GithubApp {
  readonly rec: AppRecord;
  private key: KeyObject;
  private tok: { value: string; until: number } | null = null;
  private pending: Promise<string> | null = null;
  /** Keeps the record when it changes (a new installation id after the app was installed again). */
  private save: ((rec: AppRecord) => void) | null;

  constructor(rec: AppRecord, save?: (rec: AppRecord) => void) {
    this.rec = rec;
    this.key = createPrivateKey(rec.pem);
    this.save = save || null;
  }
  get web(): string { return trim(this.rec.web_url || GITHUB_WEB); }
  get api(): string { return trim(this.rec.api_url || GITHUB_API); }

  /** The app's own JWT (RS256, 9 minutes, issued a minute back for clock differences). */
  jwt(now = Date.now()): Promise<string> {
    const s = Math.floor(now / 1000);
    return new SignJWT({}).setProtectedHeader({ alg: 'RS256' }).setIssuedAt(s - 60).setExpirationTime(s + 540).setIssuer(String(this.rec.id)).sign(this.key);
  }

  private async json<T>(path: string, token: string): Promise<T> {
    const res = await call(this.api + path, { token });
    if (!res.ok) throw new GithubError(res.status, `GitHub refused ${path.split('?')[0]} (HTTP ${res.status}).`);
    return (await res.json()) as T;
  }
  /** A GET with the installation token, as JSON. */
  private async installed<T>(path: string): Promise<T> {
    const res = await this.withToken(this.api + path);
    if (!res.ok) throw new GithubError(res.status, `GitHub refused ${path.split('?')[0]} (HTTP ${res.status}).`);
    return (await res.json()) as T;
  }
  /** A GET with the installation token. When GitHub refuses the token (401: the app was installed again, and GitHub
   * ended the old installation's tokens), the kept token is dropped and the call is made once more with a new one. */
  private async withToken(url: string): Promise<Response> {
    const t = await this.token();
    const res = await call(url, { token: t });
    if (res.status !== 401) return res;
    this.refused(t);
    const again = await this.token();
    if (again === t) return res;
    await res.body?.cancel().catch(() => {});
    return call(url, { token: again });
  }
  /** GitHub refused this installation token: if it is the kept one, it is dropped, so the next call gets a new one. */
  refused(token: string): void { if (this.tok?.value === token) this.tok = null; }

  /** An installation: whose account it is on. Read with the app's JWT, so it must be this app's. */
  async installation(id: number): Promise<{ id: number; account: { login: string; id: number; type: string } }> {
    if (!Number.isSafeInteger(id) || id <= 0) throw new GithubError(400, 'That is not an installation id.');
    const j = await this.json<{ id: number; account?: { login: string; id: number; type: string } }>(`/app/installations/${id}`, await this.jwt());
    if (!j.account || typeof j.account.login !== 'string') throw new GithubError(502, 'GitHub did not say where the app is installed.');
    return { id: j.id, account: j.account };
  }

  /** An installation token, kept until 5 minutes before it ends; one request at a time. */
  token(): Promise<string> {
    if (this.tok && this.tok.until - Date.now() > 5 * 60_000) return Promise.resolve(this.tok.value);
    if (!this.pending) this.pending = this.newToken().finally(() => { this.pending = null; });
    return this.pending;
  }
  private async newToken(): Promise<string> {
    const id = this.rec.installation_id;
    if (!id) throw new GithubError(409, 'The GitHub App is not installed yet.');
    let res = await call(`${this.api}/app/installations/${id}/access_tokens`, { method: 'POST', token: await this.jwt() });
    if (res.status === 404) {
      // uninstalled, and maybe installed again (a new id): look for the app's installation on the account
      const found = await this.findInstallation();
      if (!found) throw new GithubError(404, `The GitHub App is not installed on ${this.rec.account || 'its account'} any more. Install it again: ${this.web}/apps/${encodeURIComponent(this.rec.slug)}/installations/new`);
      this.rec.installation_id = found;
      this.save?.(this.rec);
      res = await call(`${this.api}/app/installations/${found}/access_tokens`, { method: 'POST', token: await this.jwt() });
    }
    if (res.status !== 201 && res.status !== 200) throw new GithubError(res.status, `GitHub gave no installation token (HTTP ${res.status}).`);
    const j = (await res.json()) as { token?: string; expires_at?: string };
    if (typeof j.token !== 'string' || !j.token) throw new GithubError(502, 'GitHub gave no installation token.');
    const until = Date.parse(String(j.expires_at));
    this.tok = { value: j.token, until: Number.isFinite(until) ? until : Date.now() + 50 * 60_000 };
    return j.token;
  }

  /** The app's installation on its account (by the account's id when known, else its login), or null. */
  async findInstallation(): Promise<number | null> {
    const acct = (this.rec.account || '').toLowerCase(), acctId = this.rec.account_id;
    let url: string | null = `${this.api}/app/installations?per_page=100`;
    for (let page = 0; url && page < 10; page++) {
      const res = await call(url, { token: await this.jwt() });
      if (!res.ok) throw new GithubError(res.status, `GitHub did not list the app's installations (HTTP ${res.status}).`);
      const list = (await res.json()) as Array<{ id?: number; account?: { login?: string; id?: number } }>;
      const hit = (Array.isArray(list) ? list : []).find((i) => i && Number.isSafeInteger(i.id) && i.account
        && (acctId ? i.account.id === acctId : String(i.account.login || '').toLowerCase() === acct));
      if (hit) return hit.id!;
      url = nextLink(res.headers.get('link'), this.api);
    }
    return null;
  }

  /** The account's people: the organization's members (or the personal account itself), with names where GitHub has them. */
  async members(max = 500): Promise<GhUser[]> {
    const acct = this.rec.account || '';
    let list: Array<{ login: string; id: number; avatar_url?: string; type?: string }> = [];
    if (this.rec.account_type === 'user') list = [await this.installed(`/users/${encodeURIComponent(acct)}`)];
    else {
      let url: string | null = `${this.api}/orgs/${encodeURIComponent(acct)}/members?per_page=100`;
      for (let page = 0; url && page < Math.ceil(max / 100); page++) {
        const res = await this.withToken(url);
        if (!res.ok) throw new GithubError(res.status, `GitHub did not list the members of ${acct} (HTTP ${res.status}).`);
        list.push(...((await res.json()) as typeof list));
        url = nextLink(res.headers.get('link'), this.api);
      }
    }
    const out = list.filter((u) => u && typeof u.login === 'string' && LOGIN.test(u.login)).slice(0, max)
      .map((u) => ({ login: u.login, id: Number(u.id), name: null as string | null, avatar_url: typeof u.avatar_url === 'string' ? u.avatar_url : null, type: u.type }));
    // names from the public profiles, a few at a time; a login stands in where there is none
    let i = 0;
    const worker = async (): Promise<void> => {
      while (i < out.length) {
        const u = out[i++];
        try { const p = await this.installed<{ name?: string | null }>(`/users/${encodeURIComponent(u.login)}`); u.name = typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 80) : null; }
        catch { u.name = null; }
      }
    };
    await Promise.all(Array.from({ length: Math.min(8, out.length) }, worker));
    return out;
  }

  /** Whether a GitHub account may come in: a member of the organization (asked by its current login), or the personal
   * account itself (by its id, which a rename does not change). */
  async isMember(u: { login: string; id: number }): Promise<boolean> {
    const acct = this.rec.account || '', login = u.login;
    if (!LOGIN.test(login) || !acct) return false;
    if (this.rec.account_type === 'user') return this.rec.account_id ? u.id === this.rec.account_id : login.toLowerCase() === acct.toLowerCase();
    const res = await this.withToken(`${this.api}/orgs/${encodeURIComponent(acct)}/members/${encodeURIComponent(login)}`);
    if (res.status === 204) return true;
    if (res.status === 404 || res.status === 302) return false;
    throw new GithubError(res.status, `GitHub did not say whether ${login} is a member of ${acct} (HTTP ${res.status}).`);
  }

  /** A GitHub account by its numeric id (its login may have changed since), or null when there is none. */
  async userById(id: number): Promise<GhUser | null> {
    if (!Number.isSafeInteger(id) || id <= 0) return null;
    const res = await this.withToken(`${this.api}/user/${id}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new GithubError(res.status, `GitHub did not say who account ${id} is (HTTP ${res.status}).`);
    const u = (await res.json()) as { login?: string; id?: number; name?: string | null; avatar_url?: string; type?: string };
    if (typeof u.login !== 'string' || !LOGIN.test(u.login) || Number(u.id) !== id) throw new GithubError(502, `GitHub's answer about account ${id} does not fit.`);
    return { login: u.login, id, name: typeof u.name === 'string' && u.name.trim() ? u.name.trim().slice(0, 80) : null, avatar_url: typeof u.avatar_url === 'string' ? u.avatar_url : null, type: u.type };
  }

  /** The account with this login, or null when GitHub has none (the admin page adds a person by their login). */
  async userByLogin(login: string): Promise<GhUser | null> {
    if (!LOGIN.test(login) || login.endsWith('[bot]')) return null;
    const res = await this.withToken(`${this.api}/users/${encodeURIComponent(login)}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new GithubError(res.status, `GitHub did not say who ${login} is (HTTP ${res.status}).`);
    const u = (await res.json()) as { login?: string; id?: number; name?: string | null; avatar_url?: string; type?: string };
    if (typeof u.login !== 'string' || !LOGIN.test(u.login) || u.login.toLowerCase() !== login.toLowerCase() || !Number.isSafeInteger(u.id) || Number(u.id) <= 0) throw new GithubError(502, `GitHub's answer about ${login} does not fit.`);
    return { login: u.login, id: Number(u.id), name: typeof u.name === 'string' && u.name.trim() ? u.name.trim().slice(0, 80) : null, avatar_url: typeof u.avatar_url === 'string' ? u.avatar_url : null, type: u.type };
  }

  /** Whether the account with this id may still come in, and its login now. */
  async memberById(id: number): Promise<{ member: boolean; login: string | null }> {
    if (this.rec.account_type === 'user' && this.rec.account_id) return { member: id === this.rec.account_id, login: null };
    const u = await this.userById(id);
    return u ? { member: await this.isMember(u), login: u.login } : { member: false, login: null };
  }

  /** GitHub's page where a person signs in and lets the app know who they are. */
  authorizeUrl(redirect: string, state: string): string {
    const q = new URLSearchParams({ client_id: this.rec.client_id, redirect_uri: redirect, state, allow_signup: 'false' });
    return `${this.web}/login/oauth/authorize?${q}`;
  }

  /** Who signed in at GitHub: trades the code for a user token, reads GET /user with it, and drops it. */
  async signedIn(code: string, redirect: string): Promise<GhUser> {
    if (!CODE.test(code)) throw new GithubError(400, 'GitHub sent back a code this server cannot use.');
    const body = new URLSearchParams({ client_id: this.rec.client_id, client_secret: this.rec.client_secret, code, redirect_uri: redirect }).toString();
    const res = await call(`${this.web}/login/oauth/access_token`, { method: 'POST', body, form: true, accept: 'application/json' });
    const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || typeof j.access_token !== 'string' || !j.access_token) {
      throw new GithubError(401, `GitHub did not confirm the sign-in (${typeof j.error === 'string' ? j.error.slice(0, 60) : 'HTTP ' + res.status}).`);
    }
    const u = await this.json<{ login?: string; id?: number; name?: string | null; avatar_url?: string; type?: string }>('/user', j.access_token);
    if (typeof u.login !== 'string' || !LOGIN.test(u.login)) throw new GithubError(502, 'GitHub did not say who signed in.');
    return { login: u.login, id: Number(u.id), name: typeof u.name === 'string' && u.name.trim() ? u.name.trim().slice(0, 80) : null, avatar_url: typeof u.avatar_url === 'string' ? u.avatar_url : null, type: u.type };
  }

  /** The repositories the installation may read (owner/name). */
  async repos(max = 1000): Promise<Array<{ full_name: string; name: string; owner: string; private: boolean }>> {
    const out: Array<{ full_name: string; name: string; owner: string; private: boolean }> = [];
    let url: string | null = `${this.api}/installation/repositories?per_page=100`;
    for (let page = 0; url && page < Math.ceil(max / 100); page++) {
      const res = await this.withToken(url);
      if (!res.ok) throw new GithubError(res.status, `GitHub did not list the installation's repositories (HTTP ${res.status}).`);
      const j = (await res.json()) as { repositories?: Array<{ full_name: string; name: string; owner?: { login: string }; private?: boolean }> };
      for (const r of j.repositories || []) if (typeof r.full_name === 'string') out.push({ full_name: r.full_name, name: r.name, owner: r.owner?.login || r.full_name.split('/')[0], private: !!r.private });
      url = nextLink(res.headers.get('link'), this.api);
    }
    return out;
  }

  verifyWebhook(raw: Buffer, header: string | undefined): boolean { return verifySignature(this.rec.webhook_secret || '', raw, header); }
}

// ---- people from GitHub ----

/** The default pack's characters, in the order new people get them. */
export const DEFAULT_CASTS = [
  { id: 'default:bot-mint', name: 'Boxley', colour: '#3fcf9f' },
  { id: 'default:bot-coral', name: 'Tempo', colour: '#ff6a5c' },
  { id: 'default:bot-sky', name: 'Nimbus', colour: '#4cc3f7' },
  { id: 'default:bot-gold', name: 'Brewster', colour: '#e7b13d' },
  { id: 'default:bot-violet', name: 'Yolanda', colour: '#8d5cf6' },
  { id: 'default:bot-blue', name: 'Stretch', colour: '#3b7cf5' },
] as const;

/** The ids a new person may not take: a set, or takenIds (board/agent-ids.ts), which asks the office's store too. */
export interface Taken { has(id: string): boolean; add(id: string): unknown }

/** A person id from a GitHub login (lowercase; a bot's [bot] becomes -bot), not one of `taken`. Adds it to `taken`. */
export function personId(login: string, taken: Taken): string {
  const base = login.toLowerCase().replace(/\[bot\]$/, '-bot').replace(/[^a-z0-9_.-]+/g, '-').replace(/^[^a-z0-9]+/, '').slice(0, 40) || 'person';
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  taken.add(id);
  return id;
}

/** A login that looks like a bot account (it then joins as an agent unless the admin says otherwise). */
export const looksLikeBot = (u: { login: string; type?: string }): boolean => u.type === 'Bot' || /\[bot\]$|(^|-)bot$|^bot-/i.test(u.login);
