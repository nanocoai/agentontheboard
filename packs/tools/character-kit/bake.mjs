#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Bakes Agent Office characters (see docs/character-kit.md):
//   node bake.mjs <character.mjs | folder of them> [...] [--out <cast dir>] [--no-preview]
// For each character module (default export: { id, rig, face, build } or { id, rig, face, mesh, facing }; a pet adds
// kind: 'pet') writes <out>/<id>/:
//   <id>.glb        skinned body + the skeleton (a person's 13 bones, a pet's 8) + attachments and the face decal on their
//                   bones + every move as a clip
//   face_atlas.png  the live face: every expression x open/blink/talk1/talk2, 256 px tiles (characters with a live face)
//   face.json       atlas map, split line, move faces, clip table (loops, time scales), height, colours, GLB stats
//   preview.png     a contact sheet rendered from the baked GLB (three's GLTFLoader) to prove the export
// The kit's own code (rig/) runs in headless Chrome with software WebGL (SwiftShader, no GPU); Node writes the GLB.
import { build } from 'esbuild';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { characterBudgets, checkFaceJson } from './check.mjs';
import { openChrome } from './bake/chrome.mjs';
import { buildDocument } from './bake/glb.mjs';
import { io, readSourceMesh, toModelSpace } from './bake/source.mjs';
import { validateGLB } from './bake/validate.mjs';
import { facesOf } from './rig/face.mjs';
import { MOVE_FACE, OFFICE, OFFICE_MOVES, ONE_SHOT, SCHOOL_MOVE_FACE, SMACK, TIME_SCALE, moveFaceOf, movesOf } from './rig/moves.mjs';
import { PET_BONE_NAMES, PET_DEFAULT_SCALE, PET_MOVE_NAMES, PET_ONE_SHOT, PET_TRICKS, PET_WALK_CYCLE } from './rig/pet.mjs';
import { boneNamesOf } from './rig/skeleton.mjs';

export const KIT_VERSION = 'agent-office-character-kit/0.1';
export const DEFAULT_SCALE = 1.56; // metres per model unit: the office's standard character height
const HERE = dirname(fileURLToPath(import.meta.url)), FACE_RES = 256, FPS = 30;
const log = (...a) => console.log(...a), kb = (n) => (n / 1024).toFixed(0) + ' KB';

// ---- which characters ----
async function loadCharacters(paths) {
  const files = [];
  for (const p of paths) { const a = resolve(p); if (statSync(a).isDirectory()) files.push(...readdirSync(a).filter((f) => f.endsWith('.mjs')).sort().map((f) => join(a, f))); else files.push(a); }
  const out = [];
  for (const f of files) {
    const def = (await import(pathToFileURL(f).href)).default;
    if (!def || !def.id) continue; // helpers (no default export with an id) are skipped
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(def.id)) throw new Error(`${f}: id "${def.id}" must match ^[a-z0-9][a-z0-9_-]*$`);
    if (def.kind != null && def.kind !== 'person' && def.kind !== 'pet') throw new Error(`${def.id}: kind "${def.kind}" must be person or pet`);
    if (def.kind === 'pet' && def.face) throw new Error(`${def.id}: a pet has no live face (leave out face)`);
    if (typeof def.build !== 'function' && !def.mesh) throw new Error(`${def.id}: give build(THREE, kit) (parts route) or mesh: 'file.glb' (mesh route)`);
    if (out.some((c) => c.def.id === def.id)) throw new Error(`two characters with id ${def.id}`);
    out.push({ file: f, def });
  }
  return out;
}

