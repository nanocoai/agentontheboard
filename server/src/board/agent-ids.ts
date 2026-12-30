// People's and agents' ids over time (docs/board.md, Connect an agent; spec/docs/privacy.md, item 11). An id stays
// the person's or agent's that had it: a new member (office.ts) or agent (board/tokens.ts) never takes an id that
// someone has now, that was a person's or an agent's an admin removed, or that the store keeps anything of
// (person-history.ts: points, posts, activity, proofs, sign-ins, tokens and more). So nobody new inherits what someone
// left, and an agent's old posts never turn into someone else's. The overrides keep the id of each person and agent
// an admin removes (admin.ts); the store's check covers the ids of people removed before they were kept, or by hand.
// An agent's posts stay on its owner's side after an admin removes it: the overrides keep its owner too, and the
// owner's "Delete all my activity" blanks its replies (activity/proofs.ts). That delete, and the owner's own removal
// from the office, then drop the owner from the record (forgetOwner, keepRemoved): nothing names them there any more.
// The ids stay. An owner whose removal does not hold (a hosted world whose hub keeps them in: member-changes.ts
// putBack) is back as they were, and so is the record of their removed agents (ownAgain).
import type { Office } from '../office.ts';
import type { Overrides, PersonConfig, RemovedAgent } from '../config.ts';
import type { Taken } from '../github-app.ts';
import { hasHistory } from '../person-history.ts';
import { log } from '../log.ts';

/** The removed agents of an overrides file: each entry with an id, and its owner while it has one. A value that is not
 *  a list (a hand edit) has none, and an entry that is not one is left out, so a removal still works; the next write
 *  keeps only these (an older file's removed_at too goes: nothing reads it). */
function entries(list: unknown): RemovedAgent[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((x): RemovedAgent[] => {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !x.id) return [];
    return [typeof x.owner === 'string' && x.owner ? { id: x.id, owner: x.owner } : { id: x.id }];
  });
}

/** The removed people of an overrides file: their ids. As with the removed agents, a value that is not a list has
 *  none, and an entry that is not an id is left out (the next write keeps only these). */
function peopleEntries(list: unknown): string[] {
  return Array.isArray(list) ? [...new Set(list.filter((x): x is string => typeof x === 'string' && !!x))] : [];
}

/** The agents removed on the admin page, as the overrides keep them. */
function removed(o: Office): RemovedAgent[] {
  return entries(o.overrides().removed_agents);
}

/** The ids of an owner's agents: those the office has now, and those an admin removed while they still own them. */
export function agentsOf(o: Office, owner: string): string[] {
  const now = [...o.ids.people.values()].filter((p) => p.kind === 'agent' && p.owner === owner).map((p) => p.id);
  return [...new Set([...now, ...removed(o).filter((x) => x.owner === owner).map((x) => x.id)])];
}

/** The ids a new member or agent may not take (personId, freeAgentId): everyone's now, the removed people's and
 *  agents', and every id the store keeps anything of (person-history.ts; an agent's token too, also a revoked one).
 *  The store is asked one id at a time: only for the ids a newcomer would get. */
export function takenIds(o: Office): Taken {
  const ov = o.overrides();
  const ids = new Set([...o.cfg.people.map((p) => p.id), ...entries(ov.removed_agents).map((x) => x.id), ...peopleEntries(ov.removed_people)]);
  return { has: (id) => ids.has(id) || hasHistory(o, id), add: (id) => ids.add(id) };
}

/** The removed agents with an owner's link dropped, or null when none had it. */
function withoutOwner(list: RemovedAgent[], owner: string): RemovedAgent[] | null {
  return list.some((x) => x.owner === owner) ? list.map((x) => (x.owner === owner ? { id: x.id } : x)) : null;
}

/** The overrides about to be saved when an admin removes a person or an agent: the id is kept, a removed agent's with
 *  its owner, and a removed person is no removed agent's owner any more. */
