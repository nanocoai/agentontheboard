// End to end against a fake GitHub: a server with no office.yaml, the first admin's clicks through the setup page
// (GitHub App from a manifest, installed, members, sign-in), then the apps' sign-in with GitHub (browser with PKCE,
// and the code flow for phones with its approve step), reading the feed, refresh token rotation, live events
// (signed, taken once), __Host- cookies on https, and no secret anywhere.
import { describe, test, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHmac } from 'node:crypto';
import YAML from 'yaml';
import { createLocalJWKSet, jwtVerify, decodeJwt } from 'jose';
import { setupKit, walkSetup, authorize, token, signIn, feed, pkce, rnd, lines, CLIENT, LOOP, DEVICE_GRANT, type Kit, type Walked } from './onboarding-kit.ts';
import { Browser, formOf } from './browser.ts';
import { loadConfig } from '../src/config.ts';
import { specErrors } from './helpers.ts';

const DOWNLOAD = 'https://downloads.example.com/agent-office';
/** Secrets that must never reach an answer, a log line or an office file: the GitHub App's keys, the token signing
 * key, the setup code, GitHub's tokens. */
const never = new Set<string>();
/** The office's own tokens and codes: in answers on purpose (the token endpoint, redirects), never in a log or file. */
const quiet = new Set<string>();
const keep = (set: Set<string>, ...xs: Array<string | undefined | null>): void => { for (const x of xs) if (x && x.length >= 8) set.add(x); };
/** The secret parts of <data>/secrets: the values, and slices of the keys' PEM bodies. */
function secretFiles(dataDir: string): void {
  const app = JSON.parse(readFileSync(join(dataDir, 'secrets', 'github-app.json'), 'utf8'));
  keep(never, app.client_secret, app.webhook_secret);
  const signing = join(dataDir, 'secrets', 'signing-key.pem');
  for (const pem of [app.pem, existsSync(signing) ? readFileSync(signing, 'utf8') : '']) {
    const body = pem.replace(/-----[^-]+-----|\s/g, '');
    for (let i = 0; i + 40 <= body.length; i += 120) keep(never, body.slice(i, i + 40));
  }
}
function noneIn(where: string, sets: Array<Set<string>>, texts: string[]): void {
  for (const set of sets) for (const s of set) for (const t of texts) assert.ok(!t.includes(s), `${where} holds a secret (${s.slice(0, 6)}…)`);
}
/** Answers, log and files of an office: checked at the end of each part. */
function noSecrets(k: Kit): void {
  secretFiles(k.dataDir);
  keep(never, ...k.fake.issued);
  noneIn('an answer', [never], Browser.answers);
  noneIn('the log', [never, quiet], lines);
  const files = readdirSync(k.dataDir).filter((f) => /\.(ya?ml|json)$/.test(f)).map((f) => readFileSync(join(k.dataDir, f), 'utf8'));
  assert.ok(files.length >= 1);
  noneIn('the office files', [never, quiet], files);
}

