// What an office runs on (src/runtime.ts): its timed jobs on its runtime's scheduler, the next due time for a runtime
// that wakes at one time instead of running intervals (Office.nextDue), the calls to its identity provider through the
// runtime's fetchHub (Node: auth.backchannel_url) and the AI calls not through it, and the action rate limit by the
// caller's address. The proofs' photo work,
// photo store and limits through a runtime are in proofs.test.ts; the web build from a manifest in play.test.ts.
// Made-up offices, people and identity provider; nothing leaves this computer.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, join } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import { testOffice, type TestClock } from './helpers.ts';
import { loadConfig } from '../src/config.ts';
import { Office, NEXT_DUE } from '../src/office.ts';
import { Auth, IssuerDocs, backchannel } from '../src/auth.ts';
import { startServer } from '../src/http.ts';
import { nodeRuntime, intervals, megabytes, NODE_PROOF_LIMITS, type Runtime, type Scheduler } from '../src/runtime.ts';
import { iso, ms, localDate, nextMidnight, MINUTE, HOUR } from '../src/time.ts';
import { liveMatches } from '../src/matches/store.ts';
import { GAME_MASTER } from '../src/board/board.ts';
import { setActivityReader } from '../src/matches/activity.ts';
import { log } from '../src/log.ts';
import { addDays, type DayActivity } from '../src/matches/stats.ts';

