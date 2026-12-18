// SPDX-License-Identifier: Apache-2.0
// Writes the pictures that Godot's import extracts from the glTF binary models (.glb) in the packs: next to each model,
// under the name the import gives each one (<model>_<picture's name>.png, or <model>_<n>.jpg for a picture with no
// name, n being its place in the model) and with the model's own bytes. Only models whose import extracts pictures
// (gltf/embedded_image_handling=1 in their .import file, Godot's default) and only missing pictures: one that is there
// is left as it is.
//
// Git does not keep these pictures (the packs' .gitignore files); an import makes them again. The Windows checks in CI
// restore Godot's imported files from a cache (a fresh import there takes about 13 minutes and on some runs stalls), so
// their import imports no model again and extracts no picture, and the materials that name the pictures did not load
// once a check opened an office. With this tool before the import, the import imports only the pictures. The web job,
// which imports everything, checks after its import that every picture this tool would write is there, with the same
// bytes (--check).
//   node client/tools/glb_pictures.mjs [--check] <folder>...
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const KINDS = { 'image/jpeg': '.jpg', 'image/png': '.png' };

// Godot's name for a picture with a name: name.get_file().get_basename().validate_filename()
export function godotName(name) {
  const file = name.slice(Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1);
  const dot = file.lastIndexOf('.'), base = dot < 0 ? file : file.slice(0, dot);
  return base.replace(/^[\x00-\x20]+|[\x00-\x20]+$/g, '').replace(/[:/\\?*"|%<>]/g, '_');
}

// The pictures a model holds in its own bytes, as [{ name, bytes }]; a picture in an outside file is not extracted.
export function pictures(model, glb) {
  if (glb.length < 20 || glb.readUInt32LE(0) !== 0x46546c67) throw new Error(`${model}: not a glTF binary`);
  let at = 12, json = null, bin = null;
  while (at + 8 <= glb.length) {
    const size = glb.readUInt32LE(at), type = glb.readUInt32LE(at + 4), body = glb.subarray(at + 8, at + 8 + size);
    if (type === 0x4e4f534a) json = JSON.parse(body.toString('utf8'));
    else if (type === 0x004e4942) bin = body;
    at += 8 + size;
  }
  if (!json) throw new Error(`${model}: no JSON part`);
  const prefix = basename(model).replace(/\.glb$/i, '');
  return (json.images ?? []).flatMap((image, n) => {
    if (image.uri != null) {
      if (String(image.uri).startsWith('data:')) throw new Error(`${model}: picture ${n} is inside its address (a data: URI), which this tool does not read`);
      return [];
    }
    if (image.bufferView == null) return []; // neither an address nor bytes: the import skips it too
    const kind = KINDS[image.mimeType];
    if (!kind) throw new Error(`${model}: picture ${n} is ${image.mimeType ?? 'of no stated kind'}, not a JPEG or a PNG`);
    const view = json.bufferViews[image.bufferView], from = view.byteOffset ?? 0;
    return [{ name: `${prefix}_${(image.name && godotName(image.name)) || n}${kind}`, bytes: bin.subarray(from, from + view.byteLength) }];
  });
}

// Every model under the folder whose import extracts its pictures, with them: [{ folder, model, pictures }]. A model
// with no .import file is left out: the import imports it as new, and then it extracts its pictures itself.
export function models(folder) {
  const out = [];
  for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || existsSync(join(path, '.gdignore'))) continue;
      out.push(...models(path));
    } else if (entry.name.toLowerCase().endsWith('.glb') && existsSync(`${path}.import`)) {
      const handling = /^gltf\/embedded_image_handling=(\d+)/m.exec(readFileSync(`${path}.import`, 'utf8'));
      if (handling && handling[1] !== '1') continue;
      out.push({ folder, model: entry.name, pictures: pictures(path, readFileSync(path)) });
    }
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv[2] === '--check', folders = process.argv.slice(check ? 3 : 2);
  if (!folders.length) { console.error('usage: node client/tools/glb_pictures.mjs [--check] <folder>...'); process.exit(2); }
  let wrong = 0;
  for (const folder of folders) {
    let written = 0, there = 0, count = 0;
    const list = models(folder);
    for (const { folder: at, model, pictures: all } of list) for (const { name, bytes } of all) {
      const file = join(at, name);
      count++;
      if (check) {
        if (!existsSync(file)) { wrong++; console.log(`missing: ${file} (from ${model})`); }
        else if (!readFileSync(file).equals(bytes)) { wrong++; console.log(`other bytes: ${file} (from ${model})`); }
      } else if (existsSync(file)) there++;
      else { writeFileSync(file, bytes); written++; }
    }
    const models_ = list.filter((m) => m.pictures.length).length;
    console.log(check ? `${folder}: ${count} pictures of ${models_} models checked` : `${folder}: ${count} pictures of ${models_} models, ${written} written, ${there} already there`);
  }
  if (wrong) { console.log(`not as the import wrote them: ${wrong} of the pictures`); process.exit(1); }
}
