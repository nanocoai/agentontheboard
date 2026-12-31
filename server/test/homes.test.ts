// A room of one's own (theme office; spec/docs/homes.md): moving in and on, furniture, the whole room each time, stars and
// forks; and that a change of one room is sent as one room. Made-up people (test/helpers.ts), who start with points here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { testOffice, specErrors } from './helpers.ts';
import { Actions, type ActionResult } from '../src/actions.ts';
import { snapshot, delta } from '../src/feed.ts';
import { loadConfig } from '../src/config.ts';
import { startServer } from '../src/http.ts';
import { adminEdit } from '../src/admin.ts';
import { Office } from '../src/office.ts';
import { tempConfig } from './helpers.ts';
import { CATALOG, LIST, homesBlock, withHomes } from '../tools/homes.ts';

test('the made-up office of the web page has the rules and the shops of this server (node web/tools/demo-house.mjs writes them)', async () => {
  const tool = fileURLToPath(new URL('../../web/tools/demo-house.mjs', import.meta.url));
  assert.equal(await new Promise((done) => execFile(process.execPath, [tool, '--check'], (e, out, err) => done(e ? err.trim() : out.trim()))), 'web/demo/house.js is as the office says');
});

const AT = '2026-12-02T12:00:00Z';
/** alice is a Senior (level 4) with 700 coins, bob a Junior (level 2) with 150, carol new. */
const BALANCES = { alice: { xp: 700 }, bob: { xp: 150 } };

function setup(over: Record<string, unknown> = {}) {
  const h = testOffice({ opening: { at: '2026-12-01T00:00:00Z', balances: BALANCES }, ...over }, AT);
  const { office } = h, a = new Actions(office);
  const viewer = (person: string | null, member = true) => ({ person, member, admin: person === 'alice' });
  let n = 0;
  const act = async (person: string, type: string, more: Record<string, unknown> = {}): Promise<ActionResult & { no?: string }> => {
    const r = await a.apply(viewer(person), { spec: 'agent-office-feed/0.1', type, id: `home-action-${++n}`, ...more });
    return r.ok ? r : { ...r, no: r.error?.code };
  };
  const read = (person: string | null, member = true) => {
    const f = snapshot({ office, viewer: viewer(person, member), base: 'http://localhost', now: office.now() }) as any;
    assert.deepEqual(specErrors('feed', f), []);
    return f;
  };
  const since = (person: string, cursor: string) => {
    const d = delta({ office, viewer: viewer(person), base: 'http://localhost', now: office.now() }, cursor) as any;
    if (d) assert.deepEqual(specErrors('live', d), []);
    return d;
  };
  /** Somebody finishes `times` pieces of work (a source states what each one pays: the default rules' claims). */
  let claims = 0;
  const work = (person: string, times = 1, at = office.now()): void => {
    for (let i = 0; i < times; i++) { const id = `claim-${++claims}`; office.ingest('hook', { events: [{ id, kind: 'post', at: new Date(at).toISOString(), actor: `demo:${person}`, data: { claim: 'press', url: id, points: 5 }, subject: { kind: 'doc', ref: id, title: id } }] }); }
  };
  /** The room of `person` as a page sends it, with something else. */
  const room = (person: string, more: Record<string, unknown> = {}) => { const { wall, floor, readme, things } = read(person).homes[person]; return { home: { wall, floor, readme, things, ...more } }; };
  return { ...h, act, read, since, room, work, viewer };
}

test('the catalogue\'s homes are the list of the things that the page can draw (node tools/homes.ts writes them)', () => {
  const now = readFileSync(CATALOG, 'utf8'), block = homesBlock(JSON.parse(readFileSync(LIST, 'utf8')));
  assert.ok(withHomes(now, block) === now, 'the homes of catalog/default.yaml are old: run node tools/homes.ts');
  assert.equal(withHomes('a: 1\n\n# old\nhomes:\n  old: 1\n\n# more\nb: 2\n', '# new\nhomes:\n  new: 1\n'), 'a: 1\n\n# new\nhomes:\n  new: 1\n\n# more\nb: 2\n');
});

test('moving in: the first room, what it costs, what is in it, and that everybody hears of it', async () => {
  const { office, act, read } = setup();
  const f = read('bob'), { container, monolith } = Object.fromEntries(f.shop.homes.sizes.map((s: any) => [s.id, s]));
  assert.deepEqual([f.office.features.homes, f.homes, ['buy_home', 'arrange', 'star'].every((a) => f.viewer.can.includes(a))], [true, {}, true]);
  assert.equal((await act('carol', 'buy_home', { size: 'container' })).no, 'not_enough_coins');
  assert.equal((await act('bob', 'buy_home', { size: 'garage' })).no, 'not_found');
  assert.equal((await act('bob', 'buy_home', { size: 'monolith' })).no, 'level_too_low');
  assert.equal((await act('bob', 'arrange', { home: { wall: 'own', floor: 'own', readme: '', things: [] } })).no, 'not_found', 'no room yet');
  assert.deepEqual([(await act('bob', 'buy_home', { size: 'container' })).coins, container.price], [50, 100]);
  const mine = read('carol').homes.bob, H = office.cfg.shop.homes;
  assert.deepEqual(mine, { size: 'container', since: AT, at: AT, wall: 'own', floor: 'own', readme: 'There is no place like 127.0.0.1', things: H.start, stars: 0, forks: 0 });
  assert.ok(mine.things.length > 0, 'a new room is not empty');
  assert.equal((await act('bob', 'buy_home', { size: 'container' })).no, 'already_owned');
  const e = read('carol').events.at(-1);
  assert.deepEqual([e.kind, e.actor, e.text.replace(/[\u2068\u2069]/g, '')], ['home', 'bob', 'Bob moved into The Container']);
  // on to a bigger one, for the difference: everything comes along
  await act('alice', 'buy_home', { size: 'container' });
  const before = office.balances().get('alice')!.coins;
  assert.equal((await act('alice', 'buy_home', { size: 'cloud' })).no, 'level_too_low');
  assert.equal((await act('alice', 'buy_home', { size: 'monolith' })).coins, before - (monolith.price - container.price));
  assert.deepEqual([read('bob').homes.alice.size, read('bob').homes.alice.things], ['monolith', H.start]);
  assert.equal((await act('alice', 'buy_home', { size: 'container' })).no, 'already_owned', 'nobody moves down');
  assert.deepEqual(read('bob').events.filter((x: any) => x.kind === 'home' && x.actor === 'alice').map((x: any) => x.text.replace(/[\u2068\u2069]/g, '')).sort(), ['Alice moved into The Container', 'Alice scaled up to The Monolith']);
});

