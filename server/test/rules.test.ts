// Rules engine and ledger: who gets paid, caps, idempotency, penalties on the work-hours clock, gifts, opening balances.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { specErrors, testOffice } from './helpers.ts';
import { snapshot } from '../src/feed.ts';
import type { NormalizedEvent } from '../src/types.ts';
import { workMsBetween, workCrossing } from '../src/time.ts';
import { answerWhy } from '../src/rules/why.ts';

const H = 3_600_000;
const ev = (e: Partial<NormalizedEvent> & { id: string; kind: string; at: string }): NormalizedEvent => ({ scope: 'open-room', ...e });
const balance = (o: ReturnType<typeof testOffice>['office'], p: string) => o.balances().get(p)!;

test('merge pays the author, approvals pay reviewers but not on their own PR, once per PR', () => {
  const { office } = testOffice();
  const subject = { kind: 'pull_request' as const, ref: 'web#1', author: 'github:alice-gh' };
  office.ingest('hook', { events: [
    ev({ id: 'm1', kind: 'merged', at: '2026-12-02T10:00:00Z', actor: 'github:bob-gh', subject }),
    ev({ id: 'a1', kind: 'approved', at: '2026-12-02T09:00:00Z', actor: 'demo:bob', subject }),
    ev({ id: 'a2', kind: 'approved', at: '2026-12-02T09:10:00Z', actor: 'github:bob-gh', subject }),
    ev({ id: 'a3', kind: 'approved', at: '2026-12-02T09:20:00Z', actor: 'demo:alice/bot', subject }),
  ] });
  assert.equal(balance(office, 'alice').xp, 5, 'merge +5 to the author; no pay for approving your own PR');
  assert.equal(balance(office, 'bob').xp, 4, 'one approval per PR per person');
  // the same events again: nothing changes
  const before = office.store.ledger().length;
  office.ingest('hook', { events: [ev({ id: 'm1', kind: 'merged', at: '2026-12-02T10:00:00Z', actor: 'github:bob-gh', subject })] });
  office.rescore();
  assert.equal(office.store.ledger().length, before);
});

test('agent work pays its owner; unknown identities are remembered for the admin page', () => {
  const { office } = testOffice();
  office.ingest('hook', { events: [
    ev({ id: 'm2', kind: 'merged', at: '2026-12-02T10:00:00Z', subject: { kind: 'pull_request', ref: 'web#2', author: 'demo:alice/bot' } }),
    ev({ id: 'm3', kind: 'merged', at: '2026-12-02T10:00:00Z', subject: { kind: 'pull_request', ref: 'web#3', author: 'github:stranger' } }),
  ] });
  assert.equal(balance(office, 'alice').xp, 5);
  assert.ok(office.store.identitiesSeen().some((x) => x.identity === 'github:stranger'));
});

test('fast answers: at most 2 per asker and responder per office day', () => {
  const { office } = testOffice();
  const fa = (id: string, at: string) => ev({ id, kind: 'fast_answer', at, actor: 'demo:bob', targets: ['demo:alice'], subject: { kind: 'thread', ref: id }, data: { asker: 'demo:alice', thread: id, minutes: 3 } });
  office.ingest('hook', { events: [fa('t1', '2026-12-02T09:00:00Z'), fa('t2', '2026-12-02T09:30:00Z'), fa('t3', '2026-12-02T10:00:00Z'), fa('t4', '2026-12-01T10:00:00Z')] });
  assert.equal(balance(office, 'bob').xp, 6, '2 on Dec 2 + 1 on Dec 1, 2 XP each');
});

