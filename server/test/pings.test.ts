// The gentle ping (src/pings.ts, spec/docs/transport.md): only for a wait of one's own, once in two hours, seen by the two of
// them, and never in the middle of the night.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice, specErrors } from './helpers.ts';
import { Actions } from '../src/actions.ts';
import { snapshot } from '../src/feed.ts';
import type { Office } from '../src/office.ts';
import type { Viewer } from '../src/types.ts';

const SPEC = 'agent-office-feed/0.1', NOON = '2026-12-02T12:00:00Z', MIN = 60_000, HOUR = 60 * MIN;   // a Wednesday; the test office works from 9 to 17
let n = 0;
const who = (person: string | null): Viewer => ({ person, member: !!person, admin: person === 'alice' });
const feed = (o: Office, person: string | null): any => { const f = snapshot({ office: o, viewer: who(person), base: 'https://office.example.com', now: o.now() }); assert.deepEqual(specErrors('feed', f), []); return f; };
const ping = async (o: Office, me: string, person: string, wait: string): Promise<any> => { const r = await new Actions(o).apply(who(me), { spec: SPEC, id: `ping-action-${++n}`, type: 'ping', person, wait } as never); assert.deepEqual(specErrors('actions', r), []); return r; };
/** Somebody asks somebody: a wait. */
function asks(o: Office, from: string, to: string[], more: Record<string, unknown> = {}): void {
  o.ingest('hook', { events: [], open: [{ id: `w-${++n}`, from: `demo:${from}`, to: to.map((t) => `demo:${t}`), since: o.now() - HOUR, kind: 'review', subject: { kind: 'pull_request', ref: 'web#482', title: 'Checkout in one step' }, text: 'Can you look?', ...more }] } as never);
}
const wait = (o: Office, person: string | null = 'alice'): any => feed(o, person).waits.at(-1);

test('a ping: the two of them see it, nobody else; the next one after two hours', async () => {
  const { office, clock } = testOffice({}, NOON);
  try {
    asks(office, 'alice', ['bob']);
    const w = wait(office);
    assert.equal(feed(office, 'alice').viewer.can.includes('ping'), true);
    assert.equal((await ping(office, 'alice', 'bob', w.id)).ok, true);
    const seen = [{ by: 'alice', to: 'bob', at: NOON }];
    assert.deepEqual([wait(office, 'alice').pings, wait(office, 'bob').pings, wait(office, 'carol').pings, wait(office, null).pings], [seen, seen, undefined, undefined]);
    clock.add(20 * MIN);
    assert.deepEqual((await ping(office, 'alice', 'bob', w.id)).error, { code: 'rate_limited', message: 'You pinged \u2068Bob\u2069 20 minutes ago. Once in two hours is enough.' });
    clock.add(80 * MIN);
    assert.match((await ping(office, 'alice', 'bob', w.id)).error.message, /an hour ago/);
    clock.add(20 * MIN);
    assert.equal((await ping(office, 'alice', 'bob', w.id)).ok, true);
    assert.deepEqual(wait(office, 'bob').pings, [{ by: 'alice', to: 'bob', at: '2026-12-02T14:00:00Z' }], 'the latest one only');
  } finally { office.close(); }
});

test('fifty waits are not fifty pings: one to the same person in ten minutes, six in a day, my agents counted as me', async () => {
  const { office, clock } = testOffice({ office: { work_hours: { days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], start: '00:00', end: '23:59' } } }, NOON);
  try {
    const known = new Set<string>(), ask = (from = 'alice', to = 'bob'): string => { asks(office, from, [to]); const { id } = feed(office, 'alice').waits.find((w: { id: string }) => !known.has(w.id)); known.add(id); return id; };
    const go = async (me: string, to: string, id: string): Promise<string> => { const r = await ping(office, me, to, id); return r.ok ? 'ok' : r.error.message.replace(/[\u2066-\u2069]/g, ''); };
    const first = ask(), second = ask();
    assert.deepEqual([await go('alice', 'bob', first), await go('alice', 'bob', second)], ['ok', 'You just pinged Bob. Give the duck a minute.']);
    // somebody else, and somebody else's pings, are not held up by it
    assert.equal(await go('alice', 'carol', ask('alice', 'carol')), 'ok');
    assert.equal(await go('carol', 'bob', ask('carol')), 'ok');
    // my agent is on my side: it hears whose ping it was, and I hear of its
    const third = ask('alice/bot'), bot = office.ids.resolve('demo:alice/bot', 'hook')!, agent = office.ids.firstName(bot);
    assert.equal(await go(bot, 'bob', third), 'Alice just pinged Bob. Give the duck a minute.');
    clock.add(10 * MIN);
    assert.equal(await go(bot, 'bob', third), 'ok');
    assert.equal(await go('alice', 'bob', third), `${agent}, your agent, pinged Bob just now. Once in two hours is enough.`);
    assert.equal(await go('alice', 'bob', second), `${agent}, your agent, just pinged Bob. Give the duck a minute.`);
    for (let i = 0; i < 4; i++) { clock.add(10 * MIN); assert.equal(await go('alice', 'bob', ask()), 'ok'); }
    clock.add(10 * MIN);
    assert.equal(await go('alice', 'bob', ask()), '6 pings for Bob in one day are enough. Try a call.');
    clock.add(24 * HOUR);
    assert.equal(await go('alice', 'bob', ask()), 'ok');
  } finally { office.close(); }
});