test('too few coins: nothing is bought', async () => {
  const { act, read } = setup({ opening: { at: '2026-12-01T00:00:00Z', balances: { bob: { xp: 150, spent: 60 } } } });
  const r = await act('bob', 'buy_home', { size: 'container' });
  assert.deepEqual([r.no, r.error?.message, read('bob').homes], ['not_enough_coins', 'You need 100 coins.', {}]);
});

test('furniture: bought once like everything else, never in the catalogue for a desk, and no news of every chair', async () => {
  const { office, act, read } = setup();
  const things = Object.fromEntries(read('bob').shop.homes.things.map((t: any) => [t.id, t]));
  assert.deepEqual([things['box-desk'].free, things['box-desk'].price, things.cactus.slot, things.cactus.price], [true, 0, 'room', 25]);
  assert.ok(!read('bob').shop.catalog.some((i: any) => i.id in things));
  assert.deepEqual([things.mainframe.locked, things.mainframe.lock_reason], [true, 'Level 4 needed']);
  const told = read('bob').events.length;
  assert.equal((await act('bob', 'buy', { item: 'cactus' })).coins, 125);
  assert.equal((await act('bob', 'buy', { item: 'cactus' })).no, 'already_owned');
  assert.equal((await act('bob', 'buy', { item: 'box-desk' })).no, 'already_owned', 'everybody has that one');
  assert.equal((await act('bob', 'buy', { item: 'mainframe' })).no, 'level_too_low');
  assert.equal((await act('bob', 'wear', { item: 'cactus' })).no, 'not_found');
  assert.equal((await act('bob', 'show', { item: 'cactus' })).no, 'not_found');
  assert.deepEqual([read('bob').shop.inventory.bob, read('bob').events.length], [{ owned: ['cactus'] }, told]);
  // an owned thing counts at today's price, as the shop's items do (rules.spend.reprice)
  office.cfg.shop.homes.things.find((t) => t.id === 'cactus')!.price = 45;
  office.changed(['scores', 'shop']);
  assert.equal(office.balances().get('bob')!.coins, 105);
});

test('something big comes in a box: each piece of work puts one part in, one box after the other, and everybody sees it grow', async () => {
  const { office, clock, act, read, since, room, work } = setup(), kits = () => read('bob').homes.alice.kits;
  const parts = Object.fromEntries(read('bob').shop.homes.things.map((t: any) => [t.id, t.parts]));
  assert.deepEqual([parts['box-desk'], parts.cactus, parts.sudo, parts.swing, parts['duck-pool'], parts['cable-throne'], parts.fossil], [undefined, undefined, 3, 4, 8, 15, 20]);
  await act('alice', 'buy_home', { size: 'container' });
  work('alice', 3);
  assert.equal((await act('alice', 'buy', { item: 'cactus' })).ok, true);
  assert.equal(kits(), undefined, 'something small stands at once');
  // the box comes, and everybody hears of it; what was done before counts for nothing
  let cursor = office.cursor();
  assert.equal((await act('alice', 'buy', { item: 'duck-pool' })).ok, true);
  assert.deepEqual([since('bob', cursor).patch.homes.alice.kits, kits()], [{ 'duck-pool': [0, 8] }, { 'duck-pool': [0, 8] }]);
  // it may stand in the room from the first day
  assert.equal((await act('alice', 'arrange', room('alice', { things: [['duck-pool', 8, 8, 0]] }))).ok, true);
  // a part goes out as one room; somebody else's work, a gift and a penalty are no part
  cursor = office.cursor();
  work('alice');
  const d = since('bob', cursor);
  assert.deepEqual([Object.keys(d.patch.homes), d.patch.homes.alice.kits, d.replace.homes], [['alice'], { 'duck-pool': [1, 8] }, undefined]);
  work('bob', 2);
  office.store.appendLedger({ id: 'p1', person: 'alice', at: AT, rule: 'wait_penalty', kind: 'penalty', xp: -6, coins: 0, group_key: 'w' });
  office.store.appendLedger({ id: 'g1', person: 'alice', at: AT, rule: 'weekly', kind: 'gift', xp: 0, coins: 50, text: 'Friday coins' });
  cursor = office.cursor();
  office.changed(['scores']);
  assert.deepEqual([since('bob', cursor).patch, kits()], [undefined, { 'duck-pool': [1, 8] }]);
  // an agent works for its owner, and what is scored late counts when it is scored
  work('alice/bot');
  clock.add(3_600_000);
  work('alice', 1, office.now() - 24 * 3_600_000);
  assert.deepEqual(kits(), { 'duck-pool': [3, 8] });
  // a second box waits for the first one
  assert.equal((await act('alice', 'buy', { item: 'swing' })).ok, true);
  work('alice', 4);
  assert.deepEqual(kits(), { 'duck-pool': [7, 8], swing: [0, 4] });
  work('alice', 2);
  assert.deepEqual(kits(), { swing: [1, 4] }, 'the pool stands, and the next part is one for the swing');
  work('alice', 9);
  assert.equal(kits(), undefined);
  // what was left over is no part for what comes later
  assert.equal((await act('alice', 'buy', { item: 'sudo' })).ok, true);
  assert.deepEqual(kits(), { sudo: [0, 3] });
});

