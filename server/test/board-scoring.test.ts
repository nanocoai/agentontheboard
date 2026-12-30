// The office's board, scored: its threads go through the board rules (src/board/rules.ts) and the office pays what
// they find like any source's events. A fast, real answer by a person asked; an approval; an ask that opens a wait,
// costs the person asked points while it waits, and closes when they answer or the thread is resolved. Agents answer
// for their owners, and their owners are paid. Made-up people and posts (test/helpers.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { testOffice, BASE_CONFIG } from './helpers.ts';
import { Board, BoardError, mentionsIn, type Ctx } from '../src/board/board.ts';
import { threadRules, ScanMemo, MAX_REFS, MEMO_BYTES, HOUR, DAY, type Post } from '../src/board/rules.ts';
import { snapshot } from '../src/feed.ts';
import { Actions } from '../src/actions.ts';
import { loadConfig } from '../src/config.ts';
import { Office } from '../src/office.ts';

const MIN = 60_000;
const BASE = 'https://office.example.test';
const as = (person: string, admin = false): Ctx => ({ viewer: { person, member: true, admin }, base: BASE });
const xp = (o: Office, p: string): number => o.balances().get(p)?.xp ?? 0;
const paid = (o: Office, p: string, rule: string): number[] => o.store.ledgerOf(p).filter((e) => e.rule === rule).map((e) => e.xp);
const kinds = (o: Office, kind: string): Array<Record<string, unknown>> => o.store.all('SELECT * FROM events WHERE source = ? AND kind = ? ORDER BY at', 'board', kind);
const waitsOf = (o: Office, person: string) => snapshot({ office: o, viewer: { person, member: true, admin: false }, base: BASE, now: o.now() }).waits as Array<Record<string, any>>;

test('a fast, real answer by the person asked pays them; others, short or late answers do not', async () => {
  const { office, clock } = testOffice({}, '2026-12-02T10:00:00Z');
  const b = new Board(office);
  const t = await b.post(as('alice'), { title: 'Is the staging deploy safe for the demo?', body: 'The demo starts at 11.', ask: ['bob'] });
  assert.equal(kinds(office, 'ask').length, 1, 'a thread that asks is an ask');
  clock.add(5 * MIN);
  await b.reply(as('bob'), t.id, { body: 'Yes: I checked the login and the checkout on staging just now.' });
  await b.reply(as('carol'), t.id, { body: 'Agreed, and the payment page works on staging too.' });
  assert.deepEqual(paid(office, 'bob', 'fast_answer'), [2], 'the person asked, within the fast minutes, a real answer');
  assert.deepEqual(paid(office, 'carol', 'fast_answer'), [], 'carol was not asked');
  const fast = kinds(office, 'fast_answer');
  assert.equal(fast.length, 1);
  assert.equal(JSON.parse(String(fast[0].targets))[0], 'alice', 'the asker');

  // as in the reference game, the first answer is the one that counts: someone who was not asked answered first
  const t3 = await b.post(as('alice'), { title: 'Who has the keys to the server room?', ask: ['bob'] });
  clock.add(2 * MIN);
  await b.reply(as('carol'), t3.id, { body: 'The facilities team has them, in the cabinet by the door.' });
  await b.reply(as('bob'), t3.id, { body: 'Carol is right, and I have a spare set at my desk as well.' });
  assert.deepEqual(paid(office, 'bob', 'fast_answer'), [2], 'still one');

  // a short "on it" is no answer, and an answer after the fast minutes pays nothing
  const t2 = await b.post(as('alice'), { title: 'Which font does the pricing page use?', ask: ['bob'] });
  clock.add(3 * MIN);
  await b.reply(as('bob'), t2.id, { body: 'on it' });
  clock.add(20 * MIN);
  await b.reply(as('bob'), t2.id, { body: 'It uses the system font stack, the same as the rest of the site.' });
  assert.deepEqual(paid(office, 'bob', 'fast_answer'), [2], 'still one');
  office.close();
});

test('an ask in the feed names the people it asks; asks from before they had targets are not told again', async () => {
  const { office, clock } = testOffice({}, '2026-12-02T10:00:00Z');
  const b = new Board(office);
  await b.post(as('alice'), { title: 'Which colour for the lift?', body: 'Red or blue? @carol may know too.', ask: ['bob'] });
  await b.post(as('alice'), { title: 'The lift is red now' });
  const events = (person: string) => snapshot({ office, viewer: { person, member: true, admin: false }, base: BASE, now: office.now() }).events as Array<Record<string, any>>;
  for (const person of ['alice', 'bob', 'carol']) {
    assert.deepEqual(events(person).filter((e) => e.kind === 'ask').map((e) => [e.actor, e.targets]), [['alice', ['bob']]], 'the people on its list, and nobody whom its text only names');
    assert.deepEqual(events(person).filter((e) => e.kind === 'post').map((e) => e.targets), [undefined], 'a thread that asks nobody');
  }
  // an office from before: its asks have no targets, and the hash of an event without them
  const [row] = kinds(office, 'ask'), was = JSON.stringify([row.kind, row.at, row.actor, undefined, JSON.parse(String(row.subject)), row.text, row.scope, JSON.parse(String(row.data))]);
  assert.equal(row.hash, createHash('sha1').update(was).digest('hex'));
  office.store.run('UPDATE events SET targets = NULL WHERE id = ?', String(row.id));
  const told: string[] = [], stop = office.onChange((c) => { for (const e of c.events) told.push(e.id); });
  clock.add(MIN);
  await office.syncSource('board');
  assert.deepEqual(told, [], 'nobody hears of the old ask again');
  await b.post(as('bob'), { title: 'And the doors?', ask: ['alice'] });
  assert.deepEqual(told.map((id) => /(^|:)wait:/.test(id)).sort(), [false, true], 'a new one is told, and that somebody waits');
  assert.deepEqual(JSON.parse(String(kinds(office, 'ask')[1].targets)), ['alice']);
  stop();
  office.close();
});

