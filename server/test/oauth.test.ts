// The office as the apps' OpenID Connect provider (oauth.ts): return addresses, the authorize checks (no open
// redirect), the GitHub callback bound to its browser (a signed cookie), codes and refresh tokens over time (a retry
// within a minute), forged or stale access tokens, revocation, people tied to their GitHub account's id (renames),
// membership over time, sign-in with a code (approve or deny, the off switch, open codes per caller), an admin
// ending someone's sign-ins, rate limits and the signing key.
import { test, describe, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SignJWT, calculateJwkThumbprint } from 'jose';
import WebSocket from 'ws';
import { appOffice, authorize, token, signIn, feed, pkce, CLIENT, LOOP, DEVICE_GRANT, type Kit } from './onboarding-kit.ts';
import { Browser, formOf, type Res } from './browser.ts';
import { redirectAllowed, normalizeUserCode, Issuer } from '../src/oauth.ts';
import { sha256 } from '../src/web.ts';

const MIN = 60_000, DAY = 86_400_000;
const authorizeUrl = (base: string, q: Record<string, string>): string => `${base}/oauth/authorize?${new URLSearchParams({
  response_type: 'code', client_id: CLIENT, redirect_uri: LOOP, scope: 'openid profile offline_access', state: 'st-1', nonce: 'n-1',
  code_challenge: pkce().challenge, code_challenge_method: 'S256', ...q,
})}`;
/** Moves the clock (Date only) for the length of fn. */
async function at<T>(fn: (tick: (ms: number) => void) => Promise<T>): Promise<T> {
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  try { return await fn((ms) => mock.timers.tick(ms)); } finally { mock.timers.reset(); }
}

test('return addresses: a loopback /callback on any port, or the office\'s admin page, exactly', () => {
  const base = 'https://office.example.test';
  for (const ok of ['http://127.0.0.1:5555/callback', 'http://127.0.0.1:1/callback', 'http://[::1]:61000/callback', `${base}/admin`]) assert.equal(redirectAllowed(ok, base), true, ok);
  for (const bad of [
    '', 'http://127.0.0.1/callback', 'http://127.0.0.1:80/callback', 'http://localhost:5555/callback', 'https://127.0.0.1:5555/callback',
    'http://127.0.0.1:5555/callback/', 'http://127.0.0.1:5555/callback?x=1', 'http://127.0.0.1:5555/callback#x', 'http://127.0.0.1:5555/other',
    'http://127.0.0.1.evil.example:5555/callback', 'http://user@127.0.0.1:5555/callback', 'http://127.0.0.1:05555/callback',
    'HTTP://127.0.0.1:5555/callback', 'http://2130706433:5555/callback', 'http://0x7f.1:5555/callback', `${base}/admin/`, `${base}/admin?x=1`,
    `${base}/adminx`, 'http://office.example.test/admin', 'javascript:alert(1)//127.0.0.1:5555/callback',
  ]) assert.equal(redirectAllowed(bad, base), false, bad);
});

test('codes as people type them', () => {
  assert.equal(normalizeUserCode('bcdf-ghjk'), 'BCDFGHJK');
  assert.equal(normalizeUserCode(' BCDF GHJK '), 'BCDFGHJK');
  for (const bad of ['BCDF-GHJ', 'BCDF-GHJA', 'BCDF-GHJ1', 'BCDF-GHJKL', '', 'BCDF_GHJK']) assert.equal(normalizeUserCode(bad), '', bad);
});

