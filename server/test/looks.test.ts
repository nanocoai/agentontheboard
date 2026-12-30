// How people and their agents look (theme office; spec/docs/looks.md): who may change whose, what a look is made of, the files
// that go with it (who sends, who reads, how much, and when they go), an agent's own two tools, and that none of it is there
// where it is switched off. What a file may be is in looks-files.test.ts. Made-up people (test/helpers.ts).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { BASE_CONFIG, SQL_LIMITS, specErrors, tempConfig, testOffice } from './helpers.ts';
import { model, png } from './made-files.ts';
import { startServer, type OfficeServer } from '../src/http.ts';
import { Actions, type ActionResult } from '../src/actions.ts';
import { adminEdit, adminState } from '../src/admin.ts';
import { snapshot } from '../src/feed.ts';
import { loadConfig } from '../src/config.ts';
import { openNodeSqlite } from '../src/db/node-sqlite.ts';
import { FILE_PIECE, fileFolder, fileTable } from '../src/runtime.ts';
import { CHANGES, FILES } from '../src/looks/looks.ts';
import { SENT_PER_MINUTE } from '../src/looks/api.ts';

const AT = '2026-12-02T12:00:00Z', DAY = 86_400_000;
const SVG = (n: number | string = 1): string => `<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="${n}"/></svg>`;
const more = ['dora', 'emil', 'fred', 'gina', 'hugo'].map((id) => ({ id, kind: 'human', name: `${id[0].toUpperCase()}${id.slice(1)} Example`, joined_at: '2026-01-01T00:00:00Z', identities: { demo: id } }));

/** An office without a web server: its actions, and its feed for somebody. */
function setup(over: Record<string, unknown> = {}) {
  const h = testOffice(over, AT), { office } = h, a = new Actions(office), viewer = (person: string) => ({ person, member: true, admin: person === 'alice' });
  let n = 0;
  const act = (person: string, type: string, fields: Record<string, unknown> = {}): Promise<ActionResult> => a.apply(viewer(person), { spec: 'agent-office-feed/0.1', type, id: `look-action-${++n}`, ...fields });
  const read = (person = 'carol') => { const f = snapshot({ office, viewer: viewer(person), base: 'http://localhost', now: office.now() }) as any; assert.deepEqual(specErrors('feed', f), []); return f; };
  const avatar = (of: string) => read().people.find((p: any) => p.id === of).avatar;
  const why = async (person: string, look: unknown, of?: string): Promise<string> => { const r = await act(person, 'look', { look, ...(of ? { person: of } : {}) }); return r.ok ? 'ok' : `${r.error?.code}: ${r.error?.message?.replace(/[\u2068\u2069]/g, '')}`; };
  return { ...h, act, read, avatar, why };
}

