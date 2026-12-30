// The source that GitHub tells itself (connectors/github-hook.ts), on messages as GitHub writes them: signed with the
// office's secret, twice, late, in any order; repositories renamed and private; people who are renamed; and the same result
// as the polling source for the same pull requests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { testOffice, specErrors } from './helpers.ts';
import { commentMessage, pingMessage, posted, pullMessage, reviewMessage, TEXT, type Account, type Pull, type Repo } from './github-messages.ts';
import { snapshot } from '../src/feed.ts';
import { startServer } from '../src/http.ts';
import { githubHook, hookSecret, takeMessage, MOST_A_DAY, MOST_REPOS, MOST_STRANGERS } from '../src/connectors/github-hook.ts';
import { MOST_SEEN } from '../src/store.ts';
import { MOST_UNSEEN, Office } from '../src/office.ts';
import { loadConfig } from '../src/config.ts';
import { log } from '../src/log.ts';

const T = Date.parse('2026-12-02T12:00:00Z'), H = 3_600_000;
const at = (h: number): string => new Date(T + h * H).toISOString().replace('.000Z', 'Z');
const alice: Account = { login: 'alice-gh', id: 11 }, bob: Account = { login: 'bob-gh', id: 12 }, ana: Account = { login: 'octo-ana', id: 13 };
const web: Repo = { id: 501, full: 'example-org/web' }, core: Repo = { id: 502, full: 'example-org/core', private: true };
const HOOK = { id: 'github', type: 'github-hook', privacy: 'members' };
const make = (over: Record<string, unknown> = {}, source: Record<string, unknown> = {}) => testOffice({ sources: [{ ...HOOK, ...source }], server: { port: 0 }, ...over });
type T0 = ReturnType<typeof make>;
const feedFor = (o: Office, person = 'alice'): any => snapshot({ office: o, viewer: { person, member: true, admin: false }, base: 'http://localhost', now: o.now() });
let deliveries = 0;
/** A message taken in as the route does after the signature. */
const tell = (t: T0, event: string, doc: unknown, delivery = `d-${++deliveries}`): { status: number; body: any } => takeMessage(t.office, githubHook(t.office)!, Buffer.from(JSON.stringify(doc)), { event, delivery });
const open = (o: Office): string[] => o.openWaits().map((w) => w.id).sort();
const xp = (o: Office, p: string): number => o.balances().get(p)!.xp;
const events = (o: Office): string[] => o.store.all("SELECT id, kind FROM events WHERE source = 'github' AND kind NOT IN ('wait_opened', 'wait_closed') ORDER BY id").map((r) => `${r.kind} ${r.id}`);
const orders = <X>(xs: X[]): X[][] => (xs.length < 2 ? [xs] : xs.flatMap((x, i) => orders([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r])));

test('the same pull requests, told by GitHub or polled: the same points, events and waits', async () => {
  const search: Pull = { number: 13, title: 'Search box', by: bob, at: at(-5), asked: [alice] };
  const t = make();
  tell(t, 'pull_request', pullMessage('opened', web, { number: 12, title: 'Login page', by: alice, at: at(-8) }));
  tell(t, 'pull_request_review', reviewMessage(web, { number: 12, title: 'Login page', by: alice, at: at(-3) }, { id: 1, by: bob, state: 'approved', at: at(-3) }));
  tell(t, 'pull_request', pullMessage('closed', web, { number: 12, title: 'Login page', by: alice, at: at(-2), merged: at(-2), labels: ['customer-fix'] }));
  tell(t, 'pull_request', pullMessage('review_requested', web, search, alice));
  tell(t, 'issue_comment', commentMessage(web, search, { id: 77, by: bob, at: at(-1) }));
  tell(t, 'pull_request', pullMessage('closed', core, { number: 3, title: 'Secret core change', by: bob, at: at(-1), merged: at(-1) }));

  const gh = (n: number, by: Account, title: string, extra: Record<string, unknown>) => ({ number: n, title, html_url: `https://code.example.com/example-org/${n === 3 ? 'core' : 'web'}/pull/${n}`, state: 'closed', merged_at: null, closed_at: null, created_at: at(-8), updated_at: at(-1), user: { login: by.login }, ...extra });
  const d = mkdtempSync(join(tmpdir(), 'office-gh-')), fx = join(d, 'fx.json');
  writeFileSync(fx, JSON.stringify({ repos: {
    web: { private: false, pulls: [gh(12, alice, 'Login page', { merged_at: at(-2), closed_at: at(-2), labels: [{ name: 'customer-fix' }] }), gh(13, bob, 'Search box', { state: 'open', requested_reviewers: [{ login: 'alice-gh' }] })],
      reviews: { 12: [{ id: 1, user: { login: 'bob-gh' }, state: 'APPROVED', submitted_at: at(-3) }] }, requests: { 13: [{ login: 'alice-gh', at: at(-5) }] },
      comments: [{ id: 77, user: { login: 'bob-gh' }, created_at: at(-1), html_url: 'https://code.example.com/example-org/web/pull/13#c77', issue_url: 'https://api.example.com/repos/example-org/web/issues/13' }] },
    core: { private: true, pulls: [gh(3, bob, 'Secret core change', { merged_at: at(-1), closed_at: at(-1) })] },
  } }));
  const polled = testOffice({ sources: [{ id: 'github', type: 'github', mode: 'recorded', fixture: fx, repos: ['web', 'core'], options: { org: 'example-org' } }] });
  await polled.office.syncAll();
  const stored = (o: Office): unknown[] => o.store.all('SELECT id, kind, at, actor, targets, subject, text, scope FROM events ORDER BY id');
  assert.deepEqual(stored(t.office), stored(polled.office));
  assert.deepEqual(open(t.office), open(polled.office));
  assert.deepEqual([xp(t.office, 'alice'), xp(t.office, 'bob')], [5, 4 + 5], 'merged web#12; approved web#12 and merged core#3');
  assert.deepEqual([xp(polled.office, 'alice'), xp(polled.office, 'bob')], [5, 9]);
  const f = feedFor(t.office);
  assert.deepEqual(specErrors('feed', f), []);
  assert.deepEqual([f.waits.length, f.waits[0].from, f.waits[0].to, f.waits[0].kind, f.waits[0].subject.ref], [1, 'bob', ['alice'], 'review', 'web#13']);
  // private: that something was merged, not what
  assert.ok(f.events.find((e: any) => e.kind === 'merged' && e.redacted) && !JSON.stringify(f).includes('Secret core change'));
  // a text, a comment and code are nowhere in the store
  for (const { name } of t.office.store.all("SELECT name FROM sqlite_master WHERE type = 'table'")) assert.ok(!JSON.stringify(t.office.store.all(`SELECT * FROM ${name}`)).includes(TEXT), String(name));
  // a fix, where the rules' label is named
  const fix = make({}, { options: { fix_label: 'customer-fix' } });
  tell(fix, 'pull_request', pullMessage('closed', web, { number: 12, title: 'Login page', by: alice, at: at(-2), merged: at(-2), labels: ['customer-fix'] }));
  assert.equal(xp(fix.office, 'alice'), 5 + 25);
});

