// The image's start (docker/start.ts, the Dockerfile's command) without Docker: on a hosting platform the setup link
// has the platform's public address (Render, Railway, Fly.io) unless OFFICE_PUBLIC_URL names one; values that are not
// a plain address are not used; Railway without a public domain is warned about; a data folder this user cannot write
// stops the start with what to do; giving the data folder away (as root) never follows a link out of it. The image
// itself (root on a root-owned volume with links to /etc and /app in it, the node user) is checked by docker/smoke.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { ROOT } from './helpers.ts';
import { chownTree } from '../docker/chown-tree.ts';

const START = join(ROOT, 'docker', 'start.ts');
const PLATFORM = ['RENDER_EXTERNAL_URL', 'RAILWAY_PUBLIC_DOMAIN', 'RAILWAY_SERVICE_ID', 'RAILWAY_ENVIRONMENT_ID', 'FLY_APP_NAME'];
const env = (over: Record<string, string>): NodeJS.ProcessEnv => {
  // OFFICE_REACH_CHECK=0: the server does not call the made-up public addresses (reach.ts)
  const e: NodeJS.ProcessEnv = { ...process.env, OFFICE_LOG_LEVEL: 'info', OFFICE_REACH_CHECK: '0', ...over };
  for (const k of ['OFFICE_CONFIG', 'OFFICE_DATA_DIR', 'OFFICE_PUBLIC_URL', 'OFFICE_TRUST_PROXY', 'PORT', ...PLATFORM]) if (!(k in over)) delete e[k];
  return e;
};

/** Starts the image's start file on a new data folder; resolves, once the server answers, with the setup link and
 *  everything printed so far. (The server sets up its SIGTERM handler just after it prints the link: a stop sent
 *  before it answers a request could end it by the signal.) */
async function start(over: Record<string, string>): Promise<{ child: ChildProcess; base: string; out: string }> {
  const data = mkdtempSync(join(tmpdir(), 'office-start-'));
  const child = spawn(process.execPath, [START, '--data', data, '--port', '0', '--host', '127.0.0.1'], { cwd: data, env: env(over), stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  const { base, listen } = await new Promise<{ base: string; listen: string }>((resolve, reject) => {
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('no setup line: ' + out)); }, 15_000);
    const seen = (c: Buffer): void => {
      out += c;
      const m = /Open (\S+)\/setup\?code=[A-Z0-9]{4}-[A-Z0-9]{4} to set up your office/.exec(out);
      const l = /"msg":"setup mode: no office\.yaml yet","listening":"(http:\/\/127\.0\.0\.1:\d+)"/.exec(out);
      if (m && l) { clearTimeout(timer); resolve({ base: m[1], listen: l[1] }); }
    };
    child.stdout!.on('data', seen);
    child.stderr!.on('data', seen);
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`exited ${code}: ${out}`)); });
  });
  const health = await fetch(`${listen}/healthz`);
  const body = await health.json() as { ok?: boolean; setup?: boolean };
  assert.equal(health.status, 200);
  assert.ok(body.ok === true && body.setup === true, JSON.stringify(body));
  return { child, base, out };
}
const stop = (child: ChildProcess): Promise<number | null> => new Promise((r) => { child.removeAllListeners('exit'); child.on('exit', (code) => r(code)); child.kill('SIGTERM'); });

test('on a hosting platform the setup link has the platform\'s public address', async () => {
  const cases: Array<[Record<string, string>, string]> = [
    [{ RENDER_EXTERNAL_URL: 'https://office-test.onrender.com/' }, 'https://office-test.onrender.com'],
    [{ RAILWAY_PUBLIC_DOMAIN: 'office-test.up.railway.app', RAILWAY_SERVICE_ID: 'x' }, 'https://office-test.up.railway.app'],
    [{ FLY_APP_NAME: 'office-test' }, 'https://office-test.fly.dev'],
    // a custom domain: OFFICE_PUBLIC_URL wins
    [{ OFFICE_PUBLIC_URL: 'https://office.example.test', FLY_APP_NAME: 'office-test', OFFICE_TRUST_PROXY: '1' }, 'https://office.example.test'],
  ];
  for (const [over, want] of cases) {
    const { child, base, out } = await start({ OFFICE_TRUST_PROXY: '1', ...over });
    try {
      assert.equal(base, want, JSON.stringify(over));
      if (!over.OFFICE_PUBLIC_URL) assert.match(out, /the public address comes from the platform/);
      assert.doesNotMatch(out, /trust_proxy is off/);
    } finally { assert.equal(await stop(child), 0); }
  }
});

