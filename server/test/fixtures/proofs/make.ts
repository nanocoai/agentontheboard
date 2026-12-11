// Makes the proof-photo fixtures (test/proofs.test.ts): two made-up pictures drawn here, written as PPM and turned into
// JPEGs by libjpeg's cjpeg in several codings (baseline, low quality, progressive, restart markers, grey, no
// subsampling, an odd size), and a third in soft light at two qualities. Run it from server/ when the pictures change: node test/fixtures/proofs/make.ts
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
type Px = (x: number, y: number) => [number, number, number];

/** A watch screen: a dark gradient, a bright panel and bars like digits. */
export const watch: Px = (x, y) => {
  let r = 20 + y * 0.2, g = 30 + y * 0.25, b = 60 + x * 0.3;
  if (x > 60 && x < 260 && y > 50 && y < 190) { r = 230; g = 235; b = 220; }
  const bars = [[80, 70, 150], [80, 95, 220], [80, 120, 120], [80, 145, 200], [80, 165, 90]];
  for (const [x0, y0, x1] of bars) if (x >= x0 && x < x1 && y >= y0 && y < y0 + 12) { r = 20; g = 120; b = 60; }
  return [r, g, b];
};
/** The watch's panel on a table in soft light: the light falls by less than a brightness level from one cell of the
 *  hash to the next, where a low quality's coarse steps must not flip bits. */
export const softLight: Px = (x, y) => (x > 60 && x < 260 && y > 50 && y < 190 ? watch(x, y) : [40 + (320 - x) * 0.06, 50 + (320 - x) * 0.03, 90]);
/** Something else: diagonal stripes and a round shape. */
export const stripes: Px = (x, y) => {
  const s = Math.floor((x + y) / 24) % 2 ? 200 : 60;
  const inCircle = (x - 220) ** 2 + (y - 90) ** 2 < 60 ** 2;
  return inCircle ? [240, 200, 40] : [s, s * 0.8, 255 - s];
};

function ppm(w: number, h: number, px: Px): Buffer {
  const head = Buffer.from(`P6\n${w} ${h}\n255\n`);
  const body = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = px(x, y); const i = (y * w + x) * 3; body[i] = r; body[i + 1] = g; body[i + 2] = b; }
  return Buffer.concat([head, body]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tmp = mkdtempSync(join(tmpdir(), 'proof-fixtures-'));
  const a = join(tmp, 'a.ppm'), b = join(tmp, 'b.ppm'), c = join(tmp, 'c.ppm'), odd = join(tmp, 'odd.ppm');
  writeFileSync(a, ppm(320, 240, watch));
  writeFileSync(b, ppm(320, 240, stripes));
  writeFileSync(c, ppm(320, 240, softLight));
  writeFileSync(odd, ppm(101, 37, watch));
  const jpeg = (out: string, src: string, ...args: string[]): void => { execFileSync('cjpeg', [...args, '-outfile', join(HERE, out), src]); };
  jpeg('a.jpg', a, '-quality', '85');
  jpeg('a-q40.jpg', a, '-quality', '40');
  jpeg('a-progressive.jpg', a, '-quality', '85', '-progressive');
  jpeg('a-restart.jpg', a, '-quality', '85', '-restart', '3B');
  jpeg('a-grey.jpg', a, '-quality', '85', '-grayscale');
  jpeg('a-444.jpg', a, '-quality', '85', '-sample', '1x1');
  jpeg('b.jpg', b, '-quality', '85');
  jpeg('c.jpg', c, '-quality', '90');
  jpeg('c-q45.jpg', c, '-quality', '45');
  jpeg('odd.jpg', odd, '-quality', '85');
  rmSync(tmp, { recursive: true });
}
