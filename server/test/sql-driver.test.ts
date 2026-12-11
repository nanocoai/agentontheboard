// The SQL driver contract (sql-driver-contract.ts) on node:sqlite, with a world's SQL limits where this Node can set
// them (Node 24; Node 22 skips the cases about the limits). The hosted worlds' tests run the same cases on a Durable
// Object's SQL, in workerd.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WORLD_LIMITS } from '../src/db/driver.ts';
import { nodeSqliteCanLimit, openNodeSqlite } from '../src/db/node-sqlite.ts';
import { SQL_DRIVER_CASES } from './sql-driver-contract.ts';

const limited = nodeSqliteCanLimit();

for (const c of SQL_DRIVER_CASES) {
  test(`node:sqlite: ${c.name}`, c.limit && !limited ? { skip: 'this Node\'s node:sqlite cannot set SQLite limits' } : {}, async () => {
    const d = openNodeSqlite(':memory:', limited ? { limits: WORLD_LIMITS } : {});
    try { await c.run(d); } finally { d.close(); }
  });
}

test('node:sqlite: a file in WAL mode, made with its folder; without limits, as an office opens it', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'office-sql-')), 'more', 'office.sqlite');
  const d = openNodeSqlite(path);
  assert.equal(d.get('PRAGMA journal_mode', [])!.journal_mode, 'wal');
  assert.equal(d.get('PRAGMA foreign_keys', [])!.foreign_keys, 1);
  assert.equal(d.get('PRAGMA busy_timeout', [])!.timeout, 5000);
  // SQLite's own limits: an office on Node binds as many values as before
  assert.equal(d.get(`SELECT ${Array.from({ length: 500 }, () => '?').join(' + ')} AS s`, Array(500).fill(1))!.s, 500);
  d.close();
  if (!limited) assert.throws(() => openNodeSqlite(':memory:', { limits: WORLD_LIMITS }), /cannot set SQLite limits/);
});

// Here, not in the contract: Cloudflare's limits page gives a Durable Object 32 arguments a function, but local
// workerd lets 127 through, so a workerd test cannot show this edge (33 would pass there).
test("node:sqlite: a world's limits: a function takes 32 arguments, not 33", limited ? {} : { skip: 'this Node\'s node:sqlite cannot set SQLite limits' }, () => {
  const d = openNodeSqlite(':memory:', { limits: WORLD_LIMITS });
  try {
    const call = (n: number): string => `SELECT coalesce(${Array(n).fill('?').join(', ')}) AS v`;
    assert.equal(WORLD_LIMITS.functionArg, 32);
    assert.equal(d.get(call(32), [...Array(31).fill(null), 'last'])!.v, 'last');
    assert.throws(() => d.get(call(33), Array(33).fill(null)), /too many arguments on function coalesce/);
    assert.equal(d.get(`SELECT json_array(${Array(32).fill('1').join(', ')}) AS v`, [])!.v, `[${Array(32).fill('1').join(',')}]`);
    assert.throws(() => d.get(`SELECT json_array(${Array(33).fill('1').join(', ')}) AS v`, []), /too many arguments on function json_array/);
  } finally { d.close(); }
});
