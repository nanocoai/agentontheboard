// The SQL driver contract (src/db/driver.ts): what the store needs of a driver, and the limits a world's SQL sets. One
// list of cases, run on node:sqlite by sql-driver.test.ts and on a Durable Object's own SQLite in workerd by the hosted
// worlds' tests. Each case gets a new, empty database. Only node:assert, node:buffer and the store's own files here:
// the same file runs in both.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { WORLD_LIMITS, type SqlDriver, type SqlRow, type SqlValue } from '../src/db/driver.ts';
import { Store, type BoardThreadRow } from '../src/store.ts';
import { ensureMatchTables } from '../src/matches/store.ts';
import { HISTORY, hasHistory } from '../src/person-history.ts';
import { log } from '../src/log.ts';

/** hasHistory's office: it reads only the store. */
const office = (store: unknown): Parameters<typeof hasHistory>[0] => ({ store }) as unknown as Parameters<typeof hasHistory>[0];

export interface DriverCase {
  name: string;
  /** Checks one of WORLD_LIMITS: only on a driver that applies them. */
  limit?: true;
  run(d: SqlDriver): void | Promise<void>;
}

/** A row as a plain object (node:sqlite's rows have no prototype, which deepEqual tells apart). */
const plain = (r: SqlRow | undefined): Record<string, unknown> | undefined => (r ? { ...r } : r);
const ids = (d: SqlDriver, table = 't'): unknown[] => d.all(`SELECT id FROM ${table} ORDER BY id`, []).map((r) => r.id);
const AT = '2026-12-02T12:00:00.000Z';
const tid = (i: number): string => 't_' + String(i).padStart(4, '0');
const thread = (i: number, over: Partial<BoardThreadRow> = {}): BoardThreadRow => {
  const at = new Date(Date.parse(AT) + i * 1000).toISOString();
  return { id: tid(i), author: 'carol', title: `Thread ${i}`, body: 'text', ask: [], state: 'open', created_at: at, updated_at: at, resolved_at: null, resolved_by: null, replies: 0, ...over };
};