const at = (s: string): number => Date.parse(s);
/** The same office's files opened again with another runtime (as a host that is not Node would open them). */
function reopen(t: { office: Office; clock: TestClock; file: string }, over: Partial<Runtime>): Office {
  t.office.close();
  const dataDir = join(dirname(t.file), 'data');
  const base = nodeRuntime({ dataDir, get cfg() { return office.cfg; } });
  const office: Office = new Office(loadConfig(t.file), { clock: t.clock, dataDir, runtime: { ...base, ...over } });
  return office;
}
async function listening(handler: Parameters<typeof createServer>[1]): Promise<{ srv: Server; url: string }> {
  const srv = createServer(handler);
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  return { srv, url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}` };
}

// ---- Node's runtime ----

test('Node\'s runtime is the server as it always ran: intervals, 5 MB photos as files in <data>/proofs', async () => {
  const { office } = testOffice();
  try {
    const r = office.runtime;
    assert.equal(r.scheduler, intervals);
    assert.deepEqual(r.proofLimits, { imageBytes: 5 * 1024 * 1024, side: 30_000, pixels: 40_000_000 });
    assert.equal(r.proofLimits, NODE_PROOF_LIMITS);
    assert.equal(megabytes(r.proofLimits.imageBytes), '5');
    assert.equal(megabytes(512 * 1024), '0.5');
    // the photo store: files by a proof photo's name, nothing else
    await r.photos.put('t_abc.jpg', Buffer.from('photo'));
    assert.equal(readFileSync(join(office.dataDir, 'proofs', 't_abc.jpg'), 'utf8'), 'photo');
    assert.equal(String(await r.photos.get('t_abc.jpg')), 'photo');
    assert.equal(await r.photos.get('t_none.png'), null);
    for (const name of ['../secrets/x.jpg', 't_abc.gif', '.jpg', 'a/b.jpg']) {
      await assert.rejects(r.photos.put(name, Buffer.from('x')), /not a proof photo/, name);
      assert.equal(await r.photos.get(name), null, name);
    }
    // removed at once, at the call (prune and "Delete all my activity" do not wait for it)
    void r.photos.delete('t_abc.jpg');
    assert.equal(existsSync(join(office.dataDir, 'proofs', 't_abc.jpg')), false);
    await r.photos.delete('t_abc.jpg');
    // it hears removals (its own admin page removes people), unless its host says it removes them without telling it
    assert.notEqual(r.hearsRemovals?.(), false);
    assert.equal(nodeRuntime(office, {}).hearsRemovals, undefined);
    assert.equal(nodeRuntime(office, { OFFICE_HEARS_REMOVALS: '0' }).hearsRemovals?.(), false);
    assert.equal(nodeRuntime(office, { OFFICE_HEARS_REMOVALS: '1' }).hearsRemovals, undefined);
    // it keeps its own people, unless its host names the page where it keeps them: a web address
    assert.equal(nodeRuntime(office, {}).peoplePage, undefined);
    assert.equal(nodeRuntime(office, { OFFICE_PEOPLE_PAGE: 'https://hub.example.com/w/test' }).peoplePage?.(), 'https://hub.example.com/w/test');
    for (const bad of ['', 'hub.example.com/w/test', 'javascript:alert(1)']) assert.equal(nodeRuntime(office, { OFFICE_PEOPLE_PAGE: bad }).peoplePage, undefined, bad);
    // and the page of its League, the same way
    assert.equal(nodeRuntime(office, {}).leaguePage, undefined);
    assert.equal(nodeRuntime(office, { OFFICE_LEAGUE_PAGE: 'https://hub.example.com/league' }).leaguePage?.(), 'https://hub.example.com/league');
    for (const bad of ['', 'javascript:alert(1)']) assert.equal(nodeRuntime(office, { OFFICE_LEAGUE_PAGE: bad }).leaguePage, undefined, bad);
  } finally { office.close(); }
});

// ---- the scheduler ----

test('the office runs its timed jobs on its runtime\'s scheduler, and stop() ends them', async () => {
  const jobs: Array<{ ms: number; job: () => void; stopped: boolean }> = [];
  const scheduler: Scheduler = { every(ms, job) { const j = { ms, job, stopped: false }; jobs.push(j); return () => { j.stopped = true; }; } };
  const t = testOffice();
  assert.equal(t.office.runtime.scheduler, intervals, 'Node: intervals');
  const office = reopen(t, { scheduler });
  try {
    office.start();
    // the board's sync (a source read every 60 seconds; the webhook is pushed to), the 30-second tick and the world
    // matches' 5-second poll
    assert.deepEqual(jobs.map((j) => j.ms), [60_000, 30_000, 5_000]);
    // a runtime without timers runs them at its own wakes: each one runs as an interval's would
    for (const j of jobs) j.job();
    assert.equal(jobs.some((j) => j.stopped), false);
    office.stop();
    assert.equal(jobs.every((j) => j.stopped), true);
    await office.syncSource('board');
  } finally { office.close(); }
});

test('a first tick that fails at the start is logged; the office starts, and its 30-second tick runs as usual', async () => {
  const jobs: Array<{ ms: number; job: () => void }> = [];
  const scheduler: Scheduler = { every(ms, job) { jobs.push({ ms, job }); return () => {}; } };
  const office = reopen(testOffice(), { scheduler });
  const lines: any[] = [];
  log.setSink((l) => lines.push(JSON.parse(l)));
  try {
    const tick = office.tick.bind(office);
    let ticks = 0;
    office.tick = (now?: number) => { if (ticks++ === 0) throw new Error('made-up fault'); tick(now); };
    office.start();
    assert.equal(ticks, 1);
    assert.deepEqual(lines.map((l) => [l.level, l.msg, l.error]), [['error', 'tick failed', 'made-up fault']]);
    jobs.find((j) => j.ms === 30_000)!.job();
    assert.equal(ticks, 2, 'the next tick runs');
    office.stop();
    await office.syncSource('board');
  } finally { log.setSink(null); office.close(); }
});

test('a sync whose store fails is logged, and never rejects: its timers and a GitHub event do not wait for it', async () => {
  const { office } = testOffice();
  const lines: any[] = [];
  log.setSink((l) => lines.push(JSON.parse(l)));
  log.setLevel('warn');
  const store = office.store as unknown as { sourceState(id: string): unknown; setSourceState(id: string, s: unknown): void };
  const { sourceState, setSourceState } = store;
  try {
    // the read before the sync fails
    store.sourceState = () => { throw new Error('disk I/O error'); };
    await office.syncSource('board');
    store.sourceState = sourceState;
    // the source fails, and so does the store's write of that
    office.connectors.get('board')!.fetchSince = async () => { throw new Error('made-up source fault'); };
    store.setSourceState = () => { throw new Error('disk I/O error'); };
    await office.syncSource('board');
    assert.deepEqual(lines.map((l) => [l.level, l.msg, l.source, l.error]), [
      ['warn', 'source sync failed (the next sync tries again; the admin page shows the error)', 'board', 'disk I/O error'],
      ['error', 'source sync failed, and its state was not kept', 'board', 'disk I/O error'],
      ['warn', 'source sync failed (the next sync tries again; the admin page shows the error)', 'board', 'made-up source fault'],
      ['error', 'source sync failed, and its state was not kept', 'board', 'disk I/O error'],
    ]);
  } finally { store.setSourceState = setSourceState; log.setSink(null); log.setLevel('error'); office.close(); }
});

// ---- the next due time ----

test('the next due time: at most 10 minutes from now, the live sockets\' time, never sooner than 5 seconds', () => {
  const { office } = testOffice({}, '2026-12-02T12:00:00Z');
  try {
    const now = office.now();
    assert.deepEqual(NEXT_DUE, { least: 5_000, most: 10 * MINUTE });
    // an office with no matches and no Game Master, far from midnight, no sockets: the 10-minute floor
    assert.equal(office.nextDue(now), now + 10 * MINUTE);
    assert.equal(office.nextDue(now, null), now + 10 * MINUTE);
    // the live sockets' time (the live hub's): 30 seconds while one is open, or a hello time or a sign-in's expiry
    assert.equal(office.nextDue(now, now + 30_000), now + 30_000, 'presence and the sockets\' sweep');
    assert.equal(office.nextDue(now, now + 12_000), now + 12_000, 'a sign-in that ends');
    assert.equal(office.nextDue(now, now + 20 * MINUTE), now + 10 * MINUTE);
    assert.equal(office.nextDue(now, now + 1_000), now + 5_000, 'never sooner than 5 seconds');
    assert.equal(office.nextDue(now, now), now + 5_000, 'due now: 5 seconds');
    // the office's own clock when none is given
    assert.equal(office.nextDue(), now + 10 * MINUTE);
  } finally { office.close(); }
});

test('the next due time: a time the jobs did not move (already past when asked) comes again as long after now as it is overdue, never in a loop', () => {
  const { office } = testOffice({}, '2026-12-02T12:00:00Z');
  try {
    const now = office.now();
    // the time a runtime woke at for it, as late as it is overdue now: 5 seconds at least, then 10, 20, 40 ... seconds
    assert.equal(office.nextDue(now, now - 1_000), now + 5_000, 'overdue a second: in 5 seconds');
    assert.equal(office.nextDue(now, now - 5_000), now + 5_000);
    assert.equal(office.nextDue(now, now - 10_000), now + 10_000, 'overdue 10 seconds: in 10');
    assert.equal(office.nextDue(now, now - 40_000), now + 40_000);
    assert.equal(office.nextDue(now, now - HOUR), now + 10 * MINUTE, 'at most 10 minutes from now');
    // a runtime that wakes at each time it is given: one time stuck in the past wakes it about a dozen times in its
    // first hour (after 5 s, 10, 20, 40 ... then every 10 minutes), not every 5 seconds (720 times)
    const stuck = now - 1;
    let at = now, wakes = 0;
    while (at < now + HOUR) { at = office.nextDue(at, stuck); wakes++; }
    assert.ok(wakes <= 15, `${wakes} wakes in an hour`);
    // a time that is not past is kept as it is (the earliest wins)
    assert.equal(office.nextDue(now, now + 7_000), now + 7_000);
  } finally { office.close(); }
});

test('the next due time: the next local midnight in the world\'s time zone', () => {
  const { office } = testOffice({ office: { timezone: 'Asia/Tokyo' } }, '2026-12-02T14:57:00Z');
  try {
    assert.equal(iso(office.nextDue()), '2026-12-02T15:00:00Z', 'midnight in Tokyo, 3 minutes away');
  } finally { office.close(); }
});

test('the next local midnight: where a clock change skips midnight the day starts when the clock changes', () => {
  const cases: Array<[string, string, string]> = [
    ['2026-12-02T12:00:00Z', 'UTC', '2026-12-03T00:00:00Z'],
    ['2026-12-02T14:57:00Z', 'Asia/Tokyo', '2026-12-02T15:00:00Z'],
    // Chile's clocks go from Saturday 24:00 to Sunday 01:00: Sunday starts at 04:00 UTC (not an hour before)
    ['2026-09-05T15:00:00Z', 'America/Santiago', '2026-09-06T04:00:00Z'],
    ['2026-09-06T03:30:00Z', 'America/Santiago', '2026-09-06T04:00:00Z'],
    // and go back from Sunday 00:00 to Saturday 23:00: Sunday starts at the second 00:00
    ['2026-04-04T15:00:00Z', 'America/Santiago', '2026-04-05T04:00:00Z'],
    // east of UTC, a skipped midnight is the first time after it
    ['2026-03-28T12:00:00Z', 'Asia/Beirut', '2026-03-28T22:00:00Z'],
  ];
  for (const [from, tz, want] of cases) {
    const m = nextMidnight(at(from), tz);
    assert.equal(iso(m), want, `${from} ${tz}`);
    assert.equal(localDate(m - 1, tz), localDate(at(from), tz), `${from} ${tz}: the day before ends`);
    assert.notEqual(localDate(m, tz), localDate(at(from), tz), `${from} ${tz}: the next day starts`);
  }
});

const NAMES = ['alice', 'bob', 'carol', 'dana', 'eli', 'fay', 'gus', 'hal'];
/** Made-up activity: each person their own habit. */
function activity(person: string, from: string, to: string): DayActivity[] {
  const i = Math.max(0, NAMES.indexOf(person)), out: DayActivity[] = [];
  for (let d = from, k = 0; d <= to; d = addDays(d, 1), k++) if ((k + i) % 3) out.push({ date: d, minutes: 10 + 9 * i, sessions: [{ kind: 'running', minutes: 10 + 9 * i }] });
  return out;
}

test('the next due time: the next weekly match, the end of the match that is on (plus its grace), and a past end', () => {
  const people = NAMES.map((id) => ({ id, kind: 'human', name: id[0].toUpperCase() + id.slice(1) + ' Example' }));
  // a Monday; the world plays on Saturdays at 10:00 (UTC)
  const t = testOffice({ people, admins: ['alice'], office: { timezone: 'UTC' } }, '2030-01-07T09:00:00Z');
  const office = t.office;
  (office.cfg as unknown as Record<string, unknown>).world = { theme: 'soccer', calendar: [{ day: 'sat', time: '10:00' }] };
  setActivityReader(office, activity);
  try {
    office.tick();
    t.clock.set('2030-01-12T09:57:00Z');
    office.tick();
    assert.equal(iso(office.nextDue()), '2030-01-12T10:00:00Z', 'the weekly match, 3 minutes away');
    t.clock.set('2030-01-12T10:00:00Z');
    office.tick();
    const [m] = liveMatches(office.store);
    assert.ok(m, 'the weekly match is on');
    const end = ms(m.ends_at) + 2_000;
    t.clock.set(iso(ms(m.ends_at) - MINUTE));
    assert.equal(office.nextDue(), end, 'its end and the 2-second grace');
    // a match that should have ended 30 seconds ago, and the jobs have not ended it: again in 30 seconds, not at once
    t.clock.set(iso(end + 30_000));
    assert.equal(office.nextDue(), office.now() + 30_000);
    office.tick();
    assert.equal(liveMatches(office.store).length, 0, 'ended at the tick');
    // the next match is a week away: the 10-minute floor
    assert.equal(office.nextDue(), office.now() + 10 * MINUTE);
  } finally { setActivityReader(office, null); office.close(); }
});

test('the next due time: the Game Master\'s Monday thread, at 09:00 world time', () => {
  // a padel world with a board: the Game Master is on
  const t = testOffice({ office: { theme: 'padel', timezone: 'America/New_York' } }, '2026-12-08T15:00:00Z');
  try {
    assert.equal(iso(t.office.gm.nextPost()!), '2026-12-14T14:00:00Z', 'next Monday, 09:00 in New York');
    t.clock.set('2026-12-14T13:57:00Z');
    assert.equal(iso(t.office.nextDue()), '2026-12-14T14:00:00Z', '3 minutes away');
    // at the post time the thread is the tick's: the next one is a week later
    t.clock.set('2026-12-14T14:00:00Z');
    assert.equal(iso(t.office.gm.nextPost()!), '2026-12-21T14:00:00Z');
  } finally { t.office.close(); }
  const plain = testOffice();
  try { assert.equal(plain.office.gm.nextPost(), null, 'an office without the Game Master'); } finally { plain.office.close(); }
});

// ---- the calls to the identity provider ----

test('Node\'s fetchHub: an address on the identity provider\'s origin goes to auth.backchannel_url, any other as it is', async () => {
  const got: string[] = [], other: string[] = [];
  const a = await listening((req, res) => { got.push(`${req.method} ${req.url}`); res.end('{}'); });
  const b = await listening((req, res) => { other.push(`${req.method} ${req.url}`); res.end('{}'); });
  try {
    const issuer = 'https://login.example.test';
    const o = { dataDir: '/nonexistent', cfg: { auth: { type: 'oidc', issuer, backchannel_url: a.url } as never } };
    const hub = nodeRuntime(o).fetchHub;
    assert.equal((await hub(`${issuer}/.well-known/openid-configuration?x=1`)).status, 200);
    assert.equal((await hub(`${b.url}/elsewhere`, { method: 'POST', body: '{}' })).status, 200);
    // a config reload: the runtime reads the office's auth at each call
    o.cfg = { auth: { type: 'oidc', issuer, backchannel_url: b.url } as never };
    await hub(`${issuer}/token`, { method: 'POST', body: 'x=1' });
    assert.deepEqual(got, ['GET /.well-known/openid-configuration?x=1']);
    assert.deepEqual(other, ['POST /elsewhere', 'POST /token']);
  } finally { a.srv.close(); b.srv.close(); }
});

test('the office reads its identity provider\'s metadata and keys through its runtime\'s fetchHub', async () => {
  const issuer = 'https://login.example.test';
  const kp = await generateKeyPair('ES256');
  const jwk = { ...(await exportJWK(kp.publicKey)), kid: 'k1', alg: 'ES256', use: 'sig' };
  const calls: string[] = [];
  const fetchHub: Runtime['fetchHub'] = async (url) => {
    calls.push(url);
    if (url === `${issuer}/.well-known/openid-configuration`) return Response.json({ issuer, jwks_uri: `${issuer}/keys` });
    if (url === `${issuer}/keys`) return Response.json({ keys: [jwk] });
    return new Response(null, { status: 404 });
  };
  const office = reopen(testOffice({ auth: { type: 'oidc', issuer, audience: 'office-test', person_claim: 'sub', match: 'oidc' }, admins: [], people: [{ id: 'carol', kind: 'human', name: 'Carol', identities: { oidc: 'user-123' } }] }), { fetchHub });
  try {
    const jwt = await new SignJWT({ sub: 'user-123' }).setProtectedHeader({ alg: 'ES256', kid: 'k1' }).setIssuer(issuer).setAudience('office-test').setIssuedAt().setExpirationTime('5m').sign(kp.privateKey);
    assert.equal((await new Auth(office).viewer('Bearer ' + jwt)).person, 'carol');
    assert.deepEqual(calls, [`${issuer}/.well-known/openid-configuration`, `${issuer}/keys`], 'the issuer\'s own addresses: the runtime decides where they go');
  } finally { office.close(); }
});

test('the provider\'s documents (IssuerDocs): kept 10 minutes; a key they lack is fetched again at most every 30 seconds; a bad answer is not kept', async () => {
  const issuer = 'https://login.example.test', uri = `${issuer}/keys`;
  let now = 1_000_000, set: unknown = { keys: [{ kty: 'EC', kid: 'a' }] }, status = 200;
  const calls: string[] = [];
  const fetchHub: Runtime['fetchHub'] = async (url) => {
    calls.push(url);
    if (status !== 200) return new Response('no', { status });
    return Response.json(url === uri ? set : { issuer, jwks_uri: uri });
  };
  const docs = new IssuerDocs({ now: () => now });
  const meta = await docs.metadata('k', issuer, fetchHub);
  assert.equal(meta.jwks_uri, uri);
  assert.ok(Object.isFrozen(meta), 'kept for others: nobody may change it');
  const first = await docs.keys('k', uri, fetchHub);
  assert.ok(Object.isFrozen(first) && Object.isFrozen(first.keys[0]));
  await docs.metadata('k', issuer, fetchHub);
  await docs.keys('k', uri, fetchHub);
  assert.deepEqual(calls, [`${issuer}/.well-known/openid-configuration`, uri], 'kept: no other call');
  // a key the set does not have: within 30 seconds of its fetch the kept set, then fetched again
  now += 29_999;
  assert.equal(await docs.keys('k', uri, fetchHub, true), first);
  assert.equal(calls.length, 2);
  now += 1;
  set = { keys: [{ kty: 'EC', kid: 'b' }] };
  const second = await docs.keys('k', uri, fetchHub, true);
  assert.equal(second.keys[0].kid, 'b');
  assert.equal(calls.length, 3);
  // 10 minutes after their fetch, both are fetched again
  now += 10 * 60_000;
  await docs.metadata('k', issuer, fetchHub);
  await docs.keys('k', uri, fetchHub);
  assert.equal(calls.length, 5);
  // an answer that is not 200, a set that is not one, a document that names another issuer: refused, and not kept
  status = 503;
  await assert.rejects(docs.keys('k2', uri, fetchHub), /HTTP 503/);
  await assert.rejects(docs.metadata('k2', issuer, fetchHub), /HTTP 503/);
  status = 200;
  set = { keys: 'none' };
  await assert.rejects(docs.keys('k2', uri, fetchHub), /not a key set/);
  set = { keys: [{ kty: 'EC', kid: 'c' }] };
  assert.equal((await docs.keys('k2', uri, fetchHub)).keys[0].kid, 'c');
  await assert.rejects(docs.metadata('k3', 'https://other.example.test', fetchHub), /names another issuer/);
  assert.equal(calls.length, 10);
  // at most 16 providers: the oldest goes
  for (let i = 0; i < 16; i++) await docs.keys(`many-${i}`, uri, fetchHub);
  const before = calls.length;
  await docs.keys('k', uri, fetchHub);
  assert.equal(calls.length, before + 1, 'the first one went');
});

test('IssuerDocs: checks at once share one fetch of a document, unless shareFetches is off (a World\'s events never wait on each other\'s requests)', async () => {
  const issuer = 'https://login.example.test', uri = `${issuer}/keys`;
  for (const share of [true, false]) {
    let calls = 0;
    const fetchHub: Runtime['fetchHub'] = async (url) => { calls++; await new Promise((r) => setTimeout(r, 20)); return Response.json(url === uri ? { keys: [] } : { issuer, jwks_uri: uri }); };
    const docs = new IssuerDocs({ shareFetches: share });
    await Promise.all([docs.keys('k', uri, fetchHub), docs.keys('k', uri, fetchHub), docs.keys('k', uri, fetchHub)]);
    assert.equal(calls, share ? 1 : 3);
    // the discovery document too, whoever asks (the pages' sign-in, the key path)
    await Promise.all([docs.metadata('k', issuer, fetchHub), docs.metadata('k', issuer, fetchHub, true), docs.metadata('k', issuer, fetchHub, true)]);
    assert.equal(calls, share ? 2 : 6);
  }
});

test('IssuerDocs: a discovery document that cannot be read again (an HTTP error, another issuer, no answer): the key path keeps the one read before and reads it again at most every 30 seconds, said once in the log; other callers get the error', async () => {
  const issuer = 'https://login.example.test';
  let now = 1_000_000, answer: 'ok' | 'error' | 'other' | 'down' = 'ok', uri = `${issuer}/keys`, calls = 0;
  const fetchHub: Runtime['fetchHub'] = async () => {
    calls++;
    if (answer === 'down') throw new TypeError('fetch failed');
    if (answer === 'error') return new Response('no', { status: 500 });
    return Response.json({ issuer: answer === 'other' ? 'https://other.example.test' : issuer, jwks_uri: uri });
  };
  const lines: string[] = [];
  log.setSink((l) => lines.push(l));
  log.setLevel('warn');
  try {
    const docs = new IssuerDocs({ now: () => now });
    const first = await docs.metadata('k', issuer, fetchHub, true);
    now += 10 * 60_000;
    answer = 'error';
    assert.equal(await docs.metadata('k', issuer, fetchHub, true), first);
    assert.equal(calls, 2);
    // within 30 seconds of the failed read: the one read before, at no call; a caller without lastGood (the pages'
    // sign-in) reads again, and gets the error
    now += 29_999;
    assert.equal(await docs.metadata('k', issuer, fetchHub, true), first);
    assert.equal(calls, 2);
    await assert.rejects(docs.metadata('k', issuer, fetchHub), /HTTP 500/);
    assert.equal(calls, 3);
    // 30 seconds after the last failed read it is read again: another issuer's document, and no answer, fail too
    for (const how of ['other', 'down'] as const) {
      now += 30_000;
      answer = how;
      assert.equal(await docs.metadata('k', issuer, fetchHub, true), first);
    }
    assert.equal(calls, 5);
    // once it can be read: the new one (with a new key address), kept 10 minutes
    now += 30_000;
    answer = 'ok';
    uri = `${issuer}/keys-2`;
    assert.equal((await docs.metadata('k', issuer, fetchHub, true)).jwks_uri, uri);
    now += 9 * 60_000;
    assert.equal((await docs.metadata('k', issuer, fetchHub, true)).jwks_uri, uri);
    assert.equal(calls, 6);
    // a provider never read: nothing to keep, the error
    answer = 'error';
    await assert.rejects(docs.metadata('k-new', issuer, fetchHub, true), /HTTP 500/);
    assert.equal(lines.map((l) => String(JSON.parse(l).msg)).filter((m) => m.includes('discovery document')).length, 1, 'one line for the run of failed reads');
  } finally { log.setSink(null); log.setLevel('error'); }
});

test('IssuerDocs: a discovery document that never answers: the key path waits about 2 seconds for it (not 10), then keeps the one read before for 30 seconds at no wait; the read goes on, and an answer that comes late is kept', async () => {
  const issuer = 'https://login.example.test';
  let now = 1_000_000, hang = false, calls = 0;
  const late: Array<() => void> = [];
  const fetchHub: Runtime['fetchHub'] = (_url, init) => {
    calls++;
    if (!hang) return Promise.resolve(Response.json({ issuer, jwks_uri: `${issuer}/keys` }));
    // no answer: only the read's own limit (its signal) ends it, or the test's late answer
    return new Promise((resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
      late.push(() => resolve(Response.json({ issuer, jwks_uri: `${issuer}/keys-late` })));
    });
  };
  const lines: string[] = [];
  log.setSink((l) => lines.push(l));
  log.setLevel('warn');
  try {
    const docs = new IssuerDocs({ now: () => now });
    const first = await docs.metadata('k', issuer, fetchHub, true);
    now += 10 * 60_000;
    hang = true;
    let t0 = performance.now();
    assert.equal(await docs.metadata('k', issuer, fetchHub, true), first);
    const waited = performance.now() - t0;
    assert.ok(waited >= 1_900 && waited < 5_000, `about 2 seconds, not the read's 10 (${Math.round(waited)} ms)`);
    assert.equal(calls, 2);
    // for 30 seconds: the one read before, at once and with no call
    now += 29_999;
    t0 = performance.now();
    assert.equal(await docs.metadata('k', issuer, fetchHub, true), first);
    assert.ok(performance.now() - t0 < 200);
    assert.equal(calls, 2);
    assert.equal(lines.map((l) => String(JSON.parse(l).msg)).filter((m) => m.includes('discovery document')).length, 1, 'said once');
    // the read that did not answer goes on: its late answer is kept, and read at once
    late.shift()!();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal((await docs.metadata('k', issuer, fetchHub, true)).jwks_uri, `${issuer}/keys-late`);
    assert.equal(calls, 2);
  } finally { log.setSink(null); log.setLevel('error'); }
});

