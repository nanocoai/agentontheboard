// SPDX-License-Identifier: Apache-2.0
// The launch film, taken from the demo itself, with one command (from anywhere):
//   PW=<folder of playwright-core> OUT=<folder> node site/tools/film.mjs         both cuts (1920 x 1080 and 1080 x 1920), the loop, the stills
//   PW=… node site/tools/film.mjs --rough [scene …]                              small, fast and without sound, and a sheet with a picture for each second
//   PW=… node site/tools/film.mjs --small [scene …]                              960 x 540 with sound, both cuts
//   PW=… node site/tools/film.mjs --shoot                                        only takes the scenes (what needs the graphics card), and
//   PW=… node site/tools/film.mjs --cut                                          joins those that are there (the words, the sound, the files)
//   PW=… node site/tools/film.mjs --sheet 0.5 [scene …]                          only looks: a picture for each half second, side by side; nothing is joined
//   PW=… node site/tools/film.mjs --at 0,1.3 <scene>                             only these seconds of it, each as a picture (both with the words; --bare: without)
//   --wide or --tall: only this cut.   --fps 30.   scene names: only these are taken again, the others stay as they are (--list says which there are)
// Needs Chrome of Playwright and ffmpeg. The scenes wait in WORK ($TMPDIR/film), each as one file: no pictures lie about.
// What happens in each scene is in film-shots.js, the order, the words and the lengths are in film-cut.js, the rhythm is in film-sound.js: all beside this file.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ours } from '../../web/tools/ours.mjs';
import { B, LOOP, PAGES, SCENES } from './film-cut.js';

const TOOLS = dirname(fileURLToPath(import.meta.url)), REPO = dirname(dirname(TOOLS)), args = process.argv.slice(2), has = (x) => args.includes(`--${x}`), value = (x, d) => { const i = args.indexOf(`--${x}`); return i < 0 ? d : args[i + 1]; };
// rough: 640 x 360, 15 pictures a second, silent. small: 960 x 540, 30 a second, with sound. Else the real one: 1920 x 1080, 60 a second
const rough = has('rough'), small = has('small'), WORK = process.env.WORK ?? join(tmpdir(), 'film'), OUT = process.env.OUT ?? join(WORK, 'out'), FPS = +value('fps', rough ? 15 : small ? 30 : 60), AT = value('at', '').split(',').filter(Boolean).map(Number), SHEET = AT.length ? 1 : +value('sheet', 0), names = args.filter((a, i) => !a.startsWith('--') && !['--fps', '--sheet', '--at'].includes(args[i - 1]));
const ALL = [...SCENES, { ...LOOP, long: LOOP.long + LOOP.fade }]; if (has('list')) { console.log(ALL.map((s) => s.name).join(' ')); process.exit(); }
const wrong = names.find((n) => !ALL.some((s) => s.name === n)); if (wrong) { console.error(`film: there is no scene "${wrong}" (--list says what there is)`); process.exit(1); }
const cuts = has('tall') ? ['tall'] : has('wide') || rough ? ['wide'] : ['wide', 'tall'], sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const sh = (cmd, ...a) => { const r = spawnSync(cmd, a.map(String), { encoding: 'utf8', maxBuffer: 1e8 }); if (r.status !== 0) throw new Error(`${cmd}: ${(r.stderr || r.error?.message || '').slice(-900)}`); return r.stdout; };
// a window of 960 x 540 points, two points of the film for each: so the page's own letters are large enough for a telephone
const SIZE = { wide: [960, 540], tall: [540, 960] }, K = SHEET || small ? 1 : rough ? 2 / 3 : 2, MODE = rough ? 'rough-' : small ? 'small-' : '', file = (s, cut) => join(WORK, `${MODE}${s}-${cut}`);
mkdirSync(WORK, { recursive: true }); mkdirSync(OUT, { recursive: true });

// ---- the demo, and a browser
let pages = null, browser = null, DEMO = '';
async function begin() {
  if (!process.env.PW) { console.error('film: set PW to the folder of playwright or playwright-core'); process.exit(1); } const port = 20000 + Math.floor(Math.random() * 20000); DEMO = `http://127.0.0.1:${port}`;
  pages = spawn(process.execPath, [join(REPO, 'web', 'tools', 'serve.mjs')], { env: { ...process.env, PORT: port }, stdio: ['ignore', 'ignore', 'inherit'] }); const { chromium } = await import(pathToFileURL(join(process.env.PW, 'index.mjs')).href);
  browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio', '--force-color-profile=srgb', '--use-mock-keychain', '--password-store=basic', '--autoplay-policy=no-user-gesture-required'] });
}
const bye = async () => { await browser?.close().catch(() => {}); pages?.kill(); }; for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) process.on(signal, () => bye().then(() => process.exit(code)));

