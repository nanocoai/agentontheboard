// Actions with today's prices and limits: shop, desk, upgrades, rooms, hello, matches, collectibles, idempotency.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice, specErrors, BASE_CONFIG } from './helpers.ts';
import { Actions } from '../src/actions.ts';
import { snapshot } from '../src/feed.ts';

const SPEC = 'agent-office-feed/0.1';
let n = 0;
const rid = () => `action-${String(++n).padStart(6, '0')}`;
function setup(over: Record<string, unknown> = {}, at = '2026-12-02T12:00:00Z') {
  const t = testOffice({
    opening: { at: '2026-12-01T00:00:00Z', balances: { alice: { xp: 1300, gifts: 4000 }, bob: { xp: 200, gifts: 100 }, carol: { xp: 10 } } },
    ...over,
  }, at);
  const A = new Actions(t.office);
  const as = (p: string) => ({ person: p, member: true, admin: false });
  const go = async (p: string, body: Record<string, unknown>) => {
    const r = await A.apply(as(p), { spec: SPEC, id: rid(), ...body } as never);
    assert.deepEqual(specErrors('actions', r), []);
    return r;
  };
  return { ...t, A, go, as };
}

test('buy: unknown, level, coins, already owned; coins come back in the result', async () => {
  const { go, office } = setup();
  assert.equal((await go('bob', { type: 'buy', item: 'nope' })).error?.code, 'not_found');
  assert.equal((await go('carol', { type: 'buy', item: 'top-hat' })).error?.code, 'level_too_low');
  assert.equal((await go('carol', { type: 'buy', item: 'cap' })).error?.code, 'not_enough_coins');
  const ok = await go('bob', { type: 'buy', item: 'cap' });
  assert.equal(ok.ok, true);
  assert.equal(ok.coins, 300 - 25);
  assert.equal((await go('bob', { type: 'buy', item: 'cap' })).error?.code, 'already_owned');
  assert.equal((await go('bob', { type: 'buy', item: 'smack-keyboard' })).error?.code, 'already_owned', 'free items are owned by everyone');
  const ev = office.store.event('office:buy:bob:cap');
  assert.equal(ev?.kind, 'purchase');
  assert.deepEqual(ev?.subject, { kind: 'other', ref: 'cap', title: 'Cap' }, 'the purchase names the item, so apps can show it');
  const b = office.balances().get('bob')!;
  assert.equal(b.xp, 200, 'spending never lowers XP');
  assert.equal(b.spent, 25);
});

test('a racket is worn too: the first one bought is in the hand, another one when its owner says so', async () => {
  for (const theme of ['padel', 'office']) {
    const { go, office } = setup({ office: { theme } }), doc = () => snapshot({ office, viewer: { person: 'bob', member: true, admin: false }, base: 'http://localhost', now: office.now() }) as any;
    const worn = () => { const f = doc(), a = f.shop.inventory.alice?.worn?.racket; assert.equal(f.people.find((p: any) => p.id === 'alice').avatar?.worn?.racket, a, 'everybody sees it'); return a; };
    assert.equal((await go('alice', { type: 'wear', item: 'rk-soft' })).error?.code, 'forbidden', 'not hers yet');
    assert.equal(worn(), undefined, 'nothing is kept without a choice');
    assert.equal((await go('alice', { type: 'buy', item: 'rk-soft' })).ok, true);
    assert.equal(worn(), 'rk-soft', 'like a hat');
    assert.equal((await go('alice', { type: 'buy', item: 'rk-basic' })).ok, true);
    assert.equal(worn(), 'rk-soft', 'also like a hat: it stays');
    assert.equal((await go('alice', { type: 'wear', item: 'rk-basic', slot: 'hat' })).error?.message, 'This item goes in the racket slot.');
    assert.equal((await go('alice', { type: 'wear', item: 'rk-basic', slot: 'racket' })).ok, true);
    assert.equal((await go('alice', { type: 'wear', item: 'rk-basic' })).ok, true);
    assert.equal(worn(), 'rk-basic');
    assert.equal((await go('alice', { type: 'unwear', slot: 'racket' })).ok, true);
    assert.equal(worn(), undefined);
    // the apps from before: the shop's list says nothing about a slot, so they offer no button for it
    const f = doc(), racket = f.shop.catalog.find((i: any) => i.id === 'rk-soft');
    assert.deepEqual([racket.slot, racket.play], [undefined, { power: 5, control: 7, edge: 6 }]);
    assert.deepEqual(specErrors('feed', f), []);
  }
});

test('a price change reprices owned items (collectibles keep the price paid)', async () => {
  const { go, office, file } = setup();
  await go('bob', { type: 'buy', item: 'cap' });
  await go('alice', { type: 'buy_collectible', card: 'card-01' });
  const { writeFileSync, readFileSync } = await import('node:fs');
  writeFileSync(file, readFileSync(file, 'utf8') + '\nshop:\n  prices: { cap: 40 }\n');
  office.reload();
  assert.equal(office.balances().get('bob')!.spent, 40);
  assert.equal(office.balances().get('alice')!.spent, 1500);
});

