// SPDX-License-Identifier: Apache-2.0
// The pack builder's own checks, on packs made in memory (no Godot needed): node --test packs/tools/test/*.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writePck } from '../../../server/src/pck.ts';
import { buildBudgets, packRefs, PACK_BUDGETS, pictureSize, refProblems } from '../build-pack.mjs';

const pack = {
  id: 'hats', version: '1.0.0', license: { default: 'CC-BY-4.0', notice: 'NOTICE.md' },
  cast: [{ id: 'bot', name: 'Bot', model: 'cast/bot/bot.glb', face: 'cast/bot/face.json' }],
  layouts: [{ id: 'loft', details: 'office/layout.json', navigation: 'office/nav.json', floors: [{ id: 'g', scene: 'office/g.tscn' }] }],
  items: [{ id: 'cap', name: 'Cap', kind: 'wearable', model: 'items/cap.glb', icon: 'items/cap.png' }],
};

const gst2 = (w, h, extra = 64) => { const b = Buffer.alloc(16 + extra); b.write('GST2', 0, 'latin1'); b.writeUInt32LE(1, 4); b.writeUInt32LE(w, 8); b.writeUInt32LE(h, 12); return b; };

test('pack.json paths: every field that names a file', () => {
  assert.deepEqual(packRefs(pack).map((r) => r.path), ['NOTICE.md', 'cast/bot/bot.glb', 'cast/bot/face.json', 'office/layout.json',
    'office/nav.json', 'office/g.tscn', 'items/cap.glb', 'items/cap.png']);
  assert.deepEqual(packRefs({ id: 'x' }), []);
  const card = { id: 'card-1', name: 'Card', kind: 'collectible', icon: 'icons/card-1.png', card: 'cards/card-1.png' };
  assert.deepEqual(packRefs({ items: [card] }), [{ path: 'icons/card-1.png', where: 'item card-1 icon' }, { path: 'cards/card-1.png', where: 'item card-1 card' }]);
});

test('pack.json paths must be plain and inside the pack', () => {
  for (const bad of ['../other/x.glb', '/abs/x.glb', 'res://packs/x.glb', 'user://x.glb', 'a\\b.glb', 'c:x.glb', 'a//b.glb', './a.glb', 'a/./b.glb', 'a/']) {
    const p = refProblems({ cast: [{ id: 'b', model: bad }] }, null);
    assert.equal(p.length, 1, bad); assert.match(p[0], /not a plain path inside the pack/);
  }
  assert.deepEqual(refProblems(pack, null), []);
});

test('the build must hold each file pack.json names, or the note Godot writes in its place', () => {
  const held = new Set(['NOTICE.md', 'cast/bot/bot.glb.import', 'cast/bot/face.json', 'office/layout.json', 'office/nav.json',
    'office/g.tscn.remap', 'items/cap.glb.import', 'items/cap.png.import']);
  assert.deepEqual(refProblems(pack, held), []);
  held.delete('office/g.tscn.remap'); held.delete('NOTICE.md');
  assert.deepEqual(refProblems(pack, held), ['license.notice: the build has no NOTICE.md', 'layout loft floor g scene: the build has no office/g.tscn']);
});

test('picture sizes come from Godot texture headers only', () => {
  assert.deepEqual(pictureSize(gst2(1024, 512)), [1024, 512]);
  assert.equal(pictureSize(Buffer.from('RSRC0000000000000000')), null);
  assert.equal(pictureSize(Buffer.from('GST2')), null);
});

test('build budgets: file size and the largest picture', () => {
  const files = [
    { path: 'packs/hats/pack.json', data: Buffer.from('{}') },
    { path: '.godot/imported/a.png-1.ctex', data: gst2(512, 256) },
    { path: '.godot/imported/b.png-2.ctex', data: gst2(1024, 2048) },
  ];
  let r = buildBudgets(writePck(files));
  assert.deepEqual(r.problems, []); assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.largest, { path: '.godot/imported/b.png-2.ctex', width: 1024, height: 2048 });

  r = buildBudgets(writePck([...files, { path: '.godot/imported/c.png-3.ctex', data: gst2(4096, 1024) }]));
  assert.deepEqual(r.problems, []); assert.equal(r.warnings.length, 1); assert.match(r.warnings[0], /c\.png-3\.ctex: 4096 pixels/);

  r = buildBudgets(writePck([...files, { path: '.godot/imported/d.png-4.ctex', data: gst2(8192, 8192) }]));
  assert.equal(r.problems.length, 1); assert.match(r.problems[0], /over the budget of 4096/);

  const big = Buffer.alloc(PACK_BUDGETS.bytes.warn + 1);
  r = buildBudgets(writePck([...files, { path: 'packs/hats/big.bin', data: big }]));
  assert.deepEqual(r.problems, []); assert.match(r.warnings[0], /^build: \d+ bytes in one build/);
});
