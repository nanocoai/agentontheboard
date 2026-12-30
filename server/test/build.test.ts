// The office that grows (spec/docs/flight.md, What a build makes; spec/docs/velocity.md): three floors to pick from, the
// picked one is built and kept, an office that flew before has them too; and how fast an office ships.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice, specErrors, BASE_CONFIG } from './helpers.ts';
import { Actions } from '../src/actions.ts';
import { snapshot } from '../src/feed.ts';
import { HALLS, choicesFor, hallName } from '../src/halls.ts';
import type { Office } from '../src/office.ts';
import type { Viewer } from '../src/types.ts';
import { velocityOf } from '../src/velocity.ts';
import { WorldTable, worldDoc } from '../src/world-table.ts';

const SPEC = 'agent-office-feed/0.1', NOON = '2026-12-02T12:00:00Z', DAY = 86_400_000;
let n = 0;
const who = (person: string | null): Viewer => ({ person, member: !!person, admin: person === 'alice' });
const feed = (o: Office, person = 'bob'): any => { const f = snapshot({ office: o, viewer: who(person), base: 'https://office.example.com', now: o.now() }); assert.deepEqual(specErrors('feed', f), []); return f; };
const act = async (o: Office, person: string, more: Record<string, unknown>): Promise<any> => { const r = await new Actions(o).apply(who(person), { spec: SPEC, id: `build-action-${++n}`, ...more } as never); assert.deepEqual(specErrors('actions', r), []); return r; };
/** Points in the ledger, so many days ago. */
function points(o: Office, person: string, xp: number, daysAgo = 0, rule = 'merge'): void {
  o.store.appendLedger({ id: `p-${++n}`, person, at: new Date(o.now() - daysAgo * DAY).toISOString().replace('.000', ''), rule, kind: 'earn', xp, coins: 0 });
  o.changed(['scores']);
}

test('three floors to pick from: nothing twice before all are there', () => {
  assert.deepEqual(choicesFor(1, []), HALLS.slice(0, 3).map((h) => h.id), 'a new office is offered them in the order of the list');
  assert.deepEqual(choicesFor(2, ['arcade']).slice(0, 2).includes('arcade'), false);
  // whatever teams pick: three different ones each time, all of them before any comes again, and the same answer for everybody
  for (const pick of [0, 1, 2]) {
    const built: string[] = [];
    for (let k = 1; k <= 30; k++) {
      const c = choicesFor(k, built);
      assert.equal(new Set(c).size, 3, `build ${k}: ${c}`);
      assert.deepEqual(choicesFor(k, [...built]), c);
      const least = Math.min(...HALLS.map((h) => built.filter((x) => x === h.id).length));
      assert.equal(built.filter((x) => x === c[0]).length, least, `build ${k} begins with one that the office has fewest of`);
      built.push(c[pick]);
      if (pick === 0 && k % HALLS.length === 0) assert.equal(new Set(built.slice(-HALLS.length)).size, HALLS.length, `${built}`);
    }
  }
  assert.deepEqual([hallName('arcade'), hallName('arcade', ['pool', 'arcade']), hallName('from-tomorrow')], ['The Arcade', 'The Arcade v2', 'A new floor']);
});

test('whoever presses picks the floor: everybody hears which one is built, and the office keeps it', async () => {
  const { office, clock } = testOffice({}, NOON), three = choicesFor(1, []), [, other, hall] = three;
  try {
    feed(office);
    points(office, 'bob', 100);
    assert.deepEqual((await act(office, 'bob', { type: 'launch', hall: 'from-tomorrow' })).error, { code: 'invalid', message: `Pick one of these: ${three.map((id) => hallName(id)).join(', ')}.` });
    assert.equal(feed(office).flight.next, null, 'nothing began');
    assert.equal((await act(office, 'bob', { type: 'launch', hall })).ok, true);
    assert.equal((await act(office, 'alice', { type: 'launch', hall: other })).ok, true);
    assert.deepEqual([feed(office).flight.next.hall, feed(office).flight.next.by], [hall, 'bob'], 'the second one comes along');
    clock.add(12_000);
    const f = feed(office);
    assert.deepEqual(f.flight.built, [{ n: 1, hall, at: '2026-12-02T12:00:12Z', by: 'bob' }]);
    assert.deepEqual(f.flight.choices, choicesFor(2, [hall]));
    assert.equal(f.events.at(-1).text, `\u2068Bob\u2069 started build 1: ${hallName(hall)}. It passed.`);
    assert.equal(f.team.velocity.floors, 2, 'one team, one built floor');
    // an app that does not know the floors gets the first of the three
    assert.equal((await act(office, 'alice', { type: 'launch' })).ok, true);
    clock.add(12_000);
    assert.deepEqual(feed(office).flight.built.map((b: any) => b.hall), [hall, choicesFor(2, [hall])[0]]);
  } finally { office.close(); }
});

test('only an office builds: a club has no floors to pick, and refuses one', async () => {
  const { office } = testOffice({ office: { theme: 'padel' }, sources: [] }, NOON);
  try {
    points(office, 'bob', 100, 0, 'sport_day');
    const f = feed(office).flight;
    assert.deepEqual([f.choices, f.built, feed(office).team.velocity], [undefined, undefined, undefined]);
    assert.deepEqual((await act(office, 'bob', { type: 'launch', hall: 'pool' })).error, { code: 'invalid', message: 'There is no floor to pick here.' });
    assert.equal((await act(office, 'bob', { type: 'launch' })).ok, true);
  } finally { office.close(); }
});

