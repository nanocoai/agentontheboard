// Shared parts of the onboarding tests: a server in setup mode against the fake GitHub, the walk through the setup
// page as an admin's browser does it, an office made straight from an installed app, and the app's sign-in.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import YAML from 'yaml';
import { FakeGithub } from './fake-github.ts';
import { Browser, formOf, type Res } from './browser.ts';
import { createSetup, type Setup, type App } from '../src/setup.ts';
import { serve, officeApp, type Served } from '../src/http.ts';
import type { PlayBuild } from '../src/play.ts';
import type { LiveHub } from '../src/live.ts';
import { Office } from '../src/office.ts';
import { loadConfig } from '../src/config.ts';
import { appManifest } from '../src/github-app.ts';
import { APP_CLIENT_ID } from '../src/oauth.ts';
import { log } from '../src/log.ts';

export const CLIENT = APP_CLIENT_ID;
export const LOOP = 'http://127.0.0.1:5555/callback';
export const DEVICE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';

/** Log lines of the whole test file (checked for secrets at the end). */
export const lines: string[] = [];
log.setLevel('debug');
log.setSink((l) => lines.push(l));

const nothing: App = { handle: async (_q, res) => { res.writeHead(503); res.end(); }, upgrade: (_q, s) => { s.destroy(); }, close: () => {} };

export interface Kit {
  fake: FakeGithub; dataDir: string; srv: Served; base: string; browser: Browser; setup: Setup | null;
  office(): Office; close(): Promise<void>;
  /** the office's live socket hub (appOffice) */
  live?: LiveHub;
}

/** A server in setup mode (no office.yaml), GitHub faked. With publicUrl the browser reaches it at that address. `play`:
 * a web build the office then serves at /play (the office in a browser); `world`: the Tower's, at /world. */
export async function setupKit(o: { publicUrl?: string; downloadUrl?: string; fake?: FakeGithub; trustProxy?: boolean; clientIpHeader?: string; proxyHops?: number; play?: PlayBuild | null; world?: PlayBuild | null } = {}): Promise<Kit> {
  const fake = o.fake || new FakeGithub();
  if (!fake.server) await fake.start();
  const dataDir = mkdtempSync(join(tmpdir(), 'office-onboarding-'));
  let office: Office | null = null;
  let srv: Served | null = null;
  const setup = createSetup({
    dataDir, publicUrl: o.publicUrl, githubWeb: fake.web, githubApi: fake.api, downloadUrl: o.downloadUrl,
    trustProxy: o.trustProxy, clientIpHeader: o.clientIpHeader, proxyHops: o.proxyHops, play: !!o.play, world: !!o.world,
    onDone: (file) => { office = new Office(loadConfig(file), { dataDir }); srv!.use(setup.withDonePage(officeApp(office, { play: o.play, world: o.world }))); },
  });
  srv = await serve(setup.app, { port: 0, host: '127.0.0.1' });
  const browser = new Browser();
  const base = o.publicUrl || srv.url;
  if (o.publicUrl) browser.hosts.set(new URL(o.publicUrl).origin, srv.url);
  return {
    fake, dataDir, srv, base, browser, setup,
    office: () => { assert.ok(office, 'the office has not started'); return office; },
    close: async () => { await srv!.close(); (office as Office | null)?.close(); if (!o.fake) await fake.stop(); },
  };
}

export interface Walked { done: Res; manifest: Record<string, any>; trail: string[] }

