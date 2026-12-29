// How a challenge ends: the one place where a game between two people moves coins (spec/docs/model.md, Matches). Two ways
// lead here: a player tells the result (actions.ts, match_result), or the server played the game itself (court.ts).
import { gameName } from './config.ts';
import type { Office } from './office.ts';
import { nameIn } from './one-line.ts';
import { friendlyGame } from './shop-themes.ts';
import type { Section } from './store.ts';
import { HOUR, iso } from './time.ts';
import type { StoredEvent } from './types.ts';

/** score: as people read it, the winner's points first ("5–3"). ghost: the other one did not play. live: both did, in the
 *  same game. */
export interface Played { score: string | null; ghost: boolean; live: boolean }
export interface Settled { sections: Section[]; events: StoredEvent[]; pot: number }

/** The end of a challenge that nobody settled yet: its result, the pot (what the loser has, if that is less than the bet),
 *  the review that is owed after a bet, and the news. In the caller's transaction, which looked at the challenge's state:
 *  so it happens once, or not at all. */
export function settleChallenge(o: Office, c: Record<string, unknown>, winner: string, { score, ghost, live }: Played, now: number): Settled {
  const S = o.store, M = o.cfg.shop.matches, id = String(c.id), stake = Number(c.stake);
  const loser = winner === String(c.from_p) ? String(c.to_p) : String(c.from_p);
  const name = (p: string): string => nameIn(o.ids.firstName(p));
  const friendly = friendlyGame(M, stake), pot = friendly ? 0 : Math.min(stake, o.balances().get(loser)?.coins ?? 0);
  const game = nameIn(gameName(M.game)), points = score ? ' ' + score : '';
  S.run("UPDATE challenges SET state = 'played' WHERE id = ?", id);
  S.run('INSERT INTO match_results (id, challenge, at, winner, loser, score, ghost, live, pot) VALUES (?,?,?,?,?,?,?,?,?)', `r_${id}`, id, iso(now), winner, loser, score, ghost ? 1 : 0, live ? 1 : 0, pot);
  if (pot > 0) {
    S.appendLedger({ id: `match:${id}:won`, person: winner, at: iso(now), rule: 'match_won', kind: 'gift', xp: 0, coins: pot, text: `${game}: beat ${name(loser)}${points}${ghost ? ' (ghost match)' : ''}`, group_key: null });
    S.appendLedger({ id: `match:${id}:lost`, person: loser, at: iso(now), rule: 'match_lost', kind: 'gift', xp: 0, coins: -pot, text: `${game}: lost to ${name(winner)}`, group_key: null });
  }
  if (!friendly) S.run('INSERT OR IGNORE INTO owes (id, person, to_p, at, until, state, pr_event) VALUES (?,?,?,?,?,?,?)', `o_${id}`, loser, winner, iso(now), iso(now + M.review_owed_hours * HOUR), 'open', o.lastPullRequest(winner, now));
  const e = o.gameEvent({ id: `result:${id}`, kind: 'match_result', at: iso(now), actor: winner, text: `${name(winner)} beat ${name(loser)}${points}`, targets: [loser] });
  return { sections: ['matches', 'scores'], events: e ? [e] : [], pot };
}
