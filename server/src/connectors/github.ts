// GitHub connector (REST API with a token from an environment variable, or through the office's GitHub App).
//   mode repos       - polls the listed repositories: merged PRs, reviews (approved / changes requested), review
//                      requests (open waits on the requested reviewers) and comments. With options.app and no
//                      repos listed, the repositories are the ones the app's installation may read; the app's
//                      webhook (/hooks/github) asks for a sync when something happens, and polling stays the fallback.
//   mode referenced  - checks the pull requests a board source mentions (refs_from: its id, see refs.ts). Pays merges by
//                      the PR author's GitHub login and shares each PR's state with that source (wait closing).
// Recorded mode reads a fixture instead of the network.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { registerConnector, opt, type Connector, type ConnectorContext, type FetchResult, type SyncOutput, type WaitInput, type ScopeInfo } from './types.ts';
import type { NormalizedEvent } from '../types.ts';
import type { GhState, RefOut } from './refs.ts';
import { iso } from '../time.ts';
import { wordsIn } from '../one-line.ts';
import { log, errMsg } from '../log.ts';

const DAY = 86_400_000, WEEK = 7 * DAY, MIN = 60_000;

export interface GhPull {
  number: number; title: string; html_url: string; state: 'open' | 'closed'; merged_at: string | null; closed_at: string | null;
  created_at: string; updated_at: string; user: { login: string } | null; labels?: Array<{ name: string }>;
  requested_reviewers?: Array<{ login: string }>; draft?: boolean; base?: { repo?: { name: string } };
}
export interface GhReview { id: number; user: { login: string } | null; state: string; submitted_at: string; html_url?: string }
interface GhComment { id: number; user: { login: string } | null; created_at: string; html_url: string; issue_url: string; body?: string }
/** A pull request as the GitHub sources keep it: `repo`: the name it goes by in the office. */
export interface RepoItem { repo: string; pull: GhPull; reviews: GhReview[]; requests: Array<{ login: string; at: string }> }
interface Fixture { now?: number; repos?: Record<string, { private?: boolean; pulls: GhPull[]; reviews?: Record<string, GhReview[]>; requests?: Record<string, Array<{ login: string; at: string }>>; comments?: GhComment[] }>; state?: Record<string, GhState> }

class GithubConnector implements Connector {
  readonly id: string;
  readonly type = 'github';
  readonly ownsWaits: boolean;
  private ctx: ConnectorContext;
  private mode: 'repos' | 'referenced';
  private org: string;
  private api: string;
  private fixture: Fixture | null = null;
  private items: RepoItem[] = [];
  private comments: Array<GhComment & { repo: string }> = [];
  private repoPrivate = new Map<string, boolean>();
  private budget = 0;
  private rateLeft = Infinity;
  /** options.app: read through the office's GitHub App (installation tokens). */
  private app: boolean;
  private appRepos: { at: number; names: string[] } | null = null;

  constructor(ctx: ConnectorContext) {
    this.ctx = ctx;
    this.id = ctx.source.id;
    this.mode = opt(ctx, 'mode', 'repos') as 'repos' | 'referenced';
    this.ownsWaits = this.mode === 'repos';
    this.org = opt(ctx, 'org', '') as string;
    this.api = (opt(ctx, 'api_url', 'https://api.github.com') as string).replace(/\/+$/, '');
    this.app = opt<unknown>(ctx, 'app', false) === true;
    if (ctx.source.mode === 'recorded') {
      if (!ctx.source.fixture) throw new Error(`source ${this.id}: recorded mode needs fixture`);
      this.fixture = JSON.parse(readFileSync(resolve(ctx.config.dir, ctx.source.fixture), 'utf8')) as Fixture;
    }
    if (this.mode === 'repos' && !(ctx.source.repos || []).length && !this.app) throw new Error(`source ${this.id}: github repos mode needs repos (or options.app)`);
    if (this.mode === 'referenced' && !opt(ctx, 'refs_from', null)) throw new Error(`source ${this.id}: github referenced mode needs options.refs_from`);
  }

