// The office: config + store + identity map + rules engine + connectors, and the loop that keeps them in step.
// Sources are synced on their poll interval (or pushed by webhooks); every sync stores events, pays rules, keeps the
// list of open waits and presence, and tells listeners (the live socket) which feed sections changed.
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { loadConfig, scopesOf, configFiles, gameName, hasPullRequests, type ConfigSource, type OfficeConfig, type Overrides, type SourceConfig } from './config.ts';
import { SECTIONS, Store, type Section } from './store.ts';
import { openNodeSqlite } from './db/node-sqlite.ts';
import { IdentityMap } from './identity.ts';
import { OutsideDoor, told } from './outside.ts';
import { RulesEngine } from './rules/engine.ts';
import { deriveBalance, type Balance } from './rules/balances.ts';
import { deleteMarks } from './activity/deleted.ts';
import { notPaidLines, type NotPaidLine } from './rules/not-paid.ts';
import { makeConnector, type Connector, type SyncOutput, type WaitInput, type ScopeInfo, type PresenceInput } from './connectors/types.ts';
import type { PushOutput } from './connectors/webhook.ts';
import { FEED_KINDS, INTERNAL_KINDS, systemClock, type Clock, type NormalizedEvent, type Privacy, type StoredEvent, type Viewer, type WaitRecord } from './types.ts';
import { DAY, HOUR, MINUTE, iso, ms, clockCrossing, clockMs, nextMidnight, localDate } from './time.ts';
import { log, errMsg, plainError } from './log.ts';
import { FileSecrets, type SecretStore } from './secrets.ts';
import { GithubApp, DEFAULT_CASTS, personId, type AppRecord, type GhUser } from './github-app.ts';
import { WorldFullError } from './auth.ts';
import { Issuer } from './oauth.ts';
import { Activity } from './activity/activity.ts';
import { GameMaster } from './gm/game-master.ts';
import { Manager } from './manager/manager.ts';
import { MemberChanges } from './member-changes.ts';
import { Here } from './here.ts';
import type { CourtDoc } from './court.ts';
import { allowedName } from './gm/names.ts';
import { nameIn, oneLineName } from './one-line.ts';
import { PageSignIn } from './rp.ts';
import './connectors/github.ts';
import './connectors/webhook.ts';
import { keptHookSecret } from './connectors/github-hook.ts';
import './connectors/plugins.ts';
import './board/connector.ts';
import { WorldMatches } from './matches/world.ts';
import { Flight } from './flight.ts';
import { Pings } from './pings.ts';
import { ClassTasks } from './class-tasks.ts';
import { Homes } from './homes.ts';
import { Looks } from './looks/looks.ts';
import { takenIds } from './board/agent-ids.ts';
import { bringBack, given } from './agent-desks.ts';
import { nodeRuntime, type Runtime } from './runtime.ts';

const KNOWN_KINDS = new Set<string>([...FEED_KINDS, ...INTERNAL_KINDS]);
const CHANGE_LOG_KEEP = 20_000;
/** The next due time's bounds (Office.nextDue): at least 5 seconds and at most 10 minutes from now. */
export const NEXT_DUE = { least: 5_000, most: 10 * MINUTE } as const;
/** How many open waits of one source are kept although nobody here sees them (Office.roomForOneMore). */
export const MOST_UNSEEN = 1000;
/** kv: who is not in the office any more and has something here still, and since when (Office.clean). */
const LEFT = 'left';
/** The source whose scopes give this source's privacy: a GitHub source in referenced mode takes it from refs_from. */
function privacyFrom(s: SourceConfig): string | null {
  const o = (s.options || {}) as Record<string, unknown>;
  return s.type === 'github' && o.mode === 'referenced' && typeof o.refs_from === 'string' && o.refs_from !== s.id ? o.refs_from : null;
}
export interface ChangeNote { sections: Set<Section>; events: StoredEvent[]; cursor: string }
export interface PresenceState { state: 'working' | 'around' | 'away' | 'offline'; since: string; last_active_at?: string; task?: { title: string; until?: string; scope?: string; source?: string }; activity?: string }

export class Office {
  cfg: OfficeConfig;
  store: Store;
  ids: IdentityMap;
  engine: RulesEngine;
  clock: Clock;
  /** The world's team matches (spec/docs/matches.md). */
  worldMatches: WorldMatches;
  /** The tank everybody's points fill, and the flights (spec/docs/flight.md). */
  readonly flight: Flight;
  /** Who taps whose shoulder (spec/docs/transport.md, Pings). */
  readonly pings: Pings;
  /** A class's tasks and stars (theme school; spec/docs/model.md, "A class's tasks"). */
  readonly tasks: ClassTasks;
  /** The rooms of people's own (theme office; spec/docs/homes.md). */
  readonly homes: Homes;
  /** How people and their agents look, and the files for it (theme office; spec/docs/looks.md). */
  readonly looks: Looks;
  connectors = new Map<string, Connector>();
  /** Real activity in a sport world: records, points, the HUD's numbers and proof posts (src/activity/). */
  readonly activity: Activity;
  /** The Game Master in a sport world: the weekly thread on the board and the week's challenges (src/gm/). */
  readonly gm: GameMaster;
  /** The world's manager, an admin's own AI agent that reads proof photos (src/manager/). */
  readonly manager: Manager;
  /** What the identity provider told the office of its people: removals and admin roles that ended (member-changes.ts). */
  readonly memberChanges: MemberChanges;
  /** Who is here, in a world where an open app counts as being seen (here.ts). */
  readonly here: Here;
  /** What the office runs on: its timers, proof photos, calls to its hub (runtime.ts). */
  readonly runtime: Runtime;
  /** start()'s timed jobs: each one's stop. */
  private timers: Array<() => void> = [];
  private listeners = new Set<(c: ChangeNote) => void>();
  private cleanedAt = 0;
  private syncing = new Map<string, Promise<void>>();
  private balanceCache: { key: string; map: Map<string, Balance> } | null = null;
  private notPaidCache: { key: string; map: Map<string, NotPaidLine[]> } | null = null;
  watchers = new Map<string, number>();
  /** people with the shop open: person → open sockets */
  shoppers = new Map<string, number>();
  claps = 0;
  /** The games that people of a club play together now, as the feed has them, and the challenges among them (court.ts). */
  courts: CourtDoc[] = [];
  readonly playing = new Set<string>();
  /** Where the store, the overrides (in the image) and secrets/ live. */
  readonly dataDir: string;
  private secretStore: SecretStore | null;
  /** Where the config is kept with the admin page's edits: office.yaml and its overrides file on Node. */
  private readonly configSource: ConfigSource;
  private github: GithubApp | null | undefined = undefined;
  private issuerOf: Issuer | null = null;
  private pagesOf: PageSignIn | null = null;

