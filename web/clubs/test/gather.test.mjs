// SPDX-License-Identifier: Apache-2.0
// The gatherer (tools/gather.mjs): two tiny made-up clubs in one folder over a shared one. Each club's page gets what it loads and nothing of
// the other's; all that it must refuse; a page that is made elsewhere, with a folder of its own ("Try it"); and the two real pages.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, posix } from 'node:path'
import { after, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { CLUBS, gather, says, Stopped } from '../tools/gather.mjs'
import { MOST, packClub, VISITS } from '../tools/pack.mjs'
import { look } from '../../tools/pack.mjs'

const TOOL = fileURLToPath(new URL('../tools/gather.mjs', import.meta.url)), PACKER = fileURLToPath(new URL('../tools/pack.mjs', import.meta.url))
const made = []; after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
const fresh = () => { const d = mkdtempSync(join(tmpdir(), 'clubs-gather-')); made.push(d); return d }
const under = (dir, at = '') => readdirSync(join(dir, at), { withFileTypes: true }).flatMap(e => e.isDirectory() ? under(dir, posix.join(at, e.name)) : [posix.join(at, e.name)]).sort()
const folder = files => { const dir = fresh(); for (const [name, data] of Object.entries(files)) if (data !== null) { mkdirSync(dirname(join(dir, name)), { recursive: true }); writeFileSync(join(dir, name), data) } return dir }
const why = async (...a) => { try { await gather(...a) } catch (e) { assert.ok(e instanceof Stopped, e.stack); return e.reasons } return [] }

const html = club => `<!doctype html>\n<meta charset="utf-8"><title>${club}</title>\n<link rel="stylesheet" href="./${club}/look.css">\n<script type="importmap">{ "imports": { "three": "./vendor/three/build/three.js" } }</script>\n<img src="assets/${club}-first.webp" alt=""><picture><source srcset="assets/${club}-first-tall.webp"></picture>\n<script type="module" src="./${club}.js"></script>\n`
const light = (club, parts) => Object.fromEntries([['', 1], ['-small', 0.5]].flatMap(([s, k]) => [[`assets/light/${club}${s}.json`, JSON.stringify({ packed: 3, sets: [...Object.entries(parts).map(([name, n]) => ({ name, count: n * k })), { name: 'air', count: 7 }] })], ...[1, 2, 3].map(n => [`assets/light/${club}${s}-${n}.bin`, `rays ${club}${s} ${n}`])]))
const world = (club, n) => ({
  [`${club}.html`]: html(club), [`${club}.js`]: `import { begin } from './start.js'\nimport { run } from './${club}/main.js'\nbegin(run)\n`, [`play/${club}.js`]: `export const VERSION = '${club}'\n`, [`assets/${club}-first.webp`]: `${club} wide`, [`assets/${club}-first-tall.webp`]: `${club} tall`,
  [`${club}/main.js`]: `import { raise } from '../engine/built.js'\nimport { VERSION } from '../play/${club}.js'\nimport { build } from './build.js'\nexport const run = async club => [await raise('${club}', build), VERSION, club]\n`, [`${club}/build.js`]: `import { grid } from '../engine/craft.js'\nexport const build = ({ fine = 1 } = {}) => ({ sets: { floor: { pos: grid(${n} * fine) } } })\n`, [`${club}/look.css`]: `body { color: red }\n`,
  ...light(club, { floor: n }),
})
const MINE = {
  ...world('padel', 40), ...world('soccer', 12),
  'start.js': "export const begin = async run => run(await import('./panels/panels.js'))\n",
  'engine/built.js': "import * as T from 'three'\nimport { bytes, json, picture } from './load.js'\nconst phone = matchMedia('(pointer: coarse)').matches, kinds = ['oak']\nexport const raise = async (name, build) => [T, build({ fine: phone ? 0.5 : 1 }), await Promise.all(kinds.map(k => picture(`skin/${k}.webp`))), await json(`light/${name}${phone ? '-small' : ''}.json`), ...await Promise.all([1, 2, 3].map(n => bytes(`light/${name}${phone ? '-small' : ''}-${n}.bin`)))]\n",
  'panels/panels.js': "import { Shop } from './shop.js'\nimport { json } from '../engine/load.js'\nconst sheet = document.createElement('link'); sheet.href = new URL('./look.css', import.meta.url).href\nexport const shop = async () => new Shop(await json('things/things.json'))\n", 'panels/look.css': '@font-face { font-family: Club; src: url(club.woff2) }\n', 'panels/club.woff2': 'letters', 'panels/club-OFL.txt': 'The licence of the letters\n',
  'panels/shop.js': 'export class Shop { constructor(book) { this.book = book } picture(id) { return new URL(`../assets/things/pics/${id}.webp`, import.meta.url).href } }\n', 'assets/things/things.json': '{"things":{"cap":{},"padel-bag":{}}}', 'assets/things/pics/cap.webp': 'cap', 'assets/things/pics/padel-bag.webp': 'bag',
  'assets/skin/bark.webp': 'bark',
}
const THEIRS = {
  'index.html': '<!doctype html><title>The Tower</title><script type="module" src="./office/main.js"></script>', 'office/main.js': "import '../engine/load.js'\n", 'office/build.js': 'export const ORDER = []\n',
  'engine/load.js': "const base = new URL('../assets/', import.meta.url)\nexport const bytes = async path => (await fetch(new URL(path, base))).arrayBuffer()\nexport const json = async path => JSON.parse(new TextDecoder().decode(await bytes(path)))\nexport const picture = bytes\n",
  'engine/craft.js': "export const grid = n => Array.from({ length: n * 3 }, () => 0)\n", 'engine/old.js': 'export const old = 1\n',
  'vendor/three/LICENSE': 'The MIT License\n', 'vendor/three/build/three.js': "export const REVISION = '188'\n", 'assets/skin/oak.webp': 'oak', 'assets/items/hat.webp': 'hat', 'assets/light/rooms.json': '{"desks":"far/desks.bin"}', 'assets/light/far/desks.bin': 'desks',
}
const ofClub = (club, name) => new RegExp(`^(?:assets/(?:light/)?|play/)?${club}[/.-]`).test(name), GOT = club => [...Object.keys(MINE).filter(n => !/\.html$/.test(n) && !ofClub(club === 'padel' ? 'soccer' : 'padel', n)), 'index.html', 'engine/craft.js', 'engine/load.js', 'vendor/three/LICENSE.txt', 'vendor/three/build/three.js', 'assets/skin/oak.webp'].sort()
const both = (mine = {}, theirs = {}) => ({ club: 'padel', own: folder({ ...MINE, ...mine }), shared: folder({ ...THEIRS, ...theirs }), out: join(fresh(), 'page') })

describe('one club\'s page in one folder', () => {
  for (const club of CLUBS) it(`${club}: what its page names, of both folders, with the licences, and nothing of the other club's`, async () => {
    const at = { ...both(), club }, got = await gather(at), other = CLUBS.find(c => c !== club)
    assert.deepEqual(got.files, GOT(club)); assert.deepEqual(under(at.out), GOT(club)); assert.equal(readFileSync(join(at.out, 'index.html'), 'utf8'), MINE[`${club}.html`]); assert.deepEqual(readdirSync(dirname(at.out)), ['page'])
    assert.deepEqual(got.left.map(([n]) => n), Object.keys(MINE).filter(n => ofClub(other, n) && n !== `${other}.html`).sort()); assert.ok(got.left.every(([, w]) => w === `the ${other} club's`))
    // (a thing of the shop may be called like a club)
    assert.ok(got.files.includes('assets/things/pics/padel-bag.webp'))
  })
  it('the packer takes it as it is, and the visits of a computer and of a phone are counted', async () => {
    const at = both(), out = join(fresh(), 'packed'), got = await packClub({ ...at, out }); assert.match(got.id, /^[a-f0-9]{16}$/); assert.deepEqual(got.list.filter(n => !/\.(?:br|gz)$/.test(n)), GOT('padel').filter(n => n !== 'index.html')); assert.deepEqual(readdirSync(dirname(out)), ['packed'])
    const [[, desk], [, phone]] = VISITS('padel'), on = loads => got.list.filter(n => /^assets\/(?:light|padel).*(?:json|bin|webp)$/.test(n) && loads(n)); assert.deepEqual(on(desk), ['assets/light/padel-1.bin', 'assets/light/padel-2.bin', 'assets/light/padel-3.bin', 'assets/light/padel.json', 'assets/padel-first.webp'])
    assert.deepEqual(on(phone), ['assets/light/padel-small-1.bin', 'assets/light/padel-small-2.bin', 'assets/light/padel-small-3.bin', 'assets/light/padel-small.json', 'assets/padel-first-tall.webp']); assert.ok(got.visit.computer > 0 && got.visit.computer < MOST.computer && got.visit.phone < MOST.phone)
  })
  it('a page that is made elsewhere, with a folder of its own: what it does not load of that folder stays out', async () => {
    const demo = folder({ 'start.js': "import { begin } from '../start.js'\nimport { run } from '../padel/main.js'\nimport { house } from './house.js'\nbegin(() => run(house))\n", 'house.js': 'export const house = 1\n', 'demo.css': 'p { margin: 0 }\n', 'page.mjs': 'export const page = 1\n', 'friend.webp': 'a friend', 'later.js': 'export const later = 1\n' })
    const at = both(), page = MINE['padel.html'].replace('./padel.js', './demo/start.js').replace('<title>', '<link rel="stylesheet" href="./demo/demo.css"><title>'), got = await gather({ ...at, page, more: { demo } })
    assert.deepEqual(got.files, [...GOT('padel').filter(n => n !== 'padel.js'), 'demo/demo.css', 'demo/house.js', 'demo/start.js'].sort()); assert.equal(readFileSync(join(at.out, 'index.html'), 'utf8'), page)
    const left = Object.fromEntries(got.left); assert.equal(left['padel.js'], "only the padel club's own page loads it"); assert.equal(left['demo/friend.webp'], 'this page does not load it'); assert.equal(left['demo/page.mjs'], 'this page does not load it'); assert.equal(left['soccer/main.js'], "the soccer club's")
  })
  it('what only the other club\'s page loads of what both share is no mistake', async () => {
    const got = await gather(both({ 'soccer/main.js': `${MINE['soccer/main.js']}import '../club/scarf.js'\n`, 'club/scarf.js': 'export const scarf = 1\n' })); assert.equal(Object.fromEntries(got.left)['club/scarf.js'], "only the soccer club's page loads it"); assert.ok(!got.files.includes('club/scarf.js'))
  })
  it('from the command line: which club, and a folder with files in it stays as it is', () => {
    const run = (tool, ...a) => spawnSync(process.execPath, [tool, ...a], { encoding: 'utf8' }), full = folder({ 'mine.txt': 'mine' })
    for (const tool of [TOOL, PACKER]) for (const a of [[], ['tennis'], ['padel', 'soccer'], ['padel', '--what']]) { const r = run(tool, ...a); assert.equal(r.status, 2, a.join(' ')); assert.match(r.stderr, /usage: node web\/clubs\/tools\/(?:gather|pack)\.mjs <padel \| soccer>/) }
    const r = run(TOOL, 'padel', '--out', full); assert.equal(r.status, 1); assert.match(r.stderr, /The page cannot be gathered:\n {2}.*has files: it stays as it is/); assert.deepEqual(under(full), ['mine.txt'])
  })
})

describe('stops, writes nothing and says why', () => {
  const stops = (what, mine, ...reasons) => it(what, async () => {
    const at = both(mine), said = await why(at); assert.equal(said.length, reasons.length, said.join('\n')); reasons.forEach((r, n) => assert.match(said[n], r)); assert.ok(!existsSync(at.out)); assert.deepEqual(readdirSync(dirname(at.out)), [])
  })
  stops('at what the packer stops at', { 'padel/main.js': `${MINE['padel/main.js']}document.body.innerHTML = '<i style="top: 0">'\n` }, /^padel\/main\.js:5 writes style="…" in HTML/)
  stops('an import that is not there', { 'padel/build.js': null }, /^padel\/main\.js imports '\.\/build\.js', which is not there/)
  stops('a script of the other club\'s', { 'padel/main.js': `import '../soccer/main.js'\n${MINE['padel/main.js']}` }, /^padel\/main\.js imports '\.\.\/soccer\/main\.js', which is not there/)
  stops('a file that neither club loads', { 'club/old.js': 'export const old = 1\n' }, /^club\/old\.js: neither club's page loads it/)
  stops('a file of a type that nobody serves', { 'padel/notes.md': '# Notes' }, /^padel\/notes\.md: no office serves a file of this type/)
  stops('a worked-out name that leads nowhere', { 'panels/shop.js': `${MINE['panels/shop.js']}export const sign = n => \`signs/\${n}.webp\`\n` }, /^panels\/shop\.js works out names like 'signs\/\*\.webp', and there is no such file/)
  stops('light that is not there', { 'assets/light/padel-small-2.bin': null }, /^the light of the world \(engine\/built\.js\) needs assets\/light\/padel-small-2\.bin, which is not there/)
  stops('light that is older than the world', light('padel', { floor: 32 }), /^assets\/light\/padel\.json: the light of "floor" is not as new as the world/, /^assets\/light\/padel-small\.json: the light of "floor" is not/)
  stops('light as the bake made it', { 'assets/light/padel.json': JSON.stringify({ sets: [{ name: 'floor', count: 40 }] }) }, /^assets\/light\/padel\.json: the light is as the bake made it/)
  stops('a thing without its picture', { 'assets/things/pics/cap.webp': null }, /^the shop \(panels\/shop\.js\) needs assets\/things\/pics\/cap\.webp, which is not there/)
  stops('a picture of nothing', { 'assets/things/pics/moon.webp': 'moon' }, /^assets\/things\/pics\/moon\.webp: of nothing in things\.json/)
  it('no club, a folder that is not there, and one that is not empty', async () => {
    assert.match((await why({ club: 'tennis' }))[0], /^which club\? padel or soccer/); assert.match((await why({ ...both(), more: { demo: '/not/here' } }))[0], /^there is no folder \/not\/here/); const at = both(); assert.match((await why({ ...at, out: at.own }))[0], /has files: it stays as it is/)
    assert.match(says(new Stopped(['x'])), /^The page cannot be gathered:\n {2}x$/)
  })
})

describe('the real pages', () => {
  for (const club of CLUBS) it(`${club}: whole, with light as new as its world, and nothing of the other club's`, async () => {
    const out = join(fresh(), club), got = await gather({ club, out }), other = CLUBS.find(c => c !== club); assert.ok(got.files.length > 150); assert.deepEqual(got.files.filter(n => ofClub(other, n)), []); assert.ok(got.left.length > 10)
    for (const n of ['index.html', `${club}/main.js`, 'panels/panels.js', 'play/live.js', 'play/line.js', `play/${club}.js`, 'club/things.js', 'assets/robots/club.bin', 'vendor/three/LICENSE.txt', 'panels/club-OFL.txt', `assets/light/${club}-small-3.bin`]) assert.ok(got.files.includes(n), n)
    assert.deepEqual(look(out).wrong, []); assert.ok(!got.files.some(n => /(?:^|\/)light\/(?:near|far|phone|rooms)/.test(n)), 'none of the Tower\'s light')
  })
})
