// Setup mode. The server starts without an office.yaml, prints one link with a one-time code, and answers only the
// setup page, /healthz and / (a pointer to the link). The page takes the first admin through short steps:
//   1 Office    name, time zone (the browser's, editable), work hours (Mon-Fri 09:00-18:00)
//   2 GitHub    makes the office's GitHub App from a manifest (read-only), then installs it
//   3 People    the organization's members, all in (uncheck anyone), bots as agents, a character each
//   4 Sign in   the admin signs in with GitHub and becomes the first admin (a member of the organization)
//   5 Done      writes <data>/office.yaml (nothing secret in it), and the server goes on as the office: no restart.
//               The done page is at /setup/done (GitHub's code leaves the address bar), for the browser that finished.
// Security: the code is compared in constant time and rate limited, and works once: the first browser to use it gets
// a session cookie (HttpOnly, SameSite=Lax, __Host- on https), later browsers need a new code. Each start in setup
// mode makes a new code and ends the sessions opened before (an old link in a proxy's log or a browser's history is
// worth nothing). Every form carries a CSRF token tied to the session, and a form from another origin is refused;
// each answer from GitHub must carry the state the server sent. People are kept with their GitHub account's numeric
// id (a login can be renamed and taken by someone else). The app's keys go to <data>/secrets (0600), never to
// office.yaml, a log or a page. Once office.yaml is written the setup state is deleted and /setup is locked.
// Setting up again with the app's keys kept (office.yaml removed, secrets/ kept) starts the GitHub step from the kept
// app: connected, or ready to install.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { writeFileSync, renameSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomInt } from 'node:crypto';
import YAML from 'yaml';
import { FileSecrets } from './secrets.ts';
import { GithubApp, appManifest, manifestPostUrl, convertManifest, accountKind, appsSettingsUrl, DEFAULT_CASTS, personId, looksLikeBot, LOGIN, GITHUB_WEB, GITHUB_API, type AppRecord, type GhUser } from './github-app.ts';
import { loadConfig, SERVER_VERSION } from './config.ts';
import { WindowLimiter } from './limits.ts';
import { readForm, random, sha256, hmac, safeEqual, esc, nameHtml, cookies, setCookie, hostCookie, clientIp, rateKey, sendJson, sendHtml, redirect, nonce, pageCsp, originOf, isLoopbackHost, type ProxyTrust } from './web.ts';
import { shell, openButtons, COPY_SCRIPT } from './pages.ts';
import { log, errMsg, plainError } from './log.ts';
import { browserCanRun } from './play.ts';
import { oneLineName } from './one-line.ts';

/** What a server mode answers: the setup page, then the office (http.ts). */
export interface App { handle(req: IncomingMessage, res: ServerResponse): Promise<void>; upgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void; close(): void }

export interface SetupOptions {
  dataDir: string;
  /** Where office.yaml goes (default <data>/office.yaml). */
  configPath?: string;
  /** The office's public address (OFFICE_PUBLIC_URL); else the address the admin's browser uses. */
  publicUrl?: string;
  /** Read X-Forwarded-Proto and X-Forwarded-Host (behind a proxy you trust). */
  trustProxy?: boolean;
  /** Behind that proxy: the header it sets to the caller's address, or how many proxies add to X-Forwarded-For. */
  clientIpHeader?: string;
  proxyHops?: number;
  /** GitHub's web and API addresses (GitHub Enterprise Server; a stand-in in tests). */
  githubWeb?: string;
  githubApi?: string;
  /** Where people download the apps (server.download_url; the invite page links it). */
  downloadUrl?: string;
  /** The office opens in a browser (a web build at /play, play.ts): the done page offers it first on computers. */
  play?: boolean;
  /** The office opens as the Tower (a build at /world, world-page.ts): the done page offers it first. */
  world?: boolean;
  /** Called once office.yaml is written: the caller starts the office. */
  onDone: (configPath: string) => Promise<void> | void;
}
export interface Setup {
  app: App; readonly code: string; readonly done: boolean; readonly configPath: string;
  /** A browser has opened the setup with the code (so the public address reaches the server). */
  readonly opened: boolean;
  /** What /setup/ping answers to: the server's check that its public address reaches it (reach.ts). */
  readonly ping: string;
  /** How many checks with that token this server has answered (the check is OK only when this server saw it). */
  readonly pings: number;
  /** The office's app with the done page in front: /setup/done shows it to the browser that finished the setup. */
  withDonePage(next: App): App;
}

type Kind = 'human' | 'agent';
/** id: the GitHub account's numeric id (unknown for a bot added by its login: kept at its first sign-in). */
interface Chosen { login: string; name: string; kind: Kind; cast: string; avatar_url?: string | null; id?: number }
interface State {
  v: 1;
  /** The setup code of this start; empty once a browser has used it. */
  code: string;
  /** Keyed hashes of the code this start used, and of the codes of earlier starts (newest first, at most 5): an old
   * link gets its own message. Never the codes themselves. */
  used?: string;
  old?: string[];
  /** GitHub Apps this setup has made on GitHub (a second one gets a number in its name), and the manifest state of the
   * last one (GitHub's answer for one app, opened twice, counts once). */
  made?: number;
  made_for?: string;
  csrf_key: string;
  sessions: Array<{ hash: string; until: number }>;
  /** The address the GitHub App was made for: its callbacks point there. */
  base?: string;
  office?: { name: string; timezone: string; days: string[]; start: string; end: string };
  github?: { account: string; account_type: 'org' | 'user'; account_id?: number; manifest_state?: string; install_state?: string; installation_id?: number; requested?: boolean };
  people?: Chosen[];
  /** false when the admin unchecked anyone: members who are not in people do not join at their first sign-in. */
  add_members?: boolean;
  signin_state?: string;
}

const STEPS = ['office', 'github', 'people', 'signin'] as const;
type Step = (typeof STEPS)[number];
const STEP_NAMES: Record<Step | 'done', string> = { office: 'Office', github: 'GitHub', people: 'People', signin: 'Sign in', done: 'Done' };
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY_NAMES: Record<string, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ23456789';
const SESSION_MS = 12 * 3600_000;
const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const ACCOUNT = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const HEADER = `# Written by the Agent Office setup page. Edit it by hand if you like, then check it:
#   node src/main.ts --config <this file> --check
# Nothing secret is in this file: the GitHub App's keys are in the data folder's secrets/ (readable by the server only).
`;

