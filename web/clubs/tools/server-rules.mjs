// SPDX-License-Identifier: Apache-2.0
// node web/clubs/tools/server-rules.mjs [--check] : the Office Server runs the very same rules as the page. It cannot read
// them from web/ (its image and a hosted world have only server/), so it has copies, and this makes them. --check only says
// whether they are the same (server/test/court-rules.test.ts looks too).
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
export const FILES = ['line.js', 'padel.js', 'soccer.js']
const root = fileURLToPath(new URL('../../..', import.meta.url)), from = `${root}web/clubs/public/play/`, to = `${root}server/src/court/rules/`, read = f => { try { return readFileSync(f, 'utf8') } catch { return '' } }
const version = text => /\bVERSION = '([^']+)'/.exec(text)?.[1], check = process.argv.includes('--check'); let wrong = 0
for (const f of FILES) {
  const page = read(from + f), server = read(to + f); if (!page) { console.error(`${from + f} is not there`); process.exit(1) } if (page === server) continue
  if (check) { wrong++; console.error(`server/src/court/rules/${f} is not the page's ${f}: run node web/clubs/tools/server-rules.mjs`); continue }
  writeFileSync(to + f, page); console.log(`${f}: copied`)
  // pages that are open already have the old numbers: only another VERSION tells them so
  if (server && version(page) && version(page) === version(server)) console.log(`  its VERSION is still ${version(page)}. When a number in it changed since the last release, give it a new one`)
}
if (wrong) process.exit(1); console.log('the server has the same rules as the page')
