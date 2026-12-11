#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Bakes a pack's shop items from the modules in items/<tab>/ (see docs/item-kit.md):
//   node packs/tools/item-kit/bake.mjs [--pack <pack dir>] [--only <id>,<id>] [--no-sheet] [--no-index]
//                                      [--sheet-theme <theme>,<theme> [--sheet-out <dir>]]
// For each item module (default export: { id, name, kind, ... }) it writes into the pack:
//   items/<id>.glb     the model (worn items, desk items, desks and chairs, office fixtures): a mesh tree, with a node
//                      for each moving part (k.part)
//   icons/<id>.png     the shop icon, 256 x 256 with a clear background (every item)
//   cards/<id>.png     the card face, 512 x 768 (collectibles)
//   items/preview.png  a contact sheet of every model, rendered from the baked GLBs on reference shapes
//   pack.json          its `items` (in tab order) and `tabs`
// Every picture is written with a palette of 256 colours (lib/png.mjs), to keep the pack small.
// The kit's code (page/) runs in headless Chrome with software WebGL (SwiftShader, no GPU), through the character
// kit's machinery and pinned dependencies (packs/tools/character-kit: pnpm install --frozen-lockfile).
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkItem } from './check.mjs';
import { KIT_MODULES, requireKit } from './lib/deps.mjs';
import { ITEM_KIT_VERSION, itemGLB } from './lib/glb.mjs';
import { decodePNG, encodeIndexedPNG } from './lib/png.mjs';
import { readModel } from './lib/read-glb.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ITEMS = join(HERE, 'items');
const log = (...a) => console.log(...a), kb = (n) => (n / 1024).toFixed(1) + ' KB';

// ---- the item modules ----
export async function loadItems() {
  const tabs = JSON.parse(readFileSync(join(ITEMS, 'tabs.json'), 'utf8')), out = [];
  for (const tab of tabs) {
    const dir = join(ITEMS, tab.id); if (!existsSync(dir)) continue;
    const mods = [];
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.mjs') && !x.startsWith('_')).sort()) {
      const file = join(dir, f), def = (await import(pathToFileURL(file).href)).default;
      if (!def || !def.id) continue;
      if (!/^[a-z0-9][a-z0-9_-]*$/.test(def.id)) throw new Error(`${file}: id "${def.id}" must match ^[a-z0-9][a-z0-9_-]*$`);
      if (out.some((x) => x.def.id === def.id) || mods.some((x) => x.def.id === def.id)) throw new Error(`two items with id ${def.id}`);
      mods.push({ file, def, tab: tab.id });
    }
    mods.sort((a, b) => (a.def.order ?? 999) - (b.def.order ?? 999) || a.def.id.localeCompare(b.def.id));
    out.push(...mods);
  }
  return { tabs, items: out };
}

// what an item is made of: a celebration (kind emote) is drawn like an aura, from its emblem only
export const route = (d) => (d.kind === 'collectible' ? 'card' : d.kind === 'pet' ? 'pet' : d.slot === 'aura' || d.kind === 'emote' ? 'aura' : 'model');

// its pack.json entry
export function entry(d, tab) {
  const e = { id: d.id, name: d.name };
  if (d.description) e.description = d.description;
  e.kind = d.kind; e.tab = tab;
  if (d.slot) e.slot = d.slot;
  if (d.place) e.place = d.place;
  if (route(d) === 'model') e.model = `items/${d.id}.glb`;
  e.icon = `icons/${d.id}.png`;
  if (d.fx) e.fx = d.fx;
  if (d.colour) e.colour = d.colour;
  if (d.kind === 'collectible') e.card = `cards/${d.id}.png`;
  if (d.pet) e.pet = d.pet;
  for (const k of ['top', 'hides', 'floor_x', 'replaces', 'leans', 'fixture', 'hangs', 'board', 'hit']) if (d[k] != null) e[k] = d[k]; // desk sets, gear, floor items, office upgrades, smackers
  for (const k of ['shirt', 'act', 'keeper', 'band']) if (d[k] != null) e[k] = d[k]; // sport gear: a shirt's look, a celebration's act, keeper gloves, a headband
  const stats = { ...(d.stats || {}), ...(d.kind === 'collectible' ? { number: d.number, of: d.of } : {}) };
  if (Object.keys(stats).length) e.stats = stats;
  if (d.rarity) e.rarity = d.rarity;
  if (d.season) e.season = d.season;
  if (d.attach) e.attach = d.attach;
  if (d.motion) e.motion = d.motion; // moving parts (spec/docs/packs.md "Moving parts")
  if (d.themes) e.themes = d.themes; // the worlds it is for (spec/docs/packs.md "Themes"); without it, every world
  return e;
}

