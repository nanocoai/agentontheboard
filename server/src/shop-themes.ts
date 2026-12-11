// A world's shop (docs/worlds.md; spec/docs/packs.md "Themes"): what a world sells comes from its theme. An item, an
// upgrade or a card may name the themes it is for (`themes`); without them it is for every world (outfits, pets).
// A world's catalogue keeps what is for its theme, so the feed lists only that and the actions refuse the rest
// (an item that is not for sale here is "not found"). Tabs that name the theme come first in that world.
import type { Catalog } from './config.ts';
import { THEMES } from './world.ts';

/** Whether a thing is for a world of this theme: it names no themes (every world), or names this one. */
export function forTheme(x: { themes?: string[] }, theme: string): boolean {
  return !Array.isArray(x.themes) || x.themes.length === 0 || x.themes.includes(theme);
}

/** The catalogue a world of this theme sells: its items, upgrades and cards, and its tabs with the theme's first
 * (in the catalogue's order otherwise). Focus rooms are the office's: a world of another theme has none (its feed
 * lists no rooms and rent_room answers not_found). Everything else stays as it is. */
export function catalogForTheme(cat: Catalog, theme: string): Catalog {
  const tabs = cat.tabs || [];
  const lead = tabs.filter((t) => Array.isArray(t.themes) && t.themes.includes(theme));
  return {
    ...cat,
    tabs: [...lead, ...tabs.filter((t) => !lead.includes(t))],
    items: (cat.items || []).filter((i) => forTheme(i, theme)),
    upgrades: (cat.upgrades || []).filter((u) => forTheme(u, theme)),
    collectibles: { ...cat.collectibles, cards: (cat.collectibles?.cards || []).filter((c) => forTheme(c, theme)) },
    rooms: theme === 'office' ? cat.rooms : { ...cat.rooms, list: [] },
  };
}

/** What is wrong with the catalogue's `themes` (loading the config refuses it): each must be a list of the known
 * worlds. A word alone would be sold in every world, and a misspelt world would hide the thing in all of them. */
export function themeProblems(cat: Catalog): string[] {
  const out: string[] = [];
  const check = (what: string, x: { id?: string; themes?: unknown }) => {
    const t = x.themes;
    if (t === undefined) return;
    if (!Array.isArray(t) || !t.length || t.some((w) => !(THEMES as readonly unknown[]).includes(w)))
      out.push(`shop: ${what} ${x.id}: themes must be a list of ${THEMES.join(', ')} (it is ${JSON.stringify(t)})`);
  };
  for (const x of cat.items || []) check('item', x);
  for (const x of cat.upgrades || []) check('upgrade', x);
  for (const x of cat.tabs || []) check('tab', x);
  for (const x of cat.collectibles?.cards || []) check('card', x);
  return out;
}
