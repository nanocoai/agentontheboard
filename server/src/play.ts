// The office in a browser (/play): the app's web build (client/, the "Web" export preset) served by the office itself,
// so the page, the API, the live socket and the board share one origin. A teammate opens the invite page (/join),
// clicks "Open in your browser", signs in (the office's own sign-in, as the board page does) and is in the office.
// Nothing to install, and nothing for the admin to set up: the image carries the build.
//   GET  /play                  signed in (or an office without sign-in): on to the app; else a page to sign in from
//   GET  /play/<build>/         the app's page (no-store; a CSP from its own inline script and style)
//   GET  /play/<build>/<file>   the app's files: kept a year by the browser (another build has another id), brotli
//                               or gzip as the browser takes them; with auth github only for a signed-in browser
//   GET  /play/signin           the sign-in: PKCE and a state, then the office's /oauth/authorize; with ?go=world it
//                               comes back to the Tower (/world, world-page.ts), which shares all that follows
//   GET  /play/callback         back from the sign-in: the page session (a cookie), then /play (or /world)
//   POST /play/token            a short access token for the app (10 minutes at most), from the page session
//   POST /play/signout          ends this browser's sign-in, and its live sockets at once
// The page session is a sign-in of its own (oauth.ts WEB_PAGE: its own client id, cookie and sign-in family), in an
// HttpOnly cookie the app never reads. The app asks /play/token for an access token, keeps it in memory only, and uses
// it as the apps do (Authorization: Bearer on the API, the hello on the live socket). So the API stays bearer-only (a
// page elsewhere cannot use it through this browser's cookie), and only the two routes that use the cookie for a
// POST need guarding: the request must come from this office's own page (Origin, Sec-Fetch-Site) with the app's own
// header, and these routes never answer with CORS headers. A token never goes in an address, a page or a log. Tokens of
// the office in a browser are refused by the admin page's API (http.ts): the browser can do what the board page and
// the apps could, never more.
// An office that signs in through its identity provider (auth oidc) opens in a browser when its config names the pages'
// client (auth.web_client_id): the sign-in goes to the provider, and the page session keeps the provider's tokens
// (rp.ts); /play/token hands out the provider's own access tokens. Without web_client_id it offers the apps only.
// The address's own options (?tv=1, ?quality=low, ?evening=day: the app's safe list, client/app/web/web_page.gd) go
// through every redirect and the sign-in, so an address such as /play?tv=1 stays a TV; any other option is dropped.
// Browsers run the app only on a secure address: on plain http other than this computer /play says so and offers the
// apps (and the invite page has no "Open in your browser").
// The build: OFFICE_PLAY_DIR or --play; in the image /app/play, packed at build time by server/docker/pack-play.ts
// (pre-compressed files and the build's id). A folder straight from the export (client/build/web) works too. A server
// whose build files another server sends (a hosted world's router) takes the build's manifest instead (fromManifest):
// the same page, CSP and redirects, and no files of its own. Its build may change while it runs (a new build goes
// live): officeApp then takes a function that gives the build of now, read at each request.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createReadStream, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, extname } from 'node:path';
import { createHash } from 'node:crypto';
import { pipeline, type Readable, type Transform } from 'node:stream';
import { createGunzip, createBrotliDecompress } from 'node:zlib';
import type { Office } from './office.ts';
import type { LiveHub } from './live.ts';
import { cookies, setCookie, hostCookie, random, sha256, safeEqual, sendHtml, sendJson, redirect, nonce, pageCsp, clientIp, rateKey, originOf, esc, nameHtml, isLoopbackHost, REFERRER_POLICY } from './web.ts';
import { nameIn } from './one-line.ts';
import { shell, messagePage } from './pages.ts';
import { brandLine, brandText, speaksAsClub } from './brand.ts';
import { clientIdOf, WEB_PAGE } from './oauth.ts';
import { hashOf, ID_FILE, isClassPage, pageOf, PLAIN_ORIGIN } from './page-files.ts';
import { THEME_PAGE } from './world.ts';
import { hostRefusal } from './board/api.ts';
import { PAGE_SESSION_S } from './rp.ts';
import { log, errMsg } from './log.ts';

/** Page views and file downloads a minute per address: a company behind one address, signed in already, comes in at the
 * same minute (about ten requests each for the app's page, three for the Tower's). A first sign-in has a limit of its own
 * besides: 30 a minute per address, here (signIn) and at the office's own sign-in (oauth.ts). So a company whose people
 * all come for the first time needs some minutes; who is signed in never meets that one. */
export const PLAY_PER_MINUTE = 1200;
/** Tokens a minute per address: one page asks every 8 to 10 minutes, and once more on each reconnect (after a restart of
 * the office every page behind one address asks at once, and one that is refused stays off the live line). */
export const TOKENS_PER_MINUTE = 600;
/** The header the app sends with its POSTs: a page elsewhere cannot send it without asking first (CORS), and this
 * office never says yes. */