describe('sign-in checks', () => {
  let k: Kit;
  before(async () => { k = await appOffice(); });
  after(async () => { await k.close(); });

  test('an unknown app or return address stays on the office\'s page (no open redirect)', async () => {
    const b = new Browser();
    const odd: Array<Record<string, string>> = [{ client_id: 'other-app' }, { redirect_uri: 'https://evil.example/callback' }, { redirect_uri: 'http://localhost:5555/callback' }];
    for (const q of odd) {
      const r = await b.req(authorizeUrl(k.base, q));
      assert.equal(r.status, 400, JSON.stringify(q));
      assert.equal(r.location, null);
    }
    // a parameter given twice counts as missing
    const twice = authorizeUrl(k.base, {}) + '&redirect_uri=' + encodeURIComponent('https://evil.example/callback');
    assert.deepEqual([(await b.req(twice)).status, (await b.req(twice)).location], [400, null]);
  });

  test('other mistakes go back to the app with the error, its state and the issuer', async () => {
    const b = new Browser();
    const cases: Array<[Record<string, string>, string]> = [
      [{ response_type: 'token' }, 'unsupported_response_type'],
      [{ code_challenge: '' }, 'invalid_request'],
      [{ code_challenge_method: 'plain' }, 'invalid_request'],
      [{ code_challenge: 'a'.repeat(42) }, 'invalid_request'],
      [{ state: '' }, 'invalid_request'],
      [{ state: 's'.repeat(513) }, 'invalid_request'],
      [{ nonce: 'n'.repeat(513) }, 'invalid_request'],
      [{ scope: 'profile offline_access' }, 'invalid_scope'],
    ];
    for (const [q, error] of cases) {
      const r = await b.req(authorizeUrl(k.base, q));
      assert.equal(r.status, 302, JSON.stringify(q));
      const u = new URL(r.location!);
      assert.equal(`${u.origin}${u.pathname}`, LOOP);
      assert.equal(u.searchParams.get('error'), error, JSON.stringify(q));
      assert.equal(u.searchParams.get('iss'), k.base);
      assert.equal(u.searchParams.get('state'), q.state === undefined ? 'st-1' : q.state || null);
      assert.equal(u.searchParams.get('code'), null);
    }
  });

  test('GitHub\'s answer must come back to the browser that left, once', async () => {
    const b = new Browser();
    const r = await b.req(authorizeUrl(k.base, {}));
    assert.equal(r.status, 302);
    const cookie = r.headers.get('set-cookie')!;
    // the waiting sign-in is in the browser, in a cookie signed with the office's key: the office keeps no table of them
    assert.match(cookie, /^ao_s=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+; .*Path=\/oauth\/github\/callback/);
    assert.ok(cookie.includes('HttpOnly') && cookie.includes('SameSite=Lax'));
    // GitHub answers; another browser brings the answer in
    const gh = await fetch(r.location!, { redirect: 'manual' });
    const callback = gh.headers.get('location')!;
    const other = await new Browser().req(callback);
    assert.equal(other.status, 400);
    assert.match(other.body, /started in another browser/);
    // a changed cookie, or another sign-in's cookie under this one's name, is no sign-in
    const name = cookie.slice(0, cookie.indexOf('=')), value = b.cookie(k.base, name)!;
    const [h, p, sig] = value.split('.');
    const changed = JSON.parse(Buffer.from(p, 'base64url').toString());
    changed.redirect_uri = 'http://127.0.0.1:6666/callback';
    for (const [what, v] of [['a changed payload', [h, Buffer.from(JSON.stringify(changed)).toString('base64url'), sig].join('.')], ['a changed signature', `${h}.${p}.${sig.slice(0, -3)}AAA`]]) {
      assert.equal((await new Browser().req(callback, { headers: { cookie: `${name}=${v}` } })).status, 400, what);
    }
    const r2 = await new Browser().req(authorizeUrl(k.base, { state: 'st-2' }));
    const otherValue = r2.headers.get('set-cookie')!.split(';')[0].split('=').slice(1).join('=');
    assert.equal((await new Browser().req(callback, { headers: { cookie: `${name}=${otherValue}` } })).status, 400, 'another sign-in\'s cookie');
    // the browser that left: the app gets its code
    const ok = await b.req(callback);
    assert.equal(ok.status, 302);
    assert.ok(new URL(ok.location!).searchParams.get('code'));
    // the same answer again: gone
    const again = await b.req(callback);
    assert.equal(again.status, 400);
    // a made-up state
    assert.equal((await b.req(`${k.base}/oauth/github/callback?code=abc&state=made-up`)).status, 400);
  });

  test('a browser keeps one waiting sign-in: a newer one replaces it (another site cannot pile them up)', async () => {
    const b = new Browser();
    const started = [await b.req(authorizeUrl(k.base, { state: 'st-a', nonce: 'n'.repeat(512) })), await b.req(authorizeUrl(k.base, { state: 'st-b' }))];
    for (const r of started) assert.match(r.headers.get('set-cookie')!, /^ao_s=/);
    const [first, second] = await Promise.all(started.map(async (r) => (await fetch(r.location!, { redirect: 'manual' })).headers.get('location')!));
    const old = await b.req(first);
    assert.equal(old.status, 400);
    assert.match(old.body, /replaced by a newer one/);
    const ok = await b.req(second);
    assert.equal(ok.status, 302, 'the older answer left the newer sign-in alone');
    assert.equal(new URL(ok.location!).searchParams.get('state'), 'st-b');
    assert.ok(new URL(ok.location!).searchParams.get('code'));
  });

  test('a sign-in left at GitHub for 10 minutes, or a code kept for a minute, runs out', async () => {
    await at(async (tick) => {
      const b = new Browser();
      const r = await b.req(authorizeUrl(k.base, {}));
      const gh = await fetch(r.location!, { redirect: 'manual' });
      tick(10 * MIN + 1000);
      assert.equal((await b.req(gh.headers.get('location')!)).status, 400);
      const p = pkce();
      const { back } = await authorize(new Browser(), k.base, { challenge: p.challenge });
      tick(61_000);
      const t = await token(b, k.base, { grant_type: 'authorization_code', code: back.searchParams.get('code')!, redirect_uri: LOOP, code_verifier: p.verifier });
      assert.deepEqual([t.status, t.body.error], [400, 'invalid_grant']);
      assert.match(t.body.error_description, /run out/);
    });
  });

  test('the token endpoint: the app\'s client id, a form, a known grant', async () => {
    const b = new Browser();
    let r = await b.req(`${k.base}/oauth/token`, { form: { client_id: 'other-app', grant_type: 'refresh_token', refresh_token: 'x' } });
    assert.deepEqual([r.status, JSON.parse(r.body).error], [401, 'invalid_client']);
    r = await b.req(`${k.base}/oauth/token`, { form: { client_id: [CLIENT, CLIENT], grant_type: 'refresh_token', refresh_token: 'x' } });
    assert.equal(r.status, 401);
    const j = await fetch(`${k.base}/oauth/token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_id: CLIENT, grant_type: 'refresh_token' }) });
    assert.deepEqual([j.status, ((await j.json()) as { error: string }).error], [400, 'invalid_request']);
    for (const [form, error] of [
      [{ grant_type: 'password', username: 'a', password: 'b' }, 'unsupported_grant_type'],
      [{ grant_type: 'client_credentials' }, 'unsupported_grant_type'],
      [{ grant_type: 'refresh_token', refresh_token: 'not-one' }, 'invalid_grant'],
      [{ grant_type: 'authorization_code', code: 'not-one', redirect_uri: LOOP, code_verifier: pkce().verifier }, 'invalid_grant'],
      [{ grant_type: DEVICE_GRANT, device_code: 'not-one' }, 'invalid_grant'],
    ] as Array<[Record<string, string>, string]>) {
      const t = await token(b, k.base, form);
      assert.deepEqual([t.status, t.body.error], [400, error], JSON.stringify(form));
      assert.equal(t.body.access_token, undefined);
    }
    // answers are never cached
    r = await b.req(`${k.base}/oauth/token`, { form: { client_id: CLIENT, grant_type: 'password' } });
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });

  test('without offline_access there is no refresh token', async () => {
    const p = pkce(), b = new Browser();
    const { back } = await authorize(b, k.base, { challenge: p.challenge, scope: 'openid profile' });
    const t = await token(b, k.base, { grant_type: 'authorization_code', code: back.searchParams.get('code')!, redirect_uri: LOOP, code_verifier: p.verifier });
    assert.equal(t.status, 200);
    assert.equal(t.body.refresh_token, undefined);
    assert.equal(t.body.scope, 'openid profile');
    assert.equal((await feed(b, k.base, t.body.access_token)).status, 200);
  });

  test('forged, borrowed and stale access tokens are refused', async () => {
    const b = new Browser();
    const t = await signIn(b, k.base);
    assert.equal(t.status, 200);
    const good = t.body.access_token as string;
    assert.equal((await feed(b, k.base, good)).status, 200);
    const key = k.office().issuer.keys();
    const now = Math.floor(Date.now() / 1000);
    const make = (o: { claims?: Record<string, unknown>; header?: Record<string, unknown>; iss?: string; aud?: string; sub?: string; exp?: number; signer?: Parameters<SignJWT['sign']>[0] } = {}): Promise<string> =>
      new SignJWT({ scope: 'openid', client_id: CLIENT, login: 'ada-park', ghid: 101, ...(o.claims || {}) }).setProtectedHeader({ alg: 'ES256', kid: key.kid, typ: 'at+jwt', ...(o.header || {}) })
        .setIssuer(o.iss ?? k.base).setSubject(o.sub ?? 'ada-park').setAudience(o.aud ?? 'agent-office').setIssuedAt(now).setExpirationTime(o.exp ?? now + 600).sign(o.signer ?? key.priv);
    // the office's own key makes a token that works: the checks below each change one thing
    assert.equal((await feed(b, k.base, await make())).status, 200);
    const other = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;
    const cases: Array<[string, string, number]> = [
      ['a changed signature', good.slice(0, -4) + (good.endsWith('AAAA') ? 'BBBB' : 'AAAA'), 401],
      ['a changed payload', (() => { const [h, p, s] = good.split('.'); const j = JSON.parse(Buffer.from(p, 'base64url').toString()); j.login = 'ben-ito'; return [h, Buffer.from(JSON.stringify(j)).toString('base64url'), s].join('.'); })(), 401],
      ['another key with the same kid', await make({ signer: other }), 401],
      ['the ID token', t.body.id_token, 401],
      ['another audience', await make({ aud: CLIENT }), 401],
      ['another issuer', await make({ iss: 'https://elsewhere.example' }), 401],
      ['typ JWT', await make({ header: { typ: 'JWT' } }), 401],
      ['run out', await make({ exp: now - 60 }), 401],
      ['alg none', `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'at+jwt' })).toString('base64url')}.${good.split('.')[1]}.`, 401],
      ['someone not in the office', await make({ claims: { login: 'outsider' }, sub: 'outsider' }), 403],
      ['another GitHub account (a login taken after a rename)', await make({ claims: { ghid: 999 } }), 403],
      ['no GitHub account', await make({ claims: { ghid: undefined } }), 403],
      ['not a JWT', 'ghu_abcdef', 401],
    ];
    for (const [what, tok, status] of cases) assert.equal((await feed(b, k.base, tok)).status, status, what);
    // an access token lives 10 minutes (and 30 seconds for clocks)
    await at(async (tick) => {
      tick(10 * MIN + 31_000);
      assert.equal((await feed(b, k.base, good)).status, 401);
    });
  });

  test('revoking a refresh token ends the sign-in; any token gets the same answer', async () => {
    const b = new Browser();
    const t = await signIn(b, k.base);
    let r = await b.req(`${k.base}/oauth/revoke`, { form: { client_id: CLIENT, token: t.body.refresh_token } });
    assert.equal(r.status, 200);
    assert.equal((await token(b, k.base, { grant_type: 'refresh_token', refresh_token: t.body.refresh_token })).status, 400);
    assert.equal((await feed(b, k.base, t.body.access_token)).status, 401);
    r = await b.req(`${k.base}/oauth/revoke`, { form: { client_id: CLIENT, token: 'not-one' } });
    assert.equal(r.status, 200);
    r = await b.req(`${k.base}/oauth/revoke`, { form: { client_id: 'other-app', token: 'x' } });
    assert.equal(r.status, 401);
  });

  test('the device page: unknown codes, and nothing ever filled in from a link', async () => {
    const phone = new Browser();
    for (const code of ['"><script>x</script>', 'BCDF-GHJK']) {
      const r = await phone.req(`${k.base}/oauth/device?user_code=${encodeURIComponent(code)}`);
      assert.equal(r.status, 200);
      assert.equal(formOf(r.body, '/oauth/device').fields.get('user_code'), '', code);
      assert.ok(!r.body.includes('<script>x') && !r.body.includes('BCDF-GHJK'));
    }
    let r = await phone.req(`${k.base}/oauth/device`);
    const form = formOf(r.body, '/oauth/device').fields;
    form.set('user_code', 'BCDF-GHJK');
    r = await phone.req(`${k.base}/oauth/device`, { form });
    assert.equal(r.status, 400);
    assert.match(r.body, /not valid or has run out/);
    // the page's policy lets its form go on to GitHub only
    assert.match(r.headers.get('content-security-policy')!, new RegExp(`form-action 'self' ${k.fake.web.replace(/[.:/]/g, '\\$&')}`));
    r = await phone.req(`${k.base}/oauth/device_authorization`, { form: { client_id: 'other-app' } });
    assert.equal(r.status, 401);
    r = await phone.req(`${k.base}/oauth/device_authorization`, { form: { client_id: CLIENT, scope: 'profile' } });
    assert.deepEqual([r.status, JSON.parse(r.body).error], [400, 'invalid_scope']);
  });

  test('the signing key: in the data folder, its id the RFC 7638 thumbprint, the same after a restart', async () => {
    const jwks = JSON.parse((await new Browser().req(`${k.base}/oauth/jwks`)).body);
    const kid = jwks.keys[0].kid;
    assert.equal(kid, await calculateJwkThumbprint({ kty: 'EC', crv: 'P-256', x: jwks.keys[0].x, y: jwks.keys[0].y }));
    const again = new Issuer(k.office());
    assert.equal(again.keys().kid, kid);
  });
});

describe('membership over time', () => {
  let k: Kit;
  before(async () => { k = await appOffice(); });
  after(async () => { await k.close(); });

  test('someone who leaves the organization loses their sign-in at the next check', async () => {
    const b = new Browser();
    k.fake.signedIn = 'ben-ito';
    const t = await signIn(b, k.base);
    k.fake.signedIn = 'ada-park';
    assert.equal(t.status, 200);
    k.fake.members.delete('ben-ito');
    try {
      await at(async (tick) => {
        // checked at most every 10 minutes
        const r1 = await token(b, k.base, { grant_type: 'refresh_token', refresh_token: t.body.refresh_token });
        assert.equal(r1.status, 200, 'not checked again yet');
        tick(11 * MIN);
        const r2 = await token(b, k.base, { grant_type: 'refresh_token', refresh_token: r1.body.refresh_token });
        assert.deepEqual([r2.status, r2.body.error], [400, 'invalid_grant']);
        assert.match(r2.body.error_description, /no longer a member/);
        assert.equal((await feed(b, k.base, r1.body.access_token)).status, 401);
      });
    } finally { k.fake.members.add('ben-ito'); }
  });

  test('a renamed member keeps their sign-in: the check asks GitHub by the account\'s id', async () => {
    const b = new Browser();
    k.fake.signedIn = 'ben-ito';
    const t = await signIn(b, k.base);
    k.fake.signedIn = 'ada-park';
    k.fake.rename('ben-ito', 'ben-new');
    try {
      await at(async (tick) => {
        tick(11 * MIN);
        const r = await token(b, k.base, { grant_type: 'refresh_token', refresh_token: t.body.refresh_token });
        assert.equal(r.status, 200, JSON.stringify(r.body));
        assert.equal(JSON.parse((await feed(b, k.base, r.body.access_token)).body).viewer.person, 'ben-ito');
      });
      assert.ok(k.fake.calls.includes('GET /api/v3/user/102'));
    } finally { k.fake.rename('ben-new', 'ben-ito'); }
  });

  test('GitHub out of reach: a day of grace, then the app is told to try later', async () => {
    const b = new Browser();
    const t = await signIn(b, k.base);
    assert.equal(t.status, 200);
    k.fake.failMembers = true;
    try {
      await at(async (tick) => {
        tick(11 * MIN);
        const r1 = await token(b, k.base, { grant_type: 'refresh_token', refresh_token: t.body.refresh_token });
        assert.equal(r1.status, 200, 'forgiven within a day');
        tick(DAY);
        const r2 = await token(b, k.base, { grant_type: 'refresh_token', refresh_token: r1.body.refresh_token });
        assert.deepEqual([r2.status, r2.body.error], [503, 'temporarily_unavailable']);
        // the refresh token was not spent: it works once GitHub answers again
        k.fake.failMembers = false;
        const r3 = await token(b, k.base, { grant_type: 'refresh_token', refresh_token: r1.body.refresh_token });
        assert.equal(r3.status, 200);
      });
    } finally { k.fake.failMembers = false; }
  });

  test('a refresh token lasts 30 days unused; a sign-in at most 180 days', async () => {
    const b = new Browser();
    const t = await signIn(b, k.base);
    await at(async (tick) => {
      tick(31 * DAY);
      const r = await token(b, k.base, { grant_type: 'refresh_token', refresh_token: t.body.refresh_token });
      assert.deepEqual([r.status, r.body.error], [400, 'invalid_grant']);
    });
    const t2 = await signIn(b, k.base);
    await at(async (tick) => {
      let rt = t2.body.refresh_token as string;
      for (let day = 20; day < 180; day += 20) {
        tick(20 * DAY);
        const r = await token(b, k.base, { grant_type: 'refresh_token', refresh_token: rt });
        assert.equal(r.status, 200, `day ${day}`);
        rt = r.body.refresh_token;
      }
      tick(21 * DAY);
      const r = await token(b, k.base, { grant_type: 'refresh_token', refresh_token: rt });
      assert.deepEqual([r.status, r.body.error], [400, 'invalid_grant']);
    });
  });
});

test('auth.github.add_members off: only people already in office.yaml get in', async () => {
  const k = await appOffice({ auth: { github: { account: 'northwind-studio', account_type: 'org', add_members: false } } });
  try {
    k.fake.signedIn = 'cy-moss';
    const { back } = await authorize(new Browser(), k.base, { challenge: pkce().challenge });
    assert.equal(back.searchParams.get('error'), 'access_denied');
    assert.match(back.searchParams.get('error_description')!, /not in this office yet/);
    assert.equal(k.office().cfg.people.some((p) => p.id === 'cy-moss'), false);
  } finally { await k.close(); }
});

test('the admin page of an office that is its own provider connects to itself only, at the address the apps sign in at', async () => {
  const k = await appOffice();
  try {
    const r = await k.browser.req(`${k.base}/admin`);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-security-policy') || '', new RegExp(`; connect-src 'self' ${k.base.replace(/[.]/g, '\\.')}; `));
  } finally { await k.close(); }
});

test('auth.client_id names another app', async () => {
  const k = await appOffice({ auth: { client_id: 'northwind-office-app' } });
  try {
    const d = JSON.parse((await new Browser().req(`${k.base}/.well-known/agent-office`)).body);
    assert.equal(d.auth.client_id, 'northwind-office-app');
    assert.equal((await new Browser().req(authorizeUrl(k.base, {}))).status, 400);
    assert.equal((await new Browser().req(authorizeUrl(k.base, { client_id: 'northwind-office-app' }))).status, 302);
  } finally { await k.close(); }
});

test('rate limits: sign-ins, tokens and codes per address', async () => {
  const k = await appOffice();
  try {
    const b = new Browser();
    for (let i = 0; i < 30; i++) assert.equal((await b.req(authorizeUrl(k.base, {}))).status, 302);
    assert.equal((await b.req(authorizeUrl(k.base, {}))).status, 429);
    for (let i = 0; i < 120; i++) assert.equal((await token(b, k.base, { grant_type: 'refresh_token', refresh_token: 'x' })).status, 400);
    const t = await token(b, k.base, { grant_type: 'refresh_token', refresh_token: 'x' });
    assert.deepEqual([t.status, t.body.error], [429, 'slow_down']);
    // sign-ins with a code: 10 tries a minute
    for (let i = 0; i < 10; i++) assert.equal((await b.req(`${k.base}/oauth/device_authorization`, { form: { client_id: CLIENT } })).status, 200);
    const r = await b.req(`${k.base}/oauth/device_authorization`, { form: { client_id: CLIENT } });
    assert.deepEqual([r.status, JSON.parse(r.body).error], [429, 'slow_down']);
    assert.match(JSON.parse(r.body).error_description, /Wait a minute/);
  } finally { await k.close(); }
});

test('an office without public_url takes its issuer from the request', async () => {
  const k = await appOffice({ publicUrl: false });
  try {
    const m = JSON.parse((await new Browser().req(`${k.base}/.well-known/openid-configuration`)).body);
    assert.equal(m.issuer, k.base);
    const r = await new Browser().req(`${k.base}/.well-known/openid-configuration`);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal((await signIn(new Browser(), k.base)).status, 200);
  } finally { await k.close(); }
});


describe('people are their GitHub account (its numeric id), not its login', () => {
  test('a renamed admin is still the admin; a member who takes the freed login is still themselves', async () => {
    const k = await appOffice();
    try {
      k.fake.rename('ada-park', 'ada-new');
      k.fake.rename('ben-ito', 'ada-park'); // ben (id 102) takes the login ada (id 101) gave up
      const b = new Browser();
      k.fake.signedIn = 'ada-park';
      let t = await signIn(b, k.base);
      assert.equal(t.status, 200, JSON.stringify(t.body));
      let f = JSON.parse((await feed(b, k.base, t.body.access_token)).body);
      assert.deepEqual([f.viewer.person, f.viewer.roles.includes('admin')], ['ben-ito', false]);
      assert.equal((await b.req(`${k.base}/admin/api/state`, { headers: { authorization: 'Bearer ' + t.body.access_token } })).status, 403);
      k.fake.signedIn = 'ada-new';
      t = await signIn(b, k.base);
      f = JSON.parse((await feed(b, k.base, t.body.access_token)).body);
      assert.deepEqual([f.viewer.person, f.viewer.roles.includes('admin')], ['ada-park', true]);
      // the new login is kept (the GitHub source matches events by login); nobody new was added
      assert.ok(k.office().identityValues('ada-park', 'github').includes('ada-new'));
      assert.equal(k.office().cfg.people.length, 2);
    } finally { await k.close(); }
  });

  test('someone new with a freed login is refused, not given its old person', async () => {
    const k = await appOffice();
    try {
      k.fake.rename('ada-park', 'ada-new');
      k.fake.rename('cy-moss', 'ada-park'); // cy (103), not in the office, takes ada's old login
      k.fake.signedIn = 'ada-park';
      const { back } = await authorize(new Browser(), k.base, { challenge: pkce().challenge });
      assert.equal(back.searchParams.get('error'), 'access_denied');
      assert.match(back.searchParams.get('error_description')!, /belongs to another GitHub account/);
      assert.equal(k.office().cfg.people.length, 2, 'nobody was added');
    } finally { await k.close(); }
  });

  test('a person written by hand (a login, no id) is tied to the account that signs in first', async () => {
    const k = await appOffice({ people: [{ id: 'ada-park', kind: 'human', name: 'Ada Park', avatar: { cast: 'default:bot-mint' }, identities: { github: 'ada-park' } }] });
    try {
      assert.equal((await signIn(new Browser(), k.base)).status, 200);
      assert.deepEqual(k.office().identityValues('ada-park', 'github_id'), ['101']);
      assert.match(readFileSync(k.office().cfg.overridesPath, 'utf8'), /github_id/);
      k.fake.rename('ada-park', 'ada-new');
      k.fake.rename('ben-ito', 'ada-park');
      k.fake.signedIn = 'ada-park';
      const { back } = await authorize(new Browser(), k.base, { challenge: pkce().challenge });
      assert.match(back.searchParams.get('error_description') || '', /belongs to another GitHub account/);
    } finally { await k.close(); }
  });
});

describe('a refresh sent again', () => {
  let k: Kit;
  before(async () => { k = await appOffice(); });
  after(async () => { await k.close(); });
  const refresh = (b: Browser, rt: string): Promise<{ status: number; body: any }> => token(b, k.base, { grant_type: 'refresh_token', refresh_token: rt });

  test('two at once (a retry while GitHub is slow): both get the same new refresh token, and it works', async () => {
    const b = new Browser();
    const t = await signIn(b, k.base);
    k.office().store.run('UPDATE oauth_families SET checked = checked - 660000'); // GitHub is asked: the answers overlap
    const [r1, r2] = await Promise.all([refresh(b, t.body.refresh_token), refresh(b, t.body.refresh_token)]);
    assert.deepEqual([r1.status, r2.status], [200, 200], JSON.stringify([r1.body, r2.body]));
    assert.equal(r1.body.refresh_token, r2.body.refresh_token, 'the sign-in still has one refresh token');
    for (const r of [r1, r2]) assert.equal((await feed(b, k.base, r.body.access_token)).status, 200);
    assert.equal((await refresh(b, r1.body.refresh_token)).status, 200);
  });

  test('within a minute, while its successor is unused: the same successor; later, or after it was used: the sign-in ends', async () => {
    const b = new Browser();
    await at(async (tick) => {
      const t = await signIn(b, k.base);
      const r1 = await refresh(b, t.body.refresh_token);
      tick(50_000);
      const again = await refresh(b, t.body.refresh_token);
      assert.deepEqual([again.status, again.body.refresh_token], [200, r1.body.refresh_token]);
      tick(11_000);
      const late = await refresh(b, t.body.refresh_token);
      assert.deepEqual([late.status, late.body.error], [400, 'invalid_grant']);
      assert.equal((await refresh(b, r1.body.refresh_token)).status, 400, 'a copy: the whole sign-in ended');
      assert.equal((await feed(b, k.base, r1.body.access_token)).status, 401);
      const u = await signIn(b, k.base);
      const s1 = await refresh(b, u.body.refresh_token);
      const s2 = await refresh(b, s1.body.refresh_token);
      assert.equal(s2.status, 200);
      assert.equal((await refresh(b, u.body.refresh_token)).status, 400, 'its successor was used: a copy');
      assert.equal((await refresh(b, s2.body.refresh_token)).status, 400);
    });
  });

  test('with trust_proxy on, the successor goes again only to the forwarded address that rotated it: from another, within the minute, the sign-in ends', async () => {
    k.office().cfg.server.trust_proxy = true;
    try {
      const b = new Browser();
      const from = async (ip: string, rt: string): Promise<{ status: number; body: any }> => {
        const r = await b.req(`${k.base}/oauth/token`, { form: { client_id: CLIENT, grant_type: 'refresh_token', refresh_token: rt }, headers: { 'x-forwarded-for': ip } });
        return { status: r.status, body: JSON.parse(r.body) };
      };
      const t = await signIn(b, k.base);
      const r1 = await from('192.0.2.7', t.body.refresh_token);
      assert.equal(r1.status, 200);
      const again = await from('192.0.2.7', t.body.refresh_token);
      assert.deepEqual([again.status, again.body.refresh_token], [200, r1.body.refresh_token], 'the same address: the same successor');
      const copy = await from('198.51.100.9', t.body.refresh_token);
      assert.deepEqual([copy.status, copy.body.error, copy.body.refresh_token], [400, 'invalid_grant', undefined], 'another address gets nothing');
      // and the app's tokens stop too
      assert.equal((await from('192.0.2.7', r1.body.refresh_token)).status, 400);
      for (const a of [r1.body.access_token, again.body.access_token]) assert.equal((await feed(b, k.base, a)).status, 401);
    } finally { k.office().cfg.server.trust_proxy = false; }
  });

  test('on Fly.io (client_ip_header: Fly-Client-IP) a copy from another caller is refused, though Fly puts its own address last for both', async () => {
    const server = k.office().cfg.server;
    server.trust_proxy = true;
    server.client_ip_header = 'Fly-Client-IP';
    try {
      const b = new Browser();
      const from = async (ip: string, rt: string): Promise<{ status: number; body: any }> => {
        const r = await b.req(`${k.base}/oauth/token`, { form: { client_id: CLIENT, grant_type: 'refresh_token', refresh_token: rt }, headers: { 'x-forwarded-for': `${ip}, 66.241.124.10`, 'fly-client-ip': ip } });
        return { status: r.status, body: JSON.parse(r.body) };
      };
      const t = await signIn(b, k.base);
      const r1 = await from('192.0.2.7', t.body.refresh_token);
      assert.equal(r1.status, 200);
      assert.deepEqual([(await from('192.0.2.7', t.body.refresh_token)).body.refresh_token], [r1.body.refresh_token], 'the same caller: the same successor');
      const copy = await from('198.51.100.9', t.body.refresh_token);
      assert.deepEqual([copy.status, copy.body.error], [400, 'invalid_grant'], 'another caller gets nothing');
    } finally { server.trust_proxy = false; delete server.client_ip_header; }
  });

  test('on Railway (client_ip_header: X-Real-IP) a copy sent with the owner\'s address in CF-Connecting-IP (a Cloudflare Worker can set it, and Railway copies it into X-Real-IP) is refused', async () => {
    const server = k.office().cfg.server;
    server.trust_proxy = true;
    server.client_ip_header = 'X-Real-IP';
    try {
      const b = new Browser();
      const send = async (headers: Record<string, string>, rt: string): Promise<{ status: number; body: any }> => {
        const r = await b.req(`${k.base}/oauth/token`, { form: { client_id: CLIENT, grant_type: 'refresh_token', refresh_token: rt }, headers });
        return { status: r.status, body: JSON.parse(r.body) };
      };
      const t = await signIn(b, k.base);
      const r1 = await send({ 'x-real-ip': '192.0.2.7', 'x-forwarded-for': '192.0.2.7' }, t.body.refresh_token);
      assert.equal(r1.status, 200);
      // within the minute, from a Worker that names the owner's address
      const copy = await send({ 'cf-connecting-ip': '192.0.2.7', 'x-real-ip': '192.0.2.7', 'x-forwarded-for': '192.0.2.7' }, t.body.refresh_token);
      assert.deepEqual([copy.status, copy.body.error], [400, 'invalid_grant'], 'not the owner\'s address: nothing');
    } finally { server.trust_proxy = false; delete server.client_ip_header; }
  });

  test('behind a proxy the office does not trust (its headers, trust_proxy off) there is no retry window: a reuse at once ends the sign-in', async () => {
    assert.ok(!k.office().cfg.server.trust_proxy);
    const b = new Browser();
    // every caller behind that proxy has the proxy's address, so "the same address" proves nothing
    const viaProxy = async (rt: string): Promise<{ status: number; body: any }> => {
      const r = await b.req(`${k.base}/oauth/token`, { form: { client_id: CLIENT, grant_type: 'refresh_token', refresh_token: rt }, headers: { 'x-forwarded-for': '198.51.100.7' } });
      return { status: r.status, body: JSON.parse(r.body) };
    };
    const t = await signIn(b, k.base);
    const r1 = await viaProxy(t.body.refresh_token);
    assert.equal(r1.status, 200);
    const again = await viaProxy(t.body.refresh_token);
    assert.deepEqual([again.status, again.body.error, again.body.refresh_token], [400, 'invalid_grant', undefined]);
    assert.equal((await viaProxy(r1.body.refresh_token)).status, 400, 'the app\'s refresh token stops');
    assert.equal((await feed(b, k.base, r1.body.access_token)).status, 401, 'and its access token');
    const fam = String(k.office().store.get('SELECT family FROM oauth_refresh WHERE hash = ?', sha256(t.body.refresh_token))!.family);
    assert.match(String(k.office().store.get('SELECT why FROM oauth_families WHERE id = ?', fam)!.why), /proxy without trust_proxy/);
  });
});

/** A live socket signed in with this access token (after its welcome). */
async function liveSocket(base: string, access: string): Promise<{ ws: WebSocket; msgs: any[]; closed: Promise<number> }> {
  const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/v0/live`);
  const msgs: any[] = [];
  ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
  const closed = new Promise<number>((r) => ws.once('close', (code) => r(code)));
  await new Promise((r, j) => { ws.once('open', r); ws.once('error', j); });
  ws.send(JSON.stringify({ t: 'hello', token: access }));
  for (let i = 0; i < 300 && !msgs.some((m) => m.t === 'welcome'); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(msgs.some((m) => m.t === 'welcome'), JSON.stringify(msgs));
  return { ws, msgs, closed };
}
/** What p gives within ms, else 'not yet'. */
function within<T>(p: Promise<T>, ms: number): Promise<T | 'not yet'> {
  return new Promise((done) => { const t = setTimeout(() => done('not yet'), ms); void p.then((v) => { clearTimeout(t); done(v); }); });
}

