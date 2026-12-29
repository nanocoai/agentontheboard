// SPDX-License-Identifier: Apache-2.0
// Me, on three pages. My robot: the own card, how far the next level is, and the four things that every minute makes better. My week:
// four active days fill it, any four; four weeks as a field of lights; what one can win this week. My coins: the pile, and each
// thing that came or went. Nothing in here ever says what somebody did not do.
import { bdi, draw, h, move } from '../screens/dom.js'
import { coin, price, roll } from '../screens/money.js'
import { Card, live } from './card.js'
import { pin } from './signs.js'
import { FOUR, METAL, playerCard, turns } from './sticker.js'
import { DAY, FEELS, GROWS, cap, count, dayName, few, goal, num, weekday } from './words.js'
const TABS = [{ id: 'me', name: 'Robot' }, { id: 'week', name: 'Week' }, { id: 'coins', name: 'Coins' }], TITLE = { me: 'My robot', week: 'My week', coins: 'My coins' }, SIGN = { me: 'robot', week: 'calendar', coins: 'coin' }
const nth = date => Date.parse(date) / DAY, short = date => weekday(nth(date), 'short')

// ---- where coins came from and where they went, in our own words. What we do not know says it in the server's
const cut = (t, start) => t?.startsWith(start) ? t.slice(start.length) : t, FROM = {
  sport_day: e => ['moved', `${count(e.xp ?? 0, 'minute')} that count`, /, (\w{3} \d+ \w{3})$/.exec(e.text ?? '')?.[1]], sport_week: () => ['calendar', 'A full week'], sport_month: () => ['calendar', 'A strong month'], gm_challenge: e => ['medal', cut(e.text, 'Challenge: '), 'A challenge of the week'],
  match_win: e => ['trophy', e.text], match_draw: e => ['match', e.text], match_play: e => ['match', e.text ?? 'Played for my team'], match_best: e => ['medal', e.text ?? 'Player of the match'], match_won: e => ['trophy', cut(e.text, 'Padel: ')?.replace(/^./, c => c.toUpperCase())], match_lost: e => ['padel', cut(e.text, 'Padel: ')?.replace(/^./, c => c.toUpperCase())],
  hello: e => ['hello', e.text], hello_got: e => ['hello', e.text], hello_given: e => ['gift', e.text], buy: e => ['shop', cut(e.text, 'Bought ')], buy_collectible: e => ['shop', cut(e.text, 'Collected ')], welcome: () => ['gift', 'Welcome to the club'],
  flight_gift: (e, sport) => { const n = +(/\d+/.exec(e.text ?? '')?.[0] ?? 1), g = goal(sport, n); return [g.sign, sport === 'soccer' ? g.name : `We reached ${g.name}`, 'For everybody on board'] }
}
export function told(e, sport) { const [sign, text, small = null] = FROM[e.rule]?.(e, sport) ?? ['coin', e.text]; return { sign, text: text || 'Something nice', small, n: (e.xp ?? 0) + (e.coins ?? 0), date: e.at } }

// ---- a pile of coins as high as one is rich: each of them stands for 1, 5, 10, 50 … of mine
const UNITS = [1, 5, 10, 50, 100, 500, 1000]
export function pile(n) { const unit = UNITS.find(u => n / u <= 28) ?? 1000, all = Math.min(36, Math.ceil(n / unit)), wide = all > 24 ? 4 : all > 12 ? 3 : all > 4 ? 2 : 1, l = Array.from({ length: wide }, () => 0), SHARE = { 1: [1], 2: [0.62, 0.38], 3: [0.3, 0.45, 0.25], 4: [0.2, 0.34, 0.27, 0.19] }[wide]; SHARE.forEach((s, i) => { l[i] = Math.round(all * s) }); l[wide > 2 ? 1 : 0] += all - l.reduce((a, b) => a + b, 0); return { unit, stacks: l } }
class Pile {
  constructor(n) { this.n = -1; this.el = h('span.heap', { own: this, 'aria-hidden': 'true' }); this.set(n) }
  become(o) { this.set(o.n) }
  set(n) {
    if (n === this.n) return; this.n = n; const { stacks } = pile(n), X = { 1: [110], 2: [80, 142], 3: [48, 110, 172], 4: [30, 84, 138, 190] }[stacks.length], out = []; let k = 0
    stacks.forEach((many, i) => { for (let j = 0; j < many; j++) { const x = X[i] + ((j * 7 + i * 3) % 5 - 2) * 0.9, y = 128 + (i % 2 ? 8 : 0) - j * 8.200, g = draw('g', {}, draw('path', { d: `M${x - 27} ${y - 7}v7a27 9 0 0 0 54 0v-7`, class: 'side-of' }), draw('ellipse', { cx: x, cy: y - 7, rx: 27, ry: 9, class: 'top-of' }), draw('ellipse', { cx: x, cy: y - 7, rx: 19.500, ry: 6, class: 'in-of' })); out.push(g); move(g, [{ transform: 'translateY(-150px)', opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'none', opacity: 1 }], { ms: 420, wait: 120 + k++ * 26, ease: 'cubic-bezier(.5,0,.9,.6)' }) } })
    this.el.replaceChildren(draw('svg', { viewBox: '0 0 220 150' }, draw('ellipse', { cx: 110, cy: 138, rx: 92, ry: 11, class: 'under-of' }), ...out, n ? null : draw('ellipse', { cx: 110, cy: 124, rx: 27, ry: 9, class: 'none-of' })))
  }
}

