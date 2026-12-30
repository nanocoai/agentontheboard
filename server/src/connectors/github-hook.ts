// GitHub tells the office (a webhook): no GitHub App, no token, and no access to code. GitHub posts a message to
// /hooks/github for each pull request and review, of one repository or of a whole organization. Whoever runs that
// repository sets it up on GitHub's page with two things from the office's admin page: the address, and a secret that
// this server made (secrets.ts). A hosted office reads GitHub this way, and so may any office that GitHub can reach:
//
//   sources:
//     - id: github
//       type: github-hook
//       options: { org: example-org, fix_label: customer-fix, private_titles: false }   # each one may be left out
//
// What a pull request says here is what the polling source says of it (github.ts pullEvents and reviewWaits): merges,
// reviews, reviews asked for, and the waits on whoever was asked. Of a message the office keeps the pull request's
// number, title, address, labels, names and times; never its text, a comment's text, or code.
//
// GitHub promises neither an order nor that a message comes once. Each message carries the pull request as it was then,
// with the time of its last change (updated_at): the newest one is how it is, and an older one only adds what it alone
// knows (who was asked, and when). A merge stays. Every event has the id that GitHub's own numbers give it, so the same
// message again changes nothing. A repository is known by its number: renamed, its pull requests keep the name they came
// with, and nothing pays twice.
import { randomBytes } from 'node:crypto';
import { registerConnector, opt, type Connector, type ConnectorContext, type FetchResult, type SyncOutput, type ScopeInfo } from './types.ts';
import { pullEvents, reviewWaits, type GhPull, type GhReview, type RepoItem } from './github.ts';
import { HOOK_READS } from '../gh-line.ts';
import { verifySignature } from '../github-app.ts';
import type { SecretStore } from '../secrets.ts';
import type { NormalizedEvent } from '../types.ts';
import type { Office } from '../office.ts';
import { sha256 } from '../web.ts';
import { iso } from '../time.ts';
import { log } from '../log.ts';

const HOUR = 3_600_000, DAY = 24 * HOUR;
/** How long a pull request is kept after its last change (as the polling source keeps it), and so the oldest message that
 *  is read: a copy from before cannot bring back how a forgotten pull request was. */
const KEEP_MS = 30 * DAY;
const READ = new Set<string>(HOOK_READS);
/** The webhooks whose hello is kept (one for each repository, or one for an organization), and a pull request's reviews. */
const MOST_HOOKS = 100, MOST_REVIEWS = 300;
/** How much of a list in a message is read at all. A pull request has a few reviewers; a signed message has room for
 *  thousands (1 MB), and whoever has the secret can write it. */
const MOST_ASKED = 30, MOST_LABELS = 100, MOST_EVENTS = 100;
/** The accounts that are remembered although they are nobody in the office, and the repositories that are known. When there
 *  are so many, a new stranger goes by the login in the message and nothing is written about them, and a new repository is
 *  not read: made-up names fill an office once, and then they cost it nothing. */
export const MOST_STRANGERS = 2000, MOST_REPOS = 2000;
/** The messages of one day (UTC) that an office reads (options.messages_a_day): a company of a thousand people sends a few
 *  thousand. Each one may leave a hundred rows that stay, and who holds the secret can sign what they like. */
export const MOST_A_DAY = 10_000;

type Doc = Record<string, unknown>;
interface Request { login: string; at: string }
/** A pull request as it is kept: what the office shows of it. `rid`: its repository's number. `asked`: people who are
 *  asked for a review although no message said so (they were asked before the webhook was there, or the message was
 *  lost), since the office knows it: they wait, and it is no event. */
interface KeptPull extends RepoItem { rid: number; asked: Request[] }
/** A repository: its address part now (owner/name), whether it is private, and the names it had here, the one in use first.
 *  `at`: GitHub's time (ms) of the message that said so last: an older one never changes it. */
interface KeptRepo { full: string; private: boolean; names: string[]; at: number }

