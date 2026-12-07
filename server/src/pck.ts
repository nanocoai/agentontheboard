// SPDX-License-Identifier: Apache-2.0
// Godot pack files (.pck) for content packs: read the directory, check that a pack is data only, and write a pack
// (the pack builder keeps only a pack's own files; tests make broken packs).
//
// A content pack is data. Godot's formats can carry code, so the check refuses:
// - anything but a plain pack: an encrypted or split directory, a pack hidden at the end of another file;
// - entries that are encrypted, or that remove or patch a file the app already has (Godot applies those even
//   when a pack is mounted without replacing files);
// - files outside the pack's own folder (packs/<id>/ or packs/private/<id>/), except the imported and converted
//   resources Godot keeps in .godot/imported/ and .godot/exported/, which the pack's own .import and .remap files
//   must point to;
// - paths that are not plain (.., //, backslashes, colons, control characters), and paths and notes that are not
//   plain UTF-8 (Godot ends text at a NUL byte and drops a byte order mark at the start, so what it reads would
//   differ from what was checked);
// - file kinds outside a list of data kinds (no scripts, shaders or native libraries by name, no text resources);
// - import and remap notes beyond the plain shape Godot's export writes (Godot reads them with a parser that can
//   load files and build objects);
// - in binary resources, read whole (gdres.ts): types outside a list of data types, script classes, script
//   values, files used outside the packs folder or loaded by name, absolute node paths, animation method calls
//   and paths out of the scene, and in scenes: node classes outside a list of drawing, light and animation nodes,
//   signal connections, placeholder instances and node paths that leave the scene.
// It also lists the UIDs a pack gives out and the ones it uses from elsewhere: Godot follows a known UID before a
// path, so the client refuses a pack whose UIDs would reach the app's own files.
// The client runs the same check before it mounts a pack (client/app/packs/pack_guard.gd); the server runs it
// before it lists a pack, so an admin sees the problem first. The client also cleans what it loads from a pack
// (client/app/packs/pack_safety.gd).
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { NO_UID, plainUtf8, readResource, uidFromText, walk, type ResourceRead, type Value } from './gdres.ts';

export const PCK_MAGIC = 0x43504447; // "GDPC"
const FLAG_DIR_ENCRYPTED = 1;
const FLAG_REL_FILEBASE = 2;
const FLAG_SPARSE_BUNDLE = 4;

export interface PckEntry { path: string; offset: number; size: number; flags: number }
/** Text without the NUL bytes Godot may leave at its end, when it is plain UTF-8 (null when not). */
const noteText = (b: Buffer): string | null => { let end = b.length; while (end > 0 && b[end - 1] === 0) end--; return plainUtf8(b.subarray(0, end)); };
export interface PckInfo { formatVersion: number; engine: [number, number, number]; flags: number; fileBase: number; entries: PckEntry[] }
export class PckError extends Error {}

/** Where pack bytes come from: a Buffer, or a file read in parts (packs can be large). */
export interface PckSource { size: number; read(pos: number, len: number): Buffer }
export function bufferSource(b: Buffer): PckSource {
  return { size: b.length, read: (pos, len) => b.subarray(pos, Math.min(b.length, pos + len)) };
}
export function withFile<T>(path: string, fn: (src: PckSource) => T): T {
  const fd = openSync(path, 'r');
  try {
    const size = fstatSync(fd).size;
    return fn({
      size,
      read(pos, len) {
        const n = Math.max(0, Math.min(len, size - pos));
        const b = Buffer.alloc(n);
        let got = 0;
        while (got < n) { const r = readSync(fd, b, got, n - got, pos + got); if (r <= 0) break; got += r; }
        return b.subarray(0, got);
      },
    });
  } finally { closeSync(fd); }
}

const MAX_ENTRIES = 200_000;
const MAX_PATH = 4096;

