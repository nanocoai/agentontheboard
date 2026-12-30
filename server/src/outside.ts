// What people from outside the office do where one of its sources reads. In a public repository anybody with an account may
// open a pull request, review one and comment (connectors/types.ts, ScopeInfo.open). The office hears that somebody new is
// there, not everything that they do: a few events a day, without the titles they chose. Otherwise a stranger could push
// everybody's work out of the feed, which holds 500 events, and write on everybody's screen.
import type { IdentityMap } from './identity.ts';
import type { Store } from './store.ts';
import type { NormalizedEvent } from './types.ts';

/** Events a day that the feed tells of people from outside: what they do among themselves, and what they do with the work of
 *  somebody of the office (a review of their pull request). */
export const TOLD_ALONE = 5, TOLD_OURS = 20;
/** Events of theirs a day that are kept but not told: whoever joins the office later is still paid for their work of the
 *  last days (Office.rescore). A merge is always kept: only somebody whom the repository trusts can make one. */
export const KEPT_QUIET = 200;
/** Days whose numbers are remembered: a source may read its last days again. */
const DAYS = 40;

/** How an event of theirs is marked where it is kept (data.outside). */
export type Outside = 'told' | 'quiet';
type Named = Pick<NormalizedEvent, 'actor' | 'subject' | 'data'>;

/** Whose an event is: null when somebody of the office did it (or it names nobody), 'ours' when it is about the work of
 *  somebody here, 'alone' when it names nobody that the office knows. */
export function fromOutside(ids: IdentityMap, e: Named): 'ours' | 'alone' | null {
  const author = e.subject?.author, did = e.actor ?? author;
  if (!did || ids.resolve(did)) return null;
  return ids.resolve(author) ? 'ours' : 'alone';
}
const mark = (e: Named): Outside | undefined => e.data?.outside as Outside | undefined;
/** Whether the feed tells an event. Whoever is of the office by now is no stranger: what they did shows. */
export const told = (ids: IdentityMap, e: Named): boolean => mark(e) !== 'quiet' || !fromOutside(ids, e);
/** Whether an event counts in the office's own numbers. */
export const counts = (ids: IdentityMap, e: Named): boolean => !mark(e) || !fromOutside(ids, e);
/** Whether the title is a stranger's own words. */
export const theirWords = (ids: IdentityMap, e: Named): boolean => !!mark(e) && fromOutside(ids, e) === 'alone';

/** Takes in what one sync of a source brings from places that are open to everybody. Used inside of its transaction. */
export class OutsideDoor {
  private o: { store: Store; ids: IdentityMap; source: string; day(at: string): string };
  private days: Record<string, Record<'ours' | 'alone' | 'quiet', number>>;
  private changed = false;
  private named = new Set<string>();
  constructor(o: OutsideDoor['o']) { this.o = o; this.days = o.store.kv<OutsideDoor['days']>('outside', {}); }

  /** The event as it is kept, or null for one too many. An event that is kept already stays what it was. */
  take(e: NormalizedEvent): NormalizedEvent | null {
    const { store, ids, source } = this.o, whose = fromOutside(ids, e);
    if (!whose) return e;
    const marked = (outside: Outside): NormalizedEvent => ({ ...e, data: { ...e.data, outside } }), old = store.event(`${source}:${e.id}`);
    if (old) { const was = mark(old); return was ? marked(was) : e; }
    // the admin page lists the names that nobody has: also of whom nothing is kept
    for (const name of [e.actor, e.subject?.author]) if (name && !this.named.has(name)) { this.named.add(name); ids.resolve(name, source); }
    const day = this.days[this.o.day(e.at)] ??= { ours: 0, alone: 0, quiet: 0 };
    if (day[whose] < (whose === 'ours' ? TOLD_OURS : TOLD_ALONE)) { day[whose]++; this.changed = true; return marked('told'); }
    if (day.quiet >= KEPT_QUIET && e.kind !== 'merged' && e.kind !== 'fix_shipped') return null;
    day.quiet++; this.changed = true;
    return marked('quiet');
  }
  /** Keeps the numbers of the days. */
  done(): void {
    if (this.changed) this.o.store.setKv('outside', Object.fromEntries(Object.entries(this.days).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, DAYS)));
  }
}
