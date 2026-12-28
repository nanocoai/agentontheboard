// The image build context (Dockerfile.dockerignore): the server, the spec schemas, the Tower's page with its packer, and
// no local state. A local run leaves a database next to its config (data_dir, default ./data) and admin edits in
// office.overrides.yaml; none of that may end up in an image. And the Dockerfile's world-pack stage, which packs the
// Tower, done here step by step without Docker.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve, relative, sep } from 'node:path';
import { ROOT } from './helpers.ts';
import { loadConfig } from '../src/config.ts';
import { loadWorld } from '../src/world-page.ts';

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
    'server/test/helpers.ts', 'server/src/connectors/example/example.test.ts', 'server/src/connectors/example/test-people.ts',
    'web/tools/serve.mjs', 'web/dev/office.yaml', 'web/dev/data/office.sqlite', 'web/test/pack.test.mjs', 'web/build/index.html', 'web/work/pic.png']) {
    assert.equal(ignored(list, p), true, `${p} stays out of the image`);
  }
  for (const p of ['server/src/main.ts', 'server/docker/start.ts', 'server/src/connectors/plugins.ts', 'server/src/connectors/example/index.ts', 'server/package.json',
    'server/examples/office.demo.yaml', 'server/examples/office.example.yaml', 'server/catalog/default.yaml', 'server/rules/default.yaml',
    'server/schema/office.schema.json', 'spec/v0/feed.schema.json', 'server/src/page-files.ts', 'web/tools/pack.mjs', 'web/public/index.html',
    'web/public/office/main.js', 'web/public/assets/light/near/desks.bin', 'web/public/vendor/three/build/three.webgpu.js', 'web/public/vendor/three/LICENSE']) {
    assert.equal(ignored(list, p), false, `${p} is in the build context`);
  }
});

/** A stage of the Dockerfile: its instructions, each with what stands behind it. */
function stage(name: string): Array<{ word: string; rest: string }> {
  const lines = readFileSync(join(ROOT, 'Dockerfile'), 'utf8').replace(/^#.*\n/gm, '').replace(/\\\n/g, ' ').split('\n').map((l) => l.trim()).filter(Boolean);
  const from = lines.findIndex((l) => l.startsWith('FROM ') && l.endsWith(` AS ${name}`)), to = lines.findIndex((l, i) => i > from && l.startsWith('FROM '));
  assert.ok(from >= 0 && to > from, `the stage ${name}`);
  return lines.slice(from + 1, to).map((l) => ({ word: l.split(' ')[0], rest: l.slice(l.indexOf(' ') + 1).trim() }));
}

/** Does what world-pack does, with `page` in the place of web/public, in a folder of its own: what the RUN said, and /out. */
function worldPack(page: Record<string, string>): { status: number | null; said: string; out: string } {
  const list = rules(readFileSync(join(ROOT, 'Dockerfile.dockerignore'), 'utf8')), top = mkdtempSync(join(tmpdir(), 'office-image-')), out = join(top, 'out');
  let at = top, last = { status: null as number | null, said: '' };
  for (const { word, rest } of stage('world-pack')) {
    if (word === 'WORKDIR') { at = join(top, rest); mkdirSync(at, { recursive: true }); }
    else if (word === 'COPY') {
      const parts = rest.split(/\s+/), to = parts.pop()!;
      for (const from of parts) {
        assert.equal(ignored(list, from), false, `${from} is in the build context`);
        const target = join(at, to.endsWith('/') ? join(to, basename(from)) : to);
        mkdirSync(dirname(target), { recursive: true });
        if (from !== 'web/public') { cpSync(join(ROOT, '..', from), target, { recursive: true }); continue; }
        for (const [name, text] of Object.entries(page)) { mkdirSync(dirname(join(target, name)), { recursive: true }); writeFileSync(join(target, name), text); }
      }
    } else {
      assert.equal(word, 'RUN', 'only WORKDIR, COPY and RUN');
      const r = spawnSync('sh', ['-c', rest.replaceAll('/out', out)], { cwd: at, encoding: 'utf8' });
      last = { status: r.status, said: r.stdout + r.stderr };
    }
  }
  return { ...last, out };
}

const TOWER = {
  'index.html': '<!doctype html>\n<title>The Tower</title>\n<script type="module" src="./start.js"></script>\n',
  'start.js': "const at = new URL('./assets/', import.meta.url)\nexport const light = fetch(new URL('light/rooms.json', at))\n",
  'assets/light/rooms.json': '{"desks":{"far":"far/desks.bin"}}',
  'assets/light/far/desks.bin': 'x'.repeat(3000),
};
const without = (...gone: string[]): Record<string, string> => Object.fromEntries(Object.entries(TOWER).filter(([name]) => !gone.includes(name)));

test('the image packs the Tower with plain node and the files that its stage copies', () => {
  const made = worldPack(TOWER), b = loadWorld(made.out);
  assert.equal(made.status, 0, made.said);
  assert.deepEqual([...(b?.files.keys() ?? [])].sort(), ['assets/light/far/desks.bin', 'assets/light/rooms.json', 'start.js']);
  assert.ok(readdirSync(made.out).includes('build-id') && made.said.includes(`build ${b!.id}`));
  const df = readFileSync(join(ROOT, 'Dockerfile'), 'utf8');
  assert.match(df, /^COPY --from=world-pack \/out \/app\/world$/m);
  assert.match(df, /^ENV [\s\S]*?OFFICE_WORLD_DIR=\/app\/world \\$/m);
});

test('a page that is not whole stops the image\'s build', () => {
  const none = worldPack(without('assets/light/rooms.json', 'assets/light/far/desks.bin'));
  assert.equal(none.status, 1, none.said);
  assert.match(none.said, /the worked out light is not here: light\/rooms\.json/);
  const half = worldPack(without('assets/light/far/desks.bin'));
  assert.equal(half.status, 1, half.said);
  assert.match(half.said, /the worked out light is not here: light\/far\/desks\.bin/);
});
