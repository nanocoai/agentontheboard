// Agents' tokens. An agent (a person of kind agent in the office) uses its own token for the board's web API and the
// MCP endpoint, and the token acts only as that agent. The office keeps the token's hash and a short prefix that
// tells tokens apart, never the token: it is shown once, when an admin adds the agent on the admin page. Revoking a
// token ends it at once; removing the agent from the office ends its tokens too, and so does removing the admin who
// made it, or making them a player when it is another person's agent (they saw it as an admin): the agent then needs a
// new token from an admin, and its refused calls say so.
import type { Office } from '../office.ts';
import type { Viewer } from '../types.ts';
import type { PersonConfig } from '../config.ts';
import type { AgentTokenRow } from '../store.ts';
import { random, sha256 } from '../web.ts';
import { iso, ms } from '../time.ts';
import { log } from '../log.ts';
import { isGameMasterName, isPersonName } from '../gm/names.ts';
import { oneLineName } from '../one-line.ts';
import { freeAgentId, noRoomForAgent } from './agent-ids.ts';

export const TOKEN_PREFIX = 'aot_';
/** aot_ and 32 random bytes in base64url (an agent's token, and the world's manager's: manager/manager.ts). */
export const TOKEN = /^aot_[A-Za-z0-9_-]{43}$/;
/** Characters of a token the admin page shows (the prefix and 6 more). */
export const SHOWN = TOKEN_PREFIX.length + 6;
const NAME_MAX = 60;

export interface TokenInfo extends AgentTokenRow { agent_name: string; owner: string | null }

/** True when a bearer value looks like an agent token (it is then checked as one, never as a sign-in). */
export const isAgentToken = (t: string): boolean => t.startsWith(TOKEN_PREFIX);

/** The answer to an agent token that does not work (refusal). */
export const TOKEN_REFUSED = 'This agent token is not valid or was revoked.';
/** The answer to a token that ended (revoked, or its maker left the office or is no longer an admin) of an agent that
 *  is still in the office: what its owner does now. */
export const TOKEN_ENDED = 'This agent\'s token has ended, so the agent needs a new one. Ask an admin of this world to make it on the admin page.';

export class AgentTokens {
  private o: Office;
  constructor(office: Office) { this.o = office; }

  /** The agent a token acts as, or null (unknown, revoked, or the agent is no longer in the office). */
  check(token: string): string | null {
    if (!TOKEN.test(token)) return null;
    const row = this.o.store.agentTokenByHash(sha256(token));
    if (!row) return null;
    const p = this.o.ids.people.get(row.agent);
    if (!p || p.kind !== 'agent' || (p.owner && !this.o.ids.people.has(p.owner))) return null;
    const now = this.o.now();
    // when it was last used, at most once a minute
    if (!row.last_used_at || now - ms(row.last_used_at) > 60_000) this.o.store.agentTokenUsed(row.id, iso(now));
    return row.agent;
  }
  /** The viewer a token is: its agent, a member, never an admin. */
  viewer(token: string): Viewer | null {
    const agent = this.check(token);
    return agent ? { person: agent, member: true, admin: false } : null;
  }

  list(): TokenInfo[] {
    return this.o.store.agentTokens().map((t) => { const p = this.o.ids.people.get(t.agent); return { ...t, agent_name: p?.name || t.agent, owner: p?.owner ?? null }; });
  }

