// SPDX-License-Identifier: Apache-2.0
// The way into the rooms of one's own: the round button, the card for whoever has none yet, and "Visit the room" on the card of somebody. Small on purpose: the
// rooms themselves (home/) load when the first one is opened.
import { h, icon, style } from './dom.js'
import { Panel } from './panel.js'
import { price } from './money.js'
import { num } from './words.js'
const STYLE = new URL('home.css', import.meta.url).href
let busy = null, failed = 0
const styled = () => style(STYLE, 4000)
export const hasHomes = s => s.link.has('homes') && !!s.link.feed?.shop?.homes, homeOf = (s, id) => s.link.feed?.homes?.[id] ?? null
// The office says yes a moment before its news say so. This waits until they do, and asks for them when they do not come: is there what must be there?
export const heard = (s, is, ms = 8000) => new Promise(ok => {
  const { link } = s, from = Date.now(); if (is()) return ok(true); let every = 0; const end = yes => { off?.(); clearInterval(every); ok(yes) }, off = link.on('feed', () => { if (is()) end(true) }); every = setInterval(() => { if (is()) end(true); else if (Date.now() - from > ms) end(false); else link.poll?.().catch(() => {}) }, 900)
})
// Opens somebody's room. first: it was bought a second ago. It did not arrive: the next press asks for it again. Not in Safari, when it was a file that another one needs: that is asked for
// once and never again as long as the page is open. So whoever is told so twice may load the page again
export async function enter(s, person, how = {}) {
  if (busy) return; busy = person; try { s.shut(); s.waitCard?.hide(); await styled(); const { Ui } = await import('../home/ui.js'); await Ui.of(s).go(person, how); failed = 0 } catch (e) { console.error(e); s.toast({ icon: 'close', tone: 'bad', ...(++failed < 2 || navigator.onLine === false ? { text: 'This room does not open. Try again in a moment.' } : { text: 'This room still does not open.', long: 20_000, act: ['Load the page again', () => location.reload()] }) }) } finally { busy = null }
}
// what is missing before I can have this size: [words], or nothing
export function missing(s, size) { const { link } = s, level = link.score()?.level?.n ?? 1, has = homeOf(s, link.me), { sizes, paid: before = 0 } = link.feed.shop.homes, paid = Math.max(before, has ? sizes.find(q => q.id === has.size)?.price ?? 0 : 0), cost = Math.max(0, size.price - paid), names = link.feed.office.levels ?? [], coins = link.coins; return { cost, level: level < size.level_min ? names[size.level_min - 1]?.name ?? `level ${size.level_min}` : null, xp: Math.max(0, (names[size.level_min - 1]?.xp ?? 0) - (link.score()?.xp ?? 0)), coins: Math.max(0, cost - coins), share: Math.min(1, cost ? coins / cost : 1) } }
// a room for whoever has none: what it looks like, and the button with its price (the card "Fork" in home/ui.js shows it, too)
export function offer(s, title, text, ...more) {
  const { link } = s, [size] = link.feed.shop.homes.sizes, m = missing(s, size), buy = button => { s.hud.from(button); return s.ask_('home', button, () => link.act('buy_home', { size: size.id }), { ok: () => { s.sound('buy'); enter(s, link.me, { first: true }) } }) }
  return h('div.r-card', { key: 'card' }, h('img', { src: new URL('../assets/home/container.webp', import.meta.url).href, alt: '', width: 640, height: 400 }), h('h3', title), h('p', text), h('button.btn.big.wide', { disabled: !!(m.level || m.coins), 'data-first': '', onclick: e => buy(e.currentTarget) }, 'Get your container', price(m.cost)),
    m.level ? h('p.faint', `From level ${m.level} on.`) : m.coins ? h('p.faint', `${num(m.coins)} coins to go. Finished work pays.`) : null, ...more)
}
export class MyRoom extends Panel {
  sign = 'room'; title = 'My room'; look = 'home'
  // whoever has a room goes straight in
  static open(s) { if (homeOf(s, s.link.me)) enter(s, s.link.me); else s.show('home', {}, { root: true }) }
  static instead(s) { if (!homeOf(s, s.link.me)) return false; const { ui } = s; if (ui?.at === s.link.me) ui.exit(); else enter(s, s.link.me); return true }
  open() { styled().catch(() => {}).then(() => this.soon()) } focus(el) { return el.querySelector('.btn.big') }
  draw() {
    const { s, link } = this, others = Object.keys(link.feed.homes ?? {}).length
    return [offer(s, 'Everybody gets a container.', 'A room of your own. Fill it with huge and silly things. It is bigger on the inside.', others > 0 && h('button.btn.dark.wide', { onclick: () => import('../home/ui.js').then(({ Ui }) => Ui.of(s).rooms()) }, icon('people'), `Look at ${others === 1 ? 'the room' : `${num(others)} rooms`} of others`))]
  }
}
