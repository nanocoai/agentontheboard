// SPDX-License-Identifier: Apache-2.0
// The item kit's PNG writer (packs/tools/item-kit/lib/png.mjs) on pictures made in memory: node --test packs/tools/test/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodePNG, encodeIndexedPNG } from '../item-kit/lib/png.mjs';

// 96 x 64: a clear frame 4 px wide, inside it a colour gradient, a solid red square and a soft shadow that fades out
function picture() {
  const w = 96, h = 64, px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4; if (x < 4 || y < 4 || x >= w - 4 || y >= h - 4) continue;
    if (x >= 60 && x < 80 && y >= 10 && y < 30) { px.set([230, 40, 40, 255], o); continue; }
    if (y >= 40) { px.set([0, 0, 0, Math.round(120 * (1 - (x - 4) / 88))], o); continue; } // the shadow
    px.set([Math.round((x * 255) / w), Math.round((y * 255) / h), 160, 255], o);
  }
  return { w, h, px };
}

test('a palette PNG: at most 256 colours, read back as RGBA, clear stays clear', () => {
  const { w, h, px } = picture(), png = encodeIndexedPNG(px, w, h), back = decodePNG(png, { pixels: true });
  assert.equal(back.width, w); assert.equal(back.height, h); assert.equal(back.colour, 3); assert.equal(back.alpha, true);
  const plte = png.indexOf('PLTE', 0, 'latin1'); assert.ok(png.readUInt32BE(plte - 4) / 3 <= 256);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] === 0) assert.equal(back.rgba[(y * w + x) * 4 + 3], 0, `${x},${y}`);
  const red = (15 * w + 70) * 4; // inside the red square
  assert.deepEqual([...back.rgba.subarray(red, red + 4)], [230, 40, 40, 255]);
});

test('a palette PNG keeps the picture: small average error, a shadow that still fades out', () => {
  const { w, h, px } = picture(), back = decodePNG(encodeIndexedPNG(px, w, h), { pixels: true }).rgba;
  let err = 0; for (let i = 0; i < px.length; i++) err += Math.abs(px[i] - back[i]);
  assert.ok(err / px.length < 3, `average error ${err / px.length}`);
  const alpha = (x0, x1) => { let s = 0; for (let y = 40; y < h - 4; y++) for (let x = x0; x < x1; x++) s += back[(y * w + x) * 4 + 3]; return s / ((x1 - x0) * (h - 44)); };
  assert.ok(alpha(4, 20) > alpha(40, 56) && alpha(40, 56) > alpha(76, 92), 'the shadow fades from left to right');
  assert.ok(Math.abs(alpha(40, 56) - 120 * (1 - 44 / 88)) < 8);
});

test('the bake\'s PNGs are smaller than plain RGBA pictures would be', () => {
  const { w, h, px } = picture();
  assert.ok(encodeIndexedPNG(px, w, h).length < w * h);
});
