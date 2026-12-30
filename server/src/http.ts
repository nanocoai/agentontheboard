// HTTP routes (spec/docs/transport.md) on node:http: discovery, feed, actions, live socket, packs, webhooks,
// health, the admin page, and the office's board (board/: its web API at /v0/board, its MCP endpoint at /mcp and its
// page at /board); with auth.type github also the sign-in endpoints (oauth.ts), the GitHub App's webhook and the
// invite page; with a web build the office in a browser at /play (play.ts), and with the Tower's, or a class's page, at
// /world (world-page.ts). One server answers one app at a time: the setup page first when there is no office.yaml
// (setup.ts), then the office, without a restart.
import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import { createReadStream } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Office } from './office.ts';
import type { App } from './setup.ts';
import { Auth, AuthError, notForAdmin } from './auth.ts';
import { Actions } from './actions.ts';
import { LiveHub, type LiveOptions } from './live.ts';
import { snapshot, delta, etag, type FeedCtx } from './feed.ts';
import { packFile } from './packs.ts';
import { adminState, adminEdit, adminPage } from './admin.ts';
import { OPEN_PAGE } from './manager/admin-card.ts';
import { NO_AI_HERE } from './manager/manager.ts';
import { activityOn } from './activity/activity.ts';
import { SPEC, SERVER_VERSION } from './config.ts';
import { WebhookConnector } from './connectors/webhook.ts';
import { githubHook, refusedKnock, takeMessage } from './connectors/github-hook.ts';
import { OpenLimiter, WindowLimiter } from './limits.ts';
import { HttpError, readBody, sendHtml, sendPieces, inPieces, nonce, pageCsp, connectTo, redirect, clientIp, rateKey, sha256, proxiedWithoutTrust } from './web.ts';
import { joinPage, messagePage } from './pages.ts';
import { asksHomeIcon, sendHomeIcon } from './brand.ts';
import { APP_CLIENT_ID, SCOPES, WEB_PAGE } from './oauth.ts';
import { playRoutes, playLink, type PlayBuild, type PlayDeps } from './play.ts';
import { worldLink, worldPageRoutes, type WorldBuild } from './world-page.ts';
import { APP_EVENTS, LOGIN, type GhUser } from './github-app.ts';
import type { Viewer } from './types.ts';
import { log, errMsg, plainError, LogThrottle } from './log.ts';
import { Board } from './board/board.ts';
import { AgentTokens } from './board/tokens.ts';
import { boardApi, hostRefusal, type BoardDeps, type BodyKind } from './board/api.ts';
import { handleMcp } from './board/mcp.ts';
import { boardPage } from './board/page.ts';
import { fileRoutes } from './looks/api.ts';
import { worldRoutes } from './activity/api.ts';
import { WorldTable } from './world-table.ts';
import { fullText } from './world.ts';
import { actorOf, claimAdmin, memberChanged, passOn, refusals, reportChange, reports, subjectsOf, takenOutOf, waitingChanges, type MemberChange, type MemberChangeResult } from './member-changes.ts';

export interface OfficeServer { server: Server; office: Office; live: LiveHub; url: string; memberChanged: OfficeApp['memberChanged']; passOnMembers: OfficeApp['passOnMembers']; close(): Promise<void> }
/** A listening server and the app it answers with; use() swaps the app (setup → office). */
export interface Served { server: Server; url: string; use(app: App): void; close(): Promise<void> }

