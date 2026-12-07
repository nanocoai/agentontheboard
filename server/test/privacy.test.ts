// Privacy (spec/docs/privacy.md): per-viewer feeds; restricted items keep kind, time, people and points but lose
// text, full_text, summary, subject.title, subject.url and subject.ref; ids never carry refs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import YAML from 'yaml';
import { testOffice, specErrors } from './helpers.ts';
import { snapshot } from '../src/feed.ts';
import type { Viewer } from '../src/types.ts';

const SECRET = 'Quarterly numbers for the secret project';
function setup() {
  const t = testOffice();
  t.office.ingest('hook', {
    events: [
      { id: 's1', kind: 'merged', at: '2026-12-02T10:00:00Z', scope: 'secret-room', subject: { kind: 'pull_request', ref: 'core#42', title: SECRET, url: 'https://code.example.com/core/42', author: 'demo:bob' }, text: SECRET },
      { id: 'p1', kind: 'post', at: '2026-12-02T10:05:00Z', actor: 'demo:carol', scope: 'open-room', subject: { kind: 'thread', ref: 't1', title: 'Lunch?' }, text: 'Lunch at noon?' },
      { id: 'm1', kind: 'post', at: '2026-12-02T10:06:00Z', actor: 'demo:carol', subject: { kind: 'thread', ref: 't2', title: 'Members only' }, text: 'Members only text' },
    ],
    open: [{ id: 'w1', from: 'demo:alice', to: ['demo:bob'], since: Date.parse('2026-12-02T09:00:00Z'), scope: 'secret-room', subject: { kind: 'thread', ref: 'sec-1', title: SECRET }, text: SECRET, full_text: SECRET + ' (all of it)', summary: SECRET }],
    presence: [{ identity: 'demo:bob', lastActive: Date.parse('2026-12-02T11:55:00Z'), task: { title: SECRET, scope: 'secret-room' } }],
  } as never);
  return t;
}
const feedFor = (o: ReturnType<typeof testOffice>['office'], v: Viewer): any => snapshot({ office: o, viewer: v, base: 'http://localhost', now: o.now() });

test('a viewer without access gets restricted items without their text', () => {
  const { office } = setup();
  const bob = feedFor(office, { person: 'bob', member: true, admin: false });
  assert.deepEqual(specErrors('feed', bob), []);
  const s = JSON.stringify(bob);
  assert.ok(!s.includes('Quarterly'), 'no secret text');
  assert.ok(!s.includes('core#42') && !s.includes('code.example.com') && !s.includes('sec-1'), 'no refs or urls');
  const merged = bob.events.find((e: any) => e.kind === 'merged');
  assert.equal(merged.redacted, true);
  assert.equal(merged.visibility, 'restricted');
  assert.equal(merged.score.xp, 5, 'points stay');
  assert.equal(bob.waits[0].redacted, true);
  assert.equal(bob.waits[0].from, 'alice', 'people stay');
  assert.ok(!('text' in bob.waits[0]) && !('full_text' in bob.waits[0]) && !('summary' in bob.waits[0]));
  assert.equal(bob.presence.bob.task.redacted, true);
  const line = bob.scores.bob.history.find((h: any) => h.rule === 'merge');
  assert.equal(line.redacted, true);
  assert.equal(line.text, undefined);
  for (const e of bob.events) assert.match(e.id, /^e\d+$/, 'opaque event ids');
});

test('readers of the private scope see it', () => {
  const { office } = setup();
  const alice = feedFor(office, { person: 'alice', member: true, admin: false });
  assert.ok(JSON.stringify(alice).includes(SECRET));
  assert.equal(alice.events.find((e: any) => e.kind === 'merged').redacted, undefined);
});

test('anonymous viewers read public scopes only', () => {
  const { office } = setup();
  const anon = feedFor(office, { person: null, member: false, admin: false });
  assert.deepEqual(specErrors('feed', anon), []);
  assert.equal(anon.viewer, undefined);
  const s = JSON.stringify(anon);
  assert.ok(s.includes('Lunch at noon?'), 'public scope readable');
  assert.ok(!s.includes('Members only text'), 'members-only text hidden');
  assert.ok(!s.includes('Quarterly'));
});

test('admins are not readers by default', () => {
  const { office } = setup();
  const admin = feedFor(office, { person: 'carol', member: true, admin: true });
  assert.ok(!JSON.stringify(admin).includes('Quarterly'));
});

test('a source without any privacy setting is restricted (when in doubt)', () => {
  const t = testOffice({ sources: [{ id: 'hook', type: 'webhook', secret_env: 'TEST_HOOK_SECRET' }] });
  t.office.ingest('hook', { events: [{ id: 'x', kind: 'post', at: '2026-12-02T10:00:00Z', actor: 'demo:carol', text: 'Unknown privacy' }] });
  const bob = feedFor(t.office, { person: 'bob', member: true, admin: false });
  assert.equal(bob.events[0].redacted, true);
});

test('items of a source that is no longer in office.yaml stay restricted', async () => {
  const { office, file } = setup();
  office.ingest('hook', { events: [{ id: 'm9', kind: 'merged', at: '2026-12-02T11:00:00Z', actor: 'demo:alice', scope: 'secret-room', subject: { kind: 'pull_request', ref: 'core#43', title: SECRET, author: 'demo:alice' }, text: SECRET }] });
  // the admin removes (or renames) the source; its events, waits and history lines are still in the store
  const cfg = YAML.parse(readFileSync(file, 'utf8'));
  cfg.sources = [];
  writeFileSync(file, YAML.stringify(cfg));
  office.reload();
  for (const p of ['bob', 'carol']) {
    const f = feedFor(office, { person: p, member: true, admin: false });
    assert.deepEqual(specErrors('feed', f), []);
    assert.ok(!JSON.stringify(f).includes('Quarterly'), `no private text for ${p} after the source left the config`);
    assert.ok(!JSON.stringify(f).includes('core#4'), `no private refs for ${p}`);
  }
  // server-made items (the shop, gifts) stay readable by members
  office.gameEvent({ id: 'gift:test', kind: 'gift', at: '2026-12-02T11:30:00Z', actor: 'alice', text: 'Alice got a gift' });
  const bob = feedFor(office, { person: 'bob', member: true, admin: false });
  const gift = bob.events.find((e: any) => e.kind === 'gift');
  assert.equal(gift.redacted, undefined);
  assert.equal(gift.text, 'Alice got a gift');
});
