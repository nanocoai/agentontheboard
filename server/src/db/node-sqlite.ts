// The SQL driver (driver.ts) on node:sqlite: one database file in WAL mode, or ':memory:'. Node only: node:sqlite does
// not run in a Durable Object (it is a stub there), and a World opens no store through this file.
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { Buffer } from 'node:buffer';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { bindable, type SqlDriver, type SqlLimits, type SqlRow, type SqlValue } from './driver.ts';

/** Whether this Node's node:sqlite can set SQLite's limits (db.limits: Node 24 has it, Node 22 has not). */
export function nodeSqliteCanLimit(): boolean {
  const db = new DatabaseSync(':memory:');
  try { return db.limits !== undefined; } finally { db.close(); }
}

/** Opens a database, made with its folder when it is new. limits: SQLite limits to set lower, as a world's
 *  (WORLD_LIMITS); an error where node:sqlite cannot set them (nodeSqliteCanLimit). */
export function openNodeSqlite(path: string, opts: { limits?: Partial<SqlLimits> } = {}): SqlDriver {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  if (opts.limits) {
    if (db.limits === undefined) { db.close(); throw new Error('This Node\'s node:sqlite cannot set SQLite limits (Node 24 can).'); }
    for (const [k, v] of Object.entries(opts.limits)) if (v !== undefined) db.limits[k as keyof SqlLimits] = v;
  }
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  const args = (p: readonly SqlValue[]): SQLInputValue[] => p.map(bindable) as SQLInputValue[];
  let depth = 0;
  return {
    exec(sql) { db.exec(sql); },
    all(sql, p) { const rows = db.prepare(sql).all(...args(p)) as SqlRow[]; for (const r of rows) blobs(r); return rows; },
    get(sql, p) { const r = db.prepare(sql).get(...args(p)) as SqlRow | undefined; return r && blobs(r); },
    run(sql, p) { return { changes: Number(db.prepare(sql).run(...args(p)).changes) }; },
    transaction(fn) {
      db.exec('BEGIN IMMEDIATE');
      try { const r = fn(); db.exec('COMMIT'); return r; }
      catch (e) { try { db.exec('ROLLBACK'); } catch { /* already rolled back */ } throw e; }
    },
    nested(fn) {
      const sp = `nested_${++depth}`;
      try {
        db.exec(`SAVEPOINT ${sp}`);
        try { const r = fn(); db.exec(`RELEASE ${sp}`); return r; }
        catch (e) { try { db.exec(`ROLLBACK TO ${sp}`); db.exec(`RELEASE ${sp}`); } catch { /* the transaction is gone already */ } throw e; }
      } finally { depth--; }
    },
    close() { db.close(); },
  };
}

/** A BLOB as a Buffer (node:sqlite gives a Uint8Array), as a world's driver gives it. */
function blobs(r: SqlRow): SqlRow {
  for (const k in r) {
    const v = r[k];
    if (v instanceof Uint8Array && !Buffer.isBuffer(v)) r[k] = Buffer.from(v.buffer, v.byteOffset, v.byteLength);
  }
  return r;
}