/** The server's own URL: server.public_url, else from the request (X-Forwarded-* only when trust_proxy is on). */
export function baseUrl(o: Office, req: IncomingMessage): string {
  if (o.cfg.server.public_url) return o.cfg.server.public_url.replace(/\/+$/, '');
  const proto = o.cfg.server.trust_proxy && typeof req.headers['x-forwarded-proto'] === 'string' ? req.headers['x-forwarded-proto'].split(',')[0].trim() : 'http';
  const host = (o.cfg.server.trust_proxy && typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'] : req.headers.host) || 'localhost';
  return `${proto}://${host}`;
}

/** The pages of the service that hosts this office (a hosted world's hub), for the apps: `hub`, its first page, where a
 *  person finds all their offices, and `invite`, the page of this office's people there (Runtime.peoplePage), at the
 *  invite link that they send to friends. None where the service does not sign the people in too (auth.issuer). */
function hubOf(o: Office): { hub?: string; invite?: string } {
  const page = o.runtime.peoplePage?.(), a = o.cfg.auth;
  if (!page || a.type !== 'oidc' || !a.issuer || !URL.canParse(page) || !URL.canParse(a.issuer)) return {};
  const invite = new URL(page);
  if (invite.origin !== new URL(a.issuer).origin) return {};
  invite.hash = 'invite';
  return { hub: new URL('/', invite).href, invite: invite.href };
}

export function discovery(o: Office, base: string): Record<string, unknown> {
  const a = o.cfg.auth;
  const auth: Record<string, unknown> = { type: a.type };
  if (a.type === 'oidc') {
    auth.issuer = a.issuer;
    if (a.client_id) auth.client_id = a.client_id;
    auth.scopes = a.scopes || ['openid', 'email', 'profile', 'offline_access'];
    if (a.audience) auth.audience = a.audience;
    if (a.redirect_uris) auth.redirect_uris = a.redirect_uris;
    if (typeof a.device_grant === 'boolean') auth.device_grant = a.device_grant;
    if (a.app_redirect === true) auth.app_redirect = true;
    // which token clients send (spec/docs/auth.md: "the server's config says which"); the admin page reads it too
    if (a.token) auth.token = a.token;
  } else if (a.type === 'github') {
    // the office is the OpenID Connect provider (oauth.ts): to the apps it is an oidc office like any other, so
    // their sign-in needs no change; people prove who they are with GitHub
    auth.type = 'oidc';
    auth.issuer = base;
    auth.client_id = a.client_id || APP_CLIENT_ID;
    auth.scopes = SCOPES;
    auth.device_grant = o.issuer.deviceOn();
    auth.provider = 'github';
  }
  const ws = base.replace(/^http/, 'ws');
  // the office's board: its web API (spec/docs/board.md) and the MCP endpoint its agents use
  const board = o.cfg.sources.some((s) => s.type === 'board' && s.enabled !== false) ? { board: '/v0/board', mcp: `${base}/mcp` } : {};
  return {
    spec_versions: [SPEC],
    server: { name: 'agent-office-server', version: SERVER_VERSION },
    // the world's theme, as the feed's office.world.theme: an app's card for an invite link says a club's words before
    // anyone signs in (the /join page shows the theme too)
    office: { name: o.cfg.office.name, ...(typeof o.cfg.office.theme === 'object' && o.cfg.office.theme.logo_url ? { logo_url: o.cfg.office.theme.logo_url } : {}), world: { theme: o.cfg.world.theme } },
    auth,
    ...hubOf(o),
    endpoints: { feed: '/v0/feed', actions: '/v0/actions', live: `${ws}/v0/live`, packs: '/v0/packs', ...(o.looks.on() ? { files: '/v0/files' } : {}), ...board },
  };
}

/** The office's app, with what its host may call: the live hub (a host's own sockets: live.ts), memberChanged, a
 *  change the identity provider tells of one of its people (member-changes.ts: a hosting service's Remove, or an admin
 *  role that ended there), and passOnMembers, which passes the admin page's changes of its people on to where they are
 *  kept (member-changes.ts passOn: Runtime.members; one pass at a time, never rejects). */
export type OfficeApp = App & { live: LiveHub; memberChanged(subject: string, change: MemberChange, at: number): MemberChangeResult; passOnMembers(now?: number): Promise<number> };

/** Actions a minute for each person; the changes of their own room (`arrange`) count apart. */
const ACTIONS_PER_MINUTE = 60;

/** Bodies that may come in at once (BoardDeps.body): from one address or person, and of each kind in the whole office. */
export const BODIES_EACH = 4, BODIES: Readonly<Record<BodyKind, number>> = { hook: 16, form: 16, app: 64 };
/** How long one more waits for its turn. GitHub waits 10 seconds for an answer, and sends a refused message no second time. */
const BODY_TURN_MS = 5_000;
/** Files that may go out to one person at once (BoardDeps.out), and how long one more waits: a page that opens asks for
 *  everybody's logos in one moment. */
export const FILES_OUT = 6;
const OUT_TURN_MS = 30_000;
/** Webhook posts without the right signature, or that broke off, that one address may send in a minute. */
const BAD_HOOKS_PER_MINUTE = 30;

/** How long the admin page waits for the list of the office's people where they are kept (the people taken out, and
 *  the admins there). */
const PEOPLE_LIST_MS = 5_000;

/** How long the admin page waits for the provider's discovery document, which names the token endpoint that the page's
 *  policy lets its script reach (tokenEndpoint). */
const ADMIN_READ_MS = 2_000;

/** The provider's token endpoint as this server read it (Auth.metadata, kept 10 minutes), for the admin page's policy;
 *  undefined when the document cannot be read, or does not come within ADMIN_READ_MS: the read goes on then, and a
 *  document that comes is kept for the next load. Before, the page came at once; a provider that does not answer must
 *  not hold it for the whole read (10 seconds). */
async function tokenEndpoint(auth: Auth): Promise<string | undefined> {
  let timer: NodeJS.Timeout | undefined;
  try {
    const doc = await Promise.race([auth.metadata(true).catch(() => null), new Promise<null>((r) => { timer = setTimeout(() => r(null), ADMIN_READ_MS); timer.unref?.(); })]);
    return doc?.token_endpoint;
  } finally { clearTimeout(timer); }
}

/** Where the office's people are kept elsewhere (member-changes.ts reports), that place's list of them (Runtime.members
 *  people): the people taken out, and the admins there (by their value there); null when it does not hear the page's
 *  changes now, or does not answer within PEOPLE_LIST_MS. */
async function peopleThere(o: Office): Promise<{ removed: Array<{ subject: string; name: string; at: number }>; admins: Set<string> } | null> {
  const host = o.runtime.members;
  if (!host || !host.hears()) return null;
  let timer: NodeJS.Timeout | undefined;
  try {
    const got = await Promise.race([host.people(), new Promise<null>((r) => { timer = setTimeout(() => r(null), PEOPLE_LIST_MS); timer.unref?.(); })]);
    if (!got || !Array.isArray(got.removed) || !Array.isArray(got.admins)) return null;
    return { removed: got.removed, admins: new Set(got.admins) };
  } catch (e) {
    log.warn('the list of the office\'s people where they are kept could not be read', { error: errMsg(e) });
    return null;
  } finally { clearTimeout(timer); }
}

/** Where the office's people are kept elsewhere (member-changes.ts reports), what the admin page shows of it: whether
 *  the viewer is one of the owners (office.yaml's admins, who stay admins there), the owners, whether that place hears
 *  the page's changes now, the people taken out there (null: not known now), the people who are admins there (their
 *  ids here: they show as admins), the admins of the office's own list who are not admins there (they act there as
 *  players: the page lets them take nobody out), the page's changes that wait, and those that place refused. */
async function membersState(o: Office, viewer: Viewer): Promise<{ state: Record<string, unknown>; admins: Set<string> }> {
  const host = o.runtime.members!, owners = o.cfg.fileAdmins ?? [];
  const hears = host.hears(), there = hears ? await peopleThere(o) : null;
  const admins = new Set<string>(), listOnly: string[] = [], waiting = waitingChanges(o);
  if (there) {
    for (const p of o.cfg.people) if (p.kind === 'human' && subjectsOf(o, p.id).some((v) => there.admins.has(v))) admins.add(p.id);
    // (one the page made an admin, whose change waits to reach that place, is listed with the changes that wait)
    const made = new Set(waiting.filter((w) => w.change === 'admin').map((w) => w.subject));
    for (const id of o.cfg.admins) if (!owners.includes(id) && !admins.has(id) && !subjectsOf(o, id).some((v) => made.has(v))) listOnly.push(id);
  }
  return {
    admins,
    state: { owner: !!viewer.person && owners.includes(viewer.person), owners, hears, removed: there ? there.removed : null, admins_there: there ? [...admins] : null, list_only: listOnly, waiting, refused: refusals(o) },
  };
}

/** Where the office's people are kept elsewhere, that place's rules for the page's changes of its people (a hosted
 *  world's hub: the owner acts on anyone, another admin on players only): office.yaml's admins (its owner) stay in the
 *  office and stay admins, only they make or end another person's admin role (an admin may put themselves on the
 *  office's list of admins, as a manager needs, but not take themselves off it: that place does not let an admin end
 *  their own role either), and another admin takes out players only. The words when refused, else null. Another admin's
 *  change that reaches that place is asked there too (placeRule). */
function passRule(o: Office, viewer: Viewer, action: 'remove' | 'admin', person: string, makeAdmin = false): string | null {
  const owners = o.cfg.fileAdmins ?? [], owner = !!viewer.person && owners.includes(viewer.person);
  if (owners.includes(person)) return action === 'remove' ? 'The world\'s owner stays in the world.' : 'The world\'s owner stays an admin.';
  if (action === 'admin') return owner || (person === viewer.person && makeAdmin) ? null : 'Only the world\'s owner makes someone else an admin, or ends an admin role.';
  const p = o.cfg.people.find((x) => x.id === person);
  if (!owner && p?.kind === 'human' && (o.cfg.admins.includes(person) || claimAdmin(o, person))) return 'Only the world\'s owner takes out an admin.';
  return null;
}

/** Before a change of an admin who is not the owner that reaches where the office's people are kept (a Remove of
 *  someone who signs in there, a Let back in): that place's list of now (peopleThere). The admin must be an admin there
 *  (an admin of the office's own list only is a player there), and the person they take out must not be one (this
 *  office sees an admin there as one only from their newest sign-in). The words when refused, also when that place does
 *  not hear the page's changes now or does not answer; else null. */
async function placeRule(o: Office, viewer: Viewer, person: string | null): Promise<string | null> {
  if (!o.runtime.members!.hears()) return 'The hub does not hear this page\'s changes now, so only the world\'s owner can do this for the moment. Try again in a few minutes.';
  const there = await peopleThere(o);
  if (!there) return 'The hub did not answer, so this page cannot check who is an admin there. Try again in a moment.';
  if (!subjectsOf(o, viewer.person ?? '').some((v) => there.admins.has(v))) return 'You are an admin of this page only: at the hub you are a player, so you cannot take people out or let them back in. Ask the world\'s owner to make you an admin on the hub\'s page.';
  if (person && subjectsOf(o, person).some((v) => there.admins.has(v))) return 'Only the world\'s owner takes out an admin.';
  return null;
}

/** The office's routes, as an app a server can answer with. `play`: the web build the office serves at /play (play.ts
 * loadPlay), or none; or a function that gives the build of now, read at each request that uses it (/play, /world and
 * /join), for a host whose build can change while it runs. `world`: the build at /world, the Tower's, or in a club or a
 * classroom the page for it (world-page.ts loadPage), in the same two ways. `live`: the live hub's options (a host
 * without timers of its own: timers false). */
export function officeApp(office: Office, opts: { play?: PlayBuild | null | (() => PlayBuild | null); world?: WorldBuild | null | (() => WorldBuild | null); live?: LiveOptions } = {}): OfficeApp {
  const auth = new Auth(office);
  const actions = new Actions(office);
  const live = new LiveHub(office, auth, opts.live);
  // hits per minute by person, address or webhook source (idle keys are forgotten; at most 10,000 keys)
  const limits = new WindowLimiter();
  const limited = (key: string, max: number): boolean => limits.limited(key, max);
  // and what is open at this moment: a body that never ends is no hit of the next minute, and still holds its memory
  const open = new OpenLimiter();
  const bodyOf: BoardDeps['body'] = async (kind, who, req, max) => {
    const late = new AbortController();
    const place = await open.wait([[`${kind} ${who}`, BODIES_EACH], [kind, BODIES[kind]]], BODY_TURN_MS, () => late.abort());
    if (!place) throw new HttpError(429, 'Too many at once. Try again in a moment.', 5);
    try { return await readBody(req, max, { signal: late.signal }); } finally { place(); }
  };
  const out: BoardDeps['out'] = async (who) => {
    const place = await open.wait([[`out ${who}`, FILES_OUT]], OUT_TURN_MS);
    if (!place) throw new HttpError(429, 'Too many files at once. Wait a moment.', 10);
    return place;
  };
  // a webhook's: whoever sends it is known only by its signature, which is over all of it. One that does not come whole
  // counts against its address, as one with a wrong signature does
  const hookBody = async (req: IncomingMessage, from: string): Promise<Buffer> => {
    try { return await bodyOf('hook', from, req); } catch (e) { if (e instanceof HttpError && e.status !== 429) limited(from, BAD_HOOKS_PER_MINUTE); throw e; }
  };
  // a GitHub event syncs the sources that read through the app, a moment later (one sync for a burst of events)
  let soonTimer: NodeJS.Timeout | null = null;
  const soon = (): void => {
    if (soonTimer) return;
    soonTimer = setTimeout(() => {
      soonTimer = null;
      for (const s of office.cfg.sources) if (s.type === 'github' && s.options?.app && office.connectors.has(s.id)) void office.syncSource(s.id);
    }, 2000);
    soonTimer.unref();
  };

  const json = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
    const s = JSON.stringify(body);
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
    res.end(s);
  };
  const cors = (req: IncomingMessage, res: ServerResponse) => {
    const origin = req.headers.origin;
    const allowed = office.cfg.server.cors_origins || [];
    if (origin && (allowed.includes('*') || allowed.includes(origin))) {
      res.setHeader('access-control-allow-origin', allowed.includes('*') ? '*' : origin);
      res.setHeader('access-control-allow-headers', 'authorization, content-type, if-none-match, x-office-as');
      res.setHeader('access-control-allow-methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader('access-control-expose-headers', 'etag');
      res.setHeader('vary', 'origin');
    }
  };
  const asOf = (req: IncomingMessage): string | null => (typeof req.headers['x-office-as'] === 'string' ? req.headers['x-office-as'] : null);
  const viewerOf = (req: IncomingMessage): Promise<Viewer> => auth.viewer(req.headers.authorization, asOf(req));
  // the pass of the admin page's changes of its people that runs (passOnMembers): one at a time
  let passRun: Promise<number> | null = null;
  const adminOf = async (req: IncomingMessage): Promise<Viewer> => {
    const a = office.cfg.auth;
    if (a.type === 'none' && a.admin_open) return { person: a.viewer || null, member: true, admin: true };
    const s = await auth.session(req.headers.authorization, asOf(req));
    // the office in a browser can do what the board page and the apps could, never what only the admin page can
    const refused = s.client === WEB_PAGE.id ? 'Use the admin page for this.' : notForAdmin(a, s.client);
    if (refused) throw new AuthError(403, refused);
    const v = s.viewer;
    if (!v.admin) throw new AuthError(v.person ? 403 : 401, !v.person ? 'Sign in to open the admin page.'
      // where the office's people are kept elsewhere (a hosted world's hub), only the owner makes admins (passRule)
      : office.runtime.peoplePage?.() ? 'Only the world\'s owner and its admins can open this page. The owner can make you an admin.'
      : 'Only the office\'s admins can open this page. An admin can make you one here (People, Make admin).');
    return v;
  };
  // the office's board: people and their agents (each with its own token) post, ask, answer and resolve
  const board = new Board(office), world = new WorldTable(office);
  const tokens = new AgentTokens(office);
  const deps: BoardDeps = { office, board, tokens, person: viewerOf, limited, over: (key, max) => limits.over(key, max), open, body: bodyOf, out };
  // the office in a browser: the web build at /play, its sign-in and its tokens, and the page at /world (the builds as they
  // are at each request)
  const now = (given: PlayBuild | null | undefined | (() => PlayBuild | null)): (() => PlayBuild | null) => (typeof given === 'function' ? given : () => given || null);
  const playNow = now(opts.play), worldNow = now(opts.world);
  const inBrowser = (): PlayDeps => ({ office, live, build: playNow(), world: worldNow(), limited });

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = new URL(req.url || '/', 'http://x');
    const path = url.pathname, method = req.method || 'GET';
    const base = baseUrl(office, req);
    // the office in a browser answers its own pages only: no CORS there, whatever cors_origins says
    if (path === '/play' || path.startsWith('/play/')) { await playRoutes(inBrowser(), req, res, url, base); return; }
    if (path === '/world' || path.startsWith('/world/')) { await worldPageRoutes(inBrowser(), req, res, url, base); return; }
    cors(req, res);
    if (method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

    // the icon that a phone puts on its home screen for these pages
    if (asksHomeIcon(path, method)) { sendHomeIcon(res, method); return; }
    if (path === '/healthz' || path === '/health') {
      const sources = Object.fromEntries(office.cfg.sources.map((s) => { const st = office.store.sourceState(s.id); return [s.id, { ok: !st.last_error, last_ok: st.last_ok }]; }));
      json(res, 200, { ok: true, version: SERVER_VERSION, office: office.cfg.office.id, cursor: office.cursor(), sockets: live.size, sources });
      return;
    }
    if (path === '/.well-known/agent-office' && method === 'GET') {
      // without public_url the URLs come from this request's headers: no cache may keep them for someone else
      json(res, 200, discovery(office, base), office.cfg.server.public_url ? { 'cache-control': 'public, max-age=300' } : {});
      return;
    }

    if (path === '/' && method === 'GET') { redirect(res, '/join', 302); return; }
    if (path === '/join' && method === 'GET') {
      const n = nonce();
      // public and secret-free: the office's name and address; cacheable when the address is fixed
      // a full world says so before anyone installs anything (people already in still get in)
      const full = office.full();
      sendHtml(res, 200, joinPage({ nonce: n, office: office.cfg.office.name, base, download: office.cfg.server.download_url, play: playLink(office, playNow(), base), world: worldLink(office, worldNow(), base), theme: office.cfg.world.theme, full: full ? fullText(full.players, full.max) : null, home: office.runtime.peoplePage?.() }), pageCsp(n),
        office.cfg.server.public_url ? { 'cache-control': 'public, max-age=60' } : {});
      return;
    }
    if (path === '/setup' || path.startsWith('/setup/')) {
      const n = nonce();
      sendHtml(res, 410, messagePage({ nonce: n, title: 'This office is set up', text: 'Setup is done and locked. On the admin page you find the invite link, see who has joined, add agents and change the office\'s settings.', links: [['Admin page', '/admin'], ['Invite page', '/join'], ['Board', '/board']] }), pageCsp(n));
      return;
    }
    if (office.cfg.auth.type === 'github' && (path === '/.well-known/openid-configuration' || path.startsWith('/oauth/'))) {
      if (await office.issuer.handle(req, res, url, base)) return;
    }
    if (path === '/hooks/github' && method === 'POST') {
      // the office's GitHub App (its messages ask for a sync), or a source that reads GitHub's messages (github-hook.ts),
      // or both: the secret that signed a message says which one it is for
      const app = office.githubApp(), gh = app?.rec.webhook_secret ? app : null, hook = githubHook(office);
      if (!gh && !hook) { json(res, 404, { error: 'This office takes no messages from GitHub.' }); return; }
      // the signature is checked before any shared limit: unsigned posts count only against their own address
      // (an address or an IPv6 /64), so they cannot use up the limit GitHub's signed deliveries need
      const from = 'hbad:' + rateKey(clientIp(req, office.cfg.server));
      if (limits.over(from, BAD_HOOKS_PER_MINUTE)) { json(res, 429, { error: 'rate limited' }, { 'retry-after': '60' }); return; }
      const raw = await hookBody(req, from);
      const header = (k: string): string | undefined => { const v = req.headers[k]; return typeof v === 'string' ? v : undefined; };
      const signature = header('x-hub-signature-256'), byApp = !!gh?.verifyWebhook(raw, signature);
      if (!byApp && !hook?.signed(raw, signature)) { limited(from, BAD_HOOKS_PER_MINUTE); json(res, 401, hook ? refusedKnock(office, signature) : { ok: false, error: 'bad signature' }); return; }
      if (limited('h:github', 600)) { json(res, 429, { error: 'rate limited' }, { 'retry-after': '5' }); return; }
      const id = header('x-github-delivery'), event = header('x-github-event') || '';
      if (!byApp) { const r = takeMessage(office, hook!, raw, { event, delivery: id, type: header('content-type') }); json(res, r.status, r.body); return; }
      // GitHub sends no timestamp, and the delivery id is not signed: a delivery is taken once by its id and once by
      // its signed body, so a copy sent again under a new id is dropped too (so is a redelivery from GitHub's page)
      const until = office.now() + 86_400_000;
      if ((id && !office.store.firstDelivery('github-app', id.slice(0, 100), until, office.now()))
        || !office.store.firstDelivery('github-app-body', sha256(raw.toString('latin1')), until, office.now())) { json(res, 200, { ok: true, duplicate: true }); return; }
      if (APP_EVENTS.includes(event) || event === 'installation_repositories' || event === 'installation') soon();
      json(res, 202, { ok: true });
      return;
    }

    // a sport world's activity, proofs on the board and the League numbers (activity/api.ts)
    if (await worldRoutes(deps, req, res, url, base)) return;
    if (await boardApi(deps, req, res, url, base)) return;
    if (await fileRoutes(deps, req, res, url)) return;
    if (path === '/mcp' && board.source()) { await handleMcp(deps, req, res, base); return; }
    if (await boardPage(deps, req, res, url, base)) return;

    if (path === '/v0/feed' && method === 'GET') {
      const viewer = await viewerOf(req);
      const ctx: FeedCtx = { office, viewer, base, now: office.now() };
      const since = url.searchParams.get('since');
      if (since) {
        const d = delta(ctx, since);
        if (!d) { res.writeHead(304, { 'cache-control': 'no-store' }); res.end(); return; }
        json(res, 200, d);
        return;
      }
      const tag = etag(ctx);
      if (req.headers['if-none-match'] === tag) { res.writeHead(304, { etag: tag, 'cache-control': 'no-cache' }); res.end(); return; }
      json(res, 200, snapshot(ctx), { etag: tag, 'cache-control': 'no-cache' });
      return;
    }

    // how fast other offices ship, for a member's page (world-table.ts)
    if (path === '/v0/world-table' && method === 'GET') {
      const v = await viewerOf(req);
      if (!v.member && office.cfg.auth.type !== 'none') { json(res, v.person ? 403 : 401, { error: 'members only' }); return; }
      const doc = await world.read();
      json(res, doc ? 200 : 404, doc ?? { error: world.url() ? 'the world table is not there now' : 'this office is in no world table' }, { 'cache-control': 'private, max-age=60' });
      return;
    }

    if (path === '/v0/actions' && method === 'POST') {
      const viewer = await viewerOf(req);
      // an anonymous caller counts by its address, as the server's other limits (behind a trusted proxy: the caller's)
      const who = viewer.person || rateKey(clientIp(req, office.cfg.server)), over = (): void => json(res, 429, { error: 'rate limited' }, { 'retry-after': '10' });
      if (limited('r:' + who, 2 * ACTIONS_PER_MINUTE)) { over(); return; }
      let body: unknown;
      try { body = JSON.parse((await bodyOf('app', who, req)).toString('utf8')); } catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(400, 'body is not JSON'); }
      // furniture that is moved around comes once a second (homes.ts): it counts by itself, or nothing else would get through
      if (limited(((body as { type?: unknown } | null)?.type === 'arrange' ? 'm:' : 'a:') + who, ACTIONS_PER_MINUTE)) { over(); return; }
      json(res, 200, await actions.apply(viewer, body as never));
      return;
    }

    let m = /^\/v0\/packs\/([^/]+)\/([^/]+)\/(.+)$/.exec(path);
    if (m && method === 'GET') {
      let id: string, version: string, name: string;
      try { [id, version, name] = [m[1], m[2], m[3]].map((x) => decodeURIComponent(x)); } catch { throw new HttpError(400, 'bad percent-encoding in the path'); }
      const f = packFile(office.cfg, id, version, name);
      if (!f) { json(res, 404, { error: 'no such pack file' }); return; }
      if (!f.public) await viewerOf(req).then((v) => { if (!v.member && office.cfg.auth.type !== 'none') throw new AuthError(403, 'members only'); });
      const tag = `"${f.sha256}"`;
      // a members-only pack is cached by the client only: 'public' would let a shared cache (a CDN, a proxy) keep the
      // signed-in answer and hand it to anyone
      const size = f.body ? f.body.length : f.size;
      const headers: Record<string, string | number> = { etag: tag, 'x-content-sha256': f.sha256, 'cache-control': `${f.public ? 'public' : 'private'}, max-age=31536000, immutable`, 'content-type': name.endsWith('.json') ? 'application/json' : 'application/octet-stream' };
      if (req.headers['if-none-match'] === tag) { res.writeHead(304, headers); res.end(); return; }
      if (size !== undefined) headers['content-length'] = size;
      // the file opens before the answer starts: one that cannot be opened (its mode changed, no file handles left) is
      // this request's 500 (serve() answers it), and a read that fails later ends this answer only
      const file = f.body ? null : createReadStream(f.path!);
      if (file) await new Promise<void>((opened, failed) => { file.once('ready', () => opened()); file.once('error', failed); });
      res.writeHead(200, headers);
      await sendPieces(res, file ?? inPieces(f.body!));
      return;
    }

    m = /^\/v0\/hooks\/([a-z0-9_-]+)$/.exec(path);
    if (m && method === 'POST') {
      const c = office.connectors.get(m[1]);
      if (!(c instanceof WebhookConnector)) { json(res, 404, { error: 'no such webhook' }); return; }
      // as at GitHub's door above: what is not signed counts against its own address, never against the tool's limit
      const from = `hbad:${m[1]}:` + rateKey(clientIp(req, office.cfg.server));
      if (limits.over(from, BAD_HOOKS_PER_MINUTE)) { json(res, 429, { error: 'rate limited' }, { 'retry-after': '60' }); return; }
      const raw = await hookBody(req, from);
      const header = (k: string): string | undefined => { const v = req.headers[k]; return typeof v === 'string' ? v : undefined; };
      const r = c.receive(raw, { delivery: header('x-office-delivery'), timestamp: header('x-office-timestamp'), signature: header('x-office-signature') });
      if (!r.ok && r.status === 401) { limited(from, BAD_HOOKS_PER_MINUTE); json(res, r.status, { ok: false, error: r.error }); return; }
      if (limited('h:' + m[1], 600)) { json(res, 429, { error: 'rate limited' }, { 'retry-after': '5' }); return; }
      if (!r.ok) { json(res, r.status, { ok: false, error: r.error }); return; }
      // the delivery id is recorded in the same transaction as what it brings: a replay is dropped, a failed
      // delivery can be sent again
      const source = m[1];
      const n = office.store.tx(() => office.store.firstDelivery(source, r.delivery, r.until, office.now()) ? office.ingest(source, r.output) : null);
      if (n === null) { json(res, 200, { ok: true, duplicate: true, accepted: 0, new: 0, cursor: office.cursor() }); return; }
      office.store.setSourceState(source, { ok: true, items: 1, events: n });
      json(res, 200, { ok: true, accepted: r.output.events.length, new: n, cursor: office.cursor() });
      return;
    }

    if (path === '/admin' || path === '/admin/') {
      // the page's script reads the admin API here and, with an OpenID provider, signs in there: it reads the
      // provider's discovery document at the issuer that /.well-known/agent-office names, and trades the code at the
      // token endpoint that the document names (as this server read it: tokenEndpoint; a provider out of reach or
      // slow: the issuer only). It may connect to these and nowhere else.
      const n = nonce();
      const at = discovery(office, base).auth as { type: string; issuer?: string };
      const token = office.cfg.auth.type === 'oidc' ? await tokenEndpoint(auth) : undefined;
      sendHtml(res, 200, adminPage(n, office.cfg, !!office.runtime.peoplePage?.()), pageCsp(n, { connect: connectTo(at.type === 'oidc' ? [at.issuer, token] : []) }));
      return;
    }
    m = /^\/admin\/api\/([a-z]+)$/.exec(path);
    if (m) {
      const viewer = await adminOf(req);
      if (m[1] === 'state' && method === 'GET') {
        // where the office's people are kept elsewhere: its list first, so that its admins show as admins here
        const members = reports(office) ? await membersState(office, viewer) : null;
        json(res, 200, { ...adminState(office, viewer, base, members?.admins), agents: tokens.list(), board: board.source() ? { url: `${base}/board`, mcp: `${base}/mcp` } : null, manager: office.manager.state(), ...(members ? { members: members.state } : {}) });
        return;
      }
      if (method === 'POST') {
        let body: Record<string, unknown> = {};
        try { body = JSON.parse((await bodyOf('app', viewer.person || 'admin', req)).toString('utf8') || '{}'); } catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(400, 'body is not JSON'); }
        // every edit is an object of fields: null, a list, a number, a text, true or false is a bad body too
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'body is not a JSON object');
        if (m[1] === 'sync') {
          const id = typeof body.source === 'string' ? body.source : null;
          if (id) await office.syncSource(id); else await office.syncAll();
          json(res, 200, { ok: true });
          return;
        }
        if (['settings', 'admin', 'person', 'remove', 'back', 'world', 'teams', 'playnow', 'ai'].includes(m[1])) {
          // who is in, who is an admin, the office itself, its matches and its AI: never from a page on another name or
          // site (DNS rebinding)
          const why = hostRefusal(office, req);
          if (why) { json(res, 403, { ok: false, error: why }); return; }
        }
        if (m[1] === 'person') {
          // a member of the GitHub account, added by their login (when members do not join by themselves)
          const login = typeof body.login === 'string' ? body.login.trim().replace(/^@/, '') : '';
          const gh = office.cfg.auth.type === 'github' ? office.githubApp() : null, acct = office.cfg.auth.github;
          if (!gh || !acct) { json(res, 400, { ok: false, error: 'People are added here only in an office that signs in with GitHub. Add them to office.yaml\'s people.' }); return; }
          if (acct.account_type === 'user') { json(res, 400, { ok: false, error: `This office is for the personal account ${acct.account}: only that account can sign in.` }); return; }
          if (!LOGIN.test(login) || login.endsWith('[bot]')) { json(res, 400, { ok: false, error: 'Type a GitHub login: letters, digits and dashes, as in github.com/login.' }); return; }
          const isFull = office.full();
          if (isFull) { json(res, 400, { ok: false, error: fullText(isFull.players, isFull.max) }); return; }
          let u: GhUser | null;
          try { u = await gh.userByLogin(login); } catch (e) { json(res, 502, { ok: false, error: `GitHub did not answer: ${plainError(e, 'GitHub')}` }); return; }
          if (!u) { json(res, 400, { ok: false, error: `GitHub has no account named ${login}.` }); return; }
          const known = office.githubPerson(u);
          if (known && 'person' in known) { json(res, 400, { ok: false, error: `${u.login} is in the office already (${known.person}).` }); return; }
          // the login was another GitHub account's (renamed since): that person keeps it, as at a sign-in
          if (known) { json(res, 400, { ok: false, error: `The login ${u.login} belongs to ${known.taken} in this office, who was another GitHub account. Change ${known.taken}'s GitHub login in office.yaml first.` }); return; }
          let member: boolean;
          try { member = await gh.isMember(u); } catch (e) { json(res, 502, { ok: false, error: `GitHub did not answer: ${plainError(e, 'GitHub')}` }); return; }
          if (!member) { json(res, 400, { ok: false, error: `${u.login} is not a member of ${acct.account} on GitHub. Add them to the organization on GitHub first.` }); return; }
          // asked again right before the add: another add of this account may have finished while GitHub answered (a
          // double click, two tabs), and one account is one person
          const now = office.githubPerson(u);
          if (now) { json(res, 400, { ok: false, error: 'person' in now ? `${u.login} is in the office already (${now.person}).` : `The login ${u.login} belongs to ${now.taken} in this office.` }); return; }
          const person = office.addMember(u, viewer.person || 'admin');
          json(res, 200, { ok: true, person, name: u.name || u.login });
          return;
        }
        if (m[1] === 'agent' || m[1] === 'revoke' || m[1] === 'manager') {
          // agents' tokens and the world's manager's: only with a board, never through an open admin page (auth none
          // with admin_open, as in the demo), and never from a page on another name or site (hostRefusal: DNS
          // rebinding)
          const why = !board.source() ? 'This office has no board, so it gives out no agent tokens.'
            : office.cfg.auth.type === 'none' && office.cfg.auth.admin_open ? OPEN_PAGE
            : hostRefusal(office, req);
          if (why) { json(res, 403, { ok: false, error: why }); return; }
        }
        if (m[1] === 'agent') {
          // an agent for the board, with its own token: the token is in this answer only (the office keeps its hash)
          const r = tokens.add(body.name, body.owner, viewer.person);
          if ('error' in r) { json(res, 400, { ok: false, error: r.error }); return; }
          log.info('admin edit', { by: viewer.person, edit: 'agent', agent: r.agent });
          json(res, 200, { ok: true, agent: r.agent, name: r.name, owner: r.owner, token: r.token, prefix: r.info.prefix, mcp: `${base}/mcp` });
          return;
        }
        if (m[1] === 'manager') {
          // the world's manager (manager/manager.ts): { name } makes its token, which ends the one before and is in this
          // answer only (the office keeps its hash); { cancel: true } ends it. Either way its waiting proofs go to people
          if (body.cancel === true) {
            if (!office.manager.cancel(viewer.person)) { json(res, 400, { ok: false, error: 'This world has no manager.' }); return; }
            log.info('admin edit', { by: viewer.person, edit: 'manager cancel' });
            json(res, 200, { ok: true });
            return;
          }
          // where the office's people are kept elsewhere (a hosted world's hub), an admin by its word goes on the
          // office's list of admins first, as a manager needs (the list ends the token when they stop being one)
          if (viewer.person && reports(office) && !office.cfg.admins.includes(viewer.person)) {
            const err = adminEdit(office, 'admin', { person: viewer.person, admin: true });
            if (err) { json(res, 400, { ok: false, error: err }); return; }
            log.info('admin edit', { by: viewer.person, edit: 'admin', person: viewer.person, why: 'manager' });
          }
          const r = viewer.person ? office.manager.make(body.name, viewer.person) : { error: 'Sign in as an admin of this world.' };
          if ('error' in r) { json(res, 400, { ok: false, error: r.error }); return; }
          log.info('admin edit', { by: viewer.person, edit: 'manager', id: r.row.id });
          json(res, 200, { ok: true, id: r.row.id, name: r.row.name, token: r.token, prefix: r.row.prefix, mcp: `${base}/mcp` });
          return;
        }
        if (m[1] === 'ai') {
          // the AI card (manager/admin-card.ts): { choice: key | service | none } (the agent's is a manager token, above),
          // { summary: 'template' } puts the template back in the latest weekly summary, { colour: 'clear' } clears the
          // colour (the day's, and every kept match's lines). A world that does not count real activity has none of them
          if (!activityOn(office)) { json(res, 400, { ok: false, error: NO_AI_HERE }); return; }
          const edit = body.summary === 'template' ? 'summary' : body.colour === 'clear' ? 'colour' : 'choice';
          const r = edit === 'summary' ? (office.gm.templateBack() ? { ok: true as const } : { error: 'The latest weekly summary has the template\'s text already.' })
            : edit === 'colour' ? (office.gm.commentary.clearColour(), { ok: true as const })
            : office.manager.choose(body.choice, viewer.person);
          if ('error' in r) { json(res, 400, { ok: false, error: r.error }); return; }
          log.info('admin edit', { by: viewer.person, edit: 'ai', what: edit === 'choice' ? String(body.choice) : edit });
          json(res, 200, { ok: true });
          return;
        }
        if (m[1] === 'revoke') {
          if (!tokens.revoke(body.id, viewer.person)) { json(res, 400, { ok: false, error: 'No such token, or it was revoked already.' }); return; }
          log.info('admin edit', { by: viewer.person, edit: 'revoke', id: String(body.id) });
          json(res, 200, { ok: true });
          return;
        }
        if (m[1] === 'signout') {
          // ends every sign-in of a person at once (a lost phone, someone who left): they can sign in again if they may
          const person = typeof body.person === 'string' ? body.person : '';
          if (office.cfg.auth.type !== 'github') { json(res, 400, { ok: false, error: 'Sign-ins are ended at your identity provider (auth.type is not github).' }); return; }
          if (!office.ids.people.has(person)) { json(res, 400, { ok: false, error: 'No such person.' }); return; }
          const ended = office.issuer.revokePerson(person, 'ended by an admin');
          // their live sockets too, at once (else each stays open until its access token runs out)
          const sockets = live.endPerson(person);
          log.info('admin edit', { by: viewer.person, edit: 'signout', person, sockets });
          json(res, 200, { ok: true, ended, sockets });
          return;
        }
        // where the office's people are kept elsewhere (a hosted world's hub), the page's changes of its people go
        // there too, by the rules of that place (passRule), and someone taken out there is let back in here as well
        const passing = reports(office), target = String(body.person || ''), by = passing ? actorOf(office, viewer.person) : '';
        // an admin who is not the owner, whose change reaches where the people are kept: that place is asked first
        const notOwner = passing && !(viewer.person && (office.cfg.fileAdmins ?? []).includes(viewer.person));
        if (m[1] === 'back') {
          const subject = typeof body.subject === 'string' ? body.subject : '', name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'Someone';
          if (!passing) { json(res, 400, { ok: false, error: 'Nobody is kept out of this office: someone removed here can join again.' }); return; }
          if (!subject || subject.length > 255) { json(res, 400, { ok: false, error: 'Pick someone who was taken out.' }); return; }
          const why = notOwner ? await placeRule(office, viewer, null) : null;
          if (why) { json(res, 403, { ok: false, error: why }); return; }
          reportChange(office, [subject], name, 'back', by);
          log.info('admin edit', { by: viewer.person, edit: 'back' });
          json(res, 200, { ok: true });
          return;
        }
        if (passing && (m[1] === 'remove' || m[1] === 'admin')) {
          const why = passRule(office, viewer, m[1], target, body.admin === true) ?? (notOwner && m[1] === 'remove' && subjectsOf(office, target).length ? await placeRule(office, viewer, target) : null);
          if (why) { json(res, 403, { ok: false, error: why }); return; }
        }
        // read before the edit: a Remove takes the person's identities out of the overrides
        const subjects = passing ? subjectsOf(office, target) : [], targetName = office.ids.name(target);
        // and for a Remove passed on, the person as they are: put back as they were if that place keeps them in
        const was = passing && m[1] === 'remove' && subjects.length ? takenOutOf(office, target) : null;
        // an admin made a player here: whether they were one before the edit (below), by the list or by their claim
        const wasAdmin = m[1] === 'admin' && body.admin !== true && (office.cfg.admins.includes(target) || (passing && claimAdmin(office, target)));
        const err = adminEdit(office, m[1], body);
        if (err) { json(res, 400, { ok: false, error: err }); return; }
        // an admin who puts themselves on the list (as a manager needs) is one there already: nothing to pass on
        const selfListed = m[1] === 'admin' && body.admin === true && target === viewer.person && !(office.cfg.fileAdmins ?? []).includes(target);
        if (m[1] === 'admin' && !selfListed) reportChange(office, subjects, targetName, body.admin === true ? 'admin' : 'not_admin', by);
        // the agents whose tokens someone made as an admin, which ended (they saw them): by name, each needs a new one
        const ended = (agents: string[]) => (agents.length ? { tokens_ended: agents.map((id) => office.ids.people.get(id)?.name ?? id) } : {});
        if (m[1] === 'remove') {
          // out of the office: their sign-ins and live sockets end at once, and an agent's tokens; and the tokens they
          // made for other people's agents as an admin (they saw them): the answer names those agents, which need new ones
          const person = String(body.person);
          if (office.cfg.auth.type === 'github') office.issuer.revokePerson(person, 'removed by an admin');
          for (const t of tokens.list()) if (t.agent === person && !t.revoked_at) tokens.revoke(t.id, viewer.person);
          const madeFor = tokens.endMadeBy(person, viewer.person);
          live.endPerson(person);
          // passed on (their sign-ins until now end here at once; every later one is refused until it reached that
          // place)
          if (subjects.length) { reportChange(office, subjects, targetName, 'removed', by, Date.now(), was); office.pages.endPerson(person, 'removed by an admin'); }
          log.info('admin edit', { by: viewer.person, edit: m[1], person, ...(madeFor.length ? { made_for: madeFor.length } : {}) });
          json(res, 200, { ok: true, ...ended(madeFor) });
          return;
        }
        if (wasAdmin && !office.cfg.admins.includes(target)) {
          // no longer an admin: the tokens they made for other people's agents end too (they saw them as an admin), as
          // at a Remove; an agent of their own keeps its tokens. The answer names those agents, which need new ones
          const person = target;
          const madeFor = tokens.endMadeBy(person, viewer.person, { othersOnly: true });
          if (subjects.length) { office.pages.notAdmin(person); live.endPerson(person); }
          log.info('admin edit', { by: viewer.person, edit: m[1], person, ...(madeFor.length ? { made_for: madeFor.length } : {}) });
          json(res, 200, { ok: true, ...ended(madeFor) });
          return;
        }
        log.info('admin edit', { by: viewer.person, edit: m[1] });
        json(res, 200, { ok: true });
        return;
      }
    }
    json(res, 404, { error: 'not found' });
  };

  return {
    live,
    handle,
    memberChanged: (subject, change, at) => memberChanged(office, { live, tokens }, subject, change, at),
    passOnMembers: (now) => (passRun ??= passOn(office, { live, tokens }, now).finally(() => { passRun = null; })),
    upgrade: (req, socket, head) => {
      const path = new URL(req.url || '/', 'http://x').pathname;
      if (path !== '/v0/live') { socket.destroy(); return; }
      live.upgrade(req, socket, head, baseUrl(office, req));
    },
    close: () => { if (soonTimer) clearTimeout(soonTimer); live.close(); },
  };
}