/** A code from the app, typed on the phone (never filled in), through GitHub: the approve page. */
async function toApprove(k: Kit, app: Browser, phone: Browser): Promise<{ d: any; page: Res }> {
  const d = JSON.parse((await app.req(`${k.base}/oauth/device_authorization`, { form: { client_id: CLIENT, scope: 'openid profile offline_access' } })).body);
  assert.equal(d.verification_uri_complete, undefined, 'no link with the code filled in');
  const form = formOf((await phone.req(d.verification_uri)).body, '/oauth/device').fields;
  form.set('user_code', d.user_code.toLowerCase());
  // as a browser posts it: with the page's own Origin
  return { d, page: (await phone.follow(`${k.base}/oauth/device`, { form, headers: { origin: new URL(k.base).origin } })).res };
}

test('sign-in with a code: back from GitHub the person approves or denies, seeing who and from where', async () => {
  const k = await appOffice();
  try {
    const app = new Browser(), phone = new Browser();
    const poll = (d: any): Promise<{ status: number; body: any }> => token(app, k.base, { grant_type: DEVICE_GRANT, device_code: d.device_code });
    // deny
    let { d, page } = await toApprove(k, app, phone);
    assert.equal(page.status, 200, page.body);
    assert.ok(page.body.includes(`Sign in the app with code <span class="nb">${d.user_code}</span> as @ada-park?`), 'the code on one line');
    assert.match(page.body, /from the address 127\.0\.0\.1/);
    assert.match(page.body, /If someone sent you the code, press Deny/);
    let f = formOf(page.body, '/oauth/device/confirm').fields;
    assert.deepEqual((await poll(d)).body.error, 'authorization_pending', 'nothing happens before the answer');
    f.set('action', 'deny');
    let r = await phone.req(`${k.base}/oauth/device/confirm`, { form: f });
    assert.equal(r.status, 200);
    assert.match(r.body, /Nobody was signed in/);
    assert.equal((await phone.req(`${k.base}/oauth/device/confirm`, { form: f })).status, 403, 'the answer works once');
    await at(async (tick) => { tick(6000); const t = await poll(d); assert.deepEqual([t.status, t.body.error], [400, 'access_denied']); });
    // approve
    ({ d, page } = await toApprove(k, app, phone));
    f = formOf(page.body, '/oauth/device/confirm').fields;
    f.set('action', 'approve');
    assert.equal((await new Browser().req(`${k.base}/oauth/device/confirm`, { form: f })).status, 403, 'another browser (no cookie)');
    assert.equal((await phone.req(`${k.base}/oauth/device/confirm`, { form: f, headers: { origin: 'https://elsewhere.example' } })).status, 403, 'a form from another site');
    assert.equal((await phone.req(`${k.base}/oauth/device/confirm`, { form: f, headers: { origin: 'null' } })).status, 403, 'an opaque origin (Origin: null)');
    const made = new URLSearchParams(f);
    made.set('token', 'x'.repeat(43));
    assert.equal((await phone.req(`${k.base}/oauth/device/confirm`, { form: made })).status, 403, 'a made-up token');
    // the refused tries changed nothing: the person's own answer goes through
    r = await phone.req(`${k.base}/oauth/device/confirm`, { form: f, headers: { origin: new URL(k.base).origin } });
    assert.match(r.body, /Go back to Agent Office/);
    // the code page refuses Origin: null as well
    const cp = await phone.req(`${k.base}/oauth/device`);
    const typed = formOf(cp.body, '/oauth/device').fields;
    typed.set('user_code', 'BCDF-GHJK');
    assert.equal((await phone.req(`${k.base}/oauth/device`, { form: typed, headers: { origin: 'null' } })).status, 403);
    const t = await poll(d);
    assert.equal(t.status, 200, JSON.stringify(t.body));
    assert.equal(JSON.parse((await feed(app, k.base, t.body.access_token)).body).viewer.person, 'ada-park');
  } finally { await k.close(); }
});

