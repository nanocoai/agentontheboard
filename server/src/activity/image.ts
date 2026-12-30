// Proof photos (spec/docs/board.md, Proof): what a JPEG or PNG is (its size, the camera's time and orientation), a
// perceptual hash to find a photo used before, and a copy without its metadata. No image library: the hash needs only
// a coarse grey picture, which a JPEG gives from its DC coefficients (one number per 8x8 block, no IDCT) and a PNG from
// its rows; the copy keeps only what draws the picture and its colours (the segments or chunks that draw it, a plain
// JFIF and Adobe header, the colour profile without its words) and a two-line EXIF with only the orientation. All the
// rest goes: EXIF, XMP, IPTC, comments, text, thumbnails, the camera's notes, anything after the end of the picture.
//
// The files come from anyone signed in, so every reader is bounded: the picture's size (PHOTO_LIMITS), the number of
// segments or chunks, the scan's components, and the coded bits (a scan that runs out of data is an error, not
// zeros). The server runs this code in a worker thread with a time and memory limit (photo-work.ts).
import { createInflate, crc32, deflateSync } from 'node:zlib';

export type PhotoType = 'image/jpeg' | 'image/png';
export interface PhotoInfo {
  type: PhotoType; width: number; height: number;
  /** EXIF orientation, 1 (as stored) to 8. */
  orientation: number;
  /** The camera's own time (EXIF, no zone), "YYYY-MM-DDTHH:MM:SS", when the photo has one. */
  taken_at: string | null;
}
export class PhotoError extends Error {}

/** What this server reads: at most 30,000 pixels on a side and 40 megapixels, and at most 500 segments (JPEG) or
 *  chunks (PNG, a run of IDAT chunks counting once). Real photos and screenshots are far inside. */
export const PHOTO_LIMITS = { side: 30_000, pixels: 40_000_000, parts: 500 } as const;
/** The pictures a reader takes: at most `side` pixels on a side and `pixels` in all (a runtime may take less than
 *  PHOTO_LIMITS, never more: runtime.ts, proofLimits). */
export interface PhotoBounds { side: number; pixels: number }
/** A number of pixels for people: "30,000". */
export const thousands = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
/** Throws when a picture of `w` x `h` is outside `b` (or PHOTO_LIMITS). */
function checkSize(w: number, h: number, b: PhotoBounds = PHOTO_LIMITS): void {
  const side = Math.min(b.side, PHOTO_LIMITS.side), pixels = Math.min(b.pixels, PHOTO_LIMITS.pixels);
  if (w > side || h > side) throw new PhotoError(`The photo is wider or taller than ${thousands(side)} pixels.`);
  if (w * h > pixels) throw new PhotoError(`The photo has more than ${+(pixels / 1e6).toFixed(1)} megapixels.`);
}

/** The photo's type from its first bytes, or null. */
export function sniff(b: Buffer): PhotoType | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b.subarray(0, 8).equals(PNG_SIGNATURE)) return 'image/png';
  return null;
}

/** What a photo is. Throws PhotoError when it is not a JPEG or PNG this server can read, or its picture is outside
 *  `bounds`. */
export function photoInfo(b: Buffer, bounds: PhotoBounds = PHOTO_LIMITS): PhotoInfo {
  const type = sniff(b);
  if (type === 'image/jpeg') return jpegInfo(b, bounds);
  if (type === 'image/png') return pngInfo(b, bounds);
  throw new PhotoError('The photo is a JPEG or a PNG.');
}

/** A copy of the photo without its metadata (the orientation stays, and the colour profile without its words). */
export async function stripMetadata(b: Buffer, info: PhotoInfo): Promise<Buffer> {
  return info.type === 'image/jpeg' ? jpegStrip(b, info.orientation) : pngStrip(b, info.orientation);
}

/** The photo's perceptual hash (dHash on a 17 x 16 grid: 256 bits as 64 hex digits), or null when this server cannot
 *  read its picture. A finer grid than the usual 9 x 8 tells apart two screenshots of one app with other numbers. */
export async function phash(b: Buffer, info: PhotoInfo): Promise<string | null> {
  try {
    const g = info.type === 'image/jpeg' ? jpegGrey(b) : await pngGrey(b);
    return g ? dhash(g) : null;
  } catch { return null; }
}

/** Bits that differ between two hashes (0 to 256). */
export function hashDistance(a: string, b: string): number { return bitsSet(BigInt('0x' + a) ^ BigInt('0x' + b)); }
/** Bits set in a hash: a flat picture (one colour, a tiny photo) sets few, and says too little to compare. */
export function hashBits(a: string): number { return bitsSet(BigInt('0x' + a)); }
function bitsSet(x: bigint): number { let n = 0; while (x) { n += Number(x & 1n); x >>= 1n; } return n; }
const GW = 17, GH = 16;

/** A coarse grey picture: w x h values, row by row. */
interface Grey { w: number; h: number; v: Float64Array }
/** Brightness levels (of 255) by which a cell must beat its right neighbour to set a bit: the same picture saved
 *  again (another JPEG quality) moves cells by a level or so, which must not flip bits. */
const MARGIN = 4;
/** dHash: the picture shrunk to 17 x 16, each bit says whether a cell is brighter than the one to its right. Grey
 *  values are brightness levels 0 to 255 for both kinds of file. */
