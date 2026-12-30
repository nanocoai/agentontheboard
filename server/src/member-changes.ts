// What an office's identity provider says of its people, when the provider keeps them (auth oidc with add_members: a
// hosting service that decides who is in each of its worlds). It tells the office (through its host: officeApp's
// memberChanged) that it removed someone, or that someone is no longer an admin there, with the time of the change.
//
// The office first keeps the change (member_changes, by the sign-in's identity, "oidc:<subject>"), so that a sign-in
// made before it no longer counts (auth.ts): a provider's access token stays good until it runs out, and with
// add_members such a token of someone removed would bring them back as someone new, its roles claim still saying
// admin. Then it does what its admin page's Remove (or Remove admin) does: a removed person leaves the overrides with
// their agents, their agents' tokens end, and so do the tokens they made for other people's agents as an admin (they
// saw them: each of those agents needs a new token from an admin, board/tokens.ts), their page sign-ins and live
// sockets end at once; someone no longer an admin leaves the overrides' list of admins, the tokens they made for other
// people's agents end (as at a removal; their own agents keep theirs), and their live sockets end (their apps come back
// without the admin role). The reload that follows ends a manager token of theirs (manager/manager.ts), and the proofs
// that wait for it go to people. Last it notes the change as carried out: the same change told again (the provider
// tries again when its call got no answer) does nothing more, even after the person came back (asked in again, they
// joined as someone new).
//
// A change that comes after a newer decision changes nothing: someone the provider let back in, whose sign-in made
// after the removal the office has let in (`seen`: the newest sign-in it let in for each identity, and whether its
// claim made them an admin), stays; only an admin role the office's own list gave them before ends (the provider let
// them back in as a player). And someone no longer an admin whose sign-in made after that says admin again stays an
// admin, as does someone the admin page made an admin after it (that change waits to be passed on: below).
//
// The other way, where the office's people are kept elsewhere (Runtime.members: a hosted world's hub), the office
// passes on the changes its own admin page makes (reports): someone taken out, made an admin, no longer an admin, or
// let back in, each with the admin who made it (that place's rules of who acts hold there too). Each waits in order
// (member_reports) until that place answers; meanwhile someone taken out is refused at every sign-in (there they are
// still in, and could sign in again), and someone no longer an admin is no admin by any claim. The answer says from
// when the sign-ins made there agree with the change (the cut the office then keeps), that a newer decision was made
// there, which wins, or that its rules refuse it (the admin page lists those). A change that cannot be told now (that
// place does not answer, or does not hear such changes yet: an older version of it) waits for its next try, and
// nothing is lost.
import type { Office } from './office.ts';
import type { Store } from './store.ts';
import type { AuthConfig, IdentityList, PersonConfig } from './config.ts';
import type { LiveHub } from './live.ts';
import type { AgentTokens } from './board/tokens.ts';
import type { MemberHost } from './runtime.ts';
import { identityKey } from './identity.ts';
import { keepRemoved, ownAgain, removedOwnedBy, unremoved } from './board/agent-ids.ts';
import { dropGithubName } from './github-names.ts';
import { log, errMsg } from './log.ts';

/** A change the provider tells: the person was removed, or is no longer an admin. */
export type MemberChange = 'removed' | 'not_admin';
export const MEMBER_CHANGES: readonly MemberChange[] = ['removed', 'not_admin'];

/** A change the admin page made, which the office passes on to where its people are kept (Runtime.members): someone
 *  taken out, made an admin, no longer an admin, or let back in (they may join again there). */
export type ReportChange = 'removed' | 'admin' | 'not_admin' | 'back';
/** The answer to a change passed on: carried out ('done', with the time, ms, from which the sign-ins made there agree
 *  with it), not carried out for a newer decision made there about that person ('newer'), nothing to do there
 *  ('nothing': not one of its people), or refused, with why. For a Remove not carried out, `kept`: the person has been
 *  one of its people since before the change (the office then puts them back as they were: putBack). */
export type ReportAnswer = { status: 'done'; at: number } | { status: 'newer'; kept?: boolean } | { status: 'nothing' } | { status: 'refused'; why: string; kept?: boolean };
/** Someone the admin page took out, as the overrides file had them: their entry in its people, the identities it added
 *  to them, and the ids of the removed agents they owned (the Remove drops those links: board/agent-ids.ts); kept with
 *  the change, to put them back as they were if where they are kept keeps them in. A copy kept by older code has no
 *  `agents`. */
