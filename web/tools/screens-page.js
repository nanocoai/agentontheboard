// SPDX-License-Identifier: Apache-2.0
// Puts the real screens over a still picture, with the stand-in for the world (screens-stand-in.js).
// In the console: office.stand({ kind: 'item', id: 'cap' })   office.fill()   screens.show('board')
import { StandIn } from './screens-stand-in.js'
import { Screens } from './screens/screens.js'
import { itemPictures } from './screens/item.js'
const ask = new URLSearchParams(location.search), view = document.getElementById('view'), bg = ask.get('bg') ?? 'room'
globalThis.game = { frame() {} }; const wrong = globalThis.wrong = []; addEventListener('error', e => wrong.push(e.message)); addEventListener('unhandledrejection', e => wrong.push(String(e.reason?.stack ?? e.reason))); addEventListener('securitypolicyviolation', e => wrong.push(`policy: ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber} ${e.sample}`))
view.style.backgroundImage = `url(./screens/${bg}.jpg), url(./${innerWidth < innerHeight ? 'first-tall' : 'first'}.webp)`
itemPictures({ icon: id => new URL(`./icons/${id}.webp`, location.href).href, card: id => new URL(`./cards/${id}.webp`, location.href).href })
try {
  const office = globalThis.office = await StandIn.open({ as: ask.get('as') ?? 'ada' }), screens = globalThis.screens = new Screens(office).open(); office.screens = screens
  Object.assign(game, { office, ready: true, picture: { size() {} }, game: { me: { pos: { toArray: () => [0, 0, 0] } } } }) // what the test hands ask the real page for
  if (ask.get('bar') !== '0' && !ask.has('tv') && innerWidth > 900) { const bar = document.createElement('div'), who = office.link.feed.people.filter(p => p.id !== office.me); bar.id = 'bar'; const put = (name, go) => { const b = document.createElement('button'); b.textContent = name; b.onclick = go; bar.append(b) }; put('nothing', () => office.stand(null)); put('a hat', () => office.stand({ kind: 'item', id: 'cap' })); put('a dear thing', () => office.stand({ kind: 'item', id: 'crown' })); put(who[0].name, () => office.stand({ kind: 'person', id: who[0].id })); put('board', () => office.stand({ kind: 'board' })); put('full tank', () => office.fill()); document.body.append(bar) }
} catch (e) { console.error(e); wrong.push(String(e.stack)) } finally { document.body.classList.add('open') }
