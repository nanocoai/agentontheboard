// SPDX-License-Identifier: Apache-2.0
// The two looks of the office: which one the page opens with, how one chooses the other, and what one reads in each of them.
//   node --test web/test/looks.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { page } from '../demo/page.mjs'
import { aside } from '../public/screens/looks.js'
const HTML = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8'), KEY = 'aob.tower.screens'
const box = (o = {}) => ({ getItem: k => o[k] ?? null, setItem: (k, v) => { o[k] = String(v) } }), shut = { getItem() { throw new Error('this browser keeps nothing') }, setItem() { throw new Error('this browser keeps nothing') } }
// the first script of a page, in a browser that has only what it needs: how the page is before anything is painted
function opens(html, { search = '', device = box(), visit = box(), hours = 11 } = {}) {
  const [, script] = /<script id="look">([\s\S]*?)<\/script>/.exec(html), sign = /<html [^>]*data-look="(\w+)"/.exec(html)?.[1], names = new Set(), tint = {}, dataset = { ...(sign && { look: sign }) }, document = { title: /<title>([^<]*)/.exec(html)[1], documentElement: { dataset, classList: { add: c => names.add(c) } }, getElementById: id => id === 'tint' ? tint : null }
  runInNewContext(script, { document, location: { search }, localStorage: device, sessionStorage: visit, URLSearchParams, Date: class extends Date { getHours() { return hours } } }); return { ...dataset, house: names.has('house'), title: document.title, tint: tint.content }
}
const chose = look => box({ [KEY]: JSON.stringify({ sound: true, look }) })

