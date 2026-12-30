// A 3D model for a look: one glTF file (.glb). It comes from anybody in the office and is drawn for everybody who sees its
// owner, so what somebody sends is never what others get. The server reads it into plain numbers (corners, their normals,
// places on a picture and colours, triangles, bones, movements) and writes a small file of its own from only those
// (modelOnly): one scene, a few known words, each list once and in one way, sizes worked out from the corners, pictures as those
// of a logo. What a page does not know is not in it: lamps, cameras, glass, shapes of a face, words of the program that
// made it, blocks of data that nothing uses. So most lies of a file end here, and a page can trust the form.
//
// What is left is how much there is, and the order matters: first everything is counted from the file's index (JSON) alone,
// and refused when it is over a limit; only then are numbers read, each list once, however many parts use it. (Read as they
// are named, a file of 3 MB could keep the server busy for minutes: 24,000 parts with one list of 3 million.)
import { thousands } from '../activity/image.ts';
import { FileError, pictureInfo, pictureOnly } from './picture.ts';

export const MODEL_TYPE = 'model/gltf-binary';
/** The most a model may be: the bytes of the file, of its index and of all its numbers; triangles and parts, in the file and as
 *  they are drawn (a mesh that three nodes use counts three times); its pictures, how large, and in how many ways they are laid
 *  on (a page keeps a picture once for each); how it is painted, its nodes and bones; the numbers of its movements, one that
 *  many tracks share counting for each; the largest number of a place or a size (reach: with those of all the nodes above),
 *  and how much it may shine. */
export const MODEL = Object.freeze({ bytes: 4 * 1024 * 1024, index: 1024 * 1024, data: 5 * 1024 * 1024, triangles: 60_000, parts: 100, pictures: 6, side: 2048, laid: 6, materials: 40, nodes: 1000, bones: 128, moves: 1_500_000, far: 1e6, reach: 1e9, shine: 5 });

const GLTF = 0x46546c67, JSON_PART = 0x4e4f534a, BIN_PART = 0x004e4942;
type Numbers = Int8Array<ArrayBuffer> | Uint8Array<ArrayBuffer> | Int16Array<ArrayBuffer> | Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer> | Float32Array<ArrayBuffer>;
/** The kinds of numbers, by glTF's own number for each: how they are kept and how many bytes one takes. */
const KIND: Record<number, { bytes: number; of(count: number): Numbers }> = {
  5120: { bytes: 1, of: (n) => new Int8Array(n) }, 5121: { bytes: 1, of: (n) => new Uint8Array(n) }, 5122: { bytes: 2, of: (n) => new Int16Array(n) },
  5123: { bytes: 2, of: (n) => new Uint16Array(n) }, 5125: { bytes: 4, of: (n) => new Uint32Array(n) }, 5126: { bytes: 4, of: (n) => new Float32Array(n) },
};
const FLOAT = 5126, WHOLE = [5121, 5123, 5125], SMALL = [5120, 5121, 5122, 5123, FLOAT];
/** How many numbers stand together in a list of each type. */
const TOGETHER: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
/** What is read of a corner, and how it may be written: the rest (a tangent, a second set of bones) stays behind. */
const CORNER: Record<string, { type: readonly string[]; of: readonly number[] }> = {
  POSITION: { type: ['VEC3'], of: SMALL }, NORMAL: { type: ['VEC3'], of: SMALL },
  TEXCOORD_0: { type: ['VEC2'], of: SMALL }, TEXCOORD_1: { type: ['VEC2'], of: SMALL }, COLOR_0: { type: ['VEC3', 'VEC4'], of: [5121, 5123, FLOAT] },
  JOINTS_0: { type: ['VEC4'], of: [5121, 5123] }, WEIGHTS_0: { type: ['VEC4'], of: [5121, 5123, FLOAT] },
};
/** How corners make triangles: 4 each three their own, 5 a strip, 6 a fan. */
const TRIANGLES = 4, FAN = 6;
/** Extensions without which a file's numbers or pictures cannot be read, and those that are read. */
const PACKED: readonly string[] = ['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_meshopt_compression', 'KHR_texture_basisu'];
const READS: readonly string[] = ['KHR_mesh_quantization', 'KHR_texture_transform', 'KHR_materials_unlit', 'KHR_materials_emissive_strength', 'EXT_texture_webp'];
const MOVES: Record<string, string> = { translation: 'VEC3', rotation: 'VEC4', scale: 'VEC3' };
type Doc = Record<string, unknown>;
/** Bytes of the file's data. */
interface View { at: number; long: number; stride: number }
/** A list of numbers, where it lies and, once everything is counted, its numbers. at: null when it says they are all 0;
 *  some: places of it that are set again ("sparse"). fraction: whole numbers that stand for 0 to 1 ("normalized"). under: what
 *  every number of it is below. part: each is an amount from 0 to 1 (a colour, how much a corner hangs on a bone). */
