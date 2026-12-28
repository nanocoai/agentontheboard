// cold.mjs <page/> : how long WebKit needs for each shader on a first visit. Every shader gets a tiny new number, so no store of old ones helps.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const { webkit } = createRequire(import.meta.url)(process.env.PW), page = process.argv[2].replace(/\/.*/, ''), more = process.argv[2].split('?')[1] ?? '', html = readFileSync(`public/${page}/index.html`, 'utf8')
const patch = `<base href="/${page}/"><script>
window.T0 = performance.now(); window.made = []; const nonce = 1 + (Date.now() % 1e6) * 1e-10, P = GPUDevice.prototype, mod = P.createShaderModule, A = P.createRenderPipelineAsync, S = P.createRenderPipeline; let chain = Promise.resolve()
P.createShaderModule = function (d) { let n = 0; const m = mod.call(this, { ...d, code: d.code.replace(/(\\d+\\.\\d{2,})/g, x => n++ < 4 ? (parseFloat(x) * nonce).toPrecision(9).replace(/e.*$/, '') : x) }); m.long = d.code.length; return m }
const size = d => Math.round(((d.fragment?.module.long ?? 0) + d.vertex.module.long) / 1000) + 'k'
P.createRenderPipelineAsync = function (d) { const r = chain.then(() => { const t = performance.now(); return A.call(this, d).then(p => { made.push([Math.round(performance.now() - t), d.label, size(d), 'async']); return p }) }); chain = r.catch(() => {}); return r }
P.createRenderPipeline = function (d) { const t = performance.now(), p = S.call(this, d); made.push([Math.round(performance.now() - t), d.label, size(d), 'now']); return p }
</script>`
mkdirSync('work', { recursive: true }); const i = html.indexOf('<title>'); writeFileSync(`work/cold-${page}.html`, html.slice(0, i) + patch + html.slice(i))
const b = await webkit.launch({ headless: true }), p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', e => console.log('page: ' + String(e).slice(0, 200)))
await p.goto(`http://localhost:4320/cold-${page}.html?${more}`); await p.waitForFunction(() => globalThis.game?.ready || globalThis.game?.failed, null, { timeout: 90000 }).catch(e => console.log(String(e).slice(0, 100)))
console.log(await p.evaluate(() => { const names = {}; globalThis.game?.scene.traverse(o => { if (o.material) names[o.material.id] = (names[o.material.id] ? names[o.material.id] + '/' : '') + (o.name || o.parent?.name || o.type) }); const m = [...made].sort((a, b) => b[0] - a[0]); return performance.getEntriesByType('mark').map(m => m.name + ' ' + Math.round(m.startTime)).join(', ') + '\n' + made.length + ' shaders, together ' + made.reduce((a, b) => a + b[0], 0) + ' ms, code ' + made.reduce((a, b) => a + parseInt(b[2]), 0) + 'k\n' + m.slice(0, 26).map(r => r[0] + ' ms ' + r[1] + ' ' + (names[/_(\d+)$/.exec(r[1])?.[1]] ?? '').slice(0, 40) + ' ' + r[2] + ' ' + r[3]).join('\n') }))
await b.close()
