#!/usr/bin/env node
// A tiny OpenID Connect provider for local tests and development: Authorization Code with PKCE (S256), sign-in with
// a code (the device authorization grant, RFC 8628), refresh tokens and a JWKS, for public clients (no client
// secret), as the native apps use it (spec/docs/auth.md).
//
// It signs in one configured person WITHOUT A PASSWORD, so it listens on 127.0.0.1 only and must never stand in
// for a real identity provider.
//
//   node tools/dev-issuer.ts [--port 0] [--email alice@example.com] [--also bob@example.com ...] [--client-id office-app]
//                            [--audience office-api] [--ttl 300] [--deny] [--no-device]
//
// --ttl is the access and ID tokens' lifetime in seconds; --deny answers every sign-in with access_denied. --also
// names more people (tests with two players): a sign-in request whose login_hint names one of them signs that
// person in; any other request signs in --email.
// Sign-in with a code: POST /device/code starts one; the person's page, GET /device?user_code=..., signs in at
// once (login_hint as above) and the app's next ask at the token endpoint gets the tokens. --no-device still lists
// the endpoint but refuses to start one (unauthorized_client), as a provider does for a client that may not use it.
// When it is ready it prints one JSON line on stdout: {"issuer": "http://127.0.0.1:<port>", "port": <port>}.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createHash, randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';

const { values: a } = parseArgs({
  options: {
    port: { type: 'string', default: '0' }, email: { type: 'string', default: 'alice@example.com' },
    'client-id': { type: 'string', default: 'office-app' }, audience: { type: 'string' },
    ttl: { type: 'string', default: '300' }, deny: { type: 'boolean', default: false },
    also: { type: 'string', multiple: true, default: [] }, 'no-device': { type: 'boolean', default: false },
  },
});
const CLIENT_ID = a['client-id']!;
const TTL = Math.max(5, Number(a.ttl));
const CODE_TTL_MS = 60_000;
const REFRESH_TTL_MS = 3_600_000;
const DEVICE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';
const DEVICE_TTL_S = 300;
const DEVICE_INTERVAL_S = 1;                    // providers ask for 5 s; tests do not wait that long
const USER_CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';  // RFC 8628 6.1: no vowels, nothing that looks like a digit

const { privateKey, publicKey } = await generateKeyPair('RS256');
const jwk = { ...(await exportJWK(publicKey)), kid: 'dev-1', alg: 'RS256', use: 'sig' };
let issuer = '';

interface Grant { email: string; scope: string; nonce?: string }
const codes = new Map<string, Grant & { redirect: string; challenge: string; until: number }>();
const refreshTokens = new Map<string, Grant & { until: number }>();
/** Sign-ins with a code, by device code: email is set once the person has signed in on the page. */
const devices = new Map<string, { userCode: string; scope: string; until: number; interval: number; lastAsk: number;
  email?: string; denied?: boolean }>();

const b64url = (b: Buffer): string => b.toString('base64url');
const send = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void => {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};
const oauthError = (res: ServerResponse, error: string, description: string, status = 400): void =>
  send(res, status, { error, error_description: description });
const page = (res: ServerResponse, status: number, html: string): void =>
  send(res, status, `<!doctype html><meta charset=utf-8><title>Test sign-in</title><body style="font: 16px system-ui; margin: 4em auto; max-width: 30em">${html}`,
    { 'content-type': 'text/html; charset=utf-8' });
const escape = (t: string): string => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Who signs in: the --also person a login_hint names, else --email. */
function person(hint: string | null): string {
  const h = (hint || '').toLowerCase();
  return a.also!.some((e) => e.toLowerCase() === h) ? h : a.email!;
}

/** The form body of a POST, or null once it has answered an error. */
async function form(req: IncomingMessage, res: ServerResponse): Promise<URLSearchParams | null> {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 16_384) { oauthError(res, 'invalid_request', 'body too large'); return null; }
  }
  if (!String(req.headers['content-type'] || '').startsWith('application/x-www-form-urlencoded')) {
    oauthError(res, 'invalid_request', 'use application/x-www-form-urlencoded');
    return null;
  }
  return new URLSearchParams(body);
}

/** A loopback redirect (RFC 8252: any port) or the apps' claimed scheme. */
function allowedRedirect(uri: string): boolean {
  if (uri === 'agentoffice://callback') return true;
  try {
    const u = new URL(uri);
    return u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === '[::1]') && !u.username && !u.password;
  } catch { return false; }
}