test('everybody chooses for themselves and for their agents, an admin for everybody, and null brings the office\'s look back', async () => {
  const h = setup({ people: [...BASE_CONFIG.people, ...more] }), { office, read, avatar, why } = h, f = read('carol');
  assert.deepEqual([f.office.features.looks, f.office.looks, f.viewer.can.includes('look')], [true, { models: true, logos: true }, true]);
  assert.deepEqual([avatar('alice'), avatar('bob')], [{ cast: 'default:bot-mint' }, undefined]);
  // the body and the colour are written where older apps read them
  assert.equal(await why('bob', { body: 'bot-gold', paint: '#FFCC00', eyes: 'code' }), 'ok');
  assert.deepEqual(avatar('bob'), { cast: 'default:bot-gold', colour: '#ffcc00', look: { body: 'bot-gold', paint: '#ffcc00', eyes: 'code' } });
  assert.equal(await why('alice', { ink: '#112233' }), 'ok');
  assert.deepEqual(avatar('alice'), { cast: 'default:bot-mint', look: { ink: '#112233' } }, 'without a body it is the one they had');
  assert.equal(await why('alice', { body: 'bot-sky' }, 'alice-bot'), 'ok');
  assert.equal(avatar('alice-bot').cast, 'default:bot-sky');
  assert.equal(await why('alice-bot', { body: 'bot-violet' }), 'ok', 'an agent for itself');
  // the whole look each time: what is not said is gone
  assert.equal(await why('bob', { eyes: 'cat' }), 'ok');
  assert.deepEqual(avatar('bob'), { cast: 'default:bot-mint', look: { eyes: 'cat' } });
  assert.equal(await why('bob', { body: 'bot-coral' }, 'alice'), 'forbidden: Only Alice or an admin can change this look.');
  assert.equal(await why('bob', null, 'alice-bot'), 'forbidden: Only the owner of Mint or an admin can change this look.');
  assert.equal(await why('alice-bot', { eyes: 'oval' }, 'alice'), 'forbidden: Only Alice or an admin can change this look.', 'an agent not for its owner');
  assert.equal(await why('bob', { eyes: 'oval' }, 'nobody'), 'not_found: There is no such person here.');
  // an admin takes it away
  assert.equal(await why('alice', null, 'bob'), 'ok');
  assert.equal(avatar('bob'), undefined);
  assert.equal(await why('alice', {}), 'ok');
  assert.deepEqual(avatar('alice'), { cast: 'default:bot-mint' }, 'an empty look is none');
  // a look goes to everybody's page: it changes so often in a minute, whoever changes it, and the same one again is no change
  const { clock } = h;
  for (let i = 0; i < CHANGES; i++) assert.equal(await why('emil', { ink: `#0000${String(10 + i)}` }), 'ok');
  assert.equal(await why('alice', { eyes: 'cat' }, 'emil'), `rate_limited: That look has changed ${CHANGES} times in a minute. Wait a moment.`);
  assert.equal(await why('emil', { ink: `#0000${9 + CHANGES}` }), 'ok');
  clock.add(61_000);
  assert.equal(await why('alice', { eyes: 'cat' }, 'emil'), 'ok');
  // the same again changes nothing: nobody's page hears of it
  await why('carol', { eyes: 'dots' });
  const at = office.cursor();
  assert.equal(await why('carol', { eyes: 'dots' }), 'ok');
  assert.equal(office.cursor(), at);
  // a character of a pack stays the character for older apps
  const p = { id: 'x', kind: 'agent', name: 'X', avatar: { cast: 'zoo:otter', colour: '#010203' } } as any;
  assert.deepEqual(office.looks.avatar(p, { body: 'bot-sky' }), { cast: 'zoo:otter', colour: '#010203', look: { body: 'bot-sky' } });
  office.close();
});

