#!/usr/bin/env node
// End-to-end test of connecting the app to an office: a real Office Server (server/src/main.ts), the test identity
// provider (server/tools/dev-issuer.ts) and the app, headless, as a debug build (the editor binary). After an
// import of the client project and `pnpm install` in server/:
//   node client/tests/e2e_connect.mjs [--godot path/to/Godot] [--keep]
// The editor binary comes from --godot or the GODOT environment variable (default: godot on PATH).
//
// It checks, from the milestones the app writes (--e2e-report):
//   1. first start: discovery, sign-in in the "browser" (the app's test browser), the feed, the live socket, the
//      office with its people, actions in the server's shape (applied once by id, a refusal with its code), a
//      webhook event arriving live, the sign-in kept in the keychain, and a refresh before the token runs out (no
//      break in the live connection)
//   2. second start, no address given: the last office opens with the kept sign-in, without a browser
//   3. the app stopped (as a laptop asleep) until its token has run out and the server has ended the live socket,
//      and woken the moment it does: it renews the sign-in, comes back live and gets the event it missed
//   4. a person who is not in the office: refused, with a plain message; at a full world (new people join at their
//      first sign-in), refused in the world's own words
//   5. a sign-in the provider refuses: a plain message, no office
//   6. sign-in with a code, as phones do (--sign-in=code here): the code is shown, the provider's page opens and
//      signs in, the app's asks get the tokens, and the office goes live
//   7. a sign-in with a code the provider refuses: a plain message, no office
//   8. a provider that does not let the office's client use codes: the app signs in in the browser instead
//   and that no token shows up in the app's log, its report, its files or the server's log.
//
// macOS only: the app keeps sign-ins in a keychain, here a keychain file of the test's own (never the login
// keychain), and it runs with HOME in a temporary folder, so its list of recent offices stays there too.
// --keep leaves the temporary folder (logs, reports) in place.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, createWriteStream, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';

const CLIENT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = resolve(CLIENT, '..', 'server');
const { values: opt } = parseArgs({ options: { godot: { type: 'string' }, keep: { type: 'boolean', default: false } } });
const GODOT = opt.godot || process.env.GODOT || 'godot';
const TTL_S = 10;              // the provider's token lifetime: the app refreshes after 7.5 s
const SERVER_GRACE_S = 30;     // the server accepts a token this long after it ends (clock tolerance), then ends its socket
const TOTAL_LIMIT_MS = 8 * 60_000;

if (process.platform !== 'darwin') {
  console.log('skip: the app keeps sign-ins in the macOS keychain; this test runs on macOS only');
  process.exit(0);
}

const work = mkdtempSync(join(tmpdir(), 'office-e2e-'));
const home = join(work, 'home');
mkdirSync(home);
const keychain = join(work, 'test.keychain-db');
const keychainPassword = randomBytes(12).toString('hex');
const hookSecret = randomBytes(16).toString('hex');
const children = new Set();
const servers = new Map();     // office server name -> its process
let failures = 0;

