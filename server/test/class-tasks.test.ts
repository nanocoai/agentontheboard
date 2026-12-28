// A class's tasks (theme school; spec/docs/model.md, "A class's tasks"): the teacher sets and checks, a child hands in,
// and only a checked task gives stars. A child's feed has their own part only. Made-up people (test/helpers.ts): alice is
// the teacher, bob and carol are the children.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice, specErrors } from './helpers.ts';
import { Actions, type ActionResult } from '../src/actions.ts';
import { snapshot, delta } from '../src/feed.ts';
import { TASK_LIMITS, starsKey } from '../src/class-tasks.ts';

// a Wednesday, noon
function setup(at = '2026-12-02T12:00:00Z', over: Record<string, unknown> = {}) {
  const h = testOffice({ office: { name: 'Sunflower Class', theme: 'school' }, sources: [], ...over }, at);
  const { office } = h, a = new Actions(office);
  const viewer = (person: string | null, member = true) => ({ person, member, admin: person === 'alice' });
  let n = 0;
  const act = async (person: string, type: string, more: Record<string, unknown> = {}): Promise<ActionResult & { no?: string }> => {
    const r = await a.apply(viewer(person), { spec: 'agent-office-feed/0.1', type, id: `class-action-${++n}`, ...more });
    return r.ok ? r : { ...r, no: r.error?.code };
  };
  const read = (person: string | null, member = true) => {
    const f = snapshot({ office, viewer: viewer(person, member), base: 'http://localhost', now: office.now() }) as any;
    assert.deepEqual(specErrors('feed', f), []);
    return f;
  };
  const today = (person: string) => read(person).tasks.today;
  const next = (days: number) => { h.clock.add(days * 86_400_000); office.tick(); };
  return { ...h, act, read, today, next, viewer };
}

test('a task gives its stars when the teacher has checked it, once, and a star is a coin', async () => {
  const { office, act, read, today } = setup();
  assert.deepEqual(read('bob').tasks, { date: '2026-12-02', today: [] });
  assert.equal((await act('alice', 'set_task', { title: ' Read for 20\n minutes ', icon: '📖', stars: 2 })).ok, true);
  const [t] = today('bob');
  assert.deepEqual(t, { id: t.id, title: 'Read for 20 minutes', icon: '📖', stars: 2, repeat: 'once', checked: [], sent: [] });
  assert.equal(read('bob').events.at(-1).kind, 'task_created', 'the class hears of it');
  const before = office.balances().get('bob')!;
  assert.equal((await act('bob', 'send_task', { task: t.id, text: 'About dolphins' })).ok, true);
  assert.deepEqual([today('bob')[0].sent, office.balances().get('bob')!.coins], [['bob'], before.coins], 'handed in is not checked');
  const [hand] = read('alice').tasks.waiting;
  assert.deepEqual({ ...hand, id: 0, at: 0 }, { id: 0, task: t.id, title: t.title, icon: '📖', stars: 2, person: 'bob', at: 0, text: 'About dolphins' });
  assert.equal((await act('alice', 'check_task', { hand: hand.id, done: true })).ok, true);
  assert.equal((await act('alice', 'check_task', { hand: hand.id, done: true })).no, 'invalid', 'a second tap pays nothing');
  const bob = office.balances().get('bob')!;
  assert.deepEqual([bob.xp - before.xp, bob.coins - before.coins], [2, 2]);
  const f = read('bob');
  assert.deepEqual(f.scores.bob.stars, { today: 2, week: 2, streak: 1, total: 2 });
  assert.deepEqual(f.team.stars, { today: 2, week: 2 });
  assert.deepEqual(f.tasks.today[0].checked, ['bob']);
  const e = f.events.at(-1);
  assert.deepEqual([e.kind, e.actor, e.score], ['task_done', 'bob', { person: 'bob', xp: 2, rule: 'task_done' }]);
  assert.deepEqual(read('alice').tasks.waiting, []);
  // the office scores the same events again and again: never twice
  office.rescore();
  assert.equal(office.balances().get('bob')!.xp, bob.xp);
  assert.equal((await act('bob', 'send_task', { task: t.id })).no, 'invalid', 'a checked task stays checked');
});

test('a child sees their own part only; the teacher sees every child', async () => {
  const { act, read, today } = setup();
  await act('alice', 'set_task', { title: 'Draw your favourite animal' });
  const [{ id }] = today('bob');
  await act('bob', 'send_task', { task: id, text: 'A secret for my teacher' });
  await act('alice', 'check_task', { hand: read('alice').tasks.waiting[0].id, done: true });
  await act('carol', 'send_task', { task: id });
  const [carol, teacher, guest] = [read('carol'), read('alice'), read(null, false)];
  assert.deepEqual([carol.tasks.today[0].checked, carol.tasks.today[0].sent, carol.tasks.waiting], [[], ['carol'], undefined]);
  assert.deepEqual([carol.scores.bob.stars, carol.scores.carol.stars.total], [undefined, 0]);
  assert.deepEqual([teacher.tasks.today[0].checked, teacher.tasks.today[0].sent, teacher.tasks.waiting.length], [['bob'], ['carol'], 1]);
  assert.deepEqual([teacher.scores.bob.stars.total, teacher.scores.alice.stars], [1, undefined]);
  assert.ok(!JSON.stringify(carol).includes('A secret for my teacher') && !JSON.stringify(guest).includes('A secret for my teacher'));
  assert.deepEqual([guest.tasks.today[0].checked, guest.tasks.today[0].sent, guest.tasks.waiting], [[], [], undefined]);
  // the class's tank: what I gave, and the rest in one number
  assert.deepEqual([carol.flight.by.bob, teacher.flight.by.bob > 0], [undefined, true]);
  assert.equal(carol.flight.fuel, (carol.flight.by.carol || 0) + (carol.flight.others || 0));
});