test('any order gives the same end: asked, reviewed, asked again, merged', () => {
  const p = (h: number, more: Partial<Pull> = {}): Pull => ({ number: 1, title: `Search box at ${h}`, by: bob, at: at(h), ...more });
  type Step = [string, (n: number) => Record<string, unknown>];
  const story: Step[] = [
    ['pull_request', (n) => pullMessage('opened', web, { ...p(-9), number: n })],
    ['pull_request', (n) => pullMessage('review_requested', web, { ...p(-8, { asked: [alice] }), number: n }, alice)],
    ['pull_request_review', (n) => reviewMessage(web, { ...p(-6), number: n }, { id: 1000 + n, by: alice, state: 'changes_requested', at: at(-6) })],
    ['pull_request', (n) => pullMessage('review_requested', web, { ...p(-5, { asked: [alice] }), number: n }, alice)],
  ];
  const t = make();
  let n = 100;
  for (const order of orders(story)) {
    n++;
    for (const [event, doc] of order) tell(t, event, doc(n));
    const w = t.office.openWaits().filter((x) => x.subject?.ref === `web#${n}`);
    assert.deepEqual(w.map((x) => [x.id, x.since]), [[`github:web#${n}@alice-gh`, at(-5)]], `one wait since the second question, whatever the order (${n})`);
    assert.equal(events(t.office).filter((e) => e.includes(`web#${n}`) || e.endsWith(`review:${1000 + n}`)).length, 3, 'two questions and one review');
  }
  // the merge, before, between or after everything else: the wait ends and stays ended, and it pays once
  const merge: Step = ['pull_request', (k) => pullMessage('closed', web, { ...p(-1, { merged: at(-1) }), number: k })];
  for (const [i, o] of orders(story).entries()) {
    const order = [...o.slice(0, i % 5), merge, ...o.slice(i % 5)];
    n++;
    for (const [event, doc] of order) tell(t, event, doc(n));
    assert.deepEqual(t.office.openWaits().filter((x) => x.subject?.ref === `web#${n}`), [], `nobody waits on a merged pull request (${n})`);
    assert.equal(Number(t.office.store.get('SELECT COUNT(*) AS n FROM ledger WHERE id = ?', `merge:web#${n}`)?.n), 1);
  }
});

