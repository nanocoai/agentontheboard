// SPDX-License-Identifier: Apache-2.0
// Made-up content packs for the data-only check: a writer for Godot binary resources (the inverse of gdres.ts) and
// one small pack per rule, good ones and ones the check must refuse. The server's tests and the client's
// (client/tests/test_pack_guard.gd) both check every case, so the TypeScript check and its GDScript copy agree.
//   node test/pack-fixtures.ts --write    writes spec/v0/pack-checks/<case>.pck and cases.json (what the check says)
import { deflateSync, zstdCompressSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bufferSource, checkPck, writePck } from '../src/pck.ts';

// ---- values ----
export type FV =
  | { nil: true } | { bool: boolean } | { int: number } | { num: number } | { str: string } | { name: string }
  | { path: string } | { tpath: string } | { ext: number } | { sub: number } | { inline: [string, string] } | { empty: true }
  | { dict: Array<[FV, FV]> } | { arr: FV[] } | { ints: number[] } | { strs: string[] } | { bytes: number }
  | { tag: number };

const u16 = (v: number) => { const b = Buffer.alloc(2); b.writeUInt16LE(v, 0); return b; };
const u32 = (v: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0, 0); return b; };
const i32 = (v: number) => { const b = Buffer.alloc(4); b.writeInt32LE(v, 0); return b; };
const u64 = (v: bigint) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt.asUintN(64, v), 0); return b; };
const ustr = (s: string) => { const d = Buffer.from(s + '\0', 'utf8'); return Buffer.concat([u32(d.length), d]); };
const inlineName = (s: string) => { const d = Buffer.from(s, 'utf8'); return Buffer.concat([u32(0x80000000 | d.length), d]); };

interface Ctx { sidx: (s: string) => number; real: 4 | 8 }
const real = (n: number, c: Ctx) => { const b = Buffer.alloc(c.real); if (c.real === 8) b.writeDoubleLE(n, 0); else b.writeFloatLE(n, 0); return b; };

function value(v: FV, c: Ctx): Buffer {
  if ('nil' in v) return u32(1);
  if ('bool' in v) return Buffer.concat([u32(2), u32(v.bool ? 1 : 0)]);
  if ('int' in v) return Buffer.concat([u32(3), i32(v.int)]);
  if ('num' in v) return Buffer.concat([u32(4), real(v.num, c)]);
  if ('str' in v) return Buffer.concat([u32(5), ustr(v.str)]);
  if ('name' in v) return Buffer.concat([u32(44), ustr(v.name)]);
  if ('path' in v || 'tpath' in v) {
    // "a/b:c" or "/root/a"; names and subnames inline (path) or as string-table indexes (tpath, as Godot's saver does)
    const text = 'path' in v ? v.path : v.tpath, name = 'path' in v ? inlineName : (x: string) => u32(c.sidx(x));
    const absolute = text.startsWith('/');
    const [main, ...subs] = (absolute ? text.slice(1) : text).split(':');
    const names = main ? main.split('/') : [];
    return Buffer.concat([u32(22), u16(names.length), u16(subs.length | (absolute ? 0x8000 : 0)), ...names.map(name), ...subs.map(name)]);
  }
  if ('empty' in v) return Buffer.concat([u32(24), u32(0)]);
  if ('sub' in v) return Buffer.concat([u32(24), u32(2), u32(v.sub)]);
  if ('ext' in v) return Buffer.concat([u32(24), u32(3), u32(v.ext)]);
  if ('inline' in v) return Buffer.concat([u32(24), u32(1), ustr(v.inline[0]), ustr(v.inline[1])]);
  if ('dict' in v) return Buffer.concat([u32(26), u32(v.dict.length), ...v.dict.flatMap(([a, b]) => [value(a, c), value(b, c)])]);
  if ('arr' in v) return Buffer.concat([u32(30), u32(v.arr.length), ...v.arr.map((x) => value(x, c))]);
  if ('ints' in v) return Buffer.concat([u32(32), u32(v.ints.length), ...v.ints.map(i32)]);
  if ('strs' in v) return Buffer.concat([u32(34), u32(v.strs.length), ...v.strs.map(ustr)]);
  if ('bytes' in v) { const n = v.bytes; return Buffer.concat([u32(31), u32(n), Buffer.alloc(n, 7), Buffer.alloc((4 - (n % 4)) % 4)]); }
  return u32(v.tag);
}

