// The schema validators the server uses are made at build time (tools/validators.ts writes src/generated/validators.js):
// the committed module is the tool's output for today's schemas, and it agrees with ajv compiling the same schemas at
// run time on every spec example and fixture, and on broken copies of each (the same answer and the same errors).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import * as generated from '../src/generated/validators.js';
import { SPEC } from '../src/config.ts';
import { demoBacklog, demoStep } from '../src/demo.ts';
import { officeDoc } from '../src/setup.ts';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { SCHEMAS, OUT_JS, OUT_DTS, validatorsModule, makeAjv, addFormats, type SchemaName } from '../tools/validators.ts';
import { BASE_CONFIG, ROOT, SPEC_V0 } from './helpers.ts';

test('the committed validators are the tool\'s output for today\'s schemas (node tools/validators.ts)', () => {
  const { js, dts } = validatorsModule();
  assert.ok(readFileSync(OUT_JS, 'utf8') === js, 'src/generated/validators.js is out of date: run node tools/validators.ts');
  assert.ok(readFileSync(OUT_DTS, 'utf8') === dts, 'src/generated/validators.d.ts is out of date: run node tools/validators.ts');
  assert.deepEqual(Object.keys(generated).sort(), Object.keys(SCHEMAS).sort());
});

// Another server (or a check of a feed) may compile the schemas with ajv's default options, where strict mode logs a
// warning for a keyword without its type: no schema of the spec's or the server's gives one. office.yaml's schema and
// the feed's have one oneLine rule, word for word (the app's WorldWords.one_line cleans the same characters: client
// test_office_words).
test("ajv's default options compile every schema of the spec and the server without a warning; oneLine is one rule", () => {
  const office = JSON.parse(readFileSync(SCHEMAS.office, 'utf8'));
  const feed = JSON.parse(readFileSync(join(SPEC_V0, 'feed.schema.json'), 'utf8'));
  const files = [...readdirSync(SPEC_V0).filter((f) => f.endsWith('.schema.json')).map((f) => join(SPEC_V0, f)),
    ...readdirSync(join(ROOT, 'schema')).filter((f) => f.endsWith('.json')).map((f) => join(ROOT, 'schema', f))];
  assert.ok(files.length >= 10, files.join(', '));
  for (const file of files) {
    const said: string[] = [];
    const keep = (...a: unknown[]): void => { said.push(a.map(String).join(' ')); };
    const ajv = new Ajv2020({ logger: { log: keep, warn: keep, error: keep } });
    addFormats(ajv);
    ajv.compile(JSON.parse(readFileSync(file, 'utf8')));
    assert.deepEqual(said, [], `${file}: ajv says nothing`);
  }
  assert.deepEqual(office.$defs.oneLine, feed.$defs.oneLine, "office.yaml's oneLine is the feed's");
  // the rule: no control character, no line break and no direction control (one turns the rest of a sentence around)
  const ajv = makeAjv();
  ajv.addSchema(feed);
  const oneLine = ajv.getSchema(`${feed.$id}#/$defs/oneLine`);
  assert.ok(oneLine);
  const refused = [0x00, 0x09, 0x0a, 0x0d, 0x1f, 0x7f, 0x85, 0x9f, 0x2028, 0x2029, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e,
    0x2066, 0x2067, 0x2068, 0x2069, 0x200e, 0x200f, 0x061c];
  for (const u of refused) assert.equal(oneLine(`lab${String.fromCodePoint(u)}B`), false, `oneLine refuses U+${u.toString(16)}`);
  assert.equal(oneLine('Lab upgrades \u00a0 🧪 👩\u200d🔬 é \u200b'), true, 'oneLine takes letters, spaces, emoji and joiners');
});

test('the server compiles no schema: nothing in src imports ajv but the generated module', () => {
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
  const files = walk(join(ROOT, 'src')).filter((f) => /\.[jt]s$/.test(f) && !f.includes(join('src', 'generated')));
  assert.ok(files.length > 50);
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), /from ['"]ajv(-formats)?(\/[^'"]*)?['"]/, `${f} imports ajv`);
});

