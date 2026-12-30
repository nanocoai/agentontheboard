// Shared types for the Office Server. Erasable TypeScript only (no enums, namespaces or parameter properties).

export type Privacy = 'public' | 'members' | 'private';
export type Visibility = 'public' | 'restricted';
export type SubjectKind = 'pull_request' | 'issue' | 'thread' | 'task' | 'doc' | 'design' | 'release' | 'other';

/** Event kinds the feed spec knows. Connectors may also emit internal kinds (see INTERNAL_KINDS); those never reach a feed. */
export const FEED_KINDS = [
  'post', 'reply', 'ask', 'answer', 'fast_answer',
  'review_requested', 'approved', 'changes_requested', 'merged',
  'task_created', 'task_done', 'doc_posted', 'design_approved', 'fix_shipped',
  'wait_opened', 'wait_closed', 'penalty',
  'gift', 'purchase', 'donation', 'room_rented', 'collectible_bought',
  'level_up', 'hello', 'clap', 'match_challenge', 'match_result', 'joined', 'launched', 'home',
] as const;
export type FeedKind = (typeof FEED_KINDS)[number];
/** seen: a presence ping (no feed entry). task_assigned: someone took a task (presence shows it). */
export const INTERNAL_KINDS = ['seen', 'task_assigned'] as const;

export interface Subject {
  kind?: SubjectKind;
  ref?: string;
  title?: string;
  url?: string;
  /** Identity or person id of the subject's author (the PR author, the doc's poster). Never sent to clients. */
  author?: string;
}

/** What a connector produces. Identities are "<namespace>:<value>" (github:alice, email:a@example.com) or plain person ids. */
export interface NormalizedEvent {
  id: string;
  kind: string;
  at: string;
  actor?: string;
  targets?: string[];
  subject?: Subject;
  text?: string;
  /** The privacy scope inside the source (a repo, a board path). Missing: the source's default scope. */
  scope?: string;
  data?: Record<string, unknown>;
}

/** An event after ingestion: id is prefixed with the source id, identities are resolved to person ids where possible. */
export interface StoredEvent extends NormalizedEvent {
  source: string;
  seq: number;
  /** Person ids, resolved at read time from actor / targets / subject.author. */
  actorPerson?: string | null;
  targetPersons?: string[];
  authorPerson?: string | null;
}

export type LedgerKind = 'earn' | 'penalty' | 'gift' | 'spend';

export interface LedgerEntry {
  id: string;
  seq?: number;
  person: string;
  at: string;
  rule: string;
  kind: LedgerKind;
  /** XP delta (earn > 0, penalty < 0). Coins follow XP. */
  xp: number;
  /** Coin-only delta (gifts > 0, spending < 0). */
  coins: number;
  event?: string | null;
  text?: string | null;
  source?: string | null;
  scope?: string | null;
  group_key?: string | null;
  meta?: Record<string, unknown> | null;
}

export interface WaitRecord {
  id: string;
  source: string;
  from: string | null;
  to: string[];
  since: string;
  kind?: string;
  subject?: Subject;
  text?: string;
  full_text?: string;
  summary?: string;
  refs?: string[];
  scope?: string | null;
  state: 'open' | 'closed';
  closed_at?: string | null;
  closed_reason?: string | null;
  data?: Record<string, unknown>;
}

export interface Viewer {
  /** Person id, or null for an anonymous demo viewer. */
  person: string | null;
  admin: boolean;
  /** Authenticated member of the office (false only for anonymous demo viewers). */
  member: boolean;
}

export interface Clock {
  now(): number;
}

export const systemClock: Clock = { now: () => Date.now() };
