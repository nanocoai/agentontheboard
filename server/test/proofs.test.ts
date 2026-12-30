// Proof posts on the board (spec/docs/board.md, Proof): the photo check (a stand-in checker on this computer), what
// holds a proof for a person, Approve by an admin or a teammate (which pays the approver nothing), Reject, photos used
// before, the limits, the photo kept without its metadata, "Delete all my activity", and the board page's part.
// The photos are made-up pictures (test/fixtures/proofs/make.ts); the EXIF and PNG text in them are made up here, and
// the crafted files that try to cost the server time or memory are made in test/fixtures/proofs/crafted.ts.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { PassThrough } from 'node:stream';
import { readFileSync, existsSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';
import { testOffice, specErrors, BASE_CONFIG } from './helpers.ts';
import { startServer, type OfficeServer } from '../src/http.ts';
import { Office } from '../src/office.ts';
import { loadConfig } from '../src/config.ts';
import { nodeRuntime, photoBytes, PhotosFull, type Runtime } from '../src/runtime.ts';
import { log } from '../src/log.ts';
import { photoInfo, phash, hashBits, hashDistance, stripMetadata } from '../src/activity/image.ts';
import { photoWork, photoWorkLoad, PHOTO_WORK } from '../src/activity/photo-work.ts';
import { askChecker, checkerConfig, parseAnswer, sureMinutes, CHECK_TIMEOUT_MS } from '../src/activity/checker.ts';
import { REUSED_BITS, INFORMATIVE_BITS, uploadsAtOnce, UPLOAD_TRIES_PER_DAY, RECHECK_MS, RETRY_MAX_MS, CHECKING, HELD } from '../src/activity/proofs.ts';
import { base64Photo, DROP_BODY, readStart, readUpload } from '../src/activity/api.ts';
import { iccEvery, iccProfile, iccTags, ICC_DEVICE, metadataIn, metadataJpeg, metadataPng, profileOf } from './photo-fixtures.ts';
import { hollowJpeg, manySegmentsJpeg, manyChunksPng, picturePng, zeroPng } from './fixtures/proofs/crafted.ts';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'proofs');
const photo = (name: string): Buffer => readFileSync(join(FIX, name));
const TUESDAY = '2026-12-08T10:00:00Z', DAY = '2026-12-08';
const MORE = ['dave', 'erin'].map((id) => ({ id, kind: 'human', name: `${id[0].toUpperCase()}${id.slice(1)} Example`, joined_at: '2026-01-01T00:00:00Z', identities: { demo: id } }));
const SECRETS = ['PhoneCam', '2026:12:08 09:30:00', 'SECRET-PLACE-42', 'SECRET-XMP', 'SECRET-COMMENT', 'SECRET-TRAILER', 'SECRET-PNG-TEXT'];

// ---- made-up metadata ----
/** A TIFF block like a phone's: the camera's name, orientation 6, the time it was taken and a GPS place. */
function phoneTiff(orientation = 6): Buffer {
  const b = Buffer.alloc(155);
  const entry = (at: number, tag: number, type: number, count: number, value: number): void => { b.writeUInt16BE(tag, at); b.writeUInt16BE(type, at + 2); b.writeUInt32BE(count, at + 4); b.writeUInt32BE(value, at + 8); };
  b.write('MM', 0, 'latin1'); b.writeUInt16BE(42, 2); b.writeUInt32BE(8, 4);
  b.writeUInt16BE(4, 8);
  entry(10, 0x010f, 2, 9, 110);
  b.writeUInt16BE(0x0112, 22); b.writeUInt16BE(3, 24); b.writeUInt32BE(1, 26); b.writeUInt16BE(orientation, 30);
  entry(34, 0x8769, 4, 1, 62);
  entry(46, 0x8825, 4, 1, 80);
  b.writeUInt16BE(1, 62); entry(64, 0x9003, 2, 20, 119);
  b.writeUInt16BE(2, 80);
  b.writeUInt16BE(0x0001, 82); b.writeUInt16BE(2, 84); b.writeUInt32BE(2, 86); b.write('N\0', 90, 'latin1');
  entry(94, 0x0012, 2, 16, 139);
  b.write('PhoneCam\0', 110, 'latin1'); b.write('2026:12:08 09:30:00\0', 119, 'latin1'); b.write('SECRET-PLACE-42\0', 139, 'latin1');
  return b;
}
const segment = (marker: number, data: Buffer): Buffer => { const h = Buffer.alloc(4); h[0] = 0xff; h[1] = marker; h.writeUInt16BE(data.length + 2, 2); return Buffer.concat([h, data]); };
/** A JPEG as a phone sends it: EXIF (with GPS), XMP, a comment, and bytes after its end. */
function phoneJpeg(jpeg: Buffer): Buffer {
  const app0End = 4 + jpeg.readUInt16BE(4);
  return Buffer.concat([
    jpeg.subarray(0, app0End),
    segment(0xe1, Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), phoneTiff()])),
    segment(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>SECRET-XMP</x:xmpmeta>', 'latin1')),
    segment(0xfe, Buffer.from('SECRET-COMMENT', 'latin1')),
    jpeg.subarray(app0End),
    Buffer.from('SECRET-TRAILER', 'latin1'),
  ]);
}
function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([head, data, crc]);
}
/** A PNG (RGB, 8 bits, filter Sub on odd rows) with text, EXIF orientation 3 and a GPS place. `variant` 1 is
 *  another picture. */
function phonePng(variant = 0, w = 96, h = 64): Buffer {
  const rows: Buffer[] = [];
  for (let y = 0; y < h; y++) {
    const raw = Buffer.alloc(w * 3);
    for (let x = 0; x < w; x++) {
      const on = variant ? (x + 2 * y) % 32 < 12 : x > 20 && x < 70 && y > 10 && y < 50;
      raw[x * 3] = on ? 230 : variant ? 200 - y : 30 + y; raw[x * 3 + 1] = on ? 230 : 40; raw[x * 3 + 2] = on ? 210 : variant ? 170 - x : 80 + x;
    }
    if (y % 2) { const f = Buffer.alloc(w * 3); for (let i = 0; i < f.length; i++) f[i] = (raw[i] - (i >= 3 ? raw[i - 3] : 0)) & 255; rows.push(Buffer.from([1]), f); }
    else rows.push(Buffer.from([0]), raw);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('tEXt', Buffer.from('Comment\0SECRET-PNG-TEXT', 'latin1')),
    pngChunk('eXIf', phoneTiff(3)),
    pngChunk('IDAT', deflateSync(Buffer.concat(rows))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---- the stand-in checker ----
interface Seen { url: string; auth: string | undefined; body: any }
let checker: Server, checkerUrl = '';
const seen: Seen[] = [];
type Answer = { status?: number; body: unknown; delay?: number };
let answer: (req: any) => Answer = (req) => ({ body: { minutes: req.claim.minutes, date: req.claim.date, confidence: 0.95, kind: req.claim.kind, reasons: ['The watch shows the minutes.'] } });
before(async () => {
  checker = createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    const body = JSON.parse(raw);
    seen.push({ url: req.url || '', auth: req.headers.authorization, body });
    const a = answer(body);
    if (a.delay) await new Promise((r) => setTimeout(r, a.delay));
    res.writeHead(a.status ?? 200, { 'content-type': 'application/json' });
    res.end(typeof a.body === 'string' ? a.body : JSON.stringify(a.body));
  });
  await new Promise<void>((r) => checker.listen(0, '127.0.0.1', () => r()));
  checkerUrl = `http://127.0.0.1:${(checker.address() as AddressInfo).port}`;
});
after(() => { checker.closeAllConnections(); checker.close(); });

function world(over: Record<string, unknown> = {}): { office: Office; clock: ReturnType<typeof testOffice>['clock']; file: string } {
  const t = testOffice({ office: { theme: 'padel' }, people: [...BASE_CONFIG.people, ...MORE], server: { port: 0 }, ...over }, TUESDAY);
  t.office.activity.proofs.checker = { url: checkerUrl, token: 'checker-token-stand-in' };
  return t;
}
async function serving(office: Office, fn: (s: OfficeServer) => Promise<void>): Promise<void> {
  const s = await startServer(office, { port: 0, host: '127.0.0.1' });
  try { await fn(s); } finally { await s.close(); }
}
interface Opts { as?: string; method?: string; body?: unknown; headers?: Record<string, string>; raw?: Buffer | string }
async function call(s: OfficeServer, path: string, o: Opts = {}): Promise<{ status: number; body: any; bytes: Buffer; headers: Headers }> {
  const headers: Record<string, string> = { ...(o.as ? { 'x-office-as': o.as } : {}), ...(o.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(o.headers || {}) };
  const res = await fetch(s.url + path, { method: o.method || (o.body !== undefined || o.raw !== undefined ? 'POST' : 'GET'), headers, body: o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body)), redirect: 'manual' });
  const bytes = Buffer.from(await res.arrayBuffer());
  let body: any = bytes.toString('utf8');
  try { body = JSON.parse(body); } catch { /* not JSON */ }
  return { status: res.status, body, bytes, headers: res.headers };
}
const proofPost = (s: OfficeServer, as: string, p: Record<string, unknown>, image?: Buffer | null) =>
  call(s, '/v0/board/proofs', { as, body: { date: DAY, kind: 'padel', ...p, ...(image ? { image: image.toString('base64') } : {}) } });
/** A proof post, then its thread once its check is over (the post answers at once, while the check runs). */
async function proofDone(s: OfficeServer, office: Office, as: string, p: Record<string, unknown>, image?: Buffer | null): Promise<{ status: number; body: any }> {
  const r = await proofPost(s, as, p, image);
  if (r.status !== 201) return r;
  assert.ok(['checking', 'held'].includes(r.body.proof.state), r.body.proof.state);
  await office.activity.proofs.settled(r.body.id, 5000);
  const t = await call(s, `/v0/board/threads/${r.body.id}`, { as });
  return { status: r.status, body: t.body };
}
const xp = (o: Office, p: string): number => o.balances().get(p)?.xp ?? 0;
/** A post that says it is 7 MB long and sends 1 KB of it: the answer's status and words, which come only when the
 *  server answers before it reads the body (else null after 3 seconds). */
function unfinishedPost(s: OfficeServer, path: string, headers: Record<string, string>): Promise<{ status: number; text: string } | null> {
  return new Promise((resolve) => {
    const u = new URL(s.url);
    const rq = request({ host: u.hostname, port: u.port, path, method: 'POST', headers: { 'content-length': String(7 * 1024 * 1024 - 1), ...headers } }, (res) => {
      let text = '';
      res.on('data', (c) => { text += c; });
      res.on('end', () => { clearTimeout(timer); rq.destroy(); resolve({ status: res.statusCode || 0, text }); });
    });
    const timer = setTimeout(() => { rq.destroy(); resolve(null); }, 3000);
    rq.on('error', () => {});
    rq.write(Buffer.alloc(1024, 0x61));
  });
}
const validThread = (doc: unknown): void => assert.deepEqual(specErrors('board', doc, 'thread'), [], JSON.stringify(doc).slice(0, 400));

