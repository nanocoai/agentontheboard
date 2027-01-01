// What a world's store keeps of a person, by their id: their points (the ledger), posts on the board, activity,
// proofs, matches, the shop's items, sign-ins, agents' tokens and the rest below. A new member or agent never takes an
// id the store keeps anything of (takenIds in board/agent-ids.ts), so nobody new inherits what a person left: also
// where an admin removed them before the office kept removed people's ids, or a hand edit took them out of the
// config. Every table of the store is named here: in HISTORY with the columns that hold a person's id, or in
// NO_PERSON with why it holds none (test/person-ids.test.ts fails on a table that is in neither).
import type { SqlValue } from './db/driver.ts';
import type { Office } from './office.ts';

/** How a column holds a person's id: as its whole value ('id'), or as a string in its JSON ('json': in a list, or as
 *  an object's key or value). A JSON match is exact, letter case too: ids are lower case, and some of these columns
 *  keep display names next to the ids (a Game Master week's first names, a bot's "Nova" or a team's "Reds" in a
 *  line-up), which take nothing. Another string that is the same (a team's id, a role) costs a newcomer only a suffix
 *  (name-2), never someone's history. */
export type Holds = 'id' | 'json';
export interface HistoryColumn { table: string; column: string; holds: Holds; where?: string }

const cols = (table: string, columns: string, holds: Holds = 'id', where?: string): HistoryColumn[] =>
  columns.split(' ').map((column) => ({ table, column, holds, ...(where ? { where } : {}) }));

/** The columns that hold a person's id, those with an index on it first. A post's text that mentions "@id" does not
 *  count: those are someone else's words, and may name a person before they join. */
export const HISTORY: readonly HistoryColumn[] = [
  ...cols('ledger', 'person'),
  ...cols('board_threads', 'author'), ...cols('board_replies', 'author'),
  ...cols('activity_days', 'person'), ...cols('activity_best', 'person'), ...cols('activity_months', 'person'), ...cols('activity_deletes', 'person'),
  ...cols('proofs', 'person'), ...cols('proof_tries', 'person'), ...cols('asks', 'person'), ...cols('presence', 'person'),
  ...cols('inventory', 'person'), ...cols('worn', 'person'), ...cols('shown', 'person'),
  ...cols('inventory', 'via', 'json'), // who paid for a thing on an agent's desk (agent-desks.ts)
  ...cols('homes', 'person from_p'), ...cols('home_stars', 'person home'), ...cols('looks', 'person by_person'), ...cols('files', 'person'),
  ...cols('oauth_families', 'person'), ...cols('agent_tokens', 'agent'),
  ...cols('board_threads', 'resolved_by'), ...cols('board_threads', 'ask', 'json'), ...cols('proofs', 'approved_by'),
  ...cols('agent_tokens', 'created_by revoked_by'), ...cols('manager_tokens', 'admin ended_by'), ...cols('page_sessions', 'person'), ...cols('actions', 'person'),
  ...cols('rooms', 'holder'), ...cols('challenges', 'from_p to_p'), ...cols('owes', 'person to_p'),
  ...cols('match_results', 'winner loser best'), ...cols('match_reports', 'person winner'),
  ...cols('world_matches', 'best by'), ...cols('world_matches', 'home away rewards', 'json'),
  ...cols('gm_weeks', 'facts', 'json'), ...cols('gm_replies', 'done', 'json'), ...cols('news', 'by'),
  ...cols('waits', 'from_person from_identity'), ...cols('waits', 'to_identities', 'json'),
  // a few values keep people by id: presence (each source's, the states, and who was here by their open app), the room
  // queue, the world matches' teams, who gave to a build and who was there (flight.ts), the pings (pings.ts), who left with a look (looks/looks.ts)
  ...cols('kv', 'value', 'json', "(key LIKE 'presence:%' OR key IN ('rooms:queue', 'wm:teams', 'wm:split', 'flight', 'flight:flown', 'flight:built', 'pings', 'pings:sent', 'looks:left'))"),
  // the office's own events name people by id (a source's name them by identity, github:<login>): the biggest table
  ...cols('events', 'actor'), ...cols('events', 'targets', 'json'),
];

/** The tables that keep nothing of a person by id, and why. HISTORY reads values only, never keys, and a few keys do
 *  name a person: meta's joined:<id> and weekly-checked:<id> (rules/engine.ts), kv's oauth:gen:<id> (oauth.ts). A
 *  newcomer with such an id takes over nothing by them: every newcomer has a joined_at (office.ts, board/tokens.ts),
 *  which counts before a joined:<id>, and after a weekly-checked:<id> from before they came; an oauth:gen:<id> only
 *  starts their sign-ins at a later generation, so tokens from before stay refused. */
export const NO_PERSON: Readonly<Record<string, string>> = {
  meta: 'the store\'s own values: when it was made, its counters; person ids only in keys (joined:<id>, weekly-checked:<id>)',
  changes: 'the change log of the feed\'s sections',
  sources: 'each source\'s sync state',
  raw_items: 'the sources\' own items, with their names for people (a login), never a person id',
  identities_seen: 'the names in sources that map to nobody',
  deliveries: 'webhook deliveries\' ids',
  oauth_refresh: 'refresh tokens\' hashes: their family (oauth_families) names the person',
  upgrades: 'what the office\'s upgrades got: who gave is in the ledger',
  gm_challenges: 'a week\'s challenges: who did one is in gm_replies and the ledger',
  gm_match_lines: 'a match\'s commentary, with the players\' short names: its players are in world_matches',
  member_changes: 'what the identity provider told of its people (member-changes.ts), by their name there (an identity), never a person id; it cuts only sign-ins made before the change',
  member_reports: 'the admin page\'s changes of people that wait to be passed on to where they are kept (member-changes.ts reports), by their name there (an identity) and the name they had, never a person id; each goes once it is answered',
};

/** Whether the store keeps anything of this id: one query, which stops at the first column that holds it. A table the
 *  store does not have keeps nothing. A JSON column matches the id as a JSON string, case-sensitively (instr; LIKE
 *  would ignore letter case). The query stays inside a world's SQL limits (db/driver.ts) however many columns HISTORY
 *  names: one EXISTS a column, joined by OR as a balanced tree (SQLite reads the parts in order and stops at the first
 *  that is true; the depth grows with the log of their number), no UNION, and two values: ?1 the id, ?2 its JSON. */
export function hasHistory(o: Office, id: string): boolean {
  if (!id) return false;
  const have = new Set(o.store.all("SELECT name FROM sqlite_master WHERE type = 'table'").map((r) => String(r.name)));
  const cols = HISTORY.filter((c) => have.has(c.table));
  if (!cols.length) return false;
  const parts = cols.map((c) => `EXISTS (SELECT 1 FROM ${c.table} WHERE ${c.holds === 'id' ? `${c.column} = ?1` : `instr(${c.column}, ?2) > 0`}${c.where ? ` AND ${c.where}` : ''})`);
  // a statement takes as many values as the highest ?N it names: ?2 only where a JSON column is there
  const p: SqlValue[] = cols.some((c) => c.holds === 'json') ? [id, JSON.stringify(id)] : [id];
  return Number(o.store.get(`SELECT ${anyOf(parts)} AS hit`, ...p)?.hit) === 1;
}

/** a OR b OR c ..., the parts in this order, as a balanced tree: ((a OR b) OR (c OR d)). */
function anyOf(parts: readonly string[]): string {
  if (parts.length === 1) return parts[0];
  const half = Math.ceil(parts.length / 2);
  return `(${anyOf(parts.slice(0, half))} OR ${anyOf(parts.slice(half))})`;
}