test('a review on GitHub pays once per pull request and person, with no daily cap (the cap is the office board\'s)', () => {
  const { office } = testOffice();
  const pr = (n: number) => ({ kind: 'pull_request' as const, ref: `web#${n}`, title: `Change ${n}`, author: 'github:alice-gh' });
  // bob approves five pull requests by alice in one morning: each pays, as a review always did
  office.ingest('hook', { events: [1, 2, 3, 4, 5].map((n) => ev({ id: `rev-${n}`, kind: 'approved', at: `2026-12-02T09:0${n}:00Z`, actor: 'github:bob-gh', subject: pr(n) })) });
  assert.deepEqual(office.store.ledgerOf('bob').filter((e) => e.rule === 'review_approved').map((e) => e.xp), [4, 4, 4, 4, 4]);
  // still once per pull request and person
  office.ingest('hook', { events: [ev({ id: 'rev-1b', kind: 'approved', at: '2026-12-02T10:00:00Z', actor: 'demo:bob', subject: pr(1) })] });
  assert.equal(balance(office, 'bob').xp, 20);
  // the rule's words say where the cap holds (the board's Approve: test/board-scoring.test.ts)
  assert.match(answerWhy(office, { person: 'bob', member: true, admin: false }, 'how do approvals pay?', office.now()), /at most 3 a day per author and person on the office board/);
  office.close();
});

test('task done: not your own request, not when the PR merge already paid you', () => {
  const { office } = testOffice();
  office.ingest('hook', { events: [
    ev({ id: 'm', kind: 'merged', at: '2026-12-02T08:00:00Z', subject: { kind: 'pull_request', ref: 'web#5', author: 'demo:bob' } }),
    ev({ id: 't1', kind: 'task_done', at: '2026-12-02T09:00:00Z', actor: 'demo:bob', subject: { kind: 'task', ref: 'task-1' }, data: { task: 'task-1', requester: 'demo:alice', refs: ['web#5'] } }),
    ev({ id: 't2', kind: 'task_done', at: '2026-12-02T09:00:00Z', actor: 'demo:bob', subject: { kind: 'task', ref: 'task-2' }, data: { task: 'task-2', requester: 'demo:bob' } }),
    ev({ id: 't3', kind: 'task_done', at: '2026-12-02T09:00:00Z', actor: 'demo:bob', subject: { kind: 'task', ref: 'task-3' }, data: { task: 'task-3', requester: 'demo:carol' } }),
    ev({ id: 'd1', kind: 'doc_posted', at: '2026-12-02T09:00:00Z', actor: 'demo:carol', subject: { kind: 'doc', ref: 'docs/a', author: 'demo:carol' }, data: { length: 150 } }),
    ev({ id: 'd2', kind: 'doc_posted', at: '2026-12-02T09:00:00Z', actor: 'demo:carol', subject: { kind: 'doc', ref: 'docs/b', author: 'demo:carol' }, data: { length: 900 } }),
  ] });
  assert.equal(balance(office, 'bob').xp, 5 + 4, 'merge + only task-3');
  assert.equal(balance(office, 'carol').xp, 10, 'only the long doc pays');
});

test('the work-hours clock counts office hours only', () => {
  const wh = { days: ['mon', 'tue', 'wed', 'thu', 'fri'] as const, start: '09:00', end: '17:00' };
  const fri16 = Date.parse('2026-12-04T16:00:00Z');
  assert.equal(workMsBetween(fri16, Date.parse('2026-12-07T10:00:00Z'), { ...wh, days: [...wh.days] }, 'UTC'), 2 * H, 'Friday 16-17 and Monday 9-10');
  assert.equal(workCrossing(fri16, 3 * H, { ...wh, days: [...wh.days] }, 'UTC'), Date.parse('2026-12-07T11:00:00Z'));
  const il = { days: ['sun', 'mon', 'tue', 'wed', 'thu'] as const, start: '09:00', end: '19:00' };
  // Asia/Jerusalem is UTC+2 in December: 09:00 local = 07:00Z
  assert.equal(workMsBetween(Date.parse('2026-12-06T07:00:00Z'), Date.parse('2026-12-06T17:00:00Z'), { ...il, days: [...il.days] }, 'Asia/Jerusalem'), 10 * H);
});