/** What the source knows of GitHub's messages (the admin page and the hub's steps show it). */
export interface HookState {
  /** The webhooks that said hello, by GitHub's number of each: where it is, and the events it sends. */
  hooks: Record<string, { at: string; of: string; org: boolean; events: string[] }>;
  first: string | null;
  last: { at: string; event: string; repo: string | null } | null;
  /** The account whose repositories go by their short names (options.org, else the first one a message came from). */
  home: { id: number; login: string } | null;
  /** Whether the titles of private repositories are shown (options.private_titles) as the kept scopes say it. */
  shown: boolean;
  /** How many messages were read on the day of the last one (UTC). */
  day: { on: string; n: number } | null;
}
/** What an office knows before the first message: a new object each time, as an office writes into its own (several offices
 *  run in one process). */
const nothing = (): HookState => ({ hooks: {}, first: null, last: null, home: null, shown: false, day: null });

const obj = (v: unknown): Doc => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Doc) : {});
/** A list of a message, cut before anything looks at what is in it. */
const list = (v: unknown, most: number): Doc[] => (Array.isArray(v) ? v.slice(0, most).map(obj) : []);
const str = (v: unknown, most = 300): string => (typeof v === 'string' ? v.slice(0, most) : '');
const num = (v: unknown): number => (Number.isSafeInteger(v) && Number(v) > 0 ? Number(v) : 0);
/** A time of GitHub's as it wrote it, or null. */
const time = (v: unknown): string | null => (typeof v === 'string' && v.length < 40 && Number.isFinite(Date.parse(v)) ? v : null);
/** When GitHub wrote a message, by the newest time of its own in it (ms), or 0: none is there. A message carries what it
 *  tells of as it was then, so of two messages about one repository the later one says how it is. */
