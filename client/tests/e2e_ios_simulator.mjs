#!/usr/bin/env node
// The iOS app in an iPhone Simulator, signed in to a test office on this Mac: a real Office Server
// (server/src/main.ts) and the test sign-in provider (server/tools/dev-issuer.ts). Apps in the Simulator reach this
// Mac's 127.0.0.1, so nothing needs forwarding. The app must be a debug build: its --test-browser stands in for the
// person's browser (phones sign in with a code, whose page signs in at once here).
//
// It checks, from the milestones the app writes (--e2e-report; user:// is the app's Documents folder on iOS):
//   1. first start: the office found, the code shown, the "browser" opened, the sign-in with the code, the feed, the
//      live socket, the office's floors loading, and the sign-in kept in the iOS Keychain (AppleKeychain, which the
//      app carries when client/native/apple_keychain/build.sh ran before the export): every new refresh token,
//      since the provider rotates them and only the newest works
//   2. the app stopped and started again: it signs in with the kept sign-in, with no code and no browser, and keeps
//      the refresh token that this sign-in brought
//   --people also waits for the office with its people at each start. A Simulator on a Mac without a GPU of its own
//   (a CI runner) draws with Apple's software renderer, which takes minutes for the office's first frame, so CI
//   stops at the live office.
// and that no token shows up in the app's log or its report. Godot writes an iOS app's output to the system log
// (not to a console), so the app's log comes from `log stream`.
//
// How long a start takes there. In the Simulator on a CI runner the textures' ASTC is unpacked on the CPU, by x86_64 code
// under Rosetta, so while the office loads a frame takes 8 to 41 s, and 11 to 83 s on slower runners. The app opens the
// office's live socket just as that begins, and the Office Server waits 10 s for the socket's hello: past that it closes
// the socket with 4408 (spec/docs/transport.md), which the app reports as "This device was too busy to answer the office
// in time." (socket_down) before it tries again. Opening the socket took the app a frame a step, so on the slower
// runners every try was lost and the office was never live. Now a slow frame opens the socket and sends its hello at once
// (office_link.gd, _open_now; tests/test_live_link.tscn checks it). The first try may still be lost, when the office is
// built quickly and the slow frames begin after that; the next one, a frame later, is not. So a start takes about 90 s on
// the faster runners and up to about 190 s on the slower ones; each may take --limit seconds (default 400). The app runs
// with --trace-spikes, so its log has the time of every frame over 30 ms, and each start's summary lists the frames that
// took more than the server's 10 s.
//
// It starts by emptying the Simulator's keychain (simctl keychain reset), so the first start has no kept sign-in:
// use a Simulator for tests. After `pnpm install` in server/, with the Simulator booted (xcrun simctl boot <udid>):
//   node client/tests/e2e_ios_simulator.mjs --sim <udid> --app "path/to/Agent Office.app" [--out dir] [--limit s]
// The app's log, its reports and a picture of the screen at each start go to --out (default
// client/build/test-logs/ios-simulator).
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, statSync, createWriteStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const CLIENT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = resolve(CLIENT, '..', 'server');
const { values: opt } = parseArgs({ options: {
  sim: { type: 'string' }, app: { type: 'string' }, out: { type: 'string' }, people: { type: 'boolean', default: false },
  limit: { type: 'string', default: '400' }, id: { type: 'string', default: 'dev.agentontheboard.client' } } });
const LIMIT_MS = Number(opt.limit) * 1000;   // each start's (see above)
if (!opt.sim || !opt.app || !(LIMIT_MS > 0)) {
  console.error('usage: e2e_ios_simulator.mjs --sim <udid> --app <path to the .app> [--out dir] [--people] [--limit s]');
  process.exit(2);
}
const HELLO_S = 10;            // the Office Server's wait for a socket's hello (server/src/live.ts, helloMs)
const out = resolve(opt.out || join(CLIENT, 'build', 'test-logs', 'ios-simulator'));
mkdirSync(out, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'office-ios-e2e-'));
const kids = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const simctl = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8', maxBuffer: 64 << 20 });
// the first JSON line on a child's output that `want` takes; fails after 30 s or when the child ends first
const firstJson = (child, stream, want, what) => new Promise((ok, fail) => { let b = '';
  const t = setTimeout(() => fail(new Error(`${what}: not started in 30 s`)), 30_000);
  child.on('exit', (code) => fail(new Error(`${what} ended (${code})`)));
  stream.on('data', (c) => { b += c; let i;
    while ((i = b.indexOf('\n')) >= 0) { const l = b.slice(0, i); b = b.slice(i + 1); try { const j = JSON.parse(l); if (want(j)) { clearTimeout(t); ok(j); } } catch {} } }); });
