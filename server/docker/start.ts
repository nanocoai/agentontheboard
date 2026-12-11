// The image's start (server/Dockerfile runs it): two things a hosting platform may need, then the Office Server
// (src/main.ts) in this same process, with the same arguments.
//  1. A data folder the server can write. Started as root (Railway mounts its volumes for root, and
//     RAILWAY_RUN_UID=0 starts the image as root), it gives the folder to the image's `node` user (never following a
//     link in it: chown-tree.ts) and then runs as that user for good. Started as `node` (the image's user) on a
//     folder it cannot write, it says what to do and stops.
//  2. The office's public address. Without OFFICE_PUBLIC_URL it takes the platform's own: RENDER_EXTERNAL_URL on
//     Render, RAILWAY_PUBLIC_DOMAIN on Railway, FLY_APP_NAME on Fly.io (https://<app>.fly.dev). The setup link, the
//     GitHub App and the sign-in then use that address. A custom domain needs OFFICE_PUBLIC_URL.
import { accessSync, constants, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chownTree } from './chown-tree.ts';
import { log, errMsg } from '../src/log.ts';

const USER = 'node';
/** the server and the spec (/app in the image): never given to the node user, whatever the data folder is */
const APP = resolve(import.meta.dirname, '..', '..');
const HOST = /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/i;

const { values: a } = parseArgs({ options: { data: { type: 'string' } }, strict: false, allowPositionals: true });
const dataDir = resolve(typeof a.data === 'string' ? a.data : process.env.OFFICE_DATA_DIR || 'data');

/** The platform's public address, when OFFICE_PUBLIC_URL is not set: [address, the variable it came from]. */
function platformUrl(env: NodeJS.ProcessEnv): [string, string] | null {
  const render = env.RENDER_EXTERNAL_URL?.trim().replace(/\/+$/, '');
  if (render && /^https:\/\/[^/?#\s@]+$/.test(render) && HOST.test(render.slice(8))) return [render, 'RENDER_EXTERNAL_URL'];
  const railway = env.RAILWAY_PUBLIC_DOMAIN?.trim();
  if (railway && HOST.test(railway)) return [`https://${railway}`, 'RAILWAY_PUBLIC_DOMAIN'];
  const fly = env.FLY_APP_NAME?.trim();
  if (fly && /^[a-z0-9-]+$/i.test(fly)) return [`https://${fly.toLowerCase()}.fly.dev`, 'FLY_APP_NAME'];
  return null;
}

/** The image user's ids, from /etc/passwd. */
function userIds(name: string): { uid: number; gid: number } {
  const row = readFileSync('/etc/passwd', 'utf8').split('\n').find((l) => l.startsWith(`${name}:`))?.split(':');
  const uid = Number(row?.[2]), gid = Number(row?.[3]);
  if (!row || !Number.isInteger(uid) || !Number.isInteger(gid) || uid === 0) throw new Error(`no user ${name} in /etc/passwd`);
  return { uid, gid };
}

if (!process.env.OFFICE_PUBLIC_URL?.trim()) {
  const found = platformUrl(process.env);
  if (found) {
    process.env.OFFICE_PUBLIC_URL = found[0];
    log.info('the public address comes from the platform', { public_url: found[0], from: found[1] });
  } else if (process.env.RAILWAY_ENVIRONMENT_ID || process.env.RAILWAY_SERVICE_ID) {
    log.warn('Railway has no public domain for this service yet: generate one (the service\'s Settings, Networking), then redeploy');
  }
}

if (process.getuid?.() === 0) {
  try {
    const { uid, gid } = userIds(USER);
    mkdirSync(dataDir, { recursive: true });
    let changed = 0;
    try { changed = chownTree(dataDir, uid, gid, [APP]); } catch (e) { log.warn('could not give the data folder to the node user', { data: dataDir, error: errMsg(e) }); }
    if (!process.setgroups || !process.setgid || !process.setuid) throw new Error('this system cannot change the user');
    process.setgroups([gid]);
    process.setgid(gid);
    process.setuid(uid);
    if (process.getuid?.() !== uid || process.getgid?.() !== gid) throw new Error('the user did not change');
    process.env.HOME = `/home/${USER}`;
    process.env.USER = USER;
    log.info('started as root: the server runs as the node user', { data: dataDir, uid, changed });
  } catch (e) {
    process.stderr.write(`Started as root, but could not run as the ${USER} user: ${errMsg(e)}\n`);
    process.exit(2);
  }
}

try {
  mkdirSync(dataDir, { recursive: true });
  accessSync(dataDir, constants.W_OK | constants.X_OK);
} catch {
  const uid = process.getuid?.();
  process.stderr.write(`The data folder ${dataDir} cannot be written by this user (uid ${uid}). Give it to that user `
    + `(chown -R ${uid}:${uid} on the volume), or start the image as root once: it then gives the folder to the ${USER} `
    + 'user and runs as that user. On Railway, set RAILWAY_RUN_UID=0.\n');
  process.exit(2);
}

await import('../src/main.ts');
