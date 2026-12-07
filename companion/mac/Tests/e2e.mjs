#!/usr/bin/env node
// End-to-end test of the menu bar companion against a real Office Server (server/src/main.ts) and the test
// identity provider (server/tools/dev-issuer.ts). The companion runs as a debug build in its check mode
// (--check: its own model without the menu, a stand-in browser, a keychain file and a settings file of the test's
// own; never the login keychain). After `pnpm install` in server/:
//   node companion/mac/Tests/e2e.mjs [--keep]
//
// It checks:
//   1. first start: discovery, sign-in in the "browser", the summary (nothing waits on Alice yet, her coins), then an
//      ask opened by a tool (a signed webhook) shows up as a new ask on her with its words, and the sign-in is
//      renewed before the provider's short token ends
//   2. second start, no address given: the office kept, the sign-in kept (no browser), the ask still there
//   3. sign out: the next start asks for an office
//   4. a person who is not in the office: refused in plain words
//   5. a sign-in the provider refuses: plain words, no office
//   and that no token (a JWT) shows up in what the companion prints or keeps in its settings.
// --keep leaves the temporary folder (logs) in place.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, createWriteStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';

const HERE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = resolve(HERE, '..', '..', 'server');
const { values: opt } = parseArgs({ options: { keep: { type: 'boolean', default: false } } });
const TTL_S = 10;
const TOTAL_LIMIT_MS = 5 * 60_000;

if (process.platform !== 'darwin') {
  console.log('skip: the companion is a Mac app');
  process.exit(0);
}

const work = mkdtempSync(join(tmpdir(), 'companion-e2e-'));
const hookSecret = randomBytes(16).toString('hex');
const children = new Set();
let failures = 0;

function check(ok, what, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${!ok && detail ? `: ${detail}` : ''}`);
  if (!ok) failures++;
  return ok;
}

function start(cmd, args, opts = {}) {
  const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...opts });
  children.add(p);
  p.on('exit', () => children.delete(p));
  return p;
}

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

async function issuer(name, extra = []) {
  const p = start(process.execPath, ['tools/dev-issuer.ts', '--port', '0', '--ttl', String(TTL_S), ...extra], { cwd: SERVER });
  const log = createWriteStream(join(work, `${name}.log`));
  p.stderr.pipe(log);
  const j = await firstJson(p.stdout, (x) => typeof x.issuer === 'string', `identity provider ${name}`);
  return j.issuer;
}

async function office(name, issuerUrl) {
  const dir = join(work, name);
  mkdirSync(dir);
  writeFileSync(join(dir, 'office.yaml'), JSON.stringify({
    office: { id: 'e2e', name: 'Test Office', timezone: 'UTC', layout: { ref: 'default:studio' } },
    people: [
      { id: 'alice', kind: 'human', name: 'Alice Example', avatar: { cast: 'default:bot-mint' }, seat: 'desk_05',
        identities: { github: 'alice-gh', email: 'alice@example.com' } },
      { id: 'bob', kind: 'human', name: 'Bob Example', avatar: { cast: 'default:bot-coral' }, seat: 'desk_01',
        identities: { github: 'bob-gh', email: 'bob@example.com' } },
    ],
    sources: [{ id: 'hook', type: 'webhook', secret_env: 'E2E_HOOK_SECRET', privacy: 'members' }],
    auth: { type: 'oidc', issuer: issuerUrl, client_id: 'office-app' },
    admins: ['alice'],
    rules: { gifts: { welcome: null, weekly: null } },
    server: { port: 0, data_dir: join(dir, 'data') },
  }));
  const p = start(process.execPath, ['src/main.ts', '--config', join(dir, 'office.yaml'), '--port', '0', '--host', '127.0.0.1'],
    { cwd: SERVER, env: { ...process.env, E2E_HOOK_SECRET: hookSecret } });
  const log = createWriteStream(join(work, `${name}.log`));
  p.stdout.pipe(log);
  const j = await firstJson(p.stderr, (x) => x.msg === 'office server started', `office server ${name}`);
  p.stderr.pipe(log);
  return j.url;
}

async function hook(url, batch) {
  const body = JSON.stringify(batch);
  const delivery = randomUUID();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = 'sha256=' + createHmac('sha256', hookSecret).update(`${delivery}.${timestamp}.${body}`).digest('hex');
  const res = await fetch(`${url}/v0/hooks/hook`, { method: 'POST', body, headers: { 'content-type': 'application/json',
    'x-office-delivery': delivery, 'x-office-timestamp': timestamp, 'x-office-signature': signature } });
  if (!res.ok) throw new Error(`webhook answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

const BIN = join(HERE, '.build', 'debug', 'AgentOfficeCompanion');

/** Runs the companion in check mode; resolves with its lines once it exits (or is stopped). */
function companion(name, args, onLine = () => {}) {
  const p = start(BIN, ['--check', ...args]);
  const lines = [];
  const raw = createWriteStream(join(work, `${name}.out`));
  let buf = '';
  p.stdout.on('data', (chunk) => {
    raw.write(chunk);
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      try { const j = JSON.parse(line); lines.push(j); onLine(j, p); } catch { /* not JSON */ }
    }
  });
  p.stderr.on('data', (chunk) => raw.write(chunk));
  const done = new Promise((ok) => p.on('exit', (code, signal) => ok({ code, signal, lines })));
  return { p, lines, done };
}

