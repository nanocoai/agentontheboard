// Sign-in (spec/docs/auth.md). OIDC: bearer tokens are checked against the issuer's JWKS (signature, iss, aud,
// exp, which is required, and nbf) and mapped to a person by a configured claim. none: a demo office; every request
// is anonymous and read-only, or acts as the configured viewer. Tokens are never logged.
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import type { Office } from './office.ts';
import type { Viewer } from './types.ts';
import { log, errMsg } from './log.ts';

/** Seconds of clock difference allowed between the identity provider and this server. */
const CLOCK_TOLERANCE_S = 30;

/** A checked sign-in: who it is, and until when (ms; null when it does not expire, e.g. auth none). */
export interface Session { viewer: Viewer; expiresAt: number | null }

export class AuthError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export class Auth {
  private o: Office;
  private jwks: ReturnType<typeof createRemoteJWKSet> | null = null;
  private jwksFor = '';
  constructor(office: Office) { this.o = office; }

  private async keys(): Promise<ReturnType<typeof createRemoteJWKSet>> {
    const a = this.o.cfg.auth;
    const key = `${a.issuer}|${a.jwks_uri}`;
    if (this.jwks && this.jwksFor === key) return this.jwks;
    let uri = a.jwks_uri;
    if (!uri) {
      const res = await fetch(a.issuer!.replace(/\/+$/, '') + '/.well-known/openid-configuration', { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`OIDC discovery failed (HTTP ${res.status})`);
      uri = ((await res.json()) as { jwks_uri?: string }).jwks_uri;
      if (!uri) throw new Error('OIDC discovery has no jwks_uri');
    }
    this.jwks = createRemoteJWKSet(new URL(uri), { cooldownDuration: 30_000, cacheMaxAge: 10 * 60_000 });
    this.jwksFor = key;
    return this.jwks;
  }

  /** The viewer for a request. `as` is the X-Office-As header (none mode with impersonate only). */
  async viewer(authorization: string | undefined, as?: string | null): Promise<Viewer> {
    return (await this.session(authorization, as)).viewer;
  }

  /** The viewer and when that sign-in stops being valid (the live socket ends then). */
  async session(authorization: string | undefined, as?: string | null): Promise<Session> {
    const a = this.o.cfg.auth;
    const admins = new Set(this.o.cfg.admins);
    if (a.type === 'none') {
      const person = (a.impersonate && as && this.o.ids.people.has(as) ? as : null) || a.viewer || null;
      return { viewer: { person, member: !!person, admin: !!person && admins.has(person) }, expiresAt: null };
    }
    const m = /^Bearer\s+(\S+)$/i.exec(authorization || '');
    if (!m) throw new AuthError(401, 'Sign in first.');
    return this.check(m[1]);
  }

  async verify(token: string): Promise<Viewer> { return (await this.check(token)).viewer; }

  private async check(token: string): Promise<Session> {
    const a = this.o.cfg.auth;
    let claims: JWTPayload;
    try {
      // an ID token's audience is always the client id; an access token's is the API audience when there is one
      const audience = a.token === 'id' ? a.client_id || a.audience : a.audience || a.client_id;
      // a token must say when it ends: one without exp would sign in (and keep a live socket open) for ever
      const { payload } = await jwtVerify(token, await this.keys(), { issuer: a.issuer, audience, clockTolerance: CLOCK_TOLERANCE_S, requiredClaims: ['exp'] });
      claims = payload;
    } catch (e) {
      log.info('token refused', { reason: errMsg(e).slice(0, 120) });
      throw new AuthError(401, 'Your sign-in is not valid or has expired.');
    }
    const claim = a.person_claim || 'email';
    const value = claims[claim];
    if (typeof value !== 'string' || !value) throw new AuthError(403, 'Your sign-in does not say who you are.');
    // an address the provider has not verified proves nothing (open sign-up lets anyone register any address);
    // providers that do not send email_verified at all are trusted with their email claim
    if (claim === 'email' && (claims.email_verified === false || claims.email_verified === 'false')) {
      throw new AuthError(403, 'Your identity provider has not verified your email address.');
    }
    const ns = a.match || (claim === 'email' ? 'email' : 'oidc');
    const person = this.o.ids.resolve(`${ns}:${value}`, 'auth', claim);
    if (!person) throw new AuthError(403, 'You are not a member of this office.');
    let admin = this.o.cfg.admins.includes(person);
    if (!admin && a.admin_claim) {
      const v = claims[a.admin_claim];
      const vals = Array.isArray(v) ? v.map(String) : typeof v === 'string' ? [v] : [];
      admin = vals.some((x) => (a.admin_values || []).includes(x));
    }
    return { viewer: { person, member: true, admin }, expiresAt: (Number(claims.exp) + CLOCK_TOLERANCE_S) * 1000 };
  }
}