  private repoName(r: string | Record<string, unknown>): string { return typeof r === 'string' ? r : String(r.name ?? r.id); }
  private full(repo: string): string { return repo.includes('/') ? repo : `${this.org}/${repo}`; }

  private async get<T>(path: string): Promise<{ status: number; body: T | null }> {
    if (this.rateLeft < (opt(this.ctx, 'rate_floor', 1500) as number)) throw new Error('GitHub rate limit floor reached');
    this.budget--;
    const ask = (token: string | null): Promise<Response> => fetch(this.api + path, {
      headers: { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'agent-office-server', ...(token ? { authorization: 'Bearer ' + token } : {}) },
      signal: AbortSignal.timeout(15_000),
    });
    const token = this.ctx.freshToken ? await this.ctx.freshToken() : this.ctx.token();
    let res = await ask(token);
    // a GitHub App's installation token that GitHub ended (the app was installed again): a new token, once
    if (res.status === 401 && token && this.ctx.freshToken && this.ctx.tokenRefused) {
      this.ctx.tokenRefused(token);
      const again = await this.ctx.freshToken();
      if (again && again !== token) { await res.body?.cancel().catch(() => {}); this.budget--; res = await ask(again); }
    }
    // no header is no limit (a GitHub Enterprise Server with rate limits off sends none): not a limit of 0
    const header = res.headers.get('x-ratelimit-remaining');
    const left = header === null || header.trim() === '' ? NaN : Number(header);
    if (Number.isFinite(left)) this.rateLeft = left;
    if (res.status === 403 || res.status === 429) throw new Error(`GitHub refused (HTTP ${res.status})`);
    if (!res.ok) return { status: res.status, body: null };
    return { status: res.status, body: (await res.json()) as T };
  }

  // ---- repos mode ----
  async fetchSince(cursor: string | null): Promise<FetchResult> {
    if (this.mode === 'referenced') { await this.checkReferenced(); return { items: [], cursor: iso(this.ctx.now()) }; }
    const now = this.ctx.now();
    const items: RepoItem[] = [];
    const comments: Array<GhComment & { repo: string }> = [];
    if (this.fixture) {
      for (const [repo, r] of Object.entries(this.fixture.repos || {})) {
        this.repoPrivate.set(repo, !!r.private);
        for (const p of r.pulls) items.push({ repo, pull: p, reviews: r.reviews?.[p.number] || [], requests: r.requests?.[p.number] || [] });
        for (const c of r.comments || []) comments.push({ ...c, repo });
      }
    } else {
      this.budget = opt(this.ctx, 'max_calls_per_sync', 200) as number;
      const listed = this.ctx.source.repos || [];
      const repos = (listed.length || !this.app ? listed : await this.installationRepos()).map((r) => this.repoName(r as string | Record<string, unknown>));
      // the repositories read longest ago go first, each from its own last full read: when the call budget runs out,
      // the rest go first at the next sync, and nothing changed in between is missed
      const readKey = `github:read:${this.id}`, readAt = this.ctx.store.kv<Record<string, string>>(readKey, {});
      const order = [...repos].sort((a, b) => (readAt[a] || '').localeCompare(readAt[b] || ''));
      const read: Record<string, string> = {};
      let full = 0;
      for (const repo of order) {
        if (readAt[repo]) read[repo] = readAt[repo];
        // a repository is read whole (its pull requests and comments) or left for the next sync
        if (this.budget < 2) continue;
        // from its last full read (a little before); a repository never read: a week back
        const since = readAt[repo] ? Date.parse(readAt[repo]) - 5 * MIN : now - WEEK;
        let whole = true;
        try {
          if (!this.repoPrivate.has(repo)) { const info = await this.get<{ private: boolean }>(`/repos/${this.full(repo)}`); if (info.body) this.repoPrivate.set(repo, info.body.private); }
          for (let page = 1; page <= 5; page++) {
            if (this.budget <= 0) { whole = false; break; }
            const res = await this.get<GhPull[]>(`/repos/${this.full(repo)}/pulls?state=all&sort=updated&direction=desc&per_page=50&page=${page}`);
            const list = res.body || [];
            let older = false;
            for (const p of list) {
              if (Date.parse(p.updated_at) < since) { older = true; break; }
              const rv = await this.get<GhReview[]>(`/repos/${this.full(repo)}/pulls/${p.number}/reviews?per_page=100`);
              let requests: Array<{ login: string; at: string }> = [];
              if (p.state === 'open' && (p.requested_reviewers || []).length) {
                const evs = await this.get<Array<{ event: string; created_at: string; requested_reviewer?: { login: string } }>>(`/repos/${this.full(repo)}/issues/${p.number}/events?per_page=100`);
                requests = (evs.body || []).filter((e) => e.event === 'review_requested' && e.requested_reviewer).map((e) => ({ login: e.requested_reviewer!.login, at: e.created_at }));
              }
              items.push({ repo, pull: p, reviews: rv.body || [], requests });
            }
            if (older || list.length < 50) break;
          }
          if (opt(this.ctx, 'comments', true)) {
            const cs = await this.get<GhComment[]>(`/repos/${this.full(repo)}/issues/comments?since=${iso(since)}&per_page=100`);
            for (const c of cs.body || []) comments.push({ ...c, repo });
          }
          // to the millisecond: a sync soon after another (a webhook's) still puts the ones it read last
          if (whole) { read[repo] = new Date(now).toISOString(); full++; }
        } catch (e) { log.warn('github: repo read failed', { source: this.id, repo, error: errMsg(e) }); }
      }
      this.ctx.store.setKv(readKey, read);
      if (full < order.length) log.info('github: the call budget ran out; the other repositories are read first at the next sync', { source: this.id, read: full, repos: order.length, max_calls_per_sync: opt(this.ctx, 'max_calls_per_sync', 200) });
    }
    // keep every PR seen in the window (open waits need the full list of open PRs)
    const S = this.ctx.store;
    for (const it of items) S.putRaw(this.id, `pr:${it.repo}#${it.pull.number}`, it.pull.updated_at, it);
    S.dropRawBefore(this.id, iso(now - 30 * DAY));
    this.items = S.raws(this.id).filter((r) => r.id.startsWith('pr:')).map((r) => r.json as RepoItem);
    this.comments = comments;
    return { items, cursor: iso(now) };
  }