export interface TakenOut { person: PersonConfig; identities?: IdentityList; agents?: string[] }
/** A change that waits to be passed on (`person`: for a Remove, the person as they were). */
export interface ReportRow { seq: number; identity: string; subject: string; name: string; change: ReportChange; at: number; due: number; tries: number; error: string | null; actor: string; person: TakenOut | null }
/** What the office keeps of an identity: the provider's cuts (removed, not_admin: ms), the newest sign-in it let in
 *  (seen: its iat, seconds) and whether its claim made them an admin, when where its people are kept last carried out
 *  the admin page's Make admin of them (admin_at: that place's time, ms), and its admin page's changes that wait. */
export interface Told { removed: number | null; not_admin: number | null; seen: number | null; seen_admin: boolean; admin_at: number | null; waits: ReportChange[] }
/** A change of the admin page that where the office's people are kept did not take (refused by its rules, or a newer
 *  decision of its own: the page lists them): the person's name, the change, plain words of what happened, and when it
 *  answered (ms). */
export interface Refusal { name: string; change: ReportChange; why: string; at: number }

/** The words for someone the admin page took out, while where the office's people are kept has not heard it yet. */
export const TAKEN_OUT = 'An admin took you out of this world. To come back, ask an admin of the world to let you back in.';
/** The admin page's words for a change that where the office's people are kept did not take for a newer decision of
 *  its own; and, for a Remove it did not take, whether the person is back as they were (putBack) or not. */
export const NEWER_THERE = 'The hub made a newer decision about them, and keeps it.';
export const BACK_AS_THEY_WERE = 'They are back in this world, as they were.';
export const BACK_AS_SOMEONE_NEW = 'If they sign in again, they come back as someone new.';
/** How many changes one pass sends at most (the rest at the next). */
const PASS_MAX = 20;
/** How long a change passed on waits for its answer: then it waits for its next try, and the ones after it with it (a
 *  host's timer that runs the pass, such as a World's alarm, never waits longer for one). */
export const TELL_MS = 15_000;
/** The store's kv key of the refused changes the admin page lists (at most REFUSALS_MAX, for REFUSALS_MS). */
const REFUSALS_KEY = 'members:refused';
const REFUSALS_MAX = 10, REFUSALS_MS = 7 * 86_400_000;
/** The store's kv key that says the admins of the office's own list were compared once with the admins where its
 *  people are kept (listAdminsOnce). */
const ADMINS_CHECKED_KEY = 'members:admins_checked';
/** The wait before another try of a change that could not be told: 30 seconds, doubling, at most an hour. */
export const reportRetry = (tries: number): number => Math.min(30_000 * 2 ** Math.max(0, tries - 1), 3_600_000);

/** What a change did: the person it named (null: nobody in the office, or the change was carried out before), their
 *  agents (whose tokens ended: a removal), the other agents whose tokens they made (those ended too: a removal, or no
 *  longer an admin), and the live sockets that ended. */
export interface MemberChangeResult { person: string | null; agents: string[]; madeFor: string[]; sockets: number }

/** The longest subject the provider may name (a hosting service's account ids are short). */
const SUBJECT_MAX = 255;

const SCHEMA = `
-- the provider's changes of its people, by the sign-in's identity (ms): a sign-in made at or before removed is refused,
-- and one made at or before not_admin makes nobody an admin by its claim; *_done: the latest change of each kind the
-- office carried out (the same one told again does nothing more); seen: the newest sign-in let in (its iat, seconds),
-- and seen_admin 1 when its claim made them an admin, and admin_at: when where its people are kept last carried out the
-- admin page's Make admin of them, its time (ms) (only where the office hears such changes: Runtime.members)
CREATE TABLE IF NOT EXISTS member_changes (identity TEXT PRIMARY KEY, removed INTEGER, not_admin INTEGER, removed_done INTEGER, not_admin_done INTEGER, seen INTEGER, seen_admin INTEGER, admin_at INTEGER);
-- the admin page's changes that the office passes on to where its people are kept (Runtime.members), in order, until
-- that place answers: the identity, its value there (subject), the person's name (the page lists them meanwhile), the
-- change and its time (ms), and when it may be tried next, after how many tries, and why the last one failed; the
-- value there of the admin who made it (actor); and for a Remove, the person as the overrides file had them, with the
-- ids of the removed agents they owned (person: JSON, TakenOut), to put them back as they were if that place keeps
-- them in
CREATE TABLE IF NOT EXISTS member_reports (seq INTEGER PRIMARY KEY, identity TEXT NOT NULL, subject TEXT NOT NULL, name TEXT NOT NULL, change TEXT NOT NULL, at INTEGER NOT NULL, due INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, error TEXT, actor TEXT NOT NULL DEFAULT '', person TEXT);
CREATE INDEX IF NOT EXISTS member_reports_identity ON member_reports(identity);
`;