test('wear and desk', async () => {
  const { go, office } = setup();
  await go('bob', { type: 'buy', item: 'beanie' });
  assert.equal((await go('bob', { type: 'wear', item: 'cap' })).error?.code, 'forbidden');
  assert.equal((await go('bob', { type: 'wear', item: 'beanie', slot: 'back' })).error?.code, 'invalid');
  assert.equal((await go('bob', { type: 'wear', item: 'beanie' })).ok, true);
  assert.equal((await go('bob', { type: 'unwear', slot: 'hat' })).ok, true);
  for (const it of ['rubber-duck', 'lava-lamp', 'book-stack', 'bonsai']) await go('alice', { type: 'buy', item: it });
  for (const it of ['rubber-duck', 'lava-lamp', 'book-stack']) assert.equal((await go('alice', { type: 'show', item: it })).ok, true);
  assert.equal((await go('alice', { type: 'show', item: 'bonsai' })).error?.code, 'invalid', 'three desk spots');
  await go('alice', { type: 'buy', item: 'big-desk' });
  assert.equal((await go('alice', { type: 'show', item: 'bonsai' })).ok, true, 'five spots with a big desk');
  assert.equal(office.store.all('SELECT * FROM shown WHERE person = ?', 'alice').length, 4);
  assert.deepEqual(feedOf(office, 'alice').shop.inventory.alice.owned, ['rubber-duck', 'lava-lamp', 'book-stack', 'bonsai', 'big-desk'],
    'owned in the order bought: clients show the newest when the person has not chosen');
});

test('donations stop at the goal', async () => {
  const { go, office, A, as } = setup();
  const r = await A.apply(as('alice'), { spec: SPEC, id: 'donate-goal-0001', type: 'donate', upgrade: 'living-wall', coins: 500 } as never);
  assert.equal(r.ok, true);
  assert.equal(office.balances().get('alice')!.spent, 180, 'only what the goal still needed');
  const ev = office.store.event('office:donate:donate-goal-0001');
  assert.match(String(ev?.text), /unlocked \u2068Living wall\u2069 for the office!$/, 'the gift that reaches the goal says so');
  assert.equal(ev?.subject?.ref, 'living-wall');
  assert.equal((await go('bob', { type: 'donate', upgrade: 'living-wall', coins: 5 })).error?.code, 'invalid');
});

test('focus rooms: level, days ahead, taken rooms', async () => {
  const { go } = setup();
  assert.equal((await go('bob', { type: 'rent_room', room: 'focus-1' })).error?.code, 'level_too_low');
  assert.equal((await go('alice', { type: 'rent_room', room: 'focus-1', days: 2 })).ok, true);
  assert.equal((await go('alice', { type: 'rent_room', room: 'focus-1', days: 2 })).error?.code, 'invalid', 'at most 3 days ahead');
  assert.equal((await go('alice', { type: 'rent_room', room: 'focus-1', days: 1 })).ok, true);
});

test('hello: newcomers only, once, 0 to 50 coins', async () => {
  const { go, office } = setup({ people: [
    { id: 'alice', kind: 'human', name: 'Alice', joined_at: '2026-01-01T00:00:00Z', identities: { demo: 'alice' } },
    { id: 'bob', kind: 'human', name: 'Bob', joined_at: '2026-01-01T00:00:00Z', identities: { demo: 'bob' } },
    { id: 'carol', kind: 'human', name: 'Carol', joined_at: '2026-11-30T00:00:00Z', identities: { demo: 'carol' } },
  ] });
  assert.equal((await go('alice', { type: 'hello', person: 'bob', coins: 10 })).error?.code, 'invalid');
  assert.equal((await go('alice', { type: 'hello', person: 'carol', coins: 60 })).error?.code, 'invalid');
  assert.equal((await go('alice', { type: 'hello', person: 'carol', coins: 30 })).ok, true);
  assert.equal((await go('alice', { type: 'hello', person: 'carol', coins: 5 })).error?.code, 'invalid', 'once');
  assert.equal(office.balances().get('carol')!.gifts, 30);
  assert.equal(office.balances().get('alice')!.spent, 30);
  // the feed's hello event carries the newcomer's gift (clients fly the coins over)
  const feed: any = snapshot({ office, viewer: { person: 'alice', member: true, admin: false }, base: 'http://localhost', now: office.now() });
  const ev = (feed.events as any[]).find((e) => e.kind === 'hello');
  assert.deepEqual(ev?.score, { person: 'carol', coins: 30, rule: 'hello' });
});

test('matches: clean desk, stakes, ghost matches, pot, review debt', async () => {
  const { go, office, clock } = setup();
  office.ingest('hook', { events: [], open: [{ id: 'w', from: 'demo:carol', to: ['demo:bob'], since: Date.parse('2026-12-02T11:00:00Z') }], presence: [{ identity: 'demo:bob', lastActive: Date.parse('2026-12-02T11:59:00Z') }] } as never);
  assert.equal((await go('alice', { type: 'challenge', person: 'bob', stake: 10 })).error?.code, 'locked', 'someone waits on bob');
  office.ingest('hook', { events: [], close: [{ id: 'w', why: 'answered', at: Date.parse('2026-12-02T11:30:00Z') }] } as never);
  assert.equal((await go('alice', { type: 'challenge', person: 'bob', stake: 600 })).error?.code, 'invalid');
  const ch = await go('alice', { type: 'challenge', person: 'bob', stake: 50 });
  assert.equal(ch.ok, true);
  const id = String(office.store.get('SELECT id FROM challenges')!.id);
  assert.equal((await go('alice', { type: 'match_result', match: id, winner: 'alice' })).error?.code, 'invalid', 'ghost match not open yet');
  clock.add(4 * 60_000);
  const res = await go('alice', { type: 'match_result', match: id, winner: 'alice', score: '3-1' });
  assert.equal(res.ok, true);
  assert.equal(office.balances().get('bob')!.gifts, 100 - 50);
  assert.equal(office.balances().get('alice')!.gifts, 4000 + 50);
  assert.equal((await go('bob', { type: 'match_result', match: id, winner: 'bob' })).error?.code, 'invalid', 'settled once');
  // the loser reviews the winner's PR within 2 hours: +4 coins
  office.ingest('hook', { events: [{ id: 'rv', kind: 'approved', at: new Date(clock.now() + 60_000).toISOString(), actor: 'demo:bob', scope: 'open-room', subject: { kind: 'pull_request', ref: 'web#7', author: 'demo:alice' } }] });
  assert.equal(office.balances().get('bob')!.gifts, 54);
});