test('IssuerDocs without shared fetches (a World): a check whose read does not answer takes the document another check read meanwhile, with no failure noted, also when that read ends at its 10-second limit', async () => {
  const issuer = 'https://login.example.test';
  let now = 1_000_000, n = 0, ended = 0;
  const fetchHub: Runtime['fetchHub'] = (_url, init) => {
    n++;
    // the second and the fifth read never answer: only their own limit (their signal) ends them
    if (n !== 2 && n !== 5) return Promise.resolve(Response.json({ issuer, jwks_uri: `${issuer}/keys-${n}` }));
    return new Promise((_resolve, reject) => { init?.signal?.addEventListener('abort', () => { ended++; reject(init.signal!.reason); }); });
  };
  const lines: string[] = [];
  const said = (): string[] => lines.map((l) => String(JSON.parse(l).msg));
  log.setSink((l) => lines.push(l));
  log.setLevel('warn');
  // the reads' timers on a test clock: the key path's 2-second wait, and each read's 10-second limit
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const docs = new IssuerDocs({ shareFetches: false, now: () => now });
    await docs.metadata('k', issuer, fetchHub, true);
    now += 10 * 60_000;
    const waiting = docs.metadata('k', issuer, fetchHub, true);
    assert.equal((await docs.metadata('k', issuer, fetchHub, true)).jwks_uri, `${issuer}/keys-3`);
    mock.timers.tick(2_000);
    assert.equal((await waiting).jwks_uri, `${issuer}/keys-3`, 'the one read meanwhile');
    // the read that did not answer ends at its limit, after the other read kept its document: no failure on that one
    mock.timers.tick(8_000);
    await new Promise((r) => setImmediate(r));
    assert.equal(ended, 1, 'the read ended at its limit');
    assert.deepEqual(said(), [], 'no failure said');
    // and no back-off: 10 minutes on, it is read again
    now += 10 * 60_000;
    assert.equal((await docs.metadata('k', issuer, fetchHub, true)).jwks_uri, `${issuer}/keys-4`);
    // a read that ends at its limit with no newer document kept meanwhile is a failure, said once (a caller without
    // lastGood, the pages' sign-in, gets the error)
    now += 10 * 60_000;
    const pages = docs.metadata('k', issuer, fetchHub);
    mock.timers.tick(10_000);
    await assert.rejects(pages, /timed out/);
    assert.equal(ended, 2);
    assert.deepEqual(said(), ['the provider\'s discovery document could not be read again: sign-ins are checked with the one read before until it can be']);
    // the key path then keeps the one read before for 30 seconds, at no call
    assert.equal((await docs.metadata('k', issuer, fetchHub, true)).jwks_uri, `${issuer}/keys-4`);
    assert.equal(n, 5);
  } finally { mock.timers.reset(); log.setSink(null); log.setLevel('error'); }
});

