// Proof posts on the board (spec/docs/board.md, Proof): a person proves activity their phone did not record with a
// photo and the minutes it shows, or a claim without a photo. A proof is a board thread with a row here. The checker
// (checker.ts: the AI service; or the world's manager, an admin's own AI agent: manager/) reads the photo: a sure
// check counts the minutes at once; anything else holds the proof until an admin or a teammate presses Approve. A
// photo like one posted before in this world is held, and so is one this server cannot compare. The photo's metadata
// goes first (photo-work.ts reads the photo in a worker thread): the checker and the board get the copy without it.
// Approved proofs add up into the day's photo and peer records (activity.ts), which pay as the sport rules say. Logs
// name proofs by their ids only: no person's minutes in a log.
import { createHash } from 'node:crypto';
import type { Office } from '../office.ts';
import type { Viewer } from '../types.ts';
import type { Activity } from './activity.ts';
import { BoardError, readsBoard, SCOPE, threadId, type Board, type Ctx, type PersonRef, type ThreadView } from '../board/board.ts';
import { iso, ms } from '../time.ts';
import { agentsOf } from '../board/agent-ids.ts';
import { chunks, marks, WORLD_LIMITS, type SqlValue } from '../db/driver.ts';
import { log, errMsg } from '../log.ts';
import { addDays, dayName, isDate, isKind, kindOf, kindWords, KIND_WORD } from './sport.ts';
import { hashBits, hashDistance, sniff } from './image.ts';
import { PHOTO_WORK, type PhotoWork, type PhotoWorkLimits } from './photo-work.ts';
import { aiService, megabytes, photoBytes, PhotosFull } from '../runtime.ts';
import { askChecker, sureMinutes, type CheckAnswer, type CheckerConfig, type CheckReply, type CheckRequest } from './checker.ts';
import { MANAGER_WAIT_MS, type ManagerRow } from '../manager/manager.ts';
import { peopleWords, shownReasons, type ManagerAnswer, type ReasonFacts } from '../manager/answer.ts';
import { nameIn } from '../one-line.ts';
import { say, type Shared } from '../words.ts';

export type ProofState = 'checking' | 'held' | 'approved' | 'rejected' | 'deleted';
export interface ProofRow {
  thread: string; person: string; date: string; minutes: number; kind: string; source: 'photo' | 'peer'; state: ProofState;
  counted: number | null; image: string | null; mime: string | null; sha256: string | null; phash: string | null;
  /** The kept photo's size, and the camera's time it had (for the checker), while the photo is kept. */
  width: number | null; height: number | null; taken_at: string | null;
  check: CheckAnswer | null; held_reason: string | null; reused: { thread: string; date: string } | null;
  approved_by: string | null; decided_at: string | null; created_at: string;
  /** The world's manager it waits for, or that read it (its token's id, and the name its admin gave it); null: the AI
   *  service, or nobody. `until`: when it goes to people if the manager has not answered. `reads`: the manager's
   *  reads of its photo. */
  checker: string | null; checker_name: string | null; until: string | null; reads: number;
}
export interface ProofInput { date?: unknown; minutes?: unknown; kind?: unknown; text?: unknown; image?: Buffer | null }
/** A proof that waits for a person's Approve, as that person's feed names it (feed.schema.json#/$defs/activity,
 *  proofs.approve): never its text or its photo. */
export interface ProofToApprove { thread: string; person: string; minutes: number; kind: string; date: string; source: 'photo' | 'peer'; at: string }
/** One of the viewer's own proofs, in their own feed (proofs.mine). */
export interface OwnProof { thread: string; state: Exclude<ProofState, 'deleted'>; minutes: number; kind: string; date: string; source: 'photo' | 'peer'; at: string; counted_minutes?: number; approved_by?: string }

/** A proof's limits. Its photo's (the file's bytes, the picture's pixels) are the runtime's: runtime.ts, proofLimits. */
export const PROOF_LIMITS = { minutes: 300, text: 2000, perDay: 10, checksPerDay: 200 } as const;
/** The world's manager reads a proof's photo at most this often, and gets the first NOTE_CHARS characters of its text
 *  (runs of spaces and line breaks as one space). */
export const PHOTO_READS = 3, NOTE_CHARS = 200;
/** Two photos whose hashes differ in at most this many of 256 bits are the same photo; a hash with fewer than
 *  INFORMATIVE_BITS bits set (a flat picture) cannot be compared, and its proof waits for a person. */
export const REUSED_BITS = 10, INFORMATIVE_BITS = 16;
/** Proof posts being read and worked on at once: one per person, and at most this many in all. */
export const UPLOADS_AT_ONCE = 8;
/** The posts a world reads at once: a quarter of its people (rounded down), at least 4 and at most UPLOADS_AT_ONCE.
 *  A post keeps its slot until its body arrives (up to UPLOAD_MS), and friends post right after the same match, often
 *  from phones on slow mobile data: 4 keep a few slow posts from refusing everyone else. A post of a 5 MB photo holds
 *  about 30 MB while it is read and worked on, so a small world (a hosted one) still keeps its peak small. */
export const uploadsAtOnce = (people: number): number => Math.min(UPLOADS_AT_ONCE, Math.max(4, Math.floor(people / 4)));
/** Proof posts a person may start in a day, whatever comes of them: refused files and posts that never arrive count
 *  too (they make no proof, so the day's 10 proofs do not stop them), and a loop cannot keep the upload slots. Kept in
 *  the store (proof_tries), as the proofs are: a restart, or a hosted world's wake, does not forget them. */
export const UPLOAD_TRIES_PER_DAY = 20;
/** The tick forgets tries older than a day (anyone's) at most this often. */
const TRIES_SWEEP_MS = 3_600_000;
/** How often the tick looks for proofs left `checking` with no check on its way (a check whose hold failed too, or a
 *  post that failed after its row), and how long ago such a proof was posted before it goes back to the checker. */
export const RECHECK_MS = 5 * 60_000;
/** A proof whose check failed and left it `checking` (its hold failed too) goes back to the checker RECHECK_MS after the
 *  failed try, then twice as long after each next one, up to RETRY_MAX_MS: so one proof that keeps failing does not use
 *  up the world's checks of the day (checksPerDay). The waits are kept in the store (kv RETRIES_KEY): a hosted world's
 *  wake keeps them. */
