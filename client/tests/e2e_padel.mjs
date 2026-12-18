#!/usr/bin/env node
// End-to-end test of a live padel match between two people, each on their own app, through a real Office Server:
// the server (server/src/main.ts), the test identity provider (server/tools/dev-issuer.ts, here signing in Alice or
// Bob) and two headless apps (the editor binary: a debug build). After an import of the client project and
// `pnpm install` in server/:
//   node client/tests/e2e_padel.mjs [--godot path/to/Godot] [--marina] [--ttl seconds] [--keep]
//
// Bob challenges Alice for 10 coins and she accepts, through the office's actions as the apps send them. Then both
// apps open that match live (--padel=live), the computer moving each player (--padel-bot). It checks, from the apps'
// milestones and the office's feed:
//   1. each app signs in as its own person and goes live
//   2. both reach the live room and start the match together (Bob's screen hosts), with no fallback to the AI
//   3. both screens end on the same score and the same winner
//   4. only the host reports, and the office settles it once: the challenge played, one live result with that score,
//      the pot moved (the winner +10, the loser -10), the winner is champion, the loser owes a review
//   5. no token in any log or report
//
// --ttl is how long a sign-in lives (600 s). With --ttl 60 each app renews its own every 45 s, in the middle of the match,
// and gets a new live connection each time, as in a hosted world every nine minutes. Then it checks too that each screen
// went on with the other's next connection.
//
// macOS only, like e2e_connect.mjs: each app keeps its sign-in in a keychain file of the test's own and runs with
// HOME in a temporary folder. --keep leaves that folder (logs, reports) in place.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, createWriteStream, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';

const CLIENT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = resolve(CLIENT, '..', 'server');
const { values: opt } = parseArgs({ options: { godot: { type: 'string' }, marina: { type: 'boolean' }, ttl: { type: 'string', default: '600' }, keep: { type: 'boolean', default: false } } });
const GODOT = opt.godot || process.env.GODOT || 'godot';
const STAKE = 10;
const START_COINS = 60;
const MATCH_LIMIT_MS = 10 * 60_000;   // a match to 7, played in real time by the computer on both sides
const TOTAL_LIMIT_MS = 14 * 60_000;
const SPEC = 'agent-office-feed/0.1';

if (process.platform !== 'darwin') {
  console.log('skip: the app keeps sign-ins in the macOS keychain; this test runs on macOS only');
  process.exit(0);
}

const work = mkdtempSync(join(tmpdir(), 'office-padel-e2e-'));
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
  const p = start(process.execPath, ['tools/dev-issuer.ts', '--port', '0', '--ttl', opt.ttl, '--email', 'alice@example.com',
    '--also', 'bob@example.com'], { cwd: SERVER }, 'issuer.log');
  return (await firstJson(p.stdout, (x) => typeof x.issuer === 'string', 'identity provider')).issuer;
}

