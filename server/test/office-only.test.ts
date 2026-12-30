// What only an office has: a room of one's own, looks with their files, pings, and the world table. In a classroom and in the
// clubs every door to them is closed, whatever their office.yaml says and whatever is in the store from before: the feed says
// nothing of them, and the actions, the files, the agents' tools and the table refuse. In an office all of it is there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice, specErrors } from './helpers.ts';
import { model, png } from './made-files.ts';
import { startServer } from '../src/http.ts';
import { FEATURES, OFFICE_ONLY, featureOn, snapshot } from '../src/feed.ts';

const SVG = '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="9"/></svg>', TABLE = 'https://hub.example.com/api/world-table';
/** A config that asks for everything. */
const ALL = { features: { homes: true, looks: true, pings: true }, looks: { on: true, logos: true, models: true }, links: { world: TABLE, help: 'https://example.com/help' } };
const WORLDS: Array<[theme: string, over: Record<string, unknown>]> = [
  ['office', { office: ALL }],
  ['school', { office: { ...ALL, theme: 'school' }, world: { teacher: 'alice' } }],
  ['padel', { office: { ...ALL, theme: 'padel' }, rules: { preset: 'sport' } }],
  ['soccer', { office: { ...ALL, theme: 'soccer' }, rules: { preset: 'sport' } }],
];