test('wait penalties: grace, one point per counted hour, cap, shared cap, XP never below 0, refunds', () => {
  // the caps of one wait (the daily cap for one asker is the next test's)
  const { office, clock } = testOffice({ rules: { gifts: { welcome: null, weekly: null }, waits: { max_per_pair_day: null } } }, '2026-12-01T09:00:00Z');
  office.ingest('hook', { events: [ev({ id: 'm', kind: 'merged', at: '2026-12-01T08:00:00Z', subject: { kind: 'pull_request', ref: 'web#9', author: 'demo:bob' } })] });
  office.ingest('hook', { events: [], open: [
    { id: 'w1', from: 'demo:alice', to: ['demo:bob'], since: Date.parse('2026-12-01T09:00:00Z') },
    { id: 'w2', from: 'demo:alice', to: ['demo:bob', 'demo:carol'], since: Date.parse('2026-12-01T09:00:00Z') },
  ] } as never);
  clock.set('2026-12-01T15:30:00Z'); // 6.5 counted hours: 2 steps on w1, 2 on w2
  office.tick();
  assert.equal(balance(office, 'bob').xp, 1, '5 - 4');
  clock.set('2026-12-02T17:00:00Z'); // far past the caps
  office.tick();
  const b = balance(office, 'bob');
  assert.equal(b.xp, 0, 'never below 0');
  assert.equal(b.penalties, 5, 'only the XP that was there is taken');
  const steps = office.store.ledgerOf('bob').filter((e) => e.rule === 'wait_penalty');
  assert.equal(steps.filter((e) => e.group_key?.includes('hook:w1')).length, 6, 'cap 6 for one target');
  assert.equal(steps.filter((e) => e.group_key?.includes('hook:w2')).length, 3, 'cap 3 when shared');
  assert.equal(balance(office, 'carol').penalties, 0, 'carol had no XP');
  // a wait that closed earlier than the server learned: the late steps are refunded
  const { office: o2, clock: c2 } = testOffice({}, '2026-12-01T09:00:00Z');
  o2.ingest('hook', { events: [ev({ id: 'm', kind: 'merged', at: '2026-12-01T08:00:00Z', subject: { kind: 'pull_request', ref: 'web#9', author: 'demo:bob' } })] });
  o2.ingest('hook', { events: [], open: [{ id: 'w', from: 'demo:alice', to: ['demo:bob'], since: Date.parse('2026-12-01T09:00:00Z') }] } as never);
  c2.set('2026-12-01T17:00:00Z');
  o2.tick();
  assert.equal(balance(o2, 'bob').xp, 1);
  o2.ingest('hook', { events: [], close: [{ id: 'w', why: 'answered', at: Date.parse('2026-12-01T14:30:00Z') }] } as never);
  assert.equal(balance(o2, 'bob').xp, 4, 'steps after 14:30 refunded: one step (14:00) stays');
});

