// office.yaml: one organization's office. Validated against schema/office.schema.json, merged with the overrides the
// admin page writes (office.overrides.yaml next to it), the default rules and the default catalogue. buildConfig does
// that from objects; on Node, loadConfig reads the two files for it, and a ConfigSource keeps an office's config and
// the admin page's edits (configFiles: those files).
import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import YAML from 'yaml';
import { catalogForTheme, themeProblems } from './shop-themes.ts';
import * as validators from './generated/validators.js';
import { defaults } from './defaults.ts';
import type { Privacy } from './types.ts';
import { isWeekday, type Weekday, type WorkHours } from './time.ts';
import { themeOf, worldOf, worldProblem, classEarn, classLevels, THEME_PRESET, type ThemeLook, type WorldConfig } from './world.ts';
import { feedLayout, layoutWorld, type LayoutRef, type LayoutWing } from './world-layout.ts';
import { sportPreset, sportProblem, type SportRules } from './activity/sport.ts';
import { DIRECTION, ONE_LINE_PATTERN, fitsOneLine, oneLineName } from './one-line.ts';
import { putGithubNames, type GithubName } from './github-names.ts';
import { putTeams, teamsOf } from './teams.ts';

export const SPEC = 'agent-office-feed/0.1';
export const SERVER_VERSION = '0.1.0';

export interface IdentityList { [namespace: string]: string | string[] | undefined }
export interface PersonConfig {
  id: string;
  kind: 'human' | 'agent';
  name: string;
  owner?: string;
  shown?: boolean;
  player?: boolean;
  avatar?: { cast: string; name?: string; colour?: string; companion?: string };
  seat?: string;
  /** One of office.layout.wings, by id: the person's card names it. */
  wing?: string;
  title?: string;
  tagline?: string;
  joined_at?: string;
  new_until?: string;
  identities?: IdentityList;
}
export interface ScopeConfig { id: string; privacy?: Privacy; readers?: string[]; [k: string]: unknown }
export interface SourceConfig {
  id: string;
  type: string;
  enabled?: boolean;
  privacy?: Privacy;
  readers?: string[];
  scopes?: ScopeConfig[];
  token_env?: string;
  secret_env?: string;
  base_url?: string;
  url?: string;
  repos?: Array<string | ScopeConfig>;
  boards?: Array<string | ScopeConfig>;
  poll_seconds?: number;
  mode?: 'live' | 'recorded';
  fixture?: string;
  options?: Record<string, unknown>;
}
export interface AuthConfig {
  /** github: the office is its own OpenID Connect provider and people sign in with GitHub (oauth.ts). */
  type: 'oidc' | 'none' | 'github';
  issuer?: string;
  client_id?: string;
  audience?: string;
  scopes?: string[];
  redirect_uris?: string[];
  /** Phones sign in with a code (RFC 8628): true when the provider lets the client use it, false never; unset: when the provider offers it. */
  device_grant?: boolean;
  /** The provider takes the Android app's own return address (<package>:/oauth/callback, RFC 8252 7.1). */
  app_redirect?: boolean;
  jwks_uri?: string;
  /** Token claim that names the person (email, sub, preferred_username, ...). */
  person_claim?: string;
  /** Identity namespace that claim's value is looked up in (email, oidc, ...). Default: email for the email claim, else oidc. */
  match?: string;
  admin_claim?: string;
  admin_values?: string[];
  /** none mode: every request acts as this person (demos and tests). Without it, anonymous viewers are read-only. */
  viewer?: string;
  /** none mode only: the admin page opens without sign-in (demo offices with made-up data). */
  admin_open?: boolean;
  /** none mode only, for tests: X-Office-As picks the person. */
  impersonate?: boolean;
  /** Clients send the access token (default) or the ID token when the provider issues opaque access tokens. */
  token?: 'access' | 'id';
  /** oidc: someone the provider signs in who is not in people yet is added at their first sign-in, unless the world
   * is full (the provider decides who may sign in, as a hosting service that keeps each office's members does). */
  add_members?: boolean;
  /** oidc: the client id of the office's own pages (the office in a browser at /play, the board page). With it they
   * sign people in through the provider (rp.ts); without it they offer the apps only. */
  web_client_id?: string;
  /** oidc: the environment variable with the pages' client secret, for a provider that gives web clients one. */
  web_client_secret_env?: string;
  /** oidc: where this server itself calls the provider (its metadata, keys and token endpoint), when that is not the
   * issuer's address (a hosting service that runs the provider next to the office). Browsers and apps use the issuer. */
  backchannel_url?: string;
  /** github only: whose members may sign in (the account the office's GitHub App is installed on). */
  github?: {
    account: string; account_type?: 'org' | 'user';
    /** The account's numeric id: a personal account's office lets in only this id (a login can be renamed). */
    account_id?: number;
    /** A member who is nobody yet is added at their first sign-in (default true). */
    add_members?: boolean;
    /** Sign-in with a code (RFC 8628), default true. */
    device_grant?: boolean;
  };
}
export interface PackConfig {
  id: string;
  version: string;
  license?: string;
  /** A built pack archive (served at /v0/packs/<id>/<version>/<file name>). */
  file?: string;
  /** Built archives per platform family, e.g. {desktop: a.pck, mobile: b.pck} (packs/tools/build-pack.mjs). */
  files?: Record<string, string>;
  /** Builds hosted elsewhere (a CDN), per platform family: the builder's builds.json lists these values. */
  builds?: Record<string, { url: string; sha256: string; size: number; format?: string }>;
  /** A pack folder: every file is served, with a manifest.json listing each file's sha256. */
  dir?: string;
  /** Packs anyone may download without a token. */
  public?: boolean;
  /** Use this URL instead of serving the file (a CDN). */
  url?: string;
  sha256?: string;
}
export interface OfficeSection {
  id: string;
  name: string;
  timezone: string;
  work_hours: WorkHours;
  /** The office's look (office.theme's object form, without its kind; the world's theme is cfg.world.theme). */
  theme?: ThemeLook;
  /** The people limit as office.yaml has it (the limit in force is cfg.world.max_players). */
  max_players?: number;
  /** As office.yaml has it, else the theme's layout (world.ts THEME_LAYOUT); a sport world's office layout gives way
   *  to the theme's (world-layout.ts), and its wings with it. */
  layout: LayoutRef;
  packs?: PackConfig[];
  currency?: { name?: string; symbol?: string };
  features?: Record<string, boolean>;
  /** Theme office: whether people choose how they and their agents look (looks/looks.ts), and whether with a 3D model of
   *  their own. Both are on unless this says false. */
  looks?: { on?: boolean; logos?: boolean; models?: boolean };
  links?: Record<string, string>;
}
export interface ServerSection { port?: number; host?: string; data_dir?: string; public_url?: string; cors_origins?: string[]; trust_proxy?: boolean; client_ip_header?: string; proxy_hops?: number; download_url?: string;
  /** A hosting service's page where an admin gives the world's own AI key (the admin page's AI card links it). */
  ai_key_url?: string }
