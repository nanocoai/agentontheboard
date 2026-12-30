// SPDX-License-Identifier: Apache-2.0
// Joins the scenes of the launch film: the pictures one after the other, the words over them, the sound, and the files that go out. (film.mjs calls it)
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join as path } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WORDS, cover, css, still } from './film-cut.js';

const TOOLS = dirname(fileURLToPath(import.meta.url)), FONT = path(TOOLS, '../src/media/nunito.woff2'), ICON = path(TOOLS, '../src/icon.svg');
/** The words as a page with a clear ground, on which at(list) shows a moment of them: each word comes up from below, one after the other, and the line goes as a whole. */
export const wordsPage = (cut) => `<!doctype html><style>@font-face { font-family: N; src: url(data:font/woff2;base64,${readFileSync(FONT).toString('base64')}) format("woff2"); font-weight: 200 1000 } ${css}</style><body class="${cut}">${WORDS.map((l, i) => `<div class="line ${(typeof l.look === 'object' ? l.look[cut] : l.look) ?? ''} ${l.scene}" id="l${i}">${l.html?.(readFileSync(ICON, 'utf8')) ?? l.say.map((x) => `<span>${x.split(' ').map((y) => `<i>${y}</i>`).join(' ')}</span>`).join(' ')}</div>`).join('')}<script>
  const lines = [...document.querySelectorAll('.line')]; for (const e of lines) e.style.visibility = 'hidden';
  function at(l) { for (const e of lines) { const q = l.find((x) => 'l' + x.i === e.id); e.style.visibility = q ? 'visible' : 'hidden'; if (!q) continue; e.style.opacity = q.out; const u_ = e.querySelector('u'); if (u_) { const k = q.first ? 1 : Math.min(1, q.t / (u_.dataset.secs ?? 2.4)); u_.style.opacity = k * k * (3 - 2 * k); }
    [...e.querySelectorAll('i')].forEach((o, k) => { const t = Math.min(1, Math.max(0, (q.t + (q.first && !q.when[k] ? 9 : 0) - (q.when[k] ?? q.when.at(-1) + 0.07 * (k - q.when.length + 1))) / 0.38)), u = 1 - (1 - t) ** 3, back = 1 + 1.4 * (1 - t) ** 2 * t * 1.2; o.style.opacity = Math.min(1, t * 2.4); o.style.transform = 'translateY(' + (1 - u) * 0.55 + 'em) scale(' + (0.94 + 0.06 * u * back) + ')'; }); } }
</script></body>`;
const LINES = WORDS.map((l, i) => ({ ...l, i, when: l.when ?? [0] }));
/** What of them one sees `t` seconds after the beginning of a scene, for at(). */
export const wordsAt = (scene, t) => LINES.filter((q) => q.scene === scene && t >= q.from - 1e-6 && t < q.to).map((q) => ({ i: q.i, when: q.when, first: q.from === 0 || !!q.hard, t: Math.min(t - q.from, q.when.at(-1) + 2.4), out: q.hard ? 1 : Math.min(1, (q.to - t) / 0.22) }));

/** Draws the words, picture for picture, straight into ffmpeg, as the input after those of `before`: only when something moves there is a new one, else it is the one before. */
async function words({ cut, fps, w, SCENES, before, after }) {
  const { chromium } = await import(pathToFileURL(path(process.env.PW, 'index.mjs')).href), b = await chromium.launch({ headless: true, args: ['--force-color-profile=srgb', '--use-mock-keychain', '--password-store=basic'] }), p = await b.newPage({ viewport: { width: cut === 'tall' ? 540 : 960, height: cut === 'tall' ? 960 : 540 }, deviceScaleFactor: w / (cut === 'tall' ? 540 : 960) });
  await p.setContent(wordsPage(cut)); await p.evaluate(() => document.fonts.ready);
  const film = spawn('ffmpeg', ['-v', 'error', '-y', ...before, '-f', 'image2pipe', '-framerate', fps, '-c:v', 'png', '-i', '-', ...after].map(String), { stdio: ['pipe', 'inherit', 'inherit'] }), done = new Promise((r, no) => film.on('close', (c) => c ? no(new Error('ffmpeg')) : r())); let over = false; film.stdin.on('error', () => { over = true; }); done.catch(() => { over = true; });
  let was = '', png = null;
  for (const s of SCENES) for (let n = 0; n < Math.round(s.long * fps) && !over; n++) {
    const l = wordsAt(s.name, n / fps), key = JSON.stringify(l); if (key !== was || !png) { await p.evaluate((q) => globalThis.at(q), l); png = await p.screenshot({ type: 'png', omitBackground: true }); was = key; } if (!film.stdin.write(png)) await Promise.race([new Promise((r) => film.stdin.once('drain', r)), done.catch(() => {})]);
  }
  film.stdin.end(); try { await done; } finally { await b.close(); }
}

