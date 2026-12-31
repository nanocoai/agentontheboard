// What the web build leaves out (client/tools/web_holds.mjs): its whole packs and the files it names exactly, read
// from a preset's exclude_filter, an exported pck's files among them, and its files that hold their bytes under
// another path, which web.mjs and the worlds' upload refuse. Runs in Node, no Godot and no build:
// node --test client/tests/web_holds.test.mjs
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { writePck } from '../../server/src/pck.ts';
import { heldBytes, heldCopies, heldFiles, webHolds } from '../tools/web_holds.mjs';

const presets = readFileSync(fileURLToPath(new URL('../export_presets.cfg', import.meta.url)), 'utf8');

test("a preset's whole packs (packs/<id>/*) and its files named exactly, from its own section", () => {
  const cfg = [
    '[preset.0]', '', 'name="macOS"', 'exclude_filter="packs/mac/*"', '', '[preset.0.options]', '',
    'exclude_filter="packs/options/*"', '', '[preset.1]', '', 'name="Web"', 'platform="Web"',
    'include_filter="*.json, packs/*/LICENSE.md"',
    'exclude_filter="build/*, packs/*/sources/*, packs/private/*, packs/default/office/floor2*, res://packs/later/*, ' +
      'demo/later.json, app/a?.tres, packs/soccer/materials/*, packs/*, res://app/b.tres, web/"', '',
    '[preset.1.options]', '', 'name="Web"', ''].join('\n');
  assert.deepEqual(webHolds(cfg), ['packs/private/', 'packs/later/', 'demo/later.json', 'app/b.tres']);
  assert.deepEqual(webHolds(cfg, 'macOS'), ['packs/mac/']);
  assert.throws(() => webHolds(cfg, 'Linux'), /no "Linux" preset/);
});

test('the Web preset leaves out the private packs, and the school until it goes public: its two packs and its demo', () => {
  // to publish the school on the web: take its three patterns out of the preset's exclude_filter and out of here
  const holds = webHolds(presets);
  for (const h of ['packs/private/', 'packs/classmates/', 'packs/school/', 'demo/school.json']) {
    assert.ok(holds.includes(h), `the Web preset leaves ${h} out`);
  }
  assert.ok(!holds.includes('packs/default/'), 'and keeps the default pack');
  assert.ok(holds.includes('app/office/shader_catalogue.tres'), 'a file it leaves out by name is in the list too');
});