interface List { count: number; type: string; of: number; fraction: boolean; at: number | null; stride: number; some: { count: number; of: number; places: number; values: number } | null; under: number | null; part: boolean; numbers: Numbers }
interface Part { corners: Map<string, List>; order: List | null; mode: number; material: number | undefined }
interface Track { times: List; values: List; how: string; node: number; path: string }
/** A model in plain numbers: what is written into the new file. */
interface Model {
  triangles: number; drawn: number; bones: number; words: string | undefined;
  roots: number[]; nodes: Doc[]; meshes: Part[][]; skins: Array<{ joints: number[]; matrices: List | null }>; moves: Array<{ name?: string; tracks: Track[] }>;
  materials: Doc[]; laid: Doc[]; samplers: Doc[]; pictures: Array<{ bytes: Buffer; type: string }>;
}
const no = (message: string): FileError => new FileError(message);
const broken = (): FileError => no('This model cannot be read: its index and its data do not fit together.');
const heavy = (): FileError => no(`The data of this model takes more than ${MODEL.data / 1024 / 1024} MB.`);
const long = (): FileError => no(`The index of this model is larger than ${MODEL.index / 1024 / 1024} MB.`);
const isDoc = (v: unknown): v is Doc => !!v && typeof v === 'object' && !Array.isArray(v);
/** A whole number from `least` (0) to `most`, or the file is broken; without one, `none`. */
function whole(v: unknown, { none, least = 0, most = 0xffffffff }: { none?: number; least?: number; most?: number } = {}): number {
  if (v === undefined && none !== undefined) return none;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < least || v > most) throw broken();
  return v;
}
/** `n` numbers, none further than `far` from 0; undefined where there are none. */
function row(v: unknown, n: number, far: number = MODEL.far): number[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.length !== n || !v.every((x) => typeof x === 'number' && Math.abs(x) <= far)) throw broken();
  return v as number[];
}
/** An amount from 0 to `most`: one that is out of it is brought back. */
const amount = (v: unknown, most: number): number | undefined => (typeof v === 'number' ? Math.min(Math.max(v, 0), most) : undefined);
const colour = (v: unknown, n: number): Array<number | undefined> | undefined => row(v, n)?.map((x) => amount(x, 1));
type Matrix = readonly number[];
/** Where a node is in its parent, column by column: from its matrix, or from its place, its turn and its size. */
function placed({ matrix, translation, rotation, scale }: Doc): Matrix {
  if (matrix) return matrix as number[];
  const [x, y, z] = (translation ?? [0, 0, 0]) as number[], [i, j, k, w] = (rotation ?? [0, 0, 0, 1]) as number[], [a, b, c] = (scale ?? [1, 1, 1]) as number[];
  return [(1 - 2 * (j * j + k * k)) * a, 2 * (i * j + k * w) * a, 2 * (i * k - j * w) * a, 0, 2 * (i * j - k * w) * b, (1 - 2 * (i * i + k * k)) * b, 2 * (j * k + i * w) * b, 0, 2 * (i * k + j * w) * c, 2 * (j * k - i * w) * c, (1 - 2 * (i * i + j * j)) * c, 0, x, y, z, 1];
}
const times = (a: Matrix, b: Matrix): Matrix => b.map((_, i) => { const r = i % 4, c = i - r; return a[r] * b[c] + a[4 + r] * b[c + 1] + a[8 + r] * b[c + 2] + a[12 + r] * b[c + 3]; });
const oneOf = <T>(v: unknown, of: readonly T[]): T | undefined => (of.includes(v as T) ? (v as T) : undefined);
/** A name for a bone or a movement: a page may look for "Head" or "Idle". */
const name = (v: unknown): string | undefined => (typeof v === 'string' && /^[\w .:|()+-]{1,60}$/.test(v) ? v : undefined);

