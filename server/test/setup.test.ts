// The setup page's guards: the one-time code (constant-time, rate limited, never shown, one use, new at each start),
// the session and its CSRF token, forms from another site, GitHub's answers tied to this setup's state (its one-time
// codes never in a page), the admin's membership, a restart in the middle, a personal account (and its owner renamed),
// setting up again with the app's keys kept, a log that a flood of requests does not fill, and the lock once
// office.yaml is written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { setupKit, walkSetup, signIn, authorize, pkce, lines, type Kit } from './onboarding-kit.ts';
import { Browser, csrfOf, formOf } from './browser.ts';
import { createSetup, officeId, officeDoc, newSetupCode } from '../src/setup.ts';
import { serve } from '../src/http.ts';
import { loadConfig } from '../src/config.ts';
import { hmac, sha256 } from '../src/web.ts';
import { reachOnce } from '../src/reach.ts';

async function withKit(fn: (k: Kit) => Promise<void>, o: Parameters<typeof setupKit>[0] = {}): Promise<void> {
  const k = await setupKit(o);
  try { await fn(k); } finally { await k.close(); }
}
/** A browser with a setup session, on the office step. */
async function opened(k: Kit): Promise<Browser> {
  const b = new Browser();
  const r = await b.req(`${k.base}/setup?code=${k.setup!.code}`);
  assert.equal(r.status, 303);
  return b;
}
/** Through the office step to the GitHub step's manifest form. */
async function toManifest(k: Kit, b: Browser): Promise<{ action: string; fields: URLSearchParams }> {
  let r = await b.req(`${k.base}/setup`);
  const f = formOf(r.body, '/setup/office').fields;
  f.set('name', 'Northwind Studio');
  assert.equal((await b.req(`${k.base}/setup/office`, { form: f })).status, 303);
  r = await b.req(`${k.base}/setup`);
  const g = formOf(r.body, '/setup/github').fields;
  g.set('account', k.fake.org);
  r = await b.req(`${k.base}/setup/github`, { form: g });
  return formOf(r.body, /\/settings\/apps\/new\?state=/);
}

test('setup codes: eight letters and digits, no look-alikes', () => {
  for (let i = 0; i < 200; i++) assert.match(newSetupCode(), /^[BCDFGHJKLMNPQRSTVWXZ2-9]{4}-[BCDFGHJKLMNPQRSTVWXZ2-9]{4}$/);
  assert.notEqual(newSetupCode(), newSetupCode());
});

test('a wrong code is refused, logged without the code, and gives no session', () => withKit(async (k) => {
  const b = new Browser();
  const r = await b.req(`${k.base}/setup?code=WRNG-CDXX`);
  assert.equal(r.status, 403);
  assert.equal(r.headers.get('set-cookie'), null);
  assert.match(r.body, /not right/);
  assert.ok(lines.some((l) => l.includes('a wrong setup code was tried')));
  assert.ok(!lines.some((l) => l.includes('WRNG-CDXX')));
  // without a session the steps are closed
  for (const [p, form] of [['/setup/office', { name: 'x', csrf: 'x' }], ['/setup/github', { account: 'x', csrf: 'x' }], ['/setup/people', { csrf: 'x' }], ['/setup/signin', { csrf: 'x' }]] as Array<[string, Record<string, string>]>) {
    assert.equal((await b.req(k.base + p, { form })).status, 403, p);
  }
  for (const p of ['/setup/github/created?code=abc&state=def', '/setup/github/installed?installation_id=1', '/setup/github/signed-in?code=abc&state=def']) {
    assert.equal((await b.req(k.base + p)).status, 403, p);
  }
  assert.equal(k.fake.calls.length, 0, 'nothing reached GitHub');
}));

test('the code works as typed (any case, spaces, no dash), and once: a second browser needs a new code', () => withKit(async (k) => {
  const code = k.setup!.code;
  const b = new Browser();
  let r = await b.req(`${k.base}/setup/code`, { form: { code: ' ' + code.toLowerCase().replace('-', ' ') + ' ' } });
  assert.deepEqual([r.status, r.location], [303, '/setup']);
  const cookie = r.headers.get('set-cookie')!;
  assert.match(cookie, /^ao_setup=[A-Za-z0-9_-]{43}; /);
  for (const a of ['HttpOnly', 'SameSite=Lax', 'Path=/setup']) assert.ok(cookie.includes(a), a);
  assert.ok(!cookie.includes('Secure'), 'plain http on this computer');
  assert.equal(k.setup!.code, '', 'used');
  // the same link in another browser (from a proxy's log, say): no session
  for (const other of [`${k.base}/setup?code=${code}`, `${k.base}/setup?code=${code.replace('-', '')}`]) {
    r = await new Browser().req(other);
    assert.equal(r.status, 403);
    assert.equal(r.headers.get('set-cookie'), null);
    assert.match(r.body, /used already/);
  }
  assert.ok(lines.some((l) => l.includes('the setup code was used already')));
  // the link (or the code typed) again in the browser that used it: its session goes on, no "used already"
  const n = lines.length;
  for (const again of [() => b.req(`${k.base}/setup?code=${code}`), () => b.req(`${k.base}/setup/code`, { form: { code } })]) {
    r = await again();
    assert.deepEqual([r.status, r.location, r.headers.get('set-cookie')], [303, '/setup', null]);
  }
  assert.ok(!lines.slice(n).some((l) => l.includes('used already')));
  r = await b.req(`${k.base}/setup`);
  assert.match(r.body, /Your office/, 'the first browser goes on');
}));

test('code tries are rate limited by address', () => withKit(async (k) => {
  const b = new Browser();
  for (let i = 0; i < 10; i++) assert.equal((await b.req(`${k.base}/setup?code=WRNG-CD${i}X`)).status, 403);
  const r = await b.req(`${k.base}/setup?code=${k.setup!.code}`);
  assert.equal(r.status, 429, 'even the right code waits');
  assert.equal(r.headers.get('set-cookie'), null);
}));

