// Made-up pictures that differ from each other (shot), and photos with the metadata phones, cameras and editing apps
// write, for the tests of the copy without metadata (proofs.test.ts, manager.test.ts, and the hosted world's runtime
// test): a JPEG with EXIF and GPS, XMP, IPTC, a comment, a JFIF thumbnail and a JFXX one, Adobe's segment with more
// than its 12 bytes, a maker's APP15, a JPGn and a reserved segment, a colour profile with words (in two APP2 parts)
// and bytes after its end; a PNG with eXIf (GPS), text, XMP, a time, a chunk of its own, a colour profile with words
// under a name of its own, and bytes after its end. Each piece holds one of METADATA, which no copy may have. Nothing
// here is Node's alone: the hosted test runs it in workerd.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

/** What a copy must not have: each in the photos below, as Latin-1 text (and as UTF-16 in the profile's description). */
export const METADATA = ['SECRET-MAKE', 'SECRET-GPS', 'SECRET-XMP', 'SECRET-IPTC', 'SECRET-NOTE', 'SECRET-THUMB', 'SECRET-JFXX', 'SECRET-ADOBE',
  'SECRET-APP15', 'SECRET-JPG0', 'SECRET-RESERVED', 'SECRET-ICC-DESC', 'SECRET-ICC-COPY', 'SECRET-ICC-DEVICE', 'SECRET-ICC-NAME', 'SECRET-PNG-TEXT',
  'SECRET-PNG-XMP', 'SECRET-PNG-CHUNK', 'SECRET-TRAILER', '2026:12:08 09:30:00'];
/** The colour profile's header fields that name a device and a maker (iccProfile): no copy keeps them. */
export const ICC_DEVICE = { maker: 'SECM', model: 'SECD', creator: 'SECC' } as const;

// ---- the colour profile ----
const latin1 = (s: string): Buffer => Buffer.from(s, 'latin1');
const pad4 = (b: Buffer): Buffer => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]) : b);
const tagData = (type: string, body: Buffer): Buffer => pad4(Buffer.concat([Buffer.from(type, 'latin1'), Buffer.alloc(4), body]));
const fixed = (...v: number[]): Buffer => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeInt32BE(Math.round(x * 65536), i * 4)); return b; };
/** A small ICC profile (v4, a display's, RGB to XYZ) with its colours, a white point (XYZ) and a tone curve (curv),
 *  and with words: a description (mluc, UTF-16), a copyright (text), the device's model (desc), and in its header a
 *  date, the device's maker, model and attributes, the creator and an id. */
export function iccProfile(): Buffer {
  const utf16 = Buffer.from('SECRET-ICC-DESC', 'utf16le').swap16();
  const record = Buffer.alloc(20);
  record.writeUInt32BE(1, 0); record.writeUInt32BE(12, 4); record.write('enUS', 8, 'latin1'); record.writeUInt32BE(utf16.length, 12); record.writeUInt32BE(28, 16);
  const ascii = Buffer.from('SECRET-ICC-DEVICE\0', 'latin1'), count = Buffer.alloc(4);
  count.writeUInt32BE(ascii.length, 0);
  const tags: Array<[string, Buffer]> = [
    ['desc', tagData('mluc', Buffer.concat([record, utf16]))],
    ['cprt', tagData('text', Buffer.from('SECRET-ICC-COPY\0', 'latin1'))],
    ['dmdd', tagData('desc', Buffer.concat([count, ascii, Buffer.alloc(4 + 4 + 2 + 1 + 67)]))],
    ['wtpt', tagData('XYZ ', fixed(0.9642, 1, 0.8249))],
    ['rTRC', tagData('curv', Buffer.from([0, 0, 0, 1, 2, 51]))],
  ];
  const table = 132 + tags.length * 12;
  const size = table + tags.reduce((n, [, d]) => n + d.length, 0);
  const p = Buffer.alloc(size);
  p.writeUInt32BE(size, 0); p.write('lcms', 4, 'latin1'); p.writeUInt32BE(0x04300000, 8); p.write('mntrRGB XYZ ', 12, 'latin1');
  [2026, 12, 8, 9, 30, 0].forEach((v, i) => p.writeUInt16BE(v, 24 + i * 2));
  p.write('acspAPPL', 36, 'latin1'); p.write(ICC_DEVICE.maker, 48, 'latin1'); p.write(ICC_DEVICE.model, 52, 'latin1'); p.fill(7, 56, 64);
  fixed(0.9642, 1, 0.8249).copy(p, 68); p.write(ICC_DEVICE.creator, 80, 'latin1'); p.fill(9, 84, 100);
  p.writeUInt32BE(tags.length, 128);
  let at = table;
  tags.forEach(([sig, d], i) => { const e = 132 + i * 12; p.write(sig, e, 'latin1'); p.writeUInt32BE(at, e + 4); p.writeUInt32BE(d.length, e + 8); d.copy(p, at); at += d.length; });
  return p;
}
/** A colour profile with a tag of each colour type a copy keeps (XYZ, sf32, ui32, uf32, ui16, ui08, curv, para, chrm,
 *  cicp, meas, sig, mAB and mBA with all their kinds of parts, mft2, mft1), texts (mluc, desc, text) and a maker's own
 *  type; with `words`, words wherever a profile has room for them: its header's software, date, device and id fields,
 *  between its tag table and its tags, between its tags and after its end, each tag's reserved bytes and padding,
 *  after a colour's numbers, between a mAB's parts, in a grid's unused places, and the texts. Without `words`, zeros
 *  there: the same profile as its copy must be. `extra`: tags after these. */