/** Reads a pack's header and directory. Throws PckError when the file is not a plain, readable pack. */
export function readPck(src: PckSource): PckInfo {
  // header: magic, format, engine major, minor, patch, flags, file base; then (formats 3 and 4) the directory's
  // offset; then 16 reserved words. 104 bytes for formats 3 and 4, 96 for format 2.
  if (src.size < 96) throw new PckError('not a Godot pack (too short)');
  const h = src.read(0, 104);
  if (h.readUInt32LE(0) !== PCK_MAGIC) throw new PckError('not a Godot pack (no GDPC header at the start)');
  const formatVersion = h.readUInt32LE(4);
  if (![2, 3, 4].includes(formatVersion)) throw new PckError(`unknown pack format ${formatVersion}`);
  const engine: [number, number, number] = [h.readUInt32LE(8), h.readUInt32LE(12), h.readUInt32LE(16)];
  const flags = h.readUInt32LE(20);
  if (flags & FLAG_DIR_ENCRYPTED) throw new PckError('the pack directory is encrypted');
  if (flags & FLAG_SPARSE_BUNDLE) throw new PckError('the pack is split into separate files (sparse bundle)');
  if (flags & ~FLAG_REL_FILEBASE) throw new PckError(`unknown pack flags ${flags}`);
  const num = (b: Buffer, at: number) => { const v = b.readBigUInt64LE(at); if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new PckError('offset out of range'); return Number(v); };
  const fileBase = num(h, 24);
  // format 2: the directory follows the 16 reserved words; 3 and 4: its offset follows the file base
  const dirAt = formatVersion === 2 ? 24 + 8 + 64 : num(h, 32);
  if (dirAt + 4 > src.size) throw new PckError('the directory is outside the file');
  const count = src.read(dirAt, 4).readUInt32LE(0);
  if (count > MAX_ENTRIES) throw new PckError(`too many files (${count})`);
  // the directory is read in one piece: at most count * (4 + MAX_PATH + 36) bytes, and never past the file
  const dir = src.read(dirAt + 4, src.size - dirAt - 4);
  let p = 0;
  const entries: PckEntry[] = [];
  for (let i = 0; i < count; i++) {
    if (p + 4 > dir.length) throw new PckError('the directory ends early');
    const sl = dir.readUInt32LE(p); p += 4;
    if (sl > MAX_PATH || p + sl + 36 > dir.length) throw new PckError('a directory entry is too long or ends early');
    const raw = dir.subarray(p, p + sl); p += sl;
    let end = raw.length; while (end > 0 && raw[end - 1] === 0) end--;
    const path = plainUtf8(raw.subarray(0, end));
    if (path === null) throw new PckError(`a path in the directory is not plain UTF-8 (entry ${i + 1})`);
    const offset = num(dir, p); const size = num(dir, p + 8); p += 16 + 16;
    const eflags = dir.readUInt32LE(p); p += 4;
    if (fileBase + offset + size > src.size) throw new PckError(`${path}: its data is outside the file`);
    entries.push({ path, offset: fileBase + offset, size, flags: eflags });
  }
  return { formatVersion, engine, flags, fileBase, entries };
}

/** The format string the feed carries for a pack build, e.g. godot-pck/4.7. */
export const pckFormat = (info: PckInfo): string => `godot-pck/${info.engine[0]}.${info.engine[1]}`;

// ---- what a content pack may hold ----

/** File kinds a pack may hold in its own folder: its manifest and notes, and binary resources kept as they are. */
export const OWN_KINDS = new Set(['json', 'txt', 'md', 'import', 'remap', 'res', 'scn', 'occ', 'lmbake', 'mesh', 'material', 'anim']);
/** What Godot's importers write to .godot/imported/: textures and binary resources. */
export const IMPORTED_KINDS = new Set(['ctex', 'ctexarray', 'ccube', 'ccubearray', 'ctex3d', 'scn', 'res', 'mesh']);
/** Text resources converted to binary at export (.godot/exported/<n>/). */
export const EXPORTED_KINDS = new Set(['res', 'scn']);
const TEXTURE_KINDS = new Set(['ctex', 'ctexarray', 'ccube', 'ccubearray', 'ctex3d']);
const RESOURCE_KINDS = new Set(['res', 'scn', 'occ', 'lmbake', 'mesh', 'material', 'anim']);
/** Resource types that carry code: scripts of any language, shaders, native extensions. */
export const CODE_TYPE = /script|shader|gdextension|nativeextension/i;
const CODE_PATH = /\.(gd|gdc|gde|cs|gdextension|gdnlib|gdns|gdshader|gdshaderinc|shader|so|dylib|dll|framework|wasm|jar|aar|dex|exe|py|js)$/i;

