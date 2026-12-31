// SPDX-License-Identifier: Apache-2.0
// Packs the page (web/public) into one folder, ready for an office to serve it at /world:
//   node web/tools/pack.mjs [--from web/public] [--out web/build]
// Plain node, no packages. In the folder, as server/src/world-page.ts and the upload to the hosted offices read it:
//   index.html      the page, and in it one <link rel="modulepreload"> for each script that it loads at once: a browser finds the
//                   scripts one import after the other, and with these lines it asks for all of them together. What the page
//                   loads only in one case (which of its two looks the office has) is named in index.html by an empty
//                   <template data-loads="./house/main.js">: the lines for that script and all that it imports go into it, and a
//                   small script of the page takes out the one that it needs
//   build-id        16 of 0-9 and a-f and a newline, from all names and contents: the same page has the same id
//   manifest.json   { id, html, scripts, styles }: the page, and the hashes of its inline blocks
//   _files.json     the names of all that is served, sorted
//   the files       each as it is, and beside it <name>.br and <name>.gz where that saves at least 5 %. Only the scripts of others
//                   (vendor/) come without their comments: more than half of three.js is comments (lean() below)
//
// public/ is the page and nothing else. The packer follows what loads what, from index.html on, and stops before it writes
// anything, with all the reasons at once, when it finds
//   - something that the page names and that is not there: an import, a style, a picture, the worked out light
//   - rooms that were changed after their light was worked out
//   - a file that nothing in the page names: what is for tools or tests has its place in web/tools or web/test
//   - a link, a file that no office serves (server/src/page-files.ts: its type, its name, its depth) or one over 40 MB
//   - an address of this computer in a script (its comments may have one, and the signs of SIGNS), in a style or in the page
//   - what the office's policy blocks: styles and handlers written in HTML, eval, anything from another site
//   - a worker that imports by a name of the import map ('three'): only the page has that map
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, posix, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs, promisify } from 'node:util'
import { brotliCompress, constants, gzip } from 'node:zlib'
import { ID_FILE, WORLD_FOLDERS, WORLD_LIST, WORLD_MANIFEST, WORLD_PART, WORLD_TYPES, worldHashes, worldType } from '../../server/src/page-files.ts'

const WEB = fileURLToPath(new URL('..', import.meta.url)), MOST = 40e6, OWN = [ID_FILE, WORLD_MANIFEST, WORLD_LIST]
// Files of public/ that the page does not load, known and never packed. (They would better lie elsewhere: then their line goes.)
export const ASIDE = {
  'vendor/three/package.json': 'tells node what three.js is, for tools and tests',
}
/** The packing stopped: `reasons` says why, each in one line. */
export class Stopped extends Error { constructor(reasons) { super(`The page cannot be packed:\n${reasons.map(r => `  ${r}`).join('\n')}`); this.reasons = reasons } }