describe('the first admin sets the office up in a few clicks', () => {
  let k: Kit, walked: Walked, code: string;
  before(async () => { k = await setupKit({ downloadUrl: DOWNLOAD }); code = k.setup!.code; keep(never, code); });
  after(async () => { await k.close(); });

  test('before setup, only the setup page answers', async () => {
    const b = k.browser;
    let r = await b.req(`${k.base}/healthz`);
    assert.deepEqual({ status: r.status, setup: JSON.parse(r.body).setup }, { status: 200, setup: true });
    for (const p of ['/v0/feed', '/.well-known/agent-office', '/join', '/admin', '/oauth/authorize']) {
      r = await b.req(k.base + p);
      assert.equal(r.status, 503, p);
    }
    r = await b.req(`${k.base}/`);
    assert.match(r.body, /being set up/);
    r = await b.req(`${k.base}/setup`);
    assert.equal(r.status, 200);
    assert.match(r.body, /Setup code/);
    assert.ok(!r.body.includes(code), 'the page never shows the code');
    // the code is in a 0600 file in a 0700 folder
    assert.equal(statSync(join(k.dataDir, 'secrets')).mode & 0o777, 0o700);
    assert.equal(statSync(join(k.dataDir, 'secrets', 'setup.json')).mode & 0o777, 0o600);
  });

  test('the walk: office, GitHub App, people, sign-in, done', async () => {
    walked = await walkSetup(k, { leaveOut: ['cy-moss'], bots: 'ci-helper[bot]', casts: { 'ben-ito': 'default:bot-gold' } });
    const paths = walked.trail.map((u) => `${new URL(u).origin === k.base ? 'office' : 'github'} ${new URL(u).pathname}`);
    assert.deepEqual(paths, [
      'github /organizations/northwind-studio/settings/apps/new', 'office /setup/github/created',
      `github /apps/${encodeURIComponent('northwind-studio-agent-office')}/installations/new`, 'office /setup/github/installed', 'office /setup',
      'office /setup/signin', 'github /login/oauth/authorize', 'office /setup/github/signed-in', 'office /setup/done',
    ]);
    // the manifest: read-only, and no webhook for an office GitHub cannot reach
    const m = walked.manifest;
    assert.deepEqual(m.default_permissions, { metadata: 'read', pull_requests: 'read', issues: 'read', members: 'read' });
    assert.equal(m.hook_attributes, undefined);
    assert.equal(m.default_events, undefined);
    assert.equal(m.public, false);
    assert.equal(m.redirect_url, `${k.base}/setup/github/created`);
    assert.deepEqual(m.callback_urls, [`${k.base}/oauth/github/callback`, `${k.base}/setup/github/signed-in`]);
    assert.equal(m.setup_url, `${k.base}/setup/github/installed`);
    // the done page: the invite link, the app's link, the download
    const done = walked.done.body;
    assert.match(done, new RegExp(`value="${k.base}/join"`));
    assert.ok(done.includes(`href="agentoffice://connect?office=${encodeURIComponent(k.base)}"`));
    assert.ok(done.includes(`href="${DOWNLOAD}"`));
    assert.match(done, /every 2 minutes/, 'says GitHub cannot send live events to this address');
    secretFiles(k.dataDir);
    keep(never, ...k.fake.issued);
  });

  test('office.yaml: schema-valid, the answers, no secrets', async () => {
    const path = join(k.dataDir, 'office.yaml');
    const text = readFileSync(path, 'utf8');
    const cfg = loadConfig(path);
    assert.equal(cfg.office.name, 'Northwind Studio');
    assert.equal(cfg.office.id, 'northwind-studio');
    assert.equal(cfg.office.timezone, 'Europe/Lisbon');
    assert.deepEqual(cfg.office.work_hours, { days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '18:00' });
    // each person with their GitHub account's numeric id (a login can be renamed); a bot added by its login has none yet
    assert.deepEqual(cfg.people.map((p) => [p.id, p.kind, p.name, p.avatar?.cast, p.identities?.github, p.identities?.github_id]), [
      ['ada-park', 'human', 'Ada Park', 'default:bot-mint', 'ada-park', '101'],
      ['ben-ito', 'human', 'Ben Ito', 'default:bot-gold', 'ben-ito', '102'],
      ['dee-rao', 'human', 'dee-rao', 'default:bot-gold', 'dee-rao', '104'],
      ['review-bot', 'agent', 'Review Bot', 'default:bot-violet', 'review-bot', '105'],
      ['ci-helper-bot', 'agent', 'ci-helper', 'default:bot-violet', 'ci-helper[bot]', undefined],
    ]);
    assert.deepEqual(cfg.admins, ['ada-park']);
    assert.equal(cfg.auth.type, 'github');
    // cy-moss was unchecked: members who are not in people do not come in by signing in
    assert.deepEqual(cfg.auth.github, { account: 'northwind-studio', account_type: 'org', account_id: 4242, add_members: false });
    // the GitHub source setup wrote, and the office's own board (built in, not written)
    assert.deepEqual(cfg.sources.map((s) => [s.id, s.type, s.poll_seconds, s.options]), [['github', 'github', 120, { app: true, org: 'northwind-studio', api_url: k.fake.api }], ['board', 'board', undefined, undefined]]);
    assert.doesNotMatch(text, /type: board/);
    assert.equal(cfg.server.public_url, k.base);
    assert.equal(cfg.server.download_url, DOWNLOAD);
    noneIn('office.yaml', [never], [text]);
    // (the comment at the top says where the secrets are; the settings themselves name none)
    assert.doesNotMatch(YAML.stringify(YAML.parse(text)), /secret|pem|private|token/i);
    // the code ends with setup; the app's keys stay in 0600 files
    assert.equal(existsSync(join(k.dataDir, 'secrets', 'setup.json')), false);
    for (const f of readdirSync(join(k.dataDir, 'secrets'))) assert.equal(statSync(join(k.dataDir, 'secrets', f)).mode & 0o777, 0o600, f);
    assert.equal(YAML.parse(text).auth.type, 'github');
  });

  test('after setup: the office answers, /setup is locked, the code is dead', async () => {
    const b = k.browser;
    assert.equal(k.setup!.done, true);
    let r = await b.req(`${k.base}/healthz`);
    assert.equal(JSON.parse(r.body).office, 'northwind-studio');
    assert.equal(JSON.parse(r.body).setup, undefined);
    for (const [p, form] of [[`/setup?code=${code}`], ['/setup'], ['/setup/code', { code }], ['/setup/office', { name: 'x' }]] as Array<[string, Record<string, string>?]>) {
      r = await b.req(k.base + p, form ? { form } : {});
      assert.equal(r.status, 410, p);
    }
    // a fresh browser with the old code gets nothing either
    r = await new Browser().req(`${k.base}/setup?code=${code}`);
    assert.equal(r.status, 410);
    // the done page again (a reload) for the browser that finished the setup, and for no other
    r = await b.req(`${k.base}/setup/done`);
    assert.equal(r.status, 200);
    assert.match(r.body, /Your office is ready/);
    assert.ok(r.body.includes(`href="${DOWNLOAD}"`));
    r = await new Browser().req(`${k.base}/setup/done`);
    assert.equal(r.status, 410);
    assert.doesNotMatch(r.body, /Your office is ready/);
    // the invite page
    r = await b.req(`${k.base}/`);
    assert.deepEqual([r.status, r.location], [302, '/join']);
    r = await b.req(`${k.base}/join`);
    assert.equal(r.status, 200);
    assert.match(r.body, /Northwind Studio/);
    assert.ok(r.body.includes(`href="agentoffice://connect?office=${encodeURIComponent(k.base)}"`));
    assert.ok(r.body.includes(`href="${DOWNLOAD}"`));
    assert.match(r.body, /<svg[^>]*role="img"/);
    assert.match(r.headers.get('content-security-policy')!, /default-src 'none'/);
    // no webhook without a webhook secret (GitHub cannot reach this office)
    r = await b.req(`${k.base}/hooks/github`, { form: { x: '1' } });
    assert.equal(r.status, 404);
  });

  test('discovery: an oidc office whose issuer is the office itself', async () => {
    const b = k.browser;
    let r = await b.req(`${k.base}/.well-known/agent-office`);
    const d = JSON.parse(r.body);
    assert.deepEqual(specErrors('discovery', d), []);
    assert.deepEqual(d.auth, { type: 'oidc', issuer: k.base, client_id: CLIENT, scopes: ['openid', 'profile', 'offline_access'], device_grant: true, provider: 'github' });
    r = await b.req(`${k.base}/.well-known/openid-configuration`);
    const m = JSON.parse(r.body);
    assert.equal(m.issuer, k.base);
    for (const e of ['authorization_endpoint', 'token_endpoint', 'device_authorization_endpoint', 'jwks_uri']) assert.ok(String(m[e]).startsWith(k.base + '/oauth/'), e);
    assert.deepEqual(m.code_challenge_methods_supported, ['S256']);
    assert.deepEqual(m.token_endpoint_auth_methods_supported, ['none']);
    r = await b.req(m.jwks_uri);
    const keys = JSON.parse(r.body).keys;
    assert.equal(keys.length, 1);
    assert.deepEqual([keys[0].kty, keys[0].crv, keys[0].alg, keys[0].d], ['EC', 'P-256', 'ES256', undefined]);
    secretFiles(k.dataDir); // the signing key exists now
  });

  test('the app signs in with GitHub (PKCE, loopback) and reads the feed', async () => {
    const app = new Browser(), p = pkce(), state = rnd(), nonce = rnd();
    const { back, trail } = await authorize(app, k.base, { challenge: p.challenge, state, nonce });
    assert.deepEqual(trail.map((u) => new URL(u).pathname), ['/oauth/authorize', '/login/oauth/authorize', '/oauth/github/callback']);
    assert.equal(`${back.origin}${back.pathname}`, LOOP);
    assert.equal(back.searchParams.get('state'), state);
    assert.equal(back.searchParams.get('iss'), k.base);
    const code = back.searchParams.get('code')!;
    keep(quiet, code);
    const t = await token(app, k.base, { grant_type: 'authorization_code', code, redirect_uri: LOOP, code_verifier: p.verifier });
    assert.equal(t.status, 200, JSON.stringify(t.body));
    assert.deepEqual(Object.keys(t.body).sort(), ['access_token', 'expires_in', 'id_token', 'refresh_token', 'scope', 'token_type']);
    assert.deepEqual([t.body.token_type, t.body.expires_in, t.body.scope], ['Bearer', 600, 'openid profile offline_access']);
    keep(quiet, t.body.access_token, t.body.refresh_token, t.body.id_token);
    // the ID token as the app checks it: issuer, audience = the app, nonce
    const jwks = createLocalJWKSet(JSON.parse((await app.req(`${k.base}/oauth/jwks`)).body));
    const { payload: id } = await jwtVerify(t.body.id_token, jwks, { issuer: k.base, audience: CLIENT, algorithms: ['ES256'] });
    assert.deepEqual([id.sub, id.nonce, id.name, id.preferred_username], ['ada-park', nonce, 'Ada Park', 'ada-park']);
    // the access token is for the office, short-lived
    const { payload: at, protectedHeader } = await jwtVerify(t.body.access_token, jwks, { issuer: k.base, audience: 'agent-office', typ: 'at+jwt' });
    assert.equal(protectedHeader.alg, 'ES256');
    assert.equal(Number(at.exp) - Number(at.iat), 600);
    // the feed, with the work the GitHub App reads
    await k.office().syncAll();
    let r = await feed(app, k.base, t.body.access_token);
    assert.equal(r.status, 200, r.body);
    const f = JSON.parse(r.body);
    assert.deepEqual(specErrors('feed', f), []);
    assert.equal(f.viewer.person, 'ada-park');
    assert.ok(f.viewer.roles.includes('admin'));
    assert.ok(f.events.some((e: any) => e.kind === 'merged' && e.actor === 'ben-ito'), 'the merged pull request is in the feed');
    assert.ok(f.events.some((e: any) => e.kind === 'approved' && e.actor === 'ada-park'), 'the review is in the feed');
    // the ID token is not an access token
    r = await feed(app, k.base, t.body.id_token);
    assert.equal(r.status, 401);
    // the admin page's API takes the same token
    r = await app.req(`${k.base}/admin/api/state`, { headers: { authorization: 'Bearer ' + t.body.access_token } });
    assert.equal(r.status, 200);
  });

  test('refresh tokens rotate; using an old one ends the sign-in (a retry within a minute is not a copy)', async () => {
    const app = new Browser();
    const t = await signIn(app, k.base);
    keep(quiet, t.body.access_token, t.body.refresh_token);
    const r1 = await token(app, k.base, { grant_type: 'refresh_token', refresh_token: t.body.refresh_token });
    assert.equal(r1.status, 200, JSON.stringify(r1.body));
    keep(quiet, r1.body.access_token, r1.body.refresh_token);
    assert.notEqual(r1.body.refresh_token, t.body.refresh_token);
    assert.equal((await feed(app, k.base, r1.body.access_token)).status, 200);
    // sent again at once (its answer was lost): the same successor
    const retry = await token(app, k.base, { grant_type: 'refresh_token', refresh_token: t.body.refresh_token });
    assert.deepEqual([retry.status, retry.body.refresh_token], [200, r1.body.refresh_token]);
    keep(quiet, retry.body.access_token);
    const r2 = await token(app, k.base, { grant_type: 'refresh_token', refresh_token: r1.body.refresh_token });
    assert.equal(r2.status, 200);
    keep(quiet, r2.body.access_token, r2.body.refresh_token);
    // the first refresh token once more, after its successor was used: a copy is in use, so the whole sign-in ends
    const again = await token(app, k.base, { grant_type: 'refresh_token', refresh_token: t.body.refresh_token });
    assert.deepEqual([again.status, again.body.error], [400, 'invalid_grant']);
    const r3 = await token(app, k.base, { grant_type: 'refresh_token', refresh_token: r2.body.refresh_token });
    assert.deepEqual([r3.status, r3.body.error], [400, 'invalid_grant']);
    assert.equal((await feed(app, k.base, r2.body.access_token)).status, 401);
    assert.equal((await feed(app, k.base, t.body.access_token)).status, 401);
    // a new sign-in works
    const t2 = await signIn(app, k.base);
    keep(quiet, t2.body.access_token, t2.body.refresh_token);
    assert.equal((await feed(app, k.base, t2.body.access_token)).status, 200);
  });

  test('a code works once; a second try ends what it started', async () => {
    const app = new Browser(), p = pkce();
    const { back } = await authorize(app, k.base, { challenge: p.challenge });
    const code = back.searchParams.get('code')!;
    keep(quiet, code);
    const form = { grant_type: 'authorization_code', code, redirect_uri: LOOP, code_verifier: p.verifier };
    const t = await token(app, k.base, form);
    assert.equal(t.status, 200);
    keep(quiet, t.body.access_token, t.body.refresh_token);
    const again = await token(app, k.base, form);
    assert.deepEqual([again.status, again.body.error], [400, 'invalid_grant']);
    assert.equal((await feed(app, k.base, t.body.access_token)).status, 401);
    assert.equal((await token(app, k.base, { grant_type: 'refresh_token', refresh_token: t.body.refresh_token })).status, 400);
  });

  test('PKCE and the redirect address must match exactly', async () => {
    const app = new Browser();
    let p = pkce(), { back } = await authorize(app, k.base, { challenge: p.challenge });
    let code = back.searchParams.get('code')!;
    let t = await token(app, k.base, { grant_type: 'authorization_code', code, redirect_uri: LOOP, code_verifier: pkce().verifier });
    assert.deepEqual([t.status, t.body.error], [400, 'invalid_grant']);
    // the code is gone after one try
    t = await token(app, k.base, { grant_type: 'authorization_code', code, redirect_uri: LOOP, code_verifier: p.verifier });
    assert.equal(t.status, 400);
    ({ back } = await authorize(app, k.base, { challenge: (p = pkce()).challenge }));
    code = back.searchParams.get('code')!;
    t = await token(app, k.base, { grant_type: 'authorization_code', code, redirect_uri: 'http://127.0.0.1:5556/callback', code_verifier: p.verifier });
    assert.deepEqual([t.status, t.body.error], [400, 'invalid_grant']);
    // the admin page may be the return address too
    const r = await app.req(`${k.base}/oauth/authorize?${new URLSearchParams({ response_type: 'code', client_id: CLIENT, redirect_uri: `${k.base}/admin`, scope: 'openid', state: 's', code_challenge: pkce().challenge, code_challenge_method: 'S256' })}`);
    assert.equal(r.status, 302);
    assert.ok(r.location!.startsWith(`${k.fake.web}/login/oauth/authorize?`));
  });

  test('the admin page signs in the same way; only admins get its data', async () => {
    const admin = `${k.base}/admin`;
    for (const [login, status] of [['ada-park', 200], ['ben-ito', 403]] as Array<[string, number]>) {
      k.fake.signedIn = login;
      try {
        const page = new Browser(), p = pkce(), state = rnd();
        const { back } = await authorize(page, k.base, { challenge: p.challenge, state, redirect: admin, scope: 'openid profile', nonce: '' });
        assert.equal(`${back.origin}${back.pathname}`, admin);
        assert.equal(back.searchParams.get('state'), state);
        const t = await token(page, k.base, { grant_type: 'authorization_code', code: back.searchParams.get('code')!, redirect_uri: admin, code_verifier: p.verifier });
        assert.equal(t.status, 200, JSON.stringify(t.body));
        keep(quiet, t.body.access_token, t.body.id_token);
        const r = await page.req(`${k.base}/admin/api/state`, { headers: { authorization: 'Bearer ' + t.body.access_token } });
        assert.equal(r.status, status, login);
      } finally { k.fake.signedIn = 'ada-park'; }
    }
  });

  test('only members get in; someone unchecked at setup stays out', async () => {
    const app = new Browser();
    k.fake.signedIn = 'outsider';
    try {
      const { back } = await authorize(app, k.base, { challenge: pkce().challenge, state: 'st-out' });
      assert.equal(back.searchParams.get('error'), 'access_denied');
      assert.equal(back.searchParams.get('state'), 'st-out');
      assert.equal(back.searchParams.get('code'), null);
      // cy-moss is a member, but the admin unchecked them
      k.fake.signedIn = 'cy-moss';
      const { back: b2 } = await authorize(app, k.base, { challenge: pkce().challenge });
      assert.equal(b2.searchParams.get('error'), 'access_denied');
      assert.match(b2.searchParams.get('error_description')!, /not in this office yet/);
      assert.equal(k.office().cfg.people.some((x) => x.id === 'cy-moss'), false);
    } finally { k.fake.signedIn = 'ada-park'; }
  });

  test('sign-in with a code (phones and TVs): the person types the code, then approves', async () => {
    const app = new Browser();
    let r = await app.req(`${k.base}/oauth/device_authorization`, { form: { client_id: CLIENT, scope: 'openid profile offline_access' } });
    assert.equal(r.status, 200, r.body);
    const d = JSON.parse(r.body);
    keep(quiet, d.device_code);
    assert.match(d.user_code, /^[BCDFGHJKLMNPQRSTVWXZ]{4}-[BCDFGHJKLMNPQRSTVWXZ]{4}$/);
    assert.equal(d.verification_uri, `${k.base}/oauth/device`);
    assert.equal(d.verification_uri_complete, undefined, 'no link with the code filled in: the person types it');
    assert.deepEqual([d.expires_in, d.interval], [600, 5]);
    const poll = (): Promise<{ status: number; body: any }> => token(app, k.base, { grant_type: DEVICE_GRANT, device_code: d.device_code });
    mock.timers.enable({ apis: ['Date'], now: Date.now() });
    try {
      let t = await poll();
      assert.deepEqual([t.status, t.body.error], [400, 'authorization_pending']);
      t = await poll();
      assert.deepEqual([t.status, t.body.error], [400, 'slow_down'], 'asked again at once');
      // the phone opens the address the app shows and types the code; the form needs the page's own cookie
      const phone = new Browser();
      r = await phone.req(d.verification_uri);
      assert.equal(r.status, 200);
      let form = formOf(r.body, '/oauth/device').fields;
      assert.equal(form.get('user_code'), '');
      form.set('user_code', d.user_code);
      assert.equal((await new Browser().req(`${k.base}/oauth/device`, { form })).status, 403, 'no cookie, no sign-in');
      r = await phone.req(`${k.base}/oauth/device`, { form, headers: { origin: 'https://elsewhere.example' } });
      assert.equal(r.status, 403, 'a form from another site');
      assert.equal(formOf(r.body, '/oauth/device').fields.get('user_code'), '', 'a refused form does not fill in its code');
      // the refusal renewed the page's token: the person opens the page again
      form = formOf((await phone.req(d.verification_uri)).body, '/oauth/device').fields;
      form.set('user_code', d.user_code.toLowerCase().replace('-', ' '));
      k.fake.signedIn = 'ben-ito';
      const w = await phone.follow(`${k.base}/oauth/device`, { form });
      assert.equal(w.res.status, 200, w.res.body);
      // back from GitHub: who is signing in, the code, and where the sign-in was asked from; nothing happens before yes
      assert.ok(w.res.body.includes(`as @ben-ito?`));
      assert.ok(w.res.body.includes(d.user_code));
      mock.timers.tick(11_000);
      t = await poll();
      assert.deepEqual([t.status, t.body.error], [400, 'authorization_pending']);
      const yes = formOf(w.res.body, '/oauth/device/confirm').fields;
      yes.set('action', 'approve');
      r = await phone.req(`${k.base}/oauth/device/confirm`, { form: yes });
      assert.match(r.body, /Go back to Agent Office/);
      mock.timers.tick(11_000);
      t = await poll();
      assert.equal(t.status, 200, JSON.stringify(t.body));
      keep(quiet, t.body.access_token, t.body.refresh_token);
      const f = JSON.parse((await feed(app, k.base, t.body.access_token)).body);
      assert.equal(f.viewer.person, 'ben-ito');
      mock.timers.tick(11_000);
      t = await poll();
      assert.deepEqual([t.status, t.body.error], [400, 'invalid_grant'], 'a device code works once');
      // a code that runs out
      r = await app.req(`${k.base}/oauth/device_authorization`, { form: { client_id: CLIENT } });
      const d2 = JSON.parse(r.body);
      keep(quiet, d2.device_code);
      mock.timers.tick(601_000);
      t = await token(app, k.base, { grant_type: DEVICE_GRANT, device_code: d2.device_code });
      assert.deepEqual([t.status, t.body.error], [400, 'expired_token']);
    } finally { mock.timers.reset(); k.fake.signedIn = 'ada-park'; }
  });

  test('sign-in with a code: someone outside the organization is refused before the approve step', async () => {
    const app = new Browser();
    const d = JSON.parse((await app.req(`${k.base}/oauth/device_authorization`, { form: { client_id: CLIENT } })).body);
    keep(quiet, d.device_code);
    const phone = new Browser();
    const page = await phone.req(d.verification_uri);
    const form = formOf(page.body, '/oauth/device').fields;
    form.set('user_code', d.user_code);
    k.fake.signedIn = 'outsider';
    try {
      const w = await phone.follow(`${k.base}/oauth/device`, { form });
      assert.equal(w.res.status, 403);
      assert.match(w.res.body, /Only members of northwind-studio/);
      const t = await token(app, k.base, { grant_type: DEVICE_GRANT, device_code: d.device_code });
      assert.deepEqual([t.status, t.body.error], [400, 'access_denied']);
    } finally { k.fake.signedIn = 'ada-park'; }
  });

  test('no secret in any answer, log line or office file', () => {
    noSecrets(k);
    assert.ok(never.size > 10 && quiet.size > 10, `checked ${never.size} secrets and ${quiet.size} tokens`);
    assert.ok(lines.some((l) => l.includes('setup: done')), 'the log was captured');
  });
});

