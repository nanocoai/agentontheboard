// The office's GitHub App (github-app.ts) against the fake GitHub: the manifest, webhook signatures, installation
// tokens, members, membership (by the account's id), a new installation found again, the user sign-in, the manifest
// conversion, people from logins, and the GitHub source over more repositories than one sync's call budget.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHmac } from 'node:crypto';
import { appManifest, manifestPostUrl, verifySignature, GithubApp, convertManifest, personId, looksLikeBot, DEFAULT_CASTS, LOGIN, GithubError, APP_EVENTS, type AppRecord } from '../src/github-app.ts';
import { FakeGithub } from './fake-github.ts';
import { shell } from '../src/pages.ts';
import { ROOT } from './helpers.ts';
import { appOffice } from './onboarding-kit.ts';
import { log } from '../src/log.ts';

test('the manifest asks for read access only, and for events only when GitHub can reach the office', () => {
  const org = appManifest({ account: 'northwind-studio', accountType: 'org', base: 'https://office.example.test/', officeName: 'Northwind Studio', hooks: true });
  assert.deepEqual(org.default_permissions, { metadata: 'read', pull_requests: 'read', issues: 'read', members: 'read' });
  for (const v of Object.values(org.default_permissions as Record<string, string>)) assert.equal(v, 'read');
  assert.deepEqual(org.hook_attributes, { url: 'https://office.example.test/hooks/github', active: true });
  assert.deepEqual(org.default_events, APP_EVENTS);
  assert.equal(org.public, false);
  assert.equal(org.request_oauth_on_install, false);
  assert.equal(org.redirect_url, 'https://office.example.test/setup/github/created');
  assert.deepEqual(org.callback_urls, ['https://office.example.test/oauth/github/callback', 'https://office.example.test/setup/github/signed-in']);
  assert.equal(org.setup_url, 'https://office.example.test/setup/github/installed');
  assert.ok(String(org.name).length <= 34);
  const user = appManifest({ account: 'a-very-long-personal-account-name-x', accountType: 'user', base: 'http://localhost:8080', officeName: 'Mine', hooks: false });
  assert.deepEqual(user.default_permissions, { metadata: 'read', pull_requests: 'read', issues: 'read' });
  assert.equal(user.hook_attributes, undefined);
  assert.equal(user.default_events, undefined);
  assert.equal(String(user.name).length, 34);
  assert.equal(manifestPostUrl('https://github.com/', 'northwind-studio', 'org', 'a b'), 'https://github.com/organizations/northwind-studio/settings/apps/new?state=a%20b');
  assert.equal(manifestPostUrl('https://github.com', 'ada', 'user', 's'), 'https://github.com/settings/apps/new?state=s');
});

test('webhook signatures: HMAC-SHA256 of the raw body, compared in constant time', () => {
  const raw = Buffer.from('{"action":"opened"}');
  const sig = 'sha256=' + createHmac('sha256', 'hook-secret').update(raw).digest('hex');
  assert.equal(verifySignature('hook-secret', raw, sig), true);
  assert.equal(verifySignature('hook-secret', Buffer.from('{"action":"closed"}'), sig), false);
  assert.equal(verifySignature('other-secret', raw, sig), false);
  assert.equal(verifySignature('hook-secret', raw, sig.slice(7)), false, 'needs the sha256= prefix');
  assert.equal(verifySignature('hook-secret', raw, sig + '0'), false);
  assert.equal(verifySignature('hook-secret', raw, undefined), false);
  assert.equal(verifySignature('', raw, 'sha256=' + createHmac('sha256', '').update(raw).digest('hex')), false, 'no secret, no delivery');
  assert.equal(verifySignature('hook-secret', raw, 'sha1=' + createHmac('sha1', 'hook-secret').update(raw).digest('hex')), false);
});

