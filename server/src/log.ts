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
