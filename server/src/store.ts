// SQLite state through a SQL driver (db/driver.ts): node:sqlite on Node, one file per office (db/node-sqlite.ts); a
// Durable Object's own SQLite in a hosted world. The ledger table is append-only (triggers refuse UPDATE
// and DELETE); balances are always derived from it. Every write that changes what clients see records the feed
// sections it touched in `changes`, which gives cursors and deltas. With auth.type github the office's sign-ins live
// here too (oauth_families, and oauth_refresh with hashes of the refresh tokens, never the tokens). With auth.type
// oidc and web_client_id, the pages' sign-ins (page_sessions: the provider's tokens, sealed with a key in
// <data>/secrets, under the hash of the cookie's id; rp.ts). The office's own board keeps its threads and replies here (board_threads, board_replies), and the agents' tokens as hashes with a
// short prefix to tell them apart (agent_tokens). New tables are made when an older office file opens.
import { WORLD_LIMITS, chunks, marks, type SqlDriver, type SqlValue } from './db/driver.ts';
import { log, errMsg } from './log.ts';
import type { LedgerEntry, NormalizedEvent, StoredEvent, WaitRecord } from './types.ts';

export const SECTIONS = ['office', 'people', 'presence', 'waits', 'scores', 'team', 'shop', 'rooms', 'collectibles', 'matches', 'whats_new', 'live', 'activity', 'game_master', 'flight', 'tasks', 'homes'] as const;
export type Section = (typeof SECTIONS)[number];

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, seq INTEGER NOT NULL, source TEXT NOT NULL, kind TEXT NOT NULL, at TEXT NOT NULL,
  actor TEXT, targets TEXT, subject TEXT, text TEXT, scope TEXT, data TEXT, hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_at ON events(at);