// ---- resources ----
export interface FakeResource {
  type: string;
  uid?: bigint;
  scriptClass?: string;
  importMetadata?: bigint;
  bigEndian?: boolean;
  /** 64-bit reals (flag 4). */
  real64?: boolean;
  ext?: Array<{ type: string; path: string; uid?: bigint }>;
  /** The resources inside; the last one is the main one (its type should equal `type`). */
  resources: Array<{ type: string; props?: Array<[string, FV]> }>;
  /** RSCC with this mode (1 deflate, 2 zstd, 0 FastLZ) instead of a plain RSRC file. */
  compress?: 0 | 1 | 2;
  /** Cut the file to this many bytes. */
  cut?: number;
}

/** A Godot 4 binary resource file, laid out as ResourceFormatSaverBinary writes it. */
export function fakeResource(r: FakeResource): Buffer {
  const strings: string[] = [];
  const sidx = (s: string) => { let i = strings.indexOf(s); if (i < 0) { i = strings.length; strings.push(s); } return i; };
  const ctx: Ctx = { sidx, real: r.real64 ? 8 : 4 };
  const bodies = r.resources.map((res) => Buffer.concat([ustr(res.type), u32((res.props ?? []).length),
    ...(res.props ?? []).flatMap(([n, v]) => [u32(sidx(n)), value(v, ctx)])]));
  const flags = 1 | 2 | (r.real64 ? 4 : 0) | (r.scriptClass ? 8 : 0);
  const head = Buffer.concat([u32(r.bigEndian ? 1 : 0), u32(0), u32(4), u32(7), u32(6), ustr(r.type), u64(r.importMetadata ?? 0n), u32(flags),
    u64(r.uid ?? -1n), ...(r.scriptClass ? [ustr(r.scriptClass)] : []), ...Array.from({ length: 11 }, () => u32(0)),
    u32(strings.length), ...strings.map(ustr),
    u32((r.ext ?? []).length), ...(r.ext ?? []).flatMap((e) => [ustr(e.type), ustr(e.path), u64(e.uid ?? -1n)])]);
  const shift = r.compress === undefined ? 4 : 0;
  const names = r.resources.map((_, i) => (i === r.resources.length - 1 ? '' : `local://${i + 1}`));
  const tableLen = 4 + names.reduce((n, s) => n + ustr(s).length + 8, 0);
  let at = shift + head.length + tableLen;
  const offsets = bodies.map((b) => { const o = at; at += b.length; return o; });
  let body = Buffer.concat([head, u32(names.length), ...names.flatMap((s, i) => [ustr(s), u64(BigInt(offsets[i]))]), ...bodies]);
  if (r.compress === undefined) {
    const out = Buffer.concat([Buffer.from('RSRC'), body]);
    return r.cut ? out.subarray(0, r.cut) : out;
  }
  const block = 4096, count = Math.floor(body.length / block) + 1;
  const pack = (b: Buffer) => (r.compress === 2 ? zstdCompressSync(b) : r.compress === 1 ? deflateSync(b, { level: 0 }) : b);
  const blocks = Array.from({ length: count }, (_, i) => pack(body.subarray(i * block, Math.min(body.length, (i + 1) * block))));
  body = Buffer.concat([Buffer.from('RSCC'), u32(r.compress), u32(block), u32(body.length), ...blocks.map((b) => u32(b.length)), ...blocks]);
  return r.cut ? body.subarray(0, r.cut) : body;
}

export interface FakeNode { type: string | null; parent: number; name: string; props?: Array<[string, FV]>; instance?: number }

