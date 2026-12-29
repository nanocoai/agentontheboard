#!/usr/bin/env node
// Office Server entry point.
//   node src/main.ts [--data ./data]                (no office.yaml yet: setup mode, see below)
//   node src/main.ts --config office.yaml [--port 8080] [--host 0.0.0.0] [--data ./data]
//   node src/main.ts --config office.yaml --check   (validate the config and exit)
//   node src/main.ts --config office.yaml --once    (sync every source once, print a summary, exit)
//   --play <dir> (or OFFICE_PLAY_DIR): the app's web build to serve at /play, the office in a browser (play.ts; the
//   image has one in /app/play; for local work the export's folder, client/build/web)
//   --world <dir> (or OFFICE_WORLD_DIR): the Tower to serve at /world, the office's page in a browser (world-page.ts;
//   the image has it in /app/world; for local work web/public)
//   --padel <dir>, --soccer <dir> (or OFFICE_PADEL_DIR, OFFICE_SOCCER_DIR): the page that a padel or a soccer club serves
//   at /world (web/clubs; the image has them in /app/padel and /app/soccer)
//   --class <dir> (or OFFICE_CLASS_DIR): the page that a classroom serves at /world, to its signed-in members only
//   (world-page.ts; the image has none)
// The config is --config (or OFFICE_CONFIG) when that file exists, else ./office.yaml when no config was named,
// else the one the setup page wrote (<data>/office.yaml). With none of them the server starts in setup mode: it
// prints one link with a one-time code (OFFICE_PUBLIC_URL, else this computer's address), the first admin sets the
// office up in the browser, and the server goes on as the office without a restart (setup.ts).
import { parseArgs } from 'node:util';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadConfig, ConfigError } from './config.ts';
import { Office } from './office.ts';
import { startServer, officeApp, serve, warnNoPublicUrl, PROXY_WARNING } from './http.ts';
import { proxiedWithoutTrust, isLoopbackHost } from './web.ts';
import { createSetup } from './setup.ts';
import { loadPlay } from './play.ts';
import { loadPage, type WorldBuild } from './world-page.ts';
import { THEME_PAGE } from './world.ts';
import type { WorldPage } from './page-files.ts';
import { watchReach } from './reach.ts';
import { startSeeder } from './demo.ts';
import { log, errMsg } from './log.ts';

const { values: a } = parseArgs({
  options: {
    config: { type: 'string', short: 'c' }, port: { type: 'string', short: 'p' }, host: { type: 'string' },
    data: { type: 'string' }, check: { type: 'boolean' }, once: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
    play: { type: 'string' }, world: { type: 'string' }, padel: { type: 'string' }, soccer: { type: 'string' }, class: { type: 'string' },
  },
});
if (a.help) {
  process.stdout.write('Usage: node src/main.ts [--config office.yaml] [--port N] [--host H] [--data DIR] [--play DIR] [--world DIR] [--padel DIR] [--soccer DIR] [--class DIR] [--check] [--once]\n'
    + 'Without a config the server starts in setup mode and prints a link to set the office up in the browser.\n');
  process.exit(0);
}
const named = a.config || process.env.OFFICE_CONFIG;
const dataDir = resolve(a.data || process.env.OFFICE_DATA_DIR || 'data');
const written = join(dataDir, 'office.yaml');
const path = named && existsSync(named) ? named : !named && existsSync('office.yaml') ? 'office.yaml' : existsSync(written) ? written : null;
// the setup page's office.yaml keeps its store next to it, in the data folder (however its path was written)
const officeData = a.data || process.env.OFFICE_DATA_DIR || (path && resolve(path) === written ? dataDir : undefined);
const port = a.port ? Number(a.port) : process.env.PORT ? Number(process.env.PORT) : undefined;
try {
  if (!path && (a.check || a.once)) throw new ConfigError(`config not found: ${resolve(named || 'office.yaml')} (start the server without --check or --once to set the office up in the browser)`);
  if (!path) await setupMode();
  else await officeMode(path);
} catch (e) {
  if (e instanceof ConfigError) { process.stderr.write(e.message + '\n'); process.exit(2); }
  log.error('server failed to start', { error: errMsg(e) });
  process.exit(1);
}

