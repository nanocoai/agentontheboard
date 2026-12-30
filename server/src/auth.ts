// Sign-in (spec/docs/auth.md). OIDC: bearer tokens are checked against the issuer's JWKS (signature, iss, aud,
// exp, which is required, and nbf) and mapped to a person by a configured claim. github: the office is the issuer
// (oauth.ts) and checks its own tokens. none: a demo office; every request is anonymous and read-only, or acts as
// the configured viewer. Tokens are never logged.
// With auth.add_members (oidc) someone the provider signs in who is nobody yet joins at that first sign-in, unless the
// world is full: the provider decides who may sign in (a hosting service that keeps each office's members). With
// auth.backchannel_url the server reads the provider's metadata and keys there instead of at the issuer's address (the
// runtime's fetchHub: runtime.ts).
import { createLocalJWKSet, jwtVerify, type JSONWebKeySet, type JWTPayload } from 'jose';
import type { Office } from './office.ts';
import type { AuthConfig } from './config.ts';
import type { Viewer } from './types.ts';
import { log, errMsg } from './log.ts';
import { hearGithubNames } from './github-names.ts';
import { fullText } from './world.ts';
import { isGameMasterName } from './gm/names.ts';
import { oneLineName } from './one-line.ts';
import { deadline } from './web.ts';
import { claimNamespace, madeBy, TAKEN_OUT } from './member-changes.ts';

/** Seconds of clock difference allowed between the identity provider and this server. */
const CLOCK_TOLERANCE_S = 30;

/** The client a token was issued to: `client_id` (RFC 9068), `azp`, `cid` (Okta) or `appid` (Microsoft Entra ID's
 * v1 tokens); an ID token's one audience is its client too (OpenID Connect Core 2). */
export function clientOf(claims: JWTPayload, idToken: boolean): string | undefined {
  for (const k of ['client_id', 'azp', 'cid', 'appid']) { const v = claims[k]; if (typeof v === 'string' && v) return v; }
  const aud = claims.aud;
  if (idToken && typeof aud === 'string' && aud) return aud;
  if (idToken && Array.isArray(aud) && aud.length === 1 && typeof aud[0] === 'string') return aud[0];
  return undefined;
}

let warnedNoClient = false;
/** Why an oidc token may not open the admin page's API, or null. The office's own pages (`auth.web_client_id`, a
 * client of their own) never can; nor can a token that names no client then, since it cannot show it is not theirs
 * (said once in the log). */
export function notForAdmin(a: AuthConfig, client: string | undefined): string | null {
  if (a.type !== 'oidc' || !a.web_client_id || a.web_client_id === a.client_id) return null;
  if (client) return client === a.web_client_id ? 'Use the admin page for this.' : null;
  if (!warnedNoClient) {
    warnedNoClient = true;
    log.warn('a token names no client (client_id, azp, cid or appid), so it cannot open the admin page\'s API while the office\'s pages have a client of their own (auth.web_client_id)');
  }
  return 'This sign-in does not say which app it is from, so it cannot open the admin page here. Ask the office\'s operator.';
}
/** How long the provider's metadata and keys are kept (the pages' sign-in reads its endpoints there). */
const DOCS_MAX_AGE_MS = 10 * 60_000;
/** A key set is fetched again for a key it does not have (the provider may have a new one) at most this often. */
const KEYS_COOLDOWN_MS = 30_000;
/** After a discovery document read before could not be read again, the key path keeps the one read before and reads it
 *  again at most this often. */
const METADATA_RETRY_MS = 30_000;
/** How long one fetch of the metadata, and of the keys, may take. */
const METADATA_TIMEOUT_MS = 10_000, KEYS_TIMEOUT_MS = 5_000;
/** How long the key path waits for a discovery document read again when it has the one read before: then it goes on
 *  with that one, and the read goes on by itself (up to METADATA_TIMEOUT_MS) and keeps what it gets. So a provider whose
 *  document does not answer adds this wait at most once every METADATA_RETRY_MS, not METADATA_TIMEOUT_MS. */
