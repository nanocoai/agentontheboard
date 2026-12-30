// People from outside the office (outside.ts; spec/docs/model.md, Events and Waits). In a public repository anybody with an
// account may open a pull request, review and comment. None of it may cost somebody of the office points, push their work out
// of the feed or write on everybody's screen; and who joins later is still paid for what they did. Made-up names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice } from './helpers.ts';
import { commentMessage, pullMessage, reviewMessage, type Account, type Pull, type Repo } from './github-messages.ts';
import { githubHook, takeMessage } from '../src/connectors/github-hook.ts';
import { delta, snapshot } from '../src/feed.ts';
import { adminState } from '../src/admin.ts';
import { Actions } from '../src/actions.ts';
import { KEPT_QUIET, TOLD_ALONE, TOLD_OURS } from '../src/outside.ts';

const web: Repo = { id: 501, full: 'example-org/web' }, inner: Repo = { id: 502, full: 'example-org/inner', private: true };
const alice: Account = { login: 'alice-gh', id: 11 }, bob: Account = { login: 'bob-gh', id: 12 }, stranger: Account = { login: 'passer-by', id: 99 };
const SPAM = 'Buy these pills now';

/** An office that hears from GitHub. Times are Wednesday 2 December, in work hours unless a test moves the clock. */
function setup(over: Record<string, unknown> = {}, at = '2026-12-02T09:00:00Z') {
  const t = testOffice({ sources: [{ id: 'github', type: 'github-hook', privacy: 'members' }], ...over }, at), o = t.office;
  let n = 0;
  const tell = (event: string, doc: unknown): void => { const r = takeMessage(o, githubHook(o)!, Buffer.from(JSON.stringify(doc)), { event, delivery: `d-${++n}` }); assert.equal(r.status, 202, JSON.stringify(r)); };
  const pull = (action: string, repo: Repo, p: Pull, asks?: Account): void => tell('pull_request', pullMessage(action, repo, p, asks));
  const comment = (repo: Repo, by: Account, when = '2026-12-02T09:00:00Z', number = 1): void => tell('issue_comment', commentMessage(repo, { number, title: SPAM, by: stranger, at: when }, { id: 5000 + n, by, at: when }));
  const review = (repo: Repo, by: Account, of: Pull, state = 'approved', when = '2026-12-02T09:00:00Z'): void => tell('pull_request_review', reviewMessage(repo, of, { id: 7000 + n, by, state, at: when }));
  const ctx = () => ({ office: o, viewer: { person: 'bob', member: true, admin: false }, base: 'http://localhost', now: o.now() });
  const feed = (): any => snapshot(ctx());
  const xp = (p: string): number => o.balances().get(p)!.xp;
  const lost = (p: string): number => Number(o.store.get("SELECT COALESCE(SUM(xp), 0) AS n FROM ledger WHERE person = ? AND rule = 'wait_penalty'", p)!.n);
  /** The office learns whose login this is. */
  const link = (person: string, login: string): void => { const ov = o.overrides(); o.saveOverrides({ ...ov, identities: { ...ov.identities, [person]: { github: login } } }); };
  return { ...t, o, tell, pull, comment, review, ctx, feed, xp, lost, link };
}
const kinds = (f: any): string[] => f.events.map((e: any) => e.kind);