test('waits: several people in one second, somebody taken off, a draft, closed and opened again, asked before the webhook was there', () => {
  const t = make();
  const one = (more: Partial<Pull> = {}): Pull => ({ number: 7, title: 'Two eyes', by: alice, at: at(-3), ...more });
  // GitHub sends one message for each person: in the wrong order, each with a list of its own
  tell(t, 'pull_request', pullMessage('review_requested', web, one({ asked: [bob, ana] }), ana));
  tell(t, 'pull_request', pullMessage('review_requested', web, one({ asked: [bob] }), bob));
  assert.deepEqual(open(t.office), ['github:web#7@bob-gh', 'github:web#7@octo-ana']);
  tell(t, 'pull_request', pullMessage('review_request_removed', web, one({ asked: [bob], at: at(-2) }), ana));
  assert.deepEqual(open(t.office), ['github:web#7@bob-gh'], 'ana is asked no more');
  tell(t, 'pull_request', pullMessage('converted_to_draft', web, one({ asked: [bob], at: at(-1.9), draft: true })));
  assert.deepEqual(open(t.office), [], 'nobody waits on a draft');
  tell(t, 'pull_request', pullMessage('ready_for_review', web, one({ asked: [bob], at: at(-1.8) })));
  assert.deepEqual(open(t.office), ['github:web#7@bob-gh']);
  tell(t, 'pull_request', pullMessage('closed', web, one({ asked: [bob], at: at(-1.7), state: 'closed' })));
  assert.deepEqual(open(t.office), []);
  // the same second: closed, and a label that says "open" and comes later
  tell(t, 'pull_request', pullMessage('labeled', web, one({ asked: [bob], at: at(-1.7) })));
  assert.deepEqual(open(t.office), [], 'closed stays closed');
  tell(t, 'pull_request', pullMessage('reopened', web, one({ asked: [bob], at: at(-1.6) })));
  assert.deepEqual(open(t.office), ['github:web#7@bob-gh']);
  // a comment-only review answers too
  tell(t, 'pull_request_review', reviewMessage(web, one({ at: at(-1.5) }), { id: 5, by: bob, state: 'commented', at: at(-1.5) }));
  assert.deepEqual(open(t.office), []);
  assert.equal(xp(t.office, 'bob'), 0, 'a comment earns nothing');
  const closed = t.office.store.get("SELECT closed_at, closed_reason FROM waits WHERE id = 'github:web#7@bob-gh'")!;
  assert.deepEqual([closed.closed_at, closed.closed_reason], [at(-1.5), 'answered'], 'at the time of the answer, not of the message');

  // a question from before the webhook: bob waits on nobody's word but the list, since the office knows it
  tell(t, 'pull_request', pullMessage('synchronize', web, { number: 8, title: 'Older than the webhook', by: alice, at: at(-1), asked: [bob] }));
  assert.deepEqual(t.office.openWaits().map((w) => [w.id, w.since]), [['github:web#8@bob-gh', at(-1)]]);
  assert.equal(events(t.office).some((e) => e.includes('request:web#8')), false, 'no message said that somebody asked: no event');
  // and the message that says when, sent again by hand
  tell(t, 'pull_request', pullMessage('review_requested', web, { number: 8, title: 'Older than the webhook', by: alice, at: at(-20), asked: [bob] }, bob));
  assert.deepEqual(t.office.openWaits().map((w) => [w.id, w.since]), [['github:web#8@bob-gh', at(-20)]]);
  // one pull request's message leaves the others' waits alone
  tell(t, 'pull_request', pullMessage('opened', web, { number: 9, title: 'Another', by: bob, at: at(-0.5) }));
  assert.deepEqual(open(t.office), ['github:web#8@bob-gh']);
});

test('twice, late, and a copy from long ago', () => {
  const t = make();
  const merged = pullMessage('closed', web, { number: 12, title: 'Login page', by: alice, at: at(-2), merged: at(-2) });
  assert.equal(tell(t, 'pull_request', merged, 'd-1').status, 202);
  assert.deepEqual(tell(t, 'pull_request', merged, 'd-1'), { status: 200, body: { ok: true, duplicate: true } }, 'the same number');
  assert.deepEqual(tell(t, 'pull_request', merged, 'd-2').body.duplicate, true, 'the same bytes under a new number (which nobody signed)');
  t.clock.add(26 * H);
  assert.equal(tell(t, 'pull_request', merged, 'd-1').status, 202, 'a day later it is read again, and changes nothing');
  assert.equal(xp(t.office, 'alice'), 5);
  assert.equal(events(t.office).length, 1);
  // a question from five weeks ago does not come back
  tell(t, 'pull_request', pullMessage('review_requested', web, { number: 2, title: 'Old', by: alice, at: at(-35 * 24), asked: [bob] }, bob));
  assert.deepEqual(open(t.office), []);
  assert.equal(t.office.store.all("SELECT id FROM raw_items WHERE source = 'github' AND id LIKE 'pr:%'").length, 1);
});

