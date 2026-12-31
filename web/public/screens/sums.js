// SPDX-License-Identifier: Apache-2.0
// Everything the screens work out from the feed: what one can afford, streaks, the week, who leads, what comes next.
// The server's numbers are the truth; nothing in here changes them. No page needed, node tests it.
//   ranking(feed, now)   the people of the last seven days, best first: the podium in the lobby takes it too, so that both agree
//   stalls(feed)         what the market of this office sells: an office can close each part of it
import { DAY, DID, HOUR, MIN, count, dayOf, did, few, num, placed, wearable } from './words.js'
const ms = t => Date.parse(t ?? '') || 0, SPENT = new Set(['buy', 'donate', 'rent_room', 'buy_collectible', 'collectible', 'hello_given', 'bet', 'stake'])

// ---- what this office has
// The parts of the market that are open: things, cards, upgrades, rooms. An empty list: this office has no market at all.
export function stalls(feed) {
  const on = f => feed?.office?.features?.[f] !== false, { shop, collectibles, rooms } = feed ?? {}
  return [on('shop') && shop?.catalog?.length && 'things', on('collectibles') && collectibles?.cards?.length && 'cards', on('shop') && shop?.upgrades?.length && 'upgrades', on('focus_rooms') && rooms?.length && 'rooms'].filter(Boolean)
}