/** horizon: a roadmap item comes next or later. state: where an idea is (open, planned, building, done, declined). */
export interface NewsConfig { id: string; at: string; kind: 'new' | 'fix' | 'roadmap' | 'request' | 'note'; title: string; body?: string; by?: string; state?: string; horizon?: 'next' | 'later' }

// ---- rules ----
export interface EarnRule {
  on: string;
  to?: 'actor' | 'author';
  xp?: number;
  coins?: number;
  key?: string[];
  not_self?: boolean | string;
  /** At most n payments per office day for the same `by` group. `source_types`: the cap counts and limits only the
   *  events of sources of these types (e.g. [board]); events of other sources pay as if there were no cap. */
  max_per_day?: { n: number; by: string[]; source_types?: string[] };
  skip_if_paid?: { rule: string };
  min_length?: number;
  text?: string;
  enabled?: boolean;
  /** Pay only when every listed data field of the event has this value, e.g. {claim: press}. */
  when?: Record<string, unknown>;
  /** Take the XP from this data field of the event (bounded by 0..10000) instead of a fixed number. */
  xp_from?: string;
  /** The amount can grow (e.g. likes): pay the difference to what this key already got. */
  topup?: boolean;
}
export interface Rules {
  version: number;
  /** office (rules/default.yaml) or sport (rules/sport.yaml over it): the theme picks it unless office.yaml says. */
  preset?: 'office' | 'sport';
  /** The sport preset's values (src/activity/sport.ts SPORT_LIMITS). */
  sport?: SportRules;
  season: { number: number; start: string | null };
  window_days: number;
  fold_agents: boolean;
  levels: Array<{ xp: number; name: string }>;
  earn: Record<string, EarnRule>;
  gifts: {
    welcome?: { coins: number; text?: string; except?: string[] } | null;
    weekly?: { coins: number; day: Weekday; at: string; text?: string } | null;
  };
  waits: {
    clock: 'work_hours' | 'wall';
    grace_hours: number;
    per_hour: number;
    cap: number;
    cap_shared: number;
    shared_from: number;
    max_targets: number;
    expire_hours: number | null;
    /** A wait that closed and comes back costs nothing for this many days (reference behaviour). */
    reopen_lock_days: number;
    /** The most XP the waits of one asker may cost one person in an office day, however many asks they send (null = no limit). */
    max_per_pair_day?: number | null;
  };
  spend: {
    /** Items count at today's catalogue price (a price change refunds or charges owners); collectibles at the price paid. */
    reprice: boolean;
  };
  /** The flight (flight.ts): the goal's limits in litres, how much more each floor of an office needs than the one before
   *  (percent), the time from the press to lift-off, each flyer's coins. */
  flight: FlightRules;
  /** Some assembly required (kits.ts): furniture from this price comes in parts, one for each so many coins (0: none does). */
  kits: KitRules;
  presence: { working_minutes: number; around_minutes: number; away_hours: number };
  office_levels: { window_days: number; per_activity: number; answer_bonus_seconds: number; levels: Array<{ score: number; name: string }> };
  history: { max: number };
}

export interface FlightRules { min: number; max: number; steeper: number; countdown_seconds: number; gift: number }
export interface KitRules { from: number; coins_per_part: number; least: number; most: number }
/** What each value of rules.flight and of rules.kits may be: a whole number, from and to. */
export const FLIGHT_LIMITS: Record<keyof FlightRules, readonly [number, number]> = { min: [1, 100_000], max: [1, 100_000], steeper: [0, 100], countdown_seconds: [5, 120], gift: [0, 1000] };
export const KIT_LIMITS: Record<keyof KitRules, readonly [number, number]> = { from: [1, 100_000], coins_per_part: [0, 100_000], least: [1, 100], most: [1, 100] };
/** Why rules.flight or rules.kits (`at`) cannot be used, or null. `low` is at most `high`. */
function limitsProblem(at: string, f: unknown, limits: Record<string, readonly [number, number]>, low: string, high: string): string | null {
  if (!isObj(f)) return `rules.${at} is missing`;
  for (const [k, [least, most]] of Object.entries(limits)) {
    const v = f[k];
    if (typeof v !== 'number' || !Number.isInteger(v)) return `rules.${at}.${k} is a whole number`;
    if (v < least || v > most) return `rules.${at}.${k} is from ${least} to ${most}`;
  }
  return Number(f[low]) > Number(f[high]) ? `rules.${at}.${low} is at most rules.${at}.${high}` : null;
}
export const flightProblem = (f: unknown): string | null => limitsProblem('flight', f, FLIGHT_LIMITS, 'min', 'max');
export const kitsProblem = (k: unknown): string | null => limitsProblem('kits', k, KIT_LIMITS, 'least', 'most');

/** The game's name in ledger lines ("padel" → "Padel"). */
export const gameName = (g: string | undefined): string => { const s = String(g || 'match').trim() || 'match'; return s[0].toUpperCase() + s.slice(1); };

/** Whether an office can have pull requests: not with its own board as its only source (a hosted office starts so).
 *  There the words speak of someone's work. office.features.pull_requests says it another way. */