test('matches: in an office whose only source is its own board, the debt is a review of the winner\'s work', async () => {
  const { go, office, clock } = setup({ sources: [] });
  assert.equal((await go('alice', { type: 'challenge', person: 'bob', stake: 50 })).ok, true);
  const id = String(office.store.get('SELECT id FROM challenges')!.id);
  clock.add(4 * 60_000);
  assert.equal((await go('alice', { type: 'match_result', match: id, winner: 'alice', score: '3-1' })).ok, true);
  office.ingest('board', { events: [{ id: 'ap', kind: 'approved', at: new Date(clock.now() + 60_000).toISOString(), actor: 'bob', scope: 'board', subject: { kind: 'thread', ref: 't1', author: 'alice' } }] } as never);
  assert.equal(office.store.get("SELECT text FROM ledger WHERE rule = 'review_owed_paid'")?.text, "\u2068Padel\u2069 debt paid: reviewed \u2068Alice\u2069's work");
});

test('collectibles: one owner, seasons open in order, three cards give a room for good', async () => {
  const { go, office } = setup({ opening: { at: '2026-12-01T00:00:00Z', balances: { alice: { xp: 100, gifts: 30000 }, bob: { xp: 10, gifts: 5000 } } } });
  assert.equal((await go('alice', { type: 'buy_collectible', card: 'card-s2-01' })).error?.code, 'season_locked');
  for (const c of ['card-01', 'card-02', 'card-03']) assert.equal((await go('alice', { type: 'buy_collectible', card: c })).ok, true);
  assert.equal((await go('bob', { type: 'buy_collectible', card: 'card-01' })).error?.code, 'sold_out');
  const room = office.store.get('SELECT * FROM rooms WHERE holder = ?', 'alice');
  assert.equal(Number(room!.permanent), 1);
  for (const c of ['card-04', 'card-05', 'card-06', 'card-07', 'card-08']) await go('alice', { type: 'buy_collectible', card: c });
  assert.equal((await go('bob', { type: 'buy_collectible', card: 'card-s2-01' })).ok, true, 'season 2 opens');
  assert.equal(office.balances().get('alice')!.spent, 8 * 1500);
});

test('the same id applies once; other people cannot reuse it; signed-out viewers cannot act', async () => {
  const { A, office } = setup();
  const req = { spec: SPEC, id: 'same-id-123', type: 'buy', item: 'cap' };
  const a = await A.apply({ person: 'bob', member: true, admin: false }, req as never);
  const b = await A.apply({ person: 'bob', member: true, admin: false }, req as never);
  assert.equal(a.ok, true);
  assert.equal(b.duplicate, true);
  assert.equal(office.balances().get('bob')!.spent, 25);
  assert.equal((await A.apply({ person: 'carol', member: true, admin: false }, req as never)).ok, false);
  assert.equal((await A.apply({ person: null, member: false, admin: false }, { ...req, id: 'other-id-123' } as never)).error?.code, 'forbidden');
});

test('a collector who waits for a room gets the next free one; the wait does not block free rooms for good', async () => {
  const { go, office, clock } = setup({
    opening: { at: '2026-12-01T00:00:00Z', balances: { alice: { xp: 1300, gifts: 30000 }, bob: { xp: 1300, gifts: 500 }, carol: { xp: 1300, gifts: 500 } } },
    shop: { rooms: { list: [{ id: 'focus-1', price_per_day: 40, level_min: 6 }, { id: 'focus-2', price_per_day: 40, level_min: 6 }] } },
  });
  assert.equal((await go('bob', { type: 'rent_room', room: 'focus-1', days: 1 })).ok, true);
  assert.equal((await go('carol', { type: 'rent_room', room: 'focus-2', days: 1 })).ok, true);
  for (const c of ['card-01', 'card-02', 'card-03']) assert.equal((await go('alice', { type: 'buy_collectible', card: c })).ok, true);
  assert.deepEqual(office.store.kv('rooms:queue', []), ['alice'], 'every room is taken: alice waits');
  assert.equal((await go('bob', { type: 'rent_room', room: 'focus-1', days: 1 })).error?.code, 'room_taken', 'while she waits, no rent is made longer');
  clock.add(25 * 3_600_000);
  office.tick();
  const mine = office.store.get('SELECT * FROM rooms WHERE holder = ?', 'alice');
  assert.equal(mine?.room, 'focus-1', 'the first free room goes to the collector who waits');
  assert.equal(Number(mine?.permanent), 1);
  assert.deepEqual(office.store.kv('rooms:queue', []), [], 'and she leaves the queue');
  assert.equal((await go('bob', { type: 'rent_room', room: 'focus-2', days: 1 })).ok, true, 'nobody waits: free rooms can be rented again');
});

