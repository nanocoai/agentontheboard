// The Tower (/world): the office as a page of its own (web/, no engine to download), served by the office itself beside
// the app's page (/play, play.ts). It is for offices of the theme office: every other theme, and a server without this
// build, goes on to /play.
//   GET  /world                  signed in (or an office without sign-in): on to the page; else a page to sign in from
//   GET  /world/<build>/         the page (no-store; a CSP from its own inline blocks, the import map too)
//   GET  /world/<build>/<path>   its files: kept a year by the browser, brotli or gzip as the browser takes them; in an
//                                office with a sign-in only for a signed-in browser
// The rest is play.ts': the sign-in (/play/signin?go=world comes back here), the page session, POST /play/token and
// POST /play/signout, the secure address and the limits' keys. The address's own options (tv, quality, lang, floor) go
// through every redirect and the sign-in; any other option is dropped.
// The page is many small files in folders, and a file's address in this server is its path in the build. page-files.ts
// says which paths there are (worldType) and has the page's policy (worldCsp). The build: OFFICE_WORLD_DIR or --world; in
// the image /app/world, packed at build time by web/tools/pack.mjs (packed copies, the build's id, its manifest and the
// list of its objects). web/public itself works too. A server whose build files another server sends (a hosted world's
// router) takes the manifest (fromWorldManifest), and officeApp takes a function when the build can change while it runs,
// as for /play.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import type { Office } from './office.ts';
import {
  browserCanRun, buildFile, builtFrom, hasWorld, joinLink, message, noPages, notSecure, pagesSignIn, PLAY_PER_MINUTE, playManifest,
  playQuery, sessionOf, start, worldQuery, type Encoding, type PlayBuild, type PlayDeps, type PlayFile, type PlayManifest,
} from './play.ts';
import { ID_FILE, WORLD_FOLDERS, WORLD_PART, worldCsp, worldHashes, worldType } from './page-files.ts';
import { clientIp, rateKey, redirect, sendHtml, sendJson } from './web.ts';
import { log, errMsg } from './log.ts';

/** The page's files a minute per address: a first visit, and the first one after an update, loads about 230, and a
 * company behind one address whose people are signed in may come in at the same minute (250 of them here). A file refused
 * is a page that does not open, so this stops only what is no visit. (The page itself and /world count as /play's do:
 * PLAY_PER_MINUTE.) */
export const WORLD_FILES_PER_MINUTE = 60_000;

/** The page's build: as the app's (play.ts PlayBuild), with its files by their paths. */
export type WorldBuild = PlayBuild;
export type WorldManifest = PlayManifest;

/** Every file under `root`, by its path, sorted; no deeper than a path may be. (A link counts as what it leads to.) */
function filesUnder(root: string): Array<{ path: string; size: number; at: number }> {
  const out: Array<{ path: string; size: number; at: number }> = [];
  const walk = (folder: string, depth: number): void => {
    for (const n of readdirSync(join(root, folder)).sort()) {
      if (!WORLD_PART.test(n)) continue;
      const path = folder ? `${folder}/${n}` : n;
      let st: ReturnType<typeof statSync>;
      // a local folder may hold a broken link, or a file that goes away meanwhile: left out, the rest is served
      try { st = statSync(join(root, path)); } catch (e) { log.warn('the Tower: a file of the build cannot be read, so it is left out', { file: path, error: errMsg(e) }); continue; }
      if (st.isDirectory()) { if (depth < WORLD_FOLDERS) walk(path, depth + 1); } else if (st.isFile()) out.push({ path, size: st.size, at: Math.floor(st.mtimeMs) });
    }
  };
  walk('', 0);
  return out;
}

/** The page's build in `dir` (read once, at the start), or null when there is none: no folder named, no index.html in
 * it, or a file that the page names is missing. Each file may come as it is and as <name>.br and <name>.gz. */
export function loadWorld(dir: string | undefined): WorldBuild | null {
  if (!dir) return null;
  const root = resolve(dir), off = 'so /world leads to /play';
  let html: Buffer, found: ReturnType<typeof filesUnder>;
  try {
    if (!readdirSync(root).includes('index.html')) { log.info(`the Tower: no build here, ${off}`, { dir: root }); return null; }
    html = readFileSync(join(root, 'index.html'));
    found = filesUnder(root);
  } catch (e) { log.warn(`the Tower: the build's folder cannot be read, ${off}`, { dir: root, error: errMsg(e) }); return null; }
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
  if (missing.length) { log.warn(`the Tower: the build is not whole, ${off}`, { dir: root, missing }); return null; }
  // the id: from the files' contents when the packer wrote it, else from their paths, sizes and times (web/public)
  if (!/^[a-f0-9]{16,64}$/.test(id)) id = createHash('sha256').update(html).update(seen.join('\n')).digest('hex');
  const b: WorldBuild = { dir: root, id: id.slice(0, 16), html, ...worldHashes(html), files };
  log.info('the Tower: /world serves the build', { dir: root, build: b.id, files: files.size });
  return b;
}

/** The build's manifest (JSON, made where the build is; the packer writes it as manifest.json), and the build of one,
 * for a server whose build files another server sends: the same page, CSP and redirects, and no files of its own. Null
 * when it is not one (play.ts fromManifest). */
export const worldManifest = (b: WorldBuild): WorldManifest => playManifest(b);
export const fromWorldManifest = (m: unknown): WorldBuild | null => builtFrom(m, worldHashes, 'the Tower', '/world');

/** Whether the office opens as the Tower, and where the button goes: /play/signin?go=world (the pages sign in), /world
 * (auth none), or null (another theme, no build, an address browsers do not run it at, or an identity provider without
 * the pages' client). */
export function worldLink(o: Office, build: WorldBuild | null, base: string): string | null {
  if (!hasWorld(o, build) || !browserCanRun(base)) return null;
  return pagesSignIn(o) ? '/play/signin?go=world' : o.cfg.auth.type === 'none' ? '/world' : null;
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
  if (notSecure(d, res, base, b) || noPages(d, res)) return true;
  if (name) { await buildFile(d, req, res, base, b, m![1], name); return true; }
  const opts = worldQuery(url.search), page = `/world/${b.id}/${opts}`;
  if (path === '/world' || path === '/world/') { await start(d, req, res, base, page, opts ? `${opts}&go=world` : '?go=world'); return true; }
  if (!m) { message(d, res, 404, 'Not found', 'There is nothing at this address.', [['Open the office', '/world'], joinLink(d)]); return true; }
  // the page: of this build only (a page of an older build goes to the new one), with the slash its files need
  if (m[1] !== b.id || !m[2]) { redirect(res, m[1] === b.id ? page : `/world${opts}`, 302); return true; }
  if (pagesSignIn(o) && !(await sessionOf(d, req, base)).may) { redirect(res, `/world${opts}`, 302); return true; }
  sendHtml(res, 200, b.html.toString('utf8'), worldCsp(b, base), { 'cross-origin-opener-policy': 'same-origin' });
  return true;
}
