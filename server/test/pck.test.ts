// Godot pack files for content packs: the reader, the data-only check (every way a pack could carry code, reach the
// app's own files or change them is refused), the binary resource reader under it and the builder's strip step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bufferSource, checkPck, keepOwnFiles, readNote, readPck, writePck, PCK_MAGIC } from '../src/pck.ts';
import { NO_UID, plainUtf8, readResource, uidFromText } from '../src/gdres.ts';
import { cases, fakeResource, goodPack, importNote, scene, uidText, type PackFile } from './pack-fixtures.ts';
import { ROOT } from './helpers.ts';

const own = 'packs/hats/';
const u32 = (v: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(v, 0); return b; };
const u64 = (v: number) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(v), 0); return b; };
const check = (files: PackFile[], id = 'hats') => checkPck(bufferSource(writePck(files)), id).problems;
const expectProblem = (files: PackFile[], re: RegExp) => {
  const problems = check(files);
  assert.ok(problems.some((p) => re.test(p)), `expected ${re} in ${JSON.stringify(problems)}`);
};

test('a data-only pack passes, and the reader reads back what the writer wrote', () => {
  const files = goodPack();
  const pck = writePck(files);
  const info = readPck(bufferSource(pck));
  assert.equal(info.formatVersion, 4);
  assert.deepEqual(info.engine, [4, 7, 2]);
  assert.deepEqual(info.entries.map((e) => e.path), files.map((f) => f.path));
  for (const [i, e] of info.entries.entries()) assert.deepEqual(pck.subarray(e.offset, e.offset + e.size), files[i].data);
  const r = checkPck(bufferSource(pck), 'hats');
  assert.deepEqual(r.problems, []);
  assert.equal(r.ownFolder, own);
  assert.deepEqual(r.foreignUids, []);
  assert.ok(r.ownUids.includes(0x0123456789abcdefn) && r.ownUids.includes(0x55n));
  // the same pack in the folder for packs linked in locally
  assert.deepEqual(check(goodPack('packs/private/hats/')), []);
});

test('every rule has a case, and the check says why it refuses each one', () => {
  for (const c of cases()) {
    const r = checkPck(bufferSource(writePck(c.files)), c.packId ?? 'hats');
    if (!c.why.length) assert.deepEqual(r.problems, [], `${c.name} should pass`);
    for (const re of c.why) assert.ok(r.problems.some((p) => re.test(p)), `${c.name}: expected ${re} in ${JSON.stringify(r.problems)}`);
    if (c.foreign !== undefined) assert.equal(r.foreignUids.length, c.foreign, `${c.name}: foreign UIDs`);
  }
});

test('the shared pack fixtures (spec/v0/pack-checks) give what cases.json says, for the client to match', () => {
  const dir = join(ROOT, '..', 'spec', 'v0', 'pack-checks');
  const expected = JSON.parse(readFileSync(join(dir, 'cases.json'), 'utf8')) as Record<string, { pack: string; problems: string[]; foreign: number }>;
  assert.deepEqual(Object.keys(expected).sort(), cases().map((c) => c.name).sort(), 'cases.json lists every case: run node test/pack-fixtures.ts --write');
  for (const [name, want] of Object.entries(expected)) {
    const file = join(dir, `${name}.pck`);
    assert.ok(existsSync(file), `${name}.pck is missing: run node test/pack-fixtures.ts --write`);
    const r = checkPck(bufferSource(readFileSync(file)), want.pack);
    assert.deepEqual(r.problems, want.problems, `${name}: the check changed; if on purpose, run node test/pack-fixtures.ts --write`);
    assert.equal(r.foreignUids.length, want.foreign, `${name}: foreign UIDs`);
  }
});

test('code is refused by name, whatever folder it is in', () => {
  for (const name of ['hat.gd', 'hat.gdc', 'lib/hat.dylib', 'lib/hat.so', 'lib/hat.dll', 'hat.gdextension', 'glow.gdshader', 'glow.gdshaderinc', 'Hat.cs', 'tool.exe', 'x.wasm', 'x.jar', 'x.py', 'x.js']) {
    expectProblem([...goodPack(), { path: `${own}${name}`, data: Buffer.from('made-up') }], /code is not accepted/);
  }
  expectProblem([...goodPack(), { path: `${own}notes.zip`, data: Buffer.from('PK') }], /\.zip files are not accepted/);
  expectProblem([...goodPack(), { path: `${own}hat.tres`, data: Buffer.from('[gd_resource type="Resource" format=3]\n') }], /\.tres files are not accepted/);
  expectProblem([...goodPack(), { path: `${own}hat.png`, data: Buffer.from('made-up') }], /\.png files are not accepted/);
});

