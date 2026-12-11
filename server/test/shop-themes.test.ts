// A world's shop: the catalogue a world sells comes from its theme (spec/docs/packs.md "Themes"). The office keeps its
// shop as it was; a soccer or padel world lists its sport's items plus the ones for every world (wear, pets), with
// its own tabs first, and refuses the rest. Trophies go on the trophy shelf (place shelf).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice, specErrors } from './helpers.ts';
import { ConfigError } from '../src/config.ts';
import { Actions } from '../src/actions.ts';
import { snapshot } from '../src/feed.ts';
import { catalogForTheme, forTheme, themeProblems } from '../src/shop-themes.ts';
import type { Catalog } from '../src/config.ts';

const SPEC = 'agent-office-feed/0.1';
let n = 0;
const rid = () => `theme-action-${String(++n).padStart(6, '0')}`;

function world(theme: unknown) {
  const t = testOffice({
    office: theme === undefined ? {} : { theme },
    opening: { at: '2026-12-01T00:00:00Z', balances: { alice: { xp: 1300, gifts: 4000 }, bob: { xp: 200, gifts: 300 } } },
  });
  const A = new Actions(t.office);
  const go = async (p: string, body: Record<string, unknown>) => {
    const r = await A.apply({ person: p, member: true, admin: false }, { spec: SPEC, id: rid(), ...body } as never);
    assert.deepEqual(specErrors('actions', r), []);
    return r;
  };
  const feed = () => {
    const f = snapshot({ office: t.office, viewer: { person: 'alice', member: true, admin: false }, base: 'http://localhost', now: t.office.now() }) as Record<string, any>;
    assert.deepEqual(specErrors('feed', f), []);
    return f;
  };
  return { ...t, go, feed };
}

const ids = (f: Record<string, any>) => (f.shop.catalog as Array<{ id: string }>).map((i) => i.id);
const tabsWithItems = (f: Record<string, any>) => {
  const used = new Set((f.shop.catalog as Array<{ tab: string }>).map((i) => i.tab));
  return (f.shop.tabs as Array<{ id: string }>).map((t) => t.id).filter((id) => used.has(id));
};

test('forTheme: no themes is every world; a list is those worlds only', () => {
  assert.equal(forTheme({}, 'soccer'), true);
  assert.equal(forTheme({ themes: [] }, 'padel'), true);
  assert.equal(forTheme({ themes: ['soccer', 'padel'] }, 'padel'), true);
  assert.equal(forTheme({ themes: ['office'] }, 'soccer'), false);
});

test('catalogForTheme keeps the theme\'s items, upgrades and cards, and puts its tabs first in catalogue order', () => {
  const cat = {
    tabs: [{ id: 'wear', name: 'Wear' }, { id: 'desk', name: 'Desk' }, { id: 'racket', name: 'Rackets', themes: ['padel'] }, { id: 'kit', name: 'Kit', themes: ['soccer', 'padel'] }],
    items: [{ id: 'cap', tab: 'wear' }, { id: 'duck', tab: 'desk', themes: ['office'] }, { id: 'rk', tab: 'racket', themes: ['office', 'padel'] }, { id: 'boots', tab: 'kit', themes: ['soccer'] }],
    upgrades: [{ id: 'lounge', themes: ['office'] }, { id: 'stand' }],
    collectibles: { room_for_cards: 3, cards: [{ id: 'c1', themes: ['office'] }, { id: 'c2' }] },
  } as unknown as Catalog;
  const soccer = catalogForTheme(cat, 'soccer'), padel = catalogForTheme(cat, 'padel'), office = catalogForTheme(cat, 'office');
  assert.deepEqual(soccer.items.map((i) => i.id), ['cap', 'boots']);
  assert.deepEqual(padel.items.map((i) => i.id), ['cap', 'rk']);
  assert.deepEqual(office.items.map((i) => i.id), ['cap', 'duck', 'rk']);
  assert.deepEqual(soccer.tabs.map((t) => t.id), ['kit', 'wear', 'desk', 'racket']);
  assert.deepEqual(padel.tabs.map((t) => t.id), ['racket', 'kit', 'wear', 'desk']);
  assert.deepEqual(office.tabs.map((t) => t.id), ['wear', 'desk', 'racket', 'kit'], 'no tab names the office: its order stays');
  assert.deepEqual(soccer.upgrades.map((u) => u.id), ['stand']);
  assert.deepEqual(soccer.collectibles.cards.map((c) => c.id), ['c2']);
  assert.equal(soccer.collectibles.room_for_cards, 3, 'the rest of the catalogue stays');
  assert.equal(cat.items.length, 4, 'the catalogue it came from is not changed');
});

