// SPDX-License-Identifier: Apache-2.0
// A small PNG reader and writer with no dependencies beyond Node's zlib.
//   readPNG / decodePNG: size, colour type and, for 8-bit RGB, RGBA or palette pictures that are not interlaced, the
//     pixels as RGBA (to check that an icon's background is clear, and to write the picture again smaller).
//   encodeIndexedPNG: at most 256 colours (median cut, then k-means, on premultiplied colours), Floyd-Steinberg
//     dithering, a palette with alpha: lossy, but a quarter to a third of the size of what the browser writes. The
//     bake writes every picture this way, because a pack's size matters more than the last bit of a gradient.
import { readFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';

export const readPNG = (file, o) => decodePNG(readFileSync(file), o);

export function decodePNG(b, { pixels = false } = {}) {
  if (b.length < 33 || b.toString('latin1', 1, 4) !== 'PNG') throw new Error('not a PNG');
  const width = b.readUInt32BE(16), height = b.readUInt32BE(20), depth = b[24], colour = b[25], interlace = b[28];
  const idat = []; let plte = null, trns = null;
  for (let o = 8; o + 8 <= b.length;) {
    const len = b.readUInt32BE(o), type = b.toString('latin1', o + 4, o + 8), data = b.subarray(o + 8, o + 8 + len);
    if (type === 'IDAT') idat.push(data); else if (type === 'PLTE') plte = data; else if (type === 'tRNS') trns = data;
    o += 12 + len;
  }
  const out = { bytes: b.length, width, height, depth, colour, alpha: colour === 6 || colour === 4 || (colour === 3 && !!trns), interlace };
  if (!pixels) return out;
  if (depth !== 8 || interlace || (colour !== 6 && colour !== 2 && !(colour === 3 && plte))) { out.rgba = null; return out; }
  const raw = inflateSync(Buffer.concat(idat)), ch = colour === 6 ? 4 : colour === 2 ? 3 : 1, stride = width * ch, px = new Uint8Array(width * height * 4);
  let prev = new Uint8Array(stride), cur = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch] : 0, up = prev[i], c = i >= ch ? prev[i - ch] : 0;
      let v = row[i];
      if (f === 1) v += a; else if (f === 2) v += up; else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) { const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      cur[i] = v & 255;
    }
    if (ch === 1) for (let x = 0; x < width; x++) { const o = (y * width + x) * 4, j = cur[x]; px[o] = plte[j * 3]; px[o + 1] = plte[j * 3 + 1]; px[o + 2] = plte[j * 3 + 2]; px[o + 3] = trns && j < trns.length ? trns[j] : 255; }
    else for (let x = 0; x < width; x++) { const o = (y * width + x) * 4; px[o] = cur[x * ch]; px[o + 1] = cur[x * ch + 1]; px[o + 2] = cur[x * ch + 2]; px[o + 3] = ch === 4 ? cur[x * ch + 3] : 255; }
    [prev, cur] = [cur, prev];
  }
  out.rgba = px;
  return out;
}

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const v of buf) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const t = Buffer.from(type, 'latin1'), len = Buffer.alloc(4), sum = Buffer.alloc(4);
  len.writeUInt32BE(data.length); sum.writeUInt32BE(crc32(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, sum]);
}
const header = (w, h, colour) => { const b = Buffer.alloc(13); b.writeUInt32BE(w, 0); b.writeUInt32BE(h, 4); b[8] = 8; b[9] = colour; return chunk('IHDR', b); };
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const deflate = (raw) => chunk('IDAT', deflateSync(raw, { level: 9, memLevel: 9 }));

