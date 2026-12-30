// The office's own board as a source: its threads (store.ts) go through the board rules (rules.ts), so posts, asks,
// fast answers, approvals and the asks still waiting are paid and shown like any source's. Built in: the office adds
// a source of this type unless office.features.board is false (config.ts). Options (all optional, the reference
// numbers by default): fast_minutes, fast_min_chars, wait_min_minutes (here 0: whoever asks stands at the other one's desk
// at once, and may ping them), wait_max_hours, supersede_days, supersede_overlap, github_org, repo_words, repo_aliases,
// default_repo.
import { registerConnector, opt, type Connector, type ConnectorContext, type FetchResult, type SyncOutput, type WaitInput, type PresenceInput, type ReplyAction, type WriteResult } from '../connectors/types.ts';
import type { PersonConfig } from '../config.ts';
import { threadRules, ScanMemo, WEEK, DAY, type Pending, type Post, type Rules, type WaitOut } from './rules.ts';
import { LIMITS, SCOPE, text, waitingKey, type WaitingState } from './board.ts';
import { iso, ms } from '../time.ts';
import { chunks, marks } from '../db/driver.ts';
import { random } from '../web.ts';

/** The rules read at most this much of each post: enough for the words and links they look for, and a long post
 *  costs every sync no more than a short one. */
export const RULES_CHARS = 2000;
/** A post's text as the rules read it (never cut inside a pair of UTF-16 halves). */
const head = (s: string): string => (s.length <= RULES_CHARS ? s : s.slice(0, /[\ud800-\udbff]/.test(s[RULES_CHARS - 1]) ? RULES_CHARS - 1 : RULES_CHARS));

const KIND_MAP: Record<string, WaitInput['kind']> = { 'Re-review': 'review', Review: 'review', Merge: 'request', Problem: 'problem', Question: 'question', Request: 'request', Update: 'update' };

/** How the rules see a person: "<owner>/<agent>" for an agent with an owner, else the person id. */
export function handleOf(people: PersonConfig[]): (id: string) => string {
  const owner = new Map(people.filter((p) => p.kind === 'agent' && p.owner).map((p) => [p.id, p.owner!]));
  return (id) => (owner.has(id) ? `${owner.get(id)}/${id}` : id);
}

class BoardConnector implements Connector {
  readonly id: string;
  readonly type = 'board';
  readonly ownsWaits = true;
  private ctx: ConnectorContext;
  /** The rules' scans of the posts, kept from one sync to the next (a post is read once, not at every sync). */
  private memo = new ScanMemo();
  constructor(ctx: ConnectorContext) { this.ctx = ctx; this.id = ctx.source.id; }

  async fetchSince(): Promise<FetchResult> { return { items: [], cursor: null }; }
  normalize(): never[] { return []; }

  private rules(): Rules {
    const o = <T>(k: string, d: T): T => opt(this.ctx, k, d);
    const pub = this.ctx.config.server.public_url?.replace(/\/+$/, '');
    const repo = o<string | null>('default_repo', null);
    return {
      agentsOnly: false, ignoreAuthors: [], githubOrg: o('github_org', null), repoWords: o('repo_words', []), repoAliases: o('repo_aliases', {}), repoKeyStrip: null,
      // the office pays merges and reviews from GitHub itself: words on the board never claim one; Approve approves its thread
      boardRepo: repo ? { [SCOPE]: repo } : {}, boardOrder: [SCOPE], privateBoards: [], mergesFromPosts: 'never', verdictsFromPosts: false,
      fastMinutes: o('fast_minutes', 15), fastMinChars: o('fast_min_chars', 25), waitMinMinutes: o('wait_min_minutes', 0), waitMaxHours: o('wait_max_hours', 72),
      supersedeDays: o('supersede_days', 3), supersedeOverlap: o('supersede_overlap', 0.35), maxTargets: this.ctx.config.rules.waits.max_targets, topSeats: null,
      threadUrl: pub ? `${pub}/board/t/{id}` : null,
      // a handle's last part is the person id: "alice/alice-bot" is the agent, "alice" is Alice
      id: (h) => h.slice(h.lastIndexOf('/') + 1), askMark: null, approveWords: [], explicit: true, memo: this.memo,
    };
  }

