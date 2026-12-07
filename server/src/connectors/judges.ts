// Judges: verdicts that need reading comprehension (is this ask done? did this merge fix a real customer problem?).
// The reference game asks an LLM. Here a judge is pluggable and OFF by default:
//   off      - no verdicts (asks stay open until a rule closes them; no customer-fix credits)
//   replay   - verdicts read from recorded files (deterministic; parity tests and audits)
//   llm      - an Anthropic-compatible Messages API; the key comes from an environment variable named in config
// Analysis stays synchronous and pure: `prepare()` (async) fetches missing verdicts before a sync, `verdict()` only
// reads what is known. Verdicts are cached in the server's database, so a restart never asks again.
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { log, errMsg } from '../log.ts';

export interface WaitJudgeInput { key: string; asker: string; to: string[]; posts: Array<{ author: string; body: string }> }
export interface WaitVerdict { done: boolean; summary?: string }
export interface FixJudgeInput { key: string; context: string; person: string | null; at: number }
export interface FixVerdict { yes: boolean; why?: string; person?: string | null; at?: number }
export interface Judge<I, V> { verdict(input: I): V; prepare(inputs: I[]): Promise<void> }
export interface JudgeSet {
  mode: 'off' | 'replay' | 'llm';
  waitDone: Judge<WaitJudgeInput, WaitVerdict>;
  customerFix: Judge<FixJudgeInput, FixVerdict> & { recorded(): Array<{ key: string; v: FixVerdict }> };
}
export interface JudgeOptions {
  mode?: 'off' | 'replay' | 'llm';
  /** replay: a JSON map {waitKey: "one-line summary" | "DONE"} */
  wait_done_file?: string;
  /** replay: a JSON map {"repo#n": {y: 0|1, why?, h?, t?}} */
  customer_fix_file?: string;
  /** llm: Messages API base URL (default https://api.anthropic.com) */
  base_url?: string;
  /** llm: environment variable holding the API key (never the key itself) */
  api_key_env?: string;
  fast_model?: string;
  strong_model?: string;
  /** Names the summaries should use (first names of the people asked). */
  names?: string[];
}
export interface VerdictCache { get(key: string): unknown; set(key: string, v: unknown): void }

const OFF: JudgeSet = {
  mode: 'off',
  waitDone: { verdict: () => ({ done: false }), prepare: async () => {} },
  customerFix: { verdict: () => ({ yes: false }), prepare: async () => {}, recorded: () => [] },
};

const readJson = (p: string): Record<string, unknown> => {
  try { return JSON.parse(readFileSync(p, 'utf8')) as Record<string, unknown>; } catch (e) { log.warn('judge file unreadable', { file: p, error: errMsg(e) }); return {}; }
};
const DONE = /\bDONE\b/;
const HINT = /\bcustomers?\b|\bprod(uction)?\b|\bincident\b|\boutage\b|\balerts?\b|\bURGENT\b|\bhit a user\b|\bpaged\b|\bP0\b|\bsev ?[01]\b|\bblocked (users|people)\b/i;
const DEV_ONLY = /\bmain\b|\bCI\b|\bred\b|\bPRs?\b|\bbuilds?\b|\brelease|\bdeploy|\bstaging\b|\btests?\b|\bpipeline/i;

