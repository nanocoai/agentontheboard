// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/lines.test.mjs : many lines here are long, and a comment in the middle of one hides everything after it, without
// an error. That once kept the people in the stands from ever jumping, and the winners of a point from clapping hands. So: the end of a
// comment that stands behind code is never a program. In all code that a browser runs: the clubs, the office's page, and what they share.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const TOP = fileURLToPath(new URL('../../', import.meta.url)), SKIP = /(^|\/)(vendor|assets|work|node_modules)(\/|$)/ // vendor: not ours
const files = ['public', 'demo', 'clubs/public', 'clubs/demo'].flatMap(d => readdirSync(TOP + d, { recursive: true }).map(f => `${d}/${f}`)).filter(f => /\.m?js$/.test(f) && !SKIP.test(f))
const program = t => { try { new Function(`async function* f() { ${t} }`); return true } catch { return false } }
const code = t => t.length > 17 && /^(if|for|const|let|this|return|while|[a-z]\w*[.(]|\w+ [+-]?= )/.test(t) && /[=(].*\)/.test(t) && program(t)
// what a comment after code hides
const hidden = line => { for (const m of line.matchAll(/(?<=\S.*)(?<![:'"`\\/])\/\/(?!\/)/g)) { const words = line.slice(m.index + 2).split(/(?<=\s)/); for (let i = 0; i < words.length; i++) { const t = words.slice(i).join('').trim(); if (code(t)) return t } } }

test('no comment hides code', () => {
  assert.ok(files.length > 100, `${files.length} files`); const found = files.flatMap(f => readFileSync(TOP + f, 'utf8').split('\n').map((l, i) => { const t = hidden(l); return t && `${f}:${i + 1} ${t.slice(0, 90)}` }).filter(Boolean)); assert.deepEqual(found, [])
})
test('and the test sees one', () => {
  assert.ok(hidden("f.left -= dt; // (whoever makes room does it softly) if (f.left <= 0) { this.choose(f) }")); assert.ok(hidden('a.turn = 0 // (then they look at us) if (was < CLAP && this.met >= CLAP) this.clapped(a.x, 1.42, a.z)')); assert.ok(!hidden("const a = 1 // one, or two (it depends)")); assert.ok(!hidden("fetch('https://example.org') // the page asks, and waits"))
})