test('a repository that is renamed, one of the same name in another account, and one that turns private', () => {
  const t = make();
  const p = (n: number, h: number, more: Partial<Pull> = {}): Pull => ({ number: n, title: `Change ${n}`, by: alice, at: at(h), ...more });
  tell(t, 'pull_request', pullMessage('closed', web, p(1, -5, { merged: at(-5) })));
  const renamed = { ...web, full: 'example-org/website' };
  tell(t, 'pull_request', pullMessage('labeled', renamed, p(1, -4, { merged: at(-5), labels: ['x'] })));
  tell(t, 'pull_request', pullMessage('closed', renamed, p(2, -4, { merged: at(-4) })));
  assert.deepEqual(events(t.office), ['merged github:merged:web#1', 'merged github:merged:website#2'], 'an old one keeps its name: it does not pay twice');
  assert.equal(xp(t.office, 'alice'), 10);
  // a fork in somebody's own account, and a new repository that takes the old name
  tell(t, 'pull_request', pullMessage('closed', { id: 900, full: 'alice-gh/website', owner: 11 }, p(2, -3, { merged: at(-3) })));
  tell(t, 'pull_request', pullMessage('closed', { id: 901, full: 'example-org/web' }, p(1, -3, { merged: at(-3) })));
  assert.deepEqual(events(t.office).slice(0, 2), ['merged github:merged:alice-gh/website#2', 'merged github:merged:example-org/web#1']);
  assert.equal(xp(t.office, 'alice'), 20, 'four pull requests, four times five');
  assert.equal(feedFor(t.office, 'bob').events.filter((e: any) => e.redacted).length, 0);
  tell(t, 'repository', { action: 'privatized', repository: pullMessage('x', { ...renamed, private: true }, p(1, -1)).repository });
  const f = feedFor(t.office, 'bob');
  assert.equal(f.events.filter((e: any) => e.kind === 'merged' && e.redacted).length, 2, 'both of its names are private now');
});

test('a private repository stays private: an older message, a copy or one without a time never shows it again', () => {
  const pub = { ...core, private: false }, p = (n: number, h: number): Pull => ({ number: n, title: `Secret change ${n}`, by: bob, at: at(h), merged: at(h) });
  const was = (t: T0): boolean => githubHook(t.office)!.repos().find((r) => r.full === core.full)!.private;
  const seen = (t: T0): boolean => JSON.stringify(feedFor(t.office)).includes('Secret change');
  // it was public, then private; the messages come in every order
  const before = pullMessage('closed', pub, p(1, -9)), then = pullMessage('closed', core, p(2, -5)), late = reviewMessage(pub, p(1, -8), { id: 5, by: alice, state: 'approved', at: at(-8) });
  for (const order of orders<[string, unknown]>([['pull_request', before], ['pull_request', then], ['pull_request_review', late]])) {
    const t = make();
    for (const [event, doc] of order) tell(t, event, doc);
    assert.ok(was(t) && !seen(t), order.map(([, d]) => (d as { action: string }).action).join(' '));
  }
  const t = make();
  tell(t, 'pull_request', then);
  // a copy of an old hello, a repository's message without a time, and one of the same second
  tell(t, 'ping', pingMessage({ hook: 7, repo: pub }));
  tell(t, 'repository', { action: 'edited', repository: (before as { repository: unknown }).repository });
  tell(t, 'pull_request', pullMessage('labeled', pub, { ...p(3, -5), labels: ['x'] }));
  assert.ok(was(t) && !seen(t));
  // its own admin made it public again, later: now everybody may read it. An old message that says private only makes it
  // strict until the next one
  tell(t, 'pull_request', pullMessage('closed', pub, p(4, -1)));
  assert.ok(!was(t) && seen(t));
  tell(t, 'pull_request_review', reviewMessage(core, p(2, -4), { id: 6, by: alice, state: 'approved', at: at(-4) }));
  assert.ok(was(t) && !seen(t));
  tell(t, 'pull_request', pullMessage('closed', pub, p(5, -0.5)));
  assert.ok(!was(t) && seen(t));
  // and an old name does not come back
  const moved = { ...pub, full: 'example-org/kernel' };
  tell(t, 'pull_request', pullMessage('closed', moved, p(6, -0.2)));
  tell(t, 'pull_request', pullMessage('labeled', pub, { ...p(4, -0.9), labels: ['x'] }));
  assert.deepEqual(githubHook(t.office)!.repos().map((r) => [r.full, r.names]), [['example-org/kernel', ['kernel', 'core']]]);
});

test('two offices in one process know nothing of each other', () => {
  const a = make(), b = make();
  tell(a, 'ping', pingMessage({ hook: 777, org: 'secret-customer-inc' }));
  tell(a, 'pull_request', pullMessage('closed', { id: 900, full: 'secret-customer-inc/engine', owner: 77 }, { number: 1, title: 'Hidden', by: alice, at: at(-1), merged: at(-1) }));
  const c = make(), nothing = { hooks: {}, first: null, last: null, home: null, shown: false, day: null };
  for (const o of [b, c]) assert.deepEqual(githubHook(o.office)!.state(), nothing);
  tell(b, 'ping', pingMessage({ hook: 888, repo: web }));
  assert.deepEqual(Object.values(githubHook(b.office)!.state().hooks).map((h) => h.of), ['example-org/web']);
  assert.deepEqual(Object.values(githubHook(a.office)!.state().hooks).map((h) => h.of), ['secret-customer-inc']);
  for (const o of [b, c]) for (const { name } of o.office.store.all("SELECT name FROM sqlite_master WHERE type = 'table'")) assert.ok(!JSON.stringify(o.office.store.all(`SELECT * FROM ${name}`)).includes('secret-customer'), String(name));
});