test('behind Fly.io\'s proxy (Fly-Client-IP): callers with the same last X-Forwarded-For entry have a limit each, and a forged entry does not get round it', () => withKit(async (k) => {
  // what Fly's proxy sends: the caller's own entries, the caller, then the app's own Fly address; Fly-Client-IP is the caller
  const fly = (ip: string, forged = '6.6.6.6'): Record<string, string> => ({ 'x-forwarded-for': `${forged}, ${ip}, 66.241.124.10`, 'fly-client-ip': ip });
  // eleven callers, one wrong code each: none is held up by the others (the last entry would make them one caller)
  for (let i = 1; i <= 11; i++) assert.equal((await new Browser().req(`${k.base}/setup?code=WRNG-CD${i % 10}X`, { headers: fly(`203.0.113.${i}`) })).status, 403, `caller ${i}`);
  // one caller, a new forged entry on each try: still one caller
  for (let i = 0; i < 10; i++) assert.equal((await new Browser().req(`${k.base}/setup?code=WRNG-CD${i}X`, { headers: fly('198.51.100.7', `192.0.2.${i}`) })).status, 403);
  assert.equal((await new Browser().req(`${k.base}/setup?code=WRNG-CDXX`, { headers: fly('198.51.100.7', '192.0.2.99') })).status, 429);
  // and that caller's limit is not anyone else's: the right code still opens the setup for another caller
  const r = await new Browser().req(`${k.base}/setup?code=${k.setup!.code}`, { headers: fly('203.0.113.200') });
  assert.equal(r.status, 303);
  assert.ok(lines.some((l) => l.includes('a wrong setup code was tried') && l.includes('"from":"203.0.113.11"')), 'the log names the caller, not the proxy');
}, { trustProxy: true, clientIpHeader: 'Fly-Client-IP' }));

test('on Railway (X-Real-IP) a caller cannot choose its address: calls that carry CF-Connecting-IP (a Cloudflare Worker sets it, Railway copies it into X-Real-IP) share one limit, and use up no one else\'s', () => withKit(async (k) => {
  const n = lines.length;
  // what Railway's edge sends for a caller, and for a Worker that chose CF-Connecting-IP (Railway copies it into X-Real-IP)
  const railway = (ip: string): Record<string, string> => ({ 'x-real-ip': ip, 'x-forwarded-for': ip });
  const worker = (chosen: string): Record<string, string> => ({ 'cf-connecting-ip': chosen, ...railway(chosen) });
  // a new address on each try: one caller all the same
  for (let i = 0; i < 10; i++) assert.equal((await new Browser().req(`${k.base}/setup?code=WRNG-CD${i}X`, { headers: worker(`192.0.2.${i}`) })).status, 403);
  assert.equal((await new Browser().req(`${k.base}/setup?code=WRNG-CDXX`, { headers: worker('192.0.2.99') })).status, 429);
  // a person's address, again and again: that person's limit is untouched, so the right code still opens the setup
  for (let i = 0; i < 10; i++) assert.equal((await new Browser().req(`${k.base}/setup?code=WRNG-CD${i}X`, { headers: worker('203.0.113.5') })).status, 429);
  assert.equal((await new Browser().req(`${k.base}/setup?code=${k.setup!.code}`, { headers: railway('203.0.113.5') })).status, 303);
  assert.ok(!lines.slice(n).some((l) => /"from":"(192\.0\.2\.|203\.0\.113\.5")/.test(l)), 'the log never names a chosen address');
}, { trustProxy: true, clientIpHeader: 'X-Real-IP' }));

test('every form needs this session\'s token and must come from this site', () => withKit(async (k) => {
  const a = await opened(k);
  const page = await a.req(`${k.base}/setup`);
  const good = formOf(page.body, '/setup/office').fields;
  good.set('name', 'Northwind Studio');
  // the token another session would have (made with this setup's own key)
  const key = JSON.parse(readFileSync(join(k.dataDir, 'secrets', 'setup.json'), 'utf8')).csrf_key;
  const bCsrf = hmac(key, 'csrf:' + sha256('another-session'));
  assert.notEqual(csrfOf(page.body), bCsrf);
  const tries: Array<[string, URLSearchParams, Record<string, string>]> = [
    ['no token', (() => { const f = new URLSearchParams(good); f.delete('csrf'); return f; })(), {}],
    ['a made-up token', (() => { const f = new URLSearchParams(good); f.set('csrf', 'x'.repeat(43)); return f; })(), {}],
    ['another session\'s token', (() => { const f = new URLSearchParams(good); f.set('csrf', bCsrf); return f; })(), {}],
    ['another site', good, { origin: 'https://elsewhere.example' }],
    ['an opaque origin (Origin: null, as Chrome sends under no-referrer)', good, { origin: 'null' }],
  ];
  for (const [what, form, headers] of tries) {
    const r = await a.req(`${k.base}/setup/office`, { form, headers });
    assert.equal(r.status, 403, what);
  }
  // a body that is not a form
  const r = await fetch(`${k.base}/setup/office`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: `ao_setup=${a.cookie(k.base, 'ao_setup')}` }, body: JSON.stringify(Object.fromEntries(good)) });
  assert.equal(r.status, 415);
  // the real form, from this site (a browser sends the page's own Origin)
  assert.equal((await a.req(`${k.base}/setup/office`, { form: good, headers: { origin: new URL(k.base).origin } })).status, 303);
}));