export const isModel = (b: Buffer): boolean => b.length >= 4 && b.readUInt32LE(0) === GLTF;

/** The two parts of the file: its index and its data. */
function open(b: Buffer): { doc: Doc; data: Buffer } {
  if (!isModel(b)) throw no('This is not a glTF 2 file (.glb).');
  if (b.length < 20 || b.readUInt32LE(4) !== 2 || b.readUInt32LE(8) !== b.length) throw no('This is not a whole glTF 2 file (.glb).');
  const size = b.readUInt32LE(12), end = 20 + size;
  if (b.readUInt32LE(16) !== JSON_PART || end > b.length) throw no('This is not a whole glTF 2 file (.glb).');
  if (size > MODEL.index) throw long();
  let doc: unknown, data: Buffer = Buffer.alloc(0);
  try { doc = JSON.parse(b.toString('utf8', 20, end)); } catch { throw no('This model cannot be read: its index is not JSON.'); }
  if (!isDoc(doc)) throw broken();
  if (end < b.length) {
    if (end + 8 > b.length || b.readUInt32LE(end + 4) !== BIN_PART || end + 8 + b.readUInt32LE(end) !== b.length) throw no('This is not a whole glTF 2 file (.glb).');
    data = b.subarray(end + 8);
  }
  if (!isDoc(doc.asset) || !/^2\.\d+$/.test(String(doc.asset.version)) || (doc.asset.minVersion !== undefined && doc.asset.minVersion !== '2.0')) throw no('This is not a glTF 2 file (.glb).');
  return { doc, data };
}

/** Checks a model; what it says about it is for the tests and the words. Throws FileError with one plain sentence. */
export function modelInfo(b: Buffer): { triangles: number; parts: number; pictures: number; bones: number } {
  const m = read(b);
  return { triangles: m.triangles, parts: m.drawn, pictures: m.pictures.length, bones: m.bones };
}