/** The namespace of a sign-in's identity: the person claim's value is looked up as "<ns>:<value>" (auth.ts). */
export function claimNamespace(a: AuthConfig): string {
  const claim = a.person_claim || 'email';
  return a.match || (claim === 'email' ? 'email' : 'oidc');
}

/** The changes the provider told, as the office keeps them, and the admin page's changes that wait to be passed on. */
export class MemberChanges {
  private store: Store;
  /** How many changes wait to be passed on (-1: not counted yet): none, as a rule, so a sign-in reads nothing more. */
  private waitingCount = -1;
  constructor(store: Store) {
    this.store = store;
    store.exec(SCHEMA);
    store.addColumns('member_changes', [['seen', 'INTEGER'], ['seen_admin', 'INTEGER'], ['admin_at', 'INTEGER']]);
    store.addColumns('member_reports', [['actor', "TEXT NOT NULL DEFAULT ''"], ['person', 'TEXT']]);
  }

  /** What the office keeps of an identity ("<ns>:<value>"): the provider's latest time of each kind, its newest sign-in
   *  let in, and the admin page's changes of it that wait; null when there is nothing. */
  of(identity: string): Told | null {
    const k = key(identity);
    const r = this.store.get('SELECT removed, not_admin, seen, seen_admin, admin_at FROM member_changes WHERE identity = ?', k);
    const waits = this.waiting(k);
    if (!r && !waits.length) return null;
    return { removed: num(r?.removed), not_admin: num(r?.not_admin), seen: num(r?.seen), seen_admin: Number(r?.seen_admin) === 1, admin_at: num(r?.admin_at), waits };
  }
  /** Keeps that a sign-in of `identity` made at `iat` (seconds) was let in, and whether its claim made them an admin;
   *  only a newer one than kept is written (a new access token: every few minutes at most). `told`: of() of it. */
  seen(identity: string, iat: unknown, admin: boolean, told: Told | null): void {
    if (typeof iat !== 'number' || !Number.isSafeInteger(iat) || iat <= 0) return;
    if (told && told.seen !== null && (iat < told.seen || (iat === told.seen && admin === told.seen_admin))) return;
    this.store.run('INSERT INTO member_changes (identity, seen, seen_admin) VALUES (?, ?, ?) ON CONFLICT (identity) DO UPDATE SET seen = excluded.seen, seen_admin = excluded.seen_admin WHERE seen IS NULL OR seen <= excluded.seen', key(identity), iat, admin ? 1 : 0);
  }
  /** Keeps a change as told (each kind's latest time): from now on auth.ts refuses the sign-ins from before it. */
  keep(identity: string, change: MemberChange, at: number): void {
    this.store.run(`INSERT INTO member_changes (identity, ${change}) VALUES (?, ?) ON CONFLICT (identity) DO UPDATE SET ${change} = MAX(COALESCE(${change}, 0), excluded.${change})`, key(identity), Math.floor(at));
  }
  /** Whether the office carried out this change (its time), or a later one of its kind, before. */
  doneBefore(identity: string, change: MemberChange, at: number): boolean {
    const done = num(this.store.get(`SELECT ${change}_done AS done FROM member_changes WHERE identity = ?`, key(identity))?.done);
    return done !== null && Math.floor(at) <= done;
  }
  /** Notes a change as carried out (after keep()). */
  done(identity: string, change: MemberChange, at: number): void {
    this.store.run(`UPDATE member_changes SET ${change}_done = MAX(COALESCE(${change}_done, 0), ?) WHERE identity = ?`, Math.floor(at), key(identity));
  }

  // ---- the admin page's changes, passed on (Runtime.members) ----

