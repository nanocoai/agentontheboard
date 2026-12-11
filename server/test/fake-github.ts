// A stand-in for GitHub, web and API on one local port, for the onboarding tests: the app manifest flow (make an
// app, hand over its keys once), installing it (and listing the app's installations), installation tokens (checked
// against the app's JWT), organization members, user sign-in (OAuth for the app), accounts by their numeric id (a
// test can rename one), and repositories (paged) with a pull request. Everything in it is made up.
import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { generateKeyPairSync, createPublicKey, randomBytes, type KeyObject } from 'node:crypto';
import { jwtVerify } from 'jose';

export interface FakeUser { login: string; id: number; name: string | null; type?: string }
interface FakeApp {
  id: number; slug: string; name: string; manifest: Record<string, any>; pem: string; publicKey: KeyObject;
  client_id: string; client_secret: string; webhook_secret: string | null; owner: { login: string; id: number; type: string };
}

const rnd = (n = 12): string => randomBytes(n).toString('hex');
/** A made-up avatar: a coloured circle with an initial, as a data: URI (no request leaves the computer). */
export function avatarFor(login: string): string {
  const colours = ['#3fcf9f', '#ff6a5c', '#4cc3f7', '#e7b13d', '#8d5cf6', '#3b7cf5'];
  const c = colours[[...login].reduce((a, ch) => a + ch.charCodeAt(0), 0) % colours.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="${c}"/><text x="20" y="26" font-family="sans-serif" font-size="17" fill="#fff" text-anchor="middle">${login[0].toUpperCase()}</text></svg>`;
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}

export class FakeGithub {
  server: Server | null = null;
  web = '';
  api = '';
  org = 'northwind-studio';
  orgId = 4242;
  users: FakeUser[] = [
    { login: 'ada-park', id: 101, name: 'Ada Park' },
    { login: 'ben-ito', id: 102, name: 'Ben Ito' },
    { login: 'cy-moss', id: 103, name: 'Cy Moss' },
    { login: 'dee-rao', id: 104, name: null },
    { login: 'review-bot', id: 105, name: 'Review Bot' },
    { login: 'outsider', id: 199, name: 'Out Sider' },
  ];
  members = new Set(['ada-park', 'ben-ito', 'cy-moss', 'dee-rao', 'review-bot']);
  /** Who is signed in at "GitHub" in the browser; deny: the person presses Cancel. */
  signedIn = 'ada-park';
  deny = false;
  /** How long installation tokens live (ms). */
  tokenLife = 3600_000;
  /** GitHub has a bad moment: the membership check answers 500. */
  failMembers = false;
  /** While set, the membership check answers only once this promise is done (two calls at once, held there). */
  memberGate: Promise<void> | null = null;
  /** The person who installs is not an owner of the organization: GitHub sends an install request to the owners
   * (setup_action=request, no installation) until approve() is called. */
  needsApproval = false;
  /** The manifest conversion fails (GitHub made the app, but its keys do not come). */
  failConversion = false;
  /** GitHub's API answers nothing useful to calls without a token (its limit for them is reached). */
  publicDown = false;
  private requested: FakeApp | null = null;
  /** Where the members list's next-page links point (a test sets another host: the app must not follow it). */
  linkBase = '';
  apps = new Map<number, FakeApp>();
  private conversions = new Map<string, number>();
  installations = new Map<number, { app: number; account: string }>();
  private tokens = new Map<string, { installation: number; until: number }>();
  private userCodes = new Map<string, { login: string; client_id: string; redirect: string }>();
  private userTokens = new Map<string, string>();
  /** Every request: "METHOD path" (no query). */
  calls: string[] = [];
  /** Every token handed out (installation and user tokens): none may ever reach a page, a log or a file. */
  issued: string[] = [];
  repos = [{ name: 'web', private: false }, { name: 'payroll', private: true }];
  /** The repositories that have a pull request (#7, merged an hour ago). */
  pullRepos = new Set(['web']);

  async start(): Promise<void> {
    this.server = createServer((req, res) => { this.handle(req, res).catch((e) => { res.writeHead(500); res.end(String(e)); }); });
    await new Promise<void>((r) => this.server!.listen(0, '127.0.0.1', () => r()));
    const port = (this.server.address() as AddressInfo).port;
    this.web = `http://127.0.0.1:${port}`;
    this.api = `${this.web}/api/v3`;
  }
  stop(): Promise<void> { return new Promise((r) => { this.server?.closeAllConnections(); this.server?.close(() => r()); }); }

  /** Makes an app straight away (as if the manifest flow ran) and installs it on the org: what an office needs. */
  makeInstalledApp(manifest: Record<string, any>): { record: Record<string, any>; installation: number } {
    const app = this.newApp(manifest, this.org);
    const installation = this.install(app);
    return { record: this.conversion(app), installation };
  }

  private newApp(manifest: Record<string, any>, owner: string): FakeApp {
    const id = 9000 + this.apps.size + 1;
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
    const slug = String(manifest.name || 'app').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const app: FakeApp = {
      id, slug, name: String(manifest.name), manifest, pem: privateKey, publicKey: createPublicKey(publicKey),
      // GitHub makes a webhook secret only for an app with a webhook
      client_id: 'Iv1.' + rnd(8), client_secret: 'fake-client-secret-' + rnd(20), webhook_secret: manifest.hook_attributes ? 'fake-webhook-secret-' + rnd(16) : null,
      owner: { login: owner, id: owner === this.org ? this.orgId : this.users.find((u) => u.login === owner)?.id || 1, type: owner === this.org ? 'Organization' : 'User' },
    };
    this.apps.set(id, app);
    return app;
  }
  private install(app: FakeApp): number {
    const id = 7000 + this.installations.size + 1;
    this.installations.set(id, { app: app.id, account: app.owner.login });
    return id;
  }
  private conversion(app: FakeApp): Record<string, any> {
    return { id: app.id, slug: app.slug, node_id: 'X', owner: app.owner, name: app.name, client_id: app.client_id, client_secret: app.client_secret, webhook_secret: app.webhook_secret, pem: app.pem, html_url: `${this.web}/apps/${app.slug}` };
  }
  private user(login: string): FakeUser | undefined { return this.users.find((u) => u.login.toLowerCase() === login.toLowerCase()); }
  private accountOf(login: string): { login: string; id: number; type: string } {
    return login === this.org ? { login: this.org, id: this.orgId, type: 'Organization' } : { login, id: this.user(login)?.id || 1, type: 'User' };
  }
  /** An owner approves the install request: the app is installed (GitHub sends nobody back to the setup). */
  approve(): number {
    if (!this.requested) throw new Error('no install request');
    const id = this.install(this.requested);
    this.requested = null;
    this.needsApproval = false;
    return id;
  }
  /** GitHub renames an account: its id stays, and its old login is free for someone else. */
  rename(from: string, to: string): void {
    const u = this.user(from);
    if (!u) throw new Error(`no account ${from}`);
    u.login = to;
    if (this.members.delete(from)) this.members.add(to);
    for (const i of this.installations.values()) if (i.account === from) i.account = to;
  }
  /** The app is uninstalled and installed again on the same account: a new installation id, and (as on GitHub) the
   * old installation's tokens stop working. */
  reinstall(old: number): number {
    const i = this.installations.get(old);
    if (!i) throw new Error(`no installation ${old}`);
    this.installations.delete(old);
    for (const [t, x] of this.tokens) if (x.installation === old) this.tokens.delete(t);
    const id = old + 500;
    this.installations.set(id, { ...i });
    return id;
  }
  private profile(u: FakeUser): Record<string, unknown> { return { login: u.login, id: u.id, name: u.name, avatar_url: avatarFor(u.login), type: u.type || 'User' }; }

  private async appOf(req: IncomingMessage): Promise<FakeApp | null> {
    const t = /^Bearer (.+)$/.exec(String(req.headers.authorization || ''))?.[1];
    if (!t) return null;
    for (const app of this.apps.values()) {
      try { await jwtVerify(t, app.publicKey, { algorithms: ['RS256'], issuer: String(app.id) }); return app; } catch { /* another app's */ }
    }
    return null;
  }
  private installationOf(req: IncomingMessage): number | null {
    const t = /^Bearer (.+)$/.exec(String(req.headers.authorization || ''))?.[1];
    const x = t ? this.tokens.get(t) : undefined;
    return x && x.until > Date.now() ? x.installation : null;
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url || '/', this.web);
    const p = url.pathname, m = req.method || 'GET';
    this.calls.push(`${m} ${p}`);
    const json = (status: number, body: unknown, headers: Record<string, string> = {}): void => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(body)); };
    const go = (to: string): void => { res.writeHead(302, { location: to }); res.end(); };
    const body = async (): Promise<URLSearchParams> => { let s = ''; for await (const c of req) s += c; return new URLSearchParams(s); };
    let r: RegExpExecArray | null;

    // ---- web: the manifest flow, installing, user sign-in ----
    if (m === 'POST' && ((r = /^\/organizations\/([^/]+)\/settings\/apps\/new$/.exec(p)) || p === '/settings/apps/new')) {
      const manifest = JSON.parse((await body()).get('manifest') || '{}');
      const app = this.newApp(manifest, r ? decodeURIComponent(r[1]) : this.signedIn);
      const code = 'conv' + rnd(10);
      this.conversions.set(code, app.id);
      return go(`${manifest.redirect_url}?code=${code}&state=${encodeURIComponent(url.searchParams.get('state') || '')}`);
    }
    if (m === 'GET' && (r = /^\/apps\/([^/]+)\/installations\/new$/.exec(p))) {
      const app = [...this.apps.values()].find((a) => a.slug === r![1]);
      if (!app) return json(404, { message: 'Not Found' });
      const state = url.searchParams.get('state');
      if (this.needsApproval) {
        // a request to the owners: no installation yet, and GitHub says so with setup_action=request
        this.requested = app;
        return go(`${app.manifest.setup_url}?setup_action=request${state !== null ? `&state=${encodeURIComponent(state)}` : ''}`);
      }
      const id = this.install(app);
      return go(`${app.manifest.setup_url}?installation_id=${id}&setup_action=install${state !== null ? `&state=${encodeURIComponent(state)}` : ''}`);
    }
    if (m === 'GET' && p === '/login/oauth/authorize') {
      const app = [...this.apps.values()].find((a) => a.client_id === url.searchParams.get('client_id'));
      const redirect = url.searchParams.get('redirect_uri') || '';
      if (!app || !(app.manifest.callback_urls || []).includes(redirect)) return json(400, { error: 'redirect_uri_mismatch' });
      const state = encodeURIComponent(url.searchParams.get('state') || '');
      if (this.deny) return go(`${redirect}?error=access_denied&error_description=cancelled&state=${state}`);
      const code = 'u' + rnd(10);
      this.userCodes.set(code, { login: this.signedIn, client_id: app.client_id, redirect });
      return go(`${redirect}?code=${code}&state=${state}`);
    }
    if (m === 'POST' && p === '/login/oauth/access_token') {
      const f = await body();
      const app = [...this.apps.values()].find((a) => a.client_id === f.get('client_id'));
      const c = this.userCodes.get(f.get('code') || '');
      this.userCodes.delete(f.get('code') || '');
      if (!app || app.client_secret !== f.get('client_secret') || !c || c.client_id !== app.client_id || c.redirect !== f.get('redirect_uri')) return json(200, { error: 'bad_verification_code' });
      const token = 'ghu_' + rnd(16);
      this.issued.push(token);
      this.userTokens.set(token, c.login);
      return json(200, { access_token: token, token_type: 'bearer', scope: '' });
    }

    // ---- API ----
    if (!p.startsWith('/api/v3/')) return json(404, { message: 'Not Found' });
    const a = p.slice('/api/v3'.length);
    if (m === 'POST' && (r = /^\/app-manifests\/([^/]+)\/conversions$/.exec(a))) {
      if (this.failConversion) return json(500, { message: 'Server Error' });
      const id = this.conversions.get(r[1]);
      this.conversions.delete(r[1]); // a code works once
      return id ? json(201, this.conversion(this.apps.get(id)!)) : json(404, { message: 'Not Found' });
    }
    if (a === '/app/installations') {
      const app = await this.appOf(req);
      if (!app) return json(401, { message: 'A JSON web token could not be decoded' });
      const all = [...this.installations].filter(([, i]) => i.app === app.id).map(([id, i]) => ({ id, account: this.accountOf(i.account) }));
      const per = Math.min(100, Number(url.searchParams.get('per_page') || 30)), page = Number(url.searchParams.get('page') || 1);
      const headers: Record<string, string> = {};
      if (page * per < all.length) headers.link = `<${this.api}/app/installations?per_page=${per}&page=${page + 1}>; rel="next"`;
      return json(200, all.slice((page - 1) * per, page * per), headers);
    }
    if ((r = /^\/app\/installations\/(\d+)(\/access_tokens)?$/.exec(a))) {
      const app = await this.appOf(req);
      const inst = this.installations.get(Number(r[1]));
      if (!app) return json(401, { message: 'A JSON web token could not be decoded' });
      if (!inst || inst.app !== app.id) return json(404, { message: 'Not Found' });
      if (r[2] && m === 'POST') {
        const token = 'ghs_' + rnd(16);
        this.issued.push(token);
        this.tokens.set(token, { installation: Number(r[1]), until: Date.now() + this.tokenLife });
        return json(201, { token, expires_at: new Date(Date.now() + this.tokenLife).toISOString() });
      }
      return json(200, { id: Number(r[1]), account: this.accountOf(inst.account), repository_selection: 'selected' });
    }
    if (a === '/user') {
      const login = this.userTokens.get(/^Bearer (.+)$/.exec(String(req.headers.authorization || ''))?.[1] || '');
      const u = login ? this.user(login) : undefined;
      return u ? json(200, this.profile(u)) : json(401, { message: 'Bad credentials' });
    }
    if ((r = /^\/users\/([^/]+)$/.exec(a))) {
      // public: no token needed (the setup asks what kind of account a name is)
      if (this.publicDown && !req.headers.authorization) return json(403, { message: 'API rate limit exceeded' });
      const login = decodeURIComponent(r[1]);
      if (login.toLowerCase() === this.org.toLowerCase()) return json(200, { login: this.org, id: this.orgId, name: 'Northwind Studio', avatar_url: avatarFor(this.org), type: 'Organization' });
      const u = this.user(login);
      return u ? json(200, this.profile(u)) : json(404, { message: 'Not Found' });
    }
    const inst = this.installationOf(req);
    if (inst === null) return json(401, { message: 'Bad credentials' });
    if ((r = /^\/orgs\/([^/]+)\/members$/.exec(a))) {
      if (r[1] !== this.org) return json(404, { message: 'Not Found' });
      const per = Math.min(100, Number(url.searchParams.get('per_page') || 30)), page = Number(url.searchParams.get('page') || 1);
      const all = this.users.filter((u) => this.members.has(u.login));
      const slice = all.slice((page - 1) * per, page * per);
      const headers: Record<string, string> = {};
      if (page * per < all.length) headers.link = `<${this.linkBase || this.api}/orgs/${this.org}/members?per_page=${per}&page=${page + 1}>; rel="next"`;
      return json(200, slice.map((u) => ({ login: u.login, id: u.id, avatar_url: avatarFor(u.login), type: u.type || 'User' })), headers);
    }
    if ((r = /^\/orgs\/([^/]+)\/members\/([^/]+)$/.exec(a))) {
      if (this.memberGate) await this.memberGate;
      if (this.failMembers) return json(500, { message: 'Server Error' });
      res.writeHead(r[1] === this.org && this.members.has(decodeURIComponent(r[2])) ? 204 : 404);
      res.end();
      return;
    }
    if ((r = /^\/user\/(\d+)$/.exec(a))) { const u = this.users.find((x) => x.id === Number(r![1])); return u ? json(200, this.profile(u)) : json(404, { message: 'Not Found' }); }
    if (a === '/installation/repositories') {
      const per = Math.min(100, Number(url.searchParams.get('per_page') || 30)), page = Number(url.searchParams.get('page') || 1);
      const slice = this.repos.slice((page - 1) * per, page * per);
      return json(200, { total_count: this.repos.length, repositories: slice.map((x) => ({ name: x.name, full_name: `${this.org}/${x.name}`, private: x.private, owner: { login: this.org } })) });
    }
    if ((r = /^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/.exec(a))) {
      const repo = this.repos.find((x) => x.name === r![2]);
      if (!repo) return json(404, { message: 'Not Found' });
      const rest = r[3] || '';
      if (!rest) return json(200, { private: repo.private });
      if (rest === '/pulls' && this.pullRepos.has(repo.name)) {
        const at = new Date(Date.now() - 3600_000).toISOString();
        return json(200, [{ number: 7, title: 'Add the lobby plants', html_url: `${this.web}/${this.org}/${repo.name}/pull/7`, state: 'closed', merged_at: at, closed_at: at, created_at: at, updated_at: at, user: { login: 'ben-ito' }, requested_reviewers: [] }]);
      }
      if (rest === '/pulls') return json(200, []);
      if (/^\/pulls\/\d+\/reviews$/.test(rest)) return json(200, this.pullRepos.has(repo.name) ? [{ id: 55, user: { login: 'ada-park' }, state: 'APPROVED', submitted_at: new Date(Date.now() - 3700_000).toISOString() }] : []);
      if (/^\/issues\/(\d+\/events|comments)$/.test(rest)) return json(200, []);
    }
    return json(404, { message: 'Not Found' });
  }
}
