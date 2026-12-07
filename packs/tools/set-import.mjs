#!/usr/bin/env node
// Sets Godot import options on a pack's scene files so floors and props bake into lightmaps:
// light_baking = Static Lightmaps (UV2 generated at import) and a lightmap texel size.
//   node packs/tools/set-import.mjs <pack dir> [--texel 0.1] [--prop-texel 0.06]
// Then reimport: Godot --headless --path client --import
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) { console.error('usage: set-import.mjs <pack dir> [--texel 0.1] [--prop-texel 0.06]'); process.exit(2); }
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const texel = arg('texel', '0.1'), propTexel = arg('prop-texel', '0.06');

function setParams(file, params) {
  const imp = file + '.import';
  if (!existsSync(imp)) { console.warn('not imported yet (run --import first):', file); return false; }
  let s = readFileSync(imp, 'utf8');
  for (const [k, v] of Object.entries(params)) {
    const re = new RegExp('^' + k.replace(/[/.]/g, '\\$&') + '=.*$', 'm');
    s = re.test(s) ? s.replace(re, `${k}=${v}`) : s.replace(/\[params\]\n/, `[params]\n${k}=${v}\n`);
  }
  writeFileSync(imp, s);
  return true;
}
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
let n = 0;
const office = join(dir, 'office');
for (const f of existsSync(office) ? readdirSync(office) : []) {
  if (!/\.(glb|gltf)$/.test(f)) continue;
  const unlit = /^outside\./.test(f);
  if (setParams(join(office, f), { 'meshes/light_baking': unlit ? 0 : 2, 'meshes/lightmap_texel_size': texel })) n++;
}
const models = join(dir, 'sources', 'models');
for (const f of existsSync(models) ? walk(models) : []) {
  if (!/_2k\.gltf$|\.glb$/.test(f)) continue;
  if (setParams(f, { 'meshes/light_baking': 2, 'meshes/lightmap_texel_size': propTexel })) n++;
}
console.log(`set lightmap import options on ${n} files; now run: Godot --headless --path client --import`);