  /** Keeps a change the admin page made (`actor`: the value there of the admin who made it; `person`: for a Remove, the
   *  person as they were), after the ones that wait: due at once. */
  report(identity: string, subject: string, name: string, change: ReportChange, at: number, actor: string, person: TakenOut | null = null): void {
    this.store.run('INSERT INTO member_reports (identity, subject, name, change, at, due, actor, person) VALUES (?,?,?,?,?,?,?,?)', key(identity), subject, name.slice(0, 200), change, Math.floor(at), Math.floor(at), actor, person ? JSON.stringify(person) : null);
    this.waitingCount = -1;
  }
  /** Where the office's people are kept carried out the admin page's Make admin of an identity at `at` (its time, ms):
   *  an end of their admin role it tells from before then is older than it (memberChanged). */
  adminAnswered(identity: string, at: number): void {
    this.store.run('INSERT INTO member_changes (identity, admin_at) VALUES (?, ?) ON CONFLICT (identity) DO UPDATE SET admin_at = MAX(COALESCE(admin_at, 0), excluded.admin_at)', key(identity), Math.floor(at));
  }
  /** Every change that waits is due at `now` at the latest (where the office's people are kept says again that it
   *  hears them: the waits that failed tries set do not hold them back then). */
  dueNow(now: number): void {
    this.store.run('UPDATE member_reports SET due = ? WHERE due > ?', Math.floor(now), Math.floor(now));
  }
  /** Whether the admin page made a change of this kind of an identity at or after `at` (ms), which waits. */
  waitsSince(identity: string, change: ReportChange, at: number): boolean {
    return !!this.store.get('SELECT 1 AS x FROM member_reports WHERE identity = ? AND change = ? AND at >= ? LIMIT 1', key(identity), change, Math.floor(at));
  }
  /** The changes that wait, in order. */
  reports(): ReportRow[] {
    return this.store.all('SELECT seq, identity, subject, name, change, at, due, tries, error, actor, person FROM member_reports ORDER BY seq').map((r) => ({
      seq: Number(r.seq), identity: String(r.identity), subject: String(r.subject), name: String(r.name), change: r.change as ReportChange,
      at: Number(r.at), due: Number(r.due), tries: Number(r.tries), error: r.error === null || r.error === undefined ? null : String(r.error), actor: String(r.actor ?? ''),
      person: takenOutOfJson(r.person),
    }));
  }
  /** When the first change that waits may be tried (the others wait for it), or null: none waits. */
  nextReport(): number | null { return num(this.store.get('SELECT due FROM member_reports ORDER BY seq LIMIT 1')?.due); }
  /** A change that was answered: it goes. */
  reported(seq: number): void {
    this.store.run('DELETE FROM member_reports WHERE seq = ?', seq);
    this.waitingCount = -1;
  }
  /** A change that could not be told: tried again after a wait (reportRetry). */
  retry(seq: number, error: string, now: number): void {
    const r = this.store.get('SELECT tries FROM member_reports WHERE seq = ?', seq);
    if (!r) return;
    const tries = Number(r.tries) + 1;
    this.store.run('UPDATE member_reports SET tries = ?, due = ?, error = ? WHERE seq = ?', tries, now + reportRetry(tries), error.slice(0, 200), seq);
  }
  /** The changes of an identity (its key) that wait. */
  private waiting(k: string): ReportChange[] {
    if (this.waitingCount < 0) this.waitingCount = Number(this.store.get('SELECT COUNT(*) AS n FROM member_reports')?.n ?? 0);
    if (!this.waitingCount) return [];
    return this.store.all('SELECT change FROM member_reports WHERE identity = ? ORDER BY seq', k).map((r) => r.change as ReportChange);
  }
}
const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const key = (identity: string): string => { const i = identity.indexOf(':'); return i > 0 ? identityKey(identity.slice(0, i), identity.slice(i + 1)) : identity; };

/** Whether a sign-in made at `iat` (the token's claim, in seconds; none: not known) was made at or before `at` (ms). */
export const madeBy = (iat: unknown, at: number | null): boolean => at !== null && !(typeof iat === 'number' && iat * 1000 > at);

/** Carries out a change the provider tells (above): `subject` is the person claim's value (auth.person_claim), `at` the
 *  time of the change at the provider (ms). Throws when the office does not sign in with a provider, or the call is not
 *  one; the change is kept before anything else, so a throw later leaves the old sign-ins refused, and the change is
 *  carried out when it is told again. */
