#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Checks baked characters: the GLB (13 bones in order, or a pet's 8; skin maths, clip names and channels, face node,
// unit normals), face.json (shape, clip table, face map, atlas size) and the real-time budgets below. Exit code 1 when
// anything is wrong.
//   node check.mjs <cast dir | character dir> [...]
// A cast dir holds <id>/<id>.glb + <id>/face.json for each character. See docs/character-kit.md.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FACES } from './rig/face.mjs';
import { ATHLETE_MOVES, MOVE_NAMES, SCHOOL_MOVES } from './rig/moves.mjs';
import { PET_BONE_NAMES, PET_MOVE_NAMES } from './rig/pet.mjs';
import { BONE_NAMES, SCHOOL_BONE_NAMES } from './rig/skeleton.mjs';
import { RACKET_MOVES } from './rig/moves.mjs';
import { validateGLB } from './bake/validate.mjs';

export const STATES = ['open', 'blink', 'talk1', 'talk2'];
export const REQUIRED_CLIPS = ['idle', 'walk'];

// Real-time budgets for one character. An office shows 20 or more people at once, and the client must hold 120 fps on
// a Mac and 60 fps on a recent phone, so each character gets a share. Over `max` is a problem; over `warn` is a note.
export const BUDGETS = {
  triangles: { warn: 30000, max: 50000, what: 'triangles in all meshes' },
  vertices: { warn: 30000, max: 50000, what: 'vertices in all meshes' },
  primitives: { warn: 12, max: 16, what: 'mesh primitives (each is a draw call)' },
  textureSide: { warn: 1024, max: 2048, what: 'pixels on the long side of a picture' },
  atlasSide: { warn: 2048, max: 2048, what: 'pixels on the long side of the face atlas' }, // the kit's grid of expressions
  glbBytes: { warn: 4e6, max: 8e6, what: 'bytes in the GLB file' },
};

// a character's numbers against BUDGETS; sizes: { triangles, vertices, primitives, glbBytes, textures: [{ name, width, height, atlas? }] }
export function checkBudgets(sizes) {
  const problems = [], warnings = [];
  const over = (key, value, label) => { const B = BUDGETS[key]; if (value == null) return;
    if (value > B.max) problems.push(`${label}: ${value} ${B.what}, over the budget of ${B.max}`);
    else if (value > B.warn) warnings.push(`${label}: ${value} ${B.what}, over the ${B.warn} that keeps a full office smooth on phones`); };
  over('triangles', sizes.triangles, 'model'); over('vertices', sizes.vertices, 'model'); over('primitives', sizes.primitives, 'model');
  over('glbBytes', sizes.glbBytes, 'model');
  for (const t of sizes.textures || []) {
    if (t.width == null || t.height == null) { warnings.push(`picture ${t.name}: size unknown`); continue; }
    over(t.atlas ? 'atlasSide' : 'textureSide', Math.max(t.width, t.height), `picture ${t.name}`);
  }
  return { problems, warnings };
}

