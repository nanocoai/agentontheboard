// The invite page's QR codes (qr.ts), read back by a small decoder written here from the standard (ISO/IEC 18004):
// the format bits (both copies, BCH-checked), the function patterns, the zigzag read, the mask, the blocks (each
// block's Reed-Solomon syndromes must be zero) and the byte-mode payload with its terminator and padding.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qrMatrix, qrSvg, versionFor } from '../src/qr.ts';

// level M, versions 1-10: [error correction codewords per block, [data codewords of each block]]
const BLOCKS: Record<number, [number, number[]]> = {
  1: [10, [16]], 2: [16, [28]], 3: [26, [44]], 4: [18, [32, 32]], 5: [24, [43, 43]], 6: [16, [27, 27, 27, 27]],
  7: [18, [31, 31, 31, 31]], 8: [22, [38, 38, 39, 39]], 9: [22, [36, 36, 36, 37, 37]], 10: [26, [43, 43, 43, 43, 44]],
};
const ALIGN: Record<number, number[]> = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };
/** Byte-mode capacity at level M. */
const CAPACITY: Record<number, number> = { 1: 14, 2: 26, 3: 42, 4: 62, 5: 84, 6: 106, 7: 122, 8: 152, 9: 180, 10: 213 };
const VERSION_INFO: Record<number, number> = { 7: 0x07c94, 8: 0x085bc, 9: 0x09a99, 10: 0x0a4d3 };

// GF(256) with x^8 + x^4 + x^3 + x^2 + 1
const EXP: number[] = [], LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
const mul = (a: number, b: number): number => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

const masks: Array<(i: number, j: number) => boolean> = [
  (i, j) => (i + j) % 2 === 0, (i) => i % 2 === 0, (_i, j) => j % 3 === 0, (i, j) => (i + j) % 3 === 0,
  (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0, (i, j) => ((i * j) % 2) + ((i * j) % 3) === 0,
  (i, j) => (((i * j) % 2) + ((i * j) % 3)) % 2 === 0, (i, j) => (((i * j) % 3) + ((i + j) % 2)) % 2 === 0,
];

function functionModules(v: number): boolean[][] {
  const size = 17 + 4 * v;
  const f = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const box = (x0: number, y0: number, w: number, h: number): void => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < size && y < size) f[y][x] = true; };
  box(0, 0, 9, 9); box(size - 8, 0, 8, 9); box(0, size - 8, 9, 8); // finders, separators, format bits, dark module
  box(6, 0, 1, size); box(0, 6, size, 1); // timing
  const a = ALIGN[v];
  for (const cy of a) for (const cx of a) {
    if ((cx === 6 && cy === 6) || (cx === 6 && cy === a[a.length - 1]) || (cx === a[a.length - 1] && cy === 6)) continue;
    box(cx - 2, cy - 2, 5, 5);
  }
  if (v >= 7) { box(size - 11, 0, 3, 6); box(0, size - 11, 6, 3); }
  return f;
}