export const PLAY_HEADER = 'x-agent-office';
const SIGNIN_TTL_S = 600;
const YEAR_S = 31_536_000;
/** The app's own options that /play keeps (client/app/web/web_page.gd's safe list, without demo, connect, server and
 * world and the demo shop shortcut, which the office's page never takes): a flag and four choices (view: a sport world's camera view). */
const OFF = ['0', 'false', 'no', 'off'];
const CHOICES: Record<string, string[]> = {
  quality: ['auto', 'high', 'medium', 'low'], evening: ['day', 'evening', 'auto'],
  view: ['overview', 'broadcast', 'stands', 'bench', 'warmup', 'clubhouse'],
  lang: ['en', 'he'],
};
/** The page's own options that /world keeps (world-page.ts): the flag, two of the choices, which of its two looks the
 * office has (the house or the Tower; without it the page decides), and the floor to start at. */
const WORLD_CHOICES: Record<string, string[]> = { quality: CHOICES.quality, lang: CHOICES.lang, look: ['house', 'tower'] };
/** The floors an address may name: the walk's own range (live.ts). */
const FLOORS = { least: -2, most: 400 };
const NOT_SECURE = 'Browsers open the office only on a secure address (https) or on this computer, and this office\'s address is plain http. Open it in the app, or ask an admin to put the office behind https.';

const TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm', '.pck': 'application/octet-stream',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};
/** What a build must have besides its page (index.html). */
const NEEDED = ['index.js', 'index.wasm', 'index.pck'];
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,100}$/;

export type Encoding = 'identity' | 'br' | 'gzip';
export interface PlayFile { type: string; variants: Partial<Record<Encoding, { path: string; size: number }>> }

/** A web build ready to serve: its id (in its files' addresses), its page and the hashes of the page's inline script
 * and style (its CSP), and its files with their pre-compressed copies (none from a manifest: they are elsewhere). */
export interface PlayBuild {
  /** its folder; null for a build from a manifest */
  dir: string | null;
  id: string;
  html: Buffer;
  scripts: string[];
  styles: string[];
  files: Map<string, PlayFile>;
}

/** The hashes of a page's own inline blocks (a <script> or <style> with no attributes): the CSP allows exactly these.
 * A browser reads CR LF (and a lone CR) as LF before it hashes an inline block: the hashes are of that text. */
function pageHashes(html: Buffer): { scripts: string[]; styles: string[] } {
  const text = html.toString('utf8').replace(/\r\n?/g, '\n');
  const inline = (tag: string): string[] => [...text.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => hashOf(m[1]));
  return { scripts: inline('script'), styles: inline('style') };
}

/** The web build in `dir` (read once, at the start), or null when there is none: no folder named, no index.html in it,
 * or a part missing. Each file may come as it is and as <name>.br and <name>.gz. */
export function loadPlay(dir: string | undefined): PlayBuild | null {
  if (!dir) return null;
  const root = resolve(dir);
  let names: string[];
  try { names = readdirSync(root).sort(); } catch {
    log.warn('the office in a browser: the web build\'s folder is missing, so /play is off', { dir: root });
    return null;
  }
  if (!names.includes('index.html')) {
    log.info('the office in a browser: no web build here, so /play is off and the invite page offers the apps only', { dir: root });
    return null;
  }
  const files = new Map<string, PlayFile>();
  const seen: string[] = [];
  for (const n of names) {
    if (!NAME.test(n) || n === 'index.html' || n === ID_FILE) continue;
    const enc: Encoding = n.endsWith('.br') ? 'br' : n.endsWith('.gz') ? 'gzip' : 'identity';
    const logical = enc === 'identity' ? n : n.slice(0, n.lastIndexOf('.'));
    const type = TYPES[extname(logical)];
    if (!type) continue;
    let st: ReturnType<typeof statSync>;
    // a local folder may hold a broken link (or a file that went away): left out, the rest is served
    try { st = statSync(join(root, n)); } catch (e) {
      log.warn('the office in a browser: a file of the web build cannot be read, so it is left out', { file: n, error: errMsg(e) });
      continue;
    }
    if (!st.isFile()) continue;
    const f = files.get(logical) || { type, variants: {} };
    f.variants[enc] = { path: join(root, n), size: st.size };
    files.set(logical, f);
    seen.push(`${n}:${st.size}:${Math.floor(st.mtimeMs)}`);
  }
  const missing = NEEDED.filter((n) => !files.has(n));
  if (missing.length) {
    log.warn('the office in a browser: the web build is not whole, so /play is off', { dir: root, missing });
    return null;
  }
  let html: Buffer;
  try { html = readFileSync(join(root, 'index.html')); } catch (e) {
    log.warn('the office in a browser: the web build\'s page cannot be read, so /play is off', { dir: root, error: errMsg(e) });
    return null;
  }
  // the id: from the files' contents when the image's packer wrote it, else from their names, sizes and times (a
  // folder straight from the export: each export gets a new id)
  let id = '';
  if (names.includes(ID_FILE)) id = readFileSync(join(root, ID_FILE), 'utf8').trim();
  if (!/^[a-f0-9]{16,64}$/.test(id)) id = createHash('sha256').update(html).update(seen.join('\n')).digest('hex');
  const b: PlayBuild = { dir: root, id: id.slice(0, 16), html, ...pageHashes(html), files };
  log.info('the office in a browser: /play serves the web build', { dir: root, build: b.id, files: files.size });
  return b;
}

