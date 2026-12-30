// What is open at once (limits.ts OpenLimiter; web.ts readBody, sendPieces): posts that never end, uploads that never
// end and files that nobody reads may not fill the memory of an office, and may not keep the others out. Counted here:
// places, bytes and pieces, never how long something took (the rules' own times are given, or short).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { connect, type Socket } from 'node:net';
import { join } from 'node:path';
import { Readable, Writable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { SQL_LIMITS, testOffice } from './helpers.ts';
import { bigModel, png } from './made-files.ts';
import { OpenLimiter, type Place } from '../src/limits.ts';
import { HttpError, inPieces, readBody, sendPieces } from '../src/web.ts';
import { BODIES, BODIES_EACH, FILES_OUT, startServer } from '../src/http.ts';
import { IN_EACH } from '../src/looks/api.ts';
import { hookSecret } from '../src/connectors/github-hook.ts';
import { openNodeSqlite } from '../src/db/node-sqlite.ts';
import { FILE_PIECE, fileFolder, fileTable } from '../src/runtime.ts';
import { log } from '../src/log.ts';

const MB = 1 << 20;
/** Until `ok` says so (on a busy computer that may take a while). */
const until = async (ok: () => boolean | Promise<boolean>, what: string): Promise<void> => {
  for (let i = 0; i < 3000; i++) { if (await ok()) return; await new Promise((r) => setTimeout(r, 10)); }
  assert.fail('it never happened: ' + what);
};
const status = (p: Promise<unknown>): Promise<number | string> => p.then(() => 'ok', (e) => (e instanceof HttpError ? e.status : String(e)));

// The server's own waiting timers hold no process open (unref). Where a test waits for nothing else, Node would end before
// the timer does: this one holds it.
let awake: ReturnType<typeof setInterval>;
before(() => { awake = setInterval(() => {}, 1000); });
after(() => clearInterval(awake));

// ---- places

test('places: so many for each key, one is given back once, and one that has none for one of its keys takes none', () => {
  const l = new OpenLimiter(), a = l.take([['ann', 2], ['all', 3]]);
  assert.ok(a); assert.ok(l.take([['ann', 2], ['all', 3]])); assert.equal(l.take([['ann', 2], ['all', 3]]), null);
  assert.deepEqual([l.count('ann'), l.count('all')], [2, 2], 'the refused one counts nowhere');
  assert.ok(l.take([['bob', 2], ['all', 3]])); assert.equal(l.take([['cat', 2], ['all', 3]]), null);
  a(); a(); // (twice is once)
  assert.deepEqual([l.count('ann'), l.count('bob'), l.count('cat'), l.count('all')], [1, 1, 0, 2]);
  assert.ok(l.take([['cat', 2], ['all', 3]]));
});

test('places: a late one that can be stopped ends for a newcomer, the oldest first; one that just came, or that cannot be stopped, does not', () => {
  let now = 0; const ended: string[] = [], l = new OpenLimiter({ lateMs: 2000, now: () => now });
  const come = (who: string): Place | null => l.take([[who, 2], ['all', 3]], () => ended.push(`${who} of ${now}`));
  come('ann'); now = 500; come('ann'); now = 900; come('bob');
  now = 1900;
  assert.deepEqual([come('cat'), ended], [null, []], 'nobody is late yet');
  now = 2100;
  assert.ok(come('cat')); assert.deepEqual([ended, l.count('ann'), l.count('all')], [['ann of 2100'], 1, 3], 'the oldest one');
  now = 3000;
  assert.ok(come('bob')); assert.deepEqual([ended.length, l.count('ann'), l.count('bob')], [2, 0, 2]);
  // files on their way in and out are not stopped for others: they wait
  const still = new OpenLimiter({ now: () => now }); still.take([['f', 1]]); now += 60_000;
  assert.equal(still.take([['f', 1]], () => {}), null);
});

test('places: a line is served in order as the open ones become late, so whoever waits behind a flood gets a turn too', async () => {
  let now = 0; // (the time of this test: they all come at one moment, also on a busy computer)
  const l = new OpenLimiter({ lateMs: 30, now: () => now }), got: string[] = [], come = (who: string): void => { void l.wait([[who, 1], ['all', 2]], 60_000, () => {}).then((p) => { got.push(p ? who : 'nobody'); }); };
  // eight that never end, each of another address, then an honest one
  for (let i = 0; i < 8; i++) come(`flood ${i}`);
  come('honest');
  await until(() => { now += 30; return got.length === 9; }, 'everybody had a turn');
  assert.deepEqual(got, [...Array.from({ length: 8 }, (_, i) => `flood ${i}`), 'honest']);
  assert.equal(l.count('all'), 2);
  // eight of two addresses: whoever has one open, or more of its own in line, lets the honest one go first
  const m = new OpenLimiter({ lateMs: 30, now: () => now }), seen: string[] = [], ask = (who: string): void => { void m.wait([[who, 4], ['all', 2]], 60_000, () => {}).then((p) => { seen.push(p ? who : 'nobody'); }); };
  for (let i = 0; i < 8; i++) ask(i % 2 ? 'a' : 'b');
  ask('honest');
  await until(() => { now += 30; return seen.length === 9; }, 'everybody had a turn again');
  assert.equal(seen.indexOf('honest'), 2, seen.join(' '));
});

test('places: who finds none waits in line, gets one in the order of coming, and is refused when none came in time or the line is full', async () => {
  const l = new OpenLimiter({ line: 2 }), first = l.take([['ann', 1]])!, got: string[] = [];
  const b = l.wait([['ann', 1]], 60_000).then((p) => { got.push('b'); return p!; }), c = l.wait([['ann', 1]], 60_000).then((p) => { got.push('c'); return p!; });
  assert.equal(await l.wait([['ann', 1]], 60_000), null, 'the line has two places here');
  assert.ok(await l.wait([['bob', 1]], 60_000), 'another one\'s line is another line');
  first(); const pb = await b; assert.deepEqual([got, l.count('ann')], [['b'], 1]);
  assert.equal(await l.wait([['ann', 1]], 5), null, 'none in time');
  pb(); (await c)(); assert.deepEqual([got, l.count('ann')], [['b', 'c'], 0]);
});

// ---- a request's body

/** A request whose body comes when the test says so. */
const post = (headers: Record<string, string> = {}): Readable & IncomingMessage => Object.assign(new Readable({ read() {} }), { headers, socket: { remoteAddress: '10.0.0.9' } }) as unknown as Readable & IncomingMessage;

test('a body: one that says that it is too large is refused before anything came, one that grows too large is not kept, and a small piece at a time is no problem', async () => {
  const large = post({ 'content-length': String(MB + 1) });
  assert.equal(await status(readBody(large)), 413);
  const grows = post(), r = status(readBody(grows, 1000));
  grows.push(Buffer.alloc(600)); grows.push(Buffer.alloc(600));
  assert.equal(await r, 413);
  // what still comes is dropped, not kept: the stream flows
  grows.push(Buffer.alloc(5000)); await until(() => grows.readableLength === 0, 'the rest is dropped');
  const slow = post(), text = 'every byte by itself '.repeat(50), all = readBody(slow, 2000);
  for (const c of Buffer.from(text)) slow.push(Buffer.from([c]));
  slow.push(null);
  assert.equal((await all).toString(), text);
  assert.equal((await readBody(Object.assign(Readable.from([]), { headers: {} }) as unknown as IncomingMessage)).length, 0);
});

test('a body that never ends gets 408, and its connection ends when nothing more comes', async () => {
  const req = post({ 'content-length': '100' }); req.push(Buffer.alloc(10));
  assert.equal(await status(readBody(req, MB, { ms: 20 })), 408);
  await until(() => req.destroyed, 'the request ends');
  const stop = new AbortController(), other = post(), r = status(readBody(other, MB, { signal: stop.signal }));
  stop.abort(); assert.equal(await r, 408, 'its place went to another one');
});

test('bodies that break off are no errors, and all together one line in the log', async () => {
  const lines: string[] = []; log.setSink((l) => lines.push(l));
  try {
    for (let i = 0; i < 50; i++) {
      const req = post({ 'content-length': '100' }), r = status(readBody(req));
      req.push(Buffer.from('the secret words of a post'));
      setImmediate(() => (i % 2 ? req.destroy() : req.destroy(new Error('aborted'))));
      assert.equal(await r, 400);
    }
    const gone = post(); gone.destroy(); await until(() => gone.closed, 'closed');
    assert.equal(await status(readBody(gone)), 400, 'gone while it waited for its turn');
  } finally { log.setSink(null); }
  assert.equal(lines.length, 1, lines.join('\n'));
  assert.match(lines[0], /"level":"info"/); assert.doesNotMatch(lines[0], /secret words/);
});

test('all bodies together: past 48 MB the one that has been coming for longest ends, and the new one arrives', async () => {
  const coming = Array.from({ length: 13 }, () => post({ 'content-length': String(4 * MB) })), ends: Array<number | string> = [];
  const all = coming.map((req, i) => status(readBody(req, 4 * MB)).then((s) => { ends[i] = s; }));
  for (const req of coming) { req.push(Buffer.alloc(1000)); await new Promise((r) => setImmediate(r)); }
  await until(() => ends[0] !== undefined, 'the oldest one ends');
  assert.deepEqual(Object.entries(ends), [['0', 408]], 'twelve times 4 MB fit');
  for (const req of coming.slice(1)) { req.push(Buffer.alloc(4 * MB - 1000)); req.push(null); }
  await Promise.all(all);
  assert.deepEqual(ends.slice(1), Array(12).fill('ok'));
});

// ---- a file on its way out

/** An answer whose reader takes only what the test lets it take. */
function reader(): { res: ServerResponse; take(): void; got: Buffer[] } {
  const got: Buffer[] = []; let next: (() => void) | null = null;
  const res = new Writable({ highWaterMark: 1000, write(c, _e, done) { got.push(c); next = done; } });
  return { res: res as unknown as ServerResponse, got, take() { const n = next; next = null; n?.(); } };
}
/** `n` pieces of 1000 bytes, and how many were asked for. */
function made(n: number, broken = Infinity): { pieces: AsyncIterable<Buffer>; asked: number; let: boolean } {
  const o = { asked: 0, let: false, pieces: null as unknown as AsyncIterable<Buffer> };
  o.pieces = (async function* () { try { for (let i = 0; i < n; i++) { o.asked++; if (i === broken) throw new Error('a file is not whole'); yield Buffer.alloc(1000, i); } } finally { o.let = true; } })();
  return o;
}

test('a file goes out as it is taken: a reader who takes nothing gets one piece, one who goes ends it, and one who sleeps too', async () => {
  const slow = reader(), file = made(100), sent = sendPieces(slow.res, file.pieces);
  await until(() => slow.got.length === 1, 'the first piece');
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual([file.asked, slow.got.length], [1, 1]);
  slow.take(); await until(() => slow.got.length === 2, 'the second piece');
  assert.equal(file.asked, 2);
  slow.res.destroy(); await sent;
  assert.deepEqual([file.asked, file.let], [2, true], 'nothing more is read, and the file is let go');

  const asleep = reader(), other = made(100);
  await sendPieces(asleep.res, other.pieces, 30);
  assert.deepEqual([asleep.res.destroyed, other.asked, other.let], [true, 1, true]);

  const whole = reader(), three = made(3), done = sendPieces(whole.res, three.pieces); let over = false; void done.then(() => { over = true; });
  await until(() => { whole.take(); return over; }, 'all of it');
  assert.deepEqual([Buffer.concat(whole.got).length, whole.res.writableFinished], [3000, true]);

  const lines: string[] = []; log.setSink((l) => lines.push(l));
  try { const half = reader(), torn = made(3, 1), end = sendPieces(half.res, torn.pieces); await until(() => { half.take(); return half.res.destroyed; }, 'the connection ends'); await end; }
  finally { log.setSink(null); }
  assert.match(lines.join(), /not sent whole/, 'half a file does not look like a whole one');
  const parts: number[] = []; for await (const p of inPieces(Buffer.alloc(2500), 1000)) parts.push(p.length);
  assert.deepEqual(parts, [1000, 1000, 500]);
});

test('the stores give a file piece by piece: read when it is asked for, nothing for a name that is none, and never half a file in silence', async () => {
  const { office } = testOffice(), sql = openNodeSqlite(':memory:', SQL_LIMITS), id = 'f_' + 'cd'.repeat(20);
  const big = Buffer.alloc(2 * FILE_PIECE + 300_000); for (let i = 0; i < big.length; i += 4096) big.writeUInt32LE(i, i);
  let reads = 0; const get = sql.get.bind(sql); sql.get = ((...a: Parameters<typeof get>) => { reads++; return get(...a); }) as typeof get;
  for (const store of [fileFolder(join(office.dataDir, 'pieces')), fileTable(sql)]) {
    assert.equal(await store.pieces(id, big.length), null, 'no such file');
    await store.put(id, big);
    for (const bad of ['../office.sqlite', id + '/../x', '']) assert.equal(await store.pieces(bad, 10), null);
    const got: Buffer[] = []; reads = 0;
    for await (const p of (await store.pieces(id, big.length))!) {
      got.push(Buffer.from(p)); assert.ok(p.length <= FILE_PIECE / 4, String(p.length));
      if (reads) assert.equal(reads, got.length + 1, 'one read for each piece, after the one that finds the file');
    }
    assert.ok(Buffer.concat(got).equals(big));
  }
  sql.run('DELETE FROM file_parts WHERE id = ? AND part = 1', [id]);
  await assert.rejects(async () => { for await (const p of (await fileTable(sql).pieces(id, big.length))!) void p; }, /not whole/);
  sql.close(); office.close();
});

// ---- over the web

/** An office on the web with the GitHub messages on and a file of nearly 4 MB in it, behind a proxy (so that a test may
 *  call from many addresses). `open` is the office's own count of what is open. */
async function onTheWeb(turnMs = 60_000) {
  const t = testOffice({ sources: [{ id: 'github', type: 'github-hook', privacy: 'members' }], server: { port: 0, trust_proxy: true } });
  const secret = hookSecret(t.office, 'github', 'alice'), wait = OpenLimiter.prototype.wait;
  const seen = { open: null as OpenLimiter | null, most: {} as Record<string, number> };
  // every turn is asked for here: whose count it is, how many are open then, and no longer than the test wants
  OpenLimiter.prototype.wait = async function (keys, ms, stop) {
    seen.open = this;
    const place = await wait.call(this, keys, Math.min(ms, turnMs), stop);
    for (const [key] of keys) seen.most[key] = Math.max(seen.most[key] ?? 0, this.count(key));
    return place;
  };
  const big = await t.office.looks.keep('alice', bigModel()), logo = await t.office.looks.keep('alice', png(16, 16));
  const srv = await startServer(t.office, { port: 0, host: '127.0.0.1' }), { port } = new URL(srv.url), sockets: Socket[] = [];
  /** A request as bytes: `more` bytes of a body come, and then nothing. `answer()` is what came back so far. */
  const raw = (method: string, path: string, headers: Record<string, string>, more = 0): { socket: Socket; answer(): string } => {
    const s = connect({ port: Number(port), host: '127.0.0.1' }), got: Buffer[] = []; s.on('error', () => {});
    if (method === 'POST') s.on('data', (c: Buffer) => got.push(c));
    s.write(`${method} ${path} HTTP/1.1\r\nhost: 127.0.0.1:${port}\r\n${Object.entries(headers).map(([k, v]) => `${k}: ${v}\r\n`).join('')}\r\n`);
    if (more) s.write(Buffer.alloc(more, 'x'));
    sockets.push(s);
    return { socket: s, answer: () => Buffer.concat(got).toString('latin1') };
  };
  let pings = 0;
  const ping = (from: string): Promise<number> => {
    const body = JSON.stringify({ zen: `Hello ${++pings}`, hook_id: 7, hook: { type: 'Repository', events: ['pull_request'] }, repository: { id: 1, full_name: 'example-org/web' } });
    return fetch(`${srv.url}/hooks/github`, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-forwarded-for': from, 'x-github-event': 'ping', 'x-github-delivery': `d-${pings}`, 'x-hub-signature-256': 'sha256=' + createHmac('sha256', secret).update(body).digest('hex') } }).then((r) => r.status);
  };
  return { ...t, srv, seen, raw, ping, big, logo, async close() { for (const s of sockets) s.destroy(); OpenLimiter.prototype.wait = wait; await srv.close(); t.office.close(); } };
}

test('posts that never end: at most 4 of one address and 16 in all are open, and GitHub\'s own message still gets in', async () => {
  const w = await onTheWeb();
  try {
    const endless = (from: string): ReturnType<typeof w.raw> => w.raw('POST', '/hooks/github', { 'x-forwarded-for': from, 'content-type': 'application/json', 'content-length': String(MB) }, 100_000);
    const one = Array.from({ length: 12 }, () => endless('203.0.113.5')), hooks = (): number => w.seen.open?.count('hook') ?? 0;
    await until(() => hooks() === BODIES_EACH, 'the first ones have their places');
    assert.equal(await w.ping('198.51.100.7'), 202, 'another address has places of its own');
    assert.equal(hooks(), BODIES_EACH, 'and gave its place back');
    const more = Array.from({ length: 30 }, (_, i) => endless(`203.0.113.${20 + i}`));
    await until(() => hooks() === BODIES.hook, 'all places are taken');
    // every place is held by a post that never ends, and others wait in front of it: GitHub's message gets its turn
    assert.equal(await w.ping('198.51.100.7'), 202);
    const answered = [...one, ...more].filter((p) => p.answer().startsWith('HTTP/1.1 408'));
    assert.ok(answered.length >= 1, 'whoever had to go is told');
    const most = Object.entries(w.seen.most).filter(([k]) => k.startsWith('hook'));
    assert.ok(most.length > 10); for (const [key, n] of most) assert.ok(n <= (key === 'hook' ? BODIES.hook : BODIES_EACH), `${key}: ${n}`);
    for (const p of [...one, ...more]) p.socket.destroy();
    await until(() => hooks() === 0, 'who goes gives the place back');
    // one that says it is too large is refused at once
    const large = w.raw('POST', '/hooks/github', { 'x-forwarded-for': '203.0.113.99', 'content-length': String(MB + 1) });
    await until(() => large.answer().startsWith('HTTP/1.1 413'), 'too large');
  } finally { await w.close(); }
});

test('an address whose posts keep breaking off is refused before anything is read, for a minute', async () => {
  const w = await onTheWeb();
  try {
    const answer = async (): Promise<string> => {
      const p = w.raw('POST', '/hooks/github', { 'x-forwarded-for': '203.0.113.5', 'content-length': '100' }, 10); p.socket.end();
      let over = false; p.socket.once('close', () => { over = true; }); await until(() => over, 'an end');
      return p.answer();
    };
    for (let i = 0; i < 30; i++) await answer();
    const p = w.raw('POST', '/hooks/github', { 'x-forwarded-for': '203.0.113.5', 'content-length': '100' }, 10);
    await until(() => p.answer().startsWith('HTTP/1.1 429'), 'refused'); assert.match(p.answer(), /retry-after: 60/i);
    assert.equal(await w.ping('198.51.100.7'), 202);
  } finally { await w.close(); }
});

test('uploads that never end: two at once for a person, the next one is told to come back, and others can still send', async () => {
  const w = await onTheWeb(50);
  try {
    const up = (as: string): ReturnType<typeof w.raw> => w.raw('POST', '/v0/files', { 'x-office-as': as, 'content-type': 'model/gltf-binary', 'content-length': String(4 * MB) }, 100_000);
    const alice = Array.from({ length: 6 }, () => up('alice'));
    await until(() => alice.filter((p) => p.answer().startsWith('HTTP/1.1 429')).length === 4, 'four are refused');
    const no = alice.find((p) => p.answer())!.answer(); assert.match(no, /retry-after: 5/i); assert.match(no, /"code":"rate_limited"/);
    assert.deepEqual([w.seen.open!.count('in alice'), w.seen.open!.count('in'), w.seen.most['in alice']], [IN_EACH, IN_EACH, IN_EACH]);
    const bob = await fetch(`${w.srv.url}/v0/files`, { method: 'POST', body: new Uint8Array(png(9, 9)), headers: { 'x-office-as': 'bob', 'content-type': 'image/png' } });
    assert.equal(bob.status, 200);
    for (const p of alice) p.socket.destroy();
    await until(() => w.seen.open!.count('in') === 0, 'the places are free again');
  } finally { await w.close(); }
});

test('files that nobody reads: six at once for a person, of which little is read; a page that wants many at once gets them all; and one it has already is not read again', async () => {
  const w = await onTheWeb();
  try {
    // A system takes a part of each answer from the server before anybody reads it: some hundred kB on a Mac, a few MB on Linux,
    // which is a whole file of ours, so its place is free again and the next one begins. How many are open at once shows
    // with one that is larger than all buffers: the office thinks that this logo has a gigabyte
    const long = await w.office.looks.keep('alice', png(17, 17)), GB = 1024 * MB, part = Buffer.alloc(FILE_PIECE / 4);
    w.office.store.run('UPDATE files SET size = ? WHERE id = ?', GB, long.id);
    const files = w.office.runtime.files, read = { long: 0, bytes: 0, others: 0, whole: 0 }, pieces = files.pieces.bind(files), get = files.get.bind(files);
    let six = (): void => {}; const sixOpen = new Promise<void>((r) => { six = r; }), as = (who: string): Record<string, string> => ({ 'x-office-as': who });
    files.pieces = async (id, size) => {
      if (id === long.id) { read.long++; return (async function* () { for (let at = 0; at < size; at += part.length) { read.bytes += part.length; yield part; } })(); }
      read.others++;
      // carol's first ones do not go out before six of hers are open: so the others of hers do wait in line
      if (id === w.logo.id) { if (w.seen.open!.count('out carol') === FILES_OUT) six(); await sixOpen; }
      return pieces(id, size);
    };
    files.get = (id) => { read.whole++; return get(id); };
    const unread = Array.from({ length: 30 }, () => { const p = w.raw('GET', `/v0/files/${long.id}`, as('bob')); p.socket.pause(); return p; });
    await until(() => read.long === FILES_OUT, 'six begin');
    // the others of the office are not in bob's line: many at once, and each of them arrives
    const many = await Promise.all(Array.from({ length: 40 }, async () => { const r = await fetch(`${w.srv.url}/v0/files/${w.logo.id}`, { headers: as('carol') }); return [r.status, (await r.arrayBuffer()).byteLength]; }));
    assert.deepEqual(many, Array(40).fill([200, w.logo.size]));
    assert.deepEqual([w.seen.open!.count('out bob'), w.seen.most['out bob'], w.seen.most['out carol']], [FILES_OUT, FILES_OUT, FILES_OUT]);
    assert.deepEqual([read.long, read.others, read.whole], [FILES_OUT, 40, 0], 'no seventh one of bob\'s was opened');
    assert.ok(read.bytes < FILES_OUT * 64 * MB, `${read.bytes} bytes were read for nobody`);
    for (const p of unread) p.socket.destroy();
    await until(() => w.seen.open!.count('out bob') === 0, 'who goes gives the place back');
    const whole = await fetch(`${w.srv.url}/v0/files/${w.big.id}`, { headers: as('bob') }), tag = whole.headers.get('etag')!;
    assert.deepEqual([whole.status, Number(whole.headers.get('content-length')), (await whole.arrayBuffer()).byteLength], [200, w.big.size, w.big.size]);
    const before = { ...read }, again = await fetch(`${w.srv.url}/v0/files/${w.big.id}`, { headers: { ...as('bob'), 'if-none-match': tag } });
    assert.deepEqual([again.status, read], [304, before], 'nothing is read for a file that did not change');
  } finally { await w.close(); }
});
