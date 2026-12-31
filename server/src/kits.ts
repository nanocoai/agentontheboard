// Some assembly required (spec/docs/homes.md): a big piece of furniture comes in a box, and whoever bought it puts it
// together by working. Each piece of work that they finish afterwards (a line of the ledger that earns points: a merge, a
// review, a task, an answer) puts one part in, one kit after the other, in the order in which they were bought.
//
// No counter anywhere: a purchase's line says how many parts its kit has (meta.parts), and the lines that came into the
// ledger after it fill it, by the ledger's own order (seq, as in flight.ts), whatever their time says. So what somebody
// bought before there were kits stands, and no new price and no new rule takes anything apart again.
import type { HomeThing } from './config.ts';
import { FUEL } from './flight.ts';
import type { Office } from './office.ts';

/** What somebody still puts together: how many parts are in each thing, and how many it has. */
export type Parts = Record<string, [has: number, needs: number]>;

/** The purchases that are kits. They are looked for by the range of ids that `buy` gives them (actions.ts), so that nobody
 *  reads the rest of the ledger for them. */
const KIT = `meta LIKE '%"parts":%'`;

export class Kits {
  private readonly o: Office;
  /** Who still puts something together, as the ledger said when it was last read, by the rules and the shop of `hash`. */
  private kept: { hash: string; all: Map<string, Parts> } | null = null;
  /** Whose kits are not what the office's people last heard (moved()). */
  private readonly news = new Set<string>();

  constructor(office: Office) { this.o = office; }

  /** How many parts a thing comes in; 0: in one piece. */
  parts({ price, free }: HomeThing): number {
    const { from, coins_per_part: each, least, most } = this.o.cfg.rules.kits;
    return !each || free || price < from ? 0 : Math.min(most, Math.max(least, Math.ceil(price / each)));
  }

  of(person: string): Parts | undefined { return this.open().get(person); }

  /** Everybody who still puts something together. It is asked for with every change of a room, and the ledger is long: so
   *  the purchases are read once, and after that only the lines of those who got a new one (store.ts `written`). */
  private open(): Map<string, Parts> {
    const S = this.o.store, { hash } = this.o.cfg, was = this.kept?.hash === hash ? this.kept.all : null;
    // (what a transaction wrote may still be undone, so it is not kept)
    const all = was && !S.inTransaction ? was : new Map(was ?? []);
    for (const p of was ? S.written : S.all(`SELECT DISTINCT person FROM ledger WHERE id >= 'spend:buy:' AND id < 'spend:buy;' AND ${KIT}`).map((r) => String(r.person))) {
      const had = JSON.stringify(all.get(p)), now = this.read(p);
      if (now) all.set(p, now); else all.delete(p);
      if (was && JSON.stringify(now) !== had) this.news.add(p);
    }
    if (!S.inTransaction) { this.kept = { hash, all }; S.written.clear(); }
    return all;
  }

  /** What somebody still puts together, from their own lines. What the shop has no more takes no part from the others. */
  private read(person: string): Parts | undefined {
    if (!this.o.cfg.rules.kits.coins_per_part) return undefined;
    const S = this.o.store, out: Parts = {}, kits = S.all(`SELECT seq, meta FROM ledger WHERE id >= ? AND id < ? AND +person = ? AND ${KIT} ORDER BY seq`, `spend:buy:${person}:`, `spend:buy:${person};`, person)
      .map((r) => ({ seq: Number(r.seq), ...(JSON.parse(String(r.meta)) as { item: string; parts: number }) })).filter((k) => this.o.homes.thing(k.item));
    if (!kits.length) return undefined;
    const work = S.all(`SELECT seq FROM ledger WHERE person = ? AND seq > ? AND ${FUEL} ORDER BY seq`, person, kits[0].seq).map((r) => Number(r.seq));
    let used = 0;
    for (const { seq, item, parts } of kits) {
      while (work[used] < seq) used++;
      const has = Math.min(parts, work.length - used);
      used += has;
      if (has < parts) out[item] = [has, parts];
    }
    return Object.keys(out).length ? out : undefined;
  }

  /** Whose kits have changed since this was last asked: whenever the scores changed (Office.changed). Their rooms go out. */
  moved(): string[] {
    const S = this.o.store;
    // what a transaction wrote is told now, and not once more when it is kept
    if (S.inTransaction) S.afterCommit(() => { this.moved(); });
    this.open();
    const out = [...this.news];
    this.news.clear();
    return out;
  }
}