/** A PackedScene's _bundled dictionary (SceneState::get_bundled_scene) for these nodes. */
export function bundled(nodes: FakeNode[], opts: { connections?: number; nodePaths?: string[]; variants?: FV[] } = {}): FV {
  const names: string[] = [], variants: FV[] = [...(opts.variants ?? [])], data: number[] = [];
  const nidx = (s: string) => { let i = names.indexOf(s); if (i < 0) { i = names.length; names.push(s); } return i; };
  for (const n of nodes) {
    data.push(n.parent, n.parent === -1 ? -1 : 0, n.type === null ? 0x7fffffff : nidx(n.type), nidx(n.name), n.instance ?? -1, (n.props ?? []).length);
    for (const [k, v] of n.props ?? []) { data.push(nidx(k), variants.length); variants.push(v); }
    data.push(0);
  }
  const conns: number[] = [];
  for (let i = 0; i < (opts.connections ?? 0); i++) conns.push(0, 0, nidx('ready'), nidx('queue_free'), 2, 0, 0);
  const s = (k: string): FV => ({ str: k });
  return { dict: [[s('names'), { strs: names }], [s('variants'), { arr: variants }], [s('node_count'), { int: nodes.length }], [s('nodes'), { ints: data }],
    [s('conn_count'), { int: opts.connections ?? 0 }], [s('conns'), { ints: conns }], [s('node_paths'), { arr: (opts.nodePaths ?? []).map((p) => ({ path: p })) }],
    [s('editable_instances'), { arr: [] }], [s('version'), { int: 3 }]] };
}
export const scene = (nodes: FakeNode[], opts?: Parameters<typeof bundled>[1], extra: Partial<FakeResource> = {}): FakeResource =>
  ({ type: 'PackedScene', ...extra, resources: [...(extra.resources ?? []), { type: 'PackedScene', props: [['_bundled', bundled(nodes, opts)]] }] });

// ---- packs ----
export type PackFile = { path: string; data: Buffer; flags?: number; rawPath?: Buffer };
const OWN = 'packs/hats/', own = OWN;
const UID_CAP = 0x0123456789abcdefn, UID_TEX = 0x0fedcba987654321n;
/** Godot's UID text (base 34, letters first) for a number: the inverse of gdres.ts uidFromText. */
export function uidText(v: bigint): string {
  let s = '';
  do { const c = Number(v % 34n); s = (c < 25 ? String.fromCharCode(97 + c) : String.fromCharCode(48 + c - 25)) + s; v /= 34n; } while (v > 0n);
  return 'uid://' + s;
}
export const importNote = (target: string, type: string, uid: bigint, more = '') =>
  Buffer.from(`[remap]\n\nimporter="scene"\nimporter_version=1\ntype="${type}"\nuid="${uidText(uid)}"\npath="res://${target}"\n${more}`);
const texNote = (target: string, uid: bigint) => Buffer.from(`[remap]\n\nimporter="texture"\ntype="CompressedTexture2D"\nuid="${uidText(uid)}"\npath="res://${target}"\nmetadata={\n"vram_texture": false\n}\ngenerator_parameters={\n"md5": "0b86916f136afd7e9a41dad675d55cd9"\n}\n\0`);
const tex = () => Buffer.concat([Buffer.from('GST2'), u32(1), u32(64), u32(32), Buffer.alloc(32)]);

/** A character the way the GLB importer leaves it: root, skeleton, mesh, animation player and a clip. */
export function capScene(extra: { nodes?: FakeNode[]; animProps?: Array<[string, FV]>; meshProps?: Array<[string, FV]>; compress?: 0 | 1 | 2; folder?: string } = {}): FakeResource {
  const own = extra.folder ?? OWN;
  return scene([
    { type: 'Node3D', parent: -1, name: 'cap' },
    { type: 'Skeleton3D', parent: 0, name: 'Skeleton3D' },
    { type: 'MeshInstance3D', parent: 1, name: 'body', props: [['mesh', { sub: 1 }], ['skeleton', { path: '..' }], ...(extra.meshProps ?? [])] },
    { type: 'AnimationPlayer', parent: 0, name: 'AnimationPlayer', props: [['libraries', { dict: [[{ name: '' }, { sub: 3 }]] }]] },
    ...(extra.nodes ?? []),
  ], {}, {
    uid: UID_CAP, compress: extra.compress ?? 2,
    ext: [{ type: 'Texture2D', path: `res://${own}cap/cap.png`, uid: UID_TEX }],
    resources: [
      { type: 'StandardMaterial3D', props: [['albedo_texture', { ext: 0 }], ['script', { nil: true }]] },
      { type: 'ArrayMesh', props: [['_surfaces', { arr: [{ dict: [[{ str: 'material' }, { sub: 0 }], [{ str: 'vertex_data' }, { bytes: 24 }]] }] }]] },
      { type: 'Animation', props: [['resource_name', { str: 'idle' }], ['tracks/0/type', { str: 'rotation_3d' }], ['tracks/0/path', { path: 'Skeleton3D:Hips' }],
        ['tracks/0/keys', { bytes: 16 }], ...(extra.animProps ?? [])] },
      { type: 'AnimationLibrary', props: [['_data', { dict: [[{ name: 'idle' }, { sub: 2 }]] }]] },
    ],
  });
}

