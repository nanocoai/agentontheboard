// A picture that somebody sends for a look (spec/docs/looks.md), and one inside a 3D model (model.ts): what it is by its
// bytes, never by what its sender calls it, how large it is, and a copy with nothing in it but the picture. A photo of a
// phone also says where it was taken, and everybody in the office may read these files. JPEG and PNG are read as proof
// photos are (activity/image.ts); WebP, which the pages send, here.
import { photoInfo, sniff, stripMetadata, thousands, PhotoError } from '../activity/image.ts';

export type PictureType = 'image/webp' | 'image/png' | 'image/jpeg';
export interface Picture { type: PictureType; width: number; height: number }

/** Why a file is not taken, in one plain sentence for whoever sent it, and the HTTP status that says so. */
export class FileError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(message: string, status = 422, code = 'invalid') { super(message); this.name = 'FileError'; this.status = status; this.code = code; }
}

interface Part { id: string; at: number; end: number; data: Buffer }
const isWebp = (b: Buffer): boolean => b.length > 20 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP';
const broken = (): FileError => new FileError('The picture cannot be read.');

/** The type of a picture by its first bytes, or null. */
export const pictureType = (b: Buffer): PictureType | null => (isWebp(b) ? 'image/webp' : sniff(b));

/** The parts of a WebP file, each inside it. */
function webpParts(b: Buffer): Part[] {
  const out: Part[] = [], all = b.readUInt32LE(4) + 8;
  if (all > b.length) throw broken();
  for (let at = 12; at + 8 <= all;) {
    const size = b.readUInt32LE(at + 4), end = at + 8 + size;
    if (end > all || out.length > 50) throw broken();
    out.push({ id: b.toString('latin1', at, at + 4), at, end, data: b.subarray(at + 8, end) });
    at = end + (size & 1);
  }
  return out;
}
/** The size that a part of a WebP says: the picture's own (VP8 with loss, VP8L without), or that of the file (VP8X). */
function webpSize({ id, data: d }: Part): { width: number; height: number } | null {
  if (id === 'VP8 ' && d.length >= 10 && d[3] === 0x9d && d[4] === 0x01 && d[5] === 0x2a) return { width: d.readUInt16LE(6) & 0x3fff, height: d.readUInt16LE(8) & 0x3fff };
  if (id === 'VP8L' && d.length >= 5 && d[0] === 0x2f) { const n = d.readUInt32LE(1); return { width: (n & 0x3fff) + 1, height: ((n >>> 14) & 0x3fff) + 1 }; }
  if (id === 'VP8X' && d.length >= 10) return { width: d.readUIntLE(4, 3) + 1, height: d.readUIntLE(7, 3) + 1 };
  return null;
}
const ALPHA = 0x10;
/** A still WebP: its size, and what draws it (the file's head, how clear each point is, the picture). */
function webp(b: Buffer): { picture: Picture; parts: Part[] } {
  const parts = webpParts(b), drawn = parts.filter((p) => p.id === 'VP8 ' || p.id === 'VP8L'), head = parts.find((p) => p.id === 'VP8X');
  if (parts.some((p) => p.id === 'ANIM' || p.id === 'ANMF')) throw new FileError('This picture moves. Only still ones are taken.');
  const size = drawn.length === 1 ? webpSize(drawn[0]) : null, said = head ? webpSize(head) : size;
  // a head that says another size than the picture: no browser shows it
  if (!size || !said || !size.width || !size.height || said.width !== size.width || said.height !== size.height) throw broken();
  return { picture: { type: 'image/webp', ...size }, parts: [head, head && parts.find((p) => p.id === 'ALPH'), drawn[0]].filter((p): p is Part => !!p) };
}
const part = (id: string, data: Buffer): Buffer => { const head = Buffer.alloc(8); head.write(id, 0, 'latin1'); head.writeUInt32LE(data.length, 4); return Buffer.concat([head, data, Buffer.alloc(data.length & 1)]); };

/** What a picture is, at most `side` points wide and tall. Throws FileError for one that is larger or cannot be read. */
export function pictureInfo(b: Buffer, side: number): Picture {
  const type = pictureType(b);
  if (!type) throw new FileError('A picture is a WebP, a PNG, a JPEG or an SVG.', 415, 'invalid');
  if (type === 'image/webp') {
    const { picture } = webp(b);
    if (picture.width > side || picture.height > side) throw new FileError(`The picture is wider or taller than ${thousands(side)} pixels.`);
    return picture;
  }
  try { const { width, height } = photoInfo(b, { side, pixels: side * side }); return { type, width, height }; }
  catch (e) { throw e instanceof PhotoError ? new FileError(e.message.replace('The photo', 'The picture')) : broken(); }
}

/** A copy with nothing but the picture in it: no place, no camera, no names, nothing after its end. */
export async function pictureOnly(b: Buffer, side: number): Promise<{ type: PictureType; bytes: Buffer }> {
  const { type } = pictureInfo(b, side);
  if (type !== 'image/webp') try { return { type, bytes: await stripMetadata(b, photoInfo(b, { side, pixels: side * side })) }; } catch { throw broken(); }
  const kept = webp(b).parts.map(({ id, data }) => {
    if (id !== 'VP8X') return part(id, data);
    const head = Buffer.from(data.subarray(0, 10));
    head[0] &= ALPHA;
    return part(id, head);
  });
  const body = Buffer.concat([Buffer.from('WEBP', 'latin1'), ...kept]), head = Buffer.alloc(8);
  head.write('RIFF', 0, 'latin1'); head.writeUInt32LE(body.length, 4);
  return { type, bytes: Buffer.concat([head, body]) };
}