test('an office sells what it sold before worlds: the same tabs in the same order, no sport gear but its rackets', () => {
  const { feed } = world(undefined);
  const f = feed(), got = ids(f);
  for (const id of ['cap', 'rubber-duck', 'big-desk', 'turtle', 'smack-pan', 'rk-basic', 'rk-golden']) assert.ok(got.includes(id), id);
  for (const id of ['shirt-classic', 'boots-gold', 'court-shoes', 'scarf-stripes', 'club-cup', 'medal-gold', 'move-backflip', 'headband']) assert.ok(!got.includes(id), id);
  assert.deepEqual(tabsWithItems(f), ['wear', 'desk', 'furniture', 'pets', 'smack', 'racket']);
  assert.equal(f.shop.upgrades.length, 9);
  assert.equal(f.collectibles.cards.length, 18);
  assert.equal(f.office.theme, undefined, 'no look in the config: none in the feed');
});

test('a soccer world: kit, fan gear, trophies and moves first, then wear and pets; nothing of the office', async () => {
  const { go, feed, office } = world('soccer');
  const f = feed(), got = ids(f);
  assert.deepEqual(tabsWithItems(f), ['kit', 'fans', 'trophies', 'moves', 'wear', 'pets']);
  for (const id of ['shirt-classic', 'shirt-keeper', 'boots-gold', 'keeper-gloves', 'headband', 'wristbands', 'scarf-stripes', 'flag-pole', 'match-ball', 'club-cup', 'medal-bronze', 'move-knee-slide', 'cap', 'wings', 'galaxy', 'corgi']) assert.ok(got.includes(id), id);
  for (const id of ['rubber-duck', 'big-desk', 'smack-keyboard', 'rk-basic', 'court-shoes', 'padel-trophy', 'sport-shades']) assert.ok(!got.includes(id), id);
  assert.deepEqual(f.shop.upgrades, [], 'no office upgrades');
  assert.deepEqual(f.collectibles.cards, [], 'no office cards');
  const shirt = (f.shop.catalog as Array<Record<string, unknown>>).find((i) => i.id === 'shirt-classic')!;
  assert.deepEqual(shirt.themes, ['soccer']);
  assert.equal(shirt.slot, 'shirt');
  assert.equal(shirt.item, 'default:shirt-classic');
  assert.equal(f.shop.desk.shelf_spots, 3);
  // what is not for sale here is not found; the world's items sell, and are worn and shown as usual
  assert.equal((await go('bob', { type: 'buy', item: 'rubber-duck' })).error?.code, 'not_found');
  assert.equal((await go('bob', { type: 'buy', item: 'court-shoes' })).error?.code, 'not_found');
  assert.equal((await go('bob', { type: 'buy', item: 'shirt-classic' })).ok, true);
  assert.equal((await go('bob', { type: 'wear', item: 'shirt-classic' })).ok, true);
  assert.equal((await go('bob', { type: 'buy', item: 'move-knee-slide' })).ok, true);
  assert.equal((await go('bob', { type: 'wear', item: 'move-knee-slide', slot: 'celebration' })).ok, true);
  assert.deepEqual(feed().shop.inventory.bob.worn, { shirt: 'shirt-classic', celebration: 'move-knee-slide' });
  assert.equal(office.balances().get('bob')!.spent, 30 + 45);
});

test('a soccer world\'s trophy shelf: shelf_spots trophies each, then full', async () => {
  const { go, feed } = world('soccer');
  for (const id of ['match-ball', 'medal-bronze', 'medal-silver', 'medal-gold']) assert.equal((await go('alice', { type: 'buy', item: id })).ok, true, id);
  for (const id of ['match-ball', 'medal-bronze', 'medal-silver']) assert.equal((await go('alice', { type: 'show', item: id })).ok, true, id);
  const full = await go('alice', { type: 'show', item: 'medal-gold' });
  assert.equal(full.error?.code, 'invalid');
  assert.match(String(full.error?.message), /trophy shelf is full/);
  assert.equal((await go('alice', { type: 'hide', item: 'medal-bronze' })).ok, true);
  assert.equal((await go('alice', { type: 'show', item: 'medal-gold' })).ok, true);
  assert.deepEqual([...feed().shop.inventory.alice.shown].sort(), ['match-ball', 'medal-gold', 'medal-silver']);
  assert.equal((await go('alice', { type: 'show', item: 'shirt-classic' })).error?.code, 'invalid', 'a shirt is worn, not shown');
});

