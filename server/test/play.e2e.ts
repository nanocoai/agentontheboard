// The office in a browser, end to end: headless Chrome (test/chrome.ts) opens the invite page of a made-up office
// (GitHub is the stand-in, test/fake-github.ts), clicks "Open in your browser", signs in, and is in the 3D office:
// the canvas draws, the live socket is connected, and the board panel lists the thread that waits on this person.
// Until the office is drawn the page's loading screen stays, and names the office before the app makes it.
// No CSP violation on the way, and no token in an address. Then a sign-out from the page: the app shows its own
// "sign in again" screen, and /play signs in again. Last, the office out of reach while the app starts: the app says
// so and offers Try again, which opens the office once it answers. And in a padel club, a proof with a phone's photo:
// the app's "Add a photo" opens the browser's own chooser, and the photo arrives small, upright and without EXIF (the
// page's part in detail: photo-page.test.ts). Not in `pnpm test` (it takes a minute or more):
//   node --test test/play.e2e.ts
// It needs the app's web build (client/tools/web.mjs exports it to client/build/web; PLAY_DIR names another folder)
// and Chrome (CHROME_PATH names it). Where either is missing it is skipped, except on GitHub's runners, where it
// must run. PLAY_SOFTWARE=1 draws with Chrome's software renderer (a runner without a GPU; Linux uses it anyway).
// PLAY_SHOTS=<folder> also saves the pictures: the invite page, the office in the browser, its board panel, the app
// after a sign-out, /play's page to sign in from, the app when the office is out of reach, and the club's proof panel
// with its photo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dc from 'node:diagnostics_channel';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { IncomingMessage } from 'node:http';
import { inflateSync } from 'node:zlib';
import { findChrome, launch, type Tab } from './chrome.ts';
import { darkroom } from './darkroom.ts';
import { appOffice, type Kit } from './onboarding-kit.ts';
import { ROOT } from './helpers.ts';
import { metadataIn } from './photo-fixtures.ts';
import { photoInfo } from '../src/activity/image.ts';
import { loadPlay } from '../src/play.ts';
import { AgentTokens } from '../src/board/tokens.ts';

const DIR = resolve(process.env.PLAY_DIR || join(ROOT, '..', 'client', 'build', 'web'));
const SHOTS = process.env.PLAY_SHOTS ? resolve(process.env.PLAY_SHOTS) : '';
const SOFTWARE = process.env.PLAY_SOFTWARE === '1' || process.platform === 'linux';
const program = findChrome();
const ci = process.env.GITHUB_ACTIONS === 'true';
const missing = !program ? 'Chrome is not installed here (CHROME_PATH names it)' : !existsSync(join(DIR, 'index.html')) ? `no web build in ${DIR} (node client/tools/web.mjs --no-serve)` : '';
// a smaller window with the software renderer (a frame there takes seconds)
const SIZE = SOFTWARE ? { width: 960, height: 600 } : { width: 1440, height: 900 };
const ARGS = [`--window-size=${SIZE.width},${SIZE.height}`, '--hide-scrollbars', '--mute-audio', '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', ...(SOFTWARE ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])];
const OFFICE_MS = Number(process.env.PLAY_OFFICE_S || (SOFTWARE ? 420 : 120)) * 1000;
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Every address a server of this test was asked for, and its port (no token may be in one of the office's). */
const asked: Array<{ port: number; url: string }> = [];
const onRequest = (m: unknown): void => {
  const q = (m as { request: IncomingMessage }).request;
  asked.push({ port: Number(q.socket.localPort), url: String(q.url) });
};

/** A PNG's pixels (8-bit RGB or RGBA, as Chrome's screenshots are): enough to tell a drawn picture from a blank one. */
function pixels(png: Buffer): { width: number; height: number; at(x: number, y: number): [number, number, number] } {
  let pos = 8, width = 0, height = 0, type = 0;
  const idat: Buffer[] = [];
  while (pos < png.length) {
    const len = png.readUInt32BE(pos), kind = png.toString('latin1', pos + 4, pos + 8), data = png.subarray(pos + 8, pos + 8 + len);
    if (kind === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); type = data[9]; assert.equal(data[8], 8, 'an 8-bit PNG'); }
    if (kind === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3, stride = width * bpp, raw = inflateSync(Buffer.concat(idat)), out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0, b = y > 0 ? out[(y - 1) * stride + x] : 0, c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0;
      out[y * stride + x] = (row[x] + pred) & 255;
    }
  }
  return { width, height, at: (x, y) => { const i = y * stride + x * bpp; return [out[i], out[i + 1], out[i + 2]]; } };
}

