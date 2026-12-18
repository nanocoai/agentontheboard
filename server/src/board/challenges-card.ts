// The week's challenges on a club's board page (club.ts), for someone who has no app: the Game Master's three, what
// each one pays, how far the reader is, and who did it already. The feed's own numbers (its game_master section:
// gm/game-master.ts doc); before this card they were only in the Game Master's weekly thread, without anyone's count.
import type { Office } from '../office.ts';
import type { ChallengeDoc } from '../gm/game-master.ts';
import { shortNames } from '../gm/names.ts';
import { localDate } from '../time.ts';
import { esc } from '../web.ts';
import { matchTime } from './match-card.ts';
import { coins, named } from './club.ts';

/** The others that a challenge's line names; more of them are a count. */
const NAMED = 3;

/** The card for a person of a club; '' while the Game Master is off or has no challenges yet. Until the next week's
 *  thread posts (on a Monday morning) the week before's challenges still count, for that week's days: the card says so,
 *  and until when (not once that time has passed, as when the board is too full for the new thread). */
export function challengesCard(o: Office, me: string, now: number): string {
  const d = o.gm.on() ? o.gm.doc(now) : null;
  if (!d?.week || !d.challenges.length) return '';
  const tz = o.cfg.office.timezone || 'UTC', over = d.week.end < localDate(now, tz), next = Date.parse(d.next_post);
  const ids = [...new Set(d.challenges.flatMap((x) => [...Object.keys(x.progress), ...x.done]))];
  const names = shortNames(ids.map((id) => ({ id, name: o.ids.name(id) })));
  const row = (x: ChallengeDoc): string => {
    const n = Math.min(x.progress[me] ?? 0, x.goal), mine = n >= x.goal || x.done.includes(me);
    const others = x.done.filter((p) => p !== me).map((p) => named(names.get(p) ?? ''));
    const by = others.length ? ` · done by ${others.length > NAMED ? `${others.slice(0, NAMED).join(', ')} and ${others.length - NAMED} more` : others.length > 1 ? `${others.slice(0, -1).join(', ')} and ${others.at(-1)}` : others[0]}` : '';
    return `<li><p class="what"><span><b>${esc(x.title)}</b>${mine ? ' <span class="tag ok">done</span>' : ''}</span><span>${coins(o, x.coins)}</span></p>
<progress max="${x.goal}" value="${mine ? x.goal : n}" aria-hidden="true"></progress><p class="muted">${countOf(x, mine ? x.goal : n)}${by}</p></li>`;
  };
  return `<section class="card challenges"><h2>${over ? 'Last week\'s challenges' : 'This week\'s challenges'}</h2>
${over && next > now ? `<p class="muted">Last week's days still count for them until the new ones come: ${matchTime(next, now, tz)}.</p>` : ''}<ol>${d.challenges.map(row).join('')}</ol></section>`;
}

/** How far someone is, in the challenge's words: "95 of 150 active minutes", "0 of 1 match won". */
function countOf(x: ChallengeDoc, n: number): string {
  if (x.kind === 'matches_played' || x.kind === 'matches_won') return `${n} of ${x.goal} ${x.goal === 1 ? 'match' : 'matches'} ${x.kind === 'matches_won' ? 'won' : 'played'}`;
  return `${n} of ${esc(x.text)}`;
}