test('the checker\'s answer: its shape, and when it is sure', async () => {
  assert.equal(parseAnswer({ minutes: 40, date: DAY, confidence: 1.2, reasons: [] }), null);
  assert.equal(parseAnswer({ minutes: 40.5, date: DAY, confidence: 0.9, reasons: [] }), null);
  assert.equal(parseAnswer({ minutes: 40, date: '2026-02-30', confidence: 0.9, reasons: [] }), null);
  assert.equal(parseAnswer({ minutes: 40, date: DAY, confidence: 0.9 }), null);
  assert.deepEqual(parseAnswer({ minutes: null, confidence: 0.3, reasons: ['blurry\nphoto', ''], kind: 'Not A Kind' }), { answer: { minutes: null, date: null, confidence: 0.3, reasons: ['blurry photo'] }, instructions: false });
  // `instructions`: true or false, or left out (false); any other value is another shape
  const read = { minutes: 40, date: DAY, confidence: 0.9, reasons: [] };
  assert.deepEqual([true, false].map((instructions) => parseAnswer({ ...read, instructions })), [{ answer: read, instructions: true }, { answer: read, instructions: false }]);
  for (const instructions of ['true', 'false', 1, 0, null, {}, []]) assert.equal(parseAnswer({ ...read, instructions }), null, JSON.stringify(instructions));
  // `kind`: one of the world's kinds, else none (a tricked checker's words, which everyone would see on the proof)
  assert.deepEqual(['padel', 'martial_arts', 'other'].map((kind) => parseAnswer({ ...read, kind })?.answer.kind), ['padel', 'martial_arts', 'other']);
  for (const kind of ['carol_cheats_visit_evil_com_no', 'evil_com', 'Padel', 'padel ', 'kitesurfing', 7, null]) assert.deepEqual(parseAnswer({ ...read, kind }), { answer: read, instructions: false }, JSON.stringify(kind));
  const claim = { minutes: 100, date: DAY };
  assert.equal(sureMinutes({ minutes: 100, date: DAY, confidence: 0.79, reasons: [] }, claim), null, 'not confident');
  assert.equal(sureMinutes({ minutes: null, date: DAY, confidence: 0.9, reasons: [] }, claim), null, 'read no minutes');
  assert.equal(sureMinutes({ minutes: 89, date: DAY, confidence: 0.9, reasons: [] }, claim), null, 'less than the claim less 10 %');
  assert.equal(sureMinutes({ minutes: 90, date: DAY, confidence: 0.9, reasons: [] }, claim), 90, 'the smaller counts');
  assert.equal(sureMinutes({ minutes: 25, date: null, confidence: 0.8, reasons: [] }, { minutes: 30, date: DAY }), 25, 'less 5 minutes for short claims');
  assert.equal(sureMinutes({ minutes: 140, date: '2026-12-07', confidence: 0.99, reasons: [] }, claim), null, 'another day');
  assert.equal(sureMinutes({ minutes: 140, date: DAY, confidence: 0.99, reasons: [] }, claim), 100, 'never more than the claim');
  // a checker that answers too late, too much, or not in the spec's shape, throws; it may think for a minute
  assert.equal(CHECK_TIMEOUT_MS, 70_000);
  const cfg = { url: checkerUrl, token: '' };
  const req = { world: { id: 'w', theme: 'padel', timezone: 'UTC', today: DAY }, claim: { proof: 't', date: DAY, minutes: 10, kind: 'padel', text: '' }, image: { type: 'image/jpeg', width: 1, height: 1, taken_at: null, data: '' } };
  answer = () => ({ body: { ok: true }, delay: 600 });
  await assert.rejects(askChecker(cfg, req, 150), /did not answer in time/);
  await assert.rejects(askChecker(cfg, req), /another shape/);
  answer = () => ({ body: { minutes: 10, date: DAY, confidence: 1, reasons: ['x'.repeat(70_000)] } });
  await assert.rejects(askChecker(cfg, req), /answered too much/);
  answer = () => ({ status: 500, body: { minutes: 10, date: DAY, confidence: 1, reasons: [] } });
  await assert.rejects(askChecker(cfg, req), /HTTP 500/);
  assert.equal(seen.at(-1)?.auth, undefined, 'no token set: no authorization header');
  // an address with a name and password is not used; errors name no address, so none reaches a log
  const lines: string[] = [];
  log.setSink((l) => lines.push(l));
  log.setLevel('info');
  try {
    assert.equal(checkerConfig({ OFFICE_AI_URL: 'http://svc:PASSWORD-IN-URL@127.0.0.1:9/', OFFICE_AI_TOKEN: 'TOKEN-IN-ENV' }), null);
    assert.deepEqual(checkerConfig({ OFFICE_AI_URL: `${checkerUrl}/`, OFFICE_AI_TOKEN: ' t ' }), { url: checkerUrl, token: 't' });
    const closed = createServer();
    await new Promise<void>((r) => closed.listen(0, '127.0.0.1', () => r()));
    const port = (closed.address() as AddressInfo).port;
    await new Promise<void>((r) => closed.close(() => r()));
    const err = await askChecker({ url: `http://127.0.0.1:${port}/check?key=KEY-IN-URL`, token: 'TOKEN-X' }, req, 2000).then(() => null, (e: Error) => e.message);
    assert.equal(err, 'the checker could not be reached');
  } finally { log.setSink(null); log.setLevel('error'); }
  for (const x of ['PASSWORD-IN-URL', 'TOKEN-IN-ENV']) assert.equal(lines.join('\n').includes(x), false, x);
  assert.match(lines.join('\n'), /OFFICE_AI_URL has a name or a password in it/);
  answer = (r) => ({ body: { minutes: r.claim.minutes, date: r.claim.date, confidence: 0.95, kind: r.claim.kind, reasons: ['The watch shows the minutes.'] } });
});

test('photos: the size, the camera\'s time and orientation; the hash finds the same picture in other codings', async () => {
  const phone = phoneJpeg(photo('a.jpg'));
  const info = photoInfo(phone);
  assert.deepEqual(info, { type: 'image/jpeg', width: 320, height: 240, orientation: 6, taken_at: '2026-12-08T09:30:00' });
  const clean = await stripMetadata(phone, info);
  for (const s of SECRETS) assert.equal(clean.includes(s), false, s);
  assert.deepEqual(photoInfo(clean), { type: 'image/jpeg', width: 320, height: 240, orientation: 6, taken_at: null }, 'the orientation stays');
  assert.ok(clean.subarray(0, 4).equals(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'JFIF first');
  // the same picture in other codings has the same hash; another picture is far
  const hashes = new Map<string, string>();
  for (const n of ['a.jpg', 'a-q40.jpg', 'a-progressive.jpg', 'a-restart.jpg', 'a-grey.jpg', 'a-444.jpg', 'b.jpg', 'c.jpg', 'c-q45.jpg']) {
    const h = await phash(photo(n), photoInfo(photo(n)));
    assert.ok(h && h.length === 64, n);
    hashes.set(n, h);
  }
  assert.equal(await phash(clean, photoInfo(clean)), hashes.get('a.jpg'), 'metadata does not change the hash');
  for (const n of ['a-q40.jpg', 'a-progressive.jpg', 'a-restart.jpg', 'a-grey.jpg', 'a-444.jpg']) assert.ok(hashDistance(hashes.get('a.jpg')!, hashes.get(n)!) <= REUSED_BITS, n);
  // soft light at a low quality: its coarse steps do not flip bits, and the picture still says enough
  assert.ok(hashDistance(hashes.get('c.jpg')!, hashes.get('c-q45.jpg')!) <= REUSED_BITS, 'c-q45.jpg');
  assert.ok(hashBits(hashes.get('c.jpg')!) >= INFORMATIVE_BITS);
  for (const [x, y] of [['a.jpg', 'b.jpg'], ['b.jpg', 'c.jpg']]) assert.ok(hashDistance(hashes.get(x)!, hashes.get(y)!) > 40, `${x} ${y}`);
  // a tiny picture says too little to compare
  const tiny = await phash(photo('odd.jpg'), photoInfo(photo('odd.jpg')));
  assert.ok(tiny !== null && hashBits(tiny) < INFORMATIVE_BITS);
  // PNG
  const png = phonePng();
  const pi = photoInfo(png);
  assert.deepEqual(pi, { type: 'image/png', width: 96, height: 64, orientation: 3, taken_at: '2026-12-08T09:30:00' });
  const pclean = await stripMetadata(png, pi);
  for (const s of SECRETS) assert.equal(pclean.includes(s), false, s);
  assert.equal(photoInfo(pclean).orientation, 3);
  const ph = await phash(png, pi);
  assert.ok(ph && hashBits(ph) >= INFORMATIVE_BITS);
  assert.equal(await phash(pclean, photoInfo(pclean)), ph);
  // not photos
  assert.throws(() => photoInfo(Buffer.from('GIF89a......')), /JPEG or a PNG/);
  assert.throws(() => photoInfo(photo('a.jpg').subarray(0, 300)), /ends too early|damaged/);
  // an IDAT cut in many chunks is one run: the same copy rules and the same hash
  const split = picturePng(false, 'a', 7), whole = picturePng(false, 'a');
  assert.equal(await phash(split, photoInfo(split)), await phash(whole, photoInfo(whole)));
  assert.ok(photoInfo(await stripMetadata(split, photoInfo(split))).width === 96);
});

/** A JPEG's segments up to its first scan: marker and data. */
function jpegParts(b: Buffer): Array<{ marker: number; data: Buffer }> {
  const out: Array<{ marker: number; data: Buffer }> = [];
  for (let i = 2; i + 4 <= b.length && b[i] === 0xff && b[i + 1] !== 0xda;) {
    const len = b.readUInt16BE(i + 2);
    out.push({ marker: b[i + 1], data: b.subarray(i + 4, i + 2 + len) });
    i += 2 + len;
  }
  return out;
}
const zeros = (b: Buffer): boolean => b.every((x) => x === 0);

test('the copy keeps what draws the picture and its colours: no EXIF, GPS, XMP, IPTC, thumbnail, text, comment or maker\'s part, and the colour profile without its words', async () => {
  const jpeg = metadataJpeg(photo('a.jpg')), png = metadataPng();
  for (const [kind, b] of [['JPEG', jpeg], ['PNG', png]] as const) {
    assert.ok(metadataIn(b).length >= 8, `${kind}: the photo has them`);
    const info = photoInfo(b), copy = await stripMetadata(b, info);
    assert.deepEqual(metadataIn(copy), [], kind);
    // the same picture: the orientation stays, the camera's time goes
    assert.deepEqual(photoInfo(copy), { ...info, taken_at: null }, kind);
    assert.equal(await phash(copy, photoInfo(copy)), await phash(b, info), kind);
    // the colour profile: its colours as they were; its words, the device, the maker, its date and its id gone
    const before = profileOf(b)!.profile, after = profileOf(copy)!;
    assert.equal(after.profile.length, before.length, kind);
    const tb = iccTags(before), ta = iccTags(after.profile), tag = (t: typeof ta, sig: string) => t.find((x) => x.sig === sig)!.data;
    assert.deepEqual(ta.map((t) => [t.sig, t.type]), tb.map((t) => [t.sig, t.type]), kind);
    for (const sig of ['wtpt', 'rTRC']) assert.ok(tag(ta, sig).equals(tag(tb, sig)), `${kind} ${sig}`);
    const desc = tag(ta, 'desc'), dmdd = tag(ta, 'dmdd'), cprt = tag(ta, 'cprt');
    assert.deepEqual([desc.readUInt32BE(8), desc.readUInt32BE(12), desc.readUInt32BE(20), desc.readUInt32BE(24)], [1, 12, 30, 28], `${kind}: one string, of its length`);
    assert.ok(zeros(desc.subarray(28)) && zeros(cprt.subarray(8)) && zeros(dmdd.subarray(12)), `${kind}: the words are zeros`);
    assert.equal(dmdd.readUInt32BE(8), 18, `${kind}: the device's model keeps its length`);
    // the header: no software, date, platform, device, maker, creator or id; its size, version, kind, colour spaces,
    // flags, intent and white as they were
    for (const [from, to] of [[4, 8], [24, 36], [40, 44], [48, 64], [80, 128]]) assert.ok(zeros(after.profile.subarray(from, to)), `${kind}: header ${from} to ${to}`);
    for (const [from, to] of [[0, 4], [8, 24], [36, 40], [44, 48], [64, 80]]) assert.ok(after.profile.subarray(from, to).equals(before.subarray(from, to)), `${kind}: header ${from} to ${to}`);
    for (const x of Object.values(ICC_DEVICE)) assert.equal(after.profile.includes(x), false, `${kind}: ${x}`);
    if (kind === 'PNG') assert.equal(after.name, 'ICC profile');
  }
  // the JPEG's parts: JFIF as 14 bytes with no thumbnail, the orientation's EXIF, the profile's two parts, Adobe's 12
  // bytes, then what draws the picture; no JFXX, XMP, IPTC, APP15 or comment
  const parts = jpegParts(await stripMetadata(jpeg, photoInfo(jpeg)));
  assert.deepEqual(parts.slice(0, 5).map((x) => [x.marker, x.data.length]), [[0xe0, 14], [0xe1, 32], [0xe2, 214], [0xe2, 234], [0xee, 12]]);
  assert.ok(parts[0].data.equals(Buffer.concat([Buffer.from('JFIF\0', 'latin1'), Buffer.from([1, 1, 1, 0, 72, 0, 72, 0, 0])])));
  assert.ok(parts[4].data.equals(Buffer.concat([Buffer.from('Adobe', 'latin1'), Buffer.from([0, 100, 0, 0, 0, 0, 1])])));
  assert.deepEqual(parts.slice(5).map((x) => x.marker).filter((m) => !(m === 0xc0 || m === 0xc4 || m === 0xdb || m === 0xdd)), []);
  // a profile this does not read is left out, and the picture stays: a part missing, a tag past its end, not a
  // profile at all, and a PNG's profile that inflates past a megabyte (a PNG has one profile: a second one is left
  // out too)
  const icc = iccProfile(), bad = Buffer.from(icc);
  bad.writeUInt32BE(icc.length, 132 + 4);
  const head = Buffer.from('ICC_PROFILE\0', 'latin1');
  const seg = (data: Buffer): Buffer => { const h = Buffer.from([0xff, 0xe2, 0, 0]); h.writeUInt16BE(data.length + 2, 2); return Buffer.concat([h, data]); };
  const base = photo('a.jpg'), app0End = 4 + base.readUInt16BE(4);
  for (const [why, iccParts] of [['a part missing', [Buffer.concat([head, Buffer.from([1, 2]), icc])]], ['a tag past its end', [Buffer.concat([head, Buffer.from([1, 1]), bad])]],
    ['not a profile', [Buffer.concat([head, Buffer.from([1, 1]), Buffer.alloc(300, 0x41)])]]] as const) {
    const b = Buffer.concat([base.subarray(0, app0End), ...iccParts.map(seg), base.subarray(app0End)]);
    const copy = await stripMetadata(b, photoInfo(b));
    assert.equal(profileOf(copy), null, why);
    assert.equal(photoInfo(copy).width, 320, why);
  }
  const bomb = Buffer.concat([png.subarray(0, 33), (() => {
    const data = Buffer.concat([Buffer.from('big\0\0', 'latin1'), deflateSync(Buffer.alloc(8 * 1024 * 1024))]);
    const h = Buffer.alloc(8); h.writeUInt32BE(data.length, 0); h.write('iCCP', 4, 'latin1');
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([h.subarray(4), data])) >>> 0, 0);
    return Buffer.concat([h, data, crc]);
  })(), png.subarray(33)]);
  const t0 = performance.now(), bombCopy = await stripMetadata(bomb, photoInfo(bomb));
  assert.ok(performance.now() - t0 < 2000, 'the inflating stops at a megabyte');
  // it is the first profile, so it is the one read: the second goes with it
  assert.equal(profileOf(bombCopy), null);
  assert.equal(photoInfo(bombCopy).width, 96);
});

