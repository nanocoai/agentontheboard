// SPDX-License-Identifier: Apache-2.0
// node web/tools/check.mjs : is every script of the page written without mistakes, and does every import find its file and its name?
// (`node --check x.js` alone lets mistakes in modules pass, so each file is read as a module here.)
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
if (!vm.SourceTextModule) { try { process.stdout.write(execFileSync(process.execPath, ['--no-warnings', '--experimental-vm-modules', fileURLToPath(import.meta.url)])) } catch (e) { process.stdout.write(e.stdout ?? ''); process.exit(1) } process.exit(0) }
const root = join(dirname(fileURLToPath(import.meta.url)), '../public'), bad = [], given = new Map()
const all = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === 'vendor' ? [] : e.isDirectory() ? all(join(d, e.name)) : e.name.endsWith('.js') ? [join(d, e.name)] : [])
// "Walk in" (demo/) lies beside the page's own folders where it is used, as demo/ (site/build.mjs): its imports are read from there
const own = join(root, 'demo') + sep, at = f => f.startsWith(own) ? join(root, '../demo', f.slice(own.length)) : f, files = [...all(root), ...all(join(root, '../demo')).map(f => own + relative(join(root, '../demo'), f))]
const names = src => { const out = new Set(); for (const m of src.matchAll(/^export\s+(?:async\s+)?(?:class|function\*?)\s+([\w$]+)/gm)) out.add(m[1]); for (const m of src.matchAll(/^export\s+(?:const|let|var)\s+(.*)$/gm)) for (const q of m[1].matchAll(/(?:^|,\s*)([\w$]+)\s*=(?!=)/g)) out.add(q[1]); for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) for (const p of m[1].split(',')) { const q = p.trim().split(/\s+as\s+/); if (q[0]) out.add((q[1] ?? q[0]).trim()) } return out }
for (const f of files) { const src = readFileSync(at(f), 'utf8'); given.set(f, names(src)); try { new vm.SourceTextModule(src, { identifier: relative(root, f) }) } catch (e) { bad.push(`${relative(root, f)}: ${e.message} ${(e.stack ?? '').split('\n')[0].match(/:(\d+)$/)?.[1] ? 'in line ' + e.stack.split('\n')[0].match(/:(\d+)$/)[1] : ''}`) } }
for (const f of files) for (const m of readFileSync(at(f), 'utf8').matchAll(/(?:^|\n|;)\s*(?:import|export)\s+(?:[\w$]+\s*,?\s*)?(?:\*\s+as\s+[\w$]+\s*)?(?:\{([^}]*)\})?\s*(?:from\s*)?'(\.[^']+)'/g)) { const t = join(dirname(f), m[2]); if (!existsSync(at(t))) { bad.push(`${relative(root, f)}: there is no ${m[2]}`); continue } const got = given.get(t); if (got) for (const p of (m[1] ?? '').split(',')) { const q = p.trim().split(/\s+as\s+/)[0]; if (q && !got.has(q)) bad.push(`${relative(root, f)}: ${m[2]} gives no ${q}`) } }
console.log(bad.join('\n') || `${files.length} scripts fine`); process.exitCode = bad.length ? 1 : 0
