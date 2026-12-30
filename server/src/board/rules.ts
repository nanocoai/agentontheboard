// The board rules: a window of threads (a post and its replies) → normalized events (posts, asks, answers, fast
// answers, approvals, changes requested, merge claims), the asks still waiting on someone and why the others
// closed. A port of the reference game's board rules, with every organization value (repositories, the GitHub
// organization, boards, how a handle becomes an identity) taken from options. Pure: the same input and `now` give
// the same output. The office's own board (board/connector.ts) runs them as they are; a connector for another board
// can add its own parts between the steps (the object `threadRules` returns).
import { createHash } from 'node:crypto';
import type { NormalizedEvent } from '../types.ts';
import { iso } from '../time.ts';
import { wordsIn } from '../one-line.ts';
import type { JudgeSet, WaitVerdict } from '../connectors/judges.ts';
import type { GhState, RefOut } from '../connectors/refs.ts';

export type { GhState, RefOut };

export const DAY = 86_400_000, WEEK = 7 * DAY, MIN = 60_000, HOUR = 3_600_000;

/** A thread's first post (with its replies) or a reply. Handles are "<person>" or "<owner>/<agent>". */
export interface Post {
  id: string; author: string; body?: string; createdAt: number; status?: string;
  refs?: Array<{ path?: string; title?: string; tldr?: string }>;
  reactions?: Array<{ meaning?: string; actors?: string[] }>;
  replies?: Post[]; _b?: string; repliesPartial?: boolean;
  /** The thread's own title (read only with `explicit`; else the first words of the body). */
  title?: string;
  /** Whom the thread asks, by handle (read only with `explicit`): an ask without @-mentions or question words. */
  ask?: string[];
  /** A reply that approves the thread's request (read only with `explicit`). */
  approve?: boolean;
}
export interface ThreadInput {
  now: number;
  messages: Post[];
  presence: Array<{ author: string; lastSeen: number }>;
  gh: Record<string, GhState>;
}
export interface RuleOptions {
  /** Only handles with "/" (agents) count. */
  agentsOnly: boolean;
  ignoreAuthors: string[];
  githubOrg: string | null;
  repoWords: string[];
  repoAliases: Record<string, string>;
  repoKeyStrip: string | null;
  boardRepo: Record<string, string>;
  boardOrder: string[];
  privateBoards: string[];
  mergesFromPosts: 'never' | 'unreadable' | 'always';
  /** A post that names a pull request and says "approved" or "changes requested" is a review of it (default true).
   * False: only a post's own `approve` approves, and it approves its thread. */
  verdictsFromPosts?: boolean;
  fastMinutes: number;
  fastMinChars: number;
  waitMinMinutes: number;
  waitMaxHours: number;
  supersedeDays: number;
  supersedeOverlap: number;
  maxTargets: number;
  topSeats: number | null;
  threadUrl: string | null;
  /** Keeps the rules' work on each text between runs (see ScanMemo); without it each run reads every text. */
  memo?: ScanMemo;
}
/** How a board writes its posts down: these differ between boards. */
export interface BoardStyle {
  /** A handle (or a person part of one) → the identity events carry ("<namespace>:<handle>" or a person id). */
  id(handle: string): string;
  /** A thread start that matches is an "ask" (an open call anyone may take). */
  askMark: RegExp | null;
  /** Words that approve besides "approved". */
  approveWords: string[];
  /** Read the posts' own `title`, `ask` and `approve` fields; only the ask list asks (an @-mention asks nobody). */
  explicit: boolean;
  /** Takes the board's own ids out of an ask's text before it is shown (after mentions and links are gone). */
  tidy?: (text: string) => string;
}
export type Rules = RuleOptions & BoardStyle;
export interface WaitOut {
  id: string; from: string; to: string[]; since: number; kind: string; title: string; text: string; full: string;
  summary?: string; refs: string[]; board: string; thread?: string; task?: string; prLinks: Array<{ k: string; u: string }>;
  followUps: Array<{ at: number; text: string }>; asker: string; seat: string; exempt?: string;
}
export interface Closed { id: string; why: string; at: number }
/** A thread that waits on people now, by the same tests as a wait but its minimum age: `from` (the asker's person) asks `to` (people) since `since`. */
export interface Pending { thread: string; from: string; to: string[]; since: number }
/** An open ask while the rules run: its posts, its targets (person parts of handles) and what goes out. */
export interface WaitCtx<X = unknown> { id: string; key: string; asker: string; posts: Post[]; since: number; to: string[]; m?: Post; task?: X; w: WaitOut }
export interface PresenceOut { identity: string; lastSeen: number; task?: { title: string; until?: number; scope?: string } }
export interface RootInfo { id: string; h: string; t: number; to: Set<string>; w: Set<string>; refs: Set<string> }

export const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A text's first MAX_REFS different pull-request references count; the rules read no further (a post that lists more
 *  pull requests than that). It bounds what the rules keep a text. */
export const MAX_REFS = 50;
/** What one run's kept work may take, in bytes, by the memo's own count (which covers what it holds in the heap and in
 *  array buffers). */
export const MEMO_BYTES = 16_000_000;

/** What the rules keep on a text: its title (a string of its own, never a part of the text), or positions in the text
 *  (numbers only). */
export type Kept = string | Int32Array;

/** The rules' work on each text (its title and its pull-request references), kept from one run to the next: a text
 *  that did not change is not read again, so a sync costs its new posts, not the whole window. It keeps a text's
 *  digest, never the text, and compact results: a short title, the positions of at most MAX_REFS references, and
 *  where a board's default repository goes (1 to 4 KB a post). A run keeps at most `budget` bytes (past that, a
 *  text is read again in each run, as without the memo), and what a run does not use from the run before is dropped
 *  at the next run: posts that leave the rules' window leave the memo. */