test('one asker\'s waits cost one person at most max_per_pair_day XP an office day, the earliest steps first', () => {
  const opening = { at: '2026-11-30T00:00:00Z', balances: { bob: { xp: 50 } } };
  const run = (cap?: number | null) => {
    const { office, clock } = testOffice({ opening, ...(cap === undefined ? {} : { rules: { gifts: { welcome: null, weekly: null }, waits: { max_per_pair_day: cap } } }) }, '2026-12-01T09:00:00Z');
    office.ingest('hook', { events: [], open: [
      // three asks from alice, one from carol, all on bob
      ...['a1', 'a2', 'a3'].map((id, i) => ({ id, from: 'demo:alice', to: ['demo:bob'], since: Date.parse('2026-12-01T09:00:00Z') + i * 60_000 })),
      { id: 'c1', from: 'demo:carol', to: ['demo:bob'], since: Date.parse('2026-12-01T09:00:00Z') },
    ] } as never);
    const by = (): Record<string, number> => {
      const out: Record<string, number> = {};
      for (const e of office.store.ledgerOf('bob').filter((x) => x.rule === 'wait_penalty')) { const k = `${e.meta?.from} ${e.at.slice(0, 10)}`; out[k] = (out[k] || 0) + e.xp; }
      return out;
    };
    clock.set('2026-12-01T17:00:00Z');
    office.tick();
    const first = by();
    const a3 = office.store.ledgerOf('bob').filter((e) => e.rule === 'wait_penalty' && String(e.meta?.wait).endsWith('a3')).length;
    clock.set('2026-12-02T17:00:00Z');
    office.tick();
    const r = { first, a3, both: by(), xp: balance(office, 'bob').xp };
    office.close();
    return r;
  };
  // by default 6: alice's three waits (since 9:00, 9:01, 9:02) had 10 steps due on the first day, 6 are charged, in time order
  const d = run();
  assert.deepEqual(d.first, { 'alice 2026-12-01': -6, 'carol 2026-12-01': -4 });
  assert.equal(d.a3, 2, 'the earliest steps: the first two of each wait');
  // the second day: 8 more steps are due, 6 are charged; the first day stays full
  assert.deepEqual(d.both, { 'alice 2026-12-01': -6, 'carol 2026-12-01': -4, 'alice 2026-12-02': -6, 'carol 2026-12-02': -2 });
  assert.equal(d.xp, 50 - 18);
  // no cap: each wait up to its own cap
  assert.deepEqual(run(null).both, { 'alice 2026-12-01': -10, 'carol 2026-12-01': -4, 'alice 2026-12-02': -8, 'carol 2026-12-02': -2 });
});

test('waits that come back after closing cost nothing for the lock time; expired waits close', () => {
  const { office, clock } = testOffice({}, '2026-12-01T09:00:00Z');
  office.ingest('hook', { events: [ev({ id: 'm', kind: 'merged', at: '2026-12-01T08:00:00Z', subject: { kind: 'pull_request', ref: 'web#9', author: 'demo:bob' } })] });
  const w = { id: 'w', from: 'demo:alice', to: ['demo:bob'], since: Date.parse('2026-12-01T09:00:00Z') };
  office.ingest('hook', { events: [], open: [w] } as never);
  clock.set('2026-12-01T10:00:00Z');
  office.ingest('hook', { events: [], close: [{ id: 'w', why: 'answered', at: Date.parse('2026-12-01T10:00:00Z') }] } as never);
  // pushed sources may reopen; owned-wait sources lock. Simulate the owned path through reconcile:
  const row = office.store.waitRows('id = ?', 'hook:w')[0];
  assert.equal(row.state, 'closed');
  clock.set('2026-12-04T17:00:00Z');
  office.tick();
  assert.equal(balance(office, 'bob').penalties, 0);
  // expiry: 20 counted hours
  const { office: o3, clock: c3 } = testOffice({}, '2026-12-01T09:00:00Z');
  o3.ingest('hook', { events: [], open: [w] } as never);
  c3.set('2026-12-08T09:00:00Z');
  o3.tick();
  const r3 = o3.store.waitRows('id = ?', 'hook:w')[0];
  assert.equal(r3.state, 'closed');
  assert.equal(r3.closed_reason, 'expired');
  assert.equal(r3.closed_at, '2026-12-03T13:00:00Z', '8 + 8 + 4 counted hours');
});

test('gifts: welcome once, weekly on the boundary after joining, nothing twice', () => {
  const { office, clock } = testOffice({ rules: { gifts: { welcome: { coins: 100 }, weekly: { coins: 50, day: 'sun', at: '00:00' } } }, people: [
    { id: 'alice', kind: 'human', name: 'Alice', joined_at: '2026-11-25T10:00:00Z', identities: { demo: 'alice' } },
    { id: 'bob', kind: 'human', name: 'Bob', joined_at: '2026-12-01T10:00:00Z', identities: { demo: 'bob' } },
  ] }, '2026-12-02T12:00:00Z');
  office.tick();
  office.tick();
  assert.equal(balance(office, 'alice').gifts, 150, 'welcome + the Nov 29 week');
  assert.equal(balance(office, 'bob').gifts, 100);
  clock.set('2026-12-07T12:00:00Z');
  office.tick();
  assert.equal(balance(office, 'bob').gifts, 150);
  assert.equal(balance(office, 'alice').coins, 200);
});

