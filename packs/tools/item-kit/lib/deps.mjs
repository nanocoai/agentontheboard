// SPDX-License-Identifier: Apache-2.0
// The item kit runs on the character kit's pinned dependencies (pnpm install --frozen-lockfile in
// packs/tools/character-kit): three.js, glTF-Transform and esbuild come from there. Node loads each package's ES module
// entry by its real path, the same file the character kit's own modules load, so both kits share one copy of each.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const CHARACTER_KIT = fileURLToPath(new URL('../../character-kit/', import.meta.url));
export const KIT_MODULES = join(CHARACTER_KIT, 'node_modules');

function esmEntry(name) {
  const dir = join(KIT_MODULES, ...name.split('/')), pj = join(dir, 'package.json');
  if (!existsSync(pj)) throw new Error(`${name} is not installed: run pnpm install --frozen-lockfile in packs/tools/character-kit`);
  const p = JSON.parse(readFileSync(pj, 'utf8'));
  let e = p.exports && (typeof p.exports === 'string' ? p.exports : p.exports['.'] ?? p.exports);
  while (e && typeof e === 'object') e = e.import ?? e.default ?? e.node;
  return join(dir, e || p.module || p.main || 'index.js');
}

// an ES module package of the character kit (e.g. '@gltf-transform/core')
export const load = (name) => import(pathToFileURL(esmEntry(name)).href);
// a CommonJS package of the character kit (esbuild)
export const requireKit = createRequire(join(CHARACTER_KIT, 'package.json'));