  /** The installation's repositories (asked again every 10 minutes): a short name inside the org, else owner/name. */
  private async installationRepos(): Promise<string[]> {
    if (this.appRepos && this.ctx.now() - this.appRepos.at < 10 * MIN) return this.appRepos.names;
    const names: string[] = [];
    for (let page = 1; page <= 10 && this.budget > 0; page++) {
      const res = await this.get<{ repositories?: Array<{ name: string; full_name: string; private?: boolean; owner?: { login: string } }> }>(`/installation/repositories?per_page=100&page=${page}`);
      // a failed answer is not "no repositories": the sync fails (and says so) instead of keeping an empty list
      if (!res.body) throw new Error(`GitHub did not list the installation's repositories (HTTP ${res.status})`);
      const list = res.body.repositories || [];
      for (const r of list) {
        const name = this.org && r.owner?.login?.toLowerCase() === this.org.toLowerCase() ? r.name : r.full_name;
        names.push(name);
        this.repoPrivate.set(name, !!r.private);
      }
      if (list.length < 100) break;
    }
    this.appRepos = { at: this.ctx.now(), names };
    return names;
  }

  normalize(item: unknown): NormalizedEvent[] { return pullEvents(item as RepoItem, { fixLabel: opt(this.ctx, 'fix_label', null) as string | null, reviews: opt(this.ctx, 'reviews', true) }); }

  analyze(now: number): SyncOutput {
    if (this.mode === 'referenced') return this.referencedOutput(now);
    const events = this.items.flatMap((it) => this.normalize(it));
    for (const c of this.comments) {
      if (!c.user) continue;
      const n = c.issue_url.split('/').pop();
      events.push({ id: `comment:${c.id}`, kind: 'reply', at: iso(Date.parse(c.created_at)), actor: 'github:' + c.user.login, scope: c.repo,
        subject: { kind: 'pull_request', ref: `${c.repo}#${n}`, url: c.html_url }, text: `Commented on ${c.repo}#${n}` });
    }
    const waits = reviewWaits(this.items);
    const scopes: ScopeInfo[] = [...this.repoPrivate].map(([id, priv]) => ({ id, privacy: priv ? 'private' : 'members', open: !priv }));
    return { events, waits, scopes, stats: { pulls: this.items.length, open_waits: waits.length } };
  }

