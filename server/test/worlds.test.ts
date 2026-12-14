// Worlds (spec/docs/model.md, Worlds): the theme and what it picks, the world block and its limits, office.world in
// the feed, the people limit at every door (GitHub sign-in, OIDC sign-in, the admin page, /join), and the admin
// page's World card. Made-up people (test/helpers.ts).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import YAML from 'yaml';
import { testOffice, tempConfig, specErrors, BASE_CONFIG, TestClock } from './helpers.ts';
import { loadConfig, merge, ConfigError } from '../src/config.ts';
import { Office as OfficeClass } from '../src/office.ts';
import { snapshot, delta } from '../src/feed.ts';
import { startServer } from '../src/http.ts';
import { Auth, AuthError } from '../src/auth.ts';
import { adminEdit, adminState } from '../src/admin.ts';
import { Actions } from '../src/actions.ts';
import type { Office } from '../src/office.ts';

/** An office whose config names no layout (the test helper's names the studio). */
function bare(over: Record<string, unknown>): Office {
  process.env.TEST_HOOK_SECRET = 'test-secret';
  const cfg = merge(structuredClone(BASE_CONFIG) as Record<string, unknown>, over) as { office: Record<string, unknown> };
  delete cfg.office.layout;
  const dir = mkdtempSync(join(tmpdir(), 'office-test-'));
  writeFileSync(join(dir, 'office.yaml'), YAML.stringify(cfg));
  return new OfficeClass(loadConfig(join(dir, 'office.yaml')), { clock: new TestClock('2026-12-02T12:00:00Z'), dataDir: join(dir, 'data') });
}
const feed = (office: Office) => snapshot({ office, viewer: { person: 'alice', member: true, admin: true }, base: 'http://localhost', now: office.now() }) as any;

test('the theme picks the layout, the rules preset and the world\'s defaults', () => {
  const office = testOffice().office;
  assert.equal(office.cfg.world.theme, 'office');
  assert.equal(office.cfg.rules.preset, 'office');
  assert.equal(office.cfg.world.teams, undefined);
  const o2 = bare({ office: { theme: 'soccer' } });
  assert.equal(o2.cfg.world.theme, 'soccer');
  assert.equal(o2.cfg.office.layout.ref, 'default:soccer_stadium');
  assert.equal(o2.cfg.rules.preset, 'sport');
  assert.equal(o2.cfg.rules.sport?.daily_cap_minutes, 90);
  assert.equal(o2.cfg.rules.levels[0].name, 'Rookie');
  assert.equal(o2.cfg.rules.earn.merge.enabled, false, 'work events pay nothing in a sport world');
  assert.equal(o2.cfg.rules.gifts.welcome, null);
  assert.deepEqual(o2.cfg.world.bots, { fill_to: 5, level: 'normal' });
  assert.deepEqual(o2.cfg.world.calendar, [{ day: 'sat', time: '10:00' }]);
  assert.equal(o2.cfg.world.teams?.mode, 'balance');
  const o3 = bare({ office: { theme: 'padel' } });
  assert.equal(o3.cfg.office.layout.ref, 'default:padel_club');
  assert.equal(o3.cfg.world.bots?.fill_to, 2);
  // a preset the config names wins; the office's studio, which the test config names, gives way to the theme's own
  // layout (a layout that names the world wins: world-layout.test.ts)
  const { office: o4 } = testOffice({ office: { theme: 'padel' }, rules: { preset: 'office' } });
  assert.equal(bare({}).cfg.office.layout.ref, 'default:studio', 'an office without a layout gets the studio');
  assert.equal(o4.cfg.office.layout.ref, 'default:padel_club');
  assert.equal(o4.cfg.rules.preset, 'office');
  assert.equal(o4.cfg.rules.sport, undefined);
});