export const SQL_DRIVER_CASES: readonly DriverCase[] = [
  {
    name: 'exec runs several statements; run writes; all and get read',
    run(d) {
      d.exec('CREATE TABLE t (id TEXT PRIMARY KEY, n INTEGER); CREATE INDEX t_n ON t(n);');
      assert.equal(d.run('INSERT INTO t (id, n) VALUES (?, ?)', ['a', 1]).changes, 1);
      d.run('INSERT INTO t (id, n) VALUES (?, ?)', ['b', 2]);
      assert.deepEqual(d.all('SELECT id, n FROM t ORDER BY id', []).map(plain), [{ id: 'a', n: 1 }, { id: 'b', n: 2 }]);
      assert.deepEqual(plain(d.get('SELECT n FROM t WHERE id = ?', ['b'])), { n: 2 });
      assert.deepEqual(plain(d.get('SELECT id FROM t ORDER BY id DESC', [])), { id: 'b' }, 'get: the first row');
      assert.equal(d.get('SELECT n FROM t WHERE id = ?', ['nobody']), undefined);
      assert.deepEqual(d.all('SELECT * FROM t WHERE n > ?', [5]), []);
    },
  },
  {
    name: 'run: changes are the rows the statement wrote, not its index rows nor what its triggers wrote',
    run(d) {
      d.exec(`CREATE TABLE t (id TEXT PRIMARY KEY, a TEXT, b TEXT); CREATE INDEX t_a ON t(a); CREATE INDEX t_b ON t(b);
        CREATE TABLE log (x TEXT); CREATE TRIGGER t_log AFTER UPDATE ON t BEGIN INSERT INTO log VALUES (new.id); INSERT INTO log VALUES (new.id); END;`);
      for (const id of ['x', 'y', 'z']) d.run('INSERT INTO t (id, a, b) VALUES (?, ?, ?)', [id, id, id]);
      assert.equal(d.run('UPDATE t SET a = ?, b = ? WHERE id = ?', ['a2', 'b2', 'x']).changes, 1, 'one row: its two indexes and the trigger wrote too');
      assert.equal(d.all('SELECT * FROM log', []).length, 2);
      assert.equal(d.run('UPDATE t SET a = ? WHERE id = ?', ['a3', 'nobody']).changes, 0);
      assert.equal(d.run('INSERT OR IGNORE INTO t (id) VALUES (?)', ['x']).changes, 0, 'ignored');
      assert.equal(d.run('DELETE FROM t WHERE id != ?', ['x']).changes, 2);
      const r = d.run('DELETE FROM t', []);
      assert.equal(typeof r.changes, 'number');
      assert.equal(r.changes, 1);
    },
  },
  {
    name: 'a transaction keeps what it wrote and gives back its value; a throw undoes all of it and passes on',
    run(d) {
      d.exec('CREATE TABLE t (id TEXT PRIMARY KEY)');
      assert.equal(d.transaction(() => { d.run('INSERT INTO t VALUES (?)', ['a']); d.run('INSERT INTO t VALUES (?)', ['b']); return 42; }), 42);
      assert.throws(() => d.transaction(() => { d.run('INSERT INTO t VALUES (?)', ['c']); throw new Error('stop'); }), /stop/);
      assert.throws(() => d.transaction(() => { d.run('INSERT INTO t VALUES (?)', ['d']); d.run('INSERT INTO t VALUES (?)', ['a']); }), /UNIQUE constraint failed: t\.id/);
      assert.deepEqual(ids(d), ['a', 'b']);
      d.transaction(() => d.run('INSERT INTO t VALUES (?)', ['e']));
      assert.deepEqual(ids(d), ['a', 'b', 'e'], 'a new transaction after a throw');
    },
  },
  {
    name: 'nested in a transaction: a throw undoes only the nested writes; the transaction goes on and keeps the rest',
    run(d) {
      d.exec('CREATE TABLE t (id TEXT PRIMARY KEY)');
      const out = d.transaction(() => {
        d.run('INSERT INTO t VALUES (?)', ['before']);
        assert.equal(d.nested(() => { d.run('INSERT INTO t VALUES (?)', ['kept']); return 'ok'; }), 'ok');
        assert.throws(() => d.nested(() => { d.run('INSERT INTO t VALUES (?)', ['undone']); throw new Error('inner'); }), /inner/);
        d.run('INSERT INTO t VALUES (?)', ['after']);
        return 'outer';
      });
      assert.equal(out, 'outer');
      assert.deepEqual(ids(d), ['after', 'before', 'kept']);
    },
  },
  {
    name: 'nested twice: an inner throw undoes the inner part only; nested with no transaction is a transaction of its own',
    run(d) {
      d.exec('CREATE TABLE t (id TEXT PRIMARY KEY)');
      d.transaction(() => d.nested(() => {
        d.run('INSERT INTO t VALUES (?)', ['one']);
        assert.throws(() => d.nested(() => { d.run('INSERT INTO t VALUES (?)', ['two']); throw new Error('x'); }), /x/);
        d.run('INSERT INTO t VALUES (?)', ['three']);
      }));
      assert.throws(() => d.nested(() => { d.run('INSERT INTO t VALUES (?)', ['alone']); throw new Error('y'); }), /y/);
      assert.equal(d.nested(() => d.run('INSERT INTO t VALUES (?)', ['four']).changes), 1);
      assert.deepEqual(ids(d), ['four', 'one', 'three']);
    },
  },
  {
    name: 'values: a number binds as REAL (an INTEGER column keeps an integer, a TEXT column a REAL\'s text); bytes come back as a Buffer; a BigInt and a boolean are refused',
    run(d) {
      assert.deepEqual(plain(d.get('SELECT typeof(?) AS a, typeof(?) AS b, ? AS n, ? AS s', [7, 7.5, null, 'x'])), { a: 'real', b: 'real', n: null, s: 'x' });
      d.exec('CREATE TABLE v (i INTEGER, r REAL, s TEXT, b BLOB, flag INTEGER)');
      d.run('INSERT INTO v VALUES (?, ?, ?, ?, ?)', [7, 7, 7, new Uint8Array([0, 1, 255]), 1]);
      const row = d.get('SELECT i, typeof(i) AS ti, r, typeof(r) AS tr, s, b, typeof(b) AS tb, flag, typeof(flag) AS tf FROM v', [])!;
      assert.deepEqual({ ...row, b: undefined }, { i: 7, ti: 'integer', r: 7, tr: 'real', s: '7.0', b: undefined, tb: 'blob', flag: 1, tf: 'integer' });
      assert.equal(d.all('SELECT 1 FROM v WHERE flag = ?', [1]).length, 1);
      assert.ok(Buffer.isBuffer(row.b), 'a BLOB comes back as a Buffer');
      assert.deepEqual([...(row.b as Buffer)], [0, 1, 255]);
      assert.throws(() => d.get('SELECT ? AS n', [5n]), /BigInt/);
      // a boolean would bind as the REAL 1 or 0 (a TEXT column keeping '1.0'): refused, as the types refuse it
      for (const b of [true, false]) assert.throws(() => d.run('INSERT INTO v (s) VALUES (?)', [b as never]), /boolean/);
      assert.equal(Number(d.get("SELECT COUNT(*) AS n FROM v WHERE s != '7.0'", [])?.n), 0, 'nothing written');
    },
  },
  {
    name: 'JSON: json_extract and ->> as the server reads its JSON columns',
    run(d) {
      d.exec('CREATE TABLE j (meta TEXT)');
      d.run('INSERT INTO j VALUES (?)', [JSON.stringify({ match: 'm1', day: '2026-12-02', n: 3, list: ['a', 'b'] })]);
      assert.deepEqual(plain(d.get("SELECT json_extract(meta, '$.match') AS m, meta ->> '$.day' AS day, json_extract(meta, '$.n') AS n, json_extract(meta, '$.list[1]') AS b FROM j", [])),
        { m: 'm1', day: '2026-12-02', n: 3, b: 'b' });
      assert.equal(d.get("SELECT COUNT(DISTINCT json_extract(meta, '$.match')) AS n FROM j WHERE json_extract(meta, '$.day') = ? AND json_extract(meta, '$.match') != ?", ['2026-12-02', 'other'])!.n, 1);
    },
  },
  {
    name: 'a table grows: PRAGMA table_info and ALTER TABLE ADD COLUMN; foreign keys are on; UNIQUE errors keep their text',
    run(d) {
      d.exec('CREATE TABLE p (id TEXT PRIMARY KEY, email TEXT UNIQUE); CREATE TABLE c (id TEXT PRIMARY KEY, p TEXT NOT NULL REFERENCES p(id) ON DELETE CASCADE);');
      const cols = (): unknown[] => d.all('PRAGMA table_info(p)', []).map((c) => c.name);
      assert.deepEqual(cols(), ['id', 'email']);
      d.exec('ALTER TABLE p ADD COLUMN horizon TEXT');
      assert.deepEqual(cols(), ['id', 'email', 'horizon']);
      d.run('INSERT INTO p (id, email) VALUES (?, ?)', ['a', 'a@example.com']);
      assert.throws(() => d.run('INSERT INTO p (id, email) VALUES (?, ?)', ['b', 'a@example.com']), /UNIQUE constraint failed: p\.email/);
      assert.throws(() => d.run('INSERT INTO c (id, p) VALUES (?, ?)', ['c1', 'nobody']), /FOREIGN KEY constraint failed/);
      d.run('INSERT INTO c (id, p) VALUES (?, ?)', ['c2', 'a']);
      d.run('DELETE FROM p WHERE id = ?', ['a']);
      assert.deepEqual(d.all('SELECT * FROM c', []), [], 'ON DELETE CASCADE');
    },
  },
  {
    name: 'AUTOINCREMENT and last_insert_rowid() across statements, as the change log reads them',
    run(d) {
      d.exec('CREATE TABLE changes (version INTEGER PRIMARY KEY AUTOINCREMENT, section TEXT NOT NULL)');
      d.run('INSERT INTO changes (section) VALUES (?)', ['a']);
      d.run('INSERT INTO changes (section) VALUES (?)', ['b']);
      assert.equal(d.get('SELECT last_insert_rowid() AS v', [])!.v, 2);
      d.run('DELETE FROM changes', []);
      d.run('INSERT INTO changes (section) VALUES (?)', ['c']);
      assert.equal(d.get('SELECT last_insert_rowid() AS v', [])!.v, 3, 'no number twice');
    },
  },
  {
    name: "the store's tables, made on an empty database and again over them; the ledger is append-only",
    run(d) {
      const s = new Store(d);
      ensureMatchTables(s);
      ensureMatchTables(new Store(d));
      const tables = new Set(d.all("SELECT name FROM sqlite_master WHERE type = 'table'", []).map((r) => r.name));
      for (const t of ['meta', 'events', 'ledger', 'changes', 'board_threads', 'board_replies', 'agent_tokens', 'world_matches']) assert.ok(tables.has(t), t);
      assert.ok(s.meta('created_at'));
      const entry = { id: 'l1', person: 'alice', at: AT, rule: 'gift', kind: 'earn' as const, xp: 5, coins: 2, text: 'A gift', group_key: null, meta: { n: 1 } };
      assert.equal(s.appendLedger(entry), true);
      assert.equal(s.appendLedger(entry), false, 'an id once');
      assert.throws(() => s.run('UPDATE ledger SET xp = 0 WHERE id = ?', 'l1'), /ledger is append-only/);
      assert.throws(() => s.run('DELETE FROM ledger WHERE id = ?', 'l1'), /ledger is append-only/);
      assert.deepEqual(s.ledger().map((e) => [e.id, e.xp, e.coins, e.meta]), [['l1', 5, 2, { n: 1 }]], 'the row stays');
    },
  },
  {
    name: 'Store.tx: one inside another is part of it; Store.nested undoes only its own writes; the change log counts on',
    run(d) {
      const s = new Store(d);
      s.exec('CREATE TABLE t (id TEXT PRIMARY KEY)');
      const add = (id: string): void => { s.run('INSERT INTO t VALUES (?)', id); };
      const v0 = s.version();
      s.tx(() => {
        add('a');
        try { s.tx(() => { add('flat'); throw new Error('caught inside'); }); } catch { /* the outer goes on */ }
        try { s.nested(() => { add('undone'); s.touch(['live']); throw new Error('caught inside'); }); } catch { /* the outer goes on */ }
        add('b');
        s.touch(['office', 'people']);
      });
      assert.throws(() => s.tx(() => { add('c'); throw new Error('z'); }), /z/);
      assert.deepEqual(ids(d), ['a', 'b', 'flat'], 'a tx inside a tx is part of it, also when it threw');
      assert.equal(s.version(), v0 + 2, 'the nested touch was undone, its number too');
      assert.deepEqual([...s.changesSince(v0).sections].sort(), ['office', 'people']);
      assert.equal(s.nested(() => { add('own'); return 'own'; }), 'own', 'nested with no transaction is one');
    },
  },
  {
    name: 'Store.afterCommit: a step runs once its transaction is kept (at once with none); a transaction that fails drops its steps, a nested part that fails its own',
    run(d) {
      const s = new Store(d);
      s.exec('CREATE TABLE t (id TEXT PRIMARY KEY)');
      const ran: string[] = [], step = (name: string) => (): void => { ran.push(name); };
      s.afterCommit(step('no transaction'));
      s.tx(() => {
        s.afterCommit(step('kept'));
        s.tx(() => s.afterCommit(step('inner tx')));
        try { s.nested(() => { s.run('INSERT INTO t VALUES (?)', 'undone'); s.afterCommit(step('undone')); throw new Error('caught inside'); }); } catch { /* the outer goes on */ }
        s.nested(() => s.afterCommit(step('nested')));
        assert.deepEqual(ran, ['no transaction'], 'nothing before the commit');
      });
      assert.deepEqual(ran, ['no transaction', 'kept', 'inner tx', 'nested']);
      assert.throws(() => s.tx(() => { s.afterCommit(step('failed')); throw new Error('z'); }), /z/);
      assert.equal(ran.length, 4, 'a transaction that fails drops its steps');
      // a step's error is logged, not thrown (the writes are kept), and the next step runs
      const lines: string[] = [];
      log.setSink((l) => { lines.push(String(JSON.parse(l).msg)); });
      try { s.tx(() => { s.run('INSERT INTO t VALUES (?)', 'kept'); s.afterCommit(() => { throw new Error('a step failed'); }); s.afterCommit(step('after it')); }); }
      finally { log.setSink(null); }
      assert.deepEqual([ids(d), ran.slice(4), lines], [['kept'], ['after it'], ['a step after a kept transaction failed']]);
      // a step that opens a transaction has one of its own, with its own steps
      s.tx(() => s.afterCommit(() => s.tx(() => { s.run('INSERT INTO t VALUES (?)', 'own'); s.afterCommit(step('own')); })));
      assert.deepEqual([ids(d), ran.slice(5)], [['kept', 'own'], ['own']]);
    },
  },
  {
    name: 'Store.whenDurable: a step runs once its transaction is kept and on disk (with none open, once the writes so far are), after afterCommit\'s; a transaction that fails drops its steps, a nested part that fails its own',
    async run(d) {
      const s = new Store(d);
      s.exec('CREATE TABLE t (id TEXT PRIMARY KEY)');
      const ran: string[] = [], step = (name: string) => (): void => { ran.push(name); };
      // resolves once the writes so far are on disk: node:sqlite's at once, a Durable Object's after its storage says so
      const onDisk = (): Promise<void> => new Promise<void>((r) => s.whenDurable(r));
      s.tx(() => {
        s.run('INSERT INTO t VALUES (?)', 'a');
        s.whenDurable(step('kept'));
        s.afterCommit(step('memory'));
        s.tx(() => s.whenDurable(step('inner tx')));
        try { s.nested(() => { s.run('INSERT INTO t VALUES (?)', 'undone'); s.whenDurable(step('undone')); throw new Error('caught inside'); }); } catch { /* the outer goes on */ }
        s.nested(() => s.whenDurable(step('nested')));
        assert.deepEqual(ran, [], 'nothing before the commit');
      });
      assert.equal(ran[0], 'memory', 'afterCommit\'s step at the commit, before any of whenDurable\'s');
      await onDisk();
      assert.deepEqual(ran, ['memory', 'kept', 'inner tx', 'nested']);
      assert.throws(() => s.tx(() => { s.whenDurable(step('failed')); throw new Error('z'); }), /z/);
      s.whenDurable(step('no transaction'));
      await onDisk();
      assert.deepEqual(ran.slice(4), ['no transaction'], 'a transaction that fails drops its steps');
      // a step's error is logged, not thrown, and the next step runs
      const lines: string[] = [];
      log.setSink((l) => { lines.push(String(JSON.parse(l).msg)); });
      try {
        s.tx(() => { s.run('INSERT INTO t VALUES (?)', 'b'); s.whenDurable(() => { throw new Error('a step failed'); }); s.whenDurable(step('after it')); });
        await onDisk();
      } finally { log.setSink(null); }
      assert.deepEqual([ids(d), ran.slice(5), lines], [['a', 'b'], ['after it'], ['a step after a kept transaction failed']]);
    },
  },
  {
    name: "the store reads changes: a board thread's state, a reply to a thread that is gone, a webhook delivery once",
    run(d) {
      const s = new Store(d);
      s.addBoardThread(thread(1));
      assert.equal(s.setBoardState(tid(1), 'resolved', AT, 'carol'), true);
      assert.equal(s.setBoardState(tid(1), 'resolved', AT, 'carol'), false, 'resolved already');
      assert.equal(s.addBoardReply({ id: 'r1', thread: tid(1), author: 'bob', body: 'ok', approve: true, created_at: AT }), true);
      assert.equal(s.addBoardReply({ id: 'r2', thread: 't_gone', author: 'bob', body: 'ok', approve: false, created_at: AT }), false);
      assert.deepEqual(s.boardReplies(tid(1)).map((r) => [r.id, r.approve]), [['r1', true]], 'approve: a boolean, stored as 1');
      assert.equal(s.boardThread(tid(1))!.replies, 1);
      assert.equal(s.firstDelivery('hook', 'd1', 2000, 1000), true);
      assert.equal(s.firstDelivery('hook', 'd1', 2000, 1500), false);
    },
  },
  {
    name: 'the board: boardThreadsIn reads any number of ids (100 a statement)',
    run(d) {
      const s = new Store(d);
      for (let i = 0; i < 250; i++) s.addBoardThread(thread(i));
      const got = s.boardThreadsIn(Array.from({ length: 260 }, (_, i) => tid(i)));
      assert.equal(got.length, 250, 'ten of them are gone');
      assert.equal(new Set(got.map((t) => t.id)).size, 250);
      assert.deepEqual(s.boardThreadsIn([]), []);
    },
  },
  {
    name: 'the board: boardThreadsNaming finds an id of 40 characters and a suffix, with underscores; letter case as LIKE had it',
    run(d) {
      const s = new Store(d);
      const id = 'a_b_c_d_e_f_g_h_i_j_k_l_m_n_o_p_q_r_s_t_' + '-12';
      assert.equal(id.length, 43);
      s.addBoardThread(thread(1, { ask: [id] }));
      s.addBoardThread(thread(2, { title: `Thanks @${id.toUpperCase()}!` }));
      s.addBoardThread(thread(3));
      s.addBoardReply({ id: 'r1', thread: tid(3), author: 'bob', body: `cc @${id}`, approve: false, created_at: thread(3).created_at });
      s.addBoardThread(thread(4, { body: `@${id.replaceAll('_', 'x')}`, ask: [id.replaceAll('_', 'x')] }));
      s.addBoardThread(thread(5, { body: 'nobody' }));
      assert.deepEqual(s.boardThreadsNaming(id, 10).map((t) => t.id), [tid(3), tid(2), tid(1)], 'an _ is no wildcard');
      assert.deepEqual(s.boardThreadsNaming(id, 1, { at: thread(3).updated_at, id: tid(3) }).map((t) => t.id), [tid(2)], 'a page after');
    },
  },
  {
    name: 'the board: boardThreadsNaming finds the same threads with LIKE (a pattern of at most 50 bytes) and with instr (a longer one); _ and % are no wildcards',
    limit: true,
    run(d) {
      // the store's statements, to see which way it read
      const statements: string[] = [];
      const s = new Store({ ...d, all: (sql, p) => { statements.push(sql); return d.all(sql, p); } });
      // 46 characters: '%"' + id + '"%' is 50 bytes, LIKE; 47: instr. An _ or a % costs a byte more (its escape): 46
      // characters with an _ take instr
      const ids = ['ann_lee', 'x'.repeat(46), 'y'.repeat(47), '50%_off', `${'z'.repeat(44)}_a`];
      const ways = ['LIKE', 'LIKE', 'instr', 'LIKE', 'instr'];
      let n = 0;
      const want = new Map<string, string[]>();
      for (const id of ids) {
        const like = id.replace(/[_%]/g, 'q'), got: number[] = [];
        s.addBoardThread(thread(++n, { ask: [id] }));
        got.push(n);
        s.addBoardThread(thread(++n, { title: `Thanks @${id.toUpperCase()}!` }));
        got.push(n);
        s.addBoardThread(thread(++n));
        s.addBoardReply({ id: `r${n}`, thread: tid(n), author: 'bob', body: `cc @${id}`, approve: false, created_at: thread(n).created_at });
        got.push(n);
        // what a wildcard would match too: named only where the id has no _ or %
        s.addBoardThread(thread(++n, { body: `@${like}`, ask: [like] }));
        if (like === id) got.push(n);
        want.set(id, got.reverse().map(tid));
      }
      for (const [i, id] of ids.entries()) {
        statements.length = 0;
        assert.deepEqual(s.boardThreadsNaming(id, 10).map((t) => t.id), want.get(id), id);
        assert.match(statements[0], ways[i] === 'LIKE' ? / LIKE \? ESCAPE / : /instr\(lower\(ask\), \?\)/, `${id}: ${ways[i]}`);
      }
    },
  },
  {
    name: "a newcomer's id check (hasHistory) on a full store: one statement inside every world limit (no UNION, 2 values, no bound LIKE, one written LIKE of 10 bytes)",
    run(d) {
      // the store's tables, the matches', and the other parts' (activity, proofs, the shop, the Game Master ...) with the
      // columns the check reads: it searches the tables a store has, so its statement here is a full office's
      let sent: Array<{ sql: string; p: readonly SqlValue[] }> | null = null;
      const s = new Store({ ...d, get: (sql, p) => { sent?.push({ sql, p }); return d.get(sql, p); } });
      ensureMatchTables(s);
      const have = new Set(s.all("SELECT name FROM sqlite_master WHERE type = 'table'").map((r) => String(r.name)));
      const more = new Map<string, Set<string>>();
      for (const c of HISTORY) if (!have.has(c.table)) more.set(c.table, (more.get(c.table) ?? new Set<string>()).add(c.column));
      for (const [table, columns] of more) s.exec(`CREATE TABLE ${table} (${[...columns].map((c) => `${c} TEXT`).join(', ')})`);
      const id = 'a-newcomer-whose-id-is-longer-than-a-like-pattern-may-be';
      assert.ok(Buffer.byteLength(id) > WORLD_LIMITS.likePatternLength);
      s.addBoardThread(thread(1, { ask: [id] }));
      sent = [];
      assert.equal(hasHistory(office(s), id), true, 'the thread asked them');
      const q = sent;
      sent = null;
      assert.equal(q.length, 1, 'one statement');
      assert.deepEqual(q[0].p, [id, JSON.stringify(id)], 'two values: the id, and it as a JSON string');
      assert.doesNotMatch(q[0].sql, /\bUNION\b/, 'no compound SELECT');
      assert.doesNotMatch(q[0].sql, /LIKE \?/, 'no LIKE pattern is bound');
      const likes = [...q[0].sql.matchAll(/LIKE '([^']*)'/g)].map((m) => m[1]);
      assert.deepEqual(likes, ['presence:%']);
      assert.ok(likes.every((l) => Buffer.byteLength(l) <= WORLD_LIMITS.likePatternLength));
      // the first column it reads (the ledger), the last (the events' JSON targets), and none
      assert.equal(hasHistory(office(s), 'nobody-here'), false);
      s.exec("INSERT INTO ledger (id, seq, person, at, rule, kind, xp, coins, created_at) VALUES ('l1', 1, 'first-column', '2026-01-01T00:00:00Z', 'r', 'k', 0, 0, '2026-01-01T00:00:00Z')");
      s.exec(`INSERT INTO events (id, seq, source, kind, at, targets, hash) VALUES ('e1', 1, 's', 'k', '2026-01-01T00:00:00Z', '["last-column"]', 'h')`);
      assert.equal(HISTORY[0].table, 'ledger');
      assert.deepEqual([HISTORY.at(-1)!.table, HISTORY.at(-1)!.column], ['events', 'targets']);
      assert.equal(hasHistory(office(s), 'first-column'), true);
      assert.equal(hasHistory(office(s), 'last-column'), true);
      assert.equal(hasHistory(office(s), 'Last-column'), false, 'letter case counts');
    },
  },
  {
    name: "a newcomer's id check (hasHistory) runs to the end: a presence value (LIKE 'presence:%'), the events' JSON, an exact match, an id over 50 bytes",
    run(d) {
      // a store with only these tables: the check reads these 3 columns
      d.exec('CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE events (actor TEXT, targets TEXT)');
      const s = { all: (sql: string, ...p: SqlValue[]) => d.all(sql, p), get: (sql: string, ...p: SqlValue[]) => d.get(sql, p) };
      const long = 'a-newcomer-whose-id-is-longer-than-a-like-pattern-may-be';
      d.run('INSERT INTO kv (key, value) VALUES (?, ?), (?, ?)', ['presence:boards', JSON.stringify({ [long]: 'active', ann: 'away' }), 'wm:other', JSON.stringify(['bo'])]);
      d.run('INSERT INTO events (actor, targets) VALUES (?, ?)', ['cy', JSON.stringify(['dee', 'Eve'])]);
      const check = (who: string): boolean => hasHistory(office(s), who);
      assert.equal(check(long), true, 'in a presence value: the id is never a LIKE pattern');
      assert.equal(check('ann'), true);
      assert.equal(check('bo'), false, "a key the check does not read (not presence:, nor the rooms' or teams')");
      assert.equal(check('cy'), true, "an event's actor");
      assert.equal(check('dee'), true, "in an event's targets");
      assert.equal(check('eve'), false, 'letter case counts');
      assert.equal(check('de'), false, 'a JSON string, whole');
    },
  },
  {
    name: "a newcomer's id check (hasHistory) stops at the first column that holds the id: the columns after it are not read",
    run(d) {
      // the ledger (the first column it reads) and the events (the last two), whose targets fail when read: a column
      // made from a value that is not JSON, added after the row (SQLite would make it, and fail, on an insert)
      d.exec('CREATE TABLE ledger (person TEXT); CREATE TABLE events (actor TEXT, raw TEXT)');
      d.run('INSERT INTO ledger (person) VALUES (?)', ['in-the-ledger']);
      d.run('INSERT INTO events (actor, raw) VALUES (?, ?)', ['an-actor', 'not JSON']);
      d.exec('ALTER TABLE events ADD COLUMN targets TEXT GENERATED ALWAYS AS (json(raw)) VIRTUAL');
      const s = { all: (sql: string, ...p: SqlValue[]) => d.all(sql, p), get: (sql: string, ...p: SqlValue[]) => d.get(sql, p) };
      const check = (who: string): boolean => hasHistory(office(s), who);
      assert.equal(check('in-the-ledger'), true);
      assert.equal(check('an-actor'), true, "an event's actor, read before its targets");
      assert.throws(() => check('nobody-here'), /malformed JSON/, 'a miss reads every column, the failing one too');
    },
  },
  {
    name: "a world's limits: a statement binds 100 values, not 101",
    limit: true,
    run(d) {
      const n = WORLD_LIMITS.variableNumber, list = (k: number): string => Array.from({ length: k }, () => '?').join(',');
      assert.equal(d.all(`SELECT 1 AS one WHERE 'x' NOT IN (${list(n)})`, Array(n).fill('y')).length, 1);
      assert.throws(() => d.all(`SELECT 1 AS one WHERE 'x' NOT IN (${list(n + 1)})`, Array(n + 1).fill('y')), /too many SQL variables/);
    },
  },
  {
    name: "a world's limits: a LIKE or GLOB pattern has 50 bytes, not 51, bound or written in the statement",
    limit: true,
    run(d) {
      const p50 = '%' + 'x'.repeat(48) + '%';
      assert.equal(Buffer.byteLength(p50), WORLD_LIMITS.likePatternLength);
      assert.equal(d.get('SELECT ? LIKE ? AS m', ['x'.repeat(48), p50])!.m, 1);
      assert.throws(() => d.get('SELECT ? LIKE ? AS m', ['x', p50 + 'x']), /LIKE or GLOB pattern too complex/);
      assert.throws(() => d.get(`SELECT 'x' LIKE '${p50}x' AS m`, []), /LIKE or GLOB pattern too complex/);
      assert.throws(() => d.get('SELECT ? GLOB ? AS m', ['x', '*' + 'x'.repeat(50)]), /LIKE or GLOB pattern too complex/);
    },
  },
  {
    name: "a world's limits: a statement of 100,000 bytes, not one more",
    limit: true,
    run(d) {
      const of = (n: number): string => { const head = 'SELECT 1 AS one -- '; return head + 'x'.repeat(n - head.length); };
      assert.equal(d.get(of(WORLD_LIMITS.sqlLength), [])!.one, 1);
      assert.throws(() => d.get(of(WORLD_LIMITS.sqlLength + 1), []), /statement too long|string or blob too big/);
    },
  },
  {
    name: "a world's limits: an expression 100 deep (1 + 1 + … or a chain of OR), not 101",
    limit: true,
    run(d) {
      const sum = (k: number): string => `SELECT ${Array(k).fill('1').join(' + ')} AS n`;
      assert.equal(d.get(sum(WORLD_LIMITS.exprDepth), [])!.n, 100);
      assert.throws(() => d.get(sum(WORLD_LIMITS.exprDepth + 1), []), /Expression tree is too large/);
      d.exec('CREATE TABLE t (a TEXT)');
      const any = (k: number): string => Array(k).fill('EXISTS (SELECT 1 FROM t WHERE a = ?)').join(' OR ');
      assert.equal(d.get(`SELECT ${any(46)} AS hit`, Array(46).fill('x'))!.hit, 0, 'one EXISTS a column, as a search of 46 columns would');
    },
  },
  {
    name: "a world's limits: a UNION of 5 SELECTs, not 6",
    limit: true,
    run(d) {
      const union = (k: number): string => Array.from({ length: k }, (_, i) => `SELECT ${i} AS n`).join(' UNION ALL ');
      assert.equal(d.all(union(WORLD_LIMITS.compoundSelect), []).length, 5);
      assert.throws(() => d.all(union(WORLD_LIMITS.compoundSelect + 1), []), /too many terms in compound SELECT/);
    },
  },
  {
    name: "a world's limits: 100 columns in a result, not 101",
    limit: true,
    run(d) {
      const cols = (k: number): string => `SELECT ${Array.from({ length: k }, (_, i) => `${i} AS c${i}`).join(', ')}`;
      assert.equal(Object.keys(d.get(cols(WORLD_LIMITS.column), [])!).length, 100);
      assert.throws(() => d.get(cols(WORLD_LIMITS.column + 1), []), /too many columns/);
    },
  },
];
