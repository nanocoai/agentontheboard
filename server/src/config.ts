// office.yaml: one organization's office. Loaded, validated against schema/office.schema.json, merged with the
// overrides file the admin page writes (office.overrides.yaml next to it), the default rules and the default catalogue.
import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';
import type { Privacy } from './types.ts';
import { isWeekday, type Weekday, type WorkHours } from './time.ts';

export const SERVER_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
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
  wing?: string;
  floor?: string;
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
  type: 'oidc' | 'none';
  issuer?: string;
  client_id?: string;
  audience?: string;
  scopes?: string[];
  redirect_uris?: string[];
  /** Phones sign in with a code (RFC 8628): true when the provider lets the client use it, false never; unset: when the provider offers it. */
  device_grant?: boolean;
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
  theme?: {
    sign_text?: string;
    accent?: string;
    logo_url?: string;
    place?: string;
    place_icon?: string;
    seat?: string;
    upgrades_label?: string;
  };
  layout: {
    ref: string;
    floors?: string[];
    wings?: Array<{
      id: string;
      name: string;
      floor?: string;
      accent?: string;
      status?: 'active' | 'upcoming';
      summary?: string;
      seats?: string[];
    }>;
  };
  packs?: PackConfig[];
  currency?: { name?: string; symbol?: string };
  features?: Record<string, boolean>;
  links?: Record<string, string>;
}
export interface ServerSection { port?: number; host?: string; data_dir?: string; public_url?: string; cors_origins?: string[]; trust_proxy?: boolean }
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
  max_per_day?: { n: number; by: string[] };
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
  };
  spend: {
    /** Items count at today's catalogue price (a price change refunds or charges owners); collectibles at the price paid. */
    reprice: boolean;
  };
  presence: { working_minutes: number; around_minutes: number; away_hours: number };
  office_levels: { window_days: number; per_activity: number; answer_bonus_seconds: number; levels: Array<{ score: number; name: string }> };
  history: { max: number };
}

/** The game's name in ledger lines ("padel" → "Padel"). */
export const gameName = (g: string | undefined): string => { const s = String(g || 'match').trim() || 'match'; return s[0].toUpperCase() + s.slice(1); };

// ---- catalogue ----
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'unique';
export interface CatalogItem {
  id: string; name: string; tab?: string; slot?: string; place?: 'desk' | 'floor' | 'gear';
  price: number; level_min?: number; rarity?: Rarity; item?: string; free?: boolean;
  only_for?: string[]; requires?: string[]; hidden?: boolean; auto_wear?: boolean;
  /** Game gear (a padel racket): power and control out of 10, and the edge, in percent, on every point of the lounge game. */
  play?: { power: number; control: number; edge: number };
  /** The maker's name, shown with the item (an office's own catalog may name real brands; the default has none). */
  brand?: string;
  /** Colours of the item in games: the racket's face and rim (CSS hex). */
  colors?: { face?: string; rim?: string };
}
export interface CardConfig { id: string; name?: string; season: number; number?: string; price: number; item?: string; level_min?: number }
export interface Catalog {
  tabs: Array<{ id: string; name: string; icon?: string }>;
  items: CatalogItem[];
  desk: { spots: number; big_spots: number; big_desks: string[]; floor_spots: number };
  upgrades: Array<{ id: string; name?: string; goal: number; item?: string }>;
  rooms: { max_days_ahead: number; list: Array<{ id: string; price_per_day: number; level_min?: number }> };
  /** name and icon: what the office calls its cards and their sign (apps say "cards" and 🃏 without them). */
  collectibles: { name?: string; icon?: string; room_for_cards: number; cards: CardConfig[] };
  hello: { new_days: number; max_coins: number };
  matches: {
    game: string; stake_min: number; stake_max: number; clean_desk: boolean; challenge_expires_hours: number;
    ghost_after_minutes: number; away_minutes: number; champion_hours: number; review_owed_hours: number; review_reward_coins: number;
  };
  claps: { min_interval_seconds: number };
  requests: { max_open_per_person: number; per_day?: number; max_chars?: number };
  replies?: { max_chars?: number; per_minute?: number };
  /** Ask why: questions a person may ask about their own score (default 300 characters, 5 a day). */
  asks?: { max_chars?: number; per_day?: number };
}

