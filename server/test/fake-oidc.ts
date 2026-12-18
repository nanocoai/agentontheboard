// A stand-in OpenID Connect provider for the tests of the pages' sign-in through a provider (rp.ts), as fake-github.ts
// stands in for GitHub: its metadata, its keys, the authorization endpoint (it signs in the person a test names, at
// once, and says who it is: RFC 9207's iss), the token endpoint (a code with PKCE S256, and refresh tokens that turn
// over at each use) and revocation (the client says who it is there too). Access tokens are JWTs as RFC 9068 makes
// them: client_id and the sign-in's sid; ID tokens have the client as their audience and no client_id.
// It may answer at another address than its issuer (`issuer`: a public name the tests' browser maps here), as a hosting
// service's provider does for the offices next to it (auth.backchannel_url). Everything in it is made up.
import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createHash, randomBytes } from 'node:crypto';
import { generateKeyPair, exportJWK, SignJWT, type CryptoKey } from 'jose';

export interface OidcPerson { sub: string; name?: string; email?: string; email_verified?: boolean }
interface Grant { person: OidcPerson; client: string; sid: string }

const rnd = (n = 18): string => randomBytes(n).toString('base64url');

export class FakeOidc {
  server: Server | null = null;
  /** where it listens (http://127.0.0.1:<port>) */
  url = '';
  /** its issuer: `url`, or the public address given */
  issuer = '';
  /** who signs in next; null answers access_denied */
  as: OidcPerson | null = { sub: 'u-1001', name: 'Ada Park', email: 'ada@example.com', email_verified: true };
  /** access tokens' life, seconds */
  ttl = 600;
  /** the token endpoint answers 503 (the provider out of reach) */
  down = false;
  /** where its metadata says its token endpoint is, when not at its issuer (a provider whose tokens come from another
   *  host): only the metadata says so */
  tokenAt = '';
  /** its discovery document answers only once this is done (a provider that is slow, or does not answer) */
  metaWait: Promise<void> | null = null;
  /** the clients it knows, with their return addresses' prefix ('' takes any) */
  clients = new Map<string, string>();
  /** a client's secret: it must then say who it is (HTTP Basic) */
  secrets = new Map<string, string>();
  /** the paths it was asked at, in order */
  calls: string[] = [];
  /** refresh tokens revoked (RFC 7009), revocations refused (the client did not say who it is), and refreshes made */
  revoked: string[] = [];
  revokeRefused = 0;
  /** access tokens carry client_id (false: a provider whose tokens name no client) */
  clientClaim = true;
  refreshes = 0;
  /** every token it gave (the tests check that none reaches a log) */
  given: string[] = [];
  private audience: string;
  private priv: CryptoKey | null = null;
  private jwk: Record<string, unknown> = {};
  private codes = new Map<string, Grant & { redirect: string; challenge: string; until: number }>();
  private refresh = new Map<string, Grant>();
  private ended = new Set<string>();
  private publicIssuer: string | undefined;

  constructor(o: { audience: string; issuer?: string }) { this.audience = o.audience; this.publicIssuer = o.issuer; }

  async start(): Promise<this> {
    const { privateKey, publicKey } = await generateKeyPair('ES256');
    this.priv = privateKey;
    this.jwk = { ...(await exportJWK(publicKey)), kid: 'fake-1', alg: 'ES256', use: 'sig' };
    this.server = createServer((req, res) => { this.handle(req, res).catch((e) => { res.writeHead(500); res.end(String(e)); }); });
    await new Promise<void>((ok) => this.server!.listen(0, '127.0.0.1', ok));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    this.issuer = this.publicIssuer || this.url;
    return this;
  }
  async stop(): Promise<void> {
    if (!this.server) return;
    this.server.closeAllConnections();
    await new Promise<void>((ok) => this.server!.close(() => ok()));
    this.server = null;
  }

  /** Ends every sign-in of a person at the provider: their refresh tokens are refused from now on. */
  endSignIns(sub: string): void { this.ended.add(sub); }