test('a sign-in is checked with the provider\'s keys while its discovery document cannot be read again (as with jose\'s key set before); checks at once read each document once', async () => {
  const issuer = 'https://login.example.test';
  const kp = await generateKeyPair('ES256');
  const jwk = { ...(await exportJWK(kp.publicKey)), kid: 'k1', alg: 'ES256', use: 'sig' };
  let discovery = 200;
  const calls: string[] = [];
  const fetchHub: Runtime['fetchHub'] = async (url) => {
    calls.push(new URL(url).pathname);
    await new Promise((r) => setTimeout(r, 5));
    if (url === `${issuer}/.well-known/openid-configuration`) return discovery === 200 ? Response.json({ issuer, jwks_uri: `${issuer}/keys` }) : new Response('no', { status: discovery });
    if (url === `${issuer}/keys`) return Response.json({ keys: [jwk] });
    return new Response(null, { status: 404 });
  };
  let now = Date.now();
  const issuerDocs = new IssuerDocs({ now: () => now });
  const office = reopen(testOffice({ auth: { type: 'oidc', issuer, audience: 'office-test', person_claim: 'sub', match: 'oidc' }, admins: [], people: [{ id: 'carol', kind: 'human', name: 'Carol', identities: { oidc: 'user-123' } }] }), { fetchHub, issuerDocs });
  const auth = new Auth(office);
  const token = 'Bearer ' + await new SignJWT({ sub: 'user-123' }).setProtectedHeader({ alg: 'ES256', kid: 'k1' }).setIssuer(issuer).setAudience('office-test').setIssuedAt().setExpirationTime('2h').sign(kp.privateKey);
  const three = async (): Promise<string[]> => (await Promise.all([auth.viewer(token), auth.viewer(token), auth.viewer(token)])).map((v) => String(v.person));
  const DISCOVERY = '/.well-known/openid-configuration';
  try {
    assert.equal((await auth.viewer(token)).person, 'carol');
    assert.deepEqual(calls, [DISCOVERY, '/keys']);
    // 20 minutes on, the discovery document answers 500 while the keys answer: signed in, with the keys read again
    now += 20 * 60_000;
    discovery = 500;
    let from = calls.length;
    assert.equal((await auth.viewer(token)).person, 'carol');
    assert.deepEqual(calls.slice(from), [DISCOVERY, '/keys']);
    // within 30 seconds of that read: no call
    from = calls.length;
    now += 10_000;
    assert.equal((await auth.viewer(token)).person, 'carol');
    assert.deepEqual(calls.slice(from), []);
    // then three checks at once read it again once (still 500), and are all signed in
    now += 30_000;
    assert.deepEqual(await three(), ['carol', 'carol', 'carol']);
    assert.deepEqual(calls.slice(from), [DISCOVERY]);
    // the pages' sign-in reads the document itself: it gets the error
    await assert.rejects(auth.metadata(), /HTTP 500/);
    // 11 minutes on, it answers again: three checks at once read it once, and the keys once
    now += 11 * 60_000;
    discovery = 200;
    from = calls.length;
    assert.deepEqual(await three(), ['carol', 'carol', 'carol']);
    assert.deepEqual(calls.slice(from), [DISCOVERY, '/keys']);
  } finally { office.close(); }
});