export function makeJudges(opts: JudgeOptions | undefined, baseDir: string, cache: VerdictCache, now: () => number): JudgeSet {
  const mode = opts?.mode || 'off';
  if (mode === 'off') return OFF;
  if (mode === 'replay') {
    const wf = opts?.wait_done_file ? resolve(baseDir, opts.wait_done_file) : null;
    const ff = opts?.customer_fix_file ? resolve(baseDir, opts.customer_fix_file) : null;
    const waits = wf && existsSync(wf) ? readJson(wf) : {};
    const fixes = ff && existsSync(ff) ? readJson(ff) : {};
    return {
      mode,
      waitDone: {
        verdict: (i) => { const t = waits[i.key]; if (typeof t !== 'string') return { done: false }; return DONE.test(t) ? { done: true } : { done: false, summary: t }; },
        prepare: async () => {},
      },
      customerFix: {
        verdict: (i) => { const o = fixes[i.key] as Record<string, unknown> | undefined; return o && o.y ? { yes: true, why: String(o.why || ''), person: (o.h as string) ?? null, at: Number(o.t) || undefined } : { yes: false }; },
        prepare: async () => {},
        recorded: () => Object.entries(fixes).filter(([, o]) => (o as Record<string, unknown>)?.y).map(([key, o]) => {
          const r = o as Record<string, unknown>;
          return { key, v: { yes: true, why: String(r.why || ''), person: (r.h as string) ?? null, at: Number(r.t) || undefined } };
        }),
      },
    };
  }
  // llm
  const keyEnv = opts?.api_key_env || 'OFFICE_JUDGE_API_KEY';
  const base = (opts?.base_url || 'https://api.anthropic.com').replace(/\/+$/, '');
  const fast = opts?.fast_model || 'claude-haiku-4-5';
  const strong = opts?.strong_model || 'claude-sonnet-4-5';
  const names = (opts?.names || []).slice(0, 12);
  const call = async (model: string, prompt: string, maxTokens: number): Promise<Record<string, unknown>> => {
    const key = process.env[keyEnv];
    if (!key) throw new Error(`judge: environment variable ${keyEnv} is not set`);
    const res = await fetch(base + '/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'anthropic-version': '2023-06-01', 'x-api-key': key },
      body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new Error(`judge: HTTP ${res.status}`);
    const j = (await res.json()) as { content?: Array<{ text?: string }> };
    const txt = (j.content || []).map((c) => c.text || '').join('');
    return JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1)) as Record<string, unknown>;
  };
  const fixSeen = (): Array<{ key: string; v: FixVerdict }> => {
    const list = (cache.get('fix:index') as string[] | undefined) || [];
    return list.map((k) => ({ key: k, v: cache.get('fix:' + k) as FixVerdict })).filter((x) => x.v && x.v.yes);
  };
  return {
    mode,
    waitDone: {
      verdict: (i) => {
        const t = cache.get('wait:' + i.key);
        if (typeof t !== 'string') return { done: false };
        return DONE.test(t) ? { done: true } : { done: false, summary: t };
      },
      prepare: async (inputs) => {
        const need = inputs.filter((i) => typeof cache.get('wait:' + i.key) !== 'string').slice(0, 40);
        if (!need.length) return;
        const items = need.map((w, n) => {
          const ps = w.posts, tail = ps.slice(-2).filter((p) => p !== ps[0]);
          return `### ${n}\nAsker: ${w.asker}. Asked: ${w.to.join(', ') || 'anyone'}.\nFirst post: ${ps[0]?.body.slice(0, 1200) || ''}${tail.map((p) => `\nLater post by ${p.author}: ${p.body.slice(0, 500)}`).join('')}`;
        }).join('\n\n');
        const prompt = `Each item is a thread or a task on a team's board where someone is still waiting for someone (Asked: anyone means any teammate may take it). For each item write ONE short sentence (max 14 words) in plain English: what the asker needs, from whom. Name people, not their agents. Use first names${names.length ? ' (' + names.join(', ') + ')' : ''}.\nWrite exactly DONE only when a later post clearly shows the ask was answered or is no longer needed. A new post by the asker that adds a reminder or asks again is NOT done.\nReply with JSON only: {"0":"…","1":"…"}\n\n${items}`;
        try {
          const res = await call(fast, prompt, 80 * need.length + 400);
          need.forEach((w, n) => { if (res[n]) cache.set('wait:' + w.key, String(res[n]).trim()); });
        } catch (e) { log.warn('wait judge failed', { error: errMsg(e) }); }
      },
    },
    customerFix: {
      verdict: (i) => (cache.get('fix:' + i.key) as FixVerdict | undefined) || { yes: false },
      recorded: fixSeen,
      prepare: async (inputs) => {
        const index = new Set((cache.get('fix:index') as string[] | undefined) || []);
        const ask: FixJudgeInput[] = [];
        for (const x of inputs) {
          if (cache.get('fix:' + x.key)) continue;
          if (!HINT.test(x.context)) { cache.set('fix:' + x.key, { yes: false }); continue; }
          ask.push(x);
        }
        const batch = ask.slice(0, 12);
        if (!batch.length) return;
        const items = batch.map((x, n) => `### ${n} (${x.key})\n${x.context}`).join('\n\n');
        const p1 = `Each item is a merged pull request with the board posts about it. Decide if it FIXES a REAL problem of a REAL customer (a named customer or tenant, or real users in production who were blocked or hurt) or a REAL production alert or incident that fired. Answer NO for features, refactors, tests, CI, a broken main branch, blocked releases, staging or dev-only problems, internal tooling, hypothetical risks, and follow-ups that are not the fix itself. When unsure, NO.\nFor YES give "why": max 9 words, plain English, what was fixed for whom. Also give "ev": a short exact quote from the posts that shows the real impact.\nReply with JSON only: {"0":{"y":true,"why":"…","ev":"…"},"1":{"y":false}}\n\n${items}`;
        try {
          const r1 = await call(strong, p1, 120 * batch.length + 300);
          const yes: Array<{ x: FixJudgeInput; why: string }> = [];
          batch.forEach((x, n) => {
            const r = r1[n] as Record<string, unknown> | undefined;
            const ev = String(r?.ev || ''), why = String(r?.why || '');
            if (r && r.y && ev && x.context.includes(ev.slice(0, 40)) && HINT.test(ev) && !DEV_ONLY.test(why + ' ' + ev)) yes.push({ x, why });
            else cache.set('fix:' + x.key, { yes: false });
          });
          if (yes.length) {
            const p2 = `A first reviewer said each merged pull request below fixed a real problem for real customers or production users. Be skeptical. Answer real=true ONLY if the posts show that real customers, tenants or production users were actually hurt and this PR is the fix. Answer real=false if the people hurt were developers (broken main, CI, failing tests, blocked merges or releases), or the impact was only possible.\nReply with JSON only: {"0":{"real":true},"1":{"real":false}}\n\n` + yes.map((o, n) => `### ${n} (${o.x.key}) first reviewer: "${o.why}"\n${o.x.context}`).join('\n\n');
            const r2 = await call(strong, p2, 60 * yes.length + 200);
            yes.forEach((o, n) => {
              const v = r2[n] as Record<string, unknown> | undefined;
              if (v && v.real === true) { cache.set('fix:' + o.x.key, { yes: true, why: o.why.slice(0, 80), person: o.x.person, at: o.x.at }); index.add(o.x.key); }
              else cache.set('fix:' + o.x.key, { yes: false });
            });
            cache.set('fix:index', [...index]);
          }
        } catch (e) { log.warn('customer-fix judge failed', { error: errMsg(e) }); }
        void now;
      },
    },
  };
}
