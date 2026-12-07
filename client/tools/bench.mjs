#!/usr/bin/env node
// Runs the Godot client N times and reports time to office, frame pacing (avg, 1% low, 0.1% low, p99) and memory:
// the median of the runs without render errors (each run's numbers are in the output's "each").
//   node client/tools/bench.mjs [--app path/to/Agent\ Office.app | --godot path/to/Godot] [--runs 5]
//        [--seconds 30] [--warmup 5] [--feed path.json] [--uncapped] [--size 1600x900] [--out results.json]
//        [--shots dir] [--rendering-method forward_plus|mobile] [--extra "--evening=1"]
// The editor binary comes from --godot or the GODOT environment variable (default: godot on PATH).
// Without --app it runs the project from source with the editor binary (--path client).
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const argv = process.argv.slice(2);
// --extra takes the next argument as it is (its value is client arguments, which start with --)
const opt = (k, d) => { const i = argv.indexOf('--' + k); if (i < 0) return d; const v = argv[i + 1]; return v !== undefined && (k === 'extra' || !v.startsWith('--')) ? v : true; };
const root = resolve(new URL('../..', import.meta.url).pathname);
const runs = +opt('runs', 3), seconds = +opt('seconds', 30), warmup = +opt('warmup', 5);
const size = String(opt('size', '1600x900'));
const outFile = resolve(String(opt('out', join(root, 'client/build/bench/results.json'))));
const shotDir = opt('shots', null);
const godot = String(opt('godot', process.env.GODOT || 'godot'));
const app = opt('app', null);
mkdirSync(resolve(outFile, '..'), { recursive: true });
if (shotDir) mkdirSync(resolve(String(shotDir)), { recursive: true });

const median = (xs) => { const s = xs.filter((x) => x != null).sort((a, b) => a - b), m = s.length >> 1; return !s.length ? null : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const loadavg = async () => new Promise((r) => { const p = spawn('sysctl', ['-n', 'vm.loadavg']); let o = ''; p.stdout.on('data', (d) => (o += d)); p.on('close', () => r(+o.replace(/[{}]/g, '').trim().split(/\s+/)[0])); });

async function once(i) {
  const res = join(resolve(outFile, '..'), `run-${i}.json`);
  const user = [`--bench=${seconds}`, `--warmup=${warmup}`, `--bench-out=${res}`, `--t0=${Date.now()}`];
  if (opt('feed', null)) user.push(`--feed=${resolve(String(opt('feed')))}`);
  if (opt('uncapped', false)) user.push('--uncapped');
  if (shotDir && i === 0) user.push(`--shots=${resolve(String(shotDir), 'godot')}`, `--shot-at=${opt('shot-at', '2')}`);
  for (const x of String(opt('extra', '')).split(' ').filter(Boolean)) user.push(x);
  const engine = ['--resolution', size, '--position', '80,80'];
  if (opt('rendering-method', null)) engine.push('--rendering-method', String(opt('rendering-method')));
  const [bin, args] = app
    ? [join(String(app), 'Contents/MacOS', String(app).split('/').pop().replace(/\.app$/, '')), [...engine, '--', ...user]]
    : [godot, ['--path', join(root, 'client'), ...engine, '--', ...user]];
  const t0 = Date.now();
  const p = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  p.stdout.on('data', (d) => (log += d)); p.stderr.on('data', (d) => (log += d));
  const killer = setTimeout(() => p.kill('SIGKILL'), (seconds + warmup + 90) * 1000);
  await new Promise((r) => p.on('close', r));
  clearTimeout(killer);
  if (!existsSync(res)) { console.error(log.split('\n').slice(-40).join('\n')); throw new Error(`run ${i}: no result (exit after ${Date.now() - t0} ms)`); }
  const r = JSON.parse(readFileSync(res, 'utf8'));
  r.wall_ms = Date.now() - t0;
  return r;
}

const all = [];
for (let i = 0; i < runs; i++) {
  let la = await loadavg();
  for (let w = 0; la > 8 && w < 12; w++) { console.log(`load ${la} > 8, waiting 10 s`); await new Promise((r) => setTimeout(r, 10000)); la = await loadavg(); }
  const r = await once(i);
  r.loadavg = la;
  all.push(r);
  const errs = r.render_watch?.errors ?? 0;
  console.log(`run ${i}: office ${Math.round(r.time_to_office_ms_launch ?? r.time_to_office_ms_engine)} ms, avg ${r.avg_fps?.toFixed(1)} fps, 1% low ${r.low_1pct_fps?.toFixed(1)}, 0.1% low ${r.low_01pct_fps?.toFixed(1)}, p99 ${r.p99_ms?.toFixed(2)} ms, rss ${r.memory?.rss_mb?.toFixed(0)} MB${errs ? `, ${errs} render errors (left out of the medians)` : ''}`);
}
// Runs where the engine logged render errors (the intermittent black-surface bug: draws skipped) do not count.
const clean = all.filter((r) => !(r.render_watch?.errors > 0));
const counted = clean.length ? clean : all;
const sum = {
  runs: all.length, counted: counted.length, seconds, warmup, size, uncapped: !!opt('uncapped', false), app: app || null,
  engine: all[0]?.engine, renderer: all[0]?.renderer, driver: all[0]?.driver, adapter: all[0]?.adapter, refresh_hz: all[0]?.refresh_hz,
  time_to_office_ms_launch: median(counted.map((r) => r.time_to_office_ms_launch)),
  time_to_office_ms_engine: median(counted.map((r) => r.time_to_office_ms_engine)),
  avg_fps: median(counted.map((r) => r.avg_fps)), low_1pct_fps: median(counted.map((r) => r.low_1pct_fps)),
  low_01pct_fps: median(counted.map((r) => r.low_01pct_fps)), p99_ms: median(counted.map((r) => r.p99_ms)), max_ms: median(counted.map((r) => r.max_ms)),
  rss_mb: median(counted.map((r) => r.memory?.rss_mb)), video_mb: median(counted.map((r) => r.memory?.video_mb)),
  draw_calls: median(counted.map((r) => r.render?.draw_calls)), primitives: median(counted.map((r) => r.render?.primitives)),
  loadavg: all.map((r) => r.loadavg), each: all,
};
writeFileSync(outFile, JSON.stringify(sum, null, 2));
console.log(JSON.stringify({ ...sum, each: undefined }, null, 2));
