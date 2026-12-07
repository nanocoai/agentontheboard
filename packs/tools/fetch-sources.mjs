#!/usr/bin/env node
// fetch-sources.mjs: download every file listed in a pack's sources.json into a local cache and verify it.
// Node 22+, no dependencies.
//
//   node packs/tools/fetch-sources.mjs [sources.json] [--cache DIR] [--only slug,slug] [--jobs N] [--verify-only]
//
// sources.json defaults to packs/default/sources.json; the cache defaults to a sources/ folder next to sources.json
// (git-ignored). Each file is saved as <cache>/<type>s/<slug>/<file key> (textures/, hdris/, models/), so a model's
// .gltf finds its .bin and textures/ next to it. A file already in the cache with the listed size (and md5, when
// listed) is skipped. Downloads go to a .part file first and are renamed only after the size and md5 check passes.
// --verify-only checks the cache without any network access. Exit code: 0 all files valid, 1 a file failed or is
// missing, 2 bad arguments or a bad sources.json.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const USER_AGENT = 'agent-office-fetch-sources/0.1';
const STALL_MS = 60_000; // abort a download that receives no data for this long
const ATTEMPTS = 3;

const usage = `usage: node fetch-sources.mjs [sources.json] [--cache DIR] [--only slug,slug] [--jobs N] [--verify-only]`;
let args;
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      cache: { type: 'string' },
      only: { type: 'string' },
      jobs: { type: 'string', default: '4' },
      'verify-only': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
} catch (e) {
  console.error(e.message + '\n' + usage);
  process.exit(2);
}
const { values: opt, positionals } = args;
if (opt.help) { console.log(usage); process.exit(0); }
if (positionals.length > 1) { console.error(usage); process.exit(2); }

const here = dirname(fileURLToPath(import.meta.url));
const sourcesPath = resolve(positionals[0] || join(here, '..', 'default', 'sources.json'));
const cacheDir = resolve(opt.cache || join(dirname(sourcesPath), 'sources'));
const jobs = Number(opt.jobs);
if (!Number.isInteger(jobs) || jobs < 1 || jobs > 16) fail('--jobs must be a whole number from 1 to 16');

function fail(msg) { console.error('error: ' + msg); process.exit(2); }
const mb = (n) => (n / 1e6).toFixed(1) + ' MB';
const show = (p) => relative(process.cwd(), p) || '.';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- read and check sources.json (it decides where files are written, so check every path part) ----------
const SEGMENT = /^[A-Za-z0-9._-]+$/;
const safeSegment = (s) => typeof s === 'string' && SEGMENT.test(s) && s !== '.' && s !== '..' && s.length <= 200;
const safeKey = (k) => typeof k === 'string' && k.length <= 400 && k.split('/').every(safeSegment);

let doc;
try { doc = JSON.parse(await readFile(sourcesPath, 'utf8')); } catch (e) { fail(`cannot read ${show(sourcesPath)}: ${e.message}`); }
if (!doc || !Array.isArray(doc.assets)) fail(`${show(sourcesPath)} has no "assets" array`);

const only = opt.only ? new Set(opt.only.split(',').map((s) => s.trim()).filter(Boolean)) : null;
const seen = new Set();
const files = [];
for (const [i, a] of doc.assets.entries()) {
  const where = `assets[${i}]`;
  if (!a || !safeSegment(a.slug)) fail(`${where}: bad or missing slug`);
  if (!safeSegment(a.type)) fail(`${a.slug}: bad or missing type`);
  if (seen.has(a.type + '/' + a.slug)) fail(`${a.slug}: listed twice`);
  seen.add(a.type + '/' + a.slug);
  if (!a.files || typeof a.files !== 'object' || Array.isArray(a.files)) fail(`${a.slug}: "files" must be an object`);
  if (only && !only.has(a.slug)) continue;
  for (const [key, f] of Object.entries(a.files)) {
    const id = `${a.type}/${a.slug}/${key}`;
    if (!safeKey(key)) fail(`${id}: unsafe file key`);
    let url;
    try { url = new URL(f && f.url); } catch { fail(`${id}: bad url`); }
    if (url.protocol !== 'https:') fail(`${id}: only https URLs are allowed`);
    if (f.size != null && !(Number.isSafeInteger(f.size) && f.size >= 0)) fail(`${id}: bad size`);
    if (f.md5 != null && !/^[0-9a-f]{32}$/i.test(f.md5)) fail(`${id}: bad md5`);
    const dest = join(cacheDir, a.type + 's', a.slug, ...key.split('/'));
    if (!dest.startsWith(cacheDir + sep)) fail(`${id}: path leaves the cache folder`);
    files.push({ id, url: url.href, size: f.size ?? null, md5: f.md5 ? f.md5.toLowerCase() : null, dest });
  }
}
if (only) for (const s of only) if (![...seen].some((x) => x.endsWith('/' + s))) fail(`--only: no asset with slug "${s}"`);
const assetCount = only ? only.size : doc.assets.length;
const listedBytes = files.reduce((n, f) => n + (f.size || 0), 0);