export interface OfficeConfig {
  office: OfficeSection;
  people: PersonConfig[];
  sources: SourceConfig[];
  rules: Rules;
  shop: Catalog;
  auth: AuthConfig;
  admins: string[];
  server: ServerSection;
  whats_new: NewsConfig[];
  demo?: { seeder?: boolean; seed?: number; interval_seconds?: number };
  /** Balances carried over from an earlier system, as of `at`. Credits, penalties and weekly gifts before `at` are in them. */
  opening?: OpeningConfig;
  /** Where the config came from (for relative paths and the admin page's write-back). */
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
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** Deep merge: objects merge key by key, arrays and scalars replace, undefined keeps the base. */
export function merge<T>(base: T, over: unknown): T {
  if (over === undefined) return base;
  if (!isObj(base) || !isObj(over)) return over as T;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = k in out ? merge(out[k], v) : v;
  return out as T;
}
const readYaml = (p: string): unknown => YAML.parse(readFileSync(p, 'utf8'));

let ajvInst: Ajv2020 | null = null;
export function ajv(): Ajv2020 {
  if (!ajvInst) {
    ajvInst = new Ajv2020({ allErrors: true, strict: false, useDefaults: false });
    const addFormats = (addFormatsModule as unknown as { default?: (a: Ajv2020) => void }).default ?? (addFormatsModule as unknown as (a: Ajv2020) => void);
    addFormats(ajvInst);
  }
  return ajvInst;
}
export function schemaErrors(schemaFile: string, doc: unknown): string[] {
  const a = ajv();
  const schema = JSON.parse(readFileSync(schemaFile, 'utf8'));
  const v = a.getSchema(schema.$id) || a.compile(schema);
  if (v(doc)) return [];
  return (v.errors || []).slice(0, 20).map((e) => `${e.instancePath || '/'} ${e.message}${e.params ? ' ' + JSON.stringify(e.params) : ''}`);
}

export function defaultRules(): Rules { return readYaml(join(SERVER_ROOT, 'rules', 'default.yaml')) as Rules; }
export function defaultCatalog(): Catalog { return readYaml(join(SERVER_ROOT, 'catalog', 'default.yaml')) as Catalog; }

/** Merge a shop section over a catalogue: `catalog:` names a file (or default), `items` add or replace by id, `remove` drops ids. */
function buildCatalog(shop: Record<string, unknown> | undefined, dir: string): Catalog {
  let cat = defaultCatalog();
  if (!shop) return cat;
  if (typeof shop.catalog === 'string' && shop.catalog !== 'default') cat = merge(cat, readYaml(resolve(dir, shop.catalog)));
  const { catalog: _c, items, remove, prices, ...rest } = shop as { catalog?: string; items?: CatalogItem[]; remove?: string[]; prices?: Record<string, number> };
  cat = merge(cat, rest);
  if (Array.isArray(items)) {
    const byId = new Map(cat.items.map((x) => [x.id, x]));
    for (const it of items) byId.set(it.id, { ...(byId.get(it.id) || {}), ...it });
    cat.items = [...byId.values()];
  }
  if (Array.isArray(remove)) cat.items = cat.items.filter((x) => !remove.includes(x.id));
  if (isObj(prices)) for (const it of cat.items) if (typeof prices[it.id] === 'number') it.price = prices[it.id];
  return cat;
}

export class ConfigError extends Error {}

export function loadConfig(path: string): OfficeConfig {
  const file = resolve(path);
  if (!existsSync(file)) throw new ConfigError(`config not found: ${file}`);
  const raw = readYaml(file);
  const errs = schemaErrors(join(SERVER_ROOT, 'schema', 'office.schema.json'), raw);
  if (errs.length) throw new ConfigError(`office.yaml is not valid:\n  ${errs.join('\n  ')}`);
  const dir = dirname(file);
  // the admin page's edits: next to office.yaml, or where OFFICE_OVERRIDES_FILE says (the image keeps them in /data,
  // so office.yaml can be mounted read-only)
  const overridesPath = process.env.OFFICE_OVERRIDES_FILE ? resolve(process.env.OFFICE_OVERRIDES_FILE) : file.replace(/(\.ya?ml)?$/, '.overrides.yaml');
  const ov: Overrides = existsSync(overridesPath) ? ((readYaml(overridesPath) as Overrides) || {}) : {};
  const r = raw as Record<string, any>;
  const people: PersonConfig[] = [...(r.people || [])];
  for (const p of ov.people || []) { const i = people.findIndex((x) => x.id === p.id); if (i >= 0) people[i] = { ...people[i], ...p }; else people.push(p); }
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
  const rules = merge(merge(defaultRules(), r.rules), ov.rules);
  const wh = r.office.work_hours || { days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '18:00' };
  const office: OfficeSection = { ...r.office, timezone: r.office.timezone || 'UTC', work_hours: wh };
  const cfg: OfficeConfig = {
    office,
    people,
    sources: r.sources || [],
    rules,
    shop: buildCatalog(r.shop, dir),
    auth: r.auth || { type: 'none' },
    admins: r.admins || [],
    server: r.server || {},
    whats_new: r.whats_new || [],
    demo: r.demo,
    opening: r.opening,
    path: file,
    dir,
    overridesPath,
    hash: '',
  };
  checkConfig(cfg);
  cfg.hash = createHash('sha256').update(JSON.stringify({ ...cfg, path: undefined, dir: undefined, overridesPath: undefined })).digest('hex').slice(0, 16);
  return cfg;
}

/** Cross-field checks the JSON Schema cannot express. */
function checkConfig(c: OfficeConfig): void {
  const ids = new Set<string>();
  for (const p of c.people) {
    if (ids.has(p.id)) throw new ConfigError(`people: duplicate id ${p.id}`);
    ids.add(p.id);
  }
  for (const p of c.people) if (p.owner && !ids.has(p.owner)) throw new ConfigError(`people: ${p.id} has unknown owner ${p.owner}`);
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
  try { new Intl.DateTimeFormat('en-US', { timeZone: c.office.timezone }); } catch { throw new ConfigError(`office.timezone: unknown zone ${c.office.timezone}`); }
  if (c.auth.type === 'oidc' && (!c.auth.issuer || !c.auth.audience && !c.auth.client_id)) throw new ConfigError('auth: oidc needs issuer and audience (or client_id)');
  if (c.auth.type === 'none' && c.auth.viewer && !ids.has(c.auth.viewer)) throw new ConfigError(`auth.viewer: unknown person ${c.auth.viewer}`);
  const lv = c.rules.levels.map((l) => l.xp);
  if (lv.some((x, i) => i > 0 && x <= lv[i - 1])) throw new ConfigError('rules.levels: xp thresholds must rise');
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
