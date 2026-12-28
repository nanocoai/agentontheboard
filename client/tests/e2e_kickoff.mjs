// SPDX-License-Identifier: Apache-2.0
// A real local Office Server, test identities and a separate headless Godot process for every player.
// After importing client/ and installing server dependencies with Node 24:
//   node client/tests/e2e_kickoff.mjs --godot /path/to/godot [--summit] [--players 2|8] [--field-only | --quick]
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { testOffice } from '../../server/test/helpers.ts';
import { startServer } from '../../server/src/http.ts';

const { values: opt } = parseArgs({ options: {
  godot: { type: 'string', default: process.env.GODOT || 'godot' }, players: { type: 'string', default: '8' },
  'field-only': { type: 'boolean' }, quick: { type: 'boolean' }, summit: { type: 'boolean' }, keep: { type: 'boolean' },
} });
const count = Number(opt.players);
assert.ok([2, 8].includes(count));
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const ids = ['alice', 'bob', 'carol', 'dani', 'eli', 'fern', 'gus', 'hana'].slice(0, count);
const ref = opt.summit ? 'soccer:summit' : 'soccer:soccer_stadium';
const work = mkdtempSync(join(tmpdir(), 'kickoff-club-'));
const { office, clock } = testOffice({
  office: { theme: 'soccer', layout: { ref } },
  people: ids.map(id => ({ id, kind: 'human', name: id[0].toUpperCase() + id.slice(1) })),
}, new Date().toISOString());
clock.now = Date.now;
const server = await startServer(office, { host: '127.0.0.1', port: 0 });
const players = [];
const due = performance.now() + 220_000;
assert.ok(!(opt.quick && opt['field-only']));
const full = opt['field-only'] ? 0 : 2;

function launch(id, index) {
  const home = join(work, id);
  mkdirSync(home, { mode: 0o700 });
  const child = spawn(opt.godot, [
    '--headless', '--max-fps', '60', '--path', root, '--log-file', join(home, 'engine.log'),
    'res://tests/kickoff_peer.tscn', '--', '--no-intro', '--server=' + server.url, '--as=' + id, '--squad=' + count,
    ...(opt.summit ? ['--summit'] : []), ...(index >= full ? ['--field-only'] : opt.quick ? ['--quick'] : []),
  ], { env: { ...process.env, HOME: home, CFFIXED_USER_HOME: home, XDG_DATA_HOME: home, XDG_CONFIG_HOME: home },
    stdio: ['ignore', 'pipe', 'pipe'] });
  const app = { child, id, log: '', exit: null };
  players.push(app);
  const read = b => { app.log += b.toString(); };
  child.stdout.on('data', read);
  child.stderr.on('data', read);
  child.on('error', e => { app.log += '\n' + e.message; app.exit = 1; });
  child.on('close', code => {
    app.exit = code ?? 1;
    writeFileSync(join(home, 'app.log'), app.log);
  });
  return app;
}

async function until(ready, label) {
  for (;;) {
    const problem = players.find(p => (p.exit !== null && p.exit !== 0) || /^(FAIL |SCRIPT ERROR:)/m.test(p.log));
    if (problem || performance.now() > due) {
      if (problem) console.error(problem.id, problem.log.split('\n').filter(l => /FAIL |SCRIPT ERROR:|^ERROR:|at: /i.test(l)).slice(-16).join('\n'));
      throw new Error((problem ? 'Player failed' : 'Timed out') + ' waiting for ' + label);
    }
    if (ready()) return;
    await sleep(30);
  }
}

let ok = false;
try {
  console.log('Starting', count, 'clients on', ref, 'with', full, opt.quick ? 'Friends shortcuts' : 'full club scenes');
  const captain = launch('alice', 0);
  await until(() => captain.log.includes('SEATED alice 0'), 'the host');
  console.log('Host ready');
  for (let i = 1; i < count; i++) launch(ids[i], i);
  await until(() => players.every(p => p.exit === 0), 'play and host handoff');
  const results = players.map(p => JSON.parse(p.log.match(/^RESULT (.+)$/m)[1]));
  for (const result of results) {
    console.log('slot', result.slot, result.id, 'moved', result.moved, 'm, tick', result.tick, 'frames', result.frames, 'goal', result.goal, 'captain', result.captain);
    assert.ok(result.verified);
  }
  assert.equal(new Set(results.map(r => r.slot)).size, count);
  assert.equal(new Set(results.slice(1).map(r => r.captain)).size, 1);
  assert.ok(results[1].captain !== 0);
  console.log('PASS independent controls and host handoff:', ref);
  ok = true;
} finally {
  for (const p of players) if (p.exit === null) p.child.kill();
  await server.close();
  office.close();
  if (opt.keep || !ok) console.log('Test logs:', work);
  else rmSync(work, { recursive: true });
}
