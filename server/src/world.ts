// Worlds (spec/docs/model.md, Worlds): a world's theme (office, soccer, padel or school), how many people may be in
// it, and its teams, bots and match calendar, or a classroom's teacher. The theme picks what the config does not name:
// the layout the apps draw, the rules preset (sport for the sport themes) and the world block's defaults. config.ts
// calls worldOf while it loads office.yaml; the feed sends worldDoc as office.world.
//
// The school is a classroom for a class and its teacher (docs/worlds.md, "Worlds that are not finished"): the
// office's rules (its board),
// the classroom's layout, its own words. Only the builds with the school's feature draw it; every other app reads the
// theme as the office's (docs/worlds.md, "Worlds that are not finished").
import type { Weekday } from './time.ts';
import type { WorldPage } from './page-files.ts';

export const THEMES = ['office', 'soccer', 'padel', 'school'] as const;
export type Theme = (typeof THEMES)[number];
export const isTheme = (v: unknown): v is Theme => typeof v === 'string' && (THEMES as readonly string[]).includes(v);

/** The layout each theme draws unless the config names one. */
export const THEME_LAYOUT: Record<Theme, string> = { office: 'default:studio', soccer: 'default:soccer_stadium', padel: 'default:padel_club', school: 'school:classroom' };
/** The rules preset each theme picks unless rules.preset says. A classroom plays by the office's (its board). */
export const THEME_PRESET: Record<Theme, 'office' | 'sport'> = { office: 'office', soccer: 'sport', padel: 'sport', school: 'office' };
/** Whose words a theme's pages and texts speak: the office's, a club's (soccer, padel), or a class's (the school, which
 *  speaks as a club does with the class's nouns: brand.ts, words.ts). */
export const THEME_SPEAKS: Record<Theme, 'office' | 'club' | 'class'> = { office: 'office', soccer: 'club', padel: 'club', school: 'class' };
/** The page that opens at /world for each theme, on a server that has its build (world-page.ts). */
export const THEME_PAGE: Record<Theme, WorldPage> = { office: 'tower', soccer: 'soccer', padel: 'padel', school: 'class' };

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
  /** A classroom's teacher: a person id (office.yaml's world.teacher, else its first admin: config.ts). */
  teacher?: string;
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
  school: {},
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** A classroom's names for the office's two ladders, as its demo has them (client/demo/school.json): a person's levels
 *  (rules.levels) and the class's level (rules.office_levels, whose numbers stay the office's). A child's points are the
 *  stars of checked tasks, a few a day: the first new name comes in the first week, the last one after some months. */
export const CLASS_LEVEL_NAMES = ['Seedling', 'Sprout', 'Bud', 'Blossom', 'Sunflower', 'Rainbow', 'Shooting star'];
export const CLASS_LEVEL_XP = [0, 8, 25, 60, 130, 260, 500];
export const CLASS_OFFICE_LEVEL_NAMES = ['Seedlings', 'Busy bees', 'Little owls', 'Bright sparks', 'Rainbow class', 'Superstars'];

/** A classroom's rules (config.ts): the office's, with the class's names on each ladder that `own` (office.yaml's
 *  rules and the admin page's) does not list itself, and that has as many steps as the class's names. */
export function classLevels(rules: { levels: Array<{ xp: number; name: string }>; office_levels?: { levels: Array<{ name: string }> } }, own: unknown[]): void {
  const lists = (has: (r: Record<string, unknown>) => boolean): boolean => own.some((r) => isObj(r) && has(r));
  if (!lists((r) => Array.isArray(r.levels)) && rules.levels.length === CLASS_LEVEL_NAMES.length) {
    rules.levels = rules.levels.map((l, i) => ({ ...l, xp: CLASS_LEVEL_XP[i], name: CLASS_LEVEL_NAMES[i] }));
  }
  const ol = rules.office_levels;
  if (ol && !lists((r) => isObj(r.office_levels) && Array.isArray(r.office_levels.levels)) && ol.levels.length === CLASS_OFFICE_LEVEL_NAMES.length) {
    ol.levels = ol.levels.map((l, i) => ({ ...l, name: CLASS_OFFICE_LEVEL_NAMES[i] }));
  }
}

/** A classroom's coins, where `own` (office.yaml's rules and the admin page's) does not say so itself. A finished task pays
 *  the stars the teacher gave it, a point each (class-tasks.ts). A surprise pack costs five coins, so the gifts are small:
 *  two packs to begin with, one a week, and one on the day the whole class filled its jar (flight.ts). Then a star counts.
 *  And waiting costs nobody a point there. */
export function classEarn(rules: ClassRules, own: unknown[]): void {
  const names = (part: string, key: string): boolean => own.some((r) => isObj(r) && isObj(r[part]) && key in (r[part] as Record<string, unknown>));
  if (!names('earn', 'task_done')) rules.earn.task_done = { on: 'task_done', xp_from: 'stars', key: ['task', 'person'], text: 'Task checked: {title}' };
  if (!names('waits', 'per_hour')) rules.waits = { ...rules.waits, per_hour: 0, cap: 0, cap_shared: 0 };
  if (rules.gifts.welcome && !names('gifts', 'welcome')) rules.gifts.welcome = { ...rules.gifts.welcome, coins: 10, text: 'Welcome to the class' };
  if (rules.gifts.weekly && !names('gifts', 'weekly')) rules.gifts.weekly = { ...rules.gifts.weekly, coins: 5 };
  if (!names('flight', 'gift')) rules.flight.gift = 5;
}
interface ClassRules {
  earn: Record<string, unknown>;
  waits: { per_hour: number; cap: number; cap_shared: number };
  gifts: { welcome?: { coins: number; text?: string } | null; weekly?: { coins: number } | null };
  flight: { gift: number };
}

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