// ---- reading a script
// A light reader, not a parser: a script's comments ([from, to]), and its words, signs and texts ('…', "…", `…`) in their order. A
// text's `v` is a list of strings and holes ({ from, to }: which parts stand in a ${…}). Whether a / begins a regular expression or
// divides, it knows from what stands before it. `whole`: everything came out even; if not, nobody relies on its comments.
const EXPECTS = new Set('return typeof instanceof in of new delete void throw case do else yield await default extends'.split(' ')), PAIR = { '(': ')', '[': ']', '{': '}' }
const SPACE = /\s+/y, COMMENT = /\/\/[^\n\r\u2028\u2029]*|\/\*[\s\S]*?\*\//y, REGEX = /\/(?:[^/\\[\n\r]|\\[^\n\r]|\[(?:[^\]\\\n\r]|\\[^\n\r])*\])+\/[a-z]*/y, QUOTED = /'(?:[^'\\\n\r]|\\(?:\r\n|[\s\S]))*'|"(?:[^"\\\n\r]|\\(?:\r\n|[\s\S]))*"/y
const NUMBER = /0[xob][\da-f_]+n?|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:e[+-]?\d+)?n?/iy, WORD = /[\w$#@\\\u0080-\uffff]+/y, SIGN = /=>|\+\+|--|\?\.(?!\d)|[\s\S]/y
export function read(src) {
  const comments = [], blanks = [], parts = [], open = []; let i = 0, free = true, whole = true // free: a / here begins a regular expression
  const take = re => { re.lastIndex = i; const m = re.exec(src); if (m) i += m[0].length; return m?.[0] }, put = (k, v, at) => parts.push({ k, v, at })
  const template = () => {
    const me = { k: 'text', v: [], at: i++ }; let s = ''; parts.push(me)
    for (;;) {
      const c = src[i]; if (c === undefined) { whole = false; break }
      if (c === '`') { i++; break }
      if (c === '\\') { s += src[i + 1] ?? ''; i += 2; continue }
      if (c === '$' && src[i + 1] === '{') { i += 2; const from = parts.length; free = true; if (!run(true)) whole = false; me.v.push(s, { from, to: parts.length }); s = ''; continue }
      s += c; i++
    }
    me.v.push(s); free = false
  }
  // to the end of the script, or of the hole that it is in
  const run = hole => {
    const deep = open.length
    while (i < src.length) {
      const at = i, c = src[i]; if (take(SPACE)) { blanks.push([at, i]); continue }
      if (c === '/') { if (take(COMMENT)) { comments.push([at, i]); continue } if (src[i + 1] === '*') whole = false; if (free && take(REGEX)) { put('rest', '', at); free = false; continue } }
      if (c === '`') { template(); continue }
      if (c === "'" || c === '"') { const q = take(QUOTED); if (q) put('text', [q.slice(1, -1).replace(/\\([\s\S])/g, '$1')], at); else { whole = false; i++ } free = false; continue }
      if (/\d/.test(c) || (c === '.' && /\d/.test(src[i + 1] ?? ''))) { put('rest', take(NUMBER), at); free = false; continue }
      const last = parts.at(-1), word = take(WORD); if (word) { put('word', word, at); free = EXPECTS.has(word) && last?.v !== '.' && last?.v !== '?.'; continue }
      const sign = take(SIGN)
      if (sign === '}' && hole && open.length === deep) return true
      put('sign', sign, at); if (sign === '++' || sign === '--') continue; free = true
      if (sign === '(') open.push({ sign, free: last?.k === 'word' && /^(?:if|while|for|with)$/.test(last.v) && parts.at(-3)?.v !== '.' })
      else if (sign === '[') open.push({ sign, free: false })
      // after a block a regular expression may begin; after an object / divides
      else if (sign === '{') open.push({ sign, free: !last || (last.k === 'sign' ? /^(?:[;{})]|=>)$/.test(last.v) : last.k === 'word' && (!EXPECTS.has(last.v) || last.v === 'do' || last.v === 'else')) })
      else if (sign === ')' || sign === ']' || sign === '}') { const o = open.length > deep ? open.pop() : null; if (!o || PAIR[o.sign] !== sign) whole = false; free = o?.free ?? false }
    }
    return !hole
  }
  run(false); return { src, comments, blanks, parts, whole: whole && !open.length }
}
/** A script without its comments, and with one blank or one new line where there were more: the same program. A new line stays a new
 *  line (it can end a statement), also when it stood in a comment. The licence in a comment stays. A script that does not come out even
 *  stays as it is. */
export function lean(src) {
  const s = read(src); if (!s.whole) return src; let out = '', at = 0
  const gaps = [...s.comments.map(([a, b]) => [a, b, true]), ...s.blanks].sort((a, b) => a[0] - b[0])
  for (let n = 0; n < gaps.length;) {
    let [from, to] = gaps[n], keep = ''; const first = from
    for (; n < gaps.length && gaps[n][0] === from; n++) { const [a, b, says] = gaps[n]; if (says && /@license|@preserve|SPDX|^\/\*!/.test(src.slice(a, b))) keep += src.slice(a, b) + '\n'; from = to = b }
    out += src.slice(at, first) + (keep || (/[\n\r\u2028\u2029]/.test(src.slice(first, to)) ? '\n' : ' ')); at = to
  }
  return out + src.slice(at)
}
const plain = p => p?.k === 'text' && p.v.length === 1 ? p.v[0] : null, member = p => p?.k === 'sign' && (p.v === '.' || p.v === '?.')
/** What a script imports: `now` at its top, `later` by import('…'), and `odd`: where it imports a name that it works out. */
export function imports({ parts }) {
  const now = [], later = [], odd = []
  // import a, { b as c } from 'x'   export * as d from 'x'   export { e } from 'x'
  const from = n => { while (parts[n] && (parts[n].k === 'word' || (parts[n].k === 'sign' && /^[{},*]$/.test(parts[n].v)))) n++; return parts[n - 1]?.v === 'from' ? plain(parts[n]) : null }
  parts.forEach((p, n) => {
    if (p.k !== 'word' || (p.v !== 'import' && p.v !== 'export') || member(parts[n - 1])) return; const next = parts[n + 1]
    if (p.v === 'export') { if (next?.v === '*' || next?.v === '{') { const x = from(n + 1); if (x !== null) now.push(x) } return }
    if (next?.v === '(') { const x = plain(parts[n + 2]); if (x !== null && /^[),]$/.test(parts[n + 3]?.v)) later.push(x); else odd.push(p.at); return }
    const x = plain(next) ?? from(n + 1); if (x !== null) now.push(x)
  })
  return { now, later, odd }
}
const ANY = '\0', FILE = new RegExp(`(?:${Object.keys(WORLD_TYPES).map(e => `\\${e}`).join('|')})$`), LOADS = new Set(['json', 'bytes', 'pack', 'picture', 'fetch', 'URL'])
/** The files that a script names in its texts. `light/office-${phone ? 'phone' : 'near'}.bin` names two; what else stands in a ${…}
 *  may be anything (ANY), but `${a}${b}.json` names nothing: it would be every file of the page. `loads`: one of the page's
 *  loaders gets it as it is, so the file must be there. (An address from the top, '/packs/…', is the office's and no file of the page.) */
