// The world's manager (spec/docs/board.md, The world's manager): an admin's own AI agent, connected to /mcp with a
// token of the scope manager, reads the proof photos that the AI service would read (manager/tools.ts). It reads; the
// server decides: the sure rule makes a proof count, never the manager's word (activity/proofs.ts). A world has one
// manager: a new token ends the one before, any admin cancels it, and it ends when its admin leaves the world or the
// world's list of admins (the list is what the server can check: an admin only by a sign-in's role or group puts
// themselves on it first). The office keeps the token's hash and a short prefix, never the token: it is shown once.
// When a token ends, the proofs that wait for it go to people at once. The manager is no person of the world: no
// list, feed or board shows it as one, and its token opens nothing but its own tools.
import type { Office } from '../office.ts';
import { activityOn } from '../activity/activity.ts';
import { TOKEN, SHOWN, TOKEN_PREFIX } from '../board/tokens.ts';
import { isAgentName, isGameMasterName, isPersonName } from '../gm/names.ts';
import { LINK } from '../gm/texts.ts';
import { oneLineName } from '../one-line.ts';
import { random, sha256 } from '../web.ts';
import { iso, ms } from '../time.ts';
import { aiService } from '../runtime.ts';
import { log } from '../log.ts';

/** A proof waits this long for the manager's reading, then for people; after this long with no call from the
 *  manager, new proofs skip it and wait for people from the start. */
export const MANAGER_WAIT_MS = 30 * 60_000;
/** A manager's name, as an agent's: 1 to 60 characters. */
export const MANAGER_NAME_MAX = 60;
/** A call's time is written at most this often (a call every few seconds writes once a minute). */
const CALL_NOTE_MS = 60_000;
/** The characters of a manager's name: letters, digits, spaces and plain punctuation (it shows in the proofs' words),
 *  and the joiners every other name keeps (ZWNJ U+200C in Persian names, ZWJ U+200D). */