async function bundle(dir, chars) {
  const imp = chars.map((c, i) => `import c${i} from ${JSON.stringify(c.file)};`).join('\n');
  const contents = `import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mountKit } from './bake/page.mjs';
${imp}
mountKit(THREE, GLTFLoader, RoomEnvironment, { ${chars.map((c, i) => `${JSON.stringify(c.def.id)}: c${i}`).join(', ')} });`;
  await build({ stdin: { contents, resolveDir: HERE, sourcefile: 'kit-entry.mjs', loader: 'js' }, bundle: true, format: 'iife', target: 'es2022', outfile: join(dir, 'kit-page.js'), logLevel: 'warning', legalComments: 'none' });
  writeFileSync(join(dir, 'bake.html'), `<!doctype html><html><head><meta charset="utf-8"><title>character kit bake</title></head><body>
<script>window.addEventListener('error', (e) => { window.__ERR = String(e.message); window.__READY = 'ERR'; });</script>
<script src="kit-page.js"></script></body></html>`);
  return join(dir, 'bake.html');
}

// an attachment's highest point at the bind pose, in metres over the feet (a hair style over the head: its name pill
// goes above it)
const topOf = (V, node) => { const n = (V.perNode || []).find((x) => x.node === node); return n ? { top_m: n.max[1] } : {}; };
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');