test('a colour profile\'s copy is made from zeros: of each tag only its type, a colour\'s numbers and a text\'s lengths are copied in; words between its tags, after its end, in a tag\'s reserved bytes and padding, or after a colour\'s numbers are not; a profile with a colour it cannot read is left out', async () => {
  const words = iccEvery(true), clean = iccEvery(false);
  assert.equal(words.length, clean.length);
  assert.ok(words.includes('SECRET-ICC-WORDS', 0, 'latin1') && !clean.includes('SECRET', 0, 'latin1'));
  for (const [kind, b] of [['JPEG', metadataJpeg(photo('a.jpg'), words)], ['PNG', metadataPng(words)]] as const) {
    const got = profileOf(await stripMetadata(b, photoInfo(b)))!.profile;
    assert.equal(got.findIndex((x, i) => x !== clean[i]), -1, `${kind}: the copy is the profile without its words`);
    assert.equal(got.length, clean.length, kind);
  }
  // a colour whose numbers do not fit in its tag, or that this does not read: the copy has no profile
  const u16 = (...v: number[]): Buffer => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16BE(x, i * 2)); return b; };
  const u32 = (...v: number[]): Buffer => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32BE(x, i * 4)); return b; };
  const tag = (type: string, ...parts: Buffer[]): Buffer => Buffer.concat([Buffer.from(type, 'latin1'), Buffer.alloc(4), ...parts]);
  const curve = tag('curv', u32(1), u16(2));
  for (const [why, t] of [
    ['processing elements (mpet)', tag('mpet', u16(3, 3), u32(0))],
    ['a curve longer than its tag', tag('curv', u32(10), u16(1, 2))],
    ['a para of a function it does not know', tag('para', u16(5), Buffer.alloc(30))],
    ['a chrm of more channels than its tag', tag('chrm', u16(1000, 0), Buffer.alloc(8))],
    ['a meas shorter than its numbers', tag('meas', Buffer.alloc(20))],
    ['an mft1 of a grid past its tag', tag('mft1', Buffer.from([15, 3, 255, 0]), Buffer.alloc(36 + 4096))],
    ['an mft2 of tables past its tag', tag('mft2', Buffer.from([1, 1, 2, 0]), Buffer.alloc(36), u16(4096, 2), Buffer.alloc(16))],
    ['a mAB whose curve is not one', tag('mAB ', Buffer.from([1, 1, 0, 0]), u32(32, 0, 0, 0, 0), tag('XYZ ', Buffer.alloc(12)))],
    ['a mAB with fewer curves than its channels', tag('mAB ', Buffer.from([1, 2, 0, 0]), u32(32, 0, 0, 0, 0), curve)],
    ['a mBA whose matrix is past its tag', tag('mBA ', Buffer.from([1, 1, 0, 0]), u32(32, 40, 0, 0, 0), curve)],
    ['a mAB whose grid is past its tag', tag('mAB ', Buffer.from([2, 1, 0, 0]), u32(0, 0, 0, 32, 0), Buffer.from([17, 17]), Buffer.alloc(14), Buffer.from([2, 0, 0, 0]), Buffer.alloc(64))],
    ['a mAB whose grid has numbers of 3 bytes', tag('mAB ', Buffer.from([1, 1, 0, 0]), u32(0, 0, 0, 32, 0), Buffer.from([2]), Buffer.alloc(15), Buffer.from([3, 0, 0, 0]), Buffer.alloc(8))],
  ] as const) {
    const b = metadataJpeg(photo('a.jpg'), iccEvery(false, [['bad!', t]]));
    const copy = await stripMetadata(b, photoInfo(b));
    assert.equal(profileOf(copy), null, why);
    assert.equal(photoInfo(copy).width, 320, why);
  }
  // and the same tags, each read right, keep the profile
  const b = metadataJpeg(photo('a.jpg'), iccEvery(false, [['good', tag('mAB ', Buffer.from([1, 1, 0, 0]), u32(32, 0, 0, 0, 0), curve)]]));
  assert.ok(profileOf(await stripMetadata(b, photoInfo(b))));
});

test('crafted files cost a few milliseconds and little memory, or are refused; the photo work has a time limit', async () => {
  const timed = async <T>(fn: () => Promise<T>): Promise<[T, number]> => { const t0 = performance.now(); const v = await fn(); return [v, performance.now() - t0]; };
  // a 575-byte JPEG of 2048 x 2048 whose scan has no data and lists its one component 255 times: before, its hash
  // took a minute; the scan's bits now end with its data, and a scan holds at most 4 components of the frame's
  const hollow = hollowJpeg(2048, 2048, 255);
  assert.equal(hollow.length, 575);
  const [w, ms] = await timed(() => photoWork(hollow));
  assert.deepEqual([w.invalid, w.stopped, w.phash, !!w.stripped, w.info?.width], [null, false, null, true, 2048], 'read, kept, no hash');
  assert.ok(ms < 3000, `${ms} ms`);
  for (const b of [hollowJpeg(4096, 4096, 1), hollowJpeg(4096, 4096, 4), hollowJpeg(4096, 4096, 255, 11)]) {
    const [h, t] = await timed(() => phash(b, photoInfo(b)));
    assert.equal(h, null);
    assert.ok(t < 500, `${t} ms`);
  }
  // 5 MB of 4-byte segments (before: 610 MB of memory) and 5 MB of empty PNG chunks: at most 500 parts
  assert.equal((await photoWork(manySegmentsJpeg())).invalid, 'The JPEG has too many parts.');
  assert.equal((await photoWork(manyChunksPng())).invalid, 'The PNG has too many parts.');
  // a 39 KB PNG of 5,000,000 x 1 pixels (before: two rows of 40 MB each): at most 30,000 pixels a side, 40 megapixels
  const wide = zeroPng(5_000_000, 1);
  assert.ok(wide.length < 40_000);
  assert.equal((await photoWork(wide)).invalid, 'The photo is wider or taller than 30,000 pixels.');
  assert.throws(() => photoInfo(zeroPng(30_000, 1400, 1, 0)), /more than 40 megapixels/);
  // an interlaced PNG is read and kept, without a hash (so its proof waits for a person)
  const laced = await photoWork(picturePng(true, 'a'));
  assert.deepEqual([laced.invalid, !!laced.stripped, laced.phash], [null, true, null]);
  // the work runs in a worker thread, two photos at a time; past its time it stops and keeps what it had
  assert.deepEqual([PHOTO_WORK.ms, PHOTO_WORK.atOnce], [5000, 2]);
  const five = Array.from({ length: 5 }, () => photoWork(photo('a.jpg')));
  assert.deepEqual(photoWorkLoad(), { running: 2, waiting: 3 });
  for (const r of await Promise.all(five)) assert.ok(r.phash && r.stripped && !r.stopped);
  assert.deepEqual(photoWorkLoad(), { running: 0, waiting: 0 });
  const late = await photoWork(photo('a.jpg'), { ...PHOTO_WORK, ms: 1 });
  assert.deepEqual([late.stopped, late.phash], [true, null]);
});