/** A web build's manifest (JSON, made where the build is: playManifest): its id, its page and the hashes of the page's
 * inline script and style. */
export interface PlayManifest { id: string; html: string; scripts: string[]; styles: string[] }
export const playManifest = (b: PlayBuild): PlayManifest => ({ id: b.id, html: b.html.toString('utf8'), scripts: [...b.scripts], styles: [...b.styles] });
/** The web build of a manifest, for a server whose build files another server sends: the page and its CSP as from the
 * build's folder, and no files (/play/<build>/<file> that reaches this server is 404). Null when it is not one: no id
 * (letters and digits, as in the build's addresses), no page, or hashes that are not its page's. */
export function fromManifest(m: unknown): PlayBuild | null { return builtFrom(m, pageHashes, 'the office in a browser', '/play'); }
/** fromManifest for one of the two pages: `hashes` as its folder's are made, `what` and `at` for the log's lines. */
export function builtFrom(m: unknown, hashes: (html: Buffer) => { scripts: string[]; styles: string[] }, what: string, at: string): PlayBuild | null {
  const x = (m && typeof m === 'object' ? m : {}) as Partial<Record<keyof PlayManifest, unknown>>;
  const list = (v: unknown): v is string[] => Array.isArray(v) && v.every((h) => typeof h === 'string');
  if (typeof x.id !== 'string' || !/^[A-Za-z0-9]{1,64}$/.test(x.id) || typeof x.html !== 'string' || !x.html || !list(x.scripts) || !list(x.styles)) {
    log.warn(`${what}: the web build's manifest is not one, so ${at} is off`);
    return null;
  }
  const html = Buffer.from(x.html, 'utf8'), h = hashes(html);
  if (h.scripts.join(' ') !== x.scripts.join(' ') || h.styles.join(' ') !== x.styles.join(' ')) {
    log.warn(`${what}: the manifest's hashes are not its page's, so ${at} is off`, { build: x.id });
    return null;
  }
  log.info(`${what}: ${at} serves the web build of a manifest`, { build: x.id });
  return { dir: null, id: x.id, html, ...h, files: new Map() };
}

/** The app page's Content-Security-Policy: its scripts from its own build's folder plus its one inline script (by
 * hash), WebAssembly ('wasm-unsafe-eval', never 'unsafe-eval'), its inline style (by hash), pictures from here (and
 * the engine's blob: cursors), requests and the live socket to this office, and the downloads of the packs it lists
 * from elsewhere (`packs`: packOrigins). No frames, forms, plugins or base. */
export function playCsp(b: PlayBuild, base: string, packs: string[] = []): string {
  // the office's origin (from the Host header on an office without public_url: one that is not a plain origin gives
  // 'self' only, so a request's own header never adds to its policy)
  const origin = originOf(base), ok = !!origin && origin !== 'null';
  return [
    "default-src 'none'",
    `script-src ${ok ? `${origin}/play/${b.id}/` : "'self'"} ${b.scripts.map((h) => `'sha256-${h}'`).join(' ')} 'wasm-unsafe-eval'`,
    `style-src ${b.styles.map((h) => `'sha256-${h}'`).join(' ') || "'none'"}`,
    "img-src 'self' data: blob:",
    `connect-src 'self'${ok ? ` ${origin.replace(/^http/, 'ws')}` : ''}${packs.filter((p) => p !== origin).map((p) => ` ${p}`).join('')}`,
    "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'",
  ].join('; ');
}

/** `build`: the app's web build (/play); `world`: the page's at /world (world-page.ts: the Tower, a club's or a class's), of the same form. */
export interface PlayDeps { office: Office; live: LiveHub; build: PlayBuild | null; world?: PlayBuild | null; limited(key: string, max: number): boolean }

const sessionCookie = (base: string): { name: string; path: string; secure: boolean } => hostCookie(base, 'ao_play', '/play');
/** Keeps this browser's page session, or drops it (an empty value). Over plain http (an office on this computer) the
 * cookie is on /play only (hostCookie), so an office with a page at /world sets it there too. */
function keepSession(d: PlayDeps, res: ServerResponse, base: string, value: string, maxAge: number): void {
  const c = sessionCookie(base);
  for (const path of c.path !== '/' && d.world ? [c.path, '/world'] : [c.path]) setCookie(res, c.name, value, { path, maxAge, secure: c.secure });
}
const signinCookie = (base: string): { name: string; path: string; secure: boolean } => hostCookie(base, 'ao_play_signin', '/play/callback');