/** A good pack: a character (imported scene and texture) and a floor (converted scene, baked lighting, occluder). */
export function goodPack(own = OWN): PackFile[] {
  return [
    { path: `${own}pack.json`, data: Buffer.from('{"spec":"agent-office-pack/0.1","id":"hats","version":"1.0.0"}') },
    { path: `${own}NOTICE.md`, data: Buffer.from('# Hats\nMade up for tests.\n') },
    { path: `${own}cap/cap.glb.import`, data: importNote('.godot/imported/cap.glb-1.scn', 'PackedScene', UID_CAP) },
    { path: '.godot/imported/cap.glb-1.scn', data: fakeResource(capScene({ folder: own })) },
    { path: `${own}cap/cap.png.import`, data: texNote('.godot/imported/cap.png-2.ctex', UID_TEX) },
    { path: '.godot/imported/cap.png-2.ctex', data: tex() },
    { path: `${own}floor/floor.tscn.remap`, data: Buffer.from('[remap]\n\npath="res://.godot/exported/1/export-3-floor.scn"\n') },
    { path: '.godot/exported/1/export-3-floor.scn', data: fakeResource(scene([
      { type: 'Node3D', parent: -1, name: 'floor' },
      { type: null, parent: 0, name: 'cap', instance: 0 },
      { type: 'LightmapGI', parent: 0, name: 'LightmapGI', props: [['light_data', { ext: 1 }]] },
      { type: 'OmniLight3D', parent: 0, name: 'lamp', props: [['omni_range', { num: 4 }]] },
      { type: 'OccluderInstance3D', parent: 0, name: 'occ', props: [['occluder', { ext: 2 }]] },
    ], { variants: [{ ext: 0 }] }, {
      uid: 0x55n,
      ext: [{ type: 'PackedScene', path: `res://${own}cap/cap.glb`, uid: UID_CAP },
        { type: 'LightmapGIData', path: `res://${own}floor/floor.lmbake`, uid: 0x56n },
        { type: 'ArrayOccluder3D', path: `res://${own}floor/floor.occ`, uid: 0x57n }],
    })) },
    { path: `${own}floor/floor.lmbake`, data: fakeResource({ type: 'LightmapGIData', uid: 0x56n, resources: [{ type: 'LightmapGIData', props: [['user_data', { arr: [{ path: '../cap/body' }, { int: 0 }]}]] }] }) },
    { path: `${own}floor/floor.occ`, data: fakeResource({ type: 'ArrayOccluder3D', uid: 0x57n, resources: [{ type: 'ArrayOccluder3D', props: [['vertices', { bytes: 12 }]] }] }) },
  ];
}

const replace = (files: PackFile[], path: string, data: Buffer): PackFile[] => files.map((f) => (f.path === path ? { ...f, data } : f));
const CAP = '.godot/imported/cap.glb-1.scn', FLOOR = '.godot/exported/1/export-3-floor.scn';
const withCap = (r: FakeResource) => replace(goodPack(), CAP, fakeResource(r));
const withFloor = (r: FakeResource) => replace(goodPack(), FLOOR, fakeResource(r));
const capWith = (nodes: FakeNode[]) => withCap(capScene({ nodes }));
const withNote = (text: string) => replace(goodPack(), `${own}cap/cap.glb.import`, Buffer.from(text));
const plainNote = (body: string) => `[remap]\n\nimporter="scene"\ntype="PackedScene"\nuid="${uidText(UID_CAP)}"\npath="res://${CAP}"\n${body}`;
/** A file whose path is given as bytes. */
const rawFile = (...parts: Array<string | number[]>): PackFile =>
  ({ path: `${own}raw.json`, rawPath: Buffer.concat(parts.map((x) => (typeof x === 'string' ? Buffer.from(x) : Buffer.from(x)))), data: Buffer.from('{}') });
/** A compressed resource with one block that unpacks to `actual` bytes where the header says `total`. */
const oddBlock = (mode: 1 | 2, total: number, actual: number) => {
  const data = Buffer.alloc(actual, 0x41), block = mode === 2 ? zstdCompressSync(data) : deflateSync(data);
  return Buffer.concat([Buffer.from('RSCC'), u32(mode), u32(4096), u32(total), u32(block.length), block]);
};

export interface Case { name: string; files: PackFile[]; packId?: string; why: RegExp[]; foreign?: number }

