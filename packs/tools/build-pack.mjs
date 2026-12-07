#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Builds a content pack into one file per platform family, for an Office Server to list and serve.
//   node packs/tools/build-pack.mjs <pack dir> [--families desktop,mobile] [--out <dir>] [--godot <path>]
//                                   [--base-url <url>] [--no-import]
// Steps:
//   1. pack.json against the spec, the files it names, and its cast against the character kit (budgets included)
//   2. the client project must see the pack: client/packs/<id> or client/packs/private/<id>. When neither exists, a
//      link is made at client/packs/private/<id> (that folder is never committed and never goes into an app build)
//   3. Godot imports the project, then exports the pack once per family with the "pack <family>" preset and
//      AO_PACK_ONLY=<id>, so client/addons/office_tools/pack_export.gd keeps only the pack's own files
//   4. Godot's own files are taken out (project.binary, its caches, the project icon), and the result must pass the
//      data-only check that the server and the client run before they mount a pack (server/src/pck.ts)
//   5. budgets for the whole build: file size and the largest picture
//   6. writes <out>/<id>-<version>-<family>.pck (one <out>/<id>-<version>.pck when every family's build has the same
//      bytes) and <out>/<id>-<version>.builds.json, and prints office.yaml lines
// Needs Node 22.18 or later (it loads server/src/pck.ts as TypeScript), Godot 4 (--godot, GODOT, or godot on the
// PATH), pnpm install in spec/ and in packs/tools/character-kit/. See packs/README.md.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bufferSource, checkPck, keepOwnFiles, pckFormat, readPck } from '../../server/src/pck.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CLIENT = join(ROOT, 'client');

// Budgets for one build of a pack. Over `max` stops the build; over `warn` is a note.
export const PACK_BUDGETS = {
  bytes: { warn: 64e6, max: 256e6, what: 'bytes in one build' },
  pictureSide: { warn: 2048, max: 4096, what: 'pixels on the long side of a picture' },
};

// Every file path pack.json names, with where it is named.
export function packRefs(pack) {
  const refs = [], add = (path, where) => { if (typeof path === 'string' && path) refs.push({ path, where }); };
  add(pack.license && pack.license.notice, 'license.notice');
  for (const c of pack.cast || []) { add(c.model, `cast ${c.id} model`); add(c.face, `cast ${c.id} face`); }
  for (const l of pack.layouts || []) {
    add(l.details, `layout ${l.id} details`); add(l.navigation, `layout ${l.id} navigation`);
    for (const f of l.floors || []) add(f.scene, `layout ${l.id} floor ${f.id} scene`);
  }
  for (const i of pack.items || []) { add(i.model, `item ${i.id} model`); add(i.icon, `item ${i.id} icon`); add(i.card, `item ${i.id} card`); }
  return refs;
}

// Problems with those paths: each must be a plain path inside the pack, and the build must hold the file (or the
// import or remap note Godot writes in its place). held: paths inside the pack folder, as the build holds them.
export function refProblems(pack, held) {
  const problems = [];
  for (const { path, where } of packRefs(pack)) {
    const parts = path.split('/');
    if (path.includes('://') || path.startsWith('/') || /[\\:\0]/.test(path) || parts.some((s) => s === '' || s === '.' || s === '..')) {
      problems.push(`${where}: "${path}" is not a plain path inside the pack`);
      continue;
    }
    if (held && !held.has(path) && !held.has(path + '.import') && !held.has(path + '.remap')) problems.push(`${where}: the build has no ${path}`);
  }
  return problems;
}

// The width and height of a compressed texture (Godot's GST2 header), or null for anything else.
export function pictureSize(b) {
  if (b.length < 16 || b.toString('latin1', 0, 4) !== 'GST2') return null;
  return [b.readUInt32LE(8), b.readUInt32LE(12)];
}

