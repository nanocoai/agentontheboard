// What the server keeps for itself: the GitHub App's keys (github-app.json), the key that signs sign-in tokens
// (signing-key.pem), the key of the pages' sign-in tokens (page-tokens.key) and the setup state with its one-time code
// (setup.json). Nothing here is ever logged, served, or written into office.yaml. On Node they are files under
// <data>/secrets (FileSecrets): the folder is 0700 and every file 0600. A runtime without files keeps them in its own
// storage behind the same SecretStore.
import { mkdirSync, readFileSync, writeFileSync, renameSync, rmSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

/** The server's own secrets, by name (lower case letters, digits, dots, dashes and underscores). */
export interface SecretStore {
  /** The secret, or null when there is none. */
  read(name: string): string | null;
  /** The secret as JSON, or null when there is none; throws when it is not JSON. */
  readJson<T>(name: string): T | null;
  /** Keeps the secret whole, in place of what was there. */
  write(name: string, data: string): void;
  writeJson(name: string, v: unknown): void;
  /** Forgets the secret (nothing happens when there is none). */
  remove(name: string): void;
}

/** Node: one file per secret under <data>/secrets. */
export class FileSecrets implements SecretStore {
  readonly dir: string;
  constructor(dataDir: string) { this.dir = join(dataDir, 'secrets'); }

  path(name: string): string {
    if (!/^[a-z0-9][a-z0-9._-]*$/.test(name)) throw new Error(`bad secret file name ${name}`);
    return join(this.dir, name);
  }
  read(name: string): string | null {
    try { return readFileSync(this.path(name), 'utf8'); }
    catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw e; }
  }
  readJson<T>(name: string): T | null {
    const s = this.read(name);
    if (s === null) return null;
    try { return JSON.parse(s) as T; } catch { throw new Error(`${this.path(name)} is not valid JSON`); }
  }
  /** Writes a file whole (a temporary file renamed over it), readable by this user only. */
  write(name: string, data: string): void {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    try { chmodSync(this.dir, 0o700); } catch { /* a mounted folder may refuse; the files are 0600 anyway */ }
    const p = this.path(name), tmp = `${p}.${randomBytes(6).toString('hex')}.tmp`;
    writeFileSync(tmp, data, { mode: 0o600, flag: 'wx' });
    renameSync(tmp, p);
  }
  writeJson(name: string, v: unknown): void { this.write(name, JSON.stringify(v, null, 1) + '\n'); }
  remove(name: string): void { rmSync(this.path(name), { force: true }); }
}
