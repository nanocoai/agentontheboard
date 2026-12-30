// The demo office as somebody finds it who tries it on their own computer (examples/office.demo.yaml, compose.yaml): the
// made-up people ask them something that the office can answer, one question at a time, and answer what they are asked:
// after a minute, or at once after a ping (src/demo.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../src/config.ts';
import { startSeeder } from '../src/demo.ts';
import { Office } from '../src/office.ts';
import { startServer } from '../src/http.ts';
import { log } from '../src/log.ts';
import { ROOT, TestClock, specErrors } from './helpers.ts';

type Wait = { id: string; from: string; to: string[]; subject?: { ref?: string; title?: string }; reply?: { options: string[] } };
type Feed = { viewer: { person: string }; waits: Wait[]; scores: Record<string, { xp: number }>; activity?: unknown };
const MIN = 60_000, sleep = (n: number): Promise<void> => new Promise((ok) => setTimeout(ok, n));

/** The demo office on a clock of its own. Its next event comes every few milliseconds, whatever the clock says. */
async function home(at: string, change: (cfg: ReturnType<typeof loadConfig>) => void = () => {}) {
  process.env.OFFICE_DEMO_SECRET = 'demo-only'; log.setLevel('error');
  const cfg = loadConfig(join(ROOT, 'examples', 'office.demo.yaml')), clock = new TestClock(at); cfg.demo!.interval_seconds = 0.03; change(cfg);
  const office = new Office(cfg, { dataDir: mkdtempSync(join(tmpdir(), 'office-home-')), clock }), srv = await startServer(office, { port: 0, host: '127.0.0.1' });
  // how often the others have looked around: a slow machine needs longer for a few steps of theirs
  const plain = globalThis.fetch; let looked = 0;
  globalThis.fetch = async (url, o) => { const res = await plain(url, o); if (String(url).endsWith('/v0/feed') && new Headers(o?.headers).has('x-office-as')) looked++; return res; };
  const seed = (): (() => void) => startSeeder(cfg, srv.url, () => clock.now()); let stop = seed(), n = 0;
  const json = async (path: string, body?: unknown, as?: string): Promise<any> => (await fetch(srv.url + path, { method: body ? 'POST' : 'GET', headers: { ...(as ? { 'x-office-as': as } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })).json();
  const feed = (): Promise<Feed> => json('/v0/feed');
  /** Waits until it is so; the test ends when it never is. */
  const until = async <T>(what: string, f: (x: Feed) => T | undefined | false): Promise<T> => { for (let i = 0; i < 300; i++) { const r = f(await feed()); if (r) return r; await sleep(20) } return assert.fail(`never: ${what}`) };
  return {
    clock, json, feed, until, seen: () => json('/v0/board/threads?filter=all&limit=100').then((r: { threads: Array<{ title: string; author: { id: string }; replies: number }> }) => r.threads),
    act: async (type: string, more: Record<string, unknown>) => { const r = await json('/v0/actions', { spec: 'agent-office-feed/0.1', id: `at-home-${++n}`, type, ...more }); assert.equal(r.ok, true, JSON.stringify(r)); return r },
    /** Time for several more steps of the demo. */
    rest: async () => { const from = looked; await sleep(260); for (let i = 0; looked && looked < from + 3 && i < 400; i++) await sleep(20) },
    restart: () => { stop(); stop = seed() }, end: async () => { stop(); await sleep(60); globalThis.fetch = plain; await srv.close(); office.close() },
  };
}
const forMe = (f: Feed): Wait | undefined => f.waits.find((w) => w.to.includes('alice'));

test('at home somebody asks you something, and you answer it in the office; the next question comes some time later', async () => {
  // in the evening of a Saturday: nobody sleeps in the demo
  const h = await home('2026-12-05T22:00:00Z'); try {
    const first = await h.until('a question for Alice', (f) => f.viewer.person === 'alice' && forMe(f));
    assert.equal(first.from, 'carol'); assert.deepEqual(first.reply?.options, ['yes', 'no', 'message'], 'one key answers it'); assert.deepEqual(specErrors('feed', await h.feed()), []);
    await h.rest(); assert.equal((await h.feed()).waits.filter((w) => w.to.includes('alice')).length, 1, 'one question at a time'); assert.equal((await h.seen()).length, 1);
    h.restart(); await h.rest(); assert.equal((await h.seen()).length, 1, 'nor a second one after a restart');
    h.clock.add(MIN); await h.act('reply', { wait: first.id, choice: 'yes' }); await h.until('nobody waits for Alice', (f) => !forMe(f));
    h.clock.add(1.5 * MIN); await h.rest(); assert.equal((await h.seen()).length, 1, 'time to look around');
    // (the pause begins when they see that nobody waits any more, on a slow machine some steps later: so the clock goes on until it is over)
    const next = await h.until('the next question', (f) => { h.clock.add(10_000); return forMe(f) }); assert.notEqual(next.subject?.title, first.subject?.title);
  } finally { await h.end(); }
});

test('at home whoever you ask answers in a minute, and at once after a ping; your pull request gets its review and is merged', async () => {
  const h = await home('2026-12-02T10:00:00Z'); try {
    const mine = (f: Feed, to: string): Wait | undefined => f.waits.find((w) => w.from === 'alice' && w.to.includes(to) && /^board:t_/.test(w.subject?.ref ?? ''));
    await h.until('a question for Alice', forMe);
    await h.json('/v0/board/threads', { title: 'Do you like the new door?', ask: ['dave'] }); await h.until('Alice waits for Dave', (f) => mine(f, 'dave'));
    h.clock.add(0.5 * MIN); await h.rest(); assert.ok(mine(await h.feed(), 'dave'), 'people think first'); h.clock.add(0.6 * MIN); await h.until('Dave answers', (f) => !mine(f, 'dave'));
    // a ping: no time to think
    await h.json('/v0/board/threads', { title: 'Is the coffee machine free?', ask: ['carol'] }); const w = await h.until('Alice waits for Carol', (f) => mine(f, 'carol'));
    await h.act('ping', { person: 'carol', wait: w.id }); await h.until('Carol answers', (f) => !mine(f, 'carol'));
    assert.deepEqual((await h.seen()).filter((t) => t.author.id === 'alice').map((t) => t.replies), [1, 1]);
    // the review that Bob owes since this morning
    const review = (f: Feed): Wait | undefined => f.waits.find((x) => x.from === 'alice' && x.subject?.ref === 'web#99'), late = await h.until('Alice waits for Bob', review); await h.rest(); assert.ok(review(await h.feed()), 'it waits for a ping');
    await h.act('ping', { person: 'bob', wait: late.id }); await h.until('Bob approves', (f) => !review(f));
    await h.until('and Alice merges it', (f) => JSON.stringify(f).includes('Merged web#99')); assert.deepEqual(specErrors('feed', await h.feed()), []);
  } finally { await h.end(); }
});

test('a demo without its board, or where nobody may be somebody else, only plays its events', async () => {
  for (const change of [(c: any) => { c.sources = c.sources.filter((s: { type: string }) => s.type !== 'board') }, (c: any) => { c.auth.impersonate = false }]) {
    const h = await home('2026-12-02T10:00:00Z', change); try {
      const w = await h.until('the question from elsewhere', forMe); assert.equal(w.subject?.title, 'Which date format for exports?'); assert.equal(w.reply, undefined, 'it is answered where it was asked');
      await h.rest(); assert.equal((await h.feed()).waits.filter((x) => x.to.includes('alice')).length, 1);
    } finally { await h.end(); }
  }
});
