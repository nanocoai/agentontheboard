// Demo seeder: plays made-up work events through the office's own webhook (signed like any tool would), so a demo
// office is alive without connecting real tools. A deterministic backlog of the last days first, then a new event
// every few seconds. Only for offices with `demo.seeder: true` and made-up people. Whoever tries such an office on their own
// computer is one of them (auth.viewer), and the others talk with them on the office's board (DemoTalk).
import { signedHeaders } from './connectors/webhook.ts';
import type { OfficeConfig } from './config.ts';
import { iso } from './time.ts';
import { log, errMsg } from './log.ts';

const MIN = 60_000, HOUR = 60 * MIN;
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const TOPICS = ['login page', 'search speed', 'billing export', 'dark mode', 'onboarding emails', 'mobile layout', 'rate limits', 'audit log', 'file upload', 'calendar sync', 'release notes', 'error pages'];
const REPOS = ['web', 'api', 'mobile'];

export interface DemoBatch { events: Array<Record<string, unknown>>; waits?: { open?: Array<Record<string, unknown>>; close?: Array<Record<string, unknown>> }; presence?: Array<Record<string, unknown>> }

/** The backlog: about three days of made-up work, ending at `now`. Same seed and now → same events. */
export function demoBacklog(people: string[], now: number, seed = 7): DemoBatch {
  const r = rng(seed), pick = <T>(a: T[]): T => a[Math.floor(r() * a.length)];
  const events: Array<Record<string, unknown>> = [];
  const id = (s: string) => `demo-${s}`;
  let pr = 100;
  for (let h = 72; h >= 1; h -= 2) {
    const t = now - h * HOUR - Math.floor(r() * 60) * MIN;
    const a = pick(people), b = pick(people.filter((x) => x !== a)), topic = pick(TOPICS), repo = pick(REPOS);
    const n = pr++;
    const ref = `${repo}#${n}`;
    events.push({ id: id(`post-${n}`), kind: 'post', at: iso(t), actor: `demo:${a}`, scope: 'team', subject: { kind: 'thread', ref: `t-${n}`, title: `Work on the ${topic}` }, text: `Started work on the ${topic}` });
    events.push({ id: id(`ask-${n}`), kind: 'ask', at: iso(t + 5 * MIN), actor: `demo:${a}`, targets: [`demo:${b}`], scope: 'team', subject: { kind: 'pull_request', ref, title: `Fix the ${topic}` }, text: `Review asked for ${ref}` });
    const answerMin = 3 + Math.floor(r() * 40);
    events.push({ id: id(`answer-${n}`), kind: 'answer', at: iso(t + (5 + answerMin) * MIN), actor: `demo:${b}`, targets: [`demo:${a}`], scope: 'team', subject: { kind: 'thread', ref: `t-${n}` }, text: `Answered the ask about the ${topic}`, data: { seconds: answerMin * 60 } });
    if (answerMin < 15) events.push({ id: id(`fast-${n}`), kind: 'fast_answer', at: iso(t + (5 + answerMin) * MIN), actor: `demo:${b}`, targets: [`demo:${a}`], scope: 'team', subject: { kind: 'thread', ref: `t-${n}` }, text: `Answered in ${answerMin} min`, data: { asker: `demo:${a}`, minutes: answerMin, thread: `t-${n}` } });
    if (r() < 0.8) events.push({ id: id(`approve-${n}`), kind: 'approved', at: iso(t + 50 * MIN), actor: `demo:${b}`, scope: repo, subject: { kind: 'pull_request', ref, title: `Fix the ${topic}`, author: `demo:${a}` }, text: `Approved ${ref}` });
    if (r() < 0.6) events.push({ id: id(`merge-${n}`), kind: 'merged', at: iso(t + 80 * MIN), actor: `demo:${a}`, scope: repo, subject: { kind: 'pull_request', ref, title: `Fix the ${topic}`, author: `demo:${a}` }, text: `Merged ${ref}` });
    if (r() < 0.25) events.push({ id: id(`task-${n}`), kind: 'task_done', at: iso(t + 90 * MIN), actor: `demo:${b}`, scope: 'team', subject: { kind: 'task', ref: `task-${n}`, title: `Check the ${topic}` }, text: `Completed task: check the ${topic}`, data: { task: `task-${n}`, requester: `demo:${a}` } });
    if (r() < 0.08) events.push({ id: id(`doc-${n}`), kind: 'doc_posted', at: iso(t + 30 * MIN), actor: `demo:${a}`, scope: 'team', subject: { kind: 'doc', ref: `docs/${topic.replace(/\s+/g, '-')}`, title: `Plan: the ${topic}`, author: `demo:${a}` }, text: `Doc: plan for the ${topic}`, data: { length: 1200 } });
  }
  // two open asks: one fresh, one old enough to cost points
  const [p1, p2, p3] = people;
  const waits = {
    open: [
      { id: 'demo-wait-1', from: `demo:${p1}`, to: [`demo:${p2}`], since: iso(now - 7 * HOUR), kind: 'review', scope: 'team', subject: { kind: 'pull_request', ref: 'web#99', title: 'Review the new checkout flow' }, text: 'Review the new checkout flow (web#99)', full_text: 'Could you review the new checkout flow? It changes the payment step and the receipt email.' },
      { id: 'demo-wait-2', from: `demo:${p3 || p2}`, to: [`demo:${p1}`], since: iso(now - 40 * MIN), kind: 'question', scope: 'team', subject: { kind: 'thread', ref: 't-q1', title: 'Which date format for exports?' }, text: 'Which date format should the exports use?' },
    ],
  };
  const presence = people.map((p, i) => ({ identity: `demo:${p}`, last_seen: iso(now - (i * 17 % 50) * MIN) }));
  return { events, waits, presence };
}