/** How much a picture holds: the colours of a grid of points (to 4 bits a channel), and the share of points that are
 * not the most common colour. A blank or one-colour canvas has one colour and a share near 0. */
function variety(png: Buffer): { colours: number; share: number } {
  const p = pixels(png), seen = new Map<number, number>();
  let n = 0;
  for (let y = 4; y < p.height; y += 8) for (let x = 4; x < p.width; x += 8) {
    const [r, g, b] = p.at(x, y), k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    seen.set(k, (seen.get(k) || 0) + 1);
    n++;
  }
  return { colours: seen.size, share: 1 - Math.max(...seen.values()) / n };
}

async function shot(tab: Tab, name?: string): Promise<Buffer> {
  const png = Buffer.from((await tab.cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64');
  if (name && SHOTS) { mkdirSync(SHOTS, { recursive: true }); writeFileSync(join(SHOTS, name), png); }
  return png;
}

/** A key press on the app's canvas: a letter, Enter or Escape. */
async function press(tab: Tab, key: string): Promise<void> {
  const named = key.length > 1;
  const code = named ? key : `Key${key.toUpperCase()}`, vk = named ? { Enter: 13, Escape: 27 }[key]! : key.toUpperCase().charCodeAt(0), text = key === 'Enter' ? '\r' : named ? '' : key;
  await tab.eval('document.getElementById("canvas").focus()');
  await tab.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, text });
  await sleep(80);
  await tab.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
}

/** A press of the mouse on the app's canvas, as a person's: at a place in the page's points. Its two halves go out
 *  together. Sent only once the first is answered, the second waits for a whole frame of the app, which takes seconds
 *  with the software renderer; and Chrome opens a file chooser only in the 5 s after a press begins, else it stays shut
 *  without a word. (A person's halves are a tenth of a second apart, and a finger's 5 s begin as it lifts.) */
async function tap(tab: Tab, x: number, y: number): Promise<void> {
  await tab.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await Promise.all(['mousePressed', 'mouseReleased'].map((type) => tab.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })));
}

/** The buttons and rows down the canvas at `x`, once `ok` (an expression over their list `at`) says they are there and
 *  they have stopped moving: the middles of the stretches where the mouse turns into a hand (the app sets the page's
 *  cursor). It all runs in the page, one look a frame, since a frame takes seconds with the software renderer. Godot
 *  keeps mouse moves for its next frame, or until a key or a button, so each move comes with a key that does nothing. */
async function settled(tab: Tab, x: number, ok: string, what: string): Promise<number[]> {
  await tab.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: 1 }); // the mouse is over the canvas
  const found = await tab.eval<{ at: number[]; settled: boolean }>(`(async () => {
    const canvas = document.getElementById('canvas'), start = performance.now();
    const hands = () => {
      const at = [];
      for (let y = 0, from = -1; y <= innerHeight; y += 2) {
        canvas.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: ${x}, clientY: y }));
        canvas.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'Shift', code: 'ShiftLeft' }));
        const hand = y < innerHeight && canvas.style.cursor === 'pointer';
        if (hand && from < 0) from = y;
        if (!hand && from >= 0) { at.push((from + y) / 2); from = -1; }
      }
      return at;
    };
    for (let was = ''; ;) {
      const at = hands(), look = performance.now();
      if ((${ok}) && was === String(at)) return { at, settled: true };
      if (look - start > ${OFFICE_MS}) return { at, settled: false };
      was = String(at);
      do await new Promise((next) => requestAnimationFrame(() => setTimeout(next))); while (performance.now() - look < 250);
    }
  })()`);
  if (!found.settled) { await shot(tab, 'missed.png'); throw new Error(`waited ${OFFICE_MS / 1000} s for ${what}: ${found.at.join(', ') || 'nothing to press'} at x = ${x}`); }
  return found.at;
}