export const RETRY_MAX_MS = 24 * 3_600_000;
const RETRIES_KEY = 'proofs:retries';
/** By proof: the failed tries in a row, and when it may go to the checker again. */
type Retries = Record<string, { n: number; at: string }>;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS proofs (
  thread TEXT PRIMARY KEY, person TEXT NOT NULL, date TEXT NOT NULL, minutes INTEGER NOT NULL, kind TEXT NOT NULL, source TEXT NOT NULL,
  state TEXT NOT NULL, counted INTEGER, image TEXT, mime TEXT, sha256 TEXT, phash TEXT, check_json TEXT, held_reason TEXT, reused TEXT,
  approved_by TEXT, decided_at TEXT, created_at TEXT NOT NULL, width INTEGER, height INTEGER, taken_at TEXT,
  checker TEXT, checker_name TEXT, until TEXT, reads INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS proofs_person ON proofs(person, created_at);
CREATE INDEX IF NOT EXISTS proofs_date ON proofs(date);
-- the proofs still with the checker (resume; the manager's list and their time: waitingFor, expire): a world reads
-- them at each start and every RECHECK_MS, and a hosted world pays for each row it reads, so this reads those proofs
-- only, not the whole table
CREATE INDEX IF NOT EXISTS proofs_checking ON proofs(created_at) WHERE state = 'checking';
-- when each person started their proof posts (UPLOAD_TRIES_PER_DAY): a time each, nothing of the post; the tick
-- deletes those older than a day, at most an hour late (forgetTries). "Delete all my activity" keeps them, as it keeps
-- when each proof was posted, so a delete does not give the day's tries back.
CREATE TABLE IF NOT EXISTS proof_tries (person TEXT NOT NULL, at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS proof_tries_person ON proof_tries(person, at);
`;
const WAITS = "('checking', 'held')";
/** The proofs still with the checker, oldest first (resume): read through the proofs_checking index. */
export const CHECKING = "SELECT thread, created_at, checker FROM proofs WHERE state = 'checking' ORDER BY created_at";
/** What a person's feed says of proofs (forFeed), of the days that still pay: those held for their Approve, the first
 *  posted first, and their own, the last posted first. Each reads the last days' proofs only (the indexes proofs_date
 *  and proofs_person), never the whole table. A proof is posted on its day or later, so a person's own start the day
 *  before the first day that pays (a world's day may start before the same day in UTC). */
export const FEED_SQL = {
  approve: `SELECT thread, person, minutes, kind, date, source, created_at FROM proofs
    WHERE date >= ? AND state = 'held' AND person != ? ORDER BY created_at, rowid LIMIT ?`,
  mine: `SELECT thread, state, minutes, counted, kind, date, source, approved_by, created_at FROM proofs
    WHERE person = ? AND created_at >= ? AND date >= ? AND state != 'deleted' ORDER BY created_at DESC, rowid DESC LIMIT ?`,
} as const;
/** The most proofs a person's feed names: those that wait for their Approve, and their own. */
export const FEED_PROOFS = { approve: 50, mine: 10 } as const;
/** The world's manager's proofs, through the same index: those that wait for it (its list, oldest first), those whose
 *  time ended (expire), and when the next one's ends (nextDue). `clear`: a deleted proof keeps nothing of a manager
 *  (through proofs_deleted_checker). */
export const MANAGER_SQL = {
  waiting: "SELECT thread, until FROM proofs WHERE state = 'checking' AND checker = ? AND until > ? ORDER BY created_at",
  late: "SELECT thread, checker_name FROM proofs WHERE state = 'checking' AND checker IS NOT NULL AND until <= ?",
  next: "SELECT MIN(until) AS u FROM proofs WHERE state = 'checking' AND checker IS NOT NULL",
  clear: "UPDATE proofs SET checker = NULL, checker_name = NULL, until = NULL, reads = 0 WHERE state = 'deleted' AND checker IS NOT NULL",
} as const;
export const HELD = {
  noPhoto: 'No photo: it counts when a teammate approves it.',
  noChecker: 'It counts when an admin or a teammate approves it.',
  noAnswer: 'The check did not answer: it counts when an admin or a teammate approves it.',
  unsure: 'The check was not sure: it counts when an admin or a teammate approves it.',
  tooMany: 'Too many photos to check today: it counts when an admin or a teammate approves it.',
  noHash: 'This photo cannot be compared with the ones posted before: it counts when an admin or a teammate approves it.',
  unreadable: 'The photo could not be read in time, so the world did not keep it: it counts as a claim without a photo when a teammate approves it.',
  photosFull: 'This world\'s photos are full, so the photo was not kept. Ask a teammate to approve it: it then counts as a claim without a photo.',
  // (with its day, and in a club's words, when it is read: Proofs.row)
  reused: 'The photo looks like the one of an earlier proof: it counts when an admin or a teammate approves it.' as const,
  changed: 'The photo check changed before it read this photo: it counts when an admin or a teammate approves it.',
  noSend: 'The photo could not be sent to the check: it counts when an admin or a teammate approves it.',
  // the AI service's answer with `instructions` (checker.ts, CheckReply)
  foundInstructions: 'The check found instructions in the photo or its text: it counts when an admin or a teammate approves it.',
  // the world's manager, by the name its admin gave it (isolated: one-line.ts nameIn)
  own: (name: string): string => `${nameIn(name)} is its author's own AI, so a person checks it: it counts when an admin or a teammate approves it.`,
  asleep: (name: string): string => `${nameIn(name)} is not checking photos now: it counts when an admin or a teammate approves it.`,
  late: (name: string): string => `${nameIn(name)} did not check it in 30 minutes: it counts when an admin or a teammate approves it.`,
  instructions: (name: string): string => `${nameIn(name)} found instructions in the photo or its text: it counts when an admin or a teammate approves it.`,
  gaveBack: (name: string): string => `${nameIn(name)} could not check it: it counts when an admin or a teammate approves it.`,
  ended: (name: string): string => `${nameIn(name)} stopped checking photos before it checked this one: it counts when an admin or a teammate approves it.`,
};
/** The manager's answer to an id that it may not read or answer: one for every case (unknown, decided, deleted,
 *  another's, its own admin's, given back, late), so the answer tells nothing of the proof. */
export const NOT_YOURS = 'No proof with this id waits for you: see manager_waiting.';
/** A proof's text as the manager gets it, its note: runs of spaces and line breaks as one space, the first NOTE_CHARS
 *  characters. */
export const noteOf = (text: string): string => Array.from(text.replace(/\s+/g, ' ').trim()).slice(0, NOTE_CHARS).join('');
/** Whose decision changes a proof: undefined, a person's Approve or a hold before any check (a proof that waits:
 *  WAITS); 'ai', the AI service's answer (only a proof still `checking` with it); a manager's answer (only a proof
 *  still `checking` with that manager, before its time ends). */
type From = undefined | 'ai' | { manager: string; now: number };
const waitsFrom = (from: From): { sql: string; args: SqlValue[] } => from === undefined ? { sql: `state IN ${WAITS}`, args: [] }
  : from === 'ai' ? { sql: "state = 'checking' AND checker IS NULL", args: [] }
  : { sql: "state = 'checking' AND checker = ? AND until > ?", args: [from.manager, iso(from.now)] };

export class Proofs {
  /** The checker's address and token; undefined: the runtime's AI service (runtime.ts aiService: on Node from the
   *  environment, OFFICE_AI_URL and OFFICE_AI_TOKEN). Tests set it. */
  checker: CheckerConfig | null | undefined = undefined;
  /** The photo work's limits (photo-work.ts). Tests set them. */
  photoLimits: PhotoWorkLimits = PHOTO_WORK;
  /** The board's threads that are a proof with nothing left to decide (approved, rejected or deleted), as a condition on
   *  board_threads: a club's Open list leaves them out (board.ts, list). It finds each by the proof's own key. */
  readonly decided = `EXISTS (SELECT 1 FROM proofs WHERE proofs.thread = board_threads.id AND proofs.state NOT IN ${WAITS})`;
  private o: Office;
  private a: Activity;
  private queue: string[] = [];
  /** The proofs whose check is on its way: queued, or with the checker. */
  private checks = new Set<string>();
  private busy = false;
  private resumed = false;
  /** When resume looks again for proofs left `checking`. */
  private nextLook = 0;
  private waiting = new Map<string, Array<() => void>>();
  private uploading = new Set<string>();
  /** When forgetTries last ran. */
  private triesSwept = -Infinity;
  constructor(o: Office, a: Activity) {
    this.o = o; this.a = a;
    o.store.exec(SCHEMA);
    // a store made before the photo's size and time were kept
    o.store.addColumns('proofs', [['width', 'INTEGER'], ['height', 'INTEGER'], ['taken_at', 'TEXT']]);
    // and before the world's manager
    o.store.addColumns('proofs', [['checker', 'TEXT'], ['checker_name', 'TEXT'], ['until', 'TEXT'], ['reads', 'INTEGER NOT NULL DEFAULT 0']]);
    // deleted proofs that still name a manager: code from before the manager (a rollback) deletes a proof and leaves
    // its columns. Each start clears them, reading those rows only (the index holds no other)
    o.store.exec("CREATE INDEX IF NOT EXISTS proofs_deleted_checker ON proofs(thread) WHERE state = 'deleted' AND checker IS NOT NULL");
    o.store.run(MANAGER_SQL.clear);
  }

  /** The AI service the proofs go to: none while an admin chose No AI (manager/manager.ts noAi). */
  private config(): CheckerConfig | null {
    if (this.o.manager?.noAi()) return null;
    return this.checker === undefined ? aiService(this.o.runtime) : this.checker;
  }
  /** A text in the world's words (words.ts). */
  private say(text: Shared, ...values: Array<string | number>): string { return say(this.o.cfg.world.theme, text, ...values); }
  row(thread: string): ProofRow | null {
    const r = this.o.store.get('SELECT * FROM proofs WHERE thread = ?', thread);
    if (!r) return null;
    const reused = parse<{ thread: string; date: string } | null>(r.reused, null);
    // (a proof that older code held has the older words of HELD.noChecker in the store)
    const held = (r.held_reason as string | null)?.replace(/^This world has no photo check: i/, 'I') ?? null;
    return {
      thread: String(r.thread), person: String(r.person), date: String(r.date), minutes: Number(r.minutes), kind: String(r.kind), source: r.source === 'peer' ? 'peer' : 'photo',
      state: String(r.state) as ProofState, counted: r.counted == null ? null : Number(r.counted), image: (r.image as string) ?? null, mime: (r.mime as string) ?? null,
      sha256: (r.sha256 as string) ?? null, phash: (r.phash as string) ?? null,
      width: r.width == null ? null : Number(r.width), height: r.height == null ? null : Number(r.height), taken_at: (r.taken_at as string) ?? null,
      check: parse<CheckAnswer | null>(r.check_json, null), reused,
      // a photo used before: the day it was posted for comes from `reused`, and the words are the world's
      held_reason: held && reused ? `${this.say('The photo looks like the one of {0}an earlier proof{1} ({2})', '', '', dayName(reused.date))}: it counts when an admin or a teammate approves it.`
        : held === HELD.reused ? this.say(HELD.reused) : held,
      approved_by: (r.approved_by as string) ?? null, decided_at: (r.decided_at as string) ?? null, created_at: String(r.created_at),
      checker: (r.checker as string) ?? null, checker_name: (r.checker_name as string) ?? null, until: (r.until as string) ?? null, reads: Number(r.reads || 0),
    };
  }

  // ---- what the board shows ----
  /** Who may press Approve on a proof: an admin or a teammate (any other person, not an agent), while it waits. */
  mayApprove(v: Viewer, p: Pick<ProofRow, 'person' | 'state'>): boolean {
    if (!v.person || !v.member || v.person === p.person || (p.state !== 'held' && p.state !== 'checking')) return false;
    return this.o.ids.people.get(v.person)?.kind === 'human';
  }
  /** Who sees a proof's photo: its person, an admin, or a teammate who may approve it now. People only, no agent. */
  maySee(v: Viewer, p: ProofRow): boolean {
    if (!v.person || !v.member || this.o.ids.people.get(v.person)?.kind !== 'human') return false;
    return v.person === p.person || v.admin || this.mayApprove(v, p);
  }
  /** The proof in a thread (board.schema.json#/$defs/proof), as `v` sees it. A deleted one: whose it was, with a
   *  photo or not, and its state; nothing of the activity. */
  doc(p: ProofRow, ref: (id: string) => PersonRef, v: Viewer): Record<string, unknown> {
    if (p.state === 'deleted') return { person: p.person, source: p.source, state: p.state };
    const out: Record<string, unknown> = { person: p.person, date: p.date, minutes: p.minutes, kind: p.kind, source: p.source, state: p.state };
    if (p.state === 'approved' && p.counted != null) out.counted_minutes = p.counted;
    if (p.image && this.maySee(v, p)) out.image = `/v0/board/proofs/${encodeURIComponent(p.thread)}/image`;
    if (p.check) {
      // its reasons are words about the photo: they show only to those who may see it. Its kind shows to all: only one
      // of the world's kinds (a word that older code kept from a checker shows no more)
      out.check = { confidence: p.check.confidence, minutes: p.check.minutes, date: p.check.date, ...(isKind(p.check.kind) ? { kind: p.check.kind } : {}), ...(this.maySee(v, p) ? { reasons: p.check.reasons } : {}) };
      // who read the photo: the world's manager when the answer is its own (by the name its admin gave it), else the AI
      // service (a proof that waited for a manager and that code from before the manager sent to the AI service)
      out.checked_by = p.checker && p.check.manager === p.checker ? { by: 'agent', agent: p.checker_name || 'The manager' } : { by: 'ai' };
    }
    // while it is with a checker: who reads it, and for the world's manager until when it waits for it (then for
    // people). The apps say so ("Rosa's Claude, an admin's own AI, checks it, mostly within 30 minutes.")
    if (p.state === 'checking') out.waits_for = p.checker ? { by: 'agent', agent: p.checker_name || 'The manager', ...(p.until ? { until: p.until } : {}) } : { by: 'ai' };
    if (p.state === 'held' && p.held_reason) out.held_reason = p.held_reason;
    if (p.reused) out.reused = p.reused;
    if (p.approved_by) out.approved_by = ref(p.approved_by);
    if (p.decided_at) out.decided_at = p.decided_at;
    return out;
  }
  /** The short form on a thread list's summaries (a deleted proof: its state only). */
  short(p: ProofRow): Record<string, unknown> { return p.state === 'deleted' ? { state: p.state } : { state: p.state, minutes: p.minutes, kind: p.kind, date: p.date }; }

  // ---- what each person's feed says ----
  /** The proofs held for this person's Approve (mayApprove), the first posted first, at most FEED_PROOFS.approve. Their
   *  people are still in the world, and their days still pay (Activity.payFrom): a proof that nobody approves leaves the
   *  list by itself then, as a teammate cannot refuse one. It stays on the board, and Approve still works there. (Its
   *  thread's Resolve changes nothing of the proof: it waits until somebody approves or refuses it.) None for an agent, a
   *  guest, or who may not read the board. */
  toApprove(v: Viewer, now = this.o.now()): ProofToApprove[] {
    // (a held proof of somebody else's: whether this person approves proofs at all)
    if (!this.a.on() || !this.mayApprove(v, { person: '', state: 'held' }) || !readsBoard(this.o, v)) return [];
    return this.o.store.all(FEED_SQL.approve, this.a.payFrom(this.a.today(now)), v.person, FEED_PROOFS.approve)
      .filter((r) => this.o.ids.people.has(String(r.person)))
      .map((r) => ({ thread: String(r.thread), person: String(r.person), minutes: Number(r.minutes), kind: String(r.kind), date: String(r.date), source: r.source === 'peer' ? 'peer' : 'photo', at: String(r.created_at) }));
  }
  /** This person's own proofs of the days that still pay, the last posted first, at most FEED_PROOFS.mine: where each
   *  stands, so the app can say that one still waits, and that one counts or was refused. */
  mine(v: Viewer, now = this.o.now()): OwnProof[] {
    if (!this.a.on() || !v.person || !v.member || !readsBoard(this.o, v)) return [];
    const from = this.a.payFrom(this.a.today(now));
    return this.o.store.all(FEED_SQL.mine, v.person, addDays(from, -1), from, FEED_PROOFS.mine).map((r) => ({
      thread: String(r.thread), state: String(r.state) as OwnProof['state'], minutes: Number(r.minutes), kind: String(r.kind), date: String(r.date), source: r.source === 'peer' ? 'peer' : 'photo', at: String(r.created_at),
      ...(r.state === 'approved' && r.counted != null ? { counted_minutes: Number(r.counted) } : {}), ...(r.approved_by ? { approved_by: String(r.approved_by) } : {}),
    }));
  }
  /** The `proofs` of a person's own entry in the feed's activity section; null when there is nothing to say. */
  forFeed(v: Viewer, now = this.o.now()): { approve: ProofToApprove[]; mine: OwnProof[] } | null {
    const approve = this.toApprove(v, now), mine = this.mine(v, now);
    return approve.length || mine.length ? { approve, mine } : null;
  }

  // ---- posting ----
  /** Throws unless `v` may post a proof now: a world that counts activity, a person (not an agent), under the day's
   *  limit. The routes ask before they read a post's body. */
  mayPost(v: Viewer): void {
    if (!this.a.on()) throw new BoardError(404, 'not_found', 'This world does not count activity.');
    const me = v.person;
    if (!me || !v.member) throw new BoardError(401, 'unauthorized', this.say('Sign in to post a proof.'));
    if (this.o.ids.people.get(me)?.kind !== 'human') throw new BoardError(403, 'forbidden', this.say('Only people post proofs.'));
    const day = Number(this.o.store.get('SELECT COUNT(*) AS n FROM proofs WHERE person = ? AND created_at >= ?', me, iso(this.o.now() - 86_400_000))?.n || 0);
    if (day >= PROOF_LIMITS.perDay) throw new BoardError(429, 'rate_limited', this.say('At most {0} proofs a day.', PROOF_LIMITS.perDay), 3600);
  }
  /** Starts reading a person's proof post (after mayPost), or throws while another of theirs, or as many as the world
   *  reads at once (uploadsAtOnce), are being read, or when they started UPLOAD_TRIES_PER_DAY posts in the last day.
   *  Call the answer when the post is done. */
  startUpload(person: string): () => void {
    const S = this.o.store, now = this.o.now(), since = iso(now - 86_400_000);
    const tried = S.get('SELECT COUNT(*) AS n, MIN(at) AS first FROM proof_tries WHERE person = ? AND at > ?', person, since);
    if (Number(tried?.n || 0) >= UPLOAD_TRIES_PER_DAY) throw new BoardError(429, 'rate_limited', this.say('At most {0} tries a day to post a proof. Try again later.', UPLOAD_TRIES_PER_DAY), Math.max(1, Math.ceil((ms(String(tried!.first)) + 86_400_000 - now) / 1000)));
    if (this.uploading.has(person)) throw new BoardError(429, 'rate_limited', this.say('Another proof of yours is on its way. Wait for it.'), 10);
    if (this.uploading.size >= uploadsAtOnce(this.o.players())) throw new BoardError(429, 'rate_limited', this.say('Many proofs are on their way. Try again in a moment.'), 10);
    S.run('INSERT INTO proof_tries (person, at) VALUES (?, ?)', person, iso(now));
    this.uploading.add(person);
    let open = true;
    return () => { if (open) { open = false; this.uploading.delete(person); } };
  }
  /** Posts a proof: checks what was sent, reads the photo (the runtime's photo work: a worker thread on Node), starts
   *  its thread, keeps the photo without its metadata (the runtime's photo store) and starts the check. Answers at
   *  once: a proof with the checker is `checking`, and moves to `approved` or `held` when the check answers (settled()
   *  waits for that). */
  async post(board: Board, c: Ctx, input: ProofInput): Promise<ThreadView> {
    this.mayPost(c.viewer);
    const me = c.viewer.person!;
    const today = this.a.today(), from = this.a.paysFrom(me);
    const date = input.date;
    if (!isDate(date)) throw new BoardError(400, 'invalid', 'date is a day, as YYYY-MM-DD.');
    if (date > today) throw new BoardError(400, 'invalid', 'The date is after today.');
    if (date < from.date) throw new BoardError(400, 'invalid', from.why || this.say('A proof is for today or the {0} days before.', this.a.rules.pay_days - 1));
    const minutes = typeof input.minutes === 'string' && /^\d{1,4}$/.test(input.minutes) ? Number(input.minutes) : input.minutes;
    if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 1 || minutes > PROOF_LIMITS.minutes) throw new BoardError(400, 'invalid', `minutes is a whole number from 1 to ${PROOF_LIMITS.minutes}.`);
    if (typeof input.kind !== 'string' || !KIND_WORD.test(input.kind)) throw new BoardError(400, 'invalid', 'kind is a word such as padel, soccer or running.');
    const kind = kindOf(input.kind);
    if (input.text !== undefined && input.text !== null && typeof input.text !== 'string') throw new BoardError(400, 'invalid', 'text is a text.');
    const text = typeof input.text === 'string' ? input.text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim() : '';
    if (text.length > PROOF_LIMITS.text) throw new BoardError(400, 'invalid', this.say('A proof\'s text has at most {0} characters.', PROOF_LIMITS.text));
    const image = input.image && input.image.length ? input.image : null;
    let work: PhotoWork | null = null;
    if (image) {
      const most = photoBytes(this.o.runtime.proofLimits);
      if (image.length > most) throw new BoardError(413, 'too_large', `The photo is larger than ${megabytes(most)} MB.`);
      if (!sniff(image)) throw new BoardError(400, 'invalid', 'The photo is a JPEG or a PNG.');
      work = await this.o.runtime.photoWork(image, this.photoLimits);
      if (work.invalid) throw new BoardError(400, 'invalid', work.invalid);
      this.mayPost(c.viewer); // the day's limit again: other posts may have ended meanwhile
    }
    // the photo kept: the copy without metadata (none when the work stopped before it); the file's fingerprint stays
    const info = work?.info ?? null, kept = info && work?.stripped ? work.stripped : null;
    const sha = image ? createHash('sha256').update(image).digest('hex') : null, ph = kept ? work!.phash : null;
    // the photo first, named by its thread's id, then the thread: a photo that fails leaves no thread. A store with no
    // room for it (a hosted world's photos are full) keeps the proof, as a claim without its photo; any other failure
    // fails the post. A thread that fails takes its photo with it.
    const id = threadId();
    let file = kept && info ? `${id}.${info.type === 'image/png' ? 'png' : 'jpg'}` : null, full = false;
    if (file && kept) {
      // the board's limits first, counting nothing (its post counts them): a post they refuse writes no photo
      board.room(c);
      try { await this.o.runtime.photos.put(file, kept); }
      catch (e) { if (!(e instanceof PhotosFull)) throw e; file = null; full = true; log.warn('a proof photo was not kept: the photo store is full', { proof: id }); }
    }
    let t: ThreadView;
    try { t = await board.post(c, { title: `${minutes} min of ${kindWords(kind)}, ${dayName(date)}`, body: text }, id); }
    catch (e) { this.removeFiles([file]); throw e; }
    this.o.store.run(`INSERT INTO proofs (thread, person, date, minutes, kind, source, state, image, mime, sha256, phash, width, height, taken_at, created_at) VALUES (?,?,?,?,?,?,'checking',?,?,?,?,?,?,?,?)`,
      t.id, me, date, minutes, kind, file ? 'photo' : 'peer', file, file ? info!.type : null, sha, ph, file ? info!.width : null, file ? info!.height : null, file ? info!.taken_at : null, iso(this.o.now()));
    log.info('proof posted', { proof: t.id });
    // what happens to it: held for a person, or the check
    const reused = image ? this.reusedBy(t.id, sha, ph) : null;
    const cfg = this.config();
    if (!image) this.hold(t.id, HELD.noPhoto);
    else if (!file) this.hold(t.id, full ? HELD.photosFull : HELD.unreadable);
    else if (reused) {
      // a deleted proof's day is gone with it: the reason says no day, and points to no thread
      this.hold(t.id, HELD.reused, reused.deleted ? {} : { reused: { thread: reused.thread, date: reused.date } });
    }
    else if (!ph || hashBits(ph) < INFORMATIVE_BITS) this.hold(t.id, HELD.noHash);
    else {
      // who reads it: the world's manager (never its own admin's proof, and not while it makes no calls), else the AI
      // service, else people
      const m = this.o.manager.current();
      if (m && m.admin === me) this.hold(t.id, HELD.own(m.name));
      else if (m && this.o.manager.asleep(m)) this.hold(t.id, HELD.asleep(m.name));
      else if (m) this.toManager(t.id, m);
      else if (!cfg) this.hold(t.id, HELD.noChecker);
      else this.enqueue(t.id);
    }
    // its author's feed says that it is being checked (a held one said so already: hold)
    if (this.row(t.id)?.state === 'checking') this.o.changed(['activity']);
    return board.thread(c, t.id);
  }
  /** The earliest other proof in this world with the same photo, or one whose hash is near (deleted proofs too: their
   *  fingerprints stay, so a photo cannot pay twice). */
  private reusedBy(thread: string, sha: string | null, hash: string | null): { thread: string; date: string; deleted: boolean } | null {
    const ph = hash && hashBits(hash) >= INFORMATIVE_BITS ? hash : null;
    for (const r of this.o.store.all('SELECT thread, date, state, sha256, phash FROM proofs WHERE thread != ? AND (sha256 IS NOT NULL OR phash IS NOT NULL) ORDER BY created_at', thread)) {
      if ((sha && r.sha256 === sha) || (ph && typeof r.phash === 'string' && r.phash.length === ph.length && hashDistance(ph, r.phash) <= REUSED_BITS)) return { thread: String(r.thread), date: String(r.date), deleted: r.state === 'deleted' };
    }
    return null;
  }

  // ---- the check ----
  private enqueue(thread: string): void {
    this.checks.add(thread);
    this.queue.push(thread);
    if (this.busy) return;
    this.busy = true;
    void (async () => {
      try {
        while (this.queue.length) {
          const job = this.queue.shift()!;
          try { await this.check(job); }
          catch (e) {
            log.warn('proof check failed', { proof: job, error: errMsg(e) });
            this.putOff(job);
            // the hold can fail as the check did (the store): the proof stays `checking`, and a later tick sends it to
            // the checker again (resume); or only its notice fails, and the proof is held. The queue goes on (nothing
            // waits for this loop, so an error out of it would stop the server).
            let held = false;
            try { held = this.setHeld(job, HELD.noAnswer, {}, 'ai'); if (held) this.o.changed(['activity']); }
            catch (x) { log.error(held ? 'proof check failed; the proof was held, but its notice failed' : 'proof check failed, and the proof was not held', { proof: job, error: errMsg(x) }); }
          }
          this.checks.delete(job);
          for (const fn of this.waiting.get(job) || []) fn();
          this.waiting.delete(job);
        }
      } finally { this.busy = false; }
    })();
  }
  /** Resolves when the proof's check is over, or after `ms`. */
  settled(thread: string, wait: number): Promise<void> {
    if (this.row(thread)?.state !== 'checking') return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, wait);
      timer.unref();
      const list = this.waiting.get(thread) || [];
      list.push(() => { clearTimeout(timer); resolve(); });
      this.waiting.set(thread, list);
    });
  }
  /** Proofs left `checking` with no check on its way go back to the checker (each tick calls this, by prune): at the
   *  first tick all of them (a restart left them with the checker), later, every RECHECK_MS, the ones posted that long
   *  ago (a check whose hold failed too, or a post that failed after its row). A proof is never lost on its way, and
   *  never counts without the checker's answer or a person's Approve, nor twice: a decision changes only a proof that
   *  waits (WAITS). */
  resume(now = this.o.now()): void {
    if (this.resumed && now < this.nextLook) return;
    const first = !this.resumed;
    this.resumed = true;
    this.nextLook = now + RECHECK_MS;
    const rows = this.o.store.all(CHECKING), retries = this.o.store.kv<Retries>(RETRIES_KEY, {});
    // a world with a manager sends nothing to the AI service: a proof left with it goes to people (the checker changed)
    const manager = this.o.manager.current();
    let moved = false;
    for (const r of rows) {
      // the manager's proofs wait for its answer, or for their time (expire)
      if (r.checker != null) continue;
      const thread = String(r.thread), posted = Date.parse(String(r.created_at)) || 0;
      if (manager) { if (this.setHeld(thread, HELD.changed, {}, 'ai')) moved = true; continue; }
      // a proof whose last tries failed waits for its time (putOff), after a restart too
      const after = retries[thread] ? Date.parse(retries[thread].at) : -Infinity;
      if (!this.checks.has(thread) && (first || now - posted >= RECHECK_MS) && !(now < after)) this.enqueue(thread);
    }
    if (moved) this.o.changed(['activity']);
    // the waits of proofs no longer with the checker go
    const gone = Object.keys(retries).filter((t) => !rows.some((r) => String(r.thread) === t && r.checker == null && !manager));
    if (gone.length) { for (const t of gone) delete retries[t]; this.o.store.setKv(RETRIES_KEY, retries); }
  }
  /** After a failed check of a proof: its next try waits RECHECK_MS, twice as long as the one before after each next
   *  failure, up to RETRY_MAX_MS (resume). Kept until the proof leaves `checking`. When the store cannot keep it
   *  either, the next look tries again as before. */
  private putOff(thread: string): void {
    try {
      const retries = this.o.store.kv<Retries>(RETRIES_KEY, {}), n = (retries[thread]?.n ?? 0) + 1;
      retries[thread] = { n, at: iso(this.o.now() + Math.min(RETRY_MAX_MS, RECHECK_MS * 2 ** Math.min(n - 1, 20))) };
      this.o.store.setKv(RETRIES_KEY, retries);
    } catch (e) { log.error('proof check failed, and its next try could not be put off', { proof: thread, error: errMsg(e) }); }
  }
  /** Sends a proof's kept photo (without metadata; the camera's time as its own field) to the checker. */
  private async check(thread: string): Promise<void> {
    const p = this.row(thread);
    if (!p || p.state !== 'checking' || p.checker) return;
    const cfg = this.config();
    if (!cfg) return this.hold(thread, HELD.noChecker, {}, 'ai');
    // at most checksPerDay photos a day go to a checker
    if (!this.takeCheck()) return this.hold(thread, HELD.tooMany, {}, 'ai');
    const today = this.a.today();
    const bytes = await this.readImage(p);
    if (!bytes || !p.mime || !p.width || !p.height) return this.hold(thread, HELD.noAnswer, {}, 'ai');
    const cfgW = this.o.cfg;
    const req: CheckRequest = {
      world: { id: cfgW.office.id, theme: cfgW.world.theme, timezone: cfgW.office.timezone || 'UTC', today },
      claim: { proof: thread, date: p.date, minutes: p.minutes, kind: p.kind, text: this.o.store.boardThread(thread)?.body || '' },
      image: { type: p.mime, width: p.width, height: p.height, taken_at: p.taken_at, data: bytes.toString('base64') },
    };
    let reply: CheckReply;
    try { reply = await askChecker(cfg, req); }
    catch (e) { log.info('proof check: no answer', { proof: thread, why: errMsg(e).slice(0, 160) }); return this.hold(thread, HELD.noAnswer, {}, 'ai'); }
    // its reasons are kept as the manager's are (manager/answer.ts): only those that pass the checks, or none
    const answer: CheckAnswer = { ...reply.answer, reasons: shownReasons(reply.answer.reasons, this.reasonFacts(p, reply.answer)) };
    // instructions in the photo or the note: people decide, whatever the rest of the answer says
    if (reply.instructions) {
      log.info('proof checked: instructions found', { proof: thread });
      return this.hold(thread, HELD.foundInstructions, { check: answer }, 'ai');
    }
    const counted = sureMinutes(answer, p);
    log.info('proof checked', { proof: thread });
    if (counted !== null) this.approve(thread, counted, null, answer, 'ai');
    else this.hold(thread, HELD.unsure, { check: answer }, 'ai');
  }
  /** What a check's reasons may say (manager/answer.ts, checkReason): the claim's and the reading's numbers, and the
   *  words of the world's people's names, which they may not say. */
  private reasonFacts(p: ProofRow, reading: CheckAnswer): ReasonFacts {
    return { claim: p, reading, names: peopleWords(this.o.cfg.people.map((x) => x.name)) };
  }
  /** One of the day's checks (checksPerDay: the AI service's and the manager's together): false when none is left. */
  private takeCheck(): boolean {
    const today = this.a.today(), sent = this.o.store.kv<{ date: string; n: number }>('proofs:checks', { date: '', n: 0 });
    const n = sent.date === today ? sent.n : 0;
    if (n >= PROOF_LIMITS.checksPerDay) return false;
    this.o.store.setKv('proofs:checks', { date: today, n: n + 1 });
    return true;
  }
  /** Whether a world's proofs go to the AI service when it has no manager. */
  aiChecks(): boolean { return !!this.config(); }

  // ---- decisions ----
  private hold(thread: string, why: string, extra: { check?: CheckAnswer; reused?: { thread: string; date: string } } = {}, from?: From): void {
    if (this.setHeld(thread, why, extra, from)) this.o.changed(['activity']);
  }
  /** Holds a proof that waits for `from`'s decision (From) for a person, for `why`: true when it changed. */
  private setHeld(thread: string, why: string, extra: { check?: CheckAnswer; reused?: { thread: string; date: string } } = {}, from?: From): boolean {
    const w = waitsFrom(from);
    return Number(this.o.store.run(`UPDATE proofs SET state = 'held', held_reason = ?, check_json = COALESCE(?, check_json), reused = COALESCE(?, reused) WHERE thread = ? AND ${w.sql}`,
      why, extra.check ? JSON.stringify(extra.check) : null, extra.reused ? JSON.stringify(extra.reused) : null, thread, ...w.args).changes) > 0;
  }
  private approve(thread: string, counted: number, by: string | null, check?: CheckAnswer, from?: From): boolean {
    const p = this.row(thread);
    if (!p) return false;
    const now = this.o.now(), w = waitsFrom(from);
    let done = false;
    this.o.store.tx(() => {
      done = Number(this.o.store.run(`UPDATE proofs SET state = 'approved', counted = ?, approved_by = ?, decided_at = ?, held_reason = NULL, check_json = COALESCE(?, check_json) WHERE thread = ? AND ${w.sql}`,
        counted, by, iso(now), check ? JSON.stringify(check) : null, thread, ...w.args).changes) > 0;
      if (done) this.recount(p.person, p.date, p.source, now);
    });
    if (done) { log.info('proof approved', { proof: thread, by: by || 'check' }); this.o.changed(['activity', 'scores']); }
    return done;
  }
  /** A day's photo or peer record: the sum of its approved proofs; then the day pays what it earns now. */
  private recount(person: string, date: string, source: 'photo' | 'peer', now: number): void {
    const rows = this.o.store.all("SELECT kind, counted FROM proofs WHERE person = ? AND date = ? AND source = ? AND state = 'approved'", person, date, source);
    const sum = Math.min(1440, rows.reduce((n, r) => n + Number(r.counted || 0), 0));
    if (sum > 0) this.a.put(person, date, source, sum, rows.map((r) => ({ kind: String(r.kind), minutes: Math.min(1440, Number(r.counted)) })).filter((s) => s.minutes > 0), now);
    else this.a.drop(person, date, source);
    this.a.score(person, date, now);
  }
  /** After a reply that approves a proof thread (board.ts): the proof counts its claimed minutes. */
  approvedBy(thread: string, by: string): void {
    const p = this.row(thread);
    if (p && (p.state === 'held' || p.state === 'checking')) this.approve(thread, p.minutes, by);
  }
  /** An admin refuses a proof (POST <board>/proofs/<id>/reject): it counts no more (what it paid stays). */
  reject(board: Board, c: Ctx, thread: string): ThreadView {
    const p = this.row(thread);
    if (!this.a.on() || !p) throw new BoardError(404, 'not_found', this.say('No such proof.'));
    if (!c.viewer.admin) throw new BoardError(403, 'forbidden', this.say('Only an admin can reject a proof.'));
    if (p.state === 'deleted' || p.state === 'rejected') throw new BoardError(409, 'invalid', this.say(p.state === 'rejected' ? 'This proof was rejected already.' : 'This proof was deleted.'));
    const now = this.o.now();
    this.o.store.tx(() => {
      this.o.store.run("UPDATE proofs SET state = 'rejected', held_reason = NULL, approved_by = NULL, decided_at = ? WHERE thread = ?", iso(now), thread);
      if (p.state === 'approved') { this.recount(p.person, p.date, p.source, now); this.a.lowerBest(p.person, p.date); }
    });
    log.info('proof rejected', { proof: thread, by: c.viewer.person });
    this.o.changed(['activity']);
    return board.thread(c, thread);
  }

  // ---- the world's manager (manager/: its token and its tools) ----
  /** A new proof waits for the manager's reading until MANAGER_WAIT_MS from now (one of the day's checks), then for
   *  people (expire). */
  private toManager(thread: string, m: ManagerRow): void {
    if (!this.takeCheck()) return this.hold(thread, HELD.tooMany);
    this.o.store.run("UPDATE proofs SET checker = ?, checker_name = ?, until = ? WHERE thread = ? AND state = 'checking'", m.id, m.name, iso(this.o.now() + MANAGER_WAIT_MS), thread);
    log.info('proof waits for the manager', { proof: thread });
  }
  /** Whether a proof waits for this manager's answer now. */
  private waitsFor(p: ProofRow | null, manager: string, now: number): p is ProofRow {
    return !!p && p.state === 'checking' && p.checker === manager && !!p.until && p.until > iso(now);
  }
  /** The proofs that wait for a manager's answer, oldest first: each one's thread and until. */
  waitingFor(manager: string, now = this.o.now()): Array<{ thread: string; until: string }> {
    return this.o.store.all(MANAGER_SQL.waiting, manager, iso(now)).map((r) => ({ thread: String(r.thread), until: String(r.until) }));
  }
  /** What the manager gets of a proof that waits for it (manager_read): the claim, the note, and the photo without
   *  its metadata, at most PHOTO_READS times; nothing else of the world. */
  async readFor(m: ManagerRow, thread: string): Promise<{ data: { id: string; kind: 'proof'; claim: { date: string; minutes: number; kind: string }; note: string }; image: Buffer; mime: string } | { error: string }> {
    const now = this.o.now(), p = this.row(thread);
    if (!this.waitsFor(p, m.id, now)) return { error: NOT_YOURS };
    // a read counts before the photo is read
    if (!Number(this.o.store.run("UPDATE proofs SET reads = reads + 1 WHERE thread = ? AND state = 'checking' AND checker = ? AND reads < ?", thread, m.id, PHOTO_READS).changes)) {
      return { error: `You read this photo ${PHOTO_READS} times. Answer with manager_check_proof, or hand it back with manager_give_back.` };
    }
    const bytes = await this.readImage(p);
    // decided while the photo was read (a person's Approve, the token's end): the photo stays here
    if (!this.waitsFor(this.row(thread), m.id, this.o.now())) return { error: NOT_YOURS };
    if (!bytes || !p.mime) {
      this.hold(thread, HELD.noSend, {}, { manager: m.id, now: this.o.now() });
      return { error: 'This photo cannot be read now, so the proof waits for people.' };
    }
    const note = noteOf(this.o.store.boardThread(thread)?.body || '');
    return { data: { id: thread, kind: 'proof', claim: { date: p.date, minutes: p.minutes, kind: p.kind }, note }, image: bytes, mime: p.mime };
  }
  /** The manager's reading of a proof that waits for it (manager_check_proof): with `instructions`, the proof waits
   *  for people whatever the rest says; else the sure rule decides, as for the AI service. The proof keeps the reasons
   *  that pass the checks (manager/answer.ts), or "Read by <name>." when none does. One answer a proof. */
  answerFrom(m: ManagerRow, a: ManagerAnswer): { id: string; state: 'approved' | 'held'; counted_minutes?: number; reasons_shown: number } | { error: string } {
    const now = this.o.now(), p = this.row(a.id);
    if (!this.waitsFor(p, m.id, now)) return { error: NOT_YOURS };
    const shown = shownReasons(a.answer.reasons, this.reasonFacts(p, a.answer));
    const check: CheckAnswer = { minutes: a.answer.minutes, date: a.answer.date, confidence: a.answer.confidence, reasons: shown.length ? shown : [`Read by ${nameIn(m.name)}.`], manager: m.id };
    const from: From = { manager: m.id, now };
    if (a.instructions) {
      if (!this.setHeld(p.thread, HELD.instructions(m.name), { check }, from)) return { error: NOT_YOURS };
      log.info('proof checked by the manager: instructions found', { proof: p.thread });
      this.o.changed(['activity']);
      return { id: p.thread, state: 'held', reasons_shown: shown.length };
    }
    const counted = sureMinutes(a.answer, p);
    log.info('proof checked by the manager', { proof: p.thread });
    if (counted !== null) {
      if (!this.approve(p.thread, counted, null, check, from)) return { error: NOT_YOURS };
      return { id: p.thread, state: 'approved', counted_minutes: counted, reasons_shown: shown.length };
    }
    if (!this.setHeld(p.thread, HELD.unsure, { check }, from)) return { error: NOT_YOURS };
    this.o.changed(['activity']);
    return { id: p.thread, state: 'held', reasons_shown: shown.length };
  }
  /** The manager hands a proof back (manager_give_back): it waits for people now. */
  giveBack(m: ManagerRow, thread: string): { id: string; state: 'held' } | { error: string } {
    const now = this.o.now();
    if (!this.waitsFor(this.row(thread), m.id, now) || !this.setHeld(thread, HELD.gaveBack(m.name), {}, { manager: m.id, now })) return { error: NOT_YOURS };
    log.info('proof given back by the manager', { proof: thread });
    this.o.changed(['activity']);
    return { id: thread, state: 'held' };
  }
  /** A manager came (manager/manager.ts make): the proofs the AI service has not answered go to people, in the
   *  caller's transaction. How many. */
  checkerChanged(): number {
    return Number(this.o.store.run("UPDATE proofs SET state = 'held', held_reason = ? WHERE state = 'checking' AND checker IS NULL", HELD.changed).changes);
  }
  /** A manager's token ended: the proofs that wait for it go to people at once, in the caller's transaction. How
   *  many. */
  managerEnded(m: ManagerRow): number {
    return Number(this.o.store.run("UPDATE proofs SET state = 'held', held_reason = ? WHERE state = 'checking' AND checker = ?", HELD.ended(m.name), m.id).changes);
  }
  /** The manager's proofs whose time ended go to people (each tick): true when any did. */
  expire(now = this.o.now()): boolean {
    let moved = false;
    for (const r of this.o.store.all(MANAGER_SQL.late, iso(now))) {
      const thread = String(r.thread);
      if (!Number(this.o.store.run("UPDATE proofs SET state = 'held', held_reason = ? WHERE thread = ? AND state = 'checking' AND checker IS NOT NULL", HELD.late(String(r.checker_name || 'The manager')), thread).changes)) continue;
      log.info('proof went to people: the manager did not check it in time', { proof: thread });
      moved = true;
    }
    return moved;
  }
  /** When the next of the manager's proofs goes to people (expire), or null: a host that wakes at set times wakes
   *  then (Office.nextDue). */
  nextDue(): number | null {
    const u = this.o.store.get(MANAGER_SQL.next)?.u;
    return typeof u === 'string' && u ? ms(u) : null;
  }

  // ---- the photo ----
  private async readImage(p: ProofRow): Promise<Buffer | null> {
    if (!p.image) return null;
    try { return await this.o.runtime.photos.get(p.image); } catch { return null; }
  }
  /** A proof's photo without its metadata, for who may see it (maySee); `forbidden` for another member. */
  async image(thread: string, v: Viewer): Promise<{ body: Buffer; type: string } | 'forbidden' | null> {
    const p = this.row(thread);
    if (!p || p.state === 'deleted' || !p.image) return null;
    if (!this.maySee(v, p)) return 'forbidden';
    const body = await this.readImage(p);
    return body ? { body, type: p.mime || 'application/octet-stream' } : null;
  }
  /** Removes photos by name once the writes that let them go would survive a crash (store.whenDurable: on Node at
   *  once; a hosted world's photos are another service's, and a removed photo cannot come back). Not waited for.
   *  Returns how many it removes. */
  private removeFiles(files: ReadonlyArray<string | null>): number {
    const names = files.filter((f): f is string => !!f && /^[A-Za-z0-9_-]+\.(jpg|png)$/.test(f));
    if (names.length) this.o.store.whenDurable(() => {
      for (const f of names) this.o.runtime.photos.delete(f).catch((e) => log.warn('a proof photo was not removed', { error: errMsg(e) }));
    });
    return names.length;
  }
  /** "Delete all my activity": the person's proofs are marked deleted and lose their photos and everything of the
   *  activity (the posts stay, with no text and the title "Deleted proof", in the world's words). Each keeps only whose
   *  it was, whether it had a photo, when it was posted (the day's proof limit) and the photo's fingerprints (sha256 and
   *  the perceptual hash), which cannot show the photo, so the same photo posted again is still seen as used before. Its
   *  columns that cannot be empty get the day of the delete, 0 minutes and no kind. The person's own replies under these
   *  posts (theirs and their agents', also agents an admin removed: the board's side of them) lose their text too; other
   *  people's replies stay. The board's stored events of these threads (their title in each, and as the text of the post,
   *  of its first answer and of those replies) change too, however old: the board's sync reads only its last week again.
   *  Another person's proof whose photo looked like one of these points to it no more. The photos' files stay until
   *  the caller's transaction is kept (a removed file cannot come back): it removes them then (removePhotos). Returns
   *  their names. */
  deleteAll(person: string): string[] {
    const S = this.o.store, title = this.say('Deleted proof');
    const files = S.all("SELECT image FROM proofs WHERE person = ? AND state != 'deleted' AND image IS NOT NULL", person).map((r) => String(r.image));
    const threads = S.all('SELECT thread FROM proofs WHERE person = ?', person).map((r) => String(r.thread));
    const boards = this.o.cfg.sources.filter((x) => x.type === 'board').map((x) => x.id);
    // the person's side on the board: them and their agents, also those an admin removed (board/agent-ids.ts)
    const side = [person, ...agentsOf(this.o, person)];
    let events = 0, replies = 0;
    S.tx(() => {
      S.run(`UPDATE proofs SET state = 'deleted', date = ?, minutes = 0, kind = '', image = NULL, mime = NULL, width = NULL, height = NULL, taken_at = NULL,
        check_json = NULL, held_reason = NULL, counted = NULL, reused = NULL, approved_by = NULL, decided_at = NULL,
        checker = NULL, checker_name = NULL, until = NULL, reads = 0 WHERE person = ?`, this.a.today(), person);
      S.run(`UPDATE proofs SET reused = NULL, held_reason = CASE WHEN state = 'held' THEN ? ELSE held_reason END
        WHERE person != ? AND reused IS NOT NULL AND json_extract(reused, '$.thread') IN (SELECT thread FROM proofs WHERE person = ?)`, HELD.reused, person, person);
      for (const id of threads) {
        S.run("UPDATE board_threads SET title = ?, body = '' WHERE id = ?", title, id);
        // at most 100 values a statement (a world's SQL): the side in parts of 99 next to the thread, the replies in 100s
        const own = new Set(chunks(side, WORLD_LIMITS.variableNumber - 1).flatMap((part) => S.all(`SELECT id FROM board_replies WHERE thread = ? AND author IN (${marks(part)})`, id, ...part)).map((r) => String(r.id)));
        for (const part of chunks([...own])) replies += Number(S.run(`UPDATE board_replies SET body = '' WHERE id IN (${marks(part)})`, ...part).changes);
        // as the board's rules write them (board/rules.ts): the post's text is its title, its first answer's
        // "Answered <title>", a reply's its first line (none now for the person's own); with no hash, a sync that reads
        // them again puts them again
        for (const e of S.all(`SELECT id, kind, subject, data FROM events WHERE source IN (${boards.map(() => '?').join(',') || "''"}) AND json_extract(subject, '$.ref') = ?`, ...boards, `${SCOPE}:${id}`)) {
          const subject = { ...parse<Record<string, unknown>>(e.subject, {}), title };
          const post = String(parse<Record<string, unknown>>(e.data, {}).post ?? '');
          const text = e.kind === 'post' || e.kind === 'ask' ? title : e.kind === 'answer' ? `Answered ${title}` : own.has(post) ? '' : null;
          S.run("UPDATE events SET subject = ?, text = COALESCE(?, text), hash = '' WHERE id = ?", JSON.stringify(subject), text, String(e.id));
          events++;
        }
      }
    });
    if (threads.length) {
      // once the delete is kept: activity/api.ts runs this inside its delete, which may still fail
      S.whenDurable(() => log.info('proofs deleted', { proofs: threads.length, replies, events }));
      this.o.changed(['activity']);
      // the board's recent events read the threads again
      for (const id of boards) if (this.o.connectors.has(id)) void this.o.syncNow(id).catch(() => {});
    }
    return files;
  }
  /** Forgets proof post tries older than a day, anyone's (also of a person who does not post again): the tick calls it,
   *  also while the world counts no activity, and it runs at most once an hour. */
  forgetTries(now = this.o.now()): void {
    if (now - this.triesSwept < TRIES_SWEEP_MS) return;
    this.triesSwept = now;
    this.o.store.run('DELETE FROM proof_tries WHERE at <= ?', iso(now - 86_400_000));
  }
  /** Removes the files of the photos deleteAll took, once its delete is kept: how many there were. */
  removePhotos(files: readonly string[]): number { return this.removeFiles(files); }
  /** Photos of proofs for days the world no longer keeps go (the posts stay, with their hashes for reused photos). The
   *  rows change first, in one transaction, and the files go once it is kept (as deleteAll's): a row never names a
   *  photo that is gone. */
  prune(before: string): void {
    this.resume();
    const S = this.o.store;
    const files = S.tx(() => {
      const rows = S.all('SELECT thread, image FROM proofs WHERE date < ? AND image IS NOT NULL', before);
      for (const r of rows) S.run('UPDATE proofs SET image = NULL, taken_at = NULL WHERE thread = ?', String(r.thread));
      return rows.map((r) => String(r.image));
    });
    this.removeFiles(files);
  }
}

function parse<T>(s: unknown, d: T): T { if (typeof s !== 'string' || !s) return d; try { return JSON.parse(s) as T; } catch { return d; } }