/** The origins of the packs the office lists from elsewhere (office.packs' url and builds: a CDN), which the app
 * downloads from the page: exactly those, http and https only, with a plain host name (an address parser takes signs
 * such as ; or ' in a host, which would change the policy: such an origin is left out). */
export function packOrigins(o: Office): string[] {
  const out = new Set<string>();
  for (const p of o.cfg.office.packs || []) {
    for (const u of [p.url, ...Object.values(p.builds || {}).map((b) => b.url)]) {
      try { const x = u ? new URL(u) : null; if (x && PLAIN_ORIGIN.test(x.origin)) out.add(x.origin); } catch { /* not an address */ }
    }
  }
  return [...out].sort();
}

/** Whether a browser runs the app at the office's address: https, or plain http on this computer (a browser's secure
 * context; elsewhere it refuses the engine). */
export function browserCanRun(base: string): boolean {
  try {
    const u = new URL(base);
    return u.protocol === 'https:' || (u.protocol === 'http:' && isLoopbackHost(u.hostname));
  } catch { return false; }
}

/** Whether the office's pages sign people in: auth github (the office's own sign-in), or oidc with the pages' client
 * (auth.web_client_id: through the provider, rp.ts). */
export const pagesSignIn = (o: Office): boolean => o.cfg.auth.type === 'github' || o.pages.on();

/** Whether the office opens in a browser, and where the invite page's button goes: /play/signin (the pages sign in),
 * /play (auth none), or null (no web build, an address browsers do not run it at, or an identity provider without
 * the pages' client). */
export function playLink(o: Office, build: PlayBuild | null, base: string): string | null {
  if (!build || !browserCanRun(base)) return null;
  return pagesSignIn(o) ? '/play/signin' : o.cfg.auth.type === 'none' ? '/play' : null;
}

/** Whether the office has a page of its own (/world, world-page.ts): the Tower in an office, the club's page in a padel or
 * soccer club, the page for a class in a classroom. The build's id says which one it is (page-files.ts pageOf), so none
 * opens in another's place. Without its page a world opens in the app's. */
export const hasWorld = (o: Office, world: PlayBuild | null | undefined): world is PlayBuild =>
  !!world && THEME_PAGE[o.cfg.world.theme] === pageOf(world.id);

function options(q: URLSearchParams, choices: Record<string, string[]>): URLSearchParams {
  const out = new URLSearchParams(), tv = q.get('tv');
  if (tv !== null && !OFF.includes(tv.toLowerCase())) out.set('tv', '1');
  for (const [name, allowed] of Object.entries(choices)) {
    const v = q.get(name);
    if (v !== null && allowed.includes(v)) out.set(name, v);
  }
  return out;
}
const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const asQuery = (q: URLSearchParams): string => { const s = q.toString(); return s ? `?${s}` : ''; };
/** The app's own options of an address's query, as /play keeps them: "" or "?tv=1&quality=low&view=broadcast". The
 * first of a name counts, a flag that is 0, false, no or off is left out, a choice must be on its list; anything else
 * (the demo, another office or world, unknown names) is dropped. */
export const playQuery = (search: string): string => asQuery(options(new URLSearchParams(search), CHOICES));
/** The page's own options, as /world keeps them (playQuery's rules): tv, quality, lang, look, floor, a whole number, home,
 * the id of the person whose room the link opens, and desk, the id of the agent whose desk somebody is to build (the page does
 * nothing with an id that nobody has, or with the desk of somebody else's agent). `o`: the office;
 * where everybody may choose who they are (a demo on one's own computer), also as, the id of that person. */
export function worldQuery(search: string, o?: Office): string {
  const q = new URLSearchParams(search), out = options(q, WORLD_CHOICES), floor = q.get('floor'), as = q.get('as'), auth = o?.cfg.auth;
  if (floor !== null && /^-?\d{1,3}$/.test(floor) && Number(floor) >= FLOORS.least && Number(floor) <= FLOORS.most) out.set('floor', String(Number(floor)));
  for (const name of ['home', 'desk']) { const id = q.get(name); if (id !== null && ID.test(id)) out.set(name, id); }
  if (as !== null && auth?.type === 'none' && auth.impersonate && ID.test(as)) out.set('as', as);
  return asQuery(out);
}

/** Where a sign-in leads, from its address's options: the app's page (/play), or with go=world the office's page at /world
 * where it has one (hasWorld), each with its own options. `opts`: the same choice, as /play/signin takes it. */
interface Way { world: boolean; to: string; opts: string }
function wayOf(d: PlayDeps, search: string): Way {
  const world = new URLSearchParams(search).get('go') === 'world' && hasWorld(d.office, d.world);
  const opts = world ? worldQuery(search) : playQuery(search);
  return world ? { world, to: `/world${opts}`, opts: opts ? `${opts}&go=world` : '?go=world' } : { world, to: `/play${opts}`, opts };
}