function dhash(g: Grey): string {
  const cells = new Float64Array(GW * GH);
  for (let ty = 0; ty < GH; ty++) {
    const y0 = Math.floor((ty * g.h) / GH), y1 = Math.max(y0 + 1, Math.floor(((ty + 1) * g.h) / GH));
    for (let tx = 0; tx < GW; tx++) {
      const x0 = Math.floor((tx * g.w) / GW), x1 = Math.max(x0 + 1, Math.floor(((tx + 1) * g.w) / GW));
      let s = 0, n = 0;
      for (let y = y0; y < Math.min(y1, g.h); y++) for (let x = x0; x < Math.min(x1, g.w); x++) { s += g.v[y * g.w + x]; n++; }
      cells[ty * GW + tx] = n ? s / n : 0;
    }
  }
  let bits = 0n;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW - 1; x++) bits = (bits << 1n) | (cells[y * GW + x] > cells[y * GW + x + 1] + MARGIN ? 1n : 0n);
  return bits.toString(16).padStart((GW - 1) * GH / 4, '0');
}

// ---- EXIF ----
/** The orientation and the camera's time from an EXIF block (the TIFF data after "Exif\0\0"). */
function readExif(t: Buffer): { orientation: number; taken_at: string | null } {
  const out = { orientation: 1, taken_at: null as string | null };
  if (t.length < 8) return out;
  const le = t[0] === 0x49 && t[1] === 0x49;
  if (!le && !(t[0] === 0x4d && t[1] === 0x4d)) return out;
  const u16 = (o: number): number => (o + 2 <= t.length ? (le ? t.readUInt16LE(o) : t.readUInt16BE(o)) : 0);
  const u32 = (o: number): number => (o + 4 <= t.length ? (le ? t.readUInt32LE(o) : t.readUInt32BE(o)) : 0);
  const ascii = (o: number, n: number): string => (o + n <= t.length ? t.subarray(o, o + n).toString('latin1').replace(/\0.*$/s, '') : '');
  const ifd = (at: number, each: (tag: number, type: number, count: number, entry: number) => void): void => {
    const n = u16(at);
    if (!at || n > 500) return;
    for (let i = 0; i < n; i++) { const e = at + 2 + i * 12; if (e + 12 > t.length) return; each(u16(e), u16(e + 2), u32(e + 4), e); }
  };
  let exifIfd = 0, dateTime = '', original = '';
  ifd(u32(4), (tag, type, count, e) => {
    if (tag === 0x0112 && type === 3) { const v = u16(e + 8); if (v >= 1 && v <= 8) out.orientation = v; }
    if (tag === 0x8769) exifIfd = u32(e + 8);
    if (tag === 0x0132 && type === 2 && count >= 19) dateTime = ascii(u32(e + 8), count);
  });
  if (exifIfd) ifd(exifIfd, (tag, type, count, e) => { if (tag === 0x9003 && type === 2 && count >= 19) original = ascii(u32(e + 8), count); });
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(original || dateTime);
  if (m && m[1] !== '0000') out.taken_at = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
  return out;
}
/** A TIFF block with one tag, the orientation (big-endian). */
function orientationTiff(o: number): Buffer {
  const b = Buffer.alloc(26);
  b.write('MM', 0, 'latin1'); b.writeUInt16BE(42, 2); b.writeUInt32BE(8, 4);
  b.writeUInt16BE(1, 8); b.writeUInt16BE(0x0112, 10); b.writeUInt16BE(3, 12); b.writeUInt32BE(1, 14); b.writeUInt16BE(o, 18);
  return b; // the next IFD offset (bytes 22-25) stays 0
}

// ---- JPEG ----
interface JpegComponent { id: number; h: number; v: number; tq: number }
interface JpegFrame { kind: number; width: number; height: number; comps: JpegComponent[] }
interface JpegSegment { marker: number; at: number; end: number; data: Buffer }
const EXIF_HEAD = Buffer.from('Exif\0\0', 'latin1');

