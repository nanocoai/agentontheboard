// The example office as the README starts it (CI runs this; it needs Docker):
//   node server/docker/example.ts        docker compose -f server/compose.yaml up --build, and what somebody finds then
// It builds and gets healthy; only this computer reaches it; whoever opens it is Alice, somebody waits for her answer,
// she gives it in the office, and it is over; it stops cleanly. It has a project name and a port of its own, so an
// example that runs here already is left alone. OFFICE_PORT sets the port.
import { spawnSync } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'compose.yaml'), PROJECT = `office-example-${randomBytes(4).toString('hex')}`;
const PORT = process.env.OFFICE_PORT || String(randomInt(20000, 40000)), BASE = `http://localhost:${PORT}`;
interface Wait { id: string; from: string; to: string[]; reply?: { options: string[] } }
interface Feed { spec: string; viewer: { person: string; can: string[] }; waits: Wait[] }

/** One docker compose command on the example. What it says goes to this script's own output, but for `quiet`. */
function compose(args: string[], quiet = false): { ok: boolean; out: string } {
  const r = spawnSync('docker', ['compose', '-p', PROJECT, '-f', FILE, ...args], { encoding: 'utf8', env: { ...process.env, OFFICE_PORT: PORT }, stdio: ['ignore', quiet ? 'pipe' : 'inherit', 'inherit'] });
  return { ok: r.status === 0, out: (r.stdout || '').trim() };
}
function check(cond: unknown, what: string): asserts cond {
  if (!cond) throw new Error(what);
  process.stdout.write(`ok: ${what}\n`);
}
const feed = async (): Promise<Feed> => await (await fetch(`${BASE}/v0/feed`)).json() as Feed;
async function until<T>(what: string, get: (f: Feed) => T | undefined | false): Promise<T> {
  for (let i = 0; i < 90; i++) {
    const v = get(await feed());
    if (v) return v;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`not in 45 seconds: ${what}`);
}

let failed = false;
try {
  check(compose(['up', '--build', '--detach', '--wait', '--wait-timeout', '240']).ok, 'docker compose up --build: it builds, starts and is healthy');
  const at = compose(['port', 'office', '8080'], true).out;
  check(at === `127.0.0.1:${PORT}`, `only this computer reaches it (${at})`);
  const page = await fetch(`${BASE}/world`), html = await page.text();
  check(page.status === 200 && /\/world\/[a-f0-9]{16}\/$/.test(page.url) && /<script\b[^>]*\ssrc="\.\/[^"]+\.js"/.test(html), `the office opens (${new URL(page.url).pathname})`);
  const { spec, viewer } = await feed();
  check(viewer.person === 'alice' && ['launch', 'buy', 'buy_home', 'ping', 'reply'].every((x) => viewer.can.includes(x)), 'whoever opens it is Alice, and may build, buy, ping and answer');
  const asks = (f: Feed): Wait | undefined => f.waits.find((w) => w.to.includes('alice') && w.reply?.options.includes('yes'));
  const wait = await until('somebody asks Alice something', asks);
  check(wait, `${wait.from} waits for her answer`);
  const answer = await (await fetch(`${BASE}/v0/actions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ spec, id: `example-${PROJECT}`, type: 'reply', wait: wait.id, choice: 'yes' }) })).json() as { ok: boolean };
  check(answer.ok && await until('the wait is over', (f) => !asks(f)), 'she answers, and nobody waits for her any more');
  const t = Date.now();
  check(compose(['stop', '--timeout', '10']).ok && Date.now() - t < 9000, `it stops cleanly (${((Date.now() - t) / 1000).toFixed(1)} s)`);
} catch (e) {
  failed = true;
  process.stderr.write(`FAILED: ${(e as Error).message}\n`);
  compose(['logs', '--tail', '200']);
} finally {
  compose(['down', '--volumes', '--timeout', '5']);
}
process.exit(failed ? 1 : 0);