test('a sure check counts a proof: the post answers at once, the checker gets the photo without metadata', async () => {
  const { office } = world();
  const lines: string[] = [];
  log.setSink((l) => lines.push(l));
  log.setLevel('info');
  await serving(office, async (s) => {
    seen.length = 0;
    const posted = await proofPost(s, 'bob', { minutes: 45, text: 'Morning match' }, phoneJpeg(photo('a.jpg')));
    assert.equal(posted.status, 201, JSON.stringify(posted.body));
    validThread(posted.body);
    assert.equal(posted.body.proof.state, 'checking', 'the check goes on after the answer');
    await office.activity.proofs.settled(posted.body.id, 5000);
    const r = await call(s, `/v0/board/threads/${posted.body.id}`, { as: 'bob' });
    validThread(r.body);
    assert.equal(r.body.title, '45 min of padel, Tue 8 Dec');
    assert.equal(r.body.proof.state, 'approved');
    assert.equal(r.body.proof.counted_minutes, 45);
    assert.equal(r.body.proof.source, 'photo');
    assert.equal(r.body.proof.check.confidence, 0.95);
    assert.equal(r.body.proof.approved_by, undefined, 'the check approved it');
    // what the checker got
    assert.equal(seen.length, 1);
    assert.equal(seen[0].url, '/v1/proof-check');
    assert.equal(seen[0].auth, 'Bearer checker-token-stand-in');
    assert.deepEqual(seen[0].body.claim, { proof: r.body.id, date: DAY, minutes: 45, kind: 'padel', text: 'Morning match' });
    assert.deepEqual(seen[0].body.world, { id: 'test', theme: 'padel', timezone: 'UTC', today: DAY });
    // the photo without its metadata (the location, the camera); the camera's time as its own field
    const sent = Buffer.from(seen[0].body.image.data, 'base64');
    for (const x of SECRETS) assert.equal(sent.includes(x), false, x);
    assert.deepEqual({ ...seen[0].body.image, data: undefined }, { type: 'image/jpeg', width: 320, height: 240, taken_at: '2026-12-08T09:30:00', data: undefined });
    assert.equal(photoInfo(sent).orientation, 6);
    // the kept photo, without its metadata: its author and the admins see it; a teammate only while it waits for an
    // Approve; an agent never
    const img = await call(s, r.body.proof.image, { as: 'bob' });
    assert.equal(img.status, 200);
    assert.ok(img.bytes.equals(sent), 'the copy the checker read');
    assert.equal((await call(s, r.body.proof.image, { as: 'alice' })).status, 200);
    assert.equal((await call(s, r.body.proof.image, { as: 'carol' })).status, 403);
    assert.equal((await call(s, `/v0/board/threads/${r.body.id}`, { as: 'carol' })).body.proof.image, undefined);
    assert.equal((await call(s, r.body.proof.image, { as: 'alice-bot' })).status, 403);
    assert.equal(img.headers.get('content-type'), 'image/jpeg');
    assert.equal(img.headers.get('x-content-type-options'), 'nosniff');
    for (const x of SECRETS) assert.equal(img.bytes.includes(x), false, x);
    assert.equal(photoInfo(img.bytes).orientation, 6);
    const files = readdirSync(join(office.dataDir, 'proofs'));
    assert.deepEqual(files, [`${r.body.id}.jpg`]);
    assert.ok(readFileSync(join(office.dataDir, 'proofs', files[0])).equals(img.bytes));
    assert.equal((await call(s, r.body.proof.image)).status, 401, 'sign in first');
    // it counts at the photo's percent: 45 x 70 % = 31
    assert.deepEqual(office.activity.records('bob', DAY, DAY).map((x) => [x.source, x.active_minutes, x.sessions]), [['photo', 45, [{ kind: 'padel', minutes: 45 }]]]);
    assert.equal(xp(office, 'bob'), 31);
    assert.equal(office.activity.summary('bob').today.counted, 31);
    // the thread list shows it is a proof
    const list = await call(s, '/v0/board/threads?filter=all', { as: 'carol' });
    assert.deepEqual(specErrors('board', list.body, 'list'), []);
    assert.deepEqual(list.body.threads.find((t: any) => t.id === r.body.id).proof, { state: 'approved', minutes: 45, kind: 'padel', date: DAY });
    // a PNG too
    const p = await proofDone(s, office, 'carol', { minutes: 30, kind: 'tennis' }, phonePng());
    assert.equal(p.status, 201, JSON.stringify(p.body));
    assert.equal(p.body.proof.state, 'approved');
    const pimg = await call(s, p.body.proof.image, { as: 'carol' });
    assert.equal(pimg.headers.get('content-type'), 'image/png');
    for (const x of SECRETS) assert.equal(pimg.bytes.includes(x), false, x);
  });
  log.setSink(null);
  log.setLevel('error');
  // logs name proofs by their ids: no person, no minutes. The line's time and the proof's id are checked apart from
  // the rest: either may hold "45" (a time at 13:45, a random id)
  const proofLines = lines.filter((l) => /"msg":"proof/.test(l));
  assert.ok(proofLines.length >= 4, proofLines.join('\n'));
  for (const l of proofLines) {
    const { t, proof, ...rest } = JSON.parse(l) as Record<string, unknown>;
    assert.ok(!Number.isNaN(Date.parse(String(t))), l);
    assert.match(String(proof), /^t_[A-Za-z0-9_-]+$/, l);
    assert.doesNotMatch(JSON.stringify(rest), /minutes|"person"|bob|carol|45|Morning/, l);
  }
});

test('a proof whose check fails, and whose hold then fails too (the store), is logged; the proofs after it are still checked', async () => {
  const { office } = world();
  const proofs = office.activity.proofs as unknown as { check(thread: string): Promise<void>; setHeld(thread: string, why: string): boolean };
  const check = proofs.check.bind(proofs), setHeld = proofs.setHeld.bind(proofs);
  let first = '', release = () => {};
  const queued = new Promise<void>((r) => { release = r; });
  // the first proof's check fails once the second waits behind it, and its hold fails too (a disk error)
  proofs.check = async (thread) => { first ||= thread; if (thread !== first) return check(thread); await queued; throw new Error('disk I/O error'); };
  proofs.setHeld = (thread, why) => { if (thread === first) throw new Error('disk I/O error'); return setHeld(thread, why); };
  const lines: any[] = [];
  log.setSink((l) => lines.push(JSON.parse(l)));
  log.setLevel('warn');
  try {
    await serving(office, async (s) => {
      const a = await proofPost(s, 'alice', { minutes: 60 }, phoneJpeg(photo('a.jpg')));
      const b = await proofPost(s, 'bob', { minutes: 45 }, phoneJpeg(photo('b.jpg')));
      assert.deepEqual([a.status, b.status, b.body.proof.state], [201, 201, 'checking']);
      release();
      await office.activity.proofs.settled(b.body.id, 5000);
      const r = await call(s, `/v0/board/threads/${b.body.id}`, { as: 'bob' });
      assert.notEqual(r.body.proof.state, 'checking', 'the next proof was checked');
      assert.deepEqual(lines.filter((l) => l.proof === a.body.id).map((l) => [l.level, l.msg, l.error]), [
        ['warn', 'proof check failed', 'disk I/O error'],
        ['error', 'proof check failed, and the proof was not held', 'disk I/O error'],
      ]);
    });
  } finally { log.setSink(null); log.setLevel('error'); office.close(); }
});

test('a proof whose check keeps failing (its hold too) waits twice as long before each next try: it does not use up the day\'s checks, and a restart keeps the wait', async () => {
  const t = world(), { clock } = t;
  let office = t.office;
  office.tick();
  /** The check fails after the day's count went up (reading the photo), and so does its hold. */
  const broken = (o: Office): void => {
    const p = o.activity.proofs as unknown as { readImage(): Promise<Buffer | null>; setHeld(): boolean };
    p.readImage = async () => { tries.push(Math.round((clock.now() - start) / 60_000)); throw new Error('a row that always fails'); };
    p.setHeld = () => { throw new Error('a row that always fails'); };
  };
  const tries: number[] = [], start = clock.now();
  const turn = async (): Promise<void> => { for (let i = 0; i < 3; i++) await new Promise((r) => setImmediate(r)); };
  broken(office);
  log.setSink(() => {});
  try {
    let id = '';
    await serving(office, async (s) => {
      id = (await proofPost(s, 'bob', { minutes: 45 }, phoneJpeg(photo('a.jpg')))).body.id;
      // its check fails, and it stays checking (so settled() would wait its whole time)
      for (let i = 0; i < 500 && !tries.length; i++) await new Promise((r) => setTimeout(r, 2));
      await turn();
    });
    // a day of looks (the tick's resume), one each RECHECK_MS: the tries come 5, 10, 20, 40 ... minutes apart, not every 5
    for (let i = 0; i < 86_400_000 / RECHECK_MS; i++) { clock.add(RECHECK_MS); office.activity.proofs.resume(); await turn(); }
    assert.deepEqual(tries, [0, 5, 15, 35, 75, 155, 315, 635, 1275]);
    assert.equal(office.activity.proofs.row(id)?.state, 'checking');
    const used = office.store.kv<{ n: number }>('proofs:checks', { n: 0 }).n;
    assert.ok(used <= tries.length, `the day's checks it used: ${used}`);
    // a restart (a hosted world's wake) keeps the wait: its first tick does not send it again before its time
    const dataDir = join(dirname(t.file), 'data');
    office.close();
    office = Office.fromFile(t.file, { clock, dataDir });
    office.activity.proofs.checker = { url: checkerUrl, token: 'checker-token-stand-in' };
    broken(office);
    office.tick();
    await turn();
    assert.equal(tries.length, 9, 'not at the first tick after the restart');
    clock.set(new Date(start + (1275 + Math.min(RETRY_MAX_MS / 60_000, 1280)) * 60_000).toISOString());
    office.tick();
    await turn();
    assert.equal(tries.length, 10, 'at its time');
    // once it leaves `checking` (a person approves it), its wait is forgotten
    office.store.run("UPDATE proofs SET state = 'approved' WHERE thread = ?", id);
    clock.add(RECHECK_MS);
    office.tick();
    assert.deepEqual(office.store.kv('proofs:retries', {}), {});
  } finally { office.close(); log.setSink(null); }
});

test('a proof left checking (its check and its hold both failed) goes to the checker again at a later tick, with no restart; it counts once', async () => {
  const { office, clock } = world();
  office.tick();
  const proofs = office.activity.proofs as unknown as { check(thread: string): Promise<void>; setHeld(thread: string, why: string): boolean };
  const check = proofs.check.bind(proofs), setHeld = proofs.setHeld.bind(proofs);
  log.setSink(() => {});
  try {
    await serving(office, async (s) => {
      // the check and its hold fail (the store); a tick that looks while the check is on its way does not queue it again
      let release = () => {};
      const gate = new Promise<void>((r) => { release = r; });
      const calls: string[] = [];
      proofs.check = async (thread) => { calls.push(thread); await gate; throw new Error('disk I/O error'); };
      proofs.setHeld = () => { throw new Error('disk I/O error'); };
      const a = await proofPost(s, 'bob', { minutes: 45 }, phoneJpeg(photo('a.jpg')));
      const over = office.activity.proofs.settled(a.body.id, 5000);
      clock.add(RECHECK_MS);
      office.tick();
      release();
      await over;
      await new Promise((r) => setImmediate(r));
      proofs.check = check; proofs.setHeld = setHeld;
      assert.deepEqual([calls, office.activity.proofs.row(a.body.id)?.state], [[a.body.id], 'checking'], 'checked once, and left checking');
      // the store works again: a tick before the next look does not send it; the next look does, once
      seen.length = 0;
      clock.add(60_000);
      office.tick();
      assert.equal(seen.length, 0, 'not yet');
      clock.add(RECHECK_MS);
      office.tick();
      await office.activity.proofs.settled(a.body.id, 5000);
      assert.deepEqual([seen.map((x) => x.body.claim.proof), office.activity.proofs.row(a.body.id)?.state], [[a.body.id], 'approved']);
      // a look sends a proof posted RECHECK_MS ago or more, not one posted since (its post may be on its way)
      clock.add(RECHECK_MS);
      const ago = (ms: number): string => new Date(office.now() - ms).toISOString();
      office.store.run(`INSERT INTO proofs (thread, person, date, minutes, kind, source, state, created_at) VALUES ('t_new', 'dave', ?, 20, 'padel', 'photo', 'checking', ?), ('t_old', 'erin', ?, 20, 'padel', 'photo', 'checking', ?)`, DAY, ago(60_000), DAY, ago(RECHECK_MS));
      office.tick();
      await office.activity.proofs.settled('t_old', 5000);
      await new Promise((r) => setImmediate(r)); // a check of a proof with no photo ends in this turn: t_new's, if it had one
      assert.deepEqual(['t_new', 't_old'].map((t) => office.activity.proofs.row(t)?.state), ['checking', 'held']);
      clock.add(RECHECK_MS);
      office.tick();
      await office.activity.proofs.settled('t_new', 5000);
      assert.equal(office.activity.proofs.row('t_new')?.state, 'held');
      // the decided proof was not sent again, and counts once: the day's photo minutes are its own
      assert.deepEqual(seen.map((x) => x.body.claim.proof), [a.body.id]);
      assert.deepEqual(office.activity.minutesOf('bob', DAY), { photo: 45 });
    });
  } finally { log.setSink(null); office.close(); }
});

test('the proofs still with the checker are read through an index of their own: a world reads them at each start and every RECHECK_MS, and a hosted world pays for every row it reads', () => {
  const t = testOffice({ office: { theme: 'padel' } });
  const plan = (o: Office): string[] => o.store.all(`EXPLAIN QUERY PLAN ${CHECKING}`).map((r) => String(r.detail));
  assert.deepEqual(plan(t.office), ['SCAN proofs USING INDEX proofs_checking'], 'the partial index, in its own order: no sort, no other rows');
  // a store made before the index gets it at its next start (the schema's IF NOT EXISTS)
  t.office.store.exec('DROP INDEX proofs_checking');
  assert.deepEqual(plan(t.office), ['SCAN proofs', 'USE TEMP B-TREE FOR ORDER BY'], 'without it: the whole table, then a sort');
  const dataDir = join(dirname(t.file), 'data');
  t.office.close();
  const again = Office.fromFile(t.file, { clock: t.clock, dataDir });
  try { assert.deepEqual(plan(again), ['SCAN proofs USING INDEX proofs_checking']); } finally { again.close(); }
});

test('a proof whose check fails, and whose hold works but not its notice, is held; the log line says that', async () => {
  const { office } = world();
  const proofs = office.activity.proofs as unknown as { check(thread: string): Promise<void> };
  let release = () => {};
  const gate = new Promise<void>((r) => { release = r; });
  proofs.check = async () => { await gate; throw new Error('the checker broke'); };
  const lines: any[] = [];
  log.setSink((l) => lines.push(JSON.parse(l)));
  log.setLevel('warn');
  try {
    await serving(office, async (s) => {
      const a = await proofPost(s, 'bob', { minutes: 45 }, phoneJpeg(photo('a.jpg')));
      const changed = office.changed.bind(office);
      office.changed = () => { throw new Error('disk I/O error'); };
      release();
      try { await office.activity.proofs.settled(a.body.id, 5000); } finally { office.changed = changed; }
      assert.equal(office.activity.proofs.row(a.body.id)?.state, 'held');
      assert.deepEqual(lines.filter((l) => l.proof === a.body.id).map((l) => [l.level, l.msg, l.error]), [
        ['warn', 'proof check failed', 'the checker broke'],
        ['error', 'proof check failed; the proof was held, but its notice failed', 'disk I/O error'],
      ]);
    });
  } finally { log.setSink(null); log.setLevel('error'); office.close(); }
});

test('held for a person: not sure, no answer, no checker, no photo, a photo used before or one that cannot be compared; Approve counts it and pays the approver nothing', async () => {
  const { office } = world({ rules: { earn: { review_approved: { enabled: true } } } });
  await serving(office, async (s) => {
    // the check is not sure
    answer = () => ({ body: { minutes: 20, date: DAY, confidence: 0.55, reasons: ['The screen is hard to read.'] } });
    const unsure = await proofDone(s, office, 'bob', { minutes: 60 }, photo('a.jpg'));
    assert.equal(unsure.status, 201);
    validThread(unsure.body);
    assert.equal(unsure.body.proof.state, 'held');
    assert.match(unsure.body.proof.held_reason, /not sure/);
    assert.deepEqual(unsure.body.proof.check.reasons, ['The screen is hard to read.']);
    assert.equal(unsure.body.can.approve, false, 'not the author');
    // while it waits for an Approve, a teammate sees its photo
    const held = await call(s, `/v0/board/threads/${unsure.body.id}`, { as: 'carol' });
    assert.equal(held.body.can.approve, true);
    assert.equal((await call(s, held.body.proof.image, { as: 'carol' })).status, 200);
    // the checker fails
    answer = () => ({ status: 503, body: 'down' });
    const down = await proofDone(s, office, 'carol', { minutes: 40 }, photo('b.jpg'));
    assert.equal(down.body.proof.state, 'held');
    assert.match(down.body.proof.held_reason, /did not answer/);
    answer = () => ({ body: '<html>' });
    const odd = await proofDone(s, office, 'dave', { minutes: 40 }, phonePng());
    assert.match(odd.body.proof.held_reason, /did not answer/);
    // the same photo again (another coding of it): held, whatever the check would say
    answer = (r) => ({ body: { minutes: r.claim.minutes, date: r.claim.date, confidence: 0.99, reasons: [] } });
    const again = await proofDone(s, office, 'erin', { minutes: 30 }, photo('a-q40.jpg'));
    assert.equal(again.body.proof.state, 'held');
    assert.deepEqual(again.body.proof.reused, { thread: unsure.body.id, date: DAY });
    assert.equal(again.body.proof.held_reason, 'The photo looks like one posted on Tue 8 Dec: it counts when an admin or a teammate approves it.');
    assert.equal(office.store.get('SELECT held_reason FROM proofs WHERE thread = ?', again.body.id)!.held_reason, HELD.reused, 'the store has the words of every world');
    const againPage = (await call(s, `/board/t/${again.body.id}`, { as: 'bob' })).body;
    assert.equal(againPage.match(/looks like/g)?.length, 1, 'said once, with the link');
    assert.match(againPage, new RegExp(`The photo looks like <a href="/board/t/${unsure.body.id}">one posted on Tue 8 Dec</a>: it counts when an admin or a teammate approves it\\.`));
    // a picture this server cannot compare (an interlaced PNG; the review's: the same one again with another text
    // chunk paid twice): held, whatever the check would say
    const laced = await proofDone(s, office, 'erin', { minutes: 20, date: '2026-12-07' }, picturePng(true, 'first'));
    assert.match(laced.body.proof.held_reason, /cannot be compared/);
    assert.equal(laced.body.proof.source, 'photo');
    const laced2 = await proofDone(s, office, 'erin', { minutes: 20 }, picturePng(true, 'second'));
    assert.match(laced2.body.proof.held_reason, /cannot be compared/);
    // the review's 575-byte JPEG: read at once, kept, held
    const t0 = performance.now();
    const hollow = await proofPost(s, 'dave', { minutes: 15 }, hollowJpeg(2048, 2048, 255));
    assert.ok(performance.now() - t0 < 3000);
    assert.equal(hollow.body.proof.state, 'held');
    assert.match(hollow.body.proof.held_reason, /cannot be compared/);
    // the photo work stops at its time limit: the world keeps no photo, and the proof counts as a claim
    office.activity.proofs.photoLimits = { ...PHOTO_WORK, ms: 1 };
    const stopped = await proofPost(s, 'dave', { minutes: 15, date: '2026-12-06' }, photo('c.jpg'));
    office.activity.proofs.photoLimits = PHOTO_WORK;
    assert.equal(stopped.body.proof.state, 'held');
    assert.equal(stopped.body.proof.source, 'peer');
    assert.equal(stopped.body.proof.image, undefined);
    assert.match(stopped.body.proof.held_reason, /could not be read in time/);
    // no photo: a claim for a teammate
    const claim = await proofDone(s, office, 'erin', { minutes: 50, kind: 'running', text: 'Ran with Bob' });
    assert.equal(claim.body.proof.source, 'peer');
    assert.equal(claim.body.proof.image, undefined);
    assert.match(claim.body.proof.held_reason, /No photo/);
    // no checker at all
    office.activity.proofs.checker = null;
    const none = await proofDone(s, office, 'dave', { minutes: 25, date: '2026-12-07' }, phonePng(1));
    assert.equal(none.body.proof.state, 'held');
    assert.match(none.body.proof.held_reason, /^It counts when an admin or a teammate approves it\.$/, 'no word of a check that this world does not have');
    // who may press Approve: an admin or a teammate, never the author or an agent
    assert.equal((await call(s, `/v0/board/threads/${claim.body.id}`, { as: 'bob' })).body.can.approve, true);
    assert.equal((await call(s, `/v0/board/threads/${claim.body.id}`, { as: 'erin' })).body.can.approve, false);
    const byAgent = await call(s, `/v0/board/threads/${claim.body.id}/replies`, { as: 'alice-bot', body: { body: 'ok', approve: true } });
    assert.equal(byAgent.status, 403, JSON.stringify(byAgent.body));
    // a teammate approves: the claimed minutes count at the peer percent; the approver gets nothing for it
    const carolBefore = xp(office, 'carol');
    const ok = await call(s, `/v0/board/threads/${claim.body.id}/replies`, { as: 'carol', body: { body: 'I saw it', approve: true } });
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    const t = await call(s, `/v0/board/threads/${claim.body.id}`, { as: 'erin' });
    validThread(t.body);
    assert.equal(t.body.proof.state, 'approved');
    assert.equal(t.body.proof.counted_minutes, 50);
    assert.equal(t.body.proof.approved_by.id, 'carol');
    assert.equal(xp(office, 'erin'), 35, '50 x 70 %');
    assert.equal(xp(office, 'carol'), carolBefore, 'Approve on a proof pays nothing');
    assert.equal((await call(s, `/v0/board/threads/${claim.body.id}/replies`, { as: 'bob', body: { body: 'me too', approve: true } })).status, 403, 'approved already');
    // the same rule pays an Approve on an ordinary thread (so the proof's was not paid on purpose)
    const ask = await call(s, '/v0/board/threads', { as: 'bob', body: { title: 'Court on Friday?', body: 'Can you book it?', ask: ['carol'] } });
    assert.equal(ask.status, 201);
    await call(s, `/v0/board/threads/${ask.body.id}/replies`, { as: 'carol', body: { body: 'Booked', approve: true } });
    assert.equal(xp(office, 'carol'), carolBefore + 4);
    // an admin approves the unsure one: a teammate no longer sees its photo
    await call(s, `/v0/board/threads/${unsure.body.id}/replies`, { as: 'alice', body: { body: 'Looks right', approve: true } });
    assert.equal(office.activity.proofs.row(unsure.body.id)?.state, 'approved');
    assert.equal(office.activity.proofs.row(unsure.body.id)?.counted, 60);
    assert.equal((await call(s, held.body.proof.image, { as: 'carol' })).status, 403);
    const best = () => Number(office.store.get('SELECT counted FROM activity_best WHERE person = ? AND date = ?', 'bob', DAY)?.counted);
    assert.equal(best(), 42, 'the day counted 60 x 70 % for the monthly award');
    // an admin rejects one that counted: its minutes count no more, what it paid stays
    const bobXp = xp(office, 'bob');
    const notAdmin = await call(s, `/v0/board/proofs/${unsure.body.id}/reject`, { as: 'carol', method: 'POST' });
    assert.equal(notAdmin.status, 403);
    const rej = await call(s, `/v0/board/proofs/${unsure.body.id}/reject`, { as: 'alice', method: 'POST' });
    assert.equal(rej.status, 200, JSON.stringify(rej.body));
    validThread(rej.body);
    assert.equal(rej.body.proof.state, 'rejected');
    assert.equal(office.activity.records('bob', DAY, DAY).length, 0);
    assert.equal(xp(office, 'bob'), bobXp);
    assert.equal(best(), 0, 'nor for the monthly award');
    assert.equal((await call(s, `/v0/board/proofs/${unsure.body.id}/reject`, { as: 'alice', method: 'POST' })).status, 409);
  });
  answer = (r) => ({ body: { minutes: r.claim.minutes, date: r.claim.date, confidence: 0.95, kind: r.claim.kind, reasons: ['The watch shows the minutes.'] } });
});

test('what a proof post may be, who may send one before it is read, and "Delete all my activity" takes the photos but not their fingerprints', async () => {
  const { office, clock } = world();
  await serving(office, async (s) => {
    const bad = async (as: string, p: Record<string, unknown>, image: Buffer | null | undefined, status: number, words: RegExp): Promise<void> => {
      const r = await proofPost(s, as, p, image);
      assert.equal(r.status, status, JSON.stringify(r.body));
      assert.deepEqual(specErrors('board', r.body, 'error'), []);
      assert.match(r.body.error.message, words);
    };
    await bad('bob', { minutes: 301 }, null, 400, /from 1 to 300/);
    await bad('bob', { minutes: 0 }, null, 400, /from 1 to 300/);
    await bad('bob', { minutes: 30, kind: 'Padel!' }, null, 400, /kind/);
    await bad('bob', { minutes: 30, date: '2026-12-09' }, null, 400, /after today/);
    await bad('bob', { minutes: 30, date: '2026-12-01' }, null, 400, /You can add activity for today and the 6 days before\./);
    await bad('bob', { minutes: 30 }, Buffer.from('GIF89a not a photo'), 400, /JPEG or a PNG/);
    await bad('bob', { minutes: 30, text: 'x'.repeat(2001) }, null, 400, /2000/);
    await bad('alice-bot', { minutes: 30 }, null, 403, /Only people/);
    // a photo over 5 MB in a post under the 7 MB a post may be
    const big = Buffer.concat([photo('a.jpg').subarray(0, 2), ...Array.from({ length: 90 }, () => segment(0xfe, Buffer.alloc(60_000))), photo('a.jpg').subarray(2)]).subarray(0, 5_300_000);
    const r = await call(s, '/v0/board/proofs', { as: 'bob', body: { date: DAY, minutes: 30, kind: 'padel', image: big.toString('base64') } });
    assert.equal(r.status, 413, JSON.stringify(r.body).slice(0, 200));
    const extra = await call(s, '/v0/board/proofs', { as: 'bob', body: { date: DAY, minutes: 30, kind: 'padel', score: 3 } });
    assert.equal(extra.status, 400);
    // base64 with line breaks is fine; the check reads it once, whatever it holds (the review's: 80,000 line breaks
    // then "!" took 3.5 s, and 7 MB of them hours)
    const wrapped = photo('c.jpg').toString('base64').replace(/.{76}/g, '$&\r\n');
    assert.ok(base64Photo(wrapped)?.equals(photo('c.jpg')));
    assert.equal(base64Photo('\n'.repeat(80_000) + '!'), null);
    let t0 = performance.now();
    assert.equal(base64Photo('\n'.repeat(3_000_000) + '!'), null);
    assert.ok(performance.now() - t0 < 1000, 'one pass');
    t0 = performance.now();
    const nl = await call(s, '/v0/board/proofs', { as: 'bob', raw: JSON.stringify({ date: DAY, minutes: 30, kind: 'padel', image: '\n'.repeat(1_000_000) + '!' }), headers: { 'content-type': 'application/json' } });
    assert.equal(nl.status, 400);
    assert.match(nl.body.error.message, /base64/);
    assert.ok(performance.now() - t0 < 3000);
    // who may post is known before the body is read: an agent, or no sign-in, is refused whatever the body
    assert.equal((await call(s, '/v0/board/proofs', { as: 'alice-bot', raw: '{"image": "' + '\\n'.repeat(50_000) + '!"', headers: { 'content-type': 'application/json' } })).status, 403);
    assert.equal((await unfinishedPost(s, '/v0/board/proofs', { 'x-office-as': 'alice-bot', 'content-type': 'application/json' }))?.status, 403);
    assert.equal((await unfinishedPost(s, '/v0/board/proofs', { 'content-type': 'application/json' }))?.status, 401);
    // a body said to be larger than 7 MB is refused before it is read
    const declared = await new Promise<number>((resolve, reject) => {
      const u = new URL(s.url);
      const rq = request({ host: u.hostname, port: u.port, path: '/v0/board/proofs', method: 'POST', headers: { 'x-office-as': 'bob', 'content-type': 'application/json', 'content-length': String(8 * 1024 * 1024) } }, (res) => { res.resume(); rq.destroy(); resolve(res.statusCode || 0); });
      rq.on('error', reject);
      rq.write('{');
    });
    assert.equal(declared, 413);
    // one post per person at a time, and a quarter of the world's people in all, rounded down: at least 4 (friends
    // post right after the same match, often on slow phones), at most 8. This world has 5: 4 at once.
    assert.deepEqual([1, 4, 5, 12, 19, 20, 23, 24, 28, 31, 32, 1000].map(uploadsAtOnce), [4, 4, 4, 4, 4, 5, 5, 6, 7, 7, 8, 8]);
    assert.equal(uploadsAtOnce(office.players()), 4);
    const P = office.activity.proofs;
    let end = P.startUpload('bob');
    const busy = await proofPost(s, 'bob', { minutes: 30 });
    assert.equal(busy.status, 429);
    assert.match(busy.body.error.message, /Another activity of yours is on its way/);
    end();
    const ends = Array.from({ length: uploadsAtOnce(office.players()) }, (_, i) => P.startUpload(`p${i}`));
    assert.match((await proofPost(s, 'bob', { minutes: 30 })).body.error.message, /Many activities are on their way/);
    for (const e of ends) e();
    end = () => {};
    assert.equal((await proofPost(s, 'bob', { minutes: 30 })).status, 201);
    // UPLOAD_TRIES_PER_DAY posts a day per person, whatever comes of them: refused files count (they make no proof)
    const junk = Buffer.from('not a photo at all, again and again');
    for (let i = 1; i < UPLOAD_TRIES_PER_DAY; i++) assert.equal((await proofPost(s, 'erin', { minutes: 30 }, junk)).status, 400);
    P.startUpload('erin')(); // one that never arrived (the route's end, as after a 408)
    const tired = await proofPost(s, 'erin', { minutes: 30 }, photo('c.jpg'));
    assert.equal(tired.status, 429);
    assert.match(tired.body.error.message, /At most 20 tries a day to add activity/);
    assert.ok(Number(tired.headers.get('retry-after')) > 86_000);
    assert.equal(Number(office.store.get("SELECT COUNT(*) AS n FROM proofs WHERE person = 'erin'")?.n), 0, 'none of them made a proof');
    clock.set('2026-12-09T10:00:01Z');
    assert.equal((await proofPost(s, 'erin', { minutes: 30 })).status, 201, 'a day later, again');
    // ten a day
    for (let i = 0; i < 10; i++) assert.equal((await proofPost(s, 'dave', { minutes: 5 + i })).status, 201);
    await bad('dave', { minutes: 30 }, null, 429, /At most 10 activities a day/);
    // a multipart form, as a browser sends it
    const form = new FormData();
    form.set('date', DAY); form.set('minutes', '40'); form.set('kind', 'padel'); form.set('text', 'From the club machine');
    form.set('image', new Blob([new Uint8Array(phoneJpeg(photo('b.jpg')))], { type: 'image/jpeg' }), 'IMG_0001.jpg');
    const res = await fetch(s.url + '/v0/board/proofs', { method: 'POST', headers: { 'x-office-as': 'carol' }, body: form });
    const mp = await res.json() as any;
    assert.equal(res.status, 201, JSON.stringify(mp));
    await P.settled(mp.id, 5000);
    assert.equal(P.row(mp.id)?.state, 'approved');
    assert.equal(mp.body, 'From the club machine');
    // erin posts the same photo: it is held, and it names carol's proof and its day
    const copy = await proofDone(s, office, 'erin', { minutes: 40 }, phoneJpeg(photo('b.jpg')));
    assert.equal(copy.body.proof.state, 'held');
    assert.deepEqual(copy.body.proof.reused, { thread: mp.id, date: DAY });
    // delete all my activity: carol's photo goes and her proofs say deleted
    const del = await call(s, '/v0/activity', { as: 'carol', method: 'DELETE' });
    assert.deepEqual(del.body, { deleted: { days: 1, photos: 1 } });
    assert.equal(existsSync(join(office.dataDir, 'proofs', `${mp.id}.jpg`)), false);
    const after = await call(s, `/v0/board/threads/${mp.id}`, { as: 'bob' });
    validThread(after.body);
    assert.equal(after.body.proof.state, 'deleted');
    assert.equal(after.body.proof.image, undefined);
    // erin's proof names carol's no more, and its reason says no day
    const copied = await call(s, `/v0/board/threads/${copy.body.id}`, { as: 'erin' });
    validThread(copied.body);
    assert.equal(copied.body.proof.reused, undefined);
    assert.equal(copied.body.proof.held_reason, 'The photo looks like one posted before: it counts when an admin or a teammate approves it.');
    assert.equal((await call(s, `/v0/board/proofs/${mp.id}/image`, { as: 'carol' })).status, 404);
    // the deleted proof keeps only the photo's fingerprints (they cannot show it): the same photo is still used before,
    // and the new proof says so without the deleted one's day or thread
    const gone = P.row(mp.id)!;
    assert.deepEqual([gone.image, gone.mime, gone.taken_at, gone.width, gone.check, gone.counted], [null, null, null, null, null, null]);
    assert.ok(gone.sha256 && gone.phash);
    const again = await proofDone(s, office, 'carol', { minutes: 40, date: '2026-12-07' }, phoneJpeg(photo('b.jpg')));
    assert.equal(again.body.proof.state, 'held');
    assert.equal(again.body.proof.reused, undefined);
    assert.equal(again.body.proof.held_reason, 'The photo looks like one posted before: it counts when an admin or a teammate approves it.');
  });
  // an office world has no proofs
  const plain = testOffice({ server: { port: 0 } }, TUESDAY).office;
  await serving(plain, async (s) => {
    const r = await proofPost(s, 'bob', { minutes: 30 });
    assert.equal(r.status, 404);
  });
});

test('a newcomer\'s proofs are for the days since they joined, in the world\'s time: the post says why an earlier one is refused, and the form offers none', async () => {
  const joined = (id: string, at: string) => ({ id, kind: 'human', name: `${id[0].toUpperCase()}${id.slice(1)} Example`, joined_at: at, identities: { demo: id } });
  // it is noon on Tuesday 8 December there; gil joined at half past one on Sunday night, hal on the window's first day
  const { office } = world({ office: { theme: 'padel', timezone: 'Asia/Jerusalem' }, people: [...BASE_CONFIG.people,
    joined('fay', '2026-12-08T07:00:00Z'), joined('gil', '2026-12-05T23:30:00Z'), joined('hal', '2026-12-02T09:00:00Z')] });
  await serving(office, async (s) => {
    const today = 'You joined today: activity counts from today on.', sunday = 'You joined on Sun 6 Dec: activity counts from that day on.';
    for (const [as, date, words] of [['fay', '2026-12-07', today], ['fay', '2026-11-03', today], ['gil', '2026-12-05', sunday], ['hal', '2026-12-01', 'You can add activity for today and the 6 days before.'], ['fay', '2026-12-09', 'The date is after today.']] as const) {
      const r = await proofPost(s, as, { minutes: 60, date });
      assert.deepEqual([r.status, r.body.error?.message], [400, words], `${as}, ${date}`);
    }
    // each day that is offered is taken, and pays
    for (const [as, date] of [['fay', '2026-12-08'], ['gil', '2026-12-06'], ['hal', '2026-12-02']] as const) {
      const r = await proofPost(s, as, { minutes: 60, date });
      assert.equal(r.status, 201, JSON.stringify(r.body));
      assert.equal((await call(s, `/v0/board/threads/${r.body.id}/replies`, { as: 'carol', body: { body: 'I was there', approve: true } })).status, 201);
      assert.equal(xp(office, as), 42, as);
    }
    const days = (html: string): string[] => [.../<select name="date">(.*?)<\/select>/.exec(html)![1].matchAll(/<option value="([^"]+)">([^<]+)</g)].map((m) => `${m[1]} ${m[2]}`);
    const list = await call(s, '/board', { as: 'fay' });
    assert.deepEqual(days(list.body), ['2026-12-08 Today']);
    assert.ok(list.body.includes(`<p class="muted">${today}</p>`), 'and the form says why there is no Yesterday');
    const gil = (await call(s, '/board', { as: 'gil' })).body;
    assert.deepEqual(days(gil), ['2026-12-08 Today', '2026-12-07 Yesterday', '2026-12-06 Sun 6 Dec']);
    assert.ok(gil.includes(`<p class="muted">${sunday}</p>`));
    for (const as of ['hal', 'bob']) {
      const { body } = await call(s, '/board', { as });
      assert.equal(days(body).length, 7, as);
      assert.doesNotMatch(body, /You joined/, 'the whole window: nothing to explain');
    }
    // a page that was open since before (or a form made by hand) comes back with the reason
    const form = new FormData();
    for (const [k, v] of Object.entries({ date: '2026-12-07', minutes: '60', kind: 'padel' })) form.set(k, v);
    const back = await fetch(s.url + /action="(\/board\/proof\?t=[^"]+)"/.exec(list.body)![1], { method: 'POST', headers: { 'x-office-as': 'fay', cookie: (list.headers.get('set-cookie') || '').split(';')[0] }, body: form, redirect: 'manual' });
    assert.equal(back.status, 400);
    assert.match(await back.text(), /<p class="note bad" role="alert">You joined today: activity counts from today on\.<\/p>/);
  });
});