// the camera for an item's icon (a module may override any of it with `icon: { yaw, pitch, fov, fill, tilt }`)
function view(d) {
  const base = { hat: { yaw: 28, pitch: 16 }, back: { yaw: 150, pitch: 14 }, smack: { yaw: 32, pitch: 12, tilt: -24 }, aura: { yaw: 0, pitch: 14 },
    deskset: { yaw: 32, pitch: 24 }, chair: { yaw: 34, pitch: 18 }, pet: { yaw: 42, pitch: 14 },
    shirt: { yaw: 200, pitch: 8 }, feet: { yaw: 62, pitch: 22 }, hands: { yaw: 24, pitch: 18 }, neck: { yaw: 24, pitch: 18 }, racket: { yaw: 18, pitch: 8, tilt: -28 },
    celebration: { yaw: 0, pitch: 14 } }[d.slot] || (d.kind === 'office' ? { yaw: 24, pitch: 12 } : { yaw: 30, pitch: 20 });
  return { ...base, ...(d.icon || {}) };
}
const standing = (d) => d.kind === 'desk' || d.slot === 'deskset' || d.slot === 'chair' || d.kind === 'pet' || d.slot === 'feet';
const ghostOf = (d) => ({ hat: 'head', back: 'back', smack: 'hand', deskset: 'desk', chair: 'chair', pet: 'floor', feet: 'foot', hands: 'mitt', shirt: 'torso', neck: 'torso', racket: 'grip' }[d.slot]
  || (d.kind === 'office' ? (d.hangs ? null : 'wall') : d.kind === 'desk' ? (d.place === 'floor' ? 'floor' : d.place === 'shelf' ? 'shelf' : 'desktop') : null));

async function bundle(dir, items) {
  const { build } = requireKit('esbuild');
  const imp = items.map((c, i) => `import c${i} from ${JSON.stringify(c.file)};`).join('\n');
  const contents = `import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mountKit } from './page/main.mjs';
${imp}
mountKit(THREE, GLTFLoader, RoomEnvironment, { ${items.map((c, i) => `${JSON.stringify(c.def.id)}: c${i}`).join(', ')} });`;
  await build({ stdin: { contents, resolveDir: HERE, sourcefile: 'item-kit-entry.mjs', loader: 'js' }, bundle: true, format: 'iife', target: 'es2022',
    outfile: join(dir, 'kit-page.js'), nodePaths: [KIT_MODULES], logLevel: 'warning', legalComments: 'none' });
  writeFileSync(join(dir, 'bake.html'), `<!doctype html><html><head><meta charset="utf-8"><title>item kit bake</title></head><body>
<script>window.addEventListener('error', (e) => { window.__ERR = String(e.message); window.__READY = 'ERR'; });</script>
<script src="kit-page.js"></script></body></html>`);
  return join(dir, 'bake.html');
}

// a picture from the page, written again with a palette of 256 colours (dithered): a third of the size or less
const png = async (chrome, key) => { const p = decodePNG(Buffer.from((await chrome.getString(key)).split(',')[1], 'base64'), { pixels: true }); return encodeIndexedPNG(p.rgba, p.width, p.height); };
const extrasOf = (d) => ({ item: d.id, kind: d.kind, ...(d.slot ? { slot: d.slot } : {}), ...(d.place ? { place: d.place } : {}) });

async function payloadGLB(chrome, d, part) {
  const info = await chrome.evaluate(`KIT.build(${JSON.stringify(d.id)}${part ? ', ' + JSON.stringify(part) : ''})`);
  const P = JSON.parse(await chrome.getString('payload'));
  return { info, bytes: Buffer.from(await itemGLB(P, extrasOf(d))) };
}