test('a look is what it says, in plain words when it is not; what it names must be here', async () => {
  const { office, avatar, why } = setup();
  for (const [look, no] of [
    [{ body: 'bot-pink' }, 'body is one of bot-mint, bot-coral, bot-sky, bot-gold, bot-violet, bot-blue.'], [{ body: 7 }, 'body is one of bot-mint, bot-coral, bot-sky, bot-gold, bot-violet, bot-blue.'],
    [{ paint: 'red' }, 'paint is a colour like #7fd6b4.'], [{ ink: '#12345' }, 'ink is a colour like #7fd6b4.'], [{ trim: 'url(#x)' }, 'trim is a colour like #7fd6b4.'],
    [{ eyes: 'laser' }, 'eyes is one of oval, pill, round, dots, pixel, cat, visor, code.'], [{ logo_at: 'foot' }, 'logo_at is one of chest, back, head.'],
    [{ hat: 'top' }, 'A look has no "hat". It has body, paint, trim, face, ink, eyes, logo, logo_at, model.'], [{ constructor: 1 }, 'A look has no "constructor". It has body, paint, trim, face, ink, eyes, logo, logo_at, model.'], [{ model: 'x' }, 'model is { file, tall, turn, lift, face }.'],
  ] as Array<[unknown, string]>) assert.equal(await why('bob', look), `invalid: ${no}`, JSON.stringify(look));
  for (const id of ['f_' + '0'.repeat(40), '../../office.yaml', 'f_', 7]) assert.equal(await why('bob', { logo: id }), 'not_found: There is no such picture any more. Send it again.');
  const logo = await office.looks.keep('bob', Buffer.from(SVG())), robot = await office.looks.keep('bob', model());
  assert.deepEqual([logo.type, robot.type], ['image/svg+xml', 'model/gltf-binary']);
  assert.equal(await why('bob', { logo: robot.id }), 'invalid: The logo is a picture, not a 3D model.');
  assert.equal(await why('bob', { model: { file: logo.id } }), 'invalid: model.file is a 3D model (.glb), not a picture.');
  assert.equal(await why('bob', { model: { file: 'f_' + 'a'.repeat(40) } }), 'not_found: There is no such model any more. Send it again.');
  for (const [m, no] of [[{ tall: 9 }, 'tall is 0.4 to 2.4 metres.'], [{ tall: '1' }, 'tall is 0.4 to 2.4 metres.'], [{ lift: -2 }, 'lift is -1 to 1 metres.'], [{ turn: 8 }, 'turn is 0 to 7, in eighths of a full turn.'], [{ turn: 0.5 }, 'turn is 0 to 7, in eighths of a full turn.'],
    [{ face: [0, 1, 0] }, 'face is [x, y, z, size] in metres: each -3 to 3, and a size of 0.02 to 1.'], [{ face: [0, 1, 0, 4] }, 'face is [x, y, z, size] in metres: each -3 to 3, and a size of 0.02 to 1.'], [{ spin: 1 }, 'A model has no "spin". It has file, tall, turn, lift and face.']] as Array<[object, string]>) assert.equal(await why('bob', { model: { file: robot.id, ...m } }), `invalid: ${no}`);
  assert.equal(await why('bob', { logo: logo.id, model: { file: robot.id, tall: 1.23456, turn: 2, face: [0, 1.1, 0.2, 0.3] } }), 'ok');
  assert.deepEqual(avatar('bob').look, { logo: logo.id, logo_at: 'chest', model: { file: robot.id, tall: 1.235, turn: 2, lift: 0, face: [0, 1.1, 0.2, 0.3] } });
  assert.equal(await why('bob', { logo_at: 'back', eyes: 'pill', body: null }), 'ok');
  assert.deepEqual(avatar('bob').look, { eyes: 'pill' }, 'a place for a logo without a logo is nothing');
  // what somebody asked for is not kept a second time with the action
  assert.equal(office.store.all("SELECT request FROM actions WHERE type = 'look'").every((r) => !String(r.request).includes('pill')), true);
  office.close();
});

test('switched off: no look, no files, no tools, and nothing is taken', async () => {
  for (const [what, over] of [['the office says so', { office: { looks: { on: false } } }], ['as a feature', { office: { features: { looks: false } } }], ['a class', { office: { theme: 'school' }, world: { teacher: 'alice' } }], ['a club', { office: { theme: 'padel' }, rules: { preset: 'sport' } }]] as Array<[string, Record<string, unknown>]>) {
    const h = setup(over), f = h.read('bob');
    assert.deepEqual([f.office.features.looks, f.office.looks, f.viewer.can.includes('look')], [false, undefined, false], what);
    assert.match(await h.why('bob', { eyes: 'cat' }), /^forbidden: This office turned that off\./, what);
    h.office.close();
  }
  // a look from before does not show while it is off, and is there again after
  const { office, avatar, why } = setup();
  await why('bob', { eyes: 'cat' });
  office.cfg.office.looks = { on: false };
  assert.equal(avatar('bob'), undefined);
  office.cfg.office.looks = { on: true };
  assert.deepEqual(avatar('bob').look, { eyes: 'cat' });
  // without 3D models: the body of before, and no new model
  const robot = await office.looks.keep('bob', model());
  await why('bob', { body: 'bot-sky', model: { file: robot.id } });
  office.cfg.office.looks = { models: false };
  assert.deepEqual(avatar('bob'), { cast: 'default:bot-sky', look: { body: 'bot-sky' } });
  assert.equal(await why('bob', { model: { file: robot.id } }), 'forbidden: This office turned 3D models off.');
  await assert.rejects(office.looks.keep('bob', model()), /turned 3D models off/);
  office.close();
  assert.throws(() => loadConfig(tempConfig({ office: { looks: { on: 'yes' } } })), /looks/);
});

