// SPDX-License-Identifier: Apache-2.0
// The first thing "Walk in" runs: the office that lives in this page (office.js) opens, as a house or as the Tower (../opening.js).
// There is no server and no sign-in, and nothing one does here leaves the browser. Everything starts again when the page is opened again.
//   ?look=house or tower: the other look than this page's own   ?calm   the office without its story and its life: for pictures and tests   ?peek   gives it to the console
import { Link } from '../link/link.js'
import { name, open } from '../opening.js'
import { inHouse } from '../screens/looks.js'
import { Office } from './office.js'
import { Sign } from './sign.js'
const ask = new URLSearchParams(location.search)
async function begin() {
  const office = new Office({ calm: ask.has('calm'), house: inHouse() }), link = new Link({ fetch: office.fetch, WebSocket: office.WebSocket, origin: location.origin }); if (ask.has('peek')) globalThis.demoOffice = office
  // every visit is a first one: the way in from outside is part of it. (Not when the tower opened itself again, main.js "gone": then one stands where one stood)
  try { if (!sessionStorage.getItem('tower.at')) localStorage.removeItem('tower.came') } catch { /* a browser that keeps nothing: it plays anyway */ }
  await link.open(); name(link.feed.office.name); const stage = await open(link); if (stage) new Sign(stage)
}
begin()
