// The proof checker (spec/docs/board.md, The checker): an AI service at OFFICE_AI_URL reads a proof photo and says
// what it shows. The server sends one photo at a time; any failure (no answer in 70 seconds, another status, a body
// of another shape or over 64 KB) holds the proof for a person. The token goes in the request only, and errors name
// no address: neither reaches a log. The Game Master's texts (src/gm/) ask the same service through askAi.
import { isDate, isKind } from './sport.ts';
import { log } from '../log.ts';
import { deadline } from '../web.ts';

export interface CheckRequest {
  world: { id: string; theme: string; timezone: string; today: string };
  claim: { proof: string; date: string; minutes: number; kind: string; text: string };
  image: { type: string; width: number; height: number; taken_at: string | null; data: string };
}
/** A check's answer. `manager`: the world's manager's token id, kept with its answer (proofs.ts, answerFrom): the
 *  proof says "Checked by" the manager only when it is the manager's own answer. */
export interface CheckAnswer { minutes: number | null; date: string | null; confidence: number; reasons: string[]; kind?: string; manager?: string }
/** The checker's answer as the server takes it: the answer, and `instructions`, true when the checker says the photo or
 *  the note tries to give it instructions (left out: false). Then the proof waits for people (proofs.ts, check). */
export interface CheckReply { answer: CheckAnswer; instructions: boolean }
/** Where the AI service is (url, token), and how a request reaches it: `fetch` when none is given (a runtime that calls
 *  the service through its hub gives its own: runtime.ts, Runtime.ai). */
export interface CheckerConfig { url: string; token: string; fetch?: (url: string, init: RequestInit) => Promise<Response> }

/** A check may think a while (and try again once): the server waits this long for its answer. */
export const CHECK_TIMEOUT_MS = 70_000;
/** The most an answer may hold. */
export const ANSWER_BYTES = 64 * 1024;
/** The confidence a check needs to count a proof by itself. */
export const SURE = 0.8;

let warned = false;
/** Where the checker is (OFFICE_AI_URL, OFFICE_AI_TOKEN), or null: then every proof waits for a person. An address
 *  with a name or a password in it is not used (the token goes in OFFICE_AI_TOKEN). */
export function checkerConfig(env: NodeJS.ProcessEnv = process.env): CheckerConfig | null {
  const url = (env.OFFICE_AI_URL || '').trim().replace(/\/+$/, '');
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password) {
      if (!warned) { warned = true; log.warn('OFFICE_AI_URL has a name or a password in it, so the photo check is off: put the token in OFFICE_AI_TOKEN'); }
      return null;
    }
  } catch { return null; }
  return { url, token: (env.OFFICE_AI_TOKEN || '').trim() };
}

/** The checker's answer in the spec's shape, or null when it is not (`instructions` another value than true or false
 *  too). */
export function parseAnswer(v: unknown): CheckReply | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const a = v as Record<string, unknown>;
  const minutes = a.minutes === null || a.minutes === undefined ? null : a.minutes;
  if (minutes !== null && !(typeof minutes === 'number' && Number.isInteger(minutes) && minutes >= 0 && minutes <= 1440)) return null;
  const date = a.date === null || a.date === undefined ? null : a.date;
  if (date !== null && !isDate(date)) return null;
  if (typeof a.confidence !== 'number' || !(a.confidence >= 0 && a.confidence <= 1)) return null;
  if (!Array.isArray(a.reasons) || a.reasons.some((r) => typeof r !== 'string')) return null;
  const reasons = (a.reasons as string[]).map((r) => r.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 300)).filter(Boolean).slice(0, 5);
  // the activity it read shows to everyone who sees the proof: only one of the world's kinds, never another word (a
  // tricked checker could write one such as "visit_evil_com")
  const kind = isKind(a.kind) ? a.kind : undefined;
  if (a.instructions !== undefined && typeof a.instructions !== 'boolean') return null;
  return { answer: { minutes: minutes as number | null, date: date as string | null, confidence: a.confidence, reasons, ...(kind ? { kind } : {}) }, instructions: a.instructions === true };
}

/** Asks the checker about one photo. Throws when it does not answer in the spec's shape; the error's words name no
 *  address and no token. */
export async function askChecker(cfg: CheckerConfig, req: CheckRequest, timeoutMs = CHECK_TIMEOUT_MS): Promise<CheckReply> {
  const a = parseAnswer(await askAi(cfg, '/v1/proof-check', req, timeoutMs));
  if (!a) throw new Error('the checker answered another shape');
  return a;
}

/** Sends one request to the AI service (`path` under OFFICE_AI_URL) and reads its JSON answer, up to ANSWER_BYTES.
 *  Throws when it does not answer 200 with JSON in time; the error's words name `who`, never the address or the
 *  token. */
export async function askAi(cfg: CheckerConfig, path: string, req: unknown, timeoutMs: number, who = 'the checker'): Promise<unknown> {
  // the limit's timer goes with the answer (deadline): a call never holds its host for the whole limit
  const limit = deadline(timeoutMs);
  try { return await askWithin(cfg, path, req, limit.signal, who); } finally { limit.done(); }
}
async function askWithin(cfg: CheckerConfig, path: string, req: unknown, signal: AbortSignal, who: string): Promise<unknown> {
  const late = (e: unknown): boolean => e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
  let res: Response;
  try {
    res = await (cfg.fetch ?? fetch)(`${cfg.url}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', ...(cfg.token ? { authorization: `Bearer ${cfg.token}` } : {}) },
      body: JSON.stringify(req),
      signal,
      redirect: 'manual', // (never followed: it is no 200. A runtime of Workers refuses the word 'error')
    });
  } catch (e) { throw new Error(late(e) ? `${who} did not answer in time` : `${who} could not be reached`); }
  if (res.status !== 200) { await res.body?.cancel().catch(() => {}); throw new Error(`${who} answered HTTP ${res.status}`); }
  // the answer, read up to ANSWER_BYTES
  const parts: Uint8Array[] = [];
  let n = 0;
  try {
    if (Number(res.headers.get('content-length')) > ANSWER_BYTES) throw new RangeError();
    const reader = res.body?.getReader();
    for (;;) {
      const r = reader ? await reader.read() : { done: true as const, value: undefined };
      if (r.done) break;
      n += r.value.length;
      if (n > ANSWER_BYTES) { await reader!.cancel().catch(() => {}); throw new RangeError(); }
      parts.push(r.value);
    }
  } catch (e) {
    if (e instanceof RangeError) { await res.body?.cancel().catch(() => {}); throw new Error(`${who} answered too much`); }
    throw new Error(late(e) ? `${who} did not answer in time` : `${who}'s answer broke off`);
  }
  const text = Buffer.concat(parts).toString('utf8');
  try { return JSON.parse(text); } catch { throw new Error(`${who} did not answer JSON`); }
}

/** Whether a check is sure of a claim: confident, it read at least the claim less 10 % (or less 5 minutes, whichever
 *  is more), and the date it read (if any) is the claim's. Then the minutes that count: the smaller of the two. */
export function sureMinutes(a: CheckAnswer, claim: { minutes: number; date: string }): number | null {
  if (a.confidence < SURE || a.minutes === null) return null;
  if (a.minutes < claim.minutes - Math.max(claim.minutes * 0.1, 5)) return null;
  if (a.date !== null && a.date !== claim.date) return null;
  return Math.min(claim.minutes, a.minutes);
}
