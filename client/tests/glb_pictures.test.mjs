// The pictures Godot's import extracts from a glTF binary model, as client/tools/glb_pictures.mjs writes them for the
// Windows checks (their import, from cached imported files, extracts none): the names Godot gives them, the models'
// own bytes, only models whose import extracts pictures, only missing files. Models made in memory; the web job also
// checks the tool against its own fresh import (--check). Runs in Node, no Godot:
// node --test client/tests/glb_pictures.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { godotName, models, pictures } from '../tools/glb_pictures.mjs';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9, 8, 7]);

// A glTF binary with these pictures; each one { mimeType, name, bytes } or { uri }.
function glb(images) {
  const parts = [], views = [];
  let at = 0;
  const list = images.map((image) => {
    if (image.uri) return { uri: image.uri };
    while (at % 4) { parts.push(Buffer.from([0])); at++; }
    views.push({ buffer: 0, byteOffset: at, byteLength: image.bytes.length });
    parts.push(image.bytes); at += image.bytes.length;
    return { bufferView: views.length - 1, mimeType: image.mimeType, ...(image.name ? { name: image.name } : {}) };
  });
  const pad = (b, fill) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);
  const json = pad(Buffer.from(JSON.stringify({ asset: { version: '2.0' }, buffers: [{ byteLength: at }], bufferViews: views, images: list })), 0x20);
  const bin = pad(Buffer.concat(parts), 0);
  const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  jh.writeUInt32LE(json.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, json, bh, bin]);
}

test("a picture with no name gets its place in the model, a named one its name; the bytes are the model's own", () => {
  const out = pictures('desk.glb', glb([
    { mimeType: 'image/jpeg', bytes: JPEG }, { mimeType: 'image/png', name: 'face', bytes: PNG },
    { uri: 'wood.jpg' }, { mimeType: 'image/png', bytes: PNG }]));
  assert.deepEqual(out.map((p) => p.name), ['desk_0.jpg', 'desk_face.png', 'desk_3.png']);
  assert.ok(out[0].bytes.equals(JPEG) && out[1].bytes.equals(PNG) && out[2].bytes.equals(PNG));
});

test("a name as Godot makes it: the file's name without its folder or ending, its odd characters as _", () => {
  assert.equal(godotName('face'), 'face');
  assert.equal(godotName('textures/Wood Grain.png'), 'Wood Grain');
  assert.equal(godotName('C:\\art\\shirt.knit.jpg'), 'shirt.knit');
  assert.equal(godotName('  a:b?c*d"e|f%g<h>i  '), 'a_b_c_d_e_f_g_h_i');
  assert.equal(pictures('m.glb', glb([{ mimeType: 'image/png', name: '.png', bytes: PNG }]))[0].name, 'm_0.png', 'an empty name counts as none');
});

test('a picture this tool cannot name as Godot would stops it: another kind, a data address', () => {
  assert.throws(() => pictures('m.glb', glb([{ mimeType: 'image/webp', bytes: PNG }])), /m\.glb: picture 0 is image\/webp/);
  assert.throws(() => pictures('m.glb', glb([{ uri: 'data:image/png;base64,AAAA' }])), /data: URI/);
  assert.throws(() => pictures('m.glb', Buffer.alloc(40)), /not a glTF binary/);
});

test('only models with an import that extracts pictures, in every folder but hidden ones, node_modules and .gdignore ones; only missing files', () => {
  const root = mkdtempSync(join(tmpdir(), 'glb-pictures-'));
  try {
    const model = (folder, name, handling) => {
      mkdirSync(join(root, folder), { recursive: true });
      writeFileSync(join(root, folder, name), glb([{ mimeType: 'image/jpeg', bytes: JPEG }, { mimeType: 'image/png', name: 'skin', bytes: PNG }]));
      if (handling !== undefined) writeFileSync(join(root, folder, `${name}.import`), `[params]\n\n${handling === null ? '' : `gltf/embedded_image_handling=${handling}\n`}`);
    };
    model('office', 'floor.glb', 1);
    model('cast/bot', 'bot.glb', null); // no such line: Godot's default, which extracts
    model('cast/plain', 'plain.glb', 3); // kept inside the import: nothing to write
    model('new', 'new.glb', undefined); // not imported yet: the import extracts its own
    model('.hidden', 'h.glb', 1); model('node_modules/x', 'n.glb', 1); model('shut', 's.glb', 1);
    writeFileSync(join(root, 'shut', '.gdignore'), '');
    const found = models(root).map((m) => `${m.folder.slice(root.length + 1)}/${m.model}: ${m.pictures.map((p) => p.name).join(' ')}`);
    assert.deepEqual(found, ['cast/bot/bot.glb: bot_0.jpg bot_skin.png', 'office/floor.glb: floor_0.jpg floor_skin.png']);

    writeFileSync(join(root, 'office', 'floor_0.jpg'), 'kept');
    const tool = join(import.meta.dirname, '../tools/glb_pictures.mjs');
    const said = execFileSync(process.execPath, [tool, root], { encoding: 'utf8' });
    assert.match(said, /4 pictures of 2 models, 3 written, 1 already there/);
    assert.equal(readFileSync(join(root, 'office', 'floor_0.jpg'), 'utf8'), 'kept', 'a picture that is there is left as it is');
    assert.ok(readFileSync(join(root, 'cast', 'bot', 'bot_skin.png')).equals(PNG));
    assert.ok(!existsSync(join(root, 'cast', 'plain', 'plain_0.jpg')) && !existsSync(join(root, 'new', 'new_0.jpg')));

    // --check: the one with other bytes is named, and the tool ends with 1
    assert.throws(() => execFileSync(process.execPath, [tool, '--check', root], { encoding: 'utf8' }),
      (e) => e.status === 1 && /other bytes: .*floor_0\.jpg/.test(e.stdout) && /not as the import wrote them: 1 of the pictures/.test(e.stdout));
    writeFileSync(join(root, 'office', 'floor_0.jpg'), JPEG);
    assert.match(execFileSync(process.execPath, [tool, '--check', root], { encoding: 'utf8' }), /4 pictures of 2 models checked/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
