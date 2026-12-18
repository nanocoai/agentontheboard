// The world's match settings, read from the config's theme and `world` block (contract 1 in docs/worlds.md, owned by
// the world server's stream: spec/docs/model.md, "Worlds"). Everything the matches read from the config goes through
// matchSettings(), so the field names live in one place. The theme picks what the config does not name.
import type { OfficeConfig } from '../config.ts';
import { isWeekday, type Weekday } from '../time.ts';

export type Sport = 'soccer' | 'padel';
export type Level = 'easy' | 'normal' | 'hard';
export const LEVELS: readonly Level[] = ['easy', 'normal', 'hard'];
export interface Reward { xp: number; coins: number }
export interface TeamInfo { id: string; name: string; colour: string }
export interface CalendarSlot { day: Weekday; time: string }
export interface PadelFormat { sets: number; games: number; tiebreak_at: number; golden_point: boolean }
/** balance: even teams made by stats before each match; split: two fixed teams an admin sets. */
export type TeamMode = 'balance' | 'split';

export interface MatchSettings {
  sport: Sport;
  /** Players a side (world.bots.fill_to): soccer 3 to 11, padel 2. */
  team_size: number;
  /** Bots take the empty places (fill_to above 0). Without, each soccer side plays the people it has (3 at least). */
  fill: boolean;
  teams: [TeamInfo, TeamInfo];
  mode: TeamMode;
  bot_level: Level;
  /** In balance mode, a world with fewer people than this plays against bots (two half-full line-ups). */
  vs_bots_below: number;
  /** The weekly matches: each a day and a time in the world's time zone. Empty: no weekly match. */
  calendar: CalendarSlot[];
  padel: PadelFormat;
  rewards: { play: Reward; win: Reward; draw: Reward; best: Reward; per_day: number };
  practice_per_day: number;
}

/** The sport themes' teams when the config names none (spec/docs/model.md). */
export const DEFAULT_TEAMS: [TeamInfo, TeamInfo] = [{ id: 'home', name: 'Home', colour: '#d64541' }, { id: 'away', name: 'Away', colour: '#2e6fd8' }];
export const DEFAULT_REWARDS: MatchSettings['rewards'] = { play: { xp: 5, coins: 5 }, win: { xp: 10, coins: 10 }, draw: { xp: 5, coins: 5 }, best: { xp: 5, coins: 10 }, per_day: 1 };
export const DEFAULT_PADEL: PadelFormat = { sets: 1, games: 6, tiebreak_at: 6, golden_point: true };
export const DEFAULT_CALENDAR: CalendarSlot[] = [{ day: 'sat', time: '10:00' }];
/** The id of practice's bot team (a world's own team ids come from its config). */
export const BOT_TEAM = 'bots';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v: unknown, lo: number, hi: number, d: number): number => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : d);
const COLOUR = /^#[0-9a-fA-F]{6}$/;
const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const TEAM_ID = /^[a-z0-9][a-z0-9_-]{0,23}$/;

/** The world's theme: office, soccer, padel or school. The loader (config.ts) takes it out of office.yaml's office.theme (a
 *  word, or an object's kind) into cfg.world.theme, and leaves only the look in cfg.office.theme. */
export function themeOf(cfg: OfficeConfig): string { return cfg.world?.theme ?? 'office'; }
function worldBlock(cfg: OfficeConfig): Obj { return isObj(cfg.world) ? cfg.world as unknown as Obj : {}; }

function reward(v: unknown, d: Reward): Reward {
  if (!isObj(v)) return d;
  return { xp: int(v.xp, 0, 1000, d.xp), coins: int(v.coins, 0, 1000, d.coins) };
}

/** The match settings of a world that plays matches; null for one that does not (the office theme). */
export function matchSettings(cfg: OfficeConfig): MatchSettings | null {
  const sport = themeOf(cfg);
  if (sport !== 'soccer' && sport !== 'padel') return null;
  if (cfg.office.features?.matches === false) return null;
  const w = worldBlock(cfg);
  const T = isObj(w.teams) ? w.teams : {};
  const list = Array.isArray(T.list) ? T.list : [];
  const teams = DEFAULT_TEAMS.map((d, i) => {
    const x = isObj(list[i]) ? list[i] as Obj : {};
    const id = typeof x.id === 'string' && TEAM_ID.test(x.id) && x.id !== BOT_TEAM ? x.id : d.id;
    return { id, name: typeof x.name === 'string' && x.name.trim() ? x.name.trim().slice(0, 24) : d.name, colour: typeof x.colour === 'string' && COLOUR.test(x.colour) ? x.colour : d.colour };
  }) as [TeamInfo, TeamInfo];
  if (teams[0].id === teams[1].id) { teams[0].id = DEFAULT_TEAMS[0].id; teams[1].id = DEFAULT_TEAMS[1].id; }
  const mode: TeamMode = T.mode === 'split' ? 'split' : 'balance';
  const B = isObj(w.bots) ? w.bots : {};
  const fillTo = int(B.fill_to, 0, 11, sport === 'padel' ? 2 : 5);
  // padel is always two a side (bots make up a pair that is short); soccer plays 3 to 11 a side
  const fill = sport === 'padel' || fillTo > 0;
  const team_size = sport === 'padel' ? 2 : fillTo > 0 ? Math.max(3, fillTo) : 11;
  const lv = B.level;
  const bot_level: Level = lv === 'easy' || lv === 'hard' ? lv : 'normal';
  const vs_bots_below = 2 * Math.ceil((fill ? team_size : 5) / 2);
  const calendar: CalendarSlot[] = [];
  if (Array.isArray(w.calendar)) {
    for (const c of w.calendar) {
      if (!isObj(c)) continue;
      const day = String(c.day ?? '').toLowerCase(), time = String(c.time ?? '');
      if (isWeekday(day) && TIME.test(time) && !calendar.some((x) => x.day === day && x.time === time)) calendar.push({ day, time });
    }
  } else calendar.push(...DEFAULT_CALENDAR);
  // the padel format, the rewards and practice are the server's defaults (a world block may name them later)
  const P = isObj(w.padel) ? w.padel : {};
  const games = int(P.games, 1, 9, DEFAULT_PADEL.games);
  const padel: PadelFormat = {
    sets: [1, 3, 5].includes(Number(P.sets)) ? Number(P.sets) : DEFAULT_PADEL.sets,
    games,
    tiebreak_at: Math.min(int(P.tiebreak_at, 1, 9, games), games),
    golden_point: typeof P.golden_point === 'boolean' ? P.golden_point : DEFAULT_PADEL.golden_point,
  };
  const R = isObj(w.rewards) ? w.rewards : {};
  const rewards = {
    play: reward(R.play, DEFAULT_REWARDS.play), win: reward(R.win, DEFAULT_REWARDS.win), draw: reward(R.draw, DEFAULT_REWARDS.draw),
    best: reward(R.best, DEFAULT_REWARDS.best), per_day: int(R.per_day, 0, 10, DEFAULT_REWARDS.per_day),
  };
  return { sport, team_size, fill, teams, mode, bot_level, vs_bots_below, calendar, padel, rewards, practice_per_day: int(w.practice_per_day, 0, 20, 10) };
}