/** One case per rule. `why` lists what the problems must say; an empty list means the pack passes. */
export function cases(): Case[] {
  return [
    { name: 'good', files: goodPack(), why: [] },
    { name: 'good-zstd-deflate-plain', files: replace(replace(goodPack(), CAP, fakeResource(capScene({ compress: 1 }))), FLOOR, fakeResource({ ...scene([{ type: 'Node3D', parent: -1, name: 'f' }]) })), why: [] },
    { name: 'good-stale-uid', files: withCap({ ...capScene(), ext: [{ type: 'Texture2D', path: `res://${own}cap/cap.png`, uid: 0x777n }] }), why: [], foreign: 1 },
    // files and folders
    { name: 'code-file', files: [...goodPack(), { path: `${own}hat.gd`, data: Buffer.from('extends Node') }], why: [/hat\.gd: code is not accepted/] },
    { name: 'native-library', files: [...goodPack(), { path: `${own}lib/hat.dylib`, data: Buffer.from('made-up') }], why: [/code is not accepted/] },
    { name: 'text-scene', files: [...goodPack(), { path: `${own}hat.tscn`, data: Buffer.from('[gd_scene format=3]\n[node name="a" type="Node3D"]\n') }], why: [/\.tscn files are not accepted/] },
    { name: 'outside-folder', files: [...goodPack(), { path: 'app/main.tscn.remap', data: Buffer.from('[remap]\n\npath="res://.godot/exported/1/export-3-floor.scn"\n') }], why: [/app\/main\.tscn\.remap: outside the pack's folder/] },
    { name: 'godot-bookkeeping', files: [...goodPack(), { path: '.godot/uid_cache.bin', data: Buffer.alloc(8) }, { path: 'project.binary', data: Buffer.from('ECFG') }], why: [/uid_cache\.bin: outside/, /project\.binary: outside/] },
    { name: 'not-plain-path', files: [...goodPack(), { path: `${own}../../app/x.json`, data: Buffer.from('{}') }], why: [/not a plain path/] },
    { name: 'path-control-characters', files: [...goodPack(), { path: `${own}a\tb\u0001"c\\.json`, data: Buffer.from('{}') }], why: [/"packs\/hats\/a\\tb\\u0001\\"c\\\\\.json": not a plain path/] },
    { name: 'removal-entry', files: [...goodPack(), { path: `${own}old.json`, data: Buffer.from('{}'), flags: 2 }], why: [/removal or patch entries are not accepted/] },
    { name: 'no-manifest', files: goodPack().filter((f) => !f.path.endsWith('pack.json')), why: [/pack\.json is missing/] },
    { name: 'not-a-texture', files: replace(goodPack(), '.godot/imported/cap.png-2.ctex', Buffer.from('RSRC made up')), why: [/cap\.png-2\.ctex: not a Godot texture/] },
    { name: 'stray-import', files: [...goodPack(), { path: '.godot/imported/extra.scn', data: fakeResource(scene([{ type: 'Node3D', parent: -1, name: 'x' }])) }], why: [/extra\.scn: no import or remap note/] },
    // notes
    { name: 'note-loads-resource', files: withNote(plainNote('metadata=Resource("res://app/main.gd")\n')), why: [/a value it does not accept/] },
    { name: 'note-builds-object', files: withNote(plainNote('metadata={\n"x": Object(Node, "script": null)\n}\n')), why: [/a value it does not accept/] },
    { name: 'note-other-section', files: withNote(plainNote('[deps]\nsource_file="res://app/main.gd"\n')), why: [/a section other than \[remap\]/] },
    { name: 'note-code-type', files: withNote(plainNote('').toString().replace('type="PackedScene"', 'type="GDScript"')), why: [/type GDScript carries code/] },
    { name: 'note-type-not-listed', files: withNote(plainNote('').toString().replace('type="PackedScene"', 'type="AudioStreamOggVorbis"')), why: [/type AudioStreamOggVorbis is not a kind of file packs may import/] },
    { name: 'note-points-outside', files: withNote(plainNote('').toString().replace(`path="res://${CAP}"`, 'path="res://app/main.scn"')), why: [/points outside the pack/, /cap\.glb-1\.scn: no import or remap note/] },
    { name: 'remap-extra-key', files: replace(goodPack(), `${own}floor/floor.tscn.remap`, Buffer.from('[remap]\n\npath="res://.godot/exported/1/export-3-floor.scn"\ntype="PackedScene"\n')), why: [/a remap note holds only a path/] },
    // resources: tables
    { name: 'script-class', files: withCap({ ...capScene(), scriptClass: 'Hat' }), why: [/a script class \(Hat\)/] },
    { name: 'import-settings-inside', files: withCap({ ...capScene(), importMetadata: 64n }), why: [/import settings inside the resource/] },
    { name: 'uses-script', files: withCap({ ...capScene(), ext: [{ type: 'Texture2D', path: `res://${own}cap/cap.png`, uid: UID_TEX }, { type: 'Script', path: `res://${own}cap/hat.gd` }] }), why: [/uses a Script/, /uses code \(res:\/\/packs\/hats\/cap\/hat\.gd\)/] },
    { name: 'uses-app-file', files: withCap({ ...capScene(), ext: [{ type: 'Texture2D', path: 'res://app/office/office.tscn', uid: UID_TEX }] }), why: [/uses res:\/\/app\/office\/office\.tscn, which is not in a pack/] },
    { name: 'uses-relative-path', files: withCap({ ...capScene(), ext: [{ type: 'Texture2D', path: '../../app/icon.svg' }] }), why: [/uses \.\.\/\.\.\/app\/icon\.svg, which is not in a pack/] },
    { name: 'type-carries-code', files: withCap({ ...capScene(), resources: [{ type: 'GDScript', props: [['script/source', { str: 'func _init(): OS.shell_open("x")' }]] }, ...capScene().resources] }), why: [/holds a resource of type GDScript, which carries code/] },
    { name: 'type-not-listed', files: withCap({ ...capScene(), resources: [{ type: 'Environment' }, ...capScene().resources] }), why: [/holds a resource of type Environment, which packs may not hold/] },
    // resources: values
    { name: 'loads-by-name', files: withCap(capScene({ meshProps: [['material_override', { inline: ['Material', 'res://app/x.tres'] }]] })), why: [/loads res:\/\/app\/x\.tres by name/] },
    { name: 'script-value', files: withCap({ ...capScene(), resources: [{ type: 'StandardMaterial3D', props: [['script', { ext: 0 }]] }, ...capScene().resources.slice(1)] }), why: [/a script set on a resource of type StandardMaterial3D/] },
    { name: 'absolute-path', files: withCap(capScene({ meshProps: [['skeleton', { path: '/root/Office' }]] })), why: [/an absolute node path \(\/root\/Office\)/] },
    { name: 'method-track', files: withCap(capScene({ animProps: [['tracks/1/type', { str: 'method' }], ['tracks/1/path', { path: '.' }]] })), why: [/an animation that calls methods/] },
    { name: 'track-leaves-scene', files: withCap(capScene({ animProps: [['tracks/1/type', { str: 'value' }], ['tracks/1/path', { path: '../../Camera:fov' }]] })), why: [/an animation that reaches outside its scene \(\.\.\/\.\.\/Camera:fov\)/] },
    { name: 'missing-ext-index', files: withCap(capScene({ meshProps: [['material_override', { ext: 9 }]] })), why: [/uses an external resource it does not list/] },
    { name: 'input-event', files: withCap(capScene({ meshProps: [['metadata/x', { tag: 25 }]] })), why: [/input events are not accepted/] },
    { name: 'unknown-tag', files: withCap(capScene({ meshProps: [['metadata/x', { tag: 99 }]] })), why: [/unknown value tag 99/] },
    { name: 'cut-short', files: withCap({ ...capScene(), compress: undefined, cut: 200 }), why: [/resource ends early|internal resource outside the file/] },
    { name: 'big-endian', files: withCap({ ...capScene(), compress: undefined, bigEndian: true }), why: [/big-endian resources are not accepted/] },
    { name: 'fastlz', files: withCap({ ...capScene(), compress: 0 }), why: [/compression mode 0 is not accepted/] },
    // scenes
    { name: 'connections', files: withFloor(scene([{ type: 'Node3D', parent: -1, name: 'f' }], { connections: 1 })), why: [/signal connections/] },
    { name: 'node-not-listed', files: capWith([{ type: 'HTTPRequest', parent: 0, name: 'net' }, { type: 'Label3D', parent: 0, name: 'sign' }]), why: [/holds a node of class HTTPRequest/, /holds a node of class Label3D/] },
    { name: 'animation-tree', files: capWith([{ type: 'AnimationTree', parent: 0, name: 'tree' }]), why: [/holds a node of class AnimationTree/] },
    { name: 'script-on-node', files: capWith([{ type: 'Node3D', parent: 0, name: 'x', props: [['script', { ext: 0 }]] }]), why: [/a script set on a node/] },
    { name: 'player-at-root', files: withFloor(scene([{ type: 'AnimationPlayer', parent: -1, name: 'p' }])), why: [/an animation player at the scene's root/] },
    { name: 'player-own-root', files: capWith([{ type: 'AnimationPlayer', parent: 0, name: 'p2', props: [['root_node', { path: '.' }]] }]), why: [/an animation player with its own root/] },
    { name: 'path-leaves-scene', files: capWith([{ type: 'MeshInstance3D', parent: 0, name: 'm', props: [['skeleton', { path: '../../Other/Skeleton3D' }]] }]), why: [/a node path out of the scene \(\.\.\/\.\.\/Other\/Skeleton3D\)/] },
    { name: 'placeholder', files: withFloor(scene([{ type: 'Node3D', parent: -1, name: 'f' }, { type: null, parent: 0, name: 'p', instance: (1 << 30) | 0 }], { variants: [{ str: 'res://app/main.tscn' }] })), why: [/a placeholder instance/] },
    // text Godot would read in its own way: NUL bytes inside, a byte order mark at the start, bytes that are not UTF-8
    { name: 'path-not-utf8', files: [...goodPack(), rawFile(`${own}x`, [0xff], '.json')], why: [/a path in the directory is not plain UTF-8 \(entry 11\)/] },
    { name: 'path-nul-inside', files: [...goodPack(), rawFile(`${own}a.json`, [0], '../../app/x.gd')], why: [/a path in the directory is not plain UTF-8/] },
    { name: 'path-byte-order-mark', files: [...goodPack(), rawFile([0xef, 0xbb, 0xbf], `${own}b.json`)], why: [/a path in the directory is not plain UTF-8/] },
    { name: 'note-not-utf8', files: replace(goodPack(), `${own}cap/cap.glb.import`, Buffer.concat([Buffer.from(plainNote('')), Buffer.from([0xc0, 0x80, 0x0a])])), why: [/cap\.glb\.import: not plain UTF-8 text/, /no import or remap note/] },
    { name: 'note-nul-inside', files: withNote(plainNote('\0[deps]\nsource_file="res://app/main.gd"\n')), why: [/cap\.glb\.import: not plain UTF-8 text/] },
    { name: 'note-type-not-a-string', files: withNote(plainNote('').replace('type="PackedScene"', 'type=1.50')), why: [/type 1\.50 is not a kind of file packs may import/] },
    { name: 'string-nul-inside', files: withCap({ ...capScene(), ext: [{ type: 'Texture2D', path: `res://${own}cap/cap.png\0../../../app/x.gd`, uid: UID_TEX }] }), why: [/a string that is not plain UTF-8/] },
    { name: 'block-unpacks-too-long', files: replace(goodPack(), CAP, oddBlock(2, 100, 200)), why: [/compressed block does not unpack/] },
    { name: 'block-unpacks-too-short', files: replace(goodPack(), CAP, oddBlock(1, 100, 50)), why: [/compressed block has the wrong size/] },
    { name: 'scene-data-out-of-range', files: withFloor({ type: 'PackedScene', resources: [{ type: 'PackedScene', props: [['_bundled', { dict: [[{ str: 'names' }, { strs: ['Node3D'] }], [{ str: 'variants' }, { arr: [] }], [{ str: 'node_count' }, { int: 2 }], [{ str: 'nodes' }, { ints: [-1, -1, 5, 0, -1, 0, 0] }]] }]] }] }), why: [/scene node type out of range/] },
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv.includes('--write')) {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'spec', 'v0', 'pack-checks');
  mkdirSync(dir, { recursive: true });
  const out: Record<string, { pack: string; problems: string[]; foreign: number }> = {};
  for (const c of cases()) {
    const pck = writePck(c.files);
    writeFileSync(join(dir, `${c.name}.pck`), pck);
    const r = checkPck(bufferSource(pck), c.packId ?? 'hats');
    out[c.name] = { pack: c.packId ?? 'hats', problems: r.problems, foreign: r.foreignUids.length };
  }
  writeFileSync(join(dir, 'cases.json'), JSON.stringify(out, null, 2) + '\n');
  console.log(`wrote ${Object.keys(out).length} cases to ${dir}`);
}