export const hasPullRequests = (cfg: Pick<OfficeConfig, 'office' | 'sources'>): boolean =>
  cfg.office.features?.pull_requests ?? cfg.sources.some((s) => s.type !== 'board' && s.enabled !== false);

// ---- catalogue ----
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'unique';
export interface CatalogItem {
  id: string; name: string; tab?: string; slot?: string; place?: 'desk' | 'floor' | 'gear' | 'shelf';
  price: number; level_min?: number; rarity?: Rarity; item?: string; free?: boolean;
  only_for?: string[]; requires?: string[]; hidden?: boolean; auto_wear?: boolean;
  /** Game gear (a padel racket): power and control out of 10, and the edge, in percent, on every point of the lounge game. */
  play?: { power: number; control: number; edge: number };
  /** The maker's name, shown with the item (an office's own catalog may name real brands; the default has none). */
  brand?: string;
  /** Colours of the item in games: the racket's face and rim (CSS hex). */
  colors?: { face?: string; rim?: string };
  /** The worlds it is for (office, soccer, padel); without it, every world (shop-themes.ts). */
  themes?: string[];
}
/** A room of one's own (homes.ts; spec/docs/homes.md): its sizes (wide and deep in metres, and how many things it holds),
 *  its walls and floors, which cost nothing, and what one can put in it (big: quarter metres). */
export interface HomeSize { id: string; name: string; about?: string; price: number; level_min?: number; wide: number; deep: number; things: number }
export interface HomeStyle { id: string; name: string; level_min?: number }
export interface HomeThing extends CatalogItem { about?: string; group: string; big: [wide: number, deep: number]; on?: 'wall' | 'flat' | 'small' }
/** A thing where it stands: its id, x and z in quarter metres from the back left corner to its middle, its turn in eighths. */
export type HomePut = [item: string, x: number, z: number, turn: number];
/** readme: what a new doormat says. start: what stands in a new room. left_out: the furniture that is not in this office,
 *  as its shop has something else with that id (buildCatalog). */
export interface HomesCatalog { readme: string; sizes: HomeSize[]; walls: HomeStyle[]; floors: HomeStyle[]; start: HomePut[]; things: HomeThing[]; left_out?: string[] }
export interface CardConfig { id: string; name?: string; season: number; number?: string; price: number; item?: string; level_min?: number; themes?: string[] }
export interface Catalog {
  /** themes: the worlds where this tab comes first. */
  tabs: Array<{ id: string; name: string; icon?: string; themes?: string[] }>;
  items: CatalogItem[];
  /** shelf_spots: how many trophies a person may show on the world's trophy shelf (place: shelf). */
  desk: { spots: number; big_spots: number; big_desks: string[]; floor_spots: number; shelf_spots?: number };
  upgrades: Array<{ id: string; name?: string; goal: number; item?: string; themes?: string[] }>;
  rooms: { max_days_ahead: number; list: Array<{ id: string; price_per_day: number; level_min?: number }> };
  /** name and icon: what the office calls its cards and their sign (apps say "cards" and 🃏 without them). */
  collectibles: { name?: string; icon?: string; room_for_cards: number; cards: CardConfig[] };
  hello: { new_days: number; max_coins: number };
  matches: {
    game: string; stake_min: number; stake_max: number; clean_desk: boolean; challenge_expires_hours: number;
    ghost_after_minutes: number; away_minutes: number; champion_hours: number; review_owed_hours: number; review_reward_coins: number;
    /** Two people may play without a bet (a challenge's stake 0: friendlyGame). Unset: in a club, not in an office
     *  (shop-themes.ts). */
    friendly?: boolean;
  };
  claps: { min_interval_seconds: number };
  requests: { max_open_per_person: number; per_day?: number; max_chars?: number };
  replies?: { max_chars?: number; per_minute?: number };
  /** Ask why: questions a person may ask about their own score (default 300 characters, 5 a day). */
  asks?: { max_chars?: number; per_day?: number };
  homes: HomesCatalog;
}

export interface OfficeConfig {
  office: OfficeSection;
  /** The world: its theme, people limit, teams, bots and match calendar (world.ts). */
  world: WorldConfig;
  people: PersonConfig[];
  sources: SourceConfig[];
  rules: Rules;
  shop: Catalog;
  auth: AuthConfig;
  admins: string[];
  /** office.yaml's own list of admins (the admin page's list, when it has one, takes its place in admins): where the
   *  office's people are kept elsewhere (a hosted world: its owner), they stay admins (member-changes.ts reports). */
  fileAdmins?: string[];
  server: ServerSection;
  whats_new: NewsConfig[];
  demo?: { seeder?: boolean; seed?: number; interval_seconds?: number };
  /** Balances carried over from an earlier system, as of `at`. Credits, penalties and weekly gifts before `at` are in them. */
  opening?: OpeningConfig;
  /** Where the config came from (for relative paths and the admin page's write-back). */
  /** People's GitHub names as they were told, by person id (github-names.ts): their identities have them already. */
  github_names?: Record<string, GithubName>;
  path: string;
  dir: string;
  overridesPath: string;
  /** sha256 of the merged config, so clients and the admin page can tell a change. */
  hash: string;
}

/** One person's carried-over balance. `spent` = coins spent before on things other than items (donations, rent, hello gifts). */
export interface OpeningBalance { xp?: number; earned?: number; penalties?: number; gifts?: number; spent?: number; owned?: string[]; paid?: Record<string, number>; worn?: Record<string, string>; shown?: string[] }
export interface OpeningConfig { at: string; balances: Record<string, OpeningBalance> }