test('a pack cannot touch files outside its own folder', () => {
  expectProblem([...goodPack(), { path: 'app/office/office.tscn', data: Buffer.from('[gd_scene format=3]') }], /app\/office\/office\.tscn: outside the pack's folder/);
  expectProblem([...goodPack(), { path: 'packs/default/pack.json', data: Buffer.from('{}') }], /outside the pack's folder/);
  expectProblem([...goodPack(), { path: `res://${own}a//b.json`, data: Buffer.from('{}') }], /not a plain path/);
  expectProblem([...goodPack(), { path: `${own}c:\\hat.json`, data: Buffer.from('{}') }], /not a plain path/);
  expectProblem([...goodPack(), { path: '/etc/hat.json', data: Buffer.from('{}') }], /not a plain path/);
  // entries that remove or patch a file, or hide their bytes, are refused (Godot applies removals and patches even
  // when the client mounts a pack without replacing files)
  for (const flags of [1, 2, 4]) expectProblem([...goodPack(), { path: `${own}x.json`, data: Buffer.from('{}'), flags }], /removal or patch entries are not accepted/);
  const cap = (data: Buffer) => goodPack().map((f) => (f.path.endsWith('cap.glb.import') ? { ...f, data } : f));
  expectProblem(cap(importNote('.godot/imported/other.scn', 'PackedScene', 1n)), /does not hold/);
  expectProblem([...goodPack(), { path: '.godot/imported/sub/extra.ctex', data: Buffer.from('GST2') }], /outside the pack's folder/);
  expectProblem([...goodPack(), { path: `${own}pack.json`, data: Buffer.from('{}') }], /listed twice/);
  expectProblem([...goodPack(), { path: 'packs/private/hats/x.json', data: Buffer.from('{}') }], /a pack uses one folder/);
  assert.match(check(goodPack(), 'other').join('\n'), /outside the pack's folder \(packs\/other\/\)/);
  assert.match(check(goodPack(), '../x').join('\n'), /invalid pack id/);
});

test('only plain packs are read: no encrypted or split directory, no pack hidden behind other bytes', () => {
  const pck = writePck(goodPack());
  const check2 = (b: Buffer) => checkPck(bufferSource(b), 'hats').problems.join('\n');
  const flagged = (f: number) => { const b = Buffer.from(pck); b.writeUInt32LE(f, 20); return check2(b); };
  assert.match(flagged(2 | 1), /directory is encrypted/);
  assert.match(flagged(2 | 4), /split into separate files/);
  assert.match(flagged(2 | 64), /unknown pack flags/);
  // Godot also finds a pack at the end of another file (a self-contained game): such a file is refused
  const trailer = Buffer.concat([Buffer.from('MZ made-up executable '), pck, u64(pck.length), u32(PCK_MAGIC)]);
  assert.match(check2(trailer), /no GDPC header at the start/);
  const bad = Buffer.from(pck); bad.writeUInt32LE(9, 4);
  assert.match(check2(bad), /unknown pack format 9/);
  assert.match(check2(pck.subarray(0, 60)), /too short|outside the file|ends early/);
  const lying = Buffer.from(pck); lying.writeBigUInt64LE(BigInt(pck.length + 100), 32);
  assert.match(check2(lying), /directory is outside the file/);
  const info = readPck(bufferSource(pck));
  const cut = pck.subarray(0, info.entries[info.entries.length - 1].offset + 2);
  assert.match(check2(Buffer.concat([cut, pck.subarray(pck.length - 2)])), /outside the file|ends early/);
});

test('the builder keeps only the pack\'s own files and what its notes point at', () => {
  const extra = [
    { path: 'project.binary', data: Buffer.from('ECFG') },
    { path: '.godot/uid_cache.bin', data: Buffer.from('made-up') },
    { path: '.godot/global_script_class_cache.cfg', data: Buffer.from('list=[]') },
    { path: 'app/icon.svg', data: Buffer.from('<svg/>') },
    { path: '.godot/imported/app-only.ctex', data: Buffer.from('GST2') },
  ];
  const exported = writePck([...extra.slice(0, 2), ...goodPack(), ...extra.slice(2)]);
  assert.ok(checkPck(bufferSource(exported), 'hats').problems.length > 0);
  const { pck, dropped } = keepOwnFiles(bufferSource(exported), 'hats');
  assert.deepEqual(dropped.sort(), extra.map((f) => f.path).sort());
  assert.deepEqual(checkPck(bufferSource(pck), 'hats').problems, []);
  assert.deepEqual(readPck(bufferSource(pck)).entries.map((e) => e.path), goodPack().map((f) => f.path));
});

test('UIDs: Godot\'s text form is base 34, letters first, most significant first', () => {
  // a pair from a Godot 4.7 project's own UID cache
  assert.equal(uidFromText('uid://cc01dxthqeu25'), 4966413735435351876n);
  for (const v of [0n, 1n, 24n, 25n, 33n, 34n, 0x0123456789abcdefn, 0x7fffffffffffffffn]) assert.equal(uidFromText(uidText(v)), v);
  assert.equal(uidFromText('uid://<invalid>'), NO_UID);
  assert.equal(uidFromText('uid://ABC'), NO_UID);
  assert.equal(uidFromText('res://x'), NO_UID);
});

test('binary resources: tables, values, node paths from the string table, and 64-bit reals', () => {
  for (const compress of [undefined, 1, 2] as const) for (const real64 of [false, true]) {
    const r = readResource(fakeResource({ ...scene([{ type: 'Node3D', parent: -1, name: 'a', props: [['position', { num: 1.5 }], ['visibility_parent', { tpath: '../b:c' }]] }],
      {}, { uid: 7n, ext: [{ type: 'Texture2D', path: 'res://packs/x/a.png', uid: 9n }] }), compress, real64,
      resources: [{ type: 'Animation', props: [['length', { num: 2 }], ['tracks/0/path', { tpath: 'Skeleton3D:Hips' }], ['tracks/1/path', { path: 'a/b' }]] },
        { type: 'PackedScene', props: [['_bundled', { dict: [] }]] }] }));
    assert.equal(r.type, 'PackedScene');
    assert.equal(r.uid, 7n);
    assert.deepEqual(r.ext, [{ type: 'Texture2D', path: 'res://packs/x/a.png', uid: 9n }]);
    assert.deepEqual(r.resources.map((x) => x.type), ['Animation', 'PackedScene']);
    const props = Object.fromEntries(r.resources[0].props);
    assert.deepEqual(props['tracks/0/path'], { k: 'path', names: ['Skeleton3D'], subnames: ['Hips'], absolute: false });
    assert.deepEqual(props['tracks/1/path'], { k: 'path', names: ['a', 'b'], subnames: [], absolute: false });
    assert.deepEqual(props.length, { k: 'num' });
  }
});

test('plain UTF-8: no NUL byte, no byte order mark at the start, nothing that is not UTF-8', () => {
  assert.equal(plainUtf8(Buffer.from('packs/hats/\u00e9t\u00e9.json')), 'packs/hats/\u00e9t\u00e9.json');
  assert.equal(plainUtf8(Buffer.alloc(0)), '');
  for (const bad of [[0x61, 0x00, 0x62], [0xef, 0xbb, 0xbf, 0x61], [0xff], [0xc0, 0x80], [0xed, 0xa0, 0x80], [0xe2, 0x82]]) {
    assert.equal(plainUtf8(Buffer.from(bad)), null, JSON.stringify(bad));
  }
});

test('import and remap notes: only the plain shape Godot\'s export writes', () => {
  const ok = readNote('[remap]\n\nimporter="texture"\nimporter_version=1\ntype="CompressedTexture2D"\nuid="uid://abc"\npath.s3tc="res://.godot/imported/a.s3tc.ctex"\nmetadata={\n"imported_formats": ["s3tc_bptc", "etc2_astc"],\n"vram_texture": true\n}\n\0\0');
  assert.equal(ok.problem, null);
  assert.equal(ok.assigns.get('path.s3tc'), 'res://.godot/imported/a.s3tc.ctex');
  assert.deepEqual(ok.assigns.get('metadata'), { imported_formats: ['s3tc_bptc', 'etc2_astc'], vram_texture: true });
  // each value as written, for messages about values that are not strings
  assert.equal(ok.raws.get('importer_version'), '1');
  assert.equal(ok.raws.get('metadata'), '{\n"imported_formats": ["s3tc_bptc", "etc2_astc"],\n"vram_texture": true\n}');
  // messages cut text by characters (as the client does), not by UTF-16 units
  assert.equal(readNote('[remap]\n' + '\u{1F600}'.repeat(30)).problem, `a line it does not accept (${JSON.stringify('\u{1F600}'.repeat(24))})`);
  const bad = (text: string, re: RegExp) => { const r = readNote(text); assert.ok(r.problem && re.test(r.problem), `${JSON.stringify(text)}: ${r.problem}`); };
  bad('[remap]\npath=Resource("res://app/main.gd")\n', /a value it does not accept/);
  bad('[remap]\npath=ExtResource("1")\n', /a value it does not accept/);
  bad('[remap]\nmetadata={"a": Object(Node,"script":null)}\n', /a value it does not accept/);
  bad('[remap]\nmetadata=Vector3(1, 2, 3)\n', /a value it does not accept/);
  bad('[remap]\nx=truex\n', /a value it does not accept/);
  bad('[remap]\npath="a\\u0041"\n', /an escape it does not accept/);
  bad('[remap]\npath="a\nb"\n', /a control character|does not end/);
  bad('[remap]\npath="a" path2="b"\n', /more after a value/);
  bad('[remap]\npath="a"\npath="b"\n', /path twice/);
  bad('[deps]\nsource_file="res://x"\n', /a section other than \[remap\]/);
  bad('path="res://x"\n', /a value before \[remap\]/);
  bad('[remap]\n[remap]\n', /\[remap\] twice/);
  bad('\n\n', /no \[remap\] section/);
  bad('[remap]\nmetadata=' + '['.repeat(20) + ']'.repeat(20) + '\n', /nested too deep/);
});