/** The admin's way through the setup page, from the printed link to "Your office is ready". */
export async function walkSetup(k: Kit, o: { name?: string; timezone?: string; account?: string; type?: 'org' | 'user'; leaveOut?: string[]; bots?: string; casts?: Record<string, string> } = {}): Promise<Walked> {
  const b = k.browser, base = k.base;
  let r = await b.req(`${base}/setup?code=${k.setup!.code}`);
  assert.equal(r.status, 303);
  assert.equal(r.location, '/setup', 'the code leaves the address bar');
  // 1 office
  r = await b.req(`${base}/setup`);
  assert.equal(r.status, 200);
  let f = formOf(r.body, '/setup/office').fields;
  f.set('name', o.name ?? 'Northwind Studio');
  f.set('timezone', o.timezone ?? 'Europe/Lisbon');
  r = await b.req(`${base}/setup/office`, { form: f });
  assert.equal(r.status, 303, r.body);
  // 2 GitHub: make the app from the manifest, install it, come back
  r = await b.req(`${base}/setup`);
  f = formOf(r.body, '/setup/github').fields;
  f.set('account_type', o.type ?? 'org');
  f.set('account', o.account ?? k.fake.org);
  r = await b.req(`${base}/setup/github`, { form: f });
  assert.equal(r.status, 200, r.body);
  const gh = formOf(r.body, /\/settings\/apps\/new\?state=/);
  const manifest = JSON.parse(gh.fields.get('manifest')!);
  let w = await b.follow(gh.action, { form: gh.fields });
  assert.equal(w.res.status, 200, w.res.body);
  const trail = [...w.trail];
  // 3 people
  assert.match(w.res.body, /Who is in the office\?/);
  f = formOf(w.res.body, '/setup/people').fields;
  for (const login of o.leaveOut || []) f.delete('in', login);
  for (const [login, cast] of Object.entries(o.casts || {})) f.set(`cast:${login}`, cast);
  if (o.bots) f.set('bots', o.bots);
  r = await b.req(`${base}/setup/people`, { form: f });
  assert.equal(r.status, 303, r.body);
  // 4 sign in
  r = await b.req(`${base}/setup`);
  assert.match(r.body, /Sign in to finish/);
  w = await b.follow(`${base}/setup/signin`, { form: formOf(r.body, '/setup/signin').fields });
  trail.push(...w.trail);
  assert.equal(w.res.status, 200, w.res.body);
  assert.match(w.res.body, /Your office is ready/);
  // the done page has a clean address: GitHub's one-time code and state are not in the address bar or the history
  assert.equal(w.trail[w.trail.length - 1], `${base}/setup/done`);
  return { done: w.res, manifest, trail };
}

/** An office made straight from an installed GitHub App (as setup leaves it), on a listening server. publicUrl: false
 * for none, a string for an address other than the server's own (a Browser's hosts maps it to the server). `server`
 * and `office`: more of office.yaml's sections; `play`: a web build the office serves at /play, `world` at /world. */