test('private repositories: the titles only where the admin says so, and back again', () => {
  const t = make();
  tell(t, 'pull_request', pullMessage('closed', core, { number: 3, title: 'Secret core change', by: bob, at: at(-1), merged: at(-1) }));
  assert.ok(!JSON.stringify(feedFor(t.office)).includes('Secret core change'));
  const set = (v: boolean): void => t.office.saveOverrides({ ...t.office.overrides(), github: { private_titles: v } });
  set(true);
  assert.ok(JSON.stringify(feedFor(t.office)).includes('Secret core change'), 'at once, without a new message');
  assert.deepEqual(specErrors('feed', feedFor(t.office)), []);
  assert.ok(!JSON.stringify(snapshot({ office: t.office, viewer: { person: null, member: false, admin: false }, base: 'http://localhost', now: t.office.now() })).includes('Secret core change'), 'nobody outside');
  set(false);
  assert.ok(!JSON.stringify(feedFor(t.office)).includes('Secret core change'));
});

test('people: points from before somebody was known, a renamed account, a login that somebody else took, a bot of somebody', () => {
  const t = make({ people: [
    { id: 'alice', kind: 'human', name: 'Alice Example', joined_at: '2026-01-01T00:00:00Z', identities: { github: 'alice-gh', github_id: '11' } },
    { id: 'bob', kind: 'human', name: 'Bob Example', joined_at: '2026-01-01T00:00:00Z' },
    { id: 'pilot', kind: 'agent', name: 'Pilot', owner: 'bob', shown: false, identities: { github: 'pilot[bot]' } },
  ] });
  const by = (a: Account, n: number, h: number): Record<string, unknown> => pullMessage('closed', web, { number: n, title: `By ${a.login}`, by: a, at: at(h), merged: at(h) });
  tell(t, 'pull_request', by(ana, 1, -30));
  assert.ok(t.office.store.identitiesSeen().some((x) => x.identity === 'github:octo-ana'), 'the admin sees a login that is nobody yet');
  assert.equal(xp(t.office, 'bob'), 0);
  t.office.addIdentity('bob', 'github', 'octo-ana');
  assert.equal(xp(t.office, 'bob'), 5, 'the merge from before pays when bob says that this is him');
  // alice renamed her account: the number is the same
  tell(t, 'pull_request', by({ login: 'alice-new', id: 11 }, 2, -2));
  assert.equal(xp(t.office, 'alice'), 5);
  // and somebody else took the free name
  tell(t, 'pull_request', by({ login: 'alice-gh', id: 666 }, 3, -1));
  assert.equal(xp(t.office, 'alice'), 5, 'not hers');
  assert.ok(t.office.store.identitiesSeen().some((x) => x.identity === 'github:alice-gh.666'));
  tell(t, 'pull_request', by({ login: 'pilot[bot]', id: 77 }, 4, -1));
  assert.equal(xp(t.office, 'bob'), 10, 'an agent\'s work is its owner\'s');
});

/** The rows of every table together, and those of one kind in what the source keeps. */
const tables = (o: Office): string[] => o.store.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map((r) => String(r.name));
const written = (o: Office): number => tables(o).reduce((n, name) => n + Number(o.store.get(`SELECT COUNT(*) AS n FROM ${name}`)!.n), 0);
const rows = (o: Office, kind: string, and = ''): number => Number(o.store.get(`SELECT COUNT(*) AS n FROM raw_items WHERE id LIKE ? ${and}`, `${kind}:%`)!.n);
let made = 100_000;
const madeUp = (n: number): Account[] => Array.from({ length: n }, () => ({ login: `made-${(++made).toString(36)}`, id: made }));

test('a message with thousands of people in it: only a few are read, and it writes little', () => {
  const t = make(), many = madeUp(5000);
  const before = written(t.office), from = process.cpuUsage();
  assert.equal(tell(t, 'pull_request', pullMessage('opened', web, { number: 1, title: 'A', by: alice, at: at(-1), asked: many, labels: Array.from({ length: 5000 }, (_, i) => `label-${i}`) })).status, 202);
  const spent = process.cpuUsage(from);
  assert.ok(written(t.office) - before < 300, `${written(t.office) - before} rows`);
  assert.ok(spent.user + spent.system < 2_000_000, `${(spent.user + spent.system) / 1000} ms of processor time`);
  // the first thirty are asked, as any others would be; nobody after them is anywhere in the office's file
  const kept = JSON.parse(String(t.office.store.get("SELECT json FROM raw_items WHERE id LIKE 'pr:%'")!.json));
  assert.deepEqual(kept.pull.requested_reviewers.map((r: Account) => r.login), many.slice(0, 30).map((a) => a.login));
  assert.equal(kept.pull.labels.length, 100);
  for (const name of tables(t.office)) for (const r of t.office.store.all(`SELECT * FROM ${name}`)) assert.ok(!JSON.stringify(r).includes(many[30].login), name);
  // the hello of a webhook that says it sends thousands of events
  tell(t, 'ping', pingMessage({ hook: 7, repo: web, events: Array.from({ length: 5000 }, (_, i) => `event_${i}`) }));
  assert.equal(githubHook(t.office)!.state().hooks['7'].events.length, 100);
});