test('offices that share an IssuerDocs (a host of many offices: a World\'s isolate) read the provider\'s documents once; a key change is read again when a token names a new key', async () => {
  const issuer = 'https://login.example.test';
  const one = await generateKeyPair('ES256'), two = await generateKeyPair('ES256');
  let keys = [{ ...(await exportJWK(one.publicKey)), kid: 'k1', alg: 'ES256', use: 'sig' }];
  const calls: string[] = [];
  const fetchHub: Runtime['fetchHub'] = async (url) => {
    calls.push(url);
    if (url === `${issuer}/.well-known/openid-configuration`) return Response.json({ issuer, jwks_uri: `${issuer}/keys` });
    if (url === `${issuer}/keys`) return Response.json({ keys });
    return new Response(null, { status: 404 });
  };
  let now = Date.now();
  const issuerDocs = new IssuerDocs({ now: () => now });
  const cfg = { auth: { type: 'oidc', issuer, audience: 'office-test', person_claim: 'sub', match: 'oidc' }, admins: [], people: [{ id: 'carol', kind: 'human', name: 'Carol', identities: { oidc: 'user-123' } }] };
  const a = reopen(testOffice(cfg), { fetchHub, issuerDocs }), b = reopen(testOffice(cfg), { fetchHub, issuerDocs });
  const jwt = (key: typeof one.privateKey, kid: string) => new SignJWT({ sub: 'user-123' }).setProtectedHeader({ alg: 'ES256', kid }).setIssuer(issuer).setAudience('office-test').setIssuedAt().setExpirationTime('5m').sign(key);
  try {
    assert.equal((await new Auth(a).viewer('Bearer ' + await jwt(one.privateKey, 'k1'))).person, 'carol');
    assert.equal((await new Auth(b).viewer('Bearer ' + await jwt(one.privateKey, 'k1'))).person, 'carol');
    assert.deepEqual(calls, [`${issuer}/.well-known/openid-configuration`, `${issuer}/keys`], 'one read for both offices');
    // the provider changes its key: within 30 seconds of the last fetch, a token with the new key is refused at no call
    keys = [{ ...(await exportJWK(two.publicKey)), kid: 'k2', alg: 'ES256', use: 'sig' }];
    const token = 'Bearer ' + await jwt(two.privateKey, 'k2');
    await assert.rejects(new Auth(b).viewer(token), /not valid/);
    assert.equal(calls.length, 2);
    now += 30_000;
    assert.equal((await new Auth(b).viewer(token)).person, 'carol');
    assert.equal((await new Auth(a).viewer(token)).person, 'carol');
    assert.deepEqual(calls.slice(2), [`${issuer}/keys`], 'read again once, for both');
  } finally { a.close(); b.close(); }
});