async function bakeOne(chrome, { file, def }, OUT, noPreview) {
  if (def.kind === 'pet') return bakePet(chrome, { file, def }, OUT, noPreview);
  const id = def.id, H = def.scale || DEFAULT_SCALE, dir = join(OUT, id), t0 = Date.now();
  mkdirSync(dir, { recursive: true });
  let src = null;
  if (def.mesh) { // mesh route: the source mesh as world-space arrays
    src = await readSourceMesh(resolve(dirname(file), def.mesh)); toModelSpace(src.pos, def.facing || '+z'); // turned to face +x
    for (const [k, v] of [['pos', src.pos], ['uv', src.uv], ['idx', src.idx]]) await chrome.putString(k, b64(v));
  } else await chrome.evaluate('delete window.__IN.pos; delete window.__IN.uv; delete window.__IN.idx; 0');
  await chrome.evaluate(`KIT.bake(${JSON.stringify(id)}, ${FACE_RES}, ${FPS})`);
  const P = JSON.parse(await chrome.getString('payload'));

  const loops = {}, clipFace = {}, office = {};
  for (const c of P.clips) { loops[c.name] = !ONE_SHOT.includes(c.name); clipFace[c.name] = MOVE_FACE[c.name] || SCHOOL_MOVE_FACE[c.name] || 'neutral'; office[c.name] = OFFICE_MOVES.includes(c.name); }
  const extras = { character: id, height_m: H, kit: KIT_VERSION };
  const doc = buildDocument(P, src, { scale: H, loops, timeScale: TIME_SCALE, clipFace, office, extras });
  const glbFile = join(dir, id + '.glb'); writeFileSync(glbFile, await (await io()).writeBinary(doc));
  const atlasFile = join(dir, 'face_atlas.png');
  if (P.face) writeFileSync(atlasFile, Buffer.from(P.face.atlas.split(',')[1], 'base64')); else if (existsSync(atlasFile)) rmSync(atlasFile);

  const expect = { bones: boneNamesOf(def.rig), clips: movesOf(def), attachments: P.attachments.map((a) => ({ node: a.node, bone: a.bone })), face: !!P.face };
  const V = await validateGLB(glbFile, expect);

  const F = def.face || {}, face = P.face && {
    atlas: 'face_atlas.png', tile: P.face.tile, columns: P.face.cols, rows: P.face.rows, width: P.face.width, height: P.face.height,
    states: P.face.states, map: P.face.map, split_v: P.face.split.v, split: P.face.split, talk: P.face.talk, edgeInk: P.face.edgeInk,
    start: 'focus', glbTexture: 'neutral/open',
    colours: { ink: F.ink, lip: F.lip, tongue: F.tongue, teeth: '#f4f1ea', ...(F.browInk ? { brow: F.browInk } : {}), ...(F.eyes === 'round' ? { lid: F.lid || '#58c7a6', eyeWhite: '#fbfbf7' } : {}) },
    style: { eyes: F.eyes || 'oval', brows: F.brows !== false, glasses: false, moustache: !!F.moustache, cock: F.cock || 0 },
    decal: { node: 'face', bone: 'body', material: 'face', area_model: F.area, uv: 'one tile: u 0..1 = viewer left..right, v 0..1 = top..bottom (glTF / Godot UV origin)' },
  };
  const bodyTop = +(V.body.max[1]).toFixed(4);
  const json = {
    id, kit: KIT_VERSION, source: { character: basename(file), route: P.route, ...(def.mesh ? { mesh: basename(def.mesh) } : {}) },
    height_m: H, metresPerModelUnit: H, bodyTop_m: bodyTop,
    frame: `glTF: +Y up, faces +Z, feet at y=0, metres (model space turned by -PI/2 about Y, scaled x${H})`,
    bounds_m: V.bounds, bodyBounds_m: { min: V.body.min, max: V.body.max },
    face: face || null, liveFace: !!face, ...(face ? {} : { faceNote: 'no live face: the face stays in the body texture' }),
    ...(def.looks ? { looks: def.looks } : {}), // an athlete's palette, shirt measures and hair styles (athletes/body.mjs)
    moveFace: moveFaceOf(def), faces: Object.keys(facesOf(def.face)), ...(def.only ? { moves: movesOf(def) } : {}), // a curated move set (def.only): its moves
    clips: Object.fromEntries(P.clips.map((c) => [c.name, { duration: +c.duration.toFixed(4), keys: V.clips.find((x) => x.name === c.name).keys, fps: FPS, loop: loops[c.name], timeScale: TIME_SCALE[c.name] || 1, face: clipFace[c.name], officeOnly: office[c.name] }])),
    smack: { heavy: SMACK.heavy, wind_s: +SMACK.wind.toFixed(3), aimDeg: SMACK.thHit, armHitDeg: SMACK.armHit, note: 'swing baked for the default smacker (heavy 1) and a same-size target; heavier smackers wind 0.07 s longer per heavy point' },
    items: P.attachments.filter((a) => a.node !== 'face').map((a) => ({ node: a.node, bone: a.bone, item: a.key, materials: a.materials.map((m) => m.name), ...topOf(V, a.node) })),
    ...(def.racketHand ? { racketHand: def.racketHand } : {}), // the hand its racket moves hold the racket in (rig/moves.mjs RACKET_MOVES: 'right' = cards, mirrored)
    office: { walkTimeScale: OFFICE.walkTimeScale, crossfade_s: OFFICE.crossfade_s, deskStepBack_m: +(OFFICE.deskStepBack * H).toFixed(4),
      notes: ['play walk and smackwalk at timeScale 1.75 (office stride)', 'crossfade 0.22 s between moves (smoothstep)', 'away from the desk typing spot the root steps back deskStepBack_m for every move but stype',
        'smack, pong, hug and smoke play once (loop false); smokeH loops; the office also moves the whole character (bob, hop, lean, spin, squash, knock-back, nod): game code, not clips'] },
    glb: { file: id + '.glb', bytes: V.bytes, nodes: V.nodes, meshes: V.meshes, primitives: V.primitives, materials: V.materials, textures: V.textures, skins: V.skins, joints: V.joints, animations: V.animations, vertices: V.vertices, triangles: V.triangles },
  };
  writeFileSync(join(dir, 'face.json'), JSON.stringify(json, null, 2) + '\n');
  const shape = checkFaceJson(dir, json, V.clips.map((c) => c.name)), budget = characterBudgets(dir, V, json);

  let pv = null;
  if (!noPreview) {
    await chrome.putString('glb', (await import('node:fs')).readFileSync(glbFile).toString('base64'));
    if (P.face) await chrome.putString('atlas', P.face.atlas);
    const t = (c, k) => (json.clips[c] ? +(json.clips[c].duration * k).toFixed(3) : 0), cells = [];
    for (const k of [0.2, 0.45, 0.75]) for (const c of ['idle', 'walk', 'stype', 'wave', 'cheer', 'smack']) cells.push({ clip: c, t: t(c, k), view: c === 'stype' || c === 'smack' ? 's' : 'w', label: `${c} ${t(c, k)}s` });
    cells.push({ clip: 'hug', t: 1.4, view: 'q', label: 'hug 1.4s' }, { clip: 'smoke', t: 1.3, view: 'q', label: 'smoke 1.3s (drag)' }, { clip: 'smokeH', t: 0.6, view: 'q', label: 'smokeH 0.6s' },
      { clip: 'pong', t: 0.16, view: 's', label: 'pong 0.16s' }, { clip: 'sit', t: 0.6, view: 's', label: 'sit 0.6s' }, { rest: true, view: 's', label: 'bind pose (T)' });
    for (const [c, k, v] of [['run', 0.15, 's'], ['dribble', 0.12, 's'], ['kick', 0.24, 's'], ['shoot', 0.36, 's'], ['keeper', 0.3, 'w'], ['dive', 0.5, 'w'],
      ['catch', 0.7, 'q'], ['throw', 0.42, 's'], ['punt', 0.45, 's'], ['tackle', 0.5, 's'], ['fall', 0.6, 'q'], ['kneeslide', 0.6, 'q']]) cells.push({ clip: c, t: k, view: v, label: `${c} ${k}s` });
    const own = { jog: [0.2, 's'], sprint: [0.15, 's'], pass: [0.24, 's'], header: [0.35, 's'], padel_ready: [0.3, 'w'], padel_jog: [0.2, 's'], padel_sprint: [0.15, 's'], forehand: [0.3, 'q'], backhand: [0.3, 'q'], volley: [0.18, 'q'], smash: [0.38, 's'] };
    for (const c of def.moves || []) if (own[c]) cells.push({ clip: c, t: own[c][0], view: own[c][1], label: `${c} ${own[c][0]}s` });
    const school = { desk: [0.6, 's'], write: [0.4, 's'], read: [0.8, 'q'], raisehand: [0.3, 'w'], clap: [0.5, 'q'], paint: [0.5, 's'], water: [0.6, 's'], petbunny: [0.5, 's'], starjump: [0.35, 'w'] };
    for (const c of movesOf(def)) if (school[c]) cells.push({ clip: c, t: school[c][0], view: school[c][1], label: `${c} ${school[c][0]}s` });
    for (let i = cells.length - 1; i >= 0; i--) if (cells[i].clip && !json.clips[cells[i].clip]) cells.splice(i, 1); // a character with its own set (def.only) lacks some
    const fy = F.area ? ((F.area[0] + F.area[1]) / 2) * H : null;
    if (face) for (const [e, s] of [['surprised', 'open'], ['surprised', 'blink'], ['surprised', 'talk1'], ['surprised', 'talk2'], ['happy', 'open'], ['grumpy', 'open']]) cells.push({ tile: face.map[e][s], view: 'c', label: `atlas ${e}/${s}` });
    else for (const v of ['c', 'cs', 'cx', 'cb', 'w', 's']) cells.push({ view: v, label: `face view ${v}` });
    pv = await chrome.evaluate(`KIT.preview(${JSON.stringify({ glb: 'glb', atlas: P.face ? 'atlas' : null, face, height: H, faceY: fy, cells, hide: def.previewHide || [], title: `${id}: baked GLB read back by three.js GLTFLoader (${movesOf(def).length} clips, ${boneNamesOf(def.rig).length} joints)` })})`);
    writeFileSync(join(dir, 'preview.png'), Buffer.from((await chrome.getString('preview')).split(',')[1], 'base64'));
  }
  return { V, json, pv, problems: [...V.problems, ...shape.problems, ...budget.problems], notes: budget.warnings, ms: Date.now() - t0 };
}

