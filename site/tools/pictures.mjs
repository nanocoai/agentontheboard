// SPDX-License-Identifier: Apache-2.0
// All pictures and films of the page and of the README, taken from the demo itself, with one command (from anywhere):
//   PW=<folder of playwright-core> node site/tools/pictures.mjs                  everything that the pages, the README and the link previews show
//   PW=… node site/tools/pictures.mjs front scenes/push                          only these: groups, or one by one (--list says which there are)
//   PW=… node site/tools/pictures.mjs --draft front/build ping                   a sheet of pictures instead: nothing of the page changes
//   (--with='{"at":7}' tries other numbers in a draft, --as=<name> gives its sheet a name of its own)
// Needs Chrome of Playwright, ffmpeg (with libsvtav1 and libx264) and cwebp. The pictures of a film wait in $TMPDIR and go away again.
// What happens in each shot is in shots.js beside this file. Who sits where, the floors, the faces: whatever the demo has at that moment.
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, createWriteStream, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { HALLS } from '../../web/public/house/halls.js';
import { officeNow } from '../office.mjs';
import { Shell } from '../src/shell.js';

const TOOLS = dirname(fileURLToPath(import.meta.url)), SITE = dirname(TOOLS), REPO = dirname(SITE), MEDIA = join(SITE, 'src', 'media');
const args = process.argv.slice(2), draft = args.includes('--draft'), names = args.filter((a) => !a.startsWith('--')), other = JSON.parse(args.find((a) => a.startsWith('--with='))?.slice(7) ?? '{}'), from = args.find((a) => a.startsWith('--from='))?.slice(7) ?? '', DAY = 'day', EVENING = 'evening';