export function memberChanged(o: Office, parts: { live: LiveHub; tokens: AgentTokens }, subject: unknown, change: unknown, at: unknown): MemberChangeResult {
  const a = o.cfg.auth;
  if (a.type !== 'oidc') throw new Error('Only an office that signs in with an identity provider (auth type oidc) hears its changes.');
  if (typeof subject !== 'string' || !subject || subject.length > SUBJECT_MAX) throw new Error('The change names no one the provider signs in.');
  if (!MEMBER_CHANGES.includes(change as MemberChange)) throw new Error('The change is not one the office knows.');
  if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0) throw new Error('The change has no time.');
  const identity = `${claimNamespace(a)}:${subject}`, kind = change as MemberChange;
  const told = o.memberChanges.of(identity);
  o.memberChanges.keep(identity, kind, at);
  if (o.memberChanges.doneBefore(identity, kind, at)) {
    log.info('the provider told a change again that the office carried out before: nothing more to do', { change });
    return nothing();
  }
  // a newer decision of the provider's: the office let in a sign-in of theirs made after the change (they were let
  // back in and signed in again; for an admin role, its claim made them an admin again). They stay as they are; a
  // removal still ends an admin role the office's own list gave them (they came back as a player), unless that sign-in
  // made them an admin
  if (told && told.seen !== null && !madeBy(told.seen, at) && (kind === 'removed' || told.seen_admin)) {
    const person = o.ids.resolve(identity), listed = o.overrides().admins;
    const out = kind === 'removed' && !!person && Array.isArray(listed) && listed.includes(person) && !told.seen_admin ? carryOut(o, parts, identity, 'not_admin') : nothing();
    o.memberChanges.done(identity, kind, at);
    log.info('the provider told a change that came before a newer decision of its own: they stay', { change, person, admin_ended: out.person !== null });
    return out;
  }
  // a newer decision of the office's own: its admin page made them an admin at or after this change, and that waits
  // to be passed on (the provider answers it by its own order), or the provider carried it out after this change was
  // made (its call was on its way already): they stay on the list
  if (kind === 'not_admin' && (o.memberChanges.waitsSince(identity, 'admin', at) || (told?.admin_at ?? 0) >= at)) {
    o.memberChanges.done(identity, kind, at);
    log.info('the provider told a change that came before a newer decision of the admin page: they stay an admin', { change });
    return nothing();
  }
  const out = carryOut(o, parts, identity, kind);
  o.memberChanges.done(identity, kind, at);
  log.info('the provider\'s change reached the office', { change, person: out.person, agents: out.agents.length, made_for: out.madeFor.length, sockets: out.sockets });
  return out;
}

/** Whether the office passes its admin page's changes of its people on (Runtime.members: a hosted world, whose hub
 *  keeps them). */
export const reports = (o: Office): boolean => !!o.runtime.members && o.cfg.auth.type === 'oidc';

/** The values a person signs in with where the office's people are kept (the person claim's, in its namespace): what
 *  a change passed on names them by. Read before a Remove, which takes their identities out of the overrides. */
export function subjectsOf(o: Office, person: string): string[] {
  return o.cfg.auth.type === 'oidc' ? o.identityValues(person, claimNamespace(o.cfg.auth)).filter((v) => v && v.length <= SUBJECT_MAX) : [];
}

/** Keeps a change the admin page made of a person (`subjects`: subjectsOf, read before the change), to pass on
 *  (passOn), with the admin who made it (`by`: their value there, actorOf), and for a Remove the person as they were
 *  (`person`: takenOutOf, read before it). Someone taken out, or no longer an admin, is cut now too: their sign-ins
 *  made until now are refused, or make them no admin by their claim (and, until where they are kept answers, every
 *  sign-in of theirs is refused, or makes them no admin: auth.ts). Nothing when the office does not pass changes on. */
export function reportChange(o: Office, subjects: string[], name: string, change: ReportChange, by: string, now = Date.now(), person: TakenOut | null = null): void {
  if (!reports(o)) return;
  const ns = claimNamespace(o.cfg.auth);
  for (const subject of subjects) {
    const identity = `${ns}:${subject}`;
    o.store.tx(() => {
      if (change === 'removed' || change === 'not_admin') o.memberChanges.keep(identity, change, now);
      o.memberChanges.report(identity, subject, name, change, now, by, change === 'removed' ? person : null);
    });
  }
}

/** A person as the overrides file has them now (their entry in its people, the identities it added to them, and the
 *  removed agents they own), for a Remove passed on (reportChange); null for one it does not have (office.yaml's
 *  people stay where they are). */
export function takenOutOf(o: Office, person: string): TakenOut | null {
  const ov = o.overrides(), p = (ov.people || []).find((x) => x.id === person);
  if (!p || p.kind !== 'human') return null;
  const extra = ov.identities?.[person], agents = removedOwnedBy(ov, person);
  return { person: structuredClone(p), ...(extra ? { identities: structuredClone(extra) } : {}), ...(agents.length ? { agents } : {}) };
}

/** A kept TakenOut, or null when it is none (an older row, or a value that is not one). Its agents are the ids in a
 *  list (none in a copy older code kept, or in one whose value is not a list). */