function read(b: Buffer): Model {
  const { doc, data } = open(b);
  /** One of the index's lists, with at most so many in it. */
  const all = (of: unknown, most: number, what: string): Doc[] => {
    if (of === undefined) return [];
    if (!Array.isArray(of) || !of.every(isDoc)) throw broken();
    if (of.length > most) throw no(`This model has ${thousands(of.length)} ${what}; ${thousands(most)} is the most.`);
    return of;
  };
  const inside = (v: Doc | undefined): void => { if (v?.uri !== undefined) throw no('This model points to a file outside of it (uri). Everything must be in the one .glb file.'); };
  for (const k of ['extensionsUsed', 'extensionsRequired']) for (const x of Array.isArray(doc[k]) ? (doc[k] as unknown[]) : []) {
    if (PACKED.includes(x as string) || (k === 'extensionsRequired' && !READS.includes(x as string))) throw no(`This model uses ${name(x) ?? 'an extension'}, which the office does not read. Export it without.`);
  }

  // where the numbers lie: inside of the file's one data part
  const buffers = all(doc.buffers, 1, 'data parts'), views = all(doc.bufferViews, 20_000, 'blocks of data'), accessors = all(doc.accessors, 20_000, 'lists of numbers');
  inside(buffers[0]);
  const size = buffers.length ? whole(buffers[0].byteLength, { least: 1, most: data.length }) : 0;
  const view = (i: unknown): View => {
    const v = views[whole(i, { most: views.length - 1 })], at = whole(v.byteOffset, { none: 0 }), long = whole(v.byteLength, { least: 1 }), stride = whole(v.byteStride, { none: 0, most: 252 });
    if (whole(v.buffer) !== 0 || at + long > size) throw broken();
    return { at, long, stride };
  };
  const lists = new Map<number, List>();
  let bytes = 0;
  /** A list that something uses; its numbers are not read yet. */
  const list = (i: unknown, types: readonly string[], kinds: readonly number[]): List => {
    const k = whole(i, { most: accessors.length - 1 }), known = lists.get(k), a = accessors[k];
    if (!types.includes(String(a.type)) || !kinds.includes(a.componentType as number)) throw broken();
    if (known) return known;
    const type = String(a.type), of = a.componentType as number, one = KIND[of].bytes, long = one * TOGETHER[type], count = whole(a.count, { least: 1 });
    if ((bytes += count * long) > MODEL.data) throw heavy();
    let at: number | null = null, stride = long, some: List['some'] = null;
    if (a.bufferView !== undefined) {
      const v = view(a.bufferView), from = whole(a.byteOffset, { none: 0 });
      stride = v.stride || long;
      if (stride < long || from + stride * (count - 1) + long > v.long) throw broken();
      at = v.at + from;
    }
    if (a.sparse !== undefined) {
      const s = a.sparse;
      if (!isDoc(s) || !isDoc(s.indices) || !isDoc(s.values) || !WHOLE.includes(s.indices.componentType as number)) throw broken();
      const n = whole(s.count, { least: 1, most: count }), of = s.indices.componentType as number, vi = view(s.indices.bufferView), va = view(s.values.bufferView);
      const places = whole(s.indices.byteOffset, { none: 0 }), values = whole(s.values.byteOffset, { none: 0 });
      if (places + n * KIND[of].bytes > vi.long || values + n * long > va.long) throw broken();
      some = { count: n, of, places: vi.at + places, values: va.at + values };
    }
    // (a list without data says "all of them 0", in a few letters for as many as it likes: nothing real does)
    if (at === null && !some) throw broken();
    const l: List = { count, type, of, fraction: a.normalized === true && of !== FLOAT && of !== 5125, at, stride, some, under: null, part: false, numbers: KIND[of].of(0) };
    lists.set(k, l);
    return l;
  };
  const under = (l: List, n: number): void => { l.under = Math.min(l.under ?? n, n); };

  // how much there is, by the counts alone
  const drawn = (triangles: number, parts: number): void => {
    if (parts > MODEL.parts) throw no(`This model is made of ${thousands(parts)} parts; ${thousands(MODEL.parts)} is the most. Join them before you export it.`);
    if (triangles > MODEL.triangles) throw no(`This model has ${thousands(triangles)} triangles; ${thousands(MODEL.triangles)} is the most.`);
  };
  const given = all(doc.meshes, 1000, 'meshes').map((m) => { if (!Array.isArray(m.primitives) || !m.primitives.length) throw broken(); return m.primitives as unknown[]; });
  drawn(0, given.reduce((n, parts) => n + parts.length, 0));
  const images = all(doc.images, MODEL.pictures, 'pictures'), has = { nodes: all(doc.nodes, MODEL.nodes, 'nodes'), skins: all(doc.skins, 20, 'skins'), scenes: all(doc.scenes, 20, 'scenes'), materials: all(doc.materials, 1000, 'materials'), textures: all(doc.textures, 1000, 'textures'), samplers: all(doc.samplers, 1000, 'samplers') };

  // its pictures, how they are laid on, and how it is painted: each once, when a part uses it
  const pictures: Model['pictures'] = [], laid: Doc[] = [], samplers: Doc[] = [], materials: Doc[] = [], had = new Map<string, number>();
  const once = <T>(key: string, of: T[], make: () => T): number => { const is = had.get(key); if (is !== undefined) return is; of.push(make()); had.set(key, of.length - 1); return of.length - 1; };
  const picture = (i: unknown): number => {
    const p = images[whole(i, { most: images.length - 1 })];
    inside(p);
    const { at, long } = view(p.bufferView), bytes = data.subarray(at, at + long);
    return once(`picture ${at} ${long}`, pictures, () => ({ bytes, type: pictureInfo(bytes, MODEL.side).type }));
  };
  const cloth = (v: unknown, more?: string): Doc | undefined => {
    if (v === undefined) return undefined;
    if (!isDoc(v)) throw broken();
    const t = has.textures[whole(v.index, { most: has.textures.length - 1 })], webp = isDoc(t.extensions) && isDoc(t.extensions.EXT_texture_webp) ? t.extensions.EXT_texture_webp.source : undefined;
    const source = picture(webp ?? t.source), s = t.sampler === undefined ? {} : has.samplers[whole(t.sampler, { most: has.samplers.length - 1 })];
    const way: Doc = { magFilter: oneOf(s.magFilter, [9728, 9729]), minFilter: oneOf(s.minFilter, [9728, 9729, 9984, 9985, 9986, 9987]), wrapS: oneOf(s.wrapS, [33071, 33648, 10497]), wrapT: oneOf(s.wrapT, [33071, 33648, 10497]) }, how = JSON.stringify(way);
    const index = once(`laid ${source} ${how}`, laid, () => ({ source, sampler: once(`sampler ${how}`, samplers, () => way), extensions: pictures[source].type === 'image/webp' ? { EXT_texture_webp: { source } } : undefined }));
    if (laid.length > MODEL.laid) throw no(`This model lays its pictures on in more than ${MODEL.laid} ways.`);
    const move = isDoc(v.extensions) && isDoc(v.extensions.KHR_texture_transform) ? v.extensions.KHR_texture_transform : undefined, texCoord = whole(v.texCoord, { none: 0, most: 1 });
    return { index, texCoord, ...(more ? { [more]: amount(v[more], 10) } : {}), extensions: move && { KHR_texture_transform: { offset: row(move.offset, 2), rotation: row([move.rotation ?? 0], 1)![0], scale: row(move.scale, 2), texCoord: whole(move.texCoord, { none: texCoord, most: 1 }) } } };
  };
  const material = (i: unknown): number | undefined => (i === undefined ? undefined : once(`material ${whole(i, { most: has.materials.length - 1 })}`, materials, () => {
    if (materials.length >= MODEL.materials) throw no(`This model is painted in more than ${MODEL.materials} ways (materials).`);
    const m = has.materials[Number(i)], p = isDoc(m.pbrMetallicRoughness) ? m.pbrMetallicRoughness : {}, x = isDoc(m.extensions) ? m.extensions : {}, shine = isDoc(x.KHR_materials_emissive_strength) ? amount(x.KHR_materials_emissive_strength.emissiveStrength, MODEL.shine) : undefined;
    return {
      pbrMetallicRoughness: { baseColorFactor: colour(p.baseColorFactor, 4), metallicFactor: amount(p.metallicFactor, 1), roughnessFactor: amount(p.roughnessFactor, 1), baseColorTexture: cloth(p.baseColorTexture), metallicRoughnessTexture: cloth(p.metallicRoughnessTexture) },
      normalTexture: cloth(m.normalTexture, 'scale'), occlusionTexture: cloth(m.occlusionTexture, 'strength'), emissiveTexture: cloth(m.emissiveTexture), emissiveFactor: colour(m.emissiveFactor, 3),
      alphaMode: oneOf(m.alphaMode, ['OPAQUE', 'MASK', 'BLEND']), alphaCutoff: m.alphaMode === 'MASK' ? amount(m.alphaCutoff, 1) : undefined, doubleSided: m.doubleSided === true || undefined,
      extensions: x.KHR_materials_unlit !== undefined || shine !== undefined ? { KHR_materials_unlit: x.KHR_materials_unlit === undefined ? undefined : {}, KHR_materials_emissive_strength: shine === undefined ? undefined : { emissiveStrength: shine } } : undefined,
    };
  }));

  // its parts, each mesh once
  const meshes: Model['meshes'] = [], count = (parts: Part[]): number => parts.reduce((n, p) => { const c = (p.order ?? p.corners.get('POSITION')!).count; return n + (p.mode === TRIANGLES ? Math.floor(c / 3) : Math.max(0, c - 2)); }, 0);
  const mesh = (i: unknown): number => once(`mesh ${whole(i, { most: given.length - 1 })}`, meshes, () => given[Number(i)].map((p): Part => {
    if (!isDoc(p) || !isDoc(p.attributes)) throw broken();
    const mode = whole(p.mode, { none: TRIANGLES }), at = p.attributes, corners = new Map<string, List>();
    if (mode < TRIANGLES || mode > FAN) throw no('This model draws points or lines. Only triangles are taken.');
    for (const [what, { type, of }] of Object.entries(CORNER)) if (Object.hasOwn(at, what)) corners.set(what, list(at[what], type, of));
    const place = corners.get('POSITION');
    if (!place || [...corners.values()].some((l) => l.count !== place.count)) throw broken();
    if (!corners.has('JOINTS_0') || !corners.has('WEIGHTS_0')) { corners.delete('JOINTS_0'); corners.delete('WEIGHTS_0'); }
    const order = p.indices === undefined ? null : list(p.indices, ['SCALAR'], WHOLE), hangs = corners.get('JOINTS_0');
    if (order) { under(order, place.count); order.fraction = false; }
    if (hangs) hangs.fraction = false;
    for (const l of [corners.get('COLOR_0'), corners.get('WEIGHTS_0')]) if (l) { l.part = true; l.fraction = l.of !== FLOAT; }
    return { corners, order, mode, material: material(p.material) };
  }));

  // what a page shows: the nodes of one scene, each in one place, none above itself
  const nodes: Doc[] = [], place = new Map<number, number>(), skinned: Array<{ node: Doc; skin: number; parts: Part[] }> = [];
  let triangles = 0, parts = 0;
  const grow = (i: unknown, above: Matrix): number => {
    const k = whole(i, { most: has.nodes.length - 1 }), n = has.nodes[k];
    if (place.has(k)) throw broken();
    const here = nodes.length, matrix = row(n.matrix, 16), out: Doc = { name: name(n.name), ...(matrix ? { matrix } : { translation: row(n.translation, 3), rotation: row(n.rotation, 4, 1.1), scale: row(n.scale, 3) }) }, at = times(above, placed(out));
    if ((matrix && [3, 7, 11, 15].some((i) => Math.abs(matrix[i] - (i < 15 ? 0 : 1)) > 1e-6)) || !at.every((v) => Math.abs(v) <= MODEL.reach)) throw broken();
    place.set(k, here);
    nodes.push(out);
    if (n.mesh !== undefined) {
      const m = out.mesh = mesh(n.mesh);
      parts += meshes[m].length; triangles += count(meshes[m]);
      // (a skin on a mesh whose corners hang on no bone moves nothing)
      if (n.skin !== undefined && meshes[m].some((p) => p.corners.has('JOINTS_0'))) skinned.push({ node: out, skin: whole(n.skin, { most: has.skins.length - 1 }), parts: meshes[m] });
    }
    if (n.children !== undefined) { if (!Array.isArray(n.children)) throw broken(); if (n.children.length) out.children = n.children.map((c) => grow(c, at)); }
    return here;
  };
  const scene = has.scenes[whole(doc.scene, { none: 0 })];
  if (!scene) throw has.scenes.length || doc.scene !== undefined ? broken() : no('There is nothing to see in this model.');
  const roots = Array.isArray(scene.nodes) ? scene.nodes.map((i) => grow(i, placed({}))) : [];
  if (!triangles) throw no('There is nothing to see in this model.');
  drawn(triangles, parts);

  // its bones: each is one of those nodes, and every corner hangs on one that is there
  const skins: Model['skins'] = [];
  let bones = 0;
  for (const { node, skin, parts } of skinned) {
    node.skin = once(`skin ${skin}`, skins, () => {
      const s = has.skins[skin];
      if (!Array.isArray(s.joints) || !s.joints.length) throw broken();
      if (s.joints.length > MODEL.bones) throw no(`This model has ${thousands(s.joints.length)} bones; ${MODEL.bones} is the most.`);
      const joints = s.joints.map((j) => { const at = typeof j === 'number' ? place.get(j) : undefined; if (at === undefined) throw broken(); return at; }), matrices = s.inverseBindMatrices === undefined ? null : list(s.inverseBindMatrices, ['MAT4'], [FLOAT]);
      if (matrices && matrices.count < joints.length) throw broken();
      bones = Math.max(bones, joints.length);
      return { joints, matrices };
    });
    for (const p of parts) { const l = p.corners.get('JOINTS_0'); if (!l) throw broken(); under(l, skins[Number(node.skin)].joints.length); }
  }

  // its movements, of the nodes that are shown
  let moving = 0;
  const moves = all(doc.animations, 100, 'movements').map((a) => {
    const steps = all(a.samplers, 10_000, 'tracks'), tracks: Track[] = [], moved = new Set<string>();
    for (const c of all(a.channels, 10_000, 'tracks')) {
      const to = c.target, path = isDoc(to) ? String(to.path) : '';
      // (what is not shown does not move, and one thing moves in one way at a time)
      if (!isDoc(to) || !Object.hasOwn(MOVES, path) || typeof to.node !== 'number' || !place.has(to.node) || moved.has(`${to.node} ${path}`)) continue;
      moved.add(`${to.node} ${path}`);
      const s = steps[whole(c.sampler, { most: steps.length - 1 })], how = oneOf(s.interpolation, ['LINEAR', 'STEP', 'CUBICSPLINE']) ?? 'LINEAR';
      const times = list(s.input, ['SCALAR'], [FLOAT]), values = list(s.output, [MOVES[path]], path === 'rotation' ? [5120, 5122, FLOAT] : [FLOAT]);
      if (values.count !== times.count * (how === 'CUBICSPLINE' ? 3 : 1)) throw broken();
      if ((moving += times.count + values.count * TOGETHER[values.type]) > MODEL.moves) throw no('The movements of this model are too long.');
      tracks.push({ times, values, how, node: place.get(to.node)!, path });
    }
    return { name: name(a.name), tracks };
  }).filter((a) => a.tracks.length);

  // and now the numbers themselves
  for (const l of lists.values()) l.numbers = plain(data, l);
  return { triangles, drawn: parts, bones, words: isDoc(doc.asset) && typeof doc.asset.copyright === 'string' ? doc.asset.copyright.slice(0, 300) : undefined, roots, nodes, meshes, skins, moves, materials, laid, samplers, pictures };
}

