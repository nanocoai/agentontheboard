// The documents every office's config builds on, the same for each office in a process: the default rules
// (rules/default.yaml), the sport preset over them (rules/sport.yaml) and the default catalogue (catalog/default.yaml).
// Node reads them from those files, as it always has. A runtime without files (a Worker, where the bundle carries
// them) hands them over once at its start (useDefaults), and from then on nothing here reads a file.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import type { Catalog, Rules } from './config.ts';

/** The three documents. Each call gives a copy of its own: callers change what they get. */
export interface Defaults {
  rules(): Rules;
  /** The sport preset: rules over the default ones; its `sport` holds the sport values (activity/sport.ts). */
  sport(): Record<string, unknown>;
  catalog(): Catalog;
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readYaml = (...path: string[]): unknown => YAML.parse(readFileSync(join(ROOT, ...path), 'utf8'));
let sportFile: Record<string, unknown> | null = null;
/** Node: the files next to the server's sources. The rules and the catalogue are read at each config load, the
 *  sport preset once. */
export const fileDefaults: Defaults = {
  rules: () => readYaml('rules', 'default.yaml') as Rules,
  sport: () => structuredClone(sportFile ||= readYaml('rules', 'sport.yaml') as Record<string, unknown>),
  catalog: () => readYaml('catalog', 'default.yaml') as Catalog,
};

/** The documents from their YAML texts (a bundle can carry the files as text), parsed once. */
export function defaultsFromText(text: { rules: string; sport: string; catalog: string }): Defaults {
  const rules = YAML.parse(text.rules) as Rules, sport = YAML.parse(text.sport) as Record<string, unknown>, catalog = YAML.parse(text.catalog) as Catalog;
  return { rules: () => structuredClone(rules), sport: () => structuredClone(sport), catalog: () => structuredClone(catalog) };
}

let current: Defaults = fileDefaults;
/** The documents in use: the files, unless the runtime handed others over. */
export function defaults(): Defaults { return current; }
/** A runtime without files calls this once, before any office loads its config. */
export function useDefaults(d: Defaults): void { current = d; }