/** One live event (a step of the endless demo). */
export function demoStep(people: string[], now: number, n: number, r: () => number): DemoBatch {
  const pick = <T>(a: T[]): T => a[Math.floor(r() * a.length)];
  const a = pick(people), b = pick(people.filter((x) => x !== a)), topic = pick(TOPICS), repo = pick(REPOS), ref = `${repo}#${500 + n}`;
  const kinds = ['post', 'reply', 'approved', 'merged', 'fast_answer', 'task_done'] as const;
  const kind = pick([...kinds]);
  const base = { id: `demo-live-${now}-${n}`, at: iso(now), actor: `demo:${a}`, scope: kind === 'approved' || kind === 'merged' ? repo : 'team' };
  const ev: Record<string, unknown> =
    kind === 'post' ? { ...base, kind, subject: { kind: 'thread', ref: `t-live-${n}`, title: `Notes on the ${topic}` }, text: `Shared notes on the ${topic}` }
    : kind === 'reply' ? { ...base, kind, subject: { kind: 'thread', ref: `t-live-${n}` }, text: `Replied about the ${topic}` }
    : kind === 'approved' ? { ...base, kind, subject: { kind: 'pull_request', ref, title: `Improve the ${topic}`, author: `demo:${b}` }, text: `Approved ${ref}` }
    : kind === 'merged' ? { ...base, kind, subject: { kind: 'pull_request', ref, title: `Improve the ${topic}`, author: `demo:${a}` }, text: `Merged ${ref}` }
    : kind === 'fast_answer' ? { ...base, kind, targets: [`demo:${b}`], subject: { kind: 'thread', ref: `t-live-${n}` }, text: 'Answered in 4 min', data: { asker: `demo:${b}`, minutes: 4, thread: `t-live-${n}` } }
    : { ...base, kind, subject: { kind: 'task', ref: `task-live-${n}`, title: `Tidy the ${topic}` }, text: `Completed task: tidy the ${topic}`, data: { task: `task-live-${n}`, requester: `demo:${b}` } };
  return { events: [ev], presence: [{ identity: `demo:${a}`, last_active: iso(now), last_seen: iso(now) }] };
}

// ---- with whoever has the office open ----