const pngSize = (file) => { const b = readFileSync(file); if (b.toString('latin1', 1, 4) !== 'PNG') return null; return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

// face.json against its GLB's clip list; returns { problems, warnings }
export function checkFaceJson(dir, info, glbClips) {
  const problems = [], warnings = [], id = basename(dir), P = (m) => problems.push(m), pet = info.kind === 'pet';
  if (info.id !== id) P(`face.json id "${info.id}" != folder "${id}"`);
  if (info.kind != null && info.kind !== 'person' && !pet) P(`kind "${info.kind}" must be person or pet`);
  if (!isNum(info.height_m) || info.height_m <= 0) P('height_m must be a positive number');
  const faces = info.faces, vocabulary = pet ? PET_MOVE_NAMES : [...MOVE_NAMES, ...ATHLETE_MOVES, ...SCHOOL_MOVES]; // the athletes' and the school's own moves too
  if (pet) { if (info.face) P('a pet has no live face (face must be null)'); }
  else if (!Array.isArray(faces) || !faces.length || !faces.includes('neutral')) P('faces must list the expressions (with "neutral")');
  const faceSet = new Set(faces || []);
  if (!info.clips || typeof info.clips !== 'object') P('clips missing');
  else {
    for (const c of glbClips) if (!info.clips[c]) P(`clips: no entry for "${c}"`);
    for (const [n, c] of Object.entries(info.clips)) {
      if (!glbClips.includes(n)) P(`clips: "${n}" is not in the GLB`);
      if (!isNum(c.duration) || c.duration <= 0) P(`clips.${n}.duration`); if (typeof c.loop !== 'boolean') P(`clips.${n}.loop must be true/false`);
      if (!isNum(c.timeScale) || c.timeScale <= 0) P(`clips.${n}.timeScale`); if (c.face != null && !faceSet.has(c.face)) P(`clips.${n}.face "${c.face}" is not a face`);
    }
  }
  if (info.moveFace) for (const [m, f] of Object.entries(info.moveFace)) if (!faceSet.has(f)) P(`moveFace.${m} "${f}" is not a face`);
  for (const need of REQUIRED_CLIPS) if (!glbClips.includes(need)) P(`missing required clip ${need}`);
  for (const c of glbClips) if (!vocabulary.includes(c)) warnings.push(`clip "${c}" is not in the ${pet ? 'pet ' : ''}move vocabulary`);
  // a curated set (face.json moves) has only its own moves; the others: every person move
  const own = Array.isArray(info.moves) ? info.moves : null;
  if (own) for (const m of own) if (!vocabulary.includes(m)) P(`moves: "${m}" is not in the move vocabulary`);
  for (const m of pet ? vocabulary : own || MOVE_NAMES) if (!glbClips.includes(m)) warnings.push(`no clip for move "${m}"`);
  if (!pet) for (const f of Object.keys(FACES)) if (faces && !faceSet.has(f)) warnings.push(`face "${f}" from the vocabulary is missing`);
  const F = info.face;
  if (F) {
    const atlas = join(dir, F.atlas || 'face_atlas.png');
    if (!existsSync(atlas)) P(`atlas ${F.atlas} missing`);
    else { const sz = pngSize(atlas); if (!sz) P('atlas is not a PNG'); else if (sz[0] !== F.columns * F.tile || sz[1] !== F.rows * F.tile) P(`atlas is ${sz.join('x')}, face.json says ${F.columns * F.tile}x${F.rows * F.tile}`); }
    for (const k of ['tile', 'columns', 'rows']) if (!Number.isInteger(F[k]) || F[k] <= 0) P(`face.${k} must be a positive integer`);
    if (JSON.stringify(F.states) !== JSON.stringify(STATES)) P(`face.states must be ${STATES.join(',')}`);
    if (!isNum(F.split_v) || F.split_v <= 0 || F.split_v >= 1) P('face.split_v must be in (0, 1)');
    const n = F.columns * F.rows;
    for (const f of faces || []) {
      const m = F.map && F.map[f]; if (!m) { P(`face.map: no "${f}"`); continue; }
      for (const s of STATES) if (!Number.isInteger(m[s]) || m[s] < 0 || m[s] >= n) P(`face.map.${f}.${s} must be a tile index below ${n}`);
    }
    for (const nc of (F.split && F.split.noClean) || []) for (const s of ['blink_talk1', 'blink_talk2']) if (!F.map[nc] || !Number.isInteger(F.map[nc][s])) P(`face.map.${nc}.${s} missing (noClean expression)`);
  } else if (info.liveFace) P('liveFace is true but face is null');
  // the racket's hand (rig/moves.mjs RACKET_MOVES): a right-handed character plays every racket move mirrored, so it
  // needs them all (a client would otherwise fall back to a move written for the left hand, the racket in the right)
  if (info.racketHand != null && !['left', 'right'].includes(info.racketHand)) P(`racketHand "${info.racketHand}" must be left or right`);
  if (info.racketHand === 'right') for (const m of RACKET_MOVES) if (!glbClips.includes(m)) P(`racketHand right: no clip "${m}"`);
  return { problems, warnings };
}

// a baked character against BUDGETS: V from validateGLB, info from face.json (for its atlas)
export function characterBudgets(dir, V, info) {
  if (!V.textureSizes) return { problems: [], warnings: [] };
  const textures = [...V.textureSizes];
  const atlas = info && info.face ? join(dir, info.face.atlas || 'face_atlas.png') : null, asz = atlas && existsSync(atlas) ? pngSize(atlas) : null;
  if (asz) textures.push({ name: basename(atlas), width: asz[0], height: asz[1], atlas: true });
  return checkBudgets({ ...drawnAtOnce(V, info), glbBytes: V.bytes, textures });
}

// What a client draws at once: every mesh, except that of each group in face.json looks.groups (an athlete's hair
// styles: alternatives a client shows one at a time) only the largest counts.
export function drawnAtOnce(V, info) {
  const out = { triangles: V.allTriangles, vertices: V.allVertices, primitives: V.primitives }, groups = info && info.looks && info.looks.groups;
  if (!groups || !V.perNode) return out;
  for (const names of Object.values(groups)) {
    const ms = V.perNode.filter((n) => names.includes(n.node)); if (ms.length < 2) continue;
    for (const k of ['triangles', 'vertices', 'primitives']) out[k] -= ms.reduce((a, n) => a + n[k], 0) - Math.max(...ms.map((n) => n[k]));
  }
  return out;
}

// one character folder: <id>.glb + face.json (+ face_atlas.png)
export async function checkCharacter(dir) {
  const id = basename(dir), glb = join(dir, id + '.glb'), fj = join(dir, 'face.json'), out = { id, problems: [], warnings: [] };
  if (!existsSync(glb)) { out.problems.push(`${id}.glb missing`); return out; }
  const info = existsSync(fj) ? JSON.parse(readFileSync(fj, 'utf8')) : null, pet = !!(info && info.kind === 'pet');
  const V = await validateGLB(glb, { bones: pet ? PET_BONE_NAMES : info && info.looks && info.looks.school ? SCHOOL_BONE_NAMES : BONE_NAMES, requiredClips: REQUIRED_CLIPS, face: !!(info && info.face), attachments: info && info.items ? info.items.map((a) => ({ node: a.node, bone: a.bone })) : [] });
  out.kind = pet ? 'pet' : 'person';
  out.problems.push(...V.problems); out.glb = V;
  if (!info) out.warnings.push('no face.json (the client then has no clip table, loops or face)');
  else { const r = checkFaceJson(dir, info, (V.clips || []).map((c) => c.name)); out.problems.push(...r.problems); out.warnings.push(...r.warnings); }
  const r = characterBudgets(dir, V, info); out.problems.push(...r.problems); out.warnings.push(...r.warnings);
  return out;
}

const charDirs = (p) => { const d = resolve(p), id = basename(d); if (existsSync(join(d, id + '.glb'))) return [d];
  return readdirSync(d).sort().map((x) => join(d, x)).filter((x) => statSync(x).isDirectory() && existsSync(join(x, basename(x) + '.glb'))); };

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (!args.length) { console.error('usage: check.mjs <cast dir | character dir> [...]'); process.exit(2); }
  let bad = 0, n = 0;
  for (const a of args) for (const d of charDirs(a)) {
    const r = await checkCharacter(d); n++; const g = r.glb || {};
    const side = Math.max(0, ...(g.textureSizes || []).map((t) => Math.max(t.width || 0, t.height || 0)));
    console.log(`${r.id}${r.kind === 'pet' ? ' (pet)' : ''}: ${r.problems.length ? 'PROBLEMS' : 'ok'}  (${g.joints} joints, ${g.animations} clips, ${g.nodes} nodes, ${g.allTriangles} triangles, ${g.allVertices} verts, ${g.primitives} primitives, pictures up to ${side} px, ${((g.bytes || 0) / 1e6).toFixed(2)} MB)`);
    for (const p of r.problems) console.log('  problem: ' + p); for (const w of r.warnings) console.log('  note: ' + w);
    if (r.problems.length) bad++;
  }
  console.log(`${n} characters checked, ${bad} with problems`); process.exit(bad || !n ? 1 : 0);
}