test('a flood of made-up names and repositories: they fill an office once, and never push out anybody of the office', () => {
  // bob's login was typed by an admin, without GitHub's number: the first account that comes with it is his
  const t = make({ people: [
    { id: 'alice', kind: 'human', name: 'Alice Example', joined_at: '2026-01-01T00:00:00Z', identities: { github: 'alice-gh', github_id: '11' } },
    { id: 'bob', kind: 'human', name: 'Bob Example', joined_at: '2026-01-01T00:00:00Z', identities: { github: 'bob-gh' } },
  ] }), o = t.office;
  const merged = (by: Account, n: number, h: number, asked: Account[] = [], r = web): number => tell(t, 'pull_request', pullMessage('closed', r, { number: n, title: 'x', by, at: at(h), merged: at(h), asked })).status;
  // (as if two thousand strangers were here before: the rows are what costs the time of this test, not the messages)
  o.store.tx(() => { for (const a of madeUp(MOST_STRANGERS - 40)) { o.store.putRaw('github', `account:${a.id}`, at(-5), { login: a.login }); o.store.putRaw('github', `login:${a.login}`, at(-5), { n: a.id }); } });
  for (let i = 1; i <= 5; i++) merged(madeUp(1)[0], i, -4, madeUp(200));
  assert.equal(rows(o, 'account', 'AND updated_at IS NOT NULL'), MOST_STRANGERS);
  assert.equal(rows(o, 'login', 'AND updated_at IS NOT NULL'), MOST_STRANGERS);
  // it is full: one more stranger is a name in the pull request and nothing else
  const names = rows(o, 'account') + rows(o, 'login'), late = madeUp(1)[0];
  merged(late, 6, -3);
  assert.equal(rows(o, 'account') + rows(o, 'login'), names);
  assert.ok(events(o).includes('merged github:merged:web#6'));
  // bob comes only now, and the login is his all the same; somebody else who takes it later is not him
  merged(bob, 7, -3);
  assert.equal(xp(o, 'bob'), 5);
  merged({ login: 'bob-gh', id: 666 }, 8, -2);
  assert.equal(xp(o, 'bob'), 5, 'not his');
  merged({ login: 'bob-renamed', id: bob.id }, 9, -2);
  assert.equal(xp(o, 'bob'), 10, 'the account is the same one, whatever it is called');
  // the names on the admin page have an end too, and those of another source stay
  o.store.sawIdentity('oidc:somebody-at-the-door', 'auth', null);
  o.store.tx(() => { for (let i = 0; i < MOST_SEEN + 200; i++) o.store.sawIdentity(`github:other-${i}`, 'github', null); });
  assert.equal(o.store.identitiesSeen().filter((x) => x.source === 'github').length, MOST_SEEN);
  assert.ok(o.store.identitiesSeen().some((x) => x.identity === 'oidc:somebody-at-the-door'));
  // the same for repositories: one more is not read, those that are known go on
  o.store.tx(() => { for (let i = rows(o, 'repo'); i < MOST_REPOS; i++) o.store.putRaw('github', `repo:${900_000 + i}`, null, { full: `other-org/r${i}`, private: false, names: [`other-org/r${i}`], at: 0 }); });
  assert.equal(merged(alice, 1, -1, [], { id: 77, full: 'example-org/one-more' }), 202);
  assert.equal(rows(o, 'repo'), MOST_REPOS);
  assert.equal(xp(o, 'alice'), 0);
  merged(alice, 10, -1);
  assert.equal(xp(o, 'alice'), 5);
});

test('an office reads ten thousand messages a day: the next one is refused with a reason and writes nothing, until the day is over', () => {
  const t = make(), o = t.office, DAY = 24 * H;
  const merged = (n: number): { status: number; body: any } => tell(t, 'pull_request', pullMessage('closed', web, { number: n, title: 'x', by: alice, at: new Date(o.now()).toISOString(), merged: new Date(o.now()).toISOString() }));
  // (another kind of message is not read, and does not count)
  tell(t, 'push', { repository: { id: 501 } });
  assert.deepEqual([merged(1).status, githubHook(o)!.state().day], [202, { on: '2026-12-02', n: 1 }]);
  o.store.setKv('github-hook:github', { ...githubHook(o)!.state(), day: { on: '2026-12-02', n: MOST_A_DAY - 1 } });
  assert.equal(merged(2).status, 202, 'the last one of the day');
  const before = written(o), r = merged(3);
  assert.deepEqual([r.status, r.body.error], [429, 'This office reads 10,000 messages from GitHub a day, and today it had them all. Redeliver this one tomorrow.']);
  assert.equal(written(o), before);
  // the count is kept with the office, not in the memory of the program
  o.reload();
  assert.equal(merged(4).status, 429);
  assert.equal(xp(o, 'alice'), 10);
  t.clock.add(DAY);
  assert.deepEqual([merged(3).status, githubHook(o)!.state().day!.n, xp(o, 'alice')], [202, 1, 15]);
  // whoever runs the office can say another number
  const few = make({}, { options: { messages_a_day: 2 } });
  assert.deepEqual([1, 2, 3].map((n) => tell(few, 'pull_request', pullMessage('opened', web, { number: n, title: 'x', by: alice, at: at(-1) })).status), [202, 202, 429]);
});

