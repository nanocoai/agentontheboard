// The line at the top of the pages a member sees (the board, the sign-in, the invite and the admin pages). An office's
// pages name the product, Agent Office; a sport world's name the world (docs/worlds.md): a padel group knows its club,
// not the product. The apps keep the product's name where a page names them (to open or download them).
import { THEME_PRESET, type Theme } from './world.ts';
import { esc } from './web.ts';
import { nameIn } from './one-line.ts';

export const PRODUCT = 'Agent Office';

/** A soccer or padel world (not an office). */
export const isSportWorld = (theme: Theme | string | undefined): boolean => THEME_PRESET[theme as Theme] === 'sport';

/** The line's words: the world's name in a sport world; else the product's, with the office's name when `withName`
 *  (the board: "Agent Office · Acme"), isolated there (one-line.ts nameIn). */
export function brandText(cfg: { office: { name: string }; world: { theme: Theme | string } }, withName = false): string {
  if (isSportWorld(cfg.world.theme)) return cfg.office.name;
  return withName ? `${PRODUCT} · ${nameIn(cfg.office.name)}` : PRODUCT;
}

/** The line as the pages write it. */
export const brandLine = (text: string): string => `<p class="brand">${esc(text)}</p>`;

/** The app's icon (client/app/icon.svg) in the browser's tab, for every page: inside the page, so a tab asks for no
 *  file. */
const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="24" fill="#0a0f1e"/>'
  + '<path d="M64 14 L107 39 L107 89 L64 114 L21 89 L21 39 Z" fill="#5ff5d2" stroke="#06221d" stroke-width="6"/>'
  + '<circle cx="50" cy="62" r="7" fill="#06221d"/><circle cx="78" cy="62" r="7" fill="#06221d"/>'
  + '<path d="M48 80 Q64 92 80 80" fill="none" stroke="#06221d" stroke-width="6" stroke-linecap="round"/></svg>';
export const TAB_ICON = `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(ICON)}" type="image/svg+xml">`;