test('auth.github.device_grant: false turns sign-in with a code off', async () => {
  const k = await appOffice({ auth: { github: { account: 'northwind-studio', account_type: 'org', device_grant: false } } });
  try {
    const b = new Browser();
    assert.equal(JSON.parse((await b.req(`${k.base}/.well-known/agent-office`)).body).auth.device_grant, false);
    const m = JSON.parse((await b.req(`${k.base}/.well-known/openid-configuration`)).body);
    assert.equal(m.device_authorization_endpoint, undefined);
    assert.ok(!m.grant_types_supported.includes(DEVICE_GRANT));
    const r = await b.req(`${k.base}/oauth/device_authorization`, { form: { client_id: CLIENT } });
    assert.deepEqual([r.status, JSON.parse(r.body).error], [400, 'unsupported_grant_type']);
    assert.equal((await b.req(`${k.base}/oauth/device`)).status, 404);
    assert.equal((await b.req(`${k.base}/oauth/device/confirm`, { form: { token: 'x', action: 'approve' } })).status, 404);
    assert.equal((await token(b, k.base, { grant_type: DEVICE_GRANT, device_code: 'x' })).body.error, 'unsupported_grant_type');
    assert.equal((await signIn(b, k.base)).status, 200, 'the browser sign-in still works');
  } finally { await k.close(); }
});

