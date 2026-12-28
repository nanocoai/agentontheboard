// Classroom surprise packs. A paid pack stays sealed until the owner opens it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice, specErrors } from './helpers.ts';
import { Actions } from '../src/actions.ts';
import { snapshot } from '../src/feed.ts';

function setup(theme = 'school', shop = true) {
  const h = testOffice({
    office: { theme, features: { shop } },
    opening: { at: '2026-12-01T00:00:00Z', balances: { alice: { xp: 140 }, bob: { xp: 5 }, carol: { xp: 3 } } },
  });
  const { office } = h;
  const a = new Actions(office);
  const viewer = (person: string, member = true) => ({ person, member, admin: false });
  let n = 0;
  const send = (type: string, pack: number, person = 'alice', id = 'squishy-action-' + (++n), member = true) =>
    a.apply(viewer(person, member), { spec: 'agent-office-feed/0.1', type, id, pack });
  const read = (person = 'alice', member = true) => {
    const data = snapshot({ office, viewer: viewer(person, member), base: 'http://localhost', now: office.now() }) as Record<string, any>;
    assert.deepEqual(specErrors('feed', data), []);
    return data;
  };
  return { ...h, send, read };
}

test('sealed packs cost once, opening is free, and reconnecting preserves the surprise', async () => {
  const { office, read, send } = setup();
  const initial = read().shop.squishies;
  assert.deepEqual(initial, { price: 5, size: 24, sealed: false, owned: [] });
  assert.ok(read().viewer.can.includes('buy_squishy'));
  assert.ok(read().viewer.can.includes('open_squishy'));
  assert.equal((await send('open_squishy', 1)).ok, false);
  assert.equal((await send('buy_squishy', 2)).ok, false);
  const buy = await send('buy_squishy', 1, 'alice', 'test-purchase-0001');
  assert.equal(buy.ok, true);
  assert.equal(buy.coins, 135);
  assert.equal((await send('buy_squishy', 1, 'alice', 'test-purchase-0001')).duplicate, true);
  assert.equal((await send('buy_squishy', 1)).ok, false);
  assert.equal((await send('buy_squishy', 2)).ok, false);
  assert.deepEqual(read().shop.squishies, { ...initial, sealed: true });
  assert.deepEqual(read('bob').shop.squishies, initial);
  assert.equal((await send('open_squishy', 1, 'bob')).ok, false);
  assert.equal((await send('open_squishy', 2)).ok, false);
  const opened = await send('open_squishy', 1, 'alice', 'test-open-0001');
  assert.equal(opened.ok, true);
  assert.equal((await send('open_squishy', 1, 'alice', 'test-open-0001')).duplicate, true);
  assert.equal((await send('open_squishy', 1)).ok, false);
  const now = read();
  assert.equal(now.shop.squishies.owned.length, 1);
  assert.equal(now.shop.squishies.sealed, false);
  assert.deepEqual(read('bob').shop.squishies, initial);
  assert.equal(office.balances().get('alice')?.xp, 140);
  assert.equal(office.balances().get('alice')?.coins, 135);
  assert.equal((await send('buy_squishy', 1)).ok, false, 'a late tap cannot buy the following pack');
  assert.equal((await send('buy_squishy', 2)).ok, true);
  assert.equal((await send('open_squishy', 1)).ok, false, 'an old open cannot unseal a new pack');
  assert.equal(read().shop.squishies.sealed, true);
});

test('the last coin is allowed, no debt, and every prize is unique until all 24 are collected', async () => {
  const { office, read, send } = setup();
  assert.equal((await send('buy_squishy', 1, 'carol')).error?.code, 'not_enough_coins');
  assert.equal(read('carol').shop.squishies.sealed, false);
  const race = await Promise.all([send('buy_squishy', 1, 'bob'), send('buy_squishy', 1, 'bob')]);
  assert.equal(race.filter(r => r.ok).length, 1);
  assert.equal((await send('open_squishy', 1, 'bob')).ok, true);
  assert.equal(office.balances().get('bob')?.coins, 0);
  for (let i = 1; i <= 24; ++i) {
    assert.equal((await send('buy_squishy', i)).ok, true);
    assert.equal((await send('open_squishy', i)).ok, true);
  }
  assert.equal((await send('buy_squishy', 25)).ok, false);
  assert.equal(office.balances().get('alice')?.coins, 20);
  assert.deepEqual(read().shop.squishies.owned.sort((a: number, b: number) => a - b), Array.from({ length: 24 }, (_, i) => i));
});

test('only classroom members with a shop have a personal shelf', async () => {
  for (const [theme, shop, person, member] of [
    ['office', true, 'alice', true], ['padel', true, 'alice', true], ['soccer', true, 'alice', true],
    ['school', false, 'alice', true], ['school', true, 'alice-bot', true], ['school', true, 'alice', false],
  ] as const) {
    const { read, send } = setup(theme, shop);
    const before = read(person, member);
    assert.equal(before.shop?.squishies, undefined);
    for (const type of ['buy_squishy', 'open_squishy']) {
      assert.ok(!before.viewer.can.includes(type));
      assert.equal((await send(type, 1, person, undefined, member)).ok, false);
    }
  }
});