describe('an office with a public address gets live events from GitHub', () => {
  const PUBLIC = 'https://office.example.test';
  let k: Kit, walked: Walked;
  before(async () => { k = await setupKit({ publicUrl: PUBLIC }); });
  after(async () => { await k.close(); });

  test('setup asks GitHub for webhooks, and office.yaml polls less', async () => {
    walked = await walkSetup(k, { name: 'Harbor Lab', timezone: 'America/Chicago' });
    assert.deepEqual(walked.manifest.hook_attributes, { url: `${PUBLIC}/hooks/github`, active: true });
    assert.deepEqual(walked.manifest.default_events, ['pull_request', 'pull_request_review', 'pull_request_review_comment', 'issue_comment']);
    assert.equal(walked.manifest.redirect_url, `${PUBLIC}/setup/github/created`);
    assert.doesNotMatch(walked.done.body, /every 2 minutes|https only/);
    const cfg = loadConfig(join(k.dataDir, 'office.yaml'));
    assert.equal(cfg.server.public_url, PUBLIC);
    assert.equal(cfg.sources[0].poll_seconds, 600);
    assert.equal(cfg.server.download_url, undefined);
    // the invite page has no download button without a link
    const r = await k.browser.req(`${PUBLIC}/join`);
    assert.doesNotMatch(r.body, /Download/);
    assert.equal(r.headers.get('cache-control'), 'public, max-age=60');
    const d = JSON.parse((await k.browser.req(`${PUBLIC}/.well-known/agent-office`)).body);
    assert.equal(d.auth.issuer, PUBLIC);
    // everyone was checked: members who join later come in at their first sign-in (add_members stays on)
    assert.equal(cfg.auth.github?.add_members, undefined);
    // on https the setup session is a __Host- cookie
    assert.ok(k.browser.cookie(PUBLIC, '__Host-ao_setup'));
    assert.equal(k.browser.cookie(PUBLIC, 'ao_setup'), undefined);
  });

  test('on https every cookie of the office is a __Host- cookie (Secure, Path=/, no Domain)', async () => {
    const b = new Browser();
    b.hosts.set(PUBLIC, k.srv.url);
    const host = (c: string, name: RegExp): void => {
      assert.match(c, name);
      assert.ok(/; Path=\/;/.test(c) && /; Secure/.test(c) && !/Domain=/i.test(c), c.slice(0, 80));
    };
    const r = await b.req(`${PUBLIC}/oauth/authorize?${new URLSearchParams({ response_type: 'code', client_id: CLIENT, redirect_uri: LOOP, scope: 'openid', state: 'st', code_challenge: pkce().challenge, code_challenge_method: 'S256' })}`);
    host(r.headers.getSetCookie()[0], /^__Host-ao_s=/);
    // the code page, and the approve page after GitHub
    const d = JSON.parse((await b.req(`${PUBLIC}/oauth/device_authorization`, { form: { client_id: CLIENT } })).body);
    keep(quiet, d.device_code);
    const page = await b.req(d.verification_uri);
    host(page.headers.getSetCookie()[0], /^__Host-ao_csrf=/);
    const form = formOf(page.body, '/oauth/device').fields;
    form.set('user_code', d.user_code);
    const w = await b.follow(`${PUBLIC}/oauth/device`, { form });
    const confirm = w.res.headers.getSetCookie().find((c) => c.startsWith('__Host-ao_confirm='));
    assert.ok(confirm, 'the approve page sets its cookie');
    host(confirm, /^__Host-ao_confirm=/);
    const yes = formOf(w.res.body, '/oauth/device/confirm').fields;
    yes.set('action', 'approve');
    assert.match((await b.req(`${PUBLIC}/oauth/device/confirm`, { form: yes })).body, /Go back to Agent Office/);
  });

  test('everyone was checked at setup: a member who joins later comes in at their first sign-in, with their id', async () => {
    k.fake.users.push({ login: 'eve-new', id: 106, name: 'Eve New' });
    k.fake.members.add('eve-new');
    k.fake.signedIn = 'eve-new';
    try {
      const app = new Browser();
      app.hosts.set(PUBLIC, k.srv.url);
      const t = await signIn(app, PUBLIC);
      assert.equal(t.status, 200, JSON.stringify(t.body));
      keep(quiet, t.body.access_token, t.body.refresh_token);
      const p = k.office().cfg.people.find((x) => x.id === 'eve-new');
      assert.deepEqual([p?.kind, p?.name, p?.identities?.github, p?.identities?.github_id], ['human', 'Eve New', 'eve-new', '106']);
      // added to the overrides; office.yaml stays as setup wrote it
      assert.doesNotMatch(readFileSync(join(k.dataDir, 'office.yaml'), 'utf8'), /eve-new/);
    } finally { k.fake.signedIn = 'ada-park'; }
  });

  test('a signed delivery starts a sync; a bad or replayed one does not', async () => {
    const app = JSON.parse(readFileSync(join(k.dataDir, 'secrets', 'github-app.json'), 'utf8'));
    assert.ok(app.webhook_secret);
    const body = JSON.stringify({ action: 'closed', pull_request: { number: 7 } });
    const sig = 'sha256=' + createHmac('sha256', app.webhook_secret).update(body).digest('hex');
    const send = (headers: Record<string, string>): Promise<Response> => fetch(`${k.srv.url}/hooks/github`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-github-event': 'pull_request', ...headers }, body });
    let r = await send({ 'x-hub-signature-256': sig.replace(/.$/, (c) => (c === '0' ? '1' : '0')), 'x-github-delivery': 'd-0' });
    assert.equal(r.status, 401);
    r = await send({ 'x-github-delivery': 'd-0' });
    assert.equal(r.status, 401);
    const syncs = (): number => k.fake.calls.filter((c) => c.includes('/installation/repositories')).length;
    const syncs0 = syncs();
    r = await send({ 'x-hub-signature-256': sig, 'x-github-delivery': 'd-1' });
    assert.equal(r.status, 202);
    r = await send({ 'x-hub-signature-256': sig, 'x-github-delivery': 'd-1' });
    assert.deepEqual([r.status, ((await r.json()) as { duplicate?: boolean }).duplicate], [200, true]);
    // the sync comes a moment later (one for a burst of events)
    for (let i = 0; i < 50 && syncs() === syncs0; i++) await new Promise((s) => setTimeout(s, 100));
    assert.ok(syncs() > syncs0, 'the delivery started a sync');
  });

  test('unsigned posts cannot use up the limit signed deliveries need; a signed copy under a new id is dropped', async () => {
    const app = JSON.parse(readFileSync(join(k.dataDir, 'secrets', 'github-app.json'), 'utf8'));
    const body = JSON.stringify({ action: 'opened', pull_request: { number: 8 } });
    const sig = 'sha256=' + createHmac('sha256', app.webhook_secret).update(body).digest('hex');
    const post = (headers: Record<string, string>): Promise<Response> => fetch(`${k.srv.url}/hooks/github`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-github-event': 'pull_request', ...headers }, body });
    k.office().cfg.server.trust_proxy = true; // behind a proxy: GitHub's address and the flood's differ
    try {
      let stopped = 0;
      for (let i = 0; i < 650; i++) {
        const r = await post({ 'x-github-delivery': `u-${i}`, 'x-forwarded-for': `203.0.113.${i % 4}` });
        assert.ok(r.status === 401 || r.status === 429, String(r.status));
        if (r.status === 429) stopped++;
        await r.arrayBuffer();
      }
      assert.equal(stopped, 650 - 4 * 30, 'each address may send 30 bad posts a minute');
      let r = await post({ 'x-hub-signature-256': sig, 'x-github-delivery': 'd-2', 'x-forwarded-for': '140.82.115.1' });
      assert.equal(r.status, 202, 'GitHub\'s signed delivery still gets in');
      // the delivery id is not signed: the same signed body under a new id is taken once only
      r = await post({ 'x-hub-signature-256': sig, 'x-github-delivery': 'd-3', 'x-forwarded-for': '140.82.115.1' });
      assert.deepEqual([r.status, ((await r.json()) as { duplicate?: boolean }).duplicate], [200, true]);
    } finally { k.office().cfg.server.trust_proxy = false; }
  });

  test('the app signs in at the public address', async () => {
    const app = new Browser();
    app.hosts.set(PUBLIC, k.srv.url);
    const t = await signIn(app, PUBLIC);
    assert.equal(t.status, 200, JSON.stringify(t.body));
    keep(quiet, t.body.access_token, t.body.refresh_token);
    assert.equal(decodeJwt(t.body.access_token).iss, PUBLIC);
    assert.equal((await feed(app, PUBLIC, t.body.access_token)).status, 200);
    noSecrets(k);
  });
});