  // ---- referenced mode ----
  private candidates(key: string, e: RefOut | undefined): string[] {
    const [repo] = key.split('#');
    const aliases = opt(this.ctx, 'repo_aliases', {}) as Record<string, string>;
    const prefix = opt(this.ctx, 'repo_prefix', '') as string;
    const list = [...(e?.repos || [])];
    const a = aliases[repo.toLowerCase()];
    if (a) list.push(a);
    list.push(repo);
    if (prefix && !repo.startsWith(prefix)) list.push(prefix + repo);
    return [...new Set(list)];
  }

  private async checkReferenced(): Promise<void> {
    const S = this.ctx.store, now = this.ctx.now(), win = now - WEEK;
    const from = opt(this.ctx, 'refs_from', '') as string;
    if (this.fixture) {
      if (this.fixture.state) S.setKv('github:state', this.fixture.state);
      return;
    }
    const refs = S.kv<RefOut[]>(`refs:${from}`, []);
    const state = S.kv<Record<string, GhState>>('github:state', {});
    const perRun = opt(this.ctx, 'per_sync', 60) as number;
    this.budget = perRun * 2;
    const due = refs.filter((e) => e.last >= win - WEEK && !e.key.startsWith('#')).map((e) => {
      const g = state[e.key];
      const rank = !g ? 0 : g.merged && !g.mt ? 1 : g.st === 'open' ? (now - (g.at || 0) > 30 * MIN ? 2 : 9) : g.merged ? 9 : now - (g.at || 0) > DAY ? 3 : 9;
      return { e, rank };
    }).filter((x) => x.rank < 9).sort((a, b) => a.rank - b.rank || (a.rank === 0 ? b.e.last - a.e.last : (state[a.e.key]?.at || 0) - (state[b.e.key]?.at || 0))).slice(0, perRun);
    const conc = opt(this.ctx, 'concurrency', 6) as number;
    let i = 0;
    const worker = async (): Promise<void> => {
      while (i < due.length && this.budget > 0) {
        const { e } = due[i++];
        try { state[e.key] = await this.readPr(e.key, e, state[e.key]); }
        catch (err) { log.warn('github: PR read stopped', { source: this.id, error: errMsg(err) }); this.budget = 0; }
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, conc) }, worker));
    S.setKv('github:state', state);
  }

  private async readPr(key: string, e: RefOut, old: GhState | undefined): Promise<GhState> {
    const n = key.split('#')[1], now = this.ctx.now();
    for (const repo of this.candidates(key, e)) {
      const r = await this.get<GhPull>(`/repos/${this.full(repo)}/pulls/${n}`);
      if (!r.body) continue;
      const p = r.body;
      const st: GhState = { merged: !!p.merged_at, login: p.user?.login ?? null, mt: p.merged_at ? Date.parse(p.merged_at) : undefined, st: p.merged_at ? 'merged' : p.state, r: repo, at: now, closedAt: p.closed_at ? Date.parse(p.closed_at) : undefined, ap: old?.ap };
      if (e.wantReviews && p.state === 'open') {
        const rv = await this.get<GhReview[]>(`/repos/${this.full(repo)}/pulls/${n}/reviews?per_page=100`);
        st.ap = (rv.body || []).filter((x) => x.state === 'APPROVED' && x.user).map((x) => [x.user!.login, Date.parse(x.submitted_at)] as [string, number]);
      }
      return st;
    }
    // every candidate said no: a readable repo means the PR does not exist, else the repo is out of reach
    const probe = await this.get<unknown>(`/repos/${this.full(this.candidates(key, e)[0])}`);
    return probe.body ? { merged: false, missing: true, at: now } : { na: true, at: now };
  }

  private referencedOutput(now: number): SyncOutput {
    const S = this.ctx.store, win = now - WEEK;
    const from = opt(this.ctx, 'refs_from', '') as string;
    const refs = new Map(S.kv<RefOut[]>(`refs:${from}`, []).map((e) => [e.key, e]));
    const state = S.kv<Record<string, GhState>>('github:state', {});
    const events: NormalizedEvent[] = [];
    for (const [key, g] of Object.entries(state)) {
      if (!g.merged || !g.mt || !g.login || g.mt < win || g.mt > now) continue;
      const e = refs.get(key);
      events.push({ id: `merged:${key}`, kind: 'merged', at: iso(g.mt), actor: 'github:' + g.login, scope: e?.board, data: { private: e?.private ?? false },
        subject: { kind: 'pull_request', ref: key, url: g.r && this.org ? `https://github.com/${this.org}/${g.r}/pull/${key.split('#')[1]}` : undefined, author: 'github:' + g.login }, text: `Merged ${key}` });
    }
    return { events, stats: { tracked: Object.keys(state).length, merged: events.length } };
  }
}