// ---------- helpers ----------
async function md5File(path) {
  const h = createHash('md5');
  await pipeline(createReadStream(path), new Transform({ transform(c, _, cb) { h.update(c); cb(); } }));
  return h.digest('hex');
}

// 'ok' when the cached file matches the listing, else 'missing' or the reason it is wrong
async function check(f) {
  let st;
  try { st = await stat(f.dest); } catch { return 'missing'; }
  if (!st.isFile()) return 'not a file';
  if (f.size != null && st.size !== f.size) return `size ${st.size}, want ${f.size}`;
  if (f.md5 && (await md5File(f.dest)) !== f.md5) return 'md5 mismatch';
  return 'ok';
}

async function fetchTo(url, path) {
  const ctl = new AbortController();
  let timer;
  const arm = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(new Error(`no data for ${STALL_MS / 1000} s`)), STALL_MS); };
  arm();
  try {
    const res = await fetch(url, { headers: { 'user-agent': USER_AGENT }, redirect: 'follow', signal: ctl.signal });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const h = createHash('md5');
    let size = 0;
    const tap = new Transform({ transform(c, _, cb) { arm(); h.update(c); size += c.length; cb(null, c); } });
    await pipeline(Readable.fromWeb(res.body), tap, createWriteStream(path));
    return { size, md5: h.digest('hex') };
  } finally {
    clearTimeout(timer);
  }
}

async function download(f) {
  await mkdir(dirname(f.dest), { recursive: true });
  const part = f.dest + '.part';
  for (let attempt = 1; ; attempt++) {
    try {
      const got = await fetchTo(f.url, part);
      if (f.size != null && got.size !== f.size) throw new Error(`got ${got.size} bytes, want ${f.size}`);
      if (f.md5 && got.md5 !== f.md5) throw new Error(`md5 ${got.md5}, want ${f.md5}`);
      await rename(part, f.dest);
      return got.size;
    } catch (e) {
      await rm(part, { force: true });
      if (attempt >= ATTEMPTS) throw e;
      await sleep(1000 * 2 ** attempt);
    }
  }
}

// ---------- run ----------
const t0 = Date.now();
const verifyOnly = opt['verify-only'];
console.log(`${show(sourcesPath)}: ${assetCount} assets, ${files.length} files, ${mb(listedBytes)} listed`);
console.log(`cache: ${show(cacheDir)}${verifyOnly ? ' (verify only, no downloads)' : ''}`);
// The cache sits inside the Godot project (client/packs links to packs/): an empty .gdignore keeps the editor from
// importing the full-size sources (tools/bake_assets.gd reads them as plain files).
if (!verifyOnly) {
  await mkdir(cacheDir, { recursive: true });
  await writeFile(join(cacheDir, '.gdignore'), '');
}

const tally = { valid: 0, validBytes: 0, fetched: 0, fetchedBytes: 0, failed: [] };
let next = 0;
async function worker() {
  while (next < files.length) {
    const f = files[next++];
    try {
      const state = await check(f);
      if (state === 'ok') { tally.valid++; tally.validBytes += f.size || 0; continue; }
      if (verifyOnly) { tally.failed.push(f); console.log(`${state.padEnd(12)} ${f.id}`); continue; }
      const n = await download(f);
      tally.fetched++; tally.fetchedBytes += n;
      console.log(`fetched      ${f.id}  ${mb(n)}`);
    } catch (e) {
      tally.failed.push(f);
      console.log(`FAILED       ${f.id}: ${e.message}`);
    }
  }
}
await Promise.all(Array.from({ length: Math.min(jobs, files.length) }, worker));

const secs = ((Date.now() - t0) / 1000).toFixed(1);
console.log('\nsummary');
console.log(`  already valid  ${String(tally.valid).padStart(5)} files  ${mb(tally.validBytes)}`);
if (!verifyOnly) console.log(`  downloaded     ${String(tally.fetched).padStart(5)} files  ${mb(tally.fetchedBytes)}`);
console.log(`  ${verifyOnly ? 'missing or bad' : 'failed        '} ${String(tally.failed.length).padStart(5)} files`);
console.log(`  in cache       ${String(tally.valid + tally.fetched).padStart(5)} of ${files.length} files, ${mb(tally.validBytes + tally.fetchedBytes)} of ${mb(listedBytes)}`);
console.log(`  time           ${secs} s`);
process.exit(tally.failed.length ? 1 : 0);
