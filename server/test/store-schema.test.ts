// The store's schema as a fresh store makes it (src/store.ts and the parts' own tables: activity, proofs, the Game
// Master, matches): each table's columns (type, NOT NULL, default, key), its indexes and triggers, against the list in
// fixtures/store-schema.txt. A host that keeps a store from one code version to the next, and may run older code on
// newer data (a hosted world after a rollback), keeps version numbers with each store. A change to the schema raises
// them in the same change; this test fails until the list is updated, as the reminder (server/README.md, "How to raise
// the schema numbers"). Each column of a fresh store is one that every store has (fixtures/store-columns.txt, which
// does not grow for an existing table), or comes through Store.addColumns. And a store an older version made, once it
// opens and gets the columns added since, has the same schema as a fresh one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { testOffice } from './helpers.ts';
import { columnsAdvice, columnsCheck } from './store-columns.ts';
import { Office } from '../src/office.ts';
import type { Store } from '../src/store.ts';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const LIST = join(FIXTURES, 'store-schema.txt'), COLUMNS = join(FIXTURES, 'store-columns.txt');
const HINT = 'The store\'s schema changed. In the same change: update test/fixtures/store-schema.txt, and raise the hosted world\'s SCHEMA_VERSION, and its READER_VERSION too when older code cannot read or write the change (a column renamed or dropped, a value whose meaning changed, a new UNIQUE index or a trigger that refuses a write). How: server/README.md, "How to raise the schema numbers".';

const oneSpace = (s: unknown): string => String(s ?? '').replace(/\s+/g, ' ').trim();
/** By code point, as SQLite's own ORDER BY: the same order in every locale (localeCompare is not). */
const byCodePoint = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** One line for each table, column, index, trigger and view of `store`. */
function schemaOf(store: Store): string[] {
  const out: string[] = [];
  const objects = store.all("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name");
  for (const t of objects.filter((o) => o.type === 'table')) {
    const name = String(t.name);
    const flags = store.get(`PRAGMA table_list("${name}")`);
    out.push(`table ${name}${Number(flags?.wr) ? ' WITHOUT ROWID' : ''}${Number(flags?.strict) ? ' STRICT' : ''}`);
    // AUTOINCREMENT goes only with a table's one INTEGER PRIMARY KEY: its ids are never used again (changes.version)
    const autoincrement = /\bAUTOINCREMENT\b/i.test(String(t.sql));
    for (const c of store.all(`PRAGMA table_xinfo("${name}")`)) {
      const parts = [`${name}.${c.name}`, String(c.type) || '(no type)'];
      if (Number(c.notnull)) parts.push('NOT NULL');
      if (c.dflt_value !== null && c.dflt_value !== undefined) parts.push(`DEFAULT ${c.dflt_value}`);
      if (Number(c.pk)) parts.push(`PRIMARY KEY ${c.pk}${autoincrement ? ' AUTOINCREMENT' : ''}`);
      if (Number(c.hidden)) parts.push(`HIDDEN ${c.hidden}`);
      out.push(parts.join(' '));
    }
    const indexes = store.all(`PRAGMA index_list("${name}")`).sort((a, b) => byCodePoint(String(a.name), String(b.name)));
    for (const i of indexes) {
      const cols = store.all(`PRAGMA index_xinfo("${i.name}")`).filter((c) => Number(c.key)).map((c) =>
        `${c.name ?? '(expression)'}${Number(c.desc) ? ' DESC' : ''}${c.coll && c.coll !== 'BINARY' ? ` COLLATE ${c.coll}` : ''}`);
      const sql = String(objects.find((o) => o.name === i.name)?.sql ?? '');
      const where = Number(i.partial) ? ` WHERE ${oneSpace(/\bWHERE\b([\s\S]*)$/i.exec(sql)?.[1])}` : '';
      out.push(`index ${i.name} ON ${name}(${cols.join(', ')})${Number(i.unique) ? ' UNIQUE' : ''} (${i.origin})${where}`);
    }
  }
  for (const o of objects.filter((x) => x.type === 'trigger' || x.type === 'view')) out.push(`${o.type} ${o.name} ON ${o.tbl_name}: ${oneSpace(o.sql)}`);
  return out;
}