test('one more try: no star, no loss, and it can be handed in again', async () => {
  const { office, act, read, today } = setup();
  await act('alice', 'set_task', { title: 'Practise your spelling', stars: 3 });
  const [{ id }] = today('bob'), before = office.balances().get('bob')!;
  await act('bob', 'send_task', { task: id });
  await act('alice', 'check_task', { hand: read('alice').tasks.waiting[0].id, done: false });
  assert.deepEqual([today('bob')[0].again, today('bob')[0].sent, read('alice').tasks.waiting], [['bob'], [], []]);
  assert.deepEqual(office.balances().get('bob')!.xp, before.xp);
  assert.equal((await act('bob', 'send_task', { task: id })).ok, true);
  assert.equal(today('bob')[0].again, undefined);
  // taken back, and nothing left to take back
  assert.equal((await act('bob', 'send_task', { task: id, done: false })).ok, true);
  assert.equal((await act('bob', 'send_task', { task: id, done: false })).no, 'invalid');
  assert.deepEqual(read('alice').tasks.waiting, []);
});

test('who may do what: the teacher sets, changes and checks, a child hands in, and nobody else', async () => {
  const { act, read, today } = setup();
  assert.equal((await act('bob', 'set_task', { title: 'No homework' })).no, 'forbidden');
  await act('alice', 'set_task', { title: 'Read' });
  const [{ id }] = today('alice');
  assert.equal((await act('alice', 'send_task', { task: id })).no, 'forbidden');
  await act('bob', 'send_task', { task: id });
  const hand = read('alice').tasks.waiting[0].id;
  assert.equal((await act('bob', 'check_task', { hand, done: true })).no, 'forbidden', 'nobody checks their own work');
  assert.equal((await act('carol', 'remove_task', { task: id })).no, 'forbidden');
  const can = (p: string): string[] => read(p).viewer.can.filter((x: string) => x.endsWith('_task') || x === 'launch').sort();
  assert.deepEqual([can('alice'), can('bob')], [['check_task', 'launch', 'remove_task', 'set_task'], ['send_task']]);
  assert.equal((await act('bob', 'launch')).no, 'forbidden', 'the teacher rings the bell');
  // changed: it stays the same task, and what was handed in stays too
  assert.equal((await act('alice', 'set_task', { task: id, title: 'Read a book', stars: 2 })).ok, true);
  assert.deepEqual([today('bob').length, today('bob')[0].title, today('bob')[0].stars, today('bob')[0].sent], [1, 'Read a book', 2, ['bob']]);
  assert.equal((await act('alice', 'remove_task', { task: id })).ok, true);
  assert.deepEqual([today('bob'), read('alice').tasks.waiting], [[], []]);
  assert.equal((await act('alice', 'check_task', { hand, done: true })).no, 'not_found');
  // titles and icons that are none, and a full day
  assert.equal((await act('alice', 'set_task', { title: '  ' })).ok, false);
  await act('alice', 'set_task', { title: 'Only words here', icon: 'abc' });
  assert.equal(today('bob')[0].icon, undefined);
  for (let i = 1; i < TASK_LIMITS.a_day; i++) assert.equal((await act('alice', 'set_task', { title: `Task ${i}` })).ok, true);
  assert.equal((await act('alice', 'set_task', { title: 'One too many' })).no, 'invalid');
});

