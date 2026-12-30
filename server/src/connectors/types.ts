// The connector plugin interface. A connector reads one tool (GitHub, a board hub, a webhook, any REST endpoint)
// and turns what it reads into normalized events. Identities in events are "<namespace>:<value>" strings; the
// office maps them to people with the identity map. Connectors never score: the rules engine does.
import type { NormalizedEvent, Privacy, Subject } from '../types.ts';
import type { OfficeConfig, SourceConfig } from '../config.ts';
import type { Store } from '../store.ts';
import type { VerdictCache } from './judges.ts';

export interface FetchResult<T = unknown> {
  items: T[];
  /** Opaque position to pass to the next fetchSince call. */
  cursor: string | null;
}

/** An open ask a connector sees right now (from waits on to). Times are ms. */
export interface WaitInput {
  id: string;
  from: string;
  to: string[];
  since: number;
  kind?: 'question' | 'review' | 'request' | 'problem' | 'task' | 'update' | 'other';
  subject?: Subject;
  text?: string;
  full_text?: string;
  summary?: string;
  refs?: string[];
  scope?: string;
  /** The wait is shown and kept but costs nothing (e.g. outside the counted seats). */
  exempt?: string | null;
  /** Where a reply goes (thread id in the source). */
  reply_to?: string | null;
  /** What the asker added later in the same thread, oldest first (the opened ask shows them). */
  follow_ups?: Array<{ at: number; text: string }>;
  /** Where refs go, such as a pull request's page. */
  links?: Array<{ ref: string; url: string }>;
  data?: Record<string, unknown>;
}
export interface PresenceInput { identity: string; lastSeen?: number; lastActive?: number; task?: { title: string; until?: number; scope?: string } }
export interface ScopeInfo {
  id: string; privacy: Privacy; readers?: string[]; title?: string;
  /** Anybody with an account may act here, also when nobody in the office knows them (a public repository): outside.ts. */
  open?: boolean;
}

/** What one sync of a source produced. */
export interface SyncOutput {
  events: NormalizedEvent[];
  /** The complete list of open waits this source sees now. Waits of this source missing from the list are closed. */
  waits?: WaitInput[];
  /** `waits` are complete for this subject only (its ref: one pull request): the source's other open waits stay. Their
   *  ids begin with the ref and an @. */
  waits_of?: string;
  /** Why waits closed and when (missing entries close "now" with reason "gone"). */
  closed?: Array<{ id: string; why: string; at: number }>;
  presence?: PresenceInput[];
  /** Access facts read from the source (board membership, repo visibility). Config always wins over these. */
  scopes?: ScopeInfo[];
  /** Task queue counts for the team section. */
  queue?: { open: number; assigned: number; done: number; done_today: number; done_week: number } | null;
  /** Numbers for the admin page. */
  stats?: Record<string, number | string>;
}

export interface ReplyAction { wait: { id: string; reply_to?: string | null; scope?: string | null }; text: string; person: string; personName: string }
export interface WriteResult { ok: boolean; error?: string; ref?: string }

export interface ConnectorContext {
  source: SourceConfig;
  config: OfficeConfig;
  store: Store;
  now(): number;
  /** Reads the source's token from the environment variable named in config (never logged). */
  token(): string | null;
  /** The source's token when it may have to be fetched or renewed first (a GitHub App's installation token). */
  freshToken?(): Promise<string | null>;
  /** GitHub refused a token from freshToken (401): the next freshToken gets a new one. */
  tokenRefused?(token: string): void;
  secret(): string | null;
  cache: VerdictCache;
}

export interface Connector {
  readonly id: string;
  readonly type: string;
  /** Webhook-style connectors receive items over HTTP instead of polling. */
  readonly push?: boolean;
  /** This source reports the full list of its open waits on every sync. */
  readonly ownsWaits?: boolean;
  /** Pulls items changed since the cursor. */
  fetchSince(cursor: string | null): Promise<FetchResult>;
  /** One item to events (stateless connectors). */
  normalize(item: unknown): NormalizedEvent[];
  /** Connectors whose output depends on many items at once (waits, fast answers) analyze their window after a fetch. */
  analyze?(now: number): Promise<SyncOutput> | SyncOutput;
  /** Writes a reply back into the source (e.g. a thread reply). */
  write?(action: ReplyAction): Promise<WriteResult>;
  close?(): void;
}

export type ConnectorFactory = (ctx: ConnectorContext) => Connector;
/** What the rest of the server needs to know about a connector type before any source of it exists. */
export interface ConnectorTraits {
  /** Identity namespaces of this connector where an agent's handle is "<owner>/<agent>": an unmapped agent then
   * counts as its owner (the owner's handle in the same namespace). */
  agentHandleNamespaces?: string[];
  /** Its presence says when people were last seen (lastSeen), not only what they did: a chat, the tool a board is on.
   * An office with such a source takes who is awake from it; in one without, an open app counts (here.ts). */
  saysWhoWasSeen?: boolean;
}
const registry = new Map<string, { make: ConnectorFactory; traits: ConnectorTraits }>();
const handleNamespaces = new Set<string>();
/** Called by each connector module when it loads (built-in modules from office.ts, plugin folders from plugins.ts). */
export function registerConnector(type: string, f: ConnectorFactory, traits: ConnectorTraits = {}): void {
  registry.set(type, { make: f, traits });
  for (const ns of traits.agentHandleNamespaces || []) handleNamespaces.add(ns);
}
export function connectorTypes(): string[] { return [...registry.keys()]; }
/** Namespaces where "<owner>/<agent>" handles fall back to the owner (see ConnectorTraits). */
export function agentHandleNamespaces(): ReadonlySet<string> { return handleNamespaces; }
/** Whether the sources of a type say who was seen (see ConnectorTraits); false for a type that is not here. */
export function saysWhoWasSeen(type: string): boolean { return registry.get(type)?.traits.saysWhoWasSeen === true; }
export function makeConnector(ctx: ConnectorContext): Connector {
  const c = registry.get(ctx.source.type);
  if (!c) throw new Error(`unknown connector type ${ctx.source.type} (known: ${connectorTypes().join(', ')})`);
  return c.make(ctx);
}

/** A source option with a default. */
export function opt<T>(ctx: ConnectorContext, key: string, d: T): T {
  const v = ctx.source.options?.[key];
  return v === undefined ? d : (v as T);
}