test('the office step checks its answers and escapes them', () => withKit(async (k) => {
  const b = await opened(k);
  const base = formOf((await b.req(`${k.base}/setup`)).body, '/setup/office').fields;
  const bad: Array<[Record<string, string | null>, RegExp]> = [
    [{ name: '' }, /Give the office a name/],
    [{ name: 'x'.repeat(61) }, /Give the office a name/],
    [{ timezone: 'Mars/Olympus' }, /not a time zone/],
    [{ days: null }, /at least one work day/],
    [{ start: '18:00', end: '09:00' }, /later end time/],
    [{ start: '25:00' }, /Work hours/],
  ];
  for (const [change, msg] of bad) {
    const f = new URLSearchParams(base);
    f.set('name', 'Northwind Studio');
    for (const [key, v] of Object.entries(change)) { if (v === null) f.delete(key); else f.set(key, v); }
    const r = await b.req(`${k.base}/setup/office`, { form: f });
    assert.equal(r.status, 400, JSON.stringify(change));
    assert.match(r.body, msg);
  }
  const f = new URLSearchParams(base);
  f.set('name', '<img src=x onerror=alert(1)> & Co');
  assert.equal((await b.req(`${k.base}/setup/office`, { form: f })).status, 303);
  const r = await b.req(`${k.base}/setup?step=office`);
  assert.ok(r.body.includes('value="&lt;img src=x onerror=alert(1)&gt; &amp; Co"'));
  assert.ok(!r.body.includes('<img src=x'));
  // the pages allow no script but their own
  assert.match(r.headers.get('content-security-policy')!, /script-src 'nonce-[^']+'/);
  assert.doesNotMatch(r.headers.get('content-security-policy')!, /unsafe-inline/);
}));

test('GitHub\'s answers must carry this setup\'s state', () => withKit(async (k) => {
  const b = await opened(k);
  const gh = await toManifest(k, b);
  // a made-up answer about a new app is not taken (and the code is never sent to GitHub)
  for (const q of ['code=conv123&state=wrong', 'code=conv123', 'state=' + encodeURIComponent(new URL(gh.action).searchParams.get('state')! + 'x') + '&code=conv123']) {
    const r = await b.req(`${k.base}/setup/github/created?${q}`);
    assert.equal(r.status, 400, q);
  }
  assert.ok(!k.fake.calls.some((c) => c.includes('/app-manifests/')), 'no conversion was asked for');
  // the real answer, up to the install link
  const made = await b.req(gh.action, { form: gh.fields });
  const r1 = await b.req(made.location!);
  assert.equal(r1.status, 303);
  const install = new URL(r1.location!);
  assert.equal(install.pathname, '/apps/northwind-studio-agent-office/installations/new');
  // the manifest code works once: GitHub's answer replayed is refused
  const replay = await b.req(made.location!);
  assert.equal(replay.status, 400);
  // an install answer with someone else's state
  let r = await b.req(`${k.base}/setup/github/installed?installation_id=1&setup_action=install&state=nope`);
  assert.equal(r.status, 400);
  // installed on another account (an install started on GitHub itself has no state)
  const appId = [...k.fake.apps.keys()][0];
  k.fake.installations.set(7999, { app: appId, account: 'other-org' });
  r = await b.req(`${k.base}/setup/github/installed?installation_id=7999&setup_action=install`);
  assert.equal(r.status, 400);
  assert.match(r.body, /installed on other-org, not northwind-studio/);
  // an installation of another app cannot be claimed
  k.fake.installations.set(7998, { app: 4242, account: k.fake.org });
  r = await b.req(`${k.base}/setup/github/installed?installation_id=7998&setup_action=install`);
  assert.equal(r.status, 502);
  // waiting for an organization owner (the request flow itself: the next test)
  r = await b.req(`${k.base}/setup/github/installed?setup_action=request`);
  assert.equal(r.status, 202);
  assert.match(r.body, /Waiting for an owner/);
  // the real install goes through (from the newest install link: each one shown replaces the one before)
  const latest = /href="([^"]+\/installations\/new\?state=[^"]+)"/.exec(r.body)![1];
  const w = await b.follow(latest);
  assert.equal(w.res.status, 200);
  assert.match(w.res.body, /Who is in the office\?/);
}));

test('the admin must sign in as a member, with this setup\'s state', () => withKit(async (k) => {
  const b = await opened(k);
  const gh = await toManifest(k, b);
  const w = await b.follow(gh.action, { form: gh.fields });
  assert.equal((await b.req(`${k.base}/setup/people`, { form: formOf(w.res.body, '/setup/people').fields })).status, 303);
  const signin = async (): Promise<{ status: number; body: string }> => {
    const page = await b.req(`${k.base}/setup`);
    const x = await b.follow(`${k.base}/setup/signin`, { form: formOf(page.body, '/setup/signin').fields });
    return x.res;
  };
  k.fake.signedIn = 'outsider';
  let r = await signin();
  assert.equal(r.status, 403);
  assert.match(r.body, /GitHub signed you in as outsider\. outsider is not a member of northwind-studio\. To use another GitHub account, sign out on github\.com/);
  assert.ok(lines.some((l) => l.includes('the sign-in was refused: not a member') && l.includes('"login":"outsider"')));
  k.fake.deny = true;
  r = await signin();
  assert.equal(r.status, 400);
  assert.match(r.body, /cancelled/);
  k.fake.deny = false;
  r = await b.req(`${k.base}/setup/github/signed-in?code=u123&state=made-up`);
  assert.equal(r.status, 400);
  assert.equal(existsSync(join(k.dataDir, 'office.yaml')), false);
  assert.equal(k.setup!.done, false);
  k.fake.signedIn = 'ada-park';
  r = await signin();
  assert.equal(r.status, 200);
  assert.equal(k.setup!.done, true);
}));