test('a task that repeats is new every day; a late check counts for the day it was done; a day off ends no row', async () => {
  const { act, read, today, next } = setup();   // Wednesday
  await act('alice', 'set_task', { title: 'Read', repeat: 'daily' });
  await act('alice', 'set_task', { title: 'Pack your bag', repeat: 'school_days' });
  await act('alice', 'set_task', { title: 'Bring a leaf' });
  const id = (title: string): string => today('bob').find((t: any) => t.title === title).id;
  const did = async (title: string) => { await act('bob', 'send_task', { task: id(title) }); };
  const checked = async () => { for (const w of read('alice').tasks.waiting) assert.equal((await act('alice', 'check_task', { hand: w.id, done: true })).ok, true); };
  await did('Read'); await did('Bring a leaf'); await checked();
  await act('bob', 'send_task', { task: id('Pack your bag') });
  next(1);   // Thursday: the bag of Wednesday still waits for the teacher
  assert.deepEqual(today('bob').map((t: any) => [t.title, t.checked, t.sent]), [['Read', [], []], ['Pack your bag', [], []]], 'the leaf is done with');
  assert.equal(today('alice').length, 3, 'the teacher still sees the leaf: carol has not brought one');
  assert.equal(read('alice').tasks.waiting[0].title, 'Pack your bag');
  await checked();
  assert.deepEqual(read('bob').scores.bob.stars, { today: 0, week: 3, streak: 1, total: 3 });
  await did('Read'); await checked();
  next(1); await did('Read'); await checked();   // Friday
  next(1); assert.deepEqual(today('bob').map((t: any) => t.title), ['Read'], 'no bag on a Saturday');
  next(2);   // Monday: nobody did anything at the weekend
  await did('Read'); await checked();
  assert.deepEqual(read('bob').scores.bob.stars, { today: 1, week: 6, streak: 4, total: 6 });
  next(2);   // Wednesday: Tuesday, a school day, had none
  assert.equal(read('bob').scores.bob.stars.streak, 0);
});

test('a new day reaches the people who are there, and an office or a club has no tasks', async () => {
  const { office, act, next, viewer } = setup();
  await act('alice', 'set_task', { title: 'Read', repeat: 'daily' });
  office.tick();
  const cursor = office.cursor();
  next(1);
  const d = delta({ office, viewer: viewer('bob'), base: 'http://localhost', now: office.now() }, cursor) as any;
  assert.equal(d.replace.tasks.date, '2026-12-03');
  for (const theme of ['office', 'padel']) {
    const o = testOffice({ office: { theme }, sources: [] }).office;
    const f = snapshot({ office: o, viewer: { person: 'alice', member: true, admin: true }, base: 'http://localhost', now: o.now() }) as any;
    assert.deepEqual([f.tasks, f.team.stars, f.office.features.tasks, f.viewer.can.includes('set_task')], [undefined, undefined, false, false]);
    const r = await new Actions(o).apply({ person: 'alice', member: true, admin: true }, { spec: 'agent-office-feed/0.1', type: 'set_task', id: 'class-action-x1', title: 'Read' });
    assert.equal(r.error?.code, 'forbidden');
  }
});

test('waiting costs nobody a point in a class, and old hands and stars do not pile up', async () => {
  const { office, act, next, read, today } = setup();
  assert.deepEqual([office.cfg.rules.waits.per_hour, office.cfg.rules.waits.cap], [0, 0]);
  await act('alice', 'set_task', { title: 'Read', repeat: 'daily' });
  for (let i = 0; i < 80; i++) {
    await act('bob', 'send_task', { task: today('bob')[0].id });
    await act('alice', 'check_task', { hand: read('alice').tasks.waiting[0].id, done: true });
    next(1);
  }
  const kept = office.store.kv<any>('school:tasks', null), stars = office.store.kv<any>(starsKey('bob'), null);
  assert.ok(Object.keys(kept.hands).length <= 16, 'two weeks of days');
  assert.ok(Object.keys(stars.days).length <= 72);
  assert.equal(stars.total, 80);
});

test('Globe Day: the class fills its jar, the teacher rings, and no child misses it', async () => {
  const { office, clock, act, read } = setup();
  await act('alice', 'set_task', { title: 'Read', stars: 3 });
  assert.deepEqual([(await act('alice', 'launch')).error?.message, read('bob').flight.fuel], ['The star jar is not full yet: 0 of 40.', 0]);
  // checked tasks fill it. The rest comes as the office's own ledger lines here: forty stars are many days
  await act('bob', 'send_task', { task: read('bob').tasks.today[0].id });
  await act('alice', 'check_task', { hand: read('alice').tasks.waiting[0].id, done: true });
  assert.equal(read('bob').flight.fuel, 3);
  office.store.appendLedger({ id: 'more', person: 'carol', at: new Date(office.now()).toISOString(), rule: 'task_done', kind: 'earn', xp: 37, coins: 37 });
  office.changed(['scores']);
  assert.equal(read('bob').flight.ready, true);
  const before = ['bob', 'carol', 'alice'].map((p) => office.balances().get(p)!.coins);
  assert.equal((await act('alice', 'launch')).ok, true);
  assert.equal(read('bob').flight.next.by, 'alice');
  clock.add(13_000);
  office.tick();
  const f = read('bob');
  assert.deepEqual([f.flight.number, f.flight.fuel, f.flight.flown[0].crew_count, [...f.flight.flown[0].crew].sort()], [2, 0, 3, ['alice', 'bob', 'carol']], 'nobody had the page open, and all were there');
  assert.deepEqual(['bob', 'carol', 'alice'].map((p, i) => office.balances().get(p)!.coins - before[i]), [5, 5, 5]);
  const e = f.events.filter((x: any) => x.kind === 'launched');
  assert.deepEqual([e.length, e[0].text, e[0].subject.title], [1, 'Globe Day 1: the whole class floats', 'Globe Day 1']);
});