// A finished build against PACK_BUDGETS: { problems, warnings, largest: { path, width, height } | null }
export function buildBudgets(pck) {
  const src = bufferSource(pck), info = readPck(src), problems = [], warnings = [];
  const over = (key, value, label) => { const B = PACK_BUDGETS[key];
    if (value > B.max) problems.push(`${label}: ${value} ${B.what}, over the budget of ${B.max}`);
    else if (value > B.warn) warnings.push(`${label}: ${value} ${B.what}, over the ${B.warn} that keeps downloads and memory small on phones`); };
  over('bytes', pck.length, 'build');
  let largest = null;
  for (const e of info.entries) {
    const sz = pictureSize(src.read(e.offset, Math.min(16, e.size)));
    if (!sz) continue;
    over('pictureSide', Math.max(sz[0], sz[1]), `picture ${e.path}`);
    if (!largest || Math.max(sz[0], sz[1]) > Math.max(largest.width, largest.height)) largest = { path: e.path, width: sz[0], height: sz[1] };
  }
  return { problems, warnings, largest };
}

const safeName = (s) => String(s).replace(/[^A-Za-z0-9._-]+/g, '_');
const shown = (p) => { const r = relative(process.cwd(), p); return r && !r.startsWith('..') ? r : p; };
const mb = (n) => (n / 1e6).toFixed(1) + ' MB';

function fail(msg) { console.error(`\nbuild-pack: ${msg}`); process.exit(1); }

function findGodot(given) {
  const tries = [given, process.env.GODOT, 'godot', process.platform === 'darwin' ? '/Applications/Godot.app/Contents/MacOS/Godot' : null].filter(Boolean);
  for (const g of tries) {
    const r = spawnSync(g, ['--version'], { encoding: 'utf8', timeout: 60e3 });
    if (r.status === 0 && /^4\.\d+/.test(r.stdout.trim())) return { path: g, version: r.stdout.trim() };
  }
  fail('no Godot 4 found: pass --godot <path>, set GODOT, or put godot on the PATH');
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: 60 * 60e3, ...opts });
  if (r.error) fail(`${cmd} ${args.join(' ')}: ${r.error.message}`);
  return r;
}