export function iccEvery(words: boolean, extra: Array<[string, Buffer]> = []): Buffer {
  const w = (n: number, s = 'SECRET-ICC-WORDS '): Buffer => (words ? Buffer.from(s.repeat(Math.ceil(n / s.length)).slice(0, n), 'latin1') : Buffer.alloc(n));
  const u8 = (...v: number[]): Buffer => Buffer.from(v);
  const u16 = (...v: number[]): Buffer => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16BE(x, i * 2)); return b; };
  const u32 = (...v: number[]): Buffer => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32BE(x, i * 4)); return b; };
  const numbers = (n: number): Buffer => Buffer.from(Array.from({ length: n }, (_, k) => (k * 37 + 11) & 0xff));
  /** a tag's type and its reserved bytes */
  const head = (type: string): Buffer => Buffer.concat([latin1(type), w(4)]);
  const curv = (...v: number[]): Buffer => Buffer.concat([head('curv'), u32(v.length), u16(...v)]);
  const para = (fn: number, ...v: number[]): Buffer => Buffer.concat([head('para'), u16(fn), w(2), fixed(...v)]);
  const pad = (b: Buffer): Buffer => (b.length % 4 ? Buffer.concat([b, w(4 - (b.length % 4))]) : b);
  /** a grid (CLUT) of a mAB or mBA: its points for each input (of 16 places), the bytes of a number, its numbers */
  const grid = (points: number[], bytes: number, o: number): Buffer => Buffer.concat([u8(...points), w(16 - points.length), u8(bytes), w(3), numbers(points.reduce((x, y) => x * y, 1) * o * bytes)]);
  /** a mAB or mBA: its parts in this order, each curve and part on a 4-byte boundary, words between the parts */
  const lut = (type: string, i: number, o: number, p: { b?: Buffer[]; matrix?: Buffer; m?: Buffer[]; grid?: Buffer; a?: Buffer[] }): Buffer => {
    const offsets = [0, 0, 0, 0, 0], body: Buffer[] = [];
    let at = 32;
    (['b', 'matrix', 'm', 'grid', 'a'] as const).forEach((k, n) => {
      const v = p[k];
      if (!v) return;
      const bytes = Buffer.concat((Array.isArray(v) ? v : [v]).map(pad));
      offsets[n] = at;
      body.push(bytes, w(4));
      at += bytes.length + 4;
    });
    return Buffer.concat([head(type), u8(i, o), w(2), u32(...offsets), ...body]);
  };
  const mft = (wide: boolean, i: number, o: number, g: number, ins: number, outs: number): Buffer => Buffer.concat([
    head(wide ? 'mft2' : 'mft1'), u8(i, o, g), w(1), fixed(1, 0, 0, 0, 1, 0, 0, 0, 1), wide ? u16(ins, outs) : Buffer.alloc(0),
    numbers((ins * i + g ** i * o + outs * o) * (wide ? 2 : 1)), w(6),
  ]);
  const tags: Array<[string, Buffer]> = [
    ['desc', Buffer.concat([head('mluc'), u32(1, 12), latin1('enUS'), u32(30, 28), w(30)])],
    ['dmdd', Buffer.concat([head('desc'), u32(18), w(18), w(78)])],
    ['cprt', Buffer.concat([head('text'), w(16)])],
    ['priv', Buffer.concat([head('zzzz'), w(20)])],
    ['wtpt', Buffer.concat([head('XYZ '), fixed(0.9642, 1, 0.8249), w(8)])],
    ['chad', Buffer.concat([head('sf32'), fixed(1.04, 0.02, -0.05, 0.03, 0.99, -0.01, -0.01, 0.01, 0.75), w(3)])],
    ['aU32', Buffer.concat([head('ui32'), u32(7, 70000), w(3)])],
    ['aF32', Buffer.concat([head('uf32'), u32(65536, 98304), w(2)])],
    ['aU16', Buffer.concat([head('ui16'), u16(1, 2, 3), w(1)])],
    ['aU08', Buffer.concat([head('ui08'), u8(1, 2, 3)])],
    ['rTRC', Buffer.concat([curv(0, 1000, 65535), w(10)])],
    ['gTRC', Buffer.concat([para(3, 2.4, 0.947, 0.052, 0.077, 0.04), w(4)])],
    ['chrm', Buffer.concat([head('chrm'), u16(3, 2), u32(41943, 21627, 19661, 39322, 9830, 3932), w(4)])],
    ['cicp', Buffer.concat([head('cicp'), u8(12, 13, 0, 1), w(4)])],
    ['meas', Buffer.concat([head('meas'), u32(1), fixed(0, 0, 0), u32(1, 0, 1), w(4)])],
    ['tech', Buffer.concat([head('sig '), latin1('dcam'), w(4)])],
    ['A2B0', lut('mAB ', 3, 3, { b: [curv(), curv(), curv()], matrix: fixed(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0), m: [para(0, 1), para(0, 2.2), para(1, 2.2, 1.1, -0.1)], grid: grid([2, 2, 2], 2, 3), a: [curv(5), curv(6, 7), curv(8)] })],
    ['B2A0', lut('mBA ', 3, 1, { b: [para(4, 2.4, 0.9, 0.1, 0.08, 0.04, 0.01, 0.02), curv(9), curv()], grid: grid([3, 3, 3], 1, 1), a: [curv(1, 2, 3)] })],
    ['A2B1', mft(true, 1, 3, 2, 2, 2)],
    ['B2A1', mft(false, 1, 1, 2, 256, 256)],
    ...extra,
  ];
  const table = 132 + tags.length * 12, entries: Buffer[] = [], body: Buffer[] = [w(16)];
  let at = table + 16;
  tags.forEach(([sig, d], i) => {
    if (i) { body.push(w(8)); at += 8; }
    const e = Buffer.alloc(12); e.write(sig, 0, 'latin1'); e.writeUInt32BE(at, 4); e.writeUInt32BE(d.length, 8);
    entries.push(e);
    const padding = (4 - (d.length % 4)) % 4;
    body.push(d, w(padding));
    at += d.length + padding;
  });
  const header = Buffer.concat([
    u32(at), w(4, 'lcms'), u32(0x04300000), latin1('mntrRGB XYZ '), w(12), latin1('acsp'), w(4, 'APPL'), u32(0),
    w(4, ICC_DEVICE.maker), w(4, ICC_DEVICE.model), w(8), u32(0), fixed(0.9642, 1, 0.8249), w(4, ICC_DEVICE.creator), w(16), w(28), u32(tags.length),
  ]);
  return Buffer.concat([header, ...entries, ...body, w(16)]);
}
/** A profile's tags: signature, type and data. */
export function iccTags(p: Buffer): Array<{ sig: string; type: string; data: Buffer }> {
  return Array.from({ length: p.readUInt32BE(128) }, (_, i) => {
    const e = 132 + i * 12, at = p.readUInt32BE(e + 4), len = p.readUInt32BE(e + 8);
    return { sig: p.toString('latin1', e, e + 4), type: p.toString('latin1', at, at + 4), data: p.subarray(at, at + len) };
  });
}

