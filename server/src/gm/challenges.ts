// The Game Master's weekly challenges (spec/docs/game-master.md, Challenges): three a week from the theme's lists,
// one each for active minutes, active days, and approved proofs or matches. The week picks them in turn, so every
// world of a theme has the same ones in the same week; a goal is never more than the world's sport rules allow.
// Pure functions here: game-master.ts keeps the week's set, checks it against the records (week.ts) and pays.
import type { Theme } from '../world.ts';
import { daysBetween, type SportRules } from '../activity/sport.ts';
import { say } from '../words.ts';

export const CHALLENGE_KINDS = ['active_minutes', 'active_days', 'proofs', 'matches_played', 'matches_won'] as const;
export type ChallengeKind = (typeof CHALLENGE_KINDS)[number];
export interface Challenge { id: string; kind: ChallengeKind; title: string; goal: number; coins: number }

const c = (id: string, kind: ChallengeKind, title: string, goal: number, coins: number): Challenge => ({ id, kind, title, goal, coins });

/** A theme that counts activity, or may (a classroom never does: config.ts). */
type Active = Exclude<Theme, 'school'>;
const MINUTES: Record<Active, Challenge[]> = {
  soccer: [c('training_week', 'active_minutes', 'Training week', 150, 30), c('extra_time', 'active_minutes', 'Extra time', 200, 40), c('warm_up', 'active_minutes', 'Warm-up', 90, 20)],
  padel: [c('court_time', 'active_minutes', 'Court time', 120, 25), c('long_rallies', 'active_minutes', 'Long rallies', 180, 40), c('warm_up', 'active_minutes', 'Warm-up', 90, 20)],
  office: [c('lunch_walks', 'active_minutes', 'Lunch walks', 90, 20), c('take_the_stairs', 'active_minutes', 'Take the stairs', 120, 25), c('away_from_the_desk', 'active_minutes', 'Away from the desk', 150, 30)],
};
const DAYS: Record<Active, Challenge[]> = {
  soccer: [c('three_sessions', 'active_days', 'Three sessions', 3, 20), c('match_fit', 'active_days', 'Match fit', 4, 30), c('every_day_counts', 'active_days', 'Every day counts', 5, 40)],
  padel: [c('three_on_court', 'active_days', 'Three days on court', 3, 20), c('steady_game', 'active_days', 'Steady game', 4, 30), c('five_a_week', 'active_days', 'Five a week', 5, 40)],
  office: [c('three_days', 'active_days', 'Three active days', 3, 20), c('four_days', 'active_days', 'Four active days', 4, 30), c('five_days', 'active_days', 'Five active days', 5, 40)],
};
/** The third challenge in a world that plays matches. */
const MATCHES: Record<'soccer' | 'padel', Challenge[]> = {
  soccer: [c('match_day', 'matches_played', 'Match day', 1, 15), c('winning_side', 'matches_won', 'On the winning side', 1, 25), c('show_the_proof', 'proofs', 'Show what you did', 1, 15)],
  padel: [c('match_day', 'matches_played', 'Match day', 1, 15), c('set_point', 'matches_won', 'Set point', 1, 25), c('photo_finish', 'proofs', 'Photo finish', 1, 15)],
};
/** The third challenge in a world without matches: an office, or a club that plays none. */
const PROOFS: Record<'office' | 'club', Challenge[]> = {
  office: [c('show_the_proof', 'proofs', 'Show the proof', 1, 15), c('two_proofs', 'proofs', 'Two proofs', 2, 25), c('proof_of_the_week', 'proofs', 'Proof of the week', 1, 15)],
  club: [c('show_the_proof', 'proofs', 'Show what you did', 1, 15), c('two_proofs', 'proofs', 'Two for the board', 2, 25), c('proof_of_the_week', 'proofs', 'Activity of the week', 1, 15)],
};

/** A Monday: the weeks count from it. */
const FIRST_WEEK = '2024-01-01';

/** The challenges of the week that starts on `monday` (YYYY-MM-DD): one from each list, in turn. `matches`: the world
 *  plays matches. */
export function weekChallenges(theme: Theme, monday: string, rules: SportRules, matches: boolean): Challenge[] {
  if (theme === 'school') return []; // a classroom counts no activity: its rules are the office's (config.ts)
  const n = Math.floor(daysBetween(FIRST_WEEK, monday) / 7);
  const pick = (list: Challenge[], k: number): Challenge => list[(((n + k) % list.length) + list.length) % list.length];
  const third = theme === 'office' ? PROOFS.office : matches ? MATCHES[theme] : PROOFS.club;
  return [pick(MINUTES[theme], 0), pick(DAYS[theme], 1), pick(third, 2)].map((x) => fit(x, rules));
}

/** A goal the world's rules allow: minutes that five days at the daily cap reach, days that a week has. */
function fit(x: Challenge, r: SportRules): Challenge {
  if (x.kind === 'active_minutes') return { ...x, goal: Math.min(x.goal, 5 * r.daily_cap_minutes) };
  if (x.kind === 'active_days') return { ...x, goal: Math.min(x.goal, 7) };
  return { ...x };
}

/** What a challenge asks, in the words of a world of this theme (words.ts): "150 active minutes", "play 1 match". */
export function challengeText(x: Pick<Challenge, 'kind' | 'goal'>, theme: string): string {
  const n = x.goal, s = n === 1 ? '' : 'es';
  switch (x.kind) {
    case 'active_minutes': return `${n} active minutes`;
    case 'active_days': return `${n} active day${n === 1 ? '' : 's'}`;
    case 'proofs': return n === 1 ? say(theme, '1 approved proof') : say(theme, '{0} approved proofs', n);
    case 'matches_played': return `play ${n} match${s}`;
    case 'matches_won': return `win ${n} match${s}`;
  }
}
