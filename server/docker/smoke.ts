// A smoke test of the server image (CI runs it for each platform; it needs Docker):
//   node server/docker/smoke.ts <image> [--platform linux/arm64] [--timeout 120] [--web]
// 1. The image as the platforms start it, locked down (read-only, no capabilities) on an empty volume: it declares no
//    VOLUME (Railway refuses one), runs as the node user, prints the setup link with a code that works once, answers
//    /healthz, /, /setup and the code, keeps its secrets 0600 in /data/secrets, prints none of them, turns healthy and
//    stops cleanly on SIGTERM.
// 2. Started as root on a volume that root owns (as Railway mounts one), with links to /etc and /app in it: the
//    folder goes to the node user without following them, the server runs as that user, and the setup link has the
//    platform's address.
// 3. Started as the node user on that kind of volume: it stops at once and says what to do.
// 4. An office (the demo config) with a live client that stays silent: docker stop -t 10 ends it at once, cleanly.
//    Before it stops, the office in a browser: with --web (an image built with the web build, as CI builds it) /play
//    opens the app, its page has the CSP the build needs, and the engine comes pre-compressed and kept a year; without
//    --web /play says that this server has no web build. The same for the Tower at /world, which every image has, as it has
//    the pages of the clubs.
// Each check prints a line; the first failure prints the container's log and ends with status 1. The containers and
// volumes are removed in every case.
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { connect, type Socket } from 'node:net';
import { parseArgs } from 'node:util';

const { values: a, positionals } = parseArgs({ options: { platform: { type: 'string' }, timeout: { type: 'string', default: '120' }, web: { type: 'boolean' } }, allowPositionals: true });
const IMAGE = positionals[0];
if (!IMAGE) { process.stderr.write('usage: node server/docker/smoke.ts <image> [--platform linux/arm64] [--timeout 120] [--web]\n'); process.exit(2); }
const WAIT_MS = Number(a.timeout) * 1000;
const PLATFORM = a.platform ? ['--platform', a.platform] : [];
const RUN = `office-smoke-${randomBytes(4).toString('hex')}`;
const CODE = /^Open (\S+)\/setup\?code=([BCDFGHJKLMNPQRSTVWXZ2-9]{4}-[BCDFGHJKLMNPQRSTVWXZ2-9]{4}) to set up your office$/m;
const made: { containers: string[]; volumes: string[] } = { containers: [], volumes: [] };
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const docker = (...args: string[]): string => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const logs = (name: string): string => { const r = spawnSync('docker', ['logs', name], { encoding: 'utf8' }); return `${r.stdout}${r.stderr}`; };
let current = '';
function ok(what: string): void { process.stdout.write(`ok: ${what}\n`); }
function check(cond: unknown, what: string): asserts cond {
  if (cond) { ok(what); return; }
  throw new Error(what);
}
async function until<T>(get: () => T | null | undefined | false, what: string, ms = WAIT_MS): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = get();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await sleep(500);
  }
}
function volume(): string { const v = `${RUN}-${made.volumes.length}`; docker('volume', 'create', v); made.volumes.push(v); return v; }
function start(name: string, args: string[], cmd: string[] = []): void {
  current = name;
  made.containers.push(name);
  docker('run', '-d', '--name', name, ...PLATFORM, ...args, IMAGE, ...cmd);
}
const status = (name: string): { running: boolean; exit: number; health: string } => {
  const [running, exit, health] = docker('inspect', '-f', '{{.State.Running}} {{.State.ExitCode}} {{if .State.Health}}{{.State.Health.Status}}{{end}}', name).split(' ');
  return { running: running === 'true', exit: Number(exit), health: health || '' };
};
async function setupLine(name: string): Promise<{ base: string; code: string; log: string }> {
  return until(() => {
    const log = logs(name), m = CODE.exec(log);
    if (!m && !status(name).running) throw new Error('the container stopped before it printed the setup link');
    return m ? { base: m[1], code: m[2], log } : null;
  }, 'the setup link in the log');
}
const exec = (name: string, ...cmd: string[]): string => docker('exec', name, ...cmd);
const ids = (name: string): string[] => exec(name, 'cat', '/proc/1/status').split('\n').filter((l) => /^(Uid|Gid):/.test(l)).flatMap((l) => l.split(/\s+/).slice(1));