export interface Overrides {
  /** person id -> extra identities, e.g. { alice: { github: [alice-gh] } } */
  identities?: Record<string, IdentityList>;
  /** Partial rules, merged over office.yaml's rules. */
  rules?: Record<string, unknown>;
  /** Extra people added on the admin page. */
  people?: PersonConfig[];
  /** The office's name, time zone, work hours and what people choose of their looks, as changed on the admin page (over
   *  office.yaml's). */
  office?: { name?: string; timezone?: string; work_hours?: WorkHours; max_players?: number | null; looks?: { logos?: boolean; models?: boolean } };
  /** The admins, as set on the admin page (in place of office.yaml's list). */
  admins?: string[];
  /** auth github: whether a member who is nobody yet joins at their first sign-in (over auth.github.add_members). */
  add_members?: boolean;
  /** Agents removed on the admin page (board/agent-ids.ts): each id stays taken, and its owner is kept, so that its
   *  posts stay the owner's side, until the owner deletes all their activity or leaves the office. */
  removed_agents?: RemovedAgent[];
  /** The ids of people removed on the admin page (board/agent-ids.ts), and nothing else of them: each id stays
   *  taken, so that nobody new gets it, and with it what the person left. */
  removed_people?: string[];
  /** GitHub's messages (a source of type github-hook): whether they are taken (over the source's `enabled`), whether
   *  everybody here may read the titles of private repositories, and the label of a customer fix. */
  github?: { on?: boolean; private_titles?: boolean; fix_label?: string };
  /** People's GitHub names as the place that keeps the office's people told them, by person id (github-names.ts). */
  github_names?: Record<string, GithubName>;
  /** The office's teams (in place of office.layout.wings), and who is in which, by person id ('': in none): teams.ts. */
  teams?: LayoutWing[];
  team_of?: Record<string, string>;
}
export interface RemovedAgent { id: string; owner?: string }

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** Deep merge: objects merge key by key, arrays and scalars replace, undefined keeps the base. */
export function merge<T>(base: T, over: unknown): T {
  if (over === undefined) return base;
  if (!isObj(base) || !isObj(over)) return over as T;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = k in out ? merge(out[k], v) : v;
  return out as T;
}
/** A YAML file's value. With `blocks`, the texts it writes as YAML blocks (key: | or key: >) are added to it: a block
 *  keeps its last new line, and oneLineError says so for a text that breaks oneLine by it (a quoted "lab\n" is told
 *  of its new line only). */
function readYaml(p: string, blocks?: Set<string>): unknown {
  const text = readFileSync(p, 'utf8');
  const value = YAML.parse(text);
  if (blocks) {
    YAML.visit(YAML.parseDocument(text), {
      Scalar(_key, node) { if ((node.type === 'BLOCK_LITERAL' || node.type === 'BLOCK_FOLDED') && typeof node.value === 'string') blocks.add(node.value); },
    });
  }
  return value;
}

/** The schemas the server checks documents against: office (office.yaml), event (a webhook's or a rest source's
 *  document) and actions (an action request). Their validators are made at build time (tools/validators.ts writes
 *  src/generated/validators.js): no schema is compiled at run time. */
export type SchemaName = keyof typeof validators;
/** Why a document does not fit the schema: at most 20 lines, none when it fits. A text that must be one line (the
 *  schema's oneLine: names, office.yaml's words and a wing's name) says so in words (oneLineError; `blocks`: the texts
 *  the document's YAML writes as blocks, readYaml). For a value that holds such a text, the lines that only say it is
 *  not its other form are left out then (a theme's name, where the theme is an object: the enum branch and oneOf's own
 *  line); its other mistakes stay (a key the object does not have). */
export function schemaErrors(schema: SchemaName, doc: unknown, blocks?: ReadonlySet<string>): string[] {
  const v = validators[schema];
  if (v(doc)) return [];
  const errs = v.errors || [];
  const lines = errs.filter((e) => e.schemaPath === ONE_LINE);
  const otherForm = (e: (typeof errs)[number]): boolean => (e.keyword === 'oneOf' || (e.keyword === 'enum' && e.schemaPath.includes('/oneOf/')))
    && lines.some((l) => l.instancePath.startsWith(e.instancePath + '/'));
  return errs
    .filter((e) => !otherForm(e))
    .slice(0, 20)
    .map((e) => {
      if (e.schemaPath !== ONE_LINE) return `${e.instancePath || '/'} ${e.message}${e.params ? ' ' + JSON.stringify(e.params) : ''}`;
      const value = valueAt(doc, e.instancePath);
      return oneLineError(e.instancePath, value, String(e.params.pattern), typeof value === 'string' && !!blocks?.has(value));
    });
}

/** Where ajv names the schemas' oneLine rule in an error. */
const ONE_LINE = '#/$defs/oneLine/pattern';

/** A text that breaks oneLine, in words: the first character the rule (`pattern`, the schema's own) refuses, what it
 *  is and where; for a YAML block's last new line (`block`: the text is written as one, readYaml), why it is there and
 *  how to drop it. */
export function oneLineError(path: string, value: unknown, pattern: string, block = false): string {
  const chars = typeof value === 'string' ? [...value] : [];
  const ok = new RegExp(pattern, 'u');
  const i = chars.findIndex((c) => !ok.test(c));
  const head = `${path || '/'} must be one line`;
  const rule = 'no new line, tab or other control character, and no direction control';
  if (i < 0) return `${head}: ${rule}`;
  if (block && i === chars.length - 1 && chars[i] === '\n') {
    return `${head}, but it ends with a new line: a YAML block (key: | or key: >) keeps its last new line. Write the text on one line, or start the block with |- or >- to drop it`;
  }
  const u = chars[i].codePointAt(0) ?? 0;
  const what = u === 0x0a ? 'a new line' : u === 0x0d ? 'a carriage return' : u === 0x09 ? 'a tab'
    : u === 0x2028 || u === 0x2029 ? 'a line break' : DIRECTION.test(chars[i]) ? 'a direction control' : 'a control character';
  return `${head}, but it has ${what} (U+${u.toString(16).toUpperCase().padStart(4, '0')}) at character ${i + 1}: ${rule}`;
}

/** The value at a JSON pointer (ajv's instancePath) in a document; undefined where there is none. */
function valueAt(doc: unknown, pointer: string): unknown {
  let at: unknown = doc;
  for (const key of pointer.split('/').slice(1).map((k) => k.replace(/~1/g, '/').replace(/~0/g, '~'))) {
    if (!at || typeof at !== 'object') return undefined;
    at = (at as Record<string, unknown>)[key];
  }
  return at;
}

