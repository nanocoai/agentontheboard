// The desk of an AI agent (src/agent-desks.ts): its owner buys for it, gives it things and takes them back. The owner pays, once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice, specErrors, BASE_CONFIG } from './helpers.ts';
import { Actions } from '../src/actions.ts';
import { snapshot } from '../src/feed.ts';
import { hasHistory } from '../src/person-history.ts';
import { loadConfig } from '../src/config.ts';
import { Office } from '../src/office.ts';

const SPEC = 'agent-office-feed/0.1';
let n = 0;
const rid = () => `desk-${String(++n).padStart(6, '0')}`;
const BOTS = [
  { id: 'beep', kind: 'agent', name: 'Beep', owner: 'alice', avatar: { cast: 'default:bot-mint' } },
  { id: 'bob-bot', kind: 'agent', name: 'Rusty', owner: 'bob' },
  { id: 'carol-bot', kind: 'agent', name: 'Tiny', owner: 'carol' },
];
const MONEY = { alice: { xp: 1300, gifts: 4000 }, bob: { xp: 200, gifts: 100 }, carol: { xp: 10 } };
function setup(over: Record<string, unknown> = {}, bots = BOTS) {
  const t = testOffice({ opening: { at: '2026-12-01T00:00:00Z', balances: MONEY }, ...over });
  t.office.saveOverrides({ ...t.office.overrides(), people: bots as never });
  const A = new Actions(t.office), as = (person: string) => ({ person, member: true, admin: false });
  const send = async (p: string, body: Record<string, unknown>) => {
    const r = await A.apply(as(p), { spec: SPEC, id: rid(), ...body } as never);
    assert.deepEqual(specErrors('actions', r), []);
    return r;
  };
  const ok = async (p: string, body: Record<string, unknown>) => { const r = await send(p, body); assert.equal(r.ok, true, `${JSON.stringify(body)}: ${r.error?.message}`); return r; };
  const no = async (p: string, body: Record<string, unknown>) => { const r = await send(p, body); assert.equal(r.ok, false, JSON.stringify(body)); return [r.error!.code, r.error!.message!.replace(/[\u2066-\u2069\u200e\u200f]/g, '')]; };
  const feed = (p = 'alice') => { const f = snapshot({ office: t.office, viewer: as(p), base: 'http://localhost', now: t.office.now() }) as any; assert.deepEqual(specErrors('feed', f), []); return f; };
  const has = (p: string) => feed().shop.inventory[p] ?? {};
  const coins = (p = 'alice') => t.office.balances().get(p)!.coins;
  /** Who has this thing: never two, never nobody. */
  const who = (item: string) => t.office.store.all('SELECT person FROM inventory WHERE item = ? ORDER BY person', item).map((r) => r.person);
  return { ...t, A, as, send, ok, no, feed, has, coins, who };
}

test('a thing for the desk of my agent: I pay, it is the agent\'s, and it stands there at once', async () => {
  const { ok, has, coins, office, feed } = setup(), before = coins();
  const lamp = await ok('alice', { type: 'buy', item: 'lava-lamp', for: 'beep' });
  assert.equal(lamp.coins, before - 20, 'the same price');
  assert.deepEqual(has('beep'), { owned: ['lava-lamp'], shown: ['lava-lamp'] });
  assert.deepEqual(has('alice'), {}, 'it is not mine');
  await ok('alice', { type: 'buy', item: 'big-desk', for: 'beep' });
  assert.deepEqual(has('beep').worn, { deskset: 'big-desk' });
  assert.deepEqual(feed().people.find((p: any) => p.id === 'beep').avatar.worn, { deskset: 'big-desk' }, 'everybody sees it');
  await ok('alice', { type: 'buy', item: 'standing-desk', for: 'beep' });
  assert.deepEqual(has('beep').worn, { deskset: 'standing-desk' }, 'the new desk is the one it works at');
  assert.equal(coins(), before - 20 - 90 - 180);
  // one of my own as well: that is a second one, and paid for
  await ok('alice', { type: 'buy', item: 'lava-lamp' });
  assert.equal(coins(), before - 20 - 90 - 180 - 20);
  assert.deepEqual([has('alice').owned, has('beep').owned], [['lava-lamp'], ['lava-lamp', 'big-desk', 'standing-desk']]);
  const b = office.balances().get('alice')!, plain = (s?: string) => s?.replace(/[\u2066-\u2069]/g, '');
  assert.deepEqual(b.history.filter((h) => h.rule === 'buy').map((h) => `${plain(h.text)} ${h.coins}`).sort(), ['Bought Big desk for Beep -90', 'Bought Lava lamp -20', 'Bought Lava lamp for Beep -20', 'Bought Standing desk for Beep -180']);
  assert.equal(b.xp, 1300, 'spending never lowers XP');
  assert.equal(office.balances().has('beep'), false, 'an agent has no coins');
  // the office hears of it: who bought it, and for whom
  const e = feed().events.find((x: any) => x.kind === 'purchase' && x.subject.ref === 'big-desk');
  assert.deepEqual([plain(e.text), e.actor, e.targets, e.subject.title], ['Alice bought Big desk for Beep', 'alice', ['beep'], 'Big desk']);
});

