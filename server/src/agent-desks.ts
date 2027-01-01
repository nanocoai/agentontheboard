// The desk of an AI agent (docs/looks.md, Build its desk). A person buys things for the desk of an agent that is theirs,
// or gives it some of their own. Such a thing is the agent's then: it stands in the feed's shop.inventory under the
// agent's id. An agent has no coins, so its owner paid, and the thing's own row says so: its via is not `shop` but
// ["shop","alice"], how it was got and by whom. Balances are counted from what people own (rules/balances.ts), so the
// thing counts for the one who paid for it, wherever it stands: giving it away brings no coins, and taking it back
// costs none. It is one row that moves, so there is never a second thing, and never none.
//
// An agent that leaves the office or gets another owner leaves its desk behind: its things go back to whoever paid for
// them (bringBack). Whoever has the same thing already gets the coins back instead.
import type { CatalogItem } from './config.ts';
import type { Office } from './office.ts';
import type { Store } from './store.ts';
import { nameIn } from './one-line.ts';
import { iso } from './time.ts';

/** A thing on an agent's desk that its owner paid for. was: how they got it, as their own row said (shop, opening). */
export interface Given { agent: string; item: string; paid: number; was: string; payer: string }

/** What an agent's desk takes: things on it and beside it, another desk, another chair. */
export const deskSlot = (slot: unknown): boolean => slot === 'deskset' || slot === 'chair';
export const forDesk = (it: CatalogItem): boolean => it.place === 'desk' || it.place === 'floor' || deskSlot(it.slot);

export const viaOf = (was: string, payer: string): string => JSON.stringify([was, payer]);
/** Who paid for the thing of an agent, and how; null for a row of anybody's own. */
export function paidBy(via: unknown): { was: string; payer: string } | null {
  if (typeof via !== 'string' || !via.startsWith('[')) return null;
  const [was, payer] = JSON.parse(via) as unknown[];
  return typeof was === 'string' && typeof payer === 'string' ? { was, payer } : null;
}

/** Everything that somebody paid for and an agent has, in one question for the whole office. */
export function given(store: Store): Given[] {
  return store.all("SELECT person, item, paid, via FROM inventory WHERE via LIKE '[%' ORDER BY person, at, rowid").flatMap((r) => {
    const by = paidBy(r.via);
    return by ? [{ agent: String(r.person), item: String(r.item), paid: Number(r.paid), ...by }] : [];
  });
}

/** Nobody sees it on this desk any more. */
function putAway(store: Store, item: string, person: string): void {
  store.run('DELETE FROM shown WHERE person = ? AND item = ?', person, item);
  store.run('DELETE FROM worn WHERE person = ? AND item = ?', person, item);
}
/** One thing changes hands: it leaves the desk where it stood. */
export function hand(store: Store, item: string, from: string, to: string, via: string): void {
  putAway(store, item, from);
  store.run('UPDATE inventory SET person = ?, via = ? WHERE person = ? AND item = ?', to, via, from, item);
}

/** Sees to it that every agent's things belong to an agent of the one who paid for them. When an office starts, and
 *  after each change of its people. */
export function bringBack(o: Office): void {
  const { store, cfg } = o;
  for (const g of given(store)) {
    const a = o.ids.people.get(g.agent);
    if (a?.kind === 'agent' && a.owner === g.payer) continue;
    if (!store.get('SELECT 1 FROM inventory WHERE person = ? AND item = ?', g.payer, g.item)) { hand(store, g.item, g.agent, g.payer, g.was); continue; }
    // they have one already: this one goes, and what it counted for in their coins comes back
    putAway(store, g.item, g.agent);
    store.run('DELETE FROM inventory WHERE person = ? AND item = ?', g.agent, g.item);
    const it = cfg.shop.items.find((x) => x.id === g.item), at = iso(o.now());
    const coins = cfg.rules.spend.reprice ? (it?.free ? 0 : it?.price ?? g.paid) : g.was === 'shop' ? g.paid : 0;
    if (coins) store.appendLedger({ id: `spend:back:${g.payer}:${g.agent}:${g.item}:${at}`, person: g.payer, at, rule: 'buy', kind: 'spend', xp: 0, coins, text: `${nameIn(it?.name ?? g.item)} came back`, group_key: null, meta: { item: g.item } });
  }
}
