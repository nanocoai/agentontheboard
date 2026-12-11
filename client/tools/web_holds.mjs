// What the web build must not hold: every pack the "Web" preset leaves out whole (`packs/<id>/*` in its
// exclude_filter, client/export_presets.cfg: the private packs, a pack that is not public yet) and every file it
// leaves out by its exact name (a demo that is not public yet, the upper floor's lights). Every world's /play serves
// the web build, so web.mjs checks each export against them, and the worlds' upload each build it is given, made by
// web.mjs or not:
// - by path (heldFiles): its index.pck holds no file of such a pack, and none of those files, not even as its import or
//   remap note (Godot exports a file's imported data only with the file);
// - by content (heldBytes, heldCopies): no file of the pck holds the bytes of one of them under another path, nor the
//   bytes of their imported copies (when the client has been imported here: .godot/imported). A copy the export or the
//   import changes (a text scene made binary, a picture imported with other settings) is other bytes, and not found.
// The pck's directory is read with server/src/pck.ts, so this needs Node 22.18 or later. Types: web_holds.d.mts.
// Tests: client/tests/web_holds.test.mjs.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { readPck, withFile } from '../../server/src/pck.ts';

/** What the preset named `name` leaves out, from export_presets.cfg's text: its whole packs, as folders
 *  ('packs/<id>/'), then its files named exactly (no wildcard). Throws when the file has no such preset. */
export function webHolds(presets, name = 'Web') {
  const sections = {};
  let section = '';
  for (const line of presets.split('\n')) {
    const s = line.match(/^\[(.+)\]\s*$/);
    if (s) { section = s[1]; continue; }
    const kv = line.match(/^(\w+)="(.*)"\s*$/);
    if (kv && /^preset\.\d+$/.test(section)) (sections[section] ||= {})[kv[1]] = kv[2];
  }
  const preset = Object.values(sections).find((k) => k.name === name);
  if (!preset) throw new Error(`export_presets.cfg has no "${name}" preset`);
  const filters = (preset.exclude_filter || '').split(',').map((f) => f.trim().replace(/^res:\/\//, ''))
    .filter(Boolean);
  const packs = filters.map((f) => f.match(/^packs\/([^/*?]+)\/\*$/)).filter(Boolean).map((m) => `packs/${m[1]}/`);
  return [...packs, ...filters.filter((f) => !/[*?]/.test(f) && !f.endsWith('/'))];
}

/** Whether `holds` covers the path `p` (without res://): a file in one of its folders (ending in '/'), or one of its
 *  files, itself or as its import or remap note. Godot's filters ignore case. */
function isHeld(p, holds) {
  const l = p.toLowerCase();
  return holds.some((h) => {
    const k = h.toLowerCase();
    return k.endsWith('/') ? l.startsWith(k) : l === k || l.replace(/\.(import|remap)$/, '') === k;
  });
}

/** The files of the pck at `pck` (paths without res://, in the pck's order) that `holds` covers (isHeld). */
export function heldFiles(pck, holds) {
  return withFile(pck, readPck).entries.map((e) => e.path.replace(/^res:\/\//, '')).filter((p) => isHeld(p, holds));
}

const sha = (b) => createHash('sha256').update(b).digest('hex');

/** The files under the folder `dir` (links followed, each folder once), by their paths from `dir`'s own path. */
function filesUnder(dir, seen = new Set()) {
  let real;
  try { real = realpathSync(dir); } catch { return []; }
  if (seen.has(real)) return [];
  seen.add(real);
  return readdirSync(dir).sort().flatMap((n) => {
    const p = join(dir, n);
    let s;
    try { s = statSync(p); } catch { return []; } // a link to nothing
    return s.isDirectory() ? filesUnder(p, seen) : s.isFile() ? [p] : [];
  });
}

/** A source's files and their imported copies, each [file, what it is]: the file itself, and for an import note the
 *  files its dest_files names that the client's import made (in .godot/imported). */
function withImports(client, files) {
  return files.flatMap((f) => {
    const own = [[f, relative(client, f)]];
    if (!f.endsWith('.import')) return own;
    const m = readFileSync(f, 'utf8').match(/^dest_files=\[(.*)\]\s*$/m);
    const made = m ? [...m[1].matchAll(/"res:\/\/([^"]+)"/g)].map((d) => join(client, d[1])).filter((d) => existsSync(d)) : [];
    return [...own, ...made.map((d) => [d, `${relative(client, f).replace(/\.import$/, '')} (imported)`])];
  });
}

/** The bytes the web build must hold under no path, from the client folder `client`: {bytes: SHA-256 -> what holds
 *  them, sizes, files, imported}. Each held file and each file of a held pack (links followed), and the imported
 *  copies the client's import made of them (none when the client has not been imported). Bytes that another file of an
 *  open pack holds too, or an imported copy of one, are open, not held: the kit's shared pictures (a knit's), a
 *  .gitignore. */
export function heldBytes(client, holds) {
  const held = withImports(client, holds.flatMap((h) => {
    const at = join(client, h);
    if (h.endsWith('/')) return filesUnder(at);
    return [at, `${at}.import`].filter((f) => existsSync(f) && statSync(f).isFile());
  }));
  const bytes = new Map(), sizes = new Set();
  for (const [f, what] of held) {
    const h = sha(readFileSync(f));
    if (!bytes.has(h)) bytes.set(h, what);
    sizes.add(statSync(f).size);
  }
  const packs = join(client, 'packs');
  const open = existsSync(packs) ? readdirSync(packs).sort().filter((n) => !isHeld(`packs/${n}/`, holds) &&
    statSync(join(packs, n), { throwIfNoEntry: false })?.isDirectory()) : [];
  for (const n of open) {
    for (const [f, what] of withImports(client, filesUnder(join(packs, n)))) {
      // a file an open pack holds but the preset leaves out by name stays held
      if (!isHeld(what.replace(/ \(imported\)$/, ''), holds) && sizes.has(statSync(f).size)) bytes.delete(sha(readFileSync(f)));
    }
  }
  return { bytes, sizes, files: held.filter(([, w]) => !w.endsWith(' (imported)')).length,
    imported: held.filter(([, w]) => w.endsWith(' (imported)')).length };
}

/** The files of the pck at `pck` that hold the bytes of a held file (`held`: heldBytes) under a path `holds` does not
 *  cover: [{path, of}], in the pck's order. Only files of a held file's size are read. */
export function heldCopies(pck, held, holds) {
  return withFile(pck, (src) => readPck(src).entries.flatMap((e) => {
    const p = e.path.replace(/^res:\/\//, '');
    if (!held.sizes.has(e.size) || isHeld(p, holds)) return [];
    const of = held.bytes.get(sha(src.read(e.offset, e.size)));
    return of ? [{ path: p, of }] : [];
  }));
}