const METADATA_KEPT_WAIT_MS = 2_000;
/** The most providers an IssuerDocs keeps (a host has one, or a few). */
const DOCS_MAX_ENTRIES = 16;

type HubFetch = (url: string, init?: RequestInit) => Promise<Response>;

/** The provider's public documents a sign-in is checked with: its discovery document and its key set (JWKS), fetched
 *  through the runtime's fetchHub and kept DOCS_MAX_AGE_MS. They name nothing of an office: the same for every office of
 *  one provider. So a host that runs many offices may keep one for all of them (a World: one per isolate, given as
 *  Runtime.issuerDocs); an office without one keeps its own (Node). Each document is kept by the provider's address
 *  and how it is reached (its back channel), frozen; the fetch is the caller's, never kept.
 *  `shareFetches`: callers at once wait for one fetch of a document (one office's calls); off where callers are
 *  separate objects whose events must not wait on each other's I/O (a Durable Object's). */
export class IssuerDocs {
  /** `failed`: when a read after `at` failed (the key path then keeps `doc` METADATA_RETRY_MS). */
  private meta = new Map<string, { at: number; doc: ProviderMetadata; failed: number }>();
  private jwks = new Map<string, { at: number; set: JSONWebKeySet }>();
  private pendingMeta = new Map<string, Promise<ProviderMetadata>>();
  private pendingKeys = new Map<string, Promise<JSONWebKeySet>>();
  private shareFetches: boolean;
  private now: () => number;
  constructor(o: { shareFetches?: boolean; now?: () => number } = {}) {
    this.shareFetches = o.shareFetches ?? true;
    this.now = o.now ?? (() => Date.now());
  }

