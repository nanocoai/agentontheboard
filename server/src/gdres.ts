// SPDX-License-Identifier: Apache-2.0
// Reads Godot 4 binary resources (RSRC, and RSCC when compressed) the way Godot's own loader does
// (core/io/resource_format_binary.cpp): the header, the string table, the resources it uses from other files and
// every value stored in the resources inside it. A content pack is checked with this before a client loads anything
// from it (pck.ts). Nothing here loads, builds or runs what it reads. The client holds a GDScript copy
// (client/app/packs/pack_guard.gd); the shared cases in spec/v0/pack-checks keep the two in step.
import { gunzipSync, inflateSync, zstdDecompressSync } from 'node:zlib';

export class ResourceError extends Error {}

/** A value as stored, reduced to what the checks need. Numbers and packed arrays other than strings and int32s are skipped. */
export type Value =
  | { k: 'nil' } | { k: 'bool'; v: boolean } | { k: 'int'; v: number } | { k: 'num' } | { k: 'str'; v: string }
  | { k: 'path'; names: string[]; subnames: string[]; absolute: boolean }
  | { k: 'obj'; kind: 'empty' } | { k: 'obj'; kind: 'internal'; index: number } | { k: 'obj'; kind: 'ext'; index: number }
  | { k: 'obj'; kind: 'inline'; type: string; path: string }
  | { k: 'arr'; v: Value[] } | { k: 'dict'; v: Array<[Value, Value]> }
  | { k: 'strs'; v: string[] } | { k: 'ints'; v: Int32Array } | { k: 'data' } | { k: 'callable' } | { k: 'signal' };

export interface ExtRef { type: string; path: string; uid: bigint }
export interface IntResource { path: string; type: string; props: Array<[string, Value]> }
export interface ResourceRead {
  /** The main resource's type. */
  type: string;
  formatVersion: number;
  /** The file's own UID, -1n when it has none. */
  uid: bigint;
  importMetadataOffset: bigint;
  scriptClass: string | null;
  ext: ExtRef[];
  /** The resources inside the file, the main one last. */
  resources: IntResource[];
}

export const NO_UID = -1n;
export const FORMAT_VERSION_MAX = 6;
const MAX_DEPTH = 64;

// variant tags (resource_format_binary.cpp)
const T = {
  NIL: 1, BOOL: 2, INT: 3, FLOAT: 4, STRING: 5, VECTOR2: 10, RECT2: 11, VECTOR3: 12, PLANE: 13, QUATERNION: 14, AABB: 15,
  BASIS: 16, TRANSFORM3D: 17, TRANSFORM2D: 18, COLOR: 20, NODE_PATH: 22, RID: 23, OBJECT: 24, INPUT_EVENT: 25,
  DICTIONARY: 26, ARRAY: 30, BYTES: 31, INT32S: 32, FLOAT32S: 33, STRINGS: 34, VECTOR3S: 35, COLORS: 36, VECTOR2S: 37,
  INT64: 40, DOUBLE: 41, CALLABLE: 42, SIGNAL: 43, STRING_NAME: 44, VECTOR2I: 45, RECT2I: 46, VECTOR3I: 47, INT64S: 48,
  FLOAT64S: 49, VECTOR4: 50, VECTOR4I: 51, PROJECTION: 52, VECTOR4S: 53,
} as const;

// Godot unpacks each block into a buffer of the block's size: a block that unpacks to more does not unpack.
const unpackers: Record<number, (b: Buffer, max: number) => Buffer> = {
  1: (b, max) => inflateSync(b, { maxOutputLength: max }),
  2: (b, max) => zstdDecompressSync(b, { maxOutputLength: max }),
  3: (b, max) => gunzipSync(b, { maxOutputLength: max }),
};

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/**
 * Bytes as text when they are plain UTF-8: valid, with no NUL byte and no byte order mark at the start; null when not.
 * Godot reads other text in its own way (it ends a string at a NUL and drops a byte order mark at the start), so the
 * checks refuse it instead of guessing what Godot will see.
 */
export function plainUtf8(b: Uint8Array): string | null {
  if (b.includes(0) || (b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf)) return null;
  try { return utf8.decode(b); } catch { return null; }
}