test('office.theme as an object keeps the office\'s look; the world block\'s values win over the theme\'s', () => {
  const { office } = testOffice({
    office: { theme: { kind: 'soccer', sign_text: 'FC EXAMPLE', accent: '#112233' } },
    world: { teams: { mode: 'split', list: [{ id: 'reds', name: 'Reds', colour: '#d64541' }, { id: 'blues', name: 'Blues', colour: '#2e6fd8' }] }, bots: { fill_to: 3, level: 'hard' }, calendar: [{ day: 'wed', time: '19:30' }, { day: 'sat', time: '10:00' }] },
    rules: { sport: { daily_cap_minutes: 120 } },
  });
  assert.equal(office.cfg.world.theme, 'soccer');
  assert.deepEqual(office.cfg.office.theme, { sign_text: 'FC EXAMPLE', accent: '#112233' });
  assert.equal(office.cfg.world.teams?.mode, 'split');
  assert.deepEqual(office.cfg.world.bots, { fill_to: 3, level: 'hard' });
  assert.equal(office.cfg.world.calendar?.length, 2);
  assert.equal(office.cfg.rules.sport?.daily_cap_minutes, 120);
  assert.equal(office.cfg.rules.sport?.per_minute, 1, 'the preset fills in the rest');
  // an object without kind (an older config) is the office
  assert.equal(testOffice({ office: { theme: { sign_text: 'X' } } }).office.cfg.world.theme, 'office');
});

test('the server refuses a world outside the limits, naming the field', () => {
  const bad = (over: Record<string, unknown>, want: RegExp): void => assert.throws(() => loadConfig(tempConfig(over)), (e: unknown) => e instanceof ConfigError && want.test(e.message), JSON.stringify(over));
  bad({ office: { theme: 'tennis' } }, /theme/);
  bad({ office: { max_players: 0 } }, /max_players/);
  bad({ office: { max_players: 1001 } }, /max_players/);
  bad({ world: { teams: { mode: 'split', list: [{ id: 'a', name: 'A', colour: '#000000' }] } } }, /list/);
  bad({ world: { teams: { mode: 'split', list: [{ id: 'a', name: 'A', colour: '#000000' }, { id: 'a', name: 'B', colour: '#ffffff' }] } } }, /different ids/);
  bad({ world: { teams: { mode: 'split', list: [{ id: 'a', name: 'A', colour: 'red' }, { id: 'b', name: 'B', colour: '#ffffff' }] } } }, /colour/);
  bad({ world: { bots: { fill_to: 12 } } }, /fill_to/);
  bad({ world: { bots: { level: 'expert' } } }, /level/);
  bad({ world: { calendar: [{ day: 'sat', time: '10:00' }, { day: 'sat', time: '10:00' }] } }, /same day and time/);
  bad({ world: { calendar: [{ day: 'sat', time: '24:00' }] } }, /time/);
  bad({ office: { theme: 'soccer' }, rules: { sport: { daily_cap_minutes: 500 } } }, /daily_cap_minutes is from 30 to 240/);
  bad({ office: { theme: 'padel' }, rules: { sport: { percent: { health_connect: 80 } } } }, /health_connect is always 100/);
});

test('office.world in the feed: the theme, how full, and the sport world\'s settings', () => {
  const plain = feed(testOffice().office);
  assert.deepEqual(plain.office.world, { theme: 'office', players: 3, full: false, activity: false });
  assert.equal(plain.activity, undefined, 'an office has no activity section');
  assert.equal(plain.office.rules.sport, undefined);
  assert.deepEqual(specErrors('feed', plain), []);
  const { office } = testOffice({ office: { theme: 'padel', max_players: 3 } });
  const doc = feed(office);
  assert.deepEqual(specErrors('feed', doc), []);
  assert.equal(doc.office.world.theme, 'padel');
  assert.equal(doc.office.world.max_players, 3);
  assert.equal(doc.office.world.players, 3, 'humans only: the agent does not count');
  assert.equal(doc.office.world.full, true);
  assert.equal(doc.office.world.activity, true);
  assert.deepEqual(doc.office.world.bots, { fill_to: 2, level: 'normal' });
  assert.equal(doc.office.world.teams.list.length, 2);
  assert.equal(doc.office.rules.sport.daily_cap_minutes, 90);
  assert.deepEqual(doc.office.rules.sport.percent, { health_connect: 100, photo: 70, peer: 70 });
  assert.equal(doc.office.levels[0].name, 'Rookie');
  assert.deepEqual(Object.keys(doc.activity).sort(), ['alice', 'bob', 'carol']);
  assert.equal(doc.office.theme, undefined, 'no look in the config: no office.theme object');
});