/** Answers one request with an app: its error becomes a JSON answer (a 500 is logged without the request's details).
 *  Resolves when the app is done with it. */
export function answer(app: App, req: IncomingMessage, res: ServerResponse): Promise<void> {
  return app.handle(req, res).catch((e) => {
    const status = e instanceof AuthError || e instanceof HttpError ? e.status : 500;
    if (status === 500) log.error('request failed', { path: (req.url || '').split('?')[0], error: errMsg(e) });
    if (!res.headersSent) json(res, status, { error: status === 500 ? 'server error' : e.message, ...(e instanceof AuthError && e.code ? { code: e.code } : {}) }, e instanceof HttpError && e.retry ? { 'retry-after': String(e.retry) } : {});
    else res.end();
  });
}

/** Listens with an app; errors become JSON answers (answer). */
export function serve(first: App, opts: { port: number; host: string }): Promise<Served> {
  let app = first;
  const server = createServer((req, res) => { void answer(app, req, res); });
  // a connection on which nothing moves for five minutes ends: an answer that nobody reads would stay in memory for as
  // long as its reader likes (a live socket has its own rules: ws takes this time limit off it)
  server.setTimeout(300_000);
  // an upgrade's error must not leave this handler (it would stop the whole server): that one socket is cut off. Anyone
  // can cause one (an address that is not a URL), so it is a warning, at most one line a minute
  const upgradeLog = new LogThrottle(60_000);
  server.on('upgrade', (req, socket, head) => {
    try { app.upgrade(req, socket, head); } catch (e) {
      const more = upgradeLog.take();
      if (more) log.warn('upgrade failed', { path: (req.url || '').split('?')[0], error: errMsg(e), ...more });
      socket.destroy();
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(opts.port, opts.host, () => {
      const a = server.address() as AddressInfo;
      const url = `http://${a.address === '0.0.0.0' || a.address === '::' ? '127.0.0.1' : a.address.includes(':') ? `[${a.address}]` : a.address}:${a.port}`;
      resolve({
        server, url,
        use: (next) => { const old = app; app = next; old.close(); },
        close: () => new Promise<void>((r) => { app.close(); server.closeAllConnections(); server.close(() => r()); }),
      });
    });
  });
}

function json(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

export async function startServer(office: Office, opts: { port?: number; host?: string; play?: PlayBuild | null; world?: WorldBuild | null } = {}): Promise<OfficeServer> {
  const app = officeApp(office, { play: opts.play, world: opts.world });
  const s = await serve(app, { port: opts.port ?? office.cfg.server.port ?? 8080, host: opts.host ?? office.cfg.server.host ?? '0.0.0.0' });
  warnNoPublicUrl(office);
  return { server: s.server, office, live: app.live, url: s.url, memberChanged: app.memberChanged, passOnMembers: app.passOnMembers, close: s.close };
}

export function warnNoPublicUrl(office: Office): void {
  const pub = office.cfg.server.public_url;
  if (!pub) {
    log.warn('server.public_url is not set: discovery builds its URLs from each request (the Host header, or X-Forwarded-Host with trust_proxy) and is sent with no-store; set public_url in production', { trust_proxy: !!office.cfg.server.trust_proxy });
  } else if (proxiedWithoutTrust(pub, !!office.cfg.server.trust_proxy)) {
    log.warn(PROXY_WARNING, { public_url: pub });
  }
}

/** Said at start when the office is likely behind a proxy it does not trust (proxiedWithoutTrust in web.ts). */
export const PROXY_WARNING = 'server.public_url is https or not on this computer, but server.trust_proxy is off: behind a proxy every caller has the proxy\'s address, so all callers share one rate limit, and a renewal sent again (its answer lost) ends the sign-in. Behind a proxy you run, set trust_proxy: true (OFFICE_TRUST_PROXY=1 in setup mode).';
