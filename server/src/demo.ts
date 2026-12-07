// Demo seeder: plays made-up work events through the office's own webhook (signed like any tool would), so a demo
// office is alive without connecting real tools. A deterministic backlog of the last days first, then a new event
// every few seconds. Only for offices with `demo.seeder: true` and made-up people.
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
      { id: 'demo-wait-1', from: `demo:${p1}`, to: [`demo:${p2}`], since: iso(now - 26 * HOUR), kind: 'review', scope: 'team', subject: { kind: 'pull_request', ref: 'web#99', title: 'Review the new checkout flow' }, text: 'Review the new checkout flow (web#99)', full_text: 'Could you review the new checkout flow? It changes the payment step and the receipt email.' },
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
  const r = rng(cfg.demo?.seed ?? 7);
  void post(demoBacklog(people, now(), cfg.demo?.seed ?? 7)).catch((e) => log.warn('demo seeder failed', { error: errMsg(e) }));
  const timer = setInterval(() => { if (!stopped) void post(demoStep(people, now(), n++, r)).catch((e) => log.warn('demo seeder failed', { error: errMsg(e) })); }, (cfg.demo?.interval_seconds ?? 20) * 1000);
  return () => { stopped = true; clearInterval(timer); };
}
