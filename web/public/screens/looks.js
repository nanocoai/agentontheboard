// SPDX-License-Identifier: Apache-2.0
// The office has two looks: the house (calm, everybody in sight) and the Tower (the big show). The first lines of index.html
// choose one before the first picture: what the address says (?look=house, ?look=tower), else what one chose on this device
// (Settings), else the house. "Walk in" has a page for each look (house/, tower/): there one chooses for this visit, and the page
// itself says the rest. Here are the words that are not the same in both. house.css dresses these same panels for the house.
const root = () => globalThis.document?.documentElement
/** The house opens with its name beside it: on a wide window it stands to the right of the middle, always by the same part of its height. (To the
 *  left and up, as parts of the window: engine/stage.js, aside.) The first pictures are taken so, too (tools/first-house.js). Upright, the window
 *  is cut from the tall one of them, which has the round buttons of a phone's window under the house: on another shape that is not so far up. */
export const aside = (w = innerWidth, h = innerHeight) => w * 11 > h * 10 ? [-0.2133 * h / w, 0] : [0, 0.06 * Math.max(0, w / h * 844 / 390 - 1)]
export const look = () => root()?.classList.contains('house') ? 'house' : 'tower', inHouse = () => look() === 'house'
/** Can one choose here? The page of a club and of a class have one look. */
export const choice = () => !!root()?.dataset?.look
/** The address of the page in this look. What it says about a look, a floor and a view was for the one before. kept: this device keeps
 *  what one chose; a browser that keeps nothing gets it in the address. */
export function at(href, look, kept = true) { const to = new URL(href); for (const k of ['look', 'floor', 'view', 'plan']) to.searchParams.delete(k); if (!kept) to.searchParams.set('look', look); return to.href }
/** Does the page itself stand for one look? */
export const visit = () => !!root()?.dataset?.page
/** One chose this look: it is kept, and the page opens again. */
export function choose(look, settings) { let kept; if (visit()) { try { sessionStorage.setItem('aob.look', look); kept = true } catch { kept = false } } else { settings.look = look; kept = settings.kept } again(look, kept) }
/** Opens the page again in this look. */
export function again(look, kept) { const to = at(location.href, look, kept); if (to === location.href) location.reload(); else location.replace(to) }

export const WORDS = {
  tower: {
    view: 'The Tower: a 3D office. Walk with W, A, S and D; press Tab for the buttons.', other: 'The office without the tower',
    icon: 'tower', all: 'The whole tower', seeAll: 'See the whole tower', from: 'From outside: tap a room to fly in', about: 'a tower of Agent on the Board', shop: 'Market',
    flies: 'the tower flies', can: 'The tower can fly', crew: 'The tower', wall: ' Its patch will hang here, and on the wall in the lobby.',
    space: ['Fly home', 'You are up there. The tower goes home by itself when the time is over.', 'Then we fly home.'], join: ['Fly after them', 'The others are up there already. There is still time to join them.', 'You can still join them.'],
    up: ['You are up there. Home in', 'until we fly home'], after: ['The others are up there. You can still fly after them, for', 'Join them'], ready: 'Ready!', hold: 'Hold on!',
    grows: 'The tower grows with everybody who comes', wakes: 'Whoever opens the tower wakes up.', here: 'In the tower right now', know: 'You know the tower now.', roof: 'The rocket’s nose, and the sky',
    look: 'Have a look at the shops', first: 'Nothing yet. The hats on the market floor are a good start.', saves: ' What the office saves up for together appears in the tower. Giving coins never lowers your points.', stands: 'It stands in the tower', built: 'Everybody has it now. Go and look!'
  },
  house: {
    view: 'The office: a 3D house with a floor for every team. Walk with W, A, S and D; press Tab for the buttons.', other: 'The office in its first look',
    icon: 'house', all: 'The whole house', seeAll: 'See the whole house', from: 'From outside: tap a floor to go in', about: 'an office of Agent on the Board', shop: 'Shop',
    flies: 'the rocket flies', can: 'The rocket can fly', crew: 'The office', wall: ' Its patch will hang here, and over the sofa on your floor.',
    space: ['See it again', 'The rocket is still up there. It comes home by itself.', 'Then it comes home.'], join: ['See the flight', 'The others are flying. There is still time to come along.', 'You can still come along.'],
    up: ['The rocket is up there. Home in', 'until it lands'], after: ['The others are flying. You can still come along, for', 'Come along'], ready: 'Ready to fly', hold: 'Here we go',
    grows: 'The house grows with everybody who comes', wakes: 'Whoever opens the office wakes up.', here: 'In the office right now', know: 'You know your way around now.', roof: 'The rocket, and a wide view',
    look: 'Have a look at the shop', first: 'Nothing yet. A hat is a good start.', saves: ' What the office saves up for together appears in the house. Giving coins never lowers your points.', stands: 'It stands in the house', built: 'Everybody has it now. Go and look!'
  }
}
export const words = () => WORDS[look()]