  /** The discovery document at `issuer` (no trailing slash): its issuer must be `issuer`. `key`: the provider and how
   *  it is reached. `lastGood` (the key path): when it cannot be read again (an HTTP error, another issuer, or no
   *  answer in METADATA_KEPT_WAIT_MS), the one read before, read again at most every METADATA_RETRY_MS; so sign-ins are
   *  checked with the provider's keys as long as they answer. Otherwise such a read throws. */
  async metadata(key: string, issuer: string, fetch: HubFetch, lastGood = false): Promise<ProviderMetadata> {
    const kept = this.meta.get(key), now = this.now();
    if (kept && (now - kept.at < DOCS_MAX_AGE_MS || (lastGood && now - kept.failed < METADATA_RETRY_MS))) return kept.doc;
    const read = this.share(this.pendingMeta, key, () => this.fetchMetadata(key, issuer, fetch));
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!lastGood || !kept) return await read;
      // the key path, with the one read before: no answer in METADATA_KEPT_WAIT_MS counts as a failed read (the read
      // goes on, and keeps a new document if one comes)
      const waited = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), METADATA_KEPT_WAIT_MS); });
      const doc = await Promise.race([read, waited]);
      if (doc) return doc;
      const before = this.meta.get(key) ?? kept;
      // another read kept a new one meanwhile (a World's objects each read their own): that one, and no failure
      if (this.now() - before.at < DOCS_MAX_AGE_MS) return before.doc;
      if (before.failed === -Infinity) log.warn('the provider\'s discovery document did not answer in time: sign-ins are checked with the one read before until it does', { waited_ms: METADATA_KEPT_WAIT_MS });
      before.failed = Math.max(before.failed, this.now());
      return before.doc;
    } catch (e) {
      const before = lastGood ? this.meta.get(key) : undefined;
      if (!before) throw e;
      return before.doc;
    } finally { clearTimeout(timer); }
  }

  /** The key set at `uri`. `fresh`: a token names a key it does not have, so it is fetched again, unless it was fetched
   *  in the last KEYS_COOLDOWN_MS (a token with a made-up key id then costs no fetch). */
  async keys(key: string, uri: string, fetch: HubFetch, fresh = false): Promise<JSONWebKeySet> {
    const kept = this.jwks.get(key), age = kept ? this.now() - kept.at : Infinity;
    if (kept && age < DOCS_MAX_AGE_MS && !(fresh && age >= KEYS_COOLDOWN_MS)) return kept.set;
    return this.share(this.pendingKeys, key, () => this.fetchKeys(key, uri, fetch));
  }

  /** `fetch()`, or with shareFetches the one already on its way for `key`. */
  private share<T>(pending: Map<string, Promise<T>>, key: string, fetch: () => Promise<T>): Promise<T> {
    if (!this.shareFetches) return fetch();
    let p = pending.get(key);
    if (!p) {
      p = fetch().finally(() => pending.delete(key));
      pending.set(key, p);
    }
    return p;
  }

  /** Reads the discovery document and keeps it. A failed read is noted on the one kept when it started (metadata's
   *  `lastGood`); the first of a run of them is logged. */
  private async fetchMetadata(key: string, issuer: string, fetch: HubFetch): Promise<ProviderMetadata> {
    const before = this.meta.get(key);
    try {
      const limit = deadline(METADATA_TIMEOUT_MS);
      let doc: ProviderMetadata;
      try {
        const res = await fetch(issuer + '/.well-known/openid-configuration', { signal: limit.signal });
        if (!res.ok) {
          await res.body?.cancel().catch(() => {});
          throw new Error(`OIDC discovery failed (HTTP ${res.status})`);
        }
        doc = (await res.json()) as ProviderMetadata;
      } finally { limit.done(); }
      if (typeof doc?.issuer !== 'string' || trim(doc.issuer) !== issuer) throw new Error('OIDC discovery names another issuer');
      keep(this.meta, key, { at: this.now(), doc: frozen(doc), failed: -Infinity });
      return doc;
    } catch (e) {
      // one another read kept while this one was on its way (a World's objects each read their own) is newer than this
      // read: its failure says nothing about that one
      const kept = this.meta.get(key);
      if (kept && kept === before) {
        if (kept.failed === -Infinity) log.warn('the provider\'s discovery document could not be read again: sign-ins are checked with the one read before until it can be', { reason: errMsg(e).slice(0, 120) });
        kept.failed = this.now();
      }
      throw e;
    }
  }

  private async fetchKeys(key: string, uri: string, fetch: HubFetch): Promise<JSONWebKeySet> {
    const limit = deadline(KEYS_TIMEOUT_MS);
    let set: unknown;
    try {
      const res = await fetch(uri, { method: 'GET', signal: limit.signal, redirect: 'manual', headers: { accept: 'application/json, application/jwk-set+json' } });
      if (res.status !== 200) {
        await res.body?.cancel().catch(() => {});
        throw new Error(`the provider's keys could not be read (HTTP ${res.status})`);
      }
      set = await res.json();
    } finally { limit.done(); }
    const keys = (set as { keys?: unknown } | null)?.keys;
    if (!Array.isArray(keys) || !keys.every((k) => !!k && typeof k === 'object' && !Array.isArray(k))) throw new Error('the provider\'s keys are not a key set');
    keep(this.jwks, key, { at: this.now(), set: frozen(set as JSONWebKeySet) });
    return set as JSONWebKeySet;
  }
}

/** Keeps `value` under `key`, the oldest going past DOCS_MAX_ENTRIES. */
function keep<T>(m: Map<string, T>, key: string, value: T): void {
  m.delete(key);
  m.set(key, value);
  while (m.size > DOCS_MAX_ENTRIES) m.delete(m.keys().next().value!);
}

/** A JSON document no caller can change (it is kept for others). */
function frozen<T>(v: T): T {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) { for (const x of Object.values(v)) frozen(x); Object.freeze(v); }
  return v;
}

/** A checked sign-in: who it is, and until when (ms; null when it does not expire, e.g. auth none). Also its sign-in
 * family (the token's sid, when it has one) and the client it was made for (the apps', or the office's own pages':
 * oauth.ts WEB_PAGE with auth github, auth.web_client_id with oidc). */
export interface Session { viewer: Viewer; expiresAt: number | null; family?: string; client?: string }

