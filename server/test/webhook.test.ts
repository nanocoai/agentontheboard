// Signed webhook deliveries (spec/docs/transport.md, "Webhooks"): the signature covers a delivery id, a timestamp
// and the raw body; a delivery more than 5 minutes from the server's clock is refused, and a delivery id is taken
// once (a replayed delivery is dropped, also after a restart).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { dirname, join } from 'node:path';
import { testOffice, specErrors } from './helpers.ts';
import { snapshot } from '../src/feed.ts';
import { startServer, type OfficeServer } from '../src/http.ts';
import { signedHeaders, validateBatch, batchOutput, toBatch } from '../src/connectors/webhook.ts';
import { Office } from '../src/office.ts';
import { loadConfig } from '../src/config.ts';

const SECRET = 'test-secret';
const T = Date.parse('2026-12-02T12:00:00Z');
const sec = (ms: number) => Math.floor(ms / 1000);
const post = (srv: OfficeServer, body: string, headers: Record<string, string>) =>
  fetch(`${srv.url}/v0/hooks/hook`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });
const waitState = (o: Office, id: string) => o.store.get('SELECT state FROM waits WHERE id = ?', `hook:${id}`)?.state;

const open = JSON.stringify({ waits: { open: [{ id: 'w9', from: 'demo:alice', to: ['demo:bob'], since: '2026-12-02T09:00:00Z', kind: 'review', scope: 'open-room', text: 'Review the made-up checkout' }] } });
const close = JSON.stringify({ waits: { close: [{ id: 'w9', at: '2026-12-02T11:59:00Z', why: 'answered' }] } });

test('a webhook ask may carry later words and links; the feed keeps web links only', () => {
  const doc = { waits: { open: [{ id: 'w10', from: 'demo:alice', to: ['demo:bob'], since: '2026-12-02T09:00:00Z', scope: 'open-room', text: 'Review the made-up checkout',
    refs: ['web#12', 'web#14'], links: [{ ref: 'web#12', url: 'https://example.com/web/pull/12' }, { ref: 'web#14', url: 'javascript:void(0)' }],
    follow_ups: [{ at: '2026-12-02T10:00:00Z', text: 'The **total** line is new.' }] }] } };
  assert.deepEqual(validateBatch(doc), []);
  assert.notDeepEqual(validateBatch({ waits: { open: [{ ...doc.waits.open[0], follow_ups: [{ at: 'soon', text: 'x' }] }] } }), [], 'a follow-up needs a time');
  const t = testOffice();
  t.office.ingest('hook', batchOutput(toBatch(doc), t.office.now()) as never);
  const f = snapshot({ office: t.office, viewer: { person: 'bob', member: true, admin: false }, base: 'http://localhost', now: t.office.now() }) as any;
  const w = f.waits.find((x: any) => x.text === 'Review the made-up checkout');
  assert.deepEqual(w.follow_ups, [{ at: '2026-12-02T10:00:00Z', text: 'The **total** line is new.' }]);
  assert.deepEqual(w.links, [{ ref: 'web#12', url: 'https://example.com/web/pull/12' }], 'not a javascript: link');
  assert.deepEqual(specErrors('feed', f), []);
});

test('a replayed delivery is dropped: a closed wait does not open again', async () => {
  const t = testOffice({ server: { port: 0 } });
  let srv = await startServer(t.office, { port: 0, host: '127.0.0.1' });
  let office = t.office;
  try {
    const first = signedHeaders(SECRET, open, { delivery: 'd-open-1', timestamp: sec(T) });
    const r1 = await post(srv, open, first);
    assert.equal(r1.status, 200, await r1.clone().text());
    assert.equal(waitState(office, 'w9'), 'open');
    t.clock.add(60_000);
    assert.equal((await post(srv, close, signedHeaders(SECRET, close, { timestamp: sec(t.clock.now()) }))).status, 200);
    assert.equal(waitState(office, 'w9'), 'closed');

    // the same signed delivery again, inside its 5 minutes
    const again = await post(srv, open, first);
    assert.equal(again.status, 200);
    assert.equal(((await again.json()) as { duplicate?: boolean }).duplicate, true);
    assert.equal(waitState(office, 'w9'), 'closed', 'the replay changes nothing');

    // also after a restart (delivery ids are kept in the store)
    await srv.close();
    office.close();
    office = new Office(loadConfig(t.file), { clock: t.clock, dataDir: join(dirname(t.file), 'data') });
    srv = await startServer(office, { port: 0, host: '127.0.0.1' });
    const afterRestart = await post(srv, open, first);
    assert.equal(((await afterRestart.json()) as { duplicate?: boolean }).duplicate, true);
    assert.equal(waitState(office, 'w9'), 'closed');

    // once the 5 minutes are over the old delivery is refused by its timestamp, and its id is forgotten
    t.clock.add(5 * 60_000);
    assert.equal((await post(srv, open, first)).status, 401);
    await post(srv, close, signedHeaders(SECRET, close, { timestamp: sec(t.clock.now()) }));
    assert.equal(Number(office.store.get("SELECT COUNT(*) AS n FROM deliveries WHERE id = 'd-open-1'")?.n), 0, 'old ids are not kept');
  } finally { await srv.close(); office.close(); }
});

test('the signature covers the delivery id and the timestamp; old, future and unsigned deliveries are refused', async () => {
  const t = testOffice({ server: { port: 0 } });
  const srv = await startServer(t.office, { port: 0, host: '127.0.0.1' });
  try {
    const body = JSON.stringify({ id: 'p-1', kind: 'post', at: '2026-12-02T11:00:00Z', actor: 'demo:alice', scope: 'open-room', text: 'Made-up notes' });
    const ok = signedHeaders(SECRET, body, { delivery: 'd-1', timestamp: sec(T) });
    const refused: Array<[string, Record<string, string>]> = [
      ['older than 5 minutes', signedHeaders(SECRET, body, { delivery: 'd-2', timestamp: sec(T) - 301 })],
      ['more than 5 minutes ahead', signedHeaders(SECRET, body, { delivery: 'd-3', timestamp: sec(T) + 301 })],
      ['a new timestamp without a new signature', { ...ok, 'x-office-timestamp': String(sec(T) + 5) }],
      ['a new delivery id without a new signature', { ...ok, 'x-office-delivery': 'd-4' }],
      ['the body alone signed (the old way)', { 'x-office-signature': 'sha256=' + createHmac('sha256', SECRET).update(body).digest('hex') }],
      ['no timestamp', { 'x-office-delivery': ok['x-office-delivery'], 'x-office-signature': ok['x-office-signature'] }],
      ['no delivery id', { 'x-office-timestamp': ok['x-office-timestamp'], 'x-office-signature': ok['x-office-signature'] }],
      ['another secret', signedHeaders('not-the-secret', body, { delivery: 'd-5', timestamp: sec(T) })],
    ];
    for (const [what, headers] of refused) assert.equal((await post(srv, body, headers)).status, 401, what);
    assert.equal((await post(srv, body, signedHeaders(SECRET, body, { delivery: 'd-6', timestamp: sec(T) - 299 }))).status, 200, 'inside the window');
    assert.equal((await post(srv, body, ok)).status, 200);
  } finally { await srv.close(); t.office.close(); }
});
