// Content packs listed in office.yaml, served at /v0/packs/<id>/<version>/<file> with their sha256 and size
// (clients check both). A pack is built per platform family (files: {desktop: a.pck, mobile: b.pck}, listed as
// builds), a single archive (file), a folder (every file, plus a generated manifest.json of sha256 sums), or
// outside URLs (url, or builds with url, sha256 and size: a CDN; then the server only lists it).
// A Godot pack (.pck) is listed and served only when it passes the data-only check (pck.ts): no code, nothing
// outside the pack's own folder. A pack that fails is left out, with one error in the log per change of the file.
import { createHash } from 'node:crypto';
import { readFileSync, statSync, lstatSync, readdirSync, existsSync } from 'node:fs';
import { resolve, join, relative, sep, basename } from 'node:path';
import type { OfficeConfig, PackConfig } from './config.ts';
import { checkPck, pckFormat, withFile } from './pck.ts';
import { log } from './log.ts';

const sums = new Map<string, { mtime: number; size: number; sha: string }>();
export function sha256File(path: string): string {
  const st = statSync(path);
  const c = sums.get(path);
  if (c && c.mtime === st.mtimeMs && c.size === st.size) return c.sha;
  const sha = createHash('sha256').update(readFileSync(path)).digest('hex');
  sums.set(path, { mtime: st.mtimeMs, size: st.size, sha });
  return sha;
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else if (e.isFile()) out.push(p);
  }
  return out.sort();
}
export function manifestOf(cfg: OfficeConfig, p: PackConfig): { id: string; version: string; files: Array<{ path: string; sha256: string; size: number }> } {
  const dir = resolve(cfg.dir, p.dir!);
  return { id: p.id, version: p.version, files: walk(dir).map((f) => ({ path: relative(dir, f).split(sep).join('/'), sha256: sha256File(f), size: statSync(f).size })) };
}

const checks = new Map<string, { mtime: number; size: number; format?: string; ok: boolean }>();
/** A built pack file's format (godot-pck/4.7 for a Godot pack) and whether it may be served: a Godot pack must
 * pass the data-only check for its pack id. Other files are served as they are (format unknown). Cached per file. */
export function archiveCheck(path: string, packId: string): { format?: string; ok: boolean } {
  const st = statSync(path);
  const key = `${packId}\0${path}`;
  const c = checks.get(key);
  if (c && c.mtime === st.mtimeMs && c.size === st.size) return c;
  let out: { format?: string; ok: boolean } = { ok: true };
  const head = Buffer.alloc(4);
  withFile(path, (src) => {
    head.set(src.read(0, 4));
    if (head.toString('latin1') !== 'GDPC') return;
    const r = checkPck(src, packId);
    out = { format: r.info ? pckFormat(r.info) : undefined, ok: r.problems.length === 0 };
    if (!out.ok) log.error('pack refused: it is not a data-only pack, so it is not listed or served', { pack: packId, file: basename(path), problems: r.problems.slice(0, 20), more: Math.max(0, r.problems.length - 20) });
  });
  checks.set(key, { mtime: st.mtimeMs, size: st.size, ...out });
  return out;
}

const enc = encodeURIComponent;
/** The office.packs list for the feed. */
export function packList(cfg: OfficeConfig, base: string): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  for (const p of cfg.office.packs || []) {
    const e: Record<string, unknown> = { id: p.id, version: p.version };
    if (p.license) e.license = p.license;
    try {
      if (p.url) { e.url = p.url; if (p.sha256) e.sha256 = p.sha256; }
      else if (p.file) {
        const f = resolve(cfg.dir, p.file);
        const c = existsSync(f) ? archiveCheck(f, p.id) : { ok: false };
        if (c.ok) {
          e.url = `${base}/v0/packs/${enc(p.id)}/${enc(p.version)}/${enc(basename(f))}`; e.sha256 = sha256File(f); e.size = statSync(f).size;
          if (c.format) e.format = c.format;
        }
      } else if (p.dir) {
        const m = JSON.stringify(manifestOf(cfg, p));
        e.url = `${base}/v0/packs/${enc(p.id)}/${enc(p.version)}/manifest.json`;
        e.sha256 = createHash('sha256').update(m).digest('hex');
      }
      const builds: Record<string, Record<string, unknown>> = {};
      for (const [family, b] of Object.entries(p.builds || {})) builds[family] = { ...b };
      for (const [family, rel] of Object.entries(p.files || {})) {
        const f = resolve(cfg.dir, rel);
        if (!existsSync(f)) { log.warn('pack build file not found', { pack: p.id, family, file: basename(f) }); continue; }
        const c = archiveCheck(f, p.id);
        if (!c.ok) continue;
        builds[family] = { url: `${base}/v0/packs/${enc(p.id)}/${enc(p.version)}/${enc(basename(f))}`, sha256: sha256File(f), size: statSync(f).size, ...(c.format ? { format: c.format } : {}) };
      }
      if (Object.keys(builds).length) e.builds = builds;
    } catch { /* a missing pack file is listed without a url */ }
    out.push(e);
  }
  return out;
}

/** Resolves a pack download: the file on disk (or a generated manifest), or null. Never leaves the pack's folder. */
export function packFile(cfg: OfficeConfig, id: string, version: string, file: string): { path?: string; body?: Buffer; sha256: string; size?: number; public: boolean } | null {
  const p = (cfg.office.packs || []).find((x) => x.id === id && x.version === version);
  if (!p || p.url) return null;
  if (file.includes('\0')) return null;
  const pub = !!p.public;
  const named = [p.file, ...Object.values(p.files || {})].filter((x): x is string => !!x).map((f) => resolve(cfg.dir, f));
  const hit = named.find((f) => basename(f) === file);
  if (hit && existsSync(hit)) return archiveCheck(hit, p.id).ok ? { path: hit, sha256: sha256File(hit), size: statSync(hit).size, public: pub } : null;
  if (p.dir) {
    if (file === 'manifest.json') { const body = Buffer.from(JSON.stringify(manifestOf(cfg, p))); return { body, sha256: createHash('sha256').update(body).digest('hex'), public: pub }; }
    // only what the manifest lists (walk): no hidden files or folders (.git, .env) and no symbolic links, which
    // could lead outside the pack folder
    const segs = file.split('/');
    if (segs.some((s) => !s || s.startsWith('.'))) return null;
    const dir = resolve(cfg.dir, p.dir);
    let f = dir;
    for (let i = 0; i < segs.length; i++) {
      f = join(f, segs[i]);
      let st;
      try { st = lstatSync(f); } catch { return null; }
      if (i < segs.length - 1 ? !st.isDirectory() : !st.isFile()) return null;
    }
    if (!f.startsWith(dir + sep)) return null;
    return { path: f, sha256: sha256File(f), size: statSync(f).size, public: pub };
  }
  return null;
}