/** The segments of a JPEG, in order; for a scan, `end` includes its coded data. Stops at the end of the picture. */
function jpegSegments(b: Buffer): JpegSegment[] {
  const out: JpegSegment[] = [];
  let i = 2, parts = 0, frames = 0;
  while (i < b.length) {
    if (b[i] !== 0xff) throw new PhotoError('The JPEG is damaged.');
    if (++parts > PHOTO_LIMITS.parts) throw new PhotoError('The JPEG has too many parts.');
    while (b[i + 1] === 0xff) i++;
    const marker = b[i + 1];
    if (marker === 0xd9) { out.push({ marker, at: i, end: i + 2, data: Buffer.alloc(0) }); return out; }
    if (marker === undefined || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { i += 2; continue; }
    // no segment begins like this (a stuffed byte, a second start, what no picture uses): one reader would jump over it by
    // its length, another read into it, and find a picture of another size there
    if (marker < 0xc0 || marker === 0xc8 || marker === 0xd8 || (marker >= 0xf0 && marker <= 0xfd)) throw new PhotoError('The JPEG is damaged.');
    if (isSof(marker) && ++frames > 1) throw new PhotoError('The JPEG has more than one picture in it.');
    if (i + 4 > b.length) break;
    const len = b.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > b.length) throw new PhotoError('The JPEG is damaged.');
    const data = b.subarray(i + 4, i + 2 + len);
    let end = i + 2 + len;
    if (marker === 0xda) {
      // the coded data runs to the next marker that is not a stuffed byte or a restart
      while (end < b.length && !(b[end] === 0xff && b[end + 1] !== 0 && !(b[end + 1] >= 0xd0 && b[end + 1] <= 0xd7) && b[end + 1] !== 0xff)) end++;
    }
    out.push({ marker, at: i, end, data });
    i = end;
  }
  throw new PhotoError('The JPEG ends too early.');
}
const isSof = (m: number): boolean => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
function jpegFrame(segs: JpegSegment[]): JpegFrame {
  const s = segs.find((x) => isSof(x.marker));
  if (!s || s.data.length < 6) throw new PhotoError('The JPEG has no picture.');
  const n = s.data[5], comps: JpegComponent[] = [];
  for (let c = 0; c < n; c++) { const o = 6 + c * 3; if (o + 3 > s.data.length) break; comps.push({ id: s.data[o], h: s.data[o + 1] >> 4 || 1, v: s.data[o + 1] & 15 || 1, tq: s.data[o + 2] & 3 }); }
  return { kind: s.marker, height: s.data.readUInt16BE(1), width: s.data.readUInt16BE(3), comps };
}
function jpegInfo(b: Buffer, bounds: PhotoBounds): PhotoInfo {
  const segs = jpegSegments(b), f = jpegFrame(segs);
  if (!f.width || !f.height) throw new PhotoError('The JPEG does not say its size.');
  checkSize(f.width, f.height, bounds);
  const app1 = segs.find((s) => s.marker === 0xe1 && s.data.subarray(0, 6).equals(EXIF_HEAD));
  const ex = app1 ? readExif(app1.data.subarray(6)) : { orientation: 1, taken_at: null };
  return { type: 'image/jpeg', width: f.width, height: f.height, ...ex };
}
/** The segments that draw the picture, kept as they are: its frame (SOFn), tables (DHT, DQT, DAC), restart interval
 *  (DRI), scans with their data, DNL, DHP, EXP and the end. */
const draws = (m: number): boolean => isSof(m) || m === 0xc4 || m === 0xcc || (m >= 0xd9 && m <= 0xdf);
const JFIF = Buffer.from('JFIF\0', 'latin1'), ADOBE = Buffer.from('Adobe', 'latin1'), ICC_HEAD = Buffer.from('ICC_PROFILE\0', 'latin1');
function jpegSegment(marker: number, data: Buffer): Buffer {
  const head = Buffer.alloc(4);
  head[0] = 0xff; head[1] = marker; head.writeUInt16BE(data.length + 2, 2);
  return Buffer.concat([head, data]);
}
/** A copy that draws the same picture: the segments that draw it; JFIF as a plain 14-byte header (its version, units
 *  and density, no thumbnail); Adobe's first 12 bytes (its colour transform); the colour profile without its words
 *  (jpegIcc); a two-line EXIF with the orientation. Every other segment goes: EXIF, XMP, IPTC, comments, JFXX and
 *  other thumbnails, the makers' own segments (APPn), and what follows the end. */
function jpegStrip(b: Buffer, orientation: number): Buffer {
  const segs = jpegSegments(b), icc = jpegIcc(segs);
  const parts: Buffer[] = [b.subarray(0, 2)];
  let exifDone = orientation === 1, jfif = false, adobe = false;
  for (const s of segs) {
    if (!exifDone && s.marker !== 0xe0) {
      parts.push(jpegSegment(0xe1, Buffer.concat([EXIF_HEAD, orientationTiff(orientation)])));
      exifDone = true;
    }
    const m = s.marker;
    if (m === 0xe0) {
      if (!jfif && s.data.length >= 14 && s.data.subarray(0, 5).equals(JFIF)) { jfif = true; parts.push(jpegSegment(0xe0, Buffer.concat([s.data.subarray(0, 12), Buffer.alloc(2)]))); }
    } else if (m === 0xee) {
      if (!adobe && s.data.length >= 12 && s.data.subarray(0, 5).equals(ADOBE)) { adobe = true; parts.push(jpegSegment(0xee, s.data.subarray(0, 12))); }
    } else if (m === 0xe2) {
      const part = icc.get(s);
      if (part) parts.push(part);
    } else if (draws(m)) parts.push(b.subarray(s.at, s.end));
  }
  return Buffer.concat(parts);
}
/** A JPEG's colour profile without its words (blankIcc), as its APP2 parts again, each of the size it had: none when
 *  its parts do not make one profile, or it is not one this reads (the copy then has no profile). */
function jpegIcc(segs: JpegSegment[]): Map<JpegSegment, Buffer> {
  const out = new Map<JpegSegment, Buffer>();
  const parts = segs.filter((s) => s.marker === 0xe2 && s.data.length > 14 && s.data.subarray(0, 12).equals(ICC_HEAD)).sort((x, y) => x.data[12] - y.data[12]);
  if (!parts.length || parts.some((s, i) => s.data[12] !== i + 1 || s.data[13] !== parts.length)) return out;
  if (parts.reduce((n, s) => n + s.data.length - 14, 0) > ICC_MAX) return out;
  const profile = blankIcc(Buffer.concat(parts.map((s) => s.data.subarray(14))));
  if (!profile) return out;
  let at = 0;
  for (const s of parts) {
    const n = s.data.length - 14;
    out.set(s, jpegSegment(0xe2, Buffer.concat([s.data.subarray(0, 14), profile.subarray(at, at + n)])));
    at += n;
  }
  return out;
}