test('the day\'s proof post tries are kept in the store: a restart (a hosted world\'s wake) does not forget them, and a day later the person may post again', () => {
  const t = world();
  for (let i = 0; i < UPLOAD_TRIES_PER_DAY; i++) t.office.activity.proofs.startUpload('erin')();
  assert.throws(() => t.office.activity.proofs.startUpload('erin'), /At most 20 tries a day to add activity/);
  const dataDir = join(dirname(t.file), 'data');
  t.office.close();
  const again = Office.fromFile(t.file, { clock: t.clock, dataDir });
  try {
    const P = again.activity.proofs;
    assert.throws(() => P.startUpload('erin'), (e: { status?: number; retry?: number; message?: string }) => e.status === 429 && /20 tries a day/.test(String(e.message)) && Number(e.retry) > 86_000);
    P.startUpload('dave')(); // others still may
    // the plan reads one person's tries through their index
    assert.deepEqual(again.store.all("EXPLAIN QUERY PLAN SELECT COUNT(*) AS n, MIN(at) AS first FROM proof_tries WHERE person = 'erin' AND at > '2026'").map((r) => String(r.detail)), ['SEARCH proof_tries USING COVERING INDEX proof_tries_person (person=? AND at>?)']);
    t.clock.add(86_400_000 + 1000);
    P.startUpload('erin')();
  } finally { again.close(); }
});