/** Unpacks a Godot compressed file (RSCC): mode, block size, total size, block sizes, blocks. */
export function unpackRscc(b: Buffer): Buffer {
  if (b.length < 16) throw new ResourceError('compressed resource ends early');
  const mode = b.readUInt32LE(4), block = b.readUInt32LE(8), total = b.readUInt32LE(12);
  const unpack = unpackers[mode];
  if (!unpack) throw new ResourceError(`compression mode ${mode} is not accepted (deflate, zstd or gzip)`);
  if (block === 0 || total > 512 * 1024 * 1024) throw new ResourceError('compressed resource has a bad size');
  const count = Math.floor(total / block) + 1;
  let at = 16 + count * 4;
  if (at > b.length) throw new ResourceError('compressed resource ends early');
  const out: Buffer[] = [];
  let got = 0;
  for (let i = 0; i < count; i++) {
    const csize = b.readUInt32LE(16 + i * 4);
    if (at + csize > b.length) throw new ResourceError('compressed resource ends early');
    const want = i === count - 1 ? total - got : block;
    if (want > 0) {
      let d: Buffer;
      try { d = unpack(b.subarray(at, at + csize), want); } catch { throw new ResourceError('compressed block does not unpack'); }
      if (d.length !== want) throw new ResourceError('compressed block has the wrong size');
      out.push(d); got += d.length;
    }
    at += csize;
  }
  return Buffer.concat(out, total);
}

class Reader {
  p = 0;
  real = 4;
  formatVersion = 0;
  strings: string[] = [];
  extCount = 0;
  intCount = 0;
  readonly b: Buffer;
  constructor(b: Buffer) { this.b = b; }
  need(n: number): void { if (!(n >= 0) || this.p + n > this.b.length) throw new ResourceError('resource ends early'); }
  skip(n: number): void { this.need(n); this.p += n; }
  u16(): number { this.need(2); const v = this.b.readUInt16LE(this.p); this.p += 2; return v; }
  u32(): number { this.need(4); const v = this.b.readUInt32LE(this.p); this.p += 4; return v; }
  i32(): number { this.need(4); const v = this.b.readInt32LE(this.p); this.p += 4; return v; }
  u64(): bigint { this.need(8); const v = this.b.readBigUInt64LE(this.p); this.p += 8; return v; }
  /** The next n bytes as text: the closing NULs Godot stores are dropped, and the rest must be plain UTF-8. */
  text(n: number): string {
    this.need(n);
    let e = this.p + n;
    while (e > this.p && this.b[e - 1] === 0) e--;
    const s = plainUtf8(this.b.subarray(this.p, e));
    if (s === null) throw new ResourceError('a string that is not plain UTF-8');
    this.p += n;
    return s;
  }
  /** A length-prefixed UTF-8 string (Godot stores the closing NUL too). */
  ustr(): string {
    const n = this.u32();
    if (n > 1 << 24) throw new ResourceError('resource string too long');
    return this.text(n);
  }
  /** A string-table index, or an inline string when the top bit is set. */
  sname(): string {
    const id = this.u32();
    if (id & 0x80000000) return this.text(id & 0x7fffffff);
    if (id >= this.strings.length) throw new ResourceError('string index outside the string table');
    return this.strings[id];
  }
  count(elem: number): number {
    const n = this.u32();
    if (n * elem > this.b.length - this.p) throw new ResourceError('array longer than the resource');
    return n;
  }

