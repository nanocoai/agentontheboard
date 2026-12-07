// Pack folders: the server serves the files the generated manifest lists and nothing else (no hidden files or
// folders such as .git or .env, no symbolic links that lead outside the pack folder).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { packFile, manifestOf } from '../src/packs.ts';
import type { OfficeConfig } from '../src/config.ts';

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
