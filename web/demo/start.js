// SPDX-License-Identifier: Apache-2.0
// The first thing the demo runs: the office that lives in this page (office.js) opens, as a house or as the Tower (../opening.js).
// There is no server and no sign-in, and nothing one does here leaves the browser. Everything starts again when the page is opened again.
//   ?look=house or tower: the other look than this page's own   ?calm   the office without its story and its life: for pictures and tests   ?peek   gives it to the console
//   ?blood   the one who writes Blood is the first who waits for the visitor (folk.js, ASKS)
//   ?stage   the picture beside the terminal on the web page (stage.js): the office without its story, and the page says what happens
import { Link } from '../link/link.js'
import { name, open } from '../opening.js'
import { inHouse } from '../screens/looks.js'
import { Office } from './office.js'
import { Sign } from './sign.js'
const ask = new URLSearchParams(location.search)
async function begin() {
  const staged = ask.has('stage'), office = new Office({ calm: staged || ask.has('calm'), house: inHouse(), blood: ask.has('blood'), ...(staged && { countdown: 3 }) }), link = new Link({ fetch: office.fetch, WebSocket: office.WebSocket, origin: location.origin }); if (ask.has('peek')) globalThis.demoOffice = office
  link.life = homes => import('./at-home.js').then(m => new m.Life(homes, office)) // in the rooms somebody is at home
  // every visit is a first one: the way in from outside is part of it. (Not when the tower opened itself again, main.js "gone": then one stands where one stood)
  try { if (!sessionStorage.getItem('tower.at')) localStorage.removeItem('tower.came') } catch { /* a browser that keeps nothing: it plays anyway */ }
  await link.open(); name(link.feed.office.name); const stage = await open(link); if (staged) return show(stage, office); if (stage) { new Sign(stage); (await import('./console.js')).greet(stage, office) }
}
// (the page beside it waits for one word: it is ready, or it will not come)
async function show(stage, office) { const { Theatre } = await import('./stage.js'); while (stage && !stage.ready && !stage.failed) await new Promise(r => setTimeout(r, 60)); if (stage?.ready) { const t = new Theatre(stage, office); if (ask.has('peek')) globalThis.theatre = t } else parent.postMessage({ stage: 'failed' }, location.origin) }
begin()