test('a collector who rents a room keeps it for good', async () => {
  const { go, office } = setup({
    opening: { at: '2026-12-01T00:00:00Z', balances: { alice: { xp: 1300, gifts: 30000 } } },
    shop: { rooms: { list: [{ id: 'focus-1', price_per_day: 40, level_min: 6 }] } },
  });
  assert.equal((await go('alice', { type: 'rent_room', room: 'focus-1', days: 1 })).ok, true);
  for (const c of ['card-01', 'card-02', 'card-03']) assert.equal((await go('alice', { type: 'buy_collectible', card: c })).ok, true);
  const mine = office.store.get('SELECT * FROM rooms WHERE holder = ?', 'alice');
  assert.equal(Number(mine?.permanent), 1, 'her own room becomes hers for good');
  assert.deepEqual(office.store.kv('rooms:queue', []), [], 'she does not wait for a room');
});

test('an action and its stored result commit together: a failure before the result is kept undoes the action', async () => {
  const { A, as, office } = setup();
  const S = office.store;
  const funded = () => Number(S.get("SELECT funded FROM upgrades WHERE id = 'living-wall'")?.funded || 0);
  const coins0 = office.balances().get('alice')!.coins;
  const req = { spec: SPEC, id: 'donate-once-0001', type: 'donate', upgrade: 'living-wall', coins: 10 };
  // the store fails while keeping the result (as a crash at that moment would)
  const put = S.putAction.bind(S);
  S.putAction = () => { throw new Error('made-up disk failure'); };
  const first = await A.apply(as('alice'), req as never).catch((e: unknown) => ({ thrown: e }));
  S.putAction = put;
  assert.ok(!('ok' in first) || first.ok === false, 'the first try did not succeed');
  // the client retries with the same id
  const again = await A.apply(as('alice'), req as never);
  assert.equal(again.ok, true);
  assert.equal(funded(), 10, 'the donation counts once');
  assert.equal(office.balances().get('alice')!.coins, coins0 - 10, 'the coins are spent once');
  const third = await A.apply(as('alice'), req as never);
  assert.equal(third.duplicate, true, 'from now on the same id answers the stored result');
  assert.equal(funded(), 10);
});

// ---- match results: the reference game's rule (the first report settles; ghost matches), plus a dispute rule ----
const feedOf = (office: ReturnType<typeof setup>['office'], person: string): any => snapshot({ office, viewer: { person, member: true, admin: false }, base: 'http://localhost', now: office.now() });
async function liveMatch(stake = 50) {
  const t = setup();
  assert.equal((await t.go('alice', { type: 'challenge', person: 'bob', stake })).ok, true);
  const id = String(t.office.store.get('SELECT id FROM challenges')!.id);
  assert.equal((await t.go('bob', { type: 'accept', challenge: id })).ok, true);
  return { ...t, id, coins: (p: string) => t.office.balances().get(p)!.coins };
}

test('ghost matches follow the reference: the opponent is away only when neither active nor seen for 30 minutes', async () => {
  const { go, office } = setup();
  const now = office.now();
  // bob is online (seen a minute ago) but has not done anything for two hours
  office.ingest('hook', { events: [], presence: [{ identity: 'demo:bob', lastSeen: now - 60_000, lastActive: now - 2 * 3_600_000 }] } as never);
  await go('alice', { type: 'challenge', person: 'bob', stake: 10 });
  const id = String(office.store.get('SELECT id FROM challenges')!.id);
  assert.equal((await go('alice', { type: 'match_result', match: id, winner: 'alice' })).error?.code, 'invalid', 'bob is around: no ghost match in the first minutes');
  // bob was neither active nor seen for an hour: he is away, so the ghost match opens at once
  const t = setup();
  t.office.ingest('hook', { events: [], presence: [{ identity: 'demo:bob', lastSeen: now - 3_600_000, lastActive: now - 3_600_000 }] } as never);
  await t.go('alice', { type: 'challenge', person: 'bob', stake: 10 });
  const id2 = String(t.office.store.get('SELECT id FROM challenges')!.id);
  assert.equal((await t.go('alice', { type: 'match_result', match: id2, winner: 'alice' })).ok, true);
});

test('a live match: two different winners mean no result and no coins', async () => {
  const { go, office, clock, id, coins } = await liveMatch();
  const before = { alice: coins('alice'), bob: coins('bob') };
  assert.equal((await go('alice', { type: 'match_result', match: id, winner: 'alice', score: '3-1' })).ok, true);
  assert.equal(coins('alice'), before.alice + 50, 'the first report settles at once, as in the reference game');
  assert.equal(feedOf(office, 'carol').matches.champion, 'alice');
  assert.equal((await go('alice', { type: 'match_result', match: id, winner: 'alice' })).error?.code, 'invalid', 'one report per player');
  clock.add(60_000);
  const other = await go('bob', { type: 'match_result', match: id, winner: 'bob' });
  assert.equal(other.ok, true);
  assert.equal(coins('alice'), before.alice, 'the pot goes back');
  assert.equal(coins('bob'), before.bob);
  const m = feedOf(office, 'carol');
  assert.deepEqual(specErrors('feed', m), []);
  assert.equal(m.matches.results.length, 0, 'no result');
  assert.equal(m.matches.champion, undefined, 'no champion from a disputed match');
  assert.equal(m.matches.challenges.find((c: any) => c.id === id)?.state, 'played');
  assert.equal(m.events.filter((e: any) => e.kind === 'match_result').length, 0, 'the result line is gone');
  assert.equal(office.store.get('SELECT state FROM owes WHERE id = ?', `o_${id}`)?.state, 'void', 'no review is owed');
  assert.equal((await go('alice', { type: 'match_result', match: id, winner: 'bob' })).error?.code, 'invalid', 'no more reports');
  assert.equal(coins('alice'), before.alice);
});