const trim = (u: string): string => u.replace(/\/+$/, '');
export const newSetupCode = (): string => {
  const c = Array.from({ length: 8 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
  return `${c.slice(0, 4)}-${c.slice(4)}`;
};
/** A code as typed (any case, spaces, no dash) → XXXX-XXXX. */
const normalizeCode = (s: string): string => { const c = s.toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : ''; };
/** An office id from its name: lowercase letters, digits and dashes. */
export function officeId(name: string): string {
  return name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'office';
}
const zones = (): string[] => { let z: string[] = []; try { z = Intl.supportedValuesOf('timeZone'); } catch { /* old runtime */ } return z.includes('UTC') ? z : ['UTC', ...z]; };
const validZone = (z: string): boolean => { try { new Intl.DateTimeFormat('en-US', { timeZone: z }); return !!z; } catch { return false; } };
const avatar = (u: string | null | undefined): string => !u ? '' : u.startsWith('https://') ? u + (u.includes('?') ? '&' : '?') + 's=72' : u.startsWith('data:image/') ? u : '';

export function createSetup(o: SetupOptions): Setup {
  const secrets = new FileSecrets(o.dataDir);
  const configPath = o.configPath || join(o.dataDir, 'office.yaml');
  const web = trim(o.githubWeb || GITHUB_WEB), api = trim(o.githubApi || GITHUB_API);
  const formTo = [originOf(web)].filter(Boolean);
  const limits = new WindowLimiter();
  const proxy: ProxyTrust = { trust_proxy: !!o.trustProxy, client_ip_header: o.clientIpHeader, proxy_hops: o.proxyHops };
  let st = secrets.readJson<State>('setup.json');
  if (!st || st.v !== 1 || typeof st.csrf_key !== 'string') st = { v: 1, code: '', csrf_key: random(), sessions: [] };
  const codeKey = (c: string): string => hmac(st!.csrf_key, 'code:' + c);
  // a new code at each start, and the sessions opened before end: the answers so far are kept. The old codes are
  // remembered (keyed hashes only), so that an old link says it is old instead of "not right"
  const earlier = [st.used, st.code ? codeKey(st.code) : '', ...(Array.isArray(st.old) ? st.old : [])].filter((h): h is string => typeof h === 'string' && !!h);
  st.old = [...new Set(earlier)].slice(0, 5);
  st.used = undefined;
  st.code = newSetupCode();
  st.sessions = [];
  let opened = false;
  /** the server's check of its public address asks /setup/ping?t=<this> (reach.ts), and counts as seen here */
  const ping = random(18);
  let pings = 0;
  const save = (): void => secrets.writeJson('setup.json', st);
  let finished = false;
  /** the browser that finished the setup (its session) and what its done page shows */
  let done: { session: string; base: string; people: number; agents: number } | null = null;
  let members: { at: number; list: GhUser[] } | null = null;
  const appRec = (): AppRecord | null => secrets.readJson<AppRecord>('github-app.json');
  const keepRec = (r: AppRecord): void => secrets.writeJson('github-app.json', r);
  /** Set up again with the app's keys kept: the GitHub step goes on from the kept app (connected, or to install). */
  const fromKept = (): void => {
    const kept = appRec();
    if (!kept?.account || st.github) return;
    st.github = { account: kept.account, account_type: kept.account_type === 'user' ? 'user' : 'org', ...(kept.account_id ? { account_id: kept.account_id } : {}), ...(kept.installation_id ? { installation_id: kept.installation_id } : {}) };
    if (kept.base) st.base = kept.base;
    log.info('setup: the kept GitHub App is used', { app: kept.slug, installed: !!kept.installation_id });
  };
  fromKept();
  save();

  const baseOf = (req: IncomingMessage): string => {
    if (o.publicUrl) return trim(o.publicUrl);
    const fwd = (k: string): string | null => (o.trustProxy && typeof req.headers[k] === 'string' ? String(req.headers[k]).split(',')[0].trim() : null);
    const proto = fwd('x-forwarded-proto') === 'https' ? 'https' : 'http';
    const host = fwd('x-forwarded-host') || req.headers.host || 'localhost';
    return `${proto}://${/^[A-Za-z0-9.\-[\]:]+$/.test(host) ? host : 'localhost'}`;
  };
  /** Where GitHub should come back to: the address the app was made for. */
  const ghBase = (req: IncomingMessage): string => st.base || baseOf(req);
  const hooks = (base: string): boolean => { try { return !!o.publicUrl && !isLoopbackHost(new URL(base).hostname); } catch { return false; } };

  const page = (res: ServerResponse, status: number, n: string, html: string): void => sendHtml(res, status, html, pageCsp(n, { formAction: formTo, img: ['https:'] }));
  const sessionCookie = (base: string): { name: string; path: string; secure: boolean } => hostCookie(base, 'ao_setup', '/setup');
  /** The setup cookie this browser sent ('' for none): one of a live session, or an old one (sessionOf says which). */
  const cookieOf = (req: IncomingMessage, base: string): string => cookies(req)[sessionCookie(base).name] || '';
  const sessionOf = (req: IncomingMessage, base: string): string | null => {
    const sid = cookies(req)[sessionCookie(base).name];
    if (!sid) return null;
    const h = sha256(sid), now = Date.now();
    let hit: string | null = null;
    for (const s of st.sessions) if (s.until > now && safeEqual(s.hash, h)) hit = s.hash;
    return hit;
  };
  const csrfOf = (session: string): string => hmac(st.csrf_key, 'csrf:' + session);
  // why the setup cannot go on in this browser, and what to do next (the code page shows it)
  const LOG = 'the server\'s log';
  const SAY = {
    wrong: `That code is not right. Check it against the newest setup link in ${LOG}: each start of the server prints a new one.`,
    old: `This setup link is from an earlier start of the server. Each start prints a new link and ends the old one. Open the newest "Open … to set up your office" line in ${LOG}. Your answers so far are kept.`,
    used: 'This setup link was used already, in another browser: the setup runs in one browser only. If that browser is yours, go on there. If not, restart the server: it prints a new link, and the setup in the other browser stops (its answers so far are kept).',
    ended: `The setup in this browser has ended: the server restarted (each start ends the open setup and prints a new link), or it was open for more than 12 hours. Your answers so far are kept. Open the newest setup link from ${LOG} to go on.`,
    none: `This browser has no setup open. Open the setup link from ${LOG} in this browser.`,
    back: `GitHub sent you back here, but the setup is not open in this browser. If you started it in another browser, go on there. To go on in this browser, open the newest setup link from ${LOG} here, then do the GitHub step again.`,
  };
  const step = (): Step => (!st.office ? 'office' : !st.github?.installation_id ? 'github' : !st.people ? 'people' : 'signin');

  // ---- page frame ----
  /** A note the page shows when the browser is not at base, the address GitHub sends people back to (checked in the
   * browser: behind a proxy the server may not see the address the browser uses). The setup's cookie belongs to the
   * address it was opened at, so coming back at another one would end in "no setup open". */
  const whereCheck = (base?: string): { html: string; script: string } => !base ? { html: '', script: '' } : {
    html: `<p class="note bad" id="where" hidden>This page is open at <b id="here"></b>, but GitHub sends you back to <b>${esc(base)}</b> after each step there, and the setup in this browser is open only at the address it was opened at. Open the setup link at ${esc(base)}. Or, if the team will use this page's address: set OFFICE_PUBLIC_URL to it (behind a proxy, OFFICE_TRUST_PROXY=1 too) and restart the server.</p>`,
    script: `const want = ${JSON.stringify(originOf(base)).replace(/</g, '\\u003c')};
if (location.origin !== want) { document.getElementById('here').textContent = location.origin; document.getElementById('where').hidden = false; }`,
  };
  const frame = (n: string, now: Step | 'done', body: string, script?: string, base?: string): string => {
    // reach: the first step not done yet (the steps before it are done and can be opened again)
    const at = now === 'done' ? STEPS.length : STEPS.indexOf(now), reach = now === 'done' ? STEPS.length : STEPS.indexOf(step());
    const chips = [...STEPS, 'done' as const].map((s, i) => {
      const cls = i === at ? 'now' : i < reach ? 'done' : '';
      const link = now !== 'done' && s !== 'done' && i <= reach && i !== at;
      return `<li class="${cls}">${link ? `<a href="/setup?step=${s}">${STEP_NAMES[s]}</a>` : STEP_NAMES[s]}</li>`;
    }).join('');
    const where = whereCheck(base);
    // a step's page keeps its step's own address in the history, whatever made it (a form sent, or GitHub's answer):
    // Back and reload then show the step again, instead of a browser's "Confirm Form Resubmission" or a form sent
    // again, and GitHub's one-time codes leave the address bar
    const stay = now === 'done' ? '' : `if (location.pathname + location.search !== '/setup?step=${now}') history.replaceState(null, '', '/setup?step=${now}');`;
    return shell({ nonce: n, title: `Set up your office · ${STEP_NAMES[now]}`, body: `<p class="brand">Agent Office · setup</p><ol class="steps">${chips}</ol>${where.html}${body}`, script: [where.script, stay, script].filter(Boolean).join('\n') || undefined });
  };
  /** A step that could not go on: what happened, then what to do next. again: Try again's link, or a form to send with
   * this session's token (what it tries again is kept here, never in the page). extra: more buttons (HTML made here). */
  const problem = (res: ServerResponse, status: number, now: Step, title: string, text: string, again: string | { post: string; session: string } = '/setup', extra = ''): void => {
    const n = nonce();
    const retry = typeof again === 'string' ? `<a class="button primary" href="${esc(again)}">Try again</a>`
      : `<form method="post" action="${esc(again.post)}"><input type="hidden" name="csrf" value="${esc(csrfOf(again.session))}"><button class="primary">Try again</button></form>`;
    page(res, status, n, frame(n, now, `<h1>${esc(title)}</h1><p class="note bad">${esc(text)}</p><div class="actions">${retry}${extra}</div>`));
  };
  /** Where the setup link is, on each way to deploy (the code page and the guide say the same). */
  const WHERE_LINK = `<details class="card help"><summary>Where is the setup link?</summary>
<p>In ${LOG}: a line that starts with <b>Open https://</b> and ends with <b>to set up your office</b>. Each start of the server prints a new one, so use the newest.</p>
<ul><li><b>Render</b>: the service's <b>Logs</b></li>
<li><b>Fly.io</b>: <code>fly logs --app &lt;your app&gt;</code></li>
<li><b>Railway</b>: the service, then its newest deployment, or <code>railway logs</code></li>
<li><b>Docker Compose</b>: <code>docker compose logs office</code></li></ul></details>`;
  const codePage = (res: ServerResponse, status: number, base: string, error?: string): void => {
    const n = nonce(), where = whereCheck(base);
    page(res, status, n, shell({ nonce: n, title: 'Set up your office', script: where.script, body: `<p class="brand">Agent Office · setup</p>${where.html}
<h1>Set up your office</h1>
<p class="lead">Open the setup link the server printed when it started, or type its code here.</p>
${error ? `<p class="note bad">${esc(error)}</p>` : ''}
<form method="post" action="/setup/code" class="card">
<label for="code">Setup code<span class="hint">Eight letters and digits, like ABCD-2345.</span></label>
<input type="text" id="code" name="code" class="code" autocomplete="off" autocapitalize="characters" spellcheck="false" required maxlength="20">
<p></p><button class="primary">Continue</button>
</form>
${WHERE_LINK}` }));
  };

  // ---- steps ----
  const officeStep = (res: ServerResponse, session: string, base: string, values?: State['office'], error?: string): void => {
    const n = nonce(), v = values || st.office;
    const days = new Set(v?.days || ['mon', 'tue', 'wed', 'thu', 'fri']);
    page(res, error ? 400 : 200, n, frame(n, 'office', `<h1>Your office</h1>
<p class="lead">Four short steps: name the office, connect GitHub, pick the people, sign in. Your team's work on GitHub then becomes a lively office.</p>
<p class="muted">You need a GitHub account that is an owner of your team's organization on GitHub (or your personal account, for an office of one).</p>
${error ? `<p class="note bad">${esc(error)}</p>` : ''}
<form method="post" action="/setup/office" class="card">
<input type="hidden" name="csrf" value="${esc(csrfOf(session))}">
<label>Office name<input type="text" name="name" required maxlength="60" dir="auto" value="${esc(v?.name || '')}" placeholder="Northwind Studio" autofocus></label>
<label>Time zone<span class="hint">Work hours and office days follow it.</span><input type="text" id="tz" name="timezone" list="zones" required value="${esc(v?.timezone || 'UTC')}" data-auto="${v?.timezone ? '0' : '1'}"></label>
<datalist id="zones">${zones().map((z) => `<option value="${esc(z)}">`).join('')}</datalist>
<fieldset><legend>Work hours</legend>
<div class="chips">${DAYS.map((d) => `<label><input type="checkbox" name="days" value="${d}"${days.has(d) ? ' checked' : ''}> ${DAY_NAMES[d]}</label>`).join('')}</div>
<div class="row"><label>From <input type="time" name="start" value="${esc(v?.start || '09:00')}" required></label><label>To <input type="time" name="end" value="${esc(v?.end || '18:00')}" required></label></div>
</fieldset>
<button class="primary">Next: connect GitHub</button>
</form>`, `const tz = document.getElementById('tz');
if (tz && tz.dataset.auto === '1') { try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; if (z) tz.value = z; } catch (e) {} }`, base));
  };

  /** The GitHub step. moved: the address the app was made for, when the setup is opened at another one (GitHub sends
   * people there). note: what a check found (shown above the step's buttons). */
  const githubStep = (res: ServerResponse, session: string, o: { base?: string; error?: string; note?: string; values?: { account: string; type: string }; moved?: string; status?: number } = {}): void => {
    const n = nonce(), rec = appRec(), g = st.github, { error, note, values, moved } = o;
    const csrf = `<input type="hidden" name="csrf" value="${esc(csrfOf(session))}">`;
    const reset = `<form method="post" action="/setup/github/reset">${csrf}<button class="link">${moved ? 'Start over: make a new app for this address' : 'Start over with another account'}</button></form>`;
    const elsewhere = moved ? `<p class="note bad">This app was made for <b>${esc(moved)}</b>, and GitHub sends people back there. Open the setup at that address, or start over to make a new app for this one.</p>` : '';
    const notes = `${error ? `<p class="note bad">${esc(error)}</p>` : ''}${note ? `<p class="note">${esc(note)}</p>` : ''}`;
    let body: string;
    if (rec && g?.installation_id) {
      body = `<h1>GitHub is connected</h1>
<p class="lead">The app <b>${esc(rec.name)}</b> is installed on <b>${esc(g.account)}</b>. To use another account, start over: the app stays on GitHub until you delete it there.</p>
${notes}${elsewhere}${moved ? '' : '<p><a class="button primary" href="/setup">Next: people</a></p>'}
${reset}`;
    } else if (rec && g) {
      const state = random();
      g.install_state = sha256(state);
      save();
      const link = esc(`${web}/apps/${encodeURIComponent(rec.slug)}/installations/new?state=${encodeURIComponent(state)}`);
      body = g.requested ? `<h1>Waiting for an owner</h1>
<p class="lead">GitHub sent your request to install <b>${esc(rec.name)}</b> to the owners of <b>${esc(g.account)}</b>, by email. When one of them approves it on GitHub, press Check again.</p>
${notes}${elsewhere}
<form method="post" action="/setup/github/check">${csrf}<button class="primary big">Check again</button></form>
<p class="muted">You can leave this page and come back to it in this browser. To ask an owner yourself, send them this: "Please approve the GitHub App ${esc(rec.name)} for ${esc(g.account)}. GitHub sent you an email about it."</p>
<div class="actions"><a class="button" href="${link}">Install on GitHub again</a></div>
${reset}` : `<h1>Install the app</h1>
<p class="lead">The app <b>${esc(rec.name)}</b> is made. Now install it on <b>${esc(g.account)}</b>: GitHub asks which repositories it may read. Pick <b>All repositories</b>, or only the ones your team works in (you can change this later on GitHub).</p>
${notes}${elsewhere}
<p><a class="button primary big" href="${link}">Install on GitHub</a></p>
<form method="post" action="/setup/github/check">${csrf}<button class="wide">I installed it already: check again</button></form>
${g.account_type === 'org' ? `<p class="muted">Not an owner of ${esc(g.account)}? Then GitHub's button says Request, and GitHub asks the owners by email. When one of them has approved it, press Check again.</p>` : ''}
${reset}`;
    } else {
      const type = values?.type || g?.account_type || 'org';
      body = `<h1>Connect GitHub</h1>
<p class="lead">The office reads your team's work on GitHub through its own <b>GitHub App</b>: an app on GitHub that you create here in a few clicks. It can read pull requests, reviews and issues. It never writes to GitHub.</p>
${notes}
<form method="post" action="/setup/github" class="card">
${csrf}
<fieldset><legend>Whose repositories?</legend><div class="chips">
<label><input type="radio" name="account_type" value="org"${type !== 'user' ? ' checked' : ''}> An organization</label>
<label><input type="radio" name="account_type" value="user"${type === 'user' ? ' checked' : ''}> My personal account</label></div>
<span class="hint">An organization is a team account on GitHub (github.com/<i>your-team</i>). On a personal account only you can sign in to the office.</span></fieldset>
<label>Organization or account name<span class="hint">As in github.com/<i>name</i>.</span><input type="text" name="account" required maxlength="39" pattern="[A-Za-z0-9][A-Za-z0-9\\-]*" value="${esc(values?.account || g?.account || '')}" placeholder="your-organization" autocapitalize="off" spellcheck="false"></label>
<p class="muted">To create an app for an organization you must be one of its owners on GitHub. Not an owner? Ask one to do this step with you.</p>
<button class="primary">Create the GitHub app</button>
<p class="muted">GitHub shows the new app first: press its green button. If GitHub says the name is taken (an app from an earlier try may have it), type another name there.</p>
</form>`;
    }
    page(res, o.status ?? (error ? 400 : 200), n, frame(n, 'github', body, undefined, o.base));
  };

  const loadMembers = async (): Promise<GhUser[]> => {
    if (members && Date.now() - members.at < 5 * 60_000) return members.list;
    const rec = appRec();
    if (!rec?.installation_id) throw new Error('The GitHub App is not installed yet.');
    const list = await new GithubApp(rec, keepRec).members(300);
    members = { at: Date.now(), list };
    return list;
  };

  const peopleStep = async (res: ServerResponse, session: string): Promise<void> => {
    let list: GhUser[];
    try { list = await loadMembers(); }
    catch (e) { log.warn('setup: members not read', { error: errMsg(e) }); return problem(res, 502, 'people', 'GitHub did not list the members', errMsg(e)); }
    const prev = st.people ? new Map(st.people.map((p) => [p.login.toLowerCase(), p])) : null;
    const rows: Array<Chosen & { checked: boolean }> = list.map((u, i) => {
      const p = prev?.get(u.login.toLowerCase());
      return { login: u.login, id: u.id, name: u.name || u.login, kind: p?.kind || (looksLikeBot(u) ? 'agent' : 'human'), cast: p?.cast || DEFAULT_CASTS[i % DEFAULT_CASTS.length].id, avatar_url: u.avatar_url, checked: prev ? !!p : true };
    });
    for (const p of st.people || []) if (!rows.some((r) => r.login.toLowerCase() === p.login.toLowerCase())) rows.push({ ...p, checked: true });
    const n = nonce(), acct = st.github?.account || '';
    const item = (r: (typeof rows)[number], i: number): string => {
      const img = avatar(r.avatar_url);
      const dot = `dot${i}`;
      return `<li><input type="checkbox" name="in" value="${esc(r.login)}"${r.checked ? ' checked' : ''} aria-label="Include ${esc(r.name)}">
${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}
<span class="who"><b>${nameHtml(r.name)}</b><span class="muted">@${esc(r.login)}</span></span>
<select name="kind:${esc(r.login)}" aria-label="${esc(r.name)} joins as"><option value="human"${r.kind === 'human' ? ' selected' : ''}>Person</option><option value="agent"${r.kind === 'agent' ? ' selected' : ''}>Agent</option></select>
<span><span class="dot c-${esc(r.cast.split(':')[1])}" id="${dot}"></span><select name="cast:${esc(r.login)}" data-dot="${dot}" aria-label="${esc(r.name)}'s character">${DEFAULT_CASTS.map((c) => `<option value="${c.id}"${c.id === r.cast ? ' selected' : ''}>${c.name}</option>`).join('')}</select></span></li>`;
    };
    page(res, 200, n, frame(n, 'people', `<h1>Who is in the office?</h1>
<p class="lead">${st.github?.account_type === 'user' ? 'Your account' : `The members of <b>${esc(acct)}</b>`}. Everyone is in: uncheck anyone who should not be. Bots can join as agents.</p>
${st.github?.account_type === 'user' ? '' : '<p class="muted">With everyone checked, people who join the organization later come in at their first sign-in. If you uncheck anyone, they do not: an admin adds them.</p>'}
<form method="post" action="/setup/people" class="card">
<input type="hidden" name="csrf" value="${esc(csrfOf(session))}">
<ul class="people">${rows.map(item).join('')}</ul>
<label>Bot accounts to add as agents<span class="hint">GitHub logins, separated by commas, such as review-bot or ci-helper[bot].</span><input type="text" name="bots" autocapitalize="off" spellcheck="false" maxlength="400"></label>
<button class="primary">Next: sign in</button>
</form>`, `for (const s of document.querySelectorAll('select[data-dot]')) s.addEventListener('change', () => { document.getElementById(s.dataset.dot).className = 'dot c-' + s.value.split(':')[1]; });`));
  };

  const signinStep = (res: ServerResponse, session: string): void => {
    const n = nonce(), off = st.office!, ppl = st.people || [];
    const agents = ppl.filter((p) => p.kind === 'agent').length;
    const days = off.days.map((d) => DAY_NAMES[d]).join(' ');
    page(res, 200, n, frame(n, 'signin', `<h1>Sign in to finish</h1>
<p class="lead">Sign in with GitHub as yourself. You become the office's first admin; you must be ${st.github?.account_type === 'user' ? `the account <b>${esc(st.github?.account || '')}</b>` : `a member of <b>${esc(st.github?.account || '')}</b>`}.</p>
<form method="post" action="/setup/signin" class="card"><input type="hidden" name="csrf" value="${esc(csrfOf(session))}"><button class="primary big">Sign in with GitHub</button></form>
<p class="muted">${nameHtml(off.name)} · ${esc(off.timezone)} · ${esc(days)} ${esc(off.start)}-${esc(off.end)} · GitHub ${esc(st.github?.account || '')} · ${ppl.length - agents} people${agents ? `, ${agents} agent${agents > 1 ? 's' : ''}` : ''}</p>`));
  };

  const donePage = (res: ServerResponse, base: string, people: number, agents: number): void => {
    const n = nonce(), join = `${base}/join`;
    let host = '';
    try { host = new URL(base).hostname; } catch { /* kept empty */ }
    const notes: string[] = [];
    if (!base.startsWith('https:') && !isLoopbackHost(host)) notes.push('The apps sign in over https only. Put the office behind https and set OFFICE_PUBLIC_URL to that address.');
    if (!hooks(base)) notes.push('GitHub cannot reach this address, so the office asks GitHub for news every 2 minutes instead of getting live events. With a public address (OFFICE_PUBLIC_URL) set before setup, live events work.');
    const runs = browserCanRun(base), web = runs && !!(o.play || o.world);   // browsers run the office on https or on this computer only
    page(res, 200, n, frame(n, 'done', `<h1>Your office is ready</h1>
<p class="lead">${st.office?.name ? nameHtml(st.office.name) : 'The office'} has ${people} ${people === 1 ? 'person' : 'people'}${agents ? ` and ${agents} agent${agents > 1 ? 's' : ''}` : ''}, and reads GitHub ${esc(st.github?.account || '')}.</p>
${notes.map((t) => `<p class="note">${esc(t)}</p>`).join('')}
<div class="card"><h2>Invite your team</h2><p class="muted">Send them this link. ${runs && o.world ? 'It opens the office in their browser.' : web ? 'It opens the office in their browser or in the app.' : 'It opens the office in the app, or helps them get it.'}</p>
<div class="copy"><input type="text" id="invite" readonly value="${esc(join)}"><button type="button" data-copy="invite">Copy</button></div></div>
${openButtons({ base, play: runs && o.play ? '/play/signin' : null, world: runs && o.world ? '/play/signin?go=world' : null, download: o.downloadUrl, app: 'Open the office in the app', downloadText: 'Download Agent Office' })}
<div class="card after"><h2>Next</h2><ul class="next">
<li><a href="/admin"><b>Admin page</b></a>: see who has joined, add an agent to the board, change the office's name and hours, and make someone else an admin.</li>
<li><a href="/join"><b>Invite page</b></a>: what your team sees when they open the link.</li>
<li><a href="/board"><b>Board</b></a>: questions and answers between the team and its agents.</li></ul>
<p class="muted">Keep the data folder safe: it holds the office and its GitHub App's keys. Setup is now locked; this page stays open for you.</p></div>`, COPY_SCRIPT));
  };

  // ---- actions ----
  const codeIn = (req: IncomingMessage, res: ServerResponse, given: string, base: string): void => {
    const ip = clientIp(req, proxy);
    if (limits.limited('code:' + rateKey(ip), 10) || limits.limited('code:all', 60)) return codePage(res, 429, base, 'Too many tries. Wait a minute and try again.');
    const code = normalizeCode(given), key = code ? codeKey(code) : '';
    if (!st.code || !safeEqual(code, st.code)) {
      // which code it is decides the message (each compared in constant time, as keyed hashes): this start's code used
      // already, a code from an earlier start, or a wrong one
      if (key && st.used && safeEqual(key, st.used)) {
        log.warn('setup: the setup code was used already (the setup runs in one browser; a restart prints a new link)', { from: ip });
        return codePage(res, 403, base, SAY.used);
      }
      if (key && (st.old || []).some((h) => safeEqual(key, h))) {
        log.warn('setup: a setup link from an earlier start was used (each start prints a new one)', { from: ip });
        return codePage(res, 403, base, SAY.old);
      }
      log.warn('setup: a wrong setup code was tried', { from: ip });
      return codePage(res, 403, base, st.code ? SAY.wrong : `${SAY.wrong} (This start's link was used already, in one browser.)`);
    }
    // the right code works once: this browser gets a session cookie, and the code leaves the address bar
    const sid = random(), c = sessionCookie(base);
    st.used = key;
    st.code = '';
    opened = true;
    st.sessions = [{ hash: sha256(sid), until: Date.now() + SESSION_MS }];
    save();
    setCookie(res, c.name, sid, { path: c.path, maxAge: SESSION_MS / 1000, secure: c.secure });
    log.info('setup: opened');
    redirect(res, '/setup', 303);
  };

  const postOffice = (res: ServerResponse, session: string, base: string, f: URLSearchParams): void => {
    const v = {
      // the name on one line (one-line.ts): a mark nobody sees in the field is taken out, never a reason to refuse it
      name: oneLineName(f.get('name') || ''), timezone: (f.get('timezone') || '').trim(),
      days: DAYS.filter((d) => f.getAll('days').includes(d)), start: f.get('start') || '', end: f.get('end') || '',
    };
    const error = !v.name || v.name.length > 60 ? 'Give the office a name (at most 60 characters).'
      : !validZone(v.timezone) ? `${v.timezone || 'That'} is not a time zone. Pick one from the list, such as Europe/Lisbon.`
        : !v.days.length ? 'Pick at least one work day.'
          : !TIME.test(v.start) || !TIME.test(v.end) || v.start >= v.end ? 'Work hours run from a start time to a later end time, such as 09:00 to 18:00.' : '';
    if (error) return officeStep(res, session, base, v, error);
    st.office = v;
    save();
    log.info('setup: office named');
    redirect(res, '/setup', 303);
  };

  const postGithub = async (req: IncomingMessage, res: ServerResponse, session: string, f: URLSearchParams): Promise<void> => {
    let account = (f.get('account') || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\/+$/, '');
    let type: 'org' | 'user' = f.get('account_type') === 'user' ? 'user' : 'org';
    const base = baseOf(req), again = (error: string, t = type): void => githubStep(res, session, { base, error, values: { account, type: t } });
    if (!ACCOUNT.test(account)) return again('That is not a GitHub account name: letters, digits and dashes, as in github.com/name.');
    if (appRec()) {
      // an app is made already (its keys were kept): go on with it; "start over" makes another
      fromKept();
      if (!st.github) st.github = { account, account_type: type };
      save();
      return redirect(res, '/setup?step=github', 303);
    }
    // what the name is on GitHub (its public API; no answer: GitHub's own pages say it later)
    const kind = await accountKind(api, account);
    if (kind?.kind === 'none') return again(`GitHub has no account named ${account}. Check the name: it is the part after github.com/ in your organization's address.`);
    if (kind && kind.kind !== type) {
      log.info('setup: the account is of the other kind', { account: kind.login, chose: type, is: kind.kind });
      return kind.kind === 'user'
        ? again(`${kind.login} is a personal account on GitHub, not an organization. To go on with it, press Create the GitHub app again: only ${kind.login} can then sign in to the office. For a team, type your organization's name instead.`, 'user')
        : again(`${kind.login} is an organization. It is picked now: press Create the GitHub app again. You must be one of its owners on GitHub.`, 'org');
    }
    if (kind) account = kind.login;
    const state = random();
    st.github = { account, account_type: type, manifest_state: sha256(state) };
    st.base = base;
    save();
    const manifest = JSON.stringify(appManifest({ account, accountType: type, base, officeName: st.office?.name || account, hooks: hooks(base), try: (st.made || 0) + 1 }));
    const n = nonce();
    // the form goes to GitHub by itself, but not when the browser comes back to this page (Back from GitHub): then the
    // page waits, so Back leads out of GitHub instead of into it again
    page(res, 200, n, frame(n, 'github', `<h1>Over to GitHub</h1>
<p class="lead">GitHub shows the new app's name and its read-only access. Press its green <b>Create GitHub App</b> button; you come back here by yourself.</p>
<form id="gh" method="post" action="${esc(manifestPostUrl(web, account, type, state))}">
<input type="hidden" name="manifest" value="${esc(manifest)}">
<button class="primary big">Continue on GitHub</button>
</form>
<p><a href="/setup?step=github">Back to the GitHub step</a></p>`, `const nav = performance.getEntriesByType('navigation')[0];
if (!nav || nav.type !== 'back_forward') document.getElementById('gh').submit();`));
  };

  /** GitHub's page with the account's apps (where an app is deleted). */
  const appsPage = (g: NonNullable<State['github']>): string => appsSettingsUrl(web, g.account, g.account_type);

  /** GitHub's one-time code for the new app, kept for Try again when it did not turn into the app's keys (never in a
   * page or an address), with the manifest state it answers (a GitHub step started again since makes it old). */
  let kept: { code: string; state: string } | null = null;
  /** GitHub's answer with the new app (url), or Try again after it (a form, with the code kept from that answer). */
  const created = async (res: ServerResponse, session: string, url: URL | null): Promise<void> => {
    const g = st.github, state = url?.searchParams.get('state') || '';
    if (!g?.manifest_state || !(url ? state && safeEqual(sha256(state), g.manifest_state) : kept?.state === g.manifest_state)) return problem(res, 400, 'github', 'That answer is not for this setup', 'GitHub sent back an answer this setup did not ask for (an old tab, or a GitHub step started again since). Start the GitHub step again.', '/setup?step=github');
    // GitHub made an app: a next one made by this setup gets a number in its name (app names are unique on GitHub)
    if (!st.made || g.manifest_state !== st.made_for) { st.made = (st.made || 0) + 1; st.made_for = g.manifest_state; save(); }
    const code = url ? url.searchParams.get('code') || '' : kept!.code;
    let rec: AppRecord;
    try { rec = await convertManifest(web, api, code); }
    catch (e) {
      const why = plainError(e, 'GitHub');
      log.warn('setup: GitHub made the app but did not hand over its keys', { error: why });
      kept = { code, state: g.manifest_state };
      return problem(res, 502, 'github', 'GitHub did not hand over the app', `GitHub made the app, but its keys did not reach this server: ${why} Try again first. If that fails too, delete the new app on GitHub (it is not used: GitHub's app list, the app, Advanced, Delete GitHub App), then start the GitHub step again.`,
        { post: '/setup/github/created', session }, `<a class="button" href="${esc(appsPage(g))}">GitHub's app list</a><a class="button" href="/setup?step=github">Start the GitHub step again</a>`);
    }
    kept = null;
    // a personal account's app is made on the account that is signed in to GitHub, whatever name was typed: the office
    // is for that account. GitHub's spelling of a name wins.
    if (rec.owner?.login && LOGIN.test(rec.owner.login) && rec.owner.login !== g.account) {
      if (g.account_type === 'user' || rec.owner.login.toLowerCase() === g.account.toLowerCase()) {
        if (g.account_type === 'user' && rec.owner.login.toLowerCase() !== g.account.toLowerCase()) log.info('setup: the app is on the account signed in to GitHub', { typed: g.account, account: rec.owner.login });
        g.account = rec.owner.login;
      }
    }
    rec.account = g.account;
    rec.account_type = g.account_type;
    // the address its callbacks point to: setting up again with the keys kept goes on from here
    if (st.base) rec.base = st.base;
    secrets.writeJson('github-app.json', rec);
    const install = random();
    g.manifest_state = undefined;
    g.install_state = sha256(install);
    save();
    log.info('setup: GitHub App made', { app: rec.slug, account: g.account });
    redirect(res, `${web}/apps/${encodeURIComponent(rec.slug)}/installations/new?state=${encodeURIComponent(install)}`, 303);
  };

  /** The app's installation, read with the app's own key (so it must be this app's), on the setup's account. */
  const takeInstallation = async (res: ServerResponse, id: number): Promise<void> => {
    const rec = appRec()!, g = st.github!;
    let inst: { id: number; account: { login: string; id: number } };
    try { inst = await new GithubApp(rec).installation(id); }
    catch (e) { const why = plainError(e, 'GitHub'); log.warn('setup: installation not read', { error: why }); return problem(res, 502, 'github', 'GitHub did not confirm the installation', `${why} Press Check again on the GitHub step.`, '/setup?step=github'); }
    if (inst.account.login.toLowerCase() !== g.account.toLowerCase()) return problem(res, 400, 'github', 'Installed somewhere else', `The app was installed on ${inst.account.login}, not ${g.account}. On GitHub's install page, pick ${g.account}. (To use ${inst.account.login} instead, start the GitHub step over with that name.)`, '/setup?step=github');
    rec.installation_id = inst.id;
    // the account's numeric id: fixed for its life (a personal account's office lets in only this id)
    if (Number.isSafeInteger(inst.account.id) && inst.account.id > 0) rec.account_id = g.account_id = inst.account.id;
    secrets.writeJson('github-app.json', rec);
    g.installation_id = inst.id;
    g.install_state = undefined;
    g.requested = undefined;
    save();
    members = null;
    log.info('setup: GitHub App installed', { installation: inst.id });
    redirect(res, '/setup', 303);
  };

  const installed = async (res: ServerResponse, url: URL, session: string, base: string): Promise<void> => {
    const rec = appRec(), g = st.github;
    if (!rec || !g) return problem(res, 400, 'github', 'No app yet', 'Make the GitHub app first.');
    const state = url.searchParams.get('state');
    // GitHub hands back the state of the install link; an install started on GitHub itself has none. Either way the
    // installation is read with the app's own key below, so it must be this app's.
    if (state !== null && !(g.install_state && safeEqual(sha256(state), g.install_state))) return problem(res, 400, 'github', 'That answer is not for this setup', 'It is for an older install link. Install the app from the GitHub step again.', '/setup?step=github');
    if (url.searchParams.get('setup_action') === 'request') {
      log.info('setup: the install waits for an owner of the organization', { account: g.account });
      g.requested = true;
      save();
      return githubStep(res, session, { base, status: 202 });
    }
    // GitHub documents only installation_id here (not setup_action): without one, nothing was installed yet
    const id = Number(url.searchParams.get('installation_id'));
    if (!Number.isSafeInteger(id) || id <= 0) {
      log.info('setup: GitHub sent the browser back without an installation', { account: g.account });
      return githubStep(res, session, { base, status: 200, error: `GitHub sent you back without an installation on ${g.account}. Press Install on GitHub. If GitHub's button said Request, an owner of ${g.account} must approve it first: then press Check again.` });
    }
    return takeInstallation(res, id);
  };

  /** "Check again": the app's installation on the account, found with the app's own key (after an owner approved it,
   * or when GitHub did not send the browser back). */
  const checkInstall = async (res: ServerResponse, session: string, base: string): Promise<void> => {
    const rec = appRec(), g = st.github;
    if (!rec || !g || g.installation_id) return redirect(res, '/setup', 303);
    let id: number | null;
    try { id = await new GithubApp({ ...rec, account: g.account, account_id: g.account_id }).findInstallation(); }
    catch (e) { const why = plainError(e, 'GitHub'); log.warn('setup: the installation check failed', { error: why }); return githubStep(res, session, { base, error: `GitHub did not answer the check: ${why}` }); }
    if (!id) {
      log.info('setup: checked: the app is not installed yet', { account: g.account });
      return githubStep(res, session, { base, status: 200, error: `The app is not installed on ${g.account} yet.${g.account_type === 'org' ? ' If you asked an owner, they approve it on GitHub (GitHub sent them an email about it).' : ' Press Install on GitHub.'}` });
    }
    return takeInstallation(res, id);
  };

  const postPeople = async (res: ServerResponse, f: URLSearchParams): Promise<void> => {
    let list: GhUser[];
    try { list = await loadMembers(); }
    catch (e) { return problem(res, 502, 'people', 'GitHub did not list the members', errMsg(e)); }
    const chosen = new Set(f.getAll('in').map((x) => x.toLowerCase()));
    const cast = (login: string, i: number): string => { const c = f.get('cast:' + login) || ''; return DEFAULT_CASTS.some((x) => x.id === c) ? c : DEFAULT_CASTS[i % DEFAULT_CASTS.length].id; };
    const out: Chosen[] = [];
    list.forEach((u, i) => {
      if (chosen.has(u.login.toLowerCase())) out.push({ login: u.login, id: u.id, name: u.name || u.login, kind: f.get('kind:' + u.login) === 'agent' ? 'agent' : 'human', cast: cast(u.login, i), avatar_url: u.avatar_url });
    });
    // someone unchecked: the page said they stay out, so nobody joins by signing in (an admin adds people)
    const left = list.filter((u) => !chosen.has(u.login.toLowerCase())).length;
    // bots added before (not members) stay while checked; new ones come from the text field
    for (const p of st.people || []) if (chosen.has(p.login.toLowerCase()) && !out.some((x) => x.login.toLowerCase() === p.login.toLowerCase())) out.push({ ...p, kind: f.get('kind:' + p.login) === 'human' ? 'human' : 'agent', cast: cast(p.login, out.length) });
    const bad: string[] = [];
    for (const b of (f.get('bots') || '').split(/[\s,]+/).map((x) => x.trim().replace(/^@/, '')).filter(Boolean).slice(0, 50)) {
      if (!LOGIN.test(b)) { bad.push(b); continue; }
      if (!out.some((x) => x.login.toLowerCase() === b.toLowerCase())) out.push({ login: b, name: b.replace(/\[bot\]$/, ''), kind: 'agent', cast: DEFAULT_CASTS[out.length % DEFAULT_CASTS.length].id, avatar_url: null });
    }
    if (bad.length) return problem(res, 400, 'people', 'Not GitHub logins', `${bad.slice(0, 5).join(', ')}: a login has letters, digits and dashes (a bot's ends in [bot]).`, '/setup?step=people');
    st.people = out;
    st.add_members = left === 0;
    save();
    log.info('setup: people chosen', { people: out.length, unchecked: left });
    redirect(res, '/setup', 303);
  };

  const postSignin = (req: IncomingMessage, res: ServerResponse): void => {
    const rec = appRec();
    if (!rec?.installation_id) return problem(res, 400, 'github', 'GitHub is not connected', 'Connect GitHub first.');
    const state = random();
    st.signin_state = sha256(state);
    save();
    redirect(res, new GithubApp(rec).authorizeUrl(`${ghBase(req)}/setup/github/signed-in`, state), 303);
  };

  const signedIn = async (req: IncomingMessage, res: ServerResponse, url: URL, session: string): Promise<void> => {
    const state = url.searchParams.get('state') || '';
    if (!st.signin_state || !state || !safeEqual(sha256(state), st.signin_state)) return problem(res, 400, 'signin', 'That sign-in is not for this setup', 'It is from an older tab, or was used already. Sign in again from this page.');
    st.signin_state = undefined;
    save();
    if (url.searchParams.get('error')) return problem(res, 400, 'signin', 'The sign-in was cancelled', 'GitHub says the sign-in was cancelled. Sign in with GitHub to finish: press Try again.');
    const rec = appRec();
    if (!rec?.installation_id || !st.office || !st.github) return problem(res, 400, 'signin', 'Setup is not complete', 'Finish the earlier steps first.');
    const gh = new GithubApp(rec);
    let user: GhUser;
    try {
      user = await gh.signedIn(url.searchParams.get('code') || '', `${ghBase(req)}/setup/github/signed-in`);
      if (!(await gh.isMember(user))) {
        log.warn('setup: the sign-in was refused: not a member', { login: user.login, account: st.github.account });
        const who = st.github.account_type === 'user' ? `${user.login} is not the account ${st.github.account}: only that account can sign in to this office.` : `${user.login} is not a member of ${st.github.account}.`;
        return problem(res, 403, 'signin', 'Not a member', `GitHub signed you in as ${user.login}. ${who} To use another GitHub account, sign out on github.com (or switch accounts there), then press Try again and sign in.`);
      }
    } catch (e) { const why = plainError(e, 'GitHub'); log.warn('setup: admin sign-in failed', { error: why }); return problem(res, 502, 'signin', 'GitHub did not confirm the sign-in', `${why} Press Try again to sign in again.`); }
    await finish(req, res, user, rec, session);
  };

  const finish = async (req: IncomingMessage, res: ServerResponse, admin: GhUser, rec: AppRecord, session: string): Promise<void> => {
    const base = o.publicUrl ? trim(o.publicUrl) : ghBase(req);
    const doc = officeDoc(st, admin, base, { api, downloadUrl: o.downloadUrl, hooks: hooks(base), webhookSecret: !!rec.webhook_secret, proxy });
    mkdirSync(dirname(configPath), { recursive: true });
    const tmp = `${configPath}.${random(6)}.tmp`;
    writeFileSync(tmp, HEADER + YAML.stringify(doc), { mode: 0o644 });
    try { loadConfig(tmp); }
    catch (e) { rmSync(tmp, { force: true }); log.error('setup: office.yaml did not pass its check', { error: errMsg(e) }); return problem(res, 500, 'signin', 'The office file did not pass its check', errMsg(e)); }
    renameSync(tmp, configPath);
    finished = true;
    secrets.remove('setup.json'); // the code ends here; /setup is locked from now on
    const ppl = doc.people as Array<{ kind: string }>;
    done = { session, base, people: ppl.filter((p) => p.kind === 'human').length, agents: ppl.filter((p) => p.kind === 'agent').length };
    log.info('setup: done', { office: (doc.office as { id: string }).id, people: ppl.length });
    try { await o.onDone(configPath); }
    catch (e) { log.error('setup: the office did not start', { error: errMsg(e) }); return problem(res, 500, 'signin', 'The office did not start', `office.yaml is written, but: ${errMsg(e)}. Restart the server.`); }
    // the done page at a clean address: GitHub's one-time code and state leave the address bar and the history, and a
    // reload shows the page again
    redirect(res, '/setup/done', 303);
  };
  /** The done page, for the browser that finished the setup (while its session lasts). False: not that browser. */
  const showDone = (req: IncomingMessage, res: ServerResponse): boolean => {
    if (!finished || !done || req.method !== 'GET' || new URL(req.url || '/', 'http://x').pathname !== '/setup/done') return false;
    if (sessionOf(req, baseOf(req)) !== done.session) return false;
    donePage(res, done.base, done.people, done.agents);
    return true;
  };

  // ---- routing ----
  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = new URL(req.url || '/', 'http://x');
    const path = url.pathname, method = req.method || 'GET';
    if (path === '/healthz' || path === '/health') return sendJson(res, 200, { ok: true, version: SERVER_VERSION, setup: !finished });
    // the server's check of its own public address (reach.ts): only this server knows the token
    if (path === '/setup/ping' && method === 'GET' && !finished) return safeEqual(url.searchParams.get('t') || '', ping) ? (pings++, sendJson(res, 200, { ok: true })) : sendJson(res, 404, { error: 'not found' });
    const n = nonce();
    if (finished && showDone(req, res)) return;
    if (finished) return page(res, 410, n, shell({ nonce: n, title: 'Set up', body: '<p class="brand">Agent Office</p><h1>This office is set up</h1><p class="lead">Setup is done and locked. Invite your team from the invite page; see who joined, add agents and change settings on the admin page.</p><div class="stack"><a class="button primary" href="/admin">Admin page</a><a class="button" href="/join">Invite page</a></div>' }));
    if (path === '/' && method === 'GET') {
      return page(res, 200, n, shell({ nonce: n, title: 'Setting up', body: '<p class="brand">Agent Office</p><h1>This office is being set up</h1><p class="lead">Open the setup link the server printed when it started.</p><p><a class="button" href="/setup">Set up</a></p>' }));
    }
    if (path !== '/setup' && !path.startsWith('/setup/')) return sendJson(res, 503, { error: 'This office is not set up yet. Open the setup link the server printed when it started.' });
    const base = baseOf(req);
    if (method === 'POST' && req.headers.origin !== undefined && req.headers.origin !== originOf(base)) {
      return problem(res, 403, step(), 'That form came from another site', 'Open the setup page and try again.');
    }
    const linkIn = path === '/setup' && method === 'GET' && url.searchParams.has('code'), typedIn = path === '/setup/code' && method === 'POST';
    // the link opened again in the browser that used it: its session goes on (the code works once, for this browser)
    if ((linkIn || typedIn) && sessionOf(req, base)) return redirect(res, '/setup', 303);
    if (linkIn) return codeIn(req, res, url.searchParams.get('code') || '', base);
    if (typedIn) { const f = await readForm(req, 4096); return codeIn(req, res, f.get('code') || '', base); }
    const session = sessionOf(req, base);
    if (!session) {
      // no open setup in this browser: say why (an ended one, GitHub's answer in another browser, none at all)
      const stale = !!cookieOf(req, base), fromGithub = method === 'GET' && /^\/setup\/github\/(created|installed|signed-in)$/.test(path);
      if (fromGithub) {
        // a few lines a minute at most: a flood of these must not push the setup link out of the log
        if (!limits.limited('log:back', 5)) log.warn('setup: GitHub sent a browser back, but it has no open setup (another browser, an ended setup, or another address)', { page: path, from: clientIp(req, proxy) });
        // an owner who approved the app for a teammate lands here too: the setup goes on in the teammate's browser
        const approved = path === '/setup/github/installed' && url.searchParams.get('setup_action') === 'install' ? ' If you approved the app for a teammate: thank you, it is installed. They go on with Check again on their setup page.' : '';
        return codePage(res, 403, base, (stale ? SAY.ended : SAY.back) + approved);
      }
      if (method === 'GET' && path === '/setup') return codePage(res, 200, base, stale ? SAY.ended : undefined);
      return codePage(res, 403, base, stale ? SAY.ended : SAY.none);
    }
    if (method === 'GET') {
      if (path === '/setup') {
        const asked = url.searchParams.get('step') as Step | null, now = step();
        const show = asked && STEPS.includes(asked) && STEPS.indexOf(asked) <= STEPS.indexOf(now) ? asked : now;
        if (show === 'office') return officeStep(res, session, base);
        // a kept app made for another address: GitHub would send the admin there, so the GitHub step says so first
        const moved = st.base && appRec() && st.base !== base ? st.base : undefined;
        if (show === 'github' || (moved && st.github)) return githubStep(res, session, { base, moved });
        if (show === 'people') return peopleStep(res, session);
        return signinStep(res, session);
      }
      if (path === '/setup/github/created') return created(res, session, url);
      if (path === '/setup/github/installed') return installed(res, url, session, base);
      if (path === '/setup/github/signed-in') return signedIn(req, res, url, session);
    }
    if (method === 'POST') {
      const f = await readForm(req);
      if (!safeEqual(f.get('csrf') || '', csrfOf(session))) return problem(res, 403, step(), 'This page is too old', 'Reload the setup page and try again.');
      if (path === '/setup/office') return postOffice(res, session, base, f);
      if (!st.office) return redirect(res, '/setup', 303);
      if (path === '/setup/github') return postGithub(req, res, session, f);
      if (path === '/setup/github/created') return created(res, session, null);
      if (path === '/setup/github/check') return checkInstall(res, session, base);
      if (path === '/setup/github/reset') {
        // the app stays on GitHub (only its keys here go): a next one gets a number in its name
        if (appRec()) st.made = Math.max(st.made || 0, 1);
        secrets.remove('github-app.json');
        st.github = undefined; st.people = undefined; st.add_members = undefined; st.signin_state = undefined; st.base = undefined;
        members = null;
        save();
        log.info('setup: GitHub step started over');
        return redirect(res, '/setup', 303);
      }
      if (path === '/setup/people') return postPeople(res, f);
      if (path === '/setup/signin') return postSignin(req, res);
    }
    return sendJson(res, 404, { error: 'not found' });
  };

  return {
    app: { handle, upgrade: (_req, socket) => { socket.destroy(); }, close: () => {} },
    get code() { return st.code; },
    get done() { return finished; },
    get opened() { return opened; },
    ping,
    get pings() { return pings; },
    configPath,
    withDonePage: (next) => ({
      handle: async (req, res) => { if (!showDone(req, res)) await next.handle(req, res); },
      upgrade: (req, socket, head) => next.upgrade(req, socket, head),
      close: () => next.close(),
    }),
  };
}

/** office.yaml from the setup's answers: schema-valid, with no secrets. */
export function officeDoc(st: State, admin: GhUser, base: string, o: { api: string; downloadUrl?: string; hooks: boolean; webhookSecret: boolean; proxy?: ProxyTrust }): Record<string, unknown> {
  const off = st.office!, gh = st.github!, officeName = oneLineName(off.name) || 'Office';
  const list = [...(st.people || [])];
  // the admin is the account that just signed in: matched by its id, else by its login
  const isAdmin = (p: Chosen): boolean => (p.id ? p.id === admin.id : p.login.toLowerCase() === admin.login.toLowerCase());
  if (!list.some(isAdmin)) list.unshift({ login: admin.login, id: admin.id, name: admin.name || admin.login, kind: 'human', cast: DEFAULT_CASTS[list.length % DEFAULT_CASTS.length].id });
  const taken = new Set<string>();
  let adminId = '';
  const people = list.map((p) => {
    const id = personId(p.login, taken);
    const me = isAdmin(p);
    if (me) adminId = id;
    // github_id: the account's numeric id, which a rename does not change (sign-in finds people by it)
    const ghid = me ? admin.id : p.id;
    // GitHub's name on one line (one-line.ts), as office.yaml's schema has it
    return { id, kind: me ? 'human' : p.kind, name: oneLineName(p.name) || p.login, avatar: { cast: p.cast }, identities: { github: me ? admin.login : p.login, ...(ghid ? { github_id: String(ghid) } : {}) } };
  });
  return {
    office: {
      id: officeId(officeName), name: officeName, timezone: off.timezone, work_hours: { days: off.days, start: off.start, end: off.end },
      layout: { ref: 'default:studio', floors: ['ground'] },
    },
    people,
    sources: [{
      id: 'github', type: 'github',
      // live events come through the app's webhook when GitHub can reach the office; polling stays the fallback
      poll_seconds: o.hooks && o.webhookSecret ? 600 : 120,
      options: { app: true, org: gh.account, ...(o.api !== GITHUB_API ? { api_url: o.api } : {}) },
    }],
    auth: { type: 'github', github: { account: gh.account, account_type: gh.account_type, ...(gh.account_id ? { account_id: gh.account_id } : {}), ...(st.add_members === false ? { add_members: false } : {}) } },
    admins: [adminId],
    // behind the proxy setup ran behind, the office keeps trusting it (else every visitor counts as the proxy's address),
    // and keeps finding the caller's address where that proxy puts it
    server: {
      public_url: base,
      ...(o.proxy?.trust_proxy ? { trust_proxy: true, ...(o.proxy.client_ip_header ? { client_ip_header: o.proxy.client_ip_header } : {}), ...(o.proxy.proxy_hops ? { proxy_hops: o.proxy.proxy_hops } : {}) } : {}),
      ...(o.downloadUrl ? { download_url: o.downloadUrl } : {}),
    },
  };
}
