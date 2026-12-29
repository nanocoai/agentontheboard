// SPDX-License-Identifier: Apache-2.0
// A club's page as its club gets it at /world: gathered (gather.mjs), packed (web/tools/pack.mjs), and what a first visit loads:
//   node web/clubs/tools/pack.mjs <padel | soccer> [--out <folder>] [--fits]        without a folder: web/clubs/build/<club>-packed
// An Office Server serves it from there: node server/src/main.ts --padel <folder> (or --soccer; server/README.md).
// --fits: ends with 1 when a first visit is bigger than DESIGN.md allows.
import { realpathSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { pack, surface, table } from '../../tools/pack.mjs'
import { CLUBS, gather, says } from './gather.mjs'

/** The most that a first visit may load, as sent (DESIGN.md, Sizes). */
export const MOST = { computer: 12e6, phone: 6.5e6 }
/** What a first visit loads: all but the shop's pictures, the light, the first picture, the shapes and the surfaces of the other kind of screen, and
 *  the pictures that only fit a worked-out name (engine/load.js: `skin/${name}.webp`): of soil only the relief is used, and only soccer has grass. The panels'
 *  scripts are "for later" to the packer, and the page asks for them while its world opens (public/start.js). Looked at in a browser
 *  with an empty cache: it loads what this says, or up to two tenths of a megabyte less. */
const NOT = { padel: 'skin/(?:phone/)?(?:soil[.]|grass)', soccer: 'skin/soil[.]' }, FOR = { computer: club => `light/${club}-small|${club}-first-tall|${club}-few|${club}-whale-small`, phone: club => `light/${club}(?:[.]|-\\d)|${club}-first[.]|${club}-whale[.]` }
export const VISITS = club => Object.entries(FOR).map(([on, other]) => { const not = new RegExp(`^assets/(?:things/pics/|${NOT[club]}|${other(club)})`); return [on, (f, _, all) => !not.test(f) && surface(f, on === 'phone', all)] })
/** As pack() of web/tools/pack.mjs, and `visit`: { computer, phone } in bytes as sent. The rest of `o` is for gather(). */
export async function packClub({ club, out = fileURLToPath(new URL(`../build/${club}-packed`, import.meta.url)), ...o }) {
  out = resolve(out); const page = `${out}.page`; rmSync(page, { recursive: true, force: true })
  try {
    const { left } = await gather({ club, out: page, ...o }), made = await pack({ from: page, out }), sent = loads => [...made.sizes].reduce((n, [f, [, small]]) => loads(f, false, made.sizes) && !/\.txt$/.test(f) ? n + small : n, made.page.html.length)
    return { ...made, left, visit: Object.fromEntries(VISITS(club).map(([on, loads]) => [on, sent(loads)])) }
  } finally { rmSync(page, { recursive: true, force: true }) }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  let v, club; try { const a = parseArgs({ allowPositionals: true, options: { out: { type: 'string' }, fits: { type: 'boolean' } } }); v = a.values;[club] = a.positionals; if (a.positionals.length !== 1 || !CLUBS.includes(club)) throw Error(`which club? ${CLUBS.join(' or ')}`) } catch (e) { console.error(`${e.message}\nusage: node web/clubs/tools/pack.mjs <${CLUBS.join(' | ')}> [--out <folder>] [--fits]`); process.exit(2) }
  try {
    const made = await packClub({ club, ...(v.out && { out: v.out }) }), MB = n => `${(n / 1e6).toFixed(2)} MB`; console.log(table(made, VISITS(club).map(([on, loads]) => [`a first visit, ${on}`, loads])))
    for (const [f, why] of made.left.filter(([, why]) => !/club's$/.test(why))) console.log(`left out: ${f} (${why})`)
    console.log(`build ${club}${made.id}, ${made.list.length} objects in ${made.out}`)
    for (const [on, n] of Object.entries(made.visit)) { const big = n > MOST[on]; if (big) { console.error(`a first visit on a ${on} loads ${MB(n)}, and ${MB(MOST[on])} is the most`); if (v.fits) process.exitCode = 1 } }
  } catch (e) { console.error(says(e)); process.exit(1) }
}