  value(depth = 0): Value {
    if (depth > MAX_DEPTH) throw new ResourceError('values nested too deep');
    const tag = this.u32(), R = this.real;
    switch (tag) {
      case T.NIL: return { k: 'nil' };
      case T.BOOL: return { k: 'bool', v: this.u32() !== 0 };
      case T.INT: return { k: 'int', v: this.i32() };
      case T.INT64: { this.need(8); const v = Number(this.b.readBigInt64LE(this.p)); this.p += 8; return { k: 'int', v }; }
      case T.FLOAT: this.skip(R); return { k: 'num' };
      case T.DOUBLE: this.skip(8); return { k: 'num' };
      case T.STRING: case T.STRING_NAME: return { k: 'str', v: this.ustr() };
      case T.VECTOR2: this.skip(2 * R); return { k: 'num' };
      case T.VECTOR2I: this.skip(8); return { k: 'num' };
      case T.RECT2: case T.PLANE: case T.QUATERNION: case T.VECTOR4: this.skip(4 * R); return { k: 'num' };
      case T.RECT2I: case T.VECTOR4I: case T.COLOR: this.skip(16); return { k: 'num' };
      case T.VECTOR3: this.skip(3 * R); return { k: 'num' };
      case T.VECTOR3I: this.skip(12); return { k: 'num' };
      case T.AABB: case T.TRANSFORM2D: this.skip(6 * R); return { k: 'num' };
      case T.BASIS: this.skip(9 * R); return { k: 'num' };
      case T.TRANSFORM3D: this.skip(12 * R); return { k: 'num' };
      case T.PROJECTION: this.skip(16 * R); return { k: 'num' };
      case T.RID: this.skip(4); return { k: 'num' };
      case T.NODE_PATH: {
        const names = this.u16(); let subs = this.u16();
        const absolute = (subs & 0x8000) !== 0;
        subs &= 0x7fff;
        if (this.formatVersion < 3) subs += 1;
        const n: string[] = [], s: string[] = [];
        for (let i = 0; i < names; i++) n.push(this.sname());
        for (let i = 0; i < subs; i++) s.push(this.sname());
        return { k: 'path', names: n, subnames: s, absolute };
      }
      case T.OBJECT: {
        const kind = this.u32();
        if (kind === 0) return { k: 'obj', kind: 'empty' };
        if (kind === 2) return { k: 'obj', kind: 'internal', index: this.u32() };
        if (kind === 3) return { k: 'obj', kind: 'ext', index: this.u32() };
        if (kind === 1) { const type = this.ustr(); return { k: 'obj', kind: 'inline', type, path: this.ustr() }; }
        throw new ResourceError(`unknown object kind ${kind}`);
      }
      case T.CALLABLE: return { k: 'callable' };
      case T.SIGNAL: return { k: 'signal' };
      case T.DICTIONARY: {
        const n = this.u32() & 0x7fffffff;
        if (n * 8 > this.b.length - this.p) throw new ResourceError('dictionary longer than the resource');
        const v: Array<[Value, Value]> = [];
        for (let i = 0; i < n; i++) { const key = this.value(depth + 1); v.push([key, this.value(depth + 1)]); }
        return { k: 'dict', v };
      }
      case T.ARRAY: {
        const n = this.u32() & 0x7fffffff;
        if (n * 4 > this.b.length - this.p) throw new ResourceError('array longer than the resource');
        const v: Value[] = [];
        for (let i = 0; i < n; i++) v.push(this.value(depth + 1));
        return { k: 'arr', v };
      }
      case T.BYTES: { const n = this.count(1); this.skip(n); this.skip((4 - (n % 4)) % 4); return { k: 'data' }; }
      case T.INT32S: { const n = this.count(4); const v = new Int32Array(n); for (let i = 0; i < n; i++) v[i] = this.b.readInt32LE(this.p + i * 4); this.p += n * 4; return { k: 'ints', v }; }
      case T.FLOAT32S: { const n = this.count(4); this.skip(n * 4); return { k: 'data' }; }
      case T.INT64S: case T.FLOAT64S: { const n = this.count(8); this.skip(n * 8); return { k: 'data' }; }
      case T.STRINGS: { const n = this.count(4); const v: string[] = []; for (let i = 0; i < n; i++) v.push(this.ustr()); return { k: 'strs', v }; }
      case T.VECTOR2S: { const n = this.count(2 * R); this.skip(n * 2 * R); return { k: 'data' }; }
      case T.VECTOR3S: { const n = this.count(3 * R); this.skip(n * 3 * R); return { k: 'data' }; }
      case T.COLORS: { const n = this.count(16); this.skip(n * 16); return { k: 'data' }; }
      case T.VECTOR4S: { const n = this.count(4 * R); this.skip(n * 4 * R); return { k: 'data' }; }
      case T.INPUT_EVENT: throw new ResourceError('input events are not accepted');
      default: throw new ResourceError(`unknown value tag ${tag}`);
    }
  }
}