test('an office that flew before it could build has a floor for each flight, on its day and by who pressed', async () => {
  const { office, clock } = testOffice({}, NOON);
  try {
    feed(office);
    for (const p of ['bob', 'alice', 'bob']) { points(office, p, 400); assert.equal((await act(office, p, { type: 'launch' })).ok, true); clock.add(DAY); feed(office); }
    const now = feed(office).flight;
    // as the older code left it: flights and their events, and nothing built
    office.store.run("DELETE FROM kv WHERE key = 'flight:built'");
    const then = feed(office).flight;
    assert.deepEqual(then, now, 'the same floors, days and people, worked out again');
    assert.deepEqual(then.built.map((b: any) => [b.n, b.by, b.at.slice(0, 10)]), [[1, 'bob', '2026-12-02'], [2, 'alice', '2026-12-03'], [3, 'bob', '2026-12-04']]);
    assert.equal(new Set(then.built.map((b: any) => b.hall)).size, 3);
  } finally { office.close(); }
});

test('velocity: the points of seven days for each person who earned some, by team, and the seven days before', () => {
  const people = [...BASE_CONFIG.people.map((p) => ({ ...p, ...(p.id === 'bob' ? { wing: 'design' } : p.id === 'carol' ? { wing: 'design' } : {}) })), { id: 'dana', kind: 'human', name: 'Dana Example', wing: 'mobile' }];
  const { office, clock } = testOffice({ people, office: { layout: { wings: [{ id: 'design', name: 'Design' }, { id: 'mobile', name: 'Mobile' }, { id: 'empty', name: 'Nobody' }] } } }, NOON);
  try {
    points(office, 'alice', 30); points(office, 'bob', 25, 3); points(office, 'bob', 5, 6.9); points(office, 'bob', 40, 7.1); points(office, 'carol', 9, 10); points(office, 'alice', 999, 15);
    office.store.appendLedger({ id: 'minus', person: 'bob', at: NOON, rule: 'wait_penalty', kind: 'penalty', xp: -20, coins: 0 });
    office.store.appendLedger({ id: 'open', person: 'carol', at: NOON, rule: 'opening', kind: 'earn', xp: 5000, coins: 0 });
    office.changed(['scores']);
    const v = velocityOf(office);
    assert.deepEqual(v, {
      people: 2, velocity: 30, before: 24.5, floors: 3,
      teams: [{ id: 'design', people: 1, velocity: 30, before: 24.5 }, { id: 'mobile', people: 0, velocity: 0, before: 0 }, { id: '', people: 1, velocity: 30, before: 0 }],
      each: { alice: [30, 0], bob: [30, 40], carol: [0, 9] },
    }, 'penalties and a carried-over balance are no speed; who earned nothing this week is not counted');
    assert.deepEqual(feed(office).team.velocity, v);
    // a quiet week later the numbers have moved on by themselves
    clock.add(8 * DAY);
    assert.deepEqual([velocityOf(office).velocity, velocityOf(office).before], [0, 27.5]);
    // a day in which more points came than a person can earn counts 200 of them: made-up work wins no table
    points(office, 'carol', 150, 1); points(office, 'carol', 150, 1); points(office, 'carol', 3000, 2);
    office.changed(['scores']);
    assert.equal(velocityOf(office).each.carol[0], 400);
  } finally { office.close(); }
});

test('a team of more than sixteen has more than one floor', () => {
  const people = Array.from({ length: 33 }, (_, i) => ({ id: `p${i}`, kind: 'human', name: `Person ${i}` }));
  const { office } = testOffice({ people, admins: ['p0'] }, NOON);
  try { assert.deepEqual([velocityOf(office).floors, velocityOf(office).teams.length], [3, 1]); } finally { office.close(); }
});

test('the world table: fetched once in ten minutes, cut to what is known, the fastest first; the old one stays while the hub is away', async () => {
  const { office, clock } = testOffice({ office: { links: { world: 'https://hub.example.com/api/world-table' } } }, NOON);
  try {
    let asked = 0, answer: () => Response = () => Response.json({ at: '2026-12-02T11:00:00Z', secret: 'x', offices: [
      { name: 'Tabs\nUnited', floors: 3, people: 12, velocity: 18.24, before: 20, admin: 'ada@example.com' }, { name: 'Null Island Ltd.', floors: 7, people: 3, velocity: 41, before: 38 }, { name: '  ' }, null, { name: 'Zero', velocity: -4, floors: 0 }] });
    (office as any).runtime = { ...office.runtime, fetchHub: async (url: string) => { asked++; assert.equal(url, 'https://hub.example.com/api/world-table'); return answer(); } };
    const t = new WorldTable(office), want = { at: '2026-12-02T11:00:00Z', offices: [
      { name: 'Null Island Ltd.', floors: 7, people: 3, velocity: 41, before: 38 }, { name: 'Tabs United', floors: 3, people: 12, velocity: 18.2, before: 20 }, { name: 'Zero', floors: 1, people: 0, velocity: 0, before: 0 }] };
    assert.deepEqual((await Promise.all([t.read(), t.read()]))[1], want);
    clock.add(9 * 60_000);
    await t.read();
    assert.equal(asked, 1);
    answer = () => new Response('no', { status: 503 });
    clock.add(2 * 60_000);
    assert.deepEqual(await t.read(), want, 'the last one that came');
    await t.read();
    assert.equal(asked, 2, 'not asked again at once');
    answer = () => new Response(new Uint8Array(300_000).fill(32));
    clock.add(61_000);
    assert.deepEqual([await t.read(), asked], [want, 3]);
  } finally { office.close(); }
  assert.deepEqual([worldDoc(null, 0), worldDoc({ offices: 'all' }, 0)], [null, null]);
  const none = testOffice({}, NOON);
  try { assert.equal(await new WorldTable(none.office).read(), null, 'an office that is in no table asks nobody'); } finally { none.office.close(); }
});