export function defaultRules(): Rules { return defaults().rules(); }
export function defaultCatalog(): Catalog { return defaults().catalog(); }

/** Merge a shop section over a catalogue: `catalog:` names a file (or default), `items` add or replace by id, `remove` drops ids. */
function buildCatalog(shop: Record<string, unknown> | undefined, dir: string, blocks: Set<string>): Catalog {
  let cat = defaultCatalog();
  if (!shop) return cat;
  if (typeof shop.catalog === 'string' && shop.catalog !== 'default') cat = merge(cat, readYaml(resolve(dir, shop.catalog), blocks));
  const { catalog: _c, items, remove, prices, ...rest } = shop as { catalog?: string; items?: CatalogItem[]; remove?: string[]; prices?: Record<string, number> };
  cat = merge(cat, rest);
  if (Array.isArray(items)) {
    const byId = new Map(cat.items.map((x) => [x.id, x]));
    for (const it of items) byId.set(it.id, { ...(byId.get(it.id) || {}), ...it });
    cat.items = [...byId.values()];
  }
  if (Array.isArray(remove)) { cat.items = cat.items.filter((x) => !remove.includes(x.id)); cat.homes.things = cat.homes.things.filter((x) => !remove.includes(x.id)); cat.homes.start = cat.homes.start.filter(([id]) => !remove.includes(id)); }
  const inShop = new Set([...(cat.items || []), ...(cat.collectibles?.cards || [])].map((x) => x.id));
  if (isObj(prices)) for (const it of [...cat.items, ...cat.homes.things, ...cat.homes.sizes.filter((s) => !inShop.has(s.id))]) if (typeof prices[it.id] === 'number') it.price = prices[it.id];
  const bad = [...themeProblems(cat), ...homesProblems(cat.homes), ...catalogNameProblems(cat, blocks)];
  if (bad.length) throw new ConfigError(`the shop's catalogue is not valid:\n  ${bad.join('\n  ')}`);
  // What somebody owns is one list of ids. An office may have had its own `duck` for years: that one stays what it is, and
  // the furniture of this name is not in this office, nor in its new rooms. (A size is not in that list: it may have any id.)
  const H = cat.homes, here = (id: string): boolean => !inShop.has(id);
  H.left_out = H.things.map((t) => t.id).filter((id) => !here(id));
  if (H.left_out.length) { H.things = H.things.filter((t) => here(t.id)); H.start = H.start.filter(([id]) => here(id)); }
  return cat;
}

/** The catalogue's names that are not one line (oneLine, as every name the feed carries), in words: its tabs', items'
 *  and their makers', upgrades' and cards', and what it calls its cards. office.yaml's schema does not shape its shop. */
function catalogNameProblems(cat: Catalog, blocks: ReadonlySet<string>): string[] {
  const out: string[] = [];
  const check = (what: string, v: unknown): void => {
    if (typeof v === 'string' && !fitsOneLine(v)) out.push(oneLineError(what, v, ONE_LINE_PATTERN, blocks.has(v)));
  };
  for (const t of cat.tabs || []) check(`tab ${t.id}: its name`, t.name);
  for (const x of cat.items || []) { check(`item ${x.id}: its name`, x.name); check(`item ${x.id}: its brand`, x.brand); }
  for (const u of cat.upgrades || []) check(`upgrade ${u.id}: its name`, u.name);
  check('collectibles: their name', cat.collectibles?.name);
  for (const c of cat.collectibles?.cards || []) check(`card ${c.id}: its name`, c.name);
  const H = cat.homes;
  check('homes: their readme', H.readme);
  for (const x of [...H.sizes, ...H.things]) { check(`${x.id}: its name`, x.name); check(`${x.id}: its about`, x.about); }
  for (const x of [...H.walls, ...H.floors]) check(`${x.id}: its name`, x.name);
  return out;
}

/** What is wrong with the rooms of one's own in a catalogue (office.yaml may have a list of its own): the numbers that
 *  the rules and the page count with, and a new room that would not pass its own rules. */
function homesProblems(H: HomesCatalog): string[] {
  const out: string[] = [], whole = (v: unknown, least: number, most: number): boolean => Number.isInteger(v) && Number(v) >= least && Number(v) <= most;
  const lists = { sizes: H?.sizes, walls: H?.walls, floors: H?.floors, start: H?.start, things: H?.things };
  for (const [k, l] of Object.entries(lists)) if (!Array.isArray(l) || (!l.length && k !== 'start' && k !== 'things')) out.push(`homes.${k} is a list`);
  if (typeof H?.readme !== 'string') out.push('homes.readme is a line of text');
  if (out.length) return out;
  for (const l of [H.sizes, H.walls, H.floors, H.things]) if (new Set(l.map((x) => x.id)).size !== l.length) out.push('homes: an id is there twice in one list');
  for (const s of H.sizes) {
    if (!whole(s.wide, 2, 40) || !whole(s.deep, 2, 40)) out.push(`homes: ${s.id} is 2 to 40 metres wide and deep`);
    if (!whole(s.things, 1, HOME_MOST)) out.push(`homes: ${s.id} holds 1 to ${HOME_MOST} things`);
    if (!whole(s.price, 0, 1_000_000)) out.push(`homes: the price of ${s.id} is a whole number`);
  }
  for (const t of H.things) {
    if (!whole(t.price, 0, 1_000_000)) out.push(`homes: the price of ${t.id} is a whole number`);
    if (!Array.isArray(t.big) || t.big.length !== 2 || !t.big.every((n) => whole(n, 1, 160))) out.push(`homes: big of ${t.id} is [wide, deep] in quarter metres`);
  }
  const { wide = 0, deep = 0, things = 0 } = H.sizes[0], free = new Set(H.things.filter((t) => t.free).map((t) => t.id));
  if (H.start.length > things) out.push(`homes.start: ${H.sizes[0].id} holds ${things} things`);
  for (const p of H.start) if (!Array.isArray(p) || !free.has(p[0]) || !whole(p[1], 0, wide * 4) || !whole(p[2], 0, deep * 4) || !whole(p[3], 0, 7)) out.push(`homes.start: ${JSON.stringify(p)} is not [a free thing, x, z, turn] inside ${H.sizes[0].id}`);
  return out;
}
/** The most things that any room holds: an action with one must stay small, and so must the feed. */
const HOME_MOST = 200;