test('nothing for others, nothing that is not for a desk, and nothing is paid for a full one', async () => {
  const { no, ok, coins, who, send, A, as } = setup(), before = coins();
  const buy = (item: string, to: string) => ({ type: 'buy', item, for: to });
  assert.deepEqual(await no('alice', buy('lava-lamp', 'bob-bot')), ['forbidden', 'You build your own desk and those of your agents, not Rusty\'s.']);
  assert.deepEqual(await no('alice', buy('lava-lamp', 'bob')), ['forbidden', 'You build your own desk and those of your agents, not Bob\'s.']);
  assert.equal((await no('alice', buy('lava-lamp', 'nobody')))[0], 'not_found');
  assert.deepEqual(await no('alice', buy('cap', 'beep')), ['invalid', 'An agent only needs things for its desk.']);
  assert.equal((await no('alice', buy('lava-lamp', '')))[0], 'invalid', 'not a name at all');
  // my level and my coins count
  assert.deepEqual(await no('carol', buy('big-desk', 'carol-bot')), ['level_too_low', 'You need level 2.']);
  assert.deepEqual(await no('carol', buy('lava-lamp', 'carol-bot')), ['not_enough_coins', 'You need 20 coins.']);
  for (const item of ['lava-lamp', 'book-stack', 'pizza']) await ok('alice', buy(item, 'beep'));
  assert.deepEqual(await no('alice', buy('lava-lamp', 'beep')), ['already_owned', 'Beep already has this.']);
  assert.deepEqual(await no('alice', buy('bonsai', 'beep')), ['invalid', 'Beep\'s desk is full.']);
  assert.deepEqual(who('bonsai'), []);
  assert.equal(coins(), before - 20 - 20 - 15);
  for (const item of ['monstera', 'mini-fridge']) await ok('alice', buy(item, 'beep'));
  assert.deepEqual(await no('alice', buy('arcade', 'beep')), ['invalid', 'There is no more floor space at Beep\'s desk.']);
  // for: me is what it was without it
  await ok('alice', buy('cap', 'alice'));
  assert.deepEqual(who('cap'), ['alice']);
  // one request, sent twice: one lamp, paid once
  const req = { spec: SPEC, id: rid(), ...buy('globe', 'carol-bot') } as never, twice = { spec: SPEC, id: rid(), ...buy('big-desk', 'beep') } as never;
  assert.equal((await A.apply(as('alice'), req)).ok, false);
  const was = coins(), one = await A.apply(as('alice'), twice), two = await A.apply(as('alice'), twice);
  assert.deepEqual([one.ok, two.ok, two.duplicate, coins()], [true, true, true, was - 90]);
  // agents watch
  assert.equal((await send('beep', { type: 'give', item: 'lava-lamp', for: 'bob-bot' })).error?.code, 'forbidden');
  assert.equal((await send('beep', { type: 'buy', item: 'globe', for: 'beep' })).error?.code, 'forbidden');
});

