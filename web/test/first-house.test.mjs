// SPDX-License-Identifier: Apache-2.0
// The first picture of the house stands where the house itself stands a moment later, in windows of every shape: the numbers in screens/house.css
// (#first) against the ones of the eye (house/eye.js). Whoever changes one of the two sees here by how many points it would jump. No browser.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { aside } from '../public/screens/looks.js'
const web = new URL('../public/', import.meta.url), read = name => readFileSync(new URL(name, web), 'utf8'), { sin, cos, tan, PI, abs, min, max } = Math
// (the modules are found as the page finds them)
const { imports } = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(read('index.html'))[1]); registerHooks({ resolve(name, at, next) { const k = Object.keys(imports).find(k => k === name || k.endsWith('/') && name.startsWith(k)); return next(k ? new URL(imports[k] + name.slice(k.length), web).href : name, at) } })
const put = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true }); put('location', { search: '' }); put('matchMedia', () => ({ matches: false, addEventListener() {} })); put('document', { body: { classList: { contains: () => false } }, documentElement: { dataset: {}, classList: { contains: () => true } } })
const { Eye } = await import('../public/house/eye.js'), CSS = read('screens/house.css').split('\n')

// where the lower left corner of a house with six floors and the top of its garden at the right are, in a window of w x h
function real(w, h) {
  put('innerWidth', w); put('innerHeight', h); const off = aside(w, h), { to, a, b, r, lens } = new Eye({ camera: {}, view: { aside: off } }, { n: 6 }).view('house'), look = [sin(a) * cos(b), sin(b), cos(a) * cos(b)], right = [cos(a), 0, -sin(a)], up = [-sin(a) * sin(b), cos(b), -cos(a) * sin(b)]
  return [[-10, 0, 10], [15, 39, -7]].map(([x, y, z]) => { const dot = q => (x - to.x) * q[0] + (y - to.y) * q[1] + (z - to.z) * q[2], k = h / 2 / tan(lens * PI / 360) / (r - dot(look)); return [w / 2 + dot(right) * k - off[0] * w, h / 2 - dot(up) * k - off[1] * h] })
}
// and where the first picture shows them. What house.css says for this window: a rule can use the ones above it
function first(w, h) {
  const tall = w * 11 <= h * 10, rules = tall ? ['(max-aspect-ratio: 10/11)', ...(w >= 700 ? ['(max-aspect-ratio: 10/11) and (min-width: 700px)'] : [])] : h < 520 ? ['(min-aspect-ratio: 10/11) and (max-height: 519px)'] : [], says = {}
  for (const q of rules) { const l = CSS.find(l => l.startsWith(`@media ${q} {`)); assert.ok(l, q); for (const [, name, v] of l.matchAll(/(--[a-z]+): ([^;}]+)/g)) says[name] = v; for (const [, name, v] of /#first img \{([^}]*)\}/.exec(l)[1].matchAll(/(left|top): ([^;}]+)/g)) says[name] = v }
  const of = (v, own) => { while (/var\(/.test(v)) v = v.replace(/var\((--[a-z]+)\)/g, (_, n) => `(${says[n]})`); return new Function('min', 'max', 'clamp', `return ${v.replaceAll('calc', '').replace(/([\d.]+)(%|vw|vh|px)/g, (_, n, u) => `(${n * ({ '%': own, vw: w, vh: h }[u] ?? 100) / 100})`)}`)(min, max, (a, x, b) => max(a, min(x, b))) }
  const from = tall ? [690, 844] : [1920, 1080] /* tools/first-pic.sh */, seen = says['--seen'] ? of(says['--seen'], h) : h, k = seen / from[1], x = tall ? of(says.left, w) : w / 2 + of(says.left ?? '0px', w), y = tall ? of(says.top, h) : of(says.top ?? '0px', h) + seen / 2
  return real(...from).map(([px, py]) => [x + (px - from[0] / 2) * k, y + (py - from[1] / 2) * k])
}
test('the first picture stands where the house will stand: phones, tablets and wide windows', () => {
  for (const [w, h, most] of [[390, 844, 1], [360, 800, 1], [390, 664, 3], [430, 932, 2], [320, 568, 3], [820, 1180, 2], [768, 1024, 2], [1024, 1366, 3], [844, 390, 3], [932, 430, 3], [667, 375, 4], [640, 360, 4], [740, 360, 4], [1024, 768, 1], [1280, 720, 1], [1440, 900, 1], [1920, 1080, 1], [2560, 1080, 1]]) {
    const p = first(w, h), q = real(w, h), off = p.map((v, i) => v.map((x, j) => +(x - q[i][j]).toFixed(1))); assert.ok(off.flat().every(v => abs(v) <= most), `${w} x ${h}: it would jump by ${off.join(' and ')} points`)
  }
})
