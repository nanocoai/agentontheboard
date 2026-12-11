// The line at the top of the pages a member sees (the board, the sign-in, the invite and the admin pages). An office's
// pages name the product, Agent Office; a sport world's name the world (docs/worlds.md): a padel group knows its club,
// not the product. The apps keep the product's name where a page names them (to open or download them).
import { THEME_PRESET, type Theme } from './world.ts';
import { esc } from './web.ts';

export const PRODUCT = 'Agent Office';

/** A soccer or padel world (not an office). */
export const isSportWorld = (theme: Theme | string | undefined): boolean => THEME_PRESET[theme as Theme] === 'sport';

/** The line's words: the world's name in a sport world; else the product's, with the office's name when `withName`
 *  (the board: "Agent Office · Acme"). */
export function brandText(cfg: { office: { name: string }; world: { theme: Theme | string } }, withName = false): string {
  if (isSportWorld(cfg.world.theme)) return cfg.office.name;
  return withName ? `${PRODUCT} · ${cfg.office.name}` : PRODUCT;
}

/** The line as the pages write it. */
export const brandLine = (text: string): string => `<p class="brand">${esc(text)}</p>`;