/** What one hears, as <WORK>/sound.wav: the rhythm (music.f32) and over it what the world plays in each scene (the tapes of the wide cut). */
function sound({ work, file, sh, SCENES }) {
  const RATE = 48000, read = (f) => { const b = readFileSync(f); return new Float32Array(b.buffer, b.byteOffset, b.byteLength >> 2); }, long = SCENES.reduce((n, s) => n + s.long, 0), all = new Float32Array(Math.round(long * RATE) * 2), own = path(work, 'music.f32');
  const add = (x, from, to, k, out = 0.35) => { const a = Math.round(from * RATE), n = Math.min(x.length >> 1, Math.round((to - from + out) * RATE), (all.length >> 1) - a), stay = Math.round((to - from) * RATE); for (let i = 0; i < n; i++) { const g = (typeof k === 'function' ? k(i / RATE) : k) * Math.min(1, i / 96) * (i < stay ? 1 : (1 - (i - stay) / (n - stay || 1)) ** 2); all[2 * (a + i)] += x[2 * i] * g; all[2 * (a + i) + 1] += x[2 * i + 1] * g; } };
  if (existsSync(own)) add(read(own), 0, long, 1, 0); let t = 0; for (const s of SCENES) { const f = `${file(s.name, 'wide')}.f32`; if (existsSync(f)) add(read(f), t, t + s.long, s.world ?? 0.7); t += s.long; }
  // the last second goes out softly; then all of it as loud as films in a feed are, and nothing over the edge
  const end = all.length >> 1, soft = Math.round(0.7 * RATE); for (let i = Math.max(0, end - soft); i < end; i++) { const g = Math.cos((i - end + soft) / soft * Math.PI / 2) ** 2; all[2 * i] *= g; all[2 * i + 1] *= g; }
  const raw = path(work, 'sound.f32'), wav = path(work, 'sound.wav'); writeFileSync(raw, Buffer.from(all.buffer)); const from = ['-f', 'f32le', '-ar', RATE, '-ac', 2, '-i', raw], heard = (f) => +/I:\s+(-?[\d.]+) LUFS\s+Threshold/.exec(sh2('ffmpeg', '-hide_banner', ...from, '-af', `${f}ebur128=framelog=quiet`, '-f', 'null', '-'))[1];
  let gain = 0; for (let i = 0; i < 3; i++) gain += LOUD - heard(`volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:attack=3:release=90:level=0,`);
  sh('ffmpeg', '-v', 'error', '-y', ...from, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:attack=3:release=90:level=0`, '-c:a', 'pcm_s16le', wav); const loud = heard(`volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:attack=3:release=90:level=0,`); unlinkSync(raw); return `${loud} LUFS (${gain.toFixed(1)} dB more)`;
}
// MOST: megabytes of a film for a page
const MOST = 14.4, COLOURS = ['-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart'];
const LOUD = -16, sh2 = (cmd, ...a) => { const r = spawnSync(cmd, a.map(String), { encoding: 'utf8', maxBuffer: 1e8 }); if (r.status !== 0) throw new Error(`${cmd}: ${(r.stderr || r.error?.message || '').slice(-900)}`); return r.stderr; };

export async function join({ cut, rough, small, fps, work, out, file, sh, SCENES }) {
  const [w] = (cut === 'tall' ? [9] : [16]).map((x) => x * (rough ? 40 : small ? 60 : 120)), all = SCENES.reduce((n, s) => n + Math.round(s.long * fps), 0), mode = rough ? 'rough-' : small ? 'small-' : '', name = path(out, `${mode || 'launch-film-'}${cut}`), list = path(work, `${mode}${cut}.txt`), long = all / fps;
  writeFileSync(list, SCENES.map((s) => `file '${file(s.name, cut)}.mkv'`).join('\n')); const loud = rough ? null : sound({ work, file, sh, SCENES }), tape = rough ? [] : ['-i', path(work, 'sound.wav')], heard = (rate) => tape.length ? ['-c:a', 'aac', '-b:a', rate] : [];
  const film = (to, ...how) => words({ cut, fps, w, SCENES, before: ['-f', 'concat', '-safe', 0, '-i', list], after: [...tape, '-filter_complex', '[0:v][1:v]overlay=format=auto,format=yuv420p[v]', '-map', '[v]', ...(tape.length ? ['-map', '2:a'] : []), '-t', long.toFixed(3), '-c:v', 'libx264', ...how, ...COLOURS, to] });
  if (rough || small) await film(`${name}.mp4`, '-preset', 'veryfast', '-crf', 21, ...heard('128k'));
  else {
    // one with all that there is, for whoever makes it small again themselves (every feed does). And from it the one for a page, small enough
    // to come at once: in two passes, so that the moves get what the still moments do not need
    const good = `${name}-upload.mp4`, log = path(work, `pass-${cut}`), rate = Math.floor(MOST * 8e6 / long / 1000 - 140), how = ['-c:v', 'libx264', '-preset', 'slow', '-b:v', `${rate}k`, '-maxrate', `${rate * 3}k`, '-bufsize', `${rate * 4}k`, '-passlogfile', log];
    await film(good, '-preset', 'medium', '-crf', 18, ...heard('256k')); sh('ffmpeg', '-v', 'error', '-y', '-i', good, ...how, '-pass', 1, '-an', '-f', 'null', '/dev/null'); sh('ffmpeg', '-v', 'error', '-y', '-i', good, ...tape, '-map', '0:v', '-map', '1:a', ...how, '-pass', 2, ...heard('128k'), ...COLOURS, `${name}.mp4`);
    for (const x of ['-0.log', '-0.log.mbtree']) if (existsSync(log + x)) unlinkSync(log + x);
  }
  if (rough || small) { const n = Math.ceil(long), cols = cut === 'tall' ? 12 : 6; sh('ffmpeg', '-v', 'error', '-y', '-i', `${name}.mp4`, '-vf', `fps=1:round=down,scale=${cut === 'tall' ? 160 : 320}:-2,tile=${cols}x${Math.ceil(n / cols)}`, '-frames:v', 1, '-q:v', 4, `${name}-sheet.jpg`); }
  else for (const [at, to] of [[still, name], [cover, `${name}-cover`]]) { const png = path(work, `${cut}.png`); sh('ffmpeg', '-v', 'error', '-y', '-ss', at, '-i', `${name}-upload.mp4`, '-frames:v', 1, png); sh('cwebp', '-quiet', '-q', 88, png, '-o', `${to}.webp`); sh('ffmpeg', '-v', 'error', '-y', '-i', png, '-q:v', 2, `${to}.jpg`); unlinkSync(png); }
  unlinkSync(list); console.log(`${name}.mp4: ${long.toFixed(1)} s, ${(statSync(`${name}.mp4`).size / 1e6).toFixed(1)} MB${loud ? `, ${loud}` : ''}`);
}

/** The short one without a sound that has no end: its last pictures go over into its first. As mp4 (as large as the film) and as gif (800 wide). fade: so many seconds more than `long` were taken */
export function loop({ fps, work, out, file, sh, small, long, fade }) {
  const from = `${file('loop', 'wide')}.mkv`, name = path(out, `${small ? 'small-' : ''}launch-loop`), cut = (a, b) => `trim=start=${a}:end=${b},setpts=PTS-STARTPTS`;
  sh('ffmpeg', '-v', 'error', '-y', '-i', from, '-filter_complex', `[0:v]split=3[a][b][c];[a]${cut(long, long + fade)}[tail];[b]${cut(0, fade)}[head];[c]${cut(fade, long)}[rest];[tail][head]blend=all_expr='A*(1-T/${fade})+B*(T/${fade})'[over];[over][rest]concat=n=2:v=1,format=yuv420p[v]`, '-map', '[v]', '-c:v', 'libx264', '-preset', small ? 'veryfast' : 'slow', '-crf', small ? 21 : 19, ...COLOURS, `${name}.mp4`);
  for (const [n, colours] of [[20, 200], [15, 200], [15, 128], [12, 128], [10, 96]]) { sh('ffmpeg', '-v', 'error', '-y', '-i', `${name}.mp4`, '-filter_complex', `fps=${n},scale=800:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=${colours}:stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, '-loop', 0, `${name}.gif`); if (statSync(`${name}.gif`).size < 7.9e6) break; }
  console.log(`${name}.mp4: ${long} s, ${(statSync(`${name}.mp4`).size / 1e6).toFixed(1)} MB; ${name}.gif: ${(statSync(`${name}.gif`).size / 1e6).toFixed(1)} MB`);
}