test('an admin turns logos and 3D models off on the admin page: gone at once from every look, and back when they are on again', async () => {
  const { office, avatar, why, read } = setup({ office: { looks: { models: false } } });
  const allow = (looks?: unknown): string | null => adminEdit(office, 'settings', { name: 'Test Office', timezone: 'UTC', days: ['mon'], start: '09:00', end: '18:00', ...(looks === undefined ? {} : { looks }) });
  const shown = (): unknown[] => [read().office.looks, (adminState(office, { person: 'alice', member: true, admin: true }) as any).settings.looks];
  // office.yaml says no models: the page starts there, and what it says counts from then on
  assert.deepEqual(shown(), [{ models: false, logos: true }, 'logos']);
  assert.equal(allow('models'), null); assert.deepEqual(shown(), [{ models: true, logos: true }, 'models']);
  const logo = await office.looks.keep('bob', Buffer.from(SVG())), robot = await office.looks.keep('bob', model()), all = { eyes: 'cat', logo: logo.id, logo_at: 'back', model: { file: robot.id, tall: 1.5, turn: 0, lift: 0, face: null } };
  await why('bob', { eyes: 'cat', logo: logo.id, logo_at: 'back', model: { file: robot.id } });
  await why('alice', { logo: logo.id });
  assert.deepEqual(avatar('bob').look, all);
  assert.equal(allow('colours'), null);
  assert.deepEqual([...shown(), avatar('bob').look, avatar('alice')], [{ models: false, logos: false }, 'colours', { eyes: 'cat' }, { cast: 'default:bot-mint' }]);
  assert.deepEqual([await office.looks.file(logo.id), await office.looks.file(robot.id)], [null, null], 'nor by their address');
  assert.equal(await why('bob', { eyes: 'cat', logo: logo.id }), 'forbidden: This office turned logos off.');
  await assert.rejects(office.looks.keep('bob', Buffer.from(SVG(2))), /turned logos off/);
  // the name and the hours are saved without a word of looks: it stays. And who changes their eyes meanwhile keeps the rest
  assert.equal(allow(), null); assert.equal(shown()[1], 'colours');
  assert.equal(await why('bob', { eyes: 'dots' }), 'ok'); assert.deepEqual(avatar('bob').look, { eyes: 'dots' });
  office.clean(office.now(), 0);
  assert.equal(allow('models'), null);
  assert.deepEqual([avatar('bob').look, avatar('alice').look], [{ ...all, eyes: 'dots' }, { logo: logo.id, logo_at: 'chest' }]);
  assert.ok(await office.looks.file(logo.id) && await office.looks.file(robot.id), 'the files stayed');
  // an admin takes a look away also while it is off: all of it
  assert.equal(allow('logos'), null); assert.deepEqual(avatar('bob').look, { eyes: 'dots', logo: logo.id, logo_at: 'back' });
  assert.equal(await why('alice', null, 'bob'), 'ok'); allow('models'); assert.equal(avatar('bob'), undefined);
  assert.match(allow('everything')!, /colours, logos or models/); assert.equal(shown()[1], 'models');
  office.close();
  const club = setup({ office: { theme: 'padel' }, rules: { preset: 'sport' } });
  assert.equal((adminState(club.office, { person: 'alice', member: true, admin: true }) as any).settings.looks, undefined, 'a club has no looks to choose of'); club.office.close();
});