function takenOutOfJson(v: unknown): TakenOut | null {
  if (typeof v !== 'string' || !v) return null;
  const list = (x: unknown): x is IdentityList => !!x && typeof x === 'object' && !Array.isArray(x);
  try {
    const x = JSON.parse(v) as Partial<TakenOut> | null;
    const p = x?.person;
    if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id || p.kind !== 'human' || typeof p.name !== 'string') return null;
    if (p.identities !== undefined && !list(p.identities)) return null;
    const ids: unknown = x!.agents;
    const agents = Array.isArray(ids) ? [...new Set(ids.filter((a): a is string => typeof a === 'string' && !!a))] : [];
    return { person: p, ...(list(x!.identities) ? { identities: x!.identities } : {}), ...(agents.length ? { agents } : {}) };
  } catch { return null; }
}

/** Puts back someone the admin page took out, as the overrides file had them (`was`), when where the office's people
 *  are kept kept them in: their id is a person's again, and with it what they left (its points and posts stayed with
 *  the id, which nobody else may take: board/agent-ids.ts), so their next sign-in finds them. The removed agents they
 *  owned are theirs again (ownAgain: one that got another owner since, left the list or is someone's again stays as it
 *  is), so their "Delete all my activity" blanks those agents' replies too; a copy older code kept names none. Their
 *  sign-ins from before the Remove stay refused (its cut), and an admin role comes back only by that place's word
 *  (their claim). Not when their id is someone's now or no longer a removed person's, or one of their identities is
 *  someone else's now (they then come back as someone new). True when they are back. */
function putBack(o: Office, was: TakenOut): boolean {
  const p = was.person, ov = o.overrides();
  let why = '';
  if (o.cfg.people.some((x) => x.id === p.id)) why = 'their id is someone\'s now';
  else if (identityValuesOf(p.identities, was.identities).some(([ns, v]) => o.ids.resolve(`${ns}:${v}`))) why = 'one of their identities is someone else\'s now';
  else if (!unremoved(ov, p.id)) why = 'their id is not a removed person\'s';
  else {
    ov.people = [...(ov.people || []), p];
    if (was.identities) ov.identities = { ...(ov.identities || {}), [p.id]: was.identities };
    const agents = was.agents ?? [], back = ownAgain(ov, p.id, agents, (id) => o.cfg.people.some((x) => x.id === id));
    try {
      o.saveOverrides(ov);
      log.info('someone the admin page took out is back as they were: where the office\'s people are kept kept them in', { person: p.id, ...(agents.length ? { agents: back.length, agents_not_back: agents.length - back.length } : {}) });
      return true;
    } catch (e) { why = errMsg(e); }
  }
  log.warn('someone the admin page took out could not be put back: they come back as someone new', { person: p.id, why });
  return false;
}

/** The [namespace, value] pairs of identity lists. */
function identityValuesOf(...lists: Array<IdentityList | undefined>): Array<[string, string]> {
  return lists.flatMap((l) => Object.entries(l ?? {}).flatMap(([ns, v]) => (v == null ? [] : (Array.isArray(v) ? v : [v])).map((x): [string, string] => [ns, String(x)])));
}

/** The value an admin of the page signs in with where the office's people are kept (the first: one, as a rule), which
 *  names them with each change they make there; '' when none. */
export const actorOf = (o: Office, person: string | null): string => (person ? subjectsOf(o, person)[0] ?? '' : '');

/** The changes of the admin page that where the office's people are kept refused, newest first (the last REFUSALS_MAX
 *  of the last REFUSALS_MS). */
export function refusals(o: Office, now = Date.now()): Refusal[] {
  const kept = o.store.kv<Refusal[]>(REFUSALS_KEY, []);
  return (Array.isArray(kept) ? kept : []).filter((r) => r && typeof r.at === 'number' && now - r.at < REFUSALS_MS);
}

/** Whether a person is an admin by their provider's word: the newest sign-in the office let in made them one by its
 *  claim, after any end of their admin role, and no end of it waits to be passed on. */
export function claimAdmin(o: Office, person: string): boolean {
  if (o.cfg.auth.type !== 'oidc' || !o.cfg.auth.admin_claim) return false;
  const ns = claimNamespace(o.cfg.auth);
  return o.identityValues(person, ns).some((v) => {
    const t = o.memberChanges.of(`${ns}:${v}`);
    return !!t && t.seen_admin && t.seen !== null && !madeBy(t.seen, t.not_admin) && !t.waits.includes('not_admin');
  });
}