for (const [theme, over] of WORLDS) {
  const there = theme === 'office';
  test(`${theme}: rooms, looks and their files, pings and the world table are ${there ? 'all there' : 'behind closed doors'}`, async () => {
    const { office } = testOffice({ server: { port: 0 }, opening: { at: '2026-12-01T00:00:00Z', balances: { alice: { xp: 5000 }, bob: { xp: 5000 } } }, ...over });
    let asked = 0;
    (office as any).runtime = { ...office.runtime, fetchHub: async () => { asked++; return Response.json({ at: '2026-12-02T11:00:00Z', offices: [{ name: 'Null Island Ltd.', floors: 7, people: 3, velocity: 41, before: 38 }] }); } };
    // from before, when this was an office: a file, a look that wears it, a room, a ping
    const old = 'f_' + 'ab'.repeat(20);
    await office.runtime.files.put(old, Buffer.from(SVG));
    office.store.run('INSERT INTO files (id, type, size, person, at) VALUES (?,?,?,?,?)', old, 'image/svg+xml', SVG.length, 'bob', '2026-12-02T11:00:00Z');
    office.store.run('INSERT INTO looks (person, look, at, by_person) VALUES (?,?,?,?)', 'bob', JSON.stringify({ eyes: 'cat', logo: old, logo_at: 'back' }), '2026-12-02T11:00:00Z', 'bob');
    office.store.run('INSERT INTO homes (person, size, since, at, wall, floor, readme, things) VALUES (?,?,?,?,?,?,?,?)', 'bob', 'container', '2026-12-02T11:00:00Z', '2026-12-02T11:00:00Z', 'own', 'own', 'hello', '[]');
    const srv = await startServer(office, { port: 0, host: '127.0.0.1' });
    try {
      let n = 0;
      const get = (path: string, as = 'bob'): Promise<Response> => fetch(srv.url + path, { headers: { 'x-office-as': as } });
      const act = async (type: string, more: Record<string, unknown> = {}): Promise<string> => {
        const r = await (await fetch(`${srv.url}/v0/actions`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-office-as': 'bob' }, body: JSON.stringify({ spec: 'agent-office-feed/0.1', id: `only-${theme}-${++n}`, type, ...more }) })).json() as any;
        return r.ok ? 'ok' : `${r.error.code}: ${r.error.message}`;
      };
      // the feed
      const f = await (await get('/v0/feed')).json() as any, bob = f.people.find((p: any) => p.id === 'bob');
      assert.deepEqual(specErrors('feed', f), []);
      assert.equal(f.office.world.theme, theme);
      for (const x of OFFICE_ONLY) assert.deepEqual([x, f.office.features[x], featureOn(office, x)], [x, there, there]);
      assert.deepEqual([!!f.homes, !!f.shop.homes, !!f.office.looks, !!bob.avatar?.look, !!f.team.velocity], [there, there, there, there, there]);
      assert.deepEqual(['look', 'buy_home', 'arrange', 'star', 'ping'].filter((a) => f.viewer.can.includes(a)), there ? ['look', 'buy_home', 'arrange', 'star', 'ping'] : []);
      assert.deepEqual(f.office.links, there ? ALL.links : { help: ALL.links.help }, 'no way to the table');
      assert.equal((await (await get('/.well-known/agent-office')).json() as any).endpoints.files, there ? '/v0/files' : undefined);
      // the actions
      const off = 'forbidden: This office turned that off.', sofa = office.cfg.shop.homes.things.find((t) => t.price > 0)?.id ?? 'sofa';
      for (const [type, more, yes] of [['look', { look: { eyes: 'dots' } }, 'ok'], ['look', { look: null }, 'ok'], ['look', { look: { logo: old } }, 'ok'], ['buy_home', { size: 'container' }, 'already_owned: '], ['arrange', { home: { wall: 'own', floor: 'own', readme: 'hi', things: [] } }, 'ok'],
        ['star', { person: 'alice', on: true }, 'not_found: '], ['ping', { person: 'alice', wait: 'w_0123456789abcdef' }, 'not_found: ']] as Array<[string, Record<string, unknown>, string]>) {
        const r = await act(type, more);
        assert.ok(there ? r.startsWith(yes) : r === off, `${type} ${JSON.stringify(more)}: ${r}`);
      }
      assert.match(await act('buy', { item: sofa }), there ? /^ok$/ : /^not_found/);
      // the files: none goes in, not even a good one, and the old one does not come out
      const before = Number(office.store.get('SELECT COUNT(*) AS n FROM files')!.n);
      for (const bytes of [Buffer.from(SVG), png(), model()]) {
        const r = await fetch(`${srv.url}/v0/files`, { method: 'POST', headers: { 'x-office-as': 'bob' }, body: new Uint8Array(bytes) });
        assert.equal(r.status, there ? 200 : 404); await r.text();
        await (there ? office.looks.keep('bob', bytes) : assert.rejects(office.looks.keep('bob', bytes), /turned (logos|3D models) off/));
      }
      assert.equal(Number(office.store.get('SELECT COUNT(*) AS n FROM files')!.n) - before, there ? 3 : 0);
      assert.equal((await get(`/v0/files/${old}`)).status, there ? 200 : 404);
      assert.equal(!!(await office.looks.file(old)), there);
      // an agent's own two tools
      const made = await (await fetch(`${srv.url}/admin/api/agent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-office-as': 'alice' }, body: JSON.stringify({ name: 'Scout', owner: 'alice' }) })).json() as any;
      const rpc = async (method: string, params: unknown = {}): Promise<any> => (await fetch(`${srv.url}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${made.token}` }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params }) })).json();
      assert.deepEqual((await rpc('tools/list')).result.tools.map((t: any) => t.name).filter((t: string) => t.includes('look')), there ? ['my_look', 'set_my_look'] : []);
      for (const [name, args] of [['my_look', {}], ['set_my_look', { eyes: 'cat' }], ['set_my_look', { logo_svg: SVG }]] as const) {
        const r = await rpc('tools/call', { name, arguments: args });
        assert.deepEqual([!!r.result && !r.result.isError, r.error?.message], there ? [true, undefined] : [false, `Unknown tool: ${name}`]);
      }
      const own = await fetch(`${srv.url}/v0/files`, { method: 'POST', headers: { authorization: `Bearer ${made.token}` }, body: SVG }); assert.equal(own.status, there ? 200 : 404); await own.text();
      // the world table: nobody is even asked
      const t = await get('/v0/world-table'), doc = await t.json() as any;
      assert.deepEqual([t.status, asked, doc.offices?.length], there ? [200, 1, 1] : [404, 0, undefined]);
    } finally { await srv.close(); office.close(); }
  });
}

test('a flag of the config that only the apps know goes on as it is; one that the server knows is as the server does', () => {
  const { office } = testOffice({ office: { features: { idle_trips: false, homes: true, shop: false, tasks: true, smack: false } } });
  try {
    const { features } = snapshot({ office, viewer: { person: 'bob', member: true, admin: false }, base: 'http://localhost', now: office.now() }).office as any;
    assert.deepEqual([features.idle_trips, features.homes, features.shop, features.tasks, features.smack, features.looks], [false, false, false, false, false, true], 'no shop, no furniture; and only a class has tasks');
    assert.ok([...OFFICE_ONLY].every((f) => (FEATURES as readonly string[]).includes(f)));
  } finally { office.close(); }
});
