// Who hears of a proof that waits (spec/docs/board.md, Who hears of it): the people who may approve it, in their own
// entry of the feed's activity section and in their board's "waiting" list, and its author, who reads where it stands.
// Nobody else's feed says it, an agent's never, and none of them holds the photo, its text or a check's words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { testOffice, specErrors, BASE_CONFIG } from './helpers.ts';
import { startServer } from '../src/http.ts';
import { Board, type Ctx } from '../src/board/board.ts';
import { snapshot, delta } from '../src/feed.ts';
import { FEED_PROOFS, FEED_SQL } from '../src/activity/proofs.ts';
import { countedWords, defaultSport } from '../src/activity/sport.ts';
import type { Office } from '../src/office.ts';
import type { Viewer } from '../src/types.ts';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'proofs');
const TUESDAY = '2026-12-08T10:00:00Z', DAY = '2026-12-08';
const DAVE = { id: 'dave', kind: 'human', name: 'Dave Example', joined_at: '2026-01-01T00:00:00Z', identities: { demo: 'dave' } };
const NOTE = 'SECRET-NOTE with Bob';

const AS: Record<string, Viewer> = {
  alice: { person: 'alice', member: true, admin: true }, bob: { person: 'bob', member: true, admin: false },
  carol: { person: 'carol', member: true, admin: false }, dave: { person: 'dave', member: true, admin: false },
  bot: { person: 'alice-bot', member: true, admin: false }, nobody: { person: null, member: false, admin: false },
};
function world(over: Record<string, unknown> = {}): { office: Office; board: Board; clock: ReturnType<typeof testOffice>['clock']; file: string } {
  const t = testOffice({ office: { theme: 'padel' }, people: [...BASE_CONFIG.people, DAVE], server: { port: 0 }, ...over }, TUESDAY);
  t.office.activity.proofs.checker = null; // no AI: every proof waits for a person
  return { ...t, board: new Board(t.office) };
}
const ctx = (v: Viewer): Ctx => ({ viewer: v, base: 'http://localhost' });
const feed = (o: Office, who: string): any => snapshot({ office: o, viewer: AS[who], base: 'http://localhost', now: o.now() });
/** The proofs in a person's own entry of their feed. */
const proofs = (o: Office, who: string): any => feed(o, who).activity?.[AS[who].person ?? '']?.proofs;
const waiting = (b: Board, who: string): string[] => b.list(ctx(AS[who]), 'waiting').threads.map((t) => t.id);
const post = (o: Office, b: Board, who: string, minutes = 45, over: Record<string, unknown> = {}) =>
  o.activity.proofs.post(b, ctx(AS[who]), { date: DAY, minutes, kind: 'padel', text: NOTE, ...over });
const approve = (b: Board, who: string, thread: string) => b.reply(ctx(AS[who]), thread, { approve: true });
const jpeg = (): Buffer => readFileSync(join(FIX, 'a.jpg'));

test('a held proof is in the feed of each person who may approve it, an admin or a teammate; its author reads that it waits; an agent, a guest and the others\' entries say nothing', async () => {
  const { office, board } = world();
  for (const who of ['alice', 'bob', 'carol']) assert.equal(proofs(office, who), undefined, 'nothing waits: the entry is as before');
  const t = await post(office, board, 'bob', 45, { image: jpeg() });
  assert.equal((t.proof as any).state, 'held');
  const item = { thread: t.id, person: 'bob', minutes: 45, kind: 'padel', date: DAY, source: 'photo', at: TUESDAY };
  for (const who of ['alice', 'carol', 'dave']) {
    const f = feed(office, who);
    assert.deepEqual(specErrors('feed', f), [], who);
    assert.deepEqual(f.activity[who].proofs, { approve: [item], mine: [] }, who);
    assert.equal(board.thread(ctx(AS[who]), t.id).can.approve, true, 'as the thread says');
    // only in the viewer's own entry
    for (const [id, entry] of Object.entries(f.activity as Record<string, any>)) if (id !== who) assert.equal(entry.proofs, undefined, `${who} reads ${id}`);
  }
  const { person: _, ...own } = item;
  assert.deepEqual(proofs(office, 'bob'), { approve: [], mine: [{ ...own, state: 'held' }] }, 'its author: where it stands, nothing to approve');
  assert.deepEqual(specErrors('feed', feed(office, 'bob')), []);
  for (const who of ['bot', 'nobody']) assert.ok(!JSON.stringify(feed(office, who).activity).includes('"proofs"'), who);
  // never its text or its photo's address
  for (const who of Object.keys(AS)) {
    const s = JSON.stringify(feed(office, who).activity);
    assert.ok(!s.includes('SECRET-NOTE') && !s.includes('/image'), who);
  }
  // the numbers everyone reads, and what an upload answers, are as before: the shared entry is not changed
  assert.equal((office.activity.summary('carol') as any).proofs, undefined);
});