function decode(m: boolean[][]): { text: string; version: number; mask: number } {
  const size = m.length, v = (size - 17) / 4;
  assert.ok(Number.isInteger(v) && v >= 1 && v <= 10, `size ${size}`);
  for (const row of m) assert.equal(row.length, size);
  const at = (x: number, y: number): number => (m[y][x] ? 1 : 0);
  // finder patterns
  for (const [x0, y0] of [[0, 0], [size - 7, 0], [0, size - 7]]) for (let dy = 0; dy < 7; dy++) for (let dx = 0; dx < 7; dx++) {
    const d = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
    assert.equal(at(x0 + dx, y0 + dy), d === 2 ? 0 : 1, `finder at ${x0},${y0}`);
  }
  // timing patterns
  for (let i = 8; i < size - 8; i++) { assert.equal(at(i, 6), i % 2 === 0 ? 1 : 0); assert.equal(at(6, i), i % 2 === 0 ? 1 : 0); }
  assert.equal(at(8, size - 8), 1, 'the dark module');
  // format bits: two copies, the same, BCH (15,5) with generator 0x537
  let f1 = 0, f2 = 0;
  for (let i = 0; i <= 5; i++) f1 |= at(8, i) << i;
  f1 |= (at(8, 7) << 6) | (at(8, 8) << 7) | (at(7, 8) << 8);
  for (let i = 9; i < 15; i++) f1 |= at(14 - i, 8) << i;
  for (let i = 0; i < 8; i++) f2 |= at(size - 1 - i, 8) << i;
  for (let i = 8; i < 15; i++) f2 |= at(8, size - 15 + i) << i;
  assert.equal(f1, f2, 'both format copies agree');
  const fmt = f1 ^ 0x5412;
  let rem = fmt;
  for (let i = 14; i >= 10; i--) if (rem & (1 << i)) rem ^= 0x537 << (i - 10);
  assert.equal(rem, 0, 'format bits are a BCH codeword');
  assert.equal(fmt >> 13, 0b00, 'error correction level M');
  const mask = (fmt >> 10) & 7;
  // version bits (7+): both copies
  if (v >= 7) {
    let a = 0, b = 0;
    for (let i = 0; i < 18; i++) { a |= at(size - 11 + (i % 3), Math.floor(i / 3)) << i; b |= at(Math.floor(i / 3), size - 11 + (i % 3)) << i; }
    assert.deepEqual([a, b], [VERSION_INFO[v], VERSION_INFO[v]], 'version bits');
  }
  // the data modules, two columns at a time, up and down, right to left (column 6 skipped), unmasked
  const fn = functionModules(v), bits: number[] = [];
  // pairs of columns from the right edge: size-1 down to 8, then 5, 3, 1; the first goes up, then they alternate
  const rights: number[] = [];
  for (let r = size - 1; r >= 8; r -= 2) rights.push(r);
  rights.push(5, 3, 1);
  rights.forEach((right, pair) => {
    for (let k = 0; k < size; k++) {
      const y = pair % 2 === 0 ? size - 1 - k : k;
      for (const x of [right, right - 1]) if (!fn[y][x]) bits.push(at(x, y) ^ (masks[mask](y, x) ? 1 : 0));
    }
  });
  const [ec, sizes] = BLOCKS[v];
  const total = sizes.reduce((s, n) => s + n + ec, 0);
  assert.ok(bits.length >= total * 8 && bits.length - total * 8 < 8, `${bits.length} data modules for ${total} codewords`);
  const cw: number[] = [];
  for (let i = 0; i < total; i++) cw.push(bits.slice(i * 8, i * 8 + 8).reduce((s, b) => (s << 1) | b, 0));
  // de-interleave: data codewords column by column across the blocks, then the error correction the same way
  const blocks = sizes.map((n) => ({ data: [] as number[], ec: [] as number[], n }));
  let p = 0;
  for (let i = 0; i < Math.max(...sizes); i++) for (const b of blocks) if (i < b.n) b.data.push(cw[p++]);
  for (let i = 0; i < ec; i++) for (const b of blocks) b.ec.push(cw[p++]);
  for (const b of blocks) {
    const c = [...b.data, ...b.ec];
    for (let k = 0; k < ec; k++) {
      let s = 0;
      for (const x of c) s = mul(s, EXP[k]) ^ x; // c(alpha^k), Horner's rule
      assert.equal(s, 0, 'a Reed-Solomon syndrome is not zero');
    }
  }
  // byte mode: 0100, the count, the bytes, a terminator, zero bits to a byte, then 0xEC 0x11 ...
  const data = blocks.flatMap((b) => b.data);
  const stream = data.flatMap((byte) => Array.from({ length: 8 }, (_, i) => (byte >> (7 - i)) & 1));
  let q = 0;
  const read = (n: number): number => { let x = 0; for (let i = 0; i < n; i++) x = (x << 1) | stream[q++]; return x; };
  assert.equal(read(4), 0b0100, 'byte mode');
  const count = read(v < 10 ? 8 : 16);
  const out = Array.from({ length: count }, () => read(8));
  const term = Math.min(4, stream.length - q);
  assert.equal(read(term), 0, 'terminator');
  while (q % 8) assert.equal(read(1), 0, 'zero bits to the byte');
  for (let pad = 0xec; q < stream.length; pad ^= 0xec ^ 0x11) assert.equal(read(8), pad, 'pad bytes');
  return { text: Buffer.from(out).toString('utf8'), version: v, mask };
}

test('QR codes read back: every version 1-10, UTF-8 too', () => {
  const seen = new Set<number>();
  const texts = [
    'https://office.example.test/join', 'A', 'Café ☕ in the office · 東京 · 🚀', '\u0000ÿ\n\r\t"<>&',
    ...Object.entries(CAPACITY).flatMap(([, n]) => [n, n + 1].filter((x) => x <= 213).map((x) => 'https://office.example.test/'.padEnd(x, 'x').slice(0, x))),
  ];
  for (const text of texts) {
    const m = qrMatrix(text);
    assert.ok(m, `no code for ${text.length} chars`);
    const r = decode(m);
    assert.equal(r.text, text);
    const bytes = Buffer.byteLength(text);
    const want = Number(Object.entries(CAPACITY).find(([, n]) => bytes <= n)![0]);
    assert.equal(r.version, want, `the smallest version for ${bytes} bytes`);
    assert.equal(versionFor(bytes), want);
    seen.add(r.version);
  }
  assert.deepEqual([...seen].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('every character from U+0000 to U+00FF survives (UTF-8 inside)', () => {
  // U+0000-U+007F are one byte each, U+0080-U+00FF two: three codes of at most 128 bytes
  for (const [from, n] of [[0, 128], [128, 64], [192, 64]]) {
    const text = String.fromCharCode(...Array.from({ length: n }, (_, i) => from + i));
    assert.equal(decode(qrMatrix(text)!).text, text);
  }
});

test('too long for version 10 at level M: no code (the page leaves it out)', () => {
  assert.equal(qrMatrix('x'.repeat(214)), null);
  assert.equal(qrSvg('x'.repeat(214)), null);
  assert.ok(qrMatrix('x'.repeat(213)));
  assert.equal(qrMatrix('é'.repeat(107)), null, '214 bytes in UTF-8');
});

test('the SVG: a white quiet zone of 4 modules, one dark path, a label without markup', () => {
  const svg = qrSvg('https://office.example.test/join', 'Invite <b>"x"</b>')!;
  const m = qrMatrix('https://office.example.test/join')!;
  const s = m.length + 8;
  assert.ok(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}"`));
  assert.match(svg, /aria-label="Invite bx\/b"/);
  assert.match(svg, new RegExp(`<rect width="${s}" height="${s}" fill="#fff"/>`));
  // the path's runs cover exactly the dark modules
  let dark = 0;
  for (const row of m) for (const c of row) if (c) dark++;
  const runs = [...svg.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)];
  assert.equal(runs.reduce((n, r) => n + Number(r[3]), 0), dark);
  for (const r of runs) {
    const x = Number(r[1]) - 4, y = Number(r[2]) - 4, w = Number(r[3]);
    for (let i = 0; i < w; i++) assert.ok(m[y][x + i]);
  }
});
