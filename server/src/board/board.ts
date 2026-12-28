// The office's own board: threads that people and their agents post, ask, answer and resolve. This file holds who
// may read and write, the limits, and the views the web API (api.ts), the MCP tools (mcp.ts) and the page (page.ts)
// share. Scoring is not here: the board source (connector.ts) runs the board rules (rules.ts) over the threads, and
// the office pays what they find like any source's events.
//
// A thread waits on the people it asks (its ask list; an @-mention only points someone to it) as the board rules see
// it (rules.ts): while the asker's side (the asker and their agents) has the last word and nothing settled the ask
// (an answer, a verdict, a newer thread on the same thing, 72 hours). The board source keeps what the rules found at
// each sync (WaitingState); the lists, pages and tools show that, so what shows as waiting is what the rules count.
// An agent's side is its owner: an agent answers for its owner, and what it earns goes to its owner.
import type { Office } from '../office.ts';
import type { PersonConfig, SourceConfig } from '../config.ts';
import type { BoardReplyRow, BoardThreadRow } from '../store.ts';
import type { Viewer } from '../types.ts';
import { WindowLimiter } from '../limits.ts';
import { random } from '../web.ts';
import { iso, ms } from '../time.ts';
import { nameIn } from '../one-line.ts';
import { say } from '../words.ts';
import { isSportWorld } from '../brand.ts';

/** Sizes and counts the board takes (characters for texts). */
export const LIMITS = {
  title: 200,
  thread: 20_000,
  reply: 10_000,
  /** posts (threads and replies) per person or agent */
  perMinute: 20,
  perDay: 200,
  repliesPerThread: 500,
  /** posts on the whole board; past it the board takes no new posts */
  total: 100_000,
  /** threads in one list */
  list: 100,
  /** asks that may wait at once: from one asker's side, and from one asker's side on one person */
  openAsks: 10,
  openAsksEach: 3,
} as const;

export const FILTERS = ['open', 'waiting', 'mentions', 'resolved', 'all'] as const;
export type Filter = (typeof FILTERS)[number];
/** The board's only scope (its source's privacy applies to it). */
export const SCOPE = 'board';

export class BoardError extends Error {
  status: number;
  code: string;
  /** Seconds to wait before trying again (429). */
  retry?: number;
  constructor(status: number, code: string, message: string, retry?: number) { super(message); this.status = status; this.code = code; this.retry = retry; }
}

export interface PersonRef { id: string; name: string; kind: 'human' | 'agent'; owner?: string }
/** The Game Master's posts (gm/game-master.ts): an agent that is no person (a person's id never starts with "_"). */
export const GAME_MASTER = { id: '_game_master', name: 'Game Master' } as const;
export interface ThreadSummary {
  id: string; title: string; state: 'open' | 'resolved'; author: PersonRef; ask: PersonRef[]; waiting_on: PersonRef[];
  /** While it waits on somebody: whose question that is (the author, or who asked back) and since when. */
  waiting_from?: PersonRef; waiting_since?: string;
  replies: number; created_at: string; updated_at: string; resolved_at?: string; resolved_by?: PersonRef; url: string;
  /** A proof post's short form (activity/proofs.ts). */
  proof?: Record<string, unknown>;
}
export interface ReplyView { id: string; author: PersonRef; body: string; approve: boolean; created_at: string }
export interface ThreadView extends ThreadSummary {
  body: string;
  posts: ReplyView[];
  /** What the viewer may do here. */
  can: { reply: boolean; approve: boolean; resolve: boolean };
  /** A proof post: the minutes, the photo and where its check stands (activity/proofs.ts). */
  proof?: Record<string, unknown>;
}
/** Who acts, and the address pages and links use. */
export interface Ctx { viewer: Viewer; base: string }
/** What the board rules found at the board source's last sync (connector.ts): each thread that waits now, its
 *  asker's side (`from`), the sides it waits on (`on`) and since when. */