test('what changes a held proof reaches the feeds at once, with no polling: the post, an Approve, a Reject, "Delete all my activity"; its thread\'s Resolve ends no wait', async () => {
  const { office, board } = world();
  let cursor = office.cursor();
  /** What the last change sent `who`: their own proofs, when the activity section came. */
  const pushed = (who: string): any => {
    const d = delta({ office, viewer: AS[who], base: 'http://localhost', now: office.now() }, cursor) as any;
    return d?.replace?.activity ? d.replace.activity[who].proofs ?? 'none' : 'no activity';
  };
  const ids = (x: any): string[] => x.approve.map((p: any) => p.thread);
  const a = await post(office, board, 'bob');
  assert.deepEqual(ids(pushed('carol')), [a.id]);
  // one approves: it leaves everybody's list, and its author reads that it counts, and who approved it
  cursor = office.cursor();
  await approve(board, 'carol', a.id);
  assert.equal(pushed('alice'), 'none');
  assert.equal(pushed('carol'), 'none');
  const mine = pushed('bob').mine[0];
  assert.deepEqual([mine.thread, mine.state, mine.counted_minutes, mine.approved_by], [a.id, 'approved', 45, 'carol']);
  assert.deepEqual(specErrors('feed', feed(office, 'bob')), []);
  // an admin refuses
  const b = await post(office, board, 'carol', 30);
  cursor = office.cursor();
  office.activity.proofs.reject(board, ctx(AS.alice), b.id);
  assert.equal(pushed('dave'), 'none');
  assert.deepEqual(pushed('carol').mine.map((p: any) => [p.thread, p.state, p.counted_minutes, p.approved_by]), [[b.id, 'rejected', undefined, undefined]]);
  // an admin resolves the thread (it may look like an Approve): the proof still waits for one, in the feed and the list
  const c = await post(office, board, 'dave', 20);
  await board.setState(ctx(AS.alice), c.id, 'resolved');
  assert.deepEqual(ids(proofs(office, 'carol')), [c.id]);
  assert.deepEqual(waiting(board, 'carol'), [c.id]);
  assert.equal(board.thread(ctx(AS.carol), c.id).can.approve, true);
  // an ask that is resolved does not
  const ask = await board.post(ctx(AS.dave), { title: 'Court on Friday?', body: 'Can you book it?', ask: ['carol'] });
  assert.deepEqual(waiting(board, 'carol').sort(), [ask.id, c.id].sort());
  await board.setState(ctx(AS.dave), ask.id, 'resolved');
  assert.deepEqual(waiting(board, 'carol'), [c.id]);
  // deleted activity leaves no proof to approve, and none of the author's own
  cursor = office.cursor();
  office.activity.deleteAll('dave');
  office.activity.proofs.deleteAll('dave');
  assert.equal(pushed('alice'), 'none');
  assert.equal(pushed('dave'), 'none');
});

test('a proof with the checker waits for nobody yet: only its author reads that it is being checked, at once', async () => {
  const { office, board } = world();
  office.activity.proofs.checker = { url: 'http://127.0.0.1:9', token: 'checker-token-stand-in' };
  const cursor = office.cursor();
  const t = await post(office, board, 'bob', 45, { image: jpeg() });
  assert.equal((t.proof as any).state, 'checking');
  const d = delta({ office, viewer: AS.bob, base: 'http://localhost', now: office.now() }, cursor) as any;
  assert.equal(d.replace.activity.bob.proofs.mine[0].state, 'checking');
  assert.equal(proofs(office, 'carol'), undefined);
  assert.deepEqual(waiting(board, 'carol'), []);
  // no answer: people decide
  await office.activity.proofs.settled(t.id, 10_000);
  assert.equal(proofs(office, 'carol').approve[0].thread, t.id);
  assert.equal(proofs(office, 'bob').mine[0].state, 'held');
});