test('a restart in the middle keeps the answers; the code is new and the sessions opened before end', async () => {
  const k = await setupKit();
  try {
    const code = k.setup!.code;
    const b = await opened(k);
    await toManifest(k, b);
    // the same data folder, a new server process
    const again = createSetup({ dataDir: k.dataDir, githubWeb: k.fake.web, githubApi: k.fake.api, onDone: () => {} });
    assert.notEqual(again.code, code);
    assert.match(again.code, /^[BCDFGHJKLMNPQRSTVWXZ2-9]{4}-[BCDFGHJKLMNPQRSTVWXZ2-9]{4}$/);
    const srv = await serve(again.app, { port: 0, host: '127.0.0.1' });
    try {
      const old = { cookie: `ao_setup=${b.cookie(k.base, 'ao_setup')}` };
      let r = await new Browser().req(`${srv.url}/setup`, { headers: old });
      assert.match(r.body, /Setup code/, 'the old session ended');
      assert.match(r.body, /The setup in this browser has ended: the server restarted/, 'and the page says why');
      assert.match(r.body, /Your answers so far are kept/);
      r = await new Browser().req(`${srv.url}/setup?code=${code}`);
      assert.equal(r.status, 403, 'the old code is dead');
      assert.match(r.body, /This setup link is from an earlier start of the server/, 'and says it is old, not wrong');
      assert.ok(lines.some((l) => l.includes('a setup link from an earlier start was used')));
      // GitHub's answer reaches a browser whose setup ended: the page says so (not "not right")
      r = await new Browser().req(`${srv.url}/setup/github/created?code=conv1&state=x`, { headers: old });
      assert.equal(r.status, 403);
      assert.match(r.body, /has ended/);
      // a form from the old page
      r = await new Browser().req(`${srv.url}/setup/office`, { form: { csrf: 'x', name: 'x' }, headers: old });
      assert.equal(r.status, 403);
      assert.match(r.body, /has ended/);
      const b2 = new Browser();
      assert.equal((await b2.req(`${srv.url}/setup?code=${encodeURIComponent(again.code.toLowerCase())}`)).status, 303);
      r = await b2.req(`${srv.url}/setup`);
      assert.equal(r.status, 200);
      assert.match(r.body, /Connect GitHub/);
      assert.match(r.body, /value="northwind-studio"/, 'the answers are kept');
    } finally { await srv.close(); }
    assert.equal(statSync(join(k.dataDir, 'secrets', 'setup.json')).mode & 0o777, 0o600);
  } finally { await k.close(); }
});

test('set up again with the app\'s keys kept: the GitHub step goes on from the kept app', async () => {
  const PUBLIC = 'https://office.example.test';
  const k = await setupKit({ publicUrl: PUBLIC });
  try {
    await walkSetup(k);
    // the operator removes office.yaml and keeps the data folder's secrets/, as the README says
    rmSync(join(k.dataDir, 'office.yaml'));
    const apps = k.fake.apps.size;
    const again = createSetup({ dataDir: k.dataDir, publicUrl: PUBLIC, githubWeb: k.fake.web, githubApi: k.fake.api, onDone: () => {} });
    const srv = await serve(again.app, { port: 0, host: '127.0.0.1' });
    try {
      const b = new Browser();
      b.hosts.set(PUBLIC, srv.url);
      assert.equal((await b.req(`${PUBLIC}/setup?code=${again.code}`)).status, 303);
      let f = formOf((await b.req(`${PUBLIC}/setup`)).body, '/setup/office').fields;
      f.set('name', 'Northwind Studio');
      assert.equal((await b.req(`${PUBLIC}/setup/office`, { form: f })).status, 303);
      // the kept app is installed already: the office step leads straight to the people
      let r = await b.req(`${PUBLIC}/setup`);
      assert.match(r.body, /Who is in the office\?/);
      r = await b.req(`${PUBLIC}/setup?step=github`);
      assert.match(r.body, /GitHub is connected/);
      assert.match(r.body, /northwind-studio/);
      // an old tab that posts the GitHub form again goes back to this step (no dead end)
      const csrf = csrfOf(r.body);
      r = await b.req(`${PUBLIC}/setup/github`, { form: { csrf, account: 'northwind-studio', account_type: 'org' } });
      assert.deepEqual([r.status, r.location], [303, '/setup?step=github']);
      r = await b.req(`${PUBLIC}/setup`);
      assert.match(r.body, /Who is in the office\?/);
      assert.equal((await b.req(`${PUBLIC}/setup/people`, { form: formOf(r.body, '/setup/people').fields })).status, 303);
      r = await b.req(`${PUBLIC}/setup`);
      const w = await b.follow(`${PUBLIC}/setup/signin`, { form: formOf(r.body, '/setup/signin').fields });
      assert.match(w.res.body, /Your office is ready/);
      assert.equal(again.done, true);
      assert.equal(k.fake.apps.size, apps, 'no second app on GitHub');
    } finally { await srv.close(); }
  } finally { await k.close(); }
});

test('set up again at another address with the kept app: the GitHub step says where GitHub sends people; start over makes a new app', async () => {
  const k = await setupKit();
  try {
    await walkSetup(k);
    rmSync(join(k.dataDir, 'office.yaml'));
    const again = createSetup({ dataDir: k.dataDir, githubWeb: k.fake.web, githubApi: k.fake.api, onDone: () => {} });
    const srv = await serve(again.app, { port: 0, host: '127.0.0.1' }); // another port: another address
    try {
      const b = new Browser();
      assert.equal((await b.req(`${srv.url}/setup?code=${again.code}`)).status, 303);
      const f = formOf((await b.req(`${srv.url}/setup`)).body, '/setup/office').fields;
      f.set('name', 'Northwind Studio');
      assert.equal((await b.req(`${srv.url}/setup/office`, { form: f })).status, 303);
      let r = await b.req(`${srv.url}/setup`);
      assert.match(r.body, /GitHub is connected/);
      assert.ok(r.body.includes(`This app was made for <b>${k.base}</b>`), 'it says where GitHub sends people');
      assert.doesNotMatch(r.body, /Next: people/);
      r = await b.req(`${srv.url}/setup?step=people`);
      assert.match(r.body, /GitHub is connected/, 'not past it');
      r = await b.req(`${srv.url}/setup/github/reset`, { form: formOf(r.body, '/setup/github/reset').fields });
      assert.equal(r.status, 303);
      r = await b.req(`${srv.url}/setup`);
      assert.match(r.body, /Connect GitHub/);
      assert.doesNotMatch(r.body, /This app was made for/);
    } finally { await srv.close(); }
  } finally { await k.close(); }
});