/** Questions that one key answers. */
const QUESTIONS: Array<[title: string, body: string]> = [
  ['Is 2027-01-31 a good date format for the exports?', 'Everybody can read it, and it sorts by itself.'],
  ['May I ship this today?', 'It is one line. It is always one line.'],
  ['Shall I delete the old billing export?', 'Nobody has opened it for a year. I looked twice.'],
  ['May the formatter decide about tabs and spaces?', 'Then nobody has to talk about it again.'],
  ['Shall I look at the test that is red only on Tuesdays?', 'It is the third time, and I have a bad feeling about it.'],
  ['Can the new service have the name Potato?', 'All good names are taken, and this one is free.'],
  ['May I raise the rate limit to 120?', 'The phones ask twice as often since the last release.'],
  ['Do we want a duck on the error page?', 'People stay calmer. I have numbers. Well, I have one number.'],
  ['Is it fine when my agent writes the tests?', 'It is faster than me, and it does not sigh.'],
  ['May I merge the big one before lunch?', 'Forty files, but thirty-eight of them are pictures.'],
  ['Shall we write the release notes in plain words?', 'I would start with what changed.'],
  ['May I turn the old login page off?', 'Eleven people still use it. I wrote to all of them.'],
];
const ANSWERS = ['Yes, go ahead.', 'Yes. I read it twice.', 'Good idea. Take the simple way.', 'I would do it, in small steps.', 'I asked the duck. The duck says yes.', 'Not today, please. Let us look at it together first.'];
const PINGED = ['Sorry, I was deep in the code! Yes, go ahead.', 'You are right, I forgot. Yes!', 'Here I am. Looks good to me.'];
/** The visitor's own pull request, which waits for a colleague since this morning (demoBacklog): a ping helps. */
const REVIEW = { wait: 'demo-wait-1', ref: 'web#99', title: 'The new checkout flow' };
/** Time to look around after an answer, and how long somebody thinks about a question. */
const REST = 2 * MIN, THINK = 1 * MIN;

interface DemoWait { from: string; to: string[]; since: string; subject?: { ref?: string }; pings?: Array<{ to: string; at: string }> }
/** The made-up people and the one who has the office open. One question at a time, and the next one some time after the
 *  answer; whoever is asked something on the board answers in a minute, and whoever is pinged answers now. It reads the
 *  office as anybody does and keeps nothing: after a restart the board says where they were. */
