#!/usr/bin/env node
// End-to-end test of a soccer world's match in the app: a real Office Server with `theme: soccer` and a world block
// (server/src/main.ts; teams, bots and a calendar slot, spec/docs/matches.md), the test identity provider
// (server/tools/dev-issuer.ts, here signing in Alice, an admin) and the app as Alice, headless, as a debug build (the
// editor binary) with --e2e-soccer (SoccerE2E). After an import of the client project and `pnpm install` in server/:
//   node client/tests/e2e_soccer.mjs [--godot path/to/Godot] [--summit] [--keep]
//
// The office has three people and 5 a side: a small world, so its second side is all bots. It checks, from the app's
// milestones and the office's feed:
//   1. the app signs in as Alice, goes live and opens the soccer club; the HUD's match card shows the server's next
//      match (the calendar's slot) with its teams, and the card holds the Watch button
//   2. Alice plays now (the admin action): the card has the live score, and the match plays on the club's pitch (the
//      stadium's pitch node) by itself, its people taken from the crowd; the button turns live and opens the watch on
//      it, with the same players, in the shop's match kit: their side's shirt with their number (Alice's own shirt's 7),
//      the keepers in colours of their own, the people's own soccer gear from the feed's shop (Alice's golden boots and
//      headband, Bob's boots and wristbands; keeper's gloves in goal only), the rest off (Bob's cap), the bots in the
//      shirt only
//   3. live, each moment shows in order and never before its time, each goal with the server's score; at full time
//      the score is the server's, and so is the player of the match; the Game Master's lines (the match's
//      `commentary`) show as captions, in order, never before their moment
//   4. the match card has the result, and its button watches the match again from the start, faster: the same moments,
//      score and player of the match, and the captions again
//   5. no token in any log or report
//
// A match plays in about 3 to 4 minutes, in real time: the test takes about 6. macOS only, like e2e_connect.mjs: the
// app keeps its sign-in in a keychain file of the test's own and runs with HOME in a temporary folder. The office
// listens on a free loopback port (port 0). --keep leaves the temporary folder (logs, reports) in place.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, createWriteStream, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { parseArgs } from 'node:util';

const CLIENT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = resolve(CLIENT, '..', 'server');
const { values: opt } = parseArgs({ options: { godot: { type: 'string' }, summit: { type: 'boolean' }, keep: { type: 'boolean', default: false } } });
const GODOT = opt.godot || process.env.GODOT || 'godot';
const SPEC = 'agent-office-feed/0.1';
const TOTAL_LIMIT_MS = 11 * 60_000;
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

if (process.platform !== 'darwin') {
  console.log('skip: the app keeps sign-ins in the macOS keychain; this test runs on macOS only');
  process.exit(0);
}

const work = mkdtempSync(join(tmpdir(), 'office-soccer-e2e-'));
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
  const p = start(process.execPath, ['tools/dev-issuer.ts', '--port', '0', '--ttl', '900', '--email', 'alice@example.com'],
    { cwd: SERVER }, 'issuer.log');
  return (await firstJson(p.stdout, (x) => typeof x.issuer === 'string', 'identity provider')).issuer;
}

/** What the people wear (the shop's default catalogue), from the office's opening balances. */
const GEAR = { alice: { shirt: 'shirt-hoops', feet: 'boots-gold', hat: 'headband', hands: 'keeper-gloves' },
  bob: { feet: 'boots-classic', hands: 'wristbands', hat: 'cap' } };

/** A soccer club: three people (a small world: the second side is all bots), two teams, 5 a side and a weekly match
 *  two days from now (so Play now is never too close to it), on a free loopback port. Alice and Bob wear GEAR. */