test('a fresh store has the tables, columns, indexes and triggers of fixtures/store-schema.txt (a change raises the schema numbers)', () => {
  const { office } = testOffice();
  try {
    const listed = readFileSync(LIST, 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));
    const now = schemaOf(office.store);
    if (now.join('\n') === listed.join('\n')) return;
    const added = now.filter((l) => !listed.includes(l)), gone = listed.filter((l) => !now.includes(l));
    assert.fail([HINT, '',
      ...(added.length ? ['In the store, not in the list:', ...added.map((l) => `  + ${l}`)] : []),
      ...(gone.length ? ['In the list, not in the store:', ...gone.map((l) => `  - ${l}`)] : []),
      ...(added.length || gone.length ? [] : ['The same lines, in another order.'])].join('\n'));
  } finally { office.close(); }
});

/** Each column of `store`'s tables, as `table.column`. */
const columnsOf = (store: Store): string[] => store.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name")
  .flatMap((t) => store.all(`PRAGMA table_xinfo("${String(t.name)}")`).map((c) => `${String(t.name)}.${String(c.name)}`));

test('every column of a fresh store is one that every store has (fixtures/store-columns.txt) or comes through addColumns, so an older store gets it too', () => {
  const { office } = testOffice();
  try {
    const result = columnsCheck(columnsOf(office.store), office.store.added, readFileSync(COLUMNS, 'utf8'));
    assert.equal(columnsAdvice(result), '');
  } finally { office.close(); }
});

test('the column check: a new column of a listed table outside addColumns, a table not listed, and a listed column gone', () => {
  const baseline = '# a comment\nnews.id\nnews.body\nproofs.thread\n';
  const ok = columnsCheck(['news.id', 'news.body', 'news.horizon', 'proofs.thread'], [['news', 'horizon', 'TEXT']], baseline);
  assert.deepEqual(ok, { missed: [], newTables: [], gone: [] });
  assert.equal(columnsAdvice(ok), '');
  const bad = columnsCheck(['news.id', 'news.body', 'news.extra', 'kudos.id', 'kudos.by'], [], baseline);
  assert.deepEqual(bad, { missed: ['news.extra'], newTables: ['kudos'], gone: ['proofs.thread'] });
  assert.match(columnsAdvice(bad), /addColumns list[\s\S]*  news\.extra\n[\s\S]*A new table[\s\S]*  kudos\n[\s\S]*take its line out[\s\S]*  proofs\.thread$/);
});

test('a store an older version made, without the columns added since, opens with the same schema as a fresh store', () => {
  const fresh = testOffice();
  let want: string[], added: Array<[table: string, column: string, type: string]>;
  try {
    want = schemaOf(fresh.office.store).sort(byCodePoint);
    added = [...new Map(fresh.office.store.added.map((a) => [`${a[0]}.${a[1]}`, a])).values()];
  } finally { fresh.office.close(); }
  // the older store: a fresh one without those columns, nor the indexes and triggers that name them
  const old = testOffice(), S = old.office.store;
  for (const [table, column] of added) {
    const names = new RegExp(`\\b${column}\\b`, 'i');
    for (const o of S.all("SELECT type, name, sql FROM sqlite_master WHERE tbl_name = ? AND type IN ('index', 'trigger') AND sql IS NOT NULL", table)) {
      if (names.test(String(o.sql))) S.exec(`DROP ${String(o.type).toUpperCase()} "${o.name}"`);
    }
    S.exec(`ALTER TABLE "${table}" DROP COLUMN "${column}"`);
  }
  assert.ok(added.every(([table, column]) => !S.all(`PRAGMA table_info("${table}")`).some((c) => c.name === column)));
  old.office.close();
  const again = Office.fromFile(old.file, { clock: old.clock, dataDir: join(dirname(old.file), 'data') });
  try {
    // the added columns come last in an older store: the order of a table's columns is not compared
    const got = schemaOf(again.store).sort(byCodePoint);
    if (got.join('\n') === want.join('\n')) return;
    assert.fail(['A store an older version made does not match a fresh one once it opens: give each added column the same type, NOT NULL and default in its CREATE TABLE and in its addColumns list.', '',
      ...got.filter((l) => !want.includes(l)).map((l) => `  older store: ${l}`),
      ...want.filter((l) => !got.includes(l)).map((l) => `  fresh store: ${l}`)].join('\n'));
  } finally { again.close(); }
});