// ---- EXIF ----
/** A TIFF block like a camera's: its maker, the orientation, the time, and a GPS IFD with a place. Big-endian, as an
 *  iPhone writes it, or `little`, as many Android phones do. */
function exifTiff(orientation: number, little = false): Buffer {
  const b = Buffer.alloc(123);
  const u16 = (v: number, at: number): void => { if (little) b.writeUInt16LE(v, at); else b.writeUInt16BE(v, at); };
  const u32 = (v: number, at: number): void => { if (little) b.writeUInt32LE(v, at); else b.writeUInt32BE(v, at); };
  const entry = (at: number, tag: number, type: number, n: number, value: number): void => { u16(tag, at); u16(type, at + 2); u32(n, at + 4); u32(value, at + 8); };
  b.write(little ? 'II' : 'MM', 0, 'latin1'); u16(42, 2); u32(8, 4);
  u16(4, 8);
  entry(10, 0x010f, 2, 12, 80);
  entry(22, 0x0112, 3, 1, 0); u16(orientation, 30);
  entry(34, 0x0132, 2, 20, 92);
  entry(46, 0x8825, 4, 1, 62);
  u16(1, 62); entry(64, 0x0012, 2, 11, 112);
  b.write('SECRET-MAKE\0', 80, 'latin1'); b.write('2026:12:08 09:30:00\0', 92, 'latin1'); b.write('SECRET-GPS\0', 112, 'latin1');
  return b;
}