  constructor(cfg: OfficeConfig, opts: { clock?: Clock; store?: Store; dataDir?: string; configSource?: ConfigSource; secrets?: SecretStore; runtime?: Runtime } = {}) {
    this.cfg = cfg;
    this.clock = opts.clock || systemClock;
    const dir = opts.dataDir || resolve(cfg.dir, cfg.server.data_dir || 'data');
    this.dataDir = dir;
    this.configSource = opts.configSource || configFiles;
    this.secretStore = opts.secrets || null;
    this.runtime = opts.runtime || nodeRuntime(this);
    this.store = opts.store || new Store(openNodeSqlite(join(dir, `${cfg.office.id}.sqlite`)));
    this.memberChanges = new MemberChanges(this.store);
    this.worldMatches = new WorldMatches(this);
    this.flight = new Flight(this);
    this.pings = new Pings(this);
    this.tasks = new ClassTasks(this);
    this.homes = new Homes(this);
    this.looks = new Looks(this);
    this.ids = new IdentityMap(cfg, this.store);
    this.here = new Here(this);
    this.engine = new RulesEngine(cfg, this.store, this.ids);
    this.activity = new Activity(this);
    this.gm = new GameMaster(this);
    this.manager = new Manager(this);
    this.buildConnectors();
    this.store.tx(() => { this.engine.applyOpening(); bringBack(this); this.syncNews(); });
    const out = cfg.shop.homes.left_out;
    if (out?.length && this.homes.on()) log.info('some furniture for rooms is not in this office: its shop has something else with that id', { ids: out });
  }

  static fromFile(path: string, opts: { clock?: Clock; dataDir?: string } = {}): Office { return new Office(loadConfig(path), opts); }

  // ---- the GitHub App and sign-in (auth.type github) ----
  /** The server's own secrets: files under <data>/secrets unless the office was given a store. */
  get secrets(): SecretStore { return (this.secretStore ||= new FileSecrets(this.dataDir)); }
  /** The office's GitHub App once it is installed (<data>/secrets/github-app.json), else null. */
  githubApp(): GithubApp | null {
    if (this.github === undefined) {
      const rec = this.secrets.readJson<AppRecord>('github-app.json');
      // installed again on GitHub (a new installation id): the app finds it and the record keeps it
      this.github = rec?.installation_id ? new GithubApp(rec, (r) => {
        this.secrets.writeJson('github-app.json', r);
        log.info('GitHub App: found its installation again', { installation: r.installation_id });
      }) : null;
    }
    return this.github;
  }
  /** The office's own OpenID Connect provider (oauth.ts). */
  get issuer(): Issuer { return (this.issuerOf ||= new Issuer(this)); }
  /** The pages' sign-in through the office's OpenID Connect provider (auth oidc with web_client_id; rp.ts). */
  get pages(): PageSignIn { return (this.pagesOf ||= new PageSignIn(this)); }
  /** People (humans) in the world now: what office.max_players counts. */
  players(): number { return this.cfg.people.filter((p) => p.kind === 'human').length; }
  /** The world is full: nobody new may join (people already in always get in). */
  full(): { players: number; max: number } | null {
    const max = this.cfg.world.max_players;
    const players = this.players();
    return max != null && players >= max ? { players, max } : null;
  }
  /** Adds a GitHub user who signed in for the first time (a member of the account) to the overrides file's people,
   * with a character from the default pack, and reloads. Returns their person id. Throws WorldFullError past
   * max_players. */
  addMember(u: GhUser, by?: string): string {
    const f = this.full();
    if (f) throw new WorldFullError(f.players, f.max);
    const ov = this.overrides();
    // never an id that was a removed person's or agent's, or that the store keeps anything of: what they left stays theirs
    const taken = takenIds(this);
    const id = personId(u.login, taken);
    const cast = DEFAULT_CASTS[this.cfg.people.length % DEFAULT_CASTS.length].id;
    const ghid = Number.isSafeInteger(u.id) && u.id > 0 ? { github_id: String(u.id) } : {};
    ov.people = [...(ov.people || []), { id, kind: 'human', name: allowedName(oneLineName(u.name), u.login), avatar: { cast }, identities: { github: u.login, ...ghid }, joined_at: new Date(this.now()).toISOString() }];
    this.saveOverrides(ov);
    if (by) log.info('member added by an admin', { person: id, by });
    else log.info('member added at first sign-in', { person: id });
    return id;
  }
  /** Adds someone the identity provider signed in for the first time (auth oidc with add_members) to the overrides
   * file's people, by their sign-in's identity (`ns`: its namespace, such as oidc), with a character from the default
   * pack, and reloads. Returns their person id. Throws WorldFullError past max_players. */
  addSignedIn(ns: string, value: string, name: string): string {
    const f = this.full();
    if (f) throw new WorldFullError(f.players, f.max);
    const ov = this.overrides();
    // an id from the name, as addMember's from the login: never one with someone's history
    const taken = takenIds(this), shown = allowedName(oneLineName(name));
    const id = personId(shown, taken);
    const cast = DEFAULT_CASTS[this.cfg.people.length % DEFAULT_CASTS.length].id;
    ov.people = [...(ov.people || []), { id, kind: 'human', name: shown, avatar: { cast }, identities: { [ns]: value }, joined_at: new Date(this.now()).toISOString() }];
    this.saveOverrides(ov);
    log.info('member added at first sign-in', { person: id });
    return id;
  }
  /** The person a GitHub account is: by its numeric id first (fixed for the account's life), then by its login.
   * GitHub frees a login after a rename, so a login whose person is tied to another id is taken, not theirs.
   * rename: found by id under a new login; bind: found by login, no id kept yet (a hand-written office.yaml). */
  githubPerson(u: { login: string; id: number }): { person: string; rename?: boolean; bind?: boolean } | { taken: string } | null {
    const byId = Number.isSafeInteger(u.id) && u.id > 0 ? this.ids.resolve(`github_id:${u.id}`) : null;
    if (byId) return this.identityValues(byId, 'github').some((l) => l.toLowerCase() === u.login.toLowerCase()) ? { person: byId } : { person: byId, rename: true };
    const byLogin = this.ids.resolve(`github:${u.login}`);
    if (!byLogin) return null;
    return this.identityValues(byLogin, 'github_id').length ? { taken: byLogin } : { person: byLogin, bind: true };
  }
  /** A person's identities in one namespace (office.yaml and the overrides file together). */
  identityValues(person: string, ns: string): string[] {
    const v = this.ids.people.get(person)?.identities?.[ns];
    return v == null ? [] : (Array.isArray(v) ? v : [v]).map(String);
  }
  /** Adds an identity to a person in the overrides file, and reloads (a GitHub id at the first sign-in, a new login). */
  addIdentity(person: string, ns: string, value: string): void {
    const ov = this.overrides();
    const all = (ov.identities ||= {});
    const cur = all[person] || {};
    const have = cur[ns] == null ? [] : Array.isArray(cur[ns]) ? (cur[ns] as string[]) : [cur[ns] as string];
    if (have.some((x) => x.toLowerCase() === value.toLowerCase())) return;
    cur[ns] = [...have, value];
    all[person] = cur;
    this.saveOverrides(ov);
  }
  now(): number { return this.clock.now(); }