test('start over removes the app\'s keys', () => withKit(async (k) => {
  const b = await opened(k);
  const gh = await toManifest(k, b);
  await b.follow(gh.action, { form: gh.fields });
  assert.ok(existsSync(join(k.dataDir, 'secrets', 'github-app.json')));
  const page = await b.req(`${k.base}/setup?step=github`);
  assert.match(page.body, /GitHub is connected/);
  const r = await b.req(`${k.base}/setup/github/reset`, { form: formOf(page.body, '/setup/github/reset').fields });
  assert.equal(r.status, 303);
  assert.equal(existsSync(join(k.dataDir, 'secrets', 'github-app.json')), false);
  assert.match((await b.req(`${k.base}/setup`)).body, /Connect GitHub/);
}));

test('a personal account: the app on the account, only its owner signs in (by the account\'s id)', () => withKit(async (k) => {
  const walked = await walkSetup(k, { type: 'user', account: 'ada-park' });
  assert.equal(new URL(walked.trail[0]).pathname, '/settings/apps/new');
  assert.deepEqual(walked.manifest.default_permissions, { metadata: 'read', pull_requests: 'read', issues: 'read' });
  const cfg = loadConfig(join(k.dataDir, 'office.yaml'));
  assert.deepEqual(cfg.auth.github, { account: 'ada-park', account_type: 'user', account_id: 101 });
  assert.deepEqual(cfg.people.map((p) => [p.id, p.identities?.github_id]), [['ada-park', '101']]);
  assert.deepEqual(cfg.sources[0].options, { app: true, org: 'ada-park', api_url: k.fake.api });
  const app = new Browser();
  k.fake.signedIn = 'ben-ito';
  const { back } = await authorize(app, k.base, { challenge: pkce().challenge });
  assert.equal(back.searchParams.get('error'), 'access_denied');
  k.fake.signedIn = 'ada-park';
  assert.equal((await signIn(app, k.base)).status, 200);
  // the owner renames the account, and a stranger takes the old login: the owner is still let in, the stranger not
  k.fake.rename('ada-park', 'ada-new');
  k.fake.users.push({ login: 'ada-park', id: 999, name: 'Stranger' });
  const { back: b2 } = await authorize(new Browser(), k.base, { challenge: pkce().challenge });
  assert.equal(b2.searchParams.get('error'), 'access_denied');
  k.fake.signedIn = 'ada-new';
  const t = await signIn(new Browser(), k.base);
  assert.equal(t.status, 200);
  assert.equal(JSON.parse((await new Browser().req(`${k.base}/v0/feed`, { headers: { authorization: 'Bearer ' + t.body.access_token } })).body).viewer.person, 'ada-park');
  k.fake.signedIn = 'ada-park';
}));