// ---- JPEG ----
export const segment = (marker: number, data: Buffer): Buffer => { const h = Buffer.alloc(4); h[0] = 0xff; h[1] = marker; h.writeUInt16BE(data.length + 2, 2); return Buffer.concat([h, data]); };
/** `jpeg` (one that starts with a JFIF segment) as a phone's camera leaves it: EXIF with how the phone was held
 *  (`orientation`, 1 to 8), its maker, the time and the place, then XMP. */
export function cameraJpeg(jpeg: Buffer, orientation: number, little = false): Buffer {
  const app0End = 4 + jpeg.readUInt16BE(4);
  return Buffer.concat([
    jpeg.subarray(0, app0End),
    segment(0xe1, Buffer.concat([latin1('Exif\0\0'), exifTiff(orientation, little)])),
    segment(0xe1, latin1('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta><rdf:Description exif:GPSLatitude="SECRET-XMP"/></x:xmpmeta>')),
    jpeg.subarray(app0End),
  ]);
}
/** `jpeg` (one that starts with a JFIF segment) as a camera and an editing app leave it: its JFIF with a thumbnail,
 *  then a JFXX thumbnail, EXIF (orientation 6, GPS), XMP, the colour profile in two parts, IPTC, Adobe's segment with
 *  words after its 12 bytes, a maker's APP15, a comment, a JPGn segment (0xF0) and a reserved one (0x4F), its own
 *  segments, and bytes after its end. */
export function metadataJpeg(jpeg: Buffer, icc = iccProfile()): Buffer {
  const app0End = 4 + jpeg.readUInt16BE(4);
  const thumb = Buffer.alloc(4 * 4 * 3, latin1('SECRET-THUMB-'));
  const half = 200;
  const iccPart = (seq: number, data: Buffer): Buffer => segment(0xe2, Buffer.concat([latin1('ICC_PROFILE\0'), Buffer.from([seq, 2]), data]));
  return Buffer.concat([
    jpeg.subarray(0, 2),
    segment(0xe0, Buffer.concat([latin1('JFIF\0'), Buffer.from([1, 1, 1, 0, 72, 0, 72, 4, 4]), thumb])),
    segment(0xe0, Buffer.concat([latin1('JFXX\0'), Buffer.from([0x10]), latin1('SECRET-JFXX thumbnail of the whole photo')])),
    segment(0xe1, Buffer.concat([latin1('Exif\0\0'), exifTiff(6)])),
    segment(0xe1, latin1('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta><rdf:Description exif:GPSLatitude="SECRET-XMP"/></x:xmpmeta>')),
    iccPart(1, icc.subarray(0, half)),
    iccPart(2, icc.subarray(half)),
    segment(0xed, latin1('Photoshop 3.0\x008BIM\x04\x04\x00\x00\x00\x00\x00\x0eSECRET-IPTC')),
    segment(0xee, Buffer.concat([latin1('Adobe'), Buffer.from([0, 100, 0, 0, 0, 0, 1]), latin1('SECRET-ADOBE')])),
    segment(0xef, latin1('SECRET-APP15')),
    segment(0xfe, latin1('SECRET-NOTE')),
    segment(0xf0, latin1('SECRET-JPG0')),
    segment(0x4f, latin1('SECRET-RESERVED')),
    jpeg.subarray(app0End),
    latin1('SECRET-TRAILER'),
  ]);
}