test('the board\'s waiting list has the proofs that wait for the person\'s own Approve, next to the asks; not for its author or an agent, whose owner may approve it', async () => {
  const { office, board, clock } = world();
  const first = await post(office, board, 'bob', 45);
  clock.add(60_000);
  const ask = await board.post(ctx(AS.dave), { title: 'Court on Friday?', body: 'Can you book it?', ask: ['carol'] });
  clock.add(60_000);
  const second = await post(office, board, 'dave', 30, { date: '2026-12-07' });
  assert.deepEqual(waiting(board, 'carol'), [second.id, ask.id, first.id], 'newest first, as every list');
  assert.deepEqual(waiting(board, 'alice'), [second.id, first.id]);
  assert.deepEqual(waiting(board, 'bob'), [second.id], 'not his own');
  assert.deepEqual(waiting(board, 'bot'), [], 'an agent approves no proof');
  const page = board.list(ctx(AS.carol), 'waiting');
  assert.deepEqual(specErrors('board', page, 'list'), []);
  assert.deepEqual(page.threads[0].waiting_on, [], 'a proof asks nobody');
  assert.equal((page.threads[0].proof as any).state, 'held');
  // pages hold each one once
  const p1 = board.list(ctx(AS.carol), 'waiting', 2), p2 = board.list(ctx(AS.carol), 'waiting', 2, p1.next);
  assert.deepEqual([...p1.threads, ...p2.threads].map((t) => t.id), [second.id, ask.id, first.id]);
  assert.equal(p2.next, null);
  await approve(board, 'carol', second.id);
  assert.deepEqual(waiting(board, 'carol'), [ask.id, first.id]);
  // it costs nobody points and keeps nobody from a match: hours later the feed's waits have the ask alone
  clock.add(3 * 3_600_000);
  await office.syncNow(board.source()!.id);
  assert.deepEqual(feed(office, 'carol').waits.map((w: any) => w.subject.ref), [`board:${ask.id}`]);
  assert.deepEqual(feed(office, 'alice').waits.filter((w: any) => w.to.includes('alice')), []);
});

test('a proof leaves the lists when its day no longer pays (it stays on the board, and Approve still counts it), and when its author left the world; a feed names at most 50, the first posted first', async () => {
  const { office, board, clock, file } = world();
  const old = await post(office, board, 'bob', 45, { date: '2026-12-02' }); // the first day that still pays
  const next = await post(office, board, 'dave', 30);
  assert.deepEqual(proofs(office, 'carol').approve.map((p: any) => p.thread), [old.id, next.id], 'posted in the same second: in the order they came');
  clock.set('2026-12-09T00:00:30Z');
  assert.deepEqual(proofs(office, 'carol').approve.map((p: any) => p.thread), [next.id]);
  assert.equal(proofs(office, 'bob').mine.length, 0);
  assert.deepEqual(waiting(board, 'carol'), [next.id]);
  assert.equal(board.thread(ctx(AS.carol), old.id).can.approve, true);
  await approve(board, 'carol', old.id);
  assert.equal(office.activity.proofs.row(old.id)?.state, 'approved');
  // an admin removes dave: nobody is asked to approve his proof
  await approve(board, 'carol', (await post(office, board, 'bob', 10)).id);
  const cfg = YAML.parse(readFileSync(file, 'utf8'));
  cfg.people = cfg.people.filter((p: { id: string }) => p.id !== 'dave');
  writeFileSync(file, YAML.stringify(cfg));
  office.reload();
  assert.equal(proofs(office, 'carol'), undefined);
  assert.deepEqual(waiting(board, 'carol'), []);
  office.store.run('DELETE FROM proofs');
  // many: the first 50
  for (let i = 0; i < 60; i++) {
    const id = `t_many_${String(i).padStart(2, '0')}`, at = `2026-12-08T11:${String(i).padStart(2, '0')}:00.000Z`;
    office.store.addBoardThread({ id, author: 'bob', title: `${i} min`, body: '', ask: [], state: 'open', created_at: at, updated_at: at, resolved_at: null, resolved_by: null, replies: 0 });
    office.store.run("INSERT INTO proofs (thread, person, date, minutes, kind, source, state, created_at) VALUES (?, 'bob', ?, 20, 'padel', 'peer', 'held', ?)", id, DAY, at);
  }
  const many = proofs(office, 'carol').approve;
  assert.equal(many.length, FEED_PROOFS.approve);
  assert.equal(many[0].thread, 't_many_00');
  const own = proofs(office, 'bob').mine;
  assert.equal(own.length, FEED_PROOFS.mine);
  assert.equal(own[0].thread, 't_many_59', 'their own: the last posted first');
  assert.deepEqual(specErrors('feed', feed(office, 'carol')), []);
  assert.deepEqual(specErrors('feed', feed(office, 'bob')), []);
});