test('the tick forgets proof post tries older than a day, anyone\'s: also of a person who does not post again, at most an hour late, and while the world counts no activity', () => {
  const HOUR = 3_600_000;
  const { office, clock } = world();
  const tries = (o: Office): string[] => o.store.all('SELECT person FROM proof_tries ORDER BY at, person').map((r) => String(r.person));
  const old = (o: Office, person: string): void => { o.store.run('INSERT INTO proof_tries (person, at) VALUES (?, ?)', person, new Date(o.now() - 2 * 86_400_000).toISOString()); };
  try {
    office.activity.proofs.startUpload('erin')();
    clock.add(6 * HOUR);
    office.activity.proofs.startUpload('dave')();
    office.tick();
    assert.deepEqual(tries(office), ['erin', 'dave'], 'less than a day old: kept');
    // erin does not post again: a day after her try, the next tick forgets it
    clock.add(18 * HOUR + 1000);
    office.tick();
    assert.deepEqual(tries(office), ['dave']);
    // at most once an hour: a try older than a day found right after that waits for the tick an hour later
    old(office, 'bob');
    clock.add(HOUR - 1000);
    office.tick();
    assert.deepEqual(tries(office), ['bob', 'dave']);
    clock.add(1000);
    office.tick();
    assert.deepEqual(tries(office), ['dave']);
  } finally { office.close(); }
  // a world that counts no activity (an admin turned it off after the posts) forgets them too
  const plain = testOffice({ server: { port: 0 } }, TUESDAY).office;
  try {
    old(plain, 'erin');
    plain.tick();
    assert.deepEqual(tries(plain), []);
  } finally { plain.close(); }
});

test('photos of days the world no longer keeps go; a restart sends waiting proofs to the checker again', async () => {
  const { office, clock } = world();
  await serving(office, async (s) => {
    const r = await proofDone(s, office, 'bob', { minutes: 30 }, photo('a.jpg'));
    assert.equal(r.body.proof.state, 'approved');
  });
  assert.equal(readdirSync(join(office.dataDir, 'proofs')).length, 1);
  clock.set('2027-02-10T10:00:00Z');
  office.tick();
  assert.equal(readdirSync(join(office.dataDir, 'proofs')).length, 0, 'December is gone in February');
  // a proof that was being checked when the server stopped
  const { office: o2 } = world();
  o2.store.run(`INSERT INTO proofs (thread, person, date, minutes, kind, source, state, image, mime, created_at) VALUES ('t_waiting', 'bob', ?, 20, 'padel', 'photo', 'checking', NULL, NULL, ?)`, DAY, TUESDAY);
  o2.activity.proofs.checker = null;
  o2.tick();
  await o2.activity.proofs.settled('t_waiting', 2000);
  assert.equal(o2.activity.proofs.row('t_waiting')?.state, 'held');
  // one with its photo: asked again, and it counts only on the checker's answer
  const { office: o3 } = world();
  mkdirSync(join(o3.dataDir, 'proofs'), { recursive: true });
  writeFileSync(join(o3.dataDir, 'proofs', 't_again.jpg'), photo('b.jpg'));
  o3.store.run(`INSERT INTO proofs (thread, person, date, minutes, kind, source, state, image, mime, width, height, created_at) VALUES ('t_again', 'carol', ?, 25, 'padel', 'photo', 'checking', 't_again.jpg', 'image/jpeg', 320, 240, ?)`, DAY, TUESDAY);
  seen.length = 0;
  o3.tick();
  await o3.activity.proofs.settled('t_again', 5000);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].body.claim.proof, 't_again');
  assert.equal(o3.activity.proofs.row('t_again')?.state, 'approved');
  assert.equal(o3.activity.proofs.row('t_again')?.counted, 25);
});

test('a prune whose row cannot change keeps the photo: the rows change first, then the files go', async () => {
  const { office, clock } = world();
  await serving(office, async (s) => {
    const r = await proofDone(s, office, 'bob', { minutes: 30 }, photo('a.jpg'));
    assert.equal(r.body.proof.state, 'approved');
  });
  const files = (): string[] => readdirSync(join(office.dataDir, 'proofs'));
  const kept = files();
  assert.equal(kept.length, 1);
  // the store fails at the row's change (a trigger, for the test)
  office.store.exec("CREATE TRIGGER no_prune BEFORE UPDATE OF image ON proofs BEGIN SELECT RAISE(ABORT, 'the store failed'); END");
  clock.set('2027-02-10T10:00:00Z');
  assert.throws(() => office.activity.proofs.prune('2027-01-01'), /the store failed/);
  assert.deepEqual(files(), kept, 'the photo stays, as its row names it');
  assert.equal(office.store.get('SELECT image FROM proofs')!.image, kept[0]);
  office.store.exec('DROP TRIGGER no_prune');
  office.activity.proofs.prune('2027-01-01');
  assert.deepEqual([files(), office.store.get('SELECT image FROM proofs')!.image], [[], null]);
});