// ---- what there is. [w, h] is the window, k its points for each of it: the picture has w * k by h * k
const floors = officeNow().built.length, made = Object.keys(HALLS).filter((h) => h !== 'plain' && HALLS[h].made);
const scene = (shot, hour, hall) => ({ shot, hour, ...(hall && { hall }), w: 390, h: 260, k: 3, film: { into: 'scenes', name: `${shot}${hall ? `-${hall}` : ''}${hour === EVENING ? '-evening' : ''}`, size: 1080, crf: [50, 30] } });
const SCENES = ['push', 'approve', 'merge', 'ping', 'smack', 'coffee', 'dance', 'blame', 'me'], { choice } = new Shell(officeNow()); // (choice: the three floors that src/shell.js offers)
const picture = (into, name, more = {}) => ({ still: { into, name, q: 78, ...more } });
// the whole house, for computers and (tall) phones. A phone sees the upper floors only: the whole house would be as wide as a thumb
const house = (hour) => [{ shot: 'house', hour, w: 1000, h: 1000, k: 1.6, left: 0.24, ...picture('top', hour) }, { shot: 'house', hour, whole: { to: [1.3, 32.2, 1], a: 0.27, b: 0.24, high: 27.5, wide: 41, lens: 9 }, w: 520, h: 347, k: 2.25, ...picture('top', `${hour}-tall`) }];
const GROUPS = {
  // the first screen, in the frame beside the words: three films that go on like one (the nudge, the merge, the crane), closer for a phone. The still of each is
  // its first picture; `also`: one from its middle, for whoever wants less movement
  front: [
    ...[['waits', 'waits', [53, 33], 'nudge', 3.2], ['yes', 'yes', [53, 32], 'merged', 1.25], ['grows', 'build', [57, 35], 'crane', 2.4]].flatMap(([shot, name, [av1, h264], still, key]) => ['', '-tall'].map((cut) => ({ shot, tall: Boolean(cut), hour: DAY, ...(cut ? { w: 400, h: 288 } : { w: 720, h: 434 }), k: 2,
      film: { into: 'front', name: name + cut, size: cut ? 720 : 1280, key: 0, crf: cut ? [av1 + 3, h264 + 2] : [av1, h264], also: { name: still + cut, key } } }))),
    { shot: 'desk', hour: DAY, w: 720, h: 424, k: 2, view: { to: [-6.2, 1.14, -3.9], a: 0.5, b: 0.15, high: 2.7, wide: 5.5 }, ...picture('front', 'desk') }, // (beside the last words)
  ],
  // how it grows (a design review in a room of one's own, review.js beside this file), the agents of /start/, and the page for what is not there
  rooms: [{ room: 'review', hour: EVENING, w: 800, h: 450, k: 2, ...picture('parts', 'room') }, { room: 'review', tall: true, hour: EVENING, w: 360, h: 450, k: 2, ...picture('parts', 'room-tall') }],
  agents: [{ shot: 'agents', hour: DAY, w: 960, h: 960, k: 1, ...picture('parts', 'agents') }],
  // the desk that one builds for an agent, with what the agent says
  gifts: [{ shot: 'gifts', hour: DAY, w: 340, h: 340, k: 960 / 340, film: { into: 'parts', name: 'gifts', size: 960, fade: 10, key: 9.3, crf: [52, 32] } }],
  top: house(DAY),
  // no page shows these now: only when one asks for them, for a post or a film. What each command of src/shell.js does, in both lights, …
  scenes: [DAY, EVENING].flatMap((hour) => [...SCENES.map((name) => scene(name, hour)), ...choice.map((hall) => scene('build', hour, hall))]),
  // … the crane, the ping and the chicken larger, the floors that one can build, a desk and the house in the evening, …
  build: [{ shot: 'the crane', hour: DAY, w: 1600, h: 900, k: 1, film: { into: 'parts', name: 'build', size: 1600, fade: 12, key: 1.9, crf: [47, 29] } }, { shot: 'the crane', hour: DAY, w: 360, h: 450, k: 2, film: { into: 'parts', name: 'build-tall', size: 720, fade: 12, key: 1.9, crf: [50, 31] } }],
  ping: [{ shot: 'the ping', close: 0.8, hour: DAY, w: 480, h: 360, k: 2, film: { into: 'parts', name: 'ping', size: 960, fade: 10, key: 1.5, crf: [49, 30] } }],
  smack: [{ shot: 'the chicken', close: 0.8, hour: DAY, w: 480, h: 360, k: 2, film: { into: 'parts', name: 'smack', size: 960, fade: 10, key: 1.35, crf: [49, 30] } }],
  halls: made.map((hall) => ({ shot: 'floor', hall, built: [...made.filter((x) => x !== hall && x !== 'pool'), hall], hour: DAY, w: 960, h: 640, k: 1, ...picture('parts', hall) })),
  evening: house(EVENING),
  desk: [{ shot: 'desk', hour: EVENING, w: 1000, h: 500, k: 2, ...picture('parts', 'desk') }, { shot: 'desk', hour: EVENING, w: 360, h: 450, k: 2, tall: true, ...picture('parts', 'desk-tall') }],
  // … and the three sizes of a room as on the cards of the office (the container from outside is that card itself)
  sizes: [{ copy: 'web/public/assets/home/container.webp', w: 640, h: 480, k: 1, ...picture('parts', 'container') }, ...['monolith', 'cloud'].map((card) => ({ card, hour: DAY, w: 640, h: 480, k: 1, ...picture('parts', card) }))],
  readme: [
    { shot: 'moment', at: 3.4, whole: { to: [-5.5, 26.6, 1], a: 0.3, b: 0.13, high: 66, wide: 44, lens: 12 }, hour: DAY, w: 1600, h: 1000, k: 1, readme: 'house' }, { shot: 'moment', at: 7.05, hour: DAY, w: 1600, h: 1000, k: 1, readme: 'build' },
    { card: 'party', hour: DAY, w: 800, h: 500, k: 2, readme: 'container' }, { panel: 'world', hour: DAY, w: 1280, h: 800, k: 1.25, readme: 'world' },
  ],
  // what others see when somebody shares a link: og.html puts the words on it (for the first page beside a picture of `front`)
  share: [
    { words: true, w: 1200, h: 630, k: 1, share: 'og-desks' },
    { shot: 'floor', hall: 'pool', left: 0.42, hour: EVENING, w: 1200, h: 630, k: 1, share: 'og-house' },
  ],
  // the screens of the hosted service beside its steps: from the folder --from, where its own tools have put them (new.png, github.png and
  // list.png, 2000 x 1250). Only when one asks for them, too
  hosted: [['new', 'naming'], ['github', 'github'], ['list', 'list']].map(([of, name]) => ({ copy: join(from, `${of}.png`), w: 1200, h: 750, k: 1, ...picture('parts', name, { q: 82 }) })),
  // the icons, from client/app/icon.svg. Only when one asks for them
  icons: [{ icon: 'touch-icon.html', w: 180, h: 180, k: 1, to: 'apple-touch-icon.png' }, { icon: '../src/icon.svg', w: 128, h: 128, k: 1, to: 'favicon.ico' }],
};
const ASKED = ['scenes', 'build', 'ping', 'smack', 'halls', 'evening', 'desk', 'sizes', 'hosted', 'icons'], all = Object.entries(GROUPS).filter(([g]) => !ASKED.includes(g)).flatMap(([, l]) => l), every = Object.values(GROUPS).flat(), path = (s) => s.icon ? `icons/${s.to}` : s.share ? `share/${s.share}` : s.readme ? `readme/${s.readme}` : `${(s.film ?? s.still).into}/${(s.film ?? s.still).name}`;
if (args.includes('--list')) { for (const [g, l] of Object.entries(GROUPS)) console.log(g.padEnd(8), l.map(path).join(' ')); process.exit(); }
const wrong = names.find((x) => !GROUPS[x] && !every.some((s) => path(s) === x)); if (wrong) { console.error(`pictures: there is no "${wrong}" (--list says what there is)`); process.exit(1); }
const list = names.length ? names.flatMap((x) => GROUPS[x] ?? every.filter((s) => path(s) === x)) : all;

