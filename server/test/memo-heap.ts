// Run by board-scoring.test.ts in a child process of its own, with a small heap and without V8's own threads
// (--max-old-space-size=96 --expose-gc --single-threaded): the board rules run twice with a memo over 1,600 posts packed
// with references (one member at the daily limit), on a board with no default repository and on one with. Prints, as
// JSON, what the memo holds (in the heap and in array buffers), how much the heap grew with it, what the memo counts,
// and whether the runs answer as a run without it. Made-up posts.
// Why --single-threaded: V8 compiles a hot function again on a thread of its own, and until the main thread takes the
// new code, that work keeps the function alive. The rules' functions live inside a run (threadRules), so the run's
// whole data stays with them: a reading at that moment counted about 21 MB more, now and then (a busy machine's
// compile thread is late), and the memo seemed to hold 27.7 MB. With no such thread, every reading is the same.
import { threadRules, ScanMemo, type Post } from '../src/board/rules.ts';

if (!process.execArgv.includes('--single-threaded')) throw new Error('run it with --single-threaded (see above)');
const gc = (globalThis as { gc?: () => void }).gc!;
const mem = (): number => { for (let i = 0; i < 6; i++) gc(); const m = process.memoryUsage(); return m.heapUsed + m.arrayBuffers; };
const HOUR = 3_600_000, now = Date.parse('2026-12-08T12:00:00Z');
// "a#12 " again and again (the review's run), its kin, and 150 different references or links in a post
const units = [(_i: number) => 'a#12 ', (_i: number) => 'a-b#12 ', (_i: number) => '#12 ', (i: number) => `web-app#${1000 + i} `, (i: number) => `https://github.com/acme/web-app/pull/${i} `];
let n = 0;
const make = (): string => { const k = n++, u = units[k % units.length]; let s = `z${k.toString(36)} `; for (let i = 0; s.length < 2000; i++) s += u(i); return s.slice(0, 2000); };
const messages: Post[] = Array.from({ length: 80 }, (_x, t) => ({ id: 't' + t, author: 'carol', title: 'T' + t, body: make(), createdAt: now - 3 * HOUR + t * 1000, ask: t % 4 === 0 ? ['bob'] : [], _b: 'board',
  replies: Array.from({ length: 19 }, (_y, r) => ({ id: `r${t}_${r}`, author: 'carol', body: make(), createdAt: now - 2 * HOUR + r * 1000 })) }));
const O = { agentsOnly: false, ignoreAuthors: [], githubOrg: 'acme', repoWords: ['web-app'], repoAliases: {}, repoKeyStrip: null, boardRepo: {}, boardOrder: ['board'], privateBoards: [], mergesFromPosts: 'never' as const, verdictsFromPosts: false,
  fastMinutes: 15, fastMinChars: 25, waitMinMinutes: 20, waitMaxHours: 72, supersedeDays: 3, supersedeOverlap: 0.35, maxTargets: 3, topSeats: null, threadUrl: null, id: (h: string) => h, askMark: null, approveWords: [], explicit: true };
const S = { now, messages, presence: [], gh: {} };
const out: Array<{ boardRepo: Record<string, string>; same: boolean; held: number; grew: number; bytes: number }> = [];
for (const boardRepo of [{}, { board: 'web-app' }] as Array<Record<string, string>>) {
  const run = (memo?: ScanMemo): string => { const R = threadRules(S, { ...O, boardRepo, memo }); R.links(); return JSON.stringify({ waits: R.out(), refs: R.refs(), events: R.events }); };
  const fresh = run();
  const base = mem();
  let memo: ScanMemo | null = new ScanMemo();
  const same = run(memo) === fresh && run(memo) === fresh;
  const kept = mem(), bytes = memo.bytes;
  memo = null;
  out.push({ boardRepo, same, held: kept - mem(), grew: kept - base, bytes });
}
console.log(JSON.stringify(out));