async function main() {
  const args = process.argv.slice(2), opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const valued = new Set(['--families', '--out', '--godot', '--base-url']);
  const pos = args.filter((a, i) => !a.startsWith('--') && !valued.has(args[i - 1]));
  if (pos.length !== 1) { console.error('usage: build-pack.mjs <pack dir> [--families desktop,mobile] [--out <dir>] [--godot <path>] [--base-url <url>] [--no-import]'); process.exit(2); }
  const packDir = realpathSync(resolve(pos[0]));
  const families = (opt('--families') || 'desktop,mobile').split(',').map((s) => s.trim()).filter(Boolean);
  const out = resolve(opt('--out') || join(CLIENT, 'build', 'packs'));
  const baseUrl = opt('--base-url');
  if (baseUrl && !/^https:\/\/[^\s]+$/.test(baseUrl)) fail('--base-url must be an https:// URL');

  // 1. the manifest, the files it names, the cast
  const packFile = join(packDir, 'pack.json');
  if (!existsSync(packFile)) fail(`${packFile} not found`);
  const pack = JSON.parse(readFileSync(packFile, 'utf8')), id = pack.id, version = pack.version;
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(String(id))) fail(`pack.json id "${id}" must be lower-case letters, digits, - and _`);
  if (!version) fail('pack.json has no version');
  console.log(`${pack.name || id}: pack ${id} ${version} from ${shown(packDir)}`);
  if (!existsSync(join(ROOT, 'spec', 'node_modules'))) fail('the spec checker is not installed: run pnpm install --frozen-lockfile in spec/');
  const v = run(process.execPath, [join(ROOT, 'spec', 'tools', 'validate.mjs'), packFile]);
  if (v.status !== 0) fail(`pack.json does not match the spec:\n${v.stderr || v.stdout}`);
  const refs = refProblems(pack, null);
  if (refs.length) fail(`pack.json:\n  ${refs.join('\n  ')}`);
  for (const { path, where } of packRefs(pack)) if (!existsSync(join(packDir, path))) fail(`${where}: ${path} is not in the pack folder`);
  if ((pack.cast || []).length) {
    let kit;
    try { kit = await import(pathToFileURL(join(ROOT, 'packs', 'tools', 'character-kit', 'check.mjs')).href); }
    catch (e) { fail(`the character kit is not installed (${e.code || e.message}): run pnpm install --frozen-lockfile in packs/tools/character-kit/`); }
    let notes = 0;
    for (const c of pack.cast) {
      const r = await kit.checkCharacter(join(packDir, dirname(c.model)));
      for (const p of r.problems) console.log(`  problem: ${c.id}: ${p}`);
      for (const w of r.warnings) if (/budget|keeps a full office/.test(w)) console.log(`  note: ${c.id}: ${w}`); else notes++;
      if (r.problems.length) fail(`${c.id} does not pass the character kit's checks (node packs/tools/character-kit/check.mjs ${shown(join(packDir, 'cast'))})`);
    }
    console.log(`  cast: ${pack.cast.length} characters pass the kit's checks${notes ? ` (${notes} notes about moves and faces; check.mjs lists them)` : ''}`);
  }

  // 2. the client project must see the pack
  const spots = [join(CLIENT, 'packs', id), join(CLIENT, 'packs', 'private', id)], seen = spots.filter((s) => existsSync(s));
  if (seen.length > 1) fail(`the client sees pack ${id} twice (${seen.map((s) => relative(ROOT, s)).join(' and ')}); keep one`);
  let linked = seen[0];
  if (linked && realpathSync(linked) !== packDir) fail(`${relative(ROOT, linked)} is another folder (${realpathSync(linked)}); move it away or build that one`);
  if (!linked) {
    linked = spots[1]; mkdirSync(dirname(linked), { recursive: true });
    symlinkSync(relative(dirname(linked), packDir), linked, 'dir');
    console.log(`  linked ${relative(ROOT, linked)} -> ${packDir} (not committed; app builds leave packs/private out)`);
  }

  // 3. import, then export each family
  const godot = findGodot(opt('--godot'));
  const projectVersion = (readFileSync(join(CLIENT, 'project.godot'), 'utf8').match(/config\/features=PackedStringArray\("(\d+\.\d+)"/) || [])[1];
  if (projectVersion && !godot.version.startsWith(projectVersion + '.')) fail(`the client project is for Godot ${projectVersion}; ${godot.path} is ${godot.version}`);
  const presets = readFileSync(join(CLIENT, 'export_presets.cfg'), 'utf8');
  for (const f of families) if (!presets.includes(`name="pack ${f}"`)) fail(`client/export_presets.cfg has no "pack ${f}" preset`);
  console.log(`  Godot ${godot.version}`);
  if (!args.includes('--no-import')) {
    const t0 = Date.now(), r = run(godot.path, ['--headless', '--path', CLIENT, '--import']);
    const own = `res://${relative(CLIENT, linked).split('\\').join('/')}/`;
    const errs = `${r.stdout}\n${r.stderr}`.split('\n').filter((l) => /ERROR/.test(l));
    const mine = errs.filter((l) => l.includes(own));
    for (const l of mine.slice(0, 20)) console.log('  godot: ' + l.trim());
    if (r.status !== 0) fail(`the Godot import failed (exit ${r.status})`);
    if (mine.length) fail(`Godot could not import ${mine.length} of the pack's files (above)`);
    console.log(`  imported in ${((Date.now() - t0) / 1000).toFixed(1)} s${errs.length ? ` (${errs.length} import errors elsewhere in the client project, not in this pack)` : ''}`);
  }
  mkdirSync(out, { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), 'pack-build-')), builds = {}, built = [], left = new Set();
  try {
    for (const family of families) {
      const raw = join(tmp, `${family}.pck`), t0 = Date.now();
      const r = run(godot.path, ['--headless', '--path', CLIENT, '--export-pack', `pack ${family}`, raw], { env: { ...process.env, AO_PACK_ONLY: id } });
      if (!/\[pack export\] keeping only res:\/\/packs\//.test(r.stdout)) fail(`the pack export filter did not run for ${family}: is the office_tools plugin on in client/project.godot?\n${r.stdout.slice(-2000)}\n${r.stderr.slice(-2000)}`);
      if (r.status !== 0 || !existsSync(raw)) fail(`the ${family} export failed (exit ${r.status}):\n${r.stderr.slice(-3000)}`);

      // 4. only the pack's own files, and the data-only check
      const { pck, dropped } = keepOwnFiles(bufferSource(readFileSync(raw)), id);
      for (const d of dropped) left.add(d);
      const check = checkPck(bufferSource(pck), id);
      if (check.problems.length) fail(`the ${family} build is not a data-only pack:\n  ${check.problems.slice(0, 30).join('\n  ')}`);
      if (check.foreignUids.length) console.log(`  note: ${family}: ${check.foreignUids.length} references by UID to files the pack does not give out (stale UIDs from an old import: reimport the pack to refresh them). The client refuses the pack if one of them names a file of the app.`);
      const own = check.ownFolder, held = new Set(check.info.entries.filter((e) => e.path.startsWith(own)).map((e) => e.path.slice(own.length)));
      const missing = refProblems(pack, held);
      if (missing.length) fail(`the ${family} build lacks files pack.json names:\n  ${missing.join('\n  ')}`);

      // 5. budgets
      const b = buildBudgets(pck);
      for (const w of b.warnings) console.log(`  note: ${family}: ${w}`);
      if (b.problems.length) fail(`the ${family} build is over budget:\n  ${b.problems.join('\n  ')}`);

      const sha256 = createHash('sha256').update(pck).digest('hex');
      built.push({ family, pck, sha256, format: pckFormat(check.info) });
      const pic = b.largest ? `, pictures up to ${b.largest.width}x${b.largest.height}` : '';
      console.log(`  ${family}: ${mb(pck.length)}, ${check.files} files${pic}, sha256 ${sha256.slice(0, 12)}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }

  // 6. the files: one per family, or one for all when every family's build has the same bytes (a pack whose
  //    pictures are not compressed for the GPU is the same everywhere)
  const same = built.every((x) => x.sha256 === built[0].sha256);
  for (const x of built) {
    const file = same ? `${safeName(id)}-${safeName(version)}.pck` : `${safeName(id)}-${safeName(version)}-${x.family}.pck`;
    if (!same || x === built[0]) writeFileSync(join(out, file), x.pck);
    builds[x.family] = { file, sha256: x.sha256, size: x.pck.length, format: x.format };
  }
  const files = [...new Set(Object.values(builds).map((x) => x.file))];
  console.log(`  wrote ${files.map((f) => shown(join(out, f))).join(', ')}${same && built.length > 1 ? ` (the ${families.join(' and ')} builds are the same bytes)` : ''}`);
  if (left.size) console.log(`  left out (Godot's own files, never part of a pack): ${[...left].sort().join(', ')}`);
  const manifest = join(out, `${safeName(id)}-${safeName(version)}.builds.json`);
  writeFileSync(manifest, JSON.stringify({ id, version, builds }, null, 2) + '\n');
  console.log(`  wrote ${shown(manifest)}`);

  const license = pack.license && typeof pack.license === 'object' ? pack.license.default : pack.license;
  const head = [`  - id: ${id}`, `    version: "${version}"`, ...(license ? [`    license: ${license}`] : [])];
  console.log(`\noffice.yaml, with the Office Server serving the files (paths are relative to office.yaml, or absolute):\n  packs:`);
  console.log([...head, '    files:', ...families.map((f) => `      ${f}: ${join(out, builds[f].file)}`)].join('\n'));
  if (baseUrl) {
    const base = baseUrl.replace(/\/+$/, '');
    console.log(`\noffice.yaml, with the files hosted at ${base}/ (upload them there first):\n  packs:`);
    console.log([...head, '    builds:', ...families.map((f) => { const x = builds[f];
      return `      ${f}: { url: "${base}/${x.file}", sha256: ${x.sha256}, size: ${x.size}, format: ${x.format} }`; })].join('\n'));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch((e) => fail(e && e.stack ? e.stack : String(e)));
}