async function tokens(g: Grant): Promise<Record<string, unknown>> {
  const sub = 'dev-' + createHash('sha256').update(g.email).digest('hex').slice(0, 16);
  const now = Math.floor(Date.now() / 1000);
  const common = { sub, email: g.email, email_verified: true };
  const access = await new SignJWT({ ...common, scope: g.scope, client_id: CLIENT_ID })
    .setProtectedHeader({ alg: 'RS256', kid: jwk.kid }).setIssuer(issuer).setAudience(a.audience || CLIENT_ID)
    .setIssuedAt(now).setExpirationTime(now + TTL).sign(privateKey);
  const id = await new SignJWT({ ...common, ...(g.nonce ? { nonce: g.nonce } : {}) })
    .setProtectedHeader({ alg: 'RS256', kid: jwk.kid }).setIssuer(issuer).setAudience(CLIENT_ID)
    .setIssuedAt(now).setExpirationTime(now + TTL).sign(privateKey);
  const out: Record<string, unknown> = { access_token: access, id_token: id, token_type: 'Bearer', expires_in: TTL, scope: g.scope };
  if (g.scope.split(' ').includes('offline_access')) {
    const rt = b64url(randomBytes(32));
    refreshTokens.set(rt, { email: g.email, scope: g.scope, until: Date.now() + REFRESH_TTL_MS });
    out.refresh_token = rt;
  }
  return out;
}

function authorize(url: URL, res: ServerResponse): void {
  const q = url.searchParams;
  const redirect = q.get('redirect_uri') || '';
  // errors before the redirect is known to be the client's are shown here, never sent to an unchecked address
  if (q.get('client_id') !== CLIENT_ID) return send(res, 400, 'unknown client_id', { 'content-type': 'text/plain' });
  if (!allowedRedirect(redirect)) return send(res, 400, 'redirect_uri must be a loopback address or agentoffice://callback', { 'content-type': 'text/plain' });
  const back = new URL(redirect);
  const state = q.get('state');
  const reply = (params: Record<string, string>): void => {
    for (const [k, v] of Object.entries(params)) back.searchParams.set(k, v);
    if (state) back.searchParams.set('state', state);
    back.searchParams.set('iss', issuer);
    res.writeHead(302, { location: back.toString(), 'cache-control': 'no-store' });
    res.end();
  };
  if (q.get('response_type') !== 'code') return reply({ error: 'unsupported_response_type' });
  if (q.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(q.get('code_challenge') || '')) {
    return reply({ error: 'invalid_request', error_description: 'PKCE with S256 is required' });
  }
  if (a.deny) return reply({ error: 'access_denied', error_description: 'The sign-in was refused.' });
  const code = b64url(randomBytes(24));
  codes.set(code, { email: person(q.get('login_hint')), scope: q.get('scope') || 'openid', nonce: q.get('nonce') || undefined, redirect,
    challenge: q.get('code_challenge')!, until: Date.now() + CODE_TTL_MS });
  reply({ code });
}

/** Starts a sign-in with a code (RFC 8628 3.1-3.2). */
async function deviceCode(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const f = await form(req, res);
  if (!f) return;
  if (f.get('client_id') !== CLIENT_ID) return oauthError(res, 'invalid_client', 'unknown client', 401);
  if (a['no-device']) return oauthError(res, 'unauthorized_client', 'This client may not sign in with a code.');
  const letters = [...randomBytes(8)].map((b) => USER_CODE_LETTERS[b % USER_CODE_LETTERS.length]).join('');
  const userCode = `${letters.slice(0, 4)}-${letters.slice(4)}`;
  const device = b64url(randomBytes(24));
  devices.set(device, { userCode, scope: f.get('scope') || 'openid', until: Date.now() + DEVICE_TTL_S * 1000,
    interval: DEVICE_INTERVAL_S, lastAsk: 0 });
  send(res, 200, { device_code: device, user_code: userCode, verification_uri: issuer + '/device',
    verification_uri_complete: `${issuer}/device?user_code=${encodeURIComponent(userCode)}`, expires_in: DEVICE_TTL_S,
    interval: DEVICE_INTERVAL_S });
}

/** The person's page for a code: signs in at once, without a password (or refuses with --deny). Without a code, a
 *  form to type one. */