test('logins, person ids and bots', () => {
  for (const ok of ['ada', 'Ada-Park', 'a1', 'review-bot', 'ci-helper[bot]', 'x'.repeat(39)]) assert.ok(LOGIN.test(ok), ok);
  for (const bad of ['', '-ada', 'ada park', 'ada/park', 'x'.repeat(40), 'ada[bot]x', '../x']) assert.ok(!LOGIN.test(bad), bad);
  const taken = new Set<string>();
  assert.equal(personId('Ada-Park', taken), 'ada-park');
  assert.equal(personId('ada-park', taken), 'ada-park-2');
  assert.equal(personId('ci-helper[bot]', taken), 'ci-helper-bot');
  assert.equal(personId('ci-helper-bot', taken), 'ci-helper-bot-2');
  for (const bot of [{ login: 'review-bot' }, { login: 'bot-sam' }, { login: 'ci[bot]' }, { login: 'sam', type: 'Bot' }]) assert.ok(looksLikeBot(bot), bot.login);
  for (const human of [{ login: 'abbot' }, { login: 'robotics-fan' }, { login: 'bottle' }]) assert.ok(!looksLikeBot(human), human.login);
});

test('the default characters are the default pack\'s, with its names and colours', () => {
  const pack = JSON.parse(readFileSync(join(ROOT, '..', 'packs', 'default', 'pack.json'), 'utf8'));
  for (const c of DEFAULT_CASTS) {
    const p = pack.cast.find((x: { id: string }) => `${pack.id}:${x.id}` === c.id);
    assert.ok(p, c.id);
    assert.deepEqual([p.name, p.colour], [c.name, c.colour]);
  }
  // the setup page's colour dots
  const page = shell({ title: 't', nonce: 'n', body: '' });
  for (const c of DEFAULT_CASTS) assert.ok(page.includes(`.c-${c.id.split(':')[1]}{background:${c.colour}}`), c.id);
});

