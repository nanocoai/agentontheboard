// The server process without an office.yaml: it starts in setup mode and prints one link with the code (it works
// once); --check and --once need a config; a bad OFFICE_PUBLIC_URL stops it; a public address without trust_proxy is
// warned about; an office.yaml named by a relative path in the data folder keeps its store there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './helpers.ts';

const MAIN = join(ROOT, 'src', 'main.ts');
const env = (over: Record<string, string> = {}): NodeJS.ProcessEnv => {
  // OFFICE_REACH_CHECK=0: the server does not call the made-up public addresses (reach.ts)
  const e: NodeJS.ProcessEnv = { ...process.env, OFFICE_LOG_LEVEL: 'warn', OFFICE_REACH_CHECK: '0', ...over };
  for (const k of ['OFFICE_CONFIG', 'OFFICE_DATA_DIR', 'OFFICE_PUBLIC_URL', 'OFFICE_DOWNLOAD_URL', 'OFFICE_GITHUB_URL', 'OFFICE_GITHUB_API_URL', 'OFFICE_TRUST_PROXY', 'OFFICE_CLIENT_IP_HEADER', 'OFFICE_PROXY_HOPS', 'PORT']) if (!(k in over)) delete e[k];
  return e;
};

/** Starts the server and waits for its setup line. */
function start(args: string[], over: Record<string, string> = {}): Promise<{ child: ChildProcess; line: string; out: () => string }> {
  const cwd = mkdtempSync(join(tmpdir(), 'office-main-'));
  const child = spawn(process.execPath, [MAIN, ...args], { cwd, env: env(over), stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('no setup line: ' + out)); }, 15_000);
    child.stdout!.on('data', (c) => {
      out += c;
      const m = /Open (\S+) to set up your office/.exec(out);
      if (m) { clearTimeout(timer); resolve({ child, line: m[1], out: () => out }); }
    });
    child.stderr!.on('data', (c) => { out += c; });
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`exited ${code}: ${out}`)); });
  });
}
const stop = (child: ChildProcess): Promise<number | null> => new Promise((r) => { child.removeAllListeners('exit'); child.on('exit', (code) => r(code)); child.kill('SIGTERM'); });

test('no office.yaml: setup mode, one link with the code, only setup answers', async () => {
  const data = mkdtempSync(join(tmpdir(), 'office-main-data-'));
  const { child, line } = await start(['--data', data, '--port', '0', '--host', '127.0.0.1']);
  try {
    const u = new URL(line);
    assert.equal(u.hostname, 'localhost');
    assert.equal(u.pathname, '/setup');
    assert.match(u.searchParams.get('code')!, /^[BCDFGHJKLMNPQRSTVWXZ2-9]{4}-[BCDFGHJKLMNPQRSTVWXZ2-9]{4}$/);
    const local = `http://127.0.0.1:${u.port}`;
    const h = await (await fetch(`${local}/healthz`)).json() as { setup: boolean };
    assert.equal(h.setup, true);
    assert.equal((await fetch(`${local}/v0/feed`)).status, 503);
    const r = await fetch(`${local}/setup?code=${u.searchParams.get('code')}`, { redirect: 'manual' });
    assert.deepEqual([r.status, r.headers.get('location')], [303, '/setup']);
    assert.equal(statSync(join(data, 'secrets', 'setup.json')).mode & 0o777, 0o600);
    assert.equal(existsSync(join(data, 'office.yaml')), false);
  } finally { assert.equal(await stop(child), 0); }
});