test('how much one may send: files a day, room for a person with their agents, room for the office', async () => {
  const { office, clock } = setup({ people: [...BASE_CONFIG.people, ...more] }), L = office.looks, S = office.store;
  for (let i = 0; i < FILES.day - 1; i++) await L.keep(i % 2 ? 'alice' : 'alice-bot', Buffer.from(SVG(i + 1)));
  assert.equal(S.get('SELECT COUNT(*) AS n FROM files WHERE person = ?', 'alice')!.n, FILES.day - 1, 'an agent\'s files are its owner\'s');
  const last = await L.keep('alice', Buffer.from(SVG('last')));
  await assert.rejects(L.keep('alice-bot', Buffer.from(SVG('one more'))), { status: 429, message: 'That were 30 files in a day. Send more tomorrow.' });
  assert.equal((await L.keep('alice', Buffer.from(SVG('last')))).id, last.id, 'one that is here already is no new one');
  await L.keep('bob', Buffer.from(SVG('bob')));
  clock.add(DAY + 1000);
  await L.keep('alice', Buffer.from(SVG('tomorrow')));
  // (rows only: their bytes are never read here)
  const fill = (person: string, mb: number, n: number): void => { for (let i = 0; i < n; i++) S.run('INSERT INTO files (id, type, size, person, at) VALUES (?,?,?,?,?)', `f_${person}${i}`, 'model/gltf-binary', mb * 1024 * 1024, person, '2026-01-01T00:00:00.000Z'); };
  fill('carol', 4, 10);
  await assert.rejects(L.keep('carol', Buffer.from(SVG('c'))), { status: 429, message: 'Your files take more than 40 MB. Those that no look uses go after a day.' });
  for (const p of ['dora', 'emil', 'fred', 'gina', 'hugo', 'x1', 'x2', 'x3', 'x4']) fill(p, 4, 10);
  await assert.rejects(L.keep('bob', Buffer.from(SVG('b'))), { status: 429, message: 'This office has no room for more files now. Those that no look uses go after a day.' });
  office.close();
});

test('a file that no look uses goes after a day, and so does the look of who left', async () => {
  const { office, clock, why } = setup(), L = office.looks, dir = join(office.dataDir, 'files'), here = (): string[] => readdirSync(dir).sort();
  const [a, b, c] = [await L.keep('bob', Buffer.from(SVG(1))), await L.keep('bob', png()), await L.keep('carol', model())];
  assert.deepEqual(here(), [a.id, b.id, c.id].sort());
  await why('bob', { logo: a.id });
  await why('carol', { logo: a.id, model: { file: c.id } });
  clock.add(DAY - 60_000); office.tick();
  assert.equal(here().length, 3, 'not before a day is over');
  clock.add(2 * 3_600_000); office.tick();
  assert.deepEqual(here(), [a.id, c.id].sort(), 'the one that nobody uses is gone');
  assert.equal(await L.file(b.id), null);
  // carol leaves: her look stays for a day (an edit of the office's file by mistake is no loss), then it goes, and her model
  office.ids.people.delete('carol');
  clock.add(2 * 3_600_000); office.tick();
  assert.equal(here().length, 2);
  clock.add(DAY); office.tick();
  assert.deepEqual([here(), office.store.all('SELECT person FROM looks').map((r) => r.person)], [[a.id], ['bob']]);
  // who will not come back (a hosted office is told so) is forgotten at once
  await why('alice-bot', { logo: a.id });
  office.ids.people.delete('alice-bot');
  office.clean(clock.now()); assert.equal(office.store.all('SELECT person FROM looks').length, 2);
  office.clean(clock.now(), 0); assert.deepEqual([office.store.all('SELECT person FROM looks').map((r) => r.person), here()], [['bob'], [a.id]]);
  // sent again, a file's day begins again
  const d = await L.keep('bob', png(4, 4));
  clock.add(DAY - 1000); assert.equal((await L.keep('bob', png(4, 4))).id, d.id);
  clock.add(2 * 3_600_000); office.tick();
  assert.equal(here().length, 2);
  office.close();
});