/** The numbers of a list, close together: every one a real number, not too far, and below what it counts. */
function plain(data: Buffer, l: List): Numbers {
  const { bytes: one, of } = KIND[l.of], long = one * TOGETHER[l.type], numbers = of(l.count * TOGETHER[l.type]), to = Buffer.from(numbers.buffer);
  if (l.at !== null) { if (l.stride === long) data.copy(to, 0, l.at, l.at + l.count * long); else for (let i = 0; i < l.count; i++) data.copy(to, i * long, l.at + i * l.stride, l.at + i * l.stride + long); }
  if (l.some) {
    const places = KIND[l.some.of].of(l.some.count);
    data.copy(Buffer.from(places.buffer), 0, l.some.places, l.some.places + places.byteLength);
    let last = -1;
    places.forEach((p: number, i: number) => { if (p <= last || p >= l.count) throw broken(); last = p; data.copy(to, p * long, l.some!.values + i * long, l.some!.values + (i + 1) * long); });
  }
  if (l.under !== null) { for (let i = 0; i < numbers.length; i++) if (numbers[i] >= l.under) throw broken(); }
  else if (l.of === FLOAT) for (let i = 0; i < numbers.length; i++) { if (!(Math.abs(numbers[i]) <= MODEL.far)) throw broken(); if (l.part) numbers[i] = amount(numbers[i], 1)!; }
  return numbers;
}

