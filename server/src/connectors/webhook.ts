// webhook and rest connectors: tools that already speak normalized events (schema/event.schema.json).
//   webhook - the tool POSTs to /v0/hooks/<source id> with three headers (spec/docs/transport.md, "Webhooks"):
//             X-Office-Delivery (a unique id), X-Office-Timestamp (Unix seconds) and X-Office-Signature:
//             sha256=<hex HMAC-SHA256 of "<delivery>.<timestamp>.<raw body>" with the secret from the environment
//             variable named in secret_env>. Deliveries more than 5 minutes from the server's clock are refused, and
//             a delivery id is taken once (the HTTP route remembers ids for that window in the store).
//   rest    - the server polls a URL (GET url?since=<cursor>) that returns the same document plus a cursor.
// Recorded mode (both) reads a fixture file with the same document.
import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { registerConnector, type Connector, type ConnectorContext, type FetchResult, type SyncOutput, type WaitInput } from './types.ts';
import type { NormalizedEvent } from '../types.ts';
import { schemaErrors } from '../config.ts';

interface Batch {
  events?: NormalizedEvent[];
  waits?: { open?: Array<Omit<WaitInput, 'since' | 'follow_ups'> & { since: string; follow_ups?: Array<{ at: string; text: string }> }>; close?: Array<{ id: string; at?: string; why?: string }> };
  presence?: Array<{ identity: string; last_seen?: string; last_active?: string; task?: { title: string; until?: string; scope?: string } }>;
  cursor?: string;
}
/** Webhook and rest output: waits are deltas (open these, close those), not the full list. */
export interface PushOutput extends SyncOutput { open?: WaitInput[]; close?: Array<{ id: string; why: string; at: number }> }

export function validateBatch(doc: unknown): string[] { return schemaErrors('event', doc); }
export function toBatch(doc: unknown): Batch { return doc && typeof doc === 'object' && 'kind' in (doc as object) ? { events: [doc as NormalizedEvent] } : (doc as Batch); }
export function batchOutput(b: Batch, now: number): PushOutput {
  return {
    events: (b.events || []).map((e) => ({ ...e, at: new Date(Date.parse(e.at)).toISOString().replace(/\.\d{3}Z$/, 'Z') })),
    open: (b.waits?.open || []).map((w) => ({
      ...w, since: Date.parse(w.since), reply_to: null,
      follow_ups: w.follow_ups?.map((f) => ({ at: Date.parse(f.at), text: f.text })),
    })),
    close: (b.waits?.close || []).map((c) => ({ id: c.id, why: c.why || 'closed', at: c.at ? Date.parse(c.at) : now })),
    presence: (b.presence || []).map((p) => ({
      identity: p.identity, lastSeen: p.last_seen ? Date.parse(p.last_seen) : undefined, lastActive: p.last_active ? Date.parse(p.last_active) : undefined,
      task: p.task ? { title: p.task.title, until: p.task.until ? Date.parse(p.task.until) : undefined, scope: p.task.scope } : undefined,
    })),
  };
}

/** A delivery more than this many seconds from the server's clock is refused; its id is remembered until then. */
export const WEBHOOK_WINDOW_S = 300;
const DELIVERY_ID = /^[A-Za-z0-9._:-]{1,128}$/;
const UNIX_SECONDS = /^\d{1,12}$/;

/** The three signing headers of a delivery, as received. */
export interface DeliveryHeaders { delivery?: string; timestamp?: string; signature?: string }

/** What is signed: "<delivery id>.<timestamp>.<raw body>". */
function signedText(delivery: string, timestamp: string, raw: Buffer | string): Buffer {
  return Buffer.concat([Buffer.from(`${delivery}.${timestamp}.`), Buffer.isBuffer(raw) ? raw : Buffer.from(raw)]);
}
/** sha256=<hex> over the signed text; constant-time compare. */
export function signatureOk(secret: string, raw: Buffer, h: DeliveryHeaders): boolean {
  if (!h.delivery || !h.timestamp || !h.signature || !/^sha256=[0-9a-f]{64}$/i.test(h.signature)) return false;
  const want = createHmac('sha256', secret).update(signedText(h.delivery, h.timestamp, raw)).digest();
  const got = Buffer.from(h.signature.slice(7), 'hex');
  return got.length === want.length && timingSafeEqual(got, want);
}
/** The headers a sender puts on a delivery (the demo seeder, tests). A retry keeps its delivery id. */
export function signedHeaders(secret: string, raw: string | Buffer, opts: { delivery?: string; timestamp?: number } = {}): Record<string, string> {
  const delivery = opts.delivery ?? randomUUID();
  const timestamp = String(opts.timestamp ?? Math.floor(Date.now() / 1000));
  const signature = 'sha256=' + createHmac('sha256', secret).update(signedText(delivery, timestamp, raw)).digest('hex');
  return { 'x-office-delivery': delivery, 'x-office-timestamp': timestamp, 'x-office-signature': signature };
}

