// SPDX-License-Identifier: Apache-2.0
// The page of one club as one folder, ready for the packer (both at once: pack.mjs):
//   node web/clubs/tools/gather.mjs <padel | soccer> [--out <new folder>]        without a folder: web/clubs/build/<club>
//   await gather({ club, out, page, more })   -> { out, files: the names of all that is there, left: [name, why] of what stays out }
//     page   the HTML that it begins with (public/<club>.html)
//     more   further folders, by the name that each has in the page's folder ({ demo: 'web/clubs/demo' }). What the page does not load of
//            them stays out, and nobody minds
// The page lies in two folders: the clubs' own (web/clubs/public), and under it the one of web/public, whose engine, line, screens, robots
// and three.js it shares. Where both have a file, the clubs' own one counts, as on the workbench (web/tools/serve.mjs, OVER). The packer's
// own eyes (look) follow what loads what, from the HTML on, and only that goes into the new folder.
//
// It stops before it writes anything, with all the reasons at once, when
//   - the packer would stop at the folder (web/tools/pack.mjs says at what)
//   - neither club's page loads a file of the clubs' own folder. (What only the other club's page loads is no mistake: it is told as `left`)
//   - a script of the clubs works out a name (`skin/${name}.webp`) that leads to no file: to the packer that is no mistake
//   - a part of RULES is not whole: a thing without its picture, a world without its light, light that is older than the world
import { GIFTS } from '../public/club/slots.js'
import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { worldType } from '../../../server/src/page-files.ts'
import { look, names, read, Stopped } from '../../tools/pack.mjs'
export { Stopped }

const here = path => fileURLToPath(new URL(path, import.meta.url)), OWN = here('../public'), SHARED = here('../../public'), LIGHT = 'assets/light'
export const CLUBS = ['padel', 'soccer']
/** Where a club's page is gathered when nobody names a folder: this tool's own place, new each time (ignored by git). */
export const PAGE = club => here(`../build/${club}`)
// A club's own: its folder, its page, its rules, its light and pictures. None of it is ever in the other club's page, also when a
// script works out a name that would fit both (`light/${name}.json`)
const ownOf = club => new RegExp(`^(?:assets/(?:light/)?|play/)?${club}(?=[/.-])`)
/** What the page loads by names that it works out while it runs, and that has to be whole: `by` loads it (without that script there is
 *  no such part), `needs` says all its files, and `fits`, when they are all there, what is wrong with them. */
export const RULES = [
  { what: 'the light of the world', by: 'engine/built.js', needs: (_, club) => rays(club), fits: async (page, club) => [...only(page, `${LIGHT}/`, rays(club), 'no light of this world'), ...await olderLight(page, club)] },
  { what: 'the shop', by: 'panels/shop.js', needs: page => pics(page), fits: page => only(page, 'assets/things/pics/', pics(page), 'of nothing in things.json') },
]
/** The world as computers get it and as phones do: the name of its light, and how fine it is made (public/engine/built.js raise). */
const worlds = club => [[club, 1], [`${club}-small`, 0.5]], rays = club => worlds(club).flatMap(([name]) => [`${LIGHT}/${name}.json`, ...[1, 2, 3].map(n => `${LIGHT}/${name}-${n}.bin`)])
const only = (page, folder, known, what) => { const more = [...page.keys()].filter(f => f.startsWith(folder) && !known.includes(f)); return more.length ? [`${some(more)}: ${what}, and it would come along`] : [] }
const book = (page, name) => { try { return JSON.parse(readFileSync(page.get(name), 'utf8')) } catch { return null } }
const pics = page => Object.keys(book(page, 'assets/things/things.json')?.things ?? {}).filter(id => !GIFTS.includes(id)).map(id => `assets/things/pics/${id}.webp`)

/** The light that belongs to an older world: one of its parts has another number of points than there is light for, and then the page
 *  shows the world without any. The page's own script says how the world is: it makes it in plain node too. */