test('what stands is never taken apart: what they had before there were kits, another price, other rules, and a restart', async () => {
  const t = setup({ opening: { at: '2026-12-01T00:00:00Z', balances: { alice: { xp: 900, owned: ['gong'] } } }, rules: { kits: { coins_per_part: 0 } } }), { act, read, work } = t, over = { opening: { at: '2026-12-01T00:00:00Z', balances: { alice: { xp: 900, owned: ['gong'] } } } };
  const kits = () => read('bob').homes.alice.kits, parts = (id: string) => read('bob').shop.homes.things.find((x: any) => x.id === id).parts;
  await act('alice', 'buy_home', { size: 'container' });
  await act('alice', 'buy', { item: 'swing' });
  assert.deepEqual([parts('swing'), kits()], [undefined, undefined], 'an office may have no kits at all');
  update(t, over);
  assert.deepEqual([parts('swing'), kits()], [4, undefined], 'they had the swing and the gong before');
  await act('alice', 'buy', { item: 'duck-xl' });
  work('alice', 2);
  assert.deepEqual(kits(), { 'duck-xl': [2, 4] });
  // the price of today is for who buys today
  update(t, { ...over, shop: { prices: { 'duck-xl': 400 } }, rules: { kits: { coins_per_part: 20, most: 30 } } });
  assert.deepEqual([parts('duck-xl'), kits()], [20, { 'duck-xl': [2, 4] }]);
  t.office.close();
  const again = new Office(loadConfig(t.file), { clock: t.clock, dataDir: join(dirname(t.file), 'data') });
  assert.deepEqual(again.homes.kits.of('alice'), { 'duck-xl': [2, 4] }, 'the ledger has it all');
  // no kits any more: all of it stands
  again.cfg.rules.kits.coins_per_part = 0; again.cfg.hash = 'other';
  assert.equal(again.homes.kits.of('alice'), undefined);
  again.close();
});

test('a purchase that is undone leaves no box, and what the shop has no more takes no part', async () => {
  const t = setup(), { office, act, read, work } = t, S = office.store, kits = () => read('bob').homes.alice.kits;
  await act('alice', 'buy_home', { size: 'container' });
  assert.equal(kits(), undefined);
  assert.throws(() => S.tx(() => {
    S.appendLedger({ id: 'spend:buy:alice:swing', person: 'alice', at: AT, rule: 'buy', kind: 'spend', xp: 0, coins: -140, text: 'Bought', group_key: null, meta: { item: 'swing', parts: 4 } });
    office.changed(['scores']);
    assert.deepEqual(office.homes.kits.of('alice'), { swing: [0, 4] });
    throw new Error('undone');
  }), /undone/);
  assert.equal(kits(), undefined);
  for (const item of ['swing', 'sudo']) assert.equal((await act('alice', 'buy', { item })).ok, true);
  update(t, { shop: { remove: ['swing'] } });
  work('alice');
  assert.deepEqual(kits(), { sudo: [1, 3] });
});

test('the rules of the kits: whole numbers within their limits, on the admin page too', () => {
  const { office } = setup(), edit = (path: string, value: number) => adminEdit(office, 'rule', { path: `kits.${path}`, value });
  assert.match(String(edit('most', 2)), /kits\.least is at most rules\.kits\.most/);
  assert.match(String(edit('from', 0)), /from 1 to 100000/);
  assert.match(String(edit('coins_per_part', 2.5)), /whole number/);
  assert.equal(edit('coins_per_part', 100), null);
  assert.equal(office.homes.kits.parts(office.homes.thing('fossil')!), 9);
  for (const kits of [{ least: 0 }, { least: 9, most: 8 }, { from: '100' }, null]) assert.throws(() => testOffice({ rules: { kits } }), /rules\.kits/, JSON.stringify(kits));
});

