#!/usr/bin/env node
// Writes the block `homes:` of catalog/default.yaml (a room of one's own: its sizes, walls, floors and furniture) from
// the page's list of the things it can draw, web/tools/home/things.json. Run it after a change of that list:
//
//   node tools/homes.ts        (writes the block)
//
// test/homes-catalog.test.ts fails while the block is old. What is not in the list has its place here: the comment, the
// words on a new doormat and what stands in a new room, where the list has none of its own (`readme`, `start`).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER = join(dirname(fileURLToPath(import.meta.url)), '..');
export const LIST = join(SERVER, '..', 'web', 'tools', 'home', 'things.json'), CATALOG = join(SERVER, 'catalog', 'default.yaml');

const README = 'There is no place like 127.0.0.1';
const START = [['box-desk', 16, 7, 0], ['folding-chair', 16, 12, 4], ['todo', 23, 0, 0]];
const HEAD = `# A room of one's own (spec/docs/homes.md): "Everybody gets a container." Bought with coins, and enlarged for the
# difference. wide and deep: metres. things: how many it holds. Walls and floors cost nothing. A thing is bought once and
# stands in the room as often as one likes (free: everybody has it). big: [wide, deep] in quarter metres. on: it hangs on
# the wall, others stand on it (flat) or it stands on others too (small); without it, on the floor. start: what is in a
# new room, as [thing, x, z, turn] (spec/docs/homes.md, "Where things stand"). The ids of things and of the items above
# are one list: no id twice. Only an office has rooms. Written by tools/homes.ts: do not change it by hand.
`;

type Row = Record<string, unknown>;
const text = (v: unknown): string => (Array.isArray(v) ? `[${v.join(', ')}]` : typeof v !== 'string' || /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(v) && !/^(on|off|yes|no|true|false|null)$/.test(v) ? String(v) : JSON.stringify(v));
const row = (o: Row, keys: string): string => `    - { ${keys.split(' ').filter((k) => o[k] !== undefined).map((k) => `${k}: ${text(o[k])}`).join(', ')} }`;

/** The block, from the list. */
export function homesBlock(list: { sizes: Row[]; walls: Row[]; floors: Row[]; things: Row[]; readme?: string; start?: unknown[][] }): string {
  return HEAD + ['homes:', `  readme: ${text(list.readme ?? README)}`,
    '  sizes:', ...list.sizes.map((s) => row(s, 'id name price level_min wide deep things about')),
    '  walls:', ...list.walls.map((s) => row(s, 'id name level_min')),
    '  floors:', ...list.floors.map((s) => row(s, 'id name level_min')),
    '  start:', ...(list.start ?? START).map((p) => `    - ${text(p)}`),
    '  things:', ...list.things.map((t) => row(t, 'id name group price free level_min rarity big on about')), ''].join('\n');
}

/** The catalogue with the block in it: in place of the one it has, or at its end. */
export function withHomes(catalog: string, block: string): string {
  const at = catalog.search(/^homes:$/m);
  if (at < 0) return `${catalog.replace(/\n*$/, '\n')}\n${block}`;
  // from the comment above it to the next part of the catalogue
  const from = catalog.lastIndexOf('\n\n', at) + 2, inside = catalog.indexOf('\n', at) + 1, next = catalog.slice(inside).search(/^\S/m);
  return catalog.slice(0, from) + block + (next < 0 ? '' : `\n${catalog.slice(inside + next)}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(CATALOG, withHomes(readFileSync(CATALOG, 'utf8'), homesBlock(JSON.parse(readFileSync(LIST, 'utf8')))));
  console.log(`wrote the homes of ${CATALOG}`);
}