export class WebhookConnector implements Connector {
  readonly id: string;
  readonly type = 'webhook';
  readonly push = true;
  private ctx: ConnectorContext;
  constructor(ctx: ConnectorContext) { this.ctx = ctx; this.id = ctx.source.id; }
  async fetchSince(cursor: string | null): Promise<FetchResult> {
    if (this.ctx.source.mode === 'recorded' && this.ctx.source.fixture && !cursor) {
      const doc = JSON.parse(readFileSync(resolve(this.ctx.config.dir, this.ctx.source.fixture), 'utf8'));
      return { items: [doc], cursor: 'recorded' };
    }
    return { items: [], cursor };
  }
  normalize(): NormalizedEvent[] { return []; }
  /** Checks the signature, the time window and the document. `until` is when the delivery id may be forgotten. */
  receive(raw: Buffer, h: DeliveryHeaders): { ok: true; output: PushOutput; delivery: string; until: number } | { ok: false; status: number; error: string } {
    const secret = this.ctx.secret();
    if (!secret) return { ok: false, status: 503, error: 'this webhook has no secret configured' };
    if (!h.delivery || !DELIVERY_ID.test(h.delivery)) return { ok: false, status: 401, error: 'missing or bad X-Office-Delivery' };
    if (!h.timestamp || !UNIX_SECONDS.test(h.timestamp)) return { ok: false, status: 401, error: 'missing or bad X-Office-Timestamp' };
    if (!signatureOk(secret, raw, h)) return { ok: false, status: 401, error: 'bad signature' };
    const at = Number(h.timestamp) * 1000;
    if (Math.abs(this.ctx.now() - at) > WEBHOOK_WINDOW_S * 1000) return { ok: false, status: 401, error: 'the timestamp is more than 5 minutes from the server clock' };
    let doc: unknown;
    try { doc = JSON.parse(raw.toString('utf8')); } catch { return { ok: false, status: 400, error: 'body is not JSON' }; }
    const errs = validateBatch(doc);
    if (errs.length) return { ok: false, status: 400, error: 'not a valid event document: ' + errs.slice(0, 3).join('; ') };
    return { ok: true, output: batchOutput(toBatch(doc), this.ctx.now()), delivery: h.delivery, until: at + WEBHOOK_WINDOW_S * 1000 };
  }
}

class RestConnector implements Connector {
  readonly id: string;
  readonly type = 'rest';
  private ctx: ConnectorContext;
  private pending: PushOutput | null = null;
  constructor(ctx: ConnectorContext) {
    this.ctx = ctx; this.id = ctx.source.id;
    if (ctx.source.mode !== 'recorded' && !ctx.source.url) throw new Error(`source ${this.id}: rest needs url`);
  }
  async fetchSince(cursor: string | null): Promise<FetchResult> {
    let doc: unknown;
    if (this.ctx.source.mode === 'recorded') {
      if (cursor) return { items: [], cursor };
      doc = JSON.parse(readFileSync(resolve(this.ctx.config.dir, this.ctx.source.fixture || ''), 'utf8'));
    } else {
      const u = new URL(this.ctx.source.url!);
      if (cursor) u.searchParams.set('since', cursor);
      const token = this.ctx.token();
      const res = await fetch(u, { headers: { accept: 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`GET ${u.origin}${u.pathname}: HTTP ${res.status}`);
      doc = await res.json();
    }
    const errs = validateBatch(doc);
    if (errs.length) throw new Error('rest source returned an invalid document: ' + errs.slice(0, 3).join('; '));
    const b = toBatch(doc);
    this.pending = batchOutput(b, this.ctx.now());
    return { items: b.events || [], cursor: b.cursor ?? (this.ctx.source.mode === 'recorded' ? 'recorded' : cursor) };
  }
  normalize(item: unknown): NormalizedEvent[] { return [item as NormalizedEvent]; }
  analyze(): SyncOutput {
    const p = this.pending || { events: [] };
    this.pending = null;
    return p;
  }
}

// both can say who was seen (presence, last_seen): whether a tool does so is not known before its first document
registerConnector('webhook', (ctx) => new WebhookConnector(ctx), { saysWhoWasSeen: true });
registerConnector('rest', (ctx) => new RestConnector(ctx), { saysWhoWasSeen: true });