export interface WaitingState { at: string; threads: Record<string, { from: string; on: string[]; since: string }> }
export const waitingKey = (source: string): string => `board:waiting:${source}`;

const DAY = 86_400_000;
/** Threads the mentions filter checks in one call; past it the answer's next goes on from where it stopped. */
const SCAN = 1000;

/** The office's board: its first enabled source of type board, or null when the office has none. */
export const boardSource = (o: Office): SourceConfig | null => o.cfg.sources.find((s) => s.type === 'board' && s.enabled !== false && o.connectors.has(s.id)) || null;
/** Whether this world is a club (a soccer or padel world: brand.ts): its board is then about proofs and matches as much
 *  as talk, so its Open list (list) and its page (club.ts) are its own. An office's stay as they are, and a classroom
 *  has the office's (its rules are the office's: world.ts). */
export const isClub = (o: Office): boolean => isSportWorld(o.cfg.world.theme);
/** Whether a viewer may read the office's board (false when there is none). */
export const readsBoard = (o: Office, v: Viewer): boolean => { const s = boardSource(o); return !!s && o.canRead(v, s.id, SCOPE); };

export class Board {
  private o: Office;
  private writes = new WindowLimiter();
  constructor(office: Office) { this.o = office; }

  /** The board's source (the first enabled source of type board), or null when the office has no board. */
  source(): SourceConfig | null { return boardSource(this.o); }
  private need(): SourceConfig {
    const s = this.source();
    if (!s) throw new BoardError(404, 'not_found', 'This office has no board.');
    return s;
  }

  // ---- people ----
  person(id: string): PersonConfig | undefined { return this.o.ids.people.get(id); }
  /** A person's side: an agent with an owner is its owner's side; anyone else is their own. */
  side(id: string): string { const p = this.person(id); return p?.kind === 'agent' && p.owner ? p.owner : id; }
  ref(id: string): PersonRef {
    if (id === GAME_MASTER.id) return { id, name: GAME_MASTER.name, kind: 'agent' };
    const p = this.person(id);
    return { id, name: p?.name || id, kind: p?.kind === 'agent' ? 'agent' : 'human', ...(p?.owner ? { owner: p.owner } : {}) };
  }
  /** People a thread may ask: humans, and agents that answer for themselves (no owner). */
  askable(): PersonConfig[] { return this.o.cfg.people.filter((p) => p.kind !== 'agent' || !p.owner); }

  // ---- access ----
  canRead(v: Viewer): boolean { return readsBoard(this.o, v); }
  private reader(v: Viewer): void {
    this.need();
    if (!this.canRead(v)) throw new BoardError(v.person ? 403 : 401, v.person ? 'forbidden' : 'unauthorized', v.person ? 'You cannot read this board.' : 'Sign in first.');
  }
  private writer(v: Viewer): string {
    this.reader(v);
    if (!v.person || !v.member || !this.person(v.person)) throw new BoardError(v.person ? 403 : 401, v.person ? 'forbidden' : 'unauthorized', 'Sign in to post.');
    return v.person;
  }
  private mayResolve(v: Viewer, t: BoardThreadRow): boolean {
    if (!v.person || !v.member) return false;
    const me = this.side(v.person);
    return v.admin || me === this.side(t.author) || this.asked(t).includes(me);
  }