test('an office whose only source is its own board has no pull requests, and its feed says so, unless office.yaml does', () => {
  const hook = { id: 'hook', type: 'webhook', secret_env: 'TEST_HOOK_SECRET' };
  for (const [what, over, want] of [
    ['with another source', {}, undefined],
    ['the board alone (a hosted office)', { sources: [] }, false],
    ['the other source is off', { sources: [{ ...hook, enabled: false }] }, false],
    ['office.yaml says it has some', { sources: [], office: { features: { pull_requests: true } } }, true],
    ['a club never speaks of them', { sources: [], office: { theme: 'soccer' } }, undefined],
  ] as const) {
    const { office } = testOffice(over);
    const doc = feed(office);
    assert.equal(doc.office.features.pull_requests, want, what);
    assert.deepEqual(specErrors('feed', doc), [], what);
    office.close();
  }
});

test('a sport world has Ask why off (its answers speak of work), unless its office.yaml turns it on', async () => {
  const ask = (office: Office) => new Actions(office).apply({ person: 'alice', member: true, admin: false },
    { spec: 'agent-office-feed/0.1', id: 'action-000001', type: 'ask_why', text: 'Why did Sunday not count?' } as never);
  const plain = testOffice().office;
  assert.equal(feed(plain).office.features.ask_why, true, 'an office keeps it');
  assert.ok(feed(plain).viewer.can.includes('ask_why'));
  assert.equal((await ask(plain)).ok, true);
  for (const theme of ['padel', 'soccer']) {
    const { office } = testOffice({ office: { theme } });
    const doc = feed(office);
    assert.deepEqual(specErrors('feed', doc), []);
    assert.equal(doc.office.features.ask_why, false, `${theme}: off in the feed (the app hides the tab)`);
    assert.ok(!doc.viewer.can.includes('ask_why') && doc.viewer.can.includes('buy'), `${theme}: the viewer cannot ask`);
    assert.equal(doc.scores.alice.asks, undefined, `${theme}: no questions in the scores`);
    const r = await ask(office);
    assert.equal(r.ok, false);
    assert.equal(r.error?.code, 'forbidden');
  }
  const on = testOffice({ office: { theme: 'padel', features: { ask_why: true } } }).office;
  assert.equal(feed(on).office.features.ask_why, true, 'office.features.ask_why: true turns it on');
  assert.equal((await ask(on)).ok, true);
});

test('a full world adds nobody: GitHub joins and the oidc door refuse, people already in get in', () => {
  const { office } = testOffice({ office: { theme: 'soccer', max_players: 3 } });
  assert.deepEqual(office.full(), { players: 3, max: 3 });
  assert.throws(() => office.addMember({ login: 'dave-gh', id: 77, name: 'Dave' } as never), (e: unknown) => e instanceof AuthError && e.code === 'world_full' && /This world is full: 3 of 3 players\. Ask an admin to make room\./.test(e.message));
  assert.throws(() => office.addSignedIn('email', 'dave@example.com', 'Dave'), (e: unknown) => e instanceof AuthError && e.code === 'world_full' && /This world is full/.test(e.message));
  // room again: the person joins with a default character and today's date
  const { office: roomy } = testOffice({ office: { theme: 'soccer', max_players: 4 } });
  const id = roomy.addSignedIn('email', 'dave@example.com', 'Dave Example');
  assert.equal(id, 'dave-example');
  const p = roomy.cfg.people.find((x) => x.id === id)!;
  assert.equal(p.kind, 'human');
  assert.match(p.avatar!.cast, /^default:/);
  assert.equal(roomy.ids.resolve('email:dave@example.com'), id);
  assert.ok(roomy.full(), 'four of four now');
});