test('the board page: the proof with its photo, Approve for a teammate, Reject for an admin, and the form to post one', async () => {
  const { office } = world();
  await serving(office, async (s) => {
    const r = await proofDone(s, office, 'bob', { minutes: 45, text: 'Morning match' }, phoneJpeg(photo('a.jpg')));
    answer = () => ({ body: { minutes: 10, date: DAY, confidence: 0.4, reasons: ['Only part of the screen shows.'] } });
    const held = await proofDone(s, office, 'carol', { minutes: 35 }, photo('b.jpg'));
    answer = (x) => ({ body: { minutes: x.claim.minutes, date: x.claim.date, confidence: 0.95, kind: x.claim.kind, reasons: ['The watch shows the minutes.'] } });
    const page = await call(s, `/board/t/${r.body.id}`, { as: 'bob' });
    assert.equal(page.status, 200);
    assert.match(page.body, /<h1>45 min of padel, Tue 8 Dec <span class="tag ok">counts<\/span><\/h1>/);
    assert.match(page.body, new RegExp(`<img src="/board/t/${r.body.id}/image"`));
    assert.match(page.body, /Counts 45 min at 70 % from the photo, approved by the photo check\./);
    const img = await call(s, `/board/t/${r.body.id}/image`, { as: 'bob' });
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/jpeg');
    for (const x of SECRETS) assert.equal(img.bytes.includes(x), false, x);
    // a teammate does not see the photo of a proof that counts already
    const other = await call(s, `/board/t/${r.body.id}`, { as: 'carol' });
    assert.doesNotMatch(other.body, /<img src=/);
    assert.match(other.body, /The photo shows to its author, admins, and teammates while it waits for approval\./);
    assert.equal((await call(s, `/board/t/${r.body.id}/image`, { as: 'carol' })).status, 404);
    const hp = await call(s, `/board/t/${held.body.id}`, { as: 'bob' });
    assert.match(hp.body, new RegExp(`<img src="/board/t/${held.body.id}/image"`), 'one bob may approve');
    assert.match(hp.body, /waits for your approval/);
    assert.match(hp.body, /<b>Does the photo show 35 min of padel on Tue 8 Dec\?<\/b> Then approve it: the minutes count at 70 %\./);
    assert.match(hp.body, /<button class="primary">Approve: the 35 minutes count<\/button>/);
    assert.match(hp.body, /Only part of the screen shows\./);
    assert.doesNotMatch(hp.body, /Reject/, 'bob is not an admin');
    assert.match((await call(s, `/board/t/${held.body.id}`, { as: 'alice' })).body, /<summary class="button">Reject<\/summary>.*<p>It will not count\. Nobody can take that back\.<\/p><button>Reject it<\/button>/);
    assert.match((await call(s, `/board/t/${r.body.id}`, { as: 'alice' })).body, /<summary class="button">Reject<\/summary>.*<p>The minutes count no more\. Points already paid stay\. Nobody can take that back\.<\/p><button>Reject it<\/button>/);
    // its own author reads only that it waits, and gets no button
    const own = (await call(s, `/board/t/${held.body.id}`, { as: 'carol' })).body;
    assert.match(own, /<span class="tag wait">waits for approval<\/span>/);
    assert.doesNotMatch(own, /Approve: the 35|Does the photo show/);
    // the list: tags and the form
    const list = await call(s, '/board', { as: 'bob' });
    assert.doesNotMatch(list.body, /activity · counts/, 'one that counts is finished: it is in All, and under its author\'s numbers');
    assert.match((await call(s, '/board?filter=all', { as: 'bob' })).body, /activity · counts/);
    assert.match(list.body, new RegExp(`<h2>Activity you added</h2><ul><li><a href="/board/t/${r.body.id}">45 min of padel, Tue 8 Dec</a><span class="tag ok">counts</span></li></ul>`));
    assert.match(list.body, /activity · waits for your approval/, 'the list says which ones wait for the person who looks');
    assert.match((await call(s, '/board', { as: 'carol' })).body, /activity · waits for approval/, 'and which one waits for somebody else');
    assert.match(list.body, /<details class="card prooff"><summary><h2>Add activity<\/h2>/, 'folded, so the threads stay in view');
    const action = /<form method="post" action="(\/board\/proof\?t=[A-Za-z0-9_-]{43})" enctype="multipart\/form-data" id="proof">/.exec(list.body)?.[1];
    assert.ok(action, 'a link to #proof opens it; the form token is in its address');
    assert.match(list.body, /<option value="2026-12-08">Today<\/option>/);
    assert.match(list.body, /<option value="2026-12-02">Wed 2 Dec<\/option>/);
    assert.doesNotMatch(list.body, /value="2026-12-01"/, 'only the pay window');
    assert.doesNotMatch((await call(s, '/board', { as: 'alice-bot' })).body, /Add activity/, 'not for agents');
    // the form's post (multipart, with this browser's form token in its address)
    const token = /name="csrf" value="([^"]+)"/.exec(list.body)![1];
    const cookie = (list.headers.get('set-cookie') || '').split(';')[0];
    const form = new FormData();
    form.set('date', '2026-12-07'); form.set('minutes', '25'); form.set('kind', 'running');
    form.set('image', new Blob([new Uint8Array(phonePng())], { type: 'image/png' }), 'shot.png');
    const posted = await fetch(s.url + action, { method: 'POST', headers: { 'x-office-as': 'bob', cookie }, body: form, redirect: 'manual' });
    assert.equal(posted.status, 303);
    const where = posted.headers.get('location')!;
    assert.match(where, /^\/board\/t\//);
    assert.match((await call(s, where, { as: 'bob' })).body, /25 min of running, Mon 7 Dec/);
    // refused before the body is read: another page's token, none, no sign-in, an agent
    for (const [path, as, status, words] of [['/board/proof?t=not-the-token', 'bob', 403, /too old/], ['/board/proof', 'bob', 403, /too old/], [action!, undefined, 401, /Sign in/], [action!, 'alice-bot', 403, /Only people/]] as const) {
      const refused = await unfinishedPost(s, path, { ...(as ? { 'x-office-as': as } : {}), cookie, 'content-type': 'multipart/form-data; boundary=x' });
      assert.equal(refused?.status, status, path);
      assert.match(refused!.text, words);
    }
    // Reject from the page
    const rf = new URLSearchParams({ csrf: token });
    const rej = await fetch(`${s.url}/board/t/${held.body.id}/reject`, { method: 'POST', headers: { 'x-office-as': 'alice', cookie, 'content-type': 'application/x-www-form-urlencoded' }, body: rf, redirect: 'manual' });
    assert.equal(rej.status, 303);
    assert.equal(office.activity.proofs.row(held.body.id)?.state, 'rejected');
  });
  // an office world takes no proof post, signed in or not
  const plain = testOffice({ server: { port: 0 } }, TUESDAY).office;
  await serving(plain, async (s) => {
    assert.equal((await unfinishedPost(s, '/board/proof?t=x', { 'x-office-as': 'bob', 'content-type': 'multipart/form-data; boundary=x' }))?.status, 404);
  });
  // a post that does not arrive in time ends
  const slow = Object.assign(new PassThrough(), { headers: {} }) as unknown as IncomingMessage;
  await assert.rejects(readUpload(slow, 50), (e: { status?: number }) => e.status === 408);
});

test('a form that is too large is read to its end before its answer, so no sender loses it; one that never ends is cut off', async () => {
  const { office } = world(), MB = 1024 * 1024;
  await serving(office, async (s) => {
    const page = await call(s, '/board', { as: 'bob' }), u = new URL(s.url);
    const cookie = (page.headers.get('set-cookie') || '').split(';')[0], path = /action="(\/board\/proof\?t=[^"]+)"/.exec(page.body)![1];
    const start = '--b1\r\nContent-Disposition: form-data; name="minutes"\r\n\r\n45\r\n--b1\r\nContent-Disposition: form-data; name="image"; filename="a.jpg"\r\n\r\n';
    /** A post that says it has `length` bytes: its first megabyte is sent. `answer`: its status and page, or null when the connection ended. */
    const post = (length: number): { rq: ReturnType<typeof request>; answer: Promise<{ status: number; text: string } | null> } => {
      const rq = request({ host: u.hostname, port: u.port, path, method: 'POST', headers: { 'x-office-as': 'bob', cookie, 'content-type': 'multipart/form-data; boundary=b1', 'content-length': String(length) } });
      const answer = new Promise<{ status: number; text: string } | null>((resolve) => {
        rq.on('response', (res) => { let text = ''; res.on('data', (c) => { text += c; }); res.on('end', () => resolve({ status: res.statusCode || 0, text })); });
        rq.on('error', () => resolve(null)); rq.on('close', () => resolve(null));
      });
      rq.write(Buffer.concat([Buffer.from(start), Buffer.alloc(MB - start.length, 7)]));
      return { rq, answer };
    };
    // no answer while some of it is on its way (a hosted world's connection closes with the answer)
    const large = post(8 * MB);
    assert.equal(await Promise.race([large.answer, new Promise((r) => setTimeout(r, 250, 'none yet'))]), 'none yet');
    large.rq.end(Buffer.alloc(7 * MB, 7));
    const got = await large.answer;
    assert.equal(got?.status, 413);
    assert.match(got!.text, /name="minutes"[^>]* value="45"/);
    assert.match(got!.text, /Choose the photo again/);
    // a post without an end: the world reads no more than DROP_BODY of it, and the person can post again
    const endless = post(1024 * 1024 * MB), more = Buffer.alloc(MB, 7);
    let sent = 1, over = false;
    void endless.answer.then(() => { over = true; });
    while (!over && sent < 1024) { sent++; if (!endless.rq.write(more)) await Promise.race([endless.answer, new Promise((r) => endless.rq.once('drain', r))]); }
    assert.ok(over && sent * MB > DROP_BODY && sent * MB < 2 * DROP_BODY, `it took ${sent} MB of it`);
    endless.rq.destroy();
    assert.equal((await formPost(s, path, 'bob', cookie, { minutes: '45', kind: 'padel', date: DAY, text: '' }, photo('a.jpg'))).status, 303);
  });
  // one that stops on its way is answered, with what came of it, once its time is up
  const stuck = Object.assign(new PassThrough(), { headers: {} });
  stuck.write('minutes=45');
  assert.equal((await readStart(stuck as unknown as IncomingMessage, 1024, 50)).toString(), 'minutes=45');
});

/** A post of the board page's proof form as a browser sends it: the fields in the form's order, the photo last. */
async function formPost(s: OfficeServer, action: string, as: string, cookie: string, fields: Record<string, string>, image?: Buffer, name = 'photo.jpg'): Promise<{ status: number; text: string; location: string | null }> {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  form.set('image', image ? new Blob([new Uint8Array(image)], { type: 'image/jpeg' }) : new Blob([]), image ? name : '');
  const r = await fetch(s.url + action, { method: 'POST', headers: { 'x-office-as': as, cookie }, body: form, redirect: 'manual' });
  return { status: r.status, text: await r.text(), location: r.headers.get('location') };
}
/** What the proof form on a page holds: whether it is open, the reason, the fields and the words at the photo. */
function proofFields(html: string): Record<string, string | boolean | null> {
  const at = html.indexOf('<details class="card prooff"'), f = html.slice(at, html.indexOf('</details>', at));
  const one = (re: RegExp): string | null => re.exec(f)?.[1] ?? null;
  return {
    open: /^<details class="card prooff" open>/.test(f), error: one(/<p class="note bad" role="alert">([^<]*)<\/p>/),
    minutes: one(/name="minutes"[^>]* value="([^"]*)"/), kind: one(/<select name="kind">.*?<option value="([^"]*)" selected>/), date: one(/<select name="date">.*?<option value="([^"]*)" selected>/),
    text: one(/<textarea id="ptext"[^>]*>([^<]*)<\/textarea>/), photo: one(/id="photo-state" role="status">([^<]*)<\/p>/),
  };
}

test('a refused proof form comes back with what was typed, also when its photo is too large to read; its photo must be chosen again', async () => {
  const { office: first, clock, file } = world();
  first.close();
  const dataDir = join(dirname(file), 'data'), limits = { imageBytes: 3 * 1024 * 1024, side: 2048, pixels: 2048 * 2048 };   // a hosted world's
  const runtime: Runtime = { ...nodeRuntime({ dataDir, get cfg() { return office.cfg; } }), photoWork: (p, l) => photoWork(p, l, limits), proofLimits: limits };
  const office = new Office(loadConfig(file), { clock, dataDir, runtime });
  try {
    await serving(office, async (s) => {
      const page = await call(s, '/board', { as: 'bob' });
      assert.deepEqual(proofFields(page.body), { open: false, error: null, minutes: '', kind: null, date: null, text: '', photo: '' });
      assert.match(page.body, /A JPEG or PNG, at most 3 MB and 2,048 pixels a side\. The world keeps it without its location and camera details\./, 'both limits, for a browser without the script');
      assert.match(page.body, /accept="image\/jpeg,image\/png" data-bytes="3145728" data-side="2048" data-pixels="4194304"/, 'and for the script');
      const cookie = (page.headers.get('set-cookie') || '').split(';')[0], action = /action="(\/board\/proof\?t=[^"]+)"/.exec(page.body)![1];
      // the photo is the form's last field, so what was typed is at the start of every post
      assert.ok(page.body.indexOf('name="image"') > Math.max(...['minutes', 'kind', 'date', 'text'].map((n) => page.body.indexOf(`name="${n}"`))));
      const typed = { minutes: '45', kind: 'running', date: '2026-12-06', text: 'Two sets with <b>Sam</b> & "Ana"\nafter work' };
      const kept = { open: true, minutes: '45', kind: 'running', date: '2026-12-06', text: 'Two sets with &lt;b&gt;Sam&lt;/b&gt; &amp; &quot;Ana&quot;\nafter work' };
      const again = 'Choose the photo again: the page could not keep it.';
      const fields = (html: string): unknown => { const f = proofFields(html); return { ...f, text: String(f.text).replace(/\r/g, '') }; };
      const is = (r: { status: number; text: string }, status: number, error: string, photo: string, what: string): void => {
        assert.equal(r.status, status, what);
        assert.deepEqual(fields(r.text), { ...kept, error, photo }, what);
        assert.ok(r.text.includes(`action="${action}"`), `${what}: the form can be sent again`);
        assert.match(r.text, /<form method="post" action="\/board\/post"/, `${what}: the whole page`);
      };
      is(await formPost(s, action, 'bob', cookie, typed, phonePng(0, 2049, 8)), 400, 'The photo is wider or taller than 2,048 pixels.', again, 'a photo wider than the world takes');
      is(await formPost(s, action, 'bob', cookie, typed, Buffer.from('a text, not a photo')), 400, 'The photo is a JPEG or a PNG.', again, 'a text named .jpg');
      const large = Buffer.concat([photo('a.jpg').subarray(0, 2), ...Array.from({ length: 60 }, () => segment(0xfe, Buffer.alloc(60_000))), photo('a.jpg').subarray(2)]);
      is(await formPost(s, action, 'bob', cookie, typed, large), 413, 'The photo is larger than 3 MB.', again, 'a photo of more bytes than the world takes');
      is(await formPost(s, action, 'bob', cookie, typed, Buffer.alloc(12 * 1024 * 1024, 7)), 413, 'The photo is too large: at most 3 MB.', again, 'a post too large to be read (the browser sends it all, then gets the page)');
      // without a photo nothing asks for one; a claim needs its minutes
      const none = await formPost(s, action, 'bob', cookie, { ...typed, minutes: '0' });
      assert.deepEqual([none.status, fields(none.text)], [400, { ...kept, minutes: '0', error: 'minutes is a whole number from 1 to 300.', photo: '' }]);
      // a photo part with a name and no bytes (Reload sends it like that, after a lost connection): no proof without its photo
      is(await formPost(s, action, 'bob', cookie, typed, Buffer.alloc(0)), 400, 'The photo did not arrive. Choose it again.', '', 'a photo that did not arrive');
      // what comes back has a limit: a text of a megabyte would make a page of many
      const long = await formPost(s, action, 'bob', cookie, { ...typed, minutes: '9'.repeat(5000), text: '"\r\n'.repeat(350_000) });
      assert.deepEqual([long.status, fields(long.text)], [400, { ...kept, minutes: '9'.repeat(10), text: '&quot;\n'.repeat(1000), error: 'minutes is a whole number from 1 to 300.', photo: '' }]);
      // a field that tries to leave its place stays text
      const odd = await formPost(s, action, 'bob', cookie, { minutes: '"><script>x', kind: '"><script>x', date: 'x', text: '</textarea><script>x' });
      assert.equal(odd.status, 400);
      assert.doesNotMatch(odd.text, /<script>x/);
      // a post that breaks off: what arrived whole is there
      const b = 'x1', part = (n: string, v: string): string => `--${b}\r\nContent-Disposition: form-data; name="${n}"\r\n\r\n${v}\r\n`;
      const cut = await call(s, action, { as: 'bob', raw: part('minutes', '45') + part('kind', 'running') + `--${b}\r\nContent-Disposition: form-data; name="date"\r\n\r\n2026-`, headers: { cookie, 'content-type': `multipart/form-data; boundary=${b}` } });
      assert.deepEqual([cut.status, fields(cut.body)], [400, { ...kept, date: null, text: '', error: 'Send the form again.', photo: '' }]);
      // while another proof of theirs is on its way, and past the day's limits, only the start of a post is read
      const end = office.activity.proofs.startUpload('bob');
      is(await formPost(s, action, 'bob', cookie, typed, phoneJpeg(photo('a.jpg'))), 429, 'Another activity of yours is on its way. Wait for it.', again, 'a second post at once');
      end();
      for (let i = 0; i < 10; i++) assert.equal((await formPost(s, action, 'bob', cookie, { ...typed, minutes: String(10 + i) })).status, 303);
      is(await formPost(s, action, 'bob', cookie, typed, large), 429, 'At most 10 activities a day.', again, 'past the day\'s limit');
      is(await formPost(s, action, 'bob', cookie, typed), 429, 'At most 10 activities a day.', '', 'past the day\'s limit, without a photo');
      // a page that is too old keeps nothing: its post is not known to be this person's
      const old = await formPost(s, '/board/proof?t=not-the-token', 'bob', cookie, typed, phoneJpeg(photo('a.jpg')));
      assert.equal(old.status, 403);
      assert.match(old.text, /too old/);
      assert.doesNotMatch(old.text, /after work/);
    });
  } finally { office.close(); }
});