export async function appOffice(o: { people?: Array<Record<string, unknown>>; auth?: Record<string, unknown>; publicUrl?: boolean | string; fake?: FakeGithub; server?: Record<string, unknown>; office?: Record<string, unknown>; play?: PlayBuild | null; world?: PlayBuild | null } = {}): Promise<Kit> {
  const fake = o.fake || new FakeGithub();
  if (!fake.server) await fake.start();
  const srv = await serve(nothing, { port: 0, host: '127.0.0.1' });
  const stop = async (): Promise<void> => { await srv.close(); if (!o.fake) await fake.stop(); };
  let office: Office;
  let live: LiveHub;
  const dataDir = mkdtempSync(join(tmpdir(), 'office-oauth-'));
  try {
    const base = srv.url;
    // the GitHub App's sign-in returns to the office's public address (as setup makes it)
    const appBase = typeof o.publicUrl === 'string' ? o.publicUrl : base;
    const { record, installation } = fake.makeInstalledApp(appManifest({ account: fake.org, accountType: 'org', base: appBase, officeName: 'Test', hooks: false }));
    mkdirSync(join(dataDir, 'secrets'), { recursive: true, mode: 0o700 });
    const file = join(dataDir, 'secrets', 'github-app.json');
    writeFileSync(file, JSON.stringify({ ...record, web_url: fake.web, api_url: fake.api, account: fake.org, account_type: 'org', installation_id: installation }));
    chmodSync(file, 0o600);
    const cfg = {
      office: { id: 'test', name: 'Test Office', timezone: 'UTC', work_hours: { days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '18:00' }, layout: { ref: 'default:studio' }, ...(o.office || {}) },
      // as the setup page writes them: the login and the account's numeric id
      people: o.people || [
        { id: 'ada-park', kind: 'human', name: 'Ada Park', avatar: { cast: 'default:bot-mint' }, identities: { github: 'ada-park', github_id: '101' } },
        { id: 'ben-ito', kind: 'human', name: 'Ben Ito', avatar: { cast: 'default:bot-coral' }, identities: { github: 'ben-ito', github_id: '102' } },
      ],
      sources: [{ id: 'github', type: 'github', poll_seconds: 120, options: { app: true, org: fake.org, api_url: fake.api } }],
      auth: { type: 'github', github: { account: fake.org, account_type: 'org' }, ...(o.auth || {}) },
      admins: ['ada-park'],
      server: { ...(o.publicUrl === false ? {} : { public_url: typeof o.publicUrl === 'string' ? o.publicUrl : base }), ...(o.server || {}) },
    };
    const path = join(dataDir, 'office.yaml');
    writeFileSync(path, YAML.stringify(cfg));
    office = new Office(loadConfig(path), { dataDir });
    const app = officeApp(office, { play: o.play, world: o.world });
    live = app.live;
    srv.use(app);
  } catch (e) { await stop(); throw e; } // a bad config must not leave servers running
  return {
    fake, dataDir, srv, base: srv.url, browser: new Browser(), setup: null, live,
    office: () => office,
    close: async () => { await stop(); office.close(); },
  };
}

export function pkce(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
}
export const rnd = (): string => randomBytes(9).toString('base64url');

/** The app's browser sign-in up to its loopback address: the address it was sent back to. */
export async function authorize(b: Browser, base: string, o: { challenge: string; state?: string; nonce?: string; redirect?: string; scope?: string; query?: Record<string, string> }): Promise<{ back: URL; trail: string[] }> {
  const redirect = o.redirect ?? LOOP;
  const q = new URLSearchParams({
    response_type: 'code', client_id: CLIENT, redirect_uri: redirect, scope: o.scope ?? 'openid profile offline_access',
    state: o.state ?? rnd(), nonce: o.nonce ?? rnd(), code_challenge: o.challenge, code_challenge_method: 'S256', ...(o.query || {}),
  });
  if (o.nonce === '') q.delete('nonce'); // the admin page sends none
  const origin = new URL(redirect).origin;
  const { res, trail } = await b.follow(`${base}/oauth/authorize?${q}`, {}, (next) => new URL(next).origin === origin && new URL(next).pathname === new URL(redirect).pathname);
  assert.ok(res.location, `no way back to the app: ${res.status} ${res.body.slice(0, 300)}`);
  return { back: new URL(res.location, res.url), trail };
}

/** A POST to the token endpoint as the app sends it. */
export async function token(b: Browser, base: string, form: Record<string, string>): Promise<{ status: number; body: any }> {
  const r = await b.req(`${base}/oauth/token`, { form: { client_id: CLIENT, ...form } });
  return { status: r.status, body: JSON.parse(r.body) };
}

/** Signs in through the browser and trades the code: the token answer. */
export async function signIn(b: Browser, base: string, o: { nonce?: string } = {}): Promise<{ status: number; body: any }> {
  const p = pkce();
  const { back } = await authorize(b, base, { challenge: p.challenge, nonce: o.nonce });
  const code = back.searchParams.get('code');
  assert.ok(code, `no code: ${back}`);
  return token(b, base, { grant_type: 'authorization_code', code, redirect_uri: LOOP, code_verifier: p.verifier });
}

export async function feed(b: Browser, base: string, access: string): Promise<Res> {
  return b.req(`${base}/v0/feed`, { headers: { authorization: 'Bearer ' + access } });
}