const steps = (text) => text.trim().split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return { m: '?' }; } });
// a milestone, with its time from the app's start
const line = (j) => `${Number.isFinite(Number(j.ms)) ? (Number(j.ms) / 1000).toFixed(1).padStart(6) : '     ?'} s  ${j.m} ${JSON.stringify(Object.fromEntries(Object.entries(j).filter(([k]) => !['m', 'ms'].includes(k))))}`;
// the frames the app's log says took longer than the server's wait for a hello, with their ends, in seconds from the app's
// start as the milestones' times (--trace-spikes: "[spike] 27152.7 ms at t=38.222 s")
const slowFrames = (text) => [...text.matchAll(/\[spike\] ([\d.]+) ms at t=([\d.]+) s/g)]
  .map((m) => ({ s: Number(m[1]) / 1000, end: Number(m[2]) })).filter((f) => f.s > HELLO_S);

let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };

try {
  const iss = spawn(process.execPath, ['tools/dev-issuer.ts', '--port', '0'], { cwd: SERVER }); kids.push(iss);
  iss.stderr.pipe(createWriteStream(join(out, 'issuer.log')));
  const { issuer } = await firstJson(iss, iss.stdout, (j) => j.issuer, 'the test sign-in provider');
  writeFileSync(join(work, 'office.yaml'), JSON.stringify({
    office: { id: 'sim', name: 'Test Office', timezone: 'UTC', layout: { ref: 'default:studio' } },
    people: [{ id: 'alice', kind: 'human', name: 'Alice Example', avatar: { cast: 'default:bot-mint', name: 'Boxley', colour: '#3fcf9f' },
      seat: 'desk_05', identities: { email: 'alice@example.com' } }],
    auth: { type: 'oidc', issuer, client_id: 'office-app' }, server: { port: 0, data_dir: join(work, 'data') } }));
  const srv = spawn(process.execPath, ['src/main.ts', '--config', join(work, 'office.yaml'), '--port', '0', '--host', '127.0.0.1'], { cwd: SERVER }); kids.push(srv);
  const serverLog = createWriteStream(join(out, 'server.log'));
  srv.stderr.on('data', (c) => serverLog.write(c));
  const { url } = await firstJson(srv, srv.stderr, (j) => j.msg === 'office server started', 'the office server');
  console.log('office', url, 'issuer', issuer);

  simctl('keychain', opt.sim, 'reset');   // no kept sign-in from an earlier run
  simctl('install', opt.sim, opt.app);
  const data = simctl('get_app_container', opt.sim, opt.id, 'data').trim();
  const report = join(data, 'Documents', 'e2e.jsonl');
  const logs = spawn('xcrun', ['simctl', 'spawn', opt.sim, 'log', 'stream', '--level', 'info', '--style', 'compact',
    '--predicate', `subsystem == "${opt.id}"`]); kids.push(logs);
  const appLog = join(out, 'app.log');
  logs.stdout.pipe(createWriteStream(appLog));
  await sleep(3000);   // the log stream is listening
  const reports = [];

  // one start of the app, until `done` holds for its report (or an error, or the time limit)
  async function start(name, done) {
    try { simctl('terminate', opt.sim, opt.id); } catch {}
    rmSync(report, { force: true });
    const logFrom = existsSync(appLog) ? statSync(appLog).size : 0;
    const t0 = Date.now();
    simctl('launch', opt.sim, opt.id, '--rendering-method', 'gl_compatibility', '--',
      `--server=${url}`, '--e2e-report=user://e2e.jsonl', '--test-browser', '--trace-spikes');
    let s = [];
    while (Date.now() - t0 < LIMIT_MS) {
      await sleep(1500);
      s = existsSync(report) ? steps(readFileSync(report, 'utf8')) : [];
      if (done(s) || s.some((j) => ['error', 'sign_in_failed'].includes(j.m))) break;
    }
    await sleep(4000);   // the office on screen for the picture
    s = existsSync(report) ? steps(readFileSync(report, 'utf8')) : [];
    try { simctl('io', opt.sim, 'screenshot', join(out, `${name}.png`)); } catch {}
    if (existsSync(report)) {
      const text = readFileSync(report, 'utf8');
      writeFileSync(join(out, `${name}.jsonl`), text);
      reports.push(text);
    }
    console.log(`${name} (${((Date.now() - t0) / 1000).toFixed(0)} s):\n  ` + s.map(line).join('\n  '));
    const slow = existsSync(appLog) ? slowFrames(readFileSync(appLog).subarray(logFrom).toString('utf8')) : [];
    console.log(`  frames over ${HELLO_S} s: ${slow.length ? slow.map((f) => `${f.s.toFixed(1)} s (until ${f.end.toFixed(1)})`).join(', ') : 'none'}`);
    return s;
  }
  const has = (s, m, f = () => true) => s.some((j) => j.m === m && f(j));
  const count = (s, m) => s.filter((j) => j.m === m).length;
  // each sign-in and each renewal brings a new refresh token (the provider rotates them: only the newest works), so
  // a "kept" must follow the last of them. The app writes both milestones in that order (the keychain's comes from
  // its worker thread, after the one that started it).
  const allKept = (s) => {
    const last = s.findLastIndex((j) => j.m === 'signed_in' || j.m === 'refreshed');
    return last >= 0 && s.slice(last + 1).some((j) => j.m === 'kept');
  };
  const keptOk = (s) => allKept(s) && s.filter((j) => j.m === 'kept').every((j) => j.ok === true);

  const ready = (s) => has(s, 'live') && has(s, 'floors_loading') && (!opt.people || has(s, 'people_in'));
  const first = await start('first-start', (s) => ready(s) && allKept(s));
  check(has(first, 'discovered'), 'first start: the app found the office');
  check(has(first, 'code_shown'), 'first start: the app showed a sign-in code (phones sign in with a code)');
  check(has(first, 'browser_opened'), "first start: the app opened the provider's page");
  check(has(first, 'signed_in', (j) => j.how === 'code'), 'first start: signed in with the code');
  check(has(first, 'feed'), 'first start: the feed came');
  check(has(first, 'live'), 'first start: the office is live');
  check(has(first, 'floors_loading'), "first start: the office's floors are loading");
  if (opt.people) check(has(first, 'people_in'), 'first start: the office has its people');
  check(keptOk(first), `first start: the sign-in is kept (the iOS Keychain), each new token (${count(first, 'kept')} kept)`);
  check(!has(first, 'error') && !has(first, 'sign_in_failed'), 'first start: no error milestone');

  const second = await start('second-start', (s) => ready(s) && allKept(s));
  check(has(second, 'signed_in', (j) => j.how === 'kept'), 'second start: signed in with the kept sign-in');
  check(!has(second, 'code_shown') && !has(second, 'browser_opened'), 'second start: no code, no browser');
  check(has(second, 'live'), 'second start: the office is live');
  if (opt.people) check(has(second, 'people_in'), 'second start: the office has its people');
  check(keptOk(second), `second start: the new refresh token is kept (${count(second, 'kept')} kept)`);
  try { simctl('terminate', opt.sim, opt.id); } catch {}

  const text = (existsSync(appLog) ? readFileSync(appLog, 'utf8') : '') + reports.join('');
  check(!/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/.test(text), 'no token in the app log or its reports');
} finally {
  for (const k of kids) k.kill();
  rmSync(work, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