test('a platform value that is not a plain address is not used; Railway without a public domain is warned about', async () => {
  const bad: Array<Record<string, string>> = [{ RENDER_EXTERNAL_URL: 'https://office-test.onrender.com/path' },
    { RENDER_EXTERNAL_URL: 'http://office-test.onrender.com' }, { RAILWAY_PUBLIC_DOMAIN: 'office-test.up.railway.app/x' },
    { FLY_APP_NAME: 'office test' }, { RAILWAY_PUBLIC_DOMAIN: '', RAILWAY_SERVICE_ID: 'x' }];
  for (const over of bad) {
    const { child, base, out } = await start(over);
    try {
      assert.match(base, /^http:\/\/localhost:\d+$/, JSON.stringify(over));
      assert.doesNotMatch(out, /the public address comes from the platform/);
      if (over.RAILWAY_SERVICE_ID) assert.match(out, /Railway has no public domain for this service yet/);
    } finally { await stop(child); }
  }
});

test('a data folder this user cannot write stops the start, with what to do', { skip: process.getuid?.() === 0 || process.platform === 'win32' ? 'root can write any folder' : false }, () => {
  const data = mkdtempSync(join(tmpdir(), 'office-start-'));
  chmodSync(data, 0o500);
  try {
    const r = spawnSync(process.execPath, [START, '--data', data, '--port', '0'], { cwd: data, env: env({}), encoding: 'utf8', timeout: 15_000 });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /cannot be written by this user/);
    assert.match(r.stderr, /RAILWAY_RUN_UID=0/);
  } finally { chmodSync(data, 0o700); }
});

test('the data folder is given away without following a link: nothing outside it changes owner', { skip: process.platform === 'win32' ? 'no links here' : false }, () => {
  const base = mkdtempSync(join(tmpdir(), 'office-chown-'));
  const data = join(base, 'data'), outside = join(base, 'outside');
  mkdirSync(join(data, 'secrets'), { recursive: true });
  mkdirSync(outside);
  writeFileSync(join(data, 'office.yaml'), 'x');
  writeFileSync(join(data, 'secrets', 'key.json'), '{}');
  writeFileSync(join(outside, 'passwd'), 'root:x:0:0');
  // what anyone who could write in the folder may leave there: links to a folder and a file elsewhere, and a loop
  symlinkSync(outside, join(data, 'etc-link'));
  symlinkSync(join(outside, 'passwd'), join(data, 'passwd-link'));
  symlinkSync('..', join(data, 'secrets', 'up'));
  const uid = process.getuid!(), gid = process.getgid!();
  const seen: string[] = [];
  assert.equal(chownTree(data, uid + 1, gid + 1, [], (p) => { seen.push(relative(base, p)); }), 4);
  assert.deepEqual(seen.sort(), ['data', join('data', 'office.yaml'), join('data', 'secrets'), join('data', 'secrets', 'key.json')]);
  assert.equal(chownTree(data, uid, gid, [], () => assert.fail('all of it is this user\'s already')), 0);
  // a link as the folder itself, the whole disk, or a folder that holds the server's own files: refused
  symlinkSync(outside, join(base, 'data-link'));
  const never = (): void => assert.fail('nothing may change');
  assert.throws(() => chownTree(join(base, 'data-link'), uid + 1, gid + 1, [], never), /is not a folder/);
  assert.throws(() => chownTree('/', uid + 1, gid + 1, [], never), /server's own files/);
  assert.throws(() => chownTree(base, uid + 1, gid + 1, [join(base, 'app', 'server')], never), /server's own files/);
});