// ---- colour profiles (ICC) ----
/** The most of a colour profile a copy keeps (a JPEG's parts joined, a PNG's inflated): a larger one goes, and the
 *  picture's colours then read as sRGB. A phone's profile is a few kilobytes. */
const ICC_MAX = 1024 * 1024;
/** The header's fields a copy keeps, as [from, to): the profile's size, its version, kind (device class) and colour
 *  spaces, its signature ('acsp'), flags, rendering intent and white (the PCS illuminant). The rest is zeros: the
 *  software and the platform it names (its preferred CMM, its platform: zero says "none"), its date, the device's
 *  maker, model and attributes, the profile's creator, its id (an MD5 of the profile: zero says "not set") and the
 *  reserved bytes. */
const ICC_HEADER: ReadonlyArray<readonly [number, number]> = [[0, 4], [8, 24], [36, 40], [44, 48], [64, 80]];
/** How many numbers a para curve has, by its function type (0 to 4). */
const PARA_NUMBERS = [1, 3, 4, 5, 7];
/** A colour profile without its words, as a new buffer of the same length; null when it is not a profile this reads.
 *  The copy is made from zeros, and only these are copied in: the header's fields of ICC_HEADER, the tags' count and
 *  table, and of each tag what iccKept keeps (its type; a colour's numbers; a text's lengths, its strings then zeros).
 *  So nothing else of the profile is in the copy: not what is between its tags or after its end, nor a tag's reserved
 *  bytes, its padding, or what comes after its numbers. */
function blankIcc(p: Buffer): Buffer | null {
  if (p.length < 132 || p.length > ICC_MAX || p.toString('latin1', 36, 40) !== 'acsp') return null;
  const size = p.readUInt32BE(0), n = p.readUInt32BE(128), table = 132 + n * 12;
  if (size < 132 || size > p.length || n > 1000 || table > size) return null;
  const q = Buffer.alloc(p.length);
  for (const [from, to] of ICC_HEADER) p.copy(q, from, from, to);
  p.copy(q, 128, 128, table);
  for (let i = 0; i < n; i++) {
    const e = 132 + i * 12, at = p.readUInt32BE(e + 4), len = p.readUInt32BE(e + 8);
    if (at < table || len < 8 || at + len > size) return null;
    const kept = iccKept(p.subarray(at, at + len), at);
    if (!kept) return null;
    for (const [from, to] of kept) p.copy(q, at + from, at + from, at + to);
  }
  return q;
}
/** What a copy keeps of a profile's tag (`t`: its bytes, from its type; `at`: where it starts in the profile), as
 *  [from, to) in the tag: its type, and
 *  - of a colour (the types a profile's colours are made of: XYZ, curv, para, sf32, uf32, ui08, ui16, ui32, chrm, cicp,
 *    meas, sig, mft1, mft2, mAB, mBA), its numbers, by its type's layout in ICC.1: not its reserved bytes, its padding,
 *    or what comes after its numbers;
 *  - of a text, the length of a description (desc) or the table of a localized text's strings (mluc), not the words;
 *  - of any other type (the device's and the colours' names, dictionaries, data, a maker's own types), nothing more.
 *  Null when a colour's numbers do not fit in its tag, or it is a colour this does not read (an mpet's processing
 *  elements, a para of a function type it does not know): the copy then has no profile. */
