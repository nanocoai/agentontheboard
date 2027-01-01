// SPDX-License-Identifier: Apache-2.0
// start.sh, the last of the three lines that the site, the README and llms.txt tell people to copy: it starts the example office and
// opens it in the browser as soon as the office answers. Here Docker, the browser and the kind of computer are stand-ins that write down
// what they were asked, so nothing is built and no window opens. (.github/workflows/start.yml runs the three lines for real.)
//   node --test site/test/start.test.mjs
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), SCRIPT = join(REPO, 'start.sh'), OFFICE = 'http://localhost:8480/world';
const WORK = mkdtempSync(join(tmpdir(), 'office-start-'));
after(() => rmSync(WORK, { recursive: true, force: true }));

// Docker as the script needs it. READY: at which question the office answers. UP: how `up` ends. LIVES: how long the office runs
const DOCKER = `#!/bin/sh
echo "docker $*" >> "$LOG"
case "$*" in
  version) [ -z "\${ASLEEP:-}" ] || { echo "Cannot connect to the Docker daemon" >&2; exit 1; } ;;
  *" up "*) exit "\${UP:-0}" ;;
  *" exec "*) [ "$(grep -c " exec " "$LOG")" -ge "\${READY:-1}" ] ;;
  *" logs "*) echo "the last words of the office" ;;
  *" ps "*) echo 1234abcd ;;
  "wait "*) exec sleep "\${LIVES:-0}" ;;
esac
`;
let n = 0;
/** A computer of its own: only the programs that are named here, and what it is called. */
function computer({ system = 'Darwin', docker = true, ...env } = {}) {
  const at = join(WORK, `c${++n}`), log = join(at, 'log'), put = (name, text) => { writeFileSync(join(at, name), text); chmodSync(join(at, name), 0o755); };
  mkdirSync(at); writeFileSync(log, '');
  for (const name of ['sh', 'dirname', 'sed', 'grep', 'cat', 'sleep']) { const real = ['/bin/', '/usr/bin/'].map((d) => d + name).find(existsSync); assert.ok(real, name); symlinkSync(real, join(at, name)); }
  if (docker) put('docker', DOCKER);
  put('uname', `#!/bin/sh\necho "${system}"\n`);
  for (const name of ['open', 'xdg-open', 'explorer.exe']) put(name, `#!/bin/sh\necho "${name} $*" >> "$LOG"\n`);
  if (env.hurry) { rmSync(join(at, 'sleep')); put('sleep', '#!/bin/sh\n'); delete env.hurry; }
  return { env: { PATH: at, LOG: log, ...env }, said: () => readFileSync(log, 'utf8').trim().split('\n'), opened: () => readFileSync(log, 'utf8').split('\n').filter((l) => /^(open|xdg-open|explorer\.exe) /.test(l)) };
}
const run = (c, ...args) => { const r = spawnSync('/bin/sh', [SCRIPT, ...args], { cwd: '/', env: c.env, encoding: 'utf8', timeout: 20000 }); return { code: r.status, out: r.stdout, err: r.stderr }; };
/** Waits until `is()`, at most five seconds (a browser on Linux is opened beside the script, not before it goes on). */
const soon = async (is, what) => { for (let i = 0; i < 100; i++) { if (is()) return; await new Promise((r) => setTimeout(r, 50)); } assert.fail(what); };

test('it builds and starts the office, waits until the office answers, and only then opens the browser', () => {
  const c = computer({ READY: '3' }), r = run(c);
  assert.equal(r.code, 0, r.err);
  const said = c.said(), up = said.findIndex((l) => / up --build --detach$/.test(l)), asked = said.flatMap((l, i) => / exec -T office /.test(l) ? [i] : []), open = said.indexOf(`open ${OFFICE}`);
  assert.ok(said[up].includes('compose -f server/compose.yaml'), 'the example office of this repository, from wherever one calls the script');
  assert.equal(asked.length, 3); assert.ok(up < asked[0] && asked[2] < open, said.join('\n'));
  assert.equal(c.opened().length, 1, 'one window');
  assert.ok(r.out.includes(`Your office is open: ${OFFICE}\n`) && /Ctrl\+C closes it/.test(r.out));
  assert.ok(said.at(-1).endsWith('compose.yaml stop'), 'and when nobody waits any more, nothing of it goes on');
  assert.match(readFileSync(join(REPO, 'server', 'compose.yaml'), 'utf8'), /\$\{OFFICE_PORT:-8480\}:8080/, 'the two agree about the port');
});