async function bakeItem(chrome, { def: d }, PACK) {
  const r = route(d), out = { id: d.id, route: r };
  if (r === 'model') {
    const { bytes } = await payloadGLB(chrome, d); const f = join(PACK, 'items', d.id + '.glb');
    writeFileSync(f, bytes); out.glb = f; out.bytes = bytes.length;
    await chrome.putString('g_' + d.id, bytes.toString('base64'));
    out.icon = await chrome.evaluate(`KIT.icon(${JSON.stringify({ glb: 'g_' + d.id, view: view(d), shadow: standing(d) })})`);
  } else if (r === 'aura') {
    const { bytes } = await payloadGLB(chrome, d); await chrome.putString('a_' + d.id, bytes.toString('base64'));
    out.icon = await chrome.evaluate(`KIT.icon(${JSON.stringify({ glb: 'a_' + d.id, view: view(d), glow: { color: d.colour, blur: d.glowBlur ?? 16, strength: d.glowStrength ?? 1 } })})`);
  } else if (r === 'pet') {
    const f = join(PACK, 'cast', d.pet, d.pet + '.glb'); if (!existsSync(f)) throw new Error(`${d.id}: no baked pet ${d.pet} (bake it with the character kit first)`);
    await chrome.putString('p_' + d.id, readFileSync(f).toString('base64'));
    out.icon = await chrome.evaluate(`KIT.icon(${JSON.stringify({ glb: 'p_' + d.id, clip: 'idle', t: d.iconTime ?? 0.4, view: view(d), shadow: true })})`);
  } else {
    let emblem = null;
    if (d.emblem) { const { bytes } = await payloadGLB(chrome, d, 'emblem'); emblem = 'e_' + d.id; await chrome.putString(emblem, bytes.toString('base64')); }
    else if (d.emblemItem) { emblem = 'e_' + d.id; await chrome.putString(emblem, readFileSync(join(PACK, 'items', d.emblemItem + '.glb')).toString('base64')); }
    out.card = await chrome.evaluate(`KIT.card(${JSON.stringify(d.id)}, ${JSON.stringify({ emblem, emblemView: d.emblemView || {}, emblemSize: d.emblemSize || 512 })})`);
    writeFileSync(join(PACK, 'cards', d.id + '.png'), await png(chrome, 'card'));
  }
  writeFileSync(join(PACK, 'icons', d.id + '.png'), await png(chrome, 'icon'));
  return out;
}

async function sheet(chrome, items, PACK) {
  const cells = [];
  for (const { def: d } of items) {
    const r = route(d); if (r !== 'model' && r !== 'pet') continue;
    const f = r === 'model' ? join(PACK, 'items', d.id + '.glb') : join(PACK, 'cast', d.pet, d.pet + '.glb'), key = 's_' + d.id;
    if (!existsSync(f)) continue;
    await chrome.putString(key, readFileSync(f).toString('base64'));
    const m = readModel(f), size = Math.max(...m.bounds.max.map((v, i) => v - m.bounds.min[i]));
    cells.push({ glb: key, clip: r === 'pet' ? 'idle' : undefined, t: 0.4, view: { ...view(d), fill: 0.8 }, ghost: ghostOf(d), axes: Math.max(0.05, size * 0.22),
      label: [`${d.id}`, r === 'pet' ? `pet: cast/${d.pet} (${m.triangles} tris)` : `${m.triangles} tris, ${m.primitives} prims, ${kb(m.bytes)}`] });
  }
  const res = await chrome.evaluate(`KIT.sheet(${JSON.stringify({ cells, cols: 8, cell: 256, title: `${cells.length} shop items, read back from the baked GLBs by three.js GLTFLoader (ghosts: head, back, hand, desk, chair, person 1.56 m, wall; axes at the anchor)` })})`);
  writeFileSync(join(PACK, 'items', 'preview.png'), await png(chrome, 'sheet'));
  return res;
}

