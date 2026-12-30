// SPDX-License-Identifier: Apache-2.0
// node web/tools/check.mjs : is every script of the page written without mistakes, and does every import find its file and its name?
// (`node --check x.js` alone lets mistakes in modules pass, so each file is read as a module here.)
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
if (!vm.SourceTextModule) { try { process.stdout.write(execFileSync(process.execPath, ['--no-warnings', '--experimental-vm-modules', fileURLToPath(import.meta.url)])) } catch (e) { process.stdout.write(e.stdout ?? ''); process.exit(1) } process.exit(0) }
const web = join(dirname(fileURLToPath(import.meta.url)), '..'), bad = [], given = new Map()
const all = (d, up = '') => existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === 'vendor' ? [] : e.isDirectory() ? all(join(d, e.name), `${up}${e.name}/`) : e.name.endsWith('.js') ? [`${up}${e.name}`] : []) : []
// The pages: folders that lie one over the other as they are served, a later one wins. "Walk in" and "Try it" (demo/) lie beside the
// page's own folders where they are used (site/build.mjs). A club's page takes from the Tower's what it has not itself, so only its own
// files are looked at again.
const PAGES = [{ of: 'web', layers: [['', 'public'], ['demo/', 'demo']], own: 0 }, { of: 'web/clubs', layers: [['', 'public'], ['', 'clubs/public'], ['demo/', 'clubs/demo']], own: 1 }]
const names = src => { const out = new Set(); for (const m of src.matchAll(/(?:^|[;}] *)export\s+(?:async\s+)?(?:class|function\*?)\s+([\w$]+)/gm)) out.add(m[1]); for (const m of src.matchAll(/(?:^|[;}] *)export\s+(?:const|let|var)\s+(.*)$/gm)) for (const q of m[1].matchAll(/(?:^|,\s*)([\w$]+)\s*=(?!=)/g)) out.add(q[1]); for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) for (const p of m[1].split(',')) { const q = p.trim().split(/\s+as\s+/); if (q[0]) out.add((q[1] ?? q[0]).trim()) } return out }
let count = 0
for (const { of, layers, own } of PAGES) {
  const at = new Map(), mine = new Set(); layers.forEach(([up, dir], n) => { for (const f of all(join(web, dir))) { at.set(up + f, join(web, dir, f)); if (n >= own) mine.add(up + f) } })
  const there = t => at.has(t) || layers.some(([up, dir]) => t.startsWith(up) && existsSync(join(web, dir, t.slice(up.length)))), gives = t => { const f = at.get(t); if (f && !given.has(f)) given.set(f, names(readFileSync(f, 'utf8'))); return f && given.get(f) }
  for (const f of mine) {
    const src = readFileSync(at.get(f), 'utf8'); count++
    try { new vm.SourceTextModule(src, { identifier: f }) } catch (e) { const line = (e.stack ?? '').split('\n')[0].match(/:(\d+)$/)?.[1]; bad.push(`${of}: ${f}: ${e.message} ${line ? 'in line ' + line : ''}`) }
    // smoothstep from high to low is undefined in WebGL 2, and some browsers refuse it: smoothstep(low, high, x).oneMinus() is the same (the clubs still have some)
    if (own === 0) for (const m of src.matchAll(/\bsmoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*[,)]/g)) if (+m[1] >= +m[2]) bad.push(`${of}: ${f}: ${m[0]} ...) goes from high to low`)
    for (const m of src.matchAll(/(?:^|\n|;)\s*(?:import|export)\s+(?:[\w$]+\s*,?\s*)?(?:\*\s+as\s+[\w$]+\s*)?(?:\{([^}]*)\})?\s*(?:from\s*)?'(\.[^']+)'/g)) {
      const t = posix.join(posix.dirname(f), m[2]); if (!there(t)) { bad.push(`${of}: ${f}: there is no ${m[2]}`); continue }
      const got = gives(t); if (got) for (const p of (m[1] ?? '').split(',')) { const q = p.trim().split(/\s+as\s+/)[0]; if (q && !got.has(q)) bad.push(`${of}: ${f}: ${m[2]} gives no ${q}`) }
    }
  }
}
console.log(bad.join('\n') || `${count} scripts fine`); process.exitCode = bad.length ? 1 : 0