test('gifts: the weekly gift of a Sunday whose midnight a clock change skips is paid on that Sunday', () => {
  // Saturday and Sunday noon, local time, around the Sunday the zone's clocks skip midnight
  const cases: Array<[tz: string, saturday: string, sunday: string, week: string, at: string]> = [
    ['America/Santiago', '2030-09-07T16:00:00Z', '2030-09-08T15:00:00Z', '2030-09-08', '2030-09-08T04:00:00Z'],
    ['America/Havana', '2030-03-09T17:00:00Z', '2030-03-10T16:00:00Z', '2030-03-10', '2030-03-10T05:00:00Z'],
    ['Atlantic/Azores', '2030-03-30T13:00:00Z', '2030-03-31T12:00:00Z', '2030-03-31', '2030-03-31T01:00:00Z'],
  ];
  for (const [tz, saturday, sunday, week, at] of cases) {
    const { office, clock } = testOffice({ office: { timezone: tz }, rules: { gifts: { welcome: null, weekly: { coins: 50, day: 'sun', at: '00:00' } } }, people: [
      { id: 'alice', kind: 'human', name: 'Alice', joined_at: '2030-02-01T10:00:00Z', identities: { demo: 'alice' } },
    ] }, saturday);
    try {
      office.tick();
      const before = balance(office, 'alice').gifts;
      clock.set(sunday);
      office.tick();
      assert.equal(balance(office, 'alice').gifts, before + 50, `${tz}: the gift of the week of ${week}`);
      const gift = office.store.ledgerOf('alice').find((e) => e.id === `gift:weekly:${week}:alice`);
      assert.equal(gift?.at, at, `${tz}: paid when that Sunday starts`);
      assert.equal(gift?.text, `New week ${week}`);
    } finally { office.close(); }
  }
});

test('opening balances carry over; earlier credits and steps do not pay again', () => {
  const { office, clock } = testOffice({ opening: { at: '2026-12-01T12:00:00Z', balances: { alice: { xp: 300, penalties: 20, gifts: 250, spent: 40, owned: ['cap'] } } }, rules: { gifts: { welcome: { coins: 100 }, weekly: { coins: 50, day: 'sun', at: '00:00' } } } }, '2026-12-02T12:00:00Z');
  office.ingest('hook', { events: [
    ev({ id: 'old', kind: 'merged', at: '2026-12-01T11:00:00Z', subject: { kind: 'pull_request', ref: 'web#1', author: 'demo:alice' } }),
    ev({ id: 'new', kind: 'merged', at: '2026-12-01T13:00:00Z', subject: { kind: 'pull_request', ref: 'web#2', author: 'demo:alice' } }),
  ] });
  office.tick();
  const b = balance(office, 'alice');
  assert.equal(b.xp, 305);
  assert.equal(b.earned, 325);
  assert.equal(b.gifts, 250, 'no welcome gift for carried-over people; no weekly gift before the next boundary');
  assert.equal(b.spent, 25 + 40, 'the cap at today\'s price plus coins spent before on other things');
  assert.equal(b.coins, 305 + 250 - 65);
  clock.set('2026-12-06T01:00:00Z');
  office.tick();
  assert.equal(balance(office, 'alice').gifts, 300);
});

test('claims with stated points and top-ups', () => {
  const { office } = testOffice();
  const claim = (id: string, points: number, claimKind = 'press_likes') => ev({ id, kind: 'post', at: '2026-12-02T09:00:00Z', actor: 'demo:carol', subject: { kind: 'other', ref: 'https://news.example.com/a', title: 'Likes' }, data: { claim: claimKind, points, url: 'https://news.example.com/a' } });
  office.ingest('hook', { events: [claim('c1', 3)] });
  office.ingest('hook', { events: [claim('c2', 5)] });
  office.ingest('hook', { events: [claim('c3', 5)] });
  assert.equal(balance(office, 'carol').xp, 5, '3, then +2 more, then nothing');
  office.ingest('hook', { events: [claim('c4', 25, 'press')] });
  assert.equal(balance(office, 'carol').xp, 30);
});