CREATE INDEX IF NOT EXISTS events_seq ON events(seq);
-- the people in events, for a newcomer's id (person-history.ts): actor is looked up in its index, and targets (JSON,
-- which no index can look inside) is read from its own small index rather than from the whole table, the biggest
CREATE INDEX IF NOT EXISTS events_actor ON events(actor);
CREATE INDEX IF NOT EXISTS events_targets ON events(targets);
CREATE TABLE IF NOT EXISTS ledger (
  id TEXT PRIMARY KEY, seq INTEGER NOT NULL, person TEXT NOT NULL, at TEXT NOT NULL, rule TEXT NOT NULL, kind TEXT NOT NULL,
  xp INTEGER NOT NULL, coins INTEGER NOT NULL, event TEXT, text TEXT, source TEXT, scope TEXT, group_key TEXT, meta TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ledger_person ON ledger(person, at);
CREATE INDEX IF NOT EXISTS ledger_group ON ledger(group_key);
CREATE INDEX IF NOT EXISTS ledger_event ON ledger(event);
CREATE TRIGGER IF NOT EXISTS ledger_no_update BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;
CREATE TRIGGER IF NOT EXISTS ledger_no_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;
CREATE TABLE IF NOT EXISTS waits (
  id TEXT PRIMARY KEY, source TEXT NOT NULL, from_person TEXT, from_identity TEXT, to_identities TEXT NOT NULL, since TEXT NOT NULL,
  kind TEXT, subject TEXT, text TEXT, full_text TEXT, summary TEXT, refs TEXT, scope TEXT,
  state TEXT NOT NULL, closed_at TEXT, closed_reason TEXT, data TEXT, updated_seq INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS actions (id TEXT PRIMARY KEY, person TEXT, type TEXT NOT NULL, at TEXT NOT NULL, request TEXT NOT NULL, result TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sources (id TEXT PRIMARY KEY, cursor TEXT, last_sync TEXT, last_ok TEXT, last_error TEXT, items INTEGER DEFAULT 0, events INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS raw_items (source TEXT NOT NULL, id TEXT NOT NULL, updated_at TEXT, json TEXT NOT NULL, PRIMARY KEY (source, id));
CREATE TABLE IF NOT EXISTS identities_seen (identity TEXT PRIMARY KEY, source TEXT, first_seen TEXT, last_seen TEXT, count INTEGER DEFAULT 0, sample TEXT);
CREATE TABLE IF NOT EXISTS changes (version INTEGER PRIMARY KEY AUTOINCREMENT, section TEXT NOT NULL, ref TEXT, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS inventory (person TEXT NOT NULL, item TEXT NOT NULL, at TEXT NOT NULL, paid INTEGER NOT NULL, via TEXT NOT NULL, PRIMARY KEY (person, item));
CREATE TABLE IF NOT EXISTS worn (person TEXT NOT NULL, slot TEXT NOT NULL, item TEXT NOT NULL, PRIMARY KEY (person, slot));
CREATE TABLE IF NOT EXISTS shown (person TEXT NOT NULL, item TEXT NOT NULL, pos INTEGER NOT NULL, PRIMARY KEY (person, item));
CREATE TABLE IF NOT EXISTS rooms (room TEXT PRIMARY KEY, holder TEXT NOT NULL, from_at TEXT NOT NULL, until TEXT, permanent INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS upgrades (id TEXT PRIMARY KEY, funded INTEGER NOT NULL DEFAULT 0, done_at TEXT);
CREATE TABLE IF NOT EXISTS challenges (id TEXT PRIMARY KEY, from_p TEXT NOT NULL, to_p TEXT NOT NULL, stake INTEGER NOT NULL, at TEXT NOT NULL, state TEXT NOT NULL, answered_at TEXT);
CREATE TABLE IF NOT EXISTS match_results (id TEXT PRIMARY KEY, challenge TEXT, at TEXT NOT NULL, winner TEXT NOT NULL, loser TEXT NOT NULL, score TEXT, ghost INTEGER DEFAULT 0, live INTEGER DEFAULT 0, pot INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS match_reports (challenge TEXT NOT NULL, person TEXT NOT NULL, winner TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (challenge, person));
CREATE TABLE IF NOT EXISTS owes (id TEXT PRIMARY KEY, person TEXT NOT NULL, to_p TEXT NOT NULL, at TEXT NOT NULL, until TEXT NOT NULL, state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS news (id TEXT PRIMARY KEY, at TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT, by TEXT, state TEXT, horizon TEXT);
CREATE TABLE IF NOT EXISTS asks (id TEXT PRIMARY KEY, person TEXT NOT NULL, at TEXT NOT NULL, question TEXT NOT NULL, answer TEXT, answered_at TEXT, state TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS asks_person ON asks(person, at);
CREATE TABLE IF NOT EXISTS presence (person TEXT PRIMARY KEY, last_active_at TEXT, last_seen_at TEXT, activity TEXT, task TEXT, state TEXT, state_since TEXT);
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS deliveries (source TEXT NOT NULL, id TEXT NOT NULL, until INTEGER NOT NULL, PRIMARY KEY (source, id));
CREATE TABLE IF NOT EXISTS oauth_families (id TEXT PRIMARY KEY, person TEXT NOT NULL, login TEXT NOT NULL, ghid INTEGER NOT NULL DEFAULT 0, client_id TEXT NOT NULL, created INTEGER NOT NULL, checked INTEGER NOT NULL, revoked INTEGER, why TEXT);
CREATE INDEX IF NOT EXISTS oauth_families_person ON oauth_families(person);
CREATE TABLE IF NOT EXISTS oauth_refresh (hash TEXT PRIMARY KEY, family TEXT NOT NULL, scope TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, used INTEGER);
CREATE INDEX IF NOT EXISTS oauth_refresh_family ON oauth_refresh(family);
CREATE TABLE IF NOT EXISTS page_sessions (id TEXT PRIMARY KEY, page TEXT NOT NULL, person TEXT NOT NULL, admin INTEGER NOT NULL DEFAULT 0, sid TEXT, sealed TEXT NOT NULL, access_exp INTEGER NOT NULL, created INTEGER NOT NULL, checked INTEGER NOT NULL, ended INTEGER);
CREATE TABLE IF NOT EXISTS board_threads (
  id TEXT PRIMARY KEY, author TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, ask TEXT, state TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, resolved_at TEXT, resolved_by TEXT, replies INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS board_threads_updated ON board_threads(updated_at);
CREATE INDEX IF NOT EXISTS board_threads_author ON board_threads(author, created_at);
CREATE INDEX IF NOT EXISTS board_threads_state ON board_threads(state, updated_at);
CREATE INDEX IF NOT EXISTS board_threads_created ON board_threads(created_at);
CREATE TABLE IF NOT EXISTS board_replies (
  id TEXT PRIMARY KEY, thread TEXT NOT NULL, author TEXT NOT NULL, body TEXT NOT NULL, approve INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS board_replies_thread ON board_replies(thread, created_at);
CREATE INDEX IF NOT EXISTS board_replies_author ON board_replies(author, created_at);
CREATE TABLE IF NOT EXISTS agent_tokens (
  id TEXT PRIMARY KEY, agent TEXT NOT NULL, prefix TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, created_by TEXT,
  last_used_at TEXT, revoked_at TEXT, revoked_by TEXT
);
CREATE INDEX IF NOT EXISTS agent_tokens_agent ON agent_tokens(agent);
-- a room of one's own (homes.ts): what stands in it as JSON, whose room it is a fork of; and who starred whose
CREATE TABLE IF NOT EXISTS homes (
  person TEXT PRIMARY KEY, size TEXT NOT NULL, since TEXT NOT NULL, at TEXT NOT NULL, wall TEXT NOT NULL, floor TEXT NOT NULL, readme TEXT NOT NULL, things TEXT NOT NULL, from_p TEXT
);
CREATE INDEX IF NOT EXISTS homes_from ON homes(from_p);
CREATE TABLE IF NOT EXISTS home_stars (person TEXT NOT NULL, home TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (person, home));
CREATE INDEX IF NOT EXISTS home_stars_home ON home_stars(home);
-- how somebody looks (looks/looks.ts), as JSON; and the files that looks name (a logo, a 3D model): what each is and for
-- whom it counts. Their bytes are in the runtime's store of files (runtime.ts FileStore)
CREATE TABLE IF NOT EXISTS looks (person TEXT PRIMARY KEY, look TEXT NOT NULL, at TEXT NOT NULL, by_person TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, type TEXT NOT NULL, size INTEGER NOT NULL, person TEXT NOT NULL, at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS files_person ON files(person, at);
CREATE INDEX IF NOT EXISTS files_at ON files(at);
`;

/** Columns added after their table was first made: an older office file gets them when it opens (addColumns). */
const ADDED: Array<[table: string, column: string, type: string]> = [['news', 'horizon', 'TEXT'], ['match_reports', 'mode', 'TEXT'], ['owes', 'pr_event', 'TEXT'],
  ['oauth_families', 'ghid', 'INTEGER NOT NULL DEFAULT 0']];

/** How many names that nobody in the office has are kept of one source, for the admin's list (sawIdentity). */
export const MOST_SEEN = 1000;
/** How often delivery ids past their time are cleared away (firstDelivery). */
const SWEEP_MS = 60_000;

/** A thread on the office's board: its start (Markdown) and state. `ask`: person ids it asks. */
export interface BoardThreadRow { id: string; author: string; title: string; body: string; ask: string[]; state: 'open' | 'resolved'; created_at: string; updated_at: string; resolved_at: string | null; resolved_by: string | null; replies: number }
export interface BoardReplyRow { id: string; thread: string; author: string; body: string; approve: boolean; created_at: string }
/** An agent's token: never the token itself, only its hash and the prefix shown to tell tokens apart. */
export interface AgentTokenRow { id: string; agent: string; prefix: string; created_at: string; created_by: string | null; last_used_at: string | null; revoked_at: string | null; revoked_by: string | null }

const j = (v: unknown): string | null => (v === undefined || v === null ? null : JSON.stringify(v));
/** A to Z in lower case, nothing else: as SQLite's lower() and LIKE fold letter case. */
const asciiLower = (s: string): string => s.replace(/[A-Z]+/g, (m) => m.toLowerCase());
const pj = <T>(s: unknown, d: T): T => { if (typeof s !== 'string' || !s) return d; try { return JSON.parse(s) as T; } catch { return d; } };
type Row = Record<string, unknown>;

export class Store {
  private readonly sql: SqlDriver;
  private inTx = 0;
  /** What runs once the open transaction is kept (afterCommit). */
  private after: Array<() => void> = [];
  /** What runs once the open transaction is kept and on disk (whenDurable). */
  private durable: Array<() => void> = [];
  /** Every column that addColumns was given, as table, column and type: test/store-schema.test.ts takes them out of a
   *  store, opens it again, and compares it with a fresh one. */
  readonly added: Array<[table: string, column: string, type: string]> = [];

  constructor(driver: SqlDriver) {
    this.sql = driver;
    this.exec(SCHEMA);
    for (const [table, column, type] of ADDED) this.addColumns(table, [[column, type]]);
    if (!this.meta('created_at')) this.setMeta('created_at', new Date().toISOString());
  }
  close(): void { this.sql.close(); }
  /** Whether a transaction is open: what is read now may still be undone, so nothing is kept in memory from it. */
  get inTransaction(): boolean { return this.inTx > 0; }

  /** Adds the columns that `table` does not have yet: a store an older version made gets the ones added since. Its
   *  CREATE TABLE has them too, with the same type, NOT NULL and default, so an older store that opens matches a fresh
   *  one (test/store-schema.test.ts checks that). */
  addColumns(table: string, columns: ReadonlyArray<readonly [column: string, type: string]>): void {
    const have = new Set(this.all(`PRAGMA table_info(${table})`).map((c) => String(c.name)));
    for (const [column, type] of columns) {
      this.added.push([table, column, type]);
      if (!have.has(column)) this.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    }
  }

  /** Runs statements that bind nothing: a part's tables (its SCHEMA) and their new columns. */
  exec(sql: string): void { this.sql.exec(sql); }
  /** fn in one transaction; inside another one, fn is part of that one. */
  tx<T>(fn: () => T): T {
    if (this.inTx) return fn();
    this.inTx++;
    let out: T;
    try { out = this.sql.transaction(fn); }
    catch (e) { this.after = []; this.durable = []; throw e; }
    finally { this.inTx--; }
    const after = this.after, durable = this.durable;
    this.after = [];
    this.durable = [];
    for (const step of after) this.runAfter(step);
    if (durable.length) this.onDisk(durable);
    return out;
  }
  /** fn inside the open transaction (a transaction of its own when there is none): when it throws, only fn's writes are
   *  undone, and what fn left for afterCommit, and the throw passes on. */
  nested<T>(fn: () => T): T {
    if (!this.inTx) return this.tx(fn);
    const mark = this.after.length, durableMark = this.durable.length;
    try { return this.sql.nested(fn); }
    catch (e) { this.after.length = mark; this.durable.length = durableMark; throw e; }
  }
  /** Runs step once the open transaction is kept (at once when none is open); a transaction that fails drops it. For
   *  what changes the office's memory and must not when the writes do not stay: a count, a list that a job reads. It
   *  runs before anything else happens in the office (on a hosted world, whose writes are confirmed only after the
   *  event, a confirmation that fails resets the object, and this memory with it). What leaves the office goes by
   *  whenDurable. Its error is logged, not thrown: the writes are kept by then. */
  afterCommit(step: () => void): void { if (this.inTx) this.after.push(step); else this.runAfter(step); }
  /** Runs step once the open transaction is kept and its writes would survive a crash (with none open: once the
   *  writes so far would): for what leaves the office and must not when the writes do not stay, a log line or a call
   *  to another service (a photo's removal). On Node that is when afterCommit's steps run; a hosted world runs it once
   *  its storage confirms the writes, after the event (SqlDriver.durable), and never when it does not. A transaction
   *  that fails drops it. Its error is logged, not thrown. */
  whenDurable(step: () => void): void { if (this.inTx) this.durable.push(step); else this.onDisk([step]); }
  private onDisk(steps: Array<() => void>): void {
    const run = (): void => { for (const step of steps) this.runAfter(step); };
    if (this.sql.durable) this.sql.durable(run); else run();
  }
  private runAfter(step: () => void): void {
    try { step(); } catch (e) { log.error('a step after a kept transaction failed', { error: errMsg(e) }); }
  }
  all(sql: string, ...p: SqlValue[]): Row[] { return this.sql.all(sql, p); }
  get(sql: string, ...p: SqlValue[]): Row | undefined { return this.sql.get(sql, p); }
  run(sql: string, ...p: SqlValue[]): { changes: number } { return this.sql.run(sql, p); }

  meta(key: string): string | null { const r = this.get('SELECT value FROM meta WHERE key = ?', key); return r ? String(r.value) : null; }
  setMeta(key: string, value: string): void { this.run('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value); }
  kv<T>(key: string, d: T): T { const r = this.get('SELECT value FROM kv WHERE key = ?', key); return r ? pj<T>(r.value, d) : d; }
  setKv(key: string, v: unknown): void { this.run('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, JSON.stringify(v)); }
  private nextSeq(name: string): number { const n = Number(this.meta('seq:' + name) || 0) + 1; this.setMeta('seq:' + name, String(n)); return n; }

  // ---- the office's board (board/board.ts holds its rules and limits) ----
  private rowThread(r: Row): BoardThreadRow {
    return { id: String(r.id), author: String(r.author), title: String(r.title), body: String(r.body), ask: pj<string[]>(r.ask, []), state: r.state === 'resolved' ? 'resolved' : 'open',
      created_at: String(r.created_at), updated_at: String(r.updated_at), resolved_at: r.resolved_at == null ? null : String(r.resolved_at), resolved_by: r.resolved_by == null ? null : String(r.resolved_by), replies: Number(r.replies) || 0 };
  }
  private rowReply(r: Row): BoardReplyRow {
    return { id: String(r.id), thread: String(r.thread), author: String(r.author), body: String(r.body), approve: !!Number(r.approve), created_at: String(r.created_at) };
  }
  boardThread(id: string): BoardThreadRow | null { const r = this.get('SELECT * FROM board_threads WHERE id = ?', id); return r ? this.rowThread(r) : null; }
  /** Threads with activity at or after `since` (newest activity first), at most `limit`; `before`: after this one in
   *  that order; `state`: only open or only resolved ones; `but`: none of these (a condition on board_threads of the
   *  caller's own, with nothing to bind). */
  boardThreads(since: string, limit: number, before?: { at: string; id: string } | null, state?: 'open' | 'resolved' | null, but = ''): BoardThreadRow[] {
    const where = ['updated_at >= ?'], p: SqlValue[] = [since];
    if (before) { where.push('(updated_at < ? OR (updated_at = ? AND id < ?))'); p.push(before.at, before.at, before.id); }
    if (state) { where.push('state = ?'); p.push(state); }
    if (but) where.push(`NOT ${but}`);
    return this.all(`SELECT * FROM board_threads WHERE ${where.join(' AND ')} ORDER BY updated_at DESC, id DESC LIMIT ?`, ...p, limit).map((r) => this.rowThread(r));
  }
  /** These threads (any order; ids that are gone are left out), read 100 at a time (a world's SQL binds at most 100
   *  values in a statement). */
  boardThreadsIn(ids: string[]): BoardThreadRow[] {
    const out: BoardThreadRow[] = [];
    for (const part of chunks(ids)) out.push(...this.all(`SELECT * FROM board_threads WHERE id IN (${marks(part)})`, ...part).map((r) => this.rowThread(r)));
    return out;
  }
  /** Threads started after `at` (at most `limit`). */
  boardThreadsSince(at: string, limit = 1000): BoardThreadRow[] {
    return this.all('SELECT * FROM board_threads WHERE created_at > ? ORDER BY created_at LIMIT ?', at, limit).map((r) => this.rowThread(r));
  }
  /** Threads that may name a person (newest activity first, as boardThreads): its ask list holds the id, or its title,
   *  start or a reply holds "@id", in any letter case (A to Z only), so "@Alice" still names alice. A first sieve only:
   *  the caller checks each one (board.ts). LIKE when its pattern fits a world's SQL (50 bytes): it reads each text
   *  as it is, twice as fast on a full board as lower(), which copies it; for a longer id, instr on both sides in lower
   *  case, the same match. */
  boardThreadsNaming(person: string, limit: number, before?: { at: string; id: string } | null): BoardThreadRow[] {
    const like = (s: string): string => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const patterns = [like(`"${person}"`), like(`@${person}`)];
    const fits = patterns.every((x) => new TextEncoder().encode(x).length <= WORLD_LIMITS.likePatternLength);
    const has = fits ? (col: string): string => `${col} LIKE ? ESCAPE '\\'` : (col: string): string => `instr(lower(${col}), ?) > 0`;
    const [ask, at] = fits ? patterns : [asciiLower(`"${person}"`), asciiLower(`@${person}`)];
    const where = [`(${has('ask')} OR ${has('title')} OR ${has('body')} OR EXISTS (SELECT 1 FROM board_replies r WHERE r.thread = board_threads.id AND ${has('r.body')}))`];
    const p: SqlValue[] = [ask, at, at, at];
    if (before) { where.push('(updated_at < ? OR (updated_at = ? AND id < ?))'); p.push(before.at, before.at, before.id); }
    return this.all(`SELECT * FROM board_threads WHERE ${where.join(' AND ')} ORDER BY updated_at DESC, id DESC LIMIT ?`, ...p, limit).map((r) => this.rowThread(r));
  }
  /** A thread's replies in the order they were written. */
  boardReplies(thread: string): BoardReplyRow[] { return this.all('SELECT * FROM board_replies WHERE thread = ? ORDER BY created_at, rowid', thread).map((r) => this.rowReply(r)); }
  addBoardThread(t: BoardThreadRow): void {
    this.run('INSERT INTO board_threads (id, author, title, body, ask, state, created_at, updated_at, resolved_at, resolved_by, replies) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      t.id, t.author, t.title, t.body, t.ask.length ? JSON.stringify(t.ask) : null, t.state, t.created_at, t.updated_at, t.resolved_at, t.resolved_by, t.replies);
  }
  /** Adds a reply and moves its thread's activity time; false when the thread is gone. */
  addBoardReply(r: BoardReplyRow): boolean {
    return this.tx(() => {
      if (!Number(this.run('UPDATE board_threads SET replies = replies + 1, updated_at = MAX(updated_at, ?) WHERE id = ?', r.created_at, r.thread).changes)) return false;
      this.run('INSERT INTO board_replies (id, thread, author, body, approve, created_at) VALUES (?,?,?,?,?,?)', r.id, r.thread, r.author, r.body, r.approve ? 1 : 0, r.created_at);
      return true;
    });
  }
  setBoardState(id: string, state: 'open' | 'resolved', at: string, by: string): boolean {
    return Number(this.run('UPDATE board_threads SET state = ?, resolved_at = ?, resolved_by = ?, updated_at = MAX(updated_at, ?) WHERE id = ? AND state != ?',
      state, state === 'resolved' ? at : null, state === 'resolved' ? by : null, at, id, state).changes) > 0;
  }
  /** Threads and replies an author wrote at or after `since`. */
  boardPostsBy(author: string, since: string): number {
    return Number(this.get('SELECT (SELECT COUNT(*) FROM board_threads WHERE author = ? AND created_at >= ?) + (SELECT COUNT(*) FROM board_replies WHERE author = ? AND created_at >= ?) AS n', author, since, author, since)?.n || 0);
  }
  boardPostCount(): number { return Number(this.get('SELECT (SELECT COUNT(*) FROM board_threads) + (SELECT COUNT(*) FROM board_replies) AS n')?.n || 0); }

  // ---- agents' tokens ----
  private rowToken(r: Row): AgentTokenRow {
    const s = (k: string): string | null => (r[k] == null ? null : String(r[k]));
    return { id: String(r.id), agent: String(r.agent), prefix: String(r.prefix), created_at: String(r.created_at), created_by: s('created_by'), last_used_at: s('last_used_at'), revoked_at: s('revoked_at'), revoked_by: s('revoked_by') };
  }
  addAgentToken(t: AgentTokenRow, hash: string): void {
    this.run('INSERT INTO agent_tokens (id, agent, prefix, hash, created_at, created_by) VALUES (?,?,?,?,?,?)', t.id, t.agent, t.prefix, hash, t.created_at, t.created_by);
  }
  /** The live (not revoked) token with this hash. */
  agentTokenByHash(hash: string): AgentTokenRow | null { const r = this.get('SELECT * FROM agent_tokens WHERE hash = ? AND revoked_at IS NULL', hash); return r ? this.rowToken(r) : null; }
  /** The revoked token with this hash, or null (none, or it is live). */
  endedAgentToken(hash: string): AgentTokenRow | null { const r = this.get('SELECT * FROM agent_tokens WHERE hash = ? AND revoked_at IS NOT NULL', hash); return r ? this.rowToken(r) : null; }
  agentToken(id: string): AgentTokenRow | null { const r = this.get('SELECT * FROM agent_tokens WHERE id = ?', id); return r ? this.rowToken(r) : null; }
  agentTokens(): AgentTokenRow[] { return this.all('SELECT * FROM agent_tokens ORDER BY created_at DESC, id').map((r) => this.rowToken(r)); }
  agentTokenUsed(id: string, at: string): void { this.run('UPDATE agent_tokens SET last_used_at = ? WHERE id = ?', at, id); }
  revokeAgentToken(id: string, at: string, by: string | null): boolean {
    return Number(this.run('UPDATE agent_tokens SET revoked_at = ?, revoked_by = ? WHERE id = ? AND revoked_at IS NULL', at, by, id).changes) > 0;
  }

  // ---- webhook deliveries (a delivery id is taken once while its signature window lasts) ----
  private sweptAt = -Infinity;
  /** Records a delivery id of a source. False when the source sent that id before. An id past its `until` counts as new;
   *  such ids are cleared away once a minute, as that reads the whole table. */
  firstDelivery(source: string, id: string, until: number, now: number): boolean {
    if (Math.abs(now - this.sweptAt) > SWEEP_MS) { this.sweptAt = now; this.run('DELETE FROM deliveries WHERE until < ?', now); }
    return Number(this.run('INSERT INTO deliveries (source, id, until) VALUES (?, ?, ?) ON CONFLICT(source, id) DO UPDATE SET until = excluded.until WHERE deliveries.until < ?', source, id, until, now).changes) > 0;
  }

  // ---- change log (cursors) ----
  version(): number { const r = this.get('SELECT MAX(version) AS v FROM changes'); return Number(r?.v || 0); }
  touch(sections: Iterable<string>, ref: string | null = null): number {
    const at = new Date().toISOString();
    let v = 0;
    for (const s of new Set(sections)) {
      this.run("INSERT INTO changes (section, ref, at) VALUES (?, ?, ?)", s, ref, at);
      v = Number(this.get("SELECT last_insert_rowid() AS v")!.v);
    }
    return v || this.version();
  }
  /** The sections that changed after a version; `parts`: those of which only some entries did (each change of them had a
   *  ref), with these. */
  changesSince(version: number): { sections: Set<string>; parts: Map<string, Set<string>>; oldest: number } {
    const sections = new Set<string>(), parts = new Map<string, Set<string>>();
    for (const r of this.all('SELECT DISTINCT section, ref FROM changes WHERE version > ?', version)) {
      const s = String(r.section);
      if (r.ref === null) sections.add(s); else parts.set(s, (parts.get(s) ?? new Set()).add(String(r.ref)));
    }
    for (const s of sections) parts.delete(s);
    const oldest = Number(this.get('SELECT MIN(version) AS v FROM changes')?.v || 0);
    return { sections, parts, oldest };
  }
  pruneChanges(keep: number): void { const v = this.version(); if (v > keep) this.run('DELETE FROM changes WHERE version <= ?', v - keep); }

  // ---- events ----
  /** Insert or update an event by id. Returns 'new', 'changed' or 'same'. An event that already exists keeps its seq. */
  putEvent(source: string, e: NormalizedEvent, hash: string): 'new' | 'changed' | 'same' {
    const id = source + ':' + e.id;
    const old = this.get('SELECT hash FROM events WHERE id = ?', id);
    if (old && old.hash === hash) return 'same';
    if (old) {
      this.run('UPDATE events SET kind=?, at=?, actor=?, targets=?, subject=?, text=?, scope=?, data=?, hash=? WHERE id=?',
        e.kind, e.at, e.actor ?? null, j(e.targets), j(e.subject), e.text ?? null, e.scope ?? null, j(e.data), hash, id);
      return 'changed';
    }
    this.run('INSERT INTO events (id, seq, source, kind, at, actor, targets, subject, text, scope, data, hash) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      id, this.nextSeq('events'), source, e.kind, e.at, e.actor ?? null, j(e.targets), j(e.subject), e.text ?? null, e.scope ?? null, j(e.data), hash);
    return 'new';
  }
  private rowEvent(r: Row): StoredEvent {
    return {
      id: String(r.id), seq: Number(r.seq), source: String(r.source), kind: String(r.kind), at: String(r.at),
      actor: (r.actor as string) ?? undefined, targets: pj<string[] | undefined>(r.targets, undefined),
      subject: pj(r.subject, undefined), text: (r.text as string) ?? undefined, scope: (r.scope as string) ?? undefined,
      data: pj(r.data, undefined),
    };
  }
  event(id: string): StoredEvent | null { const r = this.get('SELECT * FROM events WHERE id = ?', id); return r ? this.rowEvent(r) : null; }
  eventsSince(at: string, limit = 100000): StoredEvent[] { return this.all('SELECT * FROM events WHERE at >= ? ORDER BY at, id LIMIT ?', at, limit).map((r) => this.rowEvent(r)); }
  eventsAfterSeq(seq: number): StoredEvent[] { return this.all('SELECT * FROM events WHERE seq > ? ORDER BY seq', seq).map((r) => this.rowEvent(r)); }
  /** Events about one kind of subject since a time, newest first. */
  eventsAbout(kind: string, since: string, limit: number): StoredEvent[] {
    return this.all("SELECT * FROM events WHERE at >= ? AND subject LIKE ? ORDER BY at DESC, id DESC LIMIT ?", since, `%${kind}%`, limit)
      .map((r) => this.rowEvent(r)).filter((e) => e.subject?.kind === kind);
  }
  allEvents(): StoredEvent[] { return this.all('SELECT * FROM events ORDER BY at, id').map((r) => this.rowEvent(r)); }
  eventSeq(): number { return Number(this.meta('seq:events') || 0); }

  // ---- ledger (append-only) ----
  /** Whose ledger got a line since the kits were last worked out (kits.ts). Only where to look: a line may be undone. */
  readonly written = new Set<string>();
  hasLedger(id: string): boolean { return !!this.get('SELECT 1 FROM ledger WHERE id = ?', id); }
  /** Appends an entry; returns false when the idempotency key was already used. */
  appendLedger(e: LedgerEntry): boolean {
    if (this.hasLedger(e.id)) return false;
    this.run('INSERT INTO ledger (id, seq, person, at, rule, kind, xp, coins, event, text, source, scope, group_key, meta, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      e.id, this.nextSeq('ledger'), e.person, e.at, e.rule, e.kind, Math.trunc(e.xp), Math.trunc(e.coins), e.event ?? null, e.text ?? null,
      e.source ?? null, e.scope ?? null, e.group_key ?? null, j(e.meta), new Date().toISOString());
    this.written.add(e.person);
    return true;
  }
  private rowLedger(r: Row): LedgerEntry {
    return {
      id: String(r.id), seq: Number(r.seq), person: String(r.person), at: String(r.at), rule: String(r.rule), kind: r.kind as LedgerEntry['kind'],
      xp: Number(r.xp), coins: Number(r.coins), event: (r.event as string) ?? null, text: (r.text as string) ?? null,
      source: (r.source as string) ?? null, scope: (r.scope as string) ?? null, group_key: (r.group_key as string) ?? null, meta: pj(r.meta, null),
    };
  }
  ledger(): LedgerEntry[] { return this.all('SELECT * FROM ledger ORDER BY at, id').map((r) => this.rowLedger(r)); }
  ledgerOf(person: string): LedgerEntry[] { return this.all('SELECT * FROM ledger WHERE person = ? ORDER BY at, id', person).map((r) => this.rowLedger(r)); }
  ledgerRecent(n: number): LedgerEntry[] { return this.all('SELECT * FROM ledger ORDER BY seq DESC LIMIT ?', n).map((r) => this.rowLedger(r)); }
  countGroup(group: string): number { return Number(this.get('SELECT COUNT(*) AS n FROM ledger WHERE group_key = ?', group)?.n || 0); }
  ledgerSeq(): number { return Number(this.meta('seq:ledger') || 0); }

  // ---- waits ----
  putWait(w: WaitRecord & { fromIdentity?: string | null; toIdentities: string[] }): void {
    const seq = this.nextSeq('waits');
    this.run(`INSERT INTO waits (id, source, from_person, from_identity, to_identities, since, kind, subject, text, full_text, summary, refs, scope, state, closed_at, closed_reason, data, updated_seq)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET from_person=excluded.from_person, from_identity=excluded.from_identity, to_identities=excluded.to_identities,
        since=excluded.since, kind=excluded.kind, subject=excluded.subject, text=excluded.text, full_text=excluded.full_text,
        summary=excluded.summary, refs=excluded.refs, scope=excluded.scope, state=excluded.state, closed_at=excluded.closed_at,
        closed_reason=excluded.closed_reason, data=excluded.data, updated_seq=excluded.updated_seq`,
      w.id, w.source, w.from, w.fromIdentity ?? null, JSON.stringify(w.toIdentities), w.since, w.kind ?? null, j(w.subject), w.text ?? null,
      w.full_text ?? null, w.summary ?? null, j(w.refs), w.scope ?? null, w.state, w.closed_at ?? null, w.closed_reason ?? null, j(w.data), seq);
  }
  closeWait(id: string, at: string, reason: string): boolean {
    const r = this.run("UPDATE waits SET state='closed', closed_at=?, closed_reason=?, updated_seq=? WHERE id=? AND state='open'", at, reason, this.nextSeq('waits'), id);
    return Number(r.changes) > 0;
  }
  waitRows(where = '1=1', ...p: SqlValue[]): Array<WaitRecord & { fromIdentity: string | null; toIdentities: string[] }> {
    return this.all(`SELECT * FROM waits WHERE ${where} ORDER BY since, id`, ...p).map((r) => ({
      id: String(r.id), source: String(r.source), from: (r.from_person as string) ?? null, fromIdentity: (r.from_identity as string) ?? null,
      toIdentities: pj<string[]>(r.to_identities, []), to: [], since: String(r.since), kind: (r.kind as string) ?? undefined,
      subject: pj(r.subject, undefined), text: (r.text as string) ?? undefined, full_text: (r.full_text as string) ?? undefined,
      summary: (r.summary as string) ?? undefined, refs: pj(r.refs, undefined), scope: (r.scope as string) ?? null,
      state: r.state as 'open' | 'closed', closed_at: (r.closed_at as string) ?? null, closed_reason: (r.closed_reason as string) ?? null,
      data: pj(r.data, undefined),
    }));
  }

  // ---- actions ----
  actionResult(id: string): { person: string | null; result: Record<string, unknown> } | null {
    const r = this.get('SELECT person, result FROM actions WHERE id = ?', id);
    return r ? { person: (r.person as string) ?? null, result: pj(r.result, {}) } : null;
  }
  putAction(id: string, person: string | null, type: string, at: string, request: unknown, result: unknown): void {
    this.run('INSERT OR IGNORE INTO actions (id, person, type, at, request, result) VALUES (?,?,?,?,?,?)', id, person, type, at, JSON.stringify(request), JSON.stringify(result));
  }

  // ---- sources ----
  sourceState(id: string): { cursor: string | null; last_sync: string | null; last_ok: string | null; last_error: string | null; items: number; events: number } {
    const r = this.get('SELECT * FROM sources WHERE id = ?', id);
    return { cursor: (r?.cursor as string) ?? null, last_sync: (r?.last_sync as string) ?? null, last_ok: (r?.last_ok as string) ?? null, last_error: (r?.last_error as string) ?? null, items: Number(r?.items || 0), events: Number(r?.events || 0) };
  }
  setSourceState(id: string, s: { cursor?: string | null; ok?: boolean; error?: string | null; items?: number; events?: number }): void {
    const now = new Date().toISOString(), cur = this.sourceState(id);
    this.run(`INSERT INTO sources (id, cursor, last_sync, last_ok, last_error, items, events) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET cursor=excluded.cursor, last_sync=excluded.last_sync, last_ok=excluded.last_ok, last_error=excluded.last_error, items=excluded.items, events=excluded.events`,
      id, s.cursor !== undefined ? s.cursor : cur.cursor, now, s.ok ? now : cur.last_ok, s.ok ? null : (s.error ?? cur.last_error),
      cur.items + (s.items || 0), cur.events + (s.events || 0));
  }
  putRaw(source: string, id: string, updatedAt: string | null, json: unknown): void {
    this.run('INSERT INTO raw_items (source, id, updated_at, json) VALUES (?,?,?,?) ON CONFLICT(source, id) DO UPDATE SET updated_at=excluded.updated_at, json=excluded.json', source, id, updatedAt, JSON.stringify(json));
  }
  raws(source: string): Array<{ id: string; updated_at: string | null; json: unknown }> {
    return this.all('SELECT id, updated_at, json FROM raw_items WHERE source = ? ORDER BY id', source).map((r) => ({ id: String(r.id), updated_at: (r.updated_at as string) ?? null, json: pj(r.json, null) }));
  }
  dropRawBefore(source: string, at: string): void { this.run('DELETE FROM raw_items WHERE source = ? AND updated_at < ?', source, at); }

  // ---- identities ----
  /** The sources whose list of names is full, and until when nobody needs to look again (ms). */
  private fullOfNames = new Map<string, number>();
  /** Writes down a name that nobody in the office has. A source keeps MOST_SEEN of them. One more takes the place of those
   *  that were not seen for the longest, but of none from the last day: somebody who sends made-up names fills the list
   *  once a day, and the names of the other sources stay. */
  sawIdentity(identity: string, source: string, sample: string | null): void {
    const t = Date.now(), now = new Date(t).toISOString();
    if (Number(this.run('UPDATE identities_seen SET last_seen = ?, count = count + 1, sample = COALESCE(?, sample) WHERE identity = ?', now, sample, identity).changes)) return;
    if (t < (this.fullOfNames.get(source) ?? 0)) return;
    if (Number(this.get('SELECT COUNT(*) AS n FROM identities_seen WHERE source = ?', source)?.n) >= MOST_SEEN) {
      const old = this.run('DELETE FROM identities_seen WHERE identity IN (SELECT identity FROM identities_seen WHERE source = ? AND last_seen < ? ORDER BY last_seen LIMIT ?)', source, new Date(t - 86_400_000).toISOString(), MOST_SEEN / 10);
      if (!Number(old.changes)) { this.fullOfNames.set(source, t + 600_000); return; }
    }
    this.run('INSERT INTO identities_seen (identity, source, first_seen, last_seen, count, sample) VALUES (?,?,?,?,1,?)', identity, source, now, now, sample);
  }
  identitiesSeen(): Array<{ identity: string; source: string; first_seen: string; last_seen: string; count: number; sample: string | null }> {
    return this.all('SELECT * FROM identities_seen ORDER BY count DESC').map((r) => ({ identity: String(r.identity), source: String(r.source), first_seen: String(r.first_seen), last_seen: String(r.last_seen), count: Number(r.count), sample: (r.sample as string) ?? null }));
  }
}