test('waits that nobody in the office sees have an end, and those of its people stay', () => {
  const t = make(), o = t.office;
  const asks = (by: Account, n: number, asked: Account[]): number => tell(t, 'pull_request', pullMessage('opened', web, { number: n, title: 'x', by, at: at(-1), asked })).status;
  o.store.tx(() => { for (let i = 1; i <= 40; i++) asks(alice, i, madeUp(30)); });
  assert.equal(open(o).length, MOST_UNSEEN);
  // bob is asked by alice: that is a wait, however many strangers wait or are asked
  asks(alice, 50, [bob, ...madeUp(3)]);
  assert.deepEqual(open(o).filter((id) => id.startsWith('github:web#50@')), ['github:web#50@bob-gh']);
  assert.deepEqual(feedFor(o, 'bob').waits.map((w: any) => [w.from, w.to]), [['alice', ['bob']]]);
  // an admin says who one of the strangers is: their wait was kept
  const first = String(open(o).find((id) => id.startsWith('github:web#1@'))).split('@')[1];
  o.addIdentity('bob', 'github', first);
  assert.equal(feedFor(o, 'bob').waits.length, 2);
  // and the ones that were left out come with the next word on their pull request, when there is room
  t.clock.add(2 * 60_000);
  o.store.run("UPDATE waits SET state = 'closed' WHERE id LIKE 'github:web#2@%'");
  tell(t, 'pull_request', pullMessage('edited', web, { number: 50, title: 'y', by: alice, at: at(0), asked: [bob, ana] }));
  assert.deepEqual(open(o).filter((id) => id.startsWith('github:web#50@')), ['github:web#50@bob-gh', 'github:web#50@octo-ana']);
});

test('strangers are forgotten thirty days after they were here last, people of the office never', () => {
  const t = make({ people: [
    { id: 'alice', kind: 'human', name: 'Alice Example', joined_at: '2026-01-01T00:00:00Z', identities: { github: 'alice-gh', github_id: '11' } },
    { id: 'bob', kind: 'human', name: 'Bob Example', joined_at: '2026-01-01T00:00:00Z', identities: { github: 'bob-gh' } },
  ] }), o = t.office;
  const [gone, stays, joins] = madeUp(3), DAY = 24 * H;
  const merged = (by: Account, n: number): number => tell(t, 'pull_request', pullMessage('closed', web, { number: n, title: 'x', by, at: new Date(o.now()).toISOString(), merged: new Date(o.now()).toISOString() })).status;
  const known = (a: Account): number => Number(o.store.get('SELECT COUNT(*) AS n FROM raw_items WHERE id IN (?, ?)', `account:${a.id}`, `login:${a.login}`)!.n);
  [bob, gone, stays, joins].forEach((a, i) => merged(a, i + 1));
  t.clock.add(20 * DAY);
  merged(stays, 5);
  o.addIdentity('bob', 'github', joins.login);
  t.clock.add(15 * DAY);
  merged(alice, 6);
  assert.deepEqual([bob, gone, stays, joins].map(known), [2, 0, 2, 2]);
  // the login that an admin gave bob while its rows were a stranger's still belongs to that account only
  const had = xp(o, 'bob');
  merged({ login: joins.login, id: 667 }, 7);
  assert.equal(xp(o, 'bob'), had);
});