test('the whole room as it is now: what may stand where, and what may not', async () => {
  const { act, read, room, clock } = setup();
  await act('bob', 'buy_home', { size: 'container' });
  await act('bob', 'buy', { item: 'cactus' });
  clock.add(60_000);
  // the same thing as often as one likes
  const things = [['cactus', 0, 0, 0], ['cactus', 32, 24, 7], ['box-desk', 16, 7, 0]];
  assert.equal((await act('bob', 'arrange', room('bob', { wall: 'dark', floor: 'oak', readme: '  It works\n here ', things }))).ok, true);
  assert.deepEqual(read('carol').homes.bob, { size: 'container', since: AT, at: '2026-12-02T12:01:00Z', wall: 'dark', floor: 'oak', readme: 'It works here', things, stars: 0, forks: 0 });
  const no = async (more: Record<string, unknown>) => { const r = await act('bob', 'arrange', room('bob', more)); return [r.no, r.error?.message]; };
  assert.deepEqual(await no({ things: [['plant', 4, 4, 0]] }), ['forbidden', 'Big plant is not yours yet.']);
  assert.deepEqual(await no({ things: [['unicorn', 4, 4, 0]] }), ['not_found', 'There is no such thing.']);
  assert.deepEqual(await no({ things: [['cap', 4, 4, 0]] }), ['not_found', 'There is no such thing.'], 'a hat is not furniture');
  assert.deepEqual(await no({ things: [['cactus', 33, 4, 0]] }), ['invalid', 'That stands outside of the room.']);
  assert.deepEqual(await no({ things: [['cactus', 4, 25, 0]] }), ['invalid', 'That stands outside of the room.']);
  assert.deepEqual(await no({ things: Array(25).fill(['cactus', 4, 4, 0]) }), ['invalid', 'The Container holds 24 things.']);
  assert.deepEqual(await no({ wall: 'glass' }), ['not_found', 'There is no such wall.']);
  assert.deepEqual(await no({ floor: 'grass' }), ['level_too_low', 'Go outside needs level 4.']);
  for (const bad of [{ things: [['cactus', 1.5, 4, 0]] }, { things: [['cactus', -1, 4, 0]] }, { things: [['cactus', 4, 4, 8]] }, { things: [['cactus', 4, 4]] }, { things: [['cactus', 4, 4, 0, 1]] }, { things: 'cactus' }, { readme: 'x'.repeat(141) }]) assert.equal((await no(bad))[0], 'invalid', JSON.stringify(bad).slice(0, 60));
  assert.deepEqual(read('bob').homes.bob.things, things, 'a refusal changes nothing');
  assert.equal((await act('bob', 'arrange', room('bob', { readme: ' \u202e ' }))).ok, true);
  assert.equal(read('bob').homes.bob.readme, 'There is no place like 127.0.0.1', 'an empty doormat says what a new one says');
});

test('what one owns for the desk may stand in the room too, and a level that went down takes no wall away', async () => {
  const { office, act, read, room } = setup();
  await act('alice', 'buy_home', { size: 'container' });
  await act('alice', 'buy', { item: 'rubber-duck' });
  await act('alice', 'buy', { item: 'monstera' });
  const things = [['rubber-duck', 8, 8, 1], ['monstera', 2, 2, 0]];
  assert.equal((await act('alice', 'arrange', room('alice', { wall: 'moss', things }))).ok, true);
  office.cfg.rules.levels[3].xp = 710;
  assert.equal((await act('alice', 'arrange', room('alice', { things: things.slice(1) }))).ok, true);
  assert.equal((await act('alice', 'arrange', room('alice', { floor: 'grass' }))).no, 'level_too_low');
  // what the catalogue has no more is not sent: the page sends the room back without it
  office.cfg.shop.items = office.cfg.shop.items.filter((i) => i.id !== 'monstera');
  office.cfg.shop.homes.walls = office.cfg.shop.homes.walls.filter((w) => w.id !== 'moss');
  assert.deepEqual([read('bob').homes.alice.things, read('bob').homes.alice.wall], [[], 'own']);
  assert.equal((await act('alice', 'arrange', room('alice', { things: [['box-desk', 8, 8, 0]] }))).ok, true);
});

test('stars: one for each person and room, taken back too, never for one\'s own; the tenth is news, once', async () => {
  const many = Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, kind: 'human', name: `Person ${i}`, joined_at: '2026-01-01T00:00:00Z' }));
  const { BASE_CONFIG } = await import('./helpers.ts');
  const { act, read } = setup({ people: [...BASE_CONFIG.people, ...many] });
  await act('bob', 'buy_home', { size: 'container' });
  assert.equal((await act('bob', 'star', { person: 'bob', on: true })).no, 'invalid');
  assert.equal((await act('bob', 'star', { person: 'carol', on: true })).no, 'not_found');
  assert.equal((await act('carol', 'star', { person: 'bob', on: true })).ok, true);
  assert.equal((await act('carol', 'star', { person: 'bob', on: true })).ok, true, 'twice is once');
  assert.deepEqual([read('carol').homes.bob.stars, read('carol').homes.bob.starred, read('alice').homes.bob.starred], [1, true, undefined]);
  await act('carol', 'star', { person: 'bob', on: false });
  assert.deepEqual([read('carol').homes.bob.stars, read('carol').homes.bob.starred], [0, undefined]);
  const news = () => read('alice').events.filter((e: any) => /stars/.test(e.text || ''));
  for (const p of many.slice(0, 9)) await act(p.id, 'star', { person: 'bob', on: true });
  assert.equal(news().length, 0);
  await act('p9', 'star', { person: 'bob', on: true });
  assert.deepEqual(news().map((e: any) => [e.kind, e.actor, e.text.replace(/[\u2068\u2069]/g, '')]), [['home', 'bob', 'Bob\'s room has 10 stars']]);
  await act('p9', 'star', { person: 'bob', on: false });
  await act('p9', 'star', { person: 'bob', on: true });
  assert.equal(news().length, 1);
});

test('a fork: it stays one, counts for whose room it is, and moves on to another', async () => {
  const { act, read, room } = setup({ opening: { at: '2026-12-01T00:00:00Z', balances: { alice: { xp: 700 }, bob: { xp: 150 }, carol: { xp: 150 } } } });
  await act('alice', 'buy_home', { size: 'container' });
  await act('bob', 'buy_home', { size: 'container' });
  assert.equal((await act('bob', 'arrange', room('bob', { from: 'bob' }))).no, 'not_found', 'not of itself');
  assert.equal((await act('bob', 'arrange', room('bob', { from: 'carol' }))).no, 'not_found', 'carol has no room');
  assert.equal((await act('bob', 'arrange', room('bob', { from: 'alice' }))).ok, true);
  assert.deepEqual([read('carol').homes.bob.from, read('carol').homes.alice.forks], ['alice', 1]);
  await act('bob', 'arrange', room('bob', { readme: 'mine now' }));
  assert.deepEqual([read('carol').homes.bob.from, read('carol').homes.alice.forks], ['alice', 1], 'without from it stays what it was');
  await act('carol', 'buy_home', { size: 'container' });
  await act('bob', 'arrange', room('bob', { from: 'carol' }));
  assert.deepEqual([read('alice').homes.bob.from, read('alice').homes.alice.forks, read('alice').homes.carol.forks], ['carol', 0, 1]);
});