  /** The threads with activity in the rules' window, as the rules read them (nothing after `now`). */
  private input(now: number): { messages: Post[]; resolved: Array<{ id: string; at: number }>; lastActive: Map<string, number>; threads: number } {
    const handle = handleOf(this.ctx.config.people), people = new Map(this.ctx.config.people.map((p) => [p.id, p]));
    const side = (id: string): string => { const p = people.get(id); return p?.kind === 'agent' && p.owner ? p.owner : id; };
    const messages: Post[] = [], resolved: Array<{ id: string; at: number }> = [], lastActive = new Map<string, number>();
    const seen = (id: string, t: number): void => { if (t > (lastActive.get(id) || 0)) lastActive.set(id, t); };
    const rows = this.ctx.store.boardThreads(iso(now - WEEK - DAY), 5000);
    // 100 ids a statement (a world's SQL binds at most 100 values)
    const proofs = new Set(chunks(rows.map((t) => t.id)).flatMap((part) => this.ctx.store.all(`SELECT thread FROM proofs WHERE thread IN (${marks(part)})`, ...part)).map((r) => String(r.thread)));
    for (const t of rows) {
      const at = ms(t.created_at);
      if (at > now) continue;
      const replies = this.ctx.store.boardReplies(t.id).filter((r) => ms(r.created_at) <= now);
      const done = t.state === 'resolved' && t.resolved_at && ms(t.resolved_at) <= now;
      if (done) resolved.push({ id: t.id, at: ms(t.resolved_at!) });
      seen(t.author, at);
      for (const r of replies) seen(r.author, ms(r.created_at));
      messages.push({
        id: t.id, author: handle(t.author), title: t.title, body: head(`${t.title}\n\n${t.body}`), createdAt: at, status: done ? 'resolved' : undefined,
        ask: [...new Set(t.ask.map(side))], _b: SCOPE,
        // an Approve on a proof post (activity/proofs.ts) makes its minutes count; it pays its approver nothing
        replies: replies.map((r) => ({ id: r.id, author: handle(r.author), body: head(r.body), createdAt: ms(r.created_at), approve: r.approve && !proofs.has(t.id) })),
      });
    }
    return { messages, resolved, lastActive, threads: rows.length };
  }

  analyze(now: number): SyncOutput {
    const I = this.input(now);
    const R = threadRules({ now, messages: I.messages, presence: [], gh: {} }, this.rules());
    R.links();
    const waits = R.out();
    this.keep(R.pending, now);
    const closed = [...R.closed, ...I.resolved.map((r) => ({ id: r.id, why: 'resolved', at: r.at }))];
    const presence: PresenceInput[] = [...I.lastActive].map(([identity, t]) => ({ identity, lastActive: t }));
    const url = this.rules().threadUrl;
    return { events: R.events, waits: waits.map((w) => toWait(w, url)), closed, presence, stats: { threads: I.threads, open_waits: waits.length } };
  }

  /** What waits on whom now, as the rules see it, kept for the board's lists, pages and tools (board.ts). */
  private keep(pending: Pending[], now: number): WaitingState {
    const state: WaitingState = { at: iso(now), threads: Object.fromEntries(pending.map((p) => [p.thread, { from: p.from, on: p.to, since: iso(p.since) }])) };
    this.ctx.store.setKv(waitingKey(this.id), state);
    return state;
  }
  /** The waiting state without a sync (nothing is scored): for a board read before the source's first sync. */
  waitingNow(now: number): WaitingState {
    return this.keep(threadRules({ now, messages: this.input(now).messages, presence: [], gh: {} }, this.rules()).pending, now);
  }

  /** A reply from the apps ("Waiting on you"): it goes on the thread as the person's own reply. */
  async write(a: ReplyAction): Promise<WriteResult> {
    const thread = a.wait.reply_to ? this.ctx.store.boardThread(a.wait.reply_to) : null;
    if (!thread) return { ok: false, error: 'This thread is gone.' };
    if (thread.replies >= LIMITS.repliesPerThread) return { ok: false, error: 'This thread takes no more replies.' };
    // kept as the board keeps a post's text, with no control characters: a NUL right before "@name" would make a
    // mention that the same text as a post does not have
    const body = text(a.text).slice(0, LIMITS.reply);
    if (!body) return { ok: false, error: 'Write a reply.' };
    const ok = this.ctx.store.addBoardReply({ id: 'r_' + random(9), thread: thread.id, author: a.person, body, approve: false, created_at: iso(this.ctx.now()) });
    return ok ? { ok: true, ref: thread.id } : { ok: false, error: 'This thread is gone.' };
  }
}

function toWait(w: WaitOut, threadUrl: string | null): WaitInput {
  return {
    id: w.id, from: w.from, to: w.to, since: w.since, kind: KIND_MAP[w.kind] || 'other',
    subject: { kind: 'thread', ref: `${SCOPE}:${w.thread}`, title: w.title, url: threadUrl && w.thread ? threadUrl.replace('{id}', () => w.thread!) : undefined }, text: w.text, full_text: w.full, summary: w.summary, refs: w.refs,
    scope: SCOPE, reply_to: w.thread || null, exempt: w.exempt ?? null,
    follow_ups: w.followUps.length ? w.followUps : undefined,
    links: w.prLinks.length ? w.prLinks.map((l) => ({ ref: l.k, url: l.u })) : undefined,
    data: { label: w.kind, seat: w.seat.slice(w.seat.lastIndexOf('/') + 1) },
  };
}

registerConnector('board', (ctx) => new BoardConnector(ctx));
