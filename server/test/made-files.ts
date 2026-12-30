// Files for the tests of looks, made here: pictures (PNG, WebP), and 3D models (.glb) with a way to make them wrong.
import { deflateSync, crc32 } from 'node:zlib';

/** One part of a PNG. */
export const pngPart = (type: string, data: Buffer): Buffer => { const head = Buffer.alloc(8), crc = Buffer.alloc(4); head.writeUInt32BE(data.length, 0); head.write(type, 4, 'latin1'); crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0); return Buffer.concat([head, data, crc]); };
/** A PNG of one colour, with more parts between its head and its picture. */
export function png(wide = 8, tall = 8, more: Buffer[] = []): Buffer {
  const head = Buffer.alloc(13); head.writeUInt32BE(wide, 0); head.writeUInt32BE(tall, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pngPart('IHDR', head), ...more, pngPart('IDAT', deflateSync(Buffer.alloc((wide * 3 + 1) * tall))), pngPart('IEND', Buffer.alloc(0))]);
}
/** A JPEG that says this size: its parts as a reader needs them, and nearly no picture. */
export function jpeg(wide: number, tall: number): Buffer {
  const part = (marker: number, data: Buffer): Buffer => { const h = Buffer.from([0xff, marker, 0, 0]); h.writeUInt16BE(data.length + 2, 2); return Buffer.concat([h, data]); }, frame = Buffer.from([8, 0, 0, 0, 0, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0]);
  frame.writeUInt16BE(tall, 1); frame.writeUInt16BE(wide, 3);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), part(0xc0, frame), part(0xdb, Buffer.alloc(65, 1)), part(0xc4, Buffer.alloc(18)), part(0xda, Buffer.from([1, 1, 0, 0, 63, 0])), Buffer.from([0x12, 0x34, 0xff, 0xd9])]);
}
export const riff = (...parts: Array<[string, Buffer]>): Buffer => {
  const body = Buffer.concat([Buffer.from('WEBP'), ...parts.flatMap(([id, d]) => { const h = Buffer.alloc(8); h.write(id, 0, 'latin1'); h.writeUInt32LE(d.length, 4); return [h, d, Buffer.alloc(d.length & 1)]; })]), head = Buffer.alloc(8);
  head.write('RIFF', 0, 'latin1'); head.writeUInt32LE(body.length, 4); return Buffer.concat([head, body]);
};
/** The picture part of a WebP without loss of this size (its points do not matter here). */
export const points = (wide: number, tall: number): Buffer => { const b = Buffer.alloc(12); b[0] = 0x2f; b.writeUInt32LE((wide - 1) | ((tall - 1) << 14), 1); return b; };
export const webpHead = (wide: number, tall: number, flags: number): Buffer => { const b = Buffer.alloc(10); b[0] = flags; b.writeUIntLE(wide - 1, 4, 3); b.writeUIntLE(tall - 1, 7, 3); return b; };

export type Doc = Record<string, any>;
const pad = (b: Buffer, with_: number): Buffer => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, with_)]);
/** A .glb of this index and data. */
export function glb(doc: unknown, data: Buffer = Buffer.alloc(0)): Buffer {
  const index = pad(Buffer.from(JSON.stringify(doc)), 0x20), bin = pad(data, 0), parts = [index, ...(bin.length ? [bin] : [])], head = Buffer.alloc(12);
  const out = parts.flatMap((p, i) => { const h = Buffer.alloc(8); h.writeUInt32LE(p.length, 0); h.writeUInt32LE(i ? 0x004e4942 : 0x4e4f534a, 4); return [h, p]; });
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + out.reduce((n, b) => n + b.length, 0), 8);
  return Buffer.concat([head, ...out]);
}
/** The index and the data of a .glb. */
export function inside(b: Buffer): { doc: Doc; data: Buffer } {
  const size = b.readUInt32LE(12);
  return { doc: JSON.parse(b.toString('utf8', 20, 20 + size)) as Doc, data: b.subarray(28 + size) };
}
/** A model of `n` triangles that share three corners, with a picture on it and one bone; `change` makes it wrong. `more`: bytes
 *  at the end of its data, from `doc.at` on. */
export function model(n = 2, change: (doc: Doc, data: Buffer) => void = () => {}, { picture = png(16, 16), more = Buffer.alloc(0) }: { picture?: Buffer; more?: Buffer } = {}): Buffer {
  const corners = Buffer.alloc(36), order = Buffer.alloc(n * 6);
  [0, 0, 0, 1, 0, 0, 0, 1, 0].forEach((v, i) => corners.writeFloatLE(v, i * 4));
  for (let i = 0; i < n * 3; i++) order.writeUInt16LE(i % 3, i * 2);
  // (a word before the bones of the three corners, so that a test finds them)
  const bones = Buffer.concat([Buffer.from('JOIN'), Buffer.alloc(12), ...Array(3).fill(Buffer.from([255, 0, 0, 0]))]);
  const blocks = [corners, order, picture, bones], at: number[] = [], all: Buffer[] = [];
  let long = 0;
  for (const b of blocks) { at.push(long); const p = pad(b, 0); all.push(p); long += p.length; }
  const data = Buffer.concat([...all, more]);
  const doc: Doc = {
    asset: { version: '2.0', generator: 'a test' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, skin: 0, children: [1] }, { name: 'a bone' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, JOINTS_0: 3, WEIGHTS_0: 4 }, indices: 1, material: 0 }] }], materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], textures: [{ source: 0 }],
    images: [{ bufferView: 2, mimeType: 'image/png' }], skins: [{ joints: [1] }], animations: [{ samplers: [{ input: 2, output: 0 }], channels: [{ sampler: 0, target: { node: 1, path: 'translation' } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }, { bufferView: 1, componentType: 5123, count: n * 3, type: 'SCALAR' }, { bufferView: 0, componentType: 5126, count: 3, type: 'SCALAR' },
      { bufferView: 3, byteOffset: 4, componentType: 5121, count: 3, type: 'VEC4' }, { bufferView: 3, byteOffset: 16, componentType: 5121, count: 3, type: 'VEC4', normalized: true }],
    bufferViews: blocks.map((b, i) => ({ buffer: 0, byteOffset: at[i], byteLength: b.length })), buffers: [{ byteLength: data.length }],
  };
  if (more.length) doc.at = long;
  change(doc, data);
  return glb(doc, data);
}

/** A model of nearly 4 MB: two triangles of a great many corners (what no mesh uses would not be kept: looks/model.ts). */
export function bigModel(n = 300_000): Buffer {
  const corners = Buffer.alloc(n * 12);
  for (let i = 0; i < n * 3; i++) corners.writeFloatLE((i * 7919 % 1000) / 1000, i * 4);
  return model(2, (d) => {
    d.bufferViews.push({ buffer: 0, byteOffset: d.at, byteLength: corners.length });
    d.accessors.push({ bufferView: d.bufferViews.length - 1, componentType: 5126, count: n, type: 'VEC3' });
    d.meshes[0].primitives[0].attributes = { POSITION: d.accessors.length - 1 };
  }, { more: corners });
}
