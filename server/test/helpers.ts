// Test helpers: a temporary office.yaml with made-up people, a fixed clock and schema validation against the spec.
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { loadConfig, merge, ajv } from '../src/config.ts';
import { Office } from '../src/office.ts';
import { log } from '../src/log.ts';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SPEC_V0 = join(ROOT, '..', 'spec', 'v0');

export const BASE_CONFIG = {
  office: { id: 'test', name: 'Test Office', timezone: 'UTC', work_hours: { days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '17:00' }, layout: { ref: 'default:studio' } },
  people: [
    { id: 'alice', kind: 'human', name: 'Alice Example', joined_at: '2026-01-01T00:00:00Z', avatar: { cast: 'default:bot-mint' }, identities: { demo: 'alice', github: 'alice-gh', email: 'alice@example.com' } },
    { id: 'bob', kind: 'human', name: 'Bob Example', joined_at: '2026-01-01T00:00:00Z', identities: { demo: 'bob', github: 'bob-gh', email: 'bob@example.com' } },
    { id: 'carol', kind: 'human', name: 'Carol Example', joined_at: '2026-01-01T00:00:00Z', identities: { demo: 'carol', email: 'carol@example.com' } },
    { id: 'alice-bot', kind: 'agent', name: 'Mint', owner: 'alice', shown: false, identities: { demo: 'alice/bot' } },
  ],
  sources: [
    { id: 'hook', type: 'webhook', secret_env: 'TEST_HOOK_SECRET', privacy: 'members', scopes: [{ id: 'secret-room', privacy: 'private', readers: ['alice'] }, { id: 'open-room', privacy: 'public' }] },
  ],
  auth: { type: 'none', impersonate: true },
  admins: ['alice'],
  rules: { gifts: { welcome: null, weekly: null } },
};

export class TestClock { t: number; constructor(iso: string) { this.t = Date.parse(iso); } now(): number { return this.t; } set(iso: string): void { this.t = Date.parse(iso); } add(ms: number): void { this.t += ms; } }

export function tempConfig(over: Record<string, unknown> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'office-test-'));
  const file = join(dir, 'office.yaml');
  const cfg = merge(structuredClone(BASE_CONFIG) as Record<string, unknown>, over);
  writeFileSync(file, YAML.stringify(cfg));
  return file;
}

export function testOffice(over: Record<string, unknown> = {}, at = '2026-12-02T12:00:00Z'): { office: Office; clock: TestClock; file: string } {
  process.env.TEST_HOOK_SECRET = 'test-secret';
  log.setLevel('error');
  const file = tempConfig(over);
  const clock = new TestClock(at);
  const office = new Office(loadConfig(file), { clock, dataDir: join(dirname(file), 'data') });
  return { office, clock, file };
}

const compiled = new Map<string, ReturnType<ReturnType<typeof ajv>['compile']>>();
/** Errors of a document against a spec schema (feed, actions, live, discovery). */
export function specErrors(name: 'feed' | 'actions' | 'live' | 'discovery', doc: unknown, def?: string): string[] {
  const a = ajv();
  const key = name + (def || '');
  let v = compiled.get(key);
  if (!v) {
    const schema = JSON.parse(readFileSync(join(SPEC_V0, `${name}.schema.json`), 'utf8'));
    if (!a.getSchema(schema.$id)) a.addSchema(schema);
    v = def ? a.compile({ $ref: `${schema.$id}#/$defs/${def}` }) : a.getSchema(schema.$id)!;
    compiled.set(key, v);
  }
  return v(doc) ? [] : (v.errors || []).slice(0, 10).map((e) => `${e.instancePath} ${e.message} ${JSON.stringify(e.params)}`);
}