let jwks: Server, issuer = '';
let key: Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];
before(async () => {
  const kp = await generateKeyPair('RS256');
  key = kp.privateKey;
  const jwk = { ...(await exportJWK(kp.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  jwks = createServer((req, res) => {
    if (req.url === '/.well-known/openid-configuration') { res.end(JSON.stringify({ issuer, jwks_uri: issuer + '/jwks' })); return; }
    if (req.url === '/jwks') { res.end(JSON.stringify({ keys: [jwk] })); return; }
    res.statusCode = 404; res.end();
  });
  await new Promise<void>((r) => jwks.listen(0, '127.0.0.1', () => r()));
  issuer = `http://127.0.0.1:${(jwks.address() as AddressInfo).port}`;
});
after(() => jwks.close());
const token = (claims: Record<string, unknown>) => new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuer(issuer).setAudience('office-test').setIssuedAt().setExpirationTime('5m').sign(key);

test('oidc with auth.add_members: a new person joins at their first sign-in, until the world is full', async () => {
  const { office } = testOffice({ office: { theme: 'padel', max_players: 4 }, auth: { type: 'oidc', issuer, audience: 'office-test', add_members: true } });
  const auth = new Auth(office);
  const v = await auth.viewer('Bearer ' + await token({ email: 'dave@example.com', name: 'Dave Example' }));
  assert.deepEqual(v, { person: 'dave-example', member: true, admin: false });
  assert.equal(office.cfg.people.find((p) => p.id === 'dave-example')?.name, 'Dave Example');
  // the same person again is the same person
  assert.equal((await auth.viewer('Bearer ' + await token({ email: 'dave@example.com' }))).person, 'dave-example');
  // full now: the next new person is refused in words the apps show; people already in still get in
  await assert.rejects(auth.viewer('Bearer ' + await token({ email: 'erin@example.com', name: 'Erin' })), (e: unknown) => e instanceof AuthError && e.status === 403 && e.code === 'world_full');
  assert.equal((await auth.viewer('Bearer ' + await token({ email: 'bob@example.com' }))).person, 'bob');
  // without add_members nobody new joins
  const closed = new Auth(testOffice({ auth: { type: 'oidc', issuer, audience: 'office-test' } }).office);
  await assert.rejects(closed.viewer('Bearer ' + await token({ email: 'zed@example.com' })), /not a member/);
  // over HTTP: 403 with the code and the words
  const srv = await startServer(office, { port: 0, host: '127.0.0.1' });
  try {
    const res = await fetch(srv.url + '/v0/feed', { headers: { authorization: 'Bearer ' + await token({ email: 'erin@example.com' }) } });
    assert.equal(res.status, 403);
    assert.deepEqual(await res.json(), { error: 'This world is full: 4 of 4 players. Ask an admin to make room.', code: 'world_full' });
  } finally { await srv.close(); }
});

test('/join says a world is full above its buttons, and a sport world in its own words', async () => {
  const { office } = testOffice({ office: { theme: 'soccer', max_players: 3 }, server: { port: 0 } });
  const srv = await startServer(office, { port: 0, host: '127.0.0.1' });
  try {
    const html = await (await fetch(srv.url + '/join')).text();
    assert.match(html, /This world is full: 3 of 3 players\. Ask an admin to make room\./);
    assert.match(html, /Your soccer club/);
    assert.ok(html.indexOf('This world is full') < html.indexOf('Open in Agent Office'), 'above the buttons');
  } finally { await srv.close(); }
  const { office: open } = testOffice();
  const srv2 = await startServer(open, { port: 0, host: '127.0.0.1' });
  try {
    const html = await (await fetch(srv2.url + '/join')).text();
    assert.doesNotMatch(html, /is full/);
    assert.match(html, /Your team(&#39;|')s office/);
  } finally { await srv2.close(); }
});

test('the admin page\'s World card: max players within the plan\'s limit, sport values within theirs', () => {
  const { office } = testOffice({ office: { theme: 'padel', max_players: 8 } });
  const admin = { person: 'alice', member: true, admin: true };
  const w = adminState(office, admin).world as any;
  assert.equal(w.theme, 'padel');
  assert.equal(w.players, 3);
  assert.equal(w.max_players, 8);
  assert.equal(w.ceiling, 8);
  assert.equal(w.sport.values.daily_cap_minutes, 90);
  assert.match(adminEdit(office, 'world', { max_players: 9 })!, /from 2 to 8/);
  assert.match(adminEdit(office, 'world', { max_players: 1 })!, /from 2 to 8/);
  assert.equal(adminEdit(office, 'world', { max_players: 3 }), null);
  assert.equal(office.cfg.world.max_players, 3);
  assert.ok(office.full(), 'lower than the people in it: nobody new joins');
  assert.equal(office.cfg.people.filter((p) => p.kind === 'human').length, 3, 'and nobody is put out');
  // the settings form keeps the admin's limit
  assert.equal(adminEdit(office, 'settings', { name: 'Padel Club', timezone: 'Europe/Lisbon', days: ['mon'], start: '09:00', end: '17:00' }), null);
  assert.equal(office.cfg.world.max_players, 3);
  // empty: the plan's number again
  assert.equal(adminEdit(office, 'world', { max_players: null }), null);
  assert.equal(office.cfg.world.max_players, 8);
  // sport values
  assert.match(adminEdit(office, 'world', { sport: { daily_cap_minutes: 20 } })!, /from 30 to 240/);
  assert.match(adminEdit(office, 'world', { sport: { 'percent.health_connect': 90 } })!, /always 100/);
  assert.match(adminEdit(office, 'world', { sport: { nope: 3 } })!, /not a value an admin can set/);
  assert.equal(adminEdit(office, 'world', { sport: { daily_cap_minutes: 120, 'weekly.days': 3 } }), null);
  assert.equal(office.cfg.rules.sport?.daily_cap_minutes, 120);
  assert.equal(office.cfg.rules.sport?.weekly.days, 3);
  // the Rule values card keeps to the same limits, and leaves the preset alone
  assert.match(adminEdit(office, 'rule', { path: 'sport.per_minute', value: 9 })!, /from 1 to 5/);
  assert.equal(adminEdit(office, 'rule', { path: 'sport.per_minute', value: 2 }), null);
  assert.equal(office.cfg.rules.sport?.per_minute, 2);
  // an office world has no sport values to set
  const plain = testOffice().office;
  assert.match(adminEdit(plain, 'world', { sport: { per_minute: 2 } })!, /does not count activity/);
  assert.equal((adminState(plain, admin).world as any).sport, null);
});

test('without a ceiling an admin may set any number up to 1000; the feed follows at once', () => {
  const { office } = testOffice({ office: { theme: 'soccer' } });
  assert.equal(adminEdit(office, 'world', { max_players: 2 }), null);
  const doc = feed(office);
  assert.equal(doc.office.world.max_players, 2);
  assert.equal(doc.office.world.full, true);
  assert.match(adminEdit(office, 'world', { max_players: 1001 })!, /from 2 to 1000/);
  // the change goes to the live socket as a delta of the office section
  const d = delta({ office, viewer: { person: 'alice', member: true, admin: true }, base: 'http://localhost', now: office.now() }, doc.cursor) as any;
  assert.equal(d, null, 'nothing since the snapshot');
  assert.equal(adminEdit(office, 'world', { max_players: 5 }), null);
  const d2 = delta({ office, viewer: { person: 'alice', member: true, admin: true }, base: 'http://localhost', now: office.now() }, doc.cursor) as any;
  assert.equal(d2.replace.office.world.max_players, 5);
  assert.deepEqual(specErrors('live', d2), []);
  void BASE_CONFIG;
});
