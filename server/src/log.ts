// One-line JSON logs on stderr. Logs name ids and counts, never tokens, feed bodies or action texts (spec/docs/privacy.md).

type Level = 'debug' | 'info' | 'warn' | 'error';
const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
let threshold: number = ORDER[(process.env.OFFICE_LOG_LEVEL as Level) || 'info'] ?? ORDER.info;
let sink: ((line: string) => void) | null = null;

const SECRETISH = /(token|secret|password|authorization|cookie|signature)/i;
function scrub(v: unknown, depth = 0): unknown {
  if (depth > 4 || v == null) return v;
  if (typeof v === 'string') return v.length > 300 ? v.slice(0, 300) + '…' : v;
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => scrub(x, depth + 1));
  if (typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) o[k] = SECRETISH.test(k) ? '[redacted]' : scrub(x, depth + 1);
    return o;
  }
  return v;
}

function write(level: Level, msg: string, fields?: Record<string, unknown>): void {
  if (ORDER[level] < threshold) return;
  const line = JSON.stringify({ t: new Date().toISOString(), level, msg, ...(fields ? (scrub(fields) as object) : {}) });
  if (sink) sink(line); else process.stderr.write(line + '\n');
}

export const log = {
  debug: (msg: string, f?: Record<string, unknown>) => write('debug', msg, f),
  info: (msg: string, f?: Record<string, unknown>) => write('info', msg, f),
  warn: (msg: string, f?: Record<string, unknown>) => write('warn', msg, f),
  error: (msg: string, f?: Record<string, unknown>) => write('error', msg, f),
  setLevel(l: Level) { threshold = ORDER[l]; },
  /** Tests capture log lines here (to check that no token is ever logged). */
  setSink(fn: ((line: string) => void) | null) { sink = fn; },
};
export const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e)).split('\n')[0].slice(0, 300);

/** At most one log line per `everyMs` for a line that anyone can cause (one bad request each): the next line that is
 * written says how many were held back. */
export class LogThrottle {
  private everyMs: number;
  private now: () => number;
  private at = -Infinity;
  private held = 0;
  constructor(everyMs: number, now: () => number = Date.now) { this.everyMs = everyMs; this.now = now; }
  /** The fields to add to a line written now ({} or { held_back }), or null: hold this one back. */
  take(): { held_back?: number } | null {
    const t = this.now();
    if (t - this.at < this.everyMs) { this.held++; return null; }
    this.at = t;
    const held = this.held;
    this.held = 0;
    return held ? { held_back: held } : {};
  }
}

/** The network error under a failed fetch (Node's fetch says only "fetch failed"; the reason is in its cause). */
export function netCode(e: unknown): string {
  const x = e as { name?: string; code?: string; cause?: { code?: string; cause?: { code?: string } } } | null;
  if (x?.name === 'TimeoutError' || x?.name === 'AbortError') return 'TIMEOUT';
  return String(x?.cause?.code || x?.cause?.cause?.code || x?.code || '');
}

/** What went wrong, in plain words: a call that got no answer says why (the name, the connection, the certificate, the
 *  time); anything else gives its own message. `host`: what was called, as people know it ("GitHub", an address). */
export function plainError(e: unknown, host = 'the other server'): string {
  const c = netCode(e);
  if (c === 'TIMEOUT' || c === 'ETIMEDOUT' || (c.startsWith('UND_ERR_') && c.endsWith('TIMEOUT'))) return `${host} did not answer in time. Try again in a minute.`;
  if (c === 'ENOTFOUND' || c === 'EAI_AGAIN' || c === 'EAI_NONAME') return `This server could not look up ${host} (no answer from DNS). Check that it can reach the internet.`;
  if (['ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH', 'ENETUNREACH', 'EPIPE', 'UND_ERR_SOCKET'].includes(c)) return `This server could not connect to ${host}. Check that it can make outgoing HTTPS connections (a firewall may stop them).`;
  if (/CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO_VERIFY/i.test(c)) return `This server did not trust the HTTPS certificate of ${host} (${c}). A proxy that reads HTTPS traffic on the way can cause this.`;
  return errMsg(e);
}