test('a live match: the other player naming the same winner confirms it; a dispute comes in time or not at all', async () => {
  const a = await liveMatch();
  await a.go('alice', { type: 'match_result', match: a.id, winner: 'bob' });
  const pot = a.coins('bob');
  assert.equal((await a.go('bob', { type: 'match_result', match: a.id, winner: 'bob' })).ok, true);
  assert.equal(a.coins('bob'), pot, 'a confirmation changes nothing');
  assert.equal(feedOf(a.office, 'carol').matches.results.length, 1);

  const b = await liveMatch();
  await b.go('alice', { type: 'match_result', match: b.id, winner: 'alice' });
  b.clock.add(25 * 3_600_000);
  assert.equal((await b.go('bob', { type: 'match_result', match: b.id, winner: 'bob' })).error?.code, 'invalid', 'after challenge_expires_hours the result stands');
  assert.equal(feedOf(b.office, 'carol').matches.results.length, 1);
});

test('matches: a busy opponent is refused, as in the reference game (both players are checked)', async () => {
  const { go } = setup({ opening: { at: '2026-12-01T00:00:00Z', balances: { alice: { gifts: 400 }, bob: { gifts: 400 }, carol: { gifts: 400 } } } });
  assert.equal((await go('alice', { type: 'challenge', person: 'bob', stake: 20 })).ok, true);
  const r = await go('carol', { type: 'challenge', person: 'bob', stake: 20 });
  assert.equal(r.error?.code, 'invalid');
  assert.equal(r.error?.message, '\u2068Bob\u2069 is already in a match.');
  assert.equal((await go('bob', { type: 'challenge', person: 'carol', stake: 20 })).error?.message, 'You are already in a match.');
});

test("matches: the feed's rules, stakes and pot, the champion's end, the debt with the winner's pull request, the game's words", async () => {
  const { go, office, clock, id } = await liveMatch(30);
  const prAt = new Date(clock.now() - 3_600_000).toISOString();
  office.ingest('hook', { events: [
    { id: 'pr-open', kind: 'merged', at: prAt, actor: 'demo:alice', scope: 'open-room', subject: { kind: 'pull_request', ref: 'web#9', title: 'Padel court', author: 'demo:alice' } },
    { id: 'pr-secret', kind: 'merged', at: new Date(clock.now() - 1_800_000).toISOString(), actor: 'demo:alice', scope: 'secret-room', subject: { kind: 'pull_request', ref: 'core#2', title: 'Secret thing', author: 'demo:alice' } },
  ] });
  const r = await go('alice', { type: 'match_result', match: id, winner: 'alice', score: '7–3', mode: 'live' });
  assert.equal(r.ok, true);
  const m = feedOf(office, 'carol');
  assert.deepEqual(specErrors('feed', m), []);
  const res = m.matches.results[0];
  assert.equal(res.match, id);
  assert.equal(res.stake, 30);
  assert.equal(res.pot, 30);
  assert.equal(res.live, true);
  assert.equal(res.ghost, undefined);
  assert.equal(res.score, '7–3');
  assert.equal(m.matches.champion, 'alice');
  assert.equal(Date.parse(m.matches.champion_until), clock.now() + 24 * 3_600_000);
  assert.deepEqual(m.matches.rules, { stake_min: 1, stake_max: 500, clean_desk: true, challenge_expires_hours: 24, ghost_after_minutes: 3, away_minutes: 30, champion_hours: 24, review_owed_hours: 2, review_reward_coins: 4 });
  const owe = m.matches.owes[0];
  assert.equal(owe.person, 'bob');
  assert.equal(owe.to, 'alice');
  assert.equal(owe.match, id);
  assert.equal(owe.state, 'open');
  assert.equal(Date.parse(owe.until), clock.now() + 2 * 3_600_000);
  // the winner's newest pull request is in a private room: carol sees that there is one, alice sees which
  assert.deepEqual(owe.pr, { kind: 'pull_request', redacted: true });
  assert.equal(feedOf(office, 'alice').matches.owes[0].pr.ref, 'core#2');
  const texts = office.store.all("SELECT rule, text FROM ledger WHERE rule IN ('match_won','match_lost') ORDER BY rule DESC").map((x) => String(x.text));
  assert.deepEqual(texts, ['\u2068Padel\u2069: beat \u2068Bob\u2069 7–3', '\u2068Padel\u2069: lost to \u2068Alice\u2069']);
  // bob reviews one of alice's pull requests in time: the debt is paid, in the game's words
  office.ingest('hook', { events: [{ id: 'rv9', kind: 'approved', at: new Date(clock.now() + 60_000).toISOString(), actor: 'demo:bob', scope: 'open-room', subject: { kind: 'pull_request', ref: 'web#9', author: 'demo:alice' } }] });
  assert.equal(office.store.get("SELECT text FROM ledger WHERE rule = 'review_owed_paid'")?.text, "\u2068Padel\u2069 debt paid: reviewed \u2068Alice\u2069's PR");
  assert.equal(feedOf(office, 'carol').matches.owes[0].state, 'paid');
});