function devicePage(url: URL, res: ServerResponse): void {
  const typed = url.searchParams.get('user_code');
  if (typed === null) {
    return page(res, 200, '<h2>Test sign-in</h2><form>Code: <input name="user_code" autofocus> <button>Sign in</button></form>');
  }
  const want = typed.toUpperCase().replace(/[^A-Z]/g, '');
  const d = [...devices.values()].find((x) => x.userCode.replace('-', '') === want && x.until > Date.now() && !x.email && !x.denied);
  if (!d) return page(res, 400, '<p>That code is not known, or it has run out.</p>');
  if (a.deny) {
    d.denied = true;
    return page(res, 200, '<p>The sign-in was refused.</p>');
  }
  d.email = person(url.searchParams.get('login_hint'));
  page(res, 200, `<p>Signed in as ${escape(d.email)}. Go back to Agent Office.</p>`);
}

async function token(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const f = await form(req, res);
  if (!f) return;
  if (f.get('client_id') !== CLIENT_ID) return oauthError(res, 'invalid_client', 'unknown client', 401);
  if (f.get('grant_type') === 'authorization_code') {
    const c = codes.get(f.get('code') || '');
    codes.delete(f.get('code') || '');   // single use, whatever happens next
    if (!c || c.until < Date.now()) return oauthError(res, 'invalid_grant', 'unknown or expired code');
    if (c.redirect !== f.get('redirect_uri')) return oauthError(res, 'invalid_grant', 'redirect_uri does not match');
    const verifier = f.get('code_verifier') || '';
    if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || b64url(createHash('sha256').update(verifier).digest()) !== c.challenge) {
      return oauthError(res, 'invalid_grant', 'code_verifier does not match');
    }
    return send(res, 200, await tokens(c));
  }
  if (f.get('grant_type') === 'refresh_token') {
    const rt = f.get('refresh_token') || '';
    const g = refreshTokens.get(rt);
    refreshTokens.delete(rt);   // rotated on every use
    if (!g || g.until < Date.now()) return oauthError(res, 'invalid_grant', 'unknown or expired refresh token');
    return send(res, 200, await tokens(g));
  }
  if (f.get('grant_type') === DEVICE_GRANT) {
    // RFC 8628 3.4-3.5: pending until the person has signed in on the page; asking too often slows the app down
    const device = f.get('device_code') || '';
    const d = devices.get(device);
    if (!d) return oauthError(res, 'invalid_grant', 'unknown device code');
    if (d.until < Date.now()) { devices.delete(device); return oauthError(res, 'expired_token', 'The code has run out.'); }
    if (d.denied) { devices.delete(device); return oauthError(res, 'access_denied', 'The sign-in was refused.'); }
    const early = Date.now() - d.lastAsk < d.interval * 1000 - 250;
    d.lastAsk = Date.now();
    if (!d.email) {
      if (early) { d.interval += 5; return oauthError(res, 'slow_down', 'Ask less often.'); }
      return oauthError(res, 'authorization_pending', 'The person has not signed in yet.');
    }
    devices.delete(device);   // single use
    return send(res, 200, await tokens({ email: d.email, scope: d.scope }));
  }
  oauthError(res, 'unsupported_grant_type', 'authorization_code, refresh_token or device_code');
}

const server = createServer((req, res) => {
  const url = new URL(req.url || '/', issuer);
  if (req.method === 'GET' && url.pathname === '/.well-known/openid-configuration') {
    return send(res, 200, {
      issuer, authorization_endpoint: issuer + '/authorize', token_endpoint: issuer + '/token', jwks_uri: issuer + '/jwks',
      device_authorization_endpoint: issuer + '/device/code',
      response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token', DEVICE_GRANT],
      code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: ['openid', 'email', 'profile', 'offline_access'], subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['RS256'], authorization_response_iss_parameter_supported: true,
    });
  }
  if (req.method === 'GET' && url.pathname === '/jwks') return send(res, 200, { keys: [jwk] });
  if (req.method === 'GET' && url.pathname === '/authorize') return authorize(url, res);
  if (req.method === 'POST' && url.pathname === '/token') { void token(req, res); return; }
  if (req.method === 'POST' && url.pathname === '/device/code') { void deviceCode(req, res); return; }
  if (req.method === 'GET' && url.pathname === '/device') return devicePage(url, res);
  send(res, 404, { error: 'not_found' });
});
server.listen(Number(a.port), '127.0.0.1', () => {
  const port = (server.address() as AddressInfo).port;
  issuer = `http://127.0.0.1:${port}`;
  process.stdout.write(JSON.stringify({ issuer, port }) + '\n');
});
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => server.close(() => process.exit(0)));