/** Node classes a pack scene may hold: drawing, lights and baked lighting, skeletons and animation players. */
export const NODE_CLASSES = new Set(['Node', 'Node3D', 'Marker3D', 'MeshInstance3D', 'MultiMeshInstance3D', 'Sprite3D',
  'Skeleton3D', 'BoneAttachment3D', 'AnimationPlayer', 'OmniLight3D', 'SpotLight3D', 'DirectionalLight3D', 'LightmapGI',
  'LightmapProbe', 'ReflectionProbe', 'VoxelGI', 'OccluderInstance3D', 'Decal', 'FogVolume', 'GPUParticles3D', 'CPUParticles3D']);
/** Resource types a pack may store: scenes, meshes, materials, animations, textures and baked lighting. */
export const RESOURCE_TYPES = new Set(['PackedScene', 'ArrayMesh', 'BoxMesh', 'CapsuleMesh', 'CylinderMesh', 'PlaneMesh',
  'PrismMesh', 'QuadMesh', 'SphereMesh', 'TorusMesh', 'PointMesh', 'MultiMesh', 'Skin', 'StandardMaterial3D', 'ORMMaterial3D',
  'ParticleProcessMaterial', 'FogMaterial', 'Animation', 'AnimationLibrary', 'ArrayOccluder3D', 'BoxOccluder3D',
  'QuadOccluder3D', 'SphereOccluder3D', 'PolygonOccluder3D', 'LightmapGIData', 'VoxelGIData', 'Image', 'ImageTexture',
  'ImageTexture3D', 'PortableCompressedTexture2D', 'Texture2DArray', 'Gradient', 'GradientTexture1D', 'GradientTexture2D',
  'Curve', 'CurveTexture', 'CurveXYZTexture']);
/** What a pack's import notes may say a file is. */
export const IMPORT_TYPES = new Set(['PackedScene', 'CompressedTexture2D', 'CompressedTexture2DArray', 'CompressedTexture3D',
  'CompressedCubemap', 'CompressedCubemapArray', 'ArrayMesh', 'Animation', 'AnimationLibrary']);

const kindOf = (path: string) => { const m = /\.([A-Za-z0-9]+)$/.exec(path); return m ? m[1].toLowerCase() : ''; };

/** Normalizes a pack path (drops res://) or returns null when it is not a plain relative path. */
export function plainPath(path: string): string | null {
  const p = path.startsWith('res://') ? path.slice(6) : path;
  if (!p || p.startsWith('/') || /[\\:\x00-\x1f\x7f]/.test(p)) return null;
  const segs = p.split('/');
  if (segs.some((s) => s === '' || s === '.' || s === '..')) return null;
  return p;
}

/** The pack's own folder inside a pack file, by its id: packs/<id>/ or packs/private/<id>/ (null when invalid). */
export function ownFolders(packId: string): string[] {
  return /^[a-z0-9][a-z0-9_-]*$/.test(packId) ? [`packs/${packId}/`, `packs/private/${packId}/`] : [];
}

export interface PckCheck {
  info?: PckInfo;
  problems: string[];
  files: number;
  ownFolder?: string;
  /** UIDs the pack gives its own files (its import notes, its resources' headers). */
  ownUids: bigint[];
  /**
   * UIDs the pack's resources use that it does not give out itself: stale ones from an old import, or ones that
   * would reach the app's own files. Godot uses a known UID before the path, so the client refuses the pack when
   * one of these is known to it, and when one of ownUids already names a file outside the pack.
   */
  foreignUids: bigint[];
}