// ---- what one earned
// One line of the receipt in coins: points are coins too, gifts are only coins.
export const worth = r => (r.xp ?? 0) + (r.coins ?? 0)
export const spent = r => (r.coins ?? 0) < 0
// (what somebody brought along when the office began is no work of any day)
const brought = r => r.rule === 'opening'
// Everything that paid or cost somebody lately, newest first: their own receipt, and what the events say besides.
export function rowsOf(feed, id) {
  const own = feed?.scores?.[id]?.history ?? [], seen = new Set(own.map(r => r.event).filter(Boolean)), oldest = own.length >= 50 ? ms(own.at(-1).at) : 0
  const more = own.length >= 50 ? (feed.events ?? []).filter(e => e.score?.person === id && !seen.has(e.id) && ms(e.at) < oldest).map(e => ({ at: e.at, rule: e.score.rule, xp: e.score.xp, coins: e.score.coins, text: e.text, event: e.id })) : []
  return [...own, ...more].sort((a, b) => ms(b.at) - ms(a.at))
}
// What a line of the receipt was about, as its event tells it: { text, title, thread, url }. Threads of the board have a name
// that nobody can read ("Approved tt_WjTs…"): their title stands there instead.
// the thread of the board that a reference means: "board:t_…" and "tt_…" are both the thread "t_…"
export const threadOf = ref => { const m = /^(?:board:|t(?=t_))(t_[\w-]{4,})$/.exec(ref ?? ''); return m ? m[1] : null }
export const bookOf = feed => new Map((feed?.events ?? []).map(e => [e.id, e]))
export function told(r, book) {
  const q = book?.get(r.event)?.subject, thread = threadOf(q?.ref), raw = r.text ?? ''; if (!q) return { text: raw, title: '', thread: null, url: null }
  const text = thread && raw.includes(q.ref) ? raw.replace(q.ref, q.title ? `“${q.title}”` : 'a request') : raw, title = q.title && !text.toLowerCase().includes(q.title.toLowerCase()) ? q.title : ''; return { text, title, thread, url: q.url ?? null }
}
// What somebody did, in the words after their name: merged “Fix the login page”. The text of a tool has only a number ("Merged web#41", "Changes requested on
// web#41"), and nobody knows those by heart. Without a title (one may not read it) the number stands there. What this does not know says its own text.
const DEEDS = { __proto__: null, merged: 'merged', approved: 'approved', changes_requested: 'asked for changes on', task_done: 'finished', doc_posted: 'wrote', design_approved: 'got a yes for', fix_shipped: 'shipped a customer fix:' }
export function saying(e, most = 72) {
  const q = e.subject, thread = threadOf(q?.ref), verb = thread && e.kind === 'approved' ? 'said yes to' : DEEDS[e.kind], what = q?.title ? `“${q.title.length > most ? `${q.title.slice(0, most - 1).trimEnd()}…` : q.title}”` : thread ? '' : q?.ref
  if (e.redacted && verb) return e.kind === 'fix_shipped' ? 'shipped a customer fix' : `${verb} something private`
  return verb && what && q.kind !== 'other' ? `${verb} ${what}` : e.text ?? ''
}
// the points of the last n days, one number for each day, the oldest first
export function daily(rows, now, zone, n = 7) {
  const today = dayOf(now, zone), out = Array.from({ length: n }, (_, i) => ({ day: today - n + 1 + i, xp: 0, lost: 0, coins: 0 }))
  for (const r of rows) { const d = out[dayOf(r.at, zone) - today + n - 1]; if (!d || brought(r)) continue; if ((r.xp ?? 0) > 0) d.xp += r.xp; else d.lost -= r.xp ?? 0; if (!spent(r)) d.coins += r.coins ?? 0 }
  return out
}
// A receipt ends after some lines, and somebody busy fills them in two days. The server's number for the week still knows the days before:
// { days: how many of the seven stand empty at the start, xp: what they brought together }, or null when the lines tell the whole week
export function before(l, week) {
  let days = 0; while (days < l.length - 1 && !l[days].xp && !l[days].lost) days++
  const xp = Number.isFinite(week) ? Math.round(week - l.reduce((a, d) => a + d.xp - d.lost, 0)) : 0; return days && xp > 0 ? { days, xp } : null
}
// Days in a row with points. Days on which the office does not work never break it; today only counts once it has points.
const NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
export function streak(rows, now, zone, work) {
  const good = new Set(rows.filter(r => (r.xp ?? 0) > 0 && !brought(r)).map(r => dayOf(r.at, zone))), open = d => !work?.length || work.includes(NAMES[((d + 4) % 7 + 7) % 7]), today = dayOf(now, zone); let n = 0, d = today
  if (!good.has(d)) d--
  for (let k = 0; k < 400; k++, d--) { if (good.has(d)) n++; else if (open(d)) break }
  return { days: n, today: good.has(today) }
}
// The points of the last seven days: the server's own number, because the receipt ends after 50 lines. An older server does not say it.
export const weekOf = (score, counted) => Number.isFinite(score?.week) ? score.week : counted
/** Do people stand in an order here? An office can switch it off (features.ranks): then we say what somebody did, and nobody has a place. */
export const ranks = feed => feed?.office?.features?.ranks !== false
// Who did most in the last seven days. Same points: who has more in all, then the name, so that the order never jumps.
export function ranking(feed, now) {
  const from = now - 7 * DAY, out = []
  for (const p of feed?.people ?? []) {
    const s = feed.scores?.[p.id]; if (!s) continue; let xp = 0, best = null; const kinds = new Map()
    for (const r of rowsOf(feed, p.id)) { if (ms(r.at) < from || brought(r)) continue; xp += r.xp ?? 0; if ((r.xp ?? 0) > 0) { kinds.set(r.rule, (kinds.get(r.rule) ?? 0) + 1); if (!best || r.xp > best.xp) best = r } }
    out.push({ id: p.id, name: p.name, xp: weekOf(s, xp), total: s.xp ?? 0, coins: s.coins ?? 0, level: s.level, best, kinds })
  }
  out.sort((a, b) => b.xp - a.xp || b.total - a.total || (a.name < b.name ? -1 : 1)); let place = 0; out.forEach((r, i) => { if (!i || r.xp !== out[i - 1].xp) place = i + 1; r.place = place }); return out
}
/**
 * One person among all of them, for the corner of the screen: { xp, place, of }, the points of the last seven days, the place that they
 * give (the same as in ranking), and how many people have a score. Nobody has points yet: null. It is asked with every change of the
 * office, so it only adds up receipts where a server does not say the week itself.
 */
export function standing(feed, id, now) {
  const from = now - 7 * DAY, all = []; let xp = null
  for (const p of feed?.people ?? []) { const s = feed.scores?.[p.id]; if (!s) continue; const n = weekOf(s) ?? rowsOf(feed, p.id).reduce((a, r) => ms(r.at) < from || brought(r) ? a : a + (r.xp ?? 0), 0); all.push(n); if (p.id === id) xp = n }
  return xp === null || !all.some(n => n > 0) ? null : { xp, place: all.filter(n => n > xp).length + 1, of: all.length }
}
// coins a day, over the last week: only work counts, a gift does not come every day
export function pace(rows, now) { const from = now - 7 * DAY; let sum = 0, old = now; for (const r of rows) { const t = ms(r.at); if (t < from) break; if ((r.xp ?? 0) > 0 && !brought(r)) { sum += r.xp + (r.coins ?? 0); old = Math.min(old, t) } } const span = Math.max(1, (now - old) / DAY); return sum / span }