describe('against the fake GitHub', () => {
  const fake = new FakeGithub();
  let rec: AppRecord;
  const app = (over: Partial<AppRecord> = {}): GithubApp => new GithubApp({ ...rec, ...over });
  before(async () => {
    await fake.start();
    const { record, installation } = fake.makeInstalledApp(appManifest({ account: fake.org, accountType: 'org', base: 'http://127.0.0.1:1', officeName: 'Test', hooks: false }));
    rec = { ...(record as AppRecord), web_url: fake.web, api_url: fake.api, account: fake.org, account_type: 'org', installation_id: installation };
  });
  after(async () => { await fake.stop(); });
  const tokenCalls = (): number => fake.calls.filter((c) => c.endsWith('/access_tokens')).length;

  test('installation tokens: one request for many callers, kept until 5 minutes before they end', async () => {
    const a = app(), n0 = tokenCalls();
    const [x, y, z] = await Promise.all([a.token(), a.token(), a.token()]);
    assert.ok(x.startsWith('ghs_'));
    assert.deepEqual([y, z], [x, x]);
    assert.equal(await a.token(), x);
    assert.equal(tokenCalls() - n0, 1);
    fake.tokenLife = 4 * 60_000;
    try {
      const b = app();
      const t1 = await b.token(), t2 = await b.token();
      assert.notEqual(t1, t2, 'less than 5 minutes left: a new one');
    } finally { fake.tokenLife = 3600_000; }
    await assert.rejects(app({ installation_id: undefined }).token(), (e: unknown) => e instanceof GithubError && e.status === 409);
  });

  test('installation(): the app\'s own installations only', async () => {
    const a = app();
    assert.equal((await a.installation(rec.installation_id!)).account.login, fake.org);
    for (const bad of [0, -1, NaN, 1.5]) await assert.rejects(a.installation(bad), GithubError);
    fake.installations.set(7990, { app: 1, account: fake.org });
    await assert.rejects(a.installation(7990), (e: unknown) => e instanceof GithubError && e.status === 404);
  });

  test('members: every page, names from the profiles, at most max', async () => {
    for (let i = 0; i < 130; i++) { fake.users.push({ login: `member-${i}`, id: 1000 + i, name: i % 2 ? `Member ${i}` : null }); fake.members.add(`member-${i}`); }
    try {
      const list = await app().members(500);
      assert.equal(list.length, 135);
      const byLogin = new Map(list.map((u) => [u.login, u]));
      assert.equal(byLogin.get('ada-park')?.name, 'Ada Park');
      assert.equal(byLogin.get('dee-rao')?.name, null);
      assert.equal(byLogin.get('member-1')?.name, 'Member 1');
      assert.equal(byLogin.get('member-2')?.name, null);
      assert.ok(byLogin.get('ada-park')?.avatar_url?.startsWith('data:image/svg+xml'));
      assert.equal((await app().members(100)).length, 100);
      // a next-page link to another host is not followed (the token would go with it)
      fake.linkBase = 'http://127.0.0.1:9/api/v3';
      assert.equal((await app().members(500)).length, 100);
    } finally {
      fake.linkBase = '';
      fake.users = fake.users.filter((u) => !u.login.startsWith('member-'));
      for (let i = 0; i < 130; i++) fake.members.delete(`member-${i}`);
    }
    const mine = await app({ account: 'ada-park', account_type: 'user' }).members();
    assert.deepEqual(mine.map((u) => [u.login, u.name]), [['ada-park', 'Ada Park']]);
  });

  test('isMember: the organization answers; a personal account is its owner only (by its id)', async () => {
    const org = app();
    const u = (login: string, id = 1): { login: string; id: number } => ({ login, id });
    assert.equal(await org.isMember(u('ada-park', 101)), true);
    assert.equal(await org.isMember(u('outsider', 199)), false);
    const n = fake.calls.length;
    assert.equal(await org.isMember(u('not a login')), false);
    assert.equal(fake.calls.length, n, 'an odd login is not sent');
    fake.failMembers = true;
    try { await assert.rejects(org.isMember(u('ada-park', 101)), GithubError); } finally { fake.failMembers = false; }
    // a personal account's office: the account's id, whatever its login is now
    const user = app({ account: 'ada-park', account_type: 'user', account_id: 101 });
    const m = fake.calls.length;
    assert.equal(await user.isMember(u('ADA-PARK', 101)), true);
    assert.equal(await user.isMember(u('ada-renamed', 101)), true, 'renamed: the same account');
    assert.equal(await user.isMember(u('ada-park', 999)), false, 'its old login, taken by another account');
    assert.equal(await user.isMember(u('ben-ito', 102)), false);
    assert.equal(fake.calls.length, m, 'no call for a personal account');
    // an office written before the id was kept: the login
    assert.equal(await app({ account: 'ada-park', account_type: 'user' }).isMember(u('ada-park', 999)), true);
  });

  test('accounts by their numeric id: the login now, and whether it may come in', async () => {
    const a = app();
    assert.equal((await a.userById(102))?.login, 'ben-ito');
    assert.equal(await a.userById(424242), null);
    for (const bad of [0, -1, NaN, 1.5]) assert.equal(await a.userById(bad), null);
    fake.rename('ben-ito', 'ben-new');
    try {
      assert.deepEqual(await a.memberById(102), { member: true, login: 'ben-new' });
      fake.members.delete('ben-new');
      assert.deepEqual(await a.memberById(102), { member: false, login: 'ben-new' });
    } finally { fake.rename('ben-new', 'ben-ito'); fake.members.add('ben-ito'); }
    assert.deepEqual(await a.memberById(424242), { member: false, login: null });
    const mine = app({ account: 'ada-park', account_type: 'user', account_id: 101 });
    const n = fake.calls.length;
    assert.deepEqual([await mine.memberById(101), await mine.memberById(102)], [{ member: true, login: null }, { member: false, login: null }]);
    assert.equal(fake.calls.length, n);
  });

  test('installed again (a new installation id): at GitHub\'s 401 the app drops its kept token, finds the installation on its account and keeps it', async () => {
    const { record, installation } = fake.makeInstalledApp(appManifest({ account: fake.org, accountType: 'org', base: 'http://127.0.0.1:1', officeName: 'Again', hooks: false }));
    const saved: number[] = [];
    const a = new GithubApp({ ...(record as AppRecord), web_url: fake.web, api_url: fake.api, account: fake.org, account_type: 'org', installation_id: installation, account_id: fake.orgId }, (r) => saved.push(r.installation_id!));
    const kept = await a.token();
    const again = fake.reinstall(installation); // GitHub ends the old installation's tokens; the kept one has most of its hour left
    assert.equal(await a.isMember({ login: 'ada-park', id: 101 }), true);
    assert.notEqual(await a.token(), kept);
    assert.deepEqual([a.rec.installation_id, saved], [again, [again]]);
    // uninstalled for good: a clear error with the install link
    fake.installations.delete(again);
    (a as unknown as { tok: null }).tok = null;
    await assert.rejects(a.token(), (e: unknown) => e instanceof GithubError && e.status === 404 && /not installed on northwind-studio any more/.test(e.message) && e.message.includes('/installations/new'));
  });

  test('a token GitHub refuses is renewed once per call, not again and again', async () => {
    const a = app();
    fake.tokenLife = -60_000; // every token GitHub gives is dead already
    try {
      const n = fake.calls.length;
      await assert.rejects(a.isMember({ login: 'ada-park', id: 101 }), (e: unknown) => e instanceof GithubError && e.status === 401);
      assert.deepEqual(fake.calls.slice(n).map((c) => c.replace(' /api/v3/', ' /')), ['POST /app/installations/' + rec.installation_id + '/access_tokens', `GET /orgs/${fake.org}/members/ada-park`,
        'POST /app/installations/' + rec.installation_id + '/access_tokens', `GET /orgs/${fake.org}/members/ada-park`]);
    } finally { fake.tokenLife = 3600_000; }
  });

  test('the user sign-in: the code is traded once, GitHub\'s user token is dropped', async () => {
    const a = app(), redirect = 'http://127.0.0.1:1/oauth/github/callback';
    const u = new URL(a.authorizeUrl(redirect, 'st'));
    assert.equal(`${u.origin}${u.pathname}`, `${fake.web}/login/oauth/authorize`);
    assert.deepEqual(Object.fromEntries(u.searchParams), { client_id: rec.client_id, redirect_uri: redirect, state: 'st', allow_signup: 'false' });
    const back = new URL((await fetch(u, { redirect: 'manual' })).headers.get('location')!);
    const code = back.searchParams.get('code')!;
    const who = await a.signedIn(code, redirect);
    assert.deepEqual(who, { login: 'ada-park', id: 101, name: 'Ada Park', avatar_url: who.avatar_url, type: 'User' });
    await assert.rejects(a.signedIn(code, redirect), GithubError, 'a code works once');
    const n = fake.calls.length;
    for (const bad of ['', 'a/b', '../x', 'x'.repeat(201)]) await assert.rejects(a.signedIn(bad, redirect), GithubError);
    assert.equal(fake.calls.length, n, 'odd codes are not sent');
    assert.ok(!JSON.stringify(a).includes('ghu_'), 'the user token is not kept');
  });

  test('the manifest conversion: odd codes are never sent, a used code fails', async () => {
    const n = fake.calls.length;
    for (const bad of ['', 'a/b', '../../user', 'x'.repeat(201), 'a?b=c']) await assert.rejects(convertManifest(fake.web, fake.api, bad), GithubError);
    assert.equal(fake.calls.length, n);
    await assert.rejects(convertManifest(fake.web, fake.api, 'conv-unknown'), (e: unknown) => e instanceof GithubError && e.status === 404);
  });

  test('the installation\'s repositories', async () => {
    const repos = await app().repos();
    assert.deepEqual(repos, [
      { full_name: `${fake.org}/web`, name: 'web', owner: fake.org, private: false },
      { full_name: `${fake.org}/payroll`, name: 'payroll', owner: fake.org, private: true },
    ]);
  });
});

