#!/usr/bin/env node
// The web build on this computer, in one command: exports it with Godot's "Web" preset into client/build/web (git
// ignores client/build/), then serves that folder on 127.0.0.1 and prints the address of the demo office.
//   node client/tools/web.mjs [--school] [--no-export] [--no-serve] [--debug] [--port 8486]
// GODOT names the Godot binary (4.7.2, with its web export templates installed); the default is `godot` on the PATH.
// --no-export serves the last build; --no-serve only exports (CI); --debug exports the debug build; --port picks the
// first port to try (the next free one is taken when it is in use). The page needs no special headers (the build
// has no threads), so any static host can serve the same folder. Every world's /play serves this build: after an
// export, and before an old build is served, index.pck must hold nothing the preset leaves out whole or by name, nor
// a byte copy of it under another path (web_holds.mjs; Node 22.18 or later), and must hold the text server's break
// data (holdsTextData), else it fails and the build is removed.
// --school: the web build with the school, for the local copy on this computer only (docs/worlds.md, "The kids'
// gate"): the "Web school" preset (the Web preset with the school's two packs, its demo and its feature) into
// client/build/web-school, never client/build/web, held to that preset the same way, and it must hold the classroom
// (SCHOOL_FILES). The worlds' upload refuses it; with its own --school it puts it into a local store of its own for
// the local copy, and never into the bucket the worlds serve.
// Each export also changes the loader in index.js, so that the page holds index.pck once, not two to three times, and
// a piece of sound goes to the audio worklet without the rest of its buffer (web_loader.mjs); when the places to change
// are not there, it fails and the build is removed.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPck, withFile } from '../../server/src/pck.ts';
import { heldBytes, heldCopies, heldFiles, webHolds } from './web_holds.mjs';
import { packOnce } from './web_loader.mjs';
import { serveDir } from './web_serve.mjs';

const argv = process.argv.slice(2);
const has = (k) => argv.includes('--' + k);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const client = resolve(fileURLToPath(new URL('..', import.meta.url)));
const school = has('school');
const preset = school ? 'Web school' : 'Web';
const out = join(client, 'build', school ? 'web-school' : 'web');
/** What a build with the school holds (--school): the classroom, its class and its demo. */
const SCHOOL_FILES = ['packs/school/pack.json', 'packs/classmates/pack.json', 'demo/school.json'];

/** The size of the text server's break data in the pck at `pck` (res://icudt_godot.dat), else 0. An export template
 *  has none of its own: without it each code point is a letter, so a cut can take an emoji's skin tone or a keycap's
 *  mark away, and Thai wraps inside words. Each export adds it (project.godot:
 *  internationalization/locale/include_text_server_data) from the export templates' icudt_godot.dat. */
function holdsTextData(pck) {
  const e = withFile(pck, readPck).entries.find((f) => f.path.replace(/^res:\/\//, '') === 'icudt_godot.dat');
  return e ? e.size : 0;
}

/** The build in `out` against its preset (web_holds.mjs): by path, then by content; and it holds the text server's
 *  break data (holdsTextData), and with --school the classroom (SCHOOL_FILES). When it holds what the preset leaves
 *  out, lacks either, or cannot be checked, the build is removed and web.mjs fails. */
function checkBuild() {
  const holds = webHolds(readFileSync(join(client, 'export_presets.cfg'), 'utf8'), preset);
  const pck = join(out, 'index.pck');
  let held = null, bytes = null, copies = null, text = null, missing = null;
  try {
    held = heldFiles(pck, holds);
    bytes = heldBytes(client, holds);
    copies = heldCopies(pck, bytes, holds);
    text = holdsTextData(pck);
    const paths = new Set(withFile(pck, readPck).entries.map((e) => e.path.replace(/^res:\/\//, '')));
    missing = school ? SCHOOL_FILES.filter((f) => !paths.has(f)) : [];
  } catch (e) { console.error(`web: index.pck: ${e.message}`); }
  const bad = held === null || copies === null || text === null || missing === null ? 'could not be checked' :
    held.length ? `held ${held.length} file(s) the ${preset} preset leaves out, e.g. ${held.slice(0, 3).join(', ')}` :
      copies.length ? `held ${copies.length} byte copy(s) of what the ${preset} preset leaves out, e.g. ` +
        copies.slice(0, 3).map((c) => `${c.path} (${c.of})`).join(', ') :
        !text ? 'has no text server data (icudt_godot.dat: project.godot, internationalization/locale/' +
          'include_text_server_data): a cut would split letters' :
          missing.length ? `has no ${missing.join(', ')}: no school (are packs/school and packs/classmates here?)` : '';
  if (bad) {
    rmSync(out, { recursive: true, force: true });
    console.error(`web: the build ${bad}: it is removed`);
    process.exit(1);
  }
  const packs = holds.filter((h) => h.endsWith('/'));
  console.log(`web: index.pck holds nothing the ${preset} preset leaves out (${packs.join(', ') || 'no pack'}, and ` +
    `${holds.length - packs.length} file(s) by name), nor a byte copy of it (${bytes.files} file(s), ` +
    `${bytes.imported} imported copies); it holds the text server data (${(text / 1e6).toFixed(1)} MB)` +
    (school ? `, and the school (${SCHOOL_FILES.join(', ')})` : ''));
}

if (!has('no-export')) {
  const godot = process.env.GODOT || 'godot';
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  // Godot's scan skips a folder with a .gdignore: so it never imports the build's own pictures as project files
  const ignore = join(client, 'build', '.gdignore');
  if (!existsSync(ignore)) writeFileSync(ignore, '');
  const mode = has('debug') ? '--export-debug' : '--export-release';
  console.log(`web: exporting the ${preset} preset (${mode.slice(9)}) with ${godot} ...`);
  const t0 = Date.now();
  const r = spawnSync(godot, ['--headless', '--path', client, mode, preset, `build/${school ? 'web-school' : 'web'}/index.html`],
    { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const log = `${r.stdout || ''}${r.stderr || ''}`;
  if (r.error || r.status !== 0 || !existsSync(join(out, 'index.pck'))) {
    console.log(log.split('\n').slice(-40).join('\n'));
    console.error(`web: the export failed (${r.error ? r.error.message : `exit ${r.status}`})`);
    process.exit(1);
  }
  const js = join(out, 'index.js');
  try { writeFileSync(js, packOnce(readFileSync(js, 'utf8'))); } catch (e) {
    rmSync(out, { recursive: true, force: true });
    console.error(`web: ${e.message}. The build is removed`);
    process.exit(1);
  }
  const mb = (f) => (statSync(join(out, f)).size / 1e6).toFixed(1);
  const files = readdirSync(out).sort();
  console.log(`web: exported in ${((Date.now() - t0) / 1000).toFixed(0)} s to ${out}: ` +
    files.map((f) => `${f} ${mb(f)} MB`).join(', '));
  checkBuild();
}
if (has('no-serve')) process.exit(0);
if (!existsSync(join(out, 'index.html'))) {
  console.error(`web: no build in ${out} (run without --no-export)`);
  process.exit(1);
}
if (has('no-export')) checkBuild();
const { url } = await serveDir(out, { port: Number(opt('port', 8486)), tries: 20 });
console.log(`web: serving ${out}\n  the demo office:  ${url}?demo=1\n` + (school ? `  the classroom's demo:  ${url}?world=school\n` : '') +
  `  the connect screen: ${url}\nCtrl+C stops it.`);
