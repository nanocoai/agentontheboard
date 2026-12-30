// The GitHub names of an office's people, as the place that keeps its people tells them (a hosted office's hub, where
// people sign in with GitHub, connect their GitHub name to their account, or type it). The office needs them to know whose
// a merge or a review is (connectors/github-hook.ts).
//
// A GitHub account is its number. Its login can change, and GitHub gives a free login to whoever asks next. So a name that
// GitHub proved comes with the number, and it is worth more than one that an admin picked; one that somebody only typed
// counts while nobody else has it.
import type { IdentityList, PersonConfig } from './config.ts';
import type { Office } from './office.ts';
import { log, errMsg } from './log.ts';

/** A GitHub login as people have one (a bot's ends with [bot]; no person signs in as one). */
export const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9_-]{0,98}[A-Za-z0-9_])?$/;
const NUMBER = /^[1-9]\d{0,15}$/;

/** Somebody's GitHub name as they were told of. `number`: GitHub's number of the account, when GitHub said so (a typed name
 *  has none). `as`: the names this office knows that account by: another than its login after a rename, or when somebody
 *  else had the login here first. `at`: when it was said (ms). No login: they have none any more. `refused`: an admin said
 *  that this name, which they only typed, is not theirs. */
export interface GithubName { login?: string; number?: string; as?: string[]; at: number; refused?: boolean }
/** What the hub says of one of its accounts: the name (null: taken back), GitHub's number of it when GitHub said so itself,
 *  and since when. */
export interface ToldName { account: string; login: string | null; number: string | null; at: number }

const list = (v: string | string[] | undefined): string[] => (v == null ? [] : Array.isArray(v) ? v : [v]).map(String);
const low = (s: string): string => s.toLowerCase();

/** Puts the names on the people of a config that is being built (config.ts merged): those that GitHub proved first, the
 *  newest word before older ones. A proved account is nobody else's: its names and its number go off everybody else. */
export function putGithubNames(people: PersonConfig[], names: Record<string, GithubName> | undefined): void {
  const told = Object.entries(names ?? {}).flatMap(([id, n]) => { const p = people.find((x) => x.id === id); return p && n.login ? [{ p, n, login: n.login }] : []; });
  if (!told.length) return;
  const whose = new Map<string, PersonConfig>(), numbers = new Map<string, PersonConfig>(), add = new Map<PersonConfig, { github: string[]; github_id?: string }>();
  for (const { p, n, login } of told.filter((x) => x.n.number).sort((a, b) => b.n.at - a.n.at)) {
    if (numbers.has(n.number!)) continue;
    // (the login of somebody who took it over since they said so: this one goes by its number)
    const mine = (n.as?.length ? n.as : [login]).map((l) => (whose.has(low(l)) ? `${l}.${n.number}` : l));
    for (const l of mine) whose.set(low(l), p);
    numbers.set(n.number!, p);
    add.set(p, { github: mine, github_id: n.number! });
  }
  for (const p of people) {
    if (!p.identities) continue;
    const github = list(p.identities.github).filter((l) => (whose.get(low(l)) ?? p) === p), ids = list(p.identities.github_id).filter((x) => (numbers.get(x) ?? p) === p);
    p.identities = { ...p.identities, github, github_id: ids };
  }
  const taken = new Set([...whose.keys(), ...people.flatMap((p) => list(p.identities?.github).map(low))]);
  for (const { p, login } of told.filter((x) => !x.n.number && !x.n.refused).sort((a, b) => a.n.at - b.n.at)) {
    if (taken.has(low(login))) continue;
    taken.add(low(login));
    add.set(p, { github: [login] });
  }
  for (const [p, a] of add) {
    const had: IdentityList = p.identities ?? {}, github = list(had.github), ids = list(had.github_id);
    p.identities = { ...had, github: [...github, ...a.github.filter((l) => !github.some((x) => low(x) === low(l)))], github_id: a.github_id && !ids.includes(a.github_id) ? [...ids, a.github_id] : ids };
  }
}

/** The names that this office's messages from GitHub know an account by (github-hook.ts accounts), or its login. */
function knownAs(o: Office, login: string, number: string): string[] {
  const as: string[] = [];
  for (const s of o.cfg.sources) {
    if (s.type !== 'github-hook') continue;
    const row = (id: string): Record<string, unknown> | null => { const r = o.store.get('SELECT json FROM raw_items WHERE source = ? AND id = ?', s.id, id); return r ? (JSON.parse(String(r.json)) as Record<string, unknown>) : null; };
    const had = row(`account:${number}`), holder = row(`login:${low(login)}`);
    as.push(had ? String(had.login) : holder && String(holder.n) !== number ? `${login}.${number}` : login);
  }
  return as.length ? [...new Set(as)] : [login];
}

/** Takes in what was said of people's GitHub names, all of it in one step. An older word than the one kept changes
 *  nothing, and nothing is written when nothing is new. Whether the office changed. */
export function hearGithubNames(o: Office, said: Array<{ person: string; login: unknown; number: unknown; at: unknown }>): boolean {
  const news: Record<string, GithubName> = {};
  for (const { person, at, ...s } of said) {
    const had = o.cfg.github_names?.[person], login = typeof s.login === 'string' && GITHUB_LOGIN.test(s.login) ? s.login : undefined;
    const number = login && typeof s.number === 'string' && NUMBER.test(s.number) ? s.number : undefined;
    if (typeof at !== 'number' || !Number.isFinite(at) || (had && at <= had.at) || (had?.login === login && had?.number === number) || o.ids.people.get(person)?.kind !== 'human') continue;
    news[person] = { ...(login ? { login } : {}), ...(login && number ? { number, as: knownAs(o, login, number) } : {}), at };
  }
  const ids = Object.keys(news);
  if (!ids.length) return false;
  const ov = o.overrides();
  ov.github_names = { ...ov.github_names, ...news };
  try { o.saveOverrides(ov); } catch (e) { log.warn('GitHub names were not kept', { people: ids.length, error: errMsg(e) }); return false; }
  log.info('people\'s GitHub names are known', { people: ids, proved: ids.filter((id) => news[id].number).length });
  return true;
}

/** Nothing is kept of somebody who is gone (admin.ts, member-changes.ts): not their GitHub name, nor their team. */
export function dropGithubName(ov: { github_names?: Record<string, GithubName>; team_of?: Record<string, string> }, person: string): void {
  if (ov.github_names) delete ov.github_names[person];
  if (ov.team_of) delete ov.team_of[person];
}