function iccKept(t: Buffer, at: number): Array<[number, number]> | null {
  const len = t.length, kept: Array<[number, number]> = [];
  /** keeps [from, to) of the tag; false when that is not in it (also when a size is not a number: NaN) */
  const keep = (from: number, to: number): boolean => {
    if (!(from >= 0 && from <= to && to <= len)) return false;
    if (to > from) kept.push([from, to]);
    return true;
  };
  /** a curve at `from` (curv or para, a tag of its own or a part of a mAB or mBA): keeps its type and its numbers, and
   *  answers where it ends; -1 when it is not one, or it does not fit */
  const curve = (from: number): number => {
    if (from + 12 > len) return -1;
    const kind = t.toString('latin1', from, from + 4);
    if (kind === 'curv') {
      const end = from + 12 + 2 * t.readUInt32BE(from + 8);
      return keep(from, from + 4) && keep(from + 8, end) ? end : -1;
    }
    const k = kind === 'para' ? PARA_NUMBERS[t.readUInt16BE(from + 8)] : undefined;
    if (k === undefined) return -1;
    const end = from + 12 + 4 * k;
    return keep(from, from + 4) && keep(from + 8, from + 10) && keep(from + 12, end) ? end : -1;
  };
  const type = t.toString('latin1', 0, 4);
  if (type === 'curv' || type === 'para') return curve(0) < 0 ? null : kept;
  keep(0, 4);
  const each = (size: number): Array<[number, number]> | null => (keep(8, 8 + Math.floor((len - 8) / size) * size) ? kept : null);
  switch (type) {
    case 'XYZ ': return each(12);
    case 'sf32': case 'uf32': case 'ui32': return each(4);
    case 'ui16': return each(2);
    case 'ui08': return each(1);
    case 'sig ': case 'cicp': return keep(8, 12) ? kept : null;
    case 'meas': return keep(8, 36) ? kept : null;
    case 'chrm': return len >= 12 && keep(8, 12 + 8 * t.readUInt16BE(8)) ? kept : null;
    case 'mft1': case 'mft2': {
      // its channels and grid, its matrix, then its tables: in, the grid's, out (bytes in mft1, two bytes in mft2)
      const wide = type === 'mft2', head = wide ? 52 : 48;
      if (len < head) return null;
      const i = t[8], o = t[9], g = t[10], [ins, outs] = wide ? [t.readUInt16BE(48), t.readUInt16BE(50)] : [256, 256];
      return keep(8, 11) && keep(12, head + (wide ? 2 : 1) * (ins * i + g ** i * o + outs * o)) ? kept : null;
    }
    case 'mAB ': case 'mBA ': {
      // its channels and the places of its parts (0: not there): B curves, a matrix, M curves, a grid (CLUT), A curves;
      // a mAB has as many B and M curves as it has outputs, and A curves as inputs; a mBA the other way round
      if (len < 32 || !keep(8, 10) || !keep(12, 32)) return null;
      const i = t[8], o = t[9], [b, matrix, m, grid, a] = [12, 16, 20, 24, 28].map((x) => t.readUInt32BE(x));
      const [nb, na] = type === 'mAB ' ? [o, i] : [i, o];
      // each curve starts on a 4-byte boundary in the profile
      const curves = (from: number, count: number): boolean => {
        for (let c = 0; from && c < count; c++) {
          const end = curve(from);
          if (end < 0) return false;
          from = ((at + end + 3) & ~3) - at;
        }
        return true;
      };
      if (!curves(b, nb) || !curves(m, nb) || !curves(a, na)) return null;
      if (matrix && !keep(matrix, matrix + 48)) return null;
      if (grid) {
        // its points for each input (of 16 places), the bytes of a number (1 or 2), 3 bytes of padding, its numbers
        if (i > 16 || grid + 20 > len || (t[grid + 16] !== 1 && t[grid + 16] !== 2)) return null;
        const points = [...t.subarray(grid, grid + i)].reduce((x, y) => x * y, 1);
        if (!keep(grid, grid + i) || !keep(grid + 16, grid + 17) || !keep(grid + 20, grid + 20 + points * o * t[grid + 16])) return null;
      }
      return kept;
    }
    // a description keeps its length (its text: NUL characters), a localized text its table of strings
    case 'desc': if (len >= 12) keep(8, 12); return kept;
    case 'mluc': {
      if (len >= 16 && t.readUInt32BE(12) === 12) keep(8, 16 + t.readUInt32BE(8) * 12);
      return kept;
    }
    // processing elements (segmented curves, matrices, grids of floats): not read here
    case 'mpet': return null;
    default: return kept;
  }
}
/** zlib data inflated, or null when it is not zlib or comes to more than `max` bytes (the inflating stops there). */
function inflateAtMost(data: Buffer, max: number): Promise<Buffer | null> {
  return new Promise((resolve) => {
    const inf = createInflate(), out: Buffer[] = [];
    let n = 0, done = false;
    const finish = (v: Buffer | null): void => { if (done) return; done = true; inf.destroy(); resolve(v); };
    inf.on('data', (c: Buffer) => { n += c.length; if (n > max) finish(null); else out.push(c); });
    inf.on('error', () => finish(null));
    inf.on('end', () => finish(Buffer.concat(out)));
    inf.end(data);
  });
}

interface Huffman { maxcode: Int32Array; valptr: Int32Array; mincode: Int32Array; values: Uint8Array }
function huffman(counts: Uint8Array, values: Uint8Array): Huffman {
  const maxcode = new Int32Array(18).fill(-1), valptr = new Int32Array(17), mincode = new Int32Array(17);
  let code = 0, k = 0;
  for (let l = 1; l <= 16; l++) {
    valptr[l] = k; mincode[l] = code;
    code += counts[l - 1]; k += counts[l - 1];
    maxcode[l] = counts[l - 1] ? code - 1 : -1;
    code <<= 1;
  }
  return { maxcode, valptr, mincode, values };
}
/** Bytes of zeros a scan may read past its data (at its end or at a marker) before it is an error: a real encoder's
 *  last byte is padded, so a decoder never needs them; a scan without data ends here instead of decoding nothing for
 *  every block the frame declares. */
