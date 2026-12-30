// A new member never takes the id of a person an admin removed, nor an id the world's store keeps anything of
// (spec/docs/privacy.md, item 11; src/person-history.ts, src/board/agent-ids.ts): what a person did stays with their
// id, and someone new with the same name or login gets the next free one (name-2), with nothing of theirs. An agent's
// id stays covered as before. Made-up people.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { testOffice } from './helpers.ts';
import { WORLD_LIMITS, type SqlValue } from '../src/db/driver.ts';
import { nodeSqliteCanLimit, openNodeSqlite } from '../src/db/node-sqlite.ts';
import type { Office } from '../src/office.ts';
import { adminEdit } from '../src/admin.ts';
import { startServer } from '../src/http.ts';
import { freeAgentId, takenIds } from '../src/board/agent-ids.ts';
import { HISTORY, NO_PERSON, hasHistory } from '../src/person-history.ts';
import { personId } from '../src/github-app.ts';
import { getMatch, insertMatch, type MatchSide } from '../src/matches/store.ts';

/** A padel world (the sport rules: real minutes earn XP; proofs on the board). */
const world = () => testOffice({ office: { theme: 'padel' }, server: { port: 0 } }, '2026-12-08T10:00:00Z');
const hc = (date: string, active_minutes: number) => ({ date, active_minutes });

/** Posts of `person` on the board, as the apps send them: a thread, and in a world that counts activity a proof. */
async function posts(office: Office, person: string, proof = false): Promise<void> {
  const srv = await startServer(office, { port: 0, host: '127.0.0.1' });
  try {
    const post = async (path: string, body: unknown): Promise<number> =>
      (await fetch(srv.url + path, { method: 'POST', headers: { 'x-office-as': person, 'content-type': 'application/json' }, body: JSON.stringify(body) })).status;
    if (proof) assert.equal(await post('/v0/board/proofs', { date: '2026-12-08', minutes: 40, kind: 'padel', text: 'Doubles at the club' }), 201);
    assert.equal(await post('/v0/board/threads', { title: 'Saturday?', body: 'Who plays on Saturday, @alice?' }), 201);
  } finally { await srv.close(); }
}
const threadsBy = (office: Office, person: string): number => Number(office.store.get('SELECT COUNT(*) AS n FROM board_threads WHERE author = ?', person)!.n);

test('a friends\' world: Dana leaves, and another Dana joins: the new one gets dana-2, and nothing of the first Dana', async () => {
  const { office } = world();
  office.tick();
  assert.equal(office.addSignedIn('oidc', 'sub-dana-1', 'Dana'), 'dana');
  office.activity.save('dana', 'health_connect', [hc('2026-12-07', 60), hc('2026-12-08', 45)]);
  await posts(office, 'dana', true);
  office.tick();
  assert.ok(office.balances().get('dana')!.xp > 0, 'her days paid');
  // an admin removes her: the world keeps her id, and only it
  assert.equal(adminEdit(office, 'remove', { person: 'dana' }), null);
  assert.equal(office.ids.people.has('dana'), false);
  assert.deepEqual(office.overrides().removed_people, ['dana']);
  // another Dana signs in for the first time (a hosted world adds her by her name)
  const next = office.addSignedIn('oidc', 'sub-dana-2', 'Dana');
  assert.equal(next, 'dana-2');
  office.tick();
  // her days, points and posts: none of the first Dana's
  assert.deepEqual(office.activity.days(next, '2026-12-01', '2026-12-08').filter((d) => d.minutes > 0), []);
  assert.equal(office.balances().get(next)!.xp, 0);
  assert.equal(threadsBy(office, next), 0);
  assert.equal(Number(office.store.get('SELECT COUNT(*) AS n FROM proofs WHERE person = ?', next)!.n), 0);
  // the first Dana's stay under her id
  assert.equal(threadsBy(office, 'dana'), 2);
  office.close();
});

test('GitHub: someone new with a removed member\'s login gets login-2; a rename still finds the same person', async () => {
  const { office } = testOffice({ server: { port: 0 } });
  office.tick();
  assert.equal(office.addMember({ login: 'dana', id: 501, name: 'Dana', avatar_url: null }), 'dana');
  await posts(office, 'dana');
  assert.equal(adminEdit(office, 'remove', { person: 'dana' }), null);
  // GitHub gave the login to another account (its owner renamed the first one): nobody in the office has it now
  assert.equal(office.githubPerson({ login: 'dana', id: 777 }), null);
  assert.equal(office.addMember({ login: 'dana', id: 777, name: 'Dana Two', avatar_url: null }), 'dana-2');
  assert.equal(threadsBy(office, 'dana-2'), 0);
  // the new member renames their account on GitHub: found by its id, the same person
  assert.deepEqual(office.githubPerson({ login: 'dana-renamed', id: 777 }), { person: 'dana-2', rename: true });
  office.close();
});

