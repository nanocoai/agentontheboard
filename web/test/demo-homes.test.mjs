// SPDX-License-Identifier: Apache-2.0
// The rooms of the made-up office of the demo (web/demo/office.js and homes.js): do they answer as a real office's do
// (server/src/homes.ts), can the visitor afford a first one, and is what stands in the others there and allowed there?
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { HOUSE } from '../demo/house.js'
import { FOLK } from '../demo/folk.js'
import { HOMES, NEW } from '../demo/homes.js'
import { Office } from '../demo/office.js'
import { Link } from '../public/link/link.js'
import { fits } from './fits.mjs'
const SPEC = JSON.parse(readFileSync(new URL('../../spec/v0/feed.schema.json', import.meta.url), 'utf8')), ROOMS = HOUSE.shop.homes, rest = () => new Promise(r => setTimeout(r))
async function visit(start = '2026-05-06T12:00:00Z') {
  let t = Date.parse(start); const heard = [], office = new Office({ calm: true, house: true, now: () => t, later: () => {} }), link = new Link({ fetch: office.fetch, WebSocket: office.WebSocket, origin: 'http://localhost' }); link.on('event', e => heard.push(e)); await link.open(); await rest(); await rest()
  return { office, link, heard, mine: () => link.feed.homes.you, act: async (type, more) => { const r = await link.act(type, more); await rest(); return r }, later: ms => { t += ms } }
}