const NAME_CHARS = /^[\p{L}\p{M}0-9 .,'’&–\u200c\u200d-]+$/u;
/** make()'s refusal in a world that does not hear when a person is removed where its people are kept (runtime.ts,
 *  hearsRemovals): the token could not end when its admin leaves. */
export const NO_REMOVALS = 'This world cannot have a manager yet. Its people are kept on its hub, and the world does not hear yet when someone is removed there, so it could not stop that person\'s manager.';

/** An admin's choice on the admin page's AI card (spec/docs/board.md, The AI card): their own agent (a manager token
 *  made), their own key on the hosting service's page (server.ai_key_url), the server's AI service, or no AI. Kept in the
 *  world's store (CHOICE_KEY); none yet: the card is at the top of the admin page. Only `none` changes what the world
 *  does: its manager's token ends, and it sends nothing to an AI service (Manager.noAi), until an admin chooses again.
 *  A manager token made later is the agent's choice. */
/** The answer to an AI choice or undo in a world that does not count real activity (it has no AI card). */
export const NO_AI_HERE = 'This world does not count real activity, so it has no AI to choose.';
export type AiChoice = 'agent' | 'key' | 'service' | 'none';
const CHOICE_KEY = 'ai:choice';
const isChoice = (c: unknown): c is AiChoice => c === 'agent' || c === 'key' || c === 'service' || c === 'none';

/** Why a token ended: a new one, an admin's cancel, its admin left the world or the world's list of admins, or the
 *  world no longer hears when its people are removed (runtime.ts hearsRemovals: a token made before must not outlive
 *  its admin there). */
export type EndReason = 'new' | 'cancel' | 'left' | 'not_admin' | 'no_removals';
export interface ManagerRow {
  id: string; name: string; admin: string; prefix: string; created_at: string; last_used_at: string | null;
  ended_at: string | null; ended_by: string | null; end_reason: EndReason | null;
}

const SCHEMA = `
-- the world's manager tokens: at most one live (ended_at NULL); the ended ones stay, as agents' revoked tokens do
CREATE TABLE IF NOT EXISTS manager_tokens (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, admin TEXT NOT NULL, prefix TEXT NOT NULL, hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL, last_used_at TEXT, ended_at TEXT, ended_by TEXT, end_reason TEXT
);
`;

export class Manager {
  private o: Office;
  constructor(o: Office) { this.o = o; o.store.exec(SCHEMA); }

  private rowOf(r: Record<string, unknown>): ManagerRow {
    const s = (k: string): string | null => (r[k] == null ? null : String(r[k]));
    return {
      id: String(r.id), name: String(r.name), admin: String(r.admin), prefix: String(r.prefix), created_at: String(r.created_at),
      last_used_at: s('last_used_at'), ended_at: s('ended_at'), ended_by: s('ended_by'), end_reason: s('end_reason') as EndReason | null,
    };
  }
  /** The token that has not ended, as the store has it. */
  private live(): ManagerRow | null {
    const r = this.o.store.get('SELECT * FROM manager_tokens WHERE ended_at IS NULL ORDER BY created_at DESC, id DESC LIMIT 1');
    return r ? this.rowOf(r) : null;
  }
  /** Why `admin` may have no manager: the world does not hear removals (runtime.ts), or they left the world or the
   *  world's list of admins; null while they are on it. */
  private gone(admin: string): EndReason | null {
    // a token made where removals were heard, in a world that no longer hears them (a later change turned it off):
    // it could not end when its admin leaves, so it ends now
    if (this.o.runtime.hearsRemovals?.() === false) return 'no_removals';
    const p = this.o.cfg.people.find((x) => x.id === admin);
    if (!p || p.kind !== 'human') return 'left';
    return this.o.cfg.admins.includes(admin) ? null : 'not_admin';
  }

  /** The world's manager now, or null. A token whose admin left the world or its list of admins ends here first. */
  current(): ManagerRow | null {
    const r = this.live();
    if (!r) return null;
    const why = this.gone(r.admin);
    if (!why) return r;
    this.end(r, why, null);
    return null;
  }
  /** After a change of the world's people or admins (the office's reload), and at each tick: ends a token whose admin
   *  is gone. */
  sync(): void { this.current(); }

  /** The manager a bearer token is, or null: not a token, unknown, ended, or its admin gone. `call`: a call of the
   *  manager's own (its MCP endpoint), noted at most once a minute; another door that refuses it notes nothing. */
  check(token: string, call = true): ManagerRow | null {
    if (!TOKEN.test(token)) return null;
    const hit = this.o.store.get('SELECT id FROM manager_tokens WHERE hash = ? AND ended_at IS NULL', sha256(token));
    if (!hit) return null;
    const r = this.current();
    if (!r || r.id !== String(hit.id)) return null;
    const now = this.o.now();
    if (call && (!r.last_used_at || now - ms(r.last_used_at) >= CALL_NOTE_MS)) {
      this.o.store.run('UPDATE manager_tokens SET last_used_at = ? WHERE id = ?', iso(now), r.id);
      r.last_used_at = iso(now);
    }
    return r;
  }
  /** No call from the manager for MANAGER_WAIT_MS (before its first call: since its token was made). New proofs then
   *  wait for people from the start; its next call ends this. */
  asleep(r: ManagerRow, now = this.o.now()): boolean { return now - ms(r.last_used_at ?? r.created_at) >= MANAGER_WAIT_MS; }

  /** Why this world can have no manager now (whoever asks), or null: it does not count real activity, has no board, or
   *  does not hear removals (a token must end when its admin leaves: a world that does not hear it gives out none). */
  refusal(): string | null {
    if (!activityOn(this.o)) return 'A manager reads proof photos, and this world does not count real activity.';
    if (!this.o.cfg.sources.some((s) => s.type === 'board' && s.enabled !== false && this.o.connectors.has(s.id))) return 'This world has no board, so it has no manager.';
    if (this.o.runtime.hearsRemovals?.() === false) return NO_REMOVALS;
    return null;
  }

  /** Makes the world's manager token for `admin` (a person on the world's list of admins), with the name the admin
   *  gives the agent, and ends the token before (its proofs go to people). The token is in the answer only. */
  make(nameIn: unknown, admin: string): { token: string; row: ManagerRow } | { error: string } {
    const refused = this.refusal();
    if (refused) return { error: refused };
    if (this.gone(admin)) return { error: 'Only a person on this world\'s list of admins can connect a manager. Make yourself an admin there first (People, Make admin).' };
    // on one line (one-line.ts): a mark nobody sees in the field is taken out, never a reason to refuse the name
    const name = oneLineName(nameIn);
    if (!name || name.length > MANAGER_NAME_MAX) return { error: `Give your agent a name (1 to ${MANAGER_NAME_MAX} characters), such as "Rosa's Claude".` };
    if (!NAME_CHARS.test(name) || !/\p{L}/u.test(name) || LINK.test(name)) return { error: 'Use letters, digits, spaces and . , \' & - in the name.' };
    if (isGameMasterName(name)) return { error: 'Game Master is the world\'s own name. Give your agent another name.' };
    if (isPersonName(name, this.o.cfg.people)) return { error: 'That is the name of a person in this world. Give your agent another name.' };
    // nor an agent's: "Checked by Mint" must not look like the work of a person's agent of that name
    if (isAgentName(name, this.o.cfg.people)) return { error: 'That is the name of an agent in this world. Give your agent another name.' };
    const token = TOKEN_PREFIX + random(32), at = iso(this.o.now());
    const row: ManagerRow = { id: 'm_' + random(9), name, admin, prefix: token.slice(0, SHOWN), created_at: at, last_used_at: null, ended_at: null, ended_by: null, end_reason: null };
    let moved = 0;
    this.o.store.tx(() => {
      const old = this.live();
      if (old) moved += this.endRow(old, 'new', admin);
      this.o.store.run('INSERT INTO manager_tokens (id, name, admin, prefix, hash, created_at) VALUES (?,?,?,?,?,?)', row.id, name, admin, row.prefix, sha256(token), at);
      // the checker changes: the proofs the AI service has not answered go to people
      moved += this.o.activity.proofs.checkerChanged();
      // the AI card's choice: the admin's own agent
      this.o.store.setKv(CHOICE_KEY, 'agent');
    });
    log.info('manager token made', { id: row.id, admin });
    if (moved) this.o.changed(['activity']);
    return { token, row };
  }
  /** An admin's cancel: the token ends at once, and the proofs that wait for it go to people. False when there is
   *  none. */
  cancel(by: string | null): boolean {
    const r = this.live();
    if (!r) return false;
    this.end(r, 'cancel', by);
    return true;
  }
  private end(r: ManagerRow, why: EndReason, by: string | null): void {
    const moved = this.o.store.tx(() => this.endRow(r, why, by));
    if (moved) this.o.changed(['activity']);
  }
  /** Ends a token (inside the caller's transaction) and gives its waiting proofs to people: how many moved. */
  private endRow(r: ManagerRow, why: EndReason, by: string | null): number {
    if (!Number(this.o.store.run('UPDATE manager_tokens SET ended_at = ?, ended_by = ?, end_reason = ? WHERE id = ? AND ended_at IS NULL', iso(this.o.now()), by, why, r.id).changes)) return 0;
    const moved = this.o.activity.proofs.managerEnded(r);
    this.o.store.whenDurable(() => log.info('manager token ended', { id: r.id, why, ...(by ? { by } : {}), proofs: moved }));
    return moved;
  }

  // ---- the AI card's choice ----
  /** The admin's choice on the AI card, or null while nobody chose (a manager made before the card: the agent). */
  choice(): AiChoice | null {
    const c = this.o.store.kv<unknown>(CHOICE_KEY, null);
    return isChoice(c) ? c : this.live() ? 'agent' : null;
  }
  /** No AI: the world sends nothing to an AI service (proofs, the summary, the colour), whatever the server has. */
  noAi(): boolean { return this.choice() === 'none'; }
  /** Whether the server has an AI service for the world (its runtime's, or the environment's), whatever the choice. */
  hasService(): boolean { return !!aiService(this.o.runtime); }
  /** An admin's choice on the AI card (the agent's is make()): `key`, the hosting service's page for the world's own
   *  key (only with server.ai_key_url); `service`, the server's AI service (only when it has one); `none`, no AI, and
   *  the proofs that wait for the AI service go to people, at once. One way at a time: the manager's token ends (its
   *  proofs go to people). An error in plain words when the choice is not offered here. */
  choose(c: unknown, by: string | null): { ok: true } | { error: string } {
    if (!activityOn(this.o)) return { error: NO_AI_HERE };
    if (c === 'key' && !this.o.cfg.server.ai_key_url) return { error: 'This world has no page for an AI key of its own.' };
    if (c === 'service' && !this.hasService()) return { error: 'This server has no AI service.' };
    if (c !== 'key' && c !== 'service' && c !== 'none') return { error: 'Choose key, service or none (Use my agent makes a token).' };
    let moved = 0;
    this.o.store.tx(() => {
      const r = this.live();
      if (r) moved += this.endRow(r, 'cancel', by);
      if (c === 'none') moved += this.o.activity.proofs.checkerChanged();
      this.o.store.setKv(CHOICE_KEY, c);
    });
    log.info('ai choice', { choice: c, ...(by ? { by } : {}) });
    if (moved) this.o.changed(['activity']);
    return { ok: true };
  }

  /** Who reads proof photos now (GET <board>, proof_checker): the manager, the AI service, or nobody (null). */
  checkerDoc(): { by: 'agent'; agent: string } | { by: 'ai' } | null {
    const m = this.current();
    if (m) return { by: 'agent', agent: m.name };
    return this.o.activity.proofs.aiChecks() ? { by: 'ai' } : null;
  }
  /** The admin page's part (its AI card): the manager, when it last called, whether it sleeps, how many proofs wait
   *  for it and since when the oldest does, and until when the week's summary and the day's colour wait for it; null
   *  without one. */
  state(now = this.o.now()): Record<string, unknown> | null {
    const r = this.current();
    if (!r) return null;
    const admin = this.o.cfg.people.find((p) => p.id === r.admin), waits = this.o.activity.proofs.waitingFor(r.id, now);
    const summary = this.o.gm.summaryFor(r, now), colour = this.o.gm.commentary.colourFor(r, now);
    return {
      id: r.id, name: r.name, admin: r.admin, admin_name: admin?.name ?? r.admin, prefix: r.prefix, created_at: r.created_at,
      last_call_at: r.last_used_at, asleep: this.asleep(r, now), waiting: waits.length,
      oldest_at: waits.length ? iso(Math.min(...waits.map((x) => ms(x.until))) - MANAGER_WAIT_MS) : null,
      summary_until: summary ? iso(summary.until) : null, colour_until: colour ? iso(colour.until) : null,
    };
  }
}