test('the AI service is not called through fetchHub: on Node, an AI address on the identity provider\'s origin is called as it is, not at auth.backchannel_url', async () => {
  // one host for the provider and the AI service under /ai; the provider's back channel elsewhere
  const atHost: string[] = [], atBack: string[] = [];
  const host = await listening(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    atHost.push(`${req.method} ${req.url}`);
    if (req.url === '/ai/v1/weekly-summary' && JSON.parse(raw).facts) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ text: 'Alice is the player of the week with 60 active minutes.' }));
    } else res.writeHead(404).end(); // the match commentary's colours: the template's (commentary.test.ts)
  });
  const back = await listening((req, res) => { atBack.push(`${req.method} ${req.url}`); res.writeHead(404).end(); });
  const t = testOffice({ office: { theme: 'padel' }, auth: { type: 'oidc', issuer: host.url, backchannel_url: back.url, audience: 'office-test' } }, '2026-12-02T12:00:00Z');
  const { office } = t;
  try {
    const ai = `${host.url}/ai`;
    assert.equal(backchannel(office.cfg.auth, `${ai}/v1/weekly-summary`), `${back.url}/ai/v1/weekly-summary`, 'the back channel would take it');
    office.gm.ai = { url: ai, token: 'ai-token-stand-in' };
    office.tick();
    office.activity.save('alice', 'health_connect', [{ date: '2026-12-02', active_minutes: 60 }]);
    t.clock.set('2026-12-07T09:00:01Z');
    office.tick();
    await office.gm.settled();
    await office.gm.commentary.settled();
    assert.deepEqual([...new Set(atHost)].sort(), ['POST /ai/v1/match-commentary', 'POST /ai/v1/weekly-summary']);
    assert.deepEqual(atBack, []);
    const thread = office.store.get('SELECT body FROM board_threads WHERE author = ? ORDER BY created_at DESC LIMIT 1', GAME_MASTER.id);
    assert.match(String(thread?.body), /Alice is the player of the week with 60 active minutes\./);
  } finally { office.close(); host.srv.close(); back.srv.close(); }
});