test('matches: a report against the computer never disputes; the first report settles, as in the reference game', async () => {
  // both fell back to the computer after the live lobby: each played their own match
  const a = await liveMatch();
  assert.equal((await a.go('bob', { type: 'match_result', match: a.id, winner: 'bob', score: '7–5', mode: 'ai' })).ok, true);
  const coins = { alice: a.coins('alice'), bob: a.coins('bob') };
  const second = await a.go('alice', { type: 'match_result', match: a.id, winner: 'alice', score: '7–2', mode: 'ai' });
  assert.equal(second.error?.message, 'This match is already settled.');
  assert.deepEqual({ alice: a.coins('alice'), bob: a.coins('bob') }, coins, 'nothing moves');
  const m = feedOf(a.office, 'carol').matches;
  assert.equal(m.results.length, 1);
  assert.equal(m.results[0].live, undefined, 'a match against the computer is not live');
  // a live result cannot be voided by a report from a match against the computer
  const b = await liveMatch();
  assert.equal((await b.go('alice', { type: 'match_result', match: b.id, winner: 'alice', mode: 'live' })).ok, true);
  assert.equal((await b.go('bob', { type: 'match_result', match: b.id, winner: 'bob', mode: 'ai' })).error?.message, 'This match is already settled.');
  assert.equal(feedOf(b.office, 'carol').matches.results.length, 1);
  // a ghost result says so in the ledger and in the feed
  const c = setup();
  await c.go('alice', { type: 'challenge', person: 'bob', stake: 10 });
  const gid = String(c.office.store.get('SELECT id FROM challenges')!.id);
  c.clock.add(4 * 60_000);
  assert.equal((await c.go('alice', { type: 'match_result', match: gid, winner: 'alice', score: '7–4', mode: 'ghost' })).ok, true);
  assert.equal(c.office.store.get("SELECT text FROM ledger WHERE rule = 'match_won'")?.text, '\u2068Padel\u2069: beat \u2068Bob\u2069 7–4 (ghost match)');
  const g = feedOf(c.office, 'carol').matches.results[0];
  assert.equal(g.ghost, true);
  assert.equal(g.live, undefined);
});

// ---- a friendly game: two people without a coin play (every club, unless its catalogue says no) ----

/** A club whose people have no coins yet: Carol has 60, the others none. */
const club = (over: Record<string, unknown> = {}) => setup({ office: { theme: 'padel' }, opening: { at: '2026-12-01T00:00:00Z', balances: { carol: { gifts: 60 } } }, ...over });
const lastMatch = (t: ReturnType<typeof setup>): string => String(t.office.store.get('SELECT id FROM challenges ORDER BY at DESC, rowid DESC LIMIT 1')!.id);

test('a friendly game: two people without coins play in a club; it has a result, and nothing is paid, owed or crowned', async () => {
  const t = club(), { go, office } = t;
  const coins = () => ['alice', 'bob'].map((p) => office.balances().get(p)?.coins ?? 0);
  assert.deepEqual(coins(), [0, 0]);
  assert.equal(feedOf(office, 'alice').matches.rules.friendly, true, 'the apps hear that a bet is not needed');
  assert.equal((await go('alice', { type: 'challenge', person: 'bob', stake: 5 })).error?.code, 'not_enough_coins', 'a bet needs coins, as before');
  assert.equal((await go('alice', { type: 'challenge', person: 'bob' })).error?.code, 'not_enough_coins', 'no stake is the smallest bet, as before');
  assert.equal((await go('alice', { type: 'challenge', person: 'bob', stake: 0 })).ok, true);
  const id = lastMatch(t);
  assert.equal((await go('carol', { type: 'challenge', person: 'bob', stake: 0 })).error?.message, '\u2068Bob\u2069 is already in a match.', 'one match at a time');
  assert.equal((await go('bob', { type: 'accept', challenge: id })).ok, true);
  assert.equal((await go('alice', { type: 'match_result', match: id, winner: 'bob', score: '7–3', mode: 'live' })).ok, true);
  const m = feedOf(office, 'carol');
  assert.deepEqual(specErrors('feed', m), []);
  const [res] = m.matches.results;
  assert.deepEqual([res.winner, res.loser, res.score, res.stake, res.pot, res.live], ['bob', 'alice', '7–3', 0, 0, true]);
  assert.deepEqual([m.matches.champion, m.matches.owes], [undefined, []], 'no crown, no debt');
  assert.deepEqual(coins(), [0, 0]);
  assert.equal(office.store.get("SELECT 1 FROM ledger WHERE rule LIKE 'match%'"), undefined, 'no line in anybody\'s score');
  assert.equal(m.events.some((e: any) => e.kind === 'match_result' && e.actor === 'bob'), true, 'and everyone reads who won');
  // the other player may still say that it ended the other way: no result then
  assert.equal((await go('bob', { type: 'match_result', match: id, winner: 'alice' })).ok, true);
  assert.equal(feedOf(office, 'carol').matches.results.length, 0);
});