test('what stands there: put away, shown again, another chair; an agent moves its own things too', async () => {
  const { ok, no, has } = setup();
  for (const item of ['lava-lamp', 'ball-chair', 'racing-chair']) await ok('alice', { type: 'buy', item, for: 'beep' });
  await ok('alice', { type: 'hide', item: 'lava-lamp', for: 'beep' });
  assert.equal(has('beep').shown, undefined);
  await ok('alice', { type: 'show', item: 'lava-lamp', for: 'beep' });
  assert.deepEqual(has('beep').shown, ['lava-lamp']);
  await ok('alice', { type: 'wear', item: 'ball-chair', for: 'beep' });
  assert.deepEqual(has('beep').worn, { chair: 'ball-chair' });
  await ok('alice', { type: 'unwear', slot: 'chair', for: 'beep' });
  assert.equal(has('beep').worn, undefined);
  assert.deepEqual(await no('alice', { type: 'unwear', slot: 'hat', for: 'beep' }), ['invalid', 'An agent only needs things for its desk.']);
  assert.deepEqual(await no('alice', { type: 'show', item: 'bonsai', for: 'beep' }), ['forbidden', 'Beep does not have this.']);
  assert.deepEqual(await no('alice', { type: 'wear', item: 'throne', for: 'beep' }), ['forbidden', 'Beep does not have this.']);
  for (const type of ['show', 'hide']) assert.equal((await no('bob', { type, item: 'lava-lamp', for: 'beep' }))[0], 'forbidden');
  await ok('beep', { type: 'hide', item: 'lava-lamp' });
  assert.equal(has('beep').shown, undefined);
});

test('give it to my agent, take it back: one thing that moves, and no coin with it', async () => {
  const { ok, no, has, coins, who, send, office } = setup();
  await ok('alice', { type: 'buy', item: 'rubber-duck' });
  await ok('alice', { type: 'show', item: 'rubber-duck' });
  const paid = coins();
  await ok('alice', { type: 'give', item: 'rubber-duck', for: 'beep' });
  assert.deepEqual([who('rubber-duck'), has('beep'), has('alice'), coins()], [['beep'], { owned: ['rubber-duck'], shown: ['rubber-duck'] }, {}, paid]);
  assert.deepEqual(await no('alice', { type: 'give', item: 'rubber-duck', for: 'beep' }), ['forbidden', 'You do not own this item.']);
  assert.equal((await no('bob', { type: 'give', item: 'rubber-duck', for: 'beep', back: true }))[0], 'forbidden');
  // back: mine again, and put away until I show it
  await ok('alice', { type: 'give', item: 'rubber-duck', for: 'beep', back: true });
  assert.deepEqual([who('rubber-duck'), has('beep'), has('alice'), coins()], [['alice'], {}, { owned: ['rubber-duck'] }, paid]);
  assert.equal(office.store.get("SELECT via FROM inventory WHERE item = 'rubber-duck'")!.via, 'shop', 'as it was before');
  assert.deepEqual(await no('alice', { type: 'give', item: 'rubber-duck', for: 'beep', back: true }), ['forbidden', 'Beep does not have this.']);
  // two calls at once: one of them is late, and nothing is there twice or gone
  for (const back of [false, true, false]) {
    const both = await Promise.all([send('alice', { type: 'give', item: 'rubber-duck', for: 'beep', back }), send('alice', { type: 'give', item: 'rubber-duck', for: 'beep', back })]);
    assert.deepEqual([both.filter((r) => r.ok).length, who('rubber-duck'), coins()], [1, [back ? 'alice' : 'beep'], paid]);
  }
  // I buy another one: the first is Beep's, so this one is paid for too, and then neither of us takes the other's
  await ok('alice', { type: 'buy', item: 'rubber-duck' });
  assert.equal(coins(), paid - 15);
  assert.deepEqual(await no('alice', { type: 'give', item: 'rubber-duck', for: 'beep' }), ['already_owned', 'Beep already has this.']);
  assert.deepEqual(await no('alice', { type: 'give', item: 'rubber-duck', for: 'beep', back: true }), ['already_owned', 'You have another one already.']);
  assert.deepEqual(who('rubber-duck'), ['alice', 'beep']);
  // bought for Beep: that one comes back to me as well
  await ok('alice', { type: 'buy', item: 'throne', for: 'beep' });
  const left = coins();
  await ok('alice', { type: 'give', item: 'throne', for: 'beep', back: true });
  assert.deepEqual([who('throne'), has('beep').worn, has('alice').worn, coins()], [['alice'], undefined, undefined, left]);
  assert.equal((await no('alice', { type: 'give', item: 'cap', for: 'beep' }))[0], 'invalid');
  assert.equal((await no('alice', { type: 'give', item: 'throne', for: 'alice' }))[0], 'invalid');
});