test('every build that could go public leaves the school out; only the internal, test and owner\'s builds have it', () => {
  // the gate (docs/worlds.md, "Worlds that are not finished"): the store apps, the computer apps and the web build
  // leave out the school's two
  // packs and its demo, with the same three patterns as the Web preset, and have no "school" feature; the internal and
  // test builds and the owner's own builds (Android school, macOS school, and Web school for the local copy only: never
  // uploaded) keep them and have the feature, the only thing that opens the school (FeatureGate.FEATURE_ONLY); the
  // pack builds (tools: one pack each, packs/tools/build-pack.mjs) open no world. A new preset is sorted here first.
  // To publish the school: the public presets keep the school too (and this test turns round with the one above).
  const PUBLIC = ['macOS', 'Android', 'Windows Desktop', 'iOS', 'Web'];
  const SCHOOL = ['macOS bench', 'Android tests', 'iOS tests', 'Android school', 'macOS school', 'Web school'];
  const TOOLS = ['pack desktop', 'pack mobile'];
  const school = ['packs/classmates/', 'packs/school/', 'demo/school.json'];
  const features = {};
  let name = null;
  for (const line of presets.split('\n')) {
    if (/^\[preset\.\d+\]\s*$/.test(line)) name = null;
    else if (/^\[/.test(line)) name = undefined;   // an options section
    const kv = line.match(/^(name|custom_features)="(.*)"\s*$/);
    if (kv && name !== undefined) {
      if (kv[1] === 'name') name = kv[2];
      else features[name] = kv[2].split(',').map((f) => f.trim()).filter(Boolean);
    }
  }
  assert.deepEqual(Object.keys(features).sort(), [...PUBLIC, ...SCHOOL, ...TOOLS].sort(), 'every preset is sorted');
  for (const n of PUBLIC) {
    const holds = webHolds(presets, n);
    assert.deepEqual(school.filter((h) => !holds.includes(h)), [], `${n} leaves the school out`);
    assert.ok(!features[n].includes('school'), `${n} has no school feature`);
  }
  for (const n of SCHOOL) {
    const holds = webHolds(presets, n);
    assert.deepEqual(school.filter((h) => holds.includes(h)), [], `${n} keeps the school`);
    assert.ok(features[n].includes('school'), `${n} has the school feature`);
  }
  for (const n of TOOLS) assert.ok(!features[n].includes('school'), `${n} has no school feature`);
});

test("the owner's own builds are the public ones with the school, and the apps sit beside the public apps", () => {
  // Android school, macOS school and Web school (docs/worlds.md, "Worlds that are not finished"): the public build of
  // the same
  // platform with the school's two packs, its demo and its feature, for the owner's own phone and Mac and for the
  // local copy's web build. The same files and options as the public build otherwise (no private pack: the internal
  // bench build has them), so a change to a public preset is made to its school build too; the apps' id is their own,
  // so each installs next to the public app instead of over it, and the Android app starts with the classroom's demo
  // only when no world is set (--start-demo).
  const school = ', packs/classmates/*, packs/school/*, demo/school.json';
  const sections = {};
  let section = null;
  for (const line of presets.split('\n')) {
    const head = line.match(/^\[(preset\.\d+(?:\.options)?)\]\s*$/);
    if (head) section = head[1];
    const kv = line.match(/^([\w/\[\]]+)=(.*)$/);
    if (kv && section !== null) (sections[section] ??= {})[kv[1]] = kv[2];
  }
  const preset = (name) => {
    const key = Object.keys(sections).find((k) => !k.endsWith('.options') && sections[k].name === `"${name}"`);
    assert.ok(key, `a "${name}" preset`);
    return { main: sections[key], options: sections[`${key}.options`] };
  };
  const own = { 'Android school': ['package/unique_name', 'package/name', 'command_line/extra_args'],
    'macOS school': ['application/bundle_identifier'], 'Web school': [] };
  for (const [name, pub] of [['Android school', 'Android'], ['macOS school', 'macOS'], ['Web school', 'Web']]) {
    const a = preset(name), b = preset(pub);
    assert.ok(webHolds(presets, name).includes('packs/private/'), `${name} leaves the private packs out`);
    assert.equal(a.main.exclude_filter, b.main.exclude_filter.replace(`${school}"`, '"'), `${name}: ${pub}'s filter but the school's`);
    assert.ok(b.main.exclude_filter.endsWith(`${school}"`), `${pub}'s filter ends with the school's three patterns`);
    assert.equal(a.main.custom_features, '"school"', `${name} has the school's feature`);
    for (const k of ['platform', 'include_filter', 'export_filter', 'script_export_mode']) assert.equal(a.main[k], b.main[k], `${name}: ${k} as ${pub}`);
    for (const k of new Set([...Object.keys(a.options), ...Object.keys(b.options)])) {
      if (!own[name].includes(k)) assert.equal(a.options[k], b.options[k], `${name}: ${k} as ${pub}`);
    }
    assert.notEqual(a.main.export_path, b.main.export_path, `${name} is exported to a folder of its own`);
  }
  assert.equal(preset('Android school').options['package/unique_name'], '"dev.agentontheboard.client.school"');
  assert.equal(preset('macOS school').options['application/bundle_identifier'], '"dev.agentontheboard.client.school"');
  assert.equal(preset('Android school').options['command_line/extra_args'], '"-- --start-demo=school"');
});

test("an export's files among those left out, and nothing else", () => {
  const dir = mkdtempSync(join(tmpdir(), 'web-holds-'));
  try {
    const pck = join(dir, 'index.pck');
    const data = Buffer.from('{}');
    writeFileSync(pck, writePck(['project.binary', 'packs/default/pack.json', 'packs/later/pack.json',
      'packs/Later/LICENSE.md', 'packs/later/cast/a/a.glb.import', 'packs/laterish/pack.json',
      '.godot/imported/a.glb-0.scn', 'app/cast/later.gd', 'demo/later.json', 'demo/later.json.bak', 'app/b.tres.remap',
      'app/c.png.import', 'app/bb.tres'].map((path) => ({ path, data }))));
    assert.deepEqual(heldFiles(pck, ['packs/later/']), ['packs/later/pack.json', 'packs/Later/LICENSE.md',
      'packs/later/cast/a/a.glb.import']);
    assert.deepEqual(heldFiles(pck, ['demo/later.json', 'app/b.tres', 'app/c.png']), ['demo/later.json',
      'app/b.tres.remap', 'app/c.png.import']);
    assert.deepEqual(heldFiles(pck, ['packs/private/', 'demo/other.json']), []);
    assert.deepEqual(heldFiles(pck, []), []);
    writeFileSync(pck, Buffer.from('not a pack'));
    assert.throws(() => heldFiles(pck, ['packs/later/']), /not a Godot pack/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an export's files that hold a held file's bytes, or its imported copy's, under another path", () => {
  const dir = mkdtempSync(join(tmpdir(), 'web-holds-'));
  const put = (rel, data) => { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), data); };
  try {
    // a made-up client: a held pack in a folder of its own (linked in, as the client's packs are), an open pack, a
    // file held by name, and the client's import of their pictures
    const names = Buffer.from('{"names": ["Ana", "Ben"]}\n'), atlas = Buffer.from('a face atlas, as made'.repeat(9));
    const ctex = Buffer.from('GST2 the atlas as imported'.repeat(7)), shared = Buffer.from('a knit picture, the same in both');
    put('own/later/names.json', names);
    put('own/later/cast/face_atlas.png', atlas);
    put('own/later/cast/face_atlas.png.import', '[deps]\n\nsource_file="res://packs/later/cast/face_atlas.png"\n' +
      'dest_files=["res://.godot/imported/face_atlas.png-0a.ctex"]\n');
    put('own/later/cast/knit.png', shared);
    put('client/.godot/imported/face_atlas.png-0a.ctex', ctex);
    put('client/packs/open/knit.png', shared);
    put('client/packs/open/upstairs.tres', 'a file of an open pack, left out by name');
    put('client/app/b.tres', 'a held file');
    mkdirSync(join(dir, 'client/packs'), { recursive: true });
    symlinkSync('../../own/later', join(dir, 'client/packs/later'));
    const client = join(dir, 'client'), holds = ['packs/later/', 'app/b.tres', 'packs/open/upstairs.tres'];
    const held = heldBytes(client, holds);
    assert.deepEqual([held.files, held.imported], [6, 1], 'four files of the pack, two held by name, one imported copy');
    assert.deepEqual([...held.bytes.values()].sort(), ['app/b.tres', 'packs/later/cast/face_atlas.png',
      'packs/later/cast/face_atlas.png (imported)', 'packs/later/cast/face_atlas.png.import', 'packs/later/names.json',
      'packs/open/upstairs.tres'], 'the knit picture an open pack holds too is open; its file held by name is not');
    const pck = join(dir, 'index.pck');
    writeFileSync(pck, writePck([
      { path: 'app/copy/names.json', data: names }, { path: 'app/copy/face_atlas.png', data: atlas },
      { path: '.godot/imported/face_atlas.png-1b.ctex', data: ctex }, { path: 'packs/open/knit.png', data: shared },
      { path: 'app/other.json', data: Buffer.alloc(names.length, 32) }, { path: 'packs/later/names.json', data: names },
      { path: 'app/c.tres', data: Buffer.from('a held file') },
      { path: 'app/d.tres', data: Buffer.from('a file of an open pack, left out by name') }]));
    assert.deepEqual(heldCopies(pck, held, holds), [
      { path: 'app/copy/names.json', of: 'packs/later/names.json' },
      { path: 'app/copy/face_atlas.png', of: 'packs/later/cast/face_atlas.png' },
      { path: '.godot/imported/face_atlas.png-1b.ctex', of: 'packs/later/cast/face_atlas.png (imported)' },
      { path: 'app/c.tres', of: 'app/b.tres' }, { path: 'app/d.tres', of: 'packs/open/upstairs.tres' }],
      'copies, an imported one too; not the open picture, other bytes of the ' +
      "same size, or a held path (heldFiles' own)");
    rmSync(join(client, '.godot'), { recursive: true });
    assert.equal(heldBytes(client, holds).imported, 0, 'a client not imported here: its imported copies are not known');
    assert.deepEqual(heldCopies(pck, heldBytes(client, []), []), [], 'nothing held: no copy');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