async function office(issuerUrl) {
  const dir = join(work, 'office');
  mkdirSync(dir);
  const day = DAYS[new Date(Date.now() + 2 * 86_400_000).getUTCDay()];
  const person = (id, name, cast, email) => ({ id, kind: 'human', name, avatar: { cast }, ...(email ? { identities: { email } } : {}) });
  writeFileSync(join(dir, 'office.yaml'), JSON.stringify({   // YAML reads JSON
    office: { id: 'e2e-soccer', name: 'Test Club', timezone: 'UTC', theme: 'soccer',
      ...(opt.summit ? { layout: { ref: 'soccer:summit' } } : {}) },
    people: [person('alice', 'Alice Example', 'default:bot-mint', 'alice@example.com'),
      person('bob', 'Bob Example', 'default:bot-coral'), person('carol', 'Carol Example', 'default:bot-sky')],
    sources: [],
    auth: { type: 'oidc', issuer: issuerUrl, client_id: 'office-app' },
    admins: ['alice'],
    world: {
      teams: { list: [{ id: 'reds', name: 'Reds', colour: '#d64541' }, { id: 'blues', name: 'Blues', colour: '#2e6fd8' }] },
      bots: { fill_to: 5, level: 'normal' },
      calendar: [{ day, time: '10:00' }],
    },
    opening: { at: new Date(Date.now() - 86_400_000).toISOString(),
      balances: Object.fromEntries(Object.entries(GEAR).map(([id, worn]) => [id, { owned: Object.values(worn), worn }])) },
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

/** The office's world matches as a person's feed has them. */
async function world(url, token) {
  const res = await fetch(`${url}/v0/feed`, { headers: { authorization: `Bearer ${token}` } });
  const f = await res.json();
  return (f.data || f).matches?.world || {};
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
  const p = start(GODOT, ['--headless', '--max-fps', '60', '--path', CLIENT, '--', ...args, '--test-browser', ...(opt.summit ? ['--test-venue'] : []),
    `--keychain=${keychain}`, `--e2e-report=${report}`], { env: { ...process.env, HOME: home } }, `${name}.log`);
  const milestones = () => {
    const out = [];
    for (const l of existsSync(report) ? readFileSync(report, 'utf8').split('\n') : []) {
      try {
        if (l) out.push(JSON.parse(l));
      } catch { /* a line the app is still writing */ }
    }
    return out;
  };
  const waitFor = async (want, ms = 30_000) => {
    for (const until = Date.now() + ms; Date.now() < until;) {
      const ms2 = milestones();
      const m = ms2.find(want);
      if (m) return m;
      if (ms2.some((x) => x.m === 'soccer_e2e_failed') || p.exitCode !== null) return null;
      await sleep(250);
    }
    return null;
  };
  const stop = async () => {
    if (p.exitCode === null) { p.kill('SIGTERM'); await new Promise((r) => p.once('exit', r)); }
  };
  return { p, milestones, waitFor, stop, name };
}

const named = (n, f = () => true) => (m) => m.m === n && f(m);

/** What the app's players wear against the match kit's rules (spec/docs/packs.md "Worn in a match") for the server's
 *  match and GEAR. Returns what differs, or ''. */
function kitsDiffer(kits, match) {
  const sides = [match.home, match.away];
  const out = [];
  const keepers = [];
  for (const [s, side] of sides.entries()) {
    const numbers = new Set();
    for (const p of side.players) {
      const k = kits[p.id];
      if (!k) { out.push(`${p.id}: not on the pitch`); continue; }
      const g = (p.bot || p.id.startsWith('bot:')) ? {} : (GEAR[p.id] || {});
      const keeper = p.role === 'gk';
      if (k.side !== s || k.keeper !== keeper) out.push(`${p.id}: side ${k.side}, keeper ${k.keeper}`);
      if (numbers.has(k.number) || k.number < 1) out.push(`${p.id}: number ${k.number} (taken or none)`);
      numbers.add(k.number);
      if (keeper) keepers.push(k.colour);
      else if (k.colour.toLowerCase() !== String(side.colour).toLowerCase()) out.push(`${p.id}: shirt ${k.colour}, the side's ${side.colour}`);
      const hands = keeper ? (g.hands === 'keeper-gloves' ? 'default:keeper-gloves' : 'match:gloves')
        : (g.hands === 'wristbands' ? 'default:wristbands' : '');
      const want = { feet: g.feet ? `default:${g.feet}` : '', hat: g.hat === 'headband' ? 'default:headband' : '', back: '' };
      for (const [slot, ref] of Object.entries(want)) if (k[slot] !== ref) out.push(`${p.id}: ${slot} ${k[slot]}, not ${ref || 'nothing'}`);
      if (hands === 'match:gloves' ? !k.hands.startsWith('match:gloves') : k.hands !== hands) out.push(`${p.id}: hands ${k.hands}, not ${hands || 'nothing'}`);
    }
  }
  if (kits.alice?.number !== 7) out.push(`alice: number ${kits.alice?.number}, not her own shirt's 7`);
  if (keepers.length !== 2 || keepers[0] === keepers[1] || keepers.some((c) => sides.some((s) => String(s.colour).toLowerCase() === c.toLowerCase()))) {
    out.push(`the keepers' shirts ${keepers.join(', ')}: two colours, neither side's`);
  }
  return out.join('; ');
}
const SCORED = ['goal', 'half_time', 'end'];
/** A moment as both sides can say it: its kind and time, and the score where the timeline gives one. */
const say = (m) => `${m.kind}@${Number(m.t).toFixed(1)}${SCORED.includes(m.kind) ? ` ${m.score.join('-')}` : ''}`;

/** The moments the app showed for a match against the server's timeline after `from` (match time): the same ones, in
 *  order, each goal with the server's score. Returns what differs, or ''. The app fires each moment whose t is after
 *  the clock it opened at (SoccerWatch: `reached`, then _cross), and both times are exact: no margin. */
function differs(shown, timeline, from) {
  const want = timeline.filter((m) => m.t > from).map(say);
  const got = shown.map(say);
  for (let i = 0; i < Math.max(want.length, got.length); i++) {
    if (want[i] !== got[i]) return `moment ${i}: the server's ${want[i] ?? '(none)'}, the app's ${got[i] ?? '(none)'} (${got.length} of ${want.length})`;
  }
  return '';
}

/** The captions the app showed for a match (its `soccer_caption` milestones) against the server's commentary lines
 *  of the moments after `from` (match time): each one a line's, in the lines' order, due at or after its moment, live
 *  never before its time. One caption shows at a time and only the newest line waits for it, so a line may be left
 *  out (the app's own test checks which), never one out of order; the test closes the watch at full time, so the end's
 *  may not have come yet. Returns what differs, or ''. */
function captionsDiffer(caps, lines, timeline, from) {
  const order = lines.map((l) => l.moment).filter((i) => timeline[i] && timeline[i].t > from);
  let j = 0;
  for (const c of caps) {
    while (j < order.length && order[j] !== c.moment) j++;
    if (j >= order.length) return `the caption of moment ${c.moment} is not a line after the last one (${caps.map((x) => x.moment)} of ${order})`;
    if (c.at < timeline[c.moment].t - 0.001 || c.late < -0.25) return `the caption of moment ${c.moment} came early: ${JSON.stringify(c)}`;
    j++;
  }
  if (caps.length < Math.min(3, order.length)) return `${caps.length} captions of ${order.length} lines`;
  return '';
}

async function main() {
  const iss = await issuer();
  const url = await office(iss);
  const aliceT = await tokenFor(iss, 'alice@example.com');
  const w0 = await world(url, aliceT);
  check(w0.next?.state === 'scheduled' && w0.next.kind === 'weekly' && w0.teams?.[1]?.bots_only === true,
    "the office's world: a weekly match next, and a side of bots", JSON.stringify({ next: w0.next?.id, teams: w0.teams }));

  // 1. the app, as Alice: the club, and the next match on the HUD's card
  const alice = app('alice', [`--server=${url}`, '--test-login=alice@example.com', '--e2e-soccer', '--quit-at=soccer_e2e_done']);
  const failed = () => JSON.stringify(alice.milestones().filter((m) => m.m.startsWith('soccer_e2e')).slice(-2));
  check(!!(await alice.waitFor(named('live', (m) => m.person === 'alice'), 90_000)), 'the app signs in as Alice and goes live', failed());
  const card = await alice.waitFor(named('soccer_e2e_card'), 200_000);   // the app: up to 90 s for the club, 90 for the card
  if (!check(card?.next === w0.next.id && card.at === w0.next.at && card.head === 'NEXT MATCH'
    && card.teams.join() === [w0.next.home.name, w0.next.away.name].join() && card.in_card === true,
  "the stadium's match card shows the server's next match, with the Watch button in it", JSON.stringify(card) + failed())) return;

  if (opt.summit) check(!!(await alice.waitFor(named('venue_opened', m => m.layout === 'soccer:summit'))), 'Summit Stadium opened');

  // 2. Play now: the match is live on the server, and in the app
  const now = await act(url, aliceT, { type: 'play_now' });
  check(now.ok === true, 'Alice plays now (an admin action)', JSON.stringify(now));
  const live = (await world(url, aliceT)).live;
  if (!check(live?.state === 'live' && live.kind === 'now' && live.timeline?.length > 20, 'the server plays the match live',
    JSON.stringify(live)?.slice(0, 300))) return;
  const button = await alice.waitFor(named('soccer_e2e_live_button'), 60_000);
  check(button?.id === live.id && button.head === 'LIVE NOW' && /^0 – 0( · \d+')?$/.test(button.when) && button.in_card === true
    && button.text.includes('live'), 'the card says LIVE NOW, with the score so far, and its button watches it live',
  JSON.stringify(button) + failed());
  const lineUp = live.home.players.length + live.away.players.length;
  const pitch = await alice.waitFor(named('soccer_e2e_pitch'), 100_000);
  check(pitch?.id === live.id && pitch.players === lineUp && pitch.held === lineUp,
    `it plays on the club's pitch with nothing to press, its ${lineUp} players taken from the crowd (from ${pitch?.t} s on)`,
    JSON.stringify(pitch) + failed());
  const open = await alice.waitFor(named('soccer_e2e_open'), 60_000);
  const opened = alice.milestones().find(named('soccer_open', (m) => m.match === live.id && m.live));
  check(open?.id === live.id && open.live === true && open.in_club === true && open.on_pitch === true && open.held === lineUp
    && open.same_players === true && open.teams.join() === [live.home.name, live.away.name].join() && opened?.in_club === true,
  `its watch opens live on the stadium's pitch, with the same ${lineUp} players (the people and the club's bots)`,
  JSON.stringify(open) + failed());
  const kitsWrong = kitsDiffer(open?.kits || {}, live);
  check(!kitsWrong, "the players in the shop's match kit: shirts, numbers, keepers, each person's own soccer gear", kitsWrong);

  // 3. live to full time
  const end = await alice.waitFor(named('soccer_e2e_live_end'), 330_000);
  const done = (await world(url, aliceT)).played?.find((m) => m.id === live.id);
  if (!check(done?.state === 'done' && Array.isArray(done.timeline), 'the server ends the match and keeps its timeline',
    JSON.stringify(done)?.slice(0, 300))) return;
  check(end?.card === 'end' && end.score?.join() === done.score.join() && end.best === done.best && !!done.best,
    `full time: the server's score (${done.score.join('-')}) and player of the match (${done.best})`, JSON.stringify(end) + failed());
  const shownLive = alice.milestones().filter(named('soccer_moment', (m) => m.match === live.id && m.live));
  check(shownLive.length > 20 && !differs(shownLive, done.timeline, opened?.t ?? 0),
    `live, every moment after the watch opened, in order, the goals with the server's score (${shownLive.length})`,
    differs(shownLive, done.timeline, opened?.t ?? 0));
  const early = shownLive.filter((m) => m.late < -0.25);
  check(early.length === 0, 'live, no moment shows before its time', JSON.stringify(early.slice(0, 3)));
  const lines = done.commentary?.lines || [];
  const capsLive = alice.milestones().filter(named('soccer_caption', (m) => m.match === live.id && m.live));
  check(lines.length > 0 && !captionsDiffer(capsLive, lines, done.timeline, opened?.t ?? 0),
    `live, the Game Master's lines as captions, in order, never before their moment (${capsLive.length} of ${lines.length})`,
    captionsDiffer(capsLive, lines, done.timeline, opened?.t ?? 0));

  // 4. again, from the card's button
  const again = await alice.waitFor(named('soccer_e2e_again_button'), 60_000);
  check(again?.id === live.id && again.head === 'FULL TIME' && again.when === done.score.join(' – ') && !again.text.includes('live'),
    'after it, the card shows its result and its button watches it again', JSON.stringify(again) + failed());
  const reopen = await alice.waitFor(named('soccer_e2e_again_open'), 60_000);
  check(reopen?.id === live.id && reopen.live === false && reopen.in_club === true && reopen.on_pitch === true && reopen.t <= 0
    && reopen.best === done.best, 'it opens again on the pitch, from the start', JSON.stringify(reopen) + failed());
  const end2 = await alice.waitFor(named('soccer_e2e_again_end'), 120_000);
  check(end2?.score?.join() === done.score.join() && end2.best === done.best, 'again, full time: the same score and player of the match',
    JSON.stringify(end2) + failed());
  const shownAgain = alice.milestones().filter(named('soccer_moment', (m) => m.match === live.id && !m.live));
  check(!differs(shownAgain, done.timeline, -1), `again, every moment in order, the goals with the server's score (${shownAgain.length})`,
    differs(shownAgain, done.timeline, -1));
  const capsAgain = alice.milestones().filter(named('soccer_caption', (m) => m.match === live.id && !m.live));
  check(!captionsDiffer(capsAgain, lines, done.timeline, -1), `again, the captions in order (${capsAgain.length})`,
    captionsDiffer(capsAgain, lines, done.timeline, -1));
  check(!!(await alice.waitFor(named('soccer_e2e_done'), 30_000)), 'the app finishes its steps', failed());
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
      if (/eyJ[A-Za-z0-9_-]{10,}\.eyJ/.test(text) || text.includes(aliceT)) leaks.push(p.slice(work.length + 1));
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