export class ConfigError extends Error {}

/** Where a config comes from: its file and folder (relative paths in it start there) and where the admin page's edits
 *  are kept. A runtime without files names its own (no file is read for them). */
export interface ConfigOrigin { path: string; dir: string; overridesPath: string }

/** office.yaml's document and the admin page's overrides, as objects: checked against the schema, merged over the
 *  default rules and catalogue, and checked across fields. No file is read, unless the document names one (an
 *  office's own catalogue in shop.catalog, a pack folder's pack.json for the layout). */
export function buildConfig(raw: unknown, ov: Overrides, origin: ConfigOrigin): OfficeConfig {
  // a document as objects has no YAML blocks: a text's last new line is only a new line
  const blocks = new Set<string>();
  checkSchema(raw, blocks);
  // merged() changes what it is given (on Node, a fresh parse of the files): copies keep the caller's objects as they are
  return merged(structuredClone(raw), structuredClone(ov), origin, blocks);
}

/** Node: office.yaml and the admin page's overrides file, read from disk and built (buildConfig). */
export function loadConfig(path: string): OfficeConfig {
  const file = resolve(path);
  if (!existsSync(file)) throw new ConfigError(`config not found: ${file}`);
  const blocks = new Set<string>();
  const raw = readYaml(file, blocks);
  checkSchema(raw, blocks);
  // the admin page's edits: next to office.yaml, or where OFFICE_OVERRIDES_FILE says (the image keeps them in /data,
  // so office.yaml can be mounted read-only)
  const overridesPath = process.env.OFFICE_OVERRIDES_FILE ? resolve(process.env.OFFICE_OVERRIDES_FILE) : file.replace(/(\.ya?ml)?$/, '.overrides.yaml');
  const ov: Overrides = existsSync(overridesPath) ? ((readYaml(overridesPath) as Overrides) || {}) : {};
  return merged(raw, ov, { path: file, dir: dirname(file), overridesPath }, blocks);
}

function checkSchema(raw: unknown, blocks: ReadonlySet<string>): void {
  const errs = schemaErrors('office', raw, blocks);
  if (errs.length) throw new ConfigError(`office.yaml is not valid:\n  ${errs.join('\n  ')}`);
}

/** A person of the overrides file with their names on one line (oneLineName). The file is the admin page's and the
 *  sign-ins' own, which the schema does not check: the names it got are cleaned when they come in, and one it kept from
 *  before names were strict is cleaned here, so it never makes a config (and a feed) the schema refuses. */
function oneLineNames(p: PersonConfig): PersonConfig {
  const name = typeof p.name === 'string' && !fitsOneLine(p.name) ? oneLineName(p.name) || 'Player' : null;
  const avatar = p.avatar && typeof p.avatar.name === 'string' && !fitsOneLine(p.avatar.name) ? { ...p.avatar, name: oneLineName(p.avatar.name) } : null;
  return name === null && !avatar ? p : { ...p, ...(name !== null ? { name } : {}), ...(avatar ? { avatar } : {}) };
}

/** A source of GitHub's messages with the admin page's settings over office.yaml's. */
function withGithub(s: SourceConfig, g: NonNullable<Overrides['github']>): SourceConfig {
  const options = { ...s.options, ...(typeof g.private_titles === 'boolean' ? { private_titles: g.private_titles } : {}), ...(typeof g.fix_label === 'string' ? { fix_label: g.fix_label || null } : {}) };
  return { ...s, options, ...(typeof g.on === 'boolean' ? { enabled: g.on } : {}) };
}

