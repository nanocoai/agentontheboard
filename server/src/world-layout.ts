// The layout the feed sends (spec/docs/model.md, Worlds): office.yaml's, else the theme's own (world.ts THEME_LAYOUT).
// A sport world does not draw an office: a layout that names no world, or another world, gives way to the theme's own
// layout. The setup wizard writes the office's studio into every office.yaml, so an owner who then sets
// `theme: soccer` gets the soccer ground. The apps do the same with the packs they have.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { THEME_LAYOUT, type Theme } from './world.ts';

/** A wing of the office: a group of people its cards name (person.wing). `style`: how its floor looks, a word that the
 *  page knows (or not: then it chooses by itself). */
export interface LayoutWing { id: string; name: string; style?: string }
export interface LayoutRef { ref: string; floors?: string[]; wings?: LayoutWing[] }

/** The world a layout names: the theme whose own layout it is (the studio is the office's), else its `world` in the
 *  pack.json of a pack folder office.yaml lists ('' when it names none). Undefined when the server cannot tell: a pack
 *  in the apps, a pack archive, a download, or a layout the pack does not have. */
export function layoutWorld(ref: string, packs: unknown, dir: string): string | undefined {
  for (const [theme, own] of Object.entries(THEME_LAYOUT)) if (own === ref) return theme;
  const i = ref.indexOf(':');
  const pack = i > 0 && Array.isArray(packs) ? packs.find((p) => p?.id === ref.slice(0, i)) : undefined;
  if (typeof pack?.dir !== 'string') return undefined;
  try {
    const layouts = JSON.parse(readFileSync(resolve(dir, pack.dir, 'pack.json'), 'utf8'))?.layouts;
    const l = Array.isArray(layouts) ? layouts.find((x) => x?.id === ref.slice(i + 1)) : undefined;
    if (!l) return undefined;
    return typeof l.world === 'string' ? l.world.trim().toLowerCase() : '';
  } catch { return undefined; }
}

/** The layout the feed sends. An office keeps office.yaml's. A sport world keeps one that names this world, or one the
 *  server cannot tell (the apps decide); one that names no world or another world gives way to the theme's own,
 *  without the other layout's floors and wings, as does no layout at all. */
export function feedLayout(theme: Theme, layout: LayoutRef | undefined, worldOf: (ref: string) => string | undefined): LayoutRef {
  if (!layout) return { ref: THEME_LAYOUT[theme] };
  if (theme === 'office') return layout;
  const w = worldOf(layout.ref);
  return w === undefined || w === theme ? layout : { ref: THEME_LAYOUT[theme] };
}