test('open sign-ins with a code: a team behind one address signs in together; in a flood each caller (an IPv6 /64 is one) holds 5', async () => {
  const k = await appOffice();
  try {
    k.office().cfg.server.trust_proxy = true;
    const start = (ip: string): Promise<Res> => new Browser().req(`${k.base}/oauth/device_authorization`, { form: { client_id: CLIENT }, headers: { 'x-forwarded-for': ip } });
    // a normal day: eight people of one office (one address) start at once
    for (let i = 1; i <= 8; i++) assert.equal((await start(`2001:db8:1:2::${i}`)).status, 200);
    // a flood from 100 addresses, 10 codes each (the old table was full at 1,000): past 1,000 open codes the cap applies
    let open = 8;
    for (let a = 0; a < 100; a++) for (let j = 0; j < 10; j++) if ((await start(`10.1.${a}.1`)).status === 200) open++;
    assert.ok(open > 1000 && open < 1010, String(open));
    const r = await start('2001:db8:1:2::99');
    assert.equal(r.status, 429, 'the same /64, with 8 open');
    assert.match(JSON.parse(r.body).error_description, /open from here/);
    for (let i = 1; i <= 5; i++) assert.equal((await start(`2001:db8:1:3::${i}`)).status, 200, 'another /64');
    assert.equal((await start('2001:db8:1:3::99')).status, 429);
    assert.equal((await start('10.200.0.1')).status, 200, 'someone else still gets a code');
  } finally { await k.close(); }
});