/** The config from a document that fits the schema and the overrides. */
function merged(raw: unknown, ov: Overrides, origin: ConfigOrigin, blocks: Set<string>): OfficeConfig {
  const { dir } = origin;
  const r = raw as Record<string, any>;
  const people: PersonConfig[] = [...(r.people || [])];
  for (const o of ov.people || []) {
    const p = oneLineNames(o), i = people.findIndex((x) => x.id === p.id);
    if (i >= 0) people[i] = { ...people[i], ...p }; else people.push(p);
  }
  for (const [pid, ids] of Object.entries(ov.identities || {})) {
    const p = people.find((x) => x.id === pid); if (!p) continue;
    const cur: IdentityList = { ...(p.identities || {}) };
    for (const [ns, v] of Object.entries(ids)) {
      const add = Array.isArray(v) ? v : v ? [v] : [];
      const have = cur[ns] == null ? [] : Array.isArray(cur[ns]) ? (cur[ns] as string[]) : [cur[ns] as string];
      cur[ns] = [...new Set([...have, ...add])];
    }
    p.identities = cur;
  }
  putGithubNames(people, ov.github_names);
  const teams = teamsOf(ov, r.office.layout?.wings);
  putTeams(people, ov, teams);
  // the world: its theme picks the layout and the rules preset unless office.yaml names them (world.ts)
  const oo = isObj(ov.office) ? ov.office : {};
  const world = worldOf(r.office, r.world, oo.max_players);
  const preset = r.rules?.preset === 'sport' || r.rules?.preset === 'office' ? r.rules.preset : THEME_PRESET[world.theme];
  // a classroom plays by the office's rules: its board, never real activity (the class's own words: world.ts)
  if (world.theme === 'school' && preset === 'sport') throw new ConfigError('rules.preset: a classroom (theme school) plays by the office\'s rules: leave rules.preset out, or set it to office');
  const rules = merge(merge(merge(defaultRules(), preset === 'sport' ? sportPreset() : {}), r.rules), ov.rules);
  rules.preset = preset;
  if (world.theme === 'school') { classLevels(rules, [r.rules, ov.rules]); classEarn(rules, [r.rules, ov.rules]); }
  // the admin page's settings win over office.yaml's (office.id stays: it names the office's data)
  const wh = (isObj(oo.work_hours) ? oo.work_hours : null) || r.office.work_hours || { days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '18:00' };
  const { theme: _theme, ...rawOffice } = r.office as Record<string, unknown>;
  const look = themeOf(r.office.theme).look, ovName = oneLineName(oo.name), ovLooks = (['logos', 'models'] as const).flatMap((k) => (isObj(oo.looks) && typeof oo.looks[k] === 'boolean' ? [[k, oo.looks[k]]] : []));
  const office: OfficeSection = { ...(rawOffice as unknown as OfficeSection), ...(look ? { theme: look } : {}), layout: feedLayout(world.theme, r.office.layout, (ref) => layoutWorld(ref, r.office.packs, dir)),
    ...(ovName ? { name: ovName } : {}), timezone: (typeof oo.timezone === 'string' && oo.timezone) || r.office.timezone || 'UTC', work_hours: wh,
    ...(ovLooks.length ? { looks: { ...r.office.looks, ...Object.fromEntries(ovLooks) } } : {}) };
  // the admin page's list of admins, without anyone who is no longer in the office (none left: office.yaml's list)
  const ovAdmins = (Array.isArray(ov.admins) ? ov.admins : []).map(String).filter((id) => people.some((p) => p.id === id));
  let auth: AuthConfig = r.auth || { type: 'none' };
  // GitHub's messages: the admin page turns them on, and says what of them everybody sees (connectors/github-hook.ts)
  const sources: SourceConfig[] = (r.sources || []).map((s: SourceConfig) => (s.type === 'github-hook' && isObj(ov.github) ? withGithub(s, ov.github) : s));
  if (auth.type === 'github' && auth.github && typeof ov.add_members === 'boolean') auth = { ...auth, github: { ...auth.github, add_members: ov.add_members } };
  const cfg: OfficeConfig = {
    office,
    world,
    people,
    sources,
    rules,
    shop: catalogForTheme(buildCatalog(r.shop, dir, blocks), world.theme),
    auth,
    admins: ovAdmins.length ? ovAdmins : r.admins || [],
    fileAdmins: r.admins || [],
    server: r.server || {},
    whats_new: r.whats_new || [],
    demo: r.demo,
    opening: r.opening,
    github_names: ov.github_names,
    path: origin.path,
    dir,
    overridesPath: origin.overridesPath,
    hash: '',
  };
  // a classroom's teacher: office.yaml's world.teacher, else its first admin who is a person here (a hosted world's is
  // its owner: the hub writes them there); the class's children are everyone else (spec/docs/model.md, Worlds)
  const teacher = isObj(r.world) ? r.world.teacher : undefined;
  if (teacher !== undefined) {
    if (world.theme !== 'school') throw new ConfigError('world.teacher: only a classroom (theme school) has a teacher');
    if (!people.some((p) => p.id === teacher && p.kind === 'human')) throw new ConfigError(`world.teacher: ${String(teacher)} is no person of the class (people)`);
  }
  if (world.theme === 'school') {
    const t = typeof teacher === 'string' ? teacher : (cfg.fileAdmins || []).find((a) => people.some((p) => p.id === a && p.kind === 'human'));
    if (t) cfg.world = { ...cfg.world, teacher: t };
  }
  // the office's own board is a source like any other (board/connector.ts), unless office.features.board is false
  if (office.features?.board !== false && !cfg.sources.some((s) => s.type === 'board')) {
    cfg.sources = [...cfg.sources, { id: cfg.sources.some((s) => s.id === 'board') ? 'office-board' : 'board', type: 'board', privacy: 'members' }];
  }
  if (world.theme === 'office' && Array.isArray(ov.teams)) office.layout = { ...office.layout, wings: teams };
  checkConfig(cfg, teams, blocks);
  cfg.hash = createHash('sha256').update(JSON.stringify({ ...cfg, path: undefined, dir: undefined, overridesPath: undefined })).digest('hex').slice(0, 16);
  return cfg;
}

/** Cross-field checks the JSON Schema cannot express. `wings`: the wings office.yaml lists (office.layout.wings),
 *  whatever layout the world draws (a sport world draws its own, without them). */
