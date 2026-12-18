// The line at the top of the pages a member sees (the board, the sign-in, the invite and the admin pages). An office's
// pages name the product, Agent Office; a sport world's name the world (docs/worlds.md): a padel group knows its club,
// not the product. A classroom's pages speak as a club's (the class knows its class), with the class's nouns. The apps
// keep the product's name where a page names them (to open or download them).
import { THEME_PRESET, THEME_SPEAKS, type Theme } from './world.ts';
import { esc } from './web.ts';
import type { ServerResponse } from 'node:http';
import { nameIn, oneLineText } from './one-line.ts';

export const PRODUCT = 'Agent Office';

/** A soccer or padel world (not an office, nor a classroom). */
export const isSportWorld = (theme: Theme | string | undefined): boolean => THEME_PRESET[theme as Theme] === 'sport';

/** A world whose pages speak as a club's: a soccer or padel club, or a classroom (with the class's nouns). They name
 *  the world, not the product, and say "the world" where an office's say "the office". */
export const speaksAsClub = (theme: Theme | string | undefined): boolean => {
  const s = THEME_SPEAKS[theme as Theme];
  return s === 'club' || s === 'class';
};

/** The word for the group where a club's pages say "club": "class" in a classroom. */
export const clubWord = (theme: Theme | string | undefined): 'club' | 'class' => THEME_SPEAKS[theme as Theme] === 'class' ? 'class' : 'club';

/** The line's words: the world's name in a club or a classroom; else the product's, with the office's name when
 *  `withName` (the board: "Agent Office · Acme"), isolated there (one-line.ts nameIn). */