/** Where a test photo's corners (red, green, blue, yellow: darkroom.ts) are in a picture of the page, from its top
 *  left: RGBY when the photo stands upright, '' when it is not there. */
function cornersIn(png: Buffer): string {
  const p = pixels(png), seen = new Map<string, { n: number; x: number; y: number }>();
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) {
    const c = p.at(x, y), bits = c.map((v) => (v > 190 ? '1' : v < 80 ? '0' : '?')).join('');
    const k = { '100': 'R', '010': 'G', '001': 'B', '110': 'Y' }[bits];
    if (!k) continue;
    const o = seen.get(k) || { n: 0, x: 0, y: 0 };
    seen.set(k, { n: o.n + 1, x: o.x + x, y: o.y + y });
  }
  const at = [...seen].filter(([, o]) => o.n >= 40).map(([k, o]) => ({ k, x: o.x / o.n, y: o.y / o.n })).sort((a, b) => a.y - b.y);
  return at.length < 4 ? '' : [...at.slice(0, 2).sort((a, b) => a.x - b.x), ...at.slice(2).sort((a, b) => a.x - b.x)].map((o) => o.k).join('');
}

const state = 'document.documentElement.dataset.agentOffice';

/** Has the app's pages write down what their loading screen says as it changes: "[page] <state> | <what it says>", or
 *  "[page] <state> | the app" once it is gone. */
const watchPage = (tab: Tab): Promise<unknown> => tab.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `
  if (location.pathname.startsWith('/play/')) addEventListener('DOMContentLoaded', () => {
    let was = '';
    const look = () => {
      const [over, name, line] = ['loading', 'name', 'status'].map((id) => document.getElementById(id));
      const now = '[page] ' + ${state} + ' | ' + (over.hidden || over.classList.contains('gone') ? 'the app' : name.textContent + ': ' + line.textContent);
      if (now !== was) console.log(was = now);
    };
    new MutationObserver(look).observe(document.documentElement, { attributes: true, childList: true, characterData: true, subtree: true });
    look();
  });` });
/** What a page said from line `from` of its console on (watchPage), without the download's progress. */
const pageSaid = (tab: Tab, from = 0): string[] => tab.logs.slice(from).filter((l) => /^\[page\] (?!loading)/.test(l)).map((l) => l.slice(7));
/** What it says while the app makes the world: `kind` (office, club). */
const getsReady = (kind: string): string => `opening | Test Office: Getting the ${kind} ready. The first time can take a minute.`;

/** Waits for a line of the app's console (from line `from` on); the error has the app's last lines. */
async function logged(tab: Tab, line: RegExp, what: string, ms: number, from = 0): Promise<void> {
  const end = Date.now() + ms;
  while (!tab.logs.slice(from).some((l) => line.test(l))) {
    if (Date.now() > end) throw new Error(`waited ${ms / 1000} s for ${what}; the app said: ${tab.logs.slice(-12).join(' / ')}; problems: ${tab.problems.join(' / ') || 'none'}`);
    await sleep(250);
  }
}
const healthz = async (k: Kit): Promise<{ sockets: number }> => (await (await fetch(`${k.base}/healthz`)).json()) as { sockets: number };