test('a sign-in waiting at GitHub cannot be pushed out by many others (it waits in its browser)', async () => {
  const k = await appOffice();
  try {
    k.office().cfg.server.trust_proxy = true;
    const victim = new Browser();
    const r = await victim.req(authorizeUrl(k.base, {}), { headers: { 'x-forwarded-for': '10.9.9.9' } });
    const callback = (await fetch(r.location!, { redirect: 'manual' })).headers.get('location')!;
    // more than the old table held (2,000), from many addresses of one /48
    for (let i = 0; i < 2100; i++) {
      const a = await fetch(authorizeUrl(k.base, {}), { redirect: 'manual', headers: { 'x-forwarded-for': `2001:db8:0:${(i >> 4).toString(16)}::${(i + 1).toString(16)}` } });
      assert.equal(a.status, 302);
      await a.arrayBuffer();
    }
    const back = await victim.req(callback, { headers: { 'x-forwarded-for': '10.9.9.9' } });
    assert.equal(back.status, 302, back.body);
    assert.ok(new URL(back.location!).searchParams.get('code'));
  } finally { await k.close(); }
});

test('an admin ends someone\'s sign-ins: all their tokens stop at once, and they can sign in again', async () => {
  const k = await appOffice();
  try {
    const admin = new Browser(), ben = new Browser(), phone = new Browser();
    const a = await signIn(admin, k.base);
    const post = (body: unknown, access = a.body.access_token as string): Promise<Response> => fetch(`${k.base}/admin/api/signout`, { method: 'POST', headers: { authorization: 'Bearer ' + access, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    k.fake.signedIn = 'ben-ito';
    const t = await signIn(ben, k.base);
    const p = pkce();
    const { back } = await authorize(ben, k.base, { challenge: p.challenge, scope: 'openid profile' });
    const short = (await token(ben, k.base, { grant_type: 'authorization_code', code: back.searchParams.get('code')!, redirect_uri: LOOP, code_verifier: p.verifier })).body.access_token;
    // a sign-in with a code that ben approved, not yet picked up by its app
    const { d, page } = await toApprove(k, new Browser(), phone);
    const f = formOf(page.body, '/oauth/device/confirm').fields;
    f.set('action', 'approve');
    assert.match((await phone.req(`${k.base}/oauth/device/confirm`, { form: f })).body, /Go back to Agent Office/);
    k.fake.signedIn = 'ada-park';
    const s = JSON.parse((await admin.req(`${k.base}/admin/api/state`, { headers: { authorization: 'Bearer ' + a.body.access_token } })).body);
    assert.equal(s.can_end_signins, true);
    assert.equal(s.people.find((x: { id: string }) => x.id === 'ben-ito').signins, 1);
    assert.equal((await post({ person: 'ada-park' }, t.body.access_token)).status, 403, 'only admins');
    assert.equal((await post({ person: 'nobody' })).status, 400);
    const benLive = await liveSocket(k.base, t.body.access_token), adminLive = await liveSocket(k.base, a.body.access_token);
    const r = await post({ person: 'ben-ito' });
    assert.deepEqual([r.status, await r.json()], [200, { ok: true, ended: 1, sockets: 1 }]);
    // his live socket closes at once, with 4401 (his app renews, which fails, so he signs in again)
    assert.equal(await within(benLive.closed, 2000), 4401);
    assert.ok(benLive.msgs.some((m) => m.t === 'error' && /ended by an admin/.test(m.message)), JSON.stringify(benLive.msgs));
    assert.equal(adminLive.ws.readyState, WebSocket.OPEN, 'other people\'s sockets stay');
    adminLive.ws.close();
    assert.equal((await feed(ben, k.base, t.body.access_token)).status, 401);
    assert.equal((await feed(ben, k.base, short)).status, 401, 'a token without a refresh token too');
    assert.equal((await token(ben, k.base, { grant_type: 'refresh_token', refresh_token: t.body.refresh_token })).status, 400);
    const dt = await token(new Browser(), k.base, { grant_type: DEVICE_GRANT, device_code: d.device_code });
    assert.deepEqual([dt.status, dt.body.error], [400, 'access_denied']);
    assert.equal((await feed(admin, k.base, a.body.access_token)).status, 200, 'others are untouched');
    k.fake.signedIn = 'ben-ito';
    const t2 = await signIn(ben, k.base);
    assert.equal((await feed(ben, k.base, t2.body.access_token)).status, 200, 'ben signs in again');
  } finally { k.fake.signedIn = 'ada-park'; await k.close(); }
});

test('the app installed again on GitHub (a new installation id, the old tokens ended): the source and sign-in go on at once', async () => {
  const k = await appOffice();
  try {
    const b = new Browser();
    const t = await signIn(b, k.base); // the office now keeps an installation token for about an hour
    const saved = (): number => JSON.parse(readFileSync(join(k.dataDir, 'secrets', 'github-app.json'), 'utf8')).installation_id;
    // the source asks GitHub first: at its 401 it gets a new token (the office finds the new installation)
    let again = k.fake.reinstall([...k.fake.installations.keys()][0]);
    await k.office().syncSource('github');
    assert.equal(k.office().store.sourceState('github').last_error, null);
    assert.equal(saved(), again);
    // a sign-in asks first
    again = k.fake.reinstall(again);
    k.fake.signedIn = 'ben-ito';
    assert.equal((await signIn(new Browser(), k.base)).status, 200);
    assert.equal(saved(), again);
    k.office().store.run('UPDATE oauth_families SET checked = checked - 90000000'); // a day later GitHub is asked again
    assert.equal((await token(b, k.base, { grant_type: 'refresh_token', refresh_token: t.body.refresh_token })).status, 200);
    await k.office().syncSource('github');
    assert.equal(k.office().store.sourceState('github').last_error, null);
  } finally { k.fake.signedIn = 'ada-park'; await k.close(); }
});