export function brandText(cfg: { office: { name: string }; world: { theme: Theme | string } }, withName = false): string {
  if (speaksAsClub(cfg.world.theme)) return cfg.office.name;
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

/** The app's icon on a phone's home screen (in Safari: Share, then Add to Home Screen), on every page: the same icon,
 *  as the 180x180 picture that an iPhone takes (it rounds the corners itself), at HOME_ICON_PATH on every address that
 *  serves these pages (http.ts, and a hub). The same file as the site's (site/src/apple-touch-icon.png): a test holds
 *  the two together, and its colours with client/app/icon.svg. */
export const HOME_ICON_PATH = '/apple-touch-icon.png';
export const HOME_ICON = `<link rel="apple-touch-icon" href="${HOME_ICON_PATH}">`;
const HOME_ICON_PNG = 'iVBORw0KGgoAAAANSUhEUgAAALQAAAC0CAIAAACyr5FlAAAKjUlEQVR4nOyde4xcVR3Hf3d2t/tqu62tu5bFVkwRrR2qoS2NCERrlGCC/yhB10dCSEghwUcM6T8khhBTiY9IRDSGmqhYTeQPIyaINkakRCmvsiW8KaXA0tICLd0tu9ud4Td72sl2ds7MOeeee+95fD/Zbra799w5u/czv9/5nXvuvZ19AysJgGaUCAAJkANIgRxACuQAUiAHkAI5gBTIAaRADiAFcgApkANIgRxACuQAUiAHkAI5gJROArNUu6jSW+XPpRNJaYIAQQ6ao4WAvyZKkmnij8iJXY5Kn7DhzG/yd3oRQiKWo6kWZ2zQW63ErUiMcjTkkdbUtuyk5GSMisQlh5YWc1tVu2oDkdj8iEiOtnmkTfP4skwUcpgFjKZEpUjgcljUYi6RlLshz5DOLK7yh7oZgxvKpAz7wTvnVBUwHV09AxQcfMz4yFGHRpPydSObbvkuf06S5NDuUcVWtcjUVwsiQYaQJLAr3gzyCAeMzdu3NXxz7x1/HP3lXaRDeAORcOQw06K8ZUSWTTh+HHp4VEuRwPwIZECqW6a21qK+jdhA3Y/AahnvIweHitrwQgceWKzd8jWtJnFmGY/lsJ5H2qKrCPtR++ytIr5WK6fKSOV6hIXYdMv3OGb0Dw+RKbwTrkv4i/HXDqlsPzvv7nEt41/kMJgFN8gjrYkky/gkh0Eesa7FXIJXxA858h9eKBJ2uetBKZtFmWqLsMtdpyNHPmWqLcLLMo7K4WweaYuuIrVTu64uM3OulK1psbCAMtUWuuUu/5rOlrtuRQ6DMpXPmRUeLZoSQJZxRQ7XylRbeK1I8XL4O7xQx2De3YVlZgWXsi6XqRYREU6r3HXhqqrCIocLs+D541eWKUAOW4u1/MWXcjfXtBLD8EKFevxTVKSoq6rykyOkMjU9un5QEfPueaSVUMtUWzg7EMlWDuQRdRwsdzNMK1oXFFHEWggcLHcziRxxlqm2cCfLWJYDZaotXFDEphyRTHfmRuHLzGyOOaqdqmZACxUMlpnNHoKELGEzciiOQDG8MEAxy3Dx0nHMTzkQMFLSVhG7cthcCVbtli7fcmqxlr+0XWaWVKg06VXkQD1inZ1Xb216ExG7kQP3PgdSIAeQAjmAFMgBpEAOIAVyACmQA0iBHEAK5ABSIAeQAjmAFMgBpEAOIAVyACmQA0iBHEAK5ABSIAeQAjmAlHCeDnl4z9OHH3/q+CtjlcmpBQOLBlavGrpwXd8H3k9ZMvH6Gwf/v+fo8/unjr5T6l6w8OwVyz/xseXrPkpBEIIc+++9/4nbfnf8wNj8Hw1fuvHj1161rHwe2ebI6DNP/vpPr/7nofk/WvjBFeff8M1Vl11CnpPHpQn9w0Mf/tLnKAP4/br75ttHf/H7qWPHm27wzv5XX7j7H129Pcs/uYbs8fRv7971/W2886Y/5c4c+Oeu8VcODq5f29HTTRmw76//anp1gt1LEzyOHNPHxx+88daxBx9tu+VjP90+PXGifP3XyQajt/9h7692tN1s3992vnvkrYt+srVrYT/5iccD0sd+fKeKGQI+nC/d829KDe9ExQwBd487Sd7iqxyv3b+b84VWk0dv/U1l+iSlgJvzTrSacCe5q+Qnvsqhe+8KZvKto8/uuIdSwM15J6SJQVcdwUs5jr144M0nnyN9Dtz3AKXArDl3lTtMHuKlHEf2PktGHN7zVPXkDBnBDbk5GWHc4WLxUo6JMbVHmTRj/PU3yAjjhpSuwwXiZSlbMX3302wAICOqKV40TYcLxEs5upeaT9x1L11MRhg3pHQdLhAv08qScz9ERvSfNcinXcgIbsjNyQjjDheLl3IMbih3LTKZduRTLZQCs+bcVU/vdOXrPMe5V15O+nxk5ApKgVlzs666gK9yrLnmKz3Ll2o1WXvtVYtWDVMKuDnvRKsJd5K7Sn7iqxx8NmvjD25Q3/6sSzaUr/8GpYZ3wrtS3547iRNvBcAjgE/96EaVLc/+zKYLb/6OnZu3JsS74h2qbMvdSznKKRa/lwmuuvzSL/z550Mb17XYZt23v3XxbTf1LFtCluBd8Q55ty224S5xx7h75DPerwR735rVn73zh2MPPPLyff899PBesR6so3vBkvPOWXHRBau/fFnv4DLKgDXXXHnOFZuf/8u9Y7seefuZfTOTUzS7Bmxw/dqVn794xacvIP8JZA0pH4z68ZiZmu5YoPPcBlNYu/J1I/yR54vmSTgLjOsUcpDCM4NwaQJoAeQAUiAHkAI5gBTIAaRADiAFcgApkANIgRxASiAzpOIRrHT6od+Rd8MW3svR8MBE/rqQR5PO78bm7dt8fw6m92ll/sWG/J0d5S/y0aJc4GjBLze/Gzuv3kqe47ccLQzgo5W1H6wFG9BCgtwEzYiQB6SZhhDerez5ncEQ4Cn7BliRg7ufGNpwvq2BCAsxesddYWsh8FsOPt4qNzioFRF8RGfHqoPry2bjRAMnfK9ZvI8cXBSoD/3qJqlXNMIGg1AhVoh5jfdycBjgw8CJQ+vgsSVCFBFFOOmc2tv6Mk9U8N7Ef81yR61LW0Z8r2MpjDEHxwD+aJhpUEQcfosDiEJmWTIinGqFD8lXR/9eYDDnUME5LhgzKLxqRRyb/G/DFcB86HwCnOfIOYTwC/HLhWcGBTzPkWYgooIYddLpIW2QBD4JJhQRJ0ttWRJMMdKWpG9gJVliZnG1Krm0h/+UFucojRFT6WaWOOJE67m4ZJo6jlm793lOcgjcKfPqCy8YMasx989dN4CF5pkPciN3qEzReiyHIKSZgNxQHDx5L4cAiiiidU7Hrhw2n7dCHYm6HPzbJknt1+gfHiLQDP4T/e+mn3HMaPpolaaUphL2wxY2IwdT6aNKb1WrCUJIU3QXi7ATpRM2zSDrcgigSBoM5mZYi9IEWScTOQRQRBeDJSN2BxkNZDgJxi4n07VRiLoi4h0ToR9mWljPI40vkV3kqIMQ0hrdPJKDFqdeKAc5BFBkPmL9ulaTjIYXTcnv3Ar/SqWJREuR+vspPEXczCMN5H3ibdb6pNqpOl0WpB8ulKlKr5tbWmkgzizjTpmqQmFyCOJRxCCPFKiFoOD1HDGUu14ML5p3o9jIUSfUEOJsmaqCK3IIQlLE8TJVBbfkEOgq4sgyszr+5pEGXFxDqlvuikthyYGBSDBaCFyMHHX8yjIGZSqfM3NTC4HTcgjcV8THMlUFqyvBskEEXkpcXGZmsFirdpJ9PClNkvt4EDnquBZCvC5TVfBJDoELivg1C26Mf3IIiip3XVuslSm+Xg4pyl3+p6hI+nI3sDJVBV8jR518skx4ZaoK3sshyE6RUMtUFTwoZVXIotwNu0xVIZDIUcdWCPFlsVamhCaHII0ikZSpKoQph8BAEa54IylTVQhZDoaHIFrLzNQJMo80EPhtn/jgzR6/xKIfMWghCP/G+GR0yYx0V4EOL5oShRyClIrEEzDqRCSHQHeZGUWphSA6Oei0H4ohJKo80kCMcgjaZpmYtRDEK4eg6VVV0eaRBmKXg84sd6HFXCDHKUSWITAHPK4cSIEcQArkAFIgB5ACOYAUyAGkQA4gBXIAKZADSIEcQArkAFIgB5ACOYAUyAGkvAcAAP//4tnMSgAAAAZJREFUAwCevtmgohHzXQAAAABJRU5ErkJggg==';
/** The home screen's icon: its bytes. */
export const homeIcon = (): Buffer => Buffer.from(HOME_ICON_PNG, 'base64');
/** Whether a request asks for the home screen's icon: at its path, or the older name that a phone asks for when a page
 *  names none. */
export const asksHomeIcon = (path: string, method: string): boolean => (path === HOME_ICON_PATH || path === '/apple-touch-icon-precomposed.png') && (method === 'GET' || method === 'HEAD');
/** The answer with the home screen's icon (a day in a cache: it changes with the app's icon only). */
export function sendHomeIcon(res: ServerResponse, method: string): void {
  const png = homeIcon();
  res.writeHead(200, { 'content-type': 'image/png', 'content-length': String(png.length), 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' });
  res.end(method === 'HEAD' ? undefined : png);
}
/** The name under the icon on a home screen: the world's or the office's name (a page's title is longer, "Lake Rovers
 *  · Board", and a home screen cuts it). */
export const homeName = (name: string): string => `<meta name="apple-mobile-web-app-title" content="${esc(oneLineText(name))}">`;