/** The people the admin page took out whose change waits to be passed on (their name, their value there, and when),
 *  and the people it let back in whose change waits. */
export function waitingChanges(o: Office): Array<{ subject: string; name: string; change: ReportChange; at: number; tries: number }> {
  return o.memberChanges.reports().map((r) => ({ subject: r.subject, name: r.name, change: r.change, at: r.at, tries: r.tries }));
}

/** Passes the admin page's changes on to where the office's people are kept (Runtime.members), in order, while it hears
 *  them, at most PASS_MAX at a time. Each answer is carried out: someone taken out there is cut from its time (their
 *  sign-ins made before it are refused, and whoever came in as them since goes too: older code of the office let them
 *  in again), and someone no longer an admin there is no admin by a claim made before it; a newer decision there, or
 *  nothing to do there, leaves things as they are. A change that cannot be told now (no answer, or one that is not one)
 *  waits for its next try, and the ones after it wait with it; so does one with no answer within `tellMs`. Answers how
 *  many were answered. Never rejects. */
export async function passOn(o: Office, parts: { live: LiveHub; tokens: AgentTokens }, now = Date.now(), tellMs = TELL_MS): Promise<number> {
  const host = o.runtime.members;
  let answered = 0;
  try {
    if (!host || !reports(o) || !host.hears()) return 0;
    await listAdminsOnce(o, host, tellMs);
    for (let i = 0; i < PASS_MAX; i++) {
      const r = o.memberChanges.reports()[0];
      if (!r || r.due > now) break;
      let answer: ReportAnswer | null = null, why = '';
      try { answer = answerOf(await within(host.tell(r.subject, r.change, r.at, r.actor), tellMs)); if (!answer) why = 'an answer that is not one'; }
      catch (e) { why = errMsg(e); }
      if (!answer) {
        o.memberChanges.retry(r.seq, why, now);
        log.warn('a change of the admin page did not reach where the office\'s people are kept: it is tried again later', { change: r.change, tries: r.tries + 1, error: why });
        break;
      }
      const got = answer;
      o.store.tx(() => {
        if (got.status === 'done' && (r.change === 'removed' || r.change === 'not_admin')) {
          o.memberChanges.keep(r.identity, r.change, got.at);
          if (r.change === 'removed') carryOut(o, parts, r.identity, 'removed');
        }
        if (got.status === 'done' && r.change === 'admin') o.memberChanges.adminAnswered(r.identity, got.at);
        // not taken there (refused by its rules, or a newer decision of its own): the page lists it, in plain words
        // (that place keeps them as they were there); someone taken out whom it kept in is put back as they were, if
        // they can be
        if (got.status === 'refused' || got.status === 'newer') {
          const back = r.change === 'removed' && got.kept === true && !!r.person && putBack(o, r.person);
          const words = [got.status === 'refused' ? got.why : NEWER_THERE, r.change === 'removed' ? (back ? BACK_AS_THEY_WERE : BACK_AS_SOMEONE_NEW) : ''];
          o.store.setKv(REFUSALS_KEY, [{ name: r.name, change: r.change, why: words.filter(Boolean).join(' '), at: now }, ...refusals(o, now)].slice(0, REFUSALS_MAX));
        }
        o.memberChanges.reported(r.seq);
      });
      answered++;
      if (got.status === 'refused') log.warn('where the office\'s people are kept refused a change of the admin page', { change: r.change, why: got.why });
      else log.info('a change of the admin page reached where the office\'s people are kept', { change: r.change, answer: got.status });
    }
  } catch (e) {
    log.error('the admin page\'s changes could not be passed on now', { error: errMsg(e) });
  }
  return answered;
}

/** Once, at the first pass that where the office's people are kept hears: the admins of the office's own list (not
 *  office.yaml's) who are not admins there are logged, one line each, with the person and their values there. Before,
 *  the admin page could make admins that place never heard of: there they are players, so the page lets them take
 *  nobody out and let nobody back in (it asks that place), until the owner makes them admins there, or ends their admin
 *  role here. Tried again at the next pass when that place does not answer. */