/** The files in <data>/secrets: modes, owners and the values that must never be in a log. */
function secrets(name: string): { files: Array<{ name: string; mode: string; uid: string }>; dirMode: string; values: string[]; code: string } {
  const script = `const fs=require('fs'),p='/data/secrets';const d=fs.statSync(p);console.log(JSON.stringify({dir:(d.mode&0o777).toString(8),files:fs.readdirSync(p).map(f=>{const s=fs.statSync(p+'/'+f);return{name:f,mode:(s.mode&0o777).toString(8),uid:String(s.uid),text:fs.readFileSync(p+'/'+f,'utf8')}})}))`;
  const got = JSON.parse(exec(name, 'node', '-e', script)) as { dir: string; files: Array<{ name: string; mode: string; uid: string; text: string }> };
  const values: string[] = [];
  let code = '';
  const walk = (v: unknown, key = ''): void => {
    if (typeof v === 'string') { if (key === 'code') code = v; else if (v.length >= 12) values.push(v); }
    else if (Array.isArray(v)) v.forEach((x) => walk(x));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  for (const f of got.files) {
    try { walk(JSON.parse(f.text)); } catch { values.push(...f.text.split('\n').map((l) => l.trim()).filter((l) => l.length >= 12)); }
  }
  return { files: got.files.map(({ name, mode, uid }) => ({ name, mode, uid })), dirMode: got.dir, values, code };
}
function noSecretsIn(log: string, values: string[], extra: string[] = []): void {
  const leaked = [...values, ...extra].filter((v) => log.includes(v));
  check(leaked.length === 0 && !/-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_/.test(log),
    `the log prints no secret (${values.length + extra.length} values checked)`);
}
async function http(port: string, path: string, headers: Record<string, string> = {}): Promise<{ status: number; body: string; cookie: string; location: string }> {
  const r = await fetch(`http://127.0.0.1:${port}${path}`, { headers, redirect: 'manual' });
  return { status: r.status, body: await r.text(), cookie: (r.headers.get('set-cookie') || '').split(';')[0], location: r.headers.get('location') || '' };
}

async function plain(): Promise<void> {
  const cfg = JSON.parse(docker('image', 'inspect', '-f', '{{json .Config}}', IMAGE)) as { User: string; Volumes: Record<string, unknown> | null; Env: string[]; Healthcheck?: { Test: string[] }; ExposedPorts?: Record<string, unknown>; Cmd: string[] };
  check(cfg.User === 'node', 'the image runs as the node user');
  check(!cfg.Volumes || Object.keys(cfg.Volumes).length === 0, 'the image declares no VOLUME (Railway refuses one; each platform mounts its own at /data)');
  check(cfg.Env.includes('OFFICE_DOWNLOAD_URL=https://agentontheboard.dev/#apps'), 'the done page and the invite page link the apps\' page by default');
  check(cfg.Env.includes('OFFICE_PLAY_DIR=/app/play'), 'the office serves the web build in /app/play');
  check(cfg.Env.includes('OFFICE_WORLD_DIR=/app/world'), 'the office serves the Tower in /app/world');
  check(cfg.Env.includes('OFFICE_PADEL_DIR=/app/padel') && cfg.Env.includes('OFFICE_SOCCER_DIR=/app/soccer'), 'a club serves its page in /app/padel or /app/soccer');
  check(cfg.Healthcheck?.Test?.join(' ').includes('/healthz'), 'the image has a health check on /healthz');
  check(cfg.ExposedPorts && '8080/tcp' in cfg.ExposedPorts, 'the image exposes 8080');

  const name = `${RUN}-plain`;
  start(name, ['-v', `${volume()}:/data`, '-p', '127.0.0.1::8080', '--read-only', '--tmpfs', '/tmp', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges']);
  const first = await setupLine(name);
  check(first.base === 'http://localhost:8080', `the setup link is printed (${first.base}/setup?code=XXXX-XXXX)`);
  check(ids(name).every((x) => x === '1000'), 'the server runs as uid and gid 1000');
  check(/^CapEff:\s*0+$/m.test(exec(name, 'cat', '/proc/1/status')), 'the server has no capabilities');
  const port = docker('port', name, '8080/tcp').split('\n')[0].replace(/^.*:/, '');

  const health = await http(port, '/healthz');
  const h = JSON.parse(health.body) as { ok?: boolean; setup?: boolean };
  check(health.status === 200 && h.ok === true && h.setup === true, '/healthz answers {"ok":true,"setup":true}');
  check((await http(port, '/')).body.includes('being set up'), '/ says the office is being set up');
  check((await http(port, '/setup')).status === 200, '/setup asks for the code');

  const s = secrets(name);
  check(s.dirMode === '700' && s.files.length > 0 && s.files.every((f) => f.mode === '600' && f.uid === '1000'),
    `the secrets folder is 0700 and its files 0600, the node user's (${s.files.map((f) => f.name).join(', ')})`);
  check(s.code === first.code, 'the code in the log is the setup\'s code');
  check((await http(port, '/setup?code=BBBB-BBBB')).status === 403, 'a wrong code is refused');
  const opened = await http(port, `/setup?code=${first.code}`);
  check(opened.status === 303 && opened.cookie.startsWith('ao_setup='), 'the code opens the setup (a session cookie, then /setup)');
  const step = await http(port, '/setup', { cookie: opened.cookie });
  check(step.status === 200 && step.body.includes('action="/setup/office"'), 'the setup\'s first step answers: Your office');
  check((await http(port, `/setup?code=${first.code}`)).status === 403, 'the code works once');

  const after = secrets(name);
  noSecretsIn(logs(name), [...s.values, ...after.values], [opened.cookie.slice('ao_setup='.length)]);
  await until(() => status(name).health === 'healthy', 'Docker\'s health check: healthy', WAIT_MS + 45_000);
  ok('Docker\'s health check says healthy');
  docker('stop', '-t', '10', name);
  check(status(name).exit === 0, 'SIGTERM stops the server cleanly (status 0)');
}

async function rootOnRootVolume(): Promise<void> {
  // nocopy: the volume is not filled from the image, so its folder stays root's, as a platform's volume can be. In it,
  // what anyone who could write there may have left: links to /etc and to the server's own files, and a file of root's
  const vol = volume();
  docker('run', '--rm', ...PLATFORM, '-v', `${vol}:/data:nocopy`, '--user', '0', IMAGE, 'sh', '-c', 'ln -s /etc /data/etc-link && ln -s /app /data/app-link && echo x > /data/left-by-root');
  const name = `${RUN}-root`;
  start(name, ['-v', `${vol}:/data:nocopy`, '--user', '0', '-e', 'RAILWAY_PUBLIC_DOMAIN=office-smoke.up.railway.app', '-e', 'RAILWAY_SERVICE_ID=smoke', '-e', 'OFFICE_TRUST_PROXY=1', '-e', 'OFFICE_REACH_CHECK=0']);
  const line = await setupLine(name);
  check(line.base === 'https://office-smoke.up.railway.app', 'the setup link has the platform\'s address');
  check(ids(name).every((x) => x === '1000'), 'started as root, the server runs as uid and gid 1000');
  check(exec(name, 'stat', '-c', '%u:%g', '/data') === '1000:1000' && exec(name, 'stat', '-c', '%u', '/data/left-by-root') === '1000', 'the data folder and what is in it are the node user\'s');
  check(exec(name, 'stat', '-c', '%u %u %u', '/etc/passwd', '/app/server/docker/start.ts', '/app/server/src/main.ts').split(/\s+/).every((u) => u === '0'),
    'the links in it were not followed: /etc and the server\'s files are still root\'s');
  check(/started as root: the server runs as the node user.*"changed":[1-9]/.test(line.log), 'the log says the folder was given to the node user');
  noSecretsIn(logs(name), secrets(name).values);
}

/** A WebSocket to /v0/live that upgrades and then says nothing: no hello, no answer to the server's close. */
function silentSocket(port: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = connect({ host: '127.0.0.1', port: Number(port) });
    s.once('error', reject);
    s.write(`GET /v0/live HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
    s.once('data', (d) => { if (String(d).startsWith('HTTP/1.1 101')) { s.pause(); resolve(s); } else reject(new Error(`no upgrade: ${String(d).split('\r\n')[0]}`)); });
  });
}

async function officeStopsWithSilentClient(): Promise<void> {
  // the demo office (made-up people, a webhook source the demo feeds itself): an office with a live socket
  const name = `${RUN}-office`;
  start(name, ['-v', `${volume()}:/data`, '-p', '127.0.0.1::8080', '-e', 'OFFICE_DEMO_SECRET=smoke-test-only'], ['node', 'docker/start.ts', '--host', '0.0.0.0', '--config', 'examples/office.demo.yaml']);
  await until(() => { if (!status(name).running) throw new Error('the office stopped'); return logs(name).includes('office server started'); }, 'the office starts');
  const port = docker('port', name, '8080/tcp').split('\n')[0].replace(/^.*:/, '');
  await play(name, port);
  await tower(name, port);
  const silent = await silentSocket(port);
  ok('a live client is connected and says nothing');
  const at = Date.now();
  docker('stop', '-t', '10', name);
  const took = Date.now() - at;
  silent.destroy();
  check(status(name).exit === 0 && took < 6000, `SIGTERM stops the office cleanly with a silent client connected (status ${status(name).exit}, ${(took / 1000).toFixed(1)} s)`);
}

/** The office in a browser on the demo office (no sign-in, so /play opens the app at once). */
async function play(name: string, port: string): Promise<void> {
  const start = await http(port, '/play');
  if (!a.web) { check(start.status === 404 && start.body.includes('Not in your browser yet'), 'without a web build /play says so'); return; }
  const id = /^\/play\/([a-f0-9]{16})\/$/.exec(start.location)?.[1];
  check(start.status === 302 && id, `/play opens the web build (${start.location})`);
  const page = await fetch(`http://127.0.0.1:${port}/play/${id}/`);
  const csp = page.headers.get('content-security-policy') || '';
  check(page.status === 200 && (await page.text()).includes('<canvas') && page.headers.get('cache-control') === 'no-store', 'the app\'s page answers, kept by no cache');
  check(csp.includes("default-src 'none'") && csp.includes("'wasm-unsafe-eval'") && !csp.includes("'unsafe-eval'") && !csp.includes("'unsafe-inline'"),
    'its CSP allows WebAssembly, and no eval or inline code but its own');
  const wasm = await fetch(`http://127.0.0.1:${port}/play/${id}/index.wasm`, { method: 'HEAD', headers: { 'accept-encoding': 'br, gzip' } });
  check(wasm.status === 200 && wasm.headers.get('content-type') === 'application/wasm' && wasm.headers.get('content-encoding') === 'br'
    && wasm.headers.get('cache-control') === 'public, max-age=31536000, immutable', 'the engine comes as brotli, kept a year');
  const pck = await fetch(`http://127.0.0.1:${port}/play/${id}/index.pck`, { method: 'HEAD', headers: { 'accept-encoding': 'gzip' } });
  check(pck.status === 200 && pck.headers.get('content-encoding') === 'gzip', 'the office\'s files come as gzip');
  check(exec(name, 'stat', '-c', '%u %a', '/app/play', '/app/play/index.wasm.br').split('\n').join(' ') === '0 755 0 644', 'the web build is root\'s: the server cannot change it');
}

/** The Tower on the demo office: its page, one of its scripts, and who owns its files. */
async function tower(name: string, port: string): Promise<void> {
  const start = await http(port, '/world');
  const id = /^\/world\/([a-f0-9]{16})\/$/.exec(start.location)?.[1];
  check(start.status === 302 && id, `/world opens the Tower (${start.location})`);
  const page = await fetch(`http://127.0.0.1:${port}/world/${id}/`), html = await page.text(), csp = page.headers.get('content-security-policy') || '';
  const script = /<script\b[^>]*\ssrc="\.\/([^"]+\.js)"/.exec(html)?.[1];
  check(page.status === 200 && script && page.headers.get('cache-control') === 'no-store', 'the Tower\'s page answers, kept by no cache');
  check(csp.includes("default-src 'none'") && !csp.includes("'unsafe-eval'") && !csp.includes("'unsafe-inline'"), 'its CSP allows no eval and no inline code but its own');
  const js = await fetch(`http://127.0.0.1:${port}/world/${id}/${script}`, { method: 'HEAD', headers: { 'accept-encoding': 'br, gzip' } });
  check(js.status === 200 && js.headers.get('content-type')?.startsWith('text/javascript') && js.headers.get('content-encoding') === 'br'
    && js.headers.get('cache-control') === 'public, max-age=31536000, immutable', 'its scripts come as brotli, kept a year');
  check(exec(name, 'stat', '-c', '%u %a', '/app/world', '/app/world/index.html').split('\n').join(' ') === '0 755 0 644', 'the Tower is root\'s: the server cannot change it');
  for (const club of ['padel', 'soccer']) {
    const [id, ...owner] = exec(name, 'sh', '-c', `cat /app/${club}/build-id && stat -c '%u %a' /app/${club} /app/${club}/index.html && ls /app/${club}/${club}/main.js.br`).split('\n');
    check(/^[a-f0-9]{16}$/.test(id) && owner[0] === '0 755' && owner[1] === '0 644', `the ${club} club's page is there, packed, and root's (${id})`);
  }
}

async function nodeOnRootVolume(): Promise<void> {
  const name = `${RUN}-denied`;
  start(name, ['-v', `${volume()}:/data:nocopy`]);
  await until(() => !status(name).running, 'the container stops', WAIT_MS);
  check(status(name).exit === 2 && logs(name).includes('RAILWAY_RUN_UID=0'), 'as the node user on a folder it cannot write: status 2 and what to do');
}

let failed = false;
try {
  process.stdout.write(`smoke test of ${IMAGE}${a.platform ? ` (${a.platform})` : ''}\n`);
  await plain();
  await rootOnRootVolume();
  await nodeOnRootVolume();
  await officeStopsWithSilentClient();
  process.stdout.write('smoke test passed\n');
} catch (e) {
  failed = true;
  process.stderr.write(`FAILED: ${(e as Error).message}\n`);
  if (current) process.stderr.write(`--- log of ${current}\n${logs(current)}\n---\n`);
} finally {
  for (const c of made.containers) spawnSync('docker', ['rm', '-f', c], { stdio: 'ignore' });
  for (const v of made.volumes) spawnSync('docker', ['volume', 'rm', '-f', v], { stdio: 'ignore' });
}
process.exit(failed ? 1 : 0);
