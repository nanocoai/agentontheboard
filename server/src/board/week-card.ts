// The week on a club's board page (club.ts), for someone who has no app: how everybody in the club did, in the minutes
// that count and the active days, with the names and the numbers of the Game Master's weekly summary (gm/week.ts). As
// long as nobody has any minutes, as on a Monday morning, it shows the week before.
import type { Office } from '../office.ts';
import { readWeek, type PlayerWeek, type Week } from '../gm/week.ts';
import { shortNames } from '../gm/names.ts';
import { activityOn } from '../activity/activity.ts';
import { addDays, mondayOf } from '../activity/sport.ts';
import { localDate } from '../time.ts';
import { more, named } from './club.ts';

/** The people that the card names at once (the reader always is one of them); two others or more are a press away. */
const NAMED = 5;

/** The card for a person of a club; '' where no minutes count, and for someone who is alone in the club. */
export function weekCard(o: Office, me: string, now: number): string {
  const monday = mondayOf(localDate(now, o.cfg.office.timezone)), week = activityOn(o) ? o.gm.week(monday, now) : null;
  if (!week || week.players.size < 2) return '';
  const names = shortNames([...week.players.keys()].map((id) => ({ id, name: o.ids.name(id) })));
  const who = (p: PlayerWeek, you = 'You'): string => (p.id === me ? you : named(names.get(p.id) ?? ''));
  /** Who has minutes in a week, the most first: "Leo 133 min · 4 days". '' when nobody has any. */
  const table = (w: Week): string => {
    const list = [...w.players.values()].filter((p) => p.minutes).sort((a, b) => b.minutes - a.minutes || b.active_days - a.active_days), mine = list.findIndex((p) => p.id === me);
    const open = list.length <= NAMED + 1 ? list : mine < NAMED ? list.slice(0, NAMED) : [...list.slice(0, NAMED - 1), list[mine]], rest = list.filter((p) => !open.includes(p));
    const rows = (some: PlayerWeek[]): string => `<ol>${some.map((p) => `<li${p.id === me ? ' class="me"' : ''}><span>${who(p)}</span><span>${p.minutes} min${p.active_days ? ` · ${p.active_days} ${p.active_days === 1 ? 'day' : 'days'}` : ''}</span></li>`).join('')}</ol>`;
    return list.length ? rows(open) + (rest.length ? more(`${rest.length} more`, rows(rest)) : '') : '';
  };
  const all = [...week.players.values()], total = all.reduce((sum, p) => sum + p.minutes, 0), none = all.filter((p) => !p.minutes).sort((a, b) => Number(b.id === me) - Number(a.id === me)).map((p) => who(p, 'you'));
  const before = total ? '' : table(readWeek(o, addDays(monday, -7), now)), row = o.gm.weekRow(monday);
  return `<section class="card week"><h2>This week in the club</h2>
${total ? `<p class="muted">${total} min that count, since Monday</p>${table(week)}` : `<p class="muted">No minutes yet${before ? '. Last week:' : ': yours can be the first.'}</p>${before}`}
${total && none.length ? `<p class="muted">No minutes yet: ${none.slice(0, NAMED).join(', ')}${none.length > NAMED ? `, +${none.length - NAMED}` : ''}</p>` : ''}
${row && row.summary !== 'none' ? `<p><a href="/board/t/${encodeURIComponent(row.thread)}">How last week went</a></p>` : ''}</section>`;
}
