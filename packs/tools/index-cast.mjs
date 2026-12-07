#!/usr/bin/env node
// Refreshes the cast list of a pack's pack.json from its baked characters (cast/<id>/<id>.glb + face.json).
// Keeps names, taglines, colours and lines already in pack.json; adds new characters with their id as name. A pet
// (face.json kind "pet") is listed with kind "pet".
//   node packs/tools/index-cast.mjs <pack dir> [--names names.json]
// names.json (optional): { "<id>": { "name": "...", "tagline": "...", "colour": "#rrggbb", "idle_face": "content", "lines": { "trick": ["..."] } } }
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) { console.error('usage: index-cast.mjs <pack dir> [--names names.json]'); process.exit(2); }
const ni = process.argv.indexOf('--names');
const names = ni > 0 ? JSON.parse(readFileSync(process.argv[ni + 1], 'utf8')) : {};
const packFile = join(dir, 'pack.json');
const pack = existsSync(packFile) ? JSON.parse(readFileSync(packFile, 'utf8')) : {};
const castDir = join(dir, 'cast');
const old = new Map((pack.cast || []).map((c) => [c.id, c]));
const cast = [];
for (const id of readdirSync(castDir).sort()) {
  const glb = join(castDir, id, `${id}.glb`);
  const faceFile = join(castDir, id, 'face.json');
  if (!existsSync(glb)) continue;
  const info = existsSync(faceFile) ? JSON.parse(readFileSync(faceFile, 'utf8')) : {};
  const prev = old.get(id) || {};
  const extra = names[id] || {};
  const entry = {
    id,
    name: extra.name || prev.name || id,
    ...(extra.tagline || prev.tagline ? { tagline: extra.tagline || prev.tagline } : {}),
    ...(extra.colour || prev.colour ? { colour: extra.colour || prev.colour } : {}),
    ...(extra.idle_face || prev.idle_face ? { idle_face: extra.idle_face || prev.idle_face } : {}),
    ...(info.kind === 'pet' ? { kind: 'pet' } : {}),
    model: `cast/${id}/${id}.glb`,
    ...(existsSync(faceFile) ? { face: `cast/${id}/face.json` } : {}),
    ...(info.height_m ? { height_m: info.height_m } : {}),
    moves: Object.keys(info.clips || {}),
    ...(extra.lines || prev.lines ? { lines: extra.lines || prev.lines } : {}),
    ...(prev.credits ? { credits: prev.credits } : {}),
  };
  cast.push(entry);
}
pack.cast = cast;
writeFileSync(packFile, JSON.stringify(pack, null, 2) + '\n');
console.log(`${packFile}: ${cast.length} characters (${cast.map((c) => c.id).join(', ')})`);
