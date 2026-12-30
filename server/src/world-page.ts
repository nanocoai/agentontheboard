// The page of an office's own (/world, no engine to download), served by the office itself beside the app's page (/play,
// play.ts). Each kind of world has its page: an office the Tower (web/), a padel and a soccer club one each (web/clubs), a
// classroom one of the same form that is made for a class; this server has none for a class of its own, its host gives it
// one or --class names its folder (below). A world whose page this server does not have goes on to /play.
//   GET  /world                  signed in (or an office without sign-in): on to the page; else a page to sign in from
//   GET  /world/<build>/         the page (no-store; a CSP from its own inline blocks, the import map too)
//   GET  /world/<build>/<path>   its files: kept a year by the browser, brotli or gzip as the browser takes them; in an
//                                office with a sign-in only for a signed-in browser
// The rest is play.ts': the sign-in (/play/signin?go=world comes back here), the page session, POST /play/token and
// POST /play/signout, the secure address and the limits' keys. The address's own options (tv, quality, lang, floor) go
// through every redirect and the sign-in; any other option is dropped.
// The page is many small files in folders, and a file's address in this server is its path in the build. page-files.ts
// says which paths there are (worldType) and has the page's policy (worldCsp). The builds: OFFICE_WORLD_DIR or --world, and
// for the clubs OFFICE_PADEL_DIR or --padel and OFFICE_SOCCER_DIR or --soccer; in the image /app/world, /app/padel and
// /app/soccer, packed at build time by web/tools/pack.mjs (packed copies, the build's id, its manifest and the list of its
// objects). web/public itself works too; a club's page is put together first (web/clubs/tools/gather.mjs). A server whose build files another server sends (a hosted world's
// router) takes the manifest (fromWorldManifest), and officeApp takes a function when the build can change while it runs,
// as for /play.
//
// A build's id says which page it is ("padel…", "soccer…", "class…"; page-files.ts pageOf), and a world opens only its own
// (play.ts hasWorld).
//
// The page for a class: OFFICE_CLASS_DIR or --class (a folder as the Tower's), or a manifest. The page and each of its files go to signed-in members of the class and to nobody
// else: every request is checked, the browser asks again each time, and no other cache keeps them. A class without a
// sign-in (a made-up one, for tests) opens it on its own computer only.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import type { Office } from './office.ts';
import {
  browserCanRun, buildFile, builtFrom, hasWorld, joinLink, message, noPages, notSecure, opens, pagesSignIn, PLAY_PER_MINUTE,
  playManifest, playQuery, sessionOf, start, worldQuery, type Encoding, type PlayBuild, type PlayDeps, type PlayFile, type PlayManifest,
} from './play.ts';
import { ID_FILE, isClassPage, pageId, pageOf, WORLD_FOLDERS, WORLD_PART, worldCsp, worldHashes, worldType, type WorldPage } from './page-files.ts';
import { callersApart, clientIp, isLoopbackHost, originOf, rateKey, redirect, sendHtml, sendJson } from './web.ts';
import { log, errMsg } from './log.ts';

/** The page's files a minute per address: a first visit, and the first one after an update, loads about 230, and a
 * company behind one address whose people are signed in may come in at the same minute (250 of them here). A file refused
 * is a page that does not open, so this stops only what is no visit. (The page itself and /world count as /play's do:
 * PLAY_PER_MINUTE.) */
export const WORLD_FILES_PER_MINUTE = 60_000;

/** The page's build: as the app's (play.ts PlayBuild), with its files by their paths. */
export type WorldBuild = PlayBuild;
export type WorldManifest = PlayManifest;

/** The pages in the log's words, and what a link to each of them says. */
const NAMES: Record<WorldPage, string> = { tower: 'the office\'s page', padel: 'the padel club\'s page', soccer: 'the soccer club\'s page', class: 'the page for a class' };
const OPEN: Record<WorldPage, string> = { tower: 'Open the office', padel: 'Open the club', soccer: 'Open the club', class: 'Open the classroom' };

