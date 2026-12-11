// Pack folders: the server serves the files the generated manifest lists and nothing else (no hidden files or
// folders such as .git or .env, no symbolic links that lead outside the pack folder).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, chmodSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { packFile, manifestOf } from '../src/packs.ts';
import type { OfficeConfig } from '../src/config.ts';
import { testOffice } from './helpers.ts';
import { startServer } from '../src/http.ts';
import { log } from '../src/log.ts';

test('a pack folder serves its manifest files only', () => {
  const dir = mkdtempSync(join(tmpdir(), 'office-packs-'));
  const pack = join(dir, 'packs', 'skins');
  mkdirSync(join(pack, '.git'), { recursive: true });
  mkdirSync(join(pack, 'hats'), { recursive: true });
  writeFileSync(join(pack, 'skin.json'), '{"made":"up"}');
  writeFileSync(join(pack, 'hats', 'cap.json'), '{"hat":"cap"}');
  writeFileSync(join(pack, '.git', 'config'), '[remote "origin"] made-up remote');
  writeFileSync(join(pack, '.env'), 'MADE_UP=1');
  writeFileSync(join(dir, 'outside.txt'), 'not part of the pack');
  symlinkSync(join(dir, 'outside.txt'), join(pack, 'link.txt'));
  symlinkSync(dir, join(pack, 'up'));
  const cfg = { dir, office: { packs: [{ id: 'skins', version: '1.0.0', dir: 'packs/skins' }] } } as unknown as OfficeConfig;

  const listed = manifestOf(cfg, cfg.office.packs![0]).files.map((f) => f.path);
  assert.deepEqual(listed, ['hats/cap.json', 'skin.json']);
  for (const f of listed) assert.ok(packFile(cfg, 'skins', '1.0.0', f), `${f} is served`);
  for (const f of ['.git/config', '.env', 'link.txt', 'up/outside.txt', 'up/packs/skins/skin.json', '../outside.txt', '../../outside.txt']) {
    assert.equal(packFile(cfg, 'skins', '1.0.0', f), null, `${f} is not served`);
  }
});

// A pack folder's file that cannot be opened any more (its mode changed after the server checked it, or the server has
// no file handles left): a 500 for that request, one log line, and the server carries on.
test('a pack file that cannot be opened is a 500 for that request only; the server carries on', { skip: process.getuid?.() === 0 ? 'root opens any file' : false }, async () => {
  const pack = join(mkdtempSync(join(tmpdir(), 'office-pack-file-')), 'skins'), file = join(pack, 'big.bin');
  mkdirSync(pack);
  writeFileSync(join(pack, 'pack.json'), '{"id":"skins"}');
  const bytes = randomBytes(200_000);
  writeFileSync(file, bytes);
  const t = testOffice({ office: { packs: [{ id: 'skins', version: '1.0.0', dir: pack, public: true }] } });
  const srv = await startServer(t.office, { port: 0, host: '127.0.0.1' });
  const lines: string[] = [];
  log.setSink((l) => lines.push(l));
  const get = () => fetch(`${srv.url}/v0/packs/skins/1.0.0/big.bin`, { signal: AbortSignal.timeout(3000) });
  try {
    const first = await get();
    assert.equal(first.status, 200);
    assert.deepEqual(Buffer.from(await first.arrayBuffer()), bytes);
    // the server has checked the file (and keeps what it found); now it cannot be opened
    chmodSync(file, 0o000);
    const failed = await get();
    assert.deepEqual([failed.status, await failed.json()], [500, { error: 'server error' }]);
    assert.deepEqual(lines.map((l) => JSON.parse(l)).map((l) => [l.level, l.msg, l.path]), [['error', 'request failed', '/v0/packs/skins/1.0.0/big.bin']]);
    // the server carries on, and sends the file again once it can be opened
    chmodSync(file, 0o644);
    const again = await get();
    assert.equal(again.status, 200);
    assert.deepEqual(Buffer.from(await again.arrayBuffer()), bytes);
    assert.equal((await fetch(srv.url + '/health')).status, 200);
  } finally { log.setSink(null); chmodSync(file, 0o644); await srv.close(); t.office.close(); }
});

// Built packs (.pck): listed per platform family with sha256, size and format, and only when they pass the
// data-only check; a pack that fails is neither listed nor served.
test('built packs are listed per family with sha256, size and format; a pack with code is left out', async () => {
  const { writePck } = await import('../src/pck.ts');
  const { packList } = await import('../src/packs.ts');
  const { log } = await import('../src/log.ts');
  const { createHash } = await import('node:crypto');
  const dir = mkdtempSync(join(tmpdir(), 'office-pck-'));
  const good = writePck([{ path: 'packs/hats/pack.json', data: Buffer.from('{"id":"hats"}') }, { path: 'packs/hats/cap.json', data: Buffer.from('{}') }]);
  const bad = writePck([{ path: 'packs/hats/pack.json', data: Buffer.from('{"id":"hats"}') }, { path: 'packs/hats/hat.gd', data: Buffer.from('extends Node') }]);
  writeFileSync(join(dir, 'hats-desktop.pck'), good);
  writeFileSync(join(dir, 'hats-mobile.pck'), bad);
  writeFileSync(join(dir, 'hats-all.pck'), good);
  const cdn = { url: 'https://cdn.example.com/hats-tv.pck', sha256: 'a'.repeat(64), size: 10, format: 'godot-pck/4.7' };
  const cfg = { dir, office: { packs: [
    { id: 'hats', version: '1.0.0', files: { desktop: 'hats-desktop.pck', mobile: 'hats-mobile.pck' }, builds: { tv: cdn } },
    { id: 'hats', version: '0.9.0', file: 'hats-all.pck' },
  ] } } as unknown as OfficeConfig;
  const lines: string[] = [];
  log.setSink((l) => lines.push(l));
  try {
    const [split, single] = packList(cfg, 'https://office.example.com');
    const sha = createHash('sha256').update(good).digest('hex');
    assert.deepEqual(split.builds, {
      tv: cdn,
      desktop: { url: 'https://office.example.com/v0/packs/hats/1.0.0/hats-desktop.pck', sha256: sha, size: good.length, format: 'godot-pck/4.7' },
    });
    assert.equal(split.urls, undefined);
    assert.deepEqual({ url: single.url, sha256: single.sha256, size: single.size, format: single.format },
      { url: 'https://office.example.com/v0/packs/hats/0.9.0/hats-all.pck', sha256: sha, size: good.length, format: 'godot-pck/4.7' });
    assert.ok(packFile(cfg, 'hats', '1.0.0', 'hats-desktop.pck'));
    assert.equal(packFile(cfg, 'hats', '1.0.0', 'hats-mobile.pck'), null, 'a pack with code is not served');
    const refused = lines.filter((l) => l.includes('pack refused'));
    assert.equal(refused.length, 1, 'one error per change of the file');
    assert.match(refused[0], /hat\.gd: code is not accepted/);
    // the same file listed again: no second error until it changes
    packList(cfg, 'https://office.example.com');
    assert.equal(lines.filter((l) => l.includes('pack refused')).length, 1);
  } finally { log.setSink(null); }
});