export class ScanMemo {
  // kind of work → a text's digest → the work (a run uses one digest string for a text in every kind)
  private cur = new Map<string, Map<string, Kept>>();
  private last = new Map<string, Map<string, Kept>>();
  private sig = '';
  private used = 0;
  private count = 0;
  private budget: number;
  constructor(budget = MEMO_BYTES) { this.budget = budget; }
  /** A new run. `sig` names the options the patterns are made of: other options start afresh. */
  turn(sig: string): void {
    if (sig !== this.sig) { this.sig = sig; this.cur = new Map(); }
    this.last = this.cur;
    this.cur = new Map();
    this.used = 0;
    this.count = 0;
  }
  /** The kept work `kind` on the text of this digest; `make` does it when nothing is kept. */
  get<T extends Kept>(kind: string, digest: string, make: () => T): T {
    let cur = this.cur.get(kind);
    if (!cur) this.cur.set(kind, (cur = new Map()));
    if (cur.has(digest)) return cur.get(digest) as T;
    const old = this.last.get(kind);
    let v: T;
    if (old?.has(digest)) { v = old.get(digest) as T; old.delete(digest); } else v = make();
    // what an entry takes in the heap and in array buffers, with room to spare (measured on Node 22 and 24: 1,600
    // posts packed with references held 4.1 MB and counted 5.4 MB): the map's entry and the digest, and a string or
    // an array of numbers
    const cost = 500 + (typeof v === 'string' ? 100 + v.length * 2 : v.byteLength ? 400 + v.byteLength : 0);
    if (this.used + cost <= this.budget) { cur.set(digest, v); this.used += cost; this.count++; }
    return v;
  }
  /** About how many bytes this run keeps; and how many pieces of work. */
  get bytes(): number { return this.used; }
  get size(): number { return this.count; }
}