test('a change of one room is sent as that room, to who may see it their own way', async () => {
  const { office, act, read, since, room } = setup();
  await act('alice', 'buy_home', { size: 'container' });
  await act('bob', 'buy_home', { size: 'container' });
  let { cursor } = read('carol');
  await act('bob', 'arrange', room('bob', { readme: 'tidy' }));
  let d = since('carol', cursor);
  assert.deepEqual([d.replace, Object.keys(d.patch.homes), d.patch.homes.bob], [undefined, ['bob'], read('carol').homes.bob]);
  // nothing changed: nothing to send
  cursor = d.cursor;
  await act('bob', 'arrange', room('bob'));
  assert.equal(since('carol', cursor), null);
  // a star and a fork: the rooms they are about, as this viewer sees them
  await act('carol', 'star', { person: 'alice', on: true });
  await act('bob', 'arrange', room('bob', { from: 'alice' }));
  d = since('carol', cursor);
  assert.deepEqual([Object.keys(d.patch.homes).sort(), d.patch.homes.alice.starred, d.patch.homes.alice.forks], [['alice', 'bob'], true, 1]);
  assert.equal(since('bob', cursor).patch.homes.alice.starred, undefined);
  // a furniture price that changes, or a config: the whole section
  cursor = d.cursor;
  await act('bob', 'arrange', room('bob', { readme: 'again' }));
  office.reload();
  d = since('carol', cursor);
  assert.deepEqual([d.patch, d.replace.homes], [undefined, read('carol').homes]);
});

test('who left has no room in the feed, and a room whose fork they were says so no more', async () => {
  const { office, act, read, since, room } = setup();
  await act('alice', 'buy_home', { size: 'container' });
  await act('bob', 'buy_home', { size: 'container' });
  await act('alice', 'arrange', room('alice', { from: 'bob' }));
  const { cursor } = read('carol');
  office.cfg.people = office.cfg.people.filter((p) => p.id !== 'bob');
  office.ids.people.delete('bob');
  office.changed([], [], ['bob', 'alice']);
  assert.deepEqual([read('carol').homes.bob, read('carol').homes.alice.from], [undefined, undefined]);
  assert.deepEqual(since('carol', cursor).patch.homes.bob, null);
});

test('agents and guests watch: they buy no room, arrange none and give no stars', async () => {
  const { office, act, read, viewer } = setup();
  const can = read('alice-bot').viewer.can;
  assert.ok(!['buy_home', 'arrange', 'star'].some((a) => can.includes(a)));
  await act('bob', 'buy_home', { size: 'container' });
  assert.equal((await act('alice-bot', 'buy_home', { size: 'container' })).no, 'forbidden');
  assert.equal((await act('alice-bot', 'star', { person: 'bob', on: true })).no, 'forbidden');
  const guest = await new Actions(office).apply(viewer('bob', false), { spec: 'agent-office-feed/0.1', type: 'star', id: 'guest-star-1', person: 'alice', on: true });
  assert.equal(guest.error?.code, 'forbidden');
});

test('only an office has rooms, and only while its shop is open', async () => {
  for (const over of [{ office: { theme: 'padel' } }, { office: { theme: 'soccer', features: { homes: true } } }, { office: { theme: 'school', features: { homes: true } }, sources: [] }, { office: { features: { homes: false } } }, { office: { features: { shop: false } } }]) {
    const { office, act, read } = setup(over), f = read('bob');
    assert.deepEqual([f.office.features.homes, f.homes, f.shop?.homes, f.viewer.can.includes('buy_home')], [false, undefined, undefined, false], JSON.stringify(over));
    assert.equal((await act('bob', 'buy_home', { size: 'container' })).no, 'forbidden');
    if (f.shop) assert.equal((await act('bob', 'buy', { item: 'cactus' })).no, 'not_found', 'nor furniture');
    office.close();
  }
});

test('an old request does nothing twice, and no room is kept with the requests', async () => {
  const { office, act, room } = setup();
  await act('bob', 'buy_home', { size: 'container' });
  await act('bob', 'arrange', room('bob', { readme: 'kept once' }));
  const kept = office.store.all("SELECT request FROM actions WHERE type = 'arrange'").map((r) => JSON.parse(String(r.request)));
  assert.deepEqual(kept.map((r) => Object.keys(r).sort()), [['id', 'spec', 'type']]);
});