async function officeMode(file: string): Promise<void> {
  const cfg = loadConfig(file);
  if (a.check) {
    process.stdout.write(`ok: ${cfg.office.name} · ${cfg.people.length} people · ${cfg.sources.length} sources · auth ${cfg.auth.type}\n`);
    process.exit(0);
  }
  const office = new Office(cfg, { dataDir: officeData });
  if (a.once) {
    await office.syncAll();
    const b = office.balances();
    process.stdout.write(JSON.stringify({ cursor: office.cursor(), open_waits: office.openWaits().length, people: Object.fromEntries([...b].map(([p, x]) => [p, { xp: x.xp, coins: x.coins, level: x.level.n }])) }, null, 1) + '\n');
    office.close();
    process.exit(0);
  }
  if (cfg.auth.type === 'github' && !office.githubApp()) log.warn('auth github: no installed GitHub App in the data folder (secrets/github-app.json); nobody can sign in', { data: office.dataDir });
  const srv = await startServer(office, { port, host: a.host, play: loadPlay(playDir()), world: worldPage(THEME_PAGE[cfg.world.theme]) });
  office.start();
  log.info('office server started', { office: cfg.office.id, url: srv.url, sources: cfg.sources.length, auth: cfg.auth.type });
  const stopSeeder = cfg.demo?.seeder ? startSeeder(cfg, srv.url, () => office.now()) : () => {};
  onStop(async () => { stopSeeder(); await srv.close(); office.close(); });
}