  private buildConnectors(): void {
    for (const c of this.connectors.values()) c.close?.();
    this.connectors.clear();
    for (const s of this.cfg.sources) {
      if (s.enabled === false) continue;
      try {
        this.connectors.set(s.id, makeConnector({
          source: s, config: this.cfg, store: this.store, now: () => this.now(),
          token: () => (s.token_env ? process.env[s.token_env] || null : null),
          // a GitHub source with options.app reads through the office's GitHub App: installation tokens, renewed
          freshToken: async () => (s.type === 'github' && s.options?.app ? (this.githubApp() ? this.githubApp()!.token() : null) : (s.token_env ? process.env[s.token_env] || null : null)),
          tokenRefused: (t) => { if (s.type === 'github' && s.options?.app) this.githubApp()?.refused(t); },
          // GitHub's messages: the secret this server made for them, unless office.yaml names one of its own
          secret: () => (s.secret_env ? process.env[s.secret_env] || null : s.type === 'github-hook' ? keptHookSecret(this.secrets, s.id) : null),
          cache: { get: (k) => this.store.kv<unknown>(`judge:${s.id}:${k}`, undefined), set: (k, v) => this.store.setKv(`judge:${s.id}:${k}`, v) },
        }));
      } catch (e) {
        log.error('source not started', { source: s.id, error: errMsg(e) });
        this.store.setSourceState(s.id, { ok: false, error: errMsg(e) });
      }
    }
  }