test('the link uses OFFICE_PUBLIC_URL when it is set; without OFFICE_TRUST_PROXY=1 the server warns', async () => {
  const data = mkdtempSync(join(tmpdir(), 'office-main-data-'));
  let { child, line, out } = await start(['--data', data, '--port', '0', '--host', '127.0.0.1'], { OFFICE_PUBLIC_URL: 'https://office.example.test/' });
  try {
    assert.match(line, /^https:\/\/office\.example\.test\/setup\?code=[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    assert.match(out(), /the link works once/);
    assert.match(out(), /trust_proxy is off/, 'every caller would have the proxy\'s address');
  } finally { await stop(child); }
  ({ child, out } = await start(['--data', data, '--port', '0', '--host', '127.0.0.1'], { OFFICE_PUBLIC_URL: 'https://office.example.test/', OFFICE_TRUST_PROXY: '1' }));
  try { assert.doesNotMatch(out(), /trust_proxy is off/); } finally { await stop(child); }
});

test('a new deploy (OFFICE_CONFIG names a file that is not there yet) starts with a calm line, not a warning', async () => {
  const data = mkdtempSync(join(tmpdir(), 'office-main-data-'));
  const { child, out } = await start(['--data', data, '--port', '0', '--host', '127.0.0.1'], { OFFICE_CONFIG: join(data, 'config', 'office.yaml'), OFFICE_LOG_LEVEL: 'info' });
  try {
    const first = JSON.parse(out().split('\n').find((l) => l.startsWith('{'))!) as { level: string; msg: string };
    assert.deepEqual([first.level, first.msg], ['info', 'No office.yaml yet, so the setup page is on.']);
    assert.doesNotMatch(out(), /"level":"(warn|error)"/);
  } finally { await stop(child); }
});

test('an office.yaml named by a relative path in the data folder keeps its store there (not data/data)', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'office-main-'));
  mkdirSync(join(cwd, 'data'));
  writeFileSync(join(cwd, 'data', 'office.yaml'), JSON.stringify({
    office: { id: 'rel', name: 'Rel', timezone: 'UTC', layout: { ref: 'default:studio' } },
    people: [{ id: 'a', kind: 'human', name: 'A', avatar: { cast: 'default:bot-mint' } }], sources: [], auth: { type: 'none', viewer: 'a' }, admins: ['a'],
  }));
  const child = spawn(process.execPath, [MAIN, '--config', 'data/office.yaml', '--port', '0', '--host', '127.0.0.1'], { cwd, env: env({ OFFICE_LOG_LEVEL: 'info' }), stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    await new Promise<void>((resolve, reject) => {
      let out = '';
      const timer = setTimeout(() => reject(new Error('not started: ' + out)), 15_000);
      const seen = (c: Buffer): void => { out += c; if (out.includes('office server started')) { clearTimeout(timer); resolve(); } };
      child.stdout!.on('data', seen);
      child.stderr!.on('data', seen);
      child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`exited ${code}: ${out}`)); });
    });
    assert.ok(existsSync(join(cwd, 'data', 'rel.sqlite')), 'the store is in the data folder');
    assert.equal(existsSync(join(cwd, 'data', 'data')), false);
  } finally { await stop(child); }
});

test('--check and --once need a config; bad addresses stop the server', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'office-main-'));
  for (const flag of ['--check', '--once']) {
    const r = spawnSync(process.execPath, [MAIN, flag], { cwd, env: env(), encoding: 'utf8', timeout: 15_000 });
    assert.equal(r.status, 2, flag);
    assert.match(r.stderr, /config not found/);
  }
  for (const [k, v] of [['OFFICE_PUBLIC_URL', 'https://office.example.test/path'], ['OFFICE_PUBLIC_URL', 'office.example.test'], ['OFFICE_DOWNLOAD_URL', 'javascript:alert(1)']]) {
    const r = spawnSync(process.execPath, [MAIN, '--data', join(cwd, 'data'), '--port', '0'], { cwd, env: env({ [k]: v }), encoding: 'utf8', timeout: 15_000 });
    assert.equal(r.status, 2, `${k}=${v}`);
    assert.match(r.stderr, new RegExp(k));
  }
  // where the proxy puts the caller's address: a header name or a count, only behind a proxy the office trusts, one way
  const proxy: Array<[Record<string, string>, RegExp]> = [
    [{ OFFICE_CLIENT_IP_HEADER: 'Fly-Client-IP' }, /set OFFICE_TRUST_PROXY=1 too/],
    [{ OFFICE_PROXY_HOPS: '2' }, /set OFFICE_TRUST_PROXY=1 too/],
    [{ OFFICE_TRUST_PROXY: '1', OFFICE_CLIENT_IP_HEADER: 'Fly Client IP' }, /must be a header name/],
    [{ OFFICE_TRUST_PROXY: '1', OFFICE_CLIENT_IP_HEADER: 'x-forwarded-for' }, /a list that callers can add to/],
    [{ OFFICE_TRUST_PROXY: '1', OFFICE_PROXY_HOPS: '0' }, /a whole number from 1 to 10/],
    [{ OFFICE_TRUST_PROXY: '1', OFFICE_PROXY_HOPS: 'two' }, /a whole number from 1 to 10/],
    [{ OFFICE_TRUST_PROXY: '1', OFFICE_CLIENT_IP_HEADER: 'Fly-Client-IP', OFFICE_PROXY_HOPS: '2' }, /not both/],
  ];
  for (const [over, want] of proxy) {
    const r = spawnSync(process.execPath, [MAIN, '--data', join(cwd, 'data'), '--port', '0'], { cwd, env: env(over), encoding: 'utf8', timeout: 15_000 });
    assert.equal(r.status, 2, JSON.stringify(over));
    assert.match(r.stderr, want);
  }
});