/** A model as it is kept: a new file, from its plain numbers only. */
export async function modelOnly(b: Buffer): Promise<Buffer> {
  const m = read(b), blocks: Buffer[] = [], bufferViews: Doc[] = [], accessors: Doc[] = [], put = new Map<List, number>();
  let at = 0;
  const block = (bytes: Buffer, byteStride?: number): number => {
    const gap = (4 - (bytes.length % 4)) % 4;
    blocks.push(bytes, Buffer.alloc(gap));
    bufferViews.push({ buffer: 0, byteOffset: at, byteLength: bytes.length, byteStride });
    if ((at += bytes.length + gap) > MODEL.data) throw heavy();
    return bufferViews.length - 1;
  };
  /** A list, written once. A corner's numbers begin at a multiple of four bytes, as a graphics card reads them. */
  const listed = (l: List, corner = false, ends = false): number => {
    const known = put.get(l);
    if (known !== undefined) return known;
    const n = TOGETHER[l.type], tight = Buffer.from(l.numbers.buffer), long = KIND[l.of].bytes * n, stride = Math.ceil(long / 4) * 4;
    let bytes = tight, least: number[] | undefined, most: number[] | undefined;
    if (corner && stride !== long) { bytes = Buffer.alloc(l.count * stride); for (let i = 0; i < l.count; i++) tight.copy(bytes, i * stride, i * long, (i + 1) * long); }
    if (ends) {
      least = Array<number>(n).fill(Infinity); most = Array<number>(n).fill(-Infinity);
      for (let i = 0; i < l.numbers.length; i++) { const v = l.numbers[i], k = i % n; if (v < least[k]) least[k] = v; if (v > most[k]) most[k] = v; }
    }
    accessors.push({ bufferView: block(bytes, corner && stride !== long ? stride : undefined), componentType: l.of, normalized: l.fraction || undefined, count: l.count, type: l.type, min: least, max: most });
    put.set(l, accessors.length - 1);
    return accessors.length - 1;
  };
  let small = false;
  for (const p of m.meshes.flat()) listed(p.corners.get('POSITION')!, true, true);
  for (const p of m.meshes.flat()) for (const [what, l] of p.corners) { listed(l, true); if (l.of !== FLOAT && !['COLOR_0', 'JOINTS_0', 'WEIGHTS_0'].includes(what)) small = true; }
  const meshes = m.meshes.map((parts) => ({ primitives: parts.map((p) => ({ attributes: Object.fromEntries([...p.corners].map(([what, l]) => [what, listed(l)])), indices: p.order ? listed(p.order) : undefined, mode: p.mode, material: p.material })) }));
  const skins = m.skins.map((s) => ({ joints: s.joints, inverseBindMatrices: s.matrices ? listed(s.matrices) : undefined }));
  const animations = m.moves.map((a) => ({ name: a.name, samplers: a.tracks.map((t) => ({ input: listed(t.times, false, true), output: listed(t.values), interpolation: t.how })), channels: a.tracks.map((t, sampler) => ({ sampler, target: { node: t.node, path: t.path } })) }));
  const images: Doc[] = [];
  for (const p of m.pictures) { const { type, bytes } = await pictureOnly(p.bytes, MODEL.side); images.push({ bufferView: block(bytes), mimeType: type }); }
  const text = JSON.stringify([m.materials, m.laid]), uses = [...READS.filter((x) => text.includes(`"${x}"`)), ...(small ? ['KHR_mesh_quantization'] : [])], some = <T>(of: T[]): T[] | undefined => (of.length ? of : undefined);
  const doc = {
    asset: { version: '2.0', copyright: m.words }, extensionsUsed: some(uses), extensionsRequired: small ? ['KHR_mesh_quantization'] : undefined,
    scene: 0, scenes: [{ nodes: m.roots }], nodes: m.nodes, meshes, skins: some(skins), animations: some(animations),
    materials: some(m.materials), textures: some(m.laid), samplers: some(m.samplers), images: some(images), accessors, bufferViews, buffers: [{ byteLength: at }],
  };
  const part = (type: number, bytes: Buffer, fill: number): Buffer => { const head = Buffer.alloc(8), rest = Buffer.alloc((4 - (bytes.length % 4)) % 4, fill); head.writeUInt32LE(bytes.length + rest.length, 0); head.writeUInt32LE(type, 4); return Buffer.concat([head, bytes, rest]); };
  const index = Buffer.from(JSON.stringify(doc));
  if (index.length > MODEL.index) throw long();
  const head = Buffer.alloc(12), body = [part(JSON_PART, index, 0x20), part(BIN_PART, Buffer.concat(blocks), 0)];
  head.writeUInt32LE(GLTF, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + body[0].length + body[1].length, 8);
  return Buffer.concat([head, ...body]);
}
