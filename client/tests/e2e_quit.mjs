#!/usr/bin/env node
// Quitting in the middle of loading must be clean. The app quits (its own way, AppQuit) at the moment the floors
// start loading on worker threads, then at the moment the characters do, a few times each, and every run must end
// with exit code 0 and no engine crash, or, when something still loads after 5 s, by the app's own hand (it ends its
// process and says so: AppQuit._end_process). (Quitting the old way while the floors loaded crashed every time: the
// loading threads ran on while the engine shut down.) Windowed, because headless runs load on the main thread: it
// needs a display and a GPU, and opens a small window for a few seconds a run.
//   node client/tests/e2e_quit.mjs [--godot <editor binary>] [--runs 3]
// The editor binary comes from --godot or the GODOT environment variable (default: godot on PATH).

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const CLIENT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { values: opt } = parseArgs({ options: { godot: { type: 'string' }, runs: { type: 'string', default: '3' } } });
const GODOT = opt.godot || process.env.GODOT || 'godot';
const RUNS = Math.max(1, Number.parseInt(opt.runs, 10) || 3);
const MOMENTS = ['floors_loading', 'characters_loading'];
const CRASH = /handle_crash|Program crashed|recursive_mutex|terminating due to/;

const home = mkdtempSync(join(tmpdir(), 'office-quit-'));
let failed = 0;
try {
  for (const moment of MOMENTS) {
    for (let i = 1; i <= RUNS; i++) {
      const r = spawnSync(GODOT, ['--path', CLIENT, '--', '--demo', '--window=960x540', `--quit-at=${moment}`],
        { env: { ...process.env, HOME: home }, encoding: 'utf8', timeout: 120_000 });
      const out = `${r.stdout || ''}${r.stderr || ''}`;
      const reached = out.includes(`[bench] quit at ${moment}`);
      const crashed = CRASH.test(out);
      const byItself = r.signal === 'SIGKILL' && /quit: still running after/.test(out);   // (the time limit above sends SIGTERM)
      const ok = (r.status === 0 || byItself) && reached && !crashed;
      if (!ok) failed++;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${moment} run ${i}: ${byItself ? 'ended its own process' : `exit ${r.status ?? r.signal}`}` +
        `${reached ? '' : ', never reached the moment'}${crashed ? ', engine crash' : ''}`);
      if (!ok) console.log(out.split('\n').filter((l) => /ERROR|crash|signal/i.test(l)).slice(0, 8).join('\n'));
    }
  }
} finally {
  rmSync(home, { recursive: true, force: true });
}
console.log(`quit while loading: ${MOMENTS.length * RUNS} runs, ${failed} failed`);
process.exit(failed ? 1 : 0);