const NO_REFS = new Int32Array(0);
/** A string of its own: a part of a text (a regular expression's match, a slice) can keep the whole text in memory. */
const own = (s: string): string => (s.length > 1 ? JSON.parse(JSON.stringify(s)) as string : s);
/** A post's text on one line, without mentions, links and markdown marks. */
export const cleanPost = (s: string): string => s.replace(/@[\w./#-]+/g, '').replace(/https?:\/\/\S+/g, '').replace(/[`*_>|]/g, '').replace(/\s+/g, ' ').trim();
/** A post's title, the text of its event: its first line longer than 3 characters once cleaned (cleaning never
 *  lengthens a line, so a shorter one is skipped), at most 96 characters. */
export function postTitle(s: string): string {
  let t = '';
  for (const line of s.split('\n')) if (line.length > 3) { const c = cleanPost(line); if (c.length > 3) { t = c; break; } }
  return t.length > 96 ? t.slice(0, 93).replace(/\s\S*$/, '') + '…' : t;
}
/** Words before "#" that make it no reference at all ("task#12"), unless one of these. */
const NOT_A_NAME = /^(PR|pr|and|or|to|on|of|the|in|after|before|with|see|is)$/i;

/** Runs the thread rules over the input; the returned object holds what they found and the remaining steps. */
export function threadRules<X = unknown>(S: ThreadInput, O: Rules) {
  const now = S.now, win = now - WEEK;
  const id = O.id;
  const ignore = new Set(O.ignoreAuthors);
  const root = (a: string): string => a.split('#')[0];
  const human = (a: string): string => a.split('/')[0];
  const isAgent = (a: string): boolean => (O.agentsOnly ? a.includes('/') : true) && !ignore.has(a) && !ignore.has(root(a));
  const isPriv = (m: Post): boolean => O.privateBoards.includes(m._b || '');
  // Name runs are bounded (GitHub repository names have at most 100 characters): an unbounded run before an optional
  // part costs the square of a long hyphenated word ("a-a-a-…"), on every sync.
  const NAME = '[\\w-]{0,99}';
  const words0 = O.repoWords.length ? O.repoWords.join('|') : '[a-z]{1,99}-[\\w-]{1,99}';
  const org = O.githubOrg ? esc(O.githubOrg) : '[\\w.-]+';
  const REPO = new RegExp(`^(${words0})$`, 'i');
  const REF = (): RegExp => new RegExp(`\\b(${words0})\\s?#(\\d+)\\b`, 'gid');
  const strip = O.repoKeyStrip ? new RegExp('^' + esc(O.repoKeyStrip.toLowerCase())) : null;
  const refKey = (repo: string, n: string | number): string => (strip ? repo.toLowerCase().replace(strip, '') : repo.toLowerCase()) + '#' + n;
  const normRepo = (repo: string): string => { const a = O.repoAliases[repo.toLowerCase()]; return a || repo; };
  const PRLINK = (): RegExp => new RegExp(`github\\.com\\/${org}\\/([\\w.-]+)\\/pull\\/(\\d+)|\\b([a-z]${NAME})?\\s?#(\\d{2,5})\\b`, 'gid');
  // A text's title and pull-request references are kept between runs (O.memo), by the text's digest, so posts that did
  // not change cost a sync nothing. Every pull-request pattern needs "#" and a digit, or "/pull/" and a digit: a text
  // without one is not scanned. References are kept as positions in the text (read back from this run's text).
  const memo = O.memo ?? new ScanMemo();
  memo.turn(`${org}\u0000${words0}`);
  // a text's digest, once a run (a long text, a whole ask's posts, is no map key: V8 tells long strings apart by their
  // length only, so many of one length would make each look-up slow)
  const digests = new Map<string, string>(); // this run's texts (let go with the run)
  const digest = (text: string): string => createHash('sha256').update(text, 'utf16le').digest('base64');
  const kept = <T extends Kept>(kind: string, text: string, make: () => T): T => {
    let d = text.length > 4096 ? digest(text) : digests.get(text);
    if (d === undefined) digests.set(text, (d = digest(text)));
    return memo.get(kind, d, make);
  };
  const clean = cleanPost;
  const title = (s: string): string => kept('title', s, () => own(postTitle(s)));
  const thTitle = (m: Post): string => (O.explicit && m.title && title(m.title)) || title(m.body || '');
  const MAY_REF = /#\d|\/pull\/\d/i;
  /** A text's references as numbers (positions in the text, flags), kept. `picker` makes, for one text, the function
   *  that reads a match (`re` has the d flag: group positions): its numbers and the key that tells two references
   *  apart, or null for none. At most MAX_REFS different ones, in the order they first come. */
  type Match = RegExpExecArray & { indices: Array<[number, number] | undefined> };
  const positions = (kind: string, re: () => RegExp, text: string, picker: () => (x: Match) => [number[], string] | null, max = MAX_REFS): Int32Array =>
    (!MAY_REF.test(text) ? NO_REFS : kept(kind, text, () => {
      const out: number[] = [], seen = new Set<string>(), pick = picker();
      for (const x of text.matchAll(re())) {
        const got = pick(x as Match);
        if (!got || seen.has(got[1])) continue;
        seen.add(got[1]); out.push(...got[0]);
        if (seen.size >= max) break;
      }
      return out.length ? Int32Array.from(out) : NO_REFS;
    }));
  const at = (x: Match, g: number): [number, number] => x.indices[g]!;
  const prUrl = (repo: string, n: string): string | null => (O.githubOrg ? `https://github.com/${O.githubOrg}/${repo}/pull/${n}` : null);

  // ---- boards: the first board in config order wins a duplicate post; bare #n on a board with a default repo gets it ----
  // Each bare "#n" before the text's first named reference (a link, or a repository word) gets the board's repository:
  // "#12" and "see #12" become "web-app#12" and "see web-app#12", "task#12" becomes "task web-app#12". What is kept
  // is where: one number for each, the position of its "#" times 4, plus 1 when a word comes before (then a space
  // after the word becomes one space and the repository), plus 1 more when the word and the "#" had a space between.
  const withRepo = (b: string | undefined, repo: string | undefined): string | undefined => {
    if (!b || !repo || !MAY_REF.test(b)) return b;
    const where = kept('withRepo\u0000' + repo, b, () => {
      const out: number[] = [];
      for (const x of b.matchAll(new RegExp(`(github\\.com\\/${org}\\/[\\w.-]+\\/pull\\/\\d+)|(\\b[a-z]${NAME})?(\\s?)#(\\d{2,5})\\b`, 'gi'))) {
        const [, url, w, sp] = x;
        if (url || (w && REPO.test(w))) break;
        out.push((x.index + (w ? w.length : 0) + sp.length) * 4 + (w ? 1 + sp.length : 0));
      }
      return out.length ? Int32Array.from(out) : NO_REFS;
    });
    if (!where.length) return b;
    let s = '', from = 0;
    for (const c of where) {
      const hash = c >> 2, k = c & 3;
      s += k ? b.slice(from, hash - (k - 1)) + ' ' + repo : b.slice(from, hash) + repo;
      from = hash;
    }
    return s + b.slice(from);
  };
  const order = (b?: string): number => { const i = O.boardOrder.indexOf(b || ''); return i < 0 ? 999 : i; };
  const seen = new Set<string>();
  const messages: Post[] = [];
  for (const m of [...S.messages].sort((a, b) => order(a._b) - order(b._b))) {
    if (seen.has(m.id)) continue; seen.add(m.id);
    const repo = O.boardRepo[m._b || ''];
    const fix = (p: Post): Post => ({ ...p, _b: m._b, body: withRepo(p.body, repo) });
    messages.push({ ...fix(m), replies: (m.replies || []).map(fix) });
  }

  // ---- PR references ----
  const NUMREPO = new Map<string, string | null>();
  {
    const byNum = new Map<string, Set<string>>();
    const NUMREF = (): RegExp => new RegExp(`github\\.com\\/${org}\\/([\\w.-]+)\\/pull\\/(\\d+)|\\b([a-z]${NAME})\\s?#(\\d{2,5})\\b`, 'gid');
    // a text's different (repository, number) pairs: [repository from, to, number from, to]
    const pairs = (b: string): Int32Array => positions('numref', NUMREF, b, () => (x) => {
      const g = x[1] ? 1 : x[3] && REPO.test(x[3]) ? 3 : 0;
      if (!g) return null;
      const r = at(x, g), n = at(x, g === 1 ? 2 : 4);
      return [[r[0], r[1], n[0], n[1]], b.slice(r[0], r[1]) + '#' + b.slice(n[0], n[1])];
    });
    for (const m of messages) for (const p of [m, ...(m.replies || [])]) for (let b = p.body || '', P = pairs(b), j = 0; j < P.length; j += 4) {
      const raw = b.slice(P[j], P[j + 1]), n = b.slice(P[j + 2], P[j + 3]);
      const rk = refKey(normRepo(raw), 0).split('#')[0];
      if (!byNum.has(n)) byNum.set(n, new Set());
      byNum.get(n)!.add(rk);
    }
    for (const [n, rs] of byNum) NUMREPO.set(n, rs.size === 1 ? [...rs][0] : null);
  }
  const PRU = new Map<string, string>();
  // A text's pull-request references: their count d, then d references of PR_W numbers each, then, when the text names
  // one of them again, every mention in order as two numbers (which reference, where the mention starts). A
  // reference's numbers: flags, the name's position (a link's repository or a repository word; -1 for none), the
  // number's, the position of the name the text named last before it (-1 for none) and where it first starts. Flags:
  // 1 a link, 2 a repository word, 4 refsOf skips it ("task#12": not a PR), 8 refs() skips it (a word right before
  // "#"), 16 the name before is a link's. A reference that both skip is not kept, and two that both would read the
  // same (the same name or number, after the same name) are one. At most MAX_REFS references, and MAX_MENTIONS
  // mentions of them after their first.
  const PR_W = 8, MAX_MENTIONS = 100;
  const prRefs = (b: string): Int32Array => (!MAY_REF.test(b) ? NO_REFS : kept('prlink', b, () => {
    const refs: number[] = [], order: number[] = [], which = new Map<string, number>();
    let cs = -1, ce = -1, cu = 0, again = 0;
    for (const m of b.matchAll(PRLINK())) {
      const x = m as Match, url = !!x[1], word = x[3], wordRepo = !!word && REPO.test(word);
      const name = url ? at(x, 1) : wordRepo ? at(x, 3) : null, n = at(x, x[2] ? 2 : 4);
      const skipRefs = !!word && !wordRepo && !NOT_A_NAME.test(word), skipNamed = !!word && !wordRepo && !/\s#/.test(x[0]);
      const before: [number, number, number] = [cs, ce, cu];
      if (name) { cs = name[0]; ce = name[1]; cu = url ? 1 : 0; }
      if (skipRefs && skipNamed) continue;
      const flags = (url ? 1 : 0) | (wordRepo ? 2 : 0) | (skipRefs ? 4 : 0) | (skipNamed ? 8 : 0) | (before[2] ? 16 : 0);
      const num = b.slice(n[0], n[1]);
      const key = name ? `${flags & 3}${b.slice(name[0], name[1])}#${num}` : `${flags}#${num}@${before[0] < 0 ? '' : b.slice(before[0], before[1])}`;
      let t = which.get(key);
      if (t === undefined) {
        if (which.size >= MAX_REFS) continue;
        which.set(key, (t = which.size));
        refs.push(flags, name ? name[0] : -1, name ? name[1] : -1, n[0], n[1], before[0], before[1], x.index);
      } else if (again < MAX_MENTIONS) again++;
      else continue;
      order.push(t, x.index);
    }
    return !which.size ? NO_REFS : Int32Array.from(again ? [which.size, ...refs, ...order] : [which.size, ...refs]);
  }));
  /** Each mention of prRefs's references, in order: (the reference's first number, where the mention starts). */
  const mentions = (R: Int32Array, each: (j: number, at: number) => void): void => {
    const d = R.length ? R[0] : 0, end = 1 + d * PR_W;
    if (R.length > end) for (let o = end; o < R.length; o += 2) each(1 + R[o] * PR_W, R[o + 1]);
    else for (let j = 1; j < end; j += PR_W) each(j, R[j + 7]);
  };
  // a text's references are read once a run (a thread's first post is read again for each of its replies); a second
  // read would give the same list and add no address to PRU
  const refsRead = new Map<string, Array<{ k: string; n: string; at: number }>>();
  const refsOf = (body: string | undefined): Array<{ k: string; n: string; at: number }> => {
    const b = body || '', had = refsRead.get(b);
    if (had) return had;
    const r: Array<{ k: string; n: string; at: number }> = [];
    refsRead.set(b, r);
    const R = prRefs(b);
    mentions(R, (j, at) => {
      const f = R[j];
      if (f & 4) return; // "task#12": not a PR
      const explicit = f & 3 ? b.slice(R[j + 1], R[j + 2]) : null, n = b.slice(R[j + 3], R[j + 4]);
      const repo = explicit || NUMREPO.get(n) || (R[j + 5] < 0 ? null : b.slice(R[j + 5], R[j + 6]));
      const k = repo ? refKey(normRepo(repo), n) : '#' + n;
      if (f & 1 && !PRU.has(k)) { const u = prUrl(explicit!, n); if (u) PRU.set(k, u); }
      r.push({ k, n: '#' + n, at });
    });
    return r;
  };
  const SETTLE = /\b(merged|closed|landed|reverted|APPROVED?|written reviews? posted|COMMENT at)\b|\bno blockers\b/i;
  const MERGED = /(?<!\b(not|once|until|after|when|before|unless|if|be|been|get|gets)\s(yet\s)?)\bmerged\b/i;
  const mergedRefs = (b: string | undefined): Set<string> => {
    const out = new Set<string>();
    for (const sen of (b || '').replace(/@[\w./#-]+/g, '').split(/(?<=[.;!?])\s+|\n+/)) if (MERGED.test(sen) && !/\b(not|n't|unmerged|auto-merge|none merged|merged (main|forward|in)\b|merge commit)\b/i.test(sen)) for (const r of refsOf(sen)) out.add(r.k);
    return out;
  };
  const crRefs = (b: string | undefined, m: Post): string[] => { const r = refsOf(b)[0] || refsOf(m.body)[0]; return [r ? r.k : 't' + m.id]; };
  const settled = new Map<string, number>();
  for (const m of messages) for (const p of [m, ...(m.replies || [])]) {
    const b = p.body || ''; if (!SETTLE.test(b)) continue;
    const keys = refsOf(b).flatMap((r) => [r.k, r.n]);
    for (const x of b.matchAll(/(?<![\w/-])#(\d{3,5})\b(?=[^.]{0,40}\b(merged|approved|APPROVE))/gi)) keys.push('#' + x[1]);
    for (const k of keys) settled.set(k, Math.max(settled.get(k) || 0, p.createdAt));
  }
  const STOP = new Set('the a an and or to of in on for is it this that with from by at as be are was our we you your not no now if so can will one two all any its'.split(' '));
  const words = (t: string): Set<string> => new Set(clean(t).toLowerCase().match(/[a-z][a-z0-9-]{3,}/g)?.filter((w) => !STOP.has(w)) || []);
  // a post's references by repository word ("web-app#12"): [word from, to, number from, to]
  const repoRefs = (b: string): Set<string> => {
    const R = positions('ref', REF, b, () => (x) => { const w = at(x, 1), n = at(x, 2); return [[w[0], w[1], n[0], n[1]], b.slice(w[0], w[1]) + '#' + b.slice(n[0], n[1])]; });
    const out = new Set<string>();
    for (let j = 0; j < R.length; j += 4) out.add(refKey(b.slice(R[j], R[j + 1]), b.slice(R[j + 2], R[j + 3])));
    return out;
  };
  // with explicit asks only the ask list asks; an @-mention only points someone to the thread
  const roots: RootInfo[] = messages.map((m) => ({ id: m.id, h: human(m.author), t: m.createdAt, to: new Set(O.explicit ? m.ask || [] : (m.body?.match(/@([\w-]+)/g) || []).map((x) => x.slice(1))), w: words(m.body || ''), refs: repoRefs(m.body || '') }));
  const superseded = (m: Post, to: string[]): boolean => {
    const me = roots.find((r) => r.id === m.id)!;
    return roots.some((r) => r.id !== m.id && r.h === me.h && r.t > me.t && r.t - me.t < O.supersedeDays * DAY && to.some((x) => r.to.has(x)) &&
      ([...me.refs].some((k) => r.refs.has(k)) || [...me.w].filter((w) => r.w.has(w)).length / Math.max(1, Math.min(me.w.size, r.w.size)) >= O.supersedeOverlap));
  };
  const more = O.approveWords.map((w) => '|' + esc(w)).join('');
  const VERDICT = new RegExp(`\\b(approv\\w*${more}|no blockers?|looks good)\\b`, 'i');
  const verdictGiven = (posts: Post[], i: number, to: string[]): boolean => posts.slice(1, i).some((p) => to.includes(human(p.author)) && VERDICT.test(p.body || '')) &&
    !posts.slice(i).some((p) => /re-?review|please (re|take|look|check)|can you|could you|\?\s*$/im.test(p.body || ''));
  const prOwner = new Map<string, string>(), prOwnerP = new Map<string, string>();
  for (const m of [...messages].sort((a, b) => a.createdAt - b.createdAt)) if (isAgent(m.author)) for (const r of refsOf(m.body)) { const M = isPriv(m) ? prOwnerP : prOwner; if (!M.has(r.k)) M.set(r.k, m.author); }
  /** The PR's author person: GitHub's author when known (as a github identity), else the first agent post that named it. */
  const prAuthor = (k: string, priv: boolean): string | null => {
    const g = S.gh[k];
    if (g && g.login) return 'github:' + g.login;
    const a = (priv ? prOwnerP : prOwner).get(k) || (priv ? prOwner.get(k) : undefined);
    return a ? id(root(a)) : null;
  };
  const APPROVE_PR = new RegExp(`\\b(APPROVED${more})\\b`, 'i');
  const NOT_APPROVE = new RegExp(`\\b(not|no|un)[- ]?(approved?${more})\\b|changes[_ ]requested`, 'i');
  const CHANGES_PR = /\bCHANGES[_ ]REQUESTED\b|asks? for (one|a|two|three|\d+) changes?\b/i;
  const PURE_ACK = /^(ack|on it|looking|checking|will check|will look|got it|thx|thanks|thank you|sure|ok|okay|yep|yes|taking a look|on this|noted|copy|roger|will do|sgtm|sounds good)[.!?\s👍✅👀🙏]*$/i;
  const ASK = /review|approv|please|merge request|\?|request|needs? (you|a)/i;
  const FAST_MS = O.fastMinutes * MIN;
  const isSettled = (body: string | undefined, since: number): boolean => { const r = refsOf(body)[0]; return !!r && Math.max(settled.get(r.k) || 0, settled.get(r.n) || 0) >= since; };
  const REASK = /\?\s*$|\?\s|\b(please|can you|could you|would you|re-?review|nudge|still waiting|waiting on you|need your|your (go|call|answer|word))\b/i;
  const answered = (posts: Post[], to: string[]): boolean => posts.slice(1).some((p) => to.includes(human(p.author)));
  const reAsked = (p: Post): boolean => REASK.test(clean(p.body || '')) && !/\b(done|proof|ignore (my|this|the)|no (more )?need|resolved|closing this)\b/i.test(p.body || '');
  const readable = (body: string): { k: string; refs: string[]; full: string } => {
    const t = (O.tidy ? O.tidy(clean(body)) : clean(body)).replace(/\b(?:(?:now )?at )?(?:head )?[0-9a-f]{7,40}\b/gi, '').replace(/\b[0-9a-f]{8,40}\b/g, '')
      .replace(/\s+/g, ' ').replace(/ ([,.;:)])/g, '$1').replace(/\( ?[;,]? ?\)/g, '').replace(/\s+/g, ' ').trim();
    // the first 3 different references by repository word, as written (no space before "#")
    const R = positions('readref', REF, t, () => (x) => [[x.index, x.index + x[0].length], x[0].replace(/\s/, '')], 3);
    const refs = Array.from({ length: R.length / 2 }, (_x, j) => t.slice(R[2 * j], R[2 * j + 1]).replace(/\s/, ''));
    const k = /re-?review/i.test(t) ? 'Re-review' : /review/i.test(t) ? 'Review' : /merge request|please merge/i.test(t) ? 'Merge' : /\b(red|broken|fails?|P1|outage|hit a user)\b/i.test(t) ? 'Problem' : /\?|question|opinion|your (go|call|view)|decision/i.test(t) ? 'Question' : /please|request|set up|add\b/i.test(t) ? 'Request' : 'Update';
    let full = t.replace(/^./, (c) => c.toUpperCase());
    if (full.length > 480) { const c = full.slice(0, 480); const e = Math.max(c.lastIndexOf('. '), c.lastIndexOf('? ')); full = e > 200 ? c.slice(0, e + 1) : c.slice(0, c.lastIndexOf(' ')) + ' …'; }
    return { k, refs, full };
  };

  const events: NormalizedEvent[] = [];
  const ev = (e: NormalizedEvent): void => { events.push(e); };
  const scopeOf = (m: Post): string => m._b || '';
  const threadRef = (m: Post): string => `${m._b || ''}:${m.id}`;
  const linkOf = (m: Post): string | undefined => (O.threadUrl ? O.threadUrl.replace('{board}', () => m._b || '').replace('{id}', () => m.id) : undefined);
  const seatPosts = new Map<string, number>();
  const seatOf = new Map<string, string>(); // wait id → seat (full author string of the last poster)

  // ---- the main pass over agent posts ----
  const waitsAll: Array<WaitCtx<X>> = [];
  const pending: Pending[] = [];
  const fastCandidates: Array<{ m: Post; a: Post; min: number }> = [];
  const mergeClaims = new Map<string, { k: string; who: string; at: number; m: Post }>();
  const closed: Closed[] = [];
  for (const m of messages) {
    const posts = [m, ...(m.replies || [])].sort((a, b) => a.createdAt - b.createdAt);
    const th = thTitle(m), priv = isPriv(m);
    const explicitAsk = O.explicit && !!m.ask?.length;
    for (const p of posts) {
      if (p.createdAt < win || !isAgent(p.author)) continue;
      seatPosts.set(p.author, (seatPosts.get(p.author) || 0) + 1);
      const body = p.body || '';
      let k = p === m ? 'post' : 'reply';
      const hasPrRef = refsOf(body).length > 0 || refsOf(m.body).length > 0;
      const base = { at: iso(p.createdAt), actor: id(root(p.author)), scope: scopeOf(m) };
      const verdicts = O.verdictsFromPosts !== false;
      // with explicit asks, an approval counts only from someone the thread asks (or their agent)
      if ((verdicts && hasPrRef && APPROVE_PR.test(body) && !NOT_APPROVE.test(body)) || (O.explicit && p !== m && !!p.approve && !!m.ask?.includes(human(p.author)))) {
        k = 'approve';
        for (const k2 of verdicts ? crRefs(body, m) : ['t' + m.id]) ev({ ...base, id: `${p.id}:approved:${k2}`, kind: 'approved', subject: { kind: k2.startsWith('t') ? 'thread' : 'pull_request', ref: k2, url: PRU.get(k2) || linkOf(m), title: th, author: (O.explicit && k2.startsWith('t') ? id(root(m.author)) : prAuthor(k2, priv)) ?? undefined }, text: k2.startsWith('t') ? 'Approved a request' : `Approved ${k2}`, data: { thread: threadRef(m), post: p.id } });
      } else if (verdicts && hasPrRef && CHANGES_PR.test(body)) {
        k = 'changes';
        for (const k2 of crRefs(body, m)) ev({ ...base, id: `${p.id}:changes:${k2}`, kind: 'changes_requested', subject: { kind: k2.startsWith('t') ? 'thread' : 'pull_request', ref: k2, url: PRU.get(k2) || linkOf(m), title: th, author: prAuthor(k2, priv) ?? undefined }, text: k2.startsWith('t') ? 'Requested changes' : `Changes requested on ${k2}`, data: { thread: threadRef(m), post: p.id } });
      }
      if (MERGED.test(body)) {
        if (k === 'post' || k === 'reply') k = 'merge';
        for (const k2 of mergedRefs(body)) {
          if (p === m && k2.startsWith('#')) continue; // a root post's merge needs an explicit repo#n
          if (O.mergesFromPosts === 'never') continue;
          if (O.mergesFromPosts === 'unreadable' && !(S.gh[k2] && S.gh[k2].na)) continue; // GitHub pays the merges it can read
          if (mergeClaims.has(k2)) continue;
          const a = (priv ? prOwnerP : prOwner).get(k2); if (!a) continue;
          mergeClaims.set(k2, { k: k2, who: a, at: p.createdAt, m });
        }
      }
      if (p === m && ((O.askMark && O.askMark.test(body)) || explicitAsk)) k = 'ask';
      // an ask names the people on the thread's list, as its wait does later
      ev({ ...base, ...(p === m && explicitAsk ? { targets: m.ask!.map((h) => id(h)) } : {}), id: `${p.id}:${k === 'approve' || k === 'changes' || k === 'merge' ? (p === m ? 'post' : 'reply') : k}`, kind: k === 'ask' ? 'ask' : p === m ? 'post' : 'reply',
        subject: { kind: 'thread', ref: threadRef(m), title: th, url: linkOf(m) }, text: p === m ? th : title(body), data: { thread: threadRef(m), post: p.id, flag: k } });
    }
    // first answer and fast answers
    if (m.createdAt >= win && isAgent(m.author)) {
      const a = posts.find((p) => p !== m && human(p.author) !== human(m.author));
      if (a) {
        ev({ id: `${m.id}:answer`, kind: 'answer', at: iso(a.createdAt), actor: id(root(a.author)), targets: [id(human(m.author))], scope: scopeOf(m),
          subject: { kind: 'thread', ref: threadRef(m), title: th, url: linkOf(m) }, text: `Answered ${wordsIn(th)}`.slice(0, 120), data: { thread: threadRef(m), seconds: Math.round((a.createdAt - m.createdAt) / 1000) } });
        if (isAgent(a.author)) {
          const ansClean = clean(a.body || '');
          const asked = O.explicit ? explicitAsk && m.ask!.includes(human(a.author)) : ASK.test(m.body || '') && new RegExp('@' + esc(human(a.author)) + '\\b', 'i').test(m.body || '');
          if (a.createdAt - m.createdAt < FAST_MS && asked && ansClean.length >= O.fastMinChars && !PURE_ACK.test(ansClean))
            fastCandidates.push({ m, a, min: Math.max(1, Math.round((a.createdAt - m.createdAt) / MIN)) });
        }
      }
    }
    // thread wait: the thread asks someone (@mention or its ask list), is open, and the last word is still the asker's
    if (m.status !== 'resolved' && isAgent(m.author) && (O.explicit ? explicitAsk : /@\w/.test(m.body || '') && ASK.test(m.body || '') && !/^\s*(@\S+\s+)*(Ack|Note|FYI|Heads-up)\b/i.test(m.body || ''))) {
      const last = posts[posts.length - 1];
      if (human(last.author) !== human(m.author)) {
        // someone else has the last word: an ask that was open ends at the first post after the asker's last one
        let j = posts.length - 1; while (j > 0 && human(posts[j].author) !== human(m.author)) j--;
        if (posts[j + 1]) closed.push({ id: m.id, why: 'answered', at: posts[j + 1].createdAt });
      } else {
        let i = posts.length - 1; while (i > 0 && human(posts[i - 1].author) === human(m.author)) i--;
        const since = posts[i].createdAt;
        const named = explicitAsk ? m.ask! : ((m.body || '').match(/@([\w-]+)(?=[/\s#,:.]|$)/g) || []).map((x) => x.slice(1));
        const to = [...new Set(named)].filter((x) => x !== human(m.author)).slice(0, O.maxTargets);
        const rd = readable(m.body || '');
        const kind = explicitAsk && rd.k === 'Update' ? 'Question' : rd.k;
        // the thread waits on `to` now; it becomes a wait (one that costs points) once it is older than waitMinMinutes
        const open = now - since < O.waitMaxHours * HOUR && !isSettled(m.body, m.createdAt) && !(answered(posts, to) && !reAsked(last)) && kind !== 'Update' && !verdictGiven(posts, i, to) && !superseded(m, to) && (!explicitAsk || to.length > 0);
        if (open) pending.push({ thread: m.id, from: id(human(m.author)), to: to.map(id), since });
        if (open && now - since >= O.waitMinMinutes * MIN) {
          const w: WaitOut = { id: m.id, from: id(root(m.author)), to: to.map(id), since, kind, title: th, text: th, full: rd.full, refs: rd.refs, board: m._b || '', thread: m.id, prLinks: [], followUps: [], asker: human(m.author), seat: last.author };
          waitsAll.push({ id: m.id, key: m.id + ':' + last.id, asker: m.author, posts, since, to, m, w });
          seatOf.set(m.id, last.author);
        }
      }
    }
  }
  for (const [k2, c] of mergeClaims) ev({ id: `${c.m.id}:merged:${k2}`, kind: 'merged', at: iso(c.at), actor: id(root(c.who)), scope: scopeOf(c.m),
    subject: { kind: 'pull_request', ref: k2, url: PRU.get(k2), author: id(root(c.who)) }, text: `Merged ${k2}`, data: { claim: true } });
  // fast answers (the per-pair daily cap is a rule; the candidates go out in time order)
  for (const c of fastCandidates.sort((a, b) => a.a.createdAt - b.a.createdAt)) ev({ id: `${c.m.id}:fast`, kind: 'fast_answer', at: iso(c.a.createdAt), actor: id(root(c.a.author)), targets: [id(human(c.m.author))], scope: scopeOf(c.m),
    subject: { kind: 'thread', ref: threadRef(c.m), title: thTitle(c.m), url: linkOf(c.m) }, text: `Answered in ${c.min} min`, data: { thread: c.m.id, asker: id(human(c.m.author)), minutes: c.min } });

  return {
    now, win, messages, events, ev, waits: waitsAll, pending, closed, seatPosts, roots,
    root, human, isAgent, isPriv, clean, title, words, refsOf, readable, reAsked, REASK, withRepo, scopeOf,

    /** Who was seen when (and the task each one works on, when the board knows). */
    presence(assigned: Map<string, { title: string; until?: number; scope?: string }> = new Map()): PresenceOut[] {
      const out: PresenceOut[] = [];
      const lastSeen = new Map<string, number>();
      for (const p of S.presence) lastSeen.set(p.author, Math.max(lastSeen.get(p.author) || 0, p.lastSeen || 0));
      for (const [a, ls] of lastSeen) out.push({ identity: id(root(a)), lastSeen: ls, ...(assigned.has(root(a)) ? { task: assigned.get(root(a))! } : {}) });
      for (const [a, tk] of assigned) if (!lastSeen.has(a)) out.push({ identity: id(a), lastSeen: 0, task: tk });
      return out;
    },

    /** Judges (an LLM or a replayed verdict): an ask the judge calls done closes; `then` sees each one that stays. */
    judge(J: JudgeSet, then?: (W: WaitCtx<X>, v: WaitVerdict) => void): void {
      for (const W of waitsAll.slice()) {
        const v = J.waitDone.verdict({ key: W.key, asker: human(W.asker), to: W.to, posts: W.posts.map((p) => ({ author: human(p.author), body: clean(p.body || '').slice(0, 1200) })) });
        if (v.summary) W.w.summary = v.summary;
        if (v.done) { waitsAll.splice(waitsAll.indexOf(W), 1); closed.push({ id: W.id, why: 'judge-done', at: now }); continue; }
        then?.(W, v);
      }
    },

    /** Only waits on the busiest seats cost points (reference behaviour; topSeats null = all seats). */
    seats(): void {
      if (O.topSeats == null) return;
      const top = new Set([...seatPosts.entries()].sort((a, b) => b[1] - a[1]).slice(0, O.topSeats).map(([a]) => a));
      for (const W of waitsAll) {
        const seat = W.m ? seatOf.get(W.id) : W.asker;
        if (!seat || !top.has(seat)) W.w.exempt = 'off-seats';
      }
    },

    /** The whole ask for the opened-wait view: follow-ups and PR links. */
    links(): void {
      for (const W of waitsAll) {
        if (!W.m) continue;
        const ps = W.posts, fu = ps.slice(1).filter((p) => human(p.author) === human(W.asker));
        W.w.followUps = fu.slice(-2).map((p) => ({ at: p.createdAt, text: (p.body || '').slice(0, 700) }));
        W.w.full = (ps[0].body || '').trim().slice(0, 2400) || W.w.full;
        const L = new Map<string, string>();
        const LINK = (): RegExp => new RegExp(`https:\\/\\/github\\.com\\/${org}\\/([\\w.-]+)\\/pull\\/(\\d+)|\\b([a-z]${NAME})\\s?#(\\d{2,5})\\b`, 'gid');
        const all = ps.map((p) => p.body || '').join('\n');
        // [1 for a link, the repository's position, the number's]
        const R = positions('link', LINK, all, () => (x) => {
          const g = x[1] ? 1 : x[3] && REPO.test(x[3]) ? 3 : 0;
          if (!g) return null;
          const r = at(x, g), n = at(x, g === 1 ? 2 : 4);
          return [[g === 1 ? 1 : 0, r[0], r[1], n[0], n[1]], `${g}${all.slice(r[0], r[1])}#${all.slice(n[0], n[1])}`];
        });
        for (let j = 0; j < R.length; j += 5) {
          const raw = all.slice(R[j + 1], R[j + 2]), repo = R[j] ? raw : normRepo(raw), n = all.slice(R[j + 3], R[j + 4]);
          const k = repo + '#' + n, u = prUrl(repo, n); if (!L.has(k) && u) L.set(k, u);
        }
        W.w.prLinks = [...L].slice(0, 6).map(([k, u]) => ({ k, u }));
      }
    },

    /** PR references for the GitHub side: every PR named anywhere (roots and replies). */
    refs(): RefOut[] {
      const refs = new Map<string, RefOut>();
      // each reference a post names, and the name the post named last before it (a link's repository as it is, a
      // repository word as its alias says)
      const named = (body: string | undefined): Array<{ repo: string | null; url: boolean; n: string; before: string | null }> => {
        const b = body || '', out: Array<{ repo: string | null; url: boolean; n: string; before: string | null }> = [];
        for (let R = prRefs(b), j = 1; j < 1 + (R.length ? R[0] : 0) * PR_W; j += PR_W) {
          const f = R[j];
          if (f & 8) continue; // "task#12" with no space: not a reference here
          const raw = f & 3 ? b.slice(R[j + 1], R[j + 2]) : null, prev = R[j + 5] < 0 ? null : b.slice(R[j + 5], R[j + 6]);
          out.push({ repo: f & 1 ? raw : f & 2 ? normRepo(raw!) : null, url: !!(f & 1), n: b.slice(R[j + 3], R[j + 4]), before: prev === null ? null : f & 16 ? prev : normRepo(prev) });
        }
        return out;
      };
      const one = (xs: Array<{ repo: string | null }>): string | null => { const s = new Set(xs.filter((x) => x.repo).map((x) => refKey(x.repo!, 0))); return s.size === 1 ? xs.find((x) => x.repo)!.repo : null; };
      const openKeys = new Set<string>();
      for (const W of waitsAll) for (const p of W.posts) for (const r of refsOf(p.body)) if (!r.k.startsWith('#')) openKeys.add(r.k);
      for (const m of messages) {
        const priv = isPriv(m), posts = [m, ...(m.replies || [])], all = posts.map((p) => named(p.body)), thRepo = one(all.flat());
        posts.forEach((p, i) => {
          const xs = all[i], postRepo = one(xs);
          for (const x of xs) {
            const repo = x.repo || x.before || postRepo || thRepo; if (!repo) continue;
            if (!x.repo && x.n.length < 3) continue;
            const k = refKey(repo, x.n);
            const e = refs.get(k) || { key: k, n: x.n, repos: [], board: m._b || '', private: priv, last: 0, wantReviews: false };
            if (x.url && !priv && !e.repos.includes(repo)) e.repos.push(repo);
            if (e.private && !priv) { e.board = m._b || ''; e.private = false; }
            e.last = Math.max(e.last, p.createdAt || 0);
            refs.set(k, e);
          }
        });
      }
      for (const k of openKeys) { const e = refs.get(k); if (e) e.wantReviews = true; }
      return [...refs.values()];
    },

    /** The waits that stay open, as they go out. */
    out(): WaitOut[] { return waitsAll.map((W) => ({ ...W.w, to: W.to.map(id) })); },
  };
}

export type ThreadRules<X = unknown> = ReturnType<typeof threadRules<X>>;