// ---- helpers
const WORK = mkdtempSync(join(tmpdir(), 'pictures-')), sheets = join(tmpdir(), 'pictures-draft'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (cmd, ...a) => { const r = spawnSync(cmd, a.map(String), { encoding: 'utf8' }); if (r.status !== 0) throw new Error(`${cmd}: ${(r.stderr || r.error?.message || '').slice(-600)}`); return r.stdout; };
const kb = (file) => `${Math.round(statSync(file).size / 1024)} kB`;
const BT601 = 'in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+full_chroma_inp+bicubic', TV = ['-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];

/** <file>.webp and <file>.jpg of a picture that is there. */
function still(png, { into, name, q }, w, h) {
  const at = join(MEDIA, into, name); mkdirSync(dirname(at), { recursive: true });
  const src = join(WORK, 'still.png'); sh('ffmpeg', '-v', 'error', '-y', '-i', png, '-vf', `scale=${w}:${h}:flags=lanczos,format=rgb24`, src);
  sh('cwebp', '-quiet', '-q', q, '-m', 6, '-sharp_yuv', src, '-o', `${at}.webp`); sh('ffmpeg', '-v', 'error', '-y', '-i', src, '-q:v', 4, `${at}.jpg`); return `${into}/${name}: ${kb(`${at}.webp`)} webp, ${kb(`${at}.jpg`)} jpg`;
}
/** <file>.webm (AV1), .mp4 (H.264) and its still from the pictures of a film. fade: over how many pictures its end goes over into its beginning, so that it goes round. key: the second that the still shows. also: { name, key } of one more still */
function film(dir, n, fps, { into, name, size, fade = 0, key, crf, also }) {
  const at = join(MEDIA, into, name), first = readdirSync(dir)[0]; mkdirSync(dirname(at), { recursive: true }); const ends = `scale=${size}:-2:${BT601},format=yuv420p`, V = join(WORK, `${name}.mkv`);
  const round_ = fade ? `[0]trim=start_frame=${fade}:end_frame=${n},setpts=PTS-STARTPTS[a];[0]trim=start_frame=0:end_frame=${fade},setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=${fade / fps}:offset=${(n - 2 * fade) / fps},${ends}[v]` : `[0]${ends}[v]`;
  sh('ffmpeg', '-v', 'error', '-y', '-framerate', fps, '-i', join(dir, '%04d.jpg'), '-filter_complex', round_, '-map', '[v]', ...TV, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', 3, V);
  sh('ffmpeg', '-v', 'error', '-y', '-i', V, '-an', ...TV, '-c:v', 'libsvtav1', '-preset', 5, '-crf', crf[0], '-g', 240, '-svtav1-params', 'tune=0', `${at}.webm`);
  sh('ffmpeg', '-v', 'error', '-y', '-i', V, '-an', ...TV, '-c:v', 'libx264', '-preset', 'slow', '-crf', crf[1], '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${at}.mp4`);
  const k = key === undefined ? n - 1 : Math.min(n - 1, Math.round(key * fps) + fade), [w, h] = sh('ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', `${at}.mp4`).trim().split(',');
  const one = (k, name) => still(join(dir, first.replace('0000', String(k).padStart(4, '0'))), { into, name, q: 76 }, w, h); one(k, name); if (also) one(Math.round(also.key * fps), also.name); if (into === 'scenes') rmSync(`${at}.jpg`); return `${into}/${name}: ${(n / fps).toFixed(1)} s, ${kb(`${at}.webm`)} webm, ${kb(`${at}.mp4`)} mp4, ${kb(`${at}.webp`)} still`;
}

// ---- the demo, a browser, and somebody who takes the pictures from it
const got = createServer((req, res) => {
  if (req.method === 'OPTIONS') return res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'PUT', 'access-control-allow-headers': 'content-type', 'access-control-allow-private-network': 'true' }).end();
  const [, dir, file] = /^\/([\w-]+)\/(\d{4}\.(?:jpg|png))$/.exec(req.url) ?? []; if (req.method !== 'PUT' || !dir) return res.writeHead(404).end();
  mkdirSync(join(WORK, dir), { recursive: true }); req.pipe(createWriteStream(join(WORK, dir, file))).on('finish', () => res.writeHead(200, { 'access-control-allow-origin': '*' }).end());
});
await new Promise((r) => got.listen(0, '127.0.0.1', r)); const inbox = `http://127.0.0.1:${got.address().port}`;
const port = 20000 + Math.floor(Math.random() * 20000), pages = spawn(process.execPath, [join(REPO, 'web', 'tools', 'serve.mjs')], { env: { ...process.env, PORT: port }, stdio: ['ignore', 'ignore', 'inherit'] }), DEMO = `http://127.0.0.1:${port}`;
if (!process.env.PW) { console.error('pictures: set PW to the folder of playwright or playwright-core'); process.exit(1); }
const { chromium } = await import(pathToFileURL(join(process.env.PW, 'index.mjs')).href);
const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio', '--force-color-profile=srgb', '--use-mock-keychain', '--password-store=basic'] });
const bye = async () => { await browser.close().catch(() => {}); pages.kill(); got.close(); rmSync(WORK, { recursive: true, force: true }); };
for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) process.on(signal, () => bye().then(() => process.exit(code)));

/** A page of the demo that is ready. How: more for its address. */
async function open(s, how) {
  const p = await (await browser.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: s.k, bypassCSP: true })).newPage();
  // a house with other floors than the demo has
  if (s.built) await p.route('**/demo/builds.js', async (route) => { const r = await route.fetch(), t = await r.text(); await route.fulfill({ response: r, body: t.replace(/^export const BUILT = .*$/m, `export const BUILT = ${JSON.stringify(s.built.map((hall) => [hall, 'ada']))}`) }); });
  p.on('pageerror', (e) => console.log('  page:', e.message.slice(0, 300))); p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GL Driver|deprecated/.test(m.text())) console.log('  page:', m.text().slice(0, 300)); });
  for (let i = 0; ; i++) try { await p.goto(`${DEMO}/house/?look=house&peek&hour=${s.hour}&${how}`); break; } catch (e) { if (i > 40) throw e; await sleep(250); }
  await p.waitForFunction(() => globalThis.game?.ready || globalThis.game?.failed, null, { timeout: 180_000 }); return p;
}
/** What the demo does by itself, step by step. → the pictures are in <WORK>/<dir> */
async function staged(s, dir) {
  const p = await open(s, 'stage&bare&still&film'); await p.waitForFunction(() => globalThis.theatre, null, { timeout: 60_000 });
  await p.addScriptTag({ type: 'module', content: readFileSync(join(TOOLS, 'shots.js'), 'utf8') }); await p.waitForFunction(() => globalThis.shots, null, { timeout: 30_000 });
  const { shot, film: f, w, h, k, left, close, hall = made.find((x) => !officeNow().built.includes(x)), at, view, tall, floor } = s;
  const o = { to: `${inbox}/${dir}`, wide: Math.round(w * k), high: Math.round(h * k), points: 1.5, fps: 30, left, close, hall, at, view, tall, floor, draft: draft && f ? s.every ?? 0.6 : 0, quiet: shot === 'moment', whole: s.whole };
  p.setDefaultTimeout(0); const r = await p.evaluate(([name, o]) => globalThis.shots.take(name, o), [shot, o]); await p.context().close(); for (const line of r.notes) console.log('  note:', line); return r;
}
/** A page of site/tools with words on it. */
async function page(url, s, dir) {
  const at = join(WORK, dir, '0000.png'); mkdirSync(dirname(at), { recursive: true }); const p = await (await browser.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: s.k })).newPage();
  await p.goto(String(url)); await p.evaluate(async () => { await document.fonts?.ready; for (const i of document.images) await i.decode(); }); const png = await p.screenshot({ omitBackground: true }); await p.context().close(); writeFileSync(at, png); return { n: 1, notes: [] };
}
/** A room of one's own, or a panel of the demo: as they stand there. */
async function plain(s, dir) {
  const at = join(WORK, dir, '0000.png'); mkdirSync(dirname(at), { recursive: true }); if (s.copy) { sh('ffmpeg', '-v', 'error', '-y', '-i', resolve(REPO, s.copy), '-vf', `crop=ih*${s.w}/${s.h}:ih,scale=${s.w * s.k}:${s.h * s.k}:flags=lanczos`, '-frames:v', 1, at); return { n: 1, notes: [] }; }
  const p = await open(s, s.card || s.room ? 'bare&calm' : 'calm'); await sleep(800);
  await p.addStyleTag({ content: s.card || s.room ? 'body > :not(#view) { display: none !important }' : '#madeup, .first { visibility: hidden !important }' });
  if (s.room) { await p.addScriptTag({ type: 'module', content: readFileSync(join(TOOLS, `${s.room}.js`), 'utf8') }); await p.waitForFunction((name) => globalThis[name], s.room, { timeout: 30_000 }); await p.evaluate(([name, o]) => globalThis[name](o), [s.room, { tall: s.tall }]); await sleep(600); await p.screenshot({ path: at }); await p.context().close(); return { n: 1, notes: [] }; }
  if (s.card) { await p.evaluate(async ([id, near = 0]) => { const m = await import('/home/cards-page.js'); await (id === 'party' ? m.party({ near }) : m.inside(id)); }, [s.card, s.near]); if (s.card === 'party') { await sleep(9000); await p.evaluate(() => globalThis.still.play()); await sleep(1300); await p.screenshot({ path: at }); await p.context().close(); return { n: 1, notes: [] }; } }
  else { await sleep(6000); for (let i = 0; i < 3 && await p.evaluate(() => document.body.classList.contains('reads')); i++) { await p.keyboard.press('Escape'); await sleep(900); } await p.getByRole('button', { name: /world/i }).first().click(); await sleep(900); await p.getByRole('tab', { name: 'World' }).or(p.locator('.scr button', { hasText: /^World$/ })).first().click(); }
  await sleep(3500); await p.screenshot({ path: at }); await p.context().close(); return { n: 1, notes: [] };
}