test('without the big desk there is less room: what came last is put away, and nobody loses it', async () => {
  const { ok, has } = setup();
  for (const item of ['big-desk', 'pizza', 'lava-lamp', 'book-stack', 'bonsai', 'globe']) await ok('alice', { type: 'buy', item, for: 'beep' });
  assert.equal(has('beep').shown.length, 5);
  await ok('alice', { type: 'give', item: 'big-desk', for: 'beep', back: true });
  assert.deepEqual(has('beep'), { owned: ['pizza', 'lava-lamp', 'book-stack', 'bonsai', 'globe'], shown: ['pizza', 'lava-lamp', 'book-stack'] });
  // the same at my own desk when I give mine away
  for (const item of ['pizza', 'lava-lamp', 'book-stack', 'bonsai']) { await ok('alice', { type: 'buy', item }); await ok('alice', { type: 'show', item }); }
  await ok('alice', { type: 'give', item: 'big-desk', for: 'beep' });
  assert.deepEqual([has('alice').shown, has('alice').owned.length, has('beep').worn], [['pizza', 'lava-lamp', 'book-stack'], 4, { deskset: 'big-desk' }]);
});

test('what an office began with is given once: it does not come again when the office starts', async () => {
  const opening = { at: '2026-12-01T00:00:00Z', balances: { ...MONEY, alice: { ...MONEY.alice, owned: ['rubber-duck', 'big-desk', 'cap'], worn: { deskset: 'big-desk', hat: 'cap' }, shown: ['rubber-duck'] } } };
  const { ok, has, who, coins, office, file, clock } = setup({ opening }), before = coins();
  assert.deepEqual(has('alice'), { owned: ['rubber-duck', 'big-desk', 'cap'], worn: { deskset: 'big-desk', hat: 'cap' }, shown: ['rubber-duck'] });
  for (const item of ['rubber-duck', 'big-desk']) await ok('alice', { type: 'give', item, for: 'beep' });
  const now = () => [who('rubber-duck'), who('big-desk'), has('alice'), has('beep'), coins()], after = [['beep'], ['beep'], { owned: ['cap'], worn: { hat: 'cap' } }, { owned: ['rubber-duck', 'big-desk'], worn: { deskset: 'big-desk' }, shown: ['rubber-duck'] }, before];
  assert.deepEqual(now(), after);
  office.reload();
  assert.deepEqual(now(), after, 'after a change of the settings');
  const again = new Office(loadConfig(file), { clock, store: office.store, dataDir: office.dataDir });
  assert.deepEqual([again.store.all('SELECT person, item FROM inventory ORDER BY item').map((r) => `${r.person} ${r.item}`), again.balances().get('alice')!.coins], [['beep big-desk', 'alice cap', 'beep rubber-duck'], before], 'after a start');
  await ok('alice', { type: 'give', item: 'rubber-duck', for: 'beep', back: true });
  assert.equal(office.store.get("SELECT via FROM inventory WHERE item = 'rubber-duck'")!.via, 'opening');
});

