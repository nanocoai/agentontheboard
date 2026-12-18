#!/usr/bin/env node
// End-to-end test of the office board in the app: a real Office Server with its board on (server/src/main.ts), the
// test identity provider (server/tools/dev-issuer.ts, here signing in Alice or Bob) and the app as Alice, headless,
// as a debug build (the editor binary) with --e2e-board: the app works its board panel through the panel's own
// buttons and fields (BoardE2E), while this test plays Bob through the board's web API (spec/docs/board.md) with
// Bob's own sign-in. After an import of the client project and `pnpm install` in server/:
//   node client/tests/e2e_board.mjs [--godot path/to/Godot] [--skyline] [--keep]
//
// It checks, from the app's milestones and the board's own answers:
//   1. the app signs in as Alice, goes live and reads the board (the thread Bob started before is in Open)
//   2. Alice posts a thread that asks Bob, with Markdown and an @-mention: on the board, it asks Bob and waits on him
//   3. Alice replies; Bob answers on the board, and the open thread shows his answer by itself; Alice resolves it
//   4. Bob starts a thread that asks Alice, with BBCode and a javascript: link in it: it comes in by itself (the
//      Board button's count), opens from Waiting on me with Approve, its text drawn safe (no tag, no link but the
//      web one), and Alice approves it: on the board it waits on nobody
//   5. no token in any log or report
//
// macOS only, like e2e_connect.mjs: the app keeps its sign-in in a keychain file of the test's own and runs with
// HOME in a temporary folder. The office listens on a free loopback port (port 0). --keep leaves the temporary folder
// (logs, reports) in place.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, createWriteStream, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';

const CLIENT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = resolve(CLIENT, '..', 'server');
const { values: opt } = parseArgs({ options: { godot: { type: 'string' }, skyline: { type: 'boolean' }, keep: { type: 'boolean', default: false } } });
const GODOT = opt.godot || process.env.GODOT || 'godot';
const TOTAL_LIMIT_MS = 6 * 60_000;

if (process.platform !== 'darwin') {
  console.log('skip: the app keeps sign-ins in the macOS keychain; this test runs on macOS only');
  process.exit(0);
}

const work = mkdtempSync(join(tmpdir(), 'office-board-e2e-'));
const children = new Set();
const keychains = [];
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

async function issuer() {
  const p = start(process.execPath, ['tools/dev-issuer.ts', '--port', '0', '--ttl', '600', '--email', 'alice@example.com',
    '--also', 'bob@example.com'], { cwd: SERVER }, 'issuer.log');
  return (await firstJson(p.stdout, (x) => typeof x.issuer === 'string', 'identity provider')).issuer;
}

/** An office with its board on (the default: no `features.board: false`), on a free loopback port. */
async function office(issuerUrl) {
  const dir = join(work, 'office');
  mkdirSync(dir);
  writeFileSync(join(dir, 'office.yaml'), JSON.stringify({   // YAML reads JSON
    office: { id: 'e2e-board', name: 'Board Test Office', timezone: 'UTC', layout: { ref: opt.skyline ? 'default:skyline' : 'default:studio' },
      work_hours: { days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '17:00' } },
    people: [
      { id: 'alice', kind: 'human', name: 'Alice Example', avatar: { cast: 'default:bot-mint', name: 'Boxley', colour: '#3fcf9f' },
        seat: 'desk_05', identities: { email: 'alice@example.com' } },
      { id: 'bob', kind: 'human', name: 'Bob Example', avatar: { cast: 'default:bot-coral', name: 'Tempo', colour: '#ff6a5c' },
        seat: 'desk_01', identities: { email: 'bob@example.com' } },
    ],
    sources: [],
    auth: { type: 'oidc', issuer: issuerUrl, client_id: 'office-app' },
    admins: ['alice'],
    server: { port: 0, data_dir: join(dir, 'data') },
  }));
  const p = start(process.execPath, ['src/main.ts', '--config', join(dir, 'office.yaml'), '--port', '0', '--host', '127.0.0.1'],
    { cwd: SERVER, env: { ...process.env, OFFICE_LOG_LEVEL: 'debug' } });
  const log = createWriteStream(join(work, 'office.log'));
  p.stdout.pipe(log);
  p.stderr.pipe(log);
  return (await firstJson(p.stderr, (x) => x.msg === 'office server started', 'office server')).url;
}