// ---- PNG ----
export function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([head, data, crc]);
}
/** A PNG picture (RGB, 96 x 64) as a phone and an app leave it: a colour profile with words under a name of its own,
 *  EXIF (orientation 3, GPS), text, XMP, a time, a chunk of its own, and bytes after its end. */
export function metadataPng(icc = iccProfile()): Buffer {
  const w = 96, h = 64, rows: Buffer[] = [];
  for (let y = 0; y < h; y++) {
    const raw = Buffer.alloc(1 + w * 3);
    for (let x = 0; x < w; x++) { const on = x > 20 && x < 70 && y > 10 && y < 50; raw[1 + x * 3] = on ? 230 : 30 + y; raw[2 + x * 3] = on ? 230 : 40; raw[3 + x * 3] = on ? 210 : 80 + x; }
    rows.push(raw);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr),
    chunk('iCCP', Buffer.concat([latin1('SECRET-ICC-NAME\0\0'), deflateSync(icc)])),
    chunk('eXIf', exifTiff(3)),
    chunk('tEXt', latin1('Comment\0SECRET-PNG-TEXT')),
    chunk('iTXt', latin1('XML:com.adobe.xmp\0\0\0\0\0<x:xmpmeta>SECRET-PNG-XMP</x:xmpmeta>')),
    chunk('tIME', Buffer.from([0x07, 0xea, 12, 8, 9, 30, 0])),
    chunk('prVt', latin1('SECRET-PNG-CHUNK')),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
    latin1('SECRET-TRAILER'),
  ]);
}

/** A made-up picture, 96 x 64: 12 x 8 blocks of grey drawn from `seed` (each seed's hash is far from every other's),
 *  or one grey (`flat`: a picture that cannot be compared). `note`: a text chunk, the photo's metadata. */
export function shot(seed: number, o: { flat?: boolean; note?: string } = {}): Buffer {
  const w = 96, h = 64;
  let x = (Math.imul(seed + 1, 2654435761) >>> 0) || 1;
  const rnd = (): number => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  const cells = Array.from({ length: 12 * 8 }, () => (o.flat ? 128 : Math.floor(rnd() * 256)));
  const rows: Buffer[] = [];
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + w * 3);
    for (let i = 0; i < w; i++) { const v = cells[Math.floor(y / 8) * 12 + Math.floor(i / 8)]; row[1 + i * 3] = v; row[2 + i * 3] = v; row[3 + i * 3] = 255 - v; }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr),
    ...(o.note ? [chunk('tEXt', Buffer.from(`Comment\0${o.note}`, 'latin1'))] : []),
    chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---- reading a copy ----
/** A copy's colour profile: a JPEG's APP2 parts joined, a PNG's iCCP inflated, with the iCCP's name; null without. */
export function profileOf(b: Buffer): { profile: Buffer; name?: string } | null {
  if (b[0] === 0xff) {
    const parts: Buffer[] = [];
    for (let i = 2; i + 4 <= b.length && b[i] === 0xff && b[i + 1] !== 0xda;) {
      const len = b.readUInt16BE(i + 2), data = b.subarray(i + 4, i + 2 + len);
      if (b[i + 1] === 0xe2 && data.subarray(0, 12).toString('latin1') === 'ICC_PROFILE\0') parts[data[12] - 1] = data.subarray(14);
      i += 2 + len;
    }
    return parts.length ? { profile: Buffer.concat(parts) } : null;
  }
  for (let i = 8; i + 12 <= b.length;) {
    const len = b.readUInt32BE(i), type = b.toString('latin1', i + 4, i + 8), data = b.subarray(i + 8, i + 8 + len);
    if (type === 'iCCP') { const nul = data.indexOf(0); return { profile: inflateSync(data.subarray(nul + 2)), name: data.toString('latin1', 0, nul) }; }
    i += 12 + len;
  }
  return null;
}
/** The pieces of METADATA a copy still has: in its bytes (as Latin-1 or UTF-16), or in its colour profile. */
export function metadataIn(b: Buffer): string[] {
  const icc = profileOf(b)?.profile ?? Buffer.alloc(0);
  return METADATA.filter((m) => [b, icc].some((x) => x.includes(m, 0, 'latin1') || x.includes(Buffer.from(m, 'utf16le').swap16())));
}
