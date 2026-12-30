// What an admin still has to do in an office, and the few edits that does it: GitHub's messages, who is who there, the
// agents. A hosted office's page at its hub shows it as a list that checks itself off (the hub's office page,
// through the World's officeSteps and officeEdit); the admin page (admin.ts) shows the same parts. It says what is, in ids,
// names and counts: no token, no secret (each is in the answer to the edit that asks for it), no title of anything.
import type { Office } from './office.ts';
import type { AgentTokens } from './board/tokens.ts';
import type { PersonConfig } from './config.ts';
import { GithubHook, githubHook, hookSecret, hookSecretMade, keptHookSecret, lastKnock, type HookState } from './connectors/github-hook.ts';
import { HOOK_EVENTS } from './gh-line.ts';
import { looksLikeBot } from './github-app.ts';
import { adminEdit } from './admin.ts';
import { freeAgentId, noRoomForAgent } from './board/agent-ids.ts';
import { iso } from './time.ts';
import { oneLineName } from './one-line.ts';
import { teamEdit } from './teams.ts';

const DAY = 86_400_000;
/** How far back the list of logins counts what they did, and how many it names. */
const LOGINS_DAYS = 60, MOST_LOGINS = 100;

/** GitHub's messages in this office. */
export interface GithubStep {
  source: string;
  on: boolean;
  /** Where GitHub sends them (its page's Payload URL). */
  address: string;
  /** A secret was made (or office.yaml names one of its own: then this server neither shows nor renews it). */
  secret: boolean;
  own_secret: boolean;
  /** The secret is newer than GitHub's last message: its page has the old one still. */
  renewed: boolean;
  /** The webhooks that said hello, newest first: of which repository or organization, and the events each does not send. */
  hooks: Array<{ of: string; org: boolean; at: string; missing: string[] }>;
  first: string | null;
  last: HookState['last'];
  /** Messages that came with a wrong signature since the last good one: when the newest did. */
  knock: { at: string; signed: boolean } | null;
  repos: number;
  private_repos: number;
  private_titles: boolean;
  /** The pull requests it knows (the last 30 days). */
  pulls: number;
}
/** A GitHub account that did something here and is nobody in the office yet. `asked`: only asked for a review so far. */
export interface SeenLogin { login: string; bot: boolean; merged: number; reviewed: number; wrote: number; last: string }
/** Somebody in the office, as the lists of the page need them. `account`: their account where they sign in. */
export interface StepPerson {
  id: string; name: string; kind: 'human' | 'agent'; owner: string | null; account: string | null;
  /** The GitHub names whose work is theirs here. */
  github: string[];
  /** Their name on GitHub now, when GitHub itself said so; and the one that they only typed. */
  proved: string | null;
  said: string | null;
  /** The team they are in, by its id. */
  team: string | null;
}
export interface StepAgent { id: string; name: string; owner: string | null; tokens: number; last_used_at: string | null }
export interface OfficeSteps {
  v: 1;
  now: string;
  github: GithubStep | null;
  logins: SeenLogin[];
  people: StepPerson[];
  agents: StepAgent[];
  /** The office's teams, each with a floor of its own (teams.ts). */
  teams: Array<{ id: string; name: string; style: string | null }>;
  /** The office has a board, which its agents use. */
  board: boolean;
}

/** The office's source of GitHub's messages, on or off (config), or null: it has none. */
const hookSource = (o: Office) => o.cfg.sources.find((s) => s.type === 'github-hook') ?? null;

export function githubStep(o: Office, base: string): GithubStep | null {
  const src = hookSource(o);
  if (!src) return null;
  const live = githubHook(o), s = o.store.kv<Partial<HookState>>(`github-hook:${src.id}`, {});
  const repos = o.store.all("SELECT json FROM raw_items WHERE source = ? AND id LIKE 'repo:%'", src.id).map((r) => JSON.parse(String(r.json)) as { private: boolean });
  const knock = lastKnock(o), last = s.last ?? null;
  return {
    source: src.id, on: live instanceof GithubHook && live.id === src.id, address: `${base}/hooks/github`,
    secret: !!src.secret_env || !!keptHookSecret(o.secrets, src.id), own_secret: !!src.secret_env, renewed: !src.secret_env && !!last && (hookSecretMade(o.secrets, src.id) ?? '') > last.at,
    hooks: Object.values(s.hooks ?? {}).sort((a, b) => b.at.localeCompare(a.at)).map((h) => ({ of: h.of, org: h.org, at: h.at, missing: h.events.includes('*') ? [] : HOOK_EVENTS.filter((e) => !h.events.includes(e)) })),
    first: s.first ?? null, last, knock: knock && (!last || knock.at > last.at) ? knock : null,
    repos: repos.length, private_repos: repos.filter((r) => r.private).length, private_titles: src.options?.private_titles === true,
    pulls: Number(o.store.get("SELECT COUNT(*) AS n FROM raw_items WHERE source = ? AND id LIKE 'pr:%'", src.id)?.n ?? 0),
  };
}

