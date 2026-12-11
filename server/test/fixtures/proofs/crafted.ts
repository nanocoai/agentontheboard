// Crafted proof "photos" (test/proofs.test.ts): small files made to cost a reader much time or memory, made here
// rather than kept as files (one of them is 5 MB). Each stands for a way a file can lie about itself: a JPEG whose
// scan has no data and lists one component 255 times, a JPEG or PNG of very many tiny parts, a PNG that declares one
// very wide row, and an interlaced PNG (which the hash does not read).
import { crc32, deflateSync } from 'node:zlib';

const segment = (marker: number, data: Buffer): Buffer => {
  const h = Buffer.alloc(4); h[0] = 0xff; h[1] = marker; h.writeUInt16BE(data.length + 2, 2);
  return Buffer.concat([h, data]);
};
/** A JPEG of `width` x `height` with no coded data: its scan lists the frame's one component `ns` times, and its
 *  Huffman tables have one 16-bit code (all zeros), for DC size `dcSize`. A few hundred bytes. */
export function hollowJpeg(width: number, height: number, ns: number, dcSize = 255): Buffer {
  const sof = Buffer.alloc(9);
  sof[0] = 8; sof.writeUInt16BE(height, 1); sof.writeUInt16BE(width, 3); sof[5] = 1; sof[6] = 1; sof[7] = 0x11; sof[8] = 0;
  const table = (tc: number, value: number): Buffer => { const t = Buffer.alloc(18); t[0] = tc; t[16] = 1; t[17] = value; return t; };
  const sos = Buffer.alloc(1 + ns * 2 + 3);
  sos[0] = ns;
  for (let k = 0; k < ns; k++) { sos[1 + k * 2] = 1; sos[2 + k * 2] = 0; }
  sos[2 + ns * 2] = 63;
  return Buffer.concat([Buffer.from([0xff, 0xd8]), segment(0xc0, sof), segment(0xc4, Buffer.concat([table(0x00, dcSize), table(0x10, 0x0f)])), segment(0xda, sos), Buffer.from([0xff, 0xd9])]);
}
/** A JPEG of about `bytes` bytes: a tiny picture after very many empty 4-byte segments. */
export function manySegmentsJpeg(bytes = 5 * 1024 * 1024): Buffer {
  const base = hollowJpeg(16, 16, 1);
  const n = Math.floor((bytes - base.length) / 4), filler = Buffer.alloc(n * 4);
  for (let i = 0; i < filler.length; i += 4) { filler[i] = 0xff; filler[i + 1] = 0xf0; filler[i + 3] = 2; }
  return Buffer.concat([base.subarray(0, 2), filler, base.subarray(2)]);
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([head, data, crc]);
}
const ihdr = (w: number, h: number, depth: number, colour: number, interlace = 0): Buffer => {
  const d = Buffer.alloc(13); d.writeUInt32BE(w, 0); d.writeUInt32BE(h, 4); d[8] = depth; d[9] = colour; d[12] = interlace;
  return pngChunk('IHDR', d);
};
/** A PNG of `w` x `h` whose rows are all zeros (deflate makes them about a thousand times smaller). */
export function zeroPng(w: number, h: number, depth = 16, colour = 6): Buffer {
  const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[colour];
  const raw = Buffer.alloc((Math.ceil((w * channels * depth) / 8) + 1) * h);
  return Buffer.concat([PNG_SIGNATURE, ihdr(w, h, depth, colour), pngChunk('IDAT', deflateSync(raw, { level: 9 })), pngChunk('IEND', Buffer.alloc(0))]);
}
/** A PNG of about `bytes` bytes: a tiny picture after very many empty chunks. */
export function manyChunksPng(bytes = 5 * 1024 * 1024): Buffer {
  const empty = pngChunk('aaAa', Buffer.alloc(0)), n = Math.floor((bytes - 200) / empty.length);
  const many = Buffer.alloc(n * empty.length);
  for (let i = 0; i < n; i++) empty.copy(many, i * empty.length);
  return Buffer.concat([PNG_SIGNATURE, ihdr(16, 16, 8, 0), many, zeroPng(16, 16, 8, 0).subarray(8 + 25)]);
}
/** A made-up picture (a bright panel on a gradient, 96 x 64, RGB) as a PNG, plain or Adam7-interlaced, with a text
 *  chunk `note` (another note: another file, the same picture). Its IDAT is split in chunks of `idat` bytes. */
export function picturePng(interlaced: boolean, note: string, idat = 1 << 20): Buffer {
  const w = 96, h = 64;
  const px = (x: number, y: number): number[] => { const on = x > 20 && x < 70 && y > 10 && y < 50; return [on ? 230 : 30 + y, on ? 230 : 40, on ? 210 : 80 + x]; };
  const rows: Buffer[] = [];
  const pass = (x0: number, y0: number, dx: number, dy: number): void => {
    const pw = Math.ceil((w - x0) / dx), ph = Math.ceil((h - y0) / dy);
    if (pw <= 0 || ph <= 0) return;
    for (let j = 0; j < ph; j++) rows.push(Buffer.from([0, ...Array.from({ length: pw }, (_, i) => px(x0 + i * dx, y0 + j * dy)).flat()]));
  };
  if (interlaced) for (const [x0, y0, dx, dy] of [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]]) pass(x0, y0, dx, dy);
  else pass(0, 0, 1, 1);
  const z = deflateSync(Buffer.concat(rows)), idats: Buffer[] = [];
  for (let i = 0; i < z.length; i += idat) idats.push(pngChunk('IDAT', z.subarray(i, i + idat)));
  return Buffer.concat([PNG_SIGNATURE, ihdr(w, h, 8, 2, interlaced ? 1 : 0), pngChunk('tEXt', Buffer.from(`Comment\0${note}`, 'latin1')), ...idats, pngChunk('IEND', Buffer.alloc(0))]);
}
