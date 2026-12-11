// Packs the app's web build for the server image (server/Dockerfile's play-pack stage): the files /play serves
// (src/play.ts), brotli and gzip copies of what compresses, and the build's id from their contents.
//   node pack-play.ts <the export's folder> <out folder>
// An empty export folder (an image built without a web build) gives an empty out folder: /play is then off.
// What is kept, to keep the image small (the server sends each browser what it takes, and unpacks as it goes for one
// that takes neither): the page as it is; scripts as they are and as brotli and gzip; index.wasm as brotli and gzip
// only; index.pck as gzip only (brotli saves under 2 % on its packed pictures, for many times the work); pictures as
// they are. Anything else in the folder is left out (the server would not serve it).
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const [from, to] = process.argv.slice(2);
if (!from || !to) { process.stderr.write('usage: node pack-play.ts <export folder> <out folder>\n'); process.exit(2); }
mkdirSync(to, { recursive: true });
const names = readdirSync(from).filter((n) => statSync(join(from, n)).isFile()).sort();
if (!names.includes('index.html')) {
  process.stdout.write('pack-play: no web build (no index.html): the image has no office in a browser\n');
  process.exit(0);
}

type Keep = Array<'as-is' | 'br' | 'gz'>;
const KEEP: Record<string, Keep> = {
  '.html': ['as-is'], '.js': ['as-is', 'br', 'gz'], '.wasm': ['br', 'gz'], '.pck': ['gz'],
  '.png': ['as-is'], '.svg': ['as-is'], '.ico': ['as-is'],
};
const mb = (n: number): string => `${(n / 1e6).toFixed(1)} MB`;
const sums: string[] = [];
let total = 0;
for (const n of names) {
  const keep = KEEP[extname(n)];
  if (!keep || n === 'build-id') { process.stdout.write(`pack-play: left out ${n}\n`); continue; }
  const data = readFileSync(join(from, n));
  sums.push(`${n} ${createHash('sha256').update(data).digest('hex')}`);
  const out: string[] = [];
  const put = (name: string, bytes: Buffer): void => { writeFileSync(join(to, name), bytes); total += bytes.length; out.push(`${name} ${mb(bytes.length)}`); };
  if (keep.includes('as-is')) put(n, data);
  if (keep.includes('br')) {
    put(`${n}.br`, brotliCompressSync(data, { params: {
      [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY, [constants.BROTLI_PARAM_LGWIN]: 24,
      [constants.BROTLI_PARAM_SIZE_HINT]: data.length,
    } }));
  }
  if (keep.includes('gz')) put(`${n}.gz`, gzipSync(data, { level: 9 }));
  process.stdout.write(`pack-play: ${n} ${mb(data.length)} -> ${out.join(', ')}\n`);
}
// the build's id: from every file's contents, so a new build gets new addresses and browsers may keep files a year
const id = createHash('sha256').update(sums.join('\n')).digest('hex').slice(0, 16);
writeFileSync(join(to, 'build-id'), id + '\n');
process.stdout.write(`pack-play: build ${id}, ${mb(total)} in all\n`);