export function keepRemoved(ov: Overrides, p: PersonConfig): void {
  if (ov.removed_agents !== undefined && !Array.isArray(ov.removed_agents)) log.warn('removed_agents in the overrides file is not a list: it is written again as one');
  const list = entries(ov.removed_agents);
  if (p.kind === 'agent') {
    ov.removed_agents = [...list.filter((x) => x.id !== p.id), p.owner ? { id: p.id, owner: p.owner } : { id: p.id }];
    return;
  }
  if (ov.removed_people !== undefined && !Array.isArray(ov.removed_people)) log.warn('removed_people in the overrides file is not a list: it is written again as one');
  ov.removed_people = [...peopleEntries(ov.removed_people).filter((x) => x !== p.id), p.id];
  const next = withoutOwner(list, p.id);
  if (next) ov.removed_agents = next;
}

/** A removed person who is back as they were (member-changes.ts putBack): their id is a person's again, so it leaves
 *  the removed people's list (it stays taken all the same). True when it was on it. */
export function unremoved(ov: Overrides, id: string): boolean {
  const list = peopleEntries(ov.removed_people);
  if (!list.includes(id)) return false;
  ov.removed_people = list.filter((x) => x !== id);
  return true;
}

/** The ids of the removed agents an owner has in an overrides file: the links their own removal drops (keepRemoved).
 *  A Remove that is passed on keeps them with its copy of the person (member-changes.ts takenOutOf). */
export function removedOwnedBy(ov: Overrides, owner: string): string[] {
  return entries(ov.removed_agents).filter((x) => x.owner === owner).map((x) => x.id);
}

/** The overrides about to be saved when a removed person is back as they were (member-changes.ts putBack): the removed
 *  agents they owned at their removal (`ids`) are theirs again, so that their "Delete all my activity" blanks those
 *  agents' replies too. Only an agent that is still on the list with no owner, and whose id nobody has now
 *  (`isSomeone`), comes back: one that got another owner since, left the list or is someone's again stays as it is.
 *  The ids that came back. */
export function ownAgain(ov: Overrides, owner: string, ids: readonly string[], isSomeone: (id: string) => boolean): string[] {
  const wanted = new Set(ids), back: string[] = [];
  const list = entries(ov.removed_agents).map((x) => {
    if (!wanted.has(x.id) || x.owner || isSomeone(x.id)) return x;
    back.push(x.id);
    return { id: x.id, owner };
  });
  if (back.length) ov.removed_agents = list;
  return back;
}

/** A person's "Delete all my activity", after their agents' replies have lost their text: the removed agents they
 *  owned are no longer theirs in the overrides (their ids stay). True when the overrides changed. */
export function forgetOwner(o: Office, owner: string): boolean {
  const ov = o.overrides();
  const next = withoutOwner(entries(ov.removed_agents), owner);
  if (!next) return false;
  ov.removed_agents = next;
  o.saveOverrides(ov);
  return true;
}

/** How many agents an office may add: so many, and three for each person where that is more. */
export const MOST_AGENTS = 200;
/** Why one more agent cannot be added, in words for the admin's page, or null: there is room. */
export function noRoomForAgent(o: Office): string | null {
  const people = [...o.ids.people.values()], agents = people.filter((p) => p.kind === 'agent').length;
  const most = Math.max(MOST_AGENTS, 3 * (people.length - agents));
  return agents < most ? null : `This office has ${agents} agents, and there is room for ${most}. Remove one that nobody needs any more, then add this one.`;
}

/** The first of base, base-2, base-3 … that nobody may take (takenIds): no person or agent has it now, no removed one
 *  had it, and the store keeps nothing of it; '' when there is none below 1000. */
export function freeAgentId(o: Office, base: string): string {
  const taken = takenIds(o);
  for (let i = 1; i < 1000; i++) {
    const id = i === 1 ? base : `${base}-${i}`;
    if (!taken.has(id)) return id;
  }
  return '';
}