/** Answers /play requests; false for other paths. */
export async function playRoutes(d: PlayDeps, req: IncomingMessage, res: ServerResponse, url: URL, base: string): Promise<boolean> {
  const path = url.pathname, method = req.method || 'GET';
  if (path !== '/play' && !path.startsWith('/play/')) return false;
  const o = d.office;
  const from = rateKey(clientIp(req, o.cfg.server));
  if (d.limited('play:' + from, PLAY_PER_MINUTE)) {
    if (method === 'POST') sendJson(res, 429, { error: 'rate_limited', message: 'Too many requests. Wait a minute.' }, { 'retry-after': '60' });
    else message(d, res, 429, 'Too many requests', 'Too many requests from here. Wait a minute and try again.', [], { 'retry-after': '60' });
    return true;
  }
  const read = method === 'GET' || method === 'HEAD';
  const opts = playQuery(url.search);

  if (path === '/play/token' || path === '/play/signout') {
    if (method !== 'POST') { sendJson(res, 405, { error: 'method_not_allowed', message: 'Use POST.' }, { allow: 'POST' }); return true; }
    const why = guard(d, req, base);
    if (why) { log.info('the office in a browser: a request was refused', { path, why }); sendJson(res, 403, { error: 'forbidden', message: why }); return true; }
    if (path === '/play/token') await token(d, req, res, base, from);
    else await signOut(d, req, res, base);
    return true;
  }
  if (!read) { message(d, res, 405, 'Not here', 'This address takes no such request.'); return true; }
  if (notSecure(d, res, base, d.build || (hasWorld(o, d.world) ? d.world : null))) return true;
  if (path === '/play/signin') { await signIn(d, req, res, base, from, wayOf(d, url.search)); return true; }
  if (path === '/play/callback') { await callback(d, req, res, url, base); return true; }

  const b = d.build;
  if (!b) {
    // a server with the page at /world only: the office is there
    if (hasWorld(o, d.world) && !appsOnly(o)) { redirect(res, `/world${worldQuery(url.search, o)}`, 302); return true; }
    // a club or a classroom: its players, not its admin, meet this page (a hosted world before its web build is live)
    message(d, res, 404, 'Not in your browser yet', speaksAsClub(o.cfg.world.theme) ? 'This world does not open in a browser yet. Open it in the app.'
      : 'This office\'s server has no web build of the app. Open the office in the app.', [joinLink(d)]);
    return true;
  }
  if (noPages(d, res)) return true;
  const m = /^\/play\/([A-Za-z0-9]{1,64})(\/(.*))?$/.exec(path);
  if (path === '/play' || path === '/play/') { await start(d, req, res, base, b, `/play/${b.id}/${opts}`, opts); return true; }
  if (!m) { message(d, res, 404, 'Not found', 'There is nothing at this address.', [['Open the office', '/play']]); return true; }
  const [, id, slash, name] = m;
  if (name) { await buildFile(d, req, res, base, b, id, name); return true; }
  // the page: of this build only (a page of an older build goes to the new one), with the slash its files need
  if (id !== b.id || !slash) { redirect(res, id === b.id ? `/play/${b.id}/${opts}` : `/play${opts}`, 302); return true; }
  if (pagesSignIn(o) && !(await sessionOf(d, req, base)).may) { redirect(res, `/play${opts}`, 302); return true; }
  sendHtml(res, 200, b.html.toString('utf8'), playCsp(b, base, packOrigins(o)), { 'cross-origin-opener-policy': 'same-origin' });
  return true;
}

/** An identity provider without the pages' client (auth.web_client_id): the apps only. */
const appsOnly = (o: Office): boolean => o.cfg.auth.type === 'oidc' && !o.pages.on();
/** Plain http elsewhere than this computer: browsers would not run a build there (and no sign-in cookie goes over plain
 * http). True when that is so, and answered. */
export function notSecure(d: PlayDeps, res: ServerResponse, base: string, build: PlayBuild | null | undefined): boolean {
  if (browserCanRun(base) || !build || appsOnly(d.office)) return false;
  message(d, res, 404, 'Open the office in the app', NOT_SECURE, [joinLink(d)]);
  return true;
}
/** An office whose pages sign nobody in (appsOnly). True when that is so, and answered. */
export function noPages(d: PlayDeps, res: ServerResponse): boolean {
  if (!appsOnly(d.office)) return false;
  message(d, res, 404, 'Open the office in the app', 'This office signs people in through its identity provider, and the office in a browser cannot do that yet. Open the office in the app.', [joinLink(d)]);
  return true;
}

/** Why a POST from the app is refused, or null: it must come from this office's own page (its Origin, which a browser
 * always sends with a POST, and Sec-Fetch-Site where the browser sends it), carry the app's header, and on an office
 * without public_url come from this computer (hostRefusal: a page on another name that leads here gets nothing). */
function guard(d: PlayDeps, req: IncomingMessage, base: string): string | null {
  const origin = originOf(base);
  if (!origin || origin === 'null' || req.headers.origin !== origin) return 'Requests from pages of other sites are refused.';
  const site = req.headers['sec-fetch-site'];
  if (site !== undefined && site !== 'same-origin') return 'Requests from pages of other sites are refused.';
  if (req.headers[PLAY_HEADER] !== 'play') return 'This request did not come from the office\'s app.';
  return hostRefusal(d.office, req);
}

