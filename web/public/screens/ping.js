// SPDX-License-Identifier: Apache-2.0
// Somebody keeps me waiting. Under the faces of those who wait for me stands, in another tone, who I wait for: "Hugo, 5 h". Behind
// it are two buttons: the gentle ping (my robot walks over and taps a shoulder), and when they are late the less gentle one.
//   asked(hud)              who I wait for, at the edge
//   card(waitCard, w)       what I wait for, with the two buttons (it lies where the question of somebody else would lie)
//   new Ears(screens)       the other side: somebody pinged me. One line, and the answer is one press away
import { justPinged, nextPing } from '../link/waits.js'
import { joined } from '../link/who.js'
import { bdi, h, icon, line } from './dom.js'
import { bust, face, hueOf } from './face.js'
import { picture } from './item.js'
import { inHouse } from './looks.js'
import { hourglass } from './money.js'
import { toll } from './sums.js'
import { ago, count, few, num, when } from './words.js'
const KIND = { review: 'a review', review_requested: 'a review', approval: 'their OK', proof: 'their word on a proof', task: 'a task' }
const can = s => inHouse() && !s.tv && s.link.has('pings') && s.link.can('ping')
/** What I wait for, one entry for each person: [person, [waits]]; who is late first, then the oldest. */
export function mine(s) {
  const { folk, link } = s, by = new Map(); for (const w of s.office.waits?.asked ?? []) for (const to of w.to) if (folk.side(to) !== link.me) by.has(to) ? by.get(to).push(w) : by.set(to, [w])
  return [...by].sort(([, [a]], [, [b]]) => b.cost.late - a.cost.late || (a.since < b.since ? -1 : 1))
}
const since = (w, now) => ago(w.since, now).replace(' ago', '')
export function asked({ s }) {
  if (!can(s)) return null; const all = mine(s), room = s.phone ? 1 : 2, now = s.link.now; if (!all.length) return null
  return h('ul.waits-on', { key: 'asked', 'aria-label': 'Who you wait for' }, !s.phone && h('li.head', { key: 'head', 'aria-hidden': 'true' }, 'You wait for'), all.slice(0, room).map(([to, l]) => {
    const w = l.find(w => w.id === s.waitCard.id) ?? l[0], p = s.folk.of(to), name = s.folk.name(p ?? to), goes = s.pinging === to, soon = nextPing(w, to, now), here = joined(s.link.feed); return h('li', { key: to }, h('button.asks', { class: `${w.cost.late ? 'late' : ''} ${s.waitCard.id === w.id ? 'on' : ''} ${goes ? 'goes' : ''}`, 'aria-label': here ? `You wait for ${name}, ${since(w, now)}: ${w.title}. Ping them` : `You wait for ${name}: ${w.title}`, onclick: () => s.waitCard.toggle(w.id) }, s.phone ? h('small.why', 'You wait for') : face(p, { size: 's', mood: goes ? 'surprised' : w.cost.late ? 'oops' : 'neutral' }), h('span.tell', h('bdi', name), h('small', goes ? 'on my way ...' : soon > 0 ? 'pinged' : here ? since(w, now) : w.ref)), here && h('i.finger', icon(soon > 0 && !goes ? 'check' : 'poke'))))
  }), all.length > room && h('li', { key: 'more' }, h('button.asks.more', { 'aria-label': count(all.length - room, 'more person', 'more people'), onclick: () => s.waitCard.show(all[room][1][0].id) }, `+${num(all.length - room)}`)))
}
// ---- the card. c: the wait card (waits.js), w: one of waits.asked
export function card(c, w) {
  const { s } = c, { link, folk } = s, { now } = link, to = w.to.find(id => folk.side(id) !== link.me) ?? w.to[0], p = folk.of(to), name = folk.name(p ?? to), rules = link.feed.office.rules?.waits, { late } = w.cost, soon = nextPing(w, to, now), last = w.pings.find(q => q.to === to), rings = last && Date.parse(last.at) > now, l = c.list, i = l.findIndex(q => q.id === w.id), awake = folk.awake(to), hard = link.has('smack') /* (an admin may switch the less gentle one off) */, arm = s.goods?.of?.(link.person(link.me)?.avatar?.worn?.smack ?? 'smack-keyboard')
  const press = rough => ping(s, w, to, { rough }), here = joined(link.feed), way = w.url && !w.thread ? (kind, more) => h(kind, { key: 'url', href: w.url, target: '_blank', rel: 'noopener noreferrer', ...more }, icon('open'), 'Open it') : null
  return h('section.card.glass.pings', { key: 'ping', role: 'dialog', 'aria-labelledby': 'wait-title', class: late ? 'costs' : 'free', tabindex: '-1', style: { '--hue': p ? hueOf(p) : '#8a7cad' }, onkeydown: e => c.key(e) },
    h('div.who', bust(p, { mood: late ? 'oops' : 'thinking', flip: true }), h('div', h('h2#wait-title', line`You wait for ${name}`), h('p.sub', KIND[w.kind] ? `For ${KIND[w.kind]} · ` : '', here ? since(w, now) : `opened ${ago(w.since, now)}`, w.to.length > 1 ? ` · and ${few(w.to.length - 1)} more` : ''))),
    l.length > 1 && h('div.pages', h('button.knob', { 'aria-label': 'The one before', onclick: () => c.step(-1) }, icon('back')), h('span.num', `${num(Math.max(0, i) + 1)} of ${num(l.length)}`), h('button.knob', { 'aria-label': 'The next one', onclick: () => c.step(1) }, icon('next'))), h('button.knob.shut', { 'aria-label': 'Close', onclick: () => c.hide() }, icon('close')),
    h('div.stamp-place', h('blockquote.says', h('p.ask', { dir: 'auto' }, w.title), w.text && w.text !== w.title && h('p.more', { dir: 'auto' }, w.text))),
    late && w.cost.now > 0 && h('p.toll.costs', hourglass(toll(w.cost, rules)), h('span', line`${name} is late: it costs them ${count(w.cost.now, 'point')} by now.`)),
    !here ? way && h('div.acts', way('a.btn.good.big', { 'data-first': true })) : h('div.acts', soon > 0 ? h('p.pinged', { key: 'did' }, icon('check'), h('span', rings ? line`${name} is off now. Your ping rings ${when(last.at, link.feed.office, now)}.` : `Pinged ${ago(last.at, now)}. Again in ${wait(soon)}.`)) : h('button.btn.good.big', { key: 'ping', 'data-first': true, onclick: () => press(false) }, icon('poke'), 'Gentle ping'),
      late && awake && hard && h('button.btn.bad.big.rough', { key: 'rough', onclick: () => press(true) }, arm ? picture(arm) : icon('smack'), 'Less gentle ping')),
    h('p.note', !here ? line`${name} is not in here: this is only a look from outside. In an office of your own, your robot walks over and taps their shoulder.` : late ? awake ? hard ? 'Both are friendly. One of them is louder.' : 'Your robot walks over and taps their shoulder.' : line`${name} is not here right now. A ping waits at their desk.` : `Your robot walks over and taps their shoulder.${hard && rules?.grace_hours ? ` After ${few(rules.grace_hours)} work hours there is a less gentle one.` : ''}`),
    h('div.links', w.thread && h('button.text-btn', { key: 'thread', onclick: () => { const id = w.thread; c.hide(); s.show('thread', { id }, { root: true }) } }, icon('board'), 'Open the thread'), here && way?.('a.text-btn'), p && h('button.text-btn', { key: 'person', onclick: () => { c.hide(); s.show('person', { id: p.id }, { root: true }) } }, face(p, { size: 'xs', badge: false }), h('span', line`About ${name}`))))
}
const wait = ms => { const m = Math.max(1, Math.ceil(ms / 60_000)); return m < 60 ? count(m, 'minute') : `${num(Math.floor(m / 60))} h${m % 60 ? ` ${num(m % 60)} min` : ''}` }
/** The card goes, my robot goes, and a line says how it went. */
export async function ping(s, w, to, { rough = false } = {}) {
  const { office, link } = s, name = s.folk.of(to)?.name ?? 'They', no = m => s.toast({ icon: 'close', tone: 'bad', raw: true, text: m }); if (s.pinging) return no(s.pinging === to ? `You are on your way to ${name}. One ping at a time.` : 'One ping at a time. You have only two legs.'); if (!rough && justPinged(office.waits?.asked ?? [], to, link.now)) return no(`You just pinged ${name}. Give the duck a minute.`); s.pinging = to; s.waitCard.hide(); s.soon()
  try {
    const r = office.ping ? await office.ping(to, { wait: w.id, rough }) : { ...await link.act('ping', { person: to, wait: w.id }), there: false }, at = Date.parse(r.at ?? link.feed.waits?.find(q => q.id === w.id)?.pings?.find(p => p.to === to)?.at ?? ''); if (!r.ok) return no(r.error?.message ?? 'The ping did not go.')
    if (at > link.now + 60_000) s.toast({ icon: 'poke', who: to, raw: true, long: 9000, text: `is off now. Your ping rings ${when(at, link.feed.office, link.now)}.` }); else if (r.there) { s.first.did('ping'); s.say(`${name} got your ping.`) } else s.toast({ icon: 'poke', who: to, tone: 'good', raw: true, text: 'got your ping' })
  } finally { s.pinging = null; s.soon() }
}
// ---- the other side
export class Ears {
  constructor(s) { this.s = s; this.heard = null }
  // each ping for me rings once in this window. What rang while I was away is said when I come back, all of it in one line
  look() {
    const { s } = this, { link, folk, office } = s, all = (office.waits?.mine ?? []).flatMap(w => w.pings.filter(q => folk.side(q.to) === link.me && folk.side(q.by) !== link.me).map(q => ({ ...q, w, key: `${w.id} ${q.at}` }))), first = !this.heard, old = this.heard ??= new Set(), l = all.filter(q => !old.has(q.key)); for (const q of l) old.add(q.key); if (!l.length || s.tv) return
    // (one line for all of them: how many people, or how many things of one person)
    const q = l.sort((a, b) => a.at < b.at ? 1 : -1)[0], others = new Set(l.map(x => folk.side(x.by))).size - 1; if (first && link.now - Date.parse(q.at) > 12 * 3600_000 || s.waitCard.id === q.w.id) return; office.nudged?.(q.by); s.sound('nudge'); s.toast({ icon: 'poke', who: q.by, raw: true, now: true, mine: true, long: 14_000, wait: q.w.id, answer: true, text: others ? [`and ${count(others, 'more person', 'more people')}: gentle ping`, null] : l.length > 1 ? [`gentle ping about ${count(l.length, 'thing')}`, null] : ['gentle ping about ', bdi(`“${q.w.title}”`)] })
  }
}
