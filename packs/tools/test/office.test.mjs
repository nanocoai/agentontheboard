// SPDX-License-Identifier: Apache-2.0
// The default pack's office materials (packs/default/office/materials, written by client/tools/make_office_materials.gd):
// each one uses only its own GLB's extracted pictures (<glb>_<n>.jpg or .png). A material that points at another GLB's
// pictures makes a fresh import of the project wait on that GLB's import, and on Windows a first import hung there.
//   node --test packs/tools/test/
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const MATERIALS = fileURLToPath(new URL('../../default/office/materials/', import.meta.url));

test("every office material uses only its own model's extracted pictures", () => {
  const files = readdirSync(MATERIALS).filter((f) => f.endsWith('.tres')), bad = [];
  let pictures = 0;
  for (const f of files) {
    const base = f.split('__')[0];
    for (const m of readFileSync(join(MATERIALS, f), 'utf8').matchAll(/path="res:\/\/packs\/default\/office\/([^"/]+_\d+\.(?:jpg|png))"/g)) {
      pictures++;
      if (!m[1].startsWith(base + '_')) bad.push(`${f} -> ${m[1]}`);
    }
  }
  assert.ok(files.length > 20 && pictures > 5, `the office materials are there (${files.length} files, ${pictures} extracted pictures)`);
  assert.deepEqual(bad, [], 'materials that use another model\'s pictures');
});