  // ---- change notifications (cursor = "<change version>.<event seq>") ----
  cursor(): string { return `${this.store.version()}.${this.store.eventSeq()}`; }
  onChange(fn: (c: ChangeNote) => void): () => void { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  /** `rooms`: the people whose own room changed (homes.ts): only these go to who has the office open, not all of them. */
  changed(sections: Iterable<Section>, events: StoredEvent[] = [], rooms: string[] = []): void {
    const set = new Set(sections);
    if (!set.size && !events.length && !rooms.length) return;
    if (set.has('scores')) {
      this.balanceCache = null;
      this.notPaidCache = null;
      // points are fuel too, and work puts parts into furniture
      if (this.flight.moved()) set.add('flight');
      if (this.homes.on()) rooms = [...rooms, ...this.homes.kits.moved()];
    }
    if (set.size || !rooms.length) this.store.touch(set.size ? set : ['live']);
    if (!set.has('homes')) for (const person of new Set(rooms)) this.store.touch(['homes'], person);
    const note = { sections: set, events, cursor: this.cursor() };
    for (const fn of this.listeners) { try { fn(note); } catch (e) { log.warn('listener failed', { error: errMsg(e) }); } }
  }

  // ---- running ----
  /** `firstRun: false`: the sources' first syncs and the first tick are not run now, because the caller runs the
   *  scheduler's jobs right after; by default they run now. */
  start(opts: { firstRun?: boolean } = {}): void {
    const now = opts.firstRun !== false;
    for (const [id, c] of this.connectors) {
      const s = this.cfg.sources.find((x) => x.id === id)!;
      if (c.push && s.mode !== 'recorded') continue;
      const every = Math.max(5, s.poll_seconds ?? 60) * 1000;
      if (now) void this.syncSource(id);
      this.timers.push(this.runtime.scheduler.every(every, () => void this.syncSource(id)));
    }
    this.timers.push(this.runtime.scheduler.every(30_000, () => { try { this.tick(); } catch (e) { log.error('tick failed', { error: errMsg(e) }); } }));
    this.timers.push(this.runtime.scheduler.every(5_000, () => { this.worldMatches.poll(); this.flight.settle(); }));
    // the first tick too: one that fails (on stored data that a restart would only read again) must not stop the start
    if (now) try { this.tick(); } catch (e) { log.error('tick failed', { error: errMsg(e) }); }
  }
  stop(): void {
    for (const stop of this.timers) stop();
    this.timers = [];
    for (const c of this.connectors.values()) c.close?.();
  }
  close(): void { this.stop(); this.store.close(); }

  /** One sync of one polling source (never two at once for the same source). */
  syncSource(id: string): Promise<void> {
    const running = this.syncing.get(id);
    if (running) return running;
    const p = this.doSync(id).finally(() => this.syncing.delete(id));
    this.syncing.set(id, p);
    return p;
  }
  /** A sync of a source that starts after this call (a sync already running may have read before a write). */
  async syncNow(id: string): Promise<void> {
    await this.syncing.get(id)?.catch(() => {});
    return this.syncSource(id);
  }
  async syncAll(): Promise<void> {
    // sources other sources read from (boards before the GitHub check of their PRs) go first
    const order = [...this.connectors.keys()].sort((a, b) => this.syncRank(a) - this.syncRank(b));
    for (const id of order) await this.syncSource(id);
    this.tick();
  }
  private syncRank(id: string): number {
    const s = this.cfg.sources.find((x) => x.id === id);
    return s?.options?.refs_from ? 1 : 0;
  }
  /** Never rejects: the poll timers and a GitHub event start syncs without waiting for them, so an error here (the
   * store's too) is logged and kept as the source's state, when the store can keep it. */
  private async doSync(id: string): Promise<void> {
    const c = this.connectors.get(id);
    if (!c) return;
    try {
      const st = this.store.sourceState(id);
      const r = await c.fetchSince(st.cursor);
      let out: SyncOutput | PushOutput;
      if (c.push) {
        const { batchOutput, toBatch } = await import('./connectors/webhook.ts');
        const parts = r.items.map((d) => batchOutput(toBatch(d), this.now()));
        out = { events: parts.flatMap((p) => p.events), open: parts.flatMap((p) => p.open || []), close: parts.flatMap((p) => p.close || []), presence: parts.flatMap((p) => p.presence || []) };
      } else if (c.analyze) out = await c.analyze(this.now());
      else out = { events: r.items.flatMap((it) => c.normalize(it)) };
      const n = this.ingest(id, out);
      this.store.setSourceState(id, { cursor: r.cursor, ok: true, items: r.items.length, events: n });
      if (out.stats) this.store.setKv(`stats:${id}`, out.stats);
    } catch (e) {
      // the admin page shows this error: a call that got no answer says why, in plain words
      const why = plainError(e, this.cfg.sources.find((x) => x.id === id)?.type === 'github' ? 'GitHub' : `source ${id}`);
      log.warn('source sync failed (the next sync tries again; the admin page shows the error)', { source: id, error: why });
      try { this.store.setSourceState(id, { ok: false, error: why }); }
      catch (x) { log.error('source sync failed, and its state was not kept', { source: id, error: errMsg(x) }); }
    }
  }

  /** Stores what a source produced, pays the rules, keeps waits and presence. Returns how many events were new or changed. */
  ingest(sourceId: string, out: SyncOutput | PushOutput): number {
    const c = this.connectors.get(sourceId);
    const now = this.now();
    const sections = new Set<Section>();
    const fresh: StoredEvent[] = [];
    this.store.tx(() => {
      const scopes = new Map([...Object.values(this.store.kv<Record<string, ScopeInfo>>(`scopes:${sourceId}`, {})), ...(out.scopes ?? [])].map((s) => [s.id, s]));
      const door = new OutsideDoor({ store: this.store, ids: this.ids, source: sourceId, day: (at) => localDate(ms(at), this.cfg.office.timezone) });
      for (const e of out.events) {
        if (!KNOWN_KINDS.has(e.kind) || !e.id || !Number.isFinite(ms(e.at))) continue;
        // where anybody may act, only a little of what strangers do comes in
        const kept = e.scope && scopes.get(e.scope)?.open ? door.take(e) : e;
        if (!kept) continue;
        // whom an ask on the office's own board asks never changes, and stays out of the hash: the asks that were stored
        // before asks had targets would all count as changed once, and be told to everybody again
        const targets = c?.type === 'board' && e.kind === 'ask' ? undefined : e.targets;
        const hash = createHash('sha1').update(JSON.stringify([e.kind, e.at, e.actor, targets, e.subject, e.text, e.scope, e.data])).digest('hex');
        const r = this.store.putEvent(sourceId, kept, hash);
        if (r !== 'same') { const se = this.store.event(sourceId + ':' + e.id); if (se) fresh.push(se); }
      }
      door.done();
      if (out.scopes) this.putScopes(sourceId, out.scopes);
      const paid = this.engine.scoreEvents(fresh, now);
      if (paid.size) sections.add('scores');
      for (const p of this.settleOwes(fresh)) { sections.add('scores'); sections.add('matches'); void p; }
      if (c?.ownsWaits && out.waits) { if (this.reconcileWaits(sourceId, out.waits, out.closed || [], now, fresh, out.waits_of)) sections.add('waits'); }
      const push = out as PushOutput;
      if (push.open?.length || push.close?.length) { if (this.applyWaitDeltas(sourceId, push.open || [], push.close || [], now, fresh)) sections.add('waits'); }
      if (out.presence?.length && this.putPresence(sourceId, out.presence)) sections.add('presence');
      if (out.queue !== undefined) { this.store.setKv(`queue:${sourceId}`, out.queue); sections.add('team'); }
      if (fresh.some((e) => e.kind !== 'seen')) { sections.add('team'); sections.add('presence'); }
    });
    const visible = fresh.filter((e) => (FEED_KINDS as readonly string[]).includes(e.kind) && told(this.ids, e));
    if (sections.size || visible.length) { this.tickInner(now, sections); this.changed(sections, visible); }
    return fresh.length;
  }

  private putScopes(sourceId: string, scopes: ScopeInfo[]): void {
    const cur = this.store.kv<Record<string, ScopeInfo>>(`scopes:${sourceId}`, {});
    let diff = false;
    for (const s of scopes) { if (JSON.stringify(cur[s.id]) !== JSON.stringify(s)) { cur[s.id] = s; diff = true; } }
    if (diff) this.store.setKv(`scopes:${sourceId}`, cur);
  }

  // ---- waits ----
  private waitEvent(w: WaitRecord & { toIdentities: string[] }, kind: 'wait_opened' | 'wait_closed', at: number): StoredEvent | null {
    if (!w.from) return null; // nobody of the office waits: the feed has no such wait either (feed.ts waitsDoc)
    const id = `wait:${w.id}:${kind === 'wait_opened' ? 'opened' : 'closed'}:${ms(w.since)}`;
    const e: NormalizedEvent = {
      id, kind, at: iso(at), actor: w.from ?? undefined, targets: w.toIdentities, scope: w.scope ?? undefined,
      subject: w.subject, text: kind === 'wait_opened' ? w.text : undefined, data: { wait: w.id, reason: w.closed_reason ?? undefined },
    };
    const src = w.source;
    if (this.store.putEvent(src, e, id) === 'same') return null;
    return this.store.event(src + ':' + id);
  }
  private rowFor(sourceId: string, w: WaitInput): WaitRecord & { fromIdentity: string | null; toIdentities: string[] } {
    return {
      id: `${sourceId}:${w.id}`, source: sourceId, from: this.ids.payee(this.ids.resolve(w.from, sourceId)), fromIdentity: w.from,
      to: [], toIdentities: w.to, since: iso(w.since), kind: w.kind, subject: w.subject, text: w.text, full_text: w.full_text, summary: w.summary,
      refs: w.refs, scope: w.scope ?? null, state: 'open', closed_at: null, closed_reason: null,
      data: { ...(w.data || {}), exempt: w.exempt ?? null, reply_to: w.reply_to ?? null, follow_ups: w.follow_ups?.length ? w.follow_ups : null, links: w.links?.length ? w.links : null },
    };
  }
  private sameWait(a: WaitRecord & { toIdentities: string[] }, b: WaitRecord & { toIdentities: string[] }): boolean {
    const k = (x: WaitRecord & { toIdentities: string[] }) => JSON.stringify([x.from, x.toIdentities, x.since, x.kind, x.subject, x.text, x.full_text, x.summary, x.refs, x.scope, x.state, x.data]);
    return k(a) === k(b);
  }
  /** Sources that see all their open waits: upsert the list, close what is gone (`only`: of this subject, by its ref). */
  private reconcileWaits(sourceId: string, list: WaitInput[], closed: Array<{ id: string; why: string; at: number }>, now: number, fresh: StoredEvent[], only?: string): boolean {
    let changed = false;
    const seen = new Set<string>();
    const lockMs = this.cfg.rules.waits.reopen_lock_days * DAY;
    for (const w of list) {
      const row = this.rowFor(sourceId, w);
      seen.add(row.id);
      const old = this.store.waitRows('id = ?', row.id)[0];
      if (!old && !this.concerns(row) && !this.roomForOneMore(sourceId, now)) continue;
      if (old && old.state === 'closed') {
        // an expired ask stays closed while it is the same ask (same start)
        if (old.closed_reason === 'expired' && old.since === row.since) continue;
        row.data = { ...row.data, locked_until: old.data?.locked_until ?? iso(ms(old.closed_at || iso(now)) + lockMs), reopened: true };
      } else if (old?.data?.locked_until) row.data = { ...row.data, locked_until: old.data.locked_until, reopened: true };
      if (old && this.sameWait(old, row)) continue;
      this.store.putWait(row);
      changed = true;
      if (!old || old.state === 'closed' || old.since !== row.since) { const e = this.waitEvent(row, 'wait_opened', row.since > iso(now) ? now : ms(row.since)); if (e) fresh.push(e); }
    }
    const why = new Map(closed.map((c) => [`${sourceId}:${c.id}`, c]));
    // (the waits of one subject by their ids, `<ref>@<who>`: for one message not every open wait of a big source is read)
    const rows = only === undefined ? this.store.waitRows("source = ? AND state = 'open'", sourceId) : this.store.waitRows("id > ? AND id < ? AND state = 'open'", `${sourceId}:${only}@`, `${sourceId}:${only}A`);
    for (const old of rows) {
      if (seen.has(old.id) || (only !== undefined && old.subject?.ref !== only)) continue;
      const c = why.get(old.id);
      const at = Math.min(now, Math.max(ms(old.since), c?.at ?? now));
      if (this.store.closeWait(old.id, iso(at), c?.why || 'gone')) {
        changed = true;
        const e = this.waitEvent({ ...old, closed_reason: c?.why || 'gone' }, 'wait_closed', at);
        if (e) fresh.push(e);
      }
    }
    return changed;
  }
  /** Whether the office sees a wait: somebody here waits, and for somebody here. */
  private concerns(w: { from: string | null; fromIdentity: string | null; toIdentities: string[] }): boolean {
    return !!(this.ids.resolve(w.fromIdentity) ?? w.from) && w.toIdentities.some((t) => !!this.ids.resolve(t));
  }
  /** The open waits of a source that nobody here sees, as they were counted last (roomForOneMore). */
  private unseen = new Map<string, { n: number; at: number }>();
  /** Whether a source may open one more wait that nobody here sees. They are kept for the day an admin says who the names in
   *  it are, and every tick reads the open waits: so a source has MOST_UNSEEN of them, counted once a minute. One that is
   *  left out comes with the next word of its source. */
  private roomForOneMore(source: string, now: number): boolean {
    let c = this.unseen.get(source);
    if (!c || Math.abs(now - c.at) > MINUTE) this.unseen.set(source, (c = { at: now, n: this.store.waitRows("source = ? AND state = 'open'", source).filter((w) => !this.concerns(w)).length }));
    return c.n < MOST_UNSEEN && !!++c.n;
  }
  /** Push sources (webhooks): open these, close those. */
  private applyWaitDeltas(sourceId: string, open: WaitInput[], close: Array<{ id: string; why: string; at: number }>, now: number, fresh: StoredEvent[]): boolean {
    let changed = false;
    for (const w of open) {
      const row = this.rowFor(sourceId, w);
      const old = this.store.waitRows('id = ?', row.id)[0];
      if (old && this.sameWait(old, row)) continue;
      this.store.putWait(row);
      changed = true;
      if (!old || old.state === 'closed') { const e = this.waitEvent(row, 'wait_opened', Math.min(now, w.since)); if (e) fresh.push(e); }
    }
    for (const c of close) {
      const id = `${sourceId}:${c.id}`;
      const old = this.store.waitRows('id = ?', id)[0];
      if (!old || old.state !== 'open') continue;
      const at = Math.min(now, Math.max(ms(old.since), c.at));
      if (this.store.closeWait(id, iso(at), c.why)) { changed = true; const e = this.waitEvent({ ...old, closed_reason: c.why }, 'wait_closed', at); if (e) fresh.push(e); }
    }
    return changed;
  }
  /** When a wait since a moment has counted the limit: hours of work in the office's time zone take their time, and every
   *  tick asks for every open wait. (New with another configuration: reload.) */
  private waitEnds = new Map<string, number>();
  /** Open waits that counted the expiry limit close at the moment they crossed it. */
  private expireWaits(now: number): boolean {
    const H = this.cfg.rules.waits.expire_hours;
    if (H == null) return false;
    let changed = false;
    const c = this.engine.clock();
    if (this.waitEnds.size > 10_000) this.waitEnds.clear();
    for (const w of this.store.waitRows("state = 'open'")) {
      let at = this.waitEnds.get(w.since);
      if (at === undefined) this.waitEnds.set(w.since, (at = clockCrossing(c, ms(w.since), H * HOUR)));
      if (at <= now && this.store.closeWait(w.id, iso(at), 'expired')) { changed = true; this.waitEvent({ ...w, closed_reason: 'expired' }, 'wait_closed', at); }
    }
    return changed;
  }
  openWaits(): Array<WaitRecord & { fromIdentity: string | null; toIdentities: string[] }> { return this.store.waitRows("state = 'open'"); }
  /** Person ids a wait waits on (players and shown people). */
  waitTargets(w: { toIdentities: string[]; source: string }): string[] {
    return [...new Set(w.toIdentities.slice(0, this.cfg.rules.waits.max_targets).map((t) => this.ids.payee(this.ids.resolve(t, w.source))).filter((p): p is string => !!p))];
  }

  // ---- presence ----
  private putPresence(sourceId: string, list: PresenceInput[]): boolean {
    const cur = this.store.kv<Record<string, { lastSeen?: number; lastActive?: number; task?: PresenceInput['task'] | null; source: string }>>(`presence:${sourceId}`, {});
    const next: typeof cur = {};
    for (const p of list) {
      const person = this.ids.payee(this.ids.resolve(p.identity, sourceId));
      if (!person) continue;
      const o = next[person] || { source: sourceId };
      o.lastSeen = Math.max(o.lastSeen || 0, p.lastSeen || 0) || undefined;
      o.lastActive = Math.max(o.lastActive || 0, p.lastActive || 0) || undefined;
      if (p.task && (!o.task || (p.task.until || 0) > (o.task.until || 0))) o.task = p.task;
      next[person] = o;
    }
    const diff = JSON.stringify(cur) !== JSON.stringify(next);
    if (diff) this.store.setKv(`presence:${sourceId}`, next);
    return diff;
  }
  /** When a person was last seen or active, by any source or work event, or by their open app where that counts
   *  (here.ts) (ms; 0 = never). The padel "away" rule. */
  seenAt(person: string, now = this.now()): number {
    const o = this.mergedPresence(now).get(person);
    return o ? Math.max(o.lastSeen, o.lastActive) : 0;
  }

  /** The newest pull request the person wrote, seen in the last 30 days: the event id (the review a lost match owes
   * goes to one of the winner's pull requests; the feed shows this one, as the reader may see it). */
  lastPullRequest(person: string, now = this.now()): string | null {
    for (const e of this.store.eventsAbout('pull_request', iso(now - 30 * DAY), 2000)) {
      if (!e.subject?.author) continue;
      if (this.ids.payee(this.ids.resolve(e.subject.author, e.source)) === person) return e.id;
    }
    return null;
  }

  /** Presence of every shown person now. It keeps nothing: keepStates() does, so a state that moved is told to
   *  everyone, also when a feed was read just before. */
  presence(now = this.now()): Map<string, PresenceState> {
    const P = this.cfg.rules.presence;
    const merged = this.mergedPresence(now);
    const saved = this.store.kv<Record<string, { state: string; since: string }>>('presence:states', {});
    const out = new Map<string, PresenceState>();
    for (const person of this.cfg.people) {
      if (person.shown === false) continue;
      const o = merged.get(person.id) || { lastSeen: 0, lastActive: 0 };
      const seen = Math.max(o.lastSeen, o.lastActive);
      const state: PresenceState['state'] = (o.lastActive && now - o.lastActive < P.working_minutes * MINUTE) || o.task ? 'working'
        : seen && now - seen < P.around_minutes * MINUTE ? 'around' : seen && now - seen < P.away_hours * HOUR ? 'away' : 'offline';
      const prev = saved[person.id];
      out.set(person.id, {
        state, since: prev && prev.state === state ? prev.since : iso(now),
        last_active_at: o.lastActive ? iso(o.lastActive) : undefined,
        task: o.task ? { title: o.task.title, until: o.task.until ? iso(o.task.until) : undefined, scope: o.task.scope, source: o.task.source } : undefined,
      });
    }
    return out;
  }
  /** Keeps each shown person's state and since when it is so: written when a state moved, or when someone left the world
   *  (who goes from it: spec/docs/privacy.md). True when a state moved: the caller then tells everyone (the presence
   *  section). */
  private keepStates(now: number): boolean {
    const saved = this.store.kv<Record<string, { state: string; since: string }>>('presence:states', {});
    let moved = false;
    for (const [person, s] of this.presence(now)) {
      if (saved[person]?.state === s.state) continue;
      saved[person] = { state: s.state, since: s.since };
      moved = true;
    }
    const stay = Object.entries(saved).filter(([p]) => this.ids.people.has(p));
    if (moved || stay.length < Object.keys(saved).length) this.store.setKv('presence:states', Object.fromEntries(stay));
    return moved;
  }
  /** Someone's app opened (the live hub, after a hello): in a world where that counts as being seen, everyone hears
   *  at once that they are awake. */
  cameHere(now = this.now()): void {
    if (!this.here.on) return;
    this.here.moved();
    if (this.keepStates(now)) this.changed(['presence']);
  }

  /** Presence of every person merged over the sources, with work events as activity, and who is here (here.ts). */
  private mergedPresence(now: number): Map<string, { lastSeen: number; lastActive: number; task?: PresenceInput['task'] & { source?: string } }> {
    const merged = new Map<string, { lastSeen: number; lastActive: number; task?: PresenceInput['task'] & { source?: string } }>();
    for (const s of this.cfg.sources) {
      const kv = this.store.kv<Record<string, { lastSeen?: number; lastActive?: number; task?: PresenceInput['task'] | null }>>(`presence:${s.id}`, {});
      for (const [p, v] of Object.entries(kv)) {
        const o = merged.get(p) || { lastSeen: 0, lastActive: 0 };
        o.lastSeen = Math.max(o.lastSeen, v.lastSeen || 0);
        o.lastActive = Math.max(o.lastActive, v.lastActive || 0);
        if (v.task && (!v.task.until || v.task.until > now)) o.task = { ...v.task, source: s.id };
        merged.set(p, o);
      }
    }
    // an open app, where it counts, is being seen (here.ts): never activity
    for (const [p, at] of this.here.seen()) {
      const o = merged.get(p) || { lastSeen: 0, lastActive: 0 };
      o.lastSeen = Math.max(o.lastSeen, at);
      merged.set(p, o);
    }
    // work events count as activity too (a world match's result does not: the server played it, spec/docs/matches.md)
    for (const r of this.store.all("SELECT source, actor, MAX(at) AS at FROM events WHERE at >= ? AND actor IS NOT NULL AND kind NOT IN ('wait_opened','wait_closed','penalty','gift') AND id NOT LIKE 'office:wresult:%' GROUP BY source, actor", iso(now - DAY))) {
      const p = this.ids.payee(this.ids.resolve(String(r.actor), String(r.source)));
      if (!p) continue;
      const o = merged.get(p) || { lastSeen: 0, lastActive: 0 };
      o.lastActive = Math.max(o.lastActive, ms(String(r.at)));
      merged.set(p, o);
    }
    return merged;
  }

  // ---- time ----
  /** When the office's timed work is next due after `now`, for a runtime that wakes at one time instead of running
   *  intervals (runtime.ts, Scheduler): it runs its jobs then (start()'s: tick(), worldMatches.poll() with the flight's
   *  settle(), and each polling source's sync, such as the board's) and asks again. The earliest of: `live`, when the
   *  live sockets are next due (the live hub's time: 30 seconds while a socket is open, for presence and the sweep, or a
   *  hello time or a sign-in's expiry; null without sockets); the end of a world match that is on, plus its grace; the
   *  next weekly match; the lift-off of a flight that somebody pressed; a ping that waits for the morning; the next local midnight (the day's and the
   *  month's turn); the Game Master's next weekly thread; when the next proof that waits for the world's manager goes to
   *  people; when the admin page's next change of its people may be passed on (member-changes.ts, while where they are
   *  kept hears it: one that waited counts as due now, so it goes as soon as it hears). Never later than 10 minutes from
   *  now (challenge, room and wait expiries, and what a source's sync finds as time goes by, such as an ask on the board
   *  that waits long enough to count, come a little late) and never sooner than 5 seconds (the world-match poll's
   *  interval). A time that is already past is asked for after the jobs ran at it, so they could not move it (a match
   *  that does not end, say): it is tried again as long after now as it is overdue (5 seconds, then 10, 20, 40 and so on
   *  up to 10 minutes), never in a loop. */
  nextDue(now = this.now(), live: number | null = null): number {
    const times = [now + NEXT_DUE.most, nextMidnight(now, this.cfg.office.timezone)];
    for (const t of [live, this.worldMatches.nextDue(now), this.flight.nextDue(), this.pings.nextDue(), this.gm.nextPost(now), this.activity.proofs.nextDue()]) {
      if (t !== null) times.push(t >= now ? t : now + Math.min(NEXT_DUE.most, now - t));
    }
    const report = this.runtime.members?.hears() ? this.memberChanges.nextReport() : null;
    if (report !== null) times.push(Math.max(report, now));
    return Math.max(now + NEXT_DUE.least, Math.min(...times));
  }
  /** Penalties, gifts, expiries, match timers. Call about every 30 seconds. */
  tick(now = this.now()): void {
    this.flight.settle(now);
    const sections = new Set<Section>();
    this.tickInner(now, sections);
    // presence states move with time, and by who is here
    this.here.tick();
    if (this.keepStates(now)) sections.add('presence');
    // the open penalty amounts grow with time
    const waitKey = this.openWaits().map((w) => `${w.id}:${this.engine.waitStatus(w, w.toIdentities.slice(0, this.cfg.rules.waits.max_targets).length, now).now}`).join('|');
    if (waitKey !== this.store.kv('tick:waits', '')) { this.store.setKv('tick:waits', waitKey); sections.add('waits'); }
    // work begins: the pings of the night ring
    if (this.pings.ring(now)) sections.add('waits');
    // a class's new day: its tasks begin again, and the stars of today at none
    if (this.tasks.moved(now)) for (const s of ['tasks', 'scores', 'team'] as const) sections.add(s);
    // the world's manager: a token whose admin left ends, and its proofs whose time ended go to people
    this.manager.sync();
    if (this.activity.proofs.expire(now)) sections.add('activity');
    // a sport world: the day's and the month's turn (activity/activity.ts)
    for (const s of this.activity.tick(now)) sections.add(s);
    // and the Game Master's week (gm/game-master.ts)
    for (const s of this.gm.tick(now)) sections.add(s);
    this.changed(sections);
    if (now - this.cleanedAt >= HOUR) { this.cleanedAt = now; this.clean(now); }
    // deltas span at most a few thousand changes (older cursors get the snapshot), so older entries are not needed
    this.store.pruneChanges(CHANGE_LOG_KEEP);
  }
  /** Once an hour: what people had who left a day ago goes (how they looked, their own room, the stars they gave), and each
   *  file of a look that nobody uses. For a day it stays: somebody may have been taken out by mistake. `wait` 0: for a
   *  caller who knows that they do not come back. */
  clean(now = this.now(), wait = DAY): void {
    const S = this.store, less = S.tx(() => {
      const left = S.kv<Record<string, string>>(LEFT, {}), still: Record<string, string> = {}, less: string[] = [];
      for (const { person } of S.all('SELECT person FROM looks UNION SELECT person FROM homes UNION SELECT person FROM home_stars')) {
        const p = String(person), since = left[p] ?? iso(now);
        if (this.ids.people.has(p)) continue;
        if (now - ms(since) < wait) still[p] = since; else { this.looks.forget(p); less.push(...this.homes.forget(p)); }
      }
      if (JSON.stringify(still) !== JSON.stringify(left)) S.setKv(LEFT, still);
      return less;
    });
    this.changed([], [], less);
    this.looks.clean(now, wait);
  }
  private tickInner(now: number, sections: Set<Section>): void {
    this.store.tx(() => {
      if (this.expireWaits(now)) sections.add('waits');
      if (this.engine.tick(now).size) sections.add('scores');
      if (this.matchTimers(now)) { sections.add('matches'); sections.add('scores'); }
      for (const s of this.worldMatches.tick(now)) sections.add(s);
      if (this.roomTimers(now)) sections.add('rooms');
    });
  }

  // ---- matches: stale challenges expire, review debts lapse ----
  private matchTimers(now: number): boolean {
    const M = this.cfg.shop.matches;
    let changed = false;
    for (const c of this.store.all("SELECT id, at FROM challenges WHERE state IN ('open','accepted')")) {
      // a game that is on is played to its end
      if (this.playing.has(String(c.id))) continue;
      if (ms(String(c.at)) + M.challenge_expires_hours * HOUR <= now) { this.store.run("UPDATE challenges SET state = 'expired' WHERE id = ?", String(c.id)); changed = true; }
    }
    for (const o of this.store.all("SELECT id, until FROM owes WHERE state = 'open'")) {
      if (ms(String(o.until)) <= now) { this.store.run("UPDATE owes SET state = 'lapsed' WHERE id = ?", String(o.id)); changed = true; }
    }
    return changed;
  }
  /** A loser who reviews the winner's pull request in time gets the reward. */
  private settleOwes(events: StoredEvent[]): string[] {
    const paid: string[] = [];
    const reviews = events.filter((e) => e.kind === 'approved' || e.kind === 'changes_requested');
    if (!reviews.length) return paid;
    for (const o of this.store.all("SELECT * FROM owes WHERE state = 'open'")) {
      for (const e of reviews) {
        const t = ms(e.at);
        if (t < ms(String(o.at)) || t > ms(String(o.until))) continue;
        const actor = this.ids.payee(this.ids.resolve(e.actor, e.source));
        const author = this.ids.payee(this.ids.resolve(e.subject?.author, e.source));
        if (actor !== o.person || author !== o.to_p) continue;
        this.store.run("UPDATE owes SET state = 'paid' WHERE id = ?", String(o.id));
        const text = `${nameIn(gameName(this.cfg.shop.matches.game))} debt paid: reviewed ${nameIn(this.ids.firstName(String(o.to_p)))}'s ${hasPullRequests(this.cfg) ? 'PR' : 'work'}`;
        if (this.store.appendLedger({ id: `gift:owe:${o.id}`, person: String(o.person), at: e.at, rule: 'review_owed_paid', kind: 'gift', xp: 0, coins: this.cfg.shop.matches.review_reward_coins, text, group_key: null })) paid.push(String(o.person));
        break;
      }
    }
    return paid;
  }
  private roomTimers(now: number): boolean {
    let changed = false;
    for (const r of this.store.all('SELECT room, until FROM rooms WHERE permanent = 0')) if (r.until && ms(String(r.until)) <= now) { this.store.run('DELETE FROM rooms WHERE room = ?', String(r.room)); changed = true; }
    // a room that frees up goes to the first collector who waits for one
    return this.serveRoomQueue(now) || changed;
  }

  /** Collectors who wait for a focus room (rooms:queue), first come first served: one who rents a room keeps it for
   * good, the others get the free rooms in catalog order. True when a room or the queue changed. */
  serveRoomQueue(now: number): boolean {
    const S = this.store;
    const queue = S.kv<string[]>('rooms:queue', []);
    if (!queue.length) return false;
    const wait: string[] = [];
    for (const p of queue) {
      const mine = S.get('SELECT permanent FROM rooms WHERE holder = ?', p);
      if (mine) { if (!Number(mine.permanent)) S.run('UPDATE rooms SET permanent = 1, until = NULL WHERE holder = ?', p); continue; }
      const free = this.cfg.shop.rooms.list.find((r) => !S.get('SELECT 1 FROM rooms WHERE room = ?', r.id));
      if (free) S.run('INSERT INTO rooms (room, holder, from_at, until, permanent) VALUES (?,?,?,NULL,1)', free.id, p, iso(now));
      else wait.push(p);
    }
    if (wait.length === queue.length) return false;
    S.setKv('rooms:queue', wait);
    return true;
  }

  // ---- balances (derived, cached until the ledger or inventory changes; the week's points move on with the hours) ----
  balances(now = this.now()): Map<string, Balance> {
    const key = `${this.store.ledgerSeq()}:${this.store.get('SELECT COUNT(*) AS n, MAX(at) AS m FROM inventory')?.n}:${this.store.kv('tick:waits', '')}:${this.cfg.hash}:${Math.floor(now / HOUR)}`;
    if (this.balanceCache && this.balanceCache.key === key) return this.balanceCache.map;
    const map = new Map<string, Balance>();
    const waits = new Map(this.store.waitRows().map((w) => [w.id, w]));
    const c = this.engine.clock();
    const waitInfo = (id: string) => {
      const w = waits.get(id); if (!w) return null;
      const st = this.engine.waitStatus(w, w.toIdentities.slice(0, this.cfg.rules.waits.max_targets).length, now);
      const end = w.state === 'open' ? now : ms(w.closed_at || iso(now));
      return { open: w.state === 'open', from: w.from, capped: st.now >= st.cap, hours: Math.floor(clockMs(c, ms(w.since), end) / HOUR) };
    };
    const deleted = deleteMarks(this.store), gave = Map.groupBy(given(this.store), (g) => g.payer);
    for (const p of this.ids.players()) map.set(p, deriveBalance(this.cfg, this.store, this.ids, p, now, waitInfo, deleted.get(p) ?? null, gave.get(p)));
    this.balanceCache = { key, map };
    return map;
  }
  /** This week's work that earned nothing, per person, and why (derived, cached until the ledger or events change). */
  notPaid(now = this.now()): Map<string, NotPaidLine[]> {
    const key = `${this.store.ledgerSeq()}:${this.store.eventSeq()}:${this.cfg.hash}:${Math.floor(now / HOUR)}`;
    if (this.notPaidCache && this.notPaidCache.key === key) return this.notPaidCache.map;
    const map = notPaidLines(this, now);
    this.notPaidCache = { key, map };
    return map;
  }

  // ---- privacy ----
  /** A scope's privacy and readers: office.yaml first, then what the source says, then the source default, else restricted. */
  access(source: string | null | undefined, scope: string | null | undefined, follow = true): { privacy: Privacy; readers: Set<string> } {
    const s = this.cfg.sources.find((x) => x.id === source);
    if (!s) {
      // server-made items (gifts, the shop) have no source or the source 'office'; anything else came from a source
      // that is no longer in office.yaml, and nothing says who may read it any more ("when in doubt, restricted")
      return { privacy: !source || source === 'office' ? 'members' : 'private', readers: new Set() };
    }
    const readersOf = (list: string[] | undefined): Set<string> => {
      const out = new Set<string>();
      for (const r of list || []) {
        const p = this.ids.resolve(r) ?? this.ids.resolve(r, s.id);
        if (p) { out.add(p); const o = this.ids.payee(p); if (o) out.add(o); }
      }
      return out;
    };
    const cfgScope = scope ? scopesOf(s).find((x) => x.id === scope) : undefined;
    // GitHub referenced mode scopes a merge to the board that named the PR (data.private: named on private boards
    // only): that board's privacy and readers apply, as they do to the board's own items
    const via = follow && scope && !cfgScope ? privacyFrom(s) : null;
    if (via) return this.access(via, scope, false);
    const fromSource = this.sourceScope(s, scope);
    // office.yaml sets the privacy; without its own readers, the members the source reports for that scope read it
    if (cfgScope?.privacy) return { privacy: cfgScope.privacy, readers: readersOf(cfgScope.readers || fromSource?.readers || s.readers) };
    if (fromSource) return { privacy: fromSource.privacy, readers: readersOf(fromSource.readers) };
    if (s.privacy) return { privacy: s.privacy, readers: readersOf(s.readers) };
    return { privacy: 'private', readers: readersOf(s.readers) };
  }
  private sourceScope(s: SourceConfig, scope: string | null | undefined): ScopeInfo | undefined {
    if (!scope) return undefined;
    return this.store.kv<Record<string, ScopeInfo>>(`scopes:${s.id}`, {})[scope];
  }
  canRead(v: Viewer, source: string | null | undefined, scope: string | null | undefined): boolean {
    const a = this.access(source, scope);
    if (a.privacy === 'public') return true;
    if (a.privacy === 'members') return v.member;
    return !!v.person && v.member && a.readers.has(v.person);
  }
  visibility(source: string | null | undefined, scope: string | null | undefined): 'public' | 'restricted' {
    return this.access(source, scope).privacy === 'private' ? 'restricted' : 'public';
  }

  // ---- config changes from the admin page ----
  overrides(): Overrides { return this.configSource.overrides(this.cfg); }
  saveOverrides(ov: Overrides): void {
    this.configSource.saveOverrides(this.cfg, ov);
    this.reload();
  }
  reload(): void {
    const cfg = this.configSource.reload(this.cfg);
    this.cfg = cfg;
    this.ids = new IdentityMap(cfg, this.store);
    this.engine = new RulesEngine(cfg, this.store, this.ids);
    this.waitEnds.clear();
    this.unseen.clear();
    this.buildConnectors();
    this.balanceCache = null;
    this.notPaidCache = null;
    this.store.tx(() => { this.engine.applyOpening(); bringBack(this); this.syncNews(); });
    this.rescore();
    this.changed(SECTIONS);
    // the manager's admin may have left the world or its list of admins: its token ends, and its proofs go to people
    this.manager.sync();
  }
  /** Pays events that could not pay before (an identity was mapped later). Idempotent. */
  rescore(now = this.now()): number {
    const events = this.store.eventsSince(iso(now - this.cfg.rules.window_days * DAY));
    let n = 0;
    this.store.tx(() => {
      for (const w of this.store.waitRows()) {
        const from = this.ids.payee(this.ids.resolve(w.fromIdentity, w.source));
        if (from !== w.from) this.store.run('UPDATE waits SET from_person = ? WHERE id = ?', from, w.id);
      }
      n = this.engine.scoreEvents(events, now).size;
      this.engine.tick(now);
    });
    return n;
  }
  private syncNews(): void {
    for (const n of this.cfg.whats_new) this.store.run('INSERT INTO news (id, at, kind, title, body, by, state, horizon) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET at=excluded.at, kind=excluded.kind, title=excluded.title, body=excluded.body, by=excluded.by, state=excluded.state, horizon=excluded.horizon',
      n.id, iso(ms(n.at)), n.kind, n.title, n.body ?? null, n.by ?? null, n.state ?? null, n.horizon ?? null);
  }
  /** Server-made feed events (purchases, gifts, matches). */
  gameEvent(e: NormalizedEvent): StoredEvent | null {
    if (this.store.putEvent('office', e, e.id) === 'same') return null;
    return this.store.event('office:' + e.id);
  }
}