export async function olderLight(page, club) {
  if (!page.has(`${club}/build.js`)) return []
  let build; try { ({ build } = await import(pathToFileURL(page.get(`${club}/build.js`)).href)) } catch (e) { return [`${club}/build.js cannot make the world, so nobody can tell whether the light is as new as it is: ${e.message}`] }
  return worlds(club).flatMap(([name, fine]) => {
    const info = book(page, `${LIGHT}/${name}.json`); if (!info?.packed) return [`${LIGHT}/${name}.json: the light is as the bake made it, and the page reads the small one. Run web/clubs/tools/small-light.mjs`]
    const lit = new Map(info.sets.filter(s => s.name !== 'air').map(s => [s.name, s.of ?? s.count])) /* of: so many it had before a phone's thin lists left some out (padel-thin.mjs) */, is = new Map(Object.entries(build({ fine }).sets).map(([n, { pos }]) => [n, pos.length / 3]))
    const old = [...new Set([...is.keys(), ...lit.keys()])].filter(n => is.get(n) !== lit.get(n)); return old.length ? [`${LIGHT}/${name}.json: the light of "${old.join('", "')}" is not as new as the world, so the page would show the world without any. Bake it again`] : []
  })
}

/** All files under `dir`: name → where it is. A link counts as what it leads to, and one that leads nowhere is told. What the Finder
 *  leaves behind is no file of anybody. */
const under = (dir, wrong, folder = '', all = new Map()) => {
  for (const n of readdirSync(join(dir, folder)).sort()) {
    const name = folder ? `${folder}/${n}` : n, at = join(dir, name); let is; if (n === '.DS_Store') continue
    try { is = statSync(at) } catch { wrong.push(`${name}: a link that leads nowhere`); continue }
    if (is.isDirectory()) under(dir, wrong, name, all); else all.set(name, at)
  }
  return all
}
const lay = (files, dir) => { for (const [name, from] of files) { const to = join(dir, name); mkdirSync(dirname(to), { recursive: true }); copyFileSync(from, to, constants.COPYFILE_FICLONE) } }
const served = name => !!worldType(/(?:^|\/)LICENSE$/.test(name) ? `${name}.txt` : name), licence = name => name.replace(/((?:^|\/)LICENSE)$/, '$1.txt')

/** Gathers the page of `club` into `out`: a new or empty folder, or this tool's own place, which is made new. Throws the packer's
 *  Stopped. (`own`, `shared`: other copies of the two folders, for the tests.) */