test('the route: GitHub\'s signature, forged and unsigned messages, a form, a text that is too long, no source and no secret', async () => {
  const lines: string[] = [];
  const t = make(), none = testOffice({ sources: [], server: { port: 0 } });
  // merge() keeps the base's list where the new one is empty: an office with its board only
  none.office.cfg.sources = none.office.cfg.sources.filter((s) => s.type === 'board');
  const srv = await startServer(t.office, { port: 0, host: '127.0.0.1' }), empty = await startServer(none.office, { port: 0, host: '127.0.0.1' });
  log.setLevel('debug');
  log.setSink((l) => lines.push(l));
  try {
    const send = (m: { headers: Record<string, string>; body: string }, to = srv.url): Promise<Response> => fetch(`${to}/hooks/github`, { method: 'POST', ...m });
    const merged = pullMessage('closed', web, { number: 12, title: 'Login page', by: alice, at: at(-2), merged: at(-2) });
    assert.equal((await send(posted('x', 'ping', {}), empty.url)).status, 404, 'an office without the source');
    assert.equal((await send(posted('', 'pull_request', merged))).status, 401, 'no secret was made yet: nothing is right');
    const secret = hookSecret(t.office, 'github', 'alice');
    assert.match(secret, /^[0-9a-f]{64}$/);
    assert.equal(hookSecret(t.office, 'github', 'alice'), secret, 'shown again, not made again');
    assert.equal((await send(posted(null, 'pull_request', merged))).status, 401);
    const wrong = await send(posted('another', 'pull_request', merged));
    assert.equal(wrong.status, 401);
    assert.match(((await wrong.json()) as { error: string }).error, /another secret/);
    const good = posted(secret, 'pull_request', merged);
    assert.equal((await send({ ...good, body: good.body.replace('Login page', 'Logic page') })).status, 401, 'changed on its way');
    assert.equal(xp(t.office, 'alice'), 0);
    const pong = await send(posted(secret, 'ping', pingMessage({ hook: 7001, repo: web })));
    assert.deepEqual([pong.status, await pong.json()], [202, { ok: true, message: 'pong. The office is listening.' }]);
    assert.deepEqual(githubHook(t.office)!.state().hooks['7001'], { at: at(0), of: 'example-org/web', org: false, events: ['pull_request', 'pull_request_review'] });
    assert.equal((await send(posted(secret, 'pull_request', merged, { form: true }))).status, 202, 'as a form: what GitHub\'s page picks by itself');
    assert.equal(xp(t.office, 'alice'), 5);
    assert.equal((await send(posted(secret, 'push', { ref: 'refs/heads/main', commits: [{ message: TEXT }] }))).status, 202, 'more than asked for: fine, and not read');
    // past the body cap the server stops reading (an answer of 413, or the connection ends before the client sees one)
    const big = await send({ ...posted(secret, 'ping', {}), body: 'x'.repeat((1 << 20) + 1) }).then((x) => x.status, () => 'closed');
    assert.ok(big === 413 || big === 'closed', String(big));
    const bad = 'not json';
    assert.equal((await send({ body: bad, headers: { ...posted(secret, 'ping', {}).headers, 'x-hub-signature-256': 'sha256=' + createHmac('sha256', secret).update(bad).digest('hex') } })).status, 400);
    // renewed: the old secret ends at once
    const next = hookSecret(t.office, 'github', 'alice', true);
    assert.notEqual(next, secret);
    assert.equal((await send(posted(secret, 'ping', pingMessage({ hook: 7002, org: 'example-org' })))).status, 401);
    assert.equal((await send(posted(next, 'ping', pingMessage({ hook: 7002, org: 'example-org' })))).status, 202);
    assert.deepEqual([githubHook(t.office)!.state().hooks['7002'].of, githubHook(t.office)!.state().hooks['7002'].org], ['example-org', true]);
    // off: nothing is taken any more, and what was earned stays
    t.office.saveOverrides({ ...t.office.overrides(), github: { on: false } });
    assert.equal((await send(posted(next, 'ping', pingMessage({ hook: 7003, repo: web })))).status, 404);
    assert.equal(xp(t.office, 'alice'), 5);
    const said = lines.join('');
    assert.ok(said.length > 0 && !said.includes(secret) && !said.includes(next), 'a secret is in no log');
  } finally {
    log.setSink(null);
    log.setLevel('error');
    await srv.close(); await empty.close();
  }
});

test('too many wrong messages from one address do not stop GitHub\'s own', async () => {
  const t = make({ server: { port: 0, trust_proxy: true, client_ip_header: 'cf-connecting-ip' } });
  const srv = await startServer(t.office, { port: 0, host: '127.0.0.1' });
  try {
    const secret = hookSecret(t.office, 'github', null);
    const send = (m: { headers: Record<string, string>; body: string }, ip: string): Promise<Response> => fetch(`${srv.url}/hooks/github`, { method: 'POST', body: m.body, headers: { ...m.headers, 'cf-connecting-ip': ip } });
    for (let i = 0; i < 30; i++) assert.equal((await send(posted('guess', 'ping', { i }), '203.0.113.7')).status, 401);
    assert.equal((await send(posted('guess', 'ping', {}), '203.0.113.7')).status, 429);
    assert.equal((await send(posted(secret, 'ping', pingMessage({ hook: 1, repo: web })), '198.51.100.4')).status, 202);
  } finally { await srv.close(); }
});

test('the secret from the environment, and the office made again from its files', () => {
  process.env.TEST_GH_SECRET = 'from the environment';
  const t = make({}, { secret_env: 'TEST_GH_SECRET' });
  const m = posted('from the environment', 'ping', {});
  assert.equal(githubHook(t.office)!.signed(Buffer.from(m.body), m.headers['x-hub-signature-256']), true);
  const u = make();
  const secret = hookSecret(u.office, 'github', 'alice'), n = posted(secret, 'ping', {});
  tell(u, 'pull_request', pullMessage('review_requested', web, { number: 4, title: 'Stays', by: alice, at: at(-1), asked: [bob] }, bob));
  u.office.close();
  const again = new Office(loadConfig(u.file), { clock: u.clock });
  assert.equal(githubHook(again)!.signed(Buffer.from(n.body), n.headers['x-hub-signature-256']), true);
  assert.deepEqual(open(again), ['github:web#4@bob-gh']);
  again.close();
});