// ---- the documents: every example and fixture of each schema ----

const T = Date.parse('2026-12-02T12:00:00Z');
const yamlDoc = (f: string): unknown => YAML.parse(readFileSync(f, 'utf8'));
/** A world as a hosting service configures one: oidc with members added at their first sign-in, no sources. */
const HOSTED = {
  office: { id: 'alpha', name: 'Alpha', timezone: 'Europe/Lisbon', theme: 'soccer', max_players: 12 },
  world: { calendar: [{ day: 'sat', time: '10:00' }] },
  people: [],
  sources: [],
  auth: { type: 'oidc', issuer: 'https://hub.example.com', audience: 'w-1', add_members: true, web_client_id: 'w-1-web', backchannel_url: 'http://127.0.0.1:9000' },
  server: { public_url: 'https://alpha.example.com', trust_proxy: true, client_ip_header: 'cf-connecting-ip' },
};
const SETUP = officeDoc(
  { v: 1, code: '', csrf_key: 'k', sessions: [], office: { name: 'Example Works', timezone: 'Europe/Lisbon', days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '18:00' },
    github: { account: 'example-works', account_type: 'org', account_id: 4242 }, people: [{ login: 'ana-example', id: 7, name: 'Ana Example', kind: 'human', cast: 'default:bot-mint' }], add_members: false } as never,
  { login: 'admin-example', id: 1, name: 'Admin Example' } as never, 'https://office.example.com', { api: 'https://api.github.com', hooks: true, webhookSecret: true, proxy: { trust_proxy: true, proxy_hops: 1 } } as never);

function corpus(): Record<SchemaName, Array<[string, unknown]>> {
  const examples = readdirSync(join(ROOT, 'examples')).filter((f) => /\.ya?ml$/.test(f));
  const actions = JSON.parse(readFileSync(join(SPEC_V0, 'examples', 'actions.sample.json'), 'utf8')) as unknown[];
  const types = JSON.parse(readFileSync(SCHEMAS.actions, 'utf8')).$defs.request.properties.type.enum as string[];
  const people = ['alice', 'bob', 'carol', 'dana'];
  const r = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);
  // the demo's backlog with one event of each kind (its many alike events add nothing here)
  const backlog = demoBacklog(people, T);
  backlog.events = backlog.events.filter((e, i, all) => all.findIndex((x) => x.kind === e.kind) === i);
  return {
    office: [
      ...examples.map((f): [string, unknown] => [`examples/${f}`, yamlDoc(join(ROOT, 'examples', f))]),
      ['the tests\' office (test/helpers.ts)', structuredClone(BASE_CONFIG)],
      ['the setup page\'s office.yaml (setup.ts officeDoc)', SETUP],
      ['a hosted world', HOSTED],
    ],
    actions: [
      ...actions.map((d, i): [string, unknown] => [`spec/v0/examples/actions.sample.json[${i}]`, d]),
      ...types.map((t): [string, unknown] => [`a bare ${t} request`, { spec: SPEC, id: `a-${t}`, type: t }]),
    ],
    event: [
      ['the demo\'s backlog (demo.ts)', backlog],
      ...[1, 2, 3, 4, 5].map((n): [string, unknown] => [`the demo's step ${n}`, demoStep(people, T + n * 60_000, n, r)]),
      ['one event', { id: 'pr-1-merged', kind: 'merged', at: '2026-12-02T10:00:00Z', actor: 'github:alice-gh', targets: ['github:bob-gh'], scope: 'open-room',
        subject: { kind: 'pull_request', ref: 'web#1', title: 'Fix the login page', url: 'https://example.com/web/pull/1', author: 'github:alice-gh' }, text: 'Merged web#1', data: { length: 1200 } }],
      ['a batch with waits and presence', { events: [{ id: 'q-1', kind: 'ask', at: '2026-12-02T09:00:00Z', actor: 'demo:alice' }],
        waits: { open: [{ id: 'w10', from: 'demo:alice', to: ['demo:bob'], since: '2026-12-02T09:00:00Z', kind: 'review', scope: 'open-room', text: 'Review the checkout',
          refs: ['web#12'], links: [{ ref: 'web#12', url: 'https://example.com/web/pull/12' }], follow_ups: [{ at: '2026-12-02T10:00:00Z', text: 'The total line is new.' }] }],
        close: [{ id: 'w9', at: '2026-12-02T11:59:00Z', why: 'answered' }] },
        presence: [{ identity: 'demo:bob', last_seen: '2026-12-02T11:00:00Z', last_active: '2026-12-02T10:30:00Z', task: { title: 'Checkout', until: '2026-12-02T13:00:00Z', scope: 'open-room' } }],
        cursor: 'c-42' }],
    ],
  };
}

