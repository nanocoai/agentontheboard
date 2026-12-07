// OIDC: tokens checked against a JWKS (here a local one), mapped to people by a claim; none mode for demos.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { generateKeyPair, exportJWK, SignJWT, decodeJwt } from 'jose';
import { testOffice, specErrors } from './helpers.ts';
import { discovery } from '../src/http.ts';
import { Auth, AuthError } from '../src/auth.ts';
import { log } from '../src/log.ts';

type Key = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];
let jwksServer: Server, issuer = '', privateKey: Key, otherKey: Key;
before(async () => {
  const kp = await generateKeyPair('RS256');
  privateKey = kp.privateKey;
  otherKey = (await generateKeyPair('RS256')).privateKey;
  const jwk = { ...(await exportJWK(kp.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  jwksServer = createServer((req, res) => {
    if (req.url === '/.well-known/openid-configuration') { res.end(JSON.stringify({ issuer, jwks_uri: issuer + '/jwks' })); return; }
    if (req.url === '/jwks') { res.end(JSON.stringify({ keys: [jwk] })); return; }
    res.statusCode = 404; res.end();
  });
  await new Promise<void>((r) => jwksServer.listen(0, '127.0.0.1', () => r()));
  issuer = `http://127.0.0.1:${(jwksServer.address() as AddressInfo).port}`;
});
after(() => jwksServer.close());

const token = (claims: Record<string, unknown>, opts: { key?: Key; aud?: string; exp?: string; iss?: string } = {}) =>
  new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuer(opts.iss ?? issuer).setAudience(opts.aud ?? 'office-test').setIssuedAt().setExpirationTime(opts.exp ?? '5m').sign(opts.key ?? privateKey);

function office(extra: Record<string, unknown> = {}) {
  return testOffice({ auth: { type: 'oidc', issuer, audience: 'office-test', client_id: 'office-app', admin_claim: 'groups', admin_values: ['office-admins'], ...extra } }).office;
}

test('a valid token maps to the person by email', async () => {
  const a = new Auth(office());
  const v = await a.viewer('Bearer ' + await token({ email: 'bob@example.com', groups: ['staff'] }));
  assert.deepEqual(v, { person: 'bob', member: true, admin: false });
  const admin = await a.viewer('Bearer ' + await token({ email: 'carol@example.com', groups: ['office-admins'] }));
  assert.equal(admin.admin, true, 'admin by group claim');
  const listed = await a.viewer('Bearer ' + await token({ email: 'alice@example.com' }));
  assert.equal(listed.admin, true, 'admin by the admins list');
});

test('bad tokens are refused and never logged', async () => {
  const lines: string[] = [];
  log.setSink((l) => lines.push(l));
  log.setLevel('debug');
  const a = new Auth(office());
  const bad = [
    await token({ email: 'bob@example.com' }, { aud: 'someone-else' }),
    await token({ email: 'bob@example.com' }, { key: otherKey }),
    await token({ email: 'bob@example.com' }, { exp: '-10m' }),
    await token({ email: 'bob@example.com' }, { iss: 'https://evil.example.com' }),
    'not-a-jwt',
  ];
  for (const t of bad) await assert.rejects(a.viewer('Bearer ' + t), (e: unknown) => e instanceof AuthError && e.status === 401);
  await assert.rejects(a.viewer(undefined), (e: unknown) => e instanceof AuthError && e.status === 401);
  await assert.rejects(a.viewer('Bearer ' + await token({ email: 'stranger@example.com' })), (e: unknown) => e instanceof AuthError && e.status === 403);
  log.setSink(null);
  log.setLevel('error');
  for (const t of bad) assert.ok(!lines.some((l) => l.includes(t.slice(0, 40))), 'a token never reaches the log');
});

test('another claim and namespace can name the person', async () => {
  const a = new Auth(testOffice({ auth: { type: 'oidc', issuer, audience: 'office-test', person_claim: 'sub', match: 'oidc' }, admins: [], people: [{ id: 'carol', kind: 'human', name: 'Carol', identities: { oidc: 'user-123' } }] }).office);
  assert.equal((await a.viewer('Bearer ' + await token({ sub: 'user-123' }))).person, 'carol');
});

test('none mode: anonymous read-only, or the configured viewer', async () => {
  const anon = new Auth(testOffice({ auth: { type: 'none' } }).office);
  assert.deepEqual(await anon.viewer(undefined), { person: null, member: false, admin: false });
  const as = new Auth(testOffice({ auth: { type: 'none', viewer: 'bob' } }).office);
  assert.equal((await as.viewer(undefined)).person, 'bob');
  const imp = new Auth(testOffice({ auth: { type: 'none', impersonate: true } }).office);
  assert.equal((await imp.viewer(undefined, 'carol')).person, 'carol');
  assert.equal((await imp.viewer(undefined, 'nobody')).person, null);
});

test('a session ends when its token expires (the live socket closes then)', async () => {
  const a = new Auth(office());
  const t = await token({ email: 'bob@example.com' }, { exp: '10m' });
  const s = await a.session('Bearer ' + t);
  assert.equal(s.viewer.person, 'bob');
  const exp = decodeJwt(t).exp! * 1000;
  assert.ok(s.expiresAt! >= exp && s.expiresAt! <= exp + 60_000, 'the expiry of the token, plus the clock tolerance');
  const none = new Auth(testOffice({ auth: { type: 'none', viewer: 'bob' } }).office);
  assert.equal((await none.session(undefined)).expiresAt, null, 'auth none does not expire');
});

test('an email the identity provider has not verified does not sign anyone in', async () => {
  const a = new Auth(office());
  // e.g. an identity provider with open sign-up: anyone can register bob's address without proving they own it
  for (const v of [false, 'false']) {
    await assert.rejects(a.viewer('Bearer ' + await token({ email: 'bob@example.com', email_verified: v })), (e: unknown) => e instanceof AuthError && e.status === 403);
  }
  assert.equal((await a.viewer('Bearer ' + await token({ email: 'bob@example.com', email_verified: true }))).person, 'bob');
  assert.equal((await a.viewer('Bearer ' + await token({ email: 'bob@example.com' }))).person, 'bob', 'providers that do not send the claim still work');
  const bySub = new Auth(testOffice({ auth: { type: 'oidc', issuer, audience: 'office-test', person_claim: 'sub', match: 'oidc' }, admins: [], people: [{ id: 'carol', kind: 'human', name: 'Carol', identities: { oidc: 'user-123' } }] }).office);
  assert.equal((await bySub.viewer('Bearer ' + await token({ sub: 'user-123', email_verified: false }))).person, 'carol', 'only an email claim needs verifying');
});

test('with token: id, clients learn it from discovery and ID tokens (aud = client_id) sign in', async () => {
  const o = office({ token: 'id', audience: 'office-api' });
  const d = discovery(o, 'https://office.example.com') as any;
  assert.deepEqual(specErrors('discovery', d), []);
  assert.equal(d.auth.token, 'id', 'the admin page and the apps read which token to send here');
  const a = new Auth(o);
  assert.equal((await a.viewer('Bearer ' + await token({ email: 'bob@example.com' }, { aud: 'office-app' }))).person, 'bob', 'an ID token is for the client id');
  await assert.rejects(a.viewer('Bearer ' + await token({ email: 'bob@example.com' }, { aud: 'someone-else' })), (e: unknown) => e instanceof AuthError && e.status === 401);
  assert.equal((discovery(office(), 'https://office.example.com') as any).auth.token, undefined, 'access tokens (the default) need no hint');
});

test('a token without an expiry time is refused (it would be valid for ever)', async () => {
  const a = new Auth(office());
  const forever = await new SignJWT({ email: 'bob@example.com' }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuer(issuer).setAudience('office-test').setIssuedAt().sign(privateKey);
  assert.equal(decodeJwt(forever).exp, undefined);
  await assert.rejects(a.viewer('Bearer ' + forever), (e: unknown) => e instanceof AuthError && e.status === 401);
  await assert.rejects(a.session('Bearer ' + forever), (e: unknown) => e instanceof AuthError && e.status === 401);
  assert.equal((await a.viewer('Bearer ' + await token({ email: 'bob@example.com' }))).person, 'bob', 'a token with exp still signs in');
});