const PAST_END_BYTES = 4;
/** Reads a scan's coded bits: stuffed bytes are skipped; at a marker or the end a few bytes of zeros, then an error. */
class Bits {
  private b: Buffer; private i: number; private end: number; private acc = 0; private n = 0; private past = 0;
  constructor(b: Buffer, start: number, end: number) { this.b = b; this.i = start; this.end = end; }
  private fill(): void {
    let byte = 0, real = false;
    if (this.i < this.end) {
      byte = this.b[this.i];
      if (byte === 0xff) {
        const next = this.b[this.i + 1];
        if (next === 0) { this.i += 2; real = true; } else byte = 0; // a marker: stay before it
      } else { this.i++; real = true; }
    }
    if (!real && ++this.past > PAST_END_BYTES) throw new PhotoError('The JPEG\'s scan ends too early.');
    this.acc = ((this.acc << 8) | byte) >>> 0; this.n += 8;
  }
  bit(): number { if (!this.n) this.fill(); this.n--; return (this.acc >>> this.n) & 1; }
  bits(k: number): number { let v = 0; for (let j = 0; j < k; j++) v = (v << 1) | this.bit(); return v; }
  decode(h: Huffman): number {
    let code = 0;
    for (let l = 1; l <= 16; l++) {
      code = (code << 1) | this.bit();
      if (code <= h.maxcode[l]) return h.values[h.valptr[l] + code - h.mincode[l]];
    }
    throw new PhotoError('bad Huffman code');
  }
  /** After a restart interval: drop the bits left in the byte and step over the RSTn marker. */
  restart(): void {
    this.acc = 0; this.n = 0;
    while (this.i + 1 < this.end && !(this.b[this.i] === 0xff && this.b[this.i + 1] >= 0xd0 && this.b[this.i + 1] <= 0xd7)) this.i++;
    if (this.i + 1 < this.end) this.i += 2;
  }
}
const extend = (v: number, t: number): number => (v < 1 << (t - 1) ? v - (1 << t) + 1 : v);

/** The first component's DC coefficients as a grey picture (one value per 8x8 block, the block's mean brightness
 *  0 to 255): from the first scan that carries them (a baseline JPEG's scan; a progressive JPEG's first DC scan).
 *  Null for codings this does not read. */
function jpegGrey(b: Buffer): Grey | null {
  const segs = jpegSegments(b), f = jpegFrame(segs);
  if (f.kind !== 0xc0 && f.kind !== 0xc1 && f.kind !== 0xc2) return null;
  const progressive = f.kind === 0xc2, Y = f.comps[0];
  // 1 to 4 components, each 1 to 4 blocks across and down (the JPEG standard's limits)
  if (!Y || f.comps.length > 4 || f.comps.some((c) => c.h > 4 || c.v > 4)) return null;
  checkSize(f.width, f.height);
  const hmax = Math.max(...f.comps.map((c) => c.h)), vmax = Math.max(...f.comps.map((c) => c.v));
  const mcusX = Math.ceil(f.width / (8 * hmax)), mcusY = Math.ceil(f.height / (8 * vmax));
  const gw = mcusX * Y.h, gh = mcusY * Y.v;
  const yw = Math.ceil(Math.ceil((f.width * Y.h) / hmax) / 8), yh = Math.ceil(Math.ceil((f.height * Y.v) / vmax) / 8);
  const dc = new Float64Array(gw * gh);
  const tables = new Map<number, Huffman>(); // class << 4 | id
  const dcStep = new Map<number, number>(); // quantization table id -> its DC step
  let restartEvery = 0;
  for (const s of segs) {
    if (s.marker === 0xdb) {
      for (let o = 0; o + 2 < s.data.length;) {
        const wide = s.data[o] >> 4, id = s.data[o] & 15;
        if (o + 1 + (wide ? 2 : 1) > s.data.length) break;
        dcStep.set(id, wide ? s.data.readUInt16BE(o + 1) : s.data[o + 1]);
        o += 1 + 64 * (wide ? 2 : 1);
      }
    } else if (s.marker === 0xc4) {
      let o = 0;
      while (o + 17 <= s.data.length) {
        const tc = s.data[o], counts = s.data.subarray(o + 1, o + 17), n = counts.reduce((x, y) => x + y, 0);
        tables.set(tc, huffman(counts, s.data.subarray(o + 17, o + 17 + n)));
        o += 17 + n;
      }
    } else if (s.marker === 0xdd && s.data.length >= 2) restartEvery = s.data.readUInt16BE(0);
    else if (s.marker === 0xda) {
      // 1 to 4 components, each one of the frame's and only once; an MCU of at most 10 blocks (the standard's limits)
      const n = s.data[0], scomps: Array<{ ci: number; dc: number; ac: number }> = [];
      if (!(n >= 1 && n <= 4) || s.data.length < 4 + n * 2) throw new PhotoError('The JPEG\'s scan is damaged.');
      for (let k = 0; k < n; k++) {
        const id = s.data[1 + k * 2], t = s.data[2 + k * 2], ci = f.comps.findIndex((c) => c.id === id);
        if (ci < 0 || scomps.some((x) => x.ci === ci)) throw new PhotoError('The JPEG\'s scan is damaged.');
        scomps.push({ ci, dc: t >> 4, ac: t & 15 });
      }
      if (n > 1 && scomps.reduce((x, c) => x + f.comps[c.ci].h * f.comps[c.ci].v, 0) > 10) throw new PhotoError('The JPEG\'s scan is damaged.');
      const ss = s.data[1 + n * 2], se = s.data[2 + n * 2], ah = s.data[3 + n * 2] >> 4, al = s.data[3 + n * 2] & 15;
      if (!scomps.some((c) => c.ci === 0)) continue;
      if (progressive && !(ss === 0 && ah === 0)) continue;
      void se;
      const bits = new Bits(b, s.at + 2 + 2 + s.data.length, s.end);
      const pred = new Array<number>(scomps.length).fill(0);
      const block = (k: number, put: (v: number) => void): void => {
        const c = scomps[k];
        const dt = tables.get(c.dc);
        if (!dt) throw new PhotoError('no DC table');
        const t = bits.decode(dt);
        if (t > 15) throw new PhotoError('The JPEG\'s scan is damaged.');
        pred[k] += t ? extend(bits.bits(t), t) : 0;
        put(pred[k] << (progressive ? al : 0));
        if (progressive) return;
        const at = tables.get(0x10 | c.ac);
        if (!at) throw new PhotoError('no AC table');
        for (let z = 1; z < 64;) {
          const rs = bits.decode(at), r = rs >> 4, sz = rs & 15;
          if (!sz) { if (r === 15) { z += 16; continue; } break; }
          z += r; bits.bits(sz); z++;
        }
      };
      let count = 0;
      const restart = (): void => { if (restartEvery && count && count % restartEvery === 0) { bits.restart(); pred.fill(0); } };
      if (scomps.length === 1) {
        // a scan of one component: its blocks in rows, without the MCU's padding
        const c = f.comps[scomps[0].ci];
        const bw = Math.ceil(Math.ceil((f.width * c.h) / hmax) / 8), bh = Math.ceil(Math.ceil((f.height * c.v) / vmax) / 8);
        for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { restart(); block(0, (v) => { if (scomps[0].ci === 0) dc[by * gw + bx] = v; }); count++; }
      } else {
        for (let my = 0; my < mcusY; my++) for (let mx = 0; mx < mcusX; mx++) {
          restart();
          for (let k = 0; k < scomps.length; k++) {
            const c = f.comps[scomps[k].ci];
            for (let v = 0; v < c.v; v++) for (let h = 0; h < c.h; h++) block(k, (val) => { if (scomps[k].ci === 0) dc[(my * c.v + v) * gw + mx * c.h + h] = val; });
          }
          count++;
        }
      }
      // the picture's own blocks, without the padding, as brightness: a DC coefficient times its step is 8 times the
      // block's mean less 128 (so pictures saved at other qualities, and PNGs, compare in the same units)
      const step = dcStep.get(Y.tq) || 1;
      const out = new Float64Array(yw * yh);
      for (let y = 0; y < yh; y++) for (let x = 0; x < yw; x++) out[y * yw + x] = (dc[y * gw + x] * step) / 8 + 128;
      return { w: yw, h: yh, v: out };
    }
  }
  return null;
}