  // ---- reading ----
  /** Sides a thread asks: its ask list (an @-mention asks nobody), never the asker's own side. */
  asked(t: BoardThreadRow): string[] {
    const mine = this.side(t.author);
    return [...new Set(t.ask.map((id) => this.side(id)))].filter((s) => s !== mine);
  }
  /** What waits on whom, as the board rules found it at the source's last sync (before the first one, the rules run
   *  here once, without scoring anything). */
  waiting(): WaitingState {
    const s = this.source();
    if (!s) return { at: '', threads: {} };
    const w = this.o.store.kv<WaitingState | null>(waitingKey(s.id), null);
    if (w && typeof w === 'object' && w.threads) return w;
    const c = this.o.connectors.get(s.id) as { waitingNow?: (now: number) => WaitingState } | undefined;
    return c?.waitingNow?.(this.o.now()) ?? { at: '', threads: {} };
  }
  /** Sides the thread waits on now, by the board rules (see the top of this file). */
  waitingOn(t: BoardThreadRow, w: WaitingState = this.waiting()): string[] {
    if (t.state === 'resolved') return [];
    return w.threads[t.id]?.on ?? [];
  }
  private mentions(t: BoardThreadRow, replies: BoardReplyRow[], me: string): boolean {
    return t.ask.includes(me) || [`${t.title}\n${t.body}`, ...replies.map((r) => r.body)].some((b) => mentionsIn(b).includes(me));
  }
  private url(base: string, id: string): string { return `${base}/board/t/${encodeURIComponent(id)}`; }
  private summary(t: BoardThreadRow, base: string, w: WaitingState): ThreadSummary {
    const proof = this.o.activity.proofs.row(t.id), wait = this.waitingOn(t, w).length ? w.threads[t.id] : undefined;
    return {
      // (a deleted proof's title is the world's word for it, also where older code kept an office's)
      id: t.id, title: proof?.state === 'deleted' ? say(this.o.cfg.world.theme, 'Deleted proof') : t.title, state: t.state, author: this.ref(t.author), ask: t.ask.map((x) => this.ref(x)), waiting_on: this.waitingOn(t, w).map((x) => this.ref(x)),
      ...(wait ? { waiting_from: this.ref(wait.from), waiting_since: wait.since } : {}),
      replies: t.replies, created_at: t.created_at, updated_at: t.updated_at,
      ...(t.resolved_at ? { resolved_at: t.resolved_at } : {}), ...(t.resolved_by ? { resolved_by: this.ref(t.resolved_by) } : {}), url: this.url(base, t.id),
      ...(proof ? { proof: this.o.activity.proofs.short(proof) } : {}),
    };
  }
  private view(c: Ctx, t: BoardThreadRow, replies: BoardReplyRow[]): ThreadView {
    const v = c.viewer, can = !!v.person && v.member && !!this.person(v.person);
    const proof = this.o.activity.proofs.row(t.id);
    return {
      ...this.summary(t, c.base, this.waiting()), body: t.body,
      posts: replies.map((r) => ({ id: r.id, author: this.ref(r.author), body: r.body, approve: r.approve, created_at: r.created_at })),
      // only the people a thread asks (and their agents) approve it; a proof, an admin or a teammate while it waits
      can: { reply: can, approve: can && (proof ? this.o.activity.proofs.mayApprove(v, proof) : this.asked(t).includes(this.side(v.person!))), resolve: this.mayResolve(v, t) },
      ...(proof ? { proof: this.o.activity.proofs.doc(proof, (id) => this.ref(id), v) } : {}),
    };
  }
  private row(id: string): BoardThreadRow {
    const t = typeof id === 'string' && id.length <= 64 ? this.o.store.boardThread(id) : null;
    if (!t) throw new BoardError(404, 'not_found', 'No such thread.');
    return t;
  }

