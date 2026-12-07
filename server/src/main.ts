#!/usr/bin/env node
// Office Server entry point.
//   node src/main.ts --config office.yaml [--port 8080] [--host 0.0.0.0] [--data ./data]
//   node src/main.ts --config office.yaml --check   (validate the config and exit)
//   node src/main.ts --config office.yaml --once    (sync every source once, print a summary, exit)
import { parseArgs } from 'node:util';
import { loadConfig, ConfigError } from './config.ts';
import { Office } from './office.ts';
import { startServer } from './http.ts';
import { startSeeder } from './demo.ts';
import { log, errMsg } from './log.ts';

const { values: a } = parseArgs({
  options: {
    config: { type: 'string', short: 'c' }, port: { type: 'string', short: 'p' }, host: { type: 'string' },
    data: { type: 'string' }, check: { type: 'boolean' }, once: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  },
});
if (a.help) {
  process.stdout.write('Usage: node src/main.ts --config office.yaml [--port N] [--host H] [--data DIR] [--check] [--once]\n');
  process.exit(0);
}
const path = a.config || process.env.OFFICE_CONFIG || 'office.yaml';
try {
  const cfg = loadConfig(path);
  if (a.check) {
    process.stdout.write(`ok: ${cfg.office.name} · ${cfg.people.length} people · ${cfg.sources.length} sources · auth ${cfg.auth.type}\n`);
    process.exit(0);
  }
  const office = new Office(cfg, { dataDir: a.data || process.env.OFFICE_DATA_DIR });
  if (a.once) {
    await office.syncAll();
    const b = office.balances();
    process.stdout.write(JSON.stringify({ cursor: office.cursor(), open_waits: office.openWaits().length, people: Object.fromEntries([...b].map(([p, x]) => [p, { xp: x.xp, coins: x.coins, level: x.level.n }])) }, null, 1) + '\n');
    office.close();
    process.exit(0);
  }
  const port = a.port ? Number(a.port) : process.env.PORT ? Number(process.env.PORT) : undefined;
  const srv = await startServer(office, { port, host: a.host });
  office.start();
  log.info('office server started', { office: cfg.office.id, url: srv.url, sources: cfg.sources.length, auth: cfg.auth.type });
  const stopSeeder = cfg.demo?.seeder ? startSeeder(cfg, srv.url, () => office.now()) : () => {};
  const stop = async (sig: string) => {
    log.info('stopping', { signal: sig });
    stopSeeder();
    await srv.close();
    office.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void stop('SIGTERM'));
  process.on('SIGINT', () => void stop('SIGINT'));
} catch (e) {
  if (e instanceof ConfigError) { process.stderr.write(e.message + '\n'); process.exit(2); }
  log.error('server failed to start', { error: errMsg(e) });
  process.exit(1);
}