test('while somebody furnishes, the answers of an hour ago go, and nothing else has to wait for the furniture', async () => {
  const { office, clock, act, room } = setup(), kept = () => office.store.all("SELECT type, COUNT(*) AS n FROM actions GROUP BY type ORDER BY type").map((r) => [r.type, r.n]);
  await act('bob', 'buy_home', { size: 'container' });
  for (let i = 0; i < 5; i++) await act('bob', 'arrange', room('bob', { readme: `day one, ${i}` }));
  assert.deepEqual(kept(), [['arrange', 5], ['buy_home', 1]]);
  clock.add(61 * 60_000);
  await act('bob', 'arrange', room('bob', { readme: 'later' }));
  assert.deepEqual(kept(), [['arrange', 1], ['buy_home', 1]]);
  // over the web: sixty changes of a room in a minute, and still everything else
  const srv = await startServer(office, { port: 0, host: '127.0.0.1' });
  try {
    const post = async (body: Record<string, unknown>): Promise<number> => (await fetch(`${srv.url}/v0/actions`, { method: 'POST', headers: { 'x-office-as': 'bob' }, body: JSON.stringify({ spec: 'agent-office-feed/0.1', ...body }) })).status;
    const { home } = room('bob');
    for (let i = 0; i < 60; i++) assert.equal(await post({ type: 'arrange', id: `web-arrange-${i}`, home }), 200);
    assert.equal(await post({ type: 'arrange', id: 'web-arrange-last', home }), 429);
    assert.equal(await post({ type: 'clap', id: 'web-clap-1', person: 'alice' }), 200);
  } finally { await srv.close(); }
});

test('a large office: a room is a few hundred bytes, a change is one room, and the rooms are read at once, not one by one', () => {
  const people = Array.from({ length: 1500 }, (_, i) => ({ id: `p${i}`, kind: 'human', name: `Person ${i}`, joined_at: '2026-01-01T00:00:00Z' }));
  const { office, since, viewer } = setup({ people, admins: ['p0'], opening: undefined }), S = office.store, H = office.cfg.shop.homes, ids = H.things.map((t) => t.id);
  const size = (v: unknown): number => Buffer.byteLength(JSON.stringify(v)), things = (n: number) => Array.from({ length: n }, (_, k) => [ids[k % ids.length], (k * 3) % 32, (k * 5) % 24, k % 8]);
  // everybody has a full container, and one in ten a full monolith: more than any office will have
  S.tx(() => people.forEach((p, i) => {
    const big = H.sizes[i % 10 ? 0 : 1];
    office.homes.move(p.id, big, office.now());
    S.run('UPDATE homes SET things = ? WHERE person = ?', JSON.stringify(things(big.things)), p.id);
    // and half of them put something together
    const line = (id: string, more: object) => S.appendLedger({ id, person: p.id, at: AT, rule: 'merge', kind: 'earn', xp: 5, coins: 0, group_key: null, ...more });
    if (i % 2) line(`spend:buy:${p.id}:fossil`, { rule: 'buy', kind: 'spend', xp: 0, coins: -900, meta: { item: 'fossil', parts: 20 } });
    for (let k = 0; k < 6; k++) line(`work:${p.id}:${k}`, {});
  }));
  // (their lines are read once: with the first feed, or here)
  assert.deepEqual([office.homes.kits.of('p7'), office.homes.kits.of('p8')], [{ fossil: [6, 20] }, undefined]);
  const all = S.all.bind(S), get = S.get.bind(S);
  let asked = 0;
  S.all = ((sql: string, ...v: never[]) => { asked++; return all(sql, ...v); }) as typeof S.all;
  S.get = ((sql: string, ...v: never[]) => { asked++; return get(sql, ...v); }) as typeof S.get;
  const rooms = office.homes.doc(viewer('p1'));
  S.all = all; S.get = get;
  assert.deepEqual([Object.keys(rooms).length, asked], [1500, 4]);
  assert.ok(size(rooms.p1) < 880, `${size(rooms.p1)} bytes for a full container`);
  assert.ok(size(rooms.p0) < 1900, `${size(rooms.p0)} bytes for a full monolith`);
  assert.ok(size(rooms) < 1500 * 1000, `${size(rooms)} bytes for all`);
  // somebody moves a chair (the bar for the next floor is set before: the first feed of an office does that)
  office.flight.settle(office.now());
  const cursor = office.cursor();
  S.run("UPDATE homes SET readme = 'moved' WHERE person = 'p7'");
  office.changed([], [], ['p7']);
  const d = since('p2', cursor);
  assert.deepEqual([d.replace, Object.keys(d.patch.homes)], [undefined, ['p7']]);
  assert.ok(size(d) < 1000, `${size(d)} bytes for one change`);
  // somebody finishes something: one room goes out, and nobody else's lines are read for it
  S.appendLedger({ id: 'work:p7:last', person: 'p7', at: AT, rule: 'merge', kind: 'earn', xp: 5, coins: 0, group_key: null });
  const people7: unknown[] = [];
  S.all = ((sql: string, ...v: never[]) => { if (/FROM ledger WHERE (id|person)/.test(sql)) people7.push(v.find((x) => /^p\d+$/.test(String(x)))); return all(sql, ...v); }) as typeof S.all;
  assert.deepEqual([office.homes.kits.moved(), people7], [['p7'], ['p7', 'p7']]);
  S.all = all;
  assert.deepEqual([office.homes.kits.of('p7'), office.homes.kits.moved()], [{ fossil: [7, 20] }, []]);
});

test('a store from before there were rooms and looks opens, and has them', async () => {
  const { office, clock, file } = setup(), S = office.store, tables = ['homes', 'home_stars', 'looks', 'files'];
  const have = (s: typeof S): string[] => s.all("SELECT name FROM sqlite_master WHERE type = 'table'").map((r) => String(r.name)).filter((n) => tables.includes(n)).sort();
  for (const t of tables) S.run(`DROP TABLE ${t}`);
  assert.deepEqual(have(S), []);
  office.close();
  const again = new Office(loadConfig(file), { clock, dataDir: join(dirname(file), 'data') });
  try {
    assert.deepEqual(have(again.store), [...tables].sort());
    const act = (type: string, more: Record<string, unknown>) => new Actions(again).apply({ person: 'bob', member: true, admin: false }, { spec: 'agent-office-feed/0.1', type, id: `old-store-${type}`, ...more });
    assert.equal((await act('buy_home', { size: 'container' })).ok, true);
    assert.equal((await act('look', { look: { eyes: 'cat' } })).ok, true);
    const f = snapshot({ office: again, viewer: { person: 'carol', member: true, admin: false }, base: 'http://localhost', now: again.now() }) as any;
    assert.deepEqual([f.homes.bob.size, f.people.find((p: any) => p.id === 'bob').avatar.look], ['container', { eyes: 'cat' }]);
  } finally { again.close(); }
});

