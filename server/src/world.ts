// Worlds (spec/docs/model.md, Worlds): a world's theme (office, soccer or padel), how many people may be in it, and
// its teams, bots and match calendar. The theme picks what the config does not name: the layout the apps draw, the
// rules preset (sport for the sport themes) and the world block's defaults. config.ts calls worldOf while it loads
// office.yaml; the feed sends worldDoc as office.world.
import type { Weekday } from './time.ts';

export const THEMES = ['office', 'soccer', 'padel'] as const;
export type Theme = (typeof THEMES)[number];
export const isTheme = (v: unknown): v is Theme => typeof v === 'string' && (THEMES as readonly string[]).includes(v);

/** The layout each theme draws unless the config names one. */
export const THEME_LAYOUT: Record<Theme, string> = { office: 'default:studio', soccer: 'default:soccer_stadium', padel: 'default:padel_club' };
/** The rules preset each theme picks unless rules.preset says. */
export const THEME_PRESET: Record<Theme, 'office' | 'sport'> = { office: 'office', soccer: 'sport', padel: 'sport' };

export interface TeamConfig { id: string; name: string; colour: string }
export interface WorldTeams { mode: 'split' | 'balance'; list: TeamConfig[] }
export interface WorldBots { fill_to: number; level: 'easy' | 'normal' | 'hard' }
export interface CalendarSlot { day: Weekday; time: string }
/** The world's settings after load: the theme, the people limit in force (the admin's lower number, if any) and the
 *  world block with the theme's defaults filled in. */
export interface WorldConfig {
  theme: Theme;
  /** The limit in force: office.yaml's, or the admin page's lower one. None: no limit. */
  max_players?: number;
  /** office.yaml's number: the admin page may go below it, never above (a hosting service sets it for its plan). */
  max_players_ceiling?: number;
  teams?: WorldTeams;
  bots?: WorldBots;
  calendar?: CalendarSlot[];
}
/** The office's look in the object form of office.theme, and its own words for its place, its seats and its upgrades
 *  ("lab", "🧪", "bench", "Lab upgrades"): the apps say them in the office's texts (spec/docs/model.md). */
export interface ThemeLook {
  sign_text?: string; accent?: string; logo_url?: string;
  place?: string; place_icon?: string; seat?: string; upgrades_label?: string;
}

/** The most people a world may hold (office.yaml's max_players; the admin page's too). */
export const MAX_PLAYERS_LIMIT = 1000;
/** The admin page's lowest people limit. */
export const MIN_PLAYERS_ADMIN = 2;

const DEFAULT_TEAMS: WorldTeams = { mode: 'balance', list: [{ id: 'home', name: 'Home', colour: '#d64541' }, { id: 'away', name: 'Away', colour: '#2e6fd8' }] };
const DEFAULTS: Record<Theme, { teams?: WorldTeams; bots?: WorldBots; calendar?: CalendarSlot[] }> = {
  office: {},
  soccer: { teams: DEFAULT_TEAMS, bots: { fill_to: 5, level: 'normal' }, calendar: [{ day: 'sat', time: '10:00' }] },
  padel: { teams: DEFAULT_TEAMS, bots: { fill_to: 2, level: 'normal' }, calendar: [{ day: 'sat', time: '10:00' }] },
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** office.theme as written: a theme's name, or the object form (its kind and the office's look). */
export function themeOf(raw: unknown): { theme: Theme; look?: ThemeLook } {
  if (isTheme(raw)) return { theme: raw };
  if (!isObj(raw)) return { theme: 'office' };
  const { kind, ...look } = raw as ThemeLook & { kind?: unknown };
  return { theme: isTheme(kind) ? kind : 'office', ...(Object.keys(look).length ? { look } : {}) };
}

/** Why a world's settings cannot be used (the schema checked their shapes), or null. */
export function worldProblem(w: WorldConfig): string | null {
  const teams = w.teams?.list || [];
  if (teams.length && new Set(teams.map((t) => t.id)).size !== teams.length) return 'world.teams.list: the two teams need different ids';
  if (teams.some((t) => !t.name.trim())) return 'world.teams.list: every team needs a name';
  const slots = (w.calendar || []).map((c) => `${c.day} ${c.time}`);
  if (new Set(slots).size !== slots.length) return 'world.calendar: the same day and time twice';
  if (w.max_players != null && !(Number.isInteger(w.max_players) && w.max_players >= 1 && w.max_players <= MAX_PLAYERS_LIMIT)) return `office.max_players: a whole number from 1 to ${MAX_PLAYERS_LIMIT}`;
  return null;
}

/** The world's settings from office.yaml (`office` section and `world` block) and the admin page's people limit
 *  (overrides' office.max_players): the theme's defaults where the config is silent, and the lower of the two limits. */
export function worldOf(office: Record<string, unknown>, block: unknown, adminMax: unknown): WorldConfig {
  const { theme } = themeOf(office.theme);
  const b = isObj(block) ? block : {};
  const d = DEFAULTS[theme];
  const ceiling = typeof office.max_players === 'number' ? office.max_players : undefined;
  const mine = typeof adminMax === 'number' && Number.isInteger(adminMax) && adminMax >= 1 ? adminMax : undefined;
  const max = ceiling != null && mine != null ? Math.min(ceiling, mine) : ceiling ?? mine;
  const teams = isObj(b.teams) ? { mode: (b.teams.mode === 'split' ? 'split' : b.teams.mode === 'balance' ? 'balance' : d.teams?.mode ?? 'balance') as WorldTeams['mode'], list: Array.isArray(b.teams.list) ? (b.teams.list as TeamConfig[]) : d.teams?.list ?? DEFAULT_TEAMS.list } : d.teams;
  const bots = isObj(b.bots) ? { fill_to: typeof b.bots.fill_to === 'number' ? b.bots.fill_to : d.bots?.fill_to ?? 0, level: (b.bots.level as WorldBots['level']) || d.bots?.level || 'normal' } : d.bots;
  const calendar = Array.isArray(b.calendar) ? (b.calendar as CalendarSlot[]) : d.calendar;
  return {
    theme,
    ...(max != null ? { max_players: max } : {}),
    ...(ceiling != null ? { max_players_ceiling: ceiling } : {}),
    ...(teams ? { teams: { mode: teams.mode, list: teams.list.map((t) => ({ id: t.id, name: t.name, colour: t.colour })) } } : {}),
    ...(bots ? { bots } : {}),
    ...(calendar ? { calendar: calendar.map((c) => ({ day: c.day, time: c.time })) } : {}),
  };
}

/** The words a refused join gets (the sign-in page, a 403, /join). */
export const fullText = (players: number, max: number): string => `This world is full: ${players} of ${max} players. Ask an admin to make room.`;