test('a stranger\'s pull request that asks for a review costs nobody anything, is in nobody\'s way and is no wait in the feed; a colleague\'s is as before', () => {
  const h = setup(), { o, clock } = h;
  for (let i = 1; i <= 40; i++) h.pull('review_requested', web, { number: i, title: `${SPAM} ${i}`, by: stranger, at: '2026-12-02T09:00:00Z', asked: [alice] }, alice);
  clock.set('2026-12-03T16:00:00Z'); o.tick();
  assert.equal(o.openWaits().length, 40, 'GitHub waits for alice');
  assert.deepEqual([h.lost('alice'), h.feed().waits.length, kinds(h.feed()).filter((k) => k.startsWith('wait_')).length], [0, 0, 0]);
  assert.equal(o.engine.waitStatus(o.openWaits()[0], 1, o.now()).now, 0);
  // and bob's
  h.pull('review_requested', web, { number: 50, title: 'Login page', by: bob, at: '2026-12-03T09:00:00Z', asked: [alice] }, alice);
  assert.deepEqual([o.openWaits().length, h.feed().waits.map((w: any) => w.from)], [41, ['bob']]);
  o.tick(); assert.equal(h.lost('alice'), -3, 'seven hours, four of them free');
  // closed later than it cost: what a colleague's wait cost is settled as before, a stranger's still costs nothing
  for (const n of [1, 50]) h.pull('closed', web, { number: n, title: 'x', by: n === 50 ? bob : stranger, at: '2026-12-03T16:00:00Z', state: 'closed', asked: [alice] });
  clock.set('2026-12-07T16:00:00Z'); o.tick(); assert.equal(h.lost('alice'), -3);
});

test('a stranger\'s wait keeps nobody from a match, and counts like any other once its asker is of the office', async () => {
  const h = setup({ shop: { matches: { clean_desk: true } } }), { o, clock } = h, a = new Actions(o);
  o.store.appendLedger({ id: 'given:alice', person: 'alice', at: '2026-12-01T08:00:00Z', rule: 'opening', kind: 'earn', xp: 100, coins: 100, text: 'before', group_key: null });
  o.store.appendLedger({ id: 'given:bob', person: 'bob', at: '2026-12-01T08:00:00Z', rule: 'opening', kind: 'earn', xp: 100, coins: 100, text: 'before', group_key: null });
  h.pull('review_requested', web, { number: 1, title: SPAM, by: stranger, at: '2026-12-02T09:00:00Z', asked: [alice] }, alice);
  const play = (id: string) => a.apply({ person: 'bob', member: true, admin: false }, { spec: 'agent-office-feed/0.1', type: 'challenge', id, person: 'alice', stake: 5 });
  const first = await play('challenge-one'); assert.equal(first.ok, true, JSON.stringify(first));
  clock.set('2026-12-02T15:00:00Z'); o.tick(); assert.equal(h.lost('alice'), 0);
  h.link('carol', stranger.login);
  assert.deepEqual(h.feed().waits.map((w: any) => [w.from, w.to]), [['carol', ['alice']]]);
  assert.equal(h.lost('alice'), -2, 'six hours, four of them free');
});