test('the ledger is append-only', () => {
  const { office } = testOffice();
  office.ingest('hook', { events: [ev({ id: 'm', kind: 'merged', at: '2026-12-02T08:00:00Z', subject: { kind: 'pull_request', ref: 'web#5', author: 'demo:bob' } })] });
  assert.throws(() => office.store.run("UPDATE ledger SET xp = 100"), /append-only/);
  assert.throws(() => office.store.run("DELETE FROM ledger"), /append-only/);
  assert.equal(office.store.appendLedger({ id: 'merge:web#5', person: 'bob', at: '2026-12-02T08:00:00Z', rule: 'merge', kind: 'earn', xp: 5, coins: 0 }), false, 'idempotency key');
});

test('a rule\'s line keeps a title\'s $& and $\' as they are', () => {
  const { office } = testOffice();
  const e = { id: 'hook:x', seq: 1, source: 'hook', kind: 'merged', at: '2026-12-02T08:00:00Z', subject: { kind: 'pull_request' as const, ref: 'web#9', title: 'Price is $& or $\' or $$' } };
  assert.equal(office.engine.textOf('merge', { text: 'Merged {title} ({ref})' } as never, e), 'Merged Price is $& or $\' or $$ (web#9)');
  office.close();
});

test('a right-to-left title or reference in a line is isolated: a rule\'s text, the why answer, and what the feed and the spec take', () => {
  const { office } = testOffice();
  const FSI = '\u2068', PDI = '\u2069', title = '\u05ea\u05d9\u05e7\u05d5\u05df \u05d4\u05db\u05e0\u05d9\u05e1\u05d4 2.0';
  const e = { id: 'hook:x', seq: 1, source: 'hook', kind: 'merged', at: '2026-12-02T08:00:00Z', subject: { kind: 'pull_request' as const, ref: 'web#9', title } };
  const line = (text: string, x = e): string => office.engine.textOf('merge', { text } as never, x);
  assert.equal(line('Merged {title} ({ref})'), `Merged ${FSI}${title}${PDI} (web#9)`, 'the number and the reference stay where the line has them');
  assert.equal(line('{title}'), title, 'a line that is only the title is the title');
  assert.equal(line('\u05de\u05d5\u05d6\u05d2 {ref}: {title}'), `\u05de\u05d5\u05d6\u05d2 ${FSI}web#9${PDI}: ${FSI}${title}${PDI}`, 'an office\'s own text, right to left');
  assert.equal(line('Merged {title} ({ref})', { ...e, subject: { ...e.subject, title: 'Fix it' } }), 'Merged Fix it (web#9)', 'nothing around a left-to-right one');
  // the same line in the ledger, the feed and the answer to a question about it
  office.ingest('hook', { events: [
    ev({ id: 't9', kind: 'task_done', at: '2026-12-02T09:00:00Z', actor: 'demo:bob', subject: { kind: 'task', ref: 'task-9', title }, data: { task: 'task-9', requester: 'demo:carol' } }),
    ev({ id: 'm9', kind: 'merged', at: '2026-12-02T08:00:00Z', subject: { kind: 'pull_request', ref: 'web#9', title, author: 'demo:bob' } }),
  ] });
  const want = `Completed task: ${FSI}${title}${PDI}`;
  assert.ok(office.store.ledger().some((l) => l.text === want));
  const f = snapshot({ office, viewer: { person: 'bob', member: true, admin: false }, now: office.now(), base: '' });
  assert.ok((f.scores as Record<string, { history: Array<{ text?: string }> }>).bob.history.some((h) => h.text === want));
  assert.deepEqual(specErrors('feed', f), []);
  assert.match(answerWhy(office, { person: 'bob', member: true, admin: false }, 'why did web#9 pay?', office.now()), new RegExp(`^web#9 \\(${FSI}${title}${PDI}\\), `));
  office.close();
});
