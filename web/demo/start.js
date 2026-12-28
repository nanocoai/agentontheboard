// SPDX-License-Identifier: Apache-2.0
// The first thing "Walk in" runs: the tower opens for the office that lives in this page (office.js). There is no server and no
// sign-in, and nothing one does here leaves the browser. Everything starts again when the page is opened again.
//   ?calm   the office without its story and its life: for pictures and tests
import { Link } from '../link/link.js'
import { run } from '../office/main.js'
import { Office } from './office.js'
import { Sign } from './sign.js'
const ask = new URLSearchParams(location.search), $ = id => document.getElementById(id)
async function begin() {
  const office = new Office({ calm: ask.has('calm') }), link = new Link({ fetch: office.fetch, WebSocket: office.WebSocket, origin: location.origin }); if (ask.has('look')) globalThis.demoOffice = office
  // every visit is a first one: the way in from outside is part of it. (Not when the tower opened itself again, main.js "gone": then one stands where one stood)
  try { if (!sessionStorage.getItem('tower.at')) localStorage.removeItem('tower.came') } catch { /* a browser that keeps nothing: it plays anyway */ }
  await link.open(); $('whose').textContent = link.feed.office.name; $('whose').classList.add('on'); run(link); new Sign(globalThis.game)
}
begin()