test('a catalogue of an office\'s own: prices, and words when it is wrong', () => {
  const shop = (homes: unknown) => () => loadConfig(tempConfig({ shop: { homes } }));
  const c = loadConfig(tempConfig({ shop: { prices: { cactus: 1, container: 0 }, remove: ['cone', 'folding-chair'] } }));
  assert.deepEqual([c.shop.homes.things.find((t) => t.id === 'cactus')?.price, c.shop.homes.sizes[0].price, c.shop.homes.things.some((t) => t.id === 'cone'), c.shop.homes.start.map(([id]) => id)], [1, 0, false, ['box-desk', 'todo']]);
  const cap = { id: 'cap', name: 'A second cap', price: 1, group: 'fun', big: [1, 1] };
  assert.throws(shop({ things: [{ ...cap, id: 'my-cap' }, { ...cap, id: 'my-cap' }], start: [] }), /an id is there twice in one list/);
  assert.deepEqual([shop({ things: [cap, { ...cap, id: 'my-cap' }], start: [] })().shop.homes].map((h) => [h.things.map((t) => t.id), h.left_out]), [[['my-cap'], ['cap']]], 'the shop has a cap already');
  assert.throws(shop({ things: [{ id: 'box-desk', name: 'Box', price: 0, free: true, group: 'desks', big: [4] }], start: [] }), /big of box-desk is \[wide, deep\]/);
  assert.throws(shop({ start: [['duck-xl', 4, 4, 0]] }), /is not \[a free thing, x, z, turn\] inside container/);
  assert.throws(shop({ sizes: [] }), /homes.sizes is a list/);
  assert.throws(shop({ readme: 'two\nlines' }), /homes: their readme must be one line/);
});

/** An item of an office's own, for the desk. */
const own = (id: string): Record<string, unknown> => ({ id, name: `Our ${id}`, tab: 'desk', place: 'desk', price: 20, item: 'default:lava-lamp' });
/** The office with another office.yaml, as after a restart. */
const update = (t: { office: Office; file: string }, over: Record<string, unknown>): void => {
  writeFileSync(t.file, readFileSync(tempConfig({ opening: { at: '2026-12-01T00:00:00Z', balances: BALANCES }, ...over }), 'utf8'));
  t.office.reload();
};

test('no id is in our catalogue twice, and nothing of it is left out', () => {
  const { items, homes, collectibles } = loadConfig(tempConfig({})).shop, ids = [...items, ...collectibles.cards, ...homes.things, ...homes.sizes].map((x) => x.id);
  assert.deepEqual([ids.filter((id, i) => ids.indexOf(id) !== i), homes.left_out ?? []], [[], []]);
});

test('an office with items of its own opens whatever they are called, with rooms, without them and without a shop', () => {
  const names = ['duck', 'plant', 'cactus', 'rug', 'container', 'monolith', 'todo', 'box-desk', 'folding-chair'];
  for (const features of [{}, { homes: false }, { shop: false }]) for (const id of names) {
    const { items, homes } = loadConfig(tempConfig({ office: { features }, shop: { items: [own(id)], prices: { [id]: 30 } } })).shop;
    assert.deepEqual([items.find((i) => i.id === id)!.price, homes.things.some((t) => t.id === id), homes.start.some(([s]) => s === id)], [30, false, false], id);
    assert.deepEqual(homes.sizes.map((s) => [s.id, s.price]), [['container', 100], ['monolith', 600], ['cloud', 2400]], 'a size may have the id of an item');
  }
  // a card is in the same list of what somebody owns
  assert.deepEqual(loadConfig(tempConfig({ shop: { collectibles: { cards: [{ id: 'cactus', season: 1, price: 5 }] } } })).shop.homes.left_out, ['cactus']);
  const file = tempConfig({ shop: { catalog: 'own.yaml' } }), items = (...ids: string[]): void => writeFileSync(join(dirname(file), 'own.yaml'), JSON.stringify({ items: ids.map(own) }));
  items('duck', 'lamp');
  assert.deepEqual([loadConfig(file).shop.items.map((i) => i.id), loadConfig(file).shop.homes.left_out], [['duck', 'lamp'], ['duck']]);
  items('duck', 'duck');
  assert.throws(() => loadConfig(file), /duplicate item duck/);
});