// A pet: 8 bones, 5 moves, no live face. Its face.json has the clip table and a `pet` block (tricks, walk pace).
async function bakePet(chrome, { file, def }, OUT, noPreview) {
  const id = def.id, H = def.scale || PET_DEFAULT_SCALE, dir = join(OUT, id), t0 = Date.now();
  mkdirSync(dir, { recursive: true });
  let src = null;
  if (def.mesh) {
    src = await readSourceMesh(resolve(dirname(file), def.mesh)); toModelSpace(src.pos, def.facing || '+z');
    for (const [k, v] of [['pos', src.pos], ['uv', src.uv], ['idx', src.idx]]) await chrome.putString(k, b64(v));
  } else await chrome.evaluate('delete window.__IN.pos; delete window.__IN.uv; delete window.__IN.idx; 0');
  await chrome.evaluate(`KIT.bake(${JSON.stringify(id)}, ${FACE_RES}, ${FPS})`);
  const P = JSON.parse(await chrome.getString('payload'));
  if (P.kind !== 'pet') throw new Error(`${id}: the page baked a ${P.kind}, not a pet`);

  const loops = Object.fromEntries(P.clips.map((c) => [c.name, !PET_ONE_SHOT.includes(c.name)]));
  const doc = buildDocument(P, src, { scale: H, loops, timeScale: {}, clipFace: null, office: null, extras: { character: id, kind: 'pet', height_m: H, kit: KIT_VERSION } });
  const glbFile = join(dir, id + '.glb'); writeFileSync(glbFile, await (await io()).writeBinary(doc));
  const atlasFile = join(dir, 'face_atlas.png'); if (existsSync(atlasFile)) rmSync(atlasFile);
  const V = await validateGLB(glbFile, { bones: PET_BONE_NAMES, clips: PET_MOVE_NAMES, attachments: P.attachments.map((a) => ({ node: a.node, bone: a.bone })), face: false });
  const r4 = (v) => +v.toFixed(4);
  const json = {
    id, kit: KIT_VERSION, kind: 'pet', source: { character: basename(file), route: P.route, ...(def.mesh ? { mesh: basename(def.mesh) } : {}) },
    height_m: H, metresPerModelUnit: H, bodyTop_m: +(V.body.max[1]).toFixed(4),
    frame: `glTF: +Y up, faces +Z, feet at y=0, metres (model space turned by -PI/2 about Y, scaled x${H})`,
    bounds_m: V.bounds, bodyBounds_m: { min: V.body.min, max: V.body.max },
    face: null, liveFace: false, faceNote: 'a pet has no live face: its face is part of its model',
    clips: Object.fromEntries(P.clips.map((c) => [c.name, { duration: +c.duration.toFixed(4), keys: V.clips.find((x) => x.name === c.name).keys, fps: FPS, loop: loops[c.name], timeScale: 1 }])),
    pet: {
      tricks: PET_TRICKS, walkCycle_s: PET_WALK_CYCLE,
      rig_m: { body: P.rig.body.map((v) => r4(v * H)), head: P.rig.head.map((v) => r4(v * H)), tail: P.rig.tail.map((v) => r4(v * H)), legTop: r4(P.rig.legTop * H) },
      notes: ['walk is one trot cycle at full pace: for a pet moving at v m/s play it at (6 + 3 x min(v, 3)) x walkCycle_s / (2 pi), the web office\'s dog',
        'jump and snap play once (loop false): the tricks, in turn, while the pet waits by its person', 'sit loops: the pet rests while its person sleeps'],
    },
    items: P.attachments.map((a) => ({ node: a.node, bone: a.bone, item: a.key, materials: a.materials.map((m) => m.name) })),
    glb: { file: id + '.glb', bytes: V.bytes, nodes: V.nodes, meshes: V.meshes, primitives: V.primitives, materials: V.materials, textures: V.textures, skins: V.skins, joints: V.joints, animations: V.animations, vertices: V.vertices, triangles: V.triangles },
  };
  writeFileSync(join(dir, 'face.json'), JSON.stringify(json, null, 2) + '\n');
  const shape = checkFaceJson(dir, json, V.clips.map((c) => c.name)), budget = characterBudgets(dir, V, json);

  let pv = null;
  if (!noPreview) {
    await chrome.putString('glb', (await import('node:fs')).readFileSync(glbFile).toString('base64'));
    const t = (c, k) => +(json.clips[c].duration * k).toFixed(3), cells = [];
    for (const k of [0.15, 0.5, 0.85]) for (const c of PET_MOVE_NAMES) cells.push({ clip: c, t: t(c, k), view: c === 'walk' || c === 'jump' ? 'p' : 'q', label: `${c} ${t(c, k)}s` });
    cells.push({ rest: true, view: 'p', label: 'bind pose' }, { clip: 'idle', t: 0, view: 'w', label: 'front' }, { clip: 'idle', t: 0, view: 'b', label: 'back' });
    pv = await chrome.evaluate(`KIT.preview(${JSON.stringify({ glb: 'glb', atlas: null, face: null, height: H, faceY: null, cells, title: `${id}: baked GLB read back by three.js GLTFLoader (${PET_MOVE_NAMES.length} clips, ${PET_BONE_NAMES.length} joints)` })})`);
    writeFileSync(join(dir, 'preview.png'), Buffer.from((await chrome.getString('preview')).split(',')[1], 'base64'));
  }
  return { V, json, pv, problems: [...V.problems, ...shape.problems, ...budget.problems], notes: budget.warnings, ms: Date.now() - t0 };
}