test('the office in a browser: invite page, Open in your browser, sign in, the office and its board', { skip: !ci && missing ? missing : false, timeout: 15 * 60_000 }, async () => {
  assert.ok(!missing, missing);
  const build = loadPlay(DIR);
  assert.ok(build, `the web build in ${DIR} loads`);
  const k = await appOffice({
    play: build,
    people: [
      { id: 'ada-park', kind: 'human', name: 'Ada Park', avatar: { cast: 'default:bot-mint' }, identities: { github: 'ada-park', github_id: '101' } },
      { id: 'ben-ito', kind: 'human', name: 'Ben Ito', avatar: { cast: 'default:bot-coral' }, identities: { github: 'ben-ito', github_id: '102' } },
      { id: 'cy-moss', kind: 'human', name: 'Cy Moss', avatar: { cast: 'default:bot-sky' }, identities: { github: 'cy-moss', github_id: '103' } },
      { id: 'dee-rao', kind: 'human', name: 'Dee Rao', avatar: { cast: 'default:bot-gold' }, identities: { github: 'dee-rao', github_id: '104' } },
    ],
    // a made-up page for the apps, so the invite page shows its download button too
    server: { download_url: 'https://example.com/apps' },
  });
  const chrome = await launch(program!, { args: ARGS });
  dc.subscribe('http.server.request.start', onRequest);
  const t0 = Date.now(), at = (): string => `${((Date.now() - t0) / 1000).toFixed(1)} s`;
  try {
    // a thread from Ben's agent that waits on Ada (the board panel lists it)
    const relay = new AgentTokens(k.office()).add('Relay', 'ben-ito', 'ben-ito') as { token: string };
    const posted = await fetch(`${k.base}/v0/board/threads`, {
      method: 'POST', headers: { authorization: `Bearer ${relay.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Can you review the launch checklist?', body: 'Two items are still open.', ask: ['ada-park'] }),
    });
    assert.equal(posted.status, 201, await posted.clone().text());

    const tab = await chrome.tab();
    await tab.cdp('Emulation.setDeviceMetricsOverride', { ...SIZE, deviceScaleFactor: 1, mobile: false });
    await watchPage(tab);
    await tab.goto(`${k.base}/join`);
    assert.equal(await tab.eval('matchMedia("(pointer: coarse)").matches'), false, 'a computer\'s browser');
    assert.equal(await tab.eval('getComputedStyle(document.querySelector(".on-computer")).display'), 'block', 'the computer\'s buttons show');
    assert.equal(await tab.eval('getComputedStyle(document.querySelector(".on-phone")).display'), 'none', 'the phone\'s do not');
    assert.deepEqual(await tab.eval('[...document.querySelectorAll(".on-computer a")].map((a) => a.textContent)'),
      ['Open in your browser', 'Open in the app', 'Download the app'], 'the browser first, then the app and its download');
    await shot(tab, 'join-open-in-browser.png');

    // Open in your browser → sign in (GitHub, a stand-in, signs Ada in) → the app's page
    await tab.click('.on-computer a[href="/play/signin"]');
    await tab.until('/^\\/play\\/[a-f0-9]{16}\\/$/.test(location.pathname)', 'the app\'s page after the sign-in', 30_000);
    process.stdout.write(`# play e2e: signed in, the app's page at ${at()}\n`);
    // the app's own line once the floors are in and drawn (its people may come in first)
    await logged(tab, /\[bench\] office ready/, 'the office ready', OFFICE_MS);
    process.stdout.write(`# play e2e: the office at ${at()}\n`);
    // the page's loading screen: from the start to the office's first frame, with the office's name before it was made
    await tab.until('document.getElementById("loading").hidden', 'the loading screen to go', OFFICE_MS);
    const said = pageSaid(tab);
    process.stdout.write(`# play e2e: the page said: ${said.join(' / ')}\n`);
    assert.ok(said.includes(getsReady('office')), 'it names the office and the wait');
    assert.deepEqual(said.filter((l) => l.startsWith('connect') || (l.endsWith('| the app') && !/^(office|people) /.test(l))), [], 'nothing unfinished shows before the office');
    // the live socket: the app's token from /play/token, then the hello
    const live = Date.now() + 30_000;
    while ((await healthz(k)).sockets < 1 && Date.now() < live) await sleep(250);
    assert.ok((await healthz(k)).sockets >= 1, 'the live socket is connected');
    // the canvas draws the office (after the camera's fly-in and the office's title)
    await sleep(7000);
    const v = variety(await shot(tab, 'office-in-browser.png'));
    assert.ok(v.colours >= 24 && v.share >= 0.2, `the canvas draws the office (${v.colours} colours, ${(v.share * 100).toFixed(0)} % not the commonest)`);
    // the board panel (key O) lists the thread that waits on Ada
    await press(tab, 'o');
    await logged(tab, /\[board\] \w+: [1-9]\d* threads/, 'the board panel listing the thread', OFFICE_MS);
    process.stdout.write(`# play e2e: the board panel at ${at()}\n`);
    await sleep(2500);
    await shot(tab, 'office-board-panel.png');
    // the page's policies held, and no token went into an address
    const policy = tab.problems.filter((p) => /Content Security Policy|Refused to/i.test(p));
    assert.deepEqual(policy, [], 'no CSP violation');
    const office = asked.filter((a) => a.port === Number(new URL(k.base).port)).map((a) => a.url);
    assert.ok(!office.some((u) => /eyJ[\w-]+\.eyJ|access_token|refresh_token/.test(u)), 'no token in an address');
    assert.ok(office.includes('/play/token'), 'the app asked /play/token');
    assert.ok(!(await tab.eval<string>('location.href')).includes('token'), 'none in the page\'s address');

    // signed out (here as from another tab): the socket ends, and the app offers to sign in again
    assert.equal(await tab.eval('fetch("/play/signout", { method: "POST", headers: { "X-Agent-Office": "play" } }).then((r) => r.status)'), 200);
    // with the software renderer a frame can take seconds on a slow runner: as long as an office may take
    await tab.until(`${state} === 'connect'`, 'the app\'s sign-in screen after the sign-out', OFFICE_MS);
    assert.equal((await healthz(k)).sockets, 0, 'no live socket left');
    await sleep(1500);
    await shot(tab, 'office-signed-out.png');
    // and /play signs in again, back to the office
    await tab.goto(`${k.base}/play`);
    assert.match(await tab.eval<string>('document.body.innerText'), /Sign in with GitHub/);
    await shot(tab, 'play-sign-in.png');
    await tab.click('a[href="/play/signin"]');
    await tab.until('/^\\/play\\/[a-f0-9]{16}\\/$/.test(location.pathname)', 'the app\'s page after signing in again', 30_000);
    const before = tab.logs.length;
    await logged(tab, /\[bench\] office ready/, 'the office again', OFFICE_MS, before);
    process.stdout.write(`# play e2e: signed in again at ${at()}\n`);

    // the office out of reach as the app starts (no answer to its token request): a plain message and Try again (the
    // office's name in it isolated, FSI before and PDI after: WorldWords.name_in)
    await tab.cdp('Network.enable');
    await tab.cdp('Network.setBlockedURLs', { urls: ['*/play/token'] });
    const reload = tab.logs.length;
    await tab.goto(await tab.eval<string>('location.href'));
    await logged(tab, /\[connect\] Cannot reach \u2068Test Office\u2069\. Check the connection, then try again\. \(Try again\)/, 'the app\'s message when the office is out of reach', OFFICE_MS, reload);
    await tab.until(`${state} === 'connect' && document.getElementById('loading').hidden`, 'the loading screen to make way for the message', OFFICE_MS);
    await sleep(1000);
    await shot(tab, 'office-out-of-reach.png');
    const again = tab.logs.length;
    // it answers again: Try again (it has the keyboard's focus) opens the office
    await tab.cdp('Network.setBlockedURLs', { urls: [] });
    await press(tab, 'Enter');
    await logged(tab, /\[bench\] office ready/, 'the office after Try again', OFFICE_MS, reload);
    process.stdout.write(`# play e2e: the office after Try again at ${at()}\n`);
    assert.ok(pageSaid(tab, again).includes(getsReady('office')), 'the loading screen is back while the office comes');
    const unexpected = tab.problems.filter((p) => !/favicon|ERR_ABORTED|net::ERR_CONNECTION/i.test(p));
    assert.deepEqual(unexpected.filter((p) => /Content Security Policy|Refused to|exception/i.test(p)), [], 'no policy refusal or exception');
  } finally {
    dc.unsubscribe('http.server.request.start', onRequest);
    await chrome.close();
    await k.close();
  }
});

test('a proof in a club, from the app in a browser: "Add a photo" opens the browser\'s chooser, and a phone\'s photo arrives small, upright and without EXIF', { skip: !ci && missing ? missing : false, timeout: 15 * 60_000 }, async () => {
  assert.ok(!missing, missing);
  const k = await appOffice({ play: loadPlay(DIR)!, office: { theme: 'padel' } }), dir = mkdtempSync(join(tmpdir(), 'office-photo-'));
  const chrome = await launch(program!, { args: ARGS });
  dc.subscribe('http.server.request.start', onRequest);
  const t0 = Date.now(), at = (): string => `${((Date.now() - t0) / 1000).toFixed(1)} s`;
  try {
    // a phone's photo: 12 megapixels, stored on its side with EXIF that says so
    let room = await darkroom(chrome);
    const photo = await room.make({ w: 3024, h: 4032, held: 6, noise: 60, quality: 0.92 });
    writeFileSync(join(dir, 'photo.jpg'), photo);
    await room.close();
    // what arrives at the world, before it keeps its own copy
    const { runtime } = k.office(), work = runtime.photoWork, arrived: Buffer[] = [];
    runtime.photoWork = (p, l) => { arrived.push(Buffer.from(p)); return work(p, l); };

    const tab = await chrome.tab();
    await tab.cdp('Emulation.setDeviceMetricsOverride', { ...SIZE, deviceScaleFactor: 1, mobile: false });
    await watchPage(tab);
    await tab.goto(`${k.base}/play/signin`);
    await tab.until('/^\\/play\\/[a-f0-9]{16}\\/$/.test(location.pathname)', 'the app\'s page after the sign-in', 30_000);
    await logged(tab, /\[bench\] office ready/, 'the club ready', OFFICE_MS);
    process.stdout.write(`# play e2e: the club at ${at()}\n`);
    assert.ok(pageSaid(tab).includes(getsReady('club')), `a club's own words on the loading screen (${pageSaid(tab).join(' / ')})`);
    await sleep(5000);   // the camera's fly-in

    // the menu (key M), then its row "Post proof": where it opens, the app asks the board who checks photos. Places are
    // in the app's own points: its panels are made for a window of 1,600 and drawn to the window's scale (layout.gd)
    const pt = SIZE.width / 1600, menu = 1322 * pt, middle = 800 * pt, right = 1033 * pt;
    const port = Number(new URL(k.base).port), checks = (): number => asked.filter((a) => a.port === port && a.url === '/v0/board').length;
    const open = async (): Promise<number[]> => { await press(tab, 'm'); return settled(tab, menu, 'at.length >= 8', 'the menu\'s rows'); };
    const before = checks();
    let rows = await open();
    await shot(tab, 'proof-menu.png');
    for (const i of [6, 5]) {   // Language, Waiting, Board, optional What's new, Leaderboard, My activity, then Add activity
      await tap(tab, menu, rows[i]);
      for (const end = Date.now() + (SOFTWARE ? 90_000 : 3000); checks() === before && Date.now() < end;) await sleep(100);
      if (checks() > before) break;
      await press(tab, 'Escape');
      rows = await open();
    }
    assert.ok(checks() > before, 'the menu\'s "Post proof" opens the panel');
    process.stdout.write(`# play e2e: "Post proof" at ${at()}\n`);
    // "Add a photo": the first thing to press in the panel's middle. That Chrome refused a chooser is only a line in its
    // log: a press that opened none is said here with that line, and made again, as a person would
    await tab.cdp('Page.setInterceptFileChooserDialog', { enabled: true });
    let chooser: { backendNodeId: number; mode: string } | null = null, presses = 0;
    while (!chooser) {
      const add = (await settled(tab, middle, 'at.length > 0', 'the panel\'s buttons'))[0];
      await shot(tab, presses ? 'proof-no-chooser.png' : 'proof-no-photo.png');
      const warned = `Chrome warned: ${tab.warnings.slice(-6).join(' / ') || 'of nothing'}`;
      if (presses === 4) throw new Error(`no chooser after ${presses} presses; ${warned}; the app said: ${tab.logs.slice(-12).join(' / ')}; problems: ${tab.problems.join(' / ') || 'none'}`);
      if (presses) process.stdout.write(`# play e2e: no chooser after press ${presses}, at ${at()}; ${warned}\n`);
      const opened = tab.next('Page.fileChooserOpened', SOFTWARE ? 60_000 : 10_000).catch(() => null);
      await tap(tab, middle, add);
      presses++;
      chooser = await opened;
    }
    const { backendNodeId, mode } = chooser;
    assert.equal(mode, 'selectSingle');
    process.stdout.write(`# play e2e: the browser's chooser at ${at()}, after ${presses} ${presses === 1 ? 'press' : 'presses'}\n`);
    await tab.cdp('DOM.setFileInputFiles', { files: [join(dir, 'photo.jpg')], backendNodeId });
    // the photo shows in the panel, upright
    let corners = '';
    for (const end = Date.now() + OFFICE_MS; !corners; await sleep(200)) {
      assert.ok(Date.now() < end, 'the photo shows in the panel');
      corners = cornersIn(await shot(tab, 'proof-with-photo.png'));
    }
    assert.equal(corners, 'RGBY', 'the panel shows the photo upright');
    process.stdout.write(`# play e2e: the photo in the panel at ${at()}\n`);
    // "Post proof" is the last button at the panel's right
    await tap(tab, right, (await settled(tab, right, 'at.length > 0', 'the panel\'s last row')).at(-1)!);
    for (const end = Date.now() + OFFICE_MS; !arrived.length;) { assert.ok(Date.now() < end, 'the proof arrives at the world'); await sleep(100); }
    process.stdout.write(`# play e2e: the photo at the world at ${at()}\n`);
    await sleep(SOFTWARE ? 6000 : 1500);
    await shot(tab, 'proof-posted.png');
    assert.deepEqual(tab.problems.filter((p) => /Content Security Policy|Refused to|exception/i.test(p)), [], 'no policy refusal or exception');
    await tab.cdp('Page.close');

    const got = arrived[0], i = photoInfo(got);
    assert.ok(photo.length > 3 * 1024 * 1024 && got.length < 3 * 1024 * 1024, `${photo.length} bytes became ${got.length}`);
    assert.deepEqual([i.type, i.width, i.height, i.orientation, i.taken_at, metadataIn(got)], ['image/jpeg', 1536, 2048, 1, null, []], 'small, and without EXIF');
    room = await darkroom(chrome);
    assert.equal((await room.look(got)).corners, 'RGBY', 'upright');
    await room.close();
  } finally {
    dc.unsubscribe('http.server.request.start', onRequest);
    await chrome.close();
    await k.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