export async function gather({ club, out = PAGE(club), page, more = {}, own = OWN, shared = SHARED } = {}) {
  if (!CLUBS.includes(club)) throw new Stopped([`which club? ${CLUBS.join(' or ')}`]); out = resolve(out)
  for (const dir of [own, shared, ...Object.values(more)]) if (!existsSync(dir)) throw new Stopped([`there is no folder ${dir}`])
  if (out !== PAGE(club) && existsSync(out) && readdirSync(out).length) throw new Stopped([`${out} has files: it stays as it is, name a new folder`])
  const wrong = [], left = [], other = CLUBS.find(c => c !== club), pages = CLUBS.map(c => `${c}.html`), mine = under(own, wrong), read_ = c => { const at = join(own, `${c}.html`); if (!existsSync(at)) throw new Stopped([`there is no ${at}`]); return readFileSync(at) }
  // web/public's own page and its light belong to its rooms, never to a club's world
  const both = new Map([...under(shared, wrong)].filter(([n]) => n !== 'index.html' && !n.startsWith(`${LIGHT}/`)))
  for (const [name, at] of mine) if (served(name)) both.set(name, at); else if (!pages.includes(name)) wrong.push(`${name}: no office serves a file of this type`)
  for (const [folder, dir] of Object.entries(more)) for (const [name, at] of under(dir, wrong)) if (served(name)) both.set(`${folder}/${name}`, at)

  const part = `${out}.part`; rmSync(part, { recursive: true, force: true })
  // what a page takes of all that there is: everything in one folder, only to look at it
  const sees = (c, html) => { const dir = join(part, 'all'); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); const no = ownOf(CLUBS.find(x => x !== c)); lay([...both].filter(([n]) => !no.test(n)), dir); writeFileSync(join(dir, 'index.html'), html); return look(dir) }
  try {
    const html = page ?? read_(club), found = sees(club, html), at = join(part, 'page'); lay(found.files, at); mkdirSync(at, { recursive: true }); writeFileSync(join(at, 'index.html'), html)
    const got = look(at), files = under(at, wrong); wrong.push(...got.wrong)
    // what stays out of the clubs' own folder: the other club's, what this page has no use for, and what nobody loads. (A script that is
    // not found may load anything: then nobody knows)
    if (!got.wrong.length) {
      const rest = [...mine.keys()].filter(n => !pages.includes(n) && served(n) && !files.has(licence(n))), theirs = ownOf(other), odd = rest.filter(n => !theirs.test(n)); left.push(...rest.filter(n => theirs.test(n)).map(n => [n, `the ${other} club's`]))
      if (odd.length) { const by = [[page === undefined ? '' : `only the ${club} club's own page loads it`, page === undefined ? null : club], [`only the ${other} club's page loads it`, other]].filter(([, c]) => c).map(([why, c]) => [why, new Set(sees(c, read_(c)).files.keys())]); for (const n of odd) { const who = by.find(([, set]) => set.has(licence(n))); if (who) left.push([n, who[0]]); else wrong.push(`${n}: neither club's page loads it. What is for tools or tests has its place in web/clubs/tools or web/clubs/test (and a name that a script works out needs its folder: \`skin/\${name}.webp\`)`) } }
      for (const [folder, dir] of Object.entries(more)) for (const n of under(dir, []).keys()) if (!files.has(`${folder}/${licence(n)}`)) left.push([`${folder}/${n}`, 'this page does not load it'])
    }
    for (const f of [...got.now, ...got.later]) if (mine.has(f)) for (const { name } of names(read(readFileSync(files.get(f), 'utf8')))) if (name.includes('\0') && !leadsTo(name, files)) wrong.push(`${f} works out names like '${name.replaceAll('\0', '*')}', and there is no such file`)
    for (const rule of RULES) if (files.has(rule.by)) { const gone = rule.needs(files, club).filter(f => !files.has(f)); if (gone.length) wrong.push(`${rule.what} (${rule.by}) needs ${some(gone)}, which ${gone.length > 1 ? 'are' : 'is'} not there`); else wrong.push(...await rule.fits(files, club)) }
    if (wrong.length) throw new Stopped([...new Set(wrong)])
    rmSync(out, { recursive: true, force: true }); renameSync(at, out); return { out, files: [...files.keys()].sort(), left: left.sort(([a], [b]) => a < b ? -1 : 1) }
  } finally { rmSync(part, { recursive: true, force: true }) }
}
/** Whether a worked-out name (a hole in it may be anything) leads to a file, as the packer reads it: the end of a file's path. */
const leadsTo = (name, files) => { const re = new RegExp(`(?:^|/)${name.replace(/^(?:\.{0,2}\/)+/, '').split('\0').map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`); return [...files.keys()].some(f => re.test(f)) }
const some = list => list.length > 6 ? `${list.slice(0, 5).join(', ')} and ${list.length - 5} more` : list.join(', ')
/** What the tools say when they stopped: the packer's words, for a page that was not even gathered. */
export const says = e => e instanceof Stopped ? e.message.replace(/^The page cannot be packed/, 'The page cannot be gathered') : e

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  let v, club; try { const a = parseArgs({ allowPositionals: true, options: { out: { type: 'string' } } }); v = a.values;[club] = a.positionals; if (a.positionals.length !== 1 || !CLUBS.includes(club)) throw Error(`which club? ${CLUBS.join(' or ')}`) } catch (e) { console.error(`${e.message}\nusage: node web/clubs/tools/gather.mjs <${CLUBS.join(' | ')}> [--out <new folder>]`); process.exit(2) }
  try { const { out, files, left } = await gather({ club, ...(v.out && { out: v.out }) }); for (const [name, why] of left.filter(([, why]) => !/club's$/.test(why))) console.log(`left out: ${name} (${why})`); console.log(`gathered ${files.length} files in ${out}`) }
  catch (e) { console.error(says(e)); process.exit(1) }
}
