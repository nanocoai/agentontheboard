// The deploy templates (deploy/): each one builds server/Dockerfile, keeps the data folder (/data) on a volume or a
// disk that survives restarts, sets OFFICE_TRUST_PROXY=1 for the proxy in front of the server and says where that
// proxy puts the caller's address, and checks /healthz where the platform has a check. Render's render.yaml and
// Compose's file are read as YAML, Fly's fly.toml with a small TOML reader, and Railway's .railway/railway.ts is run
// with stand-ins for Railway's builders. The image declares no VOLUME (Railway refuses a Dockerfile with one).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import YAML from 'yaml';
import { ROOT } from './helpers.ts';

const REPO = resolve(ROOT, '..');
const DEPLOY = join(REPO, 'deploy');
const DOCKERFILE = join(REPO, 'server', 'Dockerfile');
type Obj = Record<string, unknown>;
/** Where each platform's proxy puts the caller's address (web.ts clientIp): its docs, and the guide's table. */
const CLIENT_IP = { render: 'CF-Connecting-IP', railway: 'X-Real-IP', fly: 'Fly-Client-IP' };

/** The part of TOML that fly.toml uses: [tables], [[arrays of tables]], key = "string" | integer | boolean. */
function toml(text: string): Obj {
  const root: Obj = {};
  let cur = root;
  const walk = (path: string[], array: boolean): Obj => {
    let o = root;
    path.forEach((k, i) => {
      const last = i === path.length - 1;
      if (last && array) { const list = (o[k] ??= []) as Obj[]; list.push({}); o = list[list.length - 1]; return; }
      const next = o[k] ?? {};
      o[k] = next;
      o = Array.isArray(next) ? next[next.length - 1] : next as Obj;
    });
    return o;
  };
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+#[^"]*$/, '').replace(/^\s*#.*$/, '').trim();
    if (!line) continue;
    let m = /^\[\[([\w.-]+)\]\]$/.exec(line) || /^\[([\w.-]+)\]$/.exec(line);
    if (m) { cur = walk(m[1].split('.'), line.startsWith('[[')); continue; }
    m = /^([\w-]+)\s*=\s*(.+)$/.exec(line);
    assert.ok(m, `fly.toml: a line this reader does not know: ${line}`);
    const v = m[2];
    cur[m[1]] = /^".*"$/.test(v) ? v.slice(1, -1) : /^-?\d+$/.test(v) ? Number(v) : v === 'true' ? true : v === 'false' ? false : assert.fail(`fly.toml: a value this reader does not know: ${v}`);
  }
  return root;
}

test('Render: a Docker web service with a disk at /data, the proxy setting and the health check', () => {
  const doc = YAML.parse(readFileSync(join(DEPLOY, 'render', 'render.yaml'), 'utf8')) as { services: Obj[] };
  assert.equal(doc.services.length, 1);
  const s = doc.services[0] as { name: string; type: string; runtime: string; plan: string; dockerfilePath: string; dockerContext: string; healthCheckPath: string; autoDeployTrigger: string; disk: { name: string; mountPath: string; sizeGB: number }; envVars: Array<{ key: string; value: unknown }> };
  assert.deepEqual([s.type, s.runtime], ['web', 'docker']);
  assert.equal(resolve(REPO, s.dockerContext), REPO);
  assert.equal(resolve(REPO, s.dockerContext, s.dockerfilePath), DOCKERFILE);
  assert.equal(s.disk.mountPath, '/data');
  assert.ok(s.disk.sizeGB >= 1);
  assert.equal(s.plan, 'starter', 'a disk needs a paid instance type (the README says starter)');
  assert.equal(s.disk.name, 'office-data');
  assert.equal(s.healthCheckPath, '/healthz');
  assert.equal(s.autoDeployTrigger, 'off', 'updates are the owner\'s choice, after a backup');
  const env = Object.fromEntries(s.envVars.map((e) => [e.key, e.value]));
  assert.deepEqual(env, { OFFICE_TRUST_PROXY: '1', OFFICE_CLIENT_IP_HEADER: CLIENT_IP.render, PORT: '8080' }, 'the address comes from RENDER_EXTERNAL_URL; Cloudflare, in front of Render, sets CF-Connecting-IP');
  assert.equal(s.disk.sizeGB, 1);
  assert.equal(s.name, 'agent-office');
});

