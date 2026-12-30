// The world table (spec/docs/velocity.md): how fast other offices ship. The hub that hosts offices makes it; an office that
// has its address (office.links.world) fetches it and passes it on at GET /v0/world-table, because a page only talks to its
// own office. Kept for ten minutes, so a full office asks once. Only the fields below are passed on, whatever comes.
import type { Office } from './office.ts';
import { iso } from './time.ts';
import { log, errMsg } from './log.ts';
import { oneLineName } from './one-line.ts';

const KEEP_MS = 10 * 60_000, FAILED_MS = 60_000, WAIT_MS = 5_000, MOST_BYTES = 200_000, MOST = 200;
export interface WorldOffice { name: string; floors: number; people: number; velocity: number; before: number }
/** waits: this office wants to be in it, and whoever looks after the table has not had a look yet. */
export interface WorldDoc { at: string; offices: WorldOffice[]; waits?: true }

const num = (v: unknown, most: number, digits = 0): number => { const n = typeof v === 'number' && Number.isFinite(v) ? v : 0, k = 10 ** digits; return Math.round(Math.min(most, Math.max(0, n)) * k) / k; };
/** The table with nothing in it but what we know: a name on one line, and four numbers. The fastest office first. */
export function worldDoc(v: unknown, now: number): WorldDoc | null {
  const d = v as { at?: unknown; offices?: unknown; waits?: unknown } | null;
  if (!d || typeof d !== 'object' || !Array.isArray(d.offices)) return null;
  const offices = d.offices.slice(0, MOST).flatMap((x): WorldOffice[] => {
    const name = oneLineName(x?.name, 80);
    return name ? [{ name, floors: Math.max(1, num(x.floors, 999)), people: num(x.people, 1e6), velocity: num(x.velocity, 1e5, 1), before: num(x.before, 1e5, 1) }] : [];
  }).sort((a, b) => b.velocity - a.velocity);
  const at = typeof d.at === 'string' ? Date.parse(d.at) : NaN;
  return { at: iso(Number.isFinite(at) ? at : now), offices, ...(d.waits === true ? { waits: true as const } : {}) };
}

export class WorldTable {
  private readonly o: Office;
  private last: { until: number; url: string; doc: WorldDoc | null } | null = null;
  private asking: Promise<WorldDoc | null> | null = null;
  constructor(office: Office) { this.o = office; }

  /** The address the config names: http or https, else none. A club and a classroom are in no table, and look at none. */
  url(): string | null {
    const u = this.o.cfg.world.theme === 'office' ? this.o.cfg.office.links?.world : undefined;
    try { return u && /^https?:$/.test(new URL(u).protocol) ? u : null; } catch { return null; }
  }
  /** The table, or null when the hub does not answer (the one from before stays for as long as it does not). */
  async read(): Promise<WorldDoc | null> {
    const url = this.url(), now = this.o.now();
    if (!url) return null;
    if (this.last && this.last.url === url && now < this.last.until) return this.last.doc;
    return (this.asking ??= this.ask(url).finally(() => { this.asking = null; }));
  }
  private async ask(url: string): Promise<WorldDoc | null> {
    let doc: WorldDoc | null = null;
    try {
      // ('error' would say it shorter, but a runtime of Workers refuses that word; a redirect is no 200, so it is no table)
      const res = await this.o.runtime.fetchHub(url, { headers: { accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(WAIT_MS) });
      if (!res.ok || !res.body) throw new Error(`the hub answered ${res.status}`);
      doc = worldDoc(JSON.parse(await limited(res.body, MOST_BYTES)), this.o.now());
      if (!doc) throw new Error('the hub did not send a table');
    } catch (e) { log.warn('the world table did not come', { error: errMsg(e) }); }
    const old = this.last?.url === url ? this.last.doc : null;
    this.last = { url, until: this.o.now() + (doc ? KEEP_MS : FAILED_MS), doc: doc ?? old };
    return this.last.doc;
  }
}
/** A body as text, not more than `most` bytes of it. */
async function limited(body: ReadableStream<Uint8Array>, most: number): Promise<string> {
  const reader = body.getReader(), out = new TextDecoder();
  let n = 0, text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + out.decode();
    n += value.length;
    if (n > most) { void reader.cancel().catch(() => {}); throw new Error('too long'); }
    text += out.decode(value, { stream: true });
  }
}