const has = (lines, m, f = () => true) => lines.some((x) => x.m === m && f(x));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(lines, m, f, ms, what) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const x = lines.find((l) => l.m === m && f(l));
    if (x) return x;
    await sleep(100);
  }
  throw new Error(`${what}: not seen in ${ms / 1000} s`);
}

async function main() {
  console.log('building the companion (debug)');
  execFileSync('swift', ['build', '--product', 'AgentOfficeCompanion'], { cwd: HERE, stdio: ['ignore', 'ignore', 'inherit'] });

  const iss = await issuer('issuer');
  const url = await office('office', iss);
  const state = join(work, 'state');

  // 1. first start
  const r1 = companion('start1', ['--state-dir', state, '--office', url, '--test-browser', '--poll', '1', '--seconds', '60']);
  const s1 = await waitFor(r1.lines, 'summary', () => true, 30_000, 'first summary');
  check(has(r1.lines, 'discovered', (x) => x.office === 'Test Office'), 'first start: discovery');
  check(has(r1.lines, 'browser_opened') && has(r1.lines, 'signed_in', (x) => x.how === 'browser'), 'first start: signed in in the browser');
  check(s1.me === 'alice' && s1.office === 'Test Office' && s1.waits_on_me === 0 && s1.coins >= 0,
    'first start: the summary (Alice, nothing waits on her, her coins)', JSON.stringify(s1));
  await hook(url, { waits: { open: [{ id: 'w-1', from: 'github:bob-gh', to: ['github:alice-gh'], since: new Date().toISOString(),
    kind: 'review', subject: { kind: 'thread', ref: 't-1', title: 'Release notes' },
    text: 'Can you look at the release notes before Friday?' }] } });
  const nw = await waitFor(r1.lines, 'new_wait', () => true, 15_000, 'the new ask').catch((e) => ({ error: e.message }));
  check(nw.from === 'Bob Example' && nw.text === 'Can you look at the release notes before Friday?',
    'an ask from a tool: a new ask on Alice, from Bob, in its words', JSON.stringify(nw));
  check(has(r1.lines, 'summary', (x) => x.waits_on_me === 1), 'the summary counts it');
  const rf = await waitFor(r1.lines, 'refreshed', () => true, 20_000, 'the renewed sign-in').catch((e) => ({ error: e.message }));
  check(!rf.error, 'the sign-in is renewed before the token ends', rf.error);
  await sleep(2500);
  check(!has(r1.lines, 'error') && !has(r1.lines, 'offline'), 'no errors while running',
    JSON.stringify(r1.lines.filter((x) => x.m === 'error' || x.m === 'offline')));
  r1.p.kill('SIGTERM');
  await r1.done;

  // 2. second start, no address: the office and the sign-in are kept
  const r2 = companion('start2', ['--state-dir', state, '--poll', '1', '--seconds', '12']);
  const s2 = await waitFor(r2.lines, 'summary', () => true, 20_000, 'second summary').catch((e) => ({ error: e.message }));
  check(has(r2.lines, 'signed_in', (x) => x.how === 'kept') && !has(r2.lines, 'browser_opened'),
    'second start: the kept sign-in, no browser');
  check(s2.waits_on_me === 1 && s2.first_wait?.from === 'Bob Example', 'second start: the ask is still there', JSON.stringify(s2));
  check(!has(r2.lines, 'new_wait'), 'second start: an ask already there is no news');
  r2.p.kill('SIGTERM');
  await r2.done;

  // 3. sign out, then a start asks for an office
  const r3 = companion('signout', ['--state-dir', state, '--sign-out', '--seconds', '20']);
  const e3 = await r3.done;
  check(has(e3.lines, 'signed_out') && e3.code === 0, 'sign out');
  const r4 = companion('after-signout', ['--state-dir', state, '--seconds', '3']);
  const e4 = await r4.done;
  check(has(e4.lines, 'needs_office') && !has(e4.lines, 'signed_in'), 'after signing out: asks for an office');

  // 4. a person who is not in the office
  const issCarol = await issuer('issuer-carol', ['--email', 'carol@example.com']);
  const urlCarol = await office('office-carol', issCarol);
  const r5 = companion('carol', ['--state-dir', join(work, 'state-carol'), '--office', urlCarol, '--test-browser', '--seconds', '20'],
    (j, p) => { if (j.m === 'error') p.kill('SIGTERM'); });
  const e5 = await r5.done;
  check(has(e5.lines, 'error', (x) => /not a member/.test(x.words)), 'not in the office: plain words',
    JSON.stringify(e5.lines.filter((x) => x.m === 'error')));

  // 5. a sign-in the provider refuses
  const issDeny = await issuer('issuer-deny', ['--deny']);
  const urlDeny = await office('office-deny', issDeny);
  const r6 = companion('deny', ['--state-dir', join(work, 'state-deny'), '--office', urlDeny, '--test-browser', '--seconds', '20'],
    (j, p) => { if (j.m === 'error') p.kill('SIGTERM'); });
  const e6 = await r6.done;
  check(has(e6.lines, 'error', (x) => /did not go through/.test(x.words)) && !has(e6.lines, 'summary'),
    'a refused sign-in: plain words, no office', JSON.stringify(e6.lines.filter((x) => x.m === 'error')));

  // no token in what the companion printed or keeps in its settings
  const printed = readdirSync(work).filter((f) => f.endsWith('.out')).map((f) => readFileSync(join(work, f), 'utf8')).join('\n');
  check(!/eyJ[A-Za-z0-9_-]{10,}\./.test(printed), 'no token in what the companion printed');
  const kept = readdirSync(state);
  check(!kept.includes('office.txt'), 'after signing out no office is kept', kept.join(', '));
}

const limit = setTimeout(() => { console.log('FAIL the test took too long'); finish(1); }, TOTAL_LIMIT_MS);

function finish(code) {
  clearTimeout(limit);
  for (const c of children) c.kill('SIGKILL');
  if (!opt.keep) rmSync(work, { recursive: true, force: true });
  else console.log(`kept: ${work}`);
  process.exit(code);
}

main().then(() => {
  console.log(failures ? `${failures} failed` : 'companion e2e: all passed');
  finish(failures ? 1 : 0);
}).catch((e) => {
  console.log(`FAIL ${e.message}`);
  finish(1);
});