/** Every file under `root`, by its path, sorted; no deeper than a path may be. (A link counts as what it leads to.) */
function filesUnder(root: string, what: string): Array<{ path: string; size: number; at: number }> {
  const out: Array<{ path: string; size: number; at: number }> = [];
  const walk = (folder: string, depth: number): void => {
    for (const n of readdirSync(join(root, folder)).sort()) {
      if (!WORLD_PART.test(n)) continue;
      const path = folder ? `${folder}/${n}` : n;
      let st: ReturnType<typeof statSync>;
      // a local folder may hold a broken link, or a file that goes away meanwhile: left out, the rest is served
      try { st = statSync(join(root, path)); } catch (e) { log.warn(`${what}: a file of the build cannot be read, so it is left out`, { file: path, error: errMsg(e) }); continue; }
      if (st.isDirectory()) { if (depth < WORLD_FOLDERS) walk(path, depth + 1); } else if (st.isFile()) out.push({ path, size: st.size, at: Math.floor(st.mtimeMs) });
    }
  };
  walk('', 0);
  return out;
}

/** The build of one of the pages in `dir` (read once, at the start), or null when there is none: no folder named, no
 * index.html in it, or a file that the page names is missing. Each file may come as it is and as <name>.br and
 * <name>.gz. Its id says which page it is. */