/** One scene of one cut, as <WORK>/<scene>-<cut>.mkv and, with sound, .f32 (48000, two channels). */
async function take(s, cut) {
  const t0 = Date.now(), [w, h] = SIZE[cut], page = PAGES[s.page], to = file(s.name, cut), p = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: K, bypassCSP: true })).newPage(), said = [];
  p.setDefaultTimeout(0); p.on('pageerror', (e) => said.push(e.message.slice(0, 300))); p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GL Driver|deprecated/.test(m.text())) said.push(m.text().slice(0, 300)); });
  if (s.built ?? page.built) await p.route('**/demo/builds.js', async (route) => { const r = await route.fetch(), t = await r.text(); await route.fulfill({ response: r, body: t.replace(/^export const BUILT = .*$/m, `export const BUILT = ${JSON.stringify((s.built ?? page.built).map((x) => [x, 'ada']))}`) }); });
  // (3D models that somebody brings along: our own ones, under the names of films)
  // (the models of the pack, in the colours that they have in the shop)
  if (s.files) await p.route('**/film/*.glb', (route) => { const f = s.files[route.request().url().split('/').pop().replace('.glb', '')]; return f ? route.fulfill({ body: ours(basename(f, '.glb'), readFileSync(join(REPO, f))), contentType: 'model/gltf-binary' }) : route.abort(); });
  for (let i = 0; ; i++) try { await p.goto(`${DEMO}/house/?${page.ask}&hour=${s.hour ?? 'day'}`); break; } catch (e) { if (i > 40) throw e; await sleep(250); }
  await p.waitForFunction(() => globalThis.game?.ready || globalThis.game?.failed, null, { timeout: 240_000 });
  const inject = async () => { await p.addScriptTag({ type: 'module', content: readFileSync(join(TOOLS, 'film-shots.js'), 'utf8') }); await p.waitForFunction(() => globalThis.film?.SCENES, null, { timeout: 60_000 }); }, how = { tall: cut === 'tall', fps: FPS, long: s.long, sound: !rough && !SHEET && cut === 'wide' && s.name !== 'loop', ...s.how };
  if (SHEET) {
    const dir = join(WORK, 'sheet'), l = []; mkdirSync(dir, { recursive: true }); const { wordsPage, wordsAt } = await import('./film-join.js'); if (!has('bare')) await p.evaluate((html) => new Promise((r) => { const f = Object.assign(document.createElement('iframe'), { id: 'film-words', srcdoc: html, onload: () => f.contentDocument.fonts.ready.then(() => r()) }); f.style.cssText = 'position: fixed; inset: 0; width: 100%; height: 100%; border: 0; z-index: 2147483647; pointer-events: none; color-scheme: normal; background: none'; document.body.append(f); }), wordsPage(cut));
    await p.exposeFunction('snap', async (i) => { if (!has('bare')) await p.evaluate((l) => document.querySelector('#film-words').contentWindow.at(l), wordsAt(s.name, i / FPS)); const f = join(dir, `${s.name}-${String(l.length).padStart(3, '0')}.jpg`); await p.screenshot({ type: 'jpeg', quality: 85, path: f }); l.push(f); }); await inject();
    try { const r = await p.evaluate(([n, o]) => globalThis.film.take(n, o), [s.name, { ...how, ...(AT.length ? { at: AT } : { every: Math.max(1, Math.round(SHEET * FPS)) }) }]); if (AT.length) { l.splice(0).forEach((x, i) => { const to_ = join(WORK, `still-${s.name}-${cut}-${AT[i]}.jpg`); renameSync(x, to_); console.log(to_); }); for (const x of new Set([...r.notes, ...said])) console.log('  ', x); return; } const to_ = join(WORK, `sheet-${s.name}-${cut}.jpg`), cols = cut === 'tall' ? 8 : 4; sh('ffmpeg', '-v', 'error', '-y', '-start_number', 0, '-i', join(dir, `${s.name}-%03d.jpg`), '-frames:v', 1, '-vf', `scale=${cut === 'tall' ? 200 : 400}:-2,tile=${cols}x${Math.ceil(l.length / cols)}`, '-q:v', 4, to_); console.log(`${to_}: ${l.length} pictures, ${r.secs.toFixed(1)} s (${Math.round((Date.now() - t0) / 1000)} s)`); for (const x of new Set([...r.notes, ...said])) console.log('  ', x); }
    finally { for (const x of new Set(said)) console.log('  ', x); for (const f of l) unlinkSync(f); await p.context().close(); } return;
  }
  // the pictures go straight into one file, almost without a loss
  const film = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+full_chroma_inp+bicubic,format=yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-preset', rough ? 'ultrafast' : 'veryfast', '-crf', rough ? '16' : '7', '-g', '30', `${to}.mkv`], { stdio: ['pipe', 'inherit', 'inherit'] }), done = new Promise((r, no) => film.on('close', (c) => c ? no(new Error('ffmpeg')) : r()));
  await p.exposeFunction('snap', async () => { const b = await p.screenshot({ type: 'jpeg', quality: rough ? 88 : 97 }); if (!film.stdin.write(b)) await new Promise((r) => film.stdin.once('drain', r)); });
  try {
    await inject(); const r = await p.evaluate(([n, o]) => globalThis.film.take(n, o), [s.name, how]); film.stdin.end(); await done;
    if (!rough && cut === 'wide') { const b = await p.evaluate(async () => { const u = await globalThis.film.sound(); if (!u) return null; let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); }); if (b) writeFileSync(`${to}.f32`, Buffer.from(b, 'base64')); }
    console.log(`${s.name} (${cut}): ${r.secs.toFixed(1)} s, ${r.n} pictures in ${Math.round((Date.now() - t0) / 1000)} s`); for (const x of new Set([...r.notes, ...said])) console.log('  ', x);
  } catch (e) { film.stdin.end(); for (const x of new Set(said)) console.log('  ', x); throw e; } finally { await p.context().close(); }
}