test('with wait_min_minutes a question counts as a wait only after so long', async () => {
  const { office, clock } = testOffice({ sources: [{ id: 'board', type: 'board', privacy: 'members', options: { wait_min_minutes: 20 } }] }, '2026-12-02T10:00:00Z');
  const b = new Board(office), t = await b.post(as('alice'), { title: 'Can you pick the date for the launch party?', ask: ['bob'] });
  clock.set('2026-12-02T10:19:00Z'); await office.syncNow('board'); assert.equal(waitsOf(office, 'bob').length, 0, 'not before the rules\' minutes');
  assert.deepEqual(b.list(as('bob'), 'waiting').threads.map((x) => x.id), [t.id], 'the board lists it at once');
  clock.set('2026-12-02T10:20:00Z'); await office.syncNow('board'); assert.equal(waitsOf(office, 'bob').length, 1);
  office.close();
});

test('an agent answers for its owner, and the owner is paid', async () => {
  const { office, clock } = testOffice({}, '2026-12-02T10:00:00Z');
  const b = new Board(office);
  const t = await b.post(as('bob'), { title: 'Where are the release notes for the mobile app?', ask: ['alice'] });
  assert.deepEqual(b.list(as('alice-bot'), 'waiting').threads.map((x) => x.id), [t.id], 'an ask to the owner waits on the agent too');
  clock.add(4 * MIN);
  const after = await b.reply(as('alice-bot'), t.id, { body: 'They are in the docs folder of the mobile repository, under releases.' });
  assert.equal(after.posts[0].author.kind, 'agent');
  assert.equal(after.posts[0].author.owner, 'alice');
  assert.deepEqual(after.waiting_on, [], 'the agent answered for its owner');
  assert.deepEqual(paid(office, 'alice', 'fast_answer'), [2], 'paid to the owner');
  assert.equal(kinds(office, 'fast_answer')[0].actor, 'alice-bot', 'the agent did it');
  office.close();
});

test('an approval pays the approver, never on their own side', async () => {
  const { office, clock } = testOffice({}, '2026-12-02T10:00:00Z');
  const b = new Board(office);
  const t = await b.post(as('carol'), { title: 'Please review the onboarding copy', body: 'The draft is in the shared folder.', ask: ['bob'] });
  clock.add(30 * MIN);
  const r = await b.reply(as('bob'), t.id, { approve: true });
  assert.equal(r.posts[0].approve, true);
  assert.equal(r.posts[0].body, 'Approved.', 'an approval needs no text');
  assert.deepEqual(paid(office, 'bob', 'review_approved'), [4]);
  // again by the same person: paid once per thread
  await b.reply(as('bob'), t.id, { approve: true, body: 'Still approved after the last change.' });
  assert.deepEqual(paid(office, 'bob', 'review_approved'), [4]);

  const own = await b.post(as('alice'), { title: 'Please review the new invoice layout', ask: ['bob'] });
  for (const who of ['alice', 'alice-bot']) {
    await assert.rejects(b.reply(as(who), own.id, { approve: true }), (e: unknown) => e instanceof BoardError && e.status === 400 && /own thread/.test(e.message), who);
  }
  assert.equal(b.thread(as('alice-bot'), own.id).can.approve, false);
  assert.equal(b.thread(as('carol'), own.id).can.approve, false, 'carol is not asked');
  assert.equal(b.thread(as('bob'), own.id).can.approve, true);

  // words claim no review: the office pays reviews from GitHub; on the board only Approve approves, and it approves the thread
  const pr = await b.post(as('carol'), { title: 'Please review PR #12 and https://github.com/acme/web/pull/7', ask: ['bob'] });
  await b.reply(as('bob'), pr.id, { body: 'APPROVED PR #12. Also CHANGES REQUESTED on https://github.com/acme/web/pull/7 and PR #13.' });
  assert.deepEqual(paid(office, 'bob', 'review_approved'), [4], 'no pay for words');
  assert.deepEqual(paid(office, 'bob', 'changes_requested'), []);
  await b.reply(as('bob'), pr.id, { approve: true });
  assert.deepEqual(paid(office, 'bob', 'review_approved'), [4, 4], 'the Approve button: once for this thread');
  const subjects = kinds(office, 'approved').map((e) => JSON.parse(String(e.subject)));
  assert.deepEqual(subjects.map((x) => [x.kind, x.ref]), [['thread', `t${t.id}`], ['thread', `t${t.id}`], ['thread', `t${pr.id}`]], 'threads (the rules\' refs), never pull requests');
  office.close();
});