// ---- what a pull request says, the same for the polling source here and for GitHub's messages (github-hook.ts) ----
/** The events of one pull request: its merge (and a fix, by its label), its reviews and the reviews asked for. */
export function pullEvents(it: RepoItem, o: { fixLabel: string | null; reviews: boolean }): NormalizedEvent[] {
  const p = it.pull, ref = `${it.repo}#${p.number}`, out: NormalizedEvent[] = [];
  const author = p.user ? 'github:' + p.user.login : undefined;
  const subject = { kind: 'pull_request' as const, ref, title: p.title, url: p.html_url, author };
  if (p.merged_at) {
    out.push({ id: `merged:${ref}`, kind: 'merged', at: iso(Date.parse(p.merged_at)), actor: author, scope: it.repo, subject, text: `Merged ${ref}` });
    if (o.fixLabel && (p.labels || []).some((l) => l.name === o.fixLabel)) out.push({ id: `fix:${ref}`, kind: 'fix_shipped', at: iso(Date.parse(p.merged_at)), actor: author, scope: it.repo, subject, text: `Customer fix ${ref}` });
  }
  if (o.reviews) for (const r of it.reviews) {
    if (!r.user || !r.submitted_at) continue;
    const kind = r.state === 'APPROVED' ? 'approved' : r.state === 'CHANGES_REQUESTED' ? 'changes_requested' : null;
    if (!kind) continue;
    out.push({ id: `review:${r.id}`, kind, at: iso(Date.parse(r.submitted_at)), actor: 'github:' + r.user.login, scope: it.repo, subject, text: kind === 'approved' ? `Approved ${ref}` : `Changes requested on ${ref}` });
  }
  for (const q of it.requests) out.push({ id: `request:${ref}:${q.login}:${q.at}`, kind: 'review_requested', at: iso(Date.parse(q.at)), actor: author, targets: ['github:' + q.login], scope: it.repo, subject, text: `Review asked on ${ref}` });
  return out;
}

/** The open waits of pull requests: a requested reviewer who has not reviewed since the request, on an open one. */
export function reviewWaits(items: RepoItem[]): WaitInput[] {
  const waits: WaitInput[] = [];
  for (const it of items) {
    const p = it.pull;
    if (p.state !== 'open' || p.draft) continue;
    const still = new Set((p.requested_reviewers || []).map((r) => r.login));
    for (const q of it.requests) {
      if (!still.has(q.login)) continue;
      const reviewed = it.reviews.some((r) => r.user?.login === q.login && Date.parse(r.submitted_at) > Date.parse(q.at));
      if (reviewed || !p.user) continue;
      const ref = `${it.repo}#${p.number}`;
      const id = `${ref}@${q.login}`;
      if (waits.some((w) => w.id === id)) continue;
      waits.push({ id, from: 'github:' + p.user.login, to: ['github:' + q.login], since: Date.parse(q.at), kind: 'review', scope: it.repo,
        subject: { kind: 'pull_request', ref, title: p.title, url: p.html_url }, text: `Review ${ref}: ${wordsIn(p.title)}`.slice(0, 140), refs: [ref], reply_to: null });
    }
  }
  return waits;
}

registerConnector('github', (ctx) => new GithubConnector(ctx));