test('removing someone with no history keeps their id taken too: one rule for every removal', () => {
  const { office } = world();
  assert.equal(office.addSignedIn('oidc', 'sub-eve-1', 'Eve'), 'eve');
  assert.equal(adminEdit(office, 'remove', { person: 'eve' }), null);
  assert.equal(office.addSignedIn('oidc', 'sub-eve-2', 'Eve'), 'eve-2');
  assert.equal(office.addSignedIn('oidc', 'sub-eve-3', 'Eve'), 'eve-3');
  assert.deepEqual(office.overrides().removed_people, ['eve']);
  office.close();
});

test('a new agent never takes a removed person\'s id either; a removed agent\'s id stays taken as before', async () => {
  const { office } = world();
  assert.equal(office.addSignedIn('oidc', 'sub-scout', 'Scout'), 'scout');
  assert.equal(adminEdit(office, 'remove', { person: 'scout' }), null);
  assert.equal(freeAgentId(office, 'scout'), 'scout-2');
  const srv = await startServer(office, { port: 0, host: '127.0.0.1' });
  try {
    const call = async (path: string, body: unknown): Promise<{ status: number; body: any }> => {
      const r = await fetch(srv.url + path, { method: 'POST', headers: { 'x-office-as': 'alice', 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return { status: r.status, body: await r.json().catch(() => null) };
    };
    const made = await call('/admin/api/agent', { name: 'Scout', owner: 'bob' });
    assert.equal(made.body.agent, 'scout-2');
    assert.equal((await call('/admin/api/remove', { person: 'scout-2' })).status, 200);
    assert.deepEqual(office.overrides().removed_agents, [{ id: 'scout-2', owner: 'bob' }]);
    assert.deepEqual(office.overrides().removed_people, ['scout'], 'an agent is no removed person');
    assert.equal(office.addSignedIn('oidc', 'sub-scout-2', 'Scout'), 'scout-3');
  } finally { await srv.close(); }
  office.close();
});

test('a record that a hand edit spoiled stops no removal: it is a list again after the next one', () => {
  const { office } = world();
  office.saveOverrides({ ...office.overrides(), removed_people: { dana: true } as any });
  assert.equal(takenIds(office).has('dana'), false);
  assert.equal(office.addSignedIn('oidc', 'sub-fay', 'Fay'), 'fay');
  assert.equal(adminEdit(office, 'remove', { person: 'fay' }), null);
  assert.deepEqual(office.overrides().removed_people, ['fay']);
  // entries that are not ids go at the next write; the ones that are stay
  office.saveOverrides({ ...office.overrides(), removed_people: [null, 5, '', 'gus', 'fay'] as any });
  assert.equal(office.addSignedIn('oidc', 'sub-hal', 'Hal'), 'hal');
  assert.equal(adminEdit(office, 'remove', { person: 'hal' }), null);
  assert.deepEqual(office.overrides().removed_people, ['gus', 'fay', 'hal']);
  assert.equal(takenIds(office).has('gus'), true);
  office.close();
});

/** Adds a row to `table` whose `column` holds `value`; its other columns that need a value get made-up ones. */
function row(office: Office, table: string, column: string, value: string, n: number): void {
  const names: string[] = [], vals: Array<string | number> = [];
  for (const c of office.store.all(`PRAGMA table_info(${table})`)) {
    if (c.name === column) { names.push(column); vals.push(value); continue; }
    if (!Number(c.notnull) && !Number(c.pk)) continue;
    names.push(String(c.name));
    vals.push(/INT|REAL/i.test(String(c.type)) ? n : `x-${n}`);
  }
  office.store.run(`INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`, ...vals);
}

test('an office that removed people before it kept their ids: an id the store keeps anything of is taken all the same', () => {
  const { office } = world();
  // one row in each column that holds a person's id, each naming a person nobody lists any more
  HISTORY.filter((c) => !c.where).forEach((c, n) => {
    const id = `ghost${n}`, where = `${c.table}.${c.column}`;
    assert.equal(takenIds(office).has(id), false, `${where}: free before`);
    row(office, c.table, c.column, c.holds === 'id' ? id : JSON.stringify([id]), n);
    assert.equal(hasHistory(office, id), true, where);
    assert.equal(personId(id, takenIds(office)), `${id}-2`, where);
  });
  // the values that keep people by id: presence, the room queue, the world matches' teams, the
  // flight's tank and crews, who built a floor, who pinged whom
  const kept: Array<[string, unknown]> = [['presence:board', { kv0: { lastSeen: 1 } }], ['presence:states', { kv1: { state: 'away', since: '2026-12-01T10:00:00Z' } }],
    ['rooms:queue', ['kv2']], ['wm:teams', { kv3: 'reds' }], ['wm:split', { kv4: 'blues' }], ['presence:here:seen', { kv5: 1 }],
    ['flight', { number: 1, want: 0, since: '2026-12-01T10:00:00Z', from: 0, carry: { kv6: 3 }, rest: 0, next: null }], ['flight:flown', [{ id: 'flight-1', by: 'kv7', crew: ['kv7', 'kv8'] }]],
    ['flight:built', [{ n: 1, hall: 'arcade', at: '2026-12-01T10:00:00Z', by: 'kv8' }]], ['pings', [{ wait: 'w1', by: 'kv9x', to: 'kv10', at: '2026-12-01T10:00:00Z' }]]];
  kept.forEach(([key, value], i) => { office.store.setKv(key, value); assert.equal(hasHistory(office, key === 'pings' ? 'kv10' : `kv${i}`), true, key); });
  // and no other one: a source's scopes may hold a name like someone's id
  office.store.setKv('scopes:hook', { kv9: { id: 'kv9' } });
  assert.equal(hasHistory(office, 'kv9'), false);
  // a newcomer named like one of them signs in
  assert.equal(office.addSignedIn('oidc', 'sub-ghost', 'Ghost0'), 'ghost0-2');
  assert.equal(office.addSignedIn('oidc', 'sub-kv', 'kv9'), 'kv9');
  office.close();
});

test('every table of the store is named: in HISTORY with the columns that hold a person\'s id, or in NO_PERSON', () => {
  const { office } = world();
  const tables = office.store.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map((r) => String(r.name));
  const listed = new Set(HISTORY.map((c) => c.table));
  for (const t of tables) assert.ok(listed.has(t) !== Object.hasOwn(NO_PERSON, t), `${t}: in HISTORY or in NO_PERSON, and only one`);
  for (const t of [...listed, ...Object.keys(NO_PERSON)]) assert.ok(tables.includes(t), `${t} is a table of the store`);
  for (const c of HISTORY) assert.ok(office.store.all(`PRAGMA table_info(${c.table})`).some((x) => x.name === c.column), `${c.table}.${c.column} is a column`);
  office.close();
});

test('where nobody left anything, a first sign-in is as before: a mention before they join, or their login\'s events, take nothing', async () => {
  const { office } = testOffice({ server: { port: 0 } });
  office.tick();
  const srv = await startServer(office, { port: 0, host: '127.0.0.1' });
  try {
    const r = await fetch(`${srv.url}/v0/board/threads`, { method: 'POST', headers: { 'x-office-as': 'alice', 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Welcome', body: 'Dana starts on Monday: welcome, @dana!' }) });
    assert.equal(r.status, 201);
  } finally { await srv.close(); }
  // her GitHub work before her first sign-in, under her login (an identity, not a person id)
  office.store.putEvent('hook', { id: 'pr-1', kind: 'merged', at: '2026-12-02T09:00:00Z', actor: 'github:dana', targets: ['github:dana'] }, 'h1');
  assert.equal(office.addMember({ login: 'dana', id: 900, name: 'Dana', avatar_url: null }), 'dana');
  assert.equal(office.ids.resolve('github:dana'), 'dana', 'her work is hers');
  office.close();
});

test('a name next to an id takes nothing: a Game Master week\'s first name, a bot\'s, a team\'s; an id there still does', () => {
  // a padel world whose teams have names of their own (their ids are north and south)
  const teams = { list: [{ id: 'north', name: 'Reds', colour: '#d64541' }, { id: 'south', name: 'Blues', colour: '#2e6fd8' }] };
  const { office, clock } = testOffice({ office: { theme: 'padel' }, world: { teams }, server: { port: 0 } }, '2026-12-08T10:00:00Z');
  office.tick();
  assert.equal(office.addSignedIn('oidc', 'sub-dana-lee', 'Dana Lee'), 'dana-lee');
  // her week: 130 active minutes (a challenge), Saturday's match, and on Monday the Game Master's summary of it
  clock.set('2026-12-09T20:00:00Z');
  office.activity.save('dana-lee', 'health_connect', [hc('2026-12-08', 70), hc('2026-12-09', 60)]);
  office.tick();
  for (const at of ['2026-12-12T10:00:01Z', '2026-12-12T10:30:00Z', '2026-12-14T09:00:30Z']) { clock.set(at); office.tick(); }
  // the store keeps her first name next to her id: in the week's facts, and in the reply on her challenge
  const facts = JSON.parse(String(office.store.get("SELECT facts FROM gm_weeks WHERE week = '2026-12-14'")!.facts)) as { players: Array<{ id: string; name: string }> };
  assert.equal(facts.players.find((p) => p.id === 'dana-lee')?.name, 'Dana');
  const done = office.store.all('SELECT done FROM gm_replies').flatMap((r) => JSON.parse(String(r.done)) as Array<{ person: string; name: string }>);
  assert.ok(done.some((d) => d.person === 'dana-lee' && d.name === 'Dana'), 'the reply names her Dana');
  // a practice against the bots: the line-ups keep the teams' names and the bots'
  assert.equal(office.worldMatches.practice('dana-lee', undefined, office.now()), null);
  const sides = office.store.all('SELECT home, away FROM world_matches').flatMap((r) => [JSON.parse(String(r.home)), JSON.parse(String(r.away))] as MatchSide[]);
  assert.deepEqual([...new Set(sides.map((s) => s.name))].sort(), ['Blues', 'Bots', 'Reds']);
  const bot = sides.flatMap((s) => s.players).find((p) => p.bot)!.name!;
  // someone new with one of those names gets it as their id: the store keeps nothing of theirs
  assert.equal(office.addSignedIn('oidc', 'sub-dana', 'Dana'), 'dana');
  assert.equal(office.addSignedIn('oidc', 'sub-reds', 'Reds'), 'reds');
  assert.equal(office.addSignedIn('oidc', 'sub-bot', bot), bot.toLowerCase());
  // an id in the same JSON still takes it: a person a thread asked, a player in a line-up (both gone by a hand edit)
  assert.equal(hasHistory(office, 'kim'), false);
  office.store.addBoardThread({ id: 't_kim', author: 'alice', title: 'Court on Sunday?', body: 'Who plays?', ask: ['kim'], state: 'open',
    created_at: '2026-12-14T10:00:00Z', updated_at: '2026-12-14T10:00:00Z', resolved_at: null, resolved_by: null, replies: 0 });
  assert.equal(office.addSignedIn('oidc', 'sub-kim', 'Kim'), 'kim-2');
  assert.equal(hasHistory(office, 'rio'), false);
  const m = getMatch(office.store, String(office.store.get("SELECT id FROM world_matches WHERE kind = 'weekly'")!.id))!;
  insertMatch(office.store, { ...m, id: 'wm-rio', best: null, rewards: null, by: null, home: { ...m.home, players: m.home.players.map((p, i) => (i ? p : { ...p, id: 'rio' })) } });
  assert.equal(office.addSignedIn('oidc', 'sub-rio', 'Rio'), 'rio-2');
  office.close();
});

test('the store\'s check is one query well inside a world\'s SQL limits (two values, no compound SELECT, a fifth of the depth), an exact match in JSON, and indexes for the big tables', () => {
  const { office } = world();
  const S = office.store, get = S.get.bind(S), sent: Array<{ sql: string; p: SqlValue[] }> = [];
  S.get = (sql: string, ...p: SqlValue[]) => { sent.push({ sql, p }); return get(sql, ...p); };
  assert.equal(hasHistory(office, 'nobody-here'), false);
  S.get = get;
  assert.equal(sent.length, 1);
  const [q] = sent;
  // some SQL hosts take at most 100 bound values in one statement, 5 SELECTs in a compound one, and only short LIKE
  // patterns: two values, no UNION, no LIKE is bound
  assert.deepEqual(q.p, ['nobody-here', '"nobody-here"']);
  assert.doesNotMatch(q.sql, /\bUNION\b/);
  assert.doesNotMatch(q.sql, /LIKE \?/);
  // and an expression 100 deep: its parts are a balanced tree of ORs, so a fifth of that is plenty (one OR after
  // another would need one more for each column: 52 for these 46)
  if (nodeSqliteCanLimit()) {
    const d = openNodeSqlite(join(office.dataDir, `${office.cfg.office.id}.sqlite`), { limits: { ...WORLD_LIMITS, exprDepth: WORLD_LIMITS.exprDepth / 5 } });
    try { assert.equal(Number(d.get(q.sql, q.p)?.hit), 0); } finally { d.close(); }
  }
  // the events (never pruned) are read through indexes, and a match's `by` (after its long timeline) too
  const plan = S.all('EXPLAIN QUERY PLAN ' + q.sql, ...q.p).map((r) => String(r.detail));
  assert.ok(plan.some((d) => /^SEARCH events USING (COVERING )?INDEX events_actor \(actor=\?\)$/.test(d)), plan.join('\n'));
  assert.ok(plan.some((d) => /^SCAN events USING COVERING INDEX events_targets$/.test(d)), plan.join('\n'));
  assert.ok(!plan.some((d) => /^SCAN events$/.test(d)), 'no scan of the events table');
  assert.ok(plan.some((d) => /^SEARCH world_matches USING (COVERING )?INDEX world_matches_by \(by=\?\)$/.test(d)), plan.join('\n'));
  office.close();
});