async function setupMode(): Promise<void> {
  // a new deploy starts here: the office.yaml it names comes from the setup page
  if (named) log.info('No office.yaml yet, so the setup page is on.', { config: resolve(named), writes: written });
  const publicUrl = process.env.OFFICE_PUBLIC_URL?.trim().replace(/\/+$/, '') || undefined;
  if (publicUrl && !/^https?:\/\/[^/?#\s]+$/.test(publicUrl)) throw new ConfigError(`OFFICE_PUBLIC_URL must be an address like https://office.example.com (no path): ${publicUrl}`);
  const downloadUrl = process.env.OFFICE_DOWNLOAD_URL?.trim() || undefined;
  if (downloadUrl && !/^https?:\/\/\S+$/.test(downloadUrl)) throw new ConfigError(`OFFICE_DOWNLOAD_URL must be an http(s) address: ${downloadUrl}`);
  let office: Office | null = null;
  const trustProxy = process.env.OFFICE_TRUST_PROXY === '1';
  // where the proxy puts the caller's address (server.client_ip_header or server.proxy_hops; web.ts clientIp)
  const clientIpHeader = process.env.OFFICE_CLIENT_IP_HEADER?.trim() || undefined;
  const hops = process.env.OFFICE_PROXY_HOPS?.trim() || undefined;
  const proxyHops = hops ? Number(hops) : undefined;
  if (clientIpHeader && !/^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/.test(clientIpHeader)) throw new ConfigError(`OFFICE_CLIENT_IP_HEADER must be a header name, such as Fly-Client-IP: ${clientIpHeader}`);
  if (clientIpHeader && /^(x-forwarded-for|forwarded)$/i.test(clientIpHeader)) throw new ConfigError(`OFFICE_CLIENT_IP_HEADER: ${clientIpHeader} is a list that callers can add to. Leave OFFICE_CLIENT_IP_HEADER out: the office then takes the entry the proxy added (OFFICE_PROXY_HOPS).`);
  if (hops && !(Number.isInteger(proxyHops) && proxyHops! >= 1 && proxyHops! <= 10)) throw new ConfigError(`OFFICE_PROXY_HOPS must be a whole number from 1 to 10: ${hops}`);
  if ((clientIpHeader || hops) && !trustProxy) throw new ConfigError('OFFICE_CLIENT_IP_HEADER and OFFICE_PROXY_HOPS are for a proxy the office trusts: set OFFICE_TRUST_PROXY=1 too');
  if (clientIpHeader && hops) throw new ConfigError('Set OFFICE_CLIENT_IP_HEADER or OFFICE_PROXY_HOPS, not both');
  if (publicUrl && proxiedWithoutTrust(publicUrl, trustProxy)) log.warn(PROXY_WARNING, { public_url: publicUrl });
  // (the setup page makes an office, never a club or a classroom)
  const play = loadPlay(playDir()), world = worldPage('tower');
  const setup = createSetup({
    dataDir, configPath: written, publicUrl, trustProxy, clientIpHeader, proxyHops,
    githubWeb: process.env.OFFICE_GITHUB_URL || undefined, githubApi: process.env.OFFICE_GITHUB_API_URL || undefined,
    downloadUrl, play: !!play, world: !!world,
    onDone: (file) => {
      // the same server goes on as the office: no restart (the browser that finished setup still gets its done page)
      const cfg = loadConfig(file);
      office = new Office(cfg, { dataDir });
      srv.use(setup.withDonePage(officeApp(office, { play, world })));
      office.start();
      warnNoPublicUrl(office);
      log.info('office server started', { office: cfg.office.id, url: srv.url, sources: cfg.sources.length, auth: cfg.auth.type });
    },
  });
  const srv = await serve(setup.app, { port: port ?? 8080, host: a.host ?? '0.0.0.0' });
  const listen = new URL(srv.url);
  const base = publicUrl || `http://${listen.hostname === '127.0.0.1' ? 'localhost' : listen.hostname}:${listen.port}`;
  // listening: where this process listens (inside a container: not the address people use; the link below has that)
  log.info('setup mode: no office.yaml yet', { listening: srv.url, public_url: publicUrl || null, writes: written });
  if (!publicUrl && !isLoopbackHost(a.host ?? '0.0.0.0')) log.info('setup: OFFICE_PUBLIC_URL is not set, so the link below has this computer\'s address. On a server, set OFFICE_PUBLIC_URL to the https address your team will use, and restart: GitHub sends people back to the address the setup was opened at.');
  // the one place the code is shown: on the operator's terminal. It works once (the first browser), and each start in
  // setup mode makes a new one
  process.stdout.write(`\nOpen ${base}/setup?code=${setup.code} to set up your office\n(the link works once, in one browser. Each start of the server prints a new link and ends the old one; the answers so far are kept.)\n\n`);
  // is the link's address this server? (a missing DNS record, a closed port, no certificate yet): the log says
  const stopReach = publicUrl && process.env.OFFICE_REACH_CHECK !== '0' ? watchReach({ base: publicUrl, token: setup.ping, seen: () => setup.pings, stopWhen: () => setup.opened || setup.done }) : () => {};
  onStop(async () => { stopReach(); await srv.close(); (office as Office | null)?.close(); });
}

/** The web build's folder: --play, else OFFICE_PLAY_DIR (the image sets /app/play), else none. */
function playDir(): string | undefined {
  return a.play || process.env.OFFICE_PLAY_DIR?.trim() || undefined;
}
/** The page at /world, from the folder that its option or else its variable names (the image sets those of the Tower and
 *  of the clubs), else none. */
function worldPage(page: WorldPage): WorldBuild | null {
  const [option, variable] = { tower: [a.world, 'OFFICE_WORLD_DIR'], padel: [a.padel, 'OFFICE_PADEL_DIR'], soccer: [a.soccer, 'OFFICE_SOCCER_DIR'], class: [a.class, 'OFFICE_CLASS_DIR'] }[page] as [string | undefined, string];
  return loadPage(page, option || process.env[variable]?.trim() || undefined);
}

function onStop(fn: () => Promise<void>): void {
  const stop = async (sig: string) => {
    log.info('stopping', { signal: sig });
    await fn();
    process.exit(0);
  };
  process.on('SIGTERM', () => void stop('SIGTERM'));
  process.on('SIGINT', () => void stop('SIGINT'));
}