/** The provider's metadata that the office uses (an OpenID Provider's discovery document). */
export interface ProviderMetadata { issuer: string; authorization_endpoint?: string; token_endpoint?: string; revocation_endpoint?: string; jwks_uri?: string }

export class AuthError extends Error {
  status: number;
  /** A code the apps act on (world_full), sent with the message. */
  code?: string;
  constructor(status: number, message: string, code?: string) { super(message); this.status = status; if (code) this.code = code; }
}

/** A join refused because the world has max_players people (spec/docs/model.md, Joining): 403 with code world_full. */
export class WorldFullError extends AuthError {
  constructor(players: number, max: number) { super(403, fullText(players, max), 'world_full'); }
}

const trim = (u: string): string => u.replace(/\/+$/, '');

/** Where this server itself calls an address of the provider: with auth.backchannel_url, an address on the issuer's
 * origin goes to the same path on the back channel's origin; any other address is called as it is. */
export function backchannel(a: AuthConfig, url: string): string {
  if (!a.backchannel_url || !a.issuer) return url;
  try {
    const u = new URL(url), iss = new URL(a.issuer), b = new URL(a.backchannel_url);
    return u.origin === iss.origin ? b.origin + u.pathname + u.search : url;
  } catch { return url; }
}

/** A person's name from a sign-in's claims, for someone who joins at their first sign-in (spec/docs/model.md,
 * "Joining"): the name claim, else the part of the email address before the @. On one line (one-line.ts: no control
 * character, line break or direction control), at most 80. Cleaned, never refused: nobody can fix the name their
 * identity provider sends, and nobody is kept from signing in by it. */
export function nameFromClaims(c: JWTPayload): string {
  const email = typeof c.email === 'string' && c.email.includes('@') ? c.email.split('@')[0] : '';
  for (const v of [c.name, email]) {
    const s = oneLineName(v, 80);
    // the Game Master's name is its own (gm/names.ts): someone called so gets the next name
    if (s && !isGameMasterName(s)) return s;
  }
  return 'Player';
}

export class Auth {
  private o: Office;
  private docs: IssuerDocs;
  /** The key set as last read from `docs`, made into keys once (it changes when the provider's set does). */
  private local: { set: JSONWebKeySet; keys: ReturnType<typeof createLocalJWKSet> } | null = null;
  private fetch: HubFetch = (url, init) => this.o.runtime.fetchHub(url, init);
  constructor(office: Office) { this.o = office; this.docs = office.runtime.issuerDocs ?? new IssuerDocs(); }

  /** The provider's discovery document (oidc), kept 10 minutes. Its issuer must be the configured one. `lastGood` (the
   *  key path): the one read before when it cannot be read again (IssuerDocs.metadata). */
  async metadata(lastGood = false): Promise<ProviderMetadata> {
    const a = this.o.cfg.auth;
    return this.docs.metadata(`${a.issuer}|${a.backchannel_url || ''}`, trim(a.issuer!), this.fetch, lastGood);
  }

