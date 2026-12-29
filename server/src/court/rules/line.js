// SPDX-License-Identifier: Apache-2.0
// What goes over the line of a live game: the same words for the page (live.js) and for the server, which has a copy of this
// file as it has one of the rules. The server plays every step and says with which hands; a page plays the same steps with
// the same hands, so it has the very same game. The whole game goes out only twice a second, and when somebody comes or goes.
//
// { t: 'play', op, … } on the club's line (link/link.js):
//   to the server     join { v: version(rules), room, count, side, away }    h { k, r, l: [[step, hand of my first seat, second]…] }
//                     mood { k }    seat { seat }    more { seat }    less    leave
//   from the server   hello { room, id, seats, tick, game, hands, able, level }    now { tick, h: [[0…2, seat, hand]…], e, game, hands, able, log }
//                     people { list: [{ person, seats }] }    mood { seat, k }    over { result: { side, score, best }, coins }    wait { until, here, away }
//                     no { code: 'full' | 'old' | 'busy' | 'forbidden' | 'unavailable' | 'nobody' | 'gone' | 'lost', message }
//   h     what changed in my hands up to my step k; r: the last word that I have
//   now   three steps, up to `tick`: the hands that changed in each of them; e: how many steps too early my hands come;
//         game, hands, able: the whole of it after these steps; log: what surely happened in words that I missed
//   wait  a bet begins when both are here and look. here: the other one's id, once they are here too; away: they do not look. In join:
//         nobody looks at my page now
export const HZ = 60, WORD = 3, WHOLE = 30 // steps in a second, in a word, and from one whole game to the next
export const SILENT = 150 // so many steps nobody hears from somebody: a robot plays for them until they are back
const LINE = 1 // another number whenever the words above change
export const version = rules => `${rules.VERSION}.${LINE}`
// for JSON.stringify: a tenth of a millimetre is enough. Whoever sends a game goes on from what it sent (rules.load)
export const thin = (key, v) => typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e4) / 1e4 : v

// Hands in few letters: { x: 0.5, z: -1, hit: true, lob: false } is [50, -100, 1], and 0 is a robot.
//   tidy(hand)   as the server will play it: only what the rules know, sticks in hundredths. The page plays with the same
//   pack(hand)   unpack(what came)   buttons(hands)   the same text as long as no button changes
export const hands = rules => {
  const probe = rules.clean({}), names = Object.keys(probe), sticks = names.filter(n => typeof probe[n] === 'number'), buttons = names.filter(n => typeof probe[n] === 'boolean')
  const tidy = hand => { const h = rules.clean(hand); for (const n of sticks) h[n] = Math.round(h[n] * 100) / 100 + 0; return h }, bits = h => buttons.reduce((b, n, i) => h[n] ? b | 1 << i : b, 0)
  return {
    tidy, pack: h => h ? [...sticks.map(n => Math.round(h[n] * 100) + 0), bits(h)] : 0,
    unpack: a => { if (!Array.isArray(a)) return null; const h = {}; sticks.forEach((n, i) => { h[n] = typeof a[i] === 'number' ? a[i] / 100 : 0 }); buttons.forEach((n, i) => { h[n] = (a[sticks.length] >> i & 1) === 1 }); return tidy(h) },
    buttons: l => l.map(h => h ? bits(h) : '').join()
  }
}