test('Fly.io: a volume at /data, the proxy setting, port 8080 with HTTPS and the health check', () => {
  const dir = join(DEPLOY, 'fly');
  const t = toml(readFileSync(join(dir, 'fly.toml'), 'utf8')) as { build: Obj; env: Obj; mounts: Obj[]; http_service: Obj & { checks: Obj[] }; primary_region: string; vm: Obj[] };
  assert.equal(resolve(dir, String(t.build.dockerfile)), DOCKERFILE, 'paths in fly.toml are relative to it');
  assert.equal(resolve(dir, String(t.build.ignorefile)), join(REPO, 'server', 'Dockerfile.dockerignore'));
  assert.ok(existsSync(resolve(dir, String(t.build.ignorefile))));
  assert.deepEqual(t.mounts.map((m) => m.destination), ['/data']);
  assert.ok(t.primary_region, 'the first deploy makes the volume in primary_region');
  assert.deepEqual(t.env, { OFFICE_TRUST_PROXY: '1', OFFICE_CLIENT_IP_HEADER: CLIENT_IP.fly }, 'the address comes from FLY_APP_NAME; Fly\'s last X-Forwarded-For entry is the app\'s own address');
  assert.deepEqual(t.mounts, [{ source: 'office_data', destination: '/data', initial_size: '1gb' }], 'the README: a 1 GB volume');
  assert.deepEqual(t.vm, [{ size: 'shared-cpu-1x', memory: '512mb' }]);
  assert.equal(t.http_service.internal_port, 8080);
  assert.equal(t.http_service.force_https, true);
  assert.equal(t.http_service.auto_stop_machines, 'off');
  assert.equal(t.http_service.auto_start_machines, true);
  assert.equal(t.http_service.min_machines_running, 1, 'one machine: the volume belongs to one machine');
  assert.deepEqual(t.http_service.checks, [{ grace_period: '10s', interval: '30s', method: 'GET', path: '/healthz', timeout: '5s' }]);
});