/** Checks that a pack file holds only pack `packId`'s data. problems is empty when the pack may be mounted. */
export function checkPck(src: PckSource, packId: string): PckCheck {
  const problems: string[] = [];
  let info: PckInfo;
  try { info = readPck(src); } catch (e) { return { problems: [(e as Error).message], files: 0, ownUids: [], foreignUids: [] }; }
  const folders = ownFolders(packId);
  if (!folders.length) return { info, problems: [`invalid pack id ${packId}`], files: info.entries.length, ownUids: [], foreignUids: [] };
  const byPath = new Map<string, PckEntry>();
  let ownFolder: string | undefined;
  for (const e of info.entries) {
    const p = plainPath(e.path);
    if (p === null) { problems.push(`${JSON.stringify(e.path)}: not a plain path`); continue; }
    if (byPath.has(p)) { problems.push(`${p}: listed twice`); continue; }
    byPath.set(p, e);
    if (e.flags !== 0) problems.push(`${p}: encrypted, removal or patch entries are not accepted (flags ${e.flags})`);
    if (CODE_PATH.test(p)) { problems.push(`${p}: code is not accepted in a pack`); continue; }
    const kind = kindOf(p);
    const own = folders.find((f) => p.startsWith(f));
    if (own) {
      if (ownFolder && own !== ownFolder) problems.push(`${p}: a pack uses one folder (${ownFolder})`);
      ownFolder ??= own;
      if (!OWN_KINDS.has(kind)) problems.push(`${p}: .${kind} files are not accepted in a pack`);
    } else if (/^\.godot\/imported\/[^/]+$/.test(p)) {
      if (!IMPORTED_KINDS.has(kind)) problems.push(`${p}: .${kind} is not an imported resource kind`);
    } else if (/^\.godot\/exported\/[0-9]+\/[^/]+$/.test(p)) {
      if (!EXPORTED_KINDS.has(kind)) problems.push(`${p}: .${kind} is not a converted resource kind`);
    } else {
      problems.push(`${p}: outside the pack's folder (packs/${packId}/)`);
    }
  }
  if (!ownFolder) problems.push(`no files in packs/${packId}/`);
  else if (!byPath.has(`${ownFolder}pack.json`)) problems.push(`${ownFolder}pack.json is missing`);
  // Godot reads import and remap notes with its full value parser, which can load other files and build objects:
  // a note must keep to the plain shape Godot's export writes, and point at this pack's imported or converted files
  const pointedAt = new Set<string>(), ownUids = new Set<bigint>();
  for (const [p, e] of byPath) {
    const kind = kindOf(p);
    if (kind !== 'import' && kind !== 'remap') continue;
    const text = noteText(src.read(e.offset, e.size));
    if (text === null) { problems.push(`${p}: not plain UTF-8 text`); continue; }
    const note = readNote(text);
    if (note.problem) { problems.push(`${p}: ${note.problem}`); continue; }
    for (const [key, value] of note.assigns) {
      // a string as it reads, any other value as it is written
      const shown = typeof value === 'string' ? value : note.raws.get(key);
      if (key === 'path' || key.startsWith('path.')) {
        const target = typeof value === 'string' ? plainPath(value) : null;
        if (target === null || !/^\.godot\/(imported|exported)\//.test(target)) problems.push(`${p}: points outside the pack (${shown})`);
        else if (!byPath.has(target)) problems.push(`${p}: points at ${target}, which the pack does not hold`);
        else pointedAt.add(target);
      } else if (kind === 'remap') {
        problems.push(`${p}: a remap note holds only a path (not ${key})`);
      } else if (key === 'type') {
        if (typeof value === 'string' && CODE_TYPE.test(value)) problems.push(`${p}: type ${shown} carries code`);
        else if (typeof value !== 'string' || !IMPORT_TYPES.has(value)) problems.push(`${p}: type ${shown} is not a kind of file packs may import`);
      } else if (key === 'uid') {
        const uid = typeof value === 'string' ? uidFromText(value) : NO_UID;
        if (uid === NO_UID) problems.push(`${p}: uid ${shown} is not a UID`);
        else ownUids.add(uid);
      }
    }
  }
  for (const p of byPath.keys()) if (/^\.godot\/(imported|exported)\//.test(p) && !pointedAt.has(p)) problems.push(`${p}: no import or remap note of the pack points at it`);
  // textures carry Godot's texture header; resources are read whole, every stored value included
  const used: bigint[] = [];
  for (const [p, e] of byPath) {
    const kind = kindOf(p);
    if (TEXTURE_KINDS.has(kind)) {
      if (src.read(e.offset, Math.min(4, e.size)).toString('latin1', 0, 3) !== 'GST') problems.push(`${p}: not a Godot texture`);
      continue;
    }
    if (!RESOURCE_KINDS.has(kind)) continue;
    let r: ResourceRead;
    try { r = readResource(Buffer.from(src.read(e.offset, e.size))); } catch (err) { problems.push(`${p}: ${(err as Error).message}`); continue; }
    if (r.uid !== NO_UID) ownUids.add(r.uid);
    for (const x of r.ext) if (x.uid !== NO_UID) used.push(x.uid);
    problems.push(...resourceProblems(r, p));
  }
  const foreignUids = [...new Set(used.filter((u) => !ownUids.has(u)))];
  return { info, problems, files: byPath.size, ownFolder, ownUids: [...ownUids], foreignUids };
}

// ---- notes ----

/**
 * Reads an import or remap note in the plain shape Godot's export writes: a [remap] section with key = value
 * lines, where a value is a string, a number, true, false, null, or a list or dictionary of those. Anything else
 * (Resource(...), Object(...), other constructors, other sections) is a problem: Godot's own parser would act on it.
 * `raws` holds each value as written. Text in messages is cut by characters, not UTF-16 units, as the client cuts it.
 */
export function readNote(text: string): { problem: string | null; assigns: Map<string, unknown>; raws: Map<string, string> } {
  const s = text.replace(/\0+$/, '');
  const assigns = new Map<string, unknown>(), raws = new Map<string, string>();
  let p = 0, inRemap = false;
  const fail = (m: string): never => { throw new Error(m); };
  const head = (n: number) => JSON.stringify(Array.from(s.slice(p, p + 2 * n)).slice(0, n).join(''));
  const spaces = (lines: boolean) => { while (p < s.length && (s[p] === ' ' || s[p] === '\t' || s[p] === '\r' || (lines && s[p] === '\n'))) p++; };
  const str = (): string => {
    p++;
    let out = '';
    for (;;) {
      if (p >= s.length) fail('a string that does not end');
      const c = s[p];
      if (c === '"') { p++; return out; }
      if (c === '\\') { const n = s[p + 1]; if (n !== '"' && n !== '\\') fail('an escape it does not accept'); out += n; p += 2; continue; }
      if (c < ' ') fail('a control character in a string');
      out += c; p++;
    }
  };
  const value = (depth: number): unknown => {
    if (depth > 8) fail('values nested too deep');
    spaces(depth > 0);
    const c = s[p];
    if (c === '"') return str();
    if (c === '{' || c === '[') {
      const dict = c === '{', close = dict ? '}' : ']', out: Record<string, unknown> | unknown[] = dict ? {} : [];
      p++;
      for (;;) {
        spaces(true);
        if (s[p] === close) { p++; return out; }
        if (dict) {
          if (s[p] !== '"') fail('a dictionary key that is not a string');
          const k = str();
          spaces(true);
          if (s[p] !== ':') fail('a dictionary entry without ":"');
          p++;
          (out as Record<string, unknown>)[k] = value(depth + 1);
        } else (out as unknown[]).push(value(depth + 1));
        spaces(true);
        if (s[p] === ',') { p++; continue; }
        if (s[p] !== close) fail(dict ? 'a dictionary that does not end' : 'a list that does not end');
      }
    }
    const m = /^(?:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)(?![A-Za-z0-9_(])/.exec(s.slice(p, p + 40));
    if (!m) return fail(`a value it does not accept (${head(24)})`);
    p += m[0].length;
    return m[0] === 'true' ? true : m[0] === 'false' ? false : m[0] === 'null' ? null : Number(m[0]);
  };
  try {
    for (;;) {
      spaces(true);
      if (p >= s.length) break;
      if (s[p] === '[') {
        if (!s.startsWith('[remap]', p)) fail('a section other than [remap]');
        if (inRemap) fail('[remap] twice');
        inRemap = true; p += 7; continue;
      }
      const m = /^([A-Za-z_][A-Za-z0-9_.]*)[ \t]*=/.exec(s.slice(p, p + 80));
      if (!m) fail(`a line it does not accept (${head(24)})`);
      if (!inRemap) fail('a value before [remap]');
      if (assigns.has(m![1])) fail(`${m![1]} twice`);
      p += m![0].length;
      spaces(false);
      const start = p;
      assigns.set(m![1], value(0));
      raws.set(m![1], s.slice(start, p));
      spaces(false);
      if (p < s.length && s[p] !== '\n') fail('more after a value on its line');
    }
  } catch (e) { return { problem: (e as Error).message, assigns, raws }; }
  if (!inRemap) return { problem: 'no [remap] section', assigns, raws };
  return { problem: null, assigns, raws };
}

// ---- resources ----

export { unpackRscc } from './gdres.ts';

// SceneState's packed node data (scene/resources/packed_scene.h)
const FLAG_ID_IS_PATH = 1 << 30, TYPE_INSTANTIATED = 0x7fffffff, FLAG_INSTANCE_IS_PLACEHOLDER = 1 << 30;
const FLAG_PROP_NAME_MASK = (1 << 30) - 1, FLAG_MASK = (1 << 24) - 1;

const pathText = (v: Extract<Value, { k: 'path' }>) => `${v.absolute ? '/' : ''}${v.names.join('/')}${v.subnames.length ? ':' + v.subnames.join(':') : ''}`;
/** Whether a node path, followed from a node `depth` levels below its scene's root, leaves the scene. */
const leavesScene = (v: Extract<Value, { k: 'path' }>, depth: number) => {
  if (v.absolute) return true;
  let d = depth;
  for (const n of v.names) { if (n === '..') d--; else if (n !== '.') d++; if (d < 0) return true; }
  return false;
};

/** What a binary resource holds that a pack may not: code, loads outside the pack, signal hooks, method calls. */
export function resourceProblems(r: ResourceRead, at: string): string[] {
  const P = new Set<string>();
  const type = (t: string) => {
    if (CODE_TYPE.test(t)) P.add(`${at}: holds a resource of type ${t}, which carries code`);
    else if (!RESOURCE_TYPES.has(t)) P.add(`${at}: holds a resource of type ${t}, which packs may not hold`);
  };
  if (r.scriptClass) P.add(`${at}: a script class (${r.scriptClass})`);
  if (r.importMetadataOffset !== 0n) P.add(`${at}: import settings inside the resource`);
  type(r.type);
  for (const x of r.ext) {
    if (CODE_TYPE.test(x.type)) P.add(`${at}: uses a ${x.type}`);
    const q = x.path.startsWith('res://') ? plainPath(x.path) : null;
    if (q === null || !q.startsWith('packs/')) P.add(`${at}: uses ${x.path}, which is not in a pack`);
    else if (CODE_PATH.test(q)) P.add(`${at}: uses code (${x.path})`);
  }
  for (const ir of r.resources) {
    type(ir.type);
    for (const [name, v] of ir.props) {
      if (name === 'script' && v.k !== 'nil') P.add(`${at}: a script set on a resource of type ${ir.type}`);
      for (const x of walk(v)) {
        if (x.k === 'obj' && x.kind === 'inline') P.add(`${at}: loads ${x.path} by name`);
        else if (x.k === 'obj' && x.kind === 'ext' && x.index >= r.ext.length) P.add(`${at}: uses an external resource it does not list`);
        else if (x.k === 'obj' && x.kind === 'internal' && x.index >= r.resources.length) P.add(`${at}: uses an internal resource it does not hold`);
        else if (x.k === 'path' && x.absolute) P.add(`${at}: an absolute node path (${pathText(x)})`);
      }
      if (ir.type === 'Animation') {
        const m = /^tracks\/\d+\/(type|path)$/.exec(name);
        if (m && m[1] === 'type' && v.k === 'str' && v.v === 'method') P.add(`${at}: an animation that calls methods`);
        if (m && m[1] === 'path' && v.k === 'path' && v.names.includes('..')) P.add(`${at}: an animation that reaches outside its scene (${pathText(v)})`);
      }
      if (ir.type === 'PackedScene' && name === '_bundled') for (const q of sceneProblems(v, at)) P.add(q);
    }
  }
  return [...P];
}

/** A scene's packed nodes: classes from NODE_CLASSES, no scripts, no signal connections, no paths out of the scene. */
function sceneProblems(v: Value, at: string): string[] {
  if (v.k !== 'dict') return [`${at}: scene data that is not a dictionary`];
  const get = (key: string) => { const e = v.v.find(([k]) => k.k === 'str' && k.v === key); return e ? e[1] : undefined; };
  const names = get('names'), variants = get('variants'), nodes = get('nodes'), count = get('node_count'), conns = get('conn_count'), np = get('node_paths');
  if (names?.k !== 'strs' || variants?.k !== 'arr' || nodes?.k !== 'ints' || count?.k !== 'int') return [`${at}: scene data that is not complete`];
  const P: string[] = [];
  if (conns && conns.k === 'int' && conns.v !== 0) P.push(`${at}: signal connections`);
  const paths = np && np.k === 'arr' ? np.v : [];
  for (const x of paths) if (x.k === 'path' && (x.absolute || x.names.includes('..'))) P.push(`${at}: a node path out of the scene (${pathText(x)})`);
  const N = names.v, V = variants.v, D = nodes.v, depth: number[] = [];
  let i = 0;
  const next = () => { if (i >= D.length) throw new Error('scene node data ends early'); return D[i++]; };
  try {
    if (count.v < 0 || count.v > D.length) throw new Error('scene node count out of range');
    for (let n = 0; n < count.v; n++) {
      const parent = next(); next(); const type = next(); next(); const instance = next(); const pc = next();
      let d: number;
      if (parent === -1) d = 0;
      else if (parent & FLAG_ID_IS_PATH) { const x = paths[parent & FLAG_MASK]; if (!x || x.k !== 'path') throw new Error('scene parent path out of range'); d = x.names.length + 1; }
      else if (parent >= 0 && parent < n) d = depth[parent] + 1;
      else throw new Error('scene parent out of range');
      depth.push(d);
      if (type !== TYPE_INSTANTIATED) {
        if (type < 0 || type >= N.length) throw new Error('scene node type out of range');
        const cls = N[type];
        if (!NODE_CLASSES.has(cls)) P.push(`${at}: holds a node of class ${cls} (packs hold drawing, light and animation nodes only)`);
        if (cls === 'AnimationPlayer' && d === 0) P.push(`${at}: an animation player at the scene's root (its animations would reach outside)`);
      }
      if (instance !== -1) {
        if (instance & FLAG_INSTANCE_IS_PLACEHOLDER) P.push(`${at}: a placeholder instance (it loads a scene later, by name)`);
        else if (instance < 0 || instance >= V.length) throw new Error('scene instance out of range');
      }
      if (pc < 0 || pc * 2 > D.length - i) throw new Error('scene property count out of range');
      for (let j = 0; j < pc; j++) {
        const nameIdx = next() & FLAG_PROP_NAME_MASK, valueIdx = next();
        if (nameIdx >= N.length || valueIdx < 0 || valueIdx >= V.length) throw new Error('scene property out of range');
        const name = N[nameIdx], value = V[valueIdx];
        if (name === 'script' && value.k !== 'nil') P.push(`${at}: a script set on a node`);
        if (name === 'root_node') P.push(`${at}: an animation player with its own root (its animations could reach outside)`);
        for (const x of walk(value)) if (x.k === 'path' && leavesScene(x, d)) P.push(`${at}: a node path out of the scene (${pathText(x)})`);
      }
      const gc = next();
      if (gc < 0 || gc > D.length - i) throw new Error('scene group count out of range');
      i += gc;
    }
  } catch (e) { P.push(`${at}: ${(e as Error).message}`); }
  return P;
}

// ---- writing ----

/**
 * The pack builder's last step: a new pack file with only pack `packId`'s own folder and the imported and
 * converted resources its notes point at. Godot's export also writes its bookkeeping files (project.binary, the
 * class and UID caches, the app icon); a content pack does not need them, so they are left out.
 */
export function keepOwnFiles(src: PckSource, packId: string): { pck: Buffer; dropped: string[] } {
  const info = readPck(src);
  const folders = ownFolders(packId);
  const own = info.entries.filter((e) => { const p = plainPath(e.path); return p !== null && folders.some((f) => p.startsWith(f)); });
  const keep = new Set(own.map((e) => plainPath(e.path)!));
  for (const e of own) {
    if (!/\.(import|remap)$/.test(e.path)) continue;
    for (const m of src.read(e.offset, e.size).toString('utf8').matchAll(/^\s*path(?:\.[A-Za-z0-9_]+)?\s*=\s*"([^"]*)"/gm)) {
      const t = plainPath(m[1]);
      if (t) keep.add(t);
    }
  }
  const files: Array<{ path: string; data: Buffer }> = [];
  const dropped: string[] = [];
  for (const e of info.entries) {
    const p = plainPath(e.path);
    if (p !== null && keep.has(p)) files.push({ path: p, data: Buffer.from(src.read(e.offset, e.size)) });
    else dropped.push(e.path);
  }
  return { pck: writePck(files, info.engine), dropped };
}

/** Writes a format-4 pack (Godot 4.4+) with the given files, 16-byte aligned like Godot's own packs. */
export function writePck(files: Array<{ path: string; data: Buffer; flags?: number; rawPath?: Buffer }>, engine: [number, number, number] = [4, 7, 2], formatVersion = 4): Buffer {
  const align = (n: number, a = 16) => (n + a - 1) & ~(a - 1);
  const header = Buffer.alloc(104);
  header.writeUInt32LE(PCK_MAGIC, 0);
  header.writeUInt32LE(formatVersion, 4);
  header.writeUInt32LE(engine[0], 8); header.writeUInt32LE(engine[1], 12); header.writeUInt32LE(engine[2], 16);
  header.writeUInt32LE(FLAG_REL_FILEBASE, 20);
  const fileBase = align(header.length);
  const parts: Buffer[] = [header, Buffer.alloc(fileBase - header.length)];
  let pos = fileBase;
  const placed: Array<{ name: Buffer; ofs: number; size: number; md5: Buffer; flags: number }> = [];
  for (const f of files) {
    // rawPath: the path's bytes as given (tests write paths that are not plain UTF-8)
    placed.push({ name: f.rawPath ?? Buffer.from(f.path, 'utf8'), ofs: pos - fileBase, size: f.data.length, md5: createHash('md5').update(f.data).digest(), flags: f.flags ?? 0 });
    parts.push(f.data);
    const pad = align(pos + f.data.length) - (pos + f.data.length);
    parts.push(Buffer.alloc(pad));
    pos += f.data.length + pad;
  }
  const dirAt = pos;
  const dir: Buffer[] = [];
  const n = Buffer.alloc(4); n.writeUInt32LE(placed.length, 0); dir.push(n);
  for (const e of placed) {
    const name = e.name;
    const padded = align(name.length, 4);
    const rec = Buffer.alloc(4 + padded + 8 + 8 + 16 + 4);
    rec.writeUInt32LE(padded, 0);
    name.copy(rec, 4);
    rec.writeBigUInt64LE(BigInt(e.ofs), 4 + padded);
    rec.writeBigUInt64LE(BigInt(e.size), 12 + padded);
    e.md5.copy(rec, 20 + padded);
    rec.writeUInt32LE(e.flags, 36 + padded);
    dir.push(rec);
  }
  header.writeBigUInt64LE(BigInt(fileBase), 24);
  header.writeBigUInt64LE(BigInt(dirAt), 32);
  return Buffer.concat([...parts, ...dir]);
}
