// The SQL driver under the store (store.ts) and the tables the other parts add to it. Node: node:sqlite
// (node-sqlite.ts, a file per office). A hosted world: a Cloudflare Durable Object's own SQLite, through a driver of
// its own. Both keep the contract in test/sql-driver-contract.ts, run on each of them.
//
// What a Durable Object's SQL refuses, so no statement here does it: BEGIN, COMMIT, ROLLBACK and SAVEPOINT (a
// transaction is transaction() or nested()); the PRAGMAs journal_mode, synchronous, busy_timeout and user_version (the
// Node driver sets the first three itself; table_info, foreign_keys and quick_check work on both); a statement past
// one of WORLD_LIMITS (100 bound values, a LIKE pattern of 50 bytes, 5 SELECTs in a UNION, ...); a BigInt.

/** A value a statement binds. A number binds as REAL on both drivers (an INTEGER column keeps an integer); bytes bind
 *  as a BLOB. A BigInt is refused (a Durable Object's SQL cannot bind one): it is in the type only because
 *  node:sqlite's own value type has it. A boolean is not a value: bind 1 or 0 (it would bind as the REAL 1 or 0, so a
 *  TEXT column would keep '1.0', and a Durable Object's SQL binds no INTEGER). */
export type SqlValue = string | number | null | bigint | ArrayBufferView;
/** A row: column name to a number, a string, null, or a Buffer (a BLOB). */
export type SqlRow = Record<string, unknown>;

export interface SqlDriver {
  /** Runs statements that bind nothing and return nothing: schemas, new columns (one or more, each ending in ;). */
  exec(sql: string): void;
  all(sql: string, params: readonly SqlValue[]): SqlRow[];
  /** The first row, or undefined. */
  get(sql: string, params: readonly SqlValue[]): SqlRow | undefined;
  /** Runs one statement. changes: the rows it inserted, updated or deleted itself (not its index rows, nor what its
   *  triggers did), as SQLite's changes(). */
  run(sql: string, params: readonly SqlValue[]): { changes: number };
  /** fn in a transaction: committed when fn returns (its value is returned), undone when it throws (the throw passes
   *  on). Not called inside another one (Store.tx flattens those). */
  transaction<T>(fn: () => T): T;
  /** fn inside the open transaction, or as a transaction of its own when there is none: when it throws, only fn's
   *  writes are undone (a savepoint) and the throw passes on. */
  nested<T>(fn: () => T): T;
  /** Runs `run` once the writes made so far would survive a crash. Without it, a transaction that returned is on disk
   *  already (node:sqlite: its COMMIT returned). A Durable Object's writes are confirmed only after the event that made
   *  them (when that fails, the object is reset and its memory with it): its driver runs `run` once storage.sync() says
   *  they are, and never when they are not. Never throws; `run` must not either. */
  durable?(run: () => void): void;
  close(): void;
}

/** SQLite limits a Durable Object's SQL sets lower than SQLite does (measured in workerd; functionArg from Cloudflare's
 *  limits page); a statement past one fails there with SQLite's own error. The Node driver sets them when asked (the
 *  tests do) where node:sqlite can (Node 24 can, Node 22 cannot), and then refuses the same statements with the same
 *  errors. The names are node:sqlite's. */
export interface SqlLimits {
  /** bound values in one statement: "too many SQL variables" */
  variableNumber: number;
  /** bytes in a LIKE or GLOB pattern, bound or written: "LIKE or GLOB pattern too complex" */
  likePatternLength: number;
  /** bytes in one statement: "statement too long" there, "string or blob too big" on Node */
  sqlLength: number;
  /** depth of an expression (a + b + c … or a OR b OR c …: one level each): "Expression tree is too large" */
  exprDepth: number;
  /** SELECTs in one UNION, UNION ALL, INTERSECT or EXCEPT: "too many terms in compound SELECT" */
  compoundSelect: number;
  /** columns in a table, an index or a result: "too many columns" */
  column: number;
  /** arguments of one SQL function call (json_object, coalesce, max ...): "too many arguments on function". 32 is
   *  Cloudflare's limit for a Durable Object (its limits page); local workerd lets 127 through, so only node:sqlite
   *  can show this edge in a test (test/sql-driver.test.ts). */
  functionArg: number;
}
export const WORLD_LIMITS: Readonly<SqlLimits> = Object.freeze({ variableNumber: 100, likePatternLength: 50, sqlLength: 100_000, exprDepth: 100, compoundSelect: 5, column: 100, functionArg: 32 });

/** The value a driver binds for v: a BigInt or a boolean (from code the types do not check) refused; anything else as
 *  it is. */
export function bindable(v: SqlValue): Exclude<SqlValue, bigint> {
  if (typeof v === 'bigint') throw new TypeError('SQL: a BigInt cannot be bound (a Durable Object\'s SQL takes none): bind a number or a string');
  if (typeof v === 'boolean') throw new TypeError('SQL: a boolean cannot be bound (it would bind as the REAL 1 or 0): bind 1 or 0');
  return v;
}

/** A list in parts of at most `size` (default: the most values a statement binds in a world), for statements that
 *  bind one value per item ("IN (?,?,…)"). An empty list has no parts. */
export function chunks<T>(list: readonly T[], size: number = WORLD_LIMITS.variableNumber): T[][] {
  if (!(size >= 1)) throw new RangeError('chunks: size must be at least 1');
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
/** The marks for a list's values in a statement: "?,?,?". */
export const marks = (list: readonly unknown[]): string => list.map(() => '?').join(',');
