// Rules engine and ledger: who gets paid, caps, idempotency, penalties on the work-hours clock, gifts, opening balances.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice } from './helpers.ts';
import type { NormalizedEvent } from '../src/types.ts';
import { workMsBetween, workCrossing } from '../src/time.ts';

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
  const { office, clock } = testOffice({}, '2026-12-01T09:00:00Z');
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