export function loadPage(page: WorldPage, dir: string | undefined): WorldBuild | null {
  if (!dir) return null;
  const root = resolve(dir), what = NAMES[page], off = 'so /world leads to /play';
  let html: Buffer, found: ReturnType<typeof filesUnder>;
  try {
    if (!readdirSync(root).includes('index.html')) { log.info(`${what}: no build here, ${off}`, { dir: root }); return null; }
    html = readFileSync(join(root, 'index.html'));
    found = filesUnder(root, what);
  } catch (e) { log.warn(`${what}: the build's folder cannot be read, ${off}`, { dir: root, error: errMsg(e) }); return null; }
  const files = new Map<string, PlayFile>(), seen: string[] = [];
  let id = '';
  for (const f of found) {
    if (f.path === ID_FILE) { id = readFileSync(join(root, ID_FILE), 'utf8').trim(); continue; }
    const enc: Encoding = f.path.endsWith('.br') ? 'br' : f.path.endsWith('.gz') ? 'gzip' : 'identity';
    const path = enc === 'identity' ? f.path : f.path.slice(0, -3), type = worldType(path);
    if (!type) continue;
    const file = files.get(path) || { type, variants: {} };
    file.variants[enc] = { path: join(root, f.path), size: f.size };
    files.set(path, file);
    seen.push(`${f.path}:${f.size}:${f.at}`);
  }
  // the scripts and styles that the page itself names: without one of them it stays empty
  const missing = [...html.toString('utf8').matchAll(/\b(?:src|href)="\.\/([^"?#]+)"/g)].map((m) => m[1]).filter((p) => !files.has(p));
  if (missing.length) { log.warn(`${what}: the build is not whole, ${off}`, { dir: root, missing }); return null; }
  // the id: from the files' contents when the packer wrote it, else from their paths, sizes and times (web/public)
  if (!/^[a-f0-9]{16,64}$/.test(id)) id = createHash('sha256').update(html).update(seen.join('\n')).digest('hex');
  id = id.slice(0, 16);
  const b: WorldBuild = { dir: root, id: pageId(page, id), html, ...worldHashes(html), files };
  log.info(`${what}: /world serves the build`, { dir: root, build: b.id, files: files.size });
  return b;
}
export const loadWorld = (dir: string | undefined): WorldBuild | null => loadPage('tower', dir);
export const loadClassPage = (dir: string | undefined): WorldBuild | null => loadPage('class', dir);

/** The build's manifest (JSON, made where the build is; the packer writes it as manifest.json), and the build of one,
 * for a server whose build files another server sends: the same page, CSP and redirects, and no files of its own. Null
 * when it is not one (play.ts fromManifest). */
export const worldManifest = (b: WorldBuild): WorldManifest => playManifest(b);
export const fromWorldManifest = (m: unknown): WorldBuild | null => builtFrom(m, worldHashes, NAMES.tower, '/world');
/** One of the other pages from its manifest, or null: another page's is none, whose id has another shape. */
export function fromPageManifest(page: WorldPage, m: unknown): WorldBuild | null {
  const b = builtFrom(m, worldHashes, NAMES[page], '/world');
  return b && pageOf(b.id) === page ? b : null;
}
export const fromClassManifest = (m: unknown): WorldBuild | null => fromPageManifest('class', m);

/** Whether the office opens at /world (as the Tower, a club's page or the page for a class), and where the button goes:
 * /play/signin?go=world (the pages sign in), /world (auth none), or null (another theme, no build, an address browsers do
 * not run it at, or an identity provider without the pages' client). */
export function worldLink(o: Office, build: WorldBuild | null, base: string): string | null {
  if (!hasWorld(o, build) || !browserCanRun(base)) return null;
  if (pagesSignIn(o)) return '/play/signin?go=world';
  return o.cfg.auth.type === 'none' && !(isClassPage(build.id) && !onLoopback(base)) ? '/world' : null;
}

const onLoopback = (base: string): boolean => { const at = originOf(base); return !!at && isLoopbackHost(new URL(at).hostname); };
/** The page for a class in a class without a sign-in, asked for by another computer: nobody can tell who that is. True when
 * it is so, and answered. (This computer: by the address asked for, and by the connection, which no proxy passed on.) */
function notHere(d: PlayDeps, req: IncomingMessage, res: ServerResponse, base: string, b: WorldBuild): boolean {
  if (!isClassPage(b.id) || pagesSignIn(d.office)) return false;
  if (onLoopback(base) && isLoopbackHost((req.socket.remoteAddress || '').replace(/^::ffff:/i, '')) && callersApart(req, undefined, false)) return false;
  message(d, res, 403, 'Not from here', 'This class has no sign-in, so its page opens only on the computer that runs it.', [joinLink(d)]);
  return true;
}

/** Answers /world requests; false for other paths. `d.world`: the build of now. */
export async function worldPageRoutes(d: PlayDeps, req: IncomingMessage, res: ServerResponse, url: URL, base: string): Promise<boolean> {
  const path = url.pathname, o = d.office;
  if (path !== '/world' && !path.startsWith('/world/')) return false;
  const m = /^\/world\/([A-Za-z0-9]{1,64})(\/(.*))?$/.exec(path), name = m?.[3];
  const from = rateKey(clientIp(req, o.cfg.server));
  if (name ? d.limited('worldfile:' + from, WORLD_FILES_PER_MINUTE) : d.limited('play:' + from, PLAY_PER_MINUTE)) {
    message(d, res, 429, 'Too many requests', 'Too many requests from here. Wait a minute and try again.', [], { 'retry-after': '60' });
    return true;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { message(d, res, 405, 'Not here', 'This address takes no such request.'); return true; }
  const b = hasWorld(o, d.world) ? d.world : null;
  if (!b) {
    if (name) sendJson(res, 404, { error: 'not_found', message: 'No such file in this build. Reload the page.' });
    else redirect(res, `/play${playQuery(url.search)}`, 302);
    return true;
  }
  if (notSecure(d, res, base, b) || noPages(d, res) || notHere(d, req, res, base, b)) return true;
  if (name) { await buildFile(d, req, res, base, b, m![1], name); return true; }
  const opts = worldQuery(url.search, o), page = `/world/${b.id}/${opts}`;
  if (path === '/world' || path === '/world/') { await start(d, req, res, base, b, page, opts ? `${opts}&go=world` : '?go=world'); return true; }
  if (!m) { message(d, res, 404, 'Not found', 'There is nothing at this address.', [[OPEN[pageOf(b.id)], '/world'], joinLink(d)]); return true; }
  // the page: of this build only (a page of an older build goes to the new one), with the slash its files need
  if (m[1] !== b.id || !m[2]) { redirect(res, m[1] === b.id ? page : `/world${opts}`, 302); return true; }
  if (pagesSignIn(o) && !opens(b, await sessionOf(d, req, base))) { redirect(res, `/world${opts}`, 302); return true; }
  sendHtml(res, 200, b.html.toString('utf8'), worldCsp(b, base), { 'cross-origin-opener-policy': 'same-origin' });
  return true;
}
