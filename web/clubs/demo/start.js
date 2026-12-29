// SPDX-License-Identifier: Apache-2.0
// The first thing "Try it" runs: a club's world opens for the club that lives in this page (club.js). There is no server and no
// sign-in, and nothing one does here leaves the browser. Everything starts again when the page is opened again.
// Each club has a small file of its own (start-padel.js, start-soccer.js): its people and its world, named, so that nobody loads the other's.
//   ?calm   the club without its story and its life: for pictures and tests      ?look   the club to look at: globalThis.madeUp
import { Link } from '../link/link.js'
import * as line from '../play/line.js'
import { begin } from '../start.js'
import { MadeUp } from './club.js'
import { Sign } from './sign.js'
export function start(sport, house, run, rules) {
  const ask = new URLSearchParams(location.search), made = new MadeUp(house, { calm: ask.has('calm'), play: { rules, line } }), link = new Link({ fetch: made.fetch, WebSocket: made.WebSocket, origin: location.origin }); if (ask.has('look')) globalThis.madeUp = made
  // every visit is a first one: the way in is part of it, and so are the first steps
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('club.')) localStorage.removeItem(k) } catch { /* a browser that keeps nothing: it plays anyway */ }
  // the sign needs the place that the world makes for the panels: it hears of it on the way there
  return begin((club, panels) => { document.getElementById('whose').textContent = 'Try it'; return run(club, panels.then(make => place => { new Sign(club, place, { sport, seen: () => made.begin() }); return make?.(place) ?? null })) }, { link })
}