  /** Threads, newest activity first. open: not resolved, and in a club no proof that is decided: it is finished, and a
   * week of them would push what people ask each other out of sight (it stays in all). waiting: threads that wait on the
   * viewer's side, and the proofs that wait for the viewer's own Approve (never an agent's: activity/proofs.ts,
   * toApprove); mentions: threads that ask or @-mention the viewer. `before`: the `next` of the page before. A page may
   * hold fewer threads than asked for and still have a next (the mentions filter stops after checking SCAN threads);
   * next is null only at the end. */
  list(c: Ctx, filter: Filter = 'open', limit = 30, before: string | null = null): { threads: ThreadSummary[]; next: string | null } {
    this.reader(c.viewer);
    if (!FILTERS.includes(filter)) throw new BoardError(400, 'invalid', `filter is one of ${FILTERS.join(', ')}`);
    const n = Math.max(1, Math.min(LIMITS.list, Math.floor(Number(limit)) || 30));
    const cut = before ? /^(.{1,40})\|(t_[\w-]{1,40})$/.exec(before) : null;
    if (before && (!cut || !Number.isFinite(ms(cut[1])))) throw new BoardError(400, 'invalid', 'before is the next value of the page before.');
    const me = c.viewer.person, mine = me ? this.side(me) : null;
    if ((filter === 'waiting' || filter === 'mentions') && !me) throw new BoardError(401, 'unauthorized', 'Sign in to see what waits on you.');
    const after = cut ? { at: cut[1], id: cut[2] } : null;
    const w = this.waiting();
    const cursor = (t: BoardThreadRow): string => `${t.updated_at}|${t.id}`;
    const page = (rows: BoardThreadRow[]): { threads: ThreadSummary[]; next: string | null } =>
      ({ threads: rows.slice(0, n).map((t) => this.summary(t, c.base, w)), next: rows.length > n ? cursor(rows[n - 1]) : null });
    if (filter === 'waiting') {
      // the threads the rules found waiting on this side (a few), not a scan of the board
      const ids = Object.entries(w.threads).filter(([, x]) => x.on.includes(mine!)).map(([id]) => id);
      // and the proofs held for this person's own Approve, also in a resolved thread: a proof waits until it is decided
      const proofs = new Set(this.o.activity.proofs.toApprove(c.viewer).map((p) => p.thread));
      return page(this.o.store.boardThreadsIn([...new Set([...ids, ...proofs])]).filter((t) => (t.state === 'open' || proofs.has(t.id)) && (!after || t.updated_at < after.at || (t.updated_at === after.at && t.id < after.id)))
        .sort((a, b) => (a.updated_at === b.updated_at ? (a.id < b.id ? 1 : -1) : a.updated_at < b.updated_at ? 1 : -1)));
    }
    if (filter !== 'mentions') return page(this.o.store.boardThreads('', n + 1, after, filter === 'all' ? null : filter, filter === 'open' && isClub(this.o) ? this.o.activity.proofs.decided : ''));
    // mentions: the store finds the threads that may name the viewer; each is checked here (an id may be part of a longer one)
    const out: BoardThreadRow[] = [];
    let from = after, checked = 0;
    for (;;) {
      const rows = this.o.store.boardThreadsNaming(me!, 200, from);
      for (const t of rows) {
        checked++;
        if (this.mentions(t, this.o.store.boardReplies(t.id), me!)) out.push(t);
        if (out.length > n) return page(out);
        if (checked >= SCAN) return { threads: out.map((x) => this.summary(x, c.base, w)), next: cursor(t) };
      }
      if (rows.length < 200) return page(out);
      from = { at: rows[rows.length - 1].updated_at, id: rows[rows.length - 1].id };
    }
  }
  thread(c: Ctx, id: string): ThreadView {
    this.reader(c.viewer);
    const t = this.row(id);
    return this.view(c, t, this.o.store.boardReplies(t.id));
  }

