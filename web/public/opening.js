// SPDX-License-Identifier: Apache-2.0
// What one reads while the office opens, and the world that opens then: the house or the Tower. The first lines of index.html chose
// one of them (screens/looks.js), and only that one is loaded: at once, while the line to the office is made. start.js opens it, and
// "Walk in" (web/demo/start.js).
import { aside, inHouse, words } from './screens/looks.js'
const $ = id => document.getElementById(id), house = inHouse(), title = document.querySelector('#curtain h1')
/** Whose office it is. The house opens with that name, big; over the Tower's own name it stands small. ("acme/rocket" may go on after the "/") */
export const name = text => { const e = house ? title : $('whose'), l = text.split('/'); e.replaceChildren(...l.flatMap((t, i) => i < l.length - 1 ? [`${t}/`, document.createElement('wbr')] : [t])); e.classList.add('on') }
/** It does not open: why, in words for whoever stands before it. */
export const sorry = text => { $('oops').textContent = text; if (house && !title.textContent) name('The office'); document.body.classList.add('failed') }
if (house) { const say = words(), other = $('ways').lastElementChild; title.dir = 'auto'; title.textContent = ''; $('view').setAttribute('aria-label', say.view); $('whole').setAttribute('aria-label', say.seeAll); if (other.getAttribute('href') === '/play') other.textContent = say.other }
const world = (house ? import('./house/main.js') : import('./office/main.js')).catch(e => { console.error(e); sorry('The office could not be loaded. Try again in a moment.'); return null })
// The name of the office stands beside the house, not on it. On the way into one's own floor the house comes back to the middle.
// (s.beside: for tools/first-house.js, which photographs this moment: from then on it stays there)
function beside(s) {
  const { view } = s; let from = 0, stays = false; const put = k => { view.aside = aside().map(q => q * k) }; s.beside = () => { stays = true; put(1) }
  const go = now => {
    if (s.failed || stays) return; if (!s.ready) return requestAnimationFrame(go); const opens = !!s.game.opens
    if (!from && !opens && !view.aside) return // (it opens somewhere else: where one stood, or with less motion)
    if (opens) { const at = view.aside; put(1); if (!at) view.moved = [view.aside[0] + 1e-6, view.aside[1]] } else { from ||= now; const t = Math.min(1, (now - from) / 1100); put(1 - t * t * (3 - 2 * t)); if (t === 1) { delete view.aside; return } } requestAnimationFrame(go)
  }
  requestAnimationFrame(go)
}
/** Opens it with this line to the office. Gives back the stage, or null when it could not be loaded. */
export const open = async link => { const s = (await world)?.run(link) ?? null; if (s && house) beside(s); if (s && self === top) import('./way-back.js').then(m => new m.Back(s).start()) /* (in a frame of another page the history is that page's) */; return s }
