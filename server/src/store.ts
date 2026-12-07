// SQLite state through node:sqlite. One file per office. The ledger table is append-only (triggers refuse UPDATE
// and DELETE); balances are always derived from it. Every write that changes what clients see records the feed
// sections it touched in `changes`, which gives cursors and deltas.
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { LedgerEntry, NormalizedEvent, StoredEvent, WaitRecord } from './types.ts';

export const SECTIONS = ['office', 'people', 'presence', 'waits', 'scores', 'team', 'shop', 'rooms', 'collectibles', 'matches', 'whats_new', 'live'] as const;
export type Section = (typeof SECTIONS)[number];

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, seq INTEGER NOT NULL, source TEXT NOT NULL, kind TEXT NOT NULL, at TEXT NOT NULL,
  actor TEXT, targets TEXT, subject TEXT, text TEXT, scope TEXT, data TEXT, hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_at ON events(at);
CREATE INDEX IF NOT EXISTS events_seq ON events(seq);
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
`;

/** Columns added after their table was first made: an older office file gets them when it opens. */
const ADDED: Array<[table: string, column: string, type: string]> = [['news', 'horizon', 'TEXT'], ['match_reports', 'mode', 'TEXT'], ['owes', 'pr_event', 'TEXT']];

const j = (v: unknown): string | null => (v === undefined || v === null ? null : JSON.stringify(v));
const pj = <T>(s: unknown, d: T): T => { if (typeof s !== 'string' || !s) return d; try { return JSON.parse(s) as T; } catch { return d; } };
type Row = Record<string, unknown>;

export class Store {
  db: DatabaseSync;
  private inTx = 0;

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    this.db.exec(SCHEMA);
    for (const [table, column, type] of ADDED) {
      if (!this.all(`PRAGMA table_info(${table})`).some((c) => c.name === column)) this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    }
    if (!this.meta('created_at')) this.setMeta('created_at', new Date().toISOString());
  }
  close(): void { this.db.close(); }

  tx<T>(fn: () => T): T {
    if (this.inTx) return fn();
    this.db.exec('BEGIN IMMEDIATE');
    this.inTx++;
    try { const r = fn(); this.db.exec('COMMIT'); return r; }
    catch (e) { try { this.db.exec('ROLLBACK'); } catch { /* already rolled back */ } throw e; }
    finally { this.inTx--; }
  }
  all(sql: string, ...p: SQLInputValue[]): Row[] { return this.db.prepare(sql).all(...p) as Row[]; }
  get(sql: string, ...p: SQLInputValue[]): Row | undefined { return this.db.prepare(sql).get(...p) as Row | undefined; }
  run(sql: string, ...p: SQLInputValue[]): { changes: number | bigint } { return this.db.prepare(sql).run(...p); }

  meta(key: string): string | null { const r = this.get('SELECT value FROM meta WHERE key = ?', key); return r ? String(r.value) : null; }
  setMeta(key: string, value: string): void { this.run('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value); }
  kv<T>(key: string, d: T): T { const r = this.get('SELECT value FROM kv WHERE key = ?', key); return r ? pj<T>(r.value, d) : d; }
  setKv(key: string, v: unknown): void { this.run('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, JSON.stringify(v)); }
  private nextSeq(name: string): number { const n = Number(this.meta('seq:' + name) || 0) + 1; this.setMeta('seq:' + name, String(n)); return n; }

  // ---- webhook deliveries (a delivery id is taken once while its signature window lasts) ----
  /** Records a delivery id of a source. False when the source sent that id before. Forgets ids past their `until`. */
  firstDelivery(source: string, id: string, until: number, now: number): boolean {
    this.run('DELETE FROM deliveries WHERE until < ?', now);
    return Number(this.run('INSERT OR IGNORE INTO deliveries (source, id, until) VALUES (?, ?, ?)', source, id, until).changes) > 0;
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
  changesSince(version: number): { sections: Set<string>; oldest: number } {
    const rows = this.all('SELECT DISTINCT section FROM changes WHERE version > ?', version);
    const oldest = Number(this.get('SELECT MIN(version) AS v FROM changes')?.v || 0);
    return { sections: new Set(rows.map((r) => String(r.section))), oldest };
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
  hasLedger(id: string): boolean { return !!this.get('SELECT 1 FROM ledger WHERE id = ?', id); }
  /** Appends an entry; returns false when the idempotency key was already used. */
  appendLedger(e: LedgerEntry): boolean {
    if (this.hasLedger(e.id)) return false;
    this.run('INSERT INTO ledger (id, seq, person, at, rule, kind, xp, coins, event, text, source, scope, group_key, meta, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      e.id, this.nextSeq('ledger'), e.person, e.at, e.rule, e.kind, Math.trunc(e.xp), Math.trunc(e.coins), e.event ?? null, e.text ?? null,
      e.source ?? null, e.scope ?? null, e.group_key ?? null, j(e.meta), new Date().toISOString());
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
  waitRows(where = '1=1', ...p: SQLInputValue[]): Array<WaitRecord & { fromIdentity: string | null; toIdentities: string[] }> {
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
  sawIdentity(identity: string, source: string, sample: string | null): void {
    const now = new Date().toISOString();
    this.run(`INSERT INTO identities_seen (identity, source, first_seen, last_seen, count, sample) VALUES (?,?,?,?,1,?)
      ON CONFLICT(identity) DO UPDATE SET last_seen=excluded.last_seen, count=count+1, sample=COALESCE(excluded.sample, sample)`, identity, source, now, now, sample);
  }
  identitiesSeen(): Array<{ identity: string; source: string; first_seen: string; last_seen: string; count: number; sample: string | null }> {
    return this.all('SELECT * FROM identities_seen ORDER BY count DESC').map((r) => ({ identity: String(r.identity), source: String(r.source), first_seen: String(r.first_seen), last_seen: String(r.last_seen), count: Number(r.count), sample: (r.sample as string) ?? null }));
  }
}