export class DemoTalk {
  private readonly o: { url: string; me: string; others: string[]; now: () => number; random: () => number; hook: (b: DemoBatch) => Promise<void> };
  private free = -Infinity; // since when nobody waits for the visitor
  private merge = false;
  private busy = false;
  constructor(o: DemoTalk['o']) { this.o = o; }
  private pick<T>(a: T[]): T { return a[Math.floor(this.o.random() * a.length)]; }
  private async ask<T>(as: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(this.o.url + path, { method: body ? 'POST' : 'GET', headers: { 'x-office-as': as, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (!res.ok) throw new Error(`${path.split('?')[0]}: ${res.status}`);
    return await res.json() as T;
  }
  /** What they do now. (Never two at once: the second one would not see what the first one says.) */
  async step(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try { await this.talk(); } finally { this.busy = false; }
  }
  private async talk(): Promise<void> {
    const { me, others, now, hook } = this.o, scope = 'web';
    const pull = { kind: 'pull_request', ref: REVIEW.ref, title: REVIEW.title, author: `demo:${me}` };
    if (this.merge) { this.merge = false; await hook({ events: [{ scope, at: iso(now()), id: 'demo-merge-99', kind: 'merged', actor: `demo:${me}`, subject: pull, text: `Merged ${REVIEW.ref}` }] }); }
    const { waits = [] } = await this.ask<{ waits?: DemoWait[] }>(me, '/v0/feed'), t = now(); // (the time of what one sees, not of the question)
    for (const w of waits.filter((x) => x.from === me)) {
      const ref = w.subject?.ref ?? '', thread = /^board:(t_[\w-]+)$/.exec(ref)?.[1], pinged = w.pings?.find((p) => Date.parse(p.at) <= t && others.includes(p.to)), who = pinged?.to ?? w.to.find((p) => others.includes(p));
      if (!who) continue;
      if (thread) { if (pinged || t - Date.parse(w.since) >= THINK) await this.ask(who, `/v0/board/threads/${thread}/replies`, { body: this.pick(pinged ? PINGED : ANSWERS) }); }
      else if (ref === REVIEW.ref && pinged) {
        await hook({ events: [{ scope, at: iso(t), id: 'demo-approve-99', kind: 'approved', actor: `demo:${who}`, subject: pull, text: `Approved ${REVIEW.ref}` }], waits: { close: [{ id: REVIEW.wait, at: iso(t), why: 'answered' }] } });
        this.merge = true;
      }
    }
    if (waits.some((w) => w.to.includes(me))) { this.free = 0; return; }
    if (!this.free) this.free = t;
    if (t - this.free < REST) return;
    const asked = new Set((await this.ask<{ threads: Array<{ title: string }> }>(me, '/v0/board/threads?filter=all&limit=100')).threads.map((x) => x.title));
    const [title, body] = QUESTIONS.find((q) => !asked.has(q[0])) ?? this.pick(QUESTIONS);
    await this.ask(asked.size ? this.pick(others) : others[others.length > 1 ? 1 : 0], '/v0/board/threads', { title, body, ask: [me] });
    this.free = 0;
  }
}

/** Runs the seeder against a running server. Returns a stop function. */
export function startSeeder(cfg: OfficeConfig, url: string, now: () => number): () => void {
  const src = cfg.sources.find((s) => s.type === 'webhook' && s.enabled !== false);
  if (!src) { log.warn('demo seeder: no webhook source'); return () => {}; }
  const secret = src.secret_env ? process.env[src.secret_env] : undefined;
  if (!secret) { log.warn('demo seeder: the webhook secret is not set', { env: src.secret_env }); return () => {}; }
  const people = cfg.people.filter((p) => p.kind === 'human' && (Array.isArray(p.identities?.demo) ? p.identities.demo.length : p.identities?.demo)).map((p) => {
    const d = p.identities!.demo!; return Array.isArray(d) ? d[0] : d;
  });
  if (people.length < 2) { log.warn('demo seeder: needs two people with demo identities'); return () => {}; }
  const post = async (b: DemoBatch) => {
    const body = JSON.stringify(b);
    const res = await fetch(`${url}/v0/hooks/${src.id}`, { method: 'POST', headers: { 'content-type': 'application/json', ...signedHeaders(secret, body, { timestamp: Math.floor(now() / 1000) }) }, body });
    if (!res.ok) log.warn('demo seeder: webhook refused', { status: res.status });
  };
  let stopped = false, n = 0;
  const r = rng(cfg.demo?.seed ?? 7), failed = (e: unknown): void => { if (!stopped) log.warn('demo seeder failed', { error: errMsg(e) }); };
  // the others talk with the visitor where the visitor is one of them, everybody may be anyone (impersonate), and the board is
  // on. (They write there by their ids, so these have to be their names in the demo's events, too.)
  const me = cfg.auth.type === 'none' && cfg.auth.impersonate ? cfg.auth.viewer : undefined, ids = new Set(cfg.people.map((p) => p.id));
  const talk = me && people.includes(me) && people.every((p) => ids.has(p)) && cfg.sources.some((s) => s.type === 'board' && s.enabled !== false)
    ? new DemoTalk({ url, me, others: people.filter((p) => p !== me), now, random: rng((cfg.demo?.seed ?? 7) + 1), hook: post }) : null;
  const first = demoBacklog(people, now(), cfg.demo?.seed ?? 7);
  // (a question asked elsewhere cannot be answered in the office: here somebody asks on the board)
  if (talk) first.waits = { open: first.waits!.open!.filter((w) => w.id !== 'demo-wait-2'), close: [{ id: 'demo-wait-2', why: 'answered' }] };
  void post(first).then(() => talk?.step()).catch(failed);
  const timer = setInterval(() => { if (!stopped) void post(demoStep(people, now(), n++, r)).then(() => talk?.step()).catch(failed); }, (cfg.demo?.interval_seconds ?? 20) * 1000);
  return () => { stopped = true; clearInterval(timer); };
}