export function names({ parts }) {
  const choice = h => { const p = parts.slice(h.from, h.to), [q, a, or, b] = p.slice(-4); return p.length > 4 && q?.v === '?' && or?.v === ':' && plain(a) !== null && plain(b) !== null && p.filter(x => x.k === 'sign' && x.v === '?').length === 1 ? [plain(a), plain(b)] : [ANY] }
  return parts.flatMap((p, n) => p.k !== 'text' ? [] : p.v.reduce((all, v) => { const ways = typeof v === 'string' ? [v] : choice(v); return all.flatMap(a => ways.map(w => a + w)) }, [''])
    .filter(name => FILE.test(name) && /[a-z0-9]/i.test(name.replace(FILE, '')) && !/^[a-z][a-z0-9+.-]*:|^\/|[\s"'<>()]/i.test(name)).map(name => ({ name, loads: parts[n - 1]?.v === '(' && LOADS.has(parts[n - 2]?.v) && !name.includes(ANY) })))
}

/** The folders that a script names: new URL('../assets/light/', import.meta.url). The files it loads from there have bare names. */
export const folders = ({ parts }) => parts.flatMap(p => /^\.{1,2}\/(?:[\w.-]+\/)+$/.test(plain(p) ?? '') ? [plain(p)] : [])
/** The scripts that a script starts as workers: new Worker(new URL('./x.js', import.meta.url)) or new Worker('./x.js'). */
export const workers = ({ parts }) => parts.flatMap((p, n) => p.k !== 'word' || !/^(?:Shared)?Worker$/.test(p.v) || parts[n - 1]?.v !== 'new' || parts[n + 1]?.v !== '(' ? [] : plain(parts[n + 2]) ?? (parts[n + 3]?.v === 'URL' ? plain(parts[n + 5]) : null) ?? [])

// ---- reading the page
const lines = (src, at) => src.slice(0, at).split('\n').length, mb = n => `${(n / 1e6).toFixed(n < 1e5 ? 3 : 2)} MB`
// (what is made by others travels with its licence, also when nothing names it: three.js's LICENSE, LICENSE-earcut.txt of what is in it, a font's OFL)
const LICENCE = /(?:^|\/)(?:LICENSE(?:-[\w.-]+)?|(?:[\w.-]+-)?OFL)\.txt$/
// words on a sign in the house (a cabin door that says localhost), not an address: only these, only in these files, and with nothing around them that makes an address of them
const SIGNS = { 'home/plan.js': ['127.0.0.1'], 'house/hall/film.js': ['localhost'], 'house/hall/pool.js': ['localhost', '0.0.0.0'] }
const LIGHT = /^(?:assets\/)?light\//, IMPORT_MAP = /type\s*=\s*["']?importmap/i, HERE = /(?<![\w.-])(?:localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1?\])(?![\w-])/gi
/** All files under `dir`; `odd`: neither a file nor a folder (a link). What the Finder leaves behind is no file of anybody. */
const under = (dir, folder = '') => readdirSync(join(dir, folder), { withFileTypes: true }).flatMap(e => { const path = folder ? `${folder}/${e.name}` : e.name; return e.name === '.DS_Store' ? [] : e.isDirectory() ? under(dir, path) : [{ path, odd: !e.isFile() }] })
const whyNot = path => { const all = path.split('/'); return all.length > WORLD_FOLDERS + 1 ? `it lies deeper than ${WORLD_FOLDERS} folders` : !all.every(p => WORLD_PART.test(p)) ? 'a name has only letters, digits and . _ - and does not begin with a dot' : `the types are ${Object.keys(WORLD_TYPES).join(' ')}` }

/** The page in `dir`: { html: as it is served, files: its names → where they are here, now and later: its scripts, cases: a script that
 *  is loaded only in one case → { scripts: all that it loads at once, files: what these scripts name }, aside: what stays out and why,
 *  light: the light's files that are missing, wrong: why it cannot be packed }. */
export function look(dir, { most = MOST } = {}) {
  const wrong = [], files = new Map(), aside = [], light = [], all = under(dir)
  for (const { path, odd } of all) {
    const name = /(?:^|\/)LICENSE$/.test(path) ? `${path}.txt` : path // a licence is for people to read: with a type that an office serves
    if (odd) wrong.push(`${path}: a link; the page has only files and folders`)
    else if (path === 'index.html') continue
    else if (OWN.includes(path) || files.has(name)) wrong.push(`${path}: the packer writes a file of this name itself`)
    else if (!worldType(name)) wrong.push(`${path}: no office serves it: ${whyNot(name)}`)
    else { const { size } = lstatSync(join(dir, path)); if (size > most) wrong.push(`${path}: ${mb(size)}; the most is ${mb(most)}`); files.set(name, join(dir, path)) }
  }
  const none = { html: Buffer.alloc(0), files, now: new Set(), later: new Set(), cases: new Map(), aside, light, wrong }
  if (!all.some(f => f.path === 'index.html' && !f.odd)) { wrong.push(`there is no index.html in ${dir}`); return none }
  const html = readFileSync(join(dir, 'index.html')), text = p => readFileSync(files.get(p), 'utf8'), used = new Set([...files.keys()].filter(f => LICENCE.test(f))), scripts = new Map()

  // a name that must lead to a file: where to, or null (and the reason is told). `lost`: a script or a style is not found, so nobody
  // can tell what else the page would load
  let lost = false
  const reach = (by, name, how, to) => {
    if (to?.startsWith('../') || name.startsWith('/')) wrong.push(`${by} ${how} '${name}', which leads out of the page's folder`)
    else if (!files.has(to)) { const other = [...files.keys()].find(f => f.toLowerCase() === to.toLowerCase()); wrong.push(`${by} ${how} '${name}', which is not there${other ? ` (there is ${other}: each letter counts)` : ''}`) } else return to
    lost ||= how === 'imports' || /\.(?:js|css)$/.test(to); return null
  }
  // which file names which other one, apart from the imports
  const tied = new Map(), tie = (by, f) => { (tied.get(by) ?? tied.set(by, new Set()).get(by)).add(f); return f }
  const beside = (by, name) => posix.normalize(posix.join(posix.dirname(by), name)), away = a => /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(a)
  // an address in HTML or CSS
  const address = (by, a) => {
    a = a.trim(); if (!a || a[0] === '#' || /^(?:data|blob):/i.test(a)) return
    if (away(a) || /^[a-z][a-z0-9+.-]*:/i.test(a)) return void wrong.push(`${by} takes ${a.slice(0, 80)} from elsewhere: the office's policy lets the page load only its own files`)
    a = a.replace(/[?#].*$/, ''); const to = reach(by, a, 'names', beside(by, a)); if (to) use(tie(by, to))
  }
  const css = (by, src) => { src = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')); for (const m of src.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"']*))\s*\)|@import\s+(?:"([^"]*)"|'([^']*)')/gi)) address(by, m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5]); here(by, src) }
  const here = (by, src, comments = []) => { for (const m of src.matchAll(HERE)) if (!comments.some(([a, b]) => m.index >= a && m.index < b) && !(SIGNS[by]?.includes(m[0]) && /[\s'"]$/.test(src.slice(0, m.index)) && /^['"]/.test(src.slice(m.index + m[0].length)))) wrong.push(`${by}:${lines(src, m.index)} has ${m[0]}, an address of this computer`) }
  const named = (by, { name, loads }, near = []) => {
    // a name that begins with a dot stands beside the script, if there is such a file; else it is the end of a path
    const to = name[0] === '.' && beside(by, name); if (to && files.has(to)) return to.endsWith('.js') ? visit(to, later) : use(tie(by, to))
    const bare = name.replace(/^(?:\.{0,2}\/)+/, ''), re = new RegExp(`(?:^|/)${bare.split(ANY).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`), found = [...files.keys()].filter(f => re.test(f))
    for (const f of found) if (f.endsWith('.js')) visit(f, later); else use(tie(by, f))
    if (found.length) return
    // (the light is told apart by its folder, however the script loads it: a tool makes it, so its absence has words of its own)
    const lit = [bare, ...near.map(f => f + bare)].find(f => LIGHT.test(f)); if (lit) light.push(lit.replace(/^assets\//, '').replaceAll(ANY, '*')); else if (loads) wrong.push(`${by} loads '${name}', which is not there`)
  }
  // every file that the page uses, once
  const use = f => {
    if (used.has(f)) return; used.add(f)
    if (f.endsWith('.css')) css(f, text(f)); else if (/\.(?:json|svg|txt)$/.test(f)) { const src = text(f); here(f, src); if (f.endsWith('.json')) for (const m of src.matchAll(/"([^"\\\s]+)"/g)) if (FILE.test(m[1]) && !away(m[1])) told(f, m[1]) }
  }
  // a file that a file of data names: beside it, or the end of a path. The light's index (light/rooms.json) names every .bin of the
  // light, so one that is not there is missing
  const told = (by, name) => {
    const to = beside(by, name); if (files.has(to) && !to.endsWith('.js')) use(tie(by, to)); else if (LIGHT.test(by) && /\.bin$/.test(name)) light.push(to.replace(/^assets\//, '')); else named(by, { name })
  }

  // the page itself
  const page = html.toString('utf8').replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ' ')), blocks = [...page.matchAll(/<(script|style)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi)], first = [], cases = new Map(), map = {}
  for (const [, tag, inside] of page.replace(/(<(script|style)\b[^>]*>)[\s\S]*?<\/\2\s*>/gi, '$1').matchAll(/<([a-z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi)) {
    if (/^(?:i?frame|object|embed|base)$/i.test(tag)) wrong.push(`index.html has <${tag}>, which the office's policy blocks`)
    for (const [, name, a, b, c] of inside.matchAll(/([a-z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)) {
      const v = a ?? b ?? c, n = name.toLowerCase()
      if (n === 'style' || /^on/.test(n)) wrong.push(`index.html: <${tag} ${n}="…"> is blocked by the office's policy: ${n === 'style' ? 'give it a class' : 'a script listens for it'}`)
      else if (n === 'src' && /^script$/i.test(tag)) { if (away(v)) address('index.html', v); else { const to = reach('index.html', v, 'names', beside('index.html', v)); if (to) first.push(to) } }
      else if (n === 'data-loads') { const to = reach('index.html', v, 'names', beside('index.html', v)); if (to) cases.set(to, { name: v, scripts: new Set(), files: new Set() }) }
      else if (n === 'src' || n === 'poster' || (n === 'href' && /^(?:link|use|image)$/i.test(tag))) address('index.html', v)
      else if (n === 'srcset') for (const one of v.split(',')) address('index.html', one.trim().split(/\s+/)[0])
    }
  }
  for (const [, tag, attrs, src] of blocks) if (/^script$/i.test(tag) && IMPORT_MAP.test(attrs)) try { Object.assign(map, JSON.parse(src).imports) } catch (e) { wrong.push(`index.html: its import map cannot be read (${e.message})`); return none }
  // where an import leads to: beside the script, or by the import map (its longest name wins)
  const lead = (by, name) => {
    if (/^\.{0,2}\//.test(name)) return reach(by, name, 'imports', beside(by, name)); const key = Object.hasOwn(map, name) ? name : Object.keys(map).filter(k => k.endsWith('/') && name.startsWith(k)).sort((a, b) => b.length - a.length)[0]
    if (key === undefined) { wrong.push(`${by} imports '${name}', which the import map of index.html does not have`); lost = true; return null }
    const to = map[key] + name.slice(key.length); if (away(to)) { address('index.html', to); return null } return reach(by, name, 'imports', posix.normalize(to))
  }
  const now = new Set(), later = new Set(), wait = []
  const script = (by, src, set) => {
    const s = read(src), { now: top, later: dynamic, odd } = imports(s); scripts.set(by, s)
    for (const name of top) { const to = lead(by, name); if (to) visit(to, set) } for (const name of dynamic) { const to = lead(by, name); if (to) wait.push(to) }
    for (const at of odd) wrong.push(`${by}:${lines(src, at)} imports a script whose name it works out: nobody can tell which file that is`)
    const near = folders(s).map(f => beside(by, f)); for (const n of names(s)) named(by, n, near); here(by, src, s.whole ? s.comments : []); blocked(by, s, wrong)
  }
  const visit = (f, set) => { if (now.has(f)) return; if (later.has(f)) { if (set === later) return; later.delete(f) } else used.add(f); const old = scripts.has(f); set.add(f); if (!old) script(f, text(f), set); else for (const name of imports(scripts.get(f)).now) { const to = lead(f, name); if (to) visit(to, set) } }
  for (const [, tag, attrs, src] of blocks) if (/^style$/i.test(tag)) css('index.html', src); else if (!/\ssrc\s*=/i.test(attrs) && !IMPORT_MAP.test(attrs)) script('index.html', src, now)
  for (const f of first) visit(f, now); while (wait.length) visit(wait.shift(), later)
  // what is loaded only in one case: that script and all that it imports, but for what the page loads in any case; and the files that they name
  for (const [f, c] of cases) {
    if (!later.has(f)) { wrong.push(`index.html: a <template> has data-loads="${c.name}", ${now.has(f) ? 'which the page loads in any case' : 'which no script of the page imports'}`); continue }
    const all = new Set([f]); for (const g of all) for (const name of imports(scripts.get(g)).now) { const to = lead(g, name); if (to) all.add(to) }
    for (const g of [...now, ...all]) for (const to of tied.get(g) ?? []) c.files.add(to); for (const g of c.files) for (const to of tied.get(g) ?? []) c.files.add(to); for (const g of all) if (!now.has(g)) c.scripts.add(g)
  }
  // a worker, and all that it imports, comes without the import map
  for (const [by, s] of [...scripts]) for (const name of workers(s)) {
    const start = beside(by, name), seen = new Set([start]); if (!scripts.has(start)) continue
    for (const f of seen) { const i = imports(scripts.get(f)); for (const name of [...i.now, ...i.later]) if (/^\.{0,2}\//.test(name)) { const to = beside(f, name); if (scripts.has(to)) seen.add(to) } else wrong.push(`${f} imports '${name}'${f === start ? '' : `, and the worker ${start} loads it`}: a worker has no import map, so it needs the path of the file`) }
  }
  here('index.html', page.replace(/(<(script|style)\b[^>]*>)([\s\S]*?)(?=<\/\2\s*>)/gi, (m, tag) => tag + m.slice(tag.length).replace(/[^\n]/g, ' ')))

  // what nothing names. A part that is not in the page yet is told once, by the file at its top, not by each file that this one loads
  const spare = new Set([...files.keys()].filter(f => !used.has(f))), said = new Set()
  for (const f of spare) if (Object.hasOwn(ASIDE, f)) { aside.push([f, ASIDE[f]]); said.add(f) }
  const leads = f => { const s = f.endsWith('.js') ? read(text(f)) : null, i = s && imports(s); return (s ? [...i.now, ...i.later, ...names(s).map(n => n.name)] : f.endsWith('.json') ? [...text(f).matchAll(/"([^"\\\s]+)"/g)].map(m => m[1]) : []).map(n => beside(f, n)).filter(to => to !== f && spare.has(to)) }
  const below = new Set([...spare].filter(f => !said.has(f)).flatMap(leads))
  for (const f of [...[...spare].filter(f => !below.has(f)), ...spare]) if (!said.has(f)) {
    const part = new Set([f]); for (const g of part) { said.add(g); for (const to of leads(g)) if (!said.has(to)) part.add(to) }
    if (!lost) wrong.push(`${f}: nothing in the page names it${part.size > 1 ? `, and only it leads to ${[...part].slice(1).sort().join(', ')}` : ''}. What is for tools or tests has its place in web/tools or web/test (and a name that a script works out needs its folder: \`skin/\${name}.webp\`)`)
  }
  for (const f of spare) files.delete(f)

  // the page as it is served: it names all scripts that it loads at once, after its import map and before its first script. three.js
  // is the biggest and comes first. Low: they fill the line for a while, and the styles and the first picture are to go before them
  // (measured: without it the first picture comes up to a second later)
  const own = html.toString('utf8'), isMap = b => /^script$/i.test(b[1]) && IMPORT_MAP.test(b[2]), after = Math.max(-1, ...blocks.filter(isMap).map(b => b.index)), at = blocks.find(b => /^script$/i.test(b[1]) && !isMap(b) && b.index > after)?.index
  const links = set => [...set].sort((a, b) => /^vendor\/three\/build\//.test(b) - /^vendor\/three\/build\//.test(a)).map(f => `<link rel="modulepreload" fetchpriority="low" href="./${f}">\n`).join('')
  const filled = s => s.replace(/(<template\b[^>]*\sdata-loads="([^"]*)"[^>]*>)(<\/template>)/g, (all, a, v, b) => `${a}\n${links(cases.get(beside('index.html', v))?.scripts ?? [])}${b}`)
  return { html: at === undefined ? html : Buffer.from(filled(own.slice(0, at)) + links(now) + own.slice(at)), files, now, later, cases, aside, light: [...new Set(light)], wrong: [...new Set(wrong)] }
}
// what the office's policy blocks in a script (server/src/page-files.ts worldCsp). A geometry's setAttribute('one', …) is no handler.
const ATTRIBUTE = /^(?:style|srcdoc|on(?:abort|blur|change|click|dblclick|drag\w*|drop|ended|error|focus\w*|input|key\w+|load\w*|message|mouse\w+|pause|play\w*|pointer\w+|resize|scroll|submit|toggle|touch\w+|wheel))$/i
function blocked(by, { src, parts }, wrong) {
  const no = (p, what) => wrong.push(`${by}:${lines(src, p.at)} ${what}: the office's policy blocks it`)
  parts.forEach((p, n) => {
    const before = parts[n - 1], next = parts[n + 1]
    if (p.k === 'word' && !member(before) && next?.v === '(' && (p.v === 'eval' || (p.v === 'Function' && before?.v !== 'function'))) no(p, `makes a script of a text (${p.v})`)
    if (p.k !== 'text') return; const says = p.v.map(v => typeof v === 'string' ? v : ANY).join(''), html = /<[a-z][\w-]*\s(?:[^<>]*\s)?(style|on[a-z]+)\s*=/i.exec(says)
    if (html) no(p, `writes ${html[1]}="…" in HTML`)
    if (/^\s*javascript:/i.test(says)) no(p, 'has a javascript: address')
    if (before?.v === '(' && ((parts[n - 2]?.v === 'setAttribute' && ATTRIBUTE.test(says)) || (parts[n - 2]?.v === 'createElement' && /^(?:style|iframe|object|embed|base)$/i.test(says)))) no(p, `${parts[n - 2].v}('${says}')`)
  })
}

// ---- packing
const brotli = promisify(brotliCompress), zip = promisify(gzip), TEXT = /\.(?:js|css|json|svg|txt)$/, sha = b => createHash('sha256').update(b).digest('hex')
// (the light is packed once and loaded by everybody: it gets the best, too)
const press = (name, data) => Promise.all([brotli(data, { params: { [constants.BROTLI_PARAM_QUALITY]: TEXT.test(name) || LIGHT.test(name) ? 11 : 9, [constants.BROTLI_PARAM_MODE]: TEXT.test(name) ? constants.BROTLI_MODE_TEXT : constants.BROTLI_MODE_GENERIC, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: data.length } }), zip(data, { level: 9 })])
/** The rooms that were changed after their light was worked out: one of their shapes has another number of points than there is light
 *  for, so it is drawn without (office/shape.js). The page's own scripts say how the rooms are: they make them in plain node too. */
export async function olderLight(dir) {
  const rooms = join(dir, 'office/build.js'), book = join(dir, 'assets/light/rooms.json'); if (!existsSync(rooms) || !existsSync(book)) return []
  const { ORDER, make } = await import(pathToFileURL(rooms).href), { kinds } = JSON.parse(readFileSync(book, 'utf8'))
  const fits = (kind, what, level) => { const { S, G } = make(kind, level); return [[S, 1], [G, 2]].every(([{ pos }, sides]) => !pos.length || kinds[kind]?.[what]?.sets.find(l => l.level === level && l.sides === sides)?.count === pos.length / 3) }
  return ORDER.filter(kind => ![['near', 0], ['far', 1], ['far', 2], ['far', 3], ['phone', 4]].every(([what, level]) => fits(kind, what, level)))
}

/** Packs the page in `from` into `out` (a new or empty folder, or an earlier build of this packer, which it takes the place of).
 *  Gives { id, list, sizes: name → [as it is, as a browser gets it], page: what look() found }. Throws Stopped. */
export async function pack({ from = join(WEB, 'public'), out = join(WEB, 'build'), most = MOST } = {}) {
  from = resolve(from); out = resolve(out); if (!existsSync(from)) throw new Stopped([`there is no folder ${from}`])
  const page = look(realpathSync(from), { most }), wrong = [...page.wrong], inside = (a, b) => (b + sep).startsWith(a + sep)
  if (page.light.length) wrong.push(`the worked out light is not here: ${page.light.join(', ')}. The page does not open without it. web/tools/office-bake.sh makes it, in web/public/assets/light`)
  else try { const old = await olderLight(realpathSync(from)); if (old.length) wrong.push(`the worked out light of ${old.join(', ')} is older than the room: what was changed after it shows without light. Run web/tools/office-bake.sh`) }
  catch (e) { wrong.push(`office/build.js cannot make the rooms, so nobody can tell whether the light is as new as they are: ${e.message}`) }
  if (inside(from, out) || inside(out, from)) wrong.push(`${out} and ${from} lie in each other`)
  else if (existsSync(out) && readdirSync(out).length && !['index.html', ...OWN].every(n => existsSync(join(out, n)))) wrong.push(`${out} has files and is no packed page: it stays as it is, name another folder`)
  if (wrong.length) throw new Stopped(wrong)

  const part = `${out}.part`, sizes = new Map(), objects = [], sums = [`index.html ${sha(page.html)}`]; rmSync(part, { recursive: true, force: true })
  try {
    const put = (name, data) => { const at = join(part, name); mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, data) }, left = [...page.files].map(([name, at]) => [name, at, lstatSync(at).size]).sort((a, b) => b[2] - a[2])
    // the big ones first, a few at a time (node packs four at once)
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let one; (one = left.shift());) {
        const [name, at] = one, raw = readFileSync(at), data = /^vendor\/.*\.js$/.test(name) ? Buffer.from(lean(raw.toString('utf8'))) : raw, [br, gz] = await press(name, data), saves = b => b.length <= data.length * 0.95
        put(name, data); objects.push(name); if (saves(br)) { put(`${name}.br`, br); objects.push(`${name}.br`) } if (saves(gz)) { put(`${name}.gz`, gz); objects.push(`${name}.gz`) }
        sums.push(`${name} ${sha(data)}`); sizes.set(name, [data.length, saves(br) ? br.length : data.length])
      }
    }))
    // the id: the contents, and the names of all objects (an id never stands for another list)
    const list = objects.sort(), id = sha([...sums.sort(), ...list].join('\n')).slice(0, 16)
    put('index.html', page.html); put(WORLD_LIST, JSON.stringify(list)); put(WORLD_MANIFEST, JSON.stringify({ id, html: page.html.toString('utf8'), ...worldHashes(page.html) })); put(ID_FILE, `${id}\n`)
    rmSync(out, { recursive: true, force: true }); renameSync(part, out); return { id, out, list, sizes, page }
  } catch (e) { rmSync(part, { recursive: true, force: true }); throw e }
}

/** Does a phone load this surface, or does a computer? (engine/load.js, skin(): a phone takes skin/phone/<name> where there is one.)
 *  `all`: the names of all files. What is no surface is for both. */
export const surface = (f, phone, all) => !/\/skin\//.test(f) || (/\/skin\/phone\//.test(f) ? phone : !phone || !all.has(f.replace('/skin/', '/skin/phone/')))
/** What a first visit loads, on a computer and on a phone: all but the scripts for later, the pictures of the shop, the licences and what
 *  is for the other device: its light (light/near is for computers, light/phone for phones), its first picture and its surfaces. Most of
 *  near and phone comes after the page has opened. The page of an office has two looks (`cases`): each visit loads one of them, its scripts,
 *  the files that these name, and its first picture; of the house's near parts one side (they are for four kinds of floors), the biggest. */
const NOT = { desk: /\/light\/phone\/|first(?:-[a-z]+)*-tall/, phone: /\/light\/near\/|(?:^|\/)first(?:-(?!tall)[a-z]+)*\.webp$/ }, WAITS = { 'until it opens': /\/light\/(?:near|phone)\/|\/house\/near|\/faces\//, 'a first visit': /^$/ }
const FIRST = { 'house/main.js': /^first-house-day/, 'office/main.js': /^first(?:-tall)?\.webp$/ }
function visitsOf({ cases }) {
  const every = Object.keys(NOT).flatMap(on => Object.entries(WAITS).map(([when, wait]) => [on, when, (f, all) => !/\/pics\//.test(f) && !NOT[on].test(f) && !wait.test(f) && surface(f, on === 'phone', all)]))
  if (!cases?.size) return every.map(([on, when, loads]) => [`${when}, ${on}`, (f, later, all) => !later && loads(f, all)])
  return [...cases].flatMap(([root, { scripts, files }]) => every.map(([on, when, loads]) => [`${posix.dirname(root)}: ${when}, ${on}`, (f, later, all) => {
    if (f.endsWith('.js')) return !later || scripts.has(f); if (/^first/.test(f)) return !!FIRST[root]?.test(f) && loads(f, all); return (f.endsWith('.css') || files.has(f)) && !(root === 'house/main.js' && when === 'until it opens' && /\/skin\//.test(f)) && !/\/house\/near-side[013]/.test(f) && loads(f, all)
  }]))
}
/** What there is to load, by kinds, and what the `visits` load: [its name, whether it loads this file (its name, is it a script for
 *  later? and all files)] each. */
export function table({ sizes, page }, visits = visitsOf(page)) {
  const rows = new Map(), add = (k, v) => { const r = rows.get(k) ?? rows.set(k, [0, 0, 0]).get(k); r[0]++; r[1] += v[0]; r[2] += v[1] }, own = [page.html.length, page.html.length]
  const where = f => page.now.has(f) ? 'scripts, at once' : page.later.has(f) ? 'scripts, for later' : f.endsWith('.css') ? 'styles' : /^assets\/./.test(f) ? posix.dirname(f) : LICENCE.test(f) ? 'licences' : 'pictures of the page'
  for (const [f, v] of [...sizes].sort(([a], [b]) => (where(a) < where(b) ? -1 : 1))) add(where(f), v); add('all', own); for (const v of sizes.values()) add('all', v)
  for (const [what, loads] of visits) { add(what, own); for (const [f, v] of sizes) if (!LICENCE.test(f) && loads(f, page.later.has(f), sizes)) add(what, v) }
  return [['', 'files', 'as it is', 'with brotli'], ...[...rows].map(([k, [n, a, b]]) => [k, String(n), mb(a), mb(b)])].map(([k, ...v]) => k.padEnd(34) + v.map(x => x.padStart(13)).join('')).join('\n')
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  let v; try { v = parseArgs({ options: { from: { type: 'string' }, out: { type: 'string' } } }).values } catch (e) { console.error(`${e.message}\nusage: node web/tools/pack.mjs [--from web/public] [--out web/build]`); process.exit(2) }
  try {
    const made = await pack({ ...(v.from && { from: v.from }), ...(v.out && { out: v.out }) }); console.log(table(made)); for (const [f, why] of made.page.aside) console.log(`left out: ${f} (${why})`)
    console.log(`build ${made.id}, ${made.list.length} objects in ${made.out}`)
  } catch (e) { console.error(e instanceof Stopped ? e.message : e); process.exit(1) }
}