export class Me extends Card {
  open_ = null; days = null; pick = null
  constructor(s, data) { super(s, data); this.tab ??= 'me'; const was = s.settings.seen('stats') || null, now = this.club.stats(); this.was = was && was.me === this.club.me ? was : null; s.settings.see('stats', { me: this.club.me, stamina: now.stamina, speed: now.speed, power: now.power, form: now.form, overall: now.overall }); this.load() }
  again(data) { if (data.tab) this.tab = data.tab }
  news(names) { if (names.has('moved')) this.load() }
  // four whole weeks, from a Monday on, the last one is this one
  async load() { const { club } = this, today = nth(club.day()), first = (today + 3) % 7 + 22, l = await club.days(first); if (this.shut) return; if (l) { this.days = l; this.s.soon() } else this.once = setTimeout(() => this.load(), 5000) } // (the line was away: it looks again)
  close() { this.shut = true; clearTimeout(this.once) }
  get title() { return TITLE[this.tab] } get sign() { return SIGN[this.tab] } tabs() { return TABS }
  draw() { return this[`${this.tab}Page`]() }

  // ---- my robot
  mePage() {
    const { club, was } = this, p = club.person(club.me), { level } = club.purse, s = club.stats(), team = club.team(p.team); if (!p) return []; return [
      h('div.own', { key: 'own' }, playerCard(club, p, { mood: 'joy', four: false }), h('div.own-say', h('small', team ? bdi(team.name) : bdi(club.name)), h('b.big', level.name || 'Rookie'), h('span.dim', `Level ${num(level.n)}`), h('span.lanes', { role: 'progressbar', 'aria-label': `On the way to ${level.next ?? 'the top'}`, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(level.progress * 100)) }, h('i', { style: { width: `${Math.max(4, level.progress * 100)}%` } })), h('p.own-next', level.next ? [h('b', num(level.left)), ` XP to ${level.next} and a ${METAL[level.n + 1] ?? 'finer'} card`] : 'As high as one can climb. The view is yours.'))),
      h('ul.stats', { key: 'stats' }, FOUR.map(([k, name]) => { const more = was ? s[k] - was[k] : 0, on = this.open_ === k; return h('li', { key: k }, h('button.stat', { class: `${k} ${on ? 'on' : ''}`, 'aria-expanded': String(on), 'aria-label': `${name} ${num(s[k])}. ${FEELS[k]}. What makes it grow: ${GROWS[k]}`, onclick: () => { this.open_ = on ? null : k; this.s.sound('tick'); this.s.redraw() } }, pin(k), h('span.stat-name', name), h('b.stat-n', roll(s[k]), more > 0 && h('em', `+${num(more)}`)), h('span.stat-way', h('i', { style: { width: `${s[k]}%` } }, h('u'))), h('small', on ? `${FEELS[k]}.` : `${GROWS[k]}.`))) }))]
  }

  // ---- my week
  weekPage() {
    const { club, days } = this, { week, streak, today } = club.moved(), l = days?.slice(-((nth(club.day()) + 3) % 7 + 1)).filter(d => d.active).map(d => d.date) ?? [], n = week.days, left = Math.max(0, week.goal - n), tasks = club.weekly
    return [h('div.goal4', { key: 'goal' }, h('ol.four', { 'aria-hidden': 'true' /* the line under it says it */ }, Array.from({ length: week.goal }, (_, i) => h('li', { key: i, class: i < n ? 'on' : i === n ? 'due' : '' }, h('span', i < n ? l[i] ? short(l[i]) : pin('moved') : null))), h('li.prize', { key: 'prize', class: week.bonus ? 'on' : '' }, coin(), h('b', num(week.xp))))),
      h('p.lead', { key: 'say' }, week.bonus ? [h('b', 'A full week.'), ` ${count(week.xp, 'coin')} are yours.`] : n ? [h('b', count(n, 'active day')), `. ${left === 1 ? 'One more' : `${cap(few(left))} more`}, and the week gives you ${num(week.xp)} coins.`] : [h('b', `${cap(few(week.goal))} active days`), ` fill the week, any ${few(week.goal)}. An active day has ${num(today.goal)} minutes that count.`]),
      this.month(), streak.days > 1 || streak.weeks > 1 ? h('p.hint.center', { key: 'streak' }, pin('form'), h('span', streak.weeks > 1 ? `${cap(few(streak.weeks))} full weeks in a row. ` : `${cap(few(streak.days))} active days in a row. `, 'Rest days are fine too.')) : null,
      tasks.length ? h('h3.sub', { key: 'h' }, 'To win this week') : null, tasks.length ? h('ul.quests', { key: 'quests' }, tasks.map(t => this.quest(t))) : null]
  }
  month() {
    const { club, days, pick } = this, today = club.day(); if (!days) return h('div.month.wait', { key: 'month', 'aria-hidden': 'true' }, Array.from({ length: 28 }, () => h('span.dayl', h('i'))))
    const more = 28 - days.length, l = [...days, ...Array.from({ length: Math.max(0, more) }, (_, i) => ({ date: new Date(Date.parse(today) + (i + 1) * DAY).toISOString().slice(0, 10), later: true }))], sum = days.filter(d => d.active).length, p = days.find(d => d.date === pick), full = d => `${weekday(nth(d.date), 'long')} ${dayName(d.date, today).match(/\d/) ? dayName(d.date, today) : ''}`.trim()
    return h('div.month-box', { key: 'month' }, h('div.month', { role: 'group', 'aria-label': 'Four weeks' }, l.slice(0, 7).map(d => h('span.wd', { key: `w${d.date}`, 'aria-hidden': 'true' }, short(d.date).slice(0, 2))), l.map(d => d.later ? h('span.dayl.later', { key: d.date }, h('i')) : h('button.dayl', { key: d.date, class: `${d.active ? 'on' : d.counted ? 'some' : ''} ${d.date === today ? 'now' : ''} ${d.date === pick ? 'pick-of' : ''}`, 'aria-label': `${full(d)}: ${d.counted ? count(d.minutes, 'minute') : 'a rest day'}`, 'aria-pressed': String(d.date === pick), onclick: () => { this.pick = pick === d.date ? null : d.date; this.s.sound('tick'); this.s.redraw() } }, h('i', { style: { transform: `scale(${(d.counted ? 0.45 + 0.55 * Math.sqrt(d.counted / 90) : 0.26).toFixed(2)})` } })))),
      h('p.month-say', p ? [h('b', dayName(p.date, today) === 'Today' ? 'Today' : full(p)), p.minutes ? `: ${count(p.minutes, 'minute')}` : ': a rest day'] : sum ? `${cap(few(sum))} active ${sum === 1 ? 'day' : 'days'} in four weeks` : 'Four weeks. Every light is a day.'))
  }
  // what one can win this week: a ticket that fills, and gets its stamp
  quest(t) {
    const sign = { active_minutes: 'moved', active_days: 'calendar', proofs: 'photo', matches: 'match', hellos: 'hello' }[t.kind] ?? 'medal'; return h('li.quest', { key: t.id, class: t.done ? 'done' : '' }, pin(sign), h('span.quest-say', h('b', t.title), h('small', t.text), h('span.lanes', h('i', { style: { width: `${Math.max(t.mine ? 6 : 0, t.share * 100)}%` } }))), h('span.quest-stub', t.done ? h('span.stamp.approved', h('span', 'Done')) : [price(t.coins), h('small', `${num(Math.min(t.mine, t.goal))} of ${num(t.goal)}`)]))
  }

  // ---- my coins
  coinsPage() {
    const { club, s } = this, { coins, history } = club.purse, today = club.day(), by = new Map(), { unit } = pile(coins); for (const e of history) { const q = told(e, s.sport); if (!q.n) continue; const d = club.day(Date.parse(e.at)); by.has(d) ? by.get(d).push(q) : by.set(d, [q]) }
    this.heap ??= new Pile(coins); this.heap.set(coins)
    return [h('div.hoard', { key: 'hoard' }, live(this.heap), h('div.hoard-say', h('b.big', roll(coins)), h('span', coins === 1 ? 'coin' : 'coins'), unit > 1 && h('small', `Each one here is ${num(unit)}`))),
      ...by.size ? [...by].map(([d, l]) => h('section.came', { key: d }, h('h3.sub', dayName(d, today)), h('ul', l.map((q, i) => h('li', { key: `${q.date} ${i}` }, pin(q.sign), h('span', h('b', q.text), q.small && h('small', q.small)), h('b.much', { class: q.n < 0 ? 'less' : '' }, `${q.n < 0 ? '−' : '+'}${num(Math.abs(q.n))}`)))))) : [h('div.empty', { key: 'none' }, h('b', 'Your first coins are close.'), h('span', 'The minutes you move become coins.'))]]
  }

  drawn(el) { if (this.tab === 'me') turns(el) }
  foot() {
    const { s } = this, go = (cls, name, to) => h(`button.${cls}.wide.tall`, { key: to, 'data-first': cls === 'go' ? true : null, onclick: e => s.show(to, {}, { from: e.currentTarget }) }, name)
    return [this.tab === 'coins' && this.club.purse.coins > 14 ? go('go', 'To the shop', 'shop') : h('div.deeds', { key: 'deeds' }, this.tab === 'me' ? go('soft', 'Dress up', 'shop') : null, go('go', 'I moved', 'moved'))]
  }
}