function check(ok, what, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${!ok && detail ? `: ${detail}` : ''}`);
  if (!ok) failures++;
  return ok;
}

function start(cmd, args, opts = {}, logName = '') {
  const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...opts });
  children.add(p);
  p.on('exit', () => children.delete(p));
  if (logName) {
    const out = createWriteStream(join(work, logName));
    p.stdout.pipe(out);
    p.stderr.pipe(out);
  }
  return p;
}

/** The first JSON line on `stream` that `want` accepts. */
function firstJson(stream, want, what, ms = 20_000) {
  return new Promise((ok, fail) => {
    let buf = '';
    const t = setTimeout(() => fail(new Error(`${what}: no answer in ${ms / 1000} s`)), ms);
    stream.on('data', (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 1);
        try {
          const j = JSON.parse(line);
          if (want(j)) { clearTimeout(t); ok(j); return; }
        } catch { /* not JSON */ }
      }
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function issuer(name, extra = []) {
  const p = start(process.execPath, ['tools/dev-issuer.ts', '--port', '0', '--ttl', String(TTL_S), ...extra], { cwd: SERVER }, `${name}.log`);
  const j = await firstJson(p.stdout, (x) => typeof x.issuer === 'string', `identity provider ${name}`);
  return j.issuer;
}

/** `extra`: more for the office's office and auth parts (a full world: max_players, add_members). */
async function office(name, issuerUrl, extra = {}) {
  const dir = join(work, name);
  mkdirSync(dir);
  // YAML reads JSON
  writeFileSync(join(dir, 'office.yaml'), JSON.stringify({
    office: { id: 'e2e', name: 'Test Office', timezone: 'UTC', layout: { ref: 'default:studio' },
      work_hours: { days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '17:00' }, ...(extra.office || {}) },
    people: [
      { id: 'alice', kind: 'human', name: 'Alice Example', avatar: { cast: 'default:bot-mint', name: 'Boxley', colour: '#3fcf9f' },
        seat: 'desk_05', identities: { github: 'alice-gh', email: 'alice@example.com' } },
      { id: 'bob', kind: 'human', name: 'Bob Example', avatar: { cast: 'default:bot-coral', name: 'Tempo', colour: '#ff6a5c' },
        seat: 'desk_01', identities: { github: 'bob-gh', email: 'bob@example.com' } },
    ],
    sources: [{ id: 'hook', type: 'webhook', secret_env: 'E2E_HOOK_SECRET', privacy: 'members' }],
    auth: { type: 'oidc', issuer: issuerUrl, client_id: 'office-app', ...(extra.auth || {}) },
    admins: ['alice'],
    rules: { gifts: { welcome: null, weekly: null } },
    server: { port: 0, data_dir: join(dir, 'data') },
  }));
  const p = start(process.execPath, ['src/main.ts', '--config', join(dir, 'office.yaml'), '--port', '0', '--host', '127.0.0.1'],
    { cwd: SERVER, env: { ...process.env, E2E_HOOK_SECRET: hookSecret, OFFICE_LOG_LEVEL: 'debug' } });
  const log = createWriteStream(join(work, `${name}.log`));
  p.stdout.pipe(log);
  p.stderr.pipe(log);
  servers.set(name, p);
  const j = await firstJson(p.stderr, (x) => x.msg === 'office server started', `office server ${name}`);
  return j.url;
}

/** Posts events to the office's webhook source, signed as a tool would (spec/docs/transport.md, "Webhooks"). */
async function hook(url, events) {
  const body = JSON.stringify({ events });
  const delivery = randomUUID();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = 'sha256=' + createHmac('sha256', hookSecret).update(`${delivery}.${timestamp}.${body}`).digest('hex');
  const res = await fetch(`${url}/v0/hooks/hook`, { method: 'POST', body, headers: { 'content-type': 'application/json',
    'x-office-delivery': delivery, 'x-office-timestamp': timestamp, 'x-office-signature': signature } });
  if (!res.ok) throw new Error(`webhook answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

const merged = (id, ref, title) => ({ id, kind: 'merged', at: new Date().toISOString(), actor: 'github:alice-gh',
  subject: { kind: 'pull_request', ref, title, author: 'github:alice-gh' }, text: `Merged ${ref}` });

/** Starts the app; its milestones are read from its report file. */
function app(name, args) {
  const report = join(work, `${name}.jsonl`);
  const p = start(GODOT, ['--headless', '--max-fps', '30', '--path', CLIENT, '--', ...args, '--test-browser',
    `--keychain=${keychain}`, `--e2e-report=${report}`], { env: { ...process.env, HOME: home } }, `${name}.log`);
  const milestones = () => existsSync(report)
    ? readFileSync(report, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  /** Waits for a milestone after index `from` that passes `want`; answers its index, or -1. */
  const waitFor = async (want, ms = 30_000, from = -1) => {
    for (const until = Date.now() + ms; Date.now() < until;) {
      const i = milestones().findIndex((m, k) => k > from && want(m));
      if (i >= 0) return i;
      if (p.exitCode !== null) return -1;
      await sleep(100);
    }
    return -1;
  };
  const stop = async () => {
    if (p.exitCode === null) { p.kill('SIGTERM'); await new Promise((r) => p.once('exit', r)); }
  };
  return { p, milestones, waitFor, stop, name };
}

const is = (m, name, f = () => true) => m.m === name && f(m);
const has = (a, name, f) => a.milestones().some((m) => is(m, name, f));

async function main() {
  execFileSync('/usr/bin/security', ['create-keychain', '-p', keychainPassword, keychain]);
  execFileSync('/usr/bin/security', ['set-keychain-settings', keychain]);   // no lock after a time
  execFileSync('/usr/bin/security', ['unlock-keychain', '-p', keychainPassword, keychain]);

  const [issA, issB, issC, issD, issE, issF] = await Promise.all([issuer('issuer-a', ['--email', 'alice@example.com']),
    issuer('issuer-b', ['--email', 'mallory@example.com']), issuer('issuer-c', ['--deny']),
    issuer('issuer-d', ['--email', 'alice@example.com']), issuer('issuer-e', ['--email', 'alice@example.com', '--no-device']),
    issuer('issuer-f', ['--email', 'mallory@example.com'])]);
  const [urlA, urlB, urlC, urlD, urlE, urlF] = await Promise.all([office('office-a', issA), office('office-b', issB),
    office('office-c', issC), office('office-d', issD), office('office-e', issE),
    // a world where new people join at their first sign-in, full with its 2 people
    office('office-f', issF, { office: { max_players: 2 }, auth: { add_members: true } })]);

  // 1. first start: signs in in the browser and goes live
  const a1 = app('app-1', [`--server=${urlA}`, '--e2e-act']);
  let i = await a1.waitFor((m) => is(m, 'live'), 60_000);
  check(i >= 0, 'first start: live', JSON.stringify(a1.milestones().slice(-4)));
  check(has(a1, 'discovered', (m) => m.auth === 'oidc' && m.office === 'Test Office'), 'first start: read the office');
  check(has(a1, 'browser_opened') && has(a1, 'signed_in', (m) => m.how === 'browser'), 'first start: signed in in the browser');
  check(has(a1, 'feed', (m) => m.people === 2), 'first start: the feed with its 2 people');
  check(has(a1, 'live', (m) => m.person === 'alice'), 'first start: the server knows who it is (alice)');
  check(await a1.waitFor((m) => is(m, 'people_in', (x) => x.count === 2), 60_000) >= 0, 'first start: the office is built with its people');
  check(await a1.waitFor((m) => is(m, 'kept', (x) => x.ok)) >= 0, 'first start: the sign-in is kept in the keychain');
  // actions in the server's shape (spec/v0/actions.schema.json): --e2e-act sends a clap, the same clap again (same
  // id) and a hello to oneself, which the office refuses
  await a1.waitFor((m) => is(m, 'action', (x) => x.type === 'hello'), 30_000);
  const acted = a1.milestones().filter((m) => m.m === 'action');
  check(acted[0]?.type === 'clap' && acted[0].ok === true && acted[0].duplicate === false,
    'first start: the office applies an action (a clap)', JSON.stringify(acted));
  check(acted[1]?.type === 'clap' && acted[1].ok === true && acted[1].duplicate === true,
    'first start: the same action again (same id) is not applied twice', JSON.stringify(acted[1]));
  check(acted[2]?.ok === false && acted[2].error === 'invalid' && /someone else/.test(acted[2].message),
    'first start: a refused action has its code and plain words', JSON.stringify(acted[2]));
  // the feed numbers events itself (e1, e2, ...): the update after the post that carries an event is ours
  const beforeHook = a1.milestones().length - 1;
  await hook(urlA, [merged('e2e-1', 'web#7', 'Make the lobby brighter')]);
  check(await a1.waitFor((m) => is(m, 'update', (x) => x.events.length === 1), 15_000, beforeHook) >= 0, 'first start: a webhook event arrives live');
  const r = await a1.waitFor((m) => is(m, 'refreshed'), (TTL_S + 10) * 1000);
  check(r >= 0, 'first start: the token is refreshed before it runs out');
  check(await a1.waitFor((m) => is(m, 'live'), 15_000, r) >= 0, 'first start: live again with the new token');
  check(!has(a1, 'socket_down') && !has(a1, 'error'), 'first start: no break and no error',
    JSON.stringify(a1.milestones().filter((m) => m.m === 'socket_down' || m.m === 'error')));
  await a1.stop();
  let kept = '';
  try { kept = execFileSync('/usr/bin/security', ['find-generic-password', '-a', urlA, '-s', 'agent-office', '-w', keychain]).toString().trim(); } catch { /* none */ }
  check(kept.length > 20, 'the test keychain holds the refresh token for the office');

  // 2. second start, no address: the last office, signed in with the kept refresh token
  const a2 = app('app-2', []);
  i = await a2.waitFor((m) => is(m, 'live'), 60_000);
  check(i >= 0, 'second start: live', JSON.stringify(a2.milestones().slice(-4)));
  check(has(a2, 'signed_in', (m) => m.how === 'kept') && !has(a2, 'browser_opened'), 'second start: signed in with the kept sign-in, no browser');

  // 3. asleep until the token has run out and the server has ended the socket; an event happens meanwhile. It
  //    wakes the moment the socket ends, so the end and the wake meet (the hardest moment for the app).
  const ended = firstJson(servers.get('office-a').stderr, (x) => x.msg === 'live socket ended', 'the end of the socket',
    (TTL_S + SERVER_GRACE_S + 20) * 1000).then(() => true, () => false);
  a2.p.kill('SIGSTOP');
  const asleepAt = a2.milestones().length;
  await sleep(2000);
  await hook(urlA, [merged('e2e-2', 'web#8', 'Fix the coffee machine timer')]);
  check(await ended, 'asleep: the server ends the live socket when the sign-in runs out');
  a2.p.kill('SIGCONT');
  const rr = await a2.waitFor((m) => is(m, 'refreshed'), 30_000, asleepAt - 1);
  check(rr >= 0, 'after sleep: the sign-in is renewed', JSON.stringify(a2.milestones().slice(asleepAt)));
  check(await a2.waitFor((m) => is(m, 'live'), 30_000, rr) >= 0, 'after sleep: live again');
  check(await a2.waitFor((m) => is(m, 'update', (x) => x.events.length === 1), 30_000, asleepAt - 1) >= 0,
    'after sleep: the event that happened meanwhile arrives');
  check(!has(a2, 'error') && !has(a2, 'sign_in_failed'), 'after sleep: no error');
  await a2.stop();

  // 4. someone who is not in the office
  const a3 = app('app-3', [`--server=${urlB}`]);
  i = await a3.waitFor((m) => is(m, 'error'), 60_000);
  check(i >= 0 && /not a member/.test(a3.milestones()[i].why), 'not in the office: refused with a plain message',
    i >= 0 ? a3.milestones()[i].why : JSON.stringify(a3.milestones().slice(-3)));
  check(!has(a3, 'feed') && !has(a3, 'live'), 'not in the office: no feed, not live');
  await a3.stop();

  // 4b. someone new at a full world: the world's own words (spec/docs/model.md, Joining, and a full world)
  const af = app('app-full', [`--server=${urlF}`]);
  i = await af.waitFor((m) => is(m, 'error'), 60_000);
  check(i >= 0 && /^This world is full: 2 of 2 players\. Ask an admin to make room\.$/.test(af.milestones()[i].why), 'a full world: refused in its own words',
    i >= 0 ? af.milestones()[i].why : JSON.stringify(af.milestones().slice(-3)));
  check(!has(af, 'feed') && !has(af, 'live'), 'a full world: no feed, not live');
  await af.stop();

  // 5. a sign-in the provider refuses
  const a4 = app('app-4', [`--server=${urlC}`]);
  i = await a4.waitFor((m) => is(m, 'sign_in_failed'), 60_000);
  check(i >= 0 && /refused/.test(a4.milestones()[i].why), 'refused sign-in: a plain message',
    i >= 0 ? a4.milestones()[i].why : JSON.stringify(a4.milestones().slice(-3)));
  check(!has(a4, 'feed'), 'refused sign-in: no office');
  await a4.stop();

  // 6. sign-in with a code, as phones do
  const a5 = app('app-5', [`--server=${urlD}`, '--sign-in=code']);
  i = await a5.waitFor((m) => is(m, 'live'), 60_000);
  check(i >= 0, 'code: live', JSON.stringify(a5.milestones().slice(-4)));
  const order = ['code_shown', 'browser_opened', 'signed_in'].map((n) => a5.milestones().findIndex((m) => m.m === n));
  check(order.every((k, n) => k >= 0 && (n === 0 || k > order[n - 1])), 'code: the code is shown, then the page opens, then signed in',
    JSON.stringify(order));
  check(has(a5, 'signed_in', (m) => m.how === 'code') && !has(a5, 'code_refused'), 'code: signed in with the code');
  check(has(a5, 'live', (m) => m.person === 'alice'), 'code: the server knows who it is (alice)');
  check(await a5.waitFor((m) => is(m, 'kept', (x) => x.ok)) >= 0, 'code: the sign-in is kept in the keychain');
  await a5.stop();

  // 7. a sign-in with a code the provider refuses
  const a6 = app('app-6', [`--server=${urlC}`, '--sign-in=code']);
  i = await a6.waitFor((m) => is(m, 'sign_in_failed'), 60_000);
  check(i >= 0 && a6.milestones()[i].how === 'code' && /refused/.test(a6.milestones()[i].why), 'code refused: a plain message',
    i >= 0 ? JSON.stringify(a6.milestones()[i]) : JSON.stringify(a6.milestones().slice(-3)));
  check(!has(a6, 'feed') && !has(a6, 'live'), 'code refused: no office');
  await a6.stop();

  // 8. the provider does not let this client sign in with a code: the browser instead
  const a7 = app('app-7', [`--server=${urlE}`, '--sign-in=code']);
  i = await a7.waitFor((m) => is(m, 'live'), 60_000);
  check(i >= 0, 'no codes: live', JSON.stringify(a7.milestones().slice(-4)));
  check(has(a7, 'code_refused') && has(a7, 'signed_in', (m) => m.how === 'browser') && !has(a7, 'code_shown'),
    'no codes: signed in in the browser instead', JSON.stringify(a7.milestones().filter((m) => /code|sign/.test(m.m))));
  await a7.stop();

  // no token anywhere it should not be: logs, reports, the app's own files (JWTs start with "eyJ")
  const leaks = [];
  const scan = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (f.endsWith('.keychain-db')) continue;   // the one place a refresh token belongs
      if (statSync(p).isDirectory()) { scan(p); continue; }
      if (statSync(p).size > 50 * 1024 * 1024) continue;
      const text = readFileSync(p, 'latin1');
      if (/eyJ[A-Za-z0-9_-]{10,}\.eyJ/.test(text) || (kept && text.includes(kept))) leaks.push(p.slice(work.length + 1));
    }
  };
  scan(work);
  check(leaks.length === 0, 'no token in any log, report or app file', leaks.join(', '));
}

const timer = setTimeout(() => { console.log('FAIL the test ran out of time'); failures++; void cleanup(); }, TOTAL_LIMIT_MS);
let cleaned = false;
async function cleanup() {
  if (cleaned) return;
  cleaned = true;
  clearTimeout(timer);
  for (const p of children) { try { p.kill('SIGCONT'); p.kill('SIGTERM'); } catch { /* gone */ } }
  await sleep(500);
  try { execFileSync('/usr/bin/security', ['delete-keychain', keychain], { stdio: 'ignore' }); } catch { /* not made */ }
  if (opt.keep || failures) console.log(`logs and reports: ${work}`);
  else rmSync(work, { recursive: true, force: true });
  console.log(failures ? `${failures} check(s) failed` : 'all checks passed');
  process.exit(failures ? 1 : 0);
}
process.on('SIGINT', () => { failures++; void cleanup(); });
main().catch((e) => { console.log(`FAIL ${e.message}`); failures++; }).finally(cleanup);