test('a runtime of its own (runtime.ts): its photo work and limits, its photo store; the checker is not called through its fetchHub', async () => {
  const { office: first, clock, file } = world();
  first.close();
  const kept = new Map<string, Buffer>(), hub: string[] = [];
  const limits = { imageBytes: 512 * 1024, side: 1000, pixels: 100_000 };
  const runtime: Runtime = {
    scheduler: { every: () => () => {} },
    // the same work, with this runtime's bounds
    photoWork: (p, l) => photoWork(p, l, limits),
    photos: { put: async (n, b) => { kept.set(n, b); }, get: async (n) => kept.get(n) ?? null, delete: async (n) => { kept.delete(n); } },
    files: { put: async () => {}, get: async () => null, pieces: async () => null, delete: async () => {} },
    fetchHub: async (url, init) => { hub.push(url); return fetch(url, init); },
    proofLimits: limits,
  };
  const office = new Office(loadConfig(file), { clock, dataDir: join(dirname(file), 'data'), runtime });
  office.activity.proofs.checker = { url: checkerUrl, token: 'checker-token-stand-in' };
  try {
    await serving(office, async (s) => {
      seen.length = 0;
      const r = await proofDone(s, office, 'bob', { minutes: 30 }, phoneJpeg(photo('a.jpg')));
      assert.equal(r.body.proof.state, 'approved', JSON.stringify(r.body.proof));
      assert.deepEqual(hub, [], 'the checker is not the identity provider: fetch, as always');
      assert.equal(seen.length, 1);
      // the photo is in the runtime's store, without its metadata; no file of it here
      assert.deepEqual([...kept.keys()], [`${r.body.id}.jpg`]);
      for (const x of SECRETS) assert.equal(kept.get(`${r.body.id}.jpg`)!.includes(x), false, x);
      assert.equal(existsSync(join(office.dataDir, 'proofs')), false);
      const img = await call(s, `/v0/board/proofs/${r.body.id}/image`, { as: 'bob' });
      assert.equal(img.status, 200);
      assert.ok(img.bytes.equals(kept.get(`${r.body.id}.jpg`)!));
      const page = await call(s, `/board/t/${r.body.id}/image`, { as: 'bob' });
      assert.equal(page.status, 200);
      // its limits: the file's bytes, and the picture's pixels (in the photo work)
      const big = Buffer.concat([photo('a.jpg').subarray(0, 2), ...Array.from({ length: 10 }, () => segment(0xfe, Buffer.alloc(60_000))), photo('a.jpg').subarray(2)]);
      const tooBig = await proofPost(s, 'carol', { minutes: 30 }, big);
      assert.equal(tooBig.status, 413);
      assert.equal(tooBig.body.error.message, 'The photo is larger than 0.5 MB.');
      const wide = await proofPost(s, 'carol', { minutes: 30 }, phonePng(0, 400, 300));
      assert.equal(wide.status, 400);
      assert.equal(wide.body.error.message, 'The photo has more than 0.1 megapixels.');
      assert.match((await call(s, '/board', { as: 'bob' })).body, /A JPEG or PNG, at most 0\.5 MB and 0\.1 megapixels\./);
      // "Delete all my activity" takes the photo from the runtime's store
      assert.equal((await call(s, '/v0/activity', { as: 'bob', method: 'DELETE' })).status, 200);
      assert.equal(kept.size, 0);
    });
  } finally { office.close(); }
});

test('a photo store with no room (PhotosFull): the proof stays, as a claim without its photo, held with the reason; the store\'s words reach nobody', async () => {
  const { office: first, clock, file } = world();
  first.close();
  const kept = new Map<string, Buffer>();
  let full = true;
  const runtime: Runtime = {
    ...nodeRuntime({ dataDir: join(dirname(file), 'data'), get cfg() { return office.cfg; } }),
    photos: {
      put: async (n, b) => { if (full) throw new PhotosFull(); kept.set(n, b); },
      get: async (n) => kept.get(n) ?? null,
      delete: async (n) => { kept.delete(n); },
    },
  };
  const office = new Office(loadConfig(file), { clock, dataDir: join(dirname(file), 'data'), runtime });
  office.activity.proofs.checker = { url: checkerUrl, token: 'checker-token-stand-in' };
  try {
    await serving(office, async (s) => {
      seen.length = 0;
      const r = await proofPost(s, 'bob', { minutes: 30 }, phoneJpeg(photo('a.jpg')));
      assert.equal(r.status, 201, JSON.stringify(r.body));
      validThread(r.body);
      assert.deepEqual([r.body.proof.state, r.body.proof.source, r.body.proof.held_reason, r.body.proof.image], ['held', 'peer', HELD.photosFull, undefined]);
      assert.doesNotMatch(JSON.stringify(r.body), /photo store is full/);
      assert.equal(kept.size, 0);
      assert.equal(seen.length, 0, 'a claim is not checked');
      assert.equal((await call(s, `/v0/board/proofs/${r.body.id}/image`, { as: 'bob' })).status, 404);
      // a teammate's Approve makes it count, as any claim
      assert.equal((await call(s, `/v0/board/threads/${r.body.id}/replies`, { as: 'carol', body: { approve: true } })).status, 201);
      assert.equal(office.activity.proofs.row(r.body.id)?.state, 'approved');
      // the photo's fingerprints stay: the same photo, once there is room, is a photo used before
      full = false;
      const again = await proofPost(s, 'bob', { minutes: 30 }, phoneJpeg(photo('a.jpg')));
      assert.equal(again.status, 201);
      assert.equal(again.body.proof.state, 'held');
      assert.deepEqual(again.body.proof.reused, { thread: r.body.id, date: DAY });
      assert.deepEqual([...kept.keys()], [`${again.body.id}.jpg`]);
    });
  } finally { office.close(); }
});

test('any other photo failure fails the post (the usual error) and leaves no thread, also on a retry; a thread that fails takes its photo with it', async () => {
  const { office: first, clock, file } = world();
  first.close();
  const kept = new Map<string, Buffer>();
  let fail = true;
  const runtime: Runtime = {
    ...nodeRuntime({ dataDir: join(dirname(file), 'data'), get cfg() { return office.cfg; } }),
    photos: {
      put: async (n, b) => { if (fail) throw new Error('the store said: no (SECRET-STORE-WORDS)'); kept.set(n, b); },
      get: async (n) => kept.get(n) ?? null,
      delete: async (n) => { kept.delete(n); },
    },
  };
  const office = new Office(loadConfig(file), { clock, dataDir: join(dirname(file), 'data'), runtime });
  office.activity.proofs.checker = { url: checkerUrl, token: 'checker-token-stand-in' };
  const threads = (): number => Number(office.store.get('SELECT COUNT(*) AS n FROM board_threads')?.n);
  const lines: string[] = [];
  log.setSink((l) => lines.push(l));
  try {
    await serving(office, async (s) => {
      const before = threads();
      for (let i = 0; i < 2; i++) {
        const r = await proofPost(s, 'bob', { minutes: 30 }, phoneJpeg(photo('a.jpg')));
        assert.deepEqual([r.status, r.body], [500, { error: 'server error' }]);
      }
      assert.equal(threads(), before, 'no thread without its proof');
      assert.equal(Number(office.store.get('SELECT COUNT(*) AS n FROM proofs')?.n), 0);
      assert.equal(lines.filter((l) => l.includes('SECRET-STORE-WORDS')).length, 2, 'the operator\'s log has it, once a try');
      // the photo is kept, then its thread fails (bob's 20 posts a minute): the photo goes again
      fail = false;
      for (let i = 0; i < 20; i++) assert.equal((await call(s, '/v0/board/threads', { as: 'bob', body: { title: `Post ${i}`, body: 'x' } })).status, 201);
      const limited = await proofPost(s, 'bob', { minutes: 30 }, phoneJpeg(photo('a.jpg')));
      assert.deepEqual([limited.status, limited.body.error?.message], [429, 'At most 20 posts a minute.']);
      await new Promise((r) => setImmediate(r));
      assert.deepEqual([...kept.keys()], []);
      assert.equal(threads(), before + 20);
    });
  } finally { log.setSink(null); office.close(); }
});

test('the server on a computer (its photos as files) is never full: a file that cannot be written fails the post as before, and leaves no thread', async () => {
  const { office } = world();
  // the photos' folder is a file: nothing can be written there
  mkdirSync(office.dataDir, { recursive: true });
  writeFileSync(join(office.dataDir, 'proofs'), 'not a folder');
  await assert.rejects(nodeRuntime({ dataDir: office.dataDir, cfg: office.cfg }).photos.put('t_x.jpg', Buffer.from('x')), (e: Error) => !(e instanceof PhotosFull) && /EEXIST|ENOTDIR/.test(String((e as NodeJS.ErrnoException).code)));
  const threads = (): number => Number(office.store.get('SELECT COUNT(*) AS n FROM board_threads')?.n);
  log.setSink(() => {});
  try {
    await serving(office, async (s) => {
      const before = threads();
      const r = await proofPost(s, 'bob', { minutes: 30 }, phoneJpeg(photo('a.jpg')));
      assert.deepEqual([r.status, r.body], [500, { error: 'server error' }]);
      assert.equal(threads(), before);
      // without a photo, the claim posts as always
      const claim = await proofPost(s, 'bob', { minutes: 30 });
      assert.deepEqual([claim.status, claim.body.proof.state, claim.body.proof.held_reason], [201, 'held', HELD.noPhoto]);
    });
  } finally { log.setSink(null); office.close(); }
});

test('a runtime that asks for more than the most gets the most: 5 MB a photo, 30,000 pixels a side, 40 megapixels', async () => {
  const { office: first, clock, file } = world();
  first.close();
  const dataDir = join(dirname(file), 'data');
  const asks = { imageBytes: 6 * 1024 * 1024, side: 40_000, pixels: 50_000_000 };
  const runtime: Runtime = { ...nodeRuntime({ dataDir, get cfg() { return office.cfg; } }), photoWork: (p, l) => photoWork(p, l, asks), proofLimits: asks };
  const office = new Office(loadConfig(file), { clock, dataDir, runtime });
  office.activity.proofs.checker = { url: checkerUrl, token: 'checker-token-stand-in' };
  try {
    assert.equal(photoBytes(office.runtime.proofLimits), 5 * 1024 * 1024);
    assert.equal((await office.runtime.photoWork(zeroPng(35_000, 1), PHOTO_WORK)).invalid, 'The photo is wider or taller than 30,000 pixels.');
    assert.equal((await office.runtime.photoWork(zeroPng(30_000, 1400, 1, 0), PHOTO_WORK)).invalid, 'The photo has more than 40 megapixels.');
    await serving(office, async (s) => {
      // a photo over 5 MB and under the 6 MB asked for (in a post under the 7 MB a post may be)
      const big = Buffer.concat([photo('a.jpg').subarray(0, 2), ...Array.from({ length: 90 }, () => segment(0xfe, Buffer.alloc(60_000))), photo('a.jpg').subarray(2)]).subarray(0, 5_300_000);
      const r = await proofPost(s, 'bob', { minutes: 30 }, big);
      assert.equal(r.status, 413, JSON.stringify(r.body).slice(0, 200));
      assert.equal(r.body.error.message, 'The photo is larger than 5 MB.');
      assert.match((await call(s, '/board', { as: 'bob' })).body, /A JPEG or PNG, at most 5 MB and 40 megapixels\./);
    });
  } finally { office.close(); }
});
