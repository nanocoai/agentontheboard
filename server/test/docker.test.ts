// The image build context (Dockerfile.dockerignore): the server, the spec schemas, the pages of the Tower and the clubs with
// their packers, and no local state. A local run leaves a database next to its config (data_dir, default ./data) and admin
// edits in office.overrides.yaml; none of that may end up in an image. And the Dockerfile's stages that pack the pages
// (world-pack, clubs-pack), done here step by step without Docker.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve, relative, sep } from 'node:path';
import { ROOT } from './helpers.ts';
import { loadConfig } from '../src/config.ts';
import { loadPage, loadWorld } from '../src/world-page.ts';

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
    'web/tools/serve.mjs', 'web/dev/office.yaml', 'web/dev/data/office.sqlite', 'web/test/pack.test.mjs', 'web/build/index.html', 'web/work/pic.png',
    'web/clubs/tools/life.mjs', 'web/clubs/dev/padel.yaml', 'web/clubs/dev/data/padel/testpadel.sqlite', 'web/clubs/demo/club.js', 'web/clubs/test/gather.test.mjs', 'web/clubs/build/padel/index.html']) {
    assert.equal(ignored(list, p), true, `${p} stays out of the image`);
  }
  for (const p of ['server/src/main.ts', 'server/docker/start.ts', 'server/src/connectors/plugins.ts', 'server/src/connectors/example/index.ts', 'server/package.json',
    'server/examples/office.demo.yaml', 'server/examples/office.example.yaml', 'server/catalog/default.yaml', 'server/rules/default.yaml',
    'server/schema/office.schema.json', 'spec/v0/feed.schema.json', 'server/src/page-files.ts', 'web/tools/pack.mjs', 'web/public/index.html',
    'web/public/office/main.js', 'web/public/assets/light/near/desks.bin', 'web/public/vendor/three/build/three.webgpu.js', 'web/public/vendor/three/LICENSE',
    'web/clubs/public/padel.html', 'web/clubs/public/soccer/main.js', 'web/clubs/public/assets/light/padel-1.bin', 'web/clubs/tools/gather.mjs', 'web/clubs/tools/pack.mjs']) {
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

type Files = Record<string, string>;
/** Does what a packing stage does, with made-up `pages` in the place of its folders (web/public, web/clubs/public), in a folder
 * of its own: what the RUN said, and /out. */
function packing(name: string, pages: Record<string, Files>): { status: number | null; said: string; out: string } {
  const list = rules(readFileSync(join(ROOT, 'Dockerfile.dockerignore'), 'utf8')), top = mkdtempSync(join(tmpdir(), 'office-image-')), out = join(top, 'out');
  let at = top, last = { status: null as number | null, said: '' };
  for (const { word, rest } of stage(name)) {
    if (word === 'WORKDIR') { at = join(top, rest); mkdirSync(at, { recursive: true }); }
    else if (word === 'COPY') {
      const parts = rest.split(/\s+/), to = parts.pop()!;
      for (const from of parts) {
        assert.equal(ignored(list, from), false, `${from} is in the build context`);
        const target = join(at, to.endsWith('/') ? join(to, basename(from)) : to);
        mkdirSync(dirname(target), { recursive: true });
        if (!pages[from]) { cpSync(join(ROOT, '..', from), target, { recursive: true }); continue; }
        for (const [name, text] of Object.entries(pages[from])) { mkdirSync(dirname(join(target, name)), { recursive: true }); writeFileSync(join(target, name), text); }
      }
    } else {
      assert.equal(word, 'RUN', 'only WORKDIR, COPY and RUN');
      const r = spawnSync('sh', ['-c', rest.replaceAll('/out', out)], { cwd: at, encoding: 'utf8' });
      last = { status: r.status, said: r.stdout + r.stderr };
    }
  }
  return { ...last, out };
}

const worldPack = (page: Files): ReturnType<typeof packing> => packing('world-pack', { 'web/public': page });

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

const club = (name: string, more = ''): Files => ({
  [`${name}.html`]: `<!doctype html>\n<title>${name}</title>\n<script type="module" src="./${name}.js"></script>\n`, [`${name}.js`]: `import './club/slots.js'\nimport './link/link.js'\nimport './${name}/main.js'\n${more}`, [`${name}/main.js`]: `export const club = '${name}'\n`,
});

/** What both clubs' pages have, and their packer reads itself. */
const BOTH: Files = { 'club/slots.js': readFileSync(join(ROOT, '..', 'web/clubs/public/club/slots.js'), 'utf8') };

test('the image packs the clubs\' pages, each with only its own files and what it takes of the Tower\'s', () => {
  const shared = { ...TOWER, 'link/link.js': 'export const link = 1\n' }, made = packing('clubs-pack', { 'web/public': shared, 'web/clubs/public': { ...BOTH, ...club('padel'), ...club('soccer') } });
  assert.equal(made.status, 0, made.said);
  for (const name of ['padel', 'soccer'] as const) {
    const b = loadPage(name, join(made.out, name));
    assert.deepEqual([...(b?.files.keys() ?? [])].sort(), ['club/slots.js', 'link/link.js', `${name}.js`, `${name}/main.js`].sort());
    assert.ok(b!.id.startsWith(name) && made.said.includes(`build ${b!.id}`), b!.id);
  }
  const df = readFileSync(join(ROOT, 'Dockerfile'), 'utf8');
  for (const name of ['padel', 'soccer']) {
    assert.ok(new RegExp(`^COPY --from=clubs-pack /out/${name} /app/${name}$`, 'm').test(df), name);
    assert.ok(new RegExp(`^ENV [\\s\\S]*?OFFICE_${name.toUpperCase()}_DIR=/app/${name} \\\\$`, 'm').test(df), name);
  }
  const half = packing('clubs-pack', { 'web/public': shared, 'web/clubs/public': { ...BOTH, ...club('padel'), ...club('soccer', "import './soccer/crowd.js'\n") } });
  assert.equal(half.status, 1, half.said);
  assert.match(half.said, /soccer\.js imports '\.\/soccer\/crowd\.js', which is not there/);
});