// a contact sheet of one world's items (--sheet-theme soccer): the items whose themes name it, models and emblems,
// written to <--sheet-out dir>/items-<theme>.png (the current folder without it), not into the pack
async function themeSheet(chrome, items, PACK, theme, outDir) {
  const cells = [];
  for (const { def: d } of items) {
    if (!(d.themes || []).includes(theme)) continue;
    const r = route(d); let key, label;
    if (r === 'model') { const f = join(PACK, 'items', d.id + '.glb'); if (!existsSync(f)) continue; key = 's_' + d.id; await chrome.putString(key, readFileSync(f).toString('base64')); const m = readModel(f); label = `${m.triangles} tris, ${m.primitives} prims, ${kb(m.bytes)}`; }
    else if (r === 'aura') { const { bytes } = await payloadGLB(chrome, d); key = 'a_' + d.id; await chrome.putString(key, bytes.toString('base64')); label = `${d.kind === 'emote' ? 'celebration: ' + d.act : 'aura'} (icon emblem)`; }
    else continue;
    cells.push({ glb: key, t: 0.4, view: { ...view(d), fill: 0.8 }, ghost: r === 'model' ? ghostOf(d) : null, axes: r === 'model' ? 0.06 : 0, label: [`${d.id}`, label] });
  }
  const res = await chrome.evaluate(`KIT.sheet(${JSON.stringify({ cells, cols: 6, cell: 256, title: `${theme}: ${cells.length} shop items, read back from the baked GLBs (ghosts: head, back, foot, hand, body, shelf; axes at the anchor)` })})`);
  mkdirSync(outDir, { recursive: true }); res.file = join(outDir, `items-${theme}.png`);
  writeFileSync(res.file, await png(chrome, 'sheet'));
  return res;
}

async function main() {
  const args = process.argv.slice(2), arg = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
  const PACK = resolve(arg('--pack') || join(HERE, '../../default')), only = arg('--only') ? arg('--only').split(',') : null;
  const { tabs, items } = await loadItems();
  if (!items.length) throw new Error('no item modules found in ' + ITEMS);
  for (const id of only || []) if (!items.some((x) => x.def.id === id)) throw new Error(`--only: no item ${id}`);
  const todo = only ? items.filter((x) => only.includes(x.def.id)) : items;
  for (const d of ['items', 'icons', 'cards']) mkdirSync(join(PACK, d), { recursive: true });
  const { openChrome } = await import('../character-kit/bake/chrome.mjs');
  const tmp = mkdtempSync(join(tmpdir(), 'item-kit-')); let bad = 0;
  const chrome = await openChrome({ log: process.env.VERBOSE ? (m) => log('  ' + m) : () => {} });
  const packFile = join(PACK, 'pack.json'), pack = JSON.parse(readFileSync(packFile, 'utf8'));
  try {
    await chrome.open(pathToFileURL(await bundle(tmp, items)).href);
    const info = await chrome.evaluate('KIT.info()');
    log(`${ITEM_KIT_VERSION}: three r${info.three}, WebGL: ${info.webgl}\n${todo.length} of ${items.length} items -> ${PACK}\n`);
    for (const it of todo) {
      const t0 = Date.now(), r = await bakeItem(chrome, it, PACK);
      const e = entry(it.def, it.tab), c = checkItem(PACK, e, { ...pack, tabs });
      const m = c.model, what = m ? `${kb(m.bytes)} glb, ${m.triangles} tris, ${m.primitives} prims, ${m.vertices} verts, bounds ${m.bounds.min.map((v) => v.toFixed(3)).join(',')} .. ${m.bounds.max.map((v) => v.toFixed(3)).join(',')}` : r.route;
      log(`${it.def.id}: ${what} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
      for (const w of c.warnings) log('  note: ' + w);
      if (c.problems.length) { bad++; log('  PROBLEMS: ' + c.problems.join('; ')); }
    }
    if (!args.includes('--no-sheet')) { const s = await sheet(chrome, items, PACK); log(`\nsheet: items/preview.png ${s.width} x ${s.height}`); }
    for (const theme of (arg('--sheet-theme') || '').split(',').filter(Boolean)) { const s = await themeSheet(chrome, items, PACK, theme, resolve(arg('--sheet-out') || '.')); log(`sheet: ${s.file} ${s.width} x ${s.height}`); }
    if (chrome.errors.length) { log('page errors:\n  ' + chrome.errors.join('\n  ')); bad++; }
  } finally { await chrome.close(); rmSync(tmp, { recursive: true, force: true }); }
  if (!args.includes('--no-index')) {
    pack.tabs = tabs; pack.items = items.map((x) => entry(x.def, x.tab));
    writeFileSync(packFile, JSON.stringify(pack, null, 2) + '\n');
    log(`${packFile}: ${pack.items.length} items in ${tabs.length} tabs`);
  }
  log(`\n${todo.length - bad} of ${todo.length} baked, ${bad ? bad + ' with problems' : 'all checks ok'}`);
  process.exit(bad ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