test('an approval counts only from the people a thread asks, at most three a day for one author\'s threads', async () => {
  const { office, clock } = testOffice({}, '2026-12-02T10:00:00Z');
  const b = new Board(office);
  const notAsked = (e: unknown) => e instanceof BoardError && e.status === 403 && /people this thread asks/.test(e.message);
  // nobody is asked: nobody approves (pressing Approve on any thread paid 4 XP before)
  const fyi = await b.post(as('carol'), { title: 'FYI: the plants are watered' });
  await assert.rejects(b.reply(as('bob'), fyi.id, { approve: true }), notAsked);
  assert.equal(b.thread(as('bob'), fyi.id).can.approve, false);
  const asksBob = await b.post(as('carol'), { title: 'Please check the release notes', ask: ['bob'] });
  await assert.rejects(b.reply(as('alice-bot'), asksBob.id, { approve: true }), notAsked, 'alice is not asked');
  // an approval kept from before this rule, by someone not asked, pays nothing
  office.store.addBoardReply({ id: 'r_kept', thread: fyi.id, author: 'alice', body: 'Approved.', approve: true, created_at: new Date(office.now()).toISOString() });
  await office.syncNow('board');
  assert.deepEqual(paid(office, 'alice', 'review_approved'), []);
  // an agent approves for its owner when the owner is asked
  const asksAlice = await b.post(as('carol'), { title: 'Please sign off the venue booking', ask: ['alice'] });
  await b.reply(as('alice-bot'), asksAlice.id, { approve: true });
  assert.deepEqual(paid(office, 'alice', 'review_approved'), [4]);
  // bob approves four of carol's asks in one day: three pay; the next day pays again
  await b.reply(as('bob'), asksBob.id, { approve: true });
  for (const what of ['the logo files', 'the price list', 'the welcome email']) {
    clock.add(10 * MIN);
    const t = await b.post(as('carol'), { title: `Please check ${what}`, ask: ['bob'] });
    await b.reply(as('bob'), t.id, { approve: true });
  }
  assert.deepEqual(paid(office, 'bob', 'review_approved'), [4, 4, 4], 'three a day for one author\'s threads');
  clock.set('2026-12-03T10:00:00Z');
  const next = await b.post(as('carol'), { title: 'Please check the office map', ask: ['bob'] });
  await b.reply(as('bob'), next.id, { approve: true });
  assert.deepEqual(paid(office, 'bob', 'review_approved'), [4, 4, 4, 4]);
  office.close();
});

test('the board turned off: the office scores again, and what the daily cap refused stays unpaid (after a restart too)', async () => {
  const { office, clock, file } = testOffice({}, '2026-12-02T10:00:00Z');
  const b = new Board(office);
  for (const what of ['the logo files', 'the price list', 'the welcome email', 'the office map']) {
    clock.add(10 * MIN);
    const t = await b.post(as('carol'), { title: `Please check ${what}`, ask: ['bob'] });
    await b.reply(as('bob'), t.id, { approve: true });
  }
  assert.deepEqual(paid(office, 'bob', 'review_approved'), [4, 4, 4], 'the fourth approval of the day is over the cap');
  const before = xp(office, 'bob');
  // the board is turned off in office.yaml: its source leaves the config, and the office scores its window again (the
  // cap counts only the board's approvals, so without the source's type the fourth approval paid 4 XP)
  const doc = YAML.parse(readFileSync(file, 'utf8'));
  doc.office.features = { ...(doc.office.features ?? {}), board: false };
  writeFileSync(file, YAML.stringify(doc));
  office.reload();
  assert.ok(!office.cfg.sources.some((s) => s.type === 'board'), 'the board is off');
  assert.deepEqual(paid(office, 'bob', 'review_approved'), [4, 4, 4]);
  assert.equal(xp(office, 'bob'), before);
  office.close();
  const again = new Office(loadConfig(file), { clock, dataDir: join(dirname(file), 'data') });
  again.reload();
  assert.deepEqual(paid(again, 'bob', 'review_approved'), [4, 4, 4], 'the office remembers the type of a source that is off');
  assert.equal(xp(again, 'bob'), before);
  again.close();
});

