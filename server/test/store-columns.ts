// The columns an older store would not get (fixtures/store-columns.txt): an older version's store keeps its tables,
// as CREATE TABLE IF NOT EXISTS does nothing, and gets a newer column only from Store.addColumns. So each column of a
// fresh store must be in that file (the columns every store has) or in Store.added. store-schema.test.ts checks a
// store on Node, and the hosted worlds' tests a World's store in workerd. No file access here: the callers read the
// file their own way.

/** The file's columns: one `table.column` a line; `#` starts a comment line. */
export function baselineColumns(text: string): Set<string> {
  return new Set(text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')));
}

/** `have`: each column of a fresh store (`table.column`); `added`: its Store.added; `baseline`: the file's text.
 *  `missed`: a column of a listed table that is neither listed nor added (an older store would not have it).
 *  `newTables`: tables the file does not list. `gone`: listed columns the store does not have. */
export function columnsCheck(have: readonly string[], added: Iterable<readonly [table: string, column: string, type: string]>, baseline: string): { missed: string[]; newTables: string[]; gone: string[] } {
  const listed = baselineColumns(baseline), viaAdd = new Set<string>();
  for (const [table, column] of added) viaAdd.add(`${table}.${column}`);
  const tableOf = (c: string): string => c.slice(0, c.indexOf('.'));
  const tables = new Set([...listed].map(tableOf));
  const missed: string[] = [], newTables = new Set<string>();
  for (const c of have) {
    if (listed.has(c) || viaAdd.has(c)) continue;
    if (tables.has(tableOf(c))) missed.push(c);
    else newTables.add(tableOf(c));
  }
  const now = new Set(have);
  return { missed, newTables: [...newTables], gone: [...listed].filter((c) => !now.has(c)) };
}

/** What to do about each, for a test's failure message ('' when there is nothing). */
export function columnsAdvice(r: { missed: string[]; newTables: string[]; gone: string[] }): string {
  return [
    ...(r.missed.length ? ['A new column on a table that every store has must also be in its part\'s addColumns list (Store.addColumns), with the same type, NOT NULL and default as in its CREATE TABLE: an older store gets it only from there. Do not add it to test/fixtures/store-columns.txt.', ...r.missed.map((c) => `  ${c}`)] : []),
    ...(r.newTables.length ? ['A new table: list its columns in test/fixtures/store-columns.txt (its CREATE TABLE makes them all), so that a column added to it later is checked too.', ...r.newTables.map((t) => `  ${t}`)] : []),
    ...(r.gone.length ? ['A column in test/fixtures/store-columns.txt that a fresh store does not have: take its line out (a column renamed or dropped also raises READER_VERSION).', ...r.gone.map((c) => `  ${c}`)] : []),
  ].join('\n');
}