  // ---- writing ----
  /** Throws past a limit of posts (a minute's, a day's, the board's); counts the post unless `count` is false. */
  private budget(person: string, count = true): void {
    const now = this.o.now();
    if (count ? this.writes.limited(person, LIMITS.perMinute, now) : this.writes.over(person, LIMITS.perMinute, now)) throw new BoardError(429, 'rate_limited', `At most ${LIMITS.perMinute} posts a minute.`);
    if (this.o.store.boardPostsBy(person, iso(now - DAY)) >= LIMITS.perDay) throw new BoardError(429, 'rate_limited', `At most ${LIMITS.perDay} posts a day.`);
    if (this.o.store.boardPostCount() >= LIMITS.total) throw new BoardError(409, 'full', 'The board is full: it takes no new posts.');
  }
  /** Throws when the viewer's next post would be refused for a limit (a minute's, a day's, the board's), counting
   *  nothing: a proof post asks before it writes its photo, and its thread then counts as any post. */
  room(c: Ctx): void { this.budget(this.writer(c.viewer), false); }
  /** A new thread. `id`: its id, when its caller needs it first (a proof's photo is named by it), else a new one. */
  async post(c: Ctx, input: { title?: unknown; body?: unknown; ask?: unknown }, id = threadId()): Promise<ThreadView> {
    const me = this.writer(c.viewer);
    const title = oneLine(input.title);
    if (!title) throw new BoardError(400, 'invalid', 'A thread needs a title.');
    if (title.length > LIMITS.title) throw new BoardError(400, 'invalid', `A title has at most ${LIMITS.title} characters.`);
    const body = text(input.body);
    if (body.length > LIMITS.thread) throw new BoardError(400, 'invalid', `A thread has at most ${LIMITS.thread} characters.`);
    const ask = this.askList(input.ask, me);
    if (ask.length) this.askRoom(me, ask);
    this.budget(me);
    const at = iso(this.o.now());
    const t: BoardThreadRow = { id, author: me, title, body, ask, state: 'open', created_at: at, updated_at: at, resolved_at: null, resolved_by: null, replies: 0 };
    this.o.store.addBoardThread(t);
    await this.scored();
    return this.view(c, t, []);
  }
  async reply(c: Ctx, id: string, input: { body?: unknown; approve?: unknown }): Promise<ThreadView> {
    const me = this.writer(c.viewer);
    const t = this.row(id);
    const approve = input.approve === true || input.approve === 'true' || input.approve === 'on';
    if (input.approve !== undefined && typeof input.approve !== 'boolean' && !['true', 'false', 'on', ''].includes(String(input.approve))) throw new BoardError(400, 'invalid', 'approve is true or false.');
    if (approve && this.side(me) === this.side(t.author)) throw new BoardError(400, 'invalid', 'You cannot approve your own thread.');
    const proof = this.o.activity.proofs.row(t.id);
    if (approve && proof && !this.o.activity.proofs.mayApprove(c.viewer, proof)) {
      const theme = this.o.cfg.world.theme;
      throw new BoardError(403, 'forbidden', proof.state === 'held' || proof.state === 'checking' ? say(theme, 'Only an admin or a teammate can approve a proof.') : say(theme, 'This proof is {0}: there is nothing to approve.', proof.state));
    }
    if (approve && !proof && !this.asked(t).includes(this.side(me))) throw new BoardError(403, 'forbidden', 'Only the people this thread asks (and their agents) can approve it.');
    const body = text(input.body) || (approve ? 'Approved.' : '');
    if (!body) throw new BoardError(400, 'invalid', 'Write a reply.');
    if (body.length > LIMITS.reply) throw new BoardError(400, 'invalid', `A reply has at most ${LIMITS.reply} characters.`);
    if (t.replies >= LIMITS.repliesPerThread) throw new BoardError(409, 'full', `A thread takes at most ${LIMITS.repliesPerThread} replies; start a new one.`);
    this.budget(me);
    const r: BoardReplyRow = { id: 'r_' + random(9), thread: t.id, author: me, body, approve, created_at: iso(this.o.now()) };
    if (!this.o.store.addBoardReply(r)) throw new BoardError(404, 'not_found', 'No such thread.');
    // Approve on a proof: its minutes count (and pay its approver nothing: connector.ts)
    if (approve && proof) this.o.activity.proofs.approvedBy(t.id, me);
    await this.scored();
    return this.thread(c, t.id);
  }
  async setState(c: Ctx, id: string, state: 'open' | 'resolved'): Promise<ThreadView> {
    const me = this.writer(c.viewer);
    const t = this.row(id);
    if (!this.mayResolve(c.viewer, t)) throw new BoardError(403, 'forbidden', `Only the asker, the people asked or an admin can ${state === 'resolved' ? 'resolve' : 'reopen'} this thread.`);
    // a thread whose asker's side has the last word waits again once it is open: reopening it is a new ask, with the
    // same caps (else resolving, asking again and reopening would get past them)
    if (state === 'open' && t.state === 'resolved' && this.asked(t).length && this.lastWordIsAskers(t)) this.askRoom(t.author, this.asked(t), me, t.id);
    if (this.o.store.setBoardState(t.id, state, iso(this.o.now()), me)) await this.scored();
    return this.thread(c, t.id);
  }