/** The rhythm of the whole film, as <WORK>/music.f32. */
async function music() {
  const p = await (await browser.newContext()).newPage(); p.setDefaultTimeout(0); await p.goto(`${DEMO}/robots.txt`); await p.addScriptTag({ type: 'module', content: readFileSync(join(TOOLS, 'film-sound.js'), 'utf8') }); await p.waitForFunction(() => globalThis.score); const at = {}; let n = 0; for (const s of SCENES) { at[s.name] = n; n += Math.round(s.long / B); }
  writeFileSync(join(WORK, 'music.f32'), Buffer.from(await p.evaluate((o) => globalThis.score(o), { at, beats: n }), 'base64')); await p.context().close();
}

const t0 = Date.now(), list = ALL.filter((s) => names.length ? names.includes(s.name) : s.name !== 'loop' || !(rough || small || SHEET)), wide_ = (s) => s.name === 'loop'; let bad = 0;
if (has('music')) { await begin(); try { await music(); } finally { await bye(); } } else if (!has('cut')) { await begin(); try { for (const [s, cut] of [...cuts.flatMap((c) => list.filter((s) => !wide_(s)).map((s) => [s, c])), ...list.filter(wide_).map((s) => [s, 'wide'])]) try { await take(s, cut); } catch (e) { bad++; console.log(`${s.name} (${cut}): NOT TAKEN: ${e.message.slice(0, 900)}`); } if (!rough && !SHEET && list.some((s) => !wide_(s))) await music(); } finally { await bye(); } }
if (SHEET || has('shoot')) { if (!SHEET) console.log(`${Math.round((Date.now() - t0) / 60000)} minutes`); process.exit(bad ? 1 : 0); }
const { join: joined, loop } = await import('./film-join.js'), only = names.length > 0 && names.every((n) => n === 'loop'); if (existsSync(`${file('loop', 'wide')}.mkv`) && (names.includes('loop') || !has('wide') && !has('tall') && (list.some(wide_) || has('cut')))) loop({ ...LOOP, small, work: WORK, out: OUT, file, sh });
if (!only) for (const cut of cuts) if (SCENES.every((s) => existsSync(`${file(s.name, cut)}.mkv`))) await joined({ cut, rough, small, fps: FPS, work: WORK, out: OUT, file, sh, SCENES }); else console.log(`${cut}: some scenes are missing: ${SCENES.filter((s) => !existsSync(`${file(s.name, cut)}.mkv`)).map((s) => s.name).join(' ')}`);
console.log(`${Math.round((Date.now() - t0) / 60000)} minutes`); if (bad) process.exit(1);