test('Railway: the Dockerfile build, a volume at /data, root at the start, the proxy setting and the health check', async () => {
  // .railway/railway.ts imports Railway's builders (the npm package railway); stand-ins keep what they are given
  const tmp = mkdtempSync(join(tmpdir(), 'office-railway-'));
  writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
  writeFileSync(join(tmp, 'iac.mjs'), `export const defineRailway = (f) => f;
export const project = (name, d) => ({ name, ...d });
export const service = (name, c) => ({ type: 'service', name, ...c });
export const volume = (name, c) => ({ type: 'volume', name, ...c });
export const github = (repo, o) => ({ type: 'github', repo, ...o });
`);
  const src = readFileSync(join(DEPLOY, 'railway', '.railway', 'railway.ts'), 'utf8');
  assert.match(src, /from 'railway\/iac';/);
  writeFileSync(join(tmp, 'railway.ts'), src.replace(/from 'railway\/iac';/, `from ${JSON.stringify(pathToFileURL(join(tmp, 'iac.mjs')).href)};`));
  const program = (await import(pathToFileURL(join(tmp, 'railway.ts')).href)).default as () => { resources: Obj[] };
  const def = program();
  const svc = def.resources.find((r) => r.type === 'service') as { source: { type: string; repo: string }; build: { builder: string; dockerfilePath: string }; healthcheck: string; deploy: { requiredMountPath: string }; env: Obj; volumeMounts: Record<string, Obj> };
  const vol = def.resources.find((r) => r.type === 'volume');
  assert.equal(svc.source.type, 'github');
  assert.equal(svc.build.builder, 'DOCKERFILE');
  assert.equal(join(REPO, svc.build.dockerfilePath), DOCKERFILE);
  assert.ok(vol, 'the volume is a resource of the project');
  assert.deepEqual(Object.keys(svc.volumeMounts), ['/data']);
  assert.equal(svc.volumeMounts['/data'], vol);
  assert.equal(svc.deploy.requiredMountPath, '/data');
  // RAILWAY_RUN_UID: Railway mounts volumes for root, so the image starts as root and runs the server as node; the
  // address comes from RAILWAY_PUBLIC_DOMAIN; Railway's edge sets X-Real-IP to the caller's address
  assert.deepEqual(svc.env, { OFFICE_TRUST_PROXY: '1', OFFICE_CLIENT_IP_HEADER: CLIENT_IP.railway, RAILWAY_RUN_UID: '0', PORT: '8080' });
  assert.equal(svc.healthcheck, '/healthz');
  // the public repository (the site links it) and its branch
  const { repo } = JSON.parse(readFileSync(join(REPO, 'site', 'site.config.json'), 'utf8')) as { repo: string };
  assert.deepEqual([`https://github.com/${svc.source.repo}`, (svc.source as Obj).branch], [repo, 'main'], 'the public repository');
  // the names the README's commands use
  assert.deepEqual([(def as unknown as { name: string }).name, (svc as unknown as { name: string }).name, (vol as { name: string }).name], ['agent-office', 'agent-office', 'office-data']);
  assert.equal((vol as { sizeMB: number }).sizeMB, 1024);
  assert.deepEqual(JSON.parse(readFileSync(join(DEPLOY, 'railway', 'package.json'), 'utf8')), {
    name: 'agent-office-railway', private: true, type: 'module', description: 'Railway Infrastructure as Code for one Office Server (.railway/railway.ts)',
    license: 'Apache-2.0', devDependencies: { railway: '3.20.3' },
  });
  // the lockfile: the same version, each package from npm's registry with the hash npm publishes for it
  const lock = JSON.parse(readFileSync(join(DEPLOY, 'railway', 'package-lock.json'), 'utf8')) as { packages: Record<string, { version?: string; resolved?: string; integrity?: string; devDependencies?: Obj }> };
  assert.deepEqual(lock.packages[''].devDependencies, { railway: '3.20.3' });
  const published: Record<string, [string, string]> = {
    railway: ['3.20.3', 'sha512-60vn4PjzEtxQnxem1PElXttsvyT+kypTAcgHtxkOAuVMn5F2+75uCXQCZDXuqdeFawOBnhynYOgzX5EoUHj+uw=='],
    '@graphql-typed-document-node/core': ['3.2.0', 'sha512-mB9oAsNCm9aM3/SOv4YtBMqZbYj10R7dkq8byBqxGY/ncFwhf2oQzMV+LCRlWoDSEBJ3COiR1yeDvMtsoOsuFQ=='],
    graphql: ['16.15.0', 'sha512-32kz9FecohDiC/tgcViwnRXM7HFBVTPiW7pHO+DikKOI5KjhU/jNULOReXsrFqt2WAYbE9xFXsTffJw6iTO8qw=='],
  };
  const pkgs = Object.entries(lock.packages).filter(([k]) => k);
  assert.deepEqual(pkgs.map(([k]) => k.replace(/^node_modules\//, '')).sort(), Object.keys(published).sort());
  for (const [k, p] of pkgs) {
    const name = k.replace(/^node_modules\//, ''), [version, integrity] = published[name];
    assert.deepEqual([p.version, p.resolved, p.integrity], [version, `https://registry.npmjs.org/${name}/-/${name.split('/').pop()}-${version}.tgz`, integrity], name);
  }
});

test('Compose: the office behind Caddy only, locked down, its data in a volume at /data, the proxy setting and the address', () => {
  const dir = join(DEPLOY, 'compose');
  const doc = YAML.parse(readFileSync(join(dir, 'compose.yaml'), 'utf8')) as { name: string; services: Record<string, Obj>; volumes: Obj };
  const office = doc.services.office as { build: { context: string; dockerfile: string }; image: string; environment: Obj; volumes: string[]; ports?: unknown; read_only: unknown; tmpfs: unknown; cap_drop: unknown; security_opt: unknown; restart: unknown };
  const caddy = doc.services.caddy as { image: string; environment: Obj; ports: string[]; volumes: string[]; depends_on: unknown; restart: unknown };
  assert.deepEqual(Object.keys(doc.services).sort(), ['caddy', 'office']);
  assert.equal(doc.name, 'agent-office', 'the backup steps name the volume agent-office_office-data');
  assert.equal(resolve(dir, office.build.context), REPO);
  assert.equal(resolve(dir, office.build.context, office.build.dockerfile), DOCKERFILE);
  assert.equal(office.image, 'agent-office-server:local');
  assert.deepEqual(office.volumes, ['office-data:/data']);
  // OFFICE_TRUST_PROXY: every call comes through Caddy, which puts the caller's address last in X-Forwarded-For (and
  // drops a caller's own), so no client_ip_header
  assert.deepEqual(office.environment, { OFFICE_PUBLIC_URL: 'https://${OFFICE_DOMAIN:?set OFFICE_DOMAIN in .env}', OFFICE_TRUST_PROXY: '1' });
  // the server read-only, with no Linux capabilities and no way to gain any, restarted when it stops (README: What it sets)
  assert.deepEqual([office.read_only, office.tmpfs, office.cap_drop, office.security_opt, office.restart], [true, ['/tmp'], ['ALL'], ['no-new-privileges:true'], 'unless-stopped']);
  assert.equal(office.ports, undefined, 'only Caddy publishes ports, so every call comes through it');
  assert.equal(Object.values(doc.services).filter((s) => 'ports' in s).length, 1);
  assert.match(caddy.image, /^caddy:[\w.-]+@sha256:[0-9a-f]{64}$/);
  assert.deepEqual(caddy.environment, { OFFICE_DOMAIN: '${OFFICE_DOMAIN:?set OFFICE_DOMAIN in .env}' }, 'the Caddyfile\'s site address');
  assert.deepEqual(caddy.ports, ['80:80', '443:443', '443:443/udp']);
  // the certificate and Caddy's state survive a restart (else Let's Encrypt's limits are soon reached)
  assert.deepEqual(caddy.volumes, ['./Caddyfile:/etc/caddy/Caddyfile:ro', 'caddy-data:/data', 'caddy-config:/config']);
  assert.deepEqual([caddy.depends_on, caddy.restart], [['office'], 'unless-stopped']);
  assert.deepEqual(Object.keys(doc.volumes).sort(), ['caddy-config', 'caddy-data', 'office-data']);
  const caddyfile = readFileSync(join(dir, 'Caddyfile'), 'utf8');
  assert.deepEqual(caddyfile.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')), ['{$OFFICE_DOMAIN} {', '\treverse_proxy office:8080', '}'],
    'no trusted_proxies: Caddy then drops a caller\'s own X-Forwarded-For, and its one entry is the caller');
  assert.match(readFileSync(join(dir, '.env.example'), 'utf8'), /^OFFICE_DOMAIN=\S+$/m);
});

test('each platform has its README, and the image these templates build serves /healthz on 8080', () => {
  for (const p of ['render', 'railway', 'fly', 'compose']) assert.ok(existsSync(join(DEPLOY, p, 'README.md')), `deploy/${p}/README.md`);
  assert.ok(existsSync(join(DEPLOY, 'README.md')) && existsSync(join(DEPLOY, 'LICENSE')));
  const df = readFileSync(DOCKERFILE, 'utf8');
  assert.match(df, /^ENV [\s\S]*?PORT=8080$/m);
  assert.doesNotMatch(df, /^\s*VOLUME\b/m, 'Railway refuses a Dockerfile with VOLUME; each template mounts its own at /data');
  assert.match(df, /^ENV [\s\S]*?OFFICE_DATA_DIR=\/data \\$/m);
  assert.match(df, /^USER node$/m);
  assert.match(df, /^HEALTHCHECK [\s\S]*?\/healthz/m);
  assert.match(df, /^CMD \["node", "docker\/start\.ts"/m);
  // the image's start and every file it imports from docker/ (a missing one stops every start)
  const start = join(dirname(DOCKERFILE), 'docker', 'start.ts');
  const local = [...readFileSync(start, 'utf8').matchAll(/^import [^;]*? from '\.\/([\w.-]+\.ts)';$/gm)].map((m) => m[1]);
  assert.ok(local.includes('chown-tree.ts'));
  const copied = /^COPY (server\/docker\/\S+(?: server\/docker\/\S+)*) \.\/docker\/$/m.exec(df);
  assert.ok(copied, 'the Dockerfile copies the start files to ./docker/');
  assert.deepEqual(copied[1].split(' ').map((f) => f.replace('server/docker/', '')).sort(), ['start.ts', ...local].sort());
  for (const f of ['start.ts', ...local]) assert.ok(existsSync(join(dirname(start), f)), f);
});

test('one word starts the example office from the image, and compose.yaml says that word', () => {
  const df = readFileSync(DOCKERFILE, 'utf8'), demo = readFileSync(join(dirname(DOCKERFILE), 'docker', 'demo.sh'), 'utf8');
  assert.match(df, /^COPY --chmod=755 server\/docker\/demo\.sh \/usr\/local\/bin\/demo$/m);
  assert.ok(demo.startsWith('#!/bin/sh\n'), 'the image has no other shell');
  const run = /^exec node \/app\/server\/(\S+) --config \/app\/server\/(\S+) --host 0\.0\.0\.0 "\$@"$/m.exec(demo);
  assert.ok(run, 'the last line starts the server, with whatever else is said');
  for (const f of run.slice(1)) assert.ok(existsSync(join(dirname(DOCKERFILE), f)), f);
  const doc = YAML.parse(readFileSync(join(dirname(DOCKERFILE), 'compose.yaml'), 'utf8')) as { services: Record<string, Obj> };
  assert.deepEqual(doc.services.office.command, ['demo']);
});

test('the image\'s download link (the done page and the invite page) is the project page\'s list of the apps', () => {
  const df = readFileSync(DOCKERFILE, 'utf8');
  const site = JSON.parse(readFileSync(join(REPO, 'site', 'site.config.json'), 'utf8')) as { site_url: string };
  assert.match(df, new RegExp(`^ENV [\\s\\S]*?OFFICE_DOWNLOAD_URL=${site.site_url.replace(/[.]/g, '\\.')}/#apps \\\\$`, 'm'));
  assert.match(readFileSync(join(REPO, 'site', 'src', 'index.html'), 'utf8'), /<(?:details|p) (?:[^>]* )?id="apps"/, 'the page answers that question');
});