test('a friendly game keeps the crown where it is, and the other rules of a challenge hold for it', async () => {
  const t = club({ opening: { at: '2026-12-01T00:00:00Z', balances: { alice: { gifts: 40 }, bob: { gifts: 40 } } } }), { go, office, clock } = t;
  const play = async (a: string, b: string, stake: number, winner: string) => {
    assert.equal((await go(a, { type: 'challenge', person: b, stake })).ok, true);
    const id = lastMatch(t);
    assert.equal((await go(b, { type: 'accept', challenge: id })).ok, true);
    assert.equal((await go(a, { type: 'match_result', match: id, winner })).ok, true);
    clock.add(60_000);
  };
  await play('alice', 'bob', 10, 'alice');
  const crown = feedOf(office, 'carol').matches;
  assert.equal(crown.champion, 'alice');
  // more friendly games than the feed lists results: the crown stays Alice's, for as long as it was
  for (let i = 0; i < 21; i++) await play('bob', 'carol', 0, 'carol');
  const after = feedOf(office, 'carol').matches;
  assert.deepEqual([after.champion, after.champion_until], ['alice', crown.champion_until]);
  assert.equal(after.results.every((r: any) => r.stake === 0), true);
  // nobody may challenge, or be challenged, while someone waits on them; an agent does not play
  office.ingest('hook', { events: [], open: [{ id: 'w', from: 'demo:carol', to: ['demo:bob'], since: clock.now() }] } as never);
  assert.equal((await go('alice', { type: 'challenge', person: 'bob', stake: 0 })).error?.code, 'locked');
  assert.equal((await go('bob', { type: 'challenge', person: 'alice', stake: 0 })).error?.code, 'locked');
  assert.equal((await go('carol', { type: 'challenge', person: 'alice-bot', stake: 0 })).ok, false);
});

test('friendly games are a club\'s: an office has none, unless its catalogue says yes; a catalogue may say no to a club too', async () => {
  const office = setup();
  assert.equal((await office.go('alice', { type: 'challenge', person: 'bob', stake: 0 })).error?.message, 'Bet 1 to 500 coins.', 'an office is as it was');
  assert.equal('friendly' in feedOf(office.office, 'alice').matches.rules, false);
  const yes = setup({ shop: { matches: { friendly: true } } });
  assert.equal((await yes.go('alice', { type: 'challenge', person: 'bob', stake: 0 })).ok, true);
  const no = club({ shop: { matches: { friendly: false } } });
  assert.equal((await no.go('alice', { type: 'challenge', person: 'bob', stake: 0 })).error?.code, 'invalid');
  assert.equal('friendly' in feedOf(no.office, 'alice').matches.rules, false);
});

// ---- Ask why: a question about one's own score, answered from one's own lines and the rules ----