test('once office.yaml is written, the setup app answers nothing but 410', () => withKit(async (k) => {
  await walkSetup(k);
  const srv = await serve(k.setup!.app, { port: 0, host: '127.0.0.1' });
  try {
    const b = new Browser();
    for (const p of ['/setup', `/setup?code=${k.setup!.code}`, '/setup/github/created?code=a&state=b', '/']) assert.equal((await b.req(srv.url + p)).status, 410, p);
    assert.equal((await b.req(`${srv.url}/setup/code`, { form: { code: k.setup!.code } })).status, 410);
    assert.equal(JSON.parse((await b.req(`${srv.url}/healthz`)).body).setup, false);
  } finally { await srv.close(); }
  assert.equal(existsSync(join(k.dataDir, 'secrets', 'setup.json')), false);
  assert.match(readFileSync(join(k.dataDir, 'office.yaml'), 'utf8'), /^# Written by the Agent Office setup page/);
}));

test('officeId and officeDoc', () => {
  assert.equal(officeId('Northwind Studio'), 'northwind-studio');
  assert.equal(officeId('  Café Ünïcode!! '), 'cafe-unicode');
  assert.equal(officeId('!!!'), 'office');
  assert.equal(officeId('a'.repeat(39) + ' b'), 'a'.repeat(39));
  const st = {
    v: 1 as const, code: 'X', csrf_key: 'k', sessions: [],
    office: { name: 'Harbor Lab', timezone: 'UTC', days: ['mon'], start: '10:00', end: '16:00' },
    github: { account: 'harbor', account_type: 'org' as const },
    people: [{ login: 'Zed-Bot', name: 'Zed', kind: 'agent' as const, cast: 'default:bot-sky' }],
  };
  // the admin was left out, or picked as an agent: they come in as a person, first
  const doc = officeDoc(st, { login: 'Mia', id: 1, name: null, avatar_url: null }, 'https://office.example.test', { api: 'https://api.github.com', hooks: true, webhookSecret: true });
  assert.deepEqual((doc.people as Array<{ id: string; kind: string; name: string }>).map((p) => [p.id, p.kind, p.name]), [['mia', 'human', 'Mia'], ['zed-bot', 'agent', 'Zed']]);
  // the GitHub account's id with the login (a bot added by its login has none yet)
  assert.deepEqual((doc.people as Array<{ identities: unknown }>).map((p) => p.identities), [{ github: 'Mia', github_id: '1' }, { github: 'Zed-Bot' }]);
  assert.deepEqual(doc.auth, { type: 'github', github: { account: 'harbor', account_type: 'org' } });
  const docIds = officeDoc({ ...st, github: { ...st.github, account_id: 77 }, add_members: false, people: [{ login: 'mia-old', id: 1, name: 'Mia', kind: 'human', cast: 'default:bot-sky' }] }, { login: 'Mia', id: 1, name: null, avatar_url: null }, 'https://office.example.test', { api: 'https://api.github.com', hooks: true, webhookSecret: true });
  assert.deepEqual(docIds.auth, { type: 'github', github: { account: 'harbor', account_type: 'org', account_id: 77, add_members: false } });
  assert.deepEqual((docIds.people as Array<{ identities: unknown }>).map((p) => p.identities), [{ github: 'Mia', github_id: '1' }], 'matched by id: its login now');
  assert.deepEqual(doc.admins, ['mia']);
  assert.deepEqual((doc.sources as Array<Record<string, unknown>>)[0], { id: 'github', type: 'github', poll_seconds: 600, options: { app: true, org: 'harbor' } });
  const doc2 = officeDoc({ ...st, people: [{ login: 'zed-bot', name: 'Zed', kind: 'agent', cast: 'default:bot-sky' }] }, { login: 'ZED-BOT', id: 2, name: 'Zed', avatar_url: null }, 'http://localhost:8080', { api: 'https://ghe.example.test/api/v3', hooks: false, webhookSecret: false });
  assert.deepEqual((doc2.people as Array<{ kind: string }>).map((p) => p.kind), ['human']);
  assert.deepEqual((doc2.sources as Array<{ poll_seconds: number; options: unknown }>)[0].options, { app: true, org: 'harbor', api_url: 'https://ghe.example.test/api/v3' });
  assert.equal((doc2.sources as Array<{ poll_seconds: number }>)[0].poll_seconds, 120);
  assert.deepEqual(doc2.server, { public_url: 'http://localhost:8080' });
  const doc3 = officeDoc(st, { login: 'Mia', id: 1, name: null, avatar_url: null }, 'https://office.example.test', { api: 'https://api.github.com', hooks: true, webhookSecret: true, proxy: { trust_proxy: true }, downloadUrl: 'https://downloads.example.com/x' });
  assert.deepEqual(doc3.server, { public_url: 'https://office.example.test', trust_proxy: true, download_url: 'https://downloads.example.com/x' });
  // where the proxy puts the caller's address goes with it (and only with trust_proxy)
  const behind = (proxy: Record<string, unknown>): unknown => officeDoc(st, { login: 'Mia', id: 1, name: null, avatar_url: null }, 'https://office.example.test', { api: 'https://api.github.com', hooks: true, webhookSecret: true, proxy }).server;
  assert.deepEqual(behind({ trust_proxy: true, client_ip_header: 'Fly-Client-IP' }), { public_url: 'https://office.example.test', trust_proxy: true, client_ip_header: 'Fly-Client-IP' });
  assert.deepEqual(behind({ trust_proxy: true, proxy_hops: 2 }), { public_url: 'https://office.example.test', trust_proxy: true, proxy_hops: 2 });
  assert.deepEqual(behind({ trust_proxy: false, client_ip_header: 'Fly-Client-IP' }), { public_url: 'https://office.example.test' });
});

test('an organization owner must approve the app: the setup waits, says how to ask, and Check again goes on once they have', () => withKit(async (k) => {
  const b = await opened(k);
  const gh = await toManifest(k, b);
  k.fake.needsApproval = true;
  // made, then GitHub sends the install request to the owners (setup_action=request, no installation)
  let w = await b.follow(gh.action, { form: gh.fields });
  assert.equal(w.res.status, 202);
  assert.match(w.res.body, /Waiting for an owner/);
  assert.match(w.res.body, /Please approve the GitHub App northwind-studio Agent Office for northwind-studio\. GitHub sent you an email about it/);
  assert.ok(lines.some((l) => l.includes('the install waits for an owner')));
  // the page again later (a reload, or back in this browser): still waiting
  let r = await b.req(`${k.base}/setup`);
  assert.match(r.body, /Waiting for an owner/);
  // Check again before the owner approved: not yet, and where they approve it
  r = await b.req(`${k.base}/setup/github/check`, { form: formOf(r.body, '/setup/github/check').fields });
  assert.equal(r.status, 200);
  assert.match(r.body, /The app is not installed on northwind-studio yet\. If you asked an owner, they approve it on GitHub/);
  // GitHub back without an installation id (it documents only that parameter): nothing to take; install or check
  r = await b.req(`${k.base}/setup/github/installed?state=${new URL(r.body.match(/href="([^"]*installations\/new[^"]*)"/)![1].replace(/&amp;/g, '&')).searchParams.get('state')}`);
  assert.equal(r.status, 200);
  assert.match(r.body, /GitHub sent you back without an installation on northwind-studio\. Press Install on GitHub\. If GitHub&#39;s button said Request/);
  assert.ok(lines.some((l) => l.includes('GitHub sent the browser back without an installation')));
  // the owner approves on GitHub; GitHub sends the owner's browser to the setup page: no setup there, a thank-you
  const id = k.fake.approve();
  const owner = await new Browser().req(`${k.base}/setup/github/installed?installation_id=${id}&setup_action=install`);
  assert.equal(owner.status, 403);
  assert.match(owner.body, /If you approved the app for a teammate: thank you, it is installed/);
  assert.ok(lines.some((l) => l.includes('GitHub sent a browser back, but it has no open setup')));
  // Check again: found, with the app's own key, and the people come next
  r = await b.req(`${k.base}/setup`);
  w = await b.follow(`${k.base}/setup/github/check`, { form: formOf(r.body, '/setup/github/check').fields });
  assert.match(w.res.body, /Who is in the office\?/);
  const rec = JSON.parse(readFileSync(join(k.dataDir, 'secrets', 'github-app.json'), 'utf8'));
  assert.deepEqual([rec.installation_id, rec.account_id], [id, k.fake.orgId]);
  // Check again needs this session's form token, as every form does
  assert.equal((await b.req(`${k.base}/setup/github/check`, { form: { csrf: 'x' } })).status, 403);
}));

test('the GitHub step checks the name on GitHub: no such account, a personal account picked as an organization, and the other way round', () => withKit(async (k) => {
  const b = await opened(k);
  let r = await b.req(`${k.base}/setup`);
  const f = formOf(r.body, '/setup/office').fields;
  f.set('name', 'Northwind Studio');
  await b.req(`${k.base}/setup/office`, { form: f });
  const post = async (account: string, type: string): ReturnType<Browser['req']> => {
    const page = await b.req(`${k.base}/setup?step=github`);
    const g = formOf(page.body, '/setup/github').fields;
    g.set('account', account);
    g.set('account_type', type);
    return b.req(`${k.base}/setup/github`, { form: g });
  };
  r = await post('no-such-team', 'org');
  assert.equal(r.status, 400);
  assert.match(r.body, /GitHub has no account named no-such-team/);
  r = await post('ada-park', 'org');
  assert.equal(r.status, 400);
  assert.match(r.body, /ada-park is a personal account on GitHub, not an organization/);
  assert.match(r.body, /value="user" checked/, 'personal account is picked now');
  // a page that answers a form keeps its step's own address in the history: Back from GitHub shows the step again
  // (not "Confirm Form Resubmission"), and a reload sends nothing again
  assert.match(r.body, /history\.replaceState\(null, '', '\/setup\?step=github'\)/);
  r = await post('northwind-studio', 'user');
  assert.equal(r.status, 400);
  assert.match(r.body, /northwind-studio is an organization/);
  assert.match(r.body, /value="org" checked/);
  // the name as typed in another case, or as a GitHub address: GitHub's spelling goes on
  r = await post('https://github.com/Northwind-Studio', 'org');
  assert.equal(r.status, 200);
  const m = formOf(r.body, /\/settings\/apps\/new\?state=/);
  assert.equal(new URL(m.action).pathname, '/organizations/northwind-studio/settings/apps/new');
  assert.equal(JSON.parse(m.fields.get('manifest')!).name, 'northwind-studio Agent Office');
  // the "Over to GitHub" page goes to GitHub by itself, but not when the browser comes back to it (Back from GitHub)
  assert.match(r.body, /nav\.type !== 'back_forward'/);
  assert.ok(r.body.indexOf("history.replaceState(null, '', '/setup?step=github')") < r.body.indexOf("document.getElementById('gh').submit()"), 'its address is the step before it goes');
  assert.match(r.body, /href="\/setup\?step=github">Back to the GitHub step/);
  // GitHub gives no answer about the name (its limit for calls without a token): the step goes on without the check
  k.fake.publicDown = true;
  try { r = await post('no-such-team', 'org'); } finally { k.fake.publicDown = false; }
  assert.equal(r.status, 200);
  assert.match(r.body, /Over to GitHub/);
}));

test('GitHub made the app but its keys did not come: the page says so with what to do; Try again works, and a next app gets a number in its name', () => withKit(async (k) => {
  const b = await opened(k);
  const gh = await toManifest(k, b);
  k.fake.failConversion = true;
  let w = await b.follow(gh.action, { form: gh.fields });
  assert.equal(w.res.status, 502);
  assert.match(w.res.body, /GitHub made the app, but its keys did not reach this server/);
  assert.ok(w.res.body.includes(`href="${k.fake.web}/organizations/northwind-studio/settings/apps"`), 'a link to the app list on GitHub');
  assert.ok(lines.some((l) => l.includes('GitHub made the app but did not hand over its keys')));
  // GitHub's one-time code and the setup's state stay on the server: Try again is a form with this session's token
  const back = new URL(w.trail.at(-1)!);
  assert.equal(back.pathname, '/setup/github/created');
  const [code, state] = [back.searchParams.get('code')!, back.searchParams.get('state')!];
  assert.ok(code.length > 3 && state.length > 3);
  assert.ok(!w.res.body.includes(code) && !w.res.body.includes(state), 'neither is in the page');
  const again = formOf(w.res.body, '/setup/github/created');
  assert.deepEqual([...again.fields.keys()], ['csrf']);
  assert.equal((await b.req(`${k.base}/setup/github/created`, { form: { csrf: 'x' } })).status, 403, 'only with the token');
  // tried again, and it fails again: the same page, the code still kept
  w = await b.follow(`${k.base}/setup/github/created`, { form: again.fields });
  assert.equal(w.res.status, 502);
  assert.ok(!w.res.body.includes(code));
  k.fake.failConversion = false;
  w = await b.follow(`${k.base}/setup/github/created`, { form: formOf(w.res.body, '/setup/github/created').fields });
  assert.match(w.res.body, /Who is in the office\?/, 'the same answer from GitHub, tried again');
  // the code worked: a form sent again tries nothing
  const old = await b.req(`${k.base}/setup/github/created`, { form: again.fields });
  assert.equal(old.status, 400);
  assert.match(old.body, /That answer is not for this setup/);
  // start over: the first app stays on GitHub, so the next one is named apart from it
  let r = await b.req(`${k.base}/setup?step=github`);
  r = await b.req(`${k.base}/setup/github/reset`, { form: formOf(r.body, '/setup/github/reset').fields });
  r = await b.req(`${k.base}/setup`);
  const g = formOf(r.body, '/setup/github').fields;
  g.set('account', k.fake.org);
  r = await b.req(`${k.base}/setup/github`, { form: g });
  assert.equal(JSON.parse(formOf(r.body, /\/settings\/apps\/new\?state=/).fields.get('manifest')!).name, 'northwind-studio Agent Office 2');
}));

test('a personal account: the app is made on the account signed in to GitHub, whatever name was typed', () => withKit(async (k) => {
  k.fake.signedIn = 'ben-ito';
  try {
    const walked = await walkSetup(k, { type: 'user', account: 'ada-park' });
    assert.equal(new URL(walked.trail[0]).pathname, '/settings/apps/new');
    const cfg = loadConfig(join(k.dataDir, 'office.yaml'));
    assert.deepEqual(cfg.auth.github, { account: 'ben-ito', account_type: 'user', account_id: 102 });
    assert.ok(lines.some((l) => l.includes('the app is on the account signed in to GitHub') && l.includes('"typed":"ada-park"')));
  } finally { k.fake.signedIn = 'ada-park'; }
}));

test('a wrong code says how to find the right one; the setup page says where the link is on each platform', () => withKit(async (k) => {
  const r = await new Browser().req(`${k.base}/setup?code=WRNG-CDXX`);
  assert.match(r.body, /Check it against the newest setup link in the server&#39;s log/);
  assert.match(r.body, /Where is the setup link\?/);
  for (const where of ['Render', 'Fly.io', 'Railway', 'Docker Compose', 'docker compose logs office']) assert.ok(r.body.includes(where), where);
  // a browser with no setup open, on a step: what to do
  const n = await new Browser().req(`${k.base}/setup/people`, { form: { csrf: 'x' } });
  assert.equal(n.status, 403);
  assert.match(n.body, /This browser has no setup open/);
  // GitHub's answer in a browser without the setup
  const g = await new Browser().req(`${k.base}/setup/github/signed-in?code=u1&state=x`);
  assert.equal(g.status, 403);
  assert.match(g.body, /GitHub sent you back here, but the setup is not open in this browser/);
  assert.equal(k.fake.calls.length, 0, 'nothing reached GitHub');
}));

test('the server\'s check of its public address: /setup/ping answers only with this start\'s token, and not once set up', () => withKit(async (k) => {
  const b = new Browser();
  assert.equal(k.setup!.opened, false);
  assert.equal(k.setup!.pings, 0);
  assert.equal((await b.req(`${k.base}/setup/ping?t=${k.setup!.ping}`)).status, 200);
  for (const t of ['', 'x', k.setup!.ping + 'x']) assert.equal((await b.req(`${k.base}/setup/ping?t=${t}`)).status, 404, t);
  assert.equal(k.setup!.pings, 1, 'it counts the checks with its token');
  // the check itself (reach.ts): OK, as this server saw it
  assert.deepEqual(await reachOnce(k.base, k.setup!.ping, () => k.setup!.pings), { kind: 'ok' });
  await walkSetup(k);
  assert.equal(k.setup!.opened, true);
  assert.equal((await b.req(`${k.base}/setup/ping?t=${k.setup!.ping}`)).status, 410);
}));

/** A setup page's address check, run as a browser at `origin` runs it: true when the page shows its "wrong address" note. */
function wrongAddress(html: string, origin: string): boolean {
  const script = /<script nonce="[^"]+">([\s\S]*?)<\/script>/.exec(html)![1];
  const els: Record<string, { hidden: boolean; textContent: string }> = { where: { hidden: true, textContent: '' }, here: { hidden: true, textContent: '' } };
  new Function('document', 'location', 'history', script)({ getElementById: (id: string) => els[id] }, { origin, pathname: '/setup', search: '' }, { replaceState: () => {} });
  return !els.where.hidden;
}

test('the "wrong address" note compares addresses as the browser writes them: a capital letter or :443 is the same address', async () => {
  for (const [publicUrl, origin] of [['http://LOCALHOST:8080', 'http://localhost:8080'], ['https://Office.Example.test', 'https://office.example.test'], ['https://office.example.test:443', 'https://office.example.test']]) {
    const k = await setupKit({ publicUrl });
    try {
      const r = await k.browser.req(`${origin}/setup`);
      assert.equal(r.status, 200, publicUrl);
      assert.equal(wrongAddress(r.body, origin), false, `${publicUrl}: the browser is at ${origin}`);
      assert.equal(wrongAddress(r.body, 'https://elsewhere.example.test'), true, `${publicUrl}: another address`);
    } finally { await k.close(); }
  }
});

test('GitHub sends many browsers back that have no setup open: each page says why, the log only a few times a minute', () => withKit(async (k) => {
  const said = (): number => lines.filter((l) => l.includes('GitHub sent a browser back, but it has no open setup')).length;
  const before = said();
  for (let i = 1; i <= 40; i++) {
    const r = await new Browser().req(`${k.base}/setup/github/installed?installation_id=${i}&setup_action=install`);
    assert.equal(r.status, 403);
    assert.match(r.body, /GitHub sent you back here, but the setup is not open in this browser/);
  }
  const n = said() - before;
  assert.ok(n >= 1 && n <= 5, `${n} log lines for 40 pages`);
}));

test('the setup pages say when the browser is not at the address GitHub sends people back to', async () => {
  const PUBLIC = 'https://office.example.test';
  const k = await setupKit({ publicUrl: PUBLIC });
  try {
    // the page carries the address GitHub sends people back to; the browser compares it with its own
    const r = await k.browser.req(`${PUBLIC}/setup`);
    assert.ok(r.body.includes(`const want = "${PUBLIC}"`));
    assert.match(r.body, /id="where" hidden/);
    assert.match(r.body, /GitHub sends you back to <b>https:\/\/office\.example\.test<\/b>/);
  } finally { await k.close(); }
});