test('an agent that leaves, or gets another owner, leaves its desk behind: everything goes back to whoever paid', async () => {
  for (const reprice of [true, false]) {
    const { ok, no, has, who, coins, office } = setup({ rules: { ...BASE_CONFIG.rules, spend: { reprice } } }), start = coins();
    for (const item of ['lava-lamp', 'big-desk']) await ok('alice', { type: 'buy', item, for: 'beep' });
    for (const item of ['rubber-duck', 'lava-lamp']) await ok('alice', { type: 'buy', item });
    await ok('alice', { type: 'give', item: 'rubber-duck', for: 'beep' });
    const paid = start - 20 - 90 - 15 - 20;
    assert.equal(coins(), paid);
    const people = (l: Record<string, unknown>[]) => office.saveOverrides({ ...office.overrides(), people: l as never });
    // Beep works for Bob now. The lamp is there twice, so one of them is paid back
    people([{ ...BOTS[0], owner: 'bob' }, BOTS[1], BOTS[2]]);
    assert.deepEqual([has('beep'), has('alice').owned.sort(), who('lava-lamp'), coins()], [{}, ['big-desk', 'lava-lamp', 'rubber-duck'], ['alice'], paid + 20]);
    assert.equal(coins('bob'), 300, 'the new owner pays nothing, and gets nothing');
    assert.equal((await no('alice', { type: 'buy', item: 'globe', for: 'beep' }))[0], 'forbidden');
    await ok('bob', { type: 'buy', item: 'globe', for: 'beep' });
    // and then Beep is taken out of the office
    people([BOTS[1], BOTS[2]]);
    assert.deepEqual([who('globe'), has('bob').owned, coins('bob'), coins()], [['bob'], ['globe'], 300 - 35, paid + 20]);
    office.reload();
    assert.deepEqual([who('globe'), who('lava-lamp'), coins('bob'), coins()], [['bob'], ['alice'], 300 - 35, paid + 20], 'once');
  }
});

test('whoever paid for something on an agent\'s desk is known by it: nobody new gets their id', async () => {
  const { ok, office } = setup();
  office.store.run("INSERT INTO inventory (person, item, at, paid, via) VALUES ('beep', 'pizza', '2026-12-02T12:00:00.000Z', 15, '[\"shop\",\"zoe\"]')");
  assert.equal(hasHistory(office, 'zoe'), true);
  office.store.run("DELETE FROM inventory WHERE item = 'pizza'");
  assert.equal(hasHistory(office, 'zoe'), false);
  // what an agent had before there was all this is its own
  office.store.run("INSERT INTO inventory (person, item, at, paid, via) VALUES ('beep', 'pizza', '2026-12-02T12:00:00.000Z', 15, 'opening')");
  const r = await new Actions(office).apply({ person: 'alice', member: true, admin: false }, { spec: SPEC, id: rid(), type: 'give', item: 'pizza', for: 'beep', back: true } as never);
  assert.match(r.error!.message!, /^This is .*Beep.*'s own\.$/);
  await ok('alice', { type: 'hide', item: 'pizza', for: 'beep' });
});

test('only an office has desks of agents, only people build them, and only while the shop is open', () => {
  const can = (over: Record<string, unknown>, person = 'alice') => { const { office } = setup(over); return (snapshot({ office, viewer: { person, member: true, admin: false }, base: 'http://localhost', now: office.now() }) as any).viewer.can.includes('give'); };
  assert.equal(can({}), true);
  assert.equal(can({}, 'beep'), false);
  assert.equal(can({ office: { features: { shop: false } } }), false);
  for (const theme of ['school', 'padel', 'soccer']) assert.equal(can({ office: { theme } }), false, theme);
});

test('in a classroom and in a club nobody buys for an agent, whatever the request says', async () => {
  for (const theme of ['school', 'padel']) {
    const { send, who } = setup({ office: { theme } });
    for (const type of ['buy', 'show', 'wear', 'give']) assert.equal((await send('alice', { type, item: 'cap', for: 'beep' })).error?.code, 'not_found', `${theme} ${type}`);
    assert.equal((await send('alice', { type: 'hide', item: 'cap', for: 'beep' })).error?.code, 'not_found');
    assert.deepEqual(who('cap'), []);
  }
});
