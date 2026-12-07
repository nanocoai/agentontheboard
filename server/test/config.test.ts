// office.yaml loading: the shipped examples are valid, mistakes give readable errors, admin overrides merge in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, existsSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { loadConfig, ConfigError, writeOverrides } from '../src/config.ts';
import { ROOT, tempConfig } from './helpers.ts';

test('the example configs are valid', () => {
  for (const f of ['office.example.yaml', 'office.demo.yaml']) {
    const c = loadConfig(join(ROOT, 'examples', f));
    assert.ok(c.people.length >= 4, f);
    assert.match(c.hash, /^[0-9a-f]{16}$/);
  }
});

test('the example configs name a layout, characters and seats the default pack has', () => {
  // the clients draw these offices from the default pack: an unknown id there leaves a person or the room out
  const pack = JSON.parse(readFileSync(join(ROOT, '..', 'packs', 'default', 'pack.json'), 'utf8'));
  const cast = new Set<string>(pack.cast.filter((c: { kind?: string }) => c.kind !== 'pet').map((c: { id: string }) => `default:${c.id}`));
  const pets = new Set<string>(pack.cast.filter((c: { kind?: string }) => c.kind === 'pet').map((c: { id: string }) => `default:${c.id}`));
  assert.ok(pets.size > 0, 'the default pack has a pet');
  for (const f of ['office.example.yaml', 'office.demo.yaml']) {
    const c = loadConfig(join(ROOT, 'examples', f));
    const ref = String(c.office.layout?.ref);
    const [packId, layoutId] = ref.split(':');
    assert.equal(packId, 'default', `${f}: layout ${ref}`);
    const layout = pack.layouts.find((l: { id: string }) => l.id === layoutId);
    assert.ok(layout, `${f}: the default pack has no layout ${layoutId}`);
    const floors = new Set<string>(layout.floors.map((x: { id: string }) => x.id));
    for (const fl of c.office.layout?.floors || []) assert.ok(floors.has(fl), `${f}: no floor ${fl} in ${ref}`);
    const details = JSON.parse(readFileSync(join(ROOT, '..', 'packs', 'default', layout.details), 'utf8'));
    const seats = new Set<string>([...(layout.seats || []), ...(details.seats || [])].map((x: { id: string }) => x.id));
    for (const p of c.people) {
      if (p.avatar?.cast) assert.ok(cast.has(p.avatar.cast), `${f}: ${p.id} uses ${p.avatar.cast}, not a person in the default pack`);
      if (p.avatar?.companion) assert.ok(pets.has(p.avatar.companion), `${f}: ${p.id}'s pet ${p.avatar.companion} is not a pet in the default pack`);
      if (p.seat) assert.ok(seats.has(p.seat), `${f}: ${p.id} sits at ${p.seat}, not a seat of ${ref}`);
    }
  }
});

test('mistakes give readable errors', () => {
  const bad = (over: Record<string, unknown>, re: RegExp) => assert.throws(() => loadConfig(tempConfig(over)), (e: unknown) => e instanceof ConfigError && re.test(e.message));
  bad({ admins: ['nobody'] }, /admins: unknown person nobody/);
  bad({ office: { timezone: 'Mars/Olympus' } }, /unknown zone/);
  bad({ auth: { type: 'oidc' } }, /oidc needs issuer/);
  bad({ sources: [{ id: 'x', type: 'webhook' }, { id: 'x', type: 'webhook' }] }, /duplicate id x/);
  bad({ rules: { levels: [{ xp: 0, name: 'A' }, { xp: 0, name: 'B' }] } }, /must rise/);
  bad({ people: 'everyone' }, /not valid/);
  bad({ people: [{ id: 'alice', kind: 'human', name: 'Alice', avatar: { cast: 'acme:robot' } }] }, /alice's character acme:robot is in pack acme, which this office does not serve/);
  bad({ people: [{ id: 'alice', kind: 'human', name: 'Alice', avatar: { cast: 'default:bot-mint', companion: 'acme:dog' } }] }, /alice's pet acme:dog is in pack acme, which this office does not serve/);
  bad({ people: [{ id: 'alice', kind: 'human', name: 'Alice', avatar: { cast: 'default:bot-mint', companion: 'a dog' } }] }, /not valid/);
  assert.doesNotThrow(() => loadConfig(tempConfig({
    office: { packs: [{ id: 'acme', version: '1.0.0', url: 'https://cdn.example.com/acme.pck', sha256: 'a'.repeat(64) }] },
    people: [{ id: 'alice', kind: 'human', name: 'Alice', avatar: { cast: 'acme:robot' } }],
  })), 'a character from a pack the office serves');
});

test('admin overrides add identities and rule changes without touching office.yaml', () => {
  const file = tempConfig();
  const c = loadConfig(file);
  writeOverrides(c, { identities: { bob: { github: ['bob-second'] } }, rules: { earn: { merge: { xp: 7 } } } });
  const c2 = loadConfig(file);
  assert.deepEqual(c2.people.find((p) => p.id === 'bob')!.identities!.github, ['bob-gh', 'bob-second']);
  assert.equal(c2.rules.earn.merge.xp, 7);
  assert.equal(c2.rules.earn.merge.on, 'merged', 'a partial rule keeps the rest');
  assert.notEqual(c2.hash, c.hash);
});

test('OFFICE_OVERRIDES_FILE keeps the admin edits elsewhere (the image: in /data, office.yaml read-only)', () => {
  const file = tempConfig();
  const dir = mkdtempSync(join(tmpdir(), 'office-data-'));
  const where = join(dir, 'office.overrides.yaml');
  process.env.OFFICE_OVERRIDES_FILE = where;
  try {
    const c = loadConfig(file);
    assert.equal(c.overridesPath, where);
    chmodSync(dirname(file), 0o555); // the config's folder cannot be written, as a read-only mount
    writeOverrides(c, { identities: { bob: { github: ['bob-second'] } } });
    assert.ok(existsSync(where));
    assert.ok(!existsSync(file.replace(/\.yaml$/, '.overrides.yaml')), 'nothing next to office.yaml');
    assert.deepEqual(loadConfig(file).people.find((p) => p.id === 'bob')!.identities!.github, ['bob-gh', 'bob-second']);
  } finally {
    delete process.env.OFFICE_OVERRIDES_FILE;
    chmodSync(dirname(file), 0o755);
  }
});
