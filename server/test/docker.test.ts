// The image build context (Dockerfile.dockerignore): the server, the spec schemas, and no local state. A local run
// leaves a database next to its config (data_dir, default ./data) and admin edits in office.overrides.yaml; none of
// that may end up in an image.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve, relative, sep } from 'node:path';
import { ROOT } from './helpers.ts';
import { loadConfig } from '../src/config.ts';

interface Rule { re: RegExp; exclude: boolean }

/** .dockerignore patterns as Docker reads them: `*` and `?` stay inside one folder, `**` crosses folders, a
 * leading `!` re-includes, the last matching line wins, and a match on a folder covers everything in it. */
function rules(text: string): Rule[] {
  const out: Rule[] = [];
  for (let line of text.split('\n')) {
    line = line.trim();
    if (!line || line.startsWith('#')) continue;
    const exclude = !line.startsWith('!');
    const p = (exclude ? line : line.slice(1)).trim().replace(/^\/+/, '').replace(/\/+$/, '');
    let re = '';
    for (let i = 0; i < p.length; i++) {
      const ch = p[i];
      if (ch === '*' && p[i + 1] === '*') {
        i++;
        if (p[i + 1] === '/') i++;
        re += i + 1 >= p.length ? '.*' : '(.*/)?';
      } else if (ch === '*') re += '[^/]*';
      else if (ch === '?') re += '[^/]';
      else re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
    out.push({ re: new RegExp(`^${re}$`), exclude });
  }
  return out;
}
function ignored(list: Rule[], path: string): boolean {
  const parts = path.split('/');
  let out = false;
  for (const r of list) {
    for (let i = 1; i <= parts.length; i++) if (r.re.test(parts.slice(0, i).join('/'))) { out = r.exclude; break; }
  }
  return out;
}

test('the image build context has the server and the spec, never local databases, data folders or admin edits', () => {
  const list = rules(readFileSync(join(ROOT, 'Dockerfile.dockerignore'), 'utf8'));
  const repo = resolve(ROOT, '..');
  // where a local demo run keeps its database (Office: data_dir next to the config, file <office id>.sqlite)
  const demo = loadConfig(join(ROOT, 'examples', 'office.demo.yaml'));
  const db = relative(repo, join(resolve(demo.dir, demo.server.data_dir || 'data'), `${demo.office.id}.sqlite`)).split(sep).join('/');
  assert.equal(db, 'server/examples/data/demo.sqlite');
  for (const p of [db, `${db}-wal`, `${db}-shm`, 'server/examples/data/notes.txt', 'server/data/office.sqlite', 'server/office.sqlite',
    'server/office.sqlite-wal', 'server/examples/office.overrides.yaml', 'server/node_modules/ws/index.js', 'private/office.yaml', 'client/app/main.gd',
    'server/test/helpers.ts', 'server/src/connectors/example/example.test.ts', 'server/src/connectors/example/test-people.ts']) {
    assert.equal(ignored(list, p), true, `${p} stays out of the image`);
  }
  for (const p of ['server/src/main.ts', 'server/docker/start.ts', 'server/src/connectors/plugins.ts', 'server/src/connectors/example/index.ts', 'server/package.json',
    'server/examples/office.demo.yaml', 'server/examples/office.example.yaml', 'server/catalog/default.yaml', 'server/rules/default.yaml',
    'server/schema/office.schema.json', 'spec/v0/feed.schema.json']) {
    assert.equal(ignored(list, p), false, `${p} is in the image`);
  }
});