function checkConfig(c: OfficeConfig, wings: LayoutWing[], blocks: ReadonlySet<string>): void {
  const ids = new Set<string>();
  for (const p of c.people) {
    if (ids.has(p.id)) throw new ConfigError(`people: duplicate id ${p.id}`);
    ids.add(p.id);
  }
  for (const p of c.people) if (p.owner && !ids.has(p.owner)) throw new ConfigError(`people: ${p.id} has unknown owner ${p.owner}`);
  // a person's wing is one of the wings office.yaml lists (by id), each with a name a card can show
  const wingIds = new Set<string>();
  for (const w of wings) {
    if (wingIds.has(w.id)) throw new ConfigError(`office.layout.wings: duplicate id ${w.id}`);
    if (!w.name.trim()) throw new ConfigError(`office.layout.wings: ${w.id} needs a name`);
    wingIds.add(w.id);
  }
  for (const p of c.people) if (p.wing && !wingIds.has(p.wing)) throw new ConfigError(`people: ${p.id}'s wing ${p.wing} is not one of office.layout.wings`);
  // a character comes from the app's own default pack or from a pack this office serves; any other pack would
  // leave the person drawn as a stand-in
  const packIds = new Set<string>(['default', ...(c.office.packs || []).map((x) => x.id)]);
  for (const p of c.people) {
    const pk = p.avatar?.cast.split(':')[0];
    if (pk && !packIds.has(pk)) throw new ConfigError(`people: ${p.id}'s character ${p.avatar!.cast} is in pack ${pk}, which this office does not serve (add it under office.packs)`);
    const ck = p.avatar?.companion?.split(':')[0]; // a pet from a pack the office does not serve would never show
    if (ck && !packIds.has(ck)) throw new ConfigError(`people: ${p.id}'s pet ${p.avatar!.companion} is in pack ${ck}, which this office does not serve (add it under office.packs)`);
  }
  for (const a of c.admins) if (!ids.has(a)) throw new ConfigError(`admins: unknown person ${a}`);
  for (const p of Object.keys(c.opening?.balances || {})) if (!ids.has(p)) throw new ConfigError(`opening: unknown person ${p}`);
  const srcIds = new Set<string>();
  for (const s of c.sources) { if (srcIds.has(s.id)) throw new ConfigError(`sources: duplicate id ${s.id}`); srcIds.add(s.id); }
  for (const d of c.office.work_hours.days) if (!isWeekday(d)) throw new ConfigError(`office.work_hours.days: bad day ${d}`);
  const wh = c.office.work_hours;
  if (!Array.isArray(wh.days) || ![wh.start, wh.end].every((t) => typeof t === 'string' && /^[0-2][0-9]:[0-5][0-9]$/.test(t))) throw new ConfigError('office.work_hours: days, and a start and end such as 09:00 and 18:00');
  if (typeof c.office.name !== 'string' || !c.office.name.trim()) throw new ConfigError('office.name: the office needs a name');
  try { new Intl.DateTimeFormat('en-US', { timeZone: c.office.timezone }); } catch { throw new ConfigError(`office.timezone: unknown zone ${c.office.timezone}`); }
  if (c.auth.type === 'oidc' && (!c.auth.issuer || !c.auth.audience && !c.auth.client_id)) throw new ConfigError('auth: oidc needs issuer and audience (or client_id)');
  if (c.auth.type !== 'oidc' && (c.auth.add_members !== undefined || c.auth.web_client_id || c.auth.web_client_secret_env || c.auth.backchannel_url)) throw new ConfigError('auth: add_members, web_client_id, web_client_secret_env and backchannel_url are for auth type oidc');
  if (c.auth.type === 'github' && !c.auth.github?.account) throw new ConfigError('auth: github needs github.account (the organization or account people must belong to)');
  if (c.auth.type === 'none' && c.auth.viewer && !ids.has(c.auth.viewer)) throw new ConfigError(`auth.viewer: unknown person ${c.auth.viewer}`);
  // how the office finds a caller's address behind its proxy (web.ts clientIp): only with trust_proxy, and one way
  const sv = c.server;
  if ((sv.client_ip_header || sv.proxy_hops) && !sv.trust_proxy) throw new ConfigError('server: client_ip_header and proxy_hops are for a proxy the office trusts: set trust_proxy: true too');
  if (sv.client_ip_header && sv.proxy_hops) throw new ConfigError('server: set client_ip_header or proxy_hops, not both');
  if (sv.client_ip_header && /^(x-forwarded-for|forwarded)$/i.test(sv.client_ip_header)) throw new ConfigError(`server.client_ip_header: ${sv.client_ip_header} is a list that callers can add to: leave client_ip_header out, and the office takes the entry the proxy added (proxy_hops)`);
  const wp = worldProblem(c.world);
  if (wp) throw new ConfigError(wp);
  if (c.rules.preset === 'sport') { const sp = sportProblem(c.rules.sport); if (sp) throw new ConfigError(sp); }
  const fp = flightProblem(c.rules.flight) ?? kitsProblem(c.rules.kits);
  if (fp) throw new ConfigError(fp);
  const lv = c.rules.levels.map((l) => l.xp);
  if (lv.some((x, i) => i > 0 && x <= lv[i - 1])) throw new ConfigError('rules.levels: xp thresholds must rise');
  // the levels' names are one line, as every name the feed carries (office.yaml's schema does not shape its rules)
  const levelNames = [...c.rules.levels.map((l, i) => [`/rules/levels/${i}/name`, l.name] as const),
    ...(c.rules.office_levels?.levels || []).map((l, i) => [`/rules/office_levels/levels/${i}/name`, l.name] as const)];
  for (const [at, name] of levelNames) {
    if (typeof name === 'string' && !fitsOneLine(name)) throw new ConfigError(oneLineError(at, name, ONE_LINE_PATTERN, blocks.has(name)));
  }
  const itemIds = new Set<string>();
  for (const it of c.shop.items) { if (itemIds.has(it.id)) throw new ConfigError(`shop: duplicate item ${it.id}`); itemIds.add(it.id); }
}

/** The admin page writes here (never into office.yaml itself, so its comments survive). */
export function writeOverrides(c: OfficeConfig, ov: Overrides): void {
  const tmp = c.overridesPath + '.tmp';
  writeFileSync(tmp, '# Written by the Agent Office admin page. Edit by hand or on /admin.\n' + YAML.stringify(ov), 'utf8');
  renameSync(tmp, c.overridesPath);
}
export function readOverrides(c: OfficeConfig): Overrides {
  return existsSync(c.overridesPath) ? ((readYaml(c.overridesPath) as Overrides) || {}) : {};
}

/** Where an office's config is kept, with the admin page's edits: office.yaml and its overrides file on Node
 *  (configFiles); a runtime without files keeps both in its own storage. */
export interface ConfigSource {
  /** The config again, with the edits as kept now (after an edit). */
  reload(c: OfficeConfig): OfficeConfig;
  /** The admin page's edits as kept now. */
  overrides(c: OfficeConfig): Overrides;
  /** Keeps the admin page's edits; the next reload merges them. */
  saveOverrides(c: OfficeConfig, ov: Overrides): void;
}
/** Node: office.yaml and its overrides file (next to it, or OFFICE_OVERRIDES_FILE). */
export const configFiles: ConfigSource = {
  reload: (c) => loadConfig(c.path),
  overrides: (c) => readOverrides(c),
  saveOverrides: (c, ov) => writeOverrides(c, ov),
};

/** A source's scopes as configured (a scope is a repo, a board, a channel); privacy is set only where office.yaml says it. */
export function scopesOf(s: SourceConfig): ScopeConfig[] {
  const list: ScopeConfig[] = [...(s.scopes || [])];
  const fromList = (xs: Array<string | ScopeConfig> | undefined, key: 'name' | 'path') => {
    for (const x of xs || []) {
      if (typeof x === 'string') list.push({ id: x });
      else list.push({ ...x, id: String((x as Record<string, unknown>)[key] ?? x.id) });
    }
  };
  fromList(s.repos, 'name');
  fromList(s.boards, 'path');
  return list;
}