test('who may not read the board hears of no proof; an office that counts no activity has none', async () => {
  const { office, board } = world({ sources: [...BASE_CONFIG.sources, { id: 'board', type: 'board', privacy: 'private', readers: ['alice', 'bob'] }] });
  await post(office, board, 'bob');
  assert.equal(proofs(office, 'alice').approve.length, 1);
  assert.equal(proofs(office, 'carol'), undefined, 'the board is private to alice and bob');
  const plain = testOffice({}, TUESDAY).office;
  assert.equal(feed(plain, 'alice').activity, undefined);
  assert.deepEqual(plain.activity.proofs.toApprove(AS.alice), []);
  assert.equal(plain.activity.proofs.forFeed(AS.alice), null);
});

test('each feed reads the last days\' proofs only, through the indexes: never the whole table (a hosted world pays for every row it reads)', () => {
  const { office } = world();
  const plan = (sql: string, ...p: Array<string | number>): string[] => office.store.all(`EXPLAIN QUERY PLAN ${sql}`, ...p).map((r) => String(r.detail));
  assert.deepEqual(plan(FEED_SQL.approve, '2026-12-02', 'carol', 50).filter((x) => !/^(CORRELATED|SEARCH t) /.test(x)), ['SEARCH proofs USING INDEX proofs_date (date>?)', 'USE TEMP B-TREE FOR ORDER BY']);
  assert.deepEqual(plan(FEED_SQL.mine, 'carol', '2026-12-01', '2026-12-02', 10), ['SEARCH proofs USING INDEX proofs_person (person=? AND created_at>?)']);
});

test('the points\' line says the minutes a proof claims and what counts of them in one sentence', async () => {
  const r = defaultSport();
  assert.equal(countedWords({ health_connect: 45 }, r), '45 min', 'the phone\'s minutes count in full');
  assert.equal(countedWords({ health_connect: 120 }, r), '90 min');
  assert.equal(countedWords({ photo: 45 }, r), '31 min (45 min at 70 %)');
  assert.equal(countedWords({ photo: 45, peer: 30 }, r), '52 min (75 min at 70 %)', 'the same percent: one sum');
  assert.equal(countedWords({ health_connect: 20, photo: 45 }, r), '51 min (20 min + 45 min at 70 %)');
  assert.equal(countedWords({ photo: 45, peer: 30 }, { ...r, percent: { ...r.percent, peer: 50 } }), '46 min (45 min at 70 % + 30 min at 50 %)');
  assert.equal(countedWords({ photo: 200 }, r), '90 min (200 min at 70 %, at most 90 a day)');
  assert.equal(countedWords({ photo: 45 }, { ...r, percent: { ...r.percent, photo: 100 } }), '45 min');
  assert.equal(countedWords({}, r), '0 min');
  const { office, board } = world();
  const t = await post(office, board, 'bob', 45, { image: jpeg() });
  await approve(board, 'alice', t.id);
  const line = feed(office, 'bob').scores.bob.history.find((h: any) => h.rule === 'sport_day');
  assert.deepEqual([line.xp, line.text], [31, 'Active 31 min (45 min at 70 %), Tue 8 Dec']);
});

test('the photo\'s address leaves no copy on the device, in the web API and on the board page', async () => {
  const { office, board } = world();
  const t = await post(office, board, 'bob', 45, { image: jpeg() });
  const s = await startServer(office, { port: 0, host: '127.0.0.1' });
  try {
    for (const path of [`/v0/board/proofs/${t.id}/image`, `/board/t/${t.id}/image`]) {
      const r = await fetch(s.url + path, { headers: { 'x-office-as': 'carol' } });
      assert.equal(r.status, 200, path);
      assert.equal(r.headers.get('content-type'), 'image/jpeg');
      assert.equal(r.headers.get('cache-control'), 'private, no-store', path);
      assert.ok((await r.arrayBuffer()).byteLength > 1000);
    }
  } finally { await s.close(); }
});