test('the GitHub source with more repositories than one sync can read: the rest go first at the next sync', async () => {
  const fake = new FakeGithub();
  fake.repos = Array.from({ length: 150 }, (_, i) => ({ name: 'r' + String(i + 1).padStart(3, '0'), private: false }));
  fake.pullRepos = new Set(['r150']);
  const k = await appOffice({ fake });
  const lines: string[] = [];
  log.setLevel('info');
  log.setSink((l) => lines.push(l));
  try {
    const o = k.office();
    const pr = (): boolean => o.store.raws('github').some((r) => r.id === 'pr:r150#7');
    // 200 calls a sync: the listing, then two calls a repository
    await o.syncSource('github');
    assert.equal(o.store.sourceState('github').last_error, null);
    assert.equal(pr(), false, 'r150 is past the budget');
    assert.ok(lines.some((l) => l.includes('the call budget ran out') && l.includes('"repos":150')), 'the log says so');
    const read = o.store.kv<Record<string, string>>('github:read:github', {});
    assert.equal(Object.keys(read).length, 99);
    await o.syncSource('github');
    assert.equal(pr(), true, 'the repositories not read went first');
    assert.equal(Object.keys(o.store.kv<Record<string, string>>('github:read:github', {})).length, 150);
  } finally { log.setSink(null); log.setLevel('error'); await k.close(); await fake.stop(); }
});