test('the visitor can move in at once, and buy a few things for it', async () => {
  for (const start of ['2026-05-06T12:00:00Z', '2026-12-30T03:00:00Z', '2027-01-02T17:00:00Z']) {
    const v = await visit(start); try {
      const { level, coins } = v.link.score(); assert.equal(level.name, 'Dev'); assert.ok(coins >= 590 && coins <= 640, `${coins} coins`); assert.equal(v.mine(), undefined); for (const a of ['buy_home', 'arrange', 'star']) assert.ok(v.link.can(a), a)
      const r = await v.act('buy_home', { size: 'container' }); assert.deepEqual([r.ok, r.coins], [true, coins - 100]); const { since, at, ...room } = v.mine(); assert.deepEqual(room, { size: 'container', wall: 'own', floor: 'own', readme: NEW.readme, things: NEW.things, stars: 0, forks: 0 }); assert.equal(v.heard.at(-1).text, 'You moved into The Container')
      let bought = 0; for (const t of ROOMS.things.filter(t => !t.free && (t.level_min ?? 1) <= 3).sort((a, b) => a.price - b.price)) if (t.price <= v.link.coins) { assert.equal((await v.act('buy', { item: t.id })).ok, true, t.id); bought++ } assert.ok(bought >= 4, `${bought} things`); assert.deepEqual(fits(v.link.feed, SPEC), [])
    } finally { v.link.end('gone') }
  }
})
test('it says yes and no where a real office does, in the same words', async () => {
  const v = await visit(); try {
    const no = async (type, more, code, words) => { const r = await v.act(type, more); assert.deepEqual([r.ok, r.error?.code, r.error?.message], [false, code, words], type) }, yes = async (type, more) => { const r = await v.act(type, more); assert.equal(r.ok, true, `${type}: ${r.error?.message}`) }
    const room = more => { const { wall, floor, readme, things } = v.mine(); return { home: { wall, floor, readme, things, ...more } } }
    await no('arrange', { home: { wall: 'own', floor: 'own', readme: '', things: [] } }, 'not_found', 'You have no room yet.'); await no('buy_home', { size: 'garage' }, 'not_found', 'There is no such room.'); await no('buy_home', { size: 'monolith' }, 'level_too_low', 'You need level 4.'); await yes('buy_home', { size: 'container' }); await no('buy_home', { size: 'container' }, 'already_owned', 'You live there already.')
    await no('buy', { item: 'box-desk' }, 'already_owned', 'You already have this.'); await no('buy', { item: 'mainframe' }, 'level_too_low', 'You need level 4.'); const told = v.heard.length; await yes('buy', { item: 'cactus' }); assert.equal(v.heard.length, told, 'no news of every cactus')
    v.later(60_000); await yes('arrange', room({ wall: 'dark', floor: 'oak', readme: ' It\n works ', things: [['cactus', 0, 0, 0], ['cactus', 32, 24, 7]] })); const { since, at, ...now } = v.mine(); assert.deepEqual(now, { size: 'container', wall: 'dark', floor: 'oak', readme: 'It works', things: [['cactus', 0, 0, 0], ['cactus', 32, 24, 7]], stars: 0, forks: 0 }); assert.ok(at > since)
    await no('arrange', room({ things: [['plant', 4, 4, 0]] }), 'forbidden', 'Big plant is not yours yet.'); await no('arrange', room({ things: [['unicorn', 4, 4, 0]] }), 'not_found', 'There is no such thing.'); await no('arrange', room({ things: [['cactus', 33, 4, 0]] }), 'invalid', 'That stands outside of the room.'); await no('arrange', room({ things: Array(25).fill(['cactus', 1, 1, 0]) }), 'invalid', 'The Container holds 24 things.')
    await no('arrange', room({ wall: 'glass' }), 'not_found', 'There is no such wall.'); await no('arrange', room({ floor: 'grass' }), 'level_too_low', 'Go outside needs level 4.'); for (const things of [[['cactus', 1.5, 4, 0]], [['cactus', -1, 4, 0]], [['cactus', 4, 4, 8]], [['cactus', 4, 4]], 'cactus']) await no('arrange', room({ things }), 'invalid', 'The request is not valid.'); await yes('arrange', room({ readme: ' ' })); assert.equal(v.mine().readme, NEW.readme)
    // a fork and a star
    await no('arrange', room({ from: 'you' }), 'not_found', 'There is no such room.'); await no('arrange', room({ from: 'mila' }), 'not_found', 'There is no such room.'); const { forks, stars } = v.link.feed.homes.cleo; await yes('arrange', room({ from: 'cleo' })); assert.deepEqual([v.mine().from, v.link.feed.homes.cleo.forks], ['cleo', forks + 1]); await yes('arrange', room({ readme: 'mine' })); assert.equal(v.mine().from, 'cleo')
    await no('star', { person: 'you', on: true }, 'invalid', 'You cannot star your own room.'); await no('star', { person: 'mila', on: true }, 'not_found', 'There is no such room.'); await yes('star', { person: 'cleo', on: true }); await yes('star', { person: 'cleo', on: true }); assert.deepEqual([v.link.feed.homes.cleo.stars, v.link.feed.homes.cleo.starred], [stars + 1, true]); await yes('star', { person: 'cleo', on: false }); assert.deepEqual([v.link.feed.homes.cleo.stars, v.link.feed.homes.cleo.starred], [stars, undefined])
    assert.deepEqual(fits(v.link.feed, SPEC), [])
  } finally { v.link.end('gone') }
})
test('the rooms of the others: known things that they own, inside the room, not too many, and nothing above their level', () => {
  const feed = new Office({ calm: true, house: true }).feed(), things = new Map([...ROOMS.things, ...HOUSE.shop.catalog.filter(i => ['desk', 'floor'].includes(i.slot))].map(t => [t.id, t])); assert.deepEqual(Object.keys(feed.homes), Object.keys(HOMES))
  for (const [id, h] of Object.entries(feed.homes)) {
    const size = ROOMS.sizes.find(s => s.id === h.size), level = feed.scores[id]?.level.n; assert.ok(FOLK.some(p => p.id === id && !p.owner), `${id} is a person of folk.js`); assert.ok(size, id); assert.ok(level >= size.level_min, `${id} is level ${level}: too low for ${h.size}`); assert.ok(h.things.length > 0 && h.things.length <= size.things, id); assert.ok(h.readme.length <= 140 && !/\n/.test(h.readme), id)
    for (const s of [[ROOMS.walls, h.wall], [ROOMS.floors, h.floor]]) assert.ok((s[0].find(w => w.id === s[1])?.level_min ?? (s[0].some(w => w.id === s[1]) ? 1 : 99)) <= level, `${id}: ${s[1]}`); if (h.from) assert.ok(feed.homes[h.from] && h.from !== id, id)
    for (const [what, x, z, turn] of h.things) { const t = things.get(what); assert.ok(t, `${id}: ${what}`); assert.ok((t.level_min ?? 1) <= level, `${id} is level ${level}: ${what}`); assert.ok(t.free || feed.shop.inventory[id].owned.includes(what), `${id} owns ${what}`); assert.ok([x, z, turn].every(Number.isInteger) && x >= 0 && z >= 0 && x <= size.wide * 4 && z <= size.deep * 4 && turn >= 0 && turn < 8, `${id}: ${what} at ${x}, ${z}`) }
  }
  // what a new room is like is what the server says
  const yaml = readFileSync(new URL('../../server/catalog/default.yaml', import.meta.url), 'utf8'), start = /\n {2}start: *\[(.*)\]/.exec(yaml)?.[1] ?? yaml.slice(yaml.indexOf('\n  start:')).split(/\n {2}\w/)[1]; for (const l of NEW.things) assert.ok(start.includes(l[0]), l[0]); assert.ok(yaml.includes(NEW.readme))
})
test('one room that changed comes as that room, and the others stay as they are', async () => {
  const v = await visit(); try {
    const { link } = v, { ben, cleo } = link.feed.homes, names = []; link.on('feed', n => names.push([...n])); link.take({ t: 'feed', cursor: link.feed.cursor, patch: { homes: { ben: { ...ben, readme: 'new' }, ada: null } } })
    assert.equal(link.feed.homes.ben.readme, 'new'); assert.equal(link.feed.homes.cleo, cleo); assert.ok(!('ada' in link.feed.homes)); assert.deepEqual(names, [['homes']])
  } finally { v.link.end('gone') }
})