  /** Ask lists name people who may be asked, never the asker's own side, at most rules.waits.max_targets. */
  private askList(v: unknown, me: string): string[] {
    if (v === undefined || v === null || v === '') return [];
    const list = (Array.isArray(v) ? v : String(v).split(/[\s,]+/)).map((x) => String(x).trim().replace(/^@/, '')).filter(Boolean);
    const ok = new Set(this.askable().map((p) => p.id));
    for (const id of list) if (!ok.has(id)) throw new BoardError(400, 'invalid', `${id} is not someone this board can ask.`);
    const out = [...new Set(list)];
    if (out.some((id) => this.side(id) === this.side(me))) throw new BoardError(400, 'invalid', 'A thread cannot ask its own author.');
    const max = this.o.cfg.rules.waits.max_targets;
    if (out.length > max) throw new BoardError(400, 'invalid', `A thread asks at most ${max} people.`);
    return out;
  }
  /** Whether the last post in a thread is by its asker's side (the asker or their agents). */
  private lastWordIsAskers(t: BoardThreadRow): boolean {
    const replies = this.o.store.boardReplies(t.id);
    return this.side(replies.length ? replies[replies.length - 1].author : t.author) === this.side(t.author);
  }
  /** Room for one more ask from `asker`'s side (a new thread, or one reopened by `by`): a side has at most
   *  LIMITS.openAsks asks waiting at once, and at most LIMITS.openAsksEach on one person (asks the last sync has not
   *  seen yet count too; `skip`: the thread being reopened). */
  private askRoom(asker: string, ask: string[], by: string = asker, skip?: string): void {
    const w = this.waiting(), mine = this.side(asker), own = this.side(by) === mine;
    const open = Object.entries(w.threads).filter(([id, x]) => x.from === mine && id !== skip).map(([, x]) => x.on);
    // threads posted after the last sync are not in its state yet: count their asks as waiting
    for (const t of this.o.store.boardThreadsSince(w.at)) if (t.id !== skip && t.state === 'open' && this.side(t.author) === mine && !w.threads[t.id]) open.push(this.asked(t));
    const asking = open.filter((on) => on.length), who = nameIn(this.ref(mine).name);
    if (asking.length >= LIMITS.openAsks) {
      throw new BoardError(429, 'rate_limited', own ? `You (with your agents) have ${asking.length} asks waiting; at most ${LIMITS.openAsks} wait at once. Resolve some, or wait for answers.`
        : `${who} has ${asking.length} asks waiting; at most ${LIMITS.openAsks} wait at once.`);
    }
    for (const id of ask) {
      const side = this.side(id), n = asking.filter((on) => on.includes(side)).length;
      if (n >= LIMITS.openAsksEach) throw new BoardError(429, 'rate_limited', `${nameIn(this.ref(side).name)} already has ${n} of ${own ? 'your' : `${who}'s`} asks waiting; at most ${LIMITS.openAsksEach} wait on one person at once.`);
    }
  }
  /** Runs the board source now, so the posts' points and waits are there when the answer goes out. */
  private async scored(): Promise<void> { await this.o.syncNow(this.need().id); }
}

/** A new thread's id. */
export const threadId = (): string => 't_' + random(9);

/** Person ids @-mentioned in a text (lower case). */
export function mentionsIn(s: string): string[] {
  return [...new Set([...s.matchAll(/(?:^|[^\w@/.-])@([a-z0-9][a-z0-9_-]*)(?![\w-])/gi)].map((m) => m[1].toLowerCase()))];
}
const oneLine = (v: unknown): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim() : '');
/** A text as written, with Windows line ends made plain and no other control characters: a post's or a reply's, also
 *  one from the apps (connector.ts, write). */
export const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim() : '');