test('the bytes: in a folder on a computer, in pieces in a database of a hosted office; a name is never a way', async () => {
  const { office } = setup(), dir = join(office.dataDir, 'kept'), sql = openNodeSqlite(':memory:', SQL_LIMITS), id = 'f_' + 'ab'.repeat(20);
  const big = Buffer.alloc(FILE_PIECE * 4 - 7, 'office');
  for (const store of [fileFolder(dir), fileTable(sql)]) {
    assert.equal(await store.get(id), null);
    await store.put(id, big); await store.put(id, big);
    assert.ok((await store.get(id))!.equals(big));
    for (const bad of ['../office.sqlite', 'f_' + 'ab'.repeat(19) + '/.', id + '/../x', id.toUpperCase(), '', 'f_%2e%2e']) {
      await assert.rejects(store.put(bad, big), /not the id of a file/);
      assert.equal(await store.get(bad), null); await store.delete(bad);
    }
    assert.ok(await store.get(id));
  }
  assert.deepEqual(readdirSync(dir), [id]);
  assert.deepEqual(sql.all('SELECT part, length(bytes) AS n FROM file_parts ORDER BY part', []).map((r) => [r.part, r.n]), [[0, FILE_PIECE], [1, FILE_PIECE], [2, FILE_PIECE], [3, FILE_PIECE - 7]]);
  await fileFolder(dir).delete(id); await fileTable(sql).delete(id);
  assert.deepEqual([existsSync(join(dir, id)), sql.all('SELECT * FROM file_parts', [])], [false, []]);
  sql.close(); office.close();
});

// ---- over the web
let srv: OfficeServer, web: ReturnType<typeof testOffice>;
before(async () => { web = testOffice({ server: { port: 0 }, people: [...BASE_CONFIG.people, ...more], sources: [...BASE_CONFIG.sources, { id: 'board', type: 'board' }] }, AT); srv = await startServer(web.office, { port: 0, host: '127.0.0.1' }); });
after(async () => { await srv.close(); web.office.close(); });
const send = async (as: string | null, bytes: Buffer | string, headers: Record<string, string> = {}): Promise<{ status: number; body: any }> => {
  const r = await fetch(`${srv.url}/v0/files`, { method: 'POST', headers: { 'content-type': 'image/png', ...(as ? { 'x-office-as': as } : {}), ...headers }, body: typeof bytes === 'string' ? bytes : new Uint8Array(bytes) });
  return { status: r.status, body: await r.json() };
};
const get = (path: string, as: string | null = 'carol', headers: Record<string, string> = {}): Promise<Response> => fetch(srv.url + path, { headers: { ...(as ? { 'x-office-as': as } : {}), ...headers } });