/** Reads a whole binary resource file: header, tables and every stored value. Throws ResourceError when it cannot. */
export function readResource(raw: Buffer): ResourceRead {
  const magic = raw.subarray(0, 4).toString('latin1');
  if (magic !== 'RSRC' && magic !== 'RSCC') throw new ResourceError('not a binary Godot resource');
  // A plain file's offsets count from its first byte (the magic); a compressed file's count inside the unpacked
  // stream, which starts after the RSCC header.
  const b = magic === 'RSCC' ? unpackRscc(raw) : raw.subarray(4);
  const shift = magic === 'RSCC' ? 0 : 4;
  const r = new Reader(b);
  if (r.u32() !== 0) throw new ResourceError('big-endian resources are not accepted');
  r.u32(); // real64 (the flags below decide)
  r.u32(); r.u32(); // engine major, minor
  r.formatVersion = r.u32();
  if (r.formatVersion > FORMAT_VERSION_MAX) throw new ResourceError(`resource format ${r.formatVersion} is newer than this reader`);
  const type = r.ustr();
  const importMetadataOffset = r.u64();
  const flags = r.u32();
  if (flags & ~0xf) throw new ResourceError(`unknown resource flags ${flags}`);
  const namedIds = (flags & 1) !== 0, uids = (flags & 2) !== 0;
  r.real = flags & 4 ? 8 : 4;
  const rawUid = r.u64();
  const uid = uids ? BigInt.asIntN(64, rawUid) : NO_UID;
  const scriptClass = flags & 8 ? r.ustr() : null;
  r.skip(11 * 4);
  const ns = r.count(4);
  for (let i = 0; i < ns; i++) r.strings.push(r.ustr());
  const ne = r.count(8);
  const ext: ExtRef[] = [];
  for (let i = 0; i < ne; i++) {
    const t = r.ustr(), path = r.ustr();
    ext.push({ type: t, path, uid: uids ? BigInt.asIntN(64, r.u64()) : NO_UID });
  }
  const ni = r.count(12);
  const ints: Array<{ path: string; offset: bigint }> = [];
  for (let i = 0; i < ni; i++) { const path = r.ustr(); ints.push({ path, offset: r.u64() }); }
  r.extCount = ne; r.intCount = ni;
  const resources: IntResource[] = [];
  for (const ir of ints) {
    const at = Number(ir.offset) - shift;
    if (!(at >= 0 && at < b.length)) throw new ResourceError('internal resource outside the file');
    r.p = at;
    const t = r.ustr();
    const pc = r.count(8);
    const props: Array<[string, Value]> = [];
    for (let j = 0; j < pc; j++) {
      const name = r.sname();
      if (!name) throw new ResourceError('a property without a name');
      props.push([name, r.value()]);
    }
    resources.push({ path: ir.path, type: t, props });
  }
  if (!namedIds && resources.length > 1) throw new ResourceError('resources without named scene ids (an old format) are not accepted');
  return { type, formatVersion: r.formatVersion, uid, importMetadataOffset, scriptClass, ext, resources };
}

/**
 * Godot's text form of a UID (uid://...) to its number, as ResourceUID::text_to_id does it: base 34, most
 * significant first, letters before digits (a = 0 ... y = 24, 0 = 25 ... 8 = 33). NO_UID when it is not one.
 */
export function uidFromText(text: string): bigint {
  if (!text.startsWith('uid://') || text === 'uid://<invalid>') return NO_UID;
  let v = 0n;
  for (const c of text.slice(6)) {
    const code = c.charCodeAt(0);
    if (code >= 97 && code <= 122) v = v * 34n + BigInt(code - 97);
    else if (code >= 48 && code <= 57) v = v * 34n + BigInt(code - 48 + 25);
    else return NO_UID;
    v &= 0xffffffffffffffffn;
  }
  return v & 0x7fffffffffffffffn;
}

/** Every value inside a value, itself included, depth first. */
export function* walk(v: Value): Generator<Value> {
  yield v;
  if (v.k === 'arr') for (const x of v.v) yield* walk(x);
  else if (v.k === 'dict') for (const [a, b] of v.v) { yield* walk(a); yield* walk(b); }
}
