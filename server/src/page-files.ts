// A packed page's folder and the policy its page runs under: what /play (play.ts) and /world (world-page.ts) share of
// it, and the Tower's own rules: which files a build may hold, the hashes of its page, its policy. The pages of the clubs
// and the page for a class have the same rules, and an id that says which page it is. It imports nothing but Node, so the
// packer (web/tools/pack.mjs) packs by these very rules with plain node, and the packer's test (web/test/pack.test.mjs)
// holds the real page to this policy.
import { createHash } from 'node:crypto';

/** The build's id, written by the packers (docker/pack-play.ts, web/tools/pack.mjs) from its files' contents. */
export const ID_FILE = 'build-id';
/** An origin that a policy may name: a plain host, and a port. */
export const PLAIN_ORIGIN = /^https?:\/\/(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(:\d{1,5})?$/i;
/** An inline block's hash, as a policy names it ('sha256-<this>'). */
export const hashOf = (text: string): string => createHash('sha256').update(text, 'utf8').digest('base64');

// ---- the pages at /world ----

/** There is one for each kind of world (world.ts THEME_PAGE): `tower` for an office (its page web/, named after the first
 * of its two looks; the house, which is how it opens now, is in the same build), one for a padel club, one for a soccer
 * club, and one for a class. A build's id says which one it is: the office's is the packer's 16 of 0-9 and a-f, the
 * others have their name before that. So none of them ever stands in for another, whoever mixes up two folders or two
 * manifests. The folder itself has the packer's id. */
export type WorldPage = 'tower' | 'padel' | 'soccer' | 'class';
export const pageOf = (id: string): WorldPage => (/^(padel|soccer|class)[a-f0-9]{16}$/.exec(id)?.[1] ?? 'tower') as WorldPage;
export const pageId = (page: WorldPage, packed: string): string => (page === 'tower' ? packed : page + packed);
/** The page for a class goes to its signed-in members and to nobody else, on every request (world-page.ts). */
export const isClassPage = (id: string): boolean => pageOf(id) === 'class';
export const classPageId = (packed: string): string => pageId('class', packed);

/** The types of such a page's files, by extension: the only ones served. */
export const WORLD_TYPES: Readonly<Record<string, string>> = {
  '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.bin': 'application/octet-stream',
  '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
/** How deep a file may lie: so many folders, and then the file. */
export const WORLD_FOLDERS = 6;
/** One part of a path (a folder or the file): never one that starts with a dot. */
export const WORLD_PART = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,100}$/;
/** The packer's own two files with a served type (web/tools/pack.mjs): the build's manifest, and the list of its objects. */
export const WORLD_MANIFEST = 'manifest.json', WORLD_LIST = '_files.json';

/** A file's type by its path in the build ("office/main.js"), or null: not a path this page's files may have. */
export function worldType(path: string): string | null {
  if (path === WORLD_MANIFEST || path === WORLD_LIST) return null;
  const parts = path.split('/');
  if (parts.length > WORLD_FOLDERS + 1 || !parts.every((p) => WORLD_PART.test(p))) return null;
  const file = parts[parts.length - 1], dot = file.lastIndexOf('.'), ext = dot > 0 ? file.slice(dot) : '';
  return Object.hasOwn(WORLD_TYPES, ext) ? WORLD_TYPES[ext] : null;
}

/** The hashes of the page's inline blocks: every <script> without a src (the import map is one) and every <style>. The
 * CSP allows exactly these. The text as a browser hashes it: CR LF, and a lone CR, are LF. */
export function worldHashes(html: Buffer): { scripts: string[]; styles: string[] } {
  const text = html.toString('utf8').replace(/\r\n?/g, '\n');
  const inline = (tag: string): string[] => [...text.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}\\s*>`, 'gi'))].filter((m) => !/\ssrc\s*=/i.test(m[1])).map((m) => hashOf(m[2]));
  return { scripts: inline('script'), styles: inline('style') };
}

/** The page's Content-Security-Policy: scripts, styles and fonts from its own build's folder, its inline blocks by hash
 * (the import map and the styles in the page), WebAssembly ('wasm-unsafe-eval', never 'unsafe-eval'), pictures from here
 * and made in the page, requests and the live socket to this office only. No frames, forms, plugins or base (and a worker
 * can only be one of the folder's scripts). `base`: the office's public address. */
export function worldCsp(b: { id: string; scripts: string[]; styles: string[] }, base: string): string {
  let origin = '';
  try { origin = new URL(base).origin; } catch { /* no address: 'self' only */ }
  // an address that a policy cannot name (an office without public_url takes it from the Host header; an IPv6 address)
  // gives 'self' only: a request's own header never adds to its policy
  const ok = PLAIN_ORIGIN.test(origin) && !origin.includes('['), own = ok ? `${origin}/world/${b.id}/` : "'self'";
  const hashes = (list: string[]): string => [...new Set(list)].map((h) => ` 'sha256-${h}'`).join('');
  return [
    "default-src 'none'", `script-src ${own}${hashes(b.scripts)} 'wasm-unsafe-eval'`, `style-src ${own}${hashes(b.styles)}`, `font-src ${own}`,
    "img-src 'self' data: blob:", `connect-src 'self'${ok ? ` ${origin.replace(/^http/, 'ws')}` : ''}`,
    "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'",
  ].join('; ');
}