test('an office opens as the house; what one chose on this device comes before that, and the address before all', () => {
  assert.deepEqual(opens(HTML), { look: 'house', hour: 'day', house: true, title: 'The office', tint: '#fbf2e5' }); assert.deepEqual(opens(HTML, { device: chose('tower') }), { look: 'tower', house: false, title: 'The Tower', tint: '#1a1626' })
  for (const [search, own, look] of [['', '', 'house'], ['', 'house', 'house'], ['?look=house', 'tower', 'house'], ['?look=tower', 'house', 'tower'], ['?look=tower', '', 'tower'], ['?look=castle', 'tower', 'tower'], ['?look=castle', '', 'house'], ['?look=', 'tower', 'tower'], ['', 'castle', 'house'], ['?floor=3', 'tower', 'tower'], ['?floor=3', '', 'house'], ['?plan=huge', '', 'tower'], ['?plan=huge', 'house', 'tower'], ['?plan=huge&look=house', '', 'house']]) { const p = opens(HTML, { search, device: chose(own) }); assert.equal(p.look, look, `${search} ${own}`); assert.equal(p.house, look === 'house'); assert.equal(p.page, undefined, 'an office has one page for both') }
})
test('the house opens with its name beside it: the same way from the middle in every wide window, and the first pictures fit', () => {
  const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 2e-3, `${a} instead of ${b}`)); for (const [w, h] of [[1920, 1080], [1440, 900], [1024, 768], [2560, 1080], [844, 390]]) { const [x, y] = aside(w, h); near([x * w / h, y], [-0.2133, 0]) }
  // upright: the picture is 390 x 844, cut from the middle. What a phone's window has under the house for its buttons is a smaller part of a tablet's
  near(aside(390, 844), [0, 0]); near(aside(820, 1180), [0, 0.0302]); near(aside(390, 664), [0, 0.0163]); near(aside(360, 800), [0, 0])
})
test('a browser that keeps nothing, or something broken, still opens', () => {
  for (const device of [shut, undefined, box({ [KEY]: 'no JSON' }), box({ [KEY]: 'null' }), box({ [KEY]: '[]' }), box({ [KEY]: '{"look":7}' })]) assert.equal(opens(HTML, { device, visit: shut }).look, 'house'); assert.equal(opens(HTML, { device: shut, visit: shut, search: '?look=tower' }).look, 'tower'); for (const look of ['house', 'tower']) assert.equal(opens(page(HTML, { look }), { visit: shut }).look, look)
})
test('the house is light by day and dark in the evening, by the clock of whoever looks or as the address says', () => {
  for (const [hours, hour, tint] of [[6, 'evening', '#344479'], [7, 'day', '#fbf2e5'], [17, 'day', '#fbf2e5'], [18, 'evening', '#344479'], [23, 'evening', '#344479']]) { const p = opens(HTML, { hours }); assert.equal(p.hour, hour, `${hours} h`); assert.equal(p.tint, tint) } assert.equal(opens(HTML, { hours: 11, search: '?hour=evening' }).hour, 'evening'); assert.equal(opens(HTML, { hours: 23, search: '?hour=day' }).hour, 'day'); assert.equal(opens(HTML, { hours: 11, search: '?hour=noon' }).hour, 'day'); assert.equal(opens(HTML, { hours: 23, search: '?look=tower' }).hour, undefined, 'the Tower has one light')
})
test('"Walk in" has a page for each look: the address comes first, then what one chose in this visit, then the page\'s own', () => {
  const now = look => box({ 'aob.look': look }), title = { house: 'Walk in: The office', tower: 'Walk in: The Tower' }
  for (const own of ['house', 'tower']) { const html = page(HTML, { look: own }); assert.ok(html.includes(`<html lang="en" data-look="${own}">`) && html.includes(`<title>${title[own]}</title>`) && html.includes(`<meta property="og:title" content="${title[own]}">`), own)
    for (const [search, visit, look] of [['', box(), own], ['', now('house'), 'house'], ['', now('tower'), 'tower'], ['?look=house', now('tower'), 'house'], ['?look=tower', now('house'), 'tower'], ['?look=castle', box(), own], ['', now('castle'), own]]) { const p = opens(html, { search, visit }); assert.deepEqual([p.look, p.house, p.title, p.page], [look, look === 'house', title[look], own], `${own}/${search}`) }
    assert.equal(opens(html, { device: chose(own === 'house' ? 'tower' : 'house') }).look, own, 'what this device keeps is for offices')
    for (const [hours, hour] of [[11, 'evening'], [23, 'day']]) { const p = opens(html, { hours, search: `?look=house&hour=${hour}` }); assert.deepEqual([p.look, p.hour], ['house', hour], 'the web page says which light its own lamp shows') } }
  assert.equal(opens(page(HTML), { hours: 11, search: '?hour=evening' }).hour, 'evening')
  assert.equal(opens(page(HTML)).look, 'house')
})
test('who chooses the other look sees it: the page opens again at an address that says nothing against it, and the choice is kept where it belongs', async () => {
  const went = [], root = { dataset: {}, classList: { contains: () => true } }, had = Object.fromEntries(['document', 'location', 'sessionStorage'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)])), put = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true })
  try {
    put('document', { documentElement: root }); const { at, choice, choose, visit } = await import('../public/screens/looks.js'), from = href => put('location', { href, reload: () => went.push('again'), replace: to => went.push(to) }), office = (kept = true) => ({ look: '', kept })
    assert.equal(choice(), false, 'a club or a class has one look'); root.dataset.look = 'house'; assert.equal(choice(), true); assert.equal(visit(), false)
    assert.equal(at('https://a.example/world/12/?look=house&floor=3&view=near&tv=1&lang=de#x', 'tower'), 'https://a.example/world/12/?tv=1&lang=de#x'); assert.equal(at('https://a.example/world/?floor=3', 'tower', false), 'https://a.example/world/?look=tower')
    from('https://a.example/world/12/'); let s = office(); choose('tower', s); assert.equal(s.look, 'tower'); from('https://a.example/world/12/?look=house&floor=2'); choose('tower', office()); from('https://a.example/world/12/'); choose('tower', office(false)); assert.deepEqual(went.splice(0), ['again', 'https://a.example/world/12/', 'https://a.example/world/12/?look=tower'])
    const o = {}; put('sessionStorage', box(o)); root.dataset.page = 'house'; assert.equal(visit(), true); s = office(); from('https://a.example/house/?look=house'); choose('tower', s); assert.equal(s.look, '', 'an office on this device stays as it was'); assert.deepEqual(o, { 'aob.look': 'tower' }); put('sessionStorage', shut); from('https://a.example/house/'); choose('tower', s); assert.deepEqual(went, ['https://a.example/house/', 'https://a.example/house/?look=tower'])
  } finally { for (const [k, d] of Object.entries(had)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k] }
})
