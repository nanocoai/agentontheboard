// SPDX-License-Identifier: Apache-2.0
// The containers in the garden (public/home/yard.js): who has one there, and that nothing is made when nobody has.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
// (the page finds three.js by its import map)
const web = new URL('../public/', import.meta.url), map = Object.entries(JSON.parse(readFileSync(new URL('index.html', web), 'utf8').match(/<script type="importmap">([^<]*)/)[1]).imports); registerHooks({ resolve: (name, at, next) => { const [k, to] = map.find(([k]) => k === name || k.endsWith('/') && name.startsWith(k)) ?? []; return next(k ? new URL(to + name.slice(k.length), web).href : name, at) } })
globalThis.location ??= new URL('http://office.test/world/'); globalThis.document ??= { body: { dataset: {} }, documentElement: { style: {} }, querySelector: () => null, getElementById: () => null }; globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} }); globalThis.localStorage ??= { getItem: () => null, setItem() {} }
const { Yard } = await import('../public/home/yard.js')
const office = (homes, me = null, people = Object.keys(homes)) => ({ link: { me, feed: { homes }, person: id => people.includes(id) || id === me ? { id, name: id } : null }, house: { n: 3 }, game: {}, office: null })
const yard = s => Object.assign(Object.create(Yard.prototype), { s, rows: 9, list: [{ id: 'was' }], sign: 'was', job: null, spot_: () => ({ x: 1, z: 2 }), made: [], async make(list) { this.made.push(list.map(q => q.id)) } })
test('nobody has a room and nobody is signed in: nothing is made', async () => { const y = yard(office({})); y.look(); await y.job; assert.deepEqual([y.made, y.list, y.sign], [[], [], '']) })
test('whoever is signed in sees where theirs could stand', async () => { const y = yard(office({}, 'ada')); y.look(); await y.job; assert.deepEqual(y.made, [['']]) })
test('the one with the most stars comes first', async () => { const home = stars => ({ stars, since: '2020-01-01T00:00:00Z', at: '2020-01-01T00:00:00Z' }), y = yard(office({ ben: home(1), cleo: home(4) })); y.look(); await y.job; assert.deepEqual(y.made, [['cleo', 'ben']]) })