// ---- what one can afford
// The shortest ways to that many coins: [{ on, times, text }], what one does often first. Rules without a fixed sum are no way.
export function ways(coins, earn = [], rows = [], most = 2) {
  if (!(coins > 0)) return []; const often = new Map(); for (const r of rows) if ((r.xp ?? 0) > 0) often.set(r.rule, (often.get(r.rule) ?? 0) + 1)
  const all = earn.map(r => ({ r, pays: (r.xp ?? 0) + (r.coins ?? 0) })).filter(q => q.pays > 0 && !q.r.variable && !(q.r.max_per_day && Math.ceil(coins / q.pays) > q.r.max_per_day)).map(q => ({ on: q.r.on, times: Math.ceil(coins / q.pays), often: often.get(q.r.id) ?? 0 }))
  all.sort((a, b) => b.often - a.often || a.times - b.times); const own = all.filter(q => q.often).slice(0, 1), short = [...all].sort((a, b) => a.times - b.times).filter(q => !own.includes(q)); return [...own, ...short].slice(0, most).map(({ on, times }) => ({ on, times, text: `${few(times)} ${did(on, times)}` }))
}
// Where one stands with a thing of the shop:
//   { is: 'mine' | 'free' | 'buy' | 'poor' | 'level' | 'locked', on: worn or put down now, need: coins that are missing }
export function stand(item, { coins = 0, level = 1, inventory } = {}) {
  const own = inventory?.owned?.includes(item.id), on = inventory?.worn?.[item.slot] === item.id || !!inventory?.shown?.includes(item.id), need = Math.max(0, (item.price ?? 0) - coins)
  if (own) return { is: 'mine', on, need: 0 }; if (item.free) return { is: 'free', on, need: 0 }; if ((item.level_min ?? 1) > level) return { is: 'level', on, need }; if (item.locked) return { is: 'locked', on, need }; return { is: need ? 'poor' : 'buy', on, need }
}
// how much room is left at a desk: { desk: [2, 3], floor: [0, 2] }
export function room(shop, id) {
  const inv = shop?.inventory?.[id], by = new Map((shop?.catalog ?? []).map(i => [i.id, i])), D = shop?.desk ?? {}, big = (D.big_desks ?? []).some(b => inv?.owned?.includes(b)), many = slot => (inv?.shown ?? []).filter(i => by.get(i)?.slot === slot).length
  return { desk: [many('desk'), big ? D.big_spots : D.spots], floor: [many('floor'), D.floor_spots], shelf: [many('shelf'), D.shelf_spots] }
}
export const sorts = { wearable, placed }

// ---- waiting
// What waiting costs, for the hourglass and the line under it. cost: { now, cap, share, left (seconds) } of link/waits.js
//   share 0 (just asked) to 1 (it costs now), hot 0 to 1 (as much as it can cost), phase free | costs | full
export function toll(cost, rules) {
  const now = cost?.now ?? 0, most = cost?.cap || rules?.cap || 0, hour = rules?.per_hour ?? 1, share = cost?.late ? 1 : Math.max(0, Math.min(1, cost?.share ?? 0)), points = n => `${num(n)} ${n === 1 ? 'point' : 'points'}`
  if (!most) return { share, hot: 0, phase: 'free', line: '' }
  if (now >= most) return { share: 1, hot: 1, phase: 'full', line: `It has cost you ${points(now)}. It cannot cost more.` }
  if (now > 0 || share >= 1) return { share: 1, hot: Math.max(0.05, now / most), phase: 'costs', line: `${now ? `It has cost you ${points(now)}. ` : ''}Every hour costs ${points(hour)}${now ? ' more' : ' now'}, up to ${num(most)}.` }
  const left = (cost?.left ?? (1 - share) * (rules?.grace_hours ?? 4) * 3600) * 1000, h = left > 90 * MIN ? `${num(Math.round(left / HOUR))} hours` : left > 50 * MIN ? 'an hour' : left > 90_000 ? `${num(Math.round(left / MIN))} minutes` : 'a minute'
  return { share, hot: 0, phase: 'free', line: `Free for ${h} more. Then every hour costs ${points(hour)}.` }
}