/** The GitHub accounts that did something in the last weeks, or were asked for a review, and are nobody here yet: those
 *  who did the most first. */
export function unknownLogins(o: Office): SeenLogin[] {
  const seen = new Map<string, SeenLogin>();
  const of = (identity: string, last: string): SeenLogin | null => {
    if (!identity.startsWith('github:') || o.ids.resolve(identity)) return null;
    const login = identity.slice('github:'.length), had = seen.get(login.toLowerCase());
    if (had) { if (last > had.last) had.last = last; return had; }
    const x: SeenLogin = { login, bot: looksLikeBot({ login }), merged: 0, reviewed: 0, wrote: 0, last };
    seen.set(login.toLowerCase(), x);
    return x;
  };
  // (by its index on the actor: an office's own people and its board are not read)
  for (const r of o.store.all("SELECT actor, kind, COUNT(*) AS n, MAX(at) AS last FROM events WHERE actor > 'github:' AND actor < 'github;' AND at >= ? GROUP BY actor, kind", iso(o.now() - LOGINS_DAYS * DAY))) {
    const x = of(String(r.actor), String(r.last)), n = Number(r.n);
    if (!x) continue;
    if (r.kind === 'merged') x.merged += n;
    else if (r.kind === 'approved' || r.kind === 'changes_requested') x.reviewed += n;
    else if (r.kind === 'reply') x.wrote += n;
  }
  for (const i of o.store.identitiesSeen()) of(i.identity, i.last_seen);
  const did = (x: SeenLogin): number => x.merged * 3 + x.reviewed * 2 + x.wrote;
  return [...seen.values()].sort((a, b) => did(b) - did(a) || b.last.localeCompare(a.last)).slice(0, MOST_LOGINS);
}

const values = (p: PersonConfig, ns: string): string[] => { const v = p.identities?.[ns]; return (v == null ? [] : Array.isArray(v) ? v : [v]).map(String); };

export function officeSteps(o: Office, tokens: AgentTokens, base: string): OfficeSteps {
  const told = o.cfg.github_names ?? {}, all = tokens.list().filter((t) => !t.revoked_at);
  return {
    v: 1, now: iso(o.now()), github: githubStep(o, base), logins: unknownLogins(o), board: o.connectors.has('board') || o.cfg.sources.some((s) => s.type === 'board'),
    people: o.cfg.people.map((p) => ({ id: p.id, name: p.name, kind: p.kind === 'agent' ? 'agent' : 'human', owner: p.owner ?? null, account: values(p, 'oidc')[0] ?? null, github: values(p, 'github'), proved: told[p.id]?.number ? told[p.id].login ?? null : null, said: told[p.id]?.number ? null : told[p.id]?.login ?? null, team: p.wing ?? null })),
    teams: (o.cfg.world.theme === 'office' ? o.cfg.office.layout.wings ?? [] : []).map((t) => ({ id: t.id, name: t.name, style: t.style ?? null })),
    agents: o.cfg.people.filter((p) => p.kind === 'agent').map((p) => {
      const mine = all.filter((t) => t.agent === p.id);
      return { id: p.id, name: p.name, owner: p.owner ?? null, tokens: mine.length, last_used_at: mine.map((t) => t.last_used_at).filter((x): x is string => !!x).sort().at(-1) ?? null };
    }),
  };
}

/** The answer to an edit: done (with what only this answer shows: a secret, an agent's token), or why not. */
export type EditAnswer = { ok: true; secret?: string; token?: string; agent?: string; name?: string } | { error: string };
/** The edits of this file, by their names. */
export const STEP_EDITS = ['github', 'login', 'agent', 'team'] as const;
export type StepEdit = (typeof STEP_EDITS)[number];
export const isStepEdit = (x: unknown): x is StepEdit => STEP_EDITS.includes(x as StepEdit);

/** One edit by an admin (`by`: their person id, for the log). */
export function stepEdit(o: Office, tokens: AgentTokens, by: string | null, edit: StepEdit, body: Record<string, unknown>): EditAnswer {
  if (edit === 'github') return githubEdit(o, by, body);
  if (edit === 'login') return loginEdit(o, body);
  if (edit === 'team') return teamEdit(o, body);
  const r = tokens.add(body.name, body.owner, by);
  if ('error' in r) return r;
  // one agent, one key here: whoever makes a new one wants the old one to end (it got out, or it is lost)
  for (const t of tokens.list()) if (t.agent === r.agent && t.id !== r.info.id && !t.revoked_at) tokens.revoke(t.id, by);
  return { ok: true, token: r.token, agent: r.agent, name: r.name };
}