// ---- PNG ----
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** A chunk as stored (`at` to `end`), or a run of IDAT chunks one after the other as one entry (`data` is then the
 *  first chunk's: idatData joins them). */
interface PngChunk { type: string; at: number; end: number; data: Buffer }
function pngChunks(b: Buffer): PngChunk[] {
  const out: PngChunk[] = [];
  let i = 8;
  while (i + 12 <= b.length) {
    const len = b.readUInt32BE(i), type = b.toString('latin1', i + 4, i + 8), end = i + 12 + len;
    if (end > b.length || (type === 'IHDR' && out.length)) throw new PhotoError('The PNG is damaged.');
    const last = out[out.length - 1];
    if (type === 'IDAT' && last?.type === 'IDAT' && last.end === i) last.end = end;
    else {
      if (out.length >= PHOTO_LIMITS.parts) throw new PhotoError('The PNG has too many parts.');
      out.push({ type, at: i, end, data: b.subarray(i + 8, i + 8 + len) });
    }
    i = end;
    if (type === 'IEND') return out;
  }
  throw new PhotoError('The PNG ends too early.');
}
/** The picture's compressed data: the IDAT chunks' data joined (one copy, at most the file's size). */
function idatData(b: Buffer, chunks: PngChunk[]): Buffer {
  let n = 0;
  const each = (fn: (from: number, to: number) => void): void => {
    for (const c of chunks) if (c.type === 'IDAT') for (let i = c.at; i < c.end;) { const len = b.readUInt32BE(i); fn(i + 8, i + 8 + len); i += 12 + len; }
  };
  each((from, to) => { n += to - from; });
  const out = Buffer.allocUnsafe(n);
  let o = 0;
  each((from, to) => { o += b.copy(out, o, from, to); });
  return out;
}
function pngHeader(chunks: PngChunk[]): { width: number; height: number; depth: number; colour: number; interlace: number } {
  const h = chunks[0];
  if (!h || h.type !== 'IHDR' || h.data.length < 13) throw new PhotoError('The PNG has no header.');
  return { width: h.data.readUInt32BE(0), height: h.data.readUInt32BE(4), depth: h.data[8], colour: h.data[9], interlace: h.data[12] };
}
function pngInfo(b: Buffer, bounds: PhotoBounds): PhotoInfo {
  const chunks = pngChunks(b), h = pngHeader(chunks);
  if (!h.width || !h.height) throw new PhotoError('The PNG does not say its size.');
  checkSize(h.width, h.height, bounds);
  const ex = chunks.find((c) => c.type === 'eXIf');
  return { type: 'image/png', width: h.width, height: h.height, ...(ex ? readExif(ex.data) : { orientation: 1, taken_at: null }) };
}
/** What draws the picture and its colours, kept as it is (the colour profile, iCCP, is kept without its words:
 *  pngIcc); text, EXIF, times and unknown chunks go. */
const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'sBIT', 'bKGD', 'pHYs']);
/** A copy's iCCP starts with this name (the photo's own may be anything: a device's, a person's words), then 0: the
 *  compression. */
