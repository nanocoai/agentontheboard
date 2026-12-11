// When a weekly match slot (a day and a local time, spec/docs/matches.md "The calendar") falls, in the world's time
// zone. A local time that the spring clock change skips (02:30 on that night in New York, 01:30 in Lisbon) does not
// exist: the match plays at the first time after it that does (03:00 in New York, 02:00 in Lisbon), once.
import { localParts, localToUtcForward, type Weekday } from '../time.ts';

const DAYS: readonly Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** The start times of a weekly slot in (a, b], oldest first. */
export function slotTimes(a: number, b: number, day: Weekday, time: string, tz: string): number[] {
  const out: number[] = [];
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  if (!m || !(b > a)) return out;
  const h = Number(m[1]), mi = Number(m[2]);
  const p = localParts(a, tz);
  // from the local day before a's (a skipped time can move a little later, past a)
  for (let i = -1; i < 5000; i++) {
    const x = new Date(Date.UTC(p.y, p.mo - 1, p.d + i));
    if (DAYS[x.getUTCDay()] !== day) continue;
    const y = x.getUTCFullYear(), mo = x.getUTCMonth() + 1, d = x.getUTCDate();
    const t = localToUtcForward(y, mo, d, h, mi, tz);
    if (t > b) break;
    if (t > a) out.push(t);
  }
  return out;
}
