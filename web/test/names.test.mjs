// SPDX-License-Identifier: Apache-2.0
// node --test web/test/names.test.mjs : a state that a script writes on the page's body ("open", "paused") is no name of a thing. A
// coin that flies in the shop and a page whose people fly would both be ".fly", and the coin's style would make the whole page as small as
// a coin.
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { it } from 'node:test'
const SCRIPTS = ['../public/office/', '../public/engine/', '../public/screens/', '../demo/'], STYLES = ['../public/screens/', '../public/engine/', '../demo/']
const read = (dirs, kind) => dirs.flatMap(d => readdirSync(new URL(d, import.meta.url), { recursive: true }).filter(n => n.endsWith(kind)).map(n => [n, readFileSync(new URL(d + n, import.meta.url), 'utf8')]))
// every rule as [selector, what it says], also those inside of @media
const rulesOf = css => [...css.replace(/\/\*.*?\*\//gs, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, names, says]) => names.split(/,(?![^(]*\))/).map(n => [n.trim(), says]))
it('a state of the page has no name of a thing', () => {
  const states = new Set(read(SCRIPTS, '.js').flatMap(([, js]) => [...js.matchAll(/document\.body\.classList\.(?:add|toggle)\(([^)]*)/g)].flatMap(([, a]) => [...a.matchAll(/'([\w-]+)'/g)].map(m => m[1])))); assert.ok(states.has('open') && states.has('paused'), 'the states are found')
  const wrong = read(STYLES, '.css').flatMap(([file, css]) => rulesOf(css).filter(([name, says]) => { const m = /^\.([\w-]+)(?::[\w-]+(?:\([^)]*\))?)*$/.exec(name); return m && states.has(m[1]) && says.split(';').some(s => s.trim() && !s.trim().startsWith('--')) }).map(([name]) => `${file}: ${name}`))
  assert.deepEqual(wrong, [], 'a style of a thing that also meets the whole page')
})