test('refused in plain words: somebody else\'s wait, a person one does not wait for, a wait that is over, oneself', async () => {
  const { office } = testOffice({}, NOON);
  try {
    asks(office, 'alice', ['bob']);
    const w = wait(office), no = async (me: string, person: string, id = w.id): Promise<string[]> => { const { error } = await ping(office, me, person, id); return [error.code, error.message.replace(/[\u2066-\u2069]/g, '')]; };
    assert.deepEqual(await no('carol', 'bob'), ['forbidden', 'This is not your wait.']);
    assert.deepEqual(await no('bob', 'bob'), ['forbidden', 'This is not your wait.']);
    assert.deepEqual(await no('alice', 'carol'), ['invalid', 'You do not wait for Carol.']);
    assert.deepEqual(await no('alice', 'zoe'), ['invalid', 'There is no such person here.']);
    assert.deepEqual(await no('alice', 'bob', 'w_0'), ['not_found', 'That wait is over.']);
    assert.equal((await ping(office, null as never, 'bob', w.id)).error.code, 'forbidden');
    // what my agent waits for, I wait for; and my own agent keeps nobody but me waiting
    asks(office, 'alice/bot', ['bob']);
    assert.equal((await ping(office, 'alice', 'bob', wait(office).id)).ok, true);
    asks(office, 'alice', ['alice/bot', 'bob']);
    assert.equal((await no('alice', 'alice', wait(office).id))[0], 'invalid');
  } finally { office.close(); }
  for (const over of [{ office: { features: { pings: false } } }, { office: { theme: 'padel', features: { pings: true } }, sources: [] }]) {
    const { office } = testOffice(over, NOON);
    try {
      assert.deepEqual([feed(office, 'alice').office.features.pings, feed(office, 'alice').viewer.can.includes('ping')], [false, false]);
      assert.equal((await ping(office, 'alice', 'bob', 'w_0')).error.message, 'This office turned that off.');
    } finally { office.close(); }
  }
});

test('outside of work hours it waits for the morning, and an answer in between ends it', async () => {
  const { office, clock } = testOffice({}, '2026-12-04T18:30:00Z');   // Friday evening
  try {
    asks(office, 'alice', ['bob']);
    const w = wait(office);
    assert.equal((await ping(office, 'alice', 'bob', w.id)).ok, true);
    const monday = '2026-12-07T09:00:00Z';
    assert.deepEqual([wait(office, 'alice').pings, wait(office, 'bob').pings], [[{ by: 'alice', to: 'bob', at: monday }], undefined], 'only the one who pinged knows');
    assert.match((await ping(office, 'alice', 'bob', w.id)).error.message, /is off now and gets your ping when work begins/);
    clock.set('2026-12-07T08:59:00Z');
    assert.equal(office.nextDue(), Date.parse(monday), 'a host that sleeps between its jobs wakes for it');
    office.tick();
    assert.equal(wait(office, 'bob').pings, undefined);
    const at = office.cursor();
    clock.set(monday);
    office.tick();
    assert.notEqual(office.cursor(), at, 'and everybody\'s app hears of it');
    assert.deepEqual(wait(office, 'bob').pings, [{ by: 'alice', to: 'bob', at: monday }]);
    assert.notEqual(office.nextDue(), Date.parse(monday));
    // the wait is answered: the ping goes with it, and with the next ping out of the store
    office.store.run("UPDATE waits SET state = 'closed'");
    asks(office, 'alice', ['carol']);
    await ping(office, 'alice', 'carol', wait(office).id);
    assert.equal(office.store.kv<unknown[]>('pings', []).length, 1);
  } finally { office.close(); }
});