async function main() {
  const args = process.argv.slice(2), oi = args.indexOf('--out');
  const OUT = resolve(oi >= 0 ? args[oi + 1] : 'cast'), noPreview = args.includes('--no-preview');
  const paths = args.filter((a, i) => !a.startsWith('--') && !(oi >= 0 && i === oi + 1));
  if (!paths.length) { console.error('usage: bake.mjs <character.mjs | folder> [...] [--out <cast dir>] [--no-preview]'); process.exit(2); }
  const chars = await loadCharacters(paths);
  if (!chars.length) throw new Error('no character modules found');
  const tmp = mkdtempSync(join(tmpdir(), 'character-kit-')); let bad = 0;
  const chrome = await openChrome({ log: process.env.VERBOSE ? (m) => log('  ' + m) : () => {} });
  try {
    await chrome.open(pathToFileURL(await bundle(tmp, chars)).href);
    const info = await chrome.evaluate('KIT.info()');
    log(`three r${info.three}, WebGL: ${info.webgl}\n${chars.length} characters -> ${OUT}\n`);
    for (const c of chars) {
      const r = await bakeOne(chrome, c, OUT, noPreview), V = r.V, f = r.json.face;
      log(`${c.def.id}: ${kb(V.bytes)} glb, ${V.vertices} verts / ${V.triangles} tris, ${V.primitives} primitives, nodes ${V.nodes}, joints ${V.joints}, clips ${V.animations}, ${(r.ms / 1000).toFixed(1)} s`);
      log(`  bounds m: min ${V.bounds.min.join(', ')}  max ${V.bounds.max.join(', ')}  body top ${r.json.bodyTop_m} m`);
      log(`  materials: ${V.materials.join(', ')}`);
      if (f) log(`  face: ${f.columns}x${f.rows} tiles, split v ${f.split_v} (${f.split.from}; valid rows ${f.split.validRows.join('..')})${f.split.noClean.length ? `; no line for ${f.split.noClean.join(', ')}` : ''}; edge ink tiles ${f.edgeInk.length}`);
      else log('  face: none');
      if (r.pv) log(`  preview: ${r.pv.loader}, ${r.pv.animations.length} clips, ${r.pv.bones.length} bones`);
      for (const n of r.notes) log('  note: ' + n);
      log(r.problems.length ? `  PROBLEMS: ${r.problems.join('; ')}` : '  checks: ok');
      if (r.problems.length) bad++;
    }
    if (chrome.errors.length) { log('page errors:\n  ' + chrome.errors.join('\n  ')); bad++; }
  } finally { await chrome.close(); rmSync(tmp, { recursive: true, force: true }); }
  log(`\n${chars.length - bad} of ${chars.length} baked, ${bad ? bad + ' with problems' : 'all checks ok'}`);
  process.exit(bad ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