  /** An access token as the provider gives it (for tests that call the office as an app would). */
  async accessToken(person: OidcPerson, client: string, sid = rnd(9), ttl = this.ttl): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    const t = await new SignJWT({ ...(this.clientClaim ? { client_id: client } : {}), sid, scope: 'openid profile email offline_access', name: person.name, email: person.email, email_verified: person.email_verified })
      .setProtectedHeader({ alg: 'ES256', kid: 'fake-1', typ: 'at+jwt' }).setIssuer(this.issuer).setSubject(person.sub)
      .setAudience(this.audience).setIssuedAt(now).setExpirationTime(now + ttl).setJti(rnd(9)).sign(this.priv!);
    this.given.push(t);
    return t;
  }

  /** An ID token as the provider gives it: its audience is the client (OpenID Connect Core 2), with no client_id. */
  async idToken(person: OidcPerson, client: string, sid = rnd(9), ttl = this.ttl): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    const t = await new SignJWT({ sid, name: person.name, email: person.email, email_verified: person.email_verified })
      .setProtectedHeader({ alg: 'ES256', kid: 'fake-1', typ: 'JWT' }).setIssuer(this.issuer).setSubject(person.sub)
      .setAudience(client).setIssuedAt(now).setExpirationTime(now + ttl).sign(this.priv!);
    this.given.push(t);
    return t;
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const u = new URL(req.url || '/', this.url);
    this.calls.push(u.pathname);
    const json = (status: number, body: unknown): void => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
    if (u.pathname === '/.well-known/openid-configuration') {
      if (this.metaWait) await this.metaWait;
      return json(200, {
        issuer: this.issuer, authorization_endpoint: `${this.issuer}/authorize`, token_endpoint: `${this.tokenAt || this.issuer}/token`,
        revocation_endpoint: `${this.issuer}/revoke`, jwks_uri: `${this.issuer}/jwks`, response_types_supported: ['code'],
        code_challenge_methods_supported: ['S256'], authorization_response_iss_parameter_supported: true,
      });
    }
    if (u.pathname === '/jwks') return json(200, { keys: [this.jwk] });
    if (u.pathname === '/authorize') {
      const q = u.searchParams, client = q.get('client_id') || '', redirect = q.get('redirect_uri') || '';
      const prefix = this.clients.get(client);
      if (prefix === undefined || (prefix && !redirect.startsWith(prefix))) return json(400, { error: 'invalid_request', error_description: 'unknown client or return address' });
      if (q.get('response_type') !== 'code' || q.get('code_challenge_method') !== 'S256' || !q.get('code_challenge')) return json(400, { error: 'invalid_request' });
      const back = new URL(redirect);
      back.searchParams.set('state', q.get('state') || '');
      back.searchParams.set('iss', this.issuer);
      if (!this.as) back.searchParams.set('error', 'access_denied'), back.searchParams.set('error_description', 'You are not in this world.');
      else {
        const code = rnd();
        this.codes.set(code, { person: this.as, client, sid: rnd(9), redirect, challenge: q.get('code_challenge')!, until: Date.now() + 60_000 });
        back.searchParams.set('code', code);
      }
      res.writeHead(302, { location: back.toString() });
      return void res.end();
    }
    if (u.pathname === '/token' && req.method === 'POST') {
      if (this.down) return json(503, { error: 'temporarily_unavailable' });
      const f = new URLSearchParams(await body(req));
      const client = this.client(req, f);
      if (!client) return json(401, { error: 'invalid_client' });
      if (f.get('grant_type') === 'authorization_code') {
        const c = this.codes.get(f.get('code') || '');
        this.codes.delete(f.get('code') || '');
        const pkce = createHash('sha256').update(f.get('code_verifier') || '').digest('base64url');
        if (!c || c.until < Date.now() || c.client !== client || c.redirect !== f.get('redirect_uri') || pkce !== c.challenge) return json(400, { error: 'invalid_grant' });
        return json(200, await this.tokens(c));
      }
      if (f.get('grant_type') === 'refresh_token') {
        const old = f.get('refresh_token') || '', g = this.refresh.get(old);
        this.refresh.delete(old);
        if (!g || g.client !== client || this.ended.has(g.person.sub) || this.revoked.includes(old)) return json(400, { error: 'invalid_grant' });
        this.refreshes++;
        return json(200, await this.tokens(g));
      }
      return json(400, { error: 'unsupported_grant_type' });
    }
    if (u.pathname === '/revoke' && req.method === 'POST') {
      const f = new URLSearchParams(await body(req));
      // the client says who it is, as at the token endpoint (RFC 7009 2.1), and revokes only its own tokens
      const client = this.client(req, f);
      if (!client) { this.revokeRefused++; return json(401, { error: 'invalid_client' }); }
      const t = f.get('token') || '';
      if (this.refresh.get(t)?.client === client) { this.refresh.delete(t); this.revoked.push(t); }
      res.writeHead(200);
      return void res.end();
    }
    json(404, { error: 'not_found' });
  }

  /** The client a token request is from: HTTP Basic for one with a secret, else client_id in the form. */
  private client(req: IncomingMessage, f: URLSearchParams): string | null {
    const m = /^Basic\s+(\S+)$/i.exec(String(req.headers.authorization || ''));
    if (m) {
      const [id, secret] = Buffer.from(m[1], 'base64').toString('utf8').split(':').map(decodeURIComponent);
      return this.secrets.get(id) === secret ? id : null;
    }
    const id = f.get('client_id') || '';
    return this.clients.has(id) && !this.secrets.has(id) ? id : null;
  }

  private async tokens(g: Grant): Promise<Record<string, unknown>> {
    const refresh = rnd(24);
    this.refresh.set(refresh, g);
    this.given.push(refresh);
    return { access_token: await this.accessToken(g.person, g.client, g.sid), id_token: await this.idToken(g.person, g.client, g.sid), token_type: 'Bearer', expires_in: this.ttl, refresh_token: refresh, scope: 'openid profile email offline_access' };
  }
}

function body(req: IncomingMessage): Promise<string> {
  return new Promise((ok, no) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')));
    req.on('error', no);
  });
}
