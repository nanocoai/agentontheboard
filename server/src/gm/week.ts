// One week of a world (Monday to Sunday, world time) as the Game Master reads it from the server's own records: each
// player's counted minutes and active days (activity.ts), approved proofs (proofs.ts), and the matches they played and
// won (matches/store.ts); the week's matches; and the coins each person earned in it (the ledger). The challenges
// (challenges.ts) and the weekly summary (texts.ts) both count from it.
import type { Office } from '../office.ts';
import { addDays, isActive } from '../activity/sport.ts';
import { matchesBetween, type MatchRow } from '../matches/store.ts';
import { dayStart, iso } from '../time.ts';
import type { ChallengeKind } from './challenges.ts';

/** One player's week. */
export interface PlayerWeek { id: string; minutes: number; active_days: number; proofs: number; matches: number; wins: number }
export interface Week {
  /** Its Monday and Sunday (YYYY-MM-DD). */
  start: string; end: string;
  /** Its first instant and the next week's (ms). */
  from: number; to: number;
  /** The players in it, by id: humans who are players and had joined by its end. */
  players: Map<string, PlayerWeek>;
  /** Its done matches (weekly and Play now; practice never counts), oldest first. */
  matches: MatchRow[];
}

/** When a local date starts in tz, as an instant: its midnight, or where a clock change skips midnight, the minute the
 *  clock jumps to (dayStart). */
export const midnight = dayStart;

/** The players of a week: humans who are players, and had joined by its last day. */
export function weekPlayers(o: Office, start: string, now = o.now()): string[] {
  const end = addDays(start, 6);
  return o.activity.humans().filter((p) => o.ids.isPlayer(p) && o.activity.joinDate(p, now) <= end);
}

export function readWeek(o: Office, start: string, now = o.now()): Week {
  const tz = o.cfg.office.timezone || 'UTC', end = addDays(start, 6);
  const from = midnight(start, tz), to = midnight(addDays(start, 7), tz);
  const rules = o.activity.rules;
  const proofs = new Map(o.store.all("SELECT person, COUNT(*) AS n FROM proofs WHERE state = 'approved' AND date >= ? AND date <= ? GROUP BY person", start, end)
    .map((r) => [String(r.person), Number(r.n)]));
  const matches = matchesBetween(o.store, iso(from), iso(to)).filter((m) => m.state === 'done');
  const players = new Map<string, PlayerWeek>();
  for (const p of weekPlayers(o, start, now)) {
    // only days since the person joined count, as for the points
    const join = o.activity.joinDate(p, now);
    let minutes = 0, active = 0;
    for (const d of o.activity.days(p, start, end)) {
      if (d.date < join) continue;
      minutes += d.counted;
      if (isActive(d.counted, rules)) active++;
    }
    let played = 0, won = 0;
    for (const m of matches) {
      for (const side of [m.home, m.away]) {
        if (!side.players.some((x) => !x.bot && x.id === p)) continue;
        played++;
        if (!m.draw && m.winner === side.team) won++;
      }
    }
    players.set(p, { id: p, minutes, active_days: active, proofs: proofs.get(p) || 0, matches: played, wins: won });
  }
  return { start, end, from, to, players, matches };
}

/** Where a player stands on a challenge of this kind. */
export function progressOf(kind: ChallengeKind, p: PlayerWeek): number {
  switch (kind) {
    case 'active_minutes': return p.minutes;
    case 'active_days': return p.active_days;
    case 'proofs': return p.proofs;
    case 'matches_played': return p.matches;
    case 'matches_won': return p.wins;
  }
}

/** The coins each person earned between two instants: XP earned (coins follow XP), and coins paid as gifts and
 *  rewards (match rewards, challenges). Spending and penalties are not taken off; carried-over lines do not count. */
export function coinsEarned(o: Office, from: number, to: number): Map<string, number> {
  return new Map(o.store.all(`SELECT person, SUM(CASE WHEN xp > 0 THEN xp ELSE 0 END) + SUM(CASE WHEN kind IN ('earn', 'gift') AND coins > 0 THEN coins ELSE 0 END) AS n
    FROM ledger WHERE at >= ? AND at < ? AND rule != 'opening' GROUP BY person`, iso(from), iso(to)).map((r) => [String(r.person), Number(r.n || 0)]));
}