  /** Adds an agent with a name and an owner (or finds the owner's agent of that name) and makes a token for it. The
   * token is in the answer only. */
  add(nameIn: unknown, ownerIn: unknown, by: string | null): { agent: string; name: string; owner: string; token: string; info: TokenInfo } | { error: string } {
    // on one line (one-line.ts): a mark nobody sees in the form is taken out, never a reason to refuse the name
    const name = oneLineName(nameIn);
    const owner = typeof ownerIn === 'string' ? ownerIn.trim() : '';
    if (!name || name.length > NAME_MAX) return { error: `Give the agent a name (1 to ${NAME_MAX} characters).` };
    if (isGameMasterName(name)) return { error: 'Game Master is the world\'s own name. Give the agent another name.' };
    const op = this.o.ids.people.get(owner);
    if (!op || op.kind !== 'human') return { error: 'Pick the person who owns the agent.' };
    // the owner's agent of this name, if the office has one (whatever its id: office.yaml may name it), else a new id
    // that was never anyone's (board/agent-ids.ts: a removed agent's posts never turn into this one's)
    const agent: PersonConfig | undefined = this.o.cfg.people.find((p) => p.kind === 'agent' && p.owner === owner && p.name.toLowerCase() === name.toLowerCase());
    const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'agent';
    // a new agent never takes a person's name, as it looks ("Bob Example", "Bоb Example" with a Cyrillic о)
    if (!agent && isPersonName(name, this.o.cfg.people)) return { error: 'That is the name of a person in this world. Give the agent another name.' };
    const full = agent ? null : noRoomForAgent(this.o);
    if (full) return { error: full };
    const id = agent?.id || freeAgentId(this.o, base);
    if (!id) return { error: 'Pick another name.' };
    if (!agent) {
      // a new agent: in the overrides file, with its owner; not drawn in the office until someone gives it a seat
      const ov = this.o.overrides();
      ov.people = [...(ov.people || []), { id, kind: 'agent', name, owner, shown: false, joined_at: iso(this.o.now()) }];
      try { this.o.saveOverrides(ov); } catch (e) { return { error: (e instanceof Error ? e.message : String(e)).split('\n')[0] }; }
    }
    const token = TOKEN_PREFIX + random(32);
    const row: AgentTokenRow = { id: 'k_' + random(9), agent: id, prefix: token.slice(0, SHOWN), created_at: iso(this.o.now()), created_by: by, last_used_at: null, revoked_at: null, revoked_by: null };
    this.o.store.addAgentToken(row, sha256(token));
    log.info('agent token made', { agent: id, owner, id: row.id, by });
    const shown = agent?.name || name;
    return { agent: id, name: shown, owner, token, info: { ...row, agent_name: shown, owner } };
  }

  revoke(id: unknown, by: string | null): boolean {
    if (typeof id !== 'string' || !this.o.store.agentToken(id)) return false;
    const done = this.o.store.revokeAgentToken(id, iso(this.o.now()), by);
    if (done) log.info('agent token revoked', { id, by });
    return done;
  }

  /** Ends the live tokens that `maker` made: an admin makes a token for anyone's agent and sees it, so when the maker
   *  leaves the office (Remove, or the identity provider's removal: member-changes.ts), the tokens they saw end too;
   *  and when they are no longer an admin (`othersOnly`), those of other people's agents (an agent of their own is
   *  still theirs, with its tokens). The agents stay; each needs a new token from an admin, and its refused calls say
   *  so (refusal). Answers the agents whose tokens ended. */
  endMadeBy(maker: string, by: string | null, { othersOnly = false }: { othersOnly?: boolean } = {}): string[] {
    const agents = new Set<string>();
    for (const t of this.o.store.agentTokens()) {
      if (t.created_by !== maker || t.revoked_at) continue;
      if (othersOnly && this.o.ids.people.get(t.agent)?.owner === maker) continue;
      if (this.revoke(t.id, by)) agents.add(t.agent);
    }
    return [...agents];
  }

  /** The words for a token that check() refused: an ended token of an agent that is still in the office says that the
   *  agent needs a new token from an admin (its owner reads the agent's refused calls); any other, TOKEN_REFUSED. */
  refusal(token: string): string {
    const row = TOKEN.test(token) ? this.o.store.endedAgentToken(sha256(token)) : null;
    const p = row ? this.o.ids.people.get(row.agent) : undefined;
    return p && p.kind === 'agent' && (!p.owner || this.o.ids.people.has(p.owner)) ? TOKEN_ENDED : TOKEN_REFUSED;
  }
}