/** GitHub's messages: { on }, { secret: 'show' | 'renew' }, { private_titles }, { fix_label }. Turning them on and asking
 *  for the secret both answer with it. */
function githubEdit(o: Office, by: string | null, body: Record<string, unknown>): EditAnswer {
  const src = hookSource(o);
  if (!src) return { error: 'This office takes no messages from GitHub (a source of type github-hook).' };
  const mine = !src.secret_env, wants = body.secret === 'show' || body.secret === 'renew' || body.on === true;
  if ((body.secret === 'show' || body.secret === 'renew') && !mine) return { error: `The secret is in this server's environment (${src.secret_env}).` };
  const g = { ...(o.overrides().github ?? {}) };
  if (typeof body.on === 'boolean') g.on = body.on;
  if (typeof body.private_titles === 'boolean') g.private_titles = body.private_titles;
  if (typeof body.fix_label === 'string') g.fix_label = oneLineName(body.fix_label, 50);
  // the secret first: a source that is on without one refuses every message
  const secret = wants && mine ? hookSecret(o, src.id, by, body.secret === 'renew') : undefined;
  const before = o.overrides();
  if (JSON.stringify(before.github ?? {}) !== JSON.stringify(g)) {
    try { o.saveOverrides({ ...before, github: g }); } catch (e) { return { error: (e instanceof Error ? e.message : String(e)).split('\n')[0] }; }
  }
  return { ok: true, ...(secret ? { secret } : {}) };
}

/** Whose a GitHub login is: { login, person } (somebody in the office), { login, owner } (a bot: an agent of that person,
 *  made here), or { login, person: '' } (nobody's again). A login is one person's: it leaves whoever had it. */
function loginEdit(o: Office, body: Record<string, unknown>): EditAnswer {
  const login = typeof body.login === 'string' ? body.login.trim().replace(/^@/, '') : '';
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}(?:\[bot\])?$/.test(login)) return { error: 'That is not a GitHub name.' };
  if (typeof body.owner === 'string' && body.owner) return botOf(o, login, body.owner);
  const person = typeof body.person === 'string' ? body.person : '';
  if (person && !o.ids.people.has(person)) return { error: 'This person is not in the office any more.' };
  const names = Object.entries(o.cfg.github_names ?? {}).filter(([id]) => id !== person), low = login.toLowerCase();
  const proved = names.find(([, n]) => n.number && (n.as ?? [n.login ?? '']).some((l) => l.toLowerCase() === low));
  if (proved) return { error: `GitHub itself said that ${login} is ${o.ids.name(proved[0])}.` };
  // who only typed it: an admin knows better
  const typed = names.filter(([, n]) => !n.number && !n.refused && n.login?.toLowerCase() === low);
  if (typed.length) {
    const ov = o.overrides();
    ov.github_names = { ...ov.github_names, ...Object.fromEntries(typed.map(([id, n]) => [id, { ...n, refused: true }])) };
    try { o.saveOverrides(ov); } catch (e) { return { error: (e instanceof Error ? e.message : String(e)).split('\n')[0] }; }
  }
  const has = o.ids.resolve(`github:${login}`);
  if (has && has !== person) {
    const why = adminEdit(o, 'unmap', { person: has, identity: `github:${login}` });
    if (why || o.ids.resolve(`github:${login}`)) return { error: `${login} is ${o.ids.name(has)}'s already.` };
  }
  if (person && has !== person) {
    const why = adminEdit(o, 'identity', { person, identity: `github:${login}` });
    if (why) return { error: why };
  }
  return { ok: true };
}

/** A bot on GitHub becomes an agent of somebody: what it does is theirs (rules.fold_agents). */
function botOf(o: Office, login: string, owner: string): EditAnswer {
  const p = o.ids.people.get(owner);
  if (!p || p.kind !== 'human') return { error: 'Pick the person who owns the agent.' };
  if (o.ids.resolve(`github:${login}`)) return { error: `${login} is somebody's already.` };
  const full = noRoomForAgent(o);
  if (full) return { error: full };
  const name = login.replace(/\[bot\]$/i, ''), id = freeAgentId(o, name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'bot');
  if (!id) return { error: 'This bot cannot be added.' };
  const ov = o.overrides();
  ov.people = [...(ov.people || []), { id, kind: 'agent', name, owner, shown: false, joined_at: iso(o.now()) }];
  ov.identities = { ...ov.identities, [id]: { github: login } };
  try { o.saveOverrides(ov); } catch (e) { return { error: (e instanceof Error ? e.message : String(e)).split('\n')[0] }; }
  return { ok: true, agent: id, name };
}