/** A person's access token from the test provider (Authorization Code with PKCE, as the app signs in). */
async function tokenFor(issuerUrl, email) {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const redirect = 'http://127.0.0.1:9/callback';
  const q = new URLSearchParams({ response_type: 'code', client_id: 'office-app', redirect_uri: redirect, scope: 'openid email',
    code_challenge: challenge, code_challenge_method: 'S256', state: randomUUID(), login_hint: email });
  const r = await fetch(`${issuerUrl}/authorize?${q}`, { redirect: 'manual' });
  const code = new URL(r.headers.get('location') || 'http://x/').searchParams.get('code');
  if (!code) throw new Error(`no code for ${email} (${r.status})`);
  const t = await fetch(`${issuerUrl}/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: verifier, client_id: 'office-app', redirect_uri: redirect }) });
  const j = await t.json();
  if (!j.access_token) throw new Error(`no token for ${email}: ${JSON.stringify(j).slice(0, 200)}`);
  return j.access_token;
}

/** One request to the board's web API as a person (their sign-in's token). */
async function board(url, token, method, path, body) {
  const res = await fetch(`${url}/v0/board${path}`, { method, headers: { authorization: `Bearer ${token}`,
    ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json() };
}

/** Starts the app as one person; its milestones are read from its report file. */
function app(name, args) {
  const home = join(work, `home-${name}`);
  mkdirSync(home);
  const keychain = join(work, `${name}.keychain-db`);
  const pw = randomBytes(12).toString('hex');
  execFileSync('/usr/bin/security', ['create-keychain', '-p', pw, keychain]);
  execFileSync('/usr/bin/security', ['set-keychain-settings', keychain]);
  execFileSync('/usr/bin/security', ['unlock-keychain', '-p', pw, keychain]);
  keychains.push(keychain);
  const report = join(work, `${name}.jsonl`);
  const p = start(GODOT, ['--headless', '--max-fps', '60', '--path', CLIENT, '--', ...args, '--test-browser', ...(opt.skyline ? ['--test-venue'] : []),
    `--keychain=${keychain}`, `--e2e-report=${report}`], { env: { ...process.env, HOME: home } }, `${name}.log`);
  const milestones = () => existsSync(report)
    ? readFileSync(report, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  const waitFor = async (want, ms = 30_000) => {
    for (const until = Date.now() + ms; Date.now() < until;) {
      const ms2 = milestones();
      const m = ms2.find(want);
      if (m) return m;
      if (ms2.some((x) => x.m === 'board_failed') || p.exitCode !== null) return null;
      await sleep(200);
    }
    return null;
  };
  const stop = async () => {
    if (p.exitCode === null) { p.kill('SIGTERM'); await new Promise((r) => p.once('exit', r)); }
  };
  return { p, milestones, waitFor, stop, name };
}

const named = (n, f = () => true) => (m) => m.m === n && f(m);
const ids = (people) => (people || []).map((p) => p.id);

async function main() {
  const iss = await issuer();
  const url = await office(iss);
  const bobT = await tokenFor(iss, 'bob@example.com');

  // a thread Bob started before the app opens
  const first = await board(url, bobT, 'POST', '/threads', { title: 'Welcome to the board', body: 'Say hi here.' });
  check(first.status === 201, 'Bob starts a thread', JSON.stringify(first));

  // 1. the app, as Alice
  const alice = app('alice', [`--server=${url}`, '--test-login=alice@example.com', '--e2e-board', '--quit-at=board_done']);
  const failed = () => JSON.stringify(alice.milestones().filter((m) => m.m.startsWith('board_')).slice(-3));
  check(!!(await alice.waitFor(named('live', (m) => m.person === 'alice'), 90_000)), "the app signs in as Alice and goes live", failed());
  if (opt.skyline) check(!!(await alice.waitFor(named('venue_opened', m => m.layout === 'default:skyline'))), 'Skyline Office opened');
  const ready = await alice.waitFor(named('board_ready'), 60_000);
  if (!check(ready?.me === 'alice' && ready.people.includes('bob') && !ready.people.includes('alice'),
    'the app reads the board as Alice; Bob can be asked', JSON.stringify(ready) + failed())) return;
  const list = await alice.waitFor(named('board_list'));
  check(list?.filter === 'open' && list.titles.includes('Welcome to the board'), "the panel lists Bob's thread", JSON.stringify(list) + failed());

  // 2. Alice's thread, asking Bob
  const posted = await alice.waitFor(named('board_posted'));
  if (!check(posted?.ok === true && posted.title === 'Lunch on Friday?' && posted.ask.join() === 'bob' && posted.waiting_on.join() === 'bob',
    'Alice posts a thread that asks Bob, from the form', JSON.stringify(posted) + failed())) return;
  const t = await board(url, bobT, 'GET', `/threads/${encodeURIComponent(posted.id)}`);
  check(t.status === 200 && t.body.author.id === 'alice' && t.body.body === 'Who is in? **Pizza** or `salad`. cc @bob'
    && ids(t.body.waiting_on).join() === 'bob' && t.body.can.approve === true, 'on the board: it asks Bob, as Alice wrote it', JSON.stringify(t.body));
  const mentions = await board(url, bobT, 'GET', '/threads?filter=mentions');
  check(mentions.body.threads?.some((x) => x.id === posted.id), "it is in Bob's Mentions me", JSON.stringify(mentions.body));

  // 3. a reply; Bob's answer comes in by itself; Alice resolves
  const replied = await alice.waitFor(named('board_replied'));
  check(replied?.ok === true && replied.posts === 1, 'Alice replies from the reply box', JSON.stringify(replied) + failed());
  const answer = await board(url, bobT, 'POST', `/threads/${encodeURIComponent(posted.id)}/replies`, { body: 'Count me in. Pizza!' });
  check(answer.status === 201 && ids(answer.body.waiting_on).length === 0, 'Bob answers on the board: it waits on nobody', JSON.stringify(answer.body));
  const seen = await alice.waitFor(named('board_answer_seen'), 100_000);
  check(seen?.ok === true && seen.posts === 2 && seen.last === 'Count me in. Pizza!' && seen.waiting_on.length === 0,
    "the open thread shows Bob's answer by itself", JSON.stringify(seen) + failed());
  const resolved = await alice.waitFor(named('board_resolved'));
  check(resolved?.ok === true && resolved.state === 'resolved', 'Alice resolves it', JSON.stringify(resolved) + failed());
  const after = await board(url, bobT, 'GET', `/threads/${encodeURIComponent(posted.id)}`);
  check(after.body.state === 'resolved' && after.body.resolved_by?.id === 'alice' && after.body.posts.length === 2,
    'on the board: resolved by Alice, with both replies', JSON.stringify(after.body));

  // 4. Bob's ask comes in by itself; Alice approves it from the panel
  const ask = await board(url, bobT, 'POST', '/threads', { title: 'Can you check the notes?',
    body: 'Before Friday. [url=https://evil.example]click[/url] [img]user://x.png[/img] [docs](https://docs.example.com/notes) [bad](javascript:alert(1))',
    ask: ['alice'] });
  check(ask.status === 201 && ids(ask.body.waiting_on).join() === 'alice', 'Bob starts a thread that asks Alice', JSON.stringify(ask.body));
  const live = await alice.waitFor(named('board_live'), 100_000);
  check(live?.ok === true && live.waiting === 1 && live.button.endsWith('·  1'), 'it comes in by itself: the Board button says 1',
    JSON.stringify(live) + failed());
  const opened = await alice.waitFor(named('board_thread'));
  check(opened?.title === 'Can you check the notes?' && opened.approve_shown === true, 'it opens from Waiting on me, with Approve',
    JSON.stringify(opened) + failed());
  check(!!opened && opened.shown.includes('[url=https://evil.example]click[/url]') && opened.shown.includes('[img]user://x.png[/img]')
    && !/\[img[\]=]/.test(opened.bbcode) && (opened.bbcode.match(/\[url=/g) || []).length === 1
    && opened.bbcode.includes('[url=https://docs.example.com/notes]docs[/url]') && !opened.bbcode.includes('javascript'),
  "its text is drawn safe: the post's tags as text, only the web link a link", JSON.stringify(opened));
  const approved = await alice.waitFor(named('board_approved'));
  check(approved?.ok === true && approved.waiting_on.length === 0 && approved.waiting === 0 && approved.button === '📋  Board',
    'Alice approves it: it waits on nobody, and the count is gone', JSON.stringify(approved) + failed());
  const done = await board(url, bobT, 'GET', `/threads/${encodeURIComponent(ask.body.id)}`);
  const last = done.body.posts?.[done.body.posts.length - 1];
  check(last?.author?.id === 'alice' && last.approve === true && ids(done.body.waiting_on).length === 0, 'on the board: approved by Alice',
    JSON.stringify(done.body));
  check(!!(await alice.waitFor(named('board_done'), 20_000)), 'the app finishes its steps', failed());
  for (const until = Date.now() + 20_000; alice.p.exitCode === null && Date.now() < until;) await sleep(200);
  await alice.stop();

  // 5. no token where it should not be (JWTs start with "eyJ")
  const leaks = [];
  const scan = (dir) => {
    for (const fn of readdirSync(dir)) {
      const p = join(dir, fn);
      if (fn.endsWith('.keychain-db')) continue;
      if (statSync(p).isDirectory()) { scan(p); continue; }
      if (statSync(p).size > 50 * 1024 * 1024) continue;
      const text = readFileSync(p, 'latin1');
      if (/eyJ[A-Za-z0-9_-]{10,}\.eyJ/.test(text) || text.includes(bobT)) leaks.push(p.slice(work.length + 1));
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
  for (const p of children) { try { p.kill('SIGTERM'); } catch { /* gone */ } }
  await sleep(500);
  for (const k of keychains) { try { execFileSync('/usr/bin/security', ['delete-keychain', k], { stdio: 'ignore' }); } catch { /* gone */ } }
  if (opt.keep || failures) console.log(`logs and reports: ${work}`);
  else rmSync(work, { recursive: true, force: true });
  console.log(failures ? `${failures} check(s) failed` : 'all checks passed');
  process.exit(failures ? 1 : 0);
}
process.on('SIGINT', () => { failures++; void cleanup(); });
main().catch((e) => { console.log(`FAIL ${e.message}`); failures++; }).finally(cleanup);