  /** The provider's keys, kept 10 minutes; `fresh`: a token names a key they do not have (fetched again, at most every
   *  30 seconds). */
  private async keys(fresh = false): Promise<ReturnType<typeof createLocalJWKSet>> {
    const a = this.o.cfg.auth;
    let uri = a.jwks_uri;
    if (!uri) {
      // the document read before, when it cannot be read again: its keys still check sign-ins while they answer
      uri = (await this.metadata(true)).jwks_uri;
      if (!uri) throw new Error('OIDC discovery has no jwks_uri');
    }
    const set = await this.docs.keys(`${a.issuer}|${uri}|${a.backchannel_url || ''}`, uri, this.fetch, fresh);
    if (this.local?.set !== set) this.local = { set, keys: createLocalJWKSet(set) };
    return this.local.keys;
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
    if (a.type === 'github') return this.o.issuer.session(token);
    let claims: JWTPayload;
    try {
      // an ID token's audience is the client it was issued to: the apps' client id, or the pages' own (the office's
      // pages sign in with auth.web_client_id); an access token's is the API audience when there is one
      const audience = a.token === 'id'
        ? [a.client_id || a.audience, a.type === 'oidc' ? a.web_client_id : undefined].filter((x): x is string => !!x)
        : a.audience || a.client_id;
      // a token must say when it ends: one without exp would sign in (and keep a live socket open) for ever
      const opts = { issuer: a.issuer, audience, clockTolerance: CLOCK_TOLERANCE_S, requiredClaims: ['exp'] };
      try {
        claims = (await jwtVerify(token, await this.keys(), opts)).payload;
      } catch (e) {
        // a key the kept set does not have: the provider may have a new one (no new set: the same answer)
        if ((e as { code?: string })?.code !== 'ERR_JWKS_NO_MATCHING_KEY') throw e;
        const before = this.local;
        const keys = await this.keys(true);
        if (this.local === before) throw e;
        claims = (await jwtVerify(token, keys, opts)).payload;
      }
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
    const ns = claimNamespace(a);
    // what the provider told the office of this person since (member-changes.ts): a sign-in made at or before their
    // removal is refused, before anything else (with add_members it would bring them back as someone new), and one made
    // at or before the end of their admin role makes them no admin by its claim. A token that does not say when it was
    // made counts as made before. Where the office's people are kept elsewhere (Runtime.members), a removal its own
    // admin page made that is not passed on yet refuses every sign-in of theirs (there they are still in, and can sign
    // in again), and an end of an admin role not passed on yet makes them no admin by any claim.
    const told = this.o.memberChanges.of(`${ns}:${value}`);
    if (told && madeBy(claims.iat, told.removed)) throw new AuthError(401, 'Your sign-in has ended. Sign in again.');
    if (told?.waits.includes('removed')) throw new AuthError(403, TAKEN_OUT);
    let person = this.o.ids.resolve(`${ns}:${value}`, 'auth', claim);
    // nobody yet, and the provider decides who may sign in: they join now, unless the world is full (403 world_full;
    // nothing is awaited between the look-up and the add, so two requests at once add one person)
    if (!person && a.add_members) {
      try { person = this.o.addSignedIn(ns, value, nameFromClaims(claims)); }
      catch (e) {
        if (e instanceof AuthError) throw e;
        log.error('sign-in: could not add a member', { error: errMsg(e) });
        throw new AuthError(500, 'This office could not add you. Ask an admin.');
      }
    }
    if (!person) throw new AuthError(403, 'You are not a member of this office.');
    let admin = this.o.cfg.admins.includes(person), byClaim = false;
    if (a.admin_claim && !(told && (madeBy(claims.iat, told.not_admin) || told.waits.includes('not_admin')))) {
      const v = claims[a.admin_claim];
      const vals = Array.isArray(v) ? v.map(String) : typeof v === 'string' ? [v] : [];
      byClaim = vals.some((x) => (a.admin_values || []).includes(x));
      admin ||= byClaim;
    }
    // the newest sign-in let in, where the office hears the changes of its people from elsewhere: a removal told later
    // that came before it changes nothing (member-changes.ts)
    if (this.o.runtime.members) {
      this.o.memberChanges.seen(`${ns}:${value}`, claims.iat, byClaim, told);
      // (only there: anywhere else a provider may let its people write such a claim themselves)
      hearGithubNames(this.o, [{ person, login: claims.github_login, number: claims.github_id, at: claims.github_at }]);
    }
    const client = clientOf(claims, a.token === 'id');
    // the sign-in family: the provider's session id of this client's sign-in (a provider may give one browser's
    // sign-ins to all its clients one sid: with the client in it, signing out of a page ends that page's sockets only)
    const sid = typeof claims.sid === 'string' && claims.sid ? claims.sid : '';
    return {
      viewer: { person, member: true, admin }, expiresAt: (Number(claims.exp) + CLOCK_TOLERANCE_S) * 1000,
      ...(sid ? { family: `${client || ''}#${sid}` } : {}), ...(client ? { client } : {}),
    };
  }
}
