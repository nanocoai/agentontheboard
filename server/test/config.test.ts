// office.yaml loading: the shipped examples are valid, mistakes give readable errors, admin overrides merge in. A
// config also builds from objects, with the default documents handed over instead of read, and an office keeps its
// config edits and secrets where it is told: what a runtime without files needs.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs, { readFileSync, mkdtempSync, existsSync, chmodSync, readdirSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import YAML from 'yaml';
import { loadConfig, buildConfig, ConfigError, writeOverrides, type ConfigSource, type OfficeConfig, type Overrides } from '../src/config.ts';
import { useDefaults, defaultsFromText, fileDefaults } from '../src/defaults.ts';
import { defaultSport } from '../src/activity/sport.ts';
import { Office } from '../src/office.ts';
import type { SecretStore } from '../src/secrets.ts';
import { log } from '../src/log.ts';
import { BASE_CONFIG, ROOT, tempConfig } from './helpers.ts';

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

test("an office's own words load with its look; a person's wing is one office.yaml lists", () => {
  const lab = loadConfig(tempConfig({ office: { theme: { sign_text: 'EXAMPLE LAB', place: 'lab', place_icon: '🧪', seat: 'bench', upgrades_label: 'Lab upgrades' } } }));
  assert.deepEqual(lab.office.theme, { sign_text: 'EXAMPLE LAB', place: 'lab', place_icon: '🧪', seat: 'bench', upgrades_label: 'Lab upgrades' });
  assert.equal(lab.world.theme, 'office', 'an object without kind is the office');
  const bad = (over: Record<string, unknown>, re: RegExp) => assert.throws(() => loadConfig(tempConfig(over)), (e: unknown) => e instanceof ConfigError && re.test(e.message));
  bad({ office: { theme: { place: 'a place with a name past 24 letters' } } }, /not valid/);
  bad({ office: { theme: { place_icon: 'too long for an icon' } } }, /not valid/);
  // each word is one line: no new line, tab or other control character
  bad({ office: { theme: { place: 'lab\nB' } } }, /not valid/);
  bad({ office: { theme: { seat: 'bench\tA' } } }, /not valid/);
  bad({ office: { theme: { upgrades_label: 'Lab\u2028upgrades' } } }, /not valid/);
  bad({ office: { theme: { place_icon: '\u0007' } } }, /not valid/);
  const wings = [{ id: 'north', name: 'North wing' }, { id: 'south', name: 'South wing' }];
  const withWing = (wing: string) => BASE_CONFIG.people.map((p) => (p.id === 'alice' ? { ...p, wing } : p));
  const layout = (w: unknown[]) => ({ office: { layout: { ref: 'default:studio', wings: w } } });
  const c = loadConfig(tempConfig({ ...layout(wings), people: withWing('north') }));
  assert.deepEqual(c.office.layout.wings, wings);
  assert.equal(c.people.find((p) => p.id === 'alice')?.wing, 'north');
  bad({ ...layout(wings), people: withWing('west') }, /people: alice's wing west is not one of office.layout.wings/);
  bad({ people: withWing('north') }, /people: alice's wing north is not one of office.layout.wings/);
  bad(layout([...wings, { id: 'north', name: 'Another north' }]), /office.layout.wings: duplicate id north/);
  bad(layout([{ id: 'north', name: '  ' }]), /office.layout.wings: north needs a name/);
  bad(layout([{ id: 'north', name: 'North\nwing' }]), /not valid/);
  bad(layout([{ id: 'north', name: 'N'.repeat(41) }]), /not valid/);
  assert.equal(loadConfig(tempConfig(layout([{ id: 'north', name: 'N'.repeat(40) }]))).office.layout.wings?.[0].name, 'N'.repeat(40));
  bad(layout([{ id: 'North Wing', name: 'North wing' }]), /not valid/);
  bad(layout([{ id: 'north', name: 'North wing', seats: ['desk_00'] }]), /not valid/);
  // a sport world draws its own layout, without the office's wings; a person's wing is still one office.yaml lists
  const padel = loadConfig(tempConfig({ office: { theme: 'padel', layout: { ref: 'default:studio', wings } }, people: withWing('north') }));
  assert.deepEqual(padel.office.layout, { ref: 'default:padel_club' });
  assert.equal(padel.people.find((p) => p.id === 'alice')?.wing, 'north');
});

// A word that must be one line (oneLine: the theme's words, a wing's name) says why in words: no pattern, no lines
// about the theme's other form (a name). A YAML block (place: |) keeps its last new line: refused, with why and how to
// drop it (|-), so office.yaml and the spec stay one rule (a server that trimmed it would take what the spec refuses).
test('a word that is not one line is refused in plain words; a YAML block\'s last new line says why', () => {
  const why = (file: string): string => {
    try { loadConfig(file); } catch (e) { if (e instanceof ConfigError) return e.message; throw e; }
    return 'loaded';
  };
  const plain = why(tempConfig({ office: { theme: { place: 'lab\nB' } } }));
  assert.match(plain, /^office\.yaml is not valid:\n  \/office\/theme\/place must be one line, but it has a new line \(U\+000A\) at character 4: no new line, tab or other control character, and no direction control$/);
  assert.equal(why(tempConfig({ office: { theme: { seat: 'bench\tA' } } })).split('\n').length, 2, 'one line of why');
  assert.match(why(tempConfig({ office: { theme: { seat: 'bench\tA' } } })), /\/office\/theme\/seat must be one line, but it has a tab \(U\+0009\) at character 6/);
  assert.match(why(tempConfig({ office: { theme: { upgrades_label: 'Lab\u2028upgrades' } } })), /has a line break \(U\+2028\) at character 4/);
  assert.match(why(tempConfig({ office: { theme: { place_icon: '\u0007' } } })), /place_icon must be one line, but it has a control character \(U\+0007\) at character 1/);
  for (const u of [0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069, 0x200e, 0x200f, 0x061c]) {
    const hex = u.toString(16).toUpperCase().padStart(4, '0');
    assert.match(why(tempConfig({ office: { theme: { place: `lab${String.fromCodePoint(u)}` } } })),
      new RegExp(`/office/theme/place must be one line, but it has a direction control \\(U\\+${hex}\\) at character 4`), `U+${hex}`);
  }
  const wing = why(tempConfig({ office: { layout: { ref: 'default:studio', wings: [{ id: 'north', name: 'North\rwing' }] } } }));
  assert.match(wing, /\/office\/layout\/wings\/0\/name must be one line, but it has a carriage return \(U\+000D\) at character 6/);
  for (const m of [plain, wing]) assert.doesNotMatch(m, /pattern|\\u0000|oneOf|allowed values/, 'no pattern, no other form');
  // the same place in a YAML block: `place: |` keeps the last new line (refused, with why); `place: |-` drops it
  const block = (head: string): string => {
    const file = tempConfig({ office: { theme: { place: 'PLACE', seat: 'bench' } } });
    fs.writeFileSync(file, readFileSync(file, 'utf8').replace('place: PLACE', `place: ${head}\n      lab`));
    return file;
  };
  assert.match(why(block('|')), /\/office\/theme\/place must be one line, but it ends with a new line: a YAML block \(key: \| or key: >\) keeps its last new line\. Write the text on one line, or start the block with \|- or >- to drop it$/);
  assert.match(why(block('>')), /place must be one line, but it ends with a new line: a YAML block/);
  assert.equal(loadConfig(block('|-')).office.theme?.place, 'lab');
  // a quoted text with a new line at its end is no block: it is told of its new line only
  const quoted = tempConfig({ office: { theme: { place: 'PLACE', seat: 'bench' } } });
  fs.writeFileSync(quoted, readFileSync(quoted, 'utf8').replace('place: PLACE', 'place: "lab\\n"'));
  assert.match(why(quoted), /^office\.yaml is not valid:\n  \/office\/theme\/place must be one line, but it has a new line \(U\+000A\) at character 4: no new line, tab or other control character, and no direction control$/);
  // a word that breaks the rule hides no other mistake of the theme (a key it does not have), only the lines that say
  // the theme is not a theme's name (the enum and oneOf's own line)
  const both = why(tempConfig({ office: { theme: { place: 'lab\nB', colour: 'red' } } }));
  assert.match(both, /\/office\/theme\/place must be one line, but it has a new line \(U\+000A\) at character 4/);
  assert.match(both, /\/office\/theme must NOT have additional properties \{"additionalProperty":"colour"\}/);
  assert.doesNotMatch(both, /oneOf|allowed values|pattern/, 'no line about the theme\'s other form');
  assert.equal(both.split('\n').length, 3, 'two lines of why');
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
  // where the proxy puts the caller's address: only with trust_proxy, one way, and never a list callers can add to
  bad({ server: { client_ip_header: 'Fly-Client-IP' } }, /set trust_proxy: true too/);
  bad({ server: { proxy_hops: 2 } }, /set trust_proxy: true too/);
  bad({ server: { trust_proxy: true, client_ip_header: 'Fly-Client-IP', proxy_hops: 2 } }, /not both/);
  bad({ server: { trust_proxy: true, client_ip_header: 'X-Forwarded-For' } }, /is a list that callers can add to/);
  bad({ server: { trust_proxy: true, client_ip_header: 'Fly Client IP' } }, /not valid/);
  bad({ server: { trust_proxy: true, proxy_hops: 0 } }, /not valid/);
  for (const server of [{ trust_proxy: true, client_ip_header: 'Fly-Client-IP' }, { trust_proxy: true, proxy_hops: 2 }]) {
    assert.deepEqual(loadConfig(tempConfig({ server })).server, server);
  }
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

test('a config builds from objects as from its files, and leaves the objects it was given as they were', () => {
  const file = tempConfig({ office: { theme: 'soccer' } });
  writeOverrides(loadConfig(file), { identities: { bob: { github: ['bob-second'] } }, rules: { earn: { merge: { xp: 7 } } }, people: [{ id: 'dana', kind: 'human', name: 'Dana Example' }] });
  const fromFiles = loadConfig(file);
  const raw = YAML.parse(readFileSync(file, 'utf8')), ov = YAML.parse(readFileSync(fromFiles.overridesPath, 'utf8')) as Overrides;
  const given = structuredClone({ raw, ov });
  const origin = { path: fromFiles.path, dir: fromFiles.dir, overridesPath: fromFiles.overridesPath };
  assert.deepEqual(buildConfig(raw, ov, origin), fromFiles);
  assert.deepEqual({ raw, ov }, given, 'nothing it was given changed');
  const bad = (doc: unknown, re: RegExp) => assert.throws(() => buildConfig(doc, {}, origin), (e: unknown) => e instanceof ConfigError && re.test(e.message));
  bad({ ...raw, people: 'everyone' }, /office.yaml is not valid/);
  bad({ ...raw, admins: ['nobody'] }, /admins: unknown person nobody/);
  // objects have no YAML blocks: a text's last new line is a new line
  bad({ ...raw, office: { ...raw.office, theme: { place: 'lab\n' } } }, /\/office\/theme\/place must be one line, but it has a new line \(U\+000A\) at character 4: no new line/);
});

test('the default documents load without files: handed over once, nothing reads rules/, catalog/ or a schema', () => {
  const text = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8');
  const texts = { rules: text('rules', 'default.yaml'), sport: text('rules', 'sport.yaml'), catalog: text('catalog', 'default.yaml') };
  // a sport world: the sport preset over the default rules, as a hosted world would be
  const raw = YAML.parse(readFileSync(tempConfig({ office: { theme: 'soccer' } }), 'utf8'));
  const origin = { path: '/nowhere/office.yaml', dir: '/nowhere', overridesPath: '/nowhere/office.overrides.yaml' };
  const reads = (fn: () => void): string[] => {
    const spy = mock.method(fs, 'readFileSync');
    syncBuiltinESMExports();
    try { fn(); } finally { spy.mock.restore(); syncBuiltinESMExports(); }
    return spy.mock.calls.map((c) => String(c.arguments[0]));
  };
  let fromFiles: OfficeConfig | null = null, fromTexts: OfficeConfig | null = null;
  const onNode = reads(() => { fromFiles = buildConfig(raw, {}, origin); });
  assert.ok(['rules/default.yaml', 'catalog/default.yaml'].every((f) => onNode.some((r) => r.endsWith(join(...f.split('/'))))), `Node reads the files: ${onNode.join(', ')}`);
  useDefaults(defaultsFromText(texts));
  try {
    assert.deepEqual(reads(() => { fromTexts = buildConfig(raw, {}, origin); defaultSport(); }), [], 'no file read');
    assert.deepEqual(fromTexts, fromFiles);
    assert.deepEqual(defaultSport(), YAML.parse(texts.sport).sport);
    const a = defaultSport();
    a.per_minute = 99;
    assert.notEqual(defaultSport().per_minute, 99, 'each call a copy of its own');
  } finally {
    useDefaults(fileDefaults);
  }
});

test('an office keeps the admin page\'s edits and its secrets where it is told, with no file for either', () => {
  log.setLevel('error');
  process.env.TEST_HOOK_SECRET = 'test-secret';
  const dataDir = mkdtempSync(join(tmpdir(), 'office-no-files-'));
  const origin = { path: 'office.yaml', dir: dataDir, overridesPath: 'office.overrides.yaml' };
  let kept: Overrides = {};
  const configSource: ConfigSource = {
    reload: () => buildConfig(BASE_CONFIG, kept, origin),
    overrides: () => structuredClone(kept),
    saveOverrides: (_c, ov) => { kept = structuredClone(ov); },
  };
  const held = new Map<string, string>();
  const secrets: SecretStore = {
    read: (n) => held.get(n) ?? null,
    readJson: <T>(n: string): T | null => (held.has(n) ? (JSON.parse(held.get(n)!) as T) : null),
    write: (n, data) => { held.set(n, data); },
    writeJson: (n, v) => { held.set(n, JSON.stringify(v)); },
    remove: (n) => { held.delete(n); },
  };
  const office = new Office(buildConfig(BASE_CONFIG, kept, origin), { dataDir, configSource, secrets });
  try {
    const id = office.addSignedIn('oidc', 'sub-dana', 'Dana Example');
    assert.ok(kept.people?.some((p) => p.id === id), 'the edit is kept by the source');
    assert.ok(office.cfg.people.some((p) => p.id === id), 'and the office reloaded from it');
    assert.deepEqual(office.overrides(), kept);
    office.issuer.keys();
    assert.match(held.get('signing-key.pem') || '', /BEGIN PRIVATE KEY/, 'the signing key is kept in the store');
    assert.equal(office.githubApp(), null);
  } finally {
    office.close();
  }
  const files = readdirSync(dataDir).filter((f) => !/\.sqlite(-\w+)?$/.test(f));
  assert.deepEqual(files, [], 'no overrides file and no secrets folder');
});