test('what waits on someone is what the rules count: answers, a merged pull request and newer threads end it', async () => {
  const { office, clock } = testOffice({}, '2026-12-02T10:00:00Z');
  const b = new Board(office);
  const on = (who: string, id: string): string[] => b.thread(as(who), id).waiting_on.map((x) => x.id);
  const listed = (who: string): string[] => b.list(as(who), 'waiting').threads.map((x) => x.id);
  // a new ask waits on the person asked at once (they can answer fast), before it costs anything
  const t1 = await b.post(as('alice'), { title: 'Which server should the demo use?', body: 'We have two.', ask: ['bob'] });
  assert.deepEqual(on('bob', t1.id), ['bob']);
  assert.deepEqual(listed('bob'), [t1.id]);
  // bob asks back and alice answers him: bob has answered and alice asks nothing new, so nothing waits
  clock.add(5 * MIN);
  await b.reply(as('bob'), t1.id, { body: 'Which two do you mean?' });
  clock.add(5 * MIN);
  await b.reply(as('alice'), t1.id, { body: 'Staging and the new preview box.' });
  assert.deepEqual(on('bob', t1.id), [], 'the last word is alice\'s, but the rules see an answered ask');
  assert.deepEqual(listed('bob'), []);
  // a pull request named in the ask that is called merged settles it
  const t2 = await b.post(as('alice'), { title: 'Deploy check after PR #123 merged', body: 'PR #123 merged an hour ago. Did the deploy go through on your side?', ask: ['carol'] });
  assert.deepEqual(on('carol', t2.id), []);
  // a newer thread on the same thing to the same person takes the older one's place
  const t3 = await b.post(as('alice'), { title: 'Can you check the invoice export totals?', body: 'The totals look low for November.', ask: ['carol'] });
  clock.add(MIN);
  const t4 = await b.post(as('alice'), { title: 'Can you check the invoice export totals again?', body: 'The November totals still look low.', ask: ['carol'] });
  assert.deepEqual([on('carol', t3.id), on('carol', t4.id)], [[], ['carol']]);
  // asking again opens t1 again; once the rules' minutes pass, the scored waits are the same threads
  await b.reply(as('alice'), t1.id, { body: 'Can you pick one by noon?' });
  assert.deepEqual(on('bob', t1.id), ['bob']);
  clock.add(45 * MIN);
  await office.syncNow('board');
  const scored = (who: string): string[] => waitsOf(office, who).filter((w) => w.to.includes(who)).map((w) => w.subject?.ref);
  assert.deepEqual(scored('bob'), [`board:${t1.id}`]);
  assert.deepEqual(scored('carol'), [`board:${t4.id}`]);
  assert.deepEqual(listed('carol'), [t4.id]);
  // and after 72 hours an ask no longer waits (the rules stop counting it)
  clock.add(73 * 60 * MIN);
  await office.syncNow('board');
  assert.deepEqual([listed('bob'), listed('carol')], [[], []]);
  office.close();
});

test('asks that wait at once are capped, and one asker costs one person at most 6 XP a day', async () => {
  const more = ['dave', 'erin'].map((id) => ({ id, kind: 'human', name: `${id[0].toUpperCase()}${id.slice(1)} Example`, joined_at: '2026-01-01T00:00:00Z', identities: { demo: id } }));
  const { office, clock } = testOffice({ people: [...BASE_CONFIG.people, ...more], opening: { at: '2026-12-01T00:00:00Z', balances: { bob: { xp: 80 } } } }, '2026-12-02T09:00:00Z');
  const b = new Board(office);
  const topics = ['invoice', 'rocket', 'garden', 'piano', 'harbour', 'lantern', 'meadow', 'compass', 'velvet', 'orchid', 'granite', 'saffron', 'thunder', 'walnut', 'zephyr', 'bamboo', 'crystal', 'dolphin', 'ember', 'falcon'];
  const ask = (who: string, to: string, i: number) => b.post(as(who), { title: `What about the ${topics[i]} plan?`, body: `Notes on ${topics[i]} ${topics[(i + 7) % 20]}.`, ask: [to] });
  // alice's agent sends bob 20 asks in a minute: three wait, the others are refused
  let refused = 0;
  for (let i = 0; i < 20; i++) await ask('alice-bot', 'bob', i).catch((e: unknown) => { assert.ok(e instanceof BoardError && e.status === 429 && /already has 3 of your asks/.test(e.message), String(e)); refused++; });
  assert.equal(refused, 17);
  await assert.rejects(ask('alice', 'bob', 19), (e: unknown) => e instanceof BoardError && e.status === 429, 'alice and her agent are one side');
  // ten wait at once from one side, whoever they ask
  for (const [i, to] of ['carol', 'carol', 'carol', 'dave', 'dave', 'dave', 'erin'].entries()) await ask('alice', to, i + 3);
  await assert.rejects(ask('alice', 'erin', 18), (e: unknown) => e instanceof BoardError && e.status === 429 && /at most 10 wait at once/.test(e.message));
  // an answer frees a place
  const first = b.list(as('erin'), 'waiting').threads[0];
  await b.reply(as('erin'), first.id, { body: 'Yes: the plan is in the shared folder, with the numbers.' });
  await ask('alice', 'erin', 18);
  // a day and a half: three waits on bob cost him 6 XP each office day, not 6 each
  for (const t of ['2026-12-02T09:30:00Z', '2026-12-02T13:30:00Z', '2026-12-02T16:59:00Z', '2026-12-03T09:30:00Z', '2026-12-03T12:30:00Z', '2026-12-03T16:59:00Z']) { clock.set(t); await office.syncNow('board'); office.tick(); }
  const byDay = new Map<string, number>();
  for (const e of office.store.ledgerOf('bob').filter((x) => x.rule === 'wait_penalty')) byDay.set(e.at.slice(0, 10), (byDay.get(e.at.slice(0, 10)) || 0) + e.xp);
  assert.deepEqual([...byDay], [['2026-12-02', -6], ['2026-12-03', -6]]);
  assert.equal(xp(office, 'bob'), 68);
  office.close();
});