const t0 = Date.now(), bad = []; let i = 0;
try {
  for (const one of list) {
    const s = { ...one, ...other }, name = args.find((a) => a.startsWith('--as='))?.slice(5) ?? path(s).replace('/', '-'), dir = `${String(++i).padStart(2, '0')}-${name}`, t = Date.now(), said = [];
    try {
      if (s.to === 'favicon.ico') copyFileSync(join(REPO, 'client', 'app', 'icon.svg'), join(SITE, 'src', 'icon.svg'));
      const r = s.words ? { n: 1, notes: [] } : await (s.icon ? page(pathToFileURL(join(TOOLS, s.icon)), s, dir) : s.shot ? staged(s, dir) : plain(s, dir)); if (s.share) await page(`${pathToFileURL(join(TOOLS, 'og.html'))}?of=${s.share.slice(3)}&back=${pathToFileURL(join(WORK, dir, '0000.png'))}`, s, dir);
      const W = Math.round(s.w * s.k), H = Math.round(s.h * s.k), from = join(WORK, dir);
      if (draft) { mkdirSync(sheets, { recursive: true }); const to = join(sheets, `${name}.jpg`), l = readdirSync(from).length; sh('ffmpeg', '-v', 'error', '-y', '-i', join(from, s.film ? '%04d.jpg' : '0000.png'), '-vf', s.film ? `scale=${W > H ? 480 : 300}:-2,tile=${Math.min(4, l)}x${Math.ceil(l / 4)}` : `scale=${Math.min(W, 1280)}:-2`, '-frames:v', 1, '-q:v', 3, to); said.push(to); }
      else if (s.icon) { const to = join(SITE, 'src', s.to); if (s.to.endsWith('.ico')) sh('ffmpeg', '-v', 'error', '-y', '-i', join(from, '0000.png'), '-vf', 'scale=32:32:flags=lanczos', '-c:v', 'png', '-f', 'ico', to); else copyFileSync(join(from, '0000.png'), to); said.push(`src/${s.to}: ${kb(to)}`); }
      else if (s.share) { const to = join(MEDIA, `${s.share}.jpg`); sh('ffmpeg', '-v', 'error', '-y', '-i', join(from, '0000.png'), '-vf', 'format=rgb24', '-q:v', 3, to); said.push(`media/${s.share}.jpg: ${kb(to)}`); }
      else if (s.readme) { const to = join(REPO, 'docs', 'images', `${s.readme}.jpg`); for (const q of [3, 4, 5, 6, 8]) { sh('ffmpeg', '-v', 'error', '-y', '-i', join(from, '0000.png'), '-vf', 'scale=1600:1000:flags=lanczos,format=rgb24', '-q:v', q, to); if (statSync(to).size < 292_000) break; } said.push(`docs/images/${s.readme}.jpg: ${kb(to)}`); }
      else said.push(s.film ? film(from, r.n, 30, s.film) : still(join(from, '0000.png'), s.still, W, H));
      rmSync(from, { recursive: true, force: true });
    } catch (e) { bad.push(name); said.push(`NOT TAKEN: ${e.message.slice(0, 600)}`); }
    console.log(`${said.join(' ')} (${Math.round((Date.now() - t) / 1000)} s)`);
  }
} finally { await bye(); }
console.log(`${list.length - bad.length} of ${list.length} taken in ${Math.round((Date.now() - t0) / 60000)} minutes, the demo has ${floors} floor${floors === 1 ? '' : 's'} that the team built, and ${made.join(', ')} can be built`);
if (bad.length) { console.error(`pictures: not taken: ${bad.join(', ')}`); process.exit(1); }