// The palette, worked out on premultiplied colours (colour times alpha), so a faint shadow is near "clear" and fades
// out instead of snapping to one grey: fully clear pixels share entry 0; the rest is cut into boxes (the box with the
// widest spread, weighted by its pixels, is cut at its median), then refined by k-means over the colours used.
// Returns the entries premultiplied, [r, g, b, a] in 0..255.
function palette(rgba, n) {
  const hist = new Map();
  let clear = false;
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3]; if (a === 0) { clear = true; continue; }
    const r = (rgba[i] * a) / 255, g = (rgba[i + 1] * a) / 255, b = (rgba[i + 2] * a) / 255;
    const key = ((r >> 2) << 18) | ((g >> 2) << 12) | ((b >> 2) << 6) | (a >> 2);
    let e = hist.get(key); if (!e) hist.set(key, (e = [0, 0, 0, 0, 0]));
    e[0] += r; e[1] += g; e[2] += b; e[3] += a; e[4]++;
  }
  const cols = [...hist.values()].map((e) => [e[0] / e[4], e[1] / e[4], e[2] / e[4], e[3] / e[4], e[4]]);
  const spread = (box) => { let wide = -1, ch = 0; for (let c = 0; c < 4; c++) { let lo = Infinity, hi = -Infinity; for (const p of box) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; } if (hi - lo > wide) { wide = hi - lo; ch = c; } } return { wide, ch }; };
  const boxes = cols.length ? [cols] : [];
  while (boxes.length < n - (clear ? 1 : 0)) {
    let pick = -1, top = 0;
    boxes.forEach((box, i) => { if (box.length < 2) return; let count = 0; for (const p of box) count += p[4]; const s = spread(box).wide ** 2 * Math.sqrt(count); if (s > top) { top = s; pick = i; } });
    if (pick < 0) break;
    const box = boxes[pick], { ch } = spread(box); box.sort((p, q) => p[ch] - q[ch]);
    let total = 0; for (const p of box) total += p[4];
    let acc = 0, cut = 1; for (let i = 0; i < box.length; i++) { acc += box[i][4]; if (acc >= total / 2) { cut = Math.min(box.length - 1, Math.max(1, i + 1)); break; } }
    boxes.splice(pick, 1, box.slice(0, cut), box.slice(cut));
  }
  const mean = (box) => { const s = [0, 0, 0, 0]; let c = 0; for (const p of box) { for (let k = 0; k < 4; k++) s[k] += p[k] * p[4]; c += p[4]; } return s.map((v) => v / c); };
  let pal = boxes.map(mean);
  const fixed = clear ? [[0, 0, 0, 0]] : []; // the clear entry takes part in the k-means rounds but does not move
  for (let round = 0; round < 6; round++) {
    const all = [...fixed, ...pal], acc = all.map(() => [0, 0, 0, 0, 0]);
    for (const p of cols) {
      let bi = 0, bd = Infinity;
      for (let j = 0; j < all.length; j++) { const q = all[j], d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 + (p[3] - q[3]) ** 2; if (d < bd) { bd = d; bi = j; } }
      const a = acc[bi]; for (let k = 0; k < 4; k++) a[k] += p[k] * p[4]; a[4] += p[4];
    }
    pal = pal.map((q, j) => { const a = acc[j + fixed.length]; return a[4] ? a.slice(0, 4).map((v) => v / a[4]) : q; });
  }
  // to whole straight colours (what the file holds), and back to premultiplied for the matching
  const straight = pal.map(([r, g, b, a]) => { const A = Math.max(0, Math.min(255, Math.round(a))); if (!A) return [0, 0, 0, 0];
    return [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round((v * 255) / A)))).concat(A); });
  const out = [...fixed, ...straight.filter((q) => q[3] > 0)].sort((p, q) => p[3] - q[3]); // see-through entries first (tRNS)
  return out;
}

// rgba: w * h * 4 bytes; o.colours (2..256), o.dither (0..1, how much of each pixel's error goes on to its neighbours)
export function encodeIndexedPNG(rgba, w, h, o = {}) {
  const pal = palette(rgba, Math.max(2, Math.min(256, o.colours ?? 256))), dither = o.dither ?? 0.8, clear = pal.length && pal[0][3] === 0 ? 0 : -1;
  const pm = pal.map(([r, g, b, a]) => [(r * a) / 255, (g * a) / 255, (b * a) / 255, a]), memo = new Map();
  const nearest = (r, g, b, a) => {
    const key = ((r >> 2) << 18) | ((g >> 2) << 12) | ((b >> 2) << 6) | (a >> 2); let j = memo.get(key); if (j !== undefined) return j;
    let bd = Infinity; j = 0;
    for (let k = 0; k < pm.length; k++) { const q = pm[k], d = (r - q[0]) ** 2 + (g - q[1]) ** 2 + (b - q[2]) ** 2 + (a - q[3]) ** 2; if (d < bd) { bd = d; j = k; } }
    memo.set(key, j); return j;
  };
  // Floyd-Steinberg, serpentine, on premultiplied colour and alpha; fully clear pixels stay clear and pass nothing on
  const row = (w + 2) * 4, err = new Float32Array(row * 2), idx = Buffer.alloc((w + 1) * h), c = [0, 0, 0, 0];
  for (let y = 0; y < h; y++) {
    const cur = (y & 1) * row, next = ((y + 1) & 1) * row, ltr = (y & 1) === 0, dir = ltr ? 1 : -1; err.fill(0, next, next + row);
    for (let s = 0; s < w; s++) {
      const x = ltr ? s : w - 1 - s, i = (y * w + x) * 4, a0 = rgba[i + 3], at = y * (w + 1) + 1 + x;
      if (a0 === 0 && clear === 0) { idx[at] = 0; continue; }
      const e = cur + (x + 1) * 4;
      c[3] = Math.max(0, Math.min(255, a0 + err[e + 3]));
      for (let k = 0; k < 3; k++) c[k] = Math.max(0, Math.min(c[3], (rgba[i + k] * a0) / 255 + err[e + k]));
      const j = nearest(c[0] | 0, c[1] | 0, c[2] | 0, c[3] | 0), q = pm[j]; idx[at] = j;
      for (let k = 0; k < 4; k++) {
        const d = (c[k] - q[k]) * dither;
        err[e + dir * 4 + k] += (d * 7) / 16; err[next + (x + 1 - dir) * 4 + k] += (d * 3) / 16; err[next + (x + 1) * 4 + k] += (d * 5) / 16; err[next + (x + 1 + dir) * 4 + k] += d / 16;
      }
    }
  }
  const plte = Buffer.alloc(pal.length * 3); pal.forEach((q, j) => { plte[j * 3] = q[0]; plte[j * 3 + 1] = q[1]; plte[j * 3 + 2] = q[2]; });
  let seeThrough = -1; pal.forEach((q, j) => { if (q[3] < 255) seeThrough = j; });
  const parts = [SIGNATURE, header(w, h, 3), chunk('PLTE', plte)];
  if (seeThrough >= 0) parts.push(chunk('tRNS', Buffer.from(pal.slice(0, seeThrough + 1).map((q) => q[3]))));
  parts.push(deflate(idx), chunk('IEND', Buffer.alloc(0)));
  return Buffer.concat(parts);
}
