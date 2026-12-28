// first.mjs <page/?query> [webkit] : how long a first visit takes. Every shader gets a tiny new number, so that no store of old ones helps.
// Writes work/first-<page>.html; without `webkit` open that page in Chrome (tools/first.sh does it).
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const page = process.argv[2].replace(/\/.*/, ''), more = process.argv[2].split('?')[1] ?? '', html = readFileSync(`public/${page}/index.html`, 'utf8'), i = html.indexOf('<title>')
const patch = `<base href="/${page}/"><script>{
const nonce = 1 + (Date.now() % 1e6) * 1e-10, P = GPUDevice.prototype, mod = P.createShaderModule, seen = new Set(); globalThis.count = { all: 0, different: 0, code: 0 }
P.createShaderModule = function (d) { let n = 0; count.all++; if (!seen.has(d.code)) { seen.add(d.code); count.different++; count.code += d.code.length } return mod.call(this, { ...d, code: d.code.replace(/(\\d+\\.\\d{2,})/g, x => n++ < 4 ? (parseFloat(x) * nonce).toPrecision(9).replace(/e.*$/, '') : x) }) } }
</script>`
mkdirSync('work', { recursive: true }); writeFileSync(`work/first-${page}.html`, html.slice(0, i) + patch + html.slice(i))
if (process.argv[3] === 'webkit') {
  const { webkit } = createRequire(import.meta.url)(process.env.PW), b = await webkit.launch({ headless: true }), p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', e => console.log('page: ' + String(e).slice(0, 200)))
  await p.goto(`http://localhost:4320/first-${page}.html?${more}`); await p.waitForFunction(() => globalThis.game?.ready || globalThis.game?.failed, null, { timeout: 90000 }).catch(e => console.log(String(e).slice(0, 100)))
  console.log('webkit', await p.evaluate(() => performance.getEntriesByType('mark').map(m => m.name + ' ' + Math.round(m.startTime)).join(', ') + '; shader texts ' + count.all + ', different ' + count.different + ', ' + Math.round(count.code / 1000) + 'k')); await b.close()
}
