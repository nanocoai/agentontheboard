// SPDX-License-Identifier: Apache-2.0
// The rooms of the made-up people of "Walk in" (demo/office.js reads this file): who has one, and what stands in it.
//
//   '<a person of folk.js>': { size, days, xp, wall, floor, readme, things, stars, forks?, from? }
//     days: since when they have it. xp: what they had earned before the two weeks that the office tells of (its levels say who
//     may have which size and which thing). things: [thing, x, z, turn], as in the feed (spec/docs/homes.md): x to the right and
//     z to the front in quarter metres, from the back left corner to the middle of the thing; turn in eighths. What stands there
//     is theirs. stars: how many. from: whose room it is a fork of. forks: how many more there are than one can visit
//
// web/test/demo-homes.test.mjs holds all of it against the shop. NEW is what a new room is like, as the server has it
// (server/catalog/default.yaml, homes: readme and start). The rules of a room are at the end.
import { HOUSE } from './house.js'
export const NEW = { readme: 'There is no place like 127.0.0.1', things: [['box-desk', 16, 11, 0], ['folding-chair', 16, 8, 0], ['todo', 21, 0, 0]] }
export const HOMES = {
  ben: {
    size: 'container', days: 41, xp: 210, wall: 'ply', floor: 'concrete', readme: 'Works in here. Did you try it outside?', stars: 9, forks: 1,
    things: [['rope-desk', 16, 6, 0], ['enter', 16, 11, 4], ['my-machine', 6, 0, 0], ['rack', 29, 4, 0], ['cone', 28, 20, 1], ['pizza-box', 14, 6, 1], ['pizza-box', 6, 20, 3], ['pizza-box', 7, 18, 5], ['cactus', 3, 21, 0]]
  },
  cleo: {
    size: 'container', days: 23, xp: 190, wall: 'plaster', floor: 'oak', readme: 'Please take off your shoes and your deadlines', stars: 14, forks: 2,
    things: [['rug', 16, 13, 0], ['cloud-bed', 24, 6, 0], ['plant', 3, 3, 0], ['plant', 3, 20, 2], ['plant', 29, 20, 4], ['lamp-xl', 9, 5, 1], ['paper', 14, 16, 1], ['paper', 18, 19, 4], ['paper', 12, 12, 6], ['duck-xl', 10, 16, 1]]
  },
  ada: {
    size: 'monolith', days: 64, xp: 720, wall: 'blueprint', floor: 'carpet', readme: 'One big room. We will split it up next quarter.', stars: 21,
    things: [['mainframe', 12, 3, 0], ['mainframe', 28, 3, 0], ['board', 45, 0, 0], ['sofa-keys', 42, 20, 5], ['pizza-table', 28, 20, 0], ['enter', 21, 20, 2], ['enter', 35, 20, 6], ['fireplace', 6, 32, 1], ['gong', 50, 30, 7], ['tree', 6, 14, 0], ['collector', 40, 31, 3]]
  },
  eve: {
    size: 'cloud', days: 12, xp: 1900, wall: 'moss', floor: 'grass', readme: 'High up, and always a little rain', stars: 33,
    things: [['aquarium', 20, 4, 0], ['fossil', 58, 6, 0], ['duck-pool', 40, 26, 0], ['loop', 16, 32, 1], ['cloud-bed', 70, 34, 6], ['coffee-tank', 6, 14, 2], ['cable-throne', 40, 8, 0], ['tree', 74, 14, 0], ['tree', 6, 42, 3], ['swing', 58, 36, 5], ['teapot', 30, 40, 3], ['cone', 50, 18, 0]]
  }
}
// ---- the rules of a room, as in server/src/homes.ts and in its words, for every office that lives in a page (demo/office.js, and our own
// team's). no(code, message) throws. They change nothing: each gives back what is new
const ROOMS = HOUSE.shop.homes
/** Moving in, or on to a bigger one: which size, and what it costs. Who has a room already pays the difference. */
export function moving(home, id, level, no) {
  const { sizes } = ROOMS, to = sizes.findIndex(s => s.id === id), size = sizes[to] ?? no('not_found', 'There is no such room.'), is = sizes.findIndex(s => s.id === home?.size), had = sizes[is]
  if (had && to <= is) no('already_owned', to === is ? 'You live there already.' : 'You have a bigger one already.'); if ((size.level_min ?? 1) > level) no('level_too_low', `You need level ${size.level_min}.`); return { size, had, price: size.price - (had?.price ?? 0) }
}
/** The room after that: a new one as NEW has it, a bigger one with everything that stood in the old one. */
export const moved = (home, size, at) => home ? { ...home, size: size.id, at } : { size: size.id, since: at, at, wall: ROOMS.walls[0].id, floor: ROOMS.floors[0].id, readme: NEW.readme, things: NEW.things.map(l => [...l]) }
/** What may stand in a room: its furniture, and what one can own for a desk. */
export const standing = id => ROOMS.things.find(t => t.id === id) ?? HOUSE.shop.catalog.find(i => i.id === id && ['desk', 'floor'].includes(i.slot))
/** The room as somebody wants it now (h: the action's `home`). owns: whether a thing is theirs; lives: whether somebody else has a room. */
export function arranged(was, h, { level, owns, lives, at }, no) {
  if (!was) no('not_found', 'You have no room yet.'); const size = ROOMS.sizes.find(s => s.id === was.size) ?? ROOMS.sizes[0], from = h?.from ?? was.from; if (!Array.isArray(h?.things) || String(h.readme ?? '').length > 140) no('invalid', 'The request is not valid.')
  for (const [what, list] of [['wall', ROOMS.walls], ['floor', ROOMS.floors]]) { const s = list.find(s => s.id === h[what]) ?? no('not_found', `There is no such ${what}.`); if (s.id !== was[what] && (s.level_min ?? 1) > level) no('level_too_low', `${s.name} needs level ${s.level_min}.`) }
  if (h.things.length > size.things) no('invalid', `${size.name} holds ${size.things} things.`)
  for (const l of h.things) {
    const [id, x, z, turn, ...more] = Array.isArray(l) ? l : []; if (more.length || ![x, z, turn].every(n => Number.isInteger(n) && n >= 0) || turn > 7) no('invalid', 'The request is not valid.'); if (x > size.wide * 4 || z > size.deep * 4) no('invalid', 'That stands outside of the room.')
    const it = standing(id) ?? no('not_found', 'There is no such thing.'); if (!it.free && !owns(id)) no('forbidden', `${it.name} is not yours yet.`)
  }
  if (from !== was.from && !lives(from)) no('not_found', 'There is no such room.'); return { ...was, at, wall: h.wall, floor: h.floor, readme: String(h.readme ?? '').replace(/\s+/g, ' ').trim() || NEW.readme, things: h.things.map(l => [...l]), ...(from && { from }) }
}