test('a runtime that names the AI service (Runtime.ai) takes the Game Master\'s and the commentary\'s requests through its own fetch: the environment is not read, nothing goes to the network', async () => {
  const t = testOffice({ office: { theme: 'padel' } }, '2026-12-02T12:00:00Z');
  const asked: string[] = [];
  const before = process.env.OFFICE_AI_URL;
  process.env.OFFICE_AI_URL = 'http://127.0.0.1:9/not-this-one';
  const office = reopen(t, {
    ai: () => ({
      url: 'https://hub.invalid/ai', token: '',
      fetch: async (url, init) => {
        asked.push(`${init.method} ${url}`);
        const req = JSON.parse(String(init.body));
        if (url.endsWith('/v1/weekly-summary') && req.facts) return new Response(JSON.stringify({ text: 'Alice played 60 minutes this week.' }), { status: 200, headers: { 'content-type': 'application/json' } });
        return new Response('{}', { status: 404 });
      },
    }),
  });
  try {
    office.tick();
    office.activity.save('alice', 'health_connect', [{ date: '2026-12-02', active_minutes: 60 }]);
    t.clock.set('2026-12-07T09:00:01Z');
    office.tick();
    await office.gm.settled();
    await office.gm.commentary.settled();
    assert.deepEqual([...new Set(asked)].sort(), ['POST https://hub.invalid/ai/v1/match-commentary', 'POST https://hub.invalid/ai/v1/weekly-summary']);
    const thread = office.store.get('SELECT body FROM board_threads WHERE author = ? ORDER BY created_at DESC LIMIT 1', GAME_MASTER.id);
    assert.match(String(thread?.body), /Alice played 60 minutes this week\./);
  } finally {
    if (before === undefined) delete process.env.OFFICE_AI_URL; else process.env.OFFICE_AI_URL = before;
    office.close();
  }
});

// ---- the action rate limit ----

test('anonymous actions are limited by the caller\'s address: behind a trusted proxy, the address it names', async () => {
  const { office } = testOffice({ auth: { type: 'none' }, server: { trust_proxy: true, client_ip_header: 'x-real-ip' } });
  const s = await startServer(office, { port: 0, host: '127.0.0.1' });
  try {
    const act = (ip: string) => fetch(`${s.url}/v0/actions`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': ip }, body: JSON.stringify({ spec: 'agent-office-feed/0.1', id: 'act-00001', type: 'clap' }) }).then(async (r) => { await r.arrayBuffer(); return r.status; });
    for (let i = 0; i < 60; i++) assert.notEqual(await act('203.0.113.5'), 429, `call ${i + 1}`);
    assert.equal(await act('203.0.113.5'), 429, 'the 61st in a minute');
    assert.notEqual(await act('203.0.113.6'), 429, 'another caller behind the same proxy has its own limit');
    // an IPv6 network counts once (its /64)
    for (let i = 0; i < 60; i++) await act(`2001:db8:1:2::${(i + 1).toString(16)}`);
    assert.equal(await act('2001:db8:1:2::ffff'), 429);
  } finally { await s.close(); office.close(); }
});