const written = (doc: Doc): number => Math.max(0, ...[obj(doc.pull_request).updated_at, obj(doc.review).submitted_at, obj(doc.comment).created_at, obj(doc.issue).updated_at, obj(doc.hook).updated_at, obj(doc.repository).updated_at].map((v) => { const t = time(v); return t ? Date.parse(t) : 0; }));
/** A login as it comes in a message: also a company's managed ones (name_company) and an app's (name[bot]). */
const LOGIN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}(?:\[bot\])?$/;
const FULL_NAME = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export class GithubHook implements Connector {
  readonly id: string;
  readonly type = 'github-hook';
  readonly push = true;
  readonly ownsWaits = true;
  private ctx: ConnectorContext;
  /** The people's GitHub accounts, as numbers (identities.github_id): a login can be renamed, and then be somebody else's. */
  private byNumber = new Map<string, string[]>();
  private byLogin = new Map<string, string[]>();
  private droppedAt = 0;
  /** How many strangers are remembered (counted when it is asked first after a clean-up). */
  private strangers: number | null = null;

  constructor(ctx: ConnectorContext) {
    this.ctx = ctx;
    this.id = ctx.source.id;
    for (const p of ctx.config.people) {
      const of = (ns: string): string[] => { const v = p.identities?.[ns]; return (v == null ? [] : Array.isArray(v) ? v : [v]).map(String); };
      const logins = of('github'), numbers = of('github_id');
      if (logins.length) for (const n of numbers) this.byNumber.set(n, logins);
      for (const l of logins) this.byLogin.set(l.toLowerCase(), numbers);
    }
    // the admin (or office.yaml) changed what is shown of private repositories: what is kept says so too, at once
    const s = this.state(), shown = this.showsPrivate();
    if (s.shown !== shown) {
      ctx.store.setKv(`scopes:${this.id}`, Object.fromEntries(this.repos().flatMap((r) => this.scopes(r)).map((x) => [x.id, x])));
      ctx.store.setKv(this.key, { ...s, shown });
    }
  }

  // ---- what is kept ----
  private get key(): string { return `github-hook:${this.id}`; }
  state(): HookState { return { ...nothing(), ...this.ctx.store.kv<Partial<HookState>>(this.key, {}) }; }
  private kept<T>(id: string): T | null {
    const r = this.ctx.store.get('SELECT json FROM raw_items WHERE source = ? AND id = ?', this.id, id);
    return r ? (JSON.parse(String(r.json)) as T) : null;
  }
  /** The repositories that GitHub told of, by their numbers. */
  repos(): KeptRepo[] { return this.ctx.store.all("SELECT json FROM raw_items WHERE source = ? AND id LIKE 'repo:%' ORDER BY id", this.id).map((r) => JSON.parse(String(r.json)) as KeptRepo); }
  /** How many rows of one kind there are, by the table's own index (`and`: only some of them). */
  private count(kind: 'repo' | 'account', and = ''): number { return Number(this.ctx.store.get(`SELECT COUNT(*) AS n FROM raw_items WHERE source = ? AND id > ? AND id < ? ${and}`, this.id, `${kind}:`, `${kind};`)?.n ?? 0); }
  /** Whether everybody in the office may read the titles of private repositories' pull requests. */
  showsPrivate(): boolean { return opt<unknown>(this.ctx, 'private_titles', false) === true; }
  private scopes(r: KeptRepo): ScopeInfo[] { return r.names.map((id) => ({ id, privacy: r.private && !this.showsPrivate() ? 'private' : 'members', open: !r.private })); }

  // ---- the message ----
  /** Whether GitHub signed these bytes with the office's secret (X-Hub-Signature-256), in constant time. */
  signed(raw: Buffer, signature: string | undefined): boolean { return verifySignature(this.ctx.secret() || '', raw, signature); }

  private today(s: HookState, now: number): number { return s.day?.on === iso(now).slice(0, 10) ? s.day.n : 0; }
  /** The words for a message after the last one that the office reads today, or null. (The count is in the row that every
   *  message writes anyway: it costs nothing, and stays when the office sleeps.) */
  enough(now: number): string | null {
    const most = opt<number>(this.ctx, 'messages_a_day', MOST_A_DAY);
    return this.today(this.state(), now) < most ? null : `This office reads ${most.toLocaleString('en')} messages from GitHub a day, and today it had them all. Redeliver this one tomorrow.`;
  }

  /** What a message says, taken in: the events, the waits of its pull request and the repository's privacy; null when it
   *  says nothing the office keeps. Run it in one transaction with what is made of it. */
  take(event: string, body: unknown, now = this.ctx.now()): SyncOutput | null {
    const doc = obj(body), at = iso(now), repo = READ.has(event) ? this.repo(obj(doc.repository), written(doc)) : null;
    if (!READ.has(event)) return null;
    const s = this.state();
    s.first ??= at;
    s.last = { at, event, repo: repo?.kept.full ?? null };
    s.day = { on: at.slice(0, 10), n: this.today(s, now) + 1 };
    if (event === 'ping') this.hello(s, doc, at, repo?.kept.full ?? null);
    this.ctx.store.setKv(this.key, s);
    if (!repo) return null;
    const scopes = this.scopes(repo.kept), said = this.said(event, doc, repo, now);
    if (now - this.droppedAt > HOUR) { this.droppedAt = now; this.forget(now); }
    return said ? { ...said, scopes } : { events: [], scopes };
  }

  /** What nobody needs any more goes: a pull request thirty days after its last change, and a stranger thirty days after
   *  they were here last. A stranger's rows have the time they were seen, those of somebody in the office have none and
   *  stay: who is one of them can have changed since (an admin said whose a login is, or somebody left). */
  private forget(now: number): void {
    const S = this.ctx.store;
    for (const r of S.all("SELECT id, updated_at, json FROM raw_items WHERE source = ? AND id > 'account:' AND id < 'account;'", this.id)) {
      const name = (JSON.parse(String(r.json)) as { login: string }).login, ours = this.ours(name);
      if (ours !== (r.updated_at == null)) this.dated(String(r.id), name, ours ? null : iso(now));
    }
    S.dropRawBefore(this.id, iso(now - KEEP_MS));
    this.strangers = null;
  }

  /** GitHub's hello after a webhook was made: where it is, and which events it sends. */
  private hello(s: HookState, doc: Doc, at: string, repo: string | null): void {
    const hook = obj(doc.hook), n = num(doc.hook_id) || num(hook.id), org = str(obj(doc.organization).login, 100);
    const ofOrg = str(hook.type) === 'Organization' || (!repo && !!org);
    const events = (Array.isArray(hook.events) ? hook.events.slice(0, MOST_EVENTS) : []).map((e) => str(e, 60)).filter(Boolean);
    s.hooks[String(n)] = { at, of: ofOrg ? org : repo ?? org, org: ofOrg, events };
    const old = Object.entries(s.hooks).sort((a, b) => b[1].at.localeCompare(a[1].at)).slice(MOST_HOOKS);
    for (const [k] of old) delete s.hooks[k];
  }

  /** The repository of a message (`at`: when GitHub wrote it), kept under its number. Its name in the office is short in
   *  the office's own account, and one that no other repository had. Messages come late, twice and in any order: any one
   *  makes a repository private at once, and only one that GitHub wrote later than all that is known makes it public
   *  again, or gives it another name (too strict for a moment is put right by the next message; a title that was shown
   *  is not). */
  private repo(r: Doc, at: number): { id: number; name: string; kept: KeptRepo } | null {
    const id = num(r.id), old = id ? this.kept<KeptRepo>(`repo:${id}`) : null, later = !old || at > old.at;
    const full = later ? str(r.full_name) : old.full, priv = r.private !== false || (!later && old.private);
    if (!id || !FULL_NAME.test(str(r.full_name))) return null;
    if (!old && this.count('repo') >= MOST_REPOS) return null;
    if (old && old.full === full && old.private === priv && !later) return { id, name: old.names[0], kept: old };
    let names = old?.names ?? [];
    if (!old || old.full !== full) {
      const taken = new Set(this.ctx.store.all("SELECT id, json FROM raw_items WHERE source = ? AND id LIKE 'repo:%'", this.id)
        .filter((x) => x.id !== `repo:${id}`).flatMap((x) => (JSON.parse(String(x.json)) as KeptRepo).names.map((n) => n.toLowerCase())));
      let name = this.atHome(obj(r.owner), full) ? full.split('/')[1] : full;
      if (taken.has(name.toLowerCase())) name = full;
      for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${full}-${n}`;
      names = [name, ...names.filter((n) => n !== name)].slice(0, 20);
    }
    const kept: KeptRepo = { full, private: priv, names, at: Math.max(at, old?.at ?? 0) };
    // (no time in its row: a repository stays when old pull requests go)
    this.ctx.store.putRaw(this.id, `repo:${id}`, null, kept);
    return { id, name: names[0], kept };
  }
  private atHome(owner: Doc, full: string): boolean {
    const org = opt(this.ctx, 'org', '') as string, login = full.split('/')[0];
    if (org) return same(org, login);
    const s = this.state();
    if (!s.home) { s.home = { id: num(owner.id), login }; this.ctx.store.setKv(this.key, s); }
    return s.home.id ? s.home.id === num(owner.id) : same(s.home.login, login);
  }

  /** Who a GitHub account is, as the name the office knows it by. An account is its number: it keeps the name it had here
   *  first, whatever it is called now. A login can be free again and go to somebody else, so it belongs to the first account
   *  that did something here with it, or whose number the person's identities have; another account with the same login goes
   *  by it and its number, and is nobody until an admin (or GitHub) says who it is. Of accounts that are nobody here only
   *  so many are remembered; one more goes by the login that it has now. */
  private who(u: unknown): string | null {
    const login = str(obj(u).login, 120), n = num(obj(u).id);
    if (!LOGIN.test(login)) return null;
    if (!n) return login;
    const known = this.byNumber.get(String(n));
    if (known) return known.find((l) => same(l, login)) ?? known[0];
    const id = `account:${n}`, at = this.ctx.now(), row = this.ctx.store.get('SELECT updated_at, json FROM raw_items WHERE source = ? AND id = ?', this.id, id);
    if (row) {
      const { login: name } = JSON.parse(String(row.json)) as { login: string };
      // (a stranger who is here again: written down once a day)
      if (row.updated_at != null && at - Date.parse(String(row.updated_at)) > DAY) this.dated(id, name, iso(at));
      return name;
    }
    const key = login.toLowerCase(), free = !this.byLogin.get(key)?.length && !this.kept(`login:${key}`), name = free ? login : `${login}.${n}`;
    const ours = this.ours(name);
    if (!ours) {
      this.strangers ??= this.count('account', 'AND updated_at IS NOT NULL');
      if (this.strangers >= MOST_STRANGERS) return name;
      this.strangers++;
    }
    // (no time in the rows of somebody in the office: what an old message says of them counts as long as the office)
    this.ctx.store.putRaw(this.id, id, ours ? null : iso(at), { login: name });
    if (free) this.ctx.store.putRaw(this.id, `login:${key}`, ours ? null : iso(at), { n });
    return name;
  }
  /** Whether a name that the office knows an account by is one of its people's. */
  private ours(name: string): boolean { return this.byLogin.has(name.toLowerCase()); }
  /** The time in an account's rows: its own, and that of the login it holds. */
  private dated(id: string, name: string, at: string | null): void {
    this.ctx.store.run('UPDATE raw_items SET updated_at = ? WHERE source = ? AND id IN (?, ?)', at, this.id, id, `login:${name.toLowerCase()}`);
  }

  private said(event: string, doc: Doc, repo: { id: number; name: string }, now: number): Omit<SyncOutput, 'scopes'> | null {
    if (event === 'issue_comment') return this.comment(doc, repo);
    if (event !== 'pull_request' && event !== 'pull_request_review') return null;
    const p = obj(doc.pull_request), n = num(p.number), changed = time(p.updated_at);
    if (!n || !changed || Date.parse(changed) < now - KEEP_MS) return null;
    const id = `pr:${repo.id}#${n}`, old = this.kept<KeptPull>(id);
    const it = this.pull(old, repo, doc, p, changed, event);
    this.ctx.store.putRaw(this.id, id, iso(Date.parse(it.pull.updated_at)), it);
    const ref = `${it.repo}#${n}`, waits = reviewWaits([{ ...it, requests: [...it.requests, ...it.asked] }]);
    const why = it.pull.merged_at ? 'merged' : it.pull.state === 'closed' ? 'closed' : 'answered', at = Date.parse(it.pull.updated_at);
    return {
      events: pullEvents(it, { fixLabel: opt(this.ctx, 'fix_label', null) as string | null, reviews: opt(this.ctx, 'reviews', true) }),
      // the waits of this pull request only; whoever was asked and does not wait on it any more is let go at its time
      waits, waits_of: ref,
      closed: [...new Set([...it.requests, ...it.asked].map((q) => q.login))].filter((l) => !waits.some((w) => w.id === `${ref}@${l}`)).map((l) => ({ id: `${ref}@${l}`, why, at })),
    };
  }

  /** The pull request after a message: the newest state, and everything any message knew of who was asked and who
   *  answered. */
  private pull(old: KeptPull | null, repo: { id: number; name: string }, doc: Doc, p: Doc, changed: string, event: string): KeptPull {
    const action = str(doc.action, 60), t = Date.parse(changed), before = old ? Date.parse(old.pull.updated_at) : -Infinity;
    const newer = t > before, tie = t === before;
    const login = (u: unknown): { login: string } | null => { const l = this.who(u); return l ? { login: l } : null; };
    const listed = list(p.requested_reviewers, MOST_ASKED).map((u) => this.who(u)).filter((l): l is string => !!l);
    const now: GhPull = {
      number: num(p.number), title: str(p.title), html_url: str(p.html_url, 500), state: p.state === 'closed' ? 'closed' : 'open',
      merged_at: time(p.merged_at), closed_at: time(p.closed_at), created_at: time(p.created_at) ?? changed, updated_at: changed,
      user: login(p.user), labels: list(p.labels, MOST_LABELS).map((l) => ({ name: str(l.name, 100) })).filter((l) => l.name), draft: p.draft === true,
    };
    const pull: GhPull = old && !newer && !tie ? { ...old.pull } : { ...now };
    // two messages of the same second: closed is later than open, unless this one opened it again
    if (tie && old?.pull.state === 'closed' && action !== 'reopened') { pull.state = 'closed'; pull.closed_at ??= old.pull.closed_at; }
    pull.merged_at ??= now.merged_at ?? old?.pull.merged_at ?? null;
    if (pull.merged_at) pull.state = 'closed';

    // who is asked now: the newest message's list; of two in the same second, both lists, without the one who is off it
    const asked = event === 'pull_request' ? this.who(doc.requested_reviewer) : null;
    const reviewer = event === 'pull_request_review' ? this.who(obj(doc.review).user) : null;
    let on = newer || !old ? listed : tie ? [...(old.pull.requested_reviewers ?? []).map((r) => r.login), ...listed] : (old.pull.requested_reviewers ?? []).map((r) => r.login);
    if (newer || tie) {
      if (action === 'review_requested' && asked) on = [...on, asked];
      const off = action === 'review_request_removed' ? asked : action === 'submitted' ? reviewer : null;
      if (off) on = on.filter((l) => !same(l, off));
    }
    on = on.filter((l, i) => on.findIndex((x) => same(x, l)) === i).slice(0, MOST_ASKED);
    pull.requested_reviewers = on.map((l) => ({ login: l }));

    const requests = [...(old?.requests ?? [])];
    if (action === 'review_requested' && asked && !requests.some((q) => same(q.login, asked) && q.at === changed)) requests.push({ login: asked, at: changed });
    requests.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    const reviews = this.reviews(old?.reviews ?? [], event, action, obj(doc.review));
    // asked, and no message said when: since the office knows it (one that says when takes its place)
    const answered = (l: string, at: string): boolean => reviews.some((r) => !!r.user && same(r.user.login, l) && Date.parse(r.submitted_at) > Date.parse(at));
    const open = (qs: Request[], l: string): boolean => qs.some((q) => same(q.login, l) && !answered(l, q.at));
    const waiting = (old?.asked ?? []).filter((q) => on.some((l) => same(l, q.login)) && !answered(q.login, q.at) && !open(requests, q.login));
    for (const l of on) if (!open(requests, l) && !open(waiting, l)) waiting.push({ login: l, at: changed });
    return { rid: repo.id, repo: old?.repo ?? repo.name, pull, reviews, requests: requests.slice(-200), asked: waiting };
  }

  /** The reviews with this message's: each one once, by its number; one that was dismissed stays so. */
  private reviews(old: GhReview[], event: string, action: string, r: Doc): GhReview[] {
    const id = num(r.id), at = time(r.submitted_at), who = this.who(r.user);
    if (event !== 'pull_request_review' || !id || !at || !who) return old;
    const had = old.find((x) => x.id === id);
    const state = action === 'dismissed' || had?.state === 'DISMISSED' ? 'DISMISSED' : str(r.state, 40).toUpperCase();
    return [...old.filter((x) => x.id !== id), { id, user: { login: who }, state, submitted_at: at }].slice(-MOST_REVIEWS);
  }

  /** Somebody wrote in a pull request: that they did, never what (options.comments: false leaves it out). */
  private comment(doc: Doc, repo: { id: number; name: string }): Omit<SyncOutput, 'scopes'> | null {
    const c = obj(doc.comment), issue = obj(doc.issue), n = num(issue.number), at = time(c.created_at), who = this.who(c.user);
    if (doc.action !== 'created' || !issue.pull_request || !n || !num(c.id) || !at || !who || !opt<boolean>(this.ctx, 'comments', true)) return null;
    const ref = `${this.kept<KeptPull>(`pr:${repo.id}#${n}`)?.repo ?? repo.name}#${n}`, scope = ref.slice(0, ref.lastIndexOf('#'));
    return { events: [{ id: `comment:${num(c.id)}`, kind: 'reply', at: iso(Date.parse(at)), actor: 'github:' + who, scope,
      subject: { kind: 'pull_request', ref, url: str(c.html_url, 500) }, text: `Commented on ${ref}` }] };
  }

  // ---- the connector's rest: nothing is polled ----
  async fetchSince(cursor: string | null): Promise<FetchResult> { return { items: [], cursor }; }
  normalize(): NormalizedEvent[] { return []; }
}

registerConnector('github-hook', (ctx) => new GithubHook(ctx));

// ---- the secret ----
interface HookSecret { secret: string; made: string; by: string | null }
const secretName = (source: string): string => `github-hook.${source}.json`;
/** The secret of a source as the server keeps it, or null: none was made yet. */
export const keptHookSecret = (s: SecretStore, source: string): string | null => s.readJson<HookSecret>(secretName(source))?.secret || null;
/** When that secret was made. */
export const hookSecretMade = (s: SecretStore, source: string): string | null => s.readJson<HookSecret>(secretName(source))?.made ?? null;
/** The secret for GitHub's page, for an admin's eyes only: the one there is, or a new one (the first time, and with
 *  `renew`: the old one ends at once, so GitHub's messages are refused until its page has the new one). Never logged. */
export function hookSecret(o: Office, source: string, by: string | null, renew = false): string {
  const had = keptHookSecret(o.secrets, source);
  if (had && !renew) return had;
  const secret = randomBytes(32).toString('hex');
  o.secrets.writeJson(secretName(source), { secret, made: iso(o.now()), by } satisfies HookSecret);
  log.info(had ? 'the secret of GitHub\'s messages was renewed' : 'a secret for GitHub\'s messages was made', { source, by });
  return secret;
}

// ---- the route's part (http.ts, POST /hooks/github) ----
/** The office's source of this type that is on, or null. */
export function githubHook(o: Office): GithubHook | null {
  for (const c of o.connectors.values()) if (c instanceof GithubHook) return c;
  return null;
}

/** Messages that knocked with a wrong signature, or none: the admin page says so, in memory only (anybody can knock). */
const knocks = new WeakMap<Office, { at: string; signed: boolean }>();
export const lastKnock = (o: Office): { at: string; signed: boolean } | null => knocks.get(o) ?? null;
/** The words for GitHub's own page (a webhook's "Recent Deliveries" shows the answer), so that whoever set it up reads
 *  what to do. */
export function refusedKnock(o: Office, signature: string | undefined): { ok: false; error: string } {
  knocks.set(o, { at: iso(o.now()), signed: !!signature });
  return { ok: false, error: signature ? 'This message is signed with another secret. Copy the secret from the office again, into the field "Secret".'
    : 'This message is not signed. The webhook needs the office\'s secret, in the field "Secret".' };
}

/** A signed message: taken once (by GitHub's number for it, and by its bytes, as the number is not signed), and all of
 *  it or nothing. GitHub sends JSON, or a form with the JSON in its field `payload`: both are read. */
export function takeMessage(o: Office, hook: GithubHook, raw: Buffer, h: { event: string; delivery?: string; type?: string }): { status: number; body: Record<string, unknown> } {
  const enough = hook.enough(o.now());
  if (enough) return { status: 429, body: { ok: false, error: enough } };
  let doc: unknown;
  try {
    const text = raw.toString('utf8');
    doc = JSON.parse(/^application\/x-www-form-urlencoded\b/i.test(h.type || '') ? new URLSearchParams(text).get('payload') ?? '' : text);
  } catch { return { status: 400, body: { ok: false, error: 'This message is not JSON.' } }; }
  const now = o.now(), until = now + DAY;
  const n = o.store.tx(() => {
    if ((h.delivery && !o.store.firstDelivery(hook.id, h.delivery.slice(0, 100), until, now)) || !o.store.firstDelivery(`${hook.id}-body`, sha256(raw.toString('latin1')), until, now)) return null;
    const out = hook.take(h.event, doc, now);
    return out ? o.ingest(hook.id, out) : 0;
  });
  if (n === null) return { status: 200, body: { ok: true, duplicate: true } };
  o.store.setSourceState(hook.id, { ok: true, items: 1, events: n });
  return { status: 202, body: { ok: true, ...(h.event === 'ping' ? { message: 'pong. The office is listening.' } : {}) } };
}
