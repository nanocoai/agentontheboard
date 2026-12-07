// SPDX-License-Identifier: Apache-2.0
// The default pack's shop items against the server's catalogue (server/catalog/default.yaml) and the item rules of
// packs/tools/item-kit/check.mjs. No dependencies: node --test packs/tools/test/
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkPack } from '../item-kit/check.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'), PACK = join(ROOT, 'packs', 'default');
const pack = JSON.parse(readFileSync(join(PACK, 'pack.json'), 'utf8')), items = new Map((pack.items || []).map((i) => [i.id, i]));

// The catalogue's one-line entries, `- { id: cap, name: Cap, ..., item: "default:cap" }`, as plain objects (all values
// strings), and the section each is in (tabs, items, upgrades, cards, ...).
function catalogue() {
  const out = []; let section = '';
  for (const line of readFileSync(join(ROOT, 'server', 'catalog', 'default.yaml'), 'utf8').split('\n')) {
    const head = /^\s*([a-z_]+):\s*$/.exec(line); if (head) section = head[1];
    const m = /^\s*- \{ (.*) \}\s*$/.exec(line); if (!m) continue;
    const e = Object.fromEntries([...m[1].matchAll(/(\w+): ("[^"]*"|[^,]+)/g)].map(([, k, v]) => [k, v.trim().replace(/^"|"$/g, '')]));
    out.push({ ...e, section });
  }
  return out;
}
const CAT = catalogue(), SOLD = CAT.filter((e) => typeof e.item === 'string' && e.item.startsWith('default:'));
const idOf = (e) => e.item.slice('default:'.length);

test('the catalogue sells 68 things from the default pack: 41 shop items, 9 office upgrades, 18 cards', () => {
  assert.equal(SOLD.filter((e) => e.section === 'items').length, 41);
  assert.equal(SOLD.filter((e) => e.section === 'upgrades').length, 9);
  assert.equal(SOLD.filter((e) => e.section === 'cards').length, 18);
});

test('every default item the catalogue sells is in pack.json, by the same name, and nothing else is', () => {
  for (const e of SOLD) {
    const it = items.get(idOf(e)); assert.ok(it, `pack.json has no item ${idOf(e)}`);
    assert.equal(it.name, e.name, `${it.id}: name`);
  }
  assert.deepEqual([...items.keys()].sort(), SOLD.map(idOf).sort());
});

test('shop items: the tab, rarity and slot or place the catalogue gives them', () => {
  for (const e of SOLD.filter((x) => x.section === 'items')) {
    const it = items.get(idOf(e));
    assert.equal(it.tab, e.tab, `${it.id}: tab`); assert.equal(it.rarity, e.rarity, `${it.id}: rarity`);
    if (e.slot) assert.equal(it.slot, e.slot, `${it.id}: slot`);
    if (e.place === 'gear') { assert.equal(it.kind, 'desk', `${it.id}: gear is a desk item`); assert.ok(!it.place || it.place === 'desk', `${it.id}: gear stands at the desk`); }
    else if (e.place) assert.equal(it.place, e.place, `${it.id}: place`);
  }
});

test('office upgrades: kind office, in the office tab, and the fixture is the upgrade\'s place name', () => {
  for (const e of SOLD.filter((x) => x.section === 'upgrades')) {
    const it = items.get(idOf(e));
    assert.equal(it.kind, 'office'); assert.equal(it.tab, 'office'); assert.equal(it.fixture, e.id, `${it.id}: fixture`);
  }
  const donor = items.get('upgrade-donor-wall');
  assert.ok(donor.board && donor.board.size && donor.board.lines, 'the donor wall has a board for the donors');
});

test('cards: a collectible with its face, its season and the number the catalogue prints', () => {
  for (const e of SOLD.filter((x) => x.section === 'cards')) {
    const it = items.get(idOf(e));
    assert.equal(it.kind, 'collectible'); assert.equal(it.tab, 'cards');
    assert.equal(it.card, `cards/${it.id}.png`); assert.equal(it.season, Number(e.season), `${it.id}: season`);
    assert.equal(`#${it.stats.number}/${it.stats.of}`, e.number, `${it.id}: number`);
  }
});

test('pets: each names a cast entry of kind pet in the pack', () => {
  const pets = [...items.values()].filter((i) => i.kind === 'pet');
  assert.equal(pets.length, 5);
  for (const it of pets) {
    const c = (pack.cast || []).find((x) => x.id === it.pet);
    assert.ok(c, `${it.id}: no cast entry ${it.pet}`); assert.equal(c.kind, 'pet', `${it.id}: cast ${it.pet} is not a pet`);
    assert.ok(existsSync(join(PACK, c.model)), `${it.id}: ${c.model} is missing`);
  }
});

test('tabs: the shop tabs in order, the catalogue\'s own among them, every item in one', () => {
  assert.deepEqual(pack.tabs.map((t) => t.id), ['wear', 'desk', 'furniture', 'pets', 'smack', 'racket', 'office', 'cards']);
  for (const t of CAT.filter((x) => x.section === 'tabs')) assert.equal(pack.tabs.find((p) => p.id === t.id)?.name, t.name, `tab ${t.id}`);
  for (const it of items.values()) assert.ok(pack.tabs.some((t) => t.id === it.tab), `${it.id}: tab ${it.tab}`);
});

test('the shop items\' files are our art: CC-BY-4.0, the pack\'s default licence', () => {
  assert.equal(pack.license.default, 'CC-BY-4.0');
  for (const f of ['items/**', 'icons/**', 'cards/**']) assert.equal(pack.license.files?.[f], undefined, f);
});

test('every item passes the item kit\'s checks (files, budgets, anchors, icons, card faces)', () => {
  const { results } = checkPack(PACK);
  assert.equal(results.length, 68);
  assert.deepEqual(results.filter((r) => r.problems.length).map((r) => `${r.id}: ${r.problems.join('; ')}`), []);
});
