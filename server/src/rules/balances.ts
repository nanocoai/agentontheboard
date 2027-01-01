// Balances are always derived from the append-only ledger (never stored):
//   XP     = earned - penalties, applied in time order and never below 0 (a penalty on 0 XP is forgiven)
//   coins  = max(0, XP + gifts - spent)
//   spent  = owned items at today's catalogue price (collectibles at the price paid) + donations + rent + hello coins
//            given (rules.spend.reprice: true, the default), or the sum of all spending entries (false).
//            Owned are also the things on the desks of one's agents that one paid for (agent-desks.ts)
import type { OfficeConfig } from '../config.ts';
import type { Store } from '../store.ts';
import type { IdentityMap } from '../identity.ts';
import type { LedgerEntry } from '../types.ts';
import { ms } from '../time.ts';
import { nameIn } from '../one-line.ts';
import { deletedHistory, isDeletedLine, type DeleteMark } from '../activity/deleted.ts';
import { paidBy, type Given } from '../agent-desks.ts';

export interface HistoryLine { at: string; rule: string; xp?: number; coins?: number; text?: string; event?: string; open?: boolean; source?: string | null; scope?: string | null }
export interface Balance {
  person: string; xp: number; coins: number; earned: number; penalties: number; gifts: number; spent: number;
  /** The XP of the last seven days: earned less penalties, without what an office started with and deleted activity. */
  week: number;
  level: { n: number; name: string; progress: number; next_xp: number | null };
  history: HistoryLine[];
}

const ITEM_RULES = new Set(['buy', 'buy_collectible']);
const WEEK = 7 * 86_400_000;

export function levelOf(cfg: OfficeConfig, xp: number): Balance['level'] {
  const L = cfg.rules.levels;
  let i = 0;
  while (i + 1 < L.length && xp >= L[i + 1].xp) i++;
  const next = L[i + 1]?.xp ?? null;
  const progress = next == null ? 1 : Math.max(0, Math.min(1, (xp - L[i].xp) / (next - L[i].xp)));
  return { n: i + 1, name: L[i].name, progress: Math.round(progress * 1000) / 1000, next_xp: next };
}

/** What a person's owned items count for in `spent`. gave: what they paid for and an agent of theirs has. */
export function itemsValue(cfg: OfficeConfig, store: Store, person: string, gave: readonly Given[] = []): number {
  if (!cfg.rules.spend.reprice) return 0;
  const price = new Map([...cfg.shop.items, ...cfg.shop.homes.things].map((i) => [i.id, i.free ? 0 : i.price]));
  let sum = 0;
  for (const g of gave) sum += price.get(g.item) ?? g.paid;
  for (const r of store.all('SELECT item, paid, via FROM inventory WHERE person = ?', person)) {
    const via = String(r.via);
    if (paidBy(via)) continue;
    if (via === 'collectible' || via === 'opening-collectible') sum += Number(r.paid);
    else sum += price.has(String(r.item)) ? price.get(String(r.item))! : Number(r.paid);
  }
  return sum;
}

/** A person's balance and history. `deleted`: their last "Delete all my activity" (activity/deleted.ts): the lines
 *  their activity paid up to it count, but show as one line for the points and one for the coins. */
export function deriveBalance(cfg: OfficeConfig, store: Store, ids: IdentityMap, person: string, now: number, waitOpen: (waitId: string) => { open: boolean; from: string | null; capped: boolean; hours: number } | null, deleted: DeleteMark | null = null, gave: readonly Given[] = []): Balance {
  const entries = store.ledgerOf(person);
  const cancelled = new Set(entries.filter((e) => e.rule === 'wait_refund' && e.meta?.cancels).map((e) => String(e.meta!.cancels)));
  let xp = 0, earned = 0, penalties = 0, gifts = 0, spentLedger = 0, week = 0;
  const from = now - WEEK, tz = cfg.office.timezone || 'UTC';
  const reprice = cfg.rules.spend.reprice;
  const applied = new Map<string, number>();
  for (const e of entries) {
    if (cancelled.has(e.id)) continue;
    const before = xp;
    if (e.xp > 0) { xp += e.xp; earned += e.xp; }
    else if (e.xp < 0) {
      const a = Math.min(xp, -e.xp);
      xp -= a; penalties += a;
      if (e.group_key) applied.set(e.group_key, (applied.get(e.group_key) || 0) + a);
    }
    if (xp !== before && e.rule !== 'opening' && ms(e.at) >= from && !isDeletedLine(e, deleted, tz)) week += xp - before;
    if (e.kind === 'gift') gifts += e.coins;
    else if (e.kind === 'spend' && !(reprice && ITEM_RULES.has(e.rule))) spentLedger += -e.coins;
    else if (e.kind === 'earn' && e.coins) gifts += e.coins;
  }
  const spent = Math.max(0, spentLedger + itemsValue(cfg, store, person, gave));
  const coins = Math.max(0, xp + gifts - spent);
  return { person, xp, coins, earned, penalties, gifts, spent, week, level: levelOf(cfg, xp), history: historyOf(cfg, ids, entries, cancelled, applied, now, waitOpen, deleted) };
}