test('a padel world: rackets, kit, trophies and moves first; the object form with kind keeps the look', async () => {
  const { go, feed } = world({ kind: 'padel', sign_text: 'Padel Club', accent: '#2e6fd8' });
  const f = feed(), got = ids(f);
  assert.deepEqual(tabsWithItems(f), ['racket', 'kit', 'trophies', 'moves', 'wear', 'pets']);
  for (const id of ['rk-basic', 'rk-golden', 'court-shoes', 'court-shoes-pro', 'sport-shades', 'padel-bag', 'tour-bag', 'headband', 'wristbands', 'padel-trophy', 'medal-gold', 'move-airplane', 'move-backflip', 'cap', 'turtle']) assert.ok(got.includes(id), id);
  for (const id of ['shirt-classic', 'boots-classic', 'keeper-gloves', 'scarf-stripes', 'club-cup', 'move-knee-slide', 'rubber-duck']) assert.ok(!got.includes(id), id);
  assert.deepEqual(f.office.theme, { sign_text: 'Padel Club', accent: '#2e6fd8' }, 'the look without kind');
  assert.equal((await go('bob', { type: 'buy', item: 'rk-soft' })).ok, true);
  assert.equal((await go('bob', { type: 'buy', item: 'shirt-classic' })).error?.code, 'not_found');
});

test('focus rooms are the office\'s: a sport world lists none, and rent_room answers not_found and takes no coins', async () => {
  const office = world('office');
  assert.deepEqual((office.feed().rooms as Array<{ id: string }>).map((r) => r.id), ['focus-1', 'focus-2', 'focus-3']);
  assert.equal((await office.go('alice', { type: 'rent_room', room: 'focus-1', days: 1 })).ok, true, 'the office rents as before');
  for (const theme of ['soccer', { kind: 'padel' }]) {
    const { go, feed, office: o } = world(theme);
    assert.deepEqual(feed().rooms ?? [], [], 'no rooms in the feed');
    for (const room of ['focus-1', 'any']) {
      const r = await go('alice', { type: 'rent_room', room, days: 1 });
      assert.equal(r.error?.code, 'not_found', `rent ${room}`);
    }
    assert.equal(o.balances().get('alice')!.spent, 0, 'no coins taken');
  }
});

test('a catalogue\'s themes must be a list of known worlds: a word alone or a misspelt world does not load', () => {
  assert.deepEqual(themeProblems({ items: [{ id: 'ok', themes: ['soccer', 'padel'] }, { id: 'all' }] } as unknown as Catalog), []);
  assert.deepEqual(themeProblems({
    items: [{ id: 'a', themes: 'soccer' }, { id: 'b', themes: ['padl'] }, { id: 'c', themes: [] }],
    upgrades: [{ id: 'u', themes: 'office' }], tabs: [{ id: 't', themes: ['Soccer'] }], collectibles: { cards: [{ id: 'k', themes: 3 }] },
  } as unknown as Catalog).map((p) => p.split(':')[1].trim()), ['item a', 'item b', 'item c', 'upgrade u', 'tab t', 'card k']);
  // in office.yaml: the schema refuses an item's; the catalogue check refuses the rest (here an upgrade)
  assert.throws(() => testOffice({ shop: { items: [{ id: 'boots-classic', themes: 'soccer' }] } }), (e: unknown) => e instanceof ConfigError && /themes/.test(String(e)));
  assert.throws(() => testOffice({ shop: { items: [{ id: 'boots-classic', themes: ['padl'] }] } }), (e: unknown) => e instanceof ConfigError && /themes/.test(String(e)));
  assert.throws(() => testOffice({ shop: { upgrades: [{ id: 'stand', goal: 100, themes: ['footbal'] }] } }), (e: unknown) => e instanceof ConfigError && /upgrade stand: themes must be a list of office, soccer, padel/.test(String(e)));
});

test('an app from before the trophy shelf offers "Use it" for a trophy: the wear does nothing, and does not fail', async () => {
  const { go, feed } = world('soccer');
  assert.equal((await go('alice', { type: 'buy', item: 'club-cup' })).ok, true);
  const r = await go('alice', { type: 'wear', item: 'club-cup', slot: 'shelf' });
  assert.equal(r.ok, true);
  assert.equal(feed().shop.inventory.alice.worn, undefined, 'nothing worn');
  assert.equal((await go('alice', { type: 'wear', item: 'match-ball' })).ok, true, 'one not bought: nothing to do either');
  assert.equal((await go('alice', { type: 'wear', item: 'rubber-duck' })).error?.code, 'not_found', 'not sold here');
});