test('an office that had a duck, a todo and a container of its own: who bought one keeps it, and it is no furniture of ours', async () => {
  const items = ['duck', 'todo', 'container'].map(own), t = setup({ office: { features: { homes: false } }, shop: { items } }), { office, act, read, room } = t;
  for (const item of ['duck', 'container']) assert.equal((await act('alice', 'buy', { item })).ok, true);
  assert.deepEqual([office.balances().get('alice')!.coins, read('alice').shop.homes], [660, undefined]);
  // the update: the rooms are there
  update(t, { shop: { items } });
  const shop = read('alice').shop;
  assert.deepEqual([shop.inventory.alice.owned, office.balances().get('alice')!.coins], [['duck', 'container'], 660]);
  assert.deepEqual([shop.catalog.filter((i: any) => i.name.startsWith('Our ')).map((i: any) => i.id), shop.homes.things.filter((i: any) => ['duck', 'todo'].includes(i.id)), shop.homes.sizes[0].id], [['duck', 'todo', 'container'], [], 'container']);
  // the item and the room of the same name are two things
  assert.equal((await act('alice', 'buy_home', { size: 'container' })).ok, true);
  assert.deepEqual([office.balances().get('alice')!.coins, read('alice').homes.alice.things.map(([id]: [string]) => id)], [560, ['box-desk', 'folding-chair']]);
  // the office's own duck may stand in the room of who owns one, and costs what the office says
  assert.equal((await act('alice', 'arrange', room('alice', { things: [['duck', 4, 4, 0]] }))).ok, true);
  assert.equal((await act('bob', 'buy_home', { size: 'container' })).ok, true);
  assert.equal((await act('bob', 'arrange', room('bob', { things: [['duck', 4, 4, 0]] }))).no, 'forbidden');
  assert.equal((await act('bob', 'buy', { item: 'duck' })).ok, true);
  assert.deepEqual([(await act('bob', 'arrange', room('bob', { things: [['duck', 4, 4, 0]] }))).ok, office.balances().get('bob')!.coins], [true, 30]);
});

test('a free thing of a room that becomes an item of the office\'s own stays where it stands, and nobody else gets it for nothing', async () => {
  const t = setup(), { act, read, room } = t;
  for (const p of ['alice', 'bob']) assert.equal((await act(p, 'buy_home', { size: 'container' })).ok, true);
  assert.equal((await act('bob', 'arrange', room('bob', { things: [] }))).ok, true);
  update(t, { shop: { items: [own('todo')] } });
  const mine = read('alice').homes.alice.things;
  assert.deepEqual(mine.map(([id]: [string]) => id), ['box-desk', 'folding-chair', 'todo']);
  assert.equal((await act('alice', 'arrange', room('alice', { things: [...mine.slice(1), ['box-desk', 6, 6, 0]] }))).ok, true, 'she still arranges her room');
  assert.equal((await act('bob', 'arrange', room('bob', { things: mine }))).no, 'forbidden');
});

test('who left for days and comes back has no room any more, but what was paid for one is paid', async () => {
  const { office, clock, act, read } = setup(), coins = (): number => office.balances().get('alice')!.coins, alice = office.ids.people.get('alice')!;
  for (const size of ['container', 'monolith']) assert.equal((await act('alice', 'buy_home', { size })).ok, true);
  assert.equal(coins(), 100);
  office.ids.people.delete('alice'); office.tick();
  for (let day = 0; day < 3; day++) { clock.add(25 * 3_600_000); office.tick(); }
  office.ids.people.set('alice', alice); office.tick();
  assert.deepEqual([read('bob').homes, coins()], [{}, 100]);
  assert.deepEqual([read('alice').shop.homes.paid, read('bob').shop.homes.paid], [600, undefined], 'and her page knows it: the button says what it really costs');
  assert.equal((await act('alice', 'buy_home', { size: 'monolith' })).ok, true);
  assert.deepEqual([read('bob').homes.alice.size, coins()], ['monolith', 100]);
  assert.deepEqual(office.homes.price('alice', 'cloud', 6), { size: office.cfg.shop.homes.sizes[2], price: 1800, had: office.cfg.shop.homes.sizes[1] });
});

test('who left takes everything along a day later: the room, its stars, the stars they gave, and that a room was a fork of theirs', async () => {
  const { office, clock, act, read, since, room } = setup(), all = (sql: string): unknown[] => office.store.all(sql).map((r) => Object.values(r).join(' '));
  for (const p of ['alice', 'bob']) assert.equal((await act(p, 'buy_home', { size: 'container' })).ok, true);
  assert.equal((await act('alice', 'arrange', room('alice', { from: 'bob' }))).ok, true);
  assert.equal((await act('bob', 'arrange', room('bob', { from: 'alice' }))).ok, true);
  for (const [me, person] of [['alice', 'bob'], ['bob', 'alice'], ['carol', 'alice'], ['carol', 'bob']]) assert.equal((await act(me, 'star', { person, on: true })).ok, true);
  assert.deepEqual([read('carol').homes.alice.stars, read('carol').homes.alice.forks, read('carol').homes.alice.from], [2, 1, 'bob']);
  const bob = office.ids.people.get('bob')!;
  office.ids.people.delete('bob');
  assert.deepEqual([Object.keys(read('carol').homes), read('carol').homes.alice.from], [['alice'], undefined], 'nobody sees the room of who is not here');
  office.tick();
  // taken out by mistake: back within a day, and all is there
  clock.add(20 * 3_600_000); office.tick();
  office.ids.people.set('bob', bob); clock.add(3_600_000); office.tick();
  assert.equal(read('carol').homes.bob.stars, 2);
  office.ids.people.delete('bob'); clock.add(3_600_000); office.tick();
  clock.add(23 * 3_600_000); office.tick();
  assert.equal(all('SELECT person FROM homes').length, 2, 'the day begins again');
  const before = read('carol').cursor;
  clock.add(2 * 3_600_000); office.tick();
  assert.deepEqual([all('SELECT person, from_p FROM homes'), all('SELECT person, home FROM home_stars')], [['alice '], ['carol alice']]);
  assert.deepEqual([since('carol', before).patch.homes.alice.stars, since('carol', before).patch.homes.alice.forks], [1, 0], 'and everybody hears of it');
  office.close();
});