/** History lines, newest first: one line per wait (its steps summed), one per other entry. */
function historyOf(cfg: OfficeConfig, ids: IdentityMap, entries: LedgerEntry[], cancelled: Set<string>, applied: Map<string, number>, now: number, waitOpen: (waitId: string) => { open: boolean; from: string | null; capped: boolean; hours: number } | null, deleted: DeleteMark | null): HistoryLine[] {
  const lines: HistoryLine[] = [];
  const tz = cfg.office.timezone || 'UTC', gone = { xp: 0, coins: 0 };
  const waits = new Map<string, { at: string; steps: number; wait: string; source: string | null; scope: string | null; from: string | null }>();
  // a sport day's top-ups are one line: the day's latest words and what it paid in all
  const days = new Map<string, HistoryLine>();
  for (const e of entries) {
    if (cancelled.has(e.id) || e.rule === 'wait_refund') continue;
    // deleted activity: its points and coins, never its words or days
    if (isDeletedLine(e, deleted, tz)) { gone.xp += e.xp; gone.coins += e.coins; continue; }
    if (e.rule === 'sport_day' && e.group_key) {
      const d = days.get(e.group_key);
      if (d) { d.xp = (d.xp || 0) + e.xp; if (e.at >= d.at) { d.at = e.at; d.text = e.text ?? d.text; } }
      else { const line: HistoryLine = { at: e.at, rule: e.rule, xp: e.xp, text: e.text ?? undefined, source: null, scope: null }; days.set(e.group_key, line); lines.push(line); }
      continue;
    }
    if (e.rule === 'wait_penalty' && e.group_key) {
      const w = waits.get(e.group_key) || { at: e.at, steps: 0, wait: String(e.meta?.wait || ''), source: e.source ?? null, scope: e.scope ?? null, from: (e.meta?.from as string) ?? null };
      w.at = e.at > w.at ? e.at : w.at;
      w.steps += -e.xp;
      waits.set(e.group_key, w);
      continue;
    }
    const line: HistoryLine = { at: e.at, rule: e.rule, text: e.text ?? undefined, source: e.source ?? null, scope: e.scope ?? null };
    if (e.xp) line.xp = e.xp;
    if (e.coins) line.coins = e.coins;
    if (e.event) line.event = e.event;
    lines.push(line);
  }
  for (const [g, w] of waits) {
    const st = waitOpen(w.wait);
    const who = nameIn(ids.firstName(st?.from ?? w.from));
    const open = !!st?.open && !st.capped;
    const xp = -(applied.get(g) ?? 0);
    lines.push({
      at: w.at, rule: 'wait_penalty', xp, source: w.source, scope: w.scope, open: open || undefined,
      text: st?.open ? `${who} is still waiting on you` : `${who} waited on you ${st ? st.hours : '?'} work h`,
    });
  }
  if (deleted) for (const l of deletedHistory(gone.xp, gone.coins, deleted.date, tz)) lines.push({ ...l, source: null, scope: null });
  lines.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  // open waits first (they still grow), then the rest by time
  const open = lines.filter((l) => l.open), rest = lines.filter((l) => !l.open);
  void now; void ms;
  // a fully forgiven wait shows 0 (never -0)
  return [...open, ...rest].slice(0, cfg.rules.history.max).map((l) => (l.xp === 0 ? { ...l, xp: 0 } : l));
}