async function listAdminsOnce(o: Office, host: MemberHost, ms: number): Promise<void> {
  if (o.store.kv(ADMINS_CHECKED_KEY, false)) return;
  let admins: string[];
  try { admins = (await within(host.people(), ms)).admins; } catch { return; }
  if (!Array.isArray(admins)) return;
  const there = new Set(admins), fixed = o.cfg.fileAdmins ?? [], ns = claimNamespace(o.cfg.auth);
  for (const person of o.cfg.admins) {
    if (fixed.includes(person)) continue;
    // (one the page made an admin, whose change waits to go there, is one there once it goes)
    const subjects = subjectsOf(o, person);
    if (subjects.some((v) => o.memberChanges.of(`${ns}:${v}`)?.waits.includes('admin'))) continue;
    if (!subjects.some((v) => there.has(v))) log.warn('an admin of the office\'s own list is not an admin where its people are kept: there they act as a player until the owner makes them an admin there, or ends their admin role here', { person, subjects });
  }
  o.store.setKv(ADMINS_CHECKED_KEY, true);
}

/** `p`, or a rejection when it has no answer within `ms` (its answer, if it comes later, is left aside). */
function within<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, no) => {
    timer = setTimeout(() => no(new Error('no answer in time')), ms);
    (timer as { unref?: () => void }).unref?.();
  });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

/** A host's answer to a change passed on, when it is one. */
function answerOf(x: unknown): ReportAnswer | null {
  if (!x || typeof x !== 'object') return null;
  const a = x as Record<string, unknown>;
  if (a.status === 'done') return typeof a.at === 'number' && Number.isFinite(a.at) && a.at > 0 ? { status: 'done', at: Math.floor(a.at) } : null;
  const kept = a.kept === true ? { kept: true } : {};
  if (a.status === 'newer') return { status: 'newer', ...kept };
  if (a.status === 'nothing') return { status: 'nothing' };
  if (a.status === 'refused') return { status: 'refused', why: typeof a.why === 'string' ? a.why.slice(0, 200) : '', ...kept };
  return null;
}

function carryOut(o: Office, parts: { live: LiveHub; tokens: AgentTokens }, identity: string, change: MemberChange): MemberChangeResult {
  const person = o.ids.resolve(identity);
  const p = person ? o.cfg.people.find((x) => x.id === person) : undefined;
  if (!person || !p || p.kind !== 'human') return nothing();
  const out: MemberChangeResult = { person, agents: [], madeFor: [], sockets: 0 };
  if (change === 'removed') {
    const agents = o.cfg.people.filter((x) => x.kind === 'agent' && x.owner === person);
    out.agents = agents.map((x) => x.id);
    // their agents' tokens end, whatever stays below; and the tokens they made for other people's agents (they saw them)
    for (const t of parts.tokens.list()) if (out.agents.includes(t.agent) && !t.revoked_at) parts.tokens.revoke(t.id, null);
    out.madeFor = parts.tokens.endMadeBy(person, null);
    const ov = o.overrides(), added = new Set((ov.people || []).map((x) => x.id));
    const fixed = [p, ...agents].filter((x) => !added.has(x.id));
    if (fixed.length) {
      // office.yaml's people stay (the page never edits that file); their sign-ins are refused all the same
      log.warn('the provider removed someone the office keeps in its office.yaml: they stay there, and their sign-ins from before it are refused', { person, kept: fixed.map((x) => x.id) });
    } else {
      // as the admin page's Remove: the agents first (each id stays taken, with its owner), then the person
      for (const x of [...agents, p]) {
        ov.people = (ov.people || []).filter((y) => y.id !== x.id);
        if (ov.identities) delete ov.identities[x.id];
        dropGithubName(ov, x.id);
        keepRemoved(ov, x);
      }
      if (Array.isArray(ov.admins)) ov.admins = ov.admins.filter((id) => id !== person);
      o.saveOverrides(ov);
    }
    o.pages.endPerson(person, 'removed at the provider');
    for (const id of [person, ...out.agents]) out.sockets += parts.live.endPerson(id);
  } else {
    const ov = o.overrides();
    if (Array.isArray(ov.admins) && ov.admins.includes(person)) {
      ov.admins = ov.admins.filter((id) => id !== person);
      o.saveOverrides(ov);
    }
    if (o.cfg.admins.includes(person)) log.warn('the provider says someone is no longer an admin, and the office\'s office.yaml lists them as one: they stay on its list', { person });
    // no longer an admin: the tokens they made for other people's agents end (they saw them as an admin)
    else out.madeFor = parts.tokens.endMadeBy(person, null, { othersOnly: true });
    o.pages.notAdmin(person);
    out.sockets = parts.live.endPerson(person);
  }
  // a manager token of theirs ends now (the reload did it if the overrides changed)
  o.manager.sync();
  return out;
}

/** The answer for a change with nothing (more) to carry out: a new object each time, never one shared by callers. */
function nothing(): MemberChangeResult { return { person: null, agents: [], madeFor: [], sockets: 0 }; }