/** Broken copies of a document: at each place in it a value of another type or out of its range, and in each object
 *  a key left out and an unknown one added. */
function* broken(doc: unknown): Generator<[string, unknown]> {
  const others = (v: unknown): unknown[] => (v === null ? [0] : Array.isArray(v) ? [{}] : typeof v === 'object' ? [[]]
    : typeof v === 'string' ? [42, '', '%%'] : typeof v === 'number' ? ['7', -1.5, 1e9] : typeof v === 'boolean' ? ['yes'] : [null]);
  function* at(v: unknown, path: string, set: (x: unknown) => unknown): Generator<[string, unknown]> {
    for (const o of others(v)) yield [`${path || '/'} = ${JSON.stringify(o)}`, set(o)];
    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) yield* at(v[i], `${path}/${i}`, (x) => set(v.map((y, j) => (j === i ? x : y))));
    } else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      yield [`${path || '/'} + an unknown key`, set({ ...o, not_a_key: 1 })];
      for (const k of Object.keys(o)) {
        const { [k]: _gone, ...rest } = o;
        yield [`${path}/${k} left out`, set(rest)];
        yield* at(o[k], `${path}/${k}`, (x) => set({ ...o, [k]: x }));
      }
    }
  }
  yield* at(doc, '', (x) => x);
}

test('the generated validators agree with ajv at run time on every example and fixture, and on broken copies', (t) => {
  const runtime = makeAjv();
  const ids = {} as Record<SchemaName, string>;
  for (const [name, file] of Object.entries(SCHEMAS) as Array<[SchemaName, string]>) {
    const schema = JSON.parse(readFileSync(file, 'utf8'));
    runtime.addSchema(schema);
    ids[name] = schema.$id;
  }
  for (const [name, docs] of Object.entries(corpus()) as Array<[SchemaName, Array<[string, unknown]>]>) {
    const rt = runtime.getSchema(ids[name])!, gen = generated[name];
    const check = (doc: unknown, where: string): boolean => {
      const ok = rt(doc) as boolean, errors = rt.errors ?? null; // no schema here is $async
      assert.equal(gen(doc), ok, where);
      assert.deepEqual(gen.errors ?? null, errors, where);
      return ok;
    };
    let valid = 0, invalid = 0;
    for (const [what, doc] of docs) {
      if (check(doc, `${name}: ${what}`)) valid++;
      else invalid++;
      for (const [how, copy] of broken(doc)) if (check(copy, `${name}: ${what}, ${how}`)) valid++; else invalid++;
    }
    // the examples and fixtures fit (a bare request of a type that needs more does not), and many copies do not
    for (const [what, doc] of docs) if (!what.startsWith('a bare ')) assert.ok(gen(doc), `${name}: ${what} is valid`);
    assert.ok(invalid > 200 && valid > 20, `${name}: ${valid} valid and ${invalid} invalid documents`);
    t.diagnostic(`${name}: ${docs.length} examples and fixtures, ${valid + invalid} documents with the broken copies (${invalid} invalid)`);
  }
});