/** This browser's page session: `s` when it is signed in (with auth github; with oidc `may` says it); `down` when the
 * sign-in service (GitHub, or the identity provider) did not answer whether the person may still sign in and the last
 * answer is over a day old (the sign-in is kept: no token now, the app says why); `may`: either (the page and its
 * files, which hold nothing of the office's). `ask` false: without a question to GitHub (pageCheck). */
export async function sessionOf(d: PlayDeps, req: IncomingMessage, base: string, ask = true): Promise<{ had: boolean; s: PageSession | null; down: boolean; may: boolean }> {
  const v = cookies(req)[sessionCookie(base).name];
  if (v && d.office.cfg.auth.type === 'oidc') {
    const r = await d.office.pages.check('play', v);
    return { had: true, s: null, down: r === 'unknown', may: !!r };
  }
  const r = v ? await d.office.issuer.pageCheck(WEB_PAGE, v, ask) : null;
  const s = r === 'unknown' ? null : r, down = r === 'unknown';
  return { had: !!v, s, down, may: !!s || down };
}
type PageSession = NonNullable<Awaited<ReturnType<Office['issuer']['pageSession']>>>;
/** Whether a browser with this session gets the build `b`: its page and its files. The page for a class is only for members
 * whom the sign-in service knows: while it does not answer (`down`), nobody is one. */
export const opens = (b: PlayBuild, session: { may: boolean; down: boolean }): boolean => session.may && !(session.down && isClassPage(b.id));

/** /play (and /world): on to the page of the build `b` (`page`, with its options) when the browser may open it; else the
 * page to sign in from, with the sign-in's options `opts` (and a cookie of a sign-in that has ended is dropped: the page
 * says so). */
export async function start(d: PlayDeps, req: IncomingMessage, res: ServerResponse, base: string, b: PlayBuild, page: string, opts: string): Promise<void> {
  if (!pagesSignIn(d.office)) { redirect(res, page, 302); return; }
  const session = await sessionOf(d, req, base), { had, down } = session;
  if (opens(b, session)) { redirect(res, page, 302); return; }
  if (down) {
    message(d, res, 503, 'Try again in a minute', 'The sign-in service did not answer, so this page cannot tell yet that it is you.', [['Try again', page], joinLink(d)], { 'retry-after': '60' });
    return;
  }
  if (had) keepSession(d, res, base, '', 0);
  const n = nonce(), office = d.office.cfg.office.name, gh = d.office.cfg.auth.type === 'github';
  sendHtml(res, 200, shell({
    nonce: n, title: `Open ${nameIn(office)} in your browser`, look: 'site', body: `${brandLine(brandText(d.office.cfg))}
<h1>Open ${nameHtml(office)} in your browser</h1>
${had ? '<p class="note bad">Your sign-in has ended. Sign in again.</p>' : ''}
<p class="lead">${gh ? 'Sign in with GitHub as yourself' : 'Sign in'}, and ${speaksAsClub(d.office.cfg.world.theme) ? 'the world' : 'the office'} opens in this tab. Nothing to install.</p>
<p><a class="button primary big" href="${esc(`/play/signin${opts}`)}">${gh ? 'Sign in with GitHub' : 'Sign in'}</a></p>
<p class="muted center"><a href="/join">${joinLink(d)[0]}</a></p>`,
  }), pageCsp(n));
}

/** One of the build's files. A browser keeps it a year (its address changes with the build); with auth github only a
 * signed-in browser gets it (and no shared cache keeps it). A file of the page for a class: the browser asks again each
 * time, so it goes with the sign-in; and who is not signed in does not even learn which files there are. Brotli or gzip as
 * the browser takes them; a browser that takes neither gets the file unpacked as it goes. */