test('a file is sent and read by members only, says what it is by its bytes, and never changes', async () => {
  assert.equal(((await (await get('/.well-known/agent-office')).json()) as any).endpoints.files, '/v0/files');
  const picture = png(20, 10), r = await send('bob', picture, { 'content-type': 'text/html' });
  assert.deepEqual([r.status, r.body.type], [200, 'image/png']);
  const f = await get(`/v0/files/${r.body.id}`), bytes = Buffer.from(await f.arrayBuffer());
  assert.equal(r.body.id, 'f_' + createHash('sha256').update(bytes).digest('hex').slice(0, 40));
  assert.deepEqual([f.status, bytes.length, r.body.size, f.headers.get('content-type'), f.headers.get('cache-control'), f.headers.get('x-content-type-options')], [200, bytes.length, bytes.length, 'image/png', 'private, max-age=31536000, immutable', 'nosniff']);
  assert.equal((await get(`/v0/files/${r.body.id}`, 'carol', { 'if-none-match': f.headers.get('etag')! })).status, 304);
  const svg = await send('bob', `<?xml version="1.0"?>${SVG(5)}`), shown = await get(`/v0/files/${svg.body.id}`);
  assert.deepEqual([svg.body.type, shown.headers.get('content-type'), shown.headers.get('content-security-policy')], ['image/svg+xml', 'image/svg+xml', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox"]);
  assert.match(await shown.text(), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  // nobody from outside sends or reads
  assert.deepEqual([(await send(null, picture)).status, (await get(`/v0/files/${r.body.id}`, null)).status, (await send('mallory', picture)).status], [403, 403, 403]);
  // no way through the folders, and nothing to change
  for (const path of ['/v0/files/office.yaml', '/v0/files/..%2f..%2foffice.yaml', `/v0/files/${r.body.id}%00`, `/v0/files/${r.body.id}/x`, `/v0/files/${r.body.id.toUpperCase()}`, '/v0/files/', `/v0/files/f_${'0'.repeat(40)}`]) assert.equal((await get(path)).status, 404, path);
  assert.equal((await get('/v0/files')).status, 405);
  assert.equal((await fetch(`${srv.url}/v0/files/${r.body.id}`, { method: 'DELETE', headers: { 'x-office-as': 'bob' } })).status, 405);
  // a page of another site
  assert.equal((await send('bob', picture, { origin: 'https://evil.example.com' })).status, 403);
});

test('an admin turns a kind of file off on the admin page: none goes in or out over the web, and all are back with it', async () => {
  const [logo, robot] = [await send('bob', SVG(31)), await send('bob', model(7))], given = async (): Promise<number[]> => { const l = await Promise.all([get(`/v0/files/${logo.body.id}`), get(`/v0/files/${robot.body.id}`)]); await Promise.all(l.map((r) => r.arrayBuffer())); return l.map((r) => r.status); };
  const allow = async (looks: string, as = 'alice'): Promise<number> => { const r = await fetch(`${srv.url}/admin/api/settings`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-office-as': as }, body: JSON.stringify({ name: 'Test Office', timezone: 'UTC', days: ['mon'], start: '09:00', end: '18:00', looks }) }); await r.text(); return r.status; };
  assert.deepEqual([logo.status, robot.status, await given()], [200, 200, [200, 200]]);
  assert.equal(await allow('colours', 'bob'), 403, 'only an admin');
  assert.deepEqual([await allow('logos'), await given(), (await send('bob', model(8))).body.error], [200, [200, 404], { code: 'forbidden', message: 'This office turned 3D models off.' }]);
  assert.deepEqual([await allow('colours'), await given(), (await send('bob', SVG(32))).body.error], [200, [404, 404], { code: 'forbidden', message: 'This office turned logos off.' }]);
  assert.deepEqual([await allow('models'), await given()], [200, [200, 200]]);
});

test('what is refused, with its reason', async () => {
  const no = async (as: string, bytes: Buffer | string, status: number, code: string, message: RegExp): Promise<void> => { const r = await send(as, bytes); assert.deepEqual([r.status, r.body.error?.code], [status, code], JSON.stringify(r.body)); assert.match(r.body.error.message, message); };
  await no('dora', '', 422, 'invalid', /The file is empty/);
  await no('dora', 'just words', 415, 'invalid', /Send a picture \(WebP, PNG, JPEG or SVG\) or a 3D model \(\.glb\)/);
  await no('dora', '<svg viewBox="0 0 1 1"><script/></svg>', 422, 'invalid', /<script>/);
  await no('dora', SVG('x'.repeat(33_000)), 413, 'too_large', /A drawing \(SVG\) is at most 32 kB/);
  await no('dora', Buffer.concat([png(), Buffer.alloc(260 * 1024)]), 413, 'too_large', /A picture is at most 256 kB/);
  await no('dora', Buffer.alloc(4 * 1024 * 1024 + 1), 413, 'too_large', /A file is at most 4 MB/);
  await no('dora', model(2, (d) => { d.buffers[0].uri = 'https://example.com/x.bin'; }), 422, 'invalid', /points to a file outside/);
  // nothing of all that was kept
  assert.equal(web.office.store.get("SELECT COUNT(*) AS n FROM files WHERE person = 'dora'")!.n, 0);
  // so many a minute
  for (let i = 0; i < SENT_PER_MINUTE; i++) assert.equal((await send('emil', SVG(i + 100))).status, 200);
  const r = await send('emil', SVG('again'));
  assert.deepEqual([r.status, r.body.error.code], [429, 'rate_limited']);
});

test('an agent chooses its own look with its own token, and may draw its logo', async () => {
  const made = await (await fetch(`${srv.url}/admin/api/agent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-office-as': 'alice' }, body: JSON.stringify({ name: 'Scout', owner: 'fred' }) })).json() as any;
  let n = 0;
  const rpc = async (method: string, params: unknown = {}): Promise<any> => ((await (await fetch(`${srv.url}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${made.token}` }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params }) })).json()) as any);
  const call = async (name: string, args: Record<string, unknown> = {}): Promise<{ no?: string; look?: any; [k: string]: any }> => { const r = (await rpc('tools/call', { name, arguments: args })).result; return r.isError ? { no: r.content[0].text } : r.structuredContent; };
  const tools = (await rpc('tools/list')).result.tools as any[];
  assert.deepEqual(tools.slice(-2).map((t) => t.name), ['my_look', 'set_my_look']);
  assert.ok(!('person' in tools.at(-1).inputSchema.properties), 'it is always its own');
  assert.match((await rpc('initialize', { protocolVersion: '2025-06-18' })).result.instructions, /my_look/);
  const first = await call('my_look');
  assert.deepEqual([first.look, first.choose.eyes.includes('visor'), first.choose.body.length], [null, true, 6]);
  // it draws a logo; what it does not say stays
  assert.deepEqual((await call('set_my_look', { body: 'bot-violet', eyes: 'pixel' })).look, { body: 'bot-violet', eyes: 'pixel' });
  const drawn = await call('set_my_look', { logo_svg: SVG(9), logo_at: 'back', paint: '#ABCDEF' });
  assert.deepEqual({ ...drawn.look, logo: 'f' }, { body: 'bot-violet', paint: '#abcdef', eyes: 'pixel', logo: 'f', logo_at: 'back' });
  assert.match(await (await get(`/v0/files/${drawn.look.logo}`)).text(), /r="9"/);
  assert.equal(web.office.store.get('SELECT person FROM files WHERE id = ?', drawn.look.logo)!.person, 'fred', 'its file counts for its owner');
  assert.deepEqual((await call('set_my_look', { logo: null, eyes: null })).look, { body: 'bot-violet', paint: '#abcdef' });
  const f = await (await get('/v0/feed')).json() as any;
  assert.deepEqual(f.people.find((p: any) => p.id === made.agent).avatar.look, { body: 'bot-violet', paint: '#abcdef' });
  // nothing for somebody else, nothing that is not a look, and a wrong field keeps no drawing
  const files = (): number => Number(web.office.store.get('SELECT COUNT(*) AS n FROM files')!.n), had = files();
  assert.match((await call('set_my_look', { person: 'alice', eyes: 'cat' })).no!, /A look has no "person"/);
  assert.match((await call('set_my_look', { eyes: 'laser', logo_svg: SVG(77) })).no!, /eyes is one of/);
  assert.match((await call('set_my_look', { logo_svg: '<svg viewBox="0 0 1 1"><script/></svg>' })).no!, /<script>/);
  assert.match((await call('set_my_look', { logo_svg: SVG(3), logo: drawn.look.logo })).no!, /not both/);
  assert.match((await call('set_my_look', { logo_svg: 5 })).no!, /SVG as text/);
  assert.match((await call('set_my_look')).no!, /at least one part/);
  assert.equal(files(), had);
  // its token sends files too, and reads them
  const sent = await fetch(`${srv.url}/v0/files`, { method: 'POST', headers: { authorization: `Bearer ${made.token}` }, body: SVG(42) });
  const doc = await sent.json() as any;
  assert.equal(sent.status, 200, JSON.stringify(doc));
  assert.deepEqual((await call('set_my_look', { logo: doc.id })).look, { body: 'bot-violet', paint: '#abcdef', logo: doc.id, logo_at: 'chest' });
  assert.equal((await fetch(`${srv.url}/v0/files/${doc.id}`, { headers: { authorization: `Bearer ${made.token}` } })).status, 200);
  assert.equal((await fetch(`${srv.url}/v0/files/${doc.id}`, { headers: { authorization: 'Bearer aot_' + 'x'.repeat(43) } })).status, 401);
});
