// SPDX-License-Identifier: Apache-2.0
// The packer (tools/pack.mjs): a tiny made-up page, packed and read back; all that it must refuse; and the real page: every
// import of every script leads to a packed file, nothing is missing, and the office's policy lets all of it run.
//   node --test web/test/pack.test.mjs
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, posix } from 'node:path'
import { after, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { hashOf, worldCsp, worldType } from '../../server/src/page-files.ts'
import { ASIDE, folders, imports, lean, look, names, olderLight, pack, read, Stopped, table, workers } from '../tools/pack.mjs'

const PACKER = fileURLToPath(new URL('../tools/pack.mjs', import.meta.url)), REAL = fileURLToPath(new URL('../public', import.meta.url))
const made = []; after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
const fresh = () => { const d = mkdtempSync(join(tmpdir(), 'tower-pack-')); made.push(d); return d }
// bytes that no packing makes smaller
const noise = (n, from) => { const out = []; let b = Buffer.from(from); while (out.length * 32 < n) out.push(b = createHash('sha256').update(b).digest()); return Buffer.concat(out).subarray(0, n) }
const under = (dir, at = '') => readdirSync(join(dir, at), { withFileTypes: true }).flatMap(e => e.isDirectory() ? under(dir, posix.join(at, e.name)) : [posix.join(at, e.name)])

const DEEP = 'vendor/three/examples/jsm/tsl/display/BloomNode.js', MAP = '{ "imports": { "three": "./vendor/three/build/three.js", "three/addons/": "./vendor/three/examples/jsm/" } }', SOFT = '#first { background: url(data:image/webp;base64,AAAA) }'
const PAGE = {
  'index.html': `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Tiny</title>
<link rel="stylesheet" href="./screens/page.css">
<script type="importmap">${MAP}</script>
<style id="soft">${SOFT}</style>
<!-- <img src="old.webp" style="width: 3px"> stood here, at http://localhost:4320 -->
<picture><source media="(max-aspect-ratio: 1)" srcset="first-tall.webp"><img src="first.webp" alt=""></picture>
<script type="module" src="./start.js"></script>
</html>
`,
  'start.js': "import { run } from './office/main.js'\nrun(new URLSearchParams(location.search).get('floor'))\n",
  'office/main.js': `// Opened at http://localhost:4320/world/ on the workbench.
import * as T from 'three'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { bytes, json, picture } from '../engine/load.js'
const phone = matchMedia('(pointer: coarse)').matches, shaper = new Worker(new URL('./shape-worker.js', import.meta.url), { type: 'module' })
export async function run(floor) {
  const info = await json('light/rooms.json'), far = await bytes(\`light/\${info.desks.far}\`), air = await picture(\`air/\${phone ? 'small' : 'large'}.webp\`)
  const skins = await Promise.all(['oak', 'grass'].map(n => picture(phone && n === 'oak' ? \`skin/phone/\${n}.webp\` : \`skin/\${n}.webp\`)))
  shaper.postMessage(far); if (floor > 9) await (await import('./far.js')).far(T, bloom, info, air, skins)
}
`,
  'office/shape-worker.js': "import { shape } from './shape.js'\nonmessage = e => postMessage(shape(e.data))\n",
  'office/shape.js': 'export const shape = b => b.byteLength\n',
  'office/far.js': 'export const far = async (...all) => all.length /* not from 127.0.0.1 */\n',
  'engine/load.js': "const base = new URL('../assets/', import.meta.url)\nexport const bytes = async path => (await fetch(new URL(path, base))).arrayBuffer()\nexport const json = async path => JSON.parse(new TextDecoder().decode(await bytes(path)))\nexport const picture = async path => createImageBitmap(new Blob([await bytes(path)], { type: 'image/webp' }))\n",
  'screens/page.css': "@import './more.css';\nb { background: url(coin.svg) } /* once url(gone.svg) */\n",
  'screens/more.css': `${'i { color: #1a1626; margin: 0 auto }\n'.repeat(20)}`,
  'screens/coin.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><circle cx="1" cy="1" r="1"/></svg>',
  'vendor/three/LICENSE': 'The MIT License\n',
  'vendor/three/build/three.js': `export const REVISION = '188'\n${'export function nothing() { return undefined }\n'.slice(0, 0)}${'// a long comment of a long library\n'.repeat(40)}`,
  [DEEP]: "import { REVISION } from 'three'\nexport const bloom = () => REVISION\n",
  // the light: an index that names its files, one for everybody, the others for computers or for phones
  'assets/light/rooms.json': JSON.stringify({ made: 'tools/office-bake.js', desks: { far: 'far/desks.bin', near: 'near/desks.bin', phone: 'phone/desks.bin' }, sets: Array(40).fill([0, 1, 2]) }),
  'assets/light/far/desks.bin': noise(4000, 'far'), 'assets/light/near/desks.bin': Buffer.alloc(9000, '\x01\x02\x03'), 'assets/light/phone/desks.bin': noise(2000, 'phone'),
  'assets/air/small.webp': noise(300, 'small'), 'assets/air/large.webp': noise(600, 'large'), 'assets/skin/oak.webp': noise(900, 'oak'), 'assets/skin/grass.webp': noise(900, 'grass'), 'assets/skin/phone/oak.webp': noise(300, 'oak'),
  'first.webp': noise(700, 'first'), 'first-tall.webp': noise(700, 'tall'),
}
const NOISE = ['assets/light/far/desks.bin', 'assets/light/phone/desks.bin', 'assets/skin/oak.webp', 'first.webp']
/** The tiny page in a new folder, with these files changed (null: gone). */
function page(changes = {}) {
  const dir = fresh(); for (const [name, data] of Object.entries({ ...PAGE, ...changes })) if (data !== null) { mkdirSync(dirname(join(dir, name)), { recursive: true }); writeFileSync(join(dir, name), data) } return dir
}
// the page as an office gets it: a line for each script that it loads at once (not for the later one and the worker), three.js first
const START = '<script type="module" src="./start.js"></script>', LINKS = ['vendor/three/build/three.js', 'start.js', 'office/main.js', DEEP, 'engine/load.js'].map(n => `<link rel="modulepreload" fetchpriority="low" href="./${n}">\n`).join(''), SERVED = PAGE['index.html'].replace(START, LINKS + START)
const more = (name, text) => ({ [name]: PAGE[name] + text }), html = (a, b) => { assert.ok(PAGE['index.html'].includes(a)); return { 'index.html': PAGE['index.html'].replace(a, b) } }

describe('a library without its comments', () => {
  const kept = (src, now) => assert.equal(lean(src), now)
  it('is the same program', () => {
    kept('/* one */ a = 1 // two\n\n\n   b = 2', ' a = 1\nb = 2'); kept("u = 'https://x.y/*z*/' // where", "u = 'https://x.y/*z*/' ")
    // a comment can lie in the hole of a template; the template's own lines stay
    kept('s = `// no\n   comment ${ a /* yes */ + 1 }\n  end`', 's = `// no\n   comment ${ a + 1 }\n  end`')
    kept('r = /[/*]\\/\\/x/g.test(s) // y', 'r = /[/*]\\/\\/x/g.test(s) '); kept('a = b / c / d /* e */ / f', 'a = b / c / d / f')
  })
  it('keeps a new line where a statement can end', () => { kept('return /* a\n b */ 1', 'return\n1'); kept('a = b\n// c\n(d)', 'a = b\n(d)'); kept('x /* y */ ++', 'x ++') })
  it('keeps its licence, and stays as it is when something does not come out even', () => {
    kept('/**\n * @license\n * MIT\n */\nlet a // b', '/**\n * @license\n * MIT\n */\nlet a '); kept('// SPDX-License-Identifier: MIT\nlet a', '// SPDX-License-Identifier: MIT\nlet a')
    kept('f( // a\n', 'f( // a\n')
  })
})
describe('a packed page', () => {
  it('has exactly what an office and the upload read', async () => {
    const from = page(), out = join(fresh(), 'tower'), got = await pack({ from, out }), text = n => readFileSync(join(out, n), 'utf8'), list = JSON.parse(text('_files.json'))
    assert.deepEqual(under(out).sort(), ['_files.json', 'build-id', 'index.html', 'manifest.json', ...list].sort())
    assert.equal(text('_files.json'), JSON.stringify([...list].sort())); assert.match(text('build-id'), /^[0-9a-f]{16}\n$/); assert.equal(text('build-id').trim(), got.id)
    assert.equal(text('index.html'), SERVED); assert.equal(text('manifest.json'), JSON.stringify({ id: got.id, html: SERVED, scripts: [hashOf(MAP)], styles: [hashOf(SOFT)] }))
    // every file as it is, but a library without its comments; the licence with a type that offices serve
    const plain = list.filter(n => !/\.(?:br|gz)$/.test(n)); assert.deepEqual(plain, Object.keys(PAGE).filter(n => n !== 'index.html').map(n => n === 'vendor/three/LICENSE' ? `${n}.txt` : n).sort())
    for (const n of plain) { assert.ok(worldType(n), `${n} is served`); assert.deepEqual(readFileSync(join(out, n)), Buffer.from(/^vendor\/.*\.js$/.test(n) ? lean(PAGE[n]) : PAGE[n.replace(/LICENSE\.txt$/, 'LICENSE')]), n) }
    assert.equal(text('vendor/three/build/three.js').trim(), "export const REVISION = '188'", 'its long comments stay here')
    assert.ok(plain.includes(DEEP), 'six folders deep')
    // the copies: whole, and only where they save something
    for (const n of plain) for (const [end, open] of [['br', brotliDecompressSync], ['gz', gunzipSync]]) if (list.includes(`${n}.${end}`)) { const b = readFileSync(join(out, `${n}.${end}`)), a = readFileSync(join(out, n)); assert.deepEqual(open(b), a); assert.ok(b.length <= a.length * 0.95, `${n}.${end} saves 5 %`) }
    for (const n of ['assets/light/near/desks.bin', 'assets/light/rooms.json', 'office/main.js', 'screens/more.css']) for (const end of ['br', 'gz']) assert.ok(list.includes(`${n}.${end}`), `${n}.${end}`)
    for (const n of NOISE) for (const end of ['br', 'gz']) assert.ok(!list.includes(`${n}.${end}`), `no ${n}.${end}`)
  })
  it('names its scripts after the import map and before the first of them', () => {
    const lines = changes => look(page(changes)).html.toString('utf8'), first = `<script type="module" src="./office/main.js"></script>\n`
    // a script in the head: the map stands before the lines, and they before it. What a comment says is no script
    const early = lines(html('<style id="soft">', `<!-- <script src="./old.js"></script> -->\n${first}<style id="soft">`)); assert.equal(early.indexOf('<link rel="modulepreload"'), early.indexOf(first) - early.match(/(?:<link rel="modulepreload".*\n)+/)[0].length)
    assert.ok(early.indexOf('importmap') < early.indexOf('modulepreload')); assert.equal(early.match(/modulepreload/g).length, 5); assert.equal(early.replace(/<link rel="modulepreload".*\n/g, ''), PAGE['index.html'].replace('<style id="soft">', `<!-- <script src="./old.js"></script> -->\n${first}<style id="soft">`), 'and nothing else is changed')
    const none = lines({ 'index.html': '<!doctype html><title>Only words</title>', ...Object.fromEntries(Object.keys(PAGE).filter(n => n !== 'index.html').map(n => [n, null])) }); assert.equal(none, '<!doctype html><title>Only words</title>')
  })
  it('has the same id for the same page, and another one for any other', async () => {
    const id = async changes => (await pack({ from: page(changes), out: join(fresh(), 'tower') })).id, first = await id(); assert.equal(await id(), first)
    const others = await Promise.all([more('office/far.js', ' '), html('Tiny', 'Tinier'), { 'first.webp': noise(700, 'other') }, { 'assets/skin/oak.webp': null, 'assets/skin/ash.webp': PAGE['assets/skin/oak.webp'] }].map(id)); assert.equal(new Set([first, ...others]).size, 5)
  })
  it('takes the place of an earlier one, and of nothing else', async () => {
    const out = join(fresh(), 'tower'), one = await pack({ from: page({ 'assets/skin/old.webp': noise(300, 'old') }), out }); assert.ok(existsSync(join(out, 'assets/skin/old.webp')))
    await assert.rejects(pack({ from: page({ 'start.js': null }), out }), Stopped); assert.equal(readFileSync(join(out, 'build-id'), 'utf8').trim(), one.id, 'a page that is refused changes nothing')
    const two = await pack({ from: page(), out }); assert.notEqual(two.id, one.id); assert.ok(!existsSync(join(out, 'assets/skin/old.webp')), 'nothing is left of the old one'); assert.deepEqual(readdirSync(dirname(out)), ['tower'])
    const mine = fresh(); writeFileSync(join(mine, 'letter.txt'), 'dear'); await assert.rejects(pack({ from: page(), out: mine }), /has files and is no packed page/); assert.deepEqual(readdirSync(mine), ['letter.txt'])
    const from = page(); await assert.rejects(pack({ from, out: join(from, 'build') }), /lie in each other/); await assert.rejects(pack({ from, out: dirname(from) }), /lie in each other/); assert.ok(existsSync(join(from, 'index.html')))
  })
  it('says what a first visit loads, on a computer, on a phone, and until the page opens', async () => {
    const got = await pack({ from: page(), out: join(fresh(), 'tower') }), row = what => new RegExp(`^${what} +(\\d+)`, 'm').exec(table(got))?.[1], n = Number(row('until it opens, desk'))
    // not among them: the script for later, the worker and what it imports, the licence, and the other device's first picture, light and wood
    assert.equal(n, Object.keys(PAGE).length - 3 - 1 - 1 - 2 - 1); assert.equal(Number(row('until it opens, phone')), n, 'grass is the same for both, oak is not'); assert.equal(Number(row('a first visit, desk')), n + 1, 'the near light'); assert.equal(Number(row('a first visit, phone')), n + 1, 'the phone\'s light'); assert.equal(Number(row('all')), Object.keys(PAGE).length)
  })
  it('from the command line', async () => {
    const from = page(), out = join(fresh(), 'tower'), run = (...a) => spawnSync(process.execPath, [PACKER, ...a], { encoding: 'utf8' }), good = run('--from', from, '--out', out); assert.equal(good.status, 0, good.stderr)
    assert.match(good.stdout, new RegExp(`build ${readFileSync(join(out, 'build-id'), 'utf8').trim()}, \\d+ objects`))
    const bad = run('--from', page({ 'office/far.js': null, 'office/plan.md': 'later' }), '--out', out); assert.equal(bad.status, 1); assert.match(bad.stderr, /plan\.md[\s\S]*far\.js|far\.js[\s\S]*plan\.md/); assert.equal(run('--form', from).status, 2)
  })
})

describe('what the packer refuses', () => {
  const says = (what, changes, reason, o) => it(what, () => { const { wrong } = look(page(changes), o); assert.equal(wrong.length, 1, `one reason: ${wrong.join('\n') || 'none'}`); assert.match(wrong[0], reason) })
  it('nothing on the page as it should be', () => { const got = look(page()); assert.deepEqual(got.wrong, []); assert.deepEqual(got.light, []); assert.deepEqual([...got.later].sort(), ['office/far.js', 'office/shape-worker.js', 'office/shape.js']); assert.ok(got.now.has(DEEP)) })
  it('all reasons come at once, and nothing is written', async () => { const out = join(fresh(), 'tower'); await assert.rejects(pack({ from: page({ 'office/far.js': null, 'office/a.md': 'x', 'assets/light/rooms.json': null }), out }), e => e instanceof Stopped && e.reasons.length === 3); assert.ok(!existsSync(out)) })
  it('a link', () => { const dir = page(); symlinkSync(join(dir, 'start.js'), join(dir, 'office/again.js')); symlinkSync(join(dir, 'office'), join(dir, 'other')); assert.deepEqual(look(dir).wrong, ['office/again.js: a link; the page has only files and folders', 'other: a link; the page has only files and folders']) })
  // files that no office serves
  says('a note', { 'office/plan.md': 'later' }, /^office\/plan\.md: no office serves it: the types are \.js/); says('a map of a script', { 'start.js.map': '{}' }, /start\.js\.map: no office serves it/); says('a second page', { 'other.html': '<p>' }, /other\.html: no office serves it/)
  says('a name with a space', { 'office/two words.js': '' }, /only letters, digits/); says('a folder with a dot before it', { '.cache/x.js': '' }, /does not begin with a dot/); says('what lies too deep', { 'a/b/c/d/e/f/g/h.js': '' }, /deeper than 6 folders/)
  says('a name of the packer\'s own', { 'manifest.json': '{}' }, /the packer writes a file of this name itself/); says('a file that is too big', {}, /near\/desks\.bin: 0\.009 MB; the most is 0\.005 MB/, { most: 5000 })
  it('what the Finder leaves behind is no file of the page', () => assert.deepEqual(look(page({ '.DS_Store': 'x', 'office/.DS_Store': 'x' })).wrong, []))
  // what is not there
  it('a page without its page', () => assert.match(look(page({ 'index.html': null })).wrong.join(), /no index\.html/))
  says('an import of nothing', more('start.js', "import './gone.js'\n"), /^start\.js imports '\.\/gone\.js', which is not there$/); 
  says('a later import of nothing', more('start.js', "import('./gone.js')\n"), /start\.js imports '\.\/gone\.js'/); says('a name that the import map does not have', more('start.js', "import 'two'\n"), /'two', which the import map/)
  says('an import with another letter, and not all that hangs on it', { 'start.js': PAGE['start.js'].replace('main', 'Main') }, /there is office\/main\.js/)
  says('an import out of the folder', more('start.js', "import '../tools/x.js'\n"), /leads out of the page's folder/); says('an import from the top of the site', more('start.js', "import '/start.js'\n"), /leads out of the page's folder/)
  says('an import whose name is worked out', more('start.js', 'const f = import(`./office/${1}.js`)\n'), /^start\.js:3 imports a script whose name it works out/)
  says('a script of the page', { 'index.html': PAGE['index.html'].replace('</html>', '<script src="./gone.js"></script></html>') }, /index\.html names '\.\/gone\.js'/); says('a picture of the page', { 'first-tall.webp': null }, /index\.html names 'first-tall\.webp'/)
  says('a style', { 'screens/more.css': null }, /screens\/page\.css names '\.\/more\.css'/); says('a picture of a style', { 'screens/coin.svg': null }, /screens\/page\.css names 'coin\.svg'/)
  says('a file that a script loads', more('start.js', "import { json } from './engine/load.js'\njson('robots/club.json')\n"), /start\.js loads 'robots\/club\.json', which is not there/); says('one of two files that a script chooses from', { 'assets/air/small.webp': null }, /^office\/main\.js loads 'air\/small\.webp', which is not there/); says('an import map that is none', html(MAP, '{ imports }'), /import map cannot be read/)
  it('the worked out light, in words of its own', async () => {
    const gone = Object.fromEntries(Object.keys(PAGE).filter(n => n.startsWith('assets/light/')).map(n => [n, null])), from = page(gone), out = join(fresh(), 'tower')
    await assert.rejects(pack({ from, out }), e => e.reasons.length === 1 && /the worked out light is not here: light\/rooms\.json\. .*office-bake\.sh/.test(e.reasons[0])); assert.ok(!existsSync(out))
    const some = look(page({ 'assets/light/far/desks.bin': null, 'assets/light/phone/desks.bin': null })); assert.deepEqual([some.wrong, some.light], [[], ['light/far/desks.bin', 'light/phone/desks.bin']], 'what the index names, also when only one device would miss it')
    const own = look(page({ ...gone, 'office/main.js': `${PAGE['office/main.js'].replace("json('light/", "mine.read('light/")}export const more = kind => mine.read(\`light/far/\${kind}.bin\`)\n` })); assert.deepEqual([own.wrong, own.light], [[], ['light/rooms.json', 'light/far/*.bin']], 'however a script loads it')
    // the page's own way: the folder is an address, and the files have bare names
    const bare = { 'office/main.js': PAGE['office/main.js'].replace(/const info = await json\('light\/rooms\.json'\), far = await bytes\([^)]*\)/, 'const info = {}, far = new ArrayBuffer(1)'), 'office/shape.js': `const at = new URL('../assets/light/', import.meta.url)\nexport const shape = async b => (await (await fetch(new URL('rooms.json', at))).json()).sets.length + b.byteLength\n` }
    assert.ok(!/light\//.test(bare['office/main.js'])); for (const [changes, light] of [[bare, []], [{ ...bare, ...gone }, ['light/rooms.json']], [{ ...bare, 'assets/light/near/desks.bin': null }, ['light/near/desks.bin']]]) { const l = look(page(changes)); assert.deepEqual([l.wrong, l.light], [[], light], 'and a folder with a bare name in it') }
  })
  it('the light of a room that was changed after it', async () => {
    const rooms = (points, make = '') => page({ 'office/shape.js': "import { make } from './build.js'\nexport const shape = b => b.byteLength + make('desks', 0).S.pos.length\n", 'office/build.js': make || `export const ORDER = ['desks'], make = () => ({ S: { pos: Array(${points * 3}).fill(0) }, G: { pos: [] } })\n`,
      'assets/light/rooms.json': JSON.stringify({ kinds: { desks: Object.fromEntries([['far', [1, 2, 3]], ['near', [0]], ['phone', [4]]].map(([what, levels]) => [what, { file: `${what}/desks.bin`, sets: levels.map(level => ({ level, sides: 1, count: 3 })) }])) } }) })
    assert.equal((await pack({ from: rooms(3), out: join(fresh(), 'tower') })).page.light.length, 0); assert.deepEqual(await olderLight(rooms(4)), ['desks'])
    for (const [from, why] of [[rooms(4), /^the worked out light of desks is older than the room: .*office-bake\.sh$/], [rooms(3, "export const ORDER = ['desks'], make = () => { throw Error('no such room') }\n"), /^office\/build\.js cannot make the rooms.*no such room$/]]) await assert.rejects(pack({ from, out: join(fresh(), 'tower') }), e => e.reasons.length === 1 && why.test(e.reasons[0]))
  })
  // workers
  says('a worker that is not there', { 'office/shape-worker.js': null, 'office/shape.js': null }, /^office\/main\.js loads '\.\/shape-worker\.js', which is not there/)
  says('a worker that imports by the import map', more('office/shape-worker.js', "import 'three'\n"), /^office\/shape-worker\.js imports 'three': a worker has no import map/)
  says('a script of a worker that does', more('office/shape.js', "export const load = () => import('three/addons/tsl/display/BloomNode.js')\n"), /^office\/shape\.js imports 'three\/addons\/tsl\/display\/BloomNode\.js', and the worker office\/shape-worker\.js loads it: a worker has no import map/)
  it('and not a worker that takes three.js by its path', () => assert.deepEqual(look(page(more('office/shape.js', "import '../vendor/three/build/three.js'\n"))).wrong, []))
  // what is not the page's
  says('a script that nothing loads', { 'office/try.js': 'export {}\n' }, /^office\/try\.js: nothing in the page names it/); says('a picture that nothing names', { 'assets/work/oak.webp': noise(90, 'x') }, /^assets\/work\/oak\.webp: nothing/); says('a style that nothing loads', { 'office/try.css': '' }, /^office\/try\.css: nothing/)
  it('a part that is not in the page yet, once: by the file at its top', () => {
    const part = { 'office/shop.js': "import { shelf } from './shelf.js'\nimport { json } from '../engine/load.js'\nexport const shop = async () => shelf(await json('goods/list.json'))\n", 'office/shelf.js': "import './shelf-things.js'\nexport const shelf = x => x\n", 'office/shelf-things.js': '', 'assets/goods/list.json': '{"pictures":["hat.webp"]}', 'assets/goods/hat.webp': noise(80, 'hat') }, { wrong } = look(page(part))
    assert.deepEqual(wrong.map(w => w.split('. What is')[0]).sort(), ['assets/goods/list.json: nothing in the page names it, and only it leads to assets/goods/hat.webp', 'office/shop.js: nothing in the page names it, and only it leads to office/shelf-things.js, office/shelf.js'])
    // two that only load each other have no top: one of them is told
    assert.deepEqual(look(page({ 'office/one.js': "import './two.js'\n", 'office/two.js': "import './one.js'\n" })).wrong.map(w => w.split('. What is')[0]), ['office/one.js: nothing in the page names it, and only it leads to office/two.js'])
  })
  it('known files that the page does not load stay out, and are told', () => { const [known] = Object.keys(ASIDE), got = look(page({ [known]: '{}' })); assert.deepEqual([got.wrong, got.aside, got.files.has(known)], [[], [[known, ASIDE[known]]], false])
    // and what such a file names is no file of the page either
    assert.deepEqual(look(page({ [known]: '{"main":"./more.json"}', [posix.join(posix.dirname(known), 'more.json')]: '{}' })).wrong.map(w => w.split('. What is')[0]), ['vendor/three/more.json: nothing in the page names it'])
  })
  // this computer
  for (const [where, changes] of [['a script', more('start.js', "fetch('http://localhost:4320/x')\n")], ['a text with holes', more('start.js', 'fetch(`http://127.0.0.1:${1}/x`)\n')], ['a style', more('screens/page.css', 'i { content: "localhost" }')], ['a file of data', { 'assets/light/rooms.json': PAGE['assets/light/rooms.json'].replace('{', '{"from":"http://127.0.0.1:8490",') }], ['the page', html('Tiny', 'localhost')]]) says(`an address of this computer in ${where}`, changes, /, an address of this computer$/)
  it('and a sign in the house may say one, but only its own words and never as an address', () => { const say = text => look(page({ 'home/plan.js': `export const a = ${text}\n`, ...more('start.js', "import './home/plan.js'\n") })).wrong
    assert.deepEqual(say("'There is no place like 127.0.0.1'"), []); for (const bad of ["'http://127.0.0.1'", "'127.0.0.1:8490'", "'127.0.0.1/x'", "'localhost'", '`//127.0.0.1${1}`']) assert.equal(say(bad).length, 1, bad) })
  // what the policy blocks
  says('a style in the page', html('<img src="first', '<img style="width: 3px" src="first'), /<img style="…"> is blocked/); says('a handler in the page', html('<img src="first', '<img onload="x()" src="first'), /<img onload="…"> is blocked/); says('a frame', html('<picture>', '<iframe></iframe><picture>'), /<iframe>/)
  says('a script from elsewhere', html('</html>', '<script src="https://cdn.example/x.js"></script></html>'), /takes https:\/\/cdn\.example\/x\.js from elsewhere/); says('a picture from elsewhere', more('screens/page.css', 'u { background: url(//cdn.example/x.webp) }'), /takes \/\/cdn\.example\/x\.webp from elsewhere/)
  says('a style in HTML that a script writes', more('start.js', "hint.innerHTML = `<b class=\"x\" style=\"color: ${1}\">now</b>`\n"), /start\.js:3 writes style="…" in HTML/); says('a handler that a script writes', more('start.js', "hint.innerHTML = '<b onclick=\"go()\">now</b>'\n"), /writes onclick="…"/)
  says('eval', more('start.js', "eval('1')\n"), /makes a script of a text \(eval\)/); says('new Function', more('start.js', "new Function('return 1')\n"), /\(Function\)/); says('a style as an attribute', more('start.js', "el.setAttribute('style', 'x')\n"), /setAttribute\('style'\)/); says('a style made by a script', more('start.js', "document.createElement('style')\n"), /createElement\('style'\)/)
  it('and not what only looks like it', () => assert.deepEqual(look(page(more('start.js', "g.setAttribute('one', a); el.style.setProperty('--x', 1); say('5 < 6, style = none'); class F extends Function {} // eval('x')\n"))).wrong, []))
  it('and no file of the office itself', () => assert.deepEqual(look(page(more('start.js', "fetch('/packs/default/pack.json')\n"))).wrong, []))
})

describe('a page with two looks', () => {
  const two = (changes = {}) => page({
    'index.html': PAGE['index.html'].replace('<style id="soft">', '<template id="ahead-calm" data-loads="./calm/main.js"></template>\n<template id="ahead-big" data-loads="./office/main.js"></template>\n<style id="soft">').replace('srcset="first-tall.webp"><img src="first.webp" alt="">', 'srcset="first-tall.webp"><img src="first.webp" alt=""><img src="first-calm.webp" alt="">'),
    'start.js': "import { look } from './look.js'\nconst { run } = await (look === 'calm' ? import('./calm/main.js') : import('./office/main.js')); run()\n", 'look.js': "export const look = 'calm'\n",
    'calm/main.js': "import { look } from '../look.js'\nimport * as T from 'three'\nimport { bytes } from '../engine/load.js'\nexport const run = () => bytes('calm/room.bin').then(() => [T, look, import('./later.js')])\n", 'calm/later.js': 'export const later = 1\n', 'assets/calm/room.bin': noise(900, 'room'), 'first-calm.webp': noise(500, 'calm'), ...changes })
  it('names the scripts of each look where the page can take them, and those of both looks at once', () => {
    const got = look(two()), html = got.html.toString('utf8'), lines = l => l.map(n => `<link rel="modulepreload" fetchpriority="low" href="./${n}">\n`).join(''); assert.deepEqual(got.wrong, []); assert.deepEqual([...got.now].sort(), ['look.js', 'start.js'])
    assert.ok(html.includes(`<template id="ahead-calm" data-loads="./calm/main.js">\n${lines(['vendor/three/build/three.js', 'calm/main.js', 'engine/load.js'])}</template>\n`), html); assert.ok(html.includes(`<template id="ahead-big" data-loads="./office/main.js">\n${lines(['vendor/three/build/three.js', 'office/main.js', DEEP, 'engine/load.js'])}</template>\n`)); assert.ok(html.includes(`${lines(['start.js', 'look.js'])}${START}`))
    const calm = got.cases.get('calm/main.js'), big = got.cases.get('office/main.js'); assert.ok(calm.files.has('assets/calm/room.bin') && !calm.files.has('assets/light/far/desks.bin')); assert.ok(big.files.has('assets/light/far/desks.bin') && !big.files.has('assets/calm/room.bin')); assert.ok(got.later.has('calm/later.js') && !calm.scripts.has('calm/later.js'))
  })
  it('stops when such a place names a script that is not there, or that the page does not choose', () => {
    assert.match(look(two({ 'calm/main.js': null, 'start.js': "import('./office/main.js')\n" })).wrong.join('\n'), /index\.html names '\.\/calm\/main\.js', which is not there/); assert.match(look(two({ 'start.js': "import './look.js'\nimport './calm/main.js'\nimport('./office/main.js')\n" })).wrong.join('\n'), /data-loads="\.\/calm\/main\.js", which the page loads in any case/)
    assert.match(look(two({ 'start.js': "import './look.js'\nimport('./office/main.js')\n" })).wrong.join('\n'), /data-loads="\.\/calm\/main\.js", which no script of the page imports/)
  })
})

describe('reading a script', () => {
  const both = src => { const s = read(src), i = imports(s); return [i.now, i.later, i.odd.length, s.whole] }
  it('finds every form of import', () => assert.deepEqual(both(`import 'a'; import b from "b"; import * as c from 'c'
import { d, e as f } from 'd'; import g, { h } from 'g'; export * from 'i'; export * as j from 'j'; export { k as default } from 'k'
export const l = 1; export { l as m }; const n = await import('n'); import(where); x.import('no'); const at = import.meta.url`), [['a', 'b', 'c', 'd', 'g', 'i', 'j', 'k'], ['n'], 1, true]))
  it('and none in comments, texts and regular expressions', () => assert.deepEqual(both(`// import 'a'
/* import 'b' */ const t = "import 'c'", u = \`import 'd' \${ \`import 'e' \${1 / 2}\` } // import 'f'\`, r = /import 'g'\\/\\//, s = [/['"\`/*]/g, 1 / 2 / 3], v = (a + b) / c // '
if (x) /import 'h'/.test(y); const o = {} / 2; function z() {} /import 'i'/.test(y); return /"/.test(q)`), [[], [], 0, true]))
  it('knows its comments', () => { const src = 'a = "// no" // yes\nb = `/* no ${/* yes */ 1} */`; c = /[/*]\\/\\/ no/; d = 4 / 2 /* yes */ / 1', s = read(src); assert.deepEqual(s.comments.map(([a, b]) => src.slice(a, b)), ['// yes', '/* yes */', '/* yes */']) })
  it('says so when it does not come out even', () => { for (const src of ["a = 'b", 'a = `b', 'a = (b', 'a = b}', 'a /* b']) assert.equal(read(src).whole, false, src) })
  it('finds the workers', () => assert.deepEqual(workers(read("new Worker(new URL('./a.js', import.meta.url), { type: 'module' }); new Worker('b.js'); new SharedWorker(new URL(\"c.js\", at)); new Worker(blob); class Worker {} // new Worker('d.js')")), ['./a.js', 'b.js', 'c.js']))
  it('finds the folders', () => assert.deepEqual(folders(read("new URL('../assets/light/', import.meta.url); a = './b/'; c = '/d/'; e = 'f/'; g = '../h/i.js'; j = '../'; k = `../l/${m}/`")), ['../assets/light/', './b/']))
  it('finds the names of files', () => assert.deepEqual(names(read("json('a/b.json'); bytes(`c/${phone ? 'd' : 'e'}.bin`); picture(`f/${g}.webp`); x = ['h.css', 'no.html', 'https://far.example/i.js', 'two words.json', `${j}${k}.json`]")).map(n => [n.name, n.loads]), [['a/b.json', true], ['c/d.bin', true], ['c/e.bin', true], ['f/\0.webp', false], ['h.css', false]]))
})

// lists of words and numbers that a panel of every look reads: the names of the halls and the measures under them
const PLAIN = new Set(['house/halls.js', 'house/measures.js'])
// and the pictures of the halls: a panel names them (screens/build.js), and a browser asks for one only when its card is open
const CARDS = /\/hall-[a-z]+\.webp$/
describe('the real page', () => {
  const got = look(REAL), id = '0123456789abcdef', at = `https://office.example/world/${id}/`, index = got.html.toString('utf8'), source = n => readFileSync(got.files.get(n), 'utf8'), scripts = [...got.files.keys()].filter(n => n.endsWith('.js'))
  it('can be packed', () => {
    assert.deepEqual(got.wrong, [], got.wrong.join('\n')); assert.deepEqual(scripts.sort(), [...got.now, ...got.later].sort(), 'every packed script is loaded')
    assert.deepEqual(got.light, [], 'the worked out light is whole')
  })
  it('every import of every script leads to a packed file, as node itself reads them', () => {
    // node's own reader (V8) in a process of its own, as it needs an option
    const ask = "const vm = require('node:vm'), fs = require('node:fs'); console.log(JSON.stringify(JSON.parse(fs.readFileSync(0, 'utf8')).map(f => { const m = new vm.SourceTextModule(fs.readFileSync(f, 'utf8')); return m.moduleRequests ? m.moduleRequests.map(r => r.specifier) : m.dependencySpecifiers })))"
    const all = JSON.parse(execFileSync(process.execPath, ['--no-warnings', '--experimental-vm-modules', '-e', ask], { input: JSON.stringify(scripts.map(n => got.files.get(n))), encoding: 'utf8', maxBuffer: 1e8 })), map = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(index)[1]).imports; let count = 0
    for (const [k, n] of scripts.entries()) {
      const s = read(source(n)), mine = imports(s); assert.ok(s.whole, `${n} is read to its end`); assert.deepEqual([...new Set(mine.now)].sort(), [...new Set(all[k])].sort(), n)
      for (const name of [...all[k], ...mine.later]) { const key = Object.keys(map).filter(m => m === name || (m.endsWith('/') && name.startsWith(m))).sort((a, b) => b.length - a.length)[0], to = name[0] === '.' ? posix.join(posix.dirname(n), name) : posix.normalize(map[key] + name.slice(key.length)); assert.ok(got.files.has(to), `${n} imports ${name}: ${to}`); count++ }
    }
    assert.ok(count > scripts.length, `${count} imports of ${scripts.length} scripts`); for (const [root, { scripts }] of got.cases) assert.ok(scripts.has(DEEP), `${root} loads ${DEEP}`)
  })
  it('loads one look and leaves the other alone', () => {
    const house = got.cases.get('house/main.js'), tower = got.cases.get('office/main.js'); assert.ok(tower.scripts.has('office/tower.js') && !house.scripts.has('office/tower.js') && house.scripts.has('house/house.js')); assert.deepEqual([...tower.scripts].filter(n => n.startsWith('house/')).filter(n => !PLAIN.has(n)), [], 'the Tower loads nothing of the house')
    for (const n of ['start.js', 'link/link.js', 'screens/looks.js']) assert.ok(got.now.has(n) && !house.scripts.has(n) && !tower.scripts.has(n), `${n} is there in both`); assert.ok(![...got.now].some(n => /^(?:vendor|house|office)\//.test(n)), 'nothing heavy before the page knows its look')
    const files = [...got.files.keys()], light = files.filter(n => n.startsWith('assets/light/')), own = files.filter(n => n.startsWith('assets/house/')); assert.ok(light.length && own.length)
    for (const n of light) assert.ok(tower.files.has(n) && !house.files.has(n), n); for (const n of own) assert.ok(house.files.has(n) && (CARDS.test(n) || !tower.files.has(n)), n)
  })
  it('runs under the office\'s policy', () => {
    const inline = tag => [...index.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))].filter(m => !/\ssrc=/.test(m[1])).map(m => hashOf(m[2])), csp = worldCsp({ id, scripts: inline('script'), styles: inline('style') }, 'https://office.example')
    const rules = new Map(csp.split('; ').map(r => { const [name, ...list] = r.split(' '); return [name, list] }))
    // as a browser reads it: 'self' is the office, an address with a / at its end is a folder
    const may = (kind, a) => (rules.get(kind) ?? rules.get('default-src')).some(s => s === a || (s === "'self'" && a.startsWith('https://office.example/')) || (/^https?:.*\/$/.test(s) && a.startsWith(s)) || (/^wss?:/.test(s) && a.startsWith(`${s}/`)) || (/^(?:data|blob):$/.test(s) && a.startsWith(s)))
    const kinds = { js: ['script-src'], css: ['style-src'], webp: ['img-src', 'connect-src'], png: ['img-src', 'connect-src'], svg: ['img-src'], json: ['connect-src'], bin: ['connect-src'], wasm: ['connect-src'], woff2: ['font-src'], txt: [] }
    for (const n of got.files.keys()) for (const kind of kinds[n.split('.').pop()]) assert.ok(may(kind, at + n), `${kind} lets ${n} in`)
    for (const h of inline('script')) assert.ok(may('script-src', `'sha256-${h}'`)); for (const h of inline('style')) assert.ok(may('style-src', `'sha256-${h}'`)); assert.ok(inline('script').length && inline('style').length, 'the import map and the first style')
    assert.ok(may('img-src', 'data:image/webp;base64,AAAA')); assert.ok(may('connect-src', 'wss://office.example/v0/live')); assert.ok(may('connect-src', 'https://office.example/v0/feed')); if (scripts.some(n => /\bWebAssembly\b/.test(source(n)))) assert.ok(may('script-src', "'wasm-unsafe-eval'"))
    // the lines that make the browser ask for all scripts at once: every one of them, and nothing else (web/public has none)
    // those of a look stand in its own <template>: the browser asks for them when the page has chosen that look
    const link = /<link rel="modulepreload" fetchpriority="low" href="\.\/([^"]+)">/g, named = html => [...html.matchAll(link)].map(m => m[1]), aheads = [...index.matchAll(/<template id="ahead-(\w+)" data-loads="\.\/([^"]+)">([\s\S]*?)<\/template>/g)], links = named(aheads.reduce((s, [all]) => s.replace(all, ''), index)); assert.deepEqual([...links].sort(), [...got.now].sort())
    assert.deepEqual(aheads.map(m => [m[1], m[2]]), [['house', 'house/main.js'], ['tower', 'office/main.js']]); for (const [, , root, html] of aheads) { const l = named(html); assert.deepEqual([...l].sort(), [...got.cases.get(root).scripts].sort(), root); assert.match(l[0], /^vendor\/three\/build\//, root); links.push(...l) }
    for (const n of links) assert.ok(may('script-src', new URL(`./${n}`, at).href), `script-src lets ${n} in`)
    assert.ok(index.indexOf('"importmap"') < index.indexOf('modulepreload') && index.lastIndexOf('modulepreload') < index.search(/<script type="module"/)); assert.doesNotMatch(readFileSync(join(REAL, 'index.html'), 'utf8'), /modulepreload/)
    for (const [kind, a] of [['script-src', 'https://office.example/packs/x.js'], ['script-src', 'https://cdn.example/x.js'], ['script-src', "'unsafe-inline'"], ['script-src', "'unsafe-eval'"], ['style-src', "'unsafe-inline'"], ['connect-src', 'https://cdn.example/x'], ['img-src', 'https://cdn.example/x.webp'], ['frame-src', 'https://office.example/x']]) assert.ok(!may(kind, a), `${kind} does not let ${a} in`)
  })
})