test('Ctrl+C closes the office', async () => {
  const c = computer({ LIVES: '30' }), p = spawn('/bin/sh', [SCRIPT], { env: c.env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; p.stdout.on('data', (d) => { out += d; });
  const ended = new Promise((r) => p.on('exit', (code) => r(code)));
  await soon(() => c.said().some((l) => l.startsWith('docker wait ')), 'it stays until somebody closes it');
  assert.ok(!c.said().some((l) => / stop$/.test(l)));
  process.kill(-p.pid, 'SIGINT');   // as a terminal does it: to everything that runs there
  assert.equal(await ended, 0);
  assert.ok(c.said().at(-1).endsWith('compose.yaml stop'), c.said().join('\n')); assert.match(out, /Closed\. \.\/start\.sh opens it again\./);
});

test('-d: it ends when the office is open, and says how to close it', () => {
  const c = computer({ LIVES: '30' }), r = run(c, '-d');
  assert.equal(r.code, 0); assert.deepEqual(c.opened(), [`open ${OFFICE}`]);
  assert.ok(!c.said().some((l) => l.startsWith('docker wait ') || / stop$/.test(l))); assert.match(r.out, /To close it: docker compose -f server\/compose\.yaml stop/);
});

test('each computer opens its own browser, and one without a browser only says the address', async () => {
  for (const [what, env, by] of [
    ['a Mac', { system: 'Darwin' }, 'open'],
    ['Linux with a screen', { system: 'Linux', DISPLAY: ':0' }, 'xdg-open'],
    ['Linux with a screen, the newer kind', { system: 'Linux', WAYLAND_DISPLAY: 'wayland-0' }, 'xdg-open'],
    ['Windows with Git Bash', { system: 'MINGW64_NT-10.0-26100' }, 'explorer.exe'],
  ]) {
    const c = computer(env), r = run(c, '-d'); assert.equal(r.code, 0, what);
    await soon(() => c.opened().length, `${what}: a browser`); assert.deepEqual(c.opened(), [`${by} ${OFFICE}`], what);
  }
  for (const [what, env] of [['a server', { system: 'Linux' }], ['from another computer', { SSH_CONNECTION: '192.0.2.1 50000 192.0.2.2 22' }], ['a test at GitHub', { CI: 'true' }], ['somebody who says no', { NO_OPEN: '1' }]]) {
    const c = computer(env), r = run(c, '-d'); assert.equal(r.code, 0, what); assert.deepEqual(c.opened(), [], what); assert.ok(r.out.includes(OFFICE), what);
  }
});

test('another port is another address', () => {
  const c = computer({ OFFICE_PORT: '9000' }); assert.equal(run(c, '-d').code, 0); assert.deepEqual(c.opened(), ['open http://localhost:9000/world']);
});

test('when something is missing, it says what to do, and opens nothing', () => {
  for (const [what, env, says] of [
    ['no Docker', { docker: false }, /This needs Docker: https:\/\/docs\.docker\.com\/get-started\/get-docker\//],
    ['Docker is not started', { ASLEEP: '1' }, /Cannot connect to the Docker daemon[\s\S]*Start it, and run \.\/start\.sh again/],
    ['it cannot start', { UP: '17' }, /The office did not start[\s\S]*OFFICE_PORT=8481 \.\/start\.sh/],
    ['the office never answers', { READY: '1000', hurry: true }, /The office does not answer/],
  ]) {
    const c = computer(env), r = run(c); assert.equal(r.code, 1, what); assert.match(r.err, says, what); assert.deepEqual(c.opened(), [], what);
  }
  assert.match(run(computer({ READY: '1000', hurry: true })).out, /the last words of the office/);
  const c = computer(), help = run(c, '--help'); assert.equal(help.code, 0); assert.match(help.out, /^An office with made-up people[\s\S]*\.\/start\.sh -d[\s\S]*down -v\n$/); assert.equal(c.said().join(''), '', 'and asks Docker for nothing');
  assert.equal(run(computer(), '--what').code, 2);
});

test('Git on Windows leaves the line ends of every shell script alone: with Windows line ends neither this one nor the office\'s own starts', () => {
  const all = spawnSync('git', ['ls-files', '--eol', '*.sh'], { cwd: REPO, encoding: 'utf8' });
  assert.equal(all.status, 0, all.stderr);
  const rows = all.stdout.trim().split('\n'); assert.ok(rows.some((l) => l.endsWith('server/docker/demo.sh')), 'the script that the image starts with');
  for (const row of rows) assert.match(row, /^i\/lf\s+w\/lf\s+attr\/text eol=lf\s/, row);
  for (const f of [SCRIPT, join(REPO, 'server', 'docker', 'demo.sh')]) assert.ok(!readFileSync(f, 'utf8').includes('\r'), f);
});