const ICCP_HEAD = Buffer.from('ICC profile\0\0', 'latin1');
function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0); head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([head, data, crc]);
}
async function pngStrip(b: Buffer, orientation: number): Promise<Buffer> {
  const parts: Buffer[] = [PNG_SIGNATURE];
  let icc = false;
  for (const c of pngChunks(b)) {
    if (c.type === 'iCCP') {
      // one profile at most (the first); none when it is not one this reads
      const p = icc ? null : await pngIcc(c.data);
      icc = true;
      if (p) parts.push(pngChunk('iCCP', Buffer.concat([ICCP_HEAD, p])));
    } else if (PNG_KEEP.has(c.type)) parts.push(b.subarray(c.at, c.end));
    if (c.type === 'IHDR' && orientation !== 1) parts.push(pngChunk('eXIf', orientationTiff(orientation)));
  }
  return Buffer.concat(parts);
}
/** An iCCP chunk's profile without its words (blankIcc), compressed again; null when it is not one this reads. */
async function pngIcc(data: Buffer): Promise<Buffer | null> {
  const nul = data.indexOf(0);
  if (nul < 1 || nul > 79 || data[nul + 1] !== 0) return null;
  const p = await inflateAtMost(data.subarray(nul + 2), ICC_MAX);
  const q = p && blankIcc(p);
  return q ? deflateSync(q) : null;
}
/** The picture's brightness on a grid of at most 256 x 256 cells, read row by row (not interlaced pictures): two
 *  rows in memory (at most 30,000 pixels of 8 bytes each), whatever the picture's height. */
function pngGrey(b: Buffer): Promise<Grey | null> {
  const chunks = pngChunks(b), h = pngHeader(chunks);
  if (!h.width || !h.height) return Promise.resolve(null);
  checkSize(h.width, h.height);
  const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[h.colour];
  if (!channels || h.interlace !== 0 || ![1, 2, 4, 8, 16].includes(h.depth)) return Promise.resolve(null);
  const plte = chunks.find((c) => c.type === 'PLTE')?.data;
  if (h.colour === 3 && !plte) return Promise.resolve(null);
  const bitsPx = channels * h.depth, bpp = Math.max(1, bitsPx >> 3), rowBytes = Math.ceil((h.width * bitsPx) / 8);
  const gw = Math.min(256, h.width), gh = Math.min(256, h.height);
  const sum = new Float64Array(gw * gh), cnt = new Float64Array(gw * gh);
  const step = Math.max(1, Math.floor(h.width / (gw * 2)));
  let prev = Buffer.alloc(rowBytes), cur = Buffer.alloc(rowBytes), pos = -1, y = 0, filter = 0;
  const sample = (row: Buffer, x: number, ch: number): number => {
    if (h.depth === 8) return row[x * channels + ch];
    if (h.depth === 16) return row[(x * channels + ch) * 2];
    const bit = x * h.depth, v = (row[bit >> 3] >> (8 - h.depth - (bit & 7))) & ((1 << h.depth) - 1);
    return h.colour === 3 ? v : (v * 255) / ((1 << h.depth) - 1);
  };
  const luma = (row: Buffer, x: number): number => {
    if (h.colour === 3) { const i = sample(row, x, 0) * 3; return plte!.length >= i + 3 ? 0.299 * plte![i] + 0.587 * plte![i + 1] + 0.114 * plte![i + 2] : 0; }
    if (channels >= 3) return 0.299 * sample(row, x, 0) + 0.587 * sample(row, x, 1) + 0.114 * sample(row, x, 2);
    return sample(row, x, 0);
  };
  const unfilter = (): void => {
    if (filter !== 0) for (let i = 0; i < rowBytes; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, up = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = cur[i];
      if (filter === 1) v += a; else if (filter === 2) v += up; else if (filter === 3) v += (a + up) >> 1;
      else if (filter === 4) { const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      cur[i] = v & 255;
    }
    const cy = Math.floor((y * gh) / h.height);
    for (let x = 0; x < h.width; x += step) { const k = cy * gw + Math.floor((x * gw) / h.width); sum[k] += luma(cur, x); cnt[k]++; }
  };
  return new Promise((resolve) => {
    const inf = createInflate();
    let done = false;
    const finish = (g: Grey | null): void => { if (done) return; done = true; inf.destroy(); resolve(g); };
    inf.on('data', (chunk: Buffer) => {
      for (let i = 0; i < chunk.length && !done;) {
        if (pos < 0) { filter = chunk[i++]; pos = 0; continue; }
        const n = chunk.copy(cur, pos, i, Math.min(chunk.length, i + rowBytes - pos));
        pos += n; i += n;
        if (pos === rowBytes) {
          unfilter();
          [prev, cur] = [cur, prev];
          pos = -1; y++;
          if (y === h.height) {
            const v = new Float64Array(gw * gh);
            for (let k = 0; k < v.length; k++) v[k] = cnt[k] ? sum[k] / cnt[k] : 0;
            finish({ w: gw, h: gh, v });
          }
        }
      }
    });
    inf.on('error', () => finish(null));
    inf.on('end', () => finish(null));
    inf.end(idatData(b, chunks));
  });
}