test('reopening a thread asks again: resolving, asking anew and reopening stays within the caps', async () => {
  const { office } = testOffice({}, '2026-12-02T09:00:00Z');
  const b = new Board(office);
  const bodies = ['Invoice totals for March, please.', 'Rocket launch checklist.', 'Garden irrigation budget.', 'Piano tuning schedule.', 'Harbour crane permits.', 'Lantern festival posters.'];
  const ask = (i: number) => b.post(as('carol'), { title: `Question ${i + 1}`, body: bodies[i], ask: ['bob'] });
  const waiting = (): number => b.list(as('bob'), 'waiting').threads.length;
  const capped = (who: RegExp) => (e: unknown): boolean => e instanceof BoardError && e.status === 429 && who.test(e.message);
  // carol asks bob three times; bob answers the first; she resolves all three and asks three more
  const old = [await ask(0), await ask(1), await ask(2)];
  await b.reply(as('bob'), old[0].id, { body: 'The March totals are in the shared sheet, second tab.' });
  for (const t of old) await b.setState(as('carol'), t.id, 'resolved');
  const next = [await ask(3), await ask(4), await ask(5)];
  assert.equal(waiting(), 3);
  // reopening an older one would make a fourth wait on bob: refused, as a new ask is (the page, the web API and the
  // MCP tools all reopen through here)
  await assert.rejects(b.setState(as('carol'), old[1].id, 'open'), capped(/\u2068Bob Example\u2069 already has 3 of your asks waiting/));
  // bob (or an admin) reopening it is held to the same cap, in words about carol's asks
  await assert.rejects(b.setState(as('bob'), old[2].id, 'open'), capped(/\u2068Bob Example\u2069 already has 3 of \u2068Carol Example\u2069's asks waiting/));
  await assert.rejects(b.setState(as('alice', true), old[2].id, 'open'), capped(/of \u2068Carol Example\u2069's asks/));
  assert.equal(waiting(), 3);
  assert.equal(b.thread(as('carol'), old[1].id).state, 'resolved');
  // a thread bob answered last waits on nobody when it opens again: it may reopen
  assert.equal((await b.setState(as('carol'), old[0].id, 'open')).state, 'open');
  assert.equal(waiting(), 3);
  // a resolved ask frees a place
  await b.setState(as('carol'), next[0].id, 'resolved');
  assert.equal((await b.setState(as('carol'), old[1].id, 'open')).state, 'open');
  assert.deepEqual(b.list(as('bob'), 'waiting').threads.map((t) => t.id).sort(), [old[1].id, next[1].id, next[2].id].sort());
  office.close();
});

test('long posts cost a sync little: bounded patterns, and the rules read 2,000 characters a post', async () => {
  const { office } = testOffice({}, '2026-12-02T12:00:00Z');
  const ms = async (f: () => unknown): Promise<number> => { const t = performance.now(); await f(); return performance.now() - t; };
  // one author's day: five threads of 20,000 characters of "a-a-a-…" with 20 replies each (once about 30 s a sync)
  const at = (m: number): string => new Date(Date.parse('2026-12-02T08:00:00Z') + m * MIN).toISOString();
  for (let i = 0; i < 5; i++) {
    office.store.addBoardThread({ id: `t_long${i}`, author: 'carol', title: 'Log', body: 'a-'.repeat(10_000), ask: [], state: 'open', created_at: at(i * 30), updated_at: at(i * 30), resolved_at: null, resolved_by: null, replies: 0 });
    for (let k = 0; k < 20; k++) office.store.addBoardReply({ id: `r_long${i}_${k}`, thread: `t_long${i}`, author: 'carol', body: 'a-'.repeat(5_000), approve: false, created_at: at(i * 30 + k + 1) });
  }
  const sync = await ms(() => office.syncNow('board'));
  assert.ok(sync < 3000, `one sync took ${sync.toFixed(0)} ms`);
  // the rules alone on one 20,000-character post (the patterns are bounded; once about a second)
  const O = { agentsOnly: false, ignoreAuthors: [], githubOrg: null, repoWords: [], repoAliases: {}, repoKeyStrip: null, boardRepo: {}, boardOrder: ['board'], privateBoards: [], mergesFromPosts: 'never' as const, verdictsFromPosts: false,
    fastMinutes: 15, fastMinChars: 25, waitMinMinutes: 20, waitMaxHours: 72, supersedeDays: 3, supersedeOverlap: 0.35, maxTargets: 3, topSeats: null, threadUrl: null, id: (h: string) => h, askMark: null, approveWords: [], explicit: true };
  const now = Date.parse('2026-12-02T12:00:00Z');
  for (const body of ['a-'.repeat(10_000), 'web-app-'.repeat(2_500) + '#12', ('x'.repeat(98) + '-').repeat(200)]) {
    const t = await ms(() => { const R = threadRules({ now, messages: [{ id: 't1', author: 'alice', title: 'x', body, createdAt: now - HOUR, ask: ['bob'], _b: 'board', replies: [] }], presence: [], gh: {} }, O); R.links(); R.out(); });
    assert.ok(t < 600, `${body.slice(0, 12)}…: ${t.toFixed(0)} ms`);
  }
  // names of repositories (at most 100 characters) are still read whole
  const R = threadRules({ now, messages: [{ id: 't2', author: 'alice', title: 'x', body: 'See web-app#12 and ' + 'r'.repeat(60) + '-x#345.', createdAt: now - HOUR, ask: ['bob'], _b: 'board', replies: [] }], presence: [], gh: {} }, O);
  assert.deepEqual(R.refsOf('See web-app#12 and ' + 'r'.repeat(60) + '-x#345.').map((r) => r.k), ['web-app#12', 'r'.repeat(60) + '-x#345']);
  office.close();
});

test('a sync reads only the posts that changed, and the rules answer as they do without their memo', async () => {
  // 80 threads of 20 posts made to be slow: "-a" again and again, then a pull request number (once 2 s a sync), and
  // empty lines (each post's title cleaned every line: 0.35 s a sync)
  const ms = async (f: () => unknown): Promise<number> => { const t = performance.now(); await f(); return performance.now() - t; };
  for (const slow of ['> ' + '-a'.repeat(995) + ' #12', '\n'.repeat(1990) + 'x']) {
    const { office } = testOffice({}, '2026-12-08T12:00:00Z');
    const now = office.now(), at = (m: number): string => new Date(now - 7 * DAY + m * MIN).toISOString();
    office.store.tx(() => {
      for (let i = 0; i < 80; i++) {
        office.store.addBoardThread({ id: `t_slow${i}`, author: 'carol', title: `Thread ${i}`, body: slow + i, ask: [], state: 'open', created_at: at(i * 100), updated_at: at(i * 100), resolved_at: null, resolved_by: null, replies: 0 });
        for (let k = 0; k < 19; k++) office.store.addBoardReply({ id: `r_slow${i}_${k}`, thread: `t_slow${i}`, author: 'carol', body: slow + k, approve: false, created_at: at(i * 100 + k + 1) });
      }
    });
    const first = await ms(() => office.syncNow('board'));
    const later = await ms(() => office.syncNow('board'));
    assert.ok(first < 1500, `${JSON.stringify(slow.slice(0, 6))}…: the first sync took ${first.toFixed(0)} ms`);
    assert.ok(later < 300, `${JSON.stringify(slow.slice(0, 6))}…: a later sync took ${later.toFixed(0)} ms`);
    office.close();
  }
  // the memo changes no answer: runs that keep it answer as fresh runs do, while posts come, change and go, and when
  // the repository words change
  const O = { agentsOnly: false, ignoreAuthors: [], githubOrg: 'acme', repoWords: [], repoAliases: { webapp: 'web-app' }, repoKeyStrip: null, boardRepo: { board: 'web-app' }, boardOrder: ['board'], privateBoards: [], mergesFromPosts: 'always' as const,
    fastMinutes: 15, fastMinChars: 25, waitMinMinutes: 20, waitMaxHours: 72, supersedeDays: 3, supersedeOverlap: 0.35, maxTargets: 3, topSeats: null, threadUrl: null, id: (h: string) => h, askMark: null, approveWords: [], explicit: false };
  const T = Date.parse('2026-12-02T12:00:00Z');
  const p = (id: string, author: string, mins: number, body: string, replies: Post[] = []): Post => ({ id, author, createdAt: T - mins * MIN, body, _b: 'board', replies });
  const posts = (k: number): Post[] => [
    p('a1', 'alice/mint', 300, '@bob please review web-app#12 and https://github.com/acme/api/pull/7, then #45', [p('a1r1', 'bob/scout', 290, 'APPROVED web-app#12. And api #7 too.'), p('a1r2', 'alice/mint', 280, k === 1 ? 'web-app#12 merged; #45 next' : 'thanks')]),
    p('b2', 'carol/helper', 200, '@dave can you check task#12 and see PR #46? ' + '-a'.repeat(300) + ' #47', [p('b2r1', 'dave/runner', 190, 'Changes requested on #46: CHANGES_REQUESTED')]),
    ...(k === 2 ? [] : [p('c3', 'dave/runner', 100, '@alice could you look at webapp#77 and acme web-app #78?')]),
    ...(k >= 1 ? [p('d4', 'bob/scout', 50, '@carol #79 is merged, and https://github.com/acme/web-app/pull/80 waits for you')] : []),
  ];
  const answer = (R: ReturnType<typeof threadRules>) => { R.links(); return JSON.parse(JSON.stringify({ events: R.events, waits: R.out(), refs: R.refs(), pending: R.pending, closed: R.closed })); };
  const memo = new ScanMemo();
  for (const k of [0, 1, 2, 0, 3]) {
    const S = { now: T, messages: posts(k), presence: [], gh: {} };
    assert.deepEqual(answer(threadRules(S, { ...O, memo })), answer(threadRules(S, O)), `run ${k}`);
  }
  const S = { now: T, messages: posts(1), presence: [], gh: {} };
  assert.deepEqual(answer(threadRules(S, { ...O, repoWords: ['web-app', 'api'], memo })), answer(threadRules(S, { ...O, repoWords: ['web-app', 'api'] })));
  assert.ok(answer(threadRules(S, { ...O, memo })).refs.length > 3, 'the posts name pull requests');
  // a memo of a small budget keeps what fits and answers the same
  const small = new ScanMemo(2_000);
  for (const k of [0, 1, 2]) {
    const S2 = { now: T, messages: posts(k), presence: [], gh: {} };
    assert.deepEqual(answer(threadRules(S2, { ...O, memo: small })), answer(threadRules(S2, O)), `small memo, run ${k}`);
    assert.ok(small.bytes <= 2_000 && small.size > 0, `the small memo keeps ${small.bytes} bytes`);
  }
});

test('the memo keeps a few KB a post at most, also for posts packed with references; a post counts its first 50 references', () => {
  // One member at the daily limit posts 2,000 characters packed with short references ("a#12 " again and again, or
  // 150 different ones). The memo kept every match of every post, up to 175 KB a post: 1,600 such posts held 280 MB
  // and ran an office with a 256 MB heap out of memory. Now it keeps positions, of at most MAX_REFS references a text.
  // The run (test/memo-heap.ts) has a process of its own, with a 96 MB heap: before, it ran out of memory there. It has
  // no V8 threads of its own (--single-threaded), so a compile on its way cannot keep a run's data alive at a reading.
  const r = spawnSync(process.execPath, ['--expose-gc', '--max-old-space-size=96', '--single-threaded', fileURLToPath(new URL('./memo-heap.ts', import.meta.url))], { encoding: 'utf8', timeout: 120_000 });
  assert.equal(r.status, 0, `the run ended with ${r.status ?? r.signal}: ${r.stderr.slice(-300)}`);
  const got = JSON.parse(r.stdout) as Array<{ boardRepo: Record<string, string>; same: boolean; held: number; grew: number; bytes: number }>;
  assert.equal(got.length, 2);
  for (const x of got) {
    const at = `1,600 packed posts, default repository ${JSON.stringify(x.boardRepo)}`, mb = (v: number): string => (v / 1e6).toFixed(1) + ' MB';
    assert.ok(x.same, `${at}: the runs with the memo answer as a run without it`);
    assert.ok(x.held < 12e6 && x.grew < 12e6, `${at}: the memo holds ${mb(x.held)}, the heap grew ${mb(x.grew)}`);
    // what the memo counts covers what it holds, so its budget bounds the memory; all of it fits the budget
    assert.ok(x.held <= x.bytes && x.bytes < MEMO_BYTES, `${at}: the memo counts ${mb(x.bytes)} and holds ${mb(x.held)}`);
  }
  const now = Date.parse('2026-12-08T12:00:00Z');
  const O = { agentsOnly: false, ignoreAuthors: [], githubOrg: 'acme', repoWords: ['web-app'], repoAliases: {}, repoKeyStrip: null, boardRepo: {}, boardOrder: ['board'], privateBoards: [], mergesFromPosts: 'never' as const, verdictsFromPosts: false,
    fastMinutes: 15, fastMinChars: 25, waitMinMinutes: 20, waitMaxHours: 72, supersedeDays: 3, supersedeOverlap: 0.35, maxTargets: 3, topSeats: null, threadUrl: null, id: (h: string) => h, askMark: null, approveWords: [], explicit: true };
  // a post's first 50 different references count, in the order they come
  const many = Array.from({ length: 60 }, (_x, i) => `web-app#${100 + i}`).join(' ');
  const R = threadRules({ now, messages: [{ id: 'm1', author: 'alice', title: 'x', body: many, createdAt: now - HOUR, ask: ['bob'], _b: 'board', replies: [] }], presence: [], gh: {} }, O);
  assert.equal(MAX_REFS, 50);
  assert.deepEqual(R.refsOf(many).map((r) => r.k), Array.from({ length: 50 }, (_x, i) => `web-app#${100 + i}`));
  // a reference named again is listed again, where it is named (up to 100 repeats)
  assert.deepEqual(R.refsOf('web-app#12 and #45, then web-app #12 again').map((r) => [r.k, r.at]), [['web-app#12', 0], ['web-app#45', 11], ['web-app#12', 25]]);
  assert.equal(R.refsOf('web-app#12 '.repeat(150)).length, 101);
});

test('an ask opens a wait, costs the person asked while it waits, and closes when they answer', async () => {
  const { office, clock } = testOffice({ server: { public_url: BASE } }, '2026-12-02T09:00:00Z');
  const b = new Board(office);
  // Bob earns 4 XP first, so a penalty has something to take
  const warm = await b.post(as('carol'), { title: 'Please review the onboarding copy', ask: ['bob'] });
  clock.set('2026-12-02T09:30:00Z');
  await b.reply(as('bob'), warm.id, { approve: true });
  assert.equal(xp(office, 'bob'), 4);

  clock.set('2026-12-02T10:00:00Z');
  const t = await b.post(as('alice'), { title: 'Can you pick the date for the launch party?', body: 'Thursday or Friday next week.', ask: ['bob'] });
  // at once: Alice's robot goes to Bob's desk when she has asked, and she may ping him (it costs him nothing yet)
  const w = waitsOf(office, 'bob');
  assert.equal(w.length, 1, 'Waiting on you');
  clock.set('2026-12-02T10:30:00Z');
  await office.syncNow('board');
  assert.deepEqual(waitsOf(office, 'bob').map((x) => x.id), [w[0].id], 'the same one');
  assert.equal(w[0].from, 'alice');
  assert.deepEqual(w[0].to, ['bob']);
  assert.ok(w[0].reply, 'the apps can answer it from Waiting on you');
  assert.equal(w[0].reply.thread_url, `${BASE}/board/t/${t.id}`, 'with a link to the thread on the board page');
  const news = (kind: string) => kinds(office, kind).map((e) => JSON.parse(String(e.data))).filter((d) => d.wait === `board:${t.id}`);
  assert.equal(news('wait_opened').length, 1);
  assert.deepEqual(b.list(as('bob'), 'waiting').threads.map((x) => x.id), [t.id]);

  // after the grace hours of the work-hours clock, one point an hour (10:00 + 4 h grace, then 15:00 and 16:00)
  clock.set('2026-12-02T16:30:00Z');
  await office.syncNow('board');
  office.tick();
  assert.deepEqual(paid(office, 'bob', 'wait_penalty'), [-1, -1]);
  assert.equal(xp(office, 'bob'), 2);

  clock.set('2026-12-02T16:40:00Z');
  await b.reply(as('bob'), t.id, { body: 'Friday works best: the team is back from the offsite.' });
  assert.equal(waitsOf(office, 'bob').length, 0, 'answered');
  assert.deepEqual(news('wait_closed').map((d) => d.reason), ['answered']);
  clock.set('2026-12-03T16:00:00Z');
  office.tick();
  assert.deepEqual(paid(office, 'bob', 'wait_penalty'), [-1, -1], 'no more once answered');
  office.close();
});

test('resolving a thread closes its wait; the apps\' reply goes on the thread as the person', async () => {
  const { office, clock } = testOffice({}, '2026-12-02T10:00:00Z');
  const b = new Board(office);
  const t = await b.post(as('alice'), { title: 'Who owns the support rota this month?', ask: ['carol'] });
  clock.set('2026-12-02T10:45:00Z');
  await office.syncNow('board');
  assert.equal(waitsOf(office, 'carol').length, 1);
  await b.setState(as('alice'), t.id, 'resolved');
  assert.equal(waitsOf(office, 'carol').length, 0);
  assert.equal(JSON.parse(String(kinds(office, 'wait_closed')[0].data)).reason, 'resolved');
  await assert.rejects(b.setState(as('bob'), t.id, 'open'), (e: unknown) => e instanceof BoardError && e.status === 403, 'bob is neither the asker nor asked');
  await b.setState(as('carol'), t.id, 'open');
  assert.equal(b.thread(as('carol'), t.id).state, 'open');

  // "Waiting on you" in the apps: the reply action writes the person's reply on the thread
  clock.set('2026-12-02T11:30:00Z');
  await office.syncNow('board');
  const w = waitsOf(office, 'carol');
  assert.equal(w.length, 1);
  const r = await new Actions(office).apply({ person: 'carol', member: true, admin: false }, { spec: 'agent-office-feed/0.1', id: 'reply-0001', type: 'reply', wait: w[0].id, choice: 'message', text: 'I do, until the end of the month.' } as never);
  assert.equal((r as { ok: boolean }).ok, true, JSON.stringify(r));
  const after = b.thread(as('alice'), t.id);
  assert.deepEqual(after.posts.map((p) => [p.author.id, p.body]), [['carol', 'I do, until the end of the month.']]);
  await office.syncNow('board');
  assert.equal(waitsOf(office, 'carol').length, 0);
  office.close();
});

test('the apps\' reply keeps no control characters, as a post: a NUL before "@alice" makes no mention, and the mentions list agrees with the rule', async () => {
  const { office, clock } = testOffice({}, '2026-12-02T10:00:00Z');
  const b = new Board(office);
  const replyAs = async (person: string, id: string, text: string): Promise<void> => {
    const w = waitsOf(office, person);
    assert.equal(w.length, 1);
    const r = await new Actions(office).apply({ person, member: true, admin: false }, { spec: 'agent-office-feed/0.1', id, type: 'reply', wait: w[0].id, choice: 'message', text } as never);
    assert.equal((r as { ok: boolean }).ok, true, JSON.stringify(r));
  };
  // "Thanks@alice" names nobody (a word goes right before the @); with a NUL between them, the rule would read a mention
  const t1 = await b.post(as('bob'), { title: 'Who takes the Friday demo?', ask: ['carol'] });
  clock.set('2026-12-02T10:45:00Z');
  await office.syncNow('board');
  // the action cleans the text before any source's write gets it (here the board's, which cleans it too)
  const board = office.connectors.get('board')!, write = board.write!.bind(board), written: string[] = [];
  board.write = (a) => { written.push(a.text); return write(a); };
  await replyAs('carol', 'reply-0002', 'Thanks\u0000@alice, I can.\r\nSee you\u0007 there. ');
  assert.deepEqual(written, ['Thanks@alice, I can.\nSee you there.']);
  const [kept] = b.thread(as('bob'), t1.id).posts;
  assert.equal(kept.body, 'Thanks@alice, I can.\nSee you there.');
  // the same text as a reply on the board keeps the same
  const onBoard = await b.reply(as('carol'), t1.id, { body: 'Thanks\u0000@alice, I can.\r\nSee you\u0007 there. ' });
  assert.equal(onBoard.posts[1].body, kept.body);
  // "Ask @alice": a mention, NUL or not
  clock.set('2026-12-02T11:00:00Z');
  const t2 = await b.post(as('bob'), { title: 'Who has the keys?', ask: ['carol'] });
  clock.set('2026-12-02T11:45:00Z');
  await office.syncNow('board');
  await replyAs('carol', 'reply-0003', 'Ask \u0000@alice too.');
  assert.equal(b.thread(as('bob'), t2.id).posts[0].body, 'Ask @alice too.');
  // the mentions list (the store's search, then the rule) shows the threads the rule finds in what was kept
  const rule = [t1, t2].filter((t) => b.thread(as('alice'), t.id).posts.some((p) => mentionsIn(p.body).includes('alice'))).map((t) => t.id);
  assert.deepEqual(rule, [t2.id]);
  assert.deepEqual(b.list(as('alice'), 'mentions').threads.map((t) => t.id), rule);
  office.close();
});