// ---- pressing twice does it once
// One deed at a time for one thing (its id: "wait 7", "upgrade pool"): it runs until the office has answered, and rests half a
// second longer, so that the second half of a double click does nothing. Kept here and not at a button: buttons are drawn anew.
export class Once {
  constructor(rest = 500, now = () => performance.now()) { this.rest = rest; this.now = now; this.l = new Map() }
  has(id) { const t = this.l.get(id); if (t === undefined) return false; if (t > this.now()) return true; this.l.delete(id); return false }
  start(id) { if (this.has(id)) return false; this.l.set(id, Infinity); return true }
  end(id) { this.l.set(id, this.now() + this.rest) }
}

// ---- toasts: many of one kind become one line
// list: [{ kind, who, text, xp, at, … }] oldest first → the same list, where neighbours in kind and person are one: { …, times, xp }
export function grouped(l, within = 90_000) {
  const out = []; for (const t of l) { const old = t.kind && out.find(o => o.kind === t.kind && o.who === t.who && Math.abs(t.at - o.at) < within); if (old) { old.times += t.times ?? 1; old.xp = (old.xp ?? 0) + (t.xp ?? 0); old.at = t.at; old.last = t.text; old.ids = [...old.ids ?? [], t.id] } else out.push({ ...t, times: t.times ?? 1, ids: [t.id] }) } return out
}

// what happened while nobody could see it, in one line
// tank: what the points are for, when the office counts them together
export const missed = (many, xp, { away = true, tank = 'for the tank' } = {}) => `${away ? 'While you were away' : 'In the meantime'}: ${count(many, 'thing')} happened${xp > 0 ? `, +${num(xp)} ${tank ? tank === true ? 'for the tank' : tank : xp === 1 ? 'point' : 'points'}` : ''}.`

// ---- the flight
// who put how much in, most first, and the rest of a big team as one (also those whom the office does not name): [{ id, fuel, share }]
export function crew(flight, most = 8) {
  const all = Object.entries(flight?.by ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), add = l => l.reduce((s, [, n]) => s + n, 0), others = flight?.others ?? 0, sum = add(all) + others || 1, rest = all.slice(most), more = add(rest) + others
  return [...all.slice(0, most).map(([id, fuel]) => ({ id, fuel, share: fuel / sum })), ...more > 0 ? [{ id: null, many: rest.length, fuel: more, share: more / sum }] : []]
}
// what fills the tank, in the words of the score desk: the best four things that one can do for litres, each kind once
export function feeds(earn, most = 4) { const by = new Map(); for (const e of earn ?? []) if (e.xp > 0 && !e.variable && DID[e.on] && !(by.get(e.on) >= e.xp)) by.set(e.on, e.xp); return [...by].sort((a, b) => b[1] - a[1]).slice(0, most).map(([on, xp]) => ({ on, xp, name: DID[on][0] })) }
// when the tank is full at the pace since it was filled first: days, or null when nobody knows
export function until(flight, now) { if (!flight || flight.ready || !(flight.fuel > 0)) return null; const days = (now - ms(flight.since)) / DAY; if (!(days > 0.25)) return null; return (flight.goal - flight.fuel) / (flight.fuel / days) }

// ---- colours: what one can read on a colour
const rgb = h => { const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(h ?? ''); if (!m) return null; const s = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1]; return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16)) }
const light = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export const contrast = (a, b) => { const [x, y] = [light(rgb(a)), light(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
export const inkOn = (colour, dark = '#2a1208', pale = '#ffffff') => !rgb(colour) ? dark : contrast(colour, dark) >= contrast(colour, pale) ? dark : pale
// the same colour, as much darker (or lighter) as one needs to read words in it on a card
const mixed = (a, b, k) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * k).toString(16).padStart(2, '0')).join('')
export function readable(c, card, least = 4.6) { const to = light(rgb(card)) > 0.3 ? '#1c120a' : '#fff6e8'; for (let k = 0; k < 1; k += 0.05) { const m = mixed(c, to, k); if (contrast(m, card) >= least) return m } return to }
export const colour = (c, other = '#ff7a4a') => rgb(c) ? '#' + rgb(c).map(v => v.toString(16).padStart(2, '0')).join('') : other