test('strangers cannot push the office\'s work out of the feed: a few of their events a day, and none of their titles', () => {
  const h = setup(), { o, clock } = h, work: Pull = { number: 1, title: 'Real work', by: alice, at: '2026-12-02T09:00:00Z', merged: '2026-12-02T09:00:00Z' };
  h.pull('closed', web, work);
  const before = o.cursor();
  for (let i = 0; i < 300; i++) h.comment(web, { login: `passer-by-${i % 7}`, id: 900 + (i % 7) });
  for (let i = 0; i < 60; i++) h.review(web, stranger, work, i % 2 ? 'approved' : 'changes_requested');
  h.pull('review_requested', web, { number: 9, title: SPAM, by: stranger, at: '2026-12-02T09:00:00Z', asked: [alice] }, alice);
  const f = h.feed(), theirs = f.events.filter((e: any) => !e.actor);
  assert.deepEqual([theirs.length, theirs.filter((e: any) => e.kind === 'reply').length], [TOLD_ALONE + TOLD_OURS, TOLD_ALONE]);
  assert.ok(f.events.some((e: any) => e.kind === 'merged' && e.subject.title === 'Real work' && e.actor === 'alice'));
  // a page that is open gets the same ones
  const update = delta(h.ctx(), before) ?? {}; // (many changes: the whole feed, or only what is new)
  const live = ((update as any).full?.events ?? (update as any).events).filter((e: any) => !e.actor);
  assert.deepEqual(live.map((e: any) => e.id).sort(), theirs.map((e: any) => e.id).sort());
  // their own words are on nobody's screen: a merge of their work is told without its title
  clock.set('2026-12-03T10:00:00Z');
  h.pull('closed', web, { number: 9, title: SPAM, by: stranger, at: '2026-12-03T09:00:00Z', merged: '2026-12-03T09:00:00Z' });
  const next = h.feed(), merge = next.events.find((e: any) => e.subject?.ref === 'web#9' && e.kind === 'merged');
  assert.ok(merge, 'a new day has places again'); assert.deepEqual([merge.subject.title, merge.text], [undefined, 'Merged web#9']);
  assert.ok(!JSON.stringify(next).includes(SPAM));
  // what is kept has an end too, whatever they send
  for (let i = 0; i < KEPT_QUIET + 50; i++) h.comment(web, stranger, '2026-12-03T09:30:00Z');
  const kept = (day: string): number => Number(o.store.get("SELECT COUNT(*) AS n FROM events WHERE at LIKE ? AND kind = 'reply'", `${day}%`)!.n);
  assert.equal(kept('2026-12-02'), TOLD_ALONE + KEPT_QUIET);
  assert.ok(kept('2026-12-03') <= TOLD_ALONE + KEPT_QUIET, String(kept('2026-12-03')));
  // the team's numbers are the team's
  assert.deepEqual([h.feed().team.totals.messages, h.feed().team.totals.approvals, h.feed().team.totals.merges], [0, 0, 1]);
  // and the admin page names them all, also those of whom nothing was kept
  const listed = JSON.stringify(adminState(o, { person: 'alice', member: true, admin: true }, 'http://localhost'));
  for (const login of ['passer-by', ...Array.from({ length: 7 }, (_, i) => `passer-by-${i}`)]) assert.ok(listed.includes(`github:${login}"`), login);
});

test('the same things read again change nothing, and add nothing', () => {
  const h = setup(), { o } = h;
  for (let i = 0; i < 30; i++) h.comment(web, stranger);
  const events = o.store.eventsSince('2026-12-01').map(({ source: _s, seq: _q, id, data: _d, ...e }) => ({ ...e, id: id.slice('github:'.length) })), shown = h.feed().events, cursor = o.cursor();
  assert.equal(o.ingest('github', { events }), 0);
  assert.deepEqual([h.feed().events, o.cursor()], [shown, cursor]);
});

test('in a private repository everybody was let in, so all of their work shows', () => {
  const h = setup();
  for (let i = 0; i < 30; i++) h.comment(inner, stranger);
  assert.equal(h.feed().events.length, 30);
  assert.equal(h.feed().team.totals.messages, 30);
});

test('whoever is added to the office later is paid for their work, and it shows', () => {
  const h = setup(), { o } = h, theirs = (n: number): Pull => ({ number: n, title: `Their work ${n}`, by: stranger, at: '2026-12-02T09:00:00Z', merged: '2026-12-02T09:00:00Z' });
  // a flood first: all places of the day are taken, told and quiet ones
  for (let i = 0; i < TOLD_ALONE + KEPT_QUIET + 20; i++) h.comment(web, { login: 'somebody-else', id: 98 });
  h.pull('closed', web, theirs(71)); h.pull('closed', web, theirs(72));
  const shows = (): Array<[string, string]> => h.feed().events.filter((e: any) => e.kind === 'merged').map((e: any) => [e.actor, e.subject.title]);
  assert.deepEqual([shows(), h.xp('carol')], [[], 0]);
  h.link('carol', stranger.login);
  assert.deepEqual(shows().sort(), [['carol', 'Their work 71'], ['carol', 'Their work 72']]);
  assert.equal(h.xp('carol'), 10, 'two merges');
  assert.equal(o.store.eventsSince('2026-12-01').filter((e) => e.kind === 'merged').length, 2);
});