test('ask why: what a named pull request paid, why another did not, the daily limit, and only the asker sees it', async () => {
  const { go, office, clock } = setup();
  const at = new Date(clock.now() - 3_600_000).toISOString();
  office.ingest('hook', { events: [
    { id: 'm7', kind: 'merged', at, actor: 'demo:alice', scope: 'open-room', subject: { kind: 'pull_request', ref: 'web#7', title: 'Faster feed', author: 'demo:bob' } },
    { id: 'a8', kind: 'approved', at, actor: 'demo:bob', scope: 'open-room', subject: { kind: 'pull_request', ref: 'web#8', author: 'demo:bob' } },
  ] });
  const paid = await go('bob', { type: 'ask_why', text: 'Did my merge of web#7 pay?' });
  assert.equal(paid.ok, true);
  let mine = feedOf(office, 'bob').scores.bob;
  assert.equal(mine.asks.length, 1);
  assert.equal(mine.asks[0].state, 'answered');
  assert.match(mine.asks[0].answer, /web#7 \(Faster feed\).*paid you \+5 XP/s);
  assert.equal(mine.asks_left, 4);
  await go('bob', { type: 'ask_why', text: 'why no XP for approving #8?' });
  mine = feedOf(office, 'bob').scores.bob;
  assert.match(mine.asks[1].answer, /your own work/, 'an approval of your own pull request does not pay, and the answer says so');
  assert.equal(feedOf(office, 'alice').scores.bob.asks, undefined, 'nobody else sees the questions');
  assert.deepEqual(specErrors('feed', feedOf(office, 'bob')), []);
  for (const text of ['How am I doing?', 'How do waits cost me?', 'How do waits cost me?']) assert.equal((await go('bob', { type: 'ask_why', text })).ok, true);
  assert.match(feedOf(office, 'bob').scores.bob.asks[2].answer, /In the last 7 days you earned 5 XP \(5 XP from merged pull requests\)/, 'the week\'s work, not the carried-over XP');
  const sixth = await go('bob', { type: 'ask_why', text: 'One more?' });
  assert.equal(sixth.error?.code, 'rate_limited');
  assert.equal(feedOf(office, 'bob').scores.bob.asks_left, 0);
  assert.equal(feedOf(office, 'bob').scores.bob.asks.length, 5, 'the latest five');
  assert.match(feedOf(office, 'bob').scores.bob.asks[4].answer, /costs 1 XP an hour after 4 free work hours/);
  clock.add(86_400_000);
  assert.equal(feedOf(office, 'bob').scores.bob.asks_left, 5, 'a new day, five more');
  assert.equal((await go('bob', { type: 'ask_why', text: 'x'.repeat(301) })).error?.code, 'invalid');
});

test('an idea and a question keep no control characters, as a post on the board', async () => {
  const { office, go } = setup();
  assert.equal((await go('bob', { type: 'request', kind: 'feature', text: ' A coffee\u0000 machine\u0007,\r\nplease\u007f. ' })).ok, true);
  const idea = office.store.get("SELECT title, body FROM news WHERE kind = 'request' AND by = 'bob'");
  assert.deepEqual({ ...idea }, { title: 'A coffee machine,\nplease.', body: 'A coffee machine,\nplease.' });
  assert.equal((await go('bob', { type: 'ask_why', text: 'How am\u0000 I\u001b doing?\u0008' })).ok, true);
  assert.equal(office.store.get("SELECT question FROM asks WHERE person = 'bob'")?.question, 'How am I doing?');
  // only control characters: nothing to keep
  assert.equal((await go('bob', { type: 'request', kind: 'feature', text: '\u0000\u0001' })).error?.code, 'invalid');
  assert.equal((await go('bob', { type: 'ask_why', text: '\u0007' })).error?.code, 'invalid');
});

test('not paid: this week\'s work that earned nothing, and why; a private line keeps its words to its readers', async () => {
  const { office, clock } = setup();
  const at = new Date(clock.now() - 3_600_000).toISOString();
  office.ingest('hook', { events: [
    // alice merges bob's pull request: the merge pays bob, its author
    { id: 'm7', kind: 'merged', at, actor: 'demo:alice', scope: 'open-room', subject: { kind: 'pull_request', ref: 'web#7', title: 'Faster feed', author: 'demo:bob' } },
    { id: 'a8', kind: 'approved', at, actor: 'demo:bob', scope: 'open-room', subject: { kind: 'pull_request', ref: 'web#8', author: 'demo:bob' } },
    { id: 'a9', kind: 'approved', at, actor: 'demo:alice', scope: 'secret-room', subject: { kind: 'pull_request', ref: 'core#9', title: 'Secret thing', author: 'demo:alice' } },
    { id: 'p1', kind: 'post', at, actor: 'demo:alice', scope: 'open-room', text: 'Morning all' },
    { id: 'p2', kind: 'post', at, actor: 'demo:alice', scope: 'open-room', text: 'Lunch?' },
  ] });
  const f = feedOf(office, 'alice');
  const alice = f.scores.alice.not_paid as Array<Record<string, unknown>>, bob = f.scores.bob.not_paid as Array<Record<string, unknown>>;
  assert.ok(alice.some((l) => l.text === 'Merged web#7' && /pays the work's author \(\u2068Bob\u2069\)/.test(String(l.why))), 'merging someone else\'s work pays its author');
  assert.ok(alice.some((l) => l.text === 'Approved core#9' && /your own work/.test(String(l.why))));
  assert.ok(bob.some((l) => l.text === 'Approved web#8' && /your own work/.test(String(l.why))));
  assert.equal(bob.some((l) => String(l.text).startsWith('Merged')), false, 'the merge paid bob');
  assert.deepEqual(alice.at(-1), { text: '2 other posts and replies this week', why: 'plain posts and replies earn nothing', count: 2 });
  assert.deepEqual(specErrors('feed', f), []);
  // bob may not read the secret room: alice's line from there has none of its own words
  const hidden = (feedOf(office, 'bob').scores.alice.not_paid as Array<Record<string, unknown>>).filter((l) => l.redacted);
  assert.equal(hidden.length, 1);
  assert.equal(hidden[0].text, undefined);
  assert.equal(JSON.stringify(hidden).includes('core#9'), false);
  clock.add(8 * 86_400_000);
  assert.equal(feedOf(office, 'alice').scores.alice.not_paid, undefined, 'a week later the list is empty');
});

test('agents watch the office: an agent never spends or bets coins; people do', async () => {
  const people = [...BASE_CONFIG.people, { id: 'desk', kind: 'agent', name: 'Desk', identities: { demo: 'desk' } }];
  const { go, office } = setup({ people, opening: { at: '2026-12-01T00:00:00Z', balances: { alice: { xp: 1300, gifts: 4000 }, bob: { xp: 200, gifts: 100 }, desk: { xp: 500, gifts: 500 } } } });
  const view = (p: string): any => snapshot({ office, viewer: { person: p, member: true, admin: false }, base: 'http://localhost', now: office.now() });
  const can: string[] = view('desk').viewer.can;
  for (const a of ['buy', 'buy_collectible', 'donate', 'rent_room', 'hello', 'challenge', 'accept']) assert.ok(!can.includes(a), `an agent is not offered ${a}`);
  assert.ok(can.includes('clap') && can.includes('wear'), 'an agent still claps, and wears what it has');
  assert.ok(view('alice').viewer.can.includes('buy'), 'a person can buy');
  const r = await go('desk', { type: 'buy', item: 'cap' });
  assert.equal(r.error?.code, 'forbidden');
  assert.match(String(r.error?.message), /only people spend/);
  assert.equal(office.balances().get('desk')!.spent, 0, 'nothing was spent');
  const bet = await go('alice', { type: 'challenge', person: 'desk', stake: 10 });
  assert.equal(bet.error?.code, 'invalid');
  assert.match(String(bet.error?.message), /agents do not bet/);
});

test('the office names its cards: collectibles name and icon reach the feed', () => {
  const { office } = setup({ shop: { collectibles: { name: 'Trading Cards', icon: '🎴' } } });
  const feed: any = snapshot({ office, viewer: { person: 'alice', member: true, admin: false }, base: 'http://localhost', now: office.now() });
  assert.equal(feed.collectibles.name, 'Trading Cards');
  assert.equal(feed.collectibles.icon, '🎴');
  assert.equal(feed.collectibles.rules.room_for_cards, 3, 'the default catalogue still gives a room for 3 cards');
  assert.ok(feed.collectibles.cards.length > 0, 'and its cards');
  assert.deepEqual(specErrors('feed', feed), []);
  const plain: any = snapshot({ office: setup().office, viewer: { person: 'alice', member: true, admin: false }, base: 'http://localhost', now: office.now() });
  assert.equal(plain.collectibles.name, undefined, 'an office that does not name them sends no name');
});
