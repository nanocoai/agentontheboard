// The world matches in the office's store: world_matches holds each match (scheduled at kickoff, live, done) with its
// line-ups and timeline; a done weekly or Play now match also leaves its result in match_results, next to the
// challenges' results (kind 'world'; the challenges' rows have no kind). Made when an office file opens.
import type { Store } from '../store.ts';
import type { CoreStats } from './stats.ts';
import type { Level, Sport } from './settings.ts';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS world_matches (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, sport TEXT NOT NULL, state TEXT NOT NULL, at TEXT NOT NULL, ends_at TEXT NOT NULL,
  duration REAL NOT NULL, engine INTEGER NOT NULL, seed INTEGER NOT NULL, format TEXT NOT NULL, home TEXT NOT NULL, away TEXT NOT NULL,
  score TEXT, sets TEXT, winner TEXT, draw INTEGER NOT NULL DEFAULT 0, best TEXT, rewards TEXT, timeline TEXT NOT NULL,
  by TEXT, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS world_matches_at ON world_matches(at);
CREATE INDEX IF NOT EXISTS world_matches_state ON world_matches(state);
-- who started a practice (practicesBy, and a newcomer's id in person-history.ts): by comes after the long timeline,
-- which a scan would read through in every row
CREATE INDEX IF NOT EXISTS world_matches_by ON world_matches(by);
`;
const RESULT_COLUMNS: Array<[string, string]> = [['kind', 'TEXT'], ['fixture', 'TEXT'], ['draw', 'INTEGER DEFAULT 0'], ['best', 'TEXT'], ['sport', 'TEXT']];

const ready = new WeakSet<Store>();
export function ensureMatchTables(store: Store): void {
  if (ready.has(store)) return;
  store.exec(SCHEMA);
  store.addColumns('match_results', RESULT_COLUMNS);
  ready.add(store);
}

export interface LineupPlayer { id: string; bot?: boolean; name?: string; cast?: string; level?: Level; role: string; spot?: [number, number]; stats: CoreStats }
export interface MatchSide { team: string; name: string; colour?: string; players: LineupPlayer[]; bench: string[]; bots_only?: boolean }
export type MatchKind = 'weekly' | 'now' | 'practice';
export interface MatchRow {
  id: string; kind: MatchKind; sport: Sport; state: 'live' | 'done'; at: string; ends_at: string; duration: number; engine: number; seed: number;
  format: Record<string, unknown>; home: MatchSide; away: MatchSide; score: [number, number] | null; sets: Array<[number, number]> | null;
  winner: string | null; draw: boolean; best: string | null; rewards: Record<string, { xp: number; coins: number }> | null; timeline: unknown[]; by: string | null; created_at: string;
}

const pj = <T>(s: unknown, d: T): T => { if (typeof s !== 'string' || !s) return d; try { return JSON.parse(s) as T; } catch { return d; } };
function rowOf(r: Record<string, unknown>, timeline = true): MatchRow {
  return {
    id: String(r.id), kind: r.kind as MatchKind, sport: r.sport as Sport, state: r.state === 'done' ? 'done' : 'live', at: String(r.at), ends_at: String(r.ends_at),
    duration: Number(r.duration), engine: Number(r.engine), seed: Number(r.seed), format: pj(r.format, {}), home: pj(r.home, {} as MatchSide), away: pj(r.away, {} as MatchSide),
    score: pj(r.score, null), sets: pj(r.sets, null), winner: r.winner == null ? null : String(r.winner), draw: !!Number(r.draw), best: r.best == null ? null : String(r.best),
    rewards: pj(r.rewards, null), timeline: timeline ? pj(r.timeline, []) : [], by: r.by == null ? null : String(r.by), created_at: String(r.created_at),
  };
}
const COLS = 'id, kind, sport, state, at, ends_at, duration, engine, seed, format, home, away, score, sets, winner, draw, best, rewards, by, created_at';

export function getMatch(store: Store, id: string): MatchRow | null { ensureMatchTables(store); const r = store.get('SELECT * FROM world_matches WHERE id = ?', id); return r ? rowOf(r) : null; }
export function liveMatches(store: Store): MatchRow[] { ensureMatchTables(store); return store.all("SELECT * FROM world_matches WHERE state = 'live' ORDER BY at").map((r) => rowOf(r)); }
/** Done matches, newest first; the first `withTimeline` carry their timeline. */
const newer = (a: string, b: string): number => (a > b ? -1 : a < b ? 1 : 0);
export function playedMatches(store: Store, limit: number, withTimeline: number, practice?: { since: string; limit: number }): MatchRow[] {
  ensureMatchTables(store);
  const done = `SELECT ${COLS} FROM world_matches WHERE state = 'done'`, order = 'ORDER BY at DESC, id DESC LIMIT ?';
  // with `practice`: practice matches only since then, at most its limit, so they never push the others out
  const found = practice
    ? [...store.all(`${done} AND kind != 'practice' ${order}`, limit), ...store.all(`${done} AND kind = 'practice' AND at > ? ${order}`, practice.since, practice.limit)]
      .sort((x, y) => newer(String(x.at), String(y.at)) || newer(String(x.id), String(y.id))).slice(0, limit)
    : store.all(`${done} ${order}`, limit);
  const rows = found.map((r) => rowOf(r, false));
  for (const m of rows.slice(0, withTimeline)) m.timeline = pj(store.get('SELECT timeline FROM world_matches WHERE id = ?', m.id)?.timeline, []);
  return rows;
}
/** Matches (weekly and now) that started in [from, to), without their timelines: who played, for the line-ups' turns. */
export function matchesBetween(store: Store, from: string, to: string): MatchRow[] {
  ensureMatchTables(store);
  return store.all(`SELECT ${COLS} FROM world_matches WHERE at >= ? AND at < ? AND kind != 'practice' ORDER BY at`, from, to).map((r) => rowOf(r, false));
}
export function practicesBy(store: Store, person: string, from: string): number {
  ensureMatchTables(store);
  return Number(store.get("SELECT COUNT(*) AS n FROM world_matches WHERE kind = 'practice' AND by = ? AND created_at >= ?", person, from)?.n || 0);
}
export function insertMatch(store: Store, m: MatchRow): void {
  ensureMatchTables(store);
  const j = (v: unknown): string | null => (v == null ? null : JSON.stringify(v));
  store.run(`INSERT INTO world_matches (id, kind, sport, state, at, ends_at, duration, engine, seed, format, home, away, score, sets, winner, draw, best, rewards, timeline, by, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    m.id, m.kind, m.sport, m.state, m.at, m.ends_at, m.duration, m.engine, m.seed, JSON.stringify(m.format), JSON.stringify(m.home), JSON.stringify(m.away),
    j(m.score), j(m.sets), m.winner, m.draw ? 1 : 0, m.best, j(m.rewards), JSON.stringify(m.timeline), m.by, m.created_at);
}
export function finishMatch(store: Store, m: MatchRow): void {
  store.run("UPDATE world_matches SET state = 'done', score = ?, sets = ?, winner = ?, draw = ?, best = ?, rewards = ? WHERE id = ?",
    JSON.stringify(m.score), m.sets ? JSON.stringify(m.sets) : null, m.winner, m.draw ? 1 : 0, m.best, m.rewards ? JSON.stringify(m.rewards) : null, m.id);
}