export async function buildFile(d: PlayDeps, req: IncomingMessage, res: ServerResponse, base: string, b: PlayBuild, id: string, name: string): Promise<void> {
  const f = id === b.id ? b.files.get(name) : undefined, members = isClassPage(b.id);
  const none = (): void => sendJson(res, 404, { error: 'not_found', message: 'No such file in this build. Reload the page.' });
  if (!f && !(members && id === b.id)) { none(); return; }
  const signed = pagesSignIn(d.office);
  // as the office knows the sign-in: the Tower asks for two hundred files at once, and while GitHub is slow or down each
  // of them would wait for a question of its own. The page itself asks, and so does each token.
  if (signed && !opens(b, await sessionOf(d, req, base, false))) { sendJson(res, 401, { error: 'signed_out', message: 'Sign in again.' }); return; }
  if (!f) { none(); return; }
  const takes = accepted(String(req.headers['accept-encoding'] || ''));
  const v = f.variants;
  const enc: Encoding | null = v.br && takes.has('br') ? 'br' : v.gzip && takes.has('gzip') ? 'gzip' : v.identity ? 'identity' : null;
  const tag = `"${b.id}.${name}.${enc || 'unpacked'}"`;
  const headers: Record<string, string | number> = {
    'content-type': f.type, etag: tag, vary: members ? 'accept-encoding, cookie' : 'accept-encoding',
    'cache-control': members ? 'private, no-cache' : `${signed ? 'private' : 'public'}, max-age=${YEAR_S}, immutable`,
    'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin', 'referrer-policy': REFERRER_POLICY,
  };
  if (req.headers['if-none-match'] === tag) { res.writeHead(304, headers); res.end(); return; }
  if (enc) {
    if (enc !== 'identity') headers['content-encoding'] = enc;
    headers['content-length'] = v[enc]!.size;
  }
  res.writeHead(200, headers);
  if (req.method === 'HEAD') { res.end(); return; }
  // only packed copies, and a browser that takes neither: unpacked as it goes (no length known ahead)
  const streams: Array<Readable | Transform> = enc ? [createReadStream(v[enc]!.path)]
    : v.gzip ? [createReadStream(v.gzip.path), createGunzip()] : [createReadStream(v.br!.path), createBrotliDecompress()];
  pipeline([...streams, res], (e: NodeJS.ErrnoException | null) => {
    if (e && e.code !== 'ERR_STREAM_PREMATURE_CLOSE') log.warn('the office in a browser: a file was not sent whole', { file: name, error: errMsg(e) });
  });
}

/** The encodings an Accept-Encoding header takes (q=0 refuses one). */
export function accepted(header: string): Set<string> {
  const out = new Set<string>();
  for (const part of header.split(',')) {
    const [name, ...params] = part.trim().toLowerCase().split(';').map((x) => x.trim());
    const q = params.find((p) => p.startsWith('q='));
    if (name && !(q && !(Number(q.slice(2)) > 0))) out.add(name);
  }
  return out;
}

// ---- sign-in (auth.type github: the office's own sign-in; oidc with web_client_id: the provider's, rp.ts) ----

async function signIn(d: PlayDeps, req: IncomingMessage, res: ServerResponse, base: string, from: string, way: Way): Promise<void> {
  if (!pagesSignIn(d.office) || !(way.world || d.build)) { redirect(res, way.to, 302); return; }
  if ((await sessionOf(d, req, base)).may) {
    // signed in before the office had the page at /world, over plain http: its cookie goes there too
    if (way.world && !base.startsWith('https:')) keepSession(d, res, base, cookies(req)[sessionCookie(base).name] || '', PAGE_SESSION_S);
    redirect(res, way.to, 303);
    return;
  }
  if (d.limited('playin:' + from, 30)) { message(d, res, 429, 'Too many sign-ins', 'Too many sign-ins from here. Wait a minute and try again.', [], { 'retry-after': '60' }); return; }
  // PKCE, a state and the address's own options, kept in a cookie of this browser until it comes back from the sign-in
  const verifier = random(32), state = random(18), c = signinCookie(base);
  let to: string;
  if (d.office.cfg.auth.type === 'oidc') {
    try { to = await d.office.pages.authorizeUrl('play', base, state, verifier); }
    catch (e) {
      log.warn('the office in a browser: the identity provider did not answer', { error: errMsg(e) });
      return message(d, res, 503, 'The sign-in did not start', 'The sign-in service did not answer. Try again in a minute.', [['Try again', `/play/signin${way.opts}`], joinLink(d)], { 'retry-after': '60' });
    }
  } else {
    to = `/oauth/authorize?${new URLSearchParams({
      response_type: 'code', client_id: clientIdOf(d.office), redirect_uri: `${base}/play/callback`, scope: 'openid',
      state, code_challenge: sha256(verifier), code_challenge_method: 'S256',
    })}`;
  }
  setCookie(res, c.name, `${state}.${verifier}.${way.opts.slice(1)}`, { path: c.path, maxAge: SIGNIN_TTL_S, secure: c.secure });
  redirect(res, to, 302);
}