async function office(issuerUrl) {
  const dir = join(work, 'office');
  mkdirSync(dir);
  const opening = { gifts: START_COINS };
  writeFileSync(join(dir, 'office.yaml'), JSON.stringify({   // YAML reads JSON
    office: { id: 'e2e-padel', name: 'Padel Test Office', timezone: 'UTC', theme: opt.marina ? 'padel' : 'office',
      layout: { ref: opt.marina ? 'padel:marina' : 'default:studio' },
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
    rules: { gifts: { welcome: null, weekly: null } },
    opening: { at: new Date(Date.now() - 3_600_000).toISOString(), balances: { alice: opening, bob: opening } },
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

async function act(url, token, body) {
  const res = await fetch(`${url}/v0/actions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ spec: SPEC, id: randomUUID(), ...body }) });
  return res.json();
}

async function feed(url, token) {
  const res = await fetch(`${url}/v0/feed`, { headers: { authorization: `Bearer ${token}` } });
  return res.json();
}

/** Starts an app as one person; its milestones are read from its report file. */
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
  const p = start(GODOT, ['--headless', '--max-fps', '60', '--path', CLIENT, '--', ...args, '--test-browser', ...(opt.marina ? ['--test-venue'] : []),
    `--keychain=${keychain}`, `--e2e-report=${report}`], { env: { ...process.env, HOME: home } }, `${name}.log`);
  const milestones = () => existsSync(report)
    ? readFileSync(report, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  const waitFor = async (want, ms = 30_000) => {
    for (const until = Date.now() + ms; Date.now() < until;) {
      const m = milestones().find(want);
      if (m) return m;
      if (p.exitCode !== null) return null;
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

async function main() {
  const iss = await issuer();
  const url = await office(iss);
  const [bobT, aliceT] = await Promise.all([tokenFor(iss, 'bob@example.com'), tokenFor(iss, 'alice@example.com')]);

  // the challenge, as the apps send it: Bob asks, Alice accepts
  const ch = await act(url, bobT, { type: 'challenge', person: 'alice', stake: STAKE });
  check(ch.ok === true, 'Bob challenges Alice', JSON.stringify(ch));
  let f = await feed(url, aliceT);
  const c = (f.matches?.challenges || []).find((x) => x.from === 'bob' && x.to === 'alice' && x.state === 'open');
  check(!!c, 'Alice sees the open challenge', JSON.stringify(f.matches));
  if (!c) return;
  const acc = await act(url, aliceT, { type: 'accept', challenge: c.id });
  check(acc.ok === true, 'Alice accepts', JSON.stringify(acc));

  // 1-2. both apps open the match live
  const live = (me, vs) => [`--server=${url}`, `--test-login=${me}@example.com`, '--padel=live', `--padel-match=${c.id}`,
    '--padel-host=bob', `--padel-vs=${vs}`, '--padel-bot', '--padel-wait=3'];
  const bob = app('bob', live('bob', 'alice'));
  const alice = app('alice', live('alice', 'bob'));
  for (const [a, who] of [[bob, 'bob'], [alice, 'alice']]) {
    check(!!(await a.waitFor(named('live', (m) => m.person === who), 90_000)), `${who}'s app signs in as ${who} and goes live`,
      JSON.stringify(a.milestones().slice(-4)));
  }
  // the steps below need the ones before: a failed one ends the test now, not after the match's time limit
  const lobbies = await Promise.all([bob.waitFor(named('padel_lobby'), 90_000), alice.waitFor(named('padel_lobby'), 90_000)]);
  if (!check(lobbies[0]?.role === 'host' && lobbies[1]?.role === 'guest', 'both reach the live room: Bob hosts, Alice joins',
    JSON.stringify(lobbies))) return;
  if (opt.marina) for (const a of [alice, bob]) {
    check(!!(await a.waitFor(named('venue_opened', m => m.layout === 'padel:marina'))), 'Marina Padel opened');
  }
  const gos = await Promise.all([bob.waitFor(named('padel_go'), 120_000), alice.waitFor(named('padel_go'), 120_000)]);
  if (!check(!!gos[0] && !!gos[1], 'the match starts on both screens', JSON.stringify(gos))) return;
  const fell = [...bob.milestones(), ...alice.milestones()].filter((m) => m.m === 'padel_fallback');
  check(fell.length === 0, 'nobody falls back to the AI', JSON.stringify(fell));

  // 3. the same end on both screens
  const ends = await Promise.all([bob.waitFor(named('padel_over'), MATCH_LIMIT_MS), alice.waitFor(named('padel_over'), MATCH_LIMIT_MS)]);
  check(!!ends[0] && !!ends[1], 'the match ends on both screens', JSON.stringify(ends));
  if (!ends[0] || !ends[1]) return;
  check(ends[0].score === ends[1].score && ends[0].winner === ends[1].winner && ['alice', 'bob'].includes(ends[0].winner),
    `the same score and winner on both (${ends[0].score}, ${ends[0].winner})`, JSON.stringify(ends));

  if (Number(opt.ttl) <= 60) for (const a of [bob, alice]) {
    const next = a.milestones().filter(named('padel_next_conn'));
    check(next.length > 0, `${a.name}'s screen went on with the other's next connection (after ${next.map((m) => `${m.quiet_ms} ms`).join(', ')})`);
  }

  // 4. one report, from the host, settled by the office
  const rep = await bob.waitFor(named('padel_result'), 30_000);
  check(rep?.ok === true && rep.mode === 'live' && rep.score === ends[0].score, "the host's screen reports the live result",
    JSON.stringify(rep));
  await sleep(3000);
  check(!alice.milestones().some(named('padel_result')), "the guest's screen does not report");
  f = await feed(url, await tokenFor(iss, 'alice@example.com'));   // a new one: with a short --ttl the first has run out
  const m = f.matches || {};
  const played = (m.challenges || []).find((x) => x.id === c.id);
  const results = (m.results || []).filter((r) => r.match === c.id);
  const winner = ends[0].winner;
  const loser = winner === 'bob' ? 'alice' : 'bob';
  check(played?.state === 'played', 'the challenge is played', JSON.stringify(played));
  check(results.length === 1 && results[0].winner === winner && results[0].loser === loser && results[0].live === true
    && results[0].score === ends[0].score, 'one live result with that score', JSON.stringify(results));
  const coins = (p) => (Array.isArray(f.scores) ? f.scores.find((s) => s.person === p || s.id === p) : f.scores?.[p])?.coins;
  check(coins(winner) === START_COINS + STAKE && coins(loser) === START_COINS - STAKE, `the pot moved: ${winner} +${STAKE}, ${loser} -${STAKE}`,
    JSON.stringify({ [winner]: coins(winner), [loser]: coins(loser) }));
  check(m.champion === winner, `${winner} is the champion`, JSON.stringify({ champion: m.champion }));
  const owe = (m.owes || []).find((o) => o.match === c.id);
  check(owe?.person === loser && owe.to === winner && owe.state === 'open', `${loser} owes ${winner} a review`, JSON.stringify(owe));

  await Promise.all([bob.stop(), alice.stop()]);

  // 5. no token where it should not be (JWTs start with "eyJ")
  const leaks = [];
  const scan = (dir) => {
    for (const fn of readdirSync(dir)) {
      const p = join(dir, fn);
      if (fn.endsWith('.keychain-db')) continue;
      if (statSync(p).isDirectory()) { scan(p); continue; }
      if (statSync(p).size > 50 * 1024 * 1024) continue;
      const text = readFileSync(p, 'latin1');
      if (/eyJ[A-Za-z0-9_-]{10,}\.eyJ/.test(text) || text.includes(bobT) || text.includes(aliceT)) leaks.push(p.slice(work.length + 1));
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
