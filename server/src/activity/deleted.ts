// What anyone sees of activity its person deleted (spec/docs/privacy.md, item 7). "Delete all my activity" takes the
// person's records, but the ledger is append-only and keeps what that activity paid: coins and XP already earned
// stay. The lines it wrote (a day's minutes, the weekly goal, the monthly award, a Game Master challenge) up to the
// moment of the person's last delete show to nobody one by one, the person included: a score's history has one line
// for their points and one for their coins, without words or days, and the admin's list of recent ledger lines
// leaves them out. The numbers that read those lines (today's XP, the week's bonus, the Game Master's facts and
// completions) leave them out too. Activity sent after the delete shows as usual, the same day too. The world keeps
// each person's last delete for this (activity_deletes): its day (world time; the monthly award reads it too), its
// time, and the ledger's place at that moment (the last line's seq), which tells a line paid in the same second
// before the delete from one paid after it.
import type { Store } from '../store.ts';
import { dayStart, iso, localDate, ms } from '../time.ts';

/** The ledger rules whose lines come from a person's own activity. */
export const ACTIVITY_RULES: ReadonlySet<string> = new Set(['sport_day', 'sport_week', 'sport_month', 'gm_challenge']);
/** The rule of the history lines that stand for them. */
export const DELETED_RULE = 'activity_deleted';

/** A person's last delete: its day (YYYY-MM-DD, world time), its time, and the seq of the ledger's last line then.
 *  A delete kept before its time was (an older store) has only its day. */
export interface DeleteMark { date: string; at: string | null; seq: number | null }

/** Each person's last delete. */
export function deleteMarks(store: Store): Map<string, DeleteMark> {
  return new Map(store.all('SELECT person, date, at, seq FROM activity_deletes').map((r) => [String(r.person), {
    date: String(r.date), at: r.at == null ? null : String(r.at), seq: r.seq == null ? null : Number(r.seq),
  }]));
}

/** True when a ledger line came from activity its person deleted afterwards: a line of an activity rule paid before
 *  their last delete (`d`), or at the same moment. Without the ledger's place (a line read without its seq), the
 *  delete's time; without that (an older store), the whole day of the delete (world time, `tz`). */
export function isDeletedLine(e: { rule: string; at: string; seq?: number }, d: DeleteMark | null | undefined, tz: string): boolean {
  if (!d || !ACTIVITY_RULES.has(e.rule)) return false;
  if (d.seq != null && e.seq != null) return e.seq <= d.seq;
  if (d.at) return ms(e.at) <= ms(d.at);
  return localDate(ms(e.at), tz) <= d.date;
}

/** The history lines that stand for a person's deleted lines: their points and their coins, each when not 0, at the
 *  start of the day of the delete. */
export function deletedHistory(xp: number, coins: number, day: string, tz: string): Array<{ at: string; rule: string; xp?: number; coins?: number; text: string }> {
  const at = iso(dayStart(day, tz));
  return [
    ...(xp ? [{ at, rule: DELETED_RULE, xp, text: 'Points from deleted activity' }] : []),
    ...(coins ? [{ at, rule: DELETED_RULE, coins, text: 'Coins from deleted activity' }] : []),
  ];
}