async function callback(d: PlayDeps, req: IncomingMessage, res: ServerResponse, url: URL, base: string): Promise<void> {
  if (!pagesSignIn(d.office)) { redirect(res, '/play', 302); return; }
  const c = signinCookie(base), kept = cookies(req)[c.name] || '';
  setCookie(res, c.name, '', { path: c.path, maxAge: 0, secure: c.secure });
  const [state, verifier, wanted = ''] = kept.split('.');
  const way = wayOf(d, wanted), q = url.searchParams;
  const again: Array<[string, string]> = [['Sign in again', `/play/signin${way.opts}`], joinLink(d)];
  const ours = !!state && !!verifier && safeEqual(state, q.get('state') || '');
  if (!ours) return message(d, res, 400, 'The sign-in did not go through', 'This sign-in was started in another browser, or it is too old.', again);
  // RFC 9207: the answer names its sign-in service (the office itself, or the identity provider)
  const oidc = d.office.cfg.auth.type === 'oidc', issuer = oidc ? d.office.cfg.auth.issuer : base;
  if (q.get('iss') && q.get('iss') !== issuer) return message(d, res, 400, 'The sign-in did not go through', 'The answer came from another sign-in service.', again);
  if (q.get('error')) return message(d, res, 403, 'The sign-in did not go through', (q.get('error_description') || 'The sign-in was refused.').slice(0, 300), again);
  if (oidc) {
    let r: Awaited<ReturnType<Office['pages']['finish']>>;
    try { r = await d.office.pages.finish('play', base, q.get('code') || '', verifier); }
    catch (e) { log.warn('the office in a browser: the sign-in failed', { error: errMsg(e) }); return message(d, res, 500, 'The sign-in did not go through', 'Something went wrong. Try again.', again); }
    if ('error' in r) return message(d, res, 400, 'The sign-in did not go through', r.error, again);
    keepSession(d, res, base, r.cookie, PAGE_SESSION_S);
    return redirect(res, way.to);
  }
  let r: Awaited<ReturnType<Office['issuer']['pageSignIn']>>;
  try { r = await d.office.issuer.pageSignIn(WEB_PAGE, q.get('code') || '', `${base}/play/callback`, verifier); }
  catch (e) { log.warn('the office in a browser: the sign-in failed', { error: errMsg(e) }); return message(d, res, 500, 'The sign-in did not go through', 'Something went wrong. Try again.', again); }
  if ('error' in r) return message(d, res, 400, 'The sign-in did not go through', r.error, again);
  keepSession(d, res, base, r.cookie, WEB_PAGE.maxAgeS);
  redirect(res, way.to);
}

/** POST /play/token: an access token for the app, from this browser's page session (the answer is the only place it
 * appears), and the person it is for. 401 when the browser is not signed in (any more): the app then offers to sign in. */
async function token(d: PlayDeps, req: IncomingMessage, res: ServerResponse, base: string, from: string): Promise<void> {
  if (!pagesSignIn(d.office)) { sendJson(res, 400, { error: 'no_sign_in', message: 'This office has no sign-in for the office in a browser.' }); return; }
  if (!browserCanRun(base)) { sendJson(res, 403, { error: 'not_secure', message: NOT_SECURE }); return; }
  if (d.limited('playtok:' + from, TOKENS_PER_MINUTE)) { sendJson(res, 429, { error: 'rate_limited', message: 'Too many requests. Wait a minute.' }, { 'retry-after': '60' }); return; }
  if (d.office.cfg.auth.type === 'oidc') {
    // the identity provider's own access token, renewed with the page session's refresh token when it runs out
    const t = await d.office.pages.token(cookies(req)[sessionCookie(base).name] || '');
    if ('access_token' in t) sendJson(res, 200, t, { pragma: 'no-cache' });
    else sendJson(res, t.status, { error: t.error, message: t.message }, t.status === 503 ? { 'retry-after': '60' } : {});
    return;
  }
  const { s, down } = await sessionOf(d, req, base);
  // as the apps' renewal (oauth.ts): the sign-in is kept, and the app says so and tries again
  if (down) { sendJson(res, 503, { error: 'temporarily_unavailable', message: 'GitHub did not answer, so the office cannot check your sign-in. Try again in a minute.' }, { 'retry-after': '60' }); return; }
  if (!s) { sendJson(res, 401, { error: 'signed_out', message: 'Your sign-in has ended. Sign in again.' }); return; }
  sendJson(res, 200, await d.office.issuer.webToken(base, s), { pragma: 'no-cache' });
}

/** POST /play/signout: this browser's sign-in ends (its tokens with it), its live sockets close, the cookie goes. */
async function signOut(d: PlayDeps, req: IncomingMessage, res: ServerResponse, base: string): Promise<void> {
  const c = sessionCookie(base), v = cookies(req)[c.name];
  let sockets = 0;
  if (v && d.office.cfg.auth.type === 'github') {
    const family = await d.office.issuer.endPageSession(WEB_PAGE, v);
    if (family) sockets = d.live.endFamily(family);
  } else if (v && d.office.pages.on()) {
    const family = await d.office.pages.end('play', v);
    if (family) sockets = d.live.endFamily(family);
  }
  keepSession(d, res, base, '', 0);
  if (v) log.info('the office in a browser: signed out', { sockets });
  sendJson(res, 200, { ok: true });
}

/** The way back to the office's own page (/join). A hosted world's is no invite: its people are kept at its hub, which
 * has the invite link (pages.ts joinPage). */
export const joinLink = (d: PlayDeps): [string, string] => [d.office.runtime.peoplePage?.() ? 'Start page' : 'Invite page', '/join'];

export function message(d: PlayDeps, res: ServerResponse, status: number, title: string, text: string, links: Array<[string, string]> = [], headers: Record<string, string> = {}): void {
  const n = nonce();
  sendHtml(res, status, messagePage({ nonce: n, title, text, links, bad: status >= 400, brand: brandText(d.office.cfg) }), pageCsp(n), headers);
}
